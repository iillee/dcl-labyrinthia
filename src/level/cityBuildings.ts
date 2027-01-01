/**
 * cityBuildings.ts — renders the experimental city-infill plan (cityPlan.ts).
 * Walls: arch-infill.glb (or a shortened copy), tinted and themed like the cistern walls.
 * Caps: pinkzone-tile-flat.glb, walkable, no water.
 * Assembled building tiles: regular tiles32 tiles placed exactly like render.ts (ROT_OFFSET, TILE_SCALE, masonry swap),
 * themed like the level tiles, with the flush tile_collider.
 */
import { groundTrimSrc } from './groundTrim'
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
import { deferThemePaint } from '../client/themeRipple'
import { CityPlan, CityWall, CityTile, CityRuin, CityRoof } from './cityPlan'
import { addUnderTileColliders } from './underTileColliders'
import { setTowerUpdrafts, clearTowerUpdrafts } from '../client/towerUpdraft'
import { towerHeightForSet } from './towerHeights'

const MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER

type Kind = 'wall' | 'roof' | 'tile'
let ents: Entity[] = []
const kindOf = new Map<Entity, Kind>()
let pending: Array<{ e: Entity; seals: number }> = []
let pumpOn = false
type DeferredCityItem =
  | { kind: 'wall'; w: CityWall; x: number; y: number; z: number }
  | { kind: 'roof'; r: CityRoof; x: number; y: number; z: number }
  | { kind: 'tile'; t: CityTile; x: number; y: number; z: number }
  | { kind: 'ruin'; t: CityRuin; x: number; y: number; z: number }
let deferredCity: DeferredCityItem[] = []
let cityQueue: DeferredCityItem[] = []
let cityStaggerOn = false
const CITY_PER_FRAME = 12

function spawnCityItem(item: DeferredCityItem): void {
  if (item.kind === 'wall') spawnWall(item.w)
  else if (item.kind === 'roof') spawnRoof(item.r.x, item.r.top, item.r.z, item.r.src)
  else if (item.kind === 'tile') spawnTile(item.t)
  else spawnRuin(item.t)
}

function pumpCityStagger(): void {
  if (!cityQueue.length) {
    engine.removeSystem('city-building-stagger')
    cityStaggerOn = false
    return
  }
  const n = Math.min(CITY_PER_FRAME, cityQueue.length)
  for (let i = 0; i < n; i++) spawnCityItem(cityQueue.shift()!)
  if (!cityQueue.length) {
    engine.removeSystem('city-building-stagger')
    cityStaggerOn = false
  }
}

function ensureCityStagger(): void {
  if (cityQueue.length && !cityStaggerOn) {
    cityStaggerOn = true
    engine.addSystem(pumpCityStagger, 1, 'city-building-stagger')
  }
}

/** Same masonry swap render.ts applies to the level tiles. */
function tileSrc(t: CityTile): string {
  if (t.model) return t.model
  const model = TILES[t.type].model
  if (CONFIG.tileSet === 'tiles32' && CONFIG.masonry === 'plain') return model.replace('/tiles32/', '/tiles32_shortcol/')
  if (CONFIG.tileSet === 'tiles32' && CONFIG.masonry === 'hybrid') return model.replace('/tiles32/', '/tiles32_hybrid/')
  if (CONFIG.tileSet !== 'tiles32' || (CONFIG.masonry !== 'modeled' && CONFIG.masonry !== 'modeled-lite')) return model
  return model.replace('/tiles32/', '/tiles32_arch/')
}

