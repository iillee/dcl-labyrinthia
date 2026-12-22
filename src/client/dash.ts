/**
 * dash.ts — Dash (Pixelwars "Lunge", E key / hotbar slot): local movement + feedback only.
 * Loaded dynamically from index.ts (uses ~system/RestrictedActions for the emote; never on the server).
 *
 * Movement (local player only; SDK Physics can't move other avatars): press → one HORIZONTAL impulse along the avatar's
 * facing (no lift, so gravity/grounding stay in charge), then at the end of the active window a brake impulse cancels what's
 * left of it (scaled by measured speed, so dashing into a wall doesn't bounce back). While active + recovery, jump / run / jog
 * are disabled through InputModifier (walk only = reduced control). A grounded dash also holds a small downward force so it
 * follows ramps instead of launching off them.
 * Feedback: random dash take (assets/sounds/lunge_0N.wav), upper-body 'punch' emote, glow puff, slash crescent, wind streak.
 * Dropped from Pixelwars: hit detection, knockback, teams, bots, test dummies, tile pops, network events (remote players do not
 * see the effects). Tuning lives in CONFIG.abilities.dash.
 */
import {
  engine, Entity, InputAction, InputModifier, Material, MaterialTransparencyMode, MeshRenderer, Transform, PointerEventType,
  inputSystem, Physics, Tween, EasingFunction, AvatarMask, raycastSystem, RaycastQueryType, ColliderLayer,
} from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { triggerEmote } from '~system/RestrictedActions'
import { CONFIG } from '../config'
import { dashState, registerDash, equipment } from './abilityState'
import { playDashSfx, playRecoveryClick } from './audio'
import { isCarryingKey } from '../level/keyOrb'

const D = CONFIG.abilities.dash
const TINT = { r: 0.55, g: 0.85, b: 1.0 } // no teams here: a cool blue-white
const HIDDEN = Vector3.create(0, -100, 0)

type State = 'ready' | 'active' | 'recovery'
let state: State = 'ready'
let stateLeft = 0
let dir = { x: 0, z: 1 }
let prev: { x: number; z: number } | null = null
let peakSpeed = 0, curSpeed = 0, baseSpeed = 0
const lastVel = { x: 0, z: 0 }
let stickEnt: Entity = 0 as Entity
let grounded = true

function safePhysics(what: string, fn: () => void): void {
  try { fn() } catch (err) { console.log(`[Dash] ${what} failed (Physics unsupported?):`, err) }
}

// ─── input lock: walk only while active + recovery ───────────────────
function setReducedControl(on: boolean): void {
  try {
    if (on) {
      InputModifier.createOrReplace(engine.PlayerEntity, {
        mode: InputModifier.Mode.Standard({ disableJump: true, disableRun: true, disableJog: true, disableDoubleJump: true, disableGliding: isCarryingKey() }),
      })
    } else if (InputModifier.has(engine.PlayerEntity)) {
      InputModifier.deleteFrom(engine.PlayerEntity)
    }
  } catch (err) { console.log('[Dash] input modifier failed:', err) }
}

// ─── FX ──────────────────────────────────────────────────────────────
type Fx = { ent: Entity; t: number; dur: number; life: number; from: number; to: number }
const fx: Fx[] = []
function puff(p: { x: number; y: number; z: number }, rgb: { r: number; g: number; b: number }, dur: number, from: number, to: number, alpha: number): void {
  const ent = engine.addEntity()
  Transform.create(ent, { position: Vector3.create(p.x, p.y, p.z), scale: Vector3.create(from, from, from) })
  MeshRenderer.setSphere(ent)
  Material.setPbrMaterial(ent, {
    albedoColor: Color4.create(rgb.r, rgb.g, rgb.b, alpha), emissiveColor: Color4.create(rgb.r, rgb.g, rgb.b, 1), emissiveIntensity: 4,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
  })
  fx.push({ ent, t: 0, dur, life: dur, from, to })
}

