import bpy, os, json, struct, math
from collections import Counter
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
A = os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb")
Bn = os.path.join(W, "pinkzone_magenta_out", "pinkzone-tile-magenta.glb")
def js(path):
    data = open(path, 'rb').read(); ln = struct.unpack('<I', data[12:16])[0]
    return json.loads(data[20:20+ln])
j = js(Bn)
print("nodes", [(n.get('name'), n.get('mesh')) for n in j['nodes']])
print("materials", json.dumps(j.get('materials')))
def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    out = {}
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        mw = o.matrix_world
        tris = []
        me = o.data
        me.calc_loop_triangles()
        for t in me.loop_triangles:
            tris.append(tuple(sorted(tuple(round(c, 4) for c in (mw @ me.vertices[i].co)) for i in t.vertices)))
        pts = [mw @ v.co for v in me.vertices]
        out[o.name.split('.')[0]] = (Counter(tris), [round(min(p[i] for p in pts),4) for i in range(3)], [round(max(p[i] for p in pts),4) for i in range(3)], [s.material.name if s.material else None for s in o.material_slots])
    return out
a = load(A); b = load(Bn)
for k in a:
    print(k, "orig tris", sum(a[k][0].values()), "bounds", a[k][1], a[k][2], a[k][3])
for k in b:
    print(k, "new tris", sum(b[k][0].values()), "bounds", b[k][1], b[k][2], b[k][3])
comb = b['body'][0] + b['bowl'][0]
print("body+bowl triangles identical to original body:", comb == a['body'][0])
for k in ('outline', 'tile_collider'):
    print(k, "identical:", a[k][0] == b[k][0])
