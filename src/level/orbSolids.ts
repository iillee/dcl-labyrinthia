/**
 * orbSolids.ts — LAB-84: deterministic solid geometry for the key orbs (no SDK imports, headless-testable).
 *
 * The prototype clears keyOrb's tile data, so thrown / dropped orbs only met the tiles through asynchronous
 * downward / forward raycasts. Those answer a frame late, the forward one ignores any face with normal.y >= 0.55
 * (every ramp slope: 0.933), and the downward one discards a floor more than 0.25 m above the orb, so a fast throw
 * (28 m/s, up to 1.4 m per frame) that crossed a ramp slope was never stopped. This module builds the real tile
 * collider triangles (orbTileColliders.ts, extracted from the tiles32_shortcol GLBs, placed exactly like render.ts)
 * plus the pink-zone bowl surfaces, and resolves a sphere against them.
 */
import { CELL, MAZE_ORIGIN, TILE_SCALE, Placed } from './generator'
import { TILE_COLLIDER_TRIS } from './orbTileColliders'
import { INFILL_COLLIDER_TRIS } from './orbInfillColliders'

export interface SolidTri {
  v: number[] // 9 numbers
  nx: number; ny: number; nz: number
  minx: number; maxx: number; miny: number; maxy: number; minz: number; maxz: number
}
export interface SolidMesh {
  tris: SolidTri[]
  minx: number; maxx: number; miny: number; maxy: number; minz: number; maxz: number
  tile: Placed
}
export interface BowlShape {
  x: number; z: number; top: number
  half: number
  scale: number
  profile: number[]
}
export interface Contact {
  /** Outward unit normal (points away from the solid). */
  nx: number; ny: number; nz: number
  /** Penetration depth (m). */
  depth: number
}

function meshKey(p: Placed): string {
  if (p.kind === 'transition-b') return 'transition-b'
  return p.type
}

/** World-space collider triangles of one placed tile, transformed like render.ts spawnTile. */
export function buildTileMesh(p: Placed): SolidMesh | null {
  const key = meshKey(p)
  const flat = TILE_COLLIDER_TRIS[key]
  if (!flat || p.kind === 'transition-a') return null
  const [dx, dz] = [0, 0] // GLB node origins already sit on the cell corner (verified against prototypeGen tileWalkBoxes)
  const ex = p.x * CELL + dx + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
  const ez = p.z * CELL + dz + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
  return placeTris(flat, ex, p.y, ez, p.r, TILE_SCALE, p)
}

/** Places local collider triangles (DCL native units, r = 0) at entity origin (ex, ey, ez), quarter turns r, scale s. */
function placeTris(flat: number[], ex: number, ey: number, ez: number, rot: number, s: number, tile: Placed): SolidMesh {
  const r = ((rot % 4) + 4) % 4
  const toWorld = (u: number, y: number, v: number): [number, number, number] => {
    const U = u * s, V = v * s
    let wx: number, wz: number
    if (r === 0) { wx = ex + U; wz = ez + V }
    else if (r === 1) { wx = ex + V; wz = ez + CELL - U }
    else if (r === 2) { wx = ex + CELL - U; wz = ez + CELL - V }
    else { wx = ex + CELL - V; wz = ez + U }
    return [wx, ey + y * s, wz]
  }
  return solidMesh(flat, toWorld, tile)
}

/** A solid from local collider triangles (9 numbers each). */
export function solidMesh(flat: ArrayLike<number>, toWorld: (u: number, y: number, v: number) => [number, number, number], tile: Placed): SolidMesh {
  const tris: SolidTri[] = []
  const m: SolidMesh = { tris, minx: Infinity, maxx: -Infinity, miny: Infinity, maxy: -Infinity, minz: Infinity, maxz: -Infinity, tile }
  for (let i = 0; i < flat.length; i += 9) {
    const a = toWorld(flat[i], flat[i + 1], flat[i + 2])
    const b = toWorld(flat[i + 3], flat[i + 4], flat[i + 5])
    const c = toWorld(flat[i + 6], flat[i + 7], flat[i + 8])
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz)
    if (l < 1e-9) continue
    nx /= l; ny /= l; nz /= l
    const t: SolidTri = {
      v: [a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]], nx, ny, nz,
      minx: Math.min(a[0], b[0], c[0]), maxx: Math.max(a[0], b[0], c[0]),
      miny: Math.min(a[1], b[1], c[1]), maxy: Math.max(a[1], b[1], c[1]),
      minz: Math.min(a[2], b[2], c[2]), maxz: Math.max(a[2], b[2], c[2]),
    }
    tris.push(t)
    m.minx = Math.min(m.minx, t.minx); m.maxx = Math.max(m.maxx, t.maxx)
    m.miny = Math.min(m.miny, t.miny); m.maxy = Math.max(m.maxy, t.maxy)
    m.minz = Math.min(m.minz, t.minz); m.maxz = Math.max(m.maxz, t.maxz)
  }
  return m
}


