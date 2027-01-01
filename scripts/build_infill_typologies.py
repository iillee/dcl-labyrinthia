
"""
build_infill_typologies.py — blockout GLBs for the two walkable city-infill typologies (branch exp/city-infill).

Run (Blender 4.5):
  blender -b --python scripts/build_infill_typologies.py -- <out_dir> [preview_dir]

Conventions copied from assets/models/pinkzone/pinkzone-tile-flat.glb (the flush cap these replace):
  * native units, placed at TILE_SCALE = 2 like the cap; footprint x,y in [-11, 11] (44 x 44 m)
  * entity origin = tile origin: deck top at native z = +0.25, cap underside at native z = -15.25
  * nodes: 'body' (Masonry material, double sided), 'outline' (black, back faces only, inverted hull ~0.04 native),
    'tile_collider' (no material -> invisible; collides through invisibleMeshesCollisionMask)
Model space here is Blender Z-up; the glTF export turns it into Y-up with identity node transforms
(same world orientation as the cap, whose nodes carry the SketchUp +90 deg X rotation).
"""
import bpy, bmesh, math, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.path.join(os.getcwd(), 'assets', 'models', 'infill')
PREV = argv[1] if len(argv) > 1 else None
os.makedirs(OUT, exist_ok=True)

HALF = 11.0
DECK = 0.25
BOTTOM = -15.25
OUTLINE_T = 0.04

# ── Sunken courtyard (metres -> native) ──
SINK = 1.6 / 2          # courtyard floor 1.6 m below the deck
RIM_W = 2.0             # 4 m wide flush perimeter rim
STAIR_HALF_W = 3.0      # 12 m wide centred entry stairs
STAIR_RUN = 3.2         # 6.4 m run for the 1.6 m drop (slope ~14 deg)
STEP_H = 0.2 / 2        # 0.2 m risers
N_STEPS = 8

# ── Raised walk-in pavilion (native; 1 native = 2 m) ──
PIER = 3.0              # 6 m corner piers -> 16 m wide openings
WALL_T = 1.5            # 3 m arcade wall thickness
ARCH_SPRING = 2.6       # 5.2 m: straight jambs up to here
ARCH_RISE = 1.0         # segmental arch crown at 7.2 m
ARCADE_TOP = 4.6        # top of the arcade walls / underside of the roof slab (9.2 m)
SLAB_T = 0.5            # roof slab 1 m
PARAPET_H = 0.7
PARAPET_T = 0.6
BELV_POST = 1.6
BELV_H = 2.2            # belvedere posts
BELV_SPRING = 1.2
CROWN_T = 0.5
CAP_H = 0.1


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat_body():
    m = bpy.data.materials.new('Masonry_infill')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.8, 0.8, 0.82, 1)
    b.inputs['Metallic'].default_value = 0
    b.inputs['Roughness'].default_value = 0.5
    m.use_backface_culling = False
    m.use_nodes = True
    return m


def mat_outline():
    m = bpy.data.materials.new('Outline')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0, 0, 0, 1)
    b.inputs['Metallic'].default_value = 0
    b.inputs['Roughness'].default_value = 1
    m.use_backface_culling = True
    return m


class Builder:
    """Collects closed pieces; finish() unions them one by one with the Manifold boolean solver."""
    def __init__(self):
        self.pieces = []

    def _obj(self, verts, faces):
        me = bpy.data.meshes.new('piece')
        me.from_pydata(verts, [], faces)
        me.update()
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new('piece', me)
        bpy.context.scene.collection.objects.link(ob)
        self.pieces.append(ob)

    def add_mesh(self, verts, faces):
        self._obj(verts, faces)

    def box(self, x0, x1, y0, y1, z0, z1):
        v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
             (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        self._obj(v, f)

    def prism(self, poly_xz, y0, y1):
        """Extrude a polygon given in (x, z) along Y."""
        n = len(poly_xz)
        verts = [(x, y0, z) for x, z in poly_xz] + [(x, y1, z) for x, z in poly_xz]
        faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, n + j, n + i))
        self._obj(verts, faces)

    def finish(self, name, material):
        ob = self.pieces[0]
        for other in self.pieces[1:]:
            mod = ob.modifiers.new('union', 'BOOLEAN')
            mod.operation = 'UNION'
            mod.solver = 'MANIFOLD'
            mod.object = other
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.modifier_apply(modifier=mod.name)
            bpy.data.objects.remove(other, do_unlink=True)
        ob.name = name
        ob.data.name = name
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(ob.data)
        bm.free()
        if material:
            ob.data.materials.clear()
        ob.data.materials.append(material)
        for p in ob.data.polygons:
            p.use_smooth = False
        return ob


