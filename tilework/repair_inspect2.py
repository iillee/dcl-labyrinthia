import bpy, os, math, bmesh
from collections import Counter
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"))
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    mw = o.matrix_world
    me = o.data
    print("=====", o.name)
    # z histogram
    zs = Counter(round((mw @ v.co).z, 2) for v in me.vertices)
    print(" z histogram:", sorted(zs.items(), reverse=True)[:40])
    # vertical extent of side walls: faces with horizontal normal, their z ranges, grouped by which side
    # top region faces: any face with a vertex above -1.0
    rows = []
    for f in me.polygons:
        vs = [mw @ me.vertices[i].co for i in f.vertices]
        if max(v.z for v in vs) < -1.0: continue
        n = (mw.to_3x3() @ f.normal).normalized()
        rows.append((f.index, tuple(round(c,2) for c in n), round(f.area,3), [(round(v.x,2), round(v.y,2), round(v.z,3)) for v in vs], f.use_smooth))
    print(" faces touching z > -1.0:", len(rows))
    for r_ in rows: print("   ", r_)
