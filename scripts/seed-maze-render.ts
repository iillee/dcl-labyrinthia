/** Draws the four seeds with the real tile models, so a layout can be looked at without the game:
 *  npx tsx scripts/seed-maze-render.ts <out.png> [maze number] [water stage 0-5] */
import { readFileSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { CONFIG } from '../src/config'

type V = number[]
const models = new Map<string, V[][]>()
function model(src: string): V[][] {
  let out = models.get(src)
  if (out) return out
  const b = readFileSync(src), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n)
  const read = (i: number): V[] => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], k = a.type === 'VEC3' ? 3 : 1, size = a.componentType === 5123 ? 2 : 4, st = v.byteStride ?? size * k
    return Array.from({ length: a.count }, (_, q) => Array.from({ length: k }, (_, c) => {
      const p = (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + q * st + c * size
      return a.componentType === 5126 ? bin.readFloatLE(p) : size === 2 ? bin.readUInt16LE(p) : bin.readUInt32LE(p)
    }))
  }
  out = []
  for (const node of j.nodes) {
    if (node.mesh === undefined || /outline|collider/i.test(node.name ?? '')) continue
    const [tx, ty, tz] = node.translation ?? [0, 0, 0], [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1]
    for (const p of j.meshes[node.mesh].primitives) {
      const pos = read(p.attributes.POSITION).map(([x, y, z]) => {
        const cx = 2 * (qy * z - qz * y), cy = 2 * (qz * x - qx * z), cz = 2 * (qx * y - qy * x)
        return [-(x + qw * cx + qy * cz - qz * cy + tx), y + qw * cy + qz * cx - qx * cz + ty, z + qw * cz + qx * cy - qy * cx + tz]
      }), idx = read(p.indices).flat()
      for (let i = 0; i < idx.length; i += 3) out.push([pos[idx[i]], pos[idx[i + 1]], pos[idx[i + 2]]])
    }
  }
  models.set(src, out)
  return out
}
const W = 1400, H = 1300, px = Buffer.alloc(W * H * 3, 235), zb = new Float32Array(W * H).fill(-1e9)
/** Stage of the water to draw: process.argv[4], 0 to 5. */
const STAGE = Number(process.argv[4] ?? 5)
const ORB: V[] = [[255, 0, 144], [0, 217, 255], [168, 84, 247], [0, 230, 91], [255, 224, 0]]
const COL: V[] = [[], [214, 107, 71], [255, 184, 21], [219, 41, 180], [45, 140, 245]]
function tri(a: V, b: V, c: V, rgb: V): void {
  const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
  if (Math.abs(d) < 1e-6) return
  for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))); y <= Math.min(H - 1, Math.max(a[1], b[1], c[1])); y++)
    for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))); x <= Math.min(W - 1, Math.max(a[0], b[0], c[0])); x++) {
      const v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
      if (v < 0 || w < 0 || v + w > 1) continue
      const z = a[2] + v * (b[2] - a[2]) + w * (c[2] - a[2]), i = y * W + x
      if (z > zb[i]) { zb[i] = z; px.set(rgb, i * 3) }
    }
}
const out = process.argv[2]
if (!out) throw new Error('usage: seed-maze-render.ts <out.png> [maze number]')
if (process.argv[3]) (CONFIG.seedMaze as { maze: number }).maze = Number(process.argv[3])
import('../src/seedMaze/layout').then(L => {
const xs = L.SEED_IDS.flatMap(s => L.partsFor(s).map(p => p.x)), zs = L.SEED_IDS.flatMap(s => L.partsFor(s).map(p => p.z))
const mx = (Math.min(...xs) + Math.max(...xs)) / 2, mz = (Math.min(...zs) + Math.max(...zs)) / 2
const k = 560 / (Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) * 1.15 + 120)
for (const s of L.SEED_IDS) {
  const ox = ((s - 1) % 2) * 700 + 350, oy = Math.floor((s - 1) / 2) * 650 + 400
  // View from the south-east, looking down.
  const view = ([x, y, z]: V): V => { const X = x - mx, Z = z - mz, h = y - 170, u = X * 0.92 + Z * 0.39, d = -X * 0.39 + Z * 0.92; return [ox + u * k, oy - (d * 0.75 + h * 0.66) * k, h * 0.75 - d * 0.66] }
  const draw = (pts: V[], base: V) => {
    const [a, b, c] = pts, n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])]
    const len = Math.hypot(...n) || 1, light = 0.5 + 0.5 * Math.abs(n[1]) / len + 0.12 * Math.abs(n[0]) / len, high = 0.55 + 0.45 * Math.max(0, Math.min(1, (a[1] - 90) / 200))
    tri(view(a), view(b), view(c), base.map(v => Math.min(255, v * light * high)))
  }
  for (const t of L.partsFor(s)) {
    const a = t.yaw * Math.PI / 180, cs = Math.round(Math.cos(a)), sn = Math.round(Math.sin(a))
    for (const face of model(t.src)) {
      const w = face.map(([x, y, z]) => [t.x + (x * cs + z * sn) * t.scale, t.y + y * t.scale, t.z + (z * cs - x * sn) * t.scale])
      // Cut the long piers 40 m down so the picture stays readable.
      if (Math.max(...w.map(p => p[1])) < t.y - 40) continue
      draw(w.map(p => [p[0], Math.max(p[1], t.y - 40), p[2]]), COL[s])
    }
  }
  // The sea: hides everything below it.
  { const y = L.WATERS[STAGE], x0 = mx - 560, x1 = mx + 560, z0 = mz - 560, z1 = mz + 560, sea = [150, 200, 225]
    for (const f of [[[x0, y, z0], [x1, y, z0], [x1, y, z1]], [[x0, y, z0], [x1, y, z1], [x0, y, z1]]]) tri(view(f[0]), view(f[1]), view(f[2]), sea) }
  for (const p of L.poolsFor(s)) {
    const [x0, x1, z0, z1] = [p.x - p.sx / 2, p.x + p.sx / 2, p.z - p.sz / 2, p.z + p.sz / 2]
    for (const f of [[[x0, p.y, z0], [x1, p.y, z0], [x1, p.y, z1]], [[x0, p.y, z0], [x1, p.y, z1], [x0, p.y, z1]]]) tri(view(f[0]), view(f[1]), view(f[2]), [70, 130, 230])
  }
  const mark = (x: number, y: number, z: number, q: number, rgb: V) => {
    const c = [[x - q, y, z - q], [x + q, y, z - q], [x + q, y, z + q], [x - q, y, z + q]]
    for (const f of [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]) tri(view(f[0]), view(f[1]), view(f[2]), rgb)
  }
  for (const g of L.GATES) if (g.seeds.includes(s)) { mark(g.x, g.y + 1, g.z, 10, [20, 20, 20]); mark(g.x, g.y + 2, g.z, 7, COL[L.otherSeed(g, s)]) }
  for (const [i, o] of L.ORBS.entries()) if (o.seed === s) mark(o.x, o.y + 2, o.z, 9, ORB[i])
  if (s === 1) for (const [i, w] of L.BOWLS.entries()) mark(w.x, w.y + 1, w.z, 16, ORB[i])
  if (s === 1) mark(L.LIGHT.x, L.LIGHT.y + 2, L.LIGHT.z, 12, [255, 255, 255])
  if (s === 1) mark(L.SPAWN.x, L.SPAWN.y + 1, L.SPAWN.z, 8, [255, 255, 255])
}
const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
const chunk = (type: string, data: Buffer) => { const t = Buffer.concat([Buffer.from(type), data]), o = Buffer.alloc(t.length + 8); o.writeUInt32BE(data.length, 0); t.copy(o, 4); o.writeUInt32BE(crc(t), t.length + 4); return o }
const raw = Buffer.alloc(H * (W * 3 + 1))
for (let y = 0; y < H; y++) px.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3)
const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 2], 8)
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
})
