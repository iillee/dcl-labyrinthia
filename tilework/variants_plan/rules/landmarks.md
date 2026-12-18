# Landmarks and siting rules (pass 1: tile swaps)

Planner: landmarks and siting. Binding inputs: `../design-constraints.md`, `../team-brief.md`.
Data: `analyze_sites.ts` (seeds 1–20, current config: gridSize 5, 6 tiers, 64 m cells) → `site_counts.json`.
Not covered here: district layout and the overall mix (how many of each variant per city). That is `districts.md`. This doc says **where** each variant may go, what it prefers, how far apart, and in what order the pass picks. It takes from `districts.md` only two things:

- `districtOf(tile)`: district id per tile (fallback until it exists: `tier`).
- `quota[variant]`: target count per city (fallback: the probe shares in §9).
- optional `districtWeight(variant, district)`: multiplier on a score (fallback 1).

Everything below is deterministic from `(tiles, seed)`; no `Math.random`, no dependence on array order except the stable tie-break.

---

## 1. Definitions (all used by the rules)

| Term | Definition |
|---|---|
| **half-cell coords** `(u, v)` | main tile `(x, z)` → `(2x+1, 2z+1)`; shifted tile (`lat === 1`) `(a, b)` → `(2a+2, 2b+2)`. One unit = 32 m. Main cell corners are shifted centres and the other way round; crossing points (cell-edge midpoints) have one odd and one even coordinate. |
| **plan distance** `plan(A,B)` | `hypot(Δu, Δv) / 2`, in cells (64 m). A main tile and a shifted tile on one of its corners are 0.71 apart. |
| **level** `lvl(p)` | `round((p.y − MIN_Y) / STEP)`. `Δlvl` between two tiles uses `p.y` (ramp low end). |
| **walk graph** | Nodes = all tiles including transitions. Edges = same-lattice neighbours whose facing openings match at the same edge height (`edgeY`), plus transition links (socket ↔ main neighbour; transition-b ↔ both shifted side tiles; transition-a ↔ its target shifted tile). Same rules as `scripts/shift-test.ts`. |
| **walk distance** `walk(A,B)` | BFS hops in the walk graph. "Adjacent along a walkway" = `walk == 1`. A transition between two tiles makes them `walk == 2`. |
| **spawn** | `baseSpawnTile(1, tiles)` (the same call `render.ts` uses), compared by identity. |
| **spawnDist** | `walk(spawn, p)`. |
| **traffic** | Size of `p`'s subtree in the BFS tree from spawn (parent = the lowest-index neighbour one hop closer). A proxy for "main street": high near spawn and on bridges between loops. |
| **exposed(d)** | No other tile (any lattice, tier, height) has its centre ahead of `p` in direction `d` within a corridor of ±1 cell: `along > 0 && |lateral| ≤ 2` in half-cell units. `exposed` = number of exposed directions (0–4). The tile looks out over open sky that way. |
| **tierTop** | Flat tile whose `y` equals the highest flat `y` in its own tier. |
| **prominence** (turns) | `(p.y + 37) − max(deck top of every other tile within plan ≤ 3)`. 37 m = turn:tower cap tip above the deck. |
| **viewers** (turns) | Count of tiles at plan distance 2–8 whose eye point (deck + 1.7 m, ramps at mid-height) sees the tower window band (deck + 30 m) with no pier / deck / arch box in between (4 m ray steps). |
| **run** (straights) | Longest chain of linked, collinear straight/ramp tiles continuing from the straight along its axis (either way, max 8). How long the gate is seen head-on. |
| **transAdj** | `p` is linked directly to a transition tile. |
| **rampFoot / rampTop** | A straight linked along its axis to a ramp whose low end (foot) / high end (top) meets it. |
| **tierEdge** | `p` links to a tile of another tier, directly or through one transition. Placeholder for "district boundary" until `districts.md` exists; then use `districtOf(p) != districtOf(n)` for some linked `n`. |
| **structure** | `gate`, `tower`, `kiosk`, `plaza`. **ruin** = any `broken`. |

## 2. Geometry facts that drive the rules

Measured from the build scripts (`build_straight_gate.py`, `build_turn_tower.py`) and `shift.ts`. Native ×2 = metres.

