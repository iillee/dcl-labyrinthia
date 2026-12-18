
import { startGenJob, STEP, MIN_Y, TILE_SCALE, CELL, MAZE_ORIGIN } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { findLevelVoids } from '../src/level/levelVoids'
import { layerWaterLevel } from '../src/level/waterLevel'
import { pickLayer1Spawn } from '../src/level/spawn'
import { pickKeySpot } from '../src/level/keyOrb'
import { openingsAt, rotDir, S } from '../src/level/tiles'
const lvl = (p: any) => Math.round((p.y - MIN_Y) / STEP)
function gen(seed: number) {
  const job = startGenJob(seed); let res: any = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  const sh = addShiftedLayer(res.tiles, res.winning); return { sh, win: res.winning }
}
let pick = 0
for (let s = 4; s <= 60 && !pick; s++) { const { sh, win } = gen(s); const pk = sh.stats.peak!; const pz: any = findLevelVoids(sh.tiles, win).picks.find(v => v.level === 0); if (pk.connectLevel === 7 && pk.connectLen >= 3 && pk.connectLen <= 8 && pz && pz.deckLevel === 8) pick = s }
const out: any[] = []
for (const seed of [1, 2, 3, pick]) {
  const { sh, win } = gen(seed)
  const tiles: any[] = sh.tiles
  const peakOrd = tiles.filter(p => p.peak).sort((a, b) => a.order - b.order)
  const tmpl = new Set(peakOrd.slice(0, 11))
  const w = layerWaterLevel(tiles)
  const lv = findLevelVoids(tiles, win)
  const sp = pickLayer1Spawn(tiles, win)
  const key = pickKeySpot(tiles, win)
  out.push({ seed, win, peak: sh.stats.peak, water: w.y, drained: w.y - 3 * STEP,
    tiles: tiles.map(p => ({ cx: (p.x + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0), cz: (p.z + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0), y: p.y, lvl: lvl(p), type: p.type, kind: p.kind ?? null, opens: p.kind ? [rotDir(S, p.r)] : [...openingsAt(p.type, p.r)], l1: tmpl.has(p) ? 1 : 0, con: p.peak && !tmpl.has(p) ? 1 : 0 })),
    pink: lv.picks.map((v: any) => ({ level: v.level, deck: v.deckLevel, x: v.center.x, z: v.center.z, sx: v.size.x, sz: v.size.z, top: v.walkTopY })),
    spawn: sp ? { ...sp.pos, deck: sp.deckLevel } : null, key: key ? { x: key.x, y: key.y, z: key.z, deck: key.deck } : null })
}
console.log('JSON>' + JSON.stringify(out))
