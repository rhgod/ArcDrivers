# AI Agent Guide

## Project overview

ArcDrivers is a browser-based, three-lane arcade driving game built with TypeScript, Three.js, and Vite. The interface is HTML/CSS layered over a WebGL canvas.

## Source map

- `src/main.ts`: application entry point.
- `src/game/Game.ts`: game state, gameplay loop, input, and feature coordination.
- `src/game/World.ts`, `Traffic.ts`, `Obstacles.ts`, and `Effects.ts`: world simulation and gameplay entities.
- `src/game/Characters.ts`, `Cinematics.ts`, and `SpeechBubbles.ts`: character data, dialogue, and cinematic flows.
- `src/models/`: procedural vehicle/driver models and optional model loading.
- `src/models/SharedGeometry.ts`: shared geometry/material caches; use these for anything built during a run instead of `new THREE.*Geometry`.
- `src/models/MergeStatic.ts`: merges the parts of a model that never move on their own; list animated parts as `moving`.
- `src/audio/AudioManager.ts`: generated music, vehicle audio, voice, and sound effects.
- `src/style.css` and `index.html`: presentation, overlays, and accessible UI markup.

## Working conventions

- Follow the existing TypeScript style and strict type checking. Keep `.ts` extensions on relative imports, as used in the project.
- Keep changes focused and preserve unrelated worktree changes. Do not edit generated `dist/` output.
- Reuse the current game systems rather than adding parallel managers or dependencies for small features.
- Keep the interface responsive and usable with both keyboard and mobile controls.
- Preserve the separate music, vehicle/effect, and voice volume controls, and stop gameplay audio when a run ends.
- Power-up dialogue belongs in the cinematic speech bubble. The character finishes the line before the power-up effects and HUD activate; keep the bubble visible in the cinematic camera frame.
- Optional vehicle models must not be required for the game to run; preserve the procedural fallback.

## Validation

Use Bun, the package manager declared in `package.json`:

```sh
bun run typecheck
bun run build
```

`bun run build` includes the TypeScript check. There is no test script in `package.json`; run the relevant checks after code changes and do not claim unrun tests.
