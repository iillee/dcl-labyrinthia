/** Actual volumetric intersections between hut/tower bodies and surrounding architecture. */
import { BUILDING_INTERSECTION_INDEX, BUILDING_INTERSECTION_PATTERNS, BUILDING_MESH_BOUNDS } from './buildingIntersections'
import { PrebuiltDay } from './prebuiltTypes'
import { groundTrimSrc } from './groundTrim'

export interface OverlapPiece { src: string; x: number; y: number; z: number; yaw: number; s: number }
const mod = (n: number) => ((n % 4) + 4) % 4
const base = (s: string) => s.slice(s.lastIndexOf('/') + 1)
const rotate = (x: number, z: number, r: number): [number, number] => {
  switch (mod(r)) {
    case 1: return [z, -x]
    case 2: return [-x, -z]
    case 3: return [-z, x]
    default: return [x, z]
  }
}

export function isBuildingMesh(src: string): boolean {
  return /\/(orb-hut-(?:bowl|peak)|tower05)-(turn|fork-a|fork-b|cross)(?:-(?:c84|c108|s132|s156))?(?:-groundtrim)?\.glb$/.test(src)
}

export function overlapBuildings(day: PrebuiltDay, strings: readonly string[]): OverlapPiece[] {
  const out: OverlapPiece[] = []
  for (const city of [false, true]) {
    const a = city ? day.cb : day.lt, o = city ? 1 : 0
    for (let i = 0; i < a.length; i += 10) {
      if (city && a[i] !== 2) continue
      const src = strings[a[i + o]] ?? ''
      if (!isBuildingMesh(src)) continue
      const y = a[i + o + 2]
      out.push({ src: groundTrimSrc(src, y), x: a[i + o + 1], y, z: a[i + o + 3], yaw: a[i + o + 4], s: a[i + o + 5] })
    }
  }
  return out
}

function bounds(p: OverlapPiece): number[] | null {
  const b = BUILDING_MESH_BOUNDS[base(p.src)]
  if (!b) return null
  const r = mod(Math.round(p.yaw / 90))
  const a = rotate(b[0] * p.s, b[2] * p.s, r), c = rotate(b[3] * p.s, b[5] * p.s, r)
  return [p.x + Math.min(a[0], c[0]), Math.max(.04, p.y + b[1] * p.s), p.z + Math.min(a[1], c[1]),
    p.x + Math.max(a[0], c[0]), p.y + b[4] * p.s, p.z + Math.max(a[1], c[1])]
}

// position key -> vertical ranges
const decoded = new Map<number, Map<string, Array<[number, number]>>>()
function pattern(id: number): Map<string, Array<[number, number]>> {
  let m = decoded.get(id)
  if (m) return m
  m = new Map()
  const s = BUILDING_INTERSECTION_PATTERNS[id]
  if (s) for (const part of s.split(';')) {
    const v = part.split(',').map(Number)
    const k = v[0] + ',' + v[1] + ',' + v[2]
    let list = m.get(k)
    if (!list) { list = []; m.set(k, list) }
    list.push([v[3], v.length > 4 ? v[4] : v[3]])
  }
  decoded.set(id, m)
  return m
}

export function buildingMeshIntersects(b: OverlapPiece, input: OverlapPiece): boolean {
  const w = { ...input, src: groundTrimSrc(input.src, input.y) }
  const ab = bounds(b), wb = bounds(w)
  if (!ab || !wb) {
    // Unknown architecture falling inside a building is treated conservatively.
    return false
  }
  for (let k = 0; k < 3; k++) if (Math.min(ab[k + 3], wb[k + 3]) - Math.max(ab[k], wb[k]) <= .02) return false
  const br = mod(Math.round(b.yaw / 90)), wr = mod(Math.round(w.yaw / 90))
  const roof = !w.src.includes('/archinfill/')
  const off = roof ? [0, 0] : rotate(-5 * w.s, 0, wr)
  const l = rotate(w.x + off[0] - b.x, w.z + off[1] - b.z, -br)
  const cx = l[0] / 32, cz = l[1] / 32, level = (w.y - b.y) / 21.534
  const id = BUILDING_INTERSECTION_INDEX[base(b.src)]?.[base(w.src)]
  const onGrid = Math.abs(cx - Math.round(cx)) < .005 && Math.abs(cz - Math.round(cz)) < .005 &&
    Math.abs(level - Math.round(level)) < .01 && b.s === 2 && w.s === 2
  if (id !== undefined && onGrid) {
    const ranges = pattern(id).get(Math.round(cx) + ',' + Math.round(cz) + ',' + mod(wr - br))
    const k = Math.round(level)
    return !!ranges && ranges.some(r => k >= r[0] && k <= r[1])
  }
  // Off-grid pieces have no baked result; retain safety for unusual layouts.
  return true
}

export function intersectsAnyBuilding(buildings: readonly OverlapPiece[], w: OverlapPiece): boolean {
  for (const b of buildings) {
    if (Math.abs(b.x - w.x) > 180 || Math.abs(b.z - w.z) > 180) continue
    if (buildingMeshIntersects(b, w)) return true
  }
  return false
}

export function auditBuildingOverlaps(day: PrebuiltDay, strings: readonly string[]): Array<{ building: OverlapPiece; piece: OverlapPiece; key: string; index: number }> {
  const buildings = overlapBuildings(day, strings)
  const out: Array<{ building: OverlapPiece; piece: OverlapPiece; key: string; index: number }> = []
  for (const key of ['cb', 'cw'] as const) {
    const a = day[key], stride = key === 'cb' ? 10 : 7, o = key === 'cb' ? 1 : 0
    for (let i = 0; i < a.length; i += stride) {
      if (key === 'cb' && a[i] !== 0 && a[i] !== 1) continue
      const piece = { src: strings[a[i + o]], x: a[i + o + 1], y: a[i + o + 2], z: a[i + o + 3], yaw: a[i + o + 4], s: a[i + o + 5] }
      for (const b of buildings) {
        if (Math.abs(b.x - piece.x) > 180 || Math.abs(b.z - piece.z) > 180) continue
        if (buildingMeshIntersects(b, piece)) { out.push({ building: b, piece, key, index: i }); break }
      }
    }
  }
  return out
}
