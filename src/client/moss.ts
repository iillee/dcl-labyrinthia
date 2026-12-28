/**
 * moss.ts — subtle hanging moss / lichen drapes on exposed exterior TOP deck rims and TOP corners.
 *
 * Four static GLBs in assets/models/props, coloured with the lily-pad atlas tones:
 *   default scheme olive/sage, neon scheme golden yellow, sunset scheme mint teal.
 * Placed deterministically from the maze + city tiles:
 *   - joint:   the outer rim point of a tile-to-tile seam, only where that rim faces open air
 *   - side:    exposed exterior side edges of the deck top
 *   - corner:  convex outer deck corners (turn outer corner, closed arm ends)
 * Never on internal floor seams, and never on mid-wall / arch springline faces.
 * A candidate is kept only when the outward side is open air at the rim and down the hang,
 * counting maze decks, city decks, roof/cap infill, bowls, courts and walls.
 * Each drape gets its own width and hang-length scale; long drapes are shortened when a
 * lower deck, cap or wall is close below.
 * One entity per drape, no colliders, no per-frame system. Theme swaps only rewrite the GLB src.
 */
import { engine, Entity, Transform, GltfContainer } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CELL, MAZE_ORIGIN, ROT_OFFSET, TILE_SCALE, STEP, Placed } from '../level/generator'
import { Dir, openingsAt } from '../level/tiles'
import { CityTile } from '../level/cityPlan'
import { getTheme, onThemeChange, Theme } from './themeState'

// ─── Tuning ────────────────────────────────────────────────────────────────
// Rarity, spacing and scale live here so they can be changed in one place.
export const MOSS = {
  /** Hard cap on moss entities for the whole scene. Was 230; ~85 keeps moss a rare accent. */
  totalBudget: 85,
  /** Target share of the budget per placement kind. */
  share: { joint: 0.34, side: 0.42, corner: 0.24 },
  /** Minimum horizontal spacing (m) between drapes whose heights are within spacingHeightBand. */
  minSpacing: 12,
  /** Vertical separation (m) above which two drapes are not treated as the same wall span. */
  spacingHeightBand: 6,
  /** Chance a joint point gets a compact tuft instead of the cascading curtain. */
  jointTuftChance: 0.35,
  /** Chance a side-edge drape is the long trailing cluster instead of the curtain. */
  sideTrailingChance: 0.3,
  /** Width scale along the rim (local X). */
  widthScale: { min: 0.45, max: 1.75 },
  /** Hang-length scale (local Y). */
  lengthScale: { min: 0.45, max: 2.4 },
  /** Outward thickness scale (local Z). Kept at 1 so the top lip stays tight to the rim. */
  depthScale: 1,
  /** Gap (m) left between a drape's lowest strand and a lower deck, cap or wall. */
  clearanceMargin: 0.45,
  /** Native Y of the arch springline, which is also the top of the arch-infill walls. */
  springlineNative: -4.25,
  /** Deck top above the tile origin, native. */
  deckTopNative: 0.25,
}

type Kind = 'joint' | 'side' | 'corner'
type Model = 'drape-a' | 'drape-b' | 'tuft-a' | 'corner'

/** Unscaled hang depth (m) of each model below the deck-top origin. */
const MODEL_HANG: Record<Model, number> = {
  'drape-a': 5.6,
  'drape-b': 7.2,
  'tuft-a': 2.2,
  'corner': 3.0,
}

const SRC: Record<Theme, Record<Model, string>> = {
  default: {
    'drape-a': 'assets/models/props/moss-drape-a.glb',
    'drape-b': 'assets/models/props/moss-drape-b.glb',
    'tuft-a': 'assets/models/props/moss-tuft-a.glb',
    'corner': 'assets/models/props/moss-corner.glb',
  },
  neon: {
    'drape-a': 'assets/models/props/moss-drape-a-gold.glb',
    'drape-b': 'assets/models/props/moss-drape-b-gold.glb',
    'tuft-a': 'assets/models/props/moss-tuft-a-gold.glb',
    'corner': 'assets/models/props/moss-corner-gold.glb',
  },
  sunset: {
    'drape-a': 'assets/models/props/moss-drape-a-mint.glb',
    'drape-b': 'assets/models/props/moss-drape-b-mint.glb',
    'tuft-a': 'assets/models/props/moss-tuft-a-mint.glb',
    'corner': 'assets/models/props/moss-corner-mint.glb',
  },
}

