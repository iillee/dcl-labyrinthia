// Headless check of keyOrb.pickKeySpot across seeds. Run: npx tsx tilework/keyorb_check.ts 1 30
import { CONFIG } from '../src/config'
import { startGenJob, Placed, CELL, MAZE_ORIGIN, TILE_SCALE } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { dressLevel } from '../src/level/dress'
import { findLevelVoids } from '../src/level/levelVoids'
import { pickLayer1Spawn } from '../src/level/spawn'
import { layerWaterLevel } from '../src/level/waterLevel'
import { pickKeySpot } from '../src/level/keyOrb'

const first = Number(process.argv[2] ?? 1), last = Number(process.argv[3] ?? 30)
const DECK = 0.25 * TILE_SCALE, HALF = CELL / 2
const ctr = (p: Placed) => ({ x: (p.x + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0), z: (p.z + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0) })
const gen = (seed: number) => {
  const job = startGenJob(seed)
  let res = job.step(1e9)
  while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) return null
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
  if (CONFIG.dress.enabled) dressLevel(tiles, res.winning)
  return { win: res.winning, tiles }
}
let n = 0, bad = 0, none = 0, notDet = 0, genFail = 0
const decks: Record<string, number> = {}
const rows: string[] = []
for (let seed = first; seed <= last; seed++) {
  const g = gen(seed)
  if (!g) { genFail++; rows.push('seed ' + seed + ': generation failed'); continue }
  n++
  const water = layerWaterLevel(g.tiles).y
  const s = pickKeySpot(g.tiles, g.win)
  const s2 = pickKeySpot(g.tiles, g.win)
  if (!s) { none++; rows.push('seed ' + seed + ' (win ' + g.win + '): NO SPOT'); continue }
  const issues: string[] = []
  const p = s.tile
  if (g.tiles[s.index] !== p) issues.push('index mismatch')
  if (p.type === 'ramp' && !p.kind) issues.push('ramp')
  if (p.kind) issues.push('transition')
  const deck = p.y + DECK
  if (Math.abs(deck - s.deck) > 1e-6) issues.push('deck mismatch')
  if (!(deck > water)) issues.push('deck ' + deck.toFixed(2) + ' NOT above water ' + water.toFixed(2))
  const c = ctr(p)
  if (Math.abs(c.x - s.x) > 1e-6 || Math.abs(c.z - s.z) > 1e-6) issues.push('not at tile centre')
  if (Math.abs(s.y - (deck + CONFIG.key.hover)) > 1e-6) issues.push('hover mismatch')
  const pinks = CONFIG.voids.enabled && CONFIG.voids.perLevel ? findLevelVoids(g.tiles, g.win).picks : []
  const nearPink = pinks.some(b => Math.abs(c.x - b.center.x) < b.size.x / 2 + HALF && Math.abs(c.z - b.center.z) < b.size.z / 2 + HALF)
  if (nearPink) issues.push('in/next to a pink zone')
  const sp = pickLayer1Spawn(g.tiles, g.win)?.tile
  const spawnD = sp ? Math.hypot(c.x - ctr(sp).x, c.z - ctr(sp).z) : -1
  if (sp && spawnD < CONFIG.key.spawnClear) issues.push('near spawn ' + spawnD.toFixed(0) + ' m')
  if (!s2 || s2.index !== s.index) { notDet++; issues.push('not deterministic') }
  if (issues.length) bad++
  const dl = ((deck - DECK) - 0).toFixed(2)
  decks[dl] = (decks[dl] ?? 0) + 1
  rows.push('seed ' + seed + (g.win !== seed ? ' (win ' + g.win + ')' : '') + ': (' + s.x.toFixed(1) + ', ' + s.y.toFixed(2) + ', ' + s.z.toFixed(1) + ') ' + p.type + (p.lat ? '/shifted' : '')
    + ' deck ' + deck.toFixed(2) + ' water ' + water.toFixed(2) + ' above ' + (deck - water).toFixed(2) + ' m, spawn ' + spawnD.toFixed(0) + ' m, ' + s.candidates + ' cands' + (issues.length ? '  !! ' + issues.join('; ') : '  ok'))
}
console.log(rows.join('\n'))
console.log('SUMMARY seeds ' + first + '..' + last + ': generated ' + n + ', genFail ' + genFail + ', no spot ' + none + ', with issues ' + bad + ', non-deterministic ' + notDet)
console.log('deck origin y histogram: ' + JSON.stringify(decks))