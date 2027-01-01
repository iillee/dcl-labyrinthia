#!/usr/bin/env node
/**
 * Extract hanging-moss anchors from the current GLB geometry.
 * Usage: node scripts/extract-moss-edges.cjs
 * A valid anchor is a horizontal edge with an upper surface behind it, open space above it,
 * and a vertical wall directly below it on the outward side.
 */
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
function arg(k, d) { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; }
const scene = path.resolve(arg('scene', root));
const output = path.resolve(arg('out', path.join(scene, 'src/client/mossEdges.ts')));

function mat(n) {
  if (n.matrix) return n.matrix.slice();
  const [x,y,z,w] = n.rotation || [0,0,0,1], s = n.scale || [1,1,1], t = n.translation || [0,0,0];
  const R = [1-2*(y*y+z*z), 2*(x*y+z*w), 2*(x*z-y*w), 0,
    2*(x*y-z*w), 1-2*(x*x+z*z), 2*(y*z+x*w), 0,
    2*(x*z+y*w), 2*(y*z-x*w), 1-2*(x*x+y*y), 0,
    0,0,0,1];
  for (let c=0;c<3;c++) for(let r=0;r<3;r++) R[c*4+r]*=s[c];
  R[12]=t[0];R[13]=t[1];R[14]=t[2];return R;
}
function mul(a,b){const o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
function load(file) {
  const b=fs.readFileSync(file), jl=b.readUInt32LE(12), j=JSON.parse(b.slice(20,20+jl).toString());
  const base=28+jl;
  function acc(i){
    const a=j.accessors[i],v=j.bufferViews[a.bufferView];
    const c={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
    const [size,fn]={5126:[4,'readFloatLE'],5125:[4,'readUInt32LE'],5123:[2,'readUInt16LE'],5121:[1,'readUInt8']}[a.componentType];
    const off=base+(v.byteOffset||0)+(a.byteOffset||0),st=v.byteStride||size*c,out=[];
    for(let k=0;k<a.count;k++){const p=[];for(let q=0;q<c;q++)p.push(b[fn](off+k*st+q*size));out.push(p);}
    return out;
  }
  const tris=[];
  function walk(i,P){
    const n=j.nodes[i],M=mul(P,mat(n)),name=n.name||'';
    if(n.mesh!==undefined&&!/outline|collider/i.test(name)){
      for(const pr of j.meshes[n.mesh].primitives){
        const vs=acc(pr.attributes.POSITION).map(p=>{
          const x=M[0]*p[0]+M[4]*p[1]+M[8]*p[2]+M[12];
          const y=M[1]*p[0]+M[5]*p[1]+M[9]*p[2]+M[13];
          const z=M[2]*p[0]+M[6]*p[1]+M[10]*p[2]+M[14];
          return [-x,y,z]; // DCL mirrors glTF X
        });
        const ix=pr.indices!==undefined?acc(pr.indices).map(a=>a[0]):vs.map((_,k)=>k);
        for(let k=0;k<ix.length;k+=3)tris.push([vs[ix[k]],vs[ix[k+1]],vs[ix[k+2]]]);
      }
    }
    for(const c of n.children||[])walk(c,M);
  }
  for(const r of j.scenes[j.scene||0].nodes)walk(r,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  return tris;
}
const add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const U=[0,1,0],D=[0,-1,0];
const r3=v=>Math.round(v*1000)/1000;

function makeMesh(tris){
  const ts=tris.map(t=>({t,a:t[0],e1:sub(t[1],t[0]),e2:sub(t[2],t[0]),
    lo:[0,1,2].map(k=>Math.min(t[0][k],t[1][k],t[2][k])),
    hi:[0,1,2].map(k=>Math.max(t[0][k],t[1][k],t[2][k]))}));
  function cast(o,d,maxd){
    const e=add(o,d,maxd);
    const l0=Math.min(o[0],e[0])-1e-5,l1=Math.min(o[1],e[1])-1e-5,l2=Math.min(o[2],e[2])-1e-5;
    const h0=Math.max(o[0],e[0])+1e-5,h1=Math.max(o[1],e[1])+1e-5,h2=Math.max(o[2],e[2])+1e-5;
    let best=Infinity;
    for(const q of ts){
      if(q.hi[0]<l0||q.lo[0]>h0||q.hi[1]<l1||q.lo[1]>h1||q.hi[2]<l2||q.lo[2]>h2)continue;
      const p=cross(d,q.e2),det=dot(q.e1,p);
      if(Math.abs(det)<1e-9)continue;
      const t=sub(o,q.a),u=dot(t,p)/det;
      if(u< -1e-6||u>1+1e-6)continue;
      const vq=cross(t,q.e1),v=dot(d,vq)/det;
      if(v< -1e-6||u+v>1+1e-6)continue;
      const dist=dot(q.e2,vq)/det;
      if(dist>=0&&dist<=maxd&&dist<best)best=dist;
    }
    return best===Infinity?null:best;
  }
  function inside(o){
    const d=[.0131,1,.0173],hits=[];
    for(const q of ts){
      if(o[0]<q.lo[0]-1e-5||o[0]>q.hi[0]+1e-5) {
        // Include a margin because the ray is slightly skewed.
        const dy=Math.max(0,q.hi[1]-o[1]);
        if(o[0]+d[0]*dy<q.lo[0]-.01||o[0]>q.hi[0]+.01)continue;
      }
      if(q.hi[1]<o[1])continue;
      const p=cross(d,q.e2),det=dot(q.e1,p);
      if(Math.abs(det)<1e-9)continue;
      const t=sub(o,q.a),u=dot(t,p)/det;
      if(u< -1e-7||u>1+1e-7)continue;
      const vq=cross(t,q.e1),v=dot(d,vq)/det;
      if(v< -1e-7||u+v>1+1e-7)continue;
      const h=dot(q.e2,vq)/det;
      if(h>=0)hits.push(h);
    }
    hits.sort((a,b)=>a-b);
    let count=0,prev=-Infinity;
    for(const h of hits)if(h-prev>1e-3){count++;prev=h;}
    return count%2===1;
  }
  return {cast,inside};
}

function extract(file){
  const tris=load(file),mesh=makeMesh(tris);
  // Group coplanar horizontal lines so triangle seams do not fragment a ledge.
  const lines=new Map();
  for(const t of tris)for(let k=0;k<3;k++){
    const a=t[k],b=t[(k+1)%3];
    if(Math.abs(a[1]-b[1])>.01)continue;
    const dx=b[0]-a[0],dz=b[2]-a[2],L=Math.hypot(dx,dz);
    if(L<.05)continue;
    if(a[1]<-30)continue; // lower pier ends are not ledges
    let ang=Math.atan2(dz,dx);if(ang<0)ang+=Math.PI;if(ang>=Math.PI-1e-4)ang-=Math.PI;
    const tx=Math.cos(ang),tz=Math.sin(ang);
    const off=-tz*a[0]+tx*a[2];
    const key=[Math.round(a[1]*100),Math.round(ang*1000),Math.round(off*100)].join('|');
    if(!lines.has(key))lines.set(key,{y:a[1],tx,tz,off,iv:[]});
    const s0=a[0]*tx+a[2]*tz,s1=b[0]*tx+b[2]*tz;
    lines.get(key).iv.push([Math.min(s0,s1),Math.max(s0,s1)]);
  }
  function valid(p,n){
    const inn=[-n[0],0,-n[2]];
    // The upper surface behind the edge: a flat ledge or a sloped roof rising inward.
    const back=add(add(p,n,-.12),U,.65);
    const top=mesh.cast(back,D,1.0);
    if(top===null)return false;
    const topY=back[1]-top;
    if(topY<p[1]-.06||topY>p[1]+.35)return false;
    // Nothing may continue upward directly above the outer edge.
    const above=mesh.cast(add(add(p,n,-.04),U,.02),U,.6);
    if(above!==null && above<.3) {
      // A steep roof can rise immediately behind the edge; allow only if the front is open.
    }
    // Front must be open in front of and below the edge.
    for(const dy of [.12,-.18,-.45]){
      const o=add(add(p,n,.08),U,dy);
      const hit=mesh.cast(o,n,.45);
      if(hit!==null)return false;
    }
    // No wall rising above this edge on either side near the anchor (excludes the base of a niche/setback).
    const crossAbove=mesh.cast(add(add(p,n,.35),U,.65),inn,.72);
    if(crossAbove!==null){
      // Check the horizontal distance of the obstruction. If it sits at or outside the edge, reject.
      const hitPos=add(add(add(p,n,.35),U,.65),inn,crossAbove);
      const along=dot(sub(hitPos,p),n);
      if(along>-.10)return false;
      // An upper wall close behind the edge leaves too narrow a ledge for the moss lip.
      if(along>-.30)return false;
    }
    // Flush wall below the edge.
    for(const dy of [.15,.45]){
      const o=add(add(p,n,.12),U,dy*-1);
      const hit=mesh.cast(o,inn,.30);
      if(hit===null||Math.abs(.12-hit)>.10)return false;
    }
    // Require solid material directly behind and below the edge, and open air behind
    // and above it. This rejects the undersides and side springs of doorway arches.
    if(!mesh.inside(add(add(p,n,-.06),U,-.06)))return false;
    if(mesh.inside(add(add(p,n,.06),U,.06)))return false;
    if(mesh.inside(add(add(p,n,.06),U,-.12)))return false;

    // Front point must not be buried in solid: a downward ray from above the front should
    // not hit anything at or just below the edge height.
    const front=mesh.cast(add(add(p,n,.12),U,.5),D,1.0);
    if(front!==null&&front<=1.0)return false;
    return true;
  }

  const raw=[];
  for(const ln of lines.values()){
    const iv=ln.iv.sort((a,b)=>a[0]-b[0]),merged=[];
    for(const q of iv){const l=merged[merged.length-1];if(l&&q[0]<=l[1]+.02)l[1]=Math.max(l[1],q[1]);else merged.push(q.slice());}
    const point=s=>[ln.tx*s-ln.tz*ln.off,ln.y,ln.tz*s+ln.tx*ln.off];
    for(const [s0,s1] of merged){
      const L=s1-s0;if(L<.6)continue;
      const count=Math.max(1,Math.ceil(L/1.0));
      for(const sign of [1,-1]){
        const n=[-ln.tz*sign,0,ln.tx*sign];
        let start=null;
        for(let k=0;k<=count;k++){
          let ok=false;
          if(k<count){
            const a=s0+L*k/count,b=s0+L*(k+1)/count;
            ok=valid(point((a+b)/2),n);
          }
          if(ok&&start===null)start=k;
          if(!ok&&start!==null){
            const a=point(s0+L*start/count),b=point(s0+L*k/count);
            if(Math.hypot(b[0]-a[0],b[2]-a[2])>=.75)
              raw.push({a,b,n});
            start=null;
          }
        }
      }
    }
  }
  // Record how far the wall continues downward and the open hang in front.
  return raw.map(e=>{
    const m=[(e.a[0]+e.b[0])/2,e.a[1],(e.a[2]+e.b[2])/2];
    const n=e.n,inn=[-n[0],0,-n[2]];
    let clear=8;
    for(const f of [.15,.5,.85]){
      const p=[e.a[0]+(e.b[0]-e.a[0])*f,m[1],e.a[2]+(e.b[2]-e.a[2])*f];
      const down=mesh.cast(add(add(p,n,.2),U,-.08),D,8);
      if(down!==null)clear=Math.min(clear,down+.08);
      for(let dy=.6;dy<clear;dy+=.5){
        const hit=mesh.cast(add(add(p,n,.5),U,-dy),inn,.8);
        if(hit===null){clear=Math.min(clear,dy-.25);break;}
        if(hit<.35){clear=Math.min(clear,dy-.25);break;}
      }
    }
    return [r3(e.a[0]),r3(e.a[2]),r3(e.b[0]),r3(e.b[2]),r3(m[1]),r3(n[0]),r3(n[2]),r3(Math.max(0,clear))];
  });
}

function models(){
  const out=[];
  for(const d of ['tiles32_shortcol','infill','archinfill','pinkzone']){
    const dir=path.join(scene,'assets/models',d);
    if(!fs.existsSync(dir))continue;
    for(const f of fs.readdirSync(dir).sort()){
      if(!f.endsWith('.glb')||f.includes('groundtrim'))continue;
      if(d==='infill'&&!/^(orb-hut-|tower05-(turn|cross|fork-a|fork-b)|tower04-cap)/.test(f))continue;
      out.push('assets/models/'+d+'/'+f);
    }
  }
  return out;
}

function simplify(tris){
 const groups=new Map();
 for(const t of tris){
  const a=sub(t[1],t[0]),b=sub(t[2],t[0]);let n=cross(a,b);const l=Math.hypot(...n);if(l<1e-8)continue;n=n.map(x=>x/l);
  let k0=0;for(let k=1;k<3;k++)if(Math.abs(n[k])>Math.abs(n[k0])+1e-8)k0=k;
  if(n[k0]<0)n=n.map(x=>-x);
  const d=dot(n,t[0]);
  const key=n.map(x=>Math.round(x*1000)).join(',')+'|'+Math.round(d*50);
  if(!groups.has(key))groups.set(key,{n,list:[]});groups.get(key).list.push(t);
 }
 const out=[];
 for(const {n,list} of groups.values()){
  if(list.length<=2){out.push(...list);continue;}
  // Split the planar group into connected components.
  const parent=list.map((_,i)=>i);const find=i=>parent[i]===i?i:(parent[i]=find(parent[i]));
  const vm=new Map();
  list.forEach((t,i)=>t.forEach(v=>{const k=v.map(x=>Math.round(x*100)).join(',');if(vm.has(k)){parent[find(i)]=find(vm.get(k));}else vm.set(k,i);}));
  const comps=new Map();list.forEach((t,i)=>{const f=find(i);if(!comps.has(f))comps.set(f,[]);comps.get(f).push(t);});
  let drop=0;for(let k=1;k<3;k++)if(Math.abs(n[k])>Math.abs(n[drop]))drop=k;
  const ax=[0,1,2].filter(k=>k!==drop);
  for(const comp of comps.values()){
   if(comp.length<=2){out.push(...comp);continue;}
   const pts=new Map();for(const t of comp)for(const v of t)pts.set(v.map(x=>Math.round(x*1000)).join(','),v);
   const p=[...pts.values()].sort((a,b)=>a[ax[0]]-b[ax[0]]||a[ax[1]]-b[ax[1]]);
   const cr=(o,a,b)=>(a[ax[0]]-o[ax[0]])*(b[ax[1]]-o[ax[1]])-(a[ax[1]]-o[ax[1]])*(b[ax[0]]-o[ax[0]]);
   const lo=[],hi=[];
   for(const v of p){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],v)<=1e-8)lo.pop();lo.push(v);}
   for(let i=p.length-1;i>=0;i--){const v=p[i];while(hi.length>=2&&cr(hi[hi.length-2],hi[hi.length-1],v)<=1e-8)hi.pop();hi.push(v);}
   const h=lo.slice(0,-1).concat(hi.slice(0,-1));
   let ha=0;for(let i=1;i<h.length-1;i++)ha+=Math.abs(cr(h[0],h[i],h[i+1]))/2;
   let area=0;for(const t of comp)area+=Math.abs(cr(t[0],t[1],t[2]))/2;
   if(h.length>=3&&Math.abs(ha-area)<Math.max(.001,ha*.002)){
     for(let i=1;i<h.length-1;i++)out.push([h[0],h[i],h[i+1]]);
   }else out.push(...comp);
  }
 }
 return out;
}

