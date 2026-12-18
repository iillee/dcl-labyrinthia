# Districts and mix (pass 1: tile swaps)

Planner: city structure and mix. Binding: `../design-constraints.md`, `../team-brief.md`.
Data and reference prototype: `analyze_levels.ts` in this folder (seeds 1–20, current config: gridSize 5, 6 tiers, 64 m cells). Run:

```
node node_modules/typescript/bin/tsc tilework/variants_plan/rules/analyze_levels.ts --outDir $env:TEMP\lab-an --rootDir . --module commonjs --target es2020 --moduleResolution node --skipLibCheck --esModuleInterop
node $env:TEMP\lab-an\tilework\variants_plan\rules\analyze_levels.js 1 20 --per-seed
```

**Split with `landmarks.md`.** That doc owns *where each variant may go and how far apart*: per-variant eligibility, feature scores (§4), spacing (§5), pass order (§7), per-variant caps (§9), jitter (§8). This doc owns *the city above that*: keep-clear zones, districts, district characters, the overall mix and per-variant quotas, district budgets, and the cluster bonus. `landmarks.md` asks for exactly three inputs and this doc defines them: `districtOf(tile)` (§3), `quota[type:variant]` (§5), `districtWeight(variant, district)` (§6). The one change this doc asks of the `landmarks.md` §7 loop is in §6.3: re-rank after each pick, and check district budgets first.

The prototype `dressProto` runs the whole chain (districts → quotas → the `landmarks.md` §7 loop with its §5 spacing and §9 caps). Only the landmark feature scores are left out: the prototype uses `1 + 1.5·jitter` in their place. All numbers below come from it.

---

## 0. What the data says (seeds 1–20)

| | min / median / max per city |
|---|---|
| tiles (incl. transitions) | 123 / 160 / 172 |
| transitions | 6 / 9 / 11 |
| straight · turn · fork · cross · ramp | 11/17/26 · 39/49/64 · 8/12/15 · 0/1/3 · 45/70/79 |
| type shares (all seeds) | ramp 46%, turn 34%, straight 11%, fork 8%, cross 1% |
| tiles linked to a transition | 12 / 18 / 26 |
| `extra` tiles (transition-a joins a closed side) | 4 / 6 / 9 |
| walk degree 2 / 3 / 4 (all seeds) | 2487 / 438 / 30 (84% / 15% / 1%) |
| walk distance spawn → farthest tile | 24 / 37 / 44 hops |
| ramp runs (linked ramps) 1/2/3/4/5/6/7 long (all seeds) | 420 / 162 / 82 / 49 / 23 / 5 / 4 |
| plan footprint | 21 × 21 half-cells (672 m), every seed |
| other-tier tiles within 1 cell in plan, per tile | 2.4 / 2.8 / 3.3 |
| eligible, today's catalogue (gate, tower, kiosk) | 58 / 74 / 88 |
| eligible, full planned catalogue | 113 / 145 / 158 |

Per tier (all 20 seeds), the tier's tiles by type and deck level (level 0 = `MIN_Y`, player spawn is on level 1):

| tier (lattice) | tiles | straight / turn / fork / cross / ramp | levels |
|---|---|---|---|
| 0 (main) | 459 | 71 / 144 / 110 / 23 / 111 | 0–2 |
| 1 (shifted) | 664 | 76 / 258 / 0 / 0 / 330 | 1–5 |
| 2 (main) | 634 | 69 / 158 / 74 / 3 / 330 | 2–6 |
| 3 (shifted) | 474 | 48 / 188 / 0 / 0 / 238 | 3–7 |
| 4 (main) | 404 | 40 / 118 / 52 / 0 / 194 | 4–7 |
| 5 (shifted) | 320 | 34 / 130 / 0 / 0 / 156 | 4–7 |

What this means for the rules:

