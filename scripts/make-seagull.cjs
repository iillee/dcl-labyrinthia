// Writes the seagull, assets/models/props/seagull.glb: one smooth skinned body with a painted 256 px texture, a black outline
// like the other models, and the seven clips src/client/seagulls.ts plays. node scripts/make-seagull.cjs [out.glb]
// The bird looks along +Z, its feet are at the origin, and its wings span 1.6 units. The clips hold every bone, so they blend.
const fs = require('fs'), path = require('path'), zlib = require('zlib')
const OUT = process.argv[2] ?? path.join(__dirname, '..', 'assets', 'models', 'props', 'seagull.glb')
const D = Math.PI / 180, OUTLINE = 0.0055
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t); return t * t * (3 - 2 * t) }

// ─── Bones, in the pose the mesh is modelled in: level flight, wings straight out ───
const BONES = [
  ['gull_root', -1, [0, 0, 0]], ['body', 0, [0, 0.25, 0]], ['neck', 1, [0, 0.262, 0.14]], ['head', 2, [0, 0.296, 0.235]], ['tail', 1, [0, 0.262, -0.19]],
  ['wing_R_arm', 1, [0.05, 0.297, 0.035]], ['wing_R_wrist', 5, [0.31, 0.297, 0.035]], ['wing_R_hand', 6, [0.52, 0.297, 0.02]],
  ['wing_L_arm', 1, [-0.05, 0.297, 0.035]], ['wing_L_wrist', 8, [-0.31, 0.297, 0.035]], ['wing_L_hand', 9, [-0.52, 0.297, 0.02]],
  ['leg_R', 0, [0.04, 0.205, -0.02]], ['leg_L', 0, [-0.04, 0.205, -0.02]], ['foot_R', 11, [0.04, 0.012, -0.02]], ['foot_L', 12, [-0.04, 0.012, -0.02]],
].map(([name, parent, at]) => ({ name, parent, at }))
const B = Object.fromEntries(BONES.map((b, i) => [b.name, i]))

// ─── Texture: 256 x 256. Wing top, wing underside, body, plain colours ───
const SIZE = 256, px = Buffer.alloc(SIZE * SIZE * 3)
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const WHITE = hex('#f7f6f0'), SHADE = hex('#d9dee6'), GREY = hex('#8d9fb3'), DEEP = hex('#74879d'), BLACK = hex('#23262e'), BEAK = hex('#f6b42c'), RED = hex('#dd4a30'), LEG = hex('#f0935a')
const paint = (x0, y0, w, h, f) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set(f((x + 0.5) / w, (y + 0.5) / h).map(Math.round), ((y0 + y) * SIZE + x0 + x) * 3) }
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], clamp(t)))
const step = (v, at, soft = 0.012) => clamp((v - at) / soft + 0.5)
const R_TOP = [0, 0, 256, 80], R_UNDER = [0, 80, 256, 60], R_BODY = [0, 140, 256, 84], R_PLAIN = [0, 224, 256, 32]
// u = along the span, v = from the front edge to the back edge.
paint(...R_TOP, (u, v) => {
  const feather = Math.abs(((u * 26) % 1) - 0.5) < 0.06 && v > 0.52 && u > 0.1 ? 0.35 : 0
  let c = blend(GREY, DEEP, v * 0.5 + feather)
  c = blend(c, WHITE, step(v, 0.84 - 0.03 * Math.abs(Math.sin(u * 26 * Math.PI)))); c = blend(c, WHITE, 1 - step(v, 0.05))
  c = blend(c, BLACK, step(u, 0.77 + 0.1 * v, 0.02))
  for (const [x, y, r] of [[0.965, 0.45, 0.028], [0.9, 0.62, 0.02]]) c = blend(c, WHITE, 1 - step(Math.hypot(u - x, (v - y) * 0.16), r, 0.008))
  return c
})
paint(...R_UNDER, (u, v) => { const c = blend(WHITE, SHADE, v * 0.9); return blend(c, BLACK, step(u, 0.84 + 0.08 * v, 0.02)) })
// u = from tail to bill, v = from back to belly.
paint(...R_BODY, (u, v) => { const saddle = step(u, 0.17, 0.05) * (1 - step(u, 0.63, 0.07)); return blend(blend(WHITE, SHADE, (v - 0.55) * 1.6), GREY, saddle * (1 - step(v, 0.33 + 0.05 * Math.sin(u * 9), 0.07))) })
const PLAIN = [WHITE, GREY, BLACK, BEAK, RED, LEG, SHADE]
paint(...R_PLAIN, u => PLAIN[Math.min(PLAIN.length - 1, Math.floor(u * 8))])
const uvIn = ([x, y, w, h], u, v) => [(x + 1 + clamp(u) * (w - 2)) / SIZE, (y + 1 + clamp(v) * (h - 2)) / SIZE]
const plain = c => uvIn(R_PLAIN, (PLAIN.indexOf(c) + 0.5) / 8, 0.5)

