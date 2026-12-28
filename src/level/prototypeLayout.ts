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
import { buildLevel, tileMaterial } from './render'
import { placePrototypeKeyOrbs, PrototypeOrbLayout } from './keyOrb'
import { placePrototypeWinBowl } from './winGate'
import { setWaterLevel, setWaterStageTargets } from '../client/water'
import { setLilypadLevel, setPrototypeLilypads } from '../client/lilypads'
import { setLapLevel } from '../client/waterLap'
import { clearCisterns, placeCisterns } from './cisterns'
import { planCityBuildings, cityObstacleBoxes, cityWallBox } from './cityPlan'
import { clearCityBuildings, placeCityBuildings } from './cityBuildings'
import { setLapBarriers, cisternWallBox, setLapWalls } from '../client/waterLapPlan'
import { setCityObstacles } from '../client/lilypads'
import { chestsEnabled } from './expedition'
import { treasure } from './treasure'
import { onThemeChange } from '../client/themeState'
import { placeD20Switches, clearD20Switches } from './d20Switch'
import { resetEquipment } from '../client/abilityState'
import { generateExpedition, generateVerticalPrototype, protoDeckTopY, VerticalPrototypePlan } from './prototypeGen'
import { buildMoss, clearMoss } from '../client/moss'
import { buildAmbientLife, clearAmbientLife } from '../client/ambientLife'

export { protoDeckTopY }

export function prototypeEnabled(): boolean {
  return !!CONFIG.prototypeLayout?.enabled
}

/** Pixel Wars blue #6A99FC for the Layer 2 Blue bowl (recolors pinkzone-tile-magenta.glb 'bowl' node at runtime). */
const PW_BLUE: [number, number, number] = [106 / 255, 153 / 255, 252 / 255]

const blueBowlMaterial = (): ReturnType<typeof tileMaterial> => ({
  material: {
    $case: 'pbr',
    pbr: {
      albedoColor: Color4.create(PW_BLUE[0], PW_BLUE[1], PW_BLUE[2], 1),
      roughness: 1,
      metallic: 0,
      specularIntensity: 0,
      emissiveColor: Color3.create(PW_BLUE[0], PW_BLUE[1], PW_BLUE[2]),
      emissiveIntensity: 0.25,
    },
  },
})

function bowlModifiers(recolorBlue: boolean) {
  const mods: { path: string; material: ReturnType<typeof tileMaterial> }[] = [
    { path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.pinkzone.magentaTileSrc) },
  ]
  if (recolorBlue) mods.push({ path: 'bowl', material: blueBowlMaterial() })
  return mods
}

let ents: Entity[] = []
/** Bowls / court tiles with their blue flag, so a d20 theme swap can repaint their body. */
const themedBowls: { e: Entity; blue: boolean }[] = []
// d20 theme swap: bowl / court tile bodies follow the level-block theme; bowl interiors keep their puzzle colours.
onThemeChange(() => {
  for (let i = themedBowls.length - 1; i >= 0; i--) {
    const b = themedBowls[i]
    if (!Transform.getOrNull(b.e)) { themedBowls.splice(i, 1); continue }
    if (pendingBowls.some(p => p.e === b.e)) continue   // pumpBowls repaints it with the current theme once loaded
    GltfNodeModifiers.createOrReplace(b.e, { modifiers: bowlModifiers(b.blue) })
  }
})
let pendingBowls: { e: Entity; blue: boolean }[] = []
let pumpOn = false
const MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER

function pumpBowls(): void {
  pendingBowls = pendingBowls.filter(({ e, blue }) => {
    const g = GltfContainer.getOrNull(e)
    if (!g) return false
    const st = GltfContainerLoadingState.getOrNull(e)?.currentState
    if (st === LoadingState.FINISHED) {
      const m = GltfContainer.getMutable(e)
      m.visibleMeshesCollisionMask = 0
      m.invisibleMeshesCollisionMask = CONFIG.voids.pinkTileCollider ? MASK : 0
      GltfNodeModifiers.createOrReplace(e, { modifiers: bowlModifiers(blue) })
      return false
    }
    return st !== LoadingState.NOT_FOUND && st !== LoadingState.FINISHED_WITH_ERROR
  })
  if (!pendingBowls.length) {
    engine.removeSystem('prototype-bowl-colliders')
    pumpOn = false
  }
}

function spawnBowl(src: string, x: number, top: number, z: number, blue = false): void {
  const s = TILE_SCALE * CONFIG.voids.pinkTileScale
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(x, top - 0.25 * TILE_SCALE, z),
    rotation: Quaternion.fromEulerDegrees(0, CONFIG.voids.pinkTileRotation * 90, 0),
    scale: Vector3.create(s, s, s),
  })
  GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  GltfNodeModifiers.create(e, { modifiers: bowlModifiers(blue) })
  ents.push(e)
  themedBowls.push({ e, blue })
  pendingBowls.push({ e, blue })
  if (!pumpOn) {
    pumpOn = true
    engine.addSystem(pumpBowls, 1, 'prototype-bowl-colliders')
  }
}

