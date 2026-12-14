
/**
 * Bake lilypad chunk GLBs for Labyrinthia (scripts/build-lilypad-chunks.ts, npm run build-lilypads).
 *
 * The water is divided into CHUNK m squares. Each chunk holds 2x2 cells of CELL m, and each cell gets one lilypad cluster.
 * A chunk is one entity whose GLB contains only the clusters for the cells that are free of piers: 15 variants (bitmask 1..15,
 * bit i = cell i present) x LAYOUTS layout variants. Pads are Flagtag's LilyPad_01 mesh, baked with position, yaw and scale.
 *
 * Writes assets/models/LilyPad_01/chunks/chunk-<layout>-<mask>.glb and src/client/lilypadChunks.ts (pad positions per cell,
 * so the runtime can test pier clearance and bounds without loading the GLBs).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CHUNK = 64
const CELL = CHUNK / 2
const LAYOUTS = 3
const PAD_RADIUS = 0.41

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Pad = { x: number; z: number; s: number; yaw: number }

// ── pad mesh (DCL local space: glTF x negated, winding reversed) ──
const mesh = JSON.parse(readFileSync(resolve(ROOT, 'scripts/lilypad-mesh.json'), 'utf8')) as { pos: number[]; nor: number[]; uv: number[]; idx: number[] }

/** Cluster for one cell, in chunk-local coordinates. Cell index: bit 0 = x, bit 1 = z (0 = low half). */
function cellCluster(layout: number, cell: number): Pad[] {
  const rand = rng(1000 + layout * 97 + cell * 7919)
  const cx = ((cell & 1) ? 1 : -1) * CELL / 2
  const cz = ((cell & 2) ? 1 : -1) * CELL / 2
  const count = 4 + Math.floor(rand() * 6) // 4..9
  const pads: Pad[] = []
  const spread = 8 + rand() * 4
  for (let t = 0; t < count * 30 && pads.length < count; t++) {
    const s = 3 + rand() * 4 // scale 3..7
    const r = s * PAD_RADIUS
    const a = rand() * Math.PI * 2
    const d = Math.sqrt(rand()) * spread
    const x = cx + Math.cos(a) * d
    const z = cz + Math.sin(a) * d
    // stay inside the chunk (small margin) so a chunk never spills into its neighbour
    if (Math.abs(x) + r > CHUNK / 2 - 0.3 || Math.abs(z) + r > CHUNK / 2 - 0.3) continue
    if (pads.some((p) => Math.hypot(x - p.x, z - p.z) < r + p.s * PAD_RADIUS + 0.4)) continue
    pads.push({ x, z, s, yaw: rand() * 360 })
  }
  return pads
}

const layouts: Pad[][][] = []
for (let l = 0; l < LAYOUTS; l++) {
  const cells: Pad[][] = []
  for (let c = 0; c < 4; c++) cells.push(cellCluster(l, c))
  layouts.push(cells)
}

// ── GLB writer ──
class Buf {
  parts: Buffer[] = []
  len = 0
  align(n: number) { while (this.len % n) { this.parts.push(Buffer.from([0])); this.len++ } }
  push(b: Buffer) { const o = this.len; this.parts.push(b); this.len += b.length; return o }
  f32(arr: number[]) { this.align(4); const b = Buffer.alloc(arr.length * 4); arr.forEach((v, i) => b.writeFloatLE(v, i * 4)); return this.push(b) }
  u32(arr: number[]) { this.align(4); const b = Buffer.alloc(arr.length * 4); arr.forEach((v, i) => b.writeUInt32LE(v, i * 4)); return this.push(b) }
  concat() { return Buffer.concat(this.parts) }
}

