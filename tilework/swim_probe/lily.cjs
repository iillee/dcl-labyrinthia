
const fs = require('fs');
const b = fs.readFileSync('assets/models/LilyPad_01/LilyPad_01.glb'); const len = b.readUInt32LE(12); const j = JSON.parse(b.slice(20, 20 + len).toString());
console.log('nodes', j.nodes.map((n,i) => i + ':' + n.name + (n.mesh !== undefined ? '[m' + n.mesh + ']' : '') + (n.translation ? ' t' + JSON.stringify(n.translation) : '') + (n.scale ? ' s' + JSON.stringify(n.scale) : '') + (n.rotation ? ' r' + JSON.stringify(n.rotation) : '')).join(' | '));
for (const n of j.nodes) if (n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) { const a = j.accessors[p.attributes.POSITION]; console.log(n.name, 'min', JSON.stringify(a.min), 'max', JSON.stringify(a.max)); }

