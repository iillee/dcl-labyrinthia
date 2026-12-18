// Peak probe: dump generated layouts + Layer 1 stats. Usage: npx tsx tilework/peak_probe.ts <from> <count> <out.json> [seeds...]
import { writeFileSync } from 'fs'
import { startGenJob, generateWithRetry, Placed, CELL, MAZE_ORIGIN, STEP, MIN_Y, TILE_SCALE } from '../src/level/generator'
import { addShiftedLayer, mainEdge, shiftEdge } from '../src/level/shift'
import { findLevelVoids, topDeckLevel } from '../src/level/levelVoids'
import { layerWaterLevel } from '../src/level/waterLevel'
import { pickLayer1Spawn } from '../src/level/spawn'
import { openingsAt, highDirAt, rotDir, OPP, DX, DZ, S } from '../src/level/tiles'
import { CONFIG } from '../src/config'
import { generatePeakLevel, checkPeak } from '../src/level/peak'

export const lvl = (p: Placed) => Math.round((p.y - MIN_Y) / STEP)
export const centre = (p: Placed) => ({ x: (p.x + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0), z: (p.z + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0) })
const r3 = (y: number) => Math.round(y * 1000) / 1000
const eq = (a: number, b: number) => Math.abs(a - b) < 0.01
const edgeY = (p: Placed, d: number) => r3(p.y + (highDirAt(p.type as any, p.r) === d ? STEP : 0))

/** Walkable adjacency, same rules as scripts/shift-test.ts connectivity. */
export function adjacency(tiles: Placed[]): Map<Placed, Set<Placed>> {
  const adj = new Map<Placed, Set<Placed>>(); tiles.forEach(p => adj.set(p, new Set()))
  const link = (a: Placed, b: Placed) => { adj.get(a)!.add(b); adj.get(b)!.add(a) }
  const mainAt = new Map<string, Placed>(), shAt = new Map<string, Placed>()
  for (const p of tiles) (p.lat ? shAt : mainAt).set(p.x + ',' + p.z, p)
  const isT = (p?: Placed) => !!p && !!p.kind
  for (const p of tiles) {
    if (p.kind) {
      const sd = rotDir(S, p.r), f = OPP[sd]
      const n = mainAt.get((p.x + DX[sd]) + ',' + (p.z + DZ[sd]))
      if (n && !isT(n) && openingsAt(n.type, n.r).has(OPP[sd]) && eq(edgeY(n, OPP[sd]), p.y)) link(p, n)
      const corner = (side: number) => { const ox = DX[f] + DX[side], oz = DZ[f] + DZ[side]; return shAt.get((p.x + (ox > 0 ? 0 : -1)) + ',' + (p.z + (oz > 0 ? 0 : -1))) }
      const right = rotDir(f, 1), left = rotDir(f, 3)
      if (p.kind === 'transition-b') {
        for (const [T, s] of [[corner(right), left], [corner(left), right]] as Array<[Placed | undefined, number]>)
          if (T && T.type !== 'ramp' && eq(T.y, p.y) && openingsAt(T.type, T.r).has(s as any)) link(p, T)
      } else {
        const T = p.mirror ? corner(left) : corner(right), side = p.mirror ? right : left
        if (T && T.type !== 'ramp' && eq(T.y, p.y) && (T.extra ?? []).includes(side) && !openingsAt(T.type, T.r).has(side)) link(p, T)
      }
      continue
    }
    const at = p.lat ? shAt : mainAt
    for (const d of openingsAt(p.type, p.r)) {
      const q = at.get((p.x + DX[d]) + ',' + (p.z + DZ[d]))
      if (q && !isT(q) && openingsAt(q.type, q.r).has(OPP[d]) && eq(edgeY(q, OPP[d]), edgeY(p, d))) link(p, q)
    }
  }
  return adj
}

export function components(nodes: Placed[], adj: Map<Placed, Set<Placed>>): Placed[][] {
  const set = new Set(nodes), seen = new Set<Placed>(), out: Placed[][] = []
  for (const n of nodes) {
    if (seen.has(n)) continue
    const comp: Placed[] = [n]; seen.add(n)
    for (let i = 0; i < comp.length; i++) for (const m of adj.get(comp[i])!) if (set.has(m) && !seen.has(m)) { seen.add(m); comp.push(m) }
    out.push(comp)
  }
  return out.sort((a, b) => b.length - a.length)
}

export function genSeed(seed: number, peak = false) {
  if (peak) {
    const t0 = Date.now()
    const pl = generatePeakLevel(seed)
    if (!pl.res || !pl.shift || pl.winning === null) return null
    return { win: pl.winning, retries: pl.winning - seed, tiles: pl.shift.tiles, stats: pl.shift.stats, genMs: pl.res.ms, stackMs: pl.ms, tries: pl.tries, rejected: pl.rejected, passed: pl.passed, totalMs: Date.now() - t0 }
  }
  const t0 = Date.now()
  const job = startGenJob(seed); let res = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) return null
  const t1 = Date.now()
  const sh = addShiftedLayer(res.tiles, res.winning)
  const ck = checkPeak(sh.tiles)
  return { win: res.winning, retries: res.winning - seed, tiles: sh.tiles, stats: sh.stats, genMs: res.ms, stackMs: Date.now() - t0, tries: 1, rejected: 0, passed: ck.ok, totalMs: Date.now() - t0 }
}

