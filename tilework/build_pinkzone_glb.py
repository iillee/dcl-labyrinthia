import bpy, os, math, json, struct, bmesh
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
OUTD = os.path.join(D, "assets", "models", "pinkzone"); os.makedirs(OUTD, exist_ok=True)
OUT = os.path.join(OUTD, "pinkzone-tile.glb")
log = []
bpy.ops.wm.open_mainfile(filepath=os.path.join(W, "tiles_example_src.blend"))
ref_mod = bpy.data.objects["tiles_01_ramp"].modifiers["Solidify"]
mod_props = {p.identifier: getattr(ref_mod, p.identifier) for p in ref_mod.bl_rna.properties if not p.is_readonly and p.identifier not in ("name",)}
outline = bpy.data.materials["Outline"]
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.wm.obj_import(filepath=os.path.join(W, "obj_03", "g8_Difference.obj"), forward_axis='Y', up_axis='Z')
objs = [o for o in bpy.context.selected_objects if o.type == 'MESH']
log.append("imported %d objects" % len(objs))
bpy.context.view_layer.objects.active = objs[0]
if len(objs) > 1: bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
me = o.data
# centre on its own footprint (OBJ frame: x, y = up, z = -skp y)
xs = [v.co.x for v in me.vertices]; zs = [v.co.z for v in me.vertices]
cx = (min(xs) + max(xs)) / 2; cz = (min(zs) + max(zs)) / 2
log.append("footprint centre in obj frame x=%.3f z=%.3f ; x range %.3f..%.3f, z range %.3f..%.3f, up %.3f..%.3f" % (cx, cz, min(xs), max(xs), min(zs), max(zs), min(v.co.y for v in me.vertices), max(v.co.y for v in me.vertices)))
for v in me.vertices:
    v.co.x -= cx; v.co.z -= cz
REPEAT = 4.0
uv = me.uv_layers.new(name="UVMap") if not me.uv_layers else me.uv_layers[0]
for p in me.polygons:
    n = p.normal; ax = max(range(3), key=lambda i: abs(n[i]))
    for li in p.loop_indices:
        c = me.vertices[me.loops[li].vertex_index].co
        if ax == 1: u, w = c.x, c.z
        elif ax == 0: u, w = c.z, c.y
        else: u, w = c.x, c.y
        uv.data[li].uv = (u / REPEAT, w / REPEAT)
o.rotation_euler = (math.pi / 2, 0, 0); o.location = (0, 0, 0)
body = bpy.data.materials.new("Masonry_pinkzone"); body.use_nodes = True
bs = body.node_tree.nodes["Principled BSDF"]
bs.inputs["Base Color"].default_value = (0.80, 0.80, 0.82, 1.0); bs.inputs["Roughness"].default_value = 1.0; bs.inputs["Metallic"].default_value = 0.0
me.materials.clear(); me.materials.append(body); me.materials.append(outline)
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
    ob.name = "outline" if (ob.data.materials and ob.data.materials[0] and ob.data.materials[0].name.startswith("Outline")) else "body"
ol = [ob for ob in parts if ob.name == "outline"][0]
col = ol.copy(); col.data = ol.data.copy(); col.name = "tile_collider"; col.data.name = "tile_collider"
bpy.context.scene.collection.objects.link(col)
col.data.materials.clear()
bm = bmesh.new(); bm.from_mesh(col.data); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(col.data); bm.free()
bpy.context.view_layer.update()
for ob in [x for x in bpy.data.objects if x.type == 'MESH']:
    pts = [ob.matrix_world @ v.co for v in ob.data.vertices]
    mn = [round(min(p[i] for p in pts), 3) for i in range(3)]; mx = [round(max(p[i] for p in pts), 3) for i in range(3)]
    log.append("%s tris=%d blender min=%s max=%s" % (ob.name, sum(len(p.vertices)-2 for p in ob.data.polygons), mn, mx))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='AUTO', export_tangents=True, export_normals=True)
b = open(OUT, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; js = json.loads(b[20:20+jl])
log.append("glb %d bytes nodes=%s mats=%s images=%d" % (len(b), [n.get('name') for n in js['nodes']], [m.get('name') for m in js.get('materials', [])], len(js.get('images', []))))
for n in js['nodes']:
    if 'mesh' not in n: continue
    mn = [1e9]*3; mx = [-1e9]*3
    for pr in js['meshes'][n['mesh']]['primitives']:
        a = js['accessors'][pr['attributes']['POSITION']]
        for k in range(3): mn[k] = min(mn[k], a['min'][k]); mx[k] = max(mx[k], a['max'][k])
    log.append("  node %s t=%s r=%s local min=%s max=%s" % (n.get('name'), n.get('translation'), [round(x,3) for x in n.get('rotation', [])], [round(x,3) for x in mn], [round(x,3) for x in mx]))
open(os.path.join(W, "pinkzone_glb_log.txt"), "w").write("\n".join(log))
