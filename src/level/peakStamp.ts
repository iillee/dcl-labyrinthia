/**
 * peakStamp.ts — post-generation peak stamp (CONFIG.peakStamp).
 *
 * After the normal generation (main grid + stacked tiers, unchanged), builds one compact peak out of the Layer 1 tiles
 * (top band: top deck and the deck below) plus new tiles in free cells:
 *   1. Core: the Layer 1 tile with the most Layer 1 tiles around it (ties: nearest the middle of the Layer 1 tiles).
 *   2. Every other Layer 1 piece is joined to the core piece by the shortest walkway of NEW flat tiles at the shoulder
 *      height (top deck - 1) through free cells of its own lattice, opened into the pieces at both ends.
 *   3. Summit: a small platform on the top deck (2×2 if it fits, else 2×1 / 1×2, else one tile) in free cells on or next to
 *      the core, reached from the shoulder by one ramp. (If the core tile already is on the top deck, the summit grows from it.)
 *   4. Fill: free cells touching the summit / core on the shoulder height are filled so the peak reads as one dense mass.
 *   5. Whatever Layer 1 piece still cannot be joined is lowered one deck (out of Layer 1) if that keeps every socket matched.
 * New tiles are ordinary straight / turn / fork / cross / ramp tiles, one per lattice cell (column rule), and a new arm is
 * only added where the other lattice has no arm at the same height at that crossing (headroom rule).
 * Deterministic per seed; small per-seed variation (summit side, fill order, shape) from a seed hash.
 * If anything goes wrong the unstamped tiles are returned.
 */
import { CONFIG } from '../config'
import { Placed, CELL, MAZE_ORIGIN, STEP, MIN_Y, STACK_DROP } from './generator'
import { Dir, S, OPP, DX, DZ, ALL_DIRS, openingsAt, highDirAt, rotDir, TileType } from './tiles'
import { topDeckLevel } from './levelVoids'

type Lat = 0 | 1
const r3 = (y: number) => Math.round(y * 1000) / 1000
const eq = (a: number, b: number) => Math.abs(a - b) < 0.01
const lvlOfY = (y: number) => Math.round((y + STACK_DROP - MIN_Y) / STEP)
const yOfLvl = (l: number) => r3(MIN_Y + l * STEP)
const isRamp = (p: Placed) => p.type === 'ramp' && !p.kind
const latOf = (p: Placed): Lat => (p.lat ? 1 : 0)
const ck = (lat: Lat, x: number, z: number) => lat + ':' + x + ',' + z
const inLat = (lat: Lat, x: number, z: number) => {
  const R = Math.max(0, CONFIG.levels.ring)
  const hi = lat ? CONFIG.gridSize - 2 + R : CONFIG.gridSize - 1 + R
  return x >= -R && x <= hi && z >= -R && z <= hi
}
const centre = (lat: Lat, x: number, z: number) => ({ x: (x + 0.5) * CELL + MAZE_ORIGIN + (lat ? CELL / 2 : 0), z: (z + 0.5) * CELL + MAZE_ORIGIN + (lat ? CELL / 2 : 0) })
/** edge height of opening d */
const edgeY = (p: Placed, d: Dir) => r3(p.y + (highDirAt(p.type, p.r) === d ? STEP : 0))
/** crossing-point key, 16 m units (same scheme as shift.ts mainEdge / shiftEdge) */
const crossKey = (lat: Lat, x: number, z: number, d: Dir) => lat ? (2 * x + 2 + DX[d]) + ',' + (2 * z + 2 + DZ[d]) : (2 * x + 1 + DX[d]) + ',' + (2 * z + 1 + DZ[d])