/** City-infill pieces the orb can land on (blank caps, sunken courts, pavilion caps, city tiles incl. tower05 alt tiles). */
export interface OrbInfillPieces {
  roofs: Array<{ x: number; z: number; top: number; src: string }>
  tiles: Array<{ type: Placed['type']; r: number; x: number; z: number; y: number; lat?: 1; model?: string }>
}

const PINK_TOP_NATIVE = 0.25

function roofKey(src: string): string | null {
  if (src.includes('infill-sunken-court')) return 'sunkenCourt'
  if (src.includes('tower04-cap')) return 'tower04Cap'
  if (src.includes('pinkzone-tile-flat')) return 'flat'
  return null
}

/**
 * Solid meshes for the city-infill pieces. Roofs / caps are placed like cityBuildings.spawnRoof (entity at the cap centre,
 * y = top - 0.25 * scale, yaw 0); city tiles like render.ts spawnTile (same rule as buildTileMesh), with the tower05 alt
 * collider when the tile uses a tower05 model. Unknown roof models fall back to the flat cap.
 */
export function buildInfillMeshes(pieces: OrbInfillPieces, roofScale = TILE_SCALE, roofQuarterTurns = 0): SolidMesh[] {
  const out: SolidMesh[] = []
  for (const r of pieces.roofs) {
    const flat = INFILL_COLLIDER_TRIS[roofKey(r.src) ?? 'flat']
    if (!flat) continue
    const tile = { type: 'cross', r: 0, x: 0, z: 0, y: r.top - PINK_TOP_NATIVE * roofScale, order: 0 } as Placed
    if (roofQuarterTurns % 4 === 0) out.push(placeTris(flat, r.x, tile.y, r.z, 0, roofScale, tile))
    else out.push(placeTrisCentred(flat, r.x, tile.y, r.z, roofQuarterTurns, roofScale, tile))
  }
  for (const t of pieces.tiles) {
    const tower = t.model ? Object.keys(INFILL_COLLIDER_TRIS).filter(k => k.startsWith('tower05') && t.model!.includes(k)).sort((a, b) => b.length - a.length)[0] : undefined
    const p: Placed = { type: t.type, r: t.r, x: t.x, z: t.z, y: t.y, order: 0, ...(t.lat ? { lat: 1 as const } : {}) }
    if (!tower) { const m = buildTileMesh(p); if (m) out.push(m); continue }
    const ex = t.x * CELL + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0)
    const ez = t.z * CELL + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0)
    out.push(placeTris(INFILL_COLLIDER_TRIS[tower], ex, t.y, ez, t.r, TILE_SCALE, p))
  }
  return out
}

/** Quarter-turn rotation about the piece centre (roof models span -11..11 native around their origin). */
function placeTrisCentred(flat: number[], ex: number, ey: number, ez: number, rot: number, s: number, tile: Placed): SolidMesh {
  const r = ((rot % 4) + 4) % 4
  const rotated: number[] = []
  for (let i = 0; i < flat.length; i += 3) {
    const u = flat[i], y = flat[i + 1], v = flat[i + 2]
    if (r === 1) rotated.push(v, y, -u)
    else if (r === 2) rotated.push(-u, y, -v)
    else rotated.push(-v, y, u)
  }
  return placeTris(rotated, ex, ey, ez, 0, s, tile)
}

export function buildSolidMeshes(tiles: Placed[]): SolidMesh[] {
  const out: SolidMesh[] = []
  for (const p of tiles) { const m = buildTileMesh(p); if (m) out.push(m) }
  return out
}

