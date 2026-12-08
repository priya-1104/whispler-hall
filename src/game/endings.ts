import type {
  AchievementId,
  DifficultyMode,
  EndingId,
  LevelResult,
  PlayerPreferences,
  SavedProgression,
} from './types';

export interface CinematicScene {
  timestamp: string;
  location: string;
  caption: string;
  subtext: string;
}

export interface EndingDefinition {
  id: EndingId;
  tag: string;
  title: string;
  subtitle: string;
  tone: 'sky' | 'amber' | 'red' | 'emerald';
  unlockHint: string;
  epilogueSummary: string;
  scenes: CinematicScene[];
}

export interface CampaignEvidenceEntry {
  id: string;
  levelId: number;
  levelShort: string;
  title: string;
  summary: string;
}

export interface DifficultySpec {
  id: DifficultyMode;
  label: string;
  shortHint: string;
  enemySpeedLabel: string;
  detectionLabel: string;
  batteryLabel: string;
  puzzleHintsLabel: string;
}

export const DIFFICULTY_SPECS: Record<DifficultyMode, DifficultySpec> = {
  EASY: {
    id: 'EASY',
    label: 'Easy',
    shortHint: 'Forgiving stealth · Guided hints',
    enemySpeedLabel: '82% Speed',
    detectionLabel: 'Reduced Sense',
    batteryLabel: 'Slow Drain (-32%)',
    puzzleHintsLabel: 'Auto-Guided + Full Hints',
  },
  NORMAL: {
    id: 'NORMAL',
    label: 'Normal',
    shortHint: 'Balanced horror · Standard hints',
    enemySpeedLabel: '100% Speed',
    detectionLabel: 'Standard Sense',
    batteryLabel: 'Standard Drain',
    puzzleHintsLabel: 'Progressive Hints',
  },
  HARD: {
    id: 'HARD',
    label: 'Hard',
    shortHint: 'Faster stalkers · Cryptic hints',
    enemySpeedLabel: '110% Speed',
    detectionLabel: 'Sharp Hearing',
    batteryLabel: 'High Drain (+25%)',
    puzzleHintsLabel: 'Cryptic Hints Only',
  },
  NIGHTMARE: {
    id: 'NIGHTMARE',
    label: 'Nightmare',
    shortHint: 'Relentless hunt · Zero spoilers',
    enemySpeedLabel: '118% Speed',
    detectionLabel: 'Keen Sight & Hearing',
    batteryLabel: 'Rapid Drain (+45%)',
    puzzleHintsLabel: 'No Puzzle Hints',
  },
};

export const DIFFICULTY_ORDER: DifficultyMode[] = [
  'EASY',
  'NORMAL',
  'HARD',
  'NIGHTMARE',
];

export function formatDifficultyLabel(diff?: DifficultyMode | string): string {
  switch (diff) {
    case 'EASY':
    case 'STORY':
      return 'Easy';
    case 'HARD':
      return 'Hard';
    case 'NIGHTMARE':
      return 'Nightmare';
    case 'NORMAL':
    case 'SURVIVAL':
    default:
      return 'Normal';
  }
}

export function normalizeDifficultyMode(raw?: string | null): DifficultyMode {
  if (raw === 'EASY' || raw === 'STORY') return 'EASY';
  if (raw === 'HARD') return 'HARD';
  if (raw === 'NIGHTMARE') return 'NIGHTMARE';
  return 'NORMAL';
}

export interface AchievementDefinition {
  id: AchievementId;
  title: string;
  description: string;
  tier: 'bronze' | 'silver' | 'gold' | 'crimson';
}

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  {
    id: 'FIRST_ESCAPE',
    title: 'Out of the Dark',
    description: 'Clear any Whisper Hall sector for the first time.',
    tier: 'bronze',
  },
  {
    id: 'SECRET_TUNNEL',
    title: 'Beneath Elevator B',
    description: 'Unlock the Secret Escape Ending.',
    tier: 'silver',
  },
  {
    id: 'TRUE_SURVIVOR',
    title: 'The Whispering Truth',
    description: 'Uncover every file, clue, and objective to earn the True Ending.',
    tier: 'gold',
  },
  {
    id: 'COLLECTOR',
    title: 'Forensic Archivist',
    description: 'Recover all 7 Evidence Dossiers across Levels 1–3.',
    tier: 'silver',
  },
  {
    id: 'HARDENED',
    title: 'Into Deeper Shadow',
    description: 'Escape any sector on Hard or Nightmare difficulty.',
    tier: 'silver',
  },
  {
    id: 'NIGHTMARE_CLEAR',
    title: 'Bane of St. Jude',
    description: 'Escape St. Jude Hospital (Level 3) on Nightmare difficulty.',
    tier: 'crimson',
  },
  {
    id: 'NG_PLUS_CLEAR',
    title: 'Cycle Broken',
    description: 'Complete Level 3 in New Game+ mode.',
    tier: 'gold',
  },
  {
    id: 'GHOST_RUNNER',
    title: 'Silent Echo',
    description: 'Complete any sector without losing any health.',
    tier: 'gold',
  },
];

