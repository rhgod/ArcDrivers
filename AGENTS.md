# ArcDrivers — agent guide

The only project notes, loaded in every session: keep under ~60 lines, only what the code cannot show, replace outdated text. `README.md` is for players.

Three-lane browser driving game: TypeScript, Three.js, Vite, Bun; HTML/CSS over a WebGL canvas. UI and dialogue are Turkish; code, comments and URL parameters English.
Live: https://rhgod.github.io/ArcDrivers/ — every push to `main` publishes it.

## Source map

`Game.ts` is ~2000 lines: search it, do not read it whole.

File names in `src/game/` mostly say what they hold. Not obvious:
- `Traffic.ts`, `Obstacles.ts`, `RoadPath.ts`: spawning, collisions, guaranteed open route. `RoadPlan.ts`, `Race*.ts`: live races.
- `Progress.ts`: wallet, missions and skins (saved per player, see Leaderboard); `Catalog.ts`, `GarageScreen.ts`: shop (ÖZELLEŞTİR). `ShareCard.ts`: score poster.
- `TimeHunt.ts`: second mode "Süre Avı"; scores stay on the device. Measure all four drivers before changing its seconds.
- Shared scores: `Leaderboard*.ts` and `supabase/`.
- Skins (one per driver): `Costumes.ts` (goal, lines), `CostumeFx.ts`, `models/SkinModels.ts`. Earned by totals in `Progress.ts`, never sold; looks only. Dev server `?skins` opens all.
- `src/models/`: procedural models (`SharedGeometry.ts`, `MergeStatic.ts` are performance helpers; `ModelLoader.ts` is unused).
- `src/audio/`: `AudioManager.ts` (mix, limiter, voice, effects), `Music.ts` (original generated tune), `Engine.ts` (CC0 real-car loops `engine-*.wav`; no synthesis or noise layers, Evrim rejected both).
- `src/style.css`, `index.html`: overlays and markup.

## Conventions

- Before a publish, add short Turkish player-facing lines to `src/game/Releases.ts`, raise its first entry's version and match `package.json`.
- Strict TypeScript, `.ts` on relative imports; never edit `dist/`. Focused changes, extend existing systems, no new dependencies.
- Keep keyboard and touch controls working. Optional models keep the procedural fallback.
- UI lengths are in `rem`; `Game.fitScreen` sets the root size from the window (phones: 16px). Text uses the `--fs-*` steps, sentences `--text`, everything else `--display`. One solid button per screen, the rest dark.
- Every screen size plays the same (`Game.fitScreen`, `World.fitRoad`) and nothing sits on the road. `.compact` (short side <= `COMPACT_MAX_SIDE`) keeps the HUD at the edges, menus one column (two sideways), a single chat line. Talk while driving never floats over the road as bubbles: it goes to the see-through chat above the speed counter (`SpeechBubbles.updateRadio`, two lines, clear of the player's vehicle); bubbles are for cinematics and menus. Check phone portrait and landscape, tablet and desktop after UI changes.
- Traffic drivers never talk; only a near miss may draw a poster-style face (`Moods.ts`) that pays when the combo is banked, rarer pays more. The pink face over a car (`PanicFace.ts`) is not one of them: it marks who will flee from Börta. The near miss itself is wind (`NearMissWind.ts`: small, tied to the passed car, no words beside it; Evrim rejected a badge, long streaks and a comic word). Lines belong to the player's driver, police, soldiers and cinematics.
- Separate music, vehicle/effect and voice volumes; gameplay audio stops when a run ends.
- Poster look: the game itself is black and white (`--brand` / `BRAND_COLOR`), the home screen uses all four drivers' colours (`--crew` / `CREW_COLORS`), `--stage` is the selected driver's colour. Keep CSS and TS values in sync.

## Gameplay rules

- Coins and each driver's three missions pay the wallet, which buys looks only: nothing sold may change speed, score, collisions or visibility.
- Each mission slot pays once a day (120/180/250); every driver sells the same ladder (`PRICES`, 32.000 total), about 30-50 very good runs. Recheck prices and pay together.
- First crash starts a police chase, a second during it ends the run.
- Speed has no cap but growth slows. Normal mode only: banked combo points add up to 110 km/h (`momentumAt`), not extra power pay. Spawning goes by distance, not time.
- Every spawn passes `canPlace` (`RoadPath.ts`) so a route stays open; long two-lane driving triggers roadwork.
- Combo points are banked when the combo ends cleanly, lost on a crash. The time to the next trick shrinks with speed above 300 km/h, so a gap to bank in exists at any speed.
- Power-up order: cinematic, line finishes in the bubble, effects and HUD, short invulnerability; the timer starts after it and near misses do not pay during it.
- Every score number is in `Scoring.ts`: score is metres plus style, style about half for a good driver. Balance: equal skill, about equal score; measure all four with the balance bot before changing a power. No trick raises the multiplier by more than one.
- Alper: near misses and metres pay more, never faster. Börta: only part of the traffic flees, fleers count for the combo, immune to obstacles. Burak: drift metres pay more; side hits free while drifting, not head-on or obstacles. Umut: tank crushes traffic and obstacles, its only pay; soldiers still hurt.

## Performance rules

- Mid-run geometry uses the `shared*` caches; anything first appearing mid-run goes in `Game.warmUp`.
- Models go through `mergeStatic`; list parts that move, hide or recolour as `moving`. Reference: ~85 draw calls driving; repeated scenery is instanced (`World`).
- While driving, never read layout (`offsetWidth`, `getBoundingClientRect`, `window.innerWidth`: use `Viewport.ts`) or rewrite unchanged DOM. Near misses grow with speed, so their cost does too. State selectors are root classes, not `:has()`.

## Leaderboard

- Names are claimed with a PIN. The browser calls only the functions in `supabase/season2*.sql`, `season3.sql`, `season4.sql`, `season5.sql`, `progress.sql`, never tables.
- Wallet, missions, purchases and skins follow the name to every browser: each stores only its own share (`Progress.share`) and adds the others', so a new amount in `Saved` must be handled in `combine`. Nothing is applied while driving.
- `.env` is committed on purpose (public URL and publishable key); never add a secret key.
- Offline scores stay on the device; unsent runs are retried, `p_run_id` prevents duplicates.
- Season 5 is live (`SEASON`); `submit_run` drops other seasons. Season 4 runs are kept in `season4_runs`.
- The Supabase connector's "ArcDrivers" project is the live database: ask before changing schema or player data, and add schema changes to `supabase/` as SQL.
- Test scores must not reach it: stub `game.leaderboard.submitShared` and `saveLocal`.

## Live races

- `?room=CODE`, up to four, on a public Supabase Realtime channel; nothing stored, so `RaceRoom` validates all input.
- The road depends only on seed and distance (`RoadPlan`): change spawning there and in `Traffic`/`Obstacles` together.
- Order and ghost positions follow score. Race speed depends on time alone (no momentum) so scores can be predicted between messages (free plan: 100 messages/s over all rooms).
- Ghosts touch nothing; best score wins; race scores stay off leaderboards; pause or cinematic holds only that player.

## Checks

- `bun run build` (includes typecheck). There are no automated tests; do not claim any.
- Dev server: `arc-dev` in `.claude/launch.json`, port 5199. `?fps` shows frame rate.
- The browser pane throttles frames: stub `requestAnimationFrame` and step `game.animate(ms)`. Restart the server after edits before importing modules from the console.
- Git certificate error on Windows: `git -c http.sslBackend=schannel …`; never disable verification.

## Open

- Live races: confirm on real devices and connections.