function paint(e: Entity): void {
  const kind = kindOf.get(e)
  const src = GltfContainer.getOrNull(e)?.src ?? ''
  const y = Transform.getOrNull(e)?.position.y
  const material = kind === 'tile' ? tileMaterial(0, src, false, y)
    : tileMaterial(0, kind === 'roof' ? CONFIG.pinkzone.flatTileSrc : CONFIG.cisterns.src, false, y)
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
      deferThemePaint(e, () => { if (GltfContainer.getOrNull(e)) paint(e) })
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
  GltfContainer.create(e, { src: groundTrimSrc(src, top - 0.25 * TILE_SCALE), visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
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
  const src = groundTrimSrc(tileSrc(t), t.y)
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
  // Update loading models now too; pump() applies the current theme again once they finish loading.
  for (const e of ents) {
    if (!Transform.getOrNull(e) || !GltfContainer.getOrNull(e)) continue
    deferThemePaint(e, () => { if (GltfContainer.getOrNull(e)) paint(e) })
  }
})

export function clearCityBuildings(): void {
  clearTowerUpdrafts()
  deferredCity = []
  cityQueue = []
  if (cityStaggerOn) {
    engine.removeSystem('city-building-stagger')
    cityStaggerOn = false
  }
  for (const e of ents) if (Transform.getOrNull(e)) engine.removeEntity(e)
  ents = []
  kindOf.clear()
  pending = []
  if (pumpOn) {
    engine.removeSystem('city-building-colliders')
    pumpOn = false
  }
}

export function placeCityBuildings(city: CityPlan, opts?: { minY?: number; focus?: { x: number; z: number } }): void {
  clearCityBuildings()
  const minY = opts?.minY
  if (minY === undefined) {
    for (const w of city.walls) spawnWall(w)
    for (const r of city.roofs) spawnRoof(r.x, r.top, r.z, r.src)
    for (const t of city.tiles) spawnTile(t)
    for (const t of city.ruins) spawnRuin(t)
  } else {
    const fx = opts?.focus?.x ?? 0, fz = opts?.focus?.z ?? 0
    const towerCenters = city.roofs.filter(r => r.typology === 'raisedPavilion').map(r => ({ x: r.x, z: r.z }))
    const nearTower = (x: number, z: number) => towerCenters.some(c => Math.abs(x - c.x) <= 48 && Math.abs(z - c.z) <= 48)
    const initial: DeferredCityItem[] = []
    const push = (item: DeferredCityItem, alwaysVisible: boolean) => {
      if (alwaysVisible || item.y >= minY) initial.push(item)
      else deferredCity.push(item)
    }
    for (const w of city.walls) push({ kind: 'wall', w, x: w.x, y: w.y, z: w.z }, nearTower(w.x, w.z))
    for (const r of city.roofs) push({ kind: 'roof', r, x: r.x, y: r.top, z: r.z }, r.typology === 'raisedPavilion')
    for (const t of city.tiles) {
      const tx = t.x * CELL + CELL / 2 + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0)
      const tz = t.z * CELL + CELL / 2 + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0)
      const isTower = !!(t.model && (t.model.includes('tower05') || t.model.includes('tower04') || t.model.includes('orb-hut-')))
      push({ kind: 'tile', t, x: tx, y: t.y, z: tz }, isTower)
    }
    for (const t of city.ruins) {
      const tx = t.x * CELL + CELL / 2 + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0)
      const tz = t.z * CELL + CELL / 2 + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0)
      push({ kind: 'ruin', t, x: tx, y: t.y, z: tz }, false)
    }
    initial.sort((a, b) => ((a.x - fx) ** 2 + (a.z - fz) ** 2) - ((b.x - fx) ** 2 + (b.z - fz) ** 2))
    // Spawn towers and immediate-vicinity pieces on Frame 1; stagger the rest nearest-first.
    let imm = 0
    for (const item of initial) {
      const isTowerTile = item.kind === 'tile' && !!(item.t.model && (item.t.model.includes('tower05') || item.t.model.includes('tower04') || item.t.model.includes('orb-hut-')))
      const isTowerRoof = item.kind === 'roof' && item.r.typology === 'raisedPavilion'
      if (isTowerTile || isTowerRoof || imm < 8) {
        spawnCityItem(item)
        imm++
      } else {
        cityQueue.push(item)
      }
    }
    ensureCityStagger()
  }
  // Tower updraft beams: one light beacon up each tower's central hole (Luke, Dec 29).
  setTowerUpdrafts(city.roofs.filter(r => r.typology === 'raisedPavilion').map(r => ({ x: r.x, z: r.z, deck: r.top, height: towerHeightForSet(r.towerSet) })))
  const s = city.stats
  console.log(
    '[City] buildings ' + s.buildings + ' (courtyards capped ' + s.courtyardBuildings + '/' + s.candidates
    + ', assembled ' + s.assembledBuildings + ': ' + s.assembled2x2 + ' 2x2 + ' + s.assembled2x3 + ' 2x3)'
    + ' · roof tops ' + JSON.stringify(s.roofTops)
    + ' · connected ' + s.connectedBuildings + '/' + s.assembledBuildings
    + ' · bridges ' + s.bridgeTiles + ', ramps ' + s.rampTiles + ', upgrades ' + s.junctionsUpgraded
    + ' · ruins ' + city.ruins.length + ' (swaps ' + s.ruinSwaps + ': maze ' + s.ruinSwapMaze + ' + bridge ' + s.ruinSwapBridge + ', spurs ' + s.ruinSpurs + '; a ' + s.ruinA + ', b ' + s.ruinB + ')'
    + ' · assembled tiles ' + s.assembledTiles + ', caps ' + city.roofs.length
    + ' · typologies: sunken courts ' + s.sunkenCourts + ', raised pavilions ' + s.raisedPavilions
    + ' (enclosed caps ' + s.enclosedRoofs + ', skipped for clearance ' + s.pavilionsSkippedClearance + ')'
    + ' · bowls walled ' + s.bowlsWalled + ', pedestals walled ' + s.pedestalsWalled
    + ' · walls ' + city.walls.length + ' (building ' + s.buildingWalls + ', landmark ' + s.landmarkWalls + ', shortened ' + s.wallsShortened + ')'
    + ' · walls skipped for undercrossings ' + s.wallsSkippedUndercrossing
    + ' · cisterns replaced ' + s.cisternsReplaced
  )
}

/** Stream deferred city walls/roofs/tiles down to minY, nearest-first to (fx, fz). */
export function preloadPortalCityBuildings(x: number, y: number, z: number): number {
  if (!deferredCity.length) return 0
  const keep: DeferredCityItem[] = []
  let n = 0
  for (const item of deferredCity) {
    if (Math.abs(item.x - x) <= 80 && Math.abs(item.z - z) <= 80 && item.y >= y - 45 && item.y <= y + 45) {
      // A live roof under the peak bowl is skipped by spawnRoof, which replaces it with the bowl.
      cityQueue.push(item)
      n++
    } else keep.push(item)
  }
  deferredCity = keep
  if (n) ensureCityStagger()
  return n
}

export function revealCityBuildingsDownTo(minY: number, fx: number, fz: number): number {
  if (!deferredCity.length) return 0
  const ready: DeferredCityItem[] = []
  const keep: DeferredCityItem[] = []
  for (const item of deferredCity) {
    if (item.y >= minY) ready.push(item)
    else keep.push(item)
  }
  if (!ready.length) return 0
  deferredCity = keep
  ready.sort((a, b) => ((a.x - fx) ** 2 + (a.z - fz) ** 2) - ((b.x - fx) ** 2 + (b.z - fz) ** 2))
  for (const item of ready) cityQueue.push(item)
  ensureCityStagger()
  return ready.length
}
