import bpy, os, math
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    return {o.name.split('.')[0]: o for o in bpy.data.objects if o.type == 'MESH'}
for tag, path in (("pink-before", os.path.join(W, "pinkzone_tile_backup", "20261217_092902", "pinkzone-tile.glb")), ("pink-after", os.path.join(W, "pinkzone_repair_out", "pinkzone-tile.glb")), ("neighbour straight", os.path.join(D, "assets", "models", "tiles32_tall", "tile32-straight.glb")), ("neighbour cross", os.path.join(D, "assets", "models", "tiles32_tall", "tile32-cross.glb"))):
    objs = load(path)
    o = objs['outline']; mw = o.matrix_world
    pts = [mw @ v.co for v in o.data.vertices]
    mn = [min(p[i] for p in pts) for i in range(3)]; mx = [max(p[i] for p in pts) for i in range(3)]
    print("==", tag, "outline bounds", [round(v,3) for v in mn], [round(v,3) for v in mx])
    for ax in (0, 1):
        for val in (mn[ax], mx[ax]):
            sel = [p for p in pts if abs(p[ax] - val) < 0.05]
            zs = sorted(set(round(p.z, 3) for p in sel if p.z > -20))
            print("   edge axis", ax, round(val,3), "z", zs)
    b = objs['body']; mw = b.matrix_world
    pts = [mw @ v.co for v in b.data.vertices]
    bowl = [p.z for p in pts if math.hypot(p.x, p.y) < 5.9 and p.z > -2.2]
    under = [p.z for p in pts if math.hypot(p.x, p.y) < 6.6 and -6 < p.z < -2.2]
    if bowl and under: print("   body bowl floor", round(min(bowl),3), "underside top", round(max(under),3), "rim z", sorted(set(round(p.z,3) for p in pts if abs(math.hypot(p.x,p.y)-6.02) < 0.05 and p.z > -0.5)))
    # bowl rim roundness: radii of rim verts
    rimr = [math.hypot(p.x, p.y) for p in pts if p.z > 0.1 and math.hypot(p.x, p.y) < 7]
    if rimr: print("   rim radii min/max", round(min(rimr),3), round(max(rimr),3))
