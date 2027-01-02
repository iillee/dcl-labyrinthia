/** Checks every maze in src/data/seedMazes.json: npm run seed-maze-test */
import assert from 'node:assert'
import { existsSync, readFileSync } from 'node:fs'
import { archInstance, quarterRotate } from '../src/level/architectureMesh'
import { auditCisterns } from '../src/level/cisternEnclosure'
import { DeckNetwork, DeckNode } from '../src/level/deckEnds'
import { CELL, MAZE_ORIGIN } from '../src/level/generator'
import { meshFloorBelow, solidMesh, sphereContact } from '../src/level/orbSolids'
import { LIFT } from '../src/level/updraftLift'
import { hutLifts } from '../src/seedMaze/layout'
import { cutsInfill, highestNear, placedOf, ROOF_OVER, roofOver } from './seedArchitecture'
import { tileWalkBoxes } from '../src/level/walkBoxes'
import { auditPathWalls } from '../src/level/pathDoors'
import { PrebuiltDay } from '../src/level/prebuiltTypes'
import { auditVegetation } from '../src/level/vegetationSupport'
import type { SeedMazeTable } from '../src/seedMaze/layout'

const data = JSON.parse(readFileSync('src/data/seedMazes.json', 'utf8')) as SeedMazeTable
for (const s of data.strings) for (const f of s.includes('/') ? [s] : ['', '-mint', '-gold', '-lime'].map(c => 'assets/models/props/moss-' + s + c + '.glb')) assert(existsSync(f), f)
let plants = 0
const sizes: number[][] = []
let joins = 0, tiles = 0, props = 0, shifts = 0, under = 0, walls = 0, doors = 0, pools = 0, farGate = 0, farBowl = 0
const DX = [0, 1, 0, -1], DZ = [1, 0, -1, 0]
/** 1 = on the grid shifted by half a tile. */
const gridOf = (n: DeckNode) => Math.abs(Math.round((n.cx - MAZE_ORIGIN) / (CELL / 2))) % 2 === 0 ? 1 : 0
/** Walkways that touch the side of a connector tile. */
function sideHosts(net: DeckNetwork, n: DeckNode): DeckNode[] {
  if (n.kind !== 'transition') return []
  const t = n.transitionSide, x = n.cx + DX[t] * 32.6, z = n.cz + DZ[t] * 32.6
  return net.nodes.filter(m => m !== n && m.kind !== 'ramp' && Math.abs(m.y - n.y) < 1.5 && (
    (Math.abs(m.cx - x) <= 10.05 && Math.abs(m.cz - z) <= 10.05) || [...m.ports.keys()].some(d => {
      const along = (x - m.cx) * DX[d] + (z - m.cz) * DZ[d], across = Math.abs((z - m.cz) * DX[d] - (x - m.cx) * DZ[d])
      return along >= -10.05 && along <= 32.05 && across <= 10.05
    })))
}

