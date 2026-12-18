
import { CONFIG } from '../src/config'
import { startGenJob, STEP, MIN_Y, TILE_SCALE } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { findLevelVoids, topDeckLevel } from '../src/level/levelVoids'
import { layerWaterLevel } from '../src/level/waterLevel'
import { pickLayer1Spawn } from '../src/level/spawn'
import { pickKeySpot } from '../src/level/keyOrb'
import { walkAdjacency } from '../src/level/peak'
import { openingsAt } from '../src/level/tiles'
const DECK = 0.25 * TILE_SCALE
const lvl = (p: any) => Math.round((p.y - MIN_Y) / STEP)
if (process.env.PF_OFF) (CONFIG as any).peakFirst.enabled = false
const from = Number(process.argv[2] ?? 1), to = Number(process.argv[3] ?? 60)
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
const timeOnly = process.argv[4] === 'time'
const times: number[] = [], genTimes: number[] = []
const C: Record<string, number> = {}
const inc = (k: string) => C[k] = (C[k] ?? 0) + 1
for (let seed = from; seed <= to; seed++) {
  const t0 = Date.now()
  const job = startGenJob(seed); let res: any = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  const t1 = Date.now()
  const sh = addShiftedLayer(res.tiles, res.winning)
  const t2 = Date.now()
  times.push(t2 - t1); genTimes.push(t1 - t0)
  if (timeOnly) continue
  const tiles: any[] = sh.tiles
  const pk = sh.stats.peak
  const peak = tiles.filter(p => p.peak)
  const top = topDeckLevel(tiles)
  const w = layerWaterLevel(tiles)
  const adj = walkAdjacency(tiles as any)
  // Layer 1 = tiles with deck (or ramp top) at L8/L9
  const L1 = tiles.filter(p => lvl(p) + (p.type === 'ramp' && !p.kind ? 1 : 0) >= 8)
  const dryL1 = L1.every(p => p.peak)
  // components of L1 via adjacency restricted to L1
  const s1 = new Set(L1); const seen = new Set<any>(); let comps = 0
  for (const p of L1) { if (seen.has(p)) continue; comps++; const st = [p]; seen.add(p); while (st.length) { const c = st.pop(); for (const n of adj.get(c) ?? []) if (s1.has(n) && !seen.has(n)) { seen.add(n); st.push(n) } } }
  // reach from L1 to a non-peak tile with deck top above drained water (108.65)
  const reach = new Set<any>(); const st = [...peak]; peak.forEach(p => reach.add(p))
  let down = false, downDry = false
  while (st.length) { const c = st.pop(); for (const n of adj.get(c) ?? []) if (!reach.has(n)) { reach.add(n); if (!n.peak) { down = true; if (n.y + DECK > w.y - 64.6) downDry = true; continue } st.push(n) } }
  // pink zone level 0
  const lv = findLevelVoids(tiles, res.winning)
  const pz: any = lv.picks.find(v => v.level === 0)
  let pinkOk = false, pinkInfo = 'none'
  if (pz) {
    const c = pz.corner
    const four = c.lat ? [] : [[c.a - 1, c.b - 1], [c.a, c.b - 1], [c.a - 1, c.b], [c.a, c.b]].map(([x, z]) => tiles.find(p => !p.lat && !p.kind && p.x === x && p.z === z))
    pinkOk = !c.lat && four.every(p => p && p.peak && p.type !== 'ramp' && Math.abs(p.y - four[0].y) < 0.01) && !tiles.some(p => p.lat && p.x === c.a - 1 && p.z === c.b - 1)
    pinkInfo = (c.lat ? 's' : 'm') + c.a + ',' + c.b + ' L' + pz.deckLevel + (pz.relaxed ? ' relaxed:' + pz.relaxed : '')
  }
  const spn = pickLayer1Spawn(tiles, res.winning)
  const spawnOk = !!spn && !!(spn.tile as any).peak && spn.tile.y + DECK > w.y
  const key = pickKeySpot(tiles, res.winning)
  const keyOk = !!key && !!(key.tile as any).peak && key.deck > w.y
  const keyInPink = !!key && !!pz && Math.abs(key.x - pz.center.x) < pz.size.x / 2 && Math.abs(key.z - pz.center.z) < pz.size.z / 2
  const ok = pk?.ok && comps === 1 && dryL1 && down && downDry && pinkOk && spawnOk && keyOk && !keyInPink && top === 9 && Math.abs(w.y - 173.25) < 0.05
  for (const [k, v] of Object.entries({ peakOk: pk?.ok, l1one: comps === 1, l1allPeak: dryL1, down, downDry, pinkOk, spawnOk, keyOk, keyNotInPink: !keyInPink, top9: top === 9, water17325: Math.abs(w.y - 173.25) < 0.05, ALL: ok })) if (v) inc(k)
  console.log('seed ' + seed + (ok ? ' OK ' : ' FAIL ') + 'tiers ' + sh.stats.tiersBuilt + ' ' + (t2 - t1) + 'ms | peak ' + JSON.stringify(pk) + ' | top L' + top + ' water ' + w.y.toFixed(2) + ' | L1 comps ' + comps + ' | down ' + down + '/' + downDry + ' | pink ' + pinkInfo + ' ' + pinkOk + ' | spawn L' + (spn ? lvl(spn.tile) : '-') + ' ' + spawnOk + ' | key L' + (key ? lvl(key.tile) : '-') + ' ' + keyOk + ' cands ' + (key?.candidates ?? 0))
}
console.log('COUNTS ' + JSON.stringify(C) + ' of ' + (to - from + 1))
console.log('tiers ms median ' + med(times) + ' max ' + Math.max(...times) + ' | main gen ms median ' + med(genTimes) + ' max ' + Math.max(...genTimes))

