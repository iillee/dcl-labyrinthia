# Fork variant 'kiosk': a small domed octagonal kiosk on the fork's closed side, door on the diagonal facing the junction.
# Run: blender -b --factory-startup -P tilework/variants_plan/build_fork_kiosk.py
import bpy, bmesh, os, math
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(ROOT, "assets", "models", "tiles32_tall", "tile32-fork.glb")
DST_DIR = os.path.join(ROOT, "assets", "models", "tiles32_variants"); os.makedirs(DST_DIR, exist_ok=True)
DST = os.path.join(DST_DIR, "tile32-fork-kiosk.glb")
PREV = os.path.join(ROOT, "tilework", "variants_plan", "preview"); os.makedirs(PREV, exist_ok=True)

DECK = 0.25
SHRINK = 0.058
# Base fork (world, native units): walkways x in [-21,-11] (full y) and y in [-21,-11] (x to 0). Closed side = -x.
# Grown deck: the corner quadrant x,y in [-29,-21] (between the -y arm and the closed side), 3 native short of the cell edge.
Q = 8.0                      # quadrant depth from the pier corner (-21,-21)
ARC_R, ARC_CZ = 11.0, -15.25  # arm arch: quarter circle, centre 11 out from the pier face at z -15.25
# Kiosk: regular octagon, faces on x/y and the diagonals.
KC = Vector((-25.25, -25.25))  # centre; outer faces at x,y = -29 and -21.5 (0.5 off the walkway)
KA = 3.75                     # outer apothem (7.5 across)
WALL = 0.6
KTOP = DECK + 5.0
CEIL = KTOP - 0.65
DOME_A, DOME_H = 3.3, 2.1     # dome base apothem (ledge 0.45) and rise
DOOR_W, DOOR_SPRING = 1.8, DECK + 2.6  # arched door: 1.8 wide, springs at 2.85, crown at 3.75


def f_arc(d):
    return ARC_CZ + math.sqrt(max(ARC_R ** 2 - (ARC_R - d) ** 2, 0.0))


def oct_pts(apothem):
    r = apothem / math.cos(math.radians(22.5))
    return [Vector((KC.x + r * math.cos(math.radians(22.5 + 45 * k)), KC.y + r * math.sin(math.radians(22.5 + 45 * k)))) for k in range(8)]


def new_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def finish(bm):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def vault():
    # Groin corner: intersection of the -y arm arch continued along x and the same arch springing from the pier's -x face.
    ts = [0, 15, 30, 45, 60]
    ds = [ARC_R - ARC_R * math.cos(math.radians(t)) for t in ts] + [Q]
    W = lambda u, v, z: (-21.0 - u, -21.0 - v, z)
    bm = bmesh.new(); V = lambda p: bm.verts.new(p)
    P = [V(W(d, d, f_arc(d))) for d in ds]
    A = [P[0]] + [V(W(0, d, f_arc(d))) for d in ds[1:]]
    B = [P[0]] + [V(W(d, 0, f_arc(d))) for d in ds[1:]]
    T00, T08, T88, T80 = V(W(0, 0, DECK)), V(W(0, Q, DECK)), V(W(Q, Q, DECK)), V(W(Q, 0, DECK))
    for k in range(len(ds) - 1):
        if k == 0:
            bm.faces.new((P[0], P[1], A[1])); bm.faces.new((P[0], B[1], P[1]))
        else:
            bm.faces.new((A[k], P[k], P[k + 1], A[k + 1])); bm.faces.new((B[k], B[k + 1], P[k + 1], P[k]))
    bm.faces.new((T00, T80, T88, T08))
    bm.faces.new([T00] + A + [T08])
    bm.faces.new([T00] + B + [T80])
    bm.faces.new((A[-1], P[-1], T88, T08))
    bm.faces.new((B[-1], P[-1], T88, T80))
    return new_obj("vault", finish(bm))


def kiosk():
    bm = bmesh.new()
    o = oct_pts(KA); d = oct_pts(DOME_A)
    bot = [bm.verts.new((p.x, p.y, -1.0)) for p in o]
    top = [bm.verts.new((p.x, p.y, KTOP)) for p in o]
    rings = [[bm.verts.new((KC.x + (p.x - KC.x) * math.cos(math.radians(a)), KC.y + (p.y - KC.y) * math.cos(math.radians(a)), KTOP + DOME_H * math.sin(math.radians(a)))) for p in d] for a in (0, 35, 65)]
    apex = bm.verts.new((KC.x, KC.y, KTOP + DOME_H))
    bm.faces.new(list(reversed(bot)))
    for k in range(8):
        j = (k + 1) % 8
        bm.faces.new((bot[k], bot[j], top[j], top[k]))
        bm.faces.new((top[k], top[j], rings[0][j], rings[0][k]))
        for r in range(2):
            bm.faces.new((rings[r][k], rings[r][j], rings[r + 1][j], rings[r + 1][k]))
        bm.faces.new((rings[2][k], rings[2][j], apex))
    return new_obj("kiosk", finish(bm))


