import { CONFIG } from '../src/config'
import { startGenJob, Placed, STEP, MIN_Y, TILE_SCALE, CELL, MAZE_ORIGIN } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { dressLevel } from '../src/level/dress'
import { openingsAt, highDirAt, Dir, S, OPP, rotDir, DX, DZ } from '../src/level/tiles'
import { findLevelVoids } from '../src/level/levelVoids'
import { layerWaterLevel } from '../src/level/waterLevel'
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
const SIDES: Array<[string, [number, number, Dir], [number, number, Dir]]> = [
  ['W', [-1, -1, 0], [-1, 0, 2]], ['E', [0, -1, 0], [0, 0, 2]],
  ['S', [-1, -1, 1], [0, -1, 3]], ['N', [-1, 0, 1], [0, 0, 3]],
]
function flatSame(tiles: Placed[], v: any) {
  const lat = v.corner.lat
  const m = new Map<string, number>()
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
// edge sampling (probe4 method)
function centre(p: Placed) { return { x: p.x * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0) + HALF, z: p.z * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0) + HALF } }
function heightAt(p: Placed, x: number, z: number) {
  const t = p.y + DECK
  if (!isRamp(p)) return t
  const c = centre(p), hd = highDirAt(p.type, p.r) as number
  const along = (x - c.x) * DX[hd] + (z - c.z) * DZ[hd]
  return t + STEP * (along / CELL + 0.5)
}
function badEdges(tiles: Placed[], v: any) {
  const halfT = 11 * TILE_SCALE * CONFIG.voids.pinkTileScale
  const cx = v.center.x, cz = v.center.z
  let bad = 0
  const edges = [['W', cx - halfT - 1, cz, 0, 1], ['E', cx + halfT + 1, cz, 0, 1], ['S', cx, cz - halfT - 1, 1, 0], ['N', cx, cz + halfT + 1, 1, 0]] as any[]
  for (const [, ex, ez, ax, az] of edges) {
    let step = false
    for (const s of [-0.8, -0.4, 0, 0.4, 0.8]) {
      const x = ex + ax * s * halfT, z = ez + az * s * halfT
      let best: number | null = null
      for (const p of tiles) {
        const c = centre(p)
        if (Math.abs(x - c.x) > HALF + 0.01 || Math.abs(z - c.z) > HALF + 0.01) continue
        const h = heightAt(p, x, z)
        if (h > v.walkTopY + 0.3) continue
        if (best === null || h > best) best = h
      }
      if (best !== null && Math.abs(best - v.walkTopY) > 0.3) step = true
    }
    if (step) bad++
  }
  return bad
}
const water = (CONFIG as any).water
const first = Number(process.argv[2] ?? 1), last = Number(process.argv[3] ?? 60)
const counts: number[] = [], aboves: number[] = []
let l1 = 0, badPicks = 0, viol = 0
for (let seed = first; seed <= last; seed++) {
  const tiles = gen(seed); if (!tiles) { console.log('seed ' + seed + ' NO LEVEL'); continue }
  const r = findLevelVoids(tiles, seed, CONFIG.voids)
  const wl = layerWaterLevel(tiles).y
  let above = 0
  const desc = r.picks.map((v: any) => {
    const ab = v.walkTopY > wl; if (ab) above++
    const fs = flatSame(tiles, v); if (fs < 3) viol++
    const be = badEdges(tiles, v); if (be) badPicks++
    return 'L' + v.level + '@' + v.walkTopY.toFixed(1) + (ab ? '' : '(under)') + ' flat' + fs + ' badE' + be + (v.relaxed ? ' relaxed[' + v.relaxed + ']' : '')
  })
  counts.push(r.picks.length); aboves.push(above)
  if (r.picks.some((v: any) => v.level === 0)) l1++
  console.log('seed ' + seed + ' picks ' + r.picks.length + ' above ' + above + ' missing [' + r.missing.join(',') + '] water ' + wl.toFixed(2) + ' | ' + desc.join(' | '))
}
const st = (a: number[]) => 'min ' + Math.min(...a) + ' avg ' + (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) + ' max ' + Math.max(...a)
console.log('SUMMARY seeds ' + counts.length + ' | with Layer1 pick ' + l1 + ' | picks/seed ' + st(counts) + ' | above-water/seed ' + st(aboves) + ' | seeds with 0 picks ' + counts.filter(c => c === 0).length + ' | picks violating flat>=3: ' + viol + ' | picks with sampled bad edge: ' + badPicks)
