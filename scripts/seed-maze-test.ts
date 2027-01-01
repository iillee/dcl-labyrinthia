/** Checks every maze in src/data/seedMazes.json: npm run seed-maze-test */
import assert from 'node:assert'
import { existsSync, readFileSync } from 'node:fs'
import { auditCisterns } from '../src/level/cisternEnclosure'
import { DeckNetwork, DeckNode } from '../src/level/deckEnds'
import { CELL, MAZE_ORIGIN } from '../src/level/generator'
import { auditPathWalls } from '../src/level/pathDoors'
import { PrebuiltDay } from '../src/level/prebuiltTypes'
import type { SeedMazeTable } from '../src/seedMaze/layout'

const data = JSON.parse(readFileSync('src/data/seedMazes.json', 'utf8')) as SeedMazeTable
for (const s of data.strings) assert(existsSync(s), s)
let joins = 0, tiles = 0, props = 0, shifts = 0, under = 0, walls = 0, doors = 0, pools = 0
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
    const open = net.openEnds()
    assert.equal(open.length, 0, `maze ${mi + 1} S${i + 1}: walkway ends in the air at ${open.map(e => [e.n.cx, e.n.y, e.n.cz].map(Math.round)).join(' / ')}`)
    tiles += net.nodes.length
    for (const n of net.nodes) for (const d of n.ports.keys()) if (net.links(n, d).length) joins++
  })
  const nodeAt = (s: number, [x, y, z]: number[]) => nets[s - 1].nodes.find(n => n.kind === 'flat' && Math.abs(n.cx - x) < 0.1 && Math.abs(n.cz - z) < 0.1 && Math.abs(n.y + 0.5 - y) < 0.1)
  const gates = maze.gates.map(g => ({ id: g.id, ends: g.id.split('-').map(Number).map(s => ({ s, n: nodeAt(s, g.at) })) }))
  for (const g of gates) for (const e of g.ends) {
    assert(e.n, `maze ${mi + 1}: gate ${g.id} has no tile in S${e.s}`)
    const blocked = nets[e.s - 1].nodes.some(m => m !== e.n && Math.abs(m.cx - e.n!.cx) < 42 && Math.abs(m.cz - e.n!.cz) < 42 && m.y > e.n!.y + 1 && m.y < e.n!.y + 43)
    assert(!blocked, `maze ${mi + 1}: gate ${g.id} is under another walkway`)
    const p = maze.seeds[e.s - 1].parts
    for (let k = 0; k < p.length; k += 8) if (data.strings[p[k]].includes('/pinkzone/')) assert(!(Math.abs(p[k + 1] - e.n!.cx) < 32 && Math.abs(p[k + 3] - e.n!.cz) < 32 && p[k + 2] > e.n!.y + 1 && p[k + 2] - 31 < e.n!.y + 10), `maze ${mi + 1}: gate ${g.id} is under a roof`)
  }
  // Walk from the start. Links are followed both ways, and so are gates, so what can be reached can also be left.
  const near = nets.map(net => {
    const m = new Map<DeckNode, Set<DeckNode>>(net.nodes.map(n => [n, new Set()]))
    for (const n of net.nodes) for (const d of n.ports.keys()) for (const q of net.links(n, d)) { m.get(n)!.add(q); m.get(q)!.add(n) }
    for (const n of net.nodes) for (const q of sideHosts(net, n)) { m.get(n)!.add(q); m.get(q)!.add(n) }
    return m
  })
  const explore = (open: (id: string) => boolean) => {
    const first = nodeAt(1, maze.spawn)!
    assert(first, `maze ${mi + 1}: start tile`)
    const seen = new Map<DeckNode, string>([[first, 'S1']])
    for (let layer = [{ s: 1, n: first }]; layer.length;) {
      const next: typeof layer = []
      for (let i = 0; i < layer.length; i++) for (const q of near[layer[i].s - 1].get(layer[i].n)!) if (!seen.has(q)) { seen.set(q, seen.get(layer[i].n)!); layer.push({ s: layer[i].s, n: q }) }
      for (const { s, n } of layer) for (const g of gates) {
        if (!open(g.id)) continue
        const here = g.ends.find(e => e.s === s && e.n === n), to = g.ends.find(e => e.s !== s)
        if (here && to && !seen.has(to.n!)) { seen.set(to.n!, seen.get(n)! + '>S' + to.s); next.push({ s: to.s, n: to.n! }) }
      }
      layer = next
    }
    return seen
  }
  const all = explore(() => true), goal = nodeAt(1, maze.light)!
  for (const g of gates) for (const e of g.ends) assert(all.has(e.n!), `maze ${mi + 1}: gate ${g.id} unreachable in S${e.s}`)
  assert(!explore(() => false).has(goal), `maze ${mi + 1}: S1's second piece must need a swap`)
  assert.equal(all.get(goal), 'S1>S2>S3>S4>S1', `maze ${mi + 1}`)
  // The puzzle: with gate 1-4 dark the light is out of reach, but the orb and its bowl are not, and the orb is found after the bowl.
  const dark = explore(id => id !== '1-4'), orb = nodeAt(2, maze.orb)!, [bx, by, bz] = maze.bowl
  const rim = nets[3].nodes.filter(n => n.kind !== 'ramp' && Math.abs(n.y + 0.5 - by) < 1 && Math.abs(n.cx - bx) <= 33 && Math.abs(n.cz - bz) <= 33)
  assert(!dark.has(goal), `maze ${mi + 1}: the light can be reached without the orb`)
  assert(rim.length >= 3 && rim.every(n => dark.has(n)), `maze ${mi + 1}: bowl out of reach`)
  assert(rim.includes(gates.find(g => g.id === '1-4')!.ends.find(e => e.s === 4)!.n!), `maze ${mi + 1}: bowl is not beside gate 1-4`)
  assert.equal(dark.get(orb), 'S1>S2>S3>S4>S2', `maze ${mi + 1}: way to the orb`)
  assert(!explore(id => id !== '1-4' && id !== '2-4').has(orb), `maze ${mi + 1}: the orb can be reached without S4`)
  const bowls = maze.seeds.flatMap((s, i) => s.parts.flatMap((v, k) => k % 8 === 0 && data.strings[v].endsWith('/pinkzone-tile-magenta.glb') ? [[i + 1, s.parts[k + 1], s.parts[k + 2] + 0.5, s.parts[k + 3]]] : []))
  assert.deepEqual(bowls, [[4, bx, by, bz]], `maze ${mi + 1}: one bowl, in S4`)
})
console.log(`${data.mazes.length} mazes, ${tiles} tiles, ${joins} joins, ${props} walls and roofs attached, ${shifts} grid-shift connectors, ${under} places where a walkway passes under one on the other grid, no walkway cut, every gate reachable both ways`)
console.log(`${walls} walls of which ${doors} with a doorway, each on a path; ${pools} cistern pools, all closed in`)
console.log('puzzle: orb and bowl can be reached in every maze, the light only with gate 1-4 lit')
console.log('[SeedMazeTest] passed')
