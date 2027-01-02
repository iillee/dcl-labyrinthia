/**
 * lilypads.ts — Flagtag's lilypad (assets/models/LilyPad_01) scattered across the whole water.
 *
 * Mixed-size version (Luke, Dec 17): single pads from 2 m up to 20 m diameter (config.lilypads.diameterMin/Max), drawn from
 * the size bands in config.lilypads.bands (half stay the old 2-4 m size, the rest are up to 2-5x larger), placed largest
 * band first by uniform random sampling with a minimum edge-to-edge gap (config.lilypads.minGap) and random yaw, up to
 * config.lilypads.count. Pads wider than thicknessCapDiameter keep that diameter's Y scale so they stay flat.
 * Each pad is tested on its own against the tile footprints and the water/scene bounds; only pads that overlap are dropped.
 * Each pad is ONE entity loading the real file assets/models/LilyPad_01/LilyPad_01.glb, scaled to its 2-4 m diameter,
 * with random yaw, optional collision, and the Flagtag bob.
 *
 * Pier clearance uses the tile's real footprint at the water level: the tiles32_tall meshes are wide just under the deck
 * (the deck outline, up to the full 64 m cell) and narrow to the 20 m pier about 26 m down. The lowest-level tiles sit only
 * ~1 m above the water and their underside reaches down through the water line, so their deck outline is excluded too;
 * higher tiles exclude only their pier.
 *
 * Flagtag bob (±0.06 m, 3 s each way) is kept per pad, with alternating phase between pads.
 * Placement is deterministic from config.lilypads.seed, or the level seed when that is 0. Client only.
 */
import { engine, Entity, Transform, GltfContainer, GltfContainerLoadingState, GltfNodeModifiers, LoadingState, Tween, TweenSequence, EasingFunction, TweenLoop, ColliderLayer, AudioSource } from '@dcl/sdk/ecs'
import { getTheme, onThemeChange } from './themeState'
import { deferThemePaint } from './themeRipple'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG, BEVY_TEST_Y_OFFSET } from '../config'
import { landingRipples, getWaterLevel, getWaterLevelVersion, getBaseWaterLevel } from './water'
import { CELL, MAZE_ORIGIN, Placed, ROT_OFFSET, TILE_SCALE } from '../level/generator'
import { planCityBuildings, cityWallBox } from '../level/cityPlan'
import { cisternWallBox } from './waterLapPlan'
import { TILES } from '../level/tiles'
import type { VerticalPrototypePlan } from '../level/prototypeGen'
import { cellCenter, tileWalkBoxes, WalkBox } from '../level/walkBoxes'
import { holeXZ } from '../level/cisternPick'
import { cisternWaterY } from '../level/cisterns'

/** Pads float this far above the mean water surface (Flagtag: pads 0.05 above its water patch). */
const PAD_ABOVE = 0.05
const BOB_AMOUNT = 0.06
const BOB_MS = 3000

/**
 * Footprint of each tiles32_tall model (body + collider) in DCL local metres relative to the entity origin,
 * per metre of depth below the tile origin: [x0, x1, z0, z1] for depths d..d+1, d = 0..40.
 */
const FOOTPRINTS: Record<string, number[][]> = {"tile32-cross":[[0,64,0,64],[0,64,0,64],[0,64,0,64],[0,64,0,64],[0,64,0,64],[0,64,0,64],[0,64,0,64],[0,64,0,64],[0,64,0,64],[3.8,60.2,3.8,60.2],[7.5,56.5,7.5,56.5],[9.9,54.1,9.9,54.1],[11.7,52.3,11.7,52.3],[13,51,13,51],[14.3,49.7,14.3,49.7],[15.6,48.4,15.6,48.4],[16.4,47.6,16.4,47.6],[17.1,46.9,17.1,46.9],[17.9,46.1,17.9,46.1],[18.7,45.3,18.7,45.3],[19.3,44.7,19.3,44.7],[19.7,44.3,19.7,44.3],[20.1,43.9,20.1,43.9],[20.5,43.5,20.5,43.5],[20.9,43.1,20.9,43.1],[21.3,42.7,21.3,42.7],[21.4,42.6,21.4,42.6],[21.5,42.5,21.5,42.5],[21.7,42.3,21.7,42.3],[21.8,42.2,21.8,42.2],[21.9,42.1,21.9,42.1],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42]],"tile32-fork":[[0,42,0,64],[0,42,0,64],[0,42,0,64],[0,42,0,64],[0,42,0,64],[0,42,0,64],[0,42,0,64],[0,42,0,64],[0,42,0,64],[3.8,42,3.8,60.2],[7.5,42,7.5,56.5],[9.9,42,9.9,54.1],[11.7,42,11.7,52.3],[13,42,13,51],[14.3,42,14.3,49.7],[15.6,42,15.6,48.4],[16.4,42,16.4,47.6],[17.1,42,17.1,46.9],[17.9,42,17.9,46.1],[18.7,42,18.7,45.3],[19.3,42,19.3,44.7],[19.7,42,19.7,44.3],[20.1,42,20.1,43.9],[20.5,42,20.5,43.5],[20.9,42,20.9,43.1],[21.3,42,21.3,42.7],[21.4,42,21.4,42.6],[21.5,42,21.5,42.5],[21.7,42,21.7,42.3],[21.8,42,21.8,42.2],[21.9,42,21.9,42.1],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42]],"tile32-ramp":[[22,42,0,44.1],[22,42,0,43.7],[22,42,0,43.3],[22,42,0,42.9],[22,42,0,42.7],[22,42,0,42.5],[22,42,0,42.4],[22,42,0,42.3],[22,42,0,42.1],[22,42,3.8,42],[22,42,7.5,42],[22,42,9.9,42],[22,42,11.7,42],[22,42,13,42],[22,42,14.3,42],[22,42,15.6,42],[22,42,16.4,42],[22,42,17.1,42],[22,42,17.9,42],[22,42,18.7,42],[22,42,19.3,42],[22,42,19.7,42],[22,42,20.1,42],[22,42,20.5,42],[22,42,20.9,42],[22,42,21.3,42],[22,42,21.4,42],[22,42,21.5,42],[22,42,21.7,42],[22,42,21.8,42],[22,42,21.9,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42]],"tile32-straight":[[22,42,0,64],[22,42,0,64],[22,42,0,64],[22,42,0,64],[22,42,0,64],[22,42,0,64],[22,42,0,64],[22,42,0,64],[22,42,0,64],[22,42,3.8,60.2],[22,42,7.5,56.5],[22,42,9.9,54.1],[22,42,11.7,52.3],[22,42,13,51],[22,42,14.3,49.7],[22,42,15.6,48.4],[22,42,16.4,47.6],[22,42,17.1,46.9],[22,42,17.9,46.1],[22,42,18.7,45.3],[22,42,19.3,44.7],[22,42,19.7,44.3],[22,42,20.1,43.9],[22,42,20.5,43.5],[22,42,20.9,43.1],[22,42,21.3,42.7],[22,42,21.4,42.6],[22,42,21.5,42.5],[22,42,21.7,42.3],[22,42,21.8,42.2],[22,42,21.9,42.1],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42]],"tile32-transition-a-mirror":[[10,42,0,74],[10,42,0,74],[10,42,0,74],[10,42,0,74],[10,42,0,74],[10,42,0,74],[10,42,0,74],[10,42,0,74],[10,42,0,74],[10,42,3.8,74],[10,42,7.5,74],[10,42,9.9,74],[10,42,11.7,74],[10,42,13,74],[10,42,14.3,74],[10,42,15.6,74],[10,42,16.4,74],[10,42,17.1,74],[10,42,17.9,74],[10,42,18.7,74],[10,42,19.3,74],[10,42,19.7,74],[10,42,20.1,74],[10,42,20.5,74],[10,42,20.9,74],[10,42,21.3,74],[10,42,21.4,74],[10,42,21.5,74],[22,42,21.7,42.3],[22,42,21.8,42.2],[22,42,21.9,42.1],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42]],"tile32-transition-a":[[22,54,0,74],[22,54,0,74],[22,54,0,74],[22,54,0,74],[22,54,0,74],[22,54,0,74],[22,54,0,74],[22,54,0,74],[22,54,0,74],[22,54,3.8,74],[22,54,7.5,74],[22,54,9.9,74],[22,54,11.7,74],[22,54,13,74],[22,54,14.3,74],[22,54,15.6,74],[22,54,16.4,74],[22,54,17.1,74],[22,54,17.9,74],[22,54,18.7,74],[22,54,19.3,74],[22,54,19.7,74],[22,54,20.1,74],[22,54,20.5,74],[22,54,20.9,74],[22,54,21.3,74],[22,54,21.4,74],[22,54,21.5,74],[22,42,21.7,42.3],[22,42,21.8,42.2],[22,42,21.9,42.1],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42]],"tile32-transition-b":[[22,42,0,54],[22,42,0,54],[22,42,0,54],[22,42,0,54],[22,42,0,54],[22,42,0,55.7],[22,42,0,59],[22,42,0,62.3],[22,42,0,64],[22,42,3.8,60.2],[22,42,7.5,56.5],[22,42,9.9,54.1],[22,42,11.7,52.3],[22,42,13,51],[22,42,14.3,49.7],[22,42,15.6,48.4],[22,42,16.4,47.6],[22,42,17.1,46.9],[22,42,17.9,46.1],[22,42,18.7,45.3],[22,42,19.3,44.7],[22,42,19.7,44.3],[22,42,20.1,43.9],[22,42,20.5,43.5],[22,42,20.9,43.1],[22,42,21.3,42.7],[22,42,21.4,42.6],[22,42,21.5,42.5],[22,42,21.7,42.3],[22,42,21.8,42.2],[22,42,21.9,42.1],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42]],"tile32-turn":[[22,64,22,64],[22,64,22,64],[22,64,22,64],[22,64,22,64],[22,64,22,64],[22,64,22,64],[22,64,22,64],[22,64,22,64],[22,64,22,64],[22,60.2,22,60.2],[22,56.5,22,56.5],[22,54.1,22,54.1],[22,52.3,22,52.3],[22,51,22,51],[22,49.7,22,49.7],[22,48.4,22,48.4],[22,47.6,22,47.6],[22,46.9,22,46.9],[22,46.1,22,46.1],[22,45.3,22,45.3],[22,44.7,22,44.7],[22,44.3,22,44.3],[22,43.9,22,43.9],[22,43.5,22,43.5],[22,43.1,22,43.1],[22,42.7,22,42.7],[22,42.4,22,42.4],[22,42.1,22,42.1],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42],[22,42,22,42]]}

