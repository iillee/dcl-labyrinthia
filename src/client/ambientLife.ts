/**
 * ambientLife.ts — pooled stylized koi and dragonflies.
 *
 * 24 koi + 5 dragonflies (occasional visits, some passing close, wings flutter via the 'Flutter' clip), no colliders.
 * Decentraland's tweens move them (tweenTrack.ts); each one only thinks when its next line is due (AMBIENT.stepS).
 * Koi split between continuous cistern pools (closed figure-8 / ellipse loops inside the pool
 * rectangles, clear of piers) and the open sea around the player. Sea koi and dragonflies
 * recycle when the player walks away. Dragonflies hover, dart, and sometimes glide.
 *
 * Tuning lives here so config.ts stays untouched.
 */
import { engine, Entity, Transform, GltfContainer, Animator, AudioSource } from '@dcl/sdk/ecs'
import { advance, glide, newTrack, Track, vanish } from './tweenTrack'
import { CONFIG, BEVY_TEST_Y_OFFSET } from '../config'
import { getWaterLevel, getWaterLevelVersion, landingRipples, LAYERED_WATER } from './water'
import { tileWalkBoxes, cellCenter } from '../level/walkBoxes'
import { cityWallBox, CityPlan } from '../level/cityPlan'
import { cisternWallBox } from './waterLapPlan'
import { TILE_SCALE, Placed } from '../level/generator'
import type { VerticalPrototypePlan } from '../level/prototypeGen'
import { cisternWaterY } from '../level/cisterns'

export const AMBIENT = {
  koiCount: 24,
  /** Occasional sightings: a few dragonflies visit, and some pass close enough to hear. */
  dragonflyCount: 5,
  /** Share of the koi pool assigned to cisterns when any cistern exists. */
  koiCisternShare: 0.5,
  /** ~1.6x the old 0.9-1.15, so a koi is about 2.1-2.6 m long (model length 1.43 m). */
  koiScaleMin: 1.45,
  koiScaleMax: 1.82,
  /** Playback speed of the koi 'Swim' clip while cruising, varied per fish. Slow and unhurried. */
  koiSwimSpeedMin: 0.40,
  koiSwimSpeedMax: 0.58,
  dragonflyScaleMin: 0.9,
  dragonflyScaleMax: 1.15,
  /** Cistern koi cruising depth below the pool surface. Every cistern now has the full layered water and 1.45 m swim depth. */
  cisternDepthMin: 0.58,
  cisternDepthMax: 0.76,
  seaDepthMin: 0.58,
  seaDepthMax: 0.76,
  /** Yaw sway amplitude, degrees. */
  yawSwayDeg: 6,
  /** Seconds one tween covers. A cruising koi's is half a tail beat (1.15 Hz): its nose swings once each way. */
  stepS: { cruise: 0.43, rise: 0.22, flee: 0.18, hover: 0.34, dart: 0.12, glide: 0.24, /** While the water level moves. */ drain: 0.18 },
  cisternLoopSecondsMin: 16,
  cisternLoopSecondsMax: 26,
  seaLoopSecondsMin: 18,
  seaLoopSecondsMax: 30,
  seaNear: 15,
  seaFar: 90,
  seaRecycle: 115,
  /** Dragonflies roam a closer ring so a visit can pass near the player. */
  flyNear: 14,
  flyFar: 70,
  flyRecycle: 95,
  /** Seconds a dragonfly stays visible during one visit. */
  flyVisitSecondsMin: 12,
  flyVisitSecondsMax: 22,
  /** Seconds a dragonfly stays hidden between visits. */
  flyGapSecondsMin: 20,
  flyGapSecondsMax: 45,
  /** Hear a visiting dragonfly inside this 3D distance, metres. */
  flyAudioRange: 18,
  /** Volume when a dragonfly is right beside the player. */
  flyAudioMaxVolume: 0.55,
  /** Small pitch lift while darting, versus hovering. */
  flyAudioDartPitch: 1.06,
  /** Playback speed of the dragonfly.glb 'Flutter' clip (1 = the authored 26 Hz wing beat). */
  flyFlutterSpeed: 1,
  flyAboveMin: 0.6,
  flyAboveMax: 3.5,
  hoverSecondsMin: 1.6,
  hoverSecondsMax: 3.4,
  dartSecondsMin: 0.55,
  dartSecondsMax: 1.05,
  glideSecondsMin: 2.2,
  glideSecondsMax: 3.6,
  glideChance: 0.28,
  koiClearance: 1.9,
  /** Seconds between surface rises, staggered per koi. */
  koiRiseGapMin: 14,
  koiRiseGapMax: 32,
  /** Seconds to ease up to the surface, and back down to cruising depth. */
  koiRiseUpMin: 1.4,
  koiRiseUpMax: 2.0,
  koiRiseDownMin: 1.6,
  koiRiseDownMax: 2.2,
  /** Nose-up while rising, nose-down while descending, degrees. */
  koiRisePitchDeg: 12,
  /** How far the highest point breaks the surface at the kiss, metres. */
  koiKissBreak: 0.02,
  /** Ripple ring radius for a koi surface kiss, metres. */
  koiRippleRadiusMin: 0.55,
  koiRippleRadiusMax: 0.85,
  /** Only spawn the kiss ripple when the koi is within this distance of the player. */
  koiRippleNear: 48,
  /** Player counts as in the water when their feet are within this height of the local surface. */
  koiWaterEntryAbove: 0.8,
  /** Splash / jump-in spook radius, metres. */
  koiSpookEntryRadius: 13,
  /** Nearby swimming spook radius, metres. */
  koiSpookSwimRadius: 8,
  /** Horizontal player speed that counts as swimming, m/s. */
  koiSpookSwimSpeed: 0.45,
  /** Seconds a koi ignores further spooks after a flee ends. */
  koiSpookCooldown: 2.4,
  koiFleeSecondsMin: 1.8,
  koiFleeSecondsMax: 2.5,
  /** Initial flee speed, m/s, decaying across the burst. */
  koiFleeSpeed: 8.2,
  /** Swim clip speed during the flee burst. */
  koiFleeAnimMin: 1.8,
  koiFleeAnimMax: 2.2,
  /** Seconds to ease a cancelled surface rise back to cruising depth. */
  koiFleeDipSeconds: 0.45,
  flyClearance: 0.7,
  sceneMargin: 4,
}

const KOI_SRC = ['assets/models/props/koi-orange.glb', 'assets/models/props/koi-gold.glb']
const FLY_SRC = 'assets/models/props/dragonfly.glb'
const FLY_SOUND = 'assets/sounds/dragonfly-buzz.mp3'

/** Arch band hangs this far below the tile origin (native 15.5). */
const ARCH_BAND = 15.5 * TILE_SCALE

type Rect = { x0: number; x1: number; z0: number; z1: number }
/** Solid footprint plus the world-Y range where that footprint is actually solid. */
type Solid = Rect & { y0: number; y1: number }

type Pool = {
  rects: Rect[]
  waterY: number
  shallow: boolean
  x0: number; x1: number; z0: number; z1: number
}

type Koi = {
  e: Entity
  cistern: boolean
  pool: number
  cx: number; cz: number
  ax: number; az: number
  rot: number
  figure8: boolean
  phase: number
  omega: number
  depth: number
  /** Which way the nose swings next. */
  wag: number
  track: Track
  scale: number
  /** Surface-rise: 0 cruising, 1 easing up, 2 easing back down. */
  rise: number
  riseT: number
  riseDur: number
  downDur: number
  riseCool: number
  risePitch: number
  kissed: boolean
  cruiseSpeed: number
  flee: number
  fleeDur: number
  fleeYaw: number
  fleeAnim: number
  spookCool: number
  dip: number
  dipFrom: number
  x: number; y: number; z: number
  yaw: number
  active: boolean
  /** Occasional dive while turning away from a solid wall or pier. */
  avoid: number
  avoidT: number
  avoidDur: number
  avoidDrop: number
}

type Fly = {
  track: Track
  /** Its own clock, and how far its hover bob lifts it. */
  time: number
  bob: number
  e: Entity
  state: number // 0 hover, 1 dart, 2 glide
  t: number
  dur: number
  x: number; y: number; z: number
  x0: number; y0: number; z0: number
  x1: number; y1: number; z1: number
  cx: number; cz: number
  baseY: number
  phase: number
  yaw: number
  scale: number
  active: boolean
  /** Visit cycle: visible while visiting, hidden during the gap. */
  visiting: boolean
  visitT: number
  audioOn: boolean
  audioVol: number
  audioPitch: number
}

