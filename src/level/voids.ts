/**
 * voids.ts — pink-box void finder: deck-level holes framed by walkways, e.g. the open square on the inner side of an L of
 * walkways (a turn and its neighbours) closed on the far side by a ramp, where you look straight down to the water.
 *
 * Pure and deterministic (no engine imports, no Math.random): same tiles + seed → same voids on every client.
 * Settings: CONFIG.voids. Drawn by voidMarkers.ts; checked headless by scripts/voids-test.ts.
 *
 * Hole = the square between the four tiles around a corner of one lattice (main corners for the main lattice, shifted corners
 * for the shifted one). A tile only covers a 20 m wide cross / L / T of its 64 m cell, so that square (44 m between pier faces)
 * is open unless something else stands in it. Each side of the square is two half-arms, one from each tile along it.
 *  1. Framing: count sides (a half-arm present = 0.5). Need minSides; the framing deck tops (ramps: their slope along the
 *     half-arm) must lie within heightTol.
 *  2. Box: the square inset by margin from the deck edges, top topInset under the lowest framing deck top, depth deep.
 *     Tested in 3D against every tile solid (20 × 20 m piers to the ground, decks, arms and their arches, ramps, transitions
 *     with their tails) inflated by the margins, and against walkway headroom. If blocked (another lattice's walkway or a
 *     transition tail crossing it) the sides are trimmed; the largest free box ≥ minSize wins.
 *  3. Quality (0..1): enclosure (sides, level-ness), visibility (clear sightlines from nearby deck viewpoints + open below to
 *     the water), size (share of the full hole kept) and spawn distance.
 *  4. Pick greedily by quality with minSpacing: up to targetCount at minQuality, more (to maxCount) only at bonusQuality.
 */
import { CONFIG } from '../config'
import { Placed, CELL, TILE_SCALE, MAZE_ORIGIN, STEP, MIN_Y, STACK_DROP, BASE_Y } from './generator'
import { Dir, S, OPP, DX, DZ, openingsAt, highDirAt, rotDir } from './tiles'

export type VoidKind = 'enclosed' | 'three-sided'
export interface Vec3 { x: number; y: number; z: number }
export interface Void {
  /** World metres (scene frame, same as tile Transforms). */
  center: Vec3
  size: Vec3
  /** 0..1 */
  quality: number
  kind: VoidKind
  reason: string
  parts: { enclosure: number; visibility: number; size: number; spawn: number }
  /** Framed sides (0..4, half-arms count 0.5), share of the footprint open down to the water, summed clear views, metres to spawn. */
  sides: number
  openBelow: number
  views: number
  spawnDist: number
  /** Lattice corner the hole sits around (lat 1 = shifted). */
  corner: { lat: 0 | 1; a: number; b: number }
  /** Deck level of the lowest framing deck top (L index: y = MIN_Y + L × STEP). */
  deckLevel: number
  /** Walking-surface height (world Y, m) of the walkways where they meet the hole: the most common height among the
   *  framing half-arm ends at the hole edge (ramps: their height at that end). The pink-zone tile top goes here. */
  walkTopY: number
}
export type VoidsCfg = typeof CONFIG.voids

// ─── Tile geometry (metres, tiles32_tall at TILE_SCALE) ───────────────
const SC = CELL / 64
const HALF = CELL / 2
const PIER = 5 * TILE_SCALE
const DECK = 0.25 * TILE_SCALE
const EYE = 1.7
/** [depth from, depth to, reach from cell centre] below the tile origin (measured arch soffit of tiles32_tall, each band taking
 *  its widest row, see client/lilypads.ts FOOTPRINTS); below the last band only the pier remains. */
const BANDS: Array<[number, number, number]> = ([[0, 9, 32], [9, 12, 28.2], [12, 16, 20.3], [16, 22, 15.6], [22, 31, 11.9]] as Array<[number, number, number]>)
  .map(([a, b, r]) => [a * SC, b * SC, r * SC] as [number, number, number])
const TAIL_DEPTH = 28 * SC

