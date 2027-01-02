import { ArchitectureScene, archInstance } from '../level/architectureMesh'
import { checkMoss, mossLocalEdgeIssue } from '../level/mossFilter'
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
import { CONFIG } from '../config'
import { TILES } from '../level/tiles'
import { MOSS_EDGES, MOSS_MESHES, MOSS_MESH_INDEX } from './mossEdges'
import { groundTrimMossScaleY } from '../level/groundTrim'
import { engine, Entity, Transform, GltfContainer } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CELL, MAZE_ORIGIN, ROT_OFFSET, TILE_SCALE, STEP, Placed } from '../level/generator'
import { Dir, openingsAt } from '../level/tiles'
import { CityTile, CityRoof, CityWall } from '../level/cityPlan'
import { BEVY_TEST_Y_OFFSET } from '../config'
import { getTheme, onThemeChange, Theme } from './themeState'
import { deferThemePaint } from './themeRipple'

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

export const MOSS_SRC: Record<Theme, Record<Model, string>> = {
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
  blue: {
    'drape-a': 'assets/models/props/moss-drape-a-lime.glb',
    'drape-b': 'assets/models/props/moss-drape-b-lime.glb',
    'tuft-a': 'assets/models/props/moss-tuft-a-lime.glb',
    'corner': 'assets/models/props/moss-corner-lime.glb',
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
  roofs?: ReadonlyArray<Pick<CityRoof, 'x' | 'z' | 'top' | 'bottomY'> & { src?: string }>
  walls?: ReadonlyArray<Pick<CityWall, 'x' | 'y' | 'z' | 'r'> & { bottomY?: number; src?: string }>
  caps?: ReadonlyArray<{ x: number; z: number; top: number; src?: string }>
  ruins?: ReadonlyArray<{ x: number; z: number; y: number; r: number; lat?: 1; src: string }>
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

/** Deterministic moss layout (exported for verification). Anchors come only from the current models' extracted edges. */
type V3 = [number, number, number]
interface MossMesh { tri: Float32Array; lo: V3; hi: V3 }
const meshCache = new Map<number, MossMesh>()

function decode64(s: string): Uint8Array {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const lut = new Int16Array(128).fill(-1)
  for (let i = 0; i < abc.length; i++) lut[abc.charCodeAt(i)] = i
  const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0
  const out = new Uint8Array(Math.floor(s.length * 3 / 4) - pad)
  let acc = 0, bits = 0, o = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 128 || lut[c] < 0) continue
    acc = (acc << 6) | lut[c]; bits += 6
    if (bits >= 8) { bits -= 8; if (o < out.length) out[o++] = (acc >> bits) & 255 }
    acc &= (1 << bits) - 1
  }
  return out
}

function canonicalSrc(src: string): string {
  return src.replace('-groundtrim.glb', '.glb').replace('/tiles32/', '/tiles32_shortcol/')
}

function meshFor(src: string): MossMesh | null {
  const idx = MOSS_MESH_INDEX[canonicalSrc(src)]
  if (idx === undefined) return null
  const cached = meshCache.get(idx)
  if (cached) return cached
  const b = decode64(MOSS_MESHES[idx])
  const dv = new DataView(b.buffer)
  const nv = dv.getUint16(0, true), nt = dv.getUint16(2, true)
  const tri = new Float32Array(nt * 9)
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity]
  const io = 4 + nv * 6
  for (let i = 0; i < nt * 3; i++) {
    const vi = dv.getUint16(io + i * 2, true)
    for (let k = 0; k < 3; k++) {
      const v = dv.getInt16(4 + vi * 6 + k * 2, true) / 100
      tri[i * 3 + k] = v
      if (v < lo[k]) lo[k] = v
      if (v > hi[k]) hi[k] = v
    }
  }
  const m = { tri, lo, hi }
  meshCache.set(idx, m)
  return m
}

interface MossInstance {
  src: string; x: number; y: number; z: number; r: number
  source: 'maze' | 'city'; mesh: MossMesh | null
  x0: number; x1: number; y0: number; y1: number; z0: number; z1: number
  box?: Box
}

