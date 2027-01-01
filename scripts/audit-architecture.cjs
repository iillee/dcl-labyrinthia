#!/usr/bin/env node
// Audit only the three current loop days and their matched session.
const fs = require('fs'), path = require('path')
const rootArg = process.argv.find(a => a.startsWith('--root='))
const root = path.resolve(rootArg ? rootArg.slice(7) : path.join(__dirname, '..'))
const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const a = args.find(x => x.startsWith('--' + name + '='))
  return a ? a.slice(name.length + 3) : fallback
}
const daysArg = process.argv.find(a => a.startsWith('--days='))
const DAYS = daysArg ? daysArg.slice(7).split(',') : ['2027-01-01', '2027-01-02', '2027-01-03']
if (DAYS.length !== 3) throw new Error('--days requires three consecutive dates, separated by commas')

function loadModules() {
  let esbuild
  try { esbuild = require(require.resolve('esbuild', { paths: [root] })) }
  catch { esbuild = require(require.resolve('esbuild', { paths: [path.resolve(__dirname, '..')] })) }
  const baseline = arg('baseline', '0') === '1'
  const contents = [
    "export { DeckNetwork } from './src/level/deckEnds';",
    "export { matchSessionHuts } from './src/level/hutPairs';",
  ]
  if (!baseline) contents.push(
    "export * from './src/level/pathDoors';",
    "export * from './src/level/buildingOverlap';",
    "export * from './src/level/towerWalls';",
    "export * from './src/level/cisternEnclosure';",
    "export * from './src/level/mossFilter';",
    "export * from './src/level/vegetationSupport';",
  )
  const b = esbuild.buildSync({
    stdin: { contents: contents.join(String.fromCharCode(10)), resolveDir: root, loader: 'ts' },
    bundle: true, write: false, platform: 'node', format: 'cjs', logLevel: 'error',
    nodePaths: [path.join(path.resolve(__dirname, '..'), 'node_modules')],
  })
  const m = { exports: {} }
  new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require)
  return m.exports
}

function loadAudits() {
  const esbuild = require(require.resolve('esbuild', { paths: [path.resolve(__dirname, '..')] }))
  const sourceRoot = path.resolve(__dirname, '..')
  const b = esbuild.buildSync({
    stdin: {
      contents: [
        "export * from './src/level/pathDoors';",
        "export * from './src/level/buildingOverlap';",
        "export * from './src/level/towerWalls';",
        "export * from './src/level/cisternEnclosure';",
        "export * from './src/level/mossFilter';",
    "export * from './src/level/vegetationSupport';",
      ].join(String.fromCharCode(10)),
      resolveDir: sourceRoot, loader: 'ts',
    },
    bundle: true, write: false, platform: 'node', format: 'cjs', logLevel: 'error',
  })
  const m = { exports: {} }
  new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require)
  return m.exports
}

function main() {
  const file = path.resolve(arg('levels', path.join(root, 'src/data/prebuiltLevels.json')))
  const t = JSON.parse(fs.readFileSync(file, 'utf8'))
  const M = loadModules(), A = loadAudits()
  for (const d of DAYS) if (!t.days[d]) throw new Error('Missing day ' + d)
  const acts = M.matchSessionHuts(DAYS.map(d => t.days[d]), t)
  const entries = [
    ...DAYS.map(d => ({ name: d, day: t.days[d] })),
    ...acts.map((d, i) => ({ name: 'session-' + 'ABC'[i] + '-' + DAYS[i], day: d })),
  ]
  const report = { levels: file, entries: {}, totals: {} }
  let failed = false
  for (const { name, day } of entries) {
    const net = new M.DeckNetwork(day, t.strings, t.boxSets)
    const paths = A.auditPathWalls(day, t.strings, t.boxSets)
    const closed = paths.filter(c => c.status === 'closed')
    const moss = A.auditMoss(day, t.strings)
    const badMoss = moss.filter(c => c.reason)
    const vegetation = A.auditVegetation(day, t.strings)
    const cisterns = A.auditCisterns(day, t.strings)
    const overlaps = A.auditBuildingOverlaps(day, t.strings)
    const towers = A.auditTowerBays(day, t.strings, t.boxSets)
    const mossReasons = {}
    for (const m of badMoss) mossReasons[m.reason] = (mossReasons[m.reason] || 0) + 1
    const r = {
      seed: day.s,
      closedPathContacts: closed.length,
      closedWalls: new Set(closed.map(c => c.wall.kind + ':' + c.wall.index)).size,
      openPathContacts: paths.length - closed.length,
      openEnds: net.openEnds().length,
      buildingOverlaps: overlaps.length,
      moss: moss.length,
      badMoss: badMoss.length,
      oculusMoss: moss.filter(m => m.oculus).length,
      mossReasons,
      floatingVegetation: vegetation.length,
      cisternPools: day.cp.length / 6,
      cisternIssues: cisterns.length,
      towers,
    }
    if (!args.includes('--summary')) r.details = {
      floatingVegetation: vegetation,
      closedPaths: closed.slice(0, 20).map(c => ({ wall: c.wall, tile: [c.node.src, c.node.cx, c.node.y, c.node.cz], lateral: c.lateral, height: c.height })),
      cisterns, overlaps: overlaps.map(o => ({ building: o.building.src, piece: o.piece })),
      moss: badMoss.map(m => ({ reason: m.reason, x: m.x, y: m.y, z: m.z, owner: m.owner })),
    }
    report.entries[name] = r
    for (const k of ['closedPathContacts', 'openEnds', 'buildingOverlaps', 'badMoss', 'oculusMoss', 'cisternIssues', 'floatingVegetation'])
      report.totals[k] = (report.totals[k] || 0) + r[k]
    console.log(name, JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'details'))))
    if (r.closedPathContacts || r.openEnds || r.buildingOverlaps || r.badMoss || r.cisternIssues) failed = true
    // Unsupported vegetation always fails, even without --strict.
    if (vegetation.length) process.exitCode = 1
  }
  const out = arg('out', '')
  if (out) fs.writeFileSync(path.resolve(out), JSON.stringify(report, null, 2))
  const sessions = arg('sessions', '')
  if (sessions) fs.writeFileSync(path.resolve(sessions), JSON.stringify({ strings: t.strings, boxSets: t.boxSets, sessions: [{ day: DAYS[0], acts }] }))
  if (failed && args.includes('--strict')) process.exitCode = 1
}
if (require.main === module) main()
