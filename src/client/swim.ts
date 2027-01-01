/**
 * swim.ts - simple swim mechanic (client only, local player).
 *
 * - Swim floor: one invisible MeshCollider (CL_PHYSICS, no renderer) covering the water, its TOP at
 *   getWaterLevel() - SHOULDER_DEPTH (1.45 m), so a swimmer stands ~1.45 m under the surface, water at the shoulders.
 *   It follows the per-seed water height (polls getWaterLevelVersion()).
 * - Ramps: the L3 ramps rise from ~20 m under the water up to the Layer 2 bottom deck (1.5 m above the water), so they
 *   pass through the swim floor. The ramp collider is solid under its slope, so below the crossing the swim floor is the
 *   higher surface and above it the ramp is: a swimmer walks straight onto the ramp with no lip.
 * - In the water (feet more than 0.5 m under the surface and within 1 m of the swim floor / a ramp in the water):
 *   slower movement through AvatarLocomotionSettings (jog/run capped at SWIM_SPEED). No InputModifier, so the dash keeps its own.
 * - Climb out at a deck edge: pressing jump while swimming within EDGE_REACH of a deck side (4 short horizontal rays just
 *   above the surface) gives an upward + toward-the-deck impulse, helped by a raised jump height while swimming.
 * Swim emote: CONFIG.swimEmote (src/config.ts).
 * - In the water, moving or standing still: breaststroke loop on the upper body (src); stopped when leaving the water.
 *   (The full-body tread-water idle, idleSrc, is no longer used: Luke, Dec 22.)
 * - Bob: while swimming the swim floor rises and falls a little (bobAmplitude / bobPeriodS), so the swimmer bobs with it.
 * Tuning lives here, not in config.ts.
 */
import {
  engine, Entity, Transform, MeshCollider, ColliderLayer, AvatarLocomotionSettings, Physics,
  inputSystem, InputAction, PointerEventType, raycastSystem, RaycastQueryType, InputModifier,
} from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { SWIM_DEPTH as SHOULDER_DEPTH, waterAt, getWaterLevel, getWaterLevelVersion } from './water'
import { setupDrown, drownState } from './drown'
import { dashState } from './abilityState'
import { AvatarMask } from '@dcl/sdk/ecs'
import { stopEmote, triggerSceneEmote } from '~system/RestrictedActions'
import { isCarryingKey } from '../level/keyOrb'

const ENABLED = true
const FLOOR_THICKNESS = 1
/** Feet deeper than this under the surface = in the water. */
const IN_WATER_DEPTH = 0.5
/** ...and feet no higher than this above the swim floor (excludes jumping up / decks). */
const NEAR_FLOOR = 1.0
/** Swim speed cap (m/s). Default jog 8, run 10. Walking (1.5) is unchanged. */
const SWIM_SPEED = 4
/** Jump height while swimming (default 1 m): helps a jump next to a deck edge reach the deck 2.95 m above the feet. */
const SWIM_JUMP_HEIGHT = 3.2
/** Deck edge climb-out. */
const EDGE_CLIMB = true
const EDGE_REACH = 1.6
const CLIMB_UP_SPEED = 9.5
const CLIMB_FWD_SPEED = 3
const CLIMB_COOLDOWN_S = 0.8

function sceneSize(): number { return CONFIG.parcels * 16 }
function waterSize(): number {
  const s = CONFIG.water.size > 0 ? CONFIG.water.size : sceneSize()
  // Circle + Pixelwars sea: match the circular rim (see waterSize in src/client/water.ts).
  if (CONFIG.water.shape === 'circle' && CONFIG.water.pixelwarsSea && !(CONFIG.water.size > 0)) return 2 * 634 * (sceneSize() / 1280)
  return Math.min(s, sceneSize())
}
function inWaterArea(x: number, z: number): boolean {
  const half = waterSize() / 2, c = sceneSize() / 2
  return CONFIG.water.shape === 'circle' ? Math.hypot(x - c, z - c) <= half : Math.abs(x - c) <= half && Math.abs(z - c) <= half
}

let floor: Entity = 0 as Entity
let builtVersion = -1
/** Current bob offset of the swim floor (m), added to its base top. */
let floorBob = 0
/** Depth (m) the swim floor drops while the player is drowning so they sink under the water. */
const DROWN_SINK_M = 1.4
function floorSink(): number { return drownState.sinkProgress * DROWN_SINK_M }
function placeFloor(): void {
  const top = getWaterLevel() - SHOULDER_DEPTH
  const s = waterSize() - 1, c = sceneSize() / 2
  const t = Transform.getMutableOrNull(floor)
  if (!t) return
  if (CONFIG.water.shape === 'circle') MeshCollider.setCylinder(floor, 0.5, 0.5, ColliderLayer.CL_PHYSICS)
  else MeshCollider.setBox(floor, ColliderLayer.CL_PHYSICS)
  t.scale = Vector3.create(s, FLOOR_THICKNESS, s)
  t.position = Vector3.create(c, top + floorBob - FLOOR_THICKNESS / 2, c)
  console.log('[Swim] swim floor top y=' + top.toFixed(2) + ' (water ' + getWaterLevel().toFixed(2) + ' - ' + SHOULDER_DEPTH + ')')
}