function buildGlb(pads: Pad[], name: string): Buffer {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []
  for (const p of pads) {
    const a = (p.yaw * Math.PI) / 180
    const c = Math.cos(a), s = Math.sin(a)
    const base = pos.length / 3
    for (let i = 0; i < mesh.pos.length; i += 3) {
      const x = mesh.pos[i] * p.s, y = mesh.pos[i + 1] * p.s, z = mesh.pos[i + 2] * p.s
      // yaw about +Y
      pos.push(p.x + x * c + z * s, y, p.z - x * s + z * c)
      const nx = mesh.nor[i], ny = mesh.nor[i + 1], nz = mesh.nor[i + 2]
      nor.push(nx * c + nz * s, ny, -nx * s + nz * c)
    }
    for (const v of mesh.uv) uv.push(v)
    for (const k of mesh.idx) idx.push(base + k)
  }
  const buf = new Buf()
  const views: object[] = [], acc: object[] = []
  const view = (off: number, len: number, target?: number) => { const v: any = { buffer: 0, byteOffset: off, byteLength: len }; if (target) v.target = target; views.push(v); return views.length - 1 }
  const n = pos.length / 3
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i + k]); mx[k] = Math.max(mx[k], pos[i + k]) }
  const pOff = buf.f32(pos); const pA = acc.push({ bufferView: view(pOff, pos.length * 4, 34962), componentType: 5126, count: n, type: 'VEC3', min: mn, max: mx }) - 1
  const nOff = buf.f32(nor); const nA = acc.push({ bufferView: view(nOff, nor.length * 4, 34962), componentType: 5126, count: n, type: 'VEC3' }) - 1
  const tOff = buf.f32(uv); const tA = acc.push({ bufferView: view(tOff, uv.length * 4, 34962), componentType: 5126, count: n, type: 'VEC2' }) - 1
  const iOff = buf.u32(idx); const iA = acc.push({ bufferView: view(iOff, idx.length * 4, 34963), componentType: 5125, count: idx.length, type: 'SCALAR' }) - 1
  const gltf: any = {
    asset: { version: '2.0', generator: 'labyrinthia build-lilypad-chunks' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name, mesh: 0 }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: pA, NORMAL: nA, TEXCOORD_0: tA }, indices: iA, material: 0 }] }],
    materials: [{ name: 'PiratesPack_MAT', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 }, alphaMode: 'OPAQUE', doubleSided: true }],
    textures: [{ source: 0 }],
    images: [{ uri: '../PiratesPack_TX.png.png' }],
    accessors: acc,
    bufferViews: views,
    buffers: [{ byteLength: 0 }],
  }
  const bin = buf.concat()
  gltf.buffers[0].byteLength = bin.length
  let json = Buffer.from(JSON.stringify(gltf))
  while (json.length % 4) json = Buffer.concat([json, Buffer.from(' ')])
  const binPad = Buffer.alloc((4 - (bin.length % 4)) % 4)
  const total = 12 + 8 + json.length + 8 + bin.length + binPad.length
  const out = Buffer.alloc(total)
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8)
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20)
  const b0 = 20 + json.length
  out.writeUInt32LE(bin.length + binPad.length, b0); out.writeUInt32LE(0x004e4942, b0 + 4)
  bin.copy(out, b0 + 8)
  return out
}

const outDir = resolve(ROOT, 'assets/models/LilyPad_01/chunks')
mkdirSync(outDir, { recursive: true })
let files = 0, bytes = 0
for (let l = 0; l < LAYOUTS; l++) {
  for (let mask = 1; mask < 16; mask++) {
    const pads: Pad[] = []
    for (let c = 0; c < 4; c++) if (mask & (1 << c)) pads.push(...layouts[l][c])
    const glb = buildGlb(pads, 'LilypadChunk_' + l + '_' + mask)
    writeFileSync(resolve(outDir, 'chunk-' + l + '-' + mask + '.glb'), glb)
    files++; bytes += glb.length
  }
}
const r3 = (v: number) => Math.round(v * 1000) / 1000
const data = layouts.map((cells) => cells.map((pads) => pads.map((p) => [r3(p.x), r3(p.z), r3(p.s)])))
const ts = '/** Generated by scripts/build-lilypad-chunks.ts. Do not edit. */\n'
  + '/** Chunk side (m) and cell side (m). */\nexport const LILY_CHUNK = ' + CHUNK + '\nexport const LILY_CELL = ' + CELL + '\n'
  + 'export const LILY_LAYOUTS = ' + LAYOUTS + '\nexport const LILY_PAD_RADIUS = ' + PAD_RADIUS + '\n'
  + '/** LILY_CHUNKS[layout][cell] = pads as [x, z, scale] in chunk-local metres. Cell bit 0 = +x half, bit 1 = +z half. */\n'
  + 'export const LILY_CHUNKS: [number, number, number][][][] = ' + JSON.stringify(data) + '\n'
writeFileSync(resolve(ROOT, 'src/client/lilypadChunks.ts'), ts)
const padCounts = layouts.map((cells) => cells.map((c) => c.length))
console.log('[lilypads] wrote ' + files + ' chunk GLBs, ' + bytes + ' bytes; pads per cell ' + JSON.stringify(padCounts))
