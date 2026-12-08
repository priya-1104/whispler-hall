import type { DifficultyMode, MonsterAlertState } from './types';

export type DirectorPhase = 'BUILD_UP' | 'STALK' | 'PEAK' | 'RELIEF';

export type DirectorEventKind =
  | 'power_surge'
  | 'door_slam'
  | 'hospital_flatline'
  | 'distant_footsteps'
  | 'hospital_machinery'
  | 'whisper_echo'
  | 'shadow_manifest'
  | 'lightning_crack'
  | 'apparition_flash';

export interface DirectorDifficultyProfile {
  baseTension: number;
  progressWeight: number;
  maxTension: number;
  reliefDuration: number;
  eventCooldownMin: number;
  eventCooldownMax: number;
  outageCooldownMin: number;
  outageCooldownMax: number;
  outageDuration: number;
  antiCampSeconds: number;
  minSafeHealthForJumpScare: number;
  maxSpeedBoost: number;
  reliefSlowFactor: number;
  adaptiveAssistHealth: number;
}

export const DIRECTOR_PROFILES: Record<DifficultyMode, DirectorDifficultyProfile> = {
  EASY: {
    baseTension: 0.15,
    progressWeight: 0.2,
    maxTension: 0.72,
    reliefDuration: 12.0,
    eventCooldownMin: 12.0,
    eventCooldownMax: 18.0,
    outageCooldownMin: 21,
    outageCooldownMax: 30,
    outageDuration: 1.6,
    antiCampSeconds: 16.0,
    minSafeHealthForJumpScare: 45,
    maxSpeedBoost: 0.03,
    reliefSlowFactor: 0.84,
    adaptiveAssistHealth: 48,
  },
  NORMAL: {
    baseTension: 0.23,
    progressWeight: 0.3,
    maxTension: 0.9,
    reliefDuration: 8.0,
    eventCooldownMin: 8.5,
    eventCooldownMax: 14.0,
    outageCooldownMin: 15,
    outageCooldownMax: 22.5,
    outageDuration: 2.5,
    antiCampSeconds: 11.0,
    minSafeHealthForJumpScare: 30,
    maxSpeedBoost: 0.1,
    reliefSlowFactor: 0.9,
    adaptiveAssistHealth: 28,
  },
  HARD: {
    baseTension: 0.3,
    progressWeight: 0.34,
    maxTension: 0.96,
    reliefDuration: 6.0,
    eventCooldownMin: 6.8,
    eventCooldownMax: 11.5,
    outageCooldownMin: 12.5,
    outageCooldownMax: 19,
    outageDuration: 2.9,
    antiCampSeconds: 8.8,
    minSafeHealthForJumpScare: 24,
    maxSpeedBoost: 0.14,
    reliefSlowFactor: 0.93,
    adaptiveAssistHealth: 15,
  },
  NIGHTMARE: {
    baseTension: 0.36,
    progressWeight: 0.36,
    maxTension: 1.0,
    reliefDuration: 4.5,
    eventCooldownMin: 5.5,
    eventCooldownMax: 9.8,
    outageCooldownMin: 10.5,
    outageCooldownMax: 16.5,
    outageDuration: 3.3,
    antiCampSeconds: 7.0,
    minSafeHealthForJumpScare: 20,
    maxSpeedBoost: 0.17,
    reliefSlowFactor: 0.95,
    adaptiveAssistHealth: 0,
  },
};

export interface DirectorTelemetryInput {
  dt: number;
  levelId: number;
  elapsedTime: number;
  difficulty: DifficultyMode;
  playerX: number;
  playerY: number;
  playerSpeed: number;
  isSprinting: boolean;
  isExhausted: boolean;
  isHiding: boolean;
  health: number;
  maxHealth: number;
  battery: number;
  flashlightOn: boolean;
  progressRatio: number;
  nearestEnemyDist: number;
  monsterState: MonsterAlertState | null;
  hasPowerOutage: boolean;
  hasSwingingDoors: boolean;
  hasDormantShadows: boolean;
  timePressureRatio: number;
}

