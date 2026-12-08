import { HorrorAudioEngine } from './audio';
import {
  HorrorDirector,
  type DirectorEventKind,
  type DirectorFrameOutput,
} from './director';
import { createLevel } from './levels';
import type {
  AccessCardItem,
  BackupRelay,
  BatteryPickup,
  CorridorDoor,
  DecoyItem,
  DifficultyMode,
  ElectricalGridState,
  EscapeRouteKind,
  EvidenceItem,
  FlashlightBrightness,
  HidingSpot,
  HospitalWingId,
  HudSnapshot,
  KeyItem,
  LevelConfig,
  LevelResult,
  MonsterAlertState,
  MovingBlocker,
  Obstacle,
  PuzzleModalContext,
  PuzzleStation,
  RecoveryItem,
  SecretHatch,
  Vec2,
  WhisperDirection,
  WingPowerStatus,
} from './types';

interface FogPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

interface VisualRipple {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  isFalse: boolean;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface RainSplash {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

interface CorridorDrip {
  x: number;
  y: number;
  timer: number;
  interval: number;
  fallProgress: number;
  falling: boolean;
  rippleAge: number;
}

interface WindowDraft {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
}

type MonsterInvestigateReason =
  | 'footsteps'
  | 'sound'
  | 'flashlight'
  | 'search'
  | 'door'
  | 'dropped_object';

interface ThrownDecoy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  bounced: boolean;
  triggered: boolean;
}

interface DroppedDecoyMarker {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

interface SoundWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  age: number;
  maxAge: number;
  rgb: string;
}

interface ElectricalSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  color: string;
}

interface BlockerRuntimeState {
  state: 'PATROL' | 'INVESTIGATE' | 'SEARCH';
  angle: number;
  targetPos: Vec2;
  searchPoints: Vec2[];
  searchTimer: number;
  searchPause: number;
  lastSoundTime: number;
  alertCooldown: number;
  stuckTimer: number;
  lastPos: Vec2;
  stridePhase: number;
  alertBlend: number;
  attackTimer: number;
  stunBlend: number;
}

interface MonsterRuntime {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  headOffset: number;
  radius: number;
  state: MonsterAlertState;
  patrolIndex: number;
  patrolPauseTimer: number;
  targetPos: Vec2;
  searchTargets: Vec2[];
  searchTimer: number;
  searchSpotWait: number;
  stepTimer: number;
  heartbeatTimer: number;
  growlCooldown: number;
  spotAlertCooldown: number;
  lastSoundTime: number;
  investigateReason: MonsterInvestigateReason;
  sawPlayerHide: boolean;
  stridePhase: number;
  chaseBlend: number;
  investigateBlend: number;
  searchBlend: number;
  attackTimer: number;
  attackAngle: number;
  recoilTimer: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onVictory: (result: LevelResult) => void;
  onGameOver: (result: LevelResult) => void;
  onOpenPuzzle?: (station: PuzzleStation, context: PuzzleModalContext) => void;
}

