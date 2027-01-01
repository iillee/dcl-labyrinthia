#!/usr/bin/env node
// Regenerate selected daily levels while preserving every unselected entry and existing table indices.
// node scripts/prebuild-selected.cjs [--out=src/data/prebuiltLevels.json] 2026-12-31 2027-01-01 2027-01-02
const fs = require('fs'), path = require('path'), os = require('os')
const { spawnSync } = require('child_process')
const root = path.resolve(__dirname, '..')
const args = process.argv.slice(2)
const outArg = args.find(a => a.startsWith('--out='))
const inputArg = args.find(a => a.startsWith('--input='))
const output = path.resolve(root, outArg ? outArg.slice(6) : 'src/data/prebuiltLevels.json')
const input = path.resolve(root, inputArg ? inputArg.slice(8) : output)
const requested = args.filter(a => !a.startsWith('--'))
const days = requested.length ? requested : ['2026-12-31', '2027-01-01', '2027-01-02']

function remapDay(data, localStr, localBs, strings, boxSets) {
  const sm = new Map(strings.map((s, i) => [s, i]))
  const bm = new Map(boxSets.map((b, i) => [b.join(','), i]))
  const str = i => {
    if (i < 0) return i
    if (localStr[i] === undefined) throw new Error('Missing string ' + i)
    const s = localStr[i]
    if (!sm.has(s)) { sm.set(s, strings.length); strings.push(s) }
    return sm.get(s)
  }
  const box = i => {
    if (i < 0) return i
    if (!localBs[i]) throw new Error('Missing collider boxes ' + i)
    const b = localBs[i], k = b.join(',')
    if (!bm.has(k)) { bm.set(k, boxSets.length); boxSets.push(b) }
    return bm.get(k)
  }
  for (let i = 0; i < data.lt.length; i += 10) { data.lt[i] = str(data.lt[i]); data.lt[i + 9] = box(data.lt[i + 9]) }
  for (let i = 0; i < data.pr.length; i += 9) data.pr[i + 7] = str(data.pr[i + 7])
  for (let i = 0; i < data.cb.length; i += 10) {
    data.cb[i + 1] = str(data.cb[i + 1])
    if (data.cb[i] === 2) data.cb[i + 9] = box(data.cb[i + 9])
  }
  for (let i = 0; i < data.bw.length; i += 10) data.bw[i] = str(data.bw[i])
  for (let i = 0; i < data.pd.length; i += 5) data.pd[i + 4] = str(data.pd[i + 4])
  for (let i = 0; i < data.cw.length; i += 7) data.cw[i] = str(data.cw[i])
  for (let i = 0; i < data.ms.length; i += 9) data.ms[i] = str(data.ms[i])
  for (let i = 0; i < data.lapT.length; i += 6) data.lapT[i] = str(data.lapT[i])
  return data
}

function main() {
  const raw = fs.readFileSync(input, 'utf8')
  const table = JSON.parse(raw)
  const original = JSON.parse(raw)
  for (const day of days) {
    if (!table.days[day]) throw new Error('Day is not in the existing table: ' + day)
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'labyrinthia-selected-'))
  try {
    const esbuild = require(require.resolve('esbuild', { paths: [root] }))
    const bundle = path.join(dir, 'prebuild.cjs')
    esbuild.buildSync({
      entryPoints: [path.join(root, 'scripts/prebuild-levels.ts')], bundle: true, platform: 'node',
      format: 'cjs', outfile: bundle, external: ['~system/*'], logLevel: 'error',
    })
    const preload = path.join(dir, 'preload.cjs')
    fs.writeFileSync(preload, "const M=require('module'),o=M._load;M._load=function(r){if(typeof r==='string'&&r.startsWith('~system/'))return new Proxy({},{get:()=>async()=>({})});return o.apply(this,arguments)};")
    for (const day of days) {
      const r = spawnSync(process.execPath, ['-r', preload, bundle, '--single-day=' + day], {
        cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
      })
      if (r.status !== 0) throw new Error('Generation failed for ' + day + ': ' + (r.stderr || r.error || r.stdout))
      const line = r.stdout.split(/\r?\n/).find(l => l.startsWith('__PREBUILD_DAY__'))
      if (!line) throw new Error('No generated data for ' + day)
      const e = JSON.parse(line.slice('__PREBUILD_DAY__'.length))
      if (e.dayKey !== day) throw new Error('Generated wrong day: ' + e.dayKey)
      table.days[day] = remapDay(e.data ?? e.day, e.strings, e.boxSets, table.strings, table.boxSets)
      console.log('[Prebuild selected] ' + day + ' seed=' + table.days[day].s + ' (' + e.ms + ' ms)')
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
  for (const day of Object.keys(original.days)) {
    if (!days.includes(day) && JSON.stringify(original.days[day]) !== JSON.stringify(table.days[day]))
      throw new Error('Unselected day changed: ' + day)
  }
  fs.writeFileSync(output, JSON.stringify(table) + (raw.endsWith(String.fromCharCode(10)) ? String.fromCharCode(10) : ''))
  console.log('[Prebuild selected] Wrote ' + days.length + ' days to ' + output)
}
module.exports = { remapDay }
if (require.main === module) main()
