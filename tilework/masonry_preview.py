
import bpy, os, math, sys
from mathutils import Vector
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
OUT = os.path.join(ROOT, "tilework", "masonry_out")
i = sys.argv.index('--'); mode = sys.argv[i+1]; shot = sys.argv[i+2]; dst = sys.argv[i+3]
PINK = (1.0, 0.66, 0.62, 1.0)
S = 10.767
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
root = bpy.data.objects.new("root", None); sc.collection.objects.link(root); root.scale = (2, 2, 2)
layout = [("straight", 64, 0), ("straight", 32, 0), ("ramp", 0, 0), ("straight", -32, S), ("cross", -64, S), ("straight", -96, S), ("ramp", -128, S), ("straight", -160, 2*S), ("turn", -192, 2*S)]
if shot == "wide":
    layout += [("straight", 96, 0), ("straight", 128, 0)]
for t, dy, dz in layout:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, "tile32-%s.glb" % t))
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.name.startswith("tile_collider"): o.hide_render = True
        if o.parent is None:
            o.location.y += dy; o.location.z += dz; o.parent = root
        if o.name.startswith("body") and mode != "off":
            m = o.data.materials[0].copy(); o.data.materials[0] = m; nt = m.node_tree; bsdf = nt.nodes["Principled BSDF"]
            img = bpy.data.images.load(os.path.join(OUT, "tile32-%s-%s.png" % (t, mode)), check_existing=True)
            tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = img; tx.extension = 'EXTEND'
            mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1.0
            nt.links.new(tx.outputs["Color"], mix.inputs[6]); mix.inputs[7].default_value = PINK
            nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"]); bsdf.inputs["Roughness"].default_value = 0.85
        elif o.name.startswith("body"):
            o.data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = PINK
bpy.context.view_layer.update()
try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception: sc.render.engine = 'BLENDER_EEVEE'
for m in bpy.data.materials:
    if m.name.startswith('Outline'): m.use_backface_culling = True
sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
bg = sc.world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.55, 0.65, 0.85, 1); bg.inputs[1].default_value = 0.9
sun = bpy.data.lights.new("sun", 'SUN'); sun.energy = 3.5; sun.angle = math.radians(2)
so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(50), 0, math.radians(125))
cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
cam.clip_end = 5000
if shot == "close":
    cam.lens = 30; co.location = Vector((45, 30, -20)); tgt = Vector((-30, -40, -5))
elif shot == "arch":
    cam.lens = 35; co.location = Vector((25, -50, -45)); tgt = Vector((-22, -64, -20))
else:
    cam.lens = 30; co.location = Vector((230, 120, 10)); tgt = Vector((-32, -80, -40))
co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x = 1400; sc.render.resolution_y = 900
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = dst
bpy.ops.render.render(write_still=True)
