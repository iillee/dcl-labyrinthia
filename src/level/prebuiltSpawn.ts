/**
 * Time-budgeted client spawner for prebuilt daily levels (src/data/prebuiltLevels.json),
 * with dual-slot ToggleState (State A <-> State B) support.
 *
 * State A is today's prebuilt level (default theme).
 * State B is the next prebuilt day in prebuiltLevels.json (neon theme — magenta-pink blocks,
 * cyan water, golden yellow lily pads & moss).
 *
 * State A spawns first within <= 4 ms or <= 12 items/frame. Once A's stage-0 spawn finishes,
 * State B builds incrementally in the background (<= 2 ms or <= 4 items/frame) under its own
 * root entity parked at y = -5000. Swapping A <-> B through the white bowls flips the two
 * roots in one step, preserves each state's water stage, orbs, theme, and win state, and
 * ensures only the active state's water, koi, ripples, lily pads, and orbs tick.
 */
import { groundTrimSrc, groundTrimMossScaleY } from './groundTrim'
import { matchSessionHuts } from './hutPairs'
import {
  ColliderLayer,
  engine,
  Entity,
  GltfContainer,
  GltfContainerLoadingState,
  GltfNodeModifiers,
  LoadingState,
  Material,
  MeshCollider,
  MeshRenderer,
  Transform,
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { Placed, TILE_SCALE, CELL, MAZE_ORIGIN, ROT_OFFSET, MIN_Y } from './generator'
import { TileType } from './tiles'
import { heightGradientColor, setExternalSpawnFloorReady, tileMaterial } from './render'
import {
  clearKeyOrb,
  KeyOrbSnapshot,
  placePrototypeKeyOrbs,
  PrototypeOrbLayout,
  seatAllPrototypeOrbs,
  setOrbInfillPieces,
  snapshotKeyOrbs,
} from './keyOrb'
import {
  beginWinSession,
  clearWinGate,
  recordWinActForForwardTravel,
  resetWinSession,
  setWinSessionAct,
  getWinGateSnapshot,
  placePrototypeWinBowl,
  restoreWinGateSnapshot,
  syncFinishBeaconForSwap,
  WinGateSnapshot,
} from './winGate'
import { chestsEnabled, Court } from './expedition'
import { resetEquipment } from '../client/abilityState'
import { clearTowerUpdrafts, setTowerUpdrafts } from '../client/towerUpdraft'
import { towerHeightAt } from './towerHeights'
import {
  getWaterDrainStage,

  onWaterDrainStage,
  restoreWaterForState,
  setRestoringWaterState,
  setPoolSurfaces,
  setWaterLevel,
  setWaterStageTargets,
  spawnPoolLayers,
  spawnStillWater,
  SWIM_DEPTH,
} from '../client/water'
import { setLapLevel, syncWaterLapForTeleport } from '../client/waterLap'
import { syncSwimFloorForTeleport } from '../client/swim'
import { cisternWallBox, setLapBarriers, setLapPools, setLapWalls } from '../client/waterLapPlan'
import { cityWallBox } from './cityPlan'
import {
  FixedLilyPad,
  revealLilypadsDownTo,
  setCityObstacles,
  setLilypadLevel,
  setLilypadStreamContext,
  setPrototypeLilypads,
  syncLilypadsForTeleport,
} from '../client/lilypads'
import {
  buildAmbientLife,
  clearAmbientLife,
  revealAmbientLifeDownTo,
  setPrebuiltFlyPoints,
  syncAmbientLifeForTeleport,
} from '../client/ambientLife'
import {
  buildSeagulls,
  clearSeagulls,
  registerWindMossEntity,
  revealSeagullsDownTo,
  syncSeagullsForTeleport,
} from '../client/seagulls'
import { getTheme, onThemeChange, setTheme, Theme } from '../client/themeState'
import { isDebugDrainActive, isDebugDrainRun } from '../shared/debugDrain'
import { deferThemePaint } from '../client/themeRipple'
import {
  BW_FLAG_INVIS_COLLIDER,
  CB_FLAG_INVIS_COLLIDER,
  CB_FLAG_SUBMERGED_WALL,
  CB_KIND_ROOF,
  CB_KIND_RUIN,
  CB_KIND_TILE,
  CB_KIND_WALL,
  LAPT_FLAG_HAS_KIND,
  LAPT_FLAG_SHIFTED,
  LT_FLAG_OWN_COLLIDER,
  PrebuiltDay,
  PrebuiltTable,
} from './prebuiltTypes'
import type { VerticalPrototypePlan } from './prototypeGen'
import { clearPeakTower, placePeakTower, prebuiltPeakTower, placeBowlTerrace } from './peakTower'
import { PortalSlotId, registerPortalToggle, setActivePortalSlot } from './bowlPortal'
import type { CityPlan, CityRoof, CityTile, CityWall } from './cityPlan'
import type { CisternPick } from './cisternPick'

export const PREBUILT_FRAME_BUDGET_MS = 4
export const PREBUILT_MAX_ITEMS_PER_FRAME = 12
const BG_FRAME_BUDGET_MS = 2
const BG_MAX_ITEMS_PER_FRAME = 4
const INACTIVE_ROOT_Y = -5000

export const STATE_A_THEME: Theme = 'default'
export const STATE_B_THEME: Theme = 'neon'
export const STATE_C_THEME: Theme = 'sunset'

const ALL_SLOTS: readonly PortalSlotId[] = ['A', 'B', 'C']
const SLOT_THEMES: Record<PortalSlotId, Theme> = {
  A: STATE_A_THEME,
  B: STATE_B_THEME,
  C: STATE_C_THEME,
}
const BG_ORDER: Record<PortalSlotId, readonly PortalSlotId[]> = {
  A: ['B', 'C'],
  B: ['C', 'A'],
  C: ['A', 'B'],
}

function freshGameplayState(theme: Theme): SlotGameplayState {
  return {
    theme,
    waterStage: 0,
    debugDrainActive: false,
    debugDrainRun: false,
    orbSnapshot: null,
    win: { winModalOpen: false, suppressedUntilExit: false, winDismissed: false },
  }
}

const MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER

function nowMs(): number {
  const perf = (globalThis as unknown as { performance?: { now?: () => number } }).performance
  return perf && typeof perf.now === 'function' ? perf.now() : Date.now()
}

const MOSS_SRC: Record<Theme, Record<string, string>> = {
  default: {
    'drape-a': 'assets/models/props/moss-drape-a.glb',
    'drape-b': 'assets/models/props/moss-drape-b.glb',
    'tuft-a': 'assets/models/props/moss-tuft-a.glb',
    'corner': 'assets/models/props/moss-corner.glb',
  },
  neon: {
    'drape-a': 'assets/models/props/moss-drape-a-gold.glb',
    'drape-b': 'assets/models/props/moss-drape-b-gold.glb',
    'tuft-a': 'assets/models/props/moss-tuft-a-gold.glb',
    'corner': 'assets/models/props/moss-corner-gold.glb',
  },
  sunset: {
    'drape-a': 'assets/models/props/moss-drape-a-mint.glb',
    'drape-b': 'assets/models/props/moss-drape-b-mint.glb',
    'tuft-a': 'assets/models/props/moss-tuft-a-mint.glb',
    'corner': 'assets/models/props/moss-corner-mint.glb',
  },
  blue: {
    'drape-a': 'assets/models/props/moss-drape-a-lime.glb',
    'drape-b': 'assets/models/props/moss-drape-b-lime.glb',
    'tuft-a': 'assets/models/props/moss-tuft-a-lime.glb',
    'corner': 'assets/models/props/moss-corner-lime.glb',
  },
}

export interface PrebuiltSpawnResult {
  spawn: { x: number; y: number; z: number }
  tiles: Placed[]
  ramps: number
  magentaOrb: { x: number; z: number; deck: number }
}

type QueueItem = {
  revealStage: number
  distSq: number
  priority: number // lower spawns first
  spawn: () => void
  portalArea?: boolean
  position?: { x: number; y: number; z: number }
}

type LevelTileLoad = {
  slotId: PortalSlotId
  ent: Entity
  src: string
  tier: number
  ownCollider: boolean
  wait: number
  tries: number
  wrote: boolean
  seals: number
  age: number
}

type SimpleColliderLoad = {
  slotId: PortalSlotId
  ent: Entity
  invisMask: number
  seals: number
  repaint?: () => void
}

interface SlotGameplayState {
  theme: Theme
  waterStage: number
  debugDrainActive: boolean
  debugDrainRun: boolean
  orbSnapshot: KeyOrbSnapshot | null
  win: WinGateSnapshot
}

interface PrebuiltSlot {
  id: PortalSlotId
  solidGlts?: Array<{ e: Entity; own: boolean }>
  savedGameplay?: boolean
  day: PrebuiltDay
  dayKey: string
  root: Entity
  ents: Entity[]
  cleanups: Array<() => void>
  spawnQueue: QueueItem[]
  deferredItems: QueueItem[]
  themedTiles: Array<{ e: Entity; tier: number; src: string }>
  themedPiers: Array<{ e: Entity; tier: number; src: string; y: number }>
  themedCity: Array<{ e: Entity; kind: 'wall' | 'roof' | 'tile' | 'ruin'; src: string }>
  themedCisternWalls: Entity[]
  themedBowls: Array<{ e: Entity; tint?: [number, number, number] }>
  mossEnts: Array<{ e: Entity; model: string }>
  paintedTheme: Theme | null
  revealedStage: number
  gameplay: SlotGameplayState
  // Precomputed runtime descriptors for instant bind/swap
  spawnResult: PrebuiltSpawnResult
  fb: [number, number, number, number, number]
  beams: Array<{ x: number; z: number; deck: number; height?: number }>
  courts: Court[]
  orbLayout: PrototypeOrbLayout
  levelTilesOnly: Placed[]
  cityTilesOnly: CityTile[]
  cityRoofsOnly: CityRoof[]
  poolSurfaces: Array<{ x: number; z: number; sx: number; sz: number; y: number }>
  lapBarriers: ReturnType<typeof cisternWallBox>[]
  lapWalls: Parameters<typeof setLapWalls>[0]
  allLapTiles: Placed[]
  lightPlan: VerticalPrototypePlan
  lightCity: CityPlan
  cityObsRects: Array<{ x0: number; x1: number; z0: number; z1: number }>
  fixedPads: FixedLilyPad[]
  focus: { x: number; z: number }
  minY0: number
}

let slots: Partial<Record<PortalSlotId, PrebuiltSlot>> = {}
let activeSlot: PrebuiltSlot | null = null
let cleanups: Array<() => void> = []
let tileLoads: LevelTileLoad[] = []
let simpleLoads: SimpleColliderLoad[] = []

let spawnSystemOn = false
let colliderSystemOn = false
let retryGap = 0
let onInitialDone: ((res: PrebuiltSpawnResult) => void) | null = null
let onSwapCallback: ((res: PrebuiltSpawnResult) => void) | null = null
let initialDoneFired = false
let inSwap = false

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

/** Matches prototypeLayout.ts: plate follows height gradient, 'bowl' node keeps its fixed puzzle colour. */
function bowlModifiers(e: Entity, bowlTint?: [number, number, number]) {
  const mods: { path: string; material: ReturnType<typeof tileMaterial> }[] = [
    { path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.pinkzone.magentaTileSrc, false, Transform.getOrNull(e)?.position.y) },
  ]
  if (bowlTint) mods.push({ path: 'bowl', material: coloredBowlMaterial(bowlTint) })
  return mods
}

