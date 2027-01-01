/**
 * shift.ts — stacked tiers: the main lattice and the half-cell SHIFTED lattice, alternating upward,
 * joined by the two transition tiles.
 *
 * Geometry (measured from tiles_02.skp, DCL frame, metres, cell centre = 0, deck top = +0.25):
 *   - Every tile: 10×10 pier at the cell centre (it runs the full height below the deck, so one tile per
 *     column per lattice), 10 m wide arms out to the cell edge. Under an arm the arch soffit is at −2.75 at
 *     the cell edge, ≈ −4.0 five metres in, −13.75 at the pier face.
 *   - The shifted lattice sits +16,+16 from the main one: shifted piers stand on main cell CORNERS (never
 *     under a main walkway) and shifted walkways run along main cell BOUNDARIES. The two lattices only meet
 *     at "crossing points" = cell-edge midpoints, which they share.
 *     Rule: at a crossing point a main arm and a shifted arm never have the same edge height. One level apart
 *     (10.767 m) leaves ≈ 6.75 m from the lower deck to the upper arch (≈ 5 m next to a ramp end).
 *   - transition-b (tile32-transition-b.glb, SketchUp Group_3): main-cell tile, socket S to a main neighbour;
 *     its deck stops 5 m short of the N edge, where the exposed arch top matches the underside of a shifted
 *     E-W walkway at the same height. It T-joins the SIDE of a shifted link crossing the N edge point.
 *   - transition-a (tile32-transition-a.glb, Group_4): main-cell tile, socket S; runs 5 m past the N edge and
 *     turns E: it IS the W arm of the shifted cell on the NE corner (drawn without that arm).
 *     tile32-transition-a-mirror.glb turns W into the NW shifted cell.
 *   Transitions join at the same height; levels change only by ramps inside a lattice.
 *
 * Tiers (CONFIG.levels): tier 0 = the normal main-lattice generator (levels L-1..L+1, spawn, bases).
 * Tier t ≥ 1 uses the shifted lattice when t is odd and the main lattice when t is even, on levels
 * L(t-1)..L(t+1) (each tier one level higher), in columns no earlier tier uses. CONFIG.levels.ring adds
 * empty cells around the tier-0 grid so main tiers have room. Each tier is 1..loopsPerTier closed loops
 * (no dead ends) of straight / turn / ramp tiles, every loop joined to the earlier tiers by ≥1 transition,
 * so every tile stays reachable from spawn. A main tile gains one opening where a transition attaches.
 * Deterministic from the level seed.
 */
import { CONFIG } from '../config'
import { stampPeak } from './peakStamp'
import { Placed, GRID_W, GRID_H, STEP, MIN_Y, STACK_DROP, baseTeamOfTile, CELL, MAZE_ORIGIN } from './generator'
import { Dir, S, DX, DZ, OPP, ALL_DIRS, TileType, openingsAt, highDirAt, rotDir } from './tiles'

export const SHIFT_MODELS = {
  'transition-a': 'assets/models/tiles32/tile32-transition-a.glb',
  'transition-a-mirror': 'assets/models/tiles32/tile32-transition-a-mirror.glb',
  'transition-b': 'assets/models/tiles32/tile32-transition-b.glb',
}

export interface TierStats { found?: number; noSpot?: number; noPick?: number; tier: number; lattice: 'main' | 'shifted'; tiles: number; ramps: number; loops: number; transA: number; transAMirror: number; transB: number; topLevel: number }
export interface ShiftStats {
  ok: boolean; reason: string
  /** Tiers built, including tier 0. */
  tiersBuilt: number
  tiers: TierStats[]
  shifted: number; ramps: number; under: number
  transA: number; transAMirror: number; transB: number
  loopsTried: number; expansions: number
  /** Peak-first Layer 1 (CONFIG.peakFirst). */
  peak?: PeakInfo
}
export interface ShiftResult { tiles: Placed[]; main: Placed[]; stats: ShiftStats }

const r3 = (y: number) => Math.round(y * 1000) / 1000
const RING = Math.max(0, CONFIG.levels.ring)
type Lat = 'm' | 's'
const BOUNDS: Record<Lat, [number, number, number, number]> = {
  m: [-RING, GRID_W - 1 + RING, -RING, GRID_H - 1 + RING],
  s: [-RING, GRID_W - 2 + RING, -RING, GRID_H - 2 + RING],
}
const inB = (l: Lat, a: number, b: number) => a >= BOUNDS[l][0] && a <= BOUNDS[l][1] && b >= BOUNDS[l][2] && b <= BOUNDS[l][3]
export const level = (k: number) => r3(MIN_Y + k * STEP)

/** Crossing-point key (16 m units) of a main cell edge / shifted cell edge. */
export const mainEdge = (i: number, j: number, d: Dir) => (2 * i + 1 + DX[d]) + ',' + (2 * j + 1 + DZ[d])
export const shiftEdge = (a: number, b: number, d: Dir) => (2 * a + 2 + DX[d]) + ',' + (2 * b + 2 + DZ[d])
const edgeKey = (l: Lat, a: number, b: number, d: Dir) => l === 'm' ? mainEdge(a, b, d) : shiftEdge(a, b, d)
/** Edge height of a tile's opening d. */
export const edgeY = (p: { type: TileType; r: number; y: number }, d: Dir) => r3(p.y + (highDirAt(p.type, p.r) === d ? STEP : 0))

function rng(seed: number) {
  let s = (Math.imul(seed | 0, 2654435761) ^ 0x5bd1e995) >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
function shuffle<T>(a: T[], rnd: () => number): T[] { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[k]; a[k] = t } return a }

