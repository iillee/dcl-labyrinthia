
import json, struct, os
import numpy as np
exec(open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\uvcheck.py").read().split("for f in sorted")[0])
out = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\uvcheck2.txt", "w")
for f in ["tile32-straight.glb", "tile32-cross.glb", "tile32-ramp.glb"]:
    js, bin_ = load(os.path.join(D, f))
    for node in js['nodes']:
        if node.get('name') != 'body' or 'mesh' not in node: continue
        pr = js['meshes'][node['mesh']]['primitives'][0]
        P = acc(js, bin_, pr['attributes']['POSITION']); U = acc(js, bin_, pr['attributes']['TEXCOORD_0']); I = acc(js, bin_, pr['indices']).reshape(-1)
        out.write("== %s  y range [%.1f, %.1f]\n" % (f, P[:,1].min(), P[:,1].max()))
        rows = []
        for t in range(0, len(I), 3):
            a, b, c = I[t:t+3]
            e1, e2 = P[b]-P[a], P[c]-P[a]; n = np.cross(e1, e2); A = np.linalg.norm(n)/2
            if A < 1e-6: continue
            n = n/np.linalg.norm(n)
            # tangent basis
            t1 = e1/np.linalg.norm(e1); t2 = np.cross(n, t1)
            L = np.array([[e1@t1, e1@t2],[e2@t1, e2@t2]])        # local 2D coords
            Uv = np.array([U[b]-U[a], U[c]-U[a]])
            J = np.linalg.solve(L, Uv)                          # d(uv)/d(local)
            s = np.linalg.svd(J, compute_uv=False)*4.0           # 1.0 = 4 m per repeat
            rows.append((s[0], s[1], n.round(2).tolist(), P[a].round(1).tolist(), P[b].round(1).tolist()))
        rows.sort(key=lambda r: r[0]/max(r[1],1e-9), reverse=True)
        for r in rows[:6]: out.write("  sv %.2f %.2f n=%s a=%s b=%s\n" % r)
        out.write("  median sv: %.2f %.2f\n" % (np.median([r[0] for r in rows]), np.median([r[1] for r in rows])))
out.close()
