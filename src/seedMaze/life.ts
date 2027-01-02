/**
 * life.ts - what makes each seed its own place: water colour, lily pads, hanging plants, koi, dragonflies, gulls, and their
 * sounds. All of it is the daily game's code and colours (client/themeState.ts); S4 has its own colours, 'blue'.
 *
 * What a swap costs: hanging plants and cistern pads belong to their seed, come and go with it (client.ts) and move with its
 * root. The sea and its pads are shared; they change colour, a few pads a frame and the nearest first, and pads inside the new
 * seed's tiles are hidden. Koi and gulls stay and are given new places, some frames later and not in the same frame.
 */
import { engine, Entity, GltfContainer, GltfNodeModifiers, Transform, ColliderLayer } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { buildAmbientLife, setPrebuiltFlyPoints } from '../client/ambientLife'
import { clusterSrc, DRIFT_ABOVE, LilyCluster, planPoolDrifts, setLilypadLevel, setLilypadSolids, setPoolDrifts } from '../client/lilypads'
import { MOSS_SRC } from '../client/moss'
import { buildSeagulls } from '../client/seagulls'
import { setTheme, Theme } from '../client/themeState'
import { THEME_RIPPLE } from '../client/themeRipple'
import { getWaterLevel } from '../client/water'
import { setLapLevel, syncWaterLapForTeleport } from '../client/waterLap'
import { setLapBarriers, setLapPools, setLapWalls } from '../client/waterLapPlan'
import { gullSolidsFor } from '../level/gullSolids'
import type { Solids } from '../level/seagullBrain'
import { cityWallBox, CityPlan, CityWall } from '../level/cityPlan'
import { MIN_Y, TILE_SCALE } from '../level/generator'
import type { VerticalPrototypePlan } from '../level/prototypeGen'
import { fliesFor, partsFor, plantsFor, Pool, poolsFor, SEED_IDS, SeedId, tilesFor, WATERS } from './layout'

/** Colours of each seed: blocks, water and plants. */
export const SEED_THEMES: Record<SeedId, Theme> = { 1: 'default', 2: 'sunset', 3: 'neon', 4: 'blue' }
/** A full wall reaches this far below its origin: FULL_NATIVE in cityPlan.ts. */
const WALL_DEPTH = 160.25 * TILE_SCALE
/** Frames after a swap in which the new seed gets its shoreline ripples, its koi and its gulls. */
const LAP_FRAME = 2, KOI_FRAME = 12, GULL_FRAME = 30

interface Habitat {
  plan: VerticalPrototypePlan; city: CityPlan; pools: Pool[]
  root: Entity; ents: Entity[]; solids: Solids; plants: { e: Entity; model: string }[]
  /** e: null while the cistern is under water. */
  drifts: { e: Entity | null; c: LilyCluster }[]
  standing: boolean
}
const habitats = {} as Record<SeedId, Habitat>
let active: SeedId = 1
/** Frames since the last swap; stops counting once everything is in. */
let since = Infinity

/** The seed as the daily game's wildlife code wants it. */
function describe(seed: SeedId): { plan: VerticalPrototypePlan; city: CityPlan; pools: Pool[] } {
  const tiles = tilesFor(seed), pools = poolsFor(seed), parts = partsFor(seed)
  const picks = pools.map(p => ({ center: { x: p.x, z: p.z }, walkTopY: p.y + MIN_Y + 0.25 * TILE_SCALE - CONFIG.water.y, deckLevel: 0, holes: [], walls: [], pools: [p] }))
  const walls = parts.filter(p => p.src.includes('/archinfill/')).map((p): CityWall => ({ x: p.x, y: p.y, z: p.z, r: Math.round(p.yaw / 90) & 3, src: p.src, bottomY: p.y - WALL_DEPTH, shortened: false, owner: 'building' }))
  // Platforms, roofs and bowls: solid squares as far as pads and fish are concerned.
  const bowls = Object.fromEntries(parts.filter(p => /\/pinkzone\/|tower04-cap/.test(p.src)).map((p, i) => [i, { x: p.x, z: p.z, top: p.y + 0.5, deckLevel: 0 }]))
  return {
    pools,
    plan: { tiles, stageWaters: WATERS, bowls, courts: [], pools: picks, lilypads: [] } as unknown as VerticalPrototypePlan,
    city: { tiles: [], walls, pools: picks, roofs: [], ruins: [], upgrades: [] } as unknown as CityPlan,
  }
}

