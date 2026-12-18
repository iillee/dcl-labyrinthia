"""
make_roll_emote.py - builds the raw roll emote (Labyrinthia F roll) with the Decentraland Foundation
Blender toolkit (github.com/decentraland/dcl-blender-toolkit), headless:

  blender --background --python scripts/emotes/make_roll_emote.py -- --toolkit <dcl-blender-toolkit dir> --out <raw.glb> [--blend <save.blend>]
  python3 scripts/emotes/fix_emote_glb.py <raw.glb> assets/animations/roll2_emote.glb      (required: moves the body turn off the hips)

Pipeline: install the toolkit zip -> Import DCL Rig -> Create Emote Action ("Roll", copied from Starting_Pose) -> pose the
CTRL_* controls (never the deform bones) -> Set Boundary Keys -> Validate Emote -> Export Emote GLB.

v2 motion: a low, quick (15 frames, 0.5 s) ground forward roll with TRAVEL m of forward root motion (the scene moves the player that far at the end):
  idle -> short crouch + forward dip with the hands reaching the floor -> tuck (chin in, knees to chest) and one smooth
  forward turn kept close to the floor -> feet land in a crouch -> stand up on the idle pose.
CTRL_Avatar_UpperBody (the COG) carries the turn. While tucked it turns about the body's centre (so the ball rolls on the
floor instead of swinging about the hips) and its height is solved per key so the lowest bone just clears the floor.
In the crouches the legs are solved so the feet stay planted. All curves are Bezier (auto-clamped): eased, no linear spin.
"""
import bpy, sys, os, math, argparse
from mathutils import Matrix, Vector, Quaternion

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--toolkit", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--blend", default="")
args = ap.parse_args(argv)
TRAVEL = 0.8  # m of forward root travel baked into the clip. A full-body emote disables the explorer character controller, so physics cannot move the player: the scene teleports the player TRAVEL m forward as the clip ends.
N = 15  # frames at 30 fps = 0.5 s (RollConfig activeS in src/config.ts must match)

# ---- toolkit install (same bootstrap as the toolkit's own Blender tests) ----
sys.path.insert(0, os.path.join(args.toolkit, "scripts"))
import build
zip_path = build.build_zip(build.read_bl_info_version())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_install(filepath=zip_path, overwrite=True)
bpy.ops.preferences.addon_enable(module="decentraland_tools")
from decentraland_tools.ops.validate_emote import run_emote_validation

C = bpy.context
assert bpy.ops.object.import_dcl_rig("EXEC_DEFAULT") == {"FINISHED"}
arm = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
C.view_layer.objects.active = arm
assert bpy.ops.object.create_emote_action("EXEC_DEFAULT", emote_name="Roll", create_prop_action=False) == {"FINISHED"}
act = arm.animation_data.action
P = arm.pose.bones
props = C.scene.dcl_tools
props.emote_start_frame = 1
props.emote_end_frame = N
C.scene.frame_start, C.scene.frame_end = 1, N
COG = "CTRL_Avatar_UpperBody"
SIDES = (("L", "Left"), ("R", "Right"))
FWD = (1, 0, 0)  # +X world: head goes forward (-Y) and down


def upd(): C.view_layer.update()
def wh(name):
    """World position (metres) of a pose bone head. Armature space is centimetres, Y up: always convert before measuring."""
    upd(); return arm.matrix_world @ P[name].head
def wvec(v):
    return arm.matrix_world.inverted().to_3x3() @ Vector(v)


# ---- frame 1 = idle (Starting_Pose). Legs to FK, matched to the IK legs so the switch does not pop. ----
C.scene.frame_set(1); upd()
chain = [("CTRL_FK_Avatar_UpLeg.%s", "Avatar_%sUpLeg"), ("CTRL_FK_Avatar_Leg.%s", "Avatar_%sLeg"),
         ("CTRL_FK_Avatar_Foot.%s", "Avatar_%sFoot"), ("CTRL_FK_Avatar_ToeBase.%s", "Avatar_%sToeBase")]
