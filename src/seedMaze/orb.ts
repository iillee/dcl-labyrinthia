/**
 * orb.ts - the seed maze's orbs (design/seed-maze.md): three orbs, one after the other. Each in its bowl lowers the water, which
 * uncovers the next bowl and the way to the next orb. Orb 1 lies beside its bowl, orb 2 one gate away, orb 3 two gates away. Look, sounds, pick-up and hold are those of the daily orb (level/keyOrb.ts), which itself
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
import { BOWL_SEED, BOWLS, ORBS, overBowl, SeedId } from './layout'
import { mazeState } from './state'

type Point = { x: number; y: number; z: number }
const K = CONFIG.key, PK = K.pickup, R = K.diameter / 2
const COLORS = CONFIG.seedMaze.orbs
const SEAT_S = 0.5
/** A drop asked for in the air or in water happens on landing, if that is soon. */
const DROP_WAIT_S = 2

let roots: Record<SeedId, Entity>
let onSeated: (count: number) => void
/** One per orb. Only orbs have a beam (Luke), and only the one in play. */
const units: { orb: Entity; mark: Entity; beams: Entity[] }[] = []
let hand: Entity, sound: Entity
/** The orb in play = how many lie in their bowls. Past the last one: all done. */
let now = 0
let phase: 'lying' | 'rising' | 'held' | 'seating' = 'lying'
let rest: Point = ORBS[0], restSeed: SeedId = ORBS[0].seed
/** False after a drop until the player has stepped away. */
let armed = true
let from: Point = ORBS[0], t = 0, dropWait = 0, emoteIn = 0, clock = 0
let lastY = 0, still = 0

/** Orbs in their bowls. */
export function orbsSeated(): number { return now }

function beam(parent: Entity, height: number, [cr, cg, cb]: readonly number[]): Entity[] {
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
export const show = (e: Entity, on: boolean) => { const v = on ? 1 : 0; if (Transform.get(e).scale.x !== v) Transform.getMutable(e).scale = Vector3.create(v, v, v) }

function play(src: string, volume: number): void { AudioSource.createOrReplace(sound, { audioClipUrl: src, playing: true, loop: false, volume, global: true, currentTime: 0 }) }
function holdEmote(): void { void triggerSceneEmote({ src: PK.holdSrc, loop: true, mask: AvatarMask.AM_UPPER_BODY }).catch(e => console.log('[SeedMaze] hold emote failed:', e)) }
function carrying(on: boolean): void {
  if (mazeState.carrying === on) return
  mazeState.carrying = on
  dropWait = emoteIn = 0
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
  carrying(false)
  if (AvatarAttach.has(hand)) AvatarAttach.deleteFrom(hand)
  now = 0
  ORBS.forEach((o, i) => put(i, o.seed, o))
  lay(ORBS[0].seed, ORBS[0])
  armed = true
}
/** Drowning stops the avatar's hold pose; take it up again once the player is back on a deck. */
export function holdAgain(): void { if (mazeState.carrying) emoteIn = 1.2 }

function letGo(active: SeedId, p: Point): void {
  AvatarAttach.deleteFrom(hand)
  carrying(false)
  if (active !== BOWL_SEED || !overBowl(now, p.x, p.y, p.z)) {
    lay(active, { x: p.x, y: p.y, z: p.z })
    armed = false
    play(PK.sounds.dropSrc, PK.sounds.dropVolume)
    return
  }
  phase = 'seating'; t = 0
  from = { x: p.x, y: p.y + PK.heldCenterY, z: p.z }
  Transform.createOrReplace(units[now].orb, { parent: roots[BOWL_SEED], position: from, scale: Vector3.create(K.diameter, K.diameter, K.diameter) })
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
  units.forEach((u, i) => show(u.mark, i === now && phase === 'lying'))
  if (now >= ORBS.length) return
  const { orb, beams } = units[now]
  const b = K.beacon, pulse = 1 + b.pulseRange * Math.sin(clock * b.pulseSpeed)
  const [inner, outer] = beams
  Transform.getMutable(inner).scale.x = b.innerWidth * pulse; Transform.getMutable(outer).scale.x = b.outerWidth * (2 - pulse)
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