export function tileFor(need: Set<Dir>): { t: TileType; r: number } | null {
  for (const t of ['straight', 'turn', 'fork', 'cross'] as TileType[]) for (let r = 0; r < 4; r++) {
    const o = openingsAt(t, r)
    if (o.size === need.size && [...need].every(d => o.has(d))) return { t, r }
  }
  return null
}

interface LoopCell { a: number; b: number; din: Dir; dout: Dir; ein: number; eout: number }
/** Arm heights at a crossing point; lat 'x' = a transition-a body (blocks both lattices). */
type Entry = { h: number; lat: Lat | 'x' }
const has = (m: Map<string, Entry[]>, k: string, h: number, lats?: Array<Lat | 'x'>) =>
  (m.get(k) ?? []).some(e => Math.abs(e.h - h) < 0.01 && (!lats || lats.indexOf(e.lat) >= 0))
const addE = (m: Map<string, Entry[]>, k: string, e: Entry) => { const l = m.get(k) ?? []; l.push(e); m.set(k, l) }

/** Loop search anchor: start cell + height; never open side `forbid`; optional first exit; cell 2 flat; a main cell to keep free. */
interface Anchor { a: number; b: number; h: number; forbid?: Dir; d0?: Dir; secondFlat?: boolean; avoid?: string }

/**
 * Dense peak (CONFIG.peak): upper tiers are held inside a shrinking footprint around one centre, so they pile up into
 * one mass instead of spreading out. The centre is the centre of mass of the tier-0 base network (deterministic per seed).
 */
let peakC: { x: number; z: number } | null = null
let peakR = Infinity
/** Centre chosen once per stack, at the first capped tier, and reused by the later capped tiers. */
let fixedPeakC: { x: number; z: number } | null = null
const cellCentre = (l: Lat, a: number, b: number) => ({ x: (a + 0.5) * CELL + MAZE_ORIGIN + (l === 's' ? CELL / 2 : 0), z: (b + 0.5) * CELL + MAZE_ORIGIN + (l === 's' ? CELL / 2 : 0) })
const inPeak = (l: Lat, a: number, b: number, slack = 0) => {
  if (!peakC || peakR === Infinity) return true
  const c = cellCentre(l, a, b)
  return Math.hypot(c.x - peakC.x, c.z - peakC.z) <= peakR + slack
}

/** Centre of the densest cluster of the higher tiles built so far (tiles within 1 level of the highest deck so far);
 *  falls back to the centre of mass of everything built so far. Deterministic. */
function denseCentre(all: Placed[]): { x: number; z: number } {
  const lvl = (p: Placed) => Math.round((p.y + STACK_DROP - MIN_Y) / STEP) + (p.type === 'ramp' && !p.kind ? 1 : 0)
  const hi = Math.max(...all.map(lvl))
  let pool = all.filter(p => lvl(p) >= hi - 1)
  if (!pool.length) pool = all
  const cs = pool.map(p => cellCentre(p.lat ? 's' : 'm', p.x, p.z))
  let best = 0, bestN = -1
  for (let i = 0; i < cs.length; i++) {
    let n = 0
    for (const c of cs) if (Math.hypot(c.x - cs[i].x, c.z - cs[i].z) <= 1.6 * CELL) n++
    if (n > bestN) { bestN = n; best = i }
  }
  // average of the cluster around the densest tile
  const near = cs.filter(c => Math.hypot(c.x - cs[best].x, c.z - cs[best].z) <= 1.6 * CELL)
  return { x: near.reduce((s, c) => s + c.x, 0) / near.length, z: near.reduce((s, c) => s + c.z, 0) / near.length }
}

