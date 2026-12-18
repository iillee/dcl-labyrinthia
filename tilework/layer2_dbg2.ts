
import { CONFIG } from '../src/config'
import { startGenJob, STEP, MIN_Y, TILE_SCALE } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { findLevelVoids, topDeckLevel } from '../src/level/levelVoids'
import { findVoidCandidates } from '../src/level/voids'
import { layerWaterLevel } from '../src/level/waterLevel'
import { planLayer2, sameLevelFlatNeighbors } from '../src/level/keyOrb'
const DECK = 0.25 * TILE_SCALE
for (const seed of [14, 21, 22, 44]) {
  const job = startGenJob(seed); let res: any = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  const tiles: any[] = addShiftedLayer(res.tiles, res.winning).tiles
  const top = topDeckLevel(tiles)
  const drained = layerWaterLevel(tiles).y - 3 * STEP
  const picks = findLevelVoids(tiles, res.winning).picks
  const all = findVoidCandidates(tiles, res.winning, { ...CONFIG.voids, minSides: 2, minQuality: -1, bonusQuality: -1, targetCount: 999, maxCount: 999, minSpacing: 0 } as any)
  const lo = MIN_Y + 5 * STEP + DECK, hi = MIN_Y + 7 * STEP + DECK
  const inL2 = all.filter((v: any) => v.walkTopY > lo - 0.1 && v.walkTopY < hi + 0.1 && v.walkTopY - 1.5 > drained)
  console.log('seed ' + seed + ' top L' + top + ' drained ' + drained.toFixed(2) + ' | picks ' + picks.map((v: any) => 'lv' + v.level + ' top ' + v.walkTopY.toFixed(1) + ' sides ' + v.sides).join(', '))
  console.log('   all candidates in L5-L7 (minSides 2): ' + inL2.length + ' -> ' + inL2.map((v: any) => 'top ' + v.walkTopY.toFixed(1) + ' sides ' + v.sides + ' ' + v.kind + ' nbrs ' + sameLevelFlatNeighbors(tiles, v) + ' q ' + v.quality.toFixed(2)).join(' | '))
  const loose = findVoidCandidates(tiles, res.winning, { ...CONFIG.voids, minSides: 1, minQuality: -1, bonusQuality: -1, targetCount: 999, maxCount: 999, minSpacing: 0 } as any).filter((v: any) => v.walkTopY > lo - 0.1 && v.walkTopY < hi + 0.1)
  console.log('   minSides 1: ' + loose.length)
}