let koi: Koi[] = []
let flies: Fly[] = []
let pools: Pool[] = []
let seaBoxes: Rect[] = []
let cisternBoxes: Rect[][] = []
let seaSolids: Solid[] = []
let cisternSolids: Solid[][] = []
let flyPtsX = new Float64Array(0)
let flyPtsZ = new Float64Array(0)
let flyPtsN = 0
let systemOn = false
let built = false
let waterVersion = -1
let obstacleSeaY = Number.NaN
let planRef: VerticalPrototypePlan | null = null
let cityRef: CityPlan | null = null
let clock = 0
/** Surface kisses whose ring is still to come: a koi thinks ahead of where it is drawn. */
let kisses: { at: number; x: number; z: number; r: number }[] = []
/** Seconds from now to the moment being thought about. */
let ahead = 0
let lastSea = Number.NaN
let rngState = 1
let sceneSize = 1600

function rnd(): number {
  rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0
  return rngState / 4294967296
}

function inRect(x: number, z: number, r: Rect, m = 0): boolean {
  return x >= r.x0 + m && x <= r.x1 - m && z >= r.z0 + m && z <= r.z1 - m
}

function inUnion(x: number, z: number, rects: Rect[]): boolean {
  for (let i = 0; i < rects.length; i++) if (inRect(x, z, rects[i])) return true
  return false
}

function bodyOverlapsSolid(y: number, scale: number, s: Solid): boolean {
  const top = y + KOI_TOP * scale
  const bot = y - KOI_BOT * scale
  return top > s.y0 && bot < s.y1
}

function hitsSolid(x: number, z: number, y: number, scale: number, boxes: Solid[], pad: number): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]
    if (!bodyOverlapsSolid(y, scale, b)) continue
    if (x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad) return true
  }
  return false
}

function hitsBox(x: number, z: number, boxes: Rect[], pad: number): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]
    if (x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad) return true
  }
  return false
}

function insideScene(x: number, z: number, m: number): boolean {
  return x >= m && z >= m && x <= sceneSize - m && z <= sceneSize - m
}

/** Point is inside the union and the margin ring around it is too, so the fish body stays in the water. */
function safeInPool(x: number, z: number, pool: Pool, margin: number): boolean {
  if (!inUnion(x, z, pool.rects)) return false
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4
    if (!inUnion(x + Math.cos(a) * margin, z + Math.sin(a) * margin, pool.rects)) return false
  }
  return true
}

function loopPoint(k: { cx: number; cz: number; ax: number; az: number; rot: number; figure8: boolean }, t: number, out: { x: number; z: number }): void {
  let lx: number, lz: number
  if (k.figure8) {
    lx = k.ax * Math.sin(t)
    lz = k.az * Math.sin(t) * Math.cos(t) * 2
  } else {
    lx = k.ax * Math.cos(t)
    lz = k.az * Math.sin(t)
  }
  const c = Math.cos(k.rot), s = Math.sin(k.rot)
  out.x = k.cx + lx * c - lz * s
  out.z = k.cz + lx * s + lz * c
}

const _p = { x: 0, z: 0 }
const _q = { x: 0, z: 0 }

function koiCruiseY(k: Koi): number {
  if (k.cistern && pools[k.pool]) return cisternSurface(pools[k.pool], getWaterLevel()) - k.depth
  return getWaterLevel() - k.depth
}

function loopClearPool(k: Koi, pool: Pool, boxes: Rect[]): boolean {
  const y = koiCruiseY(k)
  const solids = cisternSolids[k.pool] ?? []
  for (let i = 0; i < 28; i++) {
    loopPoint(k, (i / 28) * Math.PI * 2, _p)
    if (!safeInPool(_p.x, _p.z, pool, AMBIENT.koiClearance)) return false
    if (hitsSolid(_p.x, _p.z, y, k.scale, solids, AMBIENT.koiClearance)) return false
  }
  return true
}

function loopClearSea(k: Koi): boolean {
  for (let i = 0; i < 20; i++) {
    loopPoint(k, (i / 20) * Math.PI * 2, _p)
    if (!insideScene(_p.x, _p.z, AMBIENT.sceneMargin)) return false
    if (hitsSolid(_p.x, _p.z, koiCruiseY(k), k.scale, seaSolids, AMBIENT.koiClearance)) return false
    for (let p = 0; p < pools.length; p++) {
      if (inUnion(_p.x, _p.z, pools[p].rects)) return false
    }
  }
  return true
}

function pierBox(t: { lat?: 1; x: number; z: number }): Rect {
  const c = cellCenter(t.lat ? 1 : 0, t.x, t.z)
  const h = 5 * TILE_SCALE
  return { x0: c.x - h, x1: c.x + h, z0: c.z - h, z1: c.z + h }
}

function pushTileBoxes(out: Rect[], t: Placed, waterY: number, pierOnlyDeep: boolean): void {
  const depth = t.y - waterY
  if (pierOnlyDeep && depth > 26) {
    out.push(pierBox(t))
    const boxes = tileWalkBoxes(t)
    // arms of the walkway, skipping the central pier (index 0)
    for (let i = 1; i < boxes.length; i++) out.push(boxes[i])
    return
  }
  const boxes = tileWalkBoxes(t)
  const grow = depth < 10 ? 10 : depth < 22 ? 5 : 1.4
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]
    out.push({ x0: b.x0 - grow, x1: b.x1 + grow, z0: b.z0 - grow, z1: b.z1 + grow })
  }
}

function collectPools(city: CityPlan): void {
  pools = []
  for (const p of city.pools ?? []) {
    const rects: Rect[] = p.pools.map(q => ({ x0: q.x - q.sx / 2, x1: q.x + q.sx / 2, z0: q.z - q.sz / 2, z1: q.z + q.sz / 2 }))
    if (!rects.length) continue
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (const r of rects) {
      if (r.x0 < x0) x0 = r.x0
      if (r.x1 > x1) x1 = r.x1
      if (r.z0 < z0) z0 = r.z0
      if (r.z1 > z1) z1 = r.z1
    }
    pools.push({ rects, waterY: cisternWaterY(p), shallow: p.kind === 'shallow', x0, x1, z0, z1 })
  }
}

function upgradedPlanTile(plan: VerticalPrototypePlan, city: CityPlan, index: number): Placed {
  const t = plan.tiles[index]
  const up = city.upgrades.find(u => u.index === index)
  if (!up) return t
  return { ...t, type: up.to, r: up.r }
}

function pushTileSolids(out: Solid[], t: Placed): void {
  const pier = pierBox(t)
  const deckTop = t.y + 0.5 * TILE_SCALE
  // Central pier runs from far below up through the deck.
  out.push({ ...pier, y0: t.y - 400, y1: deckTop })
  const boxes = tileWalkBoxes(t)
  const armBottom = t.y - ARCH_BAND
  for (let i = 1; i < boxes.length; i++) {
    const b = boxes[i]
    // Walkway arms are solid only from the arch underside up to the deck, so koi can swim under them.
    out.push({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y0: armBottom, y1: deckTop })
  }
}

function collectKoiSolids(plan: VerticalPrototypePlan, city: CityPlan): void {
  seaSolids = []
  for (let i = 0; i < plan.tiles.length; i++) pushTileSolids(seaSolids, upgradedPlanTile(plan, city, i))
  for (const t of city.tiles) {
    pushTileSolids(seaSolids, { type: t.type, r: t.r, x: t.x, z: t.z, y: t.y, order: 0, ...(t.lat ? { lat: 1 as const } : {}) })
  }
  for (const w of city.walls) {
    const b = cityWallBox(w)
    seaSolids.push({ ...b, y0: w.bottomY, y1: w.bottomY + 80 })
  }
  for (const p of city.pools ?? []) {
    for (const w of p.walls) {
      const b = cisternWallBox(w, TILE_SCALE)
      seaSolids.push({ ...b, y0: w.y - 80, y1: w.y + 2 })
    }
  }
  for (const r of city.roofs) {
    seaSolids.push({ x0: r.x - 22, x1: r.x + 22, z0: r.z - 22, z1: r.z + 22, y0: r.bottomY, y1: r.top + 0.6 })
  }

  cisternSolids = pools.map((pool, pi) => {
    const boxes: Solid[] = []
    const consider = (t: Placed) => {
      const before = boxes.length
      pushTileSolids(boxes, t)
      // Keep only pieces that reach this cistern, including arms whose pier is outside.
      for (let i = boxes.length - 1; i >= before; i--) {
        const b = boxes[i]
        const overlaps = b.x1 > pool.x0 - 3 && b.x0 < pool.x1 + 3 && b.z1 > pool.z0 - 3 && b.z0 < pool.z1 + 3
        if (!overlaps) boxes.splice(i, 1)
      }
    }
    for (let i = 0; i < plan.tiles.length; i++) consider(upgradedPlanTile(plan, city, i))
    for (const t of city.tiles) consider({ type: t.type, r: t.r, x: t.x, z: t.z, y: t.y, order: 0, ...(t.lat ? { lat: 1 as const } : {}) })
    const src = city.pools[pi]
    if (src) for (const w of src.walls) {
      const b = cisternWallBox(w, TILE_SCALE)
      boxes.push({ ...b, y0: w.y - 80, y1: w.y + 2 })
    }
    for (const w of city.walls) {
      const b = cityWallBox(w)
      if (b.x1 > pool.x0 - 2 && b.x0 < pool.x1 + 2 && b.z1 > pool.z0 - 2 && b.z0 < pool.z1 + 2) {
        boxes.push({ ...b, y0: w.bottomY, y1: w.bottomY + 80 })
      }
    }
    for (const r of city.roofs) {
      const b = { x0: r.x - 22, x1: r.x + 22, z0: r.z - 22, z1: r.z + 22 }
      if (b.x1 > pool.x0 - 2 && b.x0 < pool.x1 + 2 && b.z1 > pool.z0 - 2 && b.z0 < pool.z1 + 2) {
        boxes.push({ ...b, y0: r.bottomY, y1: r.top + 0.6 })
      }
    }
    return boxes
  })
}

