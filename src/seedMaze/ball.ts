/**
 * ball.ts - a thrown or dropped orb: flight, bounce, roll. Pure maths, no engine, so scripts/seed-maze-ball-test.ts can throw it.
 * Same rules and numbers as the daily orb (CONFIG.key.throw and .roll, level/keyOrb.ts), but it meets every model of the
 * seed: tiles, towers, walls with their doorways, roofs, bowls and gate pads.
 */
import { CONFIG } from '../config'
import { architectureMesh, archInstance, quarterRotate } from '../level/architectureMesh'
import type { Placed } from '../level/generator'
import { meshFloorBelow, solidMesh, SolidMesh, sphereContact } from '../level/orbSolids'
import { TILE_COLLIDER_TRIS } from '../level/orbTileColliders'
import { doorClearTop } from '../level/pathDoors'
import { BOWL_SEED, BOWLS, GATES, overBowl, PAD_STEPS, Part, partsFor, poolsFor, SeedId } from './layout'

const K = CONFIG.key, T = K.throw, R = K.roll
/** With its outline, so that does not sink into the ground. */
export const BALL_R = K.diameter / 2 + K.outline.width
const SUBSTEP = 0.2
type V = [number, number, number]

/** Triangles of closed boxes [x0, y0, z0, x1, y1, z1]. */
function boxes(list: number[][]): number[] {
  const out: number[] = []
  for (const b of list) {
    const c = (i: number): V => [b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]]
    for (const [p, q, r, s] of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) out.push(...c(p), ...c(q), ...c(r), ...c(p), ...c(r), ...c(s))
  }
  return out
}
function trianglesOf(p: Part): ArrayLike<number> | null {
  const tile = /\/tile32-([a-z-]+)\.glb$/.exec(p.src)?.[1]
  if (tile) return TILE_COLLIDER_TRIS[tile === 'cap' ? 'end' : tile] ?? null
  const mesh = architectureMesh(p.src)
  if (!mesh) return null
  const top = doorClearTop(p.src)
  if (top === null) return mesh.tri
  // A wall with a doorway 10 m wide.
  const { lo, hi } = mesh
  return boxes([[lo[0], lo[1], lo[2], hi[0], hi[1], -5], [lo[0], lo[1], 5, hi[0], hi[1], hi[2]], [lo[0], top, -5, hi[0], hi[1], 5]])
}

