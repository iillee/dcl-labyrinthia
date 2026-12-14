/**
 * Headless generation test (no engine needed). Uses src/config.ts, with optional overrides:
 *   npm run gen-test                                  # seeds 1..40, current config
 *   npx tsx scripts/gen-test.ts 1 100                 # seed range: first count
 *   npx tsx scripts/gen-test.ts 1 20 grid=8 sym=1 rules=0
 * Overrides: grid=N  sym=0|1  rules=0|1 (teleporter + fairness gates)  attempts=N (net attempts per seed)
 * Prints success rate, fallbacks, tile/ramp counts and time per seed.
 */
import { CONFIG } from '../src/config'

async function main() {
  const nums = process.argv.slice(2).filter(a => !a.includes('='))
  const opts = Object.fromEntries(process.argv.slice(2).filter(a => a.includes('=')).map(a => a.split('=') as [string, string]))
  if (opts.grid) { CONFIG.gridSize = Number(opts.grid); CONFIG.parcels = Math.max(CONFIG.parcels, CONFIG.gridSize * 2 + 2) }
  if (opts.sym) CONFIG.symmetric = opts.sym === '1'
  if (opts.rules) { CONFIG.gen.requireTeleporterPair = opts.rules === '1'; CONFIG.gen.requireFairness = opts.rules === '1' }
  if (opts.attempts) CONFIG.gen.netAttempts = Number(opts.attempts)
  const { generateWithRetry, getPlacedTilesInOrder, lastLayoutUsedFallback, GRID_W, STEP, BASE_Y } = await import('../src/level/generator')

  const from = Number(nums[0] ?? 1)
  const count = Number(nums[1] ?? 40)
  console.log(`grid ${GRID_W}×${GRID_W}  symmetric=${CONFIG.symmetric}  parcels=${CONFIG.parcels}  teleporter=${CONFIG.gen.requireTeleporterPair} fairness=${CONFIG.gen.requireFairness}`)
  let ok = 0, fb = 0, totalMs = 0, maxMs = 0, tiles = 0, ramps = 0, skipped = 0
  for (let s = from; s < from + count; s++) {
    const t0 = Date.now()
    let win: number | null = null
    try { win = generateWithRetry(s, 20) } catch (e) { console.log('seed', s, 'threw', String(e)) }
    const ms = Date.now() - t0
    totalMs += ms; maxMs = Math.max(maxMs, ms)
    if (win === null) { console.log(`seed ${s}: FAILED (${ms} ms)`); continue }
    if (win !== s) skipped++
    ok++
    if (lastLayoutUsedFallback()) fb++
    const placed = getPlacedTilesInOrder()
    tiles += placed.length
    ramps += placed.filter(p => p.type === 'ramp').length
    const lv = new Set(placed.map(p => Math.round((p.y - BASE_Y) / STEP)))
    if (count <= 10) console.log(`seed ${s} → ${win}: ${placed.length} tiles, levels [${[...lv].sort()}], ${ms} ms`)
  }
  console.log(`ok ${ok}/${count} (${skipped} needed a later seed), fallback used ${fb}, avg ${(totalMs / count).toFixed(0)} ms, max ${maxMs} ms, avg tiles ${(tiles / Math.max(ok, 1)).toFixed(1)}, avg ramps ${(ramps / Math.max(ok, 1)).toFixed(1)}`)
  process.exit(ok === count ? 0 : 1)
}
main()
