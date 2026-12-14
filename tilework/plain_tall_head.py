import bpy, os, math
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
for d in ("tiles32", "tiles32_tall"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "assets", "models", d, "tile32-straight.glb"))
    o = bpy.data.objects["tile_collider"]; mw = o.matrix_world
    vs = [mw @ v.co for v in o.data.vertices]
    # arch centred near y = 0 or -32, axis y; crown = highest vertex near the arch centre plane within the opening width
    top = max(v.z for v in vs)
    crown = max(v.z for v in vs if min(abs(v.y), abs(v.y + 32)) < 0.3 and abs(v.x + 16) < 3 or True)
    # lowest point of the deck slab: min z of vertices at top? body deck underside
    b = bpy.data.objects["body"]; bv = [b.matrix_world @ v.co for v in b.data.vertices]
    print(d, "collider top", round(top, 3), "soffit crown z", round(crown, 3), "body z range", round(min(v.z for v in bv), 3), round(max(v.z for v in bv), 3))
    zs = sorted(set(round(v.z, 3) for v in vs), reverse=True)[:12]; print("  collider z levels", zs)
