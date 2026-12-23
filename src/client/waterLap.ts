/**
 * waterLap.ts — foam that laps against the orange traversal tiles at the waterline.
 *
 * Visual language matches the existing water-ring ripples: white alpha mask, pale cyan tint,
 * alpha blend, no collider. A fixed pool of strips follows the nearest shoreline; unused
 * strips hide at scale 0. Constant lapping is a slow width/offset pulse. While the water
 * drains the pulse grows, the foam washes farther out, and extra rings break along the edge.
 */
import {
  engine, Entity, Transform, MeshRenderer, Material, MaterialTransparencyMode, TextureWrapMode,
} from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { Placed } from '../level/generator'
import { getWaterLevel, isWaterDraining, isWaterSurfaceMoving, waterAt } from './water'
import { LapSeg, planLapSegments } from './waterLapPlan'

const HIDDEN = Vector3.create(0, -200, 0)
const LAP_SRC = 'assets/images/water-lap.png'
const RING_SRC = 'assets/images/water-ring.png'

type Strip = { e: Entity; phase: number }
type DrainRing = { e: Entity; x: number; z: number; start: number; life: number; radius: number; travel: number; strength: number }

let tiles: Placed[] = []
let strips: Strip[] = []
let rings: DrainRing[] = []
let built = false
let clock = 0
let rebuildAge = 0
let lastWater = Number.NaN
let lastPx = Number.NaN
let lastPz = Number.NaN
let ringTimer = 0
let ringIdx = 0
let live: LapSeg[] = []

function lapCfg() { return CONFIG.water.lap }

function hide(e: Entity): void {
  const t = Transform.getMutable(e)
  t.position = HIDDEN
  t.scale = Vector3.Zero()
}

function ensurePool(): void {
  const n = Math.max(4, Math.round(lapCfg().pool))
  while (strips.length < n) {
    const e = engine.addEntity()
    Transform.create(e, { position: HIDDEN, rotation: Quaternion.fromEulerDegrees(90, 0, 0), scale: Vector3.Zero() })
    MeshRenderer.setPlane(e)
    Material.setPbrMaterial(e, {
      texture: Material.Texture.Common({ src: LAP_SRC, wrapMode: TextureWrapMode.TWM_CLAMP }),
      albedoColor: Color4.create(0.87, 0.98, 1, lapCfg().idleAlpha),
      metallic: 0, roughness: 1, specularIntensity: 0,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
      castShadows: false,
    })
    strips.push({ e, phase: strips.length * 0.73 })
  }
  const rn = Math.max(0, Math.round(lapCfg().drainRings))
  while (rings.length < rn) {
    const e = engine.addEntity()
    Transform.create(e, { position: HIDDEN, rotation: Quaternion.fromEulerDegrees(90, 0, 0), scale: Vector3.Zero() })
    MeshRenderer.setPlane(e)
    Material.setPbrMaterial(e, {
      texture: Material.Texture.Common({ src: RING_SRC, wrapMode: TextureWrapMode.TWM_CLAMP }),
      albedoColor: Color4.create(0.87, 0.98, 1, 0.55),
      metallic: 0, roughness: 1, specularIntensity: 0,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
      castShadows: false,
    })
    rings.push({ e, x: 0, z: 0, start: 0, life: 0, radius: 0.3, travel: 1, strength: 0.6 })
  }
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
  if (!seg) { hide(s.e); return }
  const cfg = lapCfg()
  const period = draining ? cfg.drainPeriodS : cfg.periodS
  const amp = draining ? cfg.drainAmp : moving ? cfg.refillAmp : cfg.idleAmp
  const wave = 0.5 + 0.5 * Math.sin((clock / Math.max(0.2, period)) * Math.PI * 2 + s.phase)
  const width = (draining ? cfg.drainWidth : cfg.idleWidth) * (1 - amp + 2 * amp * wave)
  const wash = (draining ? cfg.drainWash : cfg.idleWash) * wave
  const t = Transform.getMutable(s.e)
  t.rotation = Quaternion.fromEulerDegrees(90, seg.yaw, 0)
  const y = waterAt(seg.x, seg.z)
  t.position = Vector3.create(
    seg.x + seg.nx * (width * 0.42 + wash),
    y + 0.04,
    seg.z + seg.nz * (width * 0.42 + wash),
  )
  t.scale = Vector3.create(seg.len * 0.98, width, 1)
}

function spawnDrainRing(seg: LapSeg): void {
  if (!rings.length) return
  const r = rings[ringIdx++ % rings.length]
  r.x = seg.x + seg.nx * 0.55
  r.z = seg.z + seg.nz * 0.55
  r.start = clock
  r.life = 1.05
  r.radius = 0.28
  r.travel = 1.35
  r.strength = 0.72
  Transform.getMutable(r.e).scale = Vector3.Zero()
}

function animateDrainRings(): void {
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
    t.position = Vector3.create(r.x, waterAt(r.x, r.z) + 0.035, r.z)
    t.scale = Vector3.create(diameter, diameter, 1)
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
  animateDrainRings()
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (!player || !tiles.length) {
    for (const s of strips) hide(s.e)
    return
  }
  const px = player.position.x, pz = player.position.z
  const water = getWaterLevel()
  const moved = !Number.isFinite(lastPx) || Math.hypot(px - lastPx, pz - lastPz) > 6
  const waterMoved = !Number.isFinite(lastWater) || Math.abs(water - lastWater) > 0.28
  if (moved || waterMoved || rebuildAge > 0.45) rebuild(px, pz)

  const draining = isWaterDraining()
  const moving = isWaterSurfaceMoving()
  for (let i = 0; i < strips.length; i++) placeStrip(strips[i], live[i], draining, moving)

  if (draining && live.length) {
    ringTimer += dt
    if (ringTimer >= lapCfg().drainRingEveryS) {
      ringTimer = 0
      const n = Math.min(3, live.length)
      for (let i = 0; i < n; i++) spawnDrainRing(live[(Math.floor(clock * 7) + i * 3) % live.length])
    }
  } else ringTimer = lapCfg().drainRingEveryS
}

/** Called whenever a level is built (session.ts / prototypeLayout.ts). */
export function setLapLevel(next: Placed[]): void {
  tiles = next
  live = []
  lastPx = lastPz = lastWater = Number.NaN
  rebuildAge = 1
  ringTimer = 0
  for (const s of strips) hide(s.e)
  for (const r of rings) { r.life = 0; hide(r.e) }
}

export function setupWaterLap(): void {
  if (built || !CONFIG.water.enabled || !lapCfg().enabled) return
  built = true
  ensurePool()
  engine.addSystem(lapSystem, 6, 'water-lap')
  console.log('[WaterLap] pool ' + strips.length + ' strips, ' + rings.length + ' drain rings')
}