interface Solid { part: Part; lo: number[]; hi: number[]; mesh?: SolidMesh | null }
const NO_TILE = {} as Placed
const seeds = new Map<SeedId, Solid[]>()
function solidsOf(seed: SeedId): Solid[] {
  let list = seeds.get(seed)
  if (list) return list
  list = partsFor(seed).filter(p => p.solid).map(part => {
    const i = archInstance(part.src, part.x, part.y, part.z, part.yaw, part.scale)
    return { part, lo: i?.lo ?? [part.x - 66, part.y - 6, part.z - 66], hi: i?.hi ?? [part.x + 66, part.y + 1, part.z + 66] }
  })
  for (const g of GATES) if (g.seeds.includes(seed)) for (let i = 0, top = 0; i < PAD_STEPS.length; top += PAD_STEPS[i++].height) {
    const w = PAD_STEPS[i].width / 2, lo = [g.x - w, g.y - 0.5, g.z - w], hi = [g.x + w, g.y + top + PAD_STEPS[i].height, g.z + w]
    list.push({ part: null!, lo, hi, mesh: solidMesh(boxes([[...lo, ...hi]]), (x, y, z) => [x, y, z], NO_TILE) })
  }
  seeds.set(seed, list)
  return list
}
/** Solids near a point; each is worked out the first time a ball comes close. */
function near(seed: SeedId, x: number, y: number, z: number, reach: number): SolidMesh[] {
  const out: SolidMesh[] = []
  for (const s of solidsOf(seed)) {
    if (x < s.lo[0] - reach || x > s.hi[0] + reach || y < s.lo[1] - reach || y > s.hi[1] + reach || z < s.lo[2] - reach || z > s.hi[2] + reach) continue
    if (s.mesh === undefined) {
      const p = s.part, flat = trianglesOf(p), r = Math.round(p.yaw / 90)
      s.mesh = flat && solidMesh(flat, (u, h, v) => { const [a, b] = quarterRotate(u * p.scale, v * p.scale, r); return [p.x + a, p.y + h * p.scale, p.z + b] }, NO_TILE)
    }
    if (s.mesh) out.push(s.mesh)
  }
  return out
}
/** Where the ball is at a moment of its path. y0 = the ground under it. */
export interface Moment { x: number; y: number; z: number; rolling: boolean; y0: number; speed: number }
const TICK = 0.02
/** A ball's way worked out a little ahead of time, so that a tween can carry it there (orb.ts). */
export class BallPath {
  /** One every TICK seconds from the throw on. */
  private way: Moment[] = []
  end: BallEnd = null
  constructor(readonly ball: Ball) { this.note() }
  private note(): void { const b = this.ball; this.way.push({ x: b.x, y: b.y, z: b.z, rolling: b.rolling, y0: b.floor.y, speed: Math.hypot(b.vx, b.vy, b.vz) }) }
  /** Seconds known. Once `end` is set this is all there is. */
  get known(): number { return (this.way.length - 1) * TICK }
  reach(t: number, water: number, target: number): void {
    while (!this.end && this.known < t) { this.end = stepBall(this.ball, TICK, water, target); this.note() }
  }
  at(t: number): Moment {
    const u = Math.max(0, Math.min(this.way.length - 1, t / TICK)), i = Math.min(this.way.length - 2, Math.floor(u)), a = this.way[Math.max(0, i)], b = this.way[Math.max(0, i) + 1] ?? a, k = u - Math.max(0, i), m = (p: number, q: number) => p + (q - p) * k
    return { x: m(a.x, b.x), y: m(a.y, b.y), z: m(a.z, b.z), y0: m(a.y0, b.y0), rolling: k < 0.5 ? a.rolling : b.rolling, speed: m(a.speed, b.speed) }
  }
}
type Floor = { y: number; nx: number; ny: number; nz: number }
function floorOf(list: SolidMesh[], x: number, z: number, maxY: number): Floor | null {
  let best: Floor | null = null
  for (const m of list) { const f = meshFloorBelow(m, x, z, maxY); if (f && (!best || f.y > best.y)) best = f }
  return best
}
/** Ground under a point, at most `drop` metres down. */
export function groundUnder(seed: SeedId, x: number, y: number, z: number, drop: number): Floor | null {
  const f = floorOf(near(seed, x, y, z, drop + 1), x, z, y + 0.6)
  return f && f.y > y - drop ? f : null
}

export interface Ball { seed: SeedId; x: number; y: number; z: number; vx: number; vy: number; vz: number; rolling: boolean; /** Ground it rolls on. */ floor: Floor; age: number; slow: number }
export type BallEnd = 'rest' | 'bowl' | 'water' | null

export function ballAt(seed: SeedId, x: number, y: number, z: number, vx = 0, vy = 0, vz = 0, floor?: Floor): Ball {
  return { seed, x, y, z, vx, vy, vz, rolling: !!floor, floor: floor ?? { y, nx: 0, ny: 1, nz: 0 }, age: 0, slow: 0 }
}

/** Move to (x, y, z) in small pieces, pushed out of whatever is touched. Returns the most floor-like contact. */
function move(b: Ball, list: SolidMesh[], x: number, y: number, z: number): { nx: number; ny: number; nz: number } | null {
  const sx = b.x, sy = b.y, sz = b.z, n = Math.max(1, Math.ceil(Math.hypot(x - sx, y - sy, z - sz) / SUBSTEP))
  let hit: { nx: number; ny: number; nz: number } | null = null
  for (let i = 0; i < n; i++) {
    b.x += (x - sx) / n; b.y += (y - sy) / n; b.z += (z - sz) / n
    for (let k = 0; k < 4; k++) {
      const c = sphereContact(list, b.x, b.y, b.z, BALL_R)
      if (!c || c.depth <= 0.002 || (b.rolling && c.ny >= 0.5 && c.depth < 0.08)) break
      b.x += c.nx * (c.depth + 0.002); b.y += c.ny * (c.depth + 0.002); b.z += c.nz * (c.depth + 0.002)
      if (!hit || c.ny > hit.ny) hit = c
      if (c.ny >= 0.5) continue
      const into = b.vx * c.nx + b.vy * c.ny + b.vz * c.nz
      if (into >= 0) continue
      const e = 1 + (c.ny > -0.5 ? R.wallRestitution : 0.2)
      b.vx -= e * into * c.nx; b.vy -= e * into * c.ny; b.vz -= e * into * c.nz
    }
    if (hit && hit.ny >= 0.5 && !b.rolling) break
  }
  return hit
}