/** Core-loop drain: keep the swim floor 1.45 m under the live water height while it moves (no log spam). */
function followDrain(): void {
  const t = Transform.getMutableOrNull(floor)
  if (!t) return
  const want = getWaterLevel() - SHOULDER_DEPTH + floorBob - floorSink() - FLOOR_THICKNESS / 2
  if (Math.abs(t.position.y - want) > 1e-4) t.position.y = want
}

// -- bob: the invisible swim floor rises and falls gently while swimming, carrying the swimmer with it --
// The offset is a raised cosine, 0 .. +2*bobAmplitude .. 0, so the floor never drops below its base height (a swimmer on a
// ramp or anyone on the water side is never left above a lowered floor, and the swim check keeps its margins).
let bobPhase = 0
let bobWeight = 0
function updateBob(dt: number, swimming: boolean): void {
  const E = CONFIG.swimEmote
  const amp = Math.max(0, E.bobAmplitude ?? 0)
  const period = Math.max(0.2, E.bobPeriodS ?? 1.3)
  // fade the bob in over ~0.6 s after entering the water and out over ~0.4 s after leaving
  bobWeight += ((swimming && amp > 0 ? 1 : 0) - bobWeight) * Math.min(1, dt / (swimming ? 0.6 : 0.4))
  if (bobWeight < 0.002) bobWeight = 0
  if (swimming) bobPhase = (bobPhase + dt / period) % 1
  else if (bobWeight === 0) bobPhase = 0
  const next = amp * (1 - Math.cos(2 * Math.PI * bobPhase)) * bobWeight
  if (next === floorBob) return
  if (Math.abs(next - floorBob) < 1e-5 && next !== 0) return
  floorBob = next
  const t = Transform.getMutableOrNull(floor)
  if (t) t.position.y = getWaterLevel() - SHOULDER_DEPTH + floorBob - floorSink() - FLOOR_THICKNESS / 2
}

// -- locomotion while swimming --

let locoOn = false
function setSwimLocomotion(on: boolean): void {
  if (on === locoOn) return
  try {
    if (on) {
      AvatarLocomotionSettings.createOrReplace(engine.PlayerEntity, {
        jogSpeed: SWIM_SPEED, runSpeed: SWIM_SPEED,
        jumpHeight: SWIM_JUMP_HEIGHT, runJumpHeight: SWIM_JUMP_HEIGHT,
      })
    } else if (AvatarLocomotionSettings.has(engine.PlayerEntity)) {
      AvatarLocomotionSettings.deleteFrom(engine.PlayerEntity)
    }
    locoOn = on
  } catch (err) { console.log('[Swim] locomotion settings failed:', err) }
}

// -- deck-edge probe: 4 horizontal rays just above the surface, updated continuously --
type EdgeHit = { dist: number; dx: number; dz: number }
let edge: EdgeHit | null = null
const rayEnts: Entity[] = []
const probeHits: (number | null)[] = [null, null, null, null]
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]]
function setupEdgeProbe(): void {
  DIRS.forEach(([dx, dz], i) => {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(0, -500, 0) })
    rayEnts.push(e)
    try {
      raycastSystem.registerGlobalDirectionRaycast(
        { entity: e, opts: { direction: Vector3.create(dx, 0, dz), maxDistance: EDGE_REACH, queryType: RaycastQueryType.RQT_QUERY_ALL, collisionMask: ColliderLayer.CL_PHYSICS, continuous: true } },
        r => {
          let best: number | null = null
          for (const h of r.hits) { if (h.entityId === floor) continue; if (best === null || h.length < best) best = h.length }
          probeHits[i] = best
        },
      )
    } catch (err) { console.log('[Swim] edge probe unavailable:', err) }
  })
}
function updateEdge(): void {
  edge = null
  for (let i = 0; i < 4; i++) {
    const d = probeHits[i]
    if (d === null || d > EDGE_REACH) continue
    if (!edge || d < edge.dist) edge = { dist: d, dx: DIRS[i][0], dz: DIRS[i][1] }
  }
}
function placeProbes(p: { x: number; z: number }, waterY: number, active: boolean): void {
  // 0.45 m above the surface: hits deck sides (deck top is 1.5 m above the water), stays above the thin lilypads.
  const y = active ? waterY + 0.45 : -500
  for (const e of rayEnts) { const t = Transform.getMutableOrNull(e); if (t) { t.position.x = p.x; t.position.y = y; t.position.z = p.z } }
}

