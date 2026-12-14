
import os, collections
W = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework"
CELLS = {"Group_3":(0,192),"Group_4":(0,144),"Group_8":(0,-48),"Group_5":(0,96)}
out = open(os.path.join(W,"analyze.txt"),"w")
for g,(cx,cy) in CELLS.items():
    V=[]; F=[]
    for line in open(os.path.join(W,"obj",g+".obj")):
        p=line.split()
        if not p: continue
        if p[0]=="v":
            x,yo,zo=map(float,p[1:4]); V.append((x-cx, -zo-cy, yo))  # su x,y,z rel cell
        elif p[0]=="f":
            F.append([int(t.split("/")[0])-1 for t in p[1:]])
    out.write(f"== {g} verts {len(V)} faces {len(F)}\n")
    # classify faces by normal
    ups=collections.defaultdict(list); downs=collections.defaultdict(list); sides=[]
    for f in F:
        a,b,c=[V[i] for i in f[:3]]
        u=(b[0]-a[0],b[1]-a[1],b[2]-a[2]); v=(c[0]-a[0],c[1]-a[1],c[2]-a[2])
        n=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
        L=(n[0]**2+n[1]**2+n[2]**2)**.5 or 1; n=[k/L for k in n]
        pts=[V[i] for i in f]
        key=(round(n[0],2),round(n[1],2),round(n[2],2))
        if n[2]>0.3: ups[key].append(pts)
        elif n[2]<-0.3: downs[key].append(pts)
    def summ(d,label):
        for k,faces in sorted(d.items()):
            # group by z-range bbox
            xs=[p[0] for f in faces for p in f]; ys=[p[1] for f in faces for p in f]; zs=[p[2] for f in faces for p in f]
            out.write(f"  {label} n={k} faces={len(faces)} x[{min(xs):.2f},{max(xs):.2f}] y[{min(ys):.2f},{max(ys):.2f}] z[{min(zs):.3f},{max(zs):.3f}]\n")
            if k==(0.0,0.0,1.0):
                zl=collections.defaultdict(list)
                for f in faces: zl[round(f[0][2],3)].append(f)
                for z,fs in sorted(zl.items()):
                    xs=[p[0] for f in fs for p in f]; ys=[p[1] for f in fs for p in f]
                    out.write(f"     flat z={z}: x[{min(xs):.2f},{max(xs):.2f}] y[{min(ys):.2f},{max(ys):.2f}] ({len(fs)} tris)\n")
    summ(ups,"UP"); summ(downs,"DOWN")
    # vertical extents of pillar: verts with z<-20
    low=[p for p in V if p[2]<-20]
    if low: out.write(f"  below z-20: x[{min(p[0] for p in low):.2f},{max(p[0] for p in low):.2f}] y[{min(p[1] for p in low):.2f},{max(p[1] for p in low):.2f}] zmin {min(p[2] for p in low):.2f}\n")
out.close()
