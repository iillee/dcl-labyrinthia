import bpy, os, math, bmesh
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
OLD = os.path.join(W, "pinkzone_tile_backup", "20261217_092902", "pinkzone-tile.glb")
NEW = os.path.join(W, "pinkzone_repair_out", "pinkzone-tile.glb")
NB = os.path.join(D, "assets", "models", "tiles32_tall", "tile32-straight.glb")
def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scn = bpy.context.scene
    scn.render.engine = 'BLENDER_WORKBENCH'
    scn.display.shading.light = 'STUDIO'; scn.display.shading.color_type = 'MATERIAL'; scn.display.shading.show_cavity = False
    scn.display.shading.show_shadows = False
    scn.world = bpy.data.worlds.new("w"); scn.world.color = (0.55, 0.7, 0.95)
    cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); scn.collection.objects.link(cam); scn.camera = cam
    cam_d.clip_end = 2000
    sun_d = bpy.data.lights.new("sun", 'SUN'); sun = bpy.data.objects.new("sun", sun_d); scn.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    return scn, cam, cam_d
def imp(path, hide_outline=False):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in objs:
        if o.name.startswith("tile_collider"): o.hide_render = True
        if hide_outline and o.name.startswith("outline"): o.hide_render = True
        for s in o.material_slots:
            if s.material and not s.material.name.startswith("Outline"):
                s.material.diffuse_color = (0.86, 0.45, 0.3, 1)
    return objs
def look(cam, loc, target):
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
# top + oblique, old vs new
for tag, path in (("before", OLD), ("after", NEW)):
    scn, cam, cam_d = setup()
    imp(path)
    scn.render.resolution_x = 900; scn.render.resolution_y = 900
    cam_d.type = 'ORTHO'; cam_d.ortho_scale = 26
    look(cam, (0.01, -0.01, 60), (0, 0, 0))
    scn.render.filepath = os.path.join(W, "pinkzone_repair_%s_top.png" % tag); bpy.ops.render.render(write_still=True)
    cam_d.type = 'PERSP'; cam_d.lens = 40
    look(cam, (20, -24, 16), (0, 0, 0))
    scn.render.filepath = os.path.join(W, "pinkzone_repair_%s_oblique.png" % tag); bpy.ops.render.render(write_still=True)
# edge-on with neighbour: neighbour straight occupies x -21..-11, y -32..0 ; its side faces are at x=-21 and x=-11 (long sides)
# put pink tile beside the neighbour's x=-11 side? Place pink so one of its edges touches x=-11.
for tag, path in (("before", OLD), ("after", NEW)):
    scn, cam, cam_d = setup()
    nb = imp(NB)
    pk = imp(path)
    # pink outline half width 11 (after) ; place its centre at x = -11 + 11 = 0 -> edge at -11
    for o in pk:
        o.location.x += 0.0
        o.location.y += -16.0
    bpy.context.view_layer.update()
    cam_d.type = 'ORTHO'; cam_d.ortho_scale = 50
    scn.render.resolution_x = 1200; scn.render.resolution_y = 700
    look(cam, (60, -16, -7), (0, -16, -7))
    scn.render.filepath = os.path.join(W, "pinkzone_repair_%s_edge.png" % tag); bpy.ops.render.render(write_still=True)
    look(cam, (45, -50, -4), (-5, -16, -7))
    scn.render.filepath = os.path.join(W, "pinkzone_repair_%s_edge_oblique.png" % tag); bpy.ops.render.render(write_still=True)
