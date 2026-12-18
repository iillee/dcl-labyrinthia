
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
rep('src/client/lilypads.ts', [
[
" * Large, sparse, unclustered version: single pads of 2-4 m diameter (config.lilypads.diameterMin/Max) placed by uniform\n * random sampling with a minimum edge-to-edge gap (config.lilypads.minGap) and random yaw, up to config.lilypads.count.\n",
" * Mixed-size version (Luke, Dec 17): single pads from 2 m up to 20 m diameter (config.lilypads.diameterMin/Max), drawn from\n * the size bands in config.lilypads.bands (half stay the old 2-4 m size, the rest are up to 2-5x larger), placed largest\n * band first by uniform random sampling with a minimum edge-to-edge gap (config.lilypads.minGap) and random yaw, up to\n * config.lilypads.count. Pads wider than thicknessCapDiameter keep that diameter's Y scale so they stay flat.\n",
],
[
"export type LilyPad = { x: number; z: number; s: number; yaw: number }",
"export type LilyPad = { x: number; z: number; s: number; yaw: number; /** Y scale (capped for big pads). */ sy?: number }",
],
[
"  const dMin = Math.max(0.5, Math.min(L.diameterMin, L.diameterMax))\n  const dMax = Math.max(dMin, L.diameterMin, L.diameterMax)\n  const sMin = dMin / (2 * PAD_RADIUS)\n  const sMax = dMax / (2 * PAD_RADIUS)\n  const gap = Math.max(0, L.minGap)\n",
"  const gap = Math.max(0, L.minGap)\n  const yCapScale = Math.max(0.1, L.thicknessCapDiameter) / (2 * PAD_RADIUS)\n",
],
[
"  const pads: LilyPad[] = []\n  const maxTries = Math.max(1000, target * 400)\n  for (let tries = 0; pads.length < target && tries < maxTries; tries++) {\n    const s = sMin + rand() * (sMax - sMin)\n    const r = s * PAD_RADIUS\n    const x = rand() * S\n    const z = rand() * S\n    const yaw = rand() * 360\n    if (!insideWater(x, z, r) || hitsPier(x, z, r)) continue\n    let close = false\n    for (const p of pads) {\n      if (Math.hypot(x - p.x, z - p.z) < r + p.s * PAD_RADIUS + gap) { close = true; break }\n    }\n    if (!close) pads.push({ x, z, s, yaw })\n  }\n",
"  const pads: LilyPad[] = []\n" +
"  // Size bands, largest first. Each band fills its share of the target; a shortfall carries over to the next (smaller) band.\n" +
"  const bands = (L.bands && L.bands.length ? L.bands : [{ diameterMin: L.diameterMin, diameterMax: L.diameterMax, share: 1 }])\n" +
"    .map((b) => {\n" +
"      const lo = Math.max(0.5, Math.min(b.diameterMin, b.diameterMax)), hi = Math.max(lo, b.diameterMin, b.diameterMax)\n" +
"      return { sLo: lo / (2 * PAD_RADIUS), sHi: hi / (2 * PAD_RADIUS), share: Math.max(0, b.share), mid: (lo + hi) / 2 }\n" +
"    })\n" +
"    .sort((a, b) => b.mid - a.mid)\n" +
"  const shareSum = bands.reduce((a, b) => a + b.share, 0) || 1\n" +
"  let carry = 0\n" +
"  bands.forEach((band, bi) => {\n" +
"    const want = bi === bands.length - 1 ? target - pads.length : Math.round((target * band.share) / shareSum) + carry\n" +
"    const goal = Math.min(target, pads.length + Math.max(0, want))\n" +
"    const before = pads.length\n" +
"    const maxTries = Math.max(1000, Math.max(1, goal - before) * 400)\n" +
"    for (let tries = 0; pads.length < goal && tries < maxTries; tries++) {\n" +
"      const s = band.sLo + rand() * (band.sHi - band.sLo)\n" +
"      const r = s * PAD_RADIUS\n" +
"      const x = rand() * S\n" +
"      const z = rand() * S\n" +
"      const yaw = rand() * 360\n" +
"      if (!insideWater(x, z, r) || hitsPier(x, z, r)) continue\n" +
"      let close = false\n" +
"      for (const p of pads) {\n" +
"        if (Math.hypot(x - p.x, z - p.z) < r + p.s * PAD_RADIUS + gap) { close = true; break }\n" +
"      }\n" +
"      if (!close) pads.push({ x, z, s, yaw, sy: Math.min(s, yCapScale) })\n" +
"    }\n" +
"    carry = Math.max(0, goal - pads.length) + Math.max(0, want) - Math.max(0, goal - before) - (Math.max(0, goal - pads.length) > 0 ? 0 : 0)\n" +
"    carry = Math.max(0, want) - (pads.length - before)\n" +
"    if (carry < 0) carry = 0\n" +
"  })\n",
],
[
"      scale: Vector3.create(p.s, p.s, p.s),",
"      scale: Vector3.create(p.s, p.sy ?? p.s, p.s),",
],
]);