const STREAK_POOL = 24, STREAK_LIFE_MS = 280, STREAK_INTERVAL = 0.025
const STREAK_MAT = {
  albedoColor: Color4.create(0.85, 0.95, 1.0, 0.5), emissiveColor: Color4.create(0.6, 0.85, 1.0, 1),
  emissiveIntensity: 2.5, roughness: 1.0, metallic: 0.0, transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
}
const streakPool: Entity[] = []
let streakIdx = 0
const streakLive: Array<{ e: Entity; until: number }> = []
let streakAccum = 0
function spawnStreak(p: { x: number; y: number; z: number }): void {
  if (streakPool.length === 0) {
    for (let i = 0; i < STREAK_POOL; i++) {
      const e = engine.addEntity()
      Transform.create(e, { position: HIDDEN, scale: Vector3.Zero() })
      MeshRenderer.setSphere(e)
      Material.setPbrMaterial(e, STREAK_MAT)
      streakPool.push(e)
    }
  }
  const e = streakPool[streakIdx++ % STREAK_POOL]
  const s = 0.4 * (0.8 + Math.random() * 0.4)
  const t = Transform.getMutable(e)
  t.position = Vector3.create(p.x, p.y + 0.5 + Math.random() * 0.7, p.z)
  t.scale = Vector3.create(s, s, s)
  Tween.createOrReplace(e, { mode: Tween.Mode.Scale({ start: Vector3.create(s, s, s), end: Vector3.Zero() }), duration: STREAK_LIFE_MS, easingFunction: EasingFunction.EF_EASEINQUAD })
  streakLive.push({ e, until: Date.now() + STREAK_LIFE_MS + 50 })
}

// Slash crescent (assets/images/lunge_slash.png): flat white arc ahead of the avatar, held then shrunk + faded.
const SLASH_TEX = 'assets/images/lunge_slash.png'
const SLASH_W = 3.0, SLASH_H = 1.15, SLASH_FWD = 0.3 + 1.4 - 1.5, SLASH_ALPHA = 0.92, SLASH_GROW_S = 0.1, SLASH_HOLD_S = 0.18, SLASH_FADE_S = 0.18
let slashEnt: Entity = 0 as Entity
let slashT = -1
let slashAlpha = -1
function setSlashMat(alpha: number): void {
  Material.setPbrMaterial(slashEnt, {
    texture: Material.Texture.Common({ src: SLASH_TEX }), emissiveTexture: Material.Texture.Common({ src: SLASH_TEX }),
    albedoColor: Color4.create(TINT.r, TINT.g, TINT.b, alpha), emissiveColor: Color4.create(TINT.r, TINT.g, TINT.b, 1), emissiveIntensity: 3.4,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false,
  })
  slashAlpha = alpha
}
function placeSlash(p: { x: number; y: number; z: number }, k: number): void {
  const tr = Transform.getMutable(slashEnt)
  const yaw = Math.atan2(dir.x, dir.z) * 180 / Math.PI
  tr.position = Vector3.create(p.x + dir.x * SLASH_FWD, p.y + SLASH_H, p.z + dir.z * SLASH_FWD)
  tr.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, yaw, 0), Quaternion.fromEulerDegrees(90, 0, 0))
  tr.scale = Vector3.create(SLASH_W * k, SLASH_W * k, 1)
}
function tickSlash(dt: number, p: { x: number; y: number; z: number } | null): void {
  if (slashT < 0 || !p) return
  slashT += dt
  const holdEnd = D.activeS + SLASH_HOLD_S
  if (slashT <= holdEnd) {
    const u = Math.min(1, slashT / SLASH_GROW_S), e = 1 - (1 - u) * (1 - u)
    const a = SLASH_ALPHA * e
    if (Math.abs(a - slashAlpha) > 0.02 || u >= 1) setSlashMat(a)
    placeSlash(p, 0.15 + 0.85 * e)
    return
  }
  const f = (slashT - holdEnd) / SLASH_FADE_S
  if (f >= 1) { slashT = -1; const tr = Transform.getMutable(slashEnt); tr.position = HIDDEN; tr.scale = Vector3.Zero(); return }
  setSlashMat(SLASH_ALPHA * (1 - f))
  placeSlash(p, 1 - 0.35 * f)
}

