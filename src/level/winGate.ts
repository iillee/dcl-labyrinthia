/**
 * winGate.ts — bottom-level white-bowl pink-zone finish tile, white vertical beacon, & "You Win!" trigger.
 *
 * Places a flat pink-zone floor tile (pinkzone-tile-flat.glb) where the white finish bowl used to be;
 * in a bottom-layer void (below Stage 2 water, revealed on Stage 3 drain), flush with the surrounding walkways.
 * Once drained, a pulsing white Y-billboard beacon rises from the bowl (matching keyOrb.ts), and jumping into
 * the bottom d20 opens the "You Win!" modal.
 */
import {
  engine, Entity, Transform, MeshRenderer, Material, MaterialTransparencyMode,
  Billboard, BillboardMode, GltfContainer, GltfContainerLoadingState, GltfNodeModifiers,
  LoadingState, ColliderLayer, MeshCollider,
} from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color3, Color4 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { Placed, STEP, TILE_SCALE } from './generator'
import { groundTrimSrc } from './groundTrim'
import { tileMaterial } from './render'
import { onThemeChange } from '../client/themeState'
import { deferThemePaint } from '../client/themeRipple'
import { drainStageWaters } from './waterLevel'
import { isJumpingIntoD20, remainsInD20Jump, PORTAL_PEDESTAL_TOP } from './bowlPortalState'
import { findVoidCandidates, Void } from './voids'
import { getWaterY, getWaterDrainStage } from '../client/water'
import { isDebugDrainRun, isDebugDrainActive } from '../shared/debugDrain' // TEMP debug drain
import { restartCurrentSeed, onWinGateEntered, startRunTimerForAct } from './daily'

/** Flat floor tile that replaces the former white finish bowl tile (solid shaft floor under the bottom d20). */
export const WIN_BOWL_MODEL = 'assets/models/pinkzone/pinkzone-tile-flat.glb'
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
let tileBackup: Entity | null = null
let tileColliderDone = false
let tileSeals = 0
let beaconRoot: Entity | null = null
let beaconInner: Entity | null = null
let beaconOuter: Entity | null = null
let beaconH = 120
let beaconShown = false
let beaconClock = 0

let activeGate: ActiveWinBowl | null = null
let requiredDrainStage = 3
let winModalOpen = false
let suppressedUntilExit = false
let winDismissed = false
let systemAdded = false

// Session-wide progress. Switching acts clears only the per-act gate above, never this set.
export type WinAct = 'A' | 'B' | 'C'
let winSession: { active: WinAct; completed: Record<WinAct, boolean>; finalWin: boolean } | null = null

export function resetWinSession(): void {
  winSession = null
}

/** A new three-act session, reset or rejoin starts with no completed acts. */
export function beginWinSession(active: WinAct = 'A'): void {
  winSession = { active, completed: { A: false, B: false, C: false }, finalWin: false }
}

export function setWinSessionAct(active: WinAct): void {
  if (winSession) winSession.active = active
}

export function getWinSessionProgress(): { active: WinAct; completed: WinAct[]; finalWin: boolean } | null {
  if (!winSession) return null
  return {
    active: winSession.active,
    completed: (['A', 'B', 'C'] as WinAct[]).filter(a => winSession!.completed[a]),
    finalWin: winSession.finalWin,
  }
}

function canShowFinalWin(): boolean {
  // Standalone live fallback has no three-act portals and keeps its single-level finish.
  if (!winSession) return true
  return winSession.active === 'C' && winSession.finalWin &&
    winSession.completed.A && winSession.completed.B && winSession.completed.C
}

/** Forward travel through an unlocked finish also records the outgoing act. Debug runs never count. */
export function recordWinActForForwardTravel(): void {
  if (!winSession || !isWinBowlActive() || isDebugDrainRun()) return
  const s = winSession
  if (s.completed[s.active]) return
  s.completed[s.active] = true
  startRunTimerForAct()
}

/**
 * Handle a jump into an unlocked finish. Returning true means an intermediate finish was recorded
 * silently and its portal can carry the player onward in the same frame.
 */
