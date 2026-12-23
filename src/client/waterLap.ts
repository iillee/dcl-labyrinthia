/**
 * waterLap.ts — crisp shoreline lines where water meets the orange traversal tiles.
 *
 * Matches water-ring.png: thin white strokes, pale cyan tint, alpha blend.
 * Straight edges use a tiled line texture hugging the wall; outer corners get
 * quarter-arc wraps. Long edges are split into staggered tiles so the lap
 * does not pulse as one rigid bar. Drain keeps the same line language, just
 * faster and a little wider, with a modest cadence of shoreline rings.
 */
import {
  engine, Entity, Transform, MeshRenderer, Material, MaterialTransparencyMode, TextureWrapMode,
} from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector2, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { Placed } from '../level/generator'
import { getWaterLevel, isWaterDraining, isWaterSurfaceMoving, waterAt } from './water'
import { LapCorner, LapSeg, planLapCorners, planLapSegments, splitLapTiles } from './waterLapPlan'

const HIDDEN = Vector3.create(0, -200, 0)
const LAP_SRC = 'assets/images/water-lap.png'
const CORNER_SRC = 'assets/images/water-lap-corner.png'
const RING_SRC = 'assets/images/water-ring.png'
const SURFACE_LIFT = 0.06
/** Tuck the contact line slightly into the wall so no blue gap opens. */
const WALL_OVERLAP = 0.07

type Piece = { e: Entity; phase: number; painted: number }
type ShoreRing = {
  e: Entity; x: number; z: number; start: number; life: number
  radius: number; travel: number; strength: number; alpha: number
}

let tiles: Placed[] = []
let strips: Piece[] = []
let corners: Piece[] = []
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
let liveCorners: LapCorner[] = []
let loggedShow = false

function lapCfg() { return CONFIG.water.lap }

function hide(e: Entity): void {
  const t = Transform.getMutable(e)
  t.position = HIDDEN
  t.scale = Vector3.Zero()
}

