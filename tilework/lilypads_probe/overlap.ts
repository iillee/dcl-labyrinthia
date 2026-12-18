import { startGenJob } from '../../src/level/generator'
import { addShiftedLayer } from '../../src/level/shift'
import { layerWaterLevel } from '../../src/level/waterLevel'
import { setLilypadLevel, planLilypads, __setWaterY } from './lilypads_copy'
let worstGap = Infinity, bad = 0, pairs = 0
for (const start of [620457, 1, 2, 3, 4, 5]) {
  const job = startGenJob(start); let res: any = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  const seed = res.winning ?? res.startSeed
  const tiles = addShiftedLayer(res.tiles, seed).tiles
  __setWaterY(layerWaterLevel(tiles).y)
  setLilypadLevel(tiles, seed)
  const pads: any[] = planLilypads(seed).flatMap((c: any) => c.pads)
  for (let i = 0; i < pads.length; i++) for (let j = i + 1; j < pads.length; j++) {
    const a = pads[i], b = pads[j]
    const g = Math.hypot(a.x - b.x, a.z - b.z) - 0.41 * (a.s + b.s)
    pairs++
    if (g < worstGap) worstGap = g
    if (g < 3 - 1e-6) bad++
  }
  const ys = new Set(pads.map((p) => (p.sy ?? p.s).toFixed(3)))
  console.log('seed', start, 'pads', pads.length, 'distinct Y scales', ys.size)
}
console.log('pairs checked', pairs, 'pairs closer than 3 m edge gap', bad, 'smallest edge gap', worstGap.toFixed(3))
