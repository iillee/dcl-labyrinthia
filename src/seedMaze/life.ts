/**
 * life.ts - what makes each seed its own place: water colour, lily pads, hanging plants, koi, dragonflies, gulls, and their
 * sounds. All of it is the daily game's code and colours (client/themeState.ts); S4 has its own colours, 'blue'.
 *
 * What a swap costs: hanging plants and cistern pads belong to their seed and move with its root. The sea and its pads are
 * shared; they change colour, the nearest pads first, and pads inside the new seed's tiles are hidden. Koi and gulls are made
 * anew for the new seed, a few frames later and not in the same frame, so the swap itself stays light.
 */
import { engine, Entity, GltfContainer, GltfNodeModifiers, Transform, ColliderLayer } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { buildAmbientLife, clearAmbientLife, setPrebuiltFlyPoints } from '../client/ambientLife'
import { clusterSrc, DRIFT_ABOVE, LilyCluster, planPoolDrifts, setLilypadLevel, setLilypadSolids, setPoolDrifts } from '../client/lilypads'
import { MOSS_SRC } from '../client/moss'
import { buildSeagulls, clearSeagulls } from '../client/seagulls'
import { setTheme, Theme } from '../client/themeState'
import { THEME_RIPPLE } from '../client/themeRipple'
import { getWaterLevel } from '../client/water'
import { setLapLevel, syncWaterLapForTeleport } from '../client/waterLap'
import { setLapBarriers, setLapPools, setLapWalls } from '../client/waterLapPlan'
import { gullSolidsFor } from '../level/gullSolids'
import type { Solids } from '../level/seagullBrain'
import { warmModels } from '../level/d20Switch'
import { cityWallBox, CityPlan, CityWall } from '../level/cityPlan'
import { MIN_Y, TILE_SCALE } from '../level/generator'
import type { VerticalPrototypePlan } from '../level/prototypeGen'
import { fliesFor, partsFor, plantsFor, Pool, poolsFor, SEED_IDS, SeedId, tilesFor, WATERS } from './layout'

/** Colours of each seed: blocks, water and plants. */
export const SEED_THEMES: Record<SeedId, Theme> = { 1: 'default', 2: 'sunset', 3: 'neon', 4: 'blue' }
/** A full wall reaches this far below its origin: FULL_NATIVE in cityPlan.ts. */
const WALL_DEPTH = 160.25 * TILE_SCALE
/** Frames after a swap in which the new seed gets its shoreline ripples, its koi and its gulls. */
const LAP_FRAME = 1, KOI_FRAME = 3, GULL_FRAME = 8

interface Habitat {
  plan: VerticalPrototypePlan; city: CityPlan; pools: Pool[]
  root: Entity; ents: Entity[]; solids: Solids; plants: { e: Entity; model: string }[]
  drifts: { e: Entity; c: LilyCluster; on: boolean }[]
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

/** Plants and cistern pads of a seed. ents: the seed's models, which gulls sit on. */
export function plantSeed(seed: SeedId, root: Entity, ents: Entity[]): void {
  const theme = SEED_THEMES[seed], h: Habitat = { ...describe(seed), root, ents, solids: gullSolidsFor(partsFor(seed)), plants: [], drifts: [] }
  habitats[seed] = h
  for (const p of plantsFor(seed)) {
    const e = engine.addEntity()
    Transform.create(e, { parent: root, position: Vector3.create(p.x, p.y, p.z), rotation: Quaternion.fromEulerDegrees(0, p.yaw, 0), scale: Vector3.create(p.sx, p.sy, p.sz) })
    GltfContainer.create(e, { src: MOSS_SRC[theme][p.model as keyof typeof MOSS_SRC[Theme]], visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    h.plants.push({ e, model: p.model })
  }
  for (const c of planPoolDrifts(h.plan.tiles, h.plan, seed * 7919 + 1)) {
    const e = engine.addEntity()
    Transform.create(e, { parent: root, position: Vector3.create(c.x, c.poolY! + DRIFT_ABOVE, c.z), rotation: Quaternion.fromEulerDegrees(0, c.yaw, 0), scale: Vector3.Zero() })
    GltfContainer.create(e, { src: clusterSrc(c.kind, theme), visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: CONFIG.lilypads.colliders ? ColliderLayer.CL_PHYSICS : ColliderLayer.CL_NONE })
    GltfNodeModifiers.create(e, { modifiers: [{ path: '', castShadows: false }] })
    h.drifts.push({ e, c, on: false })
  }
}

/** Cistern pads show once the sea is below their cistern. */
function floatDrifts(force = false): void {
  const h = habitats[active], sea = getWaterLevel()
  let changed = force
  for (const d of h.drifts) {
    const on = d.c.poolY! > sea + 0.05
    if (d.on === on) continue
    d.on = on
    changed = true
    Transform.getMutable(d.e).scale = on ? Vector3.create(d.c.s, Math.min(d.c.s, 1), d.c.s) : Vector3.Zero()
  }
  if (changed) setPoolDrifts(h.drifts.filter(d => d.on).map(d => d.c))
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
  clearAmbientLife()
  clearSeagulls()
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

/** After plantSeed for every seed. */
export function setupLife(): void {
  // Pads near the player change colour at once, the rest within half a second.
  Object.assign(THEME_RIPPLE, { enabled: true, durationS: 0.5, startRadiusM: 60, tailS: 0.25, log: false })
  const h = habitats[active]
  // The sea's pads are laid out once, for no seed in particular.
  setLilypadLevel(h.plan.tiles, 1, { ...h.plan, pools: [] } as unknown as VerticalPrototypePlan, h.city)
  // Every colour is ready before the first swap.
  warmModels(SEED_IDS.flatMap(s => (['small', 'med', 'long', 'broad', 'wide'] as const).map(k => clusterSrc(k, SEED_THEMES[s]))).concat('assets/models/LilyPad_01/LilyPad_01-lime.glb'))
  floatDrifts(true)
  since = 0
  engine.addSystem(lifeSystem, 0, 'seed-maze-life')
}