// -- swim emote (CONFIG.swimEmote) --
// A full-body scene emote is cut as soon as the player walks or jumps (DCL docs: Avatar Animations), and swimming is constant
// movement. With upperBodyOnly the breaststroke uses AvatarMask.AM_UPPER_BODY, which keeps playing while moving; the legs keep
// the normal locomotion animation (hidden under the water at shoulder depth).
// Standing still in the water keeps the same breaststroke loop (Luke, Dec 22); the tread-water idle is not used.
type EmoteMode = 'none' | 'stroke' | 'idle'
let emoteMode: EmoteMode = 'none'
let dashWasRecovering = false
/** Horizontal speed of the local player (m/s), smoothed. */
let hSpeed = 0
let lastX = NaN, lastZ = NaN
/** Seconds the player has been still / moving, for the idle debounce. */
let stillFor = 0, movingFor = 0
let wantIdle = false
const IDLE_DEBOUNCE_S = 0.25
const MOVE_DEBOUNCE_S = 0.08

function trackSpeed(p: { x: number; z: number }, dt: number): void {
  if (!Number.isNaN(lastX) && dt > 0) {
    const v = Math.hypot(p.x - lastX, p.z - lastZ) / dt
    if (v < 30) hSpeed += (v - hSpeed) * Math.min(1, dt * 12)   // ignore teleports
  }
  lastX = p.x; lastZ = p.z
}

function playEmote(mode: 'stroke' | 'idle', why: string): void {
  const E = CONFIG.swimEmote
  try {
    const opts = mode === 'idle'
      ? { src: E.idleSrc, loop: true }
      : E.upperBodyOnly ? { src: E.src, loop: true, mask: AvatarMask.AM_UPPER_BODY } : { src: E.src, loop: true }
    triggerSceneEmote(opts)
      .then(res => console.log('[SwimEmote] play ' + mode + ' (' + why + ') ' + opts.src + ' -> ' + JSON.stringify(res)))
      .catch(err => console.log('[SwimEmote] play failed:', err))
  } catch (err) { console.log('[SwimEmote] play threw:', err) }
}

function updateIdleChoice(dt: number, swimming: boolean): void {
  const E = CONFIG.swimEmote
  if (!swimming || !E.idleSrc) { wantIdle = false; stillFor = 0; movingFor = 0; return }
  const th = E.idleSpeedThreshold ?? 0.3
  if (hSpeed < th) { stillFor += dt; movingFor = 0 } else { movingFor += dt; stillFor = 0 }
  if (!wantIdle && stillFor >= IDLE_DEBOUNCE_S) wantIdle = true
  else if (wantIdle && movingFor >= MOVE_DEBOUNCE_S) wantIdle = false
}

function setSwimEmote(swimming: boolean): void {
  const E = CONFIG.swimEmote
  if (!E.enabled) return
  // Luke, Dec 22: keep the breaststroke loop playing while standing still in the water too (no switch to the
  // full-body tread idle, which read as the swim animation stopping). Moving or still, the stroke keeps looping.
  const want: EmoteMode = !swimming ? 'none' : 'stroke'
  const dashEnded = swimming && dashWasRecovering && !dashState.recovering
  dashWasRecovering = dashState.recovering
  // Carrying the key orb (pickup / hold emote): the carry emote wins over the swim stroke / tread (Luke, Dec 17).
  // Don't trigger swim emotes, and don't stopEmote (that would stop the carry emote). Remember 'none' so the swim emote
  // comes back once the orb is released while still in the water.
  if (drownState.deathLeft > 0) {
    emoteMode = 'none'
    return
  }
  if (isCarryingKey()) {
    if (emoteMode !== 'none') { console.log('[SwimEmote] suppressed (carrying the key orb, was ' + emoteMode + ')'); emoteMode = 'none' }
    return
  }
  if (want === emoteMode) {
    if (dashEnded && want !== 'none') playEmote(want, 'dash ended')   // the dash punch replaces the swim emote; bring it back
    return
  }
  const prev = emoteMode
  emoteMode = want
  if (want === 'none') {
    try {
      stopEmote({}).then(res => console.log('[SwimEmote] stop (left water, was ' + prev + ') -> ' + JSON.stringify(res))).catch(err => console.log('[SwimEmote] stop failed:', err))
    } catch (err) { console.log('[SwimEmote] stop threw:', err) }
    return
  }
  // entering the water, or switching stroke <-> idle: triggering the new loop replaces the old one
  playEmote(want, prev === 'none' ? 'entered water' : 'switch from ' + prev)
}


