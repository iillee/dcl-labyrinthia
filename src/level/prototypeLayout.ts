import { finishLiveArchitecture } from './liveArchitecture'
/**
 * Build the selected expedition or legacy vertical layout. Register the
 * bowls, item courts and fixed pools from the same plan as the tile mesh.
 */
import {
  engine, Entity, Transform, ColliderLayer, GltfContainer, GltfContainerLoadingState,
  GltfNodeModifiers, LoadingState, MeshRenderer, MeshCollider, Material,
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { TILE_SCALE, Placed } from './generator'
import { buildLevel, revealLevelTilesDownTo, preloadPortalLevelTiles, tileMaterial } from './render'
import { placePrototypeKeyOrbs, PrototypeOrbLayout, setOrbInfillPieces } from './keyOrb'
import { placePrototypeWinBowl } from './winGate'
import { setWaterLevel, setWaterStageTargets, onWaterDrainStage } from '../client/water'
import { setLilypadLevel, setPrototypeLilypads, setLilypadStreamContext, revealLilypadsDownTo } from '../client/lilypads'
import { setLapLevel } from '../client/waterLap'
import { clearCisterns, placeCisterns, revealCisternsDownTo } from './cisterns'
import { planCityBuildings, cityObstacleBoxes, cityWallBox } from './cityPlan'
import { clearCityBuildings, placeCityBuildings, revealCityBuildingsDownTo, preloadPortalCityBuildings } from './cityBuildings'
import { clearPeakTower, livePeakTower, placePeakTower, placeBowlTerrace } from './peakTower'
import { setLapBarriers, cisternWallBox, setLapWalls } from '../client/waterLapPlan'
import { setCityObstacles } from '../client/lilypads'
import { chestsEnabled } from './expedition'
import { onThemeChange } from '../client/themeState'
import { deferThemePaint } from '../client/themeRipple'
import { resetEquipment } from '../client/abilityState'
import { ExpeditionJob, generateExpedition, generateVerticalPrototype, protoDeckTopY, startExpeditionJob, stepExpeditionJob, tryBuildVerticalPrototype, VERTICAL_PROTOTYPE_MAX_ATTEMPTS, VerticalPrototypePlan } from './prototypeGen'
import { buildMoss, clearMoss, revealMossDownTo } from '../client/moss'
import { buildAmbientLife, clearAmbientLife, revealAmbientLifeDownTo } from '../client/ambientLife'

export { protoDeckTopY }

export function prototypeEnabled(): boolean {
  return !!CONFIG.prototypeLayout?.enabled
}

/** Pixel Wars blue #6A99FC for the Layer 2 Blue bowl (recolors pinkzone-tile-magenta.glb 'bowl' node at runtime). */
const PW_BLUE: [number, number, number] = [106 / 255, 153 / 255, 252 / 255]

const coloredBowlMaterial = (rgb: [number, number, number]): ReturnType<typeof tileMaterial> => ({
  material: {
    $case: 'pbr',
    pbr: {
      albedoColor: Color4.create(rgb[0], rgb[1], rgb[2], 1),
      roughness: 1,
      metallic: 0,
      specularIntensity: 0,
      emissiveColor: Color3.create(rgb[0], rgb[1], rgb[2]),
      emissiveIntensity: 0.25,
    },
  },
})

/** Court pads and the square plates around bowls follow the height gradient, like the floor tiles.
 *  Only the separate 'bowl' node keeps its fixed puzzle colour. */
function bowlModifiers(e: Entity, bowlTint?: [number, number, number]) {
  const mods: { path: string; material: ReturnType<typeof tileMaterial> }[] = [
    { path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.pinkzone.magentaTileSrc, false, Transform.getOrNull(e)?.position.y) },
  ]
  if (bowlTint) mods.push({ path: 'bowl', material: coloredBowlMaterial(bowlTint) })
  return mods
}

