const fs = require('fs');
const P = process.argv[2];
function edit(file, pairs) {
  let s = fs.readFileSync(file, 'utf8');
  const crlf = s.includes('\r\n');
  if (crlf) s = s.replace(/\r\n/g, '\n');
  for (const [a, b] of pairs) { if (!s.includes(a)) throw new Error('missing in ' + file + ': ' + a); s = s.replace(a, b); }
  if (crlf) s = s.replace(/\n/g, '\r\n');
  fs.writeFileSync(file, s);
}
edit(P + '/src/level/voids.ts', [
  ["  /** Deck level of the lowest framing deck top (L index: y = MIN_Y + L × STEP). */\n  deckLevel: number\n",
   "  /** Deck level of the lowest framing deck top (L index: y = MIN_Y + L × STEP). */\n  deckLevel: number\n  /** Walking-surface height (world Y, m) of the walkways where they meet the hole: the most common height among the\n   *  framing half-arm ends at the hole edge (ramps: their height at that end). The pink-zone tile top goes here. */\n  walkTopY: number\n"],
  ["/** Deck top range along the half-arm from the tile centre toward d. */",
   "/** Deck top where the half-arm from the tile centre toward d meets the hole (its outer end; ramps slope along it). */\nfunction halfArmEdgeTop(p: Placed, d: Dir): number {\n  const t = p.y + DECK\n  if (!isRamp(p)) return t\n  return highDirAt(p.type, p.r) === d ? t + STEP : t\n}\n\n/** Most common value (ties: the higher one). */\nfunction modeTop(hs: number[]): number {\n  const counts = new Map<number, number>()\n  for (const h of hs) { const k = Math.round(h * 1000) / 1000; counts.set(k, (counts.get(k) ?? 0) + 1) }\n  let best = hs[0], n = -1\n  for (const [h, c] of counts) if (c > n || (c === n && h > best)) { best = h; n = c }\n  return best\n}\n\n/** Deck top range along the half-arm from the tile centre toward d. */"],
  ["      const tops: number[] = [], marks: string[] = []", "      const tops: number[] = [], marks: string[] = [], edgeTops: number[] = []"],
  ["          tops.push(...halfArmTops(p, d))\n", "          tops.push(...halfArmTops(p, d))\n          edgeTops.push(halfArmEdgeTop(p, d))\n"],
  ["sides, sideMarks: marks, spread: hi - lo, lo, hi, ramps,", "sides, sideMarks: marks, spread: hi - lo, lo, hi, ramps, walkTop: modeTop(edgeTops),"],
  ["sides: number; sideMarks: string[]; spread: number; lo: number; hi: number; ramps: number", "sides: number; sideMarks: string[]; spread: number; lo: number; hi: number; ramps: number; walkTop: number"],
  ["    deckLevel: l0,\n  }", "    deckLevel: l0,\n    walkTopY: r2(hl.walkTop),\n  }"],
]);
edit(P + '/src/level/voidMarkers.ts', [
  ["    const topY = deckTopY(v.deckLevel)\n",
   "    // Snap to the walkway surface where the framing walkways meet the hole, not the lowest framing deck: a ramp framing\n    // the hole from below makes deckLevel one level lower, which sank the tile under the surrounding decks on some seeds.\n    const topY = v.walkTopY ?? deckTopY(v.deckLevel)\n"],
]);
console.log('edited');