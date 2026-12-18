import bpy, os, math, bmesh
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb")
OUT = os.path.join(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework", "pinkzone_repair_out"); os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
log = []
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    mw = o.matrix_world; inv = mw.inverted()
    me = o.data
    sq = 0; dn = 0
    for v in me.vertices:
        p = mw @ v.co
        if abs(p.y) > 10.0:
            p.y = math.copysign(abs(p.y) + 0.147, p.y); sq += 1
        if p.z < -2.0:
            p.z -= 1.5; dn += 1
        v.co = inv @ p
    me.update()
    # top faces: upward and entirely above z=0.1
    top_faces = []
    for f in me.polygons:
        n = (mw.to_3x3() @ f.normal).normalized()
        vs = [(mw @ me.vertices[i].co).z for i in f.vertices]
        if n.z > 0.99 and min(vs) > 0.1: top_faces.append(f.index)
    lifted = set()
    for fi in top_faces:
        f = me.polygons[fi]
        for vi in f.vertices:
            p = mw @ me.vertices[vi].co
            if p.z < 0.18:
                p.z = 0.192 if o.name.startswith("body") else 0.25
                me.vertices[vi].co = inv @ p; lifted.add(vi)
    for fi in top_faces: me.polygons[fi].use_smooth = False
    # split rim edges: edges between a top face and a non-top face
    bm = bmesh.new(); bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    tf = set(top_faces)
    split = 0
    for e in bm.edges:
        fs = e.link_faces
        if len(fs) == 2 and ((fs[0].index in tf) != (fs[1].index in tf)):
            e.smooth = False; split += 1
    # degenerate faces
    degen = [f for f in bm.faces if f.calc_area() < 1e-6]
    bm.to_mesh(me); bm.free()
    me.update()
    pts = [mw @ v.co for v in me.vertices]
    log.append("%s: squared %d verts, lowered %d, top faces %d, rim verts lifted %d, rim edges split %d, degenerate %d, bounds %s %s" % (
        o.name, sq, dn, len(top_faces), len(lifted), split, len(degen),
        [round(min(p[i] for p in pts),3) for i in range(3)], [round(max(p[i] for p in pts),3) for i in range(3)]))
bpy.ops.object.select_all(action='SELECT')
dst = os.path.join(OUT, "pinkzone-tile.glb")
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_tangents=True, export_normals=True)
log.append("saved %s %d bytes" % (dst, os.path.getsize(dst)))
open(os.path.join(OUT, "log.txt"), "w").write("\n".join(log))
