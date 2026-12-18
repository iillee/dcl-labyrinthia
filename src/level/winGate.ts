/**
 * winGate.ts — bottom-level white-bowl pink-zone finish tile, white vertical beacon, & "You Win!" trigger.
 *
 * Places a pink-zone tile with a slightly emissive white bowl (assets/models/pinkzone/pinkzone-tile-white.glb)
 * in a bottom-layer void (below Stage 2 water, revealed on Stage 3 drain), flush with the surrounding walkways.
 * Once drained, a pulsing white Y-billboard beacon rises from the bowl (matching keyOrb.ts), and walking into
 * the white bowl opens the "You Win!" modal.
 */
import {
  engine, Entity, Transform, MeshRenderer, Material, MaterialTransparencyMode,
  Billboard, BillboardMode, GltfContainer, GltfContainerLoadingState, GltfNodeModifiers,
  LoadingState, ColliderLayer,
} from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color3, Color4 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { Placed, STEP, TILE_SCALE } from './generator'
import { tileMaterial } from './render'
import { layerWaterLevel } from './waterLevel'
import { findVoidCandidates, Void } from './voids'
import { getWaterY } from '../client/water'
import { randomSeed } from './state'
import { onWinGateEntered } from './daily'

export const WIN_BOWL_MODEL = 'assets/models/pinkzone/pinkzone-tile-white.glb'
export const WIN_GATE_MODEL = WIN_BOWL_MODEL

const TILE_MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER
const GRADIENT_TEX = 'assets/images/key-beacon-gradient.png'
const ALPHA_TEX = 'assets/images/key-beacon-alpha.png'

export interface ActiveWinBowl {
  cx: number
  cz: number
  deckTopY: number
  deckLevel: number
}
export type ActiveWinGate = ActiveWinBowl

let tileEntity: Entity | null = null
let tileColliderDone = false
let tileSeals = 0
let beaconRoot: Entity | null = null
let beaconInner: Entity | null = null
let beaconOuter: Entity | null = null
let beaconH = 120
let beaconShown = false
let beaconClock = 0

let activeGate: ActiveWinBowl | null = null
let winModalOpen = false
let suppressedUntilExit = false
let systemAdded = false

/** Deterministic hash in [0, n) for a seed. */
function seededIndex(seed: number, n: number): number {
  let h = (seed ^ 0x9e3779b9) | 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  h = (h ^ (h >>> 16)) >>> 0
  return h % n
}

/**
 * Pure & deterministic: picks one bottom-layer void (below Stage 2 water, revealed when Stage 3 drains)
 * that does not overlap any of the Layer 1–3 pink-zone voids. Relaxes minSides 3 → 2.5 → 2 if needed,
 * and falls back to the lowest unused void if a seed has none below Stage 2 water.
 */
export function pickWinBowlVoid(
  tiles: Placed[],
  seed: number,
  existingVoids: Array<{ center: { x: number; z: number } }> = [],
): { voidPick: Void | null; bottomCount: number; stage2WaterY: number; usedFallback: boolean; sidesUsed: number } {
  const baseWaterY = layerWaterLevel(tiles).y
  const drainStep = Math.max(0, CONFIG.water.drainLevels) * STEP
  const stage2WaterY = Math.max(0, baseWaterY - Math.min(2 * drainStep, Math.max(0, baseWaterY)))

  const isFree = (v: Void) => existingVoids.every(o => Math.hypot(v.center.x - o.center.x, v.center.z - o.center.z) > 10)
  const sideSteps = [CONFIG.voids.minSides, ...CONFIG.voids.relaxSides.filter(s => s < CONFIG.voids.minSides)]

  let allUnused: Array<{ v: Void; sides: number }> = []
  for (const sides of sideSteps) {
    const cands = findVoidCandidates(tiles, seed, {
      ...CONFIG.voids,
      minSides: sides,
      minQuality: -1,
      bonusQuality: -1,
      targetCount: 999,
      maxCount: 999,
      minSpacing: 0,
      waterClear: -10, // bottom-layer voids sit close to y = 0 once Stage 3 drains
    }).filter(isFree)

    const bottom = cands.filter(v => v.walkTopY < stage2WaterY)
    if (bottom.length > 0) {
      bottom.sort((a, b) => (a.walkTopY - b.walkTopY) || (a.center.x - b.center.x) || (a.center.z - b.center.z))
      const pick = bottom[seededIndex(seed, bottom.length)]
      return { voidPick: pick, bottomCount: bottom.length, stage2WaterY, usedFallback: false, sidesUsed: sides }
    }
    if (!allUnused.length && cands.length) {
      allUnused = cands.map(v => ({ v, sides }))
    }
  }

  if (allUnused.length > 0) {
    const minY = Math.min(...allUnused.map(x => x.v.walkTopY))
    const lowest = allUnused.filter(x => Math.abs(x.v.walkTopY - minY) < 1.0)
    lowest.sort((a, b) => (a.v.walkTopY - b.v.walkTopY) || (a.v.center.x - b.v.center.x) || (a.v.center.z - b.v.center.z))
    const chosen = lowest[seededIndex(seed, lowest.length)]
    return { voidPick: chosen.v, bottomCount: 0, stage2WaterY, usedFallback: true, sidesUsed: chosen.sides }
  }

  return { voidPick: null, bottomCount: 0, stage2WaterY, usedFallback: false, sidesUsed: CONFIG.voids.minSides }
}

