/**
 * seagulls.ts — Client-only ECS driver for the seagull flock and wind-swayed moss drapes.
 *
 * Performance rules:
 * - Zero per-frame heap allocations (all vectors, quaternions, and WindSample reused).
 * - Distance culling beyond CONFIG.seagulls.cullDistance, fading scale before hiding and pausing the Animator.
 * - Flying gulls beyond CONFIG.seagulls.tweenDistance are moved by the engine (Tween); their brain only sets the next point.
 * - Nearer gulls render smoothly every frame between throttled brain updates.
 * - Two-tier staggered LOD update rates (20 Hz near / 6 Hz far).
 * - Capped Animator clip switches per tick (CONFIG.seagulls.maxAnimChangesPerTick),
 *   with flee flushes prioritized so scaring a perched bird always reacts instantly.
 * - No physics colliders on birds.
 * - Cheap distance-culled wind sway on nearby hanging moss drapes (drape-a / drape-b).
 */
import {
  AudioSource,
  Animator,
  EasingFunction,
  Tween,
  VisibilityComponent,
  GltfContainerLoadingState,
  LoadingState,
  MeshRenderer,
  engine,
  Entity,
  GltfContainer,
  PlayerIdentityData,
  Transform,
} from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { CELL, MAZE_ORIGIN, ROT_OFFSET, TILE_SCALE } from '../level/generator'
import { CityPlan } from '../level/cityPlan'
interface SeagullPlanLike { tiles?: Array<{ x: number; z: number; y: number; r: number; lat?: boolean | number }>; bowls?: unknown; stageWaters?: readonly number[] }
import {
  createFlock,
  stepFlocks,
  sampleLandingPath,
  advanceLanding,
  LandingSample,
  extractSeagullWorld,
  GullAgent,
  GullClip,
  SeagullWorld,
  updateWorldWater,
  stepGull,
  pushOutOfObstacles,
  isPointInsideObstacle,
  Solids,
  addTilePerches,
  enforceGullSupport,
  isGroundedGull,
  pointOnPerch,
  isSeagullTileModel,
  PerchSpot,
  SeagullPool,
  SeagullSurface,
} from '../level/seagullBrain'
import { addGullRoof } from '../level/gullRoofs'
import { addGullSolids } from '../level/gullSolids'
import { ArchInstance, archInstance, archInside } from '../level/architectureMesh'
import { getBaseWaterLevel, getWaterDrainStage, getWaterLevel, onWaterDrainStage } from './water'
import { getWindTime, sampleWind, sampleWindAudio, WindAudioMix, setWindSeed, stepWind, WindSample } from '../level/wind'

const ALL_CLIPS: readonly GullClip[] = ['Flap', 'Glide', 'Takeoff', 'Land', 'Idle', 'Walk', 'Preen']
const LOOPING_CLIPS: Readonly<Record<GullClip, boolean>> = {
  Flap: true,
  Glide: true,
  Takeoff: false,
  Land: false,
  Idle: true,
  Walk: true,
  Preen: true,
}

interface GullSlot {
  entity: Entity
  agent: GullAgent
  activeClip: GullClip
  visible: boolean
  accumDt: number
  rx: number; ry: number; rz: number
  bx: number; by: number; bz: number
  sampleX: number; sampleY: number; sampleZ: number
  mvx: number; mvy: number; mvz: number
  ox: number; oy: number; oz: number
  rYaw: number; rPitch: number; rBank: number
  renderAge: number
  renderDuration: number
  renderLimit: number
  renderGrounded: boolean
  renderPerch: number
  renderLanding: boolean
  fading: boolean
  fadeTime: number
  fadeDuration: number
  fadeAccum: number
  fadeFrom: number[]
  fadeTarget: GullClip
  braking: boolean
  brakeTime: number
  emitting: boolean
  audioWanted: boolean
  audioDistance: number
  /** Moved by a Tween: seconds since it was set, until the next one, and its full length. 0 = not tweened. */
  tweenAge: number; tweenStep: number; tweenTotal: number
  tx: number; ty: number; tz: number
  /** Yaw, pitch, bank and scale at the start and the end of the tween. */
  tweenFrom: number[]; tweenTo: number[]
  /** The last stretch before the scene draws it again. */
  tweenLast: boolean
}

interface MossSwaySlot {
  entity: Entity
  x: number
  y: number
  z: number
  baseQx: number
  baseQy: number
  baseQz: number
  baseQw: number
  phase: number
  ampScale: number
}

let world: SeagullWorld | null = null
let slots: GullSlot[] = []
/** Gulls of the last world, used again by the next one: making 32 animated models in one frame is felt. */
let spareGulls: Entity[] = []
let mossSlots: MossSwaySlot[] = []
let mossAccumDt = 0
let mossCursor = 0
let systemRegistered = false

// Pre-allocated scratch objects (zero per-frame allocations)
const WIND_SCRATCH: WindSample = { dirX: 1, dirZ: 0, angleRad: 0, speed: 0, gust: 0, strength: 0 }
const Q_YAW = { x: 0, y: 0, z: 0, w: 1 }
const Q_PITCH = { x: 0, y: 0, z: 0, w: 1 }
const Q_BANK = { x: 0, y: 0, z: 0, w: 1 }
const Q_TMP = { x: 0, y: 0, z: 0, w: 1 }
const Q_OUT = { x: 0, y: 0, z: 0, w: 1 }

function quatMulInto(
  a: { x: number; y: number; z: number; w: number },
  b: { x: number; y: number; z: number; w: number },
  out: { x: number; y: number; z: number; w: number }
): void {
  const ax = a.x, ay = a.y, az = a.z, aw = a.w
  const bx = b.x, by = b.y, bz = b.z, bw = b.w
  out.x = aw * bx + ax * bw + ay * bz - az * by
  out.y = aw * by - ax * bz + ay * bw + az * bx
  out.z = aw * bz + ax * by - ay * bx + az * bw
  out.w = aw * bw - ax * bx - ay * by - az * bz
}

function setEulerYXZInto(yaw: number, pitch: number, bank: number, out: { x: number; y: number; z: number; w: number }): void {
  const hy = yaw * 0.5
  Q_YAW.x = 0; Q_YAW.y = Math.sin(hy); Q_YAW.z = 0; Q_YAW.w = Math.cos(hy)
  const hp = pitch * 0.5
  Q_PITCH.x = Math.sin(hp); Q_PITCH.y = 0; Q_PITCH.z = 0; Q_PITCH.w = Math.cos(hp)
  const hb = bank * 0.5
  Q_BANK.x = 0; Q_BANK.y = 0; Q_BANK.z = Math.sin(hb); Q_BANK.w = Math.cos(hb)
  quatMulInto(Q_YAW, Q_PITCH, Q_TMP)
  quatMulInto(Q_TMP, Q_BANK, out)
}

function applyClip(entity: Entity, clip: GullClip, slot?: GullSlot): void {
  if (slot) {
    slot.fading = false
    slot.braking = false
  }
  const anim = Animator.getMutableOrNull(entity)
  if (!anim) return
  for (let i = 0; i < anim.states.length; i++) {
    const st = anim.states[i]
    const match = st.clip === clip
    st.playing = match
    st.weight = match ? 1 : 0
    if (match) {
      st.loop = LOOPING_CLIPS[clip]
      st.shouldReset = !st.loop
      if (clip === 'Land') st.speed = 1
      if (clip === 'Flap') st.speed = slot ? slot.agent.beat : 1
    } else {
      st.shouldReset = false
    }
  }
}

// Render state is separate from the throttled brain. Airborne gulls extrapolate
// along their last sampled velocity; corrections between samples decay smoothly.
function renderWrap(a: number): number {
  if (a > Math.PI || a < -Math.PI) {
    a = a % (Math.PI * 2)
    if (a > Math.PI) a -= Math.PI * 2
    else if (a < -Math.PI) a += Math.PI * 2
  }
  return a
}

const LANDING_RENDER: LandingSample = { x: 0, y: 0, z: 0, yaw: 0, slope: 0 }

const DRAWN = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }

function resetGullRender(s: GullSlot): void {
  const g = s.agent
  s.rx = g.x; s.ry = g.y; s.rz = g.z
  s.bx = g.x; s.by = g.y; s.bz = g.z
  s.sampleX = g.x; s.sampleY = g.y; s.sampleZ = g.z
  s.mvx = 0; s.mvy = 0; s.mvz = 0
  s.ox = 0; s.oy = 0; s.oz = 0
  s.rYaw = g.yaw; s.rPitch = g.pitch; s.rBank = g.bank
  s.renderAge = 0
  s.renderGrounded = isGroundedGull(g)
  s.renderLanding = false
  s.renderPerch = g.perchIdx
}

