import { startGenJob } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { lastStampInfo } from '../src/level/peakStamp'
for (let seed = 1; seed <= 8; seed++) {
  const job = startGenJob(seed); let res = job.step(1e9); while (!res && !job.dead) res = job.step(1e9)
  const sh = addShiftedLayer(res!.tiles, res!.winning)
  console.log(seed, JSON.stringify(lastStampInfo()), 'tiles', sh.tiles.length, 'new tier6', sh.tiles.filter(p => p.tier === 6).length)
}
