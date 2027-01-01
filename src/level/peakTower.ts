/**
 * The full-width bottom terrace of tower05 on the highest walkable surface of the current level.
 * Shared by prebuilt and live levels; computed at runtime without changing saved dailies.
 */
import {
  engine, Entity, Transform, GltfContainer, GltfContainerLoadingState,
  GltfNodeModifiers, LoadingState, ColliderLayer,
} from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG, BEVY_TEST_Y_OFFSET } from '../config'
import { Placed, TILE_SCALE, STEP } from './generator'
import { cellCenter } from './walkBoxes'
import { tileMaterial } from './render'
import { onThemeChange } from '../client/themeState'
import { deferThemePaint } from '../client/themeRipple'
import type { CityPlan, CityTile } from './cityPlan'
import type { VerticalPrototypePlan } from './prototypeGen'
import { CB_KIND_ROOF, PrebuiltDay, PrebuiltTable } from './prebuiltTypes'
import { clearBowlPortal, placePeakPortalD20, setPortalBottomBowl, PortalSlotId } from './bowlPortal'

const ORIGINAL_SRC = 'assets/models/infill/tower05-cross.glb'
// Bottom terrace only, with closed flat tops and matching collider geometry.
const FULL = { src: 'assets/models/infill/tower05-bowl-terrace-shaft-quarter.glb', top: 29.791 }
const SHORT = { src: 'assets/models/infill/tower05-peak-terrace-shaft-quarter.glb', top: 12.572 }
const BOWL_SRC = FULL.src
const BASE_NATIVE = 0.25
const HALF_NATIVE = 21.002
const HEIGHT_LIMIT = 329.5 + BEVY_TEST_Y_OFFSET
const MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER

type Surface = { x: number; z: number; top: number; roof: boolean; flat: boolean }
type Point = { x: number; y: number; z: number }
export interface PeakTowerPlacement {
  x: number; base: number; z: number; top: number; scale: number; halfWidth: number
  surface: 'roof' | 'tile'
  src: string
}

/** Find the highest deck, then choose the best supported, unobstructed surface at that height. */
export function findPeakTower(surfaces: Surface[], spawn: Point, landmarks: Point[] = []): PeakTowerPlacement | null {
  if (!surfaces.length) return null
  const highest = Math.max(...surfaces.map(s => s.top))
  if (highest >= HEIGHT_LIMIT) return null
  const scale = TILE_SCALE
  const room = HEIGHT_LIMIT - highest
  const model = (FULL.top - BASE_NATIVE) * scale <= room ? FULL : SHORT
  // All saved dailies sit directly on the roof. Only an unusually high live peak needs a slight inset.
  const inset = Math.max(0, (model.top - BASE_NATIVE) * scale - room)
  const base = highest - inset
  const halfWidth = HALF_NATIVE * scale
  const blocked = (s: Surface, p: Point, margin: number) =>
    Math.abs(s.x - p.x) < halfWidth + margin && Math.abs(s.z - p.z) < halfWidth + margin
  const candidates = surfaces.filter(s =>
    s.flat && Math.abs(s.top - highest) < 0.01 &&
    !blocked(s, spawn, 12) &&
    !landmarks.some(p => Math.abs(p.y - highest) < 8 && blocked(s, p, 8))
  )
  candidates.sort((a, b) =>
    Number(b.roof) - Number(a.roof) ||
    ((a.x - spawn.x) ** 2 + (a.z - spawn.z) ** 2) - ((b.x - spawn.x) ** 2 + (b.z - spawn.z) ** 2) ||
    a.x - b.x || a.z - b.z
  )
  const s = candidates[0]
  if (!s) return null
  return {
    x: s.x, base, z: s.z,
    top: base + (model.top - BASE_NATIVE) * scale,
    scale, halfWidth, surface: s.roof ? 'roof' : 'tile', src: model.src,
  }
}

