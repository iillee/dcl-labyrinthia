// Headless test of the seed maze runtime (src/seedMaze): two clients and the relay server, each in its own engine.
const assert = require('assert'), path = require('path')
const root = path.resolve(__dirname, '..')
const esbuild = require(require.resolve('esbuild', { paths: [root] }))

const code = esbuild.buildSync({
  stdin: { resolveDir: root, loader: 'ts', contents: `
    export * as ecs from '@dcl/sdk/ecs'
    export { setupSeedMaze } from './src/seedMaze/client'
    export { startSeedMazeServer } from './src/seedMaze/net'
    export { mazeState } from './src/seedMaze/state'
    export * as layout from './src/seedMaze/layout'
    export * as daily from './src/level/daily'
    export * as win from './src/level/winGate'
    export * as session from './src/level/session'
    export * as water from './src/client/water'
    export * as mask from './src/client/screenMaskUi'
    export { info } from './src/level/state'
    export { setupUi } from './src/ui'` },
  bundle: true, write: false, platform: 'node', format: 'cjs', logLevel: 'error', external: ['~system/*', '@dcl/sdk/network', '@dcl/sdk/players'],
}).outputFiles[0].text

const SERVER = 'server', handlers = {}
function peer(id) {
  const moves = []
  handlers[id] = {}
  const room = {
    isReady: () => true,
    onMessage: (type, fn) => { handlers[id][type] = fn },
    send: async (type, data, opt) => {
      const to = id === SERVER ? (opt?.to?.map(a => a.toLowerCase()) ?? Object.keys(handlers).filter(k => k !== SERVER)) : [SERVER]
      // Clients send with mixed-case addresses, as wallets often are.
      for (const t of to) handlers[t][type]?.(data, { from: id === SERVER ? SERVER : id.toUpperCase() })
    },
  }
  const mod = { exports: {} }
  new Function('module', 'exports', 'require', 'console', code)(mod, mod.exports, n => {
    if (n === '@dcl/sdk/network') return { registerMessages: () => room }
    if (n === '@dcl/sdk/players') return { getPlayer: () => ({ userId: id.toUpperCase() }) }
    if (n === '~system/RestrictedActions') return { movePlayerTo: async r => { moves.push(r.newRelativePosition); return {} } }
    if (n.startsWith('~system/')) return new Proxy({}, { get: () => async () => ({}) })
    return require(n)
  }, { ...console, log() {} })
  return { ...mod.exports, moves, id }
}

