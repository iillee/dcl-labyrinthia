/**
 * Headless data pass + reference prototype for the dressing rules (tilework/variants_plan/rules/districts.md).
 * Per seed: main generator -> addShiftedLayer (same path as session.ts), then counts by type, tier, lattice,
 * level, walkway degree, hops from spawn, transition contacts and eligibility; then runs the district layer
 * (districts.md) feeding the landmarks.md greedy pass (spacing §5, order §7, caps §9) for two catalogue stages
 * and reports the outcome. `dressProto` is a reference for dress.ts, not production code: the landmark feature
 * scores (landmarks.md §4) are reduced to base + jitter here; only the spacing / order / caps are reproduced.
 *
 *   node node_modules/typescript/bin/tsc tilework/variants_plan/rules/analyze_levels.ts --outDir $env:TEMP\lab-an --rootDir . --module commonjs --target es2020 --moduleResolution node --skipLibCheck --esModuleInterop
 *   node $env:TEMP\lab-an\tilework\variants_plan\rules\analyze_levels.js [first=1] [count=20] [--per-seed]
 */
import { generateWithRetry, getPlacedTilesInOrder, baseSpawnTile, STEP, MIN_Y, BASE_Y, Placed } from '../../../src/level/generator'
import { addShiftedLayer } from '../../../src/level/shift'
import { openingsAt, highDirAt, rotDir, OPP, DX, DZ, S, Dir } from '../../../src/level/tiles'

const r3 = (y: number) => Math.round(y * 1000) / 1000
const eq = (a: number, b: number) => Math.abs(a - b) < 0.01
const edgeY = (p: Placed, d: number) => r3(p.y + (highDirAt(p.type, p.r) === d ? STEP : 0))
const lvl = (p: Placed) => Math.round((p.y - MIN_Y) / STEP)
/** Plan position in half-cell (32 m) units: main (2x+1, 2z+1), shifted (2a+2, 2b+2). */
export const hx = (p: Placed) => p.lat ? 2 * p.x + 2 : 2 * p.x + 1
export const hz = (p: Placed) => p.lat ? 2 * p.z + 2 : 2 * p.z + 1
const plan = (a: Placed, b: Placed) => Math.hypot(hx(a) - hx(b), hz(a) - hz(b)) / 2
const stableKey = (p: Placed) => (p.lat ? 's' : 'm') + p.x + ',' + p.z + ',' + r3(p.y) + (p.kind ? 'k' : '')

// ───────────────────────────── level + graph ─────────────────────────────

/** Walkway graph exactly as the player walks it (transitions are nodes). Same links as scripts/shift-test.ts. */
export function walkGraph(tiles: Placed[]): Map<Placed, Set<Placed>> {
  const mainAt = new Map<string, Placed>(), shAt = new Map<string, Placed>()
  for (const p of tiles) (p.lat ? shAt : mainAt).set(p.x + ',' + p.z, p)
  const adj = new Map<Placed, Set<Placed>>(); tiles.forEach(p => adj.set(p, new Set()))
  const link = (a?: Placed, b?: Placed) => { if (a && b) { adj.get(a)!.add(b); adj.get(b)!.add(a) } }
  for (const p of tiles) {
    if (p.kind) {
      const sd = rotDir(S, p.r), f = OPP[sd]
      link(p, mainAt.get((p.x + DX[sd]) + ',' + (p.z + DZ[sd])))
      const corner = (side: number) => { const ox = DX[f] + DX[side], oz = DZ[f] + DZ[side]; return shAt.get((p.x + (ox > 0 ? 0 : -1)) + ',' + (p.z + (oz > 0 ? 0 : -1))) }
      const right = rotDir(f, 1), left = rotDir(f, 3)
      if (p.kind === 'transition-b') { link(p, corner(right)); link(p, corner(left)) }
      else link(p, p.mirror ? corner(left) : corner(right))
      continue
    }
    const at = p.lat ? shAt : mainAt
    for (const d of openingsAt(p.type, p.r)) {
      const q = at.get((p.x + DX[d]) + ',' + (p.z + DZ[d]))
      if (q && !q.kind && openingsAt(q.type, q.r).has(OPP[d] as Dir) && eq(edgeY(q, OPP[d]), edgeY(p, d))) link(p, q)
    }
  }
  return adj
}

