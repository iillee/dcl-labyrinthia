import bpy, os, math, bmesh
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"))
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    mw = o.matrix_world
    me = o.data
    pts = [mw @ v.co for v in me.vertices]
    print("OBJ", o.name, "bounds", [round(min(p[i] for p in pts),3) for i in range(3)], [round(max(p[i] for p in pts),3) for i in range(3)], "custom normals", me.has_custom_normals)
    top = max(p.z for p in pts)
    # faces that are near horizontal and high: top faces
    ups = []
    for f in me.polygons:
        n = (mw.to_3x3() @ f.normal).normalized()
        c = mw @ f.center
        if n.z > 0.99 and c.z > top - 0.3:
            vs = [mw @ me.vertices[i].co for i in f.vertices]
            ups.append((f.index, round(f.area, 4), len(f.vertices), [(round(v.x,2), round(v.y,2), round(v.z,3)) for v in vs], f.use_smooth))
    print("  top faces", len(ups))
    for u in sorted(ups, key=lambda u: u[1]):
        print("   ", u)
    # distinct y coords of outer boundary vertices (|y| near max) and x
    ys = sorted(set(round(p.y, 3) for p in pts)); xs = sorted(set(round(p.x, 3) for p in pts))
    print("  y extremes", ys[:3], ys[-3:], "x extremes", xs[:3], xs[-3:])