function evaluateGullRender(s: GullSlot, dt: number): void {
  const g = s.agent
  s.renderAge += dt
  let x: number, y: number, z: number
  if (s.renderGrounded) {
    // Walking stays on the straight line between two positions on the same tile.
    const u = Math.min(1, s.renderAge / s.renderDuration)
    x = s.bx + s.mvx * u
    y = s.by
    z = s.bz + s.mvz * u
    const p = world && g.perchIdx >= 0 ? world.perches[g.perchIdx] : null
    if (p && s.renderPerch === g.perchIdx) {
      y = p.surface.y
      if (!pointOnPerch(p, x, z)) {
        x = g.x; z = g.z
      }
    }
  } else if (s.renderLanding && g.landing && g.landing.active && g.state === 'approach') {
    // Follow the planned landing curve itself instead of extrapolating a straight line.
    const path = g.landing
    const t = Math.min(s.renderAge, s.renderLimit)
    const u = Math.min(1, s.renderAge / s.renderDuration)
    const progress = advanceLanding(path, path.progress, t)
    sampleLandingPath(path, progress, LANDING_RENDER)
    const decay = (1 - u * u * (3 - 2 * u))
    x = LANDING_RENDER.x + s.ox * decay
    y = LANDING_RENDER.y + s.oy * decay
    z = LANDING_RENDER.z + s.oz * decay
    if (y < path.ty) y = path.ty
  } else {
    const t = Math.min(s.renderAge, s.renderLimit)
    const u = Math.min(1, s.renderAge / s.renderDuration)
    const decay = 1 - u * u * (3 - 2 * u)
    x = s.bx + s.mvx * t + s.ox * decay
    y = s.by + s.mvy * t + s.oy * decay
    z = s.bz + s.mvz * t + s.oz * decay
    if (g.state === 'approach' && g.finalApproach && world && g.perchIdx >= 0) {
      const p = world.perches[g.perchIdx]
      if (p && s.by >= p.surface.y && y < p.surface.y) y = p.surface.y
    }
    if (world && s.by > world.waterY && y <= world.waterY) {
      y = Math.min(s.by, world.waterY + 0.1)
    }
  }
  // Between two steps of its brain a bird is drawn ahead of where it is, and that may be in a wall.
  if (world && !s.renderGrounded && g.state !== 'approach') {
    DRAWN.x = x; DRAWN.y = y; DRAWN.z = z
    pushOutOfObstacles(world, DRAWN)
    x = DRAWN.x; y = DRAWN.y; z = DRAWN.z
  }
  s.rx = x; s.ry = y; s.rz = z
}

function beginGullRender(s: GullSlot, beforeX: number, beforeY: number, beforeZ: number,
  wasGrounded: boolean, beforePerch: number, stepDt: number, interval: number): void {
  const g = s.agent
  const grounded = isGroundedGull(g)
  s.renderDuration = Math.max(0.05, Math.min(stepDt, 0.25))
  s.renderLimit = Math.max(interval * 1.5, 0.1)

  const ex = s.rx - g.x, ey = s.ry - g.y, ez = s.rz - g.z
  if (ex * ex + ey * ey + ez * ez > 100) {
    // An external relocation, never a normal movement step.
    resetGullRender(s)
    return
  }
  s.renderLanding = g.state === 'approach' && !!g.landing && g.landing.active

  if (grounded) {
    if (!wasGrounded || !s.renderGrounded || beforePerch !== g.perchIdx || s.renderPerch !== g.perchIdx ||
        (world && g.perchIdx >= 0 && world.perches[g.perchIdx] &&
         !pointOnPerch(world.perches[g.perchIdx], s.rx, s.rz))) {
      // Touchdown: feet go exactly onto the verified tile.
      s.rx = g.x; s.ry = g.y; s.rz = g.z
      s.bx = g.x; s.by = g.y; s.bz = g.z
      s.mvx = 0; s.mvy = 0; s.mvz = 0
    } else {
      s.bx = s.rx; s.by = g.y; s.bz = s.rz
      s.mvx = g.x - s.rx
      s.mvy = 0
      s.mvz = g.z - s.rz
      // Continue walking on this frame rather than pausing when a new sample arrives.
      s.ry = g.y
    }
    s.renderGrounded = true
    s.ox = 0; s.oy = 0; s.oz = 0
  } else {
    const simDt = stepDt > 0.2 ? 0.2 : stepDt > 0 ? stepDt : 0.016
    const dx = g.x - beforeX, dy = g.y - beforeY, dz = g.z - beforeZ
    s.bx = g.x; s.by = g.y; s.bz = g.z
    s.mvx = dx / simDt
    s.mvy = dy / simDt
    s.mvz = dz / simDt
    s.ox = ex; s.oy = ey; s.oz = ez
    s.renderGrounded = false
    // Use real elapsed time for prediction if the brain clamped a long frame.
    if (stepDt > 0.2) {
      s.mvx = dx / stepDt
      s.mvy = dy / stepDt
      s.mvz = dz / stepDt
    }
  }
  s.sampleX = g.x; s.sampleY = g.y; s.sampleZ = g.z
  s.renderPerch = g.perchIdx
  s.renderAge = 0
}

function gullFade(distSq: number, hasPlayer: boolean): number {
  if (!hasPlayer) return 1
  const cfg = CONFIG.seagulls
  const band = Math.max(0.01, cfg.cullFadeDistance)
  const start = Math.max(0, cfg.cullDistance - band)
  if (distSq <= start * start) return 1
  if (distSq >= cfg.cullDistance * cfg.cullDistance) return 0
  const u = (cfg.cullDistance - Math.sqrt(distSq)) / (cfg.cullDistance - start)
  return u * u * (3 - 2 * u)
}

function writeGullRender(s: GullSlot, distSq: number, hasPlayer: boolean): void {
  const tr = Transform.getMutableOrNull(s.entity)
  if (!tr) return
  tr.position.x = s.rx
  tr.position.y = s.ry
  tr.position.z = s.rz
  setEulerYXZInto(s.rYaw, s.rPitch, s.rBank, Q_OUT)
  tr.rotation.x = Q_OUT.x
  tr.rotation.y = Q_OUT.y
  tr.rotation.z = Q_OUT.z
  tr.rotation.w = Q_OUT.w
  const scale = s.agent.scale * gullFade(distSq, hasPlayer)
  tr.scale.x = scale
  tr.scale.y = scale
  tr.scale.z = scale
}

const flying = (g: GullAgent): boolean => g.state === 'flap' || g.state === 'glide'

/** Is the straight line from where the bird is drawn to x, y, z free of walls? */
function lineFree(s: GullSlot, x: number, y: number, z: number): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(x - s.rx, y - s.ry, z - s.rz)))
  for (let i = 1; i <= n; i++) if (isPointInsideObstacle(world!, s.rx + (x - s.rx) * i / n, s.ry + (y - s.ry) * i / n, s.rz + (z - s.rz) * i / n, 0.3)) return false
  return true
}

const HANDOVER_S = 0.1
/**
 * Let the bird think ahead and give the engine the way there. The start is spelled out: when a tween is replaced, the Explorer
 * first puts the old one at its end (TweenerPool.cs). For the same reason the last one before the scene takes over has no
 * spare length: it only coasts to where the bird will be.
 */
