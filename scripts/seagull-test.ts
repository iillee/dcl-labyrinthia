/** Flies the gulls of the seed maze without the engine: flocking, roof landings, and keeping away from people. npx tsx scripts/seagull-test.ts */
import assert from 'node:assert/strict'
import { CONFIG } from '../src/config'
import { CELL, MAZE_ORIGIN, ROT_OFFSET, TILE_SCALE } from '../src/level/generator'
import { addGullRoof } from '../src/level/gullRoofs'
import { createFlock, extractSeagullWorld, GullAgent, isGroundedGull, isPointInsideObstacle, stepFlocks, stepGull } from '../src/level/seagullBrain'
import { setWindSeed, stepWind } from '../src/level/wind'
import { partsFor, SEED_IDS, SPAWN, tilesFor, WATERS } from '../src/seedMaze/layout'

const DT = 0.05, flying = (g: GullAgent) => g.state === 'flap' || g.state === 'glide'
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1]
for (const seed of SEED_IDS) for (const water of [WATERS[0], WATERS[3]]) {
  const parts = partsFor(seed), name = `S${seed}, water ${Math.round(water)}`
  const world = extractSeagullWorld({ tiles: tilesFor(seed), cellSize: CELL, tileScale: TILE_SCALE, mazeOrigin: MAZE_ORIGIN, rotOffset: ROT_OFFSET }, water, -Infinity)
  for (const p of parts) addGullRoof(world, p.src, p.x, p.y, p.z, p.scale, Math.sin(p.yaw * Math.PI / 360), Math.cos(p.yaw * Math.PI / 360), -1, -1)
  const tops = new Set(parts.filter(p => /tower05|orb-hut-peak/.test(p.src)).map(p => p.src)).size
  assert(world.roofs.length > 0 && tops > 0, name + ': roofs'); assert(world.roofs.every(r => r.perches.length === 8), name + ': eight spots per roof')
  setWindSeed(seed, 100)
  const birds = createFlock(world, seed * 7919 + 1, CONFIG.seagulls.flockSize, SPAWN)
  const gaps: number[] = [], spread: number[] = [], heading: number[] = [], sit = { roof: 0, deck: 0 }, landed = new Set<number>()
  let inside = 0, samples = 0, flapping = 0, air = 0, bursts = 0
  const run = (seconds: number, people: number[], each?: () => void) => {
    for (let t = 0; t < seconds; t += DT) {
      stepWind(DT); stepFlocks(world, DT, people)
      for (const g of birds) {
        const was = g.state
        stepGull(world, g, DT, people[0] ?? 0, people[1] ?? 0, people[2] ?? 0, people.length > 0)
        if (was === 'approach' && g.state === 'land') { landed.add(g.id); sit[world.perches[g.perchIdx].kind === 'roof' ? 'roof' : 'deck']++ }
        if (was === 'glide' && g.state === 'flap') bursts++
        if (flying(g)) { air++; if (g.state === 'flap') flapping++ }
        samples++; if (!isGroundedGull(g) && g.state !== 'approach' && isPointInsideObstacle(world, g.x, g.y, g.z, -0.5)) inside++
      }
      each?.()
    }
  }
  run(240, [], () => {
    for (let k = 0; k < world.flocks.length; k++) {
      const f = birds.filter(g => g.flock === k && flying(g)); if (f.length < 3) continue
      const x = f.reduce((s, g) => s + g.x, 0) / f.length, z = f.reduce((s, g) => s + g.z, 0) / f.length
      spread.push(median(f.map(g => Math.hypot(g.x - x, g.z - z))))
      heading.push(Math.hypot(f.reduce((s, g) => s + Math.sin(g.yaw), 0), f.reduce((s, g) => s + Math.cos(g.yaw), 0)) / f.length)
      for (const g of f) gaps.push(Math.min(...f.filter(o => o !== g).map(o => Math.hypot(o.x - g.x, o.y - g.y, o.z - g.z))))
    }
  })
  assert(inside / samples < 0.002, `${name}: ${inside} of ${samples} samples inside a building`)
  // A person walks up to a resting group: it goes up as a wave and nobody stays close.
  let tries = 0, calm: GullAgent[] = []
  while (tries++ < 400 && (calm = birds.filter(g => isGroundedGull(g) && birds.filter(o => isGroundedGull(o) && Math.hypot(o.x - g.x, o.y - g.y, o.z - g.z) < 18).length >= 3)).length < 3) run(0.5, [])
  let flush = ''
  if (calm.length >= 3) {
    const g = calm[0], group = birds.filter(o => isGroundedGull(o) && Math.hypot(o.x - g.x, o.y - g.y, o.z - g.z) < 18), at = [g.x + 6, g.y, g.z], up: number[] = []
    for (let t = 0; t < 2; t += DT) { run(DT, at); up.push(group.filter(o => !isGroundedGull(o)).length) }
    assert.equal(up[up.length - 1], group.length, name + ': the whole group takes off'); assert(up[0] < group.length, name + ': not all in one frame')
    run(4, at)
    const near = Math.min(...birds.map(o => Math.hypot(o.x - at[0], o.y - at[1], o.z - at[2])))
    assert(near > 9, `${name}: a bird ${near.toFixed(1)} m from the person`); flush = `, ${group.length} flushed in ${((up.indexOf(group.length) + 1) * DT).toFixed(2)} s`
  }
  console.log(`${name}: ${world.roofs.length} roofs, gap ${median(gaps).toFixed(1)} m, half the group within ${median(spread).toFixed(0)} m, same heading ${(median(heading) * 100).toFixed(0)}%, landings ${sit.roof} on roofs ${sit.deck} on decks by ${landed.size} birds, flapping ${Math.round(flapping / air * 100)}%, ${(air * DT / bursts).toFixed(1)} s per burst, inside ${inside}${flush}`)
  assert(median(gaps) > 3 && median(spread) < 26 && median(heading) > 0.6, name + ': no flock')
  // At first the sea covers every roof; then they sit on the walkways.
  if (!world.perches.some(p => p.y > water + 4)) { assert.equal(sit.roof + sit.deck, 0, name + ': nothing is dry yet'); continue }
  if (world.roofs.filter(r => r.y > water + 4).length >= 4) assert(sit.roof > sit.deck && sit.roof >= 8, name + ': they land on roofs')
  else assert(sit.roof + sit.deck >= 8, name + ': they land')
}