function paintLevelTile(e: Entity, tier: number, src: string): void {
  if (CONFIG.tileSet !== 'tiles32' || !GltfContainer.getOrNull(e)) return
  const y = Transform.getOrNull(e)?.position.y
  GltfNodeModifiers.createOrReplace(e, {
    modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(tier, src, false, y) }],
  })
}

function paintCityPiece(e: Entity, kind: 'wall' | 'roof' | 'tile' | 'ruin', src: string): void {
  if (!GltfContainer.getOrNull(e)) return
  const y = Transform.getOrNull(e)?.position.y
  const material = kind === 'tile'
    ? tileMaterial(0, src, false, y)
    : tileMaterial(0, kind === 'roof' ? CONFIG.pinkzone.flatTileSrc : CONFIG.cisterns.src, false, y)
  GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: CONFIG.tileNodePath, material }] })
}

function paintCisternWall(e: Entity): void {
  if (!GltfContainer.getOrNull(e)) return
  const y = Transform.getOrNull(e)?.position.y
  GltfNodeModifiers.createOrReplace(e, {
    modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.cisterns.src, false, y) }],
  })
}

function paintPierBox(e: Entity, tier: number, src: string, y: number): void {
  if (!Transform.getOrNull(e)) return
  const mat = tileMaterial(tier, src, false, y)
  const pierAlbedo = CONFIG.heightGradient.enabled ? heightGradientColor(y) : (mat.material as any).pbr.albedoColor
  Material.setPbrMaterial(e, { albedoColor: pierAlbedo, roughness: 1, metallic: 0, specularIntensity: 0 })
}

function spawnUnderBoxes(slot: PrebuiltSlot, parent: Entity, boxSet: number[] | undefined): void {
  if (!boxSet || !boxSet.length) return
  for (let i = 0; i < boxSet.length; i += 6) {
    const c = engine.addEntity()
    Transform.create(c, {
      parent,
      position: Vector3.create(boxSet[i], boxSet[i + 1], boxSet[i + 2]),
      scale: Vector3.create(boxSet[i + 3], boxSet[i + 4], boxSet[i + 5]),
    })
    MeshCollider.setBox(c, ColliderLayer.CL_PHYSICS)
    slot.ents.push(c)
  }
}

function repaintSlot(slot: PrebuiltSlot, theme: Theme, instant: boolean): void {
  const run = (e: Entity, fn: () => void) => {
    if (instant) fn()
    else deferThemePaint(e, fn)
  }
  for (let i = slot.themedTiles.length - 1; i >= 0; i--) {
    const t = slot.themedTiles[i]
    if (!GltfContainer.getOrNull(t.e)) { slot.themedTiles.splice(i, 1); continue }
    run(t.e, () => paintLevelTile(t.e, t.tier, t.src))
  }
  for (let i = slot.themedPiers.length - 1; i >= 0; i--) {
    const p = slot.themedPiers[i]
    if (!Transform.getOrNull(p.e)) { slot.themedPiers.splice(i, 1); continue }
    run(p.e, () => paintPierBox(p.e, p.tier, p.src, p.y))
  }
  for (let i = slot.themedCity.length - 1; i >= 0; i--) {
    const c = slot.themedCity[i]
    if (!GltfContainer.getOrNull(c.e)) { slot.themedCity.splice(i, 1); continue }
    run(c.e, () => paintCityPiece(c.e, c.kind, c.src))
  }
  for (let i = slot.themedCisternWalls.length - 1; i >= 0; i--) {
    const e = slot.themedCisternWalls[i]
    if (!GltfContainer.getOrNull(e)) { slot.themedCisternWalls.splice(i, 1); continue }
    run(e, () => paintCisternWall(e))
  }
  for (let i = slot.themedBowls.length - 1; i >= 0; i--) {
    const b = slot.themedBowls[i]
    if (!GltfContainer.getOrNull(b.e)) { slot.themedBowls.splice(i, 1); continue }
    run(b.e, () => {
      if (GltfContainer.getOrNull(b.e)) GltfNodeModifiers.createOrReplace(b.e, { modifiers: bowlModifiers(b.e, b.tint) })
    })
  }
  for (let i = slot.mossEnts.length - 1; i >= 0; i--) {
    const m = slot.mossEnts[i]
    const g = GltfContainer.getMutableOrNull(m.e)
    if (!g) { slot.mossEnts.splice(i, 1); continue }
    g.src = MOSS_SRC[theme][m.model] ?? MOSS_SRC.default[m.model]
  }
  slot.paintedTheme = theme
}

