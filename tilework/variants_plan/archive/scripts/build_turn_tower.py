import bpy, bmesh, os, math
import numpy as np
from mathutils import Vector, Matrix

ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(ROOT, "assets", "models", "tiles32_tall", "tile32-turn.glb")
DST_DIR = os.path.join(ROOT, "assets", "models", "tiles32_variants")
DST = os.path.join(DST_DIR, "tile32-turn-tower.glb")
PREV = os.path.join(ROOT, "tilework", "variants_plan", "preview")
os.makedirs(DST_DIR, exist_ok=True); os.makedirs(PREV, exist_ok=True)

DECK = 0.25
LO, HI = -21.0, -11.0          # bend square, both axes (walkway edges)
LEG = 1.5                      # square corner legs at the walkway edges
R = (HI - LO - 2 * LEG) / 2    # arch radius (clear span 7)
SPRING = DECK + 4.5            # clear height at the legs: 4.5 native
ARCH_SEGS = 8
SHAFT_TOP = DECK + 15.0
CORNICE = 0.6                  # overhang of the cap slab
CAP_SLAB = 0.8
CAP_RISE = 2.6
WIN = 2.4                      # square through-windows near the top
WIN_Z = SHAFT_TOP - 4.2
SHRINK = 0.058


def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)


def mesh_obj(name, verts, faces):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def prism(name, prof, axis, a, b):
    """Closed prism: 2D profile (u, v) extruded along axis from a to b."""
    def p3(u, v, w):
        if axis == "x": return (w, u, v)
        if axis == "y": return (u, w, v)
        return (u, v, w)
    n = len(prof)
    verts = [p3(u, v, a) for u, v in prof] + [p3(u, v, b) for u, v in prof]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))]
    faces += [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    return mesh_obj(name, verts, faces)


def rect(u0, u1, v0, v1): return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def arch_prof(c):
    pts = [(c - R, -2.0), (c + R, -2.0)]
    for i in range(ARCH_SEGS + 1):
        t = math.pi * i / ARCH_SEGS
        pts.append((c + R * math.cos(t), SPRING + R * math.sin(t)))
    return pts


def boolean(target, cutter, op):
    m = target.modifiers.new("b", "BOOLEAN"); m.object = cutter; m.operation = op; m.solver = "EXACT"
    with bpy.context.temp_override(object=target, active_object=target):
        bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(cutter)


def world_bm(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world); return bm


# ---------------------------------------------------------------- import base
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
body = bpy.data.objects["body"]; outline = bpy.data.objects["outline"]; col = bpy.data.objects["tile_collider"]
MW = col.matrix_world.copy()
print("collider matrix", MW)
body_mat = body.data.materials[0]; out_mat = outline.data.materials[0]

# base collider in world space as a working object
work = mesh_obj("work", [], [])
bm = world_bm(col); bm.to_mesh(work.data); bm.free()

# ---------------------------------------------------------------- tower solid
c = (LO + HI) / 2
tower = prism("tower", rect(LO, HI, LO, HI), "z", -0.5, SHAFT_TOP + 0.3)
boolean(tower, prism("tunX", arch_prof(c), "x", LO - 2, HI + 2), "DIFFERENCE")
boolean(tower, prism("tunY", arch_prof(c), "y", LO - 2, HI + 2), "DIFFERENCE")
w = WIN / 2
boolean(tower, prism("winX", rect(c - w, c + w, WIN_Z, WIN_Z + WIN), "x", LO - 2, HI + 2), "DIFFERENCE")
boolean(tower, prism("winY", rect(c - w, c + w, WIN_Z, WIN_Z + WIN), "y", LO - 2, HI + 2), "DIFFERENCE")

# cap: cornice slab + low pyramid, one closed solid
a0, a1 = LO - CORNICE, HI + CORNICE
z0, z1 = SHAFT_TOP, SHAFT_TOP + CAP_SLAB
cap = mesh_obj("cap", [(a0, a0, z0), (a1, a0, z0), (a1, a1, z0), (a0, a1, z0),
                       (a0, a0, z1), (a1, a0, z1), (a1, a1, z1), (a0, a1, z1), (c, c, z1 + CAP_RISE)],
               [[0, 3, 2, 1], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7],
                [4, 5, 8], [5, 6, 8], [6, 7, 8], [7, 4, 8]])
boolean(tower, cap, "UNION")
boolean(work, tower, "UNION")

# ---------------------------------------------------------------- clean collider
bm = bmesh.new(); bm.from_mesh(work.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.5), verts=bm.verts, edges=bm.edges, delimit=set())
bmesh.ops.triangulate(bm, faces=bm.faces)
bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
bmesh.ops.triangulate(bm, faces=bm.faces)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bad_edges = [e for e in bm.edges if len(e.link_faces) != 2]
print("collider non-manifold edges:", len(bad_edges))
bm.to_mesh(work.data); bm.free()


def body_offset(bm_src):
    bm2 = bm_src.copy(); bm2.verts.ensure_lookup_table()
    new = []
    for v in bm2.verts:
        ns = []
        for f in v.link_faces:
            n = f.normal.normalized()
            if all(n.dot(m) < 0.999 for m in ns): ns.append(n)
        N = np.array([n[:] for n in ns])
        d = np.linalg.lstsq(N, -SHRINK * np.ones(len(ns)), rcond=None)[0]
        new.append(v.co + Vector(d))
    for v, p in zip(bm2.verts, new): v.co = p
    return bm2