export const CAMPAIGN_EVIDENCE_CATALOG: CampaignEvidenceEntry[] = [
  {
    id: 'ev-l1-intake',
    levelId: 1,
    levelShort: 'Level 1',
    title: 'Intake Sheet #041',
    summary:
      'Admitting notes from West Quarantine describing patients who followed two conflicting hallway echoes.',
  },
  {
    id: 'ev-l1-memo',
    levelId: 1,
    levelShort: 'Level 1',
    title: 'Night Shift Audio Tape',
    summary:
      'Orderly log explaining why ultraviolet inspection beams reveal phosphor ink warnings on the linoleum.',
  },
  {
    id: 'ev-l2-mimic',
    levelId: 2,
    levelShort: 'Level 2',
    title: 'Mimic Phenomenon Report',
    summary:
      'Acoustic study proving crimson echoes mimic exit beacons to lure disoriented staff into bolted shafts.',
  },
  {
    id: 'ev-l2-incident',
    levelId: 2,
    levelShort: 'Level 2',
    title: 'Evacuation Order 19-B',
    summary:
      'Emergency quarantine directive sealing the East Corridor at 02:14 AM during an electrical storm.',
  },
  {
    id: 'ev-l3-patient914',
    levelId: 3,
    levelShort: 'Level 3',
    title: 'Patient #914 Surgical Ledger',
    summary:
      'Classified Operation Theatre record detailing unauthorized acoustic-conditioning trials beneath Ward 103.',
  },
  {
    id: 'ev-l3-blueprint',
    levelId: 3,
    levelShort: 'Level 3',
    title: 'Sub-Level Elevator Blueprint',
    summary:
      'Architectural schematic marking a concealed maintenance hatch beside jammed Elevator B.',
  },
  {
    id: 'ev-l3-confession',
    levelId: 3,
    levelShort: 'Level 3',
    title: "Director Vance's Confession Reel",
    summary:
      'Final magnetic tape naming the board members behind the Whisper Hall lockdown and how to purge the ward.',
  },
];