let ents: Entity[] = []
/** Bowls / court tiles with their blue flag, so a d20 theme swap can repaint their body. */
const themedBowls: { e: Entity; tint?: [number, number, number] }[] = []
// d20 theme swap: bowl / court tile bodies follow the level-block theme; bowl interiors keep their puzzle colours.
onThemeChange(() => {
  for (let i = themedBowls.length - 1; i >= 0; i--) {
    const b = themedBowls[i]
    if (!Transform.getOrNull(b.e)) { themedBowls.splice(i, 1); continue }
    // Paint now; pumpBowls repaints loading plates with the current theme once they load.
    deferThemePaint(b.e, () => {
      if (!Transform.getOrNull(b.e)) return
      GltfNodeModifiers.createOrReplace(b.e, { modifiers: bowlModifiers(b.e, b.tint) })
    })
  }
})
let pendingBowls: { e: Entity; tint?: [number, number, number] }[] = []
let pumpOn = false
const MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER

function pumpBowls(): void {
  pendingBowls = pendingBowls.filter(({ e, tint }) => {
    const g = GltfContainer.getOrNull(e)
    if (!g) return false
    const st = GltfContainerLoadingState.getOrNull(e)?.currentState
    if (st === LoadingState.FINISHED) {
      const m = GltfContainer.getMutable(e)
      m.visibleMeshesCollisionMask = 0
      m.invisibleMeshesCollisionMask = CONFIG.voids.pinkTileCollider ? MASK : 0
      deferThemePaint(e, () => {
        if (GltfContainer.getOrNull(e)) GltfNodeModifiers.createOrReplace(e, { modifiers: bowlModifiers(e, tint) })
      })
      return false
    }
    return st !== LoadingState.NOT_FOUND && st !== LoadingState.FINISHED_WITH_ERROR
  })
  if (!pendingBowls.length) {
    engine.removeSystem('prototype-bowl-colliders')
    pumpOn = false
  }
}

function spawnBowl(src: string, x: number, top: number, z: number, bowlTint?: [number, number, number]): void {
  const s = TILE_SCALE * CONFIG.voids.pinkTileScale
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(x, top - 0.25 * TILE_SCALE, z),
    rotation: Quaternion.fromEulerDegrees(0, CONFIG.voids.pinkTileRotation * 90, 0),
    scale: Vector3.create(s, s, s),
  })
  GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  GltfNodeModifiers.create(e, { modifiers: bowlModifiers(e, bowlTint) })
  ents.push(e)
  themedBowls.push({ e, tint: bowlTint })
  pendingBowls.push({ e, tint: bowlTint })
  if (!pumpOn) {
    pumpOn = true
    engine.addSystem(pumpBowls, 1, 'prototype-bowl-colliders')
  }
}



const cleanup: Array<() => void> = []
let hadLayout = false
export function clearPrototypeLayout(): void {
  const prev = hadLayout
  hadLayout = false
  for (const dispose of cleanup.splice(0)) dispose()
  resetEquipment(false)
  for (const e of ents) if (Transform.getOrNull(e)) engine.removeEntity(e)
  ents = []
  pendingBowls = []
  themedBowls.length = 0
  clearCisterns()
  clearCityBuildings()
  clearPeakTower()
  clearMoss()
  clearAmbientLife()
  if (prev) setCityObstacles([])
  setLapLevel([])
  setLapWalls([])
}

