/**
 * waterLap.ts — Townscaper-style shoreline waves where water meets the orange traversal tiles.
 *
 * Townscaper's shoreline reads as soft contour lines that follow the coast outline: they are born
 * right at the wall, travel smoothly outward into the water and dissolve, while the next wave is
 * already emerging behind. Here that is done with pooled flat planes:
 *  - WAVES staggered shoreline waves per edge tile. Each wave's plane slides outward from the wall
 *    over its cycle, fading in at the wall and out as it expands.
 *  - The wave texture holds thick, painterly organic foam ribbons: gently undulating, swelling and
 *    thinning along their length, tapering into rounded brush tips (scripts/make-water-lap.py).
 *  - Outer corners get quarter-arc wraps from an 8x8 atlas of radii (0.06 m steps, so the thick
 *    cross-faded arcs overlap instead of ghosting into doubles). Two atlas frames are cross-faded
 *    so the arc grows continuously with the straight waves, at constant stroke thickness (the corner
 *    plane never scales, so arcs never fatten).
 * Drain keeps the same wave language: faster outward travel, brighter, reaching a little further,
 * plus the shoreline water-ring bursts.
 *
 * CONFIG.water.lap.scroll replaces the moving planes by still strips with a scrolling picture: see waterLapScroll.ts.
 */
import {
  engine, Entity, Transform, MeshRenderer, Material, MaterialTransparencyMode, TextureWrapMode,
} from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector2, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { Placed } from '../level/generator'
import { getWaterLevel, isWaterDraining, waterAt } from './water'
import { clearLapScroll, rebuildLapScroll, stepLapScroll } from './waterLapScroll'
import { LapCorner, LapSeg, planLapCorners, planLapSegments, splitLapTiles, trimPieceAtConcave, assignStickySlots } from './waterLapPlan'

const HIDDEN = Vector3.create(0, -200, 0)
const LAP_SRC = 'assets/images/water-lap.png'
const CORNER_ATLAS_SRC = 'assets/images/water-lap-corner-atlas.png'
const RING_SRC = 'assets/images/water-ring.png'
const SURFACE_LIFT = 0.06

/** Corner atlas layout (scripts/make-water-lap.py). */
const ATLAS_GRID = 8
const ATLAS_FRAMES = ATLAS_GRID * ATLAS_GRID
const CORNER_SIZE = 8.0
const CORNER_R0 = 0.16
const CORNER_DR = 0.06

type Piece = { e: Entity; phase: number; painted: number }
type ShoreRing = {
  e: Entity; x: number; z: number; start: number; life: number
  radius: number; travel: number; strength: number; alpha: number
}

let tiles: Placed[] = []
/** strips[w * stripSlots + i]: wave w of shoreline tile i. */
let strips: Piece[] = []
let stripSlots = 0
/** corners[(c * waves + w) * 2 + f]: corner c, wave w, cross-fade frame f (0 = lower radius, 1 = upper). */
let corners: Piece[] = []
let cornerSlots = 0
let rings: ShoreRing[] = []
let built = false
let clock = 0
let rebuildAge = 0
let lastWater = Number.NaN
let lastPx = Number.NaN
let lastPz = Number.NaN
let viewX = 0
let viewZ = 0
let ringTimer = 0
let ringIdx = 0
/** Indexed by pool slot (sticky assignment), undefined = slot unused. */
let live: Array<LapSeg | undefined> = []
let liveCorners: Array<LapCorner | undefined> = []
let stripKeys: Array<string | null> = []
let cornerKeys: Array<string | null> = []

function segKey(s: LapSeg): string {
  return s.x.toFixed(2) + ',' + s.z.toFixed(2) + ',' + s.nx + ',' + s.nz
}
function cornerKey(c: LapCorner): string {
  return c.x.toFixed(2) + ',' + c.z.toFixed(2) + ',' + c.yaw
}
function activeStrips(): LapSeg[] {
  return live.filter((s): s is LapSeg => !!s)
}
let loggedShow = false

function lapCfg() { return CONFIG.water.lap }

function waveCount(): number {
  return Math.max(1, Math.min(4, Math.round(lapCfg().waves)))
}

function hide(e: Entity): void {
  const t = Transform.getMutable(e)
  t.position = HIDDEN
  t.scale = Vector3.Zero()
}

