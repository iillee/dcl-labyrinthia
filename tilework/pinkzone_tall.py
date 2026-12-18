import bpy, os, sys, math, bmesh, json
import numpy as np
from mathutils import Vector
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(ROOT, "assets", "models", "pinkzone")
OUT = os.path.join(ROOT, "tilework", "pinkzone_tall_out"); os.makedirs(OUT, exist_ok=True)
DROP = 1.5
log = []
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

def fit_circle(a, z):
    A = np.c_[2*a, 2*z, np.ones(len(a))]; b = a*a + z*z
    s = np.linalg.lstsq(A, b, rcond=None)[0]
    return s[0], s[1], math.sqrt(s[2] + s[0]**2 + s[1]**2)

def detect_arches(bm):
    cand = {}
    for f in bm.faces:
        n = f.normal
        for ax in (0, 1):
            if abs(n[ax]) < 0.02 and 0.03 < abs(n.z) < 0.9995 and abs(n[1-ax]) > 0.03: cand[f.index] = 1 - ax
    seen = set(); arches = []
    for i0, a in list(cand.items()):
        if i0 in seen: continue
        stack = [i0]; comp = []
        while stack:
            i = stack.pop()
            if i in seen or cand.get(i) != a: continue
            seen.add(i); comp.append(i)
            for e in bm.faces[i].edges:
                for g in e.link_faces:
                    if g.index not in seen: stack.append(g.index)
        if len(comp) < 3: continue
        vs = np.array([v.co[:] for i in comp for v in bm.faces[i].verts]); b = 1 - a
        ca, cz, r = fit_circle(vs[:, a], vs[:, 2])
        arc = dict(a=a, ca=ca, cz=cz, r=r, bmin=vs[:, b].min(), bmax=vs[:, b].max(), soffit=list(comp))
        for o in arches:
            if o['a'] == a and abs(o['ca'] - ca) < 1.0 and abs(o['cz'] - cz) < 0.5 and abs(o['bmin'] - arc['bmin']) < 0.5:
                o['ca'] = (o['ca'] + ca) / 2; o['cz'] = (o['cz'] + cz) / 2; o['r'] = (o['r'] + r) / 2; o['soffit'] += arc['soffit']; break
        else: arches.append(arc)
    return arches

def sel(v_w, arches, tol):
    for o in arches:
        a = o['a']; b = 1 - a
        if not (o['bmin'] - 0.3 <= v_w[b] <= o['bmax'] + 0.3): continue
        if v_w.z < o['cz'] - 0.05: continue
        if abs(math.hypot(v_w[a] - o['ca'], v_w.z - o['cz']) - o['r']) < tol: return o
    return None

def lower(obj, arches, tol):
    mw = obj.matrix_world; inv = mw.inverted(); idx = []
    for v in obj.data.vertices:
        w = mw @ v.co
        if sel(w, arches, tol) is not None:
            w.z -= DROP; v.co = inv @ w; idx.append(v.index)
    obj.data.update(); return set(idx)

def wverts(obj):
    mw = obj.matrix_world
    return [mw @ v.co for v in obj.data.vertices]

def analyze(fn):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, fn))
    objs = {n: bpy.data.objects[n] for n in ("body", "outline", "tile_collider")}
    others = [o.name for o in bpy.data.objects if o.type == 'MESH' and o.name not in objs]
    body = objs["body"]
    bm0 = bmesh.new(); bm0.from_mesh(body.data); bm0.transform(body.matrix_world); bm0.normal_update(); bm0.faces.ensure_lookup_table()
    arches = detect_arches(bm0); bm0.free()
    rec = dict(file=fn, others=others, arches=[("xy"[o['a']], round(o['ca'], 2), round(o['cz'], 2), round(o['r'], 2), round(o['bmin'], 2), round(o['bmax'], 2)) for o in arches])
    before = {n: wverts(o) for n, o in objs.items()}
    moved = {}
    for n, o in objs.items():
        moved[n] = lower(o, arches, 0.35 if n != "outline" else 0.45)
    after = {n: wverts(o) for n, o in objs.items()}
    chk = {}
    for n in objs:
        bad = 0
        for i, (p, q) in enumerate(zip(before[n], after[n])):
            d = q - p
            if i in moved[n]:
                if abs(d.z + DROP) > 1e-4 or abs(d.x) > 1e-4 or abs(d.y) > 1e-4: bad += 1
            elif d.length > 1e-6: bad += 1
        chk[n] = dict(moved=len(moved[n]), total=len(before[n]), bad=bad, movedMaxZ=round(max(before[n][i].z for i in moved[n]), 3) if moved[n] else None)
    rec["check"] = chk
    miss = {}
    for n in objs:
        c = 0
        for i, p in enumerate(before[n]):
            if i not in moved[n] and sel(p, arches, 0.9) is not None and p.z > min(o['cz'] for o in arches) - 0.05:
                c += 1
        miss[n] = c
    rec["nearCurveUnmoved"] = miss
    crowns = []
    for o in arches:
        zs = [before["body"][i].z for i in moved["body"] if sel(before["body"][i], arches, 0.35) is o]
        if zs: crowns.append((round(max(zs), 3), round(max(zs) - DROP, 3)))
    rec["crownBeforeAfter"] = crowns
    rec["topZ"] = {n: round(max(p.z for p in before[n]), 3) for n in objs}
    rec["tris"] = {n: tris(o) for n, o in objs.items()}
    rec["images"] = [im.name for im in bpy.data.images]
    bpy.ops.object.select_all(action='SELECT')
    dst = os.path.join(OUT, fn)
    bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='AUTO', export_tangents=True, export_normals=True)
    rec["bytes"] = os.path.getsize(dst); rec["srcBytes"] = os.path.getsize(os.path.join(SRC, fn))
    log.append(rec)

for fn in sorted(os.listdir(SRC)):
    if fn.endswith(".glb"):
        try: analyze(fn)
        except Exception as e:
            import traceback; log.append(dict(file=fn, fail=repr(e), tb=traceback.format_exc()))
with open(os.path.join(OUT, "plain_tall_log.json"), "w") as f: json.dump(log, f, indent=1)