function closestOnTri(px: number, py: number, pz: number, t: SolidTri, out: number[]): void {
  const v = t.v
  const ax = v[0], ay = v[1], az = v[2], bx = v[3], by = v[4], bz = v[5], cx = v[6], cy = v[7], cz = v[8]
  const abx = bx - ax, aby = by - ay, abz = bz - az
  const acx = cx - ax, acy = cy - ay, acz = cz - az
  const apx = px - ax, apy = py - ay, apz = pz - az
  const d1 = abx * apx + aby * apy + abz * apz
  const d2 = acx * apx + acy * apy + acz * apz
  if (d1 <= 0 && d2 <= 0) { out[0] = ax; out[1] = ay; out[2] = az; return }
  const bpx = px - bx, bpy = py - by, bpz = pz - bz
  const d3 = abx * bpx + aby * bpy + abz * bpz
  const d4 = acx * bpx + acy * bpy + acz * bpz
  if (d3 >= 0 && d4 <= d3) { out[0] = bx; out[1] = by; out[2] = bz; return }
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const w = d1 / (d1 - d3); out[0] = ax + w * abx; out[1] = ay + w * aby; out[2] = az + w * abz; return }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz
  const d5 = abx * cpx + aby * cpy + abz * cpz
  const d6 = acx * cpx + acy * cpy + acz * cpz
  if (d6 >= 0 && d5 <= d6) { out[0] = cx; out[1] = cy; out[2] = cz; return }
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); out[0] = ax + w * acx; out[1] = ay + w * acy; out[2] = az + w * acz; return }
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6))
    out[0] = bx + w * (cx - bx); out[1] = by + w * (cy - by); out[2] = bz + w * (cz - bz); return
  }
  const denom = 1 / (va + vb + vc)
  const wv = vb * denom, ww = vc * denom
  out[0] = ax + abx * wv + acx * ww; out[1] = ay + aby * wv + acy * ww; out[2] = az + abz * wv + acz * ww
}

const cp = [0, 0, 0]

/** Vertical line x,z intersections with mesh triangles: sorted hit heights (deduplicated). */
function verticalHits(m: SolidMesh, x: number, z: number): number[] {
  const hits: number[] = []
  for (const t of m.tris) {
    if (x < t.minx - 1e-6 || x > t.maxx + 1e-6 || z < t.minz - 1e-6 || z > t.maxz + 1e-6) continue
    const v = t.v
    const d = (v[5] - v[8]) * (v[0] - v[6]) + (v[6] - v[3]) * (v[2] - v[8])
    if (Math.abs(d) < 1e-9) continue
    const w1 = ((v[5] - v[8]) * (x - v[6]) + (v[6] - v[3]) * (z - v[8])) / d
    const w2 = ((v[8] - v[2]) * (x - v[6]) + (v[0] - v[6]) * (z - v[8])) / d
    const w3 = 1 - w1 - w2
    if (w1 < -1e-7 || w2 < -1e-7 || w3 < -1e-7) continue
    hits.push(w1 * v[1] + w2 * v[4] + w3 * v[7])
  }
  hits.sort((a, b) => a - b)
  const out: number[] = []
  for (const h of hits) if (out.length === 0 || h - out[out.length - 1] > 1e-4) out.push(h)
  return out
}

/** Highest collider surface of mesh m at (x, z), or null if (x, z) is outside its footprint. */
export function meshTopAt(m: SolidMesh, x: number, z: number): number | null {
  if (x < m.minx || x > m.maxx || z < m.minz || z > m.maxz) return null
  const h = verticalHits(m, x, z)
  return h.length ? h[h.length - 1] : null
}

/**
 * Highest upward-facing collider surface of mesh m at (x, z) that is at or below maxY, with its (upward) normal,
 * or null. Synchronous replacement for the async downward raycast floor probe (multi-level tiles: picks the surface
 * under the orb, not a deck above it).
 */
export function meshFloorBelow(
  m: SolidMesh, x: number, z: number, maxY: number
): { y: number; nx: number; ny: number; nz: number } | null {
  if (x < m.minx || x > m.maxx || z < m.minz || z > m.maxz || maxY < m.miny) return null
  let best: { y: number; nx: number; ny: number; nz: number } | null = null
  for (const t of m.tris) {
    if (Math.abs(t.ny) < 0.5) continue // walls / steep faces are not floors (same filter as the raycast probe)
    if (x < t.minx - 1e-6 || x > t.maxx + 1e-6 || z < t.minz - 1e-6 || z > t.maxz + 1e-6) continue
    const v = t.v
    const d = (v[5] - v[8]) * (v[0] - v[6]) + (v[6] - v[3]) * (v[2] - v[8])
    if (Math.abs(d) < 1e-9) continue
    const w1 = ((v[5] - v[8]) * (x - v[6]) + (v[6] - v[3]) * (z - v[8])) / d
    const w2 = ((v[8] - v[2]) * (x - v[6]) + (v[0] - v[6]) * (z - v[8])) / d
    const w3 = 1 - w1 - w2
    if (w1 < -1e-7 || w2 < -1e-7 || w3 < -1e-7) continue
    const hy = w1 * v[1] + w2 * v[4] + w3 * v[7]
    if (hy > maxY) continue
    if (best === null || hy > best.y) {
      const s = t.ny < 0 ? -1 : 1 // collider winding is not consistently outward
      best = { y: hy, nx: t.nx * s, ny: Math.min(1, t.ny * s), nz: t.nz * s }
    }
  }
  return best
}