export const ENDING_CATALOG: Record<EndingId, EndingDefinition> = {
  NORMAL_ESCAPE: {
    id: 'NORMAL_ESCAPE',
    tag: 'Normal Escape Ending',
    title: 'Out Into the Rain',
    subtitle: 'Survived the corridor, but the truth remains locked inside',
    tone: 'sky',
    unlockHint:
      'Restore 220V power, insert all 3 access cards, and escape through the Emergency Hospital Exit.',
    epilogueSummary:
      'You unsealed the main emergency exit and fled St. Jude Hospital before dawn. You survived the night, yet without full evidence or hidden records, the quarantine wing stays shrouded in official silence.',
    scenes: [
      {
        timestamp: '03:41 AM',
        location: 'EMERGENCY EXIT BAY · ST. JUDE',
        caption: 'Magnetic bolts snap back. Freezing rain pours across your shoulders.',
        subtext:
          'Behind the closing fire door, a heavy silhouette slams once against reinforced glass before stillness returns.',
      },
      {
        timestamp: '03:48 AM',
        location: 'OUTER AMBULANCE ROAD',
        caption: 'You sprint down the flooded tarmac without turning around.',
        subtext:
          'Lightning briefly outlines the blackened third-floor windows—no sirens answer from town.',
      },
      {
        timestamp: '06:15 AM',
        location: 'COUNTY GENERAL · OBSERVATION',
        caption: 'Authorities barricade St. Jude as "structural storm damage."',
        subtext:
          'Whatever happened inside Room 102 and the Theatre stays buried—and sometimes, in quiet rooms, you still hear a faint blue echo.',
      },
    ],
  },
  SECRET_ESCAPE: {
    id: 'SECRET_ESCAPE',
    tag: 'Secret Escape Ending',
    title: 'Beneath Elevator B',
    subtitle: 'Slipped out through the concealed sub-level service tunnel',
    tone: 'amber',
    unlockHint:
      'Uncover the Sub-Level Elevator Blueprint in Room 102 and escape through the hidden Elevator B hatch (or escape with deep evidence).',
    epilogueSummary:
      'Using stolen facility schematics and brass maintenance keys, you bypassed the main lockdown entirely through the sub-basement steam tunnel—escaping with classified proof the hospital tried to erase.',
    scenes: [
      {
        timestamp: '03:36 AM',
        location: 'BROKEN ELEVATOR LOBBY · SHAFT B',
        caption: 'The rusted service grate drops away under your wrench and flashlight.',
        subtext:
          'Thirty feet below, cold storm runoff rushes through a forgotten concrete maintenance conduit.',
      },
      {
        timestamp: '03:44 AM',
        location: 'SUB-BASEMENT DRAINAGE TUNNEL',
        caption: 'You crawl past sealed bio-hazard crates stamped PROJECT WHISPER.',
        subtext:
          'Above your head, the Stalker paces the central corridor—never guessing you vanished beneath the floorboards.',
      },
      {
        timestamp: '04:09 AM',
        location: 'STORM DRAIN OUTFALL · PERIMETER FENCE',
        caption: 'Emerging beyond the floodwall, you clutch damp blueprints in your coat.',
        subtext:
          'St. Jude thought the lower shaft had collapsed years ago. Now you hold the backdoor map—and half their secret.',
      },
    ],
  },
  BAD_ENDING: {
    id: 'BAD_ENDING',
    tag: 'Bad Ending',
    title: 'Swallowed by the Hall',
    subtitle: 'Your beam went dark before the exit ever opened',
    tone: 'red',
    unlockHint:
      'Fall to the shadow creatures, mimic traps, or running out of time inside the haunted corridors.',
    epilogueSummary:
      'Your stamina faded and the darkness closed over your beam. By morning, only an empty flashlight casing and one more static whisper remained in the ward.',
    scenes: [
      {
        timestamp: '03:29 AM',
        location: 'QUARANTINE CORRIDOR · SECTOR EAST',
        caption: 'Your flashlight strikes the wet linoleum, flickers twice, and dies.',
        subtext:
          'Every breath echoes too loudly as dragging footsteps converge from both ends of the hallway.',
      },
      {
        timestamp: '03:30 AM',
        location: 'ISOLATION WARD 103',
        caption: 'Pale-blue whispers twist into overlapping crimson voices.',
        subtext:
          'The shadow creature rises right behind your shoulder, cutting off the last patch of stormlight.',
      },
      {
        timestamp: '05:50 AM',
        location: 'RECEPTION NURSE TERMINAL',
        caption: 'A magnetic tape reel clicks over in an empty booth.',
        subtext:
          'Tomorrow another responder will sweep a beam across these halls—and hear your voice calling softly from the dark.',
      },
    ],
  },
  TRUE_ENDING: {
    id: 'TRUE_ENDING',
    tag: 'True Ending',
    title: 'The Whispering Truth',
    subtitle: 'Every clue, file, and objective brought St. Jude into the light',
    tone: 'emerald',
    unlockHint:
      'Escape Level 3 Main Exit after collecting all 3 Hospital Evidence Dossiers, uncovering 6+ UV clues, and completing every station objective.',
    epilogueSummary:
      "With Director Vance's confession reel, Patient #914's surgical ledger, UV forensic logs, and restored breaker telemetry, you escaped intact and forced St. Jude's cover-up into daylight—silencing the hall forever.",
    scenes: [
      {
        timestamp: '03:49 AM',
        location: 'EMERGENCY EXIT BAY · POWER RESTORED',
        caption: 'Full 220V floodlights blaze across the corridor as all three clearance cards lock green.',
        subtext:
          'Caught in the glare of restored emergency arcs, the Hospital Stalker shrieks and dissolves into rain-washed shadow.',
      },
      {
        timestamp: '04:22 AM',
        location: 'HIGHWAY OVERLOOK · DAWN BREAKING',
        caption: 'Thunderclouds part above the ridge while you upload the Terminal logs and Confession Reel.',
        subtext:
          'Patient #914, the ICU lockbox records, and every ultraviolet clue align into an airtight indictment.',
      },
      {
        timestamp: '08:00 AM',
        location: 'ST. JUDE ARCHIVE · CASE CLOSED',
        caption: 'Investigators unseal Ward 103 under bright morning sun. The corridors are finally silent.',
        subtext:
          'No more red mimics. No more trapped echoes. You carried every truth out of Whisper Hall.',
      },
    ],
  },
};