function ensureColliderPump(): void {
  if (colliderSystemOn) return
  colliderSystemOn = true
  engine.addSystem(pumpPrebuiltColliders, 10, 'prebuilt-colliders')
}

function pumpPrebuiltColliders(): void {
  retryGap++

  // 1. Level tiles (matches render.ts flushColliders)
  for (let i = tileLoads.length - 1; i >= 0; i--) {
    const item = tileLoads[i]
    const gltf = GltfContainer.getOrNull(item.ent)
    if (!gltf) { tileLoads.splice(i, 1); continue }
    const s = GltfContainerLoadingState.getOrNull(item.ent)?.currentState
    if (s === LoadingState.FINISHED_WITH_ERROR) { tileLoads.splice(i, 1); continue }
    if (s !== LoadingState.FINISHED) continue
    if (!item.wrote) {
      if (item.wait++ < 2) continue
      const g = GltfContainer.getMutable(item.ent)
      if (item.ownCollider) {
        g.invisibleMeshesCollisionMask = MASK
      } else {
        g.visibleMeshesCollisionMask = MASK
      }
      if (activeSlot?.id === item.slotId) {
        paintLevelTile(item.ent, item.tier, item.src)
      } else {
        const sl = slots[item.slotId]
        if (sl) sl.paintedTheme = null
      }
      item.wrote = true
      continue
    }
    if (!item.ownCollider) {
      item.age++
      if (item.seals < 2 && (item.age === 6 || item.age === 30)) {
        const g = GltfContainer.getMutable(item.ent)
        g.visibleMeshesCollisionMask = 0
        g.visibleMeshesCollisionMask = MASK
        item.seals++
      } else if (item.age >= 30) {
        tileLoads.splice(i, 1)
      }
    } else if (item.tries < 1 && (retryGap % 24) === 0) {
      const g = GltfContainer.getMutable(item.ent)
      g.invisibleMeshesCollisionMask = 0
      g.invisibleMeshesCollisionMask = MASK
      item.tries++
      tileLoads.splice(i, 1)
    }
  }

  // 2. City buildings, cistern walls, bowls
  for (let i = simpleLoads.length - 1; i >= 0; i--) {
    const item = simpleLoads[i]
    const g = GltfContainer.getMutableOrNull(item.ent)
    if (!g) { simpleLoads.splice(i, 1); continue }
    const s = GltfContainerLoadingState.getOrNull(item.ent)?.currentState
    if (s === LoadingState.FINISHED_WITH_ERROR) { simpleLoads.splice(i, 1); continue }
    if (s !== LoadingState.FINISHED) continue
    if (item.invisMask) g.invisibleMeshesCollisionMask = item.invisMask
    if (item.repaint) {
      if (activeSlot?.id === item.slotId) {
        item.repaint()
      } else {
        const sl = slots[item.slotId]
        if (sl) sl.paintedTheme = null
      }
    }
    if (item.seals > 0) {
      if (item.invisMask) {
        g.invisibleMeshesCollisionMask = 0
        g.invisibleMeshesCollisionMask = item.invisMask
      }
      item.seals--
      continue
    }
    simpleLoads.splice(i, 1)
  }

  if (!tileLoads.length && !simpleLoads.length) {
    engine.removeSystem('prebuilt-colliders')
    colliderSystemOn = false
  }
}

function finishInitialSpawn(): void {
  if (initialDoneFired) return
  initialDoneFired = true
  const cb = onInitialDone
  const res = activeSlot?.spawnResult ?? null
  onInitialDone = null
  if (cb && res) cb(res)
}

function nextBackgroundSlot(): PrebuiltSlot | null {
  const order = activeSlot ? BG_ORDER[activeSlot.id] : ALL_SLOTS
  for (const id of order) {
    const sl = slots[id]
    if (sl && sl.spawnQueue.length > 0) return sl
  }
  return null
}

function hasAnyQueued(): boolean {
  for (const id of ALL_SLOTS) {
    if ((slots[id]?.spawnQueue.length ?? 0) > 0) return true
  }
  return false
}

function pumpPrebuiltSpawn(): void {
  const cur = activeSlot

  if (cur && cur.spawnQueue.length > 0) {
    const t0 = nowMs()
    let count = 0
    while (cur.spawnQueue.length && count < PREBUILT_MAX_ITEMS_PER_FRAME) {
      if (count > 0 && nowMs() - t0 >= PREBUILT_FRAME_BUDGET_MS) break
      const item = cur.spawnQueue.shift()!
      item.spawn()
      count++
    }
    if (cur.id === 'A' && !cur.spawnQueue.length) {
      finishInitialSpawn()
    }
  } else if (initialDoneFired) {
    // Background preload of inactive acts in cycle order (B after A, then C) at a gentle per-frame budget
    const bg = nextBackgroundSlot()
    if (bg) {
      const t0 = nowMs()
      let count = 0
      while (bg.spawnQueue.length && count < BG_MAX_ITEMS_PER_FRAME) {
        if (count > 0 && nowMs() - t0 >= BG_FRAME_BUDGET_MS) break
        const item = bg.spawnQueue.shift()!
        item.spawn()
        count++
      }
    }
  }

  if (!hasAnyQueued()) {
    engine.removeSystem('prebuilt-spawn')
    spawnSystemOn = false
    finishInitialSpawn()
  }
}

function ensureSpawnPump(): void {
  if (hasAnyQueued() && !spawnSystemOn) {
    spawnSystemOn = true
    engine.addSystem(pumpPrebuiltSpawn, 5, 'prebuilt-spawn')
  }
}

function revealDeferredForSlot(slot: PrebuiltSlot, upToStage: number, synchronous: boolean): void {
  if (upToStage <= slot.revealedStage) return
  slot.revealedStage = upToStage
  const pt = Transform.getOrNull(engine.PlayerEntity)?.position
  const px = pt ? pt.x : slot.focus.x
  const pz = pt ? pt.z : slot.focus.z
  const toRun: QueueItem[] = []
  const keep: QueueItem[] = []
  for (const item of slot.deferredItems) {
    if (item.revealStage <= upToStage) {
      toRun.push(item)
    } else {
      keep.push(item)
    }
  }
  slot.deferredItems = keep
  if (toRun.length) {
    if (synchronous) {
      for (const item of toRun) item.spawn()
    } else {
      for (const item of toRun) slot.spawnQueue.push(item)
      slot.spawnQueue.sort((a, b) => a.priority - b.priority || a.distSq - b.distSq)
      ensureSpawnPump()
    }
  }
  const waterY = slot.day.w[Math.min(upToStage, slot.day.w.length - 1)] ?? slot.day.w[0]
  const revealMinY = upToStage >= slot.day.w.length - 1 ? -Infinity : waterY - 15
  revealLilypadsDownTo(revealMinY, px, pz)
  revealAmbientLifeDownTo(revealMinY)
  revealSeagullsDownTo(waterY, revealMinY)
}

