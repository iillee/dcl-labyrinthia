
import { startGenJob, Placed, STEP, MIN_Y, TILE_SCALE } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { findLevelVoids, topDeckLevel, LevelVoid } from '../src/level/levelVoids'
import { layerWaterLevel } from '../src/level/waterLevel'
import { pickLayer1Spawn } from '../src/level/spawn'
import { deckTopY } from '../src/level/voidMarkers'
import { CONFIG } from '../src/config'
const DECK = 0.25 * TILE_SCALE
const lvl = (p: Placed) => Math.round((p.y - MIN_Y) / STEP)
let n = 0, flushBad = 0, wet = 0, spawnWet = 0, spawnOff = 0, minClear = 1e9
const deckHist: Record<string, number> = {}, rows: string[] = []
for (let seed = 1; seed <= 200; seed++) {
  const job = startGenJob(seed); let res = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) continue
  n++
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
  const top = topDeckLevel(tiles)
  const lv = findLevelVoids(tiles, res.winning, CONFIG.voids)
  const parts: string[] = []
  for (const v of lv.picks as LevelVoid[]) {
    const markerTop = deckTopY(v.deckLevel)          // what voidMarkers.ts now draws as the box top
    const oldTop = v.center.y + v.size.y / 2
    // deck top surfaces of tiles on that deck level (flat tiles at deckLevel, or ramp tops reaching it)
    const surf = tiles.filter(p => lvl(p) === v.deckLevel || (p.type === 'ramp' && !p.kind && lvl(p) + 1 === v.deckLevel)).map(p => p.y + DECK + (p.type === 'ramp' && !p.kind && lvl(p) + 1 === v.deckLevel ? STEP : 0))
    const match = surf.some(y => Math.abs(y - markerTop) < 0.01)
    if (!match) flushBad++
    parts.push('Layer ' + (v.level + 1) + ' L' + v.deckLevel + ': box top ' + markerTop.toFixed(2) + ' vs deck top ' + (surf.length ? surf[0].toFixed(2) : 'none') + ' (was ' + oldTop.toFixed(2) + ')' + (match ? '' : ' MISMATCH'))
  }
  const w = layerWaterLevel(tiles)
  deckHist['L' + w.deck] = (deckHist['L' + w.deck] ?? 0) + 1
  // Layer 1 and Layer 2 = decks top-3 .. top
  const l12 = tiles.filter(p => lvl(p) >= top - 3)
  const lowTop = Math.min(...l12.map(p => p.y + DECK))
  minClear = Math.min(minClear, lowTop - w.y)
  if (lowTop - w.y <= 0) wet++
  const s = pickLayer1Spawn(tiles, res.winning)!
  if (s.pos.y - 1 - w.y <= 0) spawnWet++
  if (Math.abs((s.pos.y - 1) - (s.tile.y + DECK)) > 0.01) spawnOff++
  if ([1, 2, 3, 6, 16, 20, 86].includes(seed) || w.deck !== top - 3) rows.push('seed ' + seed + ': top L' + top + ' | water y ' + w.y.toFixed(2) + ', target deck L' + (top - 3) + ' top ' + deckTopY(top - 3).toFixed(2) + ', used L' + w.deck + ' top ' + deckTopY(w.deck).toFixed(2) + ', gap ' + w.gap.toFixed(2) + ' | lowest Layer1-2 surface ' + lowTop.toFixed(2) + ' | spawn surface ' + (s.pos.y - 1).toFixed(2) + ' on L' + s.deckLevel + '\n    ' + parts.join('\n    ') + '\n    ' + w.note)
}
console.log('seeds', n, '| pink boxes whose top != a deck top surface of their deckLevel:', flushBad)
console.log('water target deck used:', JSON.stringify(deckHist), '| seeds with Layer 1/2 surface at/under water:', wet, '| min Layer1-2 clearance above water:', minClear.toFixed(2), 'm')
console.log('spawn surface at/under water:', spawnWet, '| spawn not 1 m above its tile deck top:', spawnOff)
console.log(rows.join('\n'))

