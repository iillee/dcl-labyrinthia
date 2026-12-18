import bpy, os, bmesh
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"))
body = [o for o in bpy.data.objects if o.type=='MESH' and o.name.startswith('body')][0]
mw = body.matrix_world; me = body.data
bm = bmesh.new(); bm.from_mesh(me); bm.transform(mw)
bm.normal_update()
print('normal sample', [tuple(round(c,2) for c in f.normal) for f in bm.faces[:5]], 'minz', round(min(min(v.co.z for v in f.verts) for f in bm.faces),2))
bm.faces.ensure_lookup_table()
tf = []
for f in bm.faces:
    if f.normal.z > 0.3 and min(v.co.z for v in f.verts) > -1.0: tf.append(f)
print("top faces", len(tf))
for axis in (0, 1):
    segs = []
    for f in tf:
        vs = [v.co for v in f.verts]
        hits = []
        n = len(vs)
        for i in range(n):
            a = vs[i]; b = vs[(i+1) % n]
            da = a[axis]; db = b[axis]
            if abs(da) < 1e-5: hits.append(a.copy())
            if (da < -1e-5 and db > 1e-5) or (da > 1e-5 and db < -1e-5):
                t = da / (da - db); hits.append(a + (b - a) * t)
        u = sorted(set(round(h[1-axis], 3) for h in hits))
        if len(u) >= 2: segs.append((u[0], u[-1], f.index, len(u)))
    print("axis", axis, "segments", len(segs))
    for s in sorted(segs): print("   ", s)
