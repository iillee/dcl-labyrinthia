/**
 * orb.ts - the seed maze's orbs (design/seed-maze.md): four orbs, one after the other. Each in its bowl lowers the water, which
 * uncovers the next bowl and the way to the next orb. Orb 1 lies beside its bowl, orb 2 one gate away, orb 3 two gates away, orb 4 behind the low gate. Look, sounds, pick-up and hold are those of the daily orb (level/keyOrb.ts), which itself
 * is tied to the daily level. The orb belongs to the seed it lies in; while carried it belongs to the player, so a swap does
 * not touch it. Only this player sees it.
 *
 * F: a tap drops the orb, holding charges a throw, holding too long fumbles it (CONFIG.key.throw). Then it flies and rolls by
 * itself (ball.ts). In the water it comes back to the last deck it passed over. Rolling into its own bowl counts.
 */
import {
  engine, Entity, Transform, MeshRenderer, Material, GltfContainer, AvatarAttach, AvatarAnchorPointType, AvatarMask, AudioSource,
  Billboard, BillboardMode, InputModifier, MaterialTransparencyMode,
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { stopEmote, triggerEmote, triggerSceneEmote } from '~system/RestrictedActions'
import { CONFIG } from '../config'
import { offerInteract } from '../client/interact'
import { isOverviewActive } from '../client/overviewCamera'
import { swimState } from '../client/swim'
import { getWaterLevel, orbWaterSplash } from '../client/water'
import { Ball, ballAt, BALL_R, groundUnder, stepBall } from './ball'
import { BOWL_SEED, BOWLS, deckBelow, ORBS, SeedId } from './layout'
import { mazeState } from './state'

type Point = { x: number; y: number; z: number }
const K = CONFIG.key, PK = K.pickup, R = K.diameter / 2
const COLORS = CONFIG.seedMaze.orbs
const SEAT_S = 0.5
/** From splash to the orb lying on a deck again. */
const SPLASH_S = 0.4
const TC = K.throw

let roots: Record<SeedId, Entity>
let onSeated: (count: number) => void
/** One per orb. Only the orb in play has a beam, and at the end the exit (Luke). */
const units: { orb: Entity; mark: Entity; beams: Entity[] }[] = []
let hand: Entity, sound: Entity
/** The orb in play = how many lie in their bowls. Past the last one: all done. */
let now = 0
let phase: 'lying' | 'rising' | 'held' | 'loose' | 'sunk' | 'seating' = 'lying'
let rest: Point = ORBS[0], restSeed: SeedId = ORBS[0].seed
/** False after a drop until the player has stepped away. */
let armed = true
let from: Point = ORBS[0], t = 0, emoteIn = 0, clock = 0
/** The orb while it flies or rolls, and the last deck it was over. */
let ball: Ball | null = null, back: Point = ORBS[0]

/** Orbs in their bowls. */
export function orbsSeated(): number { return now }

export function beam(parent: Entity, height: number, [cr, cg, cb]: readonly number[]): Entity[] {
  const b = K.beacon
  return [true, false].map(inner => {
    const e = engine.addEntity(), glow = inner ? b.innerEmissive : b.outerEmissive
    Transform.create(e, { parent, position: Vector3.create(0, b.baseY + height / 2, 0), scale: Vector3.create(inner ? b.innerWidth : b.outerWidth, height, 1) })
    MeshRenderer.setPlane(e)
    Billboard.create(e, { billboardMode: BillboardMode.BM_Y })
    Material.setPbrMaterial(e, {
      texture: Material.Texture.Common({ src: 'assets/images/key-beacon-gradient.png' }), alphaTexture: Material.Texture.Common({ src: 'assets/images/key-beacon-alpha.png' }),
      albedoColor: Color4.create(cr, cg, cb, inner ? b.innerAlpha : b.outerAlpha), emissiveColor: Color3.create(cr, cg, cb), emissiveIntensity: glow,
      roughness: 1, metallic: 0, specularIntensity: 0, transparencyMode: MaterialTransparencyMode.MTM_AUTO, castShadows: false,
    })
    return e
  })
}
/** The daily orbs' beacon pulse. */
export function pulseBeam([inner, outer]: Entity[], time: number): void {
  const b = K.beacon, pulse = 1 + b.pulseRange * Math.sin(time * b.pulseSpeed)
  Transform.getMutable(inner).scale.x = b.innerWidth * pulse; Transform.getMutable(outer).scale.x = b.outerWidth * (2 - pulse)
}
export const show = (e: Entity, on: boolean) => { const v = on ? 1 : 0; if (Transform.get(e).scale.x !== v) Transform.getMutable(e).scale = Vector3.create(v, v, v) }

function play(src: string, volume: number): void { AudioSource.createOrReplace(sound, { audioClipUrl: src, playing: true, loop: false, volume, global: true, currentTime: 0 }) }
function silence(): void { if (AudioSource.has(sound)) AudioSource.getMutable(sound).playing = false }
function holdEmote(): void { void triggerSceneEmote({ src: PK.holdSrc, loop: true, mask: AvatarMask.AM_UPPER_BODY }).catch(e => console.log('[SeedMaze] hold emote failed:', e)) }
function carrying(on: boolean): void {
  if (mazeState.carrying === on) return
  mazeState.carrying = on
  emoteIn = 0
  if (on) { mazeState.orb = COLORS[now].id; holdEmote() }
  else void stopEmote({}).catch(e => console.log('[SeedMaze] stop emote failed:', e))
}

/** Put an orb down in a seed. y = the ground it lies on. */
function put(i: number, seed: SeedId, p: Point): void {
  const { orb, mark } = units[i]
  Transform.createOrReplace(orb, { parent: roots[seed], position: Vector3.create(p.x, p.y + R, p.z), scale: Vector3.create(K.diameter, K.diameter, K.diameter) })
  Transform.createOrReplace(mark, { parent: roots[seed], position: Vector3.create(p.x, p.y, p.z) })
}
function lay(seed: SeedId, p: Point): void { rest = p; restSeed = seed; phase = 'lying'; put(now, seed, p) }

export function setupOrbs(seedRoots: Record<SeedId, Entity>, seated: (count: number) => void): void {
  roots = seedRoots; onSeated = seated
  // Reads every building model's shape now, not during the first throw.
  for (const o of ORBS) groundUnder(o.seed, o.x, o.y, o.z, 1)
  hand = engine.addEntity(); sound = engine.addEntity()
  Transform.create(hand, {})
  Transform.create(sound, { parent: engine.CameraEntity })
  ORBS.forEach(buildOrb)
  lay(ORBS[0].seed, ORBS[0])
}
function buildOrb(home: typeof ORBS[number], i: number): void {
  const orb = engine.addEntity(), mark = engine.addEntity(), [cr, cg, cb] = COLORS[i].color
  units.push({ orb, mark, beams: beam(mark, K.beacon.topY - home.y, COLORS[i].color) })
  put(i, home.seed, home)
  MeshRenderer.setSphere(orb)
  Material.setPbrMaterial(orb, { albedoColor: Color4.create(cr, cg, cb, 1), emissiveColor: Color3.create(cr, cg, cb), emissiveIntensity: K.glow, roughness: 1, metallic: 0, specularIntensity: 0, reflectivityColor: Color3.Black() })
  const line = engine.addEntity(), k = (K.diameter + 2 * K.outline.width) / K.diameter
  Transform.create(line, { parent: orb, scale: Vector3.create(k, k, k) })
  GltfContainer.create(line, { src: K.outline.src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
}
/** Restart: every orb back on its spot. */
export function resetOrbs(): void {
  stopCharge()
  ball = null
  carrying(false)
  if (AvatarAttach.has(hand)) AvatarAttach.deleteFrom(hand)
  now = 0
  ORBS.forEach((o, i) => put(i, o.seed, o))
  lay(ORBS[0].seed, ORBS[0])
  armed = true
}
/** Drowning stops the avatar's hold pose; take it up again once the player is back on a deck. */
export function holdAgain(): void { stopCharge(); if (mazeState.carrying) emoteIn = 1.2 }

// ─── F: drop, charge, throw ──────────────────────────────────────────────────
/** With throwSlows: while charging the player walks; after a fumble they stand still for a moment. client.ts restores the maze's own limits. */
let slowed = false
function slow(stop: boolean): void {
  if (!CONFIG.seedMaze.throwSlows) return
  slowed = true
  InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableRun: true, disableJump: true, disableDoubleJump: true, disableGliding: true, disableWalk: stop, disableJog: stop }) })
}
const free = () => { if (!slowed) return; slowed = false; if (InputModifier.has(engine.PlayerEntity)) InputModifier.deleteFrom(engine.PlayerEntity) }
let staggerUntil = 0
function beginCharge(): void {
  if (phase !== 'held' || mazeState.chargeStart || Date.now() < staggerUntil || swimState.swimming) return
  if (!TC.enabled || isOverviewActive()) { drop(); return }
  mazeState.chargeStart = Date.now()
  slow(false)
  const c = TC.sounds
  if (c.enabled) AudioSource.createOrReplace(sound, { audioClipUrl: c.chargeSrc, playing: true, loop: false, volume: c.chargeVolume, pitch: c.chargePitch, global: true, currentTime: 0 })
}
function stopCharge(): void {
  if (!mazeState.chargeStart) return
  mazeState.chargeStart = 0
  silence()
  free()
}
function endCharge(): void {
  if (!mazeState.chargeStart) return
  const held = (Date.now() - mazeState.chargeStart) / 1000
  stopCharge()
  if (phase !== 'held') return
  if (held < TC.tapThresholdSec) drop()
  else throwOrb(Math.min(1, (held - TC.tapThresholdSec) / (TC.chargeTimeSec - TC.tapThresholdSec)))
}
function fumble(): void {
  stopCharge()
  mazeState.burntUntil = Date.now() + TC.burnoutFlashMs
  staggerUntil = Date.now() + TC.burnoutStaggerSec * 1000
  drop()
  slow(true)
  void triggerEmote({ predefinedEmote: 'getHit' }).catch(() => {})
}
const player = () => Transform.getOrNull(engine.PlayerEntity)
/** At the feet when standing; out of the hands when in the air. */
function drop(): void {
  const p = player()?.position
  if (!p) return
  const g = groundUnder(seedNow, p.x, p.y, p.z, 0.5)
  letGo(g ? ballAt(seedNow, p.x, g.y + BALL_R / g.ny, p.z, 0, 0, 0, g) : ballAt(seedNow, p.x, p.y + PK.heldCenterY, p.z), p)
  play(PK.sounds.dropSrc, PK.sounds.dropVolume)
}
function throwOrb(power: number): void {
  const pl = player()
  if (!pl) return
  const p = pl.position, f = Vector3.rotate(Vector3.Forward(), pl.rotation), l = Math.hypot(f.x, f.z) || 1, dx = f.x / l, dz = f.z / l
  const v = TC.minSpeed + power * (TC.maxSpeed - TC.minSpeed), up = TC.minUpSpeed + power * (TC.maxUpSpeed - TC.minUpSpeed)
  letGo(ballAt(seedNow, p.x + dx * PK.dropForward, p.y + PK.heldCenterY, p.z + dz * PK.dropForward, dx * v, up, dz * v), p)
  const c = TC.sounds
  if (c.enabled) AudioSource.createOrReplace(sound, { audioClipUrl: c.releaseSrc, playing: true, loop: false, volume: c.releaseVolume, pitch: c.releasePitchMin + power * (c.releasePitchMax - c.releasePitchMin), global: true, currentTime: 0 })
}
let seedNow: SeedId = ORBS[0].seed
/** The orb leaves the hands and belongs to this seed from now on. */
function letGo(b: Ball, feet: Point): void {
  ball = b
  back = deckBelow(b.seed, feet.x, feet.y + 1, feet.z, getWaterLevel()) ?? (b.seed === ORBS[now].seed ? ORBS[now] : feet)
  if (AvatarAttach.has(hand)) AvatarAttach.deleteFrom(hand)
  carrying(false)
  armed = false
  phase = 'loose'
  Transform.createOrReplace(units[now].orb, { parent: roots[b.seed], position: Vector3.create(b.x, b.y, b.z), scale: Vector3.create(K.diameter, K.diameter, K.diameter) })
}
function looseSystem(b: Ball, dt: number): void {
  const x = b.x, z = b.z, end = stepBall(b, dt, getWaterLevel(), now), o = Transform.getMutable(units[now].orb), d = Math.hypot(b.x - x, b.z - z)
  o.position = Vector3.create(b.x, b.y, b.z)
  if (d > 1e-4) o.rotation = Quaternion.multiply(Quaternion.fromAngleAxis(d / BALL_R * 180 / Math.PI, Vector3.create((b.z - z) / d, 0, -(b.x - x) / d)), o.rotation)
  back = deckBelow(b.seed, b.x, b.y, b.z, getWaterLevel()) ?? back
  if (!end) return
  ball = null
  if (end === 'rest') lay(b.seed, { x: b.x, y: b.floor.y, z: b.z })
  else if (end === 'bowl') { phase = 'seating'; t = 0; from = { x: b.x, y: b.y, z: b.z } }
  else {
    phase = 'sunk'; t = 0; restSeed = b.seed
    o.scale = Vector3.Zero()
    if (b.seed === seedNow) orbWaterSplash(b.x, b.z, Math.hypot(b.vx, b.vy, b.vz))
  }
}

