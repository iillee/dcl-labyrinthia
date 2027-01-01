/** Shared body-mesh queries for final level generation and audits. */
import { MOSS_EDGES, MOSS_MESHES, MOSS_MESH_INDEX } from '../client/mossEdges'
import { PrebuiltDay } from './prebuiltTypes'
import { groundTrimSrc } from './groundTrim'

export type V3 = [number, number, number]
export interface ArchMesh { tri: Float32Array; boxes: Float32Array; lo: V3; hi: V3 }
export interface ArchInstance {
  src: string
  x: number; y: number; z: number
  r: number; s: number
  mesh: ArchMesh
  lo: V3; hi: V3
  key: string
  index: number
}

export const quarter = (r: number): number => ((r % 4) + 4) % 4
export function quarterRotate(x: number, z: number, r: number): [number, number] {
  switch (quarter(r)) {
    case 1: return [z, -x]
    case 2: return [-x, -z]
    case 3: return [-z, x]
    default: return [x, z]
  }
}
export const architectureSrc = (src: string): string =>
  src.replace('-groundtrim.glb', '.glb').replace('/tiles32/', '/tiles32_shortcol/')

function decode(s: string): ArrayBuffer {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const lut = new Int16Array(128).fill(-1)
  for (let i = 0; i < abc.length; i++) lut[abc.charCodeAt(i)] = i
  const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0
  const buf = new ArrayBuffer(Math.floor(s.length * 3 / 4) - pad)
  const out = new Uint8Array(buf)
  let acc = 0, bits = 0, o = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 128 || lut[c] < 0) continue
    acc = ((acc << 6) | lut[c]) & 0xffffff; bits += 6
    if (bits >= 8) { bits -= 8; if (o < out.length) out[o++] = (acc >> bits) & 255 }
  }
  return buf
}

const cache = new Map<number, ArchMesh>()
export function architectureMesh(src: string): ArchMesh | null {
  let canonical = architectureSrc(src)
  let idx = MOSS_MESH_INDEX[canonical]
  if (idx === undefined && canonical.includes('/archinfill/')) {
    canonical = 'assets/models/archinfill/arch-infill.glb'
    idx = MOSS_MESH_INDEX[canonical]
  }
  if (idx === undefined) return null
  const old = cache.get(idx)
  if (old) return old
  const dv = new DataView(decode(MOSS_MESHES[idx]))
  const nv = dv.getUint16(0, true), nt = dv.getUint16(2, true)
  const tri = new Float32Array(nt * 9), boxes = new Float32Array(nt * 6)
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity]
  const io = 4 + nv * 6
  for (let i = 0; i < nt; i++) {
    for (let k = 0; k < 3; k++) { boxes[i * 6 + k] = Infinity; boxes[i * 6 + 3 + k] = -Infinity }
    for (let j = 0; j < 3; j++) {
      const vi = dv.getUint16(io + (i * 3 + j) * 2, true)
      for (let k = 0; k < 3; k++) {
        const v = dv.getInt16(4 + vi * 6 + k * 2, true) / 100
        tri[i * 9 + j * 3 + k] = v
        lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v)
        boxes[i * 6 + k] = Math.min(boxes[i * 6 + k], v)
        boxes[i * 6 + 3 + k] = Math.max(boxes[i * 6 + 3 + k], v)
      }
    }
  }
  const m = { tri, boxes, lo, hi }
  cache.set(idx, m)
  return m
}

export function archInstance(src: string, x: number, y: number, z: number, yaw: number, s = 2, key = '', index = 0): ArchInstance | null {
  const mesh = architectureMesh(src)
  if (!mesh) return null
  const r = quarter(Math.round(yaw / 90))
  const a = quarterRotate(mesh.lo[0] * s, mesh.lo[2] * s, r)
  const b = quarterRotate(mesh.hi[0] * s, mesh.hi[2] * s, r)
  return {
    src, x, y, z, r, s, mesh, key, index,
    lo: [x + Math.min(a[0], b[0]), Math.max(.02, y + mesh.lo[1] * s), z + Math.min(a[1], b[1])],
    hi: [x + Math.max(a[0], b[0]), y + mesh.hi[1] * s, z + Math.max(a[1], b[1])],
  }
}