want = {}
for s, side in SIDES:
    for c, d in chain:
        dp = P[d % side]
        want[c % s] = dp.matrix @ dp.bone.matrix_local.inverted() @ P[c % s].bone.matrix_local
P[COG]["FK > IK Leg L"] = 0.0
P[COG]["FK > IK Leg R"] = 0.0
P["CTRL_Avatar_Head"]["Inherit Rotation"] = 1.0   # 0 keeps the head upright in world space: wrong for a roll
upd()
for s in ("L", "R"):
    for c, _ in chain:
        P[c % s].matrix = want[c % s]; upd()

CTRLS = [b for b in P if not arm.data.bones[b.name].use_deform and b.name.startswith("CTRL_")]
idle = {b.name: (b.location.copy(), b.rotation_quaternion.copy(), b.rotation_euler.copy()) for b in CTRLS}
FOOT_IDLE_M = {s: P["CTRL_FK_Avatar_Foot." + s].matrix.copy() for s, _ in SIDES}
FOOT_IDLE_W = {s: wh("Avatar_%sFoot" % side).copy() for s, side in SIDES}
HAND_IDLE_W = {s: wh("Avatar_%sHand" % side).copy() for s, side in SIDES}
DEF = [b for b in P if arm.data.bones[b.name].use_deform]
CENTRE_BONES = ["Avatar_Hips", "Avatar_Spine2", "Avatar_Head"] + ["Avatar_%s%s" % (sd, n) for sd in ("Left", "Right")
                for n in ("UpLeg", "Leg", "Foot", "Arm", "ForeArm", "Hand")]


def reset_idle():
    for b in CTRLS:
        l, q, e = idle[b.name]
        b.location, b.rotation_quaternion, b.rotation_euler = l.copy(), q.copy(), e.copy()
    upd()

def rot_world(name, axis, deg):
    """Rotate a quaternion control about a world axis (converted into its current frame)."""
    pb = P[name]; upd()
    M = (arm.matrix_world @ pb.matrix).to_3x3().normalized()
    la = M.inverted() @ Vector(axis)
    pb.rotation_quaternion = pb.rotation_quaternion @ Quaternion(la.normalized(), math.radians(deg)); upd()

def rot_local(name, axis, deg):
    pb = P[name]
    pb.rotation_quaternion = pb.rotation_quaternion @ Quaternion(Vector(axis), math.radians(deg)); upd()

def sign_of(name, apply, value, deg=20):
    """+1 if +deg raises value(), else -1. Restores the control. Signs are measured, never assumed."""
    q0 = P[name].rotation_quaternion.copy(); v0 = value()
    apply(name, deg); v1 = value(); P[name].rotation_quaternion = q0; upd()
    return 1 if v1 > v0 else -1

# ---- measured joint signs (at idle) ----
reset_idle()
SG = {}
SG["spine"] = sign_of("CTRL_FK_Avatar_Spine", lambda n, d: rot_world(n, FWD, d), lambda: -wh("Avatar_Head").y)
SG["head"] = sign_of("CTRL_Avatar_Head", lambda n, d: rot_world(n, FWD, d), lambda: -wh("Avatar_Head").y + 0.001 * wh("Avatar_Head").z * 0)
for s, side in SIDES:
    SG["thigh" + s] = sign_of("CTRL_FK_Avatar_UpLeg." + s, lambda n, d: rot_world(n, FWD, d), lambda: -wh("Avatar_%sLeg" % side).y)
    SG["knee" + s] = sign_of("CTRL_FK_Avatar_Leg." + s, lambda n, d: rot_local(n, (1, 0, 0), d), lambda: wh("Avatar_%sFoot" % side).y)
    SG["arm" + s] = sign_of("CTRL_FK_Avatar_Arm." + s, lambda n, d: rot_world(n, FWD, d), lambda: -wh("Avatar_%sHand" % side).y)
    sh = wh("Avatar_%sArm" % side)
    SG["fore" + s] = sign_of("CTRL_FK_Avatar_ForeArm." + s, lambda n, d: rot_local(n, (1, 0, 0), d), lambda: -(wh("Avatar_%sHand" % side) - sh).length)