/** Move the orb along an arc; true when it has arrived. */
function fly(to: Point, seconds: number, arc: number, dt: number): boolean {
  t = Math.min(1, t + dt / seconds)
  Transform.getMutable(units[now].orb).position = Vector3.create(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t + 4 * arc * t * (1 - t), from.z + (to.z - from.z) * t)
  return t >= 1
}

export function orbSystem(dt: number, active: SeedId): void {
  if (!roots) return
  clock += dt
  seedNow = active
  if (staggerUntil && Date.now() >= staggerUntil) { staggerUntil = 0; free() }
  units.forEach((u, i) => show(u.mark, i === now && phase === 'lying'))
  if (now >= ORBS.length) return
  const { orb, beams } = units[now]
  pulseBeam(beams, clock)
  if (phase === 'seating') {
    const bowl = BOWLS[now]
    if (!fly({ x: bowl.x, y: bowl.y - 1.6 + R, z: bowl.z }, SEAT_S, 1, dt)) return
    now++
    console.log('[SeedMaze] orb ' + now + ' is in its bowl')
    phase = 'lying'; armed = true
    if (now < ORBS.length) { rest = ORBS[now]; restSeed = ORBS[now].seed }
    onSeated(now)
    return
  }
  if (ball) looseSystem(ball, dt)
  if (phase === 'sunk' && (t += dt / SPLASH_S) >= 1) lay(restSeed, back)
  const p = player()?.position
  if (!p) return
  // A rolling orb can be caught, a flying one cannot.
  if (phase === 'lying' || (phase === 'loose' && ball?.rolling)) {
    if (ball) { rest = { x: ball.x, y: ball.floor.y, z: ball.z }; restSeed = ball.seed }
    const away = active !== restSeed ? Infinity : Math.hypot(p.x - rest.x, p.z - rest.z)
    if (away > PK.proximity.rearmDistance) armed = true
    if (!armed || away > PK.proximity.radius || Math.abs(p.y - rest.y) > PK.proximity.verticalTolerance) return
    phase = 'rising'; t = 0; ball = null
    from = { x: rest.x, y: rest.y + R, z: rest.z }
    Transform.getMutable(orb).parent = engine.RootEntity
    play(PK.sounds.pickupSrc, PK.sounds.pickupVolume)
    carrying(true)
    return
  }
  if (phase === 'rising') {
    if (!fly({ x: p.x, y: p.y + PK.heldCenterY, z: p.z }, PK.jumpS, PK.jumpArc, dt)) return
    phase = 'held'
    AvatarAttach.createOrReplace(hand, { anchorPointId: AvatarAnchorPointType.AAPT_HEAD })
    Transform.createOrReplace(orb, { parent: hand, position: Vector3.create(0, PK.headDist, 0), scale: Vector3.create(K.diameter, K.diameter, K.diameter) })
    return
  }
  if (phase !== 'held') return
  if (emoteIn > 0 && (emoteIn -= dt) <= 0) holdEmote()
  if (mazeState.chargeStart && (swimState.swimming || isOverviewActive())) stopCharge()
  else if (mazeState.chargeStart && Date.now() - mazeState.chargeStart >= TC.chargeTimeSec * 1000) { fumble(); return }
  offerInteract(PK.prompt.dropText, beginCharge, 0, endCharge)
}
