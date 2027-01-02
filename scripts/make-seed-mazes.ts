/**
 * Builds the seed mazes from the finished daily levels (src/data/prebuiltLevels.json): npm run make-seed-mazes
 *
 * Nothing is generated here. A seed is the upper part of a daily level, as the daily generator left it. Every daily level has
 * the same water heights, so one water level holds for all four seeds, and it decides how much of the maze is open.
 * All daily levels also share one grid and one set of heights, so two levels often have a framed hole at the same spot.
 * Gates go there: the hole becomes a building in both seeds, and the d20 stands on its roof on the daily game's podium (Luke).
 *
 * Walls, doors and cisterns are fitted again with the daily rules (seedArchitecture.ts), because the cut can take away
 * the walkway a door was made for. Hanging plants are the daily level's own, as far as they still have an edge to hang from.
 *
 *   water 0  S1's top: start, orb 1 and bowl 1, no gate.
 *   water 1  bowl 2 in S1 and gate 1-2, both close to bowl 1. Orb 2 is in S2, close to the gate.
 *   water 2  bowl 3 in S1 and gates 1-3, 2-3, 2-4, 3-4. Orb 3 is in S4, which S1 has no gate to.
 *   water 3  bowl 4 in S1 and the low gate 1-4, which leads straight to orb 4 in the lower part of S4.
 *   water 4  bowl 5 in S1, in a filled hole as the daily level has none this low. Orb 5 is far down in S3, a long way from its gates.
 *   water 5  the exit, in S1, a long way from bowl 5. All four seeds reach down to the daily level's last landing, 11.6 m.
 *
 * The maze grows as it gets deeper (Luke): SIZE says how many tiles of a seed stand above the water at each stage.
 * What is over that is left out, farthest from the puzzle first, so the top is small and the base is wide.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { DeckNetwork, DeckNode } from '../src/level/deckEnds'
import { auditPathWalls } from '../src/level/pathDoors'
import { filterMoss } from '../src/level/mossFilter'
import { fixVegetationSupport } from '../src/level/vegetationSupport'
import { towerHeightAt } from '../src/level/towerHeights'
import { TILE_TYPES } from '../src/seedMaze/tileRows'
import { CB_KIND_ROOF, CB_KIND_TILE, CB_KIND_WALL, PrebuiltDay, PrebuiltTable } from '../src/level/prebuiltTypes'
import { CONFIG } from '../src/config'
import { Building, buildingsOf, fillSites, finishSeed, Raise, placedOf, planWalls, POOL_DROP, WallSpot, wallKey } from './seedArchitecture'

const MAZES = Number(process.argv[2] ?? 12)
const OUT = 'src/data/seedMazes.json'
/** Cisterns, towers and huts per seed, where the rules allow them. */
const CISTERNS = 4, TOWERS = 5, LIFTS = 2, HUTS = 2
/** Metres between two gates of one seed, and tiles to walk from a gate to its orb: orb 2 is in sight, orb 3 is a search, orb 5 a long way down. */
const GATE_GAP = 100, ORB_WALK = [2, 6, 5, 9]
/** The last stage: all orbs are home. */
const LAST = 5
/** Tiles of S1 to S4 above the water at stages 1 to 4. S3 and S4 are not open yet at stage 1. The last stage has no limit. */
const SIZE = [[28, 16, 0, 0], [60, 55, 55, 55], [95, 90, 90, 90], [125, 115, 120, 115]]
/** Tiles to walk at stage 1, S1 and S2 together. Whole towers can make a seed larger than SIZE. */
const EARLY = 60
/** Every seed gains at least this many tiles at each stage from 3 on. */
const GROW = 15
/** Tiles to walk at stage 2: bowl 2 to gate 1-3, gate 1-3 to bowl 3, across S2, across S3. Stage 3: bowl 3 to gate 1-4, gate 1-4 to bowl 4. Stage 4: bowl 4 to bowl 5. Last stage: bowl 5 to the exit. */
const WALKS = [6, 4, 6, 6, 5, 5, 6], LIGHT_WALK = 10
/** Puzzles to try per S1 until one still works at its smaller size. */
const TRIES = 100
/** The gate that opens with the first drop of the water: at most this far from bowl 1, in metres. */
const FIRST_GATE = 150
/** Metres from the start to orb 1. */
const START_BACK = 7
const table = JSON.parse(readFileSync('src/data/prebuiltLevels.json', 'utf8')) as PrebuiltTable
const days = Object.values(table.days) as PrebuiltDay[]
let state = 20270103
const rand = () => { state = (state + 0x6d2b79f5) | 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const shuffle = <T>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

const spotKey = (n: { cx: number; cz: number; y: number }) => [n.cx, n.cz, n.y].map(Math.round).join()
const PLAIN = /tiles32_shortcol\/tile32-(straight|turn|fork|cross)\.glb$/
const DX = [0, 1, 0, -1], DZ = [1, 0, -1, 0]
const FLAT = (() => { const i = table.strings.indexOf(CONFIG.pinkzone.flatTileSrc); return i < 0 ? table.strings.push(CONFIG.pinkzone.flatTileSrc) - 1 : i })()

/** A daily level holding only these tiles and platforms. */
const smallDay = (lt: number[], bw: number[]) => ({
  s: 0, a: 0, sp: [-9e3, 0, -9e3], w: [0], tc: 0, rc: 0, rec: 0, lt, pr: [], cb: [], bw, fb: [-9e3, 0, -9e3, 0, 0],
  ob: { mB: [-9e3, -9e3, 0], mO: [-9e3, -9e3, 0], gB: [-9e3, -9e3, 0], gO: [-9e3, -9e3, 0], ex: [] },
  pd: [], lp: [], cw: [], cp: [], bm: [], ms: [], fp: [], co: [], lapT: [],
}) as unknown as PrebuiltDay
/** Walkways that a connector tile joins with its side. */
function sideHosts(net: DeckNetwork, n: DeckNode): DeckNode[] {
  if (n.kind !== 'transition') return []
  const t = n.transitionSide, x = n.cx + DX[t] * 32.6, z = n.cz + DZ[t] * 32.6
  return net.nodes.filter(m => m !== n && !m.removed && m.kind !== 'ramp' && Math.abs(m.y - n.y) < 1.5 && (
    (Math.abs(m.cx - x) <= 10.05 && Math.abs(m.cz - z) <= 10.05) || [...m.ports.keys()].some(d => {
      const along = (x - m.cx) * DX[d] + (z - m.cz) * DZ[d], across = Math.abs((z - m.cz) * DX[d] - (x - m.cx) * DZ[d])
      return along >= -10.05 && along <= 32.05 && across <= 10.05
    })))
}
const sideOpen = (net: DeckNetwork, n: DeckNode) => sideHosts(net, n).length === 0
/** lt, bw, cb: rows of a daily level. cb has roofs and ruins only; walls are where the level had one. */
interface Cut { lt: number[]; bw: number[]; cb: number[]; walls: WallSpot[] }
/** Cut one piece out of its level: close the cut walkways and keep the walls, roofs and platforms that still have all their tiles. */
function cutPiece(day: PrebuiltDay, all: DeckNode[], kept: DeckNode[]): { nodes: DeckNode[]; net: DeckNetwork; cut: Cut } | null {
  const isKept = new Set(kept)
  const hosts = (x: number, y: number, z: number) => all.filter(n => Math.abs(n.y - y) < 1.5 && Math.abs(n.cx - x) <= 33 && Math.abs(n.cz - z) <= 33)
  const whole = (x: number, y: number, z: number) => { const h = hosts(x, y, z); return h.length >= 2 && h.every(n => isKept.has(n)) }
  const bw: number[] = []
  // Bowls belong to the daily puzzle. Their platforms stay, as plain ones, because walkways can end on them.
  const platform = (x: number, y: number, z: number, yaw: number, scale: number) => { if (whole(x, y, z)) bw.push(FLAT, x, y, z, yaw, scale, 1, -1, 0, 0) }
  for (let i = 0; i < day.bw.length; i += 10) platform(day.bw[i + 1], day.bw[i + 2], day.bw[i + 3], day.bw[i + 4], day.bw[i + 5])
  platform(day.fb[0], day.fb[1] - 0.5, day.fb[2], 0, 2)
  for (let i = 0; i < day.cb.length; i += 10) if (day.cb[i] === CB_KIND_ROOF && /pinkzone-tile-flat/.test(table.strings[day.cb[i + 1]])) platform(day.cb[i + 2], day.cb[i + 3], day.cb[i + 4], day.cb[i + 5], day.cb[i + 6])

  const lt = kept.flatMap(n => { const o = n.city ? 1 : 0; return [...n.row.slice(o, o + 6), 0, 1, 0, n.row[9]] })
  let small = smallDay(lt, bw), net = new DeckNetwork(small, table.strings, table.boxSets)
  for (let pass = 0; pass < 12; pass++) {
    const loose = net.nodes.filter(n => n.kind === 'transition' && !n.removed && sideOpen(net, n))
    for (const n of loose) { n.removed = true; n.ports.clear() }
    if (!loose.length && !net.openEnds().length) break
    net.capOpenEnds()
  }
  small = net.write()
  net = new DeckNetwork(small, table.strings, table.boxSets)
  if (net.openEnds().length || net.nodes.some(n => n.kind === 'transition' && sideOpen(net, n))) return null

  const now = new Map(net.nodes.map(n => [spotKey(n), n])), cut: Cut = { lt: small.lt, bw, cb: [], walls: [] }
  for (let i = 0; i < day.cb.length; i += 10) {
    const src = day.cb[i + 1], [x, y, z] = day.cb.slice(i + 2, i + 5)
    if (day.cb[i] === CB_KIND_TILE || (day.cb[i] === CB_KIND_ROOF && /pinkzone-tile-flat/.test(table.strings[src])) || !whole(x, y, z)) continue
    // The arches around it must still be there after the cut.
    const intact = hosts(x, y, z).every(n => {
      const m = now.get(spotKey(n))
      return m && [0, 1, 2, 3].every(d => (x - n.cx) * DX[d] + (z - n.cz) * DZ[d] < 12 || !n.ports.has(d) || m.ports.has(d))
    })
    if (!intact) continue
    if (day.cb[i] === CB_KIND_WALL) cut.walls.push({ x, y, z, r: day.cb[i + 5] / 90 })
    else cut.cb.push(...day.cb.slice(i, i + 10))
  }
  for (let i = 0; i < day.cw.length; i += 7) { const [x, y, z, yaw] = day.cw.slice(i + 1, i + 5); if (whole(x, y, z)) cut.walls.push({ x, y, z, r: yaw / 90 }) }
  return { nodes: net.nodes, net, cut }
}

const links = (w: DeckNetwork) => (n: DeckNode) => [...n.ports.keys()].flatMap(d => w.links(n, d))
/** You can walk through a tower or hut, so its four quarters are joined (as in pathDoors.ts). */
const quartersOf = (w: DeckNetwork, n: DeckNode) => n.kind !== 'tower' && n.kind !== 'hut' ? [] : w.nodes.filter(m => m !== n && m.kind === n.kind && Math.abs(m.hutX - n.hutX) < 0.1 && Math.abs(m.hutZ - n.hutZ) < 0.1 && Math.abs(m.y - n.y) < 0.1)
const walk = (w: DeckNetwork) => (n: DeckNode) => [...links(w)(n), ...sideHosts(w, n), ...quartersOf(w, n)]
/** Water heights, the same in every daily level. */
const WATERS = days[0].w.slice(0, LAST + 1)
if (days.some(d => d.w.slice(0, LAST + 1).join() !== WATERS.join())) throw new Error('daily levels differ in water heights')
const dry = (n: DeckNode, stage: number) => n.y + 0.5 > WATERS[stage]

interface Seed { plants: number[]; day: PrebuiltDay; net: DeckNetwork; cisterns: number; filled: number; raised: number; near: Map<DeckNode, Set<DeckNode>>; spots: Map<string, DeckNode>; sites: Map<string, Site>; /** Tiles around a cistern of the daily level. */ pooled: Set<string>; from: PrebuiltDay }
/** A hole with walkways around it: room for a gate. n = one of the tiles around it, for walks. */
interface Site { key: string; x: number; z: number; top: number; n: DeckNode; ring: DeckNode[] }
/** The part of a daily level that is above the water at this stage, with walls, doors and cisterns fitted. */
function makeSeed(day: PrebuiltDay, stage: number, keep?: Set<string>, must: Building[] = [], raise?: Raise): Seed | null {
  const nodes = new DeckNetwork(day, table.strings, table.boxSets).nodes.filter(n => !n.removed)
  const has = new Set<string>()
  for (let i = 0; i < day.cb.length; i += 10) if (day.cb[i] === CB_KIND_WALL) has.add(wallKey({ x: day.cb[i + 2], y: day.cb[i + 3], z: day.cb[i + 4], r: day.cb[i + 5] / 90 }))
  for (let i = 0; i < day.cw.length; i += 7) has.add(wallKey({ x: day.cw[i + 1], y: day.cw[i + 2], z: day.cw[i + 3], r: day.cw[i + 4] / 90 }))
  // Building sides the daily level deliberately has no wall on.
  const never = new Set(planWalls(buildingsOf(day, nodes), placedOf(nodes), []).map(w => wallKey({ x: w[2], y: w[3], z: w[4], r: w[5] / 90 })).filter(k => !has.has(k)))
  const piece = cutPiece(day, nodes, nodes.filter(n => dry(n, stage) && (!keep || keep.has(spotKey(n)))))
  if (!piece) return null
  const pools = Array.from({ length: day.cp.length / 6 }, (_, i) => day.cp.slice(i * 6, i * 6 + 6))
  const done = finishSeed({ ...smallDay(piece.cut.lt, piece.cut.bw), cb: piece.cut.cb } as PrebuiltDay, piece.cut.walls, never, pools, table.strings, table.boxSets, day.s, CISTERNS, must, raise)
  if (!done || !done.cisterns || done.net.nodes.some(n => n.kind === 'transition' && sideOpen(done.net, n))) return null
  // No doorway without a path through it.
  const contacts = auditPathWalls(done.day, table.strings, table.boxSets, done.net), cb = done.day.cb
  for (let i = 0; i < cb.length; i += 10) if (cb[i] === CB_KIND_WALL && /-door/.test(table.strings[cb[i + 1]]) && !contacts.some(c => c.wall.index === i)) return null
  // Every wall, roof and platform still lies between two walkways.
  const held = (x: number, y: number, z: number) => done.net.nodes.filter(n => Math.abs(n.y - y) < 1.5 && Math.abs(n.cx - x) <= 33 && Math.abs(n.cz - z) <= 33).length >= 2
  for (let i = 0; i < cb.length; i += 10) if (cb[i] === CB_KIND_WALL && !held(cb[i + 2], cb[i + 3], cb[i + 4])) return null
  for (const [rows, size] of [[done.day.bw, 10], [done.day.cw, 7]] as const) for (let i = 0; i < rows.length; i += size) if (!held(rows[i + 1], rows[i + 2], rows[i + 3])) return null
  const plants = fixVegetationSupport(filterMoss({ ...done.day, ms: day.ms.map((v, i) => i % 9 === 8 ? 0 : v) }, table.strings), table.strings).ms
  const all = done.net.nodes, near = new Map<DeckNode, Set<DeckNode>>(all.map(n => [n, new Set()]))
  for (const n of all) for (const m of walk(done.net)(n)) { near.get(n)!.add(m); near.get(m)!.add(n) }
  // Plain tiles with nothing low above them: room for a gate.
  const spots = new Map(all.filter(n => n.kind === 'flat' && PLAIN.test(n.src) && !over(all, n, 43)).map(n => [spotKey(n), n]))
  // Holes for gates: empty or with a plain platform, never a tower, a hut or a roof.
  const taken = buildingsOf({ ...done.day, bw: [] } as unknown as PrebuiltDay, all), sites = new Map<string, Site>()
  for (const h of fillSites(placedOf(all), taken, [], day.s)) {
    const ring = all.filter(n => n.kind !== 'ramp' && n.kind !== 'transition' && Math.abs(n.y + 0.5 - h.top) < 1 && Math.abs(n.cx - h.x) <= 33 && Math.abs(n.cz - h.z) <= 33).sort((a, b) => a.cx + a.cz * 9 - b.cx - b.cz * 9)
    if (ring.length !== 4 || overAt(all, h.x, h.z, ring[0].y, 43)) continue
    const key = [h.x, h.z, h.top].map(Math.round).join()
    sites.set(key, { key, ...h, n: ring[0], ring })
  }
  return { ...done, plants, near, spots, sites, pooled: new Set(all.filter(n => pools.some(p => Math.abs(n.y + 0.5 - POOL_DROP - p[4]) < 1 && Math.abs(n.cx - p[0]) <= p[2] / 2 + 12 && Math.abs(n.cz - p[1]) <= p[3] / 2 + 12)).map(spotKey)), from: day }
}
const overAt = (all: DeckNode[], x: number, z: number, y: number, rise: number) => all.some(m => Math.abs(m.cx - x) < 42 && Math.abs(m.cz - z) < 42 && m.y > y + 1 && m.y < y + rise)
const over = (all: DeckNode[], n: DeckNode, rise: number) => overAt(all, n.cx, n.cz, n.y, rise)
const openSky = (s: Seed, g: Site) => !overAt(s.net.nodes, g.x, g.z, g.n.y, 999)
/** Steps on foot within a seed, over tiles above the water at this stage. A tile is 64 m. */
function steps(s: Seed, starts: DeckNode[], stage: number): Map<DeckNode, number> {
  const out = new Map(starts.filter(n => dry(n, stage)).map(n => [n, 0]))
  for (const [n, d] of out) for (const m of s.near.get(n)!) if (!out.has(m) && dry(m, stage)) out.set(m, d + 1)
  return out
}
/** Tiles on a shortest walk from a to b, both included. */
function path(s: Seed, a: DeckNode, b: DeckNode, stage: number): DeckNode[] {
  const d = steps(s, [a], stage), out = [b]
  for (let n = b; n !== a;) { const p = [...s.near.get(n)!].find(m => d.get(m) === d.get(n)! - 1); if (!p) return []; out.push(n = p) }
  return out
}
/** One tile right above another: its pillar would come down through the lower one. The daily levels have a few of these, the maze none. */
const stacked = (a: DeckNode, b: DeckNode) => a !== b && Math.abs(a.cx - b.cx) < 20 && Math.abs(a.cz - b.cz) < 20
/** The seed again at its smaller size. need[stage]: tiles that stage cannot do without. */
function trim(s: Seed, need: DeckNode[][], size: number[], gates: Site[], raise: Raise): Seed | null {
  const keep = new Set<DeckNode>(), must = need.flat(), clash = (n: DeckNode) => [...keep, ...must].some(m => stacked(n, m))
  if (must.some(n => must.some(m => stacked(n, m)))) return null
  ;[1, 2, 3, 4, LAST].forEach(stage => {
    for (const n of need[stage]) keep.add(n)
    if (stage === LAST) { if (keep.size) for (const n of steps(s, [...keep], LAST).keys()) if (!dry(n, LAST - 1) && !clash(n)) keep.add(n); return }
    // Nearest first, so what stays is one dense piece and not a few long arms. Walkways over and under each other and the
    // daily level's own cisterns come before that: they are what makes a level feel woven together.
    const far = steps(s, [...keep], stage)
    // From stage 3 on it goes down only: it must not fill up what was left out above.
    if (stage >= 3) for (const n of [...far.keys()]) if (dry(n, stage - 1) && !keep.has(n)) far.delete(n)
    const edge = new Set([...keep].flatMap(n => [...s.near.get(n)!]).filter(n => !keep.has(n) && far.has(n)))
    const leadsDown = new Set([...far.keys()].filter(n => [...s.near.get(n)!].some(m => !dry(m, stage))))
    while (edge.size && keep.size < size[stage - 1]) {
      let best: DeckNode | null = null, least = Infinity
      for (const n of edge) {
        let crossed = 0
        for (const m of keep) if (Math.abs(m.cx - n.cx) < 42 && Math.abs(m.cz - n.cz) < 42 && Math.abs(m.y - n.y) > 15 && Math.abs(m.y - n.y) < 90) crossed++
        const score = far.get(n)! - Math.min(crossed, 2) * 1.5 - (s.pooled.has(spotKey(n)) ? 2 : 0) - (leadsDown.has(n) ? 2 : 0)
        if (score < least) { least = score; best = n }
      }
      edge.delete(best!)
      if (clash(best!)) { far.delete(best!); continue }
      keep.add(best!)
      for (const m of s.near.get(best!)!) if (!keep.has(m) && far.has(m)) edge.add(m)
    }
  })
  // The last stage adds only what is new: a part cut off above must not come back from below.
  const joined = new Set(need.flat())
  for (const n of joined) for (const m of s.near.get(n)!) if (keep.has(m)) joined.add(m)
  // A tower or hut fills a hole: all tiles around that hole stay with it, or its walls would stand alone. Its own openings cannot be closed.
  for (const n of joined) if (n.kind === 'tower' || n.kind === 'hut') for (const m of [...rim(s, [n.hutX, n.hutZ, n.y + 0.5]), ...s.near.get(n)!]) joined.add(m)
  if (!grows([...joined])) return null
  const spots = new Set([...joined].map(n => Math.round(n.cx) + ',' + Math.round(n.cz)))
  if (spots.size < joined.size) return null
  // Many puzzles share a seed with the same gates.
  const tiles = [...joined].map(spotKey).sort(), key = JSON.stringify([s.from.s, tiles, gates.map(g => g.key), raise])
  if (!trimmed.has(key)) trimmed.set(key, makeSeed(s.from, LAST, new Set(tiles), gates.map(({ x, z, top }) => ({ x, z, top })), raise))
  return trimmed.get(key)!
}
/** New tiles at each stage from 3 on. */
const grows = (nodes: DeckNode[]) => [3, 4, LAST].every(w => nodes.filter(n => dry(n, w) && !dry(n, w - 1)).length >= GROW)
const trimmed = new Map<string, Seed | null>()
/** Tiles around a hole. */
const rim = (s: Seed, [x, z, top]: number[]) => s.net.nodes.filter(n => n.kind !== 'ramp' && Math.abs(n.y + 0.5 - top) < 1 && Math.abs(n.cx - x) <= 33 && Math.abs(n.cz - z) <= 33)
const least = (d: Map<DeckNode, number>, to: DeckNode[]) => Math.min(Infinity, ...to.map(n => d.get(n) ?? Infinity))
const flat = (a: DeckNode, x: number, z: number) => Math.hypot(a.cx - x, a.cz - z)

const strings: string[] = [], boxSets: number[][] = []
const intern = (s: string) => { let i = strings.indexOf(s); if (i < 0) i = strings.push(s) - 1; return i }
const boxIndex = new Map<number, number>()
const box = (i: number) => { if (i < 0) return -1; if (!boxIndex.has(i)) boxIndex.set(i, boxSets.push(table.boxSets[i]) - 1); return boxIndex.get(i)! }

/** Rows of 8 [src, x, y, z, yaw, scale, solid, boxSet] with this file's own string and box numbers. */
function partsOf(day: PrebuiltDay): number[] {
  const out: number[] = [], row = (src: number, rest: number[], solid: number, boxes: number) => out.push(intern(table.strings[src]), ...rest, solid, box(boxes))
  for (let i = 0; i < day.lt.length; i += 10) row(day.lt[i], day.lt.slice(i + 1, i + 6), 1, day.lt[i + 9])
  for (let i = 0; i < day.bw.length; i += 10) row(day.bw[i], day.bw.slice(i + 1, i + 6), 1, -1)
  for (let i = 0; i < day.cb.length; i += 10) row(day.cb[i + 1], day.cb.slice(i + 2, i + 7), day.cb[i + 7] & 1, day.cb[i] === CB_KIND_TILE ? day.cb[i + 9] : -1)
  for (let i = 0; i < day.cw.length; i += 7) row(day.cw[i], day.cw.slice(i + 1, i + 6), 1, -1)
  return out
}

/** Rows of 8 [model, x, y, z, yaw, sx, sy, sz]; model = index into this file's strings. */
const plantsOf = (s: Seed) => Array.from({ length: s.plants.length / 9 }, (_, i) => { const m = s.plants.slice(i * 9, i * 9 + 9); return [intern(table.strings[m[0]]), ...m.slice(1, 8)] }).flat()
/** Rows of 6 [type, r, x, z, y, flags], for pads, fish and birds (src/seedMaze/tileRows.ts). */
const tilesOf = (s: Seed) => placedOf(s.net.nodes).flatMap(t => [TILE_TYPES.indexOf(t.type), t.r, t.x, t.z, t.y, (t.lat ? 1 : 0) + (t.kind ? 2 : 0)])
/** Open water where dragonflies may hover: the daily level's points, which are clear of all its tiles. Every second one is plenty. */
const fliesOf = (s: Seed) => s.from.fp.filter((_, i) => i % 4 < 2).map(v => Math.round(v))

const t0 = Date.now()
// Only levels that start on the very top deck can be S1.
const top = Math.max(...days.map(d => d.sp[1]))
const whole = new Map(days.map(d => [d, makeSeed(d, LAST)]))
const others = days.flatMap(d => whole.get(d) ?? []), starts = days.filter(d => d.sp[1] > top - 1).flatMap(d => whole.get(d) ?? [])
console.log(`${days.length} daily levels: ${starts.length} can be S1, ${others.length} can be S2 to S4, ${((Date.now() - t0) / 1000).toFixed(0)} s`)

const far = (a: Site, b: Site) => Math.hypot(a.x - b.x, a.z - b.z, a.top - b.top) >= GATE_GAP
interface Maze { seeds: Seed[]; gates: [string, Site][]; orbs: [number, DeckNode][]; bowls: number[][]; /** The exit: a podium on a filled hole, like the gates. */ light: Site; /** Bowl 5: a filled hole too. */ deep: Site; cost: number; note: string }
/** How often a daily level is already used, so the mazes differ. */
const dayUse = new Map<PrebuiltDay, number>(), used = (s: Seed) => dayUse.get(s.from) ?? 0

function build(s1: Seed): Maze | null {
  const ob = s1.from.ob, bowls = [ob.mB, ob.ex[0].b, ob.ex[1].b, ob.ex[2].b] as number[][], rims = bowls.map(b => rim(s1, b))
  const bowlRow = (b: number[]) => { for (let i = 0; i < s1.day.bw.length; i += 10) if (Math.hypot(s1.day.bw[i + 1] - b[0], s1.day.bw[i + 3] - b[1]) < 1 && Math.abs(s1.day.bw[i + 2] + 0.5 - b[2]) < 1) return i; return -1 }
  if (bowls.some(b => bowlRow(b) < 0)) return null
  const orb1 = s1.net.nodes.find(n => n.kind === 'flat' && flat(n, ob.mO[0], ob.mO[1]) < 1 && Math.abs(n.y + 0.5 - ob.mO[2]) < 1)
  if (!orb1 || flat(orb1, s1.from.sp[0], s1.from.sp[2]) > 20 || least(steps(s1, [orb1], 0), rims[0]) > 6) return null
  const w1 = steps(s1, rims[0], 1), w2 = steps(s1, rims[1], 2), w3 = steps(s1, rims[2], 3), w4 = steps(s1, rims[3], 4)
  if (least(w1, rims[1]) === Infinity || least(w2, rims[2]) === Infinity || least(w3, rims[3]) === Infinity) return null
  // Bowl 5: a hole under open sky, under water until the fourth drop, a walk from bowl 4. With it the exit: a hole for a podium, open
  // sky, on the lowest landing, a walk from bowl 5, under water until the last drop.
  const near4 = (d: number) => Math.abs(d - WALKS[6]), ends = [...s1.sites.values()].map(g => ({ g, d: least(w4, g.ring) }))
    .filter(({ g, d }) => d < Infinity && dry(g.n, 4) && g.top - 1.7 > WATERS[4] && g.top < WATERS[3] - 1 && openSky(s1, g)).sort((a, b) => near4(a.d) - near4(b.d)).slice(0, 5)
    .flatMap(({ g: deep, d: down }) => {
      const w5 = steps(s1, deep.ring, LAST)
      return [...s1.sites.values()].flatMap(light => { const d = least(w5, light.ring); return d >= LIGHT_WALK - 5 && d < Infinity && !dry(light.n, LAST - 1) && openSky(s1, light) ? [{ deep, down, light, d }] : [] })
        .sort((a, b) => a.light.top - b.light.top || Math.abs(a.d - LIGHT_WALK) - Math.abs(b.d - LIGHT_WALK)).slice(0, 2)
    })
  if (!ends.length) return null

  // Gate 1-2: under open sky in S1, close to bowl 1 and to bowl 2.
  const atBowl = (g: Site) => bowls.some(b => Math.hypot(g.x - b[0], g.z - b[1]) < 4)
  const first: { s2: Seed; g: Site; h: Site; orb: DeckNode; cost: number; note: string }[] = []
  for (const [key, g] of s1.sites) {
    const a = w1.get(g.n), d = Math.hypot(g.x - bowls[0][0], g.z - bowls[0][1])
    if (a === undefined || d > FIRST_GATE || !openSky(s1, g) || atBowl(g)) continue
    const back = least(steps(s1, [g.n], 1), rims[1])
    for (const s2 of others) {
      const h = s2.sites.get(key)
      if (!h || s2.from === s1.from || !openSky(s2, h)) continue
      const orb = pickOrb(s2, [h.n], 1, ORB_WALK[0], h.n)
      if (orb) first.push({ s2, g, h, orb, cost: a * 2 + d / 32 + back * 2 + used(s2) * 3, note: `gate 1-2 is ${a} tiles on foot and ${Math.round(d)} m from bowl 1, ${back} from bowl 2` })
    }
  }
  first.sort((a, b) => a.cost - b.cost)

  const found: { m: Maze; gate: Site[][]; orb: DeckNode }[] = []
  for (const f of first.slice(0, 8)) for (let tries = 0; tries < 700; tries++) {
    const s3 = others[Math.floor(rand() * others.length)], s4 = others[Math.floor(rand() * others.length)]
    if (new Set([s1.from, f.s2.from, s3.from, s4.from]).size < 4) continue
    const seeds = [s1, f.s2, s3, s4], used2: Site[][] = [[f.g], [f.h], [], []], gates: [string, Site][] = [['1-2', f.g]]
    const ok = ([[1, 3, 2], [2, 3, 2], [2, 4, 2], [3, 4, 2], [1, 4, 3]] as const).every(([a, b, stage]) => {
      const A = seeds[a - 1], B = seeds[b - 1]
      const k = shuffle([...A.sites.keys()].filter(k => B.sites.has(k) && !(a === 1 && atBowl(A.sites.get(k)!)))).find(k => {
        const n = A.sites.get(k)!, m = B.sites.get(k)!
        // Under water until the second drop, and the low gate 1-4 until the third.
        return !dry(n.n, stage - 1) && dry(n.n, stage) && used2[a - 1].every(q => far(q, n)) && used2[b - 1].every(q => far(q, m))
      })
      if (!k) return false
      gates.push([a + '-' + b, A.sites.get(k)!]); used2[a - 1].push(A.sites.get(k)!); used2[b - 1].push(B.sites.get(k)!)
      return true
    })
    if (!ok) continue
    const end = ends[Math.floor(rand() * ends.length)]
    // On foot between all gates of each seed.
    if (used2.some((g, i) => [2, 3].some(w => { const r = steps(seeds[i], [g[0].n], w); return g.some(n => dry(n.n, w) && !r.has(n.n)) }))) continue
    if (used2[0].slice(0, 2).some(n => !w2.has(n.n)) || !w3.has(used2[0][2].n)) continue
    const orb = pickOrb(s4, used2[3].slice(0, 2).map(g => g.n), 2, ORB_WALK[1]), low = pickOrb(s4, [used2[3][2].n], 3, ORB_WALK[2]), last = pickOrb(s3, used2[2].map(g => g.n), 4, ORB_WALK[3])
    if (!orb || !low || !last) continue
    const walks = [least(w2, [used2[0][1].n]), least(steps(s1, [used2[0][1].n], 2), rims[2]), steps(f.s2, [f.h.n], 2).get(used2[1][2].n)!, steps(s3, [used2[2][0].n], 2).get(used2[2][2].n)!, w3.get(used2[0][2].n)!, least(steps(s1, [used2[0][2].n], 3), rims[3]), end.down]
    const cost = f.cost + walks.reduce((x, y, i) => x + Math.abs(y - WALKS[i]), 0) + 3 * (used(s3) + used(s4))
    found.push({ orb, gate: used2, m: { seeds, gates, orbs: [[1, orb1], [2, f.orb], [4, orb], [4, low], [3, last]], bowls: [...bowls, [end.deep.x, end.deep.z, end.deep.top]], light: end.light, deep: end.deep, cost, note: `${f.note}; then ${walks.join('/')} tiles (bowl 2 to 1-3, 1-3 to bowl 3, across S2, across S3, bowl 3 to 1-4, 1-4 to bowl 4, bowl 4 to 5), orb 5 ${least(steps(s3, used2[2].map(g => g.n), 4), [last])} from a gate at ${Math.round(last.y)} m, exit ${end.d} from bowl 5 at ${Math.round(end.light.top)} m` } })
  }
  found.sort((a, b) => a.m.cost - b.m.cost)
  const best = found.slice(0, TRIES).reduce<Maze | null>((got, f) => got ?? shrink(f.m, f.gate, [...rims, f.m.deep.ring]), null)
  if (!best) return null
  for (const b of best.bowls) { const bw = best.seeds[0].day.bw; for (let i = 0; i < bw.length; i += 10) if (Math.hypot(bw[i + 1] - b[0], bw[i + 3] - b[1]) < 1 && Math.abs(bw[i + 2] + 0.5 - b[2]) < 1) bw[i] = table.strings.indexOf(CONFIG.pinkzone.magentaTileSrc) }
  return best
}
/** The same puzzle in smaller seeds, or null if it no longer works there. */
function shrink(m: Maze, sites: Site[][], rims: DeckNode[][]): Maze | null {
  const gate = sites.map(l => l.map(g => g.n)), rings = (i: number, from: number, to = 9) => sites[i].slice(from, to).flatMap(g => g.ring)
  const [s1, s2, s3, s4] = m.seeds, star = (s: Seed, a: DeckNode, to: DeckNode[], stage: number) => to.flatMap(b => path(s, a, b, stage))
  const close = (s: Seed, a: DeckNode, to: DeckNode[], stage: number) => { const d = steps(s, [a], stage); return to.filter(n => d.has(n)).sort((x, y) => d.get(x)! - d.get(y)!)[0] }
  const [g12, g13, g14] = gate[0], bowl1 = close(s1, g12, rims[0], 1), bowl2 = close(s1, g12, rims[1], 1), bowl3 = close(s1, g13, rims[2], 2), bowl4 = close(s1, g14, rims[3], 3), bowl5 = close(s1, bowl4, rims[4], 4)
  const orb5 = m.orbs[4][1], door3 = close(s3, orb5, gate[2], 4)
  const island = [...steps(s1, [m.orbs[0][1]], 0).keys()]
  const need = [
    [[], [...island, ...rings(0, 0, 1), ...rims[0], ...rims[1], ...star(s1, g12, [bowl1, bowl2], 1)], [...rims[2], ...rings(0, 1, 2), ...star(s1, g13, [bowl2, bowl3], 2)], [...rims[3], ...rings(0, 2), ...star(s1, g14, [bowl3, bowl4], 3)], [...rims[4], ...path(s1, bowl4, bowl5, 4)], [...m.light.ring, ...path(s1, bowl5, m.light.n, LAST)]],
    [[], [...rings(1, 0, 1), ...path(s2, gate[1][0], m.orbs[1][1], 1)], [...rings(1, 1), ...star(s2, gate[1][0], gate[1].slice(1), 2)], [], [], []],
    [[], [], [...rings(2, 0), ...star(s3, gate[2][0], gate[2].slice(1), 2)], [], path(s3, door3, orb5, 4), []],
    [[], [], [...rings(3, 0, 2), ...star(s4, gate[3][0], [gate[3][1], m.orbs[2][1]], 2)], [...rings(3, 2), ...star(s4, gate[3][2], [gate[3][0], m.orbs[3][1]], 3)], [], []],
  ]
  // No gate, orb, bowl or exit is ever inside a tower or hut (Luke).
  const open = (i: number): Building[] => m.orbs.filter(([s]) => s === i + 1).map(([, n]) => ({ x: n.cx, z: n.cz, top: n.y + 0.5 })).concat(i ? [] : [m.light], i ? [] : m.bowls.map(([x, z, top]) => ({ x, z, top })), sites[i])
  const seeds: Seed[] = []
  for (let i = 0; i < 4; i++) { const t = trim(m.seeds[i], need[i], SIZE.map(r => r[i]), i ? sites[i] : [...sites[i], m.light, m.deep], { towers: TOWERS, lifts: LIFTS, huts: HUTS, avoid: open(i) }); if (!t || !grows(t.net.nodes)) return null; seeds.push(t) }
  // Everything still in place, and still one walk.
  const at = seeds.map(s => new Map(s.net.nodes.map(n => [spotKey(n), n])))
  const same = (i: number, n: DeckNode) => at[i].get(spotKey(n)), all = (i: number, a: DeckNode, to: DeckNode[], stage: number) => {
    const from = same(i, a), d = from && steps(seeds[i], [from], stage)
    return !!d && to.every(n => { const q = same(i, n); return !!q && d.has(q) })
  }
  const bowls = m.bowls.map(b => rim(seeds[0], b)), reach = (b: number, from: DeckNode, stage: number) => { const q = same(0, from); return !!q && least(steps(seeds[0], [q], stage), bowls[b]) < Infinity }
  if (!all(1, gate[1][0], [m.orbs[1][1]], 1) || !gate.every((g, i) => all(i, g[0], g.filter(n => dry(n, 2)), 2) && all(i, g[0], g, 3)) || !all(3, gate[3][0], [m.orbs[2][1]], 2) || !all(3, gate[3][2], [m.orbs[3][1]], 3) || !all(2, gate[2][0], [orb5], 4) || !all(0, g12, m.light.ring, LAST)) return null
  if (!reach(0, g12, 1) || !reach(1, g12, 1) || !reach(2, g12, 2) || !reach(3, g14, 3) || !reach(4, g14, 4)) return null
  if (m.bowls.some(b => !rowsAt(seeds[0].day.bw, b))) return null
  if (sites.some((l, i) => l.some(g => !rowsAt(seeds[i].day.bw, [g.x, g.z, g.top])))) return null
  if (!rowsAt(seeds[0].day.bw, [m.light.x, m.light.z, m.light.top]) || !openSky(seeds[0], m.light)) return null
  if (![[1, m.orbs[1][1]], [3, m.orbs[2][1]], [3, m.orbs[3][1]], [2, orb5]].every(([i, n]) => seeds[i as number].spots.has(spotKey(n as DeckNode)))) return null
  // The daily level's own huts count too.
  if (seeds.some((s, i) => open(i).some(p => s.net.nodes.some(n => (n.kind === 'tower' || n.kind === 'hut') && Math.abs(n.hutX - p.x) < 36 && Math.abs(n.hutZ - p.z) < 36 && p.top > n.y - 2 && p.top < n.y + 200)))) return null
  if (!openSky(seeds[0], sites[0][0]) || !openSky(seeds[1], sites[1][0])) return null
  if (steps(seeds[0], [same(0, g12)!], 1).size + steps(seeds[1], [same(1, gate[1][0])!], 1).size > EARLY) return null
  const first = seeds[0].net.nodes.find(n => spotKey(n) === spotKey(m.orbs[0][1]))
  if (!first || least(steps(seeds[0], [first], 0), bowls[0]) > 6) return null
  return {
    ...m, seeds,
    gates: m.gates, orbs: m.orbs.map(([s, n], i) => [s, i ? same(s - 1, n)! : first]),
  }
}
const rowsAt = (bw: number[], b: number[]) => { for (let i = 0; i < bw.length; i += 10) if (Math.hypot(bw[i + 1] - b[0], bw[i + 3] - b[1]) < 1 && Math.abs(bw[i + 2] + 0.5 - b[2]) < 1) return true; return false }
/** A plain tile about `want` tiles from the nearest of these gates; level with the gate and in the open if `seen` is given. */
function pickOrb(s: Seed, gates: DeckNode[], stage: number, want: number, seen?: DeckNode): DeckNode | undefined {
  return [...steps(s, gates, stage)].filter(([n, d]) => d >= Math.min(2, want) && (seen ? d <= 3 && Math.abs(n.y - seen.y) < 1 : true) && !dry(n, stage - 1) && s.spots.has(spotKey(n)) && !over(s.net.nodes, n, seen ? 999 : 43))
    .sort((a, b) => Math.abs(a[1] - want) - Math.abs(b[1] - want))[0]?.[0]
}

/** Updraft towers, rows of 4 [x, z, deck, height]. */
const CAP = CONFIG.infillTypologies.raisedPavilionCapSrc
const liftsOf = ({ cb, lt }: PrebuiltDay) => Array.from({ length: cb.length / 10 }, (_, i) => cb.slice(i * 10 + 1, i * 10 + 5)).filter(r => table.strings[r[0]] === CAP).flatMap(([, x, y, z]) => [x, z, y + 0.5, towerHeightAt({ lt, cb }, table.strings, x, z, y + 0.5)])
const mazes: unknown[] = []
const at = (n: DeckNode) => [n.cx, n.y + 0.5, n.cz]
const builtMazes: Maze[] = []
for (const s1 of starts) {
  trimmed.clear()
  const m = build(s1)
  if (!m) continue
  builtMazes.push(m)
  for (const s of m.seeds) dayUse.set(s.from, used(s) + 1)
}
builtMazes.sort((a, b) => a.cost - b.cost)
for (const { seeds, gates, orbs, bowls, light, cost, note } of builtMazes.slice(0, MAZES)) {
  // The start: behind orb 1, so that the orb and, beyond and below it, its bowl are straight ahead.
  const o = orbs[0][1], dx = bowls[0][0] - o.cx, dz = bowls[0][1] - o.cz, back = START_BACK / Math.hypot(dx, dz)
  mazes.push({
    days: seeds.map(s => s.from.s), waters: WATERS, spawn: [o.cx - dx * back, o.y + 0.5, o.cz - dz * back].map(v => Math.round(v * 1000) / 1000),
    gates: gates.map(([id, g]) => ({ id, at: [g.x, g.top, g.z] })), orbs: orbs.map(([s, n]) => [s, ...at(n)]), bowls: bowls.map(([x, z, t]) => [x, t, z]), light: [light.x, light.top, light.z],
    seeds: seeds.map(s => ({
      parts: partsOf(s.day), floors: s.net.nodes.filter(n => n.kind === 'flat').flatMap(at),
      plants: plantsOf(s), tiles: tilesOf(s), flies: fliesOf(s), lifts: liftsOf(s.day),
      pools: Array.from({ length: s.day.cp.length / 6 }, (_, i) => s.day.cp.slice(i * 6, i * 6 + 5)).flat(),
    })),
  })
  console.log(`maze ${mazes.length}: tiles ${seeds.map(s => s.net.nodes.length).join('/')}, cisterns ${seeds.map(s => s.cisterns).join('/')}, towers and huts ${seeds.map(s => s.raised).join('/')}, filled holes ${seeds.map(s => s.filled).join('/')}, models ${seeds.reduce((n, s) => n + partsOf(s.day).length / 8, 0)}, ${note}, plants ${seeds.map(s => s.plants.length / 9).join('/')}, lifts ${seeds.map(s => liftsOf(s.day).length / 4).join('/')}, cost ${cost.toFixed(0)}`)
}
if (mazes.length < MAZES) throw new Error(`only ${mazes.length} of ${MAZES} mazes found`)
const json = JSON.stringify({ strings, boxSets, mazes })
writeFileSync(OUT, json + '\n')
console.log(`${OUT}: ${(json.length / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(0)} s`)
