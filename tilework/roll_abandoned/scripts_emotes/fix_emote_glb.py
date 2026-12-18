"""
fix_emote_glb.py - post-process an exported emote GLB so the whole-body turn reaches the Explorer.

Problem: the toolkit export carries a full-body roll as a rotation on Avatar_Hips (the root of the skeleton). In the Explorer the hips
rotation was not showing in-world (torso stayed upright, legs swung about the feet). This script moves the rotation down onto the hips'
children (Spine, UpLegs, ...), which the Explorer does play, and keeps the pose identical:

  hips rotation H(t)  ->  held at H(0)
  child rotation r_c  ->  H(0)^-1 * H(t) * r_c
  child translation t_c -> H(0)^-1 * (H(t) * t_c)       (the child's offset from the hips turns with the body)

It also makes every rotation channel quaternion-continuous (no hemisphere flips, which break linear interpolation).
Hips translation is left alone (the drop). Usage: python3 fix_emote_glb.py in.glb out.glb
"""
import json, struct, sys, math

def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return (aw*bx + ax*bw + ay*bz - az*by, aw*by - ax*bz + ay*bw + az*bx, aw*bz + ax*by - ay*bx + az*bw, aw*bw - ax*bx - ay*by - az*bz)
def qconj(a): return (-a[0], -a[1], -a[2], a[3])
def qnorm(a):
    n = math.sqrt(sum(x*x for x in a)); return tuple(x/n for x in a)
def qrot(q, v):
    r = qmul(qmul(q, (v[0], v[1], v[2], 0.0)), qconj(q)); return (r[0], r[1], r[2])
def qdot(a, b): return sum(x*y for x, y in zip(a, b))

def load(path):
    d = open(path, "rb").read()
    assert d[:4] == b"glTF"
    jl, jt = struct.unpack_from("<II", d, 12)
    js = json.loads(d[20:20+jl])
    off = 20 + jl
    bl, bt = struct.unpack_from("<II", d, off)
    return js, bytearray(d[off+8:off+8+bl])

def acc_floats(js, binb, i):
    a = js["accessors"][i]; bv = js["bufferViews"][a["bufferViewId"] if "bufferViewId" in a else a["bufferView"]]
    n = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[a["type"]]
    base = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = bv.get("byteStride", n*4)
    out = []
    for k in range(a["count"]):
        out.append(struct.unpack_from("<" + "f"*n, binb, base + k*stride))
    return out

def add_accessor(js, binb, rows, typ, minmax=False):
    while len(binb) % 4: binb.append(0)
    n = len(rows[0]); start = len(binb)
    for r in rows: binb.extend(struct.pack("<" + "f"*n, *r))
    js["bufferViews"].append({"buffer": 0, "byteOffset": start, "byteLength": len(rows)*n*4})
    a = {"bufferView": len(js["bufferViews"]) - 1, "componentType": 5126, "count": len(rows), "type": typ}
    if minmax:
        a["min"] = [min(r[i] for r in rows) for i in range(n)]; a["max"] = [max(r[i] for r in rows) for i in range(n)]
    js["accessors"].append(a)
    return len(js["accessors"]) - 1

def write_acc(js, binb, i, rows):
    a = js["accessors"][i]; bv = js["bufferViews"][a["bufferView"]]
    n = len(rows[0]); base = bv.get("byteOffset", 0) + a.get("byteOffset", 0); stride = bv.get("byteStride", n*4)
    for k, r in enumerate(rows): struct.pack_into("<" + "f"*n, binb, base + k*stride, *r)

def main(src, dst):
    js, binb = load(src)
    nodes = js["nodes"]
    anim = js["animations"][0]
    chan = {}
    for ch in anim["channels"]:
        chan[(ch["target"]["node"], ch["target"]["path"])] = ch
    hips = next(i for i, n in enumerate(nodes) if n.get("name") == "Avatar_Hips")
    hch = chan[(hips, "rotation")]
    hs = anim["samplers"][hch["sampler"]]
    times_acc = hs["input"]
    H = [qnorm(q) for q in acc_floats(js, binb, hs["output"])]
    for k in range(1, len(H)):
        if qdot(H[k-1], H[k]) < 0: H[k] = tuple(-x for x in H[k])
    H0inv = qconj(H[0])
    M = len(H)
    drot = [qmul(H0inv, h) for h in H]   # H0^-1 * H(t)
    ang = max(2*math.degrees(math.acos(min(1.0, abs(d[3])))) for d in drot)
    print("hips samples", M, "max turn vs frame 1 (deg): %.0f" % ang)
    # hips rotation held at H0
    write_acc(js, binb, hs["output"], [H[0]]*M)
    for c in nodes[hips].get("children", []):
        rch = chan.get((c, "rotation"))
        if rch is None:
            print("child without rotation channel:", nodes[c].get("name")); continue
        rs = anim["samplers"][rch["sampler"]]
        r = [qnorm(q) for q in acc_floats(js, binb, rs["output"])]
        assert len(r) == M, (nodes[c].get("name"), len(r), M)
        newr = [qnorm(qmul(d, q)) for d, q in zip(drot, r)]
        for k in range(1, M):
            if qdot(newr[k-1], newr[k]) < 0: newr[k] = tuple(-x for x in newr[k])
        write_acc(js, binb, rs["output"], newr)
        # translation: the child's offset from the hips turns with the body
        tch = chan.get((c, "translation"))
        if tch is not None:
            ts = anim["samplers"][tch["sampler"]]
            tv = acc_floats(js, binb, ts["output"])
            tfun = (lambda k, tv=tv: tv[min(k, len(tv)-1)]) if len(tv) != M else (lambda k, tv=tv: tv[k])
            rows = [qrot(drot[k], tfun(k)) for k in range(M)]
        else:
            t0 = nodes[c].get("translation", [0, 0, 0]); rows = [qrot(drot[k], t0) for k in range(M)]
        acc = add_accessor(js, binb, rows, "VEC3", True)
        if tch is None:
            anim["samplers"].append({"input": times_acc, "output": acc, "interpolation": "LINEAR"})
            anim["channels"].append({"sampler": len(anim["samplers"]) - 1, "target": {"node": c, "path": "translation"}})
        else:
            anim["samplers"][tch["sampler"]] = {"input": times_acc, "output": acc, "interpolation": ts.get("interpolation", "LINEAR")}
        print("moved turn onto", nodes[c].get("name"))
    # all other rotation channels: hemisphere continuity only
    done = set(nodes[hips].get("children", [])) | {hips}
    for (n, p), ch in chan.items():
        if p != "rotation" or n in done: continue
        s = anim["samplers"][ch["sampler"]]
        q = [qnorm(x) for x in acc_floats(js, binb, s["output"])]
        for k in range(1, len(q)):
            if qdot(q[k-1], q[k]) < 0: q[k] = tuple(-x for x in q[k])
        write_acc(js, binb, s["output"], q)
    js["buffers"][0]["byteLength"] = len(binb)
    while len(binb) % 4: binb.append(0)
    js["buffers"][0]["byteLength"] = len(binb)
    j = json.dumps(js, separators=(",", ":")).encode()
    while len(j) % 4: j += b" "
    out = b"glTF" + struct.pack("<II", 2, 12 + 8 + len(j) + 8 + len(binb)) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(binb), 0x004E4942) + bytes(binb)
    open(dst, "wb").write(out)
    print("wrote", dst, len(out), "bytes")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
