# ArcDrivers — agent guide

The only project notes; loaded in every session. Keep it under ~90 lines: record rules and decisions the code cannot show, replace what is outdated, and leave history to `git log`. No separate plan or progress files. `README.md` is for players.

Browser-based three-lane arcade driving game: TypeScript, Three.js, Vite, Bun. HTML/CSS interface over a WebGL canvas. Interface and dialogue are in Turkish; code, identifiers, comments and URL parameters are English.
Live beta: https://rhgod.github.io/ArcDrivers/ — every push to `main` publishes it (`.github/workflows/pages.yml`).

## Source map

`Game.ts` is ~2000 lines: search it, do not read it whole.

- `src/game/Game.ts`: state, loop, input, scoring, power-ups, police chase, menus.
- `src/game/World.ts`: scene, camera, city, day/night `looks`. `Effects.ts`: particles.
- `src/game/Traffic.ts`, `Obstacles.ts`, `RoadPath.ts`: spawning, collisions, guaranteed open route.
- `src/game/Characters.ts`: the four drivers and all their lines. `Cinematics.ts`, `SpeechBubbles.ts`, `CharacterPreviews.ts`: shots, bubbles, portraits.
- `src/game/ShareCard.ts`: the score poster sent after a run.
- `src/game/Goals.ts`: the record and rival a run is chasing. `Progress.ts`: wallet and each driver's missions; `Catalog.ts`: what is sold; `GarageScreen.ts`: the ÖZELLEŞTİR page; `MissionHud.ts`, `Coins.ts`.
- `src/game/TimeHunt.ts`: the second mode, "Süre Avı": the countdown, what each trick pays in seconds, and its on-device record. Its scores never go to the table. Measure all four drivers again before changing its seconds.
- `src/game/RoadPlan.ts`, `RaceRoom.ts`, `RaceGhosts.ts`, `RaceScreen.ts`: live races. `Speed.ts`: the speed curve.
- `src/game/ReleaseNotes.ts`, `Releases.ts`: the version tag and its "Yenilikler" dialog.
- `src/game/LeaderboardService.ts`, `LeaderboardScreen.ts`, `supabase/`: shared scores.
- `src/models/`: procedural vehicles, drivers and pickups; `VehicleParts.ts` shapes the drivers' own vehicles (lofted car shell, wheels); `SharedGeometry.ts` and `MergeStatic.ts` are the performance helpers. `ModelLoader.ts` (optional GLB) is unused.
- `src/audio/AudioManager.ts`: mix and limiter, voice, effects. `Engine.ts`: the engine, from CC0 recordings of a real car (`engine-*.wav`), stretched so they do not repeat and revved through its own gearbox. `Music.ts`: the original, generated drive tune.
- `src/style.css`, `index.html`: overlays and markup.

## Conventions

- Branch names are English, lowercase and hyphenated, and say what changes (`version-tag-release-notes`). Start every new branch from the latest `main`. Older Turkish branches keep their names.
- Before a publish, add what players will notice to `src/game/Releases.ts` in short Turkish lines, raise the version on its first entry and match it in `package.json`. The home screen tag shows that version; anywhere but the published page it reads TEST with the branch and commit.
- Match the existing strict TypeScript style; keep `.ts` on relative imports. Never edit `dist/`.
- Keep changes focused, preserve unrelated worktree changes, extend existing systems instead of adding managers or dependencies.
- Keep keyboard and touch controls working.
- Every screen size plays the same: the HUD scales with `--ui` (`Game.fitScreen`), tall windows pull the camera back (`World.fitRoad`), and nothing sits on the road: on small screens (`.compact`, short side up to `COMPACT_MAX_SIDE`) the HUD keeps to the edges: bare score, standings as a mini track, combo as a ring, one radio line between the buttons, no speed or best, sound buttons only when paused. Compact menus are one column (two sideways), drivers stand in `.stage-space` (`frameMenu`), no speech bubbles.
- Traffic drivers never talk. On a near miss only, one may react with a face drawn in the poster style (`Moods.ts`, chances in `CHANCES`); it sticks to the combo counter, which tallies each kind until the combo ends. A banked combo adds points per sticker, more for rarer faces (`RARITY_POINTS`); a burned one adds nothing. Lines belong to the player's driver, police, soldiers and cinematics. Check phone portrait and landscape, tablet and desktop after interface changes.
- Keep separate music, vehicle/effect and voice volumes; stop gameplay audio when a run ends.
- Optional models must never be required; keep the procedural fallback.
- Poster look: the game itself is black and white (`--brand` / `BRAND_COLOR`), the home screen uses all four drivers' colours (`--crew` / `CREW_COLORS`), `--stage` is the selected driver's colour. Keep CSS and TS values in sync.

## Gameplay rules

