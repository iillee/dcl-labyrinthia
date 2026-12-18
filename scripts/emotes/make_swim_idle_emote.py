"""make_swim_idle_emote.py - Labyrinthia FULL-BODY tread-water idle loop (plays while standing still in the water).
blender --background --python make_swim_idle_emote.py -- --out swim_idle_emote.glb [--blend f]
"""
import bpy, sys, os, math
from mathutils import Matrix, Vector, Quaternion
TK=os.environ.get("TK", "/workspace/labyrinthia/rollanim/dcl-blender-toolkit")
sys.path.insert(0, os.path.join(TK, "scripts"))
import build
z = build.build_zip(build.read_bl_info_version())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_install(filepath=z, overwrite=True)
bpy.ops.preferences.addon_enable(module="decentraland_tools")
from decentraland_tools.ops.validate_emote import run_emote_validation
C = bpy.context
assert bpy.ops.object.import_dcl_rig("EXEC_DEFAULT") == {"FINISHED"}
arm = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
C.view_layer.objects.active = arm
EMOTE = os.environ.get("EMOTE", "Swim")
assert bpy.ops.object.create_emote_action("EXEC_DEFAULT", emote_name=EMOTE, create_prop_action=False) == {"FINISHED"}
P = arm.pose.bones
COG = "CTRL_Avatar_UpperBody"
SIDES = (("L", "Left"), ("R", "Right"))
def upd(): C.view_layer.update()
def wh(n): upd(); return arm.matrix_world @ P[n].head
def wt(n): upd(); return arm.matrix_world @ P[n].tail
def wmat(n): upd(); return arm.matrix_world @ P[n].matrix
def set_wmat(n, M): P[n].matrix = arm.matrix_world.inverted() @ M; upd()

import json, argparse
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()

ap.add_argument("--out", required=True)
ap.add_argument("--blend", default="")
ap.add_argument("--json", default="")
args = ap.parse_args(argv)

R_BALL = 0.30          # held orb radius (CONFIG.key.diameter 0.6)
BALL_FWD = 0.68        # orb centre this far in front of the feet at pickup (the scene stands the player there)
HOLD_HX = 0.14         # hands this far either side of the centre line under the held orb
HOLD_PALM_Z = 1.97     # palm height in the overhead hold
HOLD_Y = 0.0           # forward offset of the held orb (Blender -Y is forward)
HOLD_C = Vector((0, -HOLD_Y, HOLD_PALM_Z + math.sqrt(R_BALL**2 - HOLD_HX**2) + 0.01))

C.scene.frame_set(1); upd()
CTRLS = [b for b in P if not arm.data.bones[b.name].use_deform and b.name.startswith("CTRL_")]
idle = {b.name: (b.location.copy(), b.rotation_quaternion.copy(), b.rotation_euler.copy()) for b in CTRLS}
HAND_IDLE_ROT = {s: wmat("Avatar_%sHand" % side).to_3x3().normalized() for s, side in SIDES}
def basis(f, n):
    f = f.normalized(); n = (n - n.dot(f) * f).normalized(); return Matrix((f, n, f.cross(n))).transposed()
IDLE_B = {}
for s, side in SIDES:
    f0 = wh("Avatar_%sHandMiddle1" % side) - wh("Avatar_%sHand" % side)
    n0 = Vector((-1 if wh("Avatar_%sHand" % side).x > 0 else 1, 0, 0))
    IDLE_B[s] = basis(f0, n0)
SX = {s: (1 if wh("Avatar_%sHand" % side).x > 0 else -1) for s, side in SIDES}
IDLE_WRIST = {s: wh("Avatar_%sHand" % side).copy() for s, side in SIDES}
IDLE_ELBOW = {s: wh("Avatar_%sForeArm" % side).copy() for s, side in SIDES}
print("SIDE X", SX)

def reset_idle():
    for b in CTRLS:
        l, q, e = idle[b.name]; b.location, b.rotation_quaternion, b.rotation_euler = l.copy(), q.copy(), e.copy()
    setprops()

def setprops():
    P[COG]["FK > IK Leg L"] = 1.0; P[COG]["FK > IK Leg R"] = 1.0
    P[COG]["FK > IK Arm L"] = 1.0; P[COG]["FK > IK Arm R"] = 1.0
    P["CTRL_Avatar_Head"]["Inherit Rotation"] = 0.0
    upd()

def rotate_about(name, axis, deg, pivot):
    M = wmat(name); R = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-pivot)
    set_wmat(name, R @ M)
def move(name, d):
    M = wmat(name); M.translation = M.translation + Vector(d); set_wmat(name, M)
def rot_world(name, axis, deg):
    M = wmat(name); t = M.translation.copy(); M = Matrix.Rotation(math.radians(deg), 4, axis) @ M; M.translation = t; set_wmat(name, M)

