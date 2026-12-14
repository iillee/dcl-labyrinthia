
import bpy, os, sys, math, bmesh, json
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(ROOT, "assets", "models", "tiles32")
OUT = os.path.join(ROOT, "tilework", "hybrid_out"); os.makedirs(OUT, exist_ok=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ONLY = args[0].split(',') if args and args[0] != 'all' else None
DROP = 1.5
STEP = 10.767; DECK = 0.25
EMB = 0.2; GJ = 0.06; GAP = 0.5
KEY_HALF = 6.5
WEDGES = [19.0, 23.0, 20.0, 21.5]   # 4 big voussoirs per half + keystone
RING_DEPTH = 2.0; KEY_DEPTH = 2.4
PROT = 0.4; KEY_PROT = 0.6; IMP_PROT = 0.5; SOFFIT_PROT = 0.22
PLAIN = (0.125, 1.0 / 6.0)   # centre of a block in the texture (white)
TEX = 512; TILE_U = 16.0          # texture covers 16 x 16 native units
COURSES = 3; CH = STEP / COURSES  # 3 courses per tier step
log = open(os.path.join(OUT, "hybrid_log.txt"), "w")
def L(*a): log.write(" ".join(str(x) for x in a) + "\n"); log.flush()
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

def lower(obj, arches):
    mw = obj.matrix_world; inv = mw.inverted()
    for v in obj.data.vertices:
        w = mw @ v.co
        for o in arches:
            a = o['a']; b = 1 - a
            if not (o['bmin'] - 0.3 <= w[b] <= o['bmax'] + 0.3): continue
            if w.z < o['cz'] - 0.05: continue
            if abs(math.hypot(w[a] - o['ca'], w.z - o['cz']) - o['r']) < 0.35:
                w.z -= DROP; v.co = inv @ w; break
    obj.data.update()

# ---------------- texture: coursed ashlar joint lines, tileable, 512 ----------------
def make_texture():
    N = TEX; img = np.ones((N, N), np.float32)
    px_per_unit = N / TILE_U
    jw = 0.11 * px_per_unit            # joint width in px (~3.5 px)
    dark = 0.42
    rows = COURSES                        # exactly 3 courses per STEP; v spans one STEP
    ch_px = N / rows
    rng = np.random.default_rng(3)
    for ri in range(rows):
        v0 = ri * ch_px; v1 = (ri + 1) * ch_px
        # horizontal bed joint
        for dv in range(int(math.floor(-jw/2)), int(math.ceil(jw/2)) + 1):
            img[int(round(v0)) + dv if 0 <= int(round(v0)) + dv < N else (int(round(v0)) + dv) % N, :] = dark
        # vertical joints: 2 blocks per 16 units -> spacing 8; stagger half a block on odd courses
        # absolute course index parity: rows index; use ri % 2
        off = 0.0 if ri % 2 == 0 else 4.0
        xs = [off, off + 8.0]
        # slightly varied widths but tileable: keep spacing 8
        for x in xs:
            xp = x / TILE_U * N
            for dx in range(int(math.floor(-jw/2)), int(math.ceil(jw/2)) + 1):
                col = int(round(xp)) + dx
                a0 = int(round(v0)); a1 = int(round(v1))
                img[a0:a1, col % N] = dark
    # subtle tone variation per block
    for ri in range(rows):
        a0 = int(round(ri * ch_px)); a1 = int(round((ri + 1) * ch_px))
        off = 0.0 if ri % 2 == 0 else 4.0
        for bi, x in enumerate([off, off + 8.0]):
            x0 = int(round(x / TILE_U * N)); x1 = int(round((x + 8.0) / TILE_U * N))
            tone = 0.93 + 0.07 * rng.random()
            for xx in range(x0, x1):
                img[a0:a1, xx % N] = np.minimum(img[a0:a1, xx % N], tone) if tone < 1 else img[a0:a1, xx % N]
                if img[a0:a1, xx % N].min() > dark + 0.01: img[a0:a1, xx % N] = tone
    im = bpy.data.images.new("ashlar_joints", N, N, alpha=False)
    rgba = np.ones((N, N, 4), np.float32)
    for c in range(3): rgba[..., c] = img
    im.pixels.foreach_set(rgba.ravel())
    p = os.path.join(OUT, "ashlar_joints.png"); im.filepath_raw = p; im.file_format = 'PNG'; im.save()
    return p

# bed joint heights (course boundaries), anchored at deck top, repeating every STEP
def course_bounds():
    out = []
    for per in range(-1, 20):
        for k in range(COURSES):
            out.append(DECK - per * STEP - k * CH)
    return sorted(out, reverse=True)
CB = course_bounds()

def build(fn, texpath):
    name = fn[:-4]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, fn))
    body = bpy.data.objects["body"]; outline = bpy.data.objects["outline"]; coll = bpy.data.objects["tile_collider"]
    base = (tris(body), tris(outline), tris(coll))
    bm0 = bmesh.new(); bm0.from_mesh(body.data); bm0.transform(body.matrix_world); bm0.normal_update(); bm0.faces.ensure_lookup_table()
    arches = detect_arches(bm0)
    soffit_ids = set(i for o in arches for i in o['soffit'])
    face_arch = {i: k for k, o in enumerate(arches) for i in o['soffit']}
    bm0.free()
    for o in (body, outline, coll): lower(o, arches)
    for o in arches: o['cz'] -= DROP
    # impost bottom: first course boundary at least 1.2 below springing
    for o in arches: o['ib'] = max(z for z in CB if z <= o['cz'] - 1.2)
    # ---------- UVs on body: planar ashlar on walls; soffits mapped by arch angle so joints match voussoirs ----------
    def bounds_deg():
        B = [-KEY_HALF, KEY_HALF]; a0 = KEY_HALF
        for w in WEDGES[:-1]:
            a0 += w; B += [-a0, a0]
        return sorted(B + [-90.0, 90.0])
    BD = bounds_deg()
    def soffit_u(t):
        t = max(-90.0, min(90.0, t))
        for i in range(len(BD) - 1):
            if t <= BD[i + 1] or i == len(BD) - 2:
                return 0.5 * (i + (t - BD[i]) / (BD[i + 1] - BD[i]))
    me = body.data
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    uvl = bm.loops.layers.uv.active
    mw = body.matrix_world; rot = mw.to_3x3()
    nwall = 0; nsoff = 0
    for f in bm.faces:
        n = (rot @ f.normal).normalized()
        wall = abs(n.z) < 0.05 and (abs(n.x) > 0.99 or abs(n.y) > 0.99) and f.index not in soffit_ids
        oa = arches[face_arch[f.index]] if f.index in face_arch else None
        for l in f.loops:
            w = mw @ l.vert.co
            if wall:
                s = w.y if abs(n.x) > 0.99 else w.x
                l[uvl].uv = (s / TILE_U, (w.z - DECK) / STEP)
            elif oa is not None:
                a = oa['a']; b = 1 - a
                t = math.degrees(math.atan2(w[a] - oa['ca'], max(w.z - oa['cz'], 0.0)))
                fb = (w[b] - oa['bmin']) / max(oa['bmax'] - oa['bmin'], 1e-3)
                l[uvl].uv = (soffit_u(t), 0.04 + 0.25 * max(0.0, min(1.0, fb)))
            else:
                l[uvl].uv = PLAIN
        if wall: nwall += 1
        if oa is not None: nsoff += 1
    bm.to_mesh(me); bm.free()
    # ---------- modelled detail: flat-faceted prisms, no back faces, hand-built hull ----------
    bmwd = bmesh.new(); bmwd.from_mesh(me); bmwd.transform(mw)
    bvh = BVHTree.FromBMesh(bmwd); bmwd.free()
    bd = bmesh.new(); bh = bmesh.new(); HO = 0.05
    def P3(a, nb, s, z): return (nb, s, z) if a == 1 else (s, nb, z)   # a = arch axis index (s axis)
    def face(bmx, vs, want):
        f = bmx.faces.new(vs); f.normal_update()
        if f.normal.dot(want) < 0: f.normal_flip()
        return f
    def offset_poly(poly, d):
        # convex polygon offset outward by d (2D)
        cx = sum(p[0] for p in poly) / len(poly); cz_ = sum(p[1] for p in poly) / len(poly)
        lines = []
        n = len(poly)
        for i in range(n):
            p, q = Vector(poly[i]), Vector(poly[(i + 1) % n])
            e = (q - p).normalized(); nn = Vector((e.y, -e.x))
            if nn.dot(Vector(((p.x + q.x) / 2 - cx, (p.y + q.y) / 2 - cz_))) < 0: nn = -nn
            lines.append((p + nn * d, e))
        out = []
        for i in range(n):
            (p1, e1), (p2, e2) = lines[i - 1], lines[i]
            den = e1.x * e2.y - e1.y * e2.x
            if abs(den) < 1e-6: out.append(tuple(p2)); continue
            t = ((p2.x - p1.x) * e2.y - (p2.y - p1.y) * e2.x) / den
            out.append(tuple(p1 + e1 * t))
        return out
    def prism(bmx, a, poly, n0, n1, sgn, inward):
        cx = sum(p[0] for p in poly) / len(poly); cz_ = sum(p[1] for p in poly) / len(poly)
        A_ = [bmx.verts.new(P3(a, n0, s, z)) for s, z in poly]
        B_ = [bmx.verts.new(P3(a, n1, s, z)) for s, z in poly]
        k = -1 if inward else 1
        nb = Vector(P3(a, sgn, 0, 0)) * k
        face(bmx, B_, nb)
        for i in range(len(poly)):
            j = (i + 1) % len(poly)
            ms, mz = (poly[i][0] + poly[j][0]) / 2 - cx, (poly[i][1] + poly[j][1]) / 2 - cz_
            face(bmx, [A_[i], A_[j], B_[j], B_[i]], Vector(P3(a, 0, ms, mz)) * k)
    def stone(a, b, sgn, poly, prot):
        n0, n1 = b - EMB * sgn, b + prot * sgn
        prism(bd, a, poly, n0, n1, sgn, False)
        prism(bh, a, offset_poly(poly, HO), n0, n1 + HO * sgn, sgn, True)
    def supported(a, b, sgn, poly):
        cx = sum(p[0] for p in poly) / len(poly); cz_ = sum(p[1] for p in poly) / len(poly)
        pts = [(cx, cz_)] + [(cx + 0.8 * (s - cx), cz_ + 0.8 * (z - cz_)) for s, z in poly]
        for i in range(len(poly)):
            j = (i + 1) % len(poly)
            pts.append((cx + 0.8 * ((poly[i][0] + poly[j][0]) / 2 - cx), cz_ + 0.8 * ((poly[i][1] + poly[j][1]) / 2 - cz_)))
        dv = Vector(P3(a, -sgn, 0, 0))
        for s, z in pts:
            if bvh.ray_cast(Vector(P3(a, b + sgn * 0.3, s, z)), dv, 0.6)[0] is None: return False
        return True
    nst = 0; skipped = 0; cuts = 0
    for o in arches:
        a = o['a']; ca, cz, r = o['ca'], o['cz'], o['r'] - 0.03
        edge = None
        if abs(ca) < 0.4: edge = -0.06
        elif abs(ca + 32.0) < 0.4: edge = -31.94
        sides = [sg for sg in (-1, 1) if edge is None or -32.3 <= ca + sg * o['r'] <= 0.3]
        spans = []   # ordered across the arch: (t0, t1, key)
        for sg in sides:
            a0 = KEY_HALF + GAP / 2; half = []
            for k, w in enumerate(WEDGES):
                a1 = 90.0 if k == len(WEDGES) - 1 else a0 + w - GAP
                half.append((sg * a0, sg * a1, False)); a0 += w
            if edge is not None:
                tcut = math.degrees(math.asin(max(-1, min(1, (edge - ca) / max(r, 1e-6)))))
                half.insert(0, tuple(sorted((tcut, sg * (KEY_HALF - GAP / 2)))) + (True,))
            spans += half
        if edge is None: spans.append((-(KEY_HALF - GAP / 2), KEY_HALF - GAP / 2, True))
        spans.sort(key=lambda s: (s[0] + s[1]))
        for side_b, sgn in (('min', -1), ('max', 1)):
            b = o['bmax'] if side_b == 'max' else o['bmin']
            polys = []
            for t0, t1, key in spans:
                depth = KEY_DEPTH if key else RING_DEPTH
                q0, q1 = math.radians(t0), math.radians(t1)
                poly = [(ca + r * math.sin(q0), cz + r * math.cos(q0)), (ca + r * math.sin(q1), cz + r * math.cos(q1)),
                        (ca + (r + depth) * math.sin(q1), cz + (r + depth) * math.cos(q1)), (ca + (r + depth) * math.sin(q0), cz + (r + depth) * math.cos(q0))]
                polys.append((poly, key, supported(a, b, sgn, poly)))
            # keep the longest contiguous supported run (>= 2 stones) -> ring ends on a radial joint, no fragments
            best = (0, 0); i = 0
            while i < len(polys):
                if not polys[i][2]: i += 1; continue
                j = i
                while j < len(polys) and polys[j][2]: j += 1
                if j - i > best[1] - best[0]: best = (i, j)
                i = j
            if best[1] - best[0] < 2: best = (0, 0)
            if 0 < best[1] - best[0] < len(polys): cuts += 1
            skipped += len(polys) - (best[1] - best[0])
            for poly, key, ok in polys[best[0]:best[1]]:
                stone(a, b, sgn, poly, KEY_PROT if key else PROT); nst += 1
    # impost ledges at the springline (front, top, bottom, ends; no back)
    nimp = 0
    for o in arches:
        a = o['a']
        for b, sgn in ((o['bmin'], -1), (o['bmax'], 1)):
            dv = Vector(P3(a, -sgn, 0, 0))
            for sg in (-1, 1):
                s_spring = o['ca'] + sg * o['r']
                if bvh.ray_cast(Vector(P3(a, b + sgn * 0.3, s_spring + sg * 1.0, o['cz'] - 0.6)), dv, 0.6)[0] is None: continue
                if bvh.ray_cast(Vector(P3(a, b + sgn * 0.3, s_spring + sg * 1.0, o['ib'] + 0.2)), dv, 0.6)[0] is None: continue
                s_end = s_spring; s = s_spring + sg * 0.3
                while abs(s - s_spring) <= 14:
                    if bvh.ray_cast(Vector(P3(a, b + sgn * 0.3, s, o['cz'] - 0.6)), dv, 0.6)[0] is None: break
                    if bvh.ray_cast(Vector(P3(a, b + sgn * 0.3, s, o['ib'] + 0.2)), dv, 0.6)[0] is None: break
                    s_end = s; s += sg * 0.25
                if abs(s_end - s_spring) < 1.0: continue
                lo, hi = sorted((s_spring, s_end + sg * IMP_PROT))
                poly = [(lo, o['ib']), (hi, o['ib']), (hi, o['cz']), (lo, o['cz'])]
                n0, n1 = b - EMB * sgn, b + IMP_PROT * sgn
                prism(bd, a, poly, n0, n1, sgn, False)
                prism(bh, a, offset_poly(poly, HO), n0, n1 + HO * sgn, sgn, True); nimp += 1
    def to_obj(bmx, nm, mat):
        uv = bmx.loops.layers.uv.new(me.uv_layers[0].name)
        for f in bmx.faces:
            for l in f.loops: l[uv].uv = PLAIN
        m = bpy.data.meshes.new(nm); bmx.to_mesh(m); bmx.free()
        ob = bpy.data.objects.new(nm, m); bpy.context.scene.collection.objects.link(ob); m.materials.append(mat)
        return ob
    detail = to_obj(bd, "detail", body.data.materials[0]); hull = to_obj(bh, "hull", outline.data.materials[0])
    dt, ht = tris(detail), tris(hull)
    def join_into(target, src):
        src.data.transform(target.matrix_world.inverted() @ src.matrix_world); src.matrix_world = target.matrix_world
        bpy.ops.object.select_all(action='DESELECT'); src.select_set(True); target.select_set(True); bpy.context.view_layer.objects.active = target
        bpy.ops.object.join()
    if dt: join_into(body, detail)
    if ht: join_into(outline, hull)
    bpy.ops.object.select_all(action='SELECT')
    dst = os.path.join(OUT, fn)
    bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='AUTO', export_tangents=False, export_normals=True)
    rec = dict(file=fn, base=base, arches=[("xy"[o['a']], round(o['ca'], 2), round(o['cz'], 2), round(o['r'], 2), round(o['bmin'], 2), round(o['bmax'], 2), round(o['ib'], 2)) for o in arches],
               wallFaces=nwall, soffitFaces=nsoff, ringStones=nst, soffitBands=0, skipped=skipped, ringCuts=cuts, imposts=nimp, detailTris=dt, hullTris=ht,
               body=tris(body), outline=tris(outline), collider=tris(coll), bytes=os.path.getsize(dst))
    L(json.dumps(rec))

tex = make_texture()
for fn in sorted(os.listdir(SRC)):
    if not fn.endswith(".glb"): continue
    if ONLY and fn[:-4].replace("tile32-", "") not in ONLY: continue
    try: build(fn, tex)
    except Exception as e:
        import traceback; L("FAIL", fn, repr(e), traceback.format_exc().replace("\n", " | "))
log.close()
