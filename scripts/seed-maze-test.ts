/** Checks the seed maze layout (src/seedMaze/layout.ts) and the placed tile models: npm run seed-maze-test */
import assert from 'node:assert'
import { existsSync, readFileSync } from 'node:fs'
import { ALL_DIRS, Dir, DX, DZ, OPP } from '../src/level/tiles'
import { armsAt, CELL_M, cellX, cellZ, DROPS, Gate, GATES, MAPS, MazeTile, nextCell, otherSeed, RAMP_UP, SEED_IDS, SeedId, SPAWN, TIER_M, tierAt, tierY, TILE_SCALE, tilesFor } from '../src/seedMaze/layout'

const W = MAPS[1][0].length, H = MAPS[1].length
type Pos = { s: SeedId; c: number; r: number }
const key = (p: Pos) => p.s + ':' + p.c + ',' + p.r
const tiles = Object.fromEntries(SEED_IDS.map(s => [s, tilesFor(s)])) as Record<SeedId, MazeTile[]>

/** World-space corner points of a model's collider (glTF x is mirrored in Decentraland). */
const cache = new Map<string, number[][]>()
function colliderPoints(src: string): number[][] {
  let pts = cache.get(src)
  if (!pts) {
    const b = readFileSync(src), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n)
    const node = j.nodes.find((d: any) => d.name === 'tile_collider')
    assert(node && j.nodes.some((d: any) => d.name === 'body'), src + ' needs body and tile_collider nodes')
    const [tx, ty, tz] = node.translation ?? [0, 0, 0], [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1]
    pts = []
    for (const p of j.meshes[node.mesh].primitives) {
      const a = j.accessors[p.attributes.POSITION], v = j.bufferViews[a.bufferView], off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), st = v.byteStride ?? 12
      for (let i = 0; i < a.count; i++) {
        const [x, y, z] = [0, 4, 8].map(k => bin.readFloatLE(off + i * st + k))
        const cx = 2 * (qy * z - qz * y), cy = 2 * (qz * x - qx * z), cz = 2 * (qx * y - qy * x)
        pts.push([-(x + qw * cx + qy * cz - qz * cy + tx), y + qw * cy + qz * cx - qx * cz + ty, z + qw * cz + qx * cy - qy * cx + tz])
      }
    }
    cache.set(src, pts)
  }
  return pts
}
const placed = (t: MazeTile) => colliderPoints(t.src).map(([x, y, z]) => {
  for (let i = 0; i < t.r; i++) [x, z] = [z, -x]
  return [t.x + x * TILE_SCALE, t.y + y * TILE_SCALE, t.z + z * TILE_SCALE]
})

for (const s of SEED_IDS) {
  assert.equal(MAPS[s].length, H)
  for (const row of MAPS[s]) assert.equal(row.length, W, `S${s} row width`)
  for (const t of tiles[s]) {
    assert(existsSync(t.src), t.src)
    const pts = placed(t), cx = cellX(t.col), cz = cellZ(t.row), up = RAMP_UP[MAPS[s][t.row][t.col]]
    for (const [x, , z] of pts) assert(Math.abs(x - cx) < CELL_M / 2 + 0.05 && Math.abs(z - cz) < CELL_M / 2 + 0.05, `S${s} ${t.col},${t.row}: model leaves its cell`)
    for (const d of ALL_DIRS) {
      // Highest point of the model on this edge of the cell, if there is an arm.
      const edge = pts.filter(([x, , z]) => Math.abs((x - cx) * DX[d] + (z - cz) * DZ[d] - CELL_M / 2) < 0.05)
      const top = edge.length ? Math.max(...edge.map(p => p[1])) : -Infinity
      const want = tierY(t.tier) + (up === d ? TIER_M : 0)
      if (armsAt(s, t.col, t.row).includes(d)) assert(Math.abs(top - want) < 0.05, `S${s} ${t.col},${t.row} ${t.type} side ${d}: deck at ${top}, want ${want}`)
      else assert(top < tierY(t.tier) - 0.5, `S${s} ${t.col},${t.row} ${t.type}: unexpected arm on side ${d}`)
    }
  }
  // Every arm leads somewhere: no walkway ends in the air.
  for (const t of tiles[s]) for (const d of armsAt(s, t.col, t.row)) {
    const n = nextCell(t.col, t.row, d)
    assert(armsAt(s, n.col, n.row).includes(OPP[d]), `S${s} ${t.col},${t.row}: arm ${d} ends in the air`)
    const up = RAMP_UP[MAPS[s][t.row][t.col]]
    if (up !== undefined) assert.equal(tierAt(s, n.col, n.row), t.tier + (up === d ? 1 : 0), `S${s} ramp ${t.col},${t.row}`)
  }
}
for (const d of DROPS) {
  const n = nextCell(d.col, d.row, d.dir)
  assert.equal(tierAt(d.seed, n.col, n.row), tierAt(d.seed, d.col, d.row) - 1, 'a ledge drops exactly one level')
}
for (const g of GATES) {
  const [a, b] = g.seeds.map(s => tierAt(s, g.col, g.row))
  assert(a > 0 && a === b, `gate ${g.id}: flat tile at the same height in both seeds`)
}

