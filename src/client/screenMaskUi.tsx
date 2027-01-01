/**
 * screenMaskUi.tsx — Pixelwars-style sliding screen mask for resets (Luke, Dec 17: "do a screen mask that slides on
 * with the reset ui at completion like we have in pixel wars", "we are covering the glitch now with the end mask").
 *
 * Reference (read-only): dcl-pixelwars src/shared/roundCurtain.ts + src/client/roundCurtainUi.tsx. Same feel:
 * a full-screen solid panel slides DOWN from the top (smoothstep, 0.45 s), holds opaque, then slides back UP (0.4 s).
 * The panel is oversized by MASK_BLEED (4000 px) on every side so no edge shows on ultrawide, 16:9 or phones.
 *
 * Labyrinthia adaptation:
 * - Apply the chosen seed action only after the screen is covered.
 * - While sliding down, the win popup / reset panel stays drawn on top of the mask (like Pixelwars's round summary
 *   riding the curtain), then is closed by the reset once the mask is fully down.
 * - Hold: at least MASK_COVER_MIN_S, and until the new level is built AND the player has been teleported to the
 *   Layer 1 spawn AND has stood there settled for MASK_SETTLE_S; capped at MASK_READY_CAP_S.
 * - Fill: Labyrinthia's dark slate HUD colour (Pixelwars uses the winning team's colour).
 * - While the mask is active it blocks pointer input, and new reset requests are ignored (no double reset).
 * - While the mask is fully down (hold phase), a flat-white spinning hourglass (Luke, Dec 17) is centred on screen:
 *   assets/images/hourglass-spin.png (the hourglass from the DUCK spinner atlas atlas-spinners-01.png), 512x512, 4x4 grid of 16 frames, each frame turned 11.25 deg (0 -> 180 deg, which
 *   loops seamlessly because an hourglass looks the same upside down). It fades in over HG_FADE_S once the mask is down
 *   and is hidden as soon as the mask starts sliding back up.
 *
 * Initial load (Luke, Dec 17: "on initial load you see a flash of spawn which i dont like", "i want a fade in into the
 * level"): on a fresh join the player appears at the scene.json spawn point (the old base spawn, y 31.5) while the
 * level generates, builds and its GLBs load, and is only then teleported to the Layer 1 spawn. Nothing covered that,
 * so it flashed into view. Now the mask has two extra phases at the very start:
 * - 'intro': the panel is already fully covering and opaque (alpha 1) from the first UI frame; the hourglass spins.
 *   Held until the first level is built AND the initial Layer 1 spawn teleport has fired AND the player's height has
 *   stayed steady for MASK_SETTLE_S, and at least INTRO_MIN_S since the first UI frame; capped at INTRO_CAP_S.
 * - 'introFade': the hourglass and the panel fade out together (alpha 1 -> 0, smoothstep, INTRO_FADE_S).
 * - A reset requested during the intro hands off to the reset mask: the panel is (or turns) fully opaque where it is,
 *   the reset runs straight away under it, and after the usual hold it lifts with the normal slide-up.
 */
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { engine, Transform, UiCanvasInformation } from '@dcl/sdk/ecs'
import { isMobile } from '@dcl/sdk/platform'
import { restartCurrentSeed, rerollSeed, returnToDaily } from '../level/daily'
import { info } from '../level/state'
import { confirmWinReset } from '../level/winGate'
import { getSpawnTeleportSerial, ensureSpawnForMaskFailsafe } from '../level/session'
import { closeResetConfirm } from './resetConfirmUi'

export const MASK_DOWN_S = 0.45
export const MASK_UP_S = 0.4
/** Hold after the mask is down: at least this long. */
export const MASK_COVER_MIN_S = 2
/** Longest the opaque hold may last if the rebuild / spawn teleport never reports ready. */
export const MASK_READY_CAP_S = 15
/** Seconds the player must stand settled at the Layer 1 spawn before the mask lifts. */
export const MASK_SETTLE_S = 0.5
/** Virtual px the mask extends past every edge of the HUD root (phone safe areas, ultrawide). */
export const MASK_BLEED = 4000

/** Initial load: shortest opaque hold, counted from the first UI frame. */
export const INTRO_MIN_S = 1.0
/** Initial load: longest opaque hold if the level / spawn never reports ready. */
export const INTRO_CAP_S = 10
/** Initial load: fade of the mask from opaque to clear. */
export const INTRO_FADE_S = 0.7
/** Hard cap, in accumulated system dt, after which the initial-load mask is hidden no matter what.
 *  Independent of Date.now(), the spawn teleport serial and the player's height. */
export const MASK_FAILSAFE_S = 9
/** Initial-load fade: pointer blocking is released once the mask is this transparent. */
const INTRO_UNBLOCK_ALPHA = 0.1

