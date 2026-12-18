
const fs = require('fs');
const P = 'C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia';
let c = fs.readFileSync(P + '/src/config.ts', 'utf8');
const a = "    underDeck: 2,\n";
if (c.split(a).length !== 2) throw new Error('underDeck anchor count ' + (c.split(a).length - 1));
c = c.replace(a, a +
"    /** Extra metres the water is lowered on top of the height above (src/level/waterLevel.ts), so it no longer shows inside the\n" +
"     *  round hollow in the top of the pink-zone tile. The hollow bottom is 1.6 native = 3.2 m under the tile top (a closed bowl,\n" +
"     *  not a hole); 2.2 puts the water 3.7 m under the deck top, 0.5 m below the hollow bottom. 0 = old height. */\n" +
"    extraDrop: 2.2,\n");
fs.writeFileSync(P + '/src/config.ts', c);
let w = fs.readFileSync(P + '/src/level/waterLevel.ts', 'utf8');
const r1 = "return { y: CONFIG.water.y, gap, deck: -1,";
const r2 = "return { y: deckTopY(deck) - gap, gap, deck, note }";
if (!w.includes(r1) || !w.includes(r2)) throw new Error('waterLevel anchors missing');
w = w.replace(r1, "return { y: CONFIG.water.y - CONFIG.water.extraDrop, gap, deck: -1,");
w = w.replace(r2, "return { y: deckTopY(deck) - gap - CONFIG.water.extraDrop, gap, deck, note }");
fs.writeFileSync(P + '/src/level/waterLevel.ts', w);
console.log('done');
