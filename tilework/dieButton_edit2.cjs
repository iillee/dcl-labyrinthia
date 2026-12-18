
const fs = require('fs');
const crypto = require('crypto');
function load(p, h) {
  const buf = fs.readFileSync(p);
  const hash = crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
  if (hash !== h) { console.log('CHANGED since backup: ' + p + ' ' + hash); process.exit(1); }
  return buf.toString('utf8');
}
function rep(t, a, b) { const n = t.split(a).length - 1; if (n !== 1) { console.log('match count ' + n + ' for: ' + a.slice(0, 90)); process.exit(1); } return t.replace(a, () => b); }

let s = load('src/level/state.ts', '440ED25135456E5FA82C57C9926198EF4D5543F109E7C81F2BDC04A58A2D9437');
s = rep(s, "export const randomSeed = () => requestSeed(1 + Math.floor(Math.random() * 999999))\n",
"/** Seed already generated ahead of time by session.ts (0 = none), so a reroll can use it straight away. */\nlet preparedSeed = 0\nexport function setPreparedSeed(seed: number): void { preparedSeed = seed }\n/** Random new seed (die button, key 1): the preloaded seed if there is one, else a fresh random seed. */\nexport const randomSeed = () => requestSeed(preparedSeed || 1 + Math.floor(Math.random() * 999999))\n");
fs.writeFileSync('src/level/state.ts', s, 'utf8');

let t = load('src/level/session.ts', '58F1904DE0C1ED53B3DADA7D09BFFF055AF5C53081ABEDBC2389C0D5AF134C05');
t = rep(t, "import { info, randomSeed } from './state'", "import { info, randomSeed, setPreparedSeed } from './state'");
t = rep(t, "let sampleT = 0, prevY = 0\n",
`let sampleT = 0, prevY = 0

// ─── Preloaded next seed (Dec 17) ─────────────────────────────────────────────
// Once a level is built, pick the next random seed and generate it (main grid + tiers) in the background with the
// same time-sliced jobs, keeping only the tile data (no entities). The die / key 1 then request that seed, and the
// swap skips generation. Only the normal path is preloaded (CONFIG.peak retry off).
interface Preloaded { startSeed: number; res: GenResult; shift: ShiftResult }
let preSeed = 0
let preGen: GenJob | null = null
let preMain: GenResult | null = null
let preTier: TierJob | null = null
let preReady: Preloaded | null = null
let preWanted = false

function dropPreload(): void {
  preSeed = 0; preGen = null; preMain = null; preTier = null; preReady = null
  setPreparedSeed(0)
}

function startPreload(): void {
  dropPreload()
  preSeed = 1 + Math.floor(Math.random() * 999999)
  preGen = startGenJob(preSeed)
  setPreparedSeed(preSeed)
}

function stepPreload(): void {
  if (preReady || !preSeed) return
  if (preGen) {
    const res = preGen.step(CONFIG.genBudgetMs)
    if (preGen.dead) { dropPreload(); return }
    if (!res) return
    preGen = null
    if (res.winning === null) { dropPreload(); preWanted = true; return }
    preMain = res
    preTier = startTierJob(res.tiles, res.winning)
  }
  if (preTier && preMain) {
    const sh = preTier.step(CONFIG.genBudgetMs)
    if (!sh) return
    const tierMs = preTier.ms
    preTier = null
    preReady = { startSeed: preSeed, res: preMain, shift: sh }
    preMain = null
    console.log('[Preload] next seed ' + preSeed + ' ready (gen ' + preReady.res.ms + ' ms + tiers ' + tierMs + ' ms, computed ahead)')
  }
}
`);

t = rep(t, "      peakJob = null\n      peakShift = null\n      if (CONFIG.peak.enabled && CONFIG.peak.retry) {",
`      peakJob = null
      peakShift = null
      if (preReady && preReady.startSeed === want) {
        // Preloaded: skip generation, build from the stored result.
        pendingMain = preReady.res
        peakShift = preReady.shift
        job = null
        tierJob = null
        dropPreload()
        console.log('[Preload] seed ' + want + ' was ready, skipping generation')
      } else if (preSeed === want && (preGen || preTier)) {
        // Still being preloaded: carry on with that job instead of starting again.
        job = preGen
        tierJob = preTier
        pendingMain = preMain
        dropPreload()
        console.log('[Preload] seed ' + want + ' partly ready, continuing it')
      } else if (CONFIG.peak.enabled && CONFIG.peak.retry) {`);
t = rep(t, "        peakJob = startPeakJob(want)\n        job = null\n      } else job = startGenJob(want)\n      tierJob = null\n      pendingMain = null\n",
"        peakJob = startPeakJob(want)\n        job = null\n        tierJob = null\n        pendingMain = null\n      } else {\n        job = startGenJob(want)\n        tierJob = null\n        pendingMain = null\n      }\n");
t = rep(t, "          console.log(`[Level] seed ${res.startSeed} → ${res.winning}: ${res.tiles.length} tiles, gen ${res.ms} ms over ${res.slices} slices`)\n",
"          console.log(`[Level] seed ${res.startSeed} → ${res.winning}: ${res.tiles.length} tiles, gen ${res.ms} ms over ${res.slices} slices · built ${Date.now() - jobStarted} ms after the request`)\n          if (!(CONFIG.peak.enabled && CONFIG.peak.retry)) preWanted = true\n");

t = rep(t, "    // Fell off the level.\n",
`    // Preload the next seed while nothing else is generating.
    if (preWanted && info.status === 'built' && !job && !tierJob && !peakJob && !pendingMain) { preWanted = false; startPreload() }
    if (preSeed && !preReady && !job && !tierJob && !peakJob && info.status === 'built') stepPreload()

    // Fell off the level.
`);
fs.writeFileSync('src/level/session.ts', t, 'utf8');

let u = load('src/ui.tsx', '1521C4EA37E718E9E1B328A442856656D9A243D73AE3C24050A343CD2C8B8042');
u = rep(u, "texture: { src: 'assets/images/die.png' }, color: INK ", "texture: { src: 'assets/images/die.png' }, color: Color4.White() ");
fs.writeFileSync('src/ui.tsx', u, 'utf8');
console.log('ok');

