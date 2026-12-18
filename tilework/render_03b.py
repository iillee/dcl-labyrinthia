import bpy, os, math
from mathutils import Vector
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
O = os.path.join(W, "obj_03")
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
a = []
for f in ["g9_Group_9.obj","g10_Group_1.obj","g11_Group_5.obj","g12_Group_9.obj","g13_Difference_1.obj","g14_Difference_1.obj"]:
    bpy.ops.wm.obj_import(filepath=os.path.join(O, f), forward_axis='Y', up_axis='Z')
    a += [o for o in bpy.context.selected_objects if o.type == 'MESH']
pts = [o.matrix_world @ v.co for o in a for v in o.data.vertices]
mn = [min(p[i] for p in pts) for i in range(3)]; mx = [max(p[i] for p in pts) for i in range(3)]
print("ASM bounds", mn, mx)
cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); scn.collection.objects.link(cam); scn.camera = cam
sun_d = bpy.data.lights.new("sun", 'SUN'); sun_d.energy = 3; sun = bpy.data.objects.new("sun", sun_d); scn.collection.objects.link(sun)
sun.rotation_euler = (math.radians(40), 0, math.radians(30))
scn.render.engine = 'BLENDER_WORKBENCH'
scn.display.shading.light = 'STUDIO'; scn.display.shading.show_shadows = True; scn.display.shading.show_cavity = True
scn.render.resolution_x = 1200; scn.render.resolution_y = 900
scn.world = bpy.data.worlds.new("w"); scn.world.color = (0.9, 0.9, 0.92)
cam_d.clip_end = 5000
def shot(name, target, dist, elev_deg, az_deg, ortho=None):
    e = math.radians(elev_deg); aa = math.radians(az_deg)
    cam.location = Vector(target) + Vector((dist*math.cos(e)*math.cos(aa), dist*math.cos(e)*math.sin(aa), dist*math.sin(e)))
    d = Vector(target) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if ortho: cam_d.type = 'ORTHO'; cam_d.ortho_scale = ortho
    else: cam_d.type = 'PERSP'; cam_d.lens = 40
    scn.render.filepath = os.path.join(O, name)
    bpy.ops.render.render(write_still=True)
c = [(mn[i]+mx[i])/2 for i in range(3)]
shot("asm2_persp.png", c, 120, 30, -60)
shot("asm2_below.png", c, 120, -30, -120)
shot("asm2_top.png", c, 120, 89.9, -90, ortho=70)
# Difference_1 alone
for o in a:
    if 'Difference' not in o.name: bpy.data.objects.remove(o)
a = [o for o in bpy.data.objects if o.type == 'MESH']
pts = [o.matrix_world @ v.co for o in a for v in o.data.vertices]
mn = [min(p[i] for p in pts) for i in range(3)]; mx = [max(p[i] for p in pts) for i in range(3)]
c = [(mn[i]+mx[i])/2 for i in range(3)]
shot("diff1_persp.png", c, 60, 30, -60)
shot("diff1_below.png", c, 60, -30, -60)
