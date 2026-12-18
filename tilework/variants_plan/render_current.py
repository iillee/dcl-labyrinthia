import bpy, os, math
from mathutils import Vector
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(ROOT, "assets", "models", "tiles32_tall")
OUT = os.path.join(ROOT, "tilework", "variants_plan")
TINT = (0.86, 0.45, 0.3, 1)
NAMES = ["straight", "turn", "fork", "cross", "ramp", "transition-a"]
GAP = 44

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
mat = bpy.data.materials.new("terracotta"); mat.use_nodes = True
bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
bsdf.inputs["Base Color"].default_value = TINT; bsdf.inputs["Roughness"].default_value = 0.85

for i, n in enumerate(NAMES):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, "tile32-%s.glb" % n))
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.parent is None: o.location.x += i * GAP
        if o.name.startswith("tile_collider"): o.hide_render = True
        if o.type == "MESH" and o.name.startswith("body"):
            o.data.materials.clear(); o.data.materials.append(mat)

try: sc.render.engine = "BLENDER_EEVEE_NEXT"
except Exception: sc.render.engine = "BLENDER_EEVEE"
sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
bg = sc.world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (0.62, 0.78, 0.95, 1); bg.inputs[1].default_value = 0.9
sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 3.2; so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so)
so.rotation_euler = (math.radians(50), 0, math.radians(35))
pts = [o.matrix_world @ Vector(c) for o in bpy.data.objects if o.type == "MESH" and not o.hide_render for c in o.bound_box]
top = max(p.z for p in pts)
mn = Vector((min(p.x for p in pts), min(p.y for p in pts), top - 45))
mx = Vector((max(p.x for p in pts), max(p.y for p in pts), top))
print("bounds", mn, mx)
cam = bpy.data.cameras.new("cam"); cam.type = "ORTHO"; cam.ortho_scale = (mx.x - mn.x) * 1.08; cam.clip_end = 5000
co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
tgt = (mn + mx) / 2
co.location = tgt + Vector((-120, -260, 200))
co.rotation_euler = (tgt - co.location).to_track_quat("-Z", "Y").to_euler()
sc.render.resolution_x = 1800; sc.render.resolution_y = 700
sc.view_settings.view_transform = "Standard"
sc.render.filepath = os.path.join(OUT, "current-tiles.png")
bpy.ops.render.render(write_still=True)
print("saved", sc.render.filepath)
