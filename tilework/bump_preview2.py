
import bpy, os, math, sys
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
i = sys.argv.index('--'); mode = sys.argv[i+1]; variant = sys.argv[i+2]
PINK = (1.0, 0.66, 0.62, 1.0)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "tiles32", "tile32-cross.glb"))
for o in bpy.data.objects:
    if o.parent is None: o.scale = (2, 2, 2)
body = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('body')][0]
print("BODY", body.name, "parent", body.parent.name if body.parent else None, "scale", tuple(body.matrix_world.to_scale()))
m = body.data.materials[0]
nt = m.node_tree; bsdf = nt.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = PINK
bsdf.inputs["Roughness"].default_value = 0.7
if mode == 'bump':
    img = bpy.data.images.load(os.path.join(D, "assets", "textures", "masonry_bump_%s.png" % variant)); img.colorspace_settings.name = 'Non-Color'
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img; t.extension = 'REPEAT'
    nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = 1.0
    nt.links.new(t.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
sc.render.engine = 'CYCLES'; sc.cycles.samples = 64; sc.cycles.use_denoising = True
sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
bg = sc.world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.3, 0.3, 0.5, 1); bg.inputs[1].default_value = 0.5
sun = bpy.data.lights.new("sun", 'SUN'); sun.energy = 5; sun.angle = math.radians(0.5)
so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so)
# light coming from the +X side, low, raking across the +X face of the pier (pier centre at DCL (16,16) -> Blender (-16,-16))
so.rotation_euler = (math.radians(80), 0, math.radians(-80))
cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
cam.lens = 45; cam.clip_end = 3000
tgt = Vector((-6, -16, -10)); co.location = Vector((30, -34, -24))
co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x = 1200; sc.render.resolution_y = 900
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = os.path.join(D, "docs", "bump2-%s-%s.png" % (mode, variant))
bpy.ops.render.render(write_still=True)
print("Saved", sc.render.filepath)
