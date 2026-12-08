import type { LevelConfig } from './types';

export function createLevel(levelId: number): LevelConfig {
  if (levelId === 1) {
    return createLevel1Training();
  }
  if (levelId === 3) {
    return createLevel3Hospital();
  }
  return createLevel2Haunted();
}

export const LEVEL_METADATA = [
  {
    id: 1,
    name: 'Level 1 · Whisper Training',
    shortName: 'Whisper Training',
    difficulty: 'Introductory',
    timed: false,
    timeLabel: 'No Time Limit',
    description:
      'Enter the darkened west corridor with no time pressure. Learn to read faint blue whisper echoes, orient your flashlight, and locate the true exit door.',
  },
  {
    id: 2,
    name: 'Level 2 · The Haunted Corridor',
    shortName: 'The Haunted Corridor',
    difficulty: 'Medium · Timed',
    timed: true,
    timeLabel: '95s Survival Timer',
    description:
      'Navigate a collapsing east wing before the timer expires. Distinguish true blue whispers from crimson mimic traps while evading patrolling shadow blockers.',
  },
  {
    id: 3,
    name: 'Level 3 · The Abandoned Hospital',
    shortName: 'The Abandoned Hospital',
    difficulty: 'Hard · Survival',
    timed: false,
    timeLabel: '3 Cards + Power Escape',
    description:
      'Search patient rooms, broken elevators, and the operation theatre for 3 access cards. Hide from the stalking hospital monster, restore emergency power, and escape.',
  },
] as const;

function createLevel1Training(): LevelConfig {
  const W = 1080;
  const H = 620;
  const T = 28;

  return {
    id: 1,
    name: 'Level 1 · Whisper Training',
    subtitle: 'West Quarantine Wing',
    description:
      'Follow the faint blue whispers through the corridor obstacles to locate the unlocked exit door.',
    worldWidth: W,
    worldHeight: H,
    singleScreen: true,
    timeLimitSeconds: null,
    playerStart: { x: 96, y: 310 },
    playerStartAngle: 0,
    obstacles: [
      // Outer boundary walls
      { x: 0, y: 0, w: W, h: T, kind: 'wall' },
      { x: 0, y: H - T, w: W, h: T, kind: 'wall' },
      { x: 0, y: 0, w: T, h: H, kind: 'wall' },
      { x: W - T, y: 0, w: T, h: H, kind: 'wall' },

      // Corridor partitions & simple obstacles
      { x: 245, y: T, w: 30, h: 170, kind: 'wall' },
      { x: 245, y: 390, w: 30, h: H - 390 - T, kind: 'wall' },

      // Overturned gurney in upper lane
      { x: 425, y: 125, w: 120, h: 48, kind: 'gurney', label: 'Gurney' },

      // Central dividing wall creating upper/lower route choice
      { x: 440, y: 270, w: 220, h: 46, kind: 'wall' },

      // Lockers & crates in lower lane
      { x: 520, y: 455, w: 96, h: 46, kind: 'locker', label: 'Lockers' },

      // East fork divider
      { x: 765, y: 245, w: 32, h: 135, kind: 'pillar' },
      { x: 870, y: 95, w: 68, h: 48, kind: 'crate' },
    ],
    doors: [
      {
        id: 'l1-decoy-top',
        x: W - T - 14,
        y: 105,
        w: 22,
        h: 96,
        label: 'Ward B · Sealed',
        isTrueExit: false,
        isLocked: true,
        emitsFalseWhisper: false,
        facing: 'left',
      },
      {
        id: 'l1-exit-bottom',
        x: W - T - 14,
        y: 420,
        w: 22,
        h: 96,
        label: 'Stairwell Exit',
        isTrueExit: true,
        isLocked: false,
        emitsFalseWhisper: false,
        facing: 'left',
      },
    ],
    ceilingLights: [
      {
        id: 'l1-light-1',
        x: 150,
        y: 310,
        radius: 175,
        color: 'blue',
        flickerSpeed: 2.2,
        dutyCycle: 0.92,
        phase: 0.2,
      },
      {
        id: 'l1-light-2',
        x: 540,
        y: 195,
        radius: 160,
        color: 'blue',
        flickerSpeed: 4.1,
        dutyCycle: 0.72,
        phase: 1.4,
      },
      {
        id: 'l1-light-3',
        x: 840,
        y: 445,
        radius: 170,
        color: 'amber',
        flickerSpeed: 3.4,
        dutyCycle: 0.82,
        phase: 2.7,
      },
    ],
    whisperWaypoints: [
      {
        id: 'l1-wp-1',
        x: 340,
        y: 235,
        order: 1,
        hintText: 'A faint blue whisper drifts from ahead-left...',
      },
      {
        id: 'l1-wp-2',
        x: 690,
        y: 215,
        order: 2,
        hintText: 'Follow the echo past the central wall...',
      },
      {
        id: 'l1-wp-3',
        x: 880,
        y: 455,
        order: 3,
        hintText: 'The whisper grows clearer near the lower east door.',
      },
      {
        id: 'l1-wp-exit',
        x: W - 46,
        y: 468,
        order: 4,
        hintText: 'You found the Stairwell Exit. Press E to escape.',
      },
    ],
    movingBlockers: [],
    shadows: [
      {
        id: 'l1-shadow-1',
        x: 700,
        y: 115,
        driftVx: -12,
        driftVy: 4,
        alpha: 0,
        active: false,
        cooldown: 4,
      },
    ],
    puddles: [
      { x: 350, y: 345, rx: 46, ry: 22 },
      { x: 750, y: 470, rx: 52, ry: 24 },
    ],
    windows: [
      { x: 140, y: 8, w: 72, h: 14 },
      { x: 460, y: 8, w: 72, h: 14 },
      { x: 780, y: 8, w: 72, h: 14 },
      { x: 360, y: H - 22, w: 72, h: 14 },
      { x: 680, y: H - 22, w: 72, h: 14 },
    ],
    batteryPickups: [
      {
        id: 'l1-bat-1',
        label: 'Spare Battery Cell (+45%)',
        x: 375,
        y: 120,
        chargeAmount: 45,
        collected: false,
      },
    ],
    bloodStains: [
      {
        x: 485,
        y: 215,
        rx: 26,
        ry: 14,
        angle: -0.1,
        clueText: 'UV CLUE: CASE DIAL 2-4-6',
        hiddenUntilLit: true,
      },
      {
        x: 760,
        y: 410,
        rx: 28,
        ry: 16,
        angle: 0.15,
        clueText: 'UV CLUE: KEYPAD PIN 4829 · EXIT SE',
        hiddenUntilLit: true,
      },
    ],
    puzzleStations: [
      {
        id: 'l1-combo-case',
        type: 'combination',
        x: 640,
        y: 120,
        w: 46,
        h: 32,
        label: 'Emergency Supply Case',
        subtitle: '3-Dial Combination Lock',
        code: '246',
        hints: [
          'Shine your flashlight across the floor south of the gurney to uncover UV ink.',
          'The hidden UV clue reads: CASE DIAL 2-4-6.',
        ],
        rewardText: '+45% Flashlight Battery restored',
        solved: false,
      },
      {
        id: 'l1-keypad-box',
        type: 'keypad',
        x: 785,
        y: 495,
        w: 44,
        h: 34,
        label: 'Quarantine Med-Cabinet',
        subtitle: '4-Digit Security Keypad',
        code: '4829',
        hints: [
          'Sweep your beam northwest of the east fork pillar for a UV PIN code.',
          'Enter PIN 4829 on the keypad.',
        ],
        rewardText: '+30 Health & +40% Flashlight Battery',
        solved: false,
      },
    ],
    tutorialPrompts: [
      {
        id: 'tut-move',
        x: 100,
        y: 310,
        radius: 130,
        text: 'Use WASD or Arrow Keys to walk. Press B or scroll Mouse Wheel to adjust brightness.',
      },
      {
        id: 'tut-mid',
        x: 540,
        y: 205,
        radius: 130,
        text: 'Directional whispers shift left, right, ahead, and behind. Shine your beam to uncover hidden UV clues.',
      },
      {
        id: 'tut-door',
        x: 960,
        y: 468,
        radius: 130,
        text: 'Stand close to the Exit Door and press E (or tap Interact) to escape.',
      },
    ],
  };
}