function collectObstacles(plan: VerticalPrototypePlan, city: CityPlan, seaY = plan.stageWaters[0]): void {
  obstacleSeaY = seaY
  seaBoxes = []
  const tiles: Placed[] = plan.tiles
  for (const t of tiles) pushTileBoxes(seaBoxes, t, seaY, true)
  for (const t of city.tiles) {
    pushTileBoxes(seaBoxes, { type: t.type, r: t.r, x: t.x, z: t.z, y: t.y, order: 0, ...(t.lat ? { lat: 1 as const } : {}) }, seaY, true)
  }
  for (const w of city.walls) {
    if (w.bottomY < seaY + 1.5) seaBoxes.push(cityWallBox(w))
  }
  for (const p of city.pools ?? []) {
    for (const w of p.walls) seaBoxes.push(cisternWallBox(w, TILE_SCALE))
  }

  cisternBoxes = pools.map((pool, pi) => {
    const boxes: Rect[] = []
    const wy = pool.waterY
    const consider = (t: { lat?: 1; x: number; z: number; y: number; type: Placed['type']; r: number }) => {
      const placed: Placed = { type: t.type, r: t.r, x: t.x, z: t.z, y: t.y, order: 0, ...(t.lat ? { lat: 1 as const } : {}) }
      const pier = pierBox(t)
      const overlaps = pier.x1 > pool.x0 - 2 && pier.x0 < pool.x1 + 2 && pier.z1 > pool.z0 - 2 && pier.z0 < pool.z1 + 2
      if (overlaps) boxes.push(pier)
      // Walkway arms only block if the arch underside reaches the cistern water.
      if (t.y - ARCH_BAND < wy + 0.6) {
        const arms = tileWalkBoxes(placed)
        for (let i = 1; i < arms.length; i++) {
          const b = arms[i]
          if (b.x1 > pool.x0 - 1 && b.x0 < pool.x1 + 1 && b.z1 > pool.z0 - 1 && b.z0 < pool.z1 + 1) boxes.push(b)
        }
      }
    }
    for (const t of plan.tiles) consider(t)
    for (const t of city.tiles) consider(t)
    const src = city.pools[pi]
    if (src) for (const w of src.walls) boxes.push(cisternWallBox(w, TILE_SCALE))
    return boxes
  })
}

function tryCisternLoop(k: Koi, pool: Pool, boxes: Rect[]): boolean {
  const spanX = pool.x1 - pool.x0
  const spanZ = pool.z1 - pool.z0
  for (let attempt = 0; attempt < 80; attempt++) {
    k.cx = pool.x0 + rnd() * spanX
    k.cz = pool.z0 + rnd() * spanZ
    if (!inUnion(k.cx, k.cz, pool.rects)) continue
    const longX = spanX >= spanZ
    const major = Math.min(longX ? spanX : spanZ, 16) * (0.28 + rnd() * 0.22)
    const minor = Math.min(longX ? spanZ : spanX, 12) * (0.18 + rnd() * 0.16)
    k.ax = Math.max(2.2, longX ? major : minor)
    k.az = Math.max(1.6, longX ? minor : major)
    k.rot = longX ? 0 : Math.PI / 2
    k.figure8 = rnd() < 0.55
    if (loopClearPool(k, pool, boxes)) return true
  }
  // fallback: small circle near centre of the largest rect
  let best = pool.rects[0]
  let bestA = 0
  for (const r of pool.rects) {
    const a = (r.x1 - r.x0) * (r.z1 - r.z0)
    if (a > bestA) { bestA = a; best = r }
  }
  k.cx = (best.x0 + best.x1) / 2
  k.cz = (best.z0 + best.z1) / 2
  k.rot = 0
  k.figure8 = false
  for (const rad of [4, 3, 2.2, 1.5]) {
    k.ax = rad
    k.az = rad * 0.7
    if (loopClearPool(k, pool, boxes)) return true
  }
  return false
}

function trySeaLoop(k: Koi, px: number, pz: number): boolean {
  // Large lazy loops first; if the water around the player is crowded with piers, fall back to tighter loops.
  for (let attempt = 0; attempt < 90; attempt++) {
    const ang = rnd() * Math.PI * 2
    const dist = AMBIENT.seaNear + rnd() * (AMBIENT.seaFar - AMBIENT.seaNear)
    k.cx = px + Math.cos(ang) * dist
    k.cz = pz + Math.sin(ang) * dist
    const shrink = attempt < 45 ? 1 : 0.5
    k.ax = (3.5 + rnd() * 5) * shrink
    k.az = (2.4 + rnd() * 4) * shrink
    k.rot = rnd() * Math.PI
    k.figure8 = rnd() < 0.45
    if (loopClearSea(k)) return true
  }
  return false
}

/** Open water (sea or a cistern surface) at x,z for dragonflies: not inside a pier / wall footprint. */
function flySpotOk(x: number, z: number): boolean {
  if (!insideScene(x, z, AMBIENT.sceneMargin)) return false
  for (let p = 0; p < pools.length; p++) if (inUnion(x, z, pools[p].rects)) return true
  return !hitsBox(x, z, seaBoxes, AMBIENT.flyClearance)
}

/** Visible surface at x,z: a cistern keeps its own water once the sea has dropped to or below it; while the sea is higher, the sea covers it. */
function waterHeightAt(x: number, z: number, seaY: number): number {
  for (let p = 0; p < pools.length; p++) {
    if (inUnion(x, z, pools[p].rects)) return Math.max(seaY, pools[p].waterY)
  }
  return seaY
}

function cisternSurface(pool: Pool, seaY: number): number {
  return Math.max(seaY, pool.waterY)
}

/** Random open-water spot in the ring around the player. Returns false if none found. */
function sampleFlySpot(px: number, pz: number, out: { x: number; z: number }): boolean {
  for (let attempt = 0; attempt < 28; attempt++) {
    const ang = rnd() * Math.PI * 2
    const dist = AMBIENT.flyNear + rnd() * (AMBIENT.flyFar - AMBIENT.flyNear)
    const x = px + Math.cos(ang) * dist
    const z = pz + Math.sin(ang) * dist
    if (flySpotOk(x, z)) { out.x = x; out.z = z; return true }
  }
  // Fall back to the precomputed candidates nearest the ring.
  const i = pickFlyPoint(px, pz, AMBIENT.flyNear, AMBIENT.flyFar)
  if (i < 0) return false
  out.x = flyPtsX[i]; out.z = flyPtsZ[i]
  return true
}
const _spot = { x: 0, z: 0 }

/** Rest-pose vertical extents of the koi model, metres, before scale. */
const KOI_TOP = 0.287
const KOI_BOT = 0.150
const KOI_NOSE = 0.62

/** Cruising depth in [min, max], clamped so the dorsal stays under the surface and the belly stays above plane 2. */
function cruiseDepth(scale: number, min: number, max: number): number {
  const plane2 = LAYERED_WATER.depths[0]
  const lo = Math.max(min, KOI_TOP * scale + 0.05)
  const hi = Math.min(max, plane2 - KOI_BOT * scale - 0.06)
  if (hi <= lo) return (lo + hi) * 0.5
  return lo + rnd() * (hi - lo)
}