# measured signs
setprops()
def sign(name, axis, val, pivot=None):
    snap = wmat(name).copy(); v0 = val()
    if pivot is None: rot_world(name, axis, 15)
    else: rotate_about(name, axis, 15, pivot)
    v1 = val(); set_wmat(name, snap); return 1 if v1 > v0 else -1
HIPS0 = wh("Avatar_Hips").copy()
SG = {"cog": sign(COG, 'X', lambda: -wh("Avatar_Head").y, HIPS0)}
for sp in ("CTRL_FK_Avatar_Spine", "CTRL_FK_Avatar_Spine1", "CTRL_FK_Avatar_Spine2"):
    SG[sp] = sign(sp, 'X', lambda: -wh("Avatar_Head").y)
SG["head"] = sign("CTRL_Avatar_Head", 'X', lambda: -(wt("Avatar_Head") - wh("Avatar_Head")).y)
print("SIGNS", SG)

FINGERS = ["Index", "Middle", "Ring", "Pinky"]
def curl_sign(s, side):
    n = "CTRL_Avatar_HandMiddle1." + s
    q0 = P[n].rotation_quaternion.copy()
    palm_n = (wmat("Avatar_%sHand" % side).to_3x3().normalized() @ HAND_IDLE_ROT[s].inverted() @ IDLE_B[s].col[1])
    v0 = (wt("Avatar_%sHandMiddle3" % side) - wh("Avatar_%sHand" % side)).dot(palm_n)
    P[n].rotation_quaternion = q0 @ Quaternion((0, 0, 1), math.radians(20)); upd()
    v1 = (wt("Avatar_%sHandMiddle3" % side) - wh("Avatar_%sHand" % side)).dot(palm_n)
    P[n].rotation_quaternion = q0; upd()
    return 1 if v1 > v0 else -1
CURL = {s: curl_sign(s, side) for s, side in SIDES}
print("CURL", CURL)

def curl(s, deg, thumb=0.5):
    for fg in FINGERS:
        for k in (1, 2, 3):
            n = "CTRL_Avatar_Hand%s%d.%s" % (fg, k, s)
            P[n].rotation_quaternion = idle[n][1] @ Quaternion((0, 0, 1), math.radians(CURL[s] * deg * (0.6 if k == 1 else 1.0)))
    upd()

def hand(s, palm_contact, f, n, pole):
    """Palm (centre) touching palm_contact, fingers along f, palm facing n. pole = elbow direction target (world)."""
    side = dict(SIDES)[s]
    B1 = basis(Vector(f), Vector(n)); f1 = B1.col[0]; n1 = B1.col[1]
    Rw = B1 @ IDLE_B[s].transposed()
    wrist = Vector(palm_contact) - 0.065 * f1 - 0.025 * n1
    sc = wmat("CTRL_IK_Avatar_Hand." + s).to_scale()
    M = Matrix.LocRotScale(wrist, (Rw @ HAND_IDLE_ROT[s]).to_quaternion(), sc)
    set_wmat("CTRL_IK_Avatar_Hand." + s, M)
    E = wmat("CTRL_IK_Avatar_Elbow." + s); E.translation = Vector(pole); set_wmat("CTRL_IK_Avatar_Elbow." + s, E)
    err = (wh("Avatar_%sHand" % side) - wrist).length
    return err

def body(drop=0.0, back=0.0, pitch=0.0, spine=0.0, headp=0.0, knee_out=0.0):
    rotate_about(COG, 'X', SG["cog"] * pitch, HIPS0)
    move(COG, (0, back, -drop))
    for sp, k in (("CTRL_FK_Avatar_Spine", 0.4), ("CTRL_FK_Avatar_Spine1", 0.35), ("CTRL_FK_Avatar_Spine2", 0.25)):
        rot_world(sp, 'X', SG[sp] * spine * k)
    rot_world("CTRL_Avatar_Head", 'X', SG["head"] * headp)
    for s in ("L", "R"):
        if knee_out: move("CTRL_Avatar_Knee." + s, (SX[s] * knee_out, 0, 0))


prev_q = {}
def key_all(f):
    setprops()
    for b in CTRLS:
        q = b.rotation_quaternion
        if b.name in prev_q and prev_q[b.name].dot(q) < 0: b.rotation_quaternion = Quaternion((-q.w, -q.x, -q.y, -q.z))
        prev_q[b.name] = b.rotation_quaternion.copy()
        b.keyframe_insert("location", frame=f, group=b.name)
        b.keyframe_insert("rotation_euler" if b.rotation_mode != "QUATERNION" else "rotation_quaternion", frame=f, group=b.name)
    for k in ("FK > IK Leg L", "FK > IK Leg R", "FK > IK Arm L", "FK > IK Arm R"):
        P[COG].keyframe_insert('["%s"]' % k, frame=f, group=COG)
    P["CTRL_Avatar_Head"].keyframe_insert('["Inherit Rotation"]', frame=f, group="CTRL_Avatar_Head")

