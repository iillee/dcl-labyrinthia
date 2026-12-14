
import json, struct, sys, os, math
import numpy as np
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\assets\models\tiles32"
out = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\uvcheck2.txt", "w")
def load(path):
    b = open(path, 'rb').read()
    jl, _ = struct.unpack('<II', b[12:20]); js = json.loads(b[20:20+jl]); off = 20 + jl
    bl, _ = struct.unpack('<II', b[off:off+8]); bin_ = b[off+8:off+8+bl]
    return js, bin_
def acc(js, bin_, i):
    a = js['accessors'][i]; bv = js['bufferViews'][a['bufferView']]
    n = {'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
    dt = {5126:np.float32, 5123:np.uint16, 5125:np.uint32}[a['componentType']]
    o = bv.get('byteOffset',0) + a.get('byteOffset',0)
    stride = bv.get('byteStride')
    if stride and stride != n*np.dtype(dt).itemsize:
        raw = np.frombuffer(bin_, np.uint8, count=a['count']*stride, offset=o).reshape(a['count'], stride)
        return np.frombuffer(raw[:, :n*np.dtype(dt).itemsize].tobytes(), dt).reshape(a['count'], n)
    return np.frombuffer(bin_, dt, count=a['count']*n, offset=o).reshape(a['count'], n)
for f in sorted(os.listdir(D)):
    if not f.endswith('.glb'): continue
    js, bin_ = load(os.path.join(D, f))
    for ni, node in enumerate(js['nodes']):
        if 'mesh' not in node or node.get('name') != 'body': continue
        pr = js['meshes'][node['mesh']]['primitives'][0]
        P = acc(js, bin_, pr['attributes']['POSITION']); U = acc(js, bin_, pr['attributes']['TEXCOORD_0']); I = acc(js, bin_, pr['indices']).reshape(-1)
        bad = 0; tot = 0; worst = []
        for t in range(0, len(I), 3):
            a, b, c = I[t:t+3]
            e1, e2 = P[b]-P[a], P[c]-P[a]; area = np.linalg.norm(np.cross(e1, e2)) / 2
            if area < 1e-6: continue
            u1, u2 = U[b]-U[a], U[c]-U[a]; uvarea = abs(u1[0]*u2[1]-u1[1]*u2[0]) / 2
            ratio = uvarea / area * 16.0   # expected 1.0 when 1 uv unit = 4 m
            tot += 1
            if ratio < 0.5 or ratio > 2.0: bad += 1; worst.append((round(float(ratio),3), round(float(area),1), P[a].round(1).tolist()))
        worst.sort(key=lambda w: w[0])
        out.write("%s: %d tris, %d with density off by >2x; ranges UV u[%.1f,%.1f] v[%.1f,%.1f]\n" % (f, tot, bad, U[:,0].min(), U[:,0].max(), U[:,1].min(), U[:,1].max()))
        for w in (worst[:3] + worst[-2:]): out.write("   %s\n" % (w,))
out.close()
