/** Cistern water must be enclosed on every side by solid architecture. */
import { PrebuiltDay } from './prebuiltTypes'
import { ArchitectureScene, archRay, archInstance, ArchInstance, quarterRotate, quarter, V3 } from './architectureMesh'
import { intersectsAnyBuilding, overlapBuildings } from './buildingOverlap'
import { pathWalls, PathWall, wallBottom } from './pathDoors'

export const SOLID_CISTERN_WALL = 'assets/models/archinfill/arch-infill.glb'
const NX = [0, 1, 0, -1], NZ = [1, 0, -1, 0]

export interface CisternIssue {
  type: 'missing-wall' | 'door-wall' | 'water-overhang'
  pool: number
  side: number
  x: number; y: number; z: number
  length: number
}
interface Segment {
  pool: number; side: number
  x0: number; z0: number; x1: number; z1: number
  y: number
}

function poolsOf(day: PrebuiltDay): number[][] {
  const out: number[][] = []
  const a = day.cp ?? []
  for (let i = 0; i < a.length; i += 6) out.push(a.slice(i, i + 6))
  return out
}

function cisternPerimeter(day: PrebuiltDay): Segment[] {
  const ps = poolsOf(day), out: Segment[] = []
  for (let i = 0; i < ps.length; i++) {
    const [x, z, sx, sz, y] = ps[i]
    for (let side = 0; side < 4; side++) {
      const nx = NX[side], nz = NZ[side]
      const alongX = nx === 0
      const fixed = alongX ? z + nz * sz / 2 : x + nx * sx / 2
      const lo = alongX ? x - sx / 2 : z - sz / 2
      const hi = alongX ? x + sx / 2 : z + sz / 2
      const cuts = [lo, hi]
      for (const p of ps) {
        if (Math.abs(p[4] - y) > .1) continue
        const a = alongX ? p[0] - p[2] / 2 : p[1] - p[3] / 2
        const b = alongX ? p[0] + p[2] / 2 : p[1] + p[3] / 2
        if (a > lo + .001 && a < hi - .001) cuts.push(a)
        if (b > lo + .001 && b < hi - .001) cuts.push(b)
      }
      cuts.sort((a, b) => a - b)
      for (let k = 0; k + 1 < cuts.length; k++) {
        const a = cuts[k], b = cuts[k + 1]
        if (b - a < .01) continue
        const m = (a + b) / 2
        const px = (alongX ? m : fixed) + nx * .05
        const pz = (alongX ? fixed : m) + nz * .05
        if (ps.some(p => Math.abs(p[4] - y) <= .1 && Math.abs(px - p[0]) < p[2] / 2 - .001 && Math.abs(pz - p[1]) < p[3] / 2 - .001)) continue
        out.push({ pool: i, side, y,
          x0: alongX ? a : fixed, z0: alongX ? fixed : a,
          x1: alongX ? b : fixed, z1: alongX ? fixed : b })
      }
    }
  }
  return out
}

function solidWall(src: string): boolean {
  return /\/arch-infill(?:-b\d+)?\.glb$/.test(src)
}

/** A wall borders a cistern when its inner face lies along one of the union's outer edges. */
export function cisternWallSet(day: PrebuiltDay, strings: string[]): Set<string> {
  const out = new Set<string>()
  const walls = pathWalls(day, strings)
  for (const w of walls) if (w.kind === 'cw') out.add(w.kind + ':' + w.index)
  if (!day.cp?.length) return out
  for (const s of cisternPerimeter(day)) {
    const mx = (s.x0 + s.x1) / 2, mz = (s.z0 + s.z1) / 2
    for (const w of walls) {
      if (Math.abs(w.cx - mx) > 65 || Math.abs(w.cz - mz) > 65) continue
      if (w.y < s.y - 1 || w.y > s.y + 4) continue
      const nx = NX[s.side], nz = NZ[s.side]
      const wallNormalX = w.r % 2 === 0
      if (wallNormalX !== (nx !== 0)) continue
      const normal = (w.cx - mx) * nx + (w.cz - mz) * nz
      if (normal < -10 * w.s / 2 - .1 || normal > 10 * w.s + .2) continue
      const tangent = nx === 0 ? [s.x0, s.x1] : [s.z0, s.z1]
      const wc = nx === 0 ? w.cx : w.cz
      if (Math.min(tangent[1], wc + 11 * w.s) - Math.max(tangent[0], wc - 11 * w.s) > .1)
        out.add(w.kind + ':' + w.index)
    }
  }
  return out
}