/** What lives in a seed and where; nothing is placed yet. ents: the seed's models, which gulls sit on, filled by client.ts. */
export function describeLife(seed: SeedId, root: Entity, ents: Entity[]): void {
  const d = describe(seed)
  habitats[seed] = { ...d, root, ents, solids: gullSolidsFor(partsFor(seed)), plants: [], drifts: planPoolDrifts(d.plan.tiles, d.plan, seed * 7919 + 1).map(c => ({ e: null, c })), standing: false }
}
/** Steps that place a seed's hanging plants and cistern pads. */
export function plantingSteps(seed: SeedId): (() => void)[] {
  const theme = SEED_THEMES[seed], h = habitats[seed], { root } = h
  return [...plantsFor(seed).map(p => () => {
    const e = engine.addEntity()
    Transform.create(e, { parent: root, position: Vector3.create(p.x, p.y, p.z), rotation: Quaternion.fromEulerDegrees(0, p.yaw, 0), scale: Vector3.create(p.sx, p.sy, p.sz) })
    GltfContainer.create(e, { src: MOSS_SRC[theme][p.model as keyof typeof MOSS_SRC[Theme]], visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    h.plants.push({ e, model: p.model })
  }), () => { h.standing = true }]
}
/** The plants and pads of a seed that is being taken out. */
export function unplant(seed: SeedId): Entity[] {
  const h = habitats[seed], out = [...h.plants.map(p => p.e), ...h.drifts.flatMap(d => d.e ?? [])]
  h.plants = []
  h.standing = false
  for (const d of h.drifts) d.e = null
  return out
}
function pad(seed: SeedId, c: LilyCluster): Entity {
    const e = engine.addEntity()
    Transform.create(e, { parent: habitats[seed].root, position: Vector3.create(c.x, c.poolY! + DRIFT_ABOVE, c.z), rotation: Quaternion.fromEulerDegrees(0, c.yaw, 0), scale: Vector3.create(c.s, Math.min(c.s, 1), c.s) })
    GltfContainer.create(e, { src: clusterSrc(c.kind, SEED_THEMES[seed]), visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: CONFIG.lilypads.colliders ? ColliderLayer.CL_PHYSICS : ColliderLayer.CL_NONE })
    GltfNodeModifiers.create(e, { modifiers: [{ path: '', castShadows: false }] })
    return e
}

/** Cistern pads are there while the sea is below their cistern, a few more or fewer each frame. */
function floatDrifts(force = false): void {
  const h = habitats[active], sea = getWaterLevel()
  let changed = force
  for (const s of SEED_IDS) if (habitats[s].standing && floatSeed(s, sea) && s === active) changed = true
  if (changed) setPoolDrifts(h.drifts.filter(d => d.e !== null).map(d => d.c))
}
function floatSeed(seed: SeedId, sea: number): boolean {
  const h = habitats[seed]
  let n = 0
  for (const d of h.drifts) {
    const on = d.c.poolY! > sea + 0.05
    if ((d.e !== null) === on) continue
    if (on) d.e = pad(seed, d.c)
    else { engine.removeEntity(d.e!); d.e = null }
    if (++n >= CONFIG.seedMaze.padsPerFrame) break
  }
  return n > 0
}

/** The world is now this seed. */
export function enterSeed(seed: SeedId): void {
  active = seed
  const h = habitats[seed]
  setTheme(SEED_THEMES[seed])
  setLilypadSolids(h.plan.tiles, h.plan, h.city)
  floatDrifts(true)
  // The old shoreline goes at once; its ripples would lie on open water.
  setLapLevel([])
  since = 0
}
/** Ripples where the sea meets this seed's piers and walls, and around nothing else: the daily game's own (client/waterLap.ts). */
function shore(): void {
  const h = habitats[active], p = Transform.getOrNull(engine.PlayerEntity)?.position
  setLapPools(h.pools)
  // Every wall reaches the sea bed, those of cisterns included.
  setLapBarriers(h.city.walls.map(w => cityWallBox(w)))
  setLapWalls(h.city.walls)
  setLapLevel(h.plan.tiles)
  if (p) syncWaterLapForTeleport(p.x, p.z)
}

function lifeSystem(): void {
  floatDrifts()
  if (since > GULL_FRAME) return
  since++
  const h = habitats[active]
  if (since === LAP_FRAME) shore()
  if (since === KOI_FRAME) {
    setPrebuiltFlyPoints(fliesFor(active))
    buildAmbientLife(h.plan, h.city, active * 7919 + 1)
  }
  // Gulls bring the wind with them: its sound, and the sway of the hanging plants.
  if (since === GULL_FRAME) buildSeagulls(h.plan, h.city, active * 7919 + 1, getWaterLevel(), -Infinity, h.plants, { root: h.root, ents: h.ents, poolSurfaces: h.pools, day: { w: WATERS }, solids: h.solids })
}

/** Models of the other colours, to be loaded before the first swap. */
export const LIFE_MODELS = SEED_IDS.flatMap(s => (['small', 'med', 'long', 'broad', 'wide'] as const).map(k => clusterSrc(k, SEED_THEMES[s])))
  .concat(SEED_IDS.flatMap(s => Object.values(MOSS_SRC[SEED_THEMES[s]])))
  .concat(['', '-gold', '-mint', '-lime'].map(c => 'assets/models/LilyPad_01/LilyPad_01' + c + '.glb'))
/** After describeLife for every seed. */
export function setupLife(): void {
  // The new colour runs out from the player over the sea.
  const n = CONFIG.seedMaze.padsPerFrame
  Object.assign(THEME_RIPPLE, { enabled: true, durationS: 1.5, startRadiusM: 60, tailS: 1, maxPerFrame: n, tailMaxPerFrame: n, log: false })
  const h = habitats[active]
  // The sea's pads are laid out once, for no seed in particular.
  setLilypadLevel(h.plan.tiles, 1, { ...h.plan, pools: [] } as unknown as VerticalPrototypePlan, h.city)
  floatDrifts(true)
  since = 0
  engine.addSystem(lifeSystem, 0, 'seed-maze-life')
}