export function hops(adj: Map<Placed, Set<Placed>>, from: Placed): Map<Placed, number> {
  const d = new Map<Placed, number>([[from, 0]]); const q = [from]
  for (let i = 0; i < q.length; i++) for (const n of adj.get(q[i])!) if (!d.has(n)) { d.set(n, d.get(q[i])! + 1); q.push(n) }
  return d
}

export interface Level { seed: number; win: number; tiles: Placed[]; adj: Map<Placed, Set<Placed>>; spawn: Placed; renderSpawn: Placed; dist: Map<Placed, number>; walk: Map<Placed, Map<Placed, number>> }
/** The tile the player is teleported onto: render.spawnPoint() = main cell (0,0) at BASE_Y, tier 0. */
export function spawnTileOf(tiles: Placed[]): Placed {
  return tiles.find(p => !p.kind && !p.lat && (p.tier ?? 0) === 0 && p.x === 0 && p.z === 0 && eq(p.y, BASE_Y))
    ?? baseSpawnTile(1, tiles.filter(p => !p.kind && !p.lat && (p.tier ?? 0) === 0))!
}
export function buildLevelData(seed: number): Level | null {
  const win = generateWithRetry(seed, 20)
  if (win === null) return null
  const res = addShiftedLayer(getPlacedTilesInOrder(), win)
  const tiles = res.tiles
  const adj = walkGraph(tiles)
  const spawn = spawnTileOf(tiles)
  const walk = new Map<Placed, Map<Placed, number>>()
  for (const p of tiles) walk.set(p, hops(adj, p))
  return { seed, win, tiles, adj, spawn, renderSpawn: baseSpawnTile(1, tiles)!, dist: walk.get(spawn)!, walk }
}

/** Every non-transition tile wired to a transition, plus `extra` tiles (reference counts). */
export function transitionContacts(L: Level): Set<Placed> {
  const out = new Set<Placed>()
  for (const p of L.tiles) { if (p.kind) for (const n of L.adj.get(p)!) if (!n.kind) out.add(n); if (p.extra?.length) out.add(p) }
  return out
}

// ───────────────────────────── prototype of the rules ─────────────────────────────

type Fam = 'S' | 'R'
type Catalogue = Partial<Record<string, string[]>>
export const FAMILY: Record<string, Fam> = { gate: 'S', tower: 'S', kiosk: 'S', plaza: 'S', broken: 'R' }
export const CAT_NOW: Catalogue = { straight: ['gate'], turn: ['tower'], fork: ['kiosk'] }
export const CAT_FULL: Catalogue = { straight: ['gate', 'broken'], turn: ['tower', 'broken'], fork: ['kiosk', 'broken'], cross: ['plaza', 'broken'], ramp: ['broken'] }

type Char = 'gateway' | 'civic' | 'ruin' | 'mixed' | 'quiet'
/** The numbers of districts.md (proposed CONFIG.dress.districts) plus the landmarks.md values the prototype reproduces. */
export const P = {
  share: 0.33,                 // target swapped / eligible
  structureShare: 0.45,        // of the swaps (before landmark caps); the shortfall goes to ruins
  tilesPerDistrict: 26, kMin: 4, kMax: 7, minDistrictTiles: 10,
  transitionCost: 1.5,         // per walk edge touching a transition (tile-tile edges cost 1)
  gatewayCost: 2.2,            // spawn site's edge costs x this (keeps the gateway district small)
  deck: ['civic', 'ruin', 'mixed', 'quiet', 'ruin', 'civic'] as Char[],
  affinityJitter: 0.6,         // seeded noise on district ruin affinity
  density: {                   // budget split: family share of a district's family-eligible tiles (relative; rescaled)
    gateway: { S: 0.30, R: 0.00 }, civic: { S: 0.60, R: 0.05 }, ruin: { S: 0.05, R: 0.60 },
    mixed: { S: 0.30, R: 0.25 }, quiet: { S: 0.08, R: 0.06 },
  } as Record<Char, Record<Fam, number>>,
  weight: {                    // districtWeight(variant family, character): multiplier on the landmark score
    gateway: { S: 1.0, R: 0 }, civic: { S: 1.6, R: 0.4 }, ruin: { S: 0.4, R: 1.6 },
    mixed: { S: 1.0, R: 1.0 }, quiet: { S: 0.5, R: 0.5 },
  } as Record<Char, Record<Fam, number>>,
  maxTake: 0.8,                // max share of a district's family-eligible tiles in its budget
  structWeight: { plaza: 0.5, gate: 1.0, kiosk: 0.8, tower: 1.2 } as Record<string, number>,
  variantCap: 0.6,             // max share of a variant's eligible tiles
  tierBiasR: [0.85, 0.91, 0.97, 1.03, 1.09, 1.15],     // ruins lean up (verticalStrength 0.15)
  tierBiasS: [1.075, 1.045, 1.015, 0.985, 0.955, 0.925],
  farRuinBoost: 1.15,          // hops >= q75 of the level
  cluster: { S: { reach: 3, bonus: 0.3 }, R: { reach: 2, bonus: 0.6 } } as Record<Fam, { reach: number; bonus: number }>,
  // landmarks.md values reproduced here (owned there)
  lm: {
    jitter: 1.5, caps: { tower: 7, gate: 6, kiosk: 5, plaza: 2 } as Record<string, number>,
    order: ['cross:plaza', 'straight:gate', 'fork:kiosk', 'turn:tower', 'ramp:broken', 'fork:broken', 'straight:broken', 'turn:broken', 'cross:broken'],
    structWalk: 2, stackPlan: 1.0, stackLevels: 3,
    same: { gate: [4, 2], tower: [4, 3], kiosk: [3, 2], plaza: [3, 2] } as Record<string, [number, number]>,
    ruinCluster: 3, ruinSpawnDist: 3, ruinTransitionWalk: 2,
  },
}