function placeSeaKoi(k: Koi, px: number, pz: number): void {
  k.track.on = false
  k.cistern = false
  k.pool = -1
  k.depth = cruiseDepth(k.scale, AMBIENT.seaDepthMin, AMBIENT.seaDepthMax)
  k.omega = (Math.PI * 2) / (AMBIENT.seaLoopSecondsMin + rnd() * (AMBIENT.seaLoopSecondsMax - AMBIENT.seaLoopSecondsMin))
  k.phase = rnd() * Math.PI * 2
  k.active = trySeaLoop(k, px, pz)
}

let prebuiltFlyPts: number[] | null = null
export function setPrebuiltFlyPoints(flatXZ: number[] | null): void {
  prebuiltFlyPts = flatXZ
}

function buildFlyPoints(plan: VerticalPrototypePlan): void {
  if (prebuiltFlyPts && prebuiltFlyPts.length >= 2) {
    const n = Math.min(480, Math.floor(prebuiltFlyPts.length / 2))
    const xs = new Float64Array(n)
    const zs = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      xs[i] = prebuiltFlyPts[i * 2]
      zs[i] = prebuiltFlyPts[i * 2 + 1]
    }
    flyPtsX = xs; flyPtsZ = zs; flyPtsN = n
    prebuiltFlyPts = null
    return
  }
  const cap = 480
  const xs = new Float64Array(cap)
  const zs = new Float64Array(cap)
  let n = 0
  // cistern interiors
  for (const pool of pools) {
    for (let i = 0; i < 18 && n < cap; i++) {
      const x = pool.x0 + rnd() * (pool.x1 - pool.x0)
      const z = pool.z0 + rnd() * (pool.z1 - pool.z0)
      if (!inUnion(x, z, pool.rects)) continue
      xs[n] = x; zs[n] = z; n++
    }
  }
  // sea samples across the scene, kept if open water
  for (let i = 0; i < 2500 && n < cap; i++) {
    const x = AMBIENT.sceneMargin + rnd() * (sceneSize - 2 * AMBIENT.sceneMargin)
    const z = AMBIENT.sceneMargin + rnd() * (sceneSize - 2 * AMBIENT.sceneMargin)
    if (hitsBox(x, z, seaBoxes, AMBIENT.flyClearance)) continue
    let inPool = false
    for (let p = 0; p < pools.length; p++) if (inUnion(x, z, pools[p].rects)) { inPool = true; break }
    if (inPool) continue
    xs[n] = x; zs[n] = z; n++
  }
  flyPtsX = xs; flyPtsZ = zs; flyPtsN = n
}

function pickFlyPoint(px: number, pz: number, near: number, far: number): number {
  if (flyPtsN === 0) return -1
  for (let attempt = 0; attempt < 24; attempt++) {
    const i = Math.floor(rnd() * flyPtsN)
    const d = Math.hypot(flyPtsX[i] - px, flyPtsZ[i] - pz)
    if (d >= near && d <= far) return i
  }
  let best = -1
  let bestD = Infinity
  for (let i = 0; i < flyPtsN; i++) {
    const d = Math.hypot(flyPtsX[i] - px, flyPtsZ[i] - pz)
    if (d >= near && d <= far && d < bestD) { bestD = d; best = i }
  }
  return best
}

function segmentClear(x0: number, z0: number, x1: number, z1: number): boolean {
  for (let i = 1; i < 6; i++) {
    const t = i / 6
    const x = x0 + (x1 - x0) * t
    const z = z0 + (z1 - z0) * t
    if (hitsBox(x, z, seaBoxes, 0.4)) {
      // allow if both ends are inside the same cistern (piers are the concern, sea boxes include piers)
      let ok = false
      for (let p = 0; p < pools.length; p++) {
        if (inUnion(x0, z0, pools[p].rects) && inUnion(x1, z1, pools[p].rects) && inUnion(x, z, pools[p].rects)) { ok = true; break }
      }
      if (!ok) return false
    }
  }
  return true
}

/** Animals of the last world, used again by the next one. */
let spareAnimals: Entity[] = []
function spawnEntity(src: string, scale: number): Entity {
  const i = spareAnimals.findIndex(k => GltfContainer.get(k).src === src)
  if (i >= 0) return spareAnimals.splice(i, 1)[0]
  const e = engine.addEntity()
  Transform.create(e, {
    position: { x: 0, y: -50, z: 0 },
    scale: { x: scale, y: scale, z: scale },
  })
  GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  return e
}

const _pl = { x: 0, y: 0, z: 0 }
let teleportPlayer: { x: number; y: number; z: number } | null = null
function playerPos(): { x: number; y: number; z: number } {
  if (teleportPlayer) {
    _pl.x = teleportPlayer.x; _pl.y = teleportPlayer.y; _pl.z = teleportPlayer.z
    return _pl
  }
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (t) { _pl.x = t.position.x; _pl.y = t.position.y; _pl.z = t.position.z }
  else { _pl.x = sceneSize / 2; _pl.y = 20; _pl.z = sceneSize / 2 }
  return _pl
}

function startFlyMove(f: Fly, state: number, tx: number, ty: number, tz: number, dur: number): void {
  f.state = state
  f.t = 0
  f.dur = dur
  f.x0 = f.x; f.y0 = f.y; f.z0 = f.z
  f.x1 = tx; f.y1 = ty; f.z1 = tz
  // control point offset perpendicular for a curved dart
  const dx = tx - f.x, dz = tz - f.z
  const len = Math.hypot(dx, dz) || 1
  const side = (rnd() < 0.5 ? -1 : 1) * (1.2 + rnd() * 2.2)
  f.cx = (f.x + tx) / 2 + (-dz / len) * side
  f.cz = (f.z + tz) / 2 + (dx / len) * side
}

function chooseNextFly(f: Fly, px: number, pz: number): void {
  const glide = rnd() < AMBIENT.glideChance
  const i = sampleFlySpot(px, pz, _spot) ? 0 : -1
  if (i < 0) {
    f.state = 0
    f.t = 0
    f.dur = AMBIENT.hoverSecondsMin
    return
  }
  let tx = _spot.x, tz = _spot.z
  const water = waterHeightAt(tx, tz, getWaterLevel())
  f.baseY = water
  const ty = water + AMBIENT.flyAboveMin + rnd() * (AMBIENT.flyAboveMax - AMBIENT.flyAboveMin)
  if (!segmentClear(f.x, f.z, tx, tz)) {
    f.state = 0
    f.t = 0
    f.dur = 0.8 + rnd()
    return
  }
  if (glide) startFlyMove(f, 2, tx, ty, tz, AMBIENT.glideSecondsMin + rnd() * (AMBIENT.glideSecondsMax - AMBIENT.glideSecondsMin))
  else startFlyMove(f, 1, tx, ty, tz, AMBIENT.dartSecondsMin + rnd() * (AMBIENT.dartSecondsMax - AMBIENT.dartSecondsMin))
}

function respawnFly(f: Fly, px: number, pz: number): void {
  if (!sampleFlySpot(px, pz, _spot)) { f.active = false; vanish(f.e, f.track); return }
  f.active = true
  f.track.on = false
  f.x = _spot.x
  f.z = _spot.z
  f.baseY = waterHeightAt(f.x, f.z, getWaterLevel())
  f.y = f.baseY + AMBIENT.flyAboveMin + rnd() * (AMBIENT.flyAboveMax - AMBIENT.flyAboveMin)
  f.state = 0
  f.t = 0
  f.dur = AMBIENT.hoverSecondsMin + rnd() * (AMBIENT.hoverSecondsMax - AMBIENT.hoverSecondsMin)
  f.phase = rnd() * Math.PI * 2
  f.yaw = rnd() * Math.PI * 2
}


let playerWasInWater = false
let prevPlayerX = 0
let prevPlayerZ = 0
let havePrevPlayer = false

function setSwimSpeed(k: Koi, speed: number): void {
  const clip = Animator.getClipOrNull(k.e, 'Swim')
  if (clip && Math.abs((clip.speed ?? 1) - speed) > 0.01) clip.speed = speed
}

function poolIndexAt(x: number, z: number): number {
  for (let i = 0; i < pools.length; i++) if (inUnion(x, z, pools[i].rects)) return i
  return -1
}

function fleePointOk(k: Koi, x: number, z: number): boolean {
  const pad = AMBIENT.koiClearance
  const y = k.y > -40 + BEVY_TEST_Y_OFFSET ? k.y : koiCruiseY(k)
  if (k.cistern) {
    const pool = pools[k.pool]
    if (!safeInPool(x, z, pool, pad)) return false
    if (hitsSolid(x, z, y, k.scale, cisternSolids[k.pool] ?? [], pad)) return false
    return true
  }
  if (!insideScene(x, z, AMBIENT.sceneMargin)) return false
  if (hitsSolid(x, z, y, k.scale, seaSolids, pad)) return false
  for (let i = 0; i < pools.length; i++) if (inUnion(x, z, pools[i].rects)) return false
  return true
}

