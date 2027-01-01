/** Clear vertical columns through the centres of orb huts and tower05 buildings. */
import { MOSS_EDGES } from '../client/mossEdges'
import { CB_KIND_ROOF, CB_KIND_TILE, CB_KIND_WALL, PrebuiltDay } from './prebuiltTypes'
import { intersectsAnyBuilding, overlapBuildings } from './buildingOverlap'

export type ColumnRect = [number, number, number, number]
export interface ColumnArea { rect: ColumnRect; y: number; core: boolean }
export interface Building { x: number; y: number; z: number; src: string }

const mod = (n: number) => ((n % 4) + 4) % 4
export function columnRotate(x: number, z: number, r: number): [number, number] {
  switch (mod(r)) {
    case 1: return [z, -x]
    case 2: return [-x, -z]
    case 3: return [-z, x]
    default: return [x, z]
  }
}
export function columnRectsOverlap(a: ColumnRect, b: ColumnRect, tolerance = 0.08): boolean {
  return Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > tolerance &&
    Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > tolerance
}

export function modelColumnRect(x: number, z: number, yaw: number, s: number, r: ColumnRect): ColumnRect {
  const q = Math.round(yaw / 90)
  const a = columnRotate(r[0] * s, r[1] * s, q)
  const b = columnRotate(r[2] * s, r[3] * s, q)
  return [x + Math.min(a[0], b[0]), z + Math.min(a[1], b[1]), x + Math.max(a[0], b[0]), z + Math.max(a[1], b[1])]
}

export function armColumnRect(x: number, z: number, d: number, from = 0, to = 32): ColumnRect {
  const a = [0, 1, 0, -1][mod(d)], b = [1, 0, -1, 0][mod(d)]
  const x0 = x + a * from, x1 = x + a * to, z0 = z + b * from, z1 = z + b * to
  return [Math.min(x0, x1) - (a ? 0 : 10), Math.min(z0, z1) - (b ? 0 : 10),
    Math.max(x0, x1) + (a ? 0 : 10), Math.max(z0, z1) + (b ? 0 : 10)]
}

export function buildingFromPiece(src: string, x: number, y: number, z: number, yaw: number, s: number): Building | null {
  const m = /\/(orb-hut-(?:bowl|peak)|tower05)-(turn|fork-a|fork-b|cross)(?:-(?:c84|c108|s132|s156))?(?:-groundtrim)?\.glb$/.exec(src)
  if (!m) return null
  const v = m[2]
  const c = v === 'turn' || v === 'cross' ? [32, 32] : v === 'fork-a' ? [0, 32] : [0, 0]
  const p = columnRotate(c[0], c[1], Math.round(yaw / 90))
  return { x: x + p[0] * s, y, z: z + p[1] * s, src }
}

export function buildingsOf(day: PrebuiltDay, strings: readonly string[]): Building[] {
  const out: Building[] = []
  for (const city of [false, true]) {
    const arr = city ? day.cb : day.lt, o = city ? 1 : 0
    for (let i = 0; i < arr.length; i += 10) {
      if (city && arr[i] !== CB_KIND_TILE) continue
      const b = buildingFromPiece(strings[arr[i + o]] ?? '', arr[i + o + 1], arr[i + o + 2], arr[i + o + 3], arr[i + o + 4], arr[i + o + 5])
      if (b && !out.some(a => Math.abs(a.x - b.x) < .1 && Math.abs(a.z - b.z) < .1 && Math.abs(a.y - b.y) < .1)) out.push(b)
    }
  }
  return out
}

/** All four sides are kept clear, including deck arms that session matching may change. */
export function areasOf(day: PrebuiltDay, strings: readonly string[]): ColumnArea[] {
  const out: ColumnArea[] = []
  for (const b of buildingsOf(day, strings)) out.push({ rect: [b.x - 42, b.z - 42, b.x + 42, b.z + 42], y: b.y, core: true })
  for (const city of [false, true]) {
    const arr = city ? day.cb : day.lt, o = city ? 1 : 0
    for (let i = 0; i < arr.length; i += 10) {
      if (city && arr[i] !== CB_KIND_TILE) continue
      const src = strings[arr[i + o]] ?? ''
      const b = buildingFromPiece(src, arr[i + o + 1], arr[i + o + 2], arr[i + o + 3], arr[i + o + 4], arr[i + o + 5])
      if (!b) continue
      const v = /-(turn|fork-a|fork-b|cross)(?:-(?:c84|c108|s132|s156))?(?:-groundtrim)?\.glb$/.exec(src)![1]
      const align = v === 'fork-a' ? 1 : v === 'fork-b' ? 2 : 0
      const q = mod(Math.round(arr[i + o + 4] / 90) - align)
      const ds: number[] = []
      if (v === 'fork-a' || v === 'cross') ds.push(mod(3 + q))
      if (v === 'fork-b' || v === 'cross') ds.push(mod(2 + q))
      const offset = columnRotate(-32, -32, q)
      for (const d of ds) out.push({ rect: armColumnRect(b.x + offset[0], b.z + offset[1], d, 10, 32), y: b.y, core: false })
    }
  }
  return out
}

