/** Writes one generated layout (main + shifted + transitions) as JSON for the Blender preview: npx tsx scripts/dump-layout.ts <seed> <out.json> */
import { writeFileSync } from 'fs'
async function main() {
  const { generateWithRetry, getPlacedTilesInOrder, MAZE_ORIGIN, CELL } = await import('../src/level/generator')
  const { addShiftedLayer } = await import('../src/level/shift')
  const { TILES } = await import('../src/level/tiles')
  const seed = Number(process.argv[2] ?? 1)
  const win = generateWithRetry(seed, 20)!
  const res = addShiftedLayer(getPlacedTilesInOrder(), win)
  const tiles = res.tiles.map(p => ({ model: p.model ?? TILES[p.type].model, r: p.r, y: p.y, lat: p.lat ?? 0, kind: p.kind ?? '', tier: p.tier ?? 0,
    cx: p.x * CELL + CELL / 2 + (p.lat ? CELL / 2 : 0) + MAZE_ORIGIN, cz: p.z * CELL + CELL / 2 + (p.lat ? CELL / 2 : 0) + MAZE_ORIGIN }))
  const { TILE_SCALE } = await import('../src/level/generator')
  writeFileSync(process.argv[3], JSON.stringify({ seed, win, stats: res.stats, scale: TILE_SCALE, pierDepth: (await import('../src/level/tiles')).TILESET.pierDepth, tiles }))
  console.log(win, JSON.stringify(res.stats))
}
main()