function* findLoop(l: Lat, occ: Set<string>, arms: Map<string, Entry[]>, lv: number[], rnd: () => number, budget: { n: number }, minUnder: number, needTop: boolean, anchor: Anchor): Generator<void, LoopCell[] | null, void> {
  const C = CONFIG.shift
  const [x0, x1, z0, z1] = BOUNDS[l]
  void x0; void x1; void z0; void z1
  const free = (a: number, b: number) => inB(l, a, b) && !occ.has(l + ':' + a + ',' + b) && anchor.avoid !== a + ',' + b && inPeak(l, a, b)
  const clash = (k: string, y: number) => has(arms, k, y)
  const a0 = anchor.a, b0 = anchor.b, e0 = anchor.h
  const dirs = ALL_DIRS.filter(d => d !== anchor.forbid)
  const d0 = anchor.d0 ?? dirs[Math.floor(rnd() * dirs.length)]
  if (!free(a0, b0) || !free(a0 + DX[d0], b0 + DZ[d0])) return null
  if (clash(edgeKey(l, a0, b0, d0), e0)) return null
  const okLevel = (y: number) => lv.some(v => Math.abs(v - y) < 0.01)
  const top = lv[lv.length - 1]
  const visited = new Set<string>([a0 + ',' + b0, (a0 + DX[d0]) + ',' + (b0 + DZ[d0])])
  const path: LoopCell[] = [{ a: a0, b: b0, din: 0 as Dir, dout: d0, ein: e0, eout: e0 }]
  let found: LoopCell[] | null = null
  const score = (p: LoopCell[]) => {
    let ramps = 0, under = 0, reachTop = false
    for (const c of p) {
      if (c.ein !== c.eout) ramps++
      if ((arms.get(edgeKey(l, c.a, c.b, c.dout)) ?? []).length) under++
      if (Math.abs(Math.max(c.ein, c.eout) - top) < 0.01) reachTop = true
    }
    return { ramps, under, reachTop }
  }
  const dfs = function* (): Generator<void, boolean, void> {
    if (--budget.n < 0) return true
    if ((budget.n & 127) === 0) yield
    const cur = path[path.length - 1]
    const a = cur.a + DX[cur.dout], b = cur.b + DZ[cur.dout]
    const din = OPP[cur.dout] as Dir, ein = cur.eout
    const opts: Array<[Dir, number]> = []
    for (const d of ALL_DIRS) {
      if (d === din) continue
      opts.push([d, 0])
      if (d === OPP[din] && !(anchor.secondFlat && path.length === 1)) { opts.push([d, STEP]); opts.push([d, -STEP]) }
    }
    shuffle(opts, rnd)
    if (rnd() < C.rampBias) opts.sort((x, y) => (y[1] !== 0 ? 1 : 0) - (x[1] !== 0 ? 1 : 0))
    for (const [d, dy] of opts) {
      const eout = r3(ein + dy)
      if (!okLevel(eout)) continue
      if (dy !== 0 && cur.ein !== cur.eout && !C.rampsInARow) continue
      const na = a + DX[d], nb = b + DZ[d]
      if (!inB(l, na, nb)) continue
      if (clash(edgeKey(l, a, b, d), eout)) continue
      if (na === a0 && nb === b0) {
        if (eout !== e0 || OPP[d] === d0 || OPP[d] === anchor.forbid) continue
        if (path.length + 1 < C.minLoop) continue
        path.push({ a, b, din, dout: d, ein, eout })
        const keep = path[0].din
        path[0].din = OPP[d] as Dir
        const s = score(path)
        if (s.ramps >= C.minRamps && s.under >= minUnder && (!needTop || s.reachTop)) { found = path.map(c => ({ ...c })); return true }
        path[0].din = keep
        path.pop()
        continue
      }
      if (visited.has(na + ',' + nb) || !free(na, nb) || path.length + 1 >= C.maxLoop) continue
      visited.add(na + ',' + nb)
      path.push({ a, b, din, dout: d, ein, eout })
      if (yield* dfs()) return true
      path.pop()
      visited.delete(na + ',' + nb)
    }
    return false
  }
  yield* dfs()
  return found
}


// ─── Peak-first Layer 1 (CONFIG.peakFirst, Luke Dec 17) ───────────────
// A small Layer 1 ABOVE the stack: two 2×2 rings of flat tiles (the upper deck L(top+2), the lower L(top+1)) joined by a ramp,
// and a ramp down to a landing at the stack's top level. Planned before the tiers grow (its main cells and the shifted cells
// at both ring centres are reserved, so no pier ever stands in a ring hole and no Layer 2 tile shares a column with it), then
// joined down to a Layer 2 main tile by a shortest walkway of new tiles (connectPeak). Lives in the ring cells on one side.
export interface PeakInfo { ok: boolean; note: string; side: number; mirror: boolean; off: number; tiles: number; connectLen: number; connectLevel: number }
interface PeakPlan { tiles: Placed[]; landing: Placed; landIn: Dir; exits: Dir[]; reserveS: string[]; side: number; mirror: boolean; off: number }
/** Layer 1 rows sit this many cells outside the tier bounds; the walkway down may use cells up to here. */
const PEAK_OUT = 2
const inExt = (a: number, b: number) => a >= BOUNDS.m[0] - PEAK_OUT && a <= BOUNDS.m[1] + PEAK_OUT && b >= BOUNDS.m[2] - PEAK_OUT && b <= BOUNDS.m[3] + PEAK_OUT
const dirTo = (dx: number, dz: number): Dir => ALL_DIRS.find(d => DX[d] === dx && DZ[d] === dz)!

