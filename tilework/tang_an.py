
import bpy, os, numpy as np
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "tiles32", "tile32-cross.glb"))
b = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('body')][0]
me = b.data
me.calc_tangents()
uv = me.uv_layers[0].data
bad = 0; n = 0; ex = []
for poly in me.polygons:
    nrm = poly.normal
    ax = max(range(3), key=lambda k: abs(nrm[k]))
    for li in poly.loop_indices:
        L = me.loops[li]
        t = Vector(L.tangent)
        # direction of increasing u in 3D ~ tangent; check alignment with expected axis
        n += 1
        if ax != 2:  # vertical-ish faces: u should run horizontally
            if abs(t.z) > 0.5:
                bad += 1
                if len(ex) < 5: ex.append((tuple(round(c,2) for c in nrm), tuple(round(c,2) for c in t), tuple(round(c,2) for c in uv[li].uv)))
print("loops", n, "vertical faces with vertical tangent", bad)
for e in ex: print(e)
# custom tangents from gltf?
print("attrs", [a.name for a in me.attributes])
