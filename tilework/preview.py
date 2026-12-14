
import bpy, os, glob, math
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
log = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\preview_log.txt", "w")
bpy.ops.wm.read_factory_settings(use_empty=True)
files = sorted(glob.glob(os.path.join(D, "assets", "models", "tiles32", "*.glb")))
for i, f in enumerate(files):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.parent is None: o.location.x += i * 45
    bpy.context.view_layer.update()
    cs = [o.matrix_world @ Vector(c) for o in new if o.type=='MESH' for c in o.bound_box]
    mn = [round(min(c[k] for c in cs) ,3) for k in range(3)]; mx = [round(max(c[k] for c in cs),3) for k in range(3)]
    mats = sorted({m.name for o in new if o.type=='MESH' for m in o.data.materials if m})
    log.write(f"{os.path.basename(f)} min={mn} max={mx} mats={mats}\n")
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
sc.display.shading.show_cavity = True; sc.display.shading.show_backface_culling = True
sc.render.resolution_x = 1600; sc.render.resolution_y = 700
cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
cam.type = 'ORTHO'; cam.ortho_scale = 330
co.location = (120, -200, 160); cam.ortho_scale = 300; 
d = Vector((120, -16, -20)) - co.location
co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
sc.world = bpy.data.worlds.new("w"); sc.world.color = (0.75, 0.85, 1.0)
os.makedirs(os.path.join(D, "docs"), exist_ok=True)
sc.render.filepath = os.path.join(D, "docs", "tiles32-preview.png")
bpy.ops.render.render(write_still=True)
log.write("rendered " + sc.render.filepath + "\n")
log.close()
