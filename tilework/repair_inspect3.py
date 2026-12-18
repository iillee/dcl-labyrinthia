import bpy, os, math, bmesh
from collections import Counter
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"))
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    mw = o.matrix_world
    me = o.data
    pts = [mw @ v.co for v in me.vertices]
    print("=====", o.name)
    print(" |y| values:", sorted(Counter(round(abs(p.y), 2) for p in pts).items()))
    print(" |x| values:", sorted(Counter(round(abs(p.x), 2) for p in pts).items()))
    # top-facing faces: nz > 0.9
    for f in me.polygons:
        n = (mw.to_3x3() @ f.normal).normalized()
        vs = [mw @ me.vertices[i].co for i in f.vertices]
        if n.z > 0.999 and min(v.z for v in vs) > 0.1:
            print("   flat top face", f.index, "smooth", f.use_smooth, [(round(v.x,2), round(v.y,2), round(v.z,3)) for v in vs], "area", round(f.area,3))
    # vertex normals of top rim vertices
    me.calc_normals_split() if hasattr(me, "calc_normals_split") else None
    cn = me.corner_normals
    seen = set()
    for f in me.polygons:
        for li in f.loop_indices:
            vi = me.loops[li].vertex_index
            p = mw @ me.vertices[vi].co
            if p.z > 0.1 and (vi, f.index) not in seen:
                seen.add((vi, f.index))
                nn = cn[li].vector
                if abs(math.hypot(p.x, p.y) - 6.0) < 0.1 or p.z > 0.18:
                    pass
    # summarize loop normals on top faces
    for f in me.polygons:
        n = (mw.to_3x3() @ f.normal).normalized()
        vs = [mw @ me.vertices[i].co for i in f.vertices]
        if n.z > 0.999 and min(v.z for v in vs) > 0.1:
            print("     loop normals:", [tuple(round(c,3) for c in cn[li].vector) for li in f.loop_indices])