function bindSlotRuntime(
  slot: PrebuiltSlot,
  orbSnapshot: KeyOrbSnapshot | null,
  winSnapshot: WinGateSnapshot | null,
  landAt: 'top' | 'bottom' | null,
): void {
  const [fbX, fbTop, fbZ, fbLevel, fbStage] = slot.fb
  clearWinGate()
  placePrototypeWinBowl(fbX, fbZ, fbTop, fbLevel, fbStage, slot.root)
  if (winSnapshot) {
    restoreWinGateSnapshot({
      ...winSnapshot,
      // Prevent re-popping the win modal when arriving at a drained bottom bowl from the other state's peak
      suppressedUntilExit: landAt === 'bottom' ? true : winSnapshot.suppressedUntilExit,
    })
  }

  clearTowerUpdrafts()
  setTowerUpdrafts(slot.beams)


  clearKeyOrb()
  setOrbInfillPieces({ roofs: slot.cityRoofsOnly, tiles: slot.cityTilesOnly })
  placePrototypeKeyOrbs(slot.orbLayout, slot.levelTilesOnly, orbSnapshot)

  setPoolSurfaces(slot.poolSurfaces)
  setLapPools(slot.poolSurfaces)
  setLapBarriers(slot.lapBarriers)
  setLapWalls(slot.lapWalls)
  setLapLevel(slot.allLapTiles)

  const stage = slot.gameplay.waterStage
  const waterY = slot.day.w[Math.min(stage, slot.day.w.length - 1)] ?? slot.day.w[0]
  const minY = stage >= slot.day.w.length - 1 ? -Infinity : waterY - 15

  clearAmbientLife()
  clearSeagulls()
  try {
    setPrebuiltFlyPoints(slot.day.fp)
    buildAmbientLife(slot.lightPlan, slot.lightCity, slot.day.s, minY)
  } catch (e) {
    console.error('[Boot] prebuilt ambient life failed, continuing:', e)
  }
  clearSeagulls()
  try {
    buildSeagulls(slot.lightPlan, slot.lightCity, slot.day.s, waterY, minY, slot.mossEnts, slot)
  } catch (e) {
    console.error('[Boot] prebuilt seagulls failed, continuing:', e)
  }

  try {
    setCityObstacles(slot.cityObsRects)
    setLilypadStreamContext(minY, slot.focus)
    setLilypadLevel(slot.levelTilesOnly, slot.day.s, slot.lightPlan, slot.lightCity)
    setPrototypeLilypads(slot.fixedPads, true)
  } catch (e) {
    console.error('[Boot] prebuilt lilypads failed, continuing:', e)
  }
}

/** Ensure the destination and its neighboring buildings are solid before movePlayerTo is requested. */
function restoreArrivalColliders(slot: PrebuiltSlot, dest?: { x: number; y: number; z: number }): void {
  const root = Transform.getMutable(slot.root)
  root.position.x = 0
  root.position.y = 0
  root.position.z = 0

  if (dest) {
    const remaining: QueueItem[] = []
    for (const item of slot.deferredItems) {
      const p = item.position
      if (p && Math.abs(p.x - dest.x) <= 144 && Math.abs(p.z - dest.z) <= 144 && p.y >= dest.y - 45 && p.y <= dest.y + 45) {
        item.spawn()
      } else {
        remaining.push(item)
      }
    }
    slot.deferredItems = remaining
  }

  for (const item of slot.solidGlts ?? []) {
    const g = GltfContainer.getOrNull(item.e)
    if (!g) continue
    const t = Transform.getOrNull(item.e)
    if (t && t.parent !== slot.root) Transform.getMutable(item.e).parent = slot.root
    const active = ((g.visibleMeshesCollisionMask ?? 0) | (g.invisibleMeshesCollisionMask ?? 0)) & ColliderLayer.CL_PHYSICS
    if (!active) {
      const m = GltfContainer.getMutable(item.e)
      if (item.own) {
        m.visibleMeshesCollisionMask = 0
        m.invisibleMeshesCollisionMask = MASK
      } else {
        m.visibleMeshesCollisionMask = MASK
        m.invisibleMeshesCollisionMask = 0
      }
    }
  }
}

function swapActiveSlot(nextId: PortalSlotId, landAt: 'top' | 'bottom', dest?: { x: number; y: number; z: number }): void {
  const cur = activeSlot
  const next = slots[nextId]
  if (!cur || !next || cur.id === next.id) return

  const t0 = nowMs()
  inSwap = true
  setRestoringWaterState(true)
  try {
    // 1. Snapshot outgoing state's gameplay state
    cur.savedGameplay = true
    cur.gameplay = {
      theme: getTheme(),
      waterStage: getWaterDrainStage(),
      debugDrainActive: isDebugDrainActive(),
      debugDrainRun: isDebugDrainRun(),
      orbSnapshot: snapshotKeyOrbs(),
      win: getWinGateSnapshot(),
    }

    if (landAt === 'top') recordWinActForForwardTravel()

    // Forward into B or C starts that act fresh. Completing C and returning to A restores A's saved state.
    // Going back via a peak to the previous act's bottom also restores its saved drained state as left.
    let fallbackDrained = false
    if (landAt === 'top' && next.id === 'A') {
      if (!next.savedGameplay) {
        // Nothing was saved for A: use a fully drained, solved state without opening the win modal.
        fallbackDrained = true
        next.gameplay = freshGameplayState(SLOT_THEMES.A)
        next.gameplay.waterStage = Math.max(0, next.day.w.length - 1)
        next.gameplay.win = { winModalOpen: false, suppressedUntilExit: true, winDismissed: true }
        next.savedGameplay = true
      }
    } else if (landAt === 'top') {
      next.gameplay = freshGameplayState(SLOT_THEMES[next.id])
    }

    // 2. Flip root entities in one step (1 Transform write each)
    Transform.getMutable(cur.root).position.y = INACTIVE_ROOT_Y
    Transform.getMutable(next.root).position.y = 0
    activeSlot = next
    setActivePortalSlot(next.id)

    // 3. Flush any remaining background-build items for incoming slot (usually 0)
    if (next.spawnQueue.length > 0) {
      while (next.spawnQueue.length > 0) {
        const item = next.spawnQueue.shift()!
        item.spawn()
      }
      next.paintedTheme = null
    }
    if (next.gameplay.waterStage > next.revealedStage) {
      revealDeferredForSlot(next, next.gameplay.waterStage, true)
      next.paintedTheme = null
    }

    // 4. Instant theme switch (no ripple delay) + repaint incoming slot only if needed
    // Each act always has its own palette, in both portal directions, regardless of saved state.
    const targetTheme = SLOT_THEMES[next.id]
    next.gameplay.theme = targetTheme
    setTheme(targetTheme, true)
    if (next.paintedTheme !== targetTheme) {
      repaintSlot(next, targetTheme, true)
    }

    // 5. Restore incoming state's water stage & debug-drain flags instantly
    restoreWaterForState(
      next.day.w,
      next.gameplay.waterStage,
      next.gameplay.debugDrainActive,
      next.gameplay.debugDrainRun,
    )

    // 6. Rebind active-only runtime subsystems (winGate, orbs, waterLap, koi, lilypads, updrafts)
    setWinSessionAct(next.id)
    bindSlotRuntime(next, next.gameplay.orbSnapshot, next.gameplay.win, landAt)
    if (fallbackDrained) seatAllPrototypeOrbs()

    // The portal requests player movement only after this swap callback returns.
    restoreArrivalColliders(next, dest)

    // Restore once more after rebuilding orbs: final, silent snap to this state's saved water.
    restoreWaterForState(
      next.day.w,
      next.gameplay.waterStage,
      next.gameplay.debugDrainActive,
      next.gameplay.debugDrainRun,
    )
    const fx = dest ? dest.x : next.focus.x
    const fz = dest ? dest.z : next.focus.z
    const fy = dest ? dest.y : next.spawnResult.spawn.y
    syncLilypadsForTeleport(fx, fz)
    syncAmbientLifeForTeleport(fx, fy, fz)
    if (typeof syncSeagullsForTeleport === 'function') syncSeagullsForTeleport(fx, fy, fz)
    syncWaterLapForTeleport(fx, fz)
    syncSwimFloorForTeleport()
    syncFinishBeaconForSwap()

    // Rebinding and revealing arrival geometry may have created more objects. Finish painting now.
    if (getTheme() !== targetTheme) setTheme(targetTheme, true)
    if (next.paintedTheme !== targetTheme) repaintSlot(next, targetTheme, true)

    onSwapCallback?.(next.spawnResult)
    console.log(
      `[ToggleState] ${cur.id}(${cur.dayKey}) -> ${next.id}(${next.dayKey}) theme=${targetTheme} waterStage=${next.gameplay.waterStage} landAt=${landAt} in ${Math.round(nowMs() - t0)}ms`,
    )
  } finally {
    setRestoringWaterState(false)
    inSwap = false
  }
}