type Rect = { x0: number; x1: number; z0: number; z1: number }
type Obstacle = Rect

let obstacles: Obstacle[] = []
let levelSeed = 0
let levelVersion = 0

function rotateLocal(x: number, z: number, r: number): [number, number] {
  switch (((r % 4) + 4) % 4) {
    case 1: return [z, -x]
    case 2: return [-x, -z]
    case 3: return [-z, x]
    default: return [x, z]
  }
}

function modelKey(p: Placed): string {
  const src = p.model ?? TILES[p.type].model
  return src.split('/').pop()!.replace(/\.glb$/, '')
}

/** World-space XZ rectangle of the tile geometry at the water surface, plus a gap. */
function footprintAtWater(p: Placed): Rect | null {
  const table = FOOTPRINTS[modelKey(p)]
  if (!table) return null
  const depth = p.y - getWaterLevel()
  const i = Math.max(0, Math.min(table.length - 1, Math.floor(depth)))
  const [lx0, lx1, lz0, lz1] = table[i]
  const [dx, dz] = ROT_OFFSET[p.r]
  const ox = p.x * CELL + dx + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
  const oz = p.z * CELL + dz + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
  const corners: [number, number][] = [[lx0, lz0], [lx1, lz0], [lx0, lz1], [lx1, lz1]].map(([x, z]) => rotateLocal(x, z, p.r))
  const xs = corners.map((c) => c[0] + ox), zs = corners.map((c) => c[1] + oz)
  const gap = CONFIG.lilypads.pierGap
  return { x0: Math.min(...xs) - gap, x1: Math.max(...xs) + gap, z0: Math.min(...zs) - gap, z1: Math.max(...zs) + gap }
}

export interface FixedLilyPad { x: number; z: number; diameter: number; yaw?: number; yOffset?: number }
let fixedPads: FixedLilyPad[] | null = null
/** Prototype: keep the natural ambient field and ADD the fixed guaranteed pads on top of it. */
let keepAmbient = false

/** Prototype mode: the crossing follows the same live sea surface as the ambient field. */
export function setPrototypeLilypads(pads: FixedLilyPad[] | null, ambient = false): void {
  fixedPads = pads ? pads.map(p => ({ ...p })) : null
  keepAmbient = !!pads && ambient
  levelVersion++
}

type Bay = { x: number; z: number; poolY?: number }
let bays: Bay[] = []
let solids: Rect[] = []
const square = (p: Bay, half: number): Rect =>
  ({ x0:p.x-half, x1:p.x+half, z0:p.z-half, z1:p.z+half })

/** Find open bays from the surrounding tile corners on both grids.
 * A cistern only changes how low a pad can descend, never its density. */
function collectBays(tiles: Placed[], plan: VerticalPrototypePlan): Bay[] {
  const sites = new Map<string, Bay & { corners: number }>()
  for (const t of tiles) {
    if (t.kind || t.type === 'ramp') continue
    const c = cellCenter(t.lat ? 1 : 0, t.x, t.z)
    for (const dx of [-CELL/2, CELL/2]) for (const dz of [-CELL/2, CELL/2]) {
      const x = c.x + dx, z = c.z + dz, key = x + ',' + z
      const site = sites.get(key) ?? { x, z, corners: 0 }
      site.corners++
      sites.set(key, site)
    }
  }
  for (const pool of plan.pools ?? []) for (const hole of pool.holes) {
    const {x,z} = holeXZ(hole)
    const key = x + ',' + z
    sites.set(key, {x,z,corners:4,poolY:cisternWaterY(pool)})
  }
  const filled = [...Object.values(plan.bowls), ...(plan.courts ?? [])]
  solids = [...tiles.flatMap(tileWalkBoxes), ...filled.map(p => square(p,22))]
  return [...sites.values()].filter(b => b.corners >= 3 &&
    !filled.some(p => Math.abs(b.x-p.x)<44 && Math.abs(b.z-p.z)<44))
}

/** City-infill buildings (experimental): walls and roofs ambient pads must not spawn inside. */
let cityObstacles: Rect[] = []
export function setCityObstacles(boxes: Rect[]): void {
  cityObstacles = boxes.map(b => ({ ...b }))
  levelVersion++
}

/** Called by session.ts whenever a level is built. */
let levelTiles: Placed[] = []
let levelPlan: VerticalPrototypePlan | undefined
let cachedCity: ReturnType<typeof planCityBuildings> | null = null

export function setLilypadLevel(tiles: Placed[], seed: number, plan?: VerticalPrototypePlan, prebuiltCity?: ReturnType<typeof planCityBuildings>): void {
  levelTiles = tiles
  levelPlan = plan
  cachedCity = prebuiltCity ?? null
  fixedPads = null
  keepAmbient = false
  solids = []
  bays = plan ? collectBays(tiles, plan) : []
  storeClusterLevel(tiles, plan)
  obstacles = bays.map(b => square(b, CONFIG.cisterns.waterSize / 2))
  for (const c of cityObstacles) obstacles.push({ ...c })
  for (const p of tiles) {
    const r = footprintAtWater(p)
    if (r) obstacles.push(r)
  }
  levelSeed = seed
  levelVersion++
}

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function sceneSize(): number { return CONFIG.parcels * 16 }
function waterSize(): number {
  const s = CONFIG.water.size > 0 ? CONFIG.water.size : sceneSize()
  // Circle + Pixelwars sea: match the circular rim (see waterSize in src/client/water.ts).
  if (CONFIG.water.shape === 'circle' && CONFIG.water.pixelwarsSea && !(CONFIG.water.size > 0)) return 2 * 634 * (sceneSize() / 1280)
  return Math.min(s, sceneSize())
}

/** Inner fog haze ring: Pixelwars haze mesh inner radius (builtFor 1280 m, half 640, minus 8) scaled by scene/1280.
 *  For the 100 x 100 parcel scene (1600 m) that is 790 m, centred at (800, 800). */
const FOG_INNER_RADIUS = 790
/** Keep every pad edge comfortably inside the inner fog ring. */
const FOG_PAD_LIMIT = 775

function insideFog(x: number, z: number, r: number): boolean {
  const c = sceneSize() / 2
  return Math.hypot(x - c, z - c) + r <= FOG_PAD_LIMIT
}

function insideWater(x: number, z: number, r: number): boolean {
  const S = sceneSize(), c = S / 2, half = waterSize() / 2
  if (!insideFog(x, z, r)) return false
  if (x - r < 0.5 || z - r < 0.5 || x + r > S - 0.5 || z + r > S - 0.5) return false
  if (CONFIG.water.shape === 'circle') return Math.hypot(x - c, z - c) + r <= half - 0.5
  return Math.abs(x - c) + r <= half - 0.5 && Math.abs(z - c) + r <= half - 0.5
}

function hitsPier(x: number, z: number, r: number, boxes = obstacles): boolean {
  for (const o of boxes) {
    const cx = Math.max(o.x0, Math.min(x, o.x1)), cz = Math.max(o.z0, Math.min(z, o.z1))
    if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true
  }
  return false
}

export type LilyPad = { poolY?: number; x: number; z: number; s: number; yaw: number; /** Y scale (capped for big pads). */ sy?: number }
export type LilyChunk = { cx: number; cz: number; pads: LilyPad[] }

/** Region side (m). 768 / 256 = 3, so at most 9 region entities. */
const REGION = 256
/** Bounding radius of the pad mesh at scale 1 (m). Diameter at scale s is about 0.82 * s. */
const PAD_RADIUS = 0.41

/**
 * Seeded bay scatter followed by uniform open water scatter: random positions over the whole water, random yaw, diameter between
 * diameterMin and diameterMax. A candidate is kept only if the whole pad is inside the water, clear of every tile
 * footprint at the water level (piers, and the deck outline of lowest-level tiles), and at least minGap metres
 * (edge to edge) from every pad already placed. Sampling stops at config.lilypads.count pads; for circular water the
 * count is scaled by the water area so the density stays the same.
 */
