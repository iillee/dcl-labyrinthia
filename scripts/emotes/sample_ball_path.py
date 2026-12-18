# Per-frame orb path for the scene: ball follows the hands' midpoint between the keyed grip frames.
import bpy, sys, json
a = sys.argv[sys.argv.index("--")+1:]
bpy.ops.wm.open_mainfile(filepath=a[0]); d = json.load(open(a[1])); sc = bpy.context.scene
arm = [o for o in sc.objects if o.type == 'ARMATURE'][0]
def mid(f):
    sc.frame_set(f); bpy.context.view_layer.update()
    m = lambda n: arm.matrix_world @ arm.pose.bones[n].head
    return (m("Avatar_LeftHandMiddle1") + m("Avatar_RightHandMiddle1")) / 2
keys = sorted(int(k) for k in d["ball"]); grip = [k for k in keys if k >= 15]
from mathutils import Vector
off = {k: Vector(d["ball"][str(k)]) - mid(k) for k in grip}
out = []
for f in range(1, d["frames"] + 1):
    if f < grip[0]:
        lo = max(k for k in keys if k <= f); hi = min(k for k in keys if k >= f)
        t = 0 if hi == lo else (f - lo) / (hi - lo); p = Vector(d["ball"][str(lo)]).lerp(Vector(d["ball"][str(hi)]), t)
    else:
        lo = max(k for k in grip if k <= f); his = [k for k in grip if k >= f]; hi = his[0] if his else lo
        t = 0 if hi == lo else (f - lo) / (hi - lo); p = mid(f) + off[lo].lerp(off[hi], t)
    out.append([round(-p.y, 3), round(p.z, 3)])
print("PATH " + json.dumps(out, separators=(",", ":")))
