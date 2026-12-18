/**
 * roll.ts — Roll (F key = InputAction.IA_SECONDARY / hotbar slot): one self-contained forward ground roll. Local player only.
 * Loaded dynamically from index.ts, next to dash.ts (it borrows the dash's ground probe).
 *
 * A FULL-BODY scene emote makes the explorer disable the player's CharacterController while it plays, so physics cannot move the
 * player during the clip. The clip itself carries CONFIG...roll.travelM (0.8 m) of forward root motion, so the avatar visibly rolls
 * forward while the player entity stays put. Then:
 *   1. press (ground only): lock walk / jog / run / jump with an InputModifier, so movement input cannot cancel the emote,
 *   2. two frames later play roll3_emote.glb,
 *   3. during the clip, raycast forward (wall?) and down at the landing spot (ground height?),
 *   4. at the clip end, movePlayerTo the landing spot: travel shortened if a wall is closer, Y taken from the ground there.
 * If the emote cannot play, the roll falls back to a dash-style impulse.
 * Slopes / drops: the landing Y comes from a downward ray, so uphill/downhill landings sit on the ground. If nothing is hit within
 * dropSearchM below the feet (a drop), the player is placed at the landing XZ at the current height and falls naturally.
 * Everything is logged with a [Roll] prefix (the explorer's scene console shows it).
 */
import { engine, Entity, InputAction, InputModifier, Transform, PointerEventType, inputSystem, Physics, raycastSystem, RaycastQueryType, ColliderLayer } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { movePlayerTo, triggerSceneEmote } from '~system/RestrictedActions'
import { CONFIG } from '../config'
import { dashState, rollState, registerRoll } from './abilityState'
import { playRollSfx } from './audio'
import { isPlayerGrounded } from './dash'

const R = CONFIG.abilities.roll

/** The player is moved this long before the clip's end (about one frame) so the avatar does not snap back for a frame. */
const TELEPORT_LEAD_S = 0.03
/** If the emote never reports back (asset still loading), release the roll after this long. */
const EMOTE_LOAD_FAILSAFE_S = 2.5
/** Forward wall probe height above the feet (m), and how far ahead of the player it starts (m) so it does not begin inside the avatar. */
const WALL_RAY_HEIGHT = 0.6
const WALL_RAY_START = 0.3
/** Keep this much space (m) between the landing spot and a wall. */
const WALL_MARGIN = 0.35
/** Downward ground probe starts this far above the feet (m), so it can find higher ground on an uphill slope. */
const GROUND_RAY_UP = 1.5
/** Ground found this far below the feet (m) still counts as a landing; deeper = a drop. */
const DROP_SEARCH_M = 1.5
/** Small lift (m) so the player is not placed inside the ground. */
const LAND_LIFT = 0.05

let activeLeft = 0
let dir = { x: 0, z: 1 }
let start: { x: number; y: number; z: number } | null = null
let stickEnt: Entity = 0 as Entity
/** Frames until the emote is triggered (the lock goes out first). */
let emoteWait = 0
/** Bumped on every roll so a late emote promise or raycast from an earlier roll is ignored. */
let rollId = 0
/** Seconds until the end-of-clip move; < 0 = nothing pending. */
let travelLeft = -1

// Landing probes
let wallEnt: Entity = 0 as Entity
let groundEnt: Entity = 0 as Entity
let travel = R.travelM
let wallDone = false
let groundDone = false
let groundY: number | null = null

function safePhysics(what: string, fn: () => void): void {
  try { fn() } catch (err) { console.log('[Roll] ' + what + ' failed (Physics unsupported?):', err) }
}

/** True while THIS roll owns the player's InputModifier, so we never clear the dash's lock. */
let lockOwned = false
function setRollLock(on: boolean): void {
  try {
    if (on) {
      // Not disableAll: that could also block the emote. Walk, jog, run, jump, double jump and glide only.
      InputModifier.createOrReplace(engine.PlayerEntity, {
        mode: InputModifier.Mode.Standard({ disableWalk: true, disableJog: true, disableRun: true, disableJump: true, disableDoubleJump: true, disableGliding: true })
      })
      lockOwned = true
    } else if (lockOwned) {
      lockOwned = false
      if (!dashState.recovering && InputModifier.has(engine.PlayerEntity)) InputModifier.deleteFrom(engine.PlayerEntity)
    }
  } catch (err) { console.log('[Roll] input modifier failed:', err) }
}