export const ENDING_ORDER: EndingId[] = [
  'NORMAL_ESCAPE',
  'SECRET_ESCAPE',
  'TRUE_ENDING',
  'BAD_ENDING',
];

const STORAGE_KEY = 'whisper_hall_progression_v1';
const PREFS_STORAGE_KEY = 'whisper_hall_preferences_v1';

export function createDefaultPreferences(): PlayerPreferences {
  return {
    difficulty: 'NORMAL',
    newGamePlus: false,
    selectedLevel: 1,
    showTouchControls: true,
  };
}

export function loadPreferences(): PlayerPreferences {
  const def = createDefaultPreferences();
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<PlayerPreferences>;
    return {
      difficulty: normalizeDifficultyMode(parsed.difficulty),
      newGamePlus: Boolean(parsed.newGamePlus),
      selectedLevel:
        parsed.selectedLevel === 1 || parsed.selectedLevel === 2 || parsed.selectedLevel === 3
          ? parsed.selectedLevel
          : 1,
      showTouchControls:
        typeof parsed.showTouchControls === 'boolean'
          ? parsed.showTouchControls
          : true,
    };
  } catch {
    return def;
  }
}

export function savePreferences(prefs: PlayerPreferences): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage restriction
  }
}

export function createDefaultProgression(): SavedProgression {
  return {
    version: 1,
    newGamePlusUnlocked: false,
    unlockedAchievements: [],
    unlockedEndings: [],
    endingUnlockTimes: {},
    unlockedLevels: [1, 2, 3],
    completedLevels: [],
    bestTimes: {},
    discoveredEvidenceIds: [],
    discoveredClueIds: [],
    totalRuns: 0,
  };
}

export function loadProgression(): SavedProgression {
  const def = createDefaultProgression();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<SavedProgression>;
    const validAchIds = new Set(ACHIEVEMENT_CATALOG.map((a) => a.id));
    const completedLevels = Array.isArray(parsed.completedLevels)
      ? parsed.completedLevels.filter((n) => typeof n === 'number')
      : [];
    const unlockedEndings = Array.isArray(parsed.unlockedEndings)
      ? parsed.unlockedEndings.filter((id): id is EndingId => id in ENDING_CATALOG)
      : [];
    const storyCompleted =
      Boolean(parsed.newGamePlusUnlocked) ||
      completedLevels.includes(3) ||
      unlockedEndings.some((e) => e !== 'BAD_ENDING');

    return {
      version: 1,
      newGamePlusUnlocked: storyCompleted,
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements)
        ? parsed.unlockedAchievements.filter((id): id is AchievementId =>
            validAchIds.has(id)
          )
        : [],
      unlockedEndings,
      endingUnlockTimes: parsed.endingUnlockTimes ?? {},
      unlockedLevels: [1, 2, 3],
      completedLevels,
      bestTimes: parsed.bestTimes ?? {},
      discoveredEvidenceIds: Array.isArray(parsed.discoveredEvidenceIds)
        ? parsed.discoveredEvidenceIds
        : [],
      discoveredClueIds: Array.isArray(parsed.discoveredClueIds)
        ? parsed.discoveredClueIds
        : [],
      totalRuns: typeof parsed.totalRuns === 'number' ? parsed.totalRuns : def.totalRuns,
    };
  } catch {
    return def;
  }
}

export function saveProgression(prog: SavedProgression): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prog));
  } catch {
    // Ignore storage quota or private browsing restriction
  }
}

