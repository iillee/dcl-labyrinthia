// The seed maze's podium as one model: three steps and their black lines, the same shape as treasure.ts builds from 15
// boxes. Its colour comes from the level's gradient, like every tile. Run: node scripts/make-maze-podium.cjs
const fs = require('fs'), path = require('path')
/** expedition.ts `steps`, and the line sizes of treasure.ts: reach over the top, out of the block, down its side. */
const STEPS = [16, 12, 8].map((width, i) => ({ h: width / 2, top: (i + 1) * 0.3, bottom: i * 0.3 })), STROKE = 0.1, PROUD = 0.02, DOWN = 0.06
const mesh = () => ({ P: [], N: [], I: [] }), body = mesh(), lines = mesh()
function quad(m, n, ...p) {
  const s = m.P.length, u = p[1].map((v, i) => v - p[0][i]), w = p[2].map((v, i) => v - p[0][i])
  const front = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2] > 0
  m.P.push(...p); for (let i = 0; i < 4; i++) m.N.push(n)
  m.I.push(...(front ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(k => s + k))
}
for (let side = 0; side < 4; side++) {
  const c = [1, 0, -1, 0][side], s = [0, 1, 0, -1][side], at = (out, y, along) => [out * c - along * s, y, out * s + along * c]
  const wall = (m, r, y0, y1, k = 1) => quad(m, [c * k, 0, s * k], at(r, y0, -r), at(r, y0, r), at(r, y1, r), at(r, y1, -r))
  const ring = (m, r0, r1, y) => quad(m, [0, 1, 0], at(r0, y, -r0), at(r0, y, r0), at(r1, y, r1), at(r1, y, -r1))
  STEPS.forEach(({ h, top, bottom }, i) => {
    wall(body, h, bottom, top)
    if (i < 2) ring(body, h, STEPS[i + 1].h, top)
    wall(lines, h + PROUD, top - DOWN, top + PROUD); ring(lines, h + PROUD, h - STROKE, top + PROUD); wall(lines, h - STROKE, top, top + PROUD, -1)
  })
}
const { h, top } = STEPS[2]; quad(body, [0, 1, 0], [-h, top, -h], [h, top, -h], [h, top, h], [-h, top, h])

const views = [], accessors = [], bins = []; let size = 0
const add = (list, type, buf) => {
  bins.push(buf, Buffer.alloc((4 - buf.length % 4) % 4)); views.push({ buffer: 0, byteOffset: size, byteLength: buf.length, target: type === 'SCALAR' ? 34963 : 34962 }); size += buf.length + bins[bins.length - 1].length
  const box = type === 'VEC3' && { min: [0, 1, 2].map(k => Math.min(...list.map(p => Math.fround(p[k])))), max: [0, 1, 2].map(k => Math.max(...list.map(p => Math.fround(p[k])))) }
  return accessors.push({ bufferView: views.length - 1, componentType: type === 'SCALAR' ? 5123 : 5126, count: list.length, type, ...box }) - 1
}
const f32 = l => Buffer.from(new Float32Array(l.flat()).buffer)
const prim = (m, material) => ({ attributes: { POSITION: add(m.P, 'VEC3', f32(m.P)), NORMAL: add(m.N, 'VEC3', f32(m.N)), TEXCOORD_0: add(m.P, 'VEC2', f32(m.P.map(p => [0.5, 1 - p[1] / 320]))) }, indices: add(m.I, 'SCALAR', Buffer.from(new Uint16Array(m.I).buffer)), material })
const meshes = [{ name: 'body', primitives: [prim(body, 0)] }, { name: 'outline', primitives: [prim(lines, 1)] }]
const colour = (name, c) => ({ name, pbrMetallicRoughness: { baseColorFactor: [...c, 1], metallicFactor: 0 } })
let json = Buffer.from(JSON.stringify({ asset: { version: '2.0', generator: 'make-maze-podium.cjs' }, scene: 0, scenes: [{ nodes: [0, 1] }], nodes: [{ mesh: 0, name: 'body' }, { mesh: 1, name: 'outline' }], meshes, materials: [colour('Masonry_podium', [0.8, 0.8, 0.82]), colour('Outline', [0, 0, 0])], accessors, bufferViews: views, buffers: [{ byteLength: size }] }))
json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)])
const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + size, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16); mid.writeUInt32LE(size, 0); mid.write('BIN\0', 4)
fs.writeFileSync(path.join(__dirname, '../assets/models/maze-podium.glb'), Buffer.concat([head, json, mid, ...bins]))
console.log('maze-podium.glb', (body.I.length + lines.I.length) / 3, 'triangles')
