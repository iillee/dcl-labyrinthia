
import bpy, os, math, sys
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "tiles32", "tile32-cross.glb"))
for o in bpy.data.objects:
    if o.parent is None and o.type in ('MESH', 'EMPTY'): o.scale = (2, 2, 2)
body = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('body')][0]
m = body.data.materials[0]; nt = m.node_tree; bsdf = nt.nodes["Principled BSDF"]
img = bpy.data.images.load(os.path.join(D, "assets", "textures", "masonry.png"))
t = nt.nodes.new("ShaderNodeTexImage"); t.image = img; t.extension = 'REPEAT'
nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception: sc.render.engine = 'BLENDER_EEVEE'
sun = bpy.data.lights.new("sun", 'SUN'); sun.energy = 3; so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(50), 0, math.radians(-60))
sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
cam.lens = 35; cam.clip_end = 3000
tgt = Vector((-24, -32, -90)); co.location = Vector((26, -62, -125))
co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x = 1200; sc.render.resolution_y = 900
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = os.path.join(D, "docs", "uv-view.png")
bpy.ops.render.render(write_still=True)
