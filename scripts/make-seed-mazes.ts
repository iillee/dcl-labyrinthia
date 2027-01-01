/**
 * Builds the seed mazes from the finished daily levels (src/data/prebuiltLevels.json): npm run make-seed-mazes
 *
 * Nothing is generated here. A seed is one or two walkable pieces of a daily level, exactly as the daily generator and
 * its finishing passes left them, with the towers, buildings and roofs attached to them. Where a piece is cut from the
 * rest of its level, the daily pipeline's own capOpenEnds closes the walkway. All daily levels share one grid
 * and one set of heights, so two levels often have a plain tile at the same spot. Gates go on those tiles.
 *
 * Connector tiles (transition-b) join the normal grid to the one shifted by half a tile, which is what lets walkways run
 * offset and pass under each other. Every seed's main piece keeps at least one, so it always uses both grids.
 *
 * Walls, doors and cisterns are then fitted again with the daily rules (seedArchitecture.ts), because a cut can take away
 * the walkway a door was made for.
 *
 * Joined on foot:  S1 {1-2, 1-3} and {1-4}   S2 {1-2, 2-3} and {2-4}   S3 {2-3, 3-4} and {1-3}   S4 {3-4, 2-4, 1-4}
 * so S1's second piece, which can be seen from the start, is reached through S2, S3 and S4.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { DeckNetwork, DeckNode } from '../src/level/deckEnds'
import { CB_KIND_ROOF, CB_KIND_TILE, CB_KIND_WALL, PrebuiltDay, PrebuiltTable } from '../src/level/prebuiltTypes'
import { CONFIG } from '../src/config'
import { buildingsOf, finishSeed, gridOf, placedOf, planWalls, WallSpot, wallKey } from './seedArchitecture'

const MAZES = Number(process.argv[2] ?? 12)
const OUT = 'src/data/seedMazes.json'
/** Tiles in a seed's main piece and in its separate second piece, lowest deck used, and metres between two gates of one seed. */
const MAIN = [30, 100], SIDE = [10, 45], MIN_Y = 50, GATE_GAP = 120
/** Cisterns per seed, where the rules allow them. A daily level has up to CONFIG.cisterns.count (5) on about three times the tiles. */
const CISTERNS = 2
/** Tiles to walk from gate 2-4 to the orb. A tile is 64 m. */
const ORB_WALK = 6
const SPECS: [string, number, number][] = [['1-2', 0, 2], ['1-3', 0, 5], ['1-4', 1, 6], ['2-3', 2, 4], ['2-4', 3, 6], ['3-4', 4, 6]]
/** Piece slots: which seed each belongs to. */
const SLOT_SEED = [1, 1, 2, 2, 3, 3, 4]
const MAIN_SLOTS = [0, 2, 4, 6]

