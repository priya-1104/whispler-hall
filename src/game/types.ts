export type GameScreenState =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'PUZZLE'
  | 'VICTORY'
  | 'GAME_OVER'
  | 'ENDING_CINEMATIC'
  | 'ENDING_SUMMARY';

export type EndingId =
  | 'NORMAL_ESCAPE'
  | 'SECRET_ESCAPE'
  | 'BAD_ENDING'
  | 'TRUE_ENDING';

export type AchievementId =
  | 'FIRST_ESCAPE'
  | 'TRUE_SURVIVOR'
  | 'SECRET_TUNNEL'
  | 'COLLECTOR'
  | 'HARDENED'
  | 'NIGHTMARE_CLEAR'
  | 'NG_PLUS_CLEAR'
  | 'GHOST_RUNNER';

export type WhisperDirection = 'LEFT' | 'RIGHT' | 'FORWARD' | 'BACKWARD';

export interface AudioSettings {
  muted: boolean;
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  whispersEnabled: boolean;
  ambienceEnabled: boolean;
  musicEnabled: boolean;
  suddenEventsEnabled: boolean;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Obstacle extends Rect {
  kind:
    | 'wall'
    | 'pillar'
    | 'gurney'
    | 'locker'
    | 'crate'
    | 'elevator'
    | 'surgicalTable'
    | 'bed';
  label?: string;
}

export type HospitalWingId =
  | 'NORTH_WARDS'
  | 'OPERATING_THEATRE'
  | 'SOUTH_ICU'
  | 'CENTRAL_EXIT';

export type WingPowerStatus = 'OFFLINE' | 'BACKUP' | 'ACTIVE' | 'TRIPPED';

export interface ElectricalGridState {
  mainBusOn: boolean;
  circuitBalanced: boolean;
  backupActive: boolean;
  backupCharge: number; // 0..100
  activeFailureLabel: string | null;
  wings: Record<HospitalWingId, WingPowerStatus>;
  wingSwitches: Record<HospitalWingId, boolean>;
  wingTripped: Record<HospitalWingId, boolean>;
}

export interface CeilingLight {
  id: string;
  x: number;
  y: number;
  radius: number;
  color: 'blue' | 'red' | 'amber';
  flickerSpeed: number;
  dutyCycle: number; // 0..1 proportion of time lit
  phase: number;
  wingId?: HospitalWingId;
}

export interface CorridorDoor extends Rect {
  id: string;
  label: string;
  isTrueExit: boolean;
  isLocked?: boolean;
  emitsFalseWhisper?: boolean;
  facing: 'up' | 'down' | 'left' | 'right';
  inspected?: boolean;
  isSwinging?: boolean;
  swingOpen?: boolean;
  swingCooldown?: number;
}

export interface WhisperWaypoint {
  id: string;
  x: number;
  y: number;
  order: number;
  isFalse?: boolean;
  hintText?: string;
}

export interface MovingBlocker {
  id: string;
  x: number;
  y: number;
  radius: number;
  waypoints: Vec2[];
  currentWaypoint: number;
  speed: number;
  patrolForward: boolean;
  kind: 'stalker' | 'gate' | 'phantom';
  damage: number;
  pauseTimer: number;
  hearingRange?: number;
  hearingSensitivity?: number;
}

export interface ShadowApparition {
  id: string;
  x: number;
  y: number;
  driftVx: number;
  driftVy: number;
  alpha: number;
  active: boolean;
  cooldown: number;
}

export interface AccessCardItem {
  id: string;
  label: string;
  x: number;
  y: number;
  color: 'blue' | 'amber' | 'cyan';
  collected: boolean;
  lockedByPuzzleId?: string;
}

export interface KeyItem {
  id: string;
  label: string;
  x: number;
  y: number;
  collected: boolean;
}

export type PuzzleType =
  | 'circuit'
  | 'keypad'
  | 'symbols'
  | 'combination'
  | 'terminal'
  | 'keycard';

export interface PuzzleStation extends Rect {
  id: string;
  type: PuzzleType;
  label: string;
  subtitle: string;
  code: string;
  hints: string[];
  rewardText: string;
  grantsCardId?: string;
  requiresKeyId?: string;
  solved: boolean;
  isExitGate?: boolean;
}

export interface PuzzleModalContext {
  collectedCards: AccessCardItem[];
  hasMasterKey: boolean;
  powerRestored: boolean;
  electricalGrid?: ElectricalGridState;
}

export interface HidingSpot extends Rect {
  id: string;
  label: string;
  kind: 'cabinet' | 'wardBed';
}

export interface PowerPanel extends Rect {
  id: string;
  label: string;
  solved: boolean;
}

export interface BackupRelay extends Rect {
  id: string;
  label: string;
}

export type FlashlightBrightness = 'LOW' | 'MEDIUM' | 'HIGH';

export interface BatteryPickup {
  id: string;
  label: string;
  x: number;
  y: number;
  chargeAmount: number;
  collected: boolean;
}

export type RecoveryItemKind = 'bandage' | 'painkiller' | 'adrenaline';

export interface RecoveryItem {
  id: string;
  label: string;
  kind: RecoveryItemKind;
  x: number;
  y: number;
  healAmount: number;
  staminaAmount: number;
  durationSeconds: number;
  collected: boolean;
}

export interface DecoyItem {
  id: string;
  label: string;
  x: number;
  y: number;
  count: number;
  collected: boolean;
}

export interface EvidenceItem {
  id: string;
  title: string;
  summary: string;
  roomLabel: string;
  x: number;
  y: number;
  collected: boolean;
}

export interface SecretHatch extends Rect {
  id: string;
  label: string;
  requiredEvidenceId: string;
}

export interface BloodStain {
  id?: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
  angle: number;
  clueText?: string;
  hiddenUntilLit?: boolean;
  discovered?: boolean;
}

export interface RoomLabel {
  x: number;
  y: number;
  title: string;
}

export type MonsterAlertState = 'PATROL' | 'INVESTIGATE' | 'CHASE' | 'SEARCH_HIDING';

export type DifficultyMode = 'EASY' | 'NORMAL' | 'HARD' | 'NIGHTMARE';

export interface HospitalMonsterConfig {
  start: Vec2;
  patrolWaypoints: Vec2[];
  baseSpeed: number;
  chaseSpeed: number;
}

export interface LevelConfig {
  id: number;
  name: string;
  subtitle: string;
  description: string;
  worldWidth: number;
  worldHeight: number;
  singleScreen: boolean;
  timeLimitSeconds: number | null; // null = no time pressure
  playerStart: Vec2;
  playerStartAngle: number;
  obstacles: Obstacle[];
  doors: CorridorDoor[];
  ceilingLights: CeilingLight[];
  whisperWaypoints: WhisperWaypoint[];
  movingBlockers: MovingBlocker[];
  shadows: ShadowApparition[];
  puddles: Array<{ x: number; y: number; rx: number; ry: number }>;
  windows?: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    broken?: boolean;
  }>;
  tutorialPrompts?: Array<{
    id: string;
    x: number;
    y: number;
    radius: number;
    text: string;
  }>;
  // Level 3 Hospital extensions, puzzle stations & pickups
  accessCards?: AccessCardItem[];
  keyItems?: KeyItem[];
  puzzleStations?: PuzzleStation[];
  batteryPickups?: BatteryPickup[];
  recoveryItems?: RecoveryItem[];
  decoyPickups?: DecoyItem[];
  evidenceItems?: EvidenceItem[];
  secretHatch?: SecretHatch;
  hidingSpots?: HidingSpot[];
  powerPanel?: PowerPanel;
  backupRelay?: BackupRelay;
  bloodStains?: BloodStain[];
  roomLabels?: RoomLabel[];
  hospitalMonster?: HospitalMonsterConfig;
}

