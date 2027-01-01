/**
 * seagullBrain.ts — Pure, zero-ECS seagull flock state machine, obstacle spatial hash,
 * and exposed-surface landing spot extractor.
 *
 * Designed to run both inside the Decentraland client (via src/client/seagulls.ts)
 * and headlessly in Node tests against real prebuiltLevels.json days.
 */
import { CONFIG } from '../config'
import { sampleWind, WindSample } from './wind'

export type GullState =
  | 'flap'
  | 'glide'
  | 'approach'
  | 'land'
  | 'idle'
  | 'walk'
  | 'preen'
  | 'takeoff'
  | 'flee'

export type GullClip = 'Flap' | 'Glide' | 'Takeoff' | 'Land' | 'Idle' | 'Walk' | 'Preen'

export type PerchKind = 'roof' | 'wall' | 'deck' | 'rim'

export interface ObstacleBox {
  x0: number
  x1: number
  y0: number
  y1: number
  z0: number
  z1: number
}

/** Flat top patch measured from the tile models, in Decentraland world coordinates. */
export interface SeagullSurface {
  x0: number
  x1: number
  z0: number
  z1: number
  y: number
  /** Rendered entity supporting this patch (-1 for pure layout-only simulations). */
  entity: number
  src: string
  parent: number
  ox: number
  oy: number
  oz: number
  scale: number
  qy: number
  qw: number
}

export interface SeagullPool {
  x: number
  z: number
  sx: number
  sz: number
  y: number
}

export const PERCH_EDGE_MARGIN = 1.2

// GLTF X is mirrored by Decentraland. Ramps are excluded; unknown models never become landing spots.
const TILE_PATCHES: Record<string, ReadonlyArray<readonly [number, number, number, number]>> = {
  straight: [[11, 21, 0, 32]],
  cap: [[11, 21, 11, 32]],
  cross: [[11, 21, 0, 32], [0, 32, 11, 21]],
  fork: [[11, 21, 0, 32], [0, 21, 11, 21]],
  turn: [[11, 32, 11, 21], [11, 21, 21, 32]],
  'transition-b': [[11, 21, 0, 27]],
}
const TILE_MODELS = new Map<string, ReadonlyArray<readonly [number, number, number, number]>>()
// The saved levels use these measured tile models; unknown variants are not landing spots.
for (const dir of ['tiles32_shortcol']) {
  for (const name of Object.keys(TILE_PATCHES)) {
    TILE_MODELS.set('assets/models/' + dir + '/tile32-' + name + '.glb', TILE_PATCHES[name])
  }
}
export function isSeagullTileModel(src: string): boolean {
  return TILE_MODELS.has(src)
}

export interface PerchSpot {
  surface: SeagullSurface
  walkX0: number
  walkX1: number
  walkZ0: number
  walkZ1: number
  /** Cached headroom result; rechecked when selected and when landing. */
  blocked: boolean
  x: number
  y: number
  z: number
  /** Safe walk radius around (x, z) on this surface (metres). */
  radius: number
  kind: PerchKind
  /** Index of the flock bird currently claiming this perch, or -1. */
  claimedBy: number
}

export interface SeagullWorldInput {
  tiles: Array<{ x: number; z: number; y: number; r: number; lat?: boolean | number; type?: string; model?: string; kind?: string }>
  cityTiles?: Array<{ x: number; z: number; y: number; r: number; lat?: boolean | number; type?: string; model?: string; kind?: string }>
  walls?: Array<{ x: number; y: number; z: number; r: number; bottomY?: number }>
  roofs?: Array<{ x: number; z: number; top: number; bottomY?: number; src?: string }>
  bowls?: Array<{ x: number; z: number; top: number }>
  cellSize: number
  tileScale: number
  mazeOrigin: number
  rotOffset: ReadonlyArray<readonly [number, number]>
  pools?: SeagullPool[]
  /** Client attaches only actually rendered entities after extraction. */
  renderedOnly?: boolean
}

export interface SeagullWorld {
  obstacles: ObstacleBox[]
  perches: PerchSpot[]
  /** 2D spatial hash (32 m cells) over obstacles for O(1) avoidance queries. */
  grid: Map<number, number[]>
  gridCellSize: number
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  minY: number
  maxY: number
  waterY: number
  revealMinY: number
  pools: SeagullPool[]
  /** Live visibility check for the entity and every parent in its act. */
  surfaceVisible: ((surface: SeagullSurface) => boolean) | null
  /** Headroom against actual rendered architecture. */
  surfaceClear: ((p: PerchSpot) => boolean) | null
  /** Optional check of a landing segment against rendered architecture. */
  flightClear?: ((ax: number, ay: number, az: number, bx: number, by: number, bz: number) => boolean) | null
  renderedOnly: boolean
  perchGrid: Map<number, number[]>
}

export interface GullAgent {
  id: number
  state: GullState
  clip: GullClip
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  yaw: number
  pitch: number
  bank: number
  scale: number
  stateTimer: number
  stateDuration: number
  /** Home cruising altitude band for layer spread. */
  layerY: number
  /** Circling sense (+1 or -1) when gliding/soaring. */
  circleDir: number
  /** Circling center when gliding/soaring. */
  orbitX: number
  orbitZ: number
  orbitRadius: number
  /** Target perch index when approaching / landed, or -1. */
  perchIdx: number
  /** Walk target on current perch. */
  walkTargetX: number
  walkTargetZ: number
  /** Deterministic per-bird PRNG state. */
  rng: number
  /** Set true on a tick where flee just fired (lets ECS prioritize animation change). */
  urgentAnim: boolean
  finalApproach?: boolean
  landing?: LandingPath
}

const GRID_CELL = 32
const BODY_RADIUS = 0.35

function gridKey(cx: number, cz: number): number {
  return ((cx + 4096) << 14) ^ (cz + 4096)
}

function nextRand(agent: GullAgent): number {
  let x = (agent.rng | 0) || 1
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  agent.rng = x
  return ((x >>> 0) % 100000) / 100000
}

function hashSeed(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
  return (x ^ (x >>> 16)) | 0 || 1
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2
  while (a < -Math.PI) a += Math.PI * 2
  return a
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * Math.min(1, Math.max(0, t))
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

export function stateToClip(state: GullState): GullClip {
  switch (state) {
    case 'flap': return 'Flap'
    case 'glide': return 'Glide'
    case 'approach': return 'Glide'
    case 'land': return 'Land'
    case 'idle': return 'Idle'
    case 'walk': return 'Walk'
    case 'preen': return 'Preen'
    case 'takeoff': return 'Takeoff'
    case 'flee': return 'Flap'
  }
}

function insertObstacle(grid: Map<number, number[]>, idx: number, box: ObstacleBox): void {
  const cx0 = Math.floor((box.x0 - 2) / GRID_CELL)
  const cx1 = Math.floor((box.x1 + 2) / GRID_CELL)
  const cz0 = Math.floor((box.z0 - 2) / GRID_CELL)
  const cz1 = Math.floor((box.z1 + 2) / GRID_CELL)
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cz = cz0; cz <= cz1; cz++) {
      const k = gridKey(cx, cz)
      let bucket = grid.get(k)
      if (!bucket) {
        bucket = []
        grid.set(k, bucket)
      }
      bucket.push(idx)
    }
  }
}

/** Check if point (x, y, z) with horizontal pad `rad` and vertical span [y, y + h] hits any obstacle. */
export function hitsObstacle(
  world: SeagullWorld,
  x: number,
  y: number,
  z: number,
  rad: number,
  height: number
): boolean {
  const cx0 = Math.floor((x - rad) / GRID_CELL)
  const cx1 = Math.floor((x + rad) / GRID_CELL)
  const cz0 = Math.floor((z - rad) / GRID_CELL)
  const cz1 = Math.floor((z + rad) / GRID_CELL)
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cz = cz0; cz <= cz1; cz++) {
      const bucket = world.grid.get(gridKey(cx, cz))
      if (!bucket) continue
      for (let i = 0; i < bucket.length; i++) {
        const b = world.obstacles[bucket[i]]
        if (
          x + rad > b.x0 && x - rad < b.x1 &&
          z + rad > b.z0 && z - rad < b.z1 &&
          y + height > b.y0 && y < b.y1
        ) {
          return true
        }
      }
    }
  }
  return false
}

/** Exact point-inside-obstacle check (used both for hard containment and headless tests). */
export function isPointInsideObstacle(
  world: SeagullWorld,
  x: number,
  y: number,
  z: number,
  margin = 0
): boolean {
  const cx = Math.floor(x / GRID_CELL)
  const cz = Math.floor(z / GRID_CELL)
  const bucket = world.grid.get(gridKey(cx, cz))
  if (!bucket) return false
  for (let i = 0; i < bucket.length; i++) {
    const b = world.obstacles[bucket[i]]
    if (
      x > b.x0 - margin && x < b.x1 + margin &&
      y > b.y0 - margin && y < b.y1 + margin &&
      z > b.z0 - margin && z < b.z1 + margin
    ) {
      return true
    }
  }
  return false
}

/**
 * Build obstacle AABBs and validated exposed top-surface landing spots from the level layout.
 * Never mutates the input layout.
 */
