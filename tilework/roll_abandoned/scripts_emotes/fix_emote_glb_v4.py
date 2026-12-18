
import sys, json
sys.path.insert(0, "/workspace/labyrinthia/rollanim/scripts")
from fix_emote_glb import *
def main(src, dst):
    js, binb = load(src)
    nodes = js["nodes"]; anim = js["animations"][0]
    n_fixed = 0
    # 1. every rotation channel (Hips included): normalised + hemisphere-continuous. The turn STAYS on Avatar_Hips.
    for ch in anim["channels"]:
        if ch["target"]["path"] != "rotation": continue
        s = anim["samplers"][ch["sampler"]]
        q = [qnorm(x) for x in acc_floats(js, binb, s["output"])]
        for k in range(1, len(q)):
            if qdot(q[k-1], q[k]) < 0: q[k] = tuple(-x for x in q[k]); n_fixed += 1
        write_acc(js, binb, s["output"], q)
    print("sign flips removed:", n_fixed)
    # 2. like the official/marketplace emotes: constant Armature channels at the node's rest values
    arm = next(i for i, n in enumerate(nodes) if n.get("name") == "Armature")
    have = {(c["target"]["node"], c["target"]["path"]) for c in anim["channels"]}
    tin = anim["samplers"][0]["input"]
    ts = acc_floats(js, binb, tin); t0, t1 = ts[0][0], ts[-1][0]
    tacc = add_accessor(js, binb, [(0.0,), (t1,)], "SCALAR", True)
    for path, val, typ in (("translation", tuple(nodes[arm].get("translation", [0,0,0])), "VEC3"), ("rotation", tuple(nodes[arm].get("rotation", [0,0,0,1])), "VEC4")):
        if (arm, path) in have: continue
        acc = add_accessor(js, binb, [val, val], typ, True)
        anim["samplers"].append({"input": tacc, "output": acc, "interpolation": "LINEAR"})
        anim["channels"].append({"sampler": len(anim["samplers"]) - 1, "target": {"node": arm, "path": path}})
        print("added Armature", path, val)
    while len(binb) % 4: binb.append(0)
    js["buffers"][0]["byteLength"] = len(binb)
    j = json.dumps(js, separators=(",", ":")).encode()
    while len(j) % 4: j += b" "
    out = b"glTF" + struct.pack("<II", 2, 12 + 8 + len(j) + 8 + len(binb)) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(binb), 0x004E4942) + bytes(binb)
    open(dst, "wb").write(out); print("wrote", dst, len(out))
main(sys.argv[1], sys.argv[2])
