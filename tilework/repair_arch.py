import bpy, os, math
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
for tag, path in (("after", os.path.join(W, "pinkzone_repair_out", "pinkzone-tile.glb")), ("before", os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb")), ("neighbour", os.path.join(D, "assets", "models", "tiles32_tall", "tile32-straight.glb"))):
    load(path)
    o = [o for o in bpy.data.objects if o.type=='MESH' and o.name.startswith('outline')][0]
    mw = o.matrix_world; pts = [mw @ v.co for v in o.data.vertices]
    mn = [min(p[i] for p in pts) for i in range(3)]; mx = [max(p[i] for p in pts) for i in range(3)]
    print("==", tag)
    for ax in (0, 1):
        if tag == "neighbour": edges = [mn[0], mx[0]] if ax == 0 else []
        else: edges = [mn[ax], mx[ax]]
        for val in edges[:1]:
            sel = [p for p in pts if abs(p[ax] - val) < 0.05]
            h = 1 - ax
            rows = sorted(set((round(p[h], 2), round(p.z, 3)) for p in sel if p.z > -30))
            # group by horizontal coordinate
            cols = {}
            for a, z in rows: cols.setdefault(a, []).append(z)
            print("  edge", ax, round(val,3), " ".join("%s:%s" % (a, ",".join(str(z) for z in zs)) for a, zs in sorted(cols.items())))