function tileSurfaces(tiles: Array<Pick<Placed, 'type' | 'x' | 'z' | 'y' | 'lat'> & { kind?: unknown }>): Surface[] {
  return tiles.map(t => {
    const c = cellCenter(t.lat ? 1 : 0, t.x, t.z)
    const ramp = t.type === 'ramp' && !t.kind
    return { x: c.x, z: c.z, top: t.y + BASE_NATIVE * TILE_SCALE + (ramp ? STEP : 0), roof: false, flat: !ramp }
  })
}

export function prebuiltPeakTower(day: PrebuiltDay, table: PrebuiltTable): PeakTowerPlacement | null {
  const surfaces: Surface[] = []
  // Rounded saved values: use the same 3-decimal deck heights as the saved level.
  const r3 = (v: number) => Math.round(v * 1000) / 1000
  for (let i = 0; i < day.lapT.length; i += 6) {
    const type = table.strings[day.lapT[i]] as Placed['type']
    const c = cellCenter((day.lapT[i + 5] & 1) ? 1 : 0, day.lapT[i + 2], day.lapT[i + 3])
    const ramp = type === 'ramp' && !(day.lapT[i + 5] & 2)
    surfaces.push({ x: c.x, z: c.z, top: r3(day.lapT[i + 4] + BASE_NATIVE * TILE_SCALE) + (ramp ? STEP : 0), roof: false, flat: !ramp })
  }
  for (let i = 0; i < day.cb.length; i += 10) {
    if (day.cb[i] !== CB_KIND_ROOF) continue
    surfaces.push({ x: day.cb[i + 2], z: day.cb[i + 4], top: r3(day.cb[i + 3] + BASE_NATIVE * TILE_SCALE), roof: true, flat: true })
  }
  const landmarks: Point[] = []
  for (let i = 0; i < day.bw.length; i += 10) landmarks.push({ x: day.bw[i + 1], y: r3(day.bw[i + 2] + BASE_NATIVE * TILE_SCALE), z: day.bw[i + 3] })
  for (let i = 0; i < day.pd.length; i += 5) landmarks.push({ x: day.pd[i], y: day.pd[i + 1], z: day.pd[i + 2] })
  const orbPoints = [day.ob.mB, day.ob.mO, day.ob.bB, day.ob.bO, day.ob.gB, day.ob.gO,
    ...day.ob.ex.flatMap(e => [e.b, e.o])].filter((p): p is [number, number, number] => Boolean(p))
  for (const p of orbPoints) landmarks.push({ x: p[0], y: p[2], z: p[1] })
  landmarks.push({ x: day.fb[0], y: day.fb[1], z: day.fb[2] })
  return findPeakTower(surfaces, { x: day.sp[0], y: day.sp[1], z: day.sp[2] }, landmarks)
}

export function livePeakTower(plan: VerticalPrototypePlan, city: CityPlan): PeakTowerPlacement | null {
  const surfaces = tileSurfaces(plan.tiles)
  surfaces.push(...tileSurfaces(city.tiles as CityTile[]))
  for (const r of city.roofs) surfaces.push({ x: r.x, z: r.z, top: Math.round(r.top * 1000) / 1000, roof: true, flat: true })
  const landmarks: Point[] = [
    ...Object.values(plan.bowls).filter((b): b is NonNullable<typeof b> => Boolean(b)).map(b => ({ x: b.x, y: b.top, z: b.z })),
    ...Object.values(plan.orbs).filter((o): o is NonNullable<typeof o> => Boolean(o)).map(o => ({ x: o.x, y: o.deck, z: o.z })),
    ...(plan.courts ?? []).map(c => ({ x: c.x, y: c.top, z: c.z })),
    ...(plan.extraLayers ?? []).flatMap(e => [
      { x: e.bowl.x, y: e.bowl.top, z: e.bowl.z },
      { x: e.orb.x, y: e.orb.deck, z: e.orb.z },
    ]),
  ]
  return findPeakTower(surfaces, plan.spawn, landmarks)
}

type TerraceEntry = { e: Entity; originY: number; slot: PortalSlotId }
let ents: TerraceEntry[] = []
let pending: TerraceEntry[] = []
let pumpOn = false
let bowlEnts: TerraceEntry[] = []
let bowlPending: TerraceEntry[] = []
let bowlPumpOn = false

