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
import { engine, Entity, Transform, GltfContainer, GltfContainerLoadingState, LoadingState, Tween, TweenSequence, EasingFunction, TweenLoop } from '@dcl/sdk/ecs'
import { isNeon, onThemeChange } from './themeState'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { landingRipples, getWaterLevel, getWaterLevelVersion, getBaseWaterLevel } from './water'
import { CELL, MAZE_ORIGIN, Placed, ROT_OFFSET } from '../level/generator'
import { TILES } from '../level/tiles'
import type { VerticalPrototypePlan } from '../level/prototypeGen'
import { cellCenter, tileWalkBoxes } from '../level/walkBoxes'
import { holeXZ } from '../level/cisternPick'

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
    sites.set(key, {x,z,corners:4,poolY:pool.walkTopY - CONFIG.cisterns.waterDrop})
  }
  const filled = [...Object.values(plan.bowls), ...(plan.courts ?? [])]
  solids = [...tiles.flatMap(tileWalkBoxes), ...filled.map(p => square(p,22))]
  return [...sites.values()].filter(b => b.corners >= 3 &&
    !filled.some(p => Math.abs(b.x-p.x)<44 && Math.abs(b.z-p.z)<44))
}

/** Called by session.ts whenever a level is built. */
export function setLilypadLevel(tiles: Placed[], seed: number, plan?: VerticalPrototypePlan): void {
  fixedPads = null
  keepAmbient = false
  solids = []
  bays = plan ? collectBays(tiles, plan) : []
  obstacles = bays.map(b => square(b, CONFIG.cisterns.waterSize / 2))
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
  return Math.min(s, sceneSize())
}

