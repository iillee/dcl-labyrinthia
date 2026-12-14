
import bpy, os, math, sys
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
i = sys.argv.index('--')
mode = sys.argv[i+1]   # bump | flat
variant = sys.argv[i+2] if len(sys.argv) > i+2 else 'light'
PINK = (1.0, 0.66, 0.62, 1.0)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "tiles32", "tile32-cross.glb"))
for o in bpy.data.objects:
    if o not in before and o.parent is None: o.scale = (2, 2, 2)
for m in bpy.data.materials:
    if not m.name.startswith("Masonry") or not m.use_nodes: continue
    nt = m.node_tree; bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = PINK
    bsdf.inputs["Roughness"].default_value = 0.85
    if mode == 'bump':
        img = bpy.data.images.load(os.path.join(D, "assets", "textures", "masonry_bump_%s.png" % variant))
        img.colorspace_settings.name = 'Non-Color'
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = img; t.extension = 'REPEAT'
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(t.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception: sc.render.engine = 'BLENDER_EEVEE'
sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
bg = sc.world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.25, 0.25, 0.42, 1); bg.inputs[1].default_value = 0.8
sun = bpy.data.lights.new("sun", 'SUN'); sun.energy = 6.0; sun.angle = math.radians(1)
so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(78), 0, math.radians(25))
cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
cam.lens = 35; cam.clip_end = 3000
tgt = Vector((-20, -32, -8)); co.location = Vector((26, -46, -34)); cam.lens = 42
co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x = 1200; sc.render.resolution_y = 900
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = os.path.join(D, "docs", "bump-%s%s.png" % (mode, "" if variant == 'light' or mode == 'flat' else "-" + variant))
bpy.ops.render.render(write_still=True)
print("Saved", sc.render.filepath)
