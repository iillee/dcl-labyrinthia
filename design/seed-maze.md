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

The swap, the colours, the UI and the wall, door and cistern rules below still hold. The choice of pieces, the gates and the route were replaced by "the water teaches".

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
- Luke: all the original UI. Overview, restart, leaderboard, dash and action slots, air bar, loading mask and win screen are in. The line with the seed and player count is gone (Luke, 2027-01-02).
- The run [agent-decided]: touching the white light finishes it. Times are kept per maze for the session and never count as daily times. Restart and retry go back to the start in S1. Drowning returns you to the last deck, like a fall, and keeps the seed.
- Left out for now: the daily orbs and bowls (plain platforms instead), draining, moss, lily pads, koi. Dash and double jump are on.
- Colours (Luke): the three original act gradients, S1 orange, S2 yellow, S3 pink, and a new blue one for S4 (`scripts/make-seed-gradients.cjs`).
- Look at a maze without the game: `npx tsx scripts/seed-maze-render.ts out.png 1`.
- Tried and dropped: plain blocks, hand-placed tiles with one-way ledges (looked like missing ramps), a separate small generator.

## Built: the water teaches (2027-01-01)

Luke after playing the one-orb puzzle: could not see the bowl or the ball, and it took far too long to work out what to do. In the daily game the high water did that job: the level starts small, so the orb and its bowl are obvious. So the water is back, and it keeps the maze small until the player is ready. This replaces the one-orb puzzle and its dark gate.

- One water height for all seeds. Every daily level already uses the same heights, so a seed is now the upper part of one daily level instead of cut-out pieces.
- The start is the top deck of a small island, 7 m behind orb 1, looking over the orb to its bowl. The high city districts of the daily level can be seen from there, as in the daily game.
- Gliding is back on (Luke). It cannot skip a lesson: what is not open yet is under water or in another seed.
- Only the ball in play has a beacon (Luke). Bowls and gates have none. When the last ball is in its bowl, the exit appears: a white d20 with a white beacon, on a podium on a filled hole like the gates (Luke, 2027-01-01). Walking under it or jumping into it finishes the run.
- All five bowls are in S1. Walk over an orb to pick it up, F to drop it. It survives swaps, falls and drowning. Each player has their own orbs and water.

| Water | What opens | Lesson |
|---|---|---|
| 225 m | S1's top: orb 1 and bowl 1, no gate | an orb in its bowl lowers the water |
| 182 m | bowl 2 and gate 1-2 side by side, at most 136 m from bowl 1; orb 2 is in S2, two or three tiles from the gate | orbs can be in another seed |
| 139 m | bowl 3 and gates 1-3, 2-3, 2-4, 3-4; orb 3 is in S4, which S1 has no gate to [agent-decided] | find your own way through the seeds |
| 96 m | bowl 4 in S1 and the low gate 1-4; orb 4 is in S4, a few tiles from that gate | a gate can be a shortcut |
| 53 m | bowl 5 in S1; orb 5 is in S3 | back to a seed you know, now much deeper |
| 10 m | the exit in S1, on the lowest landing: finish | |

`scripts/make-seed-mazes.ts` picks the levels, `src/seedMaze/orb.ts` runs the orbs, `npm run seed-maze-test` proves for all 12 mazes that each orb and bowl can be reached at its own water level and not before. To see a stage: `npx tsx scripts/seed-maze-render.ts out.png 1 0` (maze 1, water stage 0 to 5).

### Grows with depth (2027-01-01)

Luke: the scale is too big for the beginning; as we go deeper it should get larger and larger and harder and harder.

| Stage | Tiles you can reach, before | Now | Hardest walk now |
|---|---|---|---|
| start | 8 | 8 | orb 1 to its bowl |
| after bowl 1 | 94 to 165 | at most 60 | bowl 1 to gate 1-2, 6 or 7 tiles |
| after bowl 2 | 406 to 523 | 205 to 230 | find S4; gates and bowl 3 mostly lie 5 to 12 tiles apart [agent-decided] |
| after bowl 3 | 441 to 550 | 350 to 380 | the white light, at least 7 tiles from bowl 3, usually about 10 (was 3 to 12) [agent-decided] |

All four seeds now reach down to the last water level. The limits are at the top of `scripts/make-seed-mazes.ts` (SIZE, EARLY, GROW, WALKS, LIGHT_WALK); `npm run seed-maze-test` checks them. A tower always keeps the tiles around it, so no wall stands alone.