/** code: 1 = pier, 2 = deck / arm / arch, 3 = walkway headroom. */
interface Box { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; code: 1 | 2 | 3; owner: number }
type Rect = { x0: number; x1: number; z0: number; z1: number }

const centreOf = (p: Placed) => ({
  cx: (p.x + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0),
  cz: (p.z + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0),
})
/** Rectangle spanned by a ∈ [a0, a1] along `along` and b ∈ [b0, b1] along `across`, from (cx, cz). */
function rect(cx: number, cz: number, along: Dir, a0: number, a1: number, across: Dir, b0: number, b1: number): Rect {
  const xs = [a0, a1].flatMap(a => [b0, b1].map(b => cx + DX[along] * a + DX[across] * b))
  const zs = [a0, a1].flatMap(a => [b0, b1].map(b => cz + DZ[along] * a + DZ[across] * b))
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
}
const strip = (cx: number, cz: number, d: Dir, from: number, to: number) => rect(cx, cz, d, from, to, rotDir(d, 1), -PIER, PIER)
const isRamp = (p: Placed) => p.type === 'ramp' && !p.kind
/** Walkway arms a tile physically has (transitions: socket axis; shifted tiles: plus the arms a transition tail supplies). */
function armsOf(p: Placed): Dir[] {
  if (p.kind) { const s = rotDir(S, p.r); return [s, OPP[s]] }
  return [...new Set<Dir>([...openingsAt(p.type, p.r), ...(p.extra ?? [])])]
}
/** Deck top where the half-arm from the tile centre toward d meets the hole (its outer end; ramps slope along it). */
function halfArmEdgeTop(p: Placed, d: Dir): number {
  const t = p.y + DECK
  if (!isRamp(p)) return t
  return highDirAt(p.type, p.r) === d ? t + STEP : t
}

/** Most common value (ties: the higher one). */
function modeTop(hs: number[]): number {
  const counts = new Map<number, number>()
  for (const h of hs) { const k = Math.round(h * 1000) / 1000; counts.set(k, (counts.get(k) ?? 0) + 1) }
  let best = hs[0], n = -1
  for (const [h, c] of counts) if (c > n || (c === n && h > best)) { best = h; n = c }
  return best
}

/** Deck top range along the half-arm from the tile centre toward d. */
function halfArmTops(p: Placed, d: Dir): [number, number] {
  const t = p.y + DECK
  if (!isRamp(p)) return [t, t]
  return highDirAt(p.type, p.r) === d ? [t + STEP / 2, t + STEP] : [t, t + STEP / 2]
}

function tileBoxes(p: Placed, owner: number, head: number): Box[] {
  const { cx, cz } = centreOf(p)
  const y = p.y, top = y + DECK
  const out: Box[] = []
  const add = (r: Rect, y0: number, y1: number, code: 1 | 2 | 3) => out.push({ ...r, y0, y1, code, owner })
  const arms = armsOf(p)
  add({ x0: cx - PIER, x1: cx + PIER, z0: cz - PIER, z1: cz + PIER }, 0, top, 1)
  if (isRamp(p)) {
    const hiTop = y + STEP + DECK
    add(strip(cx, cz, arms[0], -HALF, HALF), y - BANDS[0][1], hiTop, 2)
    add(strip(cx, cz, arms[0], -HALF, HALF), top, hiTop + head, 3)
  } else {
    for (const d of arms) {
      add(strip(cx, cz, d, 0, BANDS[0][2]), y - BANDS[0][1], top, 2)
      add(strip(cx, cz, d, 0, HALF), top, top + head, 3)
    }
    add({ x0: cx - PIER, x1: cx + PIER, z0: cz - PIER, z1: cz + PIER }, top, top + head, 3)
  }
  for (let b = 1; b < BANDS.length; b++) {
    const [d0, d1, reach] = BANDS[b]
    for (const d of arms) add(strip(cx, cz, d, PIER, reach), y - d1, y - d0, 2)
  }
  if (p.kind === 'transition-a') {
    // tail: 10 m past the far edge, then along the boundary into the shifted cell (mirror turns the other way)
    const f = OPP[rotDir(S, p.r)], side = rotDir(f, p.mirror ? 3 : 1)
    add(rect(cx, cz, f, HALF - PIER, HALF + PIER, side, -PIER, HALF - PIER), y - TAIL_DEPTH, top, 2)
    add(rect(cx, cz, f, HALF - PIER, HALF + PIER, side, -PIER, HALF - PIER), top, top + head, 3)
  }
  return out
}