function createLevel2Haunted(): LevelConfig {
  const W = 2040;
  const H = 780;
  const T = 28;

  // Dynamically choose whether North-East or South-East wing holds the true exit
  // so players must genuinely follow directional whispers!
  const northExitIsTrue = Math.random() < 0.5;

  return {
    id: 2,
    name: 'Level 2 · The Haunted Corridor',
    subtitle: 'East Isolation Sector',
    description:
      'Survive the haunted corridor before time runs out. Follow steady pale-blue whispers, ignore crimson mimic whispers, and evade patrolling blockers.',
    worldWidth: W,
    worldHeight: H,
    singleScreen: false,
    timeLimitSeconds: 95,
    playerStart: { x: 96, y: 390 },
    playerStartAngle: 0,
    obstacles: [
      // Outer boundary walls
      { x: 0, y: 0, w: W, h: T, kind: 'wall' },
      { x: 0, y: H - T, w: W, h: T, kind: 'wall' },
      { x: 0, y: 0, w: T, h: H, kind: 'wall' },
      { x: W - T, y: 0, w: T, h: H, kind: 'wall' },

      // Entry airlock baffles
      { x: 250, y: T, w: 30, h: 215, kind: 'wall' },
      { x: 250, y: 515, w: 30, h: H - 515 - T, kind: 'wall' },
      { x: 405, y: 280, w: 96, h: 48, kind: 'gurney' },

      // Section 1 alcove dividers (North & South side wings)
      { x: 590, y: T, w: 30, h: 170, kind: 'wall' },
      { x: 590, y: 310, w: 30, h: 175, kind: 'wall' },
      { x: 590, y: 600, w: 30, h: H - 600 - T, kind: 'wall' },

      // Mid-corridor pillar hall
      { x: 830, y: 185, w: 54, h: 54, kind: 'pillar' },
      { x: 830, y: 525, w: 54, h: 54, kind: 'pillar' },
      { x: 1010, y: 345, w: 120, h: 54, kind: 'locker' },

      // Section 2 quarantine partition
      { x: 1245, y: T, w: 32, h: 240, kind: 'wall' },
      { x: 1245, y: 405, w: 32, h: 170, kind: 'wall' },
      { x: 1245, y: 675, w: 32, h: H - 675 - T, kind: 'wall' },

      // Debris & crates before final wing split
      { x: 1465, y: 155, w: 86, h: 48, kind: 'crate' },
      { x: 1495, y: 575, w: 112, h: 46, kind: 'gurney' },

      // Final east wing fork wall separating North-East and South-East corridors
      { x: 1690, y: 295, w: 320, h: 175, kind: 'wall' },
    ],
    doors: [
      {
        id: 'l2-decoy-north-alcove',
        x: 420,
        y: T - 6,
        w: 88,
        h: 22,
        label: 'Morgue Intake',
        isTrueExit: false,
        emitsFalseWhisper: true,
        facing: 'down',
      },
      {
        id: 'l2-decoy-south-alcove',
        x: 1020,
        y: H - T - 16,
        w: 88,
        h: 22,
        label: 'Boiler Shaft',
        isTrueExit: false,
        emitsFalseWhisper: true,
        facing: 'up',
      },
      {
        id: 'l2-wing-north',
        x: W - T - 14,
        y: 115,
        w: 22,
        h: 104,
        label: northExitIsTrue ? 'North Fire Escape' : 'North Fire Escape',
        isTrueExit: northExitIsTrue,
        emitsFalseWhisper: !northExitIsTrue,
        facing: 'left',
      },
      {
        id: 'l2-wing-south',
        x: W - T - 14,
        y: 550,
        w: 22,
        h: 104,
        label: !northExitIsTrue ? 'South Fire Escape' : 'South Fire Escape',
        isTrueExit: !northExitIsTrue,
        emitsFalseWhisper: northExitIsTrue,
        facing: 'left',
      },
    ],
    ceilingLights: [
      {
        id: 'l2-l1',
        x: 170,
        y: 390,
        radius: 175,
        color: 'blue',
        flickerSpeed: 3.1,
        dutyCycle: 0.85,
        phase: 0.1,
      },
      {
        id: 'l2-l2',
        x: 465,
        y: 160,
        radius: 165,
        color: 'red',
        flickerSpeed: 6.4,
        dutyCycle: 0.56,
        phase: 1.2,
      },
      {
        id: 'l2-l3',
        x: 740,
        y: 390,
        radius: 185,
        color: 'blue',
        flickerSpeed: 4.8,
        dutyCycle: 0.68,
        phase: 2.3,
      },
      {
        id: 'l2-l4',
        x: 1065,
        y: 560,
        radius: 170,
        color: 'red',
        flickerSpeed: 7.2,
        dutyCycle: 0.52,
        phase: 0.8,
      },
      {
        id: 'l2-l5',
        x: 1410,
        y: 340,
        radius: 195,
        color: 'blue',
        flickerSpeed: 5.5,
        dutyCycle: 0.6,
        phase: 3.1,
      },
      {
        id: 'l2-l6',
        x: 1840,
        y: 170,
        radius: 170,
        color: 'red',
        flickerSpeed: 6.1,
        dutyCycle: 0.55,
        phase: 1.7,
      },
      {
        id: 'l2-l7',
        x: 1840,
        y: 600,
        radius: 170,
        color: 'blue',
        flickerSpeed: 5.9,
        dutyCycle: 0.62,
        phase: 2.9,
      },
    ],
    whisperWaypoints: [
      {
        id: 'l2-wp-1',
        x: 540,
        y: 245,
        order: 1,
        hintText: 'Cold blue echoes draw you east past the gurney...',
      },
      {
        id: 'l2-wp-2',
        x: 920,
        y: 265,
        order: 2,
        hintText: 'Avoid the red mimic whispers—keep moving east.',
      },
      {
        id: 'l2-wp-3',
        x: 1365,
        y: 335,
        order: 3,
        hintText: 'Through the quarantine breach... listen closely at the fork.',
      },
      {
        id: 'l2-wp-4',
        x: 1640,
        y: northExitIsTrue ? 175 : 600,
        order: 4,
        hintText: northExitIsTrue
          ? 'The true whisper pulls sharply LEFT toward the upper wing!'
          : 'The true whisper pulls sharply RIGHT toward the lower wing!',
      },
      {
        id: 'l2-wp-exit',
        x: W - 44,
        y: northExitIsTrue ? 168 : 602,
        order: 5,
        hintText: 'The Fire Escape hums behind this door. Press E to escape!',
      },
    ],
    movingBlockers: [
      {
        id: 'mb-1',
        x: 520,
        y: 440,
        radius: 23,
        waypoints: [
          { x: 520, y: 170 },
          { x: 520, y: 635 },
        ],
        currentWaypoint: 0,
        speed: 138,
        patrolForward: true,
        kind: 'stalker',
        damage: 25,
        pauseTimer: 0,
      },
      {
        id: 'mb-2',
        x: 940,
        y: 160,
        radius: 24,
        waypoints: [
          { x: 730, y: 145 },
          { x: 1135, y: 145 },
          { x: 1135, y: 270 },
          { x: 730, y: 270 },
        ],
        currentWaypoint: 1,
        speed: 152,
        patrolForward: true,
        kind: 'phantom',
        damage: 25,
        pauseTimer: 0,
      },
      {
        id: 'mb-3',
        x: 1120,
        y: 590,
        radius: 23,
        waypoints: [
          { x: 725, y: 640 },
          { x: 1165, y: 640 },
        ],
        currentWaypoint: 1,
        speed: 162,
        patrolForward: true,
        kind: 'stalker',
        damage: 25,
        pauseTimer: 0,
      },
      {
        id: 'mb-4',
        x: 1615,
        y: 385,
        radius: 26,
        waypoints: [
          { x: 1615, y: 130 },
          { x: 1615, y: 645 },
        ],
        currentWaypoint: 0,
        speed: 172,
        patrolForward: true,
        kind: 'gate',
        damage: 30,
        pauseTimer: 0,
      },
    ],
    shadows: [
      {
        id: 'l2-s1',
        x: 340,
        y: 120,
        driftVx: 14,
        driftVy: 3,
        alpha: 0,
        active: false,
        cooldown: 3,
      },
      {
        id: 'l2-s2',
        x: 780,
        y: 660,
        driftVx: -18,
        driftVy: -5,
        alpha: 0,
        active: false,
        cooldown: 5,
      },
      {
        id: 'l2-s3',
        x: 1340,
        y: 150,
        driftVx: 10,
        driftVy: 12,
        alpha: 0,
        active: false,
        cooldown: 4,
      },
      {
        id: 'l2-s4',
        x: 1780,
        y: 175,
        driftVx: -14,
        driftVy: 6,
        alpha: 0,
        active: false,
        cooldown: 6,
      },
      {
        id: 'l2-s5',
        x: 1790,
        y: 615,
        driftVx: -12,
        driftVy: -8,
        alpha: 0,
        active: false,
        cooldown: 5,
      },
    ],
    puddles: [
      { x: 315, y: 430, rx: 45, ry: 20 },
      { x: 745, y: 390, rx: 58, ry: 26 },
      { x: 1185, y: 335, rx: 46, ry: 22 },
      { x: 1560, y: 390, rx: 54, ry: 25 },
      { x: 1860, y: 580, rx: 44, ry: 20 },
    ],
    batteryPickups: [
      {
        id: 'l2-bat-1',
        label: 'AA Battery Pack (+45%)',
        x: 350,
        y: 635,
        chargeAmount: 45,
        collected: false,
      },
      {
        id: 'l2-bat-2',
        label: 'Lithium Cell (+50%)',
        x: 935,
        y: 370,
        chargeAmount: 50,
        collected: false,
      },
      {
        id: 'l2-bat-3',
        label: 'Emergency Cell (+50%)',
        x: 1525,
        y: 270,
        chargeAmount: 50,
        collected: false,
      },
    ],
    bloodStains: [
      {
        x: 465,
        y: 120,
        rx: 26,
        ry: 15,
        angle: -0.2,
        clueText: 'UV WARNING: MIMIC TRAP ABOVE',
        hiddenUntilLit: true,
      },
      {
        x: 895,
        y: 365,
        rx: 28,
        ry: 16,
        angle: 0.12,
        clueText: 'UV CODE: OVERRIDE PIN 3174',
        hiddenUntilLit: true,
      },
      {
        x: 1640,
        y: 382,
        rx: 32,
        ry: 18,
        angle: 0,
        clueText: northExitIsTrue
          ? 'UV SIGN: EXIT NORTH-EAST ↑'
          : 'UV SIGN: EXIT SOUTH-EAST ↓',
        hiddenUntilLit: true,
      },
    ],
    puzzleStations: [
      {
        id: 'l2-keypad-override',
        type: 'keypad',
        x: 1150,
        y: 340,
        w: 44,
        h: 36,
        label: 'Containment Security Keypad',
        subtitle: 'Corridor Stalker Override',
        code: '3174',
        hints: [
          'Look near the mid-corridor pillars with your flashlight for the UV override PIN.',
          'Enter 3174 to stun corridor stalkers for 14 seconds and recharge +45% battery.',
        ],
        rewardText: 'Stalkers stunned for 14s · +45% Battery',
        solved: false,
      },
      {
        id: 'l2-terminal-east',
        type: 'terminal',
        x: 1380,
        y: 120,
        w: 48,
        h: 38,
        label: 'East Sector Terminal',
        subtitle: 'St. Jude Security Node',
        code: northExitIsTrue ? 'NORTH' : 'SOUTH',
        hints: [
          'Run the WING_SCAN command or read the Security Log to verify the real exit route.',
          'Run SURGE_LIGHTS to stabilize corridor lights for 20 seconds.',
        ],
        rewardText: 'True Exit Wing Verified · Lights Stabilized',
        solved: false,
      },
    ],
    windows: [
      { x: 130, y: 8, w: 80, h: 14 },
      { x: 720, y: 8, w: 80, h: 14 },
      { x: 1380, y: 8, w: 80, h: 14 },
      { x: 1810, y: 8, w: 80, h: 14 },
      { x: 380, y: H - 22, w: 80, h: 14 },
      { x: 1420, y: H - 22, w: 80, h: 14 },
      { x: 1810, y: H - 22, w: 80, h: 14 },
    ],
  };
}

