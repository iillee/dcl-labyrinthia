
import bpy, bmesh, os
exec(open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\arch_all.py").read().split("def build_tile")[0].split("log = open")[0])
exec("def column_faces" + open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\arch_all.py").read().split("def column_faces")[1].split("def build_tile")[0])
out = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\arch_dbg\probe.txt", "w")
for t in ("straight", "cross", "ramp", "transition-a", "transition-b", "turn", "fork"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, "tile32-%s.glb" % t))
    body = bpy.data.objects["body"]
    bm = bmesh.new(); bm.from_mesh(body.data); bm.transform(body.matrix_world); bm.normal_update()
    for zs in (-15.0, -16.0, -18.0, -21.0, -30.0, -60.0, -150.0):
        fs = column_faces(bm, zs)
        out.write("%s z=%.0f %s\n" % (t, zs, [(f['ax'], round(f['b'], 2), round(f['s0'], 2), round(f['s1'], 2)) for f in fs]))
    vs = sorted(set((round(v.co.y, 2), round(v.co.z, 2)) for v in bm.verts if abs(v.co.x + 20.94) < 0.05 and v.co.z < -12))
    out.write("%s x-face verts (y,z) below -12: %s\n" % (t, vs[:40]))
out.close()
