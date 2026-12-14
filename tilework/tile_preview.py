
import bpy, os, math
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
for i, (n, x) in enumerate([("cross", 0), ("ramp", 80), ("turn", 160)]):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "tiles32", "tile32-%s.glb" % n))
    for o in bpy.data.objects:
        if o not in before and o.parent is None:
            o.scale = (2, 2, 2); o.location = (x - 32 + 32, 0, 0)
try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception: sc.render.engine = 'BLENDER_EEVEE'
sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.45, 0.65, 1.0, 1); sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
sun = bpy.data.lights.new("sun", 'SUN'); sun.energy = 3.5; so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(50), 0, math.radians(30))
cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
cam.lens = 35; cam.clip_end = 3000
tgt = Vector((50, -32, -25)); co.location = tgt + Vector((60, -150, 70))
co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x = 1400; sc.render.resolution_y = 900
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = os.path.join(D, "docs", "tile-material-preview.png")
bpy.ops.render.render(write_still=True)
print("Saved tile preview")
