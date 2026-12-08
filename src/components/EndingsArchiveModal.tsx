import {
  Award,
  CheckCircle2,
  FileText,
  Film,
  Lock,
  Play,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  ACHIEVEMENT_CATALOG,
  CAMPAIGN_EVIDENCE_CATALOG,
  ENDING_CATALOG,
  ENDING_ORDER,
} from '../game/endings';
import { LEVEL_METADATA } from '../game/levels';
import type { EndingId, SavedProgression } from '../game/types';

interface EndingsArchiveModalProps {
  progression: SavedProgression;
  onClose: () => void;
  onWatchEnding: (endingId: EndingId) => void;
  onReplayLevel: (levelId: number) => void;
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function EndingsArchiveModal({
  progression,
  onClose,
  onWatchEnding,
  onReplayLevel,
}: EndingsArchiveModalProps) {
  const unlockedCount = progression.unlockedEndings.length;
  const totalEndings = ENDING_ORDER.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col border border-slate-700 bg-[#0A0E15] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <div>
            <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-sky-400 uppercase">
              St. Jude Case Archive · Persistent Across NG+ & Difficulties
            </p>
            <h2 id="archive-modal-title" className="font-display mt-0.5 text-xl font-bold text-white">
              Endings ({unlockedCount}/{totalEndings}) · Achievements ({progression.unlockedAchievements.length}/{ACHIEVEMENT_CATALOG.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Archive"
            className="flex h-9 w-9 items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {/* Endings Grid */}
          <section>
            <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              4 Narrative Endings
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {ENDING_ORDER.map((id) => {
                const def = ENDING_CATALOG[id];
                const unlocked = progression.unlockedEndings.includes(id);
                return (
                  <div
                    key={id}
                    className={`flex flex-col justify-between border p-4 ${
                      unlocked
                        ? def.tone === 'emerald'
                          ? 'border-emerald-700/60 bg-emerald-950/15'
                          : def.tone === 'amber'
                            ? 'border-amber-700/60 bg-amber-950/15'
                            : def.tone === 'red'
                              ? 'border-red-800/60 bg-red-950/15'
                              : 'border-sky-700/60 bg-sky-950/15'
                        : 'border-slate-800 bg-[#0E121B]/70'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                          {def.tag}
                        </span>
                        {unlocked ? (
                          <Trophy className="h-4 w-4 text-sky-300" />
                        ) : (
                          <Lock className="h-4 w-4 text-slate-600" />
                        )}
                      </div>
                      <h4 className="font-display mt-1 text-base font-bold text-white">
                        {unlocked ? def.title : 'Locked Fate'}
                      </h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                        {unlocked ? def.epilogueSummary : `How to unlock: ${def.unlockHint}`}
                      </p>
                    </div>

                    {unlocked && (
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() => onWatchEnding(id)}
                          className="flex h-8 items-center gap-1.5 border border-sky-500/50 bg-sky-950/40 px-3 text-[11px] font-semibold text-sky-200 hover:bg-sky-900/60"
                        >
                          <Film className="h-3.5 w-3.5" />
                          <span>Replay Cinematic</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Collected Evidence Dossiers */}
          <section>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Collected Evidence Dossiers
              </h3>
              <span className="font-mono-tabular text-xs font-semibold text-violet-300">
                {progression.discoveredEvidenceIds.length} / {CAMPAIGN_EVIDENCE_CATALOG.length} Recovered
              </span>
            </div>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {CAMPAIGN_EVIDENCE_CATALOG.map((ev) => {
                const found = progression.discoveredEvidenceIds.includes(ev.id);
                return (
                  <div
                    key={ev.id}
                    className={`border p-3 ${
                      found
                        ? 'border-violet-700/50 bg-[#131126]/60'
                        : 'border-slate-800/80 bg-[#0D1018]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono-tabular text-slate-400">{ev.levelShort}</span>
                      {found ? (
                        <FileText className="h-3.5 w-3.5 text-violet-300" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 text-slate-600" />
                      )}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-white">
                      {found ? ev.title : 'Undiscovered File'}
                    </div>
                    <div className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      {found
                        ? ev.summary
                        : `Search ${ev.levelShort} corridors and rooms to recover this document.`}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Preserved Achievements */}
          <section>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Achievements (Preserved Across All Runs)
              </h3>
              {progression.newGamePlusUnlocked && (
                <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>New Game+ Unlocked</span>
                </span>
              )}
            </div>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {ACHIEVEMENT_CATALOG.map((ach) => {
                const earned = progression.unlockedAchievements.includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`flex items-start gap-3 border p-3 ${
                      earned
                        ? 'border-amber-600/50 bg-amber-950/15'
                        : 'border-slate-800/80 bg-[#0D1018]/60'
                    }`}
                  >
                    {earned ? (
                      <Award className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    ) : (
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
                    )}
                    <div>
                      <div className="text-xs font-semibold text-white">
                        {ach.title}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                        {ach.description}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Replay Levels & Best Times */}
          <section>
            <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Replay Sectors & Records
            </h3>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
              {LEVEL_METADATA.map((lvl) => {
                const cleared = progression.completedLevels.includes(lvl.id);
                const best = progression.bestTimes[lvl.id];
                return (
                  <div
                    key={lvl.id}
                    className="flex flex-col justify-between border border-slate-800 bg-[#0E121B] p-3.5"
                  >
                    <div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-white">Level {lvl.id}</span>
                        {cleared && (
                          <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                            <CheckCircle2 className="h-3 w-3" />
                            Cleared
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-300">{lvl.shortName}</div>
                      <div className="font-mono-tabular mt-1.5 text-[11px] text-slate-400">
                        {best !== undefined ? `Best: ${formatDuration(best)}` : 'No clear recorded'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onReplayLevel(lvl.id)}
                      className="mt-3 flex h-8 items-center justify-center gap-1.5 bg-sky-500 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Replay</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
