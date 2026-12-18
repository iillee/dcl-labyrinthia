# Track 2 brief: urban planning + algorithm teams

Project: `C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia` (Decentraland SDK7 scene, TypeScript). Read `tilework/variants_plan/design-constraints.md` (binding) and `AGENTS.md` first.

## Goal

A seeded "dressing" pass: given the generated level and its seed, choose which tiles become alternate (variant) tiles, so every seed roll gives a different but coherent city from the same rules. Cosmetic only. Same overall mix every seed (target 25–40% of eligible tiles swapped); only where things land changes. Pass 1 = tile swaps only; conditional fillers are pass 2 (planners may specify them, nobody implements them yet).

## The level today

- `src/level/generator.ts` builds the bottom grid (`Placed[]`), `src/level/shift.ts` stacks 6 tiers on top (main lattice + half-cell shifted lattice, `p.lat === 1`), joined by transition tiles (`p.kind` set, `p.model` set). Both are deterministic from the seed (own seeded RNGs, no Math.random).
- `Placed`: `type` ('straight' | 'turn' | 'fork' | 'cross' | 'ramp' | 'end'), `r` (0..3 quarter turns), `x`, `z` (cell), `y` (world metres), `tier`, `lat`, `kind`, `model`, `order`.
- `src/level/session.ts`: when the tier job returns `sh`, it calls `buildLevel(sh.tiles)`. The dressing pass goes right before that call.
- `src/level/render.ts` `spawnTile`: picks the GLB. There is a temporary review switch `CONFIG.tileVariants` (`{ straight: 'gate' }` → every straight uses `assets/models/tiles32_variants/tile32-straight-gate.glb`).
- Seed 1: 161 tiles over 6 tiers (66 ramps, 57 turns, 24 straights, 14 forks). Seeds 1–10 range 123–172 tiles.
- Cells are 64 m; each tile has a ~320 m pier underneath (piers fill the space below every tile).
- `tsx` is not installed. To run a TS script headless, compile it with the project's TypeScript and run with node, e.g.
  `node node_modules/typescript/bin/tsc scripts/x.ts --outDir $env:TEMP\x --rootDir . --module commonjs --target es2020 --moduleResolution node --skipLibCheck --esModuleInterop; node $env:TEMP\x\scripts\x.js`
  (`src/level/generator.ts`, `shift.ts`, `tiles.ts`, `src/config.ts` have no engine imports; anything importing `@dcl/sdk` cannot run headless.)

## Variant catalogue (current and planned)

Built / in progress (structures): `straight:gate` (arch over the path), `turn:tower` (walk-through watchtower at the bend), `fork:kiosk` (domed kiosk on the closed side, diagonal door). Planned: `cross:plaza` (corner pillars), ruins: `ramp:broken`, `fork:broken`, then broken versions of the rest. No stepped stairs on ramps. A variant is valid at any rotation, tier and height.

## Shared interface (all agents must use exactly this)

- `Placed` gets one new optional field: `variant?: string` (name only, e.g. 'gate'). Absent = base tile.
- `src/level/dress.ts` exports `dressLevel(tiles: Placed[], seed: number): DressStats` which sets `variant` on chosen tiles in place (never on transitions, never on the spawn tile) and returns stats (`{ swapped: number; eligible: number; byVariant: Record<string, number> }`).
- `dress.ts` is pure: imports only `../config`, `./generator` (types / constants), `./tiles`. Own seeded RNG derived from the seed (e.g. mulberry32 of `seed * 31 + 7`), never Math.random. Same input → same output.
- Rules data lives in `CONFIG.dress` in `src/config.ts` (enabled, target share, per-variant weights / spacing). Catalogue of available variants: `CONFIG.dress.catalogue: Record<type, string[]>`.
- `render.ts`: `CONFIG.tileVariants[type]` (review switch) wins if set; otherwise `p.variant` → `assets/models/tiles32_variants/tile32-<type>-<variant>.glb`.

## Rules for all agents

- Do not edit `scene.json`, `main.crdt`, `assets/scene/*`, `bin/`, or the tile GLBs / build scripts other agents own.
- Keep `node node_modules/typescript/bin/tsc --noEmit` passing.
- Only write files to disk; never launch / open them (no Invoke-Item, Start-Process, start, explorer).
- No deploys, no git commits.