// ─── trigger ─────────────────────────────────────────────────────────
function triggerDash(): void {
  if (!equipment.dash || !D.enabled || state !== 'ready' || dashState.cooldownLeft > 0) return
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (!t) return
  playDashSfx()
  // Carrying the key orb: dash still moves, but no punch emote so the carry emote keeps playing (Luke, Dec 17).
  if (D.emote && !isCarryingKey()) triggerEmote({ predefinedEmote: 'punch', mask: AvatarMask.AM_UPPER_BODY }).catch(err => console.log('[Dash] emote failed:', err))
  const f = Vector3.rotate(Vector3.Forward(), t.rotation)
  const fl = Math.hypot(f.x, f.z)
  dir = fl > 1e-3 ? { x: f.x / fl, z: f.z / fl } : { x: 0, z: 1 }
  const start = { x: t.position.x, y: t.position.y, z: t.position.z }
  prev = { x: start.x, z: start.z }
  state = 'active'; stateLeft = D.activeS
  dashState.cooldownTotal = D.cooldownS
  dashState.cooldownLeft = dashState.cooldownTotal
  dashState.recovering = true
  baseSpeed = Math.max(0, lastVel.x * dir.x + lastVel.z * dir.z)
  peakSpeed = baseSpeed; curSpeed = baseSpeed
  setReducedControl(true)
  safePhysics('dash impulse', () => {
    Physics.applyImpulseToPlayer(Vector3.create(dir.x * D.impulse, 0, dir.z * D.impulse))
    if (grounded) Physics.applyForceToPlayerForDuration(stickEnt, D.activeS, Vector3.create(0, -1, 0), D.stickForce)
  })
  puff({ x: start.x + dir.x * 0.6, y: start.y + 1.1, z: start.z + dir.z * 0.6 }, TINT, 0.08, 0.5, 1.1, 0.5)
  slashT = 0; slashAlpha = -1
  placeSlash(start, 0.15)
}

function endActive(): void {
  // No brake impulse at the end: the backward brake (from the Pixelwars lunge) stopped the avatar dead and sometimes
  // pushed it back. The dash now hands its remaining forward momentum to normal movement, which slows it naturally.
  playRecoveryClick()
  state = 'recovery'; stateLeft = D.recoveryS
}

/** Ground probe result, shared with the roll. */
export function isPlayerGrounded(): boolean { return grounded }

export function initDash(): void {
  stickEnt = engine.addEntity()
  slashEnt = engine.addEntity()
  Transform.create(slashEnt, { position: HIDDEN, scale: Vector3.Zero() })
  MeshRenderer.setPlane(slashEnt)
  // Grounded probe (a short downward ray from the avatar each frame) so a dash that starts in the air keeps its arc.
  try {
    raycastSystem.registerGlobalDirectionRaycast(
      { entity: engine.PlayerEntity, opts: { direction: Vector3.Down(), maxDistance: 0.6, queryType: RaycastQueryType.RQT_HIT_FIRST, collisionMask: ColliderLayer.CL_PHYSICS, continuous: true } },
      r => { grounded = r.hits.length > 0 },
    )
  } catch (err) { console.log('[Dash] ground probe unavailable:', err) }
  registerDash(triggerDash)

  engine.addSystem((dt: number) => {
    if (dashState.cooldownLeft > 0) dashState.cooldownLeft = Math.max(0, dashState.cooldownLeft - dt)
    if (inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)) triggerDash()
    const t = Transform.getOrNull(engine.PlayerEntity)
    const pos = t ? { x: t.position.x, y: t.position.y, z: t.position.z } : null
    if (state === 'active' && pos && prev && dt > 0) {
      curSpeed = Math.max(0, ((pos.x - prev.x) * dir.x + (pos.z - prev.z) * dir.z) / dt)
      if (curSpeed > peakSpeed) peakSpeed = curSpeed
      streakAccum += dt
      while (streakAccum >= STREAK_INTERVAL) { streakAccum -= STREAK_INTERVAL; spawnStreak(pos) }
    }
    if (state === 'active') { stateLeft -= dt; if (stateLeft <= 0) endActive() }
    else if (state === 'recovery') {
      stateLeft -= dt
      if (stateLeft <= 0) { setReducedControl(false); state = 'ready'; dashState.recovering = false }
    }
    if (pos && prev && dt > 0) {
      const vx = (pos.x - prev.x) / dt, vz = (pos.z - prev.z) / dt
      if (Math.hypot(vx, vz) < 60) { lastVel.x = vx; lastVel.z = vz } // ignore teleports
    }
    prev = pos ? { x: pos.x, z: pos.z } : null
    tickSlash(dt, pos)
    const now = Date.now()
    for (let i = streakLive.length - 1; i >= 0; i--) {
      if (now < streakLive[i].until) continue
      const e = streakLive[i].e
      const tr = Transform.getMutableOrNull(e)
      if (tr) { tr.position = HIDDEN; tr.scale = Vector3.Zero() }
      if (Tween.has(e)) Tween.deleteFrom(e)
      streakLive.splice(i, 1)
    }
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]
      f.t += dt
      if (f.t >= f.life) { engine.removeEntity(f.ent); fx.splice(i, 1); continue }
      const s = f.from + (f.to - f.from) * (f.t / f.dur)
      Transform.getMutable(f.ent).scale = Vector3.create(s, s, s)
    }
  })
}
