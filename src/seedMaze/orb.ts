/**
 * orb.ts - the seed maze's one-orb puzzle (design/seed-maze.md): an orb in one seed, its bowl in another, and a gate that stays
 * dark until the orb lies in the bowl. Look, sounds, pick-up and hold are those of the daily orb (level/keyOrb.ts), which itself
 * is tied to the daily level. The orb belongs to the seed it lies in; while carried it belongs to the player, so a swap does
 * not touch it. Only this player sees it.
 */
import {
  engine, Entity, Transform, MeshRenderer, Material, GltfContainer, AvatarAttach, AvatarAnchorPointType, AvatarMask, AudioSource,
  Billboard, BillboardMode, MaterialTransparencyMode,
} from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import { stopEmote, triggerSceneEmote } from '~system/RestrictedActions'
import { CONFIG } from '../config'
import { offerInteract } from '../client/interact'
import { waterAt } from '../client/water'
import { BOWL, BOWL_SEED, LOCKED_GATE, ORB, ORB_SEED, overBowl, SeedId } from './layout'
import { mazeState } from './state'

type Point = { x: number; y: number; z: number }
const K = CONFIG.key, PK = K.pickup, R = K.diameter / 2
const [cr, cg, cb] = CONFIG.seedMaze.orbColor
const SEAT_S = 0.5
/** A drop asked for in the air or in water happens on landing, if that is soon. */
const DROP_WAIT_S = 2

let roots: Record<SeedId, Entity>
let onOpen: () => void
let orb: Entity, hand: Entity, orbBeam: Entity[], bowlBeam: Entity[], sound: Entity
let phase: 'lying' | 'rising' | 'held' | 'seating' | 'seated' = 'lying'
let rest: Point = ORB, restSeed: SeedId = ORB_SEED
/** False after a drop until the player has stepped away. */
let armed = true
let from: Point = ORB, t = 0, dropWait = 0, emoteIn = 0, clock = 0
let lastY = 0, still = 0

export function isGateOpen(id: string): boolean { return !CONFIG.seedMaze.puzzle || id !== LOCKED_GATE || phase === 'seated' }

