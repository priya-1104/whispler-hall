import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  KeyRound,
  Lightbulb,
  Lock,
  Power,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import type {
  DifficultyMode,
  ElectricalGridState,
  HospitalWingId,
  PuzzleModalContext,
  PuzzleStation,
  WingPowerStatus,
} from '../game/types';

export type { PuzzleModalContext };

interface PuzzleModalProps {
  station: PuzzleStation;
  context: PuzzleModalContext;
  difficulty: DifficultyMode;
  onSolve: (
    stationId: string,
    extra?: { terminalAction?: string; electricalGrid?: ElectricalGridState }
  ) => void;
  onUpdatePowerGrid?: (grid: ElectricalGridState, isFault?: boolean) => void;
  onCancel: () => void;
  onBeep: (isError?: boolean) => void;
  onSolvedAudio: () => void;
}

const HOSPITAL_WINGS: Array<{
  id: HospitalWingId;
  name: string;
  areas: string;
  amps: number;
}> = [
  { id: 'NORTH_WARDS', name: 'North Wards', areas: 'Elevators · Rm 101 · Rm 102', amps: 35 },
  { id: 'OPERATING_THEATRE', name: 'Surgical Theatre', areas: 'Operation Wing · Console', amps: 45 },
  { id: 'SOUTH_ICU', name: 'South Wing', areas: 'Reception · ICU 103 · Gen', amps: 40 },
  { id: 'CENTRAL_EXIT', name: 'Central & Exit', areas: 'Main Hall · Emergency Seal', amps: 50 },
];

const BACKUP_MAX_AMPS = 95;
const MAIN_MAX_AMPS = 200;

function computeWingStatuses(
  mainBusOn: boolean,
  circuitBalanced: boolean,
  backupActive: boolean,
  backupCharge: number,
  wingSwitches: Record<HospitalWingId, boolean>,
  wingTripped: Record<HospitalWingId, boolean>
): Record<HospitalWingId, WingPowerStatus> {
  const result = {} as Record<HospitalWingId, WingPowerStatus>;
  const hasMain = mainBusOn && circuitBalanced;
  const hasBackup = backupActive && backupCharge > 0.5;

  for (const w of HOSPITAL_WINGS) {
    if (wingTripped[w.id]) {
      result[w.id] = 'TRIPPED';
    } else if (!wingSwitches[w.id]) {
      result[w.id] = 'OFFLINE';
    } else if (hasMain) {
      result[w.id] = 'ACTIVE';
    } else if (hasBackup) {
      result[w.id] = 'BACKUP';
    } else {
      result[w.id] = 'OFFLINE';
    }
  }
  return result;
}

// ==================== CIRCUIT GRID DEFINITIONS ====================

type Dir = 'N' | 'E' | 'S' | 'W';
type TileShape = 'straight' | 'corner' | 'tee';

interface CircuitTileSpec {
  shape: TileShape;
  rot: number; // 0..3 clockwise 90deg steps
  targetRot: number;
  onSolutionPath: boolean;
  dropVolts?: number;
  label?: string;
}

const OPPOSITE: Record<Dir, Dir> = { N: 'S', S: 'N', E: 'W', W: 'E' };
const DIR_DELTA: Record<Dir, { dr: number; dc: number }> = {
  N: { dr: -1, dc: 0 },
  E: { dr: 0, dc: 1 },
  S: { dr: 1, dc: 0 },
  W: { dr: 0, dc: -1 },
};

function getTilePorts(shape: TileShape, rot: number): Dir[] {
  const r = ((rot % 4) + 4) % 4;
  if (shape === 'straight') {
    return r % 2 === 0 ? ['W', 'E'] : ['N', 'S'];
  }
  if (shape === 'corner') {
    if (r === 0) return ['N', 'E'];
    if (r === 1) return ['E', 'S'];
    if (r === 2) return ['S', 'W'];
    return ['W', 'N'];
  }
  // tee
  if (r === 0) return ['W', 'N', 'E'];
  if (r === 1) return ['N', 'E', 'S'];
  if (r === 2) return ['E', 'S', 'W'];
  return ['S', 'W', 'N'];
}

// Verified 4x4 grid: Source enters (0,0) from West at 240V -> exits (3,3) East.
// Solution path: (0,0) -> (0,1) -> (1,1) -> (1,2)[-20V] -> (2,2) -> (2,3) -> (3,3) => 220V!
const INITIAL_CIRCUIT_GRID: CircuitTileSpec[] = [
  // Row 0
  { shape: 'straight', rot: 1, targetRot: 0, onSolutionPath: true }, // (0,0) W-E
  { shape: 'corner', rot: 0, targetRot: 2, onSolutionPath: true }, // (0,1) S-W
  { shape: 'tee', rot: 1, targetRot: 1, onSolutionPath: false, dropVolts: 30, label: '-30V' },
  { shape: 'corner', rot: 2, targetRot: 2, onSolutionPath: false },
  // Row 1
  { shape: 'corner', rot: 1, targetRot: 1, onSolutionPath: false },
  { shape: 'corner', rot: 2, targetRot: 0, onSolutionPath: true }, // (1,1) N-E
  { shape: 'corner', rot: 1, targetRot: 2, onSolutionPath: true, dropVolts: 20, label: '-20V' }, // (1,2) S-W
  { shape: 'straight', rot: 1, targetRot: 1, onSolutionPath: false },
  // Row 2
  { shape: 'tee', rot: 0, targetRot: 0, onSolutionPath: false },
  { shape: 'straight', rot: 0, targetRot: 0, onSolutionPath: false, dropVolts: 40, label: '-40V' },
  { shape: 'corner', rot: 3, targetRot: 0, onSolutionPath: true }, // (2,2) N-E
  { shape: 'corner', rot: 0, targetRot: 2, onSolutionPath: true }, // (2,3) S-W
  // Row 3
  { shape: 'corner', rot: 0, targetRot: 0, onSolutionPath: false },
  { shape: 'straight', rot: 0, targetRot: 0, onSolutionPath: false },
  { shape: 'tee', rot: 2, targetRot: 2, onSolutionPath: false },
  { shape: 'corner', rot: 1, targetRot: 0, onSolutionPath: true }, // (3,3) N-E
];

// ==================== SYMBOL DEFINITIONS ====================

const GLYPH_LIST = [
  { id: 'moon', label: 'Crescent Moon' },
  { id: 'eye', label: 'All-Seeing Eye' },
  { id: 'bio', label: 'Biohazard' },
  { id: 'spiral', label: 'Spiral' },
  { id: 'scalpel', label: 'Crossed Blades' },
  { id: 'hex', label: 'Hex Seal' },
] as const;

function GlyphIcon({ id, className = 'h-6 w-6' }: { id: string; className?: string }) {
  switch (id) {
    case 'moon':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" />
        </svg>
      );
    case 'eye':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6Z" />
          <circle cx="12" cy="12" r="2.7" />
        </svg>
      );
    case 'bio':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <circle cx="12" cy="12" r="2.2" />
          <circle cx="12" cy="6.5" r="3.2" />
          <circle cx="7.2" cy="15" r="3.2" />
          <circle cx="16.8" cy="15" r="3.2" />
        </svg>
      );
    case 'spiral':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M12 12c0-1.1.9-2 2-2 1.7 0 3 1.3 3 3 0 2.8-2.2 5-5 5-3.9 0-7-3.1-7-7 0-5 4-9 9-9" />
        </svg>
      );
    case 'scalpel':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M4 20 19 5M14 4l6 6M5 5l14 14" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      );
  }
}

