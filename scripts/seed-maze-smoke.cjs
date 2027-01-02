// Headless test of the seed maze runtime (src/seedMaze): two clients and the relay server, each in its own engine.
const assert = require('assert'), path = require('path')
const root = path.resolve(__dirname, '..')
const esbuild = require(require.resolve('esbuild', { paths: [root] }))

const code = esbuild.buildSync({
  stdin: { resolveDir: root, loader: 'ts', contents: `
    export * as ecs from '@dcl/sdk/ecs'
    export { setupSeedMaze, seedReady } from './src/seedMaze/client'
    export { startSeedMazeServer } from './src/seedMaze/net'
    export { startBoardServer } from './src/seedMaze/boardServer'
    export * as board from './src/seedMaze/board'
    export { mazeState } from './src/seedMaze/state'
    export * as layout from './src/seedMaze/layout'
    export * as daily from './src/level/daily'
    export * as win from './src/level/winGate'
    export * as session from './src/level/session'
    export * as water from './src/client/water'
    export * as pads from './src/client/lilypads'
    export * as lap from './src/client/waterLap'
    export * as theme from './src/client/themeState'
    export * as render from './src/level/render'
    export * as mask from './src/client/screenMaskUi'
    export * as interact from './src/client/interact'
    export * as key from './src/level/keyOrb'
    export { info } from './src/level/state'
    export { setupSwim } from './src/client/swim'
    export { TOWER_UPDRAFT } from './src/client/towerUpdraft'
    export { setupUi } from './src/ui'` },
  bundle: true, write: false, platform: 'node', format: 'cjs', logLevel: 'error', external: ['~system/*', '@dcl/sdk/network', '@dcl/sdk/players'],
}).outputFiles[0].text

// The server's clock can be put forward: this test walks a maze in no time, which the leaderboard would not believe.
let ahead = 0
class ServerDate extends Date { static now() { return Date.now() + ahead } }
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
  new Function('module', 'exports', 'require', 'console', 'Date', code)(mod, mod.exports, n => {
    if (n === '@dcl/sdk/network') return { registerMessages: () => room }
    if (n === '@dcl/sdk/players') return { getPlayer: () => ({ userId: id.toUpperCase(), name: 'P' + id }) }
    if (n === '~system/RestrictedActions') return { movePlayerTo: async r => { moves.push(r.newRelativePosition); return {} }, triggerSceneEmote: async r => { emotes.push(r.src); return {} }, stopEmote: async () => { emotes.push('stop'); return {} }, triggerEmote: async () => ({}) }
    if (n.startsWith('~system/')) return new Proxy({}, { get: () => async () => ({}) })
    return require(n)
  }, { ...console, log() {} }, id === SERVER ? ServerDate : Date)
  return { ...mod.exports, moves, emotes, id }
}

