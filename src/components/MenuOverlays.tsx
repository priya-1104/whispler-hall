import { useState } from 'react';
import {
  Archive,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Headphones,
  Lock,
  Play,
  RotateCcw,
  Skull,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import corridorBackdrop from '../assets/images/whisper_hall_corridor_1796485711752.jpg';
import {
  ACHIEVEMENT_CATALOG,
  DIFFICULTY_ORDER,
  DIFFICULTY_SPECS,
  ENDING_ORDER,
  formatDifficultyLabel,
} from '../game/endings';
import { LEVEL_METADATA } from '../game/levels';
import type {
  DifficultyMode,
  GameScreenState,
  LevelResult,
  SavedProgression,
} from '../game/types';

interface MenuOverlaysProps {
  screen: GameScreenState;
  selectedLevel: number;
  difficulty: DifficultyMode;
  newGamePlus: boolean;
  isMuted: boolean;
  lastResult: LevelResult | null;
  progression: SavedProgression;
  onSelectLevel: (levelId: number) => void;
  onSelectDifficulty: (difficulty: DifficultyMode) => void;
  onToggleNewGamePlus: (enabled: boolean) => void;
  onStartGame: (levelId: number, overrideNgPlus?: boolean) => void;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onToggleMute: () => void;
  onOpenAudioSettings: () => void;
  onOpenArchive: () => void;
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function MenuOverlays({
  screen,
  selectedLevel,
  difficulty,
  newGamePlus,
  isMuted,
  lastResult,
  progression,
  onSelectLevel,
  onSelectDifficulty,
  onToggleNewGamePlus,
  onStartGame,
  onResume,
  onRestart,
  onMainMenu,
  onToggleMute,
  onOpenAudioSettings,
  onOpenArchive,
}: MenuOverlaysProps) {
  const [showInstructions, setShowInstructions] = useState(false);

  if (screen === 'PLAYING') return null;

  if (screen === 'TITLE_MENU') {
    return (
      <div className="fixed inset-0 z-30 flex flex-col justify-between overflow-y-auto bg-[#07080B]">
        {/* Atmospheric Corridor Backdrop */}
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          <img
            src={corridorBackdrop}
            alt="Abandoned dark corridor shrouded in cold fog"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-55 animate-horror-flicker"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#050609]/95 via-[#07090E]/80 to-[#050609]/85" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050609] via-transparent to-[#050609]/70" />
        </div>

        {/* Clean Minimal Top Bar */}
        <header className="relative z-10 flex items-center justify-between gap-6 border-b border-slate-800/70 px-6 py-4 sm:px-10">
          <span className="font-display text-lg font-semibold tracking-wider text-slate-100 whitespace-nowrap shrink-0">
            WHISPER HALL
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenArchive}
              className="flex h-10 items-center gap-2 border border-slate-700/80 bg-[#0E121B]/80 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-sky-400/70 hover:text-white whitespace-nowrap shrink-0"
            >
              <Archive className="h-4 w-4 text-violet-300" />
              <span>
                Archive ({progression.unlockedEndings.length}/{ENDING_ORDER.length} ·{' '}
                {progression.unlockedAchievements.length}/{ACHIEVEMENT_CATALOG.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowInstructions(true)}
              className="flex h-10 items-center gap-2 px-3 text-sm font-medium text-slate-300 transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              <BookOpen className="h-4 w-4" />
              <span>How to Play</span>
            </button>
            <button
              type="button"
              onClick={onOpenAudioSettings}
              className="flex h-10 items-center gap-2 border border-slate-700/80 bg-[#0E121B]/80 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-4 w-4 text-sky-400" />
              <span className="hidden sm:inline">Audio Settings</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="flex h-10 items-center gap-2 border border-slate-700/80 bg-[#0E121B]/80 px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0"
            >
              {isMuted ? (
                <>
                  <VolumeX className="h-4 w-4 text-red-400" />
                  <span>Audio Muted</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4 text-sky-400" />
                  <span>Audio Active</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Main Hero & Level Selection */}
        <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-8 sm:px-10">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-widest text-sky-300/90 uppercase">
              2D Psychological Horror Survival
            </p>
            <h1 className="font-display mt-3 text-4xl font-bold tracking-wide text-white sm:text-6xl text-balance">
              WHISPER HALL
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Trapped inside a pitch-black abandoned corridor, your flashlight
              only cuts so far. Listen closely to faint directional whispers,
              evade moving shadow blockers, and locate the true exit door before
              the hall claims you.
            </p>

            {/* Difficulty Mode Selection (Easy / Normal / Hard / Nightmare) */}
            <div className="mt-6">
              <div className="flex flex-wrap items-center justify-between gap-2 max-w-2xl">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Difficulty Mode (Saved Automatically)
                </span>
                <span className="font-mono-tabular text-[11px] text-sky-300">
                  {DIFFICULTY_SPECS[difficulty].enemySpeedLabel} ·{' '}
                  {DIFFICULTY_SPECS[difficulty].detectionLabel} ·{' '}
                  {DIFFICULTY_SPECS[difficulty].batteryLabel} ·{' '}
                  {DIFFICULTY_SPECS[difficulty].puzzleHintsLabel}
                </span>
              </div>
              <div className="mt-2 grid max-w-2xl grid-cols-2 gap-2 sm:grid-cols-4">
                {DIFFICULTY_ORDER.map((id) => {
                  const opt = DIFFICULTY_SPECS[id];
                  const active = difficulty === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectDifficulty(id)}
                      className={`border px-3 py-2 text-left transition-colors ${
                        active
                          ? id === 'NIGHTMARE'
                            ? 'border-red-500/85 bg-red-950/45 text-white'
                            : id === 'HARD'
                              ? 'border-amber-400/80 bg-amber-950/35 text-white'
                              : id === 'EASY'
                                ? 'border-emerald-400/80 bg-emerald-950/30 text-white'
                                : 'border-sky-400/85 bg-[#0E1726]/90 text-white'
                          : 'border-slate-800/90 bg-[#0B0E14]/80 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="mt-0.5 text-[10px] text-slate-400 leading-tight">
                        {opt.shortHint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* New Game Plus Toggle */}
            <div className="mt-3 max-w-2xl">
              {progression.newGamePlusUnlocked ? (
                <button
                  type="button"
                  onClick={() => onToggleNewGamePlus(!newGamePlus)}
                  aria-pressed={newGamePlus}
                  className={`flex w-full items-center justify-between gap-3 border px-3.5 py-2.5 text-left transition-colors ${
                    newGamePlus
                      ? 'border-amber-400/85 bg-amber-950/30 text-white'
                      : 'border-slate-800/90 bg-[#0B0E14]/80 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Sparkles
                      className={`h-4 w-4 shrink-0 ${
                        newGamePlus ? 'text-amber-300' : 'text-slate-500'
                      }`}
                    />
                    <div>
                      <div className="text-xs font-semibold">
                        New Game+ Mode {newGamePlus ? '(Active)' : '(Off)'}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        +1 Bonus Sound Decoy · +9% Enemy Speed · +12% Detection & Battery Drain · Tighter Level 2 Clock
                      </div>
                    </div>
                  </div>
                  <span
                    className={`font-mono-tabular px-2.5 py-1 text-[10px] font-bold uppercase border ${
                      newGamePlus
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    {newGamePlus ? 'ON' : 'ENABLE'}
                  </span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-3 border border-slate-800/70 bg-[#090C12]/75 px-3.5 py-2 text-slate-500">
                  <div className="flex items-center gap-2 text-xs">
                    <Lock className="h-3.5 w-3.5" />
                    <span>New Game+ Locked — Complete the St. Jude story (Level 3) to unlock.</span>
                  </div>
                </div>
              )}
            </div>

            {/* Primary Actions */}
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onStartGame(selectedLevel)}
                className="flex h-12 items-center gap-2.5 bg-sky-500 px-6 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  {newGamePlus && progression.newGamePlusUnlocked
                    ? `Start NG+ (${DIFFICULTY_SPECS[difficulty].label})`
                    : `Start Game (${DIFFICULTY_SPECS[difficulty].label})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowInstructions(true)}
                className="flex h-12 items-center gap-2 border border-slate-700 bg-[#0D1119]/85 px-5 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0"
              >
                <Headphones className="h-4 w-4 text-sky-400" />
                <span>How to Play</span>
              </button>
            </div>
          </div>

          {/* Level Selection Grid */}
          <section className="mt-10" aria-label="Level Selection">
            <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Select Corridor Sector
            </h2>
            <div className="mt-3 grid gap-4 md:grid-cols-3">
              {LEVEL_METADATA.map((lvl) => {
                const isSelected = selectedLevel === lvl.id;
                const isCleared = progression.completedLevels.includes(lvl.id);
                const bestTime = progression.bestTimes[lvl.id];
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => {
                      onSelectLevel(lvl.id);
                      onStartGame(lvl.id);
                    }}
                    className={`group flex flex-col justify-between border p-5 text-left transition-colors ${
                      isSelected
                        ? 'border-sky-400/80 bg-[#0E1726]/90'
                        : 'border-slate-800/90 bg-[#0B0E14]/80 hover:border-sky-400/60 hover:bg-[#0E1522]/85'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                        <span>{lvl.difficulty}</span>
                        {isCleared ? (
                          <span className="inline-flex items-center gap-1 font-mono-tabular text-emerald-400 font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              {bestTime !== undefined
                                ? `Cleared · ${formatDuration(bestTime)}`
                                : 'Cleared'}
                            </span>
                          </span>
                        ) : (
                          <span>{lvl.timeLabel}</span>
                        )}
                      </div>
                      <h3 className="font-display mt-2 text-lg font-semibold uppercase text-white">
                        {lvl.name}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">
                        {lvl.description}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-xs font-medium">
                      <span className={isSelected ? 'text-sky-300' : 'text-slate-300 group-hover:text-sky-300'}>
                        {isCleared
                          ? 'Replay Sector'
                          : isSelected
                            ? 'Enter Selected Sector'
                            : 'Play Sector'}
                      </span>
                      <ArrowRight
                        className={`h-4 w-4 transition-transform group-hover:translate-x-1 ${
                          isSelected ? 'text-sky-300' : 'text-slate-400 group-hover:text-sky-300'
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </main>

        {/* Quiet Footer */}
        <footer className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/60 px-6 py-3 text-xs text-slate-500 sm:px-10">
          <span>Controls: WASD / Arrows · Shift Sprint · C Crouch · E Interact/Hide · Q Throw Decoy · F Light · B/Wheel Brightness · M Mute · R Restart · ESC Pause</span>
          <span>Best experienced with stereo headphones</span>
        </footer>

        {/* How to Play Modal */}
        {showInstructions && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="howto-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          >
            <div className="w-full max-w-xl border border-slate-700 bg-[#0B0E15] p-6 sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <h2 id="howto-title" className="font-display text-xl font-bold text-white">
                  How to Survive Whisper Hall
                </h2>
                <button
                  type="button"
                  onClick={() => setShowInstructions(false)}
                  aria-label="Close instructions"
                  className="flex h-9 w-9 items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 space-y-4 text-sm text-slate-300">
                <div>
                  <h3 className="font-semibold text-sky-300">
                    1. Follow True Blue Whispers
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Spatial audio whispers pan left and right in your ears and
                    shift clarity when you face toward or away from the exit.
                    Subtle pale-blue sound ripples and the top Whisper Compass
                    also guide you—so the game remains fully playable even with
                    sound muted.
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-red-400">
                    2. Beware Mimics, Stalkers & Shadow Creatures
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Shadows and the Hospital Stalker react to sound: walking is
                    quiet, sprinting and splashing carry far, and opening doors
                    echoes down halls. Watch out for keen-eared Phantom blockers,
                    throw glass decoys (Q) to lure threats away, and hide inside
                    cabinets or ward beds (E) when hunted.
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-slate-100">
                    3. Controls
                  </h3>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-300">
                    <div className="border border-slate-800 bg-[#111622] px-3 py-2">
                      <span className="font-mono-tabular text-sky-300">WASD / Arrows</span>
                      <span className="ml-2">Move</span>
                    </div>
                    <div className="border border-slate-800 bg-[#111622] px-3 py-2">
                      <span className="font-mono-tabular text-sky-300">Shift / C</span>
                      <span className="ml-2">Sprint / Crouch</span>
                    </div>
                    <div className="border border-slate-800 bg-[#111622] px-3 py-2">
                      <span className="font-mono-tabular text-sky-300">F / B / Wheel</span>
                      <span className="ml-2">Light & Brightness</span>
                    </div>
                    <div className="border border-slate-800 bg-[#111622] px-3 py-2">
                      <span className="font-mono-tabular text-sky-300">E / Q</span>
                      <span className="ml-2">Interact / Throw Decoy</span>
                    </div>
                    <div className="col-span-2 border border-slate-800 bg-[#111622] px-3 py-2">
                      <span className="font-mono-tabular text-sky-300">M / R / ESC</span>
                      <span className="ml-2">Mute / Restart / Pause</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowInstructions(false)}
                  className="h-10 border border-slate-700 px-4 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowInstructions(false);
                    onStartGame(selectedLevel);
                  }}
                  className="h-10 bg-sky-500 px-5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                >
                  Enter Corridor
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // PAUSED OVERLAY
  if (screen === 'PAUSED') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
        <div className="w-full max-w-md border border-slate-800 bg-[#0B0E15] p-6 text-center">
          <h2 className="font-display text-2xl font-bold text-white">
            Corridor Paused
          </h2>
          <p className="mt-2 text-xs text-slate-400">
            Catch your breath. The shadows wait outside your flashlight beam.
          </p>

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={onResume}
              className="flex h-11 items-center justify-center gap-2 bg-sky-500 px-5 text-sm font-semibold text-slate-950 hover:bg-sky-400"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Resume Game</span>
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="flex h-11 items-center justify-center gap-2 border border-slate-700 bg-[#121722] px-5 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Restart Level</span>
            </button>
            <button
              type="button"
              onClick={onOpenAudioSettings}
              className="flex h-11 items-center justify-center gap-2 border border-slate-700 bg-[#121722] px-5 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              <SlidersHorizontal className="h-4 w-4 text-sky-400" />
              <span>Audio Settings</span>
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="flex h-11 items-center justify-center border border-slate-800 px-5 text-sm font-medium text-slate-400 hover:text-white"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  // VICTORY OVERLAY
  if (screen === 'VICTORY') {
    const currentId = lastResult?.levelId ?? 1;
    const hasNextLevel = currentId < 3;
    const nextLevelId = currentId + 1;
    const nextLevelLabel =
      nextLevelId === 2
        ? 'Next Level · The Haunted Corridor'
        : 'Next Level · The Abandoned Hospital';

    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
        <div className="w-full max-w-md border border-sky-800/70 bg-[#090E16] p-7 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center border border-sky-500/40 bg-sky-500/10 text-sky-300">
            <Trophy className="h-6 w-6" />
          </div>
          <h2 className="font-display mt-4 text-2xl font-bold text-white">
            {currentId === 3 ? 'Escaped St. Jude Hospital' : 'Escaped the Corridor'}
          </h2>
          <p className="mt-2 text-xs text-slate-300">
            {lastResult?.levelName} cleared. You followed the true whispers to
            safety.
          </p>

          {lastResult && (
            <div className="mt-5 space-y-3 border-y border-slate-800 py-4 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <div className="text-slate-400">Clear Time</div>
                  <div className="font-mono-tabular mt-1 text-base font-semibold text-white">
                    {formatDuration(lastResult.elapsedTime)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Health Left</div>
                  <div className="font-mono-tabular mt-1 text-base font-semibold text-sky-300">
                    {lastResult.healthRemaining}/100
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Difficulty</div>
                  <div className="mt-1 text-sm font-semibold text-slate-200">
                    {formatDifficultyLabel(lastResult.difficulty)}
                    {lastResult.isNewGamePlus ? ' · NG+' : ''}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 border-t border-slate-800/70 pt-3">
                <div>
                  <div className="text-slate-400">Evidence</div>
                  <div className="font-mono-tabular mt-0.5 font-semibold text-violet-300">
                    {lastResult.evidenceCollectedIds?.length ?? 0}/{lastResult.evidenceTotal ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">UV Clues</div>
                  <div className="font-mono-tabular mt-0.5 font-semibold text-sky-300">
                    {lastResult.cluesDiscovered ?? 0}/{lastResult.totalClues ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Objectives</div>
                  <div className="font-mono-tabular mt-0.5 font-semibold text-emerald-300">
                    {lastResult.objectivesCompleted ?? 0}/{lastResult.objectivesTotal ?? 0}
                  </div>
                </div>
              </div>
              {lastResult.newlyUnlockedAchievements &&
                lastResult.newlyUnlockedAchievements.length > 0 && (
                  <div className="border-t border-slate-800/70 pt-3 text-left">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300 uppercase">
                      <Award className="h-3.5 w-3.5" />
                      <span>Achievement Unlocked</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {lastResult.newlyUnlockedAchievements.map((achId) => {
                        const ach = ACHIEVEMENT_CATALOG.find((a) => a.id === achId);
                        return (
                          <span
                            key={achId}
                            className="border border-amber-500/40 bg-amber-950/30 px-2 py-0.5 text-[11px] text-amber-200"
                          >
                            {ach?.title ?? achId}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3">
            {hasNextLevel && (
              <button
                type="button"
                onClick={() => onStartGame(nextLevelId)}
                className="flex h-11 items-center justify-center gap-2 bg-sky-500 px-5 text-sm font-semibold text-slate-950 hover:bg-sky-400"
              >
                <span>{nextLevelLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onRestart}
              className={`flex h-11 items-center justify-center gap-2 px-5 text-sm font-medium ${
                hasNextLevel
                  ? 'border border-slate-700 bg-[#121722] text-slate-200 hover:bg-slate-800'
                  : 'bg-sky-500 font-semibold text-slate-950 hover:bg-sky-400'
              }`}
            >
              <RotateCcw className="h-4 w-4" />
              <span>Play Again</span>
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="flex h-11 items-center justify-center border border-slate-800 px-5 text-sm font-medium text-slate-400 hover:text-white"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  // GAME OVER OVERLAY
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md border border-red-900/70 bg-[#120A0D] p-7 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center border border-red-500/40 bg-red-500/10 text-red-400">
          <Skull className="h-6 w-6" />
        </div>
        <h2 className="font-display mt-4 text-2xl font-bold text-white">
          Lost in the Dark
        </h2>
        <p className="mt-2 text-xs text-red-200/80">
          {lastResult?.reason ?? 'The haunted corridor claimed another soul.'}
        </p>

        {lastResult && (
          <div className="mt-5 border-y border-red-950/80 py-3 text-xs text-slate-300">
            <span>{lastResult.levelName}</span>
            <span className="mx-2 text-slate-600">·</span>
            <span>{formatDifficultyLabel(lastResult.difficulty)}</span>
            {lastResult.levelId === 3 &&
              typeof lastResult.totalCards === 'number' &&
              lastResult.totalCards > 0 && (
                <>
                  <span className="mx-2 text-slate-600">·</span>
                  <span className="font-mono-tabular">
                    Cards {lastResult.cardsCollected ?? 0}/{lastResult.totalCards}
                  </span>
                </>
              )}
            <span className="mx-2 text-slate-600">·</span>
            <span className="font-mono-tabular">
              Survived {formatDuration(lastResult.elapsedTime)}
            </span>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onRestart}
            className="flex h-11 items-center justify-center gap-2 bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-500"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Restart Level</span>
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="flex h-11 items-center justify-center border border-slate-800 px-5 text-sm font-medium text-slate-300 hover:text-white"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