- **The walkway is corridors.** 84% of tiles have two links, so the graph is long loops joined by transitions and a few forks. Regions grown along the walk graph come out as continuous stretches of street, one to a few loops each. That is what you walk through, so districts are defined on the walk graph (§3), not as plan regions. A plan region would cut every corridor into many short pieces: 2.8 tiles from other tiers stand within one cell of each tile.
- **Ramps are almost half the city, and only ruins can take them** (`ramp:broken`). Structures have about 55% of tiles to work with; ruins have all of them. The ruin share decides most of the visual mix.
- **Shifted tiers have no forks or crosses.** Kiosks and plazas only appear on tiers 0, 2 and 4.
- **Upper tiers are far from spawn.** The spawn is on tier 0, level 1, at a grid corner. Height and walk distance go together, so a rule on one is mostly a rule on the other.
- **Spawn data correction.** The player is teleported to `render.spawnPoint()` = main cell (0,0) at `BASE_Y`, i.e. the **tier-0 turn** at (0,0), on all 20 seeds. `baseSpawnTile(1, tiles)` (used by `render.ts` for the reveal, and proposed as "spawn" in `landmarks.md` §1/§6) returns the highest tile in column (0,0) of *either* lattice: a different, upper-tier tile on 18 of 20 seeds (shifted tier 1/3/5, a ramp on 10). `dress.ts` must use the real one (§2).

## 1. The rule in one paragraph

Each city is cut into 4–6 **districts** along its walkways (seeded sites, weighted walk distance, borders preferring transitions). The spawn district is always the **gateway** (structures only, no ruins). The others get **characters** from a fixed deck (civic, ruin, mixed, quiet, …). Ruin districts go where the ruin affinity is highest, which with the current numbers means high and far from spawn. A fixed share of the eligible tiles (33%) is swapped every seed. It is split into per-variant quotas (structures first, capped by `landmarks.md`, the rest ruins) and into per-district budgets by character density. The `landmarks.md` greedy loop then places variants by its own scores × the district weight × a small cluster bonus, inside the budgets, under its spacing rules. Result: the same mix every seed, ruins and structures in recognisable quarters, a clean arrival, and a different city each roll.

## 2. Keep-clear and eligibility

```ts
spawn  = tiles.find(p => !p.kind && !p.lat && (p.tier ?? 0) === 0 && p.x === 0 && p.z === 0 && |p.y - BASE_Y| < 0.01)
      ?? baseSpawnTile(1, tiles.filter(p => !p.kind && !p.lat && (p.tier ?? 0) === 0))   // fallback, same as render.spawnPoint()
clear  = { spawn } ∪ walkNeighbours(spawn)            // always 2 neighbours in the data (spawn is a tier-0 turn)
legal(p, v) = !p.kind && !clear.has(p) && !(p.extra?.length && v !== 'tower')   // landmarks.md §3.3
eligible    = tiles with at least one v in CONFIG.dress.catalogue[p.type] where legal(p, v)
```

- **Transitions are never swapped.** Their walk-graph links still count for distances.
- **Spawn and its two walk neighbours stay base.** The first thing you see is the plain tile vocabulary, and the first variant appears 2 hops out (median 3). The `landmarks.md` "welcome gate" bonus (`1 ≤ spawnDist ≤ 2`) still works at 2.
- Ruins also keep `landmarks.md`'s siting bans (`spawnDist ≥ 3`, `walk ≥ 2` from every transition). These are siting rules, not eligibility, so they do not change the share denominator. The transition-b partners (the two shifted tiles over its arch-top notch) are walk 1 from it, so the transition ban already keeps their deck edges intact.
- `eligible` is the denominator of the mix and the `eligible` field of `DressStats`. It changes with the catalogue: 74 tiles median today, 145 with the full catalogue.

## 3. Districts

Graph: the walk graph of `landmarks.md` §1 (transitions are nodes). **Edge cost** is 1 between two tiles and `transitionCost = 1.5` on an edge touching a transition, so crossing a transition costs 3 instead of 2. District borders therefore tend to fall on transitions, and a tier change reads as entering a new quarter.

```ts
pool  = tiles with a legal variant under the FULL catalogue (straight/turn/fork/cross/ramp)   // independent of today's catalogue
K     = clamp(round(pool.length / 26), 4, 7)              // data: 4–6, median 6
rD    = stream(seed, 'districts')                          // §8

// sites: spawn first, then farthest-point sampling with a seeded pick among the near-farthest
sites = [spawn]
while (sites.length < K) {
  d    = dijkstra(sites)                                   // edge costs above, no gateway scaling here
  max  = max over pool of d
  top  = pool.filter(p => d[p] >= 0.85 * max).sort(stableKey)
  sites.push(top[floor(rD() * top.length)])
}

// assignment: multi-source Dijkstra, gateway grows slower; ties -> lower site index, then stableKey
owner = dijkstra(sites, costScale: site 0 (spawn) x gatewayCost = 2.2)

// merge small districts (never the gateway): fewer than 10 pool tiles -> into the neighbour sharing most walk edges
repeat while some district i > 0 has 1..9 pool tiles: merge the smallest into argmax border edges
```