const HG_SRC = 'assets/images/hourglass-spin.png'
const HG_FRAMES = 16
const HG_GRID = 4
/** Seconds for one half-turn (180 deg, 16 frames) = ~17.8 fps; a full visual turn takes twice this. */
const HG_HALF_TURN_S = 0.9
const HG_FADE_S = 0.15
const HG_SIZE = 72
const HG_SIZE_MOBILE = 88

/** UV quad for hourglass frame i: [u0, vBot, u0, vTop, u1, vTop, u1, vBot] (bottom-left, clockwise, Y-up), as in Flagtag atlasUvs. */
function hourglassUvs(i: number): number[] {
  const col = i % HG_GRID
  const row = Math.floor(i / HG_GRID)
  const u0 = col / HG_GRID
  const u1 = (col + 1) / HG_GRID
  const vTop = 1 - row / HG_GRID
  const vBot = 1 - (row + 1) / HG_GRID
  return [u0, vBot, u0, vTop, u1, vTop, u1, vBot]
}

const MASK_RGB = { r: 0.08, g: 0.08, b: 0.10 } // Labyrinthia HUD dark slate
const MASK_COLOR = Color4.create(MASK_RGB.r, MASK_RGB.g, MASK_RGB.b, 1)

type Phase = 'intro' | 'introFade' | 'idle' | 'down' | 'cover' | 'up'
export type MaskResetSource = 'win' | 'reset' | 'reroll' | 'daily' | 'key'

// Starts covered: the first UI frame of a fresh load is already fully masked.
let phase: Phase = 'intro'
let phaseAt = 0
let source: MaskResetSource = 'reset'
let resetDone = false
/** Initial load: spawn teleports counted so far (0 until the first Layer 1 teleport). */
let spawnSerialAtReset = 0
let teleportedAt = 0
let settleAnchorY: number | null = null
let settleSince = 0
let systemAdded = false
/** Time of the first rendered UI frame (intro hold / min hold / cap are counted from here). */
let firstFrameAt = 0
/** Hourglass spin clock start. */
let hgStartAt = 0
/** Accumulated engine dt since the mask system was installed (failsafe clock). */
let maskDtClock = 0
let failsafeDone = false
let shownLogged = false
/** Once the initial-load mask has been hidden, it stays hidden (display none) instead of being unmounted,
 *  so hiding does not depend on the renderer dropping a removed UI entity. */
let introDismissed = false

function ease(lin: number): number {
  const x = Math.max(0, Math.min(1, lin))
  return x * x * (3 - 2 * x)
}

function canvasSize(): { w: number; h: number } {
  const c = UiCanvasInformation.getOrNull(engine.RootEntity)
  if (!c || c.width <= 0) return { w: 1280, h: 720 }
  const dpr = c.devicePixelRatio > 0 ? c.devicePixelRatio : 1
  return { w: c.width / dpr, h: c.height / dpr }
}

function isIntro(): boolean { return phase === 'intro' || phase === 'introFade' }

/** 0 = fully off (above the screen), 1 = fully covering. */
export function maskDrop(now = Date.now()): number {
  if (phase === 'idle') return 0
  if (phase === 'cover' || isIntro()) return 1
  if (phase === 'down') return ease((now - phaseAt) / 1000 / MASK_DOWN_S)
  return 1 - ease((now - phaseAt) / 1000 / MASK_UP_S)
}

/** Opacity of the mask panel: 1 except during the initial-load fade. */
export function maskAlpha(now = Date.now()): number {
  if (phase !== 'introFade') return 1
  return 1 - ease((now - phaseAt) / 1000 / INTRO_FADE_S)
}

export function isScreenMaskActive(): boolean { return phase !== 'idle' }

/** The win popup was closed by nothing yet while the mask slides down: keep showing it on top of the mask. */
export function maskKeepsWinVisible(): boolean { return phase === 'down' && source === 'win' }
/** Same for the die's reset confirmation panel. */
export function maskKeepsResetConfirmVisible(): boolean { return phase === 'down' && (source === 'reset' || source === 'reroll' || source === 'daily') }

function resetUnderCover(src: MaskResetSource, now: number, why: string): void {
  phase = 'cover'
  phaseAt = now
  source = src
  resetDone = false
  teleportedAt = 0
  settleAnchorY = null
  console.log('[ScreenMask] reset requested from ' + src + ' ' + why + ': resetting under the mask')
  runReset()
}

/**
 * Ask for a masked reset. Ignored while a reset transition is already running.
 * The actual reset runs once the mask is fully down.
 */
