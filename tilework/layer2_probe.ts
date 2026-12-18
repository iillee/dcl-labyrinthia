
import { CONFIG } from '../src/config'
import { startGenJob, Placed, STEP, MIN_Y, TILE_SCALE, CELL, MAZE_ORIGIN } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { dressLevel } from '../src/level/dress'
import { openingsAt, Dir, S, OPP, rotDir } from '../src/level/tiles'
import { findLevelVoids, topDeckLevel } from '../src/level/levelVoids'
import { findVoidCandidates } from '../src/level/voids'
import { layerWaterLevel } from '../src/level/waterLevel'
if (process.env.PF_OFF) (CONFIG as any).peakFirst.enabled = false
const DECK = 0.25 * TILE_SCALE
function armsOf(p: Placed): Dir[] { if (p.kind) { const s = rotDir(S, p.r); return [s, OPP[s]] } return [...new Set<Dir>([...openingsAt(p.type, p.r), ...(p.extra ?? [])])] }
const isRamp = (p: Placed) => p.type === 'ramp' && !p.kind
const SIDES: Array<[string, [number, number, Dir], [number, number, Dir]]> = [['W', [-1, -1, 0], [-1, 0, 2]], ['E', [0, -1, 0], [0, 0, 2]], ['S', [-1, -1, 1], [0, -1, 3]], ['N', [-1, 0, 1], [0, 0, 3]]]
function flatSame(tiles: Placed[], v: any) {
  const lat = v.corner.lat; const m = new Map<string, number>()
  tiles.forEach((p, i) => { if ((p.lat ? 1 : 0) === lat) m.set(p.x + ',' + p.z, i) })
  let n = 0
  for (const [ox, oz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
    const ti = m.get((v.corner.a + ox) + ',' + (v.corner.b + oz)); if (ti === undefined) continue
    const p = tiles[ti]
    if (isRamp(p) || Math.abs(p.y + DECK - v.walkTopY) > 0.05) continue
    let reaches = false
    for (const [, ...hh] of SIDES) for (const [hx, hz, d] of hh) if (hx === ox && hz === oz && armsOf(p).includes(d)) reaches = true
    if (reaches) n++
  }
  return n
}
const from = Number(process.argv[2] ?? 1), to = Number(process.argv[3] ?? 60)
const dist: Record<string, number> = {}
for (let seed = from; seed <= to; seed++) {
  const job = startGenJob(seed); let res: any = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) { console.log('seed ' + seed + ' no level'); continue }
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
  if (CONFIG.dress.enabled) dressLevel(tiles, res.winning)
  const top = topDeckLevel(tiles)
  const r = findLevelVoids(tiles, res.winning)
  const w = layerWaterLevel(tiles).y
  const drained = w - CONFIG.water.drainLevels * STEP
  const band = CONFIG.voids.levelBands[1]
  const lo = top - band[1], hi = top - band[0]
  const cands = findVoidCandidates(tiles, res.winning, { ...CONFIG.voids, minQuality: -1, bonusQuality: -1, targetCount: 999, maxCount: 999, minSpacing: 0 } as any).filter((v: any) => v.deckLevel >= lo && v.deckLevel <= hi)
  const cs = cands.map((v: any) => flatSame(tiles, v))
  const pick: any = r.picks.find((v: any) => v.level === 1)
  const key = (pick ? 'pick flat' + flatSame(tiles, pick) : 'nopick') + ' | cands ' + cands.length + ' max ' + (cs.length ? Math.max(...cs) : '-')
  dist[key] = (dist[key] ?? 0) + 1
  console.log('seed ' + seed + ' top L' + top + ' water ' + w.toFixed(2) + ' drained ' + drained.toFixed(2) + ' L2band L' + lo + '-L' + hi + ' | ' + r.picks.map((v: any) => 'lv' + v.level + '@L' + v.deckLevel + '/' + v.walkTopY.toFixed(1) + ' f' + flatSame(tiles, v) + (v.relaxed ? ' R' : '')).join(' ') + ' | L2 cands ' + cands.map((v: any) => 'L' + v.deckLevel + 'f' + flatSame(tiles, v)).join(',') + (pick ? ' | pick dry ' + (pick.walkTopY - 1.5 > drained) : ''))
}
console.log('DIST ' + JSON.stringify(dist))