export function buildPrototypeLayout(seed = CONFIG.seed): {
  spawn: { x: number; y: number; z: number }
  tiles: Placed[]
  ramps: number
  plan: VerticalPrototypePlan
} {
  clearPrototypeLayout()
  const plan = CONFIG.prototypeLayout.expedition ? generateExpedition(seed) : generateVerticalPrototype(seed)
  resetEquipment(chestsEnabled && !!plan.recipe)

  // Experimental city infill: plan BEFORE buildLevel so upgraded maze junctions (turn/straight -> fork/cross)
  // spawn natively via render.ts with zero double-spawned tiles, and ambient lily pads stay out of buildings.
  const city = finishLiveArchitecture(plan, planCityBuildings(plan))

  // Stream lower layers ahead of time: load Layers 1-2 at startup (plus tower05 tops on L4/L5),
  // then stream each deeper layer when the water reaches the stage above it.
  const revealMinYForStage = (stage: number): number => {
    const waters = plan.stageWaters
    if (waters.length <= 2 || stage >= waters.length - 2) return -Infinity
    return waters[Math.min(waters.length - 1, stage + 1)] - 15
  }
  let revealedMinY = revealMinYForStage(0)
  const spawnFocus = { x: plan.spawn.x, z: plan.spawn.z }

  // 1. Spawn the real modular tiles32 GLBs via render.ts (including any junction upgrades for rooftop bridges/ramps)
  buildLevel(plan.tiles, { minY: revealedMinY, focus: spawnFocus })

  // 3. Configure water stages and the moving crossing
  setWaterLevel(plan.stageWaters[0])
  setWaterStageTargets(plan.stageWaters)
  // Natural ambient lily pad field (avoids tile footprints) + the guaranteed natural-sized Green crossing chain.
  setCityObstacles(cityObstacleBoxes(city))
  setLilypadStreamContext(revealedMinY, spawnFocus)
  setLilypadLevel(plan.tiles, seed, plan)
  setPrototypeLilypads(plan.lilypads, true)

  // 4. Spawn the 3 real colored bowl GLBs + White finish bowl (unlocked at Stage 3)
  const { magenta, blue, green, white } = plan.bowls
  spawnBowl(CONFIG.pinkzone.magentaTileSrc, magenta.x, magenta.top, magenta.z)
  if (blue) spawnBowl(CONFIG.key.layer2.yellowTileSrc, blue.x, blue.top, blue.z)
  spawnBowl(CONFIG.key.layer3.greenTileSrc, green.x, green.top, green.z)
  for (const el of plan.extraLayers ?? []) {
    spawnBowl(CONFIG.pinkzone.magentaTileSrc, el.bowl.x, el.bowl.top, el.bowl.z, el.color)
  }
  placePrototypeWinBowl(white.x, white.z, white.top, white.deckLevel, plan.stageWaters.length - 1)

  // 6. Place all 3 real orbs + register all 3 bowls for inter-layer carry/throw + 3-stage drain
  for (const c of plan.courts ?? []) {
    spawnBowl(CONFIG.pinkzone.flatTileSrc, c.x, c.top, c.z)
  }
  const orbLayout: PrototypeOrbLayout = {
    courts: plan.courts,
    magentaBowl: { x: magenta.x, z: magenta.z, top: magenta.top },
    magentaOrb: { x: plan.orbs.magenta.x, z: plan.orbs.magenta.z, deck: plan.orbs.magenta.deck },
    ...(blue && plan.orbs.blue ? {
      blueBowl: { x: blue.x, z: blue.z, top: blue.top },
      blueOrb: { x: plan.orbs.blue.x, z: plan.orbs.blue.z, deck: plan.orbs.blue.deck },
    } : {}),
    greenBowl: { x: green.x, z: green.z, top: green.top },
    greenOrb: { x: plan.orbs.green.x, z: plan.orbs.green.z, deck: plan.orbs.green.deck },
    extraPairs: (plan.extraLayers ?? []).map((el, idx) => ({
      id: el.id,
      color: el.color,
      bowl: { x: el.bowl.x, z: el.bowl.z, top: el.bowl.top },
      orb: { x: el.orb.x, z: el.orb.z, deck: el.orb.deck },
      stageIndex: el.layer - 1,
    })),
    stageWaters: plan.stageWaters,
  }
  setOrbInfillPieces({ roofs: city.roofs, tiles: city.tiles })
  placePrototypeKeyOrbs(orbLayout, plan.tiles)

  // 7. Wall a few framed holes as cisterns. Their water does not follow the level drain.
  placeCisterns(city.pools, revealedMinY)
  placeCityBuildings(city, { minY: revealedMinY, focus: spawnFocus })
  placePeakTower(livePeakTower(plan, city), 'live')
  placeBowlTerrace(plan.bowls.white.x, plan.bowls.white.top, plan.bowls.white.z, 'live')
  preloadPortalLevelTiles(plan.bowls.white.x, plan.bowls.white.top, plan.bowls.white.z)
  preloadPortalCityBuildings(plan.bowls.white.x, plan.bowls.white.top, plan.bowls.white.z)
  // Hanging moss / lichen on exposed exterior top deck rims and corners (static, no colliders).
  buildMoss(plan.tiles, city.tiles, seed, {
    roofs: city.roofs,
    walls: [...city.walls, ...city.pools.flatMap(c => c.walls)],
    ruins: city.ruins,
    caps: [
      ...Object.values(plan.bowls).filter((b): b is NonNullable<typeof b> => Boolean(b)).map(b => ({ x: b.x, z: b.z, top: b.top })),
      ...(plan.extraLayers ?? []).map(el => ({ x: el.bowl.x, z: el.bowl.z, top: el.bowl.top })),
      ...(plan.courts ?? []).map(c => ({ x: c.x, z: c.z, top: c.top })),
    ],
  }, revealedMinY, spawnFocus)
  // Pooled koi (cisterns + sea around the player) and dragonflies: 29 pooled entities, no colliders.
  buildAmbientLife(plan, city, seed, revealedMinY)
  // Subscribe to water drain stages (including forced debug drain-all) to stream each deeper layer ahead of time.
  cleanup.push(onWaterDrainStage((stage) => {
    const nextMinY = revealMinYForStage(stage)
    if (nextMinY >= revealedMinY) return
    revealedMinY = nextMinY
    const pt = Transform.getOrNull(engine.PlayerEntity)?.position
    const fx = pt?.x ?? spawnFocus.x
    const fz = pt?.z ?? spawnFocus.z
    const nt = revealLevelTilesDownTo(nextMinY, fx, fz)
    const nc = revealCityBuildingsDownTo(nextMinY, fx, fz)
    const np = revealCisternsDownTo(nextMinY)
    const nm = revealMossDownTo(nextMinY, fx, fz)
    const nl = revealLilypadsDownTo(nextMinY, fx, fz)
    const na = revealAmbientLifeDownTo(nextMinY)
    console.log(`[Stream] drain stage ${stage} -> y>=${nextMinY === -Infinity ? 'all' : nextMinY.toFixed(1)}: +${nt} tiles, +${nc} city, +${np} pools, +${nm} moss, +${nl} lily, +${na} koi`)
  }))
  // City walls that reach down to the water are shoreline barriers too, like the cistern walls.
  setLapBarriers([
    ...city.pools.flatMap(c => c.walls.map(w => cisternWallBox(w, TILE_SCALE))),
    ...city.walls.filter(w => w.bottomY < plan.stageWaters[0]).map(w => cityWallBox(w)),
  ])
  setLapWalls([
    ...city.walls,
    ...city.pools.flatMap(c => c.walls.map(w => ({ x: w.x, y: w.y, z: w.z, r: w.r, src: CONFIG.cisterns.src }))),
  ])
  setLapLevel([
    ...plan.tiles,
    ...city.tiles.map((t): Placed => ({ type: t.type, r: t.r, x: t.x, z: t.z, y: t.y, order: 0, ...(t.lat ? { lat: 1 as const } : {}) })),
  ])

  const lc = plan.metrics.layerCounts
  console.log(
    `[Prototype] vertical 3-orb procedural seed ${seed} (attempt ${plan.attempt}) Â· ${plan.tiles.length} tiles (${plan.ramps} ramps)`
    + ` Â· L1=${lc.layer1}, L2=${lc.layer2Blue}, L3=${lc.layer3}, L4=${lc.layer4 + lc.layer5Green} (${lc.layer4}V+${lc.layer5Green}G), L5=${lc.layer5}, Fin=${lc.finish}`
    + ` Â· greenClear=${plan.metrics.greenMinClearanceFromUpperM}m (glideMargin=+${plan.metrics.greenMinGlideMarginM}m), overlays=${plan.metrics.verticalOverlayPairs}`
    + ` Â· water stages ${plan.stageWaters.map(w => w.toFixed(2)).join(' / ')}`
  )

  hadLayout = true
  return { spawn: plan.spawn, tiles: plan.tiles, ramps: plan.ramps, plan }
}

