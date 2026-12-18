# Conditional fillers (PASS 2 spec; not implemented)

Planner: landmarks and siting. Binding: `../design-constraints.md` (cosmetic only; rules, not placements; seed-deterministic). Pass 2 runs after pass 1 (`landmarks.md`) and after the district pass (`districts.md`). It reads the final `variant` fields.
Data: `analyze_sites.ts` over seeds 1–20 → `site_counts.json`. Definitions (half-cell coords, walk graph, plan distance, `extra`, spawn) are in `landmarks.md` §1.

A **filler** is an extra entity, not a tile swap. It is placed in the space the generator left empty: inside empty cells, between piers, under decks. It is never placed by hand: every filler comes from a trigger on the generated layout plus the seed.

**Hard rule: fillers never change walkable connectivity.** No filler may create a new standable surface that links two places a player could not already walk between, and none may block an existing walkway or its 7 m headroom. §2 makes this checkable.

---

## 1. The 3D model the triggers use

Metres; one half-cell = 32 m; deck top = tile `y + 0.5`.

Each tile (both lattices) occupies:

- **Pier:** 20 × 20 m centred on its cell centre, from the ground (`y = 0`; `render.ts` extends the ~320 m GLB pier) up to the deck. Every tile has one, so the space under every deck is a solid column.
- **Deck + arms:** the 20 × 20 m centre square, plus one 20 m-wide arm from the centre to the cell edge for each opening. Under each arm is an arch: its soffit is 5.5 m below the deck at the cell edge and about 27.5 m below at the pier face. For a coarse model, take each arm as a box from deck − 8 m to deck top. Ramps run from `y` to `y + STEP` along their axis.
- **Headroom ("air"):** 7 m above every deck square and arm. No filler may enter it.
- **Transitions:** like a straight along their socket axis. Transition-a also has its tail, 10 m past the far edge and then along the boundary into the shifted cell (the `extra` side of the target tile).

How the two lattices interlock (`shift.ts`):

- Main cell corners = shifted cell centres. Shifted cell corners = main cell centres.
- Shifted walkways run **along main cell boundaries**, and main walkways run along shifted cell boundaries.
- The lattices touch only at **crossing points** (edge midpoints), and there the two arms are always at different heights.

What follows for "empty":

- An empty column in lattice L is **not** empty space. The other lattice L′ can occupy its four **boundary strips** (10 m either side of each edge: L′ decks, arches and their 7 m headroom) and its four **corners** (L′ piers, ground to deck, 20 × 20 m). Only the **interior square** within 22 m of the cell centre is guaranteed free.
- The interior square is free **at every height**, because there is one tile per column per lattice and no L′ geometry ever reaches more than 10 m into a cell. Verified, not just reasoned: on every candidate cell over 20 seeds, a ±14 m column from the ground to the top deck + 60 m hit no pier or deck box (0 clashes). A ±18 m column (the ±12 m filler plus the 6 m jump reach) hit no deck box (0 clashes).
- Between two tiles of the same lattice there is also open air. Both piers stand there, and the crossing point between them may carry an L′ walkway at another height. "Empty" there therefore means a **height band**, checked in 3D against L′ decks, arches, headroom and transition tails (§3.4).

Coordinates of a cell's sides (used by several triggers). For a cell C of lattice L with centre `(U, V)` in half-cell coords and side direction `d`:

```
M  = (U + DX[d], V + DZ[d])                 // crossing point (side midpoint)
p  = rotDir(d, 1)
K+ = M + (DX[p], DZ[p]),  K- = M - (DX[p], DZ[p])   // the side's two corners
tile at a corner K: if C is main → shifted tile at ((K.u-2)/2, (K.v-2)/2); if C is shifted → main tile at ((K.u-1)/2, (K.v-1)/2)
side d is LINED at height h ⇔ tile(K+) has an arm toward M (direction OPP[p]) and tile(K-) has an arm toward M (direction p),
  both with edgeY == h.     arms(t) = openingsAt(t.type, t.r) ∪ t.extra; transitions: their socket axis
side d is SLOPED if either corner tile is a ramp
side d is FACED ⇔ the same-lattice neighbour column C + d holds a tile
```

## 2. Safety rules (apply to every filler)