function stoneColor(): Color4 {
  const m = tileMaterial(0, CONFIG.pinkzone.magentaTileSrc).material as { pbr?: { albedoColor?: Color4 } }
  return m.pbr?.albedoColor ?? Color4.create(0.86, 0.45, 0.3, 1)
}



const cleanup: Array<() => void> = []
export function clearPrototypeLayout(): void {
  clearD20Switches()
  for (const dispose of cleanup.splice(0)) dispose()
  resetEquipment(false)
  for (const e of ents) if (Transform.getOrNull(e)) engine.removeEntity(e)
  ents = []
  pendingBowls = []
  clearCisterns()
  clearCityBuildings()
  clearMoss()
  clearAmbientLife()
  setCityObstacles([])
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
  const city = planCityBuildings(plan)

  // 1. Spawn the real modular tiles32 GLBs via render.ts (including any junction upgrades for rooftop bridges/ramps)
  buildLevel(plan.tiles)

  // 3. Configure 4-stage water (0..3 bowls occupied) and the moving crossing
  setWaterLevel(plan.stageWaters[0])
  setWaterStageTargets(plan.stageWaters)
  // Natural ambient lily pad field (avoids tile footprints) + the guaranteed natural-sized Green crossing chain.
  setCityObstacles(cityObstacleBoxes(city))
  setLilypadLevel(plan.tiles, seed, plan)
  setPrototypeLilypads(plan.lilypads, true)

  // 4. Spawn the 3 real colored bowl GLBs + White finish bowl (unlocked at Stage 3)
  const { magenta, blue, green, white } = plan.bowls
  spawnBowl(CONFIG.pinkzone.magentaTileSrc, magenta.x, magenta.top, magenta.z, false)
  spawnBowl(CONFIG.key.layer2.yellowTileSrc, blue.x, blue.top, blue.z, false)
  spawnBowl(CONFIG.key.layer3.greenTileSrc, green.x, green.top, green.z, false)
  placePrototypeWinBowl(white.x, white.z, white.top, white.deckLevel, 3)

  // 6. Place all 3 real orbs + register all 3 bowls for inter-layer carry/throw + 3-stage drain
  for (const c of plan.courts ?? []) {
    spawnBowl(CONFIG.pinkzone.flatTileSrc, c.x, c.top, c.z)
    cleanup.push(treasure(c, stoneColor()))
  }
  // Floating d20 theme switches above the (chest-less) court pedestals.
  placeD20Switches(plan.courts ?? [])
  const orbLayout: PrototypeOrbLayout = {
    courts: plan.courts,
    magentaBowl: { x: magenta.x, z: magenta.z, top: magenta.top },
    magentaOrb: { x: plan.orbs.magenta.x, z: plan.orbs.magenta.z, deck: plan.orbs.magenta.deck },
    blueBowl: { x: blue.x, z: blue.z, top: blue.top },
    blueOrb: { x: plan.orbs.blue.x, z: plan.orbs.blue.z, deck: plan.orbs.blue.deck },
    greenBowl: { x: green.x, z: green.z, top: green.top },
    greenOrb: { x: plan.orbs.green.x, z: plan.orbs.green.z, deck: plan.orbs.green.deck },
    stageWaters: plan.stageWaters,
  }
  placePrototypeKeyOrbs(orbLayout, plan.tiles)

  // 7. Wall a few framed holes as cisterns. Their water does not follow the level drain.
  placeCisterns(city.pools)
  placeCityBuildings(city)
  // Hanging moss / lichen on exposed exterior top deck rims and corners (static, no colliders).
  buildMoss(plan.tiles, city.tiles, seed, {
    roofs: city.roofs,
    walls: [...city.walls, ...city.pools.flatMap(c => c.walls)],
    caps: [
      ...Object.values(plan.bowls).map(b => ({ x: b.x, z: b.z, top: b.top })),
      ...(plan.courts ?? []).map(c => ({ x: c.x, z: c.z, top: c.top })),
    ],
  })
  // Pooled koi (cisterns + sea around the player) and dragonflies: 29 pooled entities, no colliders.
  buildAmbientLife(plan, city, seed)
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
    `[Prototype] vertical 3-orb procedural seed ${seed} (attempt ${plan.attempt}) · ${plan.tiles.length} tiles (${plan.ramps} ramps)`
    + ` · L1=${lc.layer1}, L2=${lc.layer2Blue + lc.layer2Throw + lc.layer2Green} (${lc.layer2Blue}B+${lc.layer2Throw}T+${lc.layer2Green}G), L3=${lc.layer3}, Fin=${lc.finish}`
    + ` · greenClear=${plan.metrics.greenMinClearanceFromUpperM}m (glideMargin=+${plan.metrics.greenMinGlideMarginM}m), blueGap=${plan.metrics.blueThrowGapM}m, overlays=${plan.metrics.verticalOverlayPairs}`
    + ` · water stages ${plan.stageWaters.map(w => w.toFixed(2)).join(' / ')}`
  )

  return { spawn: plan.spawn, tiles: plan.tiles, ramps: plan.ramps, plan }
}