function createLevel3Hospital(): LevelConfig {
  const W = 2240;
  const H = 1080;
  const T = 28;

  return {
    id: 3,
    name: 'Level 3 · The Abandoned Hospital',
    subtitle: 'St. Jude Quarantine Wing',
    description:
      'Find 3 hidden access cards, hide from the hospital shadow creature, restore emergency breaker power, and escape through the emergency exit.',
    worldWidth: W,
    worldHeight: H,
    singleScreen: false,
    timeLimitSeconds: null,
    playerStart: { x: 105, y: 540 },
    playerStartAngle: 0,
    obstacles: [
      // Outer hospital perimeter
      { x: 0, y: 0, w: W, h: T, kind: 'wall' },
      { x: 0, y: H - T, w: W, h: T, kind: 'wall' },
      { x: 0, y: 0, w: T, h: H, kind: 'wall' },
      { x: W - T, y: 0, w: T, h: H, kind: 'wall' },

      // NORTH WING CORRIDOR WALL (y = 400..424) with doorways into 4 rooms
      // Lobby doorway: 210..315 | Rm101 doorway: 660..765 | Rm102 doorway: 1140..1245 | Theatre doorway: 1690..1810
      { x: T, y: 400, w: 182, h: 24, kind: 'wall' },
      { x: 315, y: 400, w: 345, h: 24, kind: 'wall' },
      { x: 765, y: 400, w: 375, h: 24, kind: 'wall' },
      { x: 1245, y: 400, w: 445, h: 24, kind: 'wall' },
      { x: 1810, y: 400, w: W - T - 1810, h: 24, kind: 'wall' },

      // North Wing internal room walls
      { x: 480, y: T, w: 24, h: 400 - T, kind: 'wall' },
      { x: 940, y: T, w: 24, h: 400 - T, kind: 'wall' },
      { x: 1440, y: T, w: 24, h: 400 - T, kind: 'wall' },

      // SOUTH WING CORRIDOR WALL (y = 656..680) with doorways into 3 rooms
      // Reception doorway: 300..405 | ICU doorway: 1000..1110 | Generator doorway: 1620..1735
      { x: T, y: 656, w: 272, h: 24, kind: 'wall' },
      { x: 405, y: 656, w: 595, h: 24, kind: 'wall' },
      { x: 1110, y: 656, w: 510, h: 24, kind: 'wall' },
      { x: 1735, y: 656, w: W - T - 1735, h: 24, kind: 'wall' },

      // South Wing internal room walls
      { x: 680, y: 680, w: 24, h: H - T - 680, kind: 'wall' },
      { x: 1440, y: 680, w: 24, h: H - T - 680, kind: 'wall' },

      // Broken Elevators (North-West Elevator Lobby)
      { x: 140, y: T + 6, w: 120, h: 46, kind: 'elevator', label: 'Elevator A · Jammed' },
      { x: 280, y: T + 6, w: 120, h: 46, kind: 'elevator', label: 'Elevator B · Offline' },

      // Patient Room 101 props
      { x: 760, y: 86, w: 96, h: 48, kind: 'bed' },
      { x: 560, y: 245, w: 92, h: 44, kind: 'gurney' },

      // Patient Room 102 props
      { x: 1020, y: 240, w: 96, h: 48, kind: 'bed' },
      { x: 1255, y: 110, w: 72, h: 44, kind: 'crate' },

      // Emergency Operation Theatre props
      { x: 1765, y: 165, w: 128, h: 58, kind: 'surgicalTable', label: 'Operating Table' },
      { x: 2040, y: 235, w: 82, h: 46, kind: 'gurney' },
      { x: 1580, y: 250, w: 52, h: 52, kind: 'pillar' },

      // South-West Reception props
      { x: 105, y: 740, w: 130, h: 46, kind: 'locker' },
      { x: 475, y: 830, w: 96, h: 48, kind: 'crate' },

      // ICU Ward 103 props
      { x: 950, y: 895, w: 96, h: 48, kind: 'bed' },
      { x: 1220, y: 775, w: 96, h: 48, kind: 'bed' },

      // Generator & Power Room props
      { x: 1810, y: 770, w: 94, h: 58, kind: 'pillar', label: 'Turbine' },
      { x: 1810, y: 905, w: 94, h: 58, kind: 'pillar', label: 'Transformer' },

      // Central Corridor subtle cover obstacles (leaves y=490..595 clear for stalker patrol)
      { x: 580, y: 440, w: 84, h: 36, kind: 'gurney' },
      { x: 1365, y: 604, w: 88, h: 36, kind: 'gurney' },
    ],
    doors: [
      {
        id: 'l3-emergency-exit',
        x: W - T - 14,
        y: 482,
        w: 22,
        h: 116,
        label: 'Emergency Hospital Exit',
        isTrueExit: true,
        isLocked: true,
        emitsFalseWhisper: false,
        facing: 'left',
      },
      // Swinging / eerie hospital room doors (open automatically as player approaches!)
      {
        id: 'l3-autodoor-rm101',
        x: 668,
        y: 400,
        w: 88,
        h: 14,
        label: 'Room 101 Door',
        isTrueExit: false,
        facing: 'down',
        isSwinging: true,
        swingOpen: false,
        swingCooldown: 0,
      },
      {
        id: 'l3-autodoor-icu',
        x: 1010,
        y: 666,
        w: 92,
        h: 14,
        label: 'ICU 103 Door',
        isTrueExit: false,
        facing: 'up',
        isSwinging: true,
        swingOpen: false,
        swingCooldown: 0,
      },
      {
        id: 'l3-autodoor-theatre',
        x: 1700,
        y: 400,
        w: 100,
        h: 14,
        label: 'Operation Theatre Door',
        isTrueExit: false,
        facing: 'down',
        isSwinging: true,
        swingOpen: false,
        swingCooldown: 0,
      },
    ],
    ceilingLights: [
      { id: 'l3-c1', x: 180, y: 540, radius: 185, color: 'blue', flickerSpeed: 2.8, dutyCycle: 0.85, phase: 0.2 },
      { id: 'l3-c2', x: 760, y: 540, radius: 185, color: 'blue', flickerSpeed: 4.5, dutyCycle: 0.65, phase: 1.1 },
      { id: 'l3-c3', x: 1380, y: 540, radius: 185, color: 'red', flickerSpeed: 5.8, dutyCycle: 0.58, phase: 2.2 },
      { id: 'l3-c4', x: 2040, y: 540, radius: 195, color: 'red', flickerSpeed: 3.4, dutyCycle: 0.72, phase: 0.7 },
      { id: 'l3-elev', x: 260, y: 180, radius: 175, color: 'red', flickerSpeed: 7.4, dutyCycle: 0.48, phase: 1.5 },
      { id: 'l3-rm101', x: 700, y: 200, radius: 165, color: 'blue', flickerSpeed: 3.9, dutyCycle: 0.7, phase: 2.9 },
      { id: 'l3-rm102', x: 1180, y: 190, radius: 165, color: 'blue', flickerSpeed: 4.8, dutyCycle: 0.62, phase: 0.4 },
      { id: 'l3-theatre', x: 1820, y: 190, radius: 220, color: 'amber', flickerSpeed: 6.2, dutyCycle: 0.75, phase: 1.9 },
      { id: 'l3-rec', x: 320, y: 860, radius: 175, color: 'blue', flickerSpeed: 3.1, dutyCycle: 0.76, phase: 0.9 },
      { id: 'l3-icu', x: 1060, y: 850, radius: 175, color: 'blue', flickerSpeed: 5.1, dutyCycle: 0.6, phase: 2.5 },
      { id: 'l3-power', x: 1960, y: 860, radius: 190, color: 'amber', flickerSpeed: 4.2, dutyCycle: 0.78, phase: 1.3 },
    ],
    whisperWaypoints: [
      {
        id: 'l3-wp-exit',
        x: W - 48,
        y: 540,
        order: 1,
        hintText: 'Follow whispers to find 3 Access Cards, then restore Generator Power.',
      },
    ],
    movingBlockers: [],
    shadows: [
      { id: 'l3-sh1', x: 640, y: 140, driftVx: 10, driftVy: 8, alpha: 0, active: false, cooldown: 4 },
      { id: 'l3-sh2', x: 1120, y: 860, driftVx: -14, driftVy: -6, alpha: 0, active: false, cooldown: 6 },
      { id: 'l3-sh3', x: 1880, y: 130, driftVx: -12, driftVy: 10, alpha: 0, active: false, cooldown: 5 },
      { id: 'l3-sh4', x: 360, y: 920, driftVx: 14, driftVy: -6, alpha: 0, active: false, cooldown: 7 },
    ],
    puddles: [
      { x: 460, y: 540, rx: 52, ry: 22 },
      { x: 960, y: 530, rx: 58, ry: 24 },
      { x: 1560, y: 540, rx: 56, ry: 26 },
      { x: 1740, y: 310, rx: 48, ry: 22 },
      { x: 1060, y: 760, rx: 46, ry: 20 },
    ],
    windows: [
      { x: 540, y: 8, w: 80, h: 14 },
      { x: 1080, y: 8, w: 80, h: 14 },
      { x: 1620, y: 8, w: 80, h: 14 },
      { x: 2020, y: 8, w: 80, h: 14 },
      { x: 240, y: H - 22, w: 80, h: 14 },
      { x: 860, y: H - 22, w: 80, h: 14 },
      { x: 1600, y: H - 22, w: 80, h: 14 },
    ],
    accessCards: [
      {
        id: 'card-elevator',
        label: 'Security Master Card',
        x: 118,
        y: 145,
        color: 'cyan',
        collected: false,
        lockedByPuzzleId: 'l3-elevator-combo',
      },
      {
        id: 'card-ward',
        label: 'Ward Keycard 102',
        x: 1125,
        y: 121,
        color: 'blue',
        collected: false,
        lockedByPuzzleId: 'l3-symbol-vault',
      },
      {
        id: 'card-theatre',
        label: 'Surgical Wing Card',
        x: 2060,
        y: 125,
        color: 'amber',
        collected: false,
        lockedByPuzzleId: 'l3-theatre-terminal',
      },
    ],
    keyItems: [
      {
        id: 'key-brass-master',
        label: 'Brass ICU Supply Key',
        x: 405,
        y: 915,
        collected: false,
      },
    ],
    puzzleStations: [
      {
        id: 'l3-elevator-combo',
        type: 'combination',
        x: 96,
        y: 126,
        w: 48,
        h: 38,
        label: 'Elevator Maintenance Safe',
        subtitle: '3-Dial Combination Lock',
        code: '528',
        hints: [
          'Shine your flashlight inside the Elevator Lobby or check the Reception Computer Terminal.',
          'Set the three dials to 5 - 2 - 8 to unlock Security Master Card.',
        ],
        rewardText: 'Unlocked Security Master Card (1/3)',
        grantsCardId: 'card-elevator',
        solved: false,
      },
      {
        id: 'l3-symbol-vault',
        type: 'symbols',
        x: 1100,
        y: 102,
        w: 50,
        h: 38,
        label: 'Ward 102 Symbol Lockbox',
        subtitle: 'Hidden UV Glyph Sequence',
        code: 'moon,eye,bio',
        hints: [
          'Check Patient Room 101 & Room 102 floors with your flashlight for UV glyphs (or Reception Terminal logs).',
          'Select in order: 1. Crescent Moon, 2. All-Seeing Eye, 3. Biohazard.',
        ],
        rewardText: 'Unlocked Ward Keycard 102 (2/3)',
        grantsCardId: 'card-ward',
        solved: false,
      },
      {
        id: 'l3-theatre-terminal',
        type: 'terminal',
        x: 2035,
        y: 105,
        w: 52,
        h: 40,
        label: 'Surgical Wing Terminal',
        subtitle: 'St. Jude Theatre Console',
        code: '914',
        hints: [
          'Inspect the UV blood chart near the Operating Table or run CHART inside the terminal.',
          'Enter Surgical Authorization Code 914 and press DISPENSE CARD.',
        ],
        rewardText: 'Dispensed Surgical Wing Card (3/3)',
        grantsCardId: 'card-theatre',
        solved: false,
      },
      {
        id: 'l3-reception-terminal',
        type: 'terminal',
        x: 265,
        y: 740,
        w: 50,
        h: 38,
        label: 'Reception Nurse Terminal',
        subtitle: 'Hospital Archives & Med-Stash',
        code: 'RECEPTION',
        hints: [
          'Click LOGS or CODES inside the terminal to inspect elevator combinations and ward glyph notes.',
          'Run UNLOCK_MEDKIT to dispense +30 Health inside Reception.',
        ],
        rewardText: 'Archives Read · +30 Emergency Medkit',
        solved: false,
      },
      {
        id: 'l3-icu-keybox',
        type: 'keycard',
        x: 845,
        y: 745,
        w: 48,
        h: 36,
        label: 'ICU Locked Supply Chest',
        subtitle: 'Requires Brass ICU Key (Reception)',
        code: 'KEY_ONLY',
        hints: [
          'Search South-West Reception near the crates for the gleaming Brass ICU Supply Key.',
          'Bring the Brass Key here and turn the lock cylinder to claim +50 HP & +60% Battery.',
        ],
        rewardText: '+50 Health & +60% Battery restored',
        requiresKeyId: 'key-brass-master',
        solved: false,
      },
      {
        id: 'l3-emergency-exit',
        type: 'keycard',
        x: W - T - 46,
        y: 510,
        w: 36,
        h: 60,
        label: 'Emergency Exit Card Console',
        subtitle: 'Insert 3 Access Cards in Order',
        code: 'card-elevator,card-ward,card-theatre',
        hints: [
          'Collect all 3 Access Cards and restore 220V Generator Power in the South-East.',
          'Insert cards in wing order: 1. Cyan Security -> 2. Blue Ward 102 -> 3. Amber Surgical.',
        ],
        rewardText: 'Emergency Hospital Exit Unsealed!',
        solved: false,
        isExitGate: true,
      },
    ],
    hidingSpots: [
      { id: 'hide-elev', x: 388, y: 105, w: 54, h: 42, label: 'Supply Cabinet', kind: 'cabinet' },
      { id: 'hide-rm101', x: 535, y: 86, w: 72, h: 46, label: 'Ward 101 Bed', kind: 'wardBed' },
      { id: 'hide-rm102', x: 1345, y: 80, w: 54, h: 42, label: 'Storage Cabinet', kind: 'cabinet' },
      { id: 'hide-theatre', x: 1495, y: 80, w: 54, h: 42, label: 'Theatre Locker', kind: 'cabinet' },
      { id: 'hide-rec', x: 110, y: 945, w: 56, h: 42, label: 'Records Cabinet', kind: 'cabinet' },
      { id: 'hide-icu', x: 740, y: 925, w: 72, h: 46, label: 'ICU Curtained Bed', kind: 'wardBed' },
      { id: 'hide-power', x: 1505, y: 935, w: 56, h: 42, label: 'Utility Cabinet', kind: 'cabinet' },
    ],
    powerPanel: {
      id: 'l3-breaker-panel',
      x: 2040,
      y: 945,
      w: 58,
      h: 36,
      label: 'Emergency Breaker Circuit',
      solved: false,
    },
    batteryPickups: [
      {
        id: 'l3-bat-1',
        label: 'Reception Battery Pack (+45%)',
        x: 265,
        y: 920,
        chargeAmount: 45,
        collected: false,
      },
      {
        id: 'l3-bat-2',
        label: 'Ward 101 Battery (+45%)',
        x: 855,
        y: 295,
        chargeAmount: 45,
        collected: false,
      },
      {
        id: 'l3-bat-3',
        label: 'Theatre Lithium Pack (+50%)',
        x: 1840,
        y: 310,
        chargeAmount: 50,
        collected: false,
      },
      {
        id: 'l3-bat-4',
        label: 'Generator Cell (+50%)',
        x: 1620,
        y: 935,
        chargeAmount: 50,
        collected: false,
      },
    ],
    bloodStains: [
      { x: 255, y: 540, rx: 32, ry: 18, angle: 0.3, clueText: 'CLUE: 3 ACCESS CARDS + 220V CIRCUIT' },
      { x: 420, y: 540, rx: 30, ry: 16, angle: 0.1, clueText: 'UV: CARD 1 IN ELEVATORS · TERMINAL IN RECEPTION', hiddenUntilLit: true },
      { x: 255, y: 245, rx: 28, ry: 16, angle: 0.05, clueText: 'UV SHAFT PLAQUE: 5 - 2 - 8', hiddenUntilLit: true },
      { x: 695, y: 165, rx: 28, ry: 16, angle: -0.2, clueText: 'UV GLYPH I: CRESCENT MOON', hiddenUntilLit: true },
      { x: 695, y: 315, rx: 28, ry: 16, angle: -0.4, clueText: 'HIDE IN CABINETS (E)' },
      { x: 1180, y: 280, rx: 32, ry: 16, angle: 0.1, clueText: 'UV GLYPH II: EYE · III: BIOHAZARD', hiddenUntilLit: true },
      { x: 1185, y: 535, rx: 30, ry: 16, angle: -0.15, clueText: 'UV: HIGH BEAM SPOTS STALKER FARTHER', hiddenUntilLit: true },
      { x: 1830, y: 255, rx: 34, ry: 18, angle: 0.12, clueText: 'UV SURGICAL CODE: 914', hiddenUntilLit: true },
      { x: 1755, y: 295, rx: 38, ry: 22, angle: 0.2, clueText: 'TURN OFF LIGHT (F) NEAR IT' },
      { x: 1675, y: 745, rx: 30, ry: 16, angle: -0.2, clueText: 'TARGET BUS: 220V' },
      { x: 1960, y: 540, rx: 30, ry: 16, angle: 0.08, clueText: 'UV: BREAKER CIRCUIT IN SOUTH-EAST ↓', hiddenUntilLit: true },
      { x: 2110, y: 540, rx: 36, ry: 20, angle: 0.1 },
    ],
    roomLabels: [
      { x: 255, y: 120, title: 'BROKEN ELEVATORS' },
      { x: 710, y: 58, title: 'PATIENT ROOM 101' },
      { x: 1185, y: 58, title: 'PATIENT ROOM 102' },
      { x: 1825, y: 58, title: 'OPERATION THEATRE' },
      { x: 350, y: 995, title: 'RECEPTION' },
      { x: 1060, y: 995, title: 'ICU WARD 103' },
      { x: 1840, y: 995, title: 'GENERATOR ROOM' },
    ],
    hospitalMonster: {
      start: { x: 1680, y: 540 },
      patrolWaypoints: [
        { x: 360, y: 540 },
        { x: 1190, y: 540 },
        { x: 1920, y: 540 },
        { x: 1190, y: 540 },
      ],
      baseSpeed: 108,
      chaseSpeed: 182,
    },
  };
}

