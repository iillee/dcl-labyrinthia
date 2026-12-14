
import bpy, os, sys, bmesh
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\assets\models\tiles32"
log = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\add_collider.txt", "w")
for fn in sorted(os.listdir(D)):
    if not fn.endswith(".glb"): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(D, fn))
    names = [o.name for o in bpy.data.objects]
    if any(n.endswith("_collider") for n in names):
        log.write("%s already has collider, skipped\n" % fn); continue
    ol = bpy.data.objects.get("outline")
    if ol is None:
        log.write("%s NO outline object %s\n" % (fn, names)); continue
    col = ol.copy(); col.data = ol.data.copy()
    col.name = "tile_collider"; col.data.name = "tile_collider"
    bpy.context.scene.collection.objects.link(col)
    for c in ol.users_collection:
        if col.name not in c.objects: c.objects.link(col)
    col.data.materials.clear()
    bm = bmesh.new(); bm.from_mesh(col.data)
    bmesh.ops.reverse_faces(bm, faces=bm.faces)   # outline hull is inverted; flip back to outward-facing solid
    bm.to_mesh(col.data); bm.free()
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.join(D, fn), export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='AUTO', export_tangents=True, export_normals=True)
    log.write("%s ok tris=%d objs=%s\n" % (fn, len(col.data.polygons), [o.name for o in bpy.data.objects]))
log.close()
