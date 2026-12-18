
import { CONFIG } from '../src/config'
import { startGenJob, STEP } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { findLevelVoids, topDeckLevel } from '../src/level/levelVoids'
import { findVoidCandidates } from '../src/level/voids'
import { layerWaterLevel } from '../src/level/waterLevel'
if (process.env.PF_OFF) (CONFIG as any).peakFirst.enabled = false
for (let seed = 1; seed <= 60; seed++) {
  const job = startGenJob(seed); let res: any = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  const tiles: any[] = addShiftedLayer(res.tiles, res.winning).tiles
  const top = topDeckLevel(tiles)
  const r = findLevelVoids(tiles, res.winning)
  const w = layerWaterLevel(tiles).y, d = w - 3 * STEP
  const l1: any = r.picks.find((v: any) => v.level === 0)
  const l1Top = l1 ? l1.walkTopY : Infinity
  const lower = r.picks.filter((v: any) => v.level > 0 && v.walkTopY < l1Top - 1 && v.walkTopY > d + 1.6)
  if (lower.length && lower[0].level === 1 && lower.length === 1) continue
  const cands = findVoidCandidates(tiles, res.winning, { ...CONFIG.voids, minQuality: -1, bonusQuality: -1, targetCount: 999, maxCount: 999, minSpacing: 0 } as any)
    .filter((v: any) => v.walkTopY < l1Top - 1 && v.walkTopY > d + 1.6)
  console.log('seed ' + seed + ' l1top ' + l1Top.toFixed(1) + ' drained ' + d.toFixed(1) + ' | picks ' + r.picks.map((v: any) => 'lv' + v.level + ' top ' + v.walkTopY.toFixed(1)).join(', ') + ' | lower picks ' + lower.map((v: any) => 'lv' + v.level).join(',') + ' | lower dry cands ' + cands.map((v: any) => v.walkTopY.toFixed(1)).join(','))
}
