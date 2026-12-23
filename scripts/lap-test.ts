/**
 * Headless check: shoreline segments follow tile footprints and drop shared walkway seams.
 *   npx tsx scripts/lap-test.ts
 */
import { CELL, MAZE_ORIGIN, Placed } from '../src/level/generator'
import { planLapCorners, planLapSegments } from '../src/client/waterLapPlan'
import { tileWalkBoxes } from '../src/level/walkBoxes'

function tile(partial: Partial<Placed> & Pick<Placed, 'type' | 'x' | 'z'>): Placed {
  return { r: 0, y: 20, order: 0, ...partial }
}

const water = 18.4
const waterAt = () => water

const straight = tile({ type: 'straight', x: 0, z: 0 })
const neighbour = tile({ type: 'straight', x: 0, z: 1 })
const lone = planLapSegments([straight], waterAt)
const pair = planLapSegments([straight, neighbour], waterAt)

const boxes = tileWalkBoxes(straight)
const pier = boxes[0]
console.log('[lap-test] straight boxes', boxes.length, 'pier', pier)
console.log('[lap-test] lone segments', lone.length, 'pair segments', pair.length)

if (lone.length < 4) {
  console.error('[lap-test] expected a lone straight tile to expose several waterline edges')
  process.exit(1)
}
const corners = planLapCorners(lone)
if (corners.length < 4) {
  console.error('[lap-test] expected outer corners on a lone tile', corners.length)
  process.exit(1)
}
const loneLen = lone.reduce((a, s) => a + s.len, 0)
const pairLen = pair.reduce((a, s) => a + s.len, 0)
if (pairLen >= loneLen * 2 - 8) {
  console.error('[lap-test] shared seam between neighbouring tiles was not dropped', { loneLen, pairLen })
  process.exit(1)
}

const deep = planLapSegments([straight], () => straight.y - 30)
if (!deep.length) {
  console.error('[lap-test] pier waterline missing when the water is far below the deck')
  process.exit(1)
}
const deepLen = deep.reduce((a, s) => a + s.len, 0)
if (deepLen > loneLen - 20) {
  console.error('[lap-test] deep water should shrink the outline toward the pier', { deepLen, loneLen })
  process.exit(1)
}

const submerged = planLapSegments([straight], () => straight.y + 2)
if (submerged.length) {
  console.error('[lap-test] submerged decks should not lap')
  process.exit(1)
}

const origin = { x: MAZE_ORIGIN + CELL / 2, z: MAZE_ORIGIN + CELL / 2 }
const culled = planLapSegments([straight], waterAt, { x: origin.x + 400, z: origin.z, range: 20 })
if (culled.length) {
  console.error('[lap-test] distance cull failed')
  process.exit(1)
}

console.log('[lap-test] ok')
