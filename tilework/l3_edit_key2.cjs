const {edit}=require('./l3_edit_helper.cjs');
edit('src/level/keyOrb.ts', [
[` * floor dry). The pink-zone level 2 pick wins`, ` * floor dry), and inside the Layer 3 band (not widened up into the Layer 2 band: a level 2 pick relaxed up to L6 is not a\n * Layer 3 bowl). The pink-zone level 2 pick wins`],
[`    && lvlOfY(v.walkTopY - DECK_TOP) >= bandLo - 1)\n  if (!cands.length) { out.note = 'no Layer 3 pink zone below Layer 2 and above the Layer 3 water'; return out }`,
 `    && lvlOfY(v.walkTopY - DECK_TOP) <= top - Math.max(band[0], band[1]) + 1)\n  if (!cands.length) { out.note = 'no Layer 3 pink zone below Layer 2 and above the Layer 3 water'; return out }`],
]);
