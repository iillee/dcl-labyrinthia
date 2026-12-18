import bpy, os, math, bmesh
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
OLD = os.path.join(W, "pinkzone_tile_backup", "20261216_235138", "pinkzone-tile.glb")
NEW = os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb")
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
pieces = []
for tag, path, xoff in (("old", OLD, -14), ("new", NEW, 14)):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    body = [o for o in bpy.data.objects if o not in before and o.type == 'MESH' and o.name.startswith("body")][0]
    for o in [o for o in bpy.data.objects if o not in before and o != body]: bpy.data.objects.remove(o)
    bm = bmesh.new(); bm.from_mesh(body.data); bm.transform(body.matrix_world)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, 0), plane_no=(0, 1, 0), clear_inner=True)
    bm.to_mesh(body.data); bm.free()
    body.matrix_world.identity()
    body.location.x += xoff
    body.material_slots[0].material.diffuse_color = (0.86, 0.45, 0.3, 1)
    pieces.append(body)
cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); scn.collection.objects.link(cam); scn.camera = cam
cam_d.type = 'ORTHO'; cam_d.ortho_scale = 56; cam_d.clip_end = 500
cam.location = (0, -80, -3.0); cam.rotation_euler = (math.radians(90), 0, 0)
sun_d = bpy.data.lights.new("sun", 'SUN'); sun_d.energy = 3; sun = bpy.data.objects.new("sun", sun_d); scn.collection.objects.link(sun)
sun.rotation_euler = (math.radians(60), 0, math.radians(200))
scn.render.engine = 'BLENDER_WORKBENCH'
scn.display.shading.light = 'STUDIO'; scn.display.shading.color_type = 'MATERIAL'; scn.display.shading.show_cavity = True
scn.render.resolution_x = 1400; scn.render.resolution_y = 600
scn.world = bpy.data.worlds.new("w"); scn.world.color = (0.9, 0.9, 0.92)
scn.render.filepath = os.path.join(W, "pinkzone_bowl_half_section.png")
bpy.ops.render.render(write_still=True)
# angled view of the new tile from above
for o in pieces: bpy.data.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=NEW)
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    if not o.name.startswith("body"): bpy.data.objects.remove(o)
    else: o.material_slots[0].material.diffuse_color = (0.86, 0.45, 0.3, 1)
cam_d.type = 'PERSP'; cam_d.lens = 45
cam.location = (22, -26, 22)
from mathutils import Vector
cam.rotation_euler = (Vector((0, 0, -1)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
scn.render.resolution_x = 1000; scn.render.resolution_y = 800
scn.render.filepath = os.path.join(W, "pinkzone_bowl_half_top.png")
bpy.ops.render.render(write_still=True)