export function extractSeagullWorld(
  input: SeagullWorldInput,
  waterY: number,
  revealMinY: number
): SeagullWorld {
  const obstacles: ObstacleBox[] = []
  const grid = new Map<number, number[]>()
  const CELL = input.cellSize
  const TS = input.tileScale
  const ORIGIN = input.mazeOrigin
  const halfCell = CELL * 0.5
  const deckTopOff = 0.25 * TS
  const deckThick = 4.25 * TS

  let minX = Infinity, maxX = -Infinity
  let minZ = Infinity, maxZ = -Infinity
  let minY = Infinity, maxY = -Infinity

  const addObs = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    if (x1 <= x0 || y1 <= y0 || z1 <= z0) return
    const idx = obstacles.length
    const box: ObstacleBox = { x0, x1, y0, y1, z0, z1 }
    obstacles.push(box)
    insertObstacle(grid, idx, box)
    if (x0 < minX) minX = x0
    if (x1 > maxX) maxX = x1
    if (z0 < minZ) minZ = z0
    if (z1 > maxZ) maxZ = z1
    if (y0 < minY) minY = y0
    if (y1 > maxY) maxY = y1
  }

  // 1. Maze deck tiles
  const deckCenters: Array<{ x: number; y: number; z: number }> = []
  for (let i = 0; i < input.tiles.length; i++) {
    const t = input.tiles[i]
    const cx = t.x * CELL + ORIGIN + (t.lat ? halfCell : 0) + halfCell
    const cz = t.z * CELL + ORIGIN + (t.lat ? halfCell : 0) + halfCell
    const topY = t.y + deckTopOff
    addObs(cx - halfCell, cx + halfCell, topY - deckThick, topY, cz - halfCell, cz + halfCell)
    deckCenters.push({ x: cx, y: topY, z: cz })
  }

  // 2. City deck tiles
  const cityTiles = input.cityTiles ?? []
  for (let i = 0; i < cityTiles.length; i++) {
    const t = cityTiles[i]
    const cx = t.x * CELL + ORIGIN + (t.lat ? halfCell : 0) + halfCell
    const cz = t.z * CELL + ORIGIN + (t.lat ? halfCell : 0) + halfCell
    const topY = t.y + deckTopOff
    addObs(cx - halfCell, cx + halfCell, topY - deckThick, topY, cz - halfCell, cz + halfCell)
    deckCenters.push({ x: cx, y: topY, z: cz })
  }

  // 3. City roofs & tower caps
  const roofs = input.roofs ?? []
  for (let i = 0; i < roofs.length; i++) {
    const rf = roofs[i]
    const bot = typeof rf.bottomY === 'number' && Number.isFinite(rf.bottomY) ? rf.bottomY : rf.top - 6
    // Roofs are 1-cell squares centered at (rf.x, rf.z)
    addObs(rf.x - halfCell, rf.x + halfCell, bot, rf.top, rf.z - halfCell, rf.z + halfCell)
  }

  // 4. City walls (oriented thin slabs)
  const walls = input.walls ?? []
  const wallHalfLen = halfCell
  const wallHalfThick = Math.max(1.2, 0.45 * TS)
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i]
    const topY = w.y + deckTopOff
    const bot = typeof w.bottomY === 'number' && Number.isFinite(w.bottomY) ? w.bottomY : topY - 12
    const alongX = (w.r & 1) === 0
    const hx = alongX ? wallHalfLen : wallHalfThick
    const hz = alongX ? wallHalfThick : wallHalfLen
    addObs(w.x - hx, w.x + hx, bot, topY, w.z - hz, w.z + hz)
  }

  if (!Number.isFinite(minX)) {
    minX = 0; maxX = 256; minZ = 0; maxZ = 256; minY = 0; maxY = 120
  }

  const world: SeagullWorld = {
    obstacles,
    perches: [],
    grid,
    gridCellSize: GRID_CELL,
    minX,
    maxX,
    minZ,
    maxZ,
    minY,
    maxY,
    waterY,
    revealMinY,
    pools: input.pools ?? [],
    surfaceVisible: null,
    surfaceClear: null,
    renderedOnly: !!input.renderedOnly,
    perchGrid: new Map<number, number[]>(),
  }

  if (!input.renderedOnly) {
    // Pure simulation of layout data. The live client never uses this path.
    const all = [...input.tiles, ...cityTiles]
    for (let i = 0; i < all.length; i++) {
      const t = all[i]
      const r = ((t.r % 4) + 4) % 4
      const off = t.lat ? halfCell : 0
      const ro = input.rotOffset[r]
      const type = t.kind ?? t.type
      if (!ro || !type) continue
      const src = t.model ?? ('assets/models/tiles32_shortcol/tile32-' + type + '.glb')
      const a = r * Math.PI / 2
      addTilePerches(world, src, t.x * CELL + ORIGIN + off + ro[0], t.y,
        t.z * CELL + ORIGIN + off + ro[1], TS, Math.sin(a / 2), Math.cos(a / 2), -1, -1)
    }
  }
  return world
}

/** Create landing patches from a tile model's actual flat top and the renderer's transform. */
export function addTilePerches(
  world: SeagullWorld,
  src: string,
  x: number, y: number, z: number,
  scale: number, qy: number, qw: number,
  entity: number, parent: number
): void {
  const patches = TILE_MODELS.get(src)
  if (!patches || !(scale > 0)) return
  const c = 1 - 2 * qy * qy
  const sn = 2 * qy * qw
  // Only quarter-turn tile placements are supported.
  const cr = Math.round(c), sr = Math.round(sn)
  if (Math.abs(c - cr) > 0.001 || Math.abs(sn - sr) > 0.001) return
  for (let i = 0; i < patches.length; i++) {
    const q = patches[i]
    const ax = x + (cr * q[0] + sr * q[2]) * scale
    const az = z + (-sr * q[0] + cr * q[2]) * scale
    const bx = x + (cr * q[1] + sr * q[3]) * scale
    const bz = z + (-sr * q[1] + cr * q[3]) * scale
    const surface: SeagullSurface = {
      x0: Math.min(ax, bx), x1: Math.max(ax, bx),
      z0: Math.min(az, bz), z1: Math.max(az, bz),
      y: y + 0.25 * scale,
      entity, src, parent, ox: x, oy: y, oz: z, scale, qy, qw,
    }
    const m = PERCH_EDGE_MARGIN
    const x0 = surface.x0 + m, x1 = surface.x1 - m
    const z0 = surface.z0 + m, z1 = surface.z1 - m
    if (x1 <= x0 || z1 <= z0) continue

    // Spread candidate spots along each patch, including its middle.
    const count = Math.max(1, Math.min(3, Math.round(Math.max(x1 - x0, z1 - z0) / 24)))
    for (let j = 0; j < count; j++) {
      const f = (j + 0.5) / count
      const px = x1 - x0 > z1 - z0 ? surface.x0 + (surface.x1 - surface.x0) * f : (x0 + x1) / 2
      const pz = x1 - x0 > z1 - z0 ? (z0 + z1) / 2 : surface.z0 + (surface.z1 - surface.z0) * f
      const wx0 = Math.max(x0, px - 2.5), wx1 = Math.min(x1, px + 2.5)
      const wz0 = Math.max(z0, pz - 2.5), wz1 = Math.min(z1, pz + 2.5)
      let duplicate = false
      const dcx = Math.floor(px / 16), dcz = Math.floor(pz / 16)
      for (let dx = -1; dx <= 1 && !duplicate; dx++) {
        for (let dz = -1; dz <= 1 && !duplicate; dz++) {
          const bucket = world.perchGrid.get(gridKey(dcx + dx, dcz + dz))
          if (!bucket) continue
          for (let k = 0; k < bucket.length; k++) {
            const old = world.perches[bucket[k]]
            if (old.surface.entity === entity && Math.abs(old.y - surface.y) < 0.1 &&
                (old.x - px) * (old.x - px) + (old.z - pz) * (old.z - pz) < 49) {
              duplicate = true
              break
            }
          }
        }
      }
      if (duplicate) continue
      const perch: PerchSpot = {
        surface,
        walkX0: wx0, walkX1: wx1, walkZ0: wz0, walkZ1: wz1,
        blocked: false,
        x: px, y: surface.y, z: pz,
        radius: Math.min(2.5, px - wx0, wx1 - px, pz - wz0, wz1 - pz),
        kind: 'deck',
        claimedBy: -1,
      }
      // Exclude a patch if any of its walking area is covered by pool water.
      let pool = false
      for (let k = 0; k < world.pools.length; k++) {
        const w = world.pools[k]
        if (w.y >= perch.y - 0.01 &&
            wx1 >= w.x - Math.abs(w.sx) / 2 && wx0 <= w.x + Math.abs(w.sx) / 2 &&
            wz1 >= w.z - Math.abs(w.sz) / 2 && wz0 <= w.z + Math.abs(w.sz) / 2) {
          pool = true
          break
        }
      }
      if (pool) continue
      const key = gridKey(dcx, dcz)
      let bucket = world.perchGrid.get(key)
      if (!bucket) { bucket = []; world.perchGrid.set(key, bucket) }
      bucket.push(world.perches.length)
      world.perches.push(perch)
    }
  }
}