function wallProxy(tris){
 const pts=tris.flat();
 const lo=[0,1,2].map(k=>Math.min(...pts.map(p=>p[k])));
 const hi=[0,1,2].map(k=>Math.max(...pts.map(p=>p[k])));
 const areas=new Map();
 for(const t of tris){
  const n=cross(sub(t[1],t[0]),sub(t[2],t[0])),area=Math.hypot(...n)/2;
  if(area>0&&Math.abs(n[0])/2/area>.98){
   const k=Math.round(t[0][0]*10)/10;areas.set(k,(areas.get(k)||0)+area);
  }
 }
 const main=[...areas].sort((a,b)=>b[1]-a[1]).slice(0,2);
 if(main.length===2){lo[0]=Math.min(main[0][0],main[1][0]);hi[0]=Math.max(main[0][0],main[1][0]);}
 const v=i=>[i&1?hi[0]:lo[0],i&2?hi[1]:lo[1],i&4?hi[2]:lo[2]];
 const faces=[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]];
 return faces.flatMap(f=>[[v(f[0]),v(f[1]),v(f[2])],[v(f[0]),v(f[2]),v(f[3])]]);
}
function encodeMesh(file){
 let tris=simplify(load(file));
 if(file.replace(/\\/g,'/').includes('/archinfill/'))tris=wallProxy(tris);
 const verts=[],map=new Map(),ids=[];
 for(const t of tris){
   const nn=cross(sub(t[1],t[0]),sub(t[2],t[0]));
   if(Math.hypot(...nn)<1e-8)continue;
   for(const v of t){
     const q=v.map(x=>Math.round(x*100));
     const k=q.join(',');
     if(!map.has(k)){map.set(k,verts.length);verts.push(q);}
     ids.push(map.get(k));
   }
 }
 const buf=Buffer.alloc(4+verts.length*6+ids.length*2);
 buf.writeUInt16LE(verts.length,0);buf.writeUInt16LE(ids.length/3,2);
 let o=4;
 for(const v of verts)for(const x of v){buf.writeInt16LE(x,o);o+=2;}
 for(const i of ids){buf.writeUInt16LE(i,o);o+=2;}
 return buf.toString('base64');
}

