import bpy, os, math, bmesh
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(W, "pinkzone_repair_out", "pinkzone-tile.glb"))
b = [o for o in bpy.data.objects if o.type=='MESH' and o.name.startswith('body')][0]
mw = b.matrix_world; me = b.data
bm = bmesh.new(); bm.from_mesh(me)
# top faces
top = set()
for f in me.polygons:
    n = (mw.to_3x3() @ f.normal).normalized()
    if n.z > 0.99 and min((mw @ me.vertices[i].co).z for i in f.vertices) > 0.1: top.add(f.index)
rim = [v for v in bm.verts if abs(math.hypot((mw @ v.co).x, (mw @ v.co).y) - 6.02) < 0.05 and (mw @ v.co).z > 0.1]
print("rim verts", len(rim))
for v in rim:
    p = mw @ v.co
    fl = [(f.index, f.index in top, round(f.calc_area(),2)) for f in v.link_faces]
    print("  v", v.index, "xyz", round(p.x,2), round(p.y,2), round(p.z,3), "faces", fl, "boundary edges", sum(1 for e in v.link_edges if e.is_boundary))
# boundary edges overall
print("boundary edges", sum(1 for e in bm.edges if e.is_boundary), "nonmanifold", sum(1 for e in bm.edges if not e.is_manifold))
