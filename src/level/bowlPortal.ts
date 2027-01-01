/**
 * d20 portals at each state's peak terrace shaft and bottom finish shaft: the two-way ToggleState portal
 * between Generation A and Generation B (each state has its own peak d20 and bottom d20).
 * Going UP through A's bottom d20 swaps to B and lands at B's peak d20; going DOWN through B's peak d20
 * swaps back to A and lands at A's bottom d20 (and symmetrically for B's bottom <-> A's peak).
 *
 * The d20s replace the former white bowls. They use the d20 colour-swapper look (d20-gold body +
 * d20-wire-gold edges, warm point light, slow two-axis spin and bob, spin boost + swell + chime on trigger),
 * floating above the same stepped stone pedestal as the former court d20s.
 * Each bottom d20 stays locked (dim, no light, no teleport) until its state is fully drained. Each peak d20 and
 * its pedestal stay hidden and inactive until the player arrives there through a bottom d20.
 */
import {
  engine, Entity, Transform, GltfContainer, GltfNodeModifiers, ColliderLayer, MeshCollider,
  LightSource, AudioSource,
} from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { movePlayerTo } from '~system/RestrictedActions'
import { steps } from './expedition'
import { treasure, PEDESTAL_COLLIDER_MIN_DEPTH } from './treasure'
import { shouldBlockBottomPortalForWin, isBottomFinishUnlocked } from './winGate'
import {
  BowlPortalController, PeakRevealState, portalLanding, PortalSlotId,
  NEXT_PORTAL_SLOT, PREV_PORTAL_SLOT, PORTAL_D20_HOVER, PORTAL_JUMP_HIT_R, PORTAL_JUMP_REARM_R,
} from './bowlPortalState'
import { preloadThemeAssets } from './d20Switch'
import { d20LightColor, d20Material } from './d20Colors'
import { isD20TransitionSource, d20Transition, startD20Transition } from '../client/d20Transition3d'

export type { PortalSlotId }

const D20_SRC = 'assets/models/d20-gold.glb'
const D20_WIRE_SRC = 'assets/models/d20-wire-gold.glb'
const CHIME_SRC = 'assets/sounds/d20-trigger.wav'

/** Slightly larger than the former court d20s (0.7): ~1.45 m across. */
const D20_SCALE = 0.85
const PEDESTAL_TOP = steps.reduce((h, s) => h + s.height, 0)
/** Same hover height as the former court d20s: centre above the pedestal's top step. */
const HOVER = PORTAL_D20_HOVER
const SPIN_X = 0.3
const SPIN_Y = 0.5
const BOB_SPEED = 2.0
const BOB_RANGE = 0.075
const PULSE_S = 0.7
const LIGHT_ON = 200
const LIGHT_RANGE = 12

type Bowl = { x: number; y: number; z: number }

type D20 = {
  orb: Entity
  destination: PortalSlotId
  light: Entity
  removePedestal: () => void
  x: number
  floorY: number
  z: number
  phase: number
  pulse: number
  lit: boolean | null
}

interface SlotPortal {
  top: Bowl | null
  bottom: Bowl | null
  topD20: D20 | null
  bottomD20: D20 | null
  floors: Entity[]
  landingColliders?: Entity[]
  /** Last known lock state, kept while the slot is inactive. */
  bottomUnlocked?: boolean
  parent?: Entity
}

function emptySlot(): SlotPortal {
  return { top: null, bottom: null, topD20: null, bottomD20: null, floors: [] }
}

const ALL_SLOTS: readonly PortalSlotId[] = ['A', 'B', 'C']
const slots: Record<PortalSlotId, SlotPortal> = { A: emptySlot(), B: emptySlot(), C: emptySlot() }
// Survives level rebuilds during this client session; never synced or saved.
const peakReveal = new PeakRevealState()
let activeSlot: PortalSlotId = 'A'
let onToggleSwap: ((nextSlot: PortalSlotId, landAt: 'top' | 'bottom', dest?: Bowl) => void) | null = null
let systemOn = false
let transfer = 0
let clock = 0
let transitionArrived = false