function setGullTween(s: GullSlot, distSq: number, hasPlayer: boolean, last = false): void {
  const g = s.agent, cfg = CONFIG.seagulls
  let step = last ? HANDOVER_S : 0
  // Half a second in one line, or less if that line would cut a corner or the bird does something else.
  for (const t = cfg.tweenStep / 3; !last && step < cfg.tweenStep - 0.01 && flying(g); step += t) {
    if (step > 0 && !lineFree(s, g.x + g.vx * t, g.y + g.vy * t, g.z + g.vz * t)) break
    think(g, t)
  }
  let spare = last ? HANDOVER_S : cfg.tweenSpare
  if (!last && !flying(g) || !lineFree(s, g.x + g.vx * spare, g.y + g.vy * spare, g.z + g.vz * spare)) spare = 0
  s.tweenAge = 0; s.tweenStep = step; s.tweenTotal = last ? step : step + spare; s.tweenLast = last
  s.bx = s.rx; s.by = s.ry; s.bz = s.rz
  s.tx = g.x + g.vx * spare; s.ty = g.y + g.vy * spare; s.tz = g.z + g.vz * spare
  s.sampleX = g.x; s.sampleY = g.y; s.sampleZ = g.z
  const scale = g.scale * gullFade(distSq, hasPlayer), from = s.tweenFrom, to = s.tweenTo
  from[0] = s.rYaw; from[1] = s.rPitch; from[2] = s.rBank; from[3] = Transform.getOrNull(s.entity)?.scale.x ?? scale
  to[0] = s.rYaw + renderWrap(g.yaw - s.rYaw); to[1] = g.pitch; to[2] = g.bank; to[3] = scale
  setEulerYXZInto(from[0], from[1], from[2], Q_OUT)
  const turned = Quaternion.create(Q_OUT.x, Q_OUT.y, Q_OUT.z, Q_OUT.w)
  setEulerYXZInto(to[0], to[1], to[2], Q_OUT)
  Tween.createOrReplace(s.entity, {
    mode: { $case: 'moveRotateScale', moveRotateScale: {
      positionStart: Vector3.create(s.bx, s.by, s.bz), positionEnd: Vector3.create(s.tx, s.ty, s.tz),
      rotationStart: turned, rotationEnd: Quaternion.create(Q_OUT.x, Q_OUT.y, Q_OUT.z, Q_OUT.w),
      scaleStart: Vector3.create(from[3], from[3], from[3]), scaleEnd: Vector3.create(scale, scale, scale),
    } },
    duration: s.tweenTotal * 1000, easingFunction: EasingFunction.EF_LINEAR, playing: true,
  })
}

/** Back to being drawn by the scene, from where it is now. */
function endGullTween(s: GullSlot): void {
  if (s.tweenStep === 0) return
  s.tweenStep = 0
  Tween.deleteFrom(s.entity)
  const g = s.agent
  s.bx = s.rx; s.by = s.ry; s.bz = s.rz
  s.ox = 0; s.oy = 0; s.oz = 0
  s.mvx = g.vx; s.mvy = g.vy; s.mvz = g.vz
  s.renderAge = 0; s.renderGrounded = false; s.renderLanding = false; s.renderPerch = g.perchIdx
  s.sampleX = g.x; s.sampleY = g.y; s.sampleZ = g.z
}

/** True if the engine moves this bird in this frame. */
function tweenGull(s: GullSlot, dt: number, distSq: number, hasPlayer: boolean): boolean {
  const g = s.agent, d = CONFIG.seagulls.tweenDistance
  if (s.tweenStep > 0) {
    s.tweenAge += dt
    const u = Math.min(1, s.tweenAge / s.tweenTotal)
    s.rx = s.bx + (s.tx - s.bx) * u; s.ry = s.by + (s.ty - s.by) * u; s.rz = s.bz + (s.tz - s.bz) * u
    const a = s.tweenFrom, b = s.tweenTo
    s.rYaw = a[0] + (b[0] - a[0]) * u; s.rPitch = a[1] + (b[1] - a[1]) * u; s.rBank = a[2] + (b[2] - a[2]) * u
    if (s.tweenAge < s.tweenStep) return true
    // Its brain and the drawn bird are together again: go on, or hand over.
    if (!s.tweenLast) { setGullTween(s, distSq, hasPlayer, !flying(g) || distSq < (d - 6) * (d - 6)); return true }
    endGullTween(s); s.accumDt = HANDOVER_S
    return false
  }
  if (!hasPlayer || !flying(g) || distSq < d * d || s.fading || s.braking) return false
  setGullTween(s, distSq, hasPlayer)
  return true
}

function smoothGullRotation(s: GullSlot, alpha: number): void {
  const g = s.agent
  s.rYaw = renderWrap(s.rYaw + renderWrap(g.yaw - s.rYaw) * alpha)
  s.rPitch += (g.pitch - s.rPitch) * alpha
  s.rBank += (g.bank - s.rBank) * alpha
}

function crossfadeClip(s: GullSlot, clip: GullClip): void {
  if (!s.visible) {
    applyClip(s.entity, clip, s)
    return
  }
  const anim = Animator.getMutableOrNull(s.entity)
  if (!anim) return
  for (let i = 0; i < anim.states.length; i++) {
    const st = anim.states[i]
    const w = st.weight ?? 0
    s.fadeFrom[i] = w
    if (st.clip === clip) {
      const looping = LOOPING_CLIPS[clip]
      if (!st.playing || w <= 0.001) {
        st.shouldReset = !looping
      } else {
        st.shouldReset = false
      }
      st.playing = true
      st.loop = looping
      if (clip === 'Land') st.speed = s.agent.state === 'approach' ? 0.5 : 1
      if (clip === 'Flap') st.speed = s.agent.beat
    } else {
      st.shouldReset = false
      // Keep outgoing clips alive so their current pose can blend out.
      if (w > 0.001 && LOOPING_CLIPS[st.clip as GullClip]) st.playing = true
      else if (w <= 0.001) st.playing = false
    }
  }
  s.fadeTime = 0
  s.fadeAccum = 0
  s.fadeDuration = clip === 'Land' ? 0.3 : clip === 'Idle' ? 0.4 : 0.3
  s.fading = true
  s.fadeTarget = clip
  if (clip === 'Land' && s.agent.state === 'approach') {
    s.braking = true
    s.brakeTime = 0
    for (let i = 0; i < anim.states.length; i++) {
      const st = anim.states[i]
      if (st.clip === 'Flap') {
        st.playing = true
        st.loop = true
        st.shouldReset = true
        st.speed = 1.2
      }
    }
  } else {
    s.braking = false
  }
}

function updateClipFade(s: GullSlot, dt: number): void {
  if ((!s.fading && !s.braking) || !s.visible) return
  s.fadeTime += dt
  if (s.braking) s.brakeTime += dt
  s.fadeAccum += dt
  if (s.braking && (s.agent.state !== 'approach' || s.brakeTime >= 1.3)) {
    // Finish the braking contribution on touchdown without a hard cut.
    s.braking = false
    const current = Animator.getOrNull(s.entity)
    if (current) {
      for (let i = 0; i < current.states.length; i++) s.fadeFrom[i] = current.states[i].weight ?? 0
    }
    s.fading = true
    s.fadeTime = 0
    s.fadeDuration = 0.25
    s.fadeTarget = s.activeClip === 'Land' ? s.fadeTarget : s.activeClip
  }
  if (s.fadeAccum + 1e-6 < 0.05) return
  s.fadeAccum = 0

  const anim = Animator.getMutableOrNull(s.entity)
  if (!anim) return
  const u = s.fading ? Math.min(1, s.fadeTime / s.fadeDuration) : 1
  const blend = u * u * (3 - 2 * u)
  let flap = 0
  if (s.braking) {
    // Two short braking beats; Land remains the landing animation.
    const phase = Math.min(1, s.brakeTime / 1.3)
    const wave = Math.sin(Math.PI * 2 * phase)
    flap = 0.55 * wave * wave * Math.min(1, s.brakeTime / 0.15)
  }
  let sum = 0
  for (let i = 0; i < anim.states.length; i++) {
    const st = anim.states[i]
    const base = s.fading
      ? s.fadeFrom[i] * (1 - blend) + (st.clip === s.fadeTarget ? blend : 0)
      : st.clip === s.fadeTarget ? 1 : 0
    const w = base * (1 - flap) + (st.clip === 'Flap' ? flap : 0)
    st.weight = w
    sum += w
  }
  if (sum <= 0.0001) {
    for (let i = 0; i < anim.states.length; i++) {
      anim.states[i].weight = anim.states[i].clip === s.fadeTarget ? 1 : 0
    }
  } else if (Math.abs(sum - 1) > 0.001) {
    for (let i = 0; i < anim.states.length; i++) anim.states[i].weight = (anim.states[i].weight ?? 0) / sum
  }

  if (u >= 1) {
    s.fading = false
    for (let i = 0; i < anim.states.length; i++) {
      const st = anim.states[i]
      if (st.clip !== s.fadeTarget && !(s.braking && st.clip === 'Flap')) {
        st.playing = false
        st.weight = 0
      }
      if (st.clip === 'Flap' && !s.braking) st.speed = s.agent.beat
    }
  }
}

function flightClear(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx)
  const z0 = Math.min(az, bz), z1 = Math.max(az, bz)
  const query = ++blockerQuery
  for (let cx = Math.floor(x0 / 64); cx <= Math.floor(x1 / 64); cx++) {
    for (let cz = Math.floor(z0 / 64); cz <= Math.floor(z1 / 64); cz++) {
      const bucket = blockers.get(blockerKey(cx, cz))
      if (!bucket) continue
      for (let i = 0; i < bucket.length; i++) {
        const b = bucket[i]
        if (b.seen === query) continue
        b.seen = query
        const hit = blockerHits(b, ax, ay, az, bx, by, bz) ||
          blockerHits(b, ax, ay + 0.55, az, bx, by + 0.55, bz)
        if (!hit) continue
        const model = GltfContainer.getOrNull(b.entity)
        if (b.box) {
          if (MeshRenderer.getOrNull(b.entity) && renderedVisible(b.entity, false)) return false
        } else if (model && model.src === b.src && renderedVisible(b.entity, false)) {
          return false
        }
      }
    }
  }
  return true
}

