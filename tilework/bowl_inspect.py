import bpy, os, math, bmesh
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"))
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    mw = o.matrix_world
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me)
    # boundary / non-manifold
    nonman = sum(1 for e in bm.edges if not e.is_manifold)
    bm.free()
    pts = [mw @ v.co for v in me.vertices]
    print("OBJ", o.name, "verts", len(pts), "faces", len(me.polygons), "nonmanifold edges", nonman)
    # vertices within radius 7 of axis, grouped by z (rounded), count
    g = {}
    for p in pts:
        r = math.hypot(p.x, p.y)
        if r < 7.2:
            g.setdefault(round(p.z, 3), []).append(round(r, 2))
    for z in sorted(g, reverse=True):
        rs = sorted(g[z]); print("   z", z, "n", len(rs), "r", rs[0], "..", rs[-1])
    # top-surface vertices: those with z > -1.6 and inside r<7: check radius of rim
    rim = [math.hypot(p.x, p.y) for p in pts if abs(p.z - 0.16) < 0.03 or abs(p.z - 0.25) < 0.03]
    if rim: print("   rim-ish radii", sorted(set(round(r,2) for r in rim)))