function mulberry32(a: number) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const fnv = (s: string, h = 0x811c9dc5) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) } return h >>> 0 }
/** One independent stream per step, so a catalogue change never reshuffles the districts. */
const stream = (seed: number, salt: string) => mulberry32(fnv(salt, (Math.imul(seed | 0, 31) + 7) >>> 0))
/** Order-independent per-tile noise (landmarks.md §8). */
const jitter = (seed: number, p: Placed, v: string) => mulberry32(fnv(stableKey(p) + ':' + v, (Math.imul(seed | 0, 31) + 7) >>> 0))()

/** Weighted multi-source shortest paths over the walk graph (Dijkstra; ties -> lower site index). */
function weightedDist(L: Level, sources: Placed[], scale0 = 1): { owner: Map<Placed, number>; d: Map<Placed, number> } {
  const owner = new Map<Placed, number>(), d = new Map<Placed, number>()
  const pq: Array<[number, number, Placed]> = []
  sources.forEach((s, i) => { d.set(s, 0); owner.set(s, i); pq.push([0, i, s]) })
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0] || a[1] - b[1] || stableKey(a[2]).localeCompare(stableKey(b[2])))
    const [dc, oi, c] = pq.shift()!
    if (dc > d.get(c)! || owner.get(c) !== oi) continue
    for (const n of L.adj.get(c)!) {
      const nd = dc + (c.kind || n.kind ? P.transitionCost : 1) * (oi === 0 ? scale0 : 1)
      const od = d.get(n)
      if (od === undefined || nd < od - 1e-9 || (Math.abs(nd - od) < 1e-9 && oi < owner.get(n)!)) { d.set(n, nd); owner.set(n, oi); pq.push([nd, oi, n]) }
    }
  }
  return { owner, d }
}

export interface DressOut { variant: Map<Placed, string>; district: Map<Placed, number>; chars: Char[]; eligible: number; target: number; quota: Record<Fam, number>; vq: Map<string, number> }

