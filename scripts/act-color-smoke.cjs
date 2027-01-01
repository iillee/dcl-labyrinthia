// Headless test: every d20 teleport applies the destination act's palette before the player is moved.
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
  const ds = keys.map(k => table.days[k])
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
      M.spawn.startPrebuiltLevel(ds[0], table, () => {}, ds[1], keys[1], undefined, ds[2], keys[2])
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

  const r = await runtime()
  r.M.water.setupWater()
  await r.tick(5)
  assertPalette(r, 'A', 'initial')
  const state = watch(r)
  await r.finish(false, 'A')
  await r.finish(false, 'B')
  await r.finish(true, 'C')
  await r.forwardAfterWin()
  assert.deepEqual(state.arrivals, ['B', 'C', 'A'])
  const A = r.registry.spawn.slots.A
  assert.equal(r.M.water.getWaterDrainStage(), A.gameplay.waterStage, 'returned A restores its drained water')
  assert.ok(r.M.water.getWaterDrainStage() > 0, 'returned A is drained')

  // A was reached from C at A's peak, so its reverse peak portal leads directly to C.
  await r.reverse() // A -> C
  await r.tick(5)
  assertPalette(r, 'C', 'reverse A -> C settled')
  await r.reverse() // C -> B
  await r.reverse() // B -> A


  r.close()

  // Separate run: drain an act and leave before its gradual spawn queue finishes. The remaining
  // objects are created in the background under another act's palette and have not finished loading.
  const q = await runtime()
  q.M.water.setupWater()
  watch(q)
  async function settleBackground() {
    q.hold(true)
    for (let i = 0; i < 600; i++) {
      if (Object.values(q.registry.spawn.slots).every(s => s.spawnQueue.length === 0)) break
      await q.tick(1)
    }
    assert.ok(Object.values(q.registry.spawn.slots).every(s => s.spawnQueue.length === 0), 'background builds finished')
  }

  await q.finish(false, 'A')
  q.M.orbs.seatAllPrototypeOrbs()
  await q.tick(2)
  assert.ok(q.registry.spawn.slots.B.spawnQueue.length > 0, 'B has queued drained geometry')
  await q.reverse() // B -> A
  await settleBackground()
  await q.finish(false, 'A -> B after background build in A')
  q.hold(false)
  await q.tick(3)

  await q.finish(false, 'B -> C')
  q.M.orbs.seatAllPrototypeOrbs()
  await q.tick(2)
  assert.ok(q.registry.spawn.slots.C.spawnQueue.length > 0, 'C has queued drained geometry')
  await q.reverse() // C -> B
  await settleBackground()
  await q.finish(false, 'B -> C after background build in B')
  q.hold(false)
  await q.tick(40)
  assertPalette(q, 'C', 'C after loading')

  console.log('[ActColorSmoke] passed: forward A -> B -> C -> A, all reverse portals, and background builds')
  q.close()
}
main().catch(e => { console.error(e); process.exit(1) })