export function planLilypads(seed: number): LilyChunk[] {
  const L = CONFIG.lilypads
  const rand = rng((seed * 2654435761 + 777) >>> 0)
  const S = sceneSize()
  const gap = Math.max(0, L.minGap)
  const yCapScale = Math.max(0.1, L.thicknessCapDiameter) / (2 * PAD_RADIUS)
  // About 40% of the standalone budget stays as open-water scatter; the rest is placed later as feathered halo stragglers.
  let target = Math.max(0, Math.round(L.count * 0.40))
  if (CONFIG.water.shape === 'circle') {
    const circleArea = Math.PI * Math.max(0, waterSize() / 2 - 0.5) ** 2
    target = Math.round(target * Math.min(1, circleArea / (S - 1) ** 2))
  }
  const pads: LilyPad[] = []
  const spaced = (x: number, z: number, r: number) =>
    !pads.some(p => Math.hypot(x-p.x,z-p.z) < r + p.s*PAD_RADIUS + gap) &&
    !fixedPads?.some(p => Math.hypot(x-p.x,z-p.z) < r + p.diameter/2 + gap)

  // Reserve a small share of the ambient budget for the architecture.
  // Independent coordinate seeds keep the pattern stable across water stages.
  for (const bay of bays) {
    // Architectural bays on the sea would clump pads around the submerged map. Only cistern-pool bays keep their pads.
    if (bay.poolY === undefined) continue
    const draw = rng(seed ^ Math.imul(bay.x, 73856093) ^ Math.imul(bay.z, 19349663))
    const want = L.bayCounts[Math.floor(draw()*L.bayCounts.length)] ?? 0
    // Opposite-grid bays can share a corner in plan. Keep pads out of
    // that overlap so a neighbour cannot fill an intentionally empty bay.
    const neighbours = bays.filter(b => b !== bay &&
      Math.max(Math.abs(b.x-bay.x),Math.abs(b.z-bay.z)) < CONFIG.cisterns.waterSize)
      .map(b => square(b,CONFIG.cisterns.waterSize/2))
    let placed = 0
    for (let i=0; i<40 && placed<want && pads.length<target; i++) {
      const r = 1 + draw()*1.25 // diameter 2-4.5 m, same cap as the open-water bands
      const span = CONFIG.cisterns.waterSize/2 - L.pierGap - r
      const x = bay.x + (2*draw()-1)*span, z = bay.z + (2*draw()-1)*span
      // These pads move through the full stack, so check every arm and pier.
      if (!insideWater(x,z,r) || hitsPier(x,z,r,neighbours) || hitsPier(x,z,r+L.pierGap,solids) || !spaced(x,z,r)) continue
      const s = r/PAD_RADIUS
      pads.push({x,z,s,sy:Math.min(s,yCapScale),yaw:draw()*360,poolY:bay.poolY})
      placed++
    }
  }
  const seaCount = target - pads.length
  // Size bands, largest first. Each band fills its share of the target; a shortfall carries over to the next (smaller) band.
  const bands = (L.bands && L.bands.length ? L.bands : [{ diameterMin: L.diameterMin, diameterMax: L.diameterMax, share: 1 }])
    .map((b) => {
      const lo = Math.max(0.5, Math.min(b.diameterMin, b.diameterMax)), hi = Math.max(lo, b.diameterMin, b.diameterMax)
      return { sLo: lo / (2 * PAD_RADIUS), sHi: hi / (2 * PAD_RADIUS), share: Math.max(0, b.share), mid: (lo + hi) / 2 }
    })
    .sort((a, b) => b.mid - a.mid)
  const shareSum = bands.reduce((a, b) => a + b.share, 0) || 1
  let carry = 0
  bands.forEach((band, bi) => {
    const want = bi === bands.length - 1 ? target - pads.length : Math.round((seaCount * band.share) / shareSum) + carry
    const goal = Math.min(target, pads.length + Math.max(0, want))
    const before = pads.length
    const maxTries = Math.max(1000, Math.max(1, goal - before) * 400)
    for (let tries = 0; pads.length < goal && tries < maxTries; tries++) {
      const s = band.sLo + rand() * (band.sHi - band.sLo)
      const r = s * PAD_RADIUS
      const x = rand() * S
      const z = rand() * S
      const yaw = rand() * 360
      if (!insideWater(x, z, r)) continue
      if (cisternPools.some(p => hitsPier(x, z, r + gap, p.rects))) continue
      if (spaced(x,z,r)) pads.push({ x, z, s, yaw, sy: Math.min(s, yCapScale) })
    }
    carry = Math.max(0, want) - (pads.length - before)
    if (carry < 0) carry = 0
  })
  const regions = new Map<string, LilyChunk>()
  const nr = Math.ceil(S / REGION)
  for (const p of pads) {
    const ci = Math.min(nr - 1, Math.max(0, Math.floor(p.x / REGION)))
    const cj = Math.min(nr - 1, Math.max(0, Math.floor(p.z / REGION)))
    const key = ci + ',' + cj
    let ch = regions.get(key)
    if (!ch) { ch = { cx: (ci + 0.5) * REGION, cz: (cj + 0.5) * REGION, pads: [] }; regions.set(key, ch) }
    ch.pads.push(p)
  }
  return [...regions.values()]
}

const PAD_SRC = 'assets/models/LilyPad_01/LilyPad_01.glb'
/** Neon theme lily pads (Luke, Dec 23): same GLB, geometry, UVs and collider; its atlas copy recolours the pad
 *  greens to golden yellow #FFE438 (assets/models/LilyPad_01/PiratesPack_TX-gold.png). */
const PAD_GOLD_SRC = 'assets/models/LilyPad_01/LilyPad_01-gold.glb'
/** Sunset scheme lily pads (Luke, Dec 23): same GLB again, atlas copy recolours the pad greens to mint teal #2EE8B6
 *  (assets/models/LilyPad_01/PiratesPack_TX-mint.png). */
const PAD_MINT_SRC = 'assets/models/LilyPad_01/LilyPad_01-mint.glb'
/** Blue level of the seed maze. */
const PAD_LIME_SRC = 'assets/models/LilyPad_01/LilyPad_01-lime.glb'
const padSrc = () => { const t = getTheme(); return t === 'neon' ? PAD_GOLD_SRC : t === 'sunset' ? PAD_MINT_SRC : t === 'blue' ? PAD_LIME_SRC : PAD_SRC }
const padMask = () => CONFIG.lilypads.colliders ? 3 : 0
/** Pads whose gold/default GLB is still loading after a theme swap: the collider mask is rewritten once it is in. */
let padReloads: Entity[] = []
let padReloadPump = false
/** A write makes the Explorer look at the model again, so only when something changes. */
function setMask(e: Entity, mask: number): void {
  const g = GltfContainer.get(e)
  if (g.invisibleMeshesCollisionMask !== mask || g.visibleMeshesCollisionMask !== 0) Object.assign(GltfContainer.getMutable(e), { visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: mask })
}
function pumpPadReloads(): void {
  padReloads = padReloads.filter(e => {
    const g = GltfContainer.getOrNull(e)
    if (!g) return false
    const st = GltfContainerLoadingState.getOrNull(e)?.currentState
    if (st === LoadingState.FINISHED) {
      setMask(e, seaPadVis.find(v => v.e === e)?.hidden ? 0 : padMask())
      return false
    }
    return st !== LoadingState.NOT_FOUND && st !== LoadingState.FINISHED_WITH_ERROR
  })
  if (!padReloads.length) { engine.removeSystem('lilypad-theme-colliders'); padReloadPump = false }
}
onThemeChange(() => {
  const src = padSrc()
  for (const e of spawned) {
    if (!GltfContainer.getOrNull(e)) continue
    const g = GltfContainer.getMutable(e)
    if (g.src === src) continue
    deferThemePaint(e, () => {
      const gg = GltfContainer.getMutableOrNull(e)
      const want = padSrc()
      if (!gg || gg.src === want) return
      gg.src = want
      padReloads.push(e)
      if (!padReloadPump) { padReloadPump = true; engine.addSystem(pumpPadReloads, 1, 'lilypad-theme-colliders') }
    })
  }
  if (padReloads.length && !padReloadPump) { padReloadPump = true; engine.addSystem(pumpPadReloads, 1, 'lilypad-theme-colliders') }
})

let spawned: Entity[] = []
const poolRoots = new Map<number, Entity>()

type ContactPad = { e: Entity; root: Entity; x: number; z: number; scale: number
  cos: number; sin: number; height: number; poolY?: number; vis?: SeaPadVis }
type Dip = { pad: ContactPad; pivot: Entity; age: number; depth: number }
const contacts: ContactPad[] = []
const dips: Dip[] = []
let previousFeet: number | undefined
let fallSpeed = 0

// Octagonal collider of LilyPad_01.glb in native metres. Rotate the
// footpoint back to pad space, including the longer tip along positive Z.
function onPad(p: ContactPad, x: number, z: number, rim = 0): boolean {
  const dx = x-p.x, dz = z-p.z
  const u = Math.abs(dx*p.cos-dz*p.sin)/p.scale
  const v = (dx*p.sin+dz*p.cos)/p.scale
  const margin = (.12+rim)/p.scale
  const side = v > 0 ? .304 : .249
  const tip = v > 0 ? .436 : .352
  const width = Math.abs(v) <= side ? .352-.104*Math.abs(v)/side : .248*(tip-Math.abs(v))/(tip-side)
  return Math.abs(v) <= tip+margin && u <= width+margin
}


/** Soft wet lily-pad pat, played on the same landing that spawns a ripple. */
const HOP_SRC = 'assets/sounds/lilypad-land.wav'
const HOP_VOLUME = 0.42
const hopEnts: Entity[] = []
let hopIdx = 0
let hopCool = 0

function initHopSound(): void {
  if (hopEnts.length) return
  for (let i = 0; i < 3; i++) {
    const e = engine.addEntity()
    Transform.create(e, { parent: engine.CameraEntity })
    AudioSource.create(e, { audioClipUrl: HOP_SRC, playing: false, loop: false, volume: HOP_VOLUME, global: true })
    hopEnts.push(e)
  }
}

function playHopSound(power: number): void {
  if (!hopEnts.length || hopCool > 0) return
  const e = hopEnts[hopIdx]
  hopIdx = (hopIdx + 1) % hopEnts.length
  const pitch = 0.94 + Math.random() * 0.12
  AudioSource.createOrReplace(e, {
    audioClipUrl: HOP_SRC, playing: true, loop: false, global: true, currentTime: 0,
    volume: HOP_VOLUME * (0.75 + 0.25 * power), pitch,
  })
  hopCool = 0.12
}

function updateLandings(dt: number): void {
  if (hopCool > 0) hopCool -= dt
  for (const list of [driftContacts, poolContacts]) for (const p of list) if (p.cool > 0) p.cool -= dt
  for (let i=dips.length-1; i>=0; i--) {
    const d = dips[i]
    d.age += dt
    if (d.age >= .85) {
      Transform.getMutable(d.pad.e).parent = d.pad.root
      engine.removeEntity(d.pivot)
      dips.splice(i,1)
    } else {
      // Fast compression, then a damped return. The pad's own tween
      // continues in local space and the collider travels with the mesh.
      const u = d.age/.85
      Transform.getMutable(d.pivot).position.y = -d.depth*Math.sin(2*Math.PI*u)*(1-u)**3*1.85
    }
  }
  const feet = Transform.getOrNull(engine.PlayerEntity)?.position
  const prev = previousFeet
  previousFeet = feet?.y
  if (!feet || prev === undefined || dt <= 0 || !CONFIG.lilypads.colliders) return
  const speed = (prev-feet.y)/dt
  const incoming = Math.max(speed,fallSpeed)
  fallSpeed = speed
  // Wait for downward motion to arrest. A pass through the pad's XZ
  // footprint while jumping over it or swimming underneath is not a hit.
  if (incoming < 1.35 || speed < -.85 || incoming > 65) return
  // In the middle first. Otherwise on a rim (Luke): the avatar is round below, so there it stands with its feet beside the pad and
  // a little lower, and may still be slipping off.
  if (speed <= .85 && landAt(feet, incoming, 0)) return
  if (speed < incoming * .6) landAt(feet, incoming, RIM)
}
/** For the test: where pads can be landed on now. */
export function landingPads(): { x: number; z: number; r: number; y: number }[] { return driftContacts.filter(p => !p.hidden).map(p => ({ x: p.x, z: p.z, r: p.r, y: Math.max(getWaterLevel(), p.poolY ?? -Infinity) + p.top })) }
/** How far beside a pad the avatar still stands on its rim, and how far its feet then hang below the top (m). */
const RIM = .45, RIM_DROP = .35
const atTop = (y: number, top: number, rim: number): boolean => y - top < .145 && y - top > -(rim ? RIM_DROP : .145)
function landAt(feet: Vector3, incoming: number, rim: number): boolean {
  if (updateDriftLandings(feet, incoming, rim)) return true
  for (const p of contacts) {
    if (p.vis?.hidden) continue
    const top = Math.max(getWaterLevel(),p.poolY ?? -Infinity) + p.height
    if (!atTop(feet.y,top,rim) || !onPad(p,feet.x,feet.z,rim) || dips.some(d => d.pad === p)) continue
    const power = Math.min(1,incoming/9)
    landingRipples(p.x,p.z,.36*p.scale,power)
    playHopSound(power)
    const depth = CONFIG.lilypads.landingDip*(.65+.35*power)
    if (depth > 0) {
      const pivot = engine.addEntity()
      Transform.create(pivot,{parent:p.root,position:Vector3.Zero()})
      Transform.getMutable(p.e).parent = pivot
      dips.push({pad:p,pivot,age:0,depth})
    }
    return true
  }
  return false
}

