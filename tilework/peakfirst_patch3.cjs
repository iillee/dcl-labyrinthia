
const fs = require('fs'); const cp = "C:\\Users\\luke\\AppData\\Roaming\\creator-hub\\Scenes\\dcl-labyrinthia" + '\\src\\config.ts'
let c = fs.readFileSync(cp, 'utf8')
const a = c.indexOf('Planned first in the ring cells on one'); const b = c.indexOf('by a walkway of new tiles.', a)
if (a < 0 || b < 0) throw new Error('anchor')
const eol = c.includes('\r\n') ? '\r\n' : '\n'
c = c.slice(0, a) + 'Placed in the two cell rows just outside' + eol + '   *  the tier bounds on one (seeded) side, so Layer 2 is generated exactly as before and shares no pier column with it;' + eol + '   *  then joined down to Layer 2 (L5-L7) by a shortest walkway of new tiles.' + c.slice(b + 'by a walkway of new tiles.'.length)
fs.writeFileSync(cp, c); console.log('ok')
