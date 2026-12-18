
const fs = require('fs');
function load(f) {
  const b = fs.readFileSync(f); const len = b.readUInt32LE(12); const j = JSON.parse(b.slice(20, 20 + len).toString());
  const bin = b.slice(20 + len + 8);
  const node = j.nodes.find(n => n.name === 'tile_collider');
  const prim = j.meshes[node.mesh].primitives[0];
  const acc = j.accessors[prim.attributes.POSITION]; const bv = j.bufferViews[acc.bufferView];
  const start = (bv.byteOffset || 0) + (acc.byteOffset || 0); const stride = bv.byteStride || 12;
  const q = node.rotation || [0,0,0,1], tr = node.translation || [0,0,0];
  function rot(p){const [x,y,z]=p,[qx,qy,qz,qw]=q; const ix=qw*x+qy*z-qz*y, iy=qw*y+qz*x-qx*z, iz=qw*z+qx*y-qy*x, iw=-qx*x-qy*y-qz*z; return [ix*qw+iw*-qx+iy*-qz-iz*-qy+tr[0], iy*qw+iw*-qy+iz*-qx-ix*-qz+tr[1], iz*qw+iw*-qz+ix*-qy-iy*-qx+tr[2]];}
  const pos = []; for (let i = 0; i < acc.count; i++) { const o = start + i * stride; pos.push(rot([bin.readFloatLE(o), bin.readFloatLE(o + 4), bin.readFloatLE(o + 8)])); }
  const ia = j.accessors[prim.indices]; const ibv = j.bufferViews[ia.bufferView]; const is = (ibv.byteOffset || 0) + (ia.byteOffset || 0);
  const idx = []; for (let i = 0; i < ia.count; i++) idx.push(ia.componentType === 5123 ? bin.readUInt16LE(is + 2 * i) : ia.componentType === 5125 ? bin.readUInt32LE(is + 4 * i) : bin.readUInt8(is + i));
  const tris = []; for (let i = 0; i < idx.length; i += 3) tris.push([pos[idx[i]], pos[idx[i + 1]], pos[idx[i + 2]]]);
  return tris;
}
function section(tris, y) {
  const segs = [];
  for (const t of tris) {
    const pts = [];
    for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3]; if ((a[1] - y) * (b[1] - y) < 0) { const k = (y - a[1]) / (b[1] - a[1]); pts.push([a[0] + k * (b[0] - a[0]), a[2] + k * (b[2] - a[2])]); } }
    if (pts.length === 2) segs.push(pts);
  }
  return segs;
}
const which = process.argv[2] || 'tile32-straight.glb';
const tris = load('assets/models/tiles32_tall/' + which);
const ys = (process.argv[3] || '-1.225').split(',').map(Number);
for (const y of ys) {
  const segs = section(tris, y);
  const N = 64, G = []; for (let i = 0; i < N; i++) G.push(new Array(N).fill('.'));
  const to = v => Math.max(0, Math.min(N - 1, Math.round((v + 32) / 70 * (N - 1))));
  for (const [a, b] of segs) { const steps = 200; for (let s = 0; s <= steps; s++) { const x = a[0] + (b[0] - a[0]) * s / steps, z = a[1] + (b[1] - a[1]) * s / steps; G[N - 1 - to(z)][to(x)] = '#'; } }
  console.log(which + ' section at native y ' + y + ' (x right, z up; cols span native -32..38)');
  for (const r of G) if (r.some(c => c !== '.')) console.log(r.join(''));
}