function wallBounds(w: PathWall): [number, number, number, number] {
  const hx = (w.r % 2 === 0 ? 5 : 11) * w.s
  const hz = (w.r % 2 === 0 ? 11 : 5) * w.s
  return [w.cx - hx, w.cz - hz, w.cx + hx, w.cz + hz]
}

/** Solid portion of an arch wall along a horizontal ray, allowing for its recessed core. */
function wallContainsRay(w: PathWall, x: number, y: number, z: number, nx: number, nz: number): boolean {
  const l = quarterRotate(x - w.cx, z - w.cz, -w.r)
  const d = quarterRotate(nx, nz, -w.r)
  const b = wallBottom(w.src)
  const ly = (y - w.y) / w.s
  if (ly < b - .001 || ly > -4.25) return false
  if (!solidWall(w.src)) return false
  // The central solid core of every solid arch-infill model is at local X -1..1
  // relative to the wall centre, and spans almost the full 22-native length.
  let lo = -1000, hi = 1000
  const clip = (o: number, dir: number, a: number, c: number): boolean => {
    if (Math.abs(dir) < 1e-8) return o >= a && o <= c
    let t0 = (a - o) / dir, t1 = (c - o) / dir
    if (t0 > t1) { const t = t0; t0 = t1; t1 = t }
    lo = Math.max(lo, t0); hi = Math.min(hi, t1)
    return lo <= hi
  }
  if (!clip(l[0], d[0], -6 * w.s, 0)) return false
  if (!clip(l[1], d[1], -11 * w.s, 11 * w.s)) return false
  return hi >= 0 && lo <= 20.1
}

export function auditCisterns(day: PrebuiltDay, strings: string[], scene?: ArchitectureScene): CisternIssue[] {
  if (!day.cp?.length) return []
  const sc = scene ?? new ArchitectureScene(day, strings)
  const walls = pathWalls(day, strings)
  const ps = poolsOf(day)
  const issues: CisternIssue[] = []
  const protectedWalls = cisternWallSet(day, strings)

  for (const s of cisternPerimeter(day)) {
    const nx = NX[s.side], nz = NZ[s.side]
    const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0)
    const count = Math.max(1, Math.ceil(len / 4))
    let found: CisternIssue | null = null
    for (let k = 0; k < count && !found; k++) {
      // Stay slightly inside the segment ends, where perpendicular walls and piers meet.
      const u = (k + .5) / count
      const x = s.x0 + (s.x1 - s.x0) * u, z = s.z0 + (s.z1 - s.z0) * u
      const near = sc.near(
        [Math.min(x, x + nx * 20) - .1, s.y - 31, Math.min(z, z + nz * 20) - .1],
        [Math.max(x, x + nx * 20) + .1, s.y + .1, Math.max(z, z + nz * 20) + .1],
      ).filter(i => !i.src.includes('/archinfill/'))

      const contained = (depth: number): boolean => {
        const y = s.y - depth
        if (y < .05) return true
        // Start just inside the water, so a face directly on the water boundary is detected.
        const o: V3 = [x - nx * .08, y, z - nz * .08]
        for (const i of near) if (archRay(i, o, [nx, 0, nz], .28, true).length) return true
        for (const w of walls) {
          if (Math.abs(w.cx - x) > 65 || Math.abs(w.cz - z) > 65) continue
          if (wallContainsRay(w, x, y, z, nx, nz)) {
            // A wall farther away still encloses water only if the upper rim closes the gap.
            if (depth > 3.2) return true
            const normal = (w.cx - x) * nx + (w.cz - z) * nz
            if (Math.abs(normal) <= 5 * w.s + .2) return true
          }
        }
        // Solid piers can extend below the visible deck; check a little farther below the water surface.
        if (depth > 3.2) {
          for (const i of near) if (archRay(i, o, [nx, 0, nz], 20.08, true).length) return true
        }
        return false
      }

      for (const depth of [.01, 1.1, 2.1, 3.1]) {
        if (!contained(depth)) {
          found = { type: 'water-overhang', pool: s.pool, side: s.side, x, y: s.y, z, length: len }
          break
        }
      }
      if (!found) {
        for (const depth of [8.5, 14, 30]) {
          if (!contained(depth)) {
            found = { type: 'missing-wall', pool: s.pool, side: s.side, x, y: s.y, z, length: len }
            break
          }
        }
      }
    }
    if (found) issues.push(found)
  }

  for (const w of walls) {
    const b = wallBounds(w)
    for (let i = 0; i < ps.length; i++) {
      const [x, z, sx, sz, y] = ps[i]
      if (w.y < y - 1 || w.y + wallBottom(w.src) * w.s > y - 3.1) continue
      if (w.y > y + 4) continue
      const overlapX = Math.min(x + sx / 2, b[2]) - Math.max(x - sx / 2, b[0])
      const overlapZ = Math.min(z + sz / 2, b[3]) - Math.max(z - sz / 2, b[1])
      if (overlapX > .1 && overlapZ > .1) {
        // Only relevant when the wall reaches the water volume height; upper water is usually
        // above the arch-infill top, but water must never cross the containing wall footprint.
        issues.push({ type: 'water-overhang', pool: i, side: -1, x, y, z, length: Math.min(overlapX, overlapZ) })
      }
    }
    if (protectedWalls.has(w.kind + ':' + w.index) && !solidWall(w.src)) {
      const i = ps.findIndex(p => Math.abs(p[4] - w.y) < 5 && Math.abs(p[0] - w.cx) < p[2] / 2 + 50 && Math.abs(p[1] - w.cz) < p[3] / 2 + 50)
      issues.push({ type: 'door-wall', pool: i, side: -1, x: w.cx, y: w.y, z: w.cz, length: 22 * w.s })
    }
  }
  return issues
}

