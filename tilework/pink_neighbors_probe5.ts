import { CONFIG } from '../src/config'
import { startGenJob, Placed, STEP, MIN_Y, TILE_SCALE, CELL, MAZE_ORIGIN } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { dressLevel } from '../src/level/dress'
import { openingsAt, highDirAt, Dir, S, OPP, rotDir, DX, DZ } from '../src/level/tiles'
import { findLevelVoids } from '../src/level/levelVoids'
const DECK = 0.25 * TILE_SCALE
const HALF = CELL / 2
const isRamp = (p: Placed) => p.type === 'ramp' && !p.kind
function armsOf(p: Placed): Dir[] {
  if (p.kind) { const s = rotDir(S, p.r); return [s, OPP[s]] }
  return [...new Set<Dir>([...openingsAt(p.type, p.r), ...(p.extra ?? [])])]
}
function gen(seed: number) {
  const job = startGenJob(seed)
  let res = job.step(1e9)
  while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) return null
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
  if (CONFIG.dress.enabled) dressLevel(tiles, res.winning)
  return tiles
}
function centre(p: Placed) { return { x: p.x * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0) + HALF, z: p.z * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0) + HALF } }
for (const seed of [1, 2, 10]) {
  const tiles = gen(seed)!
  const r = findLevelVoids(tiles, seed, CONFIG.voids)
  for (const v of r.picks) {
    const lat = v.corner.lat
    const hx = v.corner.a * CELL + MAZE_ORIGIN + (lat ? HALF : 0), hz = v.corner.b * CELL + MAZE_ORIGIN + (lat ? HALF : 0)
    console.log('seed ' + seed + ' L' + v.level + ' lat' + lat + ' corner ' + v.corner.a + ',' + v.corner.b + ' hole ' + hx.toFixed(1) + ',' + hz.toFixed(1) + ' center ' + v.center.x + ',' + v.center.z + ' size ' + v.size.x + 'x' + v.size.z + ' top ' + v.walkTopY + ' | ' + v.reason + ' | relaxed ' + ((v as any).relaxed ?? ''))
    for (const p of tiles) {
      const c = centre(p)
      const dx = c.x - hx, dz = c.z - hz
      if (Math.abs(dx) > CELL * 1.01 || Math.abs(dz) > CELL * 1.01) continue
      const hd = isRamp(p) ? highDirAt(p.type, p.r) : null
      console.log('   ' + (p.lat ? 's' : 'm') + ' ' + (p.kind ?? p.type) + ' r' + p.r + ' cell ' + p.x + ',' + p.z + ' d=(' + dx.toFixed(0) + ',' + dz.toFixed(0) + ') top ' + (p.y + DECK).toFixed(1) + ' (' + (p.y + DECK - v.walkTopY).toFixed(1) + ') arms ' + armsOf(p).join('') + (hd !== null ? ' high->' + hd : '') + (p.extra ? ' extra ' + p.extra.join('') : ''))
    }
  }
}
