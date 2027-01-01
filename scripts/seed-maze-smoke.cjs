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
    export * as interact from './src/client/interact'
    export * as key from './src/level/keyOrb'
    export { info } from './src/level/state'
    export { setupUi } from './src/ui'` },
  bundle: true, write: false, platform: 'node', format: 'cjs', logLevel: 'error', external: ['~system/*', '@dcl/sdk/network', '@dcl/sdk/players'],
}).outputFiles[0].text

const SERVER = 'server', handlers = {}
function peer(id) {
  const moves = [], emotes = []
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
    if (n === '~system/RestrictedActions') return { movePlayerTo: async r => { moves.push(r.newRelativePosition); return {} }, triggerSceneEmote: async r => { emotes.push(r.src); return {} }, stopEmote: async () => { emotes.push('stop'); return {} }, triggerEmote: async () => ({}) }
    if (n.startsWith('~system/')) return new Proxy({}, { get: () => async () => ({}) })
    return require(n)
  }, { ...console, log() {} })
  return { ...mod.exports, moves, emotes, id }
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
  const tiles = c => [...c.ecs.engine.getEntitiesWith(c.ecs.GltfContainer, c.ecs.Transform)].filter(([, g]) => !/\/d20-|key-orb/.test(g.src))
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
  const go = async route => { for (const [id, s] of route) { await jump(a, id); assert.equal(a.mazeState.seed, s, 'after ' + id) } }
  const T = a.ecs.Transform, find = (...parts) => [...a.ecs.engine.getEntitiesWith(...parts)]
  const orb = find(a.ecs.MeshRenderer, T).find(([, m, t]) => m.mesh?.$case === 'sphere' && Math.abs(t.scale.x - 0.8) < 0.01)[0]
  const where = e => { let p = { x: 0, y: 0, z: 0 }, s = 1; for (let t = T.getOrNull(e); t; t = t.parent ? T.getOrNull(t.parent) : null) p = { x: p.x + t.position.x, y: p.y + t.position.y, z: p.z + t.position.z }; return p }
  const lampOf = id => { const g = gate(id); return find(a.ecs.GltfNodeModifiers, a.ecs.GltfContainer).filter(([e, , c]) => c.src.includes('/d20-') && Math.abs(where(e).x - g.x) < 1 && Math.abs(where(e).z - g.z) < 1 && Math.abs(where(e).y - g.y) < 6).map(([, m]) => m.modifiers[0].material.material.pbr.emissiveIntensity) }
  const pressF = async () => { const o = a.interact.getInteract(); assert(o, 'F has something to do'); assert.equal(o.label, 'Drop'); o.action(); await step(a, 6) }

  // The puzzle. Gate 1-4 is dark and does nothing.
  await go([['1-2', 2], ['2-3', 3], ['3-4', 4]])
  await jump(a, '1-4'); assert.equal(a.mazeState.seed, 4, 'the dark gate does nothing'); assert.deepEqual(lampOf('1-4'), [0, 0]); assert(lampOf('3-4').every(v => v > 0))
  // The orb lies in S2: standing on its spot in another seed finds nothing.
  put(a, L.ORB.x, L.ORB.y, L.ORB.z); await step(a, 20); assert(!a.mazeState.carrying, 'no orb in S4')
  assert(where(orb).y < 0, 'the orb is hidden with its seed')
  await go([['2-4', 2]]); assert(Math.abs(where(orb).y - L.ORB.y - 0.4) < 0.01, 'the orb lies on its deck')
  put(a, L.ORB.x + 1, L.ORB.y, L.ORB.z); await step(a, 20)
  assert(a.mazeState.carrying && a.key.isCarryingKey(), 'walking over the orb picks it up'); assert.equal(a.key.getHeldKeyColor(), 'cyan')
  const hand = T.get(orb).parent; assert(a.ecs.AvatarAttach.has(hand), 'held over the head')
  // Put down and left behind: it stays in this seed.
  await pressF(); assert(!a.mazeState.carrying); assert(Math.abs(where(orb).x - L.ORB.x - 1) < 0.01)
  await step(a, 20); assert(!a.mazeState.carrying, 'not picked up again at once')
  put(a, L.ORB.x + 9, L.ORB.y, L.ORB.z); await step(a, 2); put(a, L.ORB.x, L.ORB.y, L.ORB.z); await step(a, 20); assert(a.mazeState.carrying, 'picked up again')
  // Carried through gates; a drop in the air waits for the ground; drowning and falling keep it.
  await go([['2-4', 4]]); assert(a.mazeState.carrying && T.get(orb).parent === hand, 'a swap does not touch the carried orb')
  { const [x, y, z] = at('2-4'); await step(a, 2); a.interact.getInteract().action(); for (let i = 1; i < 6; i++) { put(a, x + 5, y + 4 - i * 0.5, z); await step(a, 1); assert(a.mazeState.carrying, 'not dropped in the air') } put(a, x + 5, y - 0.6, z); await step(a, 8); assert(!a.mazeState.carrying, 'dropped on landing'); assert(Math.abs(where(orb).y - y + 0.6 - 0.4) < 0.01)
    await go([['2-4', 2]]); assert(where(orb).y < 0, 'left in S4'); await go([['2-4', 4]]); put(a, x + 15, y - 0.6, z); await step(a, 2); put(a, x + 5, y - 0.6, z); await step(a, 20); assert(a.mazeState.carrying) }
  await stand(a, '2-4'); await step(a, 30); a.session.teleportPlayerToSpawn(); await step(a, 40); assert(a.mazeState.carrying, 'kept after drowning'); assert(a.emotes.slice(-1)[0].includes('key_hold'), 'holds it up again'); a.moves.length = 0
  // Into the bowl: the gate lights up, and the orb stays.
  put(a, L.BOWL.x + 6, L.BOWL.y - 1, L.BOWL.z); await step(a, 4); await pressF(); await step(a, 15)
  assert.equal(a.emotes.slice(-1)[0], 'stop'); assert(!a.mazeState.carrying); assert(Math.abs(where(orb).x - L.BOWL.x) < 0.01 && Math.abs(where(orb).y - L.BOWL.y + 1.2) < 0.01, 'the orb lies in the bowl')
  assert(lampOf('1-4').every(v => v > 0), 'the gate is lit')
  put(a, L.BOWL.x, L.BOWL.y - 1.6, L.BOWL.z); await step(a, 20); assert(!a.mazeState.carrying, 'the orb stays in the bowl')
  await go([['1-4', 1]])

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
  await jump(a, '1-4'); assert.equal(a.mazeState.seed, 4, 'the lit gate works both ways')
  a.moves.length = 0; a.mask.requestMaskedReset('win'); await sleep(0.8)
  assert.equal(a.mazeState.seed, 1, 'retry starts in S1'); assert.equal(a.moves.length, 1); assert.equal(a.moves[0].x, L.SPAWN.x); assert(!a.win.isWinModalOpen())
  start(a); await sleep(3.5)
  assert.equal(a.daily.getTimerState(), 'armed', 'a new run is ready'); assert(!a.mask.isScreenMaskActive(), 'the mask lifts after a retry')
  assert.equal(a.session.getSpawnTeleportSerial(), 2)

  // A retry resets the puzzle.
  await go([['1-2', 2]]); assert(Math.abs(where(orb).x - L.ORB.x) < 0.01 && Math.abs(where(orb).y - L.ORB.y - 0.4) < 0.01, 'the orb is back'); await go([['2-3', 3], ['3-4', 4]])
  await jump(a, '1-4'); assert.equal(a.mazeState.seed, 4, 'dark again')

  // Someone who leaves is forgotten.
  const real = Date.now; Date.now = () => real() + 60000
  await step(a, 30); Date.now = real
  assert.equal(a.mazeState.here + a.mazeState.elsewhere, 0)
  // Bad seeds are ignored by the server.
  handlers[SERVER].seedMazeAt({ seed: 9 }, { from: '0xcc' }); handlers[SERVER].seedMazeAt({ seed: 1 }, undefined)
  assert.equal(a.mazeState.here + a.mazeState.elsewhere, 0)
  console.log('[SeedMazeSmoke] passed: in-place swaps, two-way gates, hidden players, fall rescue, UI, cistern water, one-orb puzzle, finish and retry')
}
main().catch(e => { console.error(e); process.exit(1) })
