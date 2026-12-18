
const fs = require('fs')
const p = 'src/level/keyOrb.ts'
let s = fs.readFileSync(p, 'utf8')
console.log('crlf', s.includes('\r\n'))
function R(a, b) { const n = s.split(a).length - 1; if (n !== 1) throw new Error('count ' + n + ' for ' + a); s = s.replace(a, b) }
R('  if (!list.length) list = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p, false))\n',
  '  if (!list.length) list = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p, false))\n  // Fallback: the tiles framing the bowl are reachable and dry, but count as "next to" a pink zone; allow them (never inside a pink zone).\n  if (!list.length) list = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p, false, true))\n')
R('  const ok = (p: Placed, sameLevel: boolean) => {', '  const ok = (p: Placed, sameLevel: boolean, allowNextTo = false) => {')
const start = s.indexOf('function pickLayer2OrbSpot')
const end = s.indexOf('function setupLayer2')
let body = s.slice(start, end)
const a = '    if (pinks.some(b => Math.abs(c.x - b.x) < b.sx / 2 + HALF && Math.abs(c.z - b.z) < b.sz / 2 + HALF)) return false'
if (body.split(a).length !== 2) throw new Error('pink line')
body = body.replace(a, '    if (pinks.some(b => Math.abs(c.x - b.x) < b.sx / 2 + (allowNextTo ? 0 : HALF) && Math.abs(c.z - b.z) < b.sz / 2 + (allowNextTo ? 0 : HALF))) return false')
s = s.slice(0, start) + body + s.slice(end)
fs.writeFileSync(p, s)
console.log('patched')
