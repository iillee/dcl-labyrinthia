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
log.append("outline material %s" % omat.name)

def top_faces(ob):
    mw = ob.matrix_world; me = ob.data
    fs = []
    for f in me.polygons:
        n = (mw.to_3x3() @ f.normal).normalized()
        vs = [mw @ me.vertices[i].co for i in f.vertices]
        if n.z > 0.3 and min(v.z for v in vs) > -1.0:
            fs.append(f.index)
    return fs

def chains_for(axis):
    # axis 0: cut plane x=0, chain runs along y; axis 1: cut plane y=0, chain runs along x
    bm = bmesh.new(); bm.from_mesh(body.data); bm.transform(body.matrix_world)
    tf = set(top_faces(body))
    bm.faces.ensure_lookup_table()
    geom = [f for f in bm.faces if f.index in tf]
    geom += list({e for f in geom for e in f.edges})
    geom += list({v for f in geom for v in f.verts})
    co = Vector((0, 0, 0)); no = Vector((1, 0, 0)) if axis == 0 else Vector((0, 1, 0))
    res = bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=co, plane_no=no)
    cut_edges = [g for g in res['geom_cut'] if isinstance(g, bmesh.types.BMEdge)]
    # weld by position: the mesh is split into islands
    key = lambda v: tuple(round(c, 4) for c in v.co)
    adj = {}
    pos = {}
    for e in cut_edges:
        ka, kb = key(e.verts[0]), key(e.verts[1])
        if ka == kb: continue
        pos[ka] = e.verts[0].co.copy(); pos[kb] = e.verts[1].co.copy()
        adj.setdefault(ka, set()).add(kb); adj.setdefault(kb, set()).add(ka)
    ends = [k for k in adj if len(adj[k]) == 1]
    start = min(ends, key=lambda k: k[1 - axis])
    chain = [start]; prev = None; cur = start
    while True:
        nxt = [k for k in adj[cur] if k != prev]
        if not nxt: break
        prev, cur = cur, nxt[0]; chain.append(cur)
        if len(chain) > 10000: break
    nrmap = {}
    for f in bm.faces:
        if f.normal.z <= 0.3: continue
        for v in f.verts:
            nrmap.setdefault(key(v), []).append(f.normal.copy())
    pts = [pos[k].copy() for k in chain]
    # normals from linked top faces
    nrms = []
    for k in chain:
        ns = nrmap.get(k, [])
        n = sum(ns, Vector((0, 0, 0)))
        nrms.append(n.normalized() if n.length > 0 else Vector((0, 0, 1)))
    bm.free()
    return pts, nrms, len(ends)

strips = []
for axis in (0, 1):
    pts, nrms, nends = chains_for(axis)
    log.append("axis %d: chain pts %d, ends %d, from %.3f to %.3f, z %.3f..%.3f" % (axis, len(pts), nends, pts[0][1-axis], pts[-1][1-axis], min(p.z for p in pts), max(p.z for p in pts)))
    # extend ends to the outline edge +-11
    for end in (0, -1):
        p = pts[end].copy()
        p[1-axis] = math.copysign(11.0, p[1-axis])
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
        # keep width horizontal; vertical offset already by normal
        verts.append(c - off); verts.append(c + off)
    for i in range(len(pts) - 1):
        a = base + 2*i
        faces.append((a, a+1, a+3, a+2))
me.from_pydata([tuple(v) for v in verts], [], faces)
me.update()
# orient faces upward
bm = bmesh.new(); bm.from_mesh(me)
for f in bm.faces:
    if f.normal.z < 0: f.normal_flip()
bm.to_mesh(me); bm.free()
for p in me.polygons: p.use_smooth = False
seam = bpy.data.objects.new("quad_seams", me)
bpy.context.scene.collection.objects.link(seam)
me.materials.append(omat)
# join into outline
bpy.ops.object.select_all(action='DESELECT')
outline.select_set(True); seam.select_set(True)
bpy.context.view_layer.objects.active = outline
bpy.ops.object.join()
log.append("outline after join: polys %d, mats %s" % (len(outline.data.polygons), [s.material.name for s in outline.material_slots]))
bpy.ops.object.select_all(action='SELECT')
dst = os.path.join(OUT, "pinkzone-tile.glb")
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_tangents=True, export_normals=True)
log.append("saved %d bytes" % os.path.getsize(dst))
open(os.path.join(OUT, "log.txt"), "w").write("\n".join(log))
print("\n".join(log))
