import { genSeed } from './peak_probe'
for (let seed = 1; seed <= 12; seed++) {
  const g = genSeed(seed)!
  console.log(seed, 'tiers', g.stats.tiersBuilt, 'stack', g.stackMs, 'ms', g.stats.reason, JSON.stringify(g.stats.tiers.map(t => [t.tier, t.tiles, t.loops, t.topLevel])))
}
