// Headless smoke test: runs bin/index.js (client mode) with stubbed ~system modules.
const fs = require('fs'), path = require('path')
const mode = process.argv[2] === 'server' ? true : false
const code = fs.readFileSync(path.join(__dirname, '..', 'bin', 'index.js'), 'utf8')
const logs = []
const sent = []
const mkStub = (name) => new Proxy({}, { get: (_, fn) => {
  if (name === '~system/EngineApi') {
    if (fn === 'crdtGetState') return async () => ({ data: [], hasEntities: false })
    if (fn === 'crdtSendToRenderer') return async (req) => { sent.push(req.data); return { data: [] } }
    if (fn === 'isServer') return async () => ({ isServer: mode })
    if (fn === 'sendBatch') return async () => ({ events: [] })
    if (fn === 'subscribe' || fn === 'unsubscribe') return async () => ({})
  }
  if (name === '~system/Runtime') {
    if (fn === 'getRealm') return async () => ({ realmInfo: { baseUrl: 'http://x', realmName: 'LocalPreview', networkId: 1, commsAdapter: 'x', isPreview: true } })
    if (fn === 'getWorldTime') return async () => ({ seconds: 0 })
    if (fn === 'readFile') return async () => ({ content: new Uint8Array(), hash: 'x' })
  }
  if (name === '~system/CommunicationsController' && fn === 'sendBinary') return async () => ({ data: [] })
  if (name === '~system/UserIdentity' && fn === 'getUserData') return async () => ({ data: { userId: '0xabc', displayName: 'me', hasConnectedWeb3: false, version: 1, avatar: undefined } })
  return async () => ({})
} })
const mod = { exports: {} }
const req = (n) => { if (n.startsWith('~system/')) return mkStub(n); throw new Error('unexpected require ' + n) }
const con = { log: (...a) => logs.push('LOG ' + a.join(' ')), error: (...a) => logs.push('ERR ' + a.map(x => x && x.stack ? x.stack : String(x)).join(' ')), warn: (...a) => logs.push('WARN ' + a.join(' ')), info: (...a) => logs.push('INFO ' + a.join(' ')), debug() {} }
new Function('module', 'exports', 'require', 'console', code)(mod, mod.exports, req, con)
if (!mode) {
  try { require('./bowl-portal-smoke.cjs')() }
  catch (e) { console.error('[BowlPortalSmoke] failed:', e); process.exit(1) }
}
;(async () => {
  if (!mode) {
    try { await require('./arrival-collider-smoke.cjs')() }
    catch (e) { console.error('[ArrivalColliderSmoke] failed:', e); process.exit(1) }
  }
  try {
    console.log('exports:', Object.keys(mod.exports).join(','))
    await mod.exports.onStart()
    console.log('onStart done')
    
    const UPDATES = Number(process.env.SMOKE_UPDATES || 300)
for (let i = 0; i < UPDATES; i++) { await mod.exports.onUpdate(0.05); await new Promise(r => setTimeout(r, 5)) }
    const all = Buffer.concat(sent.flat().map(b => Buffer.from(b))).toString('latin1'); const glbs = (all.match(/assets\/models\/[A-Za-z0-9_\/-]+\.glb/g) || []).length; const glbSets = [...new Set((all.match(/assets\/models\/(tiles\d+)\//g) || []))].join(' '); console.log(UPDATES + ' updates ok, crdt batches:', sent.length, 'GLB refs sent:', glbs, glbSets, 'UI text sent:', all.includes('Labyrinthia'))
  } catch (e) { console.log('THROWN:', e && e.stack || e) }
  console.log(logs.slice(0, 40).join('\n'))
  process.exit(0)
})()

