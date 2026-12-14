
import bpy, os, sys, math, bmesh, json
import numpy as np
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(ROOT, "assets", "models", "tiles32")
OUT = os.path.join(ROOT, "tilework", "masonry_out")
os.makedirs(OUT, exist_ok=True)
RES = 1024
STEP = 10.767
DECK = 0.25
CH = [1.85, 2.3, 1.9, 2.5, 2.217]           # course heights in one STEP period, top down; repeats every STEP so tiers line up
CB = np.concatenate([[0], np.cumsum(CH)])    # offsets below DECK
RING, KEY = 2.1, 2.7                          # voussoir ring depth, keystone depth (native units, x2 in world)
JW = 0.17                                     # joint width
log = open(os.path.join(OUT, "bake_log.txt"), "w")
def L(*a):
    log.write(" ".join(str(x) for x in a) + "\n"); log.flush()

def hsh(a, b=0.0, c=0.0):
    return np.modf(np.abs(np.sin(np.asarray(a) * 12.9898 + np.asarray(b) * 78.233 + np.asarray(c) * 37.719) * 43758.5453))[0]

def course_of(z):
    t = (DECK - z)                       # depth below deck top
    per = np.floor(t / STEP); r = t - per * STEP
    idx = np.clip(np.searchsorted(CB, r, side='right') - 1, 0, 4)
    k = (per * 5 + idx).astype(np.int64)
    top = DECK - (per * STEP + CB[idx]); bot = DECK - (per * STEP + CB[idx + 1])
    return k, bot, top

def fit_circle(a, z):
    A = np.c_[2*a, 2*z, np.ones(len(a))]; b = a*a + z*z
    s = np.linalg.lstsq(A, b, rcond=None)[0]; ca, cz = s[0], s[1]
    return ca, cz, math.sqrt(s[2] + ca*ca + cz*cz)

_joint_cache = {}
def joints(key, k):
    # vertical joint positions along s for course k on wall 'key'; forced joints at the cell edges
    ck = (key, int(k))
    if ck in _joint_cache: return _joint_cache[ck]
    rng = np.random.default_rng(abs(hash(ck)) % (2**32))
    js = []
    for lo, hi in ((-32.0, 0.0),):
        x = lo; js.append(lo)
        x += rng.uniform(0.6, 3.4)  # stagger
        while x < hi - 1.6:
            js.append(x); x += rng.uniform(2.6, 5.6)
        js.append(hi)
    js = np.array(sorted(set([-96.0, -64.0] + js + [32.0, 64.0])))
    dbl = rng.random(len(js)) < 0.22   # block starting at js[i] is double height (only used on even courses)
    _joint_cache[ck] = (js, dbl); return js, dbl

def block_lookup(key, k, s):
    js, dbl = joints(key, k)
    i = np.clip(np.searchsorted(js, s, side='right') - 1, 0, len(js) - 2)
    return i, js[i], js[i + 1], dbl[i]

def ashlar(key, s, z):
    k, bot, top = course_of(z)
    tone = np.zeros_like(s); dj = np.full_like(s, 9.0)
    for kk in np.unique(k):
        m = k == kk
        ss = s[m]; b0 = bot[m]; t0 = top[m]
        i, l, r, d = block_lookup(key, kk, ss)
        bid = i.astype(float)
        if kk % 2 == 1:   # course below (k+1 is lower) -- a double block from the course above can reach down
            pass
        # double-height: an even course block may extend into the course below it (kk+1)
        if kk % 2 == 1:
            i2, l2, r2, d2 = block_lookup(key, kk - 1, ss)
            use = d2
            if use.any():
                kprev_top = t0 + CH[int((kk - 1) % 5)]
                l = np.where(use, l2, l); r = np.where(use, r2, r); t0 = np.where(use, kprev_top, t0); bid = np.where(use, i2 + 1000.0 * 0 - 0.5, bid)
                kk_tone = np.where(use, kk - 1, kk)
            else:
                kk_tone = np.full_like(ss, kk)
        else:
            i2, l2, r2, d2 = block_lookup(key, kk, ss)
            kk_tone = np.full_like(ss, kk)
            # this even-course block is double: no joint at its bottom
            b0 = np.where(d2, b0 - CH[int((kk + 1) % 5)], b0)
        dv = np.minimum(ss - l, r - ss); dh = np.minimum(z[m] - b0, t0 - z[m])
        dj[m] = np.minimum(dv, dh)
        tone[m] = hsh(np.floor(bid) + 0.37, kk_tone, hash(key) % 997)
    return tone, dj