export interface PrototypeBuildResult {
  spawn: { x: number; y: number; z: number }
  tiles: Placed[]
  ramps: number
  plan: VerticalPrototypePlan
}

export interface PrototypeBuildJob {
  seed: number
  stage: 'gen' | 'city' | 'tiles' | 'buildings' | 'moss' | 'lilypads' | 'done'
  attempt: number
  expJob: ExpeditionJob | null
  plan: VerticalPrototypePlan | null
  city: ReturnType<typeof planCityBuildings> | null
  revealedMinY: number
  spawnFocus: { x: number; z: number }
}

/**
 * Time-sliced prototype builder: runs 1 generation attempt per tick and splits core geometry,
 * moss/ambient life, and lilypad planning across separate frames so no single tick stalls
 * Bevy's 10 s SCENE_NOT_RESPONDING_TIMEOUT.
 */
export function startPrototypeBuildJob(seed = CONFIG.seed): PrototypeBuildJob {
  clearPrototypeLayout()
  return {
    seed,
    stage: 'gen',
    attempt: 0,
    expJob: CONFIG.prototypeLayout.expedition ? startExpeditionJob(seed) : null,
    plan: null,
    city: null,
    revealedMinY: -Infinity,
    spawnFocus: { x: 0, z: 0 },
  }
}