function clear(): void {
  padReloads = []
  seaPadVis.length = 0
  seaDriftVis.length = 0
  lastVisY = Number.NaN
  clearClusters()
  for (const e of spawned) engine.removeEntity(e)
  spawned = []
  contacts.length = 0
  previousFeet = undefined
  fallSpeed = 0
  for (const d of dips) engine.removeEntity(d.pivot)
  dips.length = 0
  for (const root of poolRoots.values()) engine.removeEntity(root)
  poolRoots.clear()
}

function padParent(poolY?: number): Entity {
  if (poolY === undefined) return padRoot ?? engine.RootEntity
  let root = poolRoots.get(poolY)
  if (root === undefined) {
    root = engine.addEntity()
    Transform.create(root, {position:Vector3.create(0, Math.max(getWaterLevel(),poolY)-getBaseWaterLevel(), 0)})
    poolRoots.set(poolY, root)
  }
  return root
}

// ─── Decorative lily pad clusters (LAB-103) ───────────────────────────────────
export type ClusterKind = 'small' | 'med' | 'long' | 'broad' | 'wide'
export type LilyCluster = {
  kind: ClusterKind
  x: number
  z: number
  yaw: number
  s: number
  /** Cistern water height this cluster floats on; undefined = open sea (follows the live sea level). */
  poolY?: number
  /** Index into cisternPools for clusters inside a cistern, -1 on the sea. */
  pool: number
}

/**
 * Pad circles of each broad drift model in DCL local metres at scale 1, relative to the model origin:
 * [x, z, radius] (radius includes the black outline). Authored in Blender, exported Y-up, then mirrored on X by
 * Decentraland's glTF import. No flowers: every drift is pads only.
 */
const CLUSTER_CIRCLES: Record<ClusterKind, Array<[number, number, number]>> = {
  small: [[-0.498, -0.488, 2.058], [-6.222, -1.136, 1.715], [-2.442, 4.912, 1.6], [4.47, 1.456, 1.486], [3.606, -5.24, 1.2], [-7.194, 4.048, 1.029], [7.278, -2.216, 0.915]],
  med: [[0.235, 0.601, 2.172], [-5.597, 1.141, 1.829], [-1.169, -5.231, 1.658], [5.635, -1.775, 1.543], [4.123, 5.785, 1.315], [-6.677, -4.367, 1.143], [-8.621, 5.353, 0.972], [8.659, 2.113, 0.915]],
  long: [[10.921, 3.777, 2.401], [4.765, 0.691, 2.401], [2.305, -4.833, 1.46], [5.124, 6.506, 1.315], [-9.012, -2.064, 1.731], [-8.431, 2.957, 1.307], [-7.605, 8.868, 1.853], [-12.479, 2.699, 1.005], [-6.757, -9.165, 1.466]],
  broad: [[-3.581, 0.248, 2.401], [3.209, -0.655, 2.401], [-1.779, -5.147, 1.679], [-7.083, 4.242, 1.3], [9.508, -0.147, 2.054], [-1.765, 14.181, 1.499], [16.79, 4.194, 1.588], [7.404, 12.562, 1.462], [2.348, 17.417, 1.363], [-16.431, 9.865, 2.0], [4.148, -17.191, 1.616]],
  wide: [[5.783, -10.448, 2.109], [0.168, -11.215, 1.913], [-3.687, -6.272, 2.401], [-9.036, -4.994, 1.311], [-5.003, -0.184, 1.859], [-8.547, 3.703, 1.682], [-18.731, 3.225, 1.198], [11.076, 2.489, 1.286], [-2.951, 11.513, 1.56], [5.381, 8.952, 1.115], [-14.606, 8.072, 1.714], [18.302, -0.333, 1.624]],
}
const CLUSTER_PADS: Record<ClusterKind, number> = { small: 7, med: 8, long: 9, broad: 11, wide: 12 }
const CLUSTER_KINDS: ClusterKind[] = ['small', 'med', 'long', 'broad', 'wide']

type CisternPool = { rects: Rect[]; waterY: number; kind: string; holes: number }
let cisternPools: CisternPool[] = []
/** Every tile pier / walkway arm in plan (cistern clusters must clear piers dropping through, not the sea footprints). */
let clusterSolids: Rect[] = []

function storeClusterLevel(tiles: Placed[], plan?: VerticalPrototypePlan): void {
  cisternPools = (plan?.pools ?? []).map(p => ({
    rects: p.pools.map(q => ({ x0: q.x - q.sx / 2, x1: q.x + q.sx / 2, z0: q.z - q.sz / 2, z1: q.z + q.sz / 2 })),
    waterY: cisternWaterY(p),
    kind: p.kind ?? 'deep',
    holes: p.holes.length,
  }))
  const filled = plan ? [...Object.values(plan.bowls), ...(plan.courts ?? [])] : []
  clusterSolids = [...tiles.flatMap(tileWalkBoxes), ...filled.map(p => square(p, 22))]
}

function pickKind(rand: () => number, allowed: ClusterKind[] = CLUSTER_KINDS): ClusterKind {
  const w = CONFIG.lilypads.clusters.weights
  const total = allowed.reduce((a, k) => a + Math.max(0, w[k] ?? 1), 0) || 1
  let t = rand() * total
  for (const k of allowed) {
    t -= Math.max(0, w[k] ?? 1)
    if (t <= 0) return k
  }
  return allowed[allowed.length - 1]
}

/** World-space pad circles of a placed cluster. Positive yaw turns local +X toward -Z (DCL / onPad convention). */
function clusterWorldCircles(c: { kind: ClusterKind; x: number; z: number; yaw: number; s: number }): Array<[number, number, number]> {
  const a = c.yaw * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a)
  return CLUSTER_CIRCLES[c.kind].map(([lx, lz, r]) => [c.x + (lx * cs + lz * sn) * c.s, c.z + (-lx * sn + lz * cs) * c.s, r * c.s])
}

function clusterBound(kind: ClusterKind, s: number): number {
  let b = 0
  for (const [lx, lz, r] of CLUSTER_CIRCLES[kind]) b = Math.max(b, Math.hypot(lx, lz) + r)
  return b * s
}

