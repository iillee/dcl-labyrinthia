import bpy, os, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb"))
objs = {o.name.split('.')[0]: o for o in bpy.data.objects if o.type == 'MESH'}
for nm in ("body", "outline"):
    ob = objs[nm]; mw = ob.matrix_world
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.transform(mw)
    bvh = BVHTree.FromBMesh(bm)
    print("==", nm)
    for axis in ("x", "y"):
        row = []
        t = -11.0
        while t <= 11.001:
            o = Vector((0, t, 5)) if axis == "x" else Vector((t, 0, 5))
            hit = bvh.ray_cast(o, Vector((0, 0, -1)))
            row.append((round(t, 2), None if hit[0] is None else round(hit[0].z, 3)))
            t += 0.5
        print("  along", axis, "=0" if axis=="x" else "", row)
    bm.free()
# bowl cross-section: z of body top vs radius along y axis positive
