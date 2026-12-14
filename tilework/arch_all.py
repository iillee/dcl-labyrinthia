
import bpy, os, sys, math, bmesh, random, json
import numpy as np
ROOT = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
SRC = os.path.join(ROOT, "assets", "models", "tiles32")
DEST = os.path.join(ROOT, "tilework", "arch_all_out"); os.makedirs(DEST, exist_ok=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ONLY = args[0].split(',') if args and args[0] != 'all' else None
DROP = 1.5
STEP = 10.767; DECK = 0.25
EMB, GJ, GAP = 0.25, 0.07, 0.45
KEY_HALF = 6.5
WEDGES = [13.5, 15.5, 12.0, 16.0, 12.5, 14.0]
DEPTH = [1.9, 2.2, 1.9, 2.1, 1.8, 2.0]; KEY_DEPTH = 2.4
PROT = [0.36, 0.45, 0.36, 0.45, 0.36, 0.45]; KEY_PROT = 0.6
IMP_PROT = 0.5
VARIANTS = {"full": dict(H=[2.9, 3.6, 2.1, 2.167], depth=-100.0, lite=False)}
for d in (20, 45, 70, 100): VARIANTS["lite-d%d" % d] = dict(H=[6.5, 4.267], depth=-float(d), lite=True)
log = open(os.path.join(DEST, "gen_log.txt"), "a")
def L(*a): log.write(" ".join(str(x) for x in a) + "\n"); log.flush()
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def fit_circle(a, z):
    A = np.c_[2*a, 2*z, np.ones(len(a))]; b = a*a + z*z
    s = np.linalg.lstsq(A, b, rcond=None)[0]; ca, cz = s[0], s[1]
    return ca, cz, math.sqrt(s[2] + ca*ca + cz*cz)
def boundaries(H, zmin):
    out = []; per = 0
    while True:
        z = DECK - per * STEP
        for h in [0] + list(np.cumsum(H))[:-1]:
            out.append(z - h)
        per += 1
        if z - STEP < zmin - STEP: break
    return sorted(out, reverse=True)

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
        arc = dict(a=a, ca=ca, cz=cz, r=r, bmin=vs[:, b].min(), bmax=vs[:, b].max())
        for o in arches:
            if o['a'] == a and abs(o['ca'] - ca) < 1.0 and abs(o['cz'] - cz) < 0.5 and abs(o['bmin'] - arc['bmin']) < 0.5:
                o['ca'] = (o['ca'] + ca) / 2; o['cz'] = (o['cz'] + cz) / 2; o['r'] = (o['r'] + r) / 2; break
        else: arches.append(arc)
    return arches

def lower(obj, arches):
    mw = obj.matrix_world; inv = mw.inverted(); n = 0
    for v in obj.data.vertices:
        w = mw @ v.co
        for o in arches:
            a = o['a']; b = 1 - a
            if not (o['bmin'] - 0.3 <= w[b] <= o['bmax'] + 0.3): continue
            if w.z < o['cz'] - 0.05: continue
            if abs(math.hypot(w[a] - o['ca'], w.z - o['cz']) - o['r']) < 0.35:
                w.z -= DROP; v.co = inv @ w; n += 1; break
    obj.data.update(); return n

def column_faces(bm, zs):
    planes = {}
    for f in bm.faces:
        n = f.normal
        if abs(n.z) > 0.01: continue
        if abs(n.x) > 0.99: ax = 0
        elif abs(n.y) > 0.99: ax = 1
        else: continue
        sa = 1 - ax
        vs = [v.co for v in f.verts]
        b = sum(v[ax] for v in vs) / len(vs)
        xs = []
        for i in range(len(vs)):
            p, q = vs[i], vs[(i+1) % len(vs)]
            if (p.z - zs) * (q.z - zs) < 0:
                t = (zs - p.z) / (q.z - p.z); xs.append(p[sa] + t * (q[sa] - p[sa]))
        xs.sort()
        sg_ = 1 if n[ax] > 0 else -1
        key = None
        for kk in planes:
            if kk[0] == ax and kk[2] == sg_ and abs(kk[1] - b) < 0.05: key = kk; break
        if key is None: key = (ax, round(b, 3), sg_)
        for i in range(0, len(xs) - 1, 2): planes.setdefault(key, []).append([xs[i], xs[i+1]])
    faces = []
    for (ax, b, sg), iv in planes.items():
        iv.sort(); merged = []
        for s0, s1 in iv:
            if merged and s0 <= merged[-1][1] + 0.05: merged[-1][1] = max(merged[-1][1], s1)
            else: merged.append([s0, s1])
        for s0, s1 in merged:
            if s1 - s0 > 2.0: faces.append(dict(ax=ax, b=b, sg=sg, s0=s0, s1=s1))
    return faces

def build_tile(fn, vname, V):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, fn))
    body = bpy.data.objects["body"]; outline = bpy.data.objects["outline"]; coll = bpy.data.objects["tile_collider"]
    base = (tris(body), tris(outline), tris(coll))
    bm0 = bmesh.new(); bm0.from_mesh(body.data); bm0.transform(body.matrix_world); bm0.normal_update(); bm0.faces.ensure_lookup_table()
    arches = detect_arches(bm0); bm0.free()
    moved = [lower(o, arches) for o in (body, outline, coll)]
    for o in arches: o['cz'] -= DROP
    H = V['H']; ZB = V['depth']; lite = V['lite']
    B = boundaries(H, ZB - 20)
    def ib_of(o):  # impost bottom: course boundary at least 1.2 under the springline
        return max(z for z in B if z <= o['cz'] - 1.2) if lite is False else max(z for z in B if z <= o['cz'] - 1.2)
    for o in arches: o['ib'] = ib_of(o)
    bm1 = bmesh.new(); bm1.from_mesh(body.data); bm1.transform(body.matrix_world); bm1.normal_update()
    zs = min(o['cz'] for o in arches) - 6.0
    faces = column_faces(bm1, zs); bm1.free()
    bm = bmesh.new()
    def prism_xy(pts, zb, zt):
        lo = [bm.verts.new((x, y, zb)) for x, y in pts]; hi = [bm.verts.new((x, y, zt)) for x, y in pts]
        bm.faces.new(lo); bm.faces.new(hi[::-1])
        for i in range(len(pts)): bm.faces.new([lo[i], lo[(i+1) % len(pts)], hi[(i+1) % len(pts)], hi[i]])
    def wall_box(ax, b, sg, s0, s1, zb, zt, prot):
        # block on a wall plane: normal axis ax at coordinate b, outward sign sg, spanning s0..s1 along the other axis
        n0, n1 = (b - EMB * sg, b + prot * sg)
        lo_n, hi_n = min(n0, n1), max(n0, n1)
        if ax == 0: pts = [(lo_n, s0), (hi_n, s0), (hi_n, s1), (lo_n, s1)]
        else: pts = [(s0, lo_n), (s0, hi_n), (s1, hi_n), (s1, lo_n)]
        prism_xy(pts, zb, zt)
    def ring_prism(o, side_b, poly, prot):
        a = o['a']; sgn = 1 if side_b == 'max' else -1; b = o['bmax'] if side_b == 'max' else o['bmin']
        # only where the tile's wall is actually behind the stone (no floating arcs)
        cs = sum(p[0] for p in poly) / len(poly); czz = sum(p[1] for p in poly) / len(poly)
        oc = Vector((b + sgn * 0.3, cs, czz)) if a == 1 else Vector((cs, b + sgn * 0.3, czz))
        dv = Vector((-sgn, 0, 0)) if a == 1 else Vector((0, -sgn, 0))
        if bvh.ray_cast(oc, dv, 0.6)[0] is None:
            skipped[0] += 1; return
        n0, n1 = b - EMB * sgn, b + prot * sgn
        ring = []
        for (s, z) in poly:
            ring.append((n0, s, z) if a == 1 else (s, n0, z))
        ring2 = []
        for (s, z) in poly:
            ring2.append((n1, s, z) if a == 1 else (s, n1, z))
        A_ = [bm.verts.new(c) for c in ring]; B_ = [bm.verts.new(c) for c in ring2]
        bm.faces.new(A_); bm.faces.new(B_[::-1])
        for i in range(len(poly)): bm.faces.new([A_[i], A_[(i+1) % len(poly)], B_[(i+1) % len(poly)], B_[i]])
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    dg = bpy.context.evaluated_depsgraph_get(); bmw = body.matrix_world
    bvh = BVHTree.FromPolygons([bmw @ v.co for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons])
    skipped = [0]
    R_IN_OFF = -0.03
    nst = 0
    for o in arches:
        ca, cz, r = o['ca'], o['cz'], o['r'] + R_IN_OFF
        edge = None
        if abs(ca - 0.0) < 0.4: edge = -0.06
        elif abs(ca + 32.0) < 0.4: edge = -31.94
        def P(sg, ang, rr): return (ca + sg * rr * math.sin(math.radians(ang)), cz + rr * math.cos(math.radians(ang)))
        for side_b in ('min', 'max'):
            sides = []
            for sg in (-1, 1):
                spring = ca + sg * o['r']
                if -32.3 <= spring <= 0.3 or edge is None: sides.append(sg)
            if edge is None:   # full keystone
                poly = [P(-1, KEY_HALF - GAP/2, r), P(1, KEY_HALF - GAP/2, r), P(1, KEY_HALF - GAP/2, r + KEY_DEPTH), P(-1, KEY_HALF - GAP/2, r + KEY_DEPTH)]
                ring_prism(o, side_b, poly, KEY_PROT); nst += 1
            for sg in sides:
                if edge is not None:
                    pin0 = (edge, cz + math.sqrt(max(r*r - (edge-ca)**2, 0))); pout0 = (edge, cz + math.sqrt(max((r+KEY_DEPTH)**2 - (edge-ca)**2, 0)))
                    ring_prism(o, side_b, [pin0, P(sg, KEY_HALF - GAP/2, r), P(sg, KEY_HALF - GAP/2, r + KEY_DEPTH), pout0], KEY_PROT); nst += 1
                a0 = KEY_HALF + GAP/2
                for k, w in enumerate(WEDGES):
                    a1 = 90.0 if k == len(WEDGES) - 1 else a0 + w - GAP
                    ring_prism(o, side_b, [P(sg, a0, r), P(sg, a1, r), P(sg, a1, r + DEPTH[k]), P(sg, a0, r + DEPTH[k])], PROT[k]); nst += 1
                    a0 += w
    # classify column faces
    for f in faces:
        f['arches'] = []; f['wide'] = False
        for o in arches:
            if f['ax'] == 1 - o['a'] and min(abs(f['b'] - o['bmin']), abs(f['b'] - o['bmax'])) < 0.2:
                f['wide'] = True
                for sp in (o['ca'] - o['r'], o['ca'] + o['r']):
                    if min(abs(sp - f['s0']), abs(sp - f['s1'])) < 0.35: f['arches'].append(o)
            elif f['ax'] == o['a'] and min(abs(f['b'] - (o['ca'] - o['r'])), abs(f['b'] - (o['ca'] + o['r']))) < 0.35 and o['bmin'] - 0.3 <= (f['s0'] + f['s1']) / 2 <= o['bmax'] + 0.3:
                f['arches'].append(o)
        f['top'] = max([o['ib'] for o in f['arches']]) if f['arches'] else None
    # corners: perpendicular face whose plane is at this face's end and whose interval covers this face's plane
    def corner(f, end):
        s = f['s0'] if end == 0 else f['s1']
        for g in faces:
            if g['ax'] != f['ax'] and abs(g['b'] - s) < 0.06 and g['s0'] - 0.06 <= f['b'] <= g['s1'] + 0.06: return g
        return None
    imposts = set()
    for f in faces:
        if not f['wide'] or f['top'] is None: continue
        for o in f['arches']:
            if abs(o['ib'] - f['top']) > 0.01: continue
            key = (f['ax'], round(f['b'], 2), round(f['s0'], 2), round(o['ib'], 2))
            if key in imposts: continue
            imposts.add(key)
            ext0 = IMP_PROT if corner(f, 0) else 0.0; ext1 = IMP_PROT if corner(f, 1) else 0.0
            wall_box(f['ax'], f['b'], f['sg'], f['s0'] - ext0, f['s1'] + ext1, o['ib'], o['cz'], IMP_PROT)
    rng = random.Random(11)
    nblk = 0
    def clip(f, s0, s1, zb, zt):
        for o in arches:
            if not f['wide'] or f['ax'] != 1 - o['a']: continue
            if min(abs(f['b'] - o['bmin']), abs(f['b'] - o['bmax'])) > 0.2: continue
            if zt <= o['cz'] + 0.01: continue
            zn = min(max(o['cz'], zb), zt); R2 = o['r'] + 2.35
            dz = zn - o['cz']
            if abs(dz) >= R2: continue
            half = math.sqrt(R2 * R2 - dz * dz)
            lo, hi = o['ca'] - half, o['ca'] + half
            if s1 <= lo or s0 >= hi: continue
            if s0 < lo: s1 = min(s1, lo)
            elif s1 > hi: s0 = max(s0, hi)
            else: return None
        return (s0, s1) if s1 - s0 > 0.9 else None
    for f in faces:
        if f['top'] is None: continue
        c0, c1 = corner(f, 0), corner(f, 1)
        cid0 = int(round(f['s0'] * 3 + f['b'] * 7)) & 1; cid1 = int(round(f['s1'] * 3 + f['b'] * 7)) & 1
        zs_ = [z for z in B if z <= f['top'] + 1e-6 and z > ZB + 0.3]
        for k, zt0 in enumerate(zs_):
            zb0 = max(zs_[k + 1] if k + 1 < len(zs_) else zt0 - H[0], ZB)
            if zt0 - zb0 < 0.8: continue
            zt, zb = zt0 - GJ/2, zb0 + GJ/2
            kk = int(round((DECK - zt0) / 0.37))
            def wraps(cid, isWide): return ((k + cid) % 2 == 0) == isWide
            w0 = c0 is not None and wraps(cid0, f['wide']); w1 = c1 is not None and wraps(cid1, f['wide'])
            S0 = f['s0'] - 0.8 if w0 else (f['s0'] + EMB + GJ if c0 else f['s0'])
            S1 = f['s1'] + 0.8 if w1 else (f['s1'] - EMB - GJ if c1 else f['s1'])
            longL = rng.uniform(3.4, 3.9); shortL = rng.uniform(1.9, 2.3)
            segs = []
            if f['wide']:
                if lite:
                    split = f['s0'] + (f['s1'] - f['s0']) * (0.42 if k % 2 == 0 else 0.58)
                    segs = [(S0, split - GJ/2, 0.3), (split + GJ/2, S1, 0.2)]
                else:
                    aL = longL if (k % 2 == 0) else shortL; aR = shortL if (k % 2 == 0) else longL
                    m0, m1 = f['s0'] + aL, f['s1'] - aR
                    segs = [(S0, m0 - GJ/2, 0.3 if aL > 3 else 0.2), (m0 + GJ/2, m1 - GJ/2, 0.22), (m1 + GJ/2, S1, 0.3 if aR > 3 else 0.2)]
            else:
                # jamb: corner quoins only (lite: only on the courses where the jamb takes the corner)
                for end, c, w, S in ((0, c0, w0, S0), (1, c1, w1, S1)):
                    if c is None: continue
                    if lite and not w: continue
                    ln = longL if ((k + end) % 2 == 0) else shortL
                    if end == 0: segs.append((S, f['s0'] + ln, 0.3 if ln > 3 else 0.2))
                    else: segs.append((f['s1'] - ln, S, 0.3 if ln > 3 else 0.2))
                if not lite and segs and len(segs) == 2 and segs[0][1] + GJ > segs[1][0]:
                    mid = (segs[0][1] + segs[1][0]) / 2; segs = [(segs[0][0], mid - GJ/2, segs[0][2]), (mid + GJ/2, segs[1][1], segs[1][2])]
            for s0, s1, pr in segs:
                c = clip(f, s0, s1, zb, zt)
                if c is None: continue
                wall_box(f['ax'], f['b'], f['sg'], c[0], c[1], zb, zt, pr); nblk += 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    uvl = bm.loops.layers.uv.new(body.data.uv_layers[0].name)
    for f in bm.faces:
        for l in f.loops: l[uvl].uv = (0.998, 0.998)
    me = bpy.data.meshes.new("detail"); bm.to_mesh(me); bm.free()
    detail = bpy.data.objects.new("detail", me); bpy.context.scene.collection.objects.link(detail)
    me.materials.append(body.data.materials[0])
    hull = detail.copy(); hull.data = detail.data.copy(); bpy.context.scene.collection.objects.link(hull)
    omat = outline.data.materials[0]
    hull.data.materials.clear(); hull.data.materials.append(body.data.materials[0]); hull.data.materials.append(omat)
    mod = hull.modifiers.new("Solidify", 'SOLIDIFY')
    mod.thickness = 0.06; mod.offset = 1.0; mod.use_flip_normals = True; mod.use_rim = True; mod.use_even_offset = True
    mod.material_offset = 1; mod.material_offset_rim = 1
    bpy.ops.object.select_all(action='DESELECT'); hull.select_set(True); bpy.context.view_layer.objects.active = hull
    bpy.ops.object.modifier_apply(modifier="Solidify")
    hb = bmesh.new(); hb.from_mesh(hull.data)
    bmesh.ops.delete(hb, geom=[f for f in hb.faces if f.material_index == 0], context='FACES_ONLY')
    hb.to_mesh(hull.data); hb.free()
    for p in hull.data.polygons: p.material_index = 0
    hull.data.materials.clear(); hull.data.materials.append(omat)
    dt, ht = tris(detail), tris(hull)
    def join_into(target, src):
        src.data.transform(target.matrix_world.inverted() @ src.matrix_world); src.matrix_world = target.matrix_world
        bpy.ops.object.select_all(action='DESELECT'); src.select_set(True); target.select_set(True); bpy.context.view_layer.objects.active = target
        bpy.ops.object.join()
    join_into(body, detail); join_into(outline, hull)
    bpy.ops.object.select_all(action='SELECT')
    name = fn[:-4] + ("" if vname == "full" else "-" + vname) + ".glb"
    dst = os.path.join(DEST, name)
    bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='AUTO', export_tangents=False, export_normals=True)
    rec = dict(file=name, tile=fn[:-4], variant=vname, base=base, moved=moved, arches=[(("xy"[o['a']]), round(o['ca'], 2), round(o['cz'], 2), round(o['r'], 2), round(o['ib'], 3)) for o in arches],
               faces=len(faces), facesTop=sum(1 for f in faces if f['top'] is not None), stones=nst - skipped[0], skippedStones=skipped[0], blocks=nblk, imposts=len(imposts), detailTris=dt, hullTris=ht,
               body=tris(body), outline=tris(outline), collider=tris(coll), collVerts=len(coll.data.vertices), collMaxZ=round(max((coll.matrix_world @ v.co).z for v in coll.data.vertices), 3), collAbove0=sum(1 for v in coll.data.vertices if (coll.matrix_world @ v.co).z > 0), bytes=os.path.getsize(dst))
    L(json.dumps(rec))
    return rec

recs = []
for fn in sorted(os.listdir(SRC)):
    if not fn.endswith(".glb"): continue
    if ONLY and fn[:-4].replace("tile32-", "") not in ONLY: continue
    for vname, V in VARIANTS.items():
        try: recs.append(build_tile(fn, vname, V))
        except Exception as e:
            import traceback; L("FAIL", fn, vname, repr(e), traceback.format_exc().replace("\n", " | "))
log.close()