- **Gate** (straight): arch block on the deck at mid-tile, across the 20 m walkway, top ≈ 18 m above the deck. Columns stand on the path edges at the tile centre.
- **Tower** (turn): 20 × 20 m shaft over the bend square (cell centre), tunnels cut through on **both axes** (open on all four faces), cap tip ≈ 37 m above the deck.
- **Kiosk** (fork): on the closed side, diagonal door. Not built yet.
- **Plaza** (cross): corner pillars at the deck corners. Not built yet.
- **Ruins**: chipped deck edges and debris on the deck; ramps keep the smooth surface and collider.
- Each lattice has at most one tile per column. The other lattice touches a cell only in its **boundary strips** (10 m either side of each cell edge, where its walkways run) and its **corners** (its 20 × 20 m piers). So anything kept within 22 m of the cell centre (11 native) can never hit another tile at any height. That covers the gate and the tower: **they are geometrically valid on every eligible tile**, and their siting rules are about the look, not safety.
- A shifted tile with `extra` (1.6 straights and 5.0 turns per city) has a transition-a arm joining one of its **closed** sides at the centre. That arm runs into the tile centre, so anything standing at the centre edge on that side (gate columns, deck debris) would block the joint.

## 3. Global eligibility

A tile is **eligible** for any variant iff all of these hold:

1. `!p.kind` (never a transition) and `p !== spawn`.
2. `p.type` has the variant in `CONFIG.dress.catalogue[p.type]`.
3. `p.extra` is empty, **except** `turn:tower` (its tunnels are open on all four faces, so the side arm passes through).

Per city: 146.8 eligible tiles on average (116–162); `extra` tiles 6.6 (4–9).

## 4. Per-variant rules

Every score is `base + Σ features + 1.5 · jitter(seed, tile, variant)`, then × `districtWeight` (default 1). `jitter ∈ [0, 1)` (§8). With a jitter weight of 1.5, seeds reshuffle sites among the near-equal candidates while a strong feature (+2 or +3) still wins most rolls.

### 4.1 `straight:gate`

The gate marks a threshold. It reads best when you walk at it head-on, so it goes where the route changes character.

- **May go:** any eligible straight.
- **May not go:** straights with `extra`; spawn; `walk == 1` from another structure (§5).
- **Preferred, in order:** next to a transition (the tier gate); at the foot or top of a ramp; at a district boundary; at the end of a long straight run; 1–2 hops from spawn (the "welcome gate").
- **Rotation:** forced by the tile. `r` and `r+2` give the same openings and the gate is symmetric front to back, so there is nothing to choose.

| feature | weight |
|---|---|
| base | 1 |
| `transAdj` | +3 |
| `rampFoot` and `rampTop` / `rampFoot` only / `rampTop` only | +2.5 / +2 / +1.5 |
| `run` (cells, cap 4) | +0.5 each |
| `tierEdge` (later: district boundary) | +1 |
| `1 ≤ spawnDist ≤ 2` | +1 |

### 4.2 `turn:tower`

Towers are the skyline. They go where they are seen from far away and from other tiers.

- **May go:** any eligible turn, including turns with `extra`.
- **May not go:** spawn; within the tower spacing (§5).
- **Preferred:** the top of a tier (`tierTop`); outer edges (`exposed`); standing above the neighbouring decks (`prominence`); seen from many decks (`viewers`).
- **Rotation:** forced, and the tower is symmetric about the bend diagonal, so all four rotations are fine.

| feature | weight |
|---|---|
| base | 1 |
| `tierTop` | +2 |
| `exposed` (cap 2) | +1 each |
| `clamp(prominence / STEP, 0, 3)` | +1 per step |
| `min(1, viewers / 60)` | × 1.5 |

Note on sightlines: `viewers` barely tells turns apart (median 44 viewers; 48.8 of 49.4 turns per city are seen by 10 or more decks). The 30 m window band clears most decks. Prominence and `exposed` do the real sorting, so `viewers` gets a low weight.

### 4.3 `fork:kiosk`

A kiosk is the corner shop at a junction. Every fork is a junction; prefer the ones people pass through, and ones where the kiosk's back faces open sky.

- **May go:** any eligible fork (forks never get `extra` in the data).
- **May not go:** spawn; spacing (§5). If the kiosk model ends up reaching the outer 10 m of the closed side, also forks with `edgeStripBusy` (see "Modelling constraint" below).
- **Preferred:** next to a transition (transitions turn their main neighbour into a fork, so 7.3 of 11.8 forks are "station" forks); back exposed (the closed side looks onto open sky) or at least an empty neighbour column behind it; high traffic.
- **Rotation:** forced. Closed side `= rotDir(E, p.r)` (canonical fork openings N, S, W). The kiosk stands on that side and its diagonal door faces the junction centre at every `r`. The door leans toward one of the two through-arms (`doorArm`, fixed by the model; unknown until the GLB exists; see the open questions). The door is seen from `doorArm` and from the stem arm, and not from the far through-arm.

