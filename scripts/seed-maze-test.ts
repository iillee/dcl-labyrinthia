/** Checks the seed maze layout (src/seedMaze/layout.ts): npm run seed-maze-test */
import assert from 'node:assert'
import { blocksFor, cellAt, cellX, cellZ, Gate, GATES, MAPS, otherSeed, RAMP_DIR, SEED_IDS, SeedId, SPAWN, tierAt } from '../src/seedMaze/layout'

const W = MAPS[1][0].length, H = MAPS[1].length
type Pos = { s: SeedId; c: number; r: number }
const key = (p: Pos) => p.s + ':' + p.c + ',' + p.r

for (const s of SEED_IDS) {
  assert.equal(MAPS[s].length, H)
  MAPS[s].forEach((row, r) => {
    assert.equal(row.length, W, `S${s} row ${r} width`)
    ;[...row].forEach((ch, c) => {
      const d = RAMP_DIR[ch]
      if (d) assert(tierAt(s, c - d[0], r - d[1]) && tierAt(s, c + d[0], r + d[1]) === tierAt(s, c - d[0], r - d[1]) + 1, `S${s} ramp at ${c},${r} must join two decks`)
    })
  })
}
for (const g of GATES) {
  const [a, b] = g.seeds.map(s => tierAt(s, g.col, g.row))
  assert(a > 0 && a === b, `gate ${g.id}: floor at the same height in both seeds`)
}

/** Walk, take ramps, drop down. hop also allows a running jump over one empty cell to the same height or lower. */
function moves(p: Pos, hop: boolean): Pos[] {
  const out: Pos[] = [], here = cellAt(p.s, p.c, p.r), ramp = RAMP_DIR[here]
  for (const d of Object.values(RAMP_DIR)) {
    const q = { s: p.s, c: p.c + d[0], r: p.r + d[1] }
    if (ramp) { if (d[0] * ramp[1] === d[1] * ramp[0]) out.push(q); continue }
    const t = tierAt(p.s, p.c, p.r), there = cellAt(p.s, q.c, q.r), rd = RAMP_DIR[there]
    if (rd) {
      const low = tierAt(p.s, q.c - rd[0], q.r - rd[1])
      if ((rd[0] === d[0] && rd[1] === d[1]) || (rd[0] === -d[0] && rd[1] === -d[1]) || t > low) out.push(q)
    } else if (there !== '.') { if (tierAt(p.s, q.c, q.r) <= t) out.push(q) }
    else if (hop) { const j = { s: p.s, c: q.c + d[0], r: q.r + d[1] }, jt = tierAt(j.s, j.c, j.r); if (jt && jt <= t) out.push(j) }
  }
  return out
}
/** Fewest gate trips to every reachable cell. */
function explore(start: Pos, hop: boolean, useGates = true): Map<string, { trips: number; path: string }> {
  const seen = new Map([[key(start), { trips: 0, path: 'S' + start.s }]])
  let layer = [start]
  while (layer.length) {
    const next: Pos[] = []
    for (let i = 0; i < layer.length; i++) {
      const p = layer[i], at = seen.get(key(p))!
      for (const q of moves(p, hop)) if (!seen.has(key(q))) { seen.set(key(q), at); layer.push(q) }
    }
    if (useGates) for (const p of layer) for (const g of GATES) if (g.col === p.c && g.row === p.r && g.seeds.includes(p.s)) {
      const q = { ...p, s: otherSeed(g, p.s) }, at = seen.get(key(p))!
      if (!seen.has(key(q))) { seen.set(key(q), { trips: at.trips + 1, path: at.path + '>S' + q.s }); next.push(q) }
    }
    layer = next
  }
  return seen
}

const spawn: Pos = { s: 1, c: SPAWN.col, r: SPAWN.row }
const gatePos = (g: Gate, s: SeedId): Pos => ({ s, c: g.col, r: g.row })
const island = gatePos(GATES.find(g => g.id === '1-4')!, 1)
for (const hop of [false, true]) {
  const all = explore(spawn, hop), label = hop ? 'with running jumps' : 'walking only'
  for (const s of SEED_IDS) MAPS[s].forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') assert(all.has(key({ s, c, r })), `${label}: S${s} ${c},${r} unreachable`) }))
  assert(!explore(spawn, hop, false).has(key(island)), `${label}: S1's high block must need a swap`)
  // Never stuck: the spawn can be reached again from both sides of every gate.
  for (const g of GATES) for (const s of g.seeds) assert(explore(gatePos(g, s), hop).has(key(spawn)), `${label}: no way back from gate ${g.id} in S${s}`)
  const i = all.get(key(island))!
  console.log(`${label}: every cell reachable, always a way back. S1's high block: ${i.trips} gate trips (${i.path})`)
}
const n = SEED_IDS.map(s => 'S' + s + ' ' + blocksFor(s).length)
console.log(`${GATES.length} gates. Blocks: ${n.join(', ')}. Area ${cellX(W - 1) - cellX(0) + 8} x ${cellZ(0) - cellZ(H - 1) + 8} m`)
console.log('[SeedMazeTest] passed')
