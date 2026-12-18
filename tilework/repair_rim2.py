import bpy, os, math, bmesh
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
for tag, path in (("before", os.path.join(W, "pinkzone_tile_backup", "20261217_092902", "pinkzone-tile.glb")), ("after", os.path.join(W, "pinkzone_repair_out", "pinkzone-tile.glb")), ("tall", os.path.join(W, "pinkzone_tall_out", "pinkzone-tile.glb")), ("neighbour", os.path.join(D, "assets", "models", "tiles32_tall", "tile32-straight.glb"))):
    load(path)
    for o in [o for o in bpy.data.objects if o.type=='MESH']:
        mw = o.matrix_world; me = o.data
        pts = [mw @ v.co for v in me.vertices]
        # rim band vertices: radius 6.0-6.3
        band = sorted(set(round(p.z,3) for p in pts if 5.9 < math.hypot(p.x,p.y) < 6.3 and p.z > -0.5))
        # bowl wall profile near rim: list (r, z) for z between -0.5 and 0.25
        prof = sorted(set((round(math.hypot(p.x,p.y),2), round(p.z,3)) for p in pts if p.z > -1.0 and math.hypot(p.x,p.y) > 4))
        print("==", tag, o.name, "mw scale", [round(mw[i][i],4) for i in range(3)], "rim band z", band)
        print("   profile", prof[:40])
        f = me.polygons[53] if len(me.polygons) > 53 else None
        if f: print("   face53 n.z", round((mw.to_3x3() @ f.normal).normalized().z,2), "verts", [tuple(round(c,2) for c in (mw @ me.vertices[i].co)) for i in f.vertices])
