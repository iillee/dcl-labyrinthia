import { CONFIG } from '../src/config'
import { startGenJob, Placed, STEP, MIN_Y, TILE_SCALE } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { dressLevel } from '../src/level/dress'
import { openingsAt, highDirAt, Dir, S, OPP, rotDir } from '../src/level/tiles'
import { findLevelVoids } from '../src/level/levelVoids'
const first = Number(process.argv[2] ?? 1), last = Number(process.argv[3] ?? 60)
const DECK = 0.25 * TILE_SCALE
const deckTopY = (l: number) => MIN_Y + l * STEP + DECK
const isRamp = (p: Placed) => p.type === 'ramp' && !p.kind
function armsOf(p: Placed): Dir[] {
  if (p.kind) { const s = rotDir(S, p.r); return [s, OPP[s]] }
  return [...new Set<Dir>([...openingsAt(p.type, p.r), ...(p.extra ?? [])])]
}
/** Height of the walkway surface where the half-arm meets the hole (its outer end). */
function edgeTop(p: Placed, d: Dir): number {
  const t = p.y + DECK
  if (!isRamp(p)) return t
  return highDirAt(p.type, p.r) === d ? t + STEP : t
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
const hist: Record<string, number> = {}
for (let seed = first; seed <= last; seed++) {
  const tiles = gen(seed)
  if (!tiles) continue
  const r = findLevelVoids(tiles, seed, CONFIG.voids)
  for (const v of r.picks) {
    total++
    const lat = v.corner.lat
    const maps = new Map<string, number>()
    tiles.forEach((p, i) => { if ((p.lat ? 1 : 0) === lat) maps.set(p.x + ',' + p.z, i) })
    const edges: string[] = []
    const hs: number[] = []
    for (const [name, ...halves] of SIDES) for (const [ox, oz, d] of halves) {
      const ti = maps.get((v.corner.a + ox) + ',' + (v.corner.b + oz))
      if (ti === undefined) continue
      const p = tiles[ti]
      if (!armsOf(p).includes(d)) continue
      const h = edgeTop(p, d)
      hs.push(h)
      edges.push(name + ':' + (p.kind ?? p.type) + '=' + h.toFixed(2))
    }
    const tileTop = (process.env.AFTER ? (v.walkTopY ?? deckTopY(v.deckLevel)) : deckTopY(v.deckLevel))
    const counts = new Map<number, number>()
    for (const h of hs) { const k = Math.round(h * 100) / 100; counts.set(k, (counts.get(k) ?? 0) + 1) }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])
    const mode = sorted[0][0]
    const max = Math.max(...hs)
    const diff = Math.round((mode - tileTop) * 100) / 100
    const key = diff.toFixed(2) + (Math.abs(mode - max) > 0.01 ? ' (mode!=max)' : '')
    hist[key] = (hist[key] ?? 0) + 1
    if (Math.abs(diff) > 0.01) mism++
    console.log('seed ' + seed + ' L' + v.level + ' tileTop ' + tileTop.toFixed(2) + ' mode ' + mode.toFixed(2) + ' max ' + max.toFixed(2) + (Math.abs(diff) > 0.01 ? ' MISMATCH' : ' ok') + ' | ' + edges.join(' '))
  }
}
console.log('hist ' + JSON.stringify(hist))
console.log('MODE ' + (process.env.AFTER ? 'after' : 'before')); console.log('TOTAL picks ' + total + ', mismatched ' + mism)