function dryPoint(world: SeagullWorld, x: number, y: number, z: number): boolean {
  if (y < world.waterY + 1.5) return false
  for (let i = 0; i < world.pools.length; i++) {
    const w = world.pools[i]
    if (w.y >= y - 0.01 && Math.abs(x - w.x) <= Math.abs(w.sx) / 2 &&
        Math.abs(z - w.z) <= Math.abs(w.sz) / 2) return false
  }
  return true
}

export function isGroundedGull(g: GullAgent): boolean {
  return g.state === 'land' || g.state === 'idle' || g.state === 'walk' || g.state === 'preen'
}

export function pointOnPerch(p: PerchSpot, x: number, z: number): boolean {
  const s = p.surface
  const m = PERCH_EDGE_MARGIN - 0.0001
  return !!s && x >= s.x0 + m && x <= s.x1 - m && z >= s.z0 + m && z <= s.z1 - m
}

/** True only while this perch has a visible, dry tile beneath it in the current act. */
export function isPerchAvailable(world: SeagullWorld, p: PerchSpot | null | undefined): p is PerchSpot {
  if (!p || !p.surface || p.blocked) return false
  const s = p.surface
  if (Math.abs(p.y - s.y) > 0.001 || !pointOnPerch(p, p.x, p.z)) return false
  if (!dryPoint(world, p.x, p.y, p.z)) return false
  if (world.surfaceVisible) return world.surfaceVisible(s)
  return !world.renderedOnly && p.y >= world.revealMinY
}

function perchClear(world: SeagullWorld, p: PerchSpot): boolean {
  if (world.surfaceClear) return world.surfaceClear(p)
  return !hitsObstacle(world, p.x, p.y + 0.12, p.z, 0.85, 3.4)
}

function selectablePerch(world: SeagullWorld, p: PerchSpot): boolean {
  return isPerchAvailable(world, p) && perchClear(world, p)
}

function abandonPerch(world: SeagullWorld, g: GullAgent): void {
  const grounded = isGroundedGull(g)
  releasePerch(world, g)
  if (g.landing) g.landing.active = false
  g.finalApproach = false
  if (!grounded) {
    // Continue forward out of an aborted approach instead of stopping in midair.
    g.state = 'flap'
    g.clip = 'Flap'
    g.stateTimer = 0
    g.stateDuration = 4
    g.orbitX = g.x
    g.orbitZ = g.z
    g.vy = Math.max(0.5, g.vy)
    if (Math.hypot(g.vx, g.vz) < 1) {
      g.vx = Math.sin(g.yaw) * 2
      g.vz = Math.cos(g.yaw) * 2
    }
    g.urgentAnim = true
    return
  }
  g.state = grounded ? 'takeoff' : 'flap'
  g.clip = grounded ? 'Takeoff' : 'Flap'
  g.stateTimer = 0
  g.stateDuration = grounded ? 0.85 : 4
  g.vx = 0
  g.vz = 0
  g.vy = 4.2
  g.pitch = 0
  g.bank = 0
  g.urgentAnim = true
}

/** Immediate guard, also run for distance-throttled and culled birds. */
export function enforceGullSupport(world: SeagullWorld, g: GullAgent): boolean {
  const grounded = isGroundedGull(g)
  if (!grounded && g.state !== 'approach') return false
  const p = g.perchIdx >= 0 ? world.perches[g.perchIdx] : null
  if (!isPerchAvailable(world, p) || p.claimedBy !== g.id ||
      (grounded && !pointOnPerch(p, g.x, g.z))) {
    abandonPerch(world, g)
    return true
  }
  if (grounded) g.y = p.surface.y
  return false
}

/** Update live water level & reveal floor. Flushes any perched or approaching gull whose tile is lost. */
export function updateWorldWater(world: SeagullWorld, flock: GullAgent[], waterY: number, revealMinY: number): void {
  world.waterY = waterY
  world.revealMinY = revealMinY
  for (let i = 0; i < flock.length; i++) enforceGullSupport(world, flock[i])
}

function releasePerch(world: SeagullWorld, g: GullAgent): void {
  g.finalApproach = false
  if (g.perchIdx >= 0 && g.perchIdx < world.perches.length) {
    if (world.perches[g.perchIdx].claimedBy === g.id) {
      world.perches[g.perchIdx].claimedBy = -1
    }
  }
  g.perchIdx = -1
}

/** Spawn a deterministic flock spread across exposed height layers. */
export function createFlock(world: SeagullWorld, seed: number, count: number): GullAgent[] {
  const flock: GullAgent[] = []
  const cfg = CONFIG.seagulls
  const cx = 0.5 * (world.minX + world.maxX)
  const cz = 0.5 * (world.minZ + world.maxZ)
  const spanX = Math.max(48, (world.maxX - world.minX) * 0.42)
  const spanZ = Math.max(48, (world.maxZ - world.minZ) * 0.42)

  // Compute altitude bands spanning exposed layers
  const lowAlt = Math.max(world.waterY + 14, world.minY + 14)
  const highAlt = Math.max(lowAlt + 28, world.maxY + 18)

  for (let i = 0; i < count; i++) {
    const agent: GullAgent = {
      id: i,
      state: 'glide',
      clip: 'Glide',
      x: cx,
      y: lowAlt,
      z: cz,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      bank: 0,
      scale: 1,
      stateTimer: 0,
      stateDuration: 6,
      layerY: lowAlt,
      circleDir: (i & 1) === 0 ? 1 : -1,
      orbitX: cx,
      orbitZ: cz,
      orbitRadius: 26,
      perchIdx: -1,
      walkTargetX: 0,
      walkTargetZ: 0,
      rng: hashSeed(seed * 131 + i * 977 + 17),
      urgentAnim: false,
    landing: createLandingPath(),
    }

    const frac = count > 1 ? i / (count - 1) : 0.5
    agent.layerY = lowAlt + frac * (highAlt - lowAlt)
    agent.scale = cfg.scaleMin + nextRand(agent) * (cfg.scaleMax - cfg.scaleMin)
    agent.orbitRadius = 22 + nextRand(agent) * 26

    // Start ~35% of the flock perched on real surfaces if available, rest gliding/flapping in the air
    const tryPerch = world.perches.length > 0 && i % 3 === 0
    if (tryPerch) {
      const startIdx = Math.floor(frac * world.perches.length) % world.perches.length
      let picked = -1
      for (let k = 0; k < world.perches.length; k++) {
        const idx = (startIdx + k) % world.perches.length
        const p = world.perches[idx]
        if (p.claimedBy === -1 && selectablePerch(world, p)) {
          picked = idx
          break
        }
      }
      if (picked >= 0) {
        const p = world.perches[picked]
        p.claimedBy = i
        agent.perchIdx = picked
        agent.x = p.x
        agent.y = p.y
        agent.z = p.z
        agent.yaw = nextRand(agent) * Math.PI * 2
        agent.state = i % 6 === 0 ? 'walk' : 'idle'
        agent.clip = stateToClip(agent.state)
        agent.stateDuration = 2.5 + nextRand(agent) * 4.5
        agent.walkTargetX = p.x
        agent.walkTargetZ = p.z
        agent.orbitX = p.x
        agent.orbitZ = p.z
        flock.push(agent)
        continue
      }
    }

    // Airborne spawn in clear sky above/around the level
    const ang = (i / Math.max(1, count)) * Math.PI * 2 + nextRand(agent) * 0.6
    let sx = cx + Math.cos(ang) * spanX * (0.35 + 0.6 * nextRand(agent))
    let sz = cz + Math.sin(ang) * spanZ * (0.35 + 0.6 * nextRand(agent))
    let sy = agent.layerY
    // Guarantee clear spawn point outside every obstacle
    for (let tries = 0; tries < 12; tries++) {
      if (!hitsObstacle(world, sx, sy - 0.5, sz, 1.5, 2.5)) break
      sy += 8
    }
    agent.x = sx
    agent.y = sy
    agent.z = sz
    agent.orbitX = sx
    agent.orbitZ = sz
    agent.yaw = ang + Math.PI * 0.5 * agent.circleDir
    agent.vx = Math.sin(agent.yaw) * cfg.glideSpeed
    agent.vz = Math.cos(agent.yaw) * cfg.glideSpeed
    agent.state = (i & 1) === 0 ? 'glide' : 'flap'
    agent.clip = stateToClip(agent.state)
    agent.stateDuration = 4 + nextRand(agent) * 7
    flock.push(agent)
  }

  return flock
}

const PICK_WIND: WindSample = { dirX: 1, dirZ: 0, angleRad: Math.PI / 2, speed: 0, gust: 0, strength: 0 }

