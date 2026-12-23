/**
 * waterLapPlan.ts — shoreline segments where the live water meets the orange traversal tiles.
 *
 * Pure planning (no engine): given the placed tiles and a water-height lookup, emit the outer
 * edges of each tile footprint at that height. Shared walkway seams are dropped so foam sits
 * only where water actually meets stone. Client rendering lives in waterLap.ts.
 */
import { CONFIG } from '../config'
import { CELL, MAZE_ORIGIN, Placed, TILE_SCALE } from '../level/generator'
import { TILESET } from '../level/tiles'
import { tileWalkBoxes, WalkBox } from '../level/walkBoxes'
import { TILE_COLLIDER_TRIS } from '../level/orbTileColliders'

const DECK_TOP = 0.25 * TILE_SCALE
const PIER_DEPTH = TILESET.pierDepth * TILE_SCALE
/** Matches lilypads FOOTPRINTS: full deck outline just under the deck, pier by ~26 m down. */
const FULL_DECK_DEPTH = 8
const PIER_DEPTH_TAPER = 26
const MIN_EDGE = 1.6
/** Ramp high deck top, native units (low deck 0.25 + tiles32 rampRise 10.767). */
const RAMP_TOP = 11.017
const OUT = 0.35

export type LapSeg = {
  x: number
  z: number
  /** Edge length, metres. */
  len: number
  /** Yaw so a flat plane's +Z (texture top / foam lip) faces the tile. */
  yaw: number
  nx: number
  nz: number
  waterY: number
  /** Ends (negative / positive along the edge axis) that meet a concave (inner) corner. */
  trimNeg?: boolean
  trimPos?: boolean
  /** Distance (m) from this piece's negative end back to the concave corner at the run's negative end (Infinity = none). */
  concaveNeg?: number
  /** Distance (m) from this piece's positive end on to the concave corner at the run's positive end (Infinity = none). */
  concavePos?: number
}

export type LapCorner = {
  x: number
  z: number
  /** Outward diagonal, each axis ±1. */
  ox: number
  oz: number
  yaw: number
  waterY: number
}

type Edge = { x0: number; z0: number; x1: number; z1: number; nx: number; nz: number }

function boxesAtDepth(p: Placed, waterY: number): WalkBox[] {
  const boxes = tileWalkBoxes(p)
  const depth = p.y - waterY
  if (depth >= PIER_DEPTH_TAPER) return [boxes[0]]
  if (depth <= FULL_DECK_DEPTH) return boxes
  const keep = 1 - (depth - FULL_DECK_DEPTH) / (PIER_DEPTH_TAPER - FULL_DECK_DEPTH)
  const pier = boxes[0]
  const out: WalkBox[] = [pier]
  for (let i = 1; i < boxes.length; i++) {
    const b = boxes[i]
    const n = {
      x0: b.x0 < pier.x0 ? pier.x0 - (pier.x0 - b.x0) * keep : b.x0,
      x1: b.x1 > pier.x1 ? pier.x1 + (b.x1 - pier.x1) * keep : b.x1,
      z0: b.z0 < pier.z0 ? pier.z0 - (pier.z0 - b.z0) * keep : b.z0,
      z1: b.z1 > pier.z1 ? pier.z1 + (b.z1 - pier.z1) * keep : b.z1,
    }
    if (n.x1 - n.x0 > 0.4 && n.z1 - n.z0 > 0.4) out.push(n)
  }
  return out
}

function overlaps1d(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && a1 > b0
}

/** Subtract covered intervals from [lo, hi]. */
function subtract(lo: number, hi: number, cuts: Array<[number, number]>): Array<[number, number]> {
  let spans: Array<[number, number]> = [[lo, hi]]
  for (const [c0, c1] of cuts) {
    const next: Array<[number, number]> = []
    for (const [s0, s1] of spans) {
      if (c1 <= s0 || c0 >= s1) { next.push([s0, s1]); continue }
      if (c0 > s0) next.push([s0, Math.min(s1, c0)])
      if (c1 < s1) next.push([Math.max(s0, c1), s1])
    }
    spans = next
  }
  return spans.filter(([a, b]) => b - a >= MIN_EDGE)
}

