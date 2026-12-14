
import bpy, os, math
from mathutils import Vector
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
OUT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\assets\models\tiles32"
os.makedirs(OUT, exist_ok=True)
log = open(os.path.join(W, "build_glb_log.txt"), "w")
# name, obj group, SketchUp cell centre (x, y)
TILES = [
  ("cross",        "Group_7", (0, 0)),
  ("straight",     "Group_8", (0, -48)),
  ("ramp",         "Group_9", (0, -96)),
  ("fork",         "Group_6", (0, 48)),
  ("turn",         "Group_5", (0, 96)),
  ("transition-a", "Group_4", (0, 144)),
  ("transition-b", "Group_3", (0, 192)),
  ("transition-a-mirror", "Group_4", (0, 144)),
]
HALF = 16.0
bpy.ops.wm.open_mainfile(filepath=os.path.join(W, "tiles_example_src.blend"))
ref_mod = bpy.data.objects["tiles_01_ramp"].modifiers["Solidify"]
mod_props = {p.identifier: getattr(ref_mod, p.identifier) for p in ref_mod.bl_rna.properties if not p.is_readonly and p.identifier not in ("name",)}
front_ref = bpy.data.materials["FrontColor.002"]
outline = bpy.data.materials["Outline"]
ref_obj = bpy.data.objects["tiles_01_cross"]
log.write(f"ref cross rot={tuple(ref_obj.rotation_euler)} loc={tuple(ref_obj.location)}\n")
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for name, grp, (cx, cy) in TILES:
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.wm.obj_import(filepath=os.path.join(W, "obj", grp + ".obj"), forward_axis='Y', up_axis='Z')
    objs = [o for o in bpy.context.selected_objects if o.type == 'MESH']
    if len(objs) != 1:
        log.write(f"{name}: expected 1 mesh, got {len(objs)}\n")
        if not objs: continue
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active or objs[0]
    o.name = "tiles32_" + name
    me = o.data
    # Mesh data is raw OBJ coords (SketchUp x, z, -y). Centre the cell on the origin like the example tiles.
    for v in me.vertices:
        v.co.x -= cx
        v.co.z -= (-cy)
        if name.endswith('-mirror'): v.co.x = -v.co.x
    if name.endswith('-mirror'): me.flip_normals()
    o.rotation_euler = (math.pi / 2, 0, 0)
    o.location = (-HALF, -HALF, 0)
    me.materials.clear()
    fm = front_ref.copy(); fm.name = "FrontColor_" + name
    me.materials.append(fm)
    me.materials.append(outline)
    for p in me.polygons: p.material_index = 0
    m = o.modifiers.new("Solidify", 'SOLIDIFY')
    for k, val in mod_props.items():
        try: setattr(m, k, val)
        except Exception as e: pass
    bpy.context.view_layer.update()
    cs = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = [round(min(c[i] for c in cs), 3) for i in range(3)]; mx = [round(max(c[i] for c in cs), 3) for i in range(3)]
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    path = os.path.join(OUT, f"tile32-{name}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
    log.write(f"{name} <- {grp}.obj  world min={mn} max={mx} -> {path} {os.path.getsize(path)} bytes\n")
log.close()