// ─── double jump disabled in the water and mid-air after jumping out (Luke, Dec 27) ───
// InputModifier is shared by dash, drown, roll and the key orb. Swim only ever creates / edits / removes the modifier it
// created itself (swimOwned), so it never stomps another system's lock; while another system holds one, swim leaves it.
let swimOwned: object | null = null
function ownsModifier(): boolean {
  // getOrNull returns a read-only copy; compare the underlying component from getMutableOrNull (same as keyOrb.ts).
  return swimOwned !== null && InputModifier.getMutableOrNull(engine.PlayerEntity) === swimOwned
}
let waterNoDoubleJump = false
let waterPrevY = 0
let waterHasPrevY = false
let landedDryFor = 0
function swimModifier(): void {
  swimOwned = InputModifier.createOrReplace(engine.PlayerEntity, {
    mode: InputModifier.Mode.Standard({ disableDoubleJump: true }),
  })
}
function updateDoubleJumpLock(dt: number, swimming: boolean, p: Vector3, waterY: number): void {
  const vy = waterHasPrevY && dt > 1e-4 ? (p.y - waterPrevY) / dt : 0
  waterPrevY = p.y; waterHasPrevY = true
  if (swimming) {
    waterNoDoubleJump = true
    landedDryFor = 0
  } else if (waterNoDoubleJump) {
    // Keep double-jump disabled while airborne after jumping out of water; re-enable once landed on a deck, stairs, or lily pad.
    if (p.y >= waterY - IN_WATER_DEPTH && Math.abs(vy) < 0.15) {
      landedDryFor += dt
      if (landedDryFor >= 0.12) { waterNoDoubleJump = false; landedDryFor = 0 }
    } else {
      landedDryFor = 0
    }
  }
  try {
    if (waterNoDoubleJump) {
      if (swimOwned !== null && InputModifier.has(engine.PlayerEntity)) {
        // already holding our own modifier
      } else if (!InputModifier.has(engine.PlayerEntity)) {
        swimModifier()
      } else {
        swimOwned = null   // another system holds the modifier; it manages its own lock
      }
    } else if (ownsModifier()) {
      InputModifier.deleteFrom(engine.PlayerEntity)
      swimOwned = null
    } else {
      swimOwned = null
    }
  } catch (err) { console.log('[Swim] double-jump lock failed:', err) }
}

export const swimState = { swimming: false }

export function syncSwimFloorForTeleport(): void {
  followDrain()
}

let climbCd = 0
let built = false
export function setupSwim(): void {
  if (built || !ENABLED || !CONFIG.water.enabled) return
  built = true
  floor = engine.addEntity()
  Transform.create(floor, { position: Vector3.create(0, -500, 0) })
  if (EDGE_CLIMB) setupEdgeProbe()
  setupDrown()
  engine.addSystem((dt: number) => {
    if (getWaterLevelVersion() !== builtVersion) { builtVersion = getWaterLevelVersion(); placeFloor() }
    else followDrain()
    const t = Transform.getOrNull(engine.PlayerEntity)
    if (!t) return
    const p = t.position
    trackSpeed(p, dt)
    const waterY = waterAt(p.x, p.z)
    const floorTop = waterY - SHOULDER_DEPTH
    const swimming = inWaterArea(p.x, p.z) && p.y < waterY - IN_WATER_DEPTH && p.y > floorTop - 0.6 && p.y < floorTop + NEAR_FLOOR
    if (swimming !== swimState.swimming) console.log('[Swim] ' + (swimming ? 'swimming' : 'left the water') + ' at feet y=' + p.y.toFixed(2) + ', water ' + waterY.toFixed(2))
    swimState.swimming = swimming
    setSwimLocomotion(swimming)
    updateIdleChoice(dt, swimming)
    setSwimEmote(swimming)
    updateBob(dt, swimming)
    updateDoubleJumpLock(dt, swimming, p, waterY)
    if (!EDGE_CLIMB) return
    placeProbes(p, waterY, swimming)
    updateEdge()
    climbCd = Math.max(0, climbCd - dt)
    if (swimming && climbCd === 0 && edge && inputSystem.isTriggered(InputAction.IA_JUMP, PointerEventType.PET_DOWN)) {
      climbCd = CLIMB_COOLDOWN_S
      try {
        Physics.applyImpulseToPlayer(Vector3.create(edge.dx * CLIMB_FWD_SPEED, CLIMB_UP_SPEED, edge.dz * CLIMB_FWD_SPEED))
        console.log('[Swim] climb-out boost toward deck edge ' + edge.dist.toFixed(2) + ' m away')
      } catch (err) { console.log('[Swim] climb impulse failed:', err) }
    }
  }, 6, 'swim')
}
