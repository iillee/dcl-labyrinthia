# Agent notes — Labyrinthia

SDK7 scene for the World `labyrinthia.dcl.eth` (SDK 7.35.3 auth-server build (with `@dcl/ecs` override pinned)). Purpose: test the Pixelwars level generator and large-scale scene options. No paint, bots, lobby, rounds or sea. Luke's Pixelwars scene (`dcl-pixelwars`) is the origin of `src/level/generator.ts`, `tiles.ts`, `rng.ts`; do not edit that folder from here.

## Structure

- `src/config.ts` — **all** tweakable knobs (seed, gridSize, parcels, altitude, generator gates). Pure constants, no engine imports.
- `src/level/level.ts` — derives the generator's constants from config (kept so `generator.ts` stays close to Pixelwars).
- `src/level/generator.ts` — seeded generator (net of tiles over 3 levels). Pure TypeScript, no engine. Patched from Pixelwars: reads config, lobby layout removed, an empty grid is never accepted, no throw when a grid size has no frozen fallback.
- `src/level/tiles.ts`, `rng.ts` — tile catalog and mulberry32.
- `src/level/render.ts` — tiles → GLB entities, collider arming, teardown, spawn point + hidden hold floor.
- `src/level/session.ts` — synced seed → time-sliced generation job → build → teleport to spawn; fall rescue; E key.
- `src/level/components.ts` — `SeedHolder` (CRDT-synced seed).
- `src/level/cisternPick.ts` — pure cistern sites; neighbouring holes may join up to `cisterns.maxHoles`. `src/level/cisterns.ts` places the walls, still water and lily pads. On `exp/city-infill`, `src/level/cityPlan.ts` / `cityBuildings.ts` plan and place the city infill buildings (`assets/models/city/city-block-plain.glb` stays on disk but is not used by generation), `src/client/moss.ts` adds hanging moss, and `src/client/ambientLife.ts` runs the pooled koi and dragonflies.
- `src/seedMaze/` — seed maze test (branch `exp/seed-maze`, `CONFIG.seedMaze`, plan in `design/seed-maze.md`): `npm run make-seed-mazes` picks the upper parts of finished daily levels into `src/data/seedMazes.json` (rerun after `prebuild-levels` if the tile models or formats change), `scripts/seedArchitecture.ts` fits walls, doors and cisterns in them with the daily rules, gates stand on the daily podium on a filled hole that both seeds have, `layout.ts` reads it, `client.ts` builds and swaps the seeds, `orb.ts` runs the five orbs (`CONFIG.seedMaze.orbs`) that lower the water, which is one height for all seeds, `ball.ts` flies and rolls a thrown orb (no engine), `life.ts` gives each seed its colours, pads, plants, ripples (`src/client/waterLapScroll.ts`), koi, dragonflies and gulls (`scripts/make-seagull.cjs` makes the gull, `level/gullRoofs.ts` the roofs they land on), `net.ts` relays who is in which seed, `score.ts` / `boardServer.ts` / `board.ts` are the saved leaderboard (rules, server, client; most drains, then time; a rebuilt maze starts a new board). Only the current level stands; the next is streamed in near its gate (`CONFIG.seedMaze.stream`, `client.ts` streamSystem). Podium model: `scripts/make-maze-podium.cjs`; wall lines: `scripts/thin-wall-lines.cjs` then `scripts/cut-walls.cjs` for the short copies (rerun both after changing an `arch-infill` model). Check with `npm run seed-maze-test`.
- `src/level/gullSolids.ts` — building shapes as boxes for the gulls, from `src/data/gullSolids.json` (`npx tsx scripts/make-gull-solids.ts` after changing a tile, tower, hut or wall model).
- `src/ui.tsx` — debug panel and buttons.
- `src/index.ts` — entry. The build forces `authoritativeMultiplayer` so this bundle also runs on the server; the server branch only relays the seed. Client modules are dynamic imports.
- `scripts/write-scene.ts` — legacy script; do not run (it strips `navmapThumbnail` from `scene.json`). `scripts/gen-test.ts` — headless generation check.
- `assets/models/tile-*_mass01.glb` — the six tile models (ramp file renamed without the comma).

## Rules

- Keep `npx tsc --noEmit` passing. Build with `npm run build`.
- Never run `npm run write-scene` (it strips `navmapThumbnail` from `scene.json`). Edit `scene.json` by hand when parcels or spawn points change.
- Textures stay ≤ 1024×1024 (Decentraland will not show larger).
- Do not deploy or push unless the owner asks.
- Generator grid support: 5–7 as shipped; 8 only with `gen.requireTeleporterPair` and `gen.requireFairness` off; 4 and 9+ fail the verticality / apron gates. Check with `npm run gen-test` before trusting a new size.
- Y limits: scene height budget grows with parcel count; the default altitude 30 puts L+1 near 52 m.
