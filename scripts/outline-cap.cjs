// Redraws the black lines on the closed end of the end piece (tile32-cap.glb), which were missing on its sides and on part
// of its deck. Same width and distance from the surface as on the other tiles. Safe to run again: node scripts/outline-cap.cjs
const fs = require('fs'), path = require('path')
const file = path.join(__dirname, '../assets/models/tiles32_shortcol/tile32-cap.glb'), glb = fs.readFileSync(file)
const n = glb.readUInt32LE(12), doc = JSON.parse(glb.subarray(20, 20 + n)), bin = glb.subarray(28 + n)
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }
const bytes = a => {
  const v = doc.bufferViews[a.bufferView], size = WIDTH[a.type] * SIZE[a.componentType], step = v.byteStride || size, at = (v.byteOffset || 0) + (a.byteOffset || 0)
  return Buffer.concat(Array.from({ length: a.count }, (_, i) => bin.subarray(at + i * step, at + i * step + size)))
}
const data = doc.accessors.map(bytes)
const prim = doc.meshes[doc.nodes.find(k => k.name === 'outline').mesh].primitives[0], { POSITION, NORMAL, TEXCOORD_0 } = prim.attributes
const floats = b => Array.from({ length: b.length / 4 }, (_, i) => b.readFloatLE(i * 4)), index = doc.accessors[prim.indices], size = SIZE[index.componentType]
const P = floats(data[POSITION]), N = floats(data[NORMAL]), U = floats(data[TEXCOORD_0])
const I = Array.from({ length: index.count }, (_, i) => data[prim.indices].readUIntLE(i * size, size))

// The closed end is the face y = -5, x from -5 to 5; z runs down from the deck at -0.25.
const END = -5, HALF = 5, TOP = -0.25, FOOT = 159.75, OUT = 0.004, IN = 0.038
const kept = []
for (let i = 0; i < I.length; i += 3) { const t = I.slice(i, i + 3); if (!t.every(k => P[k * 3 + 1] < END + 0.1)) kept.push(...t) }
const quad = (a, b, c, d, normal) => {
  const s = P.length / 3, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i])
  const front = (u[1] * w[2] - u[2] * w[1]) * normal[0] + (u[2] * w[0] - u[0] * w[2]) * normal[1] + (u[0] * w[1] - u[1] * w[0]) * normal[2] > 0
  for (const p of [a, b, c, d]) { P.push(...p); N.push(...normal); U.push(0, 0) }
  kept.push(...(front ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(k => s + k))
}
const y0 = END - OUT, y1 = END + IN, z0 = TOP - OUT, z1 = FOOT + OUT
for (const s of [-1, 1]) {
  const x = s * (HALF + OUT), xi = s * (HALF - IN)
  quad([x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1], [s, 0, 0])
  quad([x, y0, z0], [xi, y0, z0], [xi, y0, z1], [x, y0, z1], [0, -1, 0])
}
for (const [z, into, normal] of [[z0, TOP + IN, -1], [z1, FOOT - IN, 1]]) {
  const x = HALF + OUT
  quad([-x, y0, z], [x, y0, z], [x, y1, z], [-x, y1, z], [0, 0, normal])
  quad([-x, y0, z], [x, y0, z], [x, y0, into], [-x, y0, into], [0, -1, 0])
}
// Drop the corners nothing uses any more, then pack everything again.
const order = [...new Set(kept)], at = new Map(order.map((k, i) => [k, i])), f32 = (list, w) => Buffer.from(new Float32Array(order.flatMap(k => list.slice(k * w, k * w + w))).buffer)
const set = (i, b, count) => { data[i] = b; doc.accessors[i].count = count }
set(POSITION, f32(P, 3), order.length); set(NORMAL, f32(N, 3), order.length); set(TEXCOORD_0, f32(U, 2), order.length)
index.componentType = 5123; set(prim.indices, Buffer.from(new Uint16Array(kept.map(k => at.get(k))).buffer), kept.length)
const used = floats(data[POSITION])
doc.accessors[POSITION].min = [0, 1, 2].map(k => Math.min(...used.filter((_, i) => i % 3 === k))); doc.accessors[POSITION].max = [0, 1, 2].map(k => Math.max(...used.filter((_, i) => i % 3 === k)))
let size2 = 0; const parts = [], targets = doc.accessors.map(a => doc.bufferViews[a.bufferView].target)
doc.bufferViews = data.map((b, i) => { const v = { buffer: 0, byteOffset: size2, byteLength: b.length, ...(targets[i] && { target: targets[i] }) }, pad = Buffer.alloc((4 - b.length % 4) % 4); parts.push(b, pad); size2 += b.length + pad.length; return v })
doc.accessors.forEach((a, i) => { a.bufferView = i; delete a.byteOffset }); doc.buffers = [{ byteLength: size2 }]
let json = Buffer.from(JSON.stringify(doc)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)])
const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + size2, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16); mid.writeUInt32LE(size2, 0); mid.write('BIN\0', 4)
fs.writeFileSync(file, Buffer.concat([head, json, mid, ...parts]))
