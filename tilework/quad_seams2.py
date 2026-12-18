import bpy, os, bmesh, math
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
SRC = os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb")
OUT = os.path.join(W, "pinkzone_quad_out"); os.makedirs(OUT, exist_ok=True)
HW = 0.0533
EPS = 0.003
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
objs = {o.name.split('.')[0]: o for o in bpy.data.objects if o.type == 'MESH'}
body = objs['body']; outline = objs['outline']
log = []
omat = [s.material for s in outline.material_slots if s.material][0]

bm = bmesh.new(); bm.from_mesh(body.data); bm.transform(body.matrix_world); bm.normal_update()
top = [f for f in bm.faces if f.normal.z > 0.3 and min(v.co.z for v in f.verts) > -1.0]
log.append("top faces %d" % len(top))

def profile(axis):
    # points where top faces cross the plane axis=0 (axis 0: x=0, runs along y; axis 1: y=0, runs along x)
    pts = []
    for f in top:
        vs = [v.co for v in f.verts]
        n = len(vs)
        for i in range(n):
            a = vs[i]; b = vs[(i + 1) % n]
            da = a[axis]; db = b[axis]
            if abs(da) < 1e-5: pts.append((a.copy(), f.normal.copy()))
            elif (da < 0) != (db < 0):
                t = da / (da - db)
                pts.append((a + (b - a) * t, f.normal.copy()))
    u = 1 - axis
    pts.sort(key=lambda pn: pn[0][u])
    # merge coincident
    merged = []
    for p, n in pts:
        if merged and abs(merged[-1][0][u] - p[u]) < 1e-3 and abs(merged[-1][0].z - p.z) < 1e-3:
            merged[-1][1].append(n)
        else:
            merged.append([p, [n]])
    out = []
    for p, ns in merged:
        nn = sum(ns, Vector((0, 0, 0)))
        out.append((p, nn.normalized() if nn.length > 0 else Vector((0, 0, 1))))
    return out

strips = []
for axis in (0, 1):
    pr = profile(axis)
    pts = [p for p, n in pr]; nrms = [n for p, n in pr]
    u = 1 - axis
    log.append("axis %d: pts %d, from %.3f to %.3f, z %.3f..%.3f" % (axis, len(pts), pts[0][u], pts[-1][u], min(p.z for p in pts), max(p.z for p in pts)))
    log.append("   " + " ".join("(%.2f,%.3f)" % (p[u], p.z) for p in pts))
    for end in (0, -1):
        p = pts[end].copy()
        p[u] = math.copysign(11.0, p[u])
        if end == 0: pts.insert(0, p); nrms.insert(0, nrms[0].copy())
        else: pts.append(p); nrms.append(nrms[-1].copy())
    strips.append((axis, pts, nrms))

me = bpy.data.meshes.new("quad_seams")
verts = []; faces = []
for axis, pts, nrms in strips:
    base = len(verts)
    for p, n in zip(pts, nrms):
        c = p + n * EPS
        off = Vector((HW, 0, 0)) if axis == 0 else Vector((0, HW, 0))
        verts.append(c - off); verts.append(c + off)
    for i in range(len(pts) - 1):
        a = base + 2 * i
        faces.append((a, a + 1, a + 3, a + 2))
me.from_pydata([tuple(v) for v in verts], [], faces)
me.update()
sb = bmesh.new(); sb.from_mesh(me)
for f in sb.faces:
    if f.normal.z < 0: f.normal_flip()
sb.to_mesh(me); sb.free()
for p in me.polygons: p.use_smooth = False
seam = bpy.data.objects.new("quad_seams", me)
bpy.context.scene.collection.objects.link(seam)
me.materials.append(omat)
bpy.ops.object.select_all(action='DESELECT')
outline.select_set(True); seam.select_set(True)
bpy.context.view_layer.objects.active = outline
bpy.ops.object.join()
log.append("outline after join: polys %d, mats %s" % (len(outline.data.polygons), [s.material.name for s in outline.material_slots]))
names = sorted(o.name for o in bpy.data.objects if o.type == 'MESH')
log.append("meshes " + str(names))
bpy.ops.object.select_all(action='SELECT')
dst = os.path.join(OUT, "pinkzone-tile.glb")
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_tangents=True, export_normals=True)
log.append("saved %d bytes" % os.path.getsize(dst))
open(os.path.join(OUT, "log.txt"), "w").write("\n".join(log))