def prism(poly2d_fn, z0, z1, name):
    bm = bmesh.new(); pts = poly2d_fn
    b = [bm.verts.new((p.x, p.y, z0)) for p in pts]; t = [bm.verts.new((p.x, p.y, z1)) for p in pts]
    bm.faces.new(list(reversed(b))); bm.faces.new(t)
    for k in range(len(pts)):
        j = (k + 1) % len(pts); bm.faces.new((b[k], b[j], t[j], t[k]))
    return new_obj(name, finish(bm))


def door():
    n = Vector((1, 1)).normalized(); t = Vector((-1, 1)).normalized()
    s0, s1 = KA - WALL - 0.4, KA + 0.6
    prof = [(-DOOR_W / 2, DECK), (DOOR_W / 2, DECK)]
    r = DOOR_W / 2
    for k in range(7):
        a = math.radians(15 * k * 2)  # 0..180 in 6 steps
        prof.append((r * math.cos(a), DOOR_SPRING + r * math.sin(a)))
    prof = prof[:2] + prof[2:]
    bm = bmesh.new()
    def P(s, tt, z):
        q = KC + n * s + t * tt; return bm.verts.new((q.x, q.y, z))
    # profile in (t, z), CCW seen from outside: bottom-left, bottom-right, then arch from right to left
    ring0 = [P(s0, a, z) for a, z in prof]; ring1 = [P(s1, a, z) for a, z in prof]
    bm.faces.new(ring0); bm.faces.new(list(reversed(ring1)))
    m = len(prof)
    for k in range(m):
        j = (k + 1) % m; bm.faces.new((ring0[k], ring1[k], ring1[j], ring0[j]))
    return new_obj("door", finish(bm))


def boolean(target, other, op):
    m = target.modifiers.new("b", "BOOLEAN"); m.operation = op; m.solver = "EXACT"; m.object = other
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(other, do_unlink=True)


def tris(me):
    return sum(len(p.vertices) - 2 for p in me.polygons)


# ---------------------------------------------------------------- build
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
objs = {n: bpy.data.objects[n] for n in ("body", "outline", "tile_collider")}
MW = objs["tile_collider"].matrix_world.copy()
for n in ("body", "outline"):
    assert all(abs(a - b) < 1e-6 for ra, rb in zip(objs[n].matrix_world, MW) for a, b in zip(ra, rb))

bm = bmesh.new(); bm.from_mesh(objs["tile_collider"].data); bm.transform(MW)
work = new_obj("work", bm)
boolean(work, vault(), "UNION")
boolean(work, kiosk(), "UNION")
boolean(work, prism(oct_pts(KA - WALL), DECK, CEIL, "room"), "DIFFERENCE")
boolean(work, door(), "DIFFERENCE")

bm = bmesh.new(); bm.from_mesh(work.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.2), verts=bm.verts, edges=bm.edges)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=bm.faces, quad_method="BEAUTY", ngon_method="BEAUTY")
bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
bm.normal_update()
nonman = sum(1 for e in bm.edges if not e.is_manifold)
print("KIOSK work: verts", len(bm.verts), "faces", len(bm.faces), "non-manifold edges", nonman)
bpy.data.objects.remove(work, do_unlink=True)

# body: every face plane moved SHRINK inward (least squares over the vertex's distinct face normals)
body_bm = bm.copy(); body_bm.normal_update()
moves = []
for v in body_bm.verts:
    ns = []
    for f in v.link_faces:
        if all(f.normal.dot(m) < 0.9999 for m in ns): ns.append(f.normal.copy())
    N = np.array([m[:] for m in ns]); dsp = np.linalg.lstsq(N, -SHRINK * np.ones(len(ns)), rcond=None)[0]
    if np.linalg.norm(dsp) > SHRINK * 4: dsp = dsp / np.linalg.norm(dsp) * SHRINK * 4
    moves.append(Vector(dsp))
for v, d in zip(body_bm.verts, moves): v.co += d

out_bm = bm.copy(); bmesh.ops.reverse_faces(out_bm, faces=out_bm.faces)

INV = MW.inverted()
for name, src in (("tile_collider", bm), ("body", body_bm), ("outline", out_bm)):
    o = objs[name]; old = o.data
    src.transform(INV)
    me = bpy.data.meshes.new(name); src.to_mesh(me); src.free()
    for mat in old.materials: me.materials.append(mat)
    for p in me.polygons: p.use_smooth = False; p.material_index = 0
    o.data = me; bpy.data.meshes.remove(old)

