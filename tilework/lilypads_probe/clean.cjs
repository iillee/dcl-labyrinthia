
const fs = require('fs');
const f = 'src/client/lilypads.ts';
let t = fs.readFileSync(f, 'utf8');
const a = "    carry = Math.max(0, goal - pads.length) + Math.max(0, want) - Math.max(0, goal - before) - (Math.max(0, goal - pads.length) > 0 ? 0 : 0)\n";
if (t.split(a).length !== 2) { console.log('no match'); process.exit(1); }
t = t.replace(a, '');
fs.writeFileSync(f, t);
console.log('cleaned');