const quarters = (net: DeckNetwork, n: DeckNode) => n.kind !== 'tower' && n.kind !== 'hut' ? [] : net.nodes.filter(m => m.kind === n.kind && Math.abs(m.hutX - n.hutX) < 0.1 && Math.abs(m.hutZ - n.hutZ) < 0.1 && Math.abs(m.y - n.y) < 0.1)
const shapesDone = new Map<string, string[]>()
/** Walk with the real collision meshes from one quarter of a tower or hut to the other three, and to the middle. */
function walkThrough(parts: number[], h: { x: number; z: number; top: number }, middle: boolean): string[] {
  const near: number[][] = []
  for (let i = 0; i < parts.length; i += 8) if (Math.abs(parts[i + 2] + 0.5 - h.top) < 1 && Math.abs(parts[i + 1] - h.x) < 110 && Math.abs(parts[i + 3] - h.z) < 110) near.push(parts.slice(i, i + 6))
  const key = JSON.stringify([middle, near.map(p => [p[0], ...[p[1] - h.x, p[3] - h.z].map(Math.round), p[4]]).sort()])
  if (shapesDone.has(key)) return shapesDone.get(key)!
  const meshes = near.flatMap(([src, x, y, z, yaw, s]) => { const a = archInstance(data.strings[src], x, y, z, yaw, s); return a ? [solidMesh(a.mesh.tri, (u, v, w) => { const [dx, dz] = quarterRotate(u * s, w * s, a.r); return [x + dx, y + v * s, z + dz] }, {} as never)] : [] })
  const free = (x: number, z: number) => meshes.some(m => (meshFloorBelow(m, x, z, h.top + 0.7)?.y ?? -1) > h.top - 0.7) && !sphereContact(meshes, x, h.top + 1.2, z, 0.5)
  const seen = new Set(['-32,-32']), goals = ['-32,32', '32,32', '32,-32', ...(middle ? ['0,0'] : [])]
  for (const k of seen) for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
    const [a, b] = k.split(',').map(Number), x = a + dx, z = b + dz, q = x + ',' + z
    if (!seen.has(q) && Math.abs(x) <= 44 && Math.abs(z) <= 44 && (goals.includes(q) || free(h.x + x, h.z + z))) seen.add(q)
  }
  const missed = goals.filter(g => !seen.has(g))
  shapesDone.set(key, missed)
  return missed
}
/** Pieces whose solid part stands on a walkway below them, by the real meshes. Doorways have their own check (auditPathWalls). */
function pillarsOnWalkways(net: DeckNetwork, parts: number[]): string[] {
  const out: string[] = [], placed = placedOf(net.nodes), pieces: NonNullable<ReturnType<typeof archInstance>>[] = []
  for (let i = 0; i < parts.length; i += 8) {
    const src = data.strings[parts[i]], a = src.includes('-door') ? null : archInstance(src, parts[i + 1], parts[i + 2], parts[i + 3], parts[i + 4], parts[i + 5])
    if (a) pieces.push(a)
  }
  net.nodes.forEach((n, i) => {
    const t = placed[i]
    for (const a of pieces) {
      if (a.y < n.y + 3 || a.hi[0] < n.cx - 32 || a.lo[0] > n.cx + 32 || a.hi[2] < n.cz - 32 || a.lo[2] > n.cz + 32 || a.lo[1] > n.y + 26) continue
      const tri = a.mesh.tri
      const hit = tileWalkBoxes(t).some(b => {
        for (let x = b.x0 + 2; x < b.x1; x += 4) for (let z = b.z0 + 2; z < b.z1; z += 4) {
          const up = t.type === 'ramp' ? 21.534 * Math.max(0, Math.min(1, ((x - n.cx) * DX[t.r] + (z - n.cz) * DZ[t.r] + 32) / 64)) : 0
          const [p, q] = quarterRotate((x - a.x) / a.s, (z - a.z) / a.s, -a.r), u = p + 1e-4, w = q + 1.3e-4, v = (n.y + 2.5 + up - a.y) / a.s
          let above = 0
          for (let k = 0; k < tri.length; k += 9) {
            const d = (tri[k + 5] - tri[k + 8]) * (tri[k] - tri[k + 6]) + (tri[k + 6] - tri[k + 3]) * (tri[k + 2] - tri[k + 8]); if (Math.abs(d) < 1e-9) continue
            const e = ((tri[k + 5] - tri[k + 8]) * (u - tri[k + 6]) + (tri[k + 6] - tri[k + 3]) * (w - tri[k + 8])) / d, f = ((tri[k + 8] - tri[k + 2]) * (u - tri[k + 6]) + (tri[k] - tri[k + 6]) * (w - tri[k + 8])) / d
            if (e >= 0 && f >= 0 && e + f <= 1 && e * tri[k + 1] + f * tri[k + 4] + (1 - e - f) * tri[k + 7] > v) above++
          }
          if (above % 2) return true
        }
        return false
      })
      if (hit) out.push(`${a.src.split('/').pop()} at ${[a.x, a.y, a.z].map(Math.round)} stands on ${n.kind} ${[n.cx, n.y, n.cz].map(Math.round)}`)
    }
  })
  return out
}
let cutInfills = 0
const count = { towers: 0, huts: 0, roofs: 0 }, heights = new Set<string>()
let hutCount = 0
const overs: number[] = [], rises: number[] = [], liftSeeds: number[] = []
let fewest = Infinity, most = 0

