import bpy, bmesh, os, math
import numpy as np
from mathutils import Vector, Matrix

ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(ROOT, "assets", "models", "tiles32_tall", "tile32-straight.glb")
DST_DIR = os.path.join(ROOT, "assets", "models", "tiles32_variants")
DST = os.path.join(DST_DIR, "tile32-straight-gate.glb")
PREV = os.path.join(ROOT, "tilework", "variants_plan", "preview")
os.makedirs(DST_DIR, exist_ok=True); os.makedirs(PREV, exist_ok=True)

TINT = (0.86, 0.45, 0.3, 1)
SHRINK = 0.058
DECK = 0.25
PATH_X0, PATH_X1 = -21.0, -11.0   # walkway edges (path runs along y)
COL = 2.0                         # column thickness (x) and gate depth (y)
GATE_Y = -16.0                    # middle of the tile along the path
SPRING = DECK + 4.0               # arch springs 4 native above the deck
ARCH_SEG = 8                      # segments in the semicircular soffit
CROWN_COVER = 2.0                 # solid above the crown
SINK = 0.75                       # gate base buried in the deck for a clean union


def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)


def gate_profile():
    """Closed profile in the xz plane (counter-clockwise seen from -y): outer block minus the round-headed opening."""
    xi0, xi1 = PATH_X0 + COL, PATH_X1 - COL
    r = (xi1 - xi0) / 2; cx = (xi0 + xi1) / 2
    top = SPRING + r + CROWN_COVER
    base = DECK - SINK
    pts = [(PATH_X0, base), (xi0, base), (xi0, SPRING)]
    for i in range(1, ARCH_SEG):
        a = math.pi - math.pi * i / ARCH_SEG
        pts.append((cx + r * math.cos(a), SPRING + r * math.sin(a)))
    pts += [(xi1, SPRING), (xi1, base), (PATH_X1, base), (PATH_X1, top), (PATH_X0, top)]
    return pts, top, r


def build_gate():
    pts, top, r = gate_profile()
    y0, y1 = GATE_Y - COL / 2, GATE_Y + COL / 2
    bm = bmesh.new()
    front = [bm.verts.new((x, y0, z)) for x, z in pts]
    back = [bm.verts.new((x, y1, z)) for x, z in pts]
    n = len(pts)
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], front[j], back[j], back[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("gate"); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new("gate", me); bpy.context.scene.collection.objects.link(ob)
    return ob, top, r


def face_normals_per_vertex(bm):
    out = []
    for v in bm.verts:
        ns = []
        for f in v.link_faces:
            if not any((f.normal - m).length < 1e-4 for m in ns): ns.append(f.normal.copy())
        out.append(ns)
    return out


def shrink_mesh(me, d):
    bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    nper = face_normals_per_vertex(bm)
    for v, ns in zip(bm.verts, nper):
        A = np.array([n[:] for n in ns]); b = -d * np.ones(len(ns))
        off = np.linalg.lstsq(A, b, rcond=None)[0]
        v.co += Vector(off)
    bm.to_mesh(me); bm.free(); me.update()


def clean_union(col, gate):
    mod = col.modifiers.new("u", "BOOLEAN"); mod.operation = "UNION"; mod.solver = "EXACT"; mod.object = gate
    bpy.context.view_layer.objects.active = col
    for o in bpy.context.view_layer.objects: o.select_set(o is col)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bm = bmesh.new(); bm.from_mesh(col.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.5), verts=bm.verts, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method="BEAUTY", ngon_method="BEAUTY")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(col.data); bm.free(); col.data.update()


def manifold_report(o):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)   # glTF import splits flat-shaded verts
    bad = sum(1 for e in bm.edges if not e.is_manifold)
    wrong = sum(1 for e in bm.edges if e.is_manifold and not e.is_contiguous)
    bm.free(); return bad, wrong


def wbounds(o):
    ps = [o.matrix_world @ v.co for v in o.data.vertices]
    return tuple(round(min(p[i] for p in ps), 3) for i in range(3)), tuple(round(max(p[i] for p in ps), 3) for i in range(3))


# ---------- build ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
body, outline, col = (bpy.data.objects[n] for n in ("body", "outline", "tile_collider"))
gate, gate_top, arch_r = build_gate()
clean_union(col, gate)
bpy.data.objects.remove(gate, do_unlink=True)

body_mats = list(body.data.materials); out_mats = list(outline.data.materials)
mw = col.matrix_world.copy()

me_b = col.data.copy(); me_b.materials.clear()
for m in body_mats: me_b.materials.append(m)
shrink_mesh(me_b, SHRINK)
old = body.data; body.data = me_b; body.matrix_world = mw; bpy.data.meshes.remove(old)

