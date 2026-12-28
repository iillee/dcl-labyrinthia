/**
 * cityBuildings.ts — renders the experimental city-infill plan (cityPlan.ts).
 * Walls: arch-infill.glb (or a shortened copy), tinted and themed like the cistern walls.
 * Caps: pinkzone-tile-flat.glb, walkable, no water.
 * Assembled building tiles: regular tiles32 tiles placed exactly like render.ts (ROT_OFFSET, TILE_SCALE, masonry swap),
 * themed like the level tiles, with the flush tile_collider.
 */
import {
  engine, Entity, Transform, GltfContainer, GltfContainerLoadingState, GltfNodeModifiers,
  LoadingState, ColliderLayer,
} from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { TILE_SCALE, CELL, MAZE_ORIGIN, ROT_OFFSET } from './generator'
import { TILES } from './tiles'
import { tileMaterial } from './render'
import { onThemeChange } from '../client/themeState'
import { CityPlan, CityWall, CityTile, CityRuin } from './cityPlan'
import { addUnderTileColliders } from './underTileColliders'

const MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER

type Kind = 'wall' | 'roof' | 'tile'
let ents: Entity[] = []
const kindOf = new Map<Entity, Kind>()
let pending: Array<{ e: Entity; seals: number }> = []
let pumpOn = false

/** Same masonry swap render.ts applies to the level tiles. */
function tileSrc(t: CityTile): string {
  const model = TILES[t.type].model
  if (CONFIG.tileSet === 'tiles32' && CONFIG.masonry === 'plain') return model.replace('/tiles32/', '/tiles32_shortcol/')
  if (CONFIG.tileSet === 'tiles32' && CONFIG.masonry === 'hybrid') return model.replace('/tiles32/', '/tiles32_hybrid/')
  if (CONFIG.tileSet !== 'tiles32' || (CONFIG.masonry !== 'modeled' && CONFIG.masonry !== 'modeled-lite')) return model
  return model.replace('/tiles32/', '/tiles32_arch/')
}

function paint(e: Entity): void {
  const kind = kindOf.get(e)
  const src = GltfContainer.getOrNull(e)?.src ?? ''
  const material = kind === 'tile' ? tileMaterial(0, src)
    : tileMaterial(0, kind === 'roof' ? CONFIG.pinkzone.flatTileSrc : CONFIG.cisterns.src)
  GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: CONFIG.tileNodePath, material }] })
}

function pump(): void {
  pending = pending.filter(item => {
    const e = item.e
    if (!GltfContainer.getOrNull(e)) return false
    const st = GltfContainerLoadingState.getOrNull(e)?.currentState
    if (st === LoadingState.FINISHED) {
      const m = GltfContainer.getMutable(e)
      m.visibleMeshesCollisionMask = 0
      m.invisibleMeshesCollisionMask = kindOf.get(e) === 'roof' && !CONFIG.voids.pinkTileCollider ? 0 : MASK
      paint(e)
      // Write collider mask again on the next frame (matching render.ts) so high roofs/bridges never miss their collider.
      if (item.seals > 0) { item.seals--; return true }
      return false
    }
    return st !== LoadingState.NOT_FOUND && st !== LoadingState.FINISHED_WITH_ERROR
  })
  if (!pending.length) {
    engine.removeSystem('city-building-colliders')
    pumpOn = false
  }
}

function track(e: Entity, kind: Kind): void {
  ents.push(e)
  kindOf.set(e, kind)
  pending.push({ e, seals: 1 })
  if (!pumpOn) {
    pumpOn = true
    engine.addSystem(pump, 1, 'city-building-colliders')
  }
}

function spawnWall(w: CityWall): void {
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(w.x, w.y, w.z),
    rotation: Quaternion.fromEulerDegrees(0, w.r * 90, 0),
    scale: Vector3.create(TILE_SCALE, TILE_SCALE, TILE_SCALE),
  })
  GltfContainer.create(e, { src: w.src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  kindOf.set(e, 'wall')
  paint(e)
  track(e, 'wall')
}

function spawnRoof(x: number, top: number, z: number, src: string): void {
  const s = TILE_SCALE
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(x, top - 0.25 * TILE_SCALE, z),
    rotation: Quaternion.fromEulerDegrees(0, CONFIG.voids.pinkTileRotation * 90, 0),
    scale: Vector3.create(s, s, s),
  })
  GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  kindOf.set(e, 'roof')
  paint(e)
  track(e, 'roof')
}

