// Writes assets/models/d20-outline.glb: black bars along the 30 edges of assets/models/d20-gold.glb, like the lines on the
// tiles. Run again after changing WIDTH: node scripts/make-d20-outline.cjs
const fs = require('fs'), path = require('path')
/** Thickness of the lines in the size of the model; the d20s are shown at 0.85 of that. */
const WIDTH = 0.07
const R = 1.001, p = (1 + Math.sqrt(5)) / 2, l = Math.hypot(1, p), sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = a => { const n = Math.hypot(...a); return a.map(v => v / n) }, at = (o, ...m) => o.map((v, i) => v + m.reduce((s, [d, k]) => s + d[i] * k, 0))
const corners = []
for (const s of [-1, 1]) for (const t of [-1, 1]) corners.push([s, t * p, 0], [0, s, t * p], [t * p, 0, s])
for (const c of corners) for (let k = 0; k < 3; k++) c[k] *= R / l
const P = [], N = [], I = []
const quad = (q, n) => { const s = P.length, c = cross(sub(q[1], q[0]), sub(q[2], q[0])), out = c[0] * n[0] + c[1] * n[1] + c[2] * n[2] > 0; for (const v of q) { P.push(v); N.push(n) } I.push(...(out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(k => s + k)) }
const side = Math.min(...corners.slice(1).map(c => Math.hypot(...sub(c, corners[0])))), h = WIDTH / 2
let edges = 0
for (let i = 0; i < 12; i++) for (let j = 0; j < i; j++) {
  const a = corners[i], b = corners[j]; if (Math.hypot(...sub(a, b)) > side * 1.01) continue
  edges++
  const up = unit(at(a, [b, 1])), along = unit(sub(b, a)), across = cross(along, up)
  for (const [n, m] of [[up, across], [across, up]]) for (const s of [-1, 1]) quad([at(a, [n, s * h], [m, -h]), at(a, [n, s * h], [m, h]), at(b, [n, s * h], [m, h]), at(b, [n, s * h], [m, -h])], n.map(v => v * s))
}
// A knob on each corner closes the gaps between the bars.
for (const c of corners) for (const a of corners) for (const b of corners) for (const d of corners) {
  if (corners.indexOf(a) >= corners.indexOf(b) || corners.indexOf(b) >= corners.indexOf(d) || [[a, b], [b, d], [a, d]].some(([x, y]) => Math.hypot(...sub(x, y)) > side * 1.01)) continue
  const k = WIDTH * 0.72 / R, t = [a, b, d].map(v => at(c, [v, k])), n = unit(at(a, [b, 1], [d, 1])), q = cross(sub(t[1], t[0]), sub(t[2], t[0])), s = P.length
  t.forEach(v => { P.push(v); N.push(n) }); I.push(...(q[0] * n[0] + q[1] * n[1] + q[2] * n[2] > 0 ? [0, 1, 2] : [0, 2, 1]).map(k => s + k))
}
if (edges !== 30) throw new Error('edges ' + edges)
const f = a => Buffer.from(new Float32Array(a.flat()).buffer), parts = [f(P), f(N), Buffer.from(new Uint16Array(I).buffer)], size = parts.reduce((s, b) => s + b.length, 0), pad = (4 - size % 4) % 4
let o = 0; const views = parts.map(b => { const v = { buffer: 0, byteOffset: o, byteLength: b.length }; o += b.length; return v })
const doc = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'outline' }], meshes: [{ name: 'outline', primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
  materials: [{ name: 'Outline', pbrMetallicRoughness: { baseColorFactor: [0, 0, 0, 1], metallicFactor: 0, roughnessFactor: 1 } }], buffers: [{ byteLength: size + pad }], bufferViews: views,
  accessors: [{ bufferView: 0, componentType: 5126, count: P.length, type: 'VEC3', min: [0, 1, 2].map(k => Math.min(...P.map(v => Math.fround(v[k])))), max: [0, 1, 2].map(k => Math.max(...P.map(v => Math.fround(v[k])))) }, { bufferView: 1, componentType: 5126, count: N.length, type: 'VEC3' }, { bufferView: 2, componentType: 5123, count: I.length, type: 'SCALAR' }] }
let json = Buffer.from(JSON.stringify(doc)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)])
const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + size + pad, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16); mid.writeUInt32LE(size + pad, 0); mid.write('BIN\0', 4)
fs.writeFileSync(path.join(__dirname, '../assets/models/d20-outline.glb'), Buffer.concat([head, json, mid, ...parts, Buffer.alloc(pad)]))
console.log('d20-outline.glb:', I.length / 3, 'triangles')
