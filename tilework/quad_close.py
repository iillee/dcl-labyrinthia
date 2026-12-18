import bpy, os
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.render.engine = 'BLENDER_WORKBENCH'
scn.display.shading.light = 'FLAT'; scn.display.shading.color_type = 'MATERIAL'
scn.display.shading.show_backface_culling = True
scn.world = bpy.data.worlds.new("w"); scn.world.color = (0.55, 0.7, 0.95)
cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); scn.collection.objects.link(cam); scn.camera = cam
cam_d.clip_end = 2000; cam_d.type = 'ORTHO'
def imp(path, col):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    for o in [o for o in bpy.data.objects if o not in before and o.type == 'MESH']:
        if o.name.startswith("tile_collider"): o.hide_render = True
        for s in o.material_slots:
            if s.material and s.material.name.startswith("Masonry"):
                m = s.material.copy(); s.material = m; m.diffuse_color = col
def look(loc, target):
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
NB = os.path.join(D, "assets", "models", "tiles32_tall", "tile32-cross.glb")
PK = os.path.join(W, "pinkzone_quad_out", "pinkzone-tile.glb")
imp(NB, (0.86, 0.45, 0.3, 1))
# cross outline bounds -32..0 both axes; put its +x edge at x=0 -> shift +? already max 0. put pink -x edge at 0
before = set(bpy.data.objects)
imp(PK, (0.86, 0.45, 0.3, 1))
for o in [o for o in bpy.data.objects if o not in before]:
    o.location.x += 11.0
    o.location.y += -16.0
before2 = set(bpy.data.objects)
imp(NB, (0.86, 0.45, 0.3, 1))
for o in [o for o in bpy.data.objects if o not in before2]:
    o.location.x += 54.0
    o.location.y += -16.0
bpy.context.view_layer.update()
scn.render.resolution_x = 1280; scn.render.resolution_y = 800
# oblique like screenshot
cam_d.type = 'PERSP'; cam_d.lens = 40
look((24, -30, 7), (11, -16, 0))
scn.render.filepath = os.path.join(W, "quad_close_oblique.png"); bpy.ops.render.render(write_still=True)
# close top-down on the seam at x=0
cam_d.type = 'ORTHO'; cam_d.ortho_scale = 26
look((11, -16, 30), (11, -16, 0))
scn.render.resolution_x = 900; scn.render.resolution_y = 900
scn.render.filepath = os.path.join(W, "quad_close_seam.png"); bpy.ops.render.render(write_still=True)


