import { RotateCcw, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import type { AudioSettings } from '../game/types';

interface AudioSettingsModalProps {
  settings: AudioSettings;
  onUpdate: (partial: Partial<AudioSettings>) => void;
  onReset: () => void;
  onClose: () => void;
}

export function AudioSettingsModal({
  settings,
  onUpdate,
  onReset,
  onClose,
}: AudioSettingsModalProps) {
  const toggles: Array<{
    key: keyof Pick<
      AudioSettings,
      | 'musicEnabled'
      | 'whispersEnabled'
      | 'ambienceEnabled'
      | 'suddenEventsEnabled'
    >;
    label: string;
    description: string;
  }> = [
    {
      key: 'whispersEnabled',
      label: 'Directional Whispers',
      description: 'Spatial left/right audio cues guiding you toward exits',
    },
    {
      key: 'musicEnabled',
      label: 'Atmospheric Background Music',
      description: 'Evolving dark ambient drone and haunted minor score',
    },
    {
      key: 'ambienceEnabled',
      label: 'Storm Weather & Corridor Ambience',
      description: 'Heavy exterior rain, thunder, window wind drafts, dripping water, and distant steps',
    },
    {
      key: 'suddenEventsEnabled',
      label: 'Sudden Horror Audio Events',
      description: 'Sharp metallic slams, dissonant chords, and jump-scare shrieks',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="audio-settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg border border-slate-700 bg-[#0B0E15] p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-5 w-5 text-sky-400" />
            <h2
              id="audio-settings-title"
              className="font-display text-xl font-bold text-white"
            >
              Audio &amp; Horror Sound Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close audio settings"
            className="flex h-9 w-9 items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Master Mute Switch */}
        <div className="mt-5 flex items-center justify-between border border-slate-800 bg-[#101521] px-4 py-3">
          <div>
            <div className="text-sm font-semibold text-white">Master Audio</div>
            <div className="text-xs text-slate-400">
              Visual whisper ripples &amp; compass remain active when muted (M)
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUpdate({ muted: !settings.muted })}
            className={`flex h-9 items-center gap-2 border px-3.5 text-xs font-semibold transition-colors ${
              settings.muted
                ? 'border-red-500/60 bg-red-950/50 text-red-300'
                : 'border-sky-500/60 bg-sky-950/40 text-sky-300'
            }`}
          >
            {settings.muted ? (
              <>
                <VolumeX className="h-4 w-4" />
                <span>Muted</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" />
                <span>Enabled</span>
              </>
            )}
          </button>
        </div>

        {/* Volume Sliders */}
        <div className="mt-5 space-y-4">
          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="master-vol" className="font-medium text-slate-200">
                Master Volume
              </label>
              <span className="font-mono-tabular text-sky-300">
                {Math.round(settings.masterVolume * 100)}%
              </span>
            </div>
            <input
              id="master-vol"
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.masterVolume * 100)}
              onChange={(e) =>
                onUpdate({ masterVolume: Number(e.target.value) / 100 })
              }
              className="mt-1.5 h-1.5 w-full cursor-pointer accent-sky-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="music-vol" className="font-medium text-slate-200">
                Atmospheric Music Volume
              </label>
              <span className="font-mono-tabular text-sky-300">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <input
              id="music-vol"
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.musicVolume * 100)}
              onChange={(e) =>
                onUpdate({ musicVolume: Number(e.target.value) / 100 })
              }
              className="mt-1.5 h-1.5 w-full cursor-pointer accent-sky-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="sfx-vol" className="font-medium text-slate-200">
                SFX, Whispers &amp; Proximity Volume
              </label>
              <span className="font-mono-tabular text-sky-300">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <input
              id="sfx-vol"
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.sfxVolume * 100)}
              onChange={(e) =>
                onUpdate({ sfxVolume: Number(e.target.value) / 100 })
              }
              className="mt-1.5 h-1.5 w-full cursor-pointer accent-sky-400"
            />
          </div>
        </div>

        {/* Category Disables */}
        <div className="mt-5 space-y-2 border-t border-slate-800 pt-4">
          {toggles.map((item) => {
            const enabled = settings[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 border border-slate-800/80 bg-[#0F131D] px-3.5 py-2.5"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-100">
                    {item.label}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {item.description}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdate({ [item.key]: !enabled })}
                  className={`h-8 min-w-[60px] border px-2.5 text-xs font-semibold transition-colors ${
                    enabled
                      ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {enabled ? 'On' : 'Off'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onReset}
            className="flex h-10 items-center gap-1.5 border border-slate-700 px-3.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-10 bg-sky-500 px-5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
