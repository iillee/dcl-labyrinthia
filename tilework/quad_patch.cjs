const fs=require('fs');const f=process.argv[2];let s=fs.readFileSync(f,'utf8');
const a=s.indexOf('    # adjacency');const b=s.indexOf('    pts = [v.co.copy() for v in chain]');if(a<0||b<0)throw 'nf';
const rep=[
"    # weld by position: the mesh is split into islands",
"    key = lambda v: tuple(round(c, 4) for c in v.co)",
"    adj = {}",
"    pos = {}",
"    for e in cut_edges:",
"        ka, kb = key(e.verts[0]), key(e.verts[1])",
"        if ka == kb: continue",
"        pos[ka] = e.verts[0].co.copy(); pos[kb] = e.verts[1].co.copy()",
"        adj.setdefault(ka, set()).add(kb); adj.setdefault(kb, set()).add(ka)",
"    ends = [k for k in adj if len(adj[k]) == 1]",
"    start = min(ends, key=lambda k: k[1 - axis])",
"    chain = [start]; prev = None; cur = start",
"    while True:",
"        nxt = [k for k in adj[cur] if k != prev]",
"        if not nxt: break",
"        prev, cur = cur, nxt[0]; chain.append(cur)",
"        if len(chain) > 10000: break",
"    nrmap = {}",
"    for f in bm.faces:",
"        if f.normal.z <= 0.3: continue",
"        for v in f.verts:",
"            nrmap.setdefault(key(v), []).append(f.normal.copy())",
""].join('\n');
s=s.slice(0,a)+rep+s.slice(b);
s=s.replace('pts = [v.co.copy() for v in chain]','pts = [pos[k].copy() for k in chain]');
const c=s.indexOf('    for v in chain:\n        ns');const d=s.indexOf('    bm.free()\n    return pts');if(c<0||d<0)throw 'nf2';
s=s.slice(0,c)+"    for k in chain:\n        ns = nrmap.get(k, [])\n        n = sum(ns, Vector((0, 0, 0)))\n        nrms.append(n.normalized() if n.length > 0 else Vector((0, 0, 1)))\n"+s.slice(d);
fs.writeFileSync(f,s);console.log('patched');