/** Fallback only: one horizontal impulse (+ a small downward force on the ground). Used when the emote cannot play. */
function impulseRoll(): void {
  const grounded = isPlayerGrounded()
  safePhysics('roll impulse', () => {
    Physics.applyImpulseToPlayer(Vector3.create(dir.x * R.impulse, 0, dir.z * R.impulse))
    if (grounded) Physics.applyForceToPlayerForDuration(stickEnt, R.activeS, Vector3.create(0, -1, 0), R.stickForce)
  })
}

function placeProbe(e: Entity, x: number, y: number, z: number): void {
  Transform.createOrReplace(e, { position: Vector3.create(x, y, z) })
}

/** Downward ray at the landing XZ, from above, to find the ground height there. */
function probeGround(id: number): void {
  if (!start) return
  const x = start.x + dir.x * travel, z = start.z + dir.z * travel
  placeProbe(groundEnt, x, start.y + GROUND_RAY_UP, z)
  groundDone = false
  groundY = null
  raycastSystem.registerGlobalDirectionRaycast(
    { entity: groundEnt, opts: { direction: Vector3.Down(), maxDistance: GROUND_RAY_UP + DROP_SEARCH_M, queryType: RaycastQueryType.RQT_HIT_FIRST, collisionMask: ColliderLayer.CL_PHYSICS } },
    (res) => {
      if (id !== rollId) return
      groundDone = true
      const hit = res.hits.length > 0 ? res.hits[0] : null
      groundY = hit && hit.position ? hit.position.y : null
      console.log('[Roll] ground probe at ' + travel.toFixed(2) + ' m: ' + (groundY !== null ? 'ground y ' + groundY.toFixed(2) + ' (feet y ' + start!.y.toFixed(2) + ')' : 'no ground within ' + DROP_SEARCH_M + ' m below the feet (drop)'))
    }
  )
}

/** Forward ray at knee/chest height: shorten the travel if a wall (not a walkable slope) is closer than the full travel. */
function probeWall(id: number): void {
  if (!start) return
  travel = R.travelM
  wallDone = false
  placeProbe(wallEnt, start.x + dir.x * WALL_RAY_START, start.y + WALL_RAY_HEIGHT, start.z + dir.z * WALL_RAY_START)
  raycastSystem.registerGlobalDirectionRaycast(
    { entity: wallEnt, opts: { direction: Vector3.create(dir.x, 0, dir.z), maxDistance: R.travelM + WALL_MARGIN - WALL_RAY_START, queryType: RaycastQueryType.RQT_HIT_FIRST, collisionMask: ColliderLayer.CL_PHYSICS } },
    (res) => {
      if (id !== rollId) return
      wallDone = true
      const hit = res.hits.length > 0 ? res.hits[0] : null
      if (hit && hit.normalHit && Math.abs(hit.normalHit.y) < 0.5) {
        const dist = WALL_RAY_START + hit.length
        travel = Math.max(0, Math.min(R.travelM, dist - WALL_MARGIN))
        console.log('[Roll] wall probe: wall at ' + dist.toFixed(2) + ' m, travel shortened to ' + travel.toFixed(2) + ' m')
      } else {
        console.log('[Roll] wall probe: no wall, travel ' + travel.toFixed(2) + ' m' + (hit ? ' (hit a floor/slope, ignored)' : ''))
      }
      probeGround(id)
    }
  )
}

function startEmote(id: number): void {
  console.log('[Roll] triggering emote ' + R.animation)
  let p: Promise<{ success?: boolean } | void>
  try { p = triggerSceneEmote({ src: R.animation, loop: false }) } catch (err) { console.log('[Roll] emote threw:', err); fallback(id, 'threw'); return }
  p.then((res) => {
    if (id !== rollId || !rollState.active) return
    if (res && (res as { success?: boolean }).success === false) { fallback(id, 'triggerSceneEmote returned success=false (src not found / load failed / not current scene)'); return }
    console.log('[Roll] emote started (clip ' + R.activeS + ' s, baked travel ' + R.travelM + ' m)')
    activeLeft = R.activeS + 0.2
    travelLeft = Math.max(0, R.activeS - TELEPORT_LEAD_S)
    probeWall(id)
  }).catch((err) => { console.log('[Roll] emote failed:', err); fallback(id, 'rejected') })
}

function fallback(id: number, why: string): void {
  if (id !== rollId || !rollState.active) return
  console.log('[Roll] emote not played (' + why + '): using the impulse roll instead')
  activeLeft = R.activeS
  travelLeft = -1
  impulseRoll()
}

