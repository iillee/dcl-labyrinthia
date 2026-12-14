import bpy, os, math, bmesh, json
import numpy as np
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(ROOT, "assets", "models", "tiles32")
exec(open(os.path.join(ROOT, "tilework", "plain_tall.py")).read().split("def analyze")[0].split("log = []")[0])
src = open(os.path.join(ROOT, "tilework", "plain_tall.py")).read()
exec(src[src.index("def fit_circle"):src.index("def analyze")])
for fn in ("tile32-transition-a.glb", "tile32-transition-b.glb"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, fn))
    body = bpy.data.objects["body"]
    bm0 = bmesh.new(); bm0.from_mesh(body.data); bm0.transform(body.matrix_world); bm0.normal_update(); bm0.faces.ensure_lookup_table()
    arches = detect_arches(bm0); bm0.free()
    for n in ("body", "outline", "tile_collider"):
        o = bpy.data.objects[n]; mw = o.matrix_world
        out = []
        for v in o.data.vertices:
            p = mw @ v.co
            if sel(p, arches, 0.35 if n != "outline" else 0.45) is None and sel(p, arches, 0.9) is not None and p.z > min(a['cz'] for a in arches) - 0.05:
                d = [(round(math.hypot(p[a['a']] - a['ca'], p.z - a['cz']) - a['r'], 3)) for a in arches]
                out.append((tuple(round(c, 3) for c in p), d))
        print(fn, n, out)