function pauseAllClips(entity: Entity, slot?: GullSlot): void {
  if (slot) {
    slot.fading = false
    slot.braking = false
  }
  const anim = Animator.getMutableOrNull(entity)
  if (!anim) return
  for (let i = 0; i < anim.states.length; i++) {
    anim.states[i].playing = false
  }
}

function ensureSystem(): void {
  if (systemRegistered) return
  systemRegistered = true
  engine.addSystem(seagullAndWindSystem)
}

export interface SeagullRenderSlot {
  root: Entity
  ents: readonly Entity[]
  poolSurfaces: readonly SeagullPool[]
  day: { w: readonly number[] }
  /** Ready-made solids to fly around; without them they are made from ents. */
  solids?: Solids
}

interface SurfaceBlocker {
  entity: Entity
  src: string
  arch: ArchInstance
  seen: number
  box: boolean
}
let renderSlot: SeagullRenderSlot | null = null
let renderCursor = 0
let blockers: Map<number, SurfaceBlocker[]> = new Map()
let blockerQuery = 0
let notifiedWater = 0
let unsubscribeWater: (() => void) | null = null
let liveWaterSeen = false

function blockerKey(x: number, z: number): number {
  return ((x + 4096) << 14) ^ (z + 4096)
}

/** Check the actual entity chain; inactive acts are parked far below the scene. */
function renderedVisible(e: Entity, requireLoaded: boolean): boolean {
  if (!renderSlot) return false
  let cur: Entity = e
  let visibilityDecided = false
  for (let depth = 0; depth < 16; depth++) {
    const t = Transform.getOrNull(cur)
    if (!t) return false
    if (t.scale.x <= 0 || t.scale.y <= 0 || t.scale.z <= 0) return false
    if (!visibilityDecided) {
      const v = VisibilityComponent.getOrNull(cur)
      if (v) {
        if (depth === 0 || v.propagateToChildren) {
          if (v.visible === false) return false
          visibilityDecided = true
        }
      }
    }
    if (cur === renderSlot.root) {
      if (t.position.y < -1000) return false
      return true
    }
    const parent = t.parent
    if (parent === undefined || parent === engine.RootEntity) return false
    cur = parent
  }
  return false
}

function surfaceVisible(s: SeagullSurface): boolean {
  if (!renderSlot) return false
  const e = s.entity as Entity
  const g = GltfContainer.getOrNull(e)
  const t = Transform.getOrNull(e)
  if (!g || !t || g.src !== s.src) return false
  if (GltfContainerLoadingState.getOrNull(e)?.currentState !== LoadingState.FINISHED) return false
  if (t.parent !== s.parent || t.parent !== renderSlot.root) return false
  if (t.position.y !== s.oy || t.scale.x !== s.scale || t.scale.y !== s.scale || t.scale.z !== s.scale) return false
  if (Math.abs(t.rotation.x) > 0.001 || Math.abs(t.rotation.z) > 0.001 ||
      t.rotation.y !== s.qy || t.rotation.w !== s.qw) return false
  const root = Transform.getOrNull(renderSlot.root)
  if (!root || root.position.x !== 0 || root.position.y !== 0 || root.position.z !== 0) return false
  if (root.scale.x !== 1 || root.scale.y !== 1 || root.scale.z !== 1 ||
      Math.abs(root.rotation.x) > 0.001 || Math.abs(root.rotation.y) > 0.001 ||
      Math.abs(root.rotation.z) > 0.001) return false
  if (t.position.x !== s.ox || t.position.z !== s.oz) return false
  return renderedVisible(e, true)
}

/** Allocation-free segment test against a rendered architectural mesh. */
function blockerHits(b: SurfaceBlocker, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const a = b.arch
  const minX = Math.min(ax, bx), maxX = Math.max(ax, bx)
  const minY = Math.min(ay, by), maxY = Math.max(ay, by)
  const minZ = Math.min(az, bz), maxZ = Math.max(az, bz)
  if (maxX < a.lo[0] || minX > a.hi[0] || maxY < a.lo[1] || minY > a.hi[1] ||
      maxZ < a.lo[2] || minZ > a.hi[2]) return false
  if (b.box) {
    let lo = 0, hi = 1
    for (let k = 0; k < 3; k++) {
      const o = k === 0 ? ax : k === 1 ? ay : az
      const d = (k === 0 ? bx : k === 1 ? by : bz) - o
      if (Math.abs(d) < 1e-9) {
        if (o < a.lo[k] || o > a.hi[k]) return false
      } else {
        let t0 = (a.lo[k] - o) / d, t1 = (a.hi[k] - o) / d
        if (t0 > t1) { const tmp = t0; t0 = t1; t1 = tmp }
        if (t0 > lo) lo = t0
        if (t1 < hi) hi = t1
        if (lo > hi) return false
      }
    }
    return true
  }

  // Inverse quarter rotation.
  const r = a.r
  const c = r === 0 ? 1 : r === 2 ? -1 : 0
  const sn = r === 1 ? 1 : r === 3 ? -1 : 0
  const wx = (ax - a.x) / a.s, wz = (az - a.z) / a.s
  const vx = (bx - a.x) / a.s, vz = (bz - a.z) / a.s
  const ox = c * wx - sn * wz, oz = sn * wx + c * wz
  const ex = c * vx - sn * vz, ez = sn * vx + c * vz
  const oy = (ay - a.y) / a.s, ey = (by - a.y) / a.s
  const dx = ex - ox, dy = ey - oy, dz = ez - oz
  const lx = Math.min(ox, ex) - 0.001, hx = Math.max(ox, ex) + 0.001
  const ly = Math.min(oy, ey) - 0.001, hy = Math.max(oy, ey) + 0.001
  const lz = Math.min(oz, ez) - 0.001, hz = Math.max(oz, ez) + 0.001
  const tri = a.mesh.tri, boxes = a.mesh.boxes
  for (let n = 0, j = 0; n < tri.length; n += 9, j += 6) {
    if (boxes[j] > hx || boxes[j + 3] < lx || boxes[j + 1] > hy || boxes[j + 4] < ly ||
        boxes[j + 2] > hz || boxes[j + 5] < lz) continue
    const e1x = tri[n + 3] - tri[n], e1y = tri[n + 4] - tri[n + 1], e1z = tri[n + 5] - tri[n + 2]
    const e2x = tri[n + 6] - tri[n], e2y = tri[n + 7] - tri[n + 1], e2z = tri[n + 8] - tri[n + 2]
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x
    const det = e1x * px + e1y * py + e1z * pz
    if (Math.abs(det) < 1e-10) continue
    const inv = 1 / det
    const tx = ox - tri[n], ty = oy - tri[n + 1], tz = oz - tri[n + 2]
    const u = (tx * px + ty * py + tz * pz) * inv
    if (u < -1e-6 || u > 1 + 1e-6) continue
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x
    const v = (dx * qx + dy * qy + dz * qz) * inv
    if (v < -1e-6 || u + v > 1 + 1e-6) continue
    const h = (e2x * qx + e2y * qy + e2z * qz) * inv
    if (h >= 0 && h <= 1) return true
  }
  return false
}

