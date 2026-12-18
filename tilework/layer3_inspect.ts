import { CONFIG } from '../src/config'
async function main() {
  const { generateWithRetry, getPlacedTilesInOrder, STEP, MIN_Y } = await import('../src/level/generator')
  const { addShiftedLayer } = await import('../src/level/shift')
  const { dressLevel } = await import('../src/level/dress')
  const { findLevelVoids, topDeckLevel } = await import('../src/level/levelVoids')
  const { findVoids } = await import('../src/level/voids')
  for (const s of [1, 3, 7, 18, 31, 34, 14, 49]) {
    const win = generateWithRetry(s, 20)!
    const sh = addShiftedLayer(getPlacedTilesInOrder(), win)
    if (CONFIG.dress.enabled) dressLevel(sh.tiles, win)
    const r = findLevelVoids(sh.tiles, win)
    console.log('seed', s, 'top L' + r.topDeckLevel, 'MIN_Y', MIN_Y, 'STEP', STEP.toFixed(3))
    for (const v of r.picks) console.log('   pick level', v.level, v.band, 'deck L' + v.deckLevel, 'top', v.walkTopY.toFixed(2), 'at', v.center.x.toFixed(0), v.center.z.toFixed(0), v.relaxed ?? '')
    const all = findVoids(sh.tiles, win) as any
    const list = (all.voids ?? all) as any[]
    const byL: Record<string, number> = {}
    for (const v of list) { const k = 'L' + v.deckLevel + '@' + v.walkTopY.toFixed(1); byL[k] = (byL[k] ?? 0) + 1 }
    console.log('   all voids:', Object.entries(byL).sort((a, b) => parseFloat(b[0].split('@')[1]) - parseFloat(a[0].split('@')[1])).map(([k, n]) => k + 'x' + n).join(' '))
  }
}
main()