// Only jumping up into the floating d20 triggers the portal; walking on the pedestal does not.
const controller = new BowlPortalController(PORTAL_JUMP_REARM_R, PORTAL_JUMP_HIT_R, true)
const moveRequest: {
  newRelativePosition: { x: number; y: number; z: number }
} = { newRelativePosition: { x: 0, y: 0, z: 0 } }

let chimes: Entity[] = []
let chimeIdx = 0

export function registerPortalToggle(cb: ((nextSlot: PortalSlotId, landAt: 'top' | 'bottom', dest?: Bowl) => void) | null): void {
  if (cb === null) cancelTransition()
  onToggleSwap = cb
}

export function setActivePortalSlot(slot: PortalSlotId): void {
  activeSlot = slot
}

export function getActivePortalSlot(): PortalSlotId {
  return activeSlot
}

function cancelTransition(): void {
  if (d20Transition.phase === 'expand' || d20Transition.phase === 'covered') controller.reset()
  d20Transition.cancel()
  transitionArrived = false
}

export function resetBowlPortalForSpawn(x: number, y: number, z: number): void {
  cancelTransition()
  transfer++
  peakReveal.cancel()
  controller.respawned({ x, y, z })
}

function removeD20(d: D20 | null): void {
  if (!d) return
  if (isD20TransitionSource(d.orb)) cancelTransition()
  for (const [child] of engine.getEntitiesWith(Transform)) {
    if (Transform.get(child).parent === d.orb) engine.removeEntity(child)
  }
  if (Transform.getOrNull(d.orb)) engine.removeEntity(d.orb)
  d.removePedestal()
}

function clearTop(slotId: PortalSlotId): void {
  const s = slots[slotId]
  removeD20(s.topD20)
  s.topD20 = null
  for (const e of s.floors) if (Transform.getOrNull(e)) engine.removeEntity(e)
  s.floors = []
  for (const e of s.landingColliders ?? []) if (Transform.getOrNull(e)) engine.removeEntity(e)
  s.landingColliders = []
  s.top = null
}

export function clearBowlPortal(): void {
  cancelTransition()
  for (const id of ALL_SLOTS) clearTop(id)
  for (const id of ALL_SLOTS) {
    removeD20(slots[id].bottomD20)
    slots[id].bottomD20 = null
    slots[id].bottom = null
  }
  peakReveal.cancel()
  activeSlot = 'A'
  onToggleSwap = null
  transfer++
  controller.reset()
}

function setD20Lit(d: D20, lit: boolean): void {
  if (d.lit === lit) return
  d.lit = lit
  for (const e of [d.orb, ...childrenOf(d.orb)]) {
    if (!GltfContainer.getOrNull(e)) continue
    GltfNodeModifiers.createOrReplace(e, {
      modifiers: [{ path: '', material: d20Material(d.destination, e === d.orb ? 'body' : 'wire', { dim: !lit }) }],
    })
  }
  const l = LightSource.getMutableOrNull(d.light)
  if (l) {
    l.color = d20LightColor(d.destination)
    l.intensity = lit ? LIGHT_ON : 0
  }
}

function childrenOf(parent: Entity): Entity[] {
  const out: Entity[] = []
  for (const [child] of engine.getEntitiesWith(Transform)) {
    if (Transform.get(child).parent === parent) out.push(child)
  }
  return out
}