function circleInRects(x: number, z: number, r: number, rects: Rect[]): boolean {
  // Centre plus 12 rim samples must each lie in some water rectangle (handles circles straddling joined rectangles).
  const inside = (px: number, pz: number) => rects.some(q => px >= q.x0 && px <= q.x1 && pz >= q.z0 && pz <= q.z1)
  if (!inside(x, z)) return false
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    if (!inside(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false
  }
  return true
}

/**
 * Deterministic decorative cluster layout: cistern pools first (filled by area), then sea clusters biased toward
 * pier / wall shorelines and big stepping pads. Every pad circle is checked against piers, walls and city boxes.
 */
export function planLilyClusters(seed: number, singles?: LilyPad[], poolsOnly = false): { clusters: LilyCluster[]; stats: Record<string, number> } {
  const C = CONFIG.lilypads.clusters
  const out: LilyCluster[] = []
  const stats: Record<string, number> = { cistern: 0, shore: 0, pads: 0, open: 0, pools: cisternPools.length, poolsCovered: 0 }
  if (!C.enabled) return { clusters: out, stats }
  const rand = rng((seed * 40503 + 91711) >>> 0)
  const gap = Math.max(0, C.gap)
  const sLo = Math.max(0.3, Math.min(C.scaleMin, C.scaleMax)), sHi = Math.max(sLo, C.scaleMin, C.scaleMax)
  const target = Math.max(0, Math.round(C.count))
  const placedBounds: Array<{ x: number; z: number; b: number; pool: number }> = []

  const clearOfClusters = (c: LilyCluster, circles: Array<[number, number, number]>) => {
    const b = clusterBound(c.kind, c.s)
    for (const o of placedBounds) {
      const sep = Math.max(DRIFT_GAP, gap + (c.pool < 0 ? Math.max(0, C.spread ?? 0) : 0))
      if (Math.hypot(o.x - c.x, o.z - c.z) > o.b + b + sep) continue
      const other = out.find(q => q.x === o.x && q.z === o.z)!
      for (const [ax, az, ar] of circles) for (const [bx, bz, br] of clusterWorldCircles(other)) {
        if (Math.hypot(ax - bx, az - bz) < ar + br + sep) return false
      }
    }
    return true
  }
  const accept = (c: LilyCluster) => {
    out.push(c)
    placedBounds.push({ x: c.x, z: c.z, b: clusterBound(c.kind, c.s), pool: c.pool })
  }

  const DRIFT_GAP = 0.9
  // Every drift pad keeps at least DRIFT_GAP metres of open water to every single pad and crossing pad.
  const clearOfSingles = (circles: Array<[number, number, number]>, poolY?: number) => {
    if (singles) for (const [cx, cz, r] of circles) for (const p of singles) {
      if (Math.hypot(cx - p.x, cz - p.z) < r + p.s * PAD_RADIUS + DRIFT_GAP) return false
    }
    for (const [cx, cz, r] of circles) for (const p of fixedPads ?? []) {
      if (Math.hypot(cx - p.x, cz - p.z) < r + p.diameter / 2 + DRIFT_GAP) return false
    }
    return true
  }
  // 1. Continuous cistern pools.
  const areas = cisternPools.map(p => p.rects.reduce((a, q) => a + (q.x1 - q.x0) * (q.z1 - q.z0), 0))
  const wants = areas.map(a => Math.max(1, Math.round(a / 1000 * C.cisternPer1000m2)))
  let wantSum = wants.reduce((a, b) => a + b, 0)
  const cisternCap = Math.min(C.cisternMax, target)
  cisternPools.forEach((pool, pi) => {
    let want = wants[pi]
    if (wantSum > cisternCap) want = Math.max(1, Math.floor(want * cisternCap / wantSum))
    const blockers = [...clusterSolids, ...cityObstacles].filter(o =>
      pool.rects.some(q => o.x0 < q.x1 + 2 && o.x1 > q.x0 - 2 && o.z0 < q.z1 + 2 && o.z1 > q.z0 - 2))
    const x0 = Math.min(...pool.rects.map(q => q.x0)), x1 = Math.max(...pool.rects.map(q => q.x1))
    const z0 = Math.min(...pool.rects.map(q => q.z0)), z1 = Math.max(...pool.rects.map(q => q.z1))
    const longAxis = (x1 - x0) >= (z1 - z0) ? 0 : 90
    let placed = 0
    for (let tries = 0; tries < 1400 && placed < want; tries++) {
      // Big hero clusters early, smaller ones later to fill gaps.
      const kind = tries < 200 ? pickKind(rand) : pickKind(rand, ['small', 'med', 'long'])
      let s = sLo + rand() * (sHi - sLo)
      if (tries > 300) s = sLo
      if (tries > 450) s = sLo * 0.7
      const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0)
      const yaw = kind === 'long' ? longAxis + (rand() - 0.5) * 40 : rand() * 360
      const c: LilyCluster = { kind, x, z, yaw, s, poolY: pool.waterY, pool: pi }
      const circles = clusterWorldCircles(c)
      if (!circles.every(([cx, cz, r]) => circleInRects(cx, cz, r + gap, pool.rects) && insideFog(cx, cz, r))) continue
      if (circles.some(([cx, cz, r]) => hitsPier(cx, cz, r + gap, blockers))) continue
      if (!clearOfClusters(c, circles)) continue
      if (!clearOfSingles(circles, pool.waterY)) continue
      accept(c)
      placed++
    }
    if (placed === 0) {
      for (let tries = 0; tries < 2500 && placed < 1; tries++) {
        const kind = pickKind(rand, ['small', 'med'])
        const s = Math.max(0.42, sLo * (tries < 1200 ? 0.7 : 0.5))
        const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0)
        const c: LilyCluster = { kind, x, z, yaw: rand() * 360, s, poolY: pool.waterY, pool: pi }
        const circles = clusterWorldCircles(c)
        if (!circles.every(([cx, cz, r]) => circleInRects(cx, cz, r + gap, pool.rects) && insideFog(cx, cz, r))) continue
        if (circles.some(([cx, cz, r]) => hitsPier(cx, cz, r + gap, blockers))) continue
        if (!clearOfClusters(c, circles)) continue
        if (!clearOfSingles(circles, pool.waterY)) continue
        accept(c)
        placed++
      }
    }
    stats.cistern += placed
    if (placed > 0) stats.poolsCovered++
  })

  if (poolsOnly) return { clusters: out, stats }

  // 2. Sea clusters.
  const seaWant = Math.max(0, target - out.length)
  const bigPads = (singles ?? []).filter(p => p.poolY === undefined && p.s * 2 * PAD_RADIUS >= 8)
  const shoreBoxes = obstacles.filter(o => o.x1 - o.x0 > 1 && o.z1 - o.z0 > 1)
  const seaOk = (c: LilyCluster) => {
    const circles = clusterWorldCircles(c)
    if (!circles.every(([cx, cz, r]) => insideWater(cx, cz, r))) return false
    // Keep sea clusters out of cistern water rectangles (those pools have their own clusters and water height).
    if (circles.some(([cx, cz, r]) => cisternPools.some(p => hitsPier(cx, cz, r + 1, p.rects)))) return false
    if (!clearOfSingles(circles)) return false
    return clearOfClusters(c, circles)
  }
  // Sea drifts scatter uniformly; shoreline bias would trace the submerged map.
  const shoreWant = 0
  const padWant = Math.round(shoreWant * Math.min(1, Math.max(0, C.padShare)))
  let shorePlaced = 0, padPlaced = 0, openPlaced = 0
  const tryPlace = (x: number, z: number, kind: ClusterKind, yaw: number, s: number) => {
    const c: LilyCluster = { kind, x, z, yaw, s, pool: -1 }
    if (!seaOk(c)) return false
    accept(c)
    return true
  }
  // Around big stepping pads.
  for (let tries = 0; tries < padWant * 60 && padPlaced < padWant && bigPads.length; tries++) {
    const p = bigPads[Math.floor(rand() * bigPads.length)]
    const kind = pickKind(rand)
    const s = sLo + rand() * (sHi - sLo)
    const a = rand() * Math.PI * 2
    const d = p.s * PAD_RADIUS + clusterBound(kind, s) * 0.55 + rand() * C.shoreReach
    if (tryPlace(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, kind, rand() * 360, s)) padPlaced++
  }
  // Along pier / wall shorelines.
  for (let tries = 0; tries < (shoreWant - padPlaced) * 60 && shorePlaced + padPlaced < shoreWant && shoreBoxes.length; tries++) {
    const o = shoreBoxes[Math.floor(rand() * shoreBoxes.length)]
    const kind = pickKind(rand)
    const s = sLo + rand() * (sHi - sLo)
    const side = Math.floor(rand() * 4)
    const reach = clusterBound(kind, s) * 0.5 + gap + rand() * C.shoreReach
    let x: number, z: number, yaw = rand() * 360
    if (side === 0) { x = o.x1 + reach; z = o.z0 + rand() * (o.z1 - o.z0) }
    else if (side === 1) { x = o.x0 - reach; z = o.z0 + rand() * (o.z1 - o.z0) }
    else if (side === 2) { z = o.z1 + reach; x = o.x0 + rand() * (o.x1 - o.x0) }
    else { z = o.z0 - reach; x = o.x0 + rand() * (o.x1 - o.x0) }
    if (kind === 'long') yaw = (side < 2 ? 90 : 0) + (rand() - 0.5) * 30
    if (tryPlace(x, z, kind, yaw, s)) shorePlaced++
  }
  stats.shore = shorePlaced
  stats.pads = padPlaced
  // Open water (and any shoreline shortfall).
  const openWant = seaWant - shorePlaced - padPlaced
  for (let tries = 0; tries < Math.max(2000, openWant * 80) && openPlaced < openWant; tries++) {
    const kind = pickKind(rand)
    const s = sLo + rand() * (sHi - sLo)
    if (tryPlace(rand() * sceneSize(), rand() * sceneSize(), kind, rand() * 360, s)) openPlaced++
  }
  stats.open = openPlaced
  stats.total = out.length
  stats.padsInClusters = out.reduce((a, c) => a + CLUSTER_PADS[c.kind], 0)
  return { clusters: out, stats }
}

/**
 * Landing data for every pad inside each drift, DCL local metres at scale 1: [x, z, radius, collider top].
 * x/z/radius match CLUSTER_CIRCLES; collider top is the walkable top of that pad above the drift origin
 * (pads are stacked a few cm apart so overlaps never z-fight).
 */
const CLUSTER_LANDING: Record<ClusterKind, Array<[number, number, number, number]>> = {
  small: [[-0.498, -0.488, 2.058, 0.1095], [-6.222, -1.136, 1.715, 0.1057], [-2.442, 4.912, 1.6, 0.1138], [4.47, 1.456, 1.486, 0.1219], [3.606, -5.24, 1.2, 0.1211], [-7.194, 4.048, 1.029, 0.1262], [7.278, -2.216, 0.915, 0.1343]],
  med: [[0.235, 0.601, 2.172, 0.1156], [-5.597, 1.141, 1.829, 0.1118], [-1.169, -5.231, 1.658, 0.1169], [5.635, -1.775, 1.543, 0.125], [4.123, 5.785, 1.315, 0.1272], [-6.677, -4.367, 1.143, 0.1323], [-8.621, 5.353, 0.972, 0.1374], [8.659, 2.113, 0.915, 0.1485]],
  long: [[10.921, 3.777, 2.401, 0.1216], [4.765, 0.691, 2.401, 0.1356], [2.305, -4.833, 1.46, 0.1489], [5.124, 6.506, 1.315, 0.1554], [-9.012, -2.064, 1.731, 0.1349], [-8.431, 2.957, 1.307, 0.1689], [-7.605, 8.868, 1.853, 0.1272], [-12.479, 2.699, 1.005, 0.1673], [-6.757, -9.165, 1.466, 0.1352]],
  broad: [[-3.581, 0.248, 2.401, 0.1216], [3.209, -0.655, 2.401, 0.1356], [-1.779, -5.147, 1.679, 0.1462], [-7.083, 4.242, 1.3, 0.2106], [9.508, -0.147, 2.054, 0.1376], [-1.765, 14.181, 1.499, 0.1789], [16.79, 4.194, 1.588, 0.1695], [7.404, 12.562, 1.462, 0.191], [2.348, 17.417, 1.363, 0.1998], [-16.431, 9.865, 2.0, 0.1488], [4.148, -17.191, 1.616, 0.157]],
  wide: [[5.783, -10.448, 2.109, 0.1264], [0.168, -11.215, 1.913, 0.1303], [-3.687, -6.272, 2.401, 0.1216], [-9.036, -4.994, 1.311, 0.1831], [-5.003, -0.184, 1.859, 0.1415], [-8.547, 3.703, 1.682, 0.1604], [-18.731, 3.225, 1.198, 0.2053], [11.076, 2.489, 1.286, 0.1959], [-2.951, 11.513, 1.56, 0.182], [5.381, 8.952, 1.115, 0.215], [-14.606, 8.072, 1.714, 0.148], [18.302, -0.333, 1.624, 0.1714]],
}

type DriftContact = {
  hidden?: boolean
  drift?: SeaDriftVis
  x: number; z: number; r: number; scale: number; top: number; poolY?: number
  /** Drift centre and bounding radius for the cheap reject. */
  cx: number; cz: number; bound: number
  cool: number
}
const driftContacts: DriftContact[] = []
/** Drifts in the cisterns of the seed maze level that is showing. Their entities belong to that level (src/seedMaze/life.ts). */
let poolContacts: DriftContact[] = []
export function setPoolDrifts(clusters: LilyCluster[]): void { poolContacts = clusters.flatMap(driftContactsOf) }
/** Height of a drift's origin above its water. */
export const DRIFT_ABOVE = PAD_ABOVE * 0.6
/** Drifts for the cisterns of one seed maze level. Leaves the level in use alone. */
export function planPoolDrifts(tiles: Placed[], plan: VerticalPrototypePlan, seed: number): LilyCluster[] {
  const was = { cisternPools, clusterSolids }
  storeClusterLevel(tiles, plan)
  const out = CONFIG.lilypads.clusters.enabled ? planLilyClusters(seed, undefined, true).clusters : []
  cisternPools = was.cisternPools; clusterSolids = was.clusterSolids
  return out
}
/** Seed maze: another level now stands in the same sea. The pads stay where they are; those inside its tiles are hidden. */
export function setLilypadSolids(tiles: Placed[], plan: VerticalPrototypePlan, city: ReturnType<typeof planCityBuildings>): void {
  levelTiles = tiles; levelPlan = plan; cachedCity = city
  updateLilypadVisibilityForWater(getWaterLevel())
}

