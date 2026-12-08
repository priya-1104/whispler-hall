import { useEffect, useRef, useState } from 'react';
import { ArrowRight, FastForward, Film } from 'lucide-react';
import { ENDING_CATALOG } from '../game/endings';
import type { EndingId } from '../game/types';

interface EndingCinematicProps {
  endingId: EndingId;
  isNewEnding?: boolean;
  onComplete: () => void;
  onPlayCue?: (endingId: EndingId) => void;
}

export function EndingCinematic({
  endingId,
  isNewEnding = false,
  onComplete,
  onPlayCue,
}: EndingCinematicProps) {
  const def = ENDING_CATALOG[endingId];
  const [sceneIndex, setSceneIndex] = useState(0);
  const [fadeKey, setFadeKey] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const scene = def.scenes[sceneIndex] ?? def.scenes[0];
  const isLastScene = sceneIndex >= def.scenes.length - 1;

  // Trigger audio cue when cinematic starts or changes tone
  useEffect(() => {
    onPlayCue?.(endingId);
  }, [endingId, onPlayCue]);

  // Keyboard navigation (Space/Enter advances, Esc skips)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') {
        e.preventDefault();
        if (sceneIndex < def.scenes.length - 1) {
          setSceneIndex((prev) => prev + 1);
          setFadeKey((k) => k + 1);
        } else {
          onComplete();
        }
      } else if (e.code === 'Escape') {
        e.preventDefault();
        onComplete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sceneIndex, def.scenes.length, onComplete]);

  // Procedural atmospheric Canvas backdrop tailored to each Ending & scene
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let start = performance.now();

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const w = canvas.width;
      const h = canvas.height;

      // Sky / void gradient per ending tone
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      if (endingId === 'TRUE_ENDING') {
        bgGrad.addColorStop(0, sceneIndex === 0 ? '#071422' : '#0d2538');
        bgGrad.addColorStop(0.65, sceneIndex === 2 ? '#163d4f' : '#0d1b2a');
        bgGrad.addColorStop(1, '#060a10');
      } else if (endingId === 'SECRET_ESCAPE') {
        bgGrad.addColorStop(0, '#07090d');
        bgGrad.addColorStop(0.55, '#13110c');
        bgGrad.addColorStop(1, '#050608');
      } else if (endingId === 'BAD_ENDING') {
        bgGrad.addColorStop(0, '#090306');
        bgGrad.addColorStop(0.6, '#14060a');
        bgGrad.addColorStop(1, '#040204');
      } else {
        bgGrad.addColorStop(0, '#050811');
        bgGrad.addColorStop(0.6, '#0a1220');
        bgGrad.addColorStop(1, '#04060a');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Visual motifs per ending
      if (endingId === 'NORMAL_ESCAPE') {
        // Distant hospital silhouette + rain streaks + occasional storm flash
        const lightning = Math.sin(t * 2.1) > 0.96 ? 0.25 : 0;
        if (lightning > 0) {
          ctx.fillStyle = `rgba(186, 230, 253, ${lightning})`;
          ctx.fillRect(0, 0, w, h);
        }

        // Hospital building silhouette on horizon
        const buildingW = Math.min(540, w * 0.56);
        const bx = (w - buildingW) / 2;
        const by = h * 0.36;
        ctx.fillStyle = '#04060b';
        ctx.fillRect(bx, by, buildingW, h * 0.28);
        ctx.fillRect(bx + buildingW * 0.36, by - 36, buildingW * 0.28, 36);
        // Darkened / few flickering windows
        for (let i = 0; i < 8; i++) {
          ctx.fillStyle =
            i === 2 && Math.sin(t * 9) > 0.3
              ? 'rgba(248, 113, 113, 0.35)'
              : 'rgba(148, 163, 184, 0.08)';
          ctx.fillRect(bx + 26 + i * (buildingW / 9), by + 26, 22, 32);
        }

        // Diagonal storm rain
        ctx.strokeStyle = 'rgba(148, 197, 255, 0.24)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < 95; i++) {
          const rx = ((i * 97 + t * 240) % (w + 140)) - 70;
          const ry = ((i * 73 + t * 620) % (h + 80)) - 40;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 10, ry + 26);
        }
        ctx.stroke();
      } else if (endingId === 'SECRET_ESCAPE') {
        // Sub-level concrete arch & swinging amber utility lights
        ctx.save();
        for (let ring = 0; ring < 6; ring++) {
          const scale = 0.25 + ((ring * 0.16 + t * 0.08) % 0.9);
          const rw = w * scale;
          const rh = h * scale * 0.85;
          ctx.strokeStyle = `rgba(245, 158, 11, ${0.14 * (1 - scale * 0.65)})`;
          ctx.lineWidth = 2;
          ctx.strokeRect((w - rw) / 2, (h - rh) / 2 - 20, rw, rh);
        }
        const sway = Math.sin(t * 2.2) * 28;
        const lampGlow = ctx.createRadialGradient(
          w / 2 + sway,
          h * 0.28,
          8,
          w / 2 + sway,
          h * 0.28,
          w * 0.36
        );
        lampGlow.addColorStop(0, 'rgba(251, 191, 36, 0.26)');
        lampGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = lampGlow;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      } else if (endingId === 'BAD_ENDING') {
        // Sputtering floor flashlight cone + drifting shadow eyes closing in
        const flicker = Math.sin(t * 14) > 0.1 ? 0.55 + 0.45 * Math.sin(t * 3.1) : 0.15;
        const beamAlpha = Math.max(0.05, flicker * (1 - sceneIndex * 0.28));
        const cx = w * 0.5;
        const cy = h * 0.52;
        const beamGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.min(w, h) * 0.42);
        beamGrad.addColorStop(0, `rgba(253, 230, 138, ${0.24 * beamAlpha})`);
        beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(0, 0, w, h);

        // Looming crimson eyes in darkness
        const eyeSpread = 52 - sceneIndex * 8;
        const eyeY = h * 0.38 + Math.sin(t * 1.4) * 6;
        const eyeAlpha = 0.35 + sceneIndex * 0.25;
        ctx.fillStyle = `rgba(248, 113, 113, ${eyeAlpha})`;
        ctx.beginPath();
        ctx.arc(w / 2 - eyeSpread / 2, eyeY, 5.5, 0, Math.PI * 2);
        ctx.arc(w / 2 + eyeSpread / 2, eyeY, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // TRUE ENDING: Golden-cyan dawn rays breaking cleanly over horizon
        const dawnGlow = ctx.createRadialGradient(
          w * 0.5,
          h * 0.42,
          20,
          w * 0.5,
          h * 0.42,
          Math.max(w, h) * 0.65
        );
        dawnGlow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
        dawnGlow.addColorStop(0.45, 'rgba(16, 185, 129, 0.12)');
        dawnGlow.addColorStop(1, 'rgba(5, 8, 14, 0)');
        ctx.fillStyle = dawnGlow;
        ctx.fillRect(0, 0, w, h);

        // Rising serene dust/light motes
        ctx.fillStyle = 'rgba(167, 243, 208, 0.35)';
        for (let i = 0; i < 42; i++) {
          const px = ((i * 173 + t * 18) % w);
          const py = h - ((i * 119 + t * 28) % h);
          ctx.beginPath();
          ctx.arc(px, py, 1.8 + (i % 3) * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Film-style dark letterbox bars & edge vignette
      ctx.fillStyle = 'rgba(2, 4, 8, 0.85)';
      const barH = Math.max(48, h * 0.09);
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [endingId, sceneIndex]);

  const badgeTone =
    def.tone === 'emerald'
      ? 'border-emerald-500/60 bg-emerald-950/50 text-emerald-300'
      : def.tone === 'amber'
        ? 'border-amber-500/60 bg-amber-950/50 text-amber-300'
        : def.tone === 'red'
          ? 'border-red-500/60 bg-red-950/50 text-red-300'
          : 'border-sky-500/60 bg-sky-950/50 text-sky-300';

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#050609] select-none">
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 h-full w-full" />

      {/* Top Cinematic Letterbox Header */}
      <header className="relative z-10 flex items-center justify-between px-6 py-4 sm:px-10">
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 border px-3 py-1 font-mono-tabular text-[11px] font-semibold uppercase ${badgeTone}`}
          >
            <Film className="h-3.5 w-3.5" />
            <span>{def.tag}</span>
          </span>
          {isNewEnding && (
            <span className="border border-amber-400/70 bg-amber-500/15 px-2.5 py-1 font-mono-tabular text-[10px] font-bold tracking-wider text-amber-200 uppercase">
              New Ending Unlocked
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onComplete}
          className="flex h-9 items-center gap-1.5 border border-slate-700/80 bg-[#0B0E14]/85 px-3.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
        >
          <FastForward className="h-3.5 w-3.5" />
          <span>Skip Cinematic</span>
        </button>
      </header>

      {/* Center Story Beat Presentation */}
      <main
        key={fadeKey}
        className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 text-center"
      >
        <div className="font-mono-tabular text-xs tracking-widest text-slate-400 uppercase">
          {scene.timestamp} · {scene.location}
        </div>
        <h1 className="font-display mt-3 text-3xl font-bold tracking-wide text-white sm:text-5xl">
          {def.title}
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-relaxed font-medium text-slate-100 sm:text-xl">
          “{scene.caption}”
        </p>
        <p className="mt-3 max-w-xl text-xs leading-relaxed text-slate-300/90 sm:text-sm">
          {scene.subtext}
        </p>
      </main>

      {/* Bottom Cinematic Stepper */}
      <footer className="relative z-10 flex items-center justify-between gap-4 px-6 py-4 sm:px-10">
        <div className="flex items-center gap-2">
          {def.scenes.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setSceneIndex(idx);
                setFadeKey((k) => k + 1);
              }}
              aria-label={`Scene ${idx + 1}`}
              className={`h-1.5 transition-all ${
                idx === sceneIndex
                  ? 'w-10 bg-sky-400'
                  : idx < sceneIndex
                    ? 'w-5 bg-slate-500'
                    : 'w-5 bg-slate-800'
              }`}
            />
          ))}
          <span className="ml-2 font-mono-tabular text-xs text-slate-400">
            Scene {sceneIndex + 1} / {def.scenes.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isLastScene) {
              setSceneIndex((prev) => prev + 1);
              setFadeKey((k) => k + 1);
            } else {
              onComplete();
            }
          }}
          className="flex h-10 items-center gap-2 bg-sky-500 px-5 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400"
        >
          <span>{isLastScene ? 'View Ending Summary' : 'Continue'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </footer>
    </div>
  );
}
