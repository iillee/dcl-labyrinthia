
import { startGenJob, Placed, STEP, MIN_Y, TILE_SCALE, CELL, MAZE_ORIGIN, ROT_OFFSET } from '../../src/level/generator'
import { addShiftedLayer } from '../../src/level/shift'
import { layerWaterLevel } from '../../src/level/waterLevel'
import { highDirAt, DX, DZ } from '../../src/level/tiles'
const DECK = 0.25 * TILE_SCALE
const lvl = (p: Placed) => Math.round((p.y - MIN_Y) / STEP)
let n = 0, none = 0; const counts: number[] = []; const waters: Record<string, number> = {}
for (let seed = 1; seed <= 200; seed++) {
  const job = startGenJob(seed); let res = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) continue
  n++
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
  const w = layerWaterLevel(tiles)
  waters[w.y.toFixed(2)] = (waters[w.y.toFixed(2)] ?? 0) + 1
  const cross = tiles.filter(p => p.type === 'ramp' && !p.kind && p.y + DECK < w.y - 1.45 && p.y + DECK + STEP > w.y - 1.45 && p.y + DECK + STEP > w.y)
  counts.push(cross.length); if (!cross.length) none++
  if (seed === 1) {
    for (const p of cross) {
      const h = highDirAt(p.type, p.r)!
      const [dx, dz] = ROT_OFFSET[p.r]
      const ox = p.x * CELL + dx + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0), oz = p.z * CELL + dz + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
      console.log('seed1 ramp L' + lvl(p) + ' r' + p.r + ' origin (' + ox + ',' + p.y + ',' + oz + ') high dir (' + DX[h] + ',' + DZ[h] + ') top y ' + (p.y + DECK + STEP).toFixed(2))
    }
  }
}
counts.sort((a, b) => a - b)
console.log('seeds', n, 'without a ramp rising through the swim floor to a deck above water:', none, '| ramps per seed min', counts[0], 'median', counts[Math.floor(counts.length / 2)], 'max', counts[counts.length - 1])
console.log('water heights', JSON.stringify(waters))

