
import { CONFIG } from '../src/config'
import { startGenJob, STEP, MIN_Y, TILE_SCALE, CELL, MAZE_ORIGIN } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { planLayer2 } from '../src/level/keyOrb'
import { walkAdjacency } from '../src/level/peak'
import { findLevelVoids } from '../src/level/levelVoids'
const DECK = 0.25 * TILE_SCALE
const lvl = (y: number) => Math.round((y - MIN_Y) / STEP)
for (const seed of [7, 42]) {
  const job = startGenJob(seed); let res: any = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  const tiles: any[] = addShiftedLayer(res.tiles, res.winning).tiles
  const plan = planLayer2(tiles, res.winning)
  const z: any = plan.zone
  const drained = plan.drainedWater
  const adj = walkAdjacency(tiles as any)
  const lv = lvl(z.walkTopY - DECK)
  const same = tiles.filter(p => lvl(p.y) === lv)
  const flatSame = same.filter(p => !(p.type === 'ramp' && !p.kind) && !p.kind)
  const dry = tiles.filter(p => p.y + DECK > drained + 0.05 && !(p.type === 'ramp' && !p.kind) && !p.kind)
  const byLvl: Record<string, number> = {}
  for (const p of dry) byLvl['L' + lvl(p.y)] = (byLvl['L' + lvl(p.y)] ?? 0) + 1
  // connectivity of framing tiles
  const half = 11 * TILE_SCALE + CELL / 2
  const frame = tiles.filter(p => { const x = (p.x + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0), zz = (p.z + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0); return Math.abs(x - z.center.x) <= half + CELL / 2 && Math.abs(zz - z.center.z) <= half + CELL / 2 && Math.abs(p.y + DECK - z.walkTopY) < STEP * 0.5 + 0.1 })
  const seen = new Set<any>(frame); const st = [...frame]
  while (st.length) { const c = st.pop(); for (const n of adj.get(c) ?? []) if (!seen.has(n) && n.y + DECK > drained + 0.05) { seen.add(n); st.push(n) } }
  const reachFlatDry = [...seen].filter((p: any) => !(p.type === 'ramp' && !p.kind) && !p.kind)
  console.log('seed ' + seed + ' zone lv' + z.level + ' top ' + z.walkTopY.toFixed(2) + ' deckLvl L' + lv + ' corner ' + JSON.stringify(z.corner) + ' | tiles on L' + lv + ': ' + same.length + ' flat ' + flatSame.length + ' | framing ' + frame.length + ' | reachable dry ' + seen.size + ' flat ' + reachFlatDry.length + ' levels ' + JSON.stringify(reachFlatDry.reduce((a: any, p: any) => { a['L' + lvl(p.y)] = (a['L' + lvl(p.y)] ?? 0) + 1; return a }, {})) + ' | dry flat by level ' + JSON.stringify(byLvl))
  console.log('  picks ' + findLevelVoids(tiles, res.winning).picks.map((v: any) => 'lv' + v.level + '@' + v.walkTopY.toFixed(1)).join(' '))
}
