import bpy, os
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    return {o.name.split('.')[0]: o for o in bpy.data.objects if o.type == 'MESH'}
for name, t in [('tiles32','straight'), ('tiles32_tall','straight'), ('tiles32','cross'), ('tiles32_tall','cross')]:
    objs = load(os.path.join(D, 'assets', 'models', name, 'tile32-%s.glb' % t))
    o = objs['outline']; mw = o.matrix_world
    pts = [mw @ v.co for v in o.data.vertices]
    mn = [min(p[i] for p in pts) for i in range(3)]; mx = [max(p[i] for p in pts) for i in range(3)]
    print('==', name, t, 'outline bounds', [round(v,3) for v in mn], [round(v,3) for v in mx])
    for ax in (0, 1):
        for val in (mn[ax], mx[ax]):
            sel = [p for p in pts if abs(p[ax] - val) < 0.05]
            zs = sorted(set(round(p.z, 3) for p in sel))
            print('   edge axis', ax, round(val,3), 'n', len(sel), 'z', zs)
