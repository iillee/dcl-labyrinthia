// Headless test of the seed maze leaderboard on the server (src/seedMaze/boardServer.ts) with a pretend Storage and clock.
const assert = require('assert'), path = require('path')
const root = path.resolve(__dirname, '..'), esbuild = require(require.resolve('esbuild', { paths: [root] }))
const code = esbuild.buildSync({
  stdin: { resolveDir: root, loader: 'ts', contents: `
    export { engine } from '@dcl/sdk/ecs'
    export * from './src/seedMaze/boardServer'
    export * from './src/seedMaze/score'
    export { WATERS } from './src/seedMaze/layout'` },
  bundle: true, write: false, platform: 'node', format: 'cjs', logLevel: 'error', external: ['~system/*', '@dcl/sdk/network', '@dcl/sdk/server'],
}).outputFiles[0].text

let now = 1e12
class Clock extends Date { static now() { return now } }
const json = v => v === undefined || v === null ? null : JSON.parse(JSON.stringify(v))
const disk = { scene: new Map(), players: new Map(), failRead: false, failWrite: false, writes: 0 }
const store = {
  get: async k => { if (disk.failRead) throw new Error('read'); return json(disk.scene.get(k)) },
  set: async (k, v) => { if (disk.failWrite) return false; disk.writes++; disk.scene.set(k, json(v)); return true },
  getPlayer: async (a, k) => { if (disk.failRead) throw new Error('read'); return json(disk.players.get(a + k)) },
  setPlayer: async (a, k, v) => { if (disk.failWrite) return false; disk.players.set(a + k, json(v)); return true },
}
function serve() {
  const on = {}, out = [], mod = { exports: {} }
  const room = { onMessage: (t, f) => { on[t] = f }, send: async (type, data, opt) => { out.push({ type, data: json(data), to: opt?.to }) } }
  new Function('module', 'exports', 'require', 'console', 'Date', code)(mod, mod.exports, n => n === '@dcl/sdk/network' ? { registerMessages: () => room } : n.startsWith('~system/') ? new Proxy({}, { get: () => async () => ({}) }) : require(n), { log() {}, error() {} }, Clock)
  const m = mod.exports
  m.startBoardServer(store)
  const tick = async (s = 4) => { for (let i = 0; i < s * 4; i++) { await m.engine.update(0.25); await new Promise(r => setImmediate(r)) } }
  const ask = (type, from, data) => { out.length = 0; on[type](data, from && { from }); return out[0]?.data }
  const step = (from, run, n, ago = 0, name = from) => ask('mazeRun', from, { run, step: n, ago, name })
  const board = from => ask('mazeBoardGet', from, { open: true })
  /** A run that takes the given seconds for each step. */
  const play = (from, run, seconds) => { step(from, run, 0); return seconds.map((s, i) => { now += s * 1000; return step(from, run, i + 1) }).pop() }
  return { m, tick, step, board, play, out }
}