function registerDriftContacts(c: LilyCluster): void { driftContacts.push(...driftContactsOf(c)) }
function driftContactsOf(c: LilyCluster): DriftContact[] {
  const a = c.yaw * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a)
  const sy = Math.min(c.s, 1)
  return CLUSTER_LANDING[c.kind].map(([lx, lz, r, top]) => ({
      x: c.x + (lx * cs + lz * sn) * c.s,
      z: c.z + (-lx * sn + lz * cs) * c.s,
      r: r * c.s,
      // Same ripple size basis as single pads: ripple radius = 0.36 * scale, scale = diameter / 0.82.
      // r includes the outline (r = diameter * 0.414 / 0.7243), so convert back to the nominal diameter.
      scale: (r * c.s) * (0.7243 / 0.414) / (2 * PAD_RADIUS),
      top: PAD_ABOVE * 0.6 + top * sy,
      poolY: c.poolY,
      cx: c.x, cz: c.z, bound: clusterBound(c.kind, c.s),
      cool: 0,
      drift: c.pool < 0 && c.poolY === undefined ? seaDriftVis.find(v => v.x === c.x && v.z === c.z && v.kind === c.kind) : undefined,
  }))
}

/** Same landing test as single pads, per pad inside a drift: ripple centred on that pad, no dip (a drift is one mesh). */
function updateDriftLandings(feet: Vector3, incoming: number, rim: number): boolean {
  for (const list of [driftContacts, poolContacts]) for (const p of list) {
    if (p.hidden) continue
    if (Math.abs(feet.x - p.cx) > p.bound + 1 || Math.abs(feet.z - p.cz) > p.bound + 1) continue
    const top = Math.max(getWaterLevel(), p.poolY ?? -Infinity) + p.top
    if (!atTop(feet.y, top, rim) || Math.hypot(feet.x - p.x, feet.z - p.z) > p.r + rim) continue
    if (p.cool > 0) return true
    const power = Math.min(1, incoming / 9)
    landingRipples(p.x, p.z, .36 * p.scale, power)
    playHopSound(power)
    p.cool = .85
    return true
  }
  return false
}

const CLUSTER_DIR = 'assets/models/LilyPad_01/'
const clusterMask = () => CONFIG.lilypads.colliders ? ColliderLayer.CL_PHYSICS : ColliderLayer.CL_NONE
export const clusterSrc = (kind: ClusterKind, t = getTheme()) => {
  return `${CLUSTER_DIR}LilyCluster_${kind}${t === 'neon' ? '-gold' : t === 'sunset' ? '-mint' : t === 'blue' ? '-lime' : ''}.glb`
}
let spawnedClusters: Array<{ e: Entity; kind: ClusterKind }> = []
let lilyStreamMinY = -Infinity
let lilyFocus = { x: 0, z: 0 }
type LilyStaggerItem =
  | { kind: 'pad'; p: LilyPad; x: number; z: number }
  | { kind: 'cluster'; c: LilyCluster; x: number; z: number }
let lilyQueue: LilyStaggerItem[] = []
let deferredCisternPads: LilyPad[] = []
let deferredCisternClusters: LilyCluster[] = []
let lilyStaggerOn = false
const LILY_PER_FRAME = 24

export function setLilypadStreamContext(minY: number, focus: { x: number; z: number }): void {
  lilyStreamMinY = minY
  lilyFocus = { x: focus.x, z: focus.z }
}

function spawnOneCluster(c: LilyCluster): void {
  const e = engine.addEntity()
  Transform.create(e, {
    parent: padParent(c.poolY),
    position: Vector3.create(c.x, getBaseWaterLevel() + PAD_ABOVE * 0.6, c.z),
    rotation: Quaternion.fromEulerDegrees(0, c.yaw, 0),
    scale: Vector3.create(c.s, Math.min(c.s, 1), c.s),
  })
  // Walkable: the GLB's invisible LilyCluster_collider node covers every pad in the drift (no extra entities).
  GltfContainer.create(e, { src: clusterSrc(c.kind), visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: clusterMask() })
  GltfNodeModifiers.create(e, { modifiers: [{ path: '', castShadows: false }] })
  spawnedClusters.push({ e, kind: c.kind })
  registerDriftContacts(c)
  if (c.pool < 0 && c.poolY === undefined) {
    seaDriftVis.push({ e, kind: c.kind, x: c.x, z: c.z, yaw: c.yaw, s: c.s, hidden: false, circles: clusterWorldCircles(c) })
  }
}

function clearClusters(): void {
  driftContacts.length = 0
  clusterReloads = []
  lilyQueue = []
  deferredCisternPads = []
  deferredCisternClusters = []
  if (lilyStaggerOn) {
    engine.removeSystem('lilypad-stagger')
    lilyStaggerOn = false
  }
  for (const c of spawnedClusters) engine.removeEntity(c.e)
  spawnedClusters = []
}

/** Cluster GLBs swapped by a theme change: re-apply the collider mask once the new file has loaded. */
let clusterReloads: Entity[] = []
let clusterReloadPump = false
function pumpClusterReloads(): void {
  clusterReloads = clusterReloads.filter(e => {
    if (!GltfContainer.getOrNull(e)) return false
    const st = GltfContainerLoadingState.getOrNull(e)?.currentState
    if (st === LoadingState.FINISHED) {
      setMask(e, seaDriftVis.find(v => v.e === e)?.hidden ? 0 : clusterMask())
      return false
    }
    return st !== LoadingState.NOT_FOUND && st !== LoadingState.FINISHED_WITH_ERROR
  })
  if (!clusterReloads.length) { engine.removeSystem('lilycluster-theme-colliders'); clusterReloadPump = false }
}
onThemeChange(() => {
  for (const c of spawnedClusters) {
    const g = GltfContainer.getOrNull(c.e)
    if (!g) continue
    const src = clusterSrc(c.kind)
    if (g.src !== src) deferThemePaint(c.e, () => {
      const gg = GltfContainer.getMutableOrNull(c.e)
      const want = clusterSrc(c.kind)
      if (!gg || gg.src === want) return
      gg.src = want
      clusterReloads.push(c.e)
      if (!clusterReloadPump) { clusterReloadPump = true; engine.addSystem(pumpClusterReloads, 1, 'lilycluster-theme-colliders') }
    })
  }
  if (clusterReloads.length && !clusterReloadPump) { clusterReloadPump = true; engine.addSystem(pumpClusterReloads, 1, 'lilycluster-theme-colliders') }
})


/** Feathered standalone stragglers around sea drifts. Roughly 60% of config.lilypads.count,
 *  placed after the drifts so they can trail outward from each cluster with a distance falloff. */
export function planLilyHalo(seed: number, singles: LilyPad[], clusters: LilyCluster[]): LilyPad[] {
  const L = CONFIG.lilypads
  const total = Math.max(0, Math.round(L.count))
  const want = Math.max(0, total - singles.length)
  const sea = clusters.filter(c => c.pool < 0)
  if (!want || !sea.length) return []
  const rand = rng((seed * 1597334677 + 4242) >>> 0)
  const yCapScale = Math.max(0.1, L.thicknessCapDiameter) / (2 * PAD_RADIUS)
  const gap = 0.9
  const out: LilyPad[] = []
  const driftCircles = clusters.map(c => clusterWorldCircles(c))
  const clear = (x: number, z: number, r: number) => {
    if (!insideWater(x, z, r)) return false
    if (cisternPools.some(p => hitsPier(x, z, r + 1, p.rects))) return false
    for (const circles of driftCircles) for (const [cx, cz, cr] of circles) {
      if (Math.hypot(x - cx, z - cz) < r + cr + gap) return false
    }
    for (const p of singles) if (Math.hypot(x - p.x, z - p.z) < r + p.s * PAD_RADIUS + gap) return false
    for (const p of out) if (Math.hypot(x - p.x, z - p.z) < r + p.s * PAD_RADIUS + gap) return false
    if (fixedPads) for (const p of fixedPads) if (Math.hypot(x - p.x, z - p.z) < r + p.diameter / 2 + gap) return false
    return true
  }
  const bands = (L.bands && L.bands.length ? L.bands : [{ diameterMin: L.diameterMin, diameterMax: L.diameterMax, share: 1 }])
  const pickScale = () => {
    const b = bands[Math.floor(rand() * bands.length)]
    const lo = Math.max(0.5, Math.min(b.diameterMin, b.diameterMax)), hi = Math.max(lo, b.diameterMin, b.diameterMax)
    return (lo + rand() * (hi - lo)) / (2 * PAD_RADIUS)
  }
  // Round-robin across sea drifts so every cluster gets a feathered halo, not just a few.
  const order = sea.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  let cursor = 0
  let stalled = 0
  const maxTries = Math.max(4000, want * 80)
  for (let tries = 0; out.length < want && tries < maxTries && stalled < sea.length * 40; tries++) {
    const c = sea[order[cursor % order.length]]
    cursor++
    const bound = clusterBound(c.kind, c.s)
    // Distance falloff: u^1.7 puts more stragglers just outside the drift and fewer far out.
    const u = rand()
    const outward = 1.2 + (u ** 1.7) * 20
    const ang = rand() * Math.PI * 2
    // Slight tail bias so the halo is asymmetric rather than a ring.
    const tail = (c.yaw * Math.PI / 180)
    const a = rand() < 0.62 ? tail + (rand() - 0.5) * 1.6 : ang
    const dist = bound + outward
    const s = pickScale()
    const r = s * PAD_RADIUS
    const x = c.x + Math.cos(a) * dist
    const z = c.z + Math.sin(a) * dist
    if (!clear(x, z, r)) { stalled++; continue }
    stalled = 0
    out.push({ x, z, s, yaw: rand() * 360, sy: Math.min(s, yCapScale) })
  }
  return out
}