function pickPerch(
  world: SeagullWorld,
  g: GullAgent,
  playerX: number,
  playerY: number,
  playerZ: number,
  hasPlayer: boolean,
  exclude = -1
): number {
  const n = world.perches.length
  if (n === 0) return -1
  const avoidSq = Math.pow(CONFIG.seagulls.fleeRadius + 6, 2)
  let best = -1
  let bestScore = Infinity
  // Bounded deterministic sampling; never scans the entire level.
  const samples = n < 40 ? n : 40
  const start = Math.floor(nextRand(g) * n)
  const wind = sampleWind(g.y, PICK_WIND)
  for (let s = 0; s < samples; s++) {
    const idx = (start + s * 7) % n
    if (idx === exclude) continue
    const p = world.perches[idx]
    if (p.claimedBy !== -1) continue
    const drop = g.y - p.y
    if (drop < 0.6 || drop > 65) continue
    if (!isPerchAvailable(world, p)) continue
    if (hasPlayer) {
      const pdx = p.x - playerX
      const pdy = p.y - playerY
      const pdz = p.z - playerZ
      if (pdx * pdx + pdy * pdy + pdz * pdz < avoidSq) continue
    }
    const dx = p.x - g.x
    const dz = p.z - g.z
    const dist = Math.sqrt(dx * dx + dz * dz)
    if (dist > 160) continue
    // Prefer a distant perch ahead, with room for a shallow glide into the wind.
    const required = Math.max(22, drop / 0.2309)
    const shortfall = Math.max(0, required - dist)
    const forward = dist > 0.01 ? (dx * Math.sin(g.yaw) + dz * Math.cos(g.yaw)) / dist : 0
    const upwind = dist > 0.01 ? -(dx * wind.dirX + dz * wind.dirZ) / dist : 0
    const score = dist * 0.65 + shortfall * 2.0 + drop * 0.8 +
      (1 - forward) * 12 + (1 - upwind) * 18 + (dist < 20 ? 80 : 0)
    if (score < bestScore && perchClear(world, p)) {
      bestScore = score
      best = idx
    }
  }
  return best
}

function pushOutOfObstacles(world: SeagullWorld, g: GullAgent): void {
  const rad = BODY_RADIUS
  const cx0 = Math.floor((g.x - rad) / GRID_CELL)
  const cx1 = Math.floor((g.x + rad) / GRID_CELL)
  const cz0 = Math.floor((g.z - rad) / GRID_CELL)
  const cz1 = Math.floor((g.z + rad) / GRID_CELL)
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cz = cz0; cz <= cz1; cz++) {
      const bucket = world.grid.get(gridKey(cx, cz))
      if (!bucket) continue
      for (let i = 0; i < bucket.length; i++) {
        const b = world.obstacles[bucket[i]]
        const x0 = b.x0 - rad, x1 = b.x1 + rad
        const y0 = b.y0 - rad, y1 = b.y1 + rad
        const z0 = b.z0 - rad, z1 = b.z1 + rad
        if (g.x > x0 && g.x < x1 && g.y > y0 && g.y < y1 && g.z > z0 && g.z < z1) {
          const dLeft = g.x - x0
          const dRight = x1 - g.x
          const dDown = g.y - y0
          const dUp = y1 - g.y
          const dBack = g.z - z0
          const dFront = z1 - g.z
          // Prefer escaping upward over top surfaces if close
          if (dUp <= 2.2 && dUp <= dLeft + 0.8 && dUp <= dRight + 0.8 && dUp <= dBack + 0.8 && dUp <= dFront + 0.8) {
            g.y = y1 + 0.08
            if (g.vy < 1.5) g.vy = 2.0
          } else {
            let minD = dUp
            let axis = 0 // 0:+y, 1:-y, 2:-x, 3:+x, 4:-z, 5:+z
            if (dDown < minD) { minD = dDown; axis = 1 }
            if (dLeft < minD) { minD = dLeft; axis = 2 }
            if (dRight < minD) { minD = dRight; axis = 3 }
            if (dBack < minD) { minD = dBack; axis = 4 }
            if (dFront < minD) { minD = dFront; axis = 5 }
            if (axis === 0) { g.y = y1 + 0.08; if (g.vy < 0) g.vy = 1.5 }
            else if (axis === 1) { g.y = y0 - 0.08; if (g.vy > 0) g.vy = -1.0 }
            else if (axis === 2) { g.x = x0 - 0.08; if (g.vx > 0) g.vx = -g.vx * 0.7 }
            else if (axis === 3) { g.x = x1 + 0.08; if (g.vx < 0) g.vx = -g.vx * 0.7 }
            else if (axis === 4) { g.z = z0 - 0.08; if (g.vz > 0) g.vz = -g.vz * 0.7 }
            else { g.z = z1 + 0.08; if (g.vz < 0) g.vz = -g.vz * 0.7 }
          }
        }
      }
    }
  }
}

const WIND_SCRATCH: WindSample = { dirX: 1, dirZ: 0, angleRad: 0, speed: 0, gust: 0, strength: 0 }

// ── Planned shallow glide landings ──────────────────────────────────────────
const LAND_SAMPLES = 96
const LAND_MAX_SLOPE = Math.tan(14.7 * Math.PI / 180)
const LAND_MIN_SLOPE = Math.tan(8 * Math.PI / 180)
const LAND_TOUCH_SPEED = 1.4
const DUBINS_WORDS = ['LSL', 'RSR', 'LSR', 'RSL', 'RLR', 'LRL']
const LAND_HEADING_OFFSETS = [0, 0.52, -0.52, 1.05, -1.05]

export interface LandingPath {
  active: boolean
  perch: number
  sx: number; sy: number; sz: number
  yaw: number
  tx: number; ty: number; tz: number
  finalYaw: number
  radius: number
  types: Int8Array
  lengths: Float64Array
  total: number
  descentStart: number
  entry: number
  flareDistance: number
  slope: number
  vertical: Float64Array
  progress: number
  cruise: number
  slowDistance: number
  loops: number
  flareStart: number
  checkTimer: number
  lastX: number; lastY: number; lastZ: number
}

export interface LandingSample {
  x: number; y: number; z: number
  yaw: number
  slope: number
}

function createLandingPath(): LandingPath {
  return {
    active: false, perch: -1,
    sx: 0, sy: 0, sz: 0, yaw: 0,
    tx: 0, ty: 0, tz: 0, finalYaw: 0, radius: 12,
    types: new Int8Array(4), lengths: new Float64Array(4),
    total: 0, descentStart: 0, entry: 5, flareDistance: 5,
    slope: 0, vertical: new Float64Array(LAND_SAMPLES + 1),
    progress: 0, cruise: 8, slowDistance: 20, loops: 0, flareStart: 3, checkTimer: 0,
    lastX: 0, lastY: 0, lastZ: 0,
  }
}

const LAND_CANDIDATE = createLandingPath()
const LAND_POINT: LandingSample = { x: 0, y: 0, z: 0, yaw: 0, slope: 0 }
const DUB = new Float64Array(18)
const DUB_SCORE = new Float64Array(6)
const DUB_OK = new Uint8Array(6)
const DUB_LOOPS = new Uint8Array(6)
const TAU = Math.PI * 2

function smooth01(v: number): number {
  const u = clamp(v, 0, 1)
  return u * u * (3 - 2 * u)
}
function mod2pi(v: number): number {
  const r = v % TAU
  return r < 0 ? r + TAU : r
}
function copyLandingPath(from: LandingPath, to: LandingPath): void {
  to.active = from.active; to.perch = from.perch
  to.sx = from.sx; to.sy = from.sy; to.sz = from.sz; to.yaw = from.yaw
  to.tx = from.tx; to.ty = from.ty; to.tz = from.tz
  to.finalYaw = from.finalYaw; to.radius = from.radius
  to.types.set(from.types); to.lengths.set(from.lengths)
  to.total = from.total; to.descentStart = from.descentStart
  to.entry = from.entry; to.flareDistance = from.flareDistance
  to.slope = from.slope; to.vertical.set(from.vertical)
  to.progress = from.progress; to.cruise = from.cruise
  to.slowDistance = from.slowDistance; to.loops = from.loops; to.flareStart = from.flareStart
  to.checkTimer = from.checkTimer
  to.lastX = from.lastX; to.lastY = from.lastY; to.lastZ = from.lastZ
}

function dubSet(i: number, t: number, p: number, q: number): void {
  DUB[i * 3] = t
  DUB[i * 3 + 1] = p
  DUB[i * 3 + 2] = q
  DUB_OK[i] = t >= 0 && p >= 0 && q >= 0 && Number.isFinite(t + p + q) ? 1 : 0
}
function dubCsc(i: number, p2: number, t: number, q: number): void {
  if (p2 < -1e-8) { DUB_OK[i] = 0; return }
  dubSet(i, t, Math.sqrt(Math.max(0, p2)), q)
}

