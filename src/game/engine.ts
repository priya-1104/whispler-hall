import { HorrorAudioEngine } from './audio';
import { createLevel } from './levels';
import type {
  CorridorDoor,
  HudSnapshot,
  LevelConfig,
  LevelResult,
  MovingBlocker,
  Obstacle,
  Rect,
  Vec2,
  WhisperDirection,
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

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onVictory: (result: LevelResult) => void;
  onGameOver: (result: LevelResult) => void;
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
    invulnTimer: 0,
    damageFlash: 0,
  };

  // Input state
  private keys = new Set<string>();
  private touchVector: Vec2 = { x: 0, y: 0 };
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
  private nextPowerOutageIn = 14;
  private hudSyncTimer = 0;

  // Atmosphere particles
  private fogPuffs: FogPuff[] = [];
  private dustMotes: DustMote[] = [];
  private ripples: VisualRipple[] = [];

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
    this.player.invulnTimer = 0;
    this.player.damageFlash = 0;

    this.elapsedTime = 0;
    this.timeRemaining = this.level.timeLimitSeconds;
    this.currentWaypointIndex = 0;
    this.trueWhispersFollowed = 0;
    this.whisperTimer = 0.5;
    this.falseWhisperTimer = 1.6;
    this.activePulseAge = 0;
    this.shakeIntensity = 0;
    this.globalPowerOutageTimer = 0;
    this.nextPowerOutageIn = 12 + Math.random() * 8;
    this.statusBanner =
      levelId === 1
        ? 'Follow the pale-blue whispers to the Exit Door.'
        : 'Follow true blue whispers. Avoid crimson mimics & stalkers.';
    this.statusBannerTimer = 4.2;
    this.lastHintPrompt =
      this.level.whisperWaypoints[0]?.hintText ?? null;

    this.initParticles();
    this.updateCamera(1);
    this.emitHudSnapshot();
  }

  public start(levelId?: number): void {
    if (typeof levelId === 'number') {
      this.resetLevel(levelId);
    }
    this.paused = false;
    this.running = true;
    this.audio.startAmbience();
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
    if (!paused && this.running) {
      this.lastTimestamp = performance.now();
    }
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
        // Return flashlight control to movement direction if mouse has been idle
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
  }

  public setTouchVector(vec: Vec2): void {
    this.touchVector = vec;
    if (Math.hypot(vec.x, vec.y) > 0.15) {
      this.useMouseAim = false;
    }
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
    const door = this.getNearbyDoor();
    if (!door) return;

    this.audio.init();
    this.audio.playDoorCreak(door.isTrueExit);

    if (door.isTrueExit) {
      this.running = false;
      this.audio.playVictoryChime();
      this.audio.stopAmbience();
      this.callbacks.onVictory({
        levelId: this.level.id,
        levelName: this.level.name,
        elapsedTime: this.elapsedTime,
        healthRemaining: Math.round(this.player.health),
      });
      return;
    }

    // Decoy / locked door interaction
    door.inspected = true;
    if (door.emitsFalseWhisper) {
      this.applyDamage(15, 'A mimic whisper lashed back from the cursed door!');
      this.statusBanner = `${door.label} is a cursed decoy! Trust steady blue whispers.`;
      this.statusBannerTimer = 3.5;
    } else {
      this.audio.playSuspenseStinger(false);
      this.statusBanner = `${door.label} is bolted shut. Follow the faint blue whispers.`;
      this.statusBannerTimer = 3.0;
    }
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

  private initParticles(): void {
    this.fogPuffs = [];
    this.dustMotes = [];
    this.ripples = [];

    const fogCount = this.level.singleScreen ? 24 : 44;
    for (let i = 0; i < fogCount; i++) {
      this.fogPuffs.push({
        x: Math.random() * this.level.worldWidth,
        y: Math.random() * this.level.worldHeight,
        vx: (Math.random() - 0.5) * 16,
        vy: (Math.random() - 0.5) * 8,
        radius: 95 + Math.random() * 140,
        alpha: 0.04 + Math.random() * 0.06,
      });
    }

    const dustCount = this.level.singleScreen ? 40 : 85;
    for (let i = 0; i < dustCount; i++) {
      this.dustMotes.push({
        x: Math.random() * this.level.worldWidth,
        y: Math.random() * this.level.worldHeight,
        vx: (Math.random() - 0.5) * 10,
        vy: (Math.random() - 0.5) * 10,
        size: 1 + Math.random() * 1.8,
        alpha: 0.12 + Math.random() * 0.25,
      });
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
        this.callbacks.onGameOver({
          levelId: this.level.id,
          levelName: this.level.name,
          elapsedTime: this.elapsedTime,
          healthRemaining: 0,
          reason: 'Time expired. Darkness swallowed the corridor.',
        });
        return;
      }
    }

    // Cooldowns & status timers
    if (this.player.invulnTimer > 0) {
      this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    }
    if (this.player.damageFlash > 0) {
      this.player.damageFlash = Math.max(0, this.player.damageFlash - dt * 2.2);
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

    // Power outage surges in Level 2
    if (!this.level.singleScreen) {
      if (this.globalPowerOutageTimer > 0) {
        this.globalPowerOutageTimer -= dt;
      } else {
        this.nextPowerOutageIn -= dt;
        if (this.nextPowerOutageIn <= 0) {
          this.globalPowerOutageTimer = 2.1 + Math.random() * 1.4;
          this.nextPowerOutageIn = 14 + Math.random() * 10;
          this.audio.playLightFlicker();
        }
      }
    }

    this.updatePlayer(dt);
    this.updateMovingBlockers(dt);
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

  private updatePlayer(dt: number): void {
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

    const speed = 178;
    const targetVx = moveX * speed;
    const targetVy = moveY * speed;

    // Smooth acceleration/damping
    const accel = Math.min(1, dt * 14);
    this.player.vx += (targetVx - this.player.vx) * accel;
    this.player.vy += (targetVy - this.player.vy) * accel;

    const prevX = this.player.x;
    const prevY = this.player.y;

    // Axis-separated collision for smooth wall sliding
    this.player.x += this.player.vx * dt;
    this.resolveObstacleCollisions('x');

    this.player.y += this.player.vy * dt;
    this.resolveObstacleCollisions('y');

    // Clamp to world bounds
    this.player.x = Math.max(
      this.player.radius,
      Math.min(this.level.worldWidth - this.player.radius, this.player.x)
    );
    this.player.y = Math.max(
      this.player.radius,
      Math.min(this.level.worldHeight - this.player.radius, this.player.y)
    );

    const movedDist = Math.hypot(this.player.x - prevX, this.player.y - prevY);
    if (movedDist > 0.25) {
      this.player.stridePhase += movedDist * 0.14;
      this.player.stepDistance += movedDist;
      if (this.player.stepDistance >= 46) {
        this.player.stepDistance = 0;
        const inPuddle = this.isPlayerInPuddle();
        this.audio.playFootstep(inPuddle);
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

    // Smoothly turn flashlight toward targetAngle
    let diff = this.player.targetAngle - this.player.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.player.angle += diff * Math.min(1, dt * 12);
  }

  private resolveObstacleCollisions(axis: 'x' | 'y'): void {
    const r = this.player.radius;
    for (const obs of this.level.obstacles) {
      const closestX = Math.max(obs.x, Math.min(this.player.x, obs.x + obs.w));
      const closestY = Math.max(obs.y, Math.min(this.player.y, obs.y + obs.h));
      const dx = this.player.x - closestX;
      const dy = this.player.y - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < r * r) {
        if (distSq === 0) {
          // Center inside rect fallback
          if (axis === 'x') {
            const leftDist = Math.abs(this.player.x - obs.x);
            const rightDist = Math.abs(obs.x + obs.w - this.player.x);
            this.player.x = leftDist < rightDist ? obs.x - r : obs.x + obs.w + r;
          } else {
            const topDist = Math.abs(this.player.y - obs.y);
            const botDist = Math.abs(obs.y + obs.h - this.player.y);
            this.player.y = topDist < botDist ? obs.y - r : obs.y + obs.h + r;
          }
        } else {
          const dist = Math.sqrt(distSq);
          const overlap = r - dist;
          this.player.x += (dx / dist) * overlap;
          this.player.y += (dy / dist) * overlap;
        }
      }
    }
  }

  private updateMovingBlockers(dt: number): void {
    for (const mb of this.level.movingBlockers) {
      if (mb.waypoints.length < 2) continue;

      if (mb.pauseTimer > 0) {
        mb.pauseTimer -= dt;
      } else {
        const target = mb.waypoints[mb.currentWaypoint];
        const dx = target.x - mb.x;
        const dy = target.y - mb.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= mb.speed * dt + 2) {
          mb.x = target.x;
          mb.y = target.y;
          mb.pauseTimer = 0.22;
          if (mb.waypoints.length === 2) {
            mb.currentWaypoint = mb.currentWaypoint === 0 ? 1 : 0;
          } else {
            mb.currentWaypoint = (mb.currentWaypoint + 1) % mb.waypoints.length;
          }
        } else {
          mb.x += (dx / dist) * mb.speed * dt;
          mb.y += (dy / dist) * mb.speed * dt;
        }
      }

      // Collision with player
      const distToPlayer = Math.hypot(this.player.x - mb.x, this.player.y - mb.y);
      if (distToPlayer < this.player.radius + mb.radius - 3) {
        if (this.player.invulnTimer <= 0) {
          this.applyDamage(mb.damage, 'Struck by a corridor shadow blocker!');
          // Knockback push away from blocker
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
  }

  private applyDamage(amount: number, bannerText: string): void {
    this.player.health = Math.max(0, this.player.health - amount);
    this.player.invulnTimer = 1.15;
    this.player.damageFlash = 1;
    this.shakeIntensity = 9;
    this.statusBanner = bannerText;
    this.statusBannerTimer = 2.8;
    this.audio.playDamageHit();

    if (this.player.health <= 0) {
      this.running = false;
      this.audio.stopAmbience();
      this.callbacks.onGameOver({
        levelId: this.level.id,
        levelName: this.level.name,
        elapsedTime: this.elapsedTime,
        healthRemaining: 0,
        reason: 'Your health gave out inside the haunted corridor.',
      });
    }
  }

  private updateShadows(dt: number): void {
    for (const s of this.level.shadows) {
      if (!s.active) {
        s.cooldown -= dt;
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

        // Check if caught directly in flashlight beam
        const angleToShadow = Math.atan2(s.y - this.player.y, s.x - this.player.x);
        let rel = angleToShadow - this.player.angle;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        const dist = Math.hypot(s.x - this.player.x, s.y - this.player.y);

        if (Math.abs(rel) < 0.35 && dist < 290) {
          s.alpha -= dt * 1.8;
        } else {
          s.alpha = Math.min(0.65, s.alpha + dt * 0.45);
        }

        if (s.alpha <= 0 || dist < 70) {
          s.active = false;
          s.alpha = 0;
          s.cooldown = 6 + Math.random() * 6;
          // Reset position slightly
          s.x -= s.driftVx * 3.5;
          s.y -= s.driftVy * 3.5;
        }
      }
    }
  }

  private updateWhispers(dt: number): void {
    const waypoints = this.level.whisperWaypoints;
    if (waypoints.length === 0) return;

    // Advance waypoint if player reaches current active waypoint
    const activeWp = waypoints[this.currentWaypointIndex];
    if (activeWp) {
      const distToWp = Math.hypot(activeWp.x - this.player.x, activeWp.y - this.player.y);
      if (
        distToWp < 82 &&
        this.currentWaypointIndex < waypoints.length - 1
      ) {
        this.currentWaypointIndex += 1;
        this.trueWhispersFollowed += 1;
        this.whisperTimer = 0.15;
      }
    }

    const targetWp = waypoints[this.currentWaypointIndex];
    const dx = targetWp.x - this.player.x;
    const dy = targetWp.y - this.player.y;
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

    const maxAudioDist = this.level.singleScreen ? 900 : 1200;
    const distanceFactor = Math.max(0.22, 1 - dist / maxAudioDist);
    this.lastWhisperStrength = distanceFactor;
    this.lastHintPrompt = targetWp.hintText ?? null;

    // Pulse true whisper periodically (faster as you get closer)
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
        x: targetWp.x,
        y: targetWp.y,
        age: 0,
        maxAge: 1.4,
        isFalse: false,
      });
    }

    // Misleading whispers from decoy doors in Level 2
    if (!this.level.singleScreen) {
      this.falseWhisperTimer -= dt;
      if (this.falseWhisperTimer <= 0) {
        this.falseWhisperTimer = 2.6 + Math.random() * 1.8;
        const decoyDoors = this.level.doors.filter((d) => d.emitsFalseWhisper);
        if (decoyDoors.length > 0) {
          // Pick closest decoy door within 680px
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

  private updateParticles(dt: number): void {
    for (const f of this.fogPuffs) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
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
  }

  private updateCamera(dt: number): void {
    const viewW = this.canvas.width;
    const viewH = this.canvas.height;

    let targetX: number;
    let targetY: number;

    if (this.level.singleScreen || viewW >= this.level.worldWidth) {
      targetX = (this.level.worldWidth - viewW) / 2;
    } else {
      targetX = Math.max(
        0,
        Math.min(this.level.worldWidth - viewW, this.player.x - viewW / 2)
      );
    }

    if (this.level.singleScreen || viewH >= this.level.worldHeight) {
      targetY = (this.level.worldHeight - viewH) / 2;
    } else {
      targetY = Math.max(
        0,
        Math.min(this.level.worldHeight - viewH, this.player.y - viewH / 2)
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
    const nearbyDoor = this.getNearbyDoor();
    const tutorial = this.getActiveTutorialPrompt();

    this.callbacks.onHudUpdate({
      levelId: this.level.id,
      levelName: this.level.name,
      health: Math.round(this.player.health),
      maxHealth: this.player.maxHealth,
      timeRemaining: this.timeRemaining,
      elapsedTime: this.elapsedTime,
      whisper: {
        direction: this.lastWhisperDir,
        strength: this.lastWhisperStrength,
        isMisleadingNearby: this.isNearFalseWhisper(),
        activePulseAge: this.activePulseAge,
        hintPrompt: tutorial ?? this.lastHintPrompt,
      },
      interactPrompt: nearbyDoor
        ? `Press E to inspect ${nearbyDoor.label}`
        : null,
      statusBanner: this.statusBanner,
      trueWhispersFollowed: this.trueWhispersFollowed,
      damageFlash: this.player.damageFlash,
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

    this.renderCorridorFloor(ctx);
    this.renderPuddles(ctx);
    this.renderDoors(ctx);
    this.renderObstacles(ctx);
    this.renderWindows(ctx);
    this.renderShadows(ctx);
    this.renderMovingBlockers(ctx);
    this.renderPlayer(ctx);
    this.renderFogAndDust(ctx);

    ctx.restore();

    // Dynamic darkness, ceiling lights, and flashlight beam
    this.renderLightingLayer(shakeX, shakeY);

    // Whisper directional acoustic arcs (drawn above darkness so player can perceive echoes!)
    ctx.save();
    ctx.translate(-this.camera.x + shakeX, -this.camera.y + shakeY);
    this.renderWhisperRipples(ctx);
    ctx.restore();

    this.renderDirectionalAwarenessEdge(ctx);

    // Damage crimson vignette
    if (this.player.damageFlash > 0.02) {
      const grad = ctx.createRadialGradient(
        w / 2,
        h / 2,
        w * 0.2,
        w / 2,
        h / 2,
        w * 0.65
      );
      grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
      grad.addColorStop(1, `rgba(220, 38, 38, ${0.52 * this.player.damageFlash})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private renderCorridorFloor(ctx: CanvasRenderingContext2D): void {
    const { worldWidth, worldHeight } = this.level;
    ctx.fillStyle = '#10141c';
    ctx.fillRect(0, 0, worldWidth, worldHeight);

    const tileSize = 48;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;

    ctx.beginPath();
    for (let x = 0; x <= worldWidth; x += tileSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, worldHeight);
    }
    for (let y = 0; y <= worldHeight; y += tileSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(worldWidth, y);
    }
    ctx.stroke();

    // Alternating faint worn tiles
    for (let x = 28; x < worldWidth - 28; x += tileSize) {
      for (let y = 28; y < worldHeight - 28; y += tileSize) {
        const hash = ((x * 37 + y * 17) % 11) / 11;
        if (hash > 0.72) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
          ctx.fillRect(x + 2, y + 2, tileSize - 4, tileSize - 4);
        }
      }
    }
  }

  private renderPuddles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.level.puddles) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0.12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(30, 58, 95, 0.35)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderObstacles(ctx: CanvasRenderingContext2D): void {
    for (const obs of this.level.obstacles) {
      this.drawSingleObstacle(ctx, obs);
    }
  }

  private drawSingleObstacle(ctx: CanvasRenderingContext2D, obs: Obstacle): void {
    ctx.save();
    if (obs.kind === 'wall') {
      ctx.fillStyle = '#181e29';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = '#2d3748';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(obs.x + 0.5, obs.y + 0.5, obs.w - 1, obs.h - 1);
    } else if (obs.kind === 'pillar') {
      ctx.fillStyle = '#222a38';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.strokeRect(obs.x + 1, obs.y + 1, obs.w - 2, obs.h - 2);
    } else if (obs.kind === 'gurney') {
      ctx.fillStyle = '#27313f';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      // Mattress seam + pillow
      ctx.fillStyle = 'rgba(203, 213, 225, 0.14)';
      ctx.fillRect(obs.x + 6, obs.y + 6, obs.w - 12, obs.h - 12);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
      ctx.fillRect(obs.x + 10, obs.y + 10, 22, obs.h - 20);
    } else if (obs.kind === 'locker') {
      ctx.fillStyle = '#1e2832';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      // Locker louver lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      for (let lx = obs.x + 24; lx < obs.x + obs.w - 6; lx += 24) {
        ctx.beginPath();
        ctx.moveTo(lx, obs.y + 4);
        ctx.lineTo(lx, obs.y + obs.h - 4);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#2c241d';
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = '#5c4938';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      ctx.beginPath();
      ctx.moveTo(obs.x, obs.y);
      ctx.lineTo(obs.x + obs.w, obs.y + obs.h);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderWindows(ctx: CanvasRenderingContext2D): void {
    if (!this.level.windows) return;
    for (const win of this.level.windows) {
      ctx.save();
      ctx.fillStyle = '#0c1b2e';
      ctx.fillRect(win.x, win.y, win.w, win.h);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(win.x, win.y, win.w, win.h);

      // Vertical window bars
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      for (let bx = win.x + 18; bx < win.x + win.w - 6; bx += 18) {
        ctx.beginPath();
        ctx.moveTo(bx, win.y);
        ctx.lineTo(bx, win.y + win.h);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private renderDoors(ctx: CanvasRenderingContext2D): void {
    for (const door of this.level.doors) {
      ctx.save();
      const pulse = 0.55 + 0.45 * Math.sin(this.elapsedTime * 3.2);
      const isTrue = door.isTrueExit;

      // Door frame
      ctx.fillStyle = door.inspected
        ? '#3b1518'
        : isTrue
          ? '#132638'
          : '#251a1d';
      ctx.fillRect(door.x, door.y, door.w, door.h);

      ctx.strokeStyle = door.inspected
        ? '#ef4444'
        : isTrue
          ? `rgba(125, 211, 252, ${0.4 + 0.3 * pulse})`
          : 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(door.x, door.y, door.w, door.h);

      // Subtle threshold glow
      const cx = door.x + door.w / 2;
      const cy = door.y + door.h / 2;
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 48);
      if (isTrue) {
        glow.addColorStop(0, `rgba(56, 189, 248, ${0.22 * pulse})`);
        glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      } else if (door.emitsFalseWhisper) {
        glow.addColorStop(0, `rgba(239, 68, 68, ${0.18 * pulse})`);
        glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      } else {
        glow.addColorStop(0, 'rgba(148, 163, 184, 0.08)');
        glow.addColorStop(1, 'rgba(148, 163, 184, 0)');
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 48, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private renderShadows(ctx: CanvasRenderingContext2D): void {
    for (const s of this.level.shadows) {
      if (!s.active || s.alpha <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha = s.alpha;
      ctx.translate(s.x, s.y);

      // Tall gaunt shadow silhouette
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 32);
      grad.addColorStop(0, 'rgba(2, 4, 9, 0.95)');
      grad.addColorStop(1, 'rgba(2, 4, 9, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 34, 0, 0, Math.PI * 2);
      ctx.fill();

      // Faint eerie eyes
      ctx.fillStyle = 'rgba(186, 230, 253, 0.65)';
      ctx.beginPath();
      ctx.arc(-4, -12, 1.8, 0, Math.PI * 2);
      ctx.arc(4, -12, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private renderMovingBlockers(ctx: CanvasRenderingContext2D): void {
    for (const mb of this.level.movingBlockers) {
      ctx.save();
      ctx.translate(mb.x, mb.y);

      const pulse = 0.65 + 0.35 * Math.sin(this.elapsedTime * 5.2 + mb.x);

      // Danger aura
      const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, mb.radius + 22);
      aura.addColorStop(0, `rgba(220, 38, 38, ${0.45 * pulse})`);
      aura.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, mb.radius + 22, 0, Math.PI * 2);
      ctx.fill();

      // Dark entity body
      ctx.fillStyle = '#090b10';
      ctx.beginPath();
      ctx.arc(0, 0, mb.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = mb.kind === 'gate' ? '#f87171' : '#dc2626';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Glowing crimson eyes
      ctx.fillStyle = '#fca5a5';
      ctx.beginPath();
      ctx.arc(-6, -4, 2.5, 0, Math.PI * 2);
      ctx.arc(6, -4, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    // Invulnerability blink
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 14) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    const stride = Math.sin(p.stridePhase) * 3.2;

    // Shoulders / coat
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.ellipse(0, stride * 0.25, 11, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Flashlight arm extended forward
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(8, 3, 12, 5);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(19, 3.5, 3, 4);

    // Survivor head
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(1, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private renderFogAndDust(ctx: CanvasRenderingContext2D): void {
    for (const f of this.fogPuffs) {
      const grad = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, f.radius);
      grad.addColorStop(0, `rgba(148, 163, 184, ${f.alpha})`);
      grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(226, 232, 240, 0.26)';
    for (const d of this.dustMotes) {
      ctx.globalAlpha = d.alpha;
      ctx.fillRect(d.x, d.y, d.size, d.size);
    }
    ctx.globalAlpha = 1;
  }

  private renderLightingLayer(shakeX: number, shakeY: number): void {
    const lCtx = this.lightCtx;
    const w = this.lightCanvas.width;
    const h = this.lightCanvas.height;

    lCtx.clearRect(0, 0, w, h);

    // Deep pitch-black horror shroud
    const baseDarkness = this.globalPowerOutageTimer > 0 ? 0.96 : 0.91;
    lCtx.fillStyle = `rgba(3, 5, 9, ${baseDarkness})`;
    lCtx.fillRect(0, 0, w, h);

    lCtx.save();
    lCtx.translate(-this.camera.x + shakeX, -this.camera.y + shakeY);
    lCtx.globalCompositeOperation = 'destination-out';

    // Immediate survivor close-range awareness halo
    const halo = lCtx.createRadialGradient(
      this.player.x,
      this.player.y,
      12,
      this.player.x,
      this.player.y,
      92
    );
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
    lCtx.fillStyle = halo;
    lCtx.beginPath();
    lCtx.arc(this.player.x, this.player.y, 92, 0, Math.PI * 2);
    lCtx.fill();

    // Flashlight cone
    const coneLength = 340;
    const coneSpread = 0.44;
    const coneGrad = lCtx.createRadialGradient(
      this.player.x,
      this.player.y,
      14,
      this.player.x,
      this.player.y,
      coneLength
    );
    coneGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    coneGrad.addColorStop(0.6, 'rgba(255, 255, 255, 0.72)');
    coneGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    lCtx.fillStyle = coneGrad;
    lCtx.beginPath();
    lCtx.moveTo(this.player.x, this.player.y);
    lCtx.arc(
      this.player.x,
      this.player.y,
      coneLength,
      this.player.angle - coneSpread,
      this.player.angle + coneSpread
    );
    lCtx.closePath();
    lCtx.fill();

    // Flickering ceiling lights punch through darkness
    const activeLights: Array<{
      x: number;
      y: number;
      radius: number;
      color: 'blue' | 'red' | 'amber';
      intensity: number;
    }> = [];

    for (const light of this.level.ceilingLights) {
      if (this.globalPowerOutageTimer > 0 && light.color !== 'red') {
        continue;
      }
      const wave =
        Math.sin(this.elapsedTime * light.flickerSpeed + light.phase) * 0.5 +
        0.5;
      const noise =
        Math.sin(this.elapsedTime * 23.7 + light.phase * 3) * 0.5 + 0.5;
      const isLit = wave * 0.7 + noise * 0.3 > 1 - light.dutyCycle;
      if (!isLit) continue;

      const intensity = 0.45 + 0.45 * wave;
      const lg = lCtx.createRadialGradient(
        light.x,
        light.y,
        8,
        light.x,
        light.y,
        light.radius
      );
      lg.addColorStop(0, `rgba(255, 255, 255, ${0.78 * intensity})`);
      lg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      lCtx.fillStyle = lg;
      lCtx.beginPath();
      lCtx.arc(light.x, light.y, light.radius, 0, Math.PI * 2);
      lCtx.fill();

      activeLights.push({
        x: light.x,
        y: light.y,
        radius: light.radius,
        color: light.color,
        intensity,
      });
    }

    lCtx.restore();

    // Composite darkness mask onto main canvas
    this.ctx.drawImage(this.lightCanvas, 0, 0);

    // Add colored atmospheric tints from active ceiling lights & flashlight
    this.ctx.save();
    this.ctx.translate(-this.camera.x + shakeX, -this.camera.y + shakeY);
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
          ? `rgba(220, 38, 38, ${0.14 * al.intensity})`
          : al.color === 'amber'
            ? `rgba(217, 119, 6, ${0.11 * al.intensity})`
            : `rgba(56, 189, 248, ${0.12 * al.intensity})`;
      tint.addColorStop(0, rgba);
      tint.addColorStop(1, 'rgba(0, 0, 0, 0)');
      this.ctx.fillStyle = tint;
      this.ctx.beginPath();
      this.ctx.arc(al.x, al.y, al.radius, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.restore();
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
    const waypoints = this.level.whisperWaypoints;
    const wp = waypoints[this.currentWaypointIndex];
    if (!wp || this.activePulseAge <= 0.02) return;

    const dx = wp.x - this.player.x;
    const dy = wp.y - this.player.y;
    const angle = Math.atan2(dy, dx);

    const px = this.player.x - this.camera.x;
    const py = this.player.y - this.camera.y;

    // Subtle directional wave arc around the player showing whisper origin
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