function surfaceClear(p: PerchSpot): boolean {
  const y = p.surface.y
  const x0 = p.walkX0, x1 = p.walkX1, z0 = p.walkZ0, z1 = p.walkZ1
  const query = ++blockerQuery
  for (let cx = Math.floor((x0 - 0.4) / 64); cx <= Math.floor((x1 + 0.4) / 64); cx++) {
    for (let cz = Math.floor((z0 - 0.4) / 64); cz <= Math.floor((z1 + 0.4) / 64); cz++) {
      const bucket = blockers.get(blockerKey(cx, cz))
      if (!bucket) continue
      for (let i = 0; i < bucket.length; i++) {
        const b = bucket[i]
        if (b.seen === query) continue
        b.seen = query
        const a = b.arch
        if (a.hi[0] < x0 - 0.4 || a.lo[0] > x1 + 0.4 || a.hi[2] < z0 - 0.4 || a.lo[2] > z1 + 0.4 ||
            a.hi[1] < y + 0.08 || a.lo[1] > y + 3.5) continue
        const t = Transform.getOrNull(b.entity)
        if (!t) continue
        if (b.box) {
          if (!MeshRenderer.getOrNull(b.entity) || !renderedVisible(b.entity, false)) continue
        } else {
          const g = GltfContainer.getOrNull(b.entity)
          if (!g || g.src !== b.src || !renderedVisible(b.entity, false)) continue
        }
        for (let j = 0; j < 3; j++) {
          const sx = j === 0 ? x0 - 0.35 : j === 1 ? p.x : x1 + 0.35
          const sz = j === 0 ? z0 - 0.35 : j === 1 ? p.z : z1 + 0.35
          if (blockerHits(b, x0 - 0.35, y + 0.45, sz, x1 + 0.35, y + 0.45, sz)) return false
          if (blockerHits(b, sx, y + 0.45, z0 - 0.35, sx, y + 0.45, z1 + 0.35)) return false
          for (let k = 0; k < 3; k++) {
            const zz = k === 0 ? z0 - 0.35 : k === 1 ? p.z : z1 + 0.35
            if (blockerHits(b, sx, y + 0.08, zz, sx, y + 3.5, zz)) return false
          }
        }
        // A closed solid can also surround the walking area without crossing these samples.
        if (b.box) {
          if (p.x >= a.lo[0] && p.x <= a.hi[0] && p.z >= a.lo[2] && p.z <= a.hi[2]) return false
        } else if (archInside(a, [p.x, y + 0.45, p.z])) return false
      }
    }
  }
  return true
}

function addBlocker(e: Entity, src: string, arch: ArchInstance, box: boolean): void {
  const b: SurfaceBlocker = { entity: e, src, arch, seen: 0, box }
  for (let x = Math.floor(arch.lo[0] / 64); x <= Math.floor(arch.hi[0] / 64); x++) {
    for (let z = Math.floor(arch.lo[2] / 64); z <= Math.floor(arch.hi[2] / 64); z++) {
      const k = blockerKey(x, z)
      let bucket = blockers.get(k)
      if (!bucket) { bucket = []; blockers.set(k, bucket) }
      bucket.push(b)
    }
  }
}

function discoverRenderedTiles(limit: number): void {
  if (!world || !renderSlot) return
  const ents = renderSlot.ents
  const end = Math.min(ents.length, renderCursor + limit)
  for (; renderCursor < end; renderCursor++) {
    const e = ents[renderCursor]
    const t = Transform.getOrNull(e)
    if (!t || t.parent !== renderSlot.root) continue
    const g = GltfContainer.getOrNull(e)
    if (!g) continue
    const src = g.src
    const architectural = src.indexOf('assets/models/tiles') === 0 ||
      src.indexOf('assets/models/infill/') === 0 ||
      src.indexOf('assets/models/archinfill/') === 0 ||
      src.indexOf('assets/models/pinkzone/') === 0
    if (!architectural) continue
    const q = t.rotation
    const yaw = 2 * Math.atan2(q.y, q.w) * 180 / Math.PI
    // Register late-revealed tiles too; visibility and water are checked dynamically.
    if (isSeagullTileModel(src) && Math.abs(q.x) <= 0.001 && Math.abs(q.z) <= 0.001 &&
        t.scale.x > 0 && t.scale.x === t.scale.y && t.scale.x === t.scale.z) {
      addTilePerches(world, src, t.position.x, t.position.y, t.position.z,
        t.scale.x, q.y, q.w, e, t.parent)
    }
    if (src.indexOf('assets/models/infill/') === 0) addGullRoof(world, src, t.position.x, t.position.y, t.position.z, t.scale.x, q.y, q.w, e, t.parent)
    if (!renderSlot.solids) addGullSolids(world, src, t.position.x, t.position.y, t.position.z, yaw, t.scale.x)
    const arch = archInstance(src, t.position.x, t.position.y, t.position.z, yaw, t.scale.x)
    if (arch) addBlocker(e, src, arch, false)
  }
}

function syncLiveWater(): void {
  if (!world) return
  let y = notifiedWater
  if (CONFIG.water.enabled) {
    const live = getWaterLevel()
    const base = getBaseWaterLevel()
    if (Math.abs(live - CONFIG.water.y) > 0.0001 || Math.abs(base - CONFIG.water.y) > 0.0001) {
      liveWaterSeen = true
    }
    if (liveWaterSeen && Number.isFinite(live)) {
      y = live
      // Leave tiles before rising water reaches them; wait for draining water to fall.
      const waters = renderSlot ? renderSlot.day.w : undefined
      const target = waters ? waters[getWaterDrainStage()] : undefined
      if (typeof target === 'number' && Number.isFinite(target) && target > y) y = target
    } else if (Number.isFinite(live) && live > y) {
      y = live
    }
  }
  world.waterY = y
}

function refreshSupport(): void {
  if (!world) return
  syncLiveWater()
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]
    const g = s.agent
    const changed = enforceGullSupport(world, g)
    if (changed) {
      if (s.visible) {
        // Keep the current rendered pose and start climbing from it.
        s.bx = s.rx; s.by = s.ry; s.bz = s.rz
        s.mvx = g.vx; s.mvy = g.vy; s.mvz = g.vz
        s.ox = 0; s.oy = 0; s.oz = 0
        s.renderAge = 0
        s.renderGrounded = false
        s.renderPerch = g.perchIdx
        s.renderDuration = 0.15
        s.renderLimit = 0.25
      } else {
        resetGullRender(s)
        const t = Transform.getMutableOrNull(s.entity)
        if (t) {
          t.position.x = g.x
          t.position.y = g.y
          t.position.z = g.z
        }
      }
      s.sampleX = g.x; s.sampleY = g.y; s.sampleZ = g.z
      s.renderLanding = false
      if (s.visible) {
        crossfadeClip(s, g.clip)
        s.activeClip = g.clip
      }
    }
  }
}

// ── Proximity-triggered seagull calls and global wind ambience ──────────────────────
const AUDIO_INTERVAL = 0.2
const GULL_EMITTER_LIMIT = 4

interface GullEmitter {
  bird: number
  entity: Entity | null
  elapsed: number
  leaving: boolean
  fade: number
}

const gullEmitters: GullEmitter[] = [0, 1, 2, 3].map(() => ({ bird: -1, entity: null, elapsed: 0, leaving: false, fade: 1 }))
let activeGullEmitters = 0
let gullAudioAccum = AUDIO_INTERVAL
let gullStartCooldown = 0
const GULL_STOP_MARGIN = 5
const GULL_FADE_SECONDS = 0.4
// The 17.58 s recording ends quietly; replay it after a short pause if still nearby.
const GULL_REPEAT_SECONDS = 20
const GULL_STAGGER_SECONDS = 2
let windAudioEntity: Entity | null = null
let windAudioAccum = AUDIO_INTERVAL
let windAudioVolume = 0
let windAudioPitch = 1
const WIND_AUDIO_MIX: WindAudioMix = { volume: 0, pitch: 1 }

function audioUnit(v: number): number {
  return v > 0 ? (v < 1 ? v : 1) : 0
}

function gullShown(s: GullSlot): boolean {
  if (!s.visible) return false
  let cur = s.entity
  let visibilityDecided = false
  for (let depth = 0; depth < 16; depth++) {
    const t = Transform.getOrNull(cur)
    if (!t || t.scale.x <= 0 || t.scale.y <= 0 || t.scale.z <= 0) return false
    if (!visibilityDecided) {
      const v = VisibilityComponent.getOrNull(cur)
      if (v && (depth === 0 || v.propagateToChildren)) {
        if (!v.visible) return false
        visibilityDecided = true
      }
    }
    const parent = t.parent
    if (parent === undefined || parent === engine.RootEntity) return true
    cur = parent
  }
  return false
}

function gullActShown(): boolean {
  if (!world) return false
  if (!renderSlot) return true
  let cur = renderSlot.root
  for (let depth = 0; depth < 16; depth++) {
    const t = Transform.getOrNull(cur)
    if (!t || t.position.y < -1000 || t.scale.x <= 0 || t.scale.y <= 0 || t.scale.z <= 0) return false
    const v = VisibilityComponent.getOrNull(cur)
    if (v && !v.visible && v.propagateToChildren) return false
    const parent = t.parent
    if (parent === undefined || parent === engine.RootEntity) return true
    cur = parent
  }
  return false
}

function stopGullEmitter(e: GullEmitter): void {
  if (e.bird < 0) return
  const entity = e.entity
  if (entity !== null && AudioSource.has(entity)) AudioSource.deleteFrom(entity)
  const s = slots[e.bird]
  if (s) s.emitting = false
  e.bird = -1
  e.entity = null
  activeGullEmitters--
}