function insideMesh(m: SolidMesh, x: number, y: number, z: number): boolean {
  const h = verticalHits(m, x, z)
  if (h.length < 2) return false
  for (let i = 0; i + 1 < h.length; i += 2) if (y > h[i] && y < h[i + 1]) return true
  return false
}

/** Deepest contact of a sphere (x, y, z, radius r) with the tile solids, or null. */
export function sphereContact(meshes: SolidMesh[], x: number, y: number, z: number, r: number): Contact | null {
  let best: Contact | null = null
  for (const m of meshes) {
    if (x < m.minx - r || x > m.maxx + r || z < m.minz - r || z > m.maxz + r || y < m.miny - r || y > m.maxy + r) continue
    const inside = insideMesh(m, x, y, z)
    let bd = Infinity, bx = 0, by = 0, bz = 0
    let bt: SolidTri | null = null
    for (const t of m.tris) {
      if (x < t.minx - r || x > t.maxx + r || y < t.miny - r || y > t.maxy + r || z < t.minz - r || z > t.maxz + r) continue
      closestOnTri(x, y, z, t, cp)
      const d = Math.hypot(x - cp[0], y - cp[1], z - cp[2])
      if (d < bd) { bd = d; bx = cp[0]; by = cp[1]; bz = cp[2]; bt = t }
    }
    if (bt === null) continue
    if (bd >= r) continue // centre at least r away from the solid surface: no contact (also when inside is misread)
    let nx: number, ny: number, nz: number
    if (bd > 1e-6) {
      nx = (x - bx) / bd; ny = (y - by) / bd; nz = (z - bz) / bd
      if (inside) { nx = -nx; ny = -ny; nz = -nz }
    } else { nx = bt.nx; ny = bt.ny; nz = bt.nz }
    const depth = inside ? r + bd : r - bd
    if (best === null || depth > best.depth) best = { nx, ny, nz, depth }
  }
  return best
}

export function bowlSurfaceY(b: BowlShape, x: number, z: number): number {
  const rr = Math.hypot(x - b.x, z - b.z) / b.scale
  if (rr >= 6) return b.top
  const f = rr / 0.5, i = Math.floor(f), u = f - i
  const rel = b.profile[i] + (b.profile[Math.min(i + 1, b.profile.length - 1)] - b.profile[i]) * u
  return b.top + rel * b.scale
}

export function bowlNormal(b: BowlShape, x: number, z: number): { nx: number; ny: number; nz: number } {
  const eps = 0.25
  const dydx = (bowlSurfaceY(b, x + eps, z) - bowlSurfaceY(b, x - eps, z)) / (2 * eps)
  const dydz = (bowlSurfaceY(b, x, z + eps) - bowlSurfaceY(b, x, z - eps)) / (2 * eps)
  const len = Math.hypot(-dydx, 1, -dydz) || 1
  return { nx: -dydx / len, ny: 1 / len, nz: -dydz / len }
}

/** Contact of the sphere with a bowl tile surface (from above only). */
export function bowlContact(bowls: BowlShape[], x: number, y: number, z: number, r: number): (Contact & { surfaceY: number }) | null {
  let best: (Contact & { surfaceY: number }) | null = null
  for (const b of bowls) {
    if (Math.abs(x - b.x) > b.half || Math.abs(z - b.z) > b.half) continue
    const s = bowlSurfaceY(b, x, z)
    const n = bowlNormal(b, x, z)
    if (y < s - 1.0) continue
    const gap = (y - s) * n.ny
    if (gap >= r) continue
    const depth = r - gap
    if (best === null || depth > best.depth) best = { nx: n.nx, ny: n.ny, nz: n.nz, depth, surfaceY: s }
  }
  return best
}
