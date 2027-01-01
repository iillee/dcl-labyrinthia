// Headless test for the three-act win flow, using the real prebuilt spawner, portals and timer.
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const project = path.resolve(__dirname, '..')
const root = path.resolve(process.env.LAB_REPO || project)

async function main() {
  const esbuild = require(require.resolve('esbuild', { paths: [root, project] }))
  const mods = {
    spawn: 'src/level/prebuiltSpawn', portal: 'src/level/bowlPortal', peak: 'src/level/peakTower',
    water: 'src/client/water', win: 'src/level/winGate', orbs: 'src/level/keyOrb',
    daily: 'src/level/daily', state: 'src/level/state'
  }
  const entries = Object.keys(mods).map(k => 'export * as ' + k + ' from ' + JSON.stringify('./' + mods[k]))
  entries.push("export * as ecs from '@dcl/sdk/ecs'", "export * as math from '@dcl/sdk/math'")
  const bundle = esbuild.buildSync({
    stdin: { contents: entries.join('\n'), resolveDir: root, loader: 'ts' },
    bundle: true, write: false, platform: 'node', format: 'cjs', logLevel: 'error',
    nodePaths: [path.join(root, 'node_modules'), path.join(project, 'node_modules'), path.join(project, 'node_modules', '@dcl', 'sdk', 'node_modules')],
    external: ['~system/*'], define: { 'process.env.NODE_ENV': '"production"' }
  }).outputFiles[0].text
    // This is the daily game: the seed maze test keeps its own times, so switch it off here whatever the config says.
    .replace(/(seedMaze: \{\s*enabled: )true/, '$1false')
  const table = JSON.parse(fs.readFileSync(path.join(root, 'src/data/prebuiltLevels.json'), 'utf8'))
  const keys = ['2027-01-01', '2027-01-02', '2027-01-03']
  const ds = keys.map(k => table.days[k])
  const realNow = Date.now
  let offset = 0
  Date.now = () => realNow() + offset

  async function runtime() {
    let move = null, moveCount = 0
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
        movePlayerTo: async req => { move = { ...req.newRelativePosition }; moveCount++; return { success: true } }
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
        for (const e of engine.getEntitiesWith(GltfContainer)) {
          const st = GltfContainerLoadingState.getOrNull(e)?.currentState
          if (st !== M.ecs.LoadingState.FINISHED && st !== M.ecs.LoadingState.FINISHED_WITH_ERROR)
            GltfContainerLoadingState.createOrReplace(e, { currentState: M.ecs.LoadingState.FINISHED, nodePaths: [], meshNames: [], materialNames: [], skinNames: [], animationNames: [] })
        }
        await engine.update(0.05)
      }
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
      close() { M.spawn.clearPrebuiltLevel() }
    }
  }

  try {
    let r = await runtime()
    assert.deepEqual(r.progress(), [])
    await r.away()
    assert.equal(r.M.daily.getTimerState(), 'running')
    r.drain()
    await r.tick(3)
    assert.equal(r.M.win.isWinModalOpen(), false, 'draining A does not win')
    assert.deepEqual(r.progress(), [])

    await r.finish(false, 'act A')
    assert.equal(r.current(), 'B')
    assert.deepEqual(r.progress(), ['A'])
    assert.equal(r.records.length, 0)

    offset += 60000
    await r.backward()
    assert.equal(r.current(), 'A')
    assert.deepEqual(r.progress(), ['A'])
    assert.equal(r.M.win.isWinModalOpen(), false)
    r.M.win.restoreWinGateSnapshot({ winModalOpen: true, suppressedUntilExit: true, winDismissed: false })
    assert.equal(r.M.win.isWinModalOpen(), false, 'premature restored win is suppressed')
    r.M.win.restoreWinGateSnapshot({ winModalOpen: false, suppressedUntilExit: true, winDismissed: true })
    await r.finish(false, 'restored act A')
    assert.deepEqual(r.progress(), ['A'])

    offset += 60000
    await r.finish(false, 'act B')
    assert.equal(r.current(), 'C')
    assert.deepEqual(r.progress(), ['A', 'B'])
    assert.equal(r.M.daily.getTimerState(), 'running')
    assert.equal(r.M.daily.getLastRunMs(), null)
    assert.equal(r.records.length, 0)

    // Rejoin midway into B/C by loading a completely fresh runtime.
    r.close()
    r = await runtime()
    assert.deepEqual(r.progress(), [])
    assert.equal(r.current(), 'A')
    assert.equal(r.M.win.isWinModalOpen(), false)
    assert.equal(r.M.daily.getLastRunMs(), null)
    r.M.win.restoreWinGateSnapshot({ winModalOpen: true, suppressedUntilExit: false, winDismissed: false })
    assert.equal(r.M.win.isWinModalOpen(), false, 'rejoin rejects a stale open win snapshot')
    r.M.win.restoreWinGateSnapshot({ winModalOpen: false, suppressedUntilExit: false, winDismissed: false })
    console.log('[WinUiSmoke] fresh runtime rejoin: win=false, active=A, completed=')

    await r.away()
    await r.finish(false, 'after rejoin act A')
    offset += 60000
    await r.finish(false, 'after rejoin act B')
    offset += 60000
    await r.finish(true, 'after rejoin act C')
    assert.deepEqual(r.progress(), ['A', 'B', 'C'])
    assert.equal(r.M.daily.getTimerState(), 'finished')
    const time = r.M.daily.getLastRunMs()
    assert.ok(time >= 120000, 'whole-run time recorded: ' + time)
    if (r.M.daily.isDailyMode()) {
      assert.equal(r.records.length, 1)
      assert.equal(r.records[0].timeMs, time)
    }
    console.log('[WinUiSmoke] whole-run recorded time: ' + time + ' ms')

    await r.backward()
    assert.equal(r.current(), 'B')
    assert.equal(r.M.win.isWinModalOpen(), false, 'final win is not shown in another act')
    await r.backward()
    await r.backward()
    assert.equal(r.current(), 'C')
    assert.equal(r.M.win.isWinModalOpen(), true, 'completed final win is restored in C')
    assert.equal(r.M.daily.getLastRunMs(), time)
    console.log('[WinUiSmoke] completed final win restored in C')

    // Reset the same runtime and start playing in C by travelling backwards from A.
    r.M.daily.restartCurrentSeed()
    await r.start()
    assert.deepEqual(r.progress(), [])
    assert.equal(r.M.win.isWinModalOpen(), false, 'reset hides previous win')
    await r.backward()
    assert.equal(r.current(), 'C')
    await r.finish(false, 'mid-loop act C')
    assert.equal(r.current(), 'A')
    assert.deepEqual(r.progress(), ['C'], 'arriving at automatically drained A grants no completion')
    assert.equal(r.M.daily.getLastRunMs(), null)
    await r.finish(false, 'mid-loop act A')
    await r.finish(false, 'mid-loop act B')
    assert.equal(r.current(), 'C')
    await r.finish(true, 'mid-loop return to act C')
    assert.deepEqual(r.progress(), ['A', 'B', 'C'])
    await r.forwardAfterWin()
    assert.equal(r.current(), 'A')
    assert.equal(r.M.win.isWinModalOpen(), false)
    r.close()

    // Start playing in B: A backwards to C, C backwards to B.
    r.M.daily.restartCurrentSeed()
    await r.start()
    await r.backward()
    await r.backward()
    assert.equal(r.current(), 'B')
    await r.finish(false, 'start in B')
    assert.deepEqual(r.progress(), ['B'])
    await r.finish(false, 'start in B, then C')
    assert.deepEqual(r.progress(), ['B', 'C'])
    await r.finish(false, 'start in B, then A')
    r.close()
    console.log('[WinUiSmoke] passed')
  } finally {
    Date.now = realNow
  }
}
module.exports = main
if (require.main === module) main().then(() => process.exit(0), e => { console.error(e); process.exit(1) })