function angleDelta(from: number, to: number): number {
  let d = to - from
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

function startFlee(k: Koi, px: number, pz: number): void {
  if (k.rise !== 0) {
    const surfLift = k.y - ((k.cistern ? cisternSurface(pools[k.pool], getWaterLevel()) : getWaterLevel()) - k.depth)
    k.dipFrom = Math.max(0, surfLift)
    k.dip = AMBIENT.koiFleeDipSeconds
    k.rise = 0
    k.riseT = 0
    k.kissed = false
    k.riseCool = AMBIENT.koiRiseGapMin + rnd() * (AMBIENT.koiRiseGapMax - AMBIENT.koiRiseGapMin)
  }
  let away = Math.atan2(k.x - px, k.z - pz)
  if ((k.x - px) * (k.x - px) + (k.z - pz) * (k.z - pz) < 1e-4) away = k.yaw + Math.PI
  k.fleeYaw = away
  k.fleeDur = AMBIENT.koiFleeSecondsMin + rnd() * (AMBIENT.koiFleeSecondsMax - AMBIENT.koiFleeSecondsMin)
  k.flee = k.fleeDur
  k.fleeAnim = AMBIENT.koiFleeAnimMin + rnd() * (AMBIENT.koiFleeAnimMax - AMBIENT.koiFleeAnimMin)
  k.spookCool = 0
}

/** Put the cruise loop through the current position, tangent to the current heading, without snapping. */
function reanchorLoop(k: Koi): void {
  const heading = k.yaw
  const rot = -heading
  const trySize = (ax: number, az: number): boolean => {
    k.figure8 = false
    k.phase = 0
    k.rot = rot
    k.ax = ax
    k.az = az
    k.cx = k.x - ax * Math.cos(rot)
    k.cz = k.z - ax * Math.sin(rot)
    if (k.cistern) return loopClearPool(k, pools[k.pool], cisternBoxes[k.pool])
    return loopClearSea(k)
  }
  const sizes = [4.2, 3.2, 2.4, 1.6, 1.1]
  for (let i = 0; i < sizes.length; i++) {
    if (trySize(sizes[i], sizes[i] * 0.7)) return
  }
  // Last resort: a tiny loop around the current spot so the fish does not jump back.
  k.figure8 = false
  k.phase = 0
  k.rot = rot
  k.ax = 0.35
  k.az = 0.25
  k.cx = k.x - k.ax * Math.cos(rot)
  k.cz = k.z - k.ax * Math.sin(rot)
}

function stepFlee(k: Koi, dt: number, px: number, pz: number): void {
  const u = 1 - Math.max(0, k.flee) / Math.max(0.05, k.fleeDur)
  const speed = AMBIENT.koiFleeSpeed * (1 - 0.72 * u * u)
  let away = Math.atan2(k.x - px, k.z - pz)
  if ((k.x - px) * (k.x - px) + (k.z - pz) * (k.z - pz) < 0.04) away = k.fleeYaw
  // Prefer continuing away, but bend if that heading runs into a pier, wall, or pool edge.
  const candidates = [away, k.fleeYaw, away + 0.55, away - 0.55, away + 1.1, away - 1.1, away + 1.7, away - 1.7, away + Math.PI]
  let chosen = k.fleeYaw
  let found = false
  for (let i = 0; i < candidates.length; i++) {
    const h = candidates[i]
    const look = Math.max(3.2, speed * dt + 2.4)
    const nx = k.x + Math.sin(h) * look
    const nz = k.z + Math.cos(h) * look
    if (fleePointOk(k, nx, nz)) { chosen = h; found = true; break }
  }
  if (found) k.fleeYaw = chosen
  if (!found || Math.abs(angleDelta(away, chosen)) > 0.4) maybeStartDive(k)
  const turn = angleDelta(k.yaw, k.fleeYaw)
  const maxTurn = 4.2 * dt
  k.yaw += Math.max(-maxTurn, Math.min(maxTurn, turn))
  if (found) {
    const nx = k.x + Math.sin(k.yaw) * speed * dt
    const nz = k.z + Math.cos(k.yaw) * speed * dt
    if (fleePointOk(k, nx, nz)) {
      k.x = nx
      k.z = nz
    }
  }
  k.flee -= dt
  const animU = Math.min(1, Math.max(0, 1 - Math.max(0, k.flee) / Math.max(0.05, k.fleeDur)))
  const anim = k.fleeAnim + (k.cruiseSpeed - k.fleeAnim) * (animU * animU)
  setSwimSpeed(k, k.flee > 0 ? anim : k.cruiseSpeed)
  if (k.flee <= 0) {
    k.flee = 0
    setSwimSpeed(k, k.cruiseSpeed)
    k.spookCool = AMBIENT.koiSpookCooldown
    reanchorLoop(k)
  }
}


function solidsFor(k: Koi): Solid[] {
  return k.cistern ? (cisternSolids[k.pool] ?? []) : seaSolids
}

function pointBlocked(k: Koi, x: number, z: number, y: number): boolean {
  if (k.cistern) {
    const pool = pools[k.pool]
    if (!pool || !safeInPool(x, z, pool, AMBIENT.koiClearance)) return true
  } else if (!insideScene(x, z, AMBIENT.sceneMargin)) return true
  return hitsSolid(x, z, y, k.scale, solidsFor(k), AMBIENT.koiClearance)
}

function maybeStartDive(k: Koi): void {
  if (k.avoid > 0) return
  if (rnd() > 0.42) return
  k.avoid = 1
  k.avoidT = 0
  k.avoidDur = 3.2 + rnd() * 1.6
  const target = 1.5 + rnd() * 0.7
  k.avoidDrop = Math.max(0.4, target - k.depth)
}

/** Push a koi out of any padded solid it overlaps, and off a crossed segment. */
function clampKoi(k: Koi, prevX: number, prevZ: number): boolean {
  let pushed = false
  const y = k.y > -40 + BEVY_TEST_Y_OFFSET ? k.y : koiCruiseY(k)
  const boxes = solidsFor(k)
  const pad = AMBIENT.koiClearance
  // If the step crossed a solid, pull back to the previous point first.
  const jumped = Math.hypot(k.x - prevX, k.z - prevZ) > 12
  if (!jumped && !pointBlocked(k, prevX, prevZ, y)) {
    for (let s = 1; s <= 4; s++) {
      const u = s / 5
      const x = prevX + (k.x - prevX) * u
      const z = prevZ + (k.z - prevZ) * u
      if (pointBlocked(k, x, z, y)) {
        k.x = prevX
        k.z = prevZ
        pushed = true
        break
      }
    }
  }
  for (let iter = 0; iter < 6; iter++) {
    let best: Solid | null = null
    let bestPen = Infinity
    let axis = 0
    let dir = 1
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i]
      if (!bodyOverlapsSolid(y, k.scale, b)) continue
      const x0 = b.x0 - pad, x1 = b.x1 + pad, z0 = b.z0 - pad, z1 = b.z1 + pad
      if (k.x < x0 || k.x > x1 || k.z < z0 || k.z > z1) continue
      const left = k.x - x0
      const right = x1 - k.x
      const down = k.z - z0
      const up = z1 - k.z
      const m = Math.min(left, right, down, up)
      if (m < bestPen) {
        bestPen = m
        best = b
        if (m === left) { axis = 0; dir = -1 }
        else if (m === right) { axis = 0; dir = 1 }
        else if (m === down) { axis = 1; dir = -1 }
        else { axis = 1; dir = 1 }
      }
    }
    if (!best) break
    const eps = 0.04
    if (axis === 0) k.x = dir < 0 ? best.x0 - pad - eps : best.x1 + pad + eps
    else k.z = dir < 0 ? best.z0 - pad - eps : best.z1 + pad + eps
    pushed = true
  }
  if (k.cistern) {
    const pool = pools[k.pool]
    if (pool && !safeInPool(k.x, k.z, pool, AMBIENT.koiClearance)) {
      // Step back toward the previous point, then toward the pool centre, until inside the inset.
      if (safeInPool(prevX, prevZ, pool, AMBIENT.koiClearance) && !hitsSolid(prevX, prevZ, y, k.scale, boxes, AMBIENT.koiClearance)) {
        k.x = prevX
        k.z = prevZ
        pushed = true
      } else {
        const cx = (pool.x0 + pool.x1) / 2
        const cz = (pool.z0 + pool.z1) / 2
        for (let s = 1; s <= 12; s++) {
          const u = s / 12
          const x = k.x + (cx - k.x) * u
          const z = k.z + (cz - k.z) * u
          if (safeInPool(x, z, pool, AMBIENT.koiClearance) && !hitsSolid(x, z, y, k.scale, boxes, AMBIENT.koiClearance)) {
            k.x = x
            k.z = z
            pushed = true
            break
          }
        }
      }
      if (!safeInPool(k.x, k.z, pool, AMBIENT.koiClearance) || hitsSolid(k.x, k.z, y, k.scale, boxes, AMBIENT.koiClearance)) {
        let found = false
        for (let rad = 1; rad <= 18 && !found; rad += 1) {
          for (let a = 0; a < 16; a++) {
            const ang = a * Math.PI / 8
            const x = k.x + Math.cos(ang) * rad
            const z = k.z + Math.sin(ang) * rad
            if (!safeInPool(x, z, pool, AMBIENT.koiClearance)) continue
            if (hitsSolid(x, z, y, k.scale, boxes, AMBIENT.koiClearance)) continue
            k.x = x
            k.z = z
            pushed = true
            found = true
            break
          }
        }
      }
    }
  } else if (hitsSolid(k.x, k.z, y, k.scale, boxes, AMBIENT.koiClearance)) {
    let found = false
    for (let rad = 1; rad <= 22 && !found; rad += 1) {
      for (let a = 0; a < 16; a++) {
        const ang = a * Math.PI / 8
        const x = k.x + Math.cos(ang) * rad
        const z = k.z + Math.sin(ang) * rad
        if (!insideScene(x, z, AMBIENT.sceneMargin)) continue
        if (hitsSolid(x, z, y, k.scale, boxes, AMBIENT.koiClearance)) continue
        let inPool = false
        for (let p = 0; p < pools.length; p++) if (inUnion(x, z, pools[p].rects)) { inPool = true; break }
        if (inPool) continue
        k.x = x
        k.z = z
        pushed = true
        found = true
        break
      }
    }
  }
  if (pointBlocked(k, k.x, k.z, y)) {
    const ox = k.x, oz = k.z
    let found = false
    for (let rad = 0.8; rad <= 28 && !found; rad += 0.8) {
      for (let a = 0; a < 24; a++) {
        const ang = a * Math.PI / 12
        const x = ox + Math.cos(ang) * rad
        const z = oz + Math.sin(ang) * rad
        if (pointBlocked(k, x, z, y)) continue
        k.x = x
        k.z = z
        pushed = true
        found = true
        break
      }
    }
  }
  if (pushed) maybeStartDive(k)
  return pushed
}

