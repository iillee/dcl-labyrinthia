
import bpy, os, math, json, struct
import numpy as np
from mathutils import Vector
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
OUT = os.path.join(D, "assets", "models", "tiles32")
TEX = os.path.join(D, "assets", "textures", "masonry.png")
os.makedirs(os.path.dirname(TEX), exist_ok=True)
log = open(os.path.join(W, "build_glb4_log.txt"), "w")
TILES = [("cross","Group_7",(0,0)),("straight","Group_8",(0,-48)),("ramp","Group_9",(0,-96)),("fork","Group_6",(0,48)),("turn","Group_5",(0,96)),("transition-a","Group_4",(0,144)),("transition-b","Group_3",(0,192)),("transition-a-mirror","Group_4",(0,144))]
HALF = 16.0
REPEAT = 4.0  # native metres per texture repeat (8 m at 2x): 2 blocks x 4 courses -> blocks 2 x 1 native m
TINT = (0.80, 0.80, 0.82, 1.0)  # baked FALLBACK = neutral light grey; the real colour comes from code (CONFIG.tileColor)

# ---- generated masonry texture: 512x512 greyscale, tiles seamlessly ----
N = 512; rng = np.random.default_rng(7)
def lowpass(scale):
    w = rng.standard_normal((N, N)); f = np.fft.fft2(w)
    ky = np.fft.fftfreq(N)[:, None]; kx = np.fft.fftfreq(N)[None, :]
    f *= np.exp(-(kx**2 + ky**2) * (N / scale) ** 2)
    a = np.real(np.fft.ifft2(f)); return (a - a.mean()) / (a.std() + 1e-9)
rows, per = 4, 2
bh, bw = N // rows, N // per
img = np.zeros((N, N), np.float32)
y, x = np.mgrid[0:N, 0:N]
row = y // bh
xo = (x + (row % 2) * (bw // 2)) % N
col = xo // bw
bid = row * per + col
vals = 0.82 + 0.08 * rng.random(rows * per)
img = vals[bid]
img = img + 0.035 * lowpass(24) + 0.02 * lowpass(4) + 0.012 * rng.standard_normal((N, N))
m = 5  # mortar half-width px
dy = np.minimum(y % bh, bh - 1 - (y % bh)); dx = np.minimum(xo % bw, bw - 1 - (xo % bw))
d = np.minimum(dx, dy).astype(np.float32)
mortar = np.clip((m - d) / 2.0 + 0.5, 0, 1)
img = img * (1 - mortar) + (0.62 + 0.03 * lowpass(8)) * mortar
img = img * (1 - 0.05 * np.clip((m + 3 - d) / 3.0, 0, 1) * (1 - mortar))  # slight bevel shade
img = np.clip(img, 0, 1)
im = bpy.data.images.new("masonry", N, N, alpha=False)
px = np.ones((N, N, 4), np.float32); px[..., 0] = px[..., 1] = px[..., 2] = img[::-1]
im.pixels = px.ravel().tolist(); im.filepath_raw = TEX; im.file_format = 'PNG'; im.save()
log.write("texture %s mean %.3f min %.3f max %.3f\n" % (TEX, img.mean(), img.min(), img.max()))

bpy.ops.wm.open_mainfile(filepath=os.path.join(W, "tiles_example_src.blend"))
ref_mod = bpy.data.objects["tiles_01_ramp"].modifiers["Solidify"]
mod_props = {p.identifier: getattr(ref_mod, p.identifier) for p in ref_mod.bl_rna.properties if not p.is_readonly and p.identifier not in ("name",)}
outline = bpy.data.materials["Outline"]
tex_img = bpy.data.images.load(TEX)

def body_material(name):
    mat = bpy.data.materials.new("Masonry_" + name); mat.use_nodes = True
    nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = tex_img
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1.0
    nt.links.new(t.outputs["Color"], mix.inputs[6]); mix.inputs[7].default_value = TINT
    # albedo texture removed (bump-only look); flat light grey fallback
    bsdf.inputs["Roughness"].default_value = 1.0; bsdf.inputs["Metallic"].default_value = 0.0
    return mat

def glb_info(path):
    with open(path, 'rb') as f:
        f.read(12); ln, _ = struct.unpack('<II', f.read(8)); js = json.loads(f.read(ln))
    return [n.get('name') for n in js.get('nodes', [])], [(m.get('name'), m.get('pbrMetallicRoughness', {}).get('baseColorFactor'), 'baseColorTexture' in m.get('pbrMetallicRoughness', {})) for m in js.get('materials', [])]

for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
for name, grp, (cx, cy) in TILES:
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.wm.obj_import(filepath=os.path.join(W, "obj_long", grp + ".obj"), forward_axis='Y', up_axis='Z')
    objs = [o for o in bpy.context.selected_objects if o.type == 'MESH']
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    me = o.data
    for v in me.vertices:
        v.co.x -= cx; v.co.z -= (-cy)
        if name.endswith('-mirror'): v.co.x = -v.co.x
    if name.endswith('-mirror'): me.flip_normals()
    # box-projected UVs in native metres (OBJ frame: x, y up, z)
    uv = me.uv_layers.new(name="UVMap") if not me.uv_layers else me.uv_layers[0]
    for p in me.polygons:
        n = p.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            if ax == 1: u, w = c.x, c.z
            elif ax == 0: u, w = c.z, c.y
            else: u, w = c.x, c.y
            uv.data[li].uv = (u / REPEAT, w / REPEAT)
    o.rotation_euler = (math.pi / 2, 0, 0); o.location = (-HALF, -HALF, 0)
    me.materials.clear(); me.materials.append(body_material(name)); me.materials.append(outline)
    for p in me.polygons: p.material_index = 0
    mod = o.modifiers.new("Solidify", 'SOLIDIFY')
    for k, val in mod_props.items():
        try: setattr(mod, k, val)
        except Exception: pass
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="Solidify")
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
    parts = [ob for ob in bpy.data.objects if ob.type == 'MESH']
    for ob in parts:
        ob.name = "outline" if ob.data.materials and ob.data.materials[0] and ob.data.materials[0].name.startswith("Outline") and len([pp for pp in ob.data.polygons]) else ob.name
    for ob in parts:
        if ob.name != "outline": ob.name = "body"
    tris = sum(len(p.vertices) - 2 for ob in parts for p in ob.data.polygons)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in parts: ob.select_set(True)
    path = os.path.join(OUT, f"tile32-{name}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='AUTO', export_tangents=True, export_normals=True)  # note: re-run tilework\strip_albedo.py afterwards to drop the albedo texture
    nodes, mats = glb_info(path)
    log.write(f"{name}: {os.path.getsize(path)} bytes, {tris} tris, nodes {nodes}, materials {mats}\n")
log.close()
