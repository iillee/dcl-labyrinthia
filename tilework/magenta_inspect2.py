import bpy, os, math
from collections import Counter
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"))
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    mw = o.matrix_world; me = o.data
    c = Counter()
    rows = []
    for f in me.polygons:
        vs = [mw @ me.vertices[i].co for i in f.vertices]
        rs = [math.hypot(v.x, v.y) for v in vs]
        zs = [v.z for v in vs]
        n = (mw.to_3x3() @ f.normal).normalized()
        if min(zs) > -1.0 and max(rs) < 6.6:
            key = (round(min(rs),2), round(max(rs),2), round(min(zs),3), round(max(zs),3), round(n.z,2))
            c[key] += 1
    print("==", o.name)
    for k, v in sorted(c.items()): print("  ", k, "x", v)