export interface DirectorFrameOutput {
  phase: DirectorPhase;
  tension: number;
  progressRatio: number;
  monsterSpeedFactor: number;
  blockerSpeedFactor: number;
  monsterSenseFactor: number;
  fogIntensityBias: number;
  stormIntensityBias: number;
  shadowSpawnFactor: number;
  nudgeMonsterNearPlayer: boolean;
  antiCampWarning: boolean;
  eventToTrigger: DirectorEventKind | null;
  outageDuration: number;
}

export class HorrorDirector {
  private phase: DirectorPhase = 'BUILD_UP';
  private tension = 0.22;
  private reliefTimer = 0;
  private eventCooldown = 7.5;
  private outageCooldown = 14.0;
  private jumpScareCooldown = 16.0;
  private nudgeCooldown = 12.0;

  private anchorX = 0;
  private anchorY = 0;
  private campSeconds = 0;
  private hidingSeconds = 0;
  private recentDamageTimer = 0;
  private recentDamageCount = 0;
  private prevMonsterState: MonsterAlertState | null = null;
  private lastProgressMilestone = 0;

  private recentEvents: DirectorEventKind[] = [];
  private perEventCooldown = new Map<DirectorEventKind, number>();
  private isNewGamePlus = false;

  public reset(
    levelId: number,
    difficulty: DifficultyMode,
    startX: number,
    startY: number,
    isNewGamePlus = false
  ): void {
    const profile = DIRECTOR_PROFILES[difficulty];
    this.isNewGamePlus = isNewGamePlus;
    this.phase = 'BUILD_UP';
    this.tension = Math.min(1, profile.baseTension + (isNewGamePlus ? 0.06 : 0));
    this.reliefTimer = 0;
    this.eventCooldown =
      (levelId === 1 ? 8.5 : profile.eventCooldownMin * 0.9) *
      (isNewGamePlus ? 0.88 : 1);
    this.outageCooldown =
      (levelId === 3 ? profile.outageCooldownMin * 0.85 : profile.outageCooldownMax) *
      (isNewGamePlus ? 0.86 : 1);
    this.jumpScareCooldown = levelId === 3 ? 16 : 22;
    this.nudgeCooldown = isNewGamePlus ? 10 : 12;

    this.anchorX = startX;
    this.anchorY = startY;
    this.campSeconds = 0;
    this.hidingSeconds = 0;
    this.recentDamageTimer = 0;
    this.recentDamageCount = 0;
    this.prevMonsterState = null;
    this.lastProgressMilestone = 0;
    this.recentEvents = [];
    this.perEventCooldown.clear();
  }

  public notifyPlayerDamaged(difficulty: DifficultyMode): void {
    const profile = DIRECTOR_PROFILES[difficulty];
    this.recentDamageTimer = 10.0;
    this.recentDamageCount += 1;
    // Grant a fair recovery window after injury so unavoidable combo deaths don't occur
    this.phase = 'RELIEF';
    this.reliefTimer = Math.max(this.reliefTimer, profile.reliefDuration);
    this.jumpScareCooldown = Math.max(this.jumpScareCooldown, profile.reliefDuration + 10);
    this.outageCooldown = Math.max(this.outageCooldown, profile.reliefDuration + 4);
    this.nudgeCooldown = Math.max(this.nudgeCooldown, profile.reliefDuration + 5);
  }

  public notifyProgressMilestone(newProgress: number, difficulty: DifficultyMode): void {
    if (newProgress > this.lastProgressMilestone + 0.2) {
      this.lastProgressMilestone = newProgress;
      const profile = DIRECTOR_PROFILES[difficulty];
      // Completing major objectives spikes dramatic tension unless already in relief
      if (this.phase !== 'RELIEF') {
        this.tension = Math.min(profile.maxTension, this.tension + 0.16);
      }
      this.campSeconds = Math.max(0, this.campSeconds - 4);
    }
  }

  public notifyLightsStabilized(durationSeconds: number): void {
    this.outageCooldown = Math.max(this.outageCooldown, durationSeconds);
  }