function paint(e: Entity, originY: number): void {
  GltfNodeModifiers.createOrReplace(e, {
    modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, ORIGINAL_SRC, false, originY) }],
  })
}

const PUMP = 'peak-tower-colliders'
function pump(): void {
  pending = pending.filter(item => {
    if (!GltfContainer.getOrNull(item.e)) return false
    const state = GltfContainerLoadingState.getOrNull(item.e)?.currentState
    if (state === LoadingState.FINISHED) {
      const gltf = GltfContainer.getMutable(item.e)
      gltf.visibleMeshesCollisionMask = 0
      gltf.invisibleMeshesCollisionMask = MASK
      deferThemePaint(item.e, () => { if (GltfContainer.getOrNull(item.e)) paint(item.e, item.originY) })
      return false
    }
    return state !== LoadingState.NOT_FOUND && state !== LoadingState.FINISHED_WITH_ERROR
  })
  if (!pending.length && pumpOn) {
    engine.removeSystem(PUMP)
    pumpOn = false
  }
}

export function clearPeakTower(): void {
  for (const item of ents) if (Transform.getOrNull(item.e)) engine.removeEntity(item.e)
  ents = []
  pending = []
  if (pumpOn) {
    engine.removeSystem(PUMP)
    pumpOn = false
  }
  clearBowlTerrace()
  clearBowlPortal()
}

export function clearBowlTerrace(): void {
  for (const item of bowlEnts) if (Transform.getOrNull(item.e)) engine.removeEntity(item.e)
  bowlEnts = []
  bowlPending = []
  if (bowlPumpOn) {
    engine.removeSystem(BOWL_PUMP)
    bowlPumpOn = false
  }
}

function clearPeakTowerSlot(slot: PortalSlotId): void {
  ents = ents.filter(item => {
    if (item.slot !== slot) return true
    if (Transform.getOrNull(item.e)) engine.removeEntity(item.e)
    return false
  })
  pending = pending.filter(item => item.slot !== slot)
}

function clearBowlTerraceSlot(slot: PortalSlotId): void {
  bowlEnts = bowlEnts.filter(item => {
    if (item.slot !== slot) return true
    if (Transform.getOrNull(item.e)) engine.removeEntity(item.e)
    return false
  })
  bowlPending = bowlPending.filter(item => item.slot !== slot)
}

export function placePeakTower(p: PeakTowerPlacement | null, source: 'prebuilt' | 'live', parent?: Entity, slot: PortalSlotId = 'A', integrated = true): void {
  if (source === 'live') clearPeakTower()
  else clearPeakTowerSlot(slot)
  if (!p) {
    console.error('[PeakTower] ' + source + ': no clear surface at the highest deck')
    return
  }
  placePeakPortalD20(p.x, p.base, p.z, parent, slot)
  if (integrated) {
    console.log('[PeakTower] ' + source + ': integrated orb-hut arch-tile variants on ' + p.surface + ' at (' + p.x.toFixed(2) + ', ' + p.base.toFixed(3) + ', ' + p.z.toFixed(2) + '), top ' + p.top.toFixed(3) + ' m')
    return
  }
  const originY = p.base - BASE_NATIVE * TILE_SCALE
  const y = p.base - BASE_NATIVE * p.scale
  // Existing tower05 cross quarter: the tower centre is 32 native units from its origin.
  const offsets: Array<[number, number]> = [[32, 32], [32, -32], [-32, -32], [-32, 32]]
  offsets.forEach(([dx, dz], r) => {
    const e = engine.addEntity()
    Transform.create(e, {
      parent,
      position: Vector3.create(p.x - dx * p.scale, y, p.z - dz * p.scale),
      rotation: Quaternion.fromEulerDegrees(0, r * 90, 0),
      scale: Vector3.create(p.scale, p.scale, p.scale),
    })
    GltfContainer.create(e, { src: p.src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    paint(e, originY)
    const entry: TerraceEntry = { e, originY, slot }
    ents.push(entry)
    pending.push(entry)
  })
  if (!pumpOn) {
    engine.addSystem(pump, 1, PUMP)
    pumpOn = true
  }
  console.log('[PeakTower] ' + source + ': ' + p.surface + ' at (' + p.x.toFixed(2) + ', ' + p.base.toFixed(3) + ', ' + p.z.toFixed(2) +
    '), top ' + p.top.toFixed(3) + ' m, relative size ' + (p.scale / TILE_SCALE).toFixed(3))
}


const BOWL_PUMP = 'bowl-terrace-colliders'

function paintBowl(e: Entity, originY: number): void {
  GltfNodeModifiers.createOrReplace(e, {
    modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, ORIGINAL_SRC, false, originY) }],
  })
}