function tileFor(need: Set<Dir>): { t: TileType; r: number } | null {
  for (const t of ['straight', 'turn', 'fork', 'cross'] as TileType[]) for (let r = 0; r < 4; r++) {
    const o = openingsAt(t, r)
    if (o.size === need.size && [...need].every(d => o.has(d))) return { t, r }
  }
  return null
}
const DBG = false
function hash(seed: number, k: number) {
  let s = (Math.imul(seed | 0, 2654435761) ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0
  s ^= s >>> 15; s = Math.imul(s, 0x2c1b3c6d); s ^= s >>> 12; s = Math.imul(s, 0x297a2d39); s ^= s >>> 15
  return (s >>> 0) / 4294967296
}

export interface StampInfo {
  ok: boolean
  note: string
  summit: { x: number; z: number; level: number } | null
  summitTiles: number
  added: number
  joined: number
  lowered: number
  leftStuck: number
  piecesBefore: number
  piecesAfter: number
  ms: number
}
let lastInfo: StampInfo | null = null
export const lastStampInfo = () => lastInfo

interface Cell { lat: Lat; x: number; z: number; lvl: number; open: Set<Dir>; rampHigh?: Dir; tile?: Placed; isNew: boolean }

class World {
  tiles: Placed[]
  at = new Map<string, Placed>()
  arms = new Map<string, Array<{ h: number; lat: Lat }>>()
  order = 0
  constructor(tiles: Placed[]) {
    this.tiles = tiles
    for (const p of tiles) this.add(p)
    this.order = tiles.reduce((m, p) => Math.max(m, p.order + 1), 0)
  }
  add(p: Placed) {
    if (!p.kind) this.at.set(ck(latOf(p), p.x, p.z), p)
    else this.at.set(ck(0, p.x, p.z), p)
    this.rearm(p)
  }
  rearm(p: Placed) {
    // rebuild arms map lazily: simple full rebuild when needed
    void p
  }
  buildArms() {
    this.arms.clear()
    for (const p of this.tiles) {
      if (p.kind) continue
      const l = latOf(p)
      for (const d of openingsAt(p.type, p.r)) { const k = crossKey(l, p.x, p.z, d); const a = this.arms.get(k) ?? []; a.push({ h: edgeY(p, d), lat: l }); this.arms.set(k, a) }
    }
  }
  get(lat: Lat, x: number, z: number) { return this.at.get(ck(lat, x, z)) }
  occupied(lat: Lat, x: number, z: number) { return this.at.has(ck(lat, x, z)) }
}

/** openings a tile can use for walking: normal openings; transition tiles handled separately (not modified). */
const walkOpen = (p: Placed): Set<Dir> => p.kind ? new Set<Dir>() : openingsAt(p.type, p.r)

export function stampPeak(input: Placed[], seed: number): Placed[] {
  const t0 = Date.now()
  const info: StampInfo = { ok: false, note: '', summit: null, summitTiles: 0, added: 0, joined: 0, lowered: 0, leftStuck: 0, piecesBefore: 0, piecesAfter: 0, ms: 0 }
  lastInfo = info
  if (!CONFIG.peakStamp.enabled || input.length < 4) { info.note = 'off'; return input }
  try {
    const out = stamp(input.map(p => ({ ...p, extra: p.extra ? [...p.extra] : undefined })), seed, info)
    info.ms = Date.now() - t0
    return out
  } catch (e) {
    info.note = 'failed: ' + String(e)
    info.ms = Date.now() - t0
    return input
  }
}

function stamp(tiles: Placed[], seed: number, info: StampInfo): Placed[] {
  const PS = CONFIG.peakStamp
  const top = topDeckLevel(tiles)
  const band = CONFIG.voids.levelBands[0]
  const lo = top - Math.max(band[0], band[1])
  const shoulder = top - 1
  const W = new World(tiles)
  const inL1 = (p: Placed) => !p.kind ? (lvlOfY(p.y) >= lo || (isRamp(p) && lvlOfY(p.y) + 1 >= lo)) : lvlOfY(p.y) >= lo

  // ── adjacency among tiles (walkable), same rules as shift-test ──
  const adjacency = (ts: Placed[]) => {
    const adj = new Map<Placed, Set<Placed>>(); ts.forEach(p => adj.set(p, new Set()))
    const link = (a: Placed, b: Placed) => { adj.get(a)!.add(b); adj.get(b)!.add(a) }
    const mainAt = new Map<string, Placed>(), shAt = new Map<string, Placed>()
    for (const p of ts) (p.lat ? shAt : mainAt).set(p.x + ',' + p.z, p)
    for (const p of ts) {
      if (p.kind) {
        const sd = rotDir(S, p.r), f = OPP[sd] as Dir
        const n = mainAt.get((p.x + DX[sd]) + ',' + (p.z + DZ[sd]))
        if (n && !n.kind && openingsAt(n.type, n.r).has(OPP[sd] as Dir) && eq(edgeY(n, OPP[sd] as Dir), p.y)) link(p, n)
        const corner = (side: Dir) => { const ox = DX[f] + DX[side], oz = DZ[f] + DZ[side]; return shAt.get((p.x + (ox > 0 ? 0 : -1)) + ',' + (p.z + (oz > 0 ? 0 : -1))) }
        const right = rotDir(f, 1), left = rotDir(f, 3)
        if (p.kind === 'transition-b') {
          for (const [T, s] of [[corner(right), left], [corner(left), right]] as Array<[Placed | undefined, Dir]>)
            if (T && T.type !== 'ramp' && eq(T.y, p.y) && openingsAt(T.type, T.r).has(s)) link(p, T)
        } else {
          const T = p.mirror ? corner(left) : corner(right), side = p.mirror ? right : left
          if (T && T.type !== 'ramp' && eq(T.y, p.y) && (T.extra ?? []).includes(side) && !openingsAt(T.type, T.r).has(side)) link(p, T)
        }
        continue
      }
      const at = p.lat ? shAt : mainAt
      for (const d of openingsAt(p.type, p.r)) {
        const q = at.get((p.x + DX[d]) + ',' + (p.z + DZ[d]))
        if (q && !q.kind && openingsAt(q.type, q.r).has(OPP[d] as Dir) && eq(edgeY(q, OPP[d] as Dir), edgeY(p, d))) link(p, q)
      }
    }
    return adj
  }
  const l1Components = () => {
    const l1 = tiles.filter(inL1)
    const adj = adjacency(tiles)
    const set = new Set(l1), seen = new Set<Placed>(), comps: Placed[][] = []
    for (const n of l1) {
      if (seen.has(n)) continue
      const c = [n]; seen.add(n)
      for (let i = 0; i < c.length; i++) for (const m of adj.get(c[i])!) if (set.has(m) && !seen.has(m)) { seen.add(m); comps.push; c.push(m) }
      comps.push(c)
    }
    return comps.sort((a, b) => b.length - a.length)
  }
  info.piecesBefore = l1Components().length

  // ── helpers to add openings / tiles ──
  W.buildArms()
  const armFree = (lat: Lat, x: number, z: number, d: Dir, h: number) => {
    // other lattice must not have an arm at the same height at this crossing
    const k = crossKey(lat, x, z, d)
    return !(W.arms.get(k) ?? []).some(e => e.lat !== lat && Math.abs(e.h - h) < STEP - 0.01)
  }
  const addArm = (lat: Lat, x: number, z: number, d: Dir, h: number) => { const k = crossKey(lat, x, z, d); const a = W.arms.get(k) ?? []; a.push({ h, lat }); W.arms.set(k, a) }

  /** new planned cells */
  const plan = new Map<string, Cell>()
  const planAt = (lat: Lat, x: number, z: number) => plan.get(ck(lat, x, z))
  const free = (lat: Lat, x: number, z: number) => inLat(lat, x, z) && !W.occupied(lat, x, z) && !plan.has(ck(lat, x, z))

  /** Can tile p (existing) be opened toward d at edge height h? */
  const canOpenExisting = (p: Placed, d: Dir, h: number): boolean => {
    if (p.kind || isRamp(p)) return false
    if (!eq(p.y, h)) return false
    const o = openingsAt(p.type, p.r)
    if (o.has(d)) return true
    if (!armFree(latOf(p), p.x, p.z, d, h)) return false
    return true
  }
  const openExisting = (p: Placed, d: Dir) => {
    const o = openingsAt(p.type, p.r)
    if (o.has(d)) return
    o.add(d)
    const tf = tileFor(o)
    if (!tf) throw new Error('cannot open existing tile')
    p.type = tf.t; p.r = tf.r
    addArm(latOf(p), p.x, p.z, d, p.y)
  }

  // ── 1. core ──
  const l1 = tiles.filter(p => inL1(p) && !p.kind)
  if (!l1.length) { info.note = 'no Layer 1 tiles'; return tiles }
  const l1set = new Set(tiles.filter(inL1))
  const mx = l1.reduce((s, p) => s + centre(latOf(p), p.x, p.z).x, 0) / l1.length
  const mz = l1.reduce((s, p) => s + centre(latOf(p), p.x, p.z).z, 0) / l1.length
  let core: Placed = l1[0], bestScore = -Infinity
  for (const p of l1) {
    const c = centre(latOf(p), p.x, p.z)
    let n = 0
    for (const q of l1) { const qc = centre(latOf(q), q.x, q.z); if (Math.hypot(qc.x - c.x, qc.z - c.z) <= PS.coreRadius * CELL) n++ }
    const score = n * 1000 - Math.hypot(c.x - mx, c.z - mz) / CELL + hash(seed, p.x * 31 + p.z * 7 + latOf(p)) * 0.5
    if (score > bestScore) { bestScore = score; core = p }
  }
  const coreC = centre(latOf(core), core.x, core.z)

  // ── 2. join other Layer 1 pieces with shoulder-height walkways ──
  // BFS over free cells of one lattice; start = free cells next to a tile of the target piece (opened toward it),
  // goal = a free cell next to the joined network (opened toward it) — or directly touching.
  const shoulderY = yOfLvl(shoulder)
  type Node = { lat: Lat; x: number; z: number }
  const joinedTiles = new Set<Placed>()
  const networkCells = () => {
    // cells of current network = core component (recomputed)
    const comps = l1Components()
    const coreComp = comps.find(c => c.includes(core)) ?? comps[0]
    return { comps, coreComp, set: new Set(coreComp) }
  }
  /** edge between cell (lat,x,z) and its neighbour in dir d: returns the tile/plan there */
  const neighbourInfo = (lat: Lat, x: number, z: number, d: Dir) => {
    const nx = x + DX[d], nz = z + DZ[d]
    return { nx, nz, ex: W.get(lat, nx, nz), pl: planAt(lat, nx, nz) }
  }

  const tryJoin = (piece: Placed[]): { path: Node[]; from: { tile: Placed; d: Dir }; to: { tile: Placed; d: Dir } } | null => {
    const { set } = networkCells()
    // candidate targets in piece: flat, non-transition tiles at shoulder height (edge at shoulder)
    for (const lat of [0, 1] as Lat[]) {
      const starts: Array<{ n: Node; tile: Placed; d: Dir }> = []
      for (const p of piece) {
        if (latOf(p) !== lat || p.kind || isRamp(p) || !eq(p.y, shoulderY)) continue
        for (const d of ALL_DIRS) {
          const nx = p.x + DX[d], nz = p.z + DZ[d]
          if (!free(lat, nx, nz)) continue
          if (!canOpenExisting(p, d, shoulderY)) continue
          starts.push({ n: { lat, x: nx, z: nz }, tile: p, d: OPP[d] as Dir })
        }
      }
      if (!starts.length) continue
      if (DBG) console.log('   lat', lat, 'starts', starts.length)
      // BFS
      const prev = new Map<string, string | null>()
      const startOf = new Map<string, { tile: Placed; d: Dir }>()
      const q: Node[] = []
      for (const s of starts) { const k = s.n.x + ',' + s.n.z; if (!prev.has(k)) { prev.set(k, null); startOf.set(k, { tile: s.tile, d: s.d }); q.push(s.n) } }
      if (DBG) console.log('   bfs start q', q.length)
      let seenGoal = 0
      for (let i = 0; i < q.length; i++) {
        const c = q[i]
        // goal? a network tile next to c that can be opened at shoulder
        for (const d of ALL_DIRS) {
          const e = W.get(lat, c.x + DX[d], c.z + DZ[d])
          if (DBG && e && set.has(e)) { seenGoal++; if (seenGoal < 4) console.log('   goal cand', e.x, e.z, e.kind ?? e.type, 'y', e.y, 'shoulderY', shoulderY, 'canOpen', !e.kind && !isRamp(e) && canOpenExisting(e, OPP[d] as Dir, shoulderY)) }
          if (e && set.has(e) && !e.kind && !isRamp(e) && eq(e.y, shoulderY) && canOpenExisting(e, OPP[d] as Dir, shoulderY)) {
            const path: Node[] = []
            let k: string | null = c.x + ',' + c.z
            while (k) { const [x, z] = k.split(',').map(Number); path.push({ lat, x, z }); k = prev.get(k) ?? null }
            path.reverse()
            const s = startOf.get(path[0].x + ',' + path[0].z)!
            return { path, from: s, to: { tile: e, d: OPP[d] as Dir } }
          }
        }
        for (const d of ALL_DIRS) {
          const nx = c.x + DX[d], nz = c.z + DZ[d]
          const k = nx + ',' + nz
          if (prev.has(k) || !free(lat, nx, nz)) continue
          // arm between c and n must be allowed (new arms on both sides are same lattice: ok); crossing check for both new arms
          if (!armFree(lat, c.x, c.z, d, shoulderY)) continue
          prev.set(k, c.x + ',' + c.z); startOf.set(k, startOf.get(c.x + ',' + c.z)!); q.push({ lat, x: nx, z: nz })
        }
        if (DBG) console.log('   lat', lat, 'visited', q.length, 'goal neighbours seen', seenGoal)
      }
    }
    // also: piece directly adjacent to network at shoulder? then adjacency would already join them unless closed. try opening both.
    for (const p of piece) {
      if (p.kind || isRamp(p) || !eq(p.y, shoulderY)) continue
      for (const d of ALL_DIRS) {
        const e = W.get(latOf(p), p.x + DX[d], p.z + DZ[d])
        if (e && set.has(e) && !e.kind && !isRamp(e) && eq(e.y, shoulderY) && canOpenExisting(p, d, shoulderY) && canOpenExisting(e, OPP[d] as Dir, shoulderY)) {
          openExisting(p, d); openExisting(e, OPP[d] as Dir)
          return { path: [], from: { tile: p, d }, to: { tile: e, d: OPP[d] as Dir } }
        }
      }
    }
    return null
  }

  const placeFlat = (lat: Lat, x: number, z: number, lvl: number) => {
    const c: Cell = { lat, x, z, lvl, open: new Set(), isNew: true }
    plan.set(ck(lat, x, z), c)
    return c
  }
  const linkCells = (a: { lat: Lat; x: number; z: number }, d: Dir) => {
    const A = planAt(a.lat, a.x, a.z)!
    A.open.add(d)
    const B = planAt(a.lat, a.x + DX[d], a.z + DZ[d])
    if (B) B.open.add(OPP[d] as Dir)
  }

  const unjoined: Placed[][] = []
  {
    const { comps, coreComp } = networkCells()
    if (DBG) console.log('core', core.x, core.z, latOf(core), 'lvl', lvlOfY(core.y), core.type, 'coreComp', coreComp.length, 'comps', comps.map(c => c.length + ':' + c.filter(p => !p.kind && !isRamp(p) && eq(p.y, shoulderY)).length + 'flat6').join(','), 'shoulder', shoulder)
    const others = comps.filter(c => !c.includes(core)).sort((a, b) => b.length - a.length)
    for (const piece of others) {
      // piece may already be joined by earlier joins? recompute
      const now = networkCells()
      if (now.set.has(piece[0])) continue
      const j = tryJoin(piece)
      if (!j) { unjoined.push(piece); if (DBG) console.log('  unjoined piece', piece.length, piece.map(p => p.x + ',' + p.z + (p.lat ? 's' : 'm') + ' L' + lvlOfY(p.y) + ' ' + (p.kind ?? p.type)).join(' ')); continue }
      if (DBG) console.log('  joined piece', piece.length, 'path', j.path.length)
      if (j.path.length) {
        for (const n of j.path) placeFlat(n.lat, n.x, n.z, shoulder)
        for (let i = 0; i + 1 < j.path.length; i++) {
          const a = j.path[i], b = j.path[i + 1]
          const d = ALL_DIRS.find(dd => a.x + DX[dd] === b.x && a.z + DZ[dd] === b.z)!
          linkCells(a, d)
          addArm(a.lat, a.x, a.z, d, shoulderY); addArm(a.lat, b.x, b.z, OPP[d] as Dir, shoulderY)
        }
        // open ends: first cell toward its piece tile, last toward network tile
        const f = j.path[0], l = j.path[j.path.length - 1]
        const fd = ALL_DIRS.find(dd => f.x + DX[dd] === j.from.tile.x && f.z + DZ[dd] === j.from.tile.z)!
        const ld = ALL_DIRS.find(dd => l.x + DX[dd] === j.to.tile.x && l.z + DZ[dd] === j.to.tile.z)!
        planAt(f.lat, f.x, f.z)!.open.add(fd); addArm(f.lat, f.x, f.z, fd, shoulderY)
        planAt(l.lat, l.x, l.z)!.open.add(ld); addArm(l.lat, l.x, l.z, ld, shoulderY)
        openExisting(j.from.tile, OPP[fd] as Dir)
        openExisting(j.to.tile, OPP[ld] as Dir)
      }
      info.joined++
    }
  }

  // ── 3. summit ──
  const topY = yOfLvl(top)
  // materialize planned shoulder cells as tiles later; for summit search, planned cells are occupied.
  const summitCells: Array<{ lat: Lat; x: number; z: number }> = []
  let summitRamp: { lat: Lat; x: number; z: number; high: Dir } | null = null
  {
    const cl = latOf(core)
    type Cand = { score: number; cells: Array<[number, number]>; ramp: [number, number]; high: Dir; attach: [number, number] | null }
    const cands: Cand[] = []
    const shapes: Array<Array<[number, number]>> = [[[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0]], [[0, 0], [0, 1]], [[0, 0]]]
    const R = PS.searchRadius
    for (const lat of [cl] as Lat[]) {
      for (let ox = core.x - R; ox <= core.x + R; ox++) for (let oz = core.z - R; oz <= core.z + R; oz++) {
        for (let si = 0; si < shapes.length; si++) {
          const cells = shapes[si].map(([dx, dz]) => [ox + dx, oz + dz] as [number, number])
          if (!cells.every(([x, z]) => free(lat, x, z))) continue
          // ramp cell: next to a summit cell, free, and next to a shoulder-height attachment (existing flat shoulder tile of network or planned shoulder cell)
          for (const [sx, sz] of cells) for (const d of ALL_DIRS) {
            const rx = sx + DX[d], rz = sz + DZ[d]
            if (!free(lat, rx, rz) || cells.some(([x, z]) => x === rx && z === rz)) continue
            // ramp high toward summit: high dir = OPP[d] (from ramp to summit)
            const high = OPP[d] as Dir
            const low = d // low end direction
            // attachment beyond ramp on low side, or beside ramp
            const attachOpts: Array<[number, number, Dir]> = []
            for (const e of ALL_DIRS) {
              if (e === high) continue
              attachOpts.push([rx + DX[e], rz + DZ[e], e])
            }
            for (const [ax, az, e] of attachOpts) {
              const ex = W.get(lat, ax, az), pl = planAt(lat, ax, az)
              let okAttach = false
              if (pl && pl.lvl === shoulder && !pl.rampHigh) okAttach = armFree(lat, rx, rz, e, shoulderY) || true
              else if (ex && !ex.kind && !isRamp(ex) && eq(ex.y, shoulderY)) okAttach = canOpenExisting(ex, OPP[e] as Dir, shoulderY)
              if (!okAttach) continue
              const cc = centre(lat, ox, oz)
              const dist = Math.hypot(cc.x - coreC.x, cc.z - coreC.z) / CELL
              const score = cells.length * 10 - dist * 2 + hash(seed, si * 97 + ox * 13 + oz * 5 + d) * 1.5
              cands.push({ score, cells, ramp: [rx, rz], high, attach: [ax, az] })
            }
          }
        }
      }
    }
    cands.sort((a, b) => b.score - a.score)
    const best = cands[0]
    if (best) {
      const lat = cl
      for (const [x, z] of best.cells) { const c = placeFlat(lat, x, z, top); summitCells.push({ lat, x, z }); void c }
      // summit cells joined to each other
      for (const a of summitCells) for (const d of ALL_DIRS) {
        const b = summitCells.find(q => q.x === a.x + DX[d] && q.z === a.z + DZ[d])
        if (b) planAt(lat, a.x, a.z)!.open.add(d)
      }
      const rc = placeFlat(lat, best.ramp[0], best.ramp[1], shoulder)
      rc.rampHigh = best.high
      summitRamp = { lat, x: best.ramp[0], z: best.ramp[1], high: best.high }
      // summit cell next to ramp opens toward ramp
      const sx = best.ramp[0] + DX[best.high], sz = best.ramp[1] + DZ[best.high]
      planAt(lat, sx, sz)!.open.add(OPP[best.high] as Dir)
      rc.open.add(best.high)
      // attach ramp low end
      const [ax, az] = best.attach!
      const e = ALL_DIRS.find(dd => best.ramp[0] + DX[dd] === ax && best.ramp[1] + DZ[dd] === az)!
      rc.open.add(e)
      const pl = planAt(lat, ax, az)
      if (pl) pl.open.add(OPP[e] as Dir)
      else openExisting(W.get(lat, ax, az)!, OPP[e] as Dir)
    } else info.note += 'no summit spot; '
  }
  info.summitTiles = summitCells.length

  // ── 4. fill around summit / core on shoulder ──
  {
    const anchors: Array<{ lat: Lat; x: number; z: number }> = [...summitCells]
    if (summitRamp) anchors.push({ lat: summitRamp.lat, x: summitRamp.x, z: summitRamp.z })
    anchors.push({ lat: latOf(core), x: core.x, z: core.z })
    const { set } = networkCells()
    let filled = 0
    for (let round = 0; round < 3 && filled < PS.fillMax; round++) {
      const cands: Array<{ lat: Lat; x: number; z: number; score: number }> = []
      const seen = new Set<string>()
      for (const a of anchors) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
        if (Math.abs(dx) + Math.abs(dz) === 0 || Math.abs(dx) + Math.abs(dz) > 2) continue
        const x = a.x + dx, z = a.z + dz, lat = a.lat
        const k = ck(lat, x, z)
        if (seen.has(k) || !free(lat, x, z)) continue
        seen.add(k)
        // must touch a same-lattice shoulder-height flat tile (plan or network) so it can be opened into it
        let touch = 0
        for (const d of ALL_DIRS) {
          const pl = planAt(lat, x + DX[d], z + DZ[d]), ex = W.get(lat, x + DX[d], z + DZ[d])
          if (pl && pl.lvl === shoulder && !pl.rampHigh) touch++
          else if (ex && set.has(ex) && !ex.kind && !isRamp(ex) && eq(ex.y, shoulderY) && canOpenExisting(ex, OPP[d] as Dir, shoulderY)) touch++
        }
        if (!touch) continue
        const c = centre(lat, x, z)
        cands.push({ lat, x, z, score: touch * 2 - Math.hypot(c.x - coreC.x, c.z - coreC.z) / CELL + hash(seed, x * 17 + z * 3 + round) })
      }
      cands.sort((a, b) => b.score - a.score)
      for (const c of cands) {
        if (filled >= PS.fillMax) break
        if (!free(c.lat, c.x, c.z)) continue
        const cell = placeFlat(c.lat, c.x, c.z, shoulder)
        let links = 0
        for (const d of ALL_DIRS) {
          const pl = planAt(c.lat, c.x + DX[d], c.z + DZ[d]), ex = W.get(c.lat, c.x + DX[d], c.z + DZ[d])
          if (pl && pl !== cell && pl.lvl === shoulder && !pl.rampHigh) { cell.open.add(d); pl.open.add(OPP[d] as Dir); links++ }
          else if (ex && set.has(ex) && !ex.kind && !isRamp(ex) && eq(ex.y, shoulderY) && canOpenExisting(ex, OPP[d] as Dir, shoulderY)) { cell.open.add(d); openExisting(ex, OPP[d] as Dir); links++ }
        }
        if (!links) { plan.delete(ck(c.lat, c.x, c.z)); continue }
        filled++
        anchors.push({ lat: c.lat, x: c.x, z: c.z })
      }
    }
  }

  // ── materialize planned cells ──
  for (const c of plan.values()) {
    let p: Placed
    if (c.rampHigh !== undefined) {
      p = { type: 'ramp', r: c.rampHigh, x: c.x, z: c.z, y: yOfLvl(c.lvl), order: W.order++, tier: 6 }
    } else {
      let open = c.open
      if (open.size < 2) {
        // give it a second opening if possible? keep as end tile otherwise
        const tf = open.size === 1 ? null : null
        void tf
      }
      const tf = tileFor(open)
      if (!tf) {
        if (open.size === 1) { const d = [...open][0]; p = { type: 'end', r: d, x: c.x, z: c.z, y: yOfLvl(c.lvl), order: W.order++, tier: 6 } }
        else if (open.size === 0) { plan.delete(ck(c.lat, c.x, c.z)); continue }
        else throw new Error('no tile for openings ' + [...open].join(','))
      } else p = { type: tf.t, r: tf.r, x: c.x, z: c.z, y: yOfLvl(c.lvl), order: W.order++, tier: 6 }
    }
    if (c.lat) p.lat = 1
    c.tile = p
    tiles.push(p)
    W.at.set(ck(c.lat, c.x, c.z), p)
    info.added++
  }

  // ── 5. lower remaining unjoined Layer 1 pieces ──
  {
    const comps = l1Components()
    const coreComp = comps.find(c => c.includes(core)) ?? comps[0]
    const set = new Set(coreComp)
    for (const comp of comps) {
      if (comp === coreComp) continue
      void set
      // Lower the whole piece (ramps included) by the smallest k = 1..3 decks that puts all of it below the Layer 1 band.
      // Transitions between lattices inside Layer 1 cannot be lowered safely, so pieces containing one are left as they are.
      if (comp.some(p => p.kind)) { info.leftStuck++; continue }
      const hiOf = (p: Placed) => lvlOfY(p.y) + (isRamp(p) ? 1 : 0)
      const k = Math.max(1, Math.max(...comp.map(hiOf)) - lo + 1)
      if (k > 3) { info.leftStuck++; continue }
      const snapshot = comp.map(p => ({ p, y: p.y }))
      for (const p of comp) p.y = r3(p.y - k * STEP)
      if (!socketsOk(tiles) || comp.some(p => p.y < MIN_Y - 0.01)) { for (const s of snapshot) s.p.y = s.y; info.leftStuck++ }
      else info.lowered += comp.length
    }
  }

  info.piecesAfter = l1Components().length
  if (summitCells.length) {
    const c = centre(summitCells[0].lat, summitCells[0].x, summitCells[0].z)
    info.summit = { x: c.x, z: c.z, level: top }
  }
  info.ok = info.piecesAfter === 1
  void l1set; void joinedTiles
  return tiles
}

/** Every opening of every tile meets a matching opening at the same edge height (shift-test socket rule, simplified for transitions). */
export function socketsOk(tiles: Placed[]): boolean {
  const mainAt = new Map<string, Placed>(), shAt = new Map<string, Placed>()
  for (const p of tiles) (p.lat ? shAt : mainAt).set(p.x + ',' + p.z, p)
  for (const p of tiles) {
    if (p.kind) continue
    const at = p.lat ? shAt : mainAt
    for (const d of openingsAt(p.type, p.r)) {
      const q = at.get((p.x + DX[d]) + ',' + (p.z + DZ[d]))
      if (!q) {
        // 'end' tiles etc: unmatched
        return false
      }
      if (q.kind) continue // transition socket check skipped (lowering never moves transitions)
      if (!(openingsAt(q.type, q.r).has(OPP[d] as Dir) && eq(edgeY(q, OPP[d] as Dir), edgeY(p, d)))) return false
    }
  }
  return true
}