def set_mesh(o, bm_world, mat, flip=False):
    bm2 = bm_world.copy()
    if flip: bmesh.ops.reverse_faces(bm2, faces=bm2.faces)
    bm2.transform(MW.inverted())
    me = bpy.data.meshes.new(o.name)
    bm2.to_mesh(me); bm2.free()
    for p in me.polygons: p.use_smooth = False
    if mat is not None: me.materials.append(mat)
    old = o.data; o.data = me; bpy.data.meshes.remove(old)


bm_c = bmesh.new(); bm_c.from_mesh(work.data); bm_c.normal_update()
bm_b = body_offset(bm_c)
set_mesh(col, bm_c, None)
set_mesh(outline, bm_c, out_mat, flip=True)
set_mesh(body, bm_b, body_mat)
bm_c.free(); bm_b.free()
bpy.data.objects.remove(work)

for o in list(bpy.data.objects):
    if o.name not in ("body", "outline", "tile_collider"): bpy.data.objects.remove(o)
bpy.ops.object.select_all(action="DESELECT")
for o in (body, outline, col): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=DST, export_format="GLB", use_selection=True, export_apply=True,
                          export_yup=True, export_normals=True, export_image_format="NONE")
print("exported", DST, os.path.getsize(DST))

# ---------------------------------------------------------------- verify
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=DST)
print("objects", sorted(o.name for o in bpy.data.objects))
for o in bpy.data.objects:
    bm = world_bm(o)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    nm = sum(1 for e in bm.edges if len(e.link_faces) != 2)
    xs = [v.co for v in bm.verts]
    mn = [round(min(p[i] for p in xs), 3) for i in range(3)]; mx = [round(max(p[i] for p in xs), 3) for i in range(3)]
    print("OBJ %-14s loc %s tris %d nonmanifold %d min %s max %s mats %s" % (
        o.name, tuple(round(v, 3) for v in o.location), tris(o), nm, mn, mx, [m.name for m in o.data.materials]))
    bm.free()

# headroom probe: rays up from the deck across the bend square, ignoring the legs
col = bpy.data.objects["tile_collider"]
dg = bpy.context.evaluated_depsgraph_get(); inv = col.matrix_world.inverted()
minh = 1e9
for i in range(41):
    for j in range(41):
        x = LO + (HI - LO) * i / 40; y = LO + (HI - LO) * j / 40
        inleg = (min(x - LO, HI - x) < LEG + 1e-3) and (min(y - LO, HI - y) < LEG + 1e-3)
        if inleg: continue
        o = inv @ Vector((x, y, DECK + 0.01)); d = (inv.to_3x3() @ Vector((0, 0, 1))).normalized()
        hit, loc, nrm, idx = col.ray_cast(o, d)
        h = ((col.matrix_world @ loc).z - DECK) if hit else 1e9
        minh = min(minh, h)
print("min headroom over walkway outside legs:", round(minh, 3))

# ---------------------------------------------------------------- previews
TINT = (0.86, 0.45, 0.3, 1)


def setup_render(path_glb):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=path_glb)
    mat = bpy.data.materials.new("terracotta"); mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = TINT; bsdf.inputs["Roughness"].default_value = 0.85
    for o in bpy.data.objects:
        if o.name.startswith("tile_collider"): o.hide_render = True
        if o.name.startswith("body"): o.data.materials.clear(); o.data.materials.append(mat)
    try: sc.render.engine = "BLENDER_EEVEE_NEXT"
    except Exception: sc.render.engine = "BLENDER_EEVEE"
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.62, 0.78, 0.95, 1); bg.inputs[1].default_value = 0.9
    sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 3.2
    so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(50), 0, math.radians(35))
    sc.view_settings.view_transform = "Standard"
    return sc


def shoot(sc, out, loc, tgt, ortho=None, lens=20, res=(1200, 900)):
    cam = bpy.data.cameras.new("cam"); cam.clip_end = 5000; cam.clip_start = 0.05
    if ortho: cam.type = "ORTHO"; cam.ortho_scale = ortho
    else: cam.lens = lens
    co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
    co.location = loc; co.rotation_euler = (tgt - loc).to_track_quat("-Z", "Y").to_euler()
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = out; bpy.ops.render.render(write_still=True); print("saved", out)


TOP_FIXED = SHAFT_TOP + CAP_SLAB + CAP_RISE   # same framing for base and variant
tq_tgt = Vector((-18, -18, TOP_FIXED - 17))
tq_loc = tq_tgt + Vector((-120, -260, 200))
sc = setup_render(SRC)
shoot(sc, os.path.join(PREV, "turn-base-tq.png"), tq_loc, tq_tgt, ortho=60)
sc = setup_render(DST)
shoot(sc, os.path.join(PREV, "turn-tower-tq.png"), tq_loc, tq_tgt, ortho=60)
shoot(sc, os.path.join(PREV, "turn-tower-tq2.png"), Vector((-16, -16, tq_tgt.z)) + Vector((230, 90, 200)),
      Vector((-16, -16, tq_tgt.z)), ortho=60)
eye = DECK + 1.6
shoot(sc, os.path.join(PREV, "turn-tower-path.png"), Vector((-31.5, -16, eye)), Vector((-11, -16, eye + 1.2)), lens=18)
shoot(sc, os.path.join(PREV, "turn-tower-under.png"), Vector((-16, -13, eye)), Vector((-16, -32, eye + 0.8)), lens=16)