Cost: about 780 to 860 models per maze, was 1,170 to 1,240.

### Two landings deeper (2027-01-01)

Luke: go deeper; part of the magic of the game is revealing the scale of it.

- The maze goes from 8 to 10 landings (248 m down to 55 m). The daily levels have 13; 33 m, 11 m and the one at 270 m are still unused.
- A fourth ball (green) and a fifth water level, 53 m. Reachable tiles per stage: 8, about 60, about 225, about 360, 530 to 574. Every seed grows at both of the last two stages.
- Low gate 1-4 between 98 and 119 m: after bowl 3 there is no need to climb back to the upper gates [agent-decided].
- Updrafts: every tower lifts you up through its roof, with the daily game's own code (`src/client/towerUpdraft.ts`), once its floor is above the water. Every seed has at least two tall towers on a low deck. Only balls have beacons (Luke), so the light ends inside the tower [agent-decided]. Off: `CONFIG.seedMaze.updrafts`.
- The huts have small updrafts (Luke, 2027-01-02: what looks like a tower works like one): slower, 10 m above the roof, a thinner light, and a push only within 6 m of the middle so you can walk around it [agent-decided sizes]. The huts of the daily game have none: they hold the finish bowl and the top d20.
- Not too high (Luke, 2027-01-01): every updraft aims 18 m above its roof (`src/level/updraftLift.ts`); at low frame rates it used to throw up to 40 m over. A roof is at most 30 m above the highest deck within a 250 m glide (ROOF_OVER and GLIDE_REACH in `scripts/seedArchitecture.ts`), or the tower is the lowest there is, 84 m. `npx tsx scripts/updraft-test.ts` flies the launch through the Explorer's jump physics.
- Flying gulls more than 40 m away are moved by Decentraland's tweens (`CONFIG.seagulls.tweenDistance`, `setGullTween` in `src/client/seagulls.ts`), half a second at a time; nearer ones by the scene, so they can react to people.
- Leaderboard (Luke, 2027-01-02: by drain): one board per maze, most drains first, then the time of the last drain; whoever reached the white d20 comes before everyone else. The first drain puts you on it, only your best run counts. After each drain the screen says "Level 1 complete" and nothing more (Luke); the win screen shows the place. The server keeps the time and saves the board (`src/seedMaze/boardServer.ts`); a step sooner than 40 m/s in a straight line has to wait. A rebuilt maze starts a new board. If the server restarts during a run, earlier drains stay saved but the rest of that run is not; the win screen says so. [agent-decided: the column "Depth" with "3 of 5", top 10 plus your own row.]
- The d20s keep their glowing edges: black ones were tried and dropped (Luke, 2027-01-02).
- Gulls fly around the real shape of every pier, arch, wall, tower and hut (`src/level/gullSolids.ts`). After changing one of those models run `npx tsx scripts/make-gull-solids.ts`; `seagull-test` checks their flight against the collision meshes.
- Cost: about 1,110 to 1,190 models per maze, was 780 to 860. One daily level has 413 to 522.
- Rule (Luke): roof panels and infill panels do not overlap. A filled hole half a tile across from a roof 43 m above it is left open; where a gate, the exit, a bowl or the end of a walkway needs the lower one, the upper one goes. Checked by `npm run seed-maze-test`.
- Next idea: chain mazes, so the white d20 leads to a fresh maze with high water instead of ending the run.

### To the bottom (2027-01-01)

Luke: add the last ball and go deeper.

- 12 landings, 248 m down to 11 m, with a fifth ball (yellow, in S3) and a sixth water level, 10 m. Only the daily levels' landing at 270 m is unused.
- Reachable tiles per stage: 8, about 60, about 225, about 360, about 475, about 600. S1 to S4 all grow at the last stages.
- Bowl 5 lies 54 to 76 m up, the exit on the lowest landing.
- Cost: about 1,240 to 1,290 models per maze, was 1,110 to 1,190.

### Ripples, gulls, reload (2027-01-01)

