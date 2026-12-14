/**
 * lilypads.ts — Flagtag's lilypad (assets/models/LilyPad_01) scattered across the whole water.
 *
 * Large, sparse, unclustered version: single pads of 2-4 m diameter (config.lilypads.diameterMin/Max) placed by uniform
 * random sampling with a minimum edge-to-edge gap (config.lilypads.minGap) and random yaw, up to config.lilypads.count.
 * Each pad is tested on its own against the tile footprints and the water/scene bounds; only pads that overlap are dropped.
 * Each pad is ONE entity loading the real file assets/models/LilyPad_01/LilyPad_01.glb, scaled to its 2-4 m diameter,
 * with random yaw, no collision, and the Flagtag bob.
 *
 * Pier clearance uses the tile's real footprint at the water level: the tiles32_tall meshes are wide just under the deck
 * (the deck outline, up to the full 64 m cell) and narrow to the 20 m pier about 26 m down. The lowest-level tiles sit only
 * ~1 m above the water and their underside reaches down through the water line, so their deck outline is excluded too;
 * higher tiles exclude only their pier.
 *
 * Flagtag bob (±0.06 m, 3 s each way) is kept per pad, with alternating phase between pads.
 * Placement is deterministic from config.lilypads.seed, or the level seed when that is 0. Client only.
 */
import { engine, Entity, Transform, GltfContainer, Tween, TweenSequence, EasingFunction, TweenLoop } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { CELL, MAZE_ORIGIN, Placed, ROT_OFFSET } from '../level/generator'
import { TILES } from '../level/tiles'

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
  const depth = p.y - CONFIG.water.y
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

/** Called by session.ts whenever a level is built. */
export function setLilypadLevel(tiles: Placed[], seed: number): void {
  obstacles = []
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

function hitsPier(x: number, z: number, r: number): boolean {
  for (const o of obstacles) {
    const cx = Math.max(o.x0, Math.min(x, o.x1)), cz = Math.max(o.z0, Math.min(z, o.z1))
    if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true
  }
  return false
}

export type LilyPad = { x: number; z: number; s: number; yaw: number }
export type LilyChunk = { cx: number; cz: number; pads: LilyPad[] }

/** Region side (m). 768 / 256 = 3, so at most 9 region entities. */
const REGION = 256
/** Bounding radius of the pad mesh at scale 1 (m). Diameter at scale s is about 0.82 * s. */
const PAD_RADIUS = 0.41

/**
 * Uniform random scatter of single pads: random positions over the whole water, random yaw, diameter between
 * diameterMin and diameterMax. A candidate is kept only if the whole pad is inside the water, clear of every tile
 * footprint at the water level (piers, and the deck outline of lowest-level tiles), and at least minGap metres
 * (edge to edge) from every pad already placed. Sampling stops at config.lilypads.count pads; for circular water the
 * count is scaled by the water area so the density stays the same.
 */
export function planLilypads(seed: number): LilyChunk[] {
  const L = CONFIG.lilypads
  const rand = rng((seed * 2654435761 + 777) >>> 0)
  const S = sceneSize()
  const dMin = Math.max(0.5, Math.min(L.diameterMin, L.diameterMax))
  const dMax = Math.max(dMin, L.diameterMin, L.diameterMax)
  const sMin = dMin / (2 * PAD_RADIUS)
  const sMax = dMax / (2 * PAD_RADIUS)
  const gap = Math.max(0, L.minGap)
  let target = Math.max(0, Math.round(L.count))
  if (CONFIG.water.shape === 'circle') {
    const circleArea = Math.PI * Math.max(0, waterSize() / 2 - 0.5) ** 2
    target = Math.round(target * Math.min(1, circleArea / (S - 1) ** 2))
  }
  const pads: LilyPad[] = []
  const maxTries = Math.max(1000, target * 400)
  for (let tries = 0; pads.length < target && tries < maxTries; tries++) {
    const s = sMin + rand() * (sMax - sMin)
    const r = s * PAD_RADIUS
    const x = rand() * S
    const z = rand() * S
    const yaw = rand() * 360
    if (!insideWater(x, z, r) || hitsPier(x, z, r)) continue
    let close = false
    for (const p of pads) {
      if (Math.hypot(x - p.x, z - p.z) < r + p.s * PAD_RADIUS + gap) { close = true; break }
    }
    if (!close) pads.push({ x, z, s, yaw })
  }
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

let spawned: Entity[] = []
function clear(): void {
  for (const e of spawned) engine.removeEntity(e)
  spawned = []
}

/** One entity per pad, loading the real LilyPad_01.glb file (the first lilypad version rendered this way). */
function spawn(seed: number): void {
  clear()
  if (!CONFIG.lilypads.enabled || !CONFIG.water.enabled) return
  const pads = planLilypads(seed).flatMap((c) => c.pads)
  const y = CONFIG.water.y + PAD_ABOVE
  pads.forEach((p, k) => {
    const e = engine.addEntity()
    Transform.create(e, {
      position: Vector3.create(p.x, y, p.z),
      rotation: Quaternion.fromEulerDegrees(0, p.yaw, 0),
      scale: Vector3.create(p.s, p.s, p.s),
    })
    // Colliders as in Flagtag: the model's LilyPad_01_collider node (physics + pointer) is walkable when enabled.
    GltfContainer.create(e, { src: PAD_SRC, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: CONFIG.lilypads.colliders ? 3 : 0 })
    if (CONFIG.lilypads.bob) {
      const up = (k % 2) === 0
      const start = Vector3.create(p.x, up ? y - BOB_AMOUNT : y + BOB_AMOUNT, p.z)
      const end = Vector3.create(p.x, up ? y + BOB_AMOUNT : y - BOB_AMOUNT, p.z)
      Tween.create(e, { mode: Tween.Mode.Move({ start, end }), duration: BOB_MS, easingFunction: EasingFunction.EF_EASESINE })
      TweenSequence.create(e, {
        sequence: [{ mode: Tween.Mode.Move({ start: end, end: start }), duration: BOB_MS, easingFunction: EasingFunction.EF_EASESINE }],
        loop: TweenLoop.TL_YOYO,
      })
    }
    spawned.push(e)
  })
  console.log('[Lilypads] seed ' + seed + ': ' + pads.length + ' pad entities (' + CONFIG.water.shape + ' water)')
}

let builtVersion = -1
let built = false
export function setupLilypads(): void {
  if (built || !CONFIG.lilypads.enabled) return
  built = true
  engine.addSystem(() => {
    if (levelVersion === builtVersion || levelVersion === 0) return
    builtVersion = levelVersion
    spawn(CONFIG.lilypads.seed > 0 ? CONFIG.lilypads.seed : levelSeed)
  }, 7, 'lilypads')
}