def render_px(tone, dj, base, amp, jcol=0.66):
    t = base + amp * (tone - 0.5)
    edge = np.clip((dj - JW * 0.5) / 0.09, 0, 1)
    bevel = 1 - 0.07 * np.exp(-np.maximum(dj - JW * 0.5, 0) / 0.35)
    return jcol + (t * bevel - jcol) * edge

for fn in sorted(os.listdir(SRC)):
    if not fn.endswith(".glb"): continue
    name = fn[:-4]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, fn))
    objs = [o.name for o in bpy.data.objects]
    if "tile_collider" not in objs: L(name, "WARNING no tile_collider before bake", objs)
    body = bpy.data.objects["body"]
    me = body.data
    # ---- fresh non-overlapping unwrap on the body only
    while len(me.uv_layers) > 0: me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name="UVMap")
    for o in bpy.data.objects: o.select_set(False)
    bpy.context.view_layer.objects.active = body; body.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(35), island_margin=0.006, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(margin=0.006, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    mw = body.matrix_world
    bm = bmesh.new(); bm.from_mesh(me); bm.transform(mw); bm.normal_update(); bm.faces.ensure_lookup_table()
    uvl = bm.loops.layers.uv.active
    # ---- arches: faces whose normals turn in a vertical plane
    cand = {}
    for f in bm.faces:
        n = f.normal
        for ax in (0, 1):
            if abs(n[ax]) < 0.02 and 0.03 < abs(n.z) < 0.9995 and abs(n[1-ax]) > 0.03: cand[f.index] = 1 - ax
    seen = set(); arches = []; face_arch = {}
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
        arc = dict(a=a, ca=ca, cz=cz, r=r, bmin=vs[:, b].min(), bmax=vs[:, b].max(), faces=comp)
        for o in arches:   # merge pieces of the same arch
            if o['a'] == a and abs(o['ca'] - ca) < 1.0 and abs(o['cz'] - cz) < 0.5 and abs(o['bmin'] - arc['bmin']) < 0.5:
                o['ca'] = (o['ca'] + ca) / 2; o['cz'] = (o['cz'] + cz) / 2; o['r'] = (o['r'] + r) / 2; o['faces'] += comp; break
        else: arches.append(arc)
    for ai, o in enumerate(arches):
        for i in o['faces']: face_arch[i] = ai
    L(name, "arches", [(("xy"[o['a']]), round(o['ca'], 2), round(o['cz'], 2), round(o['r'], 2), round(o['bmin'], 2), round(o['bmax'], 2)) for o in arches])
    springs = max([o['cz'] for o in arches]) if arches else -13.7
    # ---- rasterise triangles into the UV atlas
    P = np.zeros((RES, RES, 3), np.float32); F = np.full((RES, RES), -1, np.int32)
    tris = bm.calc_loop_triangles()
    for tri in tris:
        uv = np.array([l[uvl].uv[:] for l in tri]) * RES - 0.5
        co = np.array([l.vert.co[:] for l in tri])
        x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
        x0, y0 = max(x0 - 1, 0), max(y0 - 1, 0); x1, y1 = min(x1 + 1, RES - 1), min(y1 + 1, RES - 1)
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        (ax_, ay_), (bx_, by_), (cx_, cy_) = uv
        den = (by_ - cy_) * (ax_ - cx_) + (cx_ - bx_) * (ay_ - cy_)
        if abs(den) < 1e-12: continue
        w0 = ((by_ - cy_) * (gx - cx_) + (cx_ - bx_) * (gy - cy_)) / den
        w1 = ((cy_ - ay_) * (gx - cx_) + (ax_ - cx_) * (gy - cy_)) / den
        w2 = 1 - w0 - w1
        e = -0.02
        m = (w0 >= e) & (w1 >= e) & (w2 >= e)
        if not m.any(): continue
        pos = w0[..., None] * co[0] + w1[..., None] * co[1] + w2[..., None] * co[2]
        P[gy[m], gx[m]] = pos[m]; F[gy[m], gx[m]] = tri[0].face.index
    filled = F >= 0
    L(name, "filled texels %.1f%%" % (100 * filled.mean()))
    # per-face attributes
    nf = len(bm.faces)
    FN = np.array([f.normal[:] for f in bm.faces]); FA = np.array([face_arch.get(i, -1) for i in range(nf)])
    FS = np.zeros((nf, 2)); FZ = np.zeros(nf)
    for f in bm.faces:
        vs = np.array([v.co[:] for v in f.verts]); n = f.normal
        sa = 1 if abs(n.x) >= abs(n.y) else 0          # s axis for a wall
        FS[f.index] = (vs[:, sa].min(), vs[:, sa].max()); FZ[f.index] = vs[:, 2].max()
    idx = np.nonzero(filled)
    fi = F[idx]; p = P[idx].astype(np.float64); n = FN[fi]
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    N = len(fi)
    cls = np.zeros(N, np.int8)   # 0 wall ashlar, 1 top, 2 bottom, 3 intrados, 4 voussoir face, 5 quoin
    tone = np.zeros(N); dj = np.full(N, 9.0)
    top = n[:, 2] > 0.6; bottom = (n[:, 2] < -0.6) & (FA[fi] < 0); intr = FA[fi] >= 0
    wall = ~(top | bottom | intr)
    xn = np.abs(n[:, 0]) >= np.abs(n[:, 1])
    s = np.where(xn, y, x); bcoord = np.where(xn, x, y)
    # walls: ashlar
    keys = np.where(xn, 0, 1) * 100000 + np.round(bcoord * 10).astype(np.int64)
    for kv in np.unique(keys[wall]):
        m = wall & (keys == kv)
        t, d = ashlar(int(kv), s[m], z[m]); tone[m] = t; dj[m] = d
    # quoins on pier corners (below the arch springing)
    k_all, kb, kt = course_of(z)
    e_edge = np.minimum(s - FS[fi, 0], FS[fi, 1] - s)
    wq = np.where(((k_all + np.where(xn, 0, 1)) % 2) == 0, 3.0, 1.75)
    pier = wall & (FZ[fi] <= springs + 0.3)
    q = pier & (e_edge < wq)
    cls[q] = 5
    tone[q] = hsh(k_all[q] + 0.71, np.round(x[q] / 4), np.round(y[q] / 4))
    dj[q] = np.minimum(np.minimum(z[q] - kb[q], kt[q] - z[q]), np.abs(wq[q] - e_edge[q]))
    # voussoirs on the arch faces and the soffit
    for ai, o in enumerate(arches):
        a = o['a']; sa_ = x if a == 0 else y; sb_ = y if a == 0 else x
        rel_s = sa_ - o['ca']; rel_z = z - o['cz']; d = np.hypot(rel_s, rel_z)
        psi = np.arctan2(np.abs(rel_s), np.maximum(rel_z, 1e-6))        # 0 at crown, pi/2 at springing
        Nv = max(7, int(round(math.pi * (o['r'] + RING / 2) / 2.3)) | 1)
        step = math.pi / Nv
        vi = np.floor((psi + step / 2) / step)                         # 0 = keystone (sits on the crown / cell edge)
        frac = (psi + step / 2) / step - vi
        arcd = np.minimum(frac, 1 - frac) * step * d
        depth = np.where(vi == 0, KEY, RING + 0.35 * (hsh(vi, round(o['ca'], 1)) - 0.5))
        onface = wall & (xn == (a == 1)) & ((np.abs(bcoord - o['bmin']) < 0.2) | (np.abs(bcoord - o['bmax']) < 0.2)) & (rel_z > -0.05) & (d > o['r'] - 0.3) & (d < o['r'] + depth)
        cls[onface] = 4
        tone[onface] = hsh(vi[onface] + 0.13, round(o['ca'], 1), 3.3)
        dj[onface] = np.minimum(arcd[onface], (o['r'] + depth[onface]) - d[onface])
        m = intr & (FA[fi] == ai)
        cls[m] = 3
        # soffit: voussoir joints continue, with staggered joints across the vault depth
        span = o['bmax'] - o['bmin']; nb = max(2, int(round(span / 3.4)))
        off = np.where(vi % 2 == 0, 0.0, 0.5) * span / nb
        u = (sb_ - o['bmin'] + off) / (span / nb); fu = u - np.floor(u)
        du = np.minimum(fu, 1 - fu) * (span / nb)
        du = np.where((sb_ - o['bmin'] < 0.05) | (o['bmax'] - sb_ < 0.05), 9.0, du)
        tone[m] = hsh(vi[m] + 0.13, np.floor(u[m]), round(o['ca'], 1))
        dj[m] = np.minimum(arcd[m], du[m])
    # deck paving (top) and flat undersides
    pv = top | bottom
    along_y = np.abs(x + 16) <= 5.2
    sp = np.where(along_y, y, x); rp = np.where(along_y, x, y)
    row = np.floor((rp + 21) / 5.0)
    L_ = 3.0 + 2.0 * hsh(row, 1.1)
    off = hsh(row, 2.2) * L_
    u = (sp + off) / L_; fu = u - np.floor(u)
    dpa = np.minimum(fu, 1 - fu) * L_
    rf = (rp + 21) / 5.0 - row; drow = np.minimum(rf, 1 - rf) * 5.0
    tone[pv] = hsh(row[pv], np.floor(u[pv]), 5.5); dj[pv] = np.minimum(dpa[pv], drow[pv])
    cls[top] = 1; cls[bottom] = 2
    grain = hsh(np.round(x * 3), np.round(y * 3), np.round(z * 3)) - 0.5
    for mode in ("painted", "accent"):
        v = np.empty(N)
        field = cls <= 2
        feat = ~field
        if mode == "painted":
            v[cls == 0] = render_px(tone[cls == 0], dj[cls == 0], 0.83, 0.10)
            v[pv] = render_px(tone[pv], dj[pv], 0.85, 0.06, 0.68)
        else:
            v[field] = 0.84
        v[feat] = render_px(tone[feat], dj[feat], 0.87, 0.08, 0.62)
        v += grain * 0.025
        img = np.zeros((RES, RES), np.float32); img[idx] = np.clip(v, 0, 1)
        # dilate into the gutters so mip levels don't bleed dark
        have = filled.copy()
        for it in range(8):
            acc = np.zeros_like(img); cnt = np.zeros_like(img)
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                acc += np.roll(np.roll(img * have, dy, 0), dx, 1); cnt += np.roll(np.roll(have.astype(np.float32), dy, 0), dx, 1)
            new = (~have) & (cnt > 0)
            img[new] = acc[new] / cnt[new]; have |= new
        img[~have] = 0.84
        im = bpy.data.images.new("%s-%s" % (name, mode), RES, RES, alpha=False)
        rgba = np.ones((RES, RES, 4), np.float32); rgba[..., 0] = img; rgba[..., 1] = img; rgba[..., 2] = img
        im.pixels.foreach_set(rgba.ravel())
        im.filepath_raw = os.path.join(OUT, "%s-%s.png" % (name, mode)); im.file_format = 'PNG'; im.save()
    L(name, "classes", {c: int((cls == c).sum()) for c in range(6)})
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, fn), export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='AUTO', export_tangents=True, export_normals=True)
    L(name, "exported", [o.name for o in bpy.data.objects])
log.close()
