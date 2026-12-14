
import bpy, math
from mathutils import Vector
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
for mode in ['bump', 'flat']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=8)
    o = bpy.context.active_object
    m = bpy.data.materials.new("m"); m.use_nodes = True; o.data.materials.append(m)
    nt = m.node_tree; bsdf = nt.nodes["Principled BSDF"]; bsdf.inputs["Base Color"].default_value = (1, .66, .62, 1); bsdf.inputs["Roughness"].default_value = .7
    if mode == 'bump':
        img = bpy.data.images.load(D + r"\assets\textures\masonry_bump_medium.png"); img.colorspace_settings.name = 'Non-Color'
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = img
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(t.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
    except Exception: sc.render.engine = 'BLENDER_EEVEE'
    sun = bpy.data.lights.new("s", 'SUN'); sun.energy = 5; so = bpy.data.objects.new("s", sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(80), 0, 0)
    cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co
    co.location = (0, -6, 4); co.rotation_euler = (Vector((0, 0, 0)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = D + r"\docs\plane-%s.png" % mode
    bpy.ops.render.render(write_still=True)
