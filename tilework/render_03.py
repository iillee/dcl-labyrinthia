import bpy, os, math
from mathutils import Vector
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
O = os.path.join(W, "obj_03")
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
def load(f, dx=0, dy=0):
    bpy.ops.wm.obj_import(filepath=os.path.join(O, f), forward_axis='Y', up_axis='Z')
    obs = [o for o in bpy.context.selected_objects if o.type == 'MESH']
    for o in obs:
        o.location.x += dx; o.location.y += dy
    return obs
def bounds(obs):
    pts = [o.matrix_world @ v.co for o in obs for v in o.data.vertices]
    return [min(p[i] for p in pts) for i in range(3)], [max(p[i] for p in pts) for i in range(3)]
cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); scn.collection.objects.link(cam); scn.camera = cam
sun_d = bpy.data.lights.new("sun", 'SUN'); sun_d.energy = 3; sun = bpy.data.objects.new("sun", sun_d); scn.collection.objects.link(sun)
sun.rotation_euler = (math.radians(40), 0, math.radians(30))
scn.render.engine = 'BLENDER_WORKBENCH'
scn.display.shading.light = 'STUDIO'; scn.display.shading.show_shadows = True; scn.display.shading.show_cavity = True
scn.render.resolution_x = 1200; scn.render.resolution_y = 900
world = bpy.data.worlds.new("w"); scn.world = world; world.color = (0.9, 0.9, 0.92)
def shot(name, target, dist, elev_deg, az_deg, ortho=None):
    e = math.radians(elev_deg); a = math.radians(az_deg)
    cam.location = Vector(target) + Vector((dist*math.cos(e)*math.cos(a), dist*math.cos(e)*math.sin(a), dist*math.sin(e)))
    d = Vector(target) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if ortho: cam_d.type = 'ORTHO'; cam_d.ortho_scale = ortho
    else: cam_d.type = 'PERSP'; cam_d.lens = 40
    scn.render.filepath = os.path.join(O, name)
    bpy.ops.render.render(write_still=True)
# tile alone
t = load("g8_Difference.obj")
mn, mx = bounds(t); c = [(mn[i]+mx[i])/2 for i in range(3)]
shot("tile_persp.png", c, 60, 35, -60)
shot("tile_top.png", c, 60, 89.9, -90, ortho=30)
shot("tile_bottom.png", c, 60, -35, -60)
shot("tile_low.png", c, 60, 5, -90)
for o in t: bpy.data.objects.remove(o)
# assembly
a = []
for f in ["g9_Group_9.obj","g10_Group_1.obj","g11_Group_5.obj","g12_Group_9.obj","g13_Difference_1.obj","g14_Difference_1.obj"]:
    a += load(f, -140, -110)
mn, mx = bounds(a); c = [(mn[i]+mx[i])/2 for i in range(3)]
shot("assembly_persp.png", c, 110, 25, -60)
shot("assembly_low.png", c, 110, -15, -120)
shot("assembly_side.png", c, 110, 0, 0, ortho=70)