function paintLine(e: Entity, src: string, alpha: number, wrap: TextureWrapMode, uOffset = 0): void {
  Material.setPbrMaterial(e, {
    texture: Material.Texture.Common({
      src, wrapMode: wrap, tiling: Vector2.create(1, 1), offset: Vector2.create(uOffset, 0),
    }),
    albedoColor: Color4.create(0.87, 0.98, 1, alpha),
    metallic: 0, roughness: 1, specularIntensity: 0,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    castShadows: false,
  })
}

function paintCornerFrame(e: Entity, frame: number, alpha: number): void {
  const col = frame % ATLAS_GRID
  const row = Math.floor(frame / ATLAS_GRID) // counted from the top of the image
  const cell = 1 / ATLAS_GRID
  Material.setPbrMaterial(e, {
    texture: Material.Texture.Common({
      src: CORNER_ATLAS_SRC,
      wrapMode: TextureWrapMode.TWM_CLAMP,
      tiling: Vector2.create(cell, cell),
      // Texture v runs bottom-up, atlas rows run top-down.
      offset: Vector2.create(col * cell, 1 - (row + 1) * cell),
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
  const waves = waveCount()
  stripSlots = Math.max(8, Math.round(lapCfg().pool))
  while (strips.length < stripSlots * waves) makePiece(strips)
  cornerSlots = Math.max(4, Math.round(lapCfg().cornerPool))
  while (corners.length < cornerSlots * waves * 2) makePiece(corners)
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
  if (teleportView) {
    // Hold the destination view until the explorer reports the player's new position.
    if (player && Math.hypot(player.x - teleportView.x, player.z - teleportView.z) <= 3) {
      teleportView = null
    } else {
      teleportViewAge += 1
      if (teleportViewAge <= 180) return teleportView
      teleportView = null
    }
  }
  if (player) return { x: player.x, z: player.z }
  const cam = Transform.getOrNull(engine.CameraEntity)?.position
  if (cam) return { x: cam.x, z: cam.z }
  return null
}

function rebuild(px: number, pz: number): void {
  const edges = planLapSegments(tiles, waterAt, { x: px, z: pz, range: lapCfg().rangeM })
  const d2 = (a: { x: number; z: number }) => (a.x - px) ** 2 + (a.z - pz) ** 2
  const byNear = <T extends { x: number; z: number }>(a: T, b: T) => d2(a) - d2(b)
  // Nearest-first so that, when there are more pieces than slots, the farthest are the ones left out.
  const cornerCands = planLapCorners(edges)
    .filter(c => Math.hypot(c.x - px, c.z - pz) <= lapCfg().rangeM + 2)
    .sort(byNear)
    .slice(0, cornerSlots)
  const stripCands = splitLapTiles(edges, lapCfg().tileM).sort(byNear).slice(0, stripSlots)
  // Sticky slots: pieces already on screen keep their pool entity; only new/removed pieces change slots.
  if (stripKeys.length !== stripSlots) stripKeys = new Array(stripSlots).fill(null)
  if (cornerKeys.length !== cornerSlots) cornerKeys = new Array(cornerSlots).fill(null)
  live = assignStickySlots(stripKeys, stripCands, segKey)
  liveCorners = assignStickySlots(cornerKeys, cornerCands, cornerKey)
  lastPx = px
  lastPz = pz
  lastWater = getWaterLevel()
  rebuildAge = 0
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Progress 0..1 of wave w through its outward cycle. All tiles share one clock so the contour
 * stays continuous along an edge and around corners (the broken strokes give the organic variety).
 */
function waveU(w: number, draining: boolean): number {
  const cfg = lapCfg()
  const cycle = Math.max(0.4, draining ? cfg.drainCycleS : cfg.cycleS)
  const u = clock / cycle + w / waveCount()
  return u - Math.floor(u)
}

/** Distance (m) of wave w's stroke centre from the wall. */
function waveDist(u: number, draining: boolean): number {
  const cfg = lapCfg()
  const travel = draining ? cfg.drainTravel : cfg.travel
  // Slightly faster leaving the wall, easing as it spreads: reads like a ripple losing energy.
  const eased = 1 - (1 - u) * (1 - u)
  return cfg.startDist + travel * eased
}

/** Fade in as the wave is born at the wall, fade out as it spreads into open water. */
function waveAlpha(u: number, draining: boolean): number {
  const cfg = lapCfg()
  const peak = draining ? cfg.drainAlpha : cfg.idleAlpha
  return peak * smooth(0, 0.14, u) * (1 - smooth(0.5, 1, u))
}

/** Smooth fade near the outer edge of the LOD radius so distant ripples dissolve instead of popping. */
function distanceFade(x: number, z: number): number {
  const cfg = lapCfg()
  const maxD = Math.max(1, cfg.rangeM)
  const start = Math.max(0, Math.min(0.98, cfg.fadeStart)) * maxD
  const d = Math.hypot(x - viewX, z - viewZ)
  if (d <= start) return 1
  if (d >= maxD) return 0
  return 1 - smooth(start, maxD, d)
}

function quant(alpha: number): number {
  return Math.round(Math.max(0, Math.min(1, alpha)) * 32) / 32
}

/**
 * Horizontal texture shift (0..1) for a shoreline piece and wave. Anchored to the piece's world
 * position along its edge plus a per-wave offset, so neighbouring pieces continue one pattern
 * while successive waves and parallel edges show the uneven strokes in different places.
 */
function stripUOffset(seg: LapSeg, w: number): number {
  const along = seg.nz !== 0 ? seg.x : seg.z
  const span = Math.max(1, lapCfg().tileM)
  const u = along / span + w * 0.41 + (seg.nx + seg.nz) * 0.17
  return Math.round((u - Math.floor(u)) * 64) / 64
}

function placeStrip(s: Piece, seg: LapSeg | undefined, w: number, draining: boolean): void {
  if (!seg) {
    hide(s.e)
    s.painted = -1
    return
  }
  const cfg = lapCfg()
  const u = waveU(w, draining)
  const alpha = quant(waveAlpha(u, draining) * distanceFade(seg.x, seg.z))
  if (alpha <= 0) {
    hide(s.e)
    s.painted = -1
    return
  }
  const dist = waveDist(u, draining)
  const band = draining ? cfg.drainBand : cfg.band
  // Concave (inner) corners: shorten this wave at that end by its outward distance (+margin) so it
  // stops at the 45 degree bisector instead of crossing the perpendicular wave or entering the wall.
  const trimmed = trimPieceAtConcave(seg, dist)
  if (!trimmed) {
    hide(s.e)
    s.painted = -1
    return
  }
  const len = trimmed.len
  const shift = trimmed.shift
  const ax = seg.nz !== 0 ? 1 : 0
  const az = seg.nx !== 0 ? 1 : 0
  const y = waterAt(seg.x, seg.z)
  const t = Transform.getMutable(s.e)
  t.rotation = Quaternion.fromEulerDegrees(90, seg.yaw, 0)
  t.position = Vector3.create(seg.x + seg.nx * dist + ax * shift, y + SURFACE_LIFT, seg.z + seg.nz * dist + az * shift)
  t.scale = Vector3.create(len, band, 1)
  const uOff = stripUOffset(seg, w)
  const key = alpha * 100 + uOff
  if (s.painted !== key) {
    s.painted = key
    paintLine(s.e, LAP_SRC, alpha, TextureWrapMode.TWM_REPEAT, uOff)
  }
}

function placeCorner(c: number, corner: LapCorner | undefined, w: number, draining: boolean): void {
  const a = corners[(c * waveCount() + w) * 2]
  const b = corners[(c * waveCount() + w) * 2 + 1]
  if (!a || !b) return
  const u = waveU(w, draining)
  const alpha = corner ? waveAlpha(u, draining) * distanceFade(corner.x, corner.z) : 0
  if (!corner || alpha <= 0.001) {
    for (const p of [a, b]) { hide(p.e); p.painted = -1 }
    return
  }
  const radius = waveDist(u, draining)
  const f = Math.max(0, Math.min(ATLAS_FRAMES - 1, (radius - CORNER_R0) / CORNER_DR))
  const k0 = Math.min(ATLAS_FRAMES - 2, Math.floor(f))
  const frac = Math.max(0, Math.min(1, f - k0))
  const y = waterAt(corner.x, corner.z)
  const pair: Array<[Piece, number, number]> = [[a, k0, 1 - frac], [b, k0 + 1, frac]]
  for (const [p, frame, weight] of pair) {
    const step = quant(alpha * weight)
    if (step <= 0) {
      hide(p.e)
      p.painted = -1
      continue
    }
    const t = Transform.getMutable(p.e)
    t.rotation = Quaternion.fromEulerDegrees(90, corner.yaw, 0)
    t.position = Vector3.create(corner.x, y + SURFACE_LIFT, corner.z)
    t.scale = Vector3.create(CORNER_SIZE, CORNER_SIZE, 1)
    const key = frame * 100 + step
    if (p.painted !== key) {
      p.painted = key
      paintCornerFrame(p.e, frame, step)
    }
  }
}

function spawnShoreRing(seg: LapSeg, draining: boolean): void {
  if (!rings.length) return
  const r = rings[ringIdx++ % rings.length]
  const outward = draining ? 0.9 : 0.5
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

function hideAllWaves(): void {
  for (const s of strips) hide(s.e)
  for (const s of corners) hide(s.e)
}

let teleportView: { x: number; z: number } | null = null
let teleportViewAge = 0

/** Generation swap: rebuild shoreline ripples now, around the destination landing point. */
export function syncWaterLapForTeleport(x: number, z: number): void {
  teleportView = { x, z }
  teleportViewAge = 0
  lastWater = Number.NaN
  lastPx = lastPz = Number.NaN
  rebuildAge = 1
  for (const r of rings) { r.life = 0; hide(r.e) }
  if (built) lapSystem(0)
}

function scrollSystem(dt: number): void {
  stepLapScroll(dt)
  const view = viewXZ(), water = getWaterLevel()
  if (!view || !tiles.length) return
  if (Math.hypot(view.x - lastPx, view.z - lastPz) <= 6 && Math.abs(water - lastWater) <= 0.28) return
  lastPx = view.x
  lastPz = view.z
  lastWater = water
  const n = rebuildLapScroll(tiles, view.x, view.z)
  if (!loggedShow && n) {
    loggedShow = true
    console.log('[WaterLap] showing ' + n + ' still strips and corners')
  }
}

function lapSystem(dt: number): void {
  if (!CONFIG.water.enabled || !lapCfg().enabled) {
    hideAllWaves()
    for (const r of rings) { r.life = 0; hide(r.e) }
    return
  }
  if (lapCfg().scroll) { scrollSystem(dt); return }
  clock += dt
  rebuildAge += dt
  animateShoreRings()
  const view = viewXZ()
  if (!view || !tiles.length) {
    hideAllWaves()
    return
  }
  const px = view.x, pz = view.z
  viewX = px
  viewZ = pz
  const water = getWaterLevel()
  const moved = !Number.isFinite(lastPx) || Math.hypot(px - lastPx, pz - lastPz) > 6
  const waterMoved = !Number.isFinite(lastWater) || Math.abs(water - lastWater) > 0.28
  if (moved || waterMoved || rebuildAge > 0.45) rebuild(px, pz)

  const draining = isWaterDraining()
  const waves = waveCount()
  for (let w = 0; w < waves; w++) {
    for (let i = 0; i < stripSlots; i++) placeStrip(strips[w * stripSlots + i], live[i], w, draining)
    for (let c = 0; c < cornerSlots; c++) placeCorner(c, liveCorners[c], w, draining)
  }

  const active = activeStrips()
  if (active.length) {
    ringTimer += dt
    const every = draining ? lapCfg().drainRingEveryS : lapCfg().idleRingEveryS
    if (ringTimer >= every) {
      ringTimer = 0
      const n = draining ? Math.min(2, active.length) : 1
      for (let i = 0; i < n; i++) spawnShoreRing(active[(Math.floor(clock * 3) + i * 5) % active.length], draining)
    }
  } else ringTimer = 0

  if (!loggedShow && active.length) {
    loggedShow = true
    const s = active[0]
    console.log('[WaterLap] showing ' + active.length + ' shoreline tiles x ' + waves + ' waves, ' + liveCorners.filter(Boolean).length
      + ' corners, first at (' + s.x.toFixed(1) + ', ' + waterAt(s.x, s.z).toFixed(2) + ', ' + s.z.toFixed(1) + ')')
  }
}

/** Called whenever a level is built (session.ts / prototypeLayout.ts). */
export function setLapLevel(next: Placed[]): void {
  teleportView = null
  tiles = next
  live = []
  liveCorners = []
  stripKeys = []
  cornerKeys = []
  lastPx = lastPz = lastWater = Number.NaN
  rebuildAge = 1
  ringTimer = 0
  loggedShow = false
  for (const s of strips) { hide(s.e); s.painted = -1 }
  for (const s of corners) { hide(s.e); s.painted = -1 }
  for (const r of rings) { r.life = 0; hide(r.e) }
  clearLapScroll()
}

export function setupWaterLap(): void {
  if (built || !CONFIG.water.enabled || !lapCfg().enabled) return
  built = true
  if (!lapCfg().scroll) ensurePool()
  engine.addSystem(lapSystem, 6, 'water-lap')
  console.log('[WaterLap] pool ' + strips.length + ' wave strips, ' + corners.length + ' corner frames, '
    + rings.length + ' rings')
}