export interface MossSpot {
  kind: Kind
  model: Model
  x: number
  y: number
  z: number
  /** Yaw degrees. Edge models: local +Z faces outward. Corner model: outer corner, arms along local +X and -Z. */
  yaw: number
  src: 'maze' | 'city'
  /** Width scale along the rim. */
  sx: number
  /** Hang-length scale. */
  sy: number
  /** Outward thickness scale. */
  sz: number
}

/** Solids that are not maze/city deck tiles but can sit flush beside an exterior rim. */
export interface MossSurroundings {
  roofs?: { x: number; z: number; top: number; bottomY: number }[]
  walls?: { x: number; y: number; z: number; r: number; bottomY?: number }[]
  caps?: { x: number; z: number; top: number }[]
}
type Tile = {
  type: Placed['type']; r: number; x: number; z: number; y: number; lat?: 1
  kind?: string; src: 'maze' | 'city'
}

type P2 = [number, number]
type SideSeg = { a: P2; b: P2; n: P2 }

const SIDES: Record<string, SideSeg[]> = {
  straight: [
    { a: [11, 0], b: [11, 32], n: [-1, 0] },
    { a: [21, 0], b: [21, 32], n: [1, 0] },
  ],
  cross: [
    { a: [11, 0], b: [11, 11], n: [-1, 0] }, { a: [21, 0], b: [21, 11], n: [1, 0] },
    { a: [11, 21], b: [11, 32], n: [-1, 0] }, { a: [21, 21], b: [21, 32], n: [1, 0] },
    { a: [0, 11], b: [11, 11], n: [0, -1] }, { a: [0, 21], b: [11, 21], n: [0, 1] },
    { a: [21, 11], b: [32, 11], n: [0, -1] }, { a: [21, 21], b: [32, 21], n: [0, 1] },
  ],
  fork: [
    { a: [21, 0], b: [21, 32], n: [1, 0] },
    { a: [0, 11], b: [11, 11], n: [0, -1] }, { a: [0, 21], b: [11, 21], n: [0, 1] },
    { a: [11, 0], b: [11, 11], n: [-1, 0] }, { a: [11, 21], b: [11, 32], n: [-1, 0] },
  ],
  turn: [
    { a: [11, 11], b: [11, 32], n: [-1, 0] }, { a: [11, 11], b: [32, 11], n: [0, -1] },
    { a: [21, 21], b: [21, 32], n: [1, 0] }, { a: [21, 21], b: [32, 21], n: [0, 1] },
  ],
  'transition-b': [
    { a: [11, 0], b: [11, 27], n: [-1, 0] },
    { a: [21, 0], b: [21, 27], n: [1, 0] },
  ],
}


const DECK_POLY: Record<string, P2[]> = {
  straight: [[11, 0], [21, 0], [21, 32], [11, 32]],
  cross: [[11, 0], [21, 0], [21, 11], [32, 11], [32, 21], [21, 21], [21, 32], [11, 32], [11, 21], [0, 21], [0, 11], [11, 11]],
  fork: [[11, 0], [21, 0], [21, 32], [11, 32], [11, 21], [0, 21], [0, 11], [11, 11]],
  turn: [[11, 11], [32, 11], [32, 21], [21, 21], [21, 32], [11, 32]],
  'transition-b': [[11, 0], [21, 0], [21, 27], [11, 27]],
  ramp: [[11, 0], [21, 0], [21, 32], [11, 32]],
}

function pointInPoly(p: P2, poly: P2[]): boolean {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j]
    if ((zi > p[1]) !== (zj > p[1]) && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) c = !c
  }
  return c
}

function mouthsLocal(t: Tile): { d: Dir; a: P2; b: P2 }[] {
  if (t.kind === 'transition-b') return [{ d: 2, a: [11, 0], b: [21, 0] }, { d: 0, a: [11, 27], b: [21, 27] }]
  if (t.type === 'ramp') return []
  const out: { d: Dir; a: P2; b: P2 }[] = []
  for (const d of openingsAt(t.type, 0)) {
    if (d === 0) out.push({ d, a: [11, 32], b: [21, 32] })
    else if (d === 2) out.push({ d, a: [11, 0], b: [21, 0] })
    else if (d === 1) out.push({ d, a: [32, 11], b: [32, 21] })
    else out.push({ d, a: [0, 11], b: [0, 21] })
  }
  return out
}