async function main() {
  peer(SERVER).startSeedMazeServer()
  const a = peer('0xaa'), b = peer('0xbb'), L = a.layout
  const step = async (c, n = 1, dt = 0.05) => { for (let i = 0; i < n; i++) await c.ecs.engine.update(dt) }
  const put = (c, x, y, z) => c.ecs.Transform.createOrReplace(c.ecs.engine.PlayerEntity, { position: { x, y, z } })
  const gate = id => L.GATES.find(g => g.id === id)
  const at = id => { const g = gate(id); return [g.x, g.y + L.PAD_TOP, g.z] }
  const start = c => put(c, L.SPAWN.x, L.SPAWN.y, L.SPAWN.z)
  const stand = async (c, id) => { const [x, y, z] = at(id); put(c, x, y, z); await step(c, 2) }
  const jump = async (c, id) => { await stand(c, id); const [x, y, z] = at(id); put(c, x, y + 0.9, z); await step(c, 4) }
  const visible = c => [...c.ecs.engine.getEntitiesWith(c.ecs.AvatarModifierArea)].map(([, v]) => v.excludeIds)[0]
  const tiles = c => [...c.ecs.engine.getEntitiesWith(c.ecs.GltfContainer, c.ecs.Transform)].filter(([, g]) => !g.src.includes('/d20-'))
  const worldY = (c, e) => { let y = 0; for (let t = c.ecs.Transform.getOrNull(e); t; t = t.parent ? c.ecs.Transform.getOrNull(t.parent) : null) y += t.position.y; return y }
  const shown = c => tiles(c).filter(([e]) => worldY(c, e) > 0).length
  const loaded = (c, ok) => { for (const [e] of tiles(c)) if (ok(e)) c.ecs.GltfContainerLoadingState.createOrReplace(e, { currentState: c.ecs.LoadingState.FINISHED, nodePaths: [],meshNames: [],materialNames: [], skinNames: [], animationNames: [] }) }

  for (const c of [a, b]) {
    if (c === a) { c.setupUi(); await step(c, 2) }
    // From the scene's own spawn point the player is brought to the maze, once.
    c.setupSeedMaze(); put(c, 736, 249.5, 736); await step(c, 3)
    assert.equal(c.moves.length, 1); assert.equal(c.moves[0].x, L.SPAWN.x); c.moves.length = 0
    start(c); await step(c, 30); assert.equal(c.moves.length, 0)
  }
  // S1 loads first: a gate to a seed that is still loading stays shut.
  loaded(a, e => worldY(a, e) > 0); await step(a, 40)
  await jump(a, '1-2'); assert.equal(a.mazeState.seed, 1, 'S2 is not loaded yet')
  start(a)
  for (const c of [a, b]) loaded(c, () => true)
  await step(a, 120); await step(b, 120); await step(a, 2)
  assert.deepEqual(visible(a), ['0xaa', '0xbb'], 'same seed: both visible')
  assert.equal(a.mazeState.here, 1)
  assert.equal(a.info.status, 'built'); assert.equal(a.session.getSpawnTeleportSerial(), 1, 'the run started once'); assert.equal(a.daily.getTimerState(), 'running', 'the timer starts on the first move')
  assert(tiles(a).every(([, g]) => g.visibleMeshesCollisionMask === 0) && tiles(a).filter(([, g]) => g.invisibleMeshesCollisionMask === 3).length === L.SEED_IDS.flatMap(s => L.partsFor(s)).filter(p => p.solid).length, 'every solid part has its collider')
  assert(tiles(a).every(([, g]) => g.visibleMeshesCollisionMask === 0), 'every tile is solid')
  const floors = s => L.partsFor(s).length
  assert.equal(shown(a), floors(1), 'only S1 and its gates are in the world')

  await jump(a, '1-2')
  assert.equal(a.mazeState.seed, 2)
  assert.equal(shown(a), floors(2), 'only S2 and its gates are in the world')
  assert.equal(a.moves.length, 0, 'the swap never moves the player')
  await step(b, 2)
  assert.deepEqual(visible(a), ['0xaa'], 'A no longer sees B'); assert.deepEqual(visible(b), ['0xbb'], 'B no longer sees A')
  assert.equal(b.mazeState.elsewhere, 1)

  await step(a, 40)
  assert.equal(a.mazeState.seed, 2, 'staying in the air does not swap twice')
  await jump(b, '1-2')
  assert.deepEqual(visible(b), ['0xbb', '0xaa'], 'together again in S2'); assert.deepEqual(visible(a), ['0xaa', '0xbb'])
  await jump(a, '1-2')
  assert.equal(a.mazeState.seed, 1, 'two-way')

  // The loop back to S1's high block, and a gate that is not part of the current seed.
  await jump(a, '3-4'); assert.equal(a.mazeState.seed, 1, 'S1 has no 3-4 gate')
  for (const [id, s] of [['1-2', 2], ['2-3', 3], ['3-4', 4], ['1-4', 1]]) { await jump(a, id); assert.equal(a.mazeState.seed, s, 'after ' + id) }

  // Fall rescue: back onto the pad, low enough not to fire the gate.
  const [gx, gy, gz] = at('1-4')
  put(a, gx + 32, L.fallY(1) - 1, gz); await step(a, 2)
  assert.equal(a.moves.length, 1)
  const m = a.moves[0]
  assert.equal(m.x, gx); assert(m.y >= gy && m.y < gy + 0.3)
  put(a, m.x, m.y, m.z); await step(a, 10); assert.equal(a.mazeState.seed, 1, 'rescue does not swap')

  // The original UI: label under the top bar, leaderboard, finish, retry.
  const texts = () => [...a.ecs.engine.getEntitiesWith(a.ecs.UiText)].map(([, t]) => t.value)
  const sleep = async s => { for (let i = 0; i < s * 20; i++) { await new Promise(r => setTimeout(r, 50)); await step(a, 1) } }
  await sleep(2.5)
  assert(!a.mask.isScreenMaskActive(), 'the loading mask has lifted')
  assert(texts().some(t => t.startsWith('Seed 1')), 'seed label'); assert(texts().length > 2, 'hotbar is drawn')
  a.daily.toggleDailyLeaderboard(); await step(a, 2)
  for (const t of ['LEADERBOARD', 'MAZE 1', 'Reach the white light to claim #1!']) assert(texts().includes(t), t)
  assert(!texts().some(t => t.startsWith('Seed 1')), 'label makes room'); a.daily.closeDailyLeaderboard()
  // Cistern water belongs to the seed that is showing.
  for (const s of [1, 2]) {
    if (a.mazeState.seed !== s) await jump(a, '1-2')
    for (const q of L.poolsFor(s)) assert.equal(a.water.waterAt(q.x, q.z), q.y, 'pool of S' + s)
  }
  await jump(a, '1-2'); assert.equal(a.mazeState.seed, 1)
  // Dash, swimming and drowning drop the movement limits; they come back.
  a.ecs.InputModifier.deleteFrom(a.ecs.engine.PlayerEntity); await step(a, 2)
  const limits = a.ecs.InputModifier.get(a.ecs.engine.PlayerEntity).mode.standard
  assert(limits.disableGliding && !limits.disableDoubleJump, 'double jump on, gliding off')
  // Every d20 in use has one colour per destination and a glow low enough to keep it.
  const glows = [...a.ecs.engine.getEntitiesWith(a.ecs.GltfNodeModifiers, a.ecs.GltfContainer)].filter(([, , g]) => g.src.includes('/d20-')).map(([, m]) => m.modifiers[0].material.material.pbr)
  assert(glows.length >= 6); assert(glows.every(m => m.emissiveIntensity <= 1 && m.emissiveColor.r === m.albedoColor.r))
  // Drowned: back on the last deck, same seed.
  a.moves.length = 0; await step(a, 30); a.session.teleportPlayerToSpawn(); assert.equal(a.moves.length, 1); assert(a.moves[0].y > L.fallY(1))
  // The white light ends the run; the time goes to this maze's board.
  put(a, L.LIGHT.x, L.LIGHT.y, L.LIGHT.z); await step(a, 2)
  assert(a.win.isWinModalOpen()); assert(texts().includes('MAZE 1 COMPLETE!')); assert(texts().includes('Retry Maze 1?'))
  assert.equal(a.daily.getTimerState(), 'finished'); assert.equal(a.daily.getDailyLeaderboardEntries().length, 1)
  await jump(a, '1-4'); assert.equal(a.mazeState.seed, 4)
  a.moves.length = 0; a.mask.requestMaskedReset('win'); await sleep(0.8)
  assert.equal(a.mazeState.seed, 1, 'retry starts in S1'); assert.equal(a.moves.length, 1); assert.equal(a.moves[0].x, L.SPAWN.x); assert(!a.win.isWinModalOpen())
  start(a); await sleep(3.5)
  assert.equal(a.daily.getTimerState(), 'armed', 'a new run is ready'); assert(!a.mask.isScreenMaskActive(), 'the mask lifts after a retry')
  assert.equal(a.session.getSpawnTeleportSerial(), 2)

  // Someone who leaves is forgotten.
  const real = Date.now; Date.now = () => real() + 60000
  await step(a, 30); Date.now = real
  assert.equal(a.mazeState.here + a.mazeState.elsewhere, 0)
  // Bad seeds are ignored by the server.
  handlers[SERVER].seedMazeAt({ seed: 9 }, { from: '0xcc' }); handlers[SERVER].seedMazeAt({ seed: 1 }, undefined)
  assert.equal(a.mazeState.here + a.mazeState.elsewhere, 0)
  console.log('[SeedMazeSmoke] passed: in-place swaps, two-way gates, hidden players, fall rescue, UI, cistern water, finish and retry')
}
main().catch(e => { console.error(e); process.exit(1) })
