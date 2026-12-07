import { useState } from 'react';
import { Power, X, Zap } from 'lucide-react';

interface ElectricityPuzzleModalProps {
  onSolve: () => void;
  onCancel: () => void;
  onSwitchSound: () => void;
}

const RELAYS = [
  { id: 'ward', label: 'Ward Wing Relay', volts: 40 },
  { id: 'theatre', label: 'Theatre Auxiliary', volts: 60 },
  { id: 'corridor', label: 'Corridor Main Bus', volts: 80 },
  { id: 'exit', label: 'Emergency Exit Grid', volts: 100 },
] as const;

const TARGET_VOLTS = 220;

export function ElectricityPuzzleModal({
  onSolve,
  onCancel,
  onSwitchSound,
}: ElectricityPuzzleModalProps) {
  const [active, setActive] = useState<Record<string, boolean>>({
    ward: false,
    theatre: true,
    corridor: false,
    exit: false,
  });

  const currentVolts = RELAYS.reduce(
    (sum, r) => (active[r.id] ? sum + r.volts : sum),
    0
  );
  const isBalanced = currentVolts === TARGET_VOLTS;
  const isOverload = currentVolts > TARGET_VOLTS;

  const toggleRelay = (id: string) => {
    onSwitchSound();
    setActive((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="breaker-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md border border-slate-700 bg-[#0A0E15] p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium tracking-wider text-amber-400 uppercase">
              St. Jude Emergency Generator
            </p>
            <h2 id="breaker-title" className="font-display mt-1 text-xl font-bold text-white">
              Hospital Breaker Panel
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close breaker panel"
            className="flex h-9 w-9 items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-xs text-slate-300">
          Route exactly <span className="font-mono-tabular font-semibold text-sky-300">220V</span>{' '}
          without overloading the circuit to unlock the Emergency Hospital Exit.
        </p>

        {/* Voltage Readout */}
        <div className="mt-4 flex items-center justify-between border border-slate-800 bg-[#06090F] px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Zap
              className={`h-4 w-4 ${
                isBalanced
                  ? 'text-emerald-400'
                  : isOverload
                    ? 'text-red-400'
                    : 'text-amber-400'
              }`}
            />
            <span>Bus Voltage</span>
          </div>
          <span
            className={`font-mono-tabular text-base font-semibold ${
              isBalanced
                ? 'text-emerald-400'
                : isOverload
                  ? 'text-red-400'
                  : 'text-amber-300'
            }`}
          >
            {currentVolts} / {TARGET_VOLTS} V
          </span>
        </div>

        {/* Relay Switches */}
        <div className="mt-4 space-y-2.5">
          {RELAYS.map((relay) => {
            const on = Boolean(active[relay.id]);
            return (
              <button
                key={relay.id}
                type="button"
                onClick={() => toggleRelay(relay.id)}
                className={`flex w-full items-center justify-between border px-4 py-3 text-left transition-colors ${
                  on
                    ? 'border-sky-500/70 bg-[#0F1B2B] text-white'
                    : 'border-slate-800 bg-[#0D1119] text-slate-300 hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="text-xs font-semibold">{relay.label}</div>
                  <div className="font-mono-tabular text-[11px] text-slate-400">
                    +{relay.volts}V Load
                  </div>
                </div>
                <span
                  className={`font-mono-tabular text-xs font-semibold ${
                    on ? 'text-sky-300' : 'text-slate-500'
                  }`}
                >
                  {on ? 'ON' : 'OFF'}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 border border-slate-700 px-4 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Step Back
          </button>
          <button
            type="button"
            disabled={!isBalanced}
            onClick={onSolve}
            className={`flex h-10 items-center gap-2 px-5 text-xs font-semibold transition-colors ${
              isBalanced
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'cursor-not-allowed bg-slate-800 text-slate-500'
            }`}
          >
            <Power className="h-4 w-4" />
            <span>Activate Emergency Power</span>
          </button>
        </div>
      </div>
    </div>
  );
}