function insideWater(x: number, z: number, r: number): boolean {
  const S = sceneSize(), c = S / 2, half = waterSize() / 2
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
  let target = Math.max(0, Math.round(L.count))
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
    const draw = rng(seed ^ Math.imul(bay.x, 73856093) ^ Math.imul(bay.z, 19349663))
    const want = L.bayCounts[Math.floor(draw()*L.bayCounts.length)] ?? 0
    // Opposite-grid bays can share a corner in plan. Keep pads out of
    // that overlap so a neighbour cannot fill an intentionally empty bay.
    const neighbours = bays.filter(b => b !== bay &&
      Math.max(Math.abs(b.x-bay.x),Math.abs(b.z-bay.z)) < CONFIG.cisterns.waterSize)
      .map(b => square(b,CONFIG.cisterns.waterSize/2))
    let placed = 0
    for (let i=0; i<40 && placed<want && pads.length<target; i++) {
      const r = 1 + draw()*2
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
      if (!insideWater(x, z, r) || hitsPier(x, z, r)) continue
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
const padSrc = () => isNeon() ? PAD_GOLD_SRC : PAD_SRC
const padMask = () => CONFIG.lilypads.colliders ? 3 : 0
/** Pads whose gold/default GLB is still loading after a theme swap: the collider mask is rewritten once it is in. */
let padReloads: Entity[] = []
let padReloadPump = false
function pumpPadReloads(): void {
  padReloads = padReloads.filter(e => {
    const g = GltfContainer.getOrNull(e)
    if (!g) return false
    const st = GltfContainerLoadingState.getOrNull(e)?.currentState
    if (st === LoadingState.FINISHED) {
      const m = GltfContainer.getMutable(e)
      m.visibleMeshesCollisionMask = 0
      m.invisibleMeshesCollisionMask = padMask()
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
    g.src = src
    padReloads.push(e)
  }
  if (padReloads.length && !padReloadPump) { padReloadPump = true; engine.addSystem(pumpPadReloads, 1, 'lilypad-theme-colliders') }
})

let spawned: Entity[] = []
const poolRoots = new Map<number, Entity>()

type ContactPad = { e: Entity; root: Entity; x: number; z: number; scale: number
  cos: number; sin: number; height: number; poolY?: number }
type Dip = { pad: ContactPad; pivot: Entity; age: number; depth: number }
const contacts: ContactPad[] = []
const dips: Dip[] = []
let previousFeet: number | undefined
let fallSpeed = 0

// Octagonal collider of LilyPad_01.glb in native metres. Rotate the
// footpoint back to pad space, including the longer tip along positive Z.
function onPad(p: ContactPad, x: number, z: number): boolean {
  const dx = x-p.x, dz = z-p.z
  const u = Math.abs(dx*p.cos-dz*p.sin)/p.scale
  const v = (dx*p.sin+dz*p.cos)/p.scale
  const margin = .12/p.scale
  const side = v > 0 ? .304 : .249
  const tip = v > 0 ? .436 : .352
  const width = Math.abs(v) <= side ? .352-.104*Math.abs(v)/side : .248*(tip-Math.abs(v))/(tip-side)
  return Math.abs(v) <= tip+margin && u <= width+margin
}

function updateLandings(dt: number): void {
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
  if (incoming < 1.35 || speed > .85 || speed < -.85 || incoming > 65) return
  for (const p of contacts) {
    const top = Math.max(getWaterLevel(),p.poolY ?? -Infinity) + p.height
    if (Math.abs(feet.y-top) > .145 || !onPad(p,feet.x,feet.z) || dips.some(d => d.pad === p)) continue
    const power = Math.min(1,incoming/9)
    landingRipples(p.x,p.z,.36*p.scale,power)
    const depth = CONFIG.lilypads.landingDip*(.65+.35*power)
    if (depth > 0) {
      const pivot = engine.addEntity()
      Transform.create(pivot,{parent:p.root,position:Vector3.Zero()})
      Transform.getMutable(p.e).parent = pivot
      dips.push({pad:p,pivot,age:0,depth})
    }
    break
  }
}

function clear(): void {
  padReloads = []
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

function spawn(seed: number): void {
  clear()
  if (!CONFIG.lilypads.enabled || !CONFIG.water.enabled) return
  const pads = fixedPads && !keepAmbient ? [] : planLilypads(seed).flatMap(c => c.pads)
  const cap = Math.max(.1, CONFIG.lilypads.thicknessCapDiameter) / (2*PAD_RADIUS)
  function add(p: LilyPad, offset = 0): void {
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
    if (CONFIG.lilypads.bob) {
      const up = (k % 2) === 0
      const start = Vector3.create(p.x, up ? y - BOB_AMOUNT : y + BOB_AMOUNT, p.z)
      const end = Vector3.create(p.x, up ? y + BOB_AMOUNT : y - BOB_AMOUNT, p.z)
      Tween.create(e, { mode: Tween.Mode.Move({ start, end }), duration: BOB_MS, easingFunction: EasingFunction.EF_EASESINE })
      TweenSequence.create(e, { sequence: [{ mode: Tween.Mode.Move({ start: end, end: start }), duration: BOB_MS, easingFunction: EasingFunction.EF_EASESINE }], loop: TweenLoop.TL_YOYO })
    }
    spawned.push(e)
  }
  for (const p of pads) add(p)
  fixedPads?.forEach((p,k) => add({
    x:p.x, z:p.z, s:p.diameter/(2*PAD_RADIUS), yaw:p.yaw ?? (k*113)%360,
  },p.yOffset))
  console.log(`[Lilypads] seed ${seed}: ${spawned.length} pads including ${fixedPads?.length ?? 0} crossing pads`)
}

let builtVersion = -1
let builtWaterVersion = -1
/** Core-loop drain: ambient pads hang under this root, which follows the live water height (pads keep their own bob tweens). */
let padRoot: Entity | null = null
let built = false
export function setupLilypads(): void {
  if (built || !CONFIG.lilypads.enabled) return
  built = true
  // Preload the gold lily pad variant (hidden, zero scale) so the first d20 swap does not wait for a download.
  const warm = engine.addEntity()
  Transform.create(warm, { position: Vector3.create(0, -50, 0), scale: Vector3.Zero() })
  GltfContainer.create(warm, { src: PAD_GOLD_SRC, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  padRoot = engine.addEntity()
  Transform.create(padRoot, { position: Vector3.Zero() })
  engine.addSystem(() => {
    const sea = getWaterLevel(), base = getBaseWaterLevel()
    const move = (root: Entity, dy: number) => {
      if (Math.abs(Transform.get(root).position.y - dy) > 1e-4) Transform.getMutable(root).position.y = dy
    }
    move(padRoot!, sea - base)
    for (const [poolY, root] of poolRoots) move(root, Math.max(sea,poolY) - base)
  }, 6, 'lilypads-follow-water')
  engine.addSystem(() => {
    if ((levelVersion === builtVersion && getWaterLevelVersion() === builtWaterVersion) || levelVersion === 0) return
    builtVersion = levelVersion
    builtWaterVersion = getWaterLevelVersion()
    spawn(CONFIG.lilypads.seed > 0 ? CONFIG.lilypads.seed : levelSeed)
  }, 7, 'lilypads')
  engine.addSystem(updateLandings, 8, 'lilypad-landings')
}