/** Remove nonessential architecture and moss from building columns. Integral central floors remain. */
export function clearBuildingArchitecture(day: PrebuiltDay, strings: readonly string[]): PrebuiltDay {
  const buildings = buildingsOf(day, strings)
  if (!buildings.length) return day
  const removed: Array<{ src: string; x: number; y: number; z: number; yaw: number; s: number }> = []
  const integral = (x: number, y: number, z: number) =>
    buildings.some(b => Math.abs(b.x - x) < 1 && Math.abs(b.z - z) < 1 && Math.abs(b.y - y) < 1)

  // Preserve architecture in open space. Only actual mesh intersections are removed.
  // Cistern walls contain water and must never be removed.
  const meshBuildings = overlapBuildings(day, strings)
  const cb: number[] = []
  for (let i = 0; i < day.cb.length; i += 10) {
    const a = day.cb.slice(i, i + 10)
    const src = strings[a[1]] ?? ''
    const x = a[2], y = a[3], z = a[4], yaw = a[5], s = a[6]
    let remove = false
    if (a[0] === CB_KIND_WALL || (a[0] !== CB_KIND_TILE && src.includes('/archinfill/')) ||
        (a[0] === CB_KIND_ROOF && !integral(x, y, z))) {
      remove = intersectsAnyBuilding(meshBuildings, { src, x, y, z, yaw, s })
    }
    if (remove) removed.push({ src, x, y, z, yaw, s })
    else cb.push(...a)
  }
  const cw = day.cw
  // Internal arch-window ledges are halfway down the wall, not exterior top edges.
  const attached = (w: typeof removed[number], m: number[]): boolean => {
    if (Math.abs(w.x - m[1]) > 80 || Math.abs(w.z - m[3]) > 80) return false
    const l = columnRotate((m[1] - w.x) / w.s, (m[3] - w.z) / w.s, -Math.round(w.yaw / 90))
    const ly = (m[2] - w.y) / w.s
    const src = w.src.replace('-groundtrim.glb', '.glb')
    for (const e of MOSS_EDGES[src] ?? []) {
      if (Math.abs(e[4] - ly) > .03) continue
      const dx = e[2] - e[0], dz = e[3] - e[1], ll = dx * dx + dz * dz
      if (ll < 1e-8) continue
      const t = Math.max(0, Math.min(1, ((l[0] - e[0]) * dx + (l[1] - e[1]) * dz) / ll))
      if (Math.hypot(l[0] - e[0] - dx * t, l[1] - e[1] - dz * t) < .08) return true
    }
    return false
  }

  const remainingArchitecture: typeof removed = []
  for (let i = 0; i < cb.length; i += 10) remainingArchitecture.push({ src: strings[cb[i + 1]], x: cb[i + 2], y: cb[i + 3], z: cb[i + 4], yaw: cb[i + 5], s: cb[i + 6] })
  for (let i = 0; i < day.lt.length; i += 10) remainingArchitecture.push({ src: strings[day.lt[i]], x: day.lt[i + 1], y: day.lt[i + 2], z: day.lt[i + 3], yaw: day.lt[i + 4], s: day.lt[i + 5] })
  for (let i = 0; i < day.bw.length; i += 10) remainingArchitecture.push({ src: strings[day.bw[i]], x: day.bw[i + 1], y: day.bw[i + 2], z: day.bw[i + 3], yaw: day.bw[i + 4], s: day.bw[i + 5] })

  const ms: number[] = []
  let mossRemoved = 0
  for (let i = 0; i < day.ms.length; i += 9) {
    const m = day.ms.slice(i, i + 9)
    let drop = false
    if (day) {
      const onRemoved = removed.some(w => attached(w, m))
      const onArchLedge = remainingArchitecture.some(w => w.src.includes('/archinfill/') && attached(w, m))
      if (onRemoved || onArchLedge) {
        // Keep moss if another non-arch surface still supports the same edge.
        drop = !remainingArchitecture.some(w => !w.src.includes('/archinfill/') && attached(w, m))
      }
    }
    if (drop) mossRemoved++
    else ms.push(...m)
  }
  if (!removed.length && !mossRemoved) return day
  return { ...day, cb, cw, ms }
}
