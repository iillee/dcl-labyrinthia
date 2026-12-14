
import bpy, sys, glob, os
from mathutils import Vector
out = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\inspect_blend.txt", "w")
def dump(tag):
    for o in bpy.context.scene.objects:
        if o.type != 'MESH':
            out.write(f"  {tag} {o.name} type={o.type} loc={tuple(round(v,3) for v in o.location)}\n"); continue
        cs = [o.matrix_world @ Vector(c) for c in o.bound_box]
        mn = [round(min(c[i] for c in cs),3) for i in range(3)]; mx = [round(max(c[i] for c in cs),3) for i in range(3)]
        mats = [m.name for m in o.data.materials if m]
        out.write(f"  {tag} {o.name} loc={tuple(round(v,3) for v in o.location)} rot={tuple(round(v,3) for v in o.rotation_euler)} scale={tuple(round(v,3) for v in o.scale)} min={mn} max={mx} verts={len(o.data.vertices)} mats={mats} coll={[c.name for c in o.users_collection]}\n")
out.write("== blend\n")
bpy.ops.wm.open_mainfile(filepath=r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\tiles_example_src.blend")
dump("blend")
for m in bpy.data.materials:
    imgs=[n.image.name+f" {n.image.size[0]}x{n.image.size[1]}" for n in (m.node_tree.nodes if m.node_tree else []) if n.type=='TEX_IMAGE' and n.image]
    out.write(f"  mat {m.name} users={m.users} imgs={imgs}\n")
for f in sorted(glob.glob(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\assets\models\*.glb")):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f)
    out.write("== " + os.path.basename(f) + "\n")
    dump("glb")
    for m in bpy.data.materials:
        imgs=[n.image.name+f" {n.image.size[0]}x{n.image.size[1]}" for n in (m.node_tree.nodes if m.node_tree else []) if n.type=='TEX_IMAGE' and n.image]
        out.write(f"  mat {m.name} imgs={imgs}\n")
out.close()