function avoidDiveOffset(k: Koi, dt: number): { drop: number; pitch: number } {
  if (k.avoid <= 0) return { drop: 0, pitch: 0 }
  k.avoidT += dt
  const u = Math.min(1, k.avoidT / k.avoidDur)
  // Ease down over the first third, hold, then ease back up.
  let w = 0
  if (u < 0.32) {
    const s = u / 0.32
    w = s * s * (3 - 2 * s)
  } else if (u < 0.62) w = 1
  else {
    const s = (u - 0.62) / 0.38
    w = 1 - s * s * (3 - 2 * s)
  }
  if (u >= 1) {
    k.avoid = 0
    k.avoidT = 0
    w = 0
  }
  return { drop: k.avoidDrop * w, pitch: 0.18 * w }
}

function updateKoi(dt: number, px: number, pz: number, py: number, seaY: number, seaV: number): void {
  const playerPool = poolIndexAt(px, pz)
  const localWater = playerPool >= 0 ? cisternSurface(pools[playerPool], seaY) : seaY
  const inWater = py <= localWater + AMBIENT.koiWaterEntryAbove && py >= localWater - 2.4
  const entered = inWater && havePrevPlayer && !playerWasInWater
  let playerMove = 0
  if (havePrevPlayer && dt > 1e-4) playerMove = Math.hypot(px - prevPlayerX, pz - prevPlayerZ) / dt
  playerWasInWater = inWater
  prevPlayerX = px
  prevPlayerZ = pz
  havePrevPlayer = true
  for (let i = 0; i < koi.length; i++) {
    const k = koi[i]
    if (!k.cistern && k.active) {
      const d = Math.hypot(k.cx - px, k.cz - pz)
      if (d > AMBIENT.seaRecycle) {
        placeSeaKoi(k, px, pz)
        k.rise = 0
        k.riseT = 0
        k.flee = 0
        k.dip = 0
        setSwimSpeed(k, k.cruiseSpeed)
        k.riseCool = AMBIENT.koiRiseGapMin + rnd() * (AMBIENT.koiRiseGapMax - AMBIENT.koiRiseGapMin)
      }
    }
    if (!k.active) { vanish(k.e, k.track); continue }
    let lead = advance(k.track, dt)
    const s = k.track.shown, fresh = !k.track.on
    if (inWater && k.flee <= 0 && k.spookCool <= 0) {
      const sameBody = k.cistern ? playerPool === k.pool : playerPool < 0
      if (sameBody) {
        const dist = fresh ? Infinity : Math.hypot(s.x - px, s.z - pz)
        const splash = entered && dist <= AMBIENT.koiSpookEntryRadius
        const swimNear = playerMove >= AMBIENT.koiSpookSwimSpeed && dist <= AMBIENT.koiSpookSwimRadius
        if (splash || swimNear) {
          // From where it is seen, not from where it was going.
          k.x = s.x; k.y = s.y; k.z = s.z; k.yaw = s.yaw
          lead = 0
          startFlee(k, px, pz)
        }
      }
    }
    const S = AMBIENT.stepS, calm = k.flee > 0 || k.dip > 0 ? S.flee : k.rise ? S.rise : fresh ? S.cruise * (0.5 + rnd() * 0.5) : S.cruise
    const step = Math.abs(seaV) > 0.01 ? Math.min(calm, S.drain) : calm
    if (lead >= dt && !(step < calm && lead > step)) continue
    // Catch up with the picture and go one step further.
    const think = Math.max(0, step - lead), n = Math.max(1, Math.ceil(think / 0.07))
    let pitch = 0
    k.wag = -k.wag
    for (let q = 1; q <= n; q++) { ahead = Math.max(0, lead) + think * q / n; pitch = thinkKoi(k, think / n, px, pz, seaY + seaV * step) }
    const wag = k.flee > 0 ? 0 : k.wag * AMBIENT.yawSwayDeg * Math.PI / 180 * (step < S.cruise * 0.9 ? 0.5 : 1)
    glide(k.e, k.track, { x: k.x, y: k.y, z: k.z, yaw: k.yaw + wag, pitch }, Math.max(step, lead), k.scale)
  }
}

/** One step of a koi's own time. Returns its pitch. */
function thinkKoi(k: Koi, dt: number, px: number, pz: number, seaY: number): number {
    const prevX = k.x
    const prevZ = k.z
    if (k.spookCool > 0) k.spookCool -= dt
    if (k.flee > 0) {
      stepFlee(k, dt, px, pz)
    } else {
      k.phase += k.omega * dt
      loopPoint(k, k.phase, _p)
      loopPoint(k, k.phase + 0.08, _q)
      const vx = _q.x - _p.x, vz = _q.z - _p.z
      const heading = Math.atan2(vx, vz)
      k.x = _p.x
      k.z = _p.z
      k.yaw = heading
    }
    if (clampKoi(k, prevX, prevZ) && k.flee <= 0) reanchorLoop(k)
    if (k.cistern) {
      k.y = cisternSurface(pools[k.pool], seaY) - k.depth
    } else {
      k.y = seaY - k.depth
    }
    if (clampKoi(k, k.x, k.z) && k.flee <= 0) reanchorLoop(k)
    // Occasional surface rise: ease up, kiss the surface, ease back to cruising depth.
    let lift = 0
    let pitch = 0
    const surf = k.cistern ? cisternSurface(pools[k.pool], seaY) : seaY
    if (k.flee > 0 || k.dip > 0) {
      if (k.dip > 0) {
        k.dip -= dt
        const u = Math.max(0, k.dip) / AMBIENT.koiFleeDipSeconds
        lift = k.dipFrom * u * u * (3 - 2 * u)
        if (k.dip <= 0) { k.dip = 0; lift = 0 }
      }
    } else if (k.rise === 0) {
      k.riseCool -= dt
      if (k.riseCool <= 0) {
        k.rise = 1
        k.riseT = 0
        k.riseDur = AMBIENT.koiRiseUpMin + rnd() * (AMBIENT.koiRiseUpMax - AMBIENT.koiRiseUpMin)
        k.downDur = AMBIENT.koiRiseDownMin + rnd() * (AMBIENT.koiRiseDownMax - AMBIENT.koiRiseDownMin)
        k.risePitch = (10 + rnd() * 5) * Math.PI / 180
        k.kissed = false
      }
    } else {
      k.riseT += dt
      const peakY = surf - KOI_TOP * k.scale + AMBIENT.koiKissBreak
      const cruiseY = surf - k.depth
      const span = Math.max(0, peakY - cruiseY)
      if (k.rise === 1) {
        const u = Math.min(1, k.riseT / k.riseDur)
        const s = u * u * (3 - 2 * u)
        lift = span * s
        // Pitch follows the lift, so the tail is still level while the fish is at cruising depth.
        pitch = -k.risePitch * Math.sin((span > 1e-4 ? lift / span : 0) * Math.PI)
        if (u >= 1) {
          if (!k.kissed) {
            k.kissed = true
            const dx = k.x - px, dz = k.z - pz
            if (dx * dx + dz * dz < AMBIENT.koiRippleNear * AMBIENT.koiRippleNear) {
              const nose = KOI_NOSE * k.scale
              const rx = k.x + Math.sin(k.yaw) * nose
              const rz = k.z + Math.cos(k.yaw) * nose
              const rad = AMBIENT.koiRippleRadiusMin + rnd() * (AMBIENT.koiRippleRadiusMax - AMBIENT.koiRippleRadiusMin)
              kisses.push({ at: clock + ahead, x: rx, z: rz, r: rad })
            }
          }
          k.rise = 2
          k.riseT = 0
        }
      } else {
        const u = Math.min(1, k.riseT / k.downDur)
        const s = u * u * (3 - 2 * u)
        lift = span * (1 - s)
        pitch = k.risePitch * Math.sin((span > 1e-4 ? lift / span : 0) * Math.PI)
        if (u >= 1) {
          k.rise = 0
          k.riseT = 0
          lift = 0
          pitch = 0
          k.riseCool = AMBIENT.koiRiseGapMin + rnd() * (AMBIENT.koiRiseGapMax - AMBIENT.koiRiseGapMin)
        }
      }
    }
    k.y += lift
    const dive = avoidDiveOffset(k, dt)
    if (dive.drop > 0 && k.rise === 0) {
      k.y -= dive.drop
      pitch += dive.pitch
    }
    return pitch
}