function unionEdges(boxes: WalkBox[]): Edge[] {
  const edges: Edge[] = []
  const inside = (x: number, z: number) => boxes.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)

  for (const b of boxes) {
    const faces: Array<{ horiz: boolean; fixed: number; lo: number; hi: number; nx: number; nz: number }> = [
      { horiz: true, fixed: b.z0, lo: b.x0, hi: b.x1, nx: 0, nz: -1 },
      { horiz: true, fixed: b.z1, lo: b.x0, hi: b.x1, nx: 0, nz: 1 },
      { horiz: false, fixed: b.x0, lo: b.z0, hi: b.z1, nx: -1, nz: 0 },
      { horiz: false, fixed: b.x1, lo: b.z0, hi: b.z1, nx: 1, nz: 0 },
    ]
    for (const f of faces) {
      const cuts: Array<[number, number]> = []
      for (const o of boxes) {
        if (o === b) continue
        if (f.horiz) {
          if (!overlaps1d(f.lo, f.hi, o.x0, o.x1)) continue
          const probe = f.fixed + f.nz * 0.05
          if (probe > o.z0 && probe < o.z1) cuts.push([o.x0, o.x1])
        } else {
          if (!overlaps1d(f.lo, f.hi, o.z0, o.z1)) continue
          const probe = f.fixed + f.nx * 0.05
          if (probe > o.x0 && probe < o.x1) cuts.push([o.z0, o.z1])
        }
      }
      for (const [a, c] of subtract(f.lo, f.hi, cuts)) {
        const mx = f.horiz ? (a + c) / 2 : f.fixed
        const mz = f.horiz ? f.fixed : (a + c) / 2
        if (inside(mx + f.nx * 0.08, mz + f.nz * 0.08)) continue
        if (f.horiz) edges.push({ x0: a, z0: f.fixed, x1: c, z1: f.fixed, nx: f.nx, nz: f.nz })
        else edges.push({ x0: f.fixed, z0: a, x1: f.fixed, z1: c, nx: f.nx, nz: f.nz })
      }
    }
  }
  return edges
}

function yawOf(nx: number, nz: number): number {
  // Texture top (foam lip) faces local +Z after the plane is laid flat. Point that lip at the tile (-normal).
  if (nz < 0) return 0
  if (nz > 0) return 180
  if (nx > 0) return -90
  return 90
}

function tileHitsWater(p: Placed, waterY: number): boolean {
  const deck = p.y + DECK_TOP
  const bottom = p.y - PIER_DEPTH
  return deck > waterY + 0.04 && bottom < waterY
}

function pointInBoxes(x: number, z: number, boxes: WalkBox[], pad = 0): boolean {
  return boxes.some(b => x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad)
}

type Footprint = {
  boxes: WalkBox[]
  /** Ramp cross-section outline at the water plane (world XZ), if this tile is a ramp. */
  outline?: Edge[]
}

const outlineCache = new Map<string, Edge[]>()

function isRamp(p: Placed): boolean {
  return p.type === 'ramp' && !p.kind && !!TILE_COLLIDER_TRIS['ramp']
}