def rot_z_copy(builder_fn, turns):
    pass


def rot_poly(poly, turns):
    out = []
    for x, z in poly:
        for _ in range(turns % 4):
            x, z = -z, x
        out.append((x, z))
    return out


def build_sunken():
    b = Builder()
    floor = DECK - SINK
    inner = HALF - RIM_W
    # solid masonry mass from the cap underside up to the courtyard floor
    b.box(-HALF, HALF, -HALF, HALF, BOTTOM, floor)
    # perimeter rim, flush with the surrounding decks
    b.box(-HALF, HALF, inner, HALF, floor, DECK)
    b.box(-HALF, HALF, -HALF, -inner, floor, DECK)
    b.box(-HALF, -inner, -inner, inner, floor, DECK)
    b.box(inner, HALF, -inner, inner, floor, DECK)
    # centred stepped entry on each side, descending INWARD from the rim's inner lip to the courtyard floor
    run_step = STAIR_RUN / N_STEPS
    prof = [(inner, floor), (inner, DECK)]
    d = inner
    for k in range(N_STEPS):
        z = DECK - (k + 1) * STEP_H
        prof.append((d, z))          # riser down
        d -= run_step
        prof.append((d, z))          # tread inward
    # prof ends at (inner - STAIR_RUN, floor)
    clean = []
    for p in prof:
        if not clean or abs(clean[-1][0] - p[0]) > 1e-6 or abs(clean[-1][1] - p[1]) > 1e-6:
            clean.append(p)
    prof = clean
    n = len(prof)
    for side in range(4):
        def mp(d, w, z, side=side):
            if side == 0: return (d, w, z)
            if side == 1: return (w, d, z)
            if side == 2: return (-d, -w, z)
            return (-w, -d, z)
        verts = [mp(dd, w, z) for dd, z in prof for w in (-STAIR_HALF_W, STAIR_HALF_W)]
        faces = []
        for i in range(n):
            j = (i + 1) % n
            faces.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
        faces.append(tuple(2 * i for i in range(n - 1, -1, -1)))
        faces.append(tuple(2 * i + 1 for i in range(n)))
        b.add_mesh(verts, faces)
    # central stepped plinth (future obelisk / basin base)
    b.box(-1.9, 1.9, -1.9, 1.9, floor, floor + 0.15)
    b.box(-1.4, 1.4, -1.4, 1.4, floor + 0.15, floor + 0.30)
    b.box(-0.9, 0.9, -0.9, 0.9, floor + 0.30, floor + 0.45)
    return b


def arch_cut_profile(half_w, z_bottom, spring, rise, segs=14):
    """Segmental arch opening profile in (x, z): rectangle up to spring, circular arc above."""
    pts = [(-half_w, z_bottom), (half_w, z_bottom), (half_w, spring)]
    R = (half_w ** 2 + rise ** 2) / (2 * rise)
    zc = spring + rise - R
    a0 = math.atan2(spring - zc, half_w)
    a1 = math.pi - a0
    for i in range(segs + 1):
        a = a0 + (a1 - a0) * i / segs
        pts.append((R * math.cos(a), zc + R * math.sin(a)))
    pts.append((-half_w, spring))
    # dedupe
    out = []
    for p in pts:
        if not out or abs(out[-1][0] - p[0]) > 1e-6 or abs(out[-1][1] - p[1]) > 1e-6:
            out.append(p)
    return out