export function dressProto(L: Level, seed: number, cat: Catalogue): DressOut {
  const tiles = L.tiles.filter(p => !p.kind)
  const W = (a: Placed, b: Placed) => L.walk.get(a)!.get(b) ?? 999
  // ── §2 keep-clear + eligibility
  const clear = new Set<Placed>([L.spawn, ...L.adj.get(L.spawn)!])
  const legal = (p: Placed, v: string) => !clear.has(p) && !(p.extra?.length && v !== 'tower')
  const vars = (p: Placed, c: Catalogue) => (c[p.type] ?? []).filter(v => legal(p, v))
  const eligible = tiles.filter(p => vars(p, cat).length > 0)
  const distPool = tiles.filter(p => vars(p, CAT_FULL).length > 0) // districts never depend on the catalogue stage

  // ── §3 districts
  const rD = stream(seed, 'districts')
  const K = Math.max(P.kMin, Math.min(P.kMax, Math.round(distPool.length / P.tilesPerDistrict)))
  const sorted = [...distPool].sort((a, b) => stableKey(a).localeCompare(stableKey(b)))
  const sites: Placed[] = [L.spawn]
  while (sites.length < K) {
    const { d } = weightedDist(L, sites)
    const far = sorted.map(p => d.get(p) ?? 0), max = Math.max(...far)
    const top = sorted.filter((_, i) => far[i] >= 0.85 * max)
    sites.push(top[Math.floor(rD() * top.length)])
  }
  const { owner } = weightedDist(L, sites, P.gatewayCost)
  for (let pass = 0; pass < K; pass++) {
    const size = new Array(K).fill(0); for (const p of distPool) size[owner.get(p)!]++
    const small = size.map((n, i) => [n, i]).filter(([n, i]) => i > 0 && n > 0 && n < P.minDistrictTiles).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]
    if (!small) break
    const si = small[1], border = new Array(K).fill(0)
    for (const p of L.tiles) if (owner.get(p) === si) for (const n of L.adj.get(p)!) if (owner.get(n) !== si) border[owner.get(n)!]++
    const into = border.indexOf(Math.max(...border))
    for (const p of L.tiles) if (owner.get(p) === si) owner.set(p, into)
  }
  const ids = [...new Set(distPool.map(p => owner.get(p)!))].sort((a, b) => a - b)

  // ── §4 characters
  const q75 = [...L.dist.values()].sort((a, b) => a - b)[Math.floor(L.dist.size * 0.75)]
  const tierOf = (p: Placed) => Math.min(5, p.tier ?? 0)
  const farB = (p: Placed) => (L.dist.get(p) ?? 0) >= q75 ? P.farRuinBoost : 1
  const rC = stream(seed, 'characters')
  const gw = owner.get(L.spawn)!
  const rest = ids.filter(id => id !== gw)
  const aff = new Map<number, number>()
  for (const id of rest) {
    const mem = distPool.filter(p => owner.get(p) === id)
    aff.set(id, mem.reduce((a, p) => a + P.tierBiasR[tierOf(p)] * farB(p), 0) / mem.length + (rC() - 0.5) * P.affinityJitter)
  }
  const deck = P.deck.slice(0, rest.length)
  const ruinN = deck.filter(c => c === 'ruin').length, civicN = deck.filter(c => c === 'civic').length
  const middle = deck.filter(c => c !== 'ruin' && c !== 'civic')
  for (let i = middle.length - 1; i > 0; i--) { const k = Math.floor(rC() * (i + 1)); [middle[i], middle[k]] = [middle[k], middle[i]] }
  const chars: Char[] = []; chars[gw] = 'gateway'
  ;[...rest].sort((a, b) => aff.get(b)! - aff.get(a)! || a - b).forEach((id, i, arr) => { chars[id] = i < ruinN ? 'ruin' : i >= arr.length - civicN ? 'civic' : middle[i - ruinN] })

  // ── §5 quotas
  const N = Math.round(P.share * eligible.length)
  const vEl = new Map<string, number>()
  for (const p of eligible) for (const v of vars(p, cat)) vEl.set(p.type + ':' + v, (vEl.get(p.type + ':' + v) ?? 0) + 1)
  const sKeys = P.lm.order.filter(k => vEl.has(k) && FAMILY[k.split(':')[1]] === 'S')
  const rKeys = P.lm.order.filter(k => vEl.has(k) && FAMILY[k.split(':')[1]] === 'R')
  const capOf = (k: string) => Math.min(Math.floor(P.variantCap * (vEl.get(k) ?? 0) + 0.5), FAMILY[k.split(':')[1]] === 'S' ? P.lm.caps[k.split(':')[1]] ?? 99 : 999)
  const split = (keys: string[], total: number, w: (k: string) => number) => {
    const q = new Map<string, number>(keys.map(k => [k, 0])); let left = total
    for (let it = 0; it < 6 && left > 0; it++) {
      const open = keys.filter(k => q.get(k)! < capOf(k)); if (!open.length) break
      const tw = open.reduce((a, k) => a + w(k), 0)
      const want = open.map(k => left * w(k) / tw), fl = want.map(Math.floor)
      let rem = left - fl.reduce((a, b) => a + b, 0)
      want.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (rem > 0) { fl[i]++; rem-- } })
      open.forEach((k, i) => { const a = Math.min(fl[i], capOf(k) - q.get(k)!); q.set(k, q.get(k)! + a); left -= a })
    }
    return q
  }
  const quota: Record<Fam, number> = { S: 0, R: 0 }
  const vq = split(sKeys, rKeys.length ? Math.round(P.structureShare * N) : N, k => P.structWeight[k.split(':')[1]] ?? 1)
  quota.S = [...vq.values()].reduce((a, b) => a + b, 0)
  quota.R = rKeys.length ? N - quota.S : 0
  for (const [k, v] of split(rKeys, quota.R, k => vEl.get(k)!)) vq.set(k, v)

  // district family budgets (largest remainder, capped at maxTake)
  const budget = new Map<string, number>()
  const famEl = (id: number, f: Fam) => eligible.filter(p => owner.get(p) === id && vars(p, cat).some(v => FAMILY[v] === f)).length
  for (const f of ['S', 'R'] as Fam[]) {
    const raw = ids.map(id => P.density[chars[id]][f] * famEl(id, f)), cap = ids.map(id => Math.floor(P.maxTake * famEl(id, f)))
    let q = ids.map(() => 0)
    for (let it = 0; it < 4; it++) {
      const need = quota[f] - q.reduce((a, b) => a + b, 0); if (need < 1e-6) break
      const tot = raw.reduce((a, r, i) => a + (q[i] < cap[i] ? r : 0), 0); if (tot <= 0) break
      q = q.map((x, i) => q[i] < cap[i] ? Math.min(cap[i], x + need * raw[i] / tot) : x)
    }
    const fl = q.map(Math.floor); let rem = Math.min(quota[f], cap.reduce((a, b) => a + b, 0)) - fl.reduce((a, b) => a + b, 0)
    q.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (rem > 0 && fl[i] < cap[i]) { fl[i]++; rem-- } })
    ids.forEach((id, i) => budget.set(id + f, fl[i]))
  }

  // ── §6 selection: landmarks.md §7 loop, score x districtWeight x tier/far bias x cluster bonus, budgets first
  const variant = new Map<Placed, string>()
  const isS = (p: Placed) => variant.has(p) && FAMILY[variant.get(p)!] === 'S'
  const isR = (p: Placed) => variant.has(p) && FAMILY[variant.get(p)!] === 'R'
  const trans = L.tiles.filter(p => p.kind)
  const ruinComp = (p: Placed) => { const seen = new Set<Placed>([p]); const q = [p]; while (q.length) { const c = q.pop()!; for (const n of L.adj.get(c)!) if (isR(n) && !seen.has(n)) { seen.add(n); q.push(n) } } return seen.size }
  const spacingOk = (p: Placed, v: string): boolean => {
    const f = FAMILY[v], lm = P.lm
    if (f === 'R') {
      if ((L.dist.get(p) ?? 0) < lm.ruinSpawnDist) return false
      if (trans.some(t => W(p, t) < lm.ruinTransitionWalk)) return false
      for (const [q] of variant) if (isS(q) && W(p, q) < lm.structWalk) return false
      return ruinComp(p) <= lm.ruinCluster
    }
    for (const [q, qv] of variant) {
      const w = W(p, q)
      if (w < lm.structWalk) return false
      if (FAMILY[qv] === 'S' && plan(p, q) < lm.stackPlan && Math.abs(p.y - q.y) < lm.stackLevels * STEP) return false
      const same = lm.same[v]
      if (qv === v && same && (w < same[0] || plan(p, q) < same[1])) return false
    }
    return true
  }
  const score = (p: Placed, v: string) => {
    const f = FAMILY[v], c = P.cluster[f]
    const near = [...variant].some(([q, qv]) => FAMILY[qv] === f && W(p, q) <= c.reach)
    return (1 + P.lm.jitter * jitter(seed, p, v))                                  // landmarks.md §4 score goes here
      * P.weight[chars[owner.get(p)!]][f]
      * (f === 'R' ? P.tierBiasR[tierOf(p)] * farB(p) : P.tierBiasS[tierOf(p)])
      * (near ? 1 + c.bonus : 1)
  }
  /** Places up to `want` tiles of the given type:variant keys (one pool), best score first. Returns how many it placed. */
  const place = (keys: string[], want: number): number => {
    let got = 0
    const pool = eligible.filter(p => keys.some(k => k === p.type + ':' + k.split(':')[1] && vars(p, cat).includes(k.split(':')[1])))
    const vOf = (p: Placed) => keys.find(k => k.startsWith(p.type + ':'))!.split(':')[1]
    while (got < want) {
      const free = pool.filter(p => !variant.has(p) && P.weight[chars[owner.get(p)!]][FAMILY[vOf(p)]] > 0 && spacingOk(p, vOf(p)))
      let cands = free.filter(p => (budget.get(owner.get(p)! + FAMILY[vOf(p)]) ?? 0) > 0)
      if (!cands.length) cands = free                                                // spill: any district whose character allows the family
      if (!cands.length) break
      let best = cands[0], bs = -1
      for (const p of cands) { const s = score(p, vOf(p)); if (s > bs + 1e-12 || (Math.abs(s - bs) < 1e-12 && stableKey(p) < stableKey(best))) { best = p; bs = s } }
      const v = vOf(best); variant.set(best, v); got++
      const bk = owner.get(best)! + FAMILY[v]; budget.set(bk, Math.max(0, (budget.get(bk) ?? 0) - 1))
    }
    return got
  }
  let carryR = 0
  for (const key of P.lm.order) {
    if (!vq.has(key)) continue
    const f = FAMILY[key.split(':')[1]]
    const want = vq.get(key)! + (f === 'R' ? carryR : 0)
    if (f === 'R') carryR = 0
    const got = place([key], want)
    if (f === 'S' && rKeys.length) carryR += want - got                              // structure shortfall -> ruins
    if (f === 'R') carryR += want - got                                              // ruin shortfall -> next ruin variant
  }
  if (carryR > 0) place(rKeys, carryR)                                               // final sweep: any ruin type
  return { variant, district: owner, chars, eligible: eligible.length, target: N, quota, vq }
}

