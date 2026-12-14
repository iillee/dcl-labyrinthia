
import bpy, os, math, sys
from mathutils import Vector
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
i = sys.argv.index('--'); glb = sys.argv[i+1]; shot = sys.argv[i+2]; dst = sys.argv[i+3]; tex = sys.argv[i+4] if len(sys.argv) > i+4 else ""
PINK = (1.0, 0.66, 0.62, 1.0)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
root = bpy.data.objects.new("root", None); sc.collection.objects.link(root); root.scale = (2, 2, 2)
dys = [0] if (shot.startswith("solo") or shot[0] == "z") else ([0, 32] if shot in ("front", "tq", "close", "tall", "below") else [-64, -32, 0, 32, 64])
for dy in dys:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb)
    for o in [o for o in bpy.data.objects if o not in before]:
        if o.name.startswith("tile_collider"): o.hide_render = True
        if o.parent is None: o.location.y += dy; o.parent = root
        if o.name.startswith("body"):
            m = o.data.materials[0]; b = m.node_tree.nodes["Principled BSDF"]
            for l in list(m.node_tree.links):
                if l.to_socket == b.inputs["Base Color"]: m.node_tree.links.remove(l)
            b.inputs["Base Color"].default_value = PINK; b.inputs["Roughness"].default_value = 0.85
            if tex:
                nt = m.node_tree
                ti = nt.nodes.new("ShaderNodeTexImage"); ti.image = bpy.data.images.load(tex, check_existing=True); ti.extension = 'REPEAT'
                mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1.0
                nt.links.new(ti.outputs["Color"], mx.inputs[6]); mx.inputs[7].default_value = PINK
                nt.links.new(mx.outputs[2], b.inputs["Base Color"])
if shot == "tall":
    bpy.ops.mesh.primitive_plane_add(size=3000, location=(0, 0, -162))
    gm = bpy.data.materials.new("ground"); gm.use_nodes = True; gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.42, 0.48, 0.36, 1); bpy.context.object.data.materials.append(gm)
bpy.context.view_layer.update()
try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception: sc.render.engine = 'BLENDER_EEVEE'
for m in bpy.data.materials:
    if m.name.startswith('Outline'): m.use_backface_culling = True
sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
bg = sc.world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.55, 0.65, 0.85, 1); bg.inputs[1].default_value = 0.7
sun = bpy.data.lights.new("sun", 'SUN'); sun.energy = 3.0; sun.angle = math.radians(2)
so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(60), 0, math.radians(165))
cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
cam.clip_end = 5000
V = {"front": (Vector((90, 0, -34)), Vector((-22, 0, -34)), 33), "tall": (Vector((230, 40, -85)), Vector((-32, -10, -85)), 28),
     "tq": (Vector((40, 62, -2)), Vector((-24, -6, -20)), 32),
     "close": (Vector((6, 22, 6)), Vector((-24, -1, -8)), 40),
     "wide": (Vector((200, 175, 20)), Vector((-30, -30, -40)), 30),
      "soloA": (Vector((70, 50, 5)), Vector((-32, -36, -22)), 26), "soloB": (Vector((-140, -125, 5)), Vector((-32, -36, -22)), 26),
      "soloC": (Vector((-135, 60, -5)), Vector((-32, -36, -22)), 26), "soloD": (Vector((70, -130, -5)), Vector((-32, -36, -22)), 26),
      "zA": (Vector((70, 50, 5)), Vector((-32, -40, -14)), 50), "zB": (Vector((-140, -125, 5)), Vector((-32, -40, -14)), 50),
      "zC": (Vector((-135, 60, -5)), Vector((-32, -40, -14)), 50), "zD": (Vector((70, -130, -5)), Vector((-32, -40, -14)), 50),
      "below": (Vector((-32, 14, -110)), Vector((-32, 1, -20)), 24)}
loc, tgt, lens = V[shot]
co.location = loc; cam.lens = lens
co.rotation_euler = (tgt - loc).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x = 1400; sc.render.resolution_y = 900
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = dst
bpy.ops.render.render(write_still=True)