function enterActFinish(): boolean {
  if (!winSession) return false
  const s = winSession
  s.completed[s.active] = true
  if (s.active === 'C' && s.completed.A && s.completed.B && s.completed.C) {
    s.finalWin = true
    return false
  }
  winModalOpen = false
  // Use the same unblocked portal state as a dismissed finish, without opening or recording a win.
  winDismissed = true
  startRunTimerForAct()
  console.log('[WinBowl] act ' + s.active + ' completed; session progress ' +
    (['A', 'B', 'C'] as WinAct[]).filter(a => s.completed[a]).join(','))
  return true
}

/** Deterministic hash in [0, n) for a seed. */
function seededIndex(seed: number, n: number): number {
  let h = (seed ^ 0x9e3779b9) | 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  h = (h ^ (h >>> 16)) >>> 0
  return h % n
}

/**
 * Pure & deterministic: picks one bottom-layer spot (below Stage 2 water, revealed when Stage 3 drains)
 * that does not overlap any of the Layer 1–3 pink-zone voids. Every tier strictly requires walkTopY < stage2WaterY,
 * so the white bowl is never placed at or above Stage 2 water (never on the green / Layer 3 deck or higher).
 *  Tier 1: enclosed low holes, relaxing minSides 3 → 2.5 → 2 (current ideal behavior).
 *  Tier 2: relaxed low holes — any unused hole with fewer framing sides and/or fewer same-level neighbours.
 *  No walkway-tile fallback: if neither tier finds a real empty low hole, no bowl is picked and the seed is skipped
 *  (session.ts rerolls to the next seed).
 */
export type WinBowlTier = 1 | 2 | 0
export function pickWinBowlVoid(
  tiles: Placed[],
  seed: number,
  existingVoids: Array<{ center: { x: number; z: number } }> = [],
): { voidPick: Void | null; bottomCount: number; stage2WaterY: number; usedFallback: boolean; sidesUsed: number; tier: WinBowlTier } {
  // Stage 2 water = base − 2 drain steps, never below the lowest water floor CONFIG.water.y (1.58 m, see client/water.ts).
  const stage2WaterY = drainStageWaters(tiles)[2]

  const isFree = (v: { center: { x: number; z: number } }) => existingVoids.every(o => Math.hypot(v.center.x - o.center.x, v.center.z - o.center.z) > 10)
  const isLow = (v: Void) => v.walkTopY < stage2WaterY
  const sideSteps = [CONFIG.voids.minSides, ...CONFIG.voids.relaxSides.filter(s => s < CONFIG.voids.minSides)]
  const search = (sides: number) => findVoidCandidates(tiles, seed, {
    ...CONFIG.voids,
    minSides: sides,
    minQuality: -1,
    bonusQuality: -1,
    targetCount: 999,
    maxCount: 999,
    minSpacing: 0,
    waterClear: -10, // bottom-layer voids sit close to y = 0 once Stage 3 drains
  }).filter(isFree).filter(isLow)
  const order = (a: Void, b: Void) => (a.walkTopY - b.walkTopY) || (a.center.x - b.center.x) || (a.center.z - b.center.z)

  // Tier 1: preferred enclosed low holes.
  for (const sides of sideSteps) {
    const bottom = search(sides)
    if (bottom.length > 0) {
      bottom.sort(order)
      const pick = bottom[seededIndex(seed, bottom.length)]
      return { voidPick: pick, bottomCount: bottom.length, stage2WaterY, usedFallback: false, sidesUsed: sides, tier: 1 }
    }
  }

  // Tier 2: relaxed low holes (still strictly below Stage 2 water). Temporarily relax the pink-zone same-level rule.
  const savedSame = CONFIG.pinkzone.minSameLevelNeighbors
  try {
    const sameSteps = [savedSame, 2, 1, 0].filter((s, i, arr) => s <= savedSame && arr.indexOf(s) === i)
    const minSide = Math.min(...sideSteps)
    const looseSides = [minSide, 1.5, 1, 0.5, 0].filter((s, i, arr) => s <= minSide && arr.indexOf(s) === i)
    for (const same of sameSteps) {
      ;(CONFIG.pinkzone as { minSameLevelNeighbors: number }).minSameLevelNeighbors = same
      for (const sides of looseSides) {
        if (same === savedSame && sideSteps.includes(sides)) continue // already tried in Tier 1
        const bottom = search(sides)
        if (bottom.length > 0) {
          bottom.sort(order)
          const pick = bottom[seededIndex(seed, bottom.length)]
          return { voidPick: pick, bottomCount: bottom.length, stage2WaterY, usedFallback: true, sidesUsed: sides, tier: 2 }
        }
      }
    }
  } finally {
    ;(CONFIG.pinkzone as { minSameLevelNeighbors: number }).minSameLevelNeighbors = savedSame
  }

  // No Tier 3: never place the white bowl on top of an existing walkway tile (its deck would slice the bowl).
  return { voidPick: null, bottomCount: 0, stage2WaterY, usedFallback: false, sidesUsed: CONFIG.voids.minSides, tier: 0 }
}

