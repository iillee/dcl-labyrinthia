
import { CONFIG } from '../src/config'
import { startGenJob, STEP, MIN_Y } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { findLevelVoids, topDeckLevel } from '../src/level/levelVoids'
import { layerWaterLevel } from '../src/level/waterLevel'
if (process.env.PF_OFF) (CONFIG as any).peakFirst.enabled = false
for (let seed = 1; seed <= 60; seed++) {
  const job = startGenJob(seed); let res: any = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  const tiles: any[] = addShiftedLayer(res.tiles, res.winning).tiles
  const top = topDeckLevel(tiles)
  const r = findLevelVoids(tiles, res.winning)
  const w = layerWaterLevel(tiles).y, d = w - 3 * STEP
  const lv = (y: number) => ((y - 0.5 * (2) - MIN_Y) / STEP)
  const l1: any = r.picks.find((v: any) => v.level === 0)
  const bad = r.picks.filter((v: any) => v.level > 0)
  const flag = bad.some((v: any) => l1 && v.walkTopY >= l1.walkTopY - 0.1) || bad.some((v: any) => v.walkTopY < d)
  if (flag || seed <= 3) console.log('seed ' + seed + ' top L' + top + ' water ' + w.toFixed(1) + ' drained ' + d.toFixed(1) + ' | ' + r.picks.map((v: any) => 'lv' + v.level + ' deckL' + v.deckLevel + ' top ' + v.walkTopY.toFixed(1) + ' (~L' + ((v.walkTopY - 0.5 - MIN_Y) / STEP).toFixed(1) + ') ' + v.band + (v.relaxed ? ' R[' + v.relaxed + ']' : '')).join(' | ') + ' missing ' + r.missing)
}
console.log('MIN_Y', MIN_Y, 'STEP', STEP)
