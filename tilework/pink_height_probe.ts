import { CONFIG } from '../src/config'
import { startGenJob, Placed, CELL, MAZE_ORIGIN, STEP, MIN_Y, TILE_SCALE } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { dressLevel } from '../src/level/dress'
import { openingsAt, highDirAt, Dir, S, OPP, rotDir } from '../src/level/tiles'
import { findLevelVoids } from '../src/level/levelVoids'

const first = Number(process.argv[2] ?? 1), last = Number(process.argv[3] ?? 60)
const DECK = 0.25 * TILE_SCALE
const HALF = CELL / 2
const deckTopY = (l: number) => MIN_Y + l * STEP + DECK
const lvlOfY = (top: number) => Math.round((top - DECK - MIN_Y) / STEP)
const isRamp = (p: Placed) => p.type === 'ramp' && !p.kind
function armsOf(p: Placed): Dir[] {
  if (p.kind) { const s = rotDir(S, p.r); return [s, OPP[s]] }
  return [...new Set<Dir>([...openingsAt(p.type, p.r), ...(p.extra ?? [])])]
}
function halfArmTops(p: Placed, d: Dir): [number, number] {
  const t = p.y + DECK
  if (!isRamp(p)) return [t, t]
  return highDirAt(p.type, p.r) === d ? [t + STEP / 2, t + STEP] : [t, t + STEP / 2]
}
const SIDES: Array<[string, [number, number, Dir], [number, number, Dir]]> = [
  ['W', [-1, -1, 0], [-1, 0, 2]], ['E', [0, -1, 0], [0, 0, 2]],
  ['S', [-1, -1, 1], [0, -1, 3]], ['N', [-1, 0, 1], [0, 0, 3]],
]
const gen = (seed: number) => {
  const job = startGenJob(seed)
  let res = job.step(1e9)
  while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) return null
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
  if (CONFIG.dress.enabled) dressLevel(tiles, res.winning)
  return tiles
}
let total = 0, mism = 0
const lines: string[] = []
for (let seed = first; seed <= last; seed++) {
  const tiles = gen(seed)
  if (!tiles) { lines.push('seed ' + seed + ': gen failed'); continue }
  const r = findLevelVoids(tiles, seed, CONFIG.voids)
  for (const v of r.picks) {
    total++
    const lat = v.corner.lat
    const maps = new Map<string, number>()
    tiles.forEach((p, i) => { if ((p.lat ? 1 : 0) === lat) maps.set(p.x + ',' + p.z, i) })
    const frames: string[] = []
    const tops: number[] = []
    for (const [name, ...halves] of SIDES) {
      for (const [ox, oz, d] of halves) {
        const ti = maps.get((v.corner.a + ox) + ',' + (v.corner.b + oz))
        if (ti === undefined) continue
        const p = tiles[ti]
        if (!armsOf(p).includes(d)) continue
        const [t0, t1] = halfArmTops(p, d)
        tops.push(t0, t1)
        frames.push(name + ':' + (p.kind ?? p.type) + '@L' + lvlOfY(p.y + DECK) + (isRamp(p) ? '(ramp ' + t0.toFixed(2) + '-' + t1.toFixed(2) + ')' : ''))
      }
    }
    const tileTop = deckTopY(v.deckLevel)
    const levels = [...new Set(tops.map(t => Math.round(t * 100) / 100))].sort((a, b) => a - b)
    const higher = tops.filter(t => t > tileTop + 0.01).length
    const bad = higher > 0 || tops.some(t => Math.abs(t - tileTop) > 0.01 && !isRamp)
    const notFlush = !tops.some(t => Math.abs(t - tileTop) < 0.01) || higher > 0
    if (notFlush) mism++
    lines.push('seed ' + seed + ' L' + v.level + ' deckLevel L' + v.deckLevel + ' tileTop ' + tileTop.toFixed(2) + ' framing tops [' + levels.map(t => t.toFixed(2) + '/L' + lvlOfY(t)).join(', ') + '] ' + (notFlush ? 'MISMATCH' : 'ok') + ' | ' + frames.join(' ') + ' | ' + v.reason)
  }
}
console.log(lines.join('\n'))
console.log('TOTAL picks ' + total + ', mismatched ' + mism)