export interface WhisperTelemetry {
  direction: WhisperDirection;
  strength: number; // 0..1
  isMisleadingNearby: boolean;
  activePulseAge: number; // 0..1 animation decay
  hintPrompt: string | null;
}

export interface HudSnapshot {
  levelId: number;
  levelName: string;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  isSprinting: boolean;
  isCrouching: boolean;
  isExhausted: boolean;
  adrenalineRemaining: number;
  regenRemaining: number;
  decoyCount: number;
  noiseLevel: number;
  timeRemaining: number | null; // null if untimed
  elapsedTime: number;
  whisper: WhisperTelemetry;
  interactPrompt: string | null;
  statusBanner: string | null;
  trueWhispersFollowed: number;
  damageFlash: number;
  // Level 3 & Flashlight telemetry
  cardsCollected: number;
  totalCards: number;
  hasMasterKey: boolean;
  powerRestored: boolean;
  electricalGrid?: ElectricalGridState | null;
  isHiding: boolean;
  flashlightOn: boolean;
  flashlightBattery: number;
  flashlightLowBattery: boolean;
  flashlightBrightness: FlashlightBrightness;
  monsterState: MonsterAlertState | null;
  difficulty: DifficultyMode;
  isNewGamePlus: boolean;
  jumpScareAlpha: number;
  evidenceCollected: number;
  totalEvidence: number;
  cluesDiscovered: number;
  totalClues: number;
}

export type EscapeRouteKind = 'MAIN_EXIT' | 'SECRET_HATCH' | 'DEFEAT';

export interface LevelResult {
  levelId: number;
  levelName: string;
  elapsedTime: number;
  healthRemaining: number;
  difficulty?: DifficultyMode;
  isNewGamePlus?: boolean;
  reason?: string;
  cardsCollected?: number;
  totalCards?: number;
  endingId?: EndingId;
  isNewEnding?: boolean;
  newlyUnlockedAchievements?: AchievementId[];
  evidenceCollectedIds?: string[];
  evidenceTitles?: string[];
  evidenceTotal?: number;
  cluesDiscovered?: number;
  totalClues?: number;
  objectivesCompleted?: number;
  objectivesTotal?: number;
  completedObjectiveLabels?: string[];
  escapeRoute?: EscapeRouteKind;
}

export interface SavedProgression {
  version: number;
  newGamePlusUnlocked: boolean;
  unlockedAchievements: AchievementId[];
  unlockedEndings: EndingId[];
  endingUnlockTimes: Partial<Record<EndingId, string>>;
  unlockedLevels: number[];
  completedLevels: number[];
  bestTimes: Record<number, number>;
  discoveredEvidenceIds: string[];
  discoveredClueIds: string[];
  totalRuns: number;
}

export interface PlayerPreferences {
  difficulty: DifficultyMode;
  newGamePlus: boolean;
  selectedLevel: number;
  showTouchControls: boolean;
}
