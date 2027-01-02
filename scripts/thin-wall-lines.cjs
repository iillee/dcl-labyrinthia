// Redraws the black lines of the carved walls (arch-infill.glb and its door versions): one strip per face along every outer
// edge, and one strip across every inner corner (Luke, Jan 2: keep those).
// The old lines followed both the rim and the floor of every groove, each twice, and were two thirds of all triangles in
// the scene (Jan 2). The walls themselves are not touched. Safe to run again: node scripts/thin-wall-lines.cjs
const fs = require('fs'), path = require('path')
const dir = path.join(__dirname, '../assets/models/archinfill')
/** Distance of a line from the surface, and its width: as on the tiles (outline-cap.cjs). */
const OUT = 0.004, IN = 0.038
/** Carved grooves lie between these depths (x, from either side of the wall's middle at 5). Their rim gets a line, on the flat side only. */
const CARVED = [0.5, 1.02]
/** Inner corners inside the carved grooves too (GROOVES=1)? They blur into thick strokes there, for 27-30 thousand more triangles in a level. */
const GROOVES = process.env.GROOVES === '1'
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k)
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l) }

function redraw(file) {
  const glb = fs.readFileSync(file), n = glb.readUInt32LE(12), doc = JSON.parse(glb.subarray(20, 20 + n)), bin = glb.subarray(28 + n)
  const data = doc.accessors.map(a => {
    const v = doc.bufferViews[a.bufferView], size = WIDTH[a.type] * SIZE[a.componentType], step = v.byteStride || size, at = (v.byteOffset || 0) + (a.byteOffset || 0)
    return Buffer.concat(Array.from({ length: a.count }, (_, i) => bin.subarray(at + i * step, at + i * step + size)))
  })
  const prim = name => doc.meshes[doc.nodes.find(k => k.name === name).mesh].primitives[0]
  const body = prim('body'), P = [], I = [], ids = new Map(), size = SIZE[doc.accessors[body.indices].componentType]
  const id = Array.from({ length: doc.accessors[body.attributes.POSITION].count }, (_, i) => {
    const p = [0, 4, 8].map(k => data[body.attributes.POSITION].readFloatLE(i * 12 + k)), key = p.map(v => v.toFixed(3)).join()
    if (!ids.has(key)) { ids.set(key, P.length); P.push(p) }
    return ids.get(key)
  })
  for (let i = 0; i < doc.accessors[body.indices].count; i++) I.push(id[data[body.indices].readUIntLE(i * size, size)])
  const before = doc.accessors[prim('outline').indices].count / 3

  const edges = new Map()
  for (let i = 0; i < I.length; i += 3) {
    const t = I.slice(i, i + 3), [a, b, c] = t.map(k => P[k]), normal = cross(sub(b, a), sub(c, a))
    if (Math.hypot(...normal) < 1e-9) continue
    for (let k = 0; k < 3; k++) { const u = t[k], v = t[(k + 1) % 3], key = Math.min(u, v) + ',' + Math.max(u, v); (edges.get(key) ?? edges.set(key, []).get(key)).push({ normal: unit(normal), far: P[t[(k + 2) % 3]] }) }
  }
  // Edges in one straight line between the same two planes are one line.
  const runs = new Map()
  for (const [key, f] of edges) {
    if (f.length !== 2 || dot(f[0].normal, f[1].normal) > 0.9) continue
    const [a, b] = key.split(',').map(k => P[k]), dir = unit(sub(b, a)), sign = dir.find(v => Math.abs(v) > 1e-3) < 0 ? -1 : 1, d = dir.map(v => v * sign)
    const foot = add(a, d, -dot(a, d)), planes = f.map(q => q.normal.map(v => (v || 0).toFixed(2)).join()).sort()
    const name = [...d, ...foot].map(v => (v.toFixed(2) === '-0.00' ? '0.00' : v.toFixed(2))).join() + planes.join()
    const convex = dot(sub(f[1].far, a), f[0].normal) < 0
    ;(runs.get(name) ?? runs.set(name, { d, foot, f, convex, spans: [] }).get(name)).spans.push([dot(a, d), dot(b, d)].sort((x, y) => x - y))
  }
  const V = [], N = [], T = []
  let inner = 0, grooves = 0
  const strip = (a, b, normal, into) => quad([a, b, add(b, into, IN + OUT), add(a, into, IN + OUT)], normal)
  const quad = (p, normal) => {
    const s = V.length, front = dot(cross(sub(p[1], p[0]), sub(p[2], p[0])), normal) > 0
    for (const q of p) { V.push(q); N.push(normal) }
    T.push(...(front ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(k => s + k))
  }
  for (const { d, foot, f, convex, spans } of runs.values()) {
    const joined = []
    for (const s of spans.sort((a, b) => a[0] - b[0])) { const last = joined[joined.length - 1]; if (last && s[0] <= last[1] + 2e-3) last[1] = Math.max(last[1], s[1]); else joined.push([...s]) }
    const depth = Math.abs(foot[0] + d[0] * spans[0][0] - 5), carved = Math.abs(d[0]) < 0.1 && depth > CARVED[0] && depth < CARVED[1]
    if (Math.abs(d[0]) > 0.9 && spans[0][1] - spans[0][0] < 0.5) continue // the short corners down into a groove
    if (!convex) {
      if (carved && depth < CARVED[1] - 0.05 && !GROOVES) continue // the last arch ring meets the panel at the rim's depth
      // Across the corner, from one face to the other: seen from every side for two triangles.
      const [p, q] = f.map(k => k.normal), into = (n, m) => unit(add(m, n, -dot(m, n))), A = add(p.map(v => v * OUT), into(p, q), IN + OUT), B = add(q.map(v => v * OUT), into(q, p), IN + OUT)
      for (const [from, to] of joined) { const a = add(foot, d, from), b = add(foot, d, to); quad([add(a, A), add(b, A), add(b, B), add(a, B)], unit(add(p, q))); inner += 2; if (carved && depth < CARVED[1] - 0.05) grooves += 2 }
      continue
    }
    for (const [from, to] of joined) for (const q of f) {
      if (carved && Math.abs(q.normal[0]) < 0.9) continue
      const other = f[0] === q ? f[1] : f[0], shift = add(q.normal.map(v => v * OUT), other.normal, OUT), a = add(add(foot, d, from - OUT), shift), b = add(add(foot, d, to + OUT), shift)
      strip(a, b, q.normal, unit(add(other.normal, q.normal, -dot(other.normal, q.normal))).map(v => -v))
    }
  }
  const line = prim('outline'), { POSITION, NORMAL, TEXCOORD_0 } = line.attributes, f32 = list => Buffer.from(new Float32Array(list.flat()).buffer)
  const set = (i, b, count) => { data[i] = b; doc.accessors[i].count = count }
  set(POSITION, f32(V), V.length); set(NORMAL, f32(N), N.length); if (TEXCOORD_0 != null) set(TEXCOORD_0, f32(V.map(() => [0, 0])), V.length)
  doc.accessors[line.indices].componentType = 5123; set(line.indices, Buffer.from(new Uint16Array(T).buffer), T.length)
  for (const m of ['min', 'max']) doc.accessors[POSITION][m] = [0, 1, 2].map(k => V.reduce((s, p) => Math[m](s, Math.fround(p[k])), m === 'min' ? 1e9 : -1e9))

  let total = 0; const parts = [], targets = doc.accessors.map(a => doc.bufferViews[a.bufferView].target)
  doc.bufferViews = data.map((b, i) => { const v = { buffer: 0, byteOffset: total, byteLength: b.length, ...(targets[i] && { target: targets[i] }) }, pad = Buffer.alloc((4 - b.length % 4) % 4); parts.push(b, pad); total += b.length + pad.length; return v })
  doc.accessors.forEach((a, i) => { a.bufferView = i; delete a.byteOffset }); doc.buffers = [{ byteLength: total }]
  let json = Buffer.from(JSON.stringify(doc)); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)])
  const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + total, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16); mid.writeUInt32LE(total, 0); mid.write('BIN\0', 4)
  fs.writeFileSync(file, Buffer.concat([head, json, mid, ...parts]))
  console.log(path.basename(file), 'lines', before, '->', T.length / 3, 'triangles, inner corners', inner, 'of which in grooves', grooves, '; wall', I.length / 3, '; file', (glb.length / 1024 | 0) + ' ->', ((28 + json.length + total) / 1024 | 0) + ' kB')
}
for (const f of fs.readdirSync(dir)) if (/^arch-infill(-door-s\d+)?\.glb$/.test(f)) redraw(path.join(dir, f))
