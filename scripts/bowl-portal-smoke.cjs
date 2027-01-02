const assert = require('assert')
const D20_GOLD = 'assets/models/d20-gold.glb'
const fs = require('fs')
const path = require('path')
const ts = require(path.join(__dirname, '..', 'node_modules', 'typescript'))

module.exports = function runBowlPortalSmoke() {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'level', 'bowlPortalState.ts'), 'utf8').replace(/\r\n/g, '\n')
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const m = { exports: {} }
  new Function('module', 'exports', 'require', 'console', js)(m, m.exports, require, { log() {} })
  const C = m.exports.BowlPortalController

  const bottom = { x: 288, y: 3.38, z: 224 }
  const top = { x: 1024, y: 304.856, z: 960 }
  const outBottom = { x: bottom.x + 14, y: bottom.y, z: bottom.z }
  const outTop = { x: top.x + 14, y: top.y, z: top.z }
  const c = new C(11, 6)
  let teleports = 0
  const step = (p, n = 1, blocked = false) => {
    for (let i = 0; i < n; i++) {
      const r = c.update(0.05, p, top, bottom, blocked)
      if (r) { teleports++; c.teleported(r === 'top' ? 'bottom' : 'top') }
    }
  }

  // Loading inside a basin must not trigger.
  step(bottom, 20)
  assert.equal(teleports, 0)

  // Walking into the outer basin does not teleport; entering the flatter centre does.
  step(outBottom, 10)
  step({ x: bottom.x + 9, y: bottom.y - 0.5, z: bottom.z }, 5)
  assert.equal(teleports, 0)
  step({ x: bottom.x + 5.5, y: bottom.y - 1.2, z: bottom.z })
  assert.equal(teleports, 1)
  step(top, 5)
  assert.equal(c.state, 'LANDED')
  c.reset()
  teleports = 0

  step(outBottom, 10)
  assert.equal(c.state, 'ARMED')
  step(bottom)
  assert.equal(teleports, 1)
  assert.equal(c.state, 'PENDING_ARRIVAL')

  // The position remains at the origin for 2 seconds, longer than the 1 second cooldown.
  step(bottom, 40)
  assert.equal(c.state, 'PENDING_ARRIVAL')
  assert.equal(teleports, 1)
  step(top, 40)
  assert.equal(c.state, 'LANDED')
  assert.equal(teleports, 1)

  // Margin and a continuous exit are required.
  step({ x: top.x + 12, y: top.y, z: top.z }, 20)
  assert.equal(c.state, 'LANDED')
  step(outTop, 3)
  step(top, 1)
  step(outTop, 3)
  assert.equal(c.state, 'LANDED')
  step(outTop, 5)
  assert.equal(c.state, 'ARMED')

  step(top, 1, true)
  assert.equal(teleports, 2) // Top always returns down to the other state's bottom (no down-block).
  step(top, 10, true)
  step(bottom, 20, true)
  assert.equal(teleports, 2)
  step(outBottom, 30, true)
  step(bottom, 20, true)
  assert.equal(teleports, 2) // Bottom only opens the win modal on first legitimate finish.
  step(bottom, 5, false)
  assert.equal(teleports, 2) // Being inside never triggers.

  // Respawn into a basin, with a delayed position update.
  step(outBottom, 30)
  c.respawned(top)
  step(outBottom, 30)
  step(top, 30)
  assert.equal(c.state, 'LANDED')
  assert.equal(teleports, 2)

  // Timeout re-evaluates the real position without triggering while still inside.
  c.reset()
  step(outBottom, 30)
  step(bottom)
  assert.equal(teleports, 3)
  step(bottom, 70)
  assert.equal(c.state, 'LANDED')
  assert.equal(teleports, 3)

  // --- ToggleState A <-> B <-> A simulation with distinct prebuilt days & preserved state ---
  const prebuiltPath = path.join(__dirname, '..', 'src', 'data', 'prebuiltLevels.json')
  const prebuilt = JSON.parse(fs.readFileSync(prebuiltPath, 'utf8'))
  const dayKeys = ['2027-01-01', '2027-01-02', '2027-01-03'].filter(k => prebuilt.days[k])
  assert.ok(dayKeys.length >= 2, 'prebuiltLevels.json must have at least 2 days for A/B toggle')
  const keyA = dayKeys[0]
  const keyB = dayKeys[1]
  const dayA = prebuilt.days[keyA]
  const dayB = prebuilt.days[keyB]
  assert.notEqual(dayA.s, dayB.s, 'State A and State B must have different seeds')

  // Simulate dual-state portal controller + state preservation across A -> B -> A and symmetric B -> A -> B
  const slots = {
    A: {
      dayKey: keyA,
      seed: dayA.s,
      top: { x: 1024, y: 304.856, z: 960 },
      bottom: { x: dayA.fb[0], y: dayA.fb[1], z: dayA.fb[2] },
      theme: 'default',
      waterStage: dayA.w.length - 1, // A solved & drained
      orbsSeated: { magenta: true, blue: true, green: true },
      winDismissed: true,
    },
    B: {
      dayKey: keyB,
      seed: dayB.s,
      top: { x: 912, y: 304.856, z: 832 },
      bottom: { x: dayB.fb[0], y: dayB.fb[1], z: dayB.fb[2] },
      theme: 'neon',
      waterStage: 0, // B starts fresh, water high
      orbsSeated: { magenta: false, blue: false, green: false },
      winDismissed: false,
    },
  }
  assert.notEqual(slots.A.theme, slots.B.theme, 'State B must start in a different color theme')

  let activeId = 'A'
  const ctrl = new C(11, 6)
  const swapTick = (pt) => {
    const cur = slots[activeId]
    const otherId = activeId === 'A' ? 'B' : 'A'
    const other = slots[otherId]
    const hit = ctrl.update(0.05, pt, cur.top, cur.bottom, false)
    if (!hit) return null
    const landAt = hit === 'top' ? 'bottom' : 'top'
    activeId = otherId
    ctrl.teleported(landAt)
    return { from: cur.dayKey, to: other.dayKey, slot: otherId, landAt, dest: landAt === 'top' ? other.top : other.bottom }
  }

  // 1. Arm outside A.bottom, then enter A.bottom -> swaps A -> B and lands at B.peak (fresh, neon, stage 0).
  const outABot = { x: slots.A.bottom.x + 14, y: slots.A.bottom.y, z: slots.A.bottom.z }
  for (let i = 0; i < 10; i++) assert.equal(swapTick(outABot), null)
  const toB = swapTick(slots.A.bottom)
  assert.ok(toB, 'Entering A.bottom must trigger swap to B')
  assert.equal(toB.slot, 'B')
  assert.equal(toB.landAt, 'top')
  assert.deepEqual(toB.dest, slots.B.top)
  assert.equal(activeId, 'B')
  assert.equal(slots.B.theme, 'neon')
  assert.equal(slots.B.waterStage, 0)
  assert.equal(slots.B.orbsSeated.magenta, false)
  // Arrive at B.top -> LANDED
  for (let i = 0; i < 5; i++) assert.equal(swapTick(slots.B.top), null)
  assert.equal(ctrl.state, 'LANDED')

  // 2. Step out of B.top and back in (even while B water is still stage 0 — NO down-block!) -> swaps B -> A, lands at A.bottom with A preserved.
  const outBTop = { x: slots.B.top.x + 14, y: slots.B.top.y, z: slots.B.top.z }
  for (let i = 0; i < 30; i++) assert.equal(swapTick(outBTop), null)
  assert.equal(ctrl.state, 'ARMED')
  const backToA = swapTick(slots.B.top)
  assert.ok(backToA, 'Entering B.top must swap back to A without any down-block')
  assert.equal(backToA.slot, 'A')
  assert.equal(backToA.landAt, 'bottom')
  assert.deepEqual(backToA.dest, slots.A.bottom)
  assert.equal(activeId, 'A')
  assert.equal(slots.A.theme, 'default')
  assert.equal(slots.A.waterStage, dayA.w.length - 1)
  assert.equal(slots.A.orbsSeated.magenta, true)
  for (let i = 0; i < 5; i++) assert.equal(swapTick(slots.A.bottom), null)
  assert.equal(ctrl.state, 'LANDED')

  // 3. Symmetric check: solve B (drain B), enter B.bottom -> swaps B -> A and lands at A.peak.
  activeId = 'B'
  slots.B.waterStage = dayB.w.length - 1
  slots.B.orbsSeated = { magenta: true, blue: true, green: true }
  ctrl.reset()
  const outBBot = { x: slots.B.bottom.x + 14, y: slots.B.bottom.y, z: slots.B.bottom.z }
  for (let i = 0; i < 10; i++) assert.equal(swapTick(outBBot), null)
  const bBotToAPeak = swapTick(slots.B.bottom)
  assert.ok(bBotToAPeak, 'Entering drained B.bottom must swap to A peak')
  assert.equal(bBotToAPeak.slot, 'A')
  assert.equal(bBotToAPeak.landAt, 'top')
  assert.deepEqual(bBotToAPeak.dest, slots.A.top)

  // Source wiring checks for ToggleState implementation
  const prebuiltSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'level', 'prebuiltSpawn.ts'), 'utf8').replace(/\r\n/g, '\n')
  const portalSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'level', 'bowlPortal.ts'), 'utf8').replace(/\r\n/g, '\n')
  assert.ok(prebuiltSrc.includes("STATE_B_THEME: Theme = 'neon'"), 'prebuiltSpawn.ts must configure State B neon theme')
  assert.ok(prebuiltSrc.includes('INACTIVE_ROOT_Y = -5000'), 'prebuiltSpawn.ts must park inactive slot root at y=-5000')
  assert.ok(prebuiltSrc.includes('setTheme(targetTheme, true)'), 'prebuiltSpawn.ts must switch theme instantly on swap')
  assert.ok(portalSrc.includes('registerPortalToggle'), 'bowlPortal.ts must expose registerPortalToggle')
  assert.ok(!portalSrc.includes('onPortalUpReset'), 'LAB-151 in-place reset callback must be removed from bowlPortal.ts')

    // d20 portal endpoints: the white bowl tiles are gone, court d20 colour swappers are gone, bottom d20 locks until drained.
  const d20Src = fs.readFileSync(path.join(__dirname, '..', 'src', 'level', 'd20Switch.ts'), 'utf8').replace(/\r\n/g, '\n')
  const winSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'level', 'winGate.ts'), 'utf8').replace(/\r\n/g, '\n')
  const peakSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'level', 'peakTower.ts'), 'utf8').replace(/\r\n/g, '\n')
  const liveSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'level', 'prototypeLayout.ts'), 'utf8').replace(/\r\n/g, '\n')
  const citySrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'level', 'cityBuildings.ts'), 'utf8').replace(/\r\n/g, '\n')
  assert.ok(portalSrc.includes('placePeakPortalD20'), 'peak endpoint must be a d20')
  assert.ok(portalSrc.includes(D20_GOLD), 'portal must use the d20 model')
  assert.ok(!portalSrc.includes('pinkzone-tile-white'), 'peak white bowl tile must be removed')
  assert.ok(!portalSrc.includes('peakRoofReplacement'), 'peak floor-replacement trick must be removed')
  assert.ok(!peakSrc.includes('placePeakWhiteBowl'), 'peakTower must place the peak d20')
  assert.ok(!winSrc.includes('pinkzone-tile-white'), 'bottom white finish bowl tile must be removed')
  assert.ok(winSrc.includes('pinkzone-tile-flat'), 'bottom shaft floor must stay solid with the flat tile')
  assert.ok(winSrc.includes('isBottomFinishUnlocked'), 'bottom d20 unlock gating must exist')
  assert.ok(portalSrc.includes('isBottomFinishUnlocked()'), 'portal must lock the bottom d20 until drained')
  assert.ok(!d20Src.includes('placeD20Switches'), 'court d20 colour swappers must be removed')
  assert.ok(!prebuiltSrc.includes('placeD20Switches') && !liveSrc.includes('placeD20Switches'), 'no court d20 swappers in prebuilt or live levels')
  assert.ok(!prebuiltSrc.includes('matchesOwnPeakRoof') && !citySrc.includes('replacesPeakRoof'), 'peak roof tile must be kept (solid floor)')
  assert.ok(portalSrc.includes('new BowlPortalController(PORTAL_JUMP_REARM_R, PORTAL_JUMP_HIT_R, true)'), 'portal must use the d20 jump trigger')


  // --- Three-act loop (A -> B -> C -> A), landing under the d20, hidden peaks, and instant water restoration ---
  {
    const S = m.exports
    const pc = new C(S.PORTAL_JUMP_REARM_R, S.PORTAL_JUMP_HIT_R, true)
    const reveal = new S.PeakRevealState()
    assert.ok(dayKeys.length >= 3, 'prebuiltLevels.json must have at least 3 days for A/B/C loop')
    const dayC = prebuilt.days[dayKeys[2]]
    assert.notEqual(dayC.s, dayA.s)
    assert.notEqual(dayC.s, dayB.s)
    const A = { top: { x: 544, y: 304.856, z: 928 }, bottom: { x: 1152, y: 46.448, z: 640 }, theme: 'default', waterStage: 3, orbsSeated: true, winDismissed: true }
    const B = { top: { x: 1280, y: 304.856, z: 704 }, bottom: { x: 384, y: 46.448, z: 1152 }, theme: 'neon', waterStage: 0, orbsSeated: false, winDismissed: false }
    const C3 = { top: { x: 768, y: 304.856, z: 512 }, bottom: { x: 896, y: 46.448, z: 896 }, theme: 'sunset', waterStage: 0, orbsSeated: false, winDismissed: false }
    const worlds = { A, B, C: C3 }
    const slotThemes = { A: 'default', B: 'neon', C: 'sunset' }
    let state = 'A'
    const off = (p, x, z = 0, y = 0) => ({ x: p.x + x, y: p.y + y, z: p.z + z })
    const tick = (p, blocked = false) => {
      const w = worlds[state]
      const pending = pc.state === 'PENDING_ARRIVAL'
      const hit = pc.update(0.05, p, w.top, w.bottom, blocked, !reveal.isRevealed(state))
      if (pending && pc.state !== 'PENDING_ARRIVAL' && pc.arrivedNow) reveal.arrive(state)
      return hit
    }
    const jump = (pos, x = 0, z = 0, rise = 1) => off(pos, x, z, S.PORTAL_PEDESTAL_TOP + rise)
    const walkInto = (pos, p, blocked = false) => {
      for (let i = 0; i < 30; i++) assert.equal(tick(off(pos, 16), blocked), null)
      for (const x of [14, 12, 10, 8.5]) assert.equal(tick(off(pos, x), blocked), null)
      return tick(p, blocked)
    }
    const travel = (fromSide, standInPlace = false) => {
      const src = worlds[state][fromSide]
      if (standInPlace) {
        // Stay directly under the d20 on the top step: must NOT fire immediately, then arms after cooldown + exit time.
        const standing = off(src, 0, 0, S.PORTAL_PEDESTAL_TOP)
        assert.equal(tick(jump(src, 0, 0, 1)), null, 'jumping during post-arrival cooldown must not trigger')
        for (let i = 0; i < 25; i++) assert.equal(tick(standing), null)
        assert.equal(pc.state, 'ARMED', 'standing grounded on the top step re-arms after cooldown')
      } else {
        for (let i = 0; i < 30; i++) assert.equal(tick(off(src, 10)), null)
        // Walk up the steps and stand directly under the d20: no trigger.
        for (const [x, y] of [[7.9, 0.3], [5.9, 0.6], [3.9, 0.9], [0, 0.9], [-3.9, 0.9], [0, 0.9]]) {
          assert.equal(tick(off(src, x, 0, y)), null, 'walking on the pedestal must not trigger')
        }
      }
      const entry = jump(src, 0.2)
      const hit = tick(entry)
      assert.equal(hit, fromSide, 'jumping into the d20 must trigger')
      const next = fromSide === 'top' ? S.PREV_PORTAL_SLOT[state] : S.NEXT_PORTAL_SLOT[state]
      const landAt = fromSide === 'bottom' ? 'top' : 'bottom'
      if (landAt === 'top' && next !== 'A') {
        // Arriving at B or C's peak from the previous act's bottom starts that act fresh.
        worlds[next].theme = slotThemes[next]
        worlds[next].waterStage = 0
        worlds[next].orbsSeated = false
        worlds[next].winDismissed = false
      }
      const landing = S.portalLanding(worlds[next][landAt])
      reveal.beginTravel(hit, next)
      state = next
      pc.teleported(landAt, landing)
      const dst = worlds[state][landAt]
      // Landing must be directly under the d20 on the top step, not 10 m out.
      assert.equal(landing.x, dst.x, 'landing x must be centred under the d20')
      assert.equal(landing.z, dst.z, 'landing z must be centred under the d20')
      assert.ok(Math.abs(landing.y - (dst.y + S.PORTAL_PEDESTAL_TOP + S.PORTAL_LANDING_CLEARANCE)) < 1e-9, 'landing y must sit on the top step')
      assert.ok(S.PORTAL_LANDING_CLEARANCE < S.PORTAL_JUMP_REARM_RISE, 'landing height stays below jump re-arm threshold')
      const before = [reveal.isRevealed('A'), reveal.isRevealed('B'), reveal.isRevealed('C')]
      for (let i = 0; i < 5; i++) assert.equal(tick(entry), null)
      assert.deepEqual([reveal.isRevealed('A'), reveal.isRevealed('B'), reveal.isRevealed('C')], before, 'no reveal before arrival')
      assert.equal(pc.state, 'PENDING_ARRIVAL')
      assert.equal(tick(landing), null, 'landing under the d20 must not immediately re-trigger')
      assert.equal(pc.state, 'LANDED')
    }

    assert.equal(reveal.isRevealed('A'), false)
    assert.equal(reveal.isRevealed('B'), false)
    assert.equal(reveal.isRevealed('C'), false)
    assert.equal(walkInto(A.top, jump(A.top)), null, 'hidden peak must be inactive even when jumping into it')
    assert.equal(walkInto(A.bottom, jump(A.bottom), true), null, 'locked bottom / first win must not teleport')
    assert.equal(tick(jump(A.bottom), false), null, 'unlocking while inside must not trigger')

    // Act 1 (A, orange) bottom -> Act 2 (B, neon pink) peak
    travel('bottom')
    assert.equal(state, 'B')
    assert.equal(B.theme, 'neon')
    assert.equal(B.waterStage, 0)
    assert.equal(reveal.isRevealed('B'), true, 'B peak appears on arrival from A bottom')
    assert.equal(reveal.isRevealed('A'), false)
    assert.equal(reveal.isRevealed('C'), false)

    // Go BACK from B peak -> A bottom (standing directly under B peak, re-arming on the top step, then jumping straight up)
    travel('top', true)
    assert.equal(state, 'A')
    assert.equal(A.waterStage, 3, 'returning via B peak restores A drained')
    assert.equal(A.orbsSeated, true)
    assert.equal(reveal.isRevealed('A'), false, 'returning to A bottom does not reveal A peak')
    assert.equal(reveal.isRevealed('B'), true, 'B peak stays revealed')

    // Forward again A -> B (B starts fresh), solve B, then B bottom -> C (yellow/sunset) peak
    travel('bottom', true)
    assert.equal(state, 'B')
    assert.equal(B.waterStage, 0)
    B.waterStage = 3; B.orbsSeated = true; B.winDismissed = true
    travel('bottom')
    assert.equal(state, 'C')
    assert.equal(C3.theme, 'sunset')
    assert.equal(C3.waterStage, 0)
    assert.equal(reveal.isRevealed('C'), true, 'C peak appears on arrival from B bottom')
    assert.equal(reveal.isRevealed('A'), false)

    // Go BACK from C peak -> B bottom (restores B drained)
    travel('top', true)
    assert.equal(state, 'B')
    assert.equal(B.waterStage, 3, 'returning via C peak restores B drained')
    assert.equal(B.orbsSeated, true)

    // Forward B -> C (C starts fresh), solve C, then C bottom -> A peak (restore A as left)
    travel('bottom', true)
    assert.equal(state, 'C')
    assert.equal(C3.waterStage, 0)
    C3.waterStage = 3; C3.orbsSeated = true; C3.winDismissed = true
    travel('bottom')
    assert.equal(state, 'A')
    assert.equal(A.theme, 'default', 'looping C -> A returns to orange default theme')
    assert.equal(A.waterStage, 3, 'looping C -> A restores A fully drained')
    assert.equal(A.orbsSeated, true, 'looping C -> A restores seated orbs')
    assert.equal(A.winDismissed, true, 'looping C -> A keeps the win dismissed')
    assert.equal(reveal.isRevealed('A'), true, 'A peak appears on arrival from C bottom')

    // Go BACK from A peak -> C bottom (restores C drained)
    travel('top', true)
    assert.equal(state, 'C')
    assert.equal(C3.waterStage, 3, 'returning via A peak restores C drained')
    assert.equal(C3.orbsSeated, true)
    assert.equal(reveal.isRevealed('A'), true)
    assert.equal(new S.PeakRevealState().isRevealed('A'), false, 'a new session starts hidden')

    // Walking across and onto every step never fires, on either the peak or the bottom.
    for (const target of [A.top, A.bottom]) {
      for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
        const q = new C(S.PORTAL_JUMP_REARM_R, S.PORTAL_JUMP_HIT_R, true)
        const at = (d) => {
          const a = Math.abs(d)
          const y = a <= 4 ? 0.9 : a <= 6 ? 0.6 : a <= 8 ? 0.3 : 0
          return off(target, ux * d, uz * d, y)
        }
        for (let i = 0; i < 30; i++) assert.equal(q.update(0.05, at(10), A.top, A.bottom, false), null)
        assert.equal(q.state, 'ARMED')
        for (let d = 10; d >= -10; d -= 0.5) {
          assert.equal(q.update(0.05, at(d), A.top, A.bottom, false), null, 'walking must not trigger at ' + d)
        }
      }
    }

    // Normal 1 m standing jump from the top step reaches the visible d20.
    {
      const scale = Number(/const D20_SCALE = (0\.\d+)/.exec(portalSrc)[1])
      const radius = 0.8506507873535156 * scale
      const playerHeight = 1.9
      assert.ok(Math.abs(S.PORTAL_PEDESTAL_TOP - (0.3 + 0.3 + 0.3)) < 1e-9)
      assert.equal(S.PORTAL_D20_HOVER, 2.9)
      assert.ok(S.PORTAL_D20_HOVER - radius > playerHeight, 'standing head stays below the d20')
      assert.ok(1 + playerHeight > S.PORTAL_D20_HOVER - radius + 0.075, 'normal jump overlaps the d20')
      assert.ok(S.PORTAL_JUMP_RISE + playerHeight > S.PORTAL_D20_HOVER - radius, 'trigger starts only when overlapping the d20')
      assert.ok(portalSrc.includes('const HOVER = PORTAL_D20_HOVER'))

      const arm = (q, target) => {
        for (let i = 0; i < 30; i++) assert.equal(q.update(0.05, off(target, 10), A.top, A.bottom, false), null)
        assert.equal(q.state, 'ARMED')
      }
      for (const [target, side] of [[A.top, 'top'], [A.bottom, 'bottom']]) {
        const q = new C(S.PORTAL_JUMP_REARM_R, S.PORTAL_JUMP_HIT_R, true)
        arm(q, target)
        assert.equal(q.update(0.05, jump(target, 0, 0, 0), A.top, A.bottom, false), null)
        assert.equal(q.update(0.05, jump(target, 0, 0, 0.3), A.top, A.bottom, false), null)
        assert.equal(q.update(0.05, jump(target, 0, 0, 0.6), A.top, A.bottom, false), side, 'jump into d20 fires')
        // Without teleporting, the same jump must not fire twice.
        assert.equal(q.update(0.05, jump(target, 0, 0, 1), A.top, A.bottom, false), null)
        assert.equal(q.update(0.05, jump(target, 0, 0, 0.4), A.top, A.bottom, false), null)
        assert.equal(q.update(0.05, jump(target, 0, 0, 0.6), A.top, A.bottom, false), null, 'must leave the d20 before re-firing')
        assert.equal(q.update(0.05, jump(target, 0, 0, 0), A.top, A.bottom, false), null)
        assert.equal(q.update(0.05, jump(target, 0, 0, 1), A.top, A.bottom, false), side, 'a new jump fires after landing')

        for (const miss of [
          jump(target, 3, 0, 1), jump(target, -3, 0, 1), jump(target, 0, 3, 1),
          jump(target, 0, 0, 5), jump(target, 0, 0, -3),
        ]) {
          const r = new C(S.PORTAL_JUMP_REARM_R, S.PORTAL_JUMP_HIT_R, true)
          arm(r, target)
          assert.equal(r.update(0.05, miss, A.top, A.bottom, false), null, 'jump outside the d20 must not fire')
        }

        // A teleport timeout inside the d20 keeps it disarmed until the player leaves.
        const r = new C(S.PORTAL_JUMP_REARM_R, S.PORTAL_JUMP_HIT_R, true)
        arm(r, target)
        r.teleported(side, off(target, 10))
        for (let i = 0; i < 80; i++) assert.equal(r.update(0.05, jump(target), A.top, A.bottom, false), null)
        assert.equal(r.state, 'LANDED')
        for (let i = 0; i < 30; i++) assert.equal(r.update(0.05, jump(target, 0, 0, 0), A.top, A.bottom, false), null)
        assert.equal(r.state, 'ARMED')
      }
    }

    assert.ok(/const D20_SCALE = 0\.\d+/.test(portalSrc), 'portal d20 must be clearly smaller')
    assert.ok(portalSrc.includes('treasure('), 'portal must reuse the court pedestal')
    assert.ok(portalSrc.includes('PEDESTAL_TOP + HOVER'), 'portal d20 must float above the pedestal')
    assert.ok(!portalSrc.includes('avatarTarget') && !portalSrc.includes('cameraTarget'), 'landing must keep facing and camera untouched')
    assert.ok(prebuiltSrc.includes("STATE_C_THEME: Theme = 'sunset'"), 'prebuiltSpawn.ts must configure Act 3 yellow/sunset theme')
    assert.ok(prebuiltSrc.includes("} else if (landAt === 'top')"), 'arriving at B or C peak must reset the act fresh')
    assert.ok(prebuiltSrc.includes("BG_ORDER"), 'background preload must trickle B then C')
    const sessionSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'level', 'session.ts'), 'utf8').replace(/\r\n/g, '\n')
    assert.ok(sessionSrc.includes('(idxA + 2) % allKeys.length'), 'session.ts must pick Act 3 as (idx+2) % days')
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets', 'textures', 'height-gradient-sunset.png')), 'sunset height gradient texture must exist')
    assert.ok(!prebuiltSrc.includes('treasure(') && !liveSrc.includes('treasure('), 'old court pedestals must not be spawned in prebuilt or live levels')
    const keyOrbSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'level', 'keyOrb.ts'), 'utf8').replace(/\r\n/g, '\n')
    assert.ok(!keyOrbSrc.includes('...steps.map('), 'removed court pedestals must not leave phantom step colliders in keyOrb.ts')
    assert.ok(portalSrc.includes('controller.arrivedNow'), 'peak reveal must follow confirmed arrival')


    // Execute the real water drain functions against a small harness.
    const waterSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'client', 'water.ts'), 'utf8').replace(/\r\n/g, '\n')
    const extract = (name) => {
      const match = new RegExp('(?:export )?function ' + name + '\\(').exec(waterSrc)
      assert.ok(match, 'missing water function ' + name)
      const start = match.index
      const end = waterSrc.indexOf('\n}\n', start)
      assert.ok(end > start)
      return waterSrc.slice(start, end + 3).replace(/^export /, '')
    }
    const funcs = ['setRestoringWaterState', 'setWaterDrainStage', 'debugSnapWater', 'restoreWaterForState', 'applyDrain', 'drainSystem'].map(extract).join('\n')
    const harness = [
      "const CONFIG = { water: { enabled: true, y: 1.58, drainS: 8, refillS: 6 } }",
      "const built = true, GRIND_LEAD_S = 1.2",
      "let baseY = 259.99, surfaceY = 259.99, levelVersion = 0",
      "let drainOffset = 0, drainFrom = 0, drainTo = 0, drainT = 0, drainDur = 0",
      "let drainActive = false, drainWanted = false, drainStage = 0, stageTargets = [259.99, 200, 1.58]",
      "let loopDelayLeft = -1, restoringWaterState = false, debugActive = false, sounds = 0",
      "const rings = []",
      "const isDebugDrainActive = () => debugActive",
      "const restoreDebugDrainFlags = (a) => { debugActive = a }",
      "const drainDistance = () => 60",
      "const setDrainSound = (on) => { if (on) sounds++ }",
      "const playGrindSound = () => { sounds++ }",
      "const stopGrindSound = () => {}",
      "const hideRing = () => {}",
      "const notifyDrainStage = () => {}",
      "const moveSurface = () => {}",
      "const console = { log() {} }",
      funcs,
      "return { setRestoringWaterState, setWaterDrainStage, restoreWaterForState, drainSystem, read: () => ({ surfaceY, drainStage, drainActive, sounds, levelVersion }) }"
    ].join('\n')
    const W = new Function(ts.transpileModule(harness, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText)()

    // Normal draining still animates.
    W.setWaterDrainStage(2)
    assert.equal(W.read().drainActive, true)
    assert.ok(W.read().sounds > 0)

    const savedA = [259.99, 200, 1.58]
    const startB = [259.99, 190, 1.58]
    W.setRestoringWaterState(true)
    W.restoreWaterForState(startB, 0, false, false)
    W.setWaterDrainStage(0)
    W.restoreWaterForState(startB, 0, false, false)
    W.setRestoringWaterState(false)
    assert.equal(W.read().surfaceY, 259.99, 'A -> B starts with high water')
    assert.equal(W.read().drainStage, 0)
    assert.equal(W.read().drainActive, false)

    const soundCount = W.read().sounds
    W.setRestoringWaterState(true)
    W.restoreWaterForState(savedA, 2, false, false)
    W.setWaterDrainStage(0)
    assert.ok(Math.abs(W.read().surfaceY - 1.58) < 1e-6, 'rebuilding orbs must not refill the restored water')
    W.restoreWaterForState(savedA, 2, false, false)
    W.setRestoringWaterState(false)
    for (let i = 0; i < 5; i++) W.drainSystem(0.05)
    assert.ok(Math.abs(W.read().surfaceY - 1.58) < 1e-6, 'B -> A water is instantly drained')
    assert.equal(W.read().drainStage, 2)
    assert.equal(W.read().drainActive, false)
    assert.equal(W.read().sounds, soundCount, 'restoring water must not play drain sounds')

    // Debug-drained state restores instantly too.
    W.restoreWaterForState(startB, 0, false, false)
    W.restoreWaterForState(savedA, 2, true, true)
    assert.ok(Math.abs(W.read().surfaceY - 1.58) < 1e-6)
    assert.equal(W.read().drainActive, false)

    const swapSrc = prebuiltSrc.slice(prebuiltSrc.indexOf('function swapActiveSlot'), prebuiltSrc.indexOf('export function isPrebuiltActive'))
    assert.ok(swapSrc.includes('setRestoringWaterState(true)'))
    assert.ok(swapSrc.indexOf('restoreWaterForState(', swapSrc.indexOf('bindSlotRuntime(')) > swapSrc.indexOf('bindSlotRuntime('), 'water must be restored after rebuilding orbs')
    for (const name of ['syncLilypadsForTeleport', 'syncAmbientLifeForTeleport', 'syncWaterLapForTeleport', 'syncSwimFloorForTeleport']) {
      assert.ok(swapSrc.includes(name + '('), 'swap must synchronise ' + name)
    }

    // Run the actual swap function through the three-act cycle.
    {
      const themeBySlot = { A: 'default', B: 'neon', C: 'sunset' }
      const slots = {}
      for (const id of ['A', 'B', 'C']) {
        slots[id] = {
          id, root: id, dayKey: id, day: { w: [259.99, 200, 1.58] },
          spawnQueue: [], paintedTheme: themeBySlot[id], revealedStage: 0,
          focus: { x: 1, z: 2 }, spawnResult: { spawn: { x: 1, y: 2, z: 3 } },
          gameplay: {
            theme: themeBySlot[id], waterStage: 0, debugDrainActive: false, debugDrainRun: false,
            orbSnapshot: null, win: { winModalOpen: false, suppressedUntilExit: false, winDismissed: false },
          },
        }
      }
      let theme = 'default', orbs = null, win = { ...slots.A.gameplay.win }, debugActive = false, debugRun = false
      const calls = []
      const roots = { A: { position: { y: 0 } }, B: { position: { y: -5000 } }, C: { position: { y: -5000 } } }
      let activeNow = 'A'
      const env = {
        slots, nowMs: () => 0, INACTIVE_ROOT_Y: -5000, SLOT_THEMES: themeBySlot,
        Transform: { getMutable: (e) => roots[e] },
        setRestoringWaterState: W.setRestoringWaterState,
        getTheme: () => theme,
        getWaterDrainStage: () => W.read().drainStage,
        isDebugDrainActive: () => debugActive,
        isDebugDrainRun: () => debugRun,
        snapshotKeyOrbs: () => orbs ? structuredClone(orbs) : null,
        getWinGateSnapshot: () => ({ ...win }),
        setActivePortalSlot: (id) => { activeNow = id },
        recordWinActForForwardTravel() {},
        setWinSessionAct() {},
        revealDeferredForSlot: (s, stage) => { s.revealedStage = stage; calls.push('reveal:' + s.id + ':' + stage) },
        setTheme: (t, instant) => { assert.equal(instant, true); theme = t },
        repaintSlot: (s, t) => { s.paintedTheme = t },
        restoreWaterForState: (targets, stage, da, dr) => {
          debugActive = da; debugRun = dr
          W.restoreWaterForState(targets, stage, da, dr)
        },
        bindSlotRuntime: (s, o, w) => {
          W.setWaterDrainStage(0)
          orbs = o ? structuredClone(o) : null
          win = { ...w }
        },
        seatAllPrototypeOrbs: () => { orbs = { units: [{ id: 'fallback', seated: true }], bowlHasOrb: true } },
        onSwapCallback: () => { calls.push('done') },
        console: { log() {} },
      }
      for (const name of ['syncLilypadsForTeleport', 'syncAmbientLifeForTeleport', 'syncWaterLapForTeleport', 'syncSwimFloorForTeleport', 'syncFinishBeaconForSwap']) {
        env[name] = () => { calls.push(name + ':' + W.read().surfaceY.toFixed(2)) }
      }
      env.restoreArrivalColliders = () => {}
      const source = prebuiltSrc
      const getFn = (name) => {
        const start = source.indexOf('function ' + name + '(')
        assert.ok(start >= 0, 'missing ' + name)
        return source.slice(start, source.indexOf(String.fromCharCode(10) + '}' + String.fromCharCode(10), start) + 3)
      }
      const code = 'let activeSlot = slots.A; let inSwap = false;' + String.fromCharCode(10) +
        getFn('freshGameplayState') + String.fromCharCode(10) + getFn('swapActiveSlot')
      const runtime = new Function(...Object.keys(env), ts.transpileModule(code, {
        compilerOptions: { target: ts.ScriptTarget.ES2020 },
      }).outputText + String.fromCharCode(10) + 'return swapActiveSlot')(...Object.values(env))

      const solve = (stage, debug = false) => {
        orbs = { units: [{ id: activeNow, seated: stage > 0 }], bowlHasOrb: stage > 0 }
        win = { winModalOpen: false, suppressedUntilExit: false, winDismissed: stage === 2 && !debug }
        debugActive = debug; debugRun = debug
        W.restoreWaterForState(slots[activeNow].day.w, stage, debug, debug)
      }
      const go = (id, side) => {
        calls.length = 0
        runtime(id, side, { x: 0, y: 1, z: 0 })
        assert.equal(activeNow, id)
        assert.equal(roots[id].position.y, 0)
        for (const other of ['A', 'B', 'C']) if (other !== id) assert.equal(roots[other].position.y, -5000)
        assert.equal(W.read().drainActive, false, 'swap must not animate water')
        for (const name of ['syncLilypadsForTeleport', 'syncAmbientLifeForTeleport', 'syncWaterLapForTeleport', 'syncSwimFloorForTeleport', 'syncFinishBeaconForSwap']) {
          assert.ok(calls.includes(name + ':' + W.read().surfaceY.toFixed(2)), name + ' must sync at restored water before swap returns')
        }
      }
      const fresh = (id) => {
        assert.ok(Math.abs(W.read().surfaceY - 259.99) < 1e-6, id + ' starts with high water')
        assert.equal(W.read().drainStage, 0)
        assert.equal(orbs, null)
        assert.equal(win.winDismissed, false)
        assert.equal(theme, themeBySlot[id])
      }

      W.restoreWaterForState(slots.A.day.w, 0, false, false)
      solve(2)
      const saved = structuredClone({ orbs, win })
      go('B', 'top'); fresh('B')
      solve(2)
      go('C', 'top'); fresh('C')
      solve(2)
      let soundsBefore = W.read().sounds
      go('A', 'top')
      assert.ok(Math.abs(W.read().surfaceY - 1.58) < 1e-6, 'C -> A must instantly restore drained water')
      assert.equal(W.read().drainStage, 2)
      assert.deepEqual(orbs, saved.orbs)
      assert.deepEqual(win, saved.win, 'C -> A keeps win dismissed')
      assert.equal(theme, 'default')
      W.drainSystem(0.05)
      assert.ok(Math.abs(W.read().surfaceY - 1.58) < 1e-6)
      assert.equal(W.read().sounds, soundsBefore, 'C -> A must not play drain sounds')

      // Saved partial state is restored as saved; debug-drained flags are also preserved.
      for (const [stage, debug] of [[1, false], [2, true]]) {
        solve(stage, debug)
        const expected = structuredClone({ orbs, win })
        go('B', 'top'); fresh('B')
        go('C', 'top'); fresh('C')
        soundsBefore = W.read().sounds
        go('A', 'top')
        assert.equal(W.read().drainStage, stage)
        assert.ok(Math.abs(W.read().surfaceY - slots.A.day.w[stage]) < 1e-6)
        assert.deepEqual({ orbs, win }, expected)
        assert.equal(debugActive, debug)
        assert.equal(W.read().sounds, soundsBefore)
      }

      // Back steps keep the previous act's saved state.
      go('B', 'top'); fresh('B')
      solve(2)
      go('A', 'bottom')
      assert.equal(W.read().drainStage, 2)
      go('B', 'top'); fresh('B')
      go('C', 'top'); fresh('C')

      delete slots.A.savedGameplay
      soundsBefore = W.read().sounds
      go('A', 'top')
      assert.ok(Math.abs(W.read().surfaceY - 1.58) < 1e-6, 'C -> A without saved state falls back to fully drained')
      assert.equal(orbs.units[0].seated, true)
      assert.equal(win.winDismissed, true)
      assert.equal(W.read().sounds, soundsBefore)
      console.log('[BowlPortalSmoke] actual three-act swaps and C -> A instant drained restore checks passed')
    }

    console.log('[BowlPortalSmoke] pedestal triggers, offset landing, hidden-peak reveal, and instant water restore checks passed')
  }


    // Execute the real win-gate / white beacon code against a small entity harness.
    {
      const S = m.exports
      let nextEntity = 1
      const transforms = new Map()
      const materials = new Map()
      const rootA = 1000, rootB = 1001
      transforms.set(rootA, { position: { x: 0, y: 0, z: 0 } })
      transforms.set(rootB, { position: { x: 0, y: -5000, z: 0 } })
      transforms.set(0, { position: { x: 0, y: 0, z: 0 } })
      let stage = 0, water = 259.99, debug = false, debugRun = false, wins = 0
      const floorMeshes = new Map()
      const trimMod = { exports: {} }
      const trimCode = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', 'src', 'level', 'groundTrim.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
      }).outputText
      new Function('module', 'exports', trimCode)(trimMod, trimMod.exports)
      const { groundTrimSrc } = trimMod.exports
      const env = {
        engine: {
          RootEntity: -1, PlayerEntity: 0,
          addEntity: () => nextEntity++,
          removeEntity: (e) => { transforms.delete(e); materials.delete(e) },
          addSystem() {},
        },
        Transform: {
          create(e, v) { transforms.set(e, { ...v, position: { ...v.position }, scale: { ...(v.scale || {}) } }) },
          getOrNull(e) { return transforms.get(e) ?? null },
          getMutable(e) { assert.ok(transforms.has(e), 'missing transform ' + e); return transforms.get(e) },
        },
        MeshRenderer: { setPlane() {} },
        MeshCollider: { setBox(e, mask) { floorMeshes.set(e, { ...floorMeshes.get(e), collider: mask }) } },
        groundTrimSrc,
        Material: {
          Texture: { Common: (v) => v },
          setPbrMaterial(e, v) { materials.set(e, v) },
        },
        MaterialTransparencyMode: { MTM_AUTO: 1 },
        Billboard: { create() {} }, BillboardMode: { BM_Y: 1 },
        TILE_SCALE: 2, TILE_MASK: 1,
        ColliderLayer: { CL_PHYSICS: 1 },
        GltfContainer: { create(e, v) { floorMeshes.set(e, { ...floorMeshes.get(e), ...v }) } }, GltfNodeModifiers: { create() {} }, tileMaterial: () => ({}),
        Vector3: { create: (x, y, z) => ({ x, y, z }), Zero: () => ({ x: 0, y: 0, z: 0 }) },
        Quaternion: { fromEulerDegrees: () => ({}) },
        Color3: { create: (r, g, b) => ({ r, g, b }) },
        Color4: { create: (r, g, b, a) => ({ r, g, b, a }) },
        CONFIG: { key: { beacon: { enabled: true, topY: 325, baseY: 0.25, innerWidth: 0.3, outerWidth: 1,
          innerAlpha: 0.7, outerAlpha: 0.35, innerEmissive: 3, outerEmissive: 2,
          pulseSpeed: 2.5, pulseRange: 0.15, fadeIn: 0.5 } }, pinkzone: {}, voids: { pinkTileScale: 1 } },
        PORTAL_PEDESTAL_TOP: S.PORTAL_PEDESTAL_TOP,
        isJumpingIntoD20: S.isJumpingIntoD20,
        remainsInD20Jump: S.remainsInD20Jump,
        GRADIENT_TEX: 'assets/images/key-beacon-gradient.png',
        ALPHA_TEX: 'assets/images/key-beacon-alpha.png',
        WIN_BOWL_MODEL: 'assets/models/pinkzone/pinkzone-tile-flat.glb',
        getWaterDrainStage: () => stage,
        getWaterY: () => water,
        isDebugDrainActive: () => debug,
        isDebugDrainRun: () => debugRun,
        onWinGateEntered: () => { wins++ },
        startRunTimerForAct() {},
        pumpWinTileCollider() {},
        console: { log() {} },
      }
      const names = ['clearWinGate', 'whiteBeaconMat', 'makeWhiteBeaconPlane', 'beaconFade', 'insideBowlVolume',
        'isFinishBeaconVisible', 'updateFinishBeacon', 'syncFinishBeaconForSwap', 'winGateTriggerSystem',
        'placePrototypeWinBowl', 'isWinBowlActive', 'isBottomFinishUnlocked', 'shouldBlockBottomPortalForWin',
        'dismissWinModal', 'restoreWinGateSnapshot', 'addWinFloorBackup']
      const funcs = names.map((name) => {
        const match = new RegExp('(?:export )?function ' + name + '\\(').exec(winSrc)
        assert.ok(match, 'missing win gate function ' + name)
        const end = winSrc.indexOf('\n}\n', match.index)
        assert.ok(end > match.index)
        return winSrc.slice(match.index, end + 3).replace(/^export /, '')
      }).join('\n')
      const vars = winSrc.slice(winSrc.indexOf('let tileEntity'), winSrc.indexOf('/** Deterministic hash')).replace(/export /g, '')
      const body = vars + '\n' + funcs + '\nreturn { ' + names.join(',') +
        ', floor: () => ({ tile: tileEntity, backup: tileBackup }), beacon: () => ({ root: beaconRoot, inner: beaconInner, outer: beaconOuter, shown: beaconShown }) }'
      const W = new Function(...Object.keys(env), ts.transpileModule(body, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
      }).outputText)(...Object.values(env))
      const A = { x: 1152, y: 46.448, z: 640 }
      const B = { x: 384, y: 46.448, z: 1152 }
      const move = (pos, rise) => { transforms.get(0).position = { x: pos.x, y: pos.y + rise, z: pos.z } }
      const visible = () => {
        const b = W.beacon()
        if (b.inner === null) return false
        return transforms.get(b.inner).scale.y > 0 && transforms.get(b.outer).scale.y > 0
      }
      const bind = (id, pos) => {
        transforms.get(rootA).position.y = id === 'A' ? 0 : -5000
        transforms.get(rootB).position.y = id === 'B' ? 0 : -5000
        W.placePrototypeWinBowl(pos.x, pos.z, pos.y, 0, 3, id === 'A' ? rootA : rootB)
        W.syncFinishBeaconForSwap()
      }

      move(A, 0)
      bind('A', A)
      W.winGateTriggerSystem(0.1)
      assert.equal(visible(), false, 'locked bottom d20 has no beacon')
      move(A, 1.9)
      W.winGateTriggerSystem(0.1)
      assert.equal(wins, 0, 'jumping into a locked bottom d20 does nothing')

      stage = 3
      water = 100
      W.winGateTriggerSystem(0.1)
      assert.equal(visible(), false, 'beacon waits until the water is below the finish')
      water = 1.58
      W.winGateTriggerSystem(0.1)
      for (let i = 0; i < 6; i++) W.winGateTriggerSystem(0.1)
      assert.equal(visible(), true, 'unlocking the bottom d20 shows the beacon')
      {
        const b = W.beacon()
        const root = transforms.get(b.root), inner = transforms.get(b.inner), mat = materials.get(b.inner)
        assert.equal(root.parent, rootA)
        assert.deepEqual(root.position, { x: A.x, y: A.y, z: A.z })
        assert.ok(Math.abs(inner.position.y - inner.scale.y / 2 - S.PORTAL_PEDESTAL_TOP) < 1e-9)
        assert.ok(A.y + inner.position.y + inner.scale.y / 2 > 320)
        assert.deepEqual([mat.albedoColor.r, mat.albedoColor.g, mat.albedoColor.b], [1, 1, 1])
        assert.equal(mat.texture.src, 'assets/images/key-beacon-gradient.png')
        assert.equal(wins, 1, 'player still inside the d20 opens the win modal once it unlocks')
      }
      W.dismissWinModal()
      assert.equal(W.shouldBlockBottomPortalForWin(), false)
      for (let i = 0; i < 5; i++) W.winGateTriggerSystem(0.1)
      assert.equal(visible(), true, 'beacon remains after winning')

      // Fresh gate: walking on the pedestal must not open the win modal; jumping into the d20 must.
      let old = W.beacon().root
      bind('A', A)
      assert.equal(transforms.has(old), false, 'previous beacon is removed')
      wins = 0
      for (const y of [0, 0.3, 0.6, 0.9]) {
        move(A, y)
        W.winGateTriggerSystem(0.1)
      }
      assert.equal(wins, 0, 'walking onto the bottom pedestal must not open the win modal')
      assert.equal(W.shouldBlockBottomPortalForWin(), true)
      move(A, 1.9)
      W.winGateTriggerSystem(0.1)
      assert.equal(wins, 1, 'jumping into the bottom d20 opens the win modal first')
      assert.equal(W.shouldBlockBottomPortalForWin(), true, 'portal stays blocked while the win modal is open')
      assert.equal(visible(), true)
      W.dismissWinModal()

      old = W.beacon().root
      stage = 0; water = 259.99
      move(B, 0)
      bind('B', B)
      assert.equal(transforms.has(old), false, 'A beacon is removed when switching to B')
      assert.equal(visible(), false, 'locked B bottom has no beacon')

      stage = 3; water = 1.58
      W.winGateTriggerSystem(0.1)
      assert.equal(visible(), true)
      assert.equal(transforms.get(W.beacon().root).parent, rootB)
      transforms.get(rootB).position.y = -5000
      W.winGateTriggerSystem(0.1)
      assert.equal(visible(), false, 'inactive state beacon is hidden')

      old = W.beacon().root
      bind('A', A)
      W.restoreWinGateSnapshot({ winModalOpen: false, suppressedUntilExit: true, winDismissed: true })
      assert.equal(transforms.has(old), false)
      assert.equal(visible(), true, 'returning to drained A immediately restores its beacon')
      assert.equal([...transforms.values()].filter((t) => t.scale && t.scale.y > 10).length, 2,
        'only the active bottom has the two beacon planes')

      // Debug drain unlocks the bottom without enabling the win modal.
      bind('B', B)
      debug = true; debugRun = true
      W.winGateTriggerSystem(0.1)
      assert.equal(visible(), true, 'debug-unlocked bottom shows the beacon')
      assert.equal(W.isWinBowlActive(), false)
      debug = false; stage = 0; water = 259.99
      W.winGateTriggerSystem(0.1)
      assert.equal(visible(), false, 'beacon hides again when locked')

      W.clearWinGate()
      assert.equal(visible(), false)
      assert.equal(winSrc.split('makeWhiteBeaconPlane(').length - 1, 5, 'beacon is created only by the two bottom finish builders')
      assert.ok(!portalSrc.includes('Beacon'), 'peak portal code creates no beacon')
      for (const asset of ['assets/images/key-beacon-gradient.png', 'assets/images/key-beacon-alpha.png']) {
        assert.ok(winSrc.includes(asset) && fs.existsSync(path.join(__dirname, '..', asset)))
      }
      assert.ok(prebuiltSrc.includes('placePrototypeWinBowl(fbX, fbZ, fbTop, fbLevel, fbStage, slot.root)'))
      assert.ok(prebuiltSrc.includes('placePrototypeWinBowl(fbX, fbZ, fbTop, fbLevel, fbStage, root)'))
      const swapped = prebuiltSrc.slice(prebuiltSrc.indexOf('function swapActiveSlot'), prebuiltSrc.indexOf('export function isPrebuiltActive'))
      assert.ok(swapped.indexOf('syncFinishBeaconForSwap()') > swapped.lastIndexOf('restoreWaterForState('))
      console.log('[BowlPortalSmoke] jump-only d20, win-on-jump, and bottom white beacon checks passed')
    }


  // Full-screen d20 transition: defer the teleport until covered and clear after arrival.
  {
    const transitionSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'level', 'd20TransitionState.ts'), 'utf8').replace(/\r\n/g, '\n')
    const tm = { exports: {} }
    const compiled = ts.transpileModule(transitionSrc, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
    new Function('module', 'exports', 'console', compiled)(tm, tm.exports, { log() {}, error() {} })
    const T = tm.exports
    const tr = new T.D20Transition()
    let teleports = 0, arrived = false
    assert.equal(tr.phase, 'idle')
    assert.equal(tr.start(() => {
      assert.equal(tr.covered, true, 'screen must be fully covered when the teleport runs')
      assert.equal(tr.progress, 1)
      teleports++
    }), true)
    assert.equal(tr.progress, 0)
    assert.equal(tr.start(() => { throw new Error('duplicate transition') }), false)
    tr.update(0.09, () => arrived)
    assert.ok(tr.progress > 0 && tr.progress < 1)
    assert.equal(teleports, 0, 'no teleport while expanding')
    for (let i = 0; i < 10 && tr.phase === 'expand'; i++) tr.update(0.01, () => arrived)
    assert.equal(tr.phase, 'covered')
    assert.equal(tr.covered, true)
    assert.equal(teleports, 0, 'covered frame is presented before teleporting')
    tr.update(0.01, () => arrived)
    assert.equal(teleports, 0, 'wait a second covered frame')
    tr.update(0.01, () => arrived)
    assert.equal(teleports, 1)
    for (let i = 0; i < 20; i++) {
      tr.update(0.05, () => arrived)
      assert.equal(tr.covered, true, 'hold full cover until arrival')
    }
    arrived = true
    for (let i = 0; i < T.D20_SETTLE_FRAMES; i++) {
      tr.update(0.016, () => arrived)
      assert.equal(tr.covered, true, 'keep covering for settling frames after arrival')
    }
    tr.update(0.016, () => arrived)
    assert.equal(tr.phase, 'shrink')
    tr.update(0.1, () => arrived)
    assert.ok(tr.progress > 0 && tr.progress < 1)
    tr.update(T.D20_SHRINK_S - 0.1, () => arrived)
    assert.equal(tr.phase, 'idle')
    assert.equal(tr.covered, false)
    assert.equal(tr.progress, 0)
    assert.equal(teleports, 1)

    // Safety: a missing arrival can never leave the screen covered.
    tr.start(() => { teleports++ })
    tr.update(T.D20_EXPAND_S, () => false)
    tr.update(0.016, () => false)
    tr.update(0.016, () => false)
    assert.equal(tr.covered, true)
    tr.update(T.D20_MAX_HOLD_S, () => false)
    assert.equal(tr.phase, 'shrink')
    tr.update(T.D20_SHRINK_S, () => false)
    assert.equal(tr.phase, 'idle')

    let cancelledTeleport = false
    tr.start(() => { cancelledTeleport = true })
    tr.cancel()
    tr.update(1, () => false)
    assert.equal(cancelledTeleport, false)
    assert.equal(tr.phase, 'idle')

    const readSrc = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
    const currentPortal = readSrc('src/level/bowlPortal.ts')
    const start = currentPortal.indexOf('startD20Transition(srcD20 ? srcD20.orb : null, D20_SCALE, () => {')
    assert.ok(start >= 0)
    assert.ok(currentPortal.indexOf('onToggleSwap(nextId, landAt, landing)') > start)
    assert.ok(currentPortal.indexOf('movePlayerTo(moveRequest)') > start)
    assert.equal(currentPortal.split('movePlayerTo(moveRequest)').length - 1, 1)
    const overlaySrc = readSrc('src/client/d20Transition3d.ts')
    assert.ok(overlaySrc.includes('engine.removeSystem(SYSTEM)'))
    for (const f of ['src/ui.tsx', 'src/level/bowlPortal.ts', 'src/level/d20Switch.ts', 'src/client/d20Transition3d.ts']) {
      assert.ok(!readSrc(f).includes('d20-transition.png'), f + ' must not use the old transition image')
      assert.ok(!readSrc(f).includes('D20TransitionOverlay'), f + ' must not mount the old transition image')
    }
    assert.equal(fs.existsSync(path.join(__dirname, '..', 'assets', 'images', 'd20-transition.png')), false)

    // Run the actual 3D transition against a small ECS to check models, coverage, fading and cleanup.
    const components = []
    function component() {
      const values = new Map()
      const c = {
        values,
        create(e, data) { values.set(e, structuredClone(data)); return values.get(e) },
        createOrReplace(e, data) { return c.create(e, data) },
        get(e) { if (!values.has(e)) throw new Error('missing component'); return values.get(e) },
        getOrNull(e) { return values.get(e) || null },
        getMutable(e) { return c.get(e) },
        getMutableOrNull(e) { return c.getOrNull(e) },
        deleteFrom(e) { return values.delete(e) },
      }
      components.push(c)
      return c
    }
    const Transform = component(), GltfContainer = component(), GltfNodeModifiers = component(), VisibilityComponent = component()
    const TransitionLight = component()
    TransitionLight.Type = { Point: (v) => v }
    const UiCanvasInformation = component()
    for (const method of ['create', 'createOrReplace']) {
      const original = Transform[method]
      Transform[method] = (e, data) => original(e, { ...data, rotation: data.rotation || { x: 0, y: 0, z: 0, w: 1 } })
    }
    let nextEntity = 512
    const systems = new Map()
    const engine = {
      RootEntity: 0, PlayerEntity: 1, CameraEntity: 2,
      addEntity() { return nextEntity++ },
      removeEntity(e) { for (const c of components) c.deleteFrom(e); return true },
      addSystem(fn, priority, name) { systems.set(name, fn) },
      removeSystem(name) { return systems.delete(name) },
      * getEntitiesWith(c) { for (const pair of c.values) yield pair },
    }
    const vec = (x = 0, y = 0, z = 0) => ({ x, y, z })
    const qi = () => ({ x: 0, y: 0, z: 0, w: 1 })
    const pose = (position = vec(), parent = undefined, scale = 1) => ({ position, rotation: qi(), scale: vec(scale, scale, scale), parent })
    Transform.create(0, pose())
    Transform.create(2, pose(vec(2, 3, -4)))
    const levelRoot = engine.addEntity()
    Transform.create(levelRoot, pose(vec(0, 0, 0)))
    const source = engine.addEntity()
    Transform.create(source, pose(vec(2, 3, 0), levelRoot, 0.85))
    const bodySrc = 'assets/models/d20-gold.glb', wireSrc = 'assets/models/d20-wire-gold.glb'
    GltfContainer.create(source, { src: bodySrc })
    const sourceWire = engine.addEntity()
    Transform.create(sourceWire, pose(vec(), source, 1.02))
    GltfContainer.create(sourceWire, { src: wireSrc })

    const visual = { exports: {} }
    const visualCode = ts.transpileModule(overlaySrc, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
    const mockRequire = (name) => {
      if (name === '@dcl/sdk/ecs') return {
        engine, Transform, GltfContainer, GltfNodeModifiers, VisibilityComponent, LightSource: TransitionLight, UiCanvasInformation,
        MaterialTransparencyMode: { MTM_OPAQUE: 0, MTM_ALPHA_BLEND: 2 },
      }
      if (name === '@dcl/sdk/math') return {
        Color3: { create: (r, g, b) => ({ r, g, b }), Black: () => ({ r: 0, g: 0, b: 0 }) },
        Color4: { create: (r, g, b, a) => ({ r, g, b, a }) },
      }
      if (name === '../level/d20Colors') {
        const cache = {}
        const load = (file) => {
          if (cache[file]) return cache[file]
          const mod = { exports: {} }
          cache[file] = mod.exports
          const code = ts.transpileModule(readSrc(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
          const req = (dep) => {
            if (dep.startsWith('.')) {
              const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), dep)) + '.ts'
              if (resolved === 'src/client/themeRipple.ts') return { beginThemeRipple() {} }
              return load(resolved)
            }
            return mockRequire(dep)
          }
          new Function('module', 'exports', 'require', 'console', code)(mod, mod.exports, req, { log() {}, error() {} })
          cache[file] = mod.exports
          return mod.exports
        }
        return load('src/level/d20Colors.ts')
      }
      if (name === '../level/d20TransitionState') return T
      throw new Error('Unexpected transition import: ' + name)
    }
    new Function('module', 'exports', 'require', 'console', visualCode)(visual, visual.exports, mockRequire, { log() {}, error() {} })
    const M = visual.exports

    function loadGlb(file) {
      const b = fs.readFileSync(path.join(__dirname, '..', file))
      const n = b.readUInt32LE(12)
      const j = JSON.parse(b.subarray(20, 20 + n).toString())
      const off = 28 + n
      const acc = (i) => {
        const a = j.accessors[i], v = j.bufferViews[a.bufferView]
        const count = a.type === 'VEC3' ? 3 : 1
        const size = a.componentType === 5123 ? 2 : a.componentType === 5121 ? 1 : 4
        const base = off + (v.byteOffset || 0) + (a.byteOffset || 0)
        const stride = v.byteStride || size * count
        return Array.from({ length: a.count }, (_, k) => {
          const r = Array.from({ length: count }, (_, q) => {
            const o = base + k * stride + q * size
            return a.componentType === 5126 ? b.readFloatLE(o) : a.componentType === 5125 ? b.readUInt32LE(o) : a.componentType === 5123 ? b.readUInt16LE(o) : b[o]
          })
          return count === 1 ? r[0] : r
        })
      }
      const pr = j.meshes[0].primitives[0]
      const vs = acc(pr.attributes.POSITION), ids = acc(pr.indices)
      const faces = []
      for (let i = 0; i < ids.length; i += 3) faces.push([vs[ids[i]], vs[ids[i + 1]], vs[ids[i + 2]]])
      return { j, vs, faces }
    }
    const transitionBodySrc = M.D20_TRANSITION_BODY_SRC, transitionWireSrc = M.D20_TRANSITION_WIRE_SRC
    const body = loadGlb(transitionBodySrc), wireModel = loadGlb(transitionWireSrc), shellModel = loadGlb(M.D20_TRANSITION_SHELL_SRC)
    const sub = (a, b) => a.map((x, i) => x - b[i])
    const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0)
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const transformPoint = (t, p) => {
      const a = p.map(x => x * t.scale.x), q = t.rotation || qi()
      const u = [q.x, q.y, q.z]
      const c1 = cross(u, a).map(x => 2 * x), c2 = cross(u, c1)
      return a.map((x, i) => x + q.w * c1[i] + c2[i] + [t.position.x, t.position.y, t.position.z][i])
    }
    function hit(f, ray) {
      const e1 = sub(f[1], f[0]), e2 = sub(f[2], f[0])
      const h = cross(ray, e2), det = dot(e1, h)
      if (Math.abs(det) < 1e-9) return false
      const s = f[0].map(x => -x), u = dot(s, h) / det
      if (u < -1e-6 || u > 1 + 1e-6) return false
      const q = cross(s, e1), v = dot(ray, q) / det
      if (v < -1e-6 || u + v > 1 + 1e-6) return false
      const dist = dot(e2, q) / det
      if (dist <= 0.3) return false
      // GLTF front faces are counter-clockwise; back faces must not count as cover.
      return dot(cross(e1, e2), ray) < 0
    }
    const clones = (src) => [...GltfContainer.values].filter(([e, g]) => g.src === src && e !== source && e !== sourceWire).map(([e]) => e)
    const alphaOf = (e) => {
      const m = GltfNodeModifiers.get(e).modifiers[0].material.material
      return m.$case === 'unlit' ? m.unlit.diffuseColor.a : m.pbr.albedoColor.a
    }
    function assertCover(opaque = true) {
      const bodies = clones(transitionBodySrc), wires = clones(transitionWireSrc), shells = clones(M.D20_TRANSITION_SHELL_SRC)
      assert.equal(bodies.length, 1)
      assert.equal(wires.length, 1)
      assert.equal(shells.length, 1)
      const t = Transform.get(bodies[0]), st = Transform.get(shells[0])
      assert.equal(t.parent, engine.CameraEntity, 'cover follows the camera, including through teleport')
      assert.equal(st.parent, engine.CameraEntity, 'backup shell follows the camera')
      assert.deepEqual(t.position, vec())
      assert.deepEqual(st.position, vec())
      assert.equal(VisibilityComponent.get(shells[0]).visible, true)
      for (const e of [bodies[0], wires[0], shells[0]]) {
        const vis = VisibilityComponent.getOrNull(e)
        assert.ok(!vis || vis.visible, 'no cover layer is hidden')
        if (opaque) assert.equal(alphaOf(e), 1, 'cover remains fully opaque')
      }
      assert.equal(Transform.get(wires[0]).parent, bodies[0])
      assert.equal(Transform.get(wires[0]).scale.x, 1.02)
      for (const model of [body, wireModel, shellModel]) assert.equal(model.j.materials[0].doubleSided, true)
      if (opaque) {
        for (const e of [bodies[0], wires[0]])
          assert.equal(GltfNodeModifiers.get(e).modifiers[0].material.material.pbr.transparencyMode, 0)
        assert.equal(GltfNodeModifiers.get(shells[0]).modifiers[0].material.material.$case, 'unlit')
      }
      const faces = body.faces.map(f => f.map(p => transformPoint(t, p)))
      const shellFaces = shellModel.faces.map(f => f.map(p => transformPoint(st, p)))
      for (const p of body.vs) {
        const q = transformPoint(t, p)
        assert.ok(Math.hypot(...q) > 0.3 && Math.hypot(...q) < M.D20_SHELL_RADIUS, 'body stays beyond near plane and inside backup shell')
      }
      for (const p of wireModel.vs) {
        const q = transformPoint(t, p.map(x => x * 1.02))
        assert.ok(Math.hypot(...q) > 0.3 && Math.hypot(...q) < M.D20_SHELL_RADIUS, 'wire stays beyond near plane and inside backup shell')
      }
      // Shell must cover every direction, including the view behind the camera.
      for (const ray of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],[1,1,1],[-1,-1,-1],[1,-1,1]]) {
        assert.ok(shellFaces.some(f => hit(f, ray)), 'backup shell covers direction ' + ray.join(','))
      }
      for (const aspect of [9 / 16, 16 / 9, 21 / 9, 32 / 9]) {
        for (let ix = -2; ix <= 2; ix++) for (let iy = -1; iy <= 1; iy++) {
          const ty = Math.tan(80 * Math.PI / 360)
          const ray = [ix / 2 * ty * aspect, iy * ty, 1]
          assert.ok(faces.some(f => hit(f, ray)), 'inward-facing d20 covers aspect ' + aspect)
        }
      }
    }
    let monitorCover = false, coveredFrames = 0, monitoredBody = null
    const tick = (dt) => {
      for (const fn of [...systems.values()]) fn(dt)
      if (monitorCover && ['covered', 'hold'].includes(M.d20Transition.phase)) {
        // Lightweight per-frame continuity check; full ray coverage is checked at key frames.
        const bodies = clones(transitionBodySrc), shells = clones(M.D20_TRANSITION_SHELL_SRC)
        assert.equal(bodies.length, 1)
        assert.equal(shells.length, 1)
        if (monitoredBody !== null) assert.equal(bodies[0], monitoredBody, 'same d20 remains through the swap')
        monitoredBody = bodies[0]
        for (const e of [...bodies, ...clones(transitionWireSrc), ...shells]) {
          assert.ok(Transform.getOrNull(e), 'cover entity survives teleport')
          assert.equal(alphaOf(e), 1, 'no uncovered frame during the swap')
        }
        assert.equal(Transform.get(bodies[0]).parent, engine.CameraEntity)
        assert.equal(Transform.get(shells[0]).parent, engine.CameraEntity)
        assert.equal(VisibilityComponent.get(shells[0]).visible, true)
        coveredFrames++
      }
    }
    assert.equal(systems.size, 0)

    let visualArrived = false, visualTeleports = 0
    const ready3d = () => visualArrived
    assert.ok(M.startD20Transition(source, 0.85, () => {
      assertCover()
      assert.ok(coveredFrames >= 2, 'cover is visible for at least two frames before teleport')
      visualTeleports++
      Transform.getMutable(levelRoot).position.y = -5000
      Transform.getMutable(2).position = vec(100, 40, 200)
      assertCover()
    }, ready3d))
    let cb = clones(transitionBodySrc)[0]
    assert.equal(Transform.get(cb).parent, engine.CameraEntity)
    assert.deepEqual(Transform.get(cb).position, vec(0, 0, 4))
    assert.equal(Transform.get(cb).scale.x, 0.85)
    assert.equal(alphaOf(cb), 1, 'expansion starts fully opaque')
    assert.equal(GltfNodeModifiers.get(cb).modifiers[0].material.material.pbr.transparencyMode, 0)
    assert.equal(VisibilityComponent.get(clones(M.D20_TRANSITION_SHELL_SRC)[0]).visible, false)
    assert.equal(VisibilityComponent.getOrNull(source), null)
    assert.equal(VisibilityComponent.getOrNull(sourceWire), null)
    tick(0.045)
    assert.equal(visualTeleports, 0)
    assert.ok(Transform.get(cb).scale.x > 0.85)
    assert.equal(alphaOf(cb), 1)
    monitorCover = true
    tick(0.135)
    assertCover()
    assert.equal(visualTeleports, 0)
    tick(0.016)
    assert.equal(visualTeleports, 0)
    tick(0.016)
    assert.equal(visualTeleports, 1)
    tick(0.1)
    assertCover()
    visualArrived = true
    for (let i = 0; i < 3; i++) tick(0.016)
    assert.equal(M.d20Transition.phase, 'shrink')
    monitorCover = false
    assert.equal(VisibilityComponent.getOrNull(source), null)
    assert.equal(VisibilityComponent.getOrNull(sourceWire), null)
    cb = clones(transitionBodySrc)[0]
    assert.equal(Transform.get(cb).parent, engine.RootEntity, 'detach at the start of shrinking')
    assert.deepEqual(Transform.get(cb).position, Transform.get(2).position, 'detaching does not jump')
    assert.equal(alphaOf(clones(M.D20_TRANSITION_SHELL_SRC)[0]), 1, 'shell remains while d20 fills the view')
    tick(0.13)
    const firstScale = Transform.get(cb).scale.x
    assert.ok(firstScale < M.D20_COVER_SCALE && firstScale > 0.85)
    tick(0.13)
    const secondScale = Transform.get(cb).scale.x
    assert.ok(secondScale < firstScale)
    assert.ok(M.D20_COVER_SCALE - firstScale > firstScale - secondScale, 'shrink starts fast and slows down')
    for (let i = 0; i < 19; i++) {
      tick(0.01)
      assert.ok(alphaOf(cb) >= 0.85 && alphaOf(cb) <= 1)
    }
    assert.equal(VisibilityComponent.get(clones(M.D20_TRANSITION_SHELL_SRC)[0]).visible, false, 'shell fades away after the d20 stops filling the view')
    tick(0.1)
    assert.equal(M.d20Transition.phase, 'idle')
    assert.equal(systems.size, 0)
    assert.equal(clones(transitionBodySrc).length + clones(transitionWireSrc).length + clones(M.D20_TRANSITION_SHELL_SRC).length, 0)
    assert.equal(TransitionLight.values.size, 0)
    assert.equal(Transform.get(source).scale.x, 0.85)

    // Timeout, cancellation and removal of the source all clear the cover and remove the system.
    Transform.getMutable(levelRoot).position.y = 0
    for (const mode of ['timeout', 'cancel', 'remove']) {
      assert.ok(M.startD20Transition(source, 0.85, () => {}, () => false))
      if (mode === 'timeout') {
        tick(T.D20_EXPAND_S); tick(0.016); tick(0.016); tick(T.D20_MAX_HOLD_S)
        assert.equal(M.d20Transition.phase, 'shrink')
        tick(T.D20_SHRINK_S)
      } else if (mode === 'cancel') M.d20Transition.cancel()
      else { assert.ok(M.isD20TransitionSource(source)); M.d20Transition.cancel() }
      assert.equal(M.d20Transition.phase, 'idle')
      assert.equal(systems.size, 0)
      assert.equal(clones(transitionBodySrc).length + clones(transitionWireSrc).length + clones(M.D20_TRANSITION_SHELL_SRC).length, 0)
      assert.equal(VisibilityComponent.getOrNull(source), null)
      assert.equal(VisibilityComponent.getOrNull(sourceWire), null)
    }

    console.log('[BowlPortalSmoke] d20 screen transition covers the swap and clears after arrival checks passed')
    // Every portal, its wire edges, light and transition clone use the destination act's colour.
    {
      const colors = mockRequire('../level/d20Colors')
      const math = mockRequire('@dcl/sdk/math')
      const LightSource = TransitionLight
      const slots = { A: {}, B: {}, C: {} }
      const extract = (from, to) => {
        const a = currentPortal.indexOf(from), b = currentPortal.indexOf(to, a + from.length)
        assert.ok(a >= 0 && b > a, 'extract ' + from)
        return currentPortal.slice(a, b).replace(/export function/g, 'function')
      }
      const code = extract('function setD20Lit(', 'function addFloor(') +
        extract('function showPeak(', '/** Register the peak portal.') +
        extract('export function setPortalBottomBowl(', 'function ensureSystem(') +
        '\nexport { showPeak, setD20Lit, setPortalBottomBowl }'
      const compiledColors = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
      const env = {
        engine, Transform, GltfContainer, GltfNodeModifiers, LightSource,
        Color3: math.Color3, Color4: math.Color4,
        Vector3: { create: vec, Zero: () => vec() },
        treasure: () => () => {},
        D20_SRC: bodySrc, D20_WIRE_SRC: wireSrc,
        PEDESTAL_TOP: 0.9, HOVER: 2.9, D20_SCALE: 0.85, LIGHT_ON: 200, LIGHT_RANGE: 12, PULSE_S: 0.7,
        slots, activeSlot: 'A', controller: { reset() {} },
        NEXT_PORTAL_SLOT: { A: 'B', B: 'C', C: 'A' },
        PREV_PORTAL_SLOT: { A: 'C', B: 'A', C: 'B' },
        d20LightColor: colors.d20LightColor, d20Material: colors.d20Material,
        removeD20() {}, preloadThemeAssets() {}, ensureSystem() {},
        console: { log() {} },
      }
      const pm = { exports: {} }
      new Function('module', 'exports', ...Object.keys(env), compiledColors)(pm, pm.exports, ...Object.values(env))
      const P = pm.exports
      const orange = [0.86, 0.45, 0.3], pink = [1, 45 / 255, 143 / 255], yellow = [1, 224 / 255, 0]
      const expected = [
        ['A', 'bottom', pink, 'B'], ['B', 'bottom', yellow, 'C'], ['C', 'bottom', orange, 'A'],
        ['B', 'top', orange, 'A'], ['C', 'top', pink, 'B'], ['A', 'top', yellow, 'C'],
      ]
      const checkColor = (actual, rgb, scale = 1) => {
        assert.ok(actual)
        for (const [i, k] of ['r', 'g', 'b'].entries())
          assert.ok(Math.abs(actual[k] - rgb[i] * scale) < 0.00001, k + ': ' + actual[k] + ' expected ' + rgb[i] * scale)
      }
      const pbr = (e) => GltfNodeModifiers.get(e).modifiers[0].material.material.pbr
      for (const [act, side, rgb, destination] of expected) {
        P.setPortalBottomBowl(0, 0, 0, act)
        slots[act].top = { x: 0, y: 0, z: 0 }
        P.showPeak(act)
        const d = side === 'top' ? slots[act].topD20 : slots[act].bottomD20
        assert.equal(d.destination, destination, act + ' ' + side)
        const children = [...Transform.values].filter(([, t]) => t.parent === d.orb).map(([e]) => e)
        const wire = children.find(e => GltfContainer.getOrNull(e)?.src === wireSrc)
        assert.notEqual(wire, undefined)
        assert.equal(GltfContainer.get(d.orb).src, bodySrc)
        P.setD20Lit(d, false)
        for (const e of [d.orb, wire]) {
          checkColor(pbr(e).albedoColor, rgb, 0.25)
          assert.equal(pbr(e).emissiveIntensity, 0)
        }
        assert.equal(LightSource.get(d.light).intensity, 0)
        P.setD20Lit(d, true)
        for (const e of [d.orb, wire]) {
          checkColor(pbr(e).albedoColor, rgb)
          checkColor(pbr(e).emissiveColor, rgb)
        }
        assert.equal(pbr(d.orb).albedoColor.a, 0.85)
        assert.equal(pbr(wire).albedoColor.a, 1)
        assert.equal(LightSource.get(d.light).intensity, 200)
        checkColor(LightSource.get(d.light).color, rgb)

        // Shrink into the arrival portal, whose colour is the reverse direction's destination.
        const arrivalAct = destination
        if (!slots[arrivalAct].bottomD20) P.setPortalBottomBowl(0, 0, 0, arrivalAct)
        slots[arrivalAct].top = { x: 0, y: 0, z: 0 }
        P.showPeak(arrivalAct)
        const arrival = side === 'bottom' ? slots[arrivalAct].topD20 : slots[arrivalAct].bottomD20
        P.setD20Lit(arrival, true)
        const arrivalDestination = side === 'bottom' ? act : arrival.destination
        assert.equal(arrival.destination, arrivalDestination)
        const endColor = colors.D20_ACT_COLORS[arrival.destination]
        const at = Transform.getMutable(arrival.orb)
        at.position = vec(100, 42, 204)
        at.rotation = { x: 0, y: Math.sin(0.3), z: 0, w: Math.cos(0.3) }
        at.scale = vec(0.91, 0.91, 0.91)
        Transform.getMutable(2).position = vec(100, 40, 200)
        Transform.getMutable(2).rotation = qi()

        const arrivalWires = [...Transform.values].filter(([, t]) => t.parent === arrival.orb)
          .map(([e]) => e).filter(e => GltfContainer.getOrNull(e))
        const before = new Set(GltfContainer.values.keys())
        let handover = null
        const originalRemove = engine.removeEntity
        engine.removeEntity = (e) => {
          if (handover === null && e === createdWire) {
            handover = {
              transform: structuredClone(Transform.get(createdBody)),
              body: structuredClone(pbr(createdBody)),
              wire: structuredClone(pbr(createdWire)),
              light: structuredClone(LightSource.get(cloneLight)),
            }
          }
          if (e === createdWire || e === createdBody) {
            assert.equal(VisibilityComponent.getOrNull(arrival.orb), null, 'real arrival d20 is restored before removing clone')
            for (const w of arrivalWires) assert.equal(VisibilityComponent.getOrNull(w), null)
          }
          return originalRemove(e)
        }
        assert.ok(M.startD20Transition(d.orb, 0.85, () => {}, () => true, d.destination, () => ({
          entity: arrival.orb, light: arrival.light, destination: arrival.destination, lit: true,
          position: { ...Transform.get(arrival.orb).position },
        })))
        const created = [...GltfContainer.values.keys()].filter(e => !before.has(e))
        assert.equal(created.length, 3)
        const createdBody = created.find(e => GltfContainer.get(e).src === transitionBodySrc)
        const createdWire = created.find(e => GltfContainer.get(e).src === transitionWireSrc)
        const createdShell = created.find(e => GltfContainer.get(e).src === M.D20_TRANSITION_SHELL_SRC)
        let cloneLight = null
        const verifyClone = () => {
          for (const e of created) {
            const m = GltfNodeModifiers.get(e).modifiers[0].material.material
            if (m.$case === 'unlit') checkColor(m.unlit.diffuseColor, rgb)
            else {
              checkColor(pbr(e).albedoColor, rgb)
              checkColor(pbr(e).emissiveColor, rgb)
            }
          }
        }
        verifyClone()
        tick(T.D20_EXPAND_S); verifyClone()
        tick(0.016); verifyClone()
        tick(0.016); verifyClone()
        tick(0.016); tick(0.016); tick(0.016)
        assert.equal(M.d20Transition.phase, 'shrink')
        verifyClone()
        assert.equal(VisibilityComponent.get(arrival.orb).visible, false)
        for (const w of arrivalWires) assert.equal(VisibilityComponent.get(w).visible, false)
        cloneLight = [...Transform.values].find(([e, t]) => t.parent === createdBody && LightSource.getOrNull(e))[0]
        assert.equal(LightSource.get(arrival.light).active, false)
        assert.equal(alphaOf(createdShell), 1)

        tick(T.D20_SHRINK_S * 0.25)
        const amount = 1 - Math.pow(1 - 0.25, 3)
        const middle = rgb.map((x, i) => x + (endColor[i] - x) * amount)
        for (const e of [createdBody, createdWire]) {
          checkColor(pbr(e).albedoColor, middle)
          checkColor(pbr(e).emissiveColor, middle)
        }
        checkColor(LightSource.get(cloneLight).color, middle)
        checkColor(GltfNodeModifiers.get(createdShell).modifiers[0].material.material.unlit.diffuseColor, middle)
        assert.ok(alphaOf(createdBody) < 1 && alphaOf(createdBody) > 0.85)
        assert.equal(VisibilityComponent.get(arrival.orb).visible, false)

        // The arrival d20 keeps spinning and bobbing; the clone must follow its latest pose.
        tick(T.D20_SHRINK_S * 0.5)
        const moved = Transform.getMutable(arrival.orb)
        moved.position = vec(100, 42.05, 204)
        moved.rotation = { x: 0, y: Math.sin(0.5), z: 0, w: Math.cos(0.5) }
        moved.scale = vec(0.88, 0.88, 0.88)
        tick(T.D20_SHRINK_S * 0.25)
        engine.removeEntity = originalRemove
        assert.equal(M.d20Transition.phase, 'idle')
        assert.ok(handover, 'record final clone pose at handoff')
        assert.equal(handover.transform.parent, engine.RootEntity)
        assert.deepEqual(handover.transform.position, moved.position)
        assert.deepEqual(handover.transform.rotation, moved.rotation)
        assert.deepEqual(handover.transform.scale, moved.scale)
        checkColor(handover.body.albedoColor, endColor)
        checkColor(handover.wire.albedoColor, endColor)
        checkColor(handover.light.color, endColor)
        assert.equal(handover.body.albedoColor.a, 0.85)
        assert.equal(handover.wire.albedoColor.a, 1)
        for (const e of created) assert.equal(Transform.getOrNull(e), null)
        assert.equal(LightSource.getOrNull(cloneLight), null)
        assert.equal(VisibilityComponent.getOrNull(arrival.orb), null)
        assert.notEqual(LightSource.get(arrival.light).active, false)
        checkColor(LightSource.get(arrival.light).color, endColor)
        checkColor(pbr(d.orb).albedoColor, rgb)

        // Cancelling during the shrink must also restore the arrival portal.
        assert.ok(M.startD20Transition(d.orb, 0.85, () => {}, () => true, d.destination, () => ({
          entity: arrival.orb, light: arrival.light, destination: arrival.destination, lit: true,
          position: { ...Transform.get(arrival.orb).position },
        })))
        tick(T.D20_EXPAND_S); tick(0.016); tick(0.016)
        tick(0.016); tick(0.016); tick(0.016)
        assert.equal(VisibilityComponent.get(arrival.orb).visible, false)
        assert.ok(M.isD20TransitionSource(arrival.orb))
        M.d20Transition.cancel()
        assert.equal(VisibilityComponent.getOrNull(arrival.orb), null)
        assert.notEqual(LightSource.get(arrival.light).active, false)
        assert.equal(systems.size, 0)
      }
      assert.ok(currentPortal.includes('srcD20 ? srcD20.destination : (fromTop ? PREV_PORTAL_SLOT[activeSlot] : NEXT_PORTAL_SLOT[activeSlot])'))
      assert.ok(currentPortal.includes("const arrival = landAt === 'top' ? slots[nextId].topD20 : slots[nextId].bottomD20"))
      assert.ok(readSrc('src/level/winGate.ts').includes('function whiteBeaconMat'))
      assert.ok(readSrc('src/level/winGate.ts').includes('albedoColor: Color4.create(1, 1, 1, a)'))
      console.log('[BowlPortalSmoke] six portal destination colours, shrinking handoff, dim state and lights checks passed')
    }
  }

  console.log('[BowlPortalSmoke] delayed arrival, re-arm, respawn, timeout and finish checks passed')
  console.log('[BowlPortalSmoke] ToggleState A->B->A, state preservation, symmetric B.bottom->A.peak, and no down-block checks passed')
}
