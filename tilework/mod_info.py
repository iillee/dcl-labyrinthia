import bpy
bpy.ops.wm.open_mainfile(filepath=r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\tiles_example_src.blend")
for o in bpy.data.objects:
    for m in o.modifiers:
        if m.type == 'SOLIDIFY':
            print("MOD", o.name, {p.identifier: getattr(m, p.identifier) for p in m.bl_rna.properties if not p.is_readonly and p.identifier not in ('name',)})
    print("OBJ", o.name, o.type, [s.material.name if s.material else None for s in o.material_slots], tuple(round(v,3) for v in o.location), tuple(round(v,3) for v in o.rotation_euler))
for m in bpy.data.materials:
    if m.name.startswith("Outline"):
        b = m.node_tree.nodes.get("Principled BSDF") if m.use_nodes else None
        print("OUTMAT", m.name, m.use_backface_culling, tuple(b.inputs["Base Color"].default_value) if b else None)
