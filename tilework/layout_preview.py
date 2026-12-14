
import bpy, json, math, os, sys
import numpy as np
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
argv = sys.argv[sys.argv.index('--')+1:]
L = json.load(open(argv[0])); out = argv[1]; SC = L.get("scale", 1); PD = L.get("pierDepth", 99.75)
bpy.ops.wm.read_factory_settings(use_empty=True)
cols = [(0.85,0.35,0.3,1),(0.35,0.55,0.9,1),(0.35,0.8,0.4,1),(0.7,0.45,0.9,1),(0.95,0.85,0.3,1),(0.3,0.85,0.85,1),(0.95,0.5,0.75,1),(0.6,0.6,0.6,1)]
TINT = "--tint" in argv
mats = {}
for k, c in enumerate(cols):
    m = bpy.data.materials.new("c%d" % k); m.diffuse_color = c; mats[k] = m
mt = bpy.data.materials.new("trans"); mt.diffuse_color = (0.95, 0.6, 0.15, 1)
xs=[]; ys=[]; zs=[]
for t in L["tiles"]:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(D, t["model"].replace('/', os.sep)))
    new = [o for o in bpy.data.objects if o not in before]
    e = bpy.data.objects.new("tile", None); bpy.context.scene.collection.objects.link(e)
    # DCL (X, Z) -> Blender (-X, -Z); DCL clockwise quarter turns -> Blender -90 deg each
    e.location = (-t["cx"], -t["cz"], t["y"])
    e.rotation_euler = (0, 0, -t["r"] * math.pi / 2); e.scale = (SC, SC, SC)
    mat = mt if t["kind"] else mats[min(t.get("tier", 0), len(cols)-1)]
    for o in new:
        if o.parent is None:
            o.location.x += 16; o.location.y += 16
            o.parent = e
        if o.type == 'MESH':
            for s in o.material_slots:
                if TINT and s.material and not s.material.name.startswith('Outline'): s.material = mat
    bottom = t["y"] - PD * SC
    if bottom > 0.05:
        bpy.ops.mesh.primitive_cube_add(size=1, location=(-t["cx"], -t["cz"], bottom/2))
        c = bpy.context.active_object; c.scale = (10 * SC, 10 * SC, bottom); c.data.materials.append(mat)
    xs.append(-t["cx"]); ys.append(-t["cz"]); zs.append(t["y"])
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
sc.display.shading.show_backface_culling = True; sc.display.shading.show_cavity = True
sc.world = bpy.data.worlds.new("w"); sc.world.color = (0.82, 0.88, 1.0)
# ground plane for scale
bpy.ops.mesh.primitive_cube_add(size=1, location=((min(xs)+max(xs))/2, (min(ys)+max(ys))/2, -400))
g = bpy.context.active_object; g.scale = (max(xs)-min(xs)+80, max(ys)-min(ys)+80, 800)
gm = bpy.data.materials.new("ground"); gm.diffuse_color = (0.55, 0.6, 0.5, 1); g.data.materials.append(gm)
cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
cam.type = 'ORTHO'; cam.clip_end = 5000
c = Vector(((min(xs)+max(xs))/2, (min(ys)+max(ys))/2, max(zs)/2))
span = max(max(xs)-min(xs), max(ys)-min(ys)) + 40
def shot(path, loc, scale, rx, ry):
    sc.render.resolution_x = rx; sc.render.resolution_y = ry
    cam.ortho_scale = scale
    co.location = loc
    co.rotation_euler = (c - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
iso = out.replace('.png', '_iso.png'); side = out.replace('.png', '_side.png')
shot(iso, c + Vector((0.8, 1.0, 0.55)) * span * 1.5, span * 1.45, 1300, 1300)
shot(side, c + Vector((0, span * 2, 0)), max(span, max(zs) + 40) * 1.05, 1000, 1300)
a = bpy.data.images.load(iso); b = bpy.data.images.load(side)
A = np.array(a.pixels[:], dtype=np.float32).reshape(a.size[1], a.size[0], 4)
B = np.array(b.pixels[:], dtype=np.float32).reshape(b.size[1], b.size[0], 4)
C = np.concatenate([A, B], axis=1)
img = bpy.data.images.new("combo", C.shape[1], C.shape[0], alpha=True)
img.pixels = C.ravel().tolist()
img.filepath_raw = out; img.file_format = 'PNG'; img.save()
print("Saved combo", out, C.shape)