export function requestMaskedReset(src: MaskResetSource): void {
  const now = Date.now()
  // Initial load: the panel already covers the screen (fully, or partly faded). Turn it fully opaque in place, reset
  // under it, then hold and slide up as usual.
  if (phase === 'intro') { resetUnderCover(src, now, 'during the initial-load cover'); return }
  if (phase === 'introFade') { resetUnderCover(src, now, 'during the initial-load fade'); return }
  if (phase !== 'idle') return
  source = src
  phase = 'down'
  phaseAt = now
  resetDone = false
  teleportedAt = 0
  settleAnchorY = null
  console.log('[ScreenMask] reset requested from ' + src + ': sliding mask down')
}

function runReset(): void {
  spawnSerialAtReset = getSpawnTeleportSerial()
  resetDone = true
  closeResetConfirm()
  if (source === 'win') confirmWinReset()
  else if (source === 'reroll') rerollSeed()
  else if (source === 'daily') returnToDaily()
  else restartCurrentSeed()
  console.log('[ScreenMask] mask down: reset started')
}

/** Which intro ready checks are still unmet, for the console. */
function introMissingFlags(now: number): string {
  const missing: string[] = []
  if (getSpawnTeleportSerial() === spawnSerialAtReset) missing.push('spawnTeleportSerial unchanged (Layer 1 spawn teleport has not fired)')
  if (info.status !== 'built') missing.push('level status=' + info.status + ' (not built)')
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (!t) missing.push('player Transform missing')
  else if (settleAnchorY === null) missing.push('player height not settled yet')
  else if (Math.abs(t.position.y - settleAnchorY) > 0.15) missing.push('player height still changing')
  else if ((now - settleSince) / 1000 < MASK_SETTLE_S) missing.push('player height steady for under ' + MASK_SETTLE_S + ' s')
  return missing.length ? missing.join('; ') : 'none'
}

function playerSettled(now: number): boolean {
  if (getSpawnTeleportSerial() === spawnSerialAtReset) return false
  if (info.status !== 'built') return false
  if (teleportedAt === 0) { teleportedAt = now; settleAnchorY = null; settleSince = now }
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (!t) return false
  const y = t.position.y
  // Settled = height steady (not falling) for MASK_SETTLE_S.
  if (settleAnchorY === null || Math.abs(y - settleAnchorY) > 0.15) {
    settleAnchorY = y
    settleSince = now
    return false
  }
  return (now - settleSince) / 1000 >= MASK_SETTLE_S
}

function introSystem(now: number): void {
  if (firstFrameAt === 0) {
    // Clock starts at the first UI frame, so loading time before anything is drawn does not eat the hold.
    firstFrameAt = now
    hgStartAt = now
    if (phase === 'intro') phaseAt = now
  }
  if (phase !== 'intro') return
  const elapsed = (now - firstFrameAt) / 1000
  const ready = playerSettled(now)
  if ((ready && elapsed >= INTRO_MIN_S) || elapsed >= INTRO_CAP_S) {
    if (!ready) console.log('[ScreenMask] initial-load cap reached before the spawn settled; fading in anyway; missing: ' + introMissingFlags(now))
    phase = 'introFade'
    phaseAt = now
    console.log('[ScreenMask] initial load settled: fading in after ' + elapsed.toFixed(2) + ' s covered')
  }
}

function maskSystem(): void {
  const now = Date.now()
  if (isIntro()) { introSystem(now); return }
  if (phase === 'idle') return
  const elapsed = (now - phaseAt) / 1000
  if (phase === 'down') {
    if (elapsed >= MASK_DOWN_S) {
      phase = 'cover'
      phaseAt = now
      runReset()
    }
    return
  }
  if (phase === 'cover') {
    const ready = resetDone && playerSettled(now)
    if ((ready && elapsed >= MASK_COVER_MIN_S) || elapsed >= MASK_READY_CAP_S) {
      if (!ready) console.log('[ScreenMask] hold cap reached before the spawn settled; lifting anyway')
      phase = 'up'
      phaseAt = now
      console.log('[ScreenMask] lifting after ' + elapsed.toFixed(2) + ' s covered')
    }
    return
  }
  if (phase === 'up' && elapsed >= MASK_UP_S) {
    phase = 'idle'
    phaseAt = 0
  }
}

export function initScreenMask(): void {
  if (systemAdded) return
  systemAdded = true
  engine.addSystem(maskSystem, 6, 'screen-mask')
  engine.addSystem(introFadeSystem, 6, 'screen-mask-intro-fade')
  engine.addSystem(maskFailsafeSystem, 7, 'screen-mask-failsafe')
}

/**
 * Failsafe for the initial-load mask. Counts engine dt (not Date.now, not promises).
 * If the intro cover or its fade is still up after MASK_FAILSAFE_S, hide it and, when safe,
 * put the player on the Layer 1 spawn. Does nothing once the intro has ended normally,
 * and does not touch reset masks.
 */
