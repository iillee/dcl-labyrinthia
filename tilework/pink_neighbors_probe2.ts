import { CONFIG } from '../src/config'
import { startGenJob, Placed, CELL, MAZE_ORIGIN, STEP, MIN_Y, TILE_SCALE } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { dressLevel } from '../src/level/dress'
import { openingsAt, highDirAt, Dir, S, OPP, rotDir } from '../src/level/tiles'
import { findLevelVoids } from '../src/level/levelVoids'
import { layerWaterLevel } from '../src/level/waterLevel'
const DECK = 0.25 * TILE_SCALE
const isRamp = (p: Placed) => p.type === 'ramp' && !p.kind
function armsOf(p: Placed): Dir[] {
  if (p.kind) { const s = rotDir(S, p.r); return [s, OPP[s]] }
  return [...new Set<Dir>([...openingsAt(p.type, p.r), ...(p.extra ?? [])])]
}
function edgeTop(p: Placed, d: Dir): number {
  const t = p.y + DECK
  if (!isRamp(p)) return t
  return highDirAt(p.type, p.r) === d ? t + STEP : t
}
const SIDES: Array<[string, [number, number, Dir], [number, number, Dir]]> = [
  ['W', [-1, -1, 0], [-1, 0, 2]], ['E', [0, -1, 0], [0, 0, 2]],
  ['S', [-1, -1, 1], [0, -1, 3]], ['N', [-1, 0, 1], [0, 0, 3]],
]
const CORNERS: Array<[number, number]> = [[-1, -1], [0, -1], [-1, 0], [0, 0]]
export function gen(seed: number) {
  const job = startGenJob(seed)
  let res = job.step(1e9)
  while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) return null
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
  if (CONFIG.dress.enabled) dressLevel(tiles, res.winning)
  return tiles
}
const first = Number(process.argv[2] ?? 1), last = Number(process.argv[3] ?? 60)

const DECK2 = DECK
function tileCentre(p: Placed) {
  const half = CELL / 2
  return { x: p.x * CELL + MAZE_ORIGIN + (p.lat ? half : 0) + half, z: p.z * CELL + MAZE_ORIGIN + (p.lat ? half : 0) + half }
}
// deck height of tile p at plan point (x, z): flat = deck top; ramp = slope along its high direction
function heightAt(p: Placed, x: number, z: number): number {
  const t = p.y + DECK2
  if (!isRamp(p)) return t
  const c = tileCentre(p)
  const hd = highDirAt(p.type, p.r)
  // dir vectors: 0 W (-x), 1 S (-z), 2 E (+x), 3 N (+z)
  const dx = hd === 2 ? 1 : hd === 0 ? -1 : 0, dz = hd === 3 ? 1 : hd === 1 ? -1 : 0
  const along = (x - c.x) * dx + (z - c.z) * dz // -CELL/2 .. CELL/2
  return t + STEP * (along / CELL + 0.5)
}
for (let seed = first; seed <= last; seed++) {
  const tiles = gen(seed); if (!tiles) continue
  const r = findLevelVoids(tiles, seed, CONFIG.voids)
  for (const v of r.picks) {
    const halfT = 11 * TILE_SCALE * CONFIG.voids.pinkTileScale
    const cx = v.center.x, cz = v.center.z
    const hits: string[] = []
    let bad = 0
    // sample just outside each of the 4 edges of the pink tile footprint
    const edges: Array<[string, number, number, number, number]> = [
      ['W', cx - halfT - 1.0, cz, 0, 1], ['E', cx + halfT + 1.0, cz, 0, 1],
      ['S', cx, cz - halfT - 1.0, 1, 0], ['N', cx, cz + halfT + 1.0, 1, 0],
    ]
    for (const [nm, ex, ez, ax, az] of edges) {
      const samples: string[] = []
      for (const s of [-0.8, -0.4, 0, 0.4, 0.8]) {
        const x = ex + ax * s * halfT, z = ez + az * s * halfT
        let best: { p: Placed; h: number } | null = null
        for (const p of tiles) {
          const c = tileCentre(p)
          if (Math.abs(x - c.x) > CELL / 2 + 0.01 || Math.abs(z - c.z) > CELL / 2 + 0.01) continue
          const h = heightAt(p, x, z)
          if (h > v.walkTopY + 0.3) continue // something above, ignore
          if (!best || h > best.h) best = { p, h }
        }
        if (!best) samples.push('none')
        else samples.push(((best.p.lat ? 's' : '') + (best.p.kind ?? best.p.type)) + ':' + (best.h - v.walkTopY).toFixed(1))
      }
      const diffs = samples.filter(s => s !== 'none').map(s => Number(s.split(':')[1]))
      const step = diffs.some(d => Math.abs(d) > 0.3)
      if (step) bad++
      hits.push(nm + '[' + samples.join(' ') + ']' + (step ? '!' : ''))
    }
    console.log('seed ' + seed + ' L' + v.level + ' badEdges ' + bad + ' | ' + hits.join(' '))
  }
}
