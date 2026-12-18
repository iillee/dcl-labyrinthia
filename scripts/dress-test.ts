/**
 * Headless check of the dressing pass (src/level/dress.ts).
 *   node node_modules/typescript/bin/tsc scripts/dress-test.ts --outDir $env:TEMP\dt --rootDir . --module commonjs --target es2020 --moduleResolution node --skipLibCheck --esModuleInterop
 *   node $env:TEMP\dt\scripts\dress-test.js [first] [count]
 * Per seed: main generator → tier job (as session.ts) → dressLevel twice on separate copies and once more in place, then
 *   1. determinism: identical variants every run;
 *   2. untouched: transitions, 'end' tiles, the spawn tile and its neighbours keep no variant;
 *   3. catalogue: every variant is listed for its tile's type;
 *   4. rules: share within [min, max], same-variant spacing on a tier, no two swapped tiles joined by a walkway;
 *   5. a different dress seed moves the placement.
 */
import { CONFIG } from '../src/config'
// The scene may ship with dressing off; the test always exercises it.
CONFIG.dress.enabled = true
import { Placed, generateWithRetry, getPlacedTilesInOrder, baseSpawnTile, STEP } from '../src/level/generator'
import { startTierJob } from '../src/level/shift'
import { dressLevel, isEligible, variantKey, DressStats } from '../src/level/dress'
import { DX, DZ, OPP, openingsAt, highDirAt } from '../src/level/tiles'

const from = Number(process.argv[2] ?? 1), count = Number(process.argv[3] ?? 30)
const sig = (tiles: Placed[]) => tiles.map(p => p.variant ?? '-').join(',')
const clone = (tiles: Placed[]) => tiles.map(p => ({ ...p, extra: p.extra ? [...p.extra] : undefined }))
const pos = (p: Placed) => ({ x: p.x + (p.lat ? 0.5 : 0), z: p.z + (p.lat ? 0.5 : 0) })
const r3 = (y: number) => Math.round(y * 1000) / 1000
const edgeY = (p: Placed, d: number) => r3(p.y + (highDirAt(p.type, p.r) === d ? STEP : 0))

let failed = 0
const shares: number[] = []
const totals: Record<string, number> = {}
for (let s = from; s < from + count; s++) {
  const win = generateWithRetry(s)
  if (win === null) { console.log('seed', s, 'main generator failed'); failed++; continue }
  const job = startTierJob(getPlacedTilesInOrder(), win)
  let sh = job.step(1000)
  while (!sh) sh = job.step(1000)
  const base = sh.tiles
  const errs: string[] = []

  const a = clone(base), b = clone(base)
  const sa = dressLevel(a, win), sb = dressLevel(b, win)
  if (sig(a) !== sig(b) || JSON.stringify(sa) !== JSON.stringify(sb)) errs.push('not deterministic across copies')
  const again = dressLevel(a, win)
  if (sig(a) !== sig(b) || JSON.stringify(again) !== JSON.stringify(sa)) errs.push('re-dress in place differs')

  const spawn = a.find(p => p.x === 0 && p.z === 0 && !p.lat && !p.kind && (p.tier ?? 0) === 0) ?? baseSpawnTile(1, a)
  for (const p of a) {
    if (!p.variant) continue
    if (p.kind || p.model) errs.push('transition swapped')
    if (p.type === 'end') errs.push('end swapped')
    if (p === spawn) errs.push('spawn swapped')
    if (!isEligible(p, spawn)) errs.push('spawn neighbour swapped')
    const list = (CONFIG.dress.catalogue as Record<string, string[] | undefined>)[p.type] ?? []
    if (!list.includes(p.variant)) errs.push('variant ' + p.variant + ' not in catalogue for ' + p.type)
  }
  if (spawn?.variant) errs.push('spawn has variant')

  const { min, max } = CONFIG.dress.targetShare
  const share = sa.swapped / Math.max(1, sa.eligible)
  if (share < min - 1e-9 || share > max + 1e-9) errs.push('share ' + share.toFixed(3) + ' outside [' + min + ', ' + max + ']')
  const counted = a.filter(p => p.variant).length
  if (counted !== sa.swapped) errs.push('stats.swapped ' + sa.swapped + ' vs ' + counted + ' tiles')

  // spacing + walkway adjacency, checked independently of dress.ts
  const sw = a.filter(p => p.variant)
  let relaxed = 0
  for (let i = 0; i < sw.length; i++) for (let j = i + 1; j < sw.length; j++) {
    const p = sw[i], q = sw[j]
    if ((p.tier ?? 0) !== (q.tier ?? 0) || p.type !== q.type || p.variant !== q.variant) continue
    const sp = CONFIG.dress.variants[variantKey(p.type, p.variant!)]?.spacing ?? 2
    const d = Math.hypot(pos(p).x - pos(q).x, pos(p).z - pos(q).z)
    if (d < sp - 0.001) relaxed++
    if (d < 1 - 0.001) errs.push('same variant closer than 1 cell')
  }
  if (CONFIG.dress.noAdjacent) for (const p of sw) for (const d of openingsAt(p.type, p.r)) {
    const q = sw.find(t => (t.lat ?? 0) === (p.lat ?? 0) && t.x === p.x + DX[d] && t.z === p.z + DZ[d])
    if (q && openingsAt(q.type, q.r).has(OPP[d]) && edgeY(q, OPP[d]) === edgeY(p, d)) errs.push('walkway-adjacent swaps')
  }

  // a different seed must move things (same tiles)
  const c = clone(base)
  const sc: DressStats = dressLevel(c, win + 1000)
  const moved = a.filter((p, i) => (p.variant ?? '') !== (c[i].variant ?? '')).length
  if (moved === 0) errs.push('seed change did not move any variant')
  if (sc.swapped !== sa.swapped) { /* allowed: only placement changes, totals may differ by spacing fallbacks */ }

  shares.push(share)
  for (const [k, v] of Object.entries(sa.byVariant)) totals[k] = (totals[k] ?? 0) + v
  const types: Record<string, number> = {}
  for (const p of base) types[p.kind ?? p.type] = (types[p.kind ?? p.type] ?? 0) + 1
  console.log('seed ' + s + ' (win ' + win + '): ' + base.length + ' tiles, swapped ' + sa.swapped + '/' + sa.eligible + ' = ' + (100 * share).toFixed(1) + '% ' +
    JSON.stringify(sa.byVariant) + ', relaxed-spacing pairs ' + relaxed + ', moved by seed+1000: ' + moved + ' (' + sc.swapped + ' swapped)' +
    (errs.length ? '  FAIL ' + [...new Set(errs)].join(' | ') : '  ok'))
  if (errs.length) failed++
}
const lo = Math.min(...shares), hi = Math.max(...shares), avg = shares.reduce((x, y) => x + y, 0) / Math.max(1, shares.length)
console.log('seeds ' + from + '..' + (from + count - 1) + ': failed ' + failed + ', share min ' + (100 * lo).toFixed(1) + '% avg ' + (100 * avg).toFixed(1) + '% max ' + (100 * hi).toFixed(1) + '%, totals ' + JSON.stringify(totals))
process.exit(failed ? 1 : 0)
