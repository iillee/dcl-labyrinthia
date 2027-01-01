// Writes the blue height strip of seed 4 (16 x 256, bottom = deep, top = high). Seeds 1-3 use the three original strips: node scripts/make-seed-gradients.cjs
const fs = require('fs'), path = require('path'), zlib = require('zlib')
// Bottom to top. Stays clear of purple, which is the bottom of the pink strip.
const STOPS = {
  blue: ['#0c2466', '#1746b4', '#1f7cf0', '#35b0ff', '#74dcff'],
}
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]), o = Buffer.alloc(t.length + 8); o.writeUInt32BE(data.length, 0); t.copy(o, 4); o.writeUInt32BE(crc(t), t.length + 4); return o }
for (const [name, hex] of Object.entries(STOPS)) {
  const c = hex.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))), raw = Buffer.alloc(256 * 65)
  for (let y = 0; y < 256; y++) {
    const t = (255 - y) / 255 * (c.length - 1), i = Math.min(c.length - 2, Math.floor(t))
    const px = [0, 1, 2].map(k => Math.round(c[i][k] + (c[i + 1][k] - c[i][k]) * (t - i)))
    for (let x = 0; x < 16; x++) raw.set([...px, 255], y * 65 + 1 + x * 4)
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(16, 0); head.writeUInt32BE(256, 4); head.set([8, 6], 8)
  fs.writeFileSync(path.join(__dirname, '..', 'assets', 'textures', `height-gradient-${name}.png`),
    Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
}
