
import { startGenJob, Placed, CELL, MAZE_ORIGIN, STEP, MIN_Y, TILE_SCALE } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { findLevelVoids } from '../src/level/levelVoids'
import { pickLayer1Spawn } from '../src/level/spawn'
import { openingsAt, DX, DZ } from '../src/level/tiles'
import { CONFIG } from '../src/config'
const lvl = (p: Placed) => Math.round((p.y - MIN_Y) / STEP)
const HALF = CELL / 2, W = 5 * TILE_SCALE
const ctr = (p: Placed) => ({ x: (p.x + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0), z: (p.z + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0) })
// independent: is (x,z) on the walkway of flat tile p (centre square or an arm, full width)?
function onTile(p: Placed, x: number, z: number): boolean {
  const c = ctr(p), dx = x - c.x, dz = z - c.z
  if (Math.abs(dx) <= W && Math.abs(dz) <= W) return true
  for (const d of openingsAt(p.type, p.r)) {
    const along = dx * DX[d] + dz * DZ[d], across = Math.abs(dx * DZ[d] - dz * DX[d])
    if (along >= 0 && along <= HALF && across <= W) return true
  }
  return false
}
const gen = (seed: number) => { const job = startGenJob(seed); let res = job.step(1e9); while (!res && !job.dead) res = job.step(1e9); if (!res || res.winning === null) return null; return { win: res.winning, tiles: addShiftedLayer(res.tiles, res.winning).tiles } }
const deckHist: Record<string, number> = {}, pzDeck: Record<string, number> = {}
let n = 0, onReal = 0, notDet = 0, inPink = 0, idealOver2 = 0, maxIdeal = 0, maxIdealSeed = 0, maxPink = 0, sumPink = 0, belowTop = 0, ms = 0
const issues: string[] = [], rows: string[] = []
for (let seed = 1; seed <= 200; seed++) {
  const g = gen(seed); if (!g) { issues.push('seed ' + seed + ' gen failed'); continue }
  n++
  const t0 = Date.now()
  const s = pickLayer1Spawn(g.tiles, g.win)!
  ms += Date.now() - t0
  const again = pickLayer1Spawn(JSON.parse(JSON.stringify(g.tiles)), g.win)!
  const g2 = seed <= 20 ? gen(seed) : null
  const fresh = g2 ? pickLayer1Spawn(g2.tiles, g2.win)! : again
  if (JSON.stringify(s.pos) !== JSON.stringify(again.pos) || JSON.stringify(s.pos) !== JSON.stringify(fresh.pos)) { notDet++; issues.push('seed ' + seed + ' not deterministic') }
  const on = g.tiles.filter(p => !(p.type === 'ramp' && !p.kind) && !p.kind && onTile(p, s.pos.x, s.pos.z) && Math.abs(p.y + 0.25 * TILE_SCALE + 1 - s.pos.y) < 0.01)
  if (on.length) onReal++; else issues.push('seed ' + seed + ' spawn NOT on a flat tile surface')
  const lv = findLevelVoids(g.tiles, g.win, CONFIG.voids)
  const pz = lv.picks.find(v => v.level === 0)
  pzDeck['L' + (pz ? pz.deckLevel : -1)] = (pzDeck['L' + (pz ? pz.deckLevel : -1)] ?? 0) + 1
  if (pz && Math.abs(s.pos.x - pz.center.x) < pz.size.x / 2 && Math.abs(s.pos.z - pz.center.z) < pz.size.z / 2) { inPink++; issues.push('seed ' + seed + ' inside pink box') }
  const top = lv.topDeckLevel
  const topFlat = g.tiles.some(p => lvl(p) === top && !(p.type === 'ramp' && !p.kind) && !p.kind)
  deckHist['L' + s.deckLevel + (s.deckLevel === top ? ' (top)' : ' (top L' + top + (topFlat ? '' : ', top has no flat tile') + ')')] = (deckHist['L' + s.deckLevel + (s.deckLevel === top ? ' (top)' : ' (top L' + top + (topFlat ? '' : ', top has no flat tile') + ')')] ?? 0) + 1
  if (s.deckLevel !== top) belowTop++
  if (s.idealDist > 2 + 1e-6) idealOver2++
  if (s.idealDist > maxIdeal) { maxIdeal = s.idealDist; maxIdealSeed = seed }
  maxPink = Math.max(maxPink, s.pinkDist); sumPink += s.pinkDist
  if (seed <= 12 || s.deckLevel !== top || s.idealDist > 2) rows.push('seed ' + seed + ': deck L' + s.deckLevel + '/top L' + top + ' pz L' + (pz ? pz.deckLevel : '-') + ' pink ' + s.pinkDist.toFixed(1) + ' m, ideal ' + s.idealDist.toFixed(1) + ' m, y ' + s.pos.y.toFixed(2) + ' · ' + s.note)
}
console.log('seeds', n, '| spawn on a real flat tile surface:', onReal, '| not deterministic:', notDet, '| inside pink box:', inPink)
console.log('spawn deck:', JSON.stringify(deckHist))
console.log('Layer 1 pink zone deck:', JSON.stringify(pzDeck))
console.log('distance spawn→ideal spot: max', maxIdeal.toFixed(1), 'm (seed ' + maxIdealSeed + '), seeds > 2 m:', idealOver2)
console.log('distance spawn→Layer 1 pink box edge: mean', (sumPink / n).toFixed(1), 'm, max', maxPink.toFixed(1), 'm')
console.log('spawn pick time mean', (ms / n).toFixed(1), 'ms (includes nothing else)')
console.log(rows.join('\n'))
console.log(issues.length ? 'ISSUES:\n' + issues.join('\n') : 'no issues')

