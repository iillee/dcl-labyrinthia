import bpy, os, math
from collections import Counter, defaultdict
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"))
o = [o for o in bpy.data.objects if o.type=='MESH' and o.name.startswith('body')][0]
mw = o.matrix_world; me = o.data
groups = defaultdict(list)
for f in me.polygons:
    vs = [mw @ me.vertices[i].co for i in f.vertices]
    rs = [math.hypot(v.x, v.y) for v in vs]
    if min(v.z for v in vs) > -1.0 and max(rs) < 6.6:
        key = tuple(sorted(tuple(round(c, 3) for c in v) for v in vs))
        groups[key].append((f.index, tuple(round(c,2) for c in (mw.to_3x3() @ f.normal).normalized())))
print("bowl faces", sum(len(v) for v in groups.values()), "unique shapes", len(groups), "multiplicity", Counter(len(v) for v in groups.values()))
for k, v in list(groups.items())[:4]: print(v)