function followFlyWater(seaY: number): void {
  for (let i = 0; i < flies.length; i++) {
    const f = flies[i]
    if (!f.active) continue
    const water = waterHeightAt(f.x, f.z, seaY)
    const dy = water - f.baseY
    if (Math.abs(dy) < 1e-4) continue
    f.baseY = water
    f.y += dy
    f.y0 += dy
    f.y1 += dy
  }
}

function setFlyAudio(f: Fly, on: boolean, volume: number, pitch: number): void {
  const a = AudioSource.getMutableOrNull(f.e)
  if (!a) return
  if (a.playing !== on) a.playing = on
  if (Math.abs((a.volume ?? 0) - volume) > 0.02) a.volume = volume
  if (Math.abs((a.pitch ?? 1) - pitch) > 0.01) a.pitch = pitch
  f.audioOn = on
  f.audioVol = volume
  f.audioPitch = pitch
}

function updateFlyAudio(f: Fly, px: number, py: number, pz: number): void {
  if (!f.visiting || !f.active) {
    if (f.audioOn) setFlyAudio(f, false, 0, 1)
    return
  }
  const dx = f.x - px, dy = f.y - py, dz = f.z - pz
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
  if (dist >= AMBIENT.flyAudioRange) {
    if (f.audioOn || f.audioVol !== 0) setFlyAudio(f, false, 0, 1)
    return
  }
  const fall = 1 - dist / AMBIENT.flyAudioRange
  const volume = AMBIENT.flyAudioMaxVolume * fall * fall
  const pitch = f.state === 1 ? AMBIENT.flyAudioDartPitch : 1
  setFlyAudio(f, volume > 0.001, volume, pitch)
}

function updateFlies(dt: number, px: number, pz: number, py: number, seaV: number): void {
  for (let i = 0; i < flies.length; i++) {
    const f = flies[i]
    f.visitT -= dt
    if (!f.visiting) {
      if (f.visitT > 0) { vanish(f.e, f.track); updateFlyAudio(f, px, py, pz); continue }
      // A visit begins: appear somewhere in the far ring.
      respawnFly(f, px, pz)
      if (!f.active) { f.visitT = 2; vanish(f.e, f.track); updateFlyAudio(f, px, py, pz); continue }
      f.visiting = true
      f.visitT = AMBIENT.flyVisitSecondsMin + rnd() * (AMBIENT.flyVisitSecondsMax - AMBIENT.flyVisitSecondsMin)
    } else if (f.visitT <= 0) {
      f.visiting = false
      f.visitT = AMBIENT.flyGapSecondsMin + rnd() * (AMBIENT.flyGapSecondsMax - AMBIENT.flyGapSecondsMin)
      vanish(f.e, f.track)
      updateFlyAudio(f, px, py, pz)
      continue
    }
    if (f.active) {
      const d = Math.hypot(f.x - px, f.z - pz)
      if (d > AMBIENT.flyRecycle) respawnFly(f, px, pz)
    } else {
      respawnFly(f, px, pz)
    }
    updateFlyAudio(f, px, py, pz)
    if (!f.active) continue
    const lead = advance(f.track, dt), S = AMBIENT.stepS, was = f.state
    if (lead >= dt) continue
    const want = Math.abs(seaV) > 0.01 ? Math.min(S.drain, S.dart) : was === 1 ? S.dart : was === 2 ? S.glide : S.hover
    let pitch = 0, done = 0
    // A new move starts a new line, so that it keeps its corner.
    for (const think = Math.max(0.01, want - lead); done < think - 1e-6 && f.state === was;) { const h = Math.min(0.06, think - done); pitch = thinkFly(f, h, px, pz); done += h }
    glide(f.e, f.track, { x: f.x, y: f.y + f.bob, z: f.z, yaw: f.yaw, pitch }, Math.max(0.03, lead + done), f.scale)
  }
}

/** One step of a dragonfly's own time. Returns its pitch. */
function thinkFly(f: Fly, dt: number, px: number, pz: number): number {
    f.t += dt
    f.time += dt
    f.bob = 0
    let pitch = 0
    if (f.state === 0) {
      f.bob = Math.sin(f.time * 3.1 + f.phase) * 0.12
      pitch = Math.sin(f.time * 2.2 + f.phase) * 0.08
      if (f.t >= f.dur) chooseNextFly(f, px, pz)
      return pitch
    }
    const u = Math.min(1, f.t / Math.max(0.05, f.dur))
    const omu = 1 - u
    // quadratic bezier
    const x = omu * omu * f.x0 + 2 * omu * u * f.cx + u * u * f.x1
    const z = omu * omu * f.z0 + 2 * omu * u * f.cz + u * u * f.z1
    const y = omu * f.y0 + u * f.y1 + Math.sin(u * Math.PI) * (f.state === 2 ? 0.15 : 0.35)
    const tx = 2 * omu * (f.cx - f.x0) + 2 * u * (f.x1 - f.cx)
    const tz = 2 * omu * (f.cz - f.z0) + 2 * u * (f.z1 - f.cz)
    if (tx * tx + tz * tz > 1e-6) f.yaw = Math.atan2(tx, tz)
    f.x = x; f.y = y; f.z = z
    pitch = f.state === 1 ? -0.12 : -0.04
    if (u >= 1) {
      f.state = 0
      f.t = 0
      f.dur = AMBIENT.hoverSecondsMin + rnd() * (AMBIENT.hoverSecondsMax - AMBIENT.hoverSecondsMin)

    }
    return pitch
}

/** Generation swap: spawn and place the incoming state's koi at the restored water height in the same frame. */
export function syncAmbientLifeForTeleport(x: number, y: number, z: number): void {
  if (!built) return
  teleportPlayer = { x, y, z }
  try {
    ambientWaitFrames = 0
    const queue = ambientSpawnQueue
    ambientSpawnQueue = []
    for (const spawn of queue) spawn()
    havePrevPlayer = false
    ambientSystem(0)
  } finally {
    teleportPlayer = null
  }
}