function rampEndsLocal(): { a: P2; b: P2; high: boolean }[] {
  return [{ a: [11, 0], b: [21, 0], high: false }, { a: [11, 32], b: [21, 32], high: true }]
}

function rotLocal(lx: number, lz: number, r: number): P2 {
  switch (((r % 4) + 4) % 4) {
    case 1: return [lz, -lx]
    case 2: return [-lx, -lz]
    case 3: return [-lz, lx]
    default: return [lx, lz]
  }
}

function toWorld(t: Tile, lx: number, lz: number): P2 {
  const [dx, dz] = ROT_OFFSET[((t.r % 4) + 4) % 4]
  const ox = t.x * CELL + dx + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0)
  const oz = t.z * CELL + dz + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0)
  const [rx, rz] = rotLocal(lx, lz, t.r)
  return [ox + rx * TILE_SCALE, oz + rz * TILE_SCALE]
}

function hash01(seed: number, a: number, b: number, c: number): number {
  let h = Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(Math.round(a * 8) | 0, 0x85ebca6b) ^ Math.imul(Math.round(b * 8) | 0, 0xc2b2ae35) ^ Math.imul(Math.round(c * 8) | 0, 0x27d4eb2f)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1])
const mid = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

function segDist(p: P2, a: P2, b: P2): number {
  const vx = b[0] - a[0], vz = b[1] - a[1]
  const L2 = vx * vx + vz * vz
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / L2))
  return Math.hypot(p[0] - (a[0] + t * vx), p[1] - (a[1] + t * vz))
}

function yawOutward(nx: number, nz: number): number {
  return (Math.atan2(nx, nz) * 180 / Math.PI + 360) % 360
}

/**
 * Corner model at yaw 0: stone quadrant local x >= 0, z <= 0; outward faces -X and +Z.
 * Local -X -> world (-cos yaw, sin yaw). Local +Z -> world (sin yaw, cos yaw).
 */
function yawCorner(n1: P2, n2: P2): number {
  const match = (a: P2, b: P2) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01
  for (let q = 0; q < 4; q++) {
    const yaw = q * 90
    const r = yaw * Math.PI / 180
    const outZ: P2 = [Math.sin(r), Math.cos(r)]
    const outNX: P2 = [-Math.cos(r), Math.sin(r)]
    if ((match(outZ, n1) && match(outNX, n2)) || (match(outZ, n2) && match(outNX, n1))) return yaw
  }
  return 0
}


type Mouth = { ti: number; a: P2; b: P2; y: number; ramp: boolean; conn: boolean }

type Box = { x0: number; x1: number; z0: number; z1: number }
type Solid =
  | { kind: 'poly'; poly: P2[]; y0: number; y1: number }
  | { kind: 'box'; box: Box; y0: number; y1: number }

function inBox(x: number, z: number, b: Box): boolean {
  return x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1
}

function wallBox(w: { x: number; z: number; r: number }): Box {
  const corners: P2[] = [[0, -11], [0, 11], [-10, -11], [-10, 11]]
  const xs: number[] = [], zs: number[] = []
  for (const [lx, lz] of corners) {
    const [rx, rz] = rotLocal(lx, lz, w.r)
    xs.push(w.x + rx * TILE_SCALE)
    zs.push(w.z + rz * TILE_SCALE)
  }
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
}

function solidContains(s: Solid, x: number, z: number): boolean {
  return s.kind === 'poly' ? pointInPoly([x, z], s.poly) : inBox(x, z, s.box)
}

/** True if any solid occupies (x, z) at height h. */
function occupiedAt(solids: Solid[], x: number, z: number, h: number): boolean {
  for (const s of solids) {
    if (h >= s.y0 - 0.05 && h <= s.y1 + 0.05 && solidContains(s, x, z)) return true
  }
  return false
}

/**
 * Highest solid top strictly below the rim that contains (x, z) inside the hang column.
 * Returns null when nothing is below within reach.
 */