def cut_arches(ob, half_w, z_bottom, spring, rise, r_in, r_out, z_limit_top=None):
    """Cut the same arch opening through the wall band [r_in, r_out] on all 4 sides."""
    prof = arch_cut_profile(half_w, z_bottom, spring, rise)
    for side in range(4):
        def mp(u, w, z, side=side):
            # u = along the wall, w = outward distance from centre
            if side == 0: return (w, u, z)
            if side == 1: return (-u, w, z)
            if side == 2: return (-w, -u, z)
            return (u, -w, z)
        n = len(prof)
        bm = bmesh.new()
        verts = [bm.verts.new(mp(u, w, z)) for w in (r_in, r_out) for u, z in prof]
        bm.verts.ensure_lookup_table()
        bm.faces.new(verts[:n][::-1])
        bm.faces.new(verts[n:])
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((verts[i], verts[j], verts[n + j], verts[n + i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('cutter')
        bm.to_mesh(me)
        print('cutter side', side, 'volume', round(bm.calc_volume(signed=True),2), 'nonmanifold', sum(1 for e in bm.edges if not e.is_manifold))
        bm.free()
        c = bpy.data.objects.new('cutter', me)
        bpy.context.scene.collection.objects.link(c)
        mod = ob.modifiers.new('cut', 'BOOLEAN')
        mod.operation = 'DIFFERENCE'
        mod.solver = 'MANIFOLD'
        mod.object = c
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(c, do_unlink=True)


def cut_piece_arches(piece, half_w, z_bottom, spring, rise, r_in, r_out):
    """Cut the arch opening through ONE wall piece on all 4 sides (used before the union)."""
    cut_arches(piece, half_w, z_bottom, spring, rise, r_in, r_out)


def build_pavilion():
    b = Builder()
    # solid base: replaces the cap, top flush with the surrounding decks
    b.box(-HALF, HALF, -HALF, HALF, BOTTOM, DECK)
    top_arc = DECK + ARCADE_TOP
    # four thick corner piers
    for sx in (-1, 1):
        for sy in (-1, 1):
            xs = sorted([sx * HALF, sx * (HALF - PIER)])
            ys = sorted([sy * HALF, sy * (HALF - PIER)])
            b.box(xs[0], xs[1], ys[0], ys[1], DECK, top_arc)
    # arcade walls between the piers (cut later)
    # roof slab over the hall
    slab0 = top_arc
    slab1 = slab0 + SLAB_T
    b.box(-HALF, HALF, -HALF, HALF, slab0, slab1)
    # stepped cornice lip
    b.box(-HALF, HALF, -HALF, HALF, slab1 - 0.2, slab1)
    # rooftop parapet ring
    p1 = slab1 + PARAPET_H
    b.box(-HALF, HALF, HALF - PARAPET_T, HALF, slab1, p1)
    b.box(-HALF, HALF, -HALF, -HALF + PARAPET_T, slab1, p1)
    b.box(HALF - PARAPET_T, HALF, -HALF, HALF, slab1, p1)
    b.box(-HALF, -HALF + PARAPET_T, -HALF, HALF, slab1, p1)
    # open belvedere: corner posts + arched beams
    bh = HALF - 1.2
    b0 = slab1
    b1 = slab1 + BELV_H
    for sx in (-1, 1):
        for sy in (-1, 1):
            xs = sorted([sx * bh, sx * (bh - BELV_POST)])
            ys = sorted([sy * bh, sy * (bh - BELV_POST)])
            b.box(xs[0], xs[1], ys[0], ys[1], b0, b1)
    bt = 1.0
    # crown slab + stepped cap
    c1 = b1 + CROWN_T
    b.box(-bh - 0.3, bh + 0.3, -bh - 0.3, bh + 0.3, b1, c1)
    b.box(-bh + 1.6, bh - 1.6, -bh + 1.6, bh - 1.6, c1, c1 + CAP_H * 0.5)
    b.box(-bh + 3.4, bh - 3.4, -bh + 3.4, bh - 3.4, c1 + CAP_H * 0.5, c1 + CAP_H)
    return b, bh, bt, b0


def make_outline(body):
    ob = body.copy()
    ob.data = body.data.copy()
    ob.name = 'outline'
    bpy.context.scene.collection.objects.link(ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    # offset along vertex normals
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * OUTLINE_T
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.clear()
    ob.data.materials.append(mat_outline())
    return ob


# ── Art Deco raised walk-in pavilion remix (native units; 1 native = 2 m) ─────────────────────────────
# Tall subtly-pointed monumental walk-through arches on all 4 sides, framed by 3 recessed concentric arch rings;
# groin-vaulted crossing inside; fluted corner piers; three ziggurat setbacks with toothed fin shoulders;
# stepped fluted crown. Everything stays inside the 44 x 44 m cap footprint.
M = 0.5                      # metres -> native
D_OPEN_HALF = 5.5 * M        # half of the 11 m wide opening
D_SPRING = 8.6 * M           # jambs straight up to 8.6 m
D_RISE = 6.4 * M             # subtly pointed head, crown at 15.0 m
D_RING_BAND = 0.55 * M       # each concentric ring widens the arch by 0.55 m
D_RING_DEPTH = 0.45 * M      # each ring recessed 0.45 m deeper
D_N_RINGS = 3
D_T1_TOP = 19.5 * M          # ground tier top (above deck)
D_S1 = 2.6 * M               # setback inset per tier (deeper, so the shaft tapers)
D_T2_TOP = 25.0 * M
D_T3_TOP = 27.4 * M
D_FIN_H = 1.5 * M
D_FIN_W = 0.9 * M
D_FIN_D = 0.45 * M
D_GROOVE_W = 0.55 * M
D_GROOVE_D = 0.35 * M


def side_map(side):
    def mp(u, w, z):
        if side == 0: return (u, w, z)
        if side == 1: return (w, -u, z)
        if side == 2: return (-u, -w, z)
        return (-w, u, z)
    return mp


def pointed_profile(half_w, z_bottom, spring, rise, segs=12):
    """Subtly pointed arch: straight jambs to spring, then two circular arcs meeting at a point."""
    c = (rise * rise - half_w * half_w) / (2 * half_w)
    R = half_w + c
    a_top = math.atan2(rise, c)
    pts = [(-half_w, z_bottom), (half_w, z_bottom), (half_w, spring)]
    # right arc: centre (-c, spring), from angle 0 to a_top
    for i in range(1, segs + 1):
        a = a_top * i / segs
        pts.append((-c + R * math.cos(a), spring + R * math.sin(a)))
    # left arc: centre (+c, spring), from pi - a_top to pi
    for i in range(1, segs + 1):
        a = (math.pi - a_top) + a_top * i / segs
        pts.append((c + R * math.cos(a), spring + R * math.sin(a)))
    pts.append((-half_w, spring))
    out = []
    for p in pts:
        if not out or abs(out[-1][0] - p[0]) > 1e-6 or abs(out[-1][1] - p[1]) > 1e-6:
            out.append(p)
    if abs(out[0][0] - out[-1][0]) < 1e-6 and abs(out[0][1] - out[-1][1]) < 1e-6:
        out.pop()
    return out


def cut_profile_prism(ob, prof, side, w0, w1):
    mp = side_map(side)
    n = len(prof)
    bm = bmesh.new()
    verts = [bm.verts.new(mp(u, w, z)) for w in (w0, w1) for u, z in prof]
    bm.verts.ensure_lookup_table()
    bm.faces.new(verts[:n][::-1])
    bm.faces.new(verts[n:])
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((verts[i], verts[j], verts[n + j], verts[n + i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('cutter')
    bm.to_mesh(me)
    bm.free()
    c = bpy.data.objects.new('cutter', me)
    bpy.context.scene.collection.objects.link(c)
    mod = ob.modifiers.new('cut', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.solver = 'MANIFOLD'
    mod.object = c
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(c, do_unlink=True)


def cut_box_side(ob, side, u0, u1, w0, w1, z0, z1):
    mp = side_map(side)
    corners = [(u0, w0), (u1, w0), (u1, w1), (u0, w1)]
    verts = [mp(u, w, z0) for u, w in corners] + [mp(u, w, z1) for u, w in corners]
    faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me = bpy.data.meshes.new('cutter')
    me.from_pydata(verts, [], faces)
    me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    c = bpy.data.objects.new('cutter', me)
    bpy.context.scene.collection.objects.link(c)
    mod = ob.modifiers.new('cut', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.solver = 'MANIFOLD'
    mod.object = c
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(c, do_unlink=True)


def box_side(b, side, u0, u1, w0, w1, z0, z1):
    mp = side_map(side)
    corners = [(u0, w0), (u1, w0), (u1, w1), (u0, w1)]
    verts = [mp(u, w, z0) for u, w in corners] + [mp(u, w, z1) for u, w in corners]
    faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    b.add_mesh(verts, faces)


def tier_flutes(ob, half, z0, z1, n_per_face, margin):
    """Recessed vertical grooves on all 4 faces of a square tier of half-width `half`."""
    span = 2 * (half - margin)
    for side in range(4):
        for k in range(n_per_face):
            u = -(half - margin) + span * (k + 0.5) / n_per_face
            cut_box_side(ob, side, u - D_GROOVE_W / 2, u + D_GROOVE_W / 2, half - D_GROOVE_D, half + 0.3, z0, z1)


def pier_flutes(ob, outer_u, half, z0, z1):
    """Grooves on the corner-pier portions of each ground-tier face (|u| between outer_u and half)."""
    for side in range(4):
        for sgn in (-1, 1):
            lo, hi = sorted([sgn * outer_u, sgn * half])
            width = hi - lo
            n = 4
            for k in range(n):
                u = lo + width * (k + 0.5) / n
                cut_box_side(ob, side, u - D_GROOVE_W / 2, u + D_GROOVE_W / 2, half - D_GROOVE_D, half + 0.3, z0, z1)


def shoulder_fins(b, lower_half, upper_half, z_ledge):
    """Toothed vertical fins standing on a setback shoulder, along all 4 edges."""
    w_out = lower_half - 0.1 * M
    w_in = w_out - D_FIN_D
    span_half = upper_half - 0.6 * M
    n = max(3, int(round(2 * span_half / (2.2 * M))))
    for side in range(4):
        for k in range(n):
            u = -span_half + 2 * span_half * (k + 0.5) / n
            box_side(b, side, u - D_FIN_W / 2, u + D_FIN_W / 2, w_in, w_out, z_ledge - 0.05, z_ledge + D_FIN_H)
        # corner fin wrapping the corner
    for sx in (-1, 1):
        for sy in (-1, 1):
            pass


def build_pavilion_deco():
    b = Builder()
    # solid base: replaces the cap, top flush with the surrounding decks
    b.box(-HALF, HALF, -HALF, HALF, BOTTOM, DECK)
    t1 = DECK + D_T1_TOP
    t2 = DECK + D_T2_TOP
    t3 = DECK + D_T3_TOP
    h2 = HALF - D_S1
    h3 = HALF - 2 * D_S1
    # ground tier (full footprint) + two setback tiers
    b.box(-HALF, HALF, -HALF, HALF, DECK, t1)
    b.box(-h2, h2, -h2, h2, t1 - 0.05, t2)
    b.box(-h3, h3, -h3, h3, t2 - 0.05, t3)
    shoulder_fins(b, HALF, h2, t1)
    shoulder_fins(b, h2, h3, t2)
    # crown: toothed shoulder, stepped-in drum, narrow tall finned lantern, stepped pyramidal cap
    shoulder_fins(b, h3, h3 - 2.2 * M, t3)
    c_a = h3 - 2.2 * M
    c_b = c_a - 1.8 * M
    lan = 3.3 * M * 2   # half-width: lantern about 13.2 m across
    z = t3
    b.box(-c_a, c_a, -c_a, c_a, z - 0.05, z + 0.55 * M); z += 0.55 * M
    b.box(-c_b, c_b, -c_b, c_b, z - 0.05, z + 0.55 * M); z += 0.55 * M
    lan_base = z
    lan_top = z + 5.0 * M
    b.box(-lan, lan, -lan, lan, z - 0.05, lan_top)
    fin_w = 0.55 * M
    fin_p = 0.42 * M
    for side in range(4):
        for k in range(6):
            u = -lan + (2 * lan) * (k + 0.5) / 6
            box_side(b, side, u - fin_w / 2, u + fin_w / 2, lan - 0.04, lan + fin_p, lan_base + 0.2 * M, lan_top + 0.35 * M)
    z = lan_top
    steps = 4
    for k in range(steps):
        hh = (lan + fin_p) * (1 - (k + 1) / (steps + 0.8))
        b.box(-hh, hh, -hh, hh, z - 0.05, z + 0.48 * M)
        z += 0.48 * M
    b.box(-0.32 * M, 0.32 * M, -0.32 * M, 0.32 * M, z - 0.05, z + 0.45 * M)
    top = z + 0.45 * M
    body = b.finish('body', mat_body())

    # lantern relief is the proud vertical fins added above
    # flutes on setback tiers
    tier_flutes(body, h3, t2 + 0.4 * M, t3 - 0.3 * M, 9, 0.9 * M)
    tier_flutes(body, h2, t1 + D_FIN_H + 0.3 * M, t2 - 0.3 * M, 11, 0.9 * M)

    # ground tier: concentric recessed rings (outermost, shallowest first), then the through opening
    zb = DECK - 0.01
    spring = DECK + D_SPRING
    for k in range(D_N_RINGS, 0, -1):
        hw = D_OPEN_HALF + k * D_RING_BAND
        depth = (D_N_RINGS - k + 1) * D_RING_DEPTH
        prof = pointed_profile(hw, zb, spring, D_RISE + k * D_RING_BAND)
        for side in range(4):
            cut_profile_prism(body, prof, side, HALF - depth, HALF + 0.6)
    outer_ring = D_OPEN_HALF + D_N_RINGS * D_RING_BAND
    # pier flutes, from a plinth up to below the tier top
    pier_flutes(body, outer_ring + 0.9 * M, HALF, DECK + 1.2 * M, t1 - 0.8 * M)
    # through openings on all 4 sides (cross vault inside)
    prof = pointed_profile(D_OPEN_HALF, zb, spring, D_RISE)
    for side in range(4):
        cut_profile_prism(body, prof, side, -(HALF + 0.6), HALF + 0.6)
    bm = bmesh.new(); bm.from_mesh(body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    nonman = sum(1 for e in bm.edges if not e.is_manifold)
    boundary = sum(1 for e in bm.edges if e.is_boundary)
    zs = [v.co.z for v in bm.verts]
    print('PAVILION nonmanifold', nonman, 'boundary', boundary, 'zmax', round(max(zs), 3),
          'height_above_deck_m', round((max(zs) - DECK) * 2, 2), 'vol', round(bm.calc_volume(signed=True), 2))
    bm.to_mesh(body.data); bm.free()
    return body


def export(objs, path):
    for o in bpy.context.scene.objects:
        o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_normals=True, export_texcoords=False,
                              export_materials='EXPORT')


def build_all():
    reset()
    body = build_sunken().finish('body', mat_body())
    outline = make_outline(body)
    col = body.copy(); col.data = body.data.copy(); col.name = 'tile_collider'
    bpy.context.scene.collection.objects.link(col)
    col.data.materials.clear()
    export([body, outline, col], os.path.join(OUT, 'infill-sunken-court.glb'))

    reset()
    b, bh, bt, b0 = build_pavilion()
    half_open = HALF - PIER
    top_arc = DECK + ARCADE_TOP
    walls = Builder()
    walls.box(-HALF, HALF, HALF - WALL_T, HALF, DECK, top_arc)
    walls.box(-HALF, HALF, -HALF, -HALF + WALL_T, DECK, top_arc)
    walls.box(HALF - WALL_T, HALF, -(HALF - PIER), HALF - PIER, DECK, top_arc)
    walls.box(-HALF, -HALF + WALL_T, -(HALF - PIER), HALF - PIER, DECK, top_arc)
    for pc in walls.pieces:
        cut_arches(pc, half_open, DECK - 0.05, DECK + ARCH_SPRING, ARCH_RISE, HALF - WALL_T - 0.3, HALF + 0.6)
    b1 = b0 + BELV_H
    bel = Builder()
    bel.box(-bh, bh, bh - bt, bh, b0, b1)
    bel.box(-bh, bh, -bh, -bh + bt, b0, b1)
    bel.box(bh - bt, bh, -(bh - BELV_POST), bh - BELV_POST, b0, b1)
    bel.box(-bh, -bh + bt, -(bh - BELV_POST), bh - BELV_POST, b0, b1)
    for pc in bel.pieces:
        cut_arches(pc, bh - BELV_POST, b0 - 0.02, b0 + BELV_SPRING, 0.7, bh - bt - 0.3, bh + 0.6)
    b.pieces.extend(walls.pieces)
    b.pieces.extend(bel.pieces)
    body = b.finish('body', mat_body())
    bm = bmesh.new(); bm.from_mesh(body.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(body.data); bm.free()
    outline = make_outline(body)
    col = body.copy(); col.data = body.data.copy(); col.name = 'tile_collider'
    bpy.context.scene.collection.objects.link(col)
    col.data.materials.clear()
    print('Skipping retired infill-raised-pavilion.glb; towers use tower05.')


if '--pavilion-deco' in argv:
    reset()
    body = build_pavilion_deco()
    outline = make_outline(body)
    col = body.copy(); col.data = body.data.copy(); col.name = 'tile_collider'
    bpy.context.scene.collection.objects.link(col)
    col.data.materials.clear()
    print('Skipping retired infill-raised-pavilion.glb; towers use tower05.')
    print('WROTE pavilion', OUT)
elif '--debugcut' in argv:
    reset()
    b, bh, bt, b0 = build_pavilion()
    half_open = HALF - PIER
    top_arc = DECK + ARCADE_TOP
    walls = Builder()
    walls.box(-HALF, HALF, HALF - WALL_T, HALF, DECK, top_arc)
    walls.box(-HALF, HALF, -HALF, -HALF + WALL_T, DECK, top_arc)
    walls.box(HALF - WALL_T, HALF, -(HALF - PIER), HALF - PIER, DECK, top_arc)
    walls.box(-HALF, -HALF + WALL_T, -(HALF - PIER), HALF - PIER, DECK, top_arc)
    for pc in walls.pieces:
        cut_arches(pc, half_open, DECK - 0.05, DECK + ARCH_SPRING, ARCH_RISE, HALF - WALL_T - 0.3, HALF + 0.6)
    b1 = b0 + BELV_H
    bel = Builder()
    bel.box(-bh, bh, bh - bt, bh, b0, b1)
    bel.box(-bh, bh, -bh, -bh + bt, b0, b1)
    bel.box(bh - bt, bh, -(bh - BELV_POST), bh - BELV_POST, b0, b1)
    bel.box(-bh, -bh + bt, -(bh - BELV_POST), bh - BELV_POST, b0, b1)
    for pc in bel.pieces:
        cut_arches(pc, bh - BELV_POST, b0 - 0.02, b0 + BELV_SPRING, 0.7, bh - bt - 0.3, bh + 0.6)
    b.pieces.extend(walls.pieces)
    b.pieces.extend(bel.pieces)
    body = b.finish('body', mat_body())
    half_open = HALF - PIER
    prof = arch_cut_profile(half_open, DECK - 0.05, DECK + ARCH_SPRING, ARCH_RISE)
    print('prof', [(round(a,2), round(c,2)) for a,c in prof])
    cut_arches(body, half_open, DECK - 0.05, DECK + ARCH_SPRING, ARCH_RISE, HALF - WALL_T - 0.3, HALF + 0.6)
    from collections import Counter
    c=Counter()
    for v in body.data.vertices:
        if abs(v.co.x) < 6 and 0.3 < v.co.z < 2.5:
            c[(round(v.co.y,2))] += 1
    print('y counts', sorted(c.items()))
    c=Counter(round(v.co.z,2) for v in body.data.vertices)
    print('z', sorted(c.items()))
    bm=bmesh.new(); bm.from_mesh(body.data)
    bm2=bm.copy()
    res=bmesh.ops.bisect_plane(bm2, geom=bm2.verts[:]+bm2.edges[:]+bm2.faces[:], plane_co=(0,0,1.5), plane_no=(0,0,1))
    ys=sorted(set(round(v.co.y,2) for e in res['geom_cut'] if isinstance(e,bmesh.types.BMEdge) for v in e.verts if abs(v.co.x)<5))
    print('debug slice ys at |x|<5', ys, 'verts', len(body.data.vertices), 'cut', len(res['geom_cut']))
    pts=sorted(set((round(v.co.x,2), round(v.co.y,2)) for e in res['geom_cut'] if isinstance(e,bmesh.types.BMEdge) for v in e.verts))
    print('slice pts', pts)
elif '--debug' in argv:
    reset(); bb=build_sunken()
    for i,p in enumerate(bb.pieces):
        bm=bmesh.new(); bm.from_mesh(p.data)
        xs=[v.co.x for v in p.data.vertices]; ys=[v.co.y for v in p.data.vertices]; zs=[v.co.z for v in p.data.vertices]
        print('piece',i,'nonmanifold',sum(1 for e in bm.edges if not e.is_manifold),'x',round(min(xs),2),round(max(xs),2),'y',round(min(ys),2),round(max(ys),2),'z',round(min(zs),2),round(max(zs),2),'vol', round(bm.calc_volume(signed=True),2))
        bm.free()
else:
    build_all()
    print('WROTE', OUT)