/** First hit distance, or all hit count parity when parity=true. Coordinates are native local. */
function castMesh(m: MossMesh, o: V3, d: V3, maxd: number, parity = false): number {
  let best = Infinity, count = 0
  const t = m.tri
  const ex = o[0] + d[0] * maxd, ey = o[1] + d[1] * maxd, ez = o[2] + d[2] * maxd
  if (Math.max(o[0], ex) < m.lo[0] || Math.min(o[0], ex) > m.hi[0] ||
      Math.max(o[1], ey) < m.lo[1] || Math.min(o[1], ey) > m.hi[1] ||
      Math.max(o[2], ez) < m.lo[2] || Math.min(o[2], ez) > m.hi[2]) return parity ? 0 : Infinity
  let last: number[] | null = parity ? [] : null
  for (let i = 0; i < t.length; i += 9) {
    const ax = t[i], ay = t[i + 1], az = t[i + 2]
    const e1x = t[i + 3] - ax, e1y = t[i + 4] - ay, e1z = t[i + 5] - az
    const e2x = t[i + 6] - ax, e2y = t[i + 7] - ay, e2z = t[i + 8] - az
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x
    const det = e1x * px + e1y * py + e1z * pz
    if (Math.abs(det) < 1e-9) continue
    const inv = 1 / det
    const tx = o[0] - ax, ty = o[1] - ay, tz = o[2] - az
    const u = (tx * px + ty * py + tz * pz) * inv
    if (u < -1e-6 || u > 1 + 1e-6) continue
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv
    if (v < -1e-6 || u + v > 1 + 1e-6) continue
    const h = (e2x * qx + e2y * qy + e2z * qz) * inv
    if (h < 0 || h > maxd) continue
    if (last) last.push(h)
    else if (h < best) best = h
  }
  if (last) {
    last.sort((a, b) => a - b)
    let prev = -Infinity
    for (const h of last) { if (h - prev > 1e-3) { count++; prev = h } }
    return count % 2
  }
  return best
}

const MOSS_HALF_WIDTH: Record<Model, number> = { 'drape-a': 1.55, 'drape-b': 0.93, 'tuft-a': 0.81, corner: 1.14 }

