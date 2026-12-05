import type { LevelConfig } from './types';

export function createLevel(levelId: number): LevelConfig {
  if (levelId === 1) {
    return createLevel1Training();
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
    description:
      'Enter the darkened west corridor with no time pressure. Learn to read faint blue whisper echoes, orient your flashlight, and locate the true exit door.',
  },
  {
    id: 2,
    name: 'Level 2 · The Haunted Corridor',
    shortName: 'The Haunted Corridor',
    difficulty: 'Medium · Timed',
    timed: true,
    description:
      'Navigate a collapsing east wing before the timer expires. Distinguish true blue whispers from crimson mimic traps while evading patrolling shadow blockers.',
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
    tutorialPrompts: [
      {
        id: 'tut-move',
        x: 100,
        y: 310,
        radius: 130,
        text: 'Use WASD or Arrow Keys to walk. Shine your light and watch the blue whisper ripples.',
      },
      {
        id: 'tut-mid',
        x: 540,
        y: 205,
        radius: 130,
        text: 'Directional whispers shift left, right, ahead, and behind as you turn.',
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