/** World placement identical to orbSolids.buildTileMesh / render.ts spawnTile. */
function rampOutline(p: Placed, waterY: number): Edge[] {
  const key = [p.x, p.z, p.y, p.r, p.lat ?? 0, waterY.toFixed(2)].join(',')
  const hit = outlineCache.get(key)
  if (hit) return hit
  const flat = TILE_COLLIDER_TRIS['ramp']
  const ex = p.x * CELL + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
  const ez = p.z * CELL + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
  const s = TILE_SCALE
  const r = ((p.r % 4) + 4) % 4
  const toWorld = (u: number, y: number, v: number): [number, number, number] => {
    const U = u * s, V = v * s
    let wx: number, wz: number
    if (r === 0) { wx = ex + U; wz = ez + V }
    else if (r === 1) { wx = ex + V; wz = ez + CELL - U }
    else if (r === 2) { wx = ex + CELL - U; wz = ez + CELL - V }
    else { wx = ex + CELL - V; wz = ez + U }
    return [wx, p.y + y * s, wz]
  }
  const h = waterY
  const raw: Edge[] = []
  for (let i = 0; i + 8 < flat.length; i += 9) {
    const a = toWorld(flat[i], flat[i + 1], flat[i + 2])
    const b = toWorld(flat[i + 3], flat[i + 4], flat[i + 5])
    const c = toWorld(flat[i + 6], flat[i + 7], flat[i + 8])
    const v = [a, b, c]
    const pts: Array<[number, number]> = []
    for (let k = 0; k < 3; k++) {
      const p0 = v[k], p1 = v[(k + 1) % 3]
      const d0 = p0[1] - h, d1 = p1[1] - h
      if ((d0 < 0 && d1 > 0) || (d0 > 0 && d1 < 0)) {
        const f = d0 / (d0 - d1)
        pts.push([p0[0] + f * (p1[0] - p0[0]), p0[2] + f * (p1[2] - p0[2])])
      }
    }
    if (pts.length !== 2) continue
    const p0 = pts[0], p1 = pts[1]
    if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 0.02) continue
    // Collider winding is inward (negative signed volume): outward = -face normal.
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    let nx = -(uy * vz - uz * vy)
    let nz = -(ux * vy - uy * vx)
    const L = Math.hypot(nx, nz)
    if (L < 1e-6) continue
    nx /= L; nz /= L
    // Tiles are axis-aligned: snap to the dominant axis.
    if (Math.abs(nx) >= Math.abs(nz)) { nx = Math.sign(nx); nz = 0 } else { nz = Math.sign(nz); nx = 0 }
    let x0 = p0[0], z0 = p0[1], x1 = p1[0], z1 = p1[1]
    if (nz !== 0) { const zz = (z0 + z1) / 2; z0 = zz; z1 = zz }
    else { const xx = (x0 + x1) / 2; x0 = xx; x1 = xx }
    raw.push({ x0, z0, x1, z1, nx, nz })
  }
  const merged = mergeEdges(raw)
  if (outlineCache.size > 4000) outlineCache.clear()
  outlineCache.set(key, merged)
  return merged
}

/** Merge overlapping / touching colinear outline pieces that share the same outward normal. */
function mergeEdges(edges: Edge[]): Edge[] {
  const out: Edge[] = []
  const used = new Array(edges.length).fill(false)
  for (let i = 0; i < edges.length; i++) {
    if (used[i]) continue
    used[i] = true
    const a = edges[i]
    const horiz = a.nz !== 0
    let lo = horiz ? Math.min(a.x0, a.x1) : Math.min(a.z0, a.z1)
    let hi = horiz ? Math.max(a.x0, a.x1) : Math.max(a.z0, a.z1)
    const fixed = horiz ? a.z0 : a.x0
    let grew = true
    while (grew) {
      grew = false
      for (let j = 0; j < edges.length; j++) {
        if (used[j]) continue
        const b = edges[j]
        if (b.nx !== a.nx || b.nz !== a.nz) continue
        if ((b.nz !== 0) !== horiz) continue
        const bf = horiz ? b.z0 : b.x0
        if (Math.abs(bf - fixed) > 0.05) continue
        const blo = horiz ? Math.min(b.x0, b.x1) : Math.min(b.z0, b.z1)
        const bhi = horiz ? Math.max(b.x0, b.x1) : Math.max(b.z0, b.z1)
        if (blo > hi + 0.05 || bhi < lo - 0.05) continue
        lo = Math.min(lo, blo); hi = Math.max(hi, bhi)
        used[j] = true
        grew = true
      }
    }
    if (hi - lo < 0.05) continue
    if (horiz) out.push({ x0: lo, z0: fixed, x1: hi, z1: fixed, nx: a.nx, nz: a.nz })
    else out.push({ x0: fixed, z0: lo, x1: fixed, z1: hi, nx: a.nx, nz: a.nz })
  }
  return out
}

