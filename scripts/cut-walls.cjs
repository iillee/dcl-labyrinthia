// Shorter copies of the carved wall for the seed maze. A wall reaches 320 m down; what lies under the lowest sea can never
// be seen, and that is often the whole medallion (Luke, Jan 2: clean up waste, keep the look). Above the cut every line and
// groove is the original. layout.ts `wallSrc` picks one by height. Run after thin-wall-lines.cjs: node scripts/cut-walls.cjs
const fs = require('fs'), path = require('path')
const dir = path.join(__dirname, '../assets/models/archinfill'), WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3 }
/** Metres of the model kept below its origin: WALL_CUTS in layout.ts. */
const CUTS = [12, 32, 54, 80, 100]
const glb = fs.readFileSync(path.join(dir, 'arch-infill.glb')), n = glb.readUInt32LE(12), source = glb.subarray(20, 20 + n).toString(), bin = glb.subarray(28 + n)
for (const cut of CUTS) {
  const doc = JSON.parse(source), views = [], accessors = [], bins = []; let size = 0, before = 0, after = 0
  const read = i => {
    const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], w = WIDTH[a.type], b = { 5123: 2, 5125: 4, 5126: 4 }[a.componentType], step = v.byteStride || w * b, at = (v.byteOffset || 0) + (a.byteOffset || 0)
    return Array.from({ length: a.count }, (_, k) => Array.from({ length: w }, (_, j) => { const o = at + k * step + j * b; return b === 2 ? bin.readUInt16LE(o) : a.componentType === 5125 ? bin.readUInt32LE(o) : bin.readFloatLE(o) }))
  }
  const add = (list, type, target) => {
    const buf = Buffer.from((type === 'SCALAR' ? new Uint16Array(list) : new Float32Array(list.flat())).buffer), pad = Buffer.alloc((4 - buf.length % 4) % 4)
    views.push({ buffer: 0, byteOffset: size, byteLength: buf.length, target }); bins.push(buf, pad); size += buf.length + pad.length
    const box = type === 'VEC3' && { min: [0, 1, 2].map(k => Math.min(...list.map(p => Math.fround(p[k])))), max: [0, 1, 2].map(k => Math.max(...list.map(p => Math.fround(p[k])))) }
    return accessors.push({ bufferView: views.length - 1, componentType: type === 'SCALAR' ? 5123 : 5126, count: list.length, type, ...box }) - 1
  }
  for (const node of doc.nodes) for (const prim of doc.meshes[node.mesh].primitives) {
    const names = Object.keys(prim.attributes), data = names.map(k => read(prim.attributes[k])), I = read(prim.indices).flat(), P = names.indexOf('POSITION'), floor = -cut - (node.translation?.[1] ?? 0)
    const V = data[0].map((_, i) => data.map(d => d[i])), ids = new Map(), out = [], tris = []
    const id = v => { const key = v.flat().map(x => x.toFixed(5)).join(); if (!ids.has(key)) { ids.set(key, out.length); out.push(v) } return ids.get(key) }
    for (let i = 0; i < I.length; i += 3) {
      const poly = []
      for (let k = 0; k < 3; k++) {
        const a = V[I[i + k]], b = V[I[i + (k + 1) % 3]], ya = a[P][1] - floor, yb = b[P][1] - floor
        if (ya >= 0) poly.push(a)
        if ((ya > 0 && yb < 0) || (ya < 0 && yb > 0)) { const t = ya / (ya - yb); poly.push(a.map((v, j) => v.map((x, q) => x + (b[j][q] - x) * t))) }
      }
      for (let k = 1; k + 1 < poly.length; k++) { const t = [id(poly[0]), id(poly[k]), id(poly[k + 1])]; if (new Set(t).size === 3) tris.push(...t) }
    }
    names.forEach((k, j) => { prim.attributes[k] = add(out.map(v => v[j]), k === 'TEXCOORD_0' ? 'VEC2' : 'VEC3', 34962) }); prim.indices = add(tris, 'SCALAR', 34963)
    before += I.length / 3; after += tris.length / 3
  }
  Object.assign(doc, { accessors, bufferViews: views, buffers: [{ byteLength: size }] })
  let json = Buffer.from(JSON.stringify(doc)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)])
  const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + size, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16); mid.writeUInt32LE(size, 0); mid.write('BIN\0', 4)
  fs.writeFileSync(path.join(dir, 'arch-infill-cut' + cut + '.glb'), Buffer.concat([head, json, mid, ...bins]))
  console.log('cut at', cut, ':', before, '->', after, 'triangles,', (28 + json.length + size) / 1024 | 0, 'kB')
}
