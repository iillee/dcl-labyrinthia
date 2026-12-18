
const fs = require('fs')
const p = "C:\\Users\\luke\\AppData\\Roaming\\creator-hub\\Scenes\\dcl-labyrinthia" + '\\src\\level\\shift.ts'
let s = fs.readFileSync(p, 'utf8'); const crlf = s.includes('\r\n'); if (crlf) s = s.replace(/\r\n/g, '\n')
function rep(a, b) { if (s.split(a).length !== 2) throw new Error('anchor: ' + a.slice(0, 80)); s = s.replace(a, b) }
// 1. drop the in-ring reservation hook
rep("\n  // Peak-first Layer 1: planned and reserved before any tier grows.\n  const plan = CONFIG.peakFirst.enabled ? planPeak(seed, k, MAXIDX) : null\n  if (plan) {\n    for (const p of plan.tiles) if (p !== plan.landing) addTile(p)\n    occ.add('m:' + plan.landing.x + ',' + plan.landing.z)\n    addE(arms, mainEdge(plan.landing.x, plan.landing.z, plan.landIn), { h: plan.landing.y, lat: 'm' })\n    for (const e of plan.exits) addE(arms, mainEdge(plan.landing.x, plan.landing.z, e), { h: plan.landing.y, lat: 'm' })\n    for (const c of plan.reserveS) occ.add('s:' + c)\n  }\n", '\n')
// 2. Layer 1 sits in the two cell rows just OUTSIDE the tier bounds (Layer 2 is generated exactly as before)
rep("    return side === 0 ? [mx0 + w, off + uu] : side === 1 ? [mx1 - w, off + uu] : side === 2 ? [off + uu, mz0 + w] : [off + uu, mz1 - w]",
    "    const ww = w - PEAK_OUT\n    return side === 0 ? [mx0 + ww, off + uu] : side === 1 ? [mx1 - ww, off + uu] : side === 2 ? [off + uu, mz0 + ww] : [off + uu, mz1 - ww]")
rep("const dirTo = (dx: number, dz: number): Dir =>", "/** Layer 1 rows sit this many cells outside the tier bounds; the walkway down may use cells up to here. */\nconst PEAK_OUT = 2\nconst inExt = (a: number, b: number) => a >= BOUNDS.m[0] - PEAK_OUT && a <= BOUNDS.m[1] + PEAK_OUT && b >= BOUNDS.m[2] - PEAK_OUT && b <= BOUNDS.m[3] + PEAK_OUT\nconst dirTo = (dx: number, dz: number): Dir =>")
rep("if (inB('m', x, z)) exits.push(dirTo(x - L.x, z - L.z))", "if (inExt(x, z)) exits.push(dirTo(x - L.x, z - L.z))")
rep("  const L = plan.landing, land = lvOf(L.y)\n", "  const L = plan.landing, land = lvOf(L.y)\n  const own = new Set(plan.tiles.map(p => p.x + ',' + p.z))\n")
rep("    if (!inB('m', n.a, n.b) || occ.has('m:' + key) || n.len > PF.maxConnect) continue", "    if (!inExt(n.a, n.b) || occ.has('m:' + key) || own.has(key) || n.len > PF.maxConnect) continue")
rep("        if ((na === L.x && nb === L.z) || onPath(n, na, nb)) continue", "        if (own.has(na + ',' + nb) || onPath(n, na, nb)) continue")
// 3. try several placements against the finished stack (cheap: no rebuild)
rep("  if (plan) {\n    const con = connectPeak(plan, all, occ, arms)\n",
    "  let plan: PeakPlan | null = null, con: PeakConn | null = null\n  if (CONFIG.peakFirst.enabled && stats.tiersBuilt >= 2) for (let t = 0; t < CONFIG.peakFirst.tries && !con; t++) { plan = planPeak(seed, k * 1000 + t, MAXIDX); con = connectPeak(plan, all, occ, arms) }\n  if (plan) {\n")
// 4. stack retries back to levels.restarts
rep("  const tries = Math.max(1, CONFIG.levels.restarts, PF.enabled ? PF.tries : 0)", "  const tries = Math.max(1, CONFIG.levels.restarts)")
if (crlf) s = s.replace(/\n/g, '\r\n'); fs.writeFileSync(p, s)
const cp = "C:\\Users\\luke\\AppData\\Roaming\\creator-hub\\Scenes\\dcl-labyrinthia" + '\\src\\config.ts'
let c = fs.readFileSync(cp, 'utf8')
c = c.replace("Planned first in the ring cells on one\r\n   *  (seeded) side and reserved before the stacked tiers grow, then joined down to Layer 2 by a walkway of new tiles.", "Placed in the two cell rows just outside the\r\n   *  tier bounds on one (seeded) side, so Layer 2 is generated exactly as before and no pier is shared, then joined down to\r\n   *  Layer 2 by a shortest walkway of new tiles.")
c = c.replace("Placed in the two cell rows just outside the", "Placed in the two cell rows just outside the")
c = c.replace(/\/\*\* Whole-stack tries \(new side \/ offset each\) when Layer 1 cannot be joined to Layer 2\. \*\/(\r?\n)    tries: 6,/, "/** Layer 1 placements tried (new side / offset each) until one can be joined to Layer 2. */$1    tries: 16,")
fs.writeFileSync(cp, c)
console.log('ok', c.includes('tries: 16'), c.includes('just outside the'))
