import bpy, os, math
from mathutils import Vector
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
O = os.path.join(W, "obj_03")
bpy.ops.wm.read_factory_settings(use_empty=True)
log = []
for f in ["g8_Difference.obj", "g13_Difference_1.obj", "g6_Group_8.obj"]:
    bpy.ops.wm.obj_import(filepath=os.path.join(O, f), forward_axis='Y', up_axis='Z')
    objs = [o for o in bpy.context.selected_objects if o.type == 'MESH']
    for o in objs:
        pts = [o.matrix_world @ v.co for v in o.data.vertices]
        mn = [min(p[i] for p in pts) for i in range(3)]; mx = [max(p[i] for p in pts) for i in range(3)]
        log.append("%s objs=%d verts=%d faces=%d min=%s max=%s mats=%s" % (f, len(objs), len(o.data.vertices), len(o.data.polygons), [round(v,3) for v in mn], [round(v,3) for v in mx], [m.name if m else None for m in o.data.materials]))
        # horizontal levels
        lv = {}
        for p in o.data.polygons:
            n = (o.matrix_world.to_3x3() @ p.normal).normalized()
            if abs(n.z) > 0.999:
                z = round((o.matrix_world @ p.center).z, 3)
                lv.setdefault((z, 'up' if n.z > 0 else 'down'), 0)
                lv[(z, 'up' if n.z > 0 else 'down')] += p.area
        for k in sorted(lv, reverse=True): log.append("    z=%s %s area=%.2f" % (k[0], k[1], lv[k]))
open(os.path.join(W, "obj_03_info.txt"), "w").write("\n".join(log))
