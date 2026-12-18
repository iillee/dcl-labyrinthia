import bpy, os, math
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(D, "assets", "models", "pinkzone", "pinkzone-tile.glb")
TOP = 0.25
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
log = []
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    mw = o.matrix_world; inv = mw.inverted()
    moved = 0; before_floor = 1e9; after_floor = 1e9
    rim_r = None
    for v in o.data.vertices:
        p = mw @ v.co
        r = math.hypot(p.x, p.y)
        if r < 6.6 and p.z > -2.2:
            if rim_r is None or r > rim_r: rim_r = r
    for v in o.data.vertices:
        p = mw @ v.co
        r = math.hypot(p.x, p.y)
        if r < 6.6 and p.z > -2.2 and r < rim_r - 0.05:
            before_floor = min(before_floor, p.z)
            p.z = TOP + (p.z - TOP) * 0.5
            after_floor = min(after_floor, p.z)
            v.co = inv @ p
            moved += 1
    o.data.update()
    log.append("%s moved %d rim_r %.2f floor %.3f -> %.3f" % (o.name, moved, rim_r, before_floor, after_floor))
# check underside clearance: min z of non-bowl vertices under the bowl area (r<6.6) vs floor
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    mw = o.matrix_world
    pts = [mw @ v.co for v in o.data.vertices]
    under = [p.z for p in pts if math.hypot(p.x, p.y) < 6.6 and p.z < -2.2]
    bowl = [p.z for p in pts if math.hypot(p.x, p.y) < 6.0 and -2.2 < p.z < 0.26]
    log.append("%s underside under bowl max z %.3f ; bowl lowest %.3f ; top %.3f" % (o.name, max(under) if under else float('nan'), min(bowl), max(p.z for p in pts)))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=SRC, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='AUTO', export_tangents=True, export_normals=True)
log.append("saved %d bytes" % os.path.getsize(SRC))
open(os.path.join(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework", "bowl_half_log.txt"), "w").write("\n".join(log))
