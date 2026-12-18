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
  ["    pinkTileCollider: true,\n  },\n",
   "    pinkTileCollider: true,\n  },\n  /** Pink-zone tile variants (Luke, Dec 17).\n   *  magentaBowl true = use pinkzone-tile-magenta.glb, a copy of the pink-zone tile whose bowl (the hollow inside its rim)\n   *  is the orb's neon magenta #FF0090, matte; everything else is identical. false = the original pinkzone-tile.glb. */\n  pinkzone: {\n    magentaBowl: true,\n    magentaTileSrc: 'assets/models/pinkzone/pinkzone-tile-magenta.glb',\n  },\n"],
]);
edit(P + '/src/level/voidMarkers.ts', [
  ["GltfContainer.createOrReplace(m.tile, { src: cfg.pinkTileSrc,", "GltfContainer.createOrReplace(m.tile, { src: pinkTileSrc(),"],
  ["material: tileMaterial(0, cfg.pinkTileSrc) }] })", "material: tileMaterial(0, pinkTileSrc()) }] })"],
  ["function hide(", "/** Pink-zone tile model: the magenta-bowl copy when CONFIG.pinkzone.magentaBowl is on, else CONFIG.voids.pinkTileSrc. */\nfunction pinkTileSrc(): string {\n  return CONFIG.pinkzone.magentaBowl ? CONFIG.pinkzone.magentaTileSrc : CONFIG.voids.pinkTileSrc\n}\n\nfunction hide("],
]);
console.log('edited');