def report(tag, errs):
    lzb = min(((min((arm.matrix_world @ b.head).z, (arm.matrix_world @ b.tail).z), b.name) for b in P if arm.data.bones[b.name].use_deform)); lz = lzb[0]; print("  lowest bone", lzb[1])
    print("POSE %-9s wrist err %s | head %s hips %s Lhand %s Rhand %s knees L %s | lowest %.3f" % (tag, [round(e, 3) for e in errs],
          tuple(round(x, 2) for x in wh("Avatar_Head")), tuple(round(x, 2) for x in wh("Avatar_Hips")),
          tuple(round(x, 2) for x in wh("Avatar_LeftHand")), tuple(round(x, 2) for x in wh("Avatar_RightHand")),
          tuple(round(x, 2) for x in wh("Avatar_LeftLeg")), lz))




# ---------------- full-body tread-water idle (IK legs) ----------------
C.scene.frame_set(1); upd()
idle = {b.name: (b.location.copy(), b.rotation_quaternion.copy(), b.rotation_euler.copy()) for b in CTRLS}
FOOT0 = {s_: wh("Avatar_%sFoot" % side).copy() for s_, side in SIDES}

def setprops():
    P[COG]["FK > IK Leg L"] = 1.0; P[COG]["FK > IK Leg R"] = 1.0
    P[COG]["FK > IK Arm L"] = 1.0; P[COG]["FK > IK Arm R"] = 1.0
    P["CTRL_Avatar_Head"]["Inherit Rotation"] = 0.0
    upd()

def reset_idle():
    for b in CTRLS:
        l, q, e = idle[b.name]; b.location, b.rotation_quaternion, b.rotation_euler = l.copy(), q.copy(), e.copy()
    setprops()

N = 55          # frames 1..55 at 30 fps => 54-frame (1.8 s) loop
AMP = float(os.environ.get("BOB", "0.045"))

def tread(t):
    reset_idle()
    w = 2 * math.pi * t
    bob = -AMP * 0.5 * (1 - math.cos(w))    # 0 .. -AMP .. 0
    move(COG, (0, 0, bob))
    for sp, kk in (("CTRL_FK_Avatar_Spine", 0.5), ("CTRL_FK_Avatar_Spine1", 0.5)):
        rot_world(sp, 'X', SG[sp] * 3 * math.sin(w) * kk)
    # legs: slow alternating flutter/egg-beater. Each foot circles: lifts, swings forward, drops.
    for s_, side in SIDES:
        ph = w + (0 if s_ == "L" else math.pi)
        lift = 0.20 * 0.5 * (1 - math.cos(ph))          # 0 .. 0.20 m
        fwd = 0.10 * math.sin(ph)                        # -Y is forward
        out = SX[s_] * 0.04 * 0.5 * (1 - math.cos(ph))
        move("CTRL_IK_Foot." + s_, (out, -fwd, lift))
    # arms: scull side to side in front of the chest, palms down
    sc = math.sin(w)
    for s_, side in SIDES:
        sx = SX[s_]
        x = sx * 0.27 + 0.12 * sc
        c = Vector((x, -0.34, 1.12 + bob))
        f = Vector((0.0, -0.8, -0.6))
        n = Vector((0.0, 0.3 * sc, -1))
        pole = Vector((sx * 0.55, 0.05, 0.95 + bob))
        hand(s_, c, f, n, pole)
        curl(s_, 6)

reset_idle()
for s_, side in SIDES:
    print("FOOT0", s_, tuple(round(x, 3) for x in FOOT0[s_]))

props = C.scene.dcl_tools
props.emote_start_frame = 1; props.emote_end_frame = N
C.scene.frame_start, C.scene.frame_end = 1, N
for f in range(1, N + 1, 3):
    C.scene.frame_set(f)
    tread(((f - 1) % (N - 1)) / (N - 1))
    key_all(f)
    print("KEY f%d hips %s Lfoot %s Rfoot %s Lhand %s" % (f, tuple(round(x, 3) for x in wh("Avatar_Hips")), tuple(round(x, 2) for x in wh("Avatar_LeftFoot")), tuple(round(x, 2) for x in wh("Avatar_RightFoot")), tuple(round(x, 2) for x in wh("Avatar_LeftHand"))))

bpy.ops.object.set_emote_boundary_keyframes("EXEC_DEFAULT")
props.emote_sampling_rate = 1
v = run_emote_validation(C)
print("VALIDATE errors", v["errors"]); print("VALIDATE warnings", v["warnings"]); print("VALIDATE metrics", v["metrics"])
os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
if args.blend: bpy.ops.wm.save_as_mainfile(filepath=args.blend)
print("EXPORT", bpy.ops.object.export_emote_glb("EXEC_DEFAULT", filepath=args.out), os.path.getsize(args.out) if os.path.exists(args.out) else None)