function spawnTile(t: CityTile): void {
  const [dx, dz] = ROT_OFFSET[t.r]
  const e = engine.addEntity()
  const scale = TILE_SCALE * TILES[t.type].modelScale
  Transform.create(e, {
    position: Vector3.create(
      t.x * CELL + dx + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0),
      t.y,
      t.z * CELL + dz + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0),
    ),
    rotation: Quaternion.fromEulerDegrees(0, t.r * 90, 0),
    scale: Vector3.create(scale, scale, scale),
  })
  const src = tileSrc(t)
  GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  for (const c of addUnderTileColliders(e, src, t.y, scale)) ents.push(c)
  kindOf.set(e, 'tile')
  paint(e)
  track(e, 'tile')
}


function spawnRuin(t: CityRuin): void {
  const [dx, dz] = ROT_OFFSET[t.r]
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(
      t.x * CELL + dx + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0),
      t.y,
      t.z * CELL + dz + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0),
    ),
    rotation: Quaternion.fromEulerDegrees(0, t.r * 90, 0),
    scale: Vector3.create(TILE_SCALE, TILE_SCALE, TILE_SCALE),
  })
  GltfContainer.create(e, { src: t.src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  kindOf.set(e, 'tile')
  paint(e)
  track(e, 'tile')
}

onThemeChange(() => {
  for (const e of ents) {
    if (!Transform.getOrNull(e) || pending.some(p => p.e === e) || !GltfContainer.getOrNull(e)) continue
    paint(e)
  }
})

export function clearCityBuildings(): void {
  for (const e of ents) if (Transform.getOrNull(e)) engine.removeEntity(e)
  ents = []
  kindOf.clear()
  pending = []
  if (pumpOn) {
    engine.removeSystem('city-building-colliders')
    pumpOn = false
  }
}

export function placeCityBuildings(city: CityPlan): void {
  clearCityBuildings()
  for (const w of city.walls) spawnWall(w)
  for (const r of city.roofs) spawnRoof(r.x, r.top, r.z, r.src)
  for (const t of city.tiles) spawnTile(t)
  for (const t of city.ruins) spawnRuin(t)
  const s = city.stats
  console.log(
    '[City] buildings ' + s.buildings + ' (courtyards capped ' + s.courtyardBuildings + '/' + s.candidates
    + ', assembled ' + s.assembledBuildings + ': ' + s.assembled2x2 + ' 2x2 + ' + s.assembled2x3 + ' 2x3)'
    + ' · roof tops ' + JSON.stringify(s.roofTops)
    + ' · connected ' + s.connectedBuildings + '/' + s.assembledBuildings
    + ' · bridges ' + s.bridgeTiles + ', ramps ' + s.rampTiles + ', upgrades ' + s.junctionsUpgraded
    + ' · ruins ' + city.ruins.length + ' (swaps ' + s.ruinSwaps + ': maze ' + s.ruinSwapMaze + ' + bridge ' + s.ruinSwapBridge + ', spurs ' + s.ruinSpurs + '; a ' + s.ruinA + ', b ' + s.ruinB + ')'
    + ' · assembled tiles ' + s.assembledTiles + ', caps ' + city.roofs.length
    + ' · bowls walled ' + s.bowlsWalled + ', pedestals walled ' + s.pedestalsWalled
    + ' · walls ' + city.walls.length + ' (building ' + s.buildingWalls + ', landmark ' + s.landmarkWalls + ', shortened ' + s.wallsShortened + ')'
    + ' · walls skipped for undercrossings ' + s.wallsSkippedUndercrossing
    + ' · cisterns replaced ' + s.cisternsReplaced
  )
}
