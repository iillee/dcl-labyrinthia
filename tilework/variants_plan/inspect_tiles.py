import bpy, os, json
from mathutils import Vector
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(ROOT, "assets", "models", "tiles32_tall")
out = {}
for fn in sorted(os.listdir(SRC)):
    if not fn.endswith(".glb"): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, fn))
    rec = {}
    for o in bpy.data.objects:
        e = {"type": o.type, "parent": o.parent.name if o.parent else None, "loc": [round(v, 3) for v in o.location]}
        if o.type == "MESH":
            pts = [o.matrix_world @ v.co for v in o.data.vertices]
            e["tris"] = sum(len(p.vertices) - 2 for p in o.data.polygons)
            e["min"] = [round(min(p[i] for p in pts), 3) for i in range(3)]
            e["max"] = [round(max(p[i] for p in pts), 3) for i in range(3)]
            e["mats"] = [m.name for m in o.data.materials if m]
            e["uv"] = len(o.data.uv_layers)
        rec[o.name] = e
    out[fn] = rec
p = os.path.join(ROOT, "tilework", "variants_plan", "tiles_inspect.json")
json.dump(out, open(p, "w"), indent=1)
print("wrote", p)