// ───────────────────────────── report ─────────────────────────────

const TYPES = ['straight', 'turn', 'fork', 'cross', 'ramp'] as const
const fmt = (o: Record<string | number, number>) => Object.keys(o).sort((a, b) => (isNaN(+a) ? a.localeCompare(b) : +a - +b)).map(k => k + ':' + o[k]).join(' ')
const inc = (o: Record<string | number, number>, k: string | number, n = 1) => { o[k] = (o[k] ?? 0) + n }
const stat = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length); return `min ${s[0]} med ${s[Math.floor(s.length / 2)]} max ${s[s.length - 1]} mean ${m.toFixed(m < 10 ? 2 : 1)}` }

function protoReport(L: Level, cat: Catalogue, push: (k: string, v: number) => void, tag: string, perSeed: boolean, tot: Record<string, number>) {
  const out = dressProto(L, L.win, cat)
  const again = dressProto(L, L.win, cat)
  const same = out.variant.size === again.variant.size && [...out.variant].every(([p, v]) => again.variant.get(p) === v)
  const sw = [...out.variant.keys()]
  const fam = (p: Placed) => FAMILY[out.variant.get(p)!]
  const W = (a: Placed, b: Placed) => L.walk.get(a)!.get(b) ?? 999
  const clustered = sw.filter(p => sw.some(q => q !== p && fam(q) === fam(p) && W(p, q) <= (fam(p) === 'S' ? 3 : 2))).length
  const byD: Record<number, Record<Fam, number>> = {}
  for (const p of sw) { const d = out.district.get(p)!; byD[d] = byD[d] ?? { S: 0, R: 0 }; byD[d][fam(p)]++ }
  const pure = Object.values(byD).reduce((a, c) => a + Math.max(c.S, c.R), 0)
  const dIds = [...new Set(L.tiles.filter(p => !p.kind).map(p => out.district.get(p)!))].sort((a, b) => a - b)
  const sizes = dIds.map(d => L.tiles.filter(p => !p.kind && out.district.get(p) === d).length)
  const dSwaps = dIds.map(d => sw.filter(p => out.district.get(p) === d).length)
  const lowT = sw.filter(p => (p.tier ?? 0) <= 1), highT = sw.filter(p => (p.tier ?? 0) >= 4)
  const ruinShare = (xs: Placed[]) => xs.length ? xs.filter(p => fam(p) === 'R').length / xs.length : 0
  const bv: Record<string, number> = {}; for (const p of sw) inc(bv, p.type + ':' + out.variant.get(p)); for (const k in bv) inc(tot, k, bv[k])
  const comp = (ok: (a: Placed, b: Placed) => boolean) => { const seen = new Set<Placed>(); let best = 0; for (const p of sw) { if (seen.has(p)) continue; let n = 0; const q = [p]; seen.add(p); while (q.length) { const c = q.pop()!; n++; for (const m of L.adj.get(c)!) if (out.variant.has(m) && !seen.has(m) && ok(c, m)) { seen.add(m); q.push(m) } } best = Math.max(best, n) } return best }
  // salt-and-pepper: swaps with no other swap (any family) within 2 hops
  const lonely = sw.filter(p => !sw.some(q => q !== p && W(p, q) <= 2)).length
  // coverage: share of districts (excluding quiet) holding at least 3 swaps
  const live = dIds.filter(d => out.chars[d] !== 'quiet')
  const share = sw.length / out.eligible
  const nS = sw.filter(p => fam(p) === 'S').length
  push(tag + ' eligible', out.eligible); push(tag + ' target', out.target); push(tag + ' swapped', sw.length); push(tag + ' share%', Math.round(share * 1000) / 10)
  push(tag + ' hitTarget', sw.length === out.target ? 1 : 0); push(tag + ' deterministic', same ? 1 : 0)
  push(tag + ' structures', nS); push(tag + ' ruins', sw.length - nS)
  push(tag + ' clustered%', Math.round(clustered / Math.max(1, sw.length) * 100)); push(tag + ' lonely%', Math.round(lonely / Math.max(1, sw.length) * 100))
  push(tag + ' purity%', Math.round(pure / Math.max(1, sw.length) * 100))
  push(tag + ' districts', dIds.length); push(tag + ' districtTilesMin', Math.min(...sizes)); push(tag + ' districtTilesMax', Math.max(...sizes))
  push(tag + ' gatewayTiles', sizes[dIds.indexOf(out.district.get(L.spawn)!)])
  push(tag + ' liveDistricts>=3swaps%', Math.round(live.filter(d => dSwaps[dIds.indexOf(d)] >= 3).length / Math.max(1, live.length) * 100))
  if (lowT.length + highT.length) { push(tag + ' ruin%T0-1', Math.round(ruinShare(lowT) * 100)); push(tag + ' ruin%T4-5', Math.round(ruinShare(highT) * 100)) }
  push(tag + ' maxSameFamilyRun', comp((a, b) => fam(a) === fam(b)))
  push(tag + ' nearestSwapHops', Math.min(...sw.map(p => L.dist.get(p) ?? 99)))
  if (perSeed) console.log(`  ${tag} seed ${L.seed}: eligible ${out.eligible} target ${out.target} swapped ${sw.length} (${(share * 100).toFixed(0)}%) S ${nS} R ${sw.length - nS} | districts [${dIds.map((d, i) => out.chars[d] + ':' + sizes[i] + '/' + dSwaps[i]).join(' ')}] | clustered ${clustered} lonely ${lonely} purity ${pure} | ${fmt(bv)}`)
}

