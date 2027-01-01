# Seed maze (brainstorm, 2027-01-01)

Status: the 4-seed swap test worked in plain blocks (Luke: "looks good"). Then hand-placed real tiles (Luke: "ramp connections are sometimes off"). Now generated around fixed gates (see "Built"), not yet tried in-world. Not part of `gdd.md` yet.

## Luke's idea

- Many different seeds, joined by gates that swap between them, so the seeds form a maze inside the labyrinth.
- Seeds do not need to be full generations. They could be partial sections.
- Builds on the existing teleport / seed swap at the bottom of each of the three levels.
- Gates keep your position: you stay on the same spot and the world swaps around you (Luke, 2027-01-01).
- Players only see others who are in the same seed.
- Getting lost is fine for now: it is a labyrinth, and it can be tightened later.
- Not a line from S1 to S9. It is circular: you are not sure what the goal is or which seed follows which.
- Puzzles (keys, balls and how they fit together across seeds) are the next step, after the swapping works.
- The attached diagram (9 seeds, 13 two-way gates) is a guideline, not a fixed plan.

Diagram gates: 1-2, 1-3, 1-4, 2-3, 2-4, 2-5, 3-6, 4-7, 4-8, 5-7, 5-8, 5-9, 6-9.

## What the diagram does as drawn

- S1 to S9 is 3 gates. No seed is more than 3 gates from any other.
- No dead ends, and no single gate or seed whose loss cuts the map.
- With every gate open it is a well-connected network, not yet a maze. S7 and S8 do the same job (both only join S4 and S5).

## Proposed rules [agent-decided]

1. Water is the lock: a gate works only when its spot is above the water in both seeds.
2. Each seed starts at its own water level, so a gate can be flooded on one side and dry on the other.
3. Orbs travel: an orb found in one seed can belong to a bowl in another.
4. Each seed keeps its own water, orbs and colour when you leave.

## Built: swap test (2027-01-01)

Turn on with `seedMaze.enabled` in `src/config.ts`. Code in `src/seedMaze/`, checks: `npm run seed-maze-test`.

- S1 is the hub. S2, S3 and S4 are partial pieces on the same 384 x 384 m area. Six two-way gates, all open: every pair of seeds has one.
- A generator (`src/seedMaze/generate.ts`) fixes the six gate tiles first, then builds each seed around them: height regions, ramps, links, prune dead ends, thin. `seedMaze.seed` picks the maze.
- Every opening joins its neighbour at the same height. The earlier one-way ledges are gone: they looked like missing ramps.
- Look at a maze without the game: `npx tsx scripts/seed-maze-render.ts out.png 7`.
- Straight, turn, fork, cross and ramp tiles at the daily maze's scale (64 m tiles, 21.5 m levels). `seedMaze.cellSize: 32` gives a half-size version.
- The high tile with the white light in S1 is visible from the start, but the shortest way up is S1 > S2 > S3 > S4 > S1.
- S1, S2 and S3 each have a separate piece that is only joined to the rest through other seeds. Gates work both ways, so there is always a way back.
- Jump into a d20 to swap. Nobody is teleported. The d20 has the colour of the seed it leads to.
- No orbs, bowls, draining or different water levels yet. Dash, double jump and glide are off. Falling off returns you to the last deck.
- Colours [agent-decided]: S1 coral, S2 sage, S3 gold, S4 violet, as height gradients (`scripts/make-seed-gradients.cjs`).
- Not yet: walkways crossing over each other, and gates that move per maze. Towers, buildings, moss and lily pads wait until this feels right.

## Next step: water and orb puzzle plan [agent-decided]

Question: does swapping the world around you feel clever, or just confusing?

Heights in metres, relative to the lowest starting water. A gate has one height, shared by both of its seeds.

| Gate | Height | Opens when |
|---|---|---|
| S1-S2, S1-S3 | 15 | always open |
| S2-S3 | 9 | S2 is drained |
| S2-S4 | 3 | S2 is drained |
| S3-S4 | 3 | S3 is drained |

| Seed | Water at start | Water drained | Holds orb for | Has bowl |
|---|---|---|---|---|
| S1 | 0 | - | S4 | no |
| S2 | 12 | 0 | S3 | yes |
| S3 | 6 | 0 | S2 | yes |
| S4 | 0 | -6 | - | yes, finish at -3 |

Solver, using these heights: 6 gate trips at best. You can drain S2 or S3 first; only one of them is needed. No way to get stuck.

### Build

1. Layout as plain data, plus a test script: walkways, walls and ramps for each seed on one shared grid. The script checks that both sides of every gate have floor and headroom, that every orb, bowl and gate can be walked to, and that the whole maze can be solved.
2. Plain blocks in one colour per seed, behind a `seedMaze` switch in `src/config.ts` that is off by default. The daily game stays as it is.
3. Swap: show the next seed, hide the current one, change colour and water. The player is not moved. The floor pad under a gate belongs to both seeds and is never swapped, so nobody falls.
4. Gates: reuse the d20 and its jump trigger, coloured by destination. A flooded gate is dim.
5. Orbs: a simple carried orb that survives the swap. The current orb code drops it and is tied to three levels.
6. Each seed remembers its water and where orbs were left.

Reused: water, swim, d20 look and jump trigger. Left out: generator, city, moss, koi, lily pads, leaderboard, map, other players, mobile polish. Dash and glide are off so they cannot skip walls.

### What to watch in the playtest

- After two or three swaps, can you say which seed you are in and how to get back?
- Do you ever swap on purpose to get past a wall?
- Does carrying an orb through a gate make sense without being told?
- Is the swap comfortable, with no falling and no flash?

If the first two fail, change the gates or add a map before building more seeds.

## Full version: 9 seeds on the diagram [agent-decided]

| Gate | Needs |
|---|---|
| 1-2, 1-3, 2-3, 4-7, 4-8, 5-7, 6-9 | open |
| 1-4 | S1 drained |
| 2-4, 2-5 | S2 drained (optional shortcuts) |
| 3-6 | S3 drained |
| 5-8 | S4 drained (S4 has no orb yet, so closed for now) |
| 5-9 | S9 drained (a locked gate seen early) |

Orbs: S2 -> S1, S7 -> S2, S5 -> S3, S8 -> S9. Finish: S9, once drained.
Solver: 17 gate trips at best, no way to get stuck. Probably too long for a daily run.
Made before same-spot gates were chosen: gate heights and water levels still need to be worked out.

The solver counts gate trips only. It does not know walking distance, jumps or whether any of this is fun.

## Open questions

- Does the seed maze replace the three-act daily run, or sit beside it?
- How long should one run be?
- Can orbs cross gates?
- How does a player see where a gate leads and where they have been?
