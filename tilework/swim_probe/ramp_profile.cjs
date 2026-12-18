
const fs = require('fs');
function load(f, name) {
  const b = fs.readFileSync(f); const len = b.readUInt32LE(12); const j = JSON.parse(b.slice(20, 20 + len).toString());
  const bin = b.slice(20 + len + 8);
  const node = j.nodes.find(n => n.name === name);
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
// highest intersection of vertical line (x,z) with mesh
function topAt(tris, x, z) {
  let best = -1e9;
  for (const t of tris) {
    const [a,b,c] = t;
    const d = (b[2]-c[2])*(a[0]-c[0]) + (c[0]-b[0])*(a[2]-c[2]); if (Math.abs(d) < 1e-9) continue;
    const l1 = ((b[2]-c[2])*(x-c[0]) + (c[0]-b[0])*(z-c[2])) / d, l2 = ((c[2]-a[2])*(x-c[0]) + (a[0]-c[0])*(z-c[2])) / d, l3 = 1 - l1 - l2;
    if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
    const y = l1*a[1] + l2*b[1] + l3*c[1]; if (y > best) best = y;
  }
  return best;
}
const f = 'assets/models/tiles32_tall/tile32-ramp.glb';
const col = load(f, 'tile_collider'), body = load(f, 'body');
console.log('ramp: top surface along centre line x=-16 (native), collider vs body; z native');
for (let z = -1; z <= 33; z += 1) { const a = topAt(col, -16, z), b = topAt(body, -16, z); console.log('z ' + z.toFixed(1) + '  collider ' + (a < -1e8 ? '-' : a.toFixed(3)) + '  body ' + (b < -1e8 ? '-' : b.toFixed(3))); }
console.log('across x at z=10:', [-21,-19,-16,-13,-11].map(x => x + ':' + topAt(col, x, 10).toFixed(2)).join(' '));

