"""render_emote_preview.py - side-view Workbench frames + a strip of an emote .blend:
blender --background <file.blend> --python render_emote_preview.py -- <outdir> [frames comma list]"""
import bpy, sys, os, math
from mathutils import Vector
a = sys.argv[sys.argv.index("--") + 1:]
out = a[0]; os.makedirs(out, exist_ok=True)
sc = bpy.context.scene
frames = [int(x) for x in a[1].split(",")] if len(a) > 1 else list(range(sc.frame_start, sc.frame_end + 1, 2))
sc.render.engine = "BLENDER_WORKBENCH"
sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "MATERIAL"
sc.render.resolution_x, sc.render.resolution_y = 256, 256
sc.render.film_transparent = False
cam = bpy.data.objects.new("PrevCam", bpy.data.cameras.new("PrevCam"))
sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = "ORTHO"; cam.data.ortho_scale = 2.6
cam.location = (4.0, 0, 0.9); cam.rotation_euler = (math.radians(90), 0, math.radians(90))  # looks -X: forward (-Y) is to the left... 
# floor line
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -0.01), scale=(0.1, 6, 0.02))
sc.world = sc.world or bpy.data.worlds.new("W"); sc.world.color = (0.55, 0.62, 0.7)
for o in sc.objects:
    if o.type == "ARMATURE": o.hide_render = True
paths = []
for f in frames:
    sc.frame_set(f); sc.render.filepath = os.path.join(out, "f%02d.png" % f)
    bpy.ops.render.render(write_still=True); paths.append(sc.render.filepath)
print("PREVIEWS", paths)
