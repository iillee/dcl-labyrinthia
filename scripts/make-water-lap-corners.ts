/**
 * Writes assets/images/water-lap-round.png: 8 x 8 frames of ripples rounding an outer corner, for client/waterLapScroll.ts.
 * In 64 frames the curves move out by one gap (1.6 m), where the picture repeats. They fade in the same steps as the strips of
 * CONFIG.water.lap.layers, so run this again when those change: npx tsx scripts/make-water-lap-corners.ts
 */
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { CONFIG } from '../src/config'
import { ROUND } from '../src/client/waterLapPlan'

const { layers, pictureOut } = CONFIG.water.lap, GAP = pictureOut / 2, SIZE = 1024, CELL = SIZE / ROUND.grid
const W = layers[layers.length - 1].width, M = W * ROUND.margin, PER = (W + 2 * M) / CELL
const ease = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }
const rows = Buffer.alloc((SIZE * 4 + 1) * SIZE)
for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
  const frame = Math.floor(j / CELL) * ROUND.grid + Math.floor(i / CELL), shift = frame / (ROUND.grid * ROUND.grid) * GAP
  let a = 0
  for (const [p, q] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
    // The corner is at the bottom left. In the margin the curves run on straight, as the strips do.
    const x = (i % CELL + p) * PER - M, y = (CELL - (j % CELL + q)) * PER - M
    const d = x <= 0 ? y : y <= 0 ? x : Math.hypot(x, y), turn = x > 0 && y > 0 ? Math.atan2(y, x) : 0
    if (d < 0) continue
    // Same width as the strips where they join; a little thicker and thinner on the way round.
    const half = 0.095 + 0.03 * Math.sin(2 * turn) * Math.sin(5 * turn + 1)
    const off = Math.abs(((d - shift) % GAP + GAP * 1.5) % GAP - GAP / 2), strength = 1 - layers.filter(l => d <= l.width).reduce((s, l) => s * (1 - l.alpha), 1)
    a += strength * (1 - ease((off - half + 0.02) / 0.04)) / 4
  }
  rows.set([255, 255, 255, Math.round(a * 255)], j * (SIZE * 4 + 1) + 1 + i * 4)
}
const crc = (b: Buffer): number => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
const chunk = (t: string, d: Buffer): Buffer => { const q = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(q.length + 8); o.writeUInt32BE(d.length, 0); q.copy(o, 4); o.writeUInt32BE(crc(q), q.length + 4); return o }
const head = Buffer.alloc(13); head.writeUInt32BE(SIZE, 0); head.writeUInt32BE(SIZE, 4); head.set([8, 6], 8)
writeFileSync('assets/images/water-lap-round.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]))