export class ArchitectureScene {
  items: ArchInstance[] = []
  private hash = new Map<string, ArchInstance[]>()
  constructor(day?: PrebuiltDay, strings: readonly string[] = []) {
    if (!day) return
    for (const key of ['lt', 'cb', 'bw', 'cw'] as const) {
      const a = day[key] ?? [], stride = key === 'cw' ? 7 : 10, o = key === 'cb' ? 1 : 0
      for (let i = 0; i < a.length; i += stride) {
        const src = strings[a[i + o]] ?? ''
        this.add(archInstance(groundTrimSrc(src, a[i + o + 2]), a[i + o + 1], a[i + o + 2], a[i + o + 3], a[i + o + 4], a[i + o + 5], key, i))
      }
    }
  }
  add(i: ArchInstance | null): void {
    if (!i) return
    this.items.push(i)
    for (let x = Math.floor(i.lo[0] / 64); x <= Math.floor(i.hi[0] / 64); x++)
      for (let z = Math.floor(i.lo[2] / 64); z <= Math.floor(i.hi[2] / 64); z++) {
        const k = x + ',' + z
        let l = this.hash.get(k)
        if (!l) { l = []; this.hash.set(k, l) }
        l.push(i)
      }
  }
  near(lo: V3, hi: V3): ArchInstance[] {
    const seen = new Set<ArchInstance>()
    for (let x = Math.floor(lo[0] / 64); x <= Math.floor(hi[0] / 64); x++)
      for (let z = Math.floor(lo[2] / 64); z <= Math.floor(hi[2] / 64); z++) {
        const l = this.hash.get(x + ',' + z)
        if (l) for (const i of l) {
          if (i.hi[0] < lo[0] || i.lo[0] > hi[0] || i.hi[1] < lo[1] || i.lo[1] > hi[1] || i.hi[2] < lo[2] || i.lo[2] > hi[2]) continue
          seen.add(i)
        }
      }
    return [...seen]
  }
}

/** Distances in metres along a world-space ray; includes all crossings. */
export function archRay(i: ArchInstance, o: V3, d: V3, max: number, first = false): number[] {
  const end: V3 = [o[0] + d[0] * max, o[1] + d[1] * max, o[2] + d[2] * max]
  for (let k = 0; k < 3; k++) {
    if (Math.max(o[k], end[k]) < i.lo[k] - .001 || Math.min(o[k], end[k]) > i.hi[k] + .001) return []
  }
  const lp = quarterRotate((o[0] - i.x) / i.s, (o[2] - i.z) / i.s, -i.r)
  const ld = quarterRotate(d[0] / i.s, d[2] / i.s, -i.r)
  const ox = lp[0], oy = (o[1] - i.y) / i.s, oz = lp[1]
  const dx = ld[0], dy = d[1] / i.s, dz = ld[1]
  const ex = ox + dx * max, ey = oy + dy * max, ez = oz + dz * max
  const lx = Math.min(ox, ex) - .001, hx = Math.max(ox, ex) + .001
  const ly = Math.min(oy, ey) - .001, hy = Math.max(oy, ey) + .001
  const lz = Math.min(oz, ez) - .001, hz = Math.max(oz, ez) + .001
  const t = i.mesh.tri, b = i.mesh.boxes
  const hits: number[] = []
  for (let n = 0, p = 0; n < t.length; n += 9, p += 6) {
    if (b[p] > hx || b[p + 3] < lx || b[p + 1] > hy || b[p + 4] < ly || b[p + 2] > hz || b[p + 5] < lz) continue
    const e1x = t[n + 3] - t[n], e1y = t[n + 4] - t[n + 1], e1z = t[n + 5] - t[n + 2]
    const e2x = t[n + 6] - t[n], e2y = t[n + 7] - t[n + 1], e2z = t[n + 8] - t[n + 2]
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x
    const det = e1x * px + e1y * py + e1z * pz
    if (Math.abs(det) < 1e-10) continue
    const tx = ox - t[n], ty = oy - t[n + 1], tz = oz - t[n + 2]
    const u = (tx * px + ty * py + tz * pz) / det
    if (u < -1e-6 || u > 1.000001) continue
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x
    const v = (dx * qx + dy * qy + dz * qz) / det
    if (v < -1e-6 || u + v > 1.000001) continue
    const h = (e2x * qx + e2y * qy + e2z * qz) / det
    if (h >= 0 && h <= max) {
      if (first) return [h]
      hits.push(h)
    }
  }
  hits.sort((a, b2) => a - b2)
  return hits.filter((h, n) => n === 0 || h - hits[n - 1] > .002)
}

export function archInside(i: ArchInstance, p: V3): boolean {
  if (p[0] <= i.lo[0] || p[0] >= i.hi[0] || p[1] <= i.lo[1] || p[1] >= i.hi[1] || p[2] <= i.lo[2] || p[2] >= i.hi[2]) return false
  const l = Math.hypot(.0113, 1, .0171)
  return archRay(i, p, [.0113 / l, 1 / l, .0171 / l], (i.hi[1] - p[1] + 1) * 1.01).length % 2 === 1
}

export function archEdges(src: string) {
  return MOSS_EDGES[architectureSrc(src)] ?? []
}