print("SIGNS", SG)

def thigh(s, deg): rot_world("CTRL_FK_Avatar_UpLeg." + s, FWD, SG["thigh" + s] * deg)
def knee(s, deg): rot_local("CTRL_FK_Avatar_Leg." + s, (1, 0, 0), SG["knee" + s] * deg)
def armf(s, deg): rot_world("CTRL_FK_Avatar_Arm." + s, FWD, SG["arm" + s] * deg)
def fore(s, deg): rot_local("CTRL_FK_Avatar_ForeArm." + s, (1, 0, 0), SG["fore" + s] * deg)
def spine(total):
    for sp, k in (("CTRL_FK_Avatar_Spine", 0.36), ("CTRL_FK_Avatar_Spine1", 0.36), ("CTRL_FK_Avatar_Spine2", 0.28)):
        rot_world(sp, FWD, SG["spine"] * total * k)
def head(deg): rot_world("CTRL_Avatar_Head", FWD, SG["head"] * deg)

# ---- the COG: turn about world X, about the head of the bone (hip pivot) or about a world point ----
cog = P[COG]
rest3i = cog.bone.matrix_local.to_3x3().inverted()
_la = (rest3i @ wvec((1, 0, 0))).normalized()
assert abs(abs(_la.x) - 1) < 1e-3, _la
SX = math.copysign(1, _la.x)

def set_cog(angle, drop, pivot=None, pivot_from=None, fwd=0.0):
    """angle deg forward about world X; drop metres down. pivot = world point to turn about (default: the bone head)."""
    cog.rotation_euler = idle[COG][2].copy()
    cog.rotation_euler.x = idle[COG][2].x + SX * math.radians(angle)
    t = Vector((0, -fwd, 0)) + Vector((0, 0, -drop))   # forward is world -Y
    if pivot is not None:
        v = Vector(pivot) - Vector(pivot_from)
        t += v - Matrix.Rotation(math.radians(angle), 3, "X") @ v
    cog.location = idle[COG][0] + rest3i @ wvec(t)
    upd()

def lowest_z():
    upd(); mw = arm.matrix_world
    return min(min((mw @ b.head).z, (mw @ b.tail).z) for b in DEF)

def centre():
    upd(); pts = [wh(n) for n in CENTRE_BONES]
    return sum(pts, Vector()) / len(pts)

def grid(name_a, apply_a, rng_a, name_b, apply_b, rng_b, err):
    """Brute-force two joint angles: keep the pair with the smallest err()."""
    qa, qb = P[name_a].rotation_quaternion.copy(), P[name_b].rotation_quaternion.copy()
    best = (1e9, 0, 0)
    for a in rng_a:
        for b in rng_b:
            P[name_a].rotation_quaternion, P[name_b].rotation_quaternion = qa.copy(), qb.copy(); upd()
            apply_a(a); apply_b(b)
            e = err()
            if e < best[0]: best = (e, a, b)
    P[name_a].rotation_quaternion, P[name_b].rotation_quaternion = qa.copy(), qb.copy(); upd()
    apply_a(best[1]); apply_b(best[2])
    return best

def plant_feet(tag, fwd=0.0):
    """Solve thigh + knee so each foot is back where it stood at idle (flat on the floor), then keep the foot flat."""
    for s, side in SIDES:
        tgt = FOOT_IDLE_W[s] + Vector((0, -fwd, 0))
        e, a, b = grid("CTRL_FK_Avatar_UpLeg." + s, lambda d, s=s: thigh(s, d), range(0, 121, 5),
                       "CTRL_FK_Avatar_Leg." + s, lambda d, s=s: knee(s, d), range(0, 151, 5),
                       lambda side=side, tgt=tgt: (wh("Avatar_%sFoot" % side) - tgt).length)
        fm = FOOT_IDLE_M[s].copy(); fm.translation = P["CTRL_FK_Avatar_Foot." + s].matrix.translation.copy()
        P["CTRL_FK_Avatar_Foot." + s].matrix = fm; upd()
        print("PLANT %s %s thigh %d knee %d foot error %.3f m" % (tag, s, a, b, e))