export class WhisperHallEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;
  private audio: HorrorAudioEngine;
  private callbacks: EngineCallbacks;

  private level: LevelConfig;
  private running = false;
  private paused = false;
  private rafId: number | null = null;
  private lastTimestamp = 0;

  // Player state
  private player = {
    x: 100,
    y: 300,
    vx: 0,
    vy: 0,
    radius: 15,
    angle: 0,
    targetAngle: 0,
    stridePhase: 0,
    stepDistance: 0,
    health: 100,
    maxHealth: 100,
    stamina: 100,
    maxStamina: 100,
    isSprinting: false,
    isCrouching: false,
    isExhausted: false,
    adrenalineTimer: 0,
    regenTimer: 0,
    regenRate: 0,
    injuredHeartbeatTimer: 0,
    invulnTimer: 0,
    damageFlash: 0,
    flashlightOn: true,
    flashlightBattery: 100,
    flashlightBrightness: 'MEDIUM' as FlashlightBrightness,
    decoyCount: 2,
    isHiding: false,
    hidingSpot: null as HidingSpot | null,
    preHidePos: { x: 100, y: 300 },
    // Smooth animation blend weights
    walkBlend: 0,
    runBlend: 0,
    crouchBlend: 0,
    hideBlend: 0,
    flashlightBlend: 1,
    hurtTimer: 0,
    hurtDirAngle: 0,
  };

  // Difficulty, New Game+ & Level 3 Hospital Monster
  private difficulty: DifficultyMode = 'NORMAL';
  private isNewGamePlus = false;
  private monster: MonsterRuntime = {
    active: false,
    x: 0,
    y: 0,
    angle: Math.PI,
    headOffset: 0,
    radius: 21,
    state: 'PATROL',
    patrolIndex: 0,
    patrolPauseTimer: 0,
    targetPos: { x: 0, y: 0 },
    searchTargets: [],
    searchTimer: 0,
    searchSpotWait: 0,
    stepTimer: 0,
    heartbeatTimer: 0,
    growlCooldown: 0,
    spotAlertCooldown: 0,
    lastSoundTime: -10,
    investigateReason: 'footsteps',
    sawPlayerHide: false,
    stridePhase: 0,
    chaseBlend: 0,
    investigateBlend: 0,
    searchBlend: 0,
    attackTimer: 0,
    attackAngle: 0,
    recoilTimer: 0,
  };

  // Input state
  private keys = new Set<string>();
  private touchVector: Vec2 = { x: 0, y: 0 };
  private touchSprinting = false;
  private mouseWorld: Vec2 | null = null;
  private useMouseAim = false;
  private lastMouseMoveAt = 0;

  // Camera
  private camera: Vec2 = { x: 0, y: 0 };
  private shakeIntensity = 0;

  // Timing & progression
  private elapsedTime = 0;
  private timeRemaining: number | null = null;
  private currentWaypointIndex = 0;
  private trueWhispersFollowed = 0;
  private whisperTimer = 0.6;
  private falseWhisperTimer = 1.9;
  private activePulseAge = 0;
  private lastWhisperDir: WhisperDirection = 'FORWARD';
  private lastWhisperStrength = 0.5;
  private lastHintPrompt: string | null = null;
  private statusBanner: string | null = null;
  private statusBannerTimer = 0;
  private globalPowerOutageTimer = 0;
  private hudSyncTimer = 0;
  private electricalGrid: ElectricalGridState = this.createDefaultElectricalGrid();
  private electricalSparks: ElectricalSpark[] = [];
  private electricalFailureCooldown = 20;
  private electricalFailureBannerTimer = 0;
  private postRestoreTripShield = 0;
  private wingAutoRecloseTimers: Partial<Record<HospitalWingId, number>> = {};

  // Algorithmic Horror Director & dynamic pacing state
  private director = new HorrorDirector();
  private directorState: DirectorFrameOutput = {
    phase: 'BUILD_UP',
    tension: 0.24,
    progressRatio: 0,
    monsterSpeedFactor: 1,
    blockerSpeedFactor: 1,
    monsterSenseFactor: 1,
    fogIntensityBias: 1,
    stormIntensityBias: 1,
    shadowSpawnFactor: 1,
    nudgeMonsterNearPlayer: false,
    antiCampWarning: false,
    eventToTrigger: null,
    outageDuration: 2.6,
  };

  // Level 3 special events & state
  private jumpScareAlpha = 0;
  private jumpScareTriggered = false;
  private blockerStunTimer = 0;
  private activeWhisperTarget: Vec2 = { x: 0, y: 0 };

  // Atmosphere particles
  private fogPuffs: FogPuff[] = [];
  private dustMotes: DustMote[] = [];
  private ripples: VisualRipple[] = [];

  // Dynamic environmental weather system
  private rainDrops: RainDrop[] = [];
  private rainSplashes: RainSplash[] = [];
  private corridorDrips: CorridorDrip[] = [];
  private windowDrafts: WindowDraft[] = [];
  private stormIntensity = 0.75;
  private fogDensityMultiplier = 1.0;
  private lightningFlash = 0;
  private lightningCooldown = 5.5;
  private secondaryBoltTimer = -1;
  private pendingThunderDelay = -1;
  private pendingThunderPan = 0;
  private pendingThunderStrength = 0.8;
  private currentEnvTint = 0;

  // Cached procedural surface textures & lighting state
  private floorPattern: CanvasPattern | null = null;
  private wallPattern: CanvasPattern | null = null;
  private lastFlickerAudioAt = -10;
  private lastBatteryFlickerAudioAt = -10;
  private lowBatteryWarned25 = false;
  private lowBatteryWarned10 = false;
  private cachedBeamPolygon: Vec2[] | null = null;
  private cachedAimAngle = 0;
  private cachedBeamStrength = 1;

  // Enemy hearing & decoy acoustic runtime
  private playerNoiseLevel = 0;
  private thrownDecoys: ThrownDecoy[] = [];
  private droppedMarkers: DroppedDecoyMarker[] = [];
  private soundWaves: SoundWave[] = [];
  private blockerAI = new Map<string, BlockerRuntimeState>();
  private discoveredClueIds = new Set<string>();

  constructor(
    canvas: HTMLCanvasElement,
    audio: HorrorAudioEngine,
    callbacks: EngineCallbacks
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;

    this.lightCanvas = document.createElement('canvas');
    const lCtx = this.lightCanvas.getContext('2d');
    if (!lCtx) {
      throw new Error('Could not initialize lighting offscreen canvas');
    }
    this.lightCtx = lCtx;

    this.audio = audio;
    this.callbacks = callbacks;
    this.level = createLevel(1);
    this.resetLevel(1);
  }

  public resetLevel(levelId: number): void {
    this.level = createLevel(levelId);
    this.player.x = this.level.playerStart.x;
    this.player.y = this.level.playerStart.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.angle = this.level.playerStartAngle;
    this.player.targetAngle = this.level.playerStartAngle;
    this.player.stridePhase = 0;
    this.player.stepDistance = 0;
    this.player.health = 100;
    this.player.maxHealth = 100;
    this.player.stamina = 100;
    this.player.maxStamina = 100;
    this.player.isSprinting = false;
    this.player.isCrouching = false;
    this.player.isExhausted = false;
    this.player.adrenalineTimer = 0;
    this.player.regenTimer = 0;
    this.player.regenRate = 0;
    this.player.injuredHeartbeatTimer = 0;
    this.player.invulnTimer = 0;
    this.player.damageFlash = 0;
    this.player.flashlightOn = true;
    this.player.flashlightBattery = this.isNewGamePlus ? 85 : 100;
    this.player.flashlightBrightness = 'MEDIUM';
    this.player.decoyCount = (levelId === 1 ? 1 : 2) + (this.isNewGamePlus ? 1 : 0);
    this.player.isHiding = false;
    this.player.hidingSpot = null;
    this.player.preHidePos = { ...this.level.playerStart };
    this.player.walkBlend = 0;
    this.player.runBlend = 0;
    this.player.crouchBlend = 0;
    this.player.hideBlend = 0;
    this.player.flashlightBlend = 1;
    this.player.hurtTimer = 0;
    this.player.hurtDirAngle = 0;
    this.touchSprinting = false;

    if (this.level.hospitalMonster) {
      const m = this.level.hospitalMonster;
      this.monster = {
        active: true,
        x: m.start.x,
        y: m.start.y,
        angle: Math.PI,
        headOffset: 0,
        radius: 21,
        state: 'PATROL',
        patrolIndex: 0,
        patrolPauseTimer: 0,
        targetPos: { ...m.patrolWaypoints[0] },
        searchTargets: [],
        searchTimer: 0,
        searchSpotWait: 0,
        stepTimer: 0,
        heartbeatTimer: 0,
        growlCooldown: 0,
        spotAlertCooldown: 0,
        lastSoundTime: -10,
        investigateReason: 'footsteps',
        sawPlayerHide: false,
        stridePhase: 0,
        chaseBlend: 0,
        investigateBlend: 0,
        searchBlend: 0,
        attackTimer: 0,
        attackAngle: 0,
        recoilTimer: 0,
      };
    } else {
      this.monster.active = false;
    }

    this.elapsedTime = 0;
    this.timeRemaining =
      this.level.timeLimitSeconds !== null && this.isNewGamePlus
        ? Math.max(72, Math.round(this.level.timeLimitSeconds * 0.85))
        : this.level.timeLimitSeconds;
    this.currentWaypointIndex = 0;
    this.trueWhispersFollowed = 0;
    this.whisperTimer = 0.5;
    this.falseWhisperTimer = 1.6;
    this.activePulseAge = 0;
    this.shakeIntensity = 0;
    this.globalPowerOutageTimer = 0;
    this.electricalGrid = this.createDefaultElectricalGrid();
    this.electricalSparks = [];
    this.electricalFailureCooldown = levelId === 3 ? 22 : 999;
    this.electricalFailureBannerTimer = 0;
    this.postRestoreTripShield = 0;
    this.wingAutoRecloseTimers = {};
    this.jumpScareAlpha = 0;
    this.jumpScareTriggered = false;
    this.blockerStunTimer = 0;
    this.discoveredClueIds.clear();
    this.director.reset(
      levelId,
      this.difficulty,
      this.player.x,
      this.player.y,
      this.isNewGamePlus
    );
    this.directorState = {
      phase: 'BUILD_UP',
      tension: 0.24,
      progressRatio: 0,
      monsterSpeedFactor: 1,
      blockerSpeedFactor: 1,
      monsterSenseFactor: 1,
      fogIntensityBias: 1,
      stormIntensityBias: 1,
      shadowSpawnFactor: 1,
      nudgeMonsterNearPlayer: false,
      antiCampWarning: false,
      eventToTrigger: null,
      outageDuration: 2.6,
    };

    const baseBanner =
      levelId === 1
        ? 'Follow the pale-blue whispers to the Exit Door.'
        : levelId === 3
          ? 'Find 3 Access Cards, restore Generator Power, and escape. Press F to toggle light.'
          : 'Follow true blue whispers. Avoid crimson mimics & stalkers.';
    this.statusBanner = this.isNewGamePlus
      ? `NG+ Mode (+1 Decoy, heightened threats): ${baseBanner}`
      : baseBanner;
    this.statusBannerTimer = 4.6;
    this.lastHintPrompt =
      this.level.whisperWaypoints[0]?.hintText ?? null;

    this.buildEnvironmentTextures(levelId);
    this.lastFlickerAudioAt = -10;
    this.lastBatteryFlickerAudioAt = -10;
    this.lowBatteryWarned25 = false;
    this.lowBatteryWarned10 = false;
    this.cachedBeamPolygon = null;
    this.cachedBeamStrength = 1;
    this.stormIntensity = levelId === 3 ? 0.84 : 0.72;
    this.fogDensityMultiplier = 1.0;
    this.lightningFlash = 0;
    this.lightningCooldown = levelId === 3 ? 4.5 + Math.random() * 3 : 6.5 + Math.random() * 4;
    this.secondaryBoltTimer = -1;
    this.pendingThunderDelay = -1;
    this.currentEnvTint = 0;
    this.playerNoiseLevel = 0;
    this.thrownDecoys = [];
    this.droppedMarkers = [];
    this.soundWaves = [];
    this.blockerAI.clear();
    for (const mb of this.level.movingBlockers) {
      const firstWp = mb.waypoints[mb.currentWaypoint] ?? mb.waypoints[0] ?? { x: mb.x, y: mb.y };
      this.blockerAI.set(mb.id, {
        state: 'PATROL',
        angle: Math.atan2(firstWp.y - mb.y, firstWp.x - mb.x),
        targetPos: { ...firstWp },
        searchPoints: [],
        searchTimer: 0,
        searchPause: 0,
        lastSoundTime: -10,
        alertCooldown: 0,
        stuckTimer: 0,
        lastPos: { x: mb.x, y: mb.y },
        stridePhase: Math.random() * Math.PI * 2,
        alertBlend: 0,
        attackTimer: 0,
        stunBlend: 0,
      });
    }
    this.initParticles();
    this.updateCamera(1);
    this.emitHudSnapshot();
  }

  public setDifficulty(difficulty: DifficultyMode): void {
    this.difficulty = difficulty;
    this.emitHudSnapshot();
  }

  public setNewGamePlus(enabled: boolean): void {
    this.isNewGamePlus = enabled;
    this.emitHudSnapshot();
  }

  public start(
    levelId?: number,
    difficulty?: DifficultyMode,
    newGamePlus?: boolean
  ): void {
    if (difficulty) {
      this.difficulty = difficulty;
    }
    if (typeof newGamePlus === 'boolean') {
      this.isNewGamePlus = newGamePlus;
    }
    if (typeof levelId === 'number') {
      this.resetLevel(levelId);
    }
    this.paused = false;
    this.running = true;
    this.audio.startAmbience(this.level.id);
    this.lastTimestamp = performance.now();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = requestAnimationFrame(this.loop);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.stopAmbience();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.audio.setEnemyProximity(0, 0, false);
      this.audio.setStormAmbience(0, 0);
      this.audio.setWindowWind(0, 0);
    } else if (this.running) {
      this.lastTimestamp = performance.now();
    }
  }

  public toggleFlashlight(): void {
    if (!this.running || this.paused || this.player.isHiding) return;
    if (!this.player.flashlightOn && this.player.flashlightBattery <= 0.2) {
      this.audio.playSwitchClick();
      this.statusBanner = 'Flashlight battery empty! Find a battery pack to recharge.';
      this.statusBannerTimer = 2.6;
      this.emitHudSnapshot();
      return;
    }
    this.player.flashlightOn = !this.player.flashlightOn;
    this.audio.playSwitchClick();
    this.notifyMonsterNoise(
      this.player.x,
      this.player.y,
      145,
      'sound',
      'Your flashlight click echoed in the hall...'
    );
    this.emitHudSnapshot();
  }

  public toggleCrouch(): void {
    if (!this.running || this.paused || this.player.isHiding) return;
    this.player.isCrouching = !this.player.isCrouching;
    if (this.player.isCrouching) {
      this.player.isSprinting = false;
    }
    this.emitHudSnapshot();
  }

  public cycleFlashlightBrightness(): void {
    if (!this.running || this.paused) return;
    const order: FlashlightBrightness[] = ['LOW', 'MEDIUM', 'HIGH'];
    const idx = order.indexOf(this.player.flashlightBrightness);
    const next = order[(idx + 1) % order.length];
    this.player.flashlightBrightness = next;
    if (!this.player.flashlightOn && this.player.flashlightBattery > 0.2 && !this.player.isHiding) {
      this.player.flashlightOn = true;
    }
    this.audio.playSwitchClick();
    this.notifyMonsterNoise(this.player.x, this.player.y, 130, 'sound');
    this.statusBanner =
      next === 'LOW'
        ? 'Flashlight: LOW (Stealth & battery saver)'
        : next === 'HIGH'
          ? 'Flashlight: HIGH (Max range, detects clues & enemies)'
          : 'Flashlight: MEDIUM (Balanced beam)';
    this.statusBannerTimer = 2.0;
    this.emitHudSnapshot();
  }

  public adjustFlashlightBrightness(delta: number): void {
    if (!this.running || this.paused || delta === 0) return;
    const order: FlashlightBrightness[] = ['LOW', 'MEDIUM', 'HIGH'];
    const idx = order.indexOf(this.player.flashlightBrightness);
    const nextIdx = Math.max(0, Math.min(order.length - 1, idx + (delta > 0 ? 1 : -1)));
    if (nextIdx === idx) return;
    this.player.flashlightBrightness = order[nextIdx];
    this.audio.playSwitchClick();
    this.notifyMonsterNoise(this.player.x, this.player.y, 120, 'sound');
    this.emitHudSnapshot();
  }

  private createDefaultElectricalGrid(): ElectricalGridState {
    return {
      mainBusOn: false,
      circuitBalanced: false,
      backupActive: false,
      backupCharge: 100,
      activeFailureLabel: null,
      wings: {
        NORTH_WARDS: 'TRIPPED',
        OPERATING_THEATRE: 'OFFLINE',
        SOUTH_ICU: 'OFFLINE',
        CENTRAL_EXIT: 'OFFLINE',
      },
      wingSwitches: {
        NORTH_WARDS: false,
        OPERATING_THEATRE: false,
        SOUTH_ICU: true,
        CENTRAL_EXIT: true,
      },
      wingTripped: {
        NORTH_WARDS: true,
        OPERATING_THEATRE: false,
        SOUTH_ICU: false,
        CENTRAL_EXIT: false,
      },
    };
  }

  private recomputeElectricalWings(): void {
    const hasMain =
      this.electricalGrid.mainBusOn && this.electricalGrid.circuitBalanced;
    const hasBackup =
      this.electricalGrid.backupActive && this.electricalGrid.backupCharge > 0.5;
    const wings: HospitalWingId[] = [
      'NORTH_WARDS',
      'OPERATING_THEATRE',
      'SOUTH_ICU',
      'CENTRAL_EXIT',
    ];
    for (const w of wings) {
      let st: WingPowerStatus = 'OFFLINE';
      if (this.electricalGrid.wingTripped[w]) {
        st = 'TRIPPED';
      } else if (!this.electricalGrid.wingSwitches[w]) {
        st = 'OFFLINE';
      } else if (hasMain) {
        st = 'ACTIVE';
      } else if (hasBackup) {
        st = 'BACKUP';
      }
      this.electricalGrid.wings[w] = st;
    }
  }

  public updateElectricalGrid(grid: ElectricalGridState, isFault = false): void {
    const prevBackup = this.electricalGrid.backupActive;
    this.electricalGrid = {
      ...grid,
      backupCharge: this.electricalGrid.backupCharge,
      wings: { ...grid.wings },
      wingSwitches: { ...grid.wingSwitches },
      wingTripped: { ...grid.wingTripped },
    };
    this.recomputeElectricalWings();

    if (isFault) {
      this.electricalFailureBannerTimer = 4.5;
      this.audio.playElectricalArc();
      this.audio.playBreakerTrip();
      if (this.level.powerPanel) {
        this.spawnElectricalSparks(
          this.level.powerPanel.x + this.level.powerPanel.w / 2,
          this.level.powerPanel.y + this.level.powerPanel.h / 2,
          16,
          '#f87171'
        );
      }
    } else if (prevBackup !== this.electricalGrid.backupActive) {
      this.audio.playBackupEngage(this.electricalGrid.backupActive);
      if (this.electricalGrid.backupActive && !this.level.powerPanel?.solved) {
        this.statusBanner =
          '110V Emergency Backup Online — Wings lit in amber. Restore 220V for Emergency Exit.';
        this.statusBannerTimer = 3.6;
      }
    }

    if (
      this.level.powerPanel &&
      this.electricalGrid.mainBusOn &&
      this.electricalGrid.circuitBalanced &&
      this.electricalGrid.wings.CENTRAL_EXIT === 'ACTIVE' &&
      this.electricalGrid.wings.NORTH_WARDS === 'ACTIVE' &&
      this.electricalGrid.wings.OPERATING_THEATRE === 'ACTIVE' &&
      this.electricalGrid.wings.SOUTH_ICU === 'ACTIVE'
    ) {
      this.level.powerPanel.solved = true;
    }

    this.emitHudSnapshot();
  }

  private spawnElectricalSparks(
    x: number,
    y: number,
    count = 14,
    color = '#fbbf24'
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 135;
      this.electricalSparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        age: 0,
        maxAge: 0.28 + Math.random() * 0.34,
        color,
      });
    }
  }

  private getWingJunctionPoint(wingId: HospitalWingId): Vec2 {
    switch (wingId) {
      case 'NORTH_WARDS':
        return { x: 710, y: 392 };
      case 'OPERATING_THEATRE':
        return { x: 1820, y: 392 };
      case 'SOUTH_ICU':
        return { x: 1440, y: 860 };
      case 'CENTRAL_EXIT':
      default:
        return { x: 1920, y: 540 };
    }
  }

  private formatWingName(wingId: HospitalWingId): string {
    switch (wingId) {
      case 'NORTH_WARDS':
        return 'North Wards';
      case 'OPERATING_THEATRE':
        return 'Surgical Theatre';
      case 'SOUTH_ICU':
        return 'South ICU Wing';
      case 'CENTRAL_EXIT':
        return 'Central & Exit Bus';
    }
  }

  private toggleBackupRelayFromWorld(): void {
    const relay = this.level.backupRelay;
    if (!relay) return;
    const rx = relay.x + relay.w / 2;
    const ry = relay.y + relay.h / 2;
    const pan = Math.max(-0.95, Math.min(0.95, (rx - this.player.x) / 360));

    // If any wing breaker tripped, resetting from the Central Relay recovers faults cleanly!
    const trippedWings = (
      ['NORTH_WARDS', 'OPERATING_THEATRE', 'SOUTH_ICU', 'CENTRAL_EXIT'] as HospitalWingId[]
    ).filter((w) => this.electricalGrid.wingTripped[w]);

    if (trippedWings.length > 0 && this.level.powerPanel?.solved) {
      for (const w of trippedWings) {
        this.electricalGrid.wingTripped[w] = false;
        this.electricalGrid.wingSwitches[w] = true;
        delete this.wingAutoRecloseTimers[w];
      }
      this.electricalGrid.activeFailureLabel = null;
      this.electricalFailureBannerTimer = 0;
      this.recomputeElectricalWings();
      this.audio.playBackupEngage(true);
      this.spawnElectricalSparks(rx, ry, 10, '#34d399');
      this.statusBanner = `Relay Reset: ${trippedWings.map((w) => this.formatWingName(w)).join(', ')} restored to 220V!`;
      this.statusBannerTimer = 3.4;
      this.emitHudSnapshot();
      return;
    }

    if (this.electricalGrid.backupCharge <= 1 && !this.electricalGrid.backupActive) {
      this.audio.playBreakerTrip(pan);
      this.statusBanner =
        '110V Backup Reserve depleted — restore 220V Grid in Generator Room.';
      this.statusBannerTimer = 3.2;
      this.emitHudSnapshot();
      return;
    }

    const next = !this.electricalGrid.backupActive;
    this.electricalGrid.backupActive = next;
    if (next) {
      // Clear non-overload trips on Central & North Wards and prioritize Corridor + North lighting within 95A
      this.electricalGrid.wingTripped.CENTRAL_EXIT = false;
      this.electricalGrid.wingTripped.NORTH_WARDS = false;
      this.electricalGrid.wingSwitches = {
        CENTRAL_EXIT: true,
        NORTH_WARDS: true,
        OPERATING_THEATRE: false,
        SOUTH_ICU: false,
      };
      this.electricalGrid.activeFailureLabel = null;
      this.spawnElectricalSparks(rx, ry, 12, '#fbbf24');
      this.statusBanner =
        '110V Emergency Backup Engaged (Central Hall & North Wards lit amber). Restore 220V for Exit!';
    } else {
      this.statusBanner = '110V Emergency Backup disengaged — reserve conserved.';
    }
    this.recomputeElectricalWings();
    this.audio.playBackupEngage(next);
    this.emitAcousticEvent(rx, ry, 210, 'sound');
    this.statusBannerTimer = 3.8;
    this.emitHudSnapshot();
  }

  private triggerElectricalFailureEvent(
    kind: 'arc_surge' | 'wing_trip'
  ): void {
    if (this.level.id !== 3) return;
    const panel = this.level.powerPanel;
    const px = panel ? panel.x + panel.w / 2 : this.player.x;
    const py = panel ? panel.y + panel.h / 2 : this.player.y;
    const pan = Math.max(-0.95, Math.min(0.95, (px - this.player.x) / 420));

    if (kind === 'wing_trip') {
      const candidates: HospitalWingId[] = this.level.powerPanel?.solved
        ? ['NORTH_WARDS', 'OPERATING_THEATRE', 'SOUTH_ICU']
        : (['NORTH_WARDS', 'OPERATING_THEATRE', 'SOUTH_ICU', 'CENTRAL_EXIT'] as HospitalWingId[]).filter(
            (w) =>
              this.electricalGrid.wings[w] === 'BACKUP' ||
              this.electricalGrid.wings[w] === 'ACTIVE'
          );

      if (candidates.length > 0) {
        const picked = candidates[Math.floor(Math.random() * candidates.length)];
        this.electricalGrid.wingTripped[picked] = true;
        this.electricalGrid.activeFailureLabel = `${this.formatWingName(picked)} Trip`;
        this.electricalFailureBannerTimer = 6.5;
        // If Main 220V was already solved, auto-reclose tripped side wing after 11s (or earlier via relay/panel)
        if (this.level.powerPanel?.solved) {
          this.wingAutoRecloseTimers[picked] = 11.5;
        }
        this.recomputeElectricalWings();

        const j = this.getWingJunctionPoint(picked);
        const jPan = Math.max(-0.95, Math.min(0.95, (j.x - this.player.x) / 420));
        this.spawnElectricalSparks(j.x, j.y, 18, '#f87171');
        this.audio.playBreakerTrip(jPan);
        this.audio.playElectricalArc(jPan);
        this.statusBanner = `Electrical Failure: ${this.formatWingName(picked)} breaker tripped!`;
        this.statusBannerTimer = 3.2;
        this.emitHudSnapshot();
        return;
      }
    }

    // Arc surge & brief light dip (mitigated when 110V Backup or 220V is active)
    this.globalPowerOutageTimer = this.electricalGrid.backupActive
      ? 1.8
      : this.level.powerPanel?.solved
        ? 2.2
        : 3.1;
    this.electricalGrid.activeFailureLabel = 'Grid Arc Surge';
    this.electricalFailureBannerTimer = 4.2;
    this.audio.playElectricalArc(pan);
    this.audio.playLightFlicker();
    this.spawnElectricalSparks(px, py, 14, '#fbbf24');
    // Spark a nearby ceiling fixture in current corridor too
    const nearLight = this.level.ceilingLights.find(
      (l) => Math.hypot(l.x - this.player.x, l.y - this.player.y) < 380
    );
    if (nearLight) {
      this.spawnElectricalSparks(nearLight.x, nearLight.y, 12, '#38bdf8');
    }
    this.statusBanner = this.electricalGrid.backupActive
      ? 'Electrical arc surge — 110V Emergency Backup holding corridor lights!'
      : 'Electrical failure! Fuse arc knocked out corridor lighting!';
    this.statusBannerTimer = 2.8;
    this.emitHudSnapshot();
  }

  private updateElectricalSystem(dt: number): void {
    // Decay spark particles
    for (let i = this.electricalSparks.length - 1; i >= 0; i--) {
      const s = this.electricalSparks[i];
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.exp(-4.5 * dt);
      s.vy *= Math.exp(-4.5 * dt);
      if (s.age >= s.maxAge) {
        this.electricalSparks.splice(i, 1);
      }
    }

    if (this.level.id !== 3) return;

    if (this.postRestoreTripShield > 0) {
      this.postRestoreTripShield = Math.max(0, this.postRestoreTripShield - dt);
    }
    if (this.electricalFailureBannerTimer > 0) {
      this.electricalFailureBannerTimer = Math.max(
        0,
        this.electricalFailureBannerTimer - dt
      );
      if (this.electricalFailureBannerTimer <= 0) {
        this.electricalGrid.activeFailureLabel = null;
      }
    }

    // Auto-reclose side wing trips after brief downtime if main 220V grid is solved
    for (const wingKey of Object.keys(
      this.wingAutoRecloseTimers
    ) as HospitalWingId[]) {
      const t = this.wingAutoRecloseTimers[wingKey];
      if (typeof t !== 'number') continue;
      const nextT = t - dt;
      if (nextT <= 0) {
        delete this.wingAutoRecloseTimers[wingKey];
        if (this.electricalGrid.wingTripped[wingKey]) {
          this.electricalGrid.wingTripped[wingKey] = false;
          this.electricalGrid.wingSwitches[wingKey] = true;
          this.recomputeElectricalWings();
          const j = this.getWingJunctionPoint(wingKey);
          this.spawnElectricalSparks(j.x, j.y, 8, '#34d399');
        }
      } else {
        this.wingAutoRecloseTimers[wingKey] = nextT;
      }
    }

    const mainRunning =
      this.electricalGrid.mainBusOn && this.electricalGrid.circuitBalanced;

    // Backup Reserve battery drain when powering lights off-grid; recharge on 220V Main
    if (this.electricalGrid.backupActive && !mainRunning) {
      const backupDrain = this.difficulty === 'NIGHTMARE' ? 1.15 : 0.78;
      this.electricalGrid.backupCharge = Math.max(
        0,
        this.electricalGrid.backupCharge - backupDrain * dt
      );
      if (this.electricalGrid.backupCharge <= 0) {
        this.electricalGrid.backupActive = false;
        this.recomputeElectricalWings();
        this.audio.playBackupEngage(false);
        this.statusBanner =
          '110V Emergency Backup depleted — restore 220V in Generator Room.';
        this.statusBannerTimer = 3.4;
      }
    } else if (mainRunning && this.electricalGrid.backupCharge < 100) {
      this.electricalGrid.backupCharge = Math.min(
        100,
        this.electricalGrid.backupCharge + 5 * dt
      );
    }

    // Periodic electrical failure events in the abandoned hospital
    this.electricalFailureCooldown -= dt;
    if (this.electricalFailureCooldown <= 0 && this.elapsedTime > 12) {
      const baseCd =
        this.difficulty === 'EASY'
          ? 28
          : this.difficulty === 'HARD'
            ? 19
            : this.difficulty === 'NIGHTMARE'
              ? 16
              : 23;
      this.electricalFailureCooldown = baseCd + Math.random() * 8;
      if (this.postRestoreTripShield <= 0) {
        const canTripWing =
          this.electricalGrid.backupActive ||
          Boolean(this.level.powerPanel?.solved);
        this.triggerElectricalFailureEvent(
          canTripWing && Math.random() < 0.55 ? 'wing_trip' : 'arc_surge'
        );
      }
    }
  }

  public completePowerPuzzle(extraGrid?: ElectricalGridState): void {
    if (!this.level.powerPanel) return;
    this.level.powerPanel.solved = true;
    if (extraGrid) {
      this.electricalGrid = {
        ...extraGrid,
        mainBusOn: true,
        circuitBalanced: true,
        backupCharge: this.electricalGrid.backupCharge,
        activeFailureLabel: null,
        wings: { ...extraGrid.wings },
        wingSwitches: { ...extraGrid.wingSwitches },
        wingTripped: {
          NORTH_WARDS: false,
          OPERATING_THEATRE: false,
          SOUTH_ICU: false,
          CENTRAL_EXIT: false,
        },
      };
    } else {
      this.electricalGrid.mainBusOn = true;
      this.electricalGrid.circuitBalanced = true;
      this.electricalGrid.activeFailureLabel = null;
      this.electricalGrid.wingSwitches = {
        NORTH_WARDS: true,
        OPERATING_THEATRE: true,
        SOUTH_ICU: true,
        CENTRAL_EXIT: true,
      };
      this.electricalGrid.wingTripped = {
        NORTH_WARDS: false,
        OPERATING_THEATRE: false,
        SOUTH_ICU: false,
        CENTRAL_EXIT: false,
      };
    }
    this.wingAutoRecloseTimers = {};
    this.recomputeElectricalWings();
    this.postRestoreTripShield = 22;
    this.audio.playPowerRestore();
    this.globalPowerOutageTimer = 0;

    this.spawnElectricalSparks(
      this.level.powerPanel.x + this.level.powerPanel.w / 2,
      this.level.powerPanel.y + this.level.powerPanel.h / 2,
      20,
      '#34d399'
    );

    const cards = this.level.accessCards ?? [];
    const collectedCount = cards.filter((c) => c.collected).length;

    if (collectedCount >= cards.length) {
      this.statusBanner =
        '220V Hospital Grid Online across all 4 wings! Insert your 3 Access Cards at the East Exit Console.';
    } else {
      this.statusBanner = `220V Hospital Grid Online! Collect ${
        cards.length - collectedCount
      } remaining access card(s).`;
    }
    this.statusBannerTimer = 4.8;

    // Power surge attracts the Hospital Shadow Monster to investigate!
    this.director.notifyProgressMilestone(this.computeProgressRatio(), this.difficulty);
    this.notifyMonsterNoise(
      this.level.powerPanel.x,
      this.level.powerPanel.y - 45,
      1200,
      'sound'
    );
    this.emitHudSnapshot();
  }

  private buildPuzzleContext(): PuzzleModalContext {
    return {
      collectedCards: (this.level.accessCards ?? []).map((c) => ({ ...c })),
      hasMasterKey: Boolean(this.level.keyItems?.some((k) => k.collected)),
      powerRestored: Boolean(this.level.powerPanel?.solved),
      electricalGrid:
        this.level.id === 3
          ? {
              ...this.electricalGrid,
              wings: { ...this.electricalGrid.wings },
              wingSwitches: { ...this.electricalGrid.wingSwitches },
              wingTripped: { ...this.electricalGrid.wingTripped },
            }
          : undefined,
    };
  }

  private addBatteryCharge(amount: number): void {
    this.player.flashlightBattery = Math.min(
      100,
      this.player.flashlightBattery + amount
    );
    if (this.player.flashlightBattery > 25) this.lowBatteryWarned25 = false;
    if (this.player.flashlightBattery > 10) this.lowBatteryWarned10 = false;
    if (!this.player.flashlightOn && !this.player.isHiding && this.player.flashlightBattery > 0.2) {
      this.player.flashlightOn = true;
    }
  }

  public completePuzzleStation(
    stationId: string,
    extra?: { terminalAction?: string; electricalGrid?: ElectricalGridState }
  ): void {
    if (stationId === 'l3-breaker-panel') {
      this.completePowerPuzzle(extra?.electricalGrid);
      return;
    }

    const station = this.level.puzzleStations?.find((s) => s.id === stationId);
    if (!station || station.solved) return;

    station.solved = true;
    this.audio.playPuzzleSolved();

    if (station.grantsCardId) {
      const granted = this.level.accessCards?.find(
        (c) => c.id === station.grantsCardId
      );
      if (granted && !granted.collected) {
        this.collectAccessCard(granted);
      }
    }

    if (stationId === 'l1-combo-case') {
      this.addBatteryCharge(45);
      this.statusBanner = 'Supply Case Unlocked: +45% Flashlight Battery!';
      this.statusBannerTimer = 3.5;
    } else if (stationId === 'l1-keypad-box') {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 30);
      this.addBatteryCharge(40);
      this.statusBanner = 'Med-Cabinet Opened: +30 Health & +40% Battery!';
      this.statusBannerTimer = 3.6;
    } else if (stationId === 'l2-keypad-override') {
      this.blockerStunTimer = 14;
      this.addBatteryCharge(45);
      this.statusBanner =
        'Override Accepted: Corridor Stalkers stunned for 14s · +45% Battery!';
      this.statusBannerTimer = 4.2;
    } else if (stationId === 'l2-terminal-east') {
      if (extra?.terminalAction === 'SURGE_LIGHTS') {
        this.globalPowerOutageTimer = 0;
        this.director.notifyLightsStabilized(22);
      }
      this.statusBanner =
        'East Terminal: Route verified & corridor lights stabilized for 20s!';
      this.statusBannerTimer = 3.8;
    } else if (stationId === 'l3-reception-terminal') {
      if (extra?.terminalAction === 'MEDKIT') {
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 30);
      }
      this.statusBanner = 'Nurse Terminal: +30 Emergency Health dispensed!';
      this.statusBannerTimer = 3.5;
    } else if (stationId === 'l3-icu-keybox') {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 50);
      this.addBatteryCharge(60);
      this.statusBanner = 'ICU Supply Chest Unlocked: +50 Health & +60% Battery!';
      this.statusBannerTimer = 3.8;
    } else if (stationId === 'l3-emergency-exit') {
      const exitDoor = this.level.doors.find((d) => d.isTrueExit);
      if (exitDoor) {
        exitDoor.isLocked = false;
      }
      this.running = false;
      this.audio.playVictoryChime();
      this.audio.stopAmbience();
      this.callbacks.onVictory(this.buildLevelResultPayload('MAIN_EXIT'));
      return;
    }

    this.notifyMonsterNoise(
      station.x + station.w / 2,
      station.y + station.h / 2,
      230,
      'sound'
    );
    this.director.notifyProgressMilestone(this.computeProgressRatio(), this.difficulty);
    this.emitHudSnapshot();
  }

  public setKeyState(code: string, isDown: boolean): void {
    if (isDown) {
      this.keys.add(code);
      if (
        code.startsWith('Arrow') ||
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD'
      ) {
        if (performance.now() - this.lastMouseMoveAt > 1200) {
          this.useMouseAim = false;
        }
      }
    } else {
      this.keys.delete(code);
    }
  }

  public clearInputs(): void {
    this.keys.clear();
    this.touchVector = { x: 0, y: 0 };
    this.touchSprinting = false;
  }

  public setTouchVector(vec: Vec2): void {
    this.touchVector = vec;
    if (Math.hypot(vec.x, vec.y) > 0.15) {
      this.useMouseAim = false;
    }
  }

  public setTouchSprinting(sprinting: boolean): void {
    this.touchSprinting = sprinting;
  }

  public setMouseScreenPosition(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    const sx = (clientX - rect.left) * scaleX;
    const sy = (clientY - rect.top) * scaleY;
    this.mouseWorld = {
      x: sx + this.camera.x,
      y: sy + this.camera.y,
    };
    this.useMouseAim = true;
    this.lastMouseMoveAt = performance.now();
  }

  public triggerInteract(): void {
    if (!this.running || this.paused) return;
    this.audio.init();

    // 1. Exit hiding spot if currently hiding
    if (this.player.isHiding) {
      this.player.isHiding = false;
      this.player.x = this.player.preHidePos.x;
      this.player.y = this.player.preHidePos.y;
      this.player.hidingSpot = null;
      this.player.flashlightOn = this.player.flashlightBattery > 0.2;
      this.audio.playDoorCreak(false);
      this.emitAcousticEvent(this.player.x, this.player.y, 260, 'door');
      this.statusBanner = 'Stepped out of hiding.';
      this.statusBannerTimer = 2.0;
      this.emitHudSnapshot();
      return;
    }

    // 2. Collect nearby unlocked access card, key item, battery pack, recovery, or decoy
    const nearbyCard = this.getNearbyAccessCard();
    if (nearbyCard) {
      this.collectAccessCard(nearbyCard);
      return;
    }

    const nearbyKey = this.getNearbyKeyItem();
    if (nearbyKey) {
      this.collectKeyItem(nearbyKey);
      return;
    }

    const nearbyBattery = this.getNearbyBatteryPickup();
    if (nearbyBattery) {
      this.collectBatteryPickup(nearbyBattery, true);
      return;
    }

    const nearbyRecovery = this.getNearbyRecoveryItem();
    if (nearbyRecovery) {
      this.collectRecoveryItem(nearbyRecovery, true);
      return;
    }

    const nearbyDecoy = this.getNearbyDecoyItem();
    if (nearbyDecoy) {
      this.collectDecoyPickup(nearbyDecoy);
      return;
    }

    const nearbyEvidence = this.getNearbyEvidenceItem();
    if (nearbyEvidence) {
      this.collectEvidenceItem(nearbyEvidence);
      return;
    }

    // 3. Interact with Emergency Breaker Panel (or reopen if any wing breaker is tripped/offline)
    const panel = this.getNearbyPowerPanel();
    const panelNeedsAttention =
      panel &&
      (!panel.solved ||
        Object.values(this.electricalGrid.wings).some(
          (w) => w === 'TRIPPED' || w === 'OFFLINE'
        ));
    if (panel && panelNeedsAttention) {
      this.audio.playSwitchClick();
      this.notifyMonsterNoise(this.player.x, this.player.y, 210, 'sound');
      this.clearInputs();
      this.setPaused(true);
      this.callbacks.onOpenPuzzle?.(
        {
          id: panel.id,
          type: 'circuit',
          x: panel.x,
          y: panel.y,
          w: panel.w,
          h: panel.h,
          label: panel.label,
          subtitle: 'St. Jude 220V Wing Distribution & Backup',
          code: '220',
          hints: [
            'Rotate conduits from 240V IN through the -20V regulator to BUS, switch Main 220V Bus ON, and reset/enable all 4 wing breakers.',
            'Path: (1,1)->(1,2)->(2,2)->(2,3)[-20V]->(3,3)->(3,4)->(4,4). Press Highlight Next Tile if stuck, or engage 110V Backup for temporary wing lighting.',
          ],
          rewardText: '220V Hospital Grid Active Across All 4 Wings!',
          solved: panel.solved,
        },
        this.buildPuzzleContext()
      );
      return;
    }

    // 3a. Interact with Central Corridor 110V Emergency Backup Transfer Box
    const relay = this.getNearbyBackupRelay();
    if (relay) {
      this.toggleBackupRelayFromWorld();
      return;
    }

    // 3b. Interact with interactive Puzzle Stations (keypads, locks, terminals, card readers)
    const nearbyPuzzle = this.getNearbyPuzzleStation();
    if (nearbyPuzzle && !nearbyPuzzle.solved) {
      this.audio.playPuzzleKeyBeep(false);
      this.notifyMonsterNoise(this.player.x, this.player.y, 180, 'sound');
      this.clearInputs();
      this.setPaused(true);
      this.callbacks.onOpenPuzzle?.(nearbyPuzzle, this.buildPuzzleContext());
      return;
    }

    // 3c. Interact with Level 3 Secret Service Hatch (Elevator B escape route)
    const nearbyHatch = this.getNearbySecretHatch();
    if (nearbyHatch) {
      const hasBlueprint = Boolean(
        this.level.evidenceItems?.some(
          (ev) => ev.id === nearbyHatch.requiredEvidenceId && ev.collected
        )
      );
      if (!hasBlueprint) {
        this.audio.playSuspenseStinger(false);
        this.statusBanner =
          'Concealed Service Hatch — Find the Sub-Level Blueprint in Room 102 first.';
        this.statusBannerTimer = 3.2;
        this.emitHudSnapshot();
        return;
      }
      const hasMasterKey = Boolean(this.level.keyItems?.some((k) => k.collected));
      const powerOk = Boolean(this.level.powerPanel?.solved);
      if (!hasMasterKey && !powerOk) {
        this.audio.playSuspenseStinger(false);
        this.statusBanner =
          'Elevator B Hatch Locked — Need Brass ICU Key (Reception) or 220V Power.';
        this.statusBannerTimer = 3.4;
        this.emitHudSnapshot();
        return;
      }
      this.running = false;
      this.audio.playVictoryChime();
      this.audio.stopAmbience();
      this.callbacks.onVictory(this.buildLevelResultPayload('SECRET_HATCH'));
      return;
    }

    // 4. Enter nearby hiding spot
    const hidingSpot = this.getNearbyHidingSpot();
    if (hidingSpot) {
      this.player.preHidePos = { x: this.player.x, y: this.player.y };
      this.player.x = hidingSpot.x + hidingSpot.w / 2;
      this.player.y = hidingSpot.y + hidingSpot.h / 2;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.isHiding = true;
      this.player.hidingSpot = hidingSpot;
      this.player.flashlightOn = false;
      this.audio.playDoorCreak(false);

      if (this.monster.active) {
        const dist = Math.hypot(
          this.monster.x - this.player.x,
          this.monster.y - this.player.y
        );
        const senseMult = this.getDifficultyProfile().senseMult;
        const saw =
          this.monster.state === 'CHASE' &&
          dist < 155 * senseMult &&
          this.hasLineOfSight(
            this.monster.x,
            this.monster.y,
            this.player.preHidePos.x,
            this.player.preHidePos.y
          );
        this.monster.sawPlayerHide = saw;
        if (this.monster.state === 'CHASE' && !saw) {
          this.beginSearchingNearbyHidingSpots(
            this.player.preHidePos.x,
            this.player.preHidePos.y
          );
        } else if (this.monster.state !== 'CHASE') {
          this.emitAcousticEvent(
            this.player.preHidePos.x,
            this.player.preHidePos.y,
            240,
            'door'
          );
        }
      }

      this.statusBanner = `Hiding inside ${hidingSpot.label}. Press E to exit.`;
      this.statusBannerTimer = 2.8;
      this.emitHudSnapshot();
      return;
    }

    // 5. Interact with doors
    const door = this.getNearbyDoor();
    if (!door) return;

    const doorCx = door.x + door.w / 2;
    const doorCy = door.y + door.h / 2;
    const doorPan = Math.max(-0.95, Math.min(0.95, (doorCx - this.player.x) / 280));
    this.audio.playDoorCreak(door.isTrueExit && !door.isLocked, doorPan);
    this.emitAcousticEvent(
      doorCx,
      doorCy,
      365,
      'door',
      'Door noise echoed down the corridor!'
    );

    if (door.isTrueExit) {
      // Check Level 3 requirements (3 Access Cards + 220V Central & Exit Power + Card Console)
      if (this.level.id === 3) {
        const exitConsole = this.level.puzzleStations?.find(
          (s) => s.id === 'l3-emergency-exit'
        );
        if (exitConsole && !exitConsole.solved) {
          this.audio.playPuzzleKeyBeep(false);
          this.clearInputs();
          this.setPaused(true);
          this.callbacks.onOpenPuzzle?.(exitConsole, this.buildPuzzleContext());
          return;
        }
        const cards = this.level.accessCards ?? [];
        const collected = cards.filter((c) => c.collected).length;
        const exitWing = this.electricalGrid.wings.CENTRAL_EXIT;
        const powerOk = Boolean(
          this.level.powerPanel?.solved && exitWing === 'ACTIVE'
        );
        if (collected < cards.length || !powerOk) {
          this.audio.playSuspenseStinger(false);
          const missing: string[] = [];
          if (collected < cards.length) {
            missing.push(`${cards.length - collected} access card(s)`);
          }
          if (!powerOk) {
            missing.push(
              exitWing === 'BACKUP'
                ? '220V Main Power (110V Backup insufficient)'
                : exitWing === 'TRIPPED'
                  ? 'reset tripped Central & Exit breaker'
                  : '220V Hospital Breaker power'
            );
          }
          this.statusBanner = `Emergency Exit Locked — Need ${missing.join(' & ')}.`;
          this.statusBannerTimer = 3.6;
          this.emitHudSnapshot();
          return;
        }
      }

      this.running = false;
      this.audio.playVictoryChime();
      this.audio.stopAmbience();
      this.callbacks.onVictory(this.buildLevelResultPayload('MAIN_EXIT'));
      return;
    }

    // Decoy / locked door interaction
    door.inspected = true;
    if (door.emitsFalseWhisper) {
      this.applyDamage(15, 'A mimic whisper lashed back from the cursed door!');
      this.statusBanner = `${door.label} is a cursed decoy! Trust steady blue whispers.`;
      this.statusBannerTimer = 3.5;
    } else if (door.isSwinging) {
      door.swingOpen = !door.swingOpen;
      this.statusBanner = `${door.label} creaked ${door.swingOpen ? 'open' : 'shut'}.`;
      this.statusBannerTimer = 2.0;
    } else {
      this.audio.playSuspenseStinger(false);
      this.statusBanner = `${door.label} is bolted shut. Follow the faint blue whispers.`;
      this.statusBannerTimer = 3.0;
    }
    this.emitHudSnapshot();
  }

  public dropDecoyObject(): void {
    if (!this.running || this.paused) return;
    if (this.player.isHiding) {
      this.statusBanner = 'Cannot throw a decoy while inside hiding!';
      this.statusBannerTimer = 1.8;
      this.emitHudSnapshot();
      return;
    }
    if (this.player.decoyCount <= 0) {
      this.statusBanner = 'No decoy objects left — search wards for glass bottles.';
      this.statusBannerTimer = 2.1;
      this.emitHudSnapshot();
      return;
    }

    this.audio.init();
    this.player.decoyCount -= 1;

    const aim = this.player.angle;
    const spawnDist = 20;
    const sx = this.player.x + Math.cos(aim) * spawnDist;
    const sy = this.player.y + Math.sin(aim) * spawnDist;
    const free = this.isPointFreeForAgent(sx, sy, 6);

    this.thrownDecoys.push({
      x: free ? sx : this.player.x,
      y: free ? sy : this.player.y,
      vx: free ? Math.cos(aim) * 265 : Math.cos(aim) * 60,
      vy: free ? Math.sin(aim) * 265 : Math.sin(aim) * 60,
      age: 0,
      bounced: false,
      triggered: false,
    });

    this.emitHudSnapshot();
  }

  public resizeViewport(width: number, height: number): void {
    const w = Math.max(360, Math.floor(width));
    const h = Math.max(280, Math.floor(height));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.lightCanvas.width = w;
      this.lightCanvas.height = h;
    }
  }

  private buildEnvironmentTextures(levelId: number): void {
    // 1. Pre-baked weathered floor tile/concrete pattern (5x5 tiles = 240x240)
    const tile = 48;
    const fSize = tile * 5;
    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = fSize;
    floorCanvas.height = fSize;
    const fCtx = floorCanvas.getContext('2d');

    if (fCtx) {
      fCtx.fillStyle = levelId === 3 ? '#0c1218' : '#0e131b';
      fCtx.fillRect(0, 0, fSize, fSize);

      for (let gx = 0; gx < 5; gx++) {
        for (let gy = 0; gy < 5; gy++) {
          const tx = gx * tile;
          const ty = gy * tile;
          const seed = (gx * 73 + gy * 139 + levelId * 31) % 29;

          // Subtle aged tile hue shifts (scuffed / stained linoleum)
          if (seed < 8) {
            fCtx.fillStyle =
              levelId === 3
                ? 'rgba(20, 32, 42, 0.42)'
                : 'rgba(24, 31, 44, 0.36)';
            fCtx.fillRect(tx + 1, ty + 1, tile - 2, tile - 2);
          } else if (seed > 21) {
            fCtx.fillStyle = 'rgba(4, 6, 10, 0.34)';
            fCtx.fillRect(tx + 1, ty + 1, tile - 2, tile - 2);
          }

          // Top-left faint worn edge sheen
          fCtx.strokeStyle = 'rgba(148, 163, 184, 0.032)';
          fCtx.lineWidth = 1;
          fCtx.beginPath();
          fCtx.moveTo(tx + 1.5, ty + tile - 1.5);
          fCtx.lineTo(tx + 1.5, ty + 1.5);
          fCtx.lineTo(tx + tile - 1.5, ty + 1.5);
          fCtx.stroke();

          // Dark grout joint
          fCtx.strokeStyle = 'rgba(3, 5, 9, 0.85)';
          fCtx.lineWidth = 1.2;
          fCtx.strokeRect(tx + 0.5, ty + 0.5, tile - 1, tile - 1);

          // Hairline cracks on select tiles
          if (seed === 3 || seed === 14 || seed === 24) {
            fCtx.strokeStyle = 'rgba(2, 4, 8, 0.72)';
            fCtx.lineWidth = 1;
            fCtx.beginPath();
            fCtx.moveTo(tx + 6, ty + 8);
            fCtx.lineTo(tx + 18, ty + 19);
            fCtx.lineTo(tx + 24, ty + 31);
            fCtx.lineTo(tx + 38, ty + 40);
            fCtx.moveTo(tx + 18, ty + 19);
            fCtx.lineTo(tx + 31, ty + 14);
            fCtx.stroke();
          }

          // Water/grime blotch on a few tiles
          if (seed === 7 || seed === 19) {
            const stain = fCtx.createRadialGradient(
              tx + 26,
              ty + 24,
              2,
              tx + 26,
              ty + 24,
              20
            );
            stain.addColorStop(0, 'rgba(6, 9, 12, 0.44)');
            stain.addColorStop(1, 'rgba(6, 9, 12, 0)');
            fCtx.fillStyle = stain;
            fCtx.fillRect(tx, ty, tile, tile);
          }
        }
      }

      // Fine concrete mineral grain
      for (let i = 0; i < 420; i++) {
        const px = (i * 97 + 13) % fSize;
        const py = (i * 53 + 29) % fSize;
        fCtx.fillStyle =
          i % 3 === 0 ? 'rgba(148, 163, 184, 0.035)' : 'rgba(2, 4, 7, 0.25)';
        fCtx.fillRect(px, py, i % 4 === 0 ? 2 : 1, 1);
      }

      this.floorPattern = this.ctx.createPattern(floorCanvas, 'repeat');
    }

    // 2. Pre-baked weathered concrete/plaster wall pattern (96x96)
    const wSize = 96;
    const wallCanvas = document.createElement('canvas');
    wallCanvas.width = wSize;
    wallCanvas.height = wSize;
    const wCtx = wallCanvas.getContext('2d');

    if (wCtx) {
      wCtx.fillStyle = '#151b26';
      wCtx.fillRect(0, 0, wSize, wSize);

      // Subtle concrete block bands
      wCtx.strokeStyle = 'rgba(7, 10, 16, 0.55)';
      wCtx.lineWidth = 1;
      for (let y = 0; y < wSize; y += 24) {
        wCtx.beginPath();
        wCtx.moveTo(0, y + 0.5);
        wCtx.lineTo(wSize, y + 0.5);
        wCtx.stroke();
      }

      // Vertical damp streaks
      for (let x = 10; x < wSize; x += 22) {
        const streak = wCtx.createLinearGradient(x, 0, x, wSize);
        streak.addColorStop(0, 'rgba(4, 7, 12, 0.35)');
        streak.addColorStop(0.6, 'rgba(9, 13, 20, 0.08)');
        streak.addColorStop(1, 'rgba(4, 7, 12, 0.28)');
        wCtx.fillStyle = streak;
        wCtx.fillRect(x, 0, 5, wSize);
      }

      // Plaster pitting & grain
      for (let i = 0; i < 160; i++) {
        const px = (i * 41 + 7) % wSize;
        const py = (i * 67 + 11) % wSize;
        wCtx.fillStyle =
          i % 2 === 0 ? 'rgba(255, 255, 255, 0.025)' : 'rgba(0, 0, 0, 0.24)';
        wCtx.fillRect(px, py, 2, 1);
      }

      this.wallPattern = this.ctx.createPattern(wallCanvas, 'repeat');
    }
  }

  private initParticles(): void {
    this.fogPuffs = [];
    this.dustMotes = [];
    this.ripples = [];

    const fogCount = this.level.singleScreen ? 32 : 64;
    for (let i = 0; i < fogCount; i++) {
      this.fogPuffs.push({
        x: Math.random() * this.level.worldWidth,
        y: Math.random() * this.level.worldHeight,
        vx: (Math.random() - 0.5) * 18 + (i % 3 === 0 ? 6 : -3),
        vy: (Math.random() - 0.5) * 9,
        radius: 105 + Math.random() * 165,
        alpha: 0.045 + Math.random() * 0.075,
      });
    }

    const dustCount = this.level.singleScreen ? 75 : 165;
    for (let i = 0; i < dustCount; i++) {
      this.dustMotes.push({
        x: Math.random() * this.level.worldWidth,
        y: Math.random() * this.level.worldHeight,
        vx: (Math.random() - 0.5) * 12,
        vy: (Math.random() - 0.5) * 10 - 1.5,
        size: 0.9 + Math.random() * 1.7,
        alpha: 0.14 + Math.random() * 0.28,
      });
    }

    // Exterior heavy storm rain streaks around building perimeter & outside windows
    this.rainDrops = [];
    this.rainSplashes = [];
    const rainMargin = 280;
    const rainCount = this.level.singleScreen ? 190 : 320;
    for (let i = 0; i < rainCount; i++) {
      this.rainDrops.push({
        x: -rainMargin + Math.random() * (this.level.worldWidth + rainMargin * 2),
        y: -rainMargin + Math.random() * (this.level.worldHeight + rainMargin * 2),
        len: 16 + Math.random() * 18,
        speed: 620 + Math.random() * 320,
        alpha: 0.24 + Math.random() * 0.34,
      });
    }

    // Corridor & room ceiling water drips (placed over puddles + damp hospital wing ceilings)
    this.corridorDrips = [];
    for (let i = 0; i < this.level.puddles.length; i++) {
      const p = this.level.puddles[i];
      this.corridorDrips.push({
        x: p.x + (i % 2 === 0 ? -8 : 10),
        y: p.y + (i % 2 === 0 ? 3 : -4),
        timer: Math.random() * 1.8,
        interval: 1.5 + Math.random() * 1.7,
        fallProgress: 0,
        falling: false,
        rippleAge: 99,
      });
    }
    const extraDripSpots =
      this.level.id === 3
        ? [
            { x: 255, y: 220 },
            { x: 705, y: 255 },
            { x: 1180, y: 245 },
            { x: 1840, y: 215 },
            { x: 350, y: 840 },
          ]
        : this.level.id === 2
          ? [
              { x: 520, y: 400 },
              { x: 1090, y: 230 },
              { x: 1760, y: 580 },
            ]
          : [{ x: 530, y: 185 }];
    for (const spot of extraDripSpots) {
      this.corridorDrips.push({
        x: spot.x,
        y: spot.y,
        timer: Math.random() * 2.4,
        interval: 2.1 + Math.random() * 2.2,
        fallProgress: 0,
        falling: false,
        rippleAge: 99,
      });
    }

    // Broken window draft mist particles
    this.windowDrafts = [];
    for (const win of this.level.windows ?? []) {
      if (!win.broken) continue;
      const isTop = win.y < this.level.worldHeight / 2;
      for (let i = 0; i < 6; i++) {
        this.windowDrafts.push({
          x: win.x + Math.random() * win.w,
          y: win.y + (isTop ? win.h + 4 : -4),
          vx: (Math.random() - 0.2) * 36,
          vy: (isTop ? 1 : -1) * (42 + Math.random() * 38),
          age: Math.random() * 1.1,
          maxAge: 0.9 + Math.random() * 0.6,
        });
      }
    }
  }

  private loop = (timestamp: number): void => {
    if (!this.running) return;
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!this.paused) {
      this.update(dt);
    }
    this.render();

    if (this.running) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private update(dt: number): void {
    this.elapsedTime += dt;

    // Survival timer (Level 2)
    if (this.timeRemaining !== null) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.running = false;
        this.audio.playDamageHit();
        this.audio.stopAmbience();
        this.callbacks.onGameOver(
          this.buildLevelResultPayload(
            'DEFEAT',
            'Time expired. Darkness swallowed the corridor.'
          )
        );
        return;
      }
    }

    if (this.player.invulnTimer > 0) {
      this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    }
    if (this.player.damageFlash > 0) {
      this.player.damageFlash = Math.max(0, this.player.damageFlash - dt * 2.2);
    }
    if (this.jumpScareAlpha > 0) {
      this.jumpScareAlpha = Math.max(0, this.jumpScareAlpha - dt * 2.1);
    }
    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 18);
    }
    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) {
        this.statusBanner = null;
      }
    }
    if (this.activePulseAge > 0) {
      this.activePulseAge = Math.max(0, this.activePulseAge - dt * 0.9);
    }
    if (this.playerNoiseLevel > 0) {
      this.playerNoiseLevel = Math.max(0, this.playerNoiseLevel - dt * 0.95);
    }

    // Power outage surge decay in Level 2 & Level 3 (triggered & paced by HorrorDirector)
    if (this.globalPowerOutageTimer > 0) {
      this.globalPowerOutageTimer = Math.max(0, this.globalPowerOutageTimer - dt);
    }

    // Temporary recovery buffs (Painkiller HoT regen & Adrenaline surge)
    if (this.player.regenTimer > 0 && this.player.health > 0) {
      this.player.regenTimer = Math.max(0, this.player.regenTimer - dt);
      this.player.health = Math.min(
        this.player.maxHealth,
        this.player.health + this.player.regenRate * dt
      );
    }
    if (this.player.adrenalineTimer > 0) {
      this.player.adrenalineTimer = Math.max(0, this.player.adrenalineTimer - dt);
      this.player.stamina = Math.min(
        this.player.maxStamina,
        this.player.stamina + 20 * dt
      );
    }

    // Panicked breathing & injured heartbeat pulse when wounded or exhausted
    if (!this.player.isHiding) {
      if (this.player.health <= 55) {
        this.player.injuredHeartbeatTimer -= dt;
        if (this.player.injuredHeartbeatTimer <= 0) {
          this.player.injuredHeartbeatTimer =
            this.player.health <= 30 ? 0.6 : 0.96;
          if (!this.monster.active || this.monster.state !== 'CHASE') {
            this.audio.playHeartbeat();
          }
        }
      }
      if (this.player.health <= 38 || this.player.isExhausted) {
        this.audio.playScaryBreathing({
          kind: 'player_panicked',
          intensity: Math.max(
            this.player.isExhausted ? 0.62 : 0.45,
            1 - this.player.health / 45
          ),
        });
      }
    }

    this.updateFlashlightBattery(dt);
    this.updatePlayer(dt);
    this.updateAccessCards();
    this.updateKeyItems();
    this.updateBatteryPickups();
    this.updateRecoveryItems();
    this.updateDecoyPickups();
    this.updateEvidenceItems();
    this.updateClueDiscovery();
    this.updateThrownDecoys(dt);
    this.updateSwingingDoors(dt);
    this.updateDirector(dt);
    this.updateElectricalSystem(dt);
    if (this.blockerStunTimer > 0) {
      this.blockerStunTimer = Math.max(0, this.blockerStunTimer - dt);
    }
    this.updateMovingBlockers(dt);
    this.updateWeather(dt);
    this.updateHospitalMonster(dt);
    this.updateShadows(dt);
    this.updateWhispers(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private getFlashlightProfile(): {
    range: number;
    spread: number;
    innerSpread: number;
    drainPerSec: number;
    alphaScale: number;
    detectRange: number;
    tintRgb: string;
  } {
    switch (this.player.flashlightBrightness) {
      case 'LOW':
        return {
          range: 245,
          spread: 0.38,
          innerSpread: 0.16,
          drainPerSec: 0.75,
          alphaScale: 0.65,
          detectRange: 205,
          tintRgb: '253, 230, 138',
        };
      case 'HIGH':
        return {
          range: 485,
          spread: 0.56,
          innerSpread: 0.25,
          drainPerSec: 3.1,
          alphaScale: 1.0,
          detectRange: 405,
          tintRgb: '241, 245, 249',
        };
      case 'MEDIUM':
      default:
        return {
          range: 370,
          spread: 0.49,
          innerSpread: 0.21,
          drainPerSec: 1.65,
          alphaScale: 0.94,
          detectRange: 315,
          tintRgb: '219, 234, 254',
        };
    }
  }

  private evaluateFlashlightBeam(): {
    active: boolean;
    strength: number;
    sputtering: boolean;
  } {
    if (
      !this.player.flashlightOn ||
      this.player.isHiding ||
      this.player.flashlightBattery <= 0.1
    ) {
      return { active: false, strength: 0, sputtering: false };
    }

    const battery = this.player.flashlightBattery;
    const profile = this.getFlashlightProfile();
    let strength = profile.alphaScale;
    let sputtering = false;

    if (battery <= 25) {
      const lowFactor = 0.55 + 0.45 * (battery / 25);
      strength *= lowFactor;

      const w1 = Math.sin(this.elapsedTime * 31.4) * Math.sin(this.elapsedTime * 11.7);
      const w2 = Math.sin(this.elapsedTime * 47.2 + 1.1);
      if (battery <= 10) {
        if (w1 > 0.22 || w2 > 0.82) {
          strength *= 0.14;
          sputtering = true;
        } else if (w1 < -0.35) {
          strength *= 0.45;
          sputtering = true;
        }
      } else if (w1 > 0.55) {
        strength *= 0.3;
        sputtering = true;
      }
    }

    return { active: true, strength: Math.max(0.08, strength), sputtering };
  }

  private updateFlashlightBattery(dt: number): void {
    if (!this.player.flashlightOn || this.player.isHiding) return;
    if (this.player.flashlightBattery <= 0) return;

    const profile = this.getFlashlightProfile();
    const diff = this.getDifficultyProfile();
    this.player.flashlightBattery = Math.max(
      0,
      this.player.flashlightBattery - profile.drainPerSec * diff.batteryDrainMult * dt
    );

    if (this.player.flashlightBattery <= 25 && !this.lowBatteryWarned25) {
      this.lowBatteryWarned25 = true;
      this.audio.playLowBatteryWarning();
      this.statusBanner =
        'Low Battery (25%) — Lower brightness (B) or find a battery pack!';
      this.statusBannerTimer = 3.2;
    }

    if (this.player.flashlightBattery <= 10 && !this.lowBatteryWarned10) {
      this.lowBatteryWarned10 = true;
      this.audio.playLowBatteryWarning();
      this.statusBanner = 'Critical Battery (<10%) — Flashlight is failing!';
      this.statusBannerTimer = 3.2;
    }

    if (this.player.flashlightBattery <= 0) {
      this.player.flashlightOn = false;
      this.audio.playSwitchClick();
      this.statusBanner =
        'Flashlight battery depleted! Find a battery pack to recharge.';
      this.statusBannerTimer = 3.6;
      this.emitHudSnapshot();
    }
  }

  private updatePlayer(dt: number): void {
    const smoothLerp = (current: number, target: number, rate: number) =>
      current + (target - current) * (1 - Math.exp(-rate * dt));

    if (this.player.hurtTimer > 0) {
      this.player.hurtTimer = Math.max(0, this.player.hurtTimer - dt);
    }

    // Smoothly blend flashlight grip posture & crouch posture even while transitioning
    const wantFlashlightPose =
      this.player.flashlightOn && !this.player.isHiding && this.player.flashlightBattery > 0.2 ? 1 : 0;
    this.player.flashlightBlend = smoothLerp(this.player.flashlightBlend, wantFlashlightPose, 12);
    this.player.hideBlend = smoothLerp(this.player.hideBlend, this.player.isHiding ? 1 : 0, 11);

    if (this.player.isHiding) {
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.isSprinting = false;
      this.player.walkBlend = smoothLerp(this.player.walkBlend, 0, 12);
      this.player.runBlend = smoothLerp(this.player.runBlend, 0, 14);
      this.player.crouchBlend = smoothLerp(this.player.crouchBlend, 1, 10);
      this.player.stamina = Math.min(
        this.player.maxStamina,
        this.player.stamina + 28 * dt
      );
      if (this.player.isExhausted && this.player.stamina >= 25) {
        this.player.isExhausted = false;
      }
      return;
    }

    let moveX = this.touchVector.x;
    let moveY = this.touchVector.y;

    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) moveX -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) moveX += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) moveY -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) moveY += 1;

    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }

    const wantsSprint =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.touchSprinting;
    const isMovingInput = mag > 0.12;
    const hasAdrenaline = this.player.adrenalineTimer > 0;
    const canSprint =
      wantsSprint &&
      isMovingInput &&
      (!this.player.isExhausted || hasAdrenaline) &&
      (this.player.stamina > 0.5 || hasAdrenaline);

    // Sprinting automatically stands the player out of crouch
    if (canSprint && this.player.isCrouching) {
      this.player.isCrouching = false;
    }

    this.player.isSprinting = canSprint;

    if (canSprint) {
      if (!hasAdrenaline) {
        const drainRate =
          this.difficulty === 'EASY'
            ? 17
            : this.difficulty === 'HARD'
              ? 25
              : this.difficulty === 'NIGHTMARE'
                ? 27
                : 22;
        this.player.stamina = Math.max(0, this.player.stamina - drainRate * dt);
        if (this.player.stamina <= 0) {
          this.player.stamina = 0;
          this.player.isExhausted = true;
          this.player.isSprinting = false;
          this.statusBanner = 'Out of stamina — slow down to recover breath.';
          this.statusBannerTimer = 2.4;
          this.audio.playScaryBreathing({
            kind: 'player_panicked',
            intensity: 0.78,
          });
        }
      }
    } else {
      const regenPerSec = isMovingInput
        ? this.difficulty === 'EASY'
          ? 18
          : this.difficulty === 'HARD' || this.difficulty === 'NIGHTMARE'
            ? 13
            : 15
        : 27;
      this.player.stamina = Math.min(
        this.player.maxStamina,
        this.player.stamina + regenPerSec * dt
      );
      if (this.player.isExhausted && this.player.stamina >= 25) {
        this.player.isExhausted = false;
      }
    }

    const hurtSlow =
      this.player.health <= 25 && !hasAdrenaline ? 0.88 : 1.0;
    const baseWalk = this.player.isCrouching
      ? 114
      : this.player.isExhausted && wantsSprint
        ? 150
        : 176;
    const sprintSpeed = hasAdrenaline ? 282 : 254;
    const speed = (canSprint ? sprintSpeed : baseWalk) * hurtSlow;

    const targetVx = moveX * speed;
    const targetVy = moveY * speed;

    const accel = Math.min(1, dt * 14);
    this.player.vx += (targetVx - this.player.vx) * accel;
    this.player.vy += (targetVy - this.player.vy) * accel;

    const prevX = this.player.x;
    const prevY = this.player.y;

    this.player.x += this.player.vx * dt;
    this.resolveObstacleCollisions('x');

    this.player.y += this.player.vy * dt;
    this.resolveObstacleCollisions('y');

    this.player.x = Math.max(
      this.player.radius,
      Math.min(this.level.worldWidth - this.player.radius, this.player.x)
    );
    this.player.y = Math.max(
      this.player.radius,
      Math.min(this.level.worldHeight - this.player.radius, this.player.y)
    );

    const movedDist = Math.hypot(this.player.x - prevX, this.player.y - prevY);
    const actualSpeed = movedDist / Math.max(0.001, dt);

    // Smooth locomotion animation blend updates
    const walkNorm = Math.min(1, actualSpeed / 160);
    const runNorm = canSprint ? Math.min(1, actualSpeed / 225) : 0;
    this.player.walkBlend = smoothLerp(this.player.walkBlend, walkNorm, 11);
    this.player.runBlend = smoothLerp(this.player.runBlend, runNorm, 10);
    this.player.crouchBlend = smoothLerp(
      this.player.crouchBlend,
      this.player.isCrouching ? 1 : 0,
      11
    );

    if (movedDist > 0.25) {
      const strideRate = canSprint ? 0.165 : this.player.isCrouching ? 0.125 : 0.14;
      this.player.stridePhase += movedDist * strideRate;
      this.player.stepDistance += movedDist;
      const stepInterval = canSprint ? 36 : this.player.isCrouching ? 54 : 46;
      if (this.player.stepDistance >= stepInterval) {
        this.player.stepDistance = 0;
        const inPuddle = this.isPlayerInPuddle();
        this.audio.playFootstep(inPuddle, canSprint);

        // Crouching makes footsteps much quieter; sprinting & puddles carry far
        const noiseRange = canSprint
          ? inPuddle
            ? 515
            : 415
          : this.player.isCrouching
            ? inPuddle
              ? 155
              : 92
            : inPuddle
              ? 285
              : 185;
        this.emitAcousticEvent(
          this.player.x,
          this.player.y,
          noiseRange,
          'footsteps',
          inPuddle && !this.player.isCrouching
            ? 'Your splash echoed down the corridor!'
            : canSprint
              ? 'Heavy sprinting footsteps alerted nearby ears...'
              : undefined
        );
      }
      if (!this.useMouseAim && mag > 0.1) {
        this.player.targetAngle = Math.atan2(moveY, moveX);
      }
    }

    if (this.useMouseAim && this.mouseWorld) {
      this.player.targetAngle = Math.atan2(
        this.mouseWorld.y - this.player.y,
        this.mouseWorld.x - this.player.x
      );
    }

    let diff = this.player.targetAngle - this.player.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.player.angle += diff * Math.min(1, dt * 12);
  }

  private resolveObstacleCollisions(axis: 'x' | 'y'): void {
    this.resolveCircleObstacles(this.player, this.player.radius, axis);
  }

  private resolveCircleObstacles(
    pos: { x: number; y: number },
    r: number,
    axis: 'x' | 'y'
  ): void {
    for (const obs of this.level.obstacles) {
      const closestX = Math.max(obs.x, Math.min(pos.x, obs.x + obs.w));
      const closestY = Math.max(obs.y, Math.min(pos.y, obs.y + obs.h));
      const dx = pos.x - closestX;
      const dy = pos.y - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < r * r) {
        if (distSq === 0) {
          if (axis === 'x') {
            const leftDist = Math.abs(pos.x - obs.x);
            const rightDist = Math.abs(obs.x + obs.w - pos.x);
            pos.x = leftDist < rightDist ? obs.x - r : obs.x + obs.w + r;
          } else {
            const topDist = Math.abs(pos.y - obs.y);
            const botDist = Math.abs(obs.y + obs.h - pos.y);
            pos.y = topDist < botDist ? obs.y - r : obs.y + obs.h + r;
          }
        } else {
          const dist = Math.sqrt(distSq);
          const overlap = r - dist;
          pos.x += (dx / dist) * overlap;
          pos.y += (dy / dist) * overlap;
        }
      }
    }
  }

  private isAccessCardLocked(card: AccessCardItem): boolean {
    if (!card.lockedByPuzzleId) return false;
    const station = this.level.puzzleStations?.find(
      (s) => s.id === card.lockedByPuzzleId
    );
    return Boolean(station && !station.solved);
  }

  private updateAccessCards(): void {
    if (!this.level.accessCards || this.player.isHiding) return;
    for (const card of this.level.accessCards) {
      if (card.collected || this.isAccessCardLocked(card)) continue;
      const dist = Math.hypot(this.player.x - card.x, this.player.y - card.y);
      if (dist < 34) {
        this.collectAccessCard(card);
      }
    }
  }

  private collectAccessCard(card: AccessCardItem): void {
    if (card.collected) return;
    card.collected = true;
    this.audio.playCardPickup();

    const cards = this.level.accessCards ?? [];
    const count = cards.filter((c) => c.collected).length;
    const powerSolved = Boolean(this.level.powerPanel?.solved);

    if (count >= cards.length && powerSolved) {
      this.statusBanner = `${card.label} collected (${count}/${cards.length})! Head to the East Exit Card Console.`;
    } else if (count >= cards.length) {
      this.statusBanner = `All 3 Access Cards found! Now restore 220V Generator Power in the South-East.`;
    } else {
      this.statusBanner = `Collected ${card.label} (${count}/${cards.length})`;
    }
    this.statusBannerTimer = 4.0;

    // Trigger unexpected jump scare on 2nd card collected
    if (count === 2 && !this.jumpScareTriggered) {
      this.triggerJumpScare('Something shrieked in the corridor!');
    }
    this.director.notifyProgressMilestone(this.computeProgressRatio(), this.difficulty);
    this.emitHudSnapshot();
  }

  private updateKeyItems(): void {
    if (!this.level.keyItems || this.player.isHiding) return;
    for (const key of this.level.keyItems) {
      if (key.collected) continue;
      if (Math.hypot(this.player.x - key.x, this.player.y - key.y) < 32) {
        this.collectKeyItem(key);
      }
    }
  }

  private collectKeyItem(key: KeyItem): void {
    if (key.collected) return;
    key.collected = true;
    this.audio.playKeyPickup();
    this.statusBanner = `Collected ${key.label}! Unlocks the ICU Supply Chest.`;
    this.statusBannerTimer = 3.6;
    this.emitHudSnapshot();
  }

  private updateBatteryPickups(): void {
    if (!this.level.batteryPickups || this.player.isHiding) return;
    if (this.player.flashlightBattery >= 96) return;
    for (const bat of this.level.batteryPickups) {
      if (bat.collected) continue;
      if (Math.hypot(this.player.x - bat.x, this.player.y - bat.y) < 32) {
        this.collectBatteryPickup(bat, false);
      }
    }
  }

  private updateRecoveryItems(): void {
    if (!this.level.recoveryItems || this.player.isHiding) return;
    for (const item of this.level.recoveryItems) {
      if (item.collected) continue;
      const dist = Math.hypot(this.player.x - item.x, this.player.y - item.y);
      if (dist >= 32) continue;
      if (item.kind === 'adrenaline') {
        if (this.player.stamina < 85 || this.player.health < 85) {
          this.collectRecoveryItem(item, false);
        }
      } else if (this.player.health < 95) {
        this.collectRecoveryItem(item, false);
      }
    }
  }

  private updateDecoyPickups(): void {
    if (!this.level.decoyPickups || this.player.isHiding) return;
    for (const decoy of this.level.decoyPickups) {
      if (decoy.collected) continue;
      if (Math.hypot(this.player.x - decoy.x, this.player.y - decoy.y) < 32) {
        this.collectDecoyPickup(decoy);
      }
    }
  }

  private collectDecoyPickup(decoy: DecoyItem): void {
    if (decoy.collected) return;
    decoy.collected = true;
    this.player.decoyCount += decoy.count;
    this.audio.playKeyPickup();
    this.statusBanner = `Picked up ${decoy.label} (+${decoy.count}). Press Q to throw lure!`;
    this.statusBannerTimer = 3.2;
    this.emitHudSnapshot();
  }

  private updateEvidenceItems(): void {
    if (!this.level.evidenceItems || this.player.isHiding) return;
    for (const ev of this.level.evidenceItems) {
      if (ev.collected) continue;
      if (Math.hypot(this.player.x - ev.x, this.player.y - ev.y) < 34) {
        this.collectEvidenceItem(ev);
      }
    }
  }

  private collectEvidenceItem(ev: EvidenceItem): void {
    if (ev.collected) return;
    ev.collected = true;
    this.audio.playEvidencePickup();
    const list = this.level.evidenceItems ?? [];
    const count = list.filter((e) => e.collected).length;
    this.statusBanner = `Evidence Secured: ${ev.title} (${count}/${list.length})`;
    this.statusBannerTimer = 3.6;
    this.director.notifyProgressMilestone(this.computeProgressRatio(), this.difficulty);
    this.emitHudSnapshot();
  }

  private updateClueDiscovery(): void {
    if (!this.level.bloodStains || this.player.isHiding) return;
    let discoveredAny = false;
    for (const bs of this.level.bloodStains) {
      if (!bs.id || !bs.clueText || bs.discovered) continue;
      const detected = bs.hiddenUntilLit
        ? this.isPointInFlashlightBeam(bs.x, bs.y, 18) > 0.24
        : Math.hypot(this.player.x - bs.x, this.player.y - bs.y) < 110;
      if (detected) {
        bs.discovered = true;
        this.discoveredClueIds.add(bs.id);
        this.audio.playCluePing();
        discoveredAny = true;
        if (!this.statusBanner) {
          this.statusBanner = `Clue Uncovered: ${bs.clueText}`;
          this.statusBannerTimer = 2.6;
        }
      }
    }
    if (discoveredAny) {
      this.emitHudSnapshot();
    }
  }

  public getDiscoveredClueIds(): string[] {
    return Array.from(this.discoveredClueIds);
  }

  private buildLevelResultPayload(
    escapeRoute: EscapeRouteKind,
    reason?: string
  ): LevelResult {
    const cards = this.level.accessCards ?? [];
    const evList = this.level.evidenceItems ?? [];
    const collectedEv = evList.filter((e) => e.collected);
    const clueTotal = (this.level.bloodStains ?? []).filter((b) =>
      Boolean(b.id && b.clueText)
    ).length;

    const stations = this.level.puzzleStations ?? [];
    const completedObjectiveLabels: string[] = [];
    for (const st of stations) {
      if (st.solved) {
        completedObjectiveLabels.push(st.label);
      }
    }
    if (this.level.powerPanel?.solved) {
      completedObjectiveLabels.push(this.level.powerPanel.label);
    }
    if (escapeRoute === 'SECRET_HATCH' && this.level.secretHatch) {
      completedObjectiveLabels.push(this.level.secretHatch.label);
    }

    const extraExitObj = this.level.id < 3 ? 1 : 0;
    const victoryExitBonus =
      this.level.id < 3 && escapeRoute !== 'DEFEAT' ? 1 : 0;
    if (this.level.id < 3 && escapeRoute !== 'DEFEAT') {
      completedObjectiveLabels.push('Corridor Exit Reached');
    }

    const objectivesTotal =
      stations.length + (this.level.powerPanel ? 1 : 0) + extraExitObj;
    const objectivesCompleted =
      stations.filter((s) => s.solved).length +
      (this.level.powerPanel?.solved ? 1 : 0) +
      victoryExitBonus;

    return {
      levelId: this.level.id,
      levelName: this.level.name,
      elapsedTime: this.elapsedTime,
      healthRemaining:
        escapeRoute === 'DEFEAT' ? 0 : Math.round(this.player.health),
      difficulty: this.difficulty,
      isNewGamePlus: this.isNewGamePlus,
      reason,
      cardsCollected: cards.filter((c) => c.collected).length,
      totalCards: cards.length,
      evidenceCollectedIds: collectedEv.map((e) => e.id),
      evidenceTitles: collectedEv.map((e) => e.title),
      evidenceTotal: evList.length,
      cluesDiscovered: this.discoveredClueIds.size,
      totalClues: clueTotal,
      objectivesCompleted,
      objectivesTotal,
      completedObjectiveLabels,
      escapeRoute,
    };
  }

  private updateThrownDecoys(dt: number): void {
    for (let i = this.thrownDecoys.length - 1; i >= 0; i--) {
      const d = this.thrownDecoys[i];
      d.age += dt;
      const damp = Math.exp(-3.4 * dt);
      d.vx *= damp;
      d.vy *= damp;

      const nextX = d.x + d.vx * dt;
      const nextY = d.y + d.vy * dt;
      let hitWall = false;

      if (!this.isPointFreeForAgent(nextX, d.y, 5)) {
        d.vx *= -0.45;
        hitWall = true;
      } else {
        d.x = nextX;
      }

      if (!this.isPointFreeForAgent(d.x, nextY, 5)) {
        d.vy *= -0.45;
        hitWall = true;
      } else {
        d.y = nextY;
      }

      const speed = Math.hypot(d.vx, d.vy);
      if ((hitWall && !d.bounced) || d.age >= 0.42 || speed < 26) {
        d.bounced = true;
        if (!d.triggered) {
          d.triggered = true;
          const pan = Math.max(-0.95, Math.min(0.95, (d.x - this.player.x) / 340));
          this.audio.playObjectDrop(pan);
          this.droppedMarkers.push({
            x: d.x,
            y: d.y,
            age: 0,
            maxAge: 6.5,
          });
          this.emitAcousticEvent(
            d.x,
            d.y,
            640,
            'dropped_object',
            'Glass decoy shattered — enemies are converging on the sound!'
          );
        }
      }

      if (d.age >= 0.65 && d.triggered) {
        this.thrownDecoys.splice(i, 1);
      }
    }
  }

  private collectRecoveryItem(item: RecoveryItem, explicitPress: boolean): void {
    if (item.collected) return;
    if (
      item.kind !== 'adrenaline' &&
      this.player.health >= this.player.maxHealth &&
      this.player.regenTimer > 0
    ) {
      if (explicitPress) {
        this.statusBanner = 'Health is already at 100%.';
        this.statusBannerTimer = 2.0;
        this.emitHudSnapshot();
      }
      return;
    }

    item.collected = true;
    this.audio.playRecoveryPickup(item.kind);

    if (item.kind === 'bandage') {
      this.player.health = Math.min(
        this.player.maxHealth,
        this.player.health + item.healAmount
      );
      this.statusBanner = `Applied ${item.label} (+${item.healAmount} HP).`;
    } else if (item.kind === 'painkiller') {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 6);
      this.player.regenTimer = item.durationSeconds;
      this.player.regenRate =
        item.durationSeconds > 0 ? item.healAmount / item.durationSeconds : 3;
      this.player.stamina = Math.min(
        this.player.maxStamina,
        this.player.stamina + item.staminaAmount
      );
      this.statusBanner = `Used ${item.label} — Gradual HP recovery active (${item.durationSeconds}s).`;
    } else {
      // Adrenaline shot
      this.player.health = Math.min(
        this.player.maxHealth,
        this.player.health + item.healAmount
      );
      this.player.stamina = Math.min(
        this.player.maxStamina,
        this.player.stamina + item.staminaAmount
      );
      this.player.isExhausted = false;
      this.player.adrenalineTimer = item.durationSeconds;
      this.statusBanner = `Injected ${item.label} — Unlimited Sprint for ${item.durationSeconds}s!`;
    }
    this.statusBannerTimer = 3.5;
    this.emitHudSnapshot();
  }

  private collectBatteryPickup(bat: BatteryPickup, explicitPress: boolean): void {
    if (bat.collected) return;
    if (this.player.flashlightBattery >= 99.5) {
      if (explicitPress) {
        this.statusBanner = 'Flashlight battery is already at 100%.';
        this.statusBannerTimer = 2.0;
        this.emitHudSnapshot();
      }
      return;
    }

    bat.collected = true;
    this.player.flashlightBattery = Math.min(
      100,
      this.player.flashlightBattery + bat.chargeAmount
    );
    if (this.player.flashlightBattery > 25) this.lowBatteryWarned25 = false;
    if (this.player.flashlightBattery > 10) this.lowBatteryWarned10 = false;
    if (!this.player.flashlightOn && !this.player.isHiding) {
      this.player.flashlightOn = true;
    }
    this.audio.playBatteryPickup();
    this.statusBanner = `Recharged: ${bat.label} — Battery ${Math.round(
      this.player.flashlightBattery
    )}%`;
    this.statusBannerTimer = 3.0;
    this.emitHudSnapshot();
  }

  private updateSwingingDoors(dt: number): void {
    for (const door of this.level.doors) {
      if (!door.isSwinging) continue;
      if ((door.swingCooldown ?? 0) > 0) {
        door.swingCooldown = Math.max(0, (door.swingCooldown ?? 0) - dt);
      }
      const cx = door.x + door.w / 2;
      const cy = door.y + door.h / 2;
      const dist = Math.hypot(this.player.x - cx, this.player.y - cy);
      if (!door.swingOpen && dist < 115 && (door.swingCooldown ?? 0) <= 0) {
        door.swingOpen = true;
        door.swingCooldown = 5;
        const pan = Math.max(-0.95, Math.min(0.95, (cx - this.player.x) / 360));
        this.audio.playDoorCreak(false, pan);
        this.emitAcousticEvent(cx, cy, 340, 'door');
      } else if (door.swingOpen && dist > 195 && (door.swingCooldown ?? 0) <= 0) {
        door.swingOpen = false;
        door.swingCooldown = 3;
      }
    }
  }

  private computeProgressRatio(): number {
    const stations = this.level.puzzleStations ?? [];
    const solvedStations = stations.filter((s) => s.solved).length;
    const stationRatio = stations.length > 0 ? solvedStations / stations.length : 0;

    if (this.level.id === 3) {
      const cards = this.level.accessCards ?? [];
      const cardRatio =
        cards.length > 0 ? cards.filter((c) => c.collected).length / cards.length : 0;
      const powerRatio = this.level.powerPanel?.solved ? 1 : 0;
      return Math.min(1, cardRatio * 0.55 + powerRatio * 0.25 + stationRatio * 0.2);
    }

    const waypoints = this.level.whisperWaypoints;
    const wpRatio =
      waypoints.length > 1 ? this.currentWaypointIndex / (waypoints.length - 1) : 0;
    return Math.min(1, wpRatio * 0.72 + stationRatio * 0.28);
  }

  private getNearestEnemyDistance(): number {
    let best = Infinity;
    if (this.monster.active) {
      best = Math.min(best, Math.hypot(this.monster.x - this.player.x, this.monster.y - this.player.y));
    }
    if (this.blockerStunTimer <= 0) {
      for (const mb of this.level.movingBlockers) {
        best = Math.min(best, Math.hypot(mb.x - this.player.x, mb.y - this.player.y));
      }
    }
    return best;
  }

  private updateDirector(dt: number): void {
    const playerSpeed = Math.hypot(this.player.vx, this.player.vy);
    const timePressureRatio =
      this.timeRemaining !== null && this.level.timeLimitSeconds
        ? Math.max(0, 1 - this.timeRemaining / this.level.timeLimitSeconds)
        : 0;

    this.directorState = this.director.update({
      dt,
      levelId: this.level.id,
      elapsedTime: this.elapsedTime,
      difficulty: this.difficulty,
      playerX: this.player.x,
      playerY: this.player.y,
      playerSpeed,
      isSprinting: this.player.isSprinting,
      isExhausted: this.player.isExhausted,
      isHiding: this.player.isHiding,
      health: this.player.health,
      maxHealth: this.player.maxHealth,
      battery: this.player.flashlightBattery,
      flashlightOn: this.player.flashlightOn,
      progressRatio: this.computeProgressRatio(),
      nearestEnemyDist: this.getNearestEnemyDistance(),
      monsterState: this.monster.active ? this.monster.state : null,
      hasPowerOutage: this.globalPowerOutageTimer > 0,
      hasSwingingDoors: this.level.doors.some((d) => d.isSwinging),
      hasDormantShadows: this.level.shadows.some((s) => !s.active),
      timePressureRatio,
    });

    // Fair patrol nudge when player camps too long or monster wanders very far away
    if (
      this.directorState.nudgeMonsterNearPlayer &&
      this.monster.active &&
      this.monster.state === 'PATROL' &&
      this.level.hospitalMonster
    ) {
      const candidates = this.level.hospitalMonster.patrolWaypoints
        .map((wp) => ({
          wp,
          d: Math.hypot(wp.x - this.player.x, wp.y - this.player.y),
        }))
        .filter((item) => item.d >= 350 && item.d <= 660)
        .sort((a, b) => a.d - b.d);

      if (candidates.length > 0) {
        const pick = candidates[Math.floor(Math.random() * Math.min(2, candidates.length))];
        this.monster.state = 'INVESTIGATE';
        this.monster.targetPos = { ...pick.wp };
        this.monster.patrolPauseTimer = 0;
        this.monster.investigateReason = 'search';
      }
    }

    if (this.directorState.antiCampWarning && !this.statusBanner) {
      this.statusBanner = 'A cold draft settles nearby — stay on the move.';
      this.statusBannerTimer = 2.4;
    }

    if (this.directorState.eventToTrigger) {
      this.executeDirectorEvent(this.directorState.eventToTrigger);
    }
  }

  private executeDirectorEvent(kind: DirectorEventKind): void {
    const pan = Math.random() * 1.6 - 0.8;

    switch (kind) {
      case 'power_surge': {
        if (this.level.id === 3) {
          this.triggerElectricalFailureEvent(
            this.level.powerPanel?.solved && this.postRestoreTripShield <= 0
              ? 'wing_trip'
              : 'arc_surge'
          );
        } else {
          this.globalPowerOutageTimer = this.directorState.outageDuration;
          this.audio.playLightFlicker();
          this.audio.playSuddenHorrorEvent('vent_bang', pan);
        }
        break;
      }

      case 'door_slam': {
        const swinging = this.level.doors.filter((d) => {
          if (!d.isSwinging) return false;
          const cx = d.x + d.w / 2;
          const cy = d.y + d.h / 2;
          const dist = Math.hypot(cx - this.player.x, cy - this.player.y);
          return dist >= 130 && dist <= 560;
        });
        if (swinging.length > 0) {
          const pick = swinging[Math.floor(Math.random() * swinging.length)];
          pick.swingOpen = !pick.swingOpen;
          const cx = pick.x + pick.w / 2;
          const cy = pick.y + pick.h / 2;
          const doorPan = Math.max(-0.95, Math.min(0.95, (cx - this.player.x) / 420));
          this.audio.playDoorCreak(false, doorPan);
          this.emitAcousticEvent(cx, cy, 340, 'door');
        } else {
          this.audio.playDistantFootsteps(pan, 0.7);
        }
        break;
      }

      case 'hospital_flatline': {
        this.audio.playHospitalFlatline();
        this.statusBanner = 'A heart monitor flatlined inside an empty ward...';
        this.statusBannerTimer = 2.5;
        this.emitAcousticEvent(this.player.x, this.player.y, 260, 'sound');
        break;
      }

      case 'distant_footsteps': {
        this.audio.playDistantFootsteps(pan, 0.74);
        break;
      }

      case 'hospital_machinery': {
        this.audio.playHospitalEnvironmentSound(pan);
        break;
      }

      case 'whisper_echo': {
        this.audio.playSuddenHorrorEvent(undefined, pan);
        break;
      }

      case 'shadow_manifest': {
        let bestShadow = null;
        let bestDist = Infinity;
        for (const s of this.level.shadows) {
          if (s.active) continue;
          const d = Math.hypot(s.x - this.player.x, s.y - this.player.y);
          if (d >= 150 && d <= 480 && d < bestDist) {
            bestDist = d;
            bestShadow = s;
          }
        }
        if (bestShadow) {
          bestShadow.active = true;
          bestShadow.alpha = 0.1;
          bestShadow.cooldown = 0;
          this.audio.playSuspenseStinger(false);
        } else {
          this.audio.playDistantFootsteps(pan, 0.65);
        }
        break;
      }

      case 'lightning_crack': {
        this.lightningFlash = 1.0;
        this.secondaryBoltTimer = 0.09 + Math.random() * 0.08;
        this.pendingThunderDelay = 0.14 + Math.random() * 0.25;
        this.pendingThunderPan = pan;
        this.pendingThunderStrength = Math.min(1, 0.72 + this.directorState.tension * 0.28);
        this.lightningCooldown = 10 + Math.random() * 6;
        break;
      }

      case 'apparition_flash': {
        this.triggerJumpScare('A shadow lunged across your vision!');
        break;
      }
    }
  }

  private triggerJumpScare(message: string): void {
    this.jumpScareTriggered = true;
    this.jumpScareAlpha = 1;
    this.shakeIntensity = 7;
    this.audio.playJumpScare();
    this.statusBanner = message;
    this.statusBannerTimer = 2.6;
  }

  private getDifficultyProfile(): {
    speedMult: number;
    chaseMult: number;
    senseMult: number;
    hearingMult: number;
    searchSpots: number;
    searchPause: number;
    patrolPause: number;
    damage: number;
    blockerMult: number;
    batteryDrainMult: number;
  } {
    const ngSpeed = this.isNewGamePlus ? 1.09 : 1.0;
    const ngSense = this.isNewGamePlus ? 1.12 : 1.0;
    const ngBattery = this.isNewGamePlus ? 1.12 : 1.0;
    const ngDamageBonus = this.isNewGamePlus ? 4 : 0;

    switch (this.difficulty) {
      case 'EASY':
        return {
          speedMult: 0.82 * ngSpeed,
          chaseMult: 0.84 * ngSpeed,
          senseMult: 0.74 * ngSense,
          hearingMult: 0.68 * ngSense,
          searchSpots: 1,
          searchPause: 0.85,
          patrolPause: 1.05,
          damage: 18 + ngDamageBonus,
          blockerMult: 0.82 * ngSpeed,
          batteryDrainMult: 0.68 * ngBattery,
        };
      case 'HARD':
        return {
          speedMult: 1.1 * ngSpeed,
          chaseMult: 1.11 * ngSpeed,
          senseMult: 1.16 * ngSense,
          hearingMult: 1.22 * ngSense,
          searchSpots: 2,
          searchPause: 1.05,
          patrolPause: 0.45,
          damage: 34 + ngDamageBonus,
          blockerMult: 1.1 * ngSpeed,
          batteryDrainMult: 1.25 * ngBattery,
        };
      case 'NIGHTMARE':
        return {
          speedMult: 1.18 * ngSpeed,
          chaseMult: 1.18 * ngSpeed,
          senseMult: 1.32 * ngSense,
          hearingMult: 1.42 * ngSense,
          searchSpots: 3,
          searchPause: 1.15,
          patrolPause: 0.3,
          damage: 40 + ngDamageBonus,
          blockerMult: 1.16 * ngSpeed,
          batteryDrainMult: 1.45 * ngBattery,
        };
      case 'NORMAL':
      default:
        return {
          speedMult: 1.0 * ngSpeed,
          chaseMult: 1.0 * ngSpeed,
          senseMult: 1.0 * ngSense,
          hearingMult: 1.0 * ngSense,
          searchSpots: 2,
          searchPause: 1.0,
          patrolPause: 0.65,
          damage: 28 + ngDamageBonus,
          blockerMult: 1.0 * ngSpeed,
          batteryDrainMult: 1.0 * ngBattery,
        };
    }
  }

  private lerpAngle(current: number, target: number, t: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * Math.min(1, t);
  }

  private isPointFreeForAgent(px: number, py: number, radius: number): boolean {
    if (
      px < radius ||
      py < radius ||
      px > this.level.worldWidth - radius ||
      py > this.level.worldHeight - radius
    ) {
      return false;
    }
    for (const obs of this.level.obstacles) {
      if (
        px + radius > obs.x &&
        px - radius < obs.x + obs.w &&
        py + radius > obs.y &&
        py - radius < obs.y + obs.h
      ) {
        return false;
      }
    }
    return true;
  }

  private spawnSoundWave(
    x: number,
    y: number,
    maxRadius: number,
    rgb: string
  ): void {
    this.soundWaves.push({
      x,
      y,
      radius: 10,
      maxRadius,
      age: 0,
      maxAge: maxRadius > 80 ? 0.95 : 0.6,
      rgb,
    });
    if (this.soundWaves.length > 24) {
      this.soundWaves.shift();
    }
  }

  private emitAcousticEvent(
    x: number,
    y: number,
    baseRange: number,
    reason: MonsterInvestigateReason,
    bannerText?: string
  ): void {
    if (reason !== 'flashlight') {
      const loudness = Math.min(1, Math.max(0.2, (baseRange - 120) / 480));
      if (reason === 'dropped_object') {
        this.playerNoiseLevel = 1.0;
        this.spawnSoundWave(x, y, 128, '251, 191, 36');
      } else if (reason === 'door') {
        this.playerNoiseLevel = Math.max(this.playerNoiseLevel, 0.76);
        this.spawnSoundWave(x, y, 82, '147, 197, 253');
      } else {
        this.playerNoiseLevel = Math.max(this.playerNoiseLevel, loudness);
        this.spawnSoundWave(
          x,
          y,
          baseRange >= 360 ? 64 : 36,
          baseRange >= 360 ? '251, 146, 60' : '148, 163, 184'
        );
      }
    }

    this.notifyMonsterNoise(x, y, baseRange, reason, bannerText);
    if (reason !== 'flashlight') {
      this.notifyMovingBlockersOfSound(x, y, baseRange, reason, bannerText);
    }
  }

  private notifyMovingBlockersOfSound(
    x: number,
    y: number,
    baseRange: number,
    reason: MonsterInvestigateReason,
    bannerText?: string
  ): void {
    if (this.blockerStunTimer > 0 || this.level.movingBlockers.length === 0) return;
    const diff = this.getDifficultyProfile();
    let anyHeard = false;

    for (const mb of this.level.movingBlockers) {
      const ai = this.blockerAI.get(mb.id);
      if (!ai) continue;

      const mbBaseRange =
        mb.hearingRange ??
        (mb.kind === 'phantom' ? 365 : mb.kind === 'gate' ? 220 : 285);
      const mbSens =
        mb.hearingSensitivity ??
        (mb.kind === 'phantom' ? 1.24 : mb.kind === 'gate' ? 0.78 : 1.0);
      const wallAtten = this.hasLineOfSight(mb.x, mb.y, x, y) ? 1.0 : 0.75;
      const effectiveRange =
        (baseRange * 0.52 + mbBaseRange * 0.48) *
        mbSens *
        diff.hearingMult *
        wallAtten;

      const dist = Math.hypot(mb.x - x, mb.y - y);
      if (dist > effectiveRange) continue;

      // Do not keep re-triggering footsteps while actively searching the same area
      if (
        ai.state === 'SEARCH' &&
        reason === 'footsteps' &&
        this.elapsedTime - ai.lastSoundTime < 1.0
      ) {
        continue;
      }

      const wasPatrolling = ai.state === 'PATROL';
      ai.state = 'INVESTIGATE';
      ai.targetPos = { x, y };
      ai.searchPoints = [];
      ai.searchTimer = 0;
      ai.searchPause = 0;
      ai.stuckTimer = 0;
      ai.lastSoundTime = this.elapsedTime;
      anyHeard = true;

      if (ai.alertCooldown <= 0 && (wasPatrolling || reason === 'dropped_object')) {
        this.audio.playMonsterAlert(false);
        ai.alertCooldown = 3.4;
      }
    }

    if (anyHeard && bannerText && !this.statusBanner) {
      this.statusBanner = bannerText;
      this.statusBannerTimer = 2.4;
    }
  }

  private notifyMonsterNoise(
    x: number,
    y: number,
    baseRange: number,
    reason: MonsterInvestigateReason,
    bannerText?: string
  ): void {
    if (!this.monster.active) return;
    const m = this.monster;
    const diff = this.getDifficultyProfile();
    const dist = Math.hypot(m.x - x, m.y - y);
    const hasLOS = this.hasLineOfSight(m.x, m.y, x, y);
    const modeMult = reason === 'flashlight' ? diff.senseMult : diff.hearingMult;
    const effectiveRange = baseRange * modeMult * (hasLOS ? 1.0 : 0.76);
    if (dist > effectiveRange) return;

    if (m.state === 'CHASE') {
      // Dropped decoy objects can pull attention if monster lacks direct visual chase LOS
      if (!this.hasLineOfSight(m.x, m.y, this.player.x, this.player.y)) {
        m.targetPos = { x, y };
        m.lastSoundTime = this.elapsedTime;
      }
      return;
    }

    // Do not interrupt a search right beside the monster unless sound is a decoy/door or fresh
    if (
      m.state === 'SEARCH_HIDING' &&
      this.elapsedTime - m.lastSoundTime < 1.2 &&
      reason === 'footsteps'
    ) {
      return;
    }

    const wasPatrolling = m.state === 'PATROL';
    m.state = 'INVESTIGATE';
    m.targetPos = { x, y };
    m.searchTargets = [];
    m.searchSpotWait = 0;
    m.patrolPauseTimer = 0;
    m.investigateReason = reason;
    m.lastSoundTime = this.elapsedTime;

    if (m.growlCooldown <= 0) {
      this.audio.playMonsterAlert(false);
      m.growlCooldown = wasPatrolling ? 3.2 : 4.2;
    }

    if (bannerText && m.spotAlertCooldown <= 0) {
      this.statusBanner = bannerText;
      this.statusBannerTimer = 2.4;
      m.spotAlertCooldown = 4.2;
    }
  }

  private buildSoundSearchPoints(centerX: number, centerY: number): Vec2[] {
    const offsets: Vec2[] = [
      { x: 0, y: 0 },
      { x: 54, y: 0 },
      { x: -54, y: 0 },
      { x: 0, y: 54 },
      { x: 0, y: -54 },
    ];
    const pts: Vec2[] = [];
    for (const off of offsets) {
      const px = centerX + off.x;
      const py = centerY + off.y;
      if (this.isPointFreeForAgent(px, py, 20)) {
        pts.push({ x: px, y: py });
      }
      if (pts.length >= 3) break;
    }
    if (pts.length === 0) {
      pts.push({ x: centerX, y: centerY });
    }
    return pts;
  }

  private beginSearchingSoundLocation(
    centerX: number,
    centerY: number,
    reason: MonsterInvestigateReason
  ): void {
    const m = this.monster;
    const diff = this.getDifficultyProfile();
    const queue: Vec2[] = [];

    // First inspect the immediate sound origin and nearby corridor flanks
    const localPts = this.buildSoundSearchPoints(centerX, centerY);
    queue.push(localPts[0]);
    if (reason === 'dropped_object' && localPts.length > 1) {
      queue.push(localPts[1]);
    }

    // Then inspect nearby hiding cabinets/ward beds if close to sound origin
    if (this.level.hidingSpots && this.level.hidingSpots.length > 0) {
      const searchRadius = 330 * diff.hearingMult;
      const nearby = this.level.hidingSpots
        .map((spot) => {
          const sx = spot.x + spot.w / 2;
          const sy = spot.y + spot.h / 2;
          return {
            sx,
            sy,
            d: Math.hypot(sx - centerX, sy - centerY),
          };
        })
        .filter((item) => item.d <= searchRadius)
        .sort((a, b) => a.d - b.d)
        .slice(0, diff.searchSpots);

      for (const item of nearby) {
        queue.push({ x: item.sx, y: item.sy });
      }
    }

    m.state = 'SEARCH_HIDING';
    m.searchTargets = queue;
    m.targetPos = { ...queue[0] };
    m.searchSpotWait = diff.searchPause;
    m.searchTimer = Math.max(2.8, queue.length * (1.65 + diff.searchPause));
  }

  private beginSearchingNearbyHidingSpots(centerX: number, centerY: number): void {
    const m = this.monster;
    const diff = this.getDifficultyProfile();
    const queue: Vec2[] = [];

    if (this.level.hidingSpots && this.level.hidingSpots.length > 0) {
      const searchRadius = 350 * diff.senseMult;
      const nearby = this.level.hidingSpots
        .map((spot) => {
          const sx = spot.x + spot.w / 2;
          const sy = spot.y + spot.h / 2;
          return {
            sx,
            sy,
            d: Math.hypot(sx - centerX, sy - centerY),
          };
        })
        .filter((item) => item.d <= searchRadius)
        .sort((a, b) => a.d - b.d)
        .slice(0, diff.searchSpots);

      for (const item of nearby) {
        queue.push({ x: item.sx, y: item.sy });
      }
    }

    if (queue.length === 0) {
      queue.push({ x: centerX, y: centerY });
    }

    m.state = 'SEARCH_HIDING';
    m.searchTargets = queue;
    m.targetPos = { ...queue[0] };
    m.searchSpotWait = diff.searchPause;
    m.searchTimer = Math.max(2.6, queue.length * (1.8 + diff.searchPause));
  }

  private getFlashlightBeamSpot(): Vec2 | null {
    const beamState = this.evaluateFlashlightBeam();
    if (!beamState.active) return null;
    const profile = this.getFlashlightProfile();
    const ox = this.player.x;
    const oy = this.player.y;
    const dx = Math.cos(this.cachedAimAngle);
    const dy = Math.sin(this.cachedAimAngle);
    let closest = profile.range * 0.82;

    for (const obs of this.level.obstacles) {
      if (
        obs.kind !== 'wall' &&
        obs.kind !== 'pillar' &&
        obs.kind !== 'elevator' &&
        obs.kind !== 'locker'
      ) {
        continue;
      }
      const hit = this.rayIntersectAABB(
        ox,
        oy,
        dx,
        dy,
        obs.x,
        obs.y,
        obs.w,
        obs.h,
        closest
      );
      if (hit < closest) closest = hit;
    }

    if (closest < 36) return null;
    const clampDist = Math.max(24, closest - 18);
    return {
      x: ox + dx * clampDist,
      y: oy + dy * clampDist,
    };
  }

  private updateHospitalMonster(dt: number): void {
    if (!this.monster.active || !this.level.hospitalMonster) return;
    const cfg = this.level.hospitalMonster;
    const m = this.monster;
    const diff = this.getDifficultyProfile();

    if (m.growlCooldown > 0) m.growlCooldown -= dt;
    if (m.spotAlertCooldown > 0) m.spotAlertCooldown -= dt;
    if (m.attackTimer > 0) m.attackTimer = Math.max(0, m.attackTimer - dt);
    if (m.recoilTimer > 0) m.recoilTimer = Math.max(0, m.recoilTimer - dt);

    // Smooth animation state blend transitions
    const animLerp = 1 - Math.exp(-8 * dt);
    m.chaseBlend += ((m.state === 'CHASE' ? 1 : 0) - m.chaseBlend) * animLerp;
    m.investigateBlend += ((m.state === 'INVESTIGATE' ? 1 : 0) - m.investigateBlend) * animLerp;
    m.searchBlend += ((m.state === 'SEARCH_HIDING' ? 1 : 0) - m.searchBlend) * animLerp;

    const dxP = this.player.x - m.x;
    const dyP = this.player.y - m.y;
    const distP = Math.hypot(dxP, dyP);
    const monsterPan = Math.max(-0.95, Math.min(0.95, (m.x - this.player.x) / 420));

    // Continuous proximity tension audio + creature breathing + footsteps + heartbeat
    const proximityNorm = distP < 480 ? Math.max(0, 1 - distP / 480) : 0;
    this.audio.setEnemyProximity(
      proximityNorm,
      monsterPan,
      m.state === 'CHASE'
    );

    if (distP < 285) {
      this.audio.playScaryBreathing({
        kind: 'stalker_ragged',
        pan: monsterPan,
        intensity: Math.max(0.35, 1 - distP / 285),
      });
    }

    if (distP < 650) {
      m.stepTimer -= dt;
      if (m.stepTimer <= 0) {
        m.stepTimer =
          m.state === 'CHASE'
            ? 0.33 / diff.chaseMult
            : m.state === 'INVESTIGATE'
              ? 0.45 / diff.speedMult
              : 0.56 / diff.speedMult;
        const prox = Math.max(0.1, 1 - distP / 650);
        this.audio.playMonsterStep(monsterPan, prox);
      }
    }
    if (distP < 280) {
      m.heartbeatTimer -= dt;
      if (m.heartbeatTimer <= 0) {
        m.heartbeatTimer = distP < 145 ? 0.48 : 0.82;
        this.audio.playHeartbeat();
      }
    }

    // 1. Direct visual detection & flashlight beam strike detection
    const beamHitOnMonster = !this.player.isHiding
      ? this.isPointInFlashlightBeam(m.x, m.y, 40)
      : 0;
    const hasLOS =
      !this.player.isHiding &&
      this.hasLineOfSight(m.x, m.y, this.player.x, this.player.y);

    if (hasLOS) {
      const baseDetect = this.player.flashlightOn
        ? this.getFlashlightProfile().detectRange
        : 145;
      const detectDist = baseDetect * diff.senseMult * this.directorState.monsterSenseFactor;

      if (distP <= detectDist || beamHitOnMonster > 0.14) {
        if (m.state !== 'CHASE') {
          m.state = 'CHASE';
          m.patrolPauseTimer = 0;
          m.searchTargets = [];
          this.audio.playMonsterAlert(true);
          this.statusBanner =
            beamHitOnMonster > 0.14
              ? 'Your flashlight beam exposed you to the Stalker!'
              : 'The Hospital Stalker spotted you! Run or hide!';
          this.statusBannerTimer = 2.6;
          m.spotAlertCooldown = 3.0;
        }
        m.targetPos = { x: this.player.x, y: this.player.y };
      }
    } else if (!this.player.isHiding && m.state !== 'CHASE') {
      // 2. Indirect flashlight beam detection (light cone sweeping corridor floor/walls)
      const beamSpot = this.getFlashlightBeamSpot();
      if (beamSpot) {
        const beamProfile = this.getFlashlightProfile();
        const beamSpotSense =
          (beamProfile.range * 0.78 + 75) *
          diff.senseMult *
          this.directorState.monsterSenseFactor;
        const distBeamToMonster = Math.hypot(beamSpot.x - m.x, beamSpot.y - m.y);
        if (
          distBeamToMonster <= beamSpotSense &&
          this.hasLineOfSight(m.x, m.y, beamSpot.x, beamSpot.y) &&
          this.elapsedTime - m.lastSoundTime > 0.45
        ) {
          this.notifyMonsterNoise(
            beamSpot.x,
            beamSpot.y,
            beamSpotSense + 30,
            'flashlight',
            'The shadow creature spotted your flashlight beam!'
          );
        }
      }
    }

    // 3. State machine movement & target resolution
    let speed = cfg.baseSpeed * diff.speedMult * this.directorState.monsterSpeedFactor;
    let shouldMove = true;
    let targetHeadOffset = 0;

    if (m.state === 'CHASE') {
      speed = cfg.chaseSpeed * diff.chaseMult * this.directorState.monsterSpeedFactor;
      if (!hasLOS) {
        const distToTarget = Math.hypot(m.targetPos.x - m.x, m.targetPos.y - m.y);
        if (distToTarget < 28) {
          this.beginSearchingNearbyHidingSpots(m.targetPos.x, m.targetPos.y);
          if (m.growlCooldown <= 0) {
            this.audio.playMonsterAlert(false);
            m.growlCooldown = 3.2;
          }
        }
      }
    } else if (m.state === 'INVESTIGATE') {
      speed = cfg.baseSpeed * 1.22 * diff.speedMult;
      targetHeadOffset = Math.sin(this.elapsedTime * 3.4) * 0.18;
      const distToTarget = Math.hypot(m.targetPos.x - m.x, m.targetPos.y - m.y);
      if (distToTarget < 30) {
        this.beginSearchingSoundLocation(
          m.targetPos.x,
          m.targetPos.y,
          m.investigateReason
        );
      }
    } else if (m.state === 'SEARCH_HIDING') {
      m.searchTimer -= dt;

      // Immediate capture if creature watched player enter this hiding spot
      if (this.player.isHiding && m.sawPlayerHide && distP < 110) {
        this.player.isHiding = false;
        this.player.x = this.player.preHidePos.x;
        this.player.y = this.player.preHidePos.y;
        this.player.hidingSpot = null;
        this.player.flashlightOn = this.player.flashlightBattery > 0.2;
        m.sawPlayerHide = false;
        m.searchTargets = [];
        m.state = 'CHASE';
        m.attackTimer = 0.45;
        m.attackAngle = Math.atan2(this.player.y - m.y, this.player.x - m.x);
        this.player.hurtDirAngle = m.attackAngle;
        this.applyDamage(
          Math.round(diff.damage * 1.15),
          'The Stalker tore open your hiding spot!'
        );
      } else if (m.searchTargets.length > 0) {
        const activeSpot = m.searchTargets[0];
        m.targetPos = activeSpot;
        const distSpot = Math.hypot(activeSpot.x - m.x, activeSpot.y - m.y);

        if (distSpot > 46) {
          speed = cfg.baseSpeed * 0.92 * diff.speedMult;
          targetHeadOffset = Math.sin(this.elapsedTime * 4.5) * 0.25;
        } else {
          // Pause in front of cabinet / ward bed and peer inside
          shouldMove = false;
          speed = 0;
          targetHeadOffset = Math.sin(this.elapsedTime * 5.2) * 0.68;
          m.searchSpotWait -= dt;

          if (this.player.isHiding && distP < 92 && m.spotAlertCooldown <= 0) {
            this.statusBanner =
              'Hold your breath — something is searching right outside!';
            this.statusBannerTimer = 2.2;
            m.spotAlertCooldown = 3.5;
            if (m.growlCooldown <= 0) {
              this.audio.playMonsterAlert(false);
              m.growlCooldown = 2.8;
            }
          }

          if (m.searchSpotWait <= 0) {
            m.searchTargets.shift();
            if (m.searchTargets.length > 0) {
              m.targetPos = { ...m.searchTargets[0] };
              m.searchSpotWait = diff.searchPause;
            }
          }
        }
      } else {
        shouldMove = false;
        speed = 0;
        targetHeadOffset = Math.sin(this.elapsedTime * 4.8) * 0.65;
      }

      if (m.state === 'SEARCH_HIDING' && m.searchTargets.length === 0 && m.searchTimer <= 0) {
        m.state = 'PATROL';
        m.sawPlayerHide = false;
        m.patrolPauseTimer = 0;
        m.targetPos = { ...cfg.patrolWaypoints[m.patrolIndex] };
      }
    } else {
      // PATROL
      const wp = cfg.patrolWaypoints[m.patrolIndex];
      m.targetPos = wp;
      if (m.patrolPauseTimer > 0) {
        shouldMove = false;
        speed = 0;
        m.patrolPauseTimer -= dt;
        targetHeadOffset = Math.sin(this.elapsedTime * 3.2) * 0.55;
        if (m.patrolPauseTimer <= 0) {
          m.patrolIndex = (m.patrolIndex + 1) % cfg.patrolWaypoints.length;
          m.targetPos = { ...cfg.patrolWaypoints[m.patrolIndex] };
        }
      } else if (Math.hypot(wp.x - m.x, wp.y - m.y) < 26) {
        m.patrolPauseTimer = diff.patrolPause;
      } else {
        targetHeadOffset = Math.sin(this.elapsedTime * 2.0) * 0.14;
      }
    }

    m.headOffset += (targetHeadOffset - m.headOffset) * Math.min(1, dt * 8);

    const tx = m.targetPos.x - m.x;
    const ty = m.targetPos.y - m.y;
    const tDist = Math.hypot(tx, ty);
    if (shouldMove && tDist > 2 && speed > 0) {
      const desiredAngle = Math.atan2(ty, tx);
      const turnRate = m.state === 'CHASE' ? 11.0 : m.state === 'INVESTIGATE' ? 7.2 : 5.4;
      m.angle = this.lerpAngle(m.angle, desiredAngle, dt * turnRate);

      const vx = (tx / tDist) * speed;
      const vy = (ty / tDist) * speed;
      m.x += vx * dt;
      this.resolveCircleObstacles(m, m.radius, 'x');
      m.y += vy * dt;
      this.resolveCircleObstacles(m, m.radius, 'y');

      m.stridePhase += speed * dt * 0.085;
    }

    // Subtle light-flinch recoil when HIGH-beam shines directly in monster eyes at close range
    if (
      beamHitOnMonster > 0.65 &&
      this.player.flashlightBrightness === 'HIGH' &&
      distP < 185 &&
      m.recoilTimer <= 0 &&
      Math.sin(this.elapsedTime * 2) > 0.92
    ) {
      m.recoilTimer = 0.28;
    }

    // Contact attack when player is not hidden
    if (!this.player.isHiding && distP < this.player.radius + m.radius - 2) {
      if (this.player.invulnTimer <= 0) {
        m.attackTimer = 0.48;
        m.attackAngle = Math.atan2(this.player.y - m.y, this.player.x - m.x);
        this.player.hurtDirAngle = m.attackAngle;
        this.applyDamage(diff.damage, 'Slashed by the Hospital Shadow Creature!');
        if (distP > 0.01) {
          this.player.x += ((this.player.x - m.x) / distP) * 32;
          this.resolveObstacleCollisions('x');
          this.player.y += ((this.player.y - m.y) / distP) * 32;
          this.resolveObstacleCollisions('y');
        }
      }
    }
  }

  private hasLineOfSight(ax: number, ay: number, bx: number, by: number): boolean {
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 22);
    if (steps <= 1) return true;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      for (const obs of this.level.obstacles) {
        if (obs.kind !== 'wall') continue;
        if (
          px >= obs.x &&
          px <= obs.x + obs.w &&
          py >= obs.y &&
          py <= obs.y + obs.h
        ) {
          return false;
        }
      }
    }
    return true;
  }

  private updateMovingBlockers(dt: number): void {
    const diff = this.getDifficultyProfile();
    let nearestDist = Infinity;
    let nearestPan = 0;

    if (this.blockerStunTimer > 0) {
      if (!this.monster.active) {
        this.audio.setEnemyProximity(0, 0, false);
      }
      return;
    }

    for (const mb of this.level.movingBlockers) {
      if (mb.waypoints.length < 2) continue;

      let ai = this.blockerAI.get(mb.id);
      if (!ai) {
        const wp0 = mb.waypoints[mb.currentWaypoint] ?? mb.waypoints[0];
        ai = {
          state: 'PATROL',
          angle: Math.atan2(wp0.y - mb.y, wp0.x - mb.x),
          targetPos: { ...wp0 },
          searchPoints: [],
          searchTimer: 0,
          searchPause: 0,
          lastSoundTime: -10,
          alertCooldown: 0,
          stuckTimer: 0,
          lastPos: { x: mb.x, y: mb.y },
          stridePhase: Math.random() * Math.PI * 2,
          alertBlend: 0,
          attackTimer: 0,
          stunBlend: 0,
        };
        this.blockerAI.set(mb.id, ai);
      }
      if (ai.alertCooldown > 0) ai.alertCooldown -= dt;
      if (ai.attackTimer > 0) ai.attackTimer = Math.max(0, ai.attackTimer - dt);
      const mbAnimLerp = 1 - Math.exp(-9 * dt);
      ai.alertBlend += ((ai.state !== 'PATROL' ? 1 : 0) - ai.alertBlend) * mbAnimLerp;
      ai.stunBlend += (0 - ai.stunBlend) * mbAnimLerp;

      const effSpeed = mb.speed * diff.blockerMult * this.directorState.blockerSpeedFactor;
      const beforeX = mb.x;
      const beforeY = mb.y;

      if (ai.state === 'INVESTIGATE') {
        const dx = ai.targetPos.x - mb.x;
        const dy = ai.targetPos.y - mb.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 24) {
          ai.state = 'SEARCH';
          ai.searchPoints = this.buildSoundSearchPoints(ai.targetPos.x, ai.targetPos.y);
          ai.searchTimer = 1.9 * diff.hearingMult;
          ai.searchPause = 0.65;
        } else {
          const desired = Math.atan2(dy, dx);
          ai.angle = this.lerpAngle(ai.angle, desired, dt * 7);
          const invSpeed = effSpeed * 1.18;
          mb.x += (dx / dist) * invSpeed * dt;
          this.resolveCircleObstacles(mb, mb.radius, 'x');
          mb.y += (dy / dist) * invSpeed * dt;
          this.resolveCircleObstacles(mb, mb.radius, 'y');

          const progressed = Math.hypot(mb.x - ai.lastPos.x, mb.y - ai.lastPos.y);
          if (progressed < 10 * dt) {
            ai.stuckTimer += dt;
            if (ai.stuckTimer >= 0.75) {
              ai.state = 'SEARCH';
              ai.searchPoints = this.buildSoundSearchPoints(mb.x, mb.y);
              ai.searchTimer = 1.6;
              ai.searchPause = 0.6;
              ai.stuckTimer = 0;
            }
          } else {
            ai.stuckTimer = 0;
          }
          ai.lastPos = { x: mb.x, y: mb.y };
        }
      } else if (ai.state === 'SEARCH') {
        ai.searchTimer -= dt;
        const nextPt = ai.searchPoints[0];
        if (nextPt) {
          const dx = nextPt.x - mb.x;
          const dy = nextPt.y - mb.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 18) {
            ai.angle = this.lerpAngle(ai.angle, Math.atan2(dy, dx), dt * 6);
            mb.x += (dx / dist) * effSpeed * 0.78 * dt;
            this.resolveCircleObstacles(mb, mb.radius, 'x');
            mb.y += (dy / dist) * effSpeed * 0.78 * dt;
            this.resolveCircleObstacles(mb, mb.radius, 'y');
          } else {
            // Pause & sweep gaze around the sound origin
            ai.angle += Math.sin(this.elapsedTime * 5.2 + mb.x) * dt * 2.2;
            ai.searchPause -= dt;
            if (ai.searchPause <= 0) {
              ai.searchPoints.shift();
              ai.searchPause = 0.65;
            }
          }
        } else {
          ai.angle += Math.sin(this.elapsedTime * 5.2 + mb.x) * dt * 2.4;
        }

        if (ai.searchTimer <= 0 && ai.searchPoints.length === 0) {
          ai.state = 'PATROL';
          ai.stuckTimer = 0;
        }
      } else {
        // Standard PATROL state
        if (mb.pauseTimer > 0) {
          mb.pauseTimer -= dt;
        } else {
          const target = mb.waypoints[mb.currentWaypoint];
          const dx = target.x - mb.x;
          const dy = target.y - mb.y;
          const dist = Math.hypot(dx, dy);

          if (dist <= effSpeed * dt + 2) {
            mb.x = target.x;
            mb.y = target.y;
            mb.pauseTimer = 0.22;
            if (mb.waypoints.length === 2) {
              mb.currentWaypoint = mb.currentWaypoint === 0 ? 1 : 0;
            } else {
              mb.currentWaypoint = (mb.currentWaypoint + 1) % mb.waypoints.length;
            }
          } else {
            ai.angle = this.lerpAngle(ai.angle, Math.atan2(dy, dx), dt * 6);
            mb.x += (dx / dist) * effSpeed * dt;
            mb.y += (dy / dist) * effSpeed * dt;
          }
        }
      }

      const movedMb = Math.hypot(mb.x - beforeX, mb.y - beforeY);
      ai.stridePhase += movedMb * 0.1 + dt * (ai.state === 'PATROL' ? 2.2 : 4.0);

      const distToPlayer = Math.hypot(this.player.x - mb.x, this.player.y - mb.y);
      if (distToPlayer < nearestDist) {
        nearestDist = distToPlayer;
        nearestPan = Math.max(-0.95, Math.min(0.95, (mb.x - this.player.x) / 360));
      }

      if (distToPlayer < this.player.radius + mb.radius - 3) {
        if (this.player.invulnTimer <= 0) {
          ai.attackTimer = 0.42;
          this.player.hurtDirAngle = Math.atan2(this.player.y - mb.y, this.player.x - mb.x);
          const scaledDamage = Math.round(mb.damage * (diff.damage / 30));
          this.applyDamage(scaledDamage, 'Struck by a corridor shadow blocker!');
          if (distToPlayer > 0.01) {
            const pushX = ((this.player.x - mb.x) / distToPlayer) * 28;
            const pushY = ((this.player.y - mb.y) / distToPlayer) * 28;
            this.player.x += pushX;
            this.resolveObstacleCollisions('x');
            this.player.y += pushY;
            this.resolveObstacleCollisions('y');
          }
        }
      }
    }

    // Drive proximity audio in Level 2 from nearest corridor stalker
    if (!this.monster.active) {
      const prox = nearestDist < 340 ? Math.max(0, 1 - nearestDist / 340) : 0;
      const anyActive = Array.from(this.blockerAI.values()).some(
        (b) => b.state !== 'PATROL'
      );
      this.audio.setEnemyProximity(prox, nearestPan, prox > 0.55 || anyActive);
      if (prox > 0.45) {
        this.audio.playScaryBreathing({
          kind: 'stalker_ragged',
          pan: nearestPan,
          intensity: prox * 0.75,
        });
      }
    }
  }

  private applyDamage(amount: number, bannerText: string): void {
    this.player.health = Math.max(0, this.player.health - amount);
    this.player.invulnTimer = 1.15;
    this.player.damageFlash = 1;
    this.player.hurtTimer = 0.45;
    this.shakeIntensity = 9;
    this.statusBanner = bannerText;
    this.statusBannerTimer = 2.8;
    this.audio.playDamageHit();
    this.director.notifyPlayerDamaged(this.difficulty);

    if (this.player.health <= 0) {
      this.running = false;
      this.audio.stopAmbience();
      this.callbacks.onGameOver(
        this.buildLevelResultPayload(
          'DEFEAT',
          this.level.id === 3
            ? 'The Hospital Shadow Creature caught you in the dark.'
            : 'Your health gave out inside the haunted corridor.'
        )
      );
    }
  }

  private updateShadows(dt: number): void {
    for (const s of this.level.shadows) {
      if (!s.active) {
        s.cooldown -= dt * this.directorState.shadowSpawnFactor;
        if (s.cooldown <= 0) {
          const dist = Math.hypot(s.x - this.player.x, s.y - this.player.y);
          if (dist > 140 && dist < 520) {
            s.active = true;
            s.alpha = 0.05;
            if (Math.random() < 0.45) {
              this.audio.playSuspenseStinger(false);
            }
          } else {
            s.cooldown = 2.5;
          }
        }
      } else {
        s.x += s.driftVx * dt;
        s.y += s.driftVy * dt;

        const beamHit = this.isPointInFlashlightBeam(s.x, s.y, 12);
        if (beamHit > 0.1) {
          const burnRate =
            this.player.flashlightBrightness === 'HIGH'
              ? 3.1
              : this.player.flashlightBrightness === 'MEDIUM'
                ? 1.9
                : 1.05;
          s.alpha -= dt * burnRate * beamHit;
        } else {
          s.alpha = Math.min(0.65, s.alpha + dt * 0.45);
        }

        const dist = Math.hypot(s.x - this.player.x, s.y - this.player.y);
        if (s.alpha <= 0 || dist < 70) {
          s.active = false;
          s.alpha = 0;
          s.cooldown = 6 + Math.random() * 6;
          s.x -= s.driftVx * 3.5;
          s.y -= s.driftVy * 3.5;
        }
      }
    }
  }

  private getLevel3WhisperTarget(): { x: number; y: number; hintText: string } {
    const cards = this.level.accessCards ?? [];
    const remaining = cards.filter((c) => !c.collected);
    if (remaining.length > 0) {
      let nearest = remaining[0];
      let bestDist = Infinity;
      for (const c of remaining) {
        const d = Math.hypot(c.x - this.player.x, c.y - this.player.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = c;
        }
      }
      return {
        x: nearest.x,
        y: nearest.y,
        hintText: `A faint whisper leads toward ${nearest.label} (${cards.length - remaining.length}/3 collected).`,
      };
    }

    if (this.level.powerPanel && !this.level.powerPanel.solved) {
      return {
        x: this.level.powerPanel.x + this.level.powerPanel.w / 2,
        y: this.level.powerPanel.y + this.level.powerPanel.h / 2,
        hintText: 'All 3 cards found! Follow whispers to the South-East Generator Room.',
      };
    }

    const exitDoor = this.level.doors.find((d) => d.isTrueExit);
    return {
      x: exitDoor ? exitDoor.x : this.level.worldWidth - 44,
      y: exitDoor ? exitDoor.y + exitDoor.h / 2 : 540,
      hintText: 'Emergency Power is ONLINE! Follow whispers to the East Hospital Exit!',
    };
  }

  private updateWhispers(dt: number): void {
    let targetX: number;
    let targetY: number;
    let hintText: string | null = null;

    if (this.level.id === 3) {
      const t3 = this.getLevel3WhisperTarget();
      targetX = t3.x;
      targetY = t3.y;
      hintText = t3.hintText;
    } else {
      const waypoints = this.level.whisperWaypoints;
      if (waypoints.length === 0) return;

      const activeWp = waypoints[this.currentWaypointIndex];
      if (activeWp) {
        const distToWp = Math.hypot(activeWp.x - this.player.x, activeWp.y - this.player.y);
        if (distToWp < 82 && this.currentWaypointIndex < waypoints.length - 1) {
          this.currentWaypointIndex += 1;
          this.trueWhispersFollowed += 1;
          this.whisperTimer = 0.15;
          this.director.notifyProgressMilestone(this.computeProgressRatio(), this.difficulty);
        }
      }

      const targetWp = waypoints[this.currentWaypointIndex];
      targetX = targetWp.x;
      targetY = targetWp.y;
      hintText = targetWp.hintText ?? null;
    }

    this.activeWhisperTarget = { x: targetX, y: targetY };

    const dx = targetX - this.player.x;
    const dy = targetY - this.player.y;
    const dist = Math.hypot(dx, dy);

    const angleToTarget = Math.atan2(dy, dx);
    let relAngle = angleToTarget - this.player.angle;
    while (relAngle > Math.PI) relAngle -= Math.PI * 2;
    while (relAngle < -Math.PI) relAngle += Math.PI * 2;

    if (Math.abs(relAngle) <= Math.PI * 0.25) {
      this.lastWhisperDir = 'FORWARD';
    } else if (relAngle > Math.PI * 0.25 && relAngle < Math.PI * 0.75) {
      this.lastWhisperDir = 'RIGHT';
    } else if (relAngle < -Math.PI * 0.25 && relAngle > -Math.PI * 0.75) {
      this.lastWhisperDir = 'LEFT';
    } else {
      this.lastWhisperDir = 'BACKWARD';
    }

    const maxAudioDist = this.level.singleScreen ? 900 : 1400;
    const distanceFactor = Math.max(0.22, 1 - dist / maxAudioDist);
    this.lastWhisperStrength = distanceFactor;
    this.lastHintPrompt = hintText;

    this.whisperTimer -= dt;
    if (this.whisperTimer <= 0) {
      this.whisperTimer = Math.max(1.35, 2.8 - distanceFactor * 1.15);
      this.activePulseAge = 1;

      const pan = Math.max(-0.95, Math.min(0.95, dx / 420));
      const isForward = Math.abs(relAngle) < Math.PI * 0.55;

      this.audio.playDirectionalWhisper({
        pan,
        distanceFactor,
        isForward,
        isMisleading: false,
      });

      this.ripples.push({
        x: targetX,
        y: targetY,
        age: 0,
        maxAge: 1.4,
        isFalse: false,
      });
    }

    // Misleading whispers from decoy doors in Level 2
    if (this.level.id === 2) {
      this.falseWhisperTimer -= dt;
      if (this.falseWhisperTimer <= 0) {
        this.falseWhisperTimer = 2.6 + Math.random() * 1.8;
        const decoyDoors = this.level.doors.filter((d) => d.emitsFalseWhisper);
        if (decoyDoors.length > 0) {
          let nearest: CorridorDoor | null = null;
          let bestDist = 680;
          for (const d of decoyDoors) {
            const cx = d.x + d.w / 2;
            const cy = d.y + d.h / 2;
            const dd = Math.hypot(cx - this.player.x, cy - this.player.y);
            if (dd < bestDist) {
              bestDist = dd;
              nearest = d;
            }
          }
          if (nearest) {
            const cx = nearest.x + nearest.w / 2;
            const cy = nearest.y + nearest.h / 2;
            const fdx = cx - this.player.x;
            const pan = Math.max(-0.95, Math.min(0.95, fdx / 420));
            this.audio.playDirectionalWhisper({
              pan,
              distanceFactor: Math.max(0.18, 1 - bestDist / 720),
              isForward: false,
              isMisleading: true,
            });
            this.ripples.push({
              x: cx,
              y: cy,
              age: 0,
              maxAge: 1.15,
              isFalse: true,
            });
          }
        }
      }
    }
  }

  private updateWeather(dt: number): void {
    // 1. Storm intensity & fog density slow atmospheric oscillation
    const stormWave = Math.sin(this.elapsedTime * 0.16) * 0.5 + 0.5;
    const squall = Math.sin(this.elapsedTime * 0.07 + 1.4) * 0.5 + 0.5;
    const baseStorm = this.level.id === 3 ? 0.72 : 0.6;
    this.stormIntensity = Math.max(
      0.42,
      Math.min(
        1,
        (baseStorm + stormWave * 0.22 + squall * 0.14) *
          this.directorState.stormIntensityBias
      )
    );

    const fogWave = Math.sin(this.elapsedTime * 0.21 + 0.9) * 0.5 + 0.5;
    this.fogDensityMultiplier =
      (0.68 + fogWave * 0.56 + squall * 0.26) * this.directorState.fogIntensityBias;
    this.currentEnvTint = Math.sin(this.elapsedTime * 0.35) * 0.5 + 0.5;

    // 2. Lightning strikes + synchronized delayed thunder
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.45);
    }
    if (this.secondaryBoltTimer > 0) {
      this.secondaryBoltTimer -= dt;
      if (this.secondaryBoltTimer <= 0) {
        this.lightningFlash = Math.max(this.lightningFlash, 0.88);
        this.secondaryBoltTimer = -1;
      }
    }

    if (this.pendingThunderDelay > 0) {
      this.pendingThunderDelay -= dt;
      if (this.pendingThunderDelay <= 0) {
        this.pendingThunderDelay = -1;
        this.audio.playThunder(
          this.pendingThunderPan,
          this.pendingThunderStrength
        );
        this.shakeIntensity = Math.max(
          this.shakeIntensity,
          2.2 * this.pendingThunderStrength
        );
      }
    }

    this.lightningCooldown -= dt * (0.75 + this.stormIntensity * 0.45);
    if (this.lightningCooldown <= 0) {
      this.lightningCooldown =
        (this.level.id === 3 ? 8.5 : 11.5) + Math.random() * 8.5;
      this.lightningFlash = 1.0;
      if (Math.random() < 0.72) {
        this.secondaryBoltTimer = 0.09 + Math.random() * 0.08;
      }
      this.pendingThunderDelay = 0.16 + Math.random() * 0.36;
      this.pendingThunderPan = Math.random() * 1.4 - 0.7;
      this.pendingThunderStrength = 0.65 + this.stormIntensity * 0.35;
    }

    // 3. Window proximity -> synchronized rain clarity & broken-window wind audio
    const windows = this.level.windows ?? [];
    let nearestAnyDist = Infinity;
    let nearestBrokenDist = Infinity;
    let nearestBrokenPan = 0;

    for (const win of windows) {
      const wx = win.x + win.w / 2;
      const wy = win.y + win.h / 2;
      const d = Math.hypot(wx - this.player.x, wy - this.player.y);
      if (d < nearestAnyDist) nearestAnyDist = d;
      if (win.broken && d < nearestBrokenDist) {
        nearestBrokenDist = d;
        nearestBrokenPan = Math.max(
          -0.95,
          Math.min(0.95, (wx - this.player.x) / 320)
        );
      }
    }

    const nearWindowFactor =
      nearestAnyDist < 340 ? Math.max(0, 1 - nearestAnyDist / 340) : 0;
    const brokenWindProx =
      nearestBrokenDist < 300 ? Math.max(0, 1 - nearestBrokenDist / 300) : 0;

    this.audio.setStormAmbience(this.stormIntensity, nearWindowFactor);
    this.audio.setWindowWind(brokenWindProx, nearestBrokenPan);

    // 4. Exterior heavy rain streaks & splashes
    const rainMargin = 280;
    const minX = -rainMargin;
    const maxX = this.level.worldWidth + rainMargin;
    const minY = -rainMargin;
    const maxY = this.level.worldHeight + rainMargin;
    const windSlope = -0.34;

    for (const drop of this.rainDrops) {
      const fall = drop.speed * (0.85 + this.stormIntensity * 0.35) * dt;
      drop.y += fall;
      drop.x += fall * windSlope;
      if (drop.y > maxY) {
        drop.y = minY - Math.random() * 40;
        drop.x = minX + Math.random() * (maxX - minX);
      }
      if (drop.x < minX) drop.x = maxX;
    }

    if (windows.length > 0 && Math.random() < 0.45 * this.stormIntensity) {
      const pick = windows[Math.floor(Math.random() * windows.length)];
      this.rainSplashes.push({
        x: pick.x + Math.random() * pick.w,
        y:
          pick.y < this.level.worldHeight / 2
            ? pick.y - 3
            : pick.y + pick.h + 3,
        age: 0,
        maxAge: 0.28 + Math.random() * 0.16,
      });
    }
    for (let i = this.rainSplashes.length - 1; i >= 0; i--) {
      this.rainSplashes[i].age += dt;
      if (this.rainSplashes[i].age >= this.rainSplashes[i].maxAge) {
        this.rainSplashes.splice(i, 1);
      }
    }

    // 5. Broken window inward wind-mist streaks
    const brokenWindows = windows.filter((w) => w.broken);
    for (const wd of this.windowDrafts) {
      wd.age += dt;
      wd.x += wd.vx * dt;
      wd.y += wd.vy * dt;
      if (wd.age >= wd.maxAge && brokenWindows.length > 0) {
        const w = brokenWindows[Math.floor(Math.random() * brokenWindows.length)];
        const isTop = w.y < this.level.worldHeight / 2;
        wd.x = w.x + 6 + Math.random() * Math.max(8, w.w - 12);
        wd.y = w.y + (isTop ? w.h + 2 : -2);
        wd.vx = (Math.random() - 0.35) * 44;
        wd.vy = (isTop ? 1 : -1) * (46 + Math.random() * 42);
        wd.age = 0;
        wd.maxAge = 0.75 + Math.random() * 0.55;
      }
    }

    // 6. Corridor ceiling water drips & synchronized puddle ripples + spatial drip SFX
    for (const drip of this.corridorDrips) {
      if (drip.rippleAge < 1.2) {
        drip.rippleAge += dt;
      }
      if (!drip.falling) {
        drip.timer -= dt;
        if (drip.timer <= 0) {
          drip.falling = true;
          drip.fallProgress = 0;
        }
      } else {
        drip.fallProgress += dt * 3.1;
        if (drip.fallProgress >= 1) {
          drip.falling = false;
          drip.fallProgress = 0;
          drip.rippleAge = 0;
          drip.timer = drip.interval * (0.75 + Math.random() * 0.5);

          const dist = Math.hypot(drip.x - this.player.x, drip.y - this.player.y);
          if (dist < 440) {
            const pan = Math.max(
              -0.95,
              Math.min(0.95, (drip.x - this.player.x) / 340)
            );
            this.audio.playWaterDrip(pan, Math.max(0.15, 1 - dist / 440));
          }
        }
      }
    }
  }

  private updateParticles(dt: number): void {
    const gustMult = 0.85 + this.stormIntensity * 0.45;
    for (const f of this.fogPuffs) {
      f.x += f.vx * gustMult * dt;
      f.y += f.vy * gustMult * dt;
      if (f.x < -f.radius) f.x = this.level.worldWidth + f.radius;
      if (f.x > this.level.worldWidth + f.radius) f.x = -f.radius;
      if (f.y < -f.radius) f.y = this.level.worldHeight + f.radius;
      if (f.y > this.level.worldHeight + f.radius) f.y = -f.radius;
    }

    for (const d of this.dustMotes) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.x < 0) d.x += this.level.worldWidth;
      if (d.x > this.level.worldWidth) d.x -= this.level.worldWidth;
      if (d.y < 0) d.y += this.level.worldHeight;
      if (d.y > this.level.worldHeight) d.y -= this.level.worldHeight;
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      this.ripples[i].age += dt;
      if (this.ripples[i].age >= this.ripples[i].maxAge) {
        this.ripples.splice(i, 1);
      }
    }

    for (let i = this.soundWaves.length - 1; i >= 0; i--) {
      const sw = this.soundWaves[i];
      sw.age += dt;
      const t = Math.min(1, sw.age / sw.maxAge);
      sw.radius = 10 + (sw.maxRadius - 10) * t;
      if (sw.age >= sw.maxAge) {
        this.soundWaves.splice(i, 1);
      }
    }

    for (let i = this.droppedMarkers.length - 1; i >= 0; i--) {
      this.droppedMarkers[i].age += dt;
      if (this.droppedMarkers[i].age >= this.droppedMarkers[i].maxAge) {
        this.droppedMarkers.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number): void {
    const viewW = this.canvas.width;
    const viewH = this.canvas.height;
    const stormMargin = 46;

    let targetX: number;
    let targetY: number;

    if (this.level.singleScreen || viewW >= this.level.worldWidth) {
      targetX = (this.level.worldWidth - viewW) / 2;
    } else {
      targetX = Math.max(
        -stormMargin,
        Math.min(
          this.level.worldWidth - viewW + stormMargin,
          this.player.x - viewW / 2
        )
      );
    }

    if (this.level.singleScreen || viewH >= this.level.worldHeight) {
      targetY = (this.level.worldHeight - viewH) / 2;
    } else {
      targetY = Math.max(
        -stormMargin,
        Math.min(
          this.level.worldHeight - viewH + stormMargin,
          this.player.y - viewH / 2
        )
      );
    }

    const lerp = Math.min(1, dt * 8);
    this.camera.x += (targetX - this.camera.x) * lerp;
    this.camera.y += (targetY - this.camera.y) * lerp;
  }

  private isPlayerInPuddle(): boolean {
    for (const p of this.level.puddles) {
      const nx = (this.player.x - p.x) / p.rx;
      const ny = (this.player.y - p.y) / p.ry;
      if (nx * nx + ny * ny <= 1) return true;
    }
    return false;
  }

  private getNearbyDoor(): CorridorDoor | null {
    for (const d of this.level.doors) {
      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      const dist = Math.hypot(this.player.x - cx, this.player.y - cy);
      if (dist < 76) return d;
    }
    return null;
  }

  private getNearbyHidingSpot(): HidingSpot | null {
    if (!this.level.hidingSpots) return null;
    for (const h of this.level.hidingSpots) {
      const cx = h.x + h.w / 2;
      const cy = h.y + h.h / 2;
      if (Math.hypot(this.player.x - cx, this.player.y - cy) < 62) {
        return h;
      }
    }
    return null;
  }

  private getNearbyAccessCard() {
    if (!this.level.accessCards) return null;
    for (const c of this.level.accessCards) {
      if (c.collected || this.isAccessCardLocked(c)) continue;
      if (Math.hypot(this.player.x - c.x, this.player.y - c.y) < 58) {
        return c;
      }
    }
    return null;
  }

  private getNearbyKeyItem(): KeyItem | null {
    if (!this.level.keyItems) return null;
    for (const k of this.level.keyItems) {
      if (k.collected) continue;
      if (Math.hypot(this.player.x - k.x, this.player.y - k.y) < 56) {
        return k;
      }
    }
    return null;
  }

  private getNearbyPuzzleStation(): PuzzleStation | null {
    if (!this.level.puzzleStations) return null;
    let best: PuzzleStation | null = null;
    let bestDist = Infinity;
    for (const st of this.level.puzzleStations) {
      if (st.solved) continue;
      const cx = st.x + st.w / 2;
      const cy = st.y + st.h / 2;
      const d = Math.hypot(this.player.x - cx, this.player.y - cy);
      if (d < 64 && d < bestDist) {
        bestDist = d;
        best = st;
      }
    }
    return best;
  }

  private getNearbyBatteryPickup(): BatteryPickup | null {
    if (!this.level.batteryPickups) return null;
    for (const b of this.level.batteryPickups) {
      if (b.collected) continue;
      if (Math.hypot(this.player.x - b.x, this.player.y - b.y) < 56) {
        return b;
      }
    }
    return null;
  }

  private getNearbyRecoveryItem(): RecoveryItem | null {
    if (!this.level.recoveryItems) return null;
    for (const item of this.level.recoveryItems) {
      if (item.collected) continue;
      if (Math.hypot(this.player.x - item.x, this.player.y - item.y) < 56) {
        return item;
      }
    }
    return null;
  }

  private getNearbyDecoyItem(): DecoyItem | null {
    if (!this.level.decoyPickups) return null;
    for (const decoy of this.level.decoyPickups) {
      if (decoy.collected) continue;
      if (Math.hypot(this.player.x - decoy.x, this.player.y - decoy.y) < 56) {
        return decoy;
      }
    }
    return null;
  }

  private getNearbyEvidenceItem(): EvidenceItem | null {
    if (!this.level.evidenceItems) return null;
    for (const ev of this.level.evidenceItems) {
      if (ev.collected) continue;
      if (Math.hypot(this.player.x - ev.x, this.player.y - ev.y) < 58) {
        return ev;
      }
    }
    return null;
  }

  private getNearbySecretHatch(): SecretHatch | null {
    const h = this.level.secretHatch;
    if (!h) return null;
    const cx = h.x + h.w / 2;
    const cy = h.y + h.h / 2;
    return Math.hypot(this.player.x - cx, this.player.y - cy) < 66 ? h : null;
  }

  private getNearbyPowerPanel() {
    const p = this.level.powerPanel;
    if (!p) return null;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    return Math.hypot(this.player.x - cx, this.player.y - cy) < 68 ? p : null;
  }

  private getNearbyBackupRelay(): BackupRelay | null {
    const r = this.level.backupRelay;
    if (!r) return null;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    return Math.hypot(this.player.x - cx, this.player.y - cy) < 64 ? r : null;
  }

  private getActiveTutorialPrompt(): string | null {
    if (!this.level.tutorialPrompts) return null;
    for (const tp of this.level.tutorialPrompts) {
      if (Math.hypot(this.player.x - tp.x, this.player.y - tp.y) <= tp.radius) {
        return tp.text;
      }
    }
    return null;
  }

  private isNearFalseWhisper(): boolean {
    for (const d of this.level.doors) {
      if (!d.emitsFalseWhisper) continue;
      const dist = Math.hypot(
        this.player.x - (d.x + d.w / 2),
        this.player.y - (d.y + d.h / 2)
      );
      if (dist < 260) return true;
    }
    return false;
  }

  private emitHudSnapshot(): void {
    const tutorial = this.getActiveTutorialPrompt();
    const cards = this.level.accessCards ?? [];
    const collectedCards = cards.filter((c) => c.collected).length;
    const hasMasterKey = Boolean(this.level.keyItems?.some((k) => k.collected));

    const evItems = this.level.evidenceItems ?? [];
    const evidenceCollected = evItems.filter((e) => e.collected).length;
    const totalClues = (this.level.bloodStains ?? []).filter((b) =>
      Boolean(b.id && b.clueText)
    ).length;

    let interactPrompt: string | null = null;
    if (this.player.isHiding && this.player.hidingSpot) {
      interactPrompt = `Press E to exit ${this.player.hidingSpot.label}`;
    } else {
      const card = this.getNearbyAccessCard();
      const key = this.getNearbyKeyItem();
      const evidence = this.getNearbyEvidenceItem();
      const recovery = this.getNearbyRecoveryItem();
      const decoy = this.getNearbyDecoyItem();
      const battery = this.getNearbyBatteryPickup();
      const panel = this.getNearbyPowerPanel();
      const relay = this.getNearbyBackupRelay();
      const puzzle = this.getNearbyPuzzleStation();
      const hatch = this.getNearbySecretHatch();
      const spot = this.getNearbyHidingSpot();
      const door = this.getNearbyDoor();

      if (card) {
        interactPrompt = `Press E to take ${card.label}`;
      } else if (key) {
        interactPrompt = `Press E to take ${key.label}`;
      } else if (evidence) {
        interactPrompt = `Press E to secure Evidence: ${evidence.title}`;
      } else if (recovery) {
        interactPrompt = `Press E to use ${recovery.label}`;
      } else if (decoy) {
        interactPrompt = `Press E to take ${decoy.label}`;
      } else if (battery) {
        interactPrompt = `Press E to take ${battery.label}`;
      } else if (
        panel &&
        (!panel.solved ||
          Object.values(this.electricalGrid.wings).some(
            (w) => w === 'TRIPPED' || w === 'OFFLINE'
          ))
      ) {
        interactPrompt = `Press E to open ${panel.label}`;
      } else if (relay) {
        const hasTrips = Object.values(this.electricalGrid.wingTripped).some(
          Boolean
        );
        interactPrompt =
          hasTrips && this.level.powerPanel?.solved
            ? 'Press E to Reset Tripped Wing Relay'
            : this.electricalGrid.backupActive
              ? 'Press E to Disengage 110V Backup Relay'
              : 'Press E to Engage 110V Emergency Backup';
      } else if (puzzle && !puzzle.solved) {
        interactPrompt = `Press E to use ${puzzle.label}`;
      } else if (hatch) {
        const hasBlueprint = Boolean(
          evItems.some((ev) => ev.id === hatch.requiredEvidenceId && ev.collected)
        );
        const powerOk = Boolean(this.level.powerPanel?.solved);
        if (hasBlueprint && (hasMasterKey || powerOk)) {
          interactPrompt = `Press E to escape via ${hatch.label}`;
        } else if (!hasBlueprint) {
          interactPrompt = `${hatch.label} — Need Room 102 Blueprint`;
        } else {
          interactPrompt = `${hatch.label} — Need Brass Key or 220V Power`;
        }
      } else if (spot) {
        interactPrompt = `Press E to hide in ${spot.label}`;
      } else if (door) {
        interactPrompt = `Press E to inspect ${door.label}`;
      }
    }

    this.callbacks.onHudUpdate({
      levelId: this.level.id,
      levelName: this.level.name,
      health: Math.round(this.player.health),
      maxHealth: this.player.maxHealth,
      stamina: Math.round(this.player.stamina),
      maxStamina: this.player.maxStamina,
      isSprinting: this.player.isSprinting,
      isCrouching: this.player.isCrouching,
      isExhausted: this.player.isExhausted,
      adrenalineRemaining: Math.ceil(this.player.adrenalineTimer),
      regenRemaining: Math.ceil(this.player.regenTimer),
      decoyCount: this.player.decoyCount,
      noiseLevel: Number(this.playerNoiseLevel.toFixed(2)),
      timeRemaining: this.timeRemaining,
      elapsedTime: this.elapsedTime,
      whisper: {
        direction: this.lastWhisperDir,
        strength: this.lastWhisperStrength,
        isMisleadingNearby: this.isNearFalseWhisper(),
        activePulseAge: this.activePulseAge,
        hintPrompt: tutorial ?? this.lastHintPrompt,
      },
      interactPrompt,
      statusBanner: this.statusBanner,
      trueWhispersFollowed: this.trueWhispersFollowed,
      damageFlash: this.player.damageFlash,
      cardsCollected: collectedCards,
      totalCards: cards.length,
      hasMasterKey,
      powerRestored: Boolean(
        this.level.powerPanel?.solved &&
          (this.level.id !== 3 || this.electricalGrid.wings.CENTRAL_EXIT === 'ACTIVE')
      ),
      electricalGrid:
        this.level.id === 3
          ? {
              ...this.electricalGrid,
              wings: { ...this.electricalGrid.wings },
              wingSwitches: { ...this.electricalGrid.wingSwitches },
              wingTripped: { ...this.electricalGrid.wingTripped },
            }
          : null,
      isHiding: this.player.isHiding,
      flashlightOn: this.player.flashlightOn,
      flashlightBattery: Math.round(this.player.flashlightBattery),
      flashlightLowBattery:
        this.player.flashlightBattery > 0 && this.player.flashlightBattery <= 25,
      flashlightBrightness: this.player.flashlightBrightness,
      monsterState: this.monster.active ? this.monster.state : null,
      difficulty: this.difficulty,
      isNewGamePlus: this.isNewGamePlus,
      jumpScareAlpha: this.jumpScareAlpha,
      evidenceCollected,
      totalEvidence: evItems.length,
      cluesDiscovered: this.discoveredClueIds.size,
      totalClues,
    });
  }

  // ==================== RENDERING ====================

  private render(): void {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#050609';
    ctx.fillRect(0, 0, w, h);

    const shakeX =
      this.shakeIntensity > 0
        ? (Math.random() - 0.5) * this.shakeIntensity * 2
        : 0;
    const shakeY =
      this.shakeIntensity > 0
        ? (Math.random() - 0.5) * this.shakeIntensity * 2
        : 0;

    ctx.save();
    ctx.translate(-this.camera.x + shakeX, -this.camera.y + shakeY);

    this.renderExteriorStormGround(ctx);
    this.renderCorridorFloor(ctx);
    this.renderBloodStainsAndClues(ctx);
    this.renderRoomLabels(ctx);
    this.renderPuddles(ctx);
    this.renderCorridorDrips(ctx);
    this.renderObstacleShadows(ctx);
    this.renderHidingSpots(ctx);
    this.renderSecretHatch(ctx);
    this.renderHospitalConduitsAndRelays(ctx);
    this.renderPowerPanel(ctx);
    this.renderPuzzleStations(ctx);
    this.renderAccessCards(ctx);
    this.renderKeyItems(ctx);
    this.renderEvidenceItems(ctx);
    this.renderBatteryPickups(ctx);
    this.renderRecoveryItems(ctx);
    this.renderDecoyPickups(ctx);
    this.renderDroppedDecoys(ctx);
    this.renderObstacles(ctx);
    this.renderDoors(ctx);
    this.renderWindows(ctx);
    this.renderWindowDrafts(ctx);
    this.renderFluorescentFixtures(ctx);
    this.renderShadows(ctx);
    this.renderMovingBlockers(ctx);
    this.renderHospitalMonster(ctx);
    if (!this.player.isHiding || this.player.hideBlend < 0.96) {
      this.renderPlayer(ctx);
    }
    this.renderElectricalSparks(ctx);
    this.renderFogAndDust(ctx);

    ctx.restore();

    this.renderLightingLayer(shakeX, shakeY);

    ctx.save();
    ctx.translate(-this.camera.x + shakeX, -this.camera.y + shakeY);
    this.renderExteriorHeavyRain(ctx);
    this.renderLitDustSparkles(ctx);
    this.renderBeamDetectedHighlights(ctx);
    this.renderSoundWaves(ctx);
    this.renderWhisperRipples(ctx);
    ctx.restore();

    // Lightning atmospheric flash across viewport
    if (this.lightningFlash > 0.02) {
      ctx.fillStyle = `rgba(191, 219, 254, ${0.16 * this.lightningFlash})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle horror vignette framing
    const vignette = ctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.28,
      w / 2,
      h / 2,
      Math.max(w, h) * 0.72
    );
    vignette.addColorStop(0, 'rgba(2, 4, 9, 0)');
    vignette.addColorStop(1, 'rgba(2, 4, 8, 0.48)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);

    this.renderDirectionalAwarenessEdge(ctx);

    // Hiding vignette peephole
    if (this.player.isHiding) {
      const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.14, w / 2, h / 2, w * 0.55);
      grad.addColorStop(0, 'rgba(3, 5, 10, 0)');
      grad.addColorStop(1, 'rgba(2, 3, 6, 0.88)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Jump scare apparition flash
    if (this.jumpScareAlpha > 0.03) {
      ctx.save();
      ctx.globalAlpha = this.jumpScareAlpha * 0.65;
      ctx.fillStyle = '#180509';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      ctx.fillStyle = '#040508';
      ctx.beginPath();
      ctx.ellipse(0, 0, 95, 130, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f87171';
      ctx.beginPath();
      ctx.arc(-32, -26, 9, 0, Math.PI * 2);
      ctx.arc(32, -26, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Persistent Injured Screen Effects (pulsing blood vignette + tunnel vision)
    const injuryIntensity = Math.max(0, Math.min(1, (70 - this.player.health) / 55));
    if (injuryIntensity > 0.02) {
      const beatRate = this.player.health <= 30 ? 5.6 : 3.4;
      const beatPulse = Math.pow(Math.max(0, Math.sin(this.elapsedTime * beatRate)), 4);
      const edgeAlpha = injuryIntensity * (0.28 + 0.24 * beatPulse);

      const injuryGrad = ctx.createRadialGradient(
        w / 2,
        h / 2,
        Math.min(w, h) * (0.36 - injuryIntensity * 0.14),
        w / 2,
        h / 2,
        Math.max(w, h) * 0.68
      );
      injuryGrad.addColorStop(0, 'rgba(127, 29, 29, 0)');
      injuryGrad.addColorStop(0.65, `rgba(127, 29, 29, ${edgeAlpha * 0.55})`);
      injuryGrad.addColorStop(1, `rgba(153, 27, 27, ${edgeAlpha})`);
      ctx.fillStyle = injuryGrad;
      ctx.fillRect(0, 0, w, h);

      // Critical tunnel-vision edge & faint trauma corner streaks
      if (this.player.health <= 38) {
        const crit = Math.min(1, (38 - this.player.health) / 28);
        ctx.save();
        ctx.strokeStyle = `rgba(239, 68, 68, ${(0.18 + 0.18 * beatPulse) * crit})`;
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const cornerX = i % 2 === 0 ? 0 : w;
          const cornerY = i < 3 ? 0 : h;
          const len = 45 + (i * 19) % 40;
          ctx.beginPath();
          ctx.moveTo(cornerX, cornerY);
          ctx.lineTo(
            cornerX + (cornerX === 0 ? len : -len),
            cornerY + (cornerY === 0 ? len * 0.55 : -len * 0.55)
          );
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Active temporary recovery screen tints (Healing Regen / Adrenaline Rush)
    if (this.player.regenTimer > 0) {
      const p = 0.5 + 0.5 * Math.sin(this.elapsedTime * 3.2);
      const healGrad = ctx.createRadialGradient(w / 2, h / 2, w * 0.35, w / 2, h / 2, w * 0.72);
      healGrad.addColorStop(0, 'rgba(16, 185, 129, 0)');
      healGrad.addColorStop(1, `rgba(16, 185, 129, ${0.1 * p})`);
      ctx.fillStyle = healGrad;
      ctx.fillRect(0, 0, w, h);
    } else if (this.player.adrenalineTimer > 0) {
      const p = 0.5 + 0.5 * Math.sin(this.elapsedTime * 6.5);
      const rushGrad = ctx.createRadialGradient(w / 2, h / 2, w * 0.36, w / 2, h / 2, w * 0.72);
      rushGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      rushGrad.addColorStop(1, `rgba(56, 189, 248, ${0.12 * p})`);
      ctx.fillStyle = rushGrad;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.player.damageFlash > 0.02) {
      const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.65);
      grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
      grad.addColorStop(1, `rgba(220, 38, 38, ${0.58 * this.player.damageFlash})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else if (
      this.player.flashlightOn &&
      this.player.flashlightBattery > 0 &&
      this.player.flashlightBattery <= 25
    ) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 5.2);
      const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.34, w / 2, h / 2, w * 0.72);
      grad.addColorStop(0, 'rgba(245, 158, 11, 0)');
      grad.addColorStop(1, `rgba(217, 119, 6, ${0.14 * warnPulse})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private renderCorridorFloor(ctx: CanvasRenderingContext2D): void {
    const { worldWidth, worldHeight, id } = this.level;
    ctx.fillStyle = this.floorPattern ?? '#10141c';
    ctx.fillRect(0, 0, worldWidth, worldHeight);

    // Worn central corridor traffic path / clinical floor strip
    const bandY = id === 3 ? 428 : worldHeight * 0.36;
    const bandH = id === 3 ? 224 : worldHeight * 0.28;
    const wornGrad = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
    wornGrad.addColorStop(0, 'rgba(2, 4, 8, 0.22)');
    wornGrad.addColorStop(0.5, 'rgba(148, 163, 184, 0.032)');
    wornGrad.addColorStop(1, 'rgba(2, 4, 8, 0.22)');
    ctx.fillStyle = wornGrad;
    ctx.fillRect(28, bandY, worldWidth - 56, bandH);

    // Subtle grime border along outer baseboards
    ctx.strokeStyle = 'rgba(2, 4, 8, 0.55)';
    ctx.lineWidth = 14;
    ctx.strokeRect(28, 28, worldWidth - 56, worldHeight - 56);

    // Deterministic macro cracks & debris scuffs
    ctx.save();
    ctx.strokeStyle = 'rgba(2, 4, 8, 0.65)';
    ctx.lineWidth = 1.4;
    const crackCount = id === 1 ? 7 : 18;
    for (let i = 0; i < crackCount; i++) {
      const cx = ((i * 293 + id * 137) % Math.max(200, worldWidth - 160)) + 80;
      const cy = ((i * 197 + id * 89) % Math.max(160, worldHeight - 140)) + 70;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + 18, cy + (i % 2 === 0 ? 11 : -10));
      ctx.lineTo(cx + 31, cy + (i % 2 === 0 ? 22 : -18));
      ctx.moveTo(cx + 18, cy + (i % 2 === 0 ? 11 : -10));
      ctx.lineTo(cx + 12, cy + (i % 2 === 0 ? 24 : -22));
      ctx.stroke();
    }
    ctx.restore();
  }

  private isPointInFlashlightBeam(
    px: number,
    py: number,
    extraMargin = 0
  ): number {
    const beam = this.evaluateFlashlightBeam();
    if (!beam.active) return 0;

    const profile = this.getFlashlightProfile();
    const maxDist = profile.range + extraMargin;
    const dx = px - this.player.x;
    const dy = py - this.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxDist) return 0;

    let rel = Math.atan2(dy, dx) - this.cachedAimAngle;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;

    const maxSpread = profile.spread + 0.04;
    if (Math.abs(rel) > maxSpread) return 0;
    if (!this.hasLineOfSight(this.player.x, this.player.y, px, py)) return 0;

    const distFactor = Math.max(0, 1 - dist / maxDist);
    const angleFactor = Math.max(0, 1 - Math.abs(rel) / maxSpread);
    return Math.min(1, (0.35 + 0.65 * distFactor) * (0.4 + 0.6 * angleFactor) * beam.strength);
  }

  private renderBloodStainsAndClues(ctx: CanvasRenderingContext2D): void {
    if (!this.level.bloodStains) return;
    for (const bs of this.level.bloodStains) {
      ctx.save();
      ctx.translate(bs.x, bs.y);
      ctx.rotate(bs.angle);
      if (bs.hiddenUntilLit) {
        // Hidden UV marking: nearly invisible until illuminated by the flashlight cone
        const lit = this.isPointInFlashlightBeam(bs.x, bs.y, 18);
        const smudgeAlpha = 0.07 + lit * 0.45;
        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, Math.max(bs.rx, bs.ry));
        grad.addColorStop(0, `rgba(14, 116, 144, ${smudgeAlpha})`);
        grad.addColorStop(1, 'rgba(14, 116, 144, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, 0, bs.rx, bs.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, Math.max(bs.rx, bs.ry));
      grad.addColorStop(0, 'rgba(127, 29, 29, 0.55)');
      grad.addColorStop(1, 'rgba(69, 10, 10, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, bs.rx, bs.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      if (bs.clueText) {
        ctx.rotate(-bs.angle);
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(248, 113, 113, 0.55)';
        ctx.textAlign = 'center';
        ctx.fillText(bs.clueText, 0, bs.ry + 14);
      }
      ctx.restore();
    }
  }

  private renderRoomLabels(ctx: CanvasRenderingContext2D): void {
    if (!this.level.roomLabels) return;
    ctx.save();
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.textAlign = 'center';
    for (const rl of this.level.roomLabels) {
      ctx.fillText(rl.title, rl.x, rl.y);
    }
    ctx.restore();
  }

  private renderHidingSpots(ctx: CanvasRenderingContext2D): void {
    if (!this.level.hidingSpots) return;
    for (const h of this.level.hidingSpots) {
      ctx.save();
      const isActive = this.player.hidingSpot?.id === h.id;
      const hideAmt = isActive ? this.player.hideBlend : 0;
      ctx.fillStyle = h.kind === 'cabinet' ? '#1c2633' : '#1e2c3a';
      ctx.fillRect(h.x, h.y, h.w, h.h);
      ctx.strokeStyle = isActive ? '#38bdf8' : '#64748b';
      ctx.lineWidth = isActive ? 2.2 : 1.4;
      ctx.strokeRect(h.x, h.y, h.w, h.h);

      if (h.kind === 'cabinet') {
        // Animated locker doors swinging closed as player tucks inside
        const openSwing = isActive ? (1 - hideAmt) * 7 : 0;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
        ctx.beginPath();
        ctx.moveTo(h.x + h.w / 2 - openSwing, h.y + 4);
        ctx.lineTo(h.x + h.w / 2 - openSwing, h.y + h.h - 4);
        ctx.moveTo(h.x + h.w / 2 + openSwing, h.y + 4);
        ctx.lineTo(h.x + h.w / 2 + openSwing, h.y + h.h - 4);
        ctx.stroke();

        if (isActive && hideAmt > 0.35) {
          const breath = 0.5 + 0.5 * Math.sin(this.elapsedTime * 3.1);
          ctx.fillStyle = `rgba(125, 211, 252, ${0.14 + breath * 0.14})`;
          ctx.beginPath();
          ctx.arc(h.x + h.w / 2, h.y + h.h / 2, 5 + breath * 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Curtained bed outline + curtain breathing sway when player hides
        const sway = isActive ? Math.sin(this.elapsedTime * 3.4) * 1.8 * hideAmt : 0;
        ctx.strokeStyle = isActive ? 'rgba(56, 189, 248, 0.55)' : 'rgba(125, 211, 252, 0.35)';
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(h.x + 4 + sway * 0.3, h.y + 4, h.w - 8, h.h - 8);
        if (isActive && hideAmt > 0.35) {
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.beginPath();
          ctx.ellipse(h.x + h.w / 2, h.y + h.h / 2, 10, 7, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private getWingCircuitStroke(status: WingPowerStatus): string {
    if (status === 'ACTIVE') return 'rgba(52, 211, 153, 0.72)';
    if (status === 'BACKUP') return 'rgba(245, 158, 11, 0.72)';
    if (status === 'TRIPPED') return 'rgba(239, 68, 68, 0.75)';
    return 'rgba(71, 85, 105, 0.32)';
  }

  private renderHospitalConduitsAndRelays(ctx: CanvasRenderingContext2D): void {
    if (this.level.id !== 3 || !this.level.powerPanel) return;
    const p = this.level.powerPanel;
    const px = p.x + p.w / 2;
    const py = p.y + p.h / 2;

    const trunks: Array<{ wing: HospitalWingId; pts: Vec2[]; labelPos: Vec2; short: string }> = [
      {
        wing: 'SOUTH_ICU',
        pts: [{ x: px, y: py }, { x: 1640, y: 860 }, { x: 350, y: 860 }],
        labelPos: { x: 1475, y: 860 },
        short: 'SOUTH',
      },
      {
        wing: 'CENTRAL_EXIT',
        pts: [{ x: px, y: py }, { x: 1880, y: 540 }, { x: 2180, y: 540 }],
        labelPos: { x: 1880, y: 540 },
        short: 'EXIT BUS',
      },
      {
        wing: 'NORTH_WARDS',
        pts: [{ x: px, y: py }, { x: 1380, y: 540 }, { x: 1180, y: 382 }, { x: 260, y: 382 }],
        labelPos: { x: 1180, y: 382 },
        short: 'NORTH',
      },
      {
        wing: 'OPERATING_THEATRE',
        pts: [{ x: px, y: py }, { x: 1820, y: 540 }, { x: 1820, y: 382 }],
        labelPos: { x: 1820, y: 382 },
        short: 'THEATRE',
      },
    ];

    ctx.save();
    for (const trunk of trunks) {
      const status = this.electricalGrid.wings[trunk.wing];
      const stroke = this.getWingCircuitStroke(status);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = status === 'ACTIVE' ? 3 : 2;
      if (status === 'BACKUP') {
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -this.elapsedTime * 26;
      } else if (status === 'TRIPPED') {
        ctx.setLineDash([4, 4]);
      } else {
        ctx.setLineDash([]);
      }

      ctx.beginPath();
      ctx.moveTo(trunk.pts[0].x, trunk.pts[0].y);
      for (let i = 1; i < trunk.pts.length; i++) {
        ctx.lineTo(trunk.pts[i].x, trunk.pts[i].y);
      }
      ctx.stroke();

      // Wing junction indicator node
      ctx.setLineDash([]);
      const jx = trunk.labelPos.x;
      const jy = trunk.labelPos.y;
      ctx.fillStyle = '#070b12';
      ctx.fillRect(jx - 12, jy - 8, 24, 16);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(jx - 12, jy - 8, 24, 16);

      ctx.fillStyle =
        status === 'ACTIVE'
          ? '#34d399'
          : status === 'BACKUP'
            ? '#fbbf24'
            : status === 'TRIPPED'
              ? '#ef4444'
              : '#475569';
      ctx.beginPath();
      ctx.arc(jx, jy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Central Corridor 110V Backup Transfer Box
    const relay = this.level.backupRelay;
    if (relay) {
      const active = this.electricalGrid.backupActive;
      const mainOnline =
        this.electricalGrid.mainBusOn && this.electricalGrid.circuitBalanced;
      ctx.fillStyle = active ? '#271a08' : mainOnline ? '#0c241b' : '#111827';
      ctx.fillRect(relay.x, relay.y, relay.w, relay.h);
      ctx.strokeStyle = active
        ? '#f59e0b'
        : mainOnline
          ? '#34d399'
          : '#64748b';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(relay.x, relay.y, relay.w, relay.h);

      ctx.fillStyle = active
        ? '#fbbf24'
        : mainOnline
          ? '#34d399'
          : '#94a3b8';
      ctx.beginPath();
      ctx.arc(relay.x + relay.w - 9, relay.y + 8, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(relay.x + 8, relay.y + 10, 14, 8);
    }
    ctx.restore();
  }

  private renderElectricalSparks(ctx: CanvasRenderingContext2D): void {
    if (this.electricalSparks.length === 0) return;
    ctx.save();
    for (const s of this.electricalSparks) {
      const life = Math.max(0, 1 - s.age / s.maxAge);
      ctx.globalAlpha = life;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.04, s.y - s.vy * 0.04);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderPowerPanel(ctx: CanvasRenderingContext2D): void {
    const p = this.level.powerPanel;
    if (!p) return;
    ctx.save();
    const hasMain =
      p.solved &&
      this.electricalGrid.mainBusOn &&
      this.electricalGrid.circuitBalanced;
    const hasBackup = this.electricalGrid.backupActive;
    const anyTripped = Object.values(this.electricalGrid.wingTripped).some(Boolean);

    ctx.fillStyle = hasMain ? '#0f291e' : hasBackup ? '#261b0b' : '#2a1618';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = anyTripped
      ? '#ef4444'
      : hasMain
        ? '#34d399'
        : hasBackup
          ? '#f59e0b'
          : '#f59e0b';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x, p.y, p.w, p.h);

    // 4 Wing Status Indicator LEDs across the top of the panel
    const wingKeys: HospitalWingId[] = [
      'NORTH_WARDS',
      'OPERATING_THEATRE',
      'SOUTH_ICU',
      'CENTRAL_EXIT',
    ];
    wingKeys.forEach((wk, i) => {
      const st = this.electricalGrid.wings[wk];
      ctx.fillStyle =
        st === 'ACTIVE'
          ? '#34d399'
          : st === 'BACKUP'
            ? '#fbbf24'
            : st === 'TRIPPED'
              ? '#ef4444'
              : '#475569';
      ctx.beginPath();
      ctx.arc(p.x + 11 + i * 11, p.y + 11, 2.7, 0, Math.PI * 2);
      ctx.fill();
    });

    // Bottom bus bar indicator
    ctx.fillStyle = hasMain ? '#34d399' : hasBackup ? '#f59e0b' : '#ef4444';
    ctx.fillRect(p.x + 10, p.y + p.h - 9, p.w - 20, 3);
    ctx.restore();
  }

  private renderPuzzleStations(ctx: CanvasRenderingContext2D): void {
    if (!this.level.puzzleStations) return;
    const pulse = 0.6 + 0.4 * Math.sin(this.elapsedTime * 3.4);
    for (const st of this.level.puzzleStations) {
      ctx.save();
      const solved = st.solved;
      const cx = st.x + st.w / 2;
      const cy = st.y + st.h / 2;

      if (!solved) {
        const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, 42);
        const rgb =
          st.type === 'terminal'
            ? '52, 211, 153'
            : st.type === 'symbols'
              ? '168, 85, 247'
              : st.isExitGate
                ? '56, 189, 248'
                : '245, 158, 11';
        aura.addColorStop(0, `rgba(${rgb}, ${0.28 * pulse})`);
        aura.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(cx, cy, 42, 0, Math.PI * 2);
        ctx.fill();
      }

      if (st.type === 'terminal') {
        ctx.fillStyle = solved ? '#0d261d' : '#0b1815';
        ctx.fillRect(st.x, st.y, st.w, st.h);
        ctx.strokeStyle = solved ? '#34d399' : '#2dd4bf';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(st.x, st.y, st.w, st.h);

        // Glowing CRT screen
        ctx.fillStyle = solved ? '#064e3b' : '#052e2b';
        ctx.fillRect(st.x + 6, st.y + 5, st.w - 12, st.h - 16);
        ctx.fillStyle = '#34d399';
        ctx.fillRect(st.x + 10, st.y + 10, st.w - 22, 2);
        ctx.fillRect(st.x + 10, st.y + 15, st.w - 26, 2);
      } else if (st.type === 'symbols') {
        ctx.fillStyle = solved ? '#0d261d' : '#1b1429';
        ctx.fillRect(st.x, st.y, st.w, st.h);
        ctx.strokeStyle = solved ? '#34d399' : '#c084fc';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(st.x, st.y, st.w, st.h);
        // Three glyph nodes
        ctx.fillStyle = solved ? '#34d399' : '#e879f9';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.arc(cx + i * 11, cy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (st.isExitGate) {
        ctx.fillStyle = solved ? '#0f291e' : '#0f1c2e';
        ctx.fillRect(st.x, st.y, st.w, st.h);
        ctx.strokeStyle = solved ? '#34d399' : '#38bdf8';
        ctx.lineWidth = 2;
        ctx.strokeRect(st.x, st.y, st.w, st.h);
        // 3 card slot LEDs
        const colors = ['#22d3ee', '#38bdf8', '#f59e0b'];
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = solved ? '#34d399' : colors[i];
          ctx.fillRect(st.x + 7, st.y + 10 + i * 15, st.w - 14, 7);
        }
      } else if (st.type === 'keypad') {
        ctx.fillStyle = solved ? '#0f291e' : '#111827';
        ctx.fillRect(st.x, st.y, st.w, st.h);
        ctx.strokeStyle = solved ? '#34d399' : '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(st.x, st.y, st.w, st.h);
        ctx.fillStyle = solved ? '#34d399' : '#7dd3fc';
        for (let gx = 0; gx < 3; gx++) {
          for (let gy = 0; gy < 2; gy++) {
            ctx.fillRect(st.x + 10 + gx * 9, st.y + 10 + gy * 9, 5, 5);
          }
        }
      } else {
        // combination or brass key chest
        ctx.fillStyle = solved ? '#0f291e' : '#241c13';
        ctx.fillRect(st.x, st.y, st.w, st.h);
        ctx.strokeStyle = solved ? '#34d399' : '#f59e0b';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(st.x, st.y, st.w, st.h);
        ctx.fillStyle = solved ? '#34d399' : '#fbbf24';
        ctx.fillRect(cx - 10, cy - 3, 20, 6);
      }

      ctx.restore();
    }
  }

  private renderAccessCards(ctx: CanvasRenderingContext2D): void {
    if (!this.level.accessCards) return;
    const pulse = 0.6 + 0.4 * Math.sin(this.elapsedTime * 4.2);
    for (const card of this.level.accessCards) {
      if (card.collected || this.isAccessCardLocked(card)) continue;
      ctx.save();
      ctx.translate(card.x, card.y);
      const rgb =
        card.color === 'amber'
          ? '245, 158, 11'
          : card.color === 'cyan'
            ? '34, 211, 238'
            : '56, 189, 248';
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
      glow.addColorStop(0, `rgba(${rgb}, ${0.55 * pulse})`);
      glow.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgb(${rgb})`;
      ctx.fillRect(-10, -7, 20, 14);
      ctx.fillStyle = '#070b12';
      ctx.fillRect(-7, -3, 14, 3);
      ctx.restore();
    }
  }

  private renderKeyItems(ctx: CanvasRenderingContext2D): void {
    if (!this.level.keyItems) return;
    const pulse = 0.6 + 0.4 * Math.sin(this.elapsedTime * 4.5);
    for (const key of this.level.keyItems) {
      if (key.collected) continue;
      ctx.save();
      ctx.translate(key.x, key.y);

      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
      glow.addColorStop(0, `rgba(251, 191, 36, ${0.52 * pulse})`);
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();

      // Brass key silhouette
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-6, 0, 5, 0, Math.PI * 2);
      ctx.moveTo(-1, 0);
      ctx.lineTo(11, 0);
      ctx.moveTo(7, 0);
      ctx.lineTo(7, 5);
      ctx.moveTo(11, 0);
      ctx.lineTo(11, 5);
      ctx.stroke();

      ctx.restore();
    }
  }

  private renderBatteryPickups(ctx: CanvasRenderingContext2D): void {
    if (!this.level.batteryPickups) return;
    const pulse = 0.65 + 0.35 * Math.sin(this.elapsedTime * 3.8);
    for (const bat of this.level.batteryPickups) {
      if (bat.collected) continue;
      ctx.save();
      ctx.translate(bat.x, bat.y);

      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
      glow.addColorStop(0, `rgba(52, 211, 153, ${0.42 * pulse})`);
      glow.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();

      // Battery cell body
      ctx.fillStyle = '#0f291e';
      ctx.fillRect(-7, -9, 14, 18);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-7, -9, 14, 18);

      // Positive terminal cap & green charge bar
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-3, -12, 6, 3);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(-4, -3, 8, 9);

      ctx.restore();
    }
  }

  private renderRecoveryItems(ctx: CanvasRenderingContext2D): void {
    if (!this.level.recoveryItems) return;
    const pulse = 0.62 + 0.38 * Math.sin(this.elapsedTime * 4.0);
    for (const item of this.level.recoveryItems) {
      if (item.collected) continue;
      ctx.save();
      ctx.translate(item.x, item.y);

      const rgb =
        item.kind === 'adrenaline'
          ? '56, 189, 248'
          : item.kind === 'painkiller'
            ? '52, 211, 153'
            : '248, 113, 113';
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
      glow.addColorStop(0, `rgba(${rgb}, ${0.44 * pulse})`);
      glow.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();

      if (item.kind === 'bandage') {
        // White/red trauma pouch with medical cross
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-10, -8, 20, 16);
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-10, -8, 20, 16);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-2, -5, 4, 10);
        ctx.fillRect(-5, -2, 10, 4);
      } else if (item.kind === 'painkiller') {
        // Amber-capped sedative vial
        ctx.fillStyle = '#064e3b';
        ctx.fillRect(-6, -8, 12, 17);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-6, -8, 12, 17);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-4, -11, 8, 3);
        ctx.fillStyle = '#34d399';
        ctx.fillRect(-3, -2, 6, 7);
      } else {
        // Epinephrine autoinjector syringe
        ctx.rotate(-0.45);
        ctx.fillStyle = '#0c4a6e';
        ctx.fillRect(-10, -4, 16, 8);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-10, -4, 16, 8);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(-6, -2, 8, 4);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(6, -1.5, 6, 3);
      }

      ctx.restore();
    }
  }

  private renderDecoyPickups(ctx: CanvasRenderingContext2D): void {
    if (!this.level.decoyPickups) return;
    const pulse = 0.62 + 0.38 * Math.sin(this.elapsedTime * 3.8 + 1.2);
    for (const d of this.level.decoyPickups) {
      if (d.collected) continue;
      ctx.save();
      ctx.translate(d.x, d.y);

      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
      glow.addColorStop(0, `rgba(251, 191, 36, ${0.4 * pulse})`);
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();

      // Small glass reagent bottle silhouette
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-6, -5, 12, 14, 3);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-3, -10, 6, 5);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.fillRect(-4, 1, 8, 5);

      ctx.restore();
    }
  }

  private renderSecretHatch(ctx: CanvasRenderingContext2D): void {
    const h = this.level.secretHatch;
    if (!h) return;
    const cx = h.x + h.w / 2;
    const cy = h.y + h.h / 2;
    const hasBlueprint = Boolean(
      this.level.evidenceItems?.some(
        (ev) => ev.id === h.requiredEvidenceId && ev.collected
      )
    );
    const hasMasterKey = Boolean(this.level.keyItems?.some((k) => k.collected));
    const powerOk = Boolean(this.level.powerPanel?.solved);
    const unlocked = hasBlueprint && (hasMasterKey || powerOk);
    const lit = this.isPointInFlashlightBeam(cx, cy, 22);

    ctx.save();
    ctx.globalAlpha = hasBlueprint ? 0.92 : 0.25 + lit * 0.65;
    ctx.fillStyle = unlocked ? '#1c1917' : '#0f172a';
    ctx.fillRect(h.x, h.y, h.w, h.h);
    ctx.strokeStyle = unlocked
      ? '#fbbf24'
      : hasBlueprint
        ? '#38bdf8'
        : '#64748b';
    ctx.lineWidth = unlocked ? 2 : 1.4;
    ctx.setLineDash(unlocked ? [] : [4, 3]);
    ctx.strokeRect(h.x, h.y, h.w, h.h);
    ctx.setLineDash([]);

    // Grate bars
    ctx.strokeStyle = unlocked ? 'rgba(251, 191, 36, 0.55)' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.2;
    for (let x = h.x + 8; x < h.x + h.w - 4; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, h.y + 4);
      ctx.lineTo(x, h.y + h.h - 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderEvidenceItems(ctx: CanvasRenderingContext2D): void {
    if (!this.level.evidenceItems) return;
    const pulse = 0.6 + 0.4 * Math.sin(this.elapsedTime * 3.4 + 0.6);
    for (const ev of this.level.evidenceItems) {
      if (ev.collected) continue;
      ctx.save();
      ctx.translate(ev.x, ev.y);

      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
      glow.addColorStop(0, `rgba(196, 181, 253, ${0.46 * pulse})`);
      glow.addColorStop(1, 'rgba(196, 181, 253, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();

      // Dossier folder silhouette
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(-10, -8, 20, 16);
      ctx.strokeStyle = '#c4b5fd';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-10, -8, 20, 16);
      ctx.fillStyle = '#ddd6fe';
      ctx.fillRect(-10, -11, 9, 3.5);
      // Printed file lines
      ctx.fillStyle = 'rgba(221, 214, 254, 0.75)';
      ctx.fillRect(-6, -3, 12, 2);
      ctx.fillRect(-6, 1, 9, 2);

      ctx.restore();
    }
  }

  private renderDroppedDecoys(ctx: CanvasRenderingContext2D): void {
    for (const m of this.droppedMarkers) {
      const fade = Math.max(0, 1 - m.age / m.maxAge);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(m.x, m.y);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        const a = i * 1.55 + 0.3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 3, Math.sin(a) * 3);
        ctx.lineTo(Math.cos(a) * 9, Math.sin(a) * 9);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const t of this.thrownDecoys) {
      ctx.save();
      ctx.translate(t.x, t.y - Math.sin(Math.min(1, t.age / 0.42) * Math.PI) * 18);
      ctx.rotate(t.age * 11);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-4, -6, 8, 12);
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1;
      ctx.strokeRect(-4, -6, 8, 12);
      ctx.restore();
    }
  }

  private renderPuddles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.level.puddles) {
      ctx.save();
      // Damp outer halo
      const rim = ctx.createRadialGradient(p.x, p.y, p.ry * 0.2, p.x, p.y, Math.max(p.rx, p.ry) + 8);
      rim.addColorStop(0, 'rgba(12, 22, 36, 0.58)');
      rim.addColorStop(1, 'rgba(12, 22, 36, 0)');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx + 8, p.ry + 6, 0.12, 0, Math.PI * 2);
      ctx.fill();

      // Main murky pool
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0.12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(24, 48, 78, 0.45)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.20)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Subtle glossy water specular crescent
      ctx.beginPath();
      ctx.ellipse(p.x - p.rx * 0.18, p.y - p.ry * 0.22, p.rx * 0.42, p.ry * 0.25, 0.12, 0, Math.PI);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.14)';
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderObstacleShadows(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const obs of this.level.obstacles) {
      // Soft offset drop shadow + tight contact ambient occlusion
      ctx.fillStyle = 'rgba(2, 4, 8, 0.56)';
      ctx.fillRect(obs.x + 6, obs.y + 7, obs.w, obs.h);
      ctx.fillStyle = 'rgba(1, 2, 5, 0.42)';
      ctx.fillRect(obs.x - 2, obs.y - 2, obs.w + 5, obs.h + 5);
    }

    if (this.level.hidingSpots) {
      for (const h of this.level.hidingSpots) {
        ctx.fillStyle = 'rgba(2, 4, 8, 0.48)';
        ctx.fillRect(h.x + 5, h.y + 6, h.w, h.h);
      }
    }
    ctx.restore();
  }

  private renderObstacles(ctx: CanvasRenderingContext2D): void {
    for (const obs of this.level.obstacles) {
      this.drawSingleObstacle(ctx, obs);
    }
  }

  private drawSingleObstacle(ctx: CanvasRenderingContext2D, obs: Obstacle): void {
    ctx.save();
    if (obs.kind === 'wall') {
      ctx.fillStyle = this.wallPattern ?? '#161c27';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);

      // Subtle top/left edge bevel highlight & bottom shadow baseboard
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.13)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(obs.x + 0.5, obs.y + obs.h - 0.5);
      ctx.lineTo(obs.x + 0.5, obs.y + 0.5);
      ctx.lineTo(obs.x + obs.w - 0.5, obs.y + 0.5);
      ctx.stroke();

      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 2;
      ctx.strokeRect(obs.x + 0.5, obs.y + 0.5, obs.w - 1, obs.h - 1);

      // Mold / rust wear bands on longer corridor walls
      if (obs.w > 120) {
        ctx.fillStyle = 'rgba(4, 7, 12, 0.34)';
        for (let wx = obs.x + 36; wx < obs.x + obs.w - 28; wx += 95) {
          ctx.fillRect(wx, obs.y + 2, 18, obs.h - 4);
        }
      }
    } else if (obs.kind === 'elevator') {
      // Recessed metallic shaft casing
      ctx.fillStyle = '#181418';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.fillStyle = '#252932';
      ctx.fillRect(obs.x + 4, obs.y + 4, obs.w - 8, obs.h - 10);

      // Tarnished steel double doors + rust streaks
      ctx.fillStyle = 'rgba(127, 29, 29, 0.18)';
      ctx.fillRect(obs.x + 12, obs.y + 8, 22, obs.h - 16);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(obs.x + obs.w * 0.47, obs.y + 4);
      ctx.lineTo(obs.x + obs.w * 0.47, obs.y + obs.h - 6);
      ctx.moveTo(obs.x + obs.w * 0.55, obs.y + 4);
      ctx.lineTo(obs.x + obs.w * 0.55, obs.y + obs.h - 6);
      ctx.stroke();

      // Hazard threshold & dead red floor indicator
      ctx.fillStyle = '#b45309';
      ctx.fillRect(obs.x + 4, obs.y + obs.h - 5, obs.w - 8, 3);
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 2;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(obs.x + obs.w / 2, obs.y + 6, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.kind === 'surgicalTable') {
      ctx.fillStyle = '#192430';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.fillStyle = '#233140';
      ctx.fillRect(obs.x + 5, obs.y + 5, obs.w - 10, obs.h - 10);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      // Stained clinical cloth & surgical blood smear
      ctx.fillStyle = 'rgba(127, 29, 29, 0.52)';
      ctx.fillRect(obs.x + 26, obs.y + 11, obs.w - 52, obs.h - 22);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.18)';
      ctx.fillRect(obs.x + 8, obs.y + 9, 14, obs.h - 18);
    } else if (obs.kind === 'bed') {
      ctx.fillStyle = '#1e2733';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      // Metal frame rails
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      // Stained mattress & crumpled sheet
      ctx.fillStyle = 'rgba(203, 213, 225, 0.11)';
      ctx.fillRect(obs.x + 5, obs.y + 5, obs.w - 10, obs.h - 10);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
      ctx.fillRect(obs.x + 8, obs.y + 8, 20, obs.h - 16);
      ctx.fillStyle = 'rgba(127, 29, 29, 0.22)';
      ctx.fillRect(obs.x + 42, obs.y + 12, 24, obs.h - 24);
    } else if (obs.kind === 'pillar') {
      ctx.fillStyle = this.wallPattern ?? '#1d2533';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(obs.x + 2, obs.y + 2, obs.w - 4, obs.h - 4);
      ctx.strokeStyle = '#0b0f17';
      ctx.lineWidth = 2;
      ctx.strokeRect(obs.x + 0.5, obs.y + 0.5, obs.w - 1, obs.h - 1);
    } else if (obs.kind === 'gurney') {
      // Corner caster wheels
      ctx.fillStyle = '#0b0f17';
      ctx.fillRect(obs.x - 2, obs.y + 3, 4, 6);
      ctx.fillRect(obs.x + obs.w - 2, obs.y + 3, 4, 6);
      ctx.fillRect(obs.x - 2, obs.y + obs.h - 9, 4, 6);
      ctx.fillRect(obs.x + obs.w - 2, obs.y + obs.h - 9, 4, 6);

      ctx.fillStyle = '#232c3a';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.14)';
      ctx.fillRect(obs.x + 6, obs.y + 6, obs.w - 12, obs.h - 12);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.24)';
      ctx.fillRect(obs.x + 10, obs.y + 9, 20, obs.h - 18);
    } else if (obs.kind === 'locker') {
      ctx.fillStyle = '#1b242f';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
      for (let lx = obs.x; lx < obs.x + obs.w - 8; lx += 24) {
        if (lx > obs.x) {
          ctx.beginPath();
          ctx.moveTo(lx, obs.y + 3);
          ctx.lineTo(lx, obs.y + obs.h - 3);
          ctx.stroke();
        }
        // Vent louvers on each locker bay
        ctx.fillStyle = 'rgba(7, 10, 16, 0.72)';
        ctx.fillRect(lx + 6, obs.y + 7, 12, 2);
        ctx.fillRect(lx + 6, obs.y + 11, 12, 2);
      }
    } else {
      // Weathered wooden crate with planks & cross-brace
      ctx.fillStyle = '#271f18';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = '#5c4938';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = 'rgba(92, 73, 56, 0.65)';
      ctx.beginPath();
      ctx.moveTo(obs.x + 4, obs.y + 4);
      ctx.lineTo(obs.x + obs.w - 4, obs.y + obs.h - 4);
      ctx.moveTo(obs.x + 4, obs.y + obs.h - 4);
      ctx.lineTo(obs.x + obs.w - 4, obs.y + 4);
      ctx.stroke();
      ctx.strokeRect(obs.x + 4, obs.y + 4, obs.w - 8, obs.h - 8);
    }
    ctx.restore();
  }

  private renderExteriorStormGround(ctx: CanvasRenderingContext2D): void {
    const { worldWidth, worldHeight } = this.level;
    const flashBoost = this.lightningFlash * 0.24;
    ctx.save();
    ctx.fillStyle = `rgba(12, 20, 34, ${0.42 + flashBoost})`;
    const pad = 400;
    ctx.fillRect(-pad, -pad, worldWidth + pad * 2, pad);
    ctx.fillRect(-pad, worldHeight, worldWidth + pad * 2, pad);
    ctx.fillRect(-pad, 0, pad, worldHeight);
    ctx.fillRect(worldWidth, 0, pad, worldHeight);
    ctx.restore();
  }

  private renderCorridorDrips(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const d of this.corridorDrips) {
      if (d.rippleAge < 0.75) {
        const t = d.rippleAge / 0.75;
        const r = 3 + t * 24;
        ctx.strokeStyle = `rgba(125, 211, 252, ${(1 - t) * 0.45})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, r, r * 0.52, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (d.falling) {
        const dropY = d.y - 32 * (1 - d.fallProgress);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(d.x, dropY - 7);
        ctx.lineTo(d.x, dropY);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private renderWindows(ctx: CanvasRenderingContext2D): void {
    if (!this.level.windows) return;
    const flash = this.lightningFlash;
    for (const win of this.level.windows) {
      ctx.save();
      ctx.fillStyle = flash > 0.05 ? '#1e3a5f' : '#071324';
      ctx.fillRect(win.x, win.y, win.w, win.h);

      // Stormy moonlight & lightning sheen inside glass panes
      const sheen = ctx.createLinearGradient(win.x, win.y, win.x + win.w, win.y + win.h);
      sheen.addColorStop(0, `rgba(147, 197, 253, ${0.18 + flash * 0.65})`);
      sheen.addColorStop(0.5, `rgba(56, 189, 248, ${0.06 + flash * 0.4})`);
      sheen.addColorStop(1, `rgba(147, 197, 253, ${0.14 + flash * 0.55})`);
      ctx.fillStyle = sheen;
      ctx.fillRect(win.x + 1, win.y + 1, win.w - 2, win.h - 2);

      ctx.strokeStyle = win.broken
        ? `rgba(186, 230, 253, ${0.55 + flash * 0.45})`
        : 'rgba(125, 211, 252, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(win.x, win.y, win.w, win.h);

      // Iron security bars
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.2;
      for (let bx = win.x + 16; bx < win.x + win.w - 6; bx += 16) {
        ctx.beginPath();
        ctx.moveTo(bx, win.y);
        ctx.lineTo(bx, win.y + win.h);
        ctx.stroke();
      }

      // Broken window jagged glass gap & frost shards
      if (win.broken) {
        ctx.fillStyle = 'rgba(2, 6, 14, 0.85)';
        ctx.beginPath();
        ctx.moveTo(win.x + win.w * 0.32, win.y + 1);
        ctx.lineTo(win.x + win.w * 0.46, win.y + win.h * 0.55);
        ctx.lineTo(win.x + win.w * 0.58, win.y + 2);
        ctx.lineTo(win.x + win.w * 0.66, win.y + win.h - 1);
        ctx.lineTo(win.x + win.w * 0.38, win.y + win.h - 2);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(224, 242, 254, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(win.x + win.w * 0.24, win.y + 2);
        ctx.lineTo(win.x + win.w * 0.36, win.y + win.h * 0.6);
        ctx.moveTo(win.x + win.w * 0.68, win.y + 2);
        ctx.lineTo(win.x + win.w * 0.56, win.y + win.h * 0.72);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private renderWindowDrafts(ctx: CanvasRenderingContext2D): void {
    if (this.windowDrafts.length === 0) return;
    ctx.save();
    for (const wd of this.windowDrafts) {
      const life = Math.sin((wd.age / wd.maxAge) * Math.PI);
      ctx.strokeStyle = `rgba(186, 230, 253, ${0.28 * life * this.stormIntensity})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(wd.x, wd.y);
      ctx.lineTo(wd.x - wd.vx * 0.16, wd.y - wd.vy * 0.16);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderExteriorHeavyRain(ctx: CanvasRenderingContext2D): void {
    const { worldWidth, worldHeight } = this.level;
    const flashBoost = this.lightningFlash * 0.35;
    ctx.save();

    // Clip outside the building perimeter so heavy rain visibly pours outside & at window borders
    ctx.beginPath();
    ctx.rect(-360, -360, worldWidth + 720, worldHeight + 720);
    ctx.rect(6, 6, worldWidth - 12, worldHeight - 12);
    ctx.clip('evenodd');

    for (const drop of this.rainDrops) {
      ctx.strokeStyle = `rgba(147, 197, 253, ${Math.min(
        0.85,
        (drop.alpha + flashBoost) * this.stormIntensity
      )})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.len * 0.34, drop.y + drop.len);
      ctx.stroke();
    }

    // Raindrop splashes along window sills
    for (const sp of this.rainSplashes) {
      const t = sp.age / sp.maxAge;
      const r = 2 + t * 8;
      ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - t) * (0.4 + flashBoost)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, r, r * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderDoors(ctx: CanvasRenderingContext2D): void {
    for (const door of this.level.doors) {
      ctx.save();
      if (door.isSwinging) {
        const swingDir = door.facing === 'down' ? -1 : 1;
        const radius = Math.min(48, door.w * 0.6);

        // Floor swing arc guide
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(
          door.x,
          door.y + door.h / 2,
          radius,
          swingDir > 0 ? 0 : -Math.PI * 0.5,
          swingDir > 0 ? Math.PI * 0.5 : 0
        );
        ctx.stroke();
        ctx.setLineDash([]);

        // Hinged door jambs
        ctx.fillStyle = '#334155';
        ctx.fillRect(door.x - 3, door.y + 2, 5, door.h - 4);
        ctx.fillRect(door.x + door.w - 2, door.y + 2, 5, door.h - 4);

        // Steel leaf
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        if (door.swingOpen) {
          ctx.moveTo(door.x, door.y + door.h / 2);
          ctx.lineTo(door.x, door.y + door.h / 2 + swingDir * radius);
        } else {
          ctx.moveTo(door.x, door.y + door.h / 2);
          ctx.lineTo(door.x + door.w, door.y + door.h / 2);
        }
        ctx.stroke();
        ctx.restore();
        continue;
      }

      const pulse = 0.55 + 0.45 * Math.sin(this.elapsedTime * 3.2);
      const isTrue = door.isTrueExit;
      const locked = Boolean(door.isLocked && isTrue);

      // Door threshold light bleed
      const cx = door.x + door.w / 2;
      const cy = door.y + door.h / 2;
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 56);
      if (isTrue && !locked) {
        glow.addColorStop(0, `rgba(56, 189, 248, ${0.28 * pulse})`);
        glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      } else if (door.emitsFalseWhisper) {
        glow.addColorStop(0, `rgba(239, 68, 68, ${0.22 * pulse})`);
        glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      } else {
        glow.addColorStop(0, 'rgba(245, 158, 11, 0.16)');
        glow.addColorStop(1, 'rgba(148, 163, 184, 0)');
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 56, 0, Math.PI * 2);
      ctx.fill();

      // Heavy metal jamb & door leaf
      ctx.fillStyle = '#0a0d14';
      ctx.fillRect(door.x - 2, door.y - 2, door.w + 4, door.h + 4);

      ctx.fillStyle = door.inspected
        ? '#3b1518'
        : isTrue && !locked
          ? '#132638'
          : '#251a1d';
      ctx.fillRect(door.x, door.y, door.w, door.h);

      // Observation glass slit & push handle bar
      ctx.fillStyle =
        isTrue && !locked
          ? 'rgba(125, 211, 252, 0.42)'
          : locked
            ? 'rgba(245, 158, 11, 0.32)'
            : 'rgba(148, 163, 184, 0.22)';
      ctx.fillRect(door.x + 5, door.y + 12, door.w - 10, 18);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(door.x + 4, cy + 4, 4, 16);

      ctx.strokeStyle = door.inspected
        ? '#ef4444'
        : isTrue && !locked
          ? `rgba(125, 211, 252, ${0.5 + 0.3 * pulse})`
          : isTrue && locked
            ? '#f59e0b'
            : 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(door.x, door.y, door.w, door.h);

      // Level 3 Emergency Exit circuit power & 3-card status LEDs
      if (this.level.id === 3 && door.id === 'l3-emergency-exit') {
        const exitWing = this.electricalGrid.wings.CENTRAL_EXIT;
        const powerOk = Boolean(this.level.powerPanel?.solved && exitWing === 'ACTIVE');
        ctx.fillStyle = powerOk
          ? '#34d399'
          : exitWing === 'BACKUP'
            ? '#f59e0b'
            : '#ef4444';
        ctx.beginPath();
        ctx.arc(door.x - 10, door.y + 18, 4.5, 0, Math.PI * 2);
        ctx.fill();

        const cards = this.level.accessCards ?? [];
        cards.forEach((c, idx) => {
          ctx.fillStyle = c.collected ? '#38bdf8' : '#334155';
          ctx.fillRect(door.x - 13, door.y + 34 + idx * 14, 6, 8);
        });
      }

      ctx.restore();
    }
  }

  private renderShadows(ctx: CanvasRenderingContext2D): void {
    for (const s of this.level.shadows) {
      if (!s.active || s.alpha <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha = s.alpha;
      ctx.translate(s.x, s.y);

      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 32);
      grad.addColorStop(0, 'rgba(2, 4, 9, 0.95)');
      grad.addColorStop(1, 'rgba(2, 4, 9, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 34, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(186, 230, 253, 0.65)';
      ctx.beginPath();
      ctx.arc(-4, -12, 1.8, 0, Math.PI * 2);
      ctx.arc(4, -12, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private renderMovingBlockers(ctx: CanvasRenderingContext2D): void {
    const stunned = this.blockerStunTimer > 0;
    for (const mb of this.level.movingBlockers) {
      const ai = this.blockerAI.get(mb.id);
      const aiState = ai?.state ?? 'PATROL';
      const alertBlend = stunned ? 0 : ai?.alertBlend ?? 0;
      const stridePhase = ai?.stridePhase ?? this.elapsedTime * 2.5;
      const attackProgress = ai && ai.attackTimer > 0 ? ai.attackTimer / 0.42 : 0;
      const isAlerted = !stunned && aiState !== 'PATROL';

      const lungeDist = attackProgress > 0 ? Math.sin(attackProgress * Math.PI) * 11 : 0;
      const stunJitterX = stunned ? Math.sin(this.elapsedTime * 48 + mb.x) * 2.4 : 0;
      const stunJitterY = stunned ? Math.cos(this.elapsedTime * 52 + mb.y) * 2.4 : 0;
      const facing = ai?.angle ?? 0;

      ctx.save();
      ctx.translate(
        mb.x + Math.cos(facing) * lungeDist + stunJitterX,
        mb.y + Math.sin(facing) * lungeDist + stunJitterY
      );

      const pulse = 0.65 + 0.35 * Math.sin(this.elapsedTime * (5.2 + alertBlend * 4) + mb.x);

      const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, mb.radius + 22 + alertBlend * 8);
      aura.addColorStop(
        0,
        stunned
          ? `rgba(56, 189, 248, ${0.44 * pulse})`
          : isAlerted
            ? `rgba(245, 158, 11, ${0.52 * pulse})`
            : `rgba(220, 38, 38, ${0.45 * pulse})`
      );
      aura.addColorStop(
        1,
        stunned
          ? 'rgba(56, 189, 248, 0)'
          : isAlerted
            ? 'rgba(245, 158, 11, 0)'
            : 'rgba(220, 38, 38, 0)'
      );
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, mb.radius + 22 + alertBlend * 8, 0, Math.PI * 2);
      ctx.fill();

      // Rotate toward facing angle for directional clarity
      ctx.rotate(facing + Math.PI / 2);

      // Undulating patrol/chase cloak tendrils & claw arms
      const stepSway = Math.sin(stridePhase) * (3 + alertBlend * 3.5);
      const armReach = alertBlend * 7 + attackProgress * 10;
      ctx.strokeStyle = stunned ? 'rgba(56, 189, 248, 0.55)' : 'rgba(10, 12, 18, 0.85)';
      ctx.lineCap = 'round';
      ctx.lineWidth = 3.5;
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(side * (mb.radius * 0.65), 0);
        ctx.lineTo(
          side * (mb.radius * 0.8 + 4),
          -mb.radius * 0.5 - armReach + side * stepSway * 0.45
        );
        ctx.stroke();

        // Trailing rear shadow wisps
        ctx.beginPath();
        ctx.moveTo(side * 6, mb.radius * 0.6);
        ctx.quadraticCurveTo(
          side * 9 + stepSway * 0.4,
          mb.radius * 1.1,
          side * 5 - stepSway * 0.3,
          mb.radius * 1.45
        );
        ctx.stroke();
      }

      // Main silhouette body with forward chase compression
      const leanScale = 1 + alertBlend * 0.1 + attackProgress * 0.14;
      ctx.save();
      ctx.scale(1 / Math.sqrt(leanScale), leanScale);
      ctx.fillStyle = '#090b10';
      ctx.beginPath();
      ctx.arc(0, 0, mb.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = stunned
        ? '#38bdf8'
        : attackProgress > 0
          ? '#fef2f2'
          : isAlerted
            ? '#f59e0b'
            : mb.kind === 'gate'
              ? '#f87171'
              : '#dc2626';
      ctx.lineWidth = isAlerted || attackProgress > 0 ? 2.4 : 2;
      ctx.stroke();
      ctx.restore();

      // Scanning eyes & electrical stun flicker
      const eyeOffset = isAlerted ? Math.sin(this.elapsedTime * 6 + mb.y) * 1.4 : 0;
      ctx.fillStyle = stunned
        ? Math.sin(this.elapsedTime * 30) > 0
          ? '#e0f2fe'
          : '#38bdf8'
        : isAlerted
          ? '#fde68a'
          : '#fca5a5';
      ctx.beginPath();
      ctx.arc(-5 + eyeOffset, -5, 2.5, 0, Math.PI * 2);
      ctx.arc(5 + eyeOffset, -5, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Crimson attack swipe arc
      if (attackProgress > 0) {
        ctx.strokeStyle = `rgba(248, 113, 113, ${attackProgress * 0.9})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, -4, mb.radius + 11, -Math.PI * 0.82, -Math.PI * 0.18);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private renderHospitalMonster(ctx: CanvasRenderingContext2D): void {
    if (!this.monster.active) return;
    const m = this.monster;
    const attackNorm = m.attackTimer > 0 ? m.attackTimer / 0.48 : 0;
    const recoilNorm = m.recoilTimer > 0 ? m.recoilTimer / 0.28 : 0;
    const lungeDist =
      (attackNorm > 0 ? Math.sin(attackNorm * Math.PI) * 16 : 0) -
      (recoilNorm > 0 ? Math.sin(recoilNorm * Math.PI) * 7 : 0);

    ctx.save();
    ctx.translate(
      m.x + Math.cos(m.angle) * lungeDist,
      m.y + Math.sin(m.angle) * lungeDist
    );
    ctx.rotate(m.angle + (recoilNorm > 0 ? Math.sin(recoilNorm * 18) * 0.12 : 0));

    const chase = m.chaseBlend;
    const alert = Math.max(m.investigateBlend, m.searchBlend);
    const sway = Math.sin(m.stridePhase) * (4.2 + chase * 4.5 + alert * 1.6);
    const reach = 2.5 + chase * 8.5 + alert * 3.5 + attackNorm * 13;
    const breathe =
      1 + Math.sin(this.elapsedTime * (3.2 + chase * 4.6)) * (0.045 + chase * 0.035);

    // Alert-reactive dark shadow aura
    const aura = ctx.createRadialGradient(0, 0, 5, 0, 0, 54 + chase * 12);
    aura.addColorStop(
      0,
      attackNorm > 0 || chase > 0.45
        ? `rgba(220, 38, 38, ${0.35 + chase * 0.26 + attackNorm * 0.2})`
        : alert > 0.35
          ? `rgba(217, 119, 6, ${0.32 + alert * 0.14})`
          : 'rgba(127, 29, 29, 0.30)'
    );
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 54 + chase * 12, 0, Math.PI * 2);
    ctx.fill();

    // Trailing shadow smoke tendrils (longer & more agitated during chase)
    ctx.strokeStyle = 'rgba(4, 6, 12, 0.85)';
    ctx.lineCap = 'round';
    for (let t = -1; t <= 1; t++) {
      const wave =
        Math.sin(this.elapsedTime * (4.5 + chase * 4) + t * 1.7 + m.stridePhase * 0.5) *
        (5 + chase * 4);
      ctx.lineWidth = 4 - Math.abs(t);
      ctx.beginPath();
      ctx.moveTo(-12, t * 7);
      ctx.quadraticCurveTo(
        -24,
        t * 9 + wave,
        -35 - chase * 11,
        t * 5 - wave * 0.6
      );
      ctx.stroke();
    }

    // Articulated upper + forearm + clawed fingers (left & right out of phase + attack slash sweep)
    const slashSwing = attackNorm > 0 ? Math.sin(attackNorm * Math.PI) * 14 : 0;
    const drawClawedArm = (side: -1 | 1, phaseOffset: number) => {
      const elbowX = 11 + phaseOffset * 0.45 + reach * 0.4;
      const elbowY = side * (16 + Math.abs(phaseOffset) * 0.25);
      const handX = 24 + phaseOffset * 0.75 + reach;
      const handY = side * (13 - phaseOffset * 0.2) - side * slashSwing * 0.65;

      ctx.strokeStyle = '#06080f';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(2, side * 11);
      ctx.lineTo(elbowX, elbowY);
      ctx.lineTo(handX, handY);
      ctx.stroke();

      // Long shadow claws
      ctx.strokeStyle =
        attackNorm > 0
          ? '#fca5a5'
          : chase > 0.5
            ? '#b91c1c'
            : alert > 0.4
              ? '#b45309'
              : '#334155';
      ctx.lineWidth = attackNorm > 0 ? 2.1 : 1.6;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + 8 + chase * 2, handY - side * 2);
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + 9 + chase * 3, handY + side * 2);
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + 7 + chase * 2, handY + side * 5);
      ctx.stroke();
    };
    drawClawedArm(-1, sway);
    drawClawedArm(1, -sway);

    // Sweeping slash arc visual when monster strikes
    if (attackNorm > 0) {
      ctx.strokeStyle = `rgba(248, 113, 113, ${attackNorm * 0.92})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(14, 0, 29, -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = `rgba(254, 226, 226, ${attackNorm * 0.7})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(18, 0, 24, -0.75, 0.75);
      ctx.stroke();
    }

    // Hunched shadow torso (tighter predator hunch when chasing)
    ctx.save();
    ctx.scale(breathe * (1 + chase * 0.08), (1 / breathe) * (1 - chase * 0.06));
    ctx.fillStyle = recoilNorm > 0.35 ? '#1f1014' : '#05070c';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 19, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle =
      attackNorm > 0 || chase > 0.55
        ? '#ef4444'
        : alert > 0.4
          ? '#f59e0b'
          : '#7f1d1d';
    ctx.lineWidth = 1.8 + chase * 0.5;
    ctx.stroke();
    ctx.restore();

    // Articulated scanning head & glowing eyes
    ctx.save();
    ctx.translate(6 + chase * 2.5, 0);
    ctx.rotate(m.headOffset);
    ctx.fillStyle = '#070a12';
    ctx.beginPath();
    ctx.ellipse(4, 0, 10, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle =
      attackNorm > 0
        ? '#ffffff'
        : chase > 0.5
          ? '#fecaca'
          : alert > 0.4
            ? '#fde68a'
            : '#ef4444';
    ctx.beginPath();
    ctx.arc(8, -4.2, 2.7 + chase * 0.6, 0, Math.PI * 2);
    ctx.arc(8, 4.2, 2.7 + chase * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const hideScale = Math.max(0.45, 1 - p.hideBlend * 0.55);
    const crouch = p.crouchBlend;
    const run = p.runBlend;
    const walk = p.walkBlend;
    const lightRaise = p.flashlightBlend;
    const hurtNorm = p.hurtTimer > 0 ? p.hurtTimer / 0.45 : 0;

    // Damage knockback recoil offset in world coordinates before local rotation
    const hurtRecoil = hurtNorm > 0 ? Math.sin(hurtNorm * Math.PI) * 5.5 : 0;
    const drawX = p.x + Math.cos(p.hurtDirAngle) * hurtRecoil;
    const drawY = p.y + Math.sin(p.hurtDirAngle) * hurtRecoil;

    ctx.save();
    ctx.translate(drawX, drawY);

    // Damage hit flash ring around player
    if (hurtNorm > 0.05) {
      ctx.strokeStyle = `rgba(248, 113, 113, ${hurtNorm * 0.72})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + (1 - hurtNorm) * 14, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(p.angle + (hurtNorm > 0 ? Math.sin(hurtNorm * 22) * 0.18 : 0));
    ctx.scale(hideScale, hideScale);

    if (p.hideBlend > 0.05) {
      ctx.globalAlpha = Math.max(0.15, 1 - p.hideBlend * 0.85);
    } else if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 14) % 2 === 0) {
      ctx.globalAlpha = 0.52;
    }

    const activeMove = Math.max(walk, run);
    const strideLen = (4.2 + run * 4.5 - crouch * 1.4) * activeMove;
    const leftStep = Math.sin(p.stridePhase) * strideLen;
    const rightStep = -leftStep;
    const shoulderTwist = Math.sin(p.stridePhase) * (0.08 + run * 0.1) * activeMove;
    const idleBreath = Math.sin(this.elapsedTime * 2.6) * 0.45;

    // 1. Dynamic ground contact shadow
    ctx.fillStyle = 'rgba(2, 4, 9, 0.48)';
    ctx.beginPath();
    ctx.ellipse(-1, 2, 13 + run * 3 - crouch * 1.5, 15 - crouch * 2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Articulated alternating boots/feet
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    // Left boot
    ctx.beginPath();
    ctx.ellipse(2 + leftStep, -6.5 + crouch * 1.1, 4.5, 2.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Right boot
    ctx.beginPath();
    ctx.ellipse(2 + rightStep, 6.5 - crouch * 1.1, 4.5, 2.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 3. Torso / Coat with crouch compression & sprint forward lean
    const torsoScaleX = 1 + run * 0.1 - crouch * 0.14;
    const torsoScaleY = 1 - run * 0.08 - crouch * 0.12;
    ctx.save();
    ctx.rotate(shoulderTwist);
    ctx.scale(torsoScaleX, torsoScaleY);
    ctx.fillStyle = hurtNorm > 0.45 ? '#5b2833' : '#334155';
    ctx.beginPath();
    ctx.ellipse(run * 1.5 - crouch * 1.2, idleBreath * 0.25, 10.5, 13.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = crouch > 0.5 ? '#7dd3fc' : '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // 4. Left balancing arm (swings opposite feet when walking/running; tucks when crouching)
    const leftArmSwing = -leftStep * 0.85 * (1 - crouch * 0.4);
    ctx.strokeStyle = '#475569';
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(0, -10.5 + crouch * 1.2);
    ctx.lineTo(5 + leftArmSwing, -11.5 + crouch * 2.2);
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(5.5 + leftArmSwing, -11.5 + crouch * 2.2, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // 5. Right flashlight-holding arm (smoothly raises into aim vs rests by side)
    const restX = 3 - leftStep * 0.35;
    const restY = 11.2 - crouch * 1.5;
    const aimX = 11.5 - crouch * 1.8 + run * 1.6 + Math.sin(p.stridePhase * 2) * (0.6 + run * 1.2) * activeMove;
    const aimY = 5.4 - crouch * 1.2;
    const handX = restX + (aimX - restX) * lightRaise;
    const handY = restY + (aimY - restY) * lightRaise;
    const gripAngle = (1 - lightRaise) * 0.55 - crouch * 0.08 * lightRaise;

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(1, 10 - crouch * 1.4);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Flashlight barrel + glowing lens in right hand
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(gripAngle);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-1, -2.3, 11.5, 4.6);
    const beamState = this.evaluateFlashlightBeam();
    ctx.fillStyle = !beamState.active
      ? '#475569'
      : this.player.flashlightBattery <= 25
        ? '#f59e0b'
        : this.player.flashlightBrightness === 'HIGH'
          ? '#f8fafc'
          : '#fef08a';
    ctx.fillRect(9.5, -1.9, 3, 3.8);
    ctx.restore();

    // 6. Head & hood collar (tucked forward slightly when crouching or sprinting)
    const headX = 1.2 + run * 2.2 + crouch * 1.8 - hurtNorm * 1.8;
    const headRadius = 7.4 - crouch * 0.5;
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(headX, 0, headRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  }

  private evaluateCeilingLight(light: LevelConfig['ceilingLights'][number]): {
    isLit: boolean;
    intensity: number;
    sputter: boolean;
    backupAmber?: boolean;
  } {
    if (this.level.id === 3 && light.wingId) {
      const wingStatus = this.electricalGrid.wings[light.wingId];
      if (wingStatus === 'ACTIVE') {
        if (this.globalPowerOutageTimer > 0 && light.color !== 'red') {
          return { isLit: false, intensity: 0, sputter: true };
        }
        const steadyWave = Math.sin(this.elapsedTime * 1.4 + light.phase) * 0.08 + 0.92;
        return { isLit: true, intensity: steadyWave, sputter: false };
      }

      if (wingStatus === 'BACKUP') {
        if (this.globalPowerOutageTimer > 0 && light.color !== 'red') {
          return { isLit: false, intensity: 0, sputter: true };
        }
        const emergencyWave = Math.sin(this.elapsedTime * 2.2 + light.phase) * 0.14 + 0.58;
        return {
          isLit: true,
          intensity: emergencyWave,
          sputter: false,
          backupAmber: true,
        };
      }

      // Wing is OFFLINE or TRIPPED: only pilot red emergency lights & generator room beacon softly flicker
      if (light.color !== 'red' && light.id !== 'l3-power') {
        return { isLit: false, intensity: 0, sputter: wingStatus === 'TRIPPED' };
      }
    }

    if (this.globalPowerOutageTimer > 0 && light.color !== 'red') {
      return { isLit: false, intensity: 0, sputter: false };
    }
    const wave =
      Math.sin(this.elapsedTime * light.flickerSpeed + light.phase) * 0.5 + 0.5;
    const rapidBurst =
      Math.sin(this.elapsedTime * 27.4 + light.phase * 5.1) * 0.5 + 0.5;
    const ballastDip =
      Math.sin(this.elapsedTime * 7.3 + light.phase * 2.7) > 0.84 &&
      rapidBurst < 0.42;

    const signal = wave * 0.68 + rapidBurst * 0.32;
    const isLit = !ballastDip && signal > 1 - light.dutyCycle;
    const sputter = ballastDip || signal < (1 - light.dutyCycle) + 0.08;
    const rawIntensity = isLit ? 0.42 + 0.52 * wave - (sputter ? 0.18 : 0) : 0;
    const dimmedOffline =
      this.level.id === 3 &&
      light.wingId &&
      (this.electricalGrid.wings[light.wingId] === 'OFFLINE' ||
        this.electricalGrid.wings[light.wingId] === 'TRIPPED')
        ? 0.48
        : 1;

    return {
      isLit,
      intensity: Math.max(0, rawIntensity * dimmedOffline),
      sputter,
    };
  }

  private renderFluorescentFixtures(ctx: CanvasRenderingContext2D): void {
    for (const light of this.level.ceilingLights) {
      const state = this.evaluateCeilingLight(light);
      ctx.save();
      ctx.translate(light.x, light.y);

      // Troffer housing casing
      ctx.fillStyle = '#0f1622';
      ctx.fillRect(-20, -6, 40, 12);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      ctx.strokeRect(-20, -6, 40, 12);

      // Dual fluorescent glass tubes
      const offTube = '#1e293b';
      const litTube =
        light.color === 'red'
          ? '#fca5a5'
          : light.color === 'amber'
            ? '#fde68a'
            : '#e0f2fe';
      ctx.fillStyle = state.isLit ? litTube : offTube;
      ctx.globalAlpha = state.isLit ? Math.max(0.45, state.intensity) : 0.7;
      ctx.fillRect(-16, -3.5, 32, 2.5);
      ctx.fillRect(-16, 1, 32, 2.5);
      ctx.restore();
    }
  }

  private rayIntersectAABB(
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    maxDist: number
  ): number {
    const invDx = dx === 0 ? 1e9 : 1 / dx;
    const invDy = dy === 0 ? 1e9 : 1 / dy;

    const t1 = (rx - ox) * invDx;
    const t2 = (rx + rw - ox) * invDx;
    const t3 = (ry - oy) * invDy;
    const t4 = (ry + rh - oy) * invDy;

    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));

    if (tmax < 0 || tmin > tmax || tmin > maxDist) {
      return maxDist;
    }
    return tmin > 0 ? tmin : maxDist;
  }

  private computeFlashlightPolygon(
    ox: number,
    oy: number,
    centerAngle: number,
    spread: number,
    maxDist: number
  ): Vec2[] {
    const occluders = this.level.obstacles.filter((obs) => {
      if (
        obs.kind !== 'wall' &&
        obs.kind !== 'pillar' &&
        obs.kind !== 'elevator' &&
        obs.kind !== 'locker'
      ) {
        return false;
      }
      const cx = Math.max(obs.x, Math.min(ox, obs.x + obs.w));
      const cy = Math.max(obs.y, Math.min(oy, obs.y + obs.h));
      return Math.hypot(ox - cx, oy - cy) <= maxDist + 24;
    });

    const rayOffsets: number[] = [];
    const steps = 42;
    for (let i = 0; i <= steps; i++) {
      rayOffsets.push(-spread + (2 * spread * i) / steps);
    }

    // Add exact obstacle corner rays inside the cone for razor-sharp shadow edges
    for (const obs of occluders) {
      const corners = [
        [obs.x, obs.y],
        [obs.x + obs.w, obs.y],
        [obs.x, obs.y + obs.h],
        [obs.x + obs.w, obs.y + obs.h],
      ];
      for (const [cx, cy] of corners) {
        let rel = Math.atan2(cy - oy, cx - ox) - centerAngle;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        if (Math.abs(rel) < spread) {
          rayOffsets.push(rel - 0.002, rel + 0.002);
        }
      }
    }

    rayOffsets.sort((a, b) => a - b);

    const points: Vec2[] = [{ x: ox, y: oy }];
    for (const off of rayOffsets) {
      const ang = centerAngle + off;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let closest = maxDist;
      for (const obs of occluders) {
        const hit = this.rayIntersectAABB(
          ox,
          oy,
          dx,
          dy,
          obs.x,
          obs.y,
          obs.w,
          obs.h,
          closest
        );
        if (hit < closest) closest = hit;
      }
      points.push({ x: ox + dx * closest, y: oy + dy * closest });
    }
    return points;
  }

  private renderFogAndDust(ctx: CanvasRenderingContext2D): void {
    const fogMult = this.fogDensityMultiplier;
    for (const f of this.fogPuffs) {
      const a = Math.min(0.26, f.alpha * fogMult);
      const r = f.radius * (0.9 + fogMult * 0.12);
      const grad = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, r);
      grad.addColorStop(0, `rgba(148, 163, 184, ${a})`);
      grad.addColorStop(0.55, `rgba(100, 116, 139, ${a * 0.45})`);
      grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
    for (const d of this.dustMotes) {
      ctx.globalAlpha = d.alpha;
      ctx.fillRect(d.x, d.y, d.size, d.size);
    }
    ctx.globalAlpha = 1;
  }

  private renderLitDustSparkles(ctx: CanvasRenderingContext2D): void {
    const beamState = this.evaluateFlashlightBeam();
    if (
      !beamState.active ||
      !this.cachedBeamPolygon ||
      this.cachedBeamPolygon.length < 3
    ) {
      return;
    }
    const profile = this.getFlashlightProfile();
    const coneSpread = profile.spread;
    const coneMax = profile.range;
    const poly = this.cachedBeamPolygon;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i].x, poly[i].y);
    }
    ctx.closePath();
    ctx.clip();

    for (const d of this.dustMotes) {
      const dx = d.x - this.player.x;
      const dy = d.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > coneMax || dist < 16) continue;

      let rel = Math.atan2(dy, dx) - this.cachedAimAngle;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) > coneSpread) continue;

      const beamFactor = (1 - dist / coneMax) * (1 - Math.abs(rel) / coneSpread);
      const shimmer = 0.55 + 0.45 * Math.sin(this.elapsedTime * 3.1 + d.x * 0.1);
      ctx.fillStyle = `rgba(${profile.tintRgb}, ${Math.min(
        0.72,
        beamFactor * shimmer * 0.78 * beamState.strength
      )})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderBeamDetectedHighlights(ctx: CanvasRenderingContext2D): void {
    const beamState = this.evaluateFlashlightBeam();
    if (!beamState.active) return;

    // 1. Reveal hidden UV clues illuminated inside the flashlight cone
    if (this.level.bloodStains) {
      for (const bs of this.level.bloodStains) {
        if (!bs.hiddenUntilLit || !bs.clueText) continue;
        const lit = this.isPointInFlashlightBeam(bs.x, bs.y, 18);
        if (lit <= 0.08) continue;

        ctx.save();
        ctx.translate(bs.x, bs.y);
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.42 * lit})`;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.ellipse(0, 0, bs.rx + 4, bs.ry + 4, bs.angle, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = `rgba(125, 211, 252, ${Math.min(0.95, 0.45 + 0.65 * lit)})`;
        ctx.textAlign = 'center';
        ctx.fillText(
          bs.discovered ? `${bs.clueText} ✓` : bs.clueText,
          0,
          bs.ry + 16
        );
        ctx.restore();
      }
    }

    // 2. Highlight enemies / blockers / shadows spotted inside the flashlight beam
    const pulse = 0.6 + 0.4 * Math.sin(this.elapsedTime * 6.5);

    if (this.monster.active) {
      const m = this.monster;
      const lit = this.isPointInFlashlightBeam(m.x, m.y, 35);
      if (lit > 0.08) {
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.strokeStyle = `rgba(248, 113, 113, ${Math.min(0.85, 0.35 + lit * 0.65) * pulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius + 10, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(m.angle);
        ctx.fillStyle = '#fef2f2';
        ctx.beginPath();
        ctx.arc(10, -5, 3.2, 0, Math.PI * 2);
        ctx.arc(10, 5, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    for (const mb of this.level.movingBlockers) {
      const lit = this.isPointInFlashlightBeam(mb.x, mb.y, 28);
      if (lit <= 0.08) continue;
      ctx.save();
      ctx.translate(mb.x, mb.y);
      ctx.strokeStyle = `rgba(248, 113, 113, ${Math.min(0.8, 0.3 + lit * 0.55) * pulse})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, mb.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const s of this.level.shadows) {
      if (!s.active || s.alpha <= 0.04) continue;
      const lit = this.isPointInFlashlightBeam(s.x, s.y, 24);
      if (lit <= 0.08) continue;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.strokeStyle = `rgba(125, 211, 252, ${Math.min(0.65, lit * 0.6)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Reveal hairline mimic glyphs on cursed decoy doors when swept by beam
    for (const d of this.level.doors) {
      if (!d.emitsFalseWhisper || d.isSwinging) continue;
      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      const lit = this.isPointInFlashlightBeam(cx, cy, 22);
      if (lit <= 0.14) continue;
      ctx.save();
      ctx.strokeStyle = `rgba(248, 113, 113, ${Math.min(0.75, lit * 0.7)})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(d.x - 3, d.y - 3, d.w + 6, d.h + 6);
      ctx.restore();
    }
  }

  private renderLightingLayer(shakeX: number, shakeY: number): void {
    const lCtx = this.lightCtx;
    const w = this.lightCanvas.width;
    const h = this.lightCanvas.height;

    lCtx.clearRect(0, 0, w, h);

    // Dynamic environmental lighting: storm density, power state, and lightning room illumination
    const stormShift =
      (this.stormIntensity - 0.72) * 0.045 +
      (this.fogDensityMultiplier - 1.0) * 0.025 +
      (this.currentEnvTint - 0.5) * 0.015;
    const powerShift = this.level.powerPanel?.solved ? -0.04 : 0;
    const rawDarkness =
      (this.globalPowerOutageTimer > 0 ? 0.96 : 0.915) + stormShift + powerShift;
    const lightningCut = this.lightningFlash * 0.56;
    const baseDarkness = Math.max(0.32, Math.min(0.965, rawDarkness - lightningCut));

    lCtx.fillStyle = `rgba(3, 5, 9, ${baseDarkness})`;
    lCtx.fillRect(0, 0, w, h);

    lCtx.save();
    lCtx.translate(-this.camera.x + shakeX, -this.camera.y + shakeY);
    lCtx.globalCompositeOperation = 'destination-out';

    // Window moonlight & lightning shafts punching darkness inside rooms
    for (const win of this.level.windows ?? []) {
      const wx = win.x + win.w / 2;
      const isTop = win.y < this.level.worldHeight / 2;
      const wy = isTop ? win.y + win.h : win.y;
      const reach = (win.broken ? 145 : 105) + this.lightningFlash * 220;
      const dir = isTop ? 1 : -1;
      const baseAlpha = (win.broken ? 0.34 : 0.2) + this.lightningFlash * 0.62;

      const wg = lCtx.createRadialGradient(wx, wy, 6, wx, wy + dir * reach * 0.45, reach);
      wg.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.96, baseAlpha)})`);
      wg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      lCtx.fillStyle = wg;
      lCtx.beginPath();
      lCtx.arc(wx, wy + dir * reach * 0.3, reach, 0, Math.PI * 2);
      lCtx.fill();
    }

    const haloRadius = this.player.isHiding ? 62 : 88;
    const halo = lCtx.createRadialGradient(
      this.player.x,
      this.player.y,
      12,
      this.player.x,
      this.player.y,
      haloRadius
    );
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
    lCtx.fillStyle = halo;
    lCtx.beginPath();
    lCtx.arc(this.player.x, this.player.y, haloRadius, 0, Math.PI * 2);
    lCtx.fill();

    // Raycasted realistic flashlight beam with obstacle shadows, brightness & low-battery flicker
    this.cachedBeamPolygon = null;
    const beamState = this.evaluateFlashlightBeam();
    this.cachedBeamStrength = beamState.strength;
    const profile = this.getFlashlightProfile();

    if (beamState.active) {
      if (
        beamState.sputtering &&
        this.elapsedTime - this.lastBatteryFlickerAudioAt > 2.6
      ) {
        this.lastBatteryFlickerAudioAt = this.elapsedTime;
        this.audio.playLightFlicker();
      }

      const sway =
        Math.sin(this.player.stridePhase * 0.5) * 0.016 +
        Math.sin(this.elapsedTime * 1.9) * 0.006;
      const aimAngle = this.player.angle + sway;
      this.cachedAimAngle = aimAngle;

      const coneLength = profile.range;
      const coneSpread = profile.spread;
      const poly = this.computeFlashlightPolygon(
        this.player.x,
        this.player.y,
        aimAngle,
        coneSpread,
        coneLength
      );
      this.cachedBeamPolygon = poly;

      lCtx.save();
      lCtx.beginPath();
      lCtx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) {
        lCtx.lineTo(poly[i].x, poly[i].y);
      }
      lCtx.closePath();
      lCtx.clip();

      // Wide outer penumbra spill
      const outerGrad = lCtx.createRadialGradient(
        this.player.x,
        this.player.y,
        12,
        this.player.x,
        this.player.y,
        coneLength
      );
      outerGrad.addColorStop(0, `rgba(255, 255, 255, ${0.94 * beamState.strength})`);
      outerGrad.addColorStop(0.55, `rgba(255, 255, 255, ${0.56 * beamState.strength})`);
      outerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      lCtx.fillStyle = outerGrad;
      lCtx.fillRect(
        this.player.x - coneLength,
        this.player.y - coneLength,
        coneLength * 2,
        coneLength * 2
      );

      // Narrow bright focused core hotspot
      const innerGrad = lCtx.createRadialGradient(
        this.player.x,
        this.player.y,
        10,
        this.player.x,
        this.player.y,
        coneLength + 20
      );
      innerGrad.addColorStop(0, `rgba(255, 255, 255, ${0.88 * beamState.strength})`);
      innerGrad.addColorStop(0.65, `rgba(255, 255, 255, ${0.54 * beamState.strength})`);
      innerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      lCtx.fillStyle = innerGrad;
      lCtx.beginPath();
      lCtx.moveTo(this.player.x, this.player.y);
      lCtx.arc(
        this.player.x,
        this.player.y,
        coneLength + 20,
        aimAngle - profile.innerSpread,
        aimAngle + profile.innerSpread
      );
      lCtx.closePath();
      lCtx.fill();

      lCtx.restore();
    }

    const activeLights: Array<{
      x: number;
      y: number;
      radius: number;
      color: 'blue' | 'red' | 'amber';
      intensity: number;
    }> = [];

    for (const light of this.level.ceilingLights) {
      const state = this.evaluateCeilingLight(light);
      if (!state.isLit) {
        if (
          state.sputter &&
          this.elapsedTime - this.lastFlickerAudioAt > 3.8 &&
          Math.hypot(light.x - this.player.x, light.y - this.player.y) < 320
        ) {
          this.lastFlickerAudioAt = this.elapsedTime;
          this.audio.playLightFlicker();
        }
        continue;
      }

      const lg = lCtx.createRadialGradient(
        light.x,
        light.y,
        8,
        light.x,
        light.y,
        light.radius
      );
      lg.addColorStop(0, `rgba(255, 255, 255, ${0.82 * state.intensity})`);
      lg.addColorStop(0.65, `rgba(255, 255, 255, ${0.28 * state.intensity})`);
      lg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      lCtx.fillStyle = lg;
      lCtx.beginPath();
      lCtx.arc(light.x, light.y, light.radius, 0, Math.PI * 2);
      lCtx.fill();

      activeLights.push({
        x: light.x,
        y: light.y,
        radius: light.radius,
        color: state.backupAmber ? 'amber' : light.color,
        intensity: state.intensity,
      });
    }

    lCtx.restore();

    this.ctx.drawImage(this.lightCanvas, 0, 0);

    this.ctx.save();
    this.ctx.translate(-this.camera.x + shakeX, -this.camera.y + shakeY);

    // Volumetric flashlight tint clipped to shadow polygon
    if (this.cachedBeamPolygon && this.cachedBeamPolygon.length > 2 && beamState.active) {
      const poly = this.cachedBeamPolygon;
      const rSpan = profile.range;
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) {
        this.ctx.lineTo(poly[i].x, poly[i].y);
      }
      this.ctx.closePath();
      this.ctx.clip();

      const beamTint = this.ctx.createRadialGradient(
        this.player.x,
        this.player.y,
        8,
        this.player.x,
        this.player.y,
        rSpan
      );
      beamTint.addColorStop(0, `rgba(${profile.tintRgb}, ${0.16 * this.cachedBeamStrength})`);
      beamTint.addColorStop(0.48, `rgba(${profile.tintRgb}, ${0.07 * this.cachedBeamStrength})`);
      beamTint.addColorStop(1, `rgba(${profile.tintRgb}, 0)`);
      this.ctx.fillStyle = beamTint;
      this.ctx.fillRect(
        this.player.x - rSpan - 10,
        this.player.y - rSpan - 10,
        (rSpan + 10) * 2,
        (rSpan + 10) * 2
      );
      this.ctx.restore();
    }

    // Ceiling fluorescent glow spill
    for (const al of activeLights) {
      const tint = this.ctx.createRadialGradient(
        al.x,
        al.y,
        4,
        al.x,
        al.y,
        al.radius
      );
      const rgba =
        al.color === 'red'
          ? `rgba(220, 38, 38, ${0.15 * al.intensity})`
          : al.color === 'amber'
            ? `rgba(217, 119, 6, ${0.12 * al.intensity})`
            : `rgba(56, 189, 248, ${0.13 * al.intensity})`;
      tint.addColorStop(0, rgba);
      tint.addColorStop(1, 'rgba(0, 0, 0, 0)');
      this.ctx.fillStyle = tint;
      this.ctx.beginPath();
      this.ctx.arc(al.x, al.y, al.radius, 0, Math.PI * 2);
      this.ctx.fill();
    }

    // Cool blue-white lightning & storm moonlight beams spilling inward from windows
    for (const win of this.level.windows ?? []) {
      const wx = win.x + win.w / 2;
      const isTop = win.y < this.level.worldHeight / 2;
      const wy = isTop ? win.y + win.h : win.y;
      const dir = isTop ? 1 : -1;
      const reach = (win.broken ? 130 : 85) + this.lightningFlash * 195;
      const beamAlpha =
        (win.broken ? 0.08 : 0.04) + this.lightningFlash * 0.24;
      const wBeam = this.ctx.createLinearGradient(wx, wy, wx, wy + dir * reach);
      wBeam.addColorStop(0, `rgba(186, 230, 253, ${beamAlpha})`);
      wBeam.addColorStop(1, 'rgba(147, 197, 253, 0)');
      this.ctx.fillStyle = wBeam;
      this.ctx.beginPath();
      this.ctx.moveTo(win.x, wy);
      this.ctx.lineTo(win.x + win.w, wy);
      this.ctx.lineTo(win.x + win.w + 42, wy + dir * reach);
      this.ctx.lineTo(win.x - 42, wy + dir * reach);
      this.ctx.closePath();
      this.ctx.fill();
    }
    this.ctx.restore();
  }

  private renderSoundWaves(ctx: CanvasRenderingContext2D): void {
    for (const sw of this.soundWaves) {
      const t = Math.min(1, sw.age / sw.maxAge);
      const alpha = (1 - t) * 0.48;
      ctx.save();
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${sw.rgb}, ${alpha})`;
      ctx.lineWidth = sw.maxRadius > 80 ? 2 : 1.3;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderWhisperRipples(ctx: CanvasRenderingContext2D): void {
    for (const r of this.ripples) {
      const t = r.age / r.maxAge;
      const radius = 14 + t * 92;
      const alpha = (1 - t) * (r.isFalse ? 0.58 : 0.72);

      ctx.save();
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = r.isFalse
        ? `rgba(248, 113, 113, ${alpha})`
        : `rgba(125, 211, 252, ${alpha})`;
      ctx.lineWidth = r.isFalse ? 1.5 : 2.2;
      if (r.isFalse) {
        ctx.setLineDash([6, 6]);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderDirectionalAwarenessEdge(ctx: CanvasRenderingContext2D): void {
    if (this.activePulseAge <= 0.02) return;

    const dx = this.activeWhisperTarget.x - this.player.x;
    const dy = this.activeWhisperTarget.y - this.player.y;
    const angle = Math.atan2(dy, dx);

    const px = this.player.x - this.camera.x;
    const py = this.player.y - this.camera.y;

    const distFromPlayer = 44 + (1 - this.activePulseAge) * 18;
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, distFromPlayer, angle - 0.42, angle + 0.42);
    ctx.strokeStyle = `rgba(125, 211, 252, ${this.activePulseAge * 0.75})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(px, py, distFromPlayer + 8, angle - 0.25, angle + 0.25);
    ctx.strokeStyle = `rgba(186, 230, 253, ${this.activePulseAge * 0.45})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}