  public update(input: DirectorTelemetryInput): DirectorFrameOutput {
    const profile = DIRECTOR_PROFILES[input.difficulty];
    const dt = input.dt;

    if (this.recentDamageTimer > 0) {
      this.recentDamageTimer = Math.max(0, this.recentDamageTimer - dt);
    }
    if (this.jumpScareCooldown > 0) {
      this.jumpScareCooldown = Math.max(0, this.jumpScareCooldown - dt);
    }
    if (this.nudgeCooldown > 0) {
      this.nudgeCooldown = Math.max(0, this.nudgeCooldown - dt);
    }
    for (const [kind, cd] of this.perEventCooldown.entries()) {
      if (cd <= dt) {
        this.perEventCooldown.delete(kind);
      } else {
        this.perEventCooldown.set(kind, cd - dt);
      }
    }

    // 1. Track player movement & camping behavior
    const distFromAnchor = Math.hypot(input.playerX - this.anchorX, input.playerY - this.anchorY);
    if (distFromAnchor > 110 && input.playerSpeed > 35) {
      this.anchorX = input.playerX;
      this.anchorY = input.playerY;
      this.campSeconds = Math.max(0, this.campSeconds - dt * 1.6);
    } else if (input.nearestEnemyDist > 340) {
      this.campSeconds += dt;
    }

    if (input.isHiding) {
      this.hidingSeconds += dt;
    } else {
      this.hidingSeconds = Math.max(0, this.hidingSeconds - dt * 2.0);
    }

    // Detect escaping an active chase -> reward player with brief RELIEF pacing
    if (
      this.prevMonsterState === 'CHASE' &&
      input.monsterState !== null &&
      input.monsterState !== 'CHASE'
    ) {
      this.phase = 'RELIEF';
      this.reliefTimer = Math.max(this.reliefTimer, profile.reliefDuration * 0.72);
    }
    this.prevMonsterState = input.monsterState;

    // 2. Compute target tension from real player survival & progression signals
    const healthRatio = Math.max(0, Math.min(1, input.health / Math.max(1, input.maxHealth)));
    const batteryStress =
      !input.flashlightOn || input.battery <= 15
        ? 0.14
        : input.battery <= 35
          ? 0.06
          : 0;
    const enemyProximityStress =
      input.nearestEnemyDist < 520
        ? Math.max(0, 1 - input.nearestEnemyDist / 520) * 0.34
        : 0;
    const chaseStress =
      input.monsterState === 'CHASE'
        ? 0.36
        : input.monsterState === 'SEARCH_HIDING'
          ? 0.2
          : input.monsterState === 'INVESTIGATE'
            ? 0.1
            : 0;
    const sprintStress = input.isSprinting ? 0.08 : input.isExhausted ? 0.1 : 0;
    const campStress =
      this.campSeconds > profile.antiCampSeconds * 0.65
        ? Math.min(0.24, (this.campSeconds - profile.antiCampSeconds * 0.65) * 0.025)
        : 0;

    let targetTension =
      profile.baseTension +
      input.progressRatio * profile.progressWeight +
      input.timePressureRatio * 0.18 +
      batteryStress +
      enemyProximityStress +
      chaseStress +
      sprintStress +
      campStress;

    // Adaptive mercy when struggling (keeps game fair and completable)
    if (
      profile.adaptiveAssistHealth > 0 &&
      input.health <= profile.adaptiveAssistHealth &&
      input.monsterState !== 'CHASE'
    ) {
      targetTension -= 0.14;
    }

    if (this.phase === 'RELIEF') {
      this.reliefTimer = Math.max(0, this.reliefTimer - dt);
      targetTension = Math.min(targetTension, profile.baseTension + 0.12);
      if (this.reliefTimer <= 0) {
        this.phase = 'BUILD_UP';
      }
    }

    targetTension = Math.max(0.08, Math.min(profile.maxTension, targetTension));
    const lerpRate = targetTension > this.tension ? dt * 0.85 : dt * 0.45;
    this.tension += (targetTension - this.tension) * Math.min(1, lerpRate);

    // 3. Update Director Pacing Phase (outside explicit RELIEF cooldown)
    if (this.phase !== 'RELIEF') {
      if (
        this.tension >= 0.72 ||
        input.monsterState === 'CHASE' ||
        input.nearestEnemyDist < 175
      ) {
        this.phase = 'PEAK';
      } else if (
        this.tension >= 0.42 ||
        this.campSeconds >= profile.antiCampSeconds * 0.85 ||
        input.progressRatio >= 0.33
      ) {
        this.phase = 'STALK';
      } else {
        this.phase = 'BUILD_UP';
      }
    }

    // 4. Fair Encounter Pressure & Anti-Camping Nudge
    const campTriggered =
      this.phase !== 'RELIEF' &&
      !input.isHiding &&
      input.nearestEnemyDist > 460 &&
      this.campSeconds >= profile.antiCampSeconds &&
      this.nudgeCooldown <= 0;

    let nudgeMonsterNearPlayer = false;
    if (campTriggered || (this.phase === 'STALK' && input.levelId === 3 && this.nudgeCooldown <= 0 && input.nearestEnemyDist > 760 && input.monsterState === 'PATROL')) {
      nudgeMonsterNearPlayer = true;
      this.nudgeCooldown = input.difficulty === 'NIGHTMARE' ? 14 : 20;
      if (campTriggered) {
        this.campSeconds = profile.antiCampSeconds * 0.45;
      }
    }

    // 5. Dynamic Speed & Sense Modulators (kept tightly bounded for fairness)
    let monsterSpeedFactor = 1.0;
    let blockerSpeedFactor = 1.0;
    let monsterSenseFactor = 1.0;

    if (this.phase === 'RELIEF') {
      monsterSpeedFactor = profile.reliefSlowFactor;
      blockerSpeedFactor = Math.max(0.86, profile.reliefSlowFactor);
      monsterSenseFactor = 0.88;
    } else {
      const surgeNorm = Math.max(0, (this.tension - 0.3) / 0.7);
      const progressBoost = input.progressRatio * profile.maxSpeedBoost * 0.55;
      const tensionBoost = surgeNorm * profile.maxSpeedBoost * 0.45;
      monsterSpeedFactor = 0.96 + progressBoost + tensionBoost;
      blockerSpeedFactor = 0.95 + progressBoost * 0.85 + tensionBoost * 0.7;
      monsterSenseFactor = 0.95 + input.progressRatio * 0.08 + surgeNorm * 0.08;
    }

    if (
      profile.adaptiveAssistHealth > 0 &&
      input.health <= profile.adaptiveAssistHealth &&
      this.recentDamageCount >= 2
    ) {
      monsterSpeedFactor = Math.min(monsterSpeedFactor, 0.92);
      blockerSpeedFactor = Math.min(blockerSpeedFactor, 0.9);
    }

    // 6. Schedule Non-Repeating Environmental & Horror Scare Events
    this.eventCooldown -= dt * (0.8 + this.tension * 0.55);
    this.outageCooldown -= dt * (0.85 + this.tension * 0.35);

    let eventToTrigger: DirectorEventKind | null = null;
    if (this.eventCooldown <= 0 && input.elapsedTime > 4.5) {
      eventToTrigger = this.selectNextScareEvent(input, profile, healthRatio);
      const span = profile.eventCooldownMax - profile.eventCooldownMin;
      const tensionOffset = (1 - this.tension) * span * 0.65;
      this.eventCooldown =
        profile.eventCooldownMin + tensionOffset + Math.random() * span * 0.35;
    }

    // Atmosphere & Shadow modulators
    const fogIntensityBias =
      this.phase === 'RELIEF'
        ? 0.84
        : 0.9 + this.tension * 0.36 + (input.progressRatio > 0.65 ? 0.08 : 0);
    const stormIntensityBias = 0.88 + this.tension * 0.3;
    const shadowSpawnFactor =
      this.phase === 'RELIEF' ? 0.55 : 0.8 + this.tension * 0.75 + input.progressRatio * 0.25;

    return {
      phase: this.phase,
      tension: Number(this.tension.toFixed(2)),
      progressRatio: Number(input.progressRatio.toFixed(2)),
      monsterSpeedFactor,
      blockerSpeedFactor,
      monsterSenseFactor,
      fogIntensityBias,
      stormIntensityBias,
      shadowSpawnFactor,
      nudgeMonsterNearPlayer,
      antiCampWarning: campTriggered,
      eventToTrigger,
      outageDuration: profile.outageDuration,
    };
  }