/** Same condition that activates the white finish bowl and its win trigger. */
export function isWinBowlActive(): boolean {
  return activeGate !== null && !isDebugDrainRun() && getWaterDrainStage() >= requiredDrainStage && getWaterY() <= activeGate.deckTopY + 1.5
}

/**
 * Bottom d20 portal unlock: the finish is fully drained (same water condition as the win beacon), or the
 * TEMP debug drain is holding the level drained.
 */
export function isBottomFinishUnlocked(): boolean {
  if (activeGate === null) return false
  if (isDebugDrainActive() && getWaterDrainStage() >= requiredDrainStage) return true
  return getWaterDrainStage() >= requiredDrainStage && getWaterY() <= activeGate.deckTopY + 1.5
}

export function getWinGateRequiredStage(): number {
  return requiredDrainStage
}

export interface WinGateSnapshot {
  winModalOpen: boolean
  suppressedUntilExit: boolean
  winDismissed: boolean
}

export function getWinGateSnapshot(): WinGateSnapshot {
  return { winModalOpen, suppressedUntilExit, winDismissed }
}

export function restoreWinGateSnapshot(s: WinGateSnapshot): void {
  winModalOpen = s.winModalOpen
  suppressedUntilExit = s.suppressedUntilExit
  winDismissed = s.winDismissed
  if (winSession) {
    if (winModalOpen && !canShowFinalWin()) {
      // Never restore a premature win from an older per-act snapshot.
      winModalOpen = false
      winDismissed = winSession.completed[winSession.active]
    }
    // A player who visited C before finishing A and B can return to C and claim the final win.
    if (winSession.active === 'C' && !winSession.finalWin &&
        winSession.completed.A && winSession.completed.B && winSession.completed.C) {
      winDismissed = false
      suppressedUntilExit = true
    }
  }
}

/** Block the bottom portal only on the first un-dismissed real finish so the win modal still opens as before. */
export function shouldBlockBottomPortalForWin(): boolean {
  // The portal system may run before the win-gate system. Record an intermediate finish here too,
  // so the first jump carries the player to the next act.
  if (winSession && activeGate && isWinBowlActive() && !isDebugDrainRun() &&
      !suppressedUntilExit && !winModalOpen && !winDismissed) {
    const t = Transform.getOrNull(engine.PlayerEntity)
    if (t && insideBowlVolume(t.position.x, t.position.y, t.position.z, activeGate, 0)) {
      const s = winSession
      const final = s.active === 'C' && s.completed.A && s.completed.B
      if (!final) enterActFinish()
    }
  }
  return isWinBowlActive() && !winDismissed
}

export function isWinModalOpen(): boolean {
  return winModalOpen && canShowFinalWin()
}

/** Seed maze test: its own finish was reached. Shows once per run, like the finish bowl. */
export function finishOtherRun(): void {
  if (winModalOpen || winDismissed) return
  winModalOpen = true
  onWinGateEntered()
}

export function dismissWinModal(): void {
  winModalOpen = false
  suppressedUntilExit = true
  winDismissed = true
}

export function confirmWinReset(): void {
  winModalOpen = false
  suppressedUntilExit = false
  winDismissed = false
  restartCurrentSeed()
}

// The finish tile's square plate follows the height gradient; its white bowl node is untouched.
onThemeChange(() => {
  if (tileEntity === null || !GltfContainer.getOrNull(tileEntity)) return
  // Paint now even while loading; pumpWinTileCollider repaints it with the current theme once loaded.
  const te0 = tileEntity
  deferThemePaint(te0, () => {
    if (!GltfContainer.getOrNull(te0)) return
    GltfNodeModifiers.createOrReplace(te0, {
      modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.pinkzone.magentaTileSrc, false, Transform.getOrNull(te0)?.position.y) }],
    })
  })
})

