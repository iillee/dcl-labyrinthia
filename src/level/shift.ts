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
import { Placed, GRID_W, GRID_H, STEP, MIN_Y, baseTeamOfTile } from './generator'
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

function* findLoop(l: Lat, occ: Set<string>, arms: Map<string, Entry[]>, lv: number[], rnd: () => number, budget: { n: number }, minUnder: number, needTop: boolean, anchor: Anchor): Generator<void, LoopCell[] | null, void> {
  const C = CONFIG.shift
  const [x0, x1, z0, z1] = BOUNDS[l]
  void x0; void x1; void z0; void z1
  const free = (a: number, b: number) => inB(l, a, b) && !occ.has(l + ':' + a + ',' + b) && anchor.avoid !== a + ',' + b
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

/** A tile as the spot finder sees it. */
interface View { flat: boolean; y: number; open: Set<Dir>; base: boolean; ref?: Placed; cell?: LoopCell }
interface Spot { kind: 'transition-a' | 'transition-b'; mirror: boolean; i: number; j: number; s: Dir; h: number; n: View; target?: View; side?: Dir; pPrime: string; pRed: string }

function* buildStack(mainIn: Placed[], seed: number, k: number): Generator<void, ShiftResult, void> {
  const C = CONFIG.shift, LV = CONFIG.levels
  const stats: ShiftStats = { ok: false, reason: '', tiersBuilt: 1, tiers: [], shifted: 0, ramps: 0, under: 0, transA: 0, transAMirror: 0, transB: 0, loopsTried: 0, expansions: 0 }
  const main = mainIn.map(p => ({ ...p, tier: 0 }))
  stats.tiers.push({ tier: 0, lattice: 'main', tiles: main.length, ramps: main.filter(p => p.type === 'ramp').length, loops: 0, transA: 0, transAMirror: 0, transB: 0, topLevel: Math.max(...main.map(p => Math.round((p.y - MIN_Y) / STEP) + (p.type === 'ramp' ? 1 : 0))) })
  const tierCount = C.enabled ? Math.max(1, LV.count) : 1
  if (tierCount < 2 || GRID_W + 2 * RING < 3) { stats.reason = C.enabled ? 'one tier' : 'off'; stats.ok = !C.enabled || tierCount < 2; return { tiles: main, main, stats } }
  const rnd = rng(seed * 7919 + 17 + k * 1013)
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
    const rise = LV.minRise + Math.floor(rnd() * (LV.maxRise - LV.minRise + 1))
    base = Math.max(0, Math.min(base + rise, prevTop, MAXIDX - LV.span))
    const lv: number[] = []
    for (let k = base; k <= base + LV.span; k++) lv.push(level(k))
    const ts: TierStats = { tier, lattice: l === 's' ? 'shifted' : 'main', tiles: 0, ramps: 0, loops: 0, transA: 0, transAMirror: 0, transB: 0, topLevel: 0 }
    const tierBudget = { n: Math.min(budget.n, C.searchBudget) }
    const minUnder = tier === 1 ? C.minUnder : LV.minUnder
    let anchors: Anchor[] = []
    for (let attempt = 0; attempt < C.loopAttempts && tierBudget.n > 0 && ts.loops < LV.loopsPerTier; attempt++) {
      if (!anchors.length) { anchors = shuffle(findAnchors(l, lv), rnd); if (!anchors.length) break }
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
      const spots: Spot[] = []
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
        ts.topLevel = Math.max(ts.topLevel, Math.round((Math.max(c.ein, c.eout) - MIN_Y) / STEP))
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
    budget.n -= Math.min(budget.n, C.searchBudget) - Math.max(0, tierBudget.n)
    if (!ts.loops) { stats.reason = 'tier ' + tier + ' (' + ts.lattice + ') found no loop with a transition spot (loops found ' + (ts.found ?? 0) + ', no spot ' + (ts.noSpot ?? 0) + ', budget left ' + tierBudget.n + ')'; break }
    stats.tiers.push(ts)
    stats.tiersBuilt = tier + 1
    prevTop = ts.topLevel
    if (l === 's') stats.shifted += ts.tiles
    stats.ramps += ts.ramps; stats.transA += ts.transA; stats.transAMirror += ts.transAMirror; stats.transB += ts.transB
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
  for (let k = 0; k < Math.max(1, CONFIG.levels.restarts); k++) {
    const r: ShiftResult = yield* buildStack(main, seed, k)
    if (!best || r.stats.tiersBuilt > best.stats.tiersBuilt || (r.stats.tiersBuilt === best.stats.tiersBuilt && r.tiles.length > best.tiles.length)) best = r
    if (best.stats.tiersBuilt >= want) break
    yield
  }
  return best!
}

/** Synchronous (tests, scripts). */
export function addShiftedLayer(main: Placed[], seed: number): ShiftResult {
  const it = tierSteps(main, seed)
  let r = it.next()
  while (!r.done) r = it.next()
  return r.value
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
      while (Date.now() - t0 < budgetMs) { const r = it.next(); if (r.done) { res = r.value; break } }
      ms += Date.now() - t0
      return res
    },
  }
}
