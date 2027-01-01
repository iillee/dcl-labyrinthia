# Seed maze (brainstorm, 2027-01-01)

Status: the 4-seed swap test worked in plain blocks (Luke: "looks good"). Now built from pieces of the real daily levels (see "Built"), not yet tried in-world.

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

Turn on with `seedMaze.enabled` in `src/config.ts`; `seedMaze.maze` picks one of 12. Code in `src/seedMaze/`, checks: `npm run seed-maze-test`.

- Luke: use the established level generation, do not rebuild it. Seeds are walkable pieces cut from the finished daily levels (`prebuiltLevels.json`), with their towers, buildings and roofs. `scripts/make-seed-mazes.ts` picks them.
- All daily levels share one grid and one set of heights, so two levels often have a plain tile at the same spot. Gates go on those.
- Luke: keep the grid-shift tiles, so walkways can pass under each other. Each seed's main piece has at least one connector tile and uses both the normal grid and the one shifted by half a tile.
- Pieces are cut at other connector tiles. The daily pipeline's own `capOpenEnds` closes the walkway there.
- Six two-way gates, all open: every pair of seeds has one. S1, S2 and S3 have two pieces that are only joined through other seeds.
- S1's second piece has the white light. The shortest way to it is S1 > S2 > S3 > S4 > S1.
- Jump into a d20 to swap. Nobody is teleported. The d20 has the colour of the seed it leads to, with a low glow so the colour stays readable (Luke).
- Luke: bring in the daily rules for walls under buildings, doors and cisterns. `scripts/seedArchitecture.ts` runs the daily level's own code on the tiles each seed kept: a wall on every framed outer side of a building, a doorway only where a path still crosses it, water only in holes that are closed on all sides. Sides the daily level left open stay open.
- Luke: fill empty holes with buildings. Three quarters of the holes that are framed on three or four sides get a roof, by the daily level's courtyard rule, and then the same walls and doorways. Cistern holes and the rest stay open. Maze 1 went from 751 to 853 models.
- Two cisterns per seed [agent-decided]: the daily level's own where the whole rim was kept, then new one-hole ones. They may be at any deck height; the daily level uses two fixed heights.
- Luke: all the original UI. Overview, restart, leaderboard, dash and action slots, air bar, loading mask and win screen are in. The seed and player count sit under the top bar.
- The run [agent-decided]: touching the white light finishes it. Times are kept per maze for the session and never count as daily times. Restart and retry go back to the start in S1. Drowning returns you to the last deck, like a fall, and keeps the seed.
- Left out for now: orbs, bowls (plain platforms instead), draining, moss, lily pads, koi. Dash and double jump are on, gliding is off.
- Colours (Luke): the three original act gradients, S1 orange, S2 yellow, S3 pink, and a new blue one for S4 (`scripts/make-seed-gradients.cjs`).
- Look at a maze without the game: `npx tsx scripts/seed-maze-render.ts out.png 1`.
- Tried and dropped: plain blocks, hand-placed tiles with one-way ledges (looked like missing ramps), a separate small generator.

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
