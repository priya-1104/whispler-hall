import {
  Archive,
  Award,
  CheckCircle2,
  Eye,
  FileText,
  Film,
  Home,
  RotateCcw,
  Skull,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import {
  ACHIEVEMENT_CATALOG,
  ENDING_CATALOG,
  ENDING_ORDER,
  formatDifficultyLabel,
} from '../game/endings';
import { LEVEL_METADATA } from '../game/levels';
import type { EndingId, LevelResult, SavedProgression } from '../game/types';

interface EndingSummaryScreenProps {
  endingId: EndingId;
  result: LevelResult;
  progression: SavedProgression;
  isNewEnding?: boolean;
  onReplayLevel: (levelId: number, overrideNgPlus?: boolean) => void;
  onReplayCinematic: () => void;
  onOpenArchive: () => void;
  onMainMenu: () => void;
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function EndingSummaryScreen({
  endingId,
  result,
  progression,
  isNewEnding = false,
  onReplayLevel,
  onReplayCinematic,
  onOpenArchive,
  onMainMenu,
}: EndingSummaryScreenProps) {
  const def = ENDING_CATALOG[endingId];
  const unlockedCount = progression.unlockedEndings.length;
  const totalEndings = ENDING_ORDER.length;

  const borderTone =
    def.tone === 'emerald'
      ? 'border-emerald-700/70'
      : def.tone === 'amber'
        ? 'border-amber-700/70'
        : def.tone === 'red'
          ? 'border-red-900/75'
          : 'border-sky-800/70';

  const iconTone =
    def.tone === 'emerald'
      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
      : def.tone === 'amber'
        ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
        : def.tone === 'red'
          ? 'border-red-500/50 bg-red-500/15 text-red-400'
          : 'border-sky-500/50 bg-sky-500/15 text-sky-300';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/90 p-4 backdrop-blur-md">
      <div className={`w-full max-w-2xl border ${borderTone} bg-[#080B12] p-6 sm:p-8`}>
        {/* Top Classification Banner */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className={`flex h-12 w-12 shrink-0 items-center justify-center border ${iconTone}`}>
              {endingId === 'BAD_ENDING' ? (
                <Skull className="h-6 w-6" />
              ) : endingId === 'TRUE_ENDING' ? (
                <Sparkles className="h-6 w-6" />
              ) : (
                <Trophy className="h-6 w-6" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tabular text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  {def.tag}
                </span>
                {isNewEnding && (
                  <span className="border border-amber-400/60 bg-amber-500/15 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-amber-200 uppercase">
                    Saved to Archive
                  </span>
                )}
              </div>
              <h2 className="font-display mt-0.5 text-2xl font-bold text-white sm:text-3xl">
                {def.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onReplayCinematic}
            className="flex h-9 items-center gap-1.5 border border-slate-700 bg-[#0E131E] px-3 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white"
          >
            <Film className="h-3.5 w-3.5 text-sky-400" />
            <span>Replay Scene</span>
          </button>
        </div>

        {/* Epilogue Description */}
        <p className="mt-4 border-l-2 border-slate-700 pl-3.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
          {result.reason ? `${result.reason} ` : ''}
          {def.epilogueSummary}
        </p>

        {/* Core Run Stats */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-y border-slate-800/90 py-4 text-xs sm:grid-cols-4">
          <div>
            <div className="text-slate-400">Sector</div>
            <div className="mt-1 font-semibold text-white truncate">
              Level {result.levelId}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Duration</div>
            <div className="font-mono-tabular mt-1 font-semibold text-white">
              {formatDuration(result.elapsedTime)}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Health Left</div>
            <div className="font-mono-tabular mt-1 font-semibold text-sky-300">
              {result.healthRemaining}/100
            </div>
          </div>
          <div>
            <div className="text-slate-400">Difficulty</div>
            <div className="mt-1 font-semibold text-slate-200">
              {formatDifficultyLabel(result.difficulty)}
              {result.isNewGamePlus ? ' · NG+' : ''}
            </div>
          </div>
        </div>

        {/* Investigation & Objective Breakdown */}
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="border border-slate-800 bg-[#0D111A] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-violet-300" />
                <span>Evidence</span>
              </span>
              <span className="font-mono-tabular font-semibold text-violet-300">
                {result.evidenceCollectedIds?.length ?? 0}/{result.evidenceTotal ?? 0}
              </span>
            </div>
            <div className="mt-2 space-y-1 text-[11px] text-slate-300">
              {result.evidenceTitles && result.evidenceTitles.length > 0 ? (
                result.evidenceTitles.map((title) => (
                  <div key={title} className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-violet-400" />
                    <span className="truncate">{title}</span>
                  </div>
                ))
              ) : (
                <div className="text-slate-500">No dossiers recovered</div>
              )}
            </div>
          </div>

          <div className="border border-slate-800 bg-[#0D111A] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Eye className="h-3.5 w-3.5 text-sky-300" />
                <span>UV Clues</span>
              </span>
              <span className="font-mono-tabular font-semibold text-sky-300">
                {result.cluesDiscovered ?? 0}/{result.totalClues ?? 0}
              </span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              {(result.cluesDiscovered ?? 0) > 0
                ? 'Ultraviolet markings and corridor warnings logged to your case archive.'
                : 'Sweep your flashlight beam over darkened stains to uncover UV clues.'}
            </p>
          </div>

          <div className="border border-slate-800 bg-[#0D111A] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Target className="h-3.5 w-3.5 text-emerald-300" />
                <span>Objectives</span>
              </span>
              <span className="font-mono-tabular font-semibold text-emerald-300">
                {result.objectivesCompleted ?? 0}/{result.objectivesTotal ?? 0}
              </span>
            </div>
            <div className="mt-2 space-y-1 text-[11px] text-slate-300">
              {result.completedObjectiveLabels && result.completedObjectiveLabels.length > 0 ? (
                result.completedObjectiveLabels.slice(0, 3).map((label) => (
                  <div key={label} className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                    <span className="truncate">{label}</span>
                  </div>
                ))
              ) : (
                <div className="text-slate-500">No stations solved</div>
              )}
              {result.completedObjectiveLabels &&
                result.completedObjectiveLabels.length > 3 && (
                  <div className="text-[10px] text-slate-400">
                    +{result.completedObjectiveLabels.length - 3} more completed
                  </div>
                )}
            </div>
          </div>
        </div>

        {/* Newly Unlocked Achievements Banner */}
        {result.newlyUnlockedAchievements &&
          result.newlyUnlockedAchievements.length > 0 && (
            <div className="mt-4 border border-amber-500/45 bg-amber-950/20 px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <Award className="h-4 w-4" />
                <span>Achievements Unlocked & Preserved</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {result.newlyUnlockedAchievements.map((achId) => {
                  const defAch = ACHIEVEMENT_CATALOG.find((a) => a.id === achId);
                  return (
                    <div
                      key={achId}
                      className="border border-amber-500/40 bg-[#120F07] px-2.5 py-1 text-[11px]"
                    >
                      <span className="font-semibold text-amber-200">
                        {defAch?.title ?? achId}
                      </span>
                      {defAch?.description && (
                        <span className="ml-1.5 text-slate-400">
                          — {defAch.description}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        {/* Unlocked Endings Progress Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#0B0F17] px-4 py-3">
          <div>
            <div className="text-xs font-semibold text-slate-200">
              Endings Unlocked:{' '}
              <span className="font-mono-tabular text-sky-300">
                {unlockedCount} / {totalEndings}
              </span>
              <span className="mx-2 text-slate-600">·</span>
              Achievements:{' '}
              <span className="font-mono-tabular text-amber-300">
                {progression.unlockedAchievements.length} / {ACHIEVEMENT_CATALOG.length}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              Campaign Evidence Saved: {progression.discoveredEvidenceIds.length} / 7 dossiers
              {progression.newGamePlusUnlocked ? ' · New Game+ Unlocked!' : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenArchive}
            className="flex h-9 items-center gap-1.5 border border-sky-500/50 bg-sky-950/35 px-3 text-xs font-medium text-sky-200 hover:bg-sky-900/50"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>Archive & Badges</span>
          </button>
        </div>

        {/* Replay Level Selector & Actions */}
        <div className="mt-5">
          <div className="mb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Replay Any Sector
          </div>
          <div className="grid grid-cols-3 gap-2">
            {LEVEL_METADATA.map((lvl) => (
              <button
                key={lvl.id}
                type="button"
                onClick={() => onReplayLevel(lvl.id)}
                className={`border px-3 py-2 text-left text-xs transition-colors ${
                  lvl.id === result.levelId
                    ? 'border-sky-400/70 bg-sky-950/30 text-white hover:bg-sky-900/40'
                    : 'border-slate-800 bg-[#0D111A] text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                <div className="font-semibold">Level {lvl.id}</div>
                <div className="truncate text-[10px] text-slate-400">{lvl.shortName}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onReplayLevel(result.levelId)}
            className="flex h-11 flex-1 items-center justify-center gap-2 bg-sky-500 px-5 text-sm font-semibold text-slate-950 hover:bg-sky-400"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Replay Level {result.levelId}</span>
          </button>
          {progression.newGamePlusUnlocked && !result.isNewGamePlus && (
            <button
              type="button"
              onClick={() => onReplayLevel(1, true)}
              className="flex h-11 items-center justify-center gap-2 border border-amber-400/75 bg-amber-950/35 px-5 text-sm font-semibold text-amber-200 hover:bg-amber-900/45"
            >
              <Sparkles className="h-4 w-4" />
              <span>Start New Game+</span>
            </button>
          )}
          <button
            type="button"
            onClick={onMainMenu}
            className="flex h-11 items-center justify-center gap-2 border border-slate-700 bg-[#101521] px-5 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            <Home className="h-4 w-4" />
            <span>Main Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
}