function addSinglePad(p: LilyPad, offset = 0, crossing = false): void {
  const cap = Math.max(.1, CONFIG.lilypads.thicknessCapDiameter) / (2*PAD_RADIUS)
  const k = spawned.length
  const e = engine.addEntity()
  const y = getBaseWaterLevel() + PAD_ABOVE + offset
  const root = padParent(p.poolY)
  const sy = p.sy ?? Math.min(p.s,cap)
  const angle = p.yaw*Math.PI/180
  contacts.push({e,root,x:p.x,z:p.z,scale:p.s,cos:Math.cos(angle),sin:Math.sin(angle),
    height:PAD_ABOVE+offset+.0214265*sy,poolY:p.poolY})
  Transform.create(e, {
    parent: root,
    position: Vector3.create(p.x, y, p.z),
    rotation: Quaternion.fromEulerDegrees(0, p.yaw, 0),
    scale: Vector3.create(p.s, sy, p.s),
  })
  GltfContainer.create(e, { src: padSrc(), visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: padMask() })
  GltfNodeModifiers.create(e, { modifiers: [{ path: '', castShadows: false }] })
  if (CONFIG.lilypads.bob) {
    const up = (k % 2) === 0
    const start = Vector3.create(p.x, up ? y - BOB_AMOUNT : y + BOB_AMOUNT, p.z)
    const end = Vector3.create(p.x, up ? y + BOB_AMOUNT : y - BOB_AMOUNT, p.z)
    Tween.create(e, { mode: Tween.Mode.Move({ start, end }), duration: BOB_MS, easingFunction: EasingFunction.EF_EASESINE })
    TweenSequence.create(e, { sequence: [{ mode: Tween.Mode.Move({ start: end, end: start }), duration: BOB_MS, easingFunction: EasingFunction.EF_EASESINE }], loop: TweenLoop.TL_YOYO })
  }
  spawned.push(e)
  if (!crossing && p.poolY === undefined) {
    seaPadVis.push({ e, x: p.x, z: p.z, r: p.s * PAD_RADIUS, s: p.s, sy, y, yaw: p.yaw, hidden: false, bob: CONFIG.lilypads.bob, bobUp: (k % 2) === 0 })
    contacts[contacts.length - 1].vis = seaPadVis[seaPadVis.length - 1]
  }
}

function pumpLilyStagger(): void {
  if (!lilyQueue.length) {
    engine.removeSystem('lilypad-stagger')
    lilyStaggerOn = false
    updateLilypadVisibilityForWater(getWaterLevel())
    return
  }
  const n = Math.min(LILY_PER_FRAME, lilyQueue.length)
  for (let i = 0; i < n; i++) {
    const item = lilyQueue.shift()!
    if (item.kind === 'pad') addSinglePad(item.p)
    else spawnOneCluster(item.c)
  }
  if (!lilyQueue.length) {
    engine.removeSystem('lilypad-stagger')
    lilyStaggerOn = false
    updateLilypadVisibilityForWater(getWaterLevel())
  }
}

function ensureLilyStagger(): void {
  if (lilyQueue.length && !lilyStaggerOn) {
    lilyStaggerOn = true
    engine.addSystem(pumpLilyStagger, 1, 'lilypad-stagger')
  }
}

export function revealLilypadsDownTo(minY: number, fx: number, fz: number): number {
  let n = 0
  const ready: LilyStaggerItem[] = []
  if (deferredCisternPads.length) {
    const keep: LilyPad[] = []
    for (const p of deferredCisternPads) {
      if ((p.poolY ?? Infinity) >= minY) { ready.push({ kind: 'pad', p, x: p.x, z: p.z }); n++ }
      else keep.push(p)
    }
    deferredCisternPads = keep
  }
  if (deferredCisternClusters.length) {
    const keep: LilyCluster[] = []
    for (const c of deferredCisternClusters) {
      if ((c.poolY ?? Infinity) >= minY) { ready.push({ kind: 'cluster', c, x: c.x, z: c.z }); n++ }
      else keep.push(c)
    }
    deferredCisternClusters = keep
  }
  if (ready.length) {
    ready.sort((a, b) => ((a.x - fx) ** 2 + (a.z - fz) ** 2) - ((b.x - fx) ** 2 + (b.z - fz) ** 2))
    for (const item of ready) lilyQueue.push(item)
    ensureLilyStagger()
  }
  return n
}

function spawn(seed: number): void {
  clear()
  if (!CONFIG.lilypads.enabled || !CONFIG.water.enabled) return
  const openPads = fixedPads && !keepAmbient ? [] : planLilypads(seed).flatMap(c => c.pads)
  let pads = openPads
  let plannedClusters: LilyCluster[] = []
  let clusterStats: Record<string, number> | null = null
  if (!(fixedPads && !keepAmbient)) {
    const res = CONFIG.lilypads.clusters.enabled ? planLilyClusters(seed, openPads) : { clusters: [], stats: {} }
    plannedClusters = res.clusters
    clusterStats = res.stats
    pads = openPads.concat(planLilyHalo(seed, openPads, plannedClusters))
  } else if (CONFIG.lilypads.clusters.enabled) {
    const res = planLilyClusters(seed, openPads)
    plannedClusters = res.clusters
    clusterStats = res.stats
  }
  fixedPads?.forEach((p,k) => addSinglePad({
    x:p.x, z:p.z, s:p.diameter/(2*PAD_RADIUS), yaw:p.yaw ?? (k*113)%360,
  },p.yOffset, true))
  const fx = lilyFocus.x, fz = lilyFocus.z
  const seaQueue: LilyStaggerItem[] = []
  for (const p of pads) {
    if (p.poolY !== undefined && p.poolY < lilyStreamMinY) deferredCisternPads.push(p)
    else seaQueue.push({ kind: 'pad', p, x: p.x, z: p.z })
  }
  for (const c of plannedClusters) {
    if (c.poolY !== undefined && c.poolY < lilyStreamMinY) deferredCisternClusters.push(c)
    else seaQueue.push({ kind: 'cluster', c, x: c.x, z: c.z })
  }
  seaQueue.sort((a, b) => ((a.x - fx) ** 2 + (a.z - fz) ** 2) - ((b.x - fx) ** 2 + (b.z - fz) ** 2))
  const immCount = Math.min(24, seaQueue.length)
  for (let i = 0; i < immCount; i++) {
    const item = seaQueue[i]
    if (item.kind === 'pad') addSinglePad(item.p)
    else spawnOneCluster(item.c)
  }
  for (let i = immCount; i < seaQueue.length; i++) lilyQueue.push(seaQueue[i])
  ensureLilyStagger()
  updateLilypadVisibilityForWater(getWaterLevel())
  if (clusterStats && CONFIG.lilypads.clusters.enabled) {
    console.log(`[LilyClusters] seed ${seed}: ${plannedClusters.length} clusters (${clusterStats.padsInClusters} pads) — cistern ${clusterStats.cistern} in ${clusterStats.poolsCovered}/${clusterStats.pools} pools, shore ${clusterStats.shore}, around big pads ${clusterStats.pads}, open ${clusterStats.open}`)
  }
  console.log(`[Lilypads] seed ${seed}: ${pads.length + (fixedPads?.length ?? 0)} pads including ${fixedPads?.length ?? 0} crossing pads (immediate ${spawned.length}, queued ${lilyQueue.length}, deferred ${deferredCisternPads.length + deferredCisternClusters.length})`)
}


const DECK_TOP = 0.25 * TILE_SCALE
const WALL_TOP_NATIVE = 4.25

type SeaPadVis = {
  e: Entity
  x: number
  z: number
  r: number
  s: number
  sy: number
  y: number
  yaw: number
  hidden: boolean
  bob: boolean
  bobUp: boolean
}
type SeaDriftVis = {
  e: Entity
  kind: ClusterKind
  x: number
  z: number
  yaw: number
  s: number
  hidden: boolean
  circles: Array<[number, number, number]>
}
const seaPadVis: SeaPadVis[] = []
const seaDriftVis: SeaDriftVis[] = []
let lastVisY = Number.NaN

function circleHitsRect(x: number, z: number, r: number, o: Rect): boolean {
  const cx = Math.max(o.x0, Math.min(x, o.x1)), cz = Math.max(o.z0, Math.min(z, o.z1))
  return (x - cx) ** 2 + (z - cz) ** 2 < r * r
}

function tileFootprintAt(p: { type: Placed['type']; r: number; x: number; z: number; y: number; lat?: 1; model?: string }, waterY: number): Rect | null {
  const key = modelKey(p as Placed)
  const table = FOOTPRINTS[key] ?? (key.includes('ruin') ? FOOTPRINTS['tile32-cross'] : undefined)
  if (!table) return null
  const deckTop = p.y + DECK_TOP
  if (waterY > deckTop + 0.35) return null
  if (waterY < -0.35 + BEVY_TEST_Y_OFFSET) return null
  const depth = p.y - waterY
  const i = Math.max(0, Math.min(table.length - 1, Math.floor(depth)))
  const [lx0, lx1, lz0, lz1] = table[i]
  const [dx, dz] = ROT_OFFSET[p.r]
  const ox = p.x * CELL + dx + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
  const oz = p.z * CELL + dz + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
  const corners: [number, number][] = [[lx0, lz0], [lx1, lz0], [lx0, lz1], [lx1, lz1]].map(([x, z]) => rotateLocal(x, z, p.r))
  const xs = corners.map((c) => c[0] + ox), zs = corners.map((c) => c[1] + oz)
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
}

function activeSolids(waterY: number): Rect[] {
  const out: Rect[] = []
  const city = levelPlan ? (cachedCity ??= planCityBuildings(levelPlan)) : null
  const upgrades = new Map((city?.upgrades ?? []).map(u => [u.index, u]))
  levelTiles.forEach((p, i) => {
    const u = upgrades.get(i)
    const tile = u ? { ...p, type: u.to, r: u.r } : p
    const r = tileFootprintAt(tile, waterY)
    if (r) out.push(r)
  })
  if (city) {
    for (const t of city.tiles) {
      const r = tileFootprintAt(t, waterY)
      if (r) out.push(r)
    }
    for (const t of city.ruins ?? []) {
      const r = tileFootprintAt(t as unknown as Placed, waterY)
      if (r) out.push(r)
    }
    for (const w of city.walls) {
      const top = w.y + WALL_TOP_NATIVE * TILE_SCALE
      if (waterY >= w.bottomY - 0.35 && waterY <= top + 0.35) out.push(cityWallBox(w))
    }
    for (const roof of city.roofs) {
      if (waterY >= roof.bottomY - 0.35 && waterY <= roof.top + 0.35) {
        out.push({ x0: roof.x - 22, x1: roof.x + 22, z0: roof.z - 22, z1: roof.z + 22 })
      }
    }
    for (const pool of city.pools) {
      const top = pool.walkTopY
      if (waterY > top + 0.35 || waterY < -0.35 + BEVY_TEST_Y_OFFSET) continue
      for (const w of pool.walls) out.push(cisternWallBox(w, TILE_SCALE))
    }
    const filled = [...Object.values(levelPlan!.bowls), ...(levelPlan!.courts ?? [])] as Array<{ x: number; z: number; top?: number }>
    for (const b of filled) {
      const top = b.top ?? 0
      if (waterY >= top - 2 - 0.35 && waterY <= top + 0.35) out.push(square(b, 22))
    }
  }
  return out
}