export function clearWinGate(): void {
  requiredDrainStage = 3
  if (tileEntity !== null) { engine.removeEntity(tileEntity); tileEntity = null }
  if (tileBackup !== null) { engine.removeEntity(tileBackup); tileBackup = null }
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
  winDismissed = false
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
  const ent = engine.addEntity()
  Transform.create(ent, {
    parent,
    position: { x: 0, y: PORTAL_PEDESTAL_TOP + beaconH / 2, z: 0 },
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
  // Same jump-into-d20 volume as the bottom d20 portal trigger.
  const p = { x: px, y: py, z: pz }
  const b = { x: g.cx, y: g.deckTopY, z: g.cz }
  return padM > 0 ? remainsInD20Jump(p, b) : isJumpingIntoD20(p, b)
}

function isFinishBeaconVisible(): boolean {
  if (!activeGate || !CONFIG.key.beacon.enabled || beaconRoot === null) return false
  const root = Transform.getOrNull(beaconRoot)
  if (!root) return false
  if (root.parent !== undefined && root.parent !== engine.RootEntity) {
    const parent = Transform.getOrNull(root.parent)
    if (!parent || parent.position.y < -1000) return false
  }
  return isBottomFinishUnlocked()
}

function updateFinishBeacon(dt: number, immediate = false): void {
  if (!activeGate) return
  // White vertical beacon: hidden while locked; fades in and pulses once the bottom d20 unlocks. Stays after winning.
  if (beaconInner !== null && beaconOuter !== null) {
    const b = CONFIG.key.beacon
    if (isFinishBeaconVisible()) {
      if (immediate) {
        beaconShown = true
        beaconClock = Math.max(beaconClock, b.fadeIn)
      } else if (!beaconShown) {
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
}

/** A/B swap: show or hide the incoming state's bottom beacon immediately, matching its restored water. */
export function syncFinishBeaconForSwap(): void {
  updateFinishBeacon(0, true)
}

/** Immediate solid floor for the central 44 m opening, available before the GLB finishes loading. */
function addWinFloorBackup(cx: number, topY: number, cz: number, s: number, parent?: Entity): void {
  if (!CONFIG.voids.pinkTileCollider) return
  const e = engine.addEntity()
  const position = Vector3.create(cx, topY - 0.5, cz)
  const rotation = Quaternion.fromEulerDegrees(0, CONFIG.voids.pinkTileRotation * 90, 0)
  const width = 22 * s + 0.04 // overlap the surrounding hut floor slightly to close the seam
  const scale = Vector3.create(width, 1, width)
  Transform.create(e, parent === undefined ? { position, rotation, scale } : { parent, position, rotation, scale })
  MeshCollider.setBox(e, TILE_MASK)
  tileBackup = e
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
  const te1 = tileEntity
  deferThemePaint(te1, () => {
    if (!GltfContainer.getOrNull(te1)) return
    GltfNodeModifiers.createOrReplace(te1, {
      modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.pinkzone.magentaTileSrc, false, Transform.getOrNull(te1)?.position.y) }],
    })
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
  // Win only after the final drain (stage 3 = all three orbs seated, per-orb volume) and once that water is below the bowl.
  const drained = !isDebugDrainRun() && getWaterDrainStage() >= requiredDrainStage && getWaterY() <= activeGate.deckTopY + 1.5
  updateFinishBeacon(dt)

  const t = Transform.getOrNull(engine.PlayerEntity)
  if (!t) return
  const { x, y, z } = t.position

  if (suppressedUntilExit) {
    if (!insideBowlVolume(x, y, z, activeGate, 2.0)) {
      suppressedUntilExit = false
    }
    return
  }

  if (isDebugDrainRun()) return // TEMP debug drain: the white bowl stays locked for the rest of a debug run.
  if (winModalOpen || winDismissed || !drained) return

  if (insideBowlVolume(x, y, z, activeGate, 0)) {
    if (enterActFinish()) return
    winModalOpen = true
    onWinGateEntered()
    console.log(`[WinBowl] player entered white finish bowl at (${x.toFixed(1)}, ${y.toFixed(2)}, ${z.toFixed(1)})`)
  }
}

/** Hand-placed prototype (prototypeLayout.ts): the real white finish bowl + beacon at a fixed spot. */
export function placePrototypeWinBowl(cx: number, cz: number, topY: number, deckLevel: number, requiredStage = 3, parent?: Entity): ActiveWinBowl {
  clearWinGate()
  requiredDrainStage = requiredStage
  const s = TILE_SCALE * CONFIG.voids.pinkTileScale
  activeGate = { cx, cz, deckTopY: topY, deckLevel }
  const te = engine.addEntity()
  const floorY = topY - 0.25 * TILE_SCALE
  const floorPosition = Vector3.create(cx, floorY, cz)
  const floorRotation = Quaternion.fromEulerDegrees(0, CONFIG.voids.pinkTileRotation * 90, 0)
  const floorScale = Vector3.create(s, s, s)
  Transform.create(te, parent === undefined
    ? { position: floorPosition, rotation: floorRotation, scale: floorScale }
    : { parent, position: floorPosition, rotation: floorRotation, scale: floorScale })
  GltfContainer.create(te, {
    src: groundTrimSrc(WIN_BOWL_MODEL, floorY),
    visibleMeshesCollisionMask: 0,
    invisibleMeshesCollisionMask: CONFIG.voids.pinkTileCollider ? TILE_MASK : 0,
  })
  addWinFloorBackup(cx, topY, cz, s, parent)
  GltfNodeModifiers.create(te, {
    modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.pinkzone.magentaTileSrc, false, Transform.getOrNull(te)?.position.y) }],
  })
  tileEntity = te
  tileColliderDone = false
  tileSeals = 1
  beaconH = Math.max(10, CONFIG.key.beacon.topY - topY - PORTAL_PEDESTAL_TOP)
  const root = engine.addEntity()
  Transform.create(root, parent === undefined ? { position: Vector3.create(cx, topY, cz) } : { parent, position: Vector3.create(cx, topY, cz) })
  beaconRoot = root
  beaconInner = makeWhiteBeaconPlane(true, root)
  beaconOuter = makeWhiteBeaconPlane(false, root)
  if (!systemAdded) {
    systemAdded = true
    engine.addSystem(winGateTriggerSystem, 0, 'win-gate-trigger')
  }
  console.log('[Prototype] white finish bowl at (' + cx.toFixed(1) + ', ' + topY.toFixed(2) + ', ' + cz.toFixed(1) + ')')
  return activeGate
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
    console.log(`[WinBowl] seed ${seed}: no real low-layer hole below Stage 2 water; no white bowl placed`)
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
  GltfContainer.create(te, {
    src: groundTrimSrc(WIN_BOWL_MODEL, v.walkTopY - 0.25 * TILE_SCALE),
    visibleMeshesCollisionMask: 0,
    invisibleMeshesCollisionMask: CONFIG.voids.pinkTileCollider ? TILE_MASK : 0,
  })
  addWinFloorBackup(v.center.x, v.walkTopY, v.center.z, s)
  GltfNodeModifiers.create(te, {
    modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.pinkzone.magentaTileSrc, false, Transform.getOrNull(te)?.position.y) }],
  })
  tileEntity = te
  tileColliderDone = false
  tileSeals = 1

  // Spawn white vertical beacon rising from the white bowl.
  beaconH = Math.max(10, CONFIG.key.beacon.topY - topY - PORTAL_PEDESTAL_TOP)
  const root = engine.addEntity()
  Transform.create(root, { position: Vector3.create(v.center.x, topY, v.center.z) })
  beaconRoot = root
  beaconInner = makeWhiteBeaconPlane(true, root)
  beaconOuter = makeWhiteBeaconPlane(false, root)

  console.log(`[WinBowl] seed ${seed}: placed white bowl at (${v.center.x.toFixed(1)}, ${topY.toFixed(2)}, ${v.center.z.toFixed(1)}) L${v.deckLevel} (tier=${pick.tier}, bottom candidates=${pick.bottomCount}, sides=${pick.sidesUsed}, stage2Water=${pick.stage2WaterY.toFixed(2)}m${pick.usedFallback ? ', fallback' : ''})`)

  if (!systemAdded) {
    systemAdded = true
    engine.addSystem(winGateTriggerSystem, 0, 'win-gate-trigger')
  }
  return activeGate
}
