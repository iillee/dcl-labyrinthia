import bpy, os, math
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"))
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    mw = o.matrix_world
    pts = [mw @ v.co for v in o.data.vertices]
    sel = [(round(p.z,3), round(math.hypot(p.x,p.y),2)) for p in pts if math.hypot(p.x,p.y) < 6.6 and p.z > -2.2]
    zs = {}
    for z, r in sel: zs.setdefault(z, set()).add(r)
    print("OBJ", o.name, "candidates", len(sel))
    for z in sorted(zs, reverse=True): print("   z", z, "radii", sorted(zs[z]))
    # vertices exactly at rim radius
    print("   max z", round(max(p.z for p in pts),3))
