
const fs = require('fs');
function load(f) {
  const b = fs.readFileSync(f); const len = b.readUInt32LE(12); const j = JSON.parse(b.slice(20, 20 + len).toString());
  const binOff = 20 + len + 8; const bin = b.slice(binOff);
  const node = j.nodes.find(n => n.name === 'tile_collider');
  const prim = j.meshes[node.mesh].primitives[0];
  const acc = j.accessors[prim.attributes.POSITION]; const bv = j.bufferViews[acc.bufferView];
  const start = (bv.byteOffset || 0) + (acc.byteOffset || 0); const stride = bv.byteStride || 12;
  const pos = []; const q = node.rotation || [0,0,0,1]; const tr = node.translation || [0,0,0]; function rot(p){const [x,y,z]=p,[qx,qy,qz,qw]=q; const ix=qw*x+qy*z-qz*y, iy=qw*y+qz*x-qx*z, iz=qw*z+qx*y-qy*x, iw=-qx*x-qy*y-qz*z; return [ix*qw+iw*-qx+iy*-qz-iz*-qy+tr[0], iy*qw+iw*-qy+iz*-qx-ix*-qz+tr[1], iz*qw+iw*-qz+ix*-qy-iy*-qx+tr[2]];} for (let i = 0; i < acc.count; i++) { const o = start + i * stride; pos.push(rot([bin.readFloatLE(o), bin.readFloatLE(o + 4), bin.readFloatLE(o + 8)])); }
  const ia = j.accessors[prim.indices]; const ibv = j.bufferViews[ia.bufferView]; const is = (ibv.byteOffset || 0) + (ia.byteOffset || 0);
  const idx = []; for (let i = 0; i < ia.count; i++) idx.push(ia.componentType === 5123 ? bin.readUInt16LE(is + 2 * i) : ia.componentType === 5125 ? bin.readUInt32LE(is + 4 * i) : bin.readUInt8(is + i));
  const tris = []; for (let i = 0; i < idx.length; i += 3) tris.push([pos[idx[i]], pos[idx[i + 1]], pos[idx[i + 2]]]);
  if (node.matrix || node.translation || node.scale || node.rotation) console.log('NODE TRANSFORM', JSON.stringify(node));
  return tris;
}
// horizontal cross-section at height y: segments
function section(tris, y) {
  const segs = [];
  for (const t of tris) {
    const pts = [];
    for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3]; if ((a[1] - y) * (b[1] - y) < 0) { const k = (y - a[1]) / (b[1] - a[1]); pts.push([a[0] + k * (b[0] - a[0]), a[2] + k * (b[2] - a[2])]); } }
    if (pts.length === 2) segs.push(pts);
  }
  return segs;
}
function upFaces(tris) { // near-horizontal upward faces: list y and bbox
  const out = [];
  for (const t of tris) {
    const u = [t[1][0]-t[0][0], t[1][1]-t[0][1], t[1][2]-t[0][2]], v = [t[2][0]-t[0][0], t[2][1]-t[0][1], t[2][2]-t[0][2]];
    const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]; const L = Math.hypot(...n) || 1;
    if (Math.abs(n[1] / L) > 0.7) out.push({ y: (t[0][1]+t[1][1]+t[2][1])/3, up: n[1] > 0, x0: Math.min(t[0][0],t[1][0],t[2][0]), x1: Math.max(t[0][0],t[1][0],t[2][0]), z0: Math.min(t[0][2],t[1][2],t[2][2]), z1: Math.max(t[0][2],t[1][2],t[2][2]) });
  }
  return out;
}
for (const f of fs.readdirSync('assets/models/tiles32_tall')) {
  const tris = load('assets/models/tiles32_tall/' + f);
  const ys = tris.flat().map(p => p[1]);
  console.log('== ' + f + ' tris ' + tris.length + ' y ' + Math.min(...ys).toFixed(2) + '..' + Math.max(...ys).toFixed(2) + ' x ' + Math.min(...tris.flat().map(p=>p[0])).toFixed(1) + '..' + Math.max(...tris.flat().map(p=>p[0])).toFixed(1));
  const faces = upFaces(tris);
  const byY = {};
  for (const fa of faces) { const k = fa.y.toFixed(1) + (fa.up ? ' up' : ' down'); byY[k] = (byY[k] || 0) + 1; }
  console.log('  horiz faces by y:', JSON.stringify(byY));
  for (const y of [0.2, 0, -0.5, -1, -1.5, -2, -3, -5, -8, -10, -13, -16, -20, -26, -30, -40]) {
    const s = section(tris, y); if (!s.length) { console.log('  y ' + y + ': none'); continue; }
    const xs = s.flat().map(p => p[0]), zs = s.flat().map(p => p[1]);
    console.log('  y ' + y + ': segs ' + s.length + ' x ' + Math.min(...xs).toFixed(1) + '..' + Math.max(...xs).toFixed(1) + ' z ' + Math.min(...zs).toFixed(1) + '..' + Math.max(...zs).toFixed(1));
  }
}