bpy.ops.object.select_all(action="DESELECT")
for o in objs.values(): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=DST, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                          export_normals=True, export_image_format="NONE")
print("KIOSK exported", DST, os.path.getsize(DST), "bytes")

# ---------------------------------------------------------------- verify
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=DST)
names = sorted(o.name for o in bpy.data.objects)
print("KIOSK objects", names, "images", len(bpy.data.images))
col = bpy.data.objects["tile_collider"]
for o in bpy.data.objects:
    ws = [o.matrix_world @ v.co for v in o.data.vertices]
    lo = Vector([min(p[i] for p in ws) for i in range(3)]); hi = Vector([max(p[i] for p in ws) for i in range(3)])
    print("KIOSK", o.name, "tris", tris(o.data), "bounds", tuple(round(c, 3) for c in lo), tuple(round(c, 3) for c in hi),
          "mats", [m.name for m in o.data.materials])
cb = bmesh.new(); cb.from_mesh(col.data); cb.transform(col.matrix_world)
print("KIOSK collider manifold:", all(e.is_manifold for e in cb.edges), "boundary/nm edges", sum(1 for e in cb.edges if not e.is_manifold))
vol = cb.calc_volume(signed=True); print("KIOSK collider signed volume", round(vol, 2))
bad = [v.co for v in cb.verts if v.co.z > DECK + 0.01 and not (v.co.x <= -21.0 - 1e-3 and v.co.y <= -21.0 - 1e-3)]
print("KIOSK collider verts above deck outside kiosk quadrant:", len(bad))
tree = BVHTree.FromBMesh(cb)
# walkway clear: vertical rays down over a grid of the three walkways must land on the deck top
miss = 0
for x in np.arange(-31.5, 0, 0.5):
    for y in np.arange(-31.5, 0, 0.5):
        on_walk = (-21 < x < -11) or (-21 < y < -11 and x > -21)
        if not on_walk: continue
        hit = tree.ray_cast(Vector((x, y, 40)), Vector((0, 0, -1)))
        if hit[0] is None or abs(hit[0].z - DECK) > 1e-3: miss += 1
print("KIOSK walkway samples not hitting clear deck:", miss)
# door: rays from the junction side toward the kiosk centre through the door must reach the far interior wall
n = Vector((1, 1, 0)).normalized(); t = Vector((-1, 1, 0)).normalized()
start = Vector((KC.x, KC.y, 0)) + n * (KA + 1.5)
far = KA + 1.5 + KA - WALL
for tt in (-0.7, 0, 0.7):
    for z in (0.4, 1.5, 2.8, 3.4):
        p = start + t * tt; p.z = z
        h = tree.ray_cast(p, -n)
        print("KIOSK door ray t=%.1f z=%.1f hit dist %s (far wall %.2f)" % (tt, z, round(h[3], 2) if h[0] else None, far))
cb.free()

# ---------------------------------------------------------------- previews
TINT = (0.86, 0.45, 0.3, 1)


def render(glb, path, mode):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=glb)
    mat = bpy.data.materials.new("terracotta"); mat.use_nodes = True
    bsdf = next(nd for nd in mat.node_tree.nodes if nd.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = TINT; bsdf.inputs["Roughness"].default_value = 0.85
    for o in bpy.data.objects:
        if o.name.startswith("tile_collider"): o.hide_render = True
        if o.type == "MESH" and o.name.startswith("body"): o.data.materials.clear(); o.data.materials.append(mat)
    try: sc.render.engine = "BLENDER_EEVEE_NEXT"
    except Exception: sc.render.engine = "BLENDER_EEVEE"
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.62, 0.78, 0.95, 1); bg.inputs[1].default_value = 0.9
    sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 3.2; so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(50), 0, math.radians(35))
    cam = bpy.data.cameras.new("cam"); cam.clip_end = 5000
    co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
    sc.view_settings.view_transform = "Standard"
    if mode == "tq":
        cam.type = "ORTHO"; cam.ortho_scale = 50
        tgt = Vector((-16, -16, -12))
        co.location = tgt + Vector((-120, -260, 200))
        sc.render.resolution_x = 1100; sc.render.resolution_y = 1000
    else:
        cam.type = "PERSP"; cam.lens = 22
        co.location = Vector((-1.0, -13.0, 2.4)); tgt = Vector((-24, -22, 2.4))
        sc.render.resolution_x = 1400; sc.render.resolution_y = 900
    co.rotation_euler = (tgt - co.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("KIOSK saved", path)


render(DST, os.path.join(PREV, "fork-kiosk-tq.png"), "tq")
render(DST, os.path.join(PREV, "fork-kiosk-path.png"), "path")
render(SRC, os.path.join(PREV, "fork-base-tq.png"), "tq")