function main() {
  const args = process.argv.slice(2).filter(a => !a.startsWith('--'))
  const perSeed = process.argv.includes('--per-seed')
  const from = Number(args[0] ?? 1), count = Number(args[1] ?? 20)
  const agg: Record<string, number[]> = {}
  const push = (k: string, v: number) => { (agg[k] = agg[k] ?? []).push(v) }
  const typeT: Record<string, number> = {}, tierT: Record<string, number> = {}, lvlT: Record<string, number> = {}, degT: Record<string, number> = {}, hopT: Record<string, number> = {}
  const tierType: Record<string, Record<string, number>> = {}, tierLvl: Record<string, Record<string, number>> = {}
  const rampRunT: Record<string, number> = {}, spawnType: Record<string, number> = {}, renderSpawnT: Record<string, number> = {}
  const totNow: Record<string, number> = {}, totFull: Record<string, number> = {}
  for (let s = from; s < from + count; s++) {
    const L = buildLevelData(s)
    if (!L) { console.log('seed', s, 'FAILED'); continue }
    inc(renderSpawnT, L.renderSpawn === L.spawn ? 'same' : (L.renderSpawn.lat ? 'S' : 'M') + 'T' + (L.renderSpawn.tier ?? 0) + ':' + L.renderSpawn.type)
    const real = L.tiles.filter(p => !p.kind)
    const trans = L.tiles.filter(p => p.kind)
    const contacts = transitionContacts(L)
    const near1 = new Set<Placed>([L.spawn, ...L.adj.get(L.spawn)!])
    const by: Record<string, number> = {}, byTier: Record<string, number> = {}, byLvl: Record<string, number> = {}, byDeg: Record<string, number> = {}
    for (const p of real) {
      inc(by, p.type); inc(typeT, p.type)
      const t = (p.tier ?? 0) + (p.lat ? 'S' : 'M'); inc(byTier, t); inc(tierT, t)
      inc(tierType[t] = tierType[t] ?? {}, p.type); inc(tierLvl[t] = tierLvl[t] ?? {}, lvl(p))
      inc(byLvl, lvl(p)); inc(lvlT, lvl(p))
      const dg = L.adj.get(p)!.size; inc(byDeg, dg); inc(degT, dg)
      inc(hopT, L.dist.get(p) ?? -1)
    }
    inc(spawnType, L.spawn.type + '@T' + (L.spawn.tier ?? 0) + 'L' + lvl(L.spawn))
    const seen = new Set<Placed>()
    let longestRamp = 0
    for (const p of real) if (p.type === 'ramp' && !seen.has(p)) {
      let n = 0; const q = [p]; seen.add(p)
      while (q.length) { const c = q.pop()!; n++; for (const m of L.adj.get(c)!) if (m.type === 'ramp' && !m.kind && !seen.has(m)) { seen.add(m); q.push(m) } }
      inc(rampRunT, n); longestRamp = Math.max(longestRamp, n)
    }
    const extraN = real.filter(p => p.extra?.length).length
    const transAdj = real.filter(p => trans.some(t => L.adj.get(t)!.has(p))).length
    const maxHop = Math.max(...[...L.dist.values()])
    const xs = L.tiles.map(hx), zs = L.tiles.map(hz)
    let stackedNb = 0
    for (const p of real) for (const q of real) if (q !== p && (q.tier ?? 0) !== (p.tier ?? 0) && plan(p, q) <= 1) stackedNb++
    push('tiles', L.tiles.length); push('nonTransition', real.length); push('transitions', trans.length)
    push('transitionAdjacent', transAdj); push('extraTiles', extraN); push('transContactsAll', contacts.size); push('spawnNeighbours', near1.size - 1)
    push('maxHopFromSpawn', maxHop); push('longestRampRun', longestRamp)
    push('planSpanHalfCells', Math.max(Math.max(...xs) - Math.min(...xs) + 1, Math.max(...zs) - Math.min(...zs) + 1))
    push('otherTierWithin1cell', +(stackedNb / real.length).toFixed(2))
    for (const t of TYPES) push('n_' + t, by[t] ?? 0)
    if (perSeed) console.log(`seed ${s}: ${L.tiles.length} tiles, ${trans.length} trans | ${fmt(by)} | tiers ${fmt(byTier)} | levels ${fmt(byLvl)} | deg ${fmt(byDeg)} | maxHop ${maxHop} | extra ${extraN}`)
    protoReport(L, CAT_NOW, push, 'NOW ', perSeed, totNow)
    protoReport(L, CAT_FULL, push, 'FULL', perSeed, totFull)
  }
  console.log('\n== seeds ' + from + '..' + (from + count - 1) + ' ==')
  for (const k of Object.keys(agg)) console.log(k.padEnd(26), stat(agg[k]))
  const tot = Object.values(typeT).reduce((a, b) => a + b, 0)
  console.log('\ntypes (all seeds):', fmt(typeT), '| shares', TYPES.map(t => t + ' ' + ((typeT[t] ?? 0) / tot * 100).toFixed(0) + '%').join(' '))
  console.log('tier/lattice:', fmt(tierT))
  for (const t of Object.keys(tierType).sort()) console.log('  tier ' + t + ':', fmt(tierType[t]), '| levels', fmt(tierLvl[t]))
  console.log('deck level (0 = MIN_Y):', fmt(lvlT))
  console.log('walk degree:', fmt(degT))
  console.log('hops from spawn:', fmt(hopT))
  console.log('ramp run lengths:', fmt(rampRunT))
  console.log('spawn tile (player, spawnPoint):', fmt(spawnType))
  console.log('render.ts baseSpawnTile(1, all tiles) vs player spawn:', fmt(renderSpawnT))
  console.log('NOW  variants (all seeds):', fmt(totNow))
  console.log('FULL variants (all seeds):', fmt(totFull))
}
if (require.main === module) main()
