import bpy, os
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.render.engine = 'BLENDER_WORKBENCH'
sh = scn.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_backface_culling = True
scn.world = bpy.data.worlds.new("w"); scn.world.color = (0.55, 0.7, 0.95)
cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); scn.collection.objects.link(cam); scn.camera = cam
cam_d.clip_end = 2000; cam_d.lens = 35
def imp(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    for o in [o for o in bpy.data.objects if o not in before and o.type == 'MESH']:
        if o.name.startswith("tile_collider"): o.hide_render = True
        for s in o.material_slots:
            if s.material and not s.material.name.startswith("Outline") and not s.material.name.startswith("Bowl"):
                m = s.material.copy(); s.material = m; m.diffuse_color = (0.86, 0.45, 0.3, 1)
            if s.material and s.material.name.startswith("Bowl"):
                print("bowl viewport colour", tuple(round(c, 3) for c in s.material.diffuse_color))
                m = s.material.copy(); s.material = m; m.diffuse_color = (1.0, 0.0, 0.565, 1)
imp(os.path.join(D, "assets", "models", "tiles32_tall", "tile32-cross.glb"))
before = set(bpy.data.objects)
imp(os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile-magenta.glb"))
for o in [o for o in bpy.data.objects if o not in before]:
    o.location.x += 11.0; o.location.y += -16.0
bpy.context.view_layer.update()
cam.location = (34, -50, 26)
cam.rotation_euler = (Vector((9, -16, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
scn.render.resolution_x = 1280; scn.render.resolution_y = 760
scn.render.filepath = os.path.join(W, "pinkzone_magenta_preview.png"); bpy.ops.render.render(write_still=True)
