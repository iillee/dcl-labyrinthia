import { CONFIG } from '../src/config'
async function main() {
  const { generateWithRetry, getPlacedTilesInOrder, STEP, MIN_Y, TILE_SCALE } = await import('../src/level/generator')
  const { addShiftedLayer } = await import('../src/level/shift')
  const { dressLevel } = await import('../src/level/dress')
  const { findLevelVoids } = await import('../src/level/levelVoids')
  const { planLayer2, sameLevelFlatNeighbors } = await import('../src/level/keyOrb')
  console.log('TILE_SCALE', TILE_SCALE, 'pinkScale', TILE_SCALE * CONFIG.voids.pinkTileScale, 'floorDrop', 0.75 * TILE_SCALE * CONFIG.voids.pinkTileScale)
  for (let s = 1; s <= 60; s++) {
    const win = generateWithRetry(s, 20)!
    const sh = addShiftedLayer(getPlacedTilesInOrder(), win)
    if (CONFIG.dress.enabled) dressLevel(sh.tiles, win)
    const p2 = planLayer2(sh.tiles, win)
    const picks = findLevelVoids(sh.tiles, win).picks
    console.log('seed', s, picks.map((v: any) => `lv${v.level}:L${v.deckLevel}@${v.walkTopY.toFixed(1)}/nb${sameLevelFlatNeighbors(sh.tiles, v)}${v.relaxed ? '*' : ''}`).join('  '), '| L2 zone', p2.zone ? 'lv' + p2.zone.level + '@' + p2.zone.walkTopY.toFixed(1) : '-', p2.note)
  }
}
main()
