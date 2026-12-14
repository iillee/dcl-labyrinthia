
import bpy, os, bmesh, math
import numpy as np
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\assets\models\tiles32"
out = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\arch_analysis.txt", "w")
def fit_circle(a, z):
    A = np.c_[2*a, 2*z, np.ones(len(a))]; b = a*a + z*z
    sol = np.linalg.lstsq(A, b, rcond=None)[0]; ca, cz = sol[0], sol[1]; r = math.sqrt(sol[2] + ca*ca + cz*cz)
    res = np.abs(np.hypot(a-ca, z-cz) - r).max(); return ca, cz, r, res
for fn in sorted(os.listdir(D)):
    if not fn.endswith(".glb"): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(D, fn))
    body = bpy.data.objects["body"]
    bm = bmesh.new(); bm.from_mesh(body.data); bm.transform(body.matrix_world)
    bm.normal_update(); bm.faces.ensure_lookup_table()
    out.write("== %s faces %d\n" % (fn, len(bm.faces)))
    cand = set()
    for f in bm.faces:
        n = f.normal
        for ax in (0, 1):
            if abs(n[ax]) < 0.02 and 0.03 < abs(n.z) < 0.999 and abs(n[1-ax]) > 0.03:
                cand.add((f.index, 1-ax))  # arch plane spanned by axis (1-ax) and z
    faces = {i: a for i, a in cand}
    seen = set()
    for i0, a in list(faces.items()):
        if i0 in seen: continue
        stack = [i0]; comp = []
        while stack:
            i = stack.pop()
            if i in seen or faces.get(i) != a: continue
            seen.add(i); comp.append(i)
            for e in bm.faces[i].edges:
                for g in e.link_faces:
                    if g.index not in seen: stack.append(g.index)
        if len(comp) < 3: continue
        bm.faces.ensure_lookup_table()
        vs = np.array([v.co[:] for i in comp for v in bm.faces[i].verts])
        ca, cz, r, res = fit_circle(vs[:, a], vs[:, 2])
        b = 1 - a
        out.write("  arch axis=%s centre=(%.2f, z %.2f) r=%.2f res=%.3f %s-range[%.2f,%.2f] zrange[%.2f,%.2f] n=%d\n" % ("xy"[a], ca, cz, r, res, "xy"[b], vs[:, b].min(), vs[:, b].max(), vs[:, 2].min(), vs[:, 2].max(), len(comp)))
    # long vertical edges
    cs = []
    for e in bm.edges:
        v0, v1 = e.verts
        if abs(v0.co.x - v1.co.x) < 1e-3 and abs(v0.co.y - v1.co.y) < 1e-3 and abs(v0.co.z - v1.co.z) > 20 and len(e.link_faces) == 2:
            n0, n1 = e.link_faces[0].normal, e.link_faces[1].normal
            convex = (n0 + n1).dot((v0.co + v1.co) / 2 - Vector_c(e)) if False else 0
            cs.append((round(v0.co.x, 2), round(v0.co.y, 2), round(min(v0.co.z, v1.co.z), 1), round(max(v0.co.z, v1.co.z), 1), tuple(round(c, 2) for c in n0), tuple(round(c, 2) for c in n1)))
    for c in sorted(cs): out.write("  vedge %s\n" % (c,))
out.close()
