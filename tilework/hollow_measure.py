import bpy, os
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"))
body = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('body')][0]
me = body.data
mw = body.matrix_world
vs = [mw @ v.co for v in me.vertices]
top = max(v.z for v in vs)
print("top", round(top,3), "bottom", round(min(v.z for v in vs),3))
# faces pointing up near centre, below top: the hollow floor/surface
import math
rows = []
for p in me.polygons:
    n = (mw.to_3x3() @ p.normal).normalized()
    c = mw @ p.center
    r = math.hypot(c.x, c.y)
    if r < 9 and c.z > top - 8:
        rows.append((round(c.z,3), round(r,2), round(n.z,2), round(p.area,2)))
for x in sorted(rows, reverse=True): print("face z=%s r=%s nz=%s area=%s" % x)
# vertices near axis
near = sorted([(round(v.z,3), round(math.hypot(v.x, v.y),2)) for v in vs if math.hypot(v.x, v.y) < 1.0], reverse=True)
print("verts near axis (z, r):", near)
# radial profile of top-facing surface: for rings of radius, max z of vertices
prof = {}
for v in vs:
    r = round(math.hypot(v.x, v.y), 1)
    prof.setdefault(r, []).append(round(v.z, 3))
for r in sorted(prof):
    zs = sorted(set(prof[r]))
    print("r", r, "z", zs[:12], "..." if len(zs) > 12 else "")
# ray cast straight down through centre and offsets to see if open through
dg = bpy.context.evaluated_depsgraph_get()
for (x, y) in [(0,0),(1,0),(3,0),(0,3),(5,0),(7,0)]:
    hits = []
    origin = Vector((x, y, top + 5)); d = Vector((0, 0, -1))
    for k in range(6):
        ok, loc, nrm, idx, obj, m = bpy.context.scene.ray_cast(dg, origin, d)
        if not ok: break
        hits.append((obj.name, round(loc.z, 3)))
        origin = loc + d * 0.001
    print("ray", (x, y), hits)