export function analyse(seed: number, g: NonNullable<ReturnType<typeof genSeed>>) {
  const tiles = g.tiles
  const top = topDeckLevel(tiles)
  const w = layerWaterLevel(tiles)
  const DECK = 0.25 * TILE_SCALE
  const lv = findLevelVoids(tiles, g.win, CONFIG.voids)
  const pink = lv.picks.map(v => ({ level: v.level, deck: v.deckLevel, x: v.center.x, z: v.center.z, sx: v.size.x, sz: v.size.z }))
  const p1 = pink.find(v => v.level === 0) ?? null
  const s = pickLayer1Spawn(tiles, g.win, p1 ? { x: p1.x, z: p1.z, sx: p1.sx, sz: p1.sz } : null)
  const adj = adjacency(tiles)
  const band = CONFIG.voids.levelBands[0]
  const l1lo = top - Math.max(band[0], band[1])
  const isRamp = (p: Placed) => p.type === 'ramp' && !p.kind
  // Layer 1 = tiles whose deck level is in the top band (ramps count by their lower end or top end)
  const inL1 = (p: Placed) => lvl(p) >= l1lo || (isRamp(p) && lvl(p) + 1 >= l1lo)
  const l1 = tiles.filter(inL1)
  const comps = components(l1, adj)
  // dry = any walking surface above water
  const dry = tiles.filter(p => p.y + DECK + (isRamp(p) ? STEP : 0) > w.y)
  const dryComps = components(dry, adj)
  const topFlat = tiles.filter(p => lvl(p) === top && !isRamp(p) && !p.kind)
  const topAll = tiles.filter(p => lvl(p) === top || (isRamp(p) && lvl(p) + 1 === top))
  const bb = (arr: Placed[]) => {
    if (!arr.length) return { w: 0, d: 0 }
    const xs = arr.map(p => centre(p).x), zs = arr.map(p => centre(p).z)
    return { w: Math.round(Math.max(...xs) - Math.min(...xs) + CELL), d: Math.round(Math.max(...zs) - Math.min(...zs) + CELL) }
  }
  const l1flat = l1.filter(p => !isRamp(p) && !p.kind)
  const side = (arr: Placed[]) => { const b = bb(arr); return Math.max(b.w, b.d) }
  const tierL1: any = {}
  for (let t = 0; t <= 5; t++) { const arr = l1flat.filter(p => (p.tier ?? 0) === t); tierL1[t] = { n: arr.length, side: side(arr) } }
  const early = l1flat.filter(p => (p.tier ?? 0) <= 2), late = l1flat.filter(p => (p.tier ?? 0) >= 3)
  return {
    seed, win: g.win, retries: g.retries, top, water: +w.y.toFixed(2), waterDeck: w.deck, tiers: g.stats.tiersBuilt,
    l1Pieces: comps.length, l1Sizes: comps.map(c => c.length), l1Tiles: l1.length,
    dryPieces: dryComps.length, dryTiles: dry.length,
    topFlat: topFlat.length, topFlatPieces: components(topFlat, adj).length,
    topTiles: topAll.length,
    l1bb: bb(l1flat), tierL1, earlySide: side(early), lateSide: side(late), earlyN: early.length, lateN: late.length, topbb: bb(topFlat), allbb: bb(tiles),
    spawn: s ? { x: +s.pos.x.toFixed(1), y: +s.pos.y.toFixed(2), z: +s.pos.z.toFixed(1), deck: s.deckLevel, pinkDist: +s.pinkDist.toFixed(1) } : null,
    pink,
    genMs: g.genMs, stackMs: g.stackMs,
  }
}

async function main() {
  const from = Number(process.argv[2] ?? 1), count = Number(process.argv[3] ?? 200), out = process.argv[4] ?? 'peak_out.json'
  const peak = process.env.PEAK_RETRY === '1'
  const extra = process.argv.slice(5).map(Number)
  const rows: any[] = [], dump: any[] = []
  const seeds = [...Array(count).keys()].map(i => from + i)
  for (const seed of seeds) {
    const g = genSeed(seed, peak)
    if (!g) { rows.push({ seed, fail: true }); continue }
    const a = analyse(seed, g)
    ;(a as any).cap = (globalThis as any).__capDbg; (a as any).free = (globalThis as any).__free; (globalThis as any).__free = []
    rows.push(a); console.log('seed', seed, 'win', a.win, 'tries', a.tries, 'rejected', a.rejected, 'passed', a.passed, 'L1pcs', a.l1Pieces, 'topFlat', a.topFlat, 'ms', a.totalMs)
    if (extra.includes(seed)) dump.push({ ...a, tiles: g.tiles.map(p => ({ ...p, lvl: lvl(p), cx: centre(p).x, cz: centre(p).z, opens: p.kind ? [] : [...openingsAt(p.type, p.r)] })) })
  }
  writeFileSync(out, JSON.stringify({ rows, dump }))
  console.log('wrote', out, rows.length)
}
if (process.argv[1] && process.argv[1].includes('peak_probe')) main()