- Ripples: the daily game's `src/client/waterLap.ts`, along the edges of the seed that is showing. They go at a swap and come back one frame later. Since 2027-01-01 (Luke) they are still strips with a scrolling picture (`src/client/waterLapScroll.ts`, picture by `node scripts/make-water-lap-scroll.cjs`, preview by `npx tsx scripts/water-lap-render.ts out.png`). Nothing moves per frame. Outer corners are curved (Luke): one square each that plays drawn frames in step with the strips (`npx tsx scripts/make-water-lap-corners.ts`). `CONFIG.water.lap.scroll: false` brings the moving pieces back.
- Gulls: a new model (`node scripts/make-seagull.cjs`), one skinned body with a wingbeat of 0.39 s (was 0.58 s), longer down than up, with the outer wing trailing. Each bird has its own speed, beats harder in a climb, and glides between bursts.
- Gulls fly in four groups (`CONFIG.seagulls.flocks`) that drift from tower roof to tower roof and settle on the rims. While the sea still covers the roofs they sit on walkways. They keep away from every player in the same seed; one startled bird takes its neighbours along. `npx tsx scripts/seagull-test.ts` flies them. The daily game uses the same gulls.
- Plants: no change needed. Distance in OKLab (x 100) between plant and block at the worst height: S1 18, S2 21, S3 33, S4 23. S1 to S3 are the daily game's own colours, so S4 sits inside their range.
- Reload: old tiles stayed behind, some of them in the water. Likely cause: models preloaded with `AssetLoad` and also recoloured with `GltfNodeModifiers` make the Explorer's clean-up stop halfway (error in its log). Such models are now loaded as hidden copies instead (`warmModels` in `src/level/d20Switch.ts`).

### Life and throwing (2027-01-01)

Luke: every level its own water colour, plants and lily pads, "just reference what we had in the base game"; fish, dragonflies, birds and audio back; throwing back.

| Seed | Blocks | Water | Plants and pads |
|---|---|---|---|
| S1 | orange | blue | green |
| S2 | yellow | purple | mint |
| S3 | pink | cyan | gold |
| S4 | blue | pink | lime [agent-decided] |

S1 to S3 are the daily game's three themes. S4's theme is `blue` in `src/client/themeState.ts`; `node scripts/make-blue-theme.cjs` makes its models. `src/seedMaze/life.ts` handles all of it, koi, dragonflies, gulls and wind included.

Throwing is the daily game's (`CONFIG.key.throw`): tap F drops, hold F charges, letting go throws; holding longer changes nothing (Luke, Jan 2: `key.throw.burnout` is off). `src/seedMaze/ball.ts` flies and rolls the orb against every model in the seed. A thrown orb stays in the seed it was thrown in; out of the water it comes back to the last deck it passed.

### Gates on podiums (2027-01-01)

Luke: use the old podium system that puts the d20s into an infill void.

- A gate no longer stands on a walkway. It needs a hole with walkways on all four sides, at the same spot and height in both of its seeds. That hole is a building in both, and the d20 stands on its roof.
- The podium is the daily game's own (`treasure()` in `src/level/treasure.ts`): three steps, 16, 12 and 8 m wide, in the gradient of the level you are in.
- All sizes above still hold. Gate 1-2 is now at most 136 m from bowl 1.
- No d20, ball, bowl or exit is ever inside a tower or hut (Luke, 2027-01-01). Huts stand over other holes, up to two per seed, with a floor in the middle. Before, most later gates stood inside a hut, as in the daily game.

### Buildings and cisterns back (2027-01-01)

Luke: the level misses its flavour; lost the cisterns, the building variation and frequency; feels less intermixed.

What was lost: the small seeds are cut from the top of the daily levels, and those put almost all their towers lower down. Trimming then kept the nearest tiles, which is a flat patch.

| Per seed of about 90 tiles | Before | Now |
|---|---|---|
| Cisterns | 2 | 4 (at least 3) |
| Towers | about 1, one height | 3 to 4, all five heights |
| Huts | 0 | up to 2 |
| Towers, huts and filled holes together | not counted | 13 to 27 |

- Towers and huts follow the daily rules (`assignInfillTypologies` in `cityPlan.ts`): walkways on four sides, open sky above, not beside another tower, no connector tile on the inner sides. See `raiseBuildings` in `scripts/seedArchitecture.ts`.
- Trimming now prefers walkways that cross over or under others, the daily level's own cisterns, and ways down.
- Sizes per stage are unchanged, so the start is still small. Domes of later stages already stick out of the water.
- `npm run seed-maze-test` checks these numbers, and walks through every tower and hut with the real collision meshes.
- Knobs: CISTERNS and TOWERS in `scripts/make-seed-mazes.ts`, FILL in `scripts/seedArchitecture.ts`.

