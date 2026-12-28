/**
 * d20Switch.ts — Flagtag's d20 teleport-orb item, floating above the stepped pedestals where the chests used to be
 * (the item courts, src/level/treasure.ts). The d20 hangs above head height, so the player has to jump up into it;
 * each jump into it cycles the colour scheme default -> neon -> sunset -> default (src/client/themeState.ts).
 *
 * Look copied from Flagtag src/systems/teleportOrbs.ts: d20-gold body + d20-wire-gold edges (1.02x), scale 0.7,
 * slow two-axis spin and a gentle bob, plus a warm point light.
 * No collider, so the player passes right through it. Standing or walking on the pedestal never fires it: the player's
 * feet (PlayerEntity position) must rise at least JUMP_RISE above the top step, within HIT_R of the centre. It re-arms
 * once the player lands back down (or moves away); a short global cooldown stops one jump firing twice.
 */
import {
  engine, Entity, Transform, GltfContainer, LightSource, AudioSource, AssetLoad,
} from '@dcl/sdk/ecs'
import { Color3, Quaternion, Vector3 } from '@dcl/sdk/math'
import { Court, steps } from './expedition'
import { cycleTheme } from '../client/themeState'

const D20_SRC = 'assets/models/d20-gold.glb'
const D20_WIRE_SRC = 'assets/models/d20-wire-gold.glb'
const CHIME_SRC = 'assets/sounds/d20-trigger.wav'

const SCALE = 0.7
const SPIN_X = 0.3          // rad/s, as Flagtag
const SPIN_Y = 0.5
const BOB_SPEED = 2.0
const BOB_RANGE = 0.075
/** d20 centre height above the pedestal's top step. Bottom of the ~1.2 m d20 sits ~2.3 m up, above a standing
 *  avatar's head (~1.9 m), so it reads as a jump block. */
const HOVER = 2.9
/** Horizontal distance from the d20 centre within which a jump counts as hitting it. */
const HIT_R = 1.9
/** Feet must be at least this far above the top step (standing height) to fire: only a jump reaches it. */
const JUMP_RISE = 0.55
/** Re-arm once the feet are back below this height above the top step (landed) ... */
const REARM_RISE = 0.3
/** ... or once the player is this far horizontally from the centre. */
const REARM_R = 2.6
const COOLDOWN_S = 0.15
const PULSE_S = 0.7

const PEDESTAL_TOP = steps.reduce((h, s) => h + s.height, 0)

type Switch = {
  x: number; z: number; topY: number
  orb: Entity
  inside: boolean
  pulse: number
  phase: number
}

let switches: Switch[] = []
let clock = 0
let cooldown = 0
let chimes: Entity[] = []
let chimeIdx = 0
let preloaded = false

/** Preload the d20 GLBs, the gold and mint lily pad variants and the trigger sound at startup so the first toggle is instant. */
export function preloadThemeAssets(): void {
  if (preloaded) return
  preloaded = true
  AssetLoad.create(engine.addEntity(), {
    assets: [D20_SRC, D20_WIRE_SRC, CHIME_SRC, 'assets/models/LilyPad_01/LilyPad_01-gold.glb', 'assets/models/LilyPad_01/PiratesPack_TX-gold.png',
      'assets/models/LilyPad_01/LilyPad_01-mint.glb', 'assets/models/LilyPad_01/PiratesPack_TX-mint.png'],
  })
  // Hidden warm-up copies: a zero-scale d20 pair under the scene keeps the models decoded and ready.
  for (const src of [D20_SRC, D20_WIRE_SRC]) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(0, -50, 0), scale: Vector3.Zero() })
    GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  }
  // Two-slot audio pool so rapid jumps cleanly interrupt the previous playback (playing: false)
  // and trigger a fresh false -> true start from 0 on the alternate entity.
  chimes = [engine.addEntity(), engine.addEntity()]
  for (const e of chimes) {
    Transform.create(e, { parent: engine.CameraEntity })
    AudioSource.create(e, { audioClipUrl: CHIME_SRC, playing: false, loop: false, volume: 0.8, global: true })
  }
  engine.addSystem(update, 5, 'd20-theme-switches')
}