function stopAllGullAudio(): void {
  if (activeGullEmitters === 0) return
  for (let k = 0; k < gullEmitters.length; k++) stopGullEmitter(gullEmitters[k])
}

function gullAudioVolume(distance: number, radius: number): number {
  const c = CONFIG.seagulls.sound
  if (distance <= radius) return audioUnit(c.volume)
  const u = audioUnit(1 - (distance - radius) / GULL_STOP_MARGIN)
  // Keep some volume at the outer boundary so the final fade is continuous.
  return audioUnit(c.volume) * (0.25 + 0.75 * u * u * (3 - 2 * u))
}

function setGullVolume(e: GullEmitter, volume: number): void {
  if (e.entity === null) return
  const a = AudioSource.getOrNull(e.entity)
  if (a && (Math.abs((a.volume ?? 0) - volume) >= 0.02 || (volume === 0 && a.volume !== 0))) {
    AudioSource.getMutable(e.entity).volume = volume
  }
}

function playGullCall(e: GullEmitter, distance: number, radius: number): void {
  if (e.entity === null) return
  const c = CONFIG.seagulls.sound
  const volume = gullAudioVolume(distance, radius)
  // Start from the beginning with the same fields as the working ocean ambience.
  if (AudioSource.has(e.entity)) AudioSource.deleteFrom(e.entity)
  AudioSource.create(e.entity, {
    audioClipUrl: c.src,
    playing: true,
    loop: false,
    volume,
    global: c.global,
  })
  e.elapsed = 0
  const p = slots[e.bird] ? slots[e.bird].agent : null
  // Temporary diagnostic for checking seagull audio in the live preview.
  console.log('[Seagull audio] start gull ' + (p ? p.id : e.bird) + ' at ' + distance.toFixed(1) +
    ' m (trigger ' + radius.toFixed(1) + ' m), volume ' + volume.toFixed(2) + ', ' +
    (c.global ? 'global' : 'spatial') + ', emitters ' + activeGullEmitters)
}

function updateGullAudio(dt: number, px: number, py: number, pz: number, hasPlayer: boolean, force: boolean): void {
  const cfg = CONFIG.seagulls
  const c = cfg.sound
  const requested = Math.floor(c.maxEmitters)
  const limit = requested > 0 ? Math.min(GULL_EMITTER_LIMIT, requested) : 0
  const radius = Math.min(c.triggerRadius, cfg.cullDistance)
  if (!cfg.enabled || !c.enabled || !hasPlayer || !world || limit === 0 || c.volume <= 0 || !(radius > 0)) {
    stopAllGullAudio()
    gullAudioAccum = AUDIO_INTERVAL
    gullStartCooldown = 0
    return
  }
  const step = dt > 0 ? dt : 0
  const stopRadius = radius + GULL_STOP_MARGIN
  gullStartCooldown = Math.max(0, gullStartCooldown - step)

  if (activeGullEmitters > 0) {
    if (!gullActShown()) {
      stopAllGullAudio()
      gullAudioAccum = AUDIO_INTERVAL
      gullStartCooldown = 0
      return
    }
    for (let k = 0; k < gullEmitters.length; k++) {
      const e = gullEmitters[k]
      if (e.bird < 0) continue
      const s = slots[e.bird]
      if (!s || s.entity !== e.entity || k >= limit || !gullShown(s) || !AudioSource.has(s.entity)) {
        stopGullEmitter(e)
        gullAudioAccum = AUDIO_INTERVAL
        continue
      }
      const dx = s.agent.x - px, dy = s.agent.y - py, dz = s.agent.z - pz
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 > stopRadius * stopRadius) {
        if (force || d2 >= cfg.cullDistance * cfg.cullDistance) {
          stopGullEmitter(e)
          gullAudioAccum = AUDIO_INTERVAL
          continue
        }
        if (!e.leaving) {
          e.leaving = true
          e.fade = 1
        }
      } else if (e.leaving && d2 <= radius * radius) {
        e.leaving = false
        e.fade = 1
      }

      e.elapsed += step
      if (e.leaving) {
        e.fade -= step / GULL_FADE_SECONDS
        if (e.fade <= 0) {
          stopGullEmitter(e)
          gullAudioAccum = AUDIO_INTERVAL
          continue
        }
      }
      const distance = Math.sqrt(d2)
      setGullVolume(e, gullAudioVolume(distance, radius) * (e.leaving ? e.fade : 1))

      if (!e.leaving && e.elapsed >= GULL_REPEAT_SECONDS) {
        if (distance <= radius) playGullCall(e, distance, radius)
        else stopGullEmitter(e)
      }
    }
    if (activeGullEmitters === 0 && gullStartCooldown > 0) {
      // The player has left the previous gull; allow another approach to start promptly.
      gullStartCooldown = 0
    }
  }

  gullAudioAccum += step
  if (!force && gullAudioAccum + 1e-6 < AUDIO_INTERVAL) return
  gullAudioAccum = 0
  if (!gullActShown()) {
    stopAllGullAudio()
    return
  }
  if (activeGullEmitters >= limit) return
  if (activeGullEmitters > 0 && gullStartCooldown > 1e-6) return

  // Trigger the nearest visible gull. For a cluster, further calls are staggered.
  let best = -1
  let bestD2 = Infinity
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]
    if (s.emitting) continue
    const g = s.agent
    const dx = g.x - px, dy = g.y - py, dz = g.z - pz
    const d2 = dx * dx + dy * dy + dz * dz
    if (d2 <= radius * radius && d2 < bestD2 && Transform.has(s.entity) && gullShown(s)) {
      best = i
      bestD2 = d2
    }
  }
  if (best < 0) return
  let k = 0
  while (k < limit && gullEmitters[k].bird >= 0) k++
  if (k >= limit) return
  const e = gullEmitters[k]
  const s = slots[best]
  e.bird = best
  e.entity = s.entity
  e.elapsed = 0
  e.leaving = false
  e.fade = 1
  s.emitting = true
  activeGullEmitters++
  gullStartCooldown = GULL_STAGGER_SECONDS
  playGullCall(e, Math.sqrt(bestD2), radius)
}

function removeWindAudio(): void {
  if (windAudioEntity !== null) engine.removeEntity(windAudioEntity)
  windAudioEntity = null
  windAudioVolume = 0
  windAudioPitch = 1
  windAudioAccum = AUDIO_INTERVAL
}

function updateWindAudio(dt: number, py: number, hasPlayer: boolean): void {
  if (!hasPlayer) return
  windAudioAccum += dt > 0 ? dt : 0
  if (windAudioAccum + 1e-6 < AUDIO_INTERVAL) return
  const elapsed = windAudioAccum
  windAudioAccum = 0

  const c = CONFIG.wind.sound
  if (!CONFIG.wind.enabled || !c.enabled || c.maxVolume <= 0) {
    if (windAudioEntity !== null) removeWindAudio()
    return
  }
  sampleWindAudio(py, WIND_AUDIO_MIX)
  if (windAudioEntity === null) {
    windAudioEntity = engine.addEntity()
    Transform.create(windAudioEntity, { parent: engine.CameraEntity })
    windAudioVolume = 0
    windAudioPitch = WIND_AUDIO_MIX.pitch
    AudioSource.create(windAudioEntity, {
      audioClipUrl: c.src,
      playing: true,
      loop: true,
      volume: 0,
      pitch: windAudioPitch,
      global: true,
    })
  }

  const blend = 1 - Math.exp(-elapsed / 0.65)
  windAudioVolume += (WIND_AUDIO_MIX.volume - windAudioVolume) * blend
  const cap = audioUnit(c.maxVolume)
  if (windAudioVolume > cap) windAudioVolume = cap
  windAudioPitch += (WIND_AUDIO_MIX.pitch - windAudioPitch) * blend

  const a = AudioSource.getOrNull(windAudioEntity)
  if (!a) return
  const volumeDelta = Math.abs((a.volume ?? 0) - windAudioVolume)
  const pitchDelta = Math.abs((a.pitch ?? 1) - windAudioPitch)
  const writeVolume = volumeDelta >= 0.002 || ((a.volume ?? 0) > cap) ||
    (windAudioVolume === 0 && a.volume !== 0)
  const writePitch = pitchDelta >= 0.003
  if (writeVolume || writePitch) {
    const m = AudioSource.getMutable(windAudioEntity)
    // No currentTime is stored on the wind loop, so adjustments never restart it.
    if (writeVolume) m.volume = windAudioVolume
    if (writePitch) m.pitch = windAudioPitch
  }
}

