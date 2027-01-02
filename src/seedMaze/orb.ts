/**
 * orb.ts - the seed maze's orbs (design/seed-maze.md): five orbs, one after the other. Each in its bowl lowers the water, which
 * uncovers the next bowl and the way to the next orb. Orb 1 lies beside its bowl, orb 2 one gate away, orb 3 two gates away, orb 4 behind the low gate. Look, sounds, pick-up and hold are those of the daily orb (level/keyOrb.ts), which itself
 * is tied to the daily level. The orb belongs to the seed it lies in; while carried it belongs to the player, so a swap does
 * not touch it. Only this player sees it.
 *
 * F: a tap drops the orb, holding charges a throw, the throw leaves on release (CONFIG.key.throw). Then it flies and rolls by
 * itself (ball.ts), carried by Decentraland's tweens: its way is known a moment ahead and cut where it bounces or bends. In the water it comes back to the last deck it passed over. Rolling into its own bowl counts.
 */
import {
  engine, Entity, Transform, MeshRenderer, Material, GltfContainer, AvatarAttach, AvatarAnchorPointType, AvatarMask, AudioSource,
  Billboard, BillboardMode, InputModifier, MaterialTransparencyMode,
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { stopEmote, triggerSceneEmote } from '~system/RestrictedActions'
import { CONFIG } from '../config'
import { offerInteract } from '../client/interact'
import { isOverviewActive } from '../client/overviewCamera'
import { swimState } from '../client/swim'
import { getWaterLevel, orbWaterSplash } from '../client/water'
import { followPath, stopTween } from '../client/tweenTrack'
import { Ball, ballAt, BALL_R, BallPath, groundUnder, Moment } from './ball'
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
let ball: BallPath | null = null, back: Point = ORBS[0]
/** Seconds since it was let go, and when its tween ends. */
let flown = 0, lineEnd = 0
let seen: Moment | null = null
/** A tween lasts at most this long, and strays at most this far (m) from the real way. */
const LINE_S = 0.25, LINE_OFF = 0.05
function carry(at: (t: number) => Point, time: number, end: number, dt: number): void {
  if (time + dt < lineEnd) return
  lineEnd = time + followPath(units[now].orb, t => { const p = at(t); return Vector3.create(p.x, p.y, p.z) }, time, end, Math.max(0.03, dt * 1.5), LINE_S, LINE_OFF)
}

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
  stopTween(orb)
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
/** With throwSlows: while charging the player walks. client.ts restores the maze's own limits. */
let slowed = false
function slow(): void {
  if (!CONFIG.seedMaze.throwSlows) return
  slowed = true
  InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableRun: true, disableJump: true, disableDoubleJump: true, disableGliding: true }) })
}
const free = () => { if (!slowed) return; slowed = false; if (InputModifier.has(engine.PlayerEntity)) InputModifier.deleteFrom(engine.PlayerEntity) }
function beginCharge(): void {
  if (phase !== 'held' || mazeState.chargeStart || swimState.swimming) return
  if (!TC.enabled || isOverviewActive()) { drop(); return }
  mazeState.chargeStart = Date.now()
  slow()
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
  ball = new BallPath(b); seen = ball.at(0); flown = 0; lineEnd = 0
  back = deckBelow(b.seed, feet.x, feet.y + 1, feet.z, getWaterLevel()) ?? (b.seed === ORBS[now].seed ? ORBS[now] : feet)
  if (AvatarAttach.has(hand)) AvatarAttach.deleteFrom(hand)
  carrying(false)
  armed = false
  phase = 'loose'
  Transform.createOrReplace(units[now].orb, { parent: roots[b.seed], position: Vector3.create(b.x, b.y, b.z), scale: Vector3.create(K.diameter, K.diameter, K.diameter) })
}
function looseSystem(path: BallPath, dt: number): void {
  flown += dt
  path.reach(flown + LINE_S + dt, getWaterLevel(), now)
  const b = path.ball, p = seen = path.at(flown)
  back = deckBelow(b.seed, p.x, p.y, p.z, getWaterLevel()) ?? back
  if (!path.end || flown < path.known) { carry(t => path.at(t), flown, path.known, dt); return }
  const end = path.end
  ball = null; lineEnd = 0
  if (end === 'rest') lay(b.seed, { x: b.x, y: b.floor.y, z: b.z })
  else if (end === 'bowl') { phase = 'seating'; t = 0; from = { x: b.x, y: b.y, z: b.z } }
  else {
    phase = 'sunk'; t = 0; restSeed = b.seed
    stopTween(units[now].orb)
    Transform.getMutable(units[now].orb).scale = Vector3.Zero()
    if (b.seed === seedNow) orbWaterSplash(b.x, b.z, Math.hypot(b.vx, b.vy, b.vz))
  }
}

const arcTo = (to: Point, arc: number) => (u: number): Point => ({ x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u + 4 * arc * u * (1 - u), z: from.z + (to.z - from.z) * u })

export function orbSystem(dt: number, active: SeedId): void {
  if (!roots) return
  clock += dt
  seedNow = active
  units.forEach((u, i) => show(u.mark, i === now && phase === 'lying'))
  if (now >= ORBS.length) return
  const { orb, beams } = units[now]
  pulseBeam(beams, clock)
  if (phase === 'seating') {
    const bowl = BOWLS[now]
    const seat = { x: bowl.x, y: bowl.y - 1.6 + R, z: bowl.z }, way = arcTo(seat, 1)
    t += dt
    if (t < SEAT_S) { carry(s => way(Math.min(1, s / SEAT_S)), t, SEAT_S, dt); return }
    stopTween(orb); lineEnd = 0
    Transform.getMutable(orb).position = Vector3.create(seat.x, seat.y, seat.z)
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
  if (phase === 'lying' || (phase === 'loose' && ball && seen?.rolling)) {
    if (ball && seen) { rest = { x: seen.x, y: seen.y0, z: seen.z }; restSeed = ball.ball.seed }
    const away = active !== restSeed ? Infinity : Math.hypot(p.x - rest.x, p.z - rest.z)
    if (away > PK.proximity.rearmDistance) armed = true
    if (!armed || away > PK.proximity.radius || Math.abs(p.y - rest.y) > PK.proximity.verticalTolerance) return
    phase = 'rising'; t = 0; ball = null
    from = { x: rest.x, y: rest.y + R, z: rest.z }
    stopTween(orb)
    Transform.getMutable(orb).parent = engine.RootEntity
    play(PK.sounds.pickupSrc, PK.sounds.pickupVolume)
    carrying(true)
    return
  }
  if (phase === 'rising') {
    // Towards a player who may be running: no way known ahead, so the scene moves it for these 0.3 s.
    t = Math.min(1, t + dt / PK.jumpS)
    const q = arcTo({ x: p.x, y: p.y + PK.heldCenterY, z: p.z }, PK.jumpArc)(t)
    Transform.getMutable(orb).position = Vector3.create(q.x, q.y, q.z)
    if (t < 1) return
    phase = 'held'
    AvatarAttach.createOrReplace(hand, { anchorPointId: AvatarAnchorPointType.AAPT_HEAD })
    Transform.createOrReplace(orb, { parent: hand, position: Vector3.create(0, PK.headDist, 0), scale: Vector3.create(K.diameter, K.diameter, K.diameter) })
    return
  }
  if (phase !== 'held') return
  if (emoteIn > 0 && (emoteIn -= dt) <= 0) holdEmote()
  if (mazeState.chargeStart && (swimState.swimming || isOverviewActive())) stopCharge()
  offerInteract(PK.prompt.dropText, beginCharge, 0, endCharge)
}