function pointInOutline(x: number, z: number, outline: Edge[]): boolean {
  // Ray cast toward +X across the outline segments.
  let hits = 0
  for (const e of outline) {
    if (e.nx === 0) continue // horizontal segment: parallel to the ray
    const ex = e.x0
    const z0 = Math.min(e.z0, e.z1), z1 = Math.max(e.z0, e.z1)
    if (ex > x && z >= z0 && z < z1) hits++
  }
  return hits % 2 === 1
}

function insideFootprint(f: Footprint, x: number, z: number, pad = 0): boolean {
  if (f.outline) {
    if (pointInOutline(x, z, f.outline)) return true
    if (pad > 0) {
      return pointInOutline(x + pad, z, f.outline) || pointInOutline(x - pad, z, f.outline)
        || pointInOutline(x, z + pad, f.outline) || pointInOutline(x, z - pad, f.outline)
    }
    return false
  }
  return pointInBoxes(x, z, f.boxes, pad)
}

function rampHitsWater(p: Placed, waterY: number): boolean {
  const top = p.y + RAMP_TOP * TILE_SCALE
  const bottom = p.y - PIER_DEPTH
  return top > waterY + 0.04 && bottom < waterY
}

/**
 * Outer waterline edges for the current tiles. `waterAt` is the live surface (sea or a cistern pool).
 * `near` optionally keeps only segments within `range` of a point (player culling).
 */
export function planLapSegments(
  tiles: Placed[],
  waterAt: (x: number, z: number) => number,
  near?: { x: number; z: number; range: number },
): LapSeg[] {
  if (!CONFIG.water.enabled || !CONFIG.water.lap.enabled || !tiles.length) return []
  const footprints: Footprint[] = tiles.map(p => {
    const y = waterAt(
      // cell centre is not needed; origin-relative centre of the pier is enough for the first pass
      boxesCenter(p).x,
      boxesCenter(p).z,
    )
    if (isRamp(p)) {
      // Ramps: use the real collider cross-section at the water plane, so the shoreline follows where
      // the slope / arch actually meets the water instead of the full tile footprint.
      return rampHitsWater(p, y) ? { boxes: [], outline: rampOutline(p, y) } : { boxes: [] }
    }
    return { boxes: tileHitsWater(p, y) ? boxesAtDepth(p, y) : [] }
  })

  const segs: LapSeg[] = []
  for (let i = 0; i < tiles.length; i++) {
    const fp = footprints[i]
    if (!fp.boxes.length && !(fp.outline && fp.outline.length)) continue
    const ramp = !!fp.outline
    for (const e of ramp ? fp.outline! : unionEdges(fp.boxes)) {
      const mx = (e.x0 + e.x1) / 2
      const mz = (e.z0 + e.z1) / 2
      const waterY = waterAt(mx + e.nx * OUT, mz + e.nz * OUT)
      if (ramp ? !rampHitsWater(tiles[i], waterY) : !tileHitsWater(tiles[i], waterY)) continue
      // Drop seams that sit against another tile's wet footprint.
      let shared = false
      for (let j = 0; j < tiles.length; j++) {
        if (j === i) continue
        const o = footprints[j]
        if (!o.boxes.length && !(o.outline && o.outline.length)) continue
        if (insideFootprint(o, mx + e.nx * OUT, mz + e.nz * OUT, 0.15)) { shared = true; break }
      }
      if (shared) continue
      const len = Math.hypot(e.x1 - e.x0, e.z1 - e.z0)
      if (len < MIN_EDGE) continue
      if (near) {
        const dx = mx - near.x, dz = mz - near.z
        const reach = near.range + len / 2
        if (dx * dx + dz * dz > reach * reach) continue
      }
      segs.push({ x: mx, z: mz, len, yaw: yawOf(e.nx, e.nz), nx: e.nx, nz: e.nz, waterY })
    }
  }
  const merged = mergeColinear(segs)
  // Cisterns / closed courtyards: drop edges whose water side is an enclosed pocket, not the open sea.
  const open = merged.filter(dropEnclosed(footprints))
  merged.length = 0
  merged.push(...open)
  markConcaveEnds(merged, footprints)
  if (near) {
    merged.sort((a, b) => {
      const da = (a.x - near.x) ** 2 + (a.z - near.z) ** 2
      const db = (b.x - near.x) ** 2 + (b.z - near.z) ** 2
      return da - db
    })
  }
  return merged
}