// ─── Mesh ───
const P = [], UV = [], J = [], W = [], TRI = [], GROUP = []
let group = 0
const vert = (p, uv, weights) => {
  const w = weights.filter(([, v]) => v > 0.001).slice(0, 4), sum = w.reduce((s, [, v]) => s + v, 0)
  P.push(p); UV.push(uv); J.push([0, 1, 2, 3].map(i => w[i]?.[0] ?? 0)); W.push([0, 1, 2, 3].map(i => (w[i]?.[1] ?? 0) / sum)); GROUP.push(group)
  return P.length - 1
}
const quad = (a, b, c, d) => TRI.push([a, b, c], [a, c, d])
/** Rings of points joined into a tube; ring = (i) => [[point, uv, weights], ...]. */
function tube(rings, closed, ends) {
  const ids = rings.map(r => r.map(v => vert(...v))), n = ids[0].length
  for (let i = 0; i + 1 < ids.length; i++) for (let k = 0; k < (closed ? n : n - 1); k++) quad(ids[i][k], ids[i][(k + 1) % n], ids[i + 1][(k + 1) % n], ids[i + 1][k])
  for (const [end, flip] of ends) { const r = end ? ids[ids.length - 1] : ids[0]; for (let k = 1; k + 1 < n; k++) TRI.push(flip ? [r[0], r[k + 1], r[k]] : [r[0], r[k], r[k + 1]]) }
}
// Body, neck and head: [z, middle y, half width, half height].
const HULL = [[-0.285, 0.272, 0.012, 0.009], [-0.235, 0.264, 0.036, 0.025], [-0.16, 0.255, 0.062, 0.05], [-0.07, 0.247, 0.083, 0.072], [0.02, 0.243, 0.091, 0.082], [0.1, 0.247, 0.083, 0.077],
  [0.16, 0.259, 0.064, 0.063], [0.2, 0.272, 0.051, 0.053], [0.235, 0.286, 0.05, 0.051], [0.275, 0.294, 0.053, 0.052], [0.315, 0.293, 0.047, 0.045], [0.342, 0.289, 0.03, 0.029], [0.352, 0.287, 0.012, 0.012]]