Transitions get an owner too (they are graph nodes) but are never swapped.

Result (seeds 1–20): **4–6 districts** (median 6); smallest district 13–22 tiles (median 18), largest 33–55 (median 36); **gateway 14–41 tiles** (median 26). Without the 2.2 gateway scaling the gateway was 31–58 tiles, a third of the city.

## 4. Characters

| character | role | budget density S / R (§5) | `districtWeight` S / R (§6) |
|---|---|---|---|
| **gateway** | spawn district: tidy, a few structures, no ruins | 0.30 / 0.00 | 1.0 / 0 |
| **civic** | built-up quarter: dense structures | 0.60 / 0.05 | 1.6 / 0.4 |
| **ruin** | fallen quarter: dense ruins | 0.05 / 0.60 | 0.4 / 1.6 |
| **mixed** | both, moderate | 0.30 / 0.25 | 1.0 / 1.0 |
| **quiet** | mostly base tiles: a pause between quarters | 0.08 / 0.06 | 0.5 / 0.5 |

`districtWeight = 0` is a hard ban: no ruin is ever placed in the gateway.

**Deck** (fixed, so the mix of quarters is the same every seed): non-gateway districts take the first `K − 1` entries of `['civic', 'ruin', 'mixed', 'quiet', 'ruin', 'civic']`. With 4 non-gateway districts: civic, ruin, mixed, quiet. With 5: plus a second ruin.

**Who gets which card** (where the quarters land changes every seed):

```ts
rC = stream(seed, 'characters')
q75 = 75th percentile of walk distance from spawn over all tiles
farB(p)  = walk(spawn, p) >= q75 ? 1.15 : 1
tierR(t) = [0.85, 0.91, 0.97, 1.03, 1.09, 1.15][min(t, 5)]       // ruins lean up (verticalStrength 0.15)
aff(d)   = mean over pool tiles of d of tierR(tier) * farB  +  (rC() - 0.5) * 0.6   // affinityJitter 0.6; draw once per district in id order
sort non-gateway districts by aff desc (ties: id)
the first #ruin cards -> 'ruin'; the last #civic cards -> 'civic'; the middle get the remaining cards in seeded shuffle order (rC)
```

So ruin quarters sit high and far, and civic quarters low and nearer the gateway. That sets up "the lived-in lower city and the fallen heights" (see open question 2: `landmarks.md` §4.5 leans ruins the other way).

## 5. The mix: quotas and budgets

### 5.1 Total

`N = round(share · eligible)` with **`share = 0.33`**, the middle of the 25–40% band with room on both sides. With the full catalogue the prototype places exactly N on **20 of 20 seeds: 37–52 swaps, 32.7–33.3%**.

### 5.2 Family split and per-variant quotas

1. **Structures.** Target `round(structureShare · N)`, `structureShare = 0.45`. When the catalogue has no ruins yet, the target is all of N. Split it over the available structure variants by weight `plaza 0.5, gate 1.0, kiosk 0.8, tower 1.2` (largest remainder). Cap each at `min(landmarks.md §9 cap, round(0.6 · eligible tiles of that type:variant))`, with caps tower 7, gate 6, kiosk 5, plaza 2. Overflow goes to the variants that still have room.
2. **Ruins** get the rest: `N − Σ structure quotas`. They are split over the ruin variants in proportion to their eligible counts (so `ramp:broken` takes about half), each capped at 60% of its type's eligible tiles.
3. **Shortfall flows to ruins.** If spacing leaves a structure quota short during selection, the missing count is added to the next ruin quota. If a ruin quota runs short, the rest carries down the ruin order. A final sweep over all ruin types places what is left. Only if that still fails is the city left short (never seen in the data).