| feature | weight |
|---|---|
| base | 1 |
| `transAdj` | +2 |
| `backExposed` / else `backEmpty` | +1.5 / +0.75 |
| `min(1, traffic / (T/4))` | +1 max |
| approach (BFS parent toward spawn) comes in through `doorArm` or the stem / through the far arm | +0.75 / −0.5 (only once `doorArm` is known) |

**Modelling constraint (for the kiosk builder).** On 6.4 of 11.8 forks per city (4–10), the other lattice has a deck, arch or pier inside the fork's closed-side boundary strip (the last 10 m before the closed edge), between deck − 6 m and deck + 16 m. Two options:

- **(a)** Keep every part of the kiosk at least 11 m (5.5 native) inside the closed cell edge and inside the ±10 m walkway band laterally. Then it is valid on every fork. This is the recommended option.
- **(b)** Let it reach the edge, and `dress.ts` must reject `edgeStripBusy` forks, which loses more than half the sites.

`edgeStripBusy` = the box `[closed edge − 10 m, closed edge] × [cell width] × [deck − 6, deck + 16]` intersects any pier or deck box of another tile.

### 4.4 `cross:plaza`

- **May go:** any eligible cross. Crosses are rare: 1.3 per city (0–3).
- **Preferred:** high traffic; all four neighbours flat at the same height (a true square; 0.1 per city, so this is a tiebreaker only).
- **Rotation:** free and irrelevant (four-fold symmetric).
- Processed **first** (§7), so the rare site is not lost to another structure's spacing.

| feature | weight |
|---|---|
| base | 1 |
| `min(1, traffic / (T/4))` | × 1.5 |
| flat ring | +1 |

### 4.5 Ruins: `ramp:broken`, `fork:broken`, generic `broken` (straight, turn, cross)

Ruins read as an older city below and at the fringe. They may cluster, unlike structures.

- **May go:** eligible tiles with `spawnDist ≥ 3` (first impressions stay intact; the analysis shows 2 eligible tiles at `spawnDist == 1` per city) and `walk ≥ 2` from every transition (tier entrances look maintained).
- **May not go:** `extra` tiles; next to a structure (`walk == 1`); a forming ruin cluster above 3 linked tiles; a turn already chosen as a tower; a fork already chosen as a kiosk (structures are processed first).
- **Preferred:** low tiers (`tier ≤ 1`); outer edges; low traffic; far from spawn. A turn on its tier's top gets −1, which keeps tower sites intact.
- **Rotation:** forced. Ramp ruins keep the ramp surface and collider unchanged (constraint 5).

| feature | weight |
|---|---|
| base | 1 |
| `tier ≤ 1` | +1.5 |
| `exposed` (cap 2) | +1 each |
| `traffic ≤ median(traffic of eligible)` | +1 |
| `spawnDist ≥ 5` | +1 |
| turn with `tierTop` | −1 |

## 5. Spacing

Checked against every tile already assigned, in pass order. All are hard rules: a candidate that fails is skipped, never moved.

| pair | rule |
|---|---|
| any structure – any structure | `walk ≥ 2` (never adjacent along a walkway), **and** not stacked: reject if `plan < 1.0 && |Δy| < 3·STEP` (a main tile and a shifted tile on its corner, or close columns on nearby levels, read as one clump) |
| gate – gate | `walk ≥ 4` and `plan ≥ 2` |
| tower – tower | `walk ≥ 4` and `plan ≥ 3` (skyline: no tower within 192 m of another, at any tier) |
| kiosk – kiosk | `walk ≥ 3` and `plan ≥ 2` |
| plaza – plaza | `walk ≥ 3` and `plan ≥ 2` |
| structure – ruin | `walk ≥ 2` |
| ruin – ruin | allowed adjacent; the linked component of ruins containing the candidate must stay ≤ 3 tiles |

Why it matters: 43 pairs of structure-capable tiles per city (30–62) are directly linked, so without the `walk ≥ 2` rule structures would routinely touch.

## 6. Transitions and spawn

- Transitions are never swapped, and they count as walk-graph nodes (a structure on each side of a transition is `walk == 2`, which is allowed).
- Transition-adjacent tiles are prime landmark sites: gate +3, kiosk +2. Ruins are banned within `walk ≤ 1` of a transition.
- Spawn is never swapped. Ruins need `spawnDist ≥ 3`. Structures may sit at `spawnDist ≥ 1`, with a gate bonus at 1–2.
- **Data note:** `baseSpawnTile(1, tiles)` takes the highest tile in column `x = 0, z = 0` of **either** lattice, so spawn is an upper-tier shifted tile on most seeds (tier 0 on 2 of 20 seeds, tier 1/3/5 on the rest; a ramp on 10 of 20). `dress.ts` must use the same call on the full tier list (as `render.ts` does) or it will swap the real spawn tile.

