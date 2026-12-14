
import bpy
from mathutils import Vector
out = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\inspect_blend2.txt", "w")
bpy.ops.wm.open_mainfile(filepath=r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\tiles_example_src.blend")
for o in bpy.data.objects:
    out.write(f"{o.name} type={o.type} parent={o.parent.name if o.parent else None} mods={[ (m.type, m.name, getattr(m,'thickness',None), getattr(m,'use_flip_normals',None), getattr(m,'material_offset',None), getattr(m,'use_rim',None)) for m in o.modifiers]} hide_render={o.hide_render} hide_viewport={o.hide_viewport}\n")
    if o.type=='MESH':
        me=o.data
        # local bbox of mesh data
        xs=[v.co.x for v in me.vertices]; ys=[v.co.y for v in me.vertices]; zs=[v.co.z for v in me.vertices]
        out.write(f"   mesh local x[{min(xs):.3f},{max(xs):.3f}] y[{min(ys):.3f},{max(ys):.3f}] z[{min(zs):.3f},{max(zs):.3f}] polys={len(me.polygons)} slots={[s.material.name if s.material else None for s in o.material_slots]}\n")
        if 'ramp' in o.name:
            top=[(o.matrix_world@v.co) for v in me.vertices]
            hi=max(top,key=lambda p:p.z); out.write(f"   ramp highest world pt {tuple(round(c,3) for c in hi)}\n")
for m in bpy.data.materials:
    if m.users==0: continue
    bsdf = m.node_tree.nodes.get('Principled BSDF') if m.node_tree else None
    col = tuple(round(c,3) for c in bsdf.inputs['Base Color'].default_value) if bsdf else None
    out.write(f"mat {m.name} use_nodes={m.use_nodes} base={col} diffuse={tuple(round(c,3) for c in m.diffuse_color)} backface={m.use_backface_culling} blend={getattr(m,'surface_render_method',None)} nodes={[n.type for n in m.node_tree.nodes] if m.node_tree else None}\n")
out.write(f"collections={[ (c.name,[o.name for o in c.objects]) for c in bpy.data.collections]}\n")
out.close()
