import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BatteryCharging,
  Flashlight,
  FlaskConical,
  Gamepad2,
  Pause,
  RotateCcw,
  SlidersHorizontal,
  SunMedium,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDifficultyLabel } from '../game/endings';
import type {
  HospitalWingId,
  HudSnapshot,
  WhisperDirection,
  WingPowerStatus,
} from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
  isMuted: boolean;
  showTouchControls: boolean;
  onToggleMute: () => void;
  onOpenAudioSettings: () => void;
  onToggleFlashlight: () => void;
  onCycleBrightness: () => void;
  onPause: () => void;
  onRestart: () => void;
  onToggleTouchControls: () => void;
  onInteract: () => void;
  onDropDecoy: () => void;
}

const WING_HUD_ORDER: Array<{ id: HospitalWingId; short: string; label: string }> = [
  { id: 'NORTH_WARDS', short: 'N', label: 'North Wards' },
  { id: 'OPERATING_THEATRE', short: 'T', label: 'Surgical Theatre' },
  { id: 'SOUTH_ICU', short: 'S', label: 'South Wing' },
  { id: 'CENTRAL_EXIT', short: 'E', label: 'Central & Exit' },
];

function wingStatusText(status: WingPowerStatus): string {
  switch (status) {
    case 'ACTIVE':
      return '220V Active';
    case 'BACKUP':
      return '110V Backup';
    case 'TRIPPED':
      return 'Tripped Fault';
    default:
      return 'Offline';
  }
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDirectionLabel(dir: WhisperDirection): string {
  switch (dir) {
    case 'LEFT':
      return 'Left';
    case 'RIGHT':
      return 'Right';
    case 'FORWARD':
      return 'Ahead';
    case 'BACKWARD':
      return 'Behind';
  }
}

export function GameHUD({
  hud,
  isMuted,
  showTouchControls,
  onToggleMute,
  onOpenAudioSettings,
  onToggleFlashlight,
  onCycleBrightness,
  onPause,
  onRestart,
  onToggleTouchControls,
  onInteract,
  onDropDecoy,
}: GameHUDProps) {
  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const staminaPct = Math.max(
    0,
    Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100)
  );
  const batteryPct = Math.max(0, Math.min(100, hud.flashlightBattery));
  const criticalHealth = hud.health <= 35;
  const injuredHealth = hud.health <= 65 && !criticalHealth;
  const lowStamina = hud.isExhausted || staminaPct <= 25;
  const hasAdrenaline = hud.adrenalineRemaining > 0;
  const hasRegen = hud.regenRemaining > 0;
  const criticalBattery = batteryPct <= 10;
  const lowBattery = batteryPct <= 25;
  const lowTime = hud.timeRemaining !== null && hud.timeRemaining <= 15;
  const brightnessShort =
    hud.flashlightBrightness === 'LOW'
      ? 'LOW'
      : hud.flashlightBrightness === 'HIGH'
        ? 'HIGH'
        : 'MED';

  const grid = hud.electricalGrid;
  const powerBusStatus = (() => {
    if (!grid) {
      return hud.powerRestored
        ? { label: '220V On', cls: 'text-emerald-400' }
        : { label: 'Power Off', cls: 'text-amber-300' };
    }
    if (grid.wings.CENTRAL_EXIT === 'TRIPPED') {
      return { label: 'Exit Tripped', cls: 'text-red-400 font-semibold' };
    }
    if (grid.mainBusOn && grid.circuitBalanced && grid.wings.CENTRAL_EXIT === 'ACTIVE') {
      return { label: '220V On', cls: 'text-emerald-400 font-semibold' };
    }
    if (grid.backupActive) {
      return {
        label: `110V ${Math.round(grid.backupCharge)}%`,
        cls: 'text-amber-300 font-semibold',
      };
    }
    if (hud.powerRestored) {
      return { label: 'Exit Off', cls: 'text-amber-300 font-semibold' };
    }
    return { label: 'Power Off', cls: 'text-slate-400' };
  })();

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Bar HUD */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* Left Cluster: Level, Health, Timer */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-4 border border-slate-800/90 bg-[#0B0E14]/88 px-4 py-2.5 backdrop-blur-md">
          <div className="flex flex-col">
            <span className="text-xs font-medium text-slate-400">
              {hud.levelName}
            </span>
            <div className="mt-1 flex items-center gap-3">
              {/* Health bar + explicit numerical count + injury/regen state */}
              <div className="flex items-center gap-2" title="Player Health">
                <div className="h-2 w-20 overflow-hidden bg-slate-800 sm:w-24">
                  <div
                    className={`h-full transition-all duration-200 ${
                      criticalHealth
                        ? 'bg-red-500'
                        : injuredHealth
                          ? 'bg-amber-500'
                          : 'bg-sky-400'
                    }`}
                    style={{ width: `${healthPct}%` }}
                  />
                </div>
                <span
                  className={`font-mono-tabular text-xs font-semibold ${
                    criticalHealth
                      ? 'text-red-400 animate-pulse'
                      : injuredHealth
                        ? 'text-amber-300'
                        : 'text-slate-200'
                  }`}
                >
                  HP {hud.health}/{hud.maxHealth}
                </span>
                {criticalHealth ? (
                  <span className="font-mono-tabular text-[11px] font-semibold text-red-400">
                    Critical
                  </span>
                ) : injuredHealth ? (
                  <span className="font-mono-tabular text-[11px] font-medium text-amber-300">
                    Injured
                  </span>
                ) : null}
                {hasRegen && (
                  <span className="font-mono-tabular text-[11px] font-semibold text-emerald-400">
                    +Regen {hud.regenRemaining}s
                  </span>
                )}
              </div>

              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>

              {/* Stamina bar + numerical percentage + sprint/exhausted/rush state */}
              <div className="flex items-center gap-2" title="Stamina (Hold Shift to Sprint)">
                <div className="h-2 w-16 overflow-hidden bg-slate-800">
                  <div
                    className={`h-full transition-all duration-150 ${
                      hasAdrenaline
                        ? 'bg-emerald-400'
                        : lowStamina
                          ? 'bg-amber-400'
                          : 'bg-cyan-400'
                    }`}
                    style={{ width: `${staminaPct}%` }}
                  />
                </div>
                <span
                  className={`font-mono-tabular text-xs font-semibold ${
                    hasAdrenaline
                      ? 'text-emerald-300'
                      : lowStamina
                        ? 'text-amber-300'
                        : 'text-slate-200'
                  }`}
                >
                  STM {hud.stamina}%
                </span>
                {hasAdrenaline ? (
                  <span className="font-mono-tabular text-[11px] font-semibold text-emerald-400">
                    Rush {hud.adrenalineRemaining}s
                  </span>
                ) : hud.isExhausted ? (
                  <span className="font-mono-tabular text-[11px] font-semibold text-amber-400">
                    Tired
                  </span>
                ) : hud.isSprinting ? (
                  <span className="font-mono-tabular text-[11px] font-medium text-cyan-300">
                    Sprint
                  </span>
                ) : hud.isCrouching ? (
                  <span className="font-mono-tabular text-[11px] font-medium text-sky-300">
                    Crouch
                  </span>
                ) : null}
              </div>

              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>

              {/* Flashlight Battery % + Low-Battery Warning */}
              <div className="flex items-center gap-1.5" title="Flashlight Battery">
                <BatteryCharging
                  className={`h-3.5 w-3.5 ${
                    criticalBattery
                      ? 'text-red-400 animate-pulse'
                      : lowBattery
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                  }`}
                />
                <div className="h-2 w-14 overflow-hidden bg-slate-800">
                  <div
                    className={`h-full transition-all duration-200 ${
                      criticalBattery
                        ? 'bg-red-500'
                        : lowBattery
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                    }`}
                    style={{ width: `${batteryPct}%` }}
                  />
                </div>
                <span
                  className={`font-mono-tabular text-xs font-semibold ${
                    criticalBattery
                      ? 'text-red-400 animate-pulse'
                      : lowBattery
                        ? 'text-amber-300'
                        : 'text-slate-200'
                  }`}
                >
                  {batteryPct}%
                </span>
              </div>

              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>

              {/* Acoustic Sound Profile Indicator */}
              <div
                className="flex items-center gap-1.5"
                title="Current Noise Level (Walk quietly or Sprint loud)"
              >
                <div className="flex items-end gap-0.5 h-3">
                  <span
                    className={`w-1 transition-colors ${
                      hud.noiseLevel >= 0.2
                        ? hud.noiseLevel >= 0.65
                          ? 'h-1.5 bg-amber-400'
                          : 'h-1.5 bg-sky-400'
                        : 'h-1 bg-slate-700'
                    }`}
                  />
                  <span
                    className={`w-1 transition-colors ${
                      hud.noiseLevel >= 0.45
                        ? hud.noiseLevel >= 0.65
                          ? 'h-2.5 bg-amber-400'
                          : 'h-2.5 bg-sky-400'
                        : 'h-1 bg-slate-700'
                    }`}
                  />
                  <span
                    className={`w-1 transition-colors ${
                      hud.noiseLevel >= 0.72
                        ? 'h-3 bg-red-400'
                        : 'h-1 bg-slate-700'
                    }`}
                  />
                </div>
                <span
                  className={`font-mono-tabular text-[11px] font-semibold ${
                    hud.noiseLevel >= 0.72
                      ? 'text-red-300'
                      : hud.noiseLevel >= 0.45
                        ? 'text-amber-300'
                        : hud.noiseLevel >= 0.2
                          ? 'text-slate-200'
                          : 'text-slate-500'
                  }`}
                >
                  {hud.noiseLevel >= 0.72
                    ? 'Loud'
                    : hud.noiseLevel >= 0.45
                      ? 'Audible'
                      : hud.noiseLevel >= 0.2
                        ? 'Soft'
                        : 'Quiet'}
                </span>
              </div>

              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>

              {/* Survival Timer or Level 3 Objectives */}
              <div className="font-mono-tabular text-xs font-medium">
                {hud.levelId === 3 ? (
                  <span className="inline-flex flex-wrap items-center text-slate-200">
                    Cards {hud.cardsCollected}/{hud.totalCards}
                    {hud.hasMasterKey && (
                      <>
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span className="text-amber-300">ICU Key</span>
                      </>
                    )}
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span className={powerBusStatus.cls}>{powerBusStatus.label}</span>
                    {grid && (
                      <span
                        className="ml-1.5 inline-flex items-center gap-1 border border-slate-700/80 bg-slate-900/70 px-1.5 py-0.5 text-[10px] leading-none"
                        title={WING_HUD_ORDER.map(
                          (w) => `${w.label}: ${wingStatusText(grid.wings[w.id])}`
                        ).join(' · ')}
                      >
                        {WING_HUD_ORDER.map((w) => {
                          const st = grid.wings[w.id];
                          const cls =
                            st === 'ACTIVE'
                              ? 'text-emerald-400'
                              : st === 'BACKUP'
                                ? 'text-amber-300'
                                : st === 'TRIPPED'
                                  ? 'text-red-400 font-bold'
                                  : 'text-slate-500';
                          return (
                            <span
                              key={w.id}
                              className={cls}
                              title={`${w.label}: ${wingStatusText(st)}`}
                            >
                              {w.short}
                            </span>
                          );
                        })}
                      </span>
                    )}
                    {grid?.activeFailureLabel && (
                      <>
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span
                          className="border border-red-800/70 bg-red-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-red-300"
                          title={grid.activeFailureLabel}
                        >
                          Fault: {grid.activeFailureLabel}
                        </span>
                      </>
                    )}
                    {hud.isHiding ? (
                      <>
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span className="text-sky-300">Hiding</span>
                      </>
                    ) : (
                      hud.monsterState && (
                        <>
                          <span className="mx-1.5 text-slate-600">·</span>
                          <span
                            className={
                              hud.monsterState === 'CHASE'
                                ? 'text-red-400 font-semibold'
                                : hud.monsterState === 'SEARCH_HIDING'
                                  ? 'text-orange-300 font-semibold'
                                  : hud.monsterState === 'INVESTIGATE'
                                    ? 'text-amber-300'
                                    : 'text-slate-400'
                            }
                          >
                            {hud.monsterState === 'CHASE'
                              ? 'Hunted'
                              : hud.monsterState === 'SEARCH_HIDING'
                                ? 'Searching'
                                : hud.monsterState === 'INVESTIGATE'
                                  ? 'Alerted'
                                  : 'Patrol'}
                          </span>
                        </>
                      )
                    )}
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span
                      className={
                        hud.difficulty === 'NIGHTMARE'
                          ? 'text-red-400 font-semibold'
                          : hud.difficulty === 'HARD'
                            ? 'text-amber-300 font-semibold'
                            : 'text-slate-400'
                      }
                    >
                      {formatDifficultyLabel(hud.difficulty)}
                    </span>
                    {hud.isNewGamePlus && (
                      <>
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span className="text-amber-300 font-semibold">NG+</span>
                      </>
                    )}
                  </span>
                ) : hud.timeRemaining !== null ? (
                  <span className={lowTime ? 'text-red-400 font-semibold' : 'text-slate-200'}>
                    Time {formatTime(hud.timeRemaining)}
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span className="text-slate-400">
                      {formatDifficultyLabel(hud.difficulty)}
                    </span>
                    {hud.isNewGamePlus && (
                      <>
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span className="text-amber-300 font-semibold">NG+</span>
                      </>
                    )}
                  </span>
                ) : (
                  <span className="text-slate-400">
                    Training · {formatDifficultyLabel(hud.difficulty)}
                    {hud.isNewGamePlus ? ' · NG+' : ''}
                  </span>
                )}
                {hud.totalEvidence > 0 && (
                  <>
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span
                      className={
                        hud.evidenceCollected >= hud.totalEvidence
                          ? 'text-violet-300 font-semibold'
                          : 'text-slate-400'
                      }
                      title="Evidence Dossiers & UV Clues found in this sector"
                    >
                      Files {hud.evidenceCollected}/{hud.totalEvidence} · UV {hud.cluesDiscovered}/{hud.totalClues}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Center Cluster: Directional Whisper Compass */}
        <div className="flex items-center gap-3 border border-slate-800/90 bg-[#0B0E14]/88 px-4 py-2 backdrop-blur-md">
          <div className="flex items-center gap-1.5" aria-label="Whisper Direction">
            <span
              className={`flex h-6 w-6 items-center justify-center transition-opacity duration-150 ${
                hud.whisper.direction === 'LEFT'
                  ? 'text-sky-300 opacity-100'
                  : 'text-slate-600 opacity-35'
              }`}
            >
              <ArrowLeft className="h-4 w-4" />
            </span>
            <div className="flex flex-col items-center">
              <span
                className={`flex h-4 w-6 items-center justify-center transition-opacity duration-150 ${
                  hud.whisper.direction === 'FORWARD'
                    ? 'text-sky-300 opacity-100'
                    : 'text-slate-600 opacity-35'
                }`}
              >
                <ArrowUp className="h-4 w-4" />
              </span>
              <span
                className={`flex h-4 w-6 items-center justify-center transition-opacity duration-150 ${
                  hud.whisper.direction === 'BACKWARD'
                    ? 'text-sky-300 opacity-100'
                    : 'text-slate-600 opacity-35'
                }`}
              >
                <ArrowDown className="h-4 w-4" />
              </span>
            </div>
            <span
              className={`flex h-6 w-6 items-center justify-center transition-opacity duration-150 ${
                hud.whisper.direction === 'RIGHT'
                  ? 'text-sky-300 opacity-100'
                  : 'text-slate-600 opacity-35'
              }`}
            >
              <ArrowRight className="h-4 w-4" />
            </span>
          </div>

          <div className="h-6 w-px bg-slate-800" />

          <div className="flex flex-col">
            <span
              className={`text-xs font-medium whitespace-nowrap ${
                hud.whisper.isMisleadingNearby ? 'text-red-400' : 'text-sky-300'
              }`}
            >
              Whisper · {formatDirectionLabel(hud.whisper.direction)}
            </span>
            <span
              className={`text-[11px] whitespace-nowrap ${
                hud.whisper.isMisleadingNearby ? 'text-red-300/90' : 'text-slate-400'
              }`}
            >
              {hud.whisper.isMisleadingNearby
                ? 'Crimson mimic nearby — ignore red echoes'
                : `Signal ${Math.round(hud.whisper.strength * 100)}%`}
            </span>
          </div>
        </div>

        {/* Right Cluster: Utility Action Buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5 border border-slate-800/90 bg-[#0B0E14]/88 p-1.5 backdrop-blur-md">
          <button
            type="button"
            onClick={onToggleMute}
            title="Toggle Sound (M)"
            aria-label={isMuted ? 'Unmute Sound' : 'Mute Sound'}
            className="flex h-10 items-center gap-1.5 px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800/80 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400 whitespace-nowrap shrink-0"
          >
            {isMuted ? (
              <>
                <VolumeX className="h-4 w-4 text-red-400" />
                <span className="hidden sm:inline">Sound Off</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 text-sky-400" />
                <span className="hidden sm:inline">Sound On</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenAudioSettings}
            title="Audio Settings"
            aria-label="Audio Settings"
            className="flex h-10 items-center justify-center px-2.5 text-slate-300 transition-colors hover:bg-slate-800/80 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400 shrink-0"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleFlashlight}
            title="Toggle Flashlight (F)"
            aria-label="Toggle Flashlight"
            className={`flex h-10 items-center gap-1.5 px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 whitespace-nowrap shrink-0 ${
              batteryPct <= 0
                ? 'text-red-400/70 hover:bg-slate-800/80'
                : hud.flashlightOn
                  ? lowBattery
                    ? 'text-amber-300 animate-pulse hover:bg-slate-800/80'
                    : 'text-amber-300 hover:bg-slate-800/80'
                  : 'text-slate-500 hover:bg-slate-800/80 hover:text-slate-200'
            }`}
          >
            <Flashlight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onCycleBrightness}
            title="Cycle Beam Brightness (B or Mouse Wheel)"
            aria-label="Cycle Flashlight Brightness"
            className={`flex h-10 items-center gap-1 px-2.5 font-mono-tabular text-[11px] font-semibold transition-colors hover:bg-slate-800/80 focus-visible:outline-2 focus-visible:outline-sky-400 whitespace-nowrap shrink-0 ${
              hud.flashlightBrightness === 'HIGH'
                ? 'text-sky-300'
                : hud.flashlightBrightness === 'LOW'
                  ? 'text-amber-200/80'
                  : 'text-slate-200'
            }`}
          >
            <SunMedium className="h-3.5 w-3.5" />
            <span>{brightnessShort}</span>
          </button>

          <button
            type="button"
            onClick={onDropDecoy}
            disabled={hud.decoyCount <= 0}
            title="Throw Sound Decoy Bottle (Q)"
            aria-label={`Throw Sound Decoy (${hud.decoyCount} remaining)`}
            className={`flex h-10 items-center gap-1.5 px-2.5 font-mono-tabular text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 whitespace-nowrap shrink-0 ${
              hud.decoyCount > 0
                ? 'text-amber-300 hover:bg-slate-800/80'
                : 'text-slate-600 cursor-not-allowed'
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            <span>
              ×{hud.decoyCount} <span className="hidden xl:inline text-slate-400">(Q)</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTouchControls}
            title="Toggle On-Screen Controls"
            aria-label="Toggle On-Screen Controls"
            className={`flex h-10 items-center gap-1.5 px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 whitespace-nowrap shrink-0 ${
              showTouchControls
                ? 'bg-slate-800 text-sky-300'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
            }`}
          >
            <Gamepad2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onRestart}
            title="Restart Level (R)"
            aria-label="Restart Level"
            className="flex h-10 items-center gap-1.5 px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800/80 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden md:inline">Restart</span>
          </button>

          <button
            type="button"
            onClick={onPause}
            title="Pause Game (ESC)"
            aria-label="Pause Game"
            className="flex h-10 items-center gap-1.5 bg-slate-800/90 px-3 text-xs font-medium text-white transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-400 whitespace-nowrap shrink-0"
          >
            <Pause className="h-4 w-4" />
            <span className="hidden sm:inline">Pause</span>
          </button>
        </div>
      </div>

      {/* Bottom Whisper Hint / Door Interact Prompt */}
      <div className="mb-2 flex flex-col items-center gap-2 text-center">
        {hud.statusBanner && (
          <div className="border border-red-900/60 bg-[#140B0E]/92 px-4 py-2 text-xs sm:text-sm font-medium text-red-200 shadow-lg">
            {hud.statusBanner}
          </div>
        )}

        {hud.interactPrompt ? (
          <button
            type="button"
            onClick={onInteract}
            className="pointer-events-auto border border-sky-400/70 bg-[#0A1624]/95 px-5 py-2.5 text-sm font-semibold text-sky-200 shadow-lg transition-transform active:scale-95 hover:bg-sky-950/90"
          >
            {hud.interactPrompt}
          </button>
        ) : (
          hud.whisper.hintPrompt && (
            <div className="max-w-lg border border-slate-800/80 bg-[#090C12]/85 px-4 py-1.5 text-xs text-slate-300 backdrop-blur-sm">
              {hud.whisper.hintPrompt}
            </div>
          )
        )}
      </div>
    </div>
  );
}
