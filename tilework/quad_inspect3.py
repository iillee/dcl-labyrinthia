import bpy, os, bmesh
from collections import defaultdict
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
for path in (os.path.join(D, "assets", "models", "tiles32_tall", "tile32-straight.glb"), os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb")):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    objs = {o.name.split('.')[0]: o for o in bpy.data.objects if o.type == 'MESH'}
    print("=====", os.path.basename(path))
    for nm in ("body", "outline"):
        ob = objs[nm]; mw = ob.matrix_world
        groups = defaultdict(list)
        for v in ob.data.vertices:
            p = mw @ v.co
            groups[tuple(round(c, 3) for c in p)].append(v.index)
        multi = {k: v for k, v in groups.items() if len(v) > 1}
        print("  ", nm, "unique positions", len(groups), "positions with duplicates", len(multi), "max dup", max((len(v) for v in multi.values()), default=0))
        # sample a top corner
        top = sorted(groups.items(), key=lambda kv: -kv[0][2])[:6]
        for k, v in top: print("     top pos", k, "count", len(v))
    b = objs['body']; o = objs['outline']
    bp = set(tuple(round(c, 3) for c in (b.matrix_world @ v.co)) for v in b.data.vertices)
    op = [tuple(round(c, 3) for c in (o.matrix_world @ v.co)) for v in o.data.vertices]
    same = sum(1 for p in op if p in bp)
    print("   outline positions coinciding with body positions", same, "of", len(set(op)))
    # outline top faces: list z and normal
    mw = o.matrix_world
    for f in o.data.polygons:
        vs = [mw @ o.data.vertices[i].co for i in f.vertices]
        if min(v.z for v in vs) > 0.2:
            n = (mw.to_3x3() @ f.normal).normalized()
            if abs(n.z) > 0.9:
                xs = [round(v.x, 3) for v in vs]; ys = [round(v.y, 3) for v in vs]
                print("   outline top face", f.index, "n", tuple(round(c,2) for c in n), "x", min(xs), max(xs), "y", min(ys), max(ys), "nv", len(vs))
