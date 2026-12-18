import { CONFIG } from '../src/config'
import { startGenJob } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { dressLevel } from '../src/level/dress'
import { findLevelVoids } from '../src/level/levelVoids'
const featuredPinkZone = (voids) => { if (!CONFIG.pinkzone.onlyFirst || !voids.length) return null; const first = voids.find(v => v.level === 0); if (first) return first; return voids.reduce((b, v) => (v.walkTopY > b.walkTopY ? v : b), voids[0]) }
const isFeaturedPinkZone = (voids, v) => { const f = featuredPinkZone(voids); return f === null || f === v }
const gen = (seed: number) => {
  const job = startGenJob(seed)
  let res = job.step(1e9)
  while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) return null
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
  if (CONFIG.dress.enabled) dressLevel(tiles, res.winning)
  return tiles
}
let noL1 = 0
for (let seed = 1; seed <= 60; seed++) {
  const tiles = gen(seed); if (!tiles) continue
  const picks = findLevelVoids(tiles, seed, CONFIG.voids).picks
  const f = featuredPinkZone(picks)
  const n = picks.filter(v => isFeaturedPinkZone(picks, v)).length
  if (!picks.some(v => v.level === 0)) noL1++
  console.log('seed ' + seed + ': picks ' + picks.map(v => 'L' + v.level + '@' + v.walkTopY.toFixed(1)).join(' ') + ' -> featured ' + (f ? 'L' + f.level : 'none') + ', tiles placed ' + n)
}
console.log('seeds without Layer 1 pick: ' + noL1)