def reach_floor(tag, ahead, fwd=0.0):
    """Arms to the floor ahead of the feet: shoulder flexion + elbow solved so the hands touch down."""
    for s, side in SIDES:
        tgt = Vector((HAND_IDLE_W[s].x, FOOT_IDLE_W[s].y - ahead - fwd, 0.04))
        e, a, b = grid("CTRL_FK_Avatar_Arm." + s, lambda d, s=s: armf(s, d), range(0, 181, 10),
                       "CTRL_FK_Avatar_ForeArm." + s, lambda d, s=s: fore(s, d), range(0, 101, 10),
                       lambda side=side, tgt=tgt: (wh("Avatar_%sHand" % side) - tgt).length)
        print("REACH %s %s arm %d forearm %d hand error %.3f m" % (tag, s, a, b, e))

def snapshot():
    return {b.name: (b.location.copy(), b.rotation_quaternion.copy(), b.rotation_euler.copy()) for b in CTRLS}

def blend(a, b, t, skip=()):
    for n in a:
        if n in skip: continue
        la, qa, ea = a[n]; lb, qb, eb = b[n]
        P[n].location = la.lerp(lb, t); P[n].rotation_quaternion = qa.slerp(qb, t); P[n].rotation_euler = ea.copy()
    upd()

prev_q = {}
def setprops():
    """The copied Starting_Pose animates these props (1 = IK legs, no head inherit): every frame_set puts them back. Re-assert FK legs."""
    P[COG]["FK > IK Leg L"] = 0.0; P[COG]["FK > IK Leg R"] = 0.0
    P["CTRL_Avatar_Head"]["Inherit Rotation"] = 1.0
    upd()

def key_all(f):
    setprops()
    for b in CTRLS:
        q = b.rotation_quaternion
        if b.name in prev_q and prev_q[b.name].dot(q) < 0:  # same rotation, short way round: keeps the curves continuous
            b.rotation_quaternion = Quaternion((-q.w, -q.x, -q.y, -q.z))
        prev_q[b.name] = b.rotation_quaternion.copy()
        b.keyframe_insert("location", frame=f, group=b.name)
        b.keyframe_insert("rotation_euler" if b.rotation_mode != "QUATERNION" else "rotation_quaternion", frame=f, group=b.name)
    for k in ("FK > IK Leg L", "FK > IK Leg R", "FK > IK Arm L", "FK > IK Arm R"):
        P[COG].keyframe_insert('["%s"]' % k, frame=f, group=COG)
    P["CTRL_Avatar_Head"].keyframe_insert('["Inherit Rotation"]', frame=f, group="CTRL_Avatar_Head")

# ---- the tuck (ball): knees to the chest, chin in, hands round the shins ----
def tuck_pose():
    reset_idle()
    spine(70); head(32)
    for s, side in SIDES:
        thigh(s, 112); knee(s, 132)
    for s, side in SIDES:
        shin = lambda side=side: wh("Avatar_%sLeg" % side).lerp(wh("Avatar_%sFoot" % side), 0.45)
        e, a, b = grid("CTRL_FK_Avatar_Arm." + s, lambda d, s=s: armf(s, d), range(0, 121, 10),
                       "CTRL_FK_Avatar_ForeArm." + s, lambda d, s=s: fore(s, d), range(0, 121, 10),
                       lambda side=side, shin=shin: (wh("Avatar_%sHand" % side) - shin()).length)
        print("TUCK hand->shin %s arm %d forearm %d error %.3f m" % (s, a, b, e))
    return snapshot()

TUCK = tuck_pose()
IDLE = {b.name: idle[b.name] for b in CTRLS}

