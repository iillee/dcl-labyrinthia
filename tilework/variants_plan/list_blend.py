import bpy
for c in bpy.data.collections:
    print("COL", c.name, len(c.objects))
for o in bpy.data.objects:
    if o.type == "MESH":
        print("OBJ", o.name, "parent=" + (o.parent.name if o.parent else "-"), tuple(round(v, 2) for v in o.location), tuple(round(v, 1) for v in o.dimensions), "faces", len(o.data.polygons), [m.name for m in o.data.materials if m])
    else:
        print("OBJ", o.name, o.type, tuple(round(v, 2) for v in o.location))
for m in bpy.data.materials:
    print("MAT", m.name, "backface_cull", m.use_backface_culling)