### No pillar on a walkway (2027-01-01)

Luke: a pillar goes through a ramp and the one next to it lands on another tile. This should never happen.

- Cause: two tiles on the same grid, one right above the other. The daily levels have this in a few places (20 in 46 levels checked), and the mazes inherited them: 7 in the earlier set, 4 of them in S4 of maze 1.
- Now a seed never keeps two stacked tiles (`stacked` in `scripts/make-seed-mazes.ts`), and `npm run seed-maze-test` checks every tile, wall and roof with the real meshes. The daily levels themselves are unchanged.

### Default movement (2027-01-01)

Luke: return the run speed and movement to default. On land the maze now sets Decentraland's default speeds and jump heights itself (`CONFIG.seedMaze.movement`). Charging or fumbling a throw no longer slows or freezes the player (`throwSlows: false`). Swimming (4 m/s) and the dash keep their own movement.

### What to watch in the playtest

- Is the first orb and bowl obvious within a few seconds?
- After the first drop, do you find the gate beside bowl 2 without a beacon?
- In S2, do you understand that the orb belongs in the bowl you just left?
- Is the third step a search or a slog?

## Weight (Jan 2)

Luke: over 5 million triangles, and the frame rate drops at a level switch. Counted from the models in the scene:

| | before | after |
|---|---|---|
| Triangles in the scene | 5.9 million | 1.1 million, 1.8 near a gate |
| of these, arched walls | 4.8 million | 0.6 million |
| Collider boxes | 4,197 | about 1,150 |

- One wall had 9,086 triangles, 6,352 of them black lines. `scripts/thin-wall-lines.cjs` redraws the lines; a wall now has 4,090. Its shape is the same.
- Only the level you are in stands. The next one is built below the world while you walk to its gate and taken out when you leave (`CONFIG.seedMaze.stream`).
- A switch made the Explorer reload some 500 lily pads in half a second and make 61 animals anew. Pads now change 6 a frame, nearest first, and the animals stay and move.
- Podiums are one model per level (`scripts/make-maze-podium.cjs`), coloured like the buildings. Their colliders still belong to the gate. Cistern water is made in its level's colour.
- Ripple pictures are loaded first and the pieces made ahead, since a new surface is white until its picture is in.

- Walls reached 320 m down, mostly below the lowest sea. `scripts/cut-walls.cjs` makes shorter copies and `wallSrc` in `layout.ts` picks the shortest that still ends under the lowest water. The full-depth wall is kept (Luke: needed when we go deeper) and is used again by itself if `waters` go lower.
- With that, level 1 has 0.82 million triangles and its walls 0.29 million.

Not measured: frame rate in Decentraland. Luke does not want flat drawn ornament or carving on one side only.

Rule (Luke, Jan 2): no wall or pillar comes down on an infill. `openUnderWalls` in `scripts/seedArchitecture.ts` leaves such a hole open. Infills under a gate or a bowl stay: 20 in 12 mazes, one in maze 1 (gate 2-3, in S2).

## Movement and triggers (Jan 2)

- Luke: ball, fish and dragonflies move by tweens, like the far gulls. `src/client/tweenTrack.ts`: each thinks up to 0.4 s ahead and the client draws the way there. A koi now takes about 4 writes a second instead of one per frame. They go by shorter lines while fleeing, rising, darting or while the water moves.
- The thrown orb: `BallPath` in `ball.ts` works its way out 0.25 s ahead; each tween stays within 5 cm of it and ends at a bounce. Only the 0.3 s jump into a walking player's hands is still written every frame, as that player may turn.
- The d20 sound cuts off the last one and starts anew (two players in turn).
- d20s felt hard to trigger (Luke): a hit before the next level stood was lost. It is now kept and the gate opens when it can. The next level is built from 90 m away instead of 60, the trigger reaches 2.6 m instead of 1.9, and a fast pass between two frames counts.
- Landing on the rim of a lily pad makes ripples too: up to 0.45 m beside it, where the avatar still stands on the edge.

## Full version: 9 seeds on the diagram [agent-decided]

Older idea, from before the one-orb puzzle. It still uses water as the lock.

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
- How does a player see where a gate leads and where they have been?