type EndRef = { seg: number; k: number; x: number; z: number; nx: number; nz: number; ox: number; oz: number }

/**
 * Segment ends paired with the direction the segment runs away from that end.
 * Geometry decides corner type without any global footprint state:
 *  - convex (outer) corner: each edge leaves the corner opposite to the other edge's outward normal
 *  - concave (inner) corner: each edge leaves the corner along the other edge's outward normal
 */
function endRefs(segs: LapSeg[]): EndRef[] {
  const out: EndRef[] = []
  segs.forEach((s, seg) => {
    if (s.nz !== 0) {
      out.push({ seg, k: 0, x: s.x - s.len / 2, z: s.z, nx: s.nx, nz: s.nz, ox: 1, oz: 0 })
      out.push({ seg, k: 1, x: s.x + s.len / 2, z: s.z, nx: s.nx, nz: s.nz, ox: -1, oz: 0 })
    } else {
      out.push({ seg, k: 0, x: s.x, z: s.z - s.len / 2, nx: s.nx, nz: s.nz, ox: 0, oz: 1 })
      out.push({ seg, k: 1, x: s.x, z: s.z + s.len / 2, nx: s.nx, nz: s.nz, ox: 0, oz: -1 })
    }
  })
  return out
}

function classifyPair(a: EndRef, b: EndRef): 'convex' | 'concave' | 'none' {
  if (Math.hypot(a.x - b.x, a.z - b.z) > 0.2) return 'none'
  if ((a.nx !== 0) === (b.nx !== 0)) return 'none'
  const away = a.ox * b.nx + a.oz * b.nz
  if (away < -0.5) return 'convex'
  if (away > 0.5) return 'concave'
  return 'none'
}

function forEachCornerPair(segs: LapSeg[], fn: (a: EndRef, b: EndRef) => void): void {
  const ends = endRefs(segs)
  for (let i = 0; i < ends.length; i++) {
    for (let j = i + 1; j < ends.length; j++) {
      if (ends[i].seg === ends[j].seg) continue
      fn(ends[i], ends[j])
    }
  }
}

/** Flag segment ends that meet a concave (inner) corner so waves can be trimmed there. */
function markConcaveEnds(segs: LapSeg[], _footprints?: Footprint[]): void {
  for (const s of segs) { s.trimNeg = false; s.trimPos = false }
  forEachCornerPair(segs, (a, b) => {
    if (classifyPair(a, b) !== 'concave') return
    for (const e of [a, b]) {
      if (e.k === 0) segs[e.seg].trimNeg = true
      else segs[e.seg].trimPos = true
    }
  })
}

/** Outer corners where two shoreline edges meet, used for quarter-arc wraps. */
export function planLapCorners(segs: LapSeg[]): LapCorner[] {
  const corners: LapCorner[] = []
  const used = new Set<string>()
  forEachCornerPair(segs, (a, b) => {
    // Only true convex (outer) corners get an arc; concave (inner) L-corners never do.
    if (classifyPair(a, b) !== 'convex') return
    const ox = a.nx + b.nx, oz = a.nz + b.nz
    if (ox === 0 || oz === 0) return
    const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2
    const key = x.toFixed(2) + ',' + z.toFixed(2)
    if (used.has(key)) return
    used.add(key)
    corners.push({ x, z, ox, oz, yaw: cornerYaw(ox, oz), waterY: (segs[a.seg].waterY + segs[b.seg].waterY) / 2 })
  })
  return dropCrowdedCorners(corners)
}

/**
 * Narrow gaps / notches (e.g. between two tapered pier or arch ends) put two convex corners close
 * together facing each other. Their quarter arcs expand toward one another and overlap into a doubled
 * "3"-shaped bump. Drop both arcs of any such facing pair closer than the two waves can reach; the
 * straight shoreline waves still lap along both walls.
 */