const SEG = 12
tube(HULL.map(([z, cy, rx, ry]) => Array.from({ length: SEG }, (_, k) => {
  const a = k / SEG * 2 * Math.PI, head = ease((z - 0.19) / 0.06), neck = ease((z - 0.09) / 0.09) * (1 - head)
  return [[Math.sin(a) * rx, cy + Math.cos(a) * ry, z], uvIn(R_BODY, (z + 0.285) / 0.637, Math.abs(k > SEG / 2 ? SEG - k : k) / (SEG / 2)), [[B.head, head], [B.neck, neck], [B.body, 1 - head - neck]]]
})), true, [[0, true], [1, false]])
// Bill, with a hooked tip and the red spot below it.
group++
const bill = (list, col) => tube(list.map(([z, cy, rx, ry]) => [0, 1, 2, 3, 4, 5].map(k => { const a = k / 6 * 2 * Math.PI; return [[Math.sin(a) * rx, cy + Math.cos(a) * ry, z], plain(col), [[B.head, 1]]] })), true, [[0, true], [1, false]])
bill([[0.33, 0.288, 0.02, 0.02], [0.375, 0.285, 0.016, 0.017], [0.415, 0.28, 0.0125, 0.0155], [0.44, 0.272, 0.006, 0.008]], BEAK)
group++; bill([[0.398, 0.2695, 0.0135, 0.0075], [0.418, 0.267, 0.0115, 0.0065]], RED)
// Eyes.
for (const s of [1, -1]) {
  group++
  const c = [s * 0.0455, 0.306, 0.302], r = 0.0135, v = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(d => vert(d.map((q, i) => c[i] + q * r), plain(BLACK), [[B.head, 1]]))
  for (const [a, b, d] of [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]) TRI.push([v[a], v[b], v[d]])
}
// Tail: a flat fan.
group++
tube([[-0.19, 0.038, 0.014], [-0.27, 0.058, 0.008], [-0.35, 0.082, 0.005], [-0.385, 0.078, 0.003]].map(([z, w, h], i) => [[-1, 0], [-0.5, 1], [0, 1.25], [0.5, 1], [1, 0], [0.5, -1], [0, -1], [-0.5, -1]].map(([x, y]) =>
  [[x * w, 0.262 + y * h, z - (i === 3 ? (1 - x * x) * 0.012 : 0)], plain(y < 0 ? SHADE : WHITE), [[B.tail, 1]]])), true, [[0, true], [1, false]])
// Wings: [x, front edge z, back edge z, thickness].
const WING = [[0.035, 0.1, -0.105, 0.03], [0.11, 0.113, -0.098, 0.027], [0.2, 0.132, -0.082, 0.023], [0.285, 0.147, -0.068, 0.019], [0.35, 0.146, -0.063, 0.016], [0.43, 0.126, -0.066, 0.013], [0.52, 0.088, -0.074, 0.01], [0.61, 0.038, -0.086, 0.008], [0.7, -0.022, -0.102, 0.006], [0.77, -0.078, -0.118, 0.005], [0.8, -0.112, -0.126, 0.004]]
const CHORD = [[0, 0], [0.12, 0.75], [0.38, 1], [0.72, 0.5], [1, 0], [0.72, -0.12], [0.38, -0.3], [0.12, -0.45]]
for (const s of [1, -1]) {
  group++
  const [arm, wrist, hand] = s > 0 ? [B.wing_R_arm, B.wing_R_wrist, B.wing_R_hand] : [B.wing_L_arm, B.wing_L_wrist, B.wing_L_hand]
  tube(WING.map(([x, lead, trail, thick]) => {
    const h = ease((x - 0.44) / 0.16), w = ease((x - 0.25) / 0.12) * (1 - h), body = 1 - ease((x - 0.02) / 0.06)
    return [...CHORD, [0, 0]].map(([c, y], k) => [[s * x, 0.292 + y * thick, mix(lead, trail, c)], uvIn(k > 4 ? R_UNDER : R_TOP, (x - 0.035) / 0.765, c), [[arm, (1 - h - w) * (1 - body)], [wrist, w], [hand, h], [B.body, body]]])
  }), false, [[1, false]])
}
// Legs with webbed feet.
for (const s of [1, -1]) {
  group++
  const leg = s > 0 ? B.leg_R : B.leg_L, foot = s > 0 ? B.foot_R : B.foot_L, x = s * 0.04
  tube([[0.215, 0.011], [0.11, 0.008], [0.012, 0.0085]].map(([y, r]) => [0, 1, 2, 3, 4].map(k => { const a = k / 5 * 2 * Math.PI; return [[x + Math.sin(a) * r, y, -0.02 + Math.cos(a) * r], plain(LEG), [[leg, 1]]] })), true, [[1, false]])
  group++
  const f = [[0, 0.014, -0.035], [-0.038, 0.004, 0.045], [0, 0.005, 0.06], [0.038, 0.004, 0.045]].map(p => [x + p[0], p[1], p[2]]), top = f.map(p => vert(p, plain(LEG), [[foot, 1]])), low = f.map(p => vert([p[0], 0, p[2]], plain(LEG), [[foot, 1]]))
  TRI.push([top[0], top[1], top[2]], [top[0], top[2], top[3]], [low[0], low[2], low[1]], [low[0], low[3], low[2]])
  for (let k = 0; k < 4; k++) quad(top[k], low[k], low[(k + 1) % 4], top[(k + 1) % 4])
}
// Outward faces, smooth normals. Points on a texture seam share their normal.
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l) }
const faces = TRI.filter(t => Math.hypot(...cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]]))) > 1e-9), volume = []
for (const t of faces) volume[GROUP[t[0]]] = (volume[GROUP[t[0]]] ?? 0) + dot(P[t[0]], cross(P[t[1]], P[t[2]]))
for (const t of faces) if (volume[GROUP[t[0]]] < 0) t.reverse()
const key = i => GROUP[i] + ':' + P[i].map(v => v.toFixed(5)).join(), sums = new Map()
for (const t of faces) { const n = cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]])); for (const i of t) { const s = sums.get(key(i)) ?? sums.set(key(i), [0, 0, 0]).get(key(i)); n.forEach((v, k) => { s[k] += v }) } }
const N = P.map((_, i) => unit(sums.get(key(i)) ?? [0, 1, 0]))

