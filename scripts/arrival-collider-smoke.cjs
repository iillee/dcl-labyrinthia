
// Headless integration test of the actual prebuilt spawner and d20 portals.
const assert = require('assert')
const fs = require('fs')
const path = require('path')

module.exports = async function runArrivalColliderSmoke(options = {}) {
  const project = path.resolve(__dirname, '..')
  const root = path.resolve(options.root || process.env.ARRIVAL_SMOKE_ROOT || project)
  const assets = path.resolve(process.env.ARRIVAL_SMOKE_ASSETS || root)
  const table = JSON.parse(fs.readFileSync(path.join(fs.existsSync(path.join(root, 'src/data/prebuiltLevels.json')) ? root : project, 'src/data/prebuiltLevels.json'), 'utf8'))
  const PHYSICS = 2, POINTER = 1, HEIGHT = 330
  const compiled = new Map()
  const glbCache = new Map()

  function glb(src) {
    if (glbCache.has(src)) return glbCache.get(src)
    const file = [path.join(assets, src), path.join(project, src)].find(p => fs.existsSync(p))
    assert.ok(file, 'missing model ' + src)
    const fd = fs.openSync(file, 'r')
    let g
    try {
      const h = Buffer.alloc(20)
      fs.readSync(fd, h, 0, 20, 0)
      const b = Buffer.alloc(h.readUInt32LE(12))
      fs.readSync(fd, b, 0, b.length, 20)
      g = JSON.parse(b.toString('utf8'))
    } finally { fs.closeSync(fd) }
    const colliders = []
    function walk(i, parent) {
      const n = g.nodes[i]
      const local = identity()
      if (n.matrix) {
        for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) local[r][c] = n.matrix[c * 4 + r]
      } else Object.assign(local, trs({ position: vec(n.translation), rotation: quat(n.rotation), scale: vec(n.scale || [1, 1, 1]) }))
      const m = mul(parent, local)
      if (n.mesh !== undefined && /_collider/i.test(n.name || '')) {
        const points = []
        for (const p of g.meshes[n.mesh].primitives) {
          const a = g.accessors[p.attributes.POSITION]
          for (const x of [a.min[0], a.max[0]]) for (const y of [a.min[1], a.max[1]]) for (const z of [a.min[2], a.max[2]]) points.push({ x, y, z })
        }
        colliders.push({ m, points })
      }
      for (const c of n.children || []) walk(c, m)
    }
    for (const i of g.scenes[g.scene || 0].nodes) walk(i, [[-1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]])
    glbCache.set(src, colliders)
    return colliders
  }
    const architectural=src=>/\/(tiles\d+[^/]*|infill|archinfill|pinkzone)\//.test(src)
  function vec(a) { return a ? { x: a[0] || 0, y: a[1] || 0, z: a[2] || 0 } : { x: 0, y: 0, z: 0 } }
  function quat(a) { return a ? { x: a[0], y: a[1], z: a[2], w: a[3] } : { x: 0, y: 0, z: 0, w: 1 } }
  function identity() { return [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]] }
  function mul(a,b) { return a.map((row,i) => row.map((_,j) => row.reduce((s,v,k) => s + v*b[k][j],0))) }
  function point(m,p) { return { x: m[0][0]*p.x+m[0][1]*p.y+m[0][2]*p.z+m[0][3], y: m[1][0]*p.x+m[1][1]*p.y+m[1][2]*p.z+m[1][3], z: m[2][0]*p.x+m[2][1]*p.y+m[2][2]*p.z+m[2][3] } }
  function trs(t) {
    const p=t.position, s=t.scale, q=t.rotation, {x,y,z,w}=q
    return [
      [(1-2*(y*y+z*z))*s.x,(2*(x*y-z*w))*s.y,(2*(x*z+y*w))*s.z,p.x],
      [(2*(x*y+z*w))*s.x,(1-2*(x*x+z*z))*s.y,(2*(y*z-x*w))*s.z,p.y],
      [(2*(x*z-y*w))*s.x,(2*(y*z+x*w))*s.y,(1-2*(x*x+y*y))*s.z,p.z],
      [0,0,0,1]
    ]
  }
  function mulq(a,b) {
    return { x:a.w*b.x+a.x*b.w+a.y*b.z-a.z*b.y, y:a.w*b.y-a.x*b.z+a.y*b.w+a.z*b.x,
      z:a.w*b.z+a.x*b.y-a.y*b.x+a.z*b.w, w:a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z }
  }
  const V = {
    create:(x=0,y=0,z=0)=>({x,y,z}), Zero:()=>({x:0,y:0,z:0}), One:()=>({x:1,y:1,z:1}),
    clone:p=>({...p}), add:(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z}),
    subtract:(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z}), scale: (a,s)=>({x:a.x*s,y:a.y*s,z:a.z*s}),
    distance:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),
    lerp:(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t}),
    Up:()=>({x:0,y:1,z:0}), Down:()=>({x:0,y:-1,z:0}), Forward:()=>({x:0,y:0,z:1}), Right:()=>({x:1,y:0,z:0}),
    normalize:a=>{const l=Math.hypot(a.x,a.y,a.z)||1;return {x:a.x/l,y:a.y/l,z:a.z/l}},
    length:a=>Math.hypot(a.x,a.y,a.z), dot:(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,
  }
  function axis(x,y,z,d) { const a=d*Math.PI/360;return {x:x*Math.sin(a),y:y*Math.sin(a),z:z*Math.sin(a),w:Math.cos(a)} }
  const math = {
    Vector3:V, Vector2:{create:(x=0,y=0)=>({x,y}),Zero:()=>({x:0,y:0}),One:()=>({x:1,y:1})},
    Quaternion:{
      Identity:()=>({x:0,y:0,z:0,w:1}), create:(x,y,z,w)=>({x,y,z,w}),
      fromEulerDegrees:(x,y,z)=>mulq(mulq(axis(0,1,0,y),axis(1,0,0,x)),axis(0,0,1,z)),
      fromEulerAngles:(x,y,z)=>mulq(mulq(axis(0,1,0,y*180/Math.PI),axis(1,0,0,x*180/Math.PI)),axis(0,0,1,z*180/Math.PI)),
      fromAxisAngle:(v,a)=>{const n=V.normalize(v);return axis(n.x,n.y,n.z,a*180/Math.PI)},
      multiply:mulq,
      rotate: (q,v)=>point(trs({position:V.Zero(),scale:V.One(),rotation:q}),v),
      slerp:(a,b,t)=>t<0.5?a:b,
    },
    Color3:{create:(r,g,b)=>({r,g,b}),White:()=>({r:1,g:1,b:1}),Black:()=>({r:0,g:0,b:0}),lerp:(a,b,t)=>({r:a.r+(b.r-a.r)*t,g:a.g+(b.g-a.g)*t,b:a.b+(b.b-a.b)*t})},
    Color4:{create:(r,g,b,a=1)=>({r,g,b,a}),createFromHexString:()=>({r:1,g:1,b:1,a:1}),createColor4FromColor3:(c,a=1)=>({...c,a}),
      White:()=>({r:1,g:1,b:1,a:1}),Black:()=>({r:0,g:0,b:0,a:1}),
      lerp:(a,b,t)=>({r:a.r+(b.r-a.r)*t,g:a.g+(b.g-a.g)*t,b:a.b+(b.b-a.b)*t,a:a.a+(b.a-a.a)*t})},
    Scalar:{clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),lerp:(a,b,t)=>a+(b-a)*t},
  }
  function dynamic(name='dynamic') {
    const f=function(){return dynamic(name+'()')}
    return new Proxy(f,{
      get:(o,k)=>{
        if(k in o && k!=='name' && k!=='length') return o[k]
        if(k===Symbol.toPrimitive)return ()=>0
        if(k==='then')return undefined
        if(k===Symbol.iterator)return function*(){}
        if(k==='toJSON')return ()=>null
        return dynamic(name+'.'+String(k))
      },
      apply:()=>dynamic(name+'()'),
      construct:()=>dynamic(name),
    })
  }

  const loopDays=['2027-01-01','2027-01-02','2027-01-03']
  const keys=options.allDays ? Object.keys(table.days).sort() : loopDays.filter(k=>table.days[k])
  assert.ok(keys.length===3 || options.allDays,'Missing loop day in prebuilt levels')
  const starts=options.days || [keys[0]]
  let teleports=0, checked=0
  const transitions=new Set()


  let esbuild
  try { esbuild = require(require.resolve('esbuild', { paths: [project] })) }
  catch (e) { esbuild = require('/workspace/dcl-baskervill/node_modules/esbuild') }

  const bundleSource = ['src/level/prebuiltSpawn','src/level/bowlPortal','src/level/peakTower','src/client/water','src/level/winGate','src/level/keyOrb']
    .map((m,i)=>'export * as '+['spawn','portal','peak','water','win','orbs'][i]+' from '+JSON.stringify('./'+m)).join('\n')
  const fullBundleSource = bundleSource + [
    "", "export * as ecs from '@dcl/sdk/ecs'", "export * as math from '@dcl/sdk/math'",
    "export * as transition from './src/client/d20Transition3d'", ""
  ].join(String.fromCharCode(10))
  const bundle = esbuild.buildSync({
    stdin:{contents:fullBundleSource,resolveDir:root,loader:'ts'},
    bundle:true,write:false,platform:'node',format:'cjs',logLevel:'error',
    nodePaths:[path.join(project,'node_modules'),path.join(project,'node_modules','@dcl','sdk','node_modules')],
    external:['~system/*'],
    define:{'process.env.NODE_ENV':'"production"'},
  }).outputFiles[0].text

  for (const start of starts) for (const early of [false,true]) {
    let move=null,moveCount=0,verifyMove=null
    const errors=[]
    const quiet={log(){},error(...a){errors.push(a.map(String).join(' '))},warn(){},info(){},debug(){}}
    const mod={exports:{}}
    const rq=name=>{
      if(name==='@dcl/sdk/ecs')return ecs
      if(name==='@dcl/sdk/math')return math
      if(name==='~system/RestrictedActions')return new Proxy({
        movePlayerTo:async req=>{
          move={...req.newRelativePosition};moveCount++
          if(verifyMove)verifyMove(move)
          return {success:true}
        }
      },{get:(o,k)=>k in o?o[k]:async()=>({})})
      if(name.startsWith('~system/'))return new Proxy({},{get:()=>async()=>({})})
      throw new Error('unexpected require '+name)
    }

    const globalRegistry={spawn:{},portal:{}}
    const swapMatch=bundle.match(/function swapActiveSlot\d*\([^)]*\) \{\s*const cur = \w+;\s*const next = (slots\d*)\[nextId\]/)
    assert.ok(swapMatch,'test must locate the prebuilt slot records')
    const registration=/registerPortalToggle\d*\(swapActiveSlot\d*\)/
    assert.ok(registration.test(bundle))
    let instrumented=bundle.replace(registration,m=>'(__arrivalRegistry.spawn.slots='+swapMatch[1]+','+m+')')
    const portalMatch=bundle.match(/function registerPortalToggle\d*\(cb\) \{/)
    assert.ok(portalMatch)
    const portalSlots=bundle.match(/(slots\d*)\[id\]\.bottomD20/)
    assert.ok(portalSlots,'test must locate the portal slot records')
    instrumented=instrumented.replace(portalMatch[0],portalMatch[0]+';__arrivalRegistry.portal.slots='+portalSlots[1]+';')
    new Function('module','exports','require','console','__arrivalRegistry',instrumented)(mod,mod.exports,rq,quiet,globalRegistry)

    const M=mod.exports

    const E=M.ecs, engine=E.engine
    const {Transform,GltfContainer,GltfContainerLoadingState,MeshCollider,MeshRenderer}=E
    const idx=keys.indexOf(start)
    const dayKeys=[0,1,2].map(k=>keys[(idx+k)%keys.length])
    const ds=dayKeys.map(k=>table.days[k])
    const portals={A:{},B:{},C:{}}
    quiet.log=(...args)=>{
      const line=args.map(String).join(' ')
      let m=line.match(/^\[D20Portal\] slot ([ABC]) (peak|bottom) d20 at \(([-\d.]+), ([-\d.]+), ([-\d.]+)\)/)
      if(m)portals[m[1]][m[2]==='peak'?'top':'bottom']={x:+m[3],y:+m[4],z:+m[5]}
    }
    // The bundle closure is instrumented above to expose the actual slot and portal records.
    M.spawn.startPrebuiltLevel(ds[0],table,()=>{},ds[1],dayKeys[1],undefined,ds[2],dayKeys[2])
    const S=globalRegistry.spawn.slots
    const P=globalRegistry.portal.slots
    const colliderState=new Map()

    function chain(e){
      const out=[]
      let cur=e
      for(let n=0;cur!==undefined&&cur!==null&&cur!==engine.RootEntity&&n<30;n++){
        const t=Transform.getOrNull(cur)
        if(!t)throw new Error('entity '+e+' has missing transform or parent '+cur)
        out.push(cur);cur=t.parent
      }
      return out
    }
    function world(e){
      let m=identity()
      for(const c of chain(e))m=mul(trs(Transform.get(c)),m)
      return m
    }
    function physical(e){
      const g=GltfContainer.getOrNull(e)
      if(!g)return []
      const w=world(e)
      return glb(g.src).map(c=>{
        const m=mul(w,c.m)
        const ps=c.points.map(p=>point(m,p))
        return {
          origin:point(m,{x:0,y:0,z:0}),
          min:V.create(Math.min(...ps.map(p=>p.x)),Math.min(...ps.map(p=>p.y)),Math.min(...ps.map(p=>p.z))),
          max:V.create(Math.max(...ps.map(p=>p.x)),Math.max(...ps.map(p=>p.y)),Math.max(...ps.map(p=>p.z))),
        }
      })
    }
    // Model Unity Explorer CheckColliderBoundsSystem: a newly loaded collider starts disabled.
    // It is initially forced active; subsequent movement checks the collider node's origin plus half its height.
    function render(){
      for(const [e] of engine.getEntitiesWith(GltfContainer)){
        const g=GltfContainer.get(e)
        const st=GltfContainerLoadingState.getOrNull(e)?.currentState
        if(st!==E.LoadingState.FINISHED&&st!==E.LoadingState.FINISHED_WITH_ERROR){
          GltfContainerLoadingState.createOrReplace(e,{currentState:E.LoadingState.FINISHED,nodePaths:[],meshNames:[],materialNames:[],skinNames:[],animationNames:[]})
        }
        if(!architectural(g.src))continue
        let cs=physical(e)
        let prev=colliderState.get(e)
        const sig=JSON.stringify([g.src,cs.map(c=>[c.origin.x,c.origin.y,c.origin.z])])
        if(!prev||prev.src!==g.src){
          prev={src:g.src,sig,active:cs.map(()=>true)}
        }else if(prev.sig!==sig){
          prev.active=cs.map((c,i)=>{
            const extent=(c.max.y-c.min.y)/2
            
            return c.origin.y+extent<=HEIGHT+0.001
          })
          prev.sig=sig
        }
        colliderState.set(e,prev)
      }
    }
    async function tick(n=1,loaded=true){
      for(let i=0;i<n;i++){
        if(loaded)render()
        await engine.update(0.05)
      }
      if(loaded)render()
    }
    async function drainSpawn(max=3000){
      for(let i=0;i<max;i++){
        if(Object.values(S).length===3&&Object.values(S).every(s=>s.spawnQueue.length===0))return
        await engine.update(0.05)
        if(i%20===19)render()
      }
      throw new Error('prebuilt spawning did not finish')
    }
    if(early){
      for(let i=0;i<1000&&S.A.spawnQueue.length;i++)await engine.update(0.05)
      assert.equal(S.A.spawnQueue.length,0)
    }else{
      await drainSpawn()
      await tick(35,true)
    }

    let current='A'
    function player(p){
      if(Transform.has(engine.PlayerEntity))Object.assign(Transform.getMutable(engine.PlayerEntity).position,p)
      else Transform.create(engine.PlayerEntity,{position:{...p}})
      if(!Transform.has(engine.CameraEntity))Transform.create(engine.CameraEntity,{position:{...p,y:p.y+1.7},rotation:M.math.Quaternion.Identity()})
      else Object.assign(Transform.getMutable(engine.CameraEntity).position,{x:p.x,y:p.y+1.7,z:p.z})
    }

    function check(label,side,landing,loaded){
      const slot=S[current]
      const center=side==='top'?P[current].top:P[current].bottom
      const root=slot.root
      assert.ok(Math.abs(point(world(root),V.Zero()).y)<0.001,label+': destination root is parked')
      let count=0,huts=0
      const keyOf=w=>[w.x,w.y,w.z].map(v=>Math.round(v*100)).join(',')
      const found=new Set()
      const errorsHere=[]
      for(const [e,g] of engine.getEntitiesWith(GltfContainer,Transform)){
        if(!architectural(g.src))continue
        const ch=chain(e)
        if(!ch.includes(root))continue
        const cs=physical(e)
        const w=point(world(e),V.Zero())
        const distance=c=>Math.hypot(Math.max(c.min.x-center.x,0,center.x-c.max.x),Math.max(c.min.z-center.z,0,center.z-c.max.z))
        const close=cs.some(c=>distance(c)<=60&&c.max.y>=center.y-3&&c.min.y<=center.y+3)
        // Include the next ring of building tiles and arch infill, which can lie beyond 60 m.
        const neighbor=Math.abs(w.x-center.x)<=144&&Math.abs(w.z-center.z)<=144&&
          w.y>=center.y-25&&w.y<=center.y+3
        if(!close&&!neighbor)continue
        found.add(keyOf(w))
        count++
        if(close&&g.src.includes('/orb-hut-'+(side==='top'?'peak':'bowl')+'-'))huts++
        const masks=(g.visibleMeshesCollisionMask||0)|(g.invisibleMeshesCollisionMask||0)
        const mc=MeshCollider.getOrNull(e)
        if(((masks|(mc?.collisionMask||0))&PHYSICS)===0)errorsHere.push('no active collider: '+g.src+' at '+JSON.stringify(w))
        if(w.y < -1000 || Math.abs(w.y-Transform.get(e).position.y)>0.01&&ch.length===2)
          errorsHere.push('wrong world position: '+g.src+' '+JSON.stringify(w))
        const state=colliderState.get(e)
        if(loaded&&state){
          state.active.forEach((active,i)=>{
            if(!active&&((g.invisibleMeshesCollisionMask||0)&PHYSICS))
              errorsHere.push('explorer disabled collider after movement: '+g.src+' at '+JSON.stringify(w)+
                ', estimated top '+(cs[i].origin.y+(cs[i].max.y-cs[i].min.y)/2).toFixed(2))
          })
        }
      }
      // Every solid architectural placement near the destination must already be present.
      for(const [kind,o,stride] of [['lt',0,10],['cb',1,10],['bw',0,10],['cw',0,7]]){
        const a=slot.day[kind]||[]
        for(let i=0;i<a.length;i+=stride){
          const w={x:a[i+o+1],y:a[i+o+2],z:a[i+o+3]}
          if(Math.abs(w.x-center.x)<=100&&Math.abs(w.z-center.z)<=100&&w.y>=center.y-3&&w.y<=center.y+3){
            const src=table.strings[a[i+o]]
            if(architectural(src)&&!found.has(keyOf(w)))errorsHere.push('expected architecture missing at arrival: '+src+' '+JSON.stringify(w))
          }
        }
      }

      // Every expected hut quadrant must actually exist at the moment of arrival.
      assert.equal(huts,4,label+': expected four arrival hut quadrants, found '+huts)

      const boxes=[]
      for(const [e,c,t] of engine.getEntitiesWith(MeshCollider,Transform)){
        if(!chain(e).includes(root)||(c.collisionMask&PHYSICS)===0)continue
        const m=world(e),p=point(m,V.Zero())
        const sx=Math.hypot(m[0][0],m[1][0],m[2][0])
        const sy=Math.hypot(m[0][1],m[1][1],m[2][1])
        const sz=Math.hypot(m[0][2],m[1][2],m[2][2])
        boxes.push({p,sx,sy,sz,top:p.y+sy/2})
      }
      for(let i=0;i<3;i++){
        const width=[16,12,8][i],top=center.y+(i+1)*0.3
        const found=boxes.some(b=>Math.abs(b.p.x-center.x)<0.02&&Math.abs(b.p.z-center.z)<0.02&&
          Math.abs(b.sx-width)<0.02&&Math.abs(b.sz-width)<0.02&&Math.abs(b.top-top)<0.02&&b.sy>=0.99)
        if(!found)errorsHere.push('missing pedestal step '+(i+1)+' collider at '+JSON.stringify(center))
      }
      assert.ok(Math.abs(landing.x-center.x)<0.02&&Math.abs(landing.z-center.z)<0.02,label+': wrong landing coordinates')
      assert.ok(Math.abs(landing.y-(center.y+1.05))<0.02,label+': wrong landing height')
      assert.equal(errorsHere.length,0,label+':\n'+[...new Set(errorsHere)].slice(0,20).join('\n'))
      return count
    }

    async function teleport(up){
      const from=current
      const to=up?{A:'B',B:'C',C:'A'}[from]:{A:'C',B:'A',C:'B'}[from]
      const side=up?'top':'bottom'
      const source=up?P[from].bottom:P[from].top
      assert.ok(source,'source portal exists')
      const label=start+' '+(early?'early':'loaded')+' '+from+(up?' bottom':' peak')+' -> '+to+(up?' peak':' bottom')
      if(up){
        const d=S[from].day
        player({x:source.x+20,y:source.y,z:source.z}); M.water.setupWater(); M.orbs.seatAllPrototypeOrbs(); S[from].gameplay.waterStage=M.win.getWinGateRequiredStage(); M.water.restoreWaterForState(d.w,M.win.getWinGateRequiredStage(),false,false)
        M.win.dismissWinModal()
      }
      player({x:source.x+20,y:source.y,z:source.z})
      await tick(12,!early)
      player({x:source.x,y:source.y+0.9,z:source.z})
      await tick(2,!early)

      // Remaining cycles include a stripped collider to verify restoration before landing.
      if(!early&&teleports>0){
        for(const e of S[to].ents){
          const g=GltfContainer.getOrNull(e)
          if(g&&g.src.includes('/orb-hut-')){
            const m=GltfContainer.getMutable(e)
            m.invisibleMeshesCollisionMask=0
            m.visibleMeshesCollisionMask=0
            break
          }
        }
      }

      const before=moveCount
      let immediate=null,failure=null
      verifyMove=landing=>{
        current=M.spawn.getActivePrebuiltSlotId()
        try{
          assert.equal(current,to,label+': active act')
          // Apply the explorer's movement check at the instant the player is moved.
          if(!early)render()
          immediate=check(label+' immediate',side,landing,!early)
        }catch(err){failure=err}
      }
      player({x:source.x,y:source.y+2.0,z:source.z})
      for(let i=0;i<120&&moveCount===before;i++){
        try{await tick(1,!early)}catch(err){throw new Error(label+': '+err.stack)}
      }
      verifyMove=null
      if(failure)throw failure
      assert.equal(moveCount,before+1,label+': teleport was not triggered; errors: '+errors.slice(-5).join(' | '))
      player(move)
      await tick(40,true)
      check(label+' settled',side,move,true)
      current=to
      teleports++;checked+=immediate
      transitions.add(from+'->'+to+':'+(up?'up':'down'))
    }

    // Two forward loops, including C -> A, followed by two reverse loops.
    for(let loop=0;loop<2;loop++)for(let i=0;i<3;i++)await teleport(true)
    for(let loop=0;loop<2;loop++)for(let i=0;i<3;i++)await teleport(false)
    M.spawn.clearPrebuiltLevel()
  }

  // Check every placed collider in every prebuilt day against the explorer's movement-time height calculation.
  let allDays=0
  for(const key of keys){
    const d=table.days[key]
    for(const kind of ['lt','cb','bw','cw']){
      const arr=d[kind]||[],o=kind==='cb'?1:0,stride=kind==='cw'?7:10
      for(let i=0;i<arr.length;i+=stride){
        let src=table.strings[arr[i+o]]
        const y=arr[i+o+2],s=arr[i+o+5]
        if(kind!=='cw'){
          const flags=arr[i+o+6+(kind==='lt'?1:0)]
          if((flags&(kind==='lt'?3:1))===0)continue
          if(y<20&&(/\/orb-hut-bowl-(turn|fork-a|fork-b|cross)\.glb$/.test(src)||src.endsWith('/pinkzone-tile-flat.glb')))
            src=src.replace(/\.glb$/,'-groundtrim.glb')
        }
        for(const c of glb(src)){
          const ps=c.points.map(p=>point(c.m,p))
          const min=Math.min(...ps.map(p=>p.y)),max=Math.max(...ps.map(p=>p.y))
          const estimated=y+s*(c.m[1][3]+(max-min)/2)
          assert.ok(estimated<=HEIGHT+0.01,key+': '+src+' at y='+y+' would lose its collider after an act switch; explorer estimates top '+estimated.toFixed(2))
        }
        allDays++
      }
    }
  }
  assert.equal(transitions.size,6,'all three forward and three reverse transitions must be tested')
  console.log('[ArrivalColliderSmoke] '+teleports+' teleports passed; '+checked+' nearby architecture colliders checked immediately and after settling; '+allDays+' placements checked across '+keys.length+' days')
}

if(require.main===module)module.exports().catch(e=>{console.error(e);process.exit(1)})
