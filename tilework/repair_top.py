import bpy, os, math, bmesh
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
for tag, path in (("before", os.path.join(W, "pinkzone_tile_backup", "20261217_092902", "pinkzone-tile.glb")), ("after", os.path.join(W, "pinkzone_repair_out", "pinkzone-tile.glb"))):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        mw = o.matrix_world; me = o.data
        topz = max((mw @ v.co).z for v in me.vertices)
        tf = []
        for f in me.polygons:
            n = (mw.to_3x3() @ f.normal).normalized()
            vs = [mw @ me.vertices[i].co for i in f.vertices]
            if abs(n.z) > 0.99 and min(v.z for v in vs) > topz - 0.15:
                tf.append((f.index, round(n.z,2), round(f.area,3), [(round(v.x,2), round(v.y,2), round(v.z,3)) for v in vs]))
        print("==", tag, o.name, "top-ish horizontal faces", len(tf), "z set", sorted(set(c[2] for t in tf for c in t[3])))
        for t in tf:
            if t[2] < 0.5 or len(set(c[2] for c in t[3])) > 1: print("    odd", t)