// ─── Clips ───
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
const axis = (i, deg) => { const q = [0, 0, 0, Math.cos(deg * D / 2)]; q[i] = Math.sin(deg * D / 2); return q }
/** yaw, then lift (about Z), then twist (about X), in degrees. */
const rot = (x = 0, y = 0, z = 0) => qmul(qmul(axis(1, y), axis(2, z)), axis(0, x))
const slerp = (a, b, t) => { let d = a.reduce((s, v, i) => s + v * b[i], 0); if (d < 0) { b = b.map(v => -v); d = -d } if (d > 0.9995) return norm(a.map((v, i) => mix(v, b[i], t))); const th = Math.acos(d), s = Math.sin(th); return a.map((v, i) => (v * Math.sin((1 - t) * th) + b[i] * Math.sin(t * th)) / s) }
const norm = q => { const l = Math.hypot(...q); return q.map(v => v / l) }
/** A pose: bone -> { r, t (moved by), s }. wing = [arm, wrist, hand] rotations of the right wing; the left one mirrors it. */
function pose({ body = [0, 0, 0], lift = 0, neck = [0, 0, 0], head = [0, 0, 0], tail = [0, 0, 0], wing, legs = [0, 0], fold = 1 }) {
  const out = BONES.map(() => ({ r: [0, 0, 0, 1], t: [0, 0, 0], s: [1, 1, 1] }))
  out[B.body].r = rot(...body); out[B.body].t = [0, lift, 0]; out[B.neck].r = rot(...neck); out[B.head].r = rot(...head); out[B.tail].r = rot(...tail)
  wing.forEach((a, i) => { const q = rot(...a); out[B.wing_R_arm + i].r = q; out[B.wing_L_arm + i].r = [q[0], -q[1], -q[2], q[3]] })
  out[B.wing_R_arm].s = [fold, 1, fold]; out[B.wing_L_arm].s = [fold, 1, fold]
  out[B.leg_R].r = rot(legs[0]); out[B.leg_L].r = rot(legs[1])
  // Legs drawn back in flight: the feet lie flat under the tail. Walking, they stay level.
  legs.forEach((a, i) => { out[B.foot_R + i].r = rot(a > 30 ? (a - 30) * 1.2 - 30 : -a) })
  return out
}
const between = (a, b, t) => a.map((p, i) => ({ r: slerp(p.r, b[i].r, t), t: p.t.map((v, k) => mix(v, b[i].t[k], t)), s: p.s.map((v, k) => mix(v, b[i].s[k], t)) }))
const TUCKED = [98, 98], wave = t => Math.sin(t * 2 * Math.PI)
/** One wingbeat. p = 0: wings at the top. The way down takes a little longer than the way up; the outer wing trails the inner. */
function beat(p, { size = 1, body = 0, legs = TUCKED } = {}) {
  p = ((p % 1) + 1) % 1
  const DOWN = 0.56, at = q => { q = ((q % 1) + 1) % 1; return q < DOWN ? 0.5 * q / DOWN : 0.5 + 0.5 * (q - DOWN) / (1 - DOWN) }
  const a = Math.cos(at(p) * 2 * Math.PI), push = Math.sin(at(p - 0.03) * 2 * Math.PI), late = Math.sin(at(p - 0.09) * 2 * Math.PI)
  // Pushing down, the wing is straight and its tips bend up; coming up, it folds at the wrist and the hand trails down and back.
  return pose({
    body: [body - 1.5 * a, 0, 0], lift: -0.022 * size * a, neck: [1 * a, 0, 0], head: [0.8 * a - body * 0.8, 0, 0], tail: [3 * push, 0, 0], legs,
    wing: [[7 * push, 3 + 5 * Math.max(0, -push), (7 + 37 * a) * size], [3 * push, -6 - 10 * Math.max(0, -push), (push > 0 ? 4 : 27) * push * size], [0, 6 + 24 * Math.max(0, -late), (late > 0 ? 12 : 30) * late * size]],
  })
}
const glide = t => pose({ body: [0.5 * wave(t), 0, 0], lift: 0.004 * wave(t), head: [-1, 3 * wave(t + 0.2), 0], tail: [2 * wave(t + 0.3), 0, 0], legs: TUCKED, wing: [[1.5, 2, 12 + 1.6 * wave(t)], [0, -5, -9 - 1.2 * wave(t + 0.1)], [0, 16, -6 + 2.2 * wave(t + 0.25)]] })
const FOLDED = [[38, 82, -3], [0, -3, -5], [0, 5, -4]]
/** Standing: chest up, neck in an S, wings along the back. */
const stand = ({ look = 0, nod = 0, breath = 0, legs = [0, 0], lift = 0, sway = 0 } = {}) => pose({ body: [-11 + 0.6 * breath, 0, sway], lift: lift + 0.002 * breath, neck: [-42 + nod, look * 0.3, 0], head: [52 - nod * 0.6, look * 0.7, 0], tail: [10, 0, 0], legs, wing: FOLDED, fold: 0.66 })
/** Runs through keyed values, smoothly. */
const keyed = (list, t) => { for (let i = 1; i < list.length; i++) if (t <= list[i][0]) return mix(list[i - 1][1], list[i][1], ease((t - list[i - 1][0]) / (list[i][0] - list[i - 1][0]))); return list[list.length - 1][1] }
const CLIPS = {
  // 2.6 beats a second; the scene plays it from 0.9 to 1.7 times as fast.
  Flap: [0.385, 20, t => beat(t)],
  Glide: [3, 24, glide],
  Takeoff: [0.85, 34, t => t < 0.2 ? between(stand({ lift: -0.03 * Math.sin(t / 0.2 * Math.PI), nod: 12 * t / 0.2 }), beat(0, { size: 1.15, body: -28, legs: [0, 0] }), ease((t - 0.06) / 0.14)) : beat((t - 0.2) / 0.27, { size: mix(1.2, 1, t), body: mix(-28, -6, ease((t - 0.2) / 0.8)), legs: [98 * ease((t - 0.4) / 0.5), 98 * ease((t - 0.45) / 0.5)] })],
  // Wings wide and raised, tail spread down, feet forward.
  Land: [0.667, 20, t => between(glide(0), pose({ body: [-34, 0, 0], neck: [6, 0, 0], head: [26, 0, 0], tail: [24, 0, 0], legs: [-24, -20], wing: [[-6, -8, 30 + 5 * wave(t * 2)], [0, -8, -4 + 6 * wave(t * 2 - 0.15)], [0, 18, 6 + 9 * wave(t * 2 - 0.25)]] }), ease(t / 0.45))],
  // Quick looks around with long still moments, as gulls do.
  Idle: [4, 48, t => stand({ breath: wave(t * 2), look: keyed([[0, 0], [0.18, 0], [0.22, 48], [0.45, 48], [0.49, -12], [0.7, -12], [0.745, -55], [0.9, -55], [0.95, 0], [1, 0]], t), nod: keyed([[0, 0], [0.22, 3], [0.49, -4], [0.6, -4], [0.63, 8], [0.66, -2], [0.95, 0], [1, 0]], t) })],
  Walk: [0.7, 20, t => stand({ legs: [26 * wave(t), -26 * wave(t)], lift: -0.006 + 0.006 * Math.cos(t * 4 * Math.PI), nod: 9 * wave(t * 2 + 0.1), sway: 2.5 * wave(t + 0.25) })],
  Preen: [2.6, 52, t => { const k = keyed([[0, 0], [0.16, 1], [0.84, 1], [1, 0]], t), nib = k * 7 * wave(t * 9); return between(stand(), pose({ body: [-9, 0, 2], neck: [-38, 62, 0], head: [58 + nib, 84, -14], tail: [10, 0, 0], legs: [0, 0], wing: [[34, 76, 4], [0, -3, -4], [0, 5, -3]], fold: 0.66 }), k) }],
}