/** Everyone the gulls keep away from, as x, y, z: this player first, then the other players in view. */
const people: number[] = []
let peopleAge = 1
let inView: (address: string) => boolean = () => true
/** Which other players the gulls can see (the seed maze leaves out those in other seeds). */
export function setGullCrowd(seen: (address: string) => boolean): void { inView = seen }
function lookForPeople(dt: number, x: number, y: number, z: number, hasPlayer: boolean): void {
  peopleAge += dt
  if (peopleAge > 0.25) {
    peopleAge = 0
    people.length = hasPlayer ? 3 : 0
    for (const [e, id, t] of engine.getEntitiesWith(PlayerIdentityData, Transform)) {
      if (e !== engine.PlayerEntity && inView(id.address)) people.push(t.position.x, t.position.y, t.position.z)
    }
  }
  if (hasPlayer) { people[0] = x; people[1] = y; people[2] = z }
}
/** Offset in people of whoever is nearest to this bird, or -1. */
function nearestPerson(g: GullAgent): number {
  let best = -1, least = Infinity
  for (let i = 0; i < people.length; i += 3) {
    const dx = g.x - people[i], dy = g.y - people[i + 1], dz = g.z - people[i + 2], d = dx * dx + dy * dy + dz * dz
    if (d < least) { least = d; best = i }
  }
  return best
}
function think(g: GullAgent, dt: number): void {
  const i = nearestPerson(g)
  if (world) stepGull(world, g, dt, i < 0 ? 0 : people[i], i < 0 ? 0 : people[i + 1], i < 0 ? 0 : people[i + 2], i >= 0)
}

function seagullAndWindSystem(dt: number): void {
  stepWind(dt)

  const pt = Transform.getOrNull(engine.PlayerEntity)
  const hasPlayer = !!pt
  const px = pt ? pt.position.x : 0
  const py = pt ? pt.position.y : 0
  const pz = pt ? pt.position.z : 0

  // 1. Throttled brain updates, with separate smooth rendering every frame
  const cfg = CONFIG.seagulls
  if (cfg.enabled && world && slots.length > 0) {
    discoverRenderedTiles(48)
    refreshSupport()
    lookForPeople(dt, px, py, pz, hasPlayer)
    stepFlocks(world, Math.min(0.2, dt > 0 ? dt : 0), people)
    const nearDistSq = cfg.nearDistance * cfg.nearDistance
    const cullDistSq = cfg.cullDistance * cfg.cullDistance
    const nearInterval = 1 / Math.max(1, cfg.nearUpdateHz)
    const farInterval = 1 / Math.max(1, cfg.farUpdateHz)
    const frameDt = dt > 0 ? dt : 0
    const nearTurn = 1 - Math.exp(-frameDt * 14)
    const farTurn = 1 - Math.exp(-frameDt * 9)
    let animChanges = 0

    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]
      const g = s.agent
      const dx = g.x - px
      const dy = g.y - py
      const dz = g.z - pz
      const distSq = hasPlayer ? dx * dx + dy * dy + dz * dz : 0

      if (hasPlayer && distSq >= cullDistSq) {
        if (s.visible) {
          endGullTween(s)
          s.visible = false
          const tr = Transform.getMutableOrNull(s.entity)
          if (tr) { tr.scale.x = 0; tr.scale.y = 0; tr.scale.z = 0 }
          pauseAllClips(s.entity, s)
        }
        // Out of sight they keep up with their group, only in coarser steps.
        s.accumDt += dt
        if (s.accumDt >= 0.2) {
          think(g, 0.2)
          const tr = Transform.getMutableOrNull(s.entity)
          if (tr) {
            tr.position.x = g.x
            tr.position.y = g.y
            tr.position.z = g.z
          }
          s.accumDt = 0
        }
        continue
      }

      const near = distSq <= nearDistSq
      const interval = near ? nearInterval : farInterval
      const reappeared = !s.visible
      if (reappeared) {
        s.visible = true
        resetGullRender(s)
        s.accumDt = interval
        applyClip(s.entity, g.clip, s)
        s.activeClip = g.clip
        animChanges++
      } else if (g.x !== s.sampleX || g.y !== s.sampleY || g.z !== s.sampleZ) {
        resetGullRender(s)
      }

      const tweened = !reappeared && tweenGull(s, frameDt, distSq, hasPlayer)
      if (!reappeared && !tweened) evaluateGullRender(s, frameDt)

      s.accumDt += dt
      if (!tweened && s.accumDt + 1e-6 >= interval) {
        // Preserve fractional remainder so the brain keeps its configured rate.
        const stepDt = reappeared ? interval : s.accumDt
        s.accumDt = 0

        const beforeX = g.x, beforeY = g.y, beforeZ = g.z
        const wasGrounded = isGroundedGull(g)
        const beforePerch = g.perchIdx
        think(g, stepDt)
        beginGullRender(s, beforeX, beforeY, beforeZ, wasGrounded, beforePerch, stepDt, interval)

        // Grounded walking uses the fraction of the new interval that this frame covers.
        if (s.renderGrounded && wasGrounded && !reappeared &&
            (s.mvx !== 0 || s.mvz !== 0)) {
          evaluateGullRender(s, Math.min(frameDt, s.renderDuration * 0.5))
        }
      }

      if (!reappeared && !tweened) {
        // Keep rotations continuous; landing rotations respond a little faster to the planned curve.
        smoothGullRotation(s, s.renderLanding ? nearTurn : near ? nearTurn : farTurn)
      }
      if (!reappeared) updateClipFade(s, frameDt)
      const rdx = g.x - px, rdy = g.y - py, rdz = g.z - pz
      if (!tweened) writeGullRender(s, hasPlayer ? rdx * rdx + rdy * rdy + rdz * rdz : 0, hasPlayer)

      if (g.clip !== s.activeClip && (g.urgentAnim || animChanges < cfg.maxAnimChangesPerTick)) {
        crossfadeClip(s, g.clip)
        s.activeClip = g.clip
        animChanges++
      }
    }
  }

  updateGullAudio(dt, px, py, pz, hasPlayer, false)
  updateWindAudio(dt, py, hasPlayer)

  // 2. Cheap wind sway on nearby hanging moss drapes (drape-a / drape-b)
  const wcfg = CONFIG.wind
  if (wcfg.enabled && wcfg.mossSwayEnabled && mossSlots.length > 0 && hasPlayer) {
    const mossInterval = 1 / Math.max(1, wcfg.mossSwayHz)
    mossAccumDt += dt
    if (mossAccumDt >= mossInterval) {
      mossAccumDt = 0
      const radSq = wcfg.mossSwayRadius * wcfg.mossSwayRadius
      const maxDegRad = (wcfg.mossSwayMaxDeg * Math.PI) / 180
      const wind = sampleWind(py, WIND_SCRATCH)
      const nowPhase = wind.angleRad * 2 + getWindTime()
      let touched = 0
      const total = mossSlots.length
      for (let k = 0; k < total && touched < wcfg.mossSwayMaxPerTick; k++) {
        const idx = (mossCursor + k) % total
        const m = mossSlots[idx]
        const dx = m.x - px
        const dy = m.y - py
        const dz = m.z - pz
        if (dx * dx + dy * dy + dz * dz > radSq) continue
        const tr = Transform.getMutableOrNull(m.entity)
        if (!tr) continue
        const sway =
          Math.sin(nowPhase * (1.35 + 0.35 * wind.gust) + m.phase) *
          maxDegRad *
          (0.35 + 0.65 * wind.strength) *
          m.ampScale
        const hs = sway * 0.5
        // Gentle local X pendulum tilt (drapes hang along -Y from the top lip)
        Q_TMP.x = Math.sin(hs); Q_TMP.y = 0; Q_TMP.z = 0; Q_TMP.w = Math.cos(hs)
        Q_YAW.x = m.baseQx; Q_YAW.y = m.baseQy; Q_YAW.z = m.baseQz; Q_YAW.w = m.baseQw
        quatMulInto(Q_YAW, Q_TMP, Q_OUT)
        tr.rotation.x = Q_OUT.x
        tr.rotation.y = Q_OUT.y
        tr.rotation.z = Q_OUT.z
        tr.rotation.w = Q_OUT.w
        touched++
      }
      mossCursor = (mossCursor + wcfg.mossSwayMaxPerTick) % total
    }
  }
}