function planPeak(seed: number, k: number, maxIdx: number): PeakPlan {
  const rnd = rng(seed * 4099 + 31 + k * 7)
  const side = Math.floor(rnd() * 4), mirror = rnd() < 0.5
  const [mx0, mx1, mz0, mz1] = BOUNDS.m
  const lo0 = side < 2 ? mz0 : mx0, hi0 = side < 2 ? mz1 : mx1
  const off = lo0 + Math.floor(rnd() * Math.max(1, hi0 - lo0 + 1 - 6))
  // u runs along the side (0..6), w inward from the outer ring row (0 outer, 1 inner, 2 = first cell toward the grid)
  const cellOf = (u: number, w: number): [number, number] => {
    const uu = mirror ? 6 - u : u
    const ww = w - PEAK_OUT
    return side === 0 ? [mx0 + ww, off + uu] : side === 1 ? [mx1 - ww, off + uu] : side === 2 ? [off + uu, mz0 + ww] : [off + uu, mz1 - ww]
  }
  const land = maxIdx, lo = maxIdx + 1, hi = maxIdx + 2
  const T: Record<string, [number, number, number]> = {
    B00: [0, 0, hi], B01: [0, 1, hi], B10: [1, 0, hi], B11: [1, 1, hi], RU: [2, 1, lo],
    A30: [3, 0, lo], A31: [3, 1, lo], A40: [4, 0, lo], A41: [4, 1, lo], RD: [5, 1, land], LD: [6, 1, land],
  }
  const links: Array<[string, string, number]> = [
    ['B00', 'B01', hi], ['B00', 'B10', hi], ['B01', 'B11', hi], ['B10', 'B11', hi], ['B11', 'RU', hi], ['RU', 'A31', lo],
    ['A30', 'A31', lo], ['A30', 'A40', lo], ['A31', 'A41', lo], ['A40', 'A41', lo], ['A41', 'RD', lo], ['RD', 'LD', land],
  ]
  const open = new Map<string, Map<Dir, number>>()
  for (const key in T) open.set(key, new Map())
  for (const [a, b, h] of links) {
    const [ax, az] = cellOf(T[a][0], T[a][1]), [bx, bz] = cellOf(T[b][0], T[b][1])
    open.get(a)!.set(dirTo(bx - ax, bz - az), h); open.get(b)!.set(dirTo(ax - bx, az - bz), h)
  }
  const tiles: Placed[] = []
  let landing: Placed | null = null, landIn: Dir = 0 as Dir
  for (const key in T) {
    const [u, w, lv] = T[key]; const [x, z] = cellOf(u, w); const o = open.get(key)!
    const p: Placed = { type: 'straight', r: 0, x, z, y: level(lv), order: 0, tier: CONFIG.levels.count, peak: 1 }
    if (key === 'RU' || key === 'RD') {
      const ds = [...o.keys()]
      p.type = 'ramp'; p.r = o.get(ds[0])! > o.get(ds[1])! ? ds[0] : ds[1]; p.y = level(Math.min(...o.values()))
    } else if (key === 'LD') { landing = p; landIn = [...o.keys()][0] }
    else { const tf = tileFor(new Set(o.keys()))!; p.type = tf.t; p.r = tf.r }
    tiles.push(p)
  }
  const L = landing!
  const exits: Dir[] = []
  for (const [u, w] of [[6, 2], [7, 1]]) { const [x, z] = cellOf(u, w); if (inExt(x, z)) exits.push(dirTo(x - L.x, z - L.z)) }
  const reserveS = [['A30', 'A31', 'A40', 'A41'], ['B00', 'B01', 'B10', 'B11']].map(g => {
    const cs = g.map(n => cellOf(T[n][0], T[n][1]))
    return Math.min(...cs.map(c => c[0])) + ',' + Math.min(...cs.map(c => c[1]))
  })
  return { tiles, landing: L, landIn, exits, reserveS, side, mirror, off }
}

interface PeakConn { path: Placed[]; exit: Dir; target: Placed; targetOpen: Set<Dir>; level: number }
/** Shortest walkway of new main tiles (flat, or straight ramps) from the landing to a flat Layer 2 main tile that can take
 *  one more opening, through free main cells, never sharing a crossing-point height with another arm. */
function connectPeak(plan: PeakPlan, all: Placed[], occ: Set<string>, arms: Map<string, Entry[]>): PeakConn | null {
  const PF = CONFIG.peakFirst
  const lvOf = (y: number) => Math.round((y + STACK_DROP - MIN_Y) / STEP)
  const exMain = new Map<string, Placed>()
  for (const p of all) if (!p.lat && !p.kind) exMain.set(p.x + ',' + p.z, p)
  const L = plan.landing, land = lvOf(L.y)
  const own = new Set(plan.tiles.map(p => p.x + ',' + p.z))
  type Node = { a: number; b: number; din: Dir; ein: number; prev: Node | null; len: number; exit: Dir }
  const q: Node[] = []
  const seen = new Set<string>()
  for (const e of plan.exits) {
    if (has(arms, mainEdge(L.x, L.z, e), L.y, ['s', 'x'])) continue
    q.push({ a: L.x + DX[e], b: L.z + DZ[e], din: OPP[e] as Dir, ein: land, prev: null, len: 1, exit: e })
  }
  const onPath = (n: Node, a: number, b: number) => { for (let c: Node | null = n; c; c = c.prev) if (c.a === a && c.b === b) return true; return false }
  let best: { n: Node; T: Placed; open: Set<Dir> } | null = null
  for (let qi = 0; qi < q.length; qi++) {
    const n = q[qi]
    if (best && n.len > best.n.len) break
    const key = n.a + ',' + n.b
    const T = exMain.get(key)
    if (T) {
      if (T.peak || T.type === 'ramp' || lvOf(T.y) !== n.ein || baseTeamOfTile(T.x, T.z, T.y) !== 0) continue
      const o = openingsAt(T.type, T.r)
      if (o.has(n.din) || (T.extra ?? []).includes(n.din)) continue
      const open = new Set(o); open.add(n.din)
      if (!tileFor(open)) continue
      if (!best || n.ein > best.n.ein) best = { n, T, open }
      continue
    }
    if (!inExt(n.a, n.b) || occ.has('m:' + key) || own.has(key) || n.len > PF.maxConnect) continue
    for (const dout of ALL_DIRS) {
      if (dout === n.din) continue
      for (const dy of dout === OPP[n.din] ? [0, -1, 1] : [0]) {
        const eout = n.ein + dy
        if (eout < PF.minConnectLevel || eout > land) continue
        const na = n.a + DX[dout], nb = n.b + DZ[dout]
        if (own.has(na + ',' + nb) || onPath(n, na, nb)) continue
        if (has(arms, mainEdge(n.a, n.b, dout), level(eout))) continue
        const sk = na + ',' + nb + ',' + dout + ',' + eout
        if (seen.has(sk)) continue
        seen.add(sk)
        q.push({ a: na, b: nb, din: OPP[dout] as Dir, ein: eout, prev: n, len: n.len + 1, exit: n.exit })
      }
    }
  }
  if (!best) return null
  const chain: Node[] = []
  for (let c = best.n.prev; c; c = c.prev) chain.unshift(c)
  const path: Placed[] = []
  chain.forEach((c, i) => {
    const nx = i + 1 < chain.length ? chain[i + 1] : best!.n
    const dout = OPP[nx.din] as Dir, ein = c.ein, eout = nx.ein
    const p: Placed = { type: 'straight', r: 0, x: c.a, z: c.b, y: level(Math.min(ein, eout)), order: 0, tier: CONFIG.levels.count, peak: 1 }
    if (ein === eout) { const tf = tileFor(new Set([c.din, dout]))!; p.type = tf.t; p.r = tf.r }
    else { p.type = 'ramp'; p.r = eout > ein ? dout : c.din }
    path.push(p)
  })
  return { path, exit: best.n.exit, target: best.T, targetOpen: best.open, level: best.n.ein }
}

