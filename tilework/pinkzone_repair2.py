import bpy, os, math, bmesh
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
SRC = os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb")
OUT = os.path.join(W, "pinkzone_repair_out"); os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
log = []
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    mw = o.matrix_world; inv = mw.inverted()
    me = o.data
    isbody = o.name.startswith("body")
    topz = 0.192 if isbody else 0.25
    sq = 0; dn = 0
    for v in me.vertices:
        p = mw @ v.co
        if abs(p.y) > 10.7:
            p.y = math.copysign(abs(p.y) + 0.147, p.y); sq += 1
        if p.z < -2.0:
            p.z -= 1.5; dn += 1
        v.co = inv @ p
    me.update()
    top_faces = []
    for f in me.polygons:
        n = (mw.to_3x3() @ f.normal).normalized()
        vs = [(mw @ me.vertices[i].co).z for i in f.vertices]
        if n.z > 0.99 and min(vs) > 0.1: top_faces.append(f.index)
    lifted = set()
    for fi in top_faces:
        for vi in me.polygons[fi].vertices:
            p = mw @ me.vertices[vi].co
            if p.z < 0.18:
                p.z = topz; me.vertices[vi].co = inv @ p; lifted.add(vi)
    # bowl lip: the bowl's own rim ring sits just below the deck on the body mesh; close the rim crack by
    # bringing it up to the flattened deck, which makes a short vertical rim band instead of a slanted one
    lip = 0
    if isbody:
        for v in me.vertices:
            p = mw @ v.co
            if 0.14 < p.z < 0.17 and 5.9 < math.hypot(p.x, p.y) < 6.15:
                p.z = 0.192; v.co = inv @ p; lip += 1
    for fi in top_faces: me.polygons[fi].use_smooth = False
    bm = bmesh.new(); bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    tf = set(top_faces); split = 0
    for e in bm.edges:
        fs = e.link_faces
        if len(fs) == 2 and ((fs[0].index in tf) != (fs[1].index in tf)):
            e.smooth = False; split += 1
    # remove downward-facing sliver lying coplanar on the top
    bad = []
    for f in bm.faces:
        n = (mw.to_3x3() @ f.normal).normalized()
        vs = [(mw @ v.co).z for v in f.verts]
        if isbody and n.z < -0.99 and min(vs) > topz - 0.01 and max(vs) < topz + 0.01:
            bad.append(f)
    nb = len(bad)
    if bad: bmesh.ops.delete(bm, geom=bad, context='FACES_ONLY')
    degen = [f for f in bm.faces if f.calc_area() < 1e-6]
    bm.to_mesh(me); bm.free()
    me.update()
    pts = [mw @ v.co for v in me.vertices]
    log.append("%s: squared %d, lowered %d, top faces %d, top rim lifted %d, bowl lip lifted %d, rim edges split %d, coplanar down faces removed %d, degenerate %d, bounds %s %s, polys %d" % (
        o.name, sq, dn, len(top_faces), len(lifted), lip, split, nb, len(degen),
        [round(min(p[i] for p in pts),3) for i in range(3)], [round(max(p[i] for p in pts),3) for i in range(3)], len(me.polygons)))
bpy.ops.object.select_all(action='SELECT')
dst = os.path.join(OUT, "pinkzone-tile.glb")
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_tangents=True, export_normals=True)
log.append("saved %s %d bytes" % (dst, os.path.getsize(dst)))
open(os.path.join(OUT, "log.txt"), "w").write("\n".join(log))
