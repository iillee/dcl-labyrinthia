/** Checks many generated seed mazes (src/seedMaze/generate.ts, layout.ts) against the real tile models: npm run seed-maze-test */
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { ALL_DIRS, DX, DZ, OPP } from '../src/level/tiles'
import { Cell, cellKey, step } from '../src/seedMaze/generate'
import { CELL_M, cellX, cellZ, COLS, GATES, MazeTile, otherSeed, planOf, ROWS, SEED_IDS, SeedId, SPAWN, TIER_M, tierAt, tierY, TILE_SCALE, tilesFor, useMazeSeed, ZONES } from '../src/seedMaze/layout'

const MAZES = 300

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

/** Deck height of a cell on one side, or null where it is closed. */
const deckAt = (c: Cell, d: number) => c.arms.includes(d as any) ? tierY(c.tier) + (c.up === d ? TIER_M : 0) : null

type Pos = { s: SeedId; c: Cell }
/** Fewest gate trips to every reachable tile. */
function explore(useGates: boolean): Map<Cell, { trips: number; path: string }> {
  const first: Pos = { s: 1, c: planOf(1).get(cellKey(SPAWN.col, SPAWN.row))! }
  const seen = new Map([[first.c, { trips: 0, path: 'S1' }]])
  for (let layer = [first]; layer.length;) {
    const next: Pos[] = []
    for (let i = 0; i < layer.length; i++) for (const d of layer[i].c.arms) {
      const { s, c } = layer[i], n = step(c.col, c.row, d), q = planOf(s).get(cellKey(n.col, n.row))!
      if (!seen.has(q)) { seen.set(q, seen.get(c)!); layer.push({ s, c: q }) }
    }
    if (useGates) for (const { s, c } of layer) for (const g of GATES) if (g.col === c.col && g.row === c.row && g.seeds.includes(s)) {
      const o = otherSeed(g, s), q = planOf(o).get(cellKey(g.col, g.row))!, at = seen.get(c)!
      if (!seen.has(q)) { seen.set(q, { trips: at.trips + 1, path: at.path + '>S' + o }); next.push({ s: o, c: q }) }
    }
    layer = next
  }
  return seen
}

const shapes = new Set<string>(), ramps = { 1: 0, 2: 0, 3: 0, 4: 0 }, count = { 1: 0, 2: 0, 3: 0, 4: 0 }
let slowest = 0, joins = 0
for (let maze = 1; maze <= MAZES; maze++) {
  const t0 = performance.now()
  useMazeSeed(maze)
  slowest = Math.max(slowest, performance.now() - t0)
  let shape = ''
  for (const s of SEED_IDS) {
    const at = (c: { col: number; row: number }) => `maze ${maze} S${s} ${c.col},${c.row}`, plan = planOf(s), tiles = tilesFor(s)
    assert.equal(tiles.length, plan.size)
    for (const t of tiles) {
      const c = plan.get(cellKey(t.col, t.row))!, pts = placed(t), cx = cellX(t.col), cz = cellZ(t.row)
      assert(t.col >= 0 && t.col < COLS && t.row >= 0 && t.row < ROWS && c.tier >= 1 && c.tier <= 3)
      count[s]++
      if (c.up !== undefined) ramps[s]++
      shape += cellKey(t.col, t.row) + t.type + t.r + t.tier + ';'
      assert(c.arms.length >= 2, at(t) + ': dead end')
      for (const d of ALL_DIRS) {
        const want = deckAt(c, d), n = step(t.col, t.row, d), other = plan.get(cellKey(n.col, n.row))
        // The real model has its deck exactly there, and nothing on the closed sides.
        const edge = pts.filter(([x, , z]) => Math.abs((x - cx) * DX[d] + (z - cz) * DZ[d] - CELL_M / 2) < 0.05)
        const top = edge.length ? Math.max(...edge.map(p => p[1])) : -Infinity
        if (want === null) { assert(top < tierY(t.tier) - 0.5, at(t) + ': model has an arm on closed side ' + d); continue }
        assert(Math.abs(top - want) < 0.05, `${at(t)}: ${t.type} deck at ${top}, want ${want}`)
        // Every opening meets a neighbour's opening at the same height. Ramps included.
        assert(other && deckAt(other, OPP[d]) !== null && Math.abs(deckAt(other, OPP[d])! - want) < 0.001, at(t) + ': side ' + d + ' does not join')
        joins++
      }
    }
    for (const g of GATES) if (g.seeds.includes(s)) assert.equal(tierAt(s, g.col, g.row), g.tier, at(g) + ': gate ' + g.id + ' needs its flat tile')
  }
  shapes.add(shape)
  assert.equal(tierAt(1, SPAWN.col, SPAWN.row), 1, 'spawn')
  // Links and gates all work both ways, so reaching everything also means there is always a way back.
  const all = explore(true), island = planOf(1).get(cellKey(2, 3))!
  for (const s of SEED_IDS) for (const c of planOf(s).values()) assert(all.has(c), `maze ${maze} S${s} ${c.col},${c.row} unreachable`)
  assert(!explore(false).has(island), 'S1 high piece needs a swap')
  assert.equal(all.get(island)!.path, 'S1>S2>S3>S4>S1')
}
assert(shapes.size > MAZES * 0.98, 'mazes differ: ' + shapes.size)
assert.equal(Object.values(ZONES).flat().flatMap(z => z.gates).length, GATES.length * 2)
console.log(`${MAZES} mazes, ${shapes.size} different. ${joins} openings checked against the models, all join. Slowest build ${slowest.toFixed(0)} ms`)
console.log(SEED_IDS.map(s => `S${s} ${(count[s] / MAZES).toFixed(1)} tiles, ${(ramps[s] / MAZES).toFixed(1)} ramps`).join(' | '))
console.log('[SeedMazeTest] passed')