function lowerTop(solids: Solid[], x: number, z: number, rim: number): number | null {
  let best: number | null = null
  for (const s of solids) {
    if (s.y1 >= rim - 0.35) continue
    if (!solidContains(s, x, z)) continue
    if (best === null || s.y1 > best) best = s.y1
  }
  return best
}

function outwardOf(yaw: number): P2 {
  const r = yaw * Math.PI / 180
  return [Math.sin(r), Math.cos(r)]
}

/** Deterministic moss layout (exported for verification). */
export function planMoss(tiles: Placed[], cityTiles: CityTile[], seed: number, around: MossSurroundings = {}): MossSpot[] {
  const all: Tile[] = [
    ...tiles.map((t): Tile => ({ type: t.type, r: t.r, x: t.x, z: t.z, y: t.y, lat: t.lat, kind: t.kind, src: 'maze' })),
    ...cityTiles.map((t): Tile => ({ type: t.type, r: t.r, x: t.x, z: t.z, y: t.y, lat: t.lat, src: 'city' })),
  ]

  const mouths: Mouth[] = []
  all.forEach((t, ti) => {
    if (t.type === 'ramp' && !t.kind) {
      for (const e of rampEndsLocal()) {
        const y = t.y + (e.high ? STEP : 0)
        mouths.push({ ti, a: toWorld(t, ...e.a), b: toWorld(t, ...e.b), y, ramp: true, conn: false })
      }
      return
    }
    for (const m of mouthsLocal(t)) mouths.push({ ti, a: toWorld(t, ...m.a), b: toWorld(t, ...m.b), y: t.y, ramp: false, conn: false })
  })

  for (const m of mouths) {
    const mm = mid(m.a, m.b)
    for (const o of mouths) {
      if (o.ti === m.ti) continue
      if (Math.abs(o.y - m.y) > 0.6) continue
      const om = mid(o.a, o.b)
      if (dist(mm, om) < 0.6) { m.conn = true; break }
      if (segDist(o.a, m.a, m.b) < 0.6 || segDist(o.b, m.a, m.b) < 0.6 || segDist(m.a, o.a, o.b) < 0.6 || segDist(m.b, o.a, o.b) < 0.6) { m.conn = true; break }
    }
  }

  type Cand = MossSpot & { score: number }
  const cands: Record<Kind, Cand[]> = { joint: [], side: [], corner: [] }
  const deckTop = (t: Tile) => t.y + MOSS.deckTopNative * TILE_SCALE
  const blank = { sx: 1, sy: 1, sz: MOSS.depthScale }

  const seenJoint = new Set<string>()
  const seenCorner = new Set<string>()
  for (const m of mouths) {
    if (m.ramp) continue
    const t = all[m.ti]
    const top = deckTop(t)
    const dx = m.b[0] - m.a[0], dz = m.b[1] - m.a[1]
    const L = Math.hypot(dx, dz)
    const perp: P2 = [dz / L, -dx / L]
    const c = mid(m.a, m.b)
    for (const e of [m.a, m.b]) {
      const sgn = (e[0] - c[0]) * perp[0] + (e[1] - c[1]) * perp[1] > 0 ? 1 : -1
      const n: P2 = [perp[0] * sgn, perp[1] * sgn]
      const k = e[0].toFixed(1) + '|' + e[1].toFixed(1) + '|' + top.toFixed(1)
      if (m.conn) {
        if (seenJoint.has(k)) continue
        seenJoint.add(k)
        const h = hash01(seed, e[0], e[1], top)
        cands.joint.push({ kind: 'joint', model: h < MOSS.jointTuftChance ? 'tuft-a' : 'drape-a', x: e[0], y: top, z: e[1], yaw: yawOutward(n[0], n[1]), src: t.src, score: hash01(seed + 1, e[0], e[1], top), ...blank })
      } else {
        if (seenCorner.has(k)) continue
        seenCorner.add(k)
        const ctr = toWorld(t, 16, 16)
        const mw: P2 = [c[0] - ctr[0], c[1] - ctr[1]]
        const ml = Math.hypot(mw[0], mw[1]) || 1
        const mn: P2 = [mw[0] / ml, mw[1] / ml]
        cands.corner.push({ kind: 'corner', model: 'corner', x: e[0], y: top, z: e[1], yaw: yawCorner(n, mn), src: t.src, score: hash01(seed + 2, e[0], e[1], top), ...blank })
      }
    }
  }

  all.forEach((t) => {
    if (t.type !== 'turn' || t.kind) return
    const p = toWorld(t, 11, 11)
    const n1 = rotLocal(-1, 0, t.r)
    const n2 = rotLocal(0, -1, t.r)
    const top = deckTop(t)
    const k = p[0].toFixed(1) + '|' + p[1].toFixed(1) + '|' + top.toFixed(1)
    if (seenCorner.has(k)) return
    seenCorner.add(k)
    cands.corner.push({ kind: 'corner', model: 'corner', x: p[0], y: top, z: p[1], yaw: yawCorner(n1, n2), src: t.src, score: hash01(seed + 3, p[0], p[1], top), ...blank })
  })

  all.forEach((t) => {
    const key = t.kind === 'transition-b' ? 'transition-b' : t.type
    const segs = SIDES[key]
    if (!segs) return
    const top = deckTop(t)
    segs.forEach((s, si) => {
      const a = toWorld(t, ...s.a), b = toWorld(t, ...s.b)
      const len = dist(a, b)
      const n = rotLocal(s.n[0], s.n[1], t.r)
      const count = len >= 40 ? 2 : 1
      for (let q = 0; q < count; q++) {
        const base = count === 1 ? 0.5 : (q === 0 ? 0.32 : 0.68)
        const jitter = (hash01(seed + 4, a[0] + q, a[1], b[0]) - 0.5) * 0.16
        const u = Math.max(0.15, Math.min(0.85, base + jitter))
        const px = a[0] + (b[0] - a[0]) * u, pz = a[1] + (b[1] - a[1]) * u
        const h = hash01(seed + 5, px, pz, top)
        cands.side.push({ kind: 'side', model: h < MOSS.sideTrailingChance ? 'drape-b' : 'drape-a', x: px, y: top, z: pz, yaw: yawOutward(n[0], n[1]), src: t.src, score: hash01(seed + 6, px, pz, top + si), ...blank })
      }
    })
  })

  const springDrop = -MOSS.springlineNative * TILE_SCALE
  const solids: Solid[] = []
  for (const t of all) {
    const key = t.kind === 'transition-b' ? 'transition-b' : t.type
    const lp = DECK_POLY[key] ?? DECK_POLY.straight
    const ramp = t.type === 'ramp' && !t.kind
    const top = deckTop(t) + (ramp ? STEP : 0)
    solids.push({
      kind: 'poly',
      poly: lp.map(p => toWorld(t, p[0], p[1])),
      y0: t.y - springDrop,
      y1: top,
    })
  }
  for (const rf of around.roofs ?? []) {
    solids.push({ kind: 'box', box: { x0: rf.x - 22, x1: rf.x + 22, z0: rf.z - 22, z1: rf.z + 22 }, y0: rf.bottomY, y1: rf.top })
  }
  for (const cp of around.caps ?? []) {
    solids.push({ kind: 'box', box: { x0: cp.x - 22, x1: cp.x + 22, z0: cp.z - 22, z1: cp.z + 22 }, y0: cp.top - 31.5, y1: cp.top })
  }
  for (const w of around.walls ?? []) {
    const top = w.y - springDrop
    const bottom = w.bottomY ?? w.y - 202.5
    solids.push({ kind: 'box', box: wallBox(w), y0: bottom, y1: top })
  }

  const DIRS: P2[] = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  const deckOccupied = (x: number, z: number, deckY: number) => {
    for (const t of all) {
      const key = t.kind === 'transition-b' ? 'transition-b' : t.type
      const lp = DECK_POLY[key] ?? DECK_POLY.straight
      const ramp = t.type === 'ramp' && !t.kind
      const y1 = t.y + (ramp ? STEP : 0)
      if (deckY >= t.y - 0.6 && deckY <= y1 + 0.6 && pointInPoly([x, z], lp.map(p => toWorld(t, p[0], p[1])))) return true
    }
    return false
  }

  const reorient = (list: Cand[]): Cand[] => {
    const out: Cand[] = []
    for (const c of list) {
      const deckY = c.y - MOSS.deckTopNative * TILE_SCALE
      const open = DIRS.filter(([dx, dz]) => !deckOccupied(c.x + dx * 0.5, c.z + dz * 0.5, deckY))
      if (open.length === 1) {
        c.yaw = yawOutward(open[0][0], open[0][1])
        out.push(c)
      } else if (open.length === 2 && open[0][0] * open[1][0] + open[0][1] * open[1][1] === 0) {
        const k = c.x.toFixed(1) + '|' + c.z.toFixed(1) + '|' + c.y.toFixed(1)
        if (seenCorner.has(k)) continue
        seenCorner.add(k)
        cands.corner.push({ ...c, kind: 'corner', model: 'corner', yaw: yawCorner(open[0], open[1]) })
      }
    }
    return out
  }
  cands.joint = reorient(cands.joint)
  cands.side = reorient(cands.side)

  for (const c of cands.corner) {
    const deckY = c.y - MOSS.deckTopNative * TILE_SCALE
    const solidDiag = (yaw: number) => {
      const r = yaw * Math.PI / 180
      const outZ: P2 = [Math.sin(r), Math.cos(r)]
      const outNX: P2 = [-Math.cos(r), Math.sin(r)]
      const dx = -outZ[0] - outNX[0], dz = -outZ[1] - outNX[1]
      const L = Math.hypot(dx, dz)
      const openZ = !deckOccupied(c.x + outZ[0] * 0.5, c.z + outZ[1] * 0.5, deckY)
      const openX = !deckOccupied(c.x + outNX[0] * 0.5, c.z + outNX[1] * 0.5, deckY)
      return openZ && openX && deckOccupied(c.x + dx / L * 0.4, c.z + dz / L * 0.4, deckY)
    }
    if (!solidDiag(c.yaw)) {
      for (let q = 0; q < 4; q++) if (solidDiag(q * 90)) { c.yaw = q * 90; break }
    }
  }
  cands.corner = cands.corner.filter(c => {
    const deckY = c.y - MOSS.deckTopNative * TILE_SCALE
    const r = c.yaw * Math.PI / 180
    const outZ: P2 = [Math.sin(r), Math.cos(r)]
    const outNX: P2 = [-Math.cos(r), Math.sin(r)]
    const dx = -outZ[0] - outNX[0], dz = -outZ[1] - outNX[1]
    const L = Math.hypot(dx, dz)
    return deckOccupied(c.x + dx / L * 0.4, c.z + dz / L * 0.4, deckY)
  })

  const sampleOffsets = (c: Cand): P2[] => {
    const pts: P2[] = []
    if (c.kind === 'corner') {
      const r = c.yaw * Math.PI / 180
      const outZ: P2 = [Math.sin(r), Math.cos(r)]
      const outNX: P2 = [-Math.cos(r), Math.sin(r)]
      for (const d of [0.45, 1.0, 1.6]) {
        pts.push([c.x + outZ[0] * d, c.z + outZ[1] * d])
        pts.push([c.x + outNX[0] * d, c.z + outNX[1] * d])
        pts.push([c.x + (outZ[0] + outNX[0]) * d * 0.7, c.z + (outZ[1] + outNX[1]) * d * 0.7])
      }
      return pts
    }
    const n = outwardOf(c.yaw)
    const t: P2 = [n[1], -n[0]]
    for (const d of [0.45, 1.0, 1.6]) {
      for (const a of [-1.6, -0.8, 0, 0.8, 1.6]) {
        pts.push([c.x + n[0] * d + t[0] * a, c.z + n[1] * d + t[1] * a])
      }
    }
    return pts
  }

  const rimOpen = (c: Cand): boolean => {
    const rim = c.y
    for (const [x, z] of sampleOffsets(c)) {
      if (occupiedAt(solids, x, z, rim - 0.15)) return false
      if (occupiedAt(solids, x, z, rim - 0.8)) return false
    }
    return true
  }

  const clearanceBelow = (c: Cand): number => {
    let clear = 40
    for (const [x, z] of sampleOffsets(c)) {
      const top = lowerTop(solids, x, z, c.y)
      if (top !== null) clear = Math.min(clear, c.y - top)
    }
    return clear
  }

  const dress = (c: Cand): Cand | null => {
    if (!rimOpen(c)) return null
    const clear = clearanceBelow(c)
    const hang = MODEL_HANG[c.model]
    const minLen = hang * MOSS.lengthScale.min
    if (clear - MOSS.clearanceMargin < minLen) return null
    const u = hash01(seed + 11, c.x, c.z, c.y)
    const v = hash01(seed + 17, c.x, c.z, c.y + 3)
    c.sx = MOSS.widthScale.min + u * (MOSS.widthScale.max - MOSS.widthScale.min)
    let sy = MOSS.lengthScale.min + v * (MOSS.lengthScale.max - MOSS.lengthScale.min)
    const maxSy = (clear - MOSS.clearanceMargin) / hang
    if (sy > maxSy) sy = maxSy
    if (sy < MOSS.lengthScale.min) return null
    c.sy = sy
    c.sz = MOSS.depthScale
    return c
  }

  for (const kind of ['joint', 'side', 'corner'] as Kind[]) {
    cands[kind] = cands[kind].map(dress).filter((c): c is Cand => c !== null)
  }

  const picked: MossSpot[] = []
  const placedPts: { x: number; y: number; z: number }[] = []
  const farEnough = (c: MossSpot) => placedPts.every(p => Math.abs(p.y - c.y) > MOSS.spacingHeightBand || Math.hypot(p.x - c.x, p.z - c.z) >= MOSS.minSpacing)
  const take = (c: Cand) => {
    picked.push({ kind: c.kind, model: c.model, x: c.x, y: c.y, z: c.z, yaw: c.yaw, src: c.src, sx: c.sx, sy: c.sy, sz: c.sz })
    placedPts.push({ x: c.x, y: c.y, z: c.z })
  }
  const order: Kind[] = ['corner', 'joint', 'side']
  for (const kind of order) {
    const quota = Math.round(MOSS.totalBudget * MOSS.share[kind])
    const bands = new Map<number, Cand[]>()
    for (const c of cands[kind]) {
      const band = Math.round(c.y)
      if (!bands.has(band)) bands.set(band, [])
      bands.get(band)!.push(c)
    }
    const lists = [...bands.keys()].sort((a, b) => a - b).map(k => bands.get(k)!.sort((p, q) => p.score - q.score))
    let n = 0
    let progress = true
    while (n < quota && progress) {
      progress = false
      for (const list of lists) {
        if (n >= quota) break
        while (list.length) {
          const c = list.shift()!
          if (!farEnough(c)) continue
          take(c)
          n++
          progress = true
          break
        }
      }
    }
  }
  if (picked.length < MOSS.totalBudget) {
    const rest = [...cands.corner, ...cands.joint, ...cands.side].sort((p, q) => p.score - q.score)
    for (const c of rest) {
      if (picked.length >= MOSS.totalBudget) break
      if (picked.some(p => p.x === c.x && p.y === c.y && p.z === c.z)) continue
      if (!farEnough(c)) continue
      take(c)
    }
  }
  return picked.slice(0, MOSS.totalBudget)
}

