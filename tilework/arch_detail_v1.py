
import bpy, os, math, bmesh, random, json
from mathutils import Vector, Matrix
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(ROOT, "assets", "models", "tiles32", "tile32-straight.glb")
OUTDIR = os.path.join(ROOT, "tilework", "arch_pass"); os.makedirs(OUTDIR, exist_ok=True)
DEST = os.path.join(ROOT, "assets", "models", "tiles32_arch"); os.makedirs(DEST, exist_ok=True)
CORNICE = False
log = open(os.path.join(OUTDIR, "build_log.txt"), "w")
def L(*a): log.write(" ".join(str(x) for x in a) + "\n"); log.flush()

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
body = bpy.data.objects["body"]; outline = bpy.data.objects["outline"]; coll = bpy.data.objects["tile_collider"]
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
base = (tris(body), tris(outline), tris(coll))
L("base tris body/outline/collider", base)
# arch + face geometry measured from the live GLB (native units; x2 in world)
ZC, R_IN = -13.71, 11.0
YA, YB = -0.02, -31.98            # arch centres, both on the tile edges (y=0 and y=-32)
CUT_A, CUT_B = -0.06, -31.94      # body ends 0.06 inside the tile edge (outline fills the rest)
XW0, XW1 = -20.94, -11.06         # the two pier faces
EMB = 0.25                         # stones sink this far into the wall
KEY_HALF = 6.5; GAP = 0.45         # deg
WEDGES = [13.5, 15.5, 12.0, 16.0, 12.5, 14.0]   # sums to 83.5 -> 90 deg
DEPTH = [1.9, 2.2, 1.9, 2.1, 1.8, 2.0]; KEY_DEPTH = 2.4
PROT = [0.7, 1.0, 0.7, 1.0, 0.7, 1.0]; KEY_PROT = 1.4
IMP_Z0, IMP_Z1, IMP_PROT = -15.3, ZC, 1.2

bm = bmesh.new()
def box(x0, x1, y0, y1, z0, z1):
    vs = [bm.verts.new(c) for c in [(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)]]
    for f in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]: bm.faces.new([vs[i] for i in f])
def prism(poly, xa, xb):
    # poly: list of (y,z) in order; extrude from xa to xb
    n = len(poly)
    a = [bm.verts.new((xa, y, z)) for y, z in poly]; b = [bm.verts.new((xb, y, z)) for y, z in poly]
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(n): bm.faces.new([a[i], a[(i+1) % n], b[(i+1) % n], b[i]])
def stone(yc, s, ycut, a0, a1, r0, r1, side, prot, cut=False):
    def P(a, r):
        return (yc + s * r * math.sin(math.radians(a)), ZC + r * math.cos(math.radians(a)))
    pin0, pin1, pout1, pout0 = P(a0, r0), P(a1, r0), P(a1, r1), P(a0, r1)
    if cut:   # keystone half: flat cut at the body's end plane
        pin0 = (ycut, ZC + math.sqrt(r0*r0 - (ycut-yc)**2)); pout0 = (ycut, ZC + math.sqrt(r1*r1 - (ycut-yc)**2))
    xa, xb = (XW0 - prot, XW0 + EMB) if side == 0 else (XW1 - EMB, XW1 + prot)
    prism([pin0, pin1, pout1, pout0], xa, xb)
for (yc, s, ycut) in ((YA, -1, CUT_A), (YB, +1, CUT_B)):
    for side in (0, 1):
        stone(yc, s, ycut, 0.0, KEY_HALF - GAP / 2, R_IN, R_IN + KEY_DEPTH, side, KEY_PROT, cut=True)
        a = KEY_HALF + GAP / 2
        for k, w in enumerate(WEDGES):
            a1 = a + w - GAP
            if k == len(WEDGES) - 1: a1 = 90.0
            stone(yc, s, ycut, a, a1, R_IN, R_IN + DEPTH[k], side, PROT[k])
            a += w
# impost band across the pier at the springline (both faces)
y_lo, y_hi = YB + R_IN, YA - R_IN
for side in (0, 1):
    xa, xb = (XW0 - IMP_PROT, XW0 + EMB) if side == 0 else (XW1 - EMB, XW1 + IMP_PROT)
    box(xa, xb, y_lo, y_hi, IMP_Z0, IMP_Z1)
if CORNICE:
    for side in (0, 1):
        xa, xb = (XW0 - 0.7, XW0 + EMB) if side == 0 else (XW1 - EMB, XW1 + 0.7)
        box(xa, xb, CUT_B, CUT_A, -0.9, -0.15)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
# every detail UV -> one flat-grey texel of the atlas, so 'painted' mode would still show plain stone on it
uvl = bm.loops.layers.uv.new(body.data.uv_layers[0].name)
for f in bm.faces:
    for l in f.loops: l[uvl].uv = (0.998, 0.998)
me = bpy.data.meshes.new("detail"); bm.to_mesh(me); bm.free()
detail = bpy.data.objects.new("detail", me); bpy.context.scene.collection.objects.link(detail)
me.materials.append(body.data.materials[0])
dtris = tris(detail); L("detail body tris", dtris, "faces", len(me.polygons))
# outline hull for the new pieces: same inverted-hull idea as the tile outline, 0.06 outward
hull = detail.copy(); hull.data = detail.data.copy(); hull.name = "hull"; bpy.context.scene.collection.objects.link(hull)
omat = outline.data.materials[0]
hull.data.materials.clear(); hull.data.materials.append(body.data.materials[0]); hull.data.materials.append(omat)
mod = hull.modifiers.new("Solidify", 'SOLIDIFY')
mod.thickness = 0.06; mod.offset = 1.0; mod.use_flip_normals = True; mod.use_rim = True; mod.use_even_offset = True
mod.material_offset = 1; mod.material_offset_rim = 1
bpy.ops.object.select_all(action='DESELECT'); hull.select_set(True); bpy.context.view_layer.objects.active = hull
bpy.ops.object.modifier_apply(modifier="Solidify")
bm = bmesh.new(); bm.from_mesh(hull.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == 0], context='FACES_ONLY')
bm.to_mesh(hull.data); bm.free()
for p in hull.data.polygons: p.material_index = 0
hull.data.materials.clear(); hull.data.materials.append(omat)
htris = tris(hull); L("detail hull tris", htris)
# join into the tile's own nodes (world -> each node's local space)
def join_into(target, src):
    src.data.transform(target.matrix_world.inverted() @ src.matrix_world); src.matrix_world = target.matrix_world
    bpy.ops.object.select_all(action='DESELECT'); src.select_set(True); target.select_set(True); bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
join_into(body, detail); join_into(outline, hull)
L("after join tris body/outline/collider", tris(body), tris(outline), tris(coll))
L("added tris: body", dtris, "outline", htris, "total", dtris + htris)
L("body bounds x", min((body.matrix_world @ v.co).x for v in body.data.vertices), max((body.matrix_world @ v.co).x for v in body.data.vertices))
bpy.ops.object.select_all(action='SELECT')
dst = os.path.join(DEST, "tile32-straight.glb")
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='AUTO', export_tangents=True, export_normals=True)
L("exported", dst, os.path.getsize(dst), [o.name for o in bpy.data.objects])
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUTDIR, "straight_arch.blend"))
log.close()
