/**
 * waterLap.ts — foam that laps against the orange traversal tiles at the waterline.
 *
 * Rendering follows the working water-ring ripples: a plane laid flat with
 * Quaternion.fromEulerDegrees(90, yaw, 0), PBR + texture alpha + MTM_ALPHA_BLEND,
 * material applied once the plane is in the world (rings do the same on first animate).
 * A fixed pool of strips follows the nearest shoreline. Idle lapping also drops
 * water-ring pulses along those edges; draining makes both the foam and the rings stronger.
 */
import {
  engine, Entity, Transform, MeshRenderer, Material, MaterialTransparencyMode, TextureWrapMode,
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { Placed } from '../level/generator'
import { getWaterLevel, isWaterDraining, isWaterSurfaceMoving, waterAt } from './water'
import { LapSeg, planLapSegments } from './waterLapPlan'

const HIDDEN = Vector3.create(0, -200, 0)
const LAP_SRC = 'assets/images/water-lap.png'
const RING_SRC = 'assets/images/water-ring.png'
/** Clear the opaque sea mesh and sit above the ring lift (rings use +0.035). */
const SURFACE_LIFT = 0.1

type Strip = { e: Entity; phase: number; painted: number }
type ShoreRing = {
  e: Entity; x: number; z: number; start: number; life: number
  radius: number; travel: number; strength: number; alpha: number
}

let tiles: Placed[] = []
let strips: Strip[] = []
let rings: ShoreRing[] = []
let built = false
let clock = 0
let rebuildAge = 0
let lastWater = Number.NaN
let lastPx = Number.NaN
let lastPz = Number.NaN
let ringTimer = 0
let ringIdx = 0
let live: LapSeg[] = []
let loggedShow = false

function lapCfg() { return CONFIG.water.lap }

function hide(e: Entity): void {
  const t = Transform.getMutable(e)
  t.position = HIDDEN
  t.scale = Vector3.Zero()
}

function paintStrip(e: Entity, alpha: number): void {
  Material.setPbrMaterial(e, {
    texture: Material.Texture.Common({ src: LAP_SRC, wrapMode: TextureWrapMode.TWM_CLAMP }),
    albedoColor: Color4.create(0.87, 0.98, 1, alpha),
    emissiveColor: Color3.create(0.75, 0.9, 1),
    emissiveIntensity: 0.45,
    metallic: 0, roughness: 1, specularIntensity: 0,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    castShadows: false,
  })
}

function paintRing(e: Entity, alpha: number): void {
  Material.setPbrMaterial(e, {
    texture: Material.Texture.Common({ src: RING_SRC, wrapMode: TextureWrapMode.TWM_CLAMP }),
    albedoColor: Color4.create(0.87, 0.98, 1, alpha),
    metallic: 0, roughness: 1, specularIntensity: 0,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    castShadows: false,
  })
}

function ensurePool(): void {
  const n = Math.max(4, Math.round(lapCfg().pool))
  while (strips.length < n) {
    const e = engine.addEntity()
    // Same rest pose as the working ripple rings: plane laid flat, hidden at scale 0.
    Transform.create(e, { position: HIDDEN, rotation: Quaternion.fromEulerDegrees(90, 0, 0), scale: Vector3.Zero() })
    MeshRenderer.setPlane(e)
    strips.push({ e, phase: strips.length * 0.73, painted: -1 })
  }
  const rn = Math.max(4, Math.round(lapCfg().drainRings))
  while (rings.length < rn) {
    const e = engine.addEntity()
    Transform.create(e, { position: HIDDEN, rotation: Quaternion.fromEulerDegrees(90, 0, 0), scale: Vector3.Zero() })
    MeshRenderer.setPlane(e)
    rings.push({ e, x: 0, z: 0, start: 0, life: 0, radius: 0.3, travel: 1, strength: 0.6, alpha: -1 })
  }
}

function viewXZ(): { x: number; z: number } | null {
  const player = Transform.getOrNull(engine.PlayerEntity)?.position
  if (player) return { x: player.x, z: player.z }
  const cam = Transform.getOrNull(engine.CameraEntity)?.position
  if (cam) return { x: cam.x, z: cam.z }
  return null
}

function rebuild(px: number, pz: number): void {
  live = planLapSegments(tiles, waterAt, { x: px, z: pz, range: lapCfg().rangeM })
  if (live.length > strips.length) live = live.slice(0, strips.length)
  lastPx = px
  lastPz = pz
  lastWater = getWaterLevel()
  rebuildAge = 0
}

function placeStrip(s: Strip, seg: LapSeg | undefined, draining: boolean, moving: boolean): void {
  if (!seg) {
    hide(s.e)
    s.painted = -1
    return
  }
  const cfg = lapCfg()
  const period = draining ? cfg.drainPeriodS : cfg.periodS
  const amp = draining ? cfg.drainAmp : moving ? cfg.refillAmp : cfg.idleAmp
  const wave = 0.5 + 0.5 * Math.sin((clock / Math.max(0.2, period)) * Math.PI * 2 + s.phase)
  const width = (draining ? cfg.drainWidth : cfg.idleWidth) * (1 - amp + 2 * amp * wave)
  const wash = (draining ? cfg.drainWash : cfg.idleWash) * wave
  // Keep the whole strip outside the tile so the deck / pier cannot hide it.
  const outward = width * 0.5 + 0.2 + wash
  const y = waterAt(seg.x + seg.nx * outward, seg.z + seg.nz * outward)
  const t = Transform.getMutable(s.e)
  t.rotation = Quaternion.fromEulerDegrees(90, seg.yaw, 0)
  t.position = Vector3.create(seg.x + seg.nx * outward, y + SURFACE_LIFT, seg.z + seg.nz * outward)
  t.scale = Vector3.create(Math.max(2, seg.len * 0.98), width, 1)
  const alpha = draining ? cfg.drainAlpha : cfg.idleAlpha
  const step = Math.round(alpha * 24) / 24
  if (s.painted !== step) {
    s.painted = step
    paintStrip(s.e, step)
  }
}

function spawnShoreRing(seg: LapSeg, draining: boolean): void {
  if (!rings.length) return
  const r = rings[ringIdx++ % rings.length]
  const outward = draining ? 0.9 : 0.55
  r.x = seg.x + seg.nx * outward
  r.z = seg.z + seg.nz * outward
  r.start = clock
  r.life = draining ? 1.15 : 1.35
  r.radius = draining ? 0.34 : 0.26
  r.travel = draining ? 1.7 : 0.95
  r.strength = draining ? 0.86 : 0.58
  r.alpha = -1
  Transform.getMutable(r.e).scale = Vector3.Zero()
}

function animateShoreRings(): void {
  for (const r of rings) {
    if (!r.life) continue
    const u = (clock - r.start) / r.life
    const t = Transform.getMutable(r.e)
    if (u >= 1) {
      r.life = 0
      t.scale = Vector3.Zero()
      continue
    }
    const diameter = 2.1 * (r.radius + r.travel * u * (1.6 - 0.6 * u))
    t.position = Vector3.create(r.x, waterAt(r.x, r.z) + SURFACE_LIFT, r.z)
    t.rotation = Quaternion.fromEulerDegrees(90, 0, 0)
    t.scale = Vector3.create(diameter, diameter, 1)
    const alpha = Math.round(24 * r.strength * (1 - u * u) * Math.min(1, u * 12)) / 24
    if (alpha === r.alpha) continue
    r.alpha = alpha
    paintRing(r.e, alpha)
  }
}

function lapSystem(dt: number): void {
  if (!CONFIG.water.enabled || !lapCfg().enabled) {
    for (const s of strips) hide(s.e)
    for (const r of rings) { r.life = 0; hide(r.e) }
    return
  }
  clock += dt
  rebuildAge += dt
  animateShoreRings()
  const view = viewXZ()
  if (!view || !tiles.length) {
    for (const s of strips) hide(s.e)
    return
  }
  const px = view.x, pz = view.z
  const water = getWaterLevel()
  const moved = !Number.isFinite(lastPx) || Math.hypot(px - lastPx, pz - lastPz) > 6
  const waterMoved = !Number.isFinite(lastWater) || Math.abs(water - lastWater) > 0.28
  if (moved || waterMoved || rebuildAge > 0.45) rebuild(px, pz)

  const draining = isWaterDraining()
  const moving = isWaterSurfaceMoving()
  for (let i = 0; i < strips.length; i++) placeStrip(strips[i], live[i], draining, moving)

  if (live.length) {
    ringTimer += dt
    const every = draining ? lapCfg().drainRingEveryS : lapCfg().idleRingEveryS
    if (ringTimer >= every) {
      ringTimer = 0
      const n = draining ? Math.min(3, live.length) : Math.min(2, live.length)
      for (let i = 0; i < n; i++) spawnShoreRing(live[(Math.floor(clock * 5) + i * 3) % live.length], draining)
    }
  } else ringTimer = 0

  if (!loggedShow && live.length) {
    loggedShow = true
    const s = live[0]
    console.log('[WaterLap] showing ' + live.length + ' strips, first at ('
      + s.x.toFixed(1) + ', ' + waterAt(s.x, s.z).toFixed(2) + ', ' + s.z.toFixed(1) + ')')
  }
}

/** Called whenever a level is built (session.ts / prototypeLayout.ts). */
export function setLapLevel(next: Placed[]): void {
  tiles = next
  live = []
  lastPx = lastPz = lastWater = Number.NaN
  rebuildAge = 1
  ringTimer = 0
  loggedShow = false
  for (const s of strips) { hide(s.e); s.painted = -1 }
  for (const r of rings) { r.life = 0; hide(r.e) }
}

export function setupWaterLap(): void {
  if (built || !CONFIG.water.enabled || !lapCfg().enabled) return
  built = true
  ensurePool()
  engine.addSystem(lapSystem, 6, 'water-lap')
  console.log('[WaterLap] pool ' + strips.length + ' strips, ' + rings.length + ' shore rings')
}