  private selectNextScareEvent(
    input: DirectorTelemetryInput,
    profile: DirectorDifficultyProfile,
    healthRatio: number
  ): DirectorEventKind | null {
    const candidates: Array<{ kind: DirectorEventKind; weight: number }> = [];

    // Safe atmospheric audio events (available across Levels 1-3)
    if (!this.isOnCooldown('distant_footsteps')) {
      candidates.push({ kind: 'distant_footsteps', weight: 2.4 });
    }
    if (!this.isOnCooldown('whisper_echo')) {
      candidates.push({ kind: 'whisper_echo', weight: 2.1 });
    }
    if (!this.isOnCooldown('lightning_crack') && input.elapsedTime > 8) {
      candidates.push({ kind: 'lightning_crack', weight: 1.8 });
    }
    if (input.hasDormantShadows && !this.isOnCooldown('shadow_manifest')) {
      candidates.push({ kind: 'shadow_manifest', weight: 1.9 + this.tension });
    }

    // Swinging door creaks/slams (Levels 2 & 3)
    if (input.hasSwingingDoors && !this.isOnCooldown('door_slam') && this.phase !== 'RELIEF') {
      candidates.push({ kind: 'door_slam', weight: 2.2 });
    }

    // Hospital-specific horror cues (Level 3)
    if (input.levelId === 3) {
      if (!this.isOnCooldown('hospital_flatline')) {
        candidates.push({ kind: 'hospital_flatline', weight: 2.0 });
      }
      if (!this.isOnCooldown('hospital_machinery')) {
        candidates.push({ kind: 'hospital_machinery', weight: 2.1 });
      }
    }

    // Power surge blackout (Levels 2 & 3 when not already out and not in RELIEF)
    if (
      input.levelId >= 2 &&
      !input.hasPowerOutage &&
      this.outageCooldown <= 0 &&
      this.phase !== 'RELIEF' &&
      this.tension >= 0.36 &&
      !this.isOnCooldown('power_surge')
    ) {
      candidates.push({ kind: 'power_surge', weight: 2.3 + this.tension });
    }

    // Non-lethal Jump Scare / Apparition Flash (strict fairness guards!)
    const safeForJumpScare =
      input.levelId >= 2 &&
      !input.isHiding &&
      this.phase !== 'RELIEF' &&
      this.recentDamageTimer <= 0 &&
      this.jumpScareCooldown <= 0 &&
      healthRatio * 100 >= profile.minSafeHealthForJumpScare &&
      this.tension >= 0.56 &&
      input.nearestEnemyDist > 135 &&
      !this.isOnCooldown('apparition_flash');

    if (safeForJumpScare) {
      candidates.push({ kind: 'apparition_flash', weight: 1.65 });
    }

    if (candidates.length === 0) return null;

    // Filter out recently triggered events so the same scare sequence never repeats
    let fresh = candidates.filter((c) => !this.recentEvents.includes(c.kind));
    if (fresh.length === 0) {
      const last = this.recentEvents[this.recentEvents.length - 1];
      fresh = candidates.filter((c) => c.kind !== last);
    }
    if (fresh.length === 0) {
      fresh = candidates;
    }

    const totalWeight = fresh.reduce((sum, c) => sum + c.weight, 0);
    let roll = Math.random() * totalWeight;
    let chosen = fresh[0].kind;
    for (const c of fresh) {
      roll -= c.weight;
      if (roll <= 0) {
        chosen = c.kind;
        break;
      }
    }

    this.recordEventTriggered(chosen, profile);
    return chosen;
  }

  private isOnCooldown(kind: DirectorEventKind): boolean {
    return (this.perEventCooldown.get(kind) ?? 0) > 0;
  }

  private recordEventTriggered(
    kind: DirectorEventKind,
    profile: DirectorDifficultyProfile
  ): void {
    this.recentEvents.push(kind);
    if (this.recentEvents.length > 4) {
      this.recentEvents.shift();
    }

    if (kind === 'power_surge') {
      const span = profile.outageCooldownMax - profile.outageCooldownMin;
      this.outageCooldown = profile.outageCooldownMin + Math.random() * span;
      this.perEventCooldown.set(kind, 20);
    } else if (kind === 'apparition_flash') {
      this.jumpScareCooldown = 26;
      this.perEventCooldown.set(kind, 30);
    } else if (kind === 'door_slam') {
      this.perEventCooldown.set(kind, 18);
    } else {
      this.perEventCooldown.set(kind, 16);
    }
  }
}
