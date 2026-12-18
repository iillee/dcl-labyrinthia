import bpy, os, math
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
    scn.display.shading.light = 'STUDIO'; scn.display.shading.color_type = 'MATERIAL'
    scn.display.shading.show_shadows = False; scn.display.shading.show_cavity = False
    scn.world = bpy.data.worlds.new("w"); scn.world.color = (0.55, 0.7, 0.95)
    cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); scn.collection.objects.link(cam); scn.camera = cam
    cam_d.clip_end = 2000
    return scn, cam, cam_d
def imp(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in objs:
        if not o.name.startswith("body"): o.hide_render = True
        for s in o.material_slots:
            if s.material:
                m = s.material.copy(); s.material = m
                m.diffuse_color = (0.86, 0.45, 0.3, 1) if "pink" in path else (0.55, 0.6, 0.75, 1)
    return objs
def look(cam, loc, target):
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
def bb(objs):
    pts = [o.matrix_world @ v.co for o in objs if o.name.startswith("body") for v in o.data.vertices]
    return [round(min(p[i] for p in pts),3) for i in range(3)], [round(max(p[i] for p in pts),3) for i in range(3)]
for tag, path in (("before", OLD), ("after", NEW)):
    scn, cam, cam_d = setup()
    imp(path)
    scn.render.resolution_x = 900; scn.render.resolution_y = 900
    cam_d.type = 'ORTHO'; cam_d.ortho_scale = 26
    look(cam, (6, -9, 60), (0, 0, 0))
    scn.render.filepath = os.path.join(W, "pinkzone_repair4_%s_top.png" % tag); bpy.ops.render.render(write_still=True)
    cam_d.type = 'PERSP'; cam_d.lens = 40
    look(cam, (20, -24, 16), (0, 0, 0))
    scn.render.filepath = os.path.join(W, "pinkzone_repair4_%s_oblique.png" % tag); bpy.ops.render.render(write_still=True)
    # edge-on: neighbour straight x -21..-11 ; pink tile placed with its -x edge at x=-11
    nb = imp(NB); pk = imp(path)
    print(tag, "neighbour", bb(nb), "pink", bb(pk))
    for o in pk:
        o.location.x += -10.007
        o.location.y += 10.993
    bpy.context.view_layer.update()
    cam_d.type = 'ORTHO'; cam_d.ortho_scale = 36
    scn.render.resolution_x = 1200; scn.render.resolution_y = 700
    look(cam, (-80, -5.5, -7.0), (-21, -5.5, -7.0))
    scn.render.filepath = os.path.join(W, "pinkzone_repair4_%s_edge.png" % tag); bpy.ops.render.render(write_still=True)
    look(cam, (-60, -40, -2), (-21, -5.5, -7))
    scn.render.filepath = os.path.join(W, "pinkzone_repair4_%s_edge_oblique.png" % tag); bpy.ops.render.render(write_still=True)