/** Forward curves with bounded turning radius, connecting two positions and headings. */
function solveDubins(path: LandingPath, gx: number, gz: number, endYaw: number): void {
  DUB_OK.fill(0)
  const R = path.radius
  const dx = gz - path.sz, dy = gx - path.sx
  const D = Math.hypot(dx, dy), d = D / R
  const th = D > 1e-9 ? Math.atan2(dy, dx) : 0
  const al = mod2pi(path.yaw - th), be = mod2pi(endYaw - th)
  const sa = Math.sin(al), ca = Math.cos(al), sb = Math.sin(be), cb = Math.cos(be)
  const cm = Math.cos(al - be), cp = cm
  let p2: number, p: number, tmp: number, t: number

  p2 = 2 + d * d - 2 * cm + 2 * d * (sa - sb)
  tmp = Math.atan2(cb - ca, d + sa - sb)
  dubCsc(0, p2, mod2pi(-al + tmp), mod2pi(be - tmp))

  p2 = 2 + d * d - 2 * cm + 2 * d * (sb - sa)
  tmp = Math.atan2(ca - cb, d - sa + sb)
  dubCsc(1, p2, mod2pi(al - tmp), mod2pi(-be + tmp))

  p2 = -2 + d * d + 2 * cp + 2 * d * (sa + sb)
  if (p2 >= -1e-8) {
    p = Math.sqrt(Math.max(0, p2))
    tmp = Math.atan2(-ca - cb, d + sa + sb) - Math.atan2(-2, p)
    dubCsc(2, p2, mod2pi(-al + tmp), mod2pi(-be + tmp))
  }

  p2 = -2 + d * d + 2 * cp - 2 * d * (sa + sb)
  if (p2 >= -1e-8) {
    p = Math.sqrt(Math.max(0, p2))
    tmp = Math.atan2(ca + cb, d - sa - sb) - Math.atan2(2, p)
    dubCsc(3, p2, mod2pi(al - tmp), mod2pi(be - tmp))
  }

  tmp = (6 - d * d + 2 * cp + 2 * d * (sa - sb)) / 8
  if (Math.abs(tmp) <= 1) {
    p = mod2pi(TAU - Math.acos(tmp))
    t = mod2pi(al - Math.atan2(ca - cb, d - sa + sb) + p / 2)
    dubSet(4, t, p, mod2pi(al - be - t + p))
  }
  tmp = (6 - d * d + 2 * cp + 2 * d * (-sa + sb)) / 8
  if (Math.abs(tmp) <= 1) {
    p = mod2pi(TAU - Math.acos(tmp))
    t = mod2pi(-al - Math.atan2(ca - cb, d + sa - sb) + p / 2)
    dubSet(5, t, p, mod2pi(be - al - t + p))
  }
}

function buildLandingVertical(path: LandingPath, start: number): number {
  path.descentStart = start
  const h = path.sy - path.ty
  path.vertical[0] = 0
  let prev = 0
  for (let i = 0; i <= LAND_SAMPLES; i++) {
    const s = path.total * i / LAND_SAMPLES
    let w = 0
    if (s >= start) {
      w = smooth01((s - start) / path.entry)
      const r = path.total - s
      if (r < path.flareDistance) w *= 0.4 + 0.6 * smooth01(r / path.flareDistance)
    }
    if (i > 0) path.vertical[i] = path.vertical[i - 1] + (prev + w) * 0.5 * path.total / LAND_SAMPLES
    prev = w
  }
  return h / Math.max(1e-6, path.vertical[LAND_SAMPLES])
}

function setLandingVertical(path: LandingPath): boolean {
  const h = path.sy - path.ty
  if (h < 0.15) return false
  path.flareDistance = Math.min(5.5, path.total * 0.22)
  path.entry = Math.min(6, Math.max(2, path.total * 0.08))
  let slope = buildLandingVertical(path, 0)
  if (slope > LAND_MAX_SLOPE) return false

  // If the perch is far away, hold height first and then make a steady 8–15° descent.
  // Very small height differences are spread over the whole approach instead.
  if (slope < LAND_MIN_SLOPE && h >= 1.5) {
    let start = 0
    const desired = Math.tan(10.5 * Math.PI / 180)
    let descending = h / desired + path.entry * 0.5 + path.flareDistance * 0.3
    for (let i = 0; i < 5; i++) {
      start = Math.max(0, path.total - descending)
      slope = buildLandingVertical(path, start)
      if (Math.abs(slope - desired) < 0.012) break
      descending = Math.min(path.total, Math.max(path.flareDistance + path.entry, descending * slope / desired))
    }
  }
  if (slope > LAND_MAX_SLOPE) return false
  path.slope = slope
  const integral = path.vertical[LAND_SAMPLES]
  for (let i = 0; i <= LAND_SAMPLES; i++) path.vertical[i] /= integral
  return true
}

/** Read a point along a planned landing. Reuses the supplied output object. */
export function sampleLandingPath(path: LandingPath, distance: number, out: LandingSample): LandingSample {
  const s = clamp(distance, 0, path.total)
  if (s >= path.total - 1e-9) {
    out.x = path.tx; out.y = path.ty; out.z = path.tz
    out.yaw = path.finalYaw
  } else {
    let x = path.sx, z = path.sz, h = path.yaw
    let left = s
    for (let i = 0; i < 4; i++) {
      const len = path.lengths[i]
      const l = Math.min(left, len)
      const k = path.types[i]
      if (l > 0) {
        if (k === 0) {
          x += Math.sin(h) * l
          z += Math.cos(h) * l
        } else {
          const nh = h + k * l / path.radius
          x -= path.radius / k * (Math.cos(nh) - Math.cos(h))
          z += path.radius / k * (Math.sin(nh) - Math.sin(h))
          h = nh
        }
      }
      left -= l
      if (left <= 1e-9) break
    }
    out.x = x; out.z = z
    out.yaw = mod2pi(h + Math.PI) - Math.PI
    const f = s / path.total * LAND_SAMPLES
    const i = Math.min(LAND_SAMPLES - 1, Math.floor(f))
    const u = f - i
    const v = path.vertical[i] + (path.vertical[i + 1] - path.vertical[i]) * u
    out.y = path.sy + (path.ty - path.sy) * v
  }
  let w = 0
  if (s >= path.descentStart) {
    w = smooth01((s - path.descentStart) / path.entry)
    const r = path.total - s
    if (r < path.flareDistance) w *= 0.4 + 0.6 * smooth01(r / path.flareDistance)
  }
  out.slope = path.slope * w
  return out
}

export function landingHorizontalSpeed(path: LandingPath, distance: number): number {
  const remaining = Math.max(0, path.total - distance)
  const q = clamp(remaining / path.slowDistance, 0, 1)
  // Constant cruising speed, followed by a monotonic slowdown into the flare.
  const end = Math.min(LAND_TOUCH_SPEED, path.cruise)
  return end + (path.cruise - end) * q * (2 - q)
}

/** Advance along the same speed profile in both the brain and the renderer. */
export function advanceLanding(path: LandingPath, distance: number, dt: number): number {
  let s = distance
  let left = dt
  while (left > 1e-9 && s < path.total) {
    const h = Math.min(left, 0.05)
    const v0 = landingHorizontalSpeed(path, s)
    const mid = landingHorizontalSpeed(path, s + v0 * h * 0.5)
    s += mid * h
    left -= h
  }
  return Math.min(path.total, s)
}

function landingSegmentClear(world: SeagullWorld, ax: number, ay: number, az: number,
  bx: number, by: number, bz: number, remaining: number): boolean {
  if (by < world.waterY + 0.7) return false
  const margin = CONFIG.seagulls.obstacleMargin
  const rad = remaining < 4 ? 0.5 : Math.min(margin, 1.35)
  if (hitsObstacle(world, bx, by + 0.025, bz, rad, 0.9)) return false
  if (world.flightClear && !world.flightClear(ax, ay + 0.12, az, bx, by + 0.12, bz)) return false
  return true
}

function checkLandingPath(world: SeagullWorld, path: LandingPath, from: number, to: number, spacing: number): boolean {
  const n = Math.max(1, Math.ceil((to - from) / spacing))
  sampleLandingPath(path, from, LAND_POINT)
  let ax = LAND_POINT.x, ay = LAND_POINT.y, az = LAND_POINT.z
  for (let i = 1; i <= n; i++) {
    const s = from + (to - from) * i / n
    sampleLandingPath(path, s, LAND_POINT)
    if (!landingSegmentClear(world, ax, ay, az, LAND_POINT.x, LAND_POINT.y, LAND_POINT.z, path.total - s)) return false
    ax = LAND_POINT.x; ay = LAND_POINT.y; az = LAND_POINT.z
  }
  return true
}

function intoWindYaw(): number {
  // sampleWind uses the current wind field; its horizontal direction is downwind.
  return Math.atan2(-LAND_WIND.dirX, -LAND_WIND.dirZ)
}
const LAND_WIND: WindSample = { dirX: 1, dirZ: 0, angleRad: Math.PI / 2, speed: 0, gust: 0, strength: 0 }