function maskFailsafeSystem(dt: number): void {
  maskDtClock += Math.max(0, Math.min(dt, 1))
  if (!shownLogged) {
    shownLogged = true
    console.log('[ScreenMask] shown reason=initial-load phase=' + phase)
  }
  if (failsafeDone) return
  if (phase !== 'intro' && phase !== 'introFade') {
    // Intro already finished (normal fade, or a reset took over the mask).
    failsafeDone = true
    return
  }
  if (maskDtClock < MASK_FAILSAFE_S) return
  failsafeDone = true
  const missing = introMissingFlags(Date.now())
  let spawnNote = 'spawn check skipped'
  try {
    spawnNote = ensureSpawnForMaskFailsafe()
  } catch (e) {
    spawnNote = 'spawn check failed: ' + String(e)
  }
  phase = 'idle'
  phaseAt = 0
  introDismissed = true
  console.log('[ScreenMask] hidden reason=failsafe after ' + maskDtClock.toFixed(2) + ' s of scene dt; missing: ' + missing + '; ' + spawnNote)
}

/** Ends the initial-load fade (separate so the reset phases above are untouched). */
function introFadeSystem(): void {
  if (phase !== 'introFade') return
  if ((Date.now() - phaseAt) / 1000 >= INTRO_FADE_S) {
    phase = 'idle'
    phaseAt = 0
    introDismissed = true
    console.log('[ScreenMask] hidden reason=initial-load fade done')
  }
}

export function ScreenMask() {
  const now = Date.now()
  if (firstFrameAt === 0 && isIntro()) { firstFrameAt = now; hgStartAt = now; if (phase === 'intro') phaseAt = now }
  const drop = maskDrop(now)
  if (drop <= 0) {
    // Unmount completely so no full-screen UiEntity sits above TopBar / AbilityHotbar in Bevy's scene_ui tree.
    return null
  }
  const alpha = maskAlpha(now)
  const cv = canvasSize()
  const top = (drop - 1) * (cv.h + MASK_BLEED) - MASK_BLEED
  const blocks = !(phase === 'introFade' && alpha <= INTRO_UNBLOCK_ALPHA)
  const pf = blocks ? 'block' : 'none'
  const showHg = phase === 'cover' || phase === 'intro' || phase === 'introFade'
  return (
    <UiEntity
      uiTransform={{
        width: '100%',
        height: '100%',
        positionType: 'absolute',
        position: { top: 0, left: 0 },
        pointerFilter: pf,
        overflow: 'visible',
      }}
    >
      <UiEntity
        uiTransform={{
          positionType: 'absolute',
          position: { top, left: -MASK_BLEED },
          width: cv.w + MASK_BLEED * 2,
          height: cv.h + MASK_BLEED * 2,
          pointerFilter: pf,
        }}
        uiBackground={{ color: alpha >= 1 ? MASK_COLOR : Color4.create(MASK_RGB.r, MASK_RGB.g, MASK_RGB.b, alpha) }}
      />
      {showHg ? <Hourglass alpha={alpha} instant={phase === 'intro' || phase === 'introFade'} /> : null}
    </UiEntity>
  )
}

/** Flat-white spinning hourglass (DUCK spinner-atlas hourglass), centred on screen, only while the mask is fully down.
 *  Lives in its own viewport-sized (100% x 100%) flex container that centres it, so it is dead centre on ultrawide,
 *  16:9 and mobile without depending on canvas pixel measurements.
 *  Initial load: shown from the first frame (instant), and faded with the mask (alpha). */
function Hourglass({ alpha = 1, instant = false }: { alpha?: number; instant?: boolean }) {
  const now = Date.now()
  const start = instant ? (hgStartAt || firstFrameAt || now) : phaseAt
  const t = (now - start) / 1000
  const frame = Math.floor(Math.max(0, t) / (HG_HALF_TURN_S / HG_FRAMES)) % HG_FRAMES
  const fadeIn = instant ? 1 : Math.max(0, Math.min(1, t / HG_FADE_S))
  const opacity = fadeIn * alpha
  const size = isMobile() ? HG_SIZE_MOBILE : HG_SIZE
  return (
    <UiEntity
      uiTransform={{
        positionType: 'absolute',
        position: { top: 0, left: 0 },
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        pointerFilter: 'none',
      }}
    >
      <UiEntity
        uiTransform={{ width: size, height: size, pointerFilter: 'none', opacity }}
        uiBackground={{
          textureMode: 'stretch',
          texture: { src: HG_SRC, wrapMode: 'clamp' },
          uvs: hourglassUvs(frame),
          color: Color4.White(),
        }}
      />
    </UiEntity>
  )
}