function internString(strings: string[], s: string): number {
  let i = strings.indexOf(s)
  if (i < 0) { i = strings.length; strings.push(s) }
  return i
}

export interface CisternRepairStats {
  restoredWalls: number
  solidifiedWalls: number
  removedPools: number
  clippedPools: number
}

/** Restore missing containment where possible; otherwise remove only the unenclosed water. */
export function repairCisterns(
  day: PrebuiltDay,
  strings: string[],
  stats: CisternRepairStats = { restoredWalls: 0, solidifiedWalls: 0, removedPools: 0, clippedPools: 0 },
): PrebuiltDay {
  if (!day.cp?.length) return day
  let current: PrebuiltDay = { ...day, cw: day.cw.slice(), cb: day.cb.slice(), cp: day.cp.slice() }
  const solid = internString(strings, SOLID_CISTERN_WALL)
  const buildings = overlapBuildings(current, strings)

  for (const key of cisternWallSet(current, strings)) {
    const [kind, ix] = key.split(':')
    const index = Number(ix)
    const arr = kind === 'cw' ? current.cw : current.cb
    const o = kind === 'cw' ? 0 : 1
    const src = strings[arr[index + o]]
    if (!solidWall(src) || /arch-infill-b/.test(src)) {
      arr[index + o] = solid
      stats.solidifiedWalls++
    }
  }

  // Clip any water that crosses a containing wall footprint.
  let ps = poolsOf(current)
  for (const w of pathWalls(current, strings)) {
    const b = wallBounds(w)
    for (const p of ps) {
      if (w.y < p[4] - 1 || w.y > p[4] + 4) continue
      const x0 = p[0] - p[2] / 2, x1 = p[0] + p[2] / 2
      const z0 = p[1] - p[3] / 2, z1 = p[1] + p[3] / 2
      if (Math.min(x1, b[2]) - Math.max(x0, b[0]) <= .1 || Math.min(z1, b[3]) - Math.max(z0, b[1]) <= .1) continue
      const axis = w.r % 2 === 0 ? 0 : 1
      const wc = axis === 0 ? w.cx : w.cz
      const pc = axis === 0 ? p[0] : p[1]
      let a = axis === 0 ? x0 : z0, c = axis === 0 ? x1 : z1
      const wa = axis === 0 ? b[0] : b[1], wb = axis === 0 ? b[2] : b[3]
      if (a < wa && c > wb) {
        // Wall crosses the whole rectangle: keep the larger remaining side.
        if (wa - a >= c - wb) c = wa
        else a = wb
      } else if (pc <= wc) c = Math.min(c, wa)
      else a = Math.max(a, wb)
      if (axis === 0) { p[0] = (a + c) / 2; p[2] = Math.max(0, c - a) }
      else { p[1] = (a + c) / 2; p[3] = Math.max(0, c - a) }
      stats.clippedPools++
    }
  }
  current.cp = ps.filter(p => p[2] > .1 && p[3] > .1).flat()

  // Restore missing lower walls beneath intact cistern rims.
  ps = poolsOf(current)
  const attempted = new Set<string>()
  let scene = new ArchitectureScene(current, strings)
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i]
    if (Math.abs(p[2] - 44) > .1 || Math.abs(p[3] - 44) > .1) continue
    for (let side = 0; side < 4; side++) {
      const nx = NX[side], nz = NZ[side]
      const ex = p[0] + nx * 22, ez = p[1] + nz * 22
      if (ps.some(q => Math.abs(q[4] - p[4]) < .1 && Math.abs(ex + nx - q[0]) < q[2] / 2 && Math.abs(ez + nz - q[1]) < q[3] / 2)) continue
      const cx = p[0] + nx * 32, cz = p[1] + nz * 32
      const existing = pathWalls(current, strings).some(w => Math.abs(w.cx - cx) < 2 && Math.abs(w.cz - cz) < 2 && Math.abs(w.y - (p[4] + 1.3)) < 3)
      const key = [cx, cz, p[4]].join(',')
      if (existing || attempted.has(key)) continue
      attempted.add(key)
      const deeper = [14, 30].every(depth => {
        const y = p[4] - depth
        if (y < .05) return true
        const o: V3 = [ex - nx * .08, y, ez - nz * .08]
        return scene.near([Math.min(ex, ex + nx * 20) - .1, y, Math.min(ez, ez + nz * 20) - .1],
          [Math.max(ex, ex + nx * 20) + .1, y, Math.max(ez, ez + nz * 20) + .1])
          .some(a => !a.src.includes('/archinfill/') && archRay(a, o, [nx, 0, nz], 20.08, true).length > 0)
      })
      if (deeper) continue
      // Require the upper rim to remain intact; otherwise the pool itself must shrink.
      const rim = [-16, 0, 16].every(t => {
        const x = ex + (nx === 0 ? t : 0), z = ez + (nz === 0 ? t : 0)
        const y = p[4] - .01
        return scene.near([x - .3, y, z - .3], [x + .3, y, z + .3])
          .some(a => !a.src.includes('/archinfill/') && archRay(a, [x - nx * .08, y, z - nz * .08], [nx, 0, nz], .28, true).length > 0)
      })
      if (!rim) continue
      // The decorated/inner orientation follows cisternPick: local -X points toward the pool.
      // Origin is on the outer face of the wall.
      let r = 0
      for (let q = 0; q < 4; q++) {
        const v = quarterRotate(-5, 0, q)
        if (Math.abs(v[0] / 5 + nx) < .01 && Math.abs(v[1] / 5 + nz) < .01) { r = q; break }
      }
      const x = cx + nx * 10, z = cz + nz * 10, y = Math.round((p[4] + 1.3) * 1000) / 1000
      if (intersectsAnyBuilding(buildings, { src: SOLID_CISTERN_WALL, x, y, z, yaw: r * 90, s: 2 })) continue
      current.cw.push(solid, x, y, z, r * 90, 2, p[5])
      stats.restoredWalls++
    }
  }

  scene = new ArchitectureScene(current, strings)
  for (let iteration = 0; iteration < 100; iteration++) {
    const issues = auditCisterns(current, strings, scene)
    if (!issues.length) break
    ps = poolsOf(current)
    const bad = new Set(issues.map(i => i.pool).filter(i => i >= 0))
    if (!bad.size) break
    // Prefer removing exposed connector water before removing an otherwise enclosed main pool.
    const connectors = [...bad].filter(i => ps[i][2] < 43.9 || ps[i][3] < 43.9)
    const remove = new Set(connectors.length ? connectors : [...bad])
    current = { ...current, cp: ps.filter((_, i) => !remove.has(i)).flat() }
    stats.removedPools += remove.size
  }

  // If the remaining water exposes a new edge that has no wall, remove that water as well.
  // Drop only cistern walls left stranded by removed water; retain every wall still enclosing a pool.
  if (stats.removedPools || stats.clippedPools) {
    const keep = cisternWallSet(current, strings)
    const cw: number[] = []
    for (let i = 0; i < current.cw.length; i += 7) {
      if (keep.has('cw:' + i)) cw.push(...current.cw.slice(i, i + 7))
    }
    current.cw = cw

    // Dragonfly anchors inside removed cistern water would otherwise float in open air.
    const original = poolsOf(day), remaining = poolsOf(current)
    const inside = (p: number[], x: number, z: number) => Math.abs(x - p[0]) <= p[2] / 2 && Math.abs(z - p[1]) <= p[3] / 2
    const fp: number[] = []
    for (let i = 0; i < current.fp.length; i += 2) {
      const x = current.fp[i], z = current.fp[i + 1]
      if (original.some(p => inside(p, x, z)) && !remaining.some(p => inside(p, x, z))) continue
      fp.push(x, z)
    }
    current.fp = fp
  }
  return current
}

export { archInstance }
export type { ArchInstance }