// ─── Small helpers ─────────────────────────────────────────────────────
function hash01(seed: number, a: number, b: number, c: number): number {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ 0x85ebca6b) | 0
  for (const v of [a, b, c]) { h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 13 }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h ^= h >>> 13
  return (h >>> 0) / 4294967296
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const r2 = (v: number) => Math.round(v * 100) / 100
const lvlOf = (y: number) => Math.round((y - DECK + STACK_DROP - MIN_Y) / STEP)
const planHit = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1
/** Segment (a → b) crosses the box interior. */
function segHits(b: Box, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  let t0 = 0, t1 = 1
  const d = [bx - ax, by - ay, bz - az], o = [ax, ay, az], lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1]
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-9) { if (o[k] <= lo[k] || o[k] >= hi[k]) return false; continue }
    let u = (lo[k] - o[k]) / d[k], v = (hi[k] - o[k]) / d[k]
    if (u > v) { const w = u; u = v; v = w }
    t0 = Math.max(t0, u); t1 = Math.min(t1, v)
    if (t0 >= t1) return false
  }
  return true
}

/** Optional diagnostics filled by findVoids. */
export interface VoidSearchStats {
  corners: number; framed: number; free: number; pool: number[]
  /** Every scored hole (before the pick), for cutoff sweeps. */
  holes: Array<{ q: number; x: number; z: number; sides: number; spread: number }>
}

interface Hole {
  lat: 0 | 1; a: number; b: number; cx: number; cz: number
  sides: number; sideMarks: string[]; spread: number; lo: number; hi: number; ramps: number; walkTop: number
  box: Rect & { y0: number; y1: number }; full: number
  enclosure: number; size: number; spawn: number; visibility: number; openBelow: number; views: number; spawnDist: number; quality: number
}

export function findVoids(tiles: Placed[], seed: number, cfg: VoidsCfg = CONFIG.voids, stats?: VoidSearchStats): Void[] {
  const { picked } = searchHoles(tiles, seed, cfg, stats)
  return picked.map(toVoid)
}

/** Every scored hole (sorted by quality, best first), before the greedy pick. Used by levelVoids.ts. */
export function findVoidCandidates(tiles: Placed[], seed: number, cfg: VoidsCfg = CONFIG.voids): Void[] {
  return searchHoles(tiles, seed, cfg).holes.map(toVoid)
}