1. **Keep-out boxes.** A filler's collider and its visual mesh, inflated by 2 m, must not intersect any pier box, deck/arm box or **air box** (7 m headroom over every deck), and must not intersect any landmark variant's mass. The only exception is the pier(s) a filler explicitly attaches to (pier ties).
2. **No reach.** For fillers with a collider: the collider, inflated by `JUMP_GAP = 6 m` horizontally, must not intersect any deck box at any height. A player can then neither jump onto the filler nor step off it onto a deck. Falling onto it from above stays possible, as falling onto any lower deck is today, and leads nowhere new because rule 1 keeps it out of every walkway.
3. **Collider policy.** Court fillers, stumps and lost-link ruins get **solid** colliders: they pass rule 2 by construction (interior square). Pier-tie arches and diagonal buttresses get **no collider** (visual only). They hang under decks where nobody walks, and that removes any reach question.
4. **Ground.** Nothing below `y = 3` (the water is at 1.58). Free-standing fillers rise from the water like the piers do.
5. **Keep-clear cells.** No filler within plan distance 1.0 of the spawn tile, a transition, or a `turn:tower` (skyline stays clean). No court tower within plan 2.5 of a `turn:tower`.
6. **One filler per empty cell**, and at most one per tile-pair site.

## 3. Trigger catalogue

Counts are per city, min / mean / max over seeds 1–20, **after** the 3D checks.

### 3.1 F1 Court: empty cell with ≥ 3 lined sides → **court tower** (solid)

- **Detect:** cell C (either lattice) has no tile in its own lattice column (main: also no transition), and at least 3 of its sides are LINED.
- **Filler:** a slender tower or obelisk in the interior square, footprint ≤ 24 × 24 m (±12 m). It rises from the water to `max(lined h) + 8 m`, so it pokes above the walkways around it (the small windowed tower in `concept-fillers.jpg`).
- **3D check:** §2 rules 1–2 on the ±12 m footprint over the full height.
- **Counts:** 1 / 4.8 / 9 courts with 3+ lined sides; 0 / 0.2 / 1 with 4. With **all lined sides at one height and none sloped**, only 0 / 0.8 / 2. The literal "walkways on 3+ sides at one height" trigger fires less than once per city, so the rule accepts mixed heights. If all lined sides share one height, use the variant "sunken court": the top sits at `h − 3 m`, under the walkway level.
- **By level of the lowest lined side:** spread over levels 0–7, never more than 4 at one level in any seed.

### 3.2 F2 Corner court: empty cell with exactly 2 lined sides → **plinth / low block** (solid)

- **Detect:** as F1 with exactly 2 lined sides (adjacent or opposite).
- **Filler:** a stocky block in the interior square (±12 m), top at `min(lined h) − 4 m`. It reads as a courtyard floor below the walkways and is never standable from them (it is 10 m away horizontally).
- **Counts:** 7 / 19.6 / 32.

### 3.3 F3 Stump: empty cell faced by ≥ 3 same-lattice tiles → **free-standing pier with cap** (solid)

- **Detect:** empty column, and at least 3 of its 4 same-lattice neighbour columns hold a tile (FACED). F1 or F2 takes precedence if the cell also qualifies.
- **Filler:** a bare pier (the standard 20 × 20 m section) from the water to `min(neighbour deck) − 6 m`, with a cap slab: a pier whose deck was never built, as in the concept's capped columns.
- **Counts:** 7 / 13.6 / 21 (overlaps F1/F2).

### 3.4 F4 Pier tie: two adjacent same-lattice tiles with no walkway between them → **aqueduct arch** (no collider)

- **Detect:** tiles A and B of the same lattice in 4-neighbour columns. Neither is a transition. Neither has an arm toward the other, so they are not linked; this is the "two adjacent piers" case.
- **Filler:** an arch spanning pier face to pier face (44 m clear span), 6 m wide on the A–B centre line, crown at `c = min(A.y, B.y) + 0.5 − 8`, thickness 5 m. It sits just under the decks, under the tiles' own arches. If `|Δlvl| ≥ 1` it is still level, hung below the lower deck.
- **3D check:** the box `[pier face A … pier face B] × [±3 m] × [c − 5, c]`, inflated 2 m, must hit no pier/deck/air box other than A's and B's piers. This is where the other lattice matters: the crossing point between A and B may carry an L′ walkway (with its arch and headroom), or a transition tail, at a height inside the band. Reject if `c − 5 < 3`.
- **Counts:**
  - unlinked adjacent pairs: 48 / 61.2 / 79
  - rejected by the L′ / transition 3D check: 3 / 10.4 / 19
  - rejected by the water rule: 1 / 5.8 / 12
  - **valid: 32 / 45.0 / 60**, of which Δlvl 0: 7 / 13.1 / 19; Δlvl 1: 11 / 15.6 / 28; Δlvl ≥ 2: 7 / 16.3 / 27
  - valid by tier of the lower tile: t0 9.4, t1 15.4, t2 5.6, t3 6.2, t4 3.5, t5 4.8 (means; t2, t4 and t5 can be 0)