function findLandingPath(world: SeagullWorld, g: GullAgent, perchIdx: number, out: LandingPath, budget: number): boolean {
  const p = world.perches[perchIdx]
  if (!p || !isPerchAvailable(world, p) || !perchClear(world, p)) return false
  const h = g.y - p.surface.y
  if (h < 0.15) return false
  const wind = sampleWind(p.y, LAND_WIND)
  const baseYaw = wind.speed > 0.01 ? intoWindYaw() : Math.atan2(p.x - g.x, p.z - g.z)
  const c = LAND_CANDIDATE
  let checks = 0

  for (let heading = 0; heading < LAND_HEADING_OFFSETS.length; heading++) {
    const endYaw = wrapAngle(baseYaw + LAND_HEADING_OFFSETS[heading])
    for (let radiusIdx = 0; radiusIdx < 2; radiusIdx++) {
      const R = radiusIdx === 0 ? 13 : 19
      const final = 6
      c.active = true
      c.perch = perchIdx
      c.sx = g.x; c.sy = g.y; c.sz = g.z; c.yaw = g.yaw
      c.tx = p.x; c.ty = p.surface.y; c.tz = p.z
      c.finalYaw = endYaw
      c.radius = R
      solveDubins(c, p.x - Math.sin(endYaw) * final, p.z - Math.cos(endYaw) * final, endYaw)

      for (let i = 0; i < 6; i++) {
        DUB_SCORE[i] = Infinity
        if (!DUB_OK[i]) continue
        const len = (DUB[i * 3] + DUB[i * 3 + 1] + DUB[i * 3 + 2]) * R + final
        const required = Math.max(18, h / Math.tan(13.7 * Math.PI / 180) + 6)
        const circumference = TAU * R
        const loops = len < required ? Math.ceil((required - len) / circumference) : 0
        const total = len + loops * circumference
        if (loops > 4 || total > 650) continue
        DUB_LOOPS[i] = loops
        DUB_SCORE[i] = total + loops * 8
      }

      // Check only the most promising paths; keep planning bounded.
      const perSet = heading === 0 ? 2 : 1
      for (let tries = 0; tries < perSet && checks < budget; tries++) {
        let best = -1
        for (let i = 0; i < 6; i++) {
          if (DUB_SCORE[i] < Infinity && (best < 0 || DUB_SCORE[i] < DUB_SCORE[best])) best = i
        }
        if (best < 0) break
        DUB_SCORE[best] = Infinity
        const word = DUBINS_WORDS[best]
        for (let j = 0; j < 3; j++) {
          const ch = word.charCodeAt(j)
          c.types[j] = ch === 76 ? 1 : ch === 82 ? -1 : 0
          c.lengths[j] = DUB[best * 3 + j] * R
        }
        c.types[3] = 0
        c.lengths[3] = final
        c.loops = DUB_LOOPS[best]
        if (c.loops > 0) {
          // Circle near the beginning, then continue into the final approach.
          c.lengths[0] += c.loops * TAU * R
        }
        c.total = c.lengths[0] + c.lengths[1] + c.lengths[2] + c.lengths[3]
        if (!setLandingVertical(c)) continue
        checks++
        if (!checkLandingPath(world, c, 0, c.total, 3.5)) continue

        const current = Math.hypot(g.vx, g.vz)
        c.cruise = current > 2
          ? Math.max(3.5, Math.min(current, Math.max(7, CONFIG.seagulls.glideSpeed)))
          : 6.5
        c.slowDistance = Math.min(c.total, Math.max(12, Math.min(20, c.total * 0.4)))
        // Start the flare about 1.3 seconds before touchdown.
        let flareFrom = c.total
        for (let i = 0; i < 26; i++) {
          const v = landingHorizontalSpeed(c, flareFrom)
          flareFrom -= landingHorizontalSpeed(c, flareFrom - v * 0.025) * 0.05
        }
        c.flareStart = Math.max(0.5, c.total - Math.max(0, flareFrom))
        c.progress = 0
        c.checkTimer = 0
        c.lastX = g.x; c.lastY = g.y; c.lastZ = g.z
        copyLandingPath(c, out)
        return true
      }
      if (checks >= budget) return false
    }
  }
  return false
}

function leaveApproach(world: SeagullWorld, g: GullAgent): void {
  releasePerch(world, g)
  if (g.landing) g.landing.active = false
  g.state = 'glide'
  g.clip = 'Glide'
  g.stateTimer = 0
  g.stateDuration = 3.5
  g.orbitRadius = Math.max(12, g.orbitRadius)
  g.orbitX = g.x + Math.cos(g.yaw) * g.orbitRadius * g.circleDir
  g.orbitZ = g.z - Math.sin(g.yaw) * g.orbitRadius * g.circleDir
}

function smoothLandingAngle(current: number, target: number, rate: number, dt: number, response: number): number {
  const diff = wrapAngle(target - current)
  const change = diff * (1 - Math.exp(-dt * response))
  const max = rate * dt
  return current + clamp(change, -max, max)
}

function stepLandingApproach(world: SeagullWorld, g: GullAgent, cdt: number,
  playerX: number, playerY: number, playerZ: number, hasPlayer: boolean): void {
  const cfg = CONFIG.seagulls
  let p = g.perchIdx >= 0 ? world.perches[g.perchIdx] : null
  if (!p || p.y < world.waterY + 1.5) {
    leaveApproach(world, g)
    return
  }
  if (hasPlayer) {
    const pdx = p.x - playerX, pdy = p.y - playerY, pdz = p.z - playerZ
    const abortR = cfg.fleeRadius + 2.5
    if (pdx * pdx + pdy * pdy + pdz * pdz < abortR * abortR) {
      leaveApproach(world, g)
      g.state = 'flap'
      g.clip = 'Flap'
      g.stateDuration = 4.5
      g.vy = Math.max(g.vy, 1.2)
      return
    }
  }

  if (!g.landing) g.landing = createLandingPath()
  const path = g.landing
  const moved = Math.abs(g.x - path.lastX) > 0.001 || Math.abs(g.y - path.lastY) > 0.001 ||
    Math.abs(g.z - path.lastZ) > 0.001
  let replan = !path.active || path.perch !== g.perchIdx || moved ||
    Math.abs(path.ty - p.surface.y) > 0.001 || Math.abs(path.tx - p.x) > 0.001 || Math.abs(path.tz - p.z) > 0.001

  path.checkTimer += cdt
  if (!replan && path.checkTimer >= 1) {
    path.checkTimer = 0
    if (!checkLandingPath(world, path, path.progress, Math.min(path.total, path.progress + 14), 3.5)) replan = true
  }

  if (replan) {
    let found = findLandingPath(world, g, g.perchIdx, path, 6)
    if (!found) {
      const rejected = g.perchIdx
      releasePerch(world, g)
      const other = pickPerch(world, g, playerX, playerY, playerZ, hasPlayer, rejected)
      if (other >= 0) {
        found = findLandingPath(world, g, other, path, 5)
        if (found) {
          g.perchIdx = other
          world.perches[other].claimedBy = g.id
        }
      }
    }
    if (!found) {
      path.active = false
      leaveApproach(world, g)
      return
    }
    p = world.perches[g.perchIdx]
    g.finalApproach = false
  }

  if (g.stateTimer > Math.max(30, path.total / 3 + 15)) {
    leaveApproach(world, g)
    return
  }

  const next = advanceLanding(path, path.progress, cdt)
  sampleLandingPath(path, next, LAND_POINT)
  const beforeX = g.x, beforeY = g.y, beforeZ = g.z
  const remaining = path.total - next

  if (remaining <= 1e-7) {
    if (!isPerchAvailable(world, p) || !perchClear(world, p) ||
        !pointOnPerch(p, p.x, p.z) || !dryPoint(world, p.x, p.surface.y, p.z)) {
      abandonPerch(world, g)
      return
    }
    g.x = p.x
    g.y = p.surface.y
    g.z = p.z
    g.vx = 0; g.vy = 0; g.vz = 0
    path.progress = path.total
    path.active = false
    g.finalApproach = false
    g.state = 'land'
    g.clip = 'Land'
    g.stateTimer = 0
    g.stateDuration = 0.7
    return
  }

  g.x = LAND_POINT.x
  g.y = LAND_POINT.y
  g.z = LAND_POINT.z
  path.progress = next
  path.lastX = g.x; path.lastY = g.y; path.lastZ = g.z
  g.vx = (g.x - beforeX) / cdt
  g.vy = (g.y - beforeY) / cdt
  g.vz = (g.z - beforeZ) / cdt

  const prevYaw = g.yaw
  // The planned curve itself has a continuous tangent and a limited turn radius.
  let yawChange = wrapAngle(LAND_POINT.yaw - g.yaw)
  const maxYaw = 2.2 * cdt
  yawChange = clamp(yawChange, -maxYaw, maxYaw)
  g.yaw = wrapAngle(g.yaw + yawChange)
  const yawRate = wrapAngle(g.yaw - prevYaw) / cdt

  const flaring = remaining <= path.flareStart
  g.finalApproach = flaring
  g.clip = flaring ? 'Land' : 'Glide'
  const glidePitch = Math.atan(LAND_POINT.slope)
  let targetPitch = glidePitch
  let targetBank = clamp(-yawRate * 0.42, -0.55, 0.55)
  if (flaring) {
    const f = smooth01(1 - remaining / path.flareStart)
    targetPitch = glidePitch + (-0.24 - glidePitch) * smooth01(f * 1.6)
    targetBank *= 1 - f
  } else if (remaining < path.slowDistance) {
    targetBank *= 0.35 + 0.65 * smooth01(remaining / path.slowDistance)
  }
  g.pitch = smoothLandingAngle(g.pitch, targetPitch, 1.5, cdt, 5.5)
  g.bank = smoothLandingAngle(g.bank, targetBank, 1.5, cdt, 4)
}

