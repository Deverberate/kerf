# Kerf

**Know it fits before you buy it.**

Kerf is a centimetre-accurate 3D desk setup and fit planner. Enter exact dimensions, arrange desks and peripherals in interactive 3D, and spot overlaps, overhangs, clearance issues, and ergonomics tradeoffs before you spend money or rearrange your room.

**Live App:** [https://kerf.embarko.app](https://kerf.embarko.app)

## Features

- **Cm-accurate 3D fit solver:** Real-time overlap, overhang, and clearance checks across single or multi-table setups (`fitMath`, `fitSolver`, `clearanceMath`).
- **Ergonomics sightline HUD:** Live viewing-angle and sightline grading directly in the viewport (`ergonomicsMath`).
- **Multi-monitor screen spanning:** Automatically spans wallpapers left-to-right across connected monitors when a display source is present (`screenSpan`).
- **Visual styles & atmosphere:** Switch between **Studio**, **Toon**, and **Blueprint** rendering modes, plus room scenery, time-of-day lighting, dimension rulers, clearance heat zones, and cable routing layers.
- **Export & sharing:** Export dimensioned plan-sheet PNGs with embedded QR codes, share setups via link, compare A/B layouts, and browse/restore saved snapshots (`versionHistory`).
- **Mobile & constrained-device ready:** Responsive mobile inspector sheet with touch sliders, hold-to-repeat nudge controls, and automatic lite-mode detection (`devicePerf`).
- **Fast navigation:** Command palette, guided tour bar, undo/redo, item replacement picker, and optional synthesized UI audio (`typewriterAudio`).

## Getting Started

```bash
npm install
npm run dev
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm test` | Run the Vitest suite (`vitest run`) |
| `npm run build` | Type-check (`tsc --noEmit`) and build production bundle to `dist/` |
| `npm run preview` | Preview the production build locally |

## Tech Stack

- **UI & State:** React 19, TypeScript 5.9, Tailwind CSS 4, Lucide icons, Sonner
- **3D Engine:** Three.js (`0.180`), React Three Fiber (`@react-three/fiber` 9), `postprocessing`
- **Build & Test:** Vite 7, Vitest 3, Testing Library
- **Fonts:** Inter Variable, IBM Plex Mono (`@fontsource`)

## Project Structure

```text
src/deskspace/
├── brand.ts              # Product name, tagline, and copy constants
├── DeskSpaceApp.tsx      # Main application shell and state coordination
├── director.ts           # Camera & scene staging presets
├── components/           # Desktop inspector, mobile sheet, HUD, dock, modals
├── core/                 # Fit/clearance/ergo math, screenSpan, persistence, export, tests
└── scene/                # R3F 3D stage, item meshes, clearance, cables, rulers, textures
```

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs on every push and pull request using Node 22:

1. `npm ci`
2. `npx tsc --noEmit`
3. `npm test`
4. `npm run build`

## Privacy & Storage

Layouts and version history are stored locally in the browser (`localStorage`), with shareable layout links generated client-side. No account or backend is required.