- Plenty of sites, so the cap decides. Prefer Δlvl 0 (+2) and Δlvl 1 (+1): level arches between equal piers read best.

### 3.5 F5 Lost link: same-lattice tiles two apart, empty middle, both closed toward it → **ruined pier** (solid)

- **Detect:** A at column `c`, B at `c + 2d` (same lattice, not transitions), column `c + d` empty, A has no arm toward `d`, B has no arm toward `−d`. This is the "one-cell gap" case. Since generated levels never leave an opening unmatched, the gap is always between **closed** sides; see F8.
- **Filler:** a ruined pier in the middle cell's interior square (±12 m): a broken column with a deck fragment, top at `min(A.y, B.y) − 2 m`. It reads as a bridge that fell, without bridging anything (more than 40 m from either deck).
- **Counts:** 6 / 18.8 / 27; with both flat at the same height 0 / 0.6 / 3. Gets +2 if a pass-1 ruin is within plan 2, so ruined quarters gather their debris.

### 3.6 F6 Diagonal buttress: main tile + shifted tile on one of its corners → **flying buttress** (no collider, optional)

- **Detect:** main tile at `(x, z)` and a shifted tile at `(x+ox, z+oz)`, `ox, oz ∈ {−1, 0}`. The quadrant between their piers is always open air.
- **Filler:** a slim strut from pier to pier, 45 m on the diagonal, top at `min(y) − 10 m`.
- **Counts:** 138 / 183.8 / 229. This trigger is everywhere, so it is **off by default** (cap 0). Turn it on (cap ≤ 4) only if arches alone look too sparse.

### 3.7 F7 Dead end → **lookout cap** (dormant)

- **Detect:** a tile with walk-graph degree 1, or `type === 'end'`.
- **Counts:** 0 / 0 / 0. Every tier is closed loops and tier 0 has no `end` tiles in line mode. Keep the rule so it fires if the generator ever emits spurs: a waist-high parapet block at the dead end's closed edge, inside the tile footprint. That is a tile swap, really, so prefer an `end:lookout` variant if it happens.

### 3.8 F8 Aligned openings across a gap → **none** (dormant)

- **Detect:** an opening whose neighbour column is empty, or holds a tile without the matching opening at the same height.
- **Counts:** 0 / 0 / 0 unmatched openings. It cannot happen in a validated level. Listed so nobody builds for it; F5 is the closed-side version.

## 4. Caps and priority

Caps are maxima per city; the trigger counts above show they are reachable on a typical seed. Where a trigger's minimum is below its cap, short is fine.

| filler | per city | per tier / level | trigger min / mean |
|---|---|---|---|
| F1 court tower | 3 | ≤ 1 per level of its lowest lined side | 1 / 4.8 |
| F5 ruined pier | 3 | ≤ 1 per tier | 6 / 18.8 |
| F2 plinth | 4 | ≤ 1 per level | 7 / 19.6 |
| F3 stump | 4 | ≤ 1 per tier | 7 / 13.6 |
| F4 arch | 8 | ≤ 2 per tier (lower tile) | 32 / 45.0 |
| F6 buttress | 0 (opt. 4) | ≤ 1 per tier | 138 / 183.8 |
| **total** | **≤ 22** | | |

The total cap keeps the entity and triangle budget predictable: about 160 tiles plus 160 pier boxes today, so +22 is about +7%. Check `get_scene_metrics` once the filler models exist.

Same-type spacing: plan ≥ 2 cells between two fillers of the same type; plan ≥ 1 between any two fillers; no two arches sharing a pier.

## 5. Algorithm