## 7. Selection algorithm

```ts
// inputs: tiles (full stack incl. transitions), seed, quota[variant] (districts.md / config)
// precompute: walk graph, all-pairs walk distance (T ≤ ~180 → BFS per node is cheap),
//             features §1, spawn = baseSpawnTile(1, tiles)
const ORDER = [
  ['cross', 'plaza'], ['straight', 'gate'], ['fork', 'kiosk'], ['turn', 'tower'], // structures, rarest pool first
  ['ramp', 'broken'], ['fork', 'broken'], ['straight', 'broken'], ['turn', 'broken'], ['cross', 'broken'],
]
assigned = new Map<tileIndex, variant>()
for (const [type, v] of ORDER) {
  if (!catalogue[type]?.includes(v)) continue
  const pool = eligible.filter(t => t.type === type && valid(t, v))      // §3 + §4 "may not"
  const ranked = pool.map(t => ({ t, s: score(t, v) * districtWeight(v, districtOf(t)) }))
                     .sort((a, b) => b.s - a.s || stableKey(a.t).localeCompare(stableKey(b.t)))
  let n = 0
  for (const { t } of ranked) {
    if (n >= quota[type + ':' + v]) break
    if (assigned.has(t) || !spacingOk(t, v, assigned)) continue        // §5
    assigned.set(t, v); n++
  }
}
for (const [t, v] of assigned) t.variant = v
```

- `stableKey(t) = (lat ? 's' : 'm') + x + ',' + z + ',' + round3(y)`. It is unique per tile (one tile per column per lattice).
- If a quota is not met, leave it short. Do not relax the spacing. The mix stays in band anyway (probe: 31.7–37%).
- Cost: all-pairs BFS plus the viewer line-of-sight test was 0.4–1.8 s per seed in node, mostly line-of-sight (T × candidates × rays). In-scene, either time-slice the viewer pass or drop `viewers` (its weight is small, §4.2).

## 8. Determinism

`jitter(seed, tile, variant)`: FNV-style hash of `seed*31+7` and `stableKey(tile) + ':' + variant`, fed to one `mulberry32` draw. It is independent of iteration order, so adding a rule or a variant does not reshuffle the other variants' picks. The probe re-ran seed 1 and got the identical 52 swaps.

## 9. Site counts (seeds 1–20, min / mean / max per city)

City size: 123 / 156.3 / 172 tiles, 6–11 transitions, 146.8 eligible. Types among eligible tiles: straight 11 / 16.9 / 26, turn 38 / 49.4 / 63, fork 8 / 11.8 / 15, cross 0 / 1.3 / 3, ramp 44 / 67.5 / 79.

| rule / site | count |
|---|---|
| gate: eligible straights (no `extra`) | 9 / 15.2 / 25 |
| gate: at a ramp foot / ramp top / either | 3 / 8.2 / 14 · 2 / 5.4 / 8 · 9 / 12.8 / 21 |
| gate: transition-adjacent (= tierEdge today) | 1 / 2.7 / 5 |
| gate: run ≥ 2 | 9 / 14.3 / 22 |
| gate: 1–2 hops from spawn | 0 / 0.4 / 2 |
| tower: tierTop | 6 / 12.6 / 20 |
| tower: exposed ≥ 1 / ≥ 2 | 7 / 10.8 / 14 · 2 / 3.4 / 5 |
| tower: tierTop or exposed | 12 / 20.4 / 27 |
| tower: prominence ≥ 0 / ≥ 1 STEP | 9 / 15.7 / 26 · 1 / 5.1 / 10 |
| tower: viewers ≥ 40 / ≥ 60 (median 44) | 15 / 28.0 / 38 · 1 / 13.1 / 25 |
| kiosk: eligible forks | 8 / 11.8 / 15 |
| kiosk: transition-adjacent | 5 / 7.3 / 9 |
| kiosk: back exposed / back column empty | 0 / 2.4 / 5 · 2 / 5.0 / 7 |
| kiosk: closed-edge strip busy (§4.3) | 4 / 6.4 / 10 |
| plaza: crosses / flat ring | 0 / 1.3 / 3 · 0 / 0.1 / 1 |
| ruin: ramps on tier ≤ 1 / exposed / spawnDist ≥ 3 | 14 / 21.9 / 25 · 10 / 16.6 / 20 · 41 / 65.3 / 77 |
| ruin: any type, low traffic, spawnDist ≥ 3 | 62 / 78.8 / 88 |
| structure-capable tile pairs directly linked | 30 / 43.4 / 62 |

