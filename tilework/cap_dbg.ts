import { generateWithRetry, getPlacedTilesInOrder } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
;(globalThis as any).CAP_DBG = true
for (const s of [1, 2, 3, 20]) { const w = generateWithRetry(s, 20); const r = addShiftedLayer(getPlacedTilesInOrder(), w!); console.log('seed', s, 'tiers', r.stats.tiersBuilt) }