export function determineEnding(
  result: LevelResult,
  progressionBeforeRun: SavedProgression
): EndingId {
  if (result.escapeRoute === 'DEFEAT' || result.healthRemaining <= 0) {
    return 'BAD_ENDING';
  }

  if (result.escapeRoute === 'SECRET_HATCH') {
    return 'SECRET_ESCAPE';
  }

  const evidenceInRun = result.evidenceCollectedIds?.length ?? 0;
  const totalEvidenceInLevel = result.evidenceTotal ?? 0;
  const clues = result.cluesDiscovered ?? 0;
  const objDone = result.objectivesCompleted ?? 0;
  const objTotal = result.objectivesTotal ?? 0;

  if (result.levelId === 3) {
    const allLevel3Evidence =
      totalEvidenceInLevel > 0 && evidenceInRun >= totalEvidenceInLevel;
    const allLevel3Objectives = objTotal > 0 && objDone >= objTotal;
    if (allLevel3Evidence && clues >= 6 && allLevel3Objectives) {
      return 'TRUE_ENDING';
    }

    const totalCampaignEvidence = new Set([
      ...progressionBeforeRun.discoveredEvidenceIds,
      ...(result.evidenceCollectedIds ?? []),
    ]).size;

    if ((evidenceInRun >= 2 && clues >= 4) || totalCampaignEvidence >= 5) {
      return 'SECRET_ESCAPE';
    }

    return 'NORMAL_ESCAPE';
  }

  return 'NORMAL_ESCAPE';
}

export function recordRunProgression(
  result: LevelResult,
  isVictory: boolean,
  newClueIds: string[]
): {
  progression: SavedProgression;
  endingId: EndingId | undefined;
  isNewEnding: boolean;
  newlyUnlockedAchievements: AchievementId[];
} {
  const prev = loadProgression();
  const next: SavedProgression = {
    ...prev,
    unlockedAchievements: [...prev.unlockedAchievements],
    unlockedEndings: [...prev.unlockedEndings],
    endingUnlockTimes: { ...prev.endingUnlockTimes },
    unlockedLevels: [1, 2, 3],
    completedLevels: [...prev.completedLevels],
    bestTimes: { ...prev.bestTimes },
    discoveredEvidenceIds: [...prev.discoveredEvidenceIds],
    discoveredClueIds: [...prev.discoveredClueIds],
    totalRuns: prev.totalRuns + 1,
  };

  for (const evId of result.evidenceCollectedIds ?? []) {
    if (!next.discoveredEvidenceIds.includes(evId)) {
      next.discoveredEvidenceIds.push(evId);
    }
  }
  for (const clueId of newClueIds) {
    if (!next.discoveredClueIds.includes(clueId)) {
      next.discoveredClueIds.push(clueId);
    }
  }

  if (isVictory) {
    if (!next.completedLevels.includes(result.levelId)) {
      next.completedLevels.push(result.levelId);
    }
    const prevBest = next.bestTimes[result.levelId];
    if (prevBest === undefined || result.elapsedTime < prevBest) {
      next.bestTimes[result.levelId] = result.elapsedTime;
    }
    if (result.levelId === 3) {
      next.newGamePlusUnlocked = true;
    }
  }

  let endingId: EndingId | undefined = undefined;
  let isNewEnding = false;
  if (!isVictory || result.levelId === 3) {
    endingId = determineEnding(
      {
        ...result,
        escapeRoute: !isVictory ? 'DEFEAT' : result.escapeRoute ?? 'MAIN_EXIT',
      },
      prev
    );
    if (!next.unlockedEndings.includes(endingId)) {
      next.unlockedEndings.push(endingId);
      next.endingUnlockTimes[endingId] = new Date().toISOString();
      isNewEnding = true;
    }
  }

  // Evaluate achievements while preserving all previously unlocked achievements
  const newlyUnlockedAchievements: AchievementId[] = [];
  const grant = (ach: AchievementId) => {
    if (!next.unlockedAchievements.includes(ach)) {
      next.unlockedAchievements.push(ach);
      newlyUnlockedAchievements.push(ach);
    }
  };

  if (isVictory) {
    grant('FIRST_ESCAPE');
    if (result.healthRemaining >= 100) {
      grant('GHOST_RUNNER');
    }
    if (result.difficulty === 'HARD' || result.difficulty === 'NIGHTMARE') {
      grant('HARDENED');
    }
    if (result.levelId === 3 && result.difficulty === 'NIGHTMARE') {
      grant('NIGHTMARE_CLEAR');
    }
    if (result.levelId === 3 && result.isNewGamePlus) {
      grant('NG_PLUS_CLEAR');
    }
  }
  if (endingId === 'SECRET_ESCAPE') grant('SECRET_TUNNEL');
  if (endingId === 'TRUE_ENDING') grant('TRUE_SURVIVOR');
  if (next.discoveredEvidenceIds.length >= CAMPAIGN_EVIDENCE_CATALOG.length) {
    grant('COLLECTOR');
  }

  saveProgression(next);
  return { progression: next, endingId, isNewEnding, newlyUnlockedAchievements };
}