function spawnD20(x: number, y: number, z: number): Entity {
  const orb = engine.addEntity()
  Transform.create(orb, { position: Vector3.create(x, y, z), scale: Vector3.create(SCALE, SCALE, SCALE) })
  GltfContainer.create(orb, { src: D20_SRC, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  const wire = engine.addEntity()
  Transform.create(wire, { parent: orb, position: Vector3.Zero(), scale: Vector3.create(1.02, 1.02, 1.02) })
  GltfContainer.create(wire, { src: D20_WIRE_SRC, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  const light = engine.addEntity()
  Transform.create(light, { parent: orb, position: Vector3.Zero() })
  LightSource.create(light, { type: LightSource.Type.Point({}), color: Color3.create(1, 0.45, 0), intensity: 150, range: 12 })
  return orb
}

function removeOrb(orb: Entity): void {
  for (const [child] of engine.getEntitiesWith(Transform)) {
    if (Transform.get(child).parent === orb) engine.removeEntity(child)
  }
  if (Transform.getOrNull(orb)) engine.removeEntity(orb)
}

/** Place one floating d20 above each court pedestal. Call after the courts are built; replaces any previous set. */
export function placeD20Switches(courts: Court[]): void {
  preloadThemeAssets()
  clearD20Switches()
  for (const c of courts) {
    const topY = c.top + PEDESTAL_TOP
    const orb = spawnD20(c.x, topY + HOVER, c.z)
    switches.push({ x: c.x, z: c.z, topY, orb, inside: false, pulse: 0, phase: switches.length * 1.7 })
  }
  console.log('[d20] ' + switches.length + ' theme switches: ' + courts.map(c => `L${c.layer} (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) top ${(c.top + PEDESTAL_TOP).toFixed(2)}`).join(', '))
}

export function clearD20Switches(): void {
  for (const s of switches) removeOrb(s.orb)
  switches = []
}

function fire(s: Switch): void {
  const theme = cycleTheme()
  s.pulse = PULSE_S
  cooldown = COOLDOWN_S
  if (chimes.length === 2) {
    // Stop the currently playing slot immediately so rapid jumps interrupt instead of overlapping or ignoring.
    const prev = chimes[chimeIdx]
    const prevSrc = AudioSource.getMutableOrNull(prev)
    if (prevSrc) prevSrc.playing = false
    chimeIdx = 1 - chimeIdx
    const next = chimes[chimeIdx]
    AudioSource.createOrReplace(next, { audioClipUrl: CHIME_SRC, playing: true, loop: false, volume: 0.8, global: true, currentTime: 0 })
  }
  console.log('[d20] switch triggered -> ' + theme)
}

function update(dt: number): void {
  if (!switches.length) return
  clock += dt
  if (cooldown > 0) cooldown -= dt
  const p = Transform.getOrNull(engine.PlayerEntity)?.position
  for (const s of switches) {
    if (p) {
      const d = Math.hypot(p.x - s.x, p.z - s.z)
      const rise = p.y - s.topY
      if (!s.inside) {
        // Jump into the d20: close to its centre horizontally and clearly above standing height.
        if (d < HIT_R && rise >= JUMP_RISE && rise < HOVER + 1.5) {
          s.inside = true
          if (cooldown <= 0) fire(s)
        }
      } else if (rise < REARM_RISE || d > REARM_R) {
        s.inside = false
      }
    }
    // Spin + bob (Flagtag), with a quick spin boost and swell after a trigger.
    let boost = 0
    let swell = 1
    if (s.pulse > 0) {
      s.pulse = Math.max(0, s.pulse - dt)
      const u = 1 - s.pulse / PULSE_S
      boost = Math.sin(Math.PI * u) * 1
      swell = 1 + 0.28 * Math.sin(Math.PI * u)
    }
    s.phase += dt * (1 + 7 * boost)
    const t = Transform.getMutable(s.orb)
    t.position.y = s.topY + HOVER + BOB_RANGE * Math.sin(clock * BOB_SPEED)
    t.rotation = Quaternion.fromEulerDegrees(s.phase * SPIN_X * 57.3, s.phase * SPIN_Y * 57.3, 0)
    const k = SCALE * swell
    t.scale = Vector3.create(k, k, k)
  }
}
