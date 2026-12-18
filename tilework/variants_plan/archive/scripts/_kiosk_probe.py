import bpy, os
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "assets", "models", "tiles32_tall", "tile32-fork.glb"))
for o in bpy.data.objects:
    print("OBJ", o.name, o.type, tuple(o.location), tuple(o.rotation_euler), tuple(o.rotation_quaternion), tuple(o.scale), o.parent.name if o.parent else None,
          len(o.data.polygons) if o.type == "MESH" else "", [m.name for m in o.data.materials] if o.type == "MESH" else "")
o = bpy.data.objects["tile_collider"]; mw = o.matrix_world
pts = sorted({(round((mw @ v.co).y, 3), round((mw @ v.co).z, 3)) for v in o.data.vertices if abs((mw @ v.co).x + 21) < 0.01 and (mw @ v.co).y < -20.9})
print("PROFILE x=-21 (y,z)", pts)
pts = sorted({(round((mw @ v.co).x, 3), round((mw @ v.co).z, 3)) for v in o.data.vertices if abs((mw @ v.co).y + 21) < 0.01})
print("PROFILE y=-21 (x,z)", pts)
for n in ("body", "outline"):
    b = bpy.data.objects[n]; zs = [(b.matrix_world @ v.co) for v in b.data.vertices]
    print(n, "verts", len(zs), "maxz", max(p.z for p in zs), "minx", min(p.x for p in zs), "maxx", max(p.x for p in zs))
    print(n, "mat", [(m.name, m.use_backface_culling, m.blend_method) for m in b.data.materials])