function searchHoles(tiles: Placed[], seed: number, cfg: VoidsCfg, stats?: VoidSearchStats): { holes: Hole[]; picked: Hole[] } {
  if (stats) { stats.corners = 0; stats.framed = 0; stats.free = 0; stats.pool = [] }
  if (!tiles.length) return { holes: [], picked: [] }
  const head = cfg.headroom
  const boxes: Box[] = []
  tiles.forEach((p, i) => { for (const b of tileBoxes(p, i, head)) boxes.push(b) })
  const solids = boxes.filter(b => b.code !== 3)
  const maps: [Map<string, number>, Map<string, number>] = [new Map(), new Map()]
  tiles.forEach((p, i) => maps[p.lat ? 1 : 0].set(p.x + ',' + p.z, i))

  const sp = tiles.find(p => !p.lat && !p.kind && !(p.tier ?? 0) && p.x === 0 && p.z === 0)
  const spawn = sp ? { x: centreOf(sp).cx, y: sp.y + DECK, z: centreOf(sp).cz } : { x: 0.5 * CELL + MAZE_ORIGIN, y: BASE_Y + DECK, z: 0.5 * CELL + MAZE_ORIGIN }
  const half = HALF - PIER - cfg.margin
  const W = cfg.weights, wSum = W.enclosure + W.visibility + W.size + W.spawn

  // ── 1. framing + 2. box ──
  const holes: Hole[] = []
  const SIDES: Array<[string, [number, number, Dir], [number, number, Dir]]> = [
    ['W', [-1, -1, 0], [-1, 0, 2]], ['E', [0, -1, 0], [0, 0, 2]],
    ['S', [-1, -1, 1], [0, -1, 3]], ['N', [-1, 0, 1], [0, 0, 3]],
  ]
  for (const lat of [0, 1] as const) {
    const own = tiles.filter(p => (p.lat ? 1 : 0) === lat)
    if (!own.length) continue
    const xs = own.map(p => p.x), zs = own.map(p => p.z)
    for (let b = Math.min(...zs); b <= Math.max(...zs) + 1; b++) for (let a = Math.min(...xs); a <= Math.max(...xs) + 1; a++) {
      if (stats) stats.corners++
      let sides = 0, ramps = 0
      const tops: number[] = [], marks: string[] = [], edgeTops: number[] = []
      for (const [name, ...halves] of SIDES) {
        let n = 0
        for (const [ox, oz, d] of halves) {
          const ti = maps[lat].get((a + ox) + ',' + (b + oz))
          if (ti === undefined) continue
          const p = tiles[ti]
          if (!armsOf(p).includes(d)) continue
          n++
          tops.push(...halfArmTops(p, d))
          edgeTops.push(halfArmEdgeTop(p, d))
          if (isRamp(p)) ramps++
        }
        sides += n / 2
        marks.push(name + (n === 2 ? '' : n === 1 ? '½' : '✗'))
      }
      if (sides < cfg.minSides) continue
      const lo = Math.min(...tops), hi = Math.max(...tops)
      if (hi - lo > cfg.heightTol) continue
      // Pink-zone rule (Luke, Dec 17): at least CONFIG.pinkzone.minSameLevelNeighbors of the four tiles around the hole must
      // be flat (not ramps) with their deck top exactly at the pink-zone top (walkTop). A ramp slopes along the side of the
      // hole, so even if its end at the hole matches, it drops away beside the pink tile and leaves a sheer step.
      const walkTop = modeTop(edgeTops)
      const minSame = CONFIG.pinkzone.minSameLevelNeighbors ?? 0
      if (minSame > 0) {
        let sameLevel = 0
        for (const [ox, oz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
          const ti = maps[lat].get((a + ox) + ',' + (b + oz))
          if (ti === undefined) continue
          const p = tiles[ti]
          if (isRamp(p) || Math.abs(p.y + DECK - walkTop) > 0.05) continue
          let reaches = false
          for (const [, ...halves] of SIDES) for (const [hx, hz, d] of halves) if (hx === ox && hz === oz && armsOf(p).includes(d)) reaches = true
          if (reaches) sameLevel++
        }
        if (sameLevel < minSame) continue
      }
      if (stats) stats.framed++
      const cx = a * CELL + MAZE_ORIGIN + (lat ? HALF : 0), cz = b * CELL + MAZE_ORIGIN + (lat ? HALF : 0)
      const y1 = lo - cfg.topInset, y0 = y1 - cfg.depth
      if (y0 < CONFIG.water.y + cfg.waterClear) continue
      // solids / headroom that could touch any trim of this hole
      const reach: Rect = { x0: cx - half - cfg.margin - 1, x1: cx + half + cfg.margin + 1, z0: cz - half - cfg.margin - 1, z1: cz + half + cfg.margin + 1 }
      const near = boxes.filter(bx => planHit(bx, reach) && bx.y0 < y1 + cfg.marginBelow + 1 && bx.y1 > y0 - cfg.marginAbove - 1)
      const free = (r: Rect) => !near.some(bx => {
        const m = bx.code === 3 ? cfg.airMargin : cfg.margin
        const below = bx.code === 3 ? cfg.airMargin : cfg.marginBelow, above = bx.code === 3 ? cfg.airMargin : cfg.marginAbove
        return r.x0 < bx.x1 + m && bx.x0 - m < r.x1 && r.z0 < bx.z1 + m && bx.z0 - m < r.z1 && y0 < bx.y1 + above && bx.y0 - below < y1
      })
      let best: Rect | null = null, bestArea = -1, bestTrim = 1e9
      const steps: number[] = []
      for (let t = 0; t <= cfg.maxTrim + 1e-6; t += Math.max(1, cfg.trimStep)) steps.push(t)
      for (const tw of steps) for (const te of steps) for (const ts of steps) for (const tn of steps) {
        const r = { x0: cx - half + tw, x1: cx + half - te, z0: cz - half + ts, z1: cz + half - tn }
        if (r.x1 - r.x0 < cfg.minSize || r.z1 - r.z0 < cfg.minSize) continue
        const area = (r.x1 - r.x0) * (r.z1 - r.z0), trim = tw + te + ts + tn
        if (area < bestArea || (area === bestArea && trim >= bestTrim)) continue
        if (!free(r)) continue
        best = r; bestArea = area; bestTrim = trim
        if (trim === 0) break
      }
      if (!best) continue
      if (stats) stats.free++
      const bc = { x: (best.x0 + best.x1) / 2, y: (y0 + y1) / 2, z: (best.z0 + best.z1) / 2 }
      const nx = Math.max(best.x0, Math.min(spawn.x, best.x1)), ny = Math.max(y0, Math.min(spawn.y, y1)), nz = Math.max(best.z0, Math.min(spawn.z, best.z1))
      if (Math.hypot(nx - spawn.x, ny - spawn.y, nz - spawn.z) < cfg.spawnMin) continue
      const spawnDist = Math.hypot(bc.x - spawn.x, bc.y - spawn.y, bc.z - spawn.z)
      holes.push({
        lat, a, b, cx, cz, sides, sideMarks: marks, spread: hi - lo, lo, hi, ramps, walkTop,
        box: { ...best, y0, y1 }, full: (2 * half) ** 2,
        enclosure: clamp01(sides / 4 * (1 - 0.5 * (hi - lo) / Math.max(1, cfg.heightTol))),
        size: clamp01(bestArea / (2 * half) ** 2),
        spawn: spawnDist <= cfg.spawnPrefer ? 1 : clamp01(1 - (spawnDist - cfg.spawnPrefer) / cfg.spawnFalloff),
        visibility: 0, openBelow: 0, views: 0, spawnDist, quality: 0,
      })
    }
  }

  // ── 3. visibility: open below + clear sightlines from deck viewpoints ──
  const BIN = HALF
  const bins = new Map<string, number[]>()
  solids.forEach((s, id) => {
    for (let i = Math.floor(s.x0 / BIN); i <= Math.floor(s.x1 / BIN); i++) for (let k = Math.floor(s.z0 / BIN); k <= Math.floor(s.z1 / BIN); k++) {
      const key = i + ',' + k
      const l = bins.get(key); if (l) l.push(id); else bins.set(key, [id])
    }
  })
  const eyes: Array<{ x: number; y: number; z: number; i: number }> = []
  tiles.forEach((p, i) => {
    const { cx, cz } = centreOf(p)
    eyes.push({ x: cx, y: p.y + DECK + (isRamp(p) ? STEP / 2 : 0) + EYE, z: cz, i })
    for (const d of armsOf(p)) {
      const [t0, t1] = halfArmTops(p, d)
      eyes.push({ x: cx + DX[d] * HALF / 2, y: (t0 + t1) / 2 + EYE, z: cz + DZ[d] * HALF / 2, i })
    }
  })
  for (const hl of holes) {
    const bx = hl.box
    let open = 0
    for (let u = 0; u < 4; u++) for (let v = 0; v < 4; v++) {
      const x = bx.x0 + (u + 0.5) * (bx.x1 - bx.x0) / 4, z = bx.z0 + (v + 0.5) * (bx.z1 - bx.z0) / 4
      if (!solids.some(s => s.y1 <= bx.y0 + 1e-6 && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1)) open++
    }
    hl.openBelow = open / 16
    const mx = (bx.x0 + bx.x1) / 2, mz = (bx.z0 + bx.z1) / 2, qx = (bx.x1 - bx.x0) / 4, qz = (bx.z1 - bx.z0) / 4
    const targets = [[mx, mz], [mx - qx, mz - qz], [mx + qx, mz - qz], [mx - qx, mz + qz], [mx + qx, mz + qz]]
    const ty = bx.y1 - 0.05
    const R = cfg.visRange
    let views = 0
    for (const e of eyes) {
      if (Math.hypot(e.x - mx, e.z - mz) > R) continue
      let seen = 0
      for (const [tx, tz] of targets) {
        const cand = new Set<number>()
        const L = Math.hypot(tx - e.x, tz - e.z), n = Math.max(1, Math.ceil(L / (BIN / 2)))
        for (let s = 0; s <= n; s++) {
          const x = e.x + (tx - e.x) * s / n, z = e.z + (tz - e.z) * s / n
          for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++)
            for (const id of bins.get((Math.floor(x / BIN) + di) + ',' + (Math.floor(z / BIN) + dk)) ?? []) cand.add(id)
        }
        let blocked = false
        for (const id of cand) {
          const s = solids[id]
          if (s.owner !== e.i && segHits(s, e.x, e.y, e.z, tx, ty, tz)) { blocked = true; break }
        }
        if (!blocked) seen++
      }
      views += seen / targets.length
    }
    hl.views = views
    hl.visibility = clamp01(0.75 * clamp01(views / Math.max(1, cfg.visTarget)) + 0.25 * hl.openBelow)
    hl.quality = clamp01((W.enclosure * hl.enclosure + W.visibility * hl.visibility + W.size * hl.size + W.spawn * hl.spawn) / wSum
      + cfg.jitter * (hash01(seed, hl.lat, hl.a, hl.b) - 0.5))
  }

  // ── 4. pick ──
  holes.sort((p, q) => q.quality - p.quality || p.lat - q.lat || p.b - q.b || p.a - q.a)
  if (stats) stats.pool = holes.map(h => r2(h.quality))
  const picked: Hole[] = []
  for (const hl of holes) {
    if (picked.length >= cfg.maxCount) break
    if (hl.quality < (picked.length < cfg.targetCount ? cfg.minQuality : cfg.bonusQuality)) continue
    if (picked.some(o => Math.hypot(o.cx - hl.cx, o.cz - hl.cz) < cfg.minSpacing)) continue
    picked.push(hl)
  }

  return { holes, picked }
}

