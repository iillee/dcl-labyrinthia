
import { startGenJob, Placed, STEP, MIN_Y, TILE_SCALE } from '../../src/level/generator'
import { addShiftedLayer } from '../../src/level/shift'
import { layerWaterLevel } from '../../src/level/waterLevel'
const DECK = 0.25 * TILE_SCALE
const lvl = (p: Placed) => Math.round((p.y - MIN_Y) / STEP)
const kinds: Record<string, number> = {}
for (const seed of [1, 2, 3, 6, 16, 20]) {
  const job = startGenJob(seed); let res = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) { console.log('seed', seed, 'no level'); continue }
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
  const w = layerWaterLevel(tiles)
  const cross = tiles.filter(p => { const lo = p.y + DECK, hi = p.type === 'ramp' && !p.kind ? lo + STEP : lo; return lo < w.y + 0.3 && hi > w.y - 1.45 })
  const desc = cross.map(p => (p.kind ?? p.type) + ' L' + lvl(p) + (p.lat ? 's' : '') + ' @(' + p.x + ',' + p.z + ')')
  for (const p of cross) { const k = p.kind ?? p.type; kinds[k] = (kinds[k] ?? 0) + 1 }
  const trans = tiles.filter(p => p.kind).map(p => p.kind + ' L' + lvl(p) + ' top ' + (p.y + DECK - w.y).toFixed(2))
  console.log('seed ' + seed + ' (winning ' + res.winning + ') water ' + w.y.toFixed(2) + ': ' + cross.length + ' tiles cross the swim band: ' + desc.join(', '))
  console.log('   transitions: ' + [...new Set(trans)].join(', '))
}
console.log(JSON.stringify(kinds))