data.mazes.forEach((maze, mi) => {
  // Rebuild the walkway network from only the parts the scene will place.
  const nets = maze.seeds.map(({ parts, pools: water }, si) => {
    const lt: number[] = [], bw: number[] = [], cb: number[] = [], cp: number[] = []
    for (let i = 0; i < parts.length; i += 8) {
      const row = parts.slice(i, i + 6)
      if (data.strings[parts[i]].includes('/pinkzone/')) bw.push(...row, 1, -1, 0, 0)
      else if (data.strings[parts[i]].includes('/archinfill/')) cb.push(0, ...row, parts[i + 6], 0, 0)
      else lt.push(...row, 0, 1, 0, parts[i + 7])
    }
    for (let i = 0; i < water.length; i += 5) cp.push(...water.slice(i, i + 5), 0)
    const day = { lt, bw, cb, cp, cw: [], fb: [0, -999, 0, 0, 0] } as unknown as PrebuiltDay, at = `maze ${mi + 1} S${si + 1}`
    // The daily level's own checks: no wall across a path, no cistern with an open side.
    const net = new DeckNetwork(day, data.strings, data.boxSets), contacts = auditPathWalls(day, data.strings, data.boxSets, net)
    assert.deepEqual(contacts.filter(c => c.status === 'closed').map(c => [c.wall.src, c.wall.x, c.wall.y, c.wall.z]), [], at + ': wall across a path')
    assert.deepEqual(auditCisterns(day, data.strings), [], at + ': open cistern')
    assert(water.length, at + ': no cistern')
    // Every plant hangs from something in its own seed.
    const q = maze.seeds[si].plants, ms = Array.from({ length: q.length / 8 }, (_, k) => [...q.slice(k * 8, k * 8 + 8), 0]).flat()
    assert.deepEqual(auditVegetation({ ...day, ms }, data.strings), [], at + ': loose plants')
    plants += q.length / 8
    for (let i = 0; i < cb.length; i += 10) {
      walls++
      if (!data.strings[cb[i + 1]].includes('-door')) continue
      doors++
      assert(contacts.some(c => c.wall.index === i), `${at}: door without a path at ${cb.slice(i + 2, i + 5)}`)
    }
    pools += water.length / 5
    return net
  })
  nets.forEach((net, i) => {
    // Connector tiles join a walkway on the other grid with their side: that walkway must be there too.
    const connectors = net.nodes.filter(n => n.kind === 'transition')
    for (const n of connectors) {
      const h = sideHosts(net, n)
      assert(h.length, `maze ${mi + 1} S${i + 1}: connector ends in the air at ${[n.cx, n.y, n.cz].map(Math.round)}`)
      assert(h.some(m => gridOf(m) !== gridOf(n)) || n.ports.size, 'connector joins the two grids')
    }
    assert(connectors.length, `maze ${mi + 1} S${i + 1}: no grid shift`)
    shifts += connectors.length
    for (const g of [0, 1]) assert(net.nodes.filter(n => gridOf(n) === g).length >= 5, `maze ${mi + 1} S${i + 1}: hardly anything on grid ${g}`)
    for (const a of net.nodes) for (const b of net.nodes) if (a.y > b.y + 30 && a.y < b.y + 100 && gridOf(a) !== gridOf(b) && Math.abs(a.cx - b.cx) < 42 && Math.abs(a.cz - b.cz) < 42) under++
    // Walls hang between two tiles at their own height, roofs and platforms lie on at least two.
    const p = maze.seeds[i].parts
    for (let k = 0; k < p.length; k += 8) if (/arch-infill|pinkzone|-cap\.glb$/.test(data.strings[p[k]]) && !data.strings[p[k]].includes('tile32-')) {
      const hosts = net.nodes.filter(n => Math.abs(n.y - p[k + 2]) < 1.5 && Math.abs(n.cx - p[k + 1]) <= 33 && Math.abs(n.cz - p[k + 3]) <= 33)
      assert(hosts.length >= 2, `maze ${mi + 1} S${i + 1}: loose ${data.strings[p[k]]}`)
      props++
    }
    // Nor does a wall or the pillar of a higher tile, except where a gate, a bowl or the exit needs the hole filled (Luke, Jan 2).
    const needed = [...maze.gates.filter(g => g.id.split('-').includes(String(i + 1))).map(g => g.at), ...(i ? [] : [...maze.bowls, maze.light])]
    for (let k = 0; k < p.length; k += 8) if (data.strings[p[k]].includes('/pinkzone/')) {
      const f = { x: p[k + 1], z: p[k + 3], top: p[k + 2] + 0.5 }; let hit = ''
      for (let q = 0; q < p.length && !hit; q += 8) if (q !== k && cutsInfill(f, data.strings[p[q]], p[q + 1], p[q + 2], p[q + 3], p[q + 4], p[q + 5])) hit = data.strings[p[q]]
      if (!hit) continue
      cutInfills++
      assert(needed.some(n => [[0, 1, 2], [0, 2, 1]].some(([x, y, z]) => Math.abs(n[x] - f.x) < 2 && Math.abs(n[y] - f.top) < 2 && Math.abs(n[z] - f.z) < 2)), `maze ${mi + 1} S${i + 1}: ${hit} comes down on the infill at ${[f.x, f.top, f.z]}`)
    }
    // A roof never comes down on a filled hole.
    const flats = Array.from({ length: p.length / 8 }, (_, k) => p.slice(k * 8, k * 8 + 4)).filter(([src]) => /\/(pinkzone-tile-|tower04-cap)/.test(data.strings[src])).map(([, x, y, z]) => ({ x, z, top: y + 0.5 }))
    assert(flats.length); assert.deepEqual(flats.filter(a => flats.some(b => roofOver(a, b))), [], `maze ${mi + 1} S${i + 1}: filled hole under a roof`)
    // As varied as a daily level: cisterns, towers or huts, and roofs in every seed.
    const raised = new Map(net.nodes.filter(n => n.kind === 'tower' || n.kind === 'hut').map(n => [[n.kind, n.hutX, n.hutZ, n.y].map(v => typeof v === 'number' ? Math.round(v) : v).join(), { kind: n.kind, x: n.hutX, z: n.hutZ, top: n.y + 0.5 }])), roofs = p.filter((v, k) => k % 8 === 0 && data.strings[v].endsWith('/pinkzone-tile-flat.glb')).length
    for (const n of net.nodes) if (n.kind === 'tower') heights.add(/(?:-([cs]\d+))?\.glb$/.exec(n.src)![1] ?? 'full')
    for (const h of raised.values()) {
      if (h.kind === 'tower') count.towers++; else count.huts++
      // No d20, ball, bowl or exit inside (Luke).
      const things = [...maze.gates.filter(g => g.id.includes(String(i + 1))).map(g => ['gate ' + g.id, g.at] as const), ...maze.orbs.filter(o => o[0] === i + 1).map(o => ['ball', o.slice(1, 4)] as const), ...(i ? [] : [...maze.bowls.map(b => ['bowl', b] as const), ['exit', maze.light] as const])]
      for (const [what, [x, y, z]] of things) assert(Math.abs(x - h.x) > 36 || Math.abs(z - h.z) > 36 || y < h.top - 2 || y > h.top + 200, `maze ${mi + 1} S${i + 1}: ${what} inside a ${h.kind}`)
      assert.deepEqual(walkThrough(p, h, h.kind === 'hut'), [], `maze ${mi + 1} S${i + 1}: you cannot walk through the ${h.kind} at ${[h.x, h.top, h.z].map(Math.round)}`)
    }
    count.roofs += roofs
    assert(maze.seeds[i].pools.length / 5 >= 3, `maze ${mi + 1} S${i + 1}: fewer than three cisterns`)
    fewest = Math.min(fewest, raised.size + roofs); most = Math.max(most, raised.size + roofs)
    assert(raised.size + roofs >= 7, `maze ${mi + 1} S${i + 1}: hardly any buildings`)
    assert.deepEqual(pillarsOnWalkways(net, p), [], `maze ${mi + 1} S${i + 1}: pillar on a walkway`)
    const open = net.openEnds()
    assert.equal(open.length, 0, `maze ${mi + 1} S${i + 1}: walkway ends in the air at ${open.map(e => [e.n.cx, e.n.y, e.n.cz].map(Math.round)).join(' / ')}`)
    tiles += net.nodes.length
    for (const n of net.nodes) for (const d of n.ports.keys()) if (net.links(n, d).length) joins++
  })
  const nodeAt = (s: number, [x, y, z]: number[]) => nets[s - 1].nodes.find(n => n.kind === 'flat' && Math.abs(n.cx - x) < 0.1 && Math.abs(n.cz - z) < 0.1 && Math.abs(n.y + 0.5 - y) < 0.1)
  const gates = maze.gates.map(g => ({ id: g.id, ends: g.id.split('-').map(Number).map(s => ({ s, ring: nets[s - 1].nodes.filter(n => n.kind !== 'ramp' && Math.abs(n.y + 0.5 - g.at[1]) < 0.1 && Math.abs(n.cx - g.at[0]) <= 33 && Math.abs(n.cz - g.at[2]) <= 33) })) }))
  // A gate stands on the roof of a filled hole, in both of its seeds, with walkways all around.
  for (const g of maze.gates) for (const s of g.id.split('-').map(Number)) assert(maze.seeds[s - 1].parts.some((v, k, p) => k % 8 === 0 && data.strings[v].endsWith('/pinkzone-tile-flat.glb') && Math.abs(p[k + 1] - g.at[0]) < 0.1 && Math.abs(p[k + 2] + 0.5 - g.at[1]) < 0.1 && Math.abs(p[k + 3] - g.at[2]) < 0.1), `maze ${mi + 1}: gate ${g.id} has no building in S${s}`)
  for (const g of gates) for (const e of g.ends) {
    const [gx, gy, gz] = maze.gates.find(q => q.id === g.id)!.at
    assert.equal(e.ring.length, 4, `maze ${mi + 1}: gate ${g.id} is not framed in S${e.s}`)
    const blocked = nets[e.s - 1].nodes.some(m => Math.abs(m.cx - gx) < 42 && Math.abs(m.cz - gz) < 42 && m.y > (gy - 0.5) + 1 && m.y < (gy - 0.5) + 43)
    assert(!blocked, `maze ${mi + 1}: gate ${g.id} is under another walkway`)
    const p = maze.seeds[e.s - 1].parts
    for (let k = 0; k < p.length; k += 8) if (data.strings[p[k]].includes('/pinkzone/')) assert(!(Math.abs(p[k + 1] - gx) < 32 && Math.abs(p[k + 3] - gz) < 32 && p[k + 2] > (gy - 0.5) + 1 && p[k + 2] - 31 < (gy - 0.5) + 10), `maze ${mi + 1}: gate ${g.id} is under a roof`)
  }
  // Walk from the start. Links are followed both ways, and so are gates, so what can be reached can also be left.
  const near = nets.map(net => {
    const m = new Map<DeckNode, Set<DeckNode>>(net.nodes.map(n => [n, new Set()]))
    for (const n of net.nodes) for (const d of n.ports.keys()) for (const q of net.links(n, d)) { m.get(n)!.add(q); m.get(q)!.add(n) }
    for (const n of net.nodes) for (const q of [...sideHosts(net, n), ...quarters(net, n)]) { m.get(n)!.add(q); m.get(q)!.add(n) }
    return m
  })
  /** What can be reached with the water at this height, and through which seeds. */
  const explore = (water: number, open = (_: string) => true) => {
    const at = `maze ${mi + 1}`, first = nets[0].nodes.find(n => n.kind === 'flat' && Math.hypot(n.cx - maze.spawn[0], n.cz - maze.spawn[2]) < 9.9 && Math.abs(n.y + 0.5 - maze.spawn[1]) < 0.1)!
    assert(first, at + ': start tile')
    const seen = new Map<DeckNode, string>([[first, 'S1']]), dry = (n: DeckNode) => n.y + 0.5 > water
    for (let layer = [{ s: 1, n: first }]; layer.length;) {
      const next: typeof layer = []
      for (let i = 0; i < layer.length; i++) for (const q of near[layer[i].s - 1].get(layer[i].n)!) if (!seen.has(q) && dry(q)) { seen.set(q, seen.get(layer[i].n)!); layer.push({ s: layer[i].s, n: q }) }
      for (const { s, n } of layer) for (const g of gates) {
        if (!open(g.id)) continue
        const here = g.ends.find(e => e.s === s && e.ring.includes(n)), to = g.ends.find(e => e.s !== s)
        if (here && to) for (const q of to.ring) if (!seen.has(q)) { seen.set(q, seen.get(n)! + '>S' + to.s); next.push({ s: to.s, n: q }) }
      }
      layer = next
    }
    return seen
  }
  const name = `maze ${mi + 1}`, W = maze.waters, stages = W.map(w => explore(w)), exit = nets[0].nodes.filter(n => n.kind !== 'ramp' && Math.abs(n.y + 0.5 - maze.light[1]) < 0.1 && Math.abs(n.cx - maze.light[0]) <= 33 && Math.abs(n.cz - maze.light[2]) <= 33)
  assert.equal(W.length, 6); assert(W.every((w, i) => !i || w < W[i - 1]))
  assert.equal(maze.spawn[1], Math.max(...[...stages[0].keys()].filter(n => n.kind !== 'ramp').map(n => Math.round((n.y + 0.5) * 1000) / 1000)), name + ': the start is the highest deck of its island')
  for (const g of gates) for (const e of g.ends) assert(e.ring.every(n => stages[g.id === '1-4' ? 3 : 2].has(n)), `${name}: gate ${g.id} unreachable in S${e.s}`)
  // Gates above the water at each stage: none at first, then only 1-2, then four more, then the low gate 1-4.
  const openAt = (i: number) => maze.gates.filter(g => g.at[1] > W[i]).map(g => g.id)
  assert.deepEqual(openAt(0), [], name); assert.deepEqual(openAt(1), ['1-2'], name); assert.deepEqual(openAt(2).sort(), ['1-2', '1-3', '2-3', '2-4', '3-4'], name); assert.equal(openAt(3).length, 6, name)
  const orbs = maze.orbs.map(([s, ...p]) => nodeAt(s, p)!), rims = maze.bowls.map(([x, y, z]) => nets[0].nodes.filter(n => n.kind !== 'ramp' && Math.abs(n.y + 0.5 - y) < 1 && Math.abs(n.cx - x) <= 33 && Math.abs(n.cz - z) <= 33))
  assert.deepEqual(maze.orbs.map(o => o[0]), [1, 2, 4, 4, 3], name)
  orbs.forEach((n, i) => {
    assert(n && stages[i].has(n), `${name}: orb ${i + 1} out of reach`)
    assert(rims[i].length >= 2 && rims[i].some(r => stages[i].has(r)), `${name}: bowl ${i + 1} out of reach`)
    assert(maze.bowls[i][1] - 1.7 > W[i], `${name}: bowl ${i + 1} is wet`)
    // Each lesson starts only when the one before it is done.
    if (i) assert(!stages[i - 1].has(n) && maze.bowls[i][1] < W[i - 1] - 1, `${name}: orb or bowl ${i + 1} shows too early`)
  })
  assert.equal(stages[1].get(orbs[1]), 'S1>S2', name)
  assert(!explore(W[2], id => !/4/.test(id)).has(orbs[2]), name + ': orb 3 needs S4')
  assert.equal(explore(W[3], id => id === '1-4').get(orbs[3]), 'S1>S4', name + ': orb 4 lies behind the low gate')
  assert(exit.length === 4 && exit.every(n => stages[5].has(n) && !stages[4].has(n)) && maze.light[1] < W[4], name + ': the exit comes last')
  assert(maze.seeds[0].parts.some((v, k, p) => k % 8 === 0 && data.strings[v].endsWith('/pinkzone-tile-flat.glb') && Math.hypot(p[k + 1] - maze.light[0], p[k + 2] + 0.5 - maze.light[1], p[k + 3] - maze.light[2]) < 0.1), name + ': the exit podium has no platform')
  assert(!nets[0].nodes.some(m => m.y > maze.light[1] + 0.5 && Math.abs(m.cx - maze.light[0]) < 42 && Math.abs(m.cz - maze.light[2]) < 42), name + ': the exit is covered')
  // Small at first, larger with every drop of the water, in every seed; the last walk is long.
  const size = stages.map(s => s.size)
  assert(size[0] <= 12 && size[1] <= 60 && size[2] >= size[1] * 3 && size[2] <= 260 && size[3] >= size[2] * 1.15 && size[4] >= size[3] * 1.15 && size[5] >= size[4] * 1.1, `${name}: reachable tiles ${size.join(' ')}`)
  for (const [i, net] of nets.entries()) for (const w of [3, 4, 5]) assert(net.nodes.filter(n => stages[w].has(n) && !stages[w - 1].has(n)).length >= 10, `${name}: S${i + 1} does not grow at stage ${w}`)
  // Updrafts: one per tower, and the way back up from the low landings. The roof stays under the height limit.
  maze.seeds.forEach((s, i) => {
    const l = Array.from({ length: s.lifts.length / 4 }, (_, k) => s.lifts.slice(k * 4, k * 4 + 4)), towers = new Set(nets[i].nodes.filter(n => n.kind === 'tower').map(n => [n.hutX, n.hutZ, n.y + 0.5].map(Math.round).join()))
    assert.deepEqual(new Set(l.map(([x, z, y]) => [x, z, y].map(Math.round).join())), towers, `${name} S${i + 1}: an updraft in every tower`)
    for (const [x, z, y, h] of l) {
      assert(y + h + LIFT.rise <= 330, `${name} S${i + 1}: tower too high`)
      // Not far above everything around it, unless it is the lowest tower there is (Luke: some launched way too high).
      const over = y + h - highestNear(nets[i].nodes, { x, z }); overs.push(over)
      assert(over <= ROOF_OVER + 0.1 || h < 85, `${name} S${i + 1}: roof ${Math.round(over)} m above the decks around it`)
      // Out of the roof you glide 6 m ahead for every metre down: a deck well above the tower's floor must be that near.
      const up = Math.max(...nets[i].nodes.filter(n => n.kind !== 'ramp' && Math.hypot(n.cx - x, n.cz - z) / 6 < y + h - n.y - 5).map(n => n.y + 0.5 - y))
      rises.push(up)
    }
    const own = hutLifts(s.parts), huts = new Set(nets[i].nodes.filter(n => n.kind === 'hut').map(n => [n.hutX, n.hutZ, n.y + 0.5].map(Math.round).join()))
    assert.deepEqual(new Set(own.map(h => [h.x, h.z, h.deck].map(Math.round).join())), huts, `${name} S${i + 1}: an updraft in every hut`); hutCount += own.length
    for (const h of own) assert(h.deck + h.height + LIFT.small.rise <= 330, `${name} S${i + 1}: hut too high`)
    liftSeeds.push(l.filter(([, , y, h]) => y <= 120 && h >= 108).length)
  })
  sizes.push(size)
  // Lesson 2 in sight of lesson 1: the first gate is close to both bowls and under open sky.
  const g12 = maze.gates.find(g => g.id === '1-2')!, apart = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[2] - b[2])
  assert(apart(g12.at, maze.bowls[0]) <= 150, name + ': first gate too far'); assert(apart(g12.at, maze.orbs[1].slice(1)) <= 200, name + ': orb 2 too far from the gate')
  for (const e of gates.find(g => g.id === '1-2')!.ends) assert(!nets[e.s - 1].nodes.some(m => m.y > g12.at[1] + 0.5 && Math.abs(m.cx - g12.at[0]) < 42 && Math.abs(m.cz - g12.at[2]) < 42), name + ': first gate is covered')
  farGate = Math.max(farGate, apart(g12.at, maze.bowls[0])); farBowl = Math.max(farBowl, apart(g12.at, maze.bowls[1]))
  const bowls = maze.seeds.flatMap((s, i) => s.parts.flatMap((v, k) => k % 8 === 0 && data.strings[v].endsWith('/pinkzone-tile-magenta.glb') ? [[i + 1, s.parts[k + 1], s.parts[k + 3]].map(Math.round).join()] : []))
  assert.deepEqual(bowls.sort(), maze.bowls.map(b => [1, b[0], b[2]].map(Math.round).join()).sort(), name + ': five bowls, all in S1')
})
console.log(`${data.mazes.length} mazes, ${tiles} tiles, ${joins} joins, ${props} walls and roofs attached, ${shifts} grid-shift connectors, ${under} places where a walkway passes under one on the other grid, no walkway cut, every gate reachable both ways`)
console.log(`${walls} walls of which ${doors} with a doorway, each on a path; ${pools} cistern pools, all closed in`)
assert.equal(heights.size, 5, 'all five tower heights')
console.log(`buildings: ${count.towers} towers in ${heights.size} heights, ${count.huts} huts, ${count.roofs} filled holes; ${fewest} to ${most} per seed; every tower and hut can be walked through (real collision meshes)`)
console.log(`infills with a wall or pillar through them: ${cutInfills}, each under a gate, a bowl or the exit`)
console.log('pillars: none comes down on a tile or ramp (real meshes)')
console.log(`puzzles: in every maze each orb and bowl can be reached at its own water level and not before; first gate at most ${Math.round(farGate)} m from bowl 1 and ${Math.round(farBowl)} m from bowl 2`)
console.log(`reachable tiles per stage: ${sizes.map(s => s.join(' > ')).join(', ')}`)
console.log(`tower roofs: at most ${Math.round(Math.max(...overs))} m above the highest deck within a glide, ${overs.filter(v => v > ROOF_OVER).length} of ${overs.length} more than ${ROOF_OVER} m`)
console.log(`updrafts: ${rises.length} towers and ${hutCount} huts; each tower takes you to a deck ${Math.round(Math.min(...rises))} to ${Math.round(Math.max(...rises))} m higher; seeds by number of tall towers on a low deck: ${[0, 1, 2, 3, 4].map(k => k + ': ' + liftSeeds.filter(v => v === k).length).join(', ')}`)
console.log(`${plants} hanging plants, all attached`)
console.log('[SeedMazeTest] passed')
