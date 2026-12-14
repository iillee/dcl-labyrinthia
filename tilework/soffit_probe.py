
import bpy, os, bmesh
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\assets\models\tiles32"
out = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\soffit_probe.txt", "w")
for t in ("straight", "cross", "ramp", "transition-a", "transition-b", "fork", "turn"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(D, "tile32-%s.glb" % t))
    body = bpy.data.objects["body"]
    bm = bmesh.new(); bm.from_mesh(body.data); bm.transform(body.matrix_world); bm.normal_update()
    out.write("== %s uv=%s\n" % (t, [u.name for u in body.data.uv_layers]))
    for f in bm.faces:
        n = f.normal; c = f.calc_center_median()
        vs = [v.co for v in f.verts]
        if abs(n.z) > 0.999:
            out.write("  horiz n.z=%.0f z=%.2f x[%.2f,%.2f] y[%.2f,%.2f]\n" % (n.z, c.z, min(v.x for v in vs), max(v.x for v in vs), min(v.y for v in vs), max(v.y for v in vs)))
        elif n.z < -0.05:
            out.write("  soffit n=(%.2f,%.2f,%.2f) x[%.2f,%.2f] y[%.2f,%.2f] z[%.2f,%.2f]\n" % (n.x, n.y, n.z, min(v.x for v in vs), max(v.x for v in vs), min(v.y for v in vs), max(v.y for v in vs), min(v.z for v in vs), max(v.z for v in vs)))
out.close()