function hitsActive(x: number, z: number, r: number, solidsNow: Rect[]): boolean {
  const rr = r + CONFIG.lilypads.pierGap
  for (const o of solidsNow) if (circleHitsRect(x, z, rr, o)) return true
  return false
}

/** hitsActive for many circles: the solids are sorted into 64 m squares first. */
function activeTest(solidsNow: Rect[]): (x: number, z: number, r: number) => boolean {
  const squares = new Map<number, Rect[]>(), sq = (v: number) => Math.floor(v / 64) + 64, gap = CONFIG.lilypads.pierGap
  for (const o of solidsNow) for (let i = sq(o.x0); i <= sq(o.x1); i++) for (let j = sq(o.z0); j <= sq(o.z1); j++) {
    const k = i * 1024 + j, list = squares.get(k)
    if (list) list.push(o); else squares.set(k, [o])
  }
  return (x, z, r) => {
    const rr = r + gap
    for (let i = sq(x - rr); i <= sq(x + rr); i++) for (let j = sq(z - rr); j <= sq(z + rr); j++) {
      const list = squares.get(i * 1024 + j)
      if (list) for (const o of list) if (circleHitsRect(x, z, rr, o)) return true
    }
    return false
  }
}

function setPadBob(v: SeaPadVis, on: boolean): void {
  if (!CONFIG.lilypads.bob) return
  if (!on) {
    if (Tween.getOrNull(v.e)) Tween.deleteFrom(v.e)
    if (TweenSequence.getOrNull(v.e)) TweenSequence.deleteFrom(v.e)
    return
  }
  const start = Vector3.create(v.x, v.bobUp ? v.y - BOB_AMOUNT : v.y + BOB_AMOUNT, v.z)
  const end = Vector3.create(v.x, v.bobUp ? v.y + BOB_AMOUNT : v.y - BOB_AMOUNT, v.z)
  Tween.createOrReplace(v.e, { mode: Tween.Mode.Move({ start, end }), duration: BOB_MS, easingFunction: EasingFunction.EF_EASESINE })
  TweenSequence.createOrReplace(v.e, { sequence: [{ mode: Tween.Mode.Move({ start: end, end: start }), duration: BOB_MS, easingFunction: EasingFunction.EF_EASESINE }], loop: TweenLoop.TL_YOYO })
}

function applyPadHidden(v: SeaPadVis, hidden: boolean): void {
  if (v.hidden === hidden && Transform.getOrNull(v.e)) return
  v.hidden = hidden
  const t = Transform.getMutableOrNull(v.e)
  if (!t) return
  if (hidden) {
    setPadBob(v, false)
    t.position.y = -200
    t.scale = Vector3.Zero()
  } else {
    t.position.y = v.y
    t.scale = Vector3.create(v.s, v.sy, v.s)
    setPadBob(v, true)
  }
  const g = GltfContainer.getMutableOrNull(v.e)
  if (g) {
    g.visibleMeshesCollisionMask = 0
    g.invisibleMeshesCollisionMask = hidden ? 0 : padMask()
  }
}

function syncDriftContacts(v: SeaDriftVis): void {
  for (const p of driftContacts) if (p.drift === v) p.hidden = v.hidden
}

function applyDriftHidden(v: SeaDriftVis, hidden: boolean): void {
  if (v.hidden === hidden && Transform.getOrNull(v.e)) return
  v.hidden = hidden
  syncDriftContacts(v)
  const t = Transform.getMutableOrNull(v.e)
  if (!t) return
  if (hidden) {
    t.position.y = -200
    t.scale = Vector3.Zero()
  } else {
    t.position.y = getBaseWaterLevel() + PAD_ABOVE * 0.6
    t.scale = Vector3.create(v.s, Math.min(v.s, 1), v.s)
  }
  const g = GltfContainer.getMutableOrNull(v.e)
  if (g) {
    g.visibleMeshesCollisionMask = 0
    g.invisibleMeshesCollisionMask = hidden ? 0 : clusterMask()
  }
}

/** Hide sea pads and sea drifts that would be half-covered by solids at the current water height. */
export function updateLilypadVisibilityForWater(waterY: number): void {
  const hits = activeTest(activeSolids(waterY))
  for (const v of seaPadVis) applyPadHidden(v, hits(v.x, v.z, v.r))
  for (const v of seaDriftVis) {
    const hit = v.circles.some(([x, z, r]) => hits(x, z, r))
    applyDriftHidden(v, hit)
  }
  lastVisY = waterY
}

export function seaPadVisibilityAt(waterY: number): { singlesVisible: number; singlesHidden: number; driftsVisible: number; driftsHidden: number; visibleHits: number } {
  const solidsNow = activeSolids(waterY)
  let singlesVisible = 0, singlesHidden = 0, driftsVisible = 0, driftsHidden = 0, visibleHits = 0
  for (const v of seaPadVis) {
    const hidden = hitsActive(v.x, v.z, v.r, solidsNow)
    if (hidden) singlesHidden++
    else {
      singlesVisible++
      if (hitsActive(v.x, v.z, v.r, solidsNow)) visibleHits++
    }
  }
  for (const v of seaDriftVis) {
    const hidden = v.circles.some(([x, z, r]) => hitsActive(x, z, r, solidsNow))
    if (hidden) driftsHidden++
    else {
      driftsVisible++
      if (v.circles.some(([x, z, r]) => hitsActive(x, z, r, solidsNow))) visibleHits++
    }
  }
  return { singlesVisible, singlesHidden, driftsVisible, driftsHidden, visibleHits }
}


/** Headless check: planned sea pads / sea drifts and whether each would be hidden at waterY. */
export function planSeaVisibility(seed: number, waterY: number) {
  const openPads = fixedPads && !keepAmbient ? [] : planLilypads(seed).flatMap(c => c.pads)
  const planned = planLilyClusters(seed, openPads)
  const halo = fixedPads && !keepAmbient ? [] : planLilyHalo(seed, openPads, planned.clusters)
  const solidsNow = activeSolids(waterY)
  const singles = openPads.concat(halo).filter(p => p.poolY === undefined).map(p => ({
    x: p.x, z: p.z, r: p.s * PAD_RADIUS, hidden: hitsActive(p.x, p.z, p.s * PAD_RADIUS, solidsNow),
  }))
  const cisternSingles = openPads.filter(p => p.poolY !== undefined).length
  const drifts = planned.clusters.filter(c => c.pool < 0 && c.poolY === undefined).map(c => {
    const circles = clusterWorldCircles(c)
    return { circles, hidden: circles.some(([x, z, r]) => hitsActive(x, z, r, solidsNow)) }
  })
  let visibleHits = 0
  for (const p of singles) if (!p.hidden && hitsActive(p.x, p.z, p.r, solidsNow)) visibleHits++
  for (const d of drifts) if (!d.hidden && d.circles.some(([x, z, r]) => hitsActive(x, z, r, solidsNow))) visibleHits++
  return { singles, drifts, cisternSingles, clusters: planned.clusters, stats: planned.stats, solids: solidsNow.length, visibleHits }
}

let builtVersion = -1
let builtWaterVersion = -1
/** Core-loop drain: ambient pads hang under this root, which follows the live water height (pads keep their own bob tweens). */
let padRoot: Entity | null = null
let built = false
function followLilypadWater(): void {
  if (!padRoot) return
  const sea = getWaterLevel(), base = getBaseWaterLevel()
  const move = (root: Entity, dy: number) => {
    if (Math.abs(Transform.get(root).position.y - dy) > 1e-4) Transform.getMutable(root).position.y = dy
  }
  move(padRoot, sea - base)
  for (const [poolY, root] of poolRoots) move(root, Math.max(sea, poolY) - base)
}

/** Generation swap: replace the outgoing pads and place the incoming ones at the restored water height now. */
export function syncLilypadsForTeleport(x: number, z: number): void {
  lilyFocus = { x, z }
  followLilypadWater()
  if (!built) return
  builtVersion = levelVersion
  builtWaterVersion = getWaterLevelVersion()
  spawn(CONFIG.lilypads.seed > 0 ? CONFIG.lilypads.seed : levelSeed)
  followLilypadWater()
  updateLilypadVisibilityForWater(getWaterLevel())
}

export function setupLilypads(): void {
  if (built || !CONFIG.lilypads.enabled) return
  built = true
  initHopSound()
  // Preload the gold lily pad variant (hidden, zero scale) so the first d20 swap does not wait for a download.
  const warm = engine.addEntity()
  Transform.create(warm, { position: Vector3.create(0, -50, 0), scale: Vector3.Zero() })
  GltfContainer.create(warm, { src: PAD_GOLD_SRC, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  // Same for the mint (sunset scheme) variant.
  const warmMint = engine.addEntity()
  Transform.create(warmMint, { position: Vector3.create(0, -50, 0), scale: Vector3.Zero() })
  GltfContainer.create(warmMint, { src: PAD_MINT_SRC, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  padRoot = engine.addEntity()
  Transform.create(padRoot, { position: Vector3.Zero() })
  engine.addSystem(followLilypadWater, 6, 'lilypads-follow-water')
  engine.addSystem(() => {
    if ((levelVersion === builtVersion && getWaterLevelVersion() === builtWaterVersion) || levelVersion === 0) return
    builtVersion = levelVersion
    builtWaterVersion = getWaterLevelVersion()
    spawn(CONFIG.lilypads.seed > 0 ? CONFIG.lilypads.seed : levelSeed)
  }, 7, 'lilypads')
  engine.addSystem(updateLandings, 8, 'lilypad-landings')
  engine.addSystem(() => {
    const sea = getWaterLevel()
    if (Number.isNaN(lastVisY) || Math.abs(sea - lastVisY) > 0.25) updateLilypadVisibilityForWater(sea)
  }, 7, 'lilypads-stage-visibility')
}