let spawned: { e: Entity; model: Model }[] = []

export function buildMoss(tiles: Placed[], cityTiles: CityTile[], seed: number, around: MossSurroundings = {}): number {
  clearMoss()
  const spots = planMoss(tiles, cityTiles, seed, around)
  const theme = getTheme()
  for (const s of spots) {
    const e = engine.addEntity()
    Transform.create(e, {
      position: Vector3.create(s.x, s.y, s.z),
      rotation: Quaternion.fromEulerDegrees(0, s.yaw, 0),
      scale: Vector3.create(s.sx, s.sy, s.sz),
    })
    GltfContainer.create(e, { src: SRC[theme][s.model], visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    spawned.push({ e, model: s.model })
  }
  const by = (k: Kind) => spots.filter(s => s.kind === k).length
  console.log('[Moss] ' + spots.length + ' drapes · joints=' + by('joint') + ' sides=' + by('side') + ' corners=' + by('corner'))
  return spots.length
}

export function clearMoss(): void {
  for (const s of spawned) if (Transform.getOrNull(s.e)) engine.removeEntity(s.e)
  spawned = []
}

onThemeChange((theme) => {
  for (const s of spawned) {
    const g = GltfContainer.getMutableOrNull(s.e)
    if (g) g.src = SRC[theme][s.model]
  }
})