**Greedy probe** with the §4 scores, the §5 spacing and the §7 order. The shares are a feasibility test only; the mix itself belongs to `districts.md`.

| variant | probe share of its type | candidates | quota | placed (mean, min) | seeds short |
|---|---|---|---|---|---|
| cross:plaza | 60% | 1.3 | 0.9 | 0.9, 0 | 0 |
| straight:gate | 35% | 15.2 | 6.0 | 6.0, 4 | 1 |
| fork:kiosk | 40% | 11.8 | 4.8 | 4.8, 3 | 0 |
| turn:tower | 25% | 49.4 | 12.5 | **8.3, 7** | **20** |
| ramp:broken | 30% | 65.3 | 20.4 | 20.4, 13 | 0 |
| fork:broken | 15% | 11.7 | 1.9 | 1.9, 1 | 0 |
| straight:broken | 12% | 14.8 | 1.9 | 1.9, 1 | 0 |
| turn:broken | 12% | 43.3 | 6.0 | 6.0, 5 | 0 |
| total swapped | | | | 50.3 (41–56) = **34.3%** of eligible (31.7–37%) | |

**Realistic caps per city** (what the spacing allows on every seed tested):

| variant | cap |
|---|---|
| tower | ≤ 7 (the `plan ≥ 3` skyline rule saturates at 7–9) |
| gate | ≤ 6, or ≤ 4 to be met on every seed |
| kiosk | ≤ 5, or ≤ 3 to be met on every seed |
| plaza | ≤ 2 (every cross can take one) |
| ruins | not limited by spacing; the mix sets them |

With towers at 7, structures give about 18 per city (≈12%), so the 25–40% target needs about 20–35 ruins. That fits comfortably: ruins have about 79 low-traffic candidates.

## 10. Proposed config keys (names only; `CONFIG.dress` belongs to the algorithm team)

```ts
dress: {
  landmarks: {
    jitter: 1.5,
    order: ['cross:plaza', 'straight:gate', 'fork:kiosk', 'turn:tower', 'ramp:broken', 'fork:broken', 'straight:broken', 'turn:broken', 'cross:broken'],
    spacing: { structWalk: 2, stackPlan: 1.0, stackLevels: 3,
               same: { gate: [4, 2], tower: [4, 3], kiosk: [3, 2], plaza: [3, 2] },   // [walk, plan cells]
               ruinCluster: 3, ruinSpawnDist: 3, ruinTransitionWalk: 2 },
    caps: { tower: 7, gate: 6, kiosk: 5, plaza: 2 },
    weights: { gate: { trans: 3, rampBoth: 2.5, rampFoot: 2, rampTop: 1.5, run: 0.5, edge: 1, welcome: 1 },
               tower: { tierTop: 2, exposed: 1, prominence: 1, viewers: 1.5 },
               kiosk: { trans: 2, backExposed: 1.5, backEmpty: 0.75, traffic: 1, door: 0.75 },
               plaza: { traffic: 1.5, flatRing: 1 },
               broken: { lowTier: 1.5, exposed: 1, lowTraffic: 1, far: 1, towerSite: -1 } },
    kioskReachesEdge: false,     // true → reject edgeStripBusy forks (§4.3)
    kioskDoorArm: null as null | 'left' | 'right',   // set once the kiosk GLB exists
  },
}
```

## 11. Open questions for Luke

1. **Kiosk footprint:** will it stay at least 11 m (5.5 native) inside the closed edge? If it doesn't, more than half the forks are unusable (§4.3).
2. **Kiosk door chirality:** the door is on one diagonal, so the model is chiral. Which through-arm does the door lean toward? Do you want a mirrored GLB (like `transition-a-mirror`) so the door always greets the busier approach? `render.ts` has no mirror path for variants today.
3. **Tower density:** with the 192 m skyline spacing, 7 towers per city is the most that fits every seed. Is 7 enough, or is a looser `plan ≥ 2` acceptable (for example "twin towers" on different tiers)?
4. **Spawn:** `baseSpawnTile(1, ·)` puts spawn on the highest tile in column 0,0 of either lattice, usually tier 1, 3 or 5, and often a ramp (10 of 20 seeds). Is that intended? It decides where the "welcome gate" and the ruin-free zone sit.
5. **Ruin cluster size:** is 3 linked ruins about right for a "ruined stretch", or do you want ruined quarters to come from `districts.md` instead?
6. **Gates on `extra` straights:** these are excluded (the side arm would hit the gate column). That is fine with 1.6 per city; confirm.
