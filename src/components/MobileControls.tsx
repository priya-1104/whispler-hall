import { useRef, useState } from 'react';
import { ArrowDownToLine, DoorOpen, FlaskConical, Zap } from 'lucide-react';
import type { Vec2 } from '../game/types';

interface MobileControlsProps {
  onMoveVector: (vec: Vec2) => void;
  onInteract: () => void;
  onSprintChange?: (sprinting: boolean) => void;
  onToggleCrouch?: () => void;
  isCrouching?: boolean;
  onDropDecoy?: () => void;
  decoyCount?: number;
}

export function MobileControls({
  onMoveVector,
  onInteract,
  onSprintChange,
  onToggleCrouch,
  isCrouching = false,
  onDropDecoy,
  decoyCount = 0,
}: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knobOffset, setKnobOffset] = useState<Vec2>({ x: 0, y: 0 });
  const [activePointerId, setActivePointerId] = useState<number | null>(null);
  const [sprintHeld, setSprintHeld] = useState(false);

  const maxRadius = 42;

  const updateStick = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    setKnobOffset({ x: dx, y: dy });
    onMoveVector({
      x: dx / maxRadius,
      y: dy / maxRadius,
    });
  };

  const resetStick = () => {
    setActivePointerId(null);
    setKnobOffset({ x: 0, y: 0 });
    onMoveVector({ x: 0, y: 0 });
  };

  const releaseSprint = () => {
    setSprintHeld(false);
    onSprintChange?.(false);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between p-5 sm:p-7">
      {/* Virtual Analog D-Pad */}
      <div
        ref={padRef}
        role="application"
        aria-label="Movement Touch Pad"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setActivePointerId(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (activePointerId === e.pointerId) {
            resetStick();
          }
        }}
        onPointerCancel={resetStick}
        className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border border-slate-700/80 bg-[#0B0E14]/75 backdrop-blur-md"
      >
        {/* Crosshair guides */}
        <div className="pointer-events-none absolute inset-4 rounded-full border border-slate-800/80" />
        <div
          className="pointer-events-none h-11 w-11 rounded-full border border-sky-400/70 bg-slate-800/90 shadow-md transition-transform duration-75"
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        />
      </div>

      {/* Right Action Cluster: Drop Decoy, Toggle Crouch, Hold Sprint & Interact */}
      <div className="flex items-end gap-2.5">
        {onDropDecoy && (
          <button
            type="button"
            onClick={onDropDecoy}
            disabled={decoyCount <= 0}
            aria-label={`Throw Decoy Bottle (${decoyCount} left)`}
            className={`pointer-events-auto flex h-14 w-14 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-full border shadow-lg backdrop-blur-md transition-transform active:scale-95 ${
              decoyCount > 0
                ? 'border-amber-400/70 bg-[#1B1408]/85 text-amber-200'
                : 'border-slate-700/60 bg-[#0B0E14]/60 text-slate-600'
            }`}
          >
            <FlaskConical className="h-4 w-4" />
            <span className="font-mono-tabular text-[10px] font-semibold">
              Q ({decoyCount})
            </span>
          </button>
        )}

        {onToggleCrouch && (
          <button
            type="button"
            onClick={onToggleCrouch}
            aria-label={isCrouching ? 'Stand Up' : 'Toggle Crouch'}
            aria-pressed={isCrouching}
            className={`pointer-events-auto flex h-14 w-14 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-full border shadow-lg backdrop-blur-md transition-colors active:scale-95 ${
              isCrouching
                ? 'border-sky-400 bg-sky-950/90 text-sky-200'
                : 'border-slate-600/80 bg-[#0B0E14]/85 text-slate-200'
            }`}
          >
            <ArrowDownToLine className="h-4 w-4" />
            <span className="text-[10px] font-semibold">Crouch</span>
          </button>
        )}

        <button
          type="button"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setSprintHeld(true);
            onSprintChange?.(true);
          }}
          onPointerUp={releaseSprint}
          onPointerCancel={releaseSprint}
          onLostPointerCapture={releaseSprint}
          aria-label="Hold to Sprint"
          aria-pressed={sprintHeld}
          className={`pointer-events-auto flex h-14 w-14 touch-none flex-col items-center justify-center gap-0.5 rounded-full border shadow-lg backdrop-blur-md transition-colors ${
            sprintHeld
              ? 'border-cyan-300 bg-cyan-950/90 text-cyan-200 scale-95'
              : 'border-slate-600/80 bg-[#0B0E14]/85 text-slate-200'
          }`}
        >
          <Zap className="h-4 w-4" />
          <span className="text-[10px] font-semibold">Sprint</span>
        </button>

        <button
          type="button"
          onClick={onInteract}
          aria-label="Interact with door or object"
          className="pointer-events-auto flex h-16 w-16 touch-manipulation flex-col items-center justify-center gap-1 rounded-full border border-sky-500/60 bg-[#0B1520]/85 text-sky-200 shadow-lg backdrop-blur-md active:scale-95"
        >
          <DoorOpen className="h-5 w-5" />
          <span className="text-[11px] font-semibold">Open (E)</span>
        </button>
      </div>
    </div>
  );
}
