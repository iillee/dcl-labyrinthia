// Audit every placed model on the three loop days, in each act, at teleports and after delayed loading.
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const project = path.resolve(__dirname, '..')
const root = path.resolve(process.env.LAB_REPO || project)

const arrivalErrors = []
async function main() {
  const esbuild = require(require.resolve('esbuild', { paths: [root, project] }))
  const mods = {
    spawn: 'src/level/prebuiltSpawn', portal: 'src/level/bowlPortal', peak: 'src/level/peakTower',
    water: 'src/client/water', win: 'src/level/winGate', orbs: 'src/level/keyOrb',
    daily: 'src/level/daily', state: 'src/level/state', theme: 'src/client/themeState', render: 'src/level/render', ripple: 'src/client/themeRipple', moss: 'src/client/moss'
  }
  const entries = Object.keys(mods).map(k => 'export * as ' + k + ' from ' + JSON.stringify('./' + mods[k]))
  entries.push("export * as ecs from '@dcl/sdk/ecs'", "export * as math from '@dcl/sdk/math'")
  const bundle = esbuild.buildSync({
    stdin: { contents: entries.join('\n'), resolveDir: root, loader: 'ts' },
    bundle: true, write: false, platform: 'node', format: 'cjs', logLevel: 'error',
    nodePaths: [path.join(root, 'node_modules'), path.join(project, 'node_modules'), path.join(project, 'node_modules', '@dcl', 'sdk', 'node_modules')],
    external: ['~system/*'], define: { 'process.env.NODE_ENV': '"production"' }
  }).outputFiles[0].text
  const table = JSON.parse(fs.readFileSync(path.join(root, 'src/data/prebuiltLevels.json'), 'utf8'))
  const keys = ['2027-01-01', '2027-01-02', '2027-01-03']
  let runKeys = keys.slice()
  let ds = runKeys.map(k => table.days[k])
  const realNow = Date.now
  let offset = 0
  Date.now = () => realNow() + offset

  async function runtime() {
    let move = null, moveCount = 0, inspect = null, holdLoading = false
    const errors = [], records = [], portals = { A: {}, B: {}, C: {} }
    const registry = { spawn: {}, portal: {} }
    const quiet = {
      log(...a) {
        const line = a.map(String).join(' ')
        const m = /^\[D20Portal\] slot ([ABC]) (peak|bottom) d20 at \(([-\d.]+), ([-\d.]+), ([-\d.]+)\)/.exec(line)
        if (m) portals[m[1]][m[2] === 'peak' ? 'top' : 'bottom'] = { x: +m[3], y: +m[4], z: +m[5] }
        if (line.startsWith('[Daily] onDailyFinish ')) records.push(JSON.parse(line.slice('[Daily] onDailyFinish '.length)))
      },
      error(...a) { errors.push(a.map(String).join(' ')) }, warn() {}, info() {}, debug() {}
    }
    const mod = { exports: {} }
    const rq = name => {
      if (name === '@dcl/sdk/ecs' || name === '@dcl/sdk/math') return require(require.resolve(name, { paths: [root, project, path.join(project, 'node_modules', '@dcl', 'sdk')] }))
      if (name === '~system/RestrictedActions') return new Proxy({
        movePlayerTo: async req => { move = { ...req.newRelativePosition }; moveCount++; if (inspect) inspect(moveCount); return { success: true } }
      }, { get: (o, k) => k in o ? o[k] : async () => ({}) })
      if (name.startsWith('~system/')) return new Proxy({}, { get: () => async () => ({}) })
      return require(name)
    }
    const swapMatch = bundle.match(/function swapActiveSlot\d*\([^)]*\) \{\s*const cur = \w+;\s*const next = (slots\d*)\[nextId\]/)
    const portalMatch = bundle.match(/function registerPortalToggle\d*\(cb\) \{/)
    const portalSlots = bundle.match(/(slots\d*)\[id\]\.bottomD20/)
    assert.ok(swapMatch && portalMatch && portalSlots, 'locate runtime slots')
    let code = bundle.replace(/registerPortalToggle\d*\(swapActiveSlot\d*\)/, m => '(__reg.spawn.slots=' + swapMatch[1] + ',__reg.spawn.swap=' + m.match(/\((.*)\)/)[1] + ',' + m + ')')
    code = code.replace(portalMatch[0], portalMatch[0] + '__reg.portal.slots=' + portalSlots[1] + ';')
    new Function('module', 'exports', 'require', 'console', '__reg', code)(mod, mod.exports, rq, quiet, registry)
    const M = mod.exports, { engine } = M.ecs, { Transform, GltfContainer, GltfContainerLoadingState } = M.ecs
    // Separate SDK instances are not required; all access below uses this runtime's modules.
    let current = 'A'
    function player(p) {
      if (Transform.has(engine.PlayerEntity)) Object.assign(Transform.getMutable(engine.PlayerEntity).position, p)
      else Transform.create(engine.PlayerEntity, { position: { ...p } })
      const cam = { x: p.x, y: p.y + 1.7, z: p.z }
      if (Transform.has(engine.CameraEntity)) Object.assign(Transform.getMutable(engine.CameraEntity).position, cam)
      else Transform.create(engine.CameraEntity, { position: cam, rotation: M.math.Quaternion.Identity() })
    }
    async function tick(n = 1) {
      for (let i = 0; i < n; i++) {
        for (const [e] of engine.getEntitiesWith(GltfContainer)) {
          if (holdLoading && !GltfContainerLoadingState.getOrNull(e)) continue
          const st = GltfContainerLoadingState.getOrNull(e)?.currentState
          if (st !== M.ecs.LoadingState.FINISHED && st !== M.ecs.LoadingState.FINISHED_WITH_ERROR)
            GltfContainerLoadingState.createOrReplace(e, { currentState: M.ecs.LoadingState.FINISHED, nodePaths: [], meshNames: [], materialNames: [], skinNames: [], animationNames: [] })
        }
        await engine.update(0.05)
      }
      // The portal starts movePlayerTo asynchronously; surface any assertion raised by that call.
      if (arrivalErrors.length) throw arrivalErrors.shift()
    }
    async function start() {
      M.spawn.startPrebuiltLevel(ds[0], table, () => {}, ds[1], runKeys[1], undefined, ds[2], runKeys[2])
      current = 'A'
      const S = registry.spawn.slots
      let done = false
      for (let i = 0; i < 3000; i++) {
        if (Object.values(S).length === 3 && Object.values(S).every(s => s.spawnQueue.length === 0)) { done = true; break }
        await tick(1)
      }
      assert.ok(done, 'scene finished spawning')
      player({ x: ds[0].sp[0], y: ds[0].sp[1], z: ds[0].sp[2] })
      M.daily.setupDaily()
      M.state.info.status = 'built'
      M.daily.onLevelBuilt()
      M.daily.onSpawnTeleport({ x: ds[0].sp[0], y: ds[0].sp[1], z: ds[0].sp[2] })
      await tick(35)
    }
    function progress() { return M.win.getWinSessionProgress().completed }
    function drain() {
      const s = registry.spawn.slots[current]
      M.water.setupWater()
      M.orbs.seatAllPrototypeOrbs()
      M.water.restoreWaterForState(s.day.w, M.win.getWinGateRequiredStage(), false, false)
    }
    async function away() {
      const c = portals[current].bottom
      player({ x: c.x + 20, y: c.y, z: c.z })
      await tick(12)
    }
    async function arrive() {
      player(move)
      await tick(40)
      current = M.spawn.getActivePrebuiltSlotId()
    }
    async function finish(expectWin, label) {
      drain()
      await away()
      const c = portals[current].bottom
      player({ x: c.x, y: c.y + 0.9, z: c.z })
      await tick(2)
      const before = moveCount
      player({ x: c.x, y: c.y + 2.0, z: c.z })
      for (let i = 0; i < 120; i++) {
        await tick(1)
        if (moveCount > before || M.win.isWinModalOpen()) break
      }
      assert.equal(M.win.isWinModalOpen(), expectWin, label + ': win UI')
      if (expectWin) {
        assert.equal(moveCount, before, label + ': final win holds portal')
      } else {
        assert.equal(moveCount, before + 1, label + ': first jump must continue without dismissing a modal. ' + errors.slice(-4).join(' | '))
        await arrive()
        assert.equal(M.win.isWinModalOpen(), false, label + ': arrival')
      }
      console.log('[WinUiSmoke] ' + label + ': win=' + M.win.isWinModalOpen() + ', active=' + current +
        ', completed=' + progress().join(',') + ', timer=' + M.daily.getTimerState())
    }
    async function forwardAfterWin() {
      M.win.dismissWinModal()
      await away()
      const c = portals[current].bottom, before = moveCount
      player({ x: c.x, y: c.y + 0.9, z: c.z })
      await tick(2)
      player({ x: c.x, y: c.y + 2.0, z: c.z })
      for (let i = 0; i < 120 && moveCount === before; i++) await tick(1)
      assert.equal(moveCount, before + 1, 'travel after dismissing final win')
      await arrive()
    }
    async function backward() {
      const to = { A: 'C', B: 'A', C: 'B' }[current]
      const c = portals[to].bottom
      const landing = { x: c.x, y: c.y + 1.05, z: c.z }
      registry.spawn.swap(to, 'bottom', landing)
      move = landing
      await arrive()
    }
    assert.equal(M.win.getWinSessionProgress(), null)
    assert.equal(M.win.isWinModalOpen(), false)
    await start()
    return {
      M, records, tick, drain, away, finish, forwardAfterWin, backward, progress, start,
      current: () => current,
      registry, portals, player,
      hold(v) { holdLoading = v },
      inspect(fn) { inspect = fn },
      async reverse() {
        const to = { A: 'C', B: 'A', C: 'B' }[current]
        const c = portals[current].top
        assert.ok(c, current + ': peak portal exists')
        player({ x: c.x + 20, y: c.y, z: c.z })
        await tick(12)
        player({ x: c.x, y: c.y + 0.9, z: c.z })
        await tick(2)
        const before = moveCount
        player({ x: c.x, y: c.y + 2.0, z: c.z })
        for (let i = 0; i < 120 && moveCount === before; i++) await tick(1)
        assert.equal(moveCount, before + 1, current + ': peak portal must teleport to ' + to + '. ' + errors.slice(-4).join(' | '))
        await arrive()
        assert.equal(current, to)
      },
      close() { M.spawn.clearPrebuiltLevel() }
    }
  }


  const expected = {
    A: { theme: 'default', water: [0.2, 0.4, 0.74], moss: '' },
    B: { theme: 'neon', water: [0, 229 / 255, 1], moss: '-gold' },
    C: { theme: 'sunset', water: [67 / 255, 22 / 255, 143 / 255], moss: '-mint' },
  }

  function assertPalette(r, to, label) {
    const E = r.M.ecs, want = expected[to]
    const S = r.registry.spawn.slots
    assert.equal(r.M.spawn.getActivePrebuiltSlotId(), to, label + ': active act')
    assert.equal(r.M.theme.getTheme(), want.theme, label + ': active theme')
    assert.equal(S[to].paintedTheme, want.theme, label + ': painted theme')
    assert.equal(r.M.ripple.themeRippleActive(), false, label + ': no delayed ripple')
    for (const id of ['A', 'B', 'C']) {
      assert.equal(E.Transform.get(S[id].root).position.y, id === to ? 0 : -5000, label + ': root ' + id)
    }
    const roots = new Map(Object.values(S).map(s => [s.root, s.id]))
    const counts = { tiles: 0, huts: 0, podiums: 0, water: 0, moss: 0, piers: 0 }
    const bad = []
    const piers = new Set((S[to].themedPiers || []).map(p => p.e))
    const entities = new Set([
      ...Array.from(E.engine.getEntitiesWith(E.GltfContainer), x => Array.isArray(x) ? x[0] : x),
      ...Array.from(E.engine.getEntitiesWith(E.Material), x => Array.isArray(x) ? x[0] : x),
    ])
    for (const e of entities) {
      let cur = e, owner = 'global'
      for (let n = 0; cur !== undefined && n < 30; n++) {
        if (roots.has(cur)) { owner = roots.get(cur); break }
        cur = E.Transform.getOrNull(cur)?.parent
      }
      if (owner !== to && owner !== 'global') continue
      const g = E.GltfContainer.getOrNull(e)
      const mods = E.GltfNodeModifiers.getOrNull(e)
      const textures = JSON.stringify(mods || {}).match(/height-gradient-([a-z]+)\.png/g) || []
      if (textures.length) {
        for (const t of textures) if (t !== 'height-gradient-' + want.theme + '.png') bad.push((g ? g.src : 'entity ' + e) + ': ' + t)
        if (g && g.src.includes('orb-hut')) counts.huts++
        else if (g && g.src.includes('d20-podium')) counts.podiums++
        else counts.tiles++
      }
      if (g && /\/moss-/.test(g.src)) {
        counts.moss++
        const variant = g.src.includes('-gold') ? '-gold' : g.src.includes('-mint') ? '-mint' : ''
        if (variant !== want.moss) bad.push('moss ' + g.src)
      }
      const pr = E.Material.getOrNull(e)
      const pbr = pr && pr.material && pr.material.pbr
      const stepT = E.Transform.getOrNull(e)
      const stepMesh = E.MeshRenderer.getOrNull(e)
      if (pbr && stepT && stepMesh && stepMesh.mesh && stepMesh.mesh.$case === 'box' &&
          [16, 12, 8].includes(stepT.scale.x) && stepT.scale.x === stepT.scale.z &&
          Math.abs(stepT.scale.y - 0.3) < 0.001 && stepT.parent !== undefined) {
        const top = r.portals[to]
        const parent = E.Transform.getOrNull(stepT.parent)
        const step = [[16, 0], [12, 1], [8, 2]].find(v => v[0] === stepT.scale.x)[1]
        const matches = parent && Object.values(top).some(c => c &&
          Math.abs(parent.position.x - c.x) < 0.02 && Math.abs(parent.position.y - c.y) < 0.02 &&
          Math.abs(parent.position.z - c.z) < 0.02)
        if (matches && Math.abs(stepT.position.x) < 0.001 && Math.abs(stepT.position.z) < 0.001 &&
            Math.abs(stepT.position.y - (step * 0.3 + 0.15)) < 0.001) {
          counts.podiums++
          const m = r.M.render.heightGradientColor(parent.position.y + (step + 1) * 0.3)
          const c = pbr.albedoColor
          if (pbr.texture || !c || [c.r, c.g, c.b].some((v, i) => Math.abs(v - [m.r, m.g, m.b][i]) > 0.015))
            bad.push('square podium ' + e + ': ' + JSON.stringify(c))
        }
      }
      if (pbr && JSON.stringify(pbr.texture || {}).includes('water-white')) {
        counts.water++
        const c = pbr.albedoColor
        if ([c.r, c.g, c.b].some((v, i) => Math.abs(v - want.water[i]) > 0.015))
          bad.push('water ' + [c.r, c.g, c.b].map(v => v.toFixed(2)).join(','))
      }
      if (piers.has(e) && pbr) {
        counts.piers++
        const y = E.Transform.get(e).position.y
        const m = r.M.render.heightGradientColor(y)
        const c = pbr.albedoColor
        if ([c.r, c.g, c.b].some((v, i) => Math.abs(v - [m.r, m.g, m.b][i]) > 0.015)) bad.push('pier ' + e)
      }
    }
    assert.equal(bad.length, 0, label + ': ' + bad.length + ' objects do not use act ' + to + ' (' + want.theme + '): ' + [...new Set(bad)].slice(0, 8).join('; '))
    for (const k of ['tiles', 'huts', 'podiums', 'water']) assert.ok(counts[k] > 0, label + ': found ' + k)
    return counts
  }

  function watch(r) {
    const state = { from: 'A', arrivals: [] }
    r.inspect(() => {
      try {
        const to = r.M.spawn.getActivePrebuiltSlotId()
        const label = state.from + ' -> ' + to
        const counts = assertPalette(r, to, label + ' at teleport')
        state.arrivals.push(to)
        state.from = to
        console.log('[ActColorSmoke] ' + label + ': ' + expected[to].theme + ' on teleport frame ' + JSON.stringify(counts))
      } catch (e) {
        arrivalErrors.push(e)
      }
    })
    return state
  }

 
  const themes = { A: 'default', B: 'neon', C: 'sunset' }
  const mossSuffix = { A: '', B: '-gold', C: '-mint' }
  // These models intentionally use their own colours: gameplay markers, outlines, colliders, vegetation and water.
  const separate = /^assets\/models\/(?:d20-(?:gold|wire-gold|transition-double|wire-transition-double|transition-shell)|d20-podium-\d+-(?:collider|outline)|key-orb-outline|water-[^/]+|LilyPad_01\/.+|props\/(?:dragonfly|koi-(?:gold|orange)|seagull|moss-(?:drape-[ab]|tuft-a|corner)(?:-gold|-mint)?))\.glb$/
  const cache = new Map()
  const failures = new Map()
  const allModels = new Map()
  const exceptions = new Set()
  let checks = 0

  function asset(src) {
    if (fs.existsSync(path.join(root, src))) return path.join(root, src)
    if (fs.existsSync(path.join(project, src))) return path.join(project, src)
    return null
  }
  function glb(src) {
    if (cache.has(src)) return cache.get(src)
    let result
    const file = asset(src)
    if (!file) result = { error: 'model file missing' }
    else {
      const b = fs.readFileSync(file)
      const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'))
      const nodes = j.nodes || []
      const reachable = new Set()
      const visit = i => {
        if (reachable.has(i)) return
        reachable.add(i)
        for (const c of nodes[i].children || []) visit(c)
      }
      for (const i of ((j.scenes || [])[j.scene || 0] || {}).nodes || []) visit(i)
      const meshes = [...reachable].filter(i => nodes[i].mesh !== undefined).map(i => ({
        name: nodes[i].name || '',
        uv: j.meshes[nodes[i].mesh].primitives.every(p => p.attributes && p.attributes.TEXCOORD_0 !== undefined)
      }))
      result = { meshes }
    }
    cache.set(src, result)
    return result
  }

  function audit(r, label, loaded = true, complete = false) {
    checks++
    const E = r.M.ecs, to = r.M.spawn.getActivePrebuiltSlotId()
    const S = r.registry.spawn.slots, s = S[to]
    const prefix = runKeys[0] + ': ' + label + ' [' + to + ']'
    const fail = (src, why) => {
      const k = src + ' — ' + why
      if (!failures.has(k)) failures.set(k, { count: 0, first: prefix })
      failures.get(k).count++
    }
    if (r.M.theme.getTheme() !== themes[to]) fail('scene', 'wrong active theme ' + r.M.theme.getTheme())
    const roots = new Map(Object.values(S).map(x => [x.root, x.id]))
    const placed = new Set()
    for (const [e, g] of E.engine.getEntitiesWith(E.GltfContainer)) {
      let cur = e, owner = 'global'
      for (let n = 0; cur !== undefined && n < 30; n++) {
        if (roots.has(cur)) { owner = roots.get(cur); break }
        cur = E.Transform.getOrNull(cur)?.parent
      }
      if (owner !== to && owner !== 'global') continue
      const src = g.src
      placed.add(src)
      const mods = (E.GltfNodeModifiers.getOrNull(e) || { modifiers: [] }).modifiers || []
      if (separate.test(src)) {
        exceptions.add(src)
        if (/\/moss-/.test(src)) {
          const v = src.includes('-gold') ? '-gold' : src.includes('-mint') ? '-mint' : ''
          if (v !== mossSuffix[to]) fail(src, 'moss uses another act colour')
        }
        continue
      }
      if (!allModels.has(src)) allModels.set(src, new Set())
      allModels.get(src).add(runKeys['ABC'.indexOf(to)])
      const node = /\/d20-podium-\d+\.glb$/.test(src) ? 'podium' : 'body'
      const mod = mods.find(m => m.path === node || m.path === '')
      const pbr = mod && mod.material && mod.material.material && mod.material.material.pbr
      const texture = pbr && pbr.texture && (pbr.texture.tex || pbr.texture.texture || {})
      const tex = texture ? (texture.texture || texture) : null
      const want = 'assets/textures/height-gradient-' + themes[to] + '.png'
      if (!tex || tex.src !== want) {
        fail(src, 'expected ' + want + ' on ' + node + ', got ' + ((tex && tex.src) || 'no gradient'))
        continue
      }
      if (!asset(want)) fail(src, 'gradient texture missing: ' + want)
      const model = glb(src)
      if (model.error) { fail(src, model.error); continue }
      const target = model.meshes.filter(m => mod.path === '' ? !['outline', 'tile_collider', 'bowl'].includes(m.name) : m.name === mod.path)
      if (!target.length) fail(src, 'material path ' + mod.path + ' does not match a mesh in the GLB')
      else if (target.some(m => !m.uv)) fail(src, 'target mesh has no UVs')
      for (const extra of model.meshes) {
        if (/^(outline|tile_collider|bowl)$/.test(extra.name) || extra.name.endsWith('_collider')) continue
        if (!mods.some(m => m.path === '' || m.path === extra.name)) fail(src, 'visible mesh ' + extra.name + ' has no material override')
      }
      if (loaded && E.GltfContainerLoadingState.getOrNull(e)?.currentState !== E.LoadingState.FINISHED)
        fail(src, 'model did not finish loading')
    }
    for (const p of s.themedPiers || []) {
      if (!E.Transform.has(p.e)) continue
      const mat = E.Material.getOrNull(p.e)
      const c = mat && mat.material && mat.material.pbr && mat.material.pbr.albedoColor
      const want = r.M.render.heightGradientColor(p.y)
      if (!c || [c.r, c.g, c.b].some((v, i) => Math.abs(v - [want.r, want.g, want.b][i]) > 0.015))
        fail('pier extension box', 'missing or incorrect act colour')
    }
    if (complete) {
      assert.equal(s.deferredItems.length, 0, prefix + ': all deferred objects revealed')
      assert.equal(s.spawnQueue.length, 0, prefix + ': all objects spawned')
      for (const [key, stride, offset] of [['lt', 10, 0], ['cb', 10, 1], ['cw', 7, 0], ['bw', 10, 0]]) {
        const a = s.day[key] || []
        for (let i = 0; i < a.length; i += stride) {
          const src = table.strings[a[i + offset]]
          const trimmed = src.replace(/\.glb$/, '-groundtrim.glb')
          if (!placed.has(src) && !placed.has(trimmed)) fail(src, 'model in prebuilt ' + key + ' was not placed')
        }
      }
    }
  }

  async function settle(r) {
    r.hold(false)
    for (let i = 0; i < 2000; i++) {
      await r.tick(1)
      if (i >= 60 && Object.values(r.registry.spawn.slots).every(s => s.spawnQueue.length === 0)) return
    }
    throw new Error('scene did not settle')
  }

  for (let start = 0; start < keys.length; start++) {
    runKeys = keys.map((_, i) => keys[(start + i) % keys.length])
    ds = runKeys.map(k => table.days[k])
    const before = checks
    const r = await runtime()
    r.M.water.setupWater()
    await r.tick(5)
    audit(r, 'initial')
    let arrivals = 0
    r.inspect(() => {
      try { arrivals++; audit(r, 'at teleport', false) }
      catch (e) { arrivalErrors.push(e) }
    })

    for (const [idx, finishWin] of [[0, false], [1, false], [2, true]]) {
      assert.equal(r.M.spawn.getActivePrebuiltSlotId(), 'ABC'[idx])
      const s = r.registry.spawn.slots['ABC'[idx]]
      audit(r, 'before draining')
      // Hold newly revealed models unloaded across a teleport in the separate delayed run below.
      r.M.water.setWaterDrainStage(s.day.w.length - 1)
      await settle(r)
      audit(r, 'fully drained', true, true)
      await r.finish(finishWin, runKeys[0] + ' ' + 'ABC'[idx])
      await settle(r)
      audit(r, 'after portal')
    }
    await r.forwardAfterWin()
    await settle(r)
    audit(r, 'returned to A after loop', true, true)
    for (let i = 0; i < 3; i++) {
      await r.reverse()
      await settle(r)
      audit(r, 'after reverse teleport')
    }
    assert.equal(arrivals, 6, runKeys[0] + ': portal arrivals')
    r.close()

    // Late loads: reveal geometry, keep it unloaded while teleporting through every act, then finish loading.
    const q = await runtime()
    q.M.water.setupWater()
    await q.tick(5)
    for (const from of ['A', 'B', 'C']) {
      if (q.M.spawn.getActivePrebuiltSlotId() !== from) q.registry.spawn.swap(from, 'top')
      q.hold(true)
      const s = q.registry.spawn.slots[from]
      q.M.water.setWaterDrainStage(s.day.w.length - 1)
      for (let i = 0; i < 2000; i++) {
        await q.tick(1)
        if (s.spawnQueue.length === 0) break
      }
      const next = { A: 'B', B: 'C', C: 'A' }[from]
      q.registry.spawn.swap(next, 'top')
      await q.tick(3)
      // Half of the loading events happen while another act is active.
      const later = { A: 'C', B: 'A', C: 'B' }[from]
      if (from === 'B') {
        q.hold(false)
        await q.tick(40)
      }
      q.registry.spawn.swap(later, 'bottom')
      await q.tick(2)
      q.registry.spawn.swap(from, 'bottom')
      await q.tick(1)
      audit(q, 'returned before/after delayed load', false)
      await settle(q)
      audit(q, 'delayed load settled', true, true)
    }
    q.close()
    console.log('[MaterialAudit] ' + runKeys[0] + ': ' + (checks - before) + ' checks, cycle ' + runKeys.join(' -> '))
  }

  console.log('[MaterialAudit] ' + allModels.size + ' themed model types, ' + exceptions.size + ' intentional separate-material model types')
  for (const [src, days] of [...allModels].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (process.env.MATERIAL_AUDIT_VERBOSE) console.log('[MaterialAudit] themed ' + src + ' (' + [...days].sort().join(', ') + ')')
  }
  for (const src of [...exceptions].sort()) if (process.env.MATERIAL_AUDIT_VERBOSE) console.log('[MaterialAudit] separate ' + src)
  if (failures.size) {
    for (const [k, v] of failures) console.error('[MaterialAudit] FAIL ' + k + ' x' + v.count + '; first: ' + v.first)
    throw new Error('[MaterialAudit] ' + failures.size + ' material problem(s)')
  }
  console.log('[MaterialAudit] passed: ' + checks + ' checks')
}
main().catch(e => { console.error(e); process.exit(1) })