function spawnD20(parent: Entity | undefined, x: number, floorY: number, z: number, phase: number, destination: PortalSlotId): D20 {
  // Exact stepped stone pedestal used by the former court d20s; each step has a physics collider.
  const removePedestal = treasure(
    { layer: 0, x, z, top: floorY, reward: null, approachM: 0 },
    Color4.create(0.86, 0.45, 0.3, 1),
    parent,
  )
  const orb = engine.addEntity()
  Transform.create(orb, {
    parent,
    position: Vector3.create(x, floorY + PEDESTAL_TOP + HOVER, z),
    scale: Vector3.create(D20_SCALE, D20_SCALE, D20_SCALE),
  })
  GltfContainer.create(orb, { src: D20_SRC, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  const wire = engine.addEntity()
  Transform.create(wire, { parent: orb, position: Vector3.Zero(), scale: Vector3.create(1.02, 1.02, 1.02) })
  GltfContainer.create(wire, { src: D20_WIRE_SRC, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  const light = engine.addEntity()
  Transform.create(light, { parent: orb, position: Vector3.Zero() })
  LightSource.create(light, { type: LightSource.Type.Point({}), color: d20LightColor(destination), intensity: LIGHT_ON, range: LIGHT_RANGE })
  GltfNodeModifiers.create(orb, { modifiers: [{ path: '', material: d20Material(destination, 'body') }] })
  GltfNodeModifiers.create(wire, { modifiers: [{ path: '', material: d20Material(destination, 'wire') }] })
  return { orb, light, destination, removePedestal, x, floorY, z, phase, pulse: 0, lit: null }
}

function addFloor(s: SlotPortal, parent: Entity | undefined, x0: number, x1: number, z0: number, z1: number, surface: number): void {
  const e = engine.addEntity()
  Transform.create(e, {
    parent,
    position: Vector3.create((x0 + x1) / 2, surface - 0.5, (z0 + z1) / 2),
    scale: Vector3.create(x1 - x0, 1, z1 - z0),
  })
  MeshCollider.setBox(e, ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER)
  s.floors.push(e)
}

function addPeakFloors(s: SlotPortal, parent: Entity | undefined, x: number, y: number, z: number): void {
  // Invisible backup under the whole shaft, below the shaft floor. Available before GLBs load.
  const R = 24
  addFloor(s, parent, x - R, x + R, z - R, z + R, y - 1.7)
  // The shaft floor around the centre stays solid at deck height (the centre itself is the kept roof/deck tile).
  addFloor(s, parent, x - R, x + R, z - R, z + R, y)
}

function showPeak(slotId: PortalSlotId): void {
  const slot = slots[slotId]
  if (!slot.top || slot.topD20) return
  slot.topD20 = spawnD20(slot.parent, slot.top.x, slot.top.y, slot.top.z, slotId === 'A' ? 0 : slotId === 'B' ? 1.3 : 2.6, PREV_PORTAL_SLOT[slotId])
  for (const e of slot.landingColliders ?? []) if (Transform.getOrNull(e)) engine.removeEntity(e)
  slot.landingColliders = []
  setD20Lit(slot.topD20, true)
  slot.topD20.pulse = PULSE_S
}

/** Register the peak portal. Its floor exists immediately; the d20 and pedestal appear on first arrival from below. */
export function placePeakPortalD20(x: number, deckTopY: number, z: number, parent?: Entity, slotId: PortalSlotId = 'A'): void {
  clearTop(slotId)
  preloadThemeAssets()
  const slot = slots[slotId]
  slot.top = { x, y: deckTopY, z }
  slot.parent = parent
  if (peakReveal.isRevealed(slotId)) showPeak(slotId)
  addPeakFloors(slot, parent, x, deckTopY, z)
  ensureSystem()
  console.log('[D20Portal] slot ' + slotId + ' peak d20 at (' + x.toFixed(2) + ', ' + deckTopY.toFixed(3) + ', ' + z.toFixed(2) + ')' + (slot.topD20 ? '' : ' hidden until arrival from below'))
}

/** Link a slot's bottom finish spot and place its pedestal and floating d20 there. */
export function setPortalBottomBowl(x: number, deckTopY: number, z: number, slotId: PortalSlotId = 'A', parent?: Entity): void {
  const slot = slots[slotId]
  removeD20(slot.bottomD20)
  preloadThemeAssets()
  slot.bottom = { x, y: deckTopY, z }
  slot.bottomD20 = spawnD20(parent, x, deckTopY, z, slotId === 'A' ? 2.1 : slotId === 'B' ? 3.4 : 4.7, NEXT_PORTAL_SLOT[slotId])
  if (slotId === activeSlot) controller.reset()
  ensureSystem()
  console.log('[D20Portal] slot ' + slotId + ' bottom d20 at (' + x.toFixed(2) + ', ' + deckTopY.toFixed(3) + ', ' + z.toFixed(2) + ')')
}

function ensureSystem(): void {
  if (systemOn) return
  systemOn = true
  chimes = [engine.addEntity(), engine.addEntity()]
  for (const e of chimes) {
    Transform.create(e, { parent: engine.CameraEntity })
    AudioSource.create(e, { audioClipUrl: CHIME_SRC, playing: false, loop: false, volume: 0.8, global: true })
  }
  engine.addSystem(portalSystem, 0, 'bowl-portal')
}

function playChime(): void {
  if (chimes.length !== 2) return
  const prev = AudioSource.getMutableOrNull(chimes[chimeIdx])
  if (prev) prev.playing = false
  chimeIdx = 1 - chimeIdx
  AudioSource.createOrReplace(chimes[chimeIdx], { audioClipUrl: CHIME_SRC, playing: true, loop: false, volume: 0.8, global: true, currentTime: 0 })
}

function animateD20(d: D20 | null, dt: number, lit: boolean): void {
  if (!d) return
  setD20Lit(d, lit)
  let boost = 0
  let swell = 1
  if (d.pulse > 0) {
    d.pulse = Math.max(0, d.pulse - dt)
    const u = 1 - d.pulse / PULSE_S
    boost = Math.sin(Math.PI * u)
    swell = 1 + 0.28 * Math.sin(Math.PI * u)
  }
  // Locked d20s sit still and dim; active ones spin and bob like the colour swappers did.
  if (lit) d.phase += dt * (1 + 7 * boost)
  const t = Transform.getMutableOrNull(d.orb)
  if (!t) return
  t.position.y = d.floorY + PEDESTAL_TOP + HOVER + (lit ? BOB_RANGE * Math.sin(clock * BOB_SPEED) : 0)
  t.rotation = Quaternion.fromEulerDegrees(d.phase * SPIN_X * 57.3, d.phase * SPIN_Y * 57.3, 0)
  const k = D20_SCALE * swell
  t.scale = Vector3.create(k, k, k)
}

let lastMoveId = 0
function onMoveResult(r: { success?: boolean } | undefined): void {
  if (lastMoveId === transfer && r && r.success === false) console.log('[D20Portal] movePlayerTo returned success=false')
}
function onMoveError(err: unknown): void {
  if (lastMoveId === transfer) console.log('[D20Portal] movePlayerTo failed:', err)
}

function portalSystem(dt: number): void {
  clock += dt
  if (d20Transition.phase === 'expand' || d20Transition.phase === 'covered') {
    const cur = slots[activeSlot]
    animateD20(cur.topD20, dt, true)
    animateD20(cur.bottomD20, dt, isBottomFinishUnlocked())
    return
  }
  const bottomUnlocked = isBottomFinishUnlocked()
  const active = slots[activeSlot]
  if (active.bottomD20) active.bottomUnlocked = bottomUnlocked

  const cur = active
  if (!cur.top || !cur.bottom) {
    animateD20(cur.topD20, dt, true)
    animateD20(cur.bottomD20, dt, bottomUnlocked)
    return
  }
  const t = Transform.getOrNull(engine.PlayerEntity)
  const wasPending = controller.state === 'PENDING_ARRIVAL'
  const p = t?.position
  // Bottom d20: locked until the state is fully drained; on the first un-dismissed real finish it opens the win modal first.
  const bottomBlocked = !bottomUnlocked || shouldBlockBottomPortalForWin()
  const from = p ? controller.update(dt, p, cur.top, cur.bottom, bottomBlocked, !peakReveal.isRevealed(activeSlot)) : null

  if (wasPending && controller.state !== 'PENDING_ARRIVAL') {
    let reveal = false
    if (controller.arrivedNow) reveal = true
    else if (p && controller.state === 'LANDED') {
      // Safety net if the explorer settles slightly away from the landing point.
      reveal = Math.hypot(p.x - cur.top.x, p.z - cur.top.z) <= 16 && Math.abs(p.y - cur.top.y) <= 4
    }
    if (d20Transition.phase === 'hold') transitionArrived = true
    if (reveal) {
      const slot = peakReveal.arrive(activeSlot)
      if (slot) {
        showPeak(slot)
        console.log('[D20Portal] slot ' + slot + ' peak d20 revealed on arrival')
      }
    }
  }

  animateD20(cur.topD20, dt, true)
  animateD20(cur.bottomD20, dt, bottomUnlocked)
  if (!from || !p) return
  if (d20Transition.phase !== 'idle') return

  const fromTop = from === 'top'
  const otherId: PortalSlotId = fromTop ? PREV_PORTAL_SLOT[activeSlot] : NEXT_PORTAL_SLOT[activeSlot]
  const other = slots[otherId]
  const canToggle = onToggleSwap !== null && other.top !== null && other.bottom !== null
  const nextId: PortalSlotId = canToggle ? otherId : activeSlot
  const dstSlot = slots[nextId]
  const dst = fromTop ? dstSlot.bottom! : dstSlot.top!

  const landing = portalLanding(dst)

  const srcD20 = fromTop ? cur.topD20 : cur.bottomD20
  if (srcD20) srcD20.pulse = PULSE_S
  playChime()

  const landAt: 'top' | 'bottom' = fromTop ? 'bottom' : 'top'
  transitionArrived = false
  startD20Transition(srcD20 ? srcD20.orb : null, D20_SCALE, () => {
  const dest = moveRequest.newRelativePosition
  dest.x = landing.x
  dest.y = landing.y
  dest.z = landing.z
    peakReveal.beginTravel(from, nextId)
    if (canToggle && nextId !== activeSlot && onToggleSwap) {
      activeSlot = nextId
      onToggleSwap(nextId, landAt, landing)
    }
    if (landAt === 'top' && !dstSlot.topD20 && dstSlot.top) {
      // The peak pedestal is revealed on arrival; its solid steps must already exist when the player lands.
      for (const e of dstSlot.landingColliders ?? []) if (Transform.getOrNull(e)) engine.removeEntity(e)
      dstSlot.landingColliders = []
      for (const step of steps) {
        const depth = Math.max(step.height, PEDESTAL_COLLIDER_MIN_DEPTH)
        const e = engine.addEntity()
        Transform.create(e, {
          parent: dstSlot.parent,
          position: Vector3.create(dstSlot.top.x, dstSlot.top.y + step.bottom + step.height - depth / 2, dstSlot.top.z),
          scale: Vector3.create(step.width, depth, step.width),
        })
        MeshCollider.setBox(e, ColliderLayer.CL_PHYSICS)
        dstSlot.landingColliders.push(e)
      }
    }
    const dstD20 = landAt === 'top' ? dstSlot.topD20 : dstSlot.bottomD20
    if (dstD20) dstD20.pulse = PULSE_S
  
    controller.teleported(landAt, landing)
    const id = ++transfer
    try {
      movePlayerTo(moveRequest).then(onMoveResult, onMoveError)
    } catch (err) {
      console.log('[D20Portal] movePlayerTo failed:', err)
    }
    lastMoveId = id
    console.log('[D20Portal] ' + (fromTop ? 'peak' : 'bottom') + ' d20 -> ' + nextId + ' ' + landAt + ' (' + dest.x.toFixed(1) + ', ' + dest.y.toFixed(2) + ', ' + dest.z.toFixed(1) + ')')
  }, () => d20Transition.phase === 'hold' && transitionArrived && activeSlot === nextId && controller.state !== 'PENDING_ARRIVAL', srcD20 ? srcD20.destination : (fromTop ? PREV_PORTAL_SLOT[activeSlot] : NEXT_PORTAL_SLOT[activeSlot]), () => {
    const arrival = landAt === 'top' ? slots[nextId].topD20 : slots[nextId].bottomD20
    const destination = landAt === 'top' ? PREV_PORTAL_SLOT[nextId] : NEXT_PORTAL_SLOT[nextId]
    return {
      entity: arrival ? arrival.orb : null,
      light: arrival ? arrival.light : undefined,
      destination: arrival ? arrival.destination : destination,
      lit: arrival && arrival.lit !== null ? arrival.lit : true,
      position: Vector3.create(dst.x, dst.y + PEDESTAL_TOP + HOVER, dst.z),
    }
  })
}

