
import bpy, os, json, struct
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\assets\models\tiles32"
log = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\strip_albedo_log.txt", "w")
for f in sorted(os.listdir(D)):
    if not f.endswith('.glb'): continue
    p = os.path.join(D, f)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=p)
    for m in bpy.data.materials:
        if not m.name.startswith("Masonry") or not m.use_nodes: continue
        nt = m.node_tree; bsdf = nt.nodes.get("Principled BSDF")
        for l in list(nt.links):
            if l.to_socket == bsdf.inputs["Base Color"] or l.to_node.bl_idname in ('ShaderNodeMix', 'ShaderNodeTexImage'): nt.links.remove(l)
        bsdf.inputs["Base Color"].default_value = (0.80, 0.80, 0.82, 1.0)
    sel = [o for o in bpy.data.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in sel: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', use_selection=True, export_yup=True, export_tangents=True, export_normals=True)
    b = open(p, 'rb').read(); jl, _ = struct.unpack('<II', b[12:20]); js = json.loads(b[20:20+jl])
    mats = [(m.get('name'), m.get('pbrMetallicRoughness', {}).get('baseColorFactor'), 'baseColorTexture' in m.get('pbrMetallicRoughness', {})) for m in js.get('materials', [])]
    attrs = [sorted(pr['attributes'].keys()) for n in js['nodes'] if n.get('name') == 'body' for pr in js['meshes'][n['mesh']]['primitives']]
    log.write("%s %d bytes nodes=%s mats=%s body attrs=%s images=%d\n" % (f, len(b), [n.get('name') for n in js['nodes']], mats, attrs, len(js.get('images', []))))
log.close()
