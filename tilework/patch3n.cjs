const fs = require('fs');
const root = 'C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/';
let v = fs.readFileSync(root + 'src/level/voids.ts', 'utf8');
const nl = v.includes('\r\n') ? '\r\n' : '\n';
const anchor = '      if (hi - lo > cfg.heightTol) continue' + nl;
if (!v.includes(anchor)) throw new Error('anchor missing');
const ins = [
  '      // Pink-zone rule (Luke, Dec 17): at least CONFIG.pinkzone.minSameLevelNeighbors of the four tiles around the hole must',
  '      // be flat (not ramps) with their deck top exactly at the pink-zone top (walkTop). A ramp slopes along the side of the',
  '      // hole, so even if its end at the hole matches, it drops away beside the pink tile and leaves a sheer step.',
  '      const walkTop = modeTop(edgeTops)',
  '      const minSame = CONFIG.pinkzone.minSameLevelNeighbors ?? 0',
  '      if (minSame > 0) {',
  '        let sameLevel = 0',
  '        for (const [ox, oz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {',
  '          const ti = maps[lat].get((a + ox) + \',\' + (b + oz))',
  '          if (ti === undefined) continue',
  '          const p = tiles[ti]',
  '          if (isRamp(p) || Math.abs(p.y + DECK - walkTop) > 0.05) continue',
  '          let reaches = false',
  '          for (const [, ...halves] of SIDES) for (const [hx, hz, d] of halves) if (hx === ox && hz === oz && armsOf(p).includes(d)) reaches = true',
  '          if (reaches) sameLevel++',
  '        }',
  '        if (sameLevel < minSame) continue',
  '      }',
  ''].join(nl);
v = v.replace(anchor, anchor + ins);
v = v.replace('walkTop: modeTop(edgeTops),', 'walkTop,');
fs.writeFileSync(root + 'src/level/voids.ts', v);
let c = fs.readFileSync(root + 'src/config.ts', 'utf8');
const ca = "    flatTileSrc: 'assets/models/pinkzone/pinkzone-tile-flat.glb'," + (c.includes('\r\n') ? '\r\n' : '\n');
if (!c.includes(ca)) throw new Error('cfg anchor missing');
const cn = c.includes('\r\n') ? '\r\n' : '\n';
c = c.replace(ca, ca + [
  "    /** Pink-zone generation (Luke, Dec 17): a hole only qualifies as a pink zone if at least this many of the four tiles",
  "     *  around it are flat tiles (ramps never count: they slope along the hole's side) whose deck top is exactly at the",
  "     *  pink-zone top and that reach the hole with an arm. 0 = off. Applies to every candidate, also when levelVoids.ts",
  "     *  relaxes minSides or falls back to the nearest candidate, so a layer with no qualifying hole gets no pink zone. */",
  "    minSameLevelNeighbors: 3,",
  ""].join(cn));
fs.writeFileSync(root + 'src/config.ts', c);
console.log('patched', JSON.stringify(nl));
