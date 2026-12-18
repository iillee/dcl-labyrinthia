import bpy, os, sys
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
for n in sys.argv[sys.argv.index("--") + 1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "assets", "models", "tiles32_tall", "tile32-%s.glb" % n))
    o = bpy.data.objects["tile_collider"]
    mw = o.matrix_world
    print("TILE", n)
    zs = sorted({round((mw @ v.co).z, 2) for v in o.data.vertices})
    print("Z levels", zs)
    for f in o.data.polygons:
        c = mw @ f.center
        if c.z > -40:
            nn = f.normal
            print("F", tuple(round(v, 2) for v in c), "n", tuple(round(v, 2) for v in nn), "verts", len(f.vertices))
    ob = bpy.data.objects["outline"]
    print("outline mat", [(m.name, m.use_backface_culling, m.blend_method) for m in ob.data.materials])
    print("outline first normal vs collider", ob.data.polygons[0].normal[:], o.data.polygons[0].normal[:])