function paintLine(e: Entity, src: string, alpha: number, wrap: TextureWrapMode): void {
  Material.setPbrMaterial(e, {
    texture: Material.Texture.Common({
      src, wrapMode: wrap, tiling: Vector2.create(1, 1),
    }),
    albedoColor: Color4.create(0.87, 0.98, 1, alpha),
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

function makePiece(pool: Piece[]): void {
  const e = engine.addEntity()
  Transform.create(e, { position: HIDDEN, rotation: Quaternion.fromEulerDegrees(90, 0, 0), scale: Vector3.Zero() })
  MeshRenderer.setPlane(e)
  pool.push({ e, phase: pool.length * 0.91, painted: -1 })
}

function ensurePool(): void {
  const n = Math.max(8, Math.round(lapCfg().pool))
  while (strips.length < n) makePiece(strips)
  const cn = Math.max(4, Math.round(lapCfg().cornerPool))
  while (corners.length < cn) makePiece(corners)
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
  const edges = planLapSegments(tiles, waterAt, { x: px, z: pz, range: lapCfg().rangeM })
  liveCorners = planLapCorners(edges)
    .filter(c => Math.hypot(c.x - px, c.z - pz) <= lapCfg().rangeM + 2)
    .slice(0, corners.length)
  live = splitLapTiles(edges, lapCfg().tileM)
  live.sort((a, b) => {
    const da = (a.x - px) ** 2 + (a.z - pz) ** 2
    const db = (b.x - px) ** 2 + (b.z - pz) ** 2
    return da - db
  })
  if (live.length > strips.length) live = live.slice(0, strips.length)
  lastPx = px
  lastPz = pz
  lastWater = getWaterLevel()
  rebuildAge = 0
}

function lapWidth(phase: number, draining: boolean, moving: boolean): number {
  const cfg = lapCfg()
  const period = draining ? cfg.drainPeriodS : cfg.periodS
  const amp = draining ? cfg.drainAmp : moving ? cfg.refillAmp : cfg.idleAmp
  const wave = 0.5 + 0.5 * Math.sin((clock / Math.max(0.2, period)) * Math.PI * 2 + phase)
  return (draining ? cfg.drainWidth : cfg.idleWidth) * (1 - amp + 2 * amp * wave)
}

function placeStrip(s: Piece, seg: LapSeg | undefined, draining: boolean, moving: boolean): void {
  if (!seg) {
    hide(s.e)
    s.painted = -1
    return
  }
  const width = lapWidth(s.phase, draining, moving)
  const wash = (draining ? lapCfg().drainWash : lapCfg().idleWash)
    * (0.5 + 0.5 * Math.sin(clock * (draining ? 2.4 : 1.1) + s.phase))
  // Contact line sits on the texture's tile edge. Offset so that edge overlaps the wall.
  const outward = width * 0.5 - WALL_OVERLAP + wash
  const y = waterAt(seg.x, seg.z)
  const t = Transform.getMutable(s.e)
  t.rotation = Quaternion.fromEulerDegrees(90, seg.yaw, 0)
  t.position = Vector3.create(seg.x + seg.nx * outward, y + SURFACE_LIFT, seg.z + seg.nz * outward)
  t.scale = Vector3.create(Math.max(1.2, seg.len), width, 1)
  const alpha = draining ? lapCfg().drainAlpha : lapCfg().idleAlpha
  const step = Math.round(alpha * 24) / 24
  if (s.painted !== step) {
    s.painted = step
    paintLine(s.e, LAP_SRC, step, TextureWrapMode.TWM_REPEAT)
  }
}

function placeCorner(s: Piece, corner: LapCorner | undefined, draining: boolean, moving: boolean): void {
  if (!corner) {
    hide(s.e)
    s.painted = -1
    return
  }
  const width = lapWidth(s.phase + 0.4, draining, moving)
  const y = waterAt(corner.x, corner.z)
  const t = Transform.getMutable(s.e)
  t.rotation = Quaternion.fromEulerDegrees(90, corner.yaw, 0)
  t.position = Vector3.create(corner.x, y + SURFACE_LIFT, corner.z)
  // Same pixel-to-metre scale as the straight strips, so the arcs meet the edge lines.
  t.scale = Vector3.create(width, width, 1)
  const alpha = draining ? lapCfg().drainAlpha : lapCfg().idleAlpha
  const step = Math.round(alpha * 24) / 24
  if (s.painted !== step) {
    s.painted = step
    paintLine(s.e, CORNER_SRC, step, TextureWrapMode.TWM_CLAMP)
  }
}

function spawnShoreRing(seg: LapSeg, draining: boolean): void {
  if (!rings.length) return
  const r = rings[ringIdx++ % rings.length]
  const outward = draining ? 0.7 : 0.42
  r.x = seg.x + seg.nx * outward
  r.z = seg.z + seg.nz * outward
  r.start = clock
  r.life = draining ? 1.05 : 1.4
  r.radius = draining ? 0.28 : 0.2
  r.travel = draining ? 1.15 : 0.7
  r.strength = draining ? 0.7 : 0.42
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
    t.position = Vector3.create(r.x, waterAt(r.x, r.z) + 0.035, r.z)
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
    for (const s of corners) hide(s.e)
    for (const r of rings) { r.life = 0; hide(r.e) }
    return
  }
  clock += dt
  rebuildAge += dt
  animateShoreRings()
  const view = viewXZ()
  if (!view || !tiles.length) {
    for (const s of strips) hide(s.e)
    for (const s of corners) hide(s.e)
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
  for (let i = 0; i < corners.length; i++) placeCorner(corners[i], liveCorners[i], draining, moving)

  if (live.length) {
    ringTimer += dt
    const every = draining ? lapCfg().drainRingEveryS : lapCfg().idleRingEveryS
    if (ringTimer >= every) {
      ringTimer = 0
      const n = draining ? Math.min(2, live.length) : 1
      for (let i = 0; i < n; i++) spawnShoreRing(live[(Math.floor(clock * 3) + i * 5) % live.length], draining)
    }
  } else ringTimer = 0

  if (!loggedShow && live.length) {
    loggedShow = true
    const s = live[0]
    console.log('[WaterLap] showing ' + live.length + ' line tiles, ' + liveCorners.length
      + ' corners, first at (' + s.x.toFixed(1) + ', ' + waterAt(s.x, s.z).toFixed(2) + ', ' + s.z.toFixed(1) + ')')
  }
}

/** Called whenever a level is built (session.ts / prototypeLayout.ts). */
export function setLapLevel(next: Placed[]): void {
  tiles = next
  live = []
  liveCorners = []
  lastPx = lastPz = lastWater = Number.NaN
  rebuildAge = 1
  ringTimer = 0
  loggedShow = false
  for (const s of strips) { hide(s.e); s.painted = -1 }
  for (const s of corners) { hide(s.e); s.painted = -1 }
  for (const r of rings) { r.life = 0; hide(r.e) }
}

export function setupWaterLap(): void {
  if (built || !CONFIG.water.enabled || !lapCfg().enabled) return
  built = true
  ensurePool()
  engine.addSystem(lapSystem, 6, 'water-lap')
  console.log('[WaterLap] pool ' + strips.length + ' lines, ' + corners.length + ' corners, ' + rings.length + ' rings')
}