export function stepPrototypeBuildJob(job: PrototypeBuildJob): PrototypeBuildResult | null {
  if (job.stage === 'gen') {
    if (job.expJob) {
      const plan = stepExpeditionJob(job.expJob)
      if (plan) {
        job.plan = plan
        job.stage = 'city'
        console.log('[Boot] stage gen -> city (expedition attempt ' + plan.attempt + ', tiles=' + plan.tiles.length + ')')
      }
      return null
    }
    const plan = tryBuildVerticalPrototype(job.seed, job.attempt)
    if (plan) {
      job.plan = plan
      job.stage = 'city'
      console.log('[Boot] stage gen -> city (attempt ' + plan.attempt + ', tiles=' + plan.tiles.length + ')')
      return null
    }
    job.attempt++
    if (job.attempt >= VERTICAL_PROTOTYPE_MAX_ATTEMPTS) {
      throw new Error(`[PrototypeGen] failed to generate valid vertical 3-orb layout for seed ${job.seed}`)
    }
    return null
  }

  const plan = job.plan!
  const revealMinYForStage = (stage: number): number => {
    const waters = plan.stageWaters
    if (waters.length <= 2 || stage >= waters.length - 2) return -Infinity
    return waters[Math.min(waters.length - 1, stage + 1)] - 15
  }

  if (job.stage === 'city') {
    const t0 = Date.now()
    resetEquipment(chestsEnabled && !!plan.recipe)
    try {
      job.city = planCityBuildings(plan)
      finishLiveArchitecture(plan, job.city)
    } catch (e) {
      console.error('[Boot] planCityBuildings failed, continuing with empty city:', e)
      job.city = { buildings: [], tiles: [], roofs: [], walls: [], pools: [], landmarks: [] } as unknown as ReturnType<typeof planCityBuildings>
    }
    job.revealedMinY = revealMinYForStage(0)
    job.spawnFocus = { x: plan.spawn.x, z: plan.spawn.z }
    console.log('[Boot] stage city -> tiles (' + (Date.now() - t0) + ' ms)')
    job.stage = 'tiles'
    return null
  }

  if (job.stage === 'tiles') {
    const t0 = Date.now()
    buildLevel(plan.tiles, { minY: job.revealedMinY, focus: job.spawnFocus })
    setWaterLevel(plan.stageWaters[0])
    setWaterStageTargets(plan.stageWaters)

    const { magenta, blue, green, white } = plan.bowls
    spawnBowl(CONFIG.pinkzone.magentaTileSrc, magenta.x, magenta.top, magenta.z)
    if (blue) spawnBowl(CONFIG.key.layer2.yellowTileSrc, blue.x, blue.top, blue.z)
    spawnBowl(CONFIG.key.layer3.greenTileSrc, green.x, green.top, green.z)
    for (const el of plan.extraLayers ?? []) {
      spawnBowl(CONFIG.pinkzone.magentaTileSrc, el.bowl.x, el.bowl.top, el.bowl.z, el.color)
    }
    placePrototypeWinBowl(white.x, white.z, white.top, white.deckLevel, plan.stageWaters.length - 1)

    for (const c of plan.courts ?? []) {
      spawnBowl(CONFIG.pinkzone.flatTileSrc, c.x, c.top, c.z)
    }
    const orbLayout: PrototypeOrbLayout = {
      courts: plan.courts,
      magentaBowl: { x: magenta.x, z: magenta.z, top: magenta.top },
      magentaOrb: { x: plan.orbs.magenta.x, z: plan.orbs.magenta.z, deck: plan.orbs.magenta.deck },
      ...(blue && plan.orbs.blue ? {
        blueBowl: { x: blue.x, z: blue.z, top: blue.top },
        blueOrb: { x: plan.orbs.blue.x, z: plan.orbs.blue.z, deck: plan.orbs.blue.deck },
      } : {}),
      greenBowl: { x: green.x, z: green.z, top: green.top },
      greenOrb: { x: plan.orbs.green.x, z: plan.orbs.green.z, deck: plan.orbs.green.deck },
      extraPairs: (plan.extraLayers ?? []).map((el, idx) => ({
        id: el.id,
        color: el.color,
        bowl: { x: el.bowl.x, z: el.bowl.z, top: el.bowl.top },
        orb: { x: el.orb.x, z: el.orb.z, deck: el.orb.deck },
        stageIndex: el.layer - 1,
      })),
      stageWaters: plan.stageWaters,
    }
    setOrbInfillPieces(job.city ? { roofs: job.city.roofs, tiles: job.city.tiles } : null)
    placePrototypeKeyOrbs(orbLayout, plan.tiles)
    console.log('[Boot] stage tiles -> buildings (' + (Date.now() - t0) + ' ms)')
    job.stage = 'buildings'
    return null
  }

  const city = job.city!
  if (job.stage === 'buildings') {
    const t0 = Date.now()
    try {
      placeCisterns(city.pools, job.revealedMinY)
      placeCityBuildings(city, { minY: job.revealedMinY, focus: job.spawnFocus })
      placePeakTower(livePeakTower(plan, city), 'live')
  placeBowlTerrace(plan.bowls.white.x, plan.bowls.white.top, plan.bowls.white.z, 'live')
  preloadPortalLevelTiles(plan.bowls.white.x, plan.bowls.white.top, plan.bowls.white.z)
  preloadPortalCityBuildings(plan.bowls.white.x, plan.bowls.white.top, plan.bowls.white.z)
    } catch (e) {
      console.error('[Boot] buildings/cisterns placement failed, continuing:', e)
    }
    console.log('[Boot] stage buildings -> moss (' + (Date.now() - t0) + ' ms)')
    job.stage = 'moss'
    return null
  }

  if (job.stage === 'moss') {
    const t0 = Date.now()
    buildMoss(plan.tiles, city.tiles, job.seed, {
      roofs: city.roofs,
      walls: [...city.walls, ...city.pools.flatMap(c => c.walls)],
      ruins: city.ruins,
      caps: [
        ...Object.values(plan.bowls).filter((b): b is NonNullable<typeof b> => Boolean(b)).map(b => ({ x: b.x, z: b.z, top: b.top })),
        ...(plan.extraLayers ?? []).map(el => ({ x: el.bowl.x, z: el.bowl.z, top: el.bowl.top })),
        ...(plan.courts ?? []).map(c => ({ x: c.x, z: c.z, top: c.top })),
      ],
    }, job.revealedMinY, job.spawnFocus)
    buildAmbientLife(plan, city, job.seed, job.revealedMinY)
    let revealedMinY = job.revealedMinY
    cleanup.push(onWaterDrainStage((stage) => {
      const nextMinY = revealMinYForStage(stage)
      if (nextMinY >= revealedMinY) return
      revealedMinY = nextMinY
      const pt = Transform.getOrNull(engine.PlayerEntity)?.position
      const fx = pt?.x ?? job.spawnFocus.x
      const fz = pt?.z ?? job.spawnFocus.z
      const nt = revealLevelTilesDownTo(nextMinY, fx, fz)
      const nc = revealCityBuildingsDownTo(nextMinY, fx, fz)
      const np = revealCisternsDownTo(nextMinY)
      const nm = revealMossDownTo(nextMinY, fx, fz)
      const nl = revealLilypadsDownTo(nextMinY, fx, fz)
      const na = revealAmbientLifeDownTo(nextMinY)
      console.log(`[Stream] drain stage ${stage} -> y>=${nextMinY === -Infinity ? 'all' : nextMinY.toFixed(1)}: +${nt} tiles, +${nc} city, +${np} pools, +${nm} moss, +${nl} lily, +${na} koi`)
    }))
    setLapBarriers([
      ...city.pools.flatMap(c => c.walls.map(w => cisternWallBox(w, TILE_SCALE))),
      ...city.walls.filter(w => w.bottomY < plan.stageWaters[0]).map(w => cityWallBox(w)),
    ])
    setLapWalls([
      ...city.walls,
      ...city.pools.flatMap(c => c.walls.map(w => ({ x: w.x, y: w.y, z: w.z, r: w.r, src: CONFIG.cisterns.src }))),
    ])
    setLapLevel([
      ...plan.tiles,
      ...city.tiles.map((t): Placed => ({ type: t.type, r: t.r, x: t.x, z: t.z, y: t.y, order: 0, ...(t.lat ? { lat: 1 as const } : {}) })),
    ])
    console.log('[Boot] stage moss -> lilypads (' + (Date.now() - t0) + ' ms)')
    job.stage = 'lilypads'
    return null
  }

  if (job.stage === 'lilypads') {
    const t0 = Date.now()
    try {
      setCityObstacles(cityObstacleBoxes(city))
      setLilypadStreamContext(job.revealedMinY, job.spawnFocus)
      setLilypadLevel(plan.tiles, job.seed, plan)
      setPrototypeLilypads(plan.lilypads, true)
    } catch (e) {
      console.error('[Boot] lilypads setup failed, continuing:', e)
    }
    console.log('[Boot] stage lilypads -> done (' + (Date.now() - t0) + ' ms)')

    const lc = plan.metrics.layerCounts
    console.log(
      `[Prototype] vertical 3-orb procedural seed ${job.seed} (attempt ${plan.attempt}) Â· ${plan.tiles.length} tiles (${plan.ramps} ramps)`
      + ` Â· L1=${lc.layer1}, L2=${lc.layer2Blue}, L3=${lc.layer3}, L4=${lc.layer4 + lc.layer5Green} (${lc.layer4}V+${lc.layer5Green}G), L5=${lc.layer5}, Fin=${lc.finish}`
      + ` Â· greenClear=${plan.metrics.greenMinClearanceFromUpperM}m (glideMargin=+${plan.metrics.greenMinGlideMarginM}m), overlays=${plan.metrics.verticalOverlayPairs}`
      + ` Â· water stages ${plan.stageWaters.map(w => w.toFixed(2)).join(' / ')}`
    )
    hadLayout = true
    job.stage = 'done'
    return { spawn: plan.spawn, tiles: plan.tiles, ramps: plan.ramps, plan }
  }

  return null
}