/** Walk along arms and drop off ledges. reckless also allows leaping off any side to any lower tile around. */
function moves(p: Pos, reckless: boolean): Pos[] {
  const out: Pos[] = [], tier = tierAt(p.s, p.c, p.r)
  for (const d of armsAt(p.s, p.c, p.r) as Dir[]) {
    const n = nextCell(p.c, p.r, d), nt = tierAt(p.s, n.col, n.row)
    if (!tier || !nt || nt <= tier) out.push({ s: p.s, c: n.col, r: n.row })
  }
  if (reckless) for (const t of tiles[p.s]) if (Math.abs(t.col - p.c) <= 1 && Math.abs(t.row - p.r) <= 1 && tier > t.tier) out.push({ s: p.s, c: t.col, r: t.row })
  return out
}
/** Fewest gate trips to every reachable cell. */
function explore(start: Pos, reckless: boolean, useGates = true): Map<string, { trips: number; path: string }> {
  const seen = new Map([[key(start), { trips: 0, path: 'S' + start.s }]])
  let layer = [start]
  while (layer.length) {
    const next: Pos[] = []
    for (let i = 0; i < layer.length; i++) {
      const p = layer[i], at = seen.get(key(p))!
      for (const q of moves(p, reckless)) if (!seen.has(key(q))) { seen.set(key(q), at); layer.push(q) }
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
for (const reckless of [false, true]) {
  const all = explore(spawn, reckless), label = reckless ? 'leaping off anywhere' : 'walking and ledges'
  for (const s of SEED_IDS) for (const t of tiles[s]) assert(all.has(key({ s, c: t.col, r: t.row })), `${label}: S${s} ${t.col},${t.row} unreachable`)
  assert(!explore(spawn, reckless, false).has(key(island)), `${label}: S1's high tile must need a swap`)
  // Never stuck: the spawn can be reached again from every tile.
  for (const s of SEED_IDS) for (const t of tiles[s]) assert(explore({ s, c: t.col, r: t.row }, reckless).has(key(spawn)), `${label}: stuck at S${s} ${t.col},${t.row}`)
  const i = all.get(key(island))!
  assert.equal(i.trips, 4)
  console.log(`${label}: every tile reachable, always a way back. S1's high tile: ${i.trips} gate trips (${i.path})`)
}
console.log(`${GATES.length} gates. Tiles: ${SEED_IDS.map(s => 'S' + s + ' ' + tiles[s].length).join(', ')}. Area ${W * CELL_M} x ${H * CELL_M} m, decks at ${[1, 2, 3].map(t => tierY(t).toFixed(1)).join(' / ')} m`)
console.log('[SeedMazeTest] passed')