function beam(parent: Entity, height: number): Entity[] {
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
let orbMark: Entity, bowlMark: Entity
const show = (e: Entity, on: boolean) => { const v = on ? 1 : 0; if (Transform.get(e).scale.x !== v) Transform.getMutable(e).scale = Vector3.create(v, v, v) }

function play(src: string, volume: number): void { AudioSource.createOrReplace(sound, { audioClipUrl: src, playing: true, loop: false, volume, global: true, currentTime: 0 }) }
function holdEmote(): void { void triggerSceneEmote({ src: PK.holdSrc, loop: true, mask: AvatarMask.AM_UPPER_BODY }).catch(e => console.log('[SeedMaze] hold emote failed:', e)) }
function carrying(on: boolean): void {
  if (mazeState.carrying === on) return
  mazeState.carrying = on
  dropWait = emoteIn = 0
  if (on) holdEmote()
  else void stopEmote({}).catch(e => console.log('[SeedMaze] stop emote failed:', e))
}

/** Put the orb down in a seed. y = the ground it lies on. */
function lay(seed: SeedId, p: Point): void {
  rest = p; restSeed = seed; phase = 'lying'
  Transform.createOrReplace(orb, { parent: roots[seed], position: Vector3.create(p.x, p.y + R, p.z), scale: Vector3.create(K.diameter, K.diameter, K.diameter) })
  Transform.createOrReplace(orbMark, { parent: roots[seed], position: Vector3.create(p.x, p.y, p.z) })
}

export function setupOrb(seedRoots: Record<SeedId, Entity>, opened: () => void): void {
  if (!CONFIG.seedMaze.puzzle) return
  roots = seedRoots; onOpen = opened
  orb = engine.addEntity(); orbMark = engine.addEntity(); bowlMark = engine.addEntity(); hand = engine.addEntity(); sound = engine.addEntity()
  lay(ORB_SEED, ORB)
  MeshRenderer.setSphere(orb)
  Material.setPbrMaterial(orb, { albedoColor: Color4.create(cr, cg, cb, 1), emissiveColor: Color3.create(cr, cg, cb), emissiveIntensity: K.glow, roughness: 1, metallic: 0, specularIntensity: 0, reflectivityColor: Color3.Black() })
  const line = engine.addEntity(), k = (K.diameter + 2 * K.outline.width) / K.diameter
  Transform.create(line, { parent: orb, scale: Vector3.create(k, k, k) })
  GltfContainer.create(line, { src: K.outline.src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  Transform.create(bowlMark, { parent: roots[BOWL_SEED], position: Vector3.create(BOWL.x, BOWL.y, BOWL.z) })
  orbBeam = beam(orbMark, K.beacon.topY - ORB.y); bowlBeam = beam(bowlMark, K.beacon.topY - BOWL.y)
  Transform.create(hand, {})
  Transform.create(sound, { parent: engine.CameraEntity })
}
/** Restart: orb back on its spot, gate dark. */
export function resetOrb(): void {
  if (!CONFIG.seedMaze.puzzle) return
  carrying(false)
  if (AvatarAttach.has(hand)) AvatarAttach.deleteFrom(hand)
  lay(ORB_SEED, ORB)
  armed = true
}
/** Drowning stops the avatar's hold pose; take it up again once the player is back on a deck. */
export function holdAgain(): void { if (mazeState.carrying) emoteIn = 1.2 }

function letGo(active: SeedId, p: Point): void {
  AvatarAttach.deleteFrom(hand)
  carrying(false)
  if (active !== BOWL_SEED || !overBowl(p.x, p.y, p.z)) {
    lay(active, { x: p.x, y: p.y, z: p.z })
    armed = false
    play(PK.sounds.dropSrc, PK.sounds.dropVolume)
    return
  }
  phase = 'seating'; t = 0
  from = { x: p.x, y: p.y + PK.heldCenterY, z: p.z }
  Transform.createOrReplace(orb, { parent: roots[BOWL_SEED], position: from, scale: Vector3.create(K.diameter, K.diameter, K.diameter) })
}

/** Move the orb along an arc; true when it has arrived. */
function fly(to: Point, seconds: number, arc: number, dt: number): boolean {
  t = Math.min(1, t + dt / seconds)
  Transform.getMutable(orb).position = Vector3.create(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t + 4 * arc * t * (1 - t), from.z + (to.z - from.z) * t)
  return t >= 1
}

export function orbSystem(dt: number, active: SeedId): void {
  if (!CONFIG.seedMaze.puzzle || !roots) return
  clock += dt
  show(orbMark, phase === 'lying'); show(bowlMark, phase !== 'seated')
  const b = K.beacon, pulse = 1 + b.pulseRange * Math.sin(clock * b.pulseSpeed)
  for (const [inner, outer] of [orbBeam, bowlBeam]) { Transform.getMutable(inner).scale.x = b.innerWidth * pulse; Transform.getMutable(outer).scale.x = b.outerWidth * (2 - pulse) }
  if (phase === 'seating') {
    if (!fly({ x: BOWL.x, y: BOWL.y - 1.6 + R, z: BOWL.z }, SEAT_S, 1, dt)) return
    phase = 'seated'
    console.log('[SeedMaze] orb in the bowl, gate ' + LOCKED_GATE + ' is open')
    onOpen()
    return
  }
  const p = Transform.getOrNull(engine.PlayerEntity)?.position
  if (!p) return
  still = Math.abs(p.y - lastY) < 1 * dt ? still + dt : 0
  lastY = p.y
  if (phase === 'lying') {
    const away = active !== restSeed ? Infinity : Math.hypot(p.x - rest.x, p.z - rest.z)
    if (away > PK.proximity.rearmDistance) armed = true
    if (!armed || away > PK.proximity.radius || Math.abs(p.y - rest.y) > PK.proximity.verticalTolerance) return
    phase = 'rising'; t = 0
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
  offerInteract(PK.prompt.dropText, () => { if (phase === 'held') dropWait = DROP_WAIT_S })
  if (dropWait <= 0) return
  dropWait -= dt
  if (still > 0.1 && p.y > waterAt(p.x, p.z) - 0.3) letGo(active, p)
}
