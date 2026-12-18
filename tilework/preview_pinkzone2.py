import bpy, os, math
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
O = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\obj_03"
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"))
tile = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in tile:
    print("MATS", o.name, [(s.material.name, tuple(round(c,2) for c in s.material.diffuse_color), s.material.use_backface_culling) for s in o.material_slots])
    if not o.name.startswith("body"): o.hide_render = True
    else:
        m = o.material_slots[0].material; m.diffuse_color = (0.86, 0.45, 0.3, 1)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "tiles32_tall", "tile32-cross.glb"))
cross = [o for o in scn.objects if o.type == 'MESH' and o not in tile]
for o in cross:
    if not o.name.startswith("body"): o.hide_render = True
    else: o.material_slots[0].material.diffuse_color = (0.86, 0.45, 0.3, 1)
cp = [o.matrix_world @ v.co for o in cross for v in o.data.vertices]
cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); scn.collection.objects.link(cam); scn.camera = cam
cam_d.clip_end = 5000
sun_d = bpy.data.lights.new("sun", 'SUN'); sun_d.energy = 3; sun = bpy.data.objects.new("sun", sun_d); scn.collection.objects.link(sun)
sun.rotation_euler = (math.radians(45), 0, math.radians(30))
scn.render.engine = 'BLENDER_WORKBENCH'
scn.display.shading.light = 'STUDIO'; scn.display.shading.color_type = 'MATERIAL'; scn.display.shading.show_shadows = True; scn.display.shading.show_cavity = True
scn.render.resolution_x = 1200; scn.render.resolution_y = 900
scn.world = bpy.data.worlds.new("w"); scn.world.color = (0.9, 0.9, 0.92)
def shot(name, target, dist, elev, az):
    e = math.radians(elev); a = math.radians(az)
    cam.location = Vector(target) + Vector((dist*math.cos(e)*math.cos(a), dist*math.cos(e)*math.sin(a), dist*math.sin(e)))
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scn.render.filepath = os.path.join(O, name); bpy.ops.render.render(write_still=True)
cx0 = (min(p.x for p in cp) + max(p.x for p in cp)) / 2; cy0 = (min(p.y for p in cp) + max(p.y for p in cp)) / 2
for o in tile: o.location.x += cx0 + 16; o.location.y += cy0 + 16
bpy.context.view_layer.update()
shot("pinkzone_tile_preview.png", (cx0 + 8, cy0 + 8, -4), 100, 38, -60)
shot("pinkzone_tile_preview_below.png", (cx0 + 10, cy0 + 10, -8), 90, -20, 120)