async function main() {
  let s = serve()
  const { m } = s, N = m.WATERS.length - 1
  assert.equal(N, 5)
  // Order: finished, then drains, then time.
  const S = (address, drains, finished, ms) => ({ address, name: address, drains, finished, ms })
  assert.deepEqual([S('a', 4, false, 9), S('b', 5, true, 99), S('c', 5, false, 50), S('d', 4, false, 5), S('e', 5, true, 80)].sort(m.rank).map(x => x.address), ['e', 'b', 'c', 'd', 'a'])
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(m.ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th'])
  assert.equal(m.cleanName(' <b>x\n'), 'b x'); assert.equal(m.cleanName('   '), 'Guest'); assert.equal(m.cleanName('y'.repeat(99)).length, 24)
  for (let i = 1; i <= N + 1; i++) { const least = m.minMs(i) / 1000; assert(least >= 0 && least < 60, 'step ' + i + ' takes at least ' + least) }

  assert.equal(s.board('0xA'), undefined, 'no answer before the list is read'); await s.tick()
  assert.deepEqual(s.board('0xA'), { rows: [], mine: [], place: 0, total: 0 })
  let r = s.play('0xA', 1, [60, 60]); assert.deepEqual([r.status, r.ms, r.best, r.place], [0, 120000, true, 1])
  r = s.play('0xB', 2, [90, 90, 90]); assert.deepEqual([r.ms, r.place], [270000, 1], 'more drains beat a faster time')
  r = s.play('0xC', 3, [60, 50]); assert.equal(r.place, 2); assert.equal(s.board('0xA').place, 3)
  // A worse run changes nothing; its place is still told.
  r = s.play('0xC', 4, [60, 70]); assert.deepEqual([r.best, r.place], [false, 2])
  r = s.play('0xa', 5, [90, 90, 90, 90, 90, 90]); assert.deepEqual([r.best, r.place, r.ms], [true, 1, 540000], 'addresses in any case are one player')
  let b = s.board('0xA'); assert.deepEqual(b.rows.map(x => [x.address, x.drains, x.finished]), [['0xa', 5, true], ['0xb', 3, false], ['0xc', 2, false]]); assert.equal(b.total, 3); assert.equal(b.mine[0].ms, 540000)

  // Made-up claims: steps out of order, without a start, too soon, twice, or nonsense.
  assert.equal(s.step('0xD', 6, 1).status, 2, 'no start'); s.step('0xD', 6, 0)
  assert.equal(s.step('0xD', 6, 6).status, 2, 'skipping ahead'); assert.equal(s.step('0xD', 7, 1).status, 2, 'another run')
  assert.equal(s.step('0xD', 6, 1).status, 1, 'too soon'); assert.equal(s.board('0xD').place, 0)
  now += 30000; assert.equal(s.step('0xD', 6, 1).ms, 30000, 'later it counts, with the later time'); now += 9000; r = s.step('0xD', 6, 1); assert.deepEqual([r.ms, r.best], [30000, true], 'sent twice: the same answer')
  s.step('0xD', 6, 0); now += 60000; assert.equal(s.step('0xD', 6, 2).ms, 99000, 'a repeated start does not reset the clock')
  for (const bad of [-1, 7, 1.5, NaN]) assert.equal(s.step('0xD', 6, bad), undefined); assert.equal(s.step(undefined, 6, 1), undefined)
  // The server woke up late: the start it is told can only add time.
  s.step('0xE', 8, 0, 20000); now += 30000; assert.equal(s.step('0xE', 8, 1).ms, 50000); s.step('0xF', 9, 0, -50000); now += 30000; assert.equal(s.step('0xF', 9, 1).ms, 30000)

  // Saved, and read by the next server.
  await s.tick(8); const key = m.BOARD_KEY; assert.match(key, /^seed-maze-board-\d+-\w+$/); assert.equal(disk.scene.get(key).length, 6); const writes = disk.writes
  await s.tick(20); assert.equal(disk.writes, writes, 'nothing new, nothing written')
  const before = s.board('0xB'); s = serve(); await s.tick(); assert.deepEqual(s.board('0xB'), before, 'the same board after a restart')
  assert.equal(s.step('0xB', 2, 4).status, 2, 'a run from before the restart is not known')

  // Storage is down: play goes on, nothing is lost, and the unread list is never overwritten.
  disk.failRead = true; s = serve(); await s.tick(); assert.equal(s.board('0xG'), undefined)
  r = s.play('0xG', 10, [60]); assert.deepEqual([r.status, r.best, r.place], [0, true, 0]); await s.tick(15); assert.equal(disk.scene.get(key).length, 6)
  disk.failRead = false; disk.failWrite = true; await s.tick(15); assert.equal(s.board('0xG').total, 7); assert.equal(disk.scene.get(key).length, 6)
  disk.failWrite = false; await s.tick(30); assert.equal(disk.scene.get(key).length, 7, 'written once it works again')

  // Two servers at once, as during a deploy: both players stay.
  const t = serve(); await t.tick(); s.play('0xH', 11, [60]); t.play('0xI', 12, [60]); await s.tick(8); await t.tick(8)
  assert.deepEqual(['0xh', '0xi'].map(a => disk.scene.get(key).some(x => x.address === a)), [true, true])
  // Someone lost from the list comes back with their own record. Broken entries are left out.
  disk.scene.set(key, disk.scene.get(key).filter(x => x.address !== '0xa').concat([null, { address: 'x' }, S('0xz', 99, true, 1), S('0xz', 5, true, -1)]))
  s = serve(); await s.tick(); assert.equal(s.board('0xB').rows[0].address, '0xb'); s.board('0xA'); await s.tick(); b = s.board('0xA'); assert.deepEqual([b.place, b.total], [1, 9]); await s.tick(8)
  assert.equal(disk.scene.get(key)[0].address, '0xa')

  // A full house: ten rows, your own besides, and a message well under the 13 KB limit.
  for (let i = 0; i < 700; i++) s.play('0xp' + i, 100 + i, [60 + i / 100]); b = s.board('0xp699'); assert.equal(b.rows.length, 10); assert.equal(b.mine[0].address, '0xp699'); assert(b.place > 690); assert(JSON.stringify(b).length < 4000)
  await s.tick(8); assert.equal(disk.scene.get(key).length, 500); assert(JSON.stringify(disk.scene.get(key)).length < 2e5)
  console.log('[SeedMazeBoard] passed: ranking, server time, made-up claims, restarts, storage failures, two servers, 700 players')
}
main().catch(e => { console.error(e); process.exit(1) })