function toVoid(hl: Hole): Void {
  const b = hl.box
  const kind: VoidKind = hl.sides >= 4 ? 'enclosed' : 'three-sided'
  const l0 = lvlOf(hl.lo), l1 = lvlOf(hl.hi)
  const reason = `${kind} hole: sides ${hl.sideMarks.join(' ')} (${hl.sides}/4), decks ${l0 === l1 ? 'L' + l0 : `L${l0}–L${l1}`} (spread ${hl.spread.toFixed(1)} m)`
    + `${hl.ramps ? `, ${hl.ramps} ramp half-arm${hl.ramps > 1 ? 's' : ''}` : ''}, open below ${Math.round(hl.openBelow * 100)}%, `
    + `${hl.views.toFixed(1)} clear views, ${Math.round(hl.spawnDist)} m from spawn${hl.size < 1 ? `, trimmed to ${Math.round(hl.size * 100)}%` : ''}`
  return {
    center: { x: r2((b.x0 + b.x1) / 2), y: r2((b.y0 + b.y1) / 2), z: r2((b.z0 + b.z1) / 2) },
    size: { x: r2(b.x1 - b.x0), y: r2(b.y1 - b.y0), z: r2(b.z1 - b.z0) },
    quality: r2(hl.quality), kind, reason,
    parts: { enclosure: r2(hl.enclosure), visibility: r2(hl.visibility), size: r2(hl.size), spawn: r2(hl.spawn) },
    sides: hl.sides, openBelow: r2(hl.openBelow), views: r2(hl.views), spawnDist: Math.round(hl.spawnDist),
    corner: { lat: hl.lat, a: hl.a, b: hl.b },
    deckLevel: l0,
    walkTopY: r2(hl.walkTop),
  }
}