function dropCrowdedCorners(corners: LapCorner[]): LapCorner[] {
  const lap = CONFIG.water.lap
  const reach = lap.startDist + Math.max(lap.travel, lap.drainTravel) + lap.band / 2
  const limit = 2 * reach + 0.3
  const drop = new Set<number>()
  for (let i = 0; i < corners.length; i++) {
    for (let j = i + 1; j < corners.length; j++) {
      const a = corners[i], b = corners[j]
      const vx = b.x - a.x, vz = b.z - a.z
      const d = Math.hypot(vx, vz)
      if (d < 0.05 || d >= limit) continue
      // Each corner's outward diagonal must point toward the other corner.
      const aToward = (a.ox * vx + a.oz * vz) / d
      const bToward = -(b.ox * vx + b.oz * vz) / d
      if (aToward > 0.3 && bToward > 0.3) { drop.add(i); drop.add(j) }
    }
  }
  return corners.filter((_, i) => !drop.has(i))
}

function cornerYaw(ox: number, oz: number): number {
  // Corner texture draws arcs in local +X/+Y. After the plane is laid flat, +Y is world +Z.
  if (ox > 0 && oz > 0) return 0
  if (ox > 0 && oz < 0) return 90
  if (ox < 0 && oz > 0) return -90
  return 180
}

/** Break long edges into staggered tiles so the shoreline does not pulse as one bar. */
export function splitLapTiles(segs: LapSeg[], tileM: number): LapSeg[] {
  const out: LapSeg[] = []
  const span = Math.max(3.5, tileM)
  for (const s of segs) {
    const n = Math.max(1, Math.round(s.len / span))
    const piece = s.len / n
    for (let i = 0; i < n; i++) {
      const trimNeg = !!s.trimNeg && i === 0
      const trimPos = !!s.trimPos && i === n - 1
      // Pieces overlap neighbours by 0.18 m; an end piece at a concave corner must not poke past it.
      const extNeg = trimNeg ? 0 : 0.09
      const extPos = trimPos ? 0 : 0.09
      const lo = -s.len / 2 + i * piece - extNeg
      const hi = -s.len / 2 + (i + 1) * piece + extPos
      const c = (lo + hi) / 2
      const dx = s.nz !== 0 ? c : 0
      const dz = s.nx !== 0 ? c : 0
      // A wave d metres out trims by ~d along the run, which can reach past a short end piece into its neighbour.
      const concaveNeg = s.trimNeg ? lo + s.len / 2 : Infinity
      const concavePos = s.trimPos ? s.len / 2 - hi : Infinity
      out.push({ ...s, x: s.x + dx, z: s.z + dz, len: hi - lo, trimNeg, trimPos, concaveNeg, concavePos })
    }
  }
  return out
}

function mergeColinear(segs: LapSeg[]): LapSeg[] {
  const used = new Array(segs.length).fill(false)
  const out: LapSeg[] = []
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue
    let a = segs[i]
    used[i] = true
    let grew = true
    while (grew) {
      grew = false
      for (let j = 0; j < segs.length; j++) {
        if (used[j]) continue
        const b = segs[j]
        if (a.nx !== b.nx || a.nz !== b.nz) continue
        if (Math.abs(a.waterY - b.waterY) > 0.05) continue
        const merged = tryMerge(a, b)
        if (!merged) continue
        a = merged
        used[j] = true
        grew = true
      }
    }
    out.push(a)
  }
  return out
}

