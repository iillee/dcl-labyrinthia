"""make_key_emotes.py - Labyrinthia key orb pickup + overhead hold scene emotes, built headless with the DCL Blender toolkit.
blender --background --python make_key_emotes.py -- --clip pickup|hold --out <x_emote.glb> [--blend f] [--json f]
Env TK = toolkit dir. Hold follows Flagtag's working masked emotes: hips/root and legs stay at idle, only spine/arms/head/fingers move."""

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
EMOTE = os.environ.get("EMOTE", "T")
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
ap.add_argument("--clip", required=True, choices=["pickup", "hold"])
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

def ball_hands(c, mode, grip=1.0, poles=None):
    """Place both hands on a ball centred at c. mode: 'sides' (palms in, fingers forward/down), 'top-sides', 'under'."""
    c = Vector(c); errs = []
    for s, side in SIDES:
        sx = SX[s]
        if mode == "under":
            contact = c + Vector((sx * HOLD_HX, 0, -math.sqrt(R_BALL**2 - HOLD_HX**2)))
            nrm = (c - contact).normalized(); f = Vector((-sx, 0, 0.15))
        elif mode == "top-sides":
            contact = c + Vector((sx * R_BALL * 0.72, 0, R_BALL * 0.69))
            nrm = (c - contact).normalized(); f = Vector((0, -0.6, -0.8))
        elif mode == "near":
            contact = c + Vector((sx * (R_BALL + 0.10), 0.02, R_BALL * 0.75))
            nrm = Vector((-sx, 0, -0.6)); f = Vector((0, -0.6, -0.8))
        else:  # sides
            contact = c + Vector((sx * R_BALL * 0.97, 0, 0.0))
            nrm = Vector((-sx, 0, 0)); f = Vector((0, -0.75, 0.66))
        pole = poles(s) if poles else (c.x + sx * 0.7, 0.35, c.z + 0.1)
        errs.append(hand(s, contact, f, nrm, pole))
        curl(s, 32 * grip)
    return errs

def pose(name):
    reset_idle()
    if name == "idle":
        # IK hands where the FK idle hands were (so the IK switch does not pop)
        for s, side in SIDES:
            hand(s, IDLE_WRIST[s] + 0.065 * IDLE_B[s].col[0] + 0.025 * IDLE_B[s].col[1], IDLE_B[s].col[0], IDLE_B[s].col[1],
                 tuple(IDLE_ELBOW[s] + Vector((SX[s] * 0.15, 0.4, 0))))
        return []
    if name == "antic":
        body(drop=0.30, back=0.05, pitch=30, spine=10, headp=25, knee_out=0.25)
        return ball_hands((0, -BALL_FWD, R_BALL), "near", grip=0.2, poles=lambda s: (SX[s] * 0.7, 0.4, 0.9))
    if name in ("reach", "grip"):
        body(drop=0.42, back=0.10, pitch=42, spine=18, headp=30, knee_out=0.30)
        return ball_hands((0, -BALL_FWD, R_BALL), "top-sides", grip=(0.45 if name == "reach" else 1.0), poles=lambda s: (SX[s] * 0.8, 0.3, 0.8))
    if name == "chest":
        body(drop=0.08, back=0.02, pitch=6, spine=2, headp=5)
        return ball_hands(CHEST_C, "sides", poles=lambda s: (SX[s] * 0.7, 0.3, 0.7))
    if name in ("hold", "hold_up", "overshoot"):
        dz = {"hold": 0.0, "hold_up": 0.02, "overshoot": 0.035}[name]
        body(spine=-3 if name != "hold_up" else -4, headp=-4)
        return ball_hands(HOLD_C + Vector((0, 0, dz)), "under", poles=lambda s: (SX[s] * 0.75, 0.25, 1.75))
    raise Exception(name)

CHEST_C = Vector((0, -0.36, 1.12))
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

if args.clip == "pickup":
    N = 37
    KEYS = [(1, "idle"), (8, "antic"), (12, "reach"), (15, "grip"), (23, "chest"), (29, "overshoot"), (33, "hold"), (37, "hold")]
    BALL = {1: (0, -BALL_FWD, R_BALL), 12: (0, -BALL_FWD, R_BALL), 15: (0, -BALL_FWD, R_BALL + 0.02), 23: tuple(CHEST_C),
            29: tuple(HOLD_C + Vector((0, 0, 0.035))), 33: tuple(HOLD_C), 37: tuple(HOLD_C)}
else:
    N = 31
    KEYS = [(1, "hold"), (16, "hold_up"), (31, "hold")]
    BALL = {1: tuple(HOLD_C), 16: tuple(HOLD_C + Vector((0, 0, 0.02))), 31: tuple(HOLD_C)}

props = C.scene.dcl_tools
props.emote_start_frame = 1; props.emote_end_frame = N
C.scene.frame_start, C.scene.frame_end = 1, N
for f, name in KEYS:
    C.scene.frame_set(f); errs = pose(name); report("%s@%d" % (name, f), errs); key_all(f)

# knee/ball clearance at the grip
C.scene.frame_set(12); upd()
bc = Vector((0, -BALL_FWD, R_BALL))
print("CLEAR knee-ball L %.3f R %.3f (radius %.2f)" % ((wh("Avatar_LeftLeg") - bc).length, (wh("Avatar_RightLeg") - bc).length, R_BALL))
C.scene.frame_set(33 if args.clip == "pickup" else 1); upd()
print("CLEAR head top 1.895 vs ball bottom %.3f" % (HOLD_C.z - R_BALL))

bpy.ops.object.set_emote_boundary_keyframes("EXEC_DEFAULT")
props.emote_sampling_rate = 1
v = run_emote_validation(C)
print("VALIDATE errors", v["errors"]); print("VALIDATE warnings", v["warnings"]); print("VALIDATE metrics", v["metrics"])
if args.json:
    json.dump({"frames": N, "fps": 30, "radius": R_BALL, "ball": {str(k): [round(x, 4) for x in vv] for k, vv in BALL.items()}}, open(args.json, "w"), indent=1)
if args.blend: bpy.ops.wm.save_as_mainfile(filepath=args.blend)
print("EXPORT", bpy.ops.object.export_emote_glb("EXEC_DEFAULT", filepath=args.out), os.path.getsize(args.out) if os.path.exists(args.out) else None)