me_o = col.data.copy(); me_o.materials.clear()
for m in out_mats: me_o.materials.append(m)
bm = bmesh.new(); bm.from_mesh(me_o); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(me_o); bm.free()
for p in me_o.polygons: p.material_index = 0
old = outline.data; outline.data = me_o; outline.matrix_world = mw; bpy.data.meshes.remove(old)
for p in body.data.polygons: p.material_index = 0
col.data.materials.clear()
for o in (body, outline, col):
    o.data.name = o.name
    for p in o.data.polygons: p.use_smooth = False

for o in bpy.data.objects: o.select_set(o.name in ("body", "outline", "tile_collider"))
bpy.ops.export_scene.gltf(filepath=DST, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                          export_normals=True, export_image_format="NONE")
print("EXPORTED", DST, os.path.getsize(DST))

# ---------- verify ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=DST)
names = sorted(o.name for o in bpy.data.objects)
print("VERIFY objects", names)
for n in ("body", "outline", "tile_collider"):
    o = bpy.data.objects[n]
    print("VERIFY", n, "tris", tris(o), "bounds", wbounds(o), "mats", [m.name for m in o.data.materials],
          "nonmanifold/flipped", manifold_report(o))
c = bpy.data.objects["tile_collider"]
# clear-opening probe: rays straight up from the deck across the walkway under the arch must hit nothing below SPRING
from mathutils.bvhtree import BVHTree
dg = bpy.context.evaluated_depsgraph_get()
tree = BVHTree.FromObject(c, dg); inv = c.matrix_world.inverted()
xi0, xi1 = PATH_X0 + COL, PATH_X1 - COL
minclear = 1e9
for i in range(41):
    x = xi0 + 0.001 + (xi1 - xi0 - 0.002) * i / 40
    for y in (GATE_Y - COL / 2 + 0.01, GATE_Y, GATE_Y + COL / 2 - 0.01):
        o = inv @ Vector((x, y, DECK + 0.01)); d = (inv.to_3x3() @ Vector((0, 0, 1))).normalized()
        hit = tree.ray_cast(o, d, 100)
        if hit[0] is not None:
            minclear = min(minclear, (c.matrix_world @ hit[0]).z - DECK)
print("VERIFY min clear height over walkway under arch", round(minclear, 3), "gate top", round(gate_top, 3))
# walkway along y must be open at deck level for the 6-wide gap
o = inv @ Vector((-16, -31.9, DECK + 1.0)); d = (inv.to_3x3() @ Vector((0, 1, 0))).normalized()
print("VERIFY path ray along walkway hit", tree.ray_cast(o, d, 64)[0])

# ---------- render ----------
def setup_render():
    sc = bpy.context.scene
    try: sc.render.engine = "BLENDER_EEVEE_NEXT"
    except Exception: sc.render.engine = "BLENDER_EEVEE"
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.62, 0.78, 0.95, 1); bg.inputs[1].default_value = 0.9
    sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 3.2; so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(50), 0, math.radians(35))
    sc.view_settings.view_transform = "Standard"
    mat = bpy.data.materials.new("terracotta"); mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = TINT; bsdf.inputs["Roughness"].default_value = 0.85
    for o in bpy.data.objects:
        if o.name.startswith("tile_collider"): o.hide_render = True
        if o.type == "MESH" and o.name.startswith("body"):
            o.data.materials.clear(); o.data.materials.append(mat)
    return sc


TOP_REF = 10.0   # common crop top for variant and base so the two tq renders compare 1:1


def shoot(sc, kind, path):
    cam = bpy.data.cameras.new("cam"); cam.clip_end = 5000
    co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
    if kind == "tq":
        cam.type = "ORTHO"; cam.ortho_scale = 56
        tgt = Vector((-16, -16, TOP_REF - 18))
        co.location = tgt + Vector((-120, -260, 200))
        sc.render.resolution_x = 1100; sc.render.resolution_y = 1000
    else:
        cam.type = "PERSP"; cam.lens = 24
        co.location = Vector((-16, -31, DECK + 1.6))
        tgt = Vector((-16, -16, DECK + 3.0))
        sc.render.resolution_x = 1200; sc.render.resolution_y = 800
    co.rotation_euler = (tgt - co.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(co, do_unlink=True)
    print("RENDERED", path)


sc = setup_render()
shoot(sc, "tq", os.path.join(PREV, "straight-gate-tq.png"))
shoot(sc, "path", os.path.join(PREV, "straight-gate-path.png"))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
sc = setup_render()
shoot(sc, "tq", os.path.join(PREV, "straight-base-tq.png"))