if(require.main===module){
  const only=arg('only',null),list=only?models().filter(m=>m.includes(only)):models();
  const data={};
  for(const m of list){
    const t=Date.now();data[m]=extract(path.join(scene,m));
    const hs={};for(const e of data[m]){const h=e[4];hs[h]=(hs[h]||0)+1;}
    console.log(m,data[m].length,'edges',JSON.stringify(hs),(Date.now()-t)+'ms');
  }
  const crypto=require('crypto');
  const hashes={};for(const m of list)hashes[m]=crypto.createHash('sha256').update(fs.readFileSync(path.join(scene,m))).digest('hex').slice(0,12);
  let s='/** Generated by scripts/extract-moss-edges.cjs from the current GLB bodies. Do not edit by hand.\n'+
    ' * Native DCL coordinates (glTF X mirrored): [ax, az, bx, bz, y, nx, nz, clear hang]. */\n'+
    'export type MossEdge = readonly [number, number, number, number, number, number, number, number]\n'+
    'export const MOSS_EDGE_SOURCES: Record<string, string> = '+JSON.stringify(hashes)+'\n'+
    'export const MOSS_EDGES: Record<string, readonly MossEdge[]> = {\n';
  for(const m of list)s+=JSON.stringify(m)+': '+JSON.stringify(data[m])+',\n';
  s+='}\n';
  const unique=new Map(), encoded=[], refs={};
  for(const m of list){
    const e=encodeMesh(path.join(scene,m));
    if(!unique.has(e)){unique.set(e,encoded.length);encoded.push(e);}
    refs[m]=unique.get(e);
  }
  s+='/** Body meshes for checking neighbouring models: Int16 vertices (0.01 native) and Uint16 triangle indices. */\n';
  s+='export const MOSS_MESH_INDEX: Record<string, number> = '+JSON.stringify(refs)+'\n';
  s+='export const MOSS_MESHES: readonly string[] = '+JSON.stringify(encoded,null,0)+'\n';
  fs.writeFileSync(output,s);
  console.log('Wrote',output,(Buffer.byteLength(s)/1024).toFixed(1),'KB');
}
module.exports={extract,load};