const find0 = c => [...c.ecs.engine.getEntitiesWith(c.ecs.GltfContainer)].filter(([e, g]) => /\/props\/moss|maze-podium/.test(g.src) && c.ecs.Transform.get(e).parent && (() => { let y = 0; for (let t = c.ecs.Transform.getOrNull(e); t; t = t.parent ? c.ecs.Transform.getOrNull(t.parent) : null) y += t.position.y; return y < -1000 })()).length
async function main() {
  const boss = peer(SERVER), disk = new Map(), storage = { get: async k => disk.get(k) ?? null, set: async (k, v) => { disk.set(k, JSON.parse(JSON.stringify(v))); return true } }
  boss.startSeedMazeServer()
  const openBoard = async () => { boss.startBoardServer({ ...storage, getPlayer: (a, k) => storage.get(a + k), setPlayer: (a, k, v) => storage.set(a + k, v) }); for (let i = 0; i < 3; i++) { await boss.ecs.engine.update(1); await new Promise(r => setImmediate(r)) } }
  const a = peer('0xaa'), b = peer('0xbb'), L = a.layout
  const step = async (c, n = 1, dt = 0.05) => { for (let i = 0; i < n; i++) { await c.ecs.engine.update(dt); play(c, dt); if (c.loads) loaded(c, () => true) } }
  // The client's part: it moves what has a tween. gaps = how far a new tween starts from where the last one had got to.
  const play = (c, dt) => {
    const on = c.playing ??= new Map(), g = c.gaps ??= { koi: [], dragonfly: [], orb: [] }; c.frames = (c.frames ?? 0) + 1
    if (c.inSeed !== c.mazeState.seed) { c.inSeed = c.mazeState.seed; c.since = c.frames }
    for (const [e, tw] of c.ecs.engine.getEntitiesWith(c.ecs.Tween, c.ecs.Transform)) {
      const m = tw.mode.moveRotateScale ?? tw.mode.move; if (!m) continue
      const src = c.ecs.GltfContainer.getOrNull(e)?.src ?? '', kind = /koi|dragonfly/.exec(src)?.[0] ?? (tw.mode.move && c.ecs.MeshRenderer.has(e) ? 'orb' : ''); if (!kind) continue
      const p0 = m.positionStart ?? m.start, p1 = m.positionEnd ?? m.end, old = on.get(e); let now = old
      const key = JSON.stringify(tw)
      if (old?.key !== key || c.frames - old.seen !== 1) { now = { key, age: 0 }; on.set(e, now); if (old && c.frames - old.seen === 1) { const u = Math.min(1, (old.age + dt) / old.total), d = Math.hypot(...['x', 'y', 'z'].map(k => old.p0[k] + (old.p1[k] - old.p0[k]) * u - p0[k])); if (kind === 'orb' || d < 12) { g[kind].push(d) } } }
      else now.age += dt
      Object.assign(now, { p0, p1, total: tw.duration / 1000, seen: c.frames }); assert(now.total > 0 && [p0, p1].every(p => ['x', 'y', 'z'].every(k => Number.isFinite(p[k]))), kind + ' tween')
      const u = Math.min(1, now.age / now.total), t = c.ecs.Transform.getMutable(e); t.position = { x: p0.x + (p1.x - p0.x) * u, y: p0.y + (p1.y - p0.y) * u, z: p0.z + (p1.z - p0.z) * u }; if (m.scaleEnd) t.scale = { ...m.scaleEnd }
      if (kind === 'koi' && c.fishOver !== undefined && c.frames - c.since > 60) c.fishOver = Math.max(c.fishOver, t.position.y - Math.max(c.water.getWaterLevel(), ...L.poolsFor(c.mazeState.seed).filter(q => Math.abs(q.x - t.position.x) < q.sx / 2 && Math.abs(q.z - t.position.z) < q.sz / 2).map(q => q.y)))
    }
  }
  const put = (c, x, y, z) => c.ecs.Transform.createOrReplace(c.ecs.engine.PlayerEntity, { position: { x, y, z } })
  const gate = id => L.GATES.find(g => g.id === id)
  const at = id => { const g = gate(id); return [g.x, g.y + L.PAD_TOP, g.z] }
  const start = c => put(c, L.SPAWN.x, L.SPAWN.y, L.SPAWN.z)
  const stand = async (c, id) => { const [x, y, z] = at(id); put(c, x, y, z); await step(c, 2) }
  const jump = async (c, id) => { await stand(c, id); const g = gate(id), s = c.mazeState.seed; if (c.loads && g.seeds.includes(s)) await until(c, () => c.seedReady(L.otherSeed(g, s)), 'the level behind ' + id); const [x, y, z] = at(id); put(c, x, y + 0.9, z); await step(c, 4) }
  const until = async (c, ok, what, n = 400) => { for (let i = 0; i < n; i++) { if (ok()) return; await step(c, 1) } assert.fail('waited for: ' + what) }
  const where = (c, e) => { let p = { x: 0, y: 0, z: 0 }, k = 1; for (let t = c.ecs.Transform.getOrNull(e); t; t = t.parent ? c.ecs.Transform.getOrNull(t.parent) : null) { p = { x: p.x + t.position.x, y: p.y + t.position.y, z: p.z + t.position.z }; k *= t.scale.x } return { ...p, k } }
  const T = a.ecs.Transform, find = (c, ...parts) => [...c.ecs.engine.getEntitiesWith(...parts)]
  const visible = c => [...c.ecs.engine.getEntitiesWith(c.ecs.AvatarModifierArea)].map(([, v]) => v.excludeIds)[0]
  const tiles = c => [...c.ecs.engine.getEntitiesWith(c.ecs.GltfContainer, c.ecs.Transform)].filter(([, g]) => !/\/d20-|key-orb|maze-podium|\/water-|\/Lily|\/props\//.test(g.src))
  const worldY = (c, e) => { let y = 0; for (let t = c.ecs.Transform.getOrNull(e); t; t = t.parent ? c.ecs.Transform.getOrNull(t.parent) : null) y += t.position.y; return y }
  const shown = c => tiles(c).filter(([e]) => worldY(c, e) > 0).length
  const loaded = (c, ok) => { for (const [e] of tiles(c)) if (ok(e) && !c.ecs.GltfContainerLoadingState.has(e)) c.ecs.GltfContainerLoadingState.createOrReplace(e, { currentState: c.ecs.LoadingState.FINISHED, nodePaths: [],meshNames: [],materialNames: [], skinNames: [], animationNames: [] }) }

  for (const c of [a, b]) {
    if (c === a) { c.setupUi(); await step(c, 2) }
    // From the scene's own spawn point the player is brought to the maze, once.
    c.water.setupWater(); c.lap.setupWaterLap(); c.pads.setupLilypads(); c.setupSeedMaze(); put(c, 736, 249.5, 736); await step(c, 3)
    assert.equal(c.moves.length, 1); assert.equal(c.moves[0].x, L.SPAWN.x); c.moves.length = 0
    start(c); await step(c, 30); assert.equal(c.moves.length, 0)
    for (const [e, l] of c.ecs.engine.getEntitiesWith(c.ecs.AssetLoad)) for (const asset of l.assets) c.ecs.AssetLoadLoadingState.addValue(e, { currentState: c.ecs.LoadingState.FINISHED, asset, timestamp: 1 })
  }
  // S1 loads first: a gate to a seed that is still loading stays shut.
  loaded(a, e => worldY(a, e) > 0); await step(a, 40)
  await step(a, 20); assert(tiles(a).length < L.partsFor(1).length + 5, 'far from a gate only S1 is there (and at most four models being preloaded)')
  await jump(a, '1-2'); assert.equal(a.mazeState.seed, 1, 'S2 is not built yet'); await step(a, 120); assert(tiles(a).length > L.partsFor(1).length + 50, 'S2 is being built'); assert.equal(a.mazeState.seed, 1, 'S2 is not loaded yet')
  a.loads = b.loads = true; a.fishOver = -9
  // Away from every gate the other levels are taken out again.
  const quiet = (() => { let best = null; for (const s of [1]) { const f = L.partsFor(s); for (const p of f) { const d = Math.min(...L.GATES.filter(g => g.seeds.includes(s)).map(g => Math.hypot(g.x - p.x, g.z - p.z))); if (!best || d > best.d) best = { ...p, d } } } return best })()
  put(a, quiet.x, quiet.y + 60, quiet.z); await step(a, 200); console.log('farthest from a gate in S1:', quiet.d.toFixed(0), 'm')
  if (quiet.d > 90) { assert(tiles(a).length < L.partsFor(1).length + 5, 'left behind: taken out'); assert.equal(find0(a), 0, 'nothing of another level is left') }
  { // Hit before the level behind it stands: it opens by itself as soon as it can, also when the player has landed again.
    const [x, y, z] = at('1-2'); put(a, x, y, z); await step(a, 2); put(a, x, y + 0.9, z); await step(a, 2); assert.equal(a.mazeState.seed, 1); put(a, x + 2, y, z); await until(a, () => a.mazeState.seed === 2, 'the gate to open late'); await step(a, 20); assert.equal(a.mazeState.seed, 2)
    // A dash right through between two frames counts as well.
    put(a, x - 5, y, z); await step(a, 2); put(a, x - 5, y + 1, z); await step(a, 2); assert.equal(a.mazeState.seed, 2); put(a, x + 2.8, y + 1, z); await step(a, 1); assert.equal(a.mazeState.seed, 1, 'a fast pass'); put(a, x + 5, y, z); await step(a, 2); assert.equal(a.mazeState.seed, 1) }
  { // Ripples when landing in the middle of a lily pad, and on its rim; not in the water beside it.
    // Its splash sound comes with the rings.
    const rings = () => JSON.stringify(find(a, a.ecs.AudioSource).filter(([, v]) => v.audioClipUrl.includes('lilypad-land')).map(([, v]) => v))
    const pads = a.pads.landingPads(), alone = pads.find(p => pads.every(o => o === p || Math.hypot(o.x - p.x, o.z - p.z) > o.r + p.r + 3)) ?? pads[0]
    const edge = [0, 1, 2, 3, 4, 5, 6, 7].map(i => i * Math.PI / 4).find(w => pads.every(o => o === alone || Math.hypot(o.x - alone.x - Math.sin(w) * (alone.r + 1.5), o.z - alone.z - Math.cos(w) * (alone.r + 1.5)) > o.r + 1))
    for (const [off, drop, want] of [[-alone.r, 0, true], [-0.2, 0, true], [0.3, 0.2, true], [1.5, 0.2, false]]) {
      const x = alone.x + Math.sin(edge) * (alone.r + off), z = alone.z + Math.cos(edge) * (alone.r + off), y = alone.y - drop
      put(a, x, y + 30, z); await step(a, 60); const before = rings()
      for (let h = 1.5; h > 0; h -= 0.3) { put(a, x, y + h, z); await step(a, 1) } put(a, x, y, z); await step(a, 2); put(a, x, y, z); await step(a, 3)
      assert.equal(rings() !== before, want, 'ripples ' + off + ' m from the rim of a pad') } }
  start(a)
  await step(a, 120); await step(b, 120); await step(a, 2)
  assert.deepEqual(visible(a), ['0xaa', '0xbb'], 'same seed: both visible')
  assert.equal(a.mazeState.here, 1)
  assert.equal(a.info.status, 'built'); assert.equal(a.session.getSpawnTeleportSerial(), 1, 'the run started once'); assert.equal(a.daily.getTimerState(), 'running', 'the timer starts on the first move')
  assert(tiles(a).every(([, g]) => g.visibleMeshesCollisionMask === 0) && tiles(a).filter(([e, g]) => worldY(a, e) > 0 && g.invisibleMeshesCollisionMask === 3).length === L.partsFor(1).filter(p => p.solid).length, 'every solid part has its collider')
  assert(tiles(a).every(([, g]) => g.visibleMeshesCollisionMask === 0), 'every tile is solid')
  const floors = s => L.partsFor(s).length
  assert.equal(shown(a), floors(1), 'only S1 and its gates are in the world')

  // Lesson 1, in S1 alone: the orb ahead of the start, its bowl beyond it. Nothing else is above the water.
  const orbsOf = c => find(c, c.ecs.MeshRenderer, c.ecs.Transform).filter(([, m, t]) => m.mesh?.$case === 'sphere' && Math.abs(t.scale.x - 0.8) < 0.01).map(([e]) => e)
  const orbs = orbsOf(a); assert.equal(orbs.length, 5)
  const level = () => a.water.getWaterLevel()
  /** Beams that can be seen in the seed that is showing: 'x,z' of each. */
  const U = a.TOWER_UPDRAFT, isLift = t => [1, U.small.width].some(k => t.scale.x === U.innerWidth * k || t.scale.x === U.outerWidth * k)
  const beams = () => [...new Set(find(a, a.ecs.Billboard, T).filter(([, , t]) => !isLift(t)).map(([e]) => where(a, e)).filter(p => p.y > 0 && p.k > 0).map(p => [p.x, p.z].map(Math.round).join()))].sort()
  const spot = (...ps) => ps.map(p => [p.x, p.z].map(Math.round).join()).sort()
  const pressF = async (c = a) => { const o = c.interact.getInteract(); assert(o, 'F has something to do'); assert.equal(o.label, 'Drop'); o.action(); o.onRelease(); await step(c, 2) }
  const take = async (c, i) => { const o = L.ORBS[i]; put(c, o.x + 1, o.y, o.z); await step(c, 20); assert(c.mazeState.carrying, 'walking over orb ' + (i + 1) + ' picks it up') }
  const seat = async (c, i) => { const w = L.BOWLS[i]; put(c, w.x + 6, w.y - 1, w.z); await step(c, 4); ahead += 60000; const was = c.water.getWaterLevel(); await pressF(c); assert(!c.mazeState.carrying); await until(c, () => c.water.isWaterDraining() || c.water.getWaterLevel() !== was, 'orb ' + (i + 1) + ' in its bowl'); await step(c, 6) }
  const drained = async (c, i) => { await step(c, 400); assert(Math.abs(c.water.getWaterLevel() - L.WATERS[i]) < 0.01, 'water level ' + i) }
  for (const c of [a, b]) assert.equal(c.water.getWaterLevel(), L.WATERS[0], 'the water starts high')
  assert.deepEqual(beams(), spot(L.ORBS[0]), 'only the orb has a beam')
  // No leaderboard server yet: the panel says so. Then it wakes up, in the middle of the run.
  const words = () => [...a.ecs.engine.getEntitiesWith(a.ecs.UiText)].map(([, t]) => t.value)
  a.daily.toggleDailyLeaderboard(); await step(a, 2); assert(words().some(t => t.startsWith('Connecting')) && words().includes('No times recorded yet')); a.daily.closeDailyLeaderboard()
  await openBoard(); await step(a, 80)
  await take(a, 0); assert.equal(a.key.getHeldKeyColor(), 'magenta'); assert.deepEqual(beams(), [])
  await seat(a, 0); assert(a.water.isWaterDraining(), 'the water goes down')
  assert.equal(a.board.boardNote(), 'Level 1 complete'); assert(words().includes(a.board.boardNote()), 'the message is on screen')
  await drained(a, 1); assert(Math.abs(where(a, orbs[0]).x - L.BOWLS[0].x) < 0.01 && Math.abs(where(a, orbs[0]).y - L.BOWLS[0].y + 1.2) < 0.01, 'orb 1 stays in its bowl')
  await take(b, 0); await seat(b, 0); await drained(b, 1)
  // Lesson 2: bowl 2 is there, its orb is not.
  assert.deepEqual(beams(), [], 'orb 2 is in another seed')

  await jump(a, '1-2')
  assert.equal(a.mazeState.seed, 2); assert.equal(level(), L.WATERS[1], 'the water is the same in S2')
  assert.equal(shown(a), floors(2), 'only S2 and its gates are in the world')
  assert.equal(a.moves.length, 0, 'the swap never moves the player')
  assert.deepEqual(beams(), spot(L.ORBS[1]), 'in S2 only the orb has a beam')
  await step(b, 2)
  assert.deepEqual(visible(a), ['0xaa'], 'A no longer sees B'); assert.deepEqual(visible(b), ['0xbb'], 'B no longer sees A')
  assert.equal(b.mazeState.elsewhere, 1)

  await step(a, 40)
  assert.equal(a.mazeState.seed, 2, 'staying in the air does not swap twice')
  await jump(b, '1-2')
  assert.deepEqual(visible(b), ['0xbb', '0xaa'], 'together again in S2'); assert.deepEqual(visible(a), ['0xaa', '0xbb'])
  await jump(a, '1-2')
  assert.equal(a.mazeState.seed, 1, 'two-way')

  // A gate that is not part of the current seed.
  await jump(a, '3-4'); assert.equal(a.mazeState.seed, 1, 'S1 has no 3-4 gate')
  const go = async route => { for (const [id, s] of route) { await jump(a, id); assert.equal(a.mazeState.seed, s, 'after ' + id) } }
  // Orb 2 lies in S2: standing on its spot in S1 finds nothing.
  const O = L.ORBS[1], orb = orbs[1]
  put(a, O.x, O.y, O.z); await step(a, 20); assert(!a.mazeState.carrying, 'no orb in S1'); assert(where(a, orb).y < 0, 'the orb is hidden with its seed')
  await go([['1-2', 2]]); assert(Math.abs(where(a, orb).y - O.y - 0.4) < 0.01, 'the orb lies on its deck')
  await take(a, 1); assert(a.key.isCarryingKey()); assert.equal(a.key.getHeldKeyColor(), 'cyan'); assert.deepEqual(beams(), [])
  const hand = T.get(orb).parent; assert(a.ecs.AvatarAttach.has(hand), 'held over the head')
  // Put down and left behind: it stays in this seed.
  await pressF(); assert(!a.mazeState.carrying); assert(Math.abs(where(a, orb).x - O.x - 1) < 0.01)
  await step(a, 20); assert(!a.mazeState.carrying, 'not picked up again at once')
  put(a, O.x + 9, O.y, O.z); await step(a, 2); await take(a, 1)
  // Carried through gates; a drop in the air waits for the ground; drowning and falling keep it.
  await go([['1-2', 1]]); assert(a.mazeState.carrying && T.get(orb).parent === hand, 'a swap does not touch the carried orb'); assert.deepEqual(beams(), [])
  { const [x, y, z] = at('1-2'); await step(a, 2); put(a, x + 12, y + 3, z); await step(a, 1); await pressF(); assert(!a.mazeState.carrying, 'let go in the air'); await step(a, 60); assert(Math.abs(where(a, orb).y - gate('1-2').y - 0.43) < 0.1, 'it falls to the deck'); const o = where(a, orb); put(a, o.x + 9, y, o.z); await step(a, 2)
    await go([['1-2', 2]]); assert(where(a, orb).y < 0, 'left in S1'); await go([['1-2', 1]]); put(a, o.x + 9, y, o.z); await step(a, 2); put(a, o.x, o.y - 0.4, o.z); await step(a, 20); assert(a.mazeState.carrying, 'picked up where it came to rest') }
  { // A second hit cuts the first sound off and starts it anew.
    const on = () => find(a, a.ecs.AudioSource).filter(([, s]) => s.audioClipUrl.includes('d20-trigger') && s.playing).map(([e]) => e)
    await jump(a, '1-2'); const one = on(); assert.equal(one.length, 1); await jump(a, '1-2'); const two = on(); assert.equal(two.length, 1); assert.notEqual(one[0], two[0]) }
  await stand(a, '1-2'); await step(a, 30); a.session.teleportPlayerToSpawn(); await step(a, 40); assert(a.mazeState.carrying, 'kept after drowning'); assert(a.emotes.slice(-1)[0].includes('key_hold'), 'holds it up again'); a.moves.length = 0
  // Charging fills the bar and leaves movement alone; letting go throws; the sea gives the orb back.
  { const o = L.ORBS[1], lim = () => a.ecs.InputModifier.getOrNull(a.ecs.engine.PlayerEntity)?.mode.standard, now = Date.now
    const hold = async ms => { a.interact.getInteract().action(); await step(a, 1); assert(a.key.isKeyCharging() && !lim(), 'charging does not slow the player'); const t = now(); Date.now = () => now() + ms; await step(a, 1); return t }
    await go([['1-2', 2]]); put(a, o.x, o.y, o.z); await step(a, 3)
    let rel = a.interact.getInteract().onRelease; await hold(800); assert(a.key.getKeyChargeFraction() > 0.3); rel(); Date.now = now; await step(a, 2)
    assert(!a.mazeState.carrying && !a.key.isKeyCharging() && !lim()?.disableRun, 'thrown')
    const d = where(a, orb); assert(d.z - o.z > 1, 'it flies ahead'); put(a, o.x, o.y, o.z + 200); await until(a, () => { const t = T.get(orb); return t.scale.x > 0 && beams().length === 1 }, 'the orb to lie still or come back'); await step(a, 5)
    const r = where(a, orb); assert(r.y > a.water.getWaterLevel(), 'never lost in the water'); put(a, r.x, r.y, r.z); await step(a, 20); assert(a.mazeState.carrying)
    rel = a.interact.getInteract().onRelease; await hold(9000); await step(a, 2); assert(a.mazeState.carrying && a.key.isKeyCharging() && a.key.getKeyChargeFraction() === 1, 'held long: still in the hands, at full power'); rel(); Date.now = now; await step(a, 2)
    assert(!a.mazeState.carrying && !a.key.isKeyBurnoutFlash() && !lim(), 'thrown on release')
    await step(a, 60); const q = where(a, orb); put(a, q.x + 9, q.y, q.z); await step(a, 2); put(a, q.x, q.y, q.z); await step(a, 20); assert(a.mazeState.carrying); await go([['1-2', 1]]) }
  // The wrong bowl does not take it.
  put(a, L.BOWLS[0].x + 6, L.BOWLS[0].y - 1, L.BOWLS[0].z); await step(a, 4); await pressF(); await step(a, 15); assert.equal(level(), L.WATERS[1], 'orb 2 in bowl 1 does nothing')
  put(a, L.BOWLS[0].x + 10, L.BOWLS[0].y - 1, L.BOWLS[0].z); await step(a, 2); put(a, L.BOWLS[0].x + 6, L.BOWLS[0].y - 1, L.BOWLS[0].z); await step(a, 20); assert(a.mazeState.carrying)
  await seat(a, 1); assert.equal(a.emotes.slice(-1)[0], 'stop'); await drained(a, 2); assert.equal(b.water.getWaterLevel(), L.WATERS[1], 'each player has their own water')
  put(a, L.BOWLS[1].x, L.BOWLS[1].y - 1.6, L.BOWLS[1].z); await step(a, 20); assert(!a.mazeState.carrying, 'the orb stays in the bowl')
  // Lesson 3. The light is not there yet.
  assert.deepEqual(beams(), [])
  put(a, L.LIGHT.x, L.LIGHT.y + L.PAD_TOP, L.LIGHT.z); await step(a, 2); assert(!a.win.isWinModalOpen(), 'no finish before the last orb')
  await go([['1-3', 3], ['3-4', 4]]); await take(a, 2); assert.equal(a.key.getHeldKeyColor(), 'violet')
  await go([['2-4', 2], ['2-3', 3], ['1-3', 1]]); await seat(a, 2); await drained(a, 3)
  // Lesson 4: the low gate leads straight to the last orb and back.
  assert.deepEqual(beams(), []); put(a, L.LIGHT.x, L.LIGHT.y + L.PAD_TOP, L.LIGHT.z); await step(a, 2); assert(!a.win.isWinModalOpen(), 'no finish before orb 4')
  await go([['1-4', 4]]); assert.deepEqual(beams(), spot(L.ORBS[3])); await take(a, 3); assert.equal(a.key.getHeldKeyColor(), 'green'); await go([['1-4', 1]]); await seat(a, 3); await drained(a, 4)
  // Lesson 5: the last orb lies far down in S3.
  assert.deepEqual(beams(), []); put(a, L.LIGHT.x, L.LIGHT.y + L.PAD_TOP, L.LIGHT.z); await step(a, 2); assert(!a.win.isWinModalOpen(), 'no finish before orb 5')
  await go([['1-3', 3]]); assert.deepEqual(beams(), spot(L.ORBS[4])); await take(a, 4); assert.equal(a.key.getHeldKeyColor(), 'yellow'); await go([['1-3', 1]]); await seat(a, 4); await drained(a, 5)
  { // Gulls far away are moved by the engine, each tween from where the last one has got to; near ones by the scene.
    await step(a, 40)
    const last = new Map(), dt = 0.05; let set = 0, worst = 0, near = 0
    for (let i = 0; i < 240; i++) {
      await step(a, 1, dt)
      const me = T.get(a.ecs.engine.PlayerEntity).position
      for (const [e, g] of find(a, a.ecs.GltfContainer)) {
        if (!g.src.includes('seagull')) continue
        const tw = a.ecs.Tween.getOrNull(e), old = last.get(e)
        if (!tw) { last.delete(e); continue }
        const m = tw.mode.moveRotateScale, p = m.positionStart, key = JSON.stringify(m)
        if (old && old.key === key) { old.age += dt; continue }
        set++; if (Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z) < 30) near++
        for (const v of [m.positionStart, m.positionEnd, m.rotationStart, m.rotationEnd, m.scaleEnd]) for (const k in v) assert(Number.isFinite(v[k]))
        if (old && !old.underway) { const u = Math.min(1, (old.age + dt) / old.total); worst = Math.max(worst, Math.hypot(...['x', 'y', 'z'].map(k => old.m.positionStart[k] + (old.m.positionEnd[k] - old.m.positionStart[k]) * u - p[k]))) }
        last.set(e, { key, m, underway: i === 0, age: 0, total: tw.duration / 1000 })
      }
    }
    { const sum = k => { const l = a.gaps[k]; return k + ' ' + l.length + ' (' + Math.max(0, ...l).toFixed(3) + ' m)' }; console.log('tweens so far, and the largest gap between two:', ['koi', 'dragonfly', 'orb'].map(sum).join(', '), 'in', a.frames, 'frames; koi above the water at most', a.fishOver.toFixed(2), 'm')
      for (const k of ['koi', 'dragonfly']) { assert(a.gaps[k].length > 20, k + ' tweens'); assert(Math.max(...a.gaps[k]) < 0.2, k + ' jumps') } assert(a.gaps.orb.length > 5); assert(Math.max(...a.gaps.orb) < 0.15, 'orb jumps'); assert(a.fishOver < 0.1, 'koi out of the water') }
    console.log('gull tweens:', set, 'largest gap between two', worst.toFixed(3), 'm, started within 30 m:', near); assert(set > 50); assert(worst < 0.05); assert.equal(near, 0) }
  // Updrafts: one light in each dry tower of the seed that is showing, never above its roof, and it pushes you up.
  const force = () => a.ecs.PhysicsCombinedForce.getOrNull(a.ecs.engine.PlayerEntity)?.vector?.y ?? 0
  const lights = () => find(a, a.ecs.Billboard, T).filter(([, , t]) => isLift(t)).map(([e, , t]) => ({ ...where(a, e), h: t.scale.y })).filter(p => p.y > 0)
  let lifted = 0, huts = 0
  for (const [id, s] of [['1-2', 2], ['2-3', 3], ['3-4', 4], ['1-4', 1]]) {
    await go([[id, s]]); await step(a, 15); const want = L.liftsFor(s); assert.deepEqual([...new Set(lights().map(p => [p.x, p.z].map(Math.round).join()))].sort(), spot(...want), 'lights of S' + s)
    for (const p of lights()) { const w = want.find(w => Math.hypot(w.x - p.x, w.z - p.z) < 1); assert(p.y + p.h / 2 < w.deck + w.height, 'the light ends below the roof') }
    for (const w of want) { put(a, w.x + 3, w.deck + 1, w.z); await step(a, 2); assert(force() > 10, 'lifted in S' + s); put(a, w.x + 3, w.deck + w.height + 1, w.z); await step(a, 2); assert.equal(force(), 0, 'let go above the roof'); lifted++
      if (w.small) { huts++; put(a, w.x + 8, w.deck + 1, w.z); await step(a, 2); assert.equal(force(), 0, 'you can walk around the light in a hut') } }
    await stand(a, id); await step(a, 2)
  }
  assert(lifted > 3); assert.equal(huts, 8); assert.deepEqual(beams(), spot(L.LIGHT), 'all orbs are home: only the exit has a beacon')
  { // The exit is a white d20 with a white beacon, near the top of the sky.
    const near = (e, r) => { const p = where(a, e); return Math.hypot(p.x - L.LIGHT.x, p.z - L.LIGHT.z) < r && p.y > 0 && p.k > 0 }
    const d20 = find(a, a.ecs.GltfContainer, a.ecs.GltfNodeModifiers).filter(([e, g]) => g.src.includes('/d20-') && near(e, 1)).map(([, , m]) => m.modifiers[0].material.material.pbr.albedoColor)
    const light = find(a, a.ecs.Billboard, a.ecs.Material).filter(([e]) => near(e, 1)).map(([, , m]) => m.material.pbr.albedoColor)
    assert.equal(d20.length, 2); assert.equal(light.length, 2); for (const c of d20.concat(light)) assert(c.r === 1 && c.g === 1 && c.b === 1, 'white') }

  // Fall rescue: back onto the pad, low enough not to fire the gate.
  await stand(a, '1-2'); await step(a, 30); await go([['1-2', 2], ['1-2', 1]])
  const [gx, gy, gz] = at('1-2')
  put(a, gx + 32, L.fallY(1) - 1, gz); await step(a, 2)
  assert.equal(a.moves.length, 1)
  const m = a.moves[0]
  assert.equal(m.x, gx); assert(m.y >= gy && m.y < gy + 0.3)
  put(a, m.x, m.y, m.z); await step(a, 10); assert.equal(a.mazeState.seed, 1, 'rescue does not swap')

  // The original UI: leaderboard, finish, retry.
  const texts = () => [...a.ecs.engine.getEntitiesWith(a.ecs.UiText)].map(([, t]) => t.value)
  const sleep = async s => { for (let i = 0; i < s * 20; i++) { await new Promise(r => setTimeout(r, 50)); await step(a, 1) } }
  await sleep(2.5)
  assert(!a.mask.isScreenMaskActive(), 'the loading mask has lifted')
  assert(!texts().some(t => /^Seed \d|other players/.test(t)), 'no seed line (Luke)'); assert(texts().includes('<b>4</b>'), 'hotbar is drawn')
  a.daily.toggleDailyLeaderboard(); await step(a, 2)
  for (const t of ['LEADERBOARD', 'MAZE 1', 'Depth', '1 of 5', 'P0xaa']) assert(texts().includes(t), t)
  a.daily.closeDailyLeaderboard()
  // Every seed has its own water, plants and lily pads; what hangs in a seed moves with it.
  const shownSrc = re => [...a.ecs.engine.getEntitiesWith(a.ecs.GltfContainer, a.ecs.Transform)].filter(([e, g, t]) => re.test(g.src) && worldY(a, e) > 0 && t.scale.x > 0).map(([, g]) => g.src)
  const counts = []
  let curved = 0, farCurves = 0, most = 0
  const look = async (theme, suffix) => {
    await step(a, 130); assert.equal(a.theme.getTheme(), theme)
    const moss = shownSrc(/\/props\/moss/), pads = shownSrc(/\/Lily/)
    assert.equal(moss.length, L.plantsFor(a.mazeState.seed).length, 'plants of S' + a.mazeState.seed); assert(pads.length > 50, 'lily pads')
    for (const s of moss.concat(pads)) assert(suffix ? s.endsWith(suffix + '.glb') : !/-(gold|mint|lime)\.glb$/.test(s), theme + ' has ' + s)
    // The daily podium under every d20 of this level, painted with this level's gradient at its own height.
    const podiums = find(a, a.ecs.GltfContainer, a.ecs.GltfNodeModifiers).filter(([e, g]) => g.src.includes('maze-podium') && worldY(a, e) > 0)
    assert.equal(podiums.length, L.GATES.filter(g => g.seeds.includes(a.mazeState.seed)).length + (a.mazeState.seed === 1 ? 1 : 0), 'podiums')
    for (const [e, , m] of podiums) { const t = m.modifiers[0].material.material.pbr.texture.tex.texture; assert(t.src.endsWith('-' + theme + '.png'), theme + ' podium has ' + t.src); assert(Math.abs(t.offset.y - worldY(a, e) / 280) < 0.01, 'podium height') }
    { // Cistern water has the colour of its level from the start.
      const q = L.poolsFor(a.mazeState.seed)[0], top = find(a, a.ecs.MeshRenderer, a.ecs.Material, T).find(([e, , , t]) => { const p = where(a, e); return t.parent && t.scale.x === q.sx && Math.abs(p.x - q.x) + Math.abs(p.z - q.z) + Math.abs(p.y - q.y) < 0.01 }), want = a.theme.themeWater(), got = top[2].material.pbr.albedoColor
      if (want) for (const k of ['r', 'g', 'b']) assert(Math.abs(want[k] - got[k]) < 0.01, 'cistern water of ' + theme) }
    { // Short walls: the model ends where its name says, which is under the lowest sea.
      let short = 0
      for (const [e, g] of tiles(a)) { const cut = /-cut(\d+)\.glb$/.exec(g.src); if (!cut) continue; short++
        const glb = require('fs').readFileSync(path.join(root, g.src)), doc = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12))), low = doc.accessors[doc.meshes[doc.nodes.find(n => n.name === 'body').mesh].primitives[0].attributes.POSITION].min[1]
        assert(Math.abs(low + +cut[1]) < 0.01); if (worldY(a, e) > 0) assert(worldY(a, e) + low * T.get(e).scale.y < Math.min(...L.WATERS) - 5, 'a wall ends above the lowest sea') }
      assert(short > 50, 'short walls: ' + short) }
    // Nothing of a level is hidden by making it tiny.
    for (const [e] of tiles(a).concat(podiums)) assert(T.get(e).scale.x > 0.5)
    assert(shownSrc(/koi/i).length > 0, 'koi in S' + a.mazeState.seed); assert(shownSrc(/gull/i).length > 0, 'gulls in S' + a.mazeState.seed)
    // Ripples lie on the water, along the edges of this level.
    const ripples = find(a, a.ecs.MeshRenderer, a.ecs.Material, T).filter(([, , m, t]) => /water-lap/.test(JSON.stringify(m)) && t.scale.x > 0)
    assert(ripples.length > 4, ripples.length + ' ripples in S' + a.mazeState.seed)
    for (const [e] of ripples) assert(Math.abs(worldY(a, e) - a.water.getWaterLevel()) < 0.3, 'ripple at ' + worldY(a, e))
    // They are still strips: only the picture slides, and the Explorer does that. All pictures are in step.
    const curves = ripples.filter(([, , m]) => /water-lap-round/.test(JSON.stringify(m))), strips = ripples.filter(r => !curves.includes(r)), pictures = () => curves.map(([e]) => JSON.stringify(a.ecs.Material.get(e)))
    const slides = strips.map(([e]) => a.ecs.Tween.get(e).mode.textureMove); assert(slides.every(s => s && s.end.y < s.start.y), 'the picture slides outwards')
    assert(ripples.length <= 260, ripples.length + ' ripple strips'); const before = JSON.stringify(ripples.map(r => r[3])), drawn = pictures()
    await step(a, 10); if (curves.length) assert.notDeepEqual(pictures(), drawn, 'the curves play'); curved += curves.length
    { // Corners far away are the same curves, with no square in their place, so nothing changes shape as you come closer.
      const me = T.get(a.ecs.engine.PlayerEntity).position, corner = ([e]) => { const t = T.get(e), q = t.rotation, yaw = 2 * Math.atan2(Math.hypot(q.y, q.z), Math.hypot(q.x, q.w)); return { x: t.position.x, z: t.position.z, s: t.scale.x, sq: Math.abs(t.scale.x - t.scale.y) < 1e-6, yaw } }
      const cs = curves.map(corner); farCurves += cs.filter(c => Math.hypot(c.x - me.x, c.z - me.z) > 50).length; most = Math.max(most, cs.length)
      for (const s of strips.map(corner)) assert(!s.sq || !cs.some(c => Math.hypot(c.x - s.x, c.z - s.z) < 0.8), 'a square under a curve') }
    assert.equal(JSON.stringify(ripples.map(([e]) => T.get(e))), before, 'ripple strips stay where they are')
    counts.push(ripples.length)
    // A model preloaded with AssetLoad and recoloured with GltfNodeModifiers breaks the Explorer's clean-up on reload.
    for (const [, l] of a.ecs.engine.getEntitiesWith(a.ecs.AssetLoad)) assert(!l.assets.some(s => /\.glb$/.test(s)), 'preloaded model')
  }
  await look('default', ''); await jump(a, '1-2'); await look('sunset', '-mint'); await jump(a, '2-3'); await look('neon', '-gold'); await jump(a, '3-4'); await look('blue', '-lime'); await jump(a, '3-4'); await jump(a, '1-3'); await look('default', '')
  console.log('ripple strips around the gates:', counts.join(', '), '- curved corners:', curved, 'far:', farCurves, 'most at once:', most); assert(curved > 5); assert(farCurves > 5)
  // Cistern water belongs to the seed that is showing.
  for (const s of [1, 2]) {
    if (a.mazeState.seed !== s) await jump(a, '1-2')
    for (const q of L.poolsFor(s)) assert(Math.abs(a.water.waterAt(q.x, q.z) - q.y) < 0.001, 'pool of S' + s)
  }
  await jump(a, '1-2'); assert.equal(a.mazeState.seed, 1)
  // Default movement on land, also after a swim; nothing is switched off.
  const speed = () => a.ecs.AvatarLocomotionSettings.get(a.ecs.engine.PlayerEntity), normal = { walkSpeed: 1.5, jogSpeed: 8, runSpeed: 10, jumpHeight: 1, runJumpHeight: 1.5, doubleJumpHeight: 2, glidingSpeed: 6, glidingFallingSpeed: 1, hardLandingCooldown: 0.75 }
  const same = () => Object.entries(normal).forEach(([k, v]) => assert.equal(speed()[k], v, k))
  await step(a, 30); same(); assert(!a.ecs.InputModifier.has(a.ecs.engine.PlayerEntity), 'no movement limit')
  { const q = L.poolsFor(1)[0]
    a.setupSwim(); put(a, q.x, q.y - 1.45, q.z); await step(a, 3); assert.equal(speed().runSpeed, 4, 'slower while swimming')
    await stand(a, '1-2'); await step(a, 20); same(); assert.equal(a.mazeState.seed, 1); assert(!a.ecs.InputModifier.has(a.ecs.engine.PlayerEntity), 'no limit after a swim') }
  // Every d20 in use has one colour per destination and a glow low enough to keep it.
  const glows = [...a.ecs.engine.getEntitiesWith(a.ecs.GltfNodeModifiers, a.ecs.GltfContainer)].filter(([, , g]) => g.src.includes('/d20-')).map(([, m]) => m.modifiers[0].material.material.pbr)
  { // The black lines of a podium stand out of its steps on every side; flush faces flicker.
    const glb = require('fs').readFileSync(path.join(root, 'assets/models/maze-podium.glb')), doc = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)))
    const [body, line] = ['body', 'outline'].map(n => doc.accessors[doc.meshes.find(m => m.name === n).primitives[0].attributes.POSITION])
    assert.deepEqual(body.max.map(v => +v.toFixed(2)), [8, L.PAD_TOP, 8].map(v => +v.toFixed(2))); for (const k of [0, 1, 2]) assert(line.max[k] - body.max[k] > 0.015); for (const k of [0, 2]) assert(body.min[k] - line.min[k] > 0.015) }
  assert(glows.length >= 6); assert(glows.every(m => m.emissiveIntensity <= 1 && m.emissiveColor.r === m.albedoColor.r))
  // Drowned: back on the last deck, same seed.
  a.moves.length = 0; await step(a, 30); a.session.teleportPlayerToSpawn(); assert.equal(a.moves.length, 1); assert(a.moves[0].y > L.fallY(1))
  // The white light ends the run; the time goes to this maze's board.
  assert.equal(a.board.boardRows().rows[0].depth, '5 of 5'); ahead += 60000
  put(a, L.LIGHT.x, L.LIGHT.y + L.PAD_TOP, L.LIGHT.z); await step(a, 3)
  assert(texts().includes('You are 1st')); { const [top] = a.board.boardRows().rows; assert(top.mine && top.depth === 'Finished'); assert.equal(top.ms, a.daily.getLastRunMs(), 'the win screen shows the time of the board'); assert.equal(a.daily.getBestMs(), top.ms) }
  assert(a.win.isWinModalOpen()); assert(texts().includes('MAZE 1 COMPLETE!')); assert(texts().includes('Retry Maze 1?'))
  assert.equal(a.daily.getTimerState(), 'finished'); assert.equal(a.daily.getDailyLeaderboardEntries().length, 1)
  await jump(a, '1-3'); assert.equal(a.mazeState.seed, 3)
  a.moves.length = 0; a.mask.requestMaskedReset('win'); await sleep(0.8)
  assert.equal(a.mazeState.seed, 1, 'retry starts in S1'); assert.equal(a.moves.length, 1); assert.equal(a.moves[0].x, L.SPAWN.x); assert(!a.win.isWinModalOpen())
  start(a); await sleep(3.5)
  assert.equal(a.daily.getTimerState(), 'armed', 'a new run is ready'); assert(!a.mask.isScreenMaskActive(), 'the mask lifts after a retry')
  assert.equal(a.session.getSpawnTeleportSerial(), 2)

  // A retry fills the water again and puts every orb back.
  assert.equal(level(), L.WATERS[0], 'the water is high again'); assert.deepEqual(beams(), spot(L.ORBS[0]))
  L.ORBS.forEach((o, i) => { const s = T.get(orbs[i]); assert(Math.abs(s.position.x - o.x) < 0.01 && Math.abs(s.position.y - o.y - 0.4) < 0.01, 'orb ' + (i + 1) + ' is back') })
  await take(a, 0); await seat(a, 0); assert.equal(a.board.boardNote(), 'Level 1 complete'); await drained(a, 1)
  assert.equal(a.board.boardNote(), null, 'the message goes away'); assert.equal(a.board.boardRows().rows[0].depth, 'Finished', 'a worse run changes nothing')
  // Another player sees the same board, without having played.
  b.daily.toggleDailyLeaderboard(); await step(b, 2); { const { rows, saved } = b.board.boardRows(), top = rows[0]; assert(saved); assert.deepEqual([top.name, top.depth, top.mine], ['P0xaa', 'Finished', false]) } b.daily.closeDailyLeaderboard()
  // The server restarts during a run: the player is told that this run is not saved.
  await openBoard(); await go([['1-2', 2]]); await take(a, 1); await go([['1-2', 1]]); await seat(a, 1)
  assert.equal(a.board.boardNote(), 'Level 2 complete')

  // Someone who leaves is forgotten.
  const real = Date.now; Date.now = () => real() + 60000
  await step(a, 30); Date.now = real
  assert.equal(a.mazeState.here + a.mazeState.elsewhere, 0)
  // Bad seeds are ignored by the server.
  handlers[SERVER].seedMazeAt({ seed: 9 }, { from: '0xcc' }); handlers[SERVER].seedMazeAt({ seed: 1 }, undefined)
  assert.equal(a.mazeState.here + a.mazeState.elsewhere, 0)
  console.log('[SeedMazeSmoke] passed: in-place swaps, two-way gates, hidden players, fall rescue, UI, cistern water, colours, podiums and wildlife per seed, five orbs that lower the water, tower updrafts, throwing, finish and retry')
}
main().catch(e => { console.error(e); process.exit(1) })