export function isPrebuiltActive(): boolean {
  return activeSlot !== null
}

export function getActivePrebuiltSlotId(): PortalSlotId | null {
  return activeSlot?.id ?? null
}

export function isPrebuiltSpawnFloorReady(): boolean {
  if (!activeSlot || !initialDoneFired || activeSlot.spawnQueue.length > 0) return false
  for (const item of tileLoads) {
    if (item.slotId === activeSlot.id && !item.wrote) return false
  }
  return true
}

export function prebuiltQueueLength(): number {
  return activeSlot?.spawnQueue.length ?? 0
}

export function prebuiltDeferredLength(): number {
  return activeSlot?.deferredItems.length ?? 0
}

export function clearPrebuiltLevel(): void {
  resetWinSession()
  registerPortalToggle(null)
  setActivePortalSlot('A')
  tileLoads = []
  simpleLoads = []
  onInitialDone = null
  onSwapCallback = null
  initialDoneFired = false
  clearPeakTower()
  setExternalSpawnFloorReady(null)
  if (spawnSystemOn) {
    engine.removeSystem('prebuilt-spawn')
    spawnSystemOn = false
  }
  if (colliderSystemOn) {
    engine.removeSystem('prebuilt-colliders')
    colliderSystemOn = false
  }
  for (const fn of cleanups) {
    try { fn() } catch { /* ignore */ }
  }
  cleanups = []
  clearKeyOrb()
  clearWinGate()
  clearTowerUpdrafts()
  clearAmbientLife()
  resetEquipment(false)
  setCityObstacles([])
  setPoolSurfaces([])
  setLapPools([])
  setLapBarriers([])
  setLapWalls([])
  setLapLevel([])

  for (const id of ALL_SLOTS) {
    const sl = slots[id]
    if (!sl) continue
    for (const fn of sl.cleanups) {
      try { fn() } catch { /* ignore */ }
    }
    for (const e of sl.ents) {
      if (Transform.getOrNull(e)) engine.removeEntity(e)
    }
    if (Transform.getOrNull(sl.root)) engine.removeEntity(sl.root)
  }
  slots = {}
  activeSlot = null
}

// Instant theme/color-switch recolor for ONLY the active slot (inactive slot stays painted in its own theme).
onThemeChange((theme) => {
  if (!activeSlot || inSwap) return
  if (activeSlot.paintedTheme === theme) return
  repaintSlot(activeSlot, theme, false)
})

