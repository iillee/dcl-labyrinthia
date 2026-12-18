import { CONFIG } from '../src/config'
import { startGenJob, Placed, STEP, MIN_Y, TILE_SCALE } from '../src/level/generator'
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
for (let seed = first; seed <= last; seed++) {
  const tiles = gen(seed); if (!tiles) continue
  const r = findLevelVoids(tiles, seed, CONFIG.voids)
  const water = layerWaterLevel(tiles).y
  for (const v of r.picks) {
    const lat = v.corner.lat
    const maps = new Map<string, number>()
    tiles.forEach((p, i) => { if ((p.lat ? 1 : 0) === lat) maps.set(p.x + ',' + p.z, i) })
    const desc: string[] = []
    let sameTiles = 0, sameHalves = 0, halves = 0
    const tilesSeen = new Set<number>()
    for (const [name, ...hh] of SIDES) for (const [ox, oz, d] of hh) {
      const ti = maps.get((v.corner.a + ox) + ',' + (v.corner.b + oz))
      if (ti === undefined) continue
      const p = tiles[ti]
      if (!armsOf(p).includes(d)) continue
      halves++
      const h = edgeTop(p, d)
      const same = Math.abs(h - v.walkTopY) < 0.05
      if (same) { sameHalves++; tilesSeen.add(ti) }
      desc.push(name + ':' + (p.kind ?? p.type) + (isRamp(p) ? '(ramp)' : '') + '=' + (h - v.walkTopY).toFixed(1) + (same ? '*' : ''))
    }
    sameTiles = tilesSeen.size
    // corner tiles present at all
    let present = 0
    for (const [ox, oz] of CORNERS) if (maps.has((v.corner.a + ox) + ',' + (v.corner.b + oz))) present++
    console.log('seed ' + seed + ' L' + v.level + ' top ' + v.walkTopY.toFixed(2) + ' water ' + water.toFixed(2) + (v.walkTopY > water ? ' above' : ' UNDER') + ' sides ' + v.sides + ' sameLevelTiles ' + sameTiles + ' sameHalves ' + sameHalves + '/' + halves + ' cornerTiles ' + present + (v.relaxed ? ' relaxed[' + v.relaxed + ']' : '') + ' | ' + desc.join(' '))
  }
}
