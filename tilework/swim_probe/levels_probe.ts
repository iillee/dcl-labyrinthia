
import { startGenJob, Placed, STEP, MIN_Y, TILE_SCALE } from '../../src/level/generator'
import { addShiftedLayer } from '../../src/level/shift'
import { topDeckLevel } from '../../src/level/levelVoids'
import { layerWaterLevel } from '../../src/level/waterLevel'
const DECK = 0.25 * TILE_SCALE
const lvl = (p: Placed) => Math.round((p.y - MIN_Y) / STEP)
const SHOULDER = 1.45
const hist: Record<string, number> = {}
let n = 0
const rows: string[] = []
for (let seed = 1; seed <= 200; seed++) {
  const job = startGenJob(seed); let res = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) continue
  n++
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
  const top = topDeckLevel(tiles)
  const w = layerWaterLevel(tiles)
  const plane = w.y - SHOULDER
  // for each tile: deck top surfaces (flat: one; ramp: low end p.y+DECK .. high end p.y+DECK+STEP)
  const rel: Record<string, number> = {}
  let crossing = 0
  for (const p of tiles) {
    const lo = p.y + DECK, hi = p.type === 'ramp' && !p.kind ? p.y + DECK + STEP : lo
    if (lo <= plane && hi >= plane) crossing++
    const k = 'L' + lvl(p) + (p.type === 'ramp' ? 'ramp' : '') + ' top ' + (lo - w.y).toFixed(2) + (hi !== lo ? '..' + (hi - w.y).toFixed(2) : '')
    rel[k] = (rel[k] ?? 0) + 1
  }
  const key = Object.keys(rel).sort().join(' | ')
  hist[key] = (hist[key] ?? 0) + 1
  if (seed <= 3) rows.push('seed ' + seed + ' top L' + top + ' water ' + w.y.toFixed(2) + ' plane ' + plane.toFixed(2) + ' ramps crossing plane: ' + crossing + '\n   ' + key)
}
console.log('seeds', n)
for (const [k, v] of Object.entries(hist)) console.log(v + ' seeds: ' + k)
console.log(rows.join('\n'))