/** Register a single hanging moss entity as it streams in during progressive spawn. */
export function registerWindMossEntity(e: Entity, model: string): void {
  if (model !== 'drape-a' && model !== 'drape-b') return
  const tr = Transform.getOrNull(e)
  if (!tr) return
  const i = mossSlots.length
  mossSlots.push({
    entity: e,
    x: tr.position.x,
    y: tr.position.y,
    z: tr.position.z,
    baseQx: tr.rotation.x,
    baseQy: tr.rotation.y,
    baseQz: tr.rotation.z,
    baseQw: tr.rotation.w,
    phase: (i * 1.6180339) % (Math.PI * 2),
    ampScale: model === 'drape-b' ? 1.15 : 0.9,
  })
}

/** Register active slot's hanging moss entities for cheap wind sway. */
export function setWindMossEntities(ents: Array<{ e: Entity; model: string }>): void {
  mossSlots = []
  mossCursor = 0
  for (let i = 0; i < ents.length; i++) {
    const item = ents[i]
    if (item.model !== 'drape-a' && item.model !== 'drape-b') continue
    const tr = Transform.getOrNull(item.e)
    if (!tr) continue
    mossSlots.push({
      entity: item.e,
      x: tr.position.x,
      y: tr.position.y,
      z: tr.position.z,
      baseQx: tr.rotation.x,
      baseQy: tr.rotation.y,
      baseQz: tr.rotation.z,
      baseQw: tr.rotation.w,
      phase: (i * 1.6180339) % (Math.PI * 2),
      ampScale: item.model === 'drape-b' ? 1.15 : 0.9,
    })
  }
}

/** Build the seagull flock and wind state for the active level slot. */
export function buildSeagulls(
  plan: SeagullPlanLike,
  city: CityPlan,
  seed: number,
  waterY: number,
  revealMinY: number,
  mossEnts?: Array<{ e: Entity; model: string }>,
  rendered?: SeagullRenderSlot
): void {
  clearSeagulls(true)
  setWindSeed(seed)
  ensureSystem()

  if (mossEnts) setWindMossEntities(mossEnts)
  if (!CONFIG.seagulls.enabled || CONFIG.seagulls.flockSize <= 0) return

  world = extractSeagullWorld(
    {
      tiles: plan.tiles ?? [],
      cityTiles: city?.tiles ?? [],
      walls: city?.walls ?? [],
      roofs: city?.roofs ?? [],
      cellSize: CELL,
      tileScale: TILE_SCALE,
      mazeOrigin: MAZE_ORIGIN,
      rotOffset: ROT_OFFSET,
      pools: rendered ? rendered.poolSurfaces.map(p => ({ x: p.x, z: p.z, sx: p.sx, sz: p.sz, y: p.y })) : [],
      renderedOnly: true,
      ownSolids: !!rendered,
    },
    waterY,
    revealMinY
  )
  renderSlot = rendered ?? null
  if (rendered?.solids) { world.obstacles = rendered.solids.obstacles; world.grid = rendered.solids.grid; world.maxY = Math.max(world.maxY, rendered.solids.maxY) }
  renderCursor = 0
  blockers = new Map()
  world.surfaceVisible = surfaceVisible
  world.surfaceClear = surfaceClear
  world.flightClear = flightClear
  notifiedWater = waterY
  const waters = rendered ? rendered.day.w : plan.stageWaters
  if (waters) {
    unsubscribeWater = onWaterDrainStage((stage) => {
      if (!world) return
      const y = waters[Math.max(0, Math.min(stage, waters.length - 1))]
      if (typeof y === 'number' && Number.isFinite(y)) {
        notifiedWater = y
        refreshSupport()
      }
    })
  }
  syncLiveWater()
  discoverRenderedTiles(Infinity)

  const at = Transform.getOrNull(engine.PlayerEntity)?.position
  const flock = createFlock(world, seed, CONFIG.seagulls.flockSize, at)
  const src = CONFIG.seagulls.src

  for (let i = 0; i < flock.length; i++) {
    const g = flock[i]
    const entity = spareGulls.pop() ?? engine.addEntity()
    if (Tween.has(entity)) Tween.deleteFrom(entity)
    setEulerYXZInto(g.yaw, g.pitch, g.bank, Q_OUT)
    Transform.createOrReplace(entity, {
      position: Vector3.create(g.x, g.y, g.z),
      rotation: Quaternion.create(Q_OUT.x, Q_OUT.y, Q_OUT.z, Q_OUT.w),
      scale: Vector3.create(g.scale, g.scale, g.scale),
    })
    if (!GltfContainer.has(entity)) GltfContainer.create(entity, {
      src,
      visibleMeshesCollisionMask: 0,
      invisibleMeshesCollisionMask: 0,
    })
    Animator.createOrReplace(entity, {
      states: ALL_CLIPS.map(clip => ({
        clip,
        playing: clip === g.clip,
        loop: LOOPING_CLIPS[clip],
        weight: clip === g.clip ? 1 : 0,
        speed: clip === 'Flap' ? g.beat : 1.0,
      })),
    })
    slots.push({
      entity,
      agent: g,
      activeClip: g.clip,
      visible: true,
      // Stagger initial update timers evenly across the flock
      accumDt: (i / Math.max(1, flock.length)) * 0.05,
      rx: g.x, ry: g.y, rz: g.z,
      bx: g.x, by: g.y, bz: g.z,
      sampleX: g.x, sampleY: g.y, sampleZ: g.z,
      mvx: 0, mvy: 0, mvz: 0,
      ox: 0, oy: 0, oz: 0,
      rYaw: g.yaw, rPitch: g.pitch, rBank: g.bank,
      renderAge: 0, renderDuration: 0.1, renderLimit: 0.25,
      renderGrounded: isGroundedGull(g), renderPerch: g.perchIdx,
      renderLanding: false,
      fading: false, fadeTime: 0, fadeDuration: 0.3, fadeAccum: 0,
      fadeFrom: ALL_CLIPS.map(() => 0), fadeTarget: g.clip,
      braking: false, brakeTime: 0,
      emitting: false, audioWanted: false, audioDistance: Infinity,
      tweenAge: 0, tweenStep: 0, tweenTotal: 0, tx: 0, ty: 0, tz: 0, tweenFrom: [0, 0, 0, 0], tweenTo: [0, 0, 0, 0], tweenLast: false,
    })
  }
}

/** Update live water height / reveal floor on drain stage changes. */
export function revealSeagullsDownTo(waterY: number, revealMinY: number): void {
  if (!world) return
  notifiedWater = waterY
  world.revealMinY = revealMinY
  refreshSupport()
}

/** Refresh culling visibility immediately after a player teleport or state swap. */
export function syncSeagullsForTeleport(px: number, py: number, pz: number): void {
  if (!world) return
  refreshSupport()
  const cullDistSq = CONFIG.seagulls.cullDistance * CONFIG.seagulls.cullDistance
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]
    const g = s.agent
    endGullTween(s)
    const dx = g.x - px
    const dy = g.y - py
    const dz = g.z - pz
    const distSq = dx * dx + dy * dy + dz * dz
    const inside = distSq < cullDistSq
    if (inside !== s.visible) {
      s.visible = inside
      resetGullRender(s)
      const tr = Transform.getMutableOrNull(s.entity)
      if (tr) {
        if (inside) {
          writeGullRender(s, distSq, true)
          applyClip(s.entity, g.clip, s)
          s.activeClip = g.clip
        } else {
          tr.position.x = g.x
          tr.position.y = g.y
          tr.position.z = g.z
          tr.scale.x = 0; tr.scale.y = 0; tr.scale.z = 0
        }
      }
      if (inside && !tr) {
        applyClip(s.entity, g.clip, s)
        s.activeClip = g.clip
      }
      if (!inside) pauseAllClips(s.entity, s)
      s.accumDt = 0
    } else if (inside) {
      if (g.x !== s.sampleX || g.y !== s.sampleY || g.z !== s.sampleZ) resetGullRender(s)
      writeGullRender(s, distSq, true)
    }
  }
  updateGullAudio(0, px, py, pz, true, true)
}

/** Remove all seagull entities and detach moss wind sway references. keep: the birds stay for the next world. */
export function clearSeagulls(keep = false): void {
  stopAllGullAudio()
  gullAudioAccum = AUDIO_INTERVAL
  if (unsubscribeWater) unsubscribeWater()
  unsubscribeWater = null
  renderSlot = null
  renderCursor = 0
  blockers.clear()
  for (let i = 0; i < slots.length; i++) spareGulls.push(slots[i].entity)
  if (!keep) { for (const e of spareGulls) engine.removeEntity(e); spareGulls = [] }
  slots = []
  mossSlots = []
  world = null
  // The global wind loop intentionally continues across act swaps.
}