export function PuzzleModal({
  station,
  context,
  difficulty,
  onSolve,
  onUpdatePowerGrid,
  onCancel,
  onBeep,
  onSolvedAudio,
}: PuzzleModalProps) {
  const maxAllowedHints =
    difficulty === 'NIGHTMARE'
      ? 0
      : difficulty === 'HARD'
        ? Math.min(1, station.hints.length)
        : station.hints.length;
  const allowCircuitHighlight =
    difficulty === 'EASY' || difficulty === 'NORMAL';

  const [hintStep, setHintStep] = useState<number>(() =>
    difficulty === 'EASY' && maxAllowedHints > 0 ? 1 : 0
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completed, setCompleted] = useState<boolean>(false);

  // Keypad state
  const [pinInput, setPinInput] = useState<string>('');

  // Combination dial state
  const [dials, setDials] = useState<number[]>([0, 0, 0]);

  // Symbol sequence state
  const [symbolSeq, setSymbolSeq] = useState<string[]>([]);

  // Circuit & Wing Distribution state
  const [circuitRots, setCircuitRots] = useState<number[]>(() =>
    context.electricalGrid?.circuitBalanced
      ? INITIAL_CIRCUIT_GRID.map((t) => t.targetRot)
      : INITIAL_CIRCUIT_GRID.map((t) => t.rot)
  );
  const [highlightedCell, setHighlightedCell] = useState<number | null>(null);
  const [mainBusOn, setMainBusOn] = useState<boolean>(
    () => context.electricalGrid?.mainBusOn ?? false
  );
  const [backupActive, setBackupActive] = useState<boolean>(
    () => context.electricalGrid?.backupActive ?? false
  );
  const [wingSwitches, setWingSwitches] = useState<Record<HospitalWingId, boolean>>(
    () =>
      context.electricalGrid?.wingSwitches ?? {
        NORTH_WARDS: false,
        OPERATING_THEATRE: false,
        SOUTH_ICU: true,
        CENTRAL_EXIT: true,
      }
  );
  const [wingTripped, setWingTripped] = useState<Record<HospitalWingId, boolean>>(
    () =>
      context.electricalGrid?.wingTripped ?? {
        NORTH_WARDS: true,
        OPERATING_THEATRE: false,
        SOUTH_ICU: false,
        CENTRAL_EXIT: false,
      }
  );
  const [panelFaultLabel, setPanelFaultLabel] = useState<string | null>(
    () => context.electricalGrid?.activeFailureLabel ?? null
  );

  // Terminal state
  const [terminalLog, setTerminalLog] = useState<string[]>(() => {
    if (station.id === 'l2-terminal-east') {
      return [
        'ST. JUDE SECURITY NODE // EAST CORRIDOR',
        'STATUS: CONTAINMENT LOCK ACTIVE · LIGHTS UNSTABLE',
        'TYPE OR CLICK A DIAGNOSTIC COMMAND BELOW.',
      ];
    }
    if (station.id === 'l3-theatre-terminal') {
      return [
        'SURGICAL WING CONSOLE // THEATRE AUTH REQUIRED',
        'CARD SLOT: [SURGICAL WING CARD - LOCKED]',
        'RUN "CHART" FOR PATIENT AUTHORIZATION REFERENCE.',
      ];
    }
    return [
      'ST. JUDE NURSE TERMINAL // RECEPTION ARCHIVE',
      'MEDKIT DISPENSER: READY (+30 HP)',
      'SELECT A LOG OR RUN "UNLOCK_MEDKIT".',
    ];
  });
  const [terminalInput, setTerminalInput] = useState<string>('');
  const [terminalActionTaken, setTerminalActionTaken] = useState<string | undefined>(undefined);

  // Key & Card state
  const [slottedCards, setSlottedCards] = useState<string[]>([]);

  const completePuzzle = (extra?: {
    terminalAction?: string;
    electricalGrid?: ElectricalGridState;
  }) => {
    if (completed) return;
    setErrorMsg(null);
    setCompleted(true);
    onSolvedAudio();
    window.setTimeout(() => {
      onSolve(station.id, extra);
    }, 850);
  };

  // Evaluate live electrical circuit BFS path from (0,0) West inlet
  const circuitEvaluation = useMemo(() => {
    const powered = new Set<number>();
    const voltsAt = new Map<number, number>();
    const queue: Array<{ idx: number; volts: number }> = [];

    const startPorts = getTilePorts(INITIAL_CIRCUIT_GRID[0].shape, circuitRots[0]);
    if (startPorts.includes('W')) {
      const startDrop = INITIAL_CIRCUIT_GRID[0].dropVolts ?? 0;
      powered.add(0);
      voltsAt.set(0, 240 - startDrop);
      queue.push({ idx: 0, volts: 240 - startDrop });
    }

    while (queue.length > 0) {
      const cur = queue.shift()!;
      const r = Math.floor(cur.idx / 4);
      const c = cur.idx % 4;
      const ports = getTilePorts(
        INITIAL_CIRCUIT_GRID[cur.idx].shape,
        circuitRots[cur.idx]
      );

      for (const dir of ports) {
        const { dr, dc } = DIR_DELTA[dir];
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= 4 || nc < 0 || nc >= 4) continue;
        const nIdx = nr * 4 + nc;
        if (powered.has(nIdx)) continue;
        const nPorts = getTilePorts(
          INITIAL_CIRCUIT_GRID[nIdx].shape,
          circuitRots[nIdx]
        );
        if (nPorts.includes(OPPOSITE[dir])) {
          const drop = INITIAL_CIRCUIT_GRID[nIdx].dropVolts ?? 0;
          const nextV = cur.volts - drop;
          powered.add(nIdx);
          voltsAt.set(nIdx, nextV);
          queue.push({ idx: nIdx, volts: nextV });
        }
      }
    }

    const exitConnected =
      powered.has(15) &&
      getTilePorts(INITIAL_CIRCUIT_GRID[15].shape, circuitRots[15]).includes('E');
    const outputVolts = exitConnected ? (voltsAt.get(15) ?? 0) : 0;
    const isBalanced = exitConnected && outputVolts === 220;

    return { powered, exitConnected, outputVolts, isBalanced };
  }, [circuitRots]);

  const backupCharge = context.electricalGrid?.backupCharge ?? 100;

  const wingStatuses = useMemo(
    () =>
      computeWingStatuses(
        mainBusOn,
        circuitEvaluation.isBalanced,
        backupActive,
        backupCharge,
        wingSwitches,
        wingTripped
      ),
    [
      mainBusOn,
      circuitEvaluation.isBalanced,
      backupActive,
      backupCharge,
      wingSwitches,
      wingTripped,
    ]
  );

  const activeAmps = useMemo(() => {
    return HOSPITAL_WINGS.reduce((sum, w) => {
      const st = wingStatuses[w.id];
      return st === 'ACTIVE' || st === 'BACKUP' ? sum + w.amps : sum;
    }, 0);
  }, [wingStatuses]);

  const anyWingTripped = HOSPITAL_WINGS.some((w) => wingTripped[w.id]);
  const allWingsActive220 = HOSPITAL_WINGS.every(
    (w) => wingStatuses[w.id] === 'ACTIVE'
  );
  const canRestoreFull220 =
    circuitEvaluation.isBalanced &&
    mainBusOn &&
    !anyWingTripped &&
    allWingsActive220;

  const buildSnapshotGrid = (
    nextMain: boolean,
    nextBalanced: boolean,
    nextBackup: boolean,
    nextSwitches: Record<HospitalWingId, boolean>,
    nextTripped: Record<HospitalWingId, boolean>,
    nextFault: string | null
  ): ElectricalGridState => ({
    mainBusOn: nextMain,
    circuitBalanced: nextBalanced,
    backupActive: nextBackup,
    backupCharge,
    activeFailureLabel: nextFault,
    wings: computeWingStatuses(
      nextMain,
      nextBalanced,
      nextBackup,
      backupCharge,
      nextSwitches,
      nextTripped
    ),
    wingSwitches: nextSwitches,
    wingTripped: nextTripped,
  });

  const syncGridLive = (
    nextMain: boolean,
    nextBalanced: boolean,
    nextBackup: boolean,
    nextSwitches: Record<HospitalWingId, boolean>,
    nextTripped: Record<HospitalWingId, boolean>,
    nextFault: string | null,
    isFault = false
  ) => {
    onUpdatePowerGrid?.(
      buildSnapshotGrid(
        nextMain,
        nextBalanced,
        nextBackup,
        nextSwitches,
        nextTripped,
        nextFault
      ),
      isFault
    );
  };

  // Keyboard support for keypad
  useEffect(() => {
    if (station.type !== 'keypad' || completed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        if (pinInput.length < station.code.length) {
          onBeep(false);
          setErrorMsg(null);
          setPinInput((p) => p + e.key);
        }
      } else if (e.key === 'Backspace') {
        onBeep(false);
        setPinInput((p) => p.slice(0, -1));
      } else if (e.key === 'Enter') {
        if (pinInput === station.code) {
          completePuzzle();
        } else {
          onBeep(true);
          setErrorMsg('ACCESS DENIED — Invalid Security PIN');
          setPinInput('');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleRequestHint = () => {
    onBeep(false);
    if (station.type === 'circuit' && allowCircuitHighlight) {
      const wrongIdx = INITIAL_CIRCUIT_GRID.findIndex((spec, idx) => {
        if (!spec.onSolutionPath) return false;
        const curPorts = getTilePorts(spec.shape, circuitRots[idx]).slice().sort().join(',');
        const targetPorts = getTilePorts(spec.shape, spec.targetRot).slice().sort().join(',');
        return curPorts !== targetPorts;
      });
      setHighlightedCell(wrongIdx >= 0 ? wrongIdx : null);
    }
    setHintStep((prev) => Math.min(maxAllowedHints, prev + 1));
  };

  // Terminal command handler
  const runTerminalCommand = (rawCmd: string) => {
    const cmd = rawCmd.trim().toUpperCase();
    if (!cmd) return;
    onBeep(false);
    setErrorMsg(null);

    if (station.id === 'l2-terminal-east') {
      if (cmd === 'WING_SCAN' || cmd === 'SCAN') {
        setTerminalLog((prev) => [
          ...prev,
          `> ${cmd}`,
          `SCAN RESULT: TRUE FIRE ESCAPE LOCATED IN [${station.code}-EAST] WING.`,
          'CRIMSON ECHOES IN OTHER WING ARE DECOYS.',
        ]);
      } else if (cmd === 'SURGE_LIGHTS' || cmd === 'LIGHTS') {
        setTerminalLog((prev) => [
          ...prev,
          `> ${cmd}`,
          'POWER SURGE EXECUTED: CORRIDOR FLUORESCENTS STABILIZED FOR 20s.',
        ]);
        setTerminalActionTaken('SURGE_LIGHTS');
        completePuzzle({ terminalAction: 'SURGE_LIGHTS' });
      } else if (cmd === 'HELP') {
        setTerminalLog((prev) => [
          ...prev,
          '> HELP',
          'AVAILABLE: WING_SCAN, SURGE_LIGHTS',
        ]);
      } else {
        onBeep(true);
        setTerminalLog((prev) => [...prev, `> ${cmd}`, 'UNKNOWN COMMAND. TRY WING_SCAN OR SURGE_LIGHTS.']);
      }
      return;
    }

    if (station.id === 'l3-reception-terminal') {
      if (cmd === 'LOGS' || cmd === 'CODES') {
        setTerminalLog((prev) => [
          ...prev,
          `> ${cmd}`,
          '[LOG 1] ELEVATOR MAINTENANCE SAFE CODE: 5 - 2 - 8',
          '[LOG 2] WARD 102 GLYPH ORDER: MOON -> EYE -> BIOHAZARD',
          '[LOG 3] BRASS ICU SUPPLY KEY DROPPED BY SW RECEPTION CRATES.',
        ]);
      } else if (cmd === 'UNLOCK_MEDKIT' || cmd === 'MEDKIT') {
        setTerminalLog((prev) => [
          ...prev,
          `> ${cmd}`,
          'EMERGENCY CABINET UNLOCKED: +30 HEALTH DISPENSED.',
        ]);
        completePuzzle({ terminalAction: 'MEDKIT' });
      } else if (cmd === 'HELP') {
        setTerminalLog((prev) => [
          ...prev,
          '> HELP',
          'AVAILABLE: LOGS, UNLOCK_MEDKIT',
        ]);
      } else {
        onBeep(true);
        setTerminalLog((prev) => [...prev, `> ${cmd}`, 'UNKNOWN COMMAND. TRY LOGS OR UNLOCK_MEDKIT.']);
      }
      return;
    }

    // Operation Theatre Terminal
    if (cmd === 'CHART' || cmd === 'LOGS') {
      setTerminalLog((prev) => [
        ...prev,
        `> ${cmd}`,
        'PATIENT #914 // OPERATION THEATRE OVERRIDE',
        'SURGICAL AUTH CODE: 914 (VERIFY WITH UV FLOOR MARKING)',
      ]);
    } else if (cmd === station.code || cmd === `DISPENSE ${station.code}` || cmd === `AUTH ${station.code}`) {
      setTerminalLog((prev) => [
        ...prev,
        `> ${cmd}`,
        'AUTHORIZATION ACCEPTED · EJECTING SURGICAL WING CARD...',
      ]);
      completePuzzle();
    } else {
      onBeep(true);
      setTerminalLog((prev) => [
        ...prev,
        `> ${cmd}`,
        'INVALID AUTH CODE. RUN "CHART" OR ENTER 3-DIGIT CODE.',
      ]);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="puzzle-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <div
        className={`w-full border border-slate-700 bg-[#0A0E15] p-6 shadow-2xl ${
          station.type === 'circuit' ? 'max-w-3xl' : 'max-w-lg'
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium tracking-wider text-sky-400 uppercase">
              {station.subtitle}
            </p>
            <h2 id="puzzle-modal-title" className="font-display mt-1 text-xl font-bold text-white">
              {station.label}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close puzzle"
            className="flex h-9 w-9 items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Completion Banner */}
        {completed && (
          <div className="mt-4 flex items-center gap-3 border border-emerald-500/70 bg-emerald-950/50 px-4 py-3 text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <div className="text-xs font-bold uppercase tracking-wider">Puzzle Solved</div>
              <div className="text-xs text-emerald-300">{station.rewardText}</div>
            </div>
          </div>
        )}

        {/* Error Feedback */}
        {errorMsg && !completed && (
          <div className="mt-3 flex items-center gap-2 border border-red-500/60 bg-red-950/40 px-3.5 py-2 text-xs text-red-300">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Progressive Hints */}
        {hintStep > 0 && (
          <div className="mt-3 space-y-1.5 border border-amber-500/40 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-200">
            {station.hints.slice(0, hintStep).map((h, i) => (
              <div key={i} className="flex items-start gap-2">
                <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{h}</span>
              </div>
            ))}
          </div>
        )}

        {/* ==================== 1. ELECTRICAL CIRCUIT & WING DISTRIBUTION ==================== */}
        {station.type === 'circuit' && (
          <div className="mt-4 space-y-4">
            {/* Top Telemetry Strip */}
            <div className="grid grid-cols-1 gap-2 border border-slate-800 bg-[#06090F] px-3.5 py-2.5 text-xs sm:grid-cols-3">
              <div className="flex items-center gap-2 text-slate-300">
                <Zap
                  className={`h-4 w-4 shrink-0 ${
                    circuitEvaluation.isBalanced
                      ? 'text-emerald-400'
                      : circuitEvaluation.exitConnected
                        ? 'text-red-400'
                        : 'text-amber-400'
                  }`}
                />
                <span className="font-mono-tabular">
                  Bus Voltage:{' '}
                  <strong
                    className={
                      circuitEvaluation.isBalanced
                        ? 'text-emerald-400'
                        : circuitEvaluation.exitConnected
                          ? 'text-red-400'
                          : 'text-amber-300'
                    }
                  >
                    {circuitEvaluation.exitConnected
                      ? `${circuitEvaluation.outputVolts}V`
                      : 'OPEN'}
                  </strong>{' '}
                  <span className="text-slate-500">/ 220V</span>
                </span>
              </div>

              <div className="flex items-center gap-2 text-slate-300">
                <Activity className="h-4 w-4 shrink-0 text-sky-400" />
                <span className="font-mono-tabular">
                  Wing Load:{' '}
                  <strong className="text-white">{activeAmps}A</strong>{' '}
                  <span className="text-slate-500">
                    / {mainBusOn && circuitEvaluation.isBalanced ? MAIN_MAX_AMPS : backupActive ? BACKUP_MAX_AMPS : 0}A
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-2 sm:justify-end">
                {panelFaultLabel || anyWingTripped ? (
                  <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-red-400">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {panelFaultLabel ?? 'Breaker Tripped'}
                  </span>
                ) : canRestoreFull220 ? (
                  <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    220V Grid Ready
                  </span>
                ) : backupActive ? (
                  <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-amber-300">
                    <BatteryCharging className="h-3.5 w-3.5" />
                    110V Backup ({Math.round(backupCharge)}%)
                  </span>
                ) : (
                  <span className="font-mono-tabular text-slate-400">
                    Main Bus Standby
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* Left: 4x4 Circuit Conduit Connections & Main Bus Switch */}
              <div className="flex flex-col justify-between border border-slate-800/80 bg-[#06090F]/70 p-3.5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      1. Circuit Connections (240V → 220V)
                    </span>
                    <span
                      className={`font-mono-tabular text-[11px] font-semibold ${
                        circuitEvaluation.isBalanced
                          ? 'text-emerald-400'
                          : circuitEvaluation.exitConnected
                            ? 'text-red-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {circuitEvaluation.isBalanced
                        ? 'Regulated 220V'
                        : circuitEvaluation.exitConnected
                          ? circuitEvaluation.outputVolts > 220
                            ? 'Surge Fault'
                            : 'Under-Voltage'
                          : 'Disconnected'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Rotate conduits from IN (240V) through the -20V regulator to OUT. Avoid -30V/-40V branches.
                  </p>

                  <div className="mt-3 flex items-center justify-center gap-2">
                    <span className="self-start mt-5 font-mono-tabular text-[10px] font-bold text-cyan-400 uppercase">
                      240V →
                    </span>
                    <div className="grid grid-cols-4 gap-1.5 border border-slate-800 bg-[#05080D] p-2">
                      {INITIAL_CIRCUIT_GRID.map((tile, idx) => {
                        const rot = circuitRots[idx];
                        const ports = getTilePorts(tile.shape, rot);
                        const isPowered = circuitEvaluation.powered.has(idx);
                        const isHinted = highlightedCell === idx;
                        const faultedEnd =
                          isPowered &&
                          circuitEvaluation.exitConnected &&
                          !circuitEvaluation.isBalanced;
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={completed}
                            onClick={() => {
                              onBeep(false);
                              setErrorMsg(null);
                              setPanelFaultLabel(null);
                              setHighlightedCell(null);
                              const nextRots = circuitRots.map((v, i) =>
                                i === idx ? (v + 1) % 4 : v
                              );
                              setCircuitRots(nextRots);
                              // If main bus was left ON when breaking circuit, drop mainBusOn safely
                              if (mainBusOn) {
                                setMainBusOn(false);
                                syncGridLive(
                                  false,
                                  false,
                                  backupActive,
                                  wingSwitches,
                                  wingTripped,
                                  null
                                );
                              }
                            }}
                            className={`relative flex h-13 w-13 items-center justify-center border transition-colors ${
                              isHinted
                                ? 'border-amber-400 bg-amber-950/40 animate-pulse'
                                : faultedEnd
                                  ? 'border-red-500/70 bg-red-950/35'
                                  : isPowered
                                    ? circuitEvaluation.isBalanced
                                      ? 'border-emerald-500/70 bg-[#0A241C]'
                                      : 'border-cyan-500/70 bg-[#0D2130]'
                                    : 'border-slate-800 bg-[#0C111B] hover:border-slate-600'
                            }`}
                          >
                            <svg viewBox="0 0 40 40" className="h-10 w-10">
                              {ports.includes('N') && (
                                <line
                                  x1="20"
                                  y1="20"
                                  x2="20"
                                  y2="0"
                                  stroke={
                                    faultedEnd
                                      ? '#f87171'
                                      : isPowered
                                        ? circuitEvaluation.isBalanced
                                          ? '#34d399'
                                          : '#38bdf8'
                                        : '#475569'
                                  }
                                  strokeWidth="6"
                                  strokeLinecap="round"
                                />
                              )}
                              {ports.includes('S') && (
                                <line
                                  x1="20"
                                  y1="20"
                                  x2="20"
                                  y2="40"
                                  stroke={
                                    faultedEnd
                                      ? '#f87171'
                                      : isPowered
                                        ? circuitEvaluation.isBalanced
                                          ? '#34d399'
                                          : '#38bdf8'
                                        : '#475569'
                                  }
                                  strokeWidth="6"
                                  strokeLinecap="round"
                                />
                              )}
                              {ports.includes('W') && (
                                <line
                                  x1="20"
                                  y1="20"
                                  x2="0"
                                  y2="20"
                                  stroke={
                                    faultedEnd
                                      ? '#f87171'
                                      : isPowered
                                        ? circuitEvaluation.isBalanced
                                          ? '#34d399'
                                          : '#38bdf8'
                                        : '#475569'
                                  }
                                  strokeWidth="6"
                                  strokeLinecap="round"
                                />
                              )}
                              {ports.includes('E') && (
                                <line
                                  x1="20"
                                  y1="20"
                                  x2="40"
                                  y2="20"
                                  stroke={
                                    faultedEnd
                                      ? '#f87171'
                                      : isPowered
                                        ? circuitEvaluation.isBalanced
                                          ? '#34d399'
                                          : '#38bdf8'
                                        : '#475569'
                                  }
                                  strokeWidth="6"
                                  strokeLinecap="round"
                                />
                              )}
                              <circle
                                cx="20"
                                cy="20"
                                r={tile.dropVolts ? 6.5 : 4}
                                fill={
                                  tile.dropVolts
                                    ? '#f59e0b'
                                    : faultedEnd
                                      ? '#f87171'
                                      : isPowered
                                        ? circuitEvaluation.isBalanced
                                          ? '#6ee7b7'
                                          : '#7dd3fc'
                                        : '#64748b'
                                }
                              />
                            </svg>
                            {tile.label && (
                              <span className="absolute bottom-0.5 right-1 font-mono-tabular text-[9px] font-bold text-amber-300">
                                {tile.label}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <span className="self-end mb-5 font-mono-tabular text-[10px] font-bold text-emerald-400 uppercase">
                      → BUS
                    </span>
                  </div>
                </div>

                {/* Main 220V Knife Switch */}
                <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-200">
                      Main 220V Bus Switch
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {mainBusOn && circuitEvaluation.isBalanced
                        ? 'Active · Feeding wing breakers'
                        : 'Requires regulated 220V path'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={completed}
                    onClick={() => {
                      if (!mainBusOn && !circuitEvaluation.isBalanced) {
                        onBeep(true);
                        const fault = circuitEvaluation.exitConnected
                          ? `ARC FAULT (${circuitEvaluation.outputVolts}V)`
                          : 'OPEN CIRCUIT FAULT';
                        setPanelFaultLabel(fault);
                        setErrorMsg(
                          circuitEvaluation.exitConnected
                            ? `Voltage mismatch (${circuitEvaluation.outputVolts}V) — route through the -20V regulator for 220V!`
                            : 'Complete the conduit path from 240V IN to BUS before switching ON.'
                        );
                        syncGridLive(
                          false,
                          false,
                          backupActive,
                          wingSwitches,
                          wingTripped,
                          fault,
                          true
                        );
                        return;
                      }
                      onBeep(false);
                      setErrorMsg(null);
                      setPanelFaultLabel(null);
                      const nextMain = !mainBusOn;
                      setMainBusOn(nextMain);
                      syncGridLive(
                        nextMain,
                        circuitEvaluation.isBalanced,
                        backupActive,
                        wingSwitches,
                        wingTripped,
                        null
                      );
                    }}
                    className={`h-9 min-w-[96px] border px-3 font-mono-tabular text-xs font-bold transition-colors ${
                      mainBusOn && circuitEvaluation.isBalanced
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-500/60 hover:text-white'
                    }`}
                  >
                    {mainBusOn && circuitEvaluation.isBalanced ? 'BUS: ON' : 'BUS: OFF'}
                  </button>
                </div>
              </div>

              {/* Right: Emergency Backup Power + 4 Hospital Wing Breakers */}
              <div className="flex flex-col justify-between border border-slate-800/80 bg-[#06090F]/70 p-3.5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      2. Wing Distribution &amp; Backup Power
                    </span>
                    <span className="font-mono-tabular text-[11px] text-slate-400">
                      4 Circuits
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Reset tripped breakers and enable all 4 wings on 220V, or run 110V Backup (95A max) for emergency lights.
                  </p>

                  {/* Emergency Backup Power Switch */}
                  <div className="mt-2.5 flex items-center justify-between border border-amber-500/35 bg-amber-950/20 px-3 py-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                        <BatteryCharging className="h-3.5 w-3.5 text-amber-400" />
                        <span>110V Emergency Backup</span>
                      </div>
                      <div className="font-mono-tabular text-[10px] text-amber-300/80">
                        Reserve {Math.round(backupCharge)}% · 95A Lighting Cap (No Exit Seal)
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={completed || backupCharge <= 1}
                      onClick={() => {
                        onBeep(false);
                        setErrorMsg(null);
                        setPanelFaultLabel(null);
                        const nextBackup = !backupActive;
                        let nextSwitches = { ...wingSwitches };
                        const nextTripped = { ...wingTripped };
                        // When switching backup ON while Main Bus is off, auto-shed excess load > 95A safely if needed
                        if (nextBackup && !(mainBusOn && circuitEvaluation.isBalanced)) {
                          let runningAmps = 0;
                          for (const w of HOSPITAL_WINGS) {
                            if (nextSwitches[w.id] && !nextTripped[w.id]) {
                              if (runningAmps + w.amps <= BACKUP_MAX_AMPS) {
                                runningAmps += w.amps;
                              } else {
                                nextSwitches[w.id] = false;
                              }
                            }
                          }
                        }
                        setWingSwitches(nextSwitches);
                        setBackupActive(nextBackup);
                        syncGridLive(
                          mainBusOn,
                          circuitEvaluation.isBalanced,
                          nextBackup,
                          nextSwitches,
                          nextTripped,
                          null
                        );
                      }}
                      className={`h-8 border px-3 font-mono-tabular text-[11px] font-bold transition-colors ${
                        backupActive
                          ? 'border-amber-400 bg-amber-500/25 text-amber-200 hover:bg-amber-500/35'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-500/60'
                      }`}
                    >
                      {backupActive ? 'BACKUP: ON' : 'BACKUP: OFF'}
                    </button>
                  </div>

                  {/* 4 Hospital Wing Switches */}
                  <div className="mt-2.5 space-y-2">
                    {HOSPITAL_WINGS.map((wing) => {
                      const status = wingStatuses[wing.id];
                      const isTripped = wingTripped[wing.id];
                      const isSwitchOn = wingSwitches[wing.id];
                      return (
                        <div
                          key={wing.id}
                          className={`flex items-center justify-between border px-3 py-2 transition-colors ${
                            status === 'TRIPPED'
                              ? 'border-red-500/60 bg-red-950/30'
                              : status === 'ACTIVE'
                                ? 'border-emerald-500/50 bg-emerald-950/25'
                                : status === 'BACKUP'
                                  ? 'border-amber-500/50 bg-amber-950/20'
                                  : 'border-slate-800 bg-[#0B1019]'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`h-2 w-2 shrink-0 ${
                                  status === 'ACTIVE'
                                    ? 'bg-emerald-400'
                                    : status === 'BACKUP'
                                      ? 'bg-amber-400'
                                      : status === 'TRIPPED'
                                        ? 'bg-red-500'
                                        : 'bg-slate-600'
                                }`}
                              />
                              <span className="truncate text-xs font-semibold text-white">
                                {wing.name}
                              </span>
                              <span className="font-mono-tabular text-[10px] text-slate-400">
                                {wing.amps}A
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[10px]">
                              <span className="truncate text-slate-400">{wing.areas}</span>
                              <span className="text-slate-600">·</span>
                              <span
                                className={`font-mono-tabular font-semibold whitespace-nowrap ${
                                  status === 'ACTIVE'
                                    ? 'text-emerald-400'
                                    : status === 'BACKUP'
                                      ? 'text-amber-300'
                                      : status === 'TRIPPED'
                                        ? 'text-red-400'
                                        : 'text-slate-500'
                                }`}
                              >
                                {status === 'ACTIVE'
                                  ? '220V Active'
                                  : status === 'BACKUP'
                                    ? '110V Backup'
                                    : status === 'TRIPPED'
                                      ? 'Tripped Fault'
                                      : isSwitchOn
                                        ? 'No Bus Power'
                                        : 'Switch Off'}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={completed}
                            onClick={() => {
                              setErrorMsg(null);
                              if (isTripped) {
                                onBeep(false);
                                const nextTripped = { ...wingTripped, [wing.id]: false };
                                const nextSwitches = { ...wingSwitches, [wing.id]: true };
                                setWingTripped(nextTripped);
                                setWingSwitches(nextSwitches);
                                setPanelFaultLabel(null);
                                syncGridLive(
                                  mainBusOn,
                                  circuitEvaluation.isBalanced,
                                  backupActive,
                                  nextSwitches,
                                  nextTripped,
                                  null
                                );
                                return;
                              }

                              const nextOn = !isSwitchOn;
                              // If only Backup Power is feeding (Main Bus offline/unbalanced), enforce 95A overload protection!
                              if (nextOn && backupActive && !(mainBusOn && circuitEvaluation.isBalanced)) {
                                const projected =
                                  HOSPITAL_WINGS.reduce((sum, w) => {
                                    if (w.id === wing.id) return sum + w.amps;
                                    return wingSwitches[w.id] && !wingTripped[w.id]
                                      ? sum + w.amps
                                      : sum;
                                  }, 0);
                                if (projected > BACKUP_MAX_AMPS) {
                                  onBeep(true);
                                  const nextTripped = { ...wingTripped, [wing.id]: true };
                                  const nextSwitches = { ...wingSwitches, [wing.id]: false };
                                  const fault = `BACKUP OVERLOAD (${projected}A > ${BACKUP_MAX_AMPS}A)`;
                                  setWingTripped(nextTripped);
                                  setWingSwitches(nextSwitches);
                                  setPanelFaultLabel(fault);
                                  setErrorMsg(
                                    `${wing.name} tripped! 110V Backup supports max 95A (2 wings). Route 220V Main Bus for all 4 wings.`
                                  );
                                  syncGridLive(
                                    mainBusOn,
                                    circuitEvaluation.isBalanced,
                                    backupActive,
                                    nextSwitches,
                                    nextTripped,
                                    fault,
                                    true
                                  );
                                  return;
                                }
                              }

                              onBeep(false);
                              const nextSwitches = { ...wingSwitches, [wing.id]: nextOn };
                              setWingSwitches(nextSwitches);
                              syncGridLive(
                                mainBusOn,
                                circuitEvaluation.isBalanced,
                                backupActive,
                                nextSwitches,
                                wingTripped,
                                null
                              );
                            }}
                            className={`flex h-8 shrink-0 items-center gap-1 border px-2.5 font-mono-tabular text-[11px] font-bold transition-colors ${
                              isTripped
                                ? 'border-red-500 bg-red-500/20 text-red-200 hover:bg-red-500/35'
                                : isSwitchOn
                                  ? 'border-sky-500/60 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                            }`}
                          >
                            {isTripped ? (
                              <>
                                <RotateCcw className="h-3 w-3" />
                                <span>RESET</span>
                              </>
                            ) : isSwitchOn ? (
                              'ON'
                            ) : (
                              'OFF'
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Checklist & Final Restore CTA */}
                <div className="mt-3 border-t border-slate-800 pt-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                    <span className={circuitEvaluation.isBalanced ? 'text-emerald-400' : 'text-slate-500'}>
                      {circuitEvaluation.isBalanced ? '✓ 220V Circuit' : '○ Route 220V'}
                    </span>
                    <span className={mainBusOn && circuitEvaluation.isBalanced ? 'text-emerald-400' : 'text-slate-500'}>
                      {mainBusOn && circuitEvaluation.isBalanced ? '✓ Main Bus ON' : '○ Main Bus'}
                    </span>
                    <span className={!anyWingTripped && allWingsActive220 ? 'text-emerald-400' : 'text-slate-500'}>
                      {!anyWingTripped && allWingsActive220 ? '✓ All 4 Wings' : '○ Enable All Wings'}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2">
                    {backupActive && !canRestoreFull220 && (
                      <button
                        type="button"
                        onClick={() => {
                          syncGridLive(
                            mainBusOn,
                            circuitEvaluation.isBalanced,
                            backupActive,
                            wingSwitches,
                            wingTripped,
                            panelFaultLabel
                          );
                          onCancel();
                        }}
                        className="flex h-9 items-center gap-1.5 border border-amber-500/60 bg-amber-950/35 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-950/55"
                      >
                        <BatteryCharging className="h-3.5 w-3.5" />
                        <span>Run 110V Backup &amp; Exit</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!canRestoreFull220 || completed}
                      onClick={() => {
                        const finalGrid = buildSnapshotGrid(
                          true,
                          true,
                          backupActive,
                          wingSwitches,
                          wingTripped,
                          null
                        );
                        completePuzzle({ electricalGrid: finalGrid });
                      }}
                      className={`flex h-9 items-center gap-2 px-4 text-xs font-semibold transition-colors ${
                        canRestoreFull220
                          ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          : 'cursor-not-allowed bg-slate-800 text-slate-500'
                      }`}
                    >
                      <Power className="h-4 w-4" />
                      <span>Restore 220V Grid</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 2. SECURITY KEYPAD ==================== */}
        {station.type === 'keypad' && (
          <div className="mt-4">
            <div className="flex h-12 items-center justify-center border border-slate-700 bg-[#05080D] font-mono-tabular text-2xl tracking-[0.45em] text-sky-300">
              {pinInput.padEnd(station.code.length, '•')}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'OK'].map(
                (btn) => (
                  <button
                    key={btn}
                    type="button"
                    disabled={completed}
                    onClick={() => {
                      if (btn === 'CLR') {
                        onBeep(false);
                        setErrorMsg(null);
                        setPinInput('');
                        return;
                      }
                      if (btn === 'OK') {
                        if (pinInput === station.code) {
                          completePuzzle();
                        } else {
                          onBeep(true);
                          setErrorMsg('ACCESS DENIED — Incorrect PIN');
                          setPinInput('');
                        }
                        return;
                      }
                      if (pinInput.length < station.code.length) {
                        onBeep(false);
                        setErrorMsg(null);
                        setPinInput((p) => p + btn);
                      }
                    }}
                    className={`h-11 border font-mono-tabular text-sm font-semibold transition-colors ${
                      btn === 'OK'
                        ? 'border-sky-500/70 bg-sky-500/20 text-sky-300 hover:bg-sky-500/30'
                        : btn === 'CLR'
                          ? 'border-slate-700 bg-slate-900 text-amber-300 hover:bg-slate-800'
                          : 'border-slate-800 bg-[#101521] text-white hover:border-slate-600 hover:bg-slate-800'
                    }`}
                  >
                    {btn}
                  </button>
                )
              )}
            </div>
          </div>
        )}

        {/* ==================== 3. COMBINATION LOCK ==================== */}
        {station.type === 'combination' && (
          <div className="mt-4">
            <p className="text-xs text-slate-300">
              Align the three mechanical tumblers to the correct combination code.
            </p>
            <div className="mt-4 flex items-center justify-center gap-4">
              {dials.map((val, idx) => (
                <div key={idx} className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    disabled={completed}
                    onClick={() => {
                      onBeep(false);
                      setErrorMsg(null);
                      setDials((prev) =>
                        prev.map((d, i) => (i === idx ? (d + 1) % 10 : d))
                      );
                    }}
                    className="flex h-9 w-16 items-center justify-center border border-slate-700 bg-[#101521] text-slate-200 hover:bg-slate-800"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <div className="flex h-14 w-16 items-center justify-center border border-sky-500/40 bg-[#05080D] font-mono-tabular text-2xl font-bold text-sky-300">
                    {val}
                  </div>
                  <button
                    type="button"
                    disabled={completed}
                    onClick={() => {
                      onBeep(false);
                      setErrorMsg(null);
                      setDials((prev) =>
                        prev.map((d, i) => (i === idx ? (d + 9) % 10 : d))
                      );
                    }}
                    className="flex h-9 w-16 items-center justify-center border border-slate-700 bg-[#101521] text-slate-200 hover:bg-slate-800"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                disabled={completed}
                onClick={() => {
                  const attempt = dials.join('');
                  if (attempt === station.code) {
                    completePuzzle();
                  } else {
                    onBeep(true);
                    setErrorMsg('The brass latch stays jammed — check the clues.');
                  }
                }}
                className="flex h-10 items-center gap-2 bg-sky-500 px-5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                <Lock className="h-4 w-4" />
                <span>Unlock Latch</span>
              </button>
            </div>
          </div>
        )}

        {/* ==================== 4. HIDDEN SYMBOL LOCKBOX ==================== */}
        {station.type === 'symbols' && (
          <div className="mt-4">
            <p className="text-xs text-slate-300">
              Enter the 3-glyph ritual sequence etched under UV light in Patient Rooms 101 &amp; 102.
            </p>

            {/* Selected sequence slots */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[0, 1, 2].map((slotIdx) => {
                const symId = symbolSeq[slotIdx];
                const meta = GLYPH_LIST.find((g) => g.id === symId);
                return (
                  <div
                    key={slotIdx}
                    className="flex h-16 flex-col items-center justify-center border border-slate-700 bg-[#05080D]"
                  >
                    {meta ? (
                      <>
                        <GlyphIcon id={meta.id} className="h-6 w-6 text-sky-300" />
                        <span className="mt-1 text-[10px] text-slate-400">
                          {meta.label}
                        </span>
                      </>
                    ) : (
                      <span className="font-mono-tabular text-xs text-slate-600">
                        GLYPH {slotIdx + 1}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 6 Symbol buttons */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              {GLYPH_LIST.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  disabled={completed}
                  onClick={() => {
                    if (symbolSeq.length >= 3) return;
                    onBeep(false);
                    setErrorMsg(null);
                    setSymbolSeq((prev) => [...prev, g.id]);
                  }}
                  className="flex flex-col items-center justify-center border border-slate-800 bg-[#101521] py-3 text-slate-200 hover:border-sky-500/60 hover:text-white"
                >
                  <GlyphIcon id={g.id} className="h-6 w-6" />
                  <span className="mt-1 text-[11px]">{g.label}</span>
                </button>
              ))}
            </div>

            <div className="mt-4 flex justify-between gap-2">
              <button
                type="button"
                disabled={completed}
                onClick={() => {
                  onBeep(false);
                  setErrorMsg(null);
                  setSymbolSeq([]);
                }}
                className="h-10 border border-slate-700 px-4 text-xs text-slate-300 hover:bg-slate-800"
              >
                Clear Sequence
              </button>
              <button
                type="button"
                disabled={symbolSeq.length < 3 || completed}
                onClick={() => {
                  if (symbolSeq.join(',') === station.code) {
                    completePuzzle();
                  } else {
                    onBeep(true);
                    setErrorMsg('Sequence rejected — verify UV glyph order I, II, III.');
                    setSymbolSeq([]);
                  }
                }}
                className="flex h-10 items-center gap-2 bg-sky-500 px-5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500"
              >
                <Sparkles className="h-4 w-4" />
                <span>Verify Glyphs</span>
              </button>
            </div>
          </div>
        )}

        {/* ==================== 5. INTERACTIVE COMPUTER TERMINAL ==================== */}
        {station.type === 'terminal' && (
          <div className="mt-4">
            <div className="h-44 overflow-y-auto border border-emerald-900/70 bg-[#040B08] p-3 font-mono-tabular text-[11px] leading-relaxed text-emerald-300">
              {terminalLog.map((line, i) => (
                <div key={i} className={line.startsWith('>') ? 'text-sky-300' : ''}>
                  {line}
                </div>
              ))}
            </div>

            {/* Quick Click Commands */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {station.id === 'l2-terminal-east' && (
                <>
                  <button
                    type="button"
                    onClick={() => runTerminalCommand('WING_SCAN')}
                    className="border border-emerald-700/60 bg-emerald-950/40 px-2.5 py-1 font-mono-tabular text-[11px] text-emerald-300 hover:bg-emerald-900/50"
                  >
                    WING_SCAN
                  </button>
                  <button
                    type="button"
                    onClick={() => runTerminalCommand('SURGE_LIGHTS')}
                    className="border border-sky-600/60 bg-sky-950/40 px-2.5 py-1 font-mono-tabular text-[11px] text-sky-300 hover:bg-sky-900/50"
                  >
                    SURGE_LIGHTS (SOLVE)
                  </button>
                </>
              )}
              {station.id === 'l3-reception-terminal' && (
                <>
                  <button
                    type="button"
                    onClick={() => runTerminalCommand('LOGS')}
                    className="border border-emerald-700/60 bg-emerald-950/40 px-2.5 py-1 font-mono-tabular text-[11px] text-emerald-300 hover:bg-emerald-900/50"
                  >
                    READ LOGS
                  </button>
                  <button
                    type="button"
                    onClick={() => runTerminalCommand('UNLOCK_MEDKIT')}
                    className="border border-sky-600/60 bg-sky-950/40 px-2.5 py-1 font-mono-tabular text-[11px] text-sky-300 hover:bg-sky-900/50"
                  >
                    UNLOCK_MEDKIT
                  </button>
                </>
              )}
              {station.id === 'l3-theatre-terminal' && (
                <>
                  <button
                    type="button"
                    onClick={() => runTerminalCommand('CHART')}
                    className="border border-emerald-700/60 bg-emerald-950/40 px-2.5 py-1 font-mono-tabular text-[11px] text-emerald-300 hover:bg-emerald-900/50"
                  >
                    CHART
                  </button>
                  <button
                    type="button"
                    onClick={() => runTerminalCommand('AUTH 914')}
                    className="border border-sky-600/60 bg-sky-950/40 px-2.5 py-1 font-mono-tabular text-[11px] text-sky-300 hover:bg-sky-900/50"
                  >
                    AUTH 914
                  </button>
                </>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runTerminalCommand(terminalInput);
                setTerminalInput('');
              }}
              className="mt-2.5 flex gap-2"
            >
              <div className="flex flex-1 items-center gap-2 border border-slate-700 bg-[#05080D] px-3">
                <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                <input
                  type="text"
                  value={terminalInput}
                  disabled={completed}
                  onChange={(e) => setTerminalInput(e.target.value)}
                  placeholder={
                    station.id === 'l3-theatre-terminal'
                      ? 'Enter auth code (e.g. 914)...'
                      : 'Type command or click above...'
                  }
                  className="h-9 w-full bg-transparent font-mono-tabular text-xs text-emerald-200 outline-none placeholder:text-slate-600"
                />
              </div>
              <button
                type="submit"
                disabled={completed}
                className="h-9 bg-emerald-500 px-4 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Run
              </button>
            </form>
            {terminalActionTaken && !completed && (
              <div className="mt-2 text-[11px] text-emerald-400">
                Command accepted: {terminalActionTaken}
              </div>
            )}
          </div>
        )}

        {/* ==================== 6. KEY & ACCESS-CARD PUZZLE ==================== */}
        {station.type === 'keycard' && (
          <div className="mt-4">
            {station.requiresKeyId ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3 border border-slate-800 bg-[#06090F] p-4">
                  <KeyRound
                    className={`h-7 w-7 ${
                      context.hasMasterKey ? 'text-amber-300' : 'text-slate-600'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-semibold text-white">
                      Heavy Brass Supply Cylinder
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {context.hasMasterKey
                        ? 'Brass ICU Supply Key ready in your inventory.'
                        : 'Missing Brass ICU Supply Key — search South-West Reception.'}
                    </div>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!context.hasMasterKey || completed}
                    onClick={() => completePuzzle()}
                    className={`flex h-10 items-center gap-2 px-5 text-xs font-semibold ${
                      context.hasMasterKey
                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : 'cursor-not-allowed bg-slate-800 text-slate-500'
                    }`}
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>Turn Brass Key</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between border border-slate-800 bg-[#06090F] px-3.5 py-2 text-xs">
                  <span className="text-slate-300">Emergency Exit 220V Bus</span>
                  {(() => {
                    const exitWing = context.electricalGrid?.wings.CENTRAL_EXIT;
                    const exitOnline =
                      context.powerRestored && exitWing === 'ACTIVE';
                    return (
                      <span
                        className={`font-mono-tabular font-semibold ${
                          exitOnline
                            ? 'text-emerald-400'
                            : exitWing === 'TRIPPED'
                              ? 'text-red-400'
                              : 'text-amber-400'
                        }`}
                      >
                        {exitOnline
                          ? '220V ONLINE'
                          : exitWing === 'TRIPPED'
                            ? 'CIRCUIT TRIPPED — RESET BREAKER'
                            : exitWing === 'BACKUP'
                              ? '110V BACKUP ONLY (NEED 220V)'
                              : 'OFFLINE — RESTORE 220V GRID'}
                      </span>
                    );
                  })()}
                </div>

                {/* 3 Ordered Reader Slots */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { slot: 1, title: '1. Security', expected: 'card-elevator', color: 'text-cyan-300' },
                    { slot: 2, title: '2. Ward 102', expected: 'card-ward', color: 'text-sky-300' },
                    { slot: 3, title: '3. Theatre', expected: 'card-theatre', color: 'text-amber-300' },
                  ].map((s, idx) => {
                    const insertedId = slottedCards[idx];
                    const inserted = context.collectedCards.find((c) => c.id === insertedId);
                    return (
                      <div
                        key={s.slot}
                        className={`flex h-16 flex-col items-center justify-center border px-2 text-center ${
                          inserted
                            ? 'border-emerald-500/70 bg-emerald-950/35'
                            : 'border-slate-700 bg-[#05080D]'
                        }`}
                      >
                        <div className={`text-[10px] font-semibold uppercase ${s.color}`}>
                          {s.title}
                        </div>
                        <div className="mt-1 text-[10px] text-slate-300">
                          {inserted ? 'INSERTED ✓' : 'Empty Slot'}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Cards in Player Inventory */}
                <div className="text-[11px] font-medium text-slate-400">
                  Click your collected cards in wing order (1. Security → 2. Ward → 3. Theatre):
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {context.collectedCards.map((c) => {
                    const alreadyUsed = slottedCards.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={!c.collected || alreadyUsed || completed}
                        onClick={() => {
                          const expectedOrder = station.code.split(',');
                          const nextSlotIdx = slottedCards.length;
                          if (expectedOrder[nextSlotIdx] === c.id) {
                            onBeep(false);
                            setErrorMsg(null);
                            setSlottedCards((prev) => [...prev, c.id]);
                          } else {
                            onBeep(true);
                            setErrorMsg(
                              'Wrong card order! Insert Security (1) -> Ward 102 (2) -> Surgical (3).'
                            );
                            setSlottedCards([]);
                          }
                        }}
                        className={`flex items-center justify-between border px-3 py-2 text-left text-xs ${
                          alreadyUsed
                            ? 'border-emerald-600/60 bg-emerald-950/30 text-emerald-300'
                            : c.collected
                              ? 'border-sky-500/50 bg-[#0F1B2B] text-white hover:border-sky-400'
                              : 'cursor-not-allowed border-slate-800 bg-slate-900/50 text-slate-500'
                        }`}
                      >
                        <span className="truncate">{c.label}</span>
                        <span className="ml-1.5 font-mono-tabular text-[10px]">
                          {alreadyUsed ? 'OK' : c.collected ? 'USE' : 'MISSING'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {(() => {
                  const exitPowered =
                    context.powerRestored &&
                    (!context.electricalGrid ||
                      context.electricalGrid.wings.CENTRAL_EXIT === 'ACTIVE');
                  const readyToUnlock =
                    exitPowered && slottedCards.length >= 3 && !completed;
                  return (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-400">
                        {!exitPowered
                          ? 'Restore 220V Central & Exit power in Generator Room.'
                          : slottedCards.length < 3
                            ? 'Insert all 3 wing access cards above.'
                            : 'Power & cards verified — ready to unseal.'}
                      </span>
                      <button
                        type="button"
                        disabled={!readyToUnlock}
                        onClick={() => completePuzzle()}
                        className={`flex h-10 shrink-0 items-center gap-2 px-5 text-xs font-semibold ${
                          readyToUnlock
                            ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                            : 'cursor-not-allowed bg-slate-800 text-slate-500'
                        }`}
                      >
                        <Cpu className="h-4 w-4" />
                        <span>Unseal Emergency Exit</span>
                      </button>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {/* Footer Controls */}
        <div className="mt-5 flex items-center justify-between border-t border-slate-800 pt-4">
          <button
            type="button"
            disabled={
              maxAllowedHints === 0 ||
              (hintStep >= maxAllowedHints &&
                (!allowCircuitHighlight || station.type !== 'circuit'))
            }
            onClick={handleRequestHint}
            className="flex h-9 items-center gap-1.5 border border-amber-500/40 bg-amber-950/20 px-3 text-xs font-medium text-amber-300 hover:bg-amber-950/40 disabled:opacity-45"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span>
              {maxAllowedHints === 0
                ? 'Hints Disabled (Nightmare)'
                : hintStep === 0
                  ? 'Need a Hint?'
                  : hintStep < maxAllowedHints
                    ? 'Show Full Solution Hint'
                    : allowCircuitHighlight && station.type === 'circuit'
                      ? 'Highlight Next Tile'
                      : difficulty === 'HARD'
                        ? 'Cryptic Hint Only (Hard)'
                        : 'All Hints Shown'}
            </span>
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="h-9 border border-slate-700 px-4 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Step Back
          </button>
        </div>
      </div>
    </div>
  );
}