- Each driver has three missions of their own (`Progress.ts`, kept on this device). They and coins picked off the road pay the wallet, which buys looks only (skins, trails): nothing sold may change speed, score, collisions or visibility. One reward skin per driver is earned by missions, not bought. The day count never resets.
- Economy: each mission slot pays at most once a day (120/180/250 by tier), and every driver sells the same ladder (`PRICES`, 32.000 in all). Estimated 30-50 very good runs to unlock everything, fewer the more drivers' missions are done each day. Recheck both together.
- No lives: the first crash starts a police chase (`POLICE_CHASE_DURATION`), a second one during it ends the run.
- Speed has no cap but its growth slows (`SPEED_GAIN`, `SPEED_RAMP_SECONDS`). In the normal mode (not in races or Süre Avı), banked combo points add up to 110 km/h on top (`momentumAt`), so good drivers reach the hard part sooner; a power's extra pay does not count towards it. Traffic and obstacles spawn by distance, not time (`*_SPACING`).
- Every spawn must pass `canPlace` in `RoadPath.ts`, so a drivable route always stays open. Using only two lanes too long triggers roadwork (`updateRoadwork`).
- Combo points wait in a pool: banked when the combo ends cleanly, lost on a crash. Each passed car counts as its own near miss.
- Power-up order: cinematic, line finishes in the bubble (visible in the cinematic frame), then effects and HUD, then a short invulnerability (`POWERUP_GRACE_SECONDS`). The power timer starts after it, and near misses do not pay during it.
- Balance: with equal skill all four drivers should score about the same (`TRICKS`); measure all four before changing a power. No trick raises the multiplier by more than one.
- Alper: live stream, near misses pay more points; must not go faster. Börta: only part of the traffic flees (`PANIC_SHARE`, once within `PANIC_DISTANCE`) and each one that does counts for the combo; the rest still hurts; immune to obstacles. Burak: side hits are free while drifting, head-on hits and obstacles are not. Umut: tank crushes traffic and obstacles, which is all it pays (no near misses), chasing soldiers still hurt. A soldier takes an ordinary obstacle's turn.

## Performance rules

- Anything built during a run uses the `shared*` caches, not `new THREE.*Geometry`.
- Models go through `mergeStatic`. List parts that move, hide or change colour as `moving`, or they freeze.
- Anything that first appears mid-run belongs in `Game.warmUp`.
- Reference: about 144 draw calls while driving (377 before merging).

## Leaderboard

- Names are claimed with a PIN. The browser may only call the functions in `supabase/season2.sql`, `season2-run-ids.sql`, `season3.sql` and `season4.sql`, never the tables.
- `.env` is committed on purpose: the URL and publishable key are public. Never put a secret key there.
- Without a connection the game falls back to scores on this device. A signed-in player's run waits in the browser until the server confirms it and is sent again on the next table refresh or `online` event; its `p_run_id` keeps a repeat from adding a second row.
- Season 4 is live. Evrim had every earlier score deleted; `submit_run` answers but drops runs that do not say season 4 (`SEASON`), so old open games cannot add old-rule scores. Saved wallets were emptied then too (`WALLET_SEASON`). The Supabase connector reaches the "ArcDrivers" project, which is the live database: ask before changing schema or player data, and add every schema change to `supabase/` as SQL.
- Scores from tests must not reach the live table: stub `game.leaderboard.submitShared` and `saveLocal`.

## Live races

- A room (`?room=CODE`, up to four players) is a public Supabase Realtime channel. Nothing is stored and no SQL is needed; anyone with the code can join or send, so `RaceRoom` checks everything it receives.
- The road comes from `RoadPlan`: seed plus distance, never what a player does, so it is the same for everyone. Change spawning rules there and in `Traffic`/`Obstacles` together.
- Race order and ghost positions follow the score, not distance driven. Race speed must keep depending on driving time alone (no momentum): scores between messages are predicted from it, which keeps messages to lane changes and banked points plus one every two seconds. The free plan allows 100 a second across all rooms.
- Ghosts never touch anything. The best score wins and leads on the road; race scores stay out of every leaderboard. Pausing or a cinematic holds only that player.

## Checks

- `bun run typecheck`, `bun run build` (includes the typecheck). There are no automated tests; do not claim any.
- Dev server: `arc-dev` in `.claude/launch.json`, port 5199.
- `?fps` in the address shows a frame rate readout while driving (`FpsMeter.ts`), for players' machines. It stores and sends nothing.
- The browser pane throttles frames, so FPS measured there is meaningless. Stub `requestAnimationFrame` and step `game.animate(ms)` by hand. Restart the server after edits before importing modules from the console, or a second copy of them loads.
- If git reports a certificate error on Windows, use `git -c http.sslBackend=schannel …`; never disable verification.

## Open

- Live races: confirm on real devices and connections.