function tryMerge(a: LapSeg, b: LapSeg): LapSeg | null {
  const horiz = a.nz !== 0
  if (horiz) {
    if (Math.abs(a.z - b.z) > 0.05) return null
    const a0 = a.x - a.len / 2, a1 = a.x + a.len / 2
    const b0 = b.x - b.len / 2, b1 = b.x + b.len / 2
    if (a1 < b0 - 0.08 || b1 < a0 - 0.08) return null
    const x0 = Math.min(a0, b0), x1 = Math.max(a1, b1)
    return { ...a, x: (x0 + x1) / 2, len: x1 - x0, waterY: (a.waterY + b.waterY) / 2 }
  }
  if (Math.abs(a.x - b.x) > 0.05) return null
  const a0 = a.z - a.len / 2, a1 = a.z + a.len / 2
  const b0 = b.z - b.len / 2, b1 = b.z + b.len / 2
  if (a1 < b0 - 0.08 || b1 < a0 - 0.08) return null
  const z0 = Math.min(a0, b0), z1 = Math.max(a1, b1)
  return { ...a, z: (z0 + z1) / 2, len: z1 - z0, waterY: (a.waterY + b.waterY) / 2 }
}

function boxesCenter(p: Placed): { x: number; z: number } {
  const boxes = tileWalkBoxes(p)
  const b = boxes[0]
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }
}

export const INNER_TRIM_MARGIN = 0.1
export const MIN_TRIMMED_LEN = 0.6

/**
 * Trim a piece near a concave (inner) corner for a wave d metres out from its wall.
 * The trimmed end must stop trimLen short of the concave corner, measured along the run,
 * so the wave ends on the 45-degree bisector instead of reaching the perpendicular wall.
 * Returns the along-axis shift of the piece centre (positive = toward the piece's positive end) and the new length.
 */
export function trimPieceAtConcave(
  seg: LapSeg, d: number
): { shift: number; len: number; cutNeg: number; cutPos: number } | null {
  const trimLen = d + INNER_TRIM_MARGIN
  const dNeg = seg.concaveNeg !== undefined ? seg.concaveNeg : (seg.trimNeg ? 0 : Infinity)
  const dPos = seg.concavePos !== undefined ? seg.concavePos : (seg.trimPos ? 0 : Infinity)
  let cutNeg = Number.isFinite(dNeg) ? Math.max(0, trimLen - dNeg) : 0
  let cutPos = Number.isFinite(dPos) ? Math.max(0, trimLen - dPos) : 0
  cutNeg = Math.min(cutNeg, seg.len)
  cutPos = Math.min(cutPos, seg.len - cutNeg)
  const len = seg.len - cutNeg - cutPos
  if (len < MIN_TRIMMED_LEN) return null
  // Centre moves toward the positive end when the negative end is cut, and vice versa.
  return { shift: (cutNeg - cutPos) / 2, len, cutNeg, cutPos }
}

/**
 * Sticky pool-slot assignment. slots[i] is the key currently shown by pool slot i (null = free).
 * Items already owning a slot keep it while they stay active; items that left free their slot; new
 * items take free slots. Mutates slots and returns, per slot, the item shown there (or undefined).
 * Keeps a piece on the same entity while the player moves, so entities are not reshuffled (flicker).
 */
export function assignStickySlots<T>(
  slots: Array<string | null>, items: T[], keyOf: (item: T) => string
): Array<T | undefined> {
  const byKey = new Map<string, T>()
  for (const it of items) byKey.set(keyOf(it), it)
  const out: Array<T | undefined> = new Array(slots.length).fill(undefined)
  const placed = new Set<string>()
  for (let i = 0; i < slots.length; i++) {
    const k = slots[i]
    if (k === null) continue
    const it = byKey.get(k)
    if (it === undefined || placed.has(k)) { slots[i] = null; continue }
    out[i] = it
    placed.add(k)
  }
  let free = 0
  for (const it of items) {
    const k = keyOf(it)
    if (placed.has(k)) continue
    while (free < slots.length && slots[free] !== null) free++
    if (free >= slots.length) break
    slots[free] = k
    out[free] = it
    placed.add(k)
  }
  return out
}

// ─── Enclosed water (cisterns, closed-off courtyards) ─────────────────────────

/** Extra solid barriers at the waterline that are not tiles: cistern arch-infill walls. */
let lapBarriers: WalkBox[] = []

/** Register cistern infill walls (world XZ rectangles). Call whenever cisterns are placed or cleared. */
export function setLapBarriers(boxes: WalkBox[]): void {
  lapBarriers = boxes.map(b => ({ ...b }))
}

