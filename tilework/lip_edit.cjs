const fs = require('fs');
const P = process.argv[2];
function edit(file, pairs) {
  let s = fs.readFileSync(file, 'utf8');
  const crlf = s.includes('\r\n');
  if (crlf) s = s.replace(/\r\n/g, '\n');
  for (const [a, b] of pairs) { if (s.split(a).length !== 2) throw new Error('anchor count != 1 in ' + file + ': ' + a); s = s.replace(a, b); }
  if (crlf) s = s.replace(/\n/g, '\r\n');
  fs.writeFileSync(file, s);
}
edit(P + '/src/config.ts', [
  ["    magentaTileSrc: 'assets/models/pinkzone/pinkzone-tile-magenta.glb',\n  },\n",
   "    magentaTileSrc: 'assets/models/pinkzone/pinkzone-tile-magenta.glb',\n    /** true = only ONE pink zone gets the pink-zone tile: the Layer 1 one (level 0), or if that layer has none, the highest\n     *  pink zone available. Every other pink zone gets pinkzone-tile-flat.glb instead: the same tile with the bowl lifted flat,\n     *  so it is the plain orange deck, flush and walkable, with no bowl (Luke, Dec 17). false = every pink zone gets the tile. */\n    onlyFirst: true,\n    flatTileSrc: 'assets/models/pinkzone/pinkzone-tile-flat.glb',\n  },\n"],
]);
edit(P + '/src/level/voidMarkers.ts', [
  ["function hide(",
   "/**\n * The one pink zone that gets the pink-zone tile when CONFIG.pinkzone.onlyFirst is on: the Layer 1 pick (level 0), else the\n * pick with the highest deck. Returns null when onlyFirst is off (every pick gets the tile) or there are no picks.\n * Shared with keyOrb.ts so the orb treats only this tile as a bowl.\n */\nexport function featuredPinkZone<T extends { level?: number; walkTopY: number; deckLevel: number }>(voids: T[]): T | null {\n  if (!CONFIG.pinkzone.onlyFirst || !voids.length) return null\n  const first = voids.find(v => v.level === 0)\n  if (first) return first\n  const h = (v: T) => v.walkTopY ?? deckTopY(v.deckLevel)\n  return voids.reduce((best, v) => (h(v) > h(best) ? v : best), voids[0])\n}\n\n/** True if this pick gets the pink-zone tile (with its bowl). */\nexport function isFeaturedPinkZone<T extends { level?: number; walkTopY: number; deckLevel: number }>(voids: T[], v: T): boolean {\n  const f = featuredPinkZone(voids)\n  return f === null || f === v\n}\n\nfunction hide("],
  ["      GltfContainer.createOrReplace(m.tile, { src: pinkTileSrc(), visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })\n      GltfNodeModifiers.createOrReplace(m.tile, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, pinkTileSrc()) }] })",
   "      // Only one pink-zone tile (CONFIG.pinkzone.onlyFirst): the other pink zones get the flat orange copy.\n      const src = isFeaturedPinkZone(voids, v) ? pinkTileSrc() : CONFIG.pinkzone.flatTileSrc\n      GltfContainer.createOrReplace(m.tile, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })\n      GltfNodeModifiers.createOrReplace(m.tile, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, src) }] })"],
]);
edit(P + '/src/level/keyOrb.ts', [
  ["    const picks = cfg.perLevel ? findLevelVoids(tiles, seed).picks : findVoids(tiles, seed)\n    pinkBowls = picks.map(v => ({ x: v.center.x, z: v.center.z, top: v.walkTopY }))",
   "    const picks = cfg.perLevel ? findLevelVoids(tiles, seed).picks : findVoids(tiles, seed)\n    // Only the pink zones that actually get the pink-zone tile are bowls; with CONFIG.pinkzone.onlyFirst the others are\n    // filled flat (pinkzone-tile-flat.glb) and count as flat deck.\n    pinkBowls = picks.filter(v => isFeaturedPinkZone(picks, v)).map(v => ({ x: v.center.x, z: v.center.z, top: v.walkTopY }))"],
]);
edit(P + '/src/level/keyOrb.ts', [["import { findVoids } from './voids'\n", "import { findVoids } from './voids'\nimport { isFeaturedPinkZone } from './voidMarkers'\n"]]);
console.log('edited');