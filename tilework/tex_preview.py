
import bpy, os, math, sys
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
mode = sys.argv[sys.argv.index('--')+1]   # fixed | off | clamp
PINK = (1.0, 0.66, 0.62, 1.0)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "tiles32", "tile32-cross.glb"))
for o in bpy.data.objects:
    if o not in before and o.parent is None:
        o.scale = (2, 2, 2); o.location = (0, 0, 0)
for m in bpy.data.materials:
    if not m.name.startswith("Masonry") or not m.use_nodes: continue
    nt = m.node_tree; bsdf = nt.nodes["Principled BSDF"]
    mix = next(n for n in nt.nodes if n.bl_idname == 'ShaderNodeMix'); tex = next(n for n in nt.nodes if n.bl_idname == 'ShaderNodeTexImage')
    mix.inputs[7].default_value = PINK
    if mode == 'off':
        for l in list(nt.links):
            if l.to_socket == bsdf.inputs["Base Color"] or l.to_node == mix: nt.links.remove(l)
        bsdf.inputs["Base Color"].default_value = PINK
    if mode == 'clamp': tex.extension = 'EXTEND'
try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception: sc.render.engine = 'BLENDER_EEVEE'
sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
bg = sc.world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.5, 0.45, 0.75, 1); bg.inputs[1].default_value = 0.9
sun = bpy.data.lights.new("sun", 'SUN'); sun.energy = 3.0; so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(55), 0, math.radians(35))
cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
cam.lens = 24; cam.clip_end = 3000
# glTF import is Y-up -> Blender Z-up; pier runs down from z=0 to about -320 (2x). Stand 120 m out, 150 m below deck, look up the pier.
tgt = Vector((0, 0, -140)); co.location = Vector((90, -110, -230))
co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x = 900; sc.render.resolution_y = 1100
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = os.path.join(D, "docs", "texture-%s.png" % mode)
bpy.ops.render.render(write_still=True)
print("Saved", sc.render.filepath)