function buildSlot(
  slotId: PortalSlotId,
  day: PrebuiltDay,
  dayKey: string,
  table: PrebuiltTable,
  startTheme: Theme,
  isActive: boolean,
): PrebuiltSlot {
  const str = table.strings
  const boxSets = table.boxSets
  const fx = day.sp[0]
  const fz = day.sp[2]
  const distSq = (x: number, z: number) => (x - fx) ** 2 + (z - fz) ** 2

  const root = engine.addEntity()
  Transform.create(root, { position: Vector3.create(0, isActive ? 0 : INACTIVE_ROOT_Y, 0) })

  const hasOrbHutVariants = table.strings.some(s => s.includes('orb-hut-'))
  const peakSurface = prebuiltPeakTower(day, table)
  placePeakTower(peakSurface, 'prebuilt', root, slotId, hasOrbHutVariants)
  placeBowlTerrace(day.fb[0], day.fb[1], day.fb[2], 'prebuilt', root, slotId, hasOrbHutVariants)



  // Reconstruct lightweight Placed[] for level tiles + city tiles
  const levelTilesOnly: Placed[] = []
  const cityTilesOnly: CityTile[] = []
  const cityTileByPos = new Map<string, CityTile>()
  const cityTilePosKey = (x: number, y: number, z: number) =>
    Math.round(x * 100) + ',' + Math.round(y * 100) + ',' + Math.round(z * 100)
  const allLapTiles: Placed[] = []
  const totalLap = day.lapT.length / 6
  for (let idx = 0; idx < totalLap; idx++) {
    const i = idx * 6
    const type = str[day.lapT[i]] as TileType
    const r = day.lapT[i + 1] as 0 | 1 | 2 | 3
    const gx = day.lapT[i + 2]
    const gz = day.lapT[i + 3]
    const y = day.lapT[i + 4]
    const flags = day.lapT[i + 5]
    const lat = (flags & LAPT_FLAG_SHIFTED) ? (1 as const) : undefined
    const placed: Placed = {
      type, r, x: gx, z: gz, y, order: 0,
      ...(lat ? { lat } : {}),
      ...((flags & LAPT_FLAG_HAS_KIND) ? { kind: 'transition-b' as const } : {}),
    }
    allLapTiles.push(placed)
    if (idx < day.tc) levelTilesOnly.push(placed)
    else {
      const ct: CityTile = { type, r, x: gx, z: gz, y, level: 0, ...(lat ? { lat } : {}) }
      cityTilesOnly.push(ct)
      const [cdx, cdz] = ROT_OFFSET[r]
      cityTileByPos.set(
        cityTilePosKey(gx * CELL + cdx + MAZE_ORIGIN + (lat ? CELL / 2 : 0), y, gz * CELL + cdz + MAZE_ORIGIN + (lat ? CELL / 2 : 0)),
        ct,
      )
    }
  }

  // Reconstruct courts
  const courts: Court[] = []
  for (let i = 0; i < day.pd.length; i += 5) {
    const reward = day.pd[i + 4] >= 0 ? (str[day.pd[i + 4]] as Court['reward']) : undefined
    courts.push({
      x: day.pd[i],
      top: day.pd[i + 1],
      z: day.pd[i + 2],
      layer: day.pd[i + 3],
      ...(reward ? { reward } : {}),
    } as Court)
  }

  // Reconstruct fixed bridge lily pads
  const fixedPads: FixedLilyPad[] = []
  for (let i = 0; i < day.lp.length; i += 5) {
    fixedPads.push({
      x: day.lp[i],
      z: day.lp[i + 1],
      diameter: day.lp[i + 2],
      yaw: day.lp[i + 3],
      yOffset: day.lp[i + 4],
    })
  }

  // Reconstruct city obstacle rects for lilypads
  const cityObsRects: Array<{ x0: number; x1: number; z0: number; z1: number }> = []
  for (let i = 0; i < day.co.length; i += 4) {
    cityObsRects.push({ x0: day.co[i], x1: day.co[i + 1], z0: day.co[i + 2], z1: day.co[i + 3] })
  }

  const beams: Array<{ x: number; z: number; deck: number; height?: number }> = []
  for (let i = 0; i < day.bm.length; i += 3) {
    beams.push({ x: day.bm[i], z: day.bm[i + 1], deck: day.bm[i + 2], height: towerHeightAt(day, table.strings, day.bm[i], day.bm[i + 1], day.bm[i + 2]) })
  }

  const orbLayout: PrototypeOrbLayout = {
    courts,
    magentaBowl: { x: day.ob.mB[0], z: day.ob.mB[1], top: day.ob.mB[2] },
    magentaOrb: { x: day.ob.mO[0], z: day.ob.mO[1], deck: day.ob.mO[2] },
    ...(day.ob.bB && day.ob.bO ? {
      blueBowl: { x: day.ob.bB[0], z: day.ob.bB[1], top: day.ob.bB[2] },
      blueOrb: { x: day.ob.bO[0], z: day.ob.bO[1], deck: day.ob.bO[2] },
    } : {}),
    greenBowl: { x: day.ob.gB[0], z: day.ob.gB[1], top: day.ob.gB[2] },
    greenOrb: { x: day.ob.gO[0], z: day.ob.gO[1], deck: day.ob.gO[2] },
    extraPairs: day.ob.ex.map(el => ({
      id: el.id,
      color: el.c,
      bowl: { x: el.b[0], z: el.b[1], top: el.b[2] },
      orb: { x: el.o[0], z: el.o[1], deck: el.o[2] },
      stageIndex: el.st,
    })),
    stageWaters: day.w,
  }

  const [fbX, fbTop, fbZ, fbLevel, fbStage] = day.fb
  const cityWallsOnly: CityWall[] = []
  const cityRoofsOnly: CityRoof[] = []
  const submergedWalls: CityWall[] = []
  const cisternLapWalls: Array<{ x: number; y: number; z: number; r: 0 | 1 | 2 | 3; src: string }> = []
  const poolSurfaces: Array<{ x: number; z: number; sx: number; sz: number; y: number }> = []

  const slot: PrebuiltSlot = {
    id: slotId,
    day,
    dayKey,
    root,
    ents: [],
    cleanups: [],
    spawnQueue: [],
    deferredItems: [],
    themedTiles: [],
    themedPiers: [],
    themedCity: [],
    themedCisternWalls: [],
    themedBowls: [],
    mossEnts: [],
    paintedTheme: getTheme(),
    revealedStage: 0,
    gameplay: {
      theme: startTheme,
      waterStage: 0,
      debugDrainActive: false,
      debugDrainRun: false,
      orbSnapshot: null,
      win: { winModalOpen: false, suppressedUntilExit: false, winDismissed: false },
    },
    spawnResult: {
      spawn: { x: day.sp[0], y: day.sp[1], z: day.sp[2] },
      tiles: levelTilesOnly,
      ramps: day.rc,
      magentaOrb: { x: day.ob.mO[0], z: day.ob.mO[1], deck: day.ob.mO[2] },
    },
    fb: [fbX, fbTop, fbZ, fbLevel, fbStage],
    beams,
    courts,
    orbLayout,
    levelTilesOnly,
    cityTilesOnly,
    cityRoofsOnly,
    poolSurfaces,
    lapBarriers: [],
    lapWalls: [],
    allLapTiles,
    lightPlan: null as unknown as VerticalPrototypePlan,
    lightCity: null as unknown as CityPlan,
    cityObsRects,
    fixedPads,
    focus: { x: fx, z: fz },
    minY0: day.w.length <= 2 ? -Infinity : day.w[1] - 15,
  }

  const nearPortal = (x: number, y: number, z: number): boolean => {
    const near = (cx: number, cy: number, cz: number) =>
      Math.abs(x - cx) <= 80 && Math.abs(z - cz) <= 80 && y >= cy - 45 && y <= cy + 45
    return peakSurface !== null &&
      (near(fbX, fbTop, fbZ) || near(peakSurface.x, peakSurface.base, peakSurface.z))
  }

  const pushItem = (item: QueueItem) => {
    // Background objects of a parked act are created with whichever act is currently active.
    // Invalidate at creation time, without waiting for the model to load (moss and piers never do).
    const spawn = item.spawn
    item.spawn = () => {
      spawn()
      if (slot.paintedTheme !== null && slot.paintedTheme !== getTheme()) slot.paintedTheme = null
    }
    if (item.portalArea) {
      item.priority = 1
      slot.spawnQueue.push(item)
    } else if (item.revealStage <= 0) {
      slot.spawnQueue.push(item)
    } else {
      slot.deferredItems.push(item)
    }
  }

  // Runtime bindings only queued for the initially active slot (Slot A); swaps call bindSlotRuntime() directly.
  if (isActive) {
    pushItem({
      revealStage: 0, distSq: 0, priority: 0,
      spawn: () => { placePrototypeWinBowl(fbX, fbZ, fbTop, fbLevel, fbStage, root) },
    })
    pushItem({
      revealStage: 0, distSq: 0, priority: 0,
      spawn: () => { setTowerUpdrafts(beams) },
    })
    pushItem({
      revealStage: 0, distSq: 0, priority: 0,
      spawn: () => {
        setOrbInfillPieces({ roofs: cityRoofsOnly, tiles: cityTilesOnly })
        placePrototypeKeyOrbs(orbLayout, levelTilesOnly)
      },
    })
  }

  // 4. Bowls + court flat tiles
  for (let i = 0; i < day.bw.length; i += 10) {
    const src = str[day.bw[i]]
    const x = day.bw[i + 1], y = day.bw[i + 2], z = day.bw[i + 3]
    const yaw = day.bw[i + 4], scale = day.bw[i + 5], flags = day.bw[i + 6]
    const tint: [number, number, number] | undefined = day.bw[i + 7] >= 0 ? [day.bw[i + 7], day.bw[i + 8], day.bw[i + 9]] : undefined
    pushItem({
      position: { x, y, z },
      revealStage: 0, distSq: distSq(x, z), priority: 1,
      spawn: () => {
        const e = engine.addEntity()
        Transform.create(e, {
          parent: root,
          position: Vector3.create(x, y, z),
          rotation: Quaternion.fromEulerDegrees(0, yaw, 0),
          scale: Vector3.create(scale, scale, scale),
        })
        GltfContainer.create(e, {
            src: groundTrimSrc(src, y),
            visibleMeshesCollisionMask: 0,
            invisibleMeshesCollisionMask: src.includes('/orb-hut-') && (flags & 1) !== 0 ? MASK : 0,
          })
        GltfNodeModifiers.create(e, { modifiers: bowlModifiers(e, tint) })
        slot.ents.push(e)
        if ((flags & BW_FLAG_INVIS_COLLIDER) !== 0) {
          if (!slot.solidGlts) slot.solidGlts = []
          slot.solidGlts.push({ e, own: true })
        }
        slot.themedBowls.push({ e, tint })
        simpleLoads.push({
          slotId,
          ent: e,
          invisMask: (flags & BW_FLAG_INVIS_COLLIDER) ? MASK : 0,
          seals: 0,
          repaint: () => { if (GltfContainer.getOrNull(e)) GltfNodeModifiers.createOrReplace(e, { modifiers: bowlModifiers(e, tint) }) },
        })
        ensureColliderPump()
      },
    })
  }

  // 5. Court pedestals removed: only the d20 portals keep stepped pedestals (court flat floor tiles remain in day.bw).

  // 6. Level tiles
  let maxTileY = -Infinity
  for (let i = 0; i < day.lt.length; i += 10) {
    if (day.lt[i + 8] === 0 && day.lt[i + 2] > maxTileY) maxTileY = day.lt[i + 2]
  }
  const topBandY = maxTileY - 21.534 * 1.2
  for (let i = 0; i < day.lt.length; i += 10) {
    const src = str[day.lt[i]]
    const x = day.lt[i + 1], y = day.lt[i + 2], z = day.lt[i + 3]
    const yaw = day.lt[i + 4], scale = day.lt[i + 5], tier = day.lt[i + 6]
    const flags = day.lt[i + 7], rs = day.lt[i + 8], bsIdx = day.lt[i + 9]
    const ownCollider = (flags & LT_FLAG_OWN_COLLIDER) !== 0
    pushItem({
      position: { x, y, z },
      portalArea: nearPortal(x, y, z),
      revealStage: rs,
      distSq: distSq(x, z),
      priority: y >= topBandY ? 2 : 3,
      spawn: () => {
        const e = engine.addEntity()
        Transform.create(e, {
          parent: root,
          position: Vector3.create(x, y, z),
          rotation: Quaternion.fromEulerDegrees(0, yaw, 0),
          scale: Vector3.create(scale, scale, scale),
        })
        GltfContainer.create(e, {
            src: groundTrimSrc(src, y),
            visibleMeshesCollisionMask: 0,
            invisibleMeshesCollisionMask: src.includes('/orb-hut-') && (flags & 1) !== 0 ? MASK : 0,
          })
        paintLevelTile(e, tier, src)
        slot.ents.push(e)
        if (!slot.solidGlts) slot.solidGlts = []
        slot.solidGlts.push({ e, own: ownCollider })
        slot.themedTiles.push({ e, tier, src })
        if (bsIdx >= 0) spawnUnderBoxes(slot, e, boxSets[bsIdx])
        tileLoads.push({ slotId, ent: e, src, tier, ownCollider, wait: 0, tries: 0, wrote: false, seals: 0, age: 0 })
        ensureColliderPump()
      },
    })
  }

  // 7. Pier extension boxes
  for (let i = 0; i < day.pr.length; i += 9) {
    const x = day.pr[i], y = day.pr[i + 1], z = day.pr[i + 2]
    const sx = day.pr[i + 3], sy = day.pr[i + 4], sz = day.pr[i + 5]
    const tier = day.pr[i + 6], src = str[day.pr[i + 7]], rs = day.pr[i + 8]
    pushItem({
      portalArea: nearPortal(x, y, z),
      revealStage: rs,
      distSq: distSq(x, z),
      priority: 4,
      spawn: () => {
        const e = engine.addEntity()
        Transform.create(e, { parent: root, position: Vector3.create(x, y, z), scale: Vector3.create(sx, sy, sz) })
        MeshRenderer.setBox(e)
        paintPierBox(e, tier, src, y)
        slot.ents.push(e)
        slot.themedPiers.push({ e, tier, src, y })
      },
    })
  }

  // 8. City buildings
  for (let i = 0; i < day.cb.length; i += 10) {
    const kindNum = day.cb[i]
    const src = str[day.cb[i + 1]]
    const x = day.cb[i + 2], y = day.cb[i + 3], z = day.cb[i + 4]
    const yaw = day.cb[i + 5], scale = day.cb[i + 6], flags = day.cb[i + 7]
    const rs = day.cb[i + 8], aux = day.cb[i + 9]
    const kind: 'wall' | 'roof' | 'tile' | 'ruin' =
      kindNum === CB_KIND_WALL ? 'wall'
      : kindNum === CB_KIND_ROOF ? 'roof'
      : kindNum === CB_KIND_TILE ? 'tile'
      : 'ruin'
    if (kind === 'wall') {
      const cwObj: CityWall = { x, y, z, r: (Math.round(yaw / 90) & 3) as 0 | 1 | 2 | 3, src, bottomY: aux, shortened: false, owner: 'building' }
      cityWallsOnly.push(cwObj)
      if (flags & CB_FLAG_SUBMERGED_WALL) submergedWalls.push(cwObj)
    } else if (kind === 'roof') {
      cityRoofsOnly.push({ x, z, top: y + 0.25 * TILE_SCALE, bottomY: aux, src } as CityRoof)
    }
    if (kind === 'tile') {
      const ct = cityTileByPos.get(cityTilePosKey(x, y, z))
      if (ct) ct.model = src
    }
    const bsIdx = kind === 'tile' ? aux : -1
    pushItem({
      position: { x, y, z },
      portalArea: nearPortal(x, y, z),
      revealStage: rs,
      distSq: distSq(x, z),
      priority: 5,
      spawn: () => {
        const e = engine.addEntity()
        Transform.create(e, {
          parent: root,
          position: Vector3.create(x, y, z),
          rotation: Quaternion.fromEulerDegrees(0, yaw, 0),
          scale: Vector3.create(scale, scale, scale),
        })
        GltfContainer.create(e, {
            src: groundTrimSrc(src, y),
            visibleMeshesCollisionMask: 0,
            invisibleMeshesCollisionMask: src.includes('/orb-hut-') && (flags & 1) !== 0 ? MASK : 0,
          })
        paintCityPiece(e, kind, src)
        slot.ents.push(e)
        if ((flags & CB_FLAG_INVIS_COLLIDER) !== 0) {
          if (!slot.solidGlts) slot.solidGlts = []
          slot.solidGlts.push({ e, own: true })
        }
        slot.themedCity.push({ e, kind, src })
        if (bsIdx >= 0) spawnUnderBoxes(slot, e, boxSets[bsIdx])
        simpleLoads.push({
          slotId,
          ent: e,
          invisMask: (flags & CB_FLAG_INVIS_COLLIDER) ? MASK : 0,
          seals: 1,
          repaint: () => paintCityPiece(e, kind, src),
        })
        ensureColliderPump()
      },
    })
  }

  // 9. Cistern walls
  for (let i = 0; i < day.cw.length; i += 7) {
    const src = str[day.cw[i]]
    const x = day.cw[i + 1], y = day.cw[i + 2], z = day.cw[i + 3]
    const yaw = day.cw[i + 4], scale = day.cw[i + 5], rs = day.cw[i + 6]
    const r = (Math.round(yaw / 90) & 3) as 0 | 1 | 2 | 3
    cisternLapWalls.push({ x, y, z, r, src })
    pushItem({
      position: { x, y, z },
      revealStage: rs,
      distSq: distSq(x, z),
      priority: 5,
      spawn: () => {
        const e = engine.addEntity()
        Transform.create(e, {
          parent: root,
          position: Vector3.create(x, y, z),
          rotation: Quaternion.fromEulerDegrees(0, yaw, 0),
          scale: Vector3.create(scale, scale, scale),
        })
        GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
        paintCisternWall(e)
        slot.ents.push(e)
        if (!slot.solidGlts) slot.solidGlts = []
        slot.solidGlts.push({ e, own: true })
        slot.themedCisternWalls.push(e)
        simpleLoads.push({
          slotId,
          ent: e,
          invisMask: MASK,
          seals: 0,
          repaint: () => paintCisternWall(e),
        })
        ensureColliderPump()
      },
    })
  }

  // 10. Cistern pools
  for (let i = 0; i < day.cp.length; i += 6) {
    const x = day.cp[i], z = day.cp[i + 1], sx = day.cp[i + 2], sz = day.cp[i + 3]
    const wy = day.cp[i + 4], rs = day.cp[i + 5]
    poolSurfaces.push({ x, z, sx, sz, y: wy })
    pushItem({
      revealStage: rs,
      distSq: distSq(x, z),
      priority: 5,
      spawn: () => {
        const top = spawnStillWater(x, wy, z, sx, sz)
        Transform.getMutable(top).parent = root
        slot.ents.push(top)
        const layers = spawnPoolLayers(x, wy, z, sx, sz)
        for (const le of layers) {
          Transform.getMutable(le).parent = root
          slot.ents.push(le)
        }
        const floor = engine.addEntity()
        const floorH = 0.4
        Transform.create(floor, {
          parent: root,
          position: Vector3.create(x, wy - SWIM_DEPTH - floorH / 2, z),
          scale: Vector3.create(sx, floorH, sz),
        })
        MeshCollider.setBox(floor, ColliderLayer.CL_PHYSICS)
        slot.ents.push(floor)
      },
    })
  }

  // 11. Moss drapes
  for (let i = 0; i < day.ms.length; i += 9) {
    const model = str[day.ms[i]]
    const x = day.ms[i + 1], y = day.ms[i + 2], z = day.ms[i + 3]
    const yaw = day.ms[i + 4], sx = day.ms[i + 5], sy = day.ms[i + 6], sz = day.ms[i + 7]
    const rs = day.ms[i + 8]
    pushItem({
      revealStage: rs,
      distSq: distSq(x, z),
      priority: 6,
      spawn: () => {
        const theme = getTheme()
        const src = MOSS_SRC[theme][model] ?? MOSS_SRC.default[model]
        const e = engine.addEntity()
        Transform.create(e, {
          parent: root,
          position: Vector3.create(x, y, z),
          rotation: Quaternion.fromEulerDegrees(0, yaw, 0),
          scale: Vector3.create(sx, groundTrimMossScaleY(model, y, sy), sz),
        })
        GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
        slot.ents.push(e)
        slot.mossEnts.push({ e, model })
        if (isActive) registerWindMossEntity(e, model)
      },
    })
  }

  // 12. Precompute shoreline foam, ambient life, and lilypad descriptors
  const cisPicks: CisternPick[] = poolSurfaces.map((p, idx) => ({
    center: { x: p.x, z: p.z },
    walkTopY: p.y + (MIN_Y + 0.25 * TILE_SCALE - CONFIG.water.y),
    deckLevel: 0,
    holes: [],
    walls: idx === 0 ? cisternLapWalls : [],
    pools: [{ x: p.x, z: p.z, sx: p.sx, sz: p.sz }],
  }))
  slot.lapBarriers = [
    ...cisternLapWalls.map(w => cisternWallBox(w, TILE_SCALE)),
    ...submergedWalls.map(w => cityWallBox(w)),
  ]
  slot.lapWalls = [...cityWallsOnly, ...cisternLapWalls]
  slot.lightPlan = {
    tiles: levelTilesOnly,
    stageWaters: day.w,
    bowls: {
      magenta: { x: day.ob.mB[0], z: day.ob.mB[1], top: day.ob.mB[2], deckLevel: 0 },
      ...(day.ob.bB ? { blue: { x: day.ob.bB[0], z: day.ob.bB[1], top: day.ob.bB[2], deckLevel: 0 } } : {}),
      green: { x: day.ob.gB[0], z: day.ob.gB[1], top: day.ob.gB[2], deckLevel: 0 },
      white: { x: fbX, z: fbZ, top: fbTop, deckLevel: fbLevel },
    },
    courts,
    pools: cisPicks,
    lilypads: fixedPads,
  } as unknown as VerticalPrototypePlan
  slot.lightCity = {
    tiles: cityTilesOnly,
    walls: cityWallsOnly,
    pools: cisPicks,
    roofs: cityRoofsOnly,
    ruins: [],
    upgrades: [],
  } as unknown as CityPlan

  if (isActive) {
    pushItem({
      revealStage: 0, distSq: 0, priority: 7,
      spawn: () => {
        setPoolSurfaces(slot.poolSurfaces)
        setLapPools(slot.poolSurfaces)
        setLapBarriers(slot.lapBarriers)
        setLapWalls(slot.lapWalls)
        setLapLevel(slot.allLapTiles)
      },
    })
    pushItem({
      revealStage: 0, distSq: 0, priority: 8,
      spawn: () => {
        try {
          setPrebuiltFlyPoints(day.fp)
          buildAmbientLife(slot.lightPlan, slot.lightCity, day.s, slot.minY0)
        } catch (e) {
          console.error('[Boot] prebuilt ambient life failed, continuing:', e)
        }
        try {
          buildSeagulls(slot.lightPlan, slot.lightCity, day.s, day.w[0] ?? CONFIG.water.y, slot.minY0, slot.mossEnts, slot)
        } catch (e) {
          console.error('[Boot] prebuilt seagulls failed, continuing:', e)
        }
      },
    })
    pushItem({
      revealStage: 0, distSq: 0, priority: 9,
      spawn: () => {
        try {
          setCityObstacles(slot.cityObsRects)
          setLilypadStreamContext(slot.minY0, slot.focus)
          setLilypadLevel(slot.levelTilesOnly, day.s, slot.lightPlan, slot.lightCity)
          setPrototypeLilypads(slot.fixedPads, true)
        } catch (e) {
          console.error('[Boot] prebuilt lilypads failed, continuing:', e)
        }
      },
    })
  }

  slot.spawnQueue.sort((a, b) => a.priority - b.priority || a.distSq - b.distSq)
  return slot
}

