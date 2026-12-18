import bpy, os, math
from collections import Counter
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
for path in [os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"), os.path.join(D, "assets", "models", "tiles32_tall", "tile32-straight.glb")]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    print("########", os.path.basename(path))
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        mw = o.matrix_world
        pts = [mw @ v.co for v in o.data.vertices]
        print("=====", o.name, "bounds", [round(min(p[i] for p in pts),3) for i in range(3)], [round(max(p[i] for p in pts),3) for i in range(3)])
        print("   |y|:", sorted(Counter(round(abs(p.y), 2) for p in pts).items()))
        print("   |x|:", sorted(Counter(round(abs(p.x), 2) for p in pts).items()))
        print("   z:", sorted(Counter(round(p.z, 2) for p in pts).items(), reverse=True))