const table = JSON.parse(readFileSync('src/data/prebuiltLevels.json', 'utf8')) as PrebuiltTable
const days = Object.values(table.days) as PrebuiltDay[]
let state = 20270101
const rand = () => { state = (state + 0x6d2b79f5) | 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const shuffle = <T>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

/** row: a daily level tile row [src, x, y, z, yaw, scale, tier, flags, stage, boxSet]. */
interface Piece { id: number; day: number; sections: Set<DeckNode[]>; shifted: boolean; crossings: number; nodes: DeckNode[]; spots: Map<string, DeckNode>; cut: Cut; minY: number; maxY: number }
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
/** Places where a walkway passes over one on the other grid. */
function crossingsIn(nodes: DeckNode[]): number {
  let c = 0
  for (const a of nodes) for (const b of nodes) if (a.y > b.y + 30 && a.y < b.y + 100 && gridOf(a) !== gridOf(b) && Math.abs(a.cx - b.cx) < 42 && Math.abs(a.cz - b.cz) < 42) c++
  return c
}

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

const pieces: Piece[] = [], bySpot = new Map<string, number[]>()
let rejected = 0
/** Per daily level: building sides it deliberately has no wall on. */
const neverWall: Set<string>[] = []
const links = (w: DeckNetwork) => (n: DeckNode) => [...n.ports.keys()].flatMap(d => w.links(n, d))
const walk = (w: DeckNetwork) => (n: DeckNode) => [...links(w)(n), ...sideHosts(w, n)]
function components(nodes: DeckNode[], link: (n: DeckNode) => DeckNode[]): DeckNode[][] {
  const up = new Map(nodes.map(n => [n, n])), root = (n: DeckNode): DeckNode => { while (up.get(n) !== n) n = up.get(n)!; return n }
  for (const n of nodes) for (const m of link(n)) up.set(root(n), root(m))
  const out = new Map<DeckNode, DeckNode[]>()
  for (const n of nodes) { const r = root(n), l = out.get(r); if (l) l.push(n); else out.set(r, [n]) }
  return [...out.values()]
}
days.forEach((day, di) => {
  const net = new DeckNetwork(day, table.strings, table.boxSets), nodes = net.nodes.filter(n => !n.removed)
  const has = new Set<string>()
  for (let i = 0; i < day.cb.length; i += 10) if (day.cb[i] === CB_KIND_WALL) has.add(wallKey({ x: day.cb[i + 2], y: day.cb[i + 3], z: day.cb[i + 4], r: day.cb[i + 5] / 90 }))
  for (let i = 0; i < day.cw.length; i += 7) has.add(wallKey({ x: day.cw[i + 1], y: day.cw[i + 2], z: day.cw[i + 3], r: day.cw[i + 4] / 90 }))
  neverWall.push(new Set(planWalls(buildingsOf(day, nodes), placedOf(nodes), []).map(w => wallKey({ x: w[2], y: w[3], z: w[4], r: w[5] / 90 })).filter(k => !has.has(k))))
  // A tower or hut stands on four tiles: they stay together even where nobody can walk between them.
  const sameHut = (n: DeckNode) => n.kind !== 'hut' && n.kind !== 'tower' ? [] : nodes.filter(m => m.kind === n.kind && m.group === n.group && Math.abs(m.hutX - n.hutX) < 0.1 && Math.abs(m.hutZ - n.hutZ) < 0.1 && Math.abs(m.y - n.y) < 0.1)
  // Sections lie on one grid each. Connectors join them; a piece is one to three joined sections.
  const sections = components(nodes, n => [...links(net)(n), ...sameHut(n)]).filter(c => Math.min(...c.map(n => n.y)) >= MIN_Y)
  const sectionOf = new Map(sections.flatMap(c => c.map(n => [n, c] as const))), joined = new Map(sections.map(c => [c, new Set<DeckNode[]>()]))
  for (const n of nodes) for (const h of sideHosts(net, n)) {
    const a = sectionOf.get(n), b = sectionOf.get(h)
    if (a && b && a !== b) { joined.get(a)!.add(b); joined.get(b)!.add(a) }
  }
  const groups = new Map<string, DeckNode[][]>(), groupKey = (g: DeckNode[][]) => g.map(c => sections.indexOf(c)).sort((a, b) => a - b).join()
  for (let layer = sections.map(c => [c]); layer.length && layer[0].length <= 3;) {
    for (const g of layer) groups.set(groupKey(g), g)
    layer = layer.flatMap(g => g.flatMap(c => [...joined.get(c)!]).filter(c => !g.includes(c)).map(c => [...g, c]))
  }
  for (const group of groups.values()) {
    const c = group.flat()
    if (c.length < SIDE[0] || c.length > MAIN[1]) continue
    const cut = cutPiece(day, nodes, c)
    if (!cut || cut.nodes.length < SIDE[0]) { rejected++; continue }
    const ys = cut.nodes.map(n => n.y), piece: Piece = {
      id: pieces.length, day: di, sections: new Set(group), crossings: crossingsIn(cut.nodes),
      shifted: cut.nodes.some(n => n.kind === 'transition') && [0, 1].every(g => cut.nodes.filter(n => gridOf(n) === g).length >= 5),
      nodes: cut.nodes, cut: cut.cut, spots: new Map(), minY: Math.min(...ys), maxY: Math.max(...ys) }
    // Gates only go in the piece's main walkable part.
    const main = components(cut.nodes, walk(cut.net)).sort((a, b) => b.length - a.length)[0]
    for (const n of main) {
      if (n.kind !== 'flat' || !PLAIN.test(n.src)) continue
      if (nodes.some(m => Math.abs(m.cx - n.cx) < 42 && Math.abs(m.cz - n.cz) < 42 && m.y > n.y + 1 && m.y < n.y + 43)) continue
      piece.spots.set(spotKey(n), n)
    }
    for (const k of piece.spots.keys()) { const l = bySpot.get(k); if (l) l.push(piece.id); else bySpot.set(k, [piece.id]) }
    pieces.push(piece)
  }
})
const shared = new Map<string, string[]>(), touching = pieces.map(() => new Set<number>())
for (const [k, ids] of bySpot) for (const a of ids) for (const b of ids) if (pieces[a].day !== pieces[b].day) {
  touching[a].add(b)
  const q = a + '|' + b, l = shared.get(q)
  if (l) l.push(k); else shared.set(q, [k])
}
console.log(`${days.length} daily levels, ${pieces.length} usable pieces, ${rejected} could not be closed cleanly`)

const far = (a: DeckNode, b: DeckNode) => Math.hypot(a.cx - b.cx, a.cz - b.cz, a.y - b.y) >= GATE_GAP
/** Gate tiles for a choice of pieces, or null. */
function placeGates(slots: Piece[]): string[] | null {
  for (let tries = 0; tries < 40; tries++) {
    const picked: string[] = []
    for (const [, a, b] of SPECS) {
      const options = shuffle([...(shared.get(slots[a].id + '|' + slots[b].id) ?? [])])
      const ok = options.find(k => SPECS.slice(0, picked.length).every(([, c, d], i) => {
        // Gates that appear in the same seed stay apart.
        const seeds = [SLOT_SEED[a], SLOT_SEED[b]]
        if (!seeds.includes(SLOT_SEED[c]) && !seeds.includes(SLOT_SEED[d])) return true
        return far(slots[a].spots.get(k)!, slots[c].spots.get(picked[i])!)
      }))
      if (!ok) break
      picked.push(ok)
    }
    if (picked.length === SPECS.length) return picked
  }
  return null
}

/** Second pieces that can go with a main piece: same level, nothing shared. */
const sameDay = pieces.map(p => pieces.filter(q => q.day === p.day && q.nodes.length <= SIDE[1] && ![...q.sections].some(c => p.sections.has(c))).map(q => q.id))
const isMain = (i: number) => pieces[i].shifted && pieces[i].nodes.length >= MAIN[0]
const mains = pieces.map(p => p.id).filter(isMain)
console.log(`${mains.length} can be a main piece with both grids`)
/** How often each daily level is already used, so the mazes differ. */
const dayUse = new Map<number, number>()
function search(): { slots: Piece[]; gates: string[]; score: number } | null {
  const pick = (ids: number[]) => ids[Math.floor(rand() * ids.length)]
  const s4 = pick(mains), near4 = [...touching[s4]].filter(isMain)
  const s3a = pick(near4)
  const s2a = pick([...(touching[s3a] ?? [])].filter(i => isMain(i) && pieces[i].day !== pieces[s4].day && sameDay[i].some(j => touching[j].has(s4))))
  if (s3a === undefined || s2a === undefined) return null
  const s2b = pick(sameDay[s2a].filter(j => touching[j].has(s4)))
  const used = [s4, s3a, s2a].map(i => pieces[i].day)
  const s3bs = sameDay[s3a]
  const s1a = pick([...touching[s2a]].filter(i => isMain(i) && !used.includes(pieces[i].day) && s3bs.some(j => touching[j].has(i)) && sameDay[i].some(j => touching[j].has(s4))))
  if (s1a === undefined) return null
  const s3b = pick(s3bs.filter(j => touching[j].has(s1a))), s1b = pick(sameDay[s1a].filter(j => touching[j].has(s4)))
  const slots = [s1a, s1b, s2a, s2b, s3a, s3b, s4].map(i => pieces[i])
  const gates = placeGates(slots)
  if (!gates) return null
  const a = slots[0], b = slots[1], mid = (p: Piece, k: 'cx' | 'cz') => p.nodes.reduce((s, n) => s + n[k], 0) / p.nodes.length
  const apart = Math.hypot(mid(a, 'cx') - mid(b, 'cx'), mid(a, 'cz') - mid(b, 'cz'))
  // Prefer walkways that pass under each other, S1's second piece above and close to the first, and walkable sizes.
  const size = slots.reduce((s, p, i) => s + Math.max(0, Math.abs(p.nodes.length - (MAIN_SLOTS.includes(i) ? 50 : 20)) - 10), 0)
  const under = [1, 2, 3, 4].reduce((s, seed) => s + Math.min(12, crossingsIn(slots.filter((_, i) => SLOT_SEED[i] === seed).flatMap(p => p.nodes))), 0), lift = slots.reduce((s, p) => s + Math.min(3, Math.round((p.maxY - p.minY) / 21.5)), 0)
  return { slots, gates, score: -25 * slots.filter((_, i) => MAIN_SLOTS.includes(i)).reduce((s, p) => s + (dayUse.get(p.day) ?? 0), 0) + under * 2 + lift * 3 - size * 0.4 - apart * 0.08 + (b.maxY > a.maxY ? 15 : 0) }
}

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
/** Fit walls, doors and cisterns in every seed. Null when a gate tile or a way between two gates did not survive that. */
function finish(slots: Piece[], gates: string[]) {
  const seeds = []
  for (const s of [1, 2, 3, 4]) {
    const kept = slots.filter((_, i) => SLOT_SEED[i] === s), cuts = kept.map(p => p.cut), level = days[kept[0].day]
    const day = { ...smallDay(cuts.flatMap(c => c.lt), cuts.flatMap(c => c.bw)), cb: cuts.flatMap(c => c.cb) }
    const pools = Array.from({ length: level.cp.length / 6 }, (_, i) => level.cp.slice(i * 6, i * 6 + 6))
    const done = finishSeed(day, cuts.flatMap(c => c.walls), neverWall[kept[0].day], pools, table.strings, table.boxSets, level.s, CISTERNS)
    if (!done || done.net.nodes.some(n => n.kind === 'transition' && sideOpen(done.net, n))) return null
    const parts = components(done.net.nodes, walk(done.net)), spots = new Map(done.net.nodes.filter(n => n.kind === 'flat' && PLAIN.test(n.src)).map(n => [spotKey(n), n]))
    for (const slot of slots.keys()) if (SLOT_SEED[slot] === s) {
      const mine = gates.filter((_, i) => SPECS[i][1] === slot || SPECS[i][2] === slot).map(k => spots.get(k))
      if (mine.some(n => !n) || !parts.some(c => mine.every(n => c.includes(n!)))) return null
    }
    seeds.push({ ...done, spots })
  }
  return seeds
}

/** Steps on foot from a tile, within its seed. */
function stepsFrom(net: DeckNetwork, start: DeckNode): Map<DeckNode, number> {
  const near = new Map<DeckNode, Set<DeckNode>>(net.nodes.map(n => [n, new Set()])), out = new Map([[start, 0]])
  for (const n of net.nodes) for (const m of walk(net)(n)) { near.get(n)!.add(m); near.get(m)!.add(n) }
  for (const [n, d] of out) for (const m of near.get(n)!) if (!out.has(m)) out.set(m, d + 1)
  return out
}
/** The puzzle: gate 1-4 stays dark until the orb lies in the bowl. The bowl takes the place of the roof nearest to that gate in S4.
 *  The orb lies in S2's second piece, about ORB_WALK tiles from gate 2-4, the only way in: so the lock is found before the key. */
function placePuzzle(seeds: NonNullable<ReturnType<typeof finish>>, gates: string[]): { orb: DeckNode; bowl: number[] } | null {
  const s2 = seeds[1], s4 = seeds[3], door = s2.spots.get(gates[4])!, lock = s4.spots.get(gates[2])!
  const orb = [...stepsFrom(s2.net, door)].filter(([n, d]) => d >= 3 && n.kind === 'flat' && PLAIN.test(n.src) && !gates.includes(spotKey(n))).sort((a, b) => Math.abs(a[1] - ORB_WALK) - Math.abs(b[1] - ORB_WALK))[0]?.[0]
  const reach = stepsFrom(s4.net, lock), bw = s4.day.bw
  let best = -1, bestCost = 9
  for (let i = 0; i < bw.length; i += 10) {
    const [x, y, z] = bw.slice(i + 1, i + 4)
    const rim = [...reach].filter(([n]) => n.kind !== 'ramp' && Math.abs(n.y - y) < 1 && Math.abs(n.cx - x) <= 33 && Math.abs(n.cz - z) <= 33)
    if (rim.length < 3 || s4.net.nodes.some(n => n.y > y + 1 && n.y < y + 43 && Math.abs(n.cx - x) < 54 && Math.abs(n.cz - z) < 54)) continue
    const cost = Math.min(...rim.map(r => r[1]))
    if (cost < bestCost) { bestCost = cost; best = i }
  }
  if (!orb || best < 0) return null
  bw[best] = table.strings.indexOf(CONFIG.pinkzone.magentaTileSrc)
  return { orb, bowl: [bw[best + 1], bw[best + 2] + 0.5, bw[best + 3], bestCost] }
}

const mazes: unknown[] = [], usedStarts = new Set<number>()
const t0 = Date.now()
const at = (n: DeckNode) => [n.cx, n.y + 0.5, n.cz]
while (mazes.length < MAZES && Date.now() - t0 < 60000) {
  const found: NonNullable<ReturnType<typeof search>>[] = []
  for (let i = 0; i < 3000; i++) { const r = search(); if (r && !usedStarts.has(r.slots[0].id)) found.push(r) }
  found.sort((a, b) => b.score - a.score)
  // Of the best, prefer the ones where the rules leave room for cisterns in several seeds.
  const finished = found.slice(0, 40).flatMap(f => { const seeds = finish(f.slots, f.gates); return seeds ? [{ ...f, seeds, score: f.score + 15 * seeds.filter(s => s.cisterns).length }] : [] })
  for (const { slots, gates, score, seeds } of finished.sort((a, b) => b.score - a.score)) {
    const gateNodes = SPECS.map(([, a], i) => slots[a].spots.get(gates[i])!)
    const spawn = [...slots[0].spots.keys()].map(k => seeds[0].spots.get(k)).filter((n): n is DeckNode => !!n && gateNodes.every(g => Math.hypot(g.cx - n.cx, g.cz - n.cz) > 60))
      .sort((a, b) => Math.hypot(a.cx - gateNodes[0].cx, a.cz - gateNodes[0].cz) - Math.hypot(b.cx - gateNodes[0].cx, b.cz - gateNodes[0].cz))[0]
    const puzzle = spawn && placePuzzle(seeds, gates)
    if (!spawn || !puzzle) continue
    usedStarts.add(slots[0].id)
    for (const i of MAIN_SLOTS) dayUse.set(slots[i].day, (dayUse.get(slots[i].day) ?? 0) + 1)
    const low = Math.min(...seeds.flatMap(s => s.net.nodes.map(n => n.y)))
    mazes.push({
      days: [1, 2, 3, 4].map(s => days[slots[SLOT_SEED.indexOf(s)].day].s),
      spawn: at(spawn), water: low - 43.5,
      gates: SPECS.map(([id], i) => ({ id, at: at(gateNodes[i]) })),
      light: at(gateNodes[2]), orb: at(puzzle.orb), bowl: puzzle.bowl.slice(0, 3),
      seeds: seeds.map(s => ({
        parts: partsOf(s.day), floors: s.net.nodes.filter(n => n.kind === 'flat').flatMap(at),
        pools: Array.from({ length: s.day.cp.length / 6 }, (_, i) => s.day.cp.slice(i * 6, i * 6 + 5)).flat(),
      })),
    })
    const count = (s: { day: PrebuiltDay }, re: RegExp) => s.day.cb.filter((v, i) => i % 10 === 1 && s.day.cb[i - 1] === CB_KIND_WALL && re.test(table.strings[v])).length
    console.log(`maze ${mazes.length}: tiles ${seeds.map(s => s.net.nodes.length).join('/')}, walls ${seeds.map(s => count(s, /./)).join('/')}, doors ${seeds.map(s => count(s, /door/)).join('/')}, cisterns ${seeds.map(s => s.cisterns).join('/')}, filled holes ${seeds.map(s => s.filled).join('/')}, models ${seeds.reduce((n, s) => n + partsOf(s.day).length / 8, 0)}, bowl ${puzzle.bowl[3]} and orb ${stepsFrom(seeds[1].net, seeds[1].spots.get(gates[4])!).get(puzzle.orb)} tiles from their gates, crossings ${seeds.map(s => crossingsIn(s.net.nodes)).join('/')}, score ${score.toFixed(0)}`)
    break
  }
}
if (mazes.length < MAZES) throw new Error(`only ${mazes.length} of ${MAZES} mazes found`)
const json = JSON.stringify({ strings, boxSets, mazes })
writeFileSync(OUT, json + '\n')
console.log(`${OUT}: ${(json.length / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(0)} s`)
