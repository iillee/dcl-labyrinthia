// Writes the lily pads and hanging plants of the blue level: the gold models with lime colours. node scripts/make-blue-theme.cjs
const fs = require('fs'), path = require('path')
const root = path.join(__dirname, '..', 'assets', 'models')
/** Main colour of the plants: lime #A6F03C, strong against both pink water and blue walls. */
const LIME = [0xa6, 0xf0, 0x3c], GOLD = [0xff, 0xe4, 0x38]
const lin = v => v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4
const k = LIME.map((v, i) => lin(v) / lin(GOLD[i]))
for (const dir of ['LilyPad_01', 'props']) for (const f of fs.readdirSync(path.join(root, dir))) {
  if (!/^(Lily|moss).*-gold\.glb$/.test(f)) continue
  const b = fs.readFileSync(path.join(root, dir, f)), n = b.readUInt32LE(12), rest = b.subarray(20 + n)
  const j = JSON.parse(b.subarray(20, 20 + n).toString())
  if (j.images) throw new Error(f + ' has a texture')
  for (const m of j.materials ?? []) if (/^(Pad|PadSide|moss)_/.test(m.name ?? '')) {
    const c = m.pbrMetallicRoughness.baseColorFactor
    m.pbrMetallicRoughness.baseColorFactor = [...k.map((v, i) => Math.min(1, c[i] * v)), c[3]]
  }
  let s = Buffer.from(JSON.stringify(j)); s = Buffer.concat([s, Buffer.alloc((4 - s.length % 4) % 4, 0x20)])
  const head = Buffer.from(b.subarray(0, 20)); head.writeUInt32LE(20 + s.length + rest.length, 8); head.writeUInt32LE(s.length, 12)
  fs.writeFileSync(path.join(root, dir, f.replace('-gold', '-lime')), Buffer.concat([head, s, rest]))
  console.log(dir + '/' + f.replace('-gold', '-lime'))
}
