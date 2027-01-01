#!/usr/bin/env node
// Fail if any vegetation instance lacks a supporting surface, at any water stage.
// node scripts/audit-vegetation.cjs [--levels=src/data/prebuiltLevels.json] [--out=report.json] [--self-test]
const fs = require('fs'), path = require('path')
const root = path.resolve(__dirname, '..')
const arg = (name, fallback) => {
  const a = process.argv.find(x => x.startsWith('--' + name + '='))
  return a ? a.slice(name.length + 3) : fallback
}
const DAYS = arg('days', '2027-01-01,2027-01-02,2027-01-03').split(',')
if (DAYS.length !== 3) throw new Error('--days requires three consecutive dates')
const file = path.resolve(arg('levels', path.join(root, 'src/data/prebuiltLevels.json')))
const t = JSON.parse(fs.readFileSync(file, 'utf8'))
const esbuild = require(require.resolve('esbuild', { paths: [root] }))
const b = esbuild.buildSync({
  stdin: {
    contents: "export * from './src/level/vegetationSupport'; export { matchSessionHuts } from './src/level/hutPairs';",
    resolveDir: root, loader: 'ts',
  },
  bundle: true, write: false, platform: 'node', format: 'cjs', logLevel: 'error',
})
const m = { exports: {} }
new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require)
const A = m.exports
for (const d of DAYS) if (!t.days[d]) throw new Error('Missing day ' + d)

const report = { levels: file, tolerance: A.VEGETATION_TOLERANCE, entries: {} }
let failed = false
function check(name, day) {
  const issues = A.auditVegetation(day, t.strings)
  const unsupported = issues.filter(i => i.reason === 'unsupported' || i.reason === 'invalid-record').length
  const early = issues.filter(i => i.reason === 'support-not-revealed').length
  const r = {
    seed: day.s, moss: day.ms.length / 9, lilypads: day.lp.length / 5,
    floatingVegetation: issues.length, unsupported, early, issues,
  }
  report.entries[name] = r
  console.log(name, JSON.stringify(Object.assign({}, r, { issues: undefined })))
  for (const i of issues) console.log('  ' + JSON.stringify(i))
  if (issues.length) failed = true
}
const start = Date.now()
const acts = A.matchSessionHuts(DAYS.map(d => t.days[d]), t)
for (let i = 0; i < DAYS.length; i++) {
  check(DAYS[i], t.days[DAYS[i]])
  check('session-' + 'ABC'[i] + '-' + DAYS[i], acts[i])
}

if (process.argv.includes('--self-test')) {
  const d = t.days[DAYS[0]]
  if (d.ms.length < 9) throw new Error('Self-test needs at least one moss instance')
  const moss = d.ms.slice(0, 9)
  const base = { ...d, ms: moss, lp: [] }
  const restored = A.fixVegetationSupport(d, t.strings)
  base.ms = restored.ms.slice(0, 9)
  // Raising unsupported geometry: remove all architecture beneath the instance.
  const removed = { ...base, lt: [], cb: [], bw: [], cw: [] }
  const raised = { ...base, ms: base.ms.slice() }
  raised.ms[2] += 50
  const early = { ...base, ms: base.ms.slice() }
  early.ms[8] = 0
  for (const [key, off, stride] of [['lt', 8, 10], ['cb', 8, 10], ['cw', 6, 7]]) {
    early[key] = d[key].slice()
    for (let i = off; i < early[key].length; i += stride) early[key][i] = 3
  }
  early.bw = []
  const lily = { ...base, ms: [], lp: [0, 0, 3, 0, 20] }
  const tests = [
    ['removed support', removed, 'unsupported'],
    ['raised moss', raised, 'unsupported'],
    ['deferred support', early, 'support-not-revealed'],
    ['lily pad above water', lily, 'unsupported'],
  ]
  for (const [name, day, expected] of tests) {
    const issues = A.auditVegetation(day, t.strings)
    const ok = issues.length === 1 && issues[0].reason === expected
    console.log('self-test', name, ok ? 'passed' : 'FAILED', JSON.stringify(issues.map(i => i.reason)))
    if (!ok) failed = true
  }
  const good = A.auditVegetation(base, t.strings)
  console.log('self-test supported moss', good.length === 0 ? 'passed' : 'FAILED')
  if (good.length) failed = true
}
const out = arg('out', '')
if (out) fs.writeFileSync(path.resolve(out), JSON.stringify(report, null, 2))
console.log('[Vegetation audit] ' + (failed ? 'FAILED' : 'passed') + ' (' + (Date.now() - start) + ' ms)')
if (failed) process.exitCode = 1