export function planMoss(tiles: Placed[], cityTiles: CityTile[], seed: number, around: MossSurroundings = {}): MossSpot[] {
  const instances: MossInstance[] = []
  const addInstance = (src: string, x: number, y: number, z: number, r: number, source: 'maze' | 'city', generate = true) => {
    const mesh = meshFor(src)
    const inst: MossInstance = { src: canonicalSrc(src), x, y, z, r: ((r % 4) + 4) % 4, source, mesh, x0: x, x1: x, y0: y, y1: y, z0: z, z1: z }
    if (mesh) {
      const xs: number[] = [], zs: number[] = []
      for (const a of [mesh.lo[0], mesh.hi[0]]) for (const b of [mesh.lo[2], mesh.hi[2]]) {
        const p = rotLocal(a, b, inst.r); xs.push(x + p[0] * TILE_SCALE); zs.push(z + p[1] * TILE_SCALE)
      }
      inst.x0 = Math.min(...xs); inst.x1 = Math.max(...xs); inst.z0 = Math.min(...zs); inst.z1 = Math.max(...zs)
      inst.y0 = y + mesh.lo[1] * TILE_SCALE; inst.y1 = y + mesh.hi[1] * TILE_SCALE
    }
    instances.push(inst)
    if (generate && mesh) generators.add(inst)
    return inst
  }
  const generators = new Set<MossInstance>()

  const addTile = (t: Placed | CityTile, source: 'maze' | 'city') => {
    const [dx, dz] = ROT_OFFSET[((t.r % 4) + 4) % 4]
    const x = t.x * CELL + dx + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0)
    const z = t.z * CELL + dz + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0)
    let src = t.model ?? TILES[t.type].model
    if (source === 'maze') {
      const p = t as Placed
      const v = !p.kind && !p.model && p.type !== 'end' ? (CONFIG.tileVariants[p.type] ?? (p.variant && (CONFIG.dress.catalogue as Partial<Record<string, readonly string[]>>)[p.type]?.includes(p.variant) ? p.variant : undefined)) : undefined
      if (v) src = "assets/models/tiles32_variants/tile32-" + p.type + "-" + v + ".glb"
    }
    addInstance(src, x, t.y, z, t.r, source)
  }
  for (const t of tiles) addTile(t, 'maze')
  for (const t of cityTiles) addTile(t, 'city')

  const addBox = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    instances.push({ src: '', x: 0, y: 0, z: 0, r: 0, source: 'city', mesh: null, x0, x1, y0, y1, z0, z1, box: { x0, x1, z0, z1 } })
  }
  for (const rf of around.roofs ?? []) {
    if (rf.src && meshFor(rf.src)) addInstance(rf.src, rf.x, rf.top - 0.25 * TILE_SCALE, rf.z, CONFIG.voids.pinkTileRotation, 'city')
    else addBox(rf.x - 22, rf.x + 22, rf.bottomY, rf.top, rf.z - 22, rf.z + 22)
  }
  for (const w of around.walls ?? []) {
    const src = w.src ?? CONFIG.cisterns.src
    if (meshFor(src)) {
      const inst = addInstance(src, w.x, w.y, w.z, w.r, 'city', true)
      if (!inst.mesh) inst.box = wallBox(w)
    } else {
      const b = wallBox(w)
      addBox(b.x0, b.x1, w.bottomY ?? w.y - 202.5, w.y + MOSS.springlineNative * TILE_SCALE, b.z0, b.z1)
    }
  }
  for (const cp of around.caps ?? []) {
    // Integrated orb huts replace these bowls and contribute their own exact geometry.
    const hut = instances.some(i => {
      if (!i.src.includes('/orb-hut-')) return false
      const cx = i.src.includes('orb-hut-bowl-fork') || i.src.includes('orb-hut-peak-fork') ? 0 : 32
      const cz = i.src.includes('fork-b.glb') ? 0 : 32
      const c = rotLocal(cx, cz, i.r)
      return Math.hypot(i.x + c[0] * TILE_SCALE - cp.x, i.z + c[1] * TILE_SCALE - cp.z) < 2 && Math.abs(i.y + 0.5 - cp.top) < 2
    })
    if (!hut) addBox(cp.x - 22, cp.x + 22, cp.top - 31.5, cp.top, cp.z - 22, cp.z + 22)
  }
  for (const ru of around.ruins ?? []) {
    const [dx, dz] = ROT_OFFSET[((ru.r % 4) + 4) % 4]
    addInstance(ru.src, ru.x * CELL + dx + MAZE_ORIGIN + (ru.lat ? CELL / 2 : 0), ru.y,
      ru.z * CELL + dz + MAZE_ORIGIN + (ru.lat ? CELL / 2 : 0), ru.r, 'city', false)
  }

  type Cand = MossSpot & { score: number; owner: MossInstance; clear: number; available: number }
  const allCands: Cand[] = []
  for (const owner of generators) {
    // Arch infill candidates are recessed springline ledges halfway down the wall.
    // Keep vegetation on actual deck and building top edges, including the hut oculus.
    const edges = owner.src.includes('/archinfill/') ? [] : (MOSS_EDGES[owner.src] ?? [])
    for (let ei = 0; ei < edges.length; ei++) {
      const e = edges[ei]
      if (mossLocalEdgeIssue(owner.src, e)) continue
      const lx = e[2] - e[0], lz = e[3] - e[1]
      const len = Math.hypot(lx, lz) * TILE_SCALE
      if (len < 1.45) continue
      const y = owner.y + e[4] * TILE_SCALE
      if (y < CONFIG.water.y + 1.5) continue
      const n = rotLocal(e[5], e[6], owner.r)
      const count = len >= 40 ? 2 : 1
      for (let q = 0; q < count; q++) {
        const base = count === 1 ? 0.5 : q === 0 ? 0.3 : 0.7
        const jitter = (hash01(seed + 4, owner.x + ei, owner.z, y + q) - 0.5) * 0.16
        const u0 = base + jitter
        // Keep the drape away from the ends of its extracted edge.
        const margin = Math.min(0.5, 0.8 / len)
        const u = Math.max(margin, Math.min(1 - margin, u0))
        const p = rotLocal(e[0] + lx * u, e[1] + lz * u, owner.r)
        const x = owner.x + p[0] * TILE_SCALE, z = owner.z + p[1] * TILE_SCALE
        const available = 2 * Math.min(u, 1 - u) * len
        const h = hash01(seed + 5, x, z, y - BEVY_TEST_Y_OFFSET)
        let model: Model = h < 0.22 ? 'tuft-a' : h < 0.48 ? 'drape-b' : 'drape-a'
        if (model === 'drape-a' && available < 2 * MOSS_HALF_WIDTH[model] * MOSS.widthScale.min) model = 'tuft-a'
        if (e[7] * TILE_SCALE - MOSS.clearanceMargin < MODEL_HANG[model] * MOSS.lengthScale.min) model = 'tuft-a'
        if (e[7] * TILE_SCALE - MOSS.clearanceMargin < MODEL_HANG[model] * MOSS.lengthScale.min) continue
        const k = hash01(seed + 8, x, z, y - BEVY_TEST_Y_OFFSET)
        const kind: Kind = k < MOSS.share.corner ? 'corner' : k < MOSS.share.corner + MOSS.share.joint ? 'joint' : 'side'
        allCands.push({ kind, model, x, y, z, yaw: yawOutward(n[0], n[1]), src: owner.source,
          sx: 1, sy: 1, sz: MOSS.depthScale, score: hash01(seed + 6, x, z, y - BEVY_TEST_Y_OFFSET),
          owner, clear: e[7] * TILE_SCALE, available })
      }
    }
  }

  const nearby = (c: Cand, radius: number): MossInstance[] => instances.filter(i =>
    (i.mesh || i.box) && i.x1 >= c.x - radius && i.x0 <= c.x + radius &&
    i.z1 >= c.z - radius && i.z0 <= c.z + radius &&
    i.y1 >= c.y - 19 && i.y0 <= c.y + 1)

  const localPoint = (i: MossInstance, p: V3): V3 => {
    const q = rotLocal((p[0] - i.x) / TILE_SCALE, (p[2] - i.z) / TILE_SCALE, -i.r)
    return [q[0], (p[1] - i.y) / TILE_SCALE, q[1]]
  }
  const localDir = (i: MossInstance, d: V3): V3 => {
    const q = rotLocal(d[0], d[2], -i.r); return [q[0], d[1], q[1]]
  }
  const cast = (i: MossInstance, o: V3, d: V3, maxd: number): number => {
    if (i.mesh) return castMesh(i.mesh, localPoint(i, o), localDir(i, d), maxd / TILE_SCALE) * TILE_SCALE
    return Infinity
  }
  const inside = (i: MossInstance, p: V3): boolean => {
    if (p[0] < i.x0 || p[0] > i.x1 || p[1] < i.y0 || p[1] > i.y1 || p[2] < i.z0 || p[2] > i.z1) return false
    if (i.box) return true
    if (!i.mesh) return false
    const l = Math.hypot(0.011, 1, 0.017)
    return castMesh(i.mesh, localPoint(i, p), localDir(i, [0.011 / l, 1 / l, 0.017 / l]), 1000, true) === 1
  }

  const dress = (c: Cand): Cand | null => {
    const n = outwardOf(c.yaw), tangent: P2 = [n[1], -n[0]]
    const u = hash01(seed + 11, c.x, c.z, c.y - BEVY_TEST_Y_OFFSET)
    const v = hash01(seed + 17, c.x, c.z, c.y + 3 - BEVY_TEST_Y_OFFSET)
    const half = MOSS_HALF_WIDTH[c.model]
    c.sx = Math.min(MOSS.widthScale.min + u * (MOSS.widthScale.max - MOSS.widthScale.min), c.available / (2 * half))
    if (c.sx < 0.35) return null
    const near = nearby(c, 5)
    const hang = MODEL_HANG[c.model]
    let clear = Math.min(c.clear, c.y - 0.02)
    const width = half * c.sx * 0.85
    for (const a of [-width, 0, width]) {
      const base: V3 = [c.x + tangent[0] * a, c.y, c.z + tangent[1] * a]
      const at = (out: number, dy: number): V3 => [base[0] + n[0] * out, base[1] + dy, base[2] + n[1] * out]
      // The anchor must still be a top edge across the drape: support behind, open space above and in front.
      const support = cast(c.owner, at(-0.16, 0.8), [0, -1, 0], 1.1)
      if (!Number.isFinite(support) || Math.abs(0.8 - support) > 0.55) return null
      for (const i of near) {
        for (const p of [at(0.18, 0.25), at(0.18, -0.25), at(0.55, -0.25)]) {
          if (inside(i, p)) return null
        }
        if (i !== c.owner) {
          // A neighbouring model rising directly above the anchor turns it into a mid-wall point.
          if (inside(i, at(-0.12, 0.35)) && cast(i, at(0.3, 0.35), [-n[0], 0, -n[1]], 0.5) < 0.5) return null
          const across = cast(i, at(0.45, -0.3), [-n[0], 0, -n[1]], 0.4)
          if (Number.isFinite(across)) return null
        }
        const down = cast(i, at(0.28, -0.12), [0, -1, 0], 18)
        if (Number.isFinite(down)) clear = Math.min(clear, down + 0.12)
      }
    }
    let sy = MOSS.lengthScale.min + v * (MOSS.lengthScale.max - MOSS.lengthScale.min)
    sy = Math.min(sy, (clear - Math.min(MOSS.clearanceMargin, 0.2)) / hang)
    if (sy < MOSS.lengthScale.min) {
      if (c.model !== 'tuft-a' && (clear - 0.2) / MODEL_HANG['tuft-a'] >= MOSS.lengthScale.min) {
        c.model = 'tuft-a'
        c.sx = Math.min(c.sx, c.available / (2 * MOSS_HALF_WIDTH['tuft-a']))
        sy = Math.min(1, (clear - 0.2) / MODEL_HANG['tuft-a'])
      } else return null
    }
    c.sy = sy
    c.sz = MOSS.depthScale
    // Recheck the front of the final hanging length against neighbouring solids.
    const finalHang = MODEL_HANG[c.model] * sy
    for (let dy = 1; dy <= finalHang; dy += 1.5) {
      const p: V3 = [c.x + n[0] * 0.2, c.y - dy, c.z + n[1] * 0.2]
      for (const i of near) if (inside(i, p)) return null
    }
    c.sy = groundTrimMossScaleY(c.model, c.y, c.sy)
    return c
  }

  const cands: Record<Kind, Cand[]> = { joint: [], side: [], corner: [] }
  for (const c of allCands) cands[c.kind].push(c)

  // Give the huts some moss as well, using their own extracted ledges.
  for (const c of allCands) {
    if (c.owner.src.includes('/orb-hut-')) c.score -= 0.12
    else if (c.owner.src.includes('/archinfill/')) c.score += 1 // walls: use mainly when other edges run out
  }

  const mossScene = new ArchitectureScene()
  for (const i of instances) {
    if (i.src && i.mesh) mossScene.add(archInstance(i.src, i.x, i.y, i.z, i.r * 90, TILE_SCALE))
  }

  const picked: MossSpot[] = []
  const farEnough = (c: MossSpot) => picked.every(p => Math.abs(p.y - c.y) > MOSS.spacingHeightBand || Math.hypot(p.x - c.x, p.z - c.z) >= MOSS.minSpacing)
  const take = (c: Cand): boolean => {
    const d = dress(c)
    if (!d) return false
    if (checkMoss(mossScene, d).reason) return false
    picked.push({ kind: d.kind, model: d.model, x: d.x, y: d.y, z: d.z, yaw: d.yaw, src: d.src, sx: d.sx, sy: d.sy, sz: d.sz })
    return true
  }
  const order: Kind[] = ['corner', 'joint', 'side']
  for (const kind of order) {
    const quota = Math.round(MOSS.totalBudget * MOSS.share[kind])
    const bands = new Map<number, Cand[]>()
    for (const c of cands[kind]) {
      // Group similar world heights into level bands; y itself always comes from the model edge.
      const band = Math.floor((c.y + 0.001) / (STEP * 2))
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
          if (take(c)) { n++; progress = true; break }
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
let deferredMoss: MossSpot[] = []
let mossQueue: MossSpot[] = []
let mossStaggerOn = false
const MOSS_PER_FRAME = 10

function spawnOneMoss(s: MossSpot): void {
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(s.x, s.y, s.z),
    rotation: Quaternion.fromEulerDegrees(0, s.yaw, 0),
    scale: Vector3.create(s.sx, groundTrimMossScaleY(s.model, s.y, s.sy), s.sz),
  })
  GltfContainer.create(e, { src: MOSS_SRC[getTheme()][s.model], visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  spawned.push({ e, model: s.model })
}

function pumpMossStagger(): void {
  if (!mossQueue.length) {
    engine.removeSystem('moss-stagger')
    mossStaggerOn = false
    return
  }
  const n = Math.min(MOSS_PER_FRAME, mossQueue.length)
  for (let i = 0; i < n; i++) spawnOneMoss(mossQueue.shift()!)
  if (!mossQueue.length) {
    engine.removeSystem('moss-stagger')
    mossStaggerOn = false
  }
}

function ensureMossStagger(): void {
  if (mossQueue.length && !mossStaggerOn) {
    mossStaggerOn = true
    engine.addSystem(pumpMossStagger, 1, 'moss-stagger')
  }
}

export function buildMoss(tiles: Placed[], cityTiles: CityTile[], seed: number, around: MossSurroundings = {}, minY = -Infinity, focus?: { x: number; z: number }): number {
  clearMoss()
  const spots = planMoss(tiles, cityTiles, seed, around)
  const fx = focus?.x ?? 0, fz = focus?.z ?? 0
  const initial: MossSpot[] = []
  for (const s of spots) {
    if (s.y >= minY) initial.push(s)
    else deferredMoss.push(s)
  }
  initial.sort((a, b) => ((a.x - fx) ** 2 + (a.z - fz) ** 2) - ((b.x - fx) ** 2 + (b.z - fz) ** 2))
  for (const s of initial) mossQueue.push(s)
  ensureMossStagger()
  const by = (k: Kind) => spots.filter(s => s.kind === k).length
  console.log('[Moss] ' + spots.length + ' drapes · joints=' + by('joint') + ' sides=' + by('side') + ' corners=' + by('corner'))
  return spots.length
}

/** Stream deferred moss drapes down to minY, nearest-first to (fx, fz). */
export function revealMossDownTo(minY: number, fx: number, fz: number): number {
  if (!deferredMoss.length) return 0
  const ready: MossSpot[] = []
  const keep: MossSpot[] = []
  for (const s of deferredMoss) {
    if (s.y >= minY) ready.push(s)
    else keep.push(s)
  }
  if (!ready.length) return 0
  deferredMoss = keep
  ready.sort((a, b) => ((a.x - fx) ** 2 + (a.z - fz) ** 2) - ((b.x - fx) ** 2 + (b.z - fz) ** 2))
  for (const s of ready) mossQueue.push(s)
  ensureMossStagger()
  return ready.length
}

export function clearMoss(): void {
  deferredMoss = []
  mossQueue = []
  if (mossStaggerOn) {
    engine.removeSystem('moss-stagger')
    mossStaggerOn = false
  }
  for (const s of spawned) if (Transform.getOrNull(s.e)) engine.removeEntity(s.e)
  spawned = []
}

onThemeChange((theme) => {
  for (const s of spawned) {
    const g = GltfContainer.getMutableOrNull(s.e)
    if (g) deferThemePaint(s.e, () => { const gg = GltfContainer.getMutableOrNull(s.e); if (gg) gg.src = MOSS_SRC[getTheme()][s.model] })
  }
})
