import bpy, os, math, bmesh
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
OLD = os.path.join(W, "pinkzone_tile_backup", "20261216_235138", "pinkzone-tile.glb")
NEW = os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb")
def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    return {o.name.split('.')[0]: o for o in bpy.data.objects if o.type == 'MESH'}
def section(objs, name, xoff):
    # cutaway: remove half y>0 of body+outline, show body
    out = []
    for n in ("body",):
        o = objs[n].copy(); o.data = objs[n].data.copy(); bpy.context.scene.collection.objects.link(o)
        bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world)
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, 0), plane_no=(0, 1, 0), clear_outer=True)
        bm.to_mesh(o.data); bm.free()
        o.matrix_world.identity()
        o.location.x += xoff
        o.material_slots[0].material.diffuse_color = (0.86, 0.45, 0.3, 1)
        out.append(o)
    return out
res = {}
for tag, path in (("old", OLD), ("new", NEW)):
    objs = load(path)
    b = objs["body"]; mw = b.matrix_world
    pts = [mw @ v.co for v in b.data.vertices]
    rim = sorted(set(round(p.z,3) for p in pts if abs(math.hypot(p.x,p.y) - 6.02) < 0.01))
    bowl = [p.z for p in pts if math.hypot(p.x,p.y) < 5.9 and p.z > -2.2]
    print(tag, "nodes", sorted(objs), "rim z", rim, "bowl floor", round(min(bowl),3), "top", round(max(p.z for p in pts),3), "verts", len(pts))
# combined render
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
pieces = []
for tag, path, xoff in (("old", OLD, -14), ("new", NEW, 14)):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    objs = {o.name.split('.')[0]: o for o in bpy.data.objects if o not in before and o.type == 'MESH'}
    for o in list(objs.values()):
        if not o.name.startswith("body"):
            bpy.data.objects.remove(o)
    pieces += section({"body": [o for o in bpy.data.objects if o not in before and o.type == 'MESH'][0]}, tag, xoff)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o not in pieces: bpy.data.objects.remove(o)
cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); scn.collection.objects.link(cam); scn.camera = cam
cam_d.type = 'ORTHO'; cam_d.ortho_scale = 56; cam_d.clip_end = 500
cam.location = (0, -80, -5.5); cam.rotation_euler = (math.radians(90), 0, 0)
sun_d = bpy.data.lights.new("sun", 'SUN'); sun_d.energy = 3; sun = bpy.data.objects.new("sun", sun_d); scn.collection.objects.link(sun)
sun.rotation_euler = (math.radians(60), 0, math.radians(200))
scn.render.engine = 'BLENDER_WORKBENCH'
scn.display.shading.light = 'STUDIO'; scn.display.shading.color_type = 'MATERIAL'; scn.display.shading.show_cavity = True
scn.render.resolution_x = 1400; scn.render.resolution_y = 600
scn.world = bpy.data.worlds.new("w"); scn.world.color = (0.9, 0.9, 0.92)
scn.render.filepath = os.path.join(W, "pinkzone_bowl_half_section.png")
bpy.ops.render.render(write_still=True)
