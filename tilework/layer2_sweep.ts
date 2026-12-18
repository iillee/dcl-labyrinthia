
import { CONFIG } from '../src/config'
import { startGenJob, STEP } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { dressLevel } from '../src/level/dress'
import { planLayer2, sameLevelFlatNeighbors } from '../src/level/keyOrb'
import { layerWaterLevel } from '../src/level/waterLevel'
import { findLevelVoids } from '../src/level/levelVoids'
import { featuredPinkZone } from '../src/level/voidMarkers'
if (process.env.PF_OFF) (CONFIG as any).peakFirst.enabled = false
const from = Number(process.argv[2] ?? 1), to = Number(process.argv[3] ?? 60)
let bowlOk = 0, spotOk = 0, n4 = 0, n3 = 0, less = 0, usedL1pick = 0, fallback = 0
for (let seed = from; seed <= to; seed++) {
  const job = startGenJob(seed); let res: any = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) { console.log('seed ' + seed + ' no level'); continue }
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
  if (CONFIG.dress.enabled) dressLevel(tiles, res.winning)
  const plan = planLayer2(tiles, res.winning)
  const picks = findLevelVoids(tiles, res.winning).picks
  const l1: any = featuredPinkZone(picks)
  const z: any = plan.zone
  if (z) { bowlOk++; if (plan.neighbors >= 4) n4++; else if (plan.neighbors === 3) n3++; else less++; if (z.level === 1) usedL1pick++; else fallback++ }
  if (plan.spot) spotOk++
  const sp = plan.spot
  const dBowl = sp && z ? Math.hypot(sp.x - z.center.x, sp.z - z.center.z) : -1
  console.log('seed ' + seed + (z && sp ? ' OK  ' : ' FAIL') + ' L1 top ' + (l1 ? l1.walkTopY.toFixed(1) : '-') + ' | yellow bowl ' + (z ? 'lv' + z.level + ' top ' + z.walkTopY.toFixed(1) + ' nbrs ' + plan.neighbors : 'none') + ' | yellow orb ' + (sp ? 'deck ' + sp.deck.toFixed(2) + ' dist ' + dBowl.toFixed(0) + ' m, ' + sp.candidates + ' cands' : 'none') + ' | drained ' + plan.drainedWater.toFixed(2) + (plan.note ? ' | ' + plan.note : ''))
}
console.log('SUMMARY seeds ' + from + '-' + to + ': yellow bowl ' + bowlOk + ', yellow orb spot ' + spotOk + ' | bowl neighbours 4: ' + n4 + ', 3: ' + n3 + ', <3: ' + less + ' | level-1 pick used ' + usedL1pick + ', fallback pick ' + fallback)
