import bpy, os, math
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    return {o.name.split('.')[0]: o for o in bpy.data.objects if o.type == 'MESH'}
def prof(o, axis, edge_val, tol=0.05):
    mw = o.matrix_world
    pts = [mw @ v.co for v in o.data.vertices]
    sel = [p for p in pts if abs(p[axis] - edge_val) < tol]
    return sel
for name in ['tiles32', 'tiles32_tall']:
    objs = load(os.path.join(D, 'assets', 'models', name, 'tile32-straight.glb'))
    b = objs['body']
    mw = b.matrix_world
    pts = [mw @ v.co for v in b.data.vertices]
    print('==', name, 'straight body bounds z', round(min(p.z for p in pts),3), round(max(p.z for p in pts),3))
    # straight runs along Y; edge at y = +-16
    for yv in (16.0, -16.0):
        sel = [p for p in pts if abs(p.y - yv) < 0.05]
        zs = sorted(set(round(p.z, 3) for p in sel))
        print('   edge y', yv, 'n', len(sel), 'z values', zs)
objs = load(os.path.join(D, 'assets', 'models', 'pinkzone', 'pinkzone-tile.glb'))
b = objs['body']
mw = b.matrix_world
pts = [mw @ v.co for v in b.data.vertices]
print('== pink body bounds', [round(min(p[i] for p in pts),3) for i in range(3)], [round(max(p[i] for p in pts),3) for i in range(3)])
for ax, val in ((0, 11.0), (0, -11.0), (1, 10.853), (1, -10.853)):
    sel = [p for p in pts if abs(p[ax] - val) < 0.05]
    zs = sorted(set(round(p.z, 3) for p in sel))
    print('   edge axis', ax, val, 'n', len(sel), 'z', zs)
# outline too
o = objs['outline']; mw = o.matrix_world
pts = [mw @ v.co for v in o.data.vertices]
for ax, val in ((0, 11.0), (0, -11.0), (1, 10.853), (1, -10.853)):
    sel = [p for p in pts if abs(p[ax] - val) < 0.06]
    zs = sorted(set(round(p.z, 3) for p in sel))
    print('   outline edge axis', ax, val, 'n', len(sel), 'z', zs)