export function isWinModalOpen(): boolean {
  return winModalOpen
}

export function dismissWinModal(): void {
  winModalOpen = false
  suppressedUntilExit = true
}

export function confirmWinReset(): void {
  winModalOpen = false
  suppressedUntilExit = false
  randomSeed()
}

export function clearWinGate(): void {
  if (tileEntity !== null) { engine.removeEntity(tileEntity); tileEntity = null }
  if (beaconInner !== null) { engine.removeEntity(beaconInner); beaconInner = null }
  if (beaconOuter !== null) { engine.removeEntity(beaconOuter); beaconOuter = null }
  if (beaconRoot !== null) { engine.removeEntity(beaconRoot); beaconRoot = null }
  tileColliderDone = false
  tileSeals = 0
  beaconShown = false
  beaconClock = 0
  activeGate = null
  winModalOpen = false
  suppressedUntilExit = false
}

function whiteBeaconMat(inner: boolean, fade: number, pulse = 1) {
  const b = CONFIG.key.beacon
  const a = (inner ? b.innerAlpha : b.outerAlpha) * fade
  return {
    texture: Material.Texture.Common({ src: GRADIENT_TEX }),
    alphaTexture: Material.Texture.Common({ src: ALPHA_TEX }),
    albedoColor: Color4.create(1, 1, 1, a),
    emissiveColor: Color3.create(0.96, 0.97, 1.0),
    emissiveIntensity: (inner ? b.innerEmissive : b.outerEmissive) * fade * pulse,
    roughness: 1,
    metallic: 0,
    specularIntensity: 0,
    transparencyMode: MaterialTransparencyMode.MTM_AUTO,
    castShadows: false,
  }
}

function makeWhiteBeaconPlane(inner: boolean, parent: Entity): Entity {
  const b = CONFIG.key.beacon
  const ent = engine.addEntity()
  Transform.create(ent, {
    parent,
    position: { x: 0, y: b.baseY + beaconH / 2, z: 0 },
    scale: Vector3.Zero(),
  })
  MeshRenderer.setPlane(ent)
  Billboard.create(ent, { billboardMode: BillboardMode.BM_Y })
  Material.setPbrMaterial(ent, whiteBeaconMat(inner, 0, 1))
  return ent
}

function beaconFade(t: number): number {
  const d = CONFIG.key.beacon.fadeIn
  if (t >= d) return 1
  if (t <= 0 || d <= 0) return d <= 0 ? 1 : 0
  const u = 1 - t / d
  return 1 - u * u * u
}

function insideBowlVolume(px: number, py: number, pz: number, g: ActiveWinBowl, padM: number): boolean {
  // White bowl interior in pinkzone-tile-white.glb has radius 6.0 native (12 m at TILE_SCALE=2), dipping 1.5 m below deckTopY.
  const radius = 5.5 * TILE_SCALE + padM
  const dx = px - g.cx
  const dz = pz - g.cz
  const minY = g.deckTopY - 3.0 - padM
  const maxY = g.deckTopY + 4.0 + padM
  return (dx * dx + dz * dz) <= radius * radius && py >= minY && py <= maxY
}

function pumpWinTileCollider(): void {
  if (tileEntity === null || tileColliderDone) return
  const g = GltfContainer.getOrNull(tileEntity)
  if (!g) return
  const st = GltfContainerLoadingState.getOrNull(tileEntity)?.currentState
  if (st !== LoadingState.FINISHED) return

  const m = GltfContainer.getMutable(tileEntity)
  m.visibleMeshesCollisionMask = 0
  m.invisibleMeshesCollisionMask = CONFIG.voids.pinkTileCollider ? TILE_MASK : 0
  // Re-apply terracotta masonry override on 'body' once loaded so it never renders raw grey; 'bowl' keeps baked Bowl_white.
  GltfNodeModifiers.createOrReplace(tileEntity, {
    modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.pinkzone.magentaTileSrc) }],
  })
  if (tileSeals > 0) {
    tileSeals--
  } else {
    tileColliderDone = true
  }
}