/** Advance by dt seconds. water = height of the sea; target = the bowl that wants this ball. */
export function stepBall(b: Ball, dt: number, water: number, target: number): BallEnd {
  for (let left = Math.min(dt, 0.25); left > 1e-6;) {
    const h = Math.min(left, 0.02)
    left -= h
    const end = tick(b, h, water, target)
    if (end) return end
  }
  return null
}
function tick(b: Ball, h: number, water: number, target: number): BallEnd {
  const list = near(b.seed, b.x, b.y, b.z, 2)
  b.age += h
  if (!b.rolling) {
    b.vy -= T.gravity * h
    const n = move(b, list, b.x + b.vx * h, b.y + b.vy * h, b.z + b.vz * h)
    if (n && n.ny >= 0.5) {
      const into = b.vx * n.nx + b.vy * n.ny + b.vz * n.nz, keep = -into >= R.minBounceSpeed ? R.bounceHorizDamp : 1
      const back = keep < 1 ? -into * R.bounceRestitution : 0
      b.vx = (b.vx - into * n.nx) * keep + back * n.nx; b.vy = (b.vy - into * n.ny) * keep + back * n.ny; b.vz = (b.vz - into * n.nz) * keep + back * n.nz
      if (!back) { b.rolling = true; b.slow = 0; b.floor = { ...n, y: b.y - BALL_R / n.ny } }
    }
  } else {
    const f = floorOf(list, b.x, b.z, b.floor.y + 0.6), speed = Math.hypot(b.vx, b.vz)
    if (!f || b.floor.y - f.y > R.stepDownTol + speed * h * 1.6) { b.rolling = false; b.vy = Math.min(0, b.vy); return wet(b, water) }
    b.floor = f
    const g = T.gravity * R.slopeGravityMult * f.ny * h
    b.vx += g * f.nx; b.vz += g * f.nz
    const v = Math.hypot(b.vx, b.vz), flat = f.ny > R.flatNormalY
    const k = v > 1e-5 ? Math.max(0, v - (flat ? R.flatFriction : R.flatFriction * 0.35) * h) / v * Math.max(0, 1 - R.rollDrag * h) : 0
    const bowl = b.seed === BOWL_SEED ? BOWLS.findIndex((w, i) => overBowl(i, b.x, f.y, b.z) && Math.hypot(w.x - b.x, w.z - b.z) < 12) : -1
    const damp = k * (bowl >= 0 ? Math.max(0, 1 - R.bowlDamp * h) : 1)
    b.vx *= damp; b.vz *= damp
    b.y = f.y + BALL_R / f.ny
    move(b, list, b.x + b.vx * h, b.y, b.z + b.vz * h)
    const now = Math.hypot(b.vx, b.vz)
    // Too slow to climb out of its own bowl again: it is in.
    if (bowl === target && bowl >= 0 && now < Math.max(0.6, Math.sqrt(2 * T.gravity * R.slopeGravityMult * Math.max(0, BOWLS[bowl].y - f.y) * 1.15))) return 'bowl'
    b.slow = now < R.sleepSpeed && (flat || b.slow > 0 || bowl >= 0) ? b.slow + h : 0
    if (b.slow >= 0.15) return b.seed === BOWL_SEED && target < BOWLS.length && overBowl(target, b.x, f.y, b.z) ? 'bowl' : 'rest'
  }
  if (b.age > R.maxSimSec) return b.rolling ? 'rest' : 'water'
  return wet(b, water)
}
function wet(b: Ball, sea: number): BallEnd {
  let water = sea
  for (const p of poolsFor(b.seed)) if (p.y > water && Math.abs(b.x - p.x) <= p.sx / 2 && Math.abs(b.z - p.z) <= p.sz / 2) water = p.y
  return b.y <= water + BALL_R / 2 || b.x < -4 || b.z < -4 || b.x > CONFIG.parcels * 16 + 4 || b.z > CONFIG.parcels * 16 + 4 ? 'water' : null
}
