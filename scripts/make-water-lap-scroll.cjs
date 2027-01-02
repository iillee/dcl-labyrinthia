// Writes assets/images/water-lap-scroll.png: two foam lines that tile both ways, for the scrolling shoreline ripples
// (src/client/waterLapScroll.ts). Along: 23 m. Out from the wall: 3.2 m. node scripts/make-water-lap-scroll.cjs
const fs = require('fs'), path = require('path'), zlib = require('zlib')
const W = 1024, H = 256, ALONG = 23, OUT = 3.2
// Sums of whole waves, so the left edge meets the right.
const wave = (u, list) => list.reduce((s, [n, size, shift]) => s + size * Math.sin(2 * Math.PI * (n * u + shift)), 0)
const LINES = [
  { at: 0.8, bend: [[1, 0.05, 0.1], [3, 0.045, 0.6], [7, 0.025, 0.3]], thick: [[2, 0.03, 0.2], [5, 0.03, 0.7], [11, 0.015, 0.4]], gaps: [[2, 0.5, 0.9], [5, 0.45, 0.15], [9, 0.25, 0.5]] },
  { at: 2.4, bend: [[2, 0.05, 0.4], [3, 0.04, 0.05], [8, 0.025, 0.8]], thick: [[1, 0.03, 0.6], [4, 0.03, 0.1], [13, 0.015, 0.9]], gaps: [[3, 0.5, 0.35], [4, 0.45, 0.8], [11, 0.25, 0.1]] },
]
// At every quarter both lines are plain and straight, so a strip can start and end at any of them.
const free = u => Math.min(1, 2.2 * Math.abs(Math.sin(4 * Math.PI * u)))
const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }
const rows = []
for (let y = 0; y < H; y++) {
  const row = Buffer.alloc(1 + W * 4), v = (1 - (y + 0.5) / H) * OUT
  for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W
    const f = free(u)
    let a = 0
    for (const l of LINES) {
      // A line thins to a point at each gap.
      const half = (0.095 + f * wave(u, l.thick)) * ease((f * wave(u, l.gaps) + 0.62) / 0.5), d = Math.abs(v - l.at - f * wave(u, l.bend))
      a = Math.max(a, half < 0.008 ? 0 : 1 - ease((d - half + 0.02) / 0.04))
    }
    row.set([255, 255, 255, Math.round(a * 255)], 1 + x * 4)
  }
  rows.push(row)
}
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]), o = Buffer.alloc(t.length + 8); o.writeUInt32BE(data.length, 0); t.copy(o, 4); o.writeUInt32BE(crc(t), t.length + 4); return o }
const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 6], 8)
fs.writeFileSync(path.join(__dirname, '..', 'assets', 'images', 'water-lap-scroll.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))]))
