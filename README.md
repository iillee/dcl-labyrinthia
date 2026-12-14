# Labyrinthia

A Decentraland SDK7 test bed for **level generation and large-scale scene options**. World: `labyrinthia.dcl.eth`.

It reuses the Pixelwars maze generator (seeded, three floating levels L-1 / L0 / L+1 joined by ramps) with no paint, bots, lobby or rounds. You spawn on the SW corner tile and walk the level. A small panel shows the seed and level stats.

## In scene

- **E** or **Random seed**: new random level for everyone in the scene (the seed is synced).
- **Next seed / Prev seed / Config seed**: step through seeds or go back to `config.seed`.
- Falling off the level teleports you back to the spawn tile.

## Tweak the level: `src/config.ts`

| Knob | What it does |
| --- | --- |
| `seed` | First seed tried (the generator walks seed, seed+1, … until one validates) |
| `gridSize` | Play grid N×N, 32 m cells. 5, 6, 7 work; 8 needs the two `gen.require*` rules off; 4 and 9+ find no level |
| `symmetric` | 180° mirrored layout vs. asymmetric with a fairness check |
| `parcels` | Scene is parcels×parcels (16 m). Must be ≥ 2×gridSize |
| `altitude` | World Y of L0 (L-1 is 10.77 m lower, L+1 10.77 m higher) |
| `gen.*` | Net attempts, candidates, thinning, coverage, verticality gates, teleporter/fairness rules |
| `reveal` | Tiles grow in one by one |
| `respawnDrop`, `genBudgetMs` | Fall-rescue depth, per-frame generation time budget |

After changing `gridSize`, `parcels` or `altitude`: `npm run write-scene` (rewrites `scene.json` parcels and spawn), then rebuild.

## Run

```bash
npm install
npm run gen-test        # headless: generate seeds 1..40 with the current config (no engine)
npm run typecheck
npm run build           # bundles to bin/index.js
npm start               # local preview
```

`npx tsx scripts/gen-test.ts 1 20 grid=7 sym=1 rules=0` overrides config values for a quick experiment.

Deploy is done by the owner from Creator Hub (or `npm run deploy`).
