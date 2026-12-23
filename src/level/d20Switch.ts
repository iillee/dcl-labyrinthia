/**
 * d20Switch.ts — Flagtag's d20 teleport-orb item, floating above the stepped pedestals where the chests used to be
 * (the item courts, src/level/treasure.ts). Walking onto a pedestal toggles the colour scheme
 * (default <-> neon: blocks #FF2D8F, water #00E5FF, lily pads #FFE438). See src/client/themeState.ts.
 *
 * Look copied from Flagtag src/systems/teleportOrbs.ts: d20-gold body + d20-wire-gold edges (1.02x), scale 0.7,
 * slow two-axis spin and a gentle bob, plus a warm point light.
 * No collider, so the player walks right through it. Debounce: a pedestal only fires on entering its top step, and
 * re-arms only after the player steps off it; a short global cooldown stops double toggles.
 */
import {
  engine, Entity, Transform, GltfContainer, LightSource, AudioSource, AssetLoad,
} from '@dcl/sdk/ecs'
import { Color3, Quaternion, Vector3 } from '@dcl/sdk/math'
import { Court, steps } from './expedition'
import { toggleTheme } from '../client/themeState'

const D20_SRC = 'assets/models/d20-gold.glb'
const D20_WIRE_SRC = 'assets/models/d20-wire-gold.glb'
const CHIME_SRC = 'assets/sounds/d20-trigger.wav'

const SCALE = 0.7
const SPIN_X = 0.3          // rad/s, as Flagtag
const SPIN_Y = 0.5
const BOB_SPEED = 2.0
const BOB_RANGE = 0.075
/** d20 centre height above the pedestal's top step (Flagtag floats its orbs ~1 m over the ground). */
const HOVER = 1.6
/** Top step is 8 x 8 m: enter within this distance of the centre (and on the top step) to fire. */
const ENTER_R = 3.9
/** Must move beyond this distance (or leave the top step) before the same pedestal can fire again. */
const EXIT_R = 4.6
const COOLDOWN_S = 0.8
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
let chime: Entity | null = null
let preloaded = false

/** Preload the d20 GLBs, the gold lily pad variant and the chime at startup so the first toggle is instant. */
export function preloadThemeAssets(): void {
  if (preloaded) return
  preloaded = true
  AssetLoad.create(engine.addEntity(), {
    assets: [D20_SRC, D20_WIRE_SRC, CHIME_SRC, 'assets/models/LilyPad_01/LilyPad_01-gold.glb', 'assets/models/LilyPad_01/PiratesPack_TX-gold.png'],
  })
  // Hidden warm-up copies: a zero-scale d20 pair under the scene keeps the models decoded and ready.
  for (const src of [D20_SRC, D20_WIRE_SRC]) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(0, -50, 0), scale: Vector3.Zero() })
    GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  }
  chime = engine.addEntity()
  Transform.create(chime, { parent: engine.CameraEntity })
  AudioSource.create(chime, { audioClipUrl: CHIME_SRC, playing: false, loop: false, volume: 0.8, global: true })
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
  const theme = toggleTheme()
  s.pulse = PULSE_S
  cooldown = COOLDOWN_S
  if (chime !== null) {
    AudioSource.createOrReplace(chime, { audioClipUrl: CHIME_SRC, playing: true, loop: false, volume: 0.8, global: true, currentTime: 0 })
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
      const onTop = p.y > s.topY - 0.6 && p.y < s.topY + 2.6
      if (!s.inside) {
        if (d < ENTER_R && onTop) {
          s.inside = true
          if (cooldown <= 0) fire(s)
        }
      } else if (d > EXIT_R || !onTop) {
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