function winGateTriggerSystem(dt: number): void {
  pumpWinTileCollider()
  if (!activeGate) return

  const drained = getWaterY() <= activeGate.deckTopY + 1.5

  // White vertical beacon: hidden while underwater, fades in and pulses gently once Stage 3 drains.
  if (CONFIG.key.beacon.enabled && beaconInner !== null && beaconOuter !== null) {
    const b = CONFIG.key.beacon
    if (drained) {
      if (!beaconShown) {
        beaconShown = true
        beaconClock = 0
      } else {
        beaconClock += dt
      }
      const fade = beaconFade(beaconClock)
      const pulse = 1 + Math.sin(beaconClock * b.pulseSpeed) * b.pulseRange
      Transform.getMutable(beaconInner).scale = Vector3.create(b.innerWidth, beaconH, 1)
      Transform.getMutable(beaconOuter).scale = Vector3.create(b.outerWidth, beaconH, 1)
      Material.setPbrMaterial(beaconInner, whiteBeaconMat(true, fade, pulse))
      Material.setPbrMaterial(beaconOuter, whiteBeaconMat(false, fade, pulse))
    } else if (beaconShown) {
      beaconShown = false
      beaconClock = 0
      Transform.getMutable(beaconInner).scale = Vector3.Zero()
      Transform.getMutable(beaconOuter).scale = Vector3.Zero()
    }
  }

  const t = Transform.getOrNull(engine.PlayerEntity)
  if (!t) return
  const { x, y, z } = t.position

  if (suppressedUntilExit) {
    if (!insideBowlVolume(x, y, z, activeGate, 2.0)) {
      suppressedUntilExit = false
    }
    return
  }

  if (winModalOpen || !drained) return

  if (insideBowlVolume(x, y, z, activeGate, 0)) {
    winModalOpen = true
    onWinGateEntered()
    console.log(`[WinBowl] player entered white finish bowl at (${x.toFixed(1)}, ${y.toFixed(2)}, ${z.toFixed(1)})`)
  }
}

/** Spawns the white-bowl pink-zone tile flush in a bottom-layer void, plus its pulsing white vertical beacon. */
export function placeWinBowl(
  tiles: Placed[],
  seed: number,
  existingVoids: Array<{ center: { x: number; z: number } }> = [],
): ActiveWinBowl | null {
  clearWinGate()
  const pick = pickWinBowlVoid(tiles, seed, existingVoids)
  if (!pick.voidPick) {
    console.log(`[WinBowl] seed ${seed}: no bottom-layer void candidate found`)
    return null
  }

  const v = pick.voidPick
  const topY = v.walkTopY
  const s = TILE_SCALE * CONFIG.voids.pinkTileScale
  activeGate = { cx: v.center.x, cz: v.center.z, deckTopY: topY, deckLevel: v.deckLevel }

  // Spawn white-bowl pink-zone tile flush with surrounding walkways (exact same convention as voidMarkers.ts).
  const te = engine.addEntity()
  Transform.create(te, {
    position: Vector3.create(v.center.x, topY - 0.25 * TILE_SCALE, v.center.z),
    rotation: Quaternion.fromEulerDegrees(0, CONFIG.voids.pinkTileRotation * 90, 0),
    scale: Vector3.create(s, s, s),
  })
  GltfContainer.create(te, { src: WIN_BOWL_MODEL, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  GltfNodeModifiers.create(te, {
    modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.pinkzone.magentaTileSrc) }],
  })
  tileEntity = te
  tileColliderDone = false
  tileSeals = 1

  // Spawn white vertical beacon rising from the white bowl.
  beaconH = Math.max(10, CONFIG.key.beacon.topY - topY)
  const root = engine.addEntity()
  Transform.create(root, { position: Vector3.create(v.center.x, topY, v.center.z) })
  beaconRoot = root
  beaconInner = makeWhiteBeaconPlane(true, root)
  beaconOuter = makeWhiteBeaconPlane(false, root)

  console.log(`[WinBowl] seed ${seed}: placed white bowl at (${v.center.x.toFixed(1)}, ${topY.toFixed(2)}, ${v.center.z.toFixed(1)}) L${v.deckLevel} (bottom candidates=${pick.bottomCount}, sides=${pick.sidesUsed}, stage2Water=${pick.stage2WaterY.toFixed(2)}m${pick.usedFallback ? ', fallback' : ''})`)

  if (!systemAdded) {
    systemAdded = true
    engine.addSystem(winGateTriggerSystem, 0, 'win-gate-trigger')
  }
  return activeGate
}
