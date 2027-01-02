/** Throws the seed maze's ball (src/seedMaze/ball.ts) around today's maze. npx tsx scripts/seed-maze-ball-test.ts */
import { ballAt, BALL_R, groundUnder, stepBall, Ball, BallEnd } from '../src/seedMaze/ball'
import { BOWL_SEED, BOWLS, ORBS, SEED_IDS, WATERS, partsFor } from '../src/seedMaze/layout'
import { CONFIG } from '../src/config'
import { quarterRotate } from '../src/level/architectureMesh'
const T = CONFIG.key.throw
const fail = (m: string) => { console.error('FAIL', m); process.exitCode = 1 }
let frames = 0, spent = 0
const run = (b: Ball, water: number, target = 99): { end: BallEnd; s: number; worst: number } => {
  let s = 0, worst = 0
  const t0 = performance.now()
  for (; s < 30; s += 1 / 30) { const t = performance.now(), end = stepBall(b, 1 / 30, water, target); worst = Math.max(worst, performance.now() - t); frames++; if (end) { spent += performance.now() - t0; return { end, s, worst } } }
  return { end: null, s, worst }
}
// 1. Each ball thrown from where it lies, in 8 directions and 3 strengths: always comes to an end, and never ends inside or under the ground.
const count: Record<string, number> = {}; let worst = 0, n = 0
for (const o of ORBS) for (let d = 0; d < 8; d++) for (const p of [0, 0.5, 1]) {
  const a = d * Math.PI / 4, v = T.minSpeed + p * (T.maxSpeed - T.minSpeed), b = ballAt(o.seed, o.x, o.y + 2.4, o.z, Math.sin(a) * v, T.minUpSpeed + p * (T.maxUpSpeed - T.minUpSpeed), Math.cos(a) * v)
  const r = run(b, WATERS[WATERS.length - 1]); n++
  count[String(r.end)] = (count[String(r.end)] ?? 0) + 1; worst = Math.max(worst, r.worst)
  if (!r.end) fail(`throw ${d}/${p} in S${o.seed} never ends at ${[b.x, b.y, b.z].map(Math.round)}`)
  if (r.end === 'rest') { const g = groundUnder(b.seed, b.x, b.y, b.z, 2); if (!g || Math.abs(b.y - g.y - BALL_R / g.ny) > 0.25) fail('rests off the ground') }
}
// 2. Dropped into its bowl from the rim it is in; dropped into another bowl it just lies there.
BOWLS.forEach((w, i) => {
  for (const [target, want] of [[i, 'bowl'], [i + 1, 'rest']] as const) { const r = run(ballAt(BOWL_SEED, w.x + 6, w.y + 3, w.z), 0, target); if (r.end !== want) fail(`bowl ${i + 1} target ${target + 1}: ${r.end}`) }
})
// 3. Water stops it.
if (run(ballAt(1, -10, 50, -10), 10).end !== 'water') fail('outside is not water')
// 4. (Walls on the lowest landing are left out: 15 m below their top is under the sea bed.) Full-power throws at closed walls never come out on the far side.
let walls = 0
for (const s of SEED_IDS) for (const p of partsFor(s).filter(p => p.solid && p.y > 20 && /arch-infill(-b\d+)?\.glb$/.test(p.src)).slice(0, 12)) {
  const q = Math.round(p.yaw / 90) & 1, nx = q ? 0 : 1, nz = q ? 1 : 0
  // The slab itself stands 5 native units beside the model's origin.
  const [ox, oz] = quarterRotate(-5 * p.scale, 0, Math.round(p.yaw / 90)), cx = p.x + ox, cz = p.z + oz
  const b = ballAt(s, cx - nx * 8, p.y - 15, cz - nz * 8, nx * T.maxSpeed, 0, nz * T.maxSpeed), side = () => (b.x - cx) * nx + (b.z - cz) * nz
  for (let k = 0; k < 15; k++) { if (stepBall(b, 1 / 30, -99, 99)) break; if (b.y > p.y - 30 && side() > 3) { fail(`through wall in S${s} at ${[p.x, p.y, p.z].map(Math.round)}`); break } }
  walls++
}
console.log(`[SeedMazeBall] ${n} throws ${JSON.stringify(count)}, ${walls} walls, frame ${(spent / frames).toFixed(2)} ms, slowest ${worst.toFixed(1)} ms${process.exitCode ? '' : ' - passed'}`)
