/**
 * Offline daily level prebuilder for Labyrinthia.
 * Invoked via npm run prebuild-levels (scripts/run-prebuild.cjs).
 */
import * as fs from 'fs'
import * as path from 'path'
import { addUtcDays, dailySeedFor, daysBetweenUtc, utcDayInfo } from '../src/level/dailySeed'
import { PREBUILT_FORMAT_VERSION, PrebuiltDay, PrebuiltTable } from '../src/level/prebuiltTypes'
import { computeUnderTileBoxes } from '../src/level/underTileBoxes'
import { buildPrebuiltDay } from '../src/level/serializeLevel'

export { buildPrebuiltDay } from '../src/level/serializeLevel'

function parseArg(name: string): string | undefined {
  const prefix = '--' + name + '='
  const found = process.argv.find(a => a.startsWith(prefix))
  return found ? found.slice(prefix.length) : undefined
}

function main() {
  const outPath = path.resolve(parseArg('out') ?? 'src/data/prebuiltLevels.json')
  const checkOnly = process.argv.includes('--check')
  const singleDay = parseArg('single-day')

  if (checkOnly) {
    if (!fs.existsSync(outPath)) {
      console.error('[Prebuild] Missing table at ' + outPath)
      process.exit(1)
    }
    const raw = fs.readFileSync(outPath, 'utf8')
    const table = JSON.parse(raw) as PrebuiltTable
    const today = utcDayInfo().day
    const daysAhead = daysBetweenUtc(today, table.lastDay)
    const bytes = Buffer.byteLength(raw, 'utf8')
    console.log(
      `[Prebuild] ${table.dayCount} days (${table.firstDay} .. ${table.lastDay}), `
      + `${daysAhead} days ahead of ${today} UTC, ${(bytes / 1024 / 1024).toFixed(2)} MB total (${(bytes / Math.max(1, table.dayCount) / 1024).toFixed(1)} KB/day), `
      + `${table.strings.length} strings, ${table.boxSets.length} collider box sets`
    )
    if (daysAhead < 14) {
      console.warn(`[Prebuild] WARNING: table covers fewer than 14 days ahead (${daysAhead} days left). Run npm run prebuild-levels.`)
    }
    return
  }

  const strings: string[] = []
  const strMap = new Map<string, number>()
  const intern = (s: string) => {
    let idx = strMap.get(s)
    if (idx === undefined) { idx = strings.length; strings.push(s); strMap.set(s, idx) }
    return idx
  }
  const boxSets: number[][] = []
  const bsMap = new Map<string, number>()
  const internBoxes = (src: string, y: number, scale: number): number => {
    const boxes = computeUnderTileBoxes(src, y, scale)
    if (!boxes.length) return -1
    const key = boxes.join(',')
    let idx = bsMap.get(key)
    if (idx === undefined) { idx = boxSets.length; boxSets.push(boxes); bsMap.set(key, idx) }
    return idx
  }

  if (singleDay) {
    const info = addUtcDays(singleDay, 0)
    const seed = dailySeedFor(info.ymd)
    const t0 = Date.now()
    const day = buildPrebuiltDay(seed, intern, internBoxes, { strings, boxes: boxSets })
    const ms = Date.now() - t0
    process.stdout.write('__PREBUILD_DAY__' + JSON.stringify({ dayKey: info.day, day, strings, boxSets, ms }) + '\n')
    return
  }

  const startDay = parseArg('start') ?? utcDayInfo().day
  const daysCount = Math.max(1, parseInt(parseArg('days') ?? '91', 10))
  const tAll = Date.now()
  const days: Record<string, PrebuiltDay> = {}

  for (let i = 0; i < daysCount; i++) {
    const info = addUtcDays(startDay, i)
    const seed = dailySeedFor(info.ymd)
    const t0 = Date.now()
    const day = buildPrebuiltDay(seed, intern, internBoxes, { strings, boxes: boxSets })
    days[info.day] = day
    const ms = Date.now() - t0
    if ((i + 1) % 10 === 0 || i === 0 || i === daysCount - 1) {
      console.log(
        `[Prebuild] ${i + 1}/${daysCount} ${info.day} seed=${seed} att=${day.a} `
        + `tiles=${day.tc} cb=${day.cb.length / 10} moss=${day.ms.length / 9} (${ms} ms)`
      )
    }
  }

  const firstDay = addUtcDays(startDay, 0).day
  const lastDay = addUtcDays(startDay, daysCount - 1).day
  const table: PrebuiltTable = {
    version: PREBUILT_FORMAT_VERSION,
    generatedAt: new Date().toISOString(),
    firstDay,
    lastDay,
    dayCount: daysCount,
    strings,
    boxSets,
    days,
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  const json = JSON.stringify(table)
  fs.writeFileSync(outPath, json, 'utf8')
  const totalBytes = Buffer.byteLength(json, 'utf8')
  console.log(
    `[Prebuild] Wrote ${outPath}: ${daysCount} days (${firstDay} .. ${lastDay}), `
    + `${(totalBytes / 1024 / 1024).toFixed(2)} MB total (${(totalBytes / daysCount / 1024).toFixed(1)} KB/day), `
    + `${strings.length} strings, ${boxSets.length} collider box sets, ${((Date.now() - tAll) / 1000).toFixed(1)} s`
  )
}

main()