In practice the landmark caps bind: structures come out at **16–20 per city** (median 19: tower 7, gate 4–6, kiosk 4–5, plaza 0–2), so structures are 34–43% of the swaps and **ruins 21–33** (median 30). Raising `structureShare` changes nothing until `landmarks.md` loosens its caps.

### 5.3 District budgets

For each family f, each district gets a budget proportional to `density[character][f] × (its eligible tiles that can take f)`. Budgets are rescaled so they sum to the family quota, each capped at `0.8 ×` the district's f-eligible tiles (overflow redistributed, up to 4 rounds), and rounded by largest remainder (ties: district id). Budgets steer; they are not hard limits. A family that runs out of budgeted room spills into any district whose `districtWeight` for it is above 0 (§6.3).

Result: districts are mostly one family. **Purity** (the share of swaps that match their district's majority family) is 76–88%, median 82%. 75–100% of non-quiet districts (median 100%) hold at least 3 swaps, so no quarter is empty.

### 5.4 Stage with today's catalogue (gate, tower, kiosk only)

Today's catalogue gives a target of 33% of 58–88 eligible = 19–29, but the landmark caps (7 + 6 + 5) allow at most 18. **Swapped: 16–18 per city = 20.5–27.6% (median 24%)**, just below the band on most seeds. This is expected and fixes itself as soon as `ramp:broken` exists (ramps are 46% of tiles). Options are in open question 1.

## 6. Placement: what this doc adds to the `landmarks.md` §7 loop

### 6.1 Score

```
score(p, v) = landmarkScore(p, v)                      // landmarks.md §4: base + features + 1.5·jitter
            × districtWeight(family(v), character(districtOf(p)))   // §4 table
            × verticalBias(family(v), tier(p))         // R: tierR(t) and x farB(p) = 1.15 when walk(spawn,p) >= q75
                                                       // S: [1.075, 1.045, 1.015, 0.985, 0.955, 0.925][t]
            × (1 + clusterBonus(family(v)) · nearSameFamily(p, v))
nearSameFamily = 1 if some already-assigned tile of the same family is within reach hops (walk), else 0
clusterBonus / reach:  structures 0.3 within 3 hops,  ruins 0.6 within 2 hops
```

### 6.2 Why these numbers

- The **cluster bonus** pulls the next pick of a family toward what is already placed, so ruins form stretches and structures form a "built" street. `landmarks.md` §5 still keeps structures `walk ≥ 2` apart and ruin runs `≤ 3` linked tiles, so a ruin stretch reads as broken – broken – broken – intact – broken, not one dead block. With reach 2 the bonus lands exactly on the tile past a gap. With reach 3, a structure can pull another across one tile plus a ramp.
- **verticalStrength 0.15** is mild on purpose. Measured share of ruins among swaps, tiers 0–1 / tiers 4–5 (mean over seeds 1–20, full catalogue):

  | setting | tiers 0–1 | tiers 4–5 |
  |---|---|---|
  | neutral (`verticalStrength 0`, no far boost, affinityJitter 5 = random cards) | 39% | 62% |
  | **default (0.15, far 1.15, jitter 0.6)** | **28%** | **81%** |
  | strong (0.30) | 21% | 86% |
  | "ruins below" (−0.15, no far term in the affinity) | 44% | 51% |

  The neutral row shows the layout already leans ruins upward: upper tiers are ramp-heavy and far, and the gateway bans ruins near spawn. "Ruins below" can only roughly even it out. Purity, clustering and the exact total are the same in all four rows.

### 6.3 Loop changes (on top of `landmarks.md` §7)

```ts
for key of landmarks.order:                      // cross:plaza, straight:gate, fork:kiosk, turn:tower, ramp:broken, fork:broken, straight:broken, turn:broken, cross:broken
  if !catalogue has key: continue
  want = quota[key] (+ carried ruin shortfall, ruins only)
  while placed(key) < want:
    free  = pool(key).filter(p => unassigned && districtWeight(fam, char(p)) > 0 && spacingOk(p, v))   // landmarks.md §5
    cands = free.filter(p => budget[district(p)][fam] > 0)
    if cands empty: cands = free                                  // spill
    if cands empty: break                                         // short -> carry (§5.2.3)
    best = argmax score(p, v), ties by stableKey                  // RE-RANK every pick: nearSameFamily and spacing change as tiles are placed
    assign; budget[district(best)][fam] -= 1 (floor 0)
  carry shortfall: structure -> ruin quotas; ruin -> next ruin key
final: if ruin carry > 0, run the same loop once over all ruin keys as one pool
```

Re-ranking every pick costs about 50 picks × 150 candidates × a spacing check over ≤ 50 assigned tiles, which is trivial. The spacing check needs all-pairs walk distance: one BFS per tile, ~160 BFS of ~160 nodes.

## 7. Noise and monotony: targets and measured values

| check | target | full catalogue (seeds 1–20, min / med / max) |
|---|---|---|
| swapped / eligible | exactly `round(0.33·E)` | 32.7 / 33.1 / 33.3%, exact on 20/20 |
| **clustered**: a swap with a same-family swap within 3 hops (structures) / 2 hops (ruins) | ≥ 65% | 68 / 79 / 85% |
| **lonely**: a swap with no other swap of any kind within 2 hops (salt-and-pepper) | ≤ 30% | 13 / 20 / 30% |
| district purity | ≥ 75% | 76 / 82 / 88% |
| non-quiet districts with ≥ 3 swaps | ≥ 75% | 75 / 100 / 100% |
| longest linked run of one family | ≤ 3 (`landmarks.md` ruin cap) | 3 / 3 / 3 |
| nearest swap to spawn (hops) | ≥ 2 | 2 / 3 / 4 |
| no ruins in the gateway district | 0 | 0 |
| structures per city | – | 16 / 19 / 20 |
| ruins per city | – | 21 / 30 / 33 |
| share of ruins among swaps on tiers 0–1 / tiers 4–5 | – | 28% / 81% (mean) |
| same input → same output | always | 20/20 (each seed run twice) |

Today's catalogue: clustered 50 / 67 / 88%, lonely 39 / 67 / 78%. Structures are landmarks and `landmarks.md` keeps them apart on purpose, so "lonely" is expected there and only tracked for the full catalogue.

Variant totals over 20 seeds (full catalogue): ramp:broken 289, turn:broken 198, tower 139, gate 114, kiosk 98, straight:broken 88, plaza 18, fork:broken 3. `fork:broken` is rare because 7 of 12 forks are transition-adjacent (ruins banned there) and kiosks take 5 of the rest.

**Monotony across seeds.** What stays fixed every seed is the mix (N, the structure counts, the ruin counts, the deck of characters) and the arrival (gateway, clear spawn). What changes is the sites (seeded farthest-point picks among the top 15%), which district gets which card (affinity + 0.6 jitter + seeded middle shuffle), and every landmark pick (jitter). Example quarter lists (character:tiles/swaps), full catalogue:

- seed 1: gateway 30/6 · mixed 18/6 · ruin 36/16 · civic 19/5 · ruin 33/15 · quiet 17/2
- seed 7: gateway 22/3 · ruin 18/11 · quiet 36/10 · mixed 28/11 · civic 34/9
- seed 13: gateway 17/4 · ruin 13/7 · quiet 14/2 · ruin 38/20 · mixed 26/6 · civic 46/10

## 8. Determinism

- No `Math.random`. Two seeded streams, each derived from the seed and a step name so they never shift each other: `stream(seed, name) = mulberry32(fnv1a(name, seed·31 + 7))`. One is `'districts'` (site picks), the other `'characters'` (affinity jitter, then the middle-card shuffle). All draws happen in a fixed order: districts in id order, candidate lists sorted by `stableKey`.
- Landmark jitter is `landmarks.md` §8 (a hash of `stableKey + ':' + variant`), independent of iteration order.
- Districts are computed from the **full** catalogue's eligibility, so adding a new variant GLB does not move districts or characters. Only quotas and picks change.
- `stableKey(p) = (lat ? 's' : 'm') + x + ',' + z + ',' + round3(y)` (`landmarks.md` §7). Every sort and argmax breaks ties on it.

## 9. Proposed `CONFIG.dress` keys (this doc's part)

```ts
dress: {
  share: 0.33,
  structureShare: 0.45,
  districts: {
    tilesPerDistrict: 26, min: 4, max: 7, minTiles: 10,
    transitionCost: 1.5, gatewayCost: 2.2, siteTopShare: 0.85,
    deck: ['civic', 'ruin', 'mixed', 'quiet', 'ruin', 'civic'],
    affinityJitter: 0.6,
  },
  characters: {   // [S, R]
    density: { gateway: [0.30, 0.00], civic: [0.60, 0.05], ruin: [0.05, 0.60], mixed: [0.30, 0.25], quiet: [0.08, 0.06] },
    weight:  { gateway: [1.0, 0],     civic: [1.6, 0.4],   ruin: [0.4, 1.6],   mixed: [1.0, 1.0],   quiet: [0.5, 0.5] },
    maxTake: 0.8,
  },
  structureWeights: { plaza: 0.5, gate: 1.0, kiosk: 0.8, tower: 1.2 },
  variantCap: 0.6,
  verticalStrength: 0.15,      // tierR(t) = 1 + v·(t − 2.5)/2.5,  tierS(t) = 1 − v/2·(t − 2.5)/2.5
  farRuinBoost: 1.15,          // walk(spawn, p) >= 75th percentile
  cluster: { structure: { reach: 3, bonus: 0.3 }, ruin: { reach: 2, bonus: 0.6 } },
  keepClearSpawnNeighbours: true,
}
```

`DressStats` additions that help review (optional): `districts: { character, tiles, swapped }[]` and `short: number` (target − swapped).

## 10. Coordination with `landmarks.md`

1. **Spawn tile.** `landmarks.md` §1/§6 uses `baseSpawnTile(1, tiles)`. That is an upper-tier tile on 18/20 seeds, not where the player stands. Use the §2 definition here. (`render.ts` uses `baseSpawnTile(1, tiles)` only to show that tile at full size during the reveal. It probably has the same bug, but it is cosmetic and `reveal` is off.)
2. **Ruin height.** `landmarks.md` §4.5 gives ruins `tier ≤ 1: +1.5`. This doc puts ruin quarters high and far. Both together cancel out and blur the quarters. Pick one (open question 2). If Luke picks "ruins below", flip `verticalStrength` to −0.15 and remove `farB` from the affinity. The gateway's ruin ban then keeps ruins off the lowest tiers near spawn anyway.
3. **`tierEdge`** (gate +1) should become "district border" as `landmarks.md` already plans: `districtOf(p) != districtOf(n)` for some walk neighbour n. Borders sit on transitions by construction, so it mostly coincides with `transAdj`.
4. `landmarks.md` §7 "leave the quota short, do not relax spacing" is kept for structures. The shortfall moves to ruins (§5.2), which is what keeps the total exact.

## 11. Open questions for Luke

1. **Today's catalogue is below the band.** With only gate / tower / kiosk, the `landmarks.md` caps allow 16–18 structures = 20–28% of eligible (median 24%). Accept until `ramp:broken` lands, or loosen the caps? Raising gate and kiosk by 2–3 would reach about 27–28%, if their spacing (`landmarks.md` §5) leaves room. Not measured.
2. **Where do ruins live?** Default here: the **heights and the far end are ruined, the low city near spawn is lived in** (ruins are 28% of swaps on tiers 0–1, 81% on tiers 4–5). Alternatives (§6.2): neutral (39% / 62%, what the layout gives on its own), or "old foundations below" (44% / 51%, the `landmarks.md` §4.5 lean; the layout prevents a true reversal).
3. **Structure vs ruin balance.** With the landmark caps, the full-catalogue mix is about 19 structures + 30 ruins (ruins are 60% of swaps). Is a more ruined than built city the intent? If not, the levers are higher structure caps in `landmarks.md`, or `share 0.28`. Measured at 0.28: 28.0% swapped, 18 structures + 22 ruins, purity 82%, but lonely swaps rise to 26% (max 41%).
4. **Spawn neighbours.** Kept base here (the first variant appears 2+ hops away, median 3). OK, or should a welcome gate be allowed right next to spawn?
5. **Quiet districts.** One "quiet" quarter per city (mostly base tiles) gives rhythm. Keep it, or replace it with a second mixed?
6. **Spawn tile in `render.ts`.** Confirm the player spawn is the tier-0 tile at (0,0) (`spawnPoint()`), and whether `baseSpawnTile(1, sh.tiles)` in `buildLevel` should be limited to tier 0 (it currently picks an upper-tier tile, which only matters when `reveal` is on).
