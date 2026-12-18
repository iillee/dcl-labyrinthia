import bpy, sys, json, math
from mathutils import Vector
a = sys.argv[sys.argv.index("--")+1:]
blend, js, outp, frames = a[0], a[1], a[2], [int(f) for f in a[3].split(",")]
bpy.ops.wm.open_mainfile(filepath=blend)
d = json.load(open(js)); sc = bpy.context.scene
for o in sc.objects:
    if o.type == 'ARMATURE': o.hide_render = True; o.hide_viewport = True
bpy.ops.mesh.primitive_uv_sphere_add(radius=d["radius"], segments=32, ring_count=16)
ball = bpy.context.active_object
mat = bpy.data.materials.new("b"); mat.diffuse_color = (0.15, 0.45, 1, 1); ball.data.materials.append(mat)
bpy.ops.mesh.primitive_plane_add(size=4); 
sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
sc.render.resolution_x = 384; sc.render.resolution_y = 512; sc.render.film_transparent = False
cam_d = bpy.data.cameras.new("c"); cam_d.type = 'ORTHO'; cam_d.ortho_scale = 2.9
cam = bpy.data.objects.new("c", cam_d); sc.collection.objects.link(cam); sc.camera = cam
views = {"side": (Vector((-5, 0, 1.1)), (math.radians(90), 0, math.radians(-90))), "34": (Vector((-3.5, -3.5, 1.4)), None)}
for f in frames:
    sc.frame_set(f); ball.location = Vector(d["ball"][str(f)])
    for vn, (loc, rot) in views.items():
        cam.location = loc
        dirv = Vector((0, 0, 1.0)) - loc
        cam.rotation_euler = rot if rot else dirv.to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = "%s_f%02d_%s.png" % (outp, f, vn); bpy.ops.render.render(write_still=True)
print("DONE")