// ─── GLB ───
const bins = [], views = [], accessors = []
let offset = 0
const view = (buf, target) => { const pad = (4 - buf.length % 4) % 4; views.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, ...(target ? { target } : {}) }); bins.push(buf, Buffer.alloc(pad)); offset += buf.length + pad; return views.length - 1 }
const accessor = (rows, type, componentType, target, range) => {
  const flat = rows.flat(), buf = componentType === 5126 ? Buffer.from(new Float32Array(flat).buffer) : componentType === 5123 ? Buffer.from(new Uint16Array(flat).buffer) : Buffer.from(new Uint8Array(flat).buffer)
  const f32 = componentType === 5126 ? new Float32Array(flat) : flat, n = flat.length / rows.length, of = k => Array.from({ length: rows.length }, (_, i) => f32[i * n + k])
  accessors.push({ bufferView: view(buf, target), componentType, count: rows.length, type, ...(range ? { min: Array.from({ length: n }, (_, k) => Math.min(...of(k))), max: Array.from({ length: n }, (_, k) => Math.max(...of(k))) } : {}) })
  return accessors.length - 1
}
// The outline is the same skin, a little thicker and inside out. It leaves out the eyes and the spot on the bill.
const thick = new Set(faces.flat()), outline = faces.filter(t => { const c = UV[t[0]].join(); return c !== plain(BLACK).join() && c !== plain(RED).join() })
const used = [...new Set(outline.flat())], slot = new Map(used.map((v, i) => [v, i]))
const attributes = (ids, grow, uv) => ({ POSITION: accessor(ids.map(i => P[i].map((v, k) => v + N[i][k] * grow)), 'VEC3', 5126, 34962, true), NORMAL: accessor(ids.map(i => N[i]), 'VEC3', 5126, 34962), ...(uv ? { TEXCOORD_0: accessor(ids.map(i => UV[i]), 'VEC2', 5126, 34962) } : {}), JOINTS_0: accessor(ids.map(i => J[i]), 'VEC4', 5121, 34962), WEIGHTS_0: accessor(ids.map(i => W[i]), 'VEC4', 5126, 34962) })
const all = P.map((_, i) => i)
const meshes = [
  { name: 'gull', primitives: [{ attributes: attributes(all, 0, true), indices: accessor(faces.flat().map(v => [v]), 'SCALAR', 5123, 34963), material: 0 }] },
  { name: 'gull_outline', primitives: [{ attributes: attributes(used, OUTLINE, false), indices: accessor(outline.flatMap(t => [...t].reverse()).map(v => [slot.get(v)]), 'SCALAR', 5123, 34963), material: 1 }] },
]
const inverse = accessor(BONES.map(b => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.at[0], -b.at[1], -b.at[2], 1]), 'MAT4', 5126)
const local = b => b.parent < 0 ? b.at : sub(b.at, BONES[b.parent].at)
const nodes = BONES.map((b, i) => ({ name: b.name, translation: local(b), ...(BONES.some(c => c.parent === i) ? { children: BONES.flatMap((c, k) => c.parent === i ? [k] : []) } : {}) }))
nodes.push({ name: 'gull', mesh: 0, skin: 0 }, { name: 'gull_outline', mesh: 1, skin: 0 })
const animations = Object.entries(CLIPS).map(([name, [length, frames, at]]) => {
  const poses = Array.from({ length: frames + 1 }, (_, i) => at(i / frames)), input = accessor(poses.map((_, i) => [i / frames * length]), 'SCALAR', 5126, undefined, true), samplers = [], channels = []
  const add = (node, path, rows, type) => { samplers.push({ input, output: accessor(rows, type, 5126), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node, path } }) }
  BONES.forEach((b, i) => {
    if (!i) return
    // Neighbouring turns on the same side, so nothing spins the long way round.
    let last = null
    add(i, 'rotation', poses.map(p => { let q = norm(p[i].r); if (last && q.reduce((s, v, k) => s + v * last[k], 0) < 0) q = q.map(v => -v); return last = q }), 'VEC4')
    if (i === B.body) add(i, 'translation', poses.map(p => p[i].t.map((v, k) => v + local(b)[k])), 'VEC3')
    if (i === B.wing_R_arm || i === B.wing_L_arm) add(i, 'scale', poses.map(p => p[i].s), 'VEC3')
  })
  return { name, samplers, channels }
})
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]), o = Buffer.alloc(t.length + 8); o.writeUInt32BE(data.length, 0); t.copy(o, 4); o.writeUInt32BE(crc(t), t.length + 4); return o }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(SIZE, 0); ihdr.writeUInt32BE(SIZE, 4); ihdr.set([8, 2], 8)
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array.from({ length: SIZE }, (_, y) => Buffer.concat([Buffer.from([0]), px.subarray(y * SIZE * 3, (y + 1) * SIZE * 3)]))), { level: 9 })), chunk('IEND', Buffer.alloc(0))])
const matte = { KHR_materials_specular: { specularFactor: 0 } }
const json = {
  asset: { version: '2.0', generator: 'scripts/make-seagull.cjs' }, extensionsUsed: ['KHR_materials_specular'], scene: 0, scenes: [{ nodes: [0, BONES.length, BONES.length + 1] }], nodes, meshes,
  skins: [{ joints: BONES.map((_, i) => i), inverseBindMatrices: inverse, skeleton: 0 }], animations,
  materials: [{ name: 'gull', extensions: matte, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.9 } }, { name: 'Outline', extensions: matte, pbrMetallicRoughness: { baseColorFactor: [0, 0, 0, 1], metallicFactor: 0, roughnessFactor: 1 } }],
  textures: [{ source: 0, sampler: 0 }], samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }], images: [{ name: 'gull', mimeType: 'image/png', bufferView: view(png) }], accessors, bufferViews: views, buffers: [{ byteLength: offset }],
}
let text = Buffer.from(JSON.stringify(json)); text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 0x20)])
const bin = Buffer.concat(bins), head = Buffer.alloc(20), mid = Buffer.alloc(8)
head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + bin.length, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16); mid.writeUInt32LE(bin.length, 0); mid.write('BIN\0', 4)
fs.writeFileSync(OUT, Buffer.concat([head, text, mid, bin]))
console.log(`${OUT}: ${((28 + text.length + bin.length) / 1024).toFixed(0)} KB, ${faces.length} triangles and ${outline.length} for the outline, ${thick.size} points`)