/** A tile as the spot finder sees it. */
interface View { flat: boolean; y: number; open: Set<Dir>; base: boolean; ref?: Placed; cell?: LoopCell }
interface Spot { kind: 'transition-a' | 'transition-b'; mirror: boolean; i: number; j: number; s: Dir; h: number; n: View; target?: View; side?: Dir; pPrime: string; pRed: string }

function* buildStack(mainIn: Placed[], seed: number, k: number): Generator<void, ShiftResult, void> {
  const C = CONFIG.shift, LV = CONFIG.levels
  const stats: ShiftStats = { ok: false, reason: '', tiersBuilt: 1, tiers: [], shifted: 0, ramps: 0, under: 0, transA: 0, transAMirror: 0, transB: 0, loopsTried: 0, expansions: 0 }
  const main = mainIn.map(p => ({ ...p, tier: 0 }))
  stats.tiers.push({ tier: 0, lattice: 'main', tiles: main.length, ramps: main.filter(p => p.type === 'ramp').length, loops: 0, transA: 0, transAMirror: 0, transB: 0, topLevel: Math.max(...main.map(p => Math.round((p.y + STACK_DROP - MIN_Y) / STEP) + (p.type === 'ramp' ? 1 : 0))) })
  const tierCount = C.enabled ? Math.max(1, LV.count) : 1
  if (tierCount < 2 || GRID_W + 2 * RING < 3) { stats.reason = C.enabled ? 'one tier' : 'off'; stats.ok = !C.enabled || tierCount < 2; return { tiles: main, main, stats } }
  const rnd = rng(seed * 7919 + 17 + k * 1013)
  fixedPeakC = null
  const all: Placed[] = [...main]
  const occ = new Set<string>()
  const arms = new Map<string, Entry[]>()
  const addTile = (p: Placed) => {
    const l: Lat = p.lat ? 's' : 'm'
    occ.add(l + ':' + p.x + ',' + p.z)
    if (p.kind) return
    for (const d of openingsAt(p.type, p.r)) addE(arms, edgeKey(l, p.x, p.z, d), { h: edgeY(p, d), lat: l })
  }
  for (const p of main) addTile(p)
  let order = main.reduce((m, p) => Math.max(m, p.order + 1), 0)
  const budget = { n: C.searchBudget * (tierCount - 1) }
  // Level window per tier: LV.span + 1 levels, starting minRise..maxRise above the previous tier's window
  // (never above the highest level that tier actually reached, so transitions can always find a shared height).
  const MAXIDX = Math.floor((LV.maxHeight - CONFIG.levelYOffset - MIN_Y) / STEP) - 1
  let base = 0, prevTop = stats.tiers[0].topLevel


  /** Places a loop could join the existing structure (pre-check of the spot rules below, loop side unknown). */
  function findAnchors(l: Lat, lv: number[]): Anchor[] {
    const out: Anchor[] = []
    const inLv = (y: number) => lv.some(v => Math.abs(v - y) < 0.01)
    const freeS = (k: string) => { const [a, b] = k.split(',').map(Number); return inB('s', a, b) && !occ.has('s:' + k) }
    const exMain = new Map<string, Placed>(), exShift = new Map<string, Placed>()
    for (const p of all) if (!p.kind) (p.lat ? exShift : exMain).set(p.x + ',' + p.z, p)
    const [mx0, mx1, mz0, mz1] = BOUNDS.m
    for (let i = mx0; i <= mx1; i++) for (let j = mz0; j <= mz1; j++) {
      if (occ.has('m:' + i + ',' + j)) continue
      for (const s of ALL_DIRS) {
        const f = OPP[s] as Dir, ni = i + DX[s], nj = j + DZ[s]
        const pRed = mainEdge(i, j, s), pPrime = mainEdge(i, j, f)
        const corner = (sd: Dir) => { const ox = DX[f] + DX[sd], oz = DZ[f] + DZ[sd]; return (i + (ox > 0 ? 0 : -1)) + ',' + (j + (oz > 0 ? 0 : -1)) }
        const right = rotDir(f, 1), left = rotDir(f, 3)
        if (l === 's') {
          const n = exMain.get(ni + ',' + nj)
          if (!n || n.type === 'ramp' || baseTeamOfTile(n.x, n.z, n.y) !== 0 || !inLv(n.y) || has(arms, pRed, n.y)) continue
          const o = openingsAt(n.type, n.r); o.add(OPP[s] as Dir); if (!tileFor(o)) continue
          const h = r3(n.y), R = corner(right), L = corner(left)
          const [ra, rb] = R.split(',').map(Number)
          if (freeS(R) && freeS(L) && !has(arms, pPrime, h)) out.push({ a: ra, b: rb, h, d0: left, secondFlat: true })
          for (const [T, side] of [[R, left], [L, right]] as Array<[string, Dir]>) {
            if (!freeS(T) || has(arms, pPrime, h)) continue
            const [ta, tb] = T.split(',').map(Number)
            out.push({ a: ta, b: tb, h, forbid: side })
          }
        } else {
          if (!inB('m', ni, nj) || occ.has('m:' + ni + ',' + nj)) continue
          const R = exShift.get(corner(right)), L = exShift.get(corner(left))
          for (const h of lv) {
            if (has(arms, pRed, h)) continue
            const flatAt = (p?: Placed) => !!p && p.type !== 'ramp' && Math.abs(p.y - h) < 0.01
            const okB = flatAt(R) && flatAt(L) && openingsAt(R!.type, R!.r).has(left) && openingsAt(L!.type, L!.r).has(right) && !has(arms, pPrime, h, ['m', 'x'])
            const closed = (p: Placed | undefined, sd: Dir) => flatAt(p) && !openingsAt(p!.type, p!.r).has(sd) && !(p!.extra ?? []).includes(sd)
            const okA = !has(arms, pPrime, h) && (closed(R, left) || closed(L, right))
            if (okB || okA) out.push({ a: ni, b: nj, h, forbid: OPP[s] as Dir, avoid: i + ',' + j })
          }
        }
      }
    }
    return out
  }

  for (let tier = 1; tier < tierCount; tier++) {
    const l: Lat = tier % 2 ? 's' : 'm'
    const PK = CONFIG.peak
    peakC = null; peakR = Infinity
    if (PK.enabled && tier >= PK.fromTier) {
      if (!fixedPeakC) fixedPeakC = denseCentre(all)
      peakC = fixedPeakC
      peakR = (PK.radiusCells[Math.min(tier - PK.fromTier, PK.radiusCells.length - 1)] ?? 99) * CELL
    }
    const rise = LV.minRise + Math.floor(rnd() * (LV.maxRise - LV.minRise + 1))
    base = Math.max(0, Math.min(base + rise, prevTop, MAXIDX - LV.span))
    const lv: number[] = []
    for (let k = base; k <= base + LV.span; k++) lv.push(level(k))
    const ts: TierStats = { tier, lattice: l === 's' ? 'shifted' : 'main', tiles: 0, ramps: 0, loops: 0, transA: 0, transAMirror: 0, transB: 0, topLevel: 0 }
    const tierBudget = { n: Math.min(budget.n, C.searchBudget) }
    const minUnder = tier === 1 ? C.minUnder : LV.minUnder
    let anchors: Anchor[] = []
    // dense peak: pass 0 builds inside the footprint; if no loop fit there, pass 1 rebuilds this tier unconstrained
    // (rather than losing the tier and the height above it).
    const capR = peakR
    for (let pass = 0; pass < 3; pass++) {
    if (pass > 0) {
      if (ts.loops || peakR === Infinity || tierBudget.n <= 0) break
      // pass 1: widen the cap by peak.relaxFactor; pass 2: rebuild this tier unconstrained
      peakR = pass === 1 ? capR * PK.relaxFactor : Infinity
      if (pass === 1 && PK.relaxFactor <= 1) continue
      anchors = []
    }
    for (let attempt = 0; attempt < C.loopAttempts && tierBudget.n > 0 && ts.loops < LV.loopsPerTier; attempt++) {
      if (!anchors.length) {
        anchors = findAnchors(l, lv)
        if (peakR !== Infinity && anchors.some(q => inPeak(l, q.a, q.b))) anchors = anchors.filter(q => inPeak(l, q.a, q.b))
        anchors = shuffle(anchors, rnd); if (!anchors.length) break
      }
      const anchor = anchors.pop()!
      stats.loopsTried++
      const ab = { n: Math.min(tierBudget.n, C.attemptBudget) }
      const before = ab.n
      const loop = yield* findLoop(l, occ, arms, lv, rnd, ab, minUnder, LV.requireTop && ts.loops === 0, anchor)
      yield
      tierBudget.n -= before - Math.max(0, ab.n)
      if (!loop) continue
      ts.found = (ts.found ?? 0) + 1
      // views: one side is the new loop, the other side the existing structure (so the loop joins what is there)
      const loopView = new Map<string, View>()
      for (const c of loop) loopView.set(c.a + ',' + c.b, { flat: c.ein === c.eout, y: Math.min(c.ein, c.eout), open: new Set([c.din, c.dout]), base: false, cell: c })
      const exView = new Map<string, View>()
      for (const p of all) {
        if (p.kind || (l === 'm' ? !p.lat : !!p.lat)) continue
        exView.set(p.x + ',' + p.z, { flat: p.type !== 'ramp', y: p.y, open: new Set([...openingsAt(p.type, p.r), ...(p.extra ?? [])]), base: !p.lat && baseTeamOfTile(p.x, p.z, p.y) !== 0, ref: p })
      }
      const mainView = l === 'm' ? loopView : exView
      const shiftView = l === 's' ? loopView : exView
      const loopArms = new Map<string, Entry[]>()
      for (const [k, v] of arms) loopArms.set(k, [...v])
      for (const c of loop) { addE(loopArms, edgeKey(l, c.a, c.b, c.din), { h: c.ein, lat: l }); addE(loopArms, edgeKey(l, c.a, c.b, c.dout), { h: c.eout, lat: l }) }
      const loopCells = new Set(loop.map(c => c.a + ',' + c.b))
      let spots: Spot[] = []
      const [mx0, mx1, mz0, mz1] = BOUNDS.m
      for (let i = mx0; i <= mx1; i++) for (let j = mz0; j <= mz1; j++) {
        if (occ.has('m:' + i + ',' + j) || (l === 'm' && loopCells.has(i + ',' + j))) continue
        for (const s of ALL_DIRS) {
          const n = mainView.get((i + DX[s]) + ',' + (j + DZ[s]))
          if (!n || !n.flat || n.base) continue
          const h = r3(n.y)
          const nOpen = new Set(n.open); nOpen.add(OPP[s] as Dir)
          if (!tileFor(nOpen)) continue
          const pRed = mainEdge(i, j, s)
          if (has(loopArms, pRed, h)) continue
          const f = OPP[s] as Dir
          const pPrime = mainEdge(i, j, f)
          const corner = (sd: Dir) => {
            const ox = DX[f] + DX[sd], oz = DZ[f] + DZ[sd]
            return (i + (ox > 0 ? 0 : -1)) + ',' + (j + (oz > 0 ? 0 : -1))
          }
          const right = rotDir(f, 1), left = rotDir(f, 3)
          const R = shiftView.get(corner(right)), L = shiftView.get(corner(left))
          if (R && L && R.flat && L.flat && Math.abs(R.y - h) < 0.01 && Math.abs(L.y - h) < 0.01 && R.open.has(left) && L.open.has(right) && !has(loopArms, pPrime, h, ['m', 'x']))
            spots.push({ kind: 'transition-b', mirror: false, i, j, s, h, n, pPrime, pRed })
          for (const [T, sideDir, mirror] of [[R, left, false], [L, right, true]] as Array<[View | undefined, Dir, boolean]>) {
            if (!T || !T.flat || Math.abs(T.y - h) > 0.01 || T.open.has(sideDir) || has(loopArms, pPrime, h)) continue
            spots.push({ kind: 'transition-a', mirror, i, j, s, h, n, target: T, side: sideDir, pPrime, pRed })
          }
        }
      }
      if (!spots.length) { ts.noSpot = (ts.noSpot ?? 0) + 1; continue }
      shuffle(spots, rnd)
      if (peakR !== Infinity) spots = [...spots.filter(sp => inPeak('m', sp.i, sp.j, PK.transitionSlack * CELL)), ...spots.filter(sp => !inPeak('m', sp.i, sp.j, PK.transitionSlack * CELL))]
      const chosen: Spot[] = []
      const usedCell = new Set<string>(), usedSide = new Set<View | string>(), usedP = new Set<string>()
      const extraOpen = new Map<View, Set<Dir>>()
      const kindKey = (s: Spot) => s.kind + (s.mirror ? '-m' : '')
      const ok = (sp: Spot): boolean => {
        if (chosen.indexOf(sp) >= 0 || usedCell.has(sp.i + ',' + sp.j) || usedP.has(sp.pPrime) || usedP.has(sp.pRed)) return false
        for (const c of chosen) if (Math.abs(c.i - sp.i) + Math.abs(c.j - sp.j) <= 1) return false
        if (sp.target && (usedSide.has(sp.target) && [...usedSide].indexOf(sp.target) >= 0) && chosen.some(c => c.target === sp.target && c.side === sp.side)) return false
        const set = new Set(extraOpen.get(sp.n) ?? sp.n.open); set.add(OPP[sp.s] as Dir)
        return tileFor(set) !== null
      }
      while (chosen.length < C.maxTransitions) {
        const have = new Set(chosen.map(kindKey))
        const pick = spots.find(sp => !have.has(kindKey(sp)) && ok(sp)) ?? spots.find(ok)
        if (!pick) break
        chosen.push(pick)
        usedCell.add(pick.i + ',' + pick.j); usedP.add(pick.pPrime); usedP.add(pick.pRed)
        if (pick.target) usedSide.add(pick.target)
        const set = extraOpen.get(pick.n) ?? new Set(pick.n.open)
        set.add(OPP[pick.s] as Dir); extraOpen.set(pick.n, set)
      }
      if (chosen.length < C.minTransitions) { ts.noPick = (ts.noPick ?? 0) + 1; continue }

      // ── commit this loop ──
      const placedOf = new Map<LoopCell, Placed>()
      for (const c of loop) {
        let p: Placed
        if (c.ein === c.eout) {
          const tf = tileFor(new Set([c.din, c.dout]))!
          p = { type: tf.t, r: tf.r, x: c.a, z: c.b, y: c.ein, order: order++, tier }
        } else {
          const high = (c.eout > c.ein ? c.dout : c.din) as Dir // ramp canonical high = N(0) → r = high
          p = { type: 'ramp', r: high, x: c.a, z: c.b, y: Math.min(c.ein, c.eout), order: order++, tier }
          ts.ramps++
        }
        if (l === 's') p.lat = 1
        placedOf.set(c, p)
        if ((arms.get(edgeKey(l, c.a, c.b, c.dout)) ?? []).length) stats.under++
        ts.topLevel = Math.max(ts.topLevel, Math.round((Math.max(c.ein, c.eout) + STACK_DROP - MIN_Y) / STEP))
      }
      // main neighbours gain the opening toward their transition (existing tile or loop tile)
      for (const [v, set] of extraOpen) {
        const p = v.ref ?? placedOf.get(v.cell!)!
        if (p.type === 'ramp') continue
        const tf = tileFor(set)!; p.type = tf.t; p.r = tf.r
      }
      for (const p of placedOf.values()) { all.push(p); addTile(p) }
      for (const v of extraOpen.keys()) if (v.ref) addTile(v.ref)
      for (const sp of chosen) {
        if (sp.target) { const T = sp.target.ref ?? placedOf.get(sp.target.cell!)!; T.extra = [...(T.extra ?? []), sp.side!] }
        const key = sp.kind === 'transition-a' && sp.mirror ? 'transition-a-mirror' : sp.kind
        const tp: Placed = { type: 'straight', r: ((sp.s - S + 4) % 4), x: sp.i, z: sp.j, y: sp.h, order: order++, kind: sp.kind, mirror: sp.mirror, model: SHIFT_MODELS[key as keyof typeof SHIFT_MODELS], tier }
        all.push(tp); addTile(tp)
        addE(arms, sp.pRed, { h: sp.h, lat: 'm' })
        if (sp.kind === 'transition-a') addE(arms, sp.pPrime, { h: sp.h, lat: 'x' })
        if (sp.kind === 'transition-b') ts.transB++
        else if (sp.mirror) ts.transAMirror++
        else ts.transA++
      }
      ts.loops++
      ts.tiles += loop.length
    }
    }
    budget.n -= Math.min(budget.n, C.searchBudget) - Math.max(0, tierBudget.n)
    if (!ts.loops) { stats.reason = 'tier ' + tier + ' (' + ts.lattice + ') found no loop with a transition spot (loops found ' + (ts.found ?? 0) + ', no spot ' + (ts.noSpot ?? 0) + ', budget left ' + tierBudget.n + ')'; break }
    stats.tiers.push(ts)
    stats.tiersBuilt = tier + 1
    prevTop = ts.topLevel
    if (l === 's') stats.shifted += ts.tiles
    stats.ramps += ts.ramps; stats.transA += ts.transA; stats.transAMirror += ts.transAMirror; stats.transB += ts.transB
  }
  let plan: PeakPlan | null = null, con: PeakConn | null = null
  if (CONFIG.peakFirst.enabled && stats.tiersBuilt >= 2) for (let t = 0; t < CONFIG.peakFirst.tries && !con; t++) { plan = planPeak(seed, k * 1000 + t, MAXIDX); con = connectPeak(plan, all, occ, arms) }
  if (plan) {
    stats.peak = { ok: !!con, note: con ? '' : 'no walkway from the Layer 1 landing to Layer 2', side: plan.side, mirror: plan.mirror, off: plan.off,
      tiles: plan.tiles.length + (con ? con.path.length : 0), connectLen: con ? con.path.length : -1, connectLevel: con ? con.level : -1 }
    if (con) {
      const tf = tileFor(new Set([plan.landIn, con.exit]))!; plan.landing.type = tf.t; plan.landing.r = tf.r
      const tt = tileFor(con.targetOpen)!; con.target.type = tt.t; con.target.r = tt.r
      for (const p of [...plan.tiles, ...con.path]) { p.order = order++; all.push(p); addTile(p) }
      addTile(con.target)
    }
  }
  stats.expansions = C.searchBudget * (tierCount - 1) - Math.max(0, budget.n)
  stats.ok = stats.tiersBuilt >= 2
  if (stats.ok && stats.tiersBuilt === tierCount) stats.reason = ''
  return { tiles: all, main: all.filter(p => !p.lat && !p.kind && (p.tier ?? 0) === 0), stats }
}