/** World XZ rectangle of one cistern arch-infill wall (matches cisternPick wall placement). */
export function cisternWallBox(w: { x: number; z: number; r: number }, tileScale: number): WalkBox {
  const corners: Array<[number, number]> = [[0, -11], [0, 11], [-10, -11], [-10, 11]]
  const xs: number[] = [], zs: number[] = []
  for (const [lx, lz] of corners) {
    let rx: number, rz: number
    switch (((w.r % 4) + 4) % 4) {
      case 1: rx = lz; rz = -lx; break
      case 2: rx = -lx; rz = -lz; break
      case 3: rx = -lz; rz = lx; break
      default: rx = lx; rz = lz
    }
    xs.push(w.x + rx * tileScale)
    zs.push(w.z + rz * tileScale)
  }
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
}

function uniqSorted(v: number[]): number[] {
  const a = v.slice().sort((p, q) => p - q)
  const out: number[] = []
  for (const x of a) if (!out.length || x - out[out.length - 1] > 0.02) out.push(x)
  return out
}

/** Index of the coordinate cell containing v: 0 = before the first line, n = after the last. */
function cellIndex(lines: number[], v: number): number {
  let lo = 0, hi = lines.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid] <= v) lo = mid + 1
    else hi = mid
  }
  return lo
}

/**
 * Predicate: does this shoreline segment face the open sea?
 * Flood-fills the water on an exact grid made from every solid X/Z edge (plus ramp outline and cistern
 * wall edges), starting from outside the bounding box. Water cells never reached from outside are
 * enclosed pockets.
 */
function dropEnclosed(footprints: Footprint[]): (s: LapSeg) => boolean {
  const boxes: WalkBox[] = [...lapBarriers]
  const outlines: Edge[][] = []
  for (const f of footprints) {
    boxes.push(...f.boxes)
    if (f.outline && f.outline.length) outlines.push(f.outline)
  }
  if (!boxes.length && !outlines.length) return () => true
  const xsRaw: number[] = [], zsRaw: number[] = []
  for (const b of boxes) { xsRaw.push(b.x0, b.x1); zsRaw.push(b.z0, b.z1) }
  for (const o of outlines) for (const e of o) { xsRaw.push(e.x0, e.x1); zsRaw.push(e.z0, e.z1) }
  const xs = uniqSorted(xsRaw), zs = uniqSorted(zsRaw)
  const nx = xs.length + 1, nz = zs.length + 1
  const cx = (i: number) => i === 0 ? xs[0] - 1 : i === xs.length ? xs[xs.length - 1] + 1 : (xs[i - 1] + xs[i]) / 2
  const cz = (j: number) => j === 0 ? zs[0] - 1 : j === zs.length ? zs[zs.length - 1] + 1 : (zs[j - 1] + zs[j]) / 2
  const solid = new Uint8Array(nx * nz)
  for (let i = 0; i < nx; i++) {
    const x = cx(i)
    for (let j = 0; j < nz; j++) {
      const z = cz(j)
      let hit = boxes.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)
      if (!hit) hit = outlines.some(o => pointInOutline(x, z, o))
      if (hit) solid[i * nz + j] = 1
    }
  }
  const open = new Uint8Array(nx * nz)
  const stack: number[] = []
  const push = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= nx || j >= nz) return
    const k = i * nz + j
    if (solid[k] || open[k]) return
    open[k] = 1
    stack.push(k)
  }
  for (let i = 0; i < nx; i++) { push(i, 0); push(i, nz - 1) }
  for (let j = 0; j < nz; j++) { push(0, j); push(nx - 1, j) }
  while (stack.length) {
    const k = stack.pop()!
    const i = Math.floor(k / nz), j = k % nz
    push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1)
  }
  return (s: LapSeg) => {
    const px = s.x + s.nx * OUT, pz = s.z + s.nz * OUT
    return open[cellIndex(xs, px) * nz + cellIndex(zs, pz)] === 1
  }
}