function ambientSystem(dt: number): void {
  if (!built) return
  if (dt > 0.1) dt = 0.1
  clock += dt
  const p = playerPos()
  const seaY = getWaterLevel()
  const ver = getWaterLevelVersion()
  if (ver !== waterVersion) waterVersion = ver
  // Drain animation moves getWaterLevel() every frame but does not bump the version.
  // Rebuild sea obstacles for the live height so newly exposed piers and walls are avoided.
  if (planRef && cityRef && !(Math.abs(seaY - obstacleSeaY) < 0.3)) {
    collectObstacles(planRef, cityRef, seaY)
    for (let i = 0; i < koi.length; i++) {
      const k = koi[i]
      if (!k.active) continue
      if (k.cistern) {
        if (!fleePointOk(k, k.x, k.z)) {
          clampKoi(k, k.x, k.z)
          if (!fleePointOk(k, k.x, k.z)) {
            k.active = tryCisternLoop(k, pools[k.pool], cisternBoxes[k.pool])
            if (k.active) {
              loopPoint(k, k.phase, _p)
              k.x = _p.x
              k.z = _p.z
            }
          }
        }
        continue
      }
      const loopBlocked = !loopClearSea(k)
      const hereBlocked = !fleePointOk(k, k.x, k.z)
      if (loopBlocked || hereBlocked) {
        placeSeaKoi(k, p.x, p.z)
        k.flee = 0
        k.dip = 0
        k.rise = 0
        k.riseT = 0
        setSwimSpeed(k, k.cruiseSpeed)
      }
    }
  }
  if (ambientWaitFrames > 0) {
    ambientWaitFrames--
  } else if (ambientSpawnQueue.length) {
    const n = Math.min(3, ambientSpawnQueue.length)
    for (let i = 0; i < n; i++) ambientSpawnQueue.shift()!()
  }
  // How fast the water moves, to be level with it at the end of a tween. A jump is no speed: then they start anew.
  const moved = seaY - lastSea, jump = !(Math.abs(moved) < 3), seaV = jump || dt < 1e-4 ? 0 : moved / dt
  if (jump) for (const a of [...koi, ...flies]) a.track.on = false
  lastSea = seaY
  followFlyWater(seaY + seaV * AMBIENT.stepS.dart)
  updateKoi(dt, p.x, p.z, p.y, seaY, seaV)
  updateFlies(dt, p.x, p.z, p.y, seaV)
  for (let i = kisses.length - 1; i >= 0; i--) if (kisses[i].at <= clock) { const q = kisses.splice(i, 1)[0]; landingRipples(q.x, q.z, q.r, 0.12) }
}

let ambientSpawnQueue: Array<() => void> = []
let deferredCisternKoi: Array<{ poolY: number; spawn: () => void }> = []
let ambientWaitFrames = 0

export function revealAmbientLifeDownTo(minY: number): number {
  if (!deferredCisternKoi.length) return 0
  const keep: Array<{ poolY: number; spawn: () => void }> = []
  let n = 0
  for (const item of deferredCisternKoi) {
    if (item.poolY >= minY) { ambientSpawnQueue.push(item.spawn); n++ }
    else keep.push(item)
  }
  deferredCisternKoi = keep
  return n
}

export function buildAmbientLife(plan: VerticalPrototypePlan, city: CityPlan, seed: number, minY = -Infinity): void {
  clearAmbientLife(true)
  rngState = (seed ^ 0x51f15e) >>> 0
  sceneSize = CONFIG.parcels * 16
  planRef = plan
  cityRef = city
  collectPools(city)
  collectObstacles(plan, city, getWaterLevel())
  collectKoiSolids(plan, city)
  buildFlyPoints(plan)
  waterVersion = getWaterLevelVersion()

  const cisternSlots = pools.length ? Math.round(AMBIENT.koiCount * AMBIENT.koiCisternShare) : 0
  koi = []
  let cisPlanned = 0, seaPlanned = 0
  for (let i = 0; i < AMBIENT.koiCount; i++) {
    const scale = AMBIENT.koiScaleMin + rnd() * (AMBIENT.koiScaleMax - AMBIENT.koiScaleMin)
    rnd()
    const riseCool = 3 + rnd() * (AMBIENT.koiRiseGapMax - 3) + i * 0.7
    const cruiseSpeed = AMBIENT.koiSwimSpeedMin + rnd() * (AMBIENT.koiSwimSpeedMax - AMBIENT.koiSwimSpeedMin)
    const isCisSlot = i < cisternSlots && pools.length > 0
    const pi = isCisSlot ? (i % pools.length) : -1
    const cisDepth = isCisSlot ? cruiseDepth(scale, AMBIENT.cisternDepthMin, AMBIENT.cisternDepthMax) : 0.5
    const cisOmega = isCisSlot ? (Math.PI * 2) / (AMBIENT.cisternLoopSecondsMin + rnd() * (AMBIENT.cisternLoopSecondsMax - AMBIENT.cisternLoopSecondsMin)) : 0.3
    const cisPhase = isCisSlot ? rnd() * Math.PI * 2 : 0
    const src = KOI_SRC[i % 2]
    const doSpawn = () => {
      const e = spawnEntity(src, scale)
      const k: Koi = {
        e, cistern: false, pool: -1,
        cx: 0, cz: 0, ax: 4, az: 3, rot: 0, figure8: false,
        phase: 0, omega: 0.3, depth: 0.5, scale,
        x: 0, y: -50, z: 0, yaw: 0, active: false,
        rise: 0, riseT: 0, riseDur: 1.6, downDur: 1.8, riseCool, risePitch: 0, kissed: false,
        cruiseSpeed, flee: 0, fleeDur: 2, fleeYaw: 0, fleeAnim: 2, spookCool: 0, dip: 0, dipFrom: 0,
        avoid: 0, avoidT: 0, avoidDur: 3, avoidDrop: 1.6, wag: 1, track: newTrack(),
      }
      Animator.createOrReplace(e, { states: [{ clip: 'Swim', playing: true, loop: true, speed: k.cruiseSpeed, weight: 1 }] })
      const curP = playerPos()
      if (isCisSlot && pools[pi]) {
        k.cistern = true
        k.pool = pi
        k.depth = cisDepth
        k.omega = cisOmega
        k.phase = cisPhase
        k.active = tryCisternLoop(k, pools[pi], cisternBoxes[pi])
        if (!k.active) placeSeaKoi(k, curP.x, curP.z)
      } else {
        placeSeaKoi(k, curP.x, curP.z)
      }
      koi.push(k)
    }
    if (isCisSlot && pools[pi] && pools[pi].waterY < minY) {
      cisPlanned++
      deferredCisternKoi.push({ poolY: pools[pi].waterY, spawn: doSpawn })
    } else {
      if (isCisSlot) cisPlanned++; else seaPlanned++
      ambientSpawnQueue.push(doSpawn)
    }
  }

  flies = []
  for (let i = 0; i < AMBIENT.dragonflyCount; i++) {
    const scale = AMBIENT.dragonflyScaleMin + rnd() * (AMBIENT.dragonflyScaleMax - AMBIENT.dragonflyScaleMin)
    const phase = rnd() * 6
    const visitT = AMBIENT.flyGapSecondsMin * (0.3 + i) + rnd() * (AMBIENT.flyGapSecondsMax - AMBIENT.flyGapSecondsMin)
    ambientSpawnQueue.push(() => {
      const e = spawnEntity(FLY_SRC, scale)
      Animator.createOrReplace(e, { states: [{ clip: 'Flutter', playing: true, loop: true, speed: AMBIENT.flyFlutterSpeed, weight: 1 }] })
      AudioSource.createOrReplace(e, { audioClipUrl: FLY_SOUND, playing: false, loop: true, volume: 0, pitch: 1, global: false })
      const f: Fly = {
        e, state: 0, t: 0, dur: 2,
        x: 0, y: -50, z: 0,
        x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, cx: 0, cz: 0,
        baseY: 0, phase, yaw: 0, scale, active: false,
        visiting: false, visitT,
        audioOn: false, audioVol: 0, audioPitch: 1, bob: 0, time: 0, track: newTrack(),
      }
      const curP = playerPos()
      respawnFly(f, curP.x, curP.z)
      vanish(f.e, f.track)
      flies.push(f)
    })
  }

  ambientWaitFrames = 3
  built = true
  if (!systemOn) {
    engine.addSystem(ambientSystem, undefined, 'ambient-life')
    systemOn = true
  }
  console.log('[AmbientLife] koi ' + AMBIENT.koiCount + ' (cistern ' + cisPlanned + ', sea ' + seaPlanned + ', deferred ' + deferredCisternKoi.length + ') · dragonflies ' + AMBIENT.dragonflyCount + ' · pools ' + pools.length + ' · fly points ' + flyPtsN)
}

/** keep: the animals stay for the next world. */
export function clearAmbientLife(keep = false): void {
  built = false
  ambientSpawnQueue = []
  deferredCisternKoi = []
  ambientWaitFrames = 0
  kisses = []; lastSea = Number.NaN
  for (const k of [...koi, ...flies]) if (GltfContainer.getOrNull(k.e)) { vanish(k.e, k.track); spareAnimals.push(k.e) }
  if (!keep) { for (const e of spareAnimals) engine.removeEntity(e); spareAnimals = [] }
  koi = []
  flies = []
  pools = []
  if (systemOn) {
    engine.removeSystem('ambient-life')
    systemOn = false
  }
}
