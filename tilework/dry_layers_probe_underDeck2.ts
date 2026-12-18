import { startGenJob, Placed, STEP, MIN_Y, TILE_SCALE } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { topDeckLevel } from '../src/level/levelVoids'
import { layerWaterLevel } from '../src/level/waterLevel'
import { CONFIG } from '../src/config'
const DECK = 0.25 * TILE_SCALE
const lvl = (p: Placed) => Math.round((p.y - MIN_Y) / STEP)
const bandOf = (off: number) => CONFIG.voids.levelBands.findIndex(b => off >= Math.min(b[0], b[1]) && off <= Math.max(b[0], b[1]))
const fullyDry: Record<number, number> = {}, anyDry: Record<number, number> = {}
let n = 0
for (let seed = 1; seed <= 200; seed++) {
  const job = startGenJob(seed); let res = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) continue
  n++
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
  const top = topDeckLevel(tiles)
  const w = layerWaterLevel(tiles)
  const dry = [0, 0, 0], wet = [0, 0, 0]
  for (const p of tiles) {
    const b = bandOf(top - lvl(p)); if (b < 0) continue
    if (p.y + DECK > w.y) dry[b]++; else wet[b]++
  }
  for (let b = 0; b < 3; b++) { if (dry[b] && !wet[b]) fullyDry[b + 1] = (fullyDry[b + 1] ?? 0) + 1; if (dry[b]) anyDry[b + 1] = (anyDry[b + 1] ?? 0) + 1 }
  if ([1, 2, 86].includes(seed)) {
    const per: string[] = []
    for (let d = top; d >= 0; d--) { const ts = tiles.filter(p => lvl(p) === d); if (!ts.length) continue; const t = ts[0].y + DECK; per.push('L' + d + '(Layer ' + (bandOf(top - d) + 1) + ') ' + t.toFixed(2) + (t > w.y ? ' dry' : ' WET')) }
    console.log('seed ' + seed + ': top L' + top + ', water y ' + w.y.toFixed(2) + ' | ' + per.join(', '))
  }
}
console.log('seeds', n, '| layers fully dry (all tiles above water):', JSON.stringify(fullyDry), '| layers with any dry tile:', JSON.stringify(anyDry))
