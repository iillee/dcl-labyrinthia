import bpy, os, bmesh, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
for path in (os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"), os.path.join(D, "assets", "models", "tiles32_tall", "tile32-straight.glb"), os.path.join(D, "assets", "models", "tiles32_tall", "tile32-cross.glb")):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    objs = {o.name.split('.')[0]: o for o in bpy.data.objects if o.type == 'MESH'}
    b = objs['body']; o = objs['outline']
    print("=====", os.path.basename(path))
    for nm, ob in (("body", b), ("outline", o)):
        mw = ob.matrix_world
        bm = bmesh.new(); bm.from_mesh(ob.data)
        # signed volume
        vol = bm.calc_volume(signed=True)
        islands = 0
        seen = set()
        for v in bm.verts:
            if v.index in seen: continue
            islands += 1; stack = [v]; seen.add(v.index)
            while stack:
                x = stack.pop()
                for e in x.link_edges:
                    y = e.other_vert(x)
                    if y.index not in seen: seen.add(y.index); stack.append(y)
        bnd = sum(1 for e in bm.edges if e.is_boundary)
        print("  ", nm, "signed vol", round(vol,2), "islands", islands, "boundary edges", bnd, "verts", len(bm.verts))
        bm.free()
    # distance of outline verts from body surface, and direction
    bm = bmesh.new(); bm.from_mesh(b.data); bm.transform(b.matrix_world)
    bvh = BVHTree.FromBMesh(bm)
    ds = []
    for v in o.data.vertices:
        p = o.matrix_world @ v.co
        loc, nrm, idx, dist = bvh.find_nearest(p)
        if loc is not None: ds.append((round(dist, 4), round((p - loc).dot(nrm), 4)))
    from collections import Counter
    print("   outline->body nearest dist counts", Counter(d for d, s in ds).most_common(6))
    print("   signed along body normal counts", Counter(s for d, s in ds).most_common(6))
    # top: outline top faces z and body top z
    bm.free()