/**
 * Advance one seagull by `dt` seconds. Zero heap allocations.
 */
export function stepGull(
  world: SeagullWorld,
  g: GullAgent,
  dt: number,
  playerX: number,
  playerY: number,
  playerZ: number,
  hasPlayer: boolean
): void {
  const cfg = CONFIG.seagulls
  const cdt = dt > 0.2 ? 0.2 : dt <= 0 ? 0.016 : dt
  g.stateTimer += cdt
  g.urgentAnim = false

  const wind = sampleWind(g.y, WIND_SCRATCH)

  // Distance to player
  let pDistSq = Infinity
  let awayX = 0
  let awayZ = 1
  if (hasPlayer) {
    const dx = g.x - playerX
    const dy = g.y - playerY
    const dz = g.z - playerZ
    pDistSq = dx * dx + dy * dy + dz * dz
    const hLen = Math.sqrt(dx * dx + dz * dz)
    if (hLen > 0.01) {
      awayX = dx / hLen
      awayZ = dz / hLen
    }
  }

  if (enforceGullSupport(world, g)) return

  const isGrounded = g.state === 'idle' || g.state === 'walk' || g.state === 'preen' || g.state === 'land'

  // ── Immediate FLEE trigger for grounded birds when player comes close ──
  if (isGrounded && hasPlayer && pDistSq <= cfg.fleeRadius * cfg.fleeRadius) {
    releasePerch(world, g)
    g.state = 'flee'
    g.clip = 'Flap'
    g.stateTimer = 0
    g.stateDuration = 1.5 + nextRand(g) * 0.8
    // Launch away from player, biased slightly downwind for natural escape
    const fx = awayX * 0.82 + wind.dirX * 0.18
    const fz = awayZ * 0.82 + wind.dirZ * 0.18
    const fl = Math.sqrt(fx * fx + fz * fz) || 1
    g.vx = (fx / fl) * cfg.fleeSpeed
    g.vz = (fz / fl) * cfg.fleeSpeed
    g.vy = 5.2
    g.yaw = Math.atan2(g.vx, g.vz)
    g.pitch = -0.35
    g.bank = 0
    g.urgentAnim = true
  }

  // ── Grounded states: idle, walk, preen ──
  if (g.state === 'idle' || g.state === 'walk' || g.state === 'preen') {
    const p = g.perchIdx >= 0 ? world.perches[g.perchIdx] : null
    if (!p) {
      g.state = 'takeoff'
      g.clip = 'Takeoff'
      g.stateTimer = 0
      g.stateDuration = 0.85
      return
    }
    g.y = p.surface.y
    g.x = clamp(g.x, p.walkX0, p.walkX1)
    g.z = clamp(g.z, p.walkZ0, p.walkZ1)
    g.vx = 0
    g.vy = 0
    g.vz = 0
    g.pitch = smoothLandingAngle(g.pitch, 0, 1.2, cdt, 5)
    g.bank = smoothLandingAngle(g.bank, 0, 1.2, cdt, 5)

    if (g.state === 'walk') {
      const dx = g.walkTargetX - g.x
      const dz = g.walkTargetZ - g.z
      const dist = Math.sqrt(dx * dx + dz * dz)
      if (dist > 0.12) {
        const step = Math.min(dist, cfg.walkSpeed * cdt)
        const nx = clamp(g.x + (dx / dist) * step, p.walkX0, p.walkX1)
        const nz = clamp(g.z + (dz / dist) * step, p.walkZ0, p.walkZ1)
        // The whole walking rectangle is inside one flat patch of this tile.
        if (pointOnPerch(p, nx, nz) && dryPoint(world, nx, p.surface.y, nz)) {
          g.x = nx
          g.z = nz
          g.y = p.surface.y
          g.yaw = lerpAngle(g.yaw, Math.atan2(dx, dz), cdt * 7)
          if (nx === p.walkX0 || nx === p.walkX1 || nz === p.walkZ0 || nz === p.walkZ1) {
            g.stateTimer = g.stateDuration
          }
        } else {
          g.stateTimer = g.stateDuration
        }
      } else {
        g.stateTimer = g.stateDuration
      }
    }

    if (g.stateTimer >= g.stateDuration) {
      const roll = nextRand(g)
      if (g.state === 'idle') {
        if (roll < 0.42 && p.radius >= 0.7) {
          // Pick a walk target on this perch
          const a = nextRand(g) * Math.PI * 2
          const r = (0.35 + 0.55 * nextRand(g)) * p.radius
          g.walkTargetX = clamp(p.x + Math.cos(a) * r, p.walkX0, p.walkX1)
          g.walkTargetZ = clamp(p.z + Math.sin(a) * r, p.walkZ0, p.walkZ1)
          g.state = 'walk'
          g.clip = 'Walk'
          g.stateTimer = 0
          g.stateDuration = 1.6 + nextRand(g) * 2.4
        } else if (roll < 0.65) {
          g.state = 'preen'
          g.clip = 'Preen'
          g.stateTimer = 0
          g.stateDuration = 1.6 + nextRand(g) * 1.2
        } else {
          releasePerch(world, g)
          g.state = 'takeoff'
          g.clip = 'Takeoff'
          g.stateTimer = 0
          g.stateDuration = 0.85
          g.vy = 3.8
          g.vx = Math.sin(g.yaw) * 4.5
          g.vz = Math.cos(g.yaw) * 4.5
        }
      } else if (g.state === 'walk' || g.state === 'preen') {
        if (roll < 0.55) {
          g.state = 'idle'
          g.clip = 'Idle'
          g.stateTimer = 0
          g.stateDuration = 2.0 + nextRand(g) * 3.8
        } else {
          releasePerch(world, g)
          g.state = 'takeoff'
          g.clip = 'Takeoff'
          g.stateTimer = 0
          g.stateDuration = 0.85
          g.vy = 3.8
          g.vx = Math.sin(g.yaw) * 4.5
          g.vz = Math.cos(g.yaw) * 4.5
        }
      }
    }
    return
  }

  // ── Settle on the tile after the airborne flare ──
  if (g.state === 'land') {
    const p = world.perches[g.perchIdx]
    g.x = p.x
    g.y = p.surface.y
    g.z = p.z
    g.vx = 0
    g.vy = 0
    g.vz = 0
    g.pitch = smoothLandingAngle(g.pitch, 0, 1.2, cdt, 5)
    g.bank = smoothLandingAngle(g.bank, 0, 1.2, cdt, 5)
    if (g.stateTimer >= g.stateDuration) {
      g.state = 'idle'
      g.clip = 'Idle'
      g.stateTimer = 0
      g.stateDuration = 2.2 + nextRand(g) * 4.0
    }
    return
  }

  // ── Takeoff / Flee climb ──
  if (g.state === 'takeoff' || g.state === 'flee') {
    const speed = g.state === 'flee' ? cfg.fleeSpeed : cfg.flapSpeed
    // Keep climbing and accelerating horizontally
    const hLen = Math.sqrt(g.vx * g.vx + g.vz * g.vz) || 1
    let dirX = g.vx / hLen
    let dirZ = g.vz / hLen
    if (g.state === 'flee' && hasPlayer) {
      dirX = dirX * 0.7 + awayX * 0.3
      dirZ = dirZ * 0.7 + awayZ * 0.3
      const dl = Math.sqrt(dirX * dirX + dirZ * dirZ) || 1
      dirX /= dl
      dirZ /= dl
    }
    // Check obstacle ahead while climbing
    if (hitsObstacle(world, g.x + dirX * 4.0, g.y + 0.5, g.z + dirZ * 4.0, cfg.obstacleMargin, 1.8)) {
      // Veer right & climb steeper
      const rx = dirZ
      const rz = -dirX
      dirX = rx
      dirZ = rz
      g.vy = Math.max(g.vy, 5.5)
    }
    g.vx += (dirX * speed - g.vx) * Math.min(1, cdt * 4)
    g.vz += (dirZ * speed - g.vz) * Math.min(1, cdt * 4)
    g.vy += ((g.state === 'flee' ? 4.2 : 3.2) - g.vy) * Math.min(1, cdt * 3)

    g.x += g.vx * cdt
    g.y += g.vy * cdt
    g.z += g.vz * cdt
    pushOutOfObstacles(world, g)

    g.yaw = lerpAngle(g.yaw, Math.atan2(g.vx, g.vz), cdt * 6)
    g.pitch = clamp(-Math.atan2(g.vy, speed), -0.45, 0.25)
    g.bank *= Math.max(0, 1 - cdt * 4)

    if (g.stateTimer >= g.stateDuration) {
      g.orbitX = g.x
      g.orbitZ = g.z
      g.state = g.state === 'flee' ? 'glide' : 'flap'
      g.clip = stateToClip(g.state)
      g.stateTimer = 0
      g.stateDuration = 5 + nextRand(g) * 6
    }
    return
  }

  // ── Approach a claimed perch along a planned glide ──
  if (g.state === 'approach') {
    stepLandingApproach(world, g, cdt, playerX, playerY, playerZ, hasPlayer)
    return
  }

  // ── Airborne cruising: 'flap' and 'glide' ──
  const isGliding = g.state === 'glide'
  const baseSpeed = isGliding ? cfg.glideSpeed : cfg.flapSpeed

  // Orbit tangent around (orbitX, orbitZ) + gentle boundary pull back toward level
  const odx = g.x - g.orbitX
  const odz = g.z - g.orbitZ
  const oDist = Math.sqrt(odx * odx + odz * odz) || 1
  const radX = odx / oDist
  const radZ = odz / oDist
  // Tangent for circling
  const tanX = -radZ * g.circleDir
  const tanZ = radX * g.circleDir
  // Radial correction to stay near orbitRadius
  const radPull = clamp((g.orbitRadius - oDist) * 0.05, -0.7, 0.7)
  let steerX = tanX + radX * radPull
  let steerZ = tanZ + radZ * radPull

  // Keep inside level bounding region (with comfortable 40m sky margin)
  const margin = 40
  const centerPull = 0.025
  if (g.x < world.minX - margin) steerX += (world.minX - margin - g.x) * centerPull
  else if (g.x > world.maxX + margin) steerX += (world.maxX + margin - g.x) * centerPull
  if (g.z < world.minZ - margin) steerZ += (world.minZ - margin - g.z) * centerPull
  else if (g.z > world.maxZ + margin) steerZ += (world.maxZ + margin - g.z) * centerPull

  // Airborne human avoidance (smooth steer away + slight climb)
  let wantClimb = 0
  if (hasPlayer && pDistSq < cfg.airAvoidRadius * cfg.airAvoidRadius) {
    const pDist = Math.sqrt(pDistSq)
    const urgency = 1 - pDist / cfg.airAvoidRadius
    steerX += awayX * (2.2 + urgency * 3.5)
    steerZ += awayZ * (2.2 + urgency * 3.5)
    wantClimb += 2.5 + urgency * 3.0
  }

  // Normalize horizontal steer
  const sLen = Math.sqrt(steerX * steerX + steerZ * steerZ) || 1
  steerX /= sLen
  steerZ /= sLen

  // Wind drift: gliding birds ride the wind strongly and gain subtle soaring lift on gusts
  const windFactor = isGliding ? 0.36 : 0.16
  let desiredVx = steerX * baseSpeed + wind.dirX * wind.speed * windFactor
  let desiredVz = steerZ * baseSpeed + wind.dirZ * wind.speed * windFactor

  // Altitude control: flap climbs toward layerY, glide gently soars on wind gusts with slight sink otherwise
  const minSafeY = world.waterY + 3.0
  const targetAlt = Math.max(minSafeY + 5, g.layerY + (isGliding ? wind.gust * 4.5 : 3.0))
  let desiredVy = clamp((targetAlt - g.y) * 0.35, -2.2, 3.2) + wantClimb
  if (isGliding && wind.gust < 0.25 && g.y > minSafeY + 8) {
    desiredVy -= 0.45 // gentle natural glide sink between gusts
  }

  // Obstacle look-ahead avoidance (2 probes: 4.5m and 9.0m, zero raycasts)
  const vLen = Math.sqrt(desiredVx * desiredVx + desiredVz * desiredVz) || 1
  const fwdX = desiredVx / vLen
  const fwdZ = desiredVz / vLen
  const hitNear = hitsObstacle(world, g.x + fwdX * 4.5, g.y - 0.3, g.z + fwdZ * 4.5, cfg.obstacleMargin, 2.0)
  const hitFar = !hitNear && hitsObstacle(world, g.x + fwdX * 9.0, g.y - 0.3, g.z + fwdZ * 9.0, cfg.obstacleMargin, 2.0)

  if (hitNear || hitFar) {
    const leftX = -fwdZ, leftZ = fwdX
    const rightX = fwdZ, rightZ = -fwdX
    const leftBlocked = hitsObstacle(world, g.x + leftX * 5.0, g.y, g.z + leftZ * 5.0, cfg.obstacleMargin, 1.8)
    const rightBlocked = hitsObstacle(world, g.x + rightX * 5.0, g.y, g.z + rightZ * 5.0, cfg.obstacleMargin, 1.8)
    const turnWeight = hitNear ? 1.4 : 0.75
    if (!leftBlocked && rightBlocked) {
      desiredVx += leftX * baseSpeed * turnWeight
      desiredVz += leftZ * baseSpeed * turnWeight
    } else if (!rightBlocked && leftBlocked) {
      desiredVx += rightX * baseSpeed * turnWeight
      desiredVz += rightZ * baseSpeed * turnWeight
    } else {
      const side = g.circleDir
      desiredVx += leftX * side * baseSpeed * turnWeight
      desiredVz += leftZ * side * baseSpeed * turnWeight
    }
    desiredVy = Math.max(desiredVy, hitNear ? 4.2 : 2.2)
  }

  // Integrate velocity smoothly
  const prevYaw = g.yaw
  const blend = Math.min(1, cdt * (isGliding ? 2.2 : 3.4))
  g.vx += (desiredVx - g.vx) * blend
  g.vy += (desiredVy - g.vy) * blend
  g.vz += (desiredVz - g.vz) * blend

  g.x += g.vx * cdt
  g.y += g.vy * cdt
  g.z += g.vz * cdt

  // Keep above water & push out of any obstacle geometry
  if (g.y < minSafeY) {
    g.y = minSafeY
    if (g.vy < 1.2) g.vy = 2.0
  }
  pushOutOfObstacles(world, g)

  // Orientation: yaw along velocity, bank into turns + slight wind tilt, pitch along climb/dive
  const hSpd = Math.sqrt(g.vx * g.vx + g.vz * g.vz)
  if (hSpd > 0.2) {
    g.yaw = lerpAngle(g.yaw, Math.atan2(g.vx, g.vz), cdt * 5)
  }
  const yawRate = wrapAngle(g.yaw - prevYaw) / cdt
  const targetBank = clamp(-yawRate * 0.42 + (isGliding ? wind.gust * 0.12 * g.circleDir : 0), -0.62, 0.62)
  g.bank += (targetBank - g.bank) * Math.min(1, cdt * 4.5)
  const targetPitch = clamp(-Math.atan2(g.vy, Math.max(2, hSpd)), -0.38, 0.35)
  g.pitch += (targetPitch - g.pitch) * Math.min(1, cdt * 4.5)

  // State transitions between flap, glide, and perch approach
  if (g.stateTimer >= g.stateDuration) {
    const roll = nextRand(g)
    if (isGliding) {
      if (roll < 0.34 && world.perches.length > 0) {
        const pIdx = pickPerch(world, g, playerX, playerY, playerZ, hasPlayer)
        if (pIdx >= 0) {
          if (!g.landing) g.landing = createLandingPath()
          let chosen = pIdx
          let planned = findLandingPath(world, g, chosen, g.landing, 6)
          if (!planned) {
            chosen = pickPerch(world, g, playerX, playerY, playerZ, hasPlayer, pIdx)
            planned = chosen >= 0 && findLandingPath(world, g, chosen, g.landing, 5)
          }
          if (planned) {
            world.perches[chosen].claimedBy = g.id
            g.perchIdx = chosen
            g.state = 'approach'
            g.clip = 'Glide'
            g.finalApproach = false
            g.stateTimer = 0
            g.stateDuration = Math.max(30, g.landing.total / 3 + 15)
            return
          }
          g.landing.active = false
        }
      }
      g.state = 'flap'
      g.clip = 'Flap'
      g.stateTimer = 0
      g.stateDuration = 3.2 + nextRand(g) * 4.5
      // Occasionally shift orbit center downwind so the flock roams naturally
      if (roll > 0.65) {
        g.orbitX = clamp(g.x + wind.dirX * 18, world.minX, world.maxX)
        g.orbitZ = clamp(g.z + wind.dirZ * 18, world.minZ, world.maxZ)
        if (nextRand(g) < 0.35) g.circleDir = -g.circleDir
      }
    } else {
      if (roll < 0.25 && world.perches.length > 0) {
        const pIdx = pickPerch(world, g, playerX, playerY, playerZ, hasPlayer)
        if (pIdx >= 0) {
          if (!g.landing) g.landing = createLandingPath()
          let chosen = pIdx
          let planned = findLandingPath(world, g, chosen, g.landing, 6)
          if (!planned) {
            chosen = pickPerch(world, g, playerX, playerY, playerZ, hasPlayer, pIdx)
            planned = chosen >= 0 && findLandingPath(world, g, chosen, g.landing, 5)
          }
          if (planned) {
            world.perches[chosen].claimedBy = g.id
            g.perchIdx = chosen
            g.state = 'approach'
            g.clip = 'Glide'
            g.finalApproach = false
            g.stateTimer = 0
            g.stateDuration = Math.max(30, g.landing.total / 3 + 15)
            return
          }
          g.landing.active = false
        }
      }
      g.state = 'glide'
      g.clip = 'Glide'
      g.stateTimer = 0
      g.stateDuration = 5.0 + nextRand(g) * 7.5
    }
  }
}
