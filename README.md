# WHISPER HALL — 2D Horror Survival Game (G0226)

An atmospheric 2D psychological horror survival game built with HTML5 Canvas, TypeScript, Tailwind CSS, and the Web Audio API. Follow faint directional whispers through a dark abandoned corridor, distinguish true echoes from crimson mimic traps, evade patrolling shadow blockers, and escape before darkness consumes you.

---

## Core Gameplay & Mechanics

- **Spatial Directional Whispers (Web Audio API + Visual Ripples)**:
  - True whispers emit steady pale-blue acoustic echoes that pan left/right in stereo and shift tonal clarity depending on whether you face **Ahead**, **Left**, **Right**, or **Behind** relative to the exit path.
  - Visual directional arcs and the HUD Whisper Compass ensure the game remains 100% playable even when audio is muted.
- **Dynamic Flashlight & Darkness Masking**:
  - Real-time 2D lighting layer with a smooth directional flashlight cone, close-range awareness halo, flickering dim-blue and emergency-red ceiling fixtures, drifting fog, and dust particles.
- **Mysterious Shadows & Moving Blockers**:
  - Gaunt background silhouettes materialize in peripheral corridors and vanish when caught in your flashlight beam.
  - Patrolling shadow blockers guard corridor choke points in Level 2 and deal health damage on contact.
- **Misleading Mimic Whispers**:
  - Cursed decoy doors in Level 2 emit raspy, erratic crimson whispers to lure survivors into traps.

---

## Levels

1. **Level 1 — Whisper Training**
   - Single-screen quarantine corridor with **no time limit**.
   - Teaches player movement, flashlight aiming, directional whisper tracking, and door interaction (`E`) around simple obstacles.
2. **Level 2 — The Haunted Corridor**
   - Multi-wing scrolling corridor with a **95-second survival timer**, power-outage surges, patrolling moving blockers, background shadow apparitions, and dynamically assigned exit wings guarded by misleading crimson mimic whispers.
3. **Level 3 — The Abandoned Hospital**
   - Full hospital wing featuring broken elevators, patient rooms, an emergency operation theatre, blood-stained clues, automatic swinging doors, 3 hidden access cards, an interactive 220V breaker puzzle, hiding cabinets/ward beds (`E`), and the stalking Hospital Shadow Creature that reacts to footsteps and flashlight use (`F`).

---

## Player Controls

| Input | Action |
| :--- | :--- |
| `W A S D` or `Arrow Keys` | Move survivor |
| `Mouse Pointer` | Aim flashlight beam |
| `F` | Toggle flashlight on/off (stealth in Level 3) |
| `E` or `Space` | Inspect / open door, hide in cabinet/bed, or solve breaker |
| `M` | Toggle sound mute / unmute |
| `R` | Restart current level |
| `ESC` | Pause / Resume game |
| **Mobile Touch** | Virtual analog thumb pad (left) + `Open (E)` button (right) |

---

## Project Structure

```text
whisper-hall-2d-horror-game/
├── .github/workflows/
│   └── deploy.yml          # GitHub Pages automated deployment workflow
├── index.html              # HTML entry point & horror typography
├── src/
│   ├── App.tsx             # Game state machine & input controller
│   ├── index.css           # Tailwind CSS & horror animations
│   ├── assets/images/      # Atmospheric corridor backdrop art
│   ├── components/
│   │   ├── GameHUD.tsx         # Health, timer, whisper compass, controls
│   │   ├── MenuOverlays.tsx    # Title menu, level select, pause, victory, game over
│   │   └── MobileControls.tsx  # Responsive on-screen touch controls
│   └── game/
│       ├── audio.ts        # Procedural Web Audio API spatial horror synthesizer
│       ├── engine.ts       # HTML5 Canvas 2D renderer, lighting, AI & collision
│       ├── levels.ts       # Level 1 & Level 2 corridor maps and entities
│       └── types.ts        # TypeScript game interfaces
├── vite.config.ts          # Configured with relative base ('./') for GitHub Pages
└── package.json
```

---

## Local Development

```bash
npm install
npm run dev
```

Build static production bundle (zero backend required):

```bash
npm run build
```

---

## GitHub & GitHub Pages Deployment

1. Push the `main` branch to `priya-1104/whisper-hall`:

```bash
git remote add origin https://github.com/priya-1104/whisper-hall.git
git push -u origin main
```

2. Enable GitHub Pages in your repository under **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The included `.github/workflows/deploy.yml` workflow builds (`npm run build`) with Vite base `/whisper-hall/` and publishes `dist/` to:

```text
https://priya-1104.github.io/whisper-hall/
```
