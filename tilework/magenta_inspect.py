import bpy, os, json, struct, math
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
path = os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb")
data = open(path, 'rb').read()
ln = struct.unpack('<I', data[12:16])[0]
j = json.loads(data[20:20+ln])
print("nodes", [(n.get('name'), n.get('mesh')) for n in j['nodes']])
print("materials", json.dumps(j.get('materials')))
print("images", len(j.get('images', [])), "textures", len(j.get('textures', [])))
for i, m in enumerate(j['meshes']):
    print("mesh", i, m.get('name'), [(p.get('material'), list(p['attributes'].keys())) for p in m['primitives']])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=path)
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    mw = o.matrix_world; me = o.data
    print("obj", o.name, "mats", [s.material.name for s in o.material_slots], "polys", len(me.polygons), "uv", [u.name for u in me.uv_layers])
    if not o.name.startswith('body'): continue
    bowl = []; rim = []
    for f in me.polygons:
        vs = [mw @ me.vertices[i].co for i in f.vertices]
        rs = [math.hypot(v.x, v.y) for v in vs]
        n = (mw.to_3x3() @ f.normal).normalized()
        if max(rs) < 6.1 and max(v.z for v in vs) < 0.19 and min(v.z for v in vs) > -1.0:
            bowl.append((f.index, round(min(rs),2), round(max(rs),2), round(min(v.z for v in vs),3), round(max(v.z for v in vs),3), round(n.z,2), f.material_index))
    print("bowl candidate faces", len(bowl))
    for b in bowl: print("  ", b)
    # faces touching rim radius ~6.02 with some verts at top
    for f in me.polygons:
        vs = [mw @ me.vertices[i].co for i in f.vertices]
        rs = [math.hypot(v.x, v.y) for v in vs]
        if min(rs) < 6.05 and max(rs) > 6.05 and max(v.z for v in vs) > -1.0:
            n = (mw.to_3x3() @ f.normal).normalized()
            rim.append((f.index, round(min(rs),2), round(max(rs),2), round(min(v.z for v in vs),3), round(max(v.z for v in vs),3), round(n.z,2)))
    print("rim-crossing faces", len(rim))
    for b in rim: print("  ", b)