/** End of the clip: the avatar has rolled forward visually, so move the player to where it ended. */
function doTravel(): void {
  if (!start) return
  if (!wallDone || !groundDone) console.log('[Roll] probes not finished in time (wall ' + wallDone + ', ground ' + groundDone + '): using flat-ground placement')
  const x = start.x + dir.x * travel, z = start.z + dir.z * travel
  const y = (groundDone && groundY !== null ? groundY : start.y) + LAND_LIFT
  const to = Vector3.create(x, y, z)
  console.log('[Roll] moving player ' + travel.toFixed(2) + ' m to (' + to.x.toFixed(1) + ', ' + to.y.toFixed(2) + ', ' + to.z.toFixed(1) + ')' + (groundDone && groundY === null ? ', no ground below: falling' : ''))
  movePlayerTo({ newRelativePosition: to })
    .then((r) => { if (r && (r as { success?: boolean }).success === false) console.log('[Roll] movePlayerTo returned success=false') })
    .catch((err) => console.log('[Roll] movePlayerTo failed:', err))
}

function triggerRoll(): void {
  if (R.testAnimation) {  // comparison test: play only this emote (no lock, no travel, no roll state)
    console.log('[Roll] TEST emote ' + R.testAnimation)
    triggerSceneEmote({ src: R.testAnimation, loop: false }).then((res) => console.log('[Roll] TEST emote result', JSON.stringify(res))).catch((err) => console.log('[Roll] TEST emote failed:', err))
    return
  }
  const grounded = isPlayerGrounded()
  const why = !R.enabled ? 'roll disabled in config'
    : rollState.active ? 'a roll is already running'
    : rollState.cooldownLeft > 0 ? 'cooldown ' + rollState.cooldownLeft.toFixed(2) + ' s left'
    : dashState.recovering ? 'dash is running'
    : !grounded ? 'not on the ground (a full-body emote would freeze the player in the air)' : ''
  if (why) { console.log('[Roll] rejected: ' + why); return }
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (!t) { console.log('[Roll] rejected: player transform not available yet'); return }
  const f = Vector3.rotate(Vector3.Forward(), t.rotation)
  const fl = Math.hypot(f.x, f.z)
  dir = fl > 1e-3 ? { x: f.x / fl, z: f.z / fl } : { x: 0, z: 1 }
  console.log('[Roll] start, dir (' + dir.x.toFixed(2) + ', ' + dir.z.toFixed(2) + '), grounded ' + grounded)
  start = { x: t.position.x, y: t.position.y, z: t.position.z }
  rollId++
  rollState.active = true
  rollState.cooldownTotal = R.cooldownS
  rollState.cooldownLeft = R.cooldownS
  playRollSfx()
  setRollLock(true)
  travelLeft = -1
  travel = R.travelM
  wallDone = false
  groundDone = false
  groundY = null
  emoteWait = 2           // the emote goes out two frames after the lock, so the explorer sees no movement input
  activeLeft = EMOTE_LOAD_FAILSAFE_S
}

function endRoll(): void {
  rollState.active = false
  emoteWait = 0
  travelLeft = -1
  setRollLock(false)
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (t && start) console.log('[Roll] covered ' + Math.hypot(t.position.x - start.x, t.position.z - start.z).toFixed(1) + ' m')
}

export function initRoll(): void {
  stickEnt = engine.addEntity()
  wallEnt = engine.addEntity()
  groundEnt = engine.addEntity()
  Transform.create(wallEnt, { position: Vector3.create(0, -100, 0) })
  Transform.create(groundEnt, { position: Vector3.create(0, -100, 0) })
  registerRoll(triggerRoll)
  console.log('[Roll] ready: F = IA_SECONDARY, enabled ' + R.enabled + ', animation ' + R.animation)
  engine.addSystem((dt: number) => {
    if (rollState.cooldownLeft > 0) rollState.cooldownLeft = Math.max(0, rollState.cooldownLeft - dt)
    if (inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_DOWN)) { console.log('[Roll] F pressed'); triggerRoll() }
    if (!rollState.active) return
    if (emoteWait > 0 && --emoteWait === 0) startEmote(rollId)
    if (travelLeft >= 0 && (travelLeft -= dt) < 0) { travelLeft = -1; doTravel() }
    activeLeft -= dt
    if (activeLeft <= 0) endRoll()
  })
}
