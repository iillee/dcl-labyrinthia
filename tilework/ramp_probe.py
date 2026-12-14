
import bpy, os, sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\assets\models\tiles32"
out = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\ramp_probe.txt", "w")
bpy.ops.wm.read_factory_settings(use_empty=True)
def imp(name, dy):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(D, name))
    objs = [o for o in bpy.data.objects if o not in before]
    for o in objs:
        if o.parent is None: o.location.y += dy
    return objs
ramp = imp("tile32-ramp.glb", 0)
low = imp("tile32-straight.glb", 32)     # neighbour on the ramp's LOW end (Blender +y side)
high = imp("tile32-straight.glb", -32)   # neighbour on the HIGH end
for o in high:
    if o.parent is None: o.location.z += 10.767
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
trees = []
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    me = o.evaluated_get(dg).to_mesh(); mw = o.matrix_world
    vs = [mw @ v.co for v in me.vertices]
    trees.append((o.name, BVHTree.FromPolygons(vs, [tuple(p.vertices) for p in me.polygons])))
    out.write("%s bounds x[%.2f,%.2f] y[%.2f,%.2f] z[%.2f,%.2f]\n" % (o.name, min(v.x for v in vs), max(v.x for v in vs), min(v.y for v in vs), max(v.y for v in vs), min(v.z for v in vs), max(v.z for v in vs)))
out.write("objects: %s\n" % [t[0] for t in trees])
def top(x, y):
    best = None
    for n, t in trees:
        hit = t.ray_cast(Vector((x, y, 50)), Vector((0, 0, -1)))
        if hit[0] is not None:
            if best is None or hit[0].z > best[0]: best = (hit[0].z, n)
    return best
for label, y0, y1 in [("LOW END (ramp foot at y=0)", -3.0, 3.0), ("HIGH END (ramp top at y=-32)", -35.0, -29.0)]:
    out.write("== %s, x=-16 (centre line); native units, x2 in world\n" % label)
    y = y0
    prev = None
    while y <= y1 + 1e-6:
        r = top(-16, y)
        if r is None:
            out.write('  y=%6.2f  no hit\n' % y); y += 0.1; continue
        z, n = r
        flag = ""
        if prev is not None and z - prev > 0.02: flag = "  <-- step up %.3f" % (z - prev)
        out.write("  y=%6.2f  top=%.3f  %s%s\n" % (y, z, n, flag))
        prev = z; y += 0.1
# horizontal probe at knee height across the foot: any wall?
out.write("== horizontal rays along +y/-y at heights above the walking surface near the foot\n")
for h in [0.05, 0.1, 0.15, 0.2, 0.3]:
    for d in [1, -1]:
        start = Vector((-16, 2.0 * d, 0.25 + h)); dirv = Vector((0, -d, 0))
        hits = []
        for n, t in trees:
            r = t.ray_cast(start, dirv, 4.0)
            if r[0] is not None: hits.append((round(r[3], 3), n, tuple(round(c, 3) for c in r[0])))
        hits.sort()
        out.write("  h=%.2f dir=%s first hit: %s\n" % (h, -d, hits[:1]))
out.close()

