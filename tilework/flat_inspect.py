import bpy, os, math
from collections import Counter
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"))
for o in [o for o in bpy.data.objects if o.type=='MESH']:
    mw = o.matrix_world
    c = Counter()
    for v in o.data.vertices:
        p = mw @ v.co
        r = math.hypot(p.x, p.y)
        if p.z > -2.0:
            c[(round(r, 2) if r < 6.6 else 'outer', round(p.z, 3))] += 1
    print("==", o.name, sorted(c.items(), key=lambda kv: str(kv[0])))
