import bpy, os, json, struct
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
for path in (os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"), os.path.join(D, "assets", "models", "tiles32_tall", "tile32-straight.glb")):
    data = open(path, 'rb').read()
    ln = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20+ln])
    print("=====", os.path.basename(path))
    print(" nodes", [(n.get('name'), n.get('mesh'), n.get('children')) for n in j['nodes']])
    print(" materials", [(m.get('name'), m.get('pbrMetallicRoughness', {}).get('baseColorFactor'), m.get('alphaMode'), m.get('doubleSided')) for m in j.get('materials', [])])
    for i, m in enumerate(j['meshes']):
        print(" mesh", i, m.get('name'), [(p.get('material'), p.get('mode', 4), j['accessors'][p['attributes']['POSITION']]['count']) for p in m['primitives']])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        mw = o.matrix_world
        pts = [mw @ v.co for v in o.data.vertices]
        print("  obj", o.name, "parent", o.parent.name if o.parent else None, "mats", [s.material.name if s.material else None for s in o.material_slots], "bounds", [round(min(p[i] for p in pts),3) for i in range(3)], [round(max(p[i] for p in pts),3) for i in range(3)], "polys", len(o.data.polygons), "custom normals", o.data.has_custom_normals)
        # top region: faces near top
        topz = max(p.z for p in pts)
        ups = sum(1 for f in o.data.polygons if (mw.to_3x3() @ f.normal).normalized().z > 0.5)
        print("     upward faces", ups, "downward", sum(1 for f in o.data.polygons if (mw.to_3x3() @ f.normal).normalized().z < -0.5))
