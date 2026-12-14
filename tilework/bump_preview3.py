
import bpy, os, math, sys
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
i = sys.argv.index('--'); mode = sys.argv[i+1]; variant = sys.argv[i+2]
PINK = (1.0, 0.66, 0.62, 1.0)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "tiles32", "tile32-cross.glb"))
for o in bpy.data.objects:
    if o.parent is None and o.type in ('MESH', 'EMPTY'): o.scale = (2, 2, 2)
bpy.context.view_layer.update()
body = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('body')][0]
print("BODY scale", tuple(body.matrix_world.to_scale()), [tuple(round(c, 1) for c in (body.matrix_world @ Vector(b))) for b in body.bound_box][:2])
m = body.data.materials[0]
nt = m.node_tree; bsdf = nt.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = PINK
bsdf.inputs["Roughness"].default_value = 0.7
if mode == 'bump':
    img = bpy.data.images.load(os.path.join(D, "assets", "textures", "masonry_bump_%s.png" % variant)); img.colorspace_settings.name = 'Non-Color'
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img; t.extension = 'REPEAT'
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(t.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"]); nm.inputs["Strength"].default_value = float(sys.argv[i+3]) if len(sys.argv) > i+3 else 1.0
try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception: sc.render.engine = 'BLENDER_EEVEE'
sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
bg = sc.world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.25, 0.25, 0.42, 1); bg.inputs[1].default_value = 0.7
sun = bpy.data.lights.new("sun", 'SUN'); sun.energy = 6; sun.angle = math.radians(0.5)
so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so)
# raking light across the +X pier face (light travels toward -X and slightly down)
so.rotation_euler = (math.radians(82), 0, math.radians(-90))
cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
cam.lens = 40; cam.clip_end = 3000
tgt = Vector((-24, -32, -90)); co.location = Vector((26, -62, -125)); cam.lens = 35
co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x = 1200; sc.render.resolution_y = 900
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = os.path.join(D, "docs", "bump3b-%s-%s.png" % (mode, variant))
print("UV", [u.name for u in body.data.uv_layers], "links", [(l.from_node.bl_idname, l.to_socket.name) for l in nt.links])
bpy.ops.render.render(write_still=True)
print("Saved", sc.render.filepath)
