/** Draws the scrolling shoreline ripples from above at two moments, at the busiest corner of S1 near the start:
 *  npx tsx scripts/water-lap-render.ts <out.png> */
import fs from 'node:fs'
import zlib from 'node:zlib'
import { planLapPieces, planLapSegments, ROUND_UVS, roundFrame, roundOffset, setLapBarriers, setLapPools, setLapWalls } from '../src/client/waterLapPlan'
import { CONFIG } from '../src/config'
import { cityWallBox, CityWall } from '../src/level/cityPlan'
import { partsFor, poolsFor, SPAWN, tilesFor, WATERS } from '../src/seedMaze/layout'

const C = CONFIG.water.lap
function pixels(src: string): Buffer {
  const file = fs.readFileSync(src), idat: Buffer[] = []
  for (let o = 8; o < file.length;) { const n = file.readUInt32BE(o); if (file.toString('latin1', o + 4, o + 8) === 'IDAT') idat.push(file.subarray(o + 8, o + 8 + n)); o += n + 12 }
  return zlib.inflateSync(Buffer.concat(idat))
}
const raw = pixels('assets/images/water-lap-scroll.png'), round = pixels('assets/images/water-lap-round.png')
const curve = (u: number, v: number): number => round[Math.min(1023, Math.floor((1 - v) * 1024)) * 4097 + 1 + Math.min(1023, Math.floor(u * 1024)) * 4 + 3] / 255
const foam = (u: number, v: number): number => { u -= Math.floor(u); v -= Math.floor(v); return raw[Math.min(255, Math.floor((1 - v) * 256)) * 4097 + 1 + Math.min(1023, Math.floor(u * 1024)) * 4 + 3] / 255 }
const walls = partsFor(1).filter(p => p.src.includes('/archinfill/')).map((p): CityWall => ({ x: p.x, y: p.y, z: p.z, r: (Math.round(p.yaw / 90) & 3) as 0, src: p.src, bottomY: p.y - 320, shortened: false, owner: 'building' }))
setLapPools(poolsFor(1)); setLapBarriers(walls.map(w => cityWallBox(w))); setLapWalls(walls)
const all = planLapPieces(planLapSegments(tilesFor(1), () => WATERS[1], { x: SPAWN.x, z: SPAWN.z, range: 150 }), C.layers.map(l => l.width), C.pictureAlong, C.pictureOut).filter(p => !p.outer || p.layer === C.layers.length - 1).map(p => p.outer ? { ...p, uvs: ROUND_UVS } : p)
const corners = all.filter(p => p.sx === p.sz && p.layer === 2), crowd = (m: typeof corners[0]) => corners.filter(q => Math.hypot(q.x - m.x, q.z - m.z) < 20).length
const at = [...corners].sort((a, b) => crowd(b) - crowd(a))[0], N = 900, M = 36, near = all.filter(p => Math.abs(p.x - at.x) < M + p.wx && Math.abs(p.z - at.z) < M + p.wz)
const img = Buffer.alloc((N * 6 + 1) * N)
for (const [pane, phase] of [[0, 0.1], [1, 0.35]]) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = at.x + (i / N - 0.5) * M, z = at.z + (0.5 - j / N) * M
  let a = 0
  for (const p of near) {
    const t = p.yaw * Math.PI / 180, dx = x - p.x, dz = z - p.z, X = (dx * Math.cos(t) - dz * Math.sin(t)) / p.sx + 0.5, Y = (dx * Math.sin(t) + dz * Math.cos(t)) / p.sz + 0.5
    if (X < 0 || X > 1 || Y < 0 || Y > 1) continue
    // The Explorer's plane: two triangles along the line from bottom left to top right.
    const q = p.uvs, side = Y >= X ? 2 : 6, [lo, hi] = Y >= X ? [X, Y] : [Y, X], f = (k: number) => q[k] * (1 - hi) + q[side + k] * (hi - lo) + q[4 + k] * lo
    const [ou, ov] = roundOffset(roundFrame(phase))
    a = 1 - (1 - a) * (1 - (p.outer ? curve(f(0) + ou, f(1) + ov) : foam(f(0), f(1) - phase) * C.layers[p.layer].alpha))
  }
  img.set([40, 120, 190].map(c => Math.round(c + (230 - c) * a)), j * (N * 6 + 1) + 1 + (pane * N + i) * 3)
}
const crc = (b: Buffer): number => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
const chunk = (t: string, d: Buffer): Buffer => { const q = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(q.length + 8); o.writeUInt32BE(d.length, 0); q.copy(o, 4); o.writeUInt32BE(crc(q), q.length + 4); return o }
const head = Buffer.alloc(13); head.writeUInt32BE(N * 2, 0); head.writeUInt32BE(N, 4); head.set([8, 2], 8)
fs.writeFileSync(process.argv[2], Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(img)), chunk('IEND', Buffer.alloc(0))]))
