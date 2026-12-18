"""make_putdown_emote.py - put-down clip = the pickup clip played backwards (same keys, mirrored in time).
blender --background --python make_putdown_emote.py -- --in out/pickup.blend --out out/key_putdown_emote.glb [--blend out/putdown.blend]"""
import bpy, sys, os
TK = "/workspace/labyrinthia/rollanim/dcl-blender-toolkit"
sys.path.insert(0, os.path.join(TK, "scripts"))
import build
z = build.build_zip(build.read_bl_info_version())
bpy.ops.preferences.addon_install(filepath=z, overwrite=True)
bpy.ops.preferences.addon_enable(module="decentraland_tools")
from decentraland_tools.ops.validate_emote import run_emote_validation
a = sys.argv[sys.argv.index('--')+1:]
src = a[a.index('--in')+1]; out = a[a.index('--out')+1]
bpy.ops.wm.open_mainfile(filepath=src)
arm = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE'][0]
act = arm.animation_data.action
fs, fe = 1, 37
print('ACTION', act.name, fs, fe, 'actions', [x.name for x in bpy.data.actions])
for fc in act.fcurves:
    for kp in fc.keyframe_points:
        kp.co.x = fs + fe - kp.co.x
        kp.handle_left.x, kp.handle_right.x = fs + fe - kp.handle_right.x, fs + fe - kp.handle_left.x
        kp.handle_left_type, kp.handle_right_type = kp.handle_right_type, kp.handle_left_type
    fc.update()
act.name = 'KeyPutdown'
sc = bpy.context.scene; sc.frame_start, sc.frame_end = fs, fe
try:
    p = sc.dcl_tools; p.emote_start_frame = fs; p.emote_end_frame = fe
except Exception as e: print('props', e)
if '--blend' in a: bpy.ops.wm.save_as_mainfile(filepath=a[a.index('--blend')+1])
v = run_emote_validation(bpy.context); print('VALIDATE', v['errors'], v['warnings'], v['metrics'].get('duration_s'))
print('EXPORT', bpy.ops.object.export_emote_glb('EXEC_DEFAULT', filepath=out))