/**
 * Starts spawning State A (today's prebuilt day) within <= 4 ms or <= 12 items/frame,
 * and if State B is provided, preloads State B incrementally in the background under a
 * hidden root entity (y = -5000) so white-bowl portals toggle A <-> B in one frame.
 */
export function startPrebuiltLevel(
  day: PrebuiltDay,
  table: PrebuiltTable,
  onDone: (res: PrebuiltSpawnResult) => void,
  dayB?: PrebuiltDay,
  dayBKey?: string,
  onSwap?: (res: PrebuiltSpawnResult) => void,
  dayC?: PrebuiltDay,
  dayCKey?: string,
): void {
  clearPrebuiltLevel()
  onInitialDone = onDone
  onSwapCallback = onSwap ?? null
  initialDoneFired = false
  setExternalSpawnFloorReady(isPrebuiltSpawnFloorReady)

  resetEquipment(chestsEnabled && !!day.rec)
  setTheme(STATE_A_THEME, true)
  setWaterLevel(day.w[0])
  setWaterStageTargets(day.w)

  const matched = matchSessionHuts(
    [day, dayB && dayBKey ? dayB : undefined, dayC && dayCKey ? dayC : undefined],
    table,
  )
  day = matched[0]!
  if (matched[1]) dayB = matched[1]
  if (matched[2]) dayC = matched[2]

  const slotA = buildSlot('A', day, 'A', table, STATE_A_THEME, true)
  slots.A = slotA
  activeSlot = slotA
  setActivePortalSlot('A')

  if (dayB && dayBKey) {
    const slotB = buildSlot('B', dayB, dayBKey, table, STATE_B_THEME, false)
    slots.B = slotB
  }
  if (dayC && dayCKey) {
    const slotC = buildSlot('C', dayC, dayCKey, table, STATE_C_THEME, false)
    slots.C = slotC
  }
  if (slots.B && slots.C) {
    beginWinSession('A')
    registerPortalToggle(swapActiveSlot)
  }

  ensureSpawnPump()

  // Stream deeper layers on water drain for whichever slot is currently active
  cleanups.push(onWaterDrainStage((stage) => {
    if (!activeSlot || inSwap) return
    revealDeferredForSlot(activeSlot, stage, false)
  }))
}