function bowlPump(): void {
  bowlPending = bowlPending.filter(item => {
    if (!GltfContainer.getOrNull(item.e)) return false
    const state = GltfContainerLoadingState.getOrNull(item.e)?.currentState
    if (state === LoadingState.FINISHED) {
      const gltf = GltfContainer.getMutable(item.e)
      gltf.visibleMeshesCollisionMask = 0
      gltf.invisibleMeshesCollisionMask = MASK
      deferThemePaint(item.e, () => { if (GltfContainer.getOrNull(item.e)) paintBowl(item.e, item.originY) })
      return false
    }
    return state !== LoadingState.NOT_FOUND && state !== LoadingState.FINISHED_WITH_ERROR
  })
  if (!bowlPending.length && bowlPumpOn) {
    engine.removeSystem(BOWL_PUMP)
    bowlPumpOn = false
  }
}

/** Full bottom terrace of tower05, with an open shaft, centered on the white finish bowl. */
export function placeBowlTerrace(x: number, base: number, z: number, source: 'prebuilt' | 'live', parent?: Entity, slot: PortalSlotId = 'A', integrated = true): void {
  if (source === 'live') clearBowlTerrace()
  else clearBowlTerraceSlot(slot)
  setPortalBottomBowl(x, base, z, slot, parent)
  if (integrated) {
    const top = base + (FULL.top - BASE_NATIVE) * TILE_SCALE
    console.log('[BowlTerrace] ' + source + ': integrated orb-hut arch-tile variants around white bowl at (' + x.toFixed(2) + ', ' + base.toFixed(3) + ', ' + z.toFixed(2) + '), top ' + top.toFixed(3) + ' m')
    return
  }
  const scale = TILE_SCALE
  const originY = base - BASE_NATIVE * scale
  const y = base - BASE_NATIVE * scale
  const offsets: Array<[number, number]> = [[32, 32], [32, -32], [-32, -32], [-32, 32]]
  offsets.forEach(([dx, dz], r) => {
    const e = engine.addEntity()
    Transform.create(e, {
      parent,
      position: Vector3.create(x - dx * scale, y, z - dz * scale),
      rotation: Quaternion.fromEulerDegrees(0, r * 90, 0),
      scale: Vector3.create(scale, scale, scale),
    })
    GltfContainer.create(e, { src: BOWL_SRC, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    paintBowl(e, originY)
    const entry: TerraceEntry = { e, originY, slot }
    bowlEnts.push(entry)
    bowlPending.push(entry)
  })
  if (!bowlPumpOn) {
    engine.addSystem(bowlPump, 1, BOWL_PUMP)
    bowlPumpOn = true
  }
  const top = base + (FULL.top - BASE_NATIVE) * scale
  console.log('[BowlTerrace] ' + source + ': white bowl at (' + x.toFixed(2) + ', ' + base.toFixed(3) + ', ' + z.toFixed(2) +
    '), top ' + top.toFixed(3) + ' m, shaft diameter ' + (24 * scale).toFixed(1) + ' m')
}

onThemeChange(() => {
  for (const item of ents) if (GltfContainer.getOrNull(item.e)) deferThemePaint(item.e, () => { if (GltfContainer.getOrNull(item.e)) paint(item.e, item.originY) })
  for (const item of bowlEnts) if (GltfContainer.getOrNull(item.e)) deferThemePaint(item.e, () => { if (GltfContainer.getOrNull(item.e)) paintBowl(item.e, item.originY) })
})
