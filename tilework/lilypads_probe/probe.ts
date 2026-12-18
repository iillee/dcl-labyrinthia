import { startGenJob } from '../../src/level/generator'
import { addShiftedLayer } from '../../src/level/shift'
import { layerWaterLevel } from '../../src/level/waterLevel'
import { setLilypadLevel, planLilypads, __setWaterY } from './lilypads_copy'
import { CONFIG } from '../../src/config'
const PAD_RADIUS = 0.41
const seeds = (process.argv[2] ?? '620457').split(',').map(Number)
for (const start of seeds) {
  const job = startGenJob(start); let res: any = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  if (!res) { console.log('seed', start, 'no level'); continue }
  const seed = res.winning ?? res.startSeed
  const tiles = addShiftedLayer(res.tiles, seed).tiles
  const w = layerWaterLevel(tiles)
  __setWaterY(w.y)
  setLilypadLevel(tiles, seed)
  const t0 = Date.now()
  const pads = planLilypads(seed).flatMap((c: any) => c.pads)
  const ms = Date.now() - t0
  const ds = pads.map((p: any) => 2 * PAD_RADIUS * p.s).sort((a: number, b: number) => a - b)
  const q = (f: number) => ds[Math.min(ds.length - 1, Math.floor(f * ds.length))].toFixed(2)
  const area = pads.reduce((a: number, p: any) => a + Math.PI * (PAD_RADIUS * p.s) ** 2, 0)
  const big = (m: number) => ds.filter((d: number) => d >= m).length
  const ys = pads.map((p: any) => (p.sy ?? p.s) as number)
  console.log('start', start, 'winning', seed, 'tiles', tiles.length, 'water', w.y.toFixed(2),
    '| pads', pads.length, '| diam min', ds[0]?.toFixed(2), 'p25', q(0.25), 'med', q(0.5), 'p75', q(0.75), 'p90', q(0.9), 'max', ds[ds.length - 1]?.toFixed(2),
    '| >=6m', big(6), '>=8m', big(8), '>=12m', big(12), '>=16m', big(16),
    '| scaleXZ', (ds[0] / 0.82).toFixed(2) + '-' + (ds[ds.length - 1] / 0.82).toFixed(2),
    'scaleY', Math.min(...ys).toFixed(2) + '-' + Math.max(...ys).toFixed(2),
    '| area', area.toFixed(0), 'ms', ms, '| cfg count', CONFIG.lilypads.count)
}
