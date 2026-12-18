
import { startGenJob } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { pickLayer1Spawn } from '../src/level/spawn'
const d: number[] = [], far: string[] = []
for (let seed = 1; seed <= 200; seed++) {
  const job = startGenJob(seed); let res = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) continue
  const s = pickLayer1Spawn(addShiftedLayer(res.tiles, res.winning).tiles, res.winning)!
  d.push(s.pinkDist); if (s.pinkDist > 30) far.push(seed + ':' + s.pinkDist.toFixed(0))
}
const b = (f: (x: number) => boolean) => d.filter(f).length
const sorted = [...d].sort((a, b) => a - b)
console.log('n', d.length, '<=10', b(x => x <= 10), '10-30', b(x => x > 10 && x <= 30), '30-100', b(x => x > 30 && x <= 100), '>100', b(x => x > 100), 'median', sorted[Math.floor(d.length / 2)].toFixed(1))
console.log('>30:', far.join(' '))