def key_dip(f, s, tag, fwd=0.0):
    """Crouch + forward dip, hands reaching the floor; s 0..1 scales it. Feet stay planted."""
    reset_idle()
    spine(26 * s); head(22 * s)
    set_cog(34 * s, 0.33 * s, fwd=fwd)
    plant_feet(tag, fwd)
    if s > 0.6:
        reach_floor(tag, 0.42, fwd)
    else:
        # half-way: arms swing toward the floor (blend of idle and the full reach)
        full = DIP_ARMS
        blend(snapshot(), full, s / 0.6 * 0.5, skip=[n for n in idle if "Arm" not in n and "ForeArm" not in n])
    key_all(f)

DIP_ARMS = None
def solve_dip_arms():
    global DIP_ARMS
    reset_idle(); spine(26); head(22); set_cog(34, 0.33); plant_feet("dip-arms"); reach_floor("dip-arms", 0.42)
    DIP_ARMS = snapshot()
solve_dip_arms()

def key_ball(f, t, angle, tag, fwd=0.0):
    """Tuck amount t, spin angle: body turns about its own centre, height solved to roll just above the floor."""
    reset_idle(); blend(snapshot(), TUCK, t)
    set_cog(0, 0)
    c = centre(); h = wh(COG)
    set_cog(angle, 0, pivot=c, pivot_from=h, fwd=fwd)
    d = lowest_z() - 0.05
    set_cog(angle, d, pivot=c, pivot_from=h, fwd=fwd)
    print("BALL %s f%d tuck %.2f spin %d drop %.2f hips z %.2f lowest %.3f" % (tag, f, t, angle, d, wh("Avatar_Hips").z, lowest_z()))
    key_all(f)

def key_land(f, angle, drop, fwd=0.0):
    """Feet back on the floor in a crouch, arms forward for balance."""
    reset_idle()
    spine(24); head(8)
    set_cog(angle, drop, fwd=fwd)
    plant_feet("land", fwd)
    for s, side in SIDES:
        armf(s, 55); fore(s, 45)
    key_all(f)

# ---- keys: frame, what. Spin (deg): 0, 8, 34, 105, 190, 275, 335, 372, 360 - one smooth turn ----
C.scene.frame_set(1); setprops(); reset_idle(); key_all(1)
key_dip(2, 0.30, "f2", 0.02 * TRAVEL)
key_dip(3, 1.0, "f3", 0.12 * TRAVEL)
key_ball(5, 0.70, 105, "f5", 0.40 * TRAVEL)
key_ball(7, 1.0, 190, "f7", 0.62 * TRAVEL)
key_ball(9, 1.0, 275, "f9", 0.80 * TRAVEL)
key_ball(11, 0.65, 335, "f11", 0.92 * TRAVEL)
key_land(13, 372, 0.28, 0.98 * TRAVEL)
C.scene.frame_set(N); setprops(); reset_idle(); set_cog(360, 0, fwd=TRAVEL); key_all(N)

# prop switches stay constant; everything else keeps the default auto-clamped Bezier (eased, no overshoot)
for fc in act.fcurves:
    if "FK > IK" in fc.data_path or "Inherit Rotation" in fc.data_path:
        for kp in fc.keyframe_points: kp.interpolation = "CONSTANT"

# ---- toolkit: boundary keys, validate, export ----
assert bpy.ops.object.set_emote_boundary_keyframes("EXEC_DEFAULT") == {"FINISHED"}
props.emote_sampling_rate = 1
v = run_emote_validation(C)
print("VALIDATE errors", v["errors"]); print("VALIDATE warnings", v["warnings"]); print("VALIDATE metrics", v["metrics"])
print("VALIDATE op", bpy.ops.object.validate_emote("EXEC_DEFAULT"))
os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
if args.blend: bpy.ops.wm.save_as_mainfile(filepath=args.blend)
print("EXPORT", bpy.ops.object.export_emote_glb("EXEC_DEFAULT", filepath=args.out), os.path.getsize(args.out) if os.path.exists(args.out) else None)
