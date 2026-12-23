/**
 * waterLapPlan.ts — shoreline segments where the live water meets the orange traversal tiles.
 *
 * Pure planning (no engine): given the placed tiles and a water-height lookup, emit the outer
 * edges of each tile footprint at that height. Shared walkway seams are dropped so foam sits
 * only where water actually meets stone. Client rendering lives in waterLap.ts.
 */
import { CONFIG } from '../config'
import { Placed, TILE_SCALE } from '../level/generator'
import { TILESET } from '../level/tiles'
import { tileWalkBoxes, WalkBox } from '../level/walkBoxes'

const DECK_TOP = 0.25 * TILE_SCALE
const PIER_DEPTH = TILESET.pierDepth * TILE_SCALE
/** Matches lilypads FOOTPRINTS: full deck outline just under the deck, pier by ~26 m down. */
const FULL_DECK_DEPTH = 8
const PIER_DEPTH_TAPER = 26
const MIN_EDGE = 1.6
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
  const footprints: WalkBox[][] = tiles.map(p => {
    const y = waterAt(
      // cell centre is not needed; origin-relative centre of the pier is enough for the first pass
      boxesCenter(p).x,
      boxesCenter(p).z,
    )
    return tileHitsWater(p, y) ? boxesAtDepth(p, y) : []
  })

  const segs: LapSeg[] = []
  for (let i = 0; i < tiles.length; i++) {
    const boxes = footprints[i]
    if (!boxes.length) continue
    for (const e of unionEdges(boxes)) {
      const mx = (e.x0 + e.x1) / 2
      const mz = (e.z0 + e.z1) / 2
      const waterY = waterAt(mx + e.nx * OUT, mz + e.nz * OUT)
      if (!tileHitsWater(tiles[i], waterY)) continue
      // Drop seams that sit against another tile's wet footprint.
      let shared = false
      for (let j = 0; j < tiles.length; j++) {
        if (j === i || !footprints[j].length) continue
        if (pointInBoxes(mx + e.nx * OUT, mz + e.nz * OUT, footprints[j], 0.15)) { shared = true; break }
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
  if (near) {
    merged.sort((a, b) => {
      const da = (a.x - near.x) ** 2 + (a.z - near.z) ** 2
      const db = (b.x - near.x) ** 2 + (b.z - near.z) ** 2
      return da - db
    })
  }
  return merged
}

/** Outer corners where two shoreline edges meet, used for quarter-arc wraps. */
export function planLapCorners(segs: LapSeg[]): LapCorner[] {
  type End = { x: number; z: number; nx: number; nz: number; waterY: number }
  const ends: End[] = []
  for (const s of segs) {
    if (s.nz !== 0) {
      ends.push({ x: s.x - s.len / 2, z: s.z, nx: s.nx, nz: s.nz, waterY: s.waterY })
      ends.push({ x: s.x + s.len / 2, z: s.z, nx: s.nx, nz: s.nz, waterY: s.waterY })
    } else {
      ends.push({ x: s.x, z: s.z - s.len / 2, nx: s.nx, nz: s.nz, waterY: s.waterY })
      ends.push({ x: s.x, z: s.z + s.len / 2, nx: s.nx, nz: s.nz, waterY: s.waterY })
    }
  }
  const corners: LapCorner[] = []
  const used = new Set<string>()
  for (let i = 0; i < ends.length; i++) {
    for (let j = i + 1; j < ends.length; j++) {
      const a = ends[i], b = ends[j]
      if (Math.hypot(a.x - b.x, a.z - b.z) > 0.2) continue
      if (a.nx === b.nx && a.nz === b.nz) continue
      const ox = a.nx + b.nx, oz = a.nz + b.nz
      if (ox === 0 || oz === 0) continue
      const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2
      const key = x.toFixed(2) + ',' + z.toFixed(2)
      if (used.has(key)) continue
      used.add(key)
      corners.push({ x, z, ox, oz, yaw: cornerYaw(ox, oz), waterY: (a.waterY + b.waterY) / 2 })
    }
  }
  return corners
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
      const t = (i + 0.5) / n - 0.5
      const dx = s.nz !== 0 ? t * s.len : 0
      const dz = s.nx !== 0 ? t * s.len : 0
      out.push({ ...s, x: s.x + dx, z: s.z + dz, len: piece + 0.18 })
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
