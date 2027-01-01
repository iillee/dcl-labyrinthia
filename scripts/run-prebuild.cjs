#!/usr/bin/env node
/**
 * Bundles scripts/prebuild-levels.ts with the project's esbuild and executes it.
 * Uses parallel child processes when building more than 4 days so 91 days completes quickly.
 *
 * Usage:
 *   npm run prebuild-levels                        # 91 days from today UTC
 *   npm run prebuild-levels -- --check             # check existing table coverage & size
 *   npm run prebuild-levels -- --days=91 --start=2026-12-30 --workers=6
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawn } = require('child_process')

const root = path.resolve(__dirname, '..')
const esbuild = require(require.resolve('esbuild', { paths: [root] }))
const tmpBundle = path.join(os.tmpdir(), 'labyrinthia-prebuild-levels.cjs')

esbuild.buildSync({
  entryPoints: [path.join(root, 'scripts', 'prebuild-levels.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: tmpBundle,
  external: ['~system/*'],
  logLevel: 'error',
})

const args = process.argv.slice(2)
const parseArg = (name) => {
  const p = '--' + name + '='
  const a = args.find(x => x.startsWith(p))
  return a ? a.slice(p.length) : undefined
}

const preloadCode = `
const Module = require('module');
const orig = Module._load;
Module._load = function(req) {
  if (typeof req === 'string' && req.startsWith('~system/')) {
    return new Proxy({}, { get: () => async () => ({}) });
  }
  return orig.apply(this, arguments);
};
`
const preloadFile = path.join(os.tmpdir(), 'labyrinthia-prebuild-preload.cjs')
fs.writeFileSync(preloadFile, preloadCode, 'utf8')

if (args.includes('--check') || parseArg('single-day')) {
  const child = spawn(process.execPath, ['-r', preloadFile, tmpBundle, ...args], { cwd: root, stdio: 'inherit' })
  child.on('exit', code => process.exit(code ?? 0))
  return
}

const now = new Date()
const defaultStart = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`
const startDay = parseArg('start') || defaultStart
const daysCount = Math.max(1, parseInt(parseArg('days') || '91', 10))
const outPath = path.resolve(root, parseArg('out') || 'src/data/prebuiltLevels.json')
const workers = Math.max(1, Math.min(daysCount, parseInt(parseArg('workers') || String(Math.min(6, os.cpus().length || 2)), 10)))

if (workers === 1 || daysCount <= 4) {
  const child = spawn(process.execPath, ['-r', preloadFile, tmpBundle, ...args], { cwd: root, stdio: 'inherit' })
  child.on('exit', code => process.exit(code ?? 0))
  return
}

function addDays(day, offset) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + offset))
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
}

const queue = []
for (let i = 0; i < daysCount; i++) queue.push(addDays(startDay, i))

const results = new Map()
const tAll = Date.now()
let completed = 0
let failed = false

function runOne(day) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['-r', preloadFile, tmpBundle, '--single-day=' + day], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    let err = ''
    child.stdout.on('data', d => { out += d.toString() })
    child.stderr.on('data', d => { err += d.toString() })
    child.on('exit', code => {
      if (code !== 0) return reject(new Error(`Day ${day} failed (exit ${code}): ${err}`))
      const line = out.split(/\r?\n/).find(l => l.startsWith('__PREBUILD_DAY__'))
      if (!line) return reject(new Error(`Day ${day} produced no payload: ${out.slice(0, 200)} ${err}`))
      resolve(JSON.parse(line.slice('__PREBUILD_DAY__'.length)))
    })
  })
}

async function workerLoop() {
  while (queue.length && !failed) {
    const day = queue.shift()
    const res = await runOne(day)
    results.set(day, res)
    completed++
    if (completed === 1 || completed === daysCount || completed % 10 === 0) {
      const d0 = res.data ?? res.day; console.log(`[Prebuild] ${completed}/${daysCount} ${day} seed=${d0.s} tiles=${d0.tc} (${res.ms} ms)`)
    }
  }
}

console.log(`[Prebuild] Generating ${daysCount} daily levels (${startDay} .. ${addDays(startDay, daysCount - 1)}) with ${workers} workers...`)
Promise.all(Array.from({ length: workers }, workerLoop)).then(() => {
  const strings = []
  const strMap = new Map()
  const intern = (s) => {
    let idx = strMap.get(s)
    if (idx === undefined) { idx = strings.length; strings.push(s); strMap.set(s, idx) }
    return idx
  }
  const boxSets = []
  const bsMap = new Map()
  const internBoxes = (boxes) => {
    const key = boxes.join(',')
    let idx = bsMap.get(key)
    if (idx === undefined) { idx = boxSets.length; boxSets.push(boxes); bsMap.set(key, idx) }
    return idx
  }

  const days = {}
  const ordered = []
  for (let i = 0; i < daysCount; i++) ordered.push(addDays(startDay, i))

  for (const day of ordered) {
    const entry = results.get(day); const localStr = entry.strings, localBs = entry.boxSets, data = entry.data ?? entry.day
    const remapStr = (idx) => idx < 0 ? idx : intern(localStr[idx])
    const remapBs = (idx) => idx < 0 ? idx : internBoxes(localBs[idx])
    for (let i = 0; i < data.lt.length; i += 10) {
      data.lt[i] = remapStr(data.lt[i])
      data.lt[i + 9] = remapBs(data.lt[i + 9])
    }
    for (let i = 0; i < data.pr.length; i += 9) data.pr[i + 7] = remapStr(data.pr[i + 7])
    for (let i = 0; i < data.cb.length; i += 10) {
      data.cb[i + 1] = remapStr(data.cb[i + 1])
      if (data.cb[i] === 2) data.cb[i + 9] = remapBs(data.cb[i + 9])
    }
    for (let i = 0; i < data.bw.length; i += 10) data.bw[i] = remapStr(data.bw[i])
    for (let i = 0; i < data.pd.length; i += 5) data.pd[i + 4] = remapStr(data.pd[i + 4])
    for (let i = 0; i < data.cw.length; i += 7) data.cw[i] = remapStr(data.cw[i])
    for (let i = 0; i < data.ms.length; i += 9) data.ms[i] = remapStr(data.ms[i])
    for (let i = 0; i < data.lapT.length; i += 6) data.lapT[i] = remapStr(data.lapT[i])
    days[day] = data
  }

  const table = {
    version: 1,
    generatedAt: new Date().toISOString(),
    firstDay: ordered[0],
    lastDay: ordered[ordered.length - 1],
    dayCount: ordered.length,
    strings,
    boxSets,
    days,
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  const json = JSON.stringify(table)
  fs.writeFileSync(outPath, json, 'utf8')
  const totalBytes = Buffer.byteLength(json, 'utf8')
  console.log(
    `[Prebuild] Wrote ${outPath}: ${ordered.length} days (${table.firstDay} .. ${table.lastDay}), `
    + `${(totalBytes / 1024 / 1024).toFixed(2)} MB total (${(totalBytes / ordered.length / 1024).toFixed(1)} KB/day), `
    + `${strings.length} strings, ${boxSets.length} collider box sets, ${((Date.now() - tAll) / 1000).toFixed(1)} s`
  )
}).catch(err => {
  failed = true
  console.error('[Prebuild] Failed:', err)
  process.exit(1)
})