```ts
// after dressLevel (pass 1). Inputs: tiles, seed, landmark variants.
const boxes = coarseBoxes(tiles)                    // §1: pier, deck/arm (deck−8 → deck), air (deck → deck+7), transition tails
const hash  = spatialHash(boxes, 32)                // 32 m bins
const keepClear = cellsWithinPlan(1.0, [spawn, ...transitions, ...towers])

const sites: Site[] = []
for (const lat of [main, shifted]) for (const cell of emptyCells(lat, bboxOfLattice(lat).expand(1))) {
  if (keepClear.has(cell)) continue
  const sides = ALL_DIRS.map(d => sideInfo(cell, d))          // §1: lined(h) / sloped / faced
  const lined = sides.filter(s => s.lined)
  const faced = sides.filter(s => s.faced).length
  const lp = lostLinkPair(cell)                                // F5: same-lattice A, B on opposite sides, both closed toward cell
  let s: Site | null =
      lined.length >= 3 ? site('F1', cell, top = max(lined.h) + 8)
    : lp               ? site('F5', cell, top = min(lp.A.y, lp.B.y) - 2)
    : lined.length == 2 ? site('F2', cell, top = min(lined.h) - 4)
    : faced >= 3        ? site('F3', cell, top = min(facedDecks) - 6)
    : null
  if (s && boxClear(hash, s.box, 2) && noReach(hash, s.box, 6)) sites.push(s)
}
for (const [A, B] of unlinkedSameLatticePairs(tiles)) {        // F4
  const c = Math.min(A.y, B.y) + 0.5 - 8
  if (c - 5 < 3) continue
  const box = archBox(A, B, c)
  if (boxClear(hash, box, 2, /* ignore */ [pier(A), pier(B)])) sites.push(site('F4', [A, B], c, bonus = dlvl == 0 ? 2 : dlvl == 1 ? 1 : 0))
}
// F6 only if CONFIG.dress.fillers.caps.F6 > 0

// score = base(type) + bonus + 1.5 · jitter(seed, siteKey, type)    (jitter as landmarks.md §8, siteKey = lattice+cell or pier pair)
// order: F1, F5, F2, F3, F4, F6; within a type by score desc, tie → siteKey
const placed = []
for (const type of ['F1', 'F5', 'F2', 'F3', 'F4', 'F6'])
  for (const s of rank(sites.filter(x => x.type === type)))
    if (underCaps(placed, s) && spacingOk(placed, s)) placed.push(s)
return placed     // render spawns one entity per filler; colliders per §2.3
```

`boxClear(hash, box, m)` = the box inflated by `m` hits no pier/deck/air box and no landmark mass. `noReach(hash, box, g)` = the box inflated by `g` horizontally hits no deck box. Both are exactly the tests `analyze_sites.ts` runs.

## 6. Filler models needed (none exist yet)

Same style and nodes as the tiles (`body` / `outline` / `tile_collider`, terracotta tint from code, inverted-hull outline):

| model | for | shape |
|---|---|---|
| court tower | F1 | ±12 m shaft, windows near the top, low pyramid cap; height set by scaling a mid-section, or 3 fixed heights |
| plinth | F2 | ±12 m block with a cap slab |
| stump | F3 | the standard pier section with a cap slab, length per site |
| aqueduct arch | F4 | 44 m clear span, 6 m wide, 5 m thick at the crown; no collider |
| ruined pier | F5 | broken column with a deck fragment, ±12 m |
| buttress | F6 | diagonal strut; no collider |

Variable heights: piers already reach the ground through an extension box in `render.ts`. Fillers can do the same: a fixed-height top GLB plus a stretched box down to the water.

## 7. Site counts summary (seeds 1–20, min / mean / max per city)

| trigger | count |
|---|---|
| F1 court, ≥ 3 lined sides (any heights) | 1 / 4.8 / 9 |
| F1 court, 4 lined sides | 0 / 0.2 / 1 |
| F1 court, ≥ 3 lined at one height, none sloped | 0 / 0.8 / 2 |
| F2 corner court, exactly 2 lined sides | 7 / 19.6 / 32 |
| F3 empty cell faced by ≥ 3 same-lattice tiles | 7 / 13.6 / 21 |
| court 3D clashes (±14 m column vs piers/decks) / reach clashes (±18 m vs decks) | 0 / 0 |
| F4 unlinked adjacent pairs / valid after 3D + water | 48 / 61.2 / 79 · 32 / 45.0 / 60 |
| F4 valid with Δlvl 0 / 1 / ≥ 2 | 7 / 13.1 / 19 · 11 / 15.6 / 28 · 7 / 16.3 / 27 |
| F5 lost-link pairs / same flat height | 6 / 18.8 / 27 · 0 / 0.6 / 3 |
| F6 main–shifted corner pairs | 138 / 183.8 / 229 |
| F7 dead ends · `end` tiles | 0 · 0 |
| F8 unmatched openings | 0 |

## 8. Open questions for Luke

1. **Jump reach:** I assumed a 6 m running-jump gap and used it as the no-reach margin. The interior-square fillers clear 10 m, so they are safe either way, but confirm before anyone builds a larger footprint.
2. **Arches without colliders:** are invisible-to-physics arches under the decks acceptable? Someone falling past would drop through them. The alternative is solid arches plus a stricter reach test (no deck within 6 m horizontally and 2.5 m vertically of the arch top).
3. **"One height" courts are rare** (0.8 per city). Is a court lined at mixed heights acceptable as a trigger, or should F1 be dropped in favour of F2/F3?
4. **Do fillers count toward the 25–40% mix?** I assumed not (they are additions, not swaps).
5. **Pass-2 budget:** is ≤ 22 extra entities per city acceptable, or should fillers share a budget with the lilypads?