/** Whole stack, retried with fresh random streams (CONFIG.levels.restarts) until every tier fits; keeps the best. */
function* tierSteps(main: Placed[], seed: number): Generator<void, ShiftResult, void> {
  let best: ShiftResult | null = null
  const want = CONFIG.shift.enabled ? Math.max(1, CONFIG.levels.count) : 1
  // Peak-first: a stack whose Layer 1 could not be joined is retried with a new Layer 1 placement (up to peakFirst.tries).
  const PF = CONFIG.peakFirst
  const good = (r: ShiftResult) => !PF.enabled || !!r.stats.peak?.ok
  const tries = Math.max(1, CONFIG.levels.restarts)
  for (let k = 0; k < tries; k++) {
    const r: ShiftResult = yield* buildStack(main, seed, k)
    if (!best || (good(r) && !good(best)) || (good(r) === good(best) && (r.stats.tiersBuilt > best.stats.tiersBuilt || (r.stats.tiersBuilt === best.stats.tiersBuilt && r.tiles.length > best.tiles.length)))) best = r
    if (best.stats.tiersBuilt >= want && good(best)) break
    yield
  }
  return best!
}

/** Synchronous (tests, scripts). */
export function addShiftedLayer(main: Placed[], seed: number): ShiftResult {
  const it = tierSteps(main, seed)
  let r = it.next()
  while (!r.done) r = it.next()
  return stampResult(r.value, seed)
}

/** Peak stamp (CONFIG.peakStamp) on a finished stack. */
function stampResult(res: ShiftResult, seed: number): ShiftResult {
  if (!CONFIG.peakStamp.enabled) return res
  const tiles = stampPeak(res.tiles, seed)
  return { ...res, tiles, main: tiles.filter(p => !p.lat && !p.kind && (p.tier ?? 0) === 0) }
}

/** Time-sliced: call step(budgetMs) once per frame until it returns the result. */
export interface TierJob { step(budgetMs: number): ShiftResult | null; readonly ms: number; readonly slices: number }
export function startTierJob(main: Placed[], seed: number): TierJob {
  const it = tierSteps(main, seed)
  let res: ShiftResult | null = null, ms = 0, slices = 0
  return {
    get ms() { return ms }, get slices() { return slices },
    step(budgetMs: number) {
      if (res) return res
      const t0 = Date.now(); slices++
      while (Date.now() - t0 < budgetMs) { const r = it.next(); if (r.done) { res = stampResult(r.value, seed); break } }
      ms += Date.now() - t0
      return res
    },
  }
}
