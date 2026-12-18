
import { generateWithRetry, getPlacedTilesInOrder, STEP, TILE_SCALE } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { layerWaterLevel } from '../src/level/waterLevel'
import { CONFIG } from '../src/config'

function seededIndex(seed: number, n: number): number {
  let h = (seed ^ 0x9e3779b9) | 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  h = (h ^ (h >>> 16)) >>> 0
  return h % n
}

let ok = 0, bottomOk = 0, fallbackCount = 0, total = 0
const rows: string[] = []
for (let s = 1; s <= 20; s++) {
  const win = generateWithRetry(s, 20)
  if (win === null) { rows.push(`seed ${s}: gen failed`); continue }
  total++
  const sh = addShiftedLayer(getPlacedTilesInOrder(), win)
  const tiles = sh.tiles
  const eligible = tiles.filter(p => p.type === 'straight' && !p.kind && !p.model)
  const baseWaterY = layerWaterLevel(tiles).y
  const drainStep = Math.max(0, CONFIG.water.drainLevels) * STEP
  const stage2WaterY = Math.max(0, baseWaterY - Math.min(2 * drainStep, Math.max(0, baseWaterY)))
  const bottom = eligible.filter(p => p.y + 0.25 * TILE_SCALE < stage2WaterY)
  let pool = bottom
  let usedFallback = false
  if (bottom.length > 0) bottomOk++
  else if (eligible.length > 0) {
    usedFallback = true
    fallbackCount++
    const minY = Math.min(...eligible.map(p => p.y))
    pool = eligible.filter(p => Math.abs(p.y - minY) < 0.5)
  }
  if (pool.length > 0) {
    ok++
    pool.sort((a, b) => (a.y - b.y) || (a.x - b.x) || (a.z - b.z) || ((a.lat ?? 0) - (b.lat ?? 0)))
    const pick = pool[seededIndex(win, pool.length)]
    rows.push(`seed ${s}->${win}: y=${pick.y.toFixed(2)}m (deck=${(pick.y+0.5).toFixed(2)}m) r=${pick.r} bottomCands=${bottom.length} totalStraight=${eligible.length} stage2W=${stage2WaterY.toFixed(2)}m${usedFallback ? ' [FALLBACK]' : ''}`)
  } else {
    rows.push(`seed ${s}->${win}: NO STRAIGHT TILE`)
  }
}
console.log(`SUMMARY: ${ok}/${total} swapped (${bottomOk} below stage2Water, ${fallbackCount} fallback)`)
console.log(rows.join('\n'))
