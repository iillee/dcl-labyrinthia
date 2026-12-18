
const fs = require('fs');
function rep(file, pairs) {
  let t = fs.readFileSync(file, 'utf8');
  for (const [a, b] of pairs) {
    const n = t.split(a).length - 1;
    if (n !== 1) { console.log('MATCH COUNT ' + n + ' in ' + file + ' for: ' + a.slice(0, 80)); process.exit(1); }
    t = t.replace(a, () => b);
  }
  fs.writeFileSync(file, t);
  console.log('patched', file);
}
rep('src/config.ts', [[
    "    /** Target number of pads on square water (fewer if the spacing cannot fit them). Circular water scales this by area. */\n    count: 150,\n    /** Pad diameter range in metres (a pad is about 0.82 m across at scale 1). */\n    diameterMin: 2,\n    diameterMax: 4,\n",
    "    /** Target number of pads on square water (fewer if the spacing cannot fit them). Circular water scales this by area. */\n    count: 360,\n    /** Pad diameter range in metres (a pad is about 0.82 m across at scale 1). Was 2-4 m; the max is now 5x that (Luke, Dec 17). */\n    diameterMin: 2,\n    diameterMax: 20,\n" +
    "    /**\n" +
    "     * Size mix, placed largest band first so the big pads find room. share = fraction of count.\n" +
    "     * small = the old 2-4 m pads, medium about 1-2x those, large 2-3x, hero 3-5x (up to 20 m).\n" +
    "     */\n" +
    "    bands: [\n" +
    "      { diameterMin: 12, diameterMax: 20, share: 0.06 },\n" +
    "      { diameterMin: 8, diameterMax: 12, share: 0.14 },\n" +
    "      { diameterMin: 4, diameterMax: 8, share: 0.3 },\n" +
    "      { diameterMin: 2, diameterMax: 4, share: 0.5 },\n" +
    "    ],\n" +
    "    /** Pads wider than this (m) stop getting thicker: their Y scale stays at this diameter's scale, so big pads stay flat. */\n" +
    "    thicknessCapDiameter: 4,\n"
]]);

