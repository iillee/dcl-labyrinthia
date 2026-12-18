import bpy, os, math, bmesh
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
SRC = os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb")
MAG = os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile-magenta.glb")
OUTDIR = os.path.join(W, "pinkzone_magenta_out"); os.makedirs(OUTDIR, exist_ok=True)

# ---------- 1. lip outline ring on the magenta variant ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=MAG)
objs = {o.name.split('.')[0]: o for o in bpy.data.objects if o.type == 'MESH'}
print("magenta nodes", sorted(objs))
outline = objs['outline']
omat = [s.material for s in outline.material_slots if s.material][0]
print("outline material", omat.name, "roughness", [round(n.inputs['Roughness'].default_value, 3) for n in omat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'] if omat.use_nodes else None)
R = 6.02          # body rim radius (native)
WID = 0.107       # seam width between two tiles (native), measured earlier
Z0 = 0.192 + 0.002
Z1 = Z0 + 0.004
N = 96
ri = R - WID / 2; ro = R + WID / 2
verts = []; faces = []
for i in range(N):
    a = 2 * math.pi * i / N
    c, s = math.cos(a), math.sin(a)
    verts += [(ri * c, ri * s, Z0), (ro * c, ro * s, Z0), (ri * c, ri * s, Z1), (ro * c, ro * s, Z1)]
for i in range(N):
    a = 4 * i; b = 4 * ((i + 1) % N)
    faces.append((a + 2, b + 2, b + 3, a + 3))   # top
    faces.append((a + 0, a + 1, b + 1, b + 0))   # bottom
    faces.append((a + 1, b + 1, b + 3, a + 3))   # outer wall
    faces.append((a + 0, a + 2, b + 2, b + 0))   # inner wall
me = bpy.data.meshes.new("bowl_lip_outline")
me.from_pydata(verts, [], faces); me.update()
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(me); bm.free()
ring = bpy.data.objects.new("bowl_lip_outline", me)
bpy.context.scene.collection.objects.link(ring)
me.materials.append(omat)
bpy.ops.object.select_all(action='DESELECT')
outline.select_set(True); ring.select_set(True)
bpy.context.view_layer.objects.active = outline
bpy.ops.object.join()
print("outline polys after ring", len(outline.data.polygons))
bpy.ops.object.select_all(action='SELECT')
dst = os.path.join(OUTDIR, "pinkzone-tile-magenta.glb")
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_tangents=True, export_normals=True)
print("saved", dst, os.path.getsize(dst))

# ---------- 2. flat orange filler: original tile with the bowl lifted flat ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    mw = o.matrix_world; inv = mw.inverted()
    topz = 0.192 if o.name.startswith('body') else 0.25
    n = 0
    for v in o.data.vertices:
        p = mw @ v.co
        if math.hypot(p.x, p.y) < 6.1 and -2.0 < p.z < topz - 1e-4:
            p.z = topz; v.co = inv @ p; n += 1
    o.data.update()
    pts = [mw @ v.co for v in o.data.vertices]
    inner = [p.z for p in pts if math.hypot(p.x, p.y) < 6.1 and p.z > -2.0]
    print("flat", o.name, "lifted", n, "inner z", round(min(inner), 3), round(max(inner), 3), "top", round(max(p.z for p in pts), 3))
bpy.ops.object.select_all(action='SELECT')
dst2 = os.path.join(OUTDIR, "pinkzone-tile-flat.glb")
bpy.ops.export_scene.gltf(filepath=dst2, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_tangents=True, export_normals=True)
print("saved", dst2, os.path.getsize(dst2))
