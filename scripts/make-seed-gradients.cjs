// Writes the seed maze height strips (16 x 256, bottom = deep, top = high): node scripts/make-seed-gradients.cjs
const fs = require('fs'), path = require('path'), zlib = require('zlib')
// Bottom to top, from Luke's seed renders.
const STOPS = {
  1: ['#7c3040', '#c05258', '#e5806f', '#f8bd9c'],
  2: ['#345a50', '#5f9382', '#97c2aa', '#dcebcb'],
  3: ['#7d4a25', '#c5842f', '#e9b650', '#fae6a6'],
  4: ['#322c63', '#5f4fa3', '#9080d2', '#d3c5f2'],
}
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]), o = Buffer.alloc(t.length + 8); o.writeUInt32BE(data.length, 0); t.copy(o, 4); o.writeUInt32BE(crc(t), t.length + 4); return o }
for (const [seed, hex] of Object.entries(STOPS)) {
  const c = hex.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))), raw = Buffer.alloc(256 * 65)
  for (let y = 0; y < 256; y++) {
    const t = (255 - y) / 255 * (c.length - 1), i = Math.min(c.length - 2, Math.floor(t))
    const px = [0, 1, 2].map(k => Math.round(c[i][k] + (c[i + 1][k] - c[i][k]) * (t - i)))
    for (let x = 0; x < 16; x++) raw.set([...px, 255], y * 65 + 1 + x * 4)
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(16, 0); head.writeUInt32BE(256, 4); head.set([8, 6], 8)
  fs.writeFileSync(path.join(__dirname, '..', 'assets', 'textures', `seed-gradient-${seed}.png`),
    Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
}
