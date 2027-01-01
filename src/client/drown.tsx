/**
 * drown.ts - drowning meter + death/respawn for swimming. Ported from Flagtag src/systems/waterSystem.ts (read-only reference).
 *
 * Flagtag: air 5 s, drains while the shoulders (feet + 1.3 m) are under the surface; out of the water the bar stays as is for
 * 5 s (RECHARGE_DELAY), then refills over 5 s. At 0 air: "You Drowned!", 1.5 s fade to black, teleport to spawn 1.5 s in,
 * 10 s total black/countdown, 0.8 s fade back, 2 s cooldown. Bar: bottom-centre, 160x10 px, blue, red under 25 %.
 *
 * Labyrinthia: the player always swims at the surface (shoulders in the water), so air drains while swimState.swimming is true
 * and the out-of-water rules apply when not swimming. Death is kept short (deathS, default 3 s) instead of Flagtag's 10 s.
 * Respawn uses the normal spawn teleport (session.ts teleportPlayerToSpawn). No level or generation restart.
 * Tuning: CONFIG.drown in src/config.ts. Hooked in from swim.ts (setupDrown()).
 */
import { engine, Entity, Transform, InputModifier, AudioSource, AssetLoad } from '@dcl/sdk/ecs'
import { triggerEmote, stopEmote } from '~system/RestrictedActions'
import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { isMobile } from '@dcl/sdk/platform'
import { CONFIG } from '../config'
import { UI_FONT_BOLD } from '../shared/uiFonts'
import { swimState } from './swim'

const D = CONFIG.drown
const BLUE = Color4.create(0.2, 0.5, 1.0, 0.95)
const RED = Color4.create(1, 0.3, 0.3, 0.95)

export const drownState = {
  /** 0..1 air left */
  fraction: 1,
  barVisible: false,
  /** seconds left of the death sequence, 0 when alive */
  deathLeft: 0,
  /** 0..1 sink progress before respawn teleport (drives swim floor drop while drowning). */
  sinkProgress: 0,
}

let air = 1 // fraction
let outOfWater = 99
let cooldown = 0
const LAYDOWN_EMOTE_URN = 'urn:decentraland:matic:collections-v2:0x7bdc37ff3e8dca2d69f01a3dc34f3ad82e2e1870:0'
let teleported = false
let emoteWaitFrames = 0
let emoteSent = false
let inputLocked = false
let built = false

/** Luke's drown clip (Dec 27): 0.96 s, peak -11.6 dBFS. Global one-shot on a camera-parented AudioSource (like uiSounds.ts),
 *  so it plays at full volume and is not cut off by the respawn teleport. */
const DROWN_SOUND_SRC = 'assets/sounds/drown.wav'
const DROWN_SOUND_VOLUME = 1
let drownSoundEnt: Entity = 0 as Entity

function initDrownSound(): void {
  if (drownSoundEnt) return
  AssetLoad.create(engine.addEntity(), { assets: [DROWN_SOUND_SRC] })
  drownSoundEnt = engine.addEntity()
  Transform.create(drownSoundEnt, { parent: engine.CameraEntity })
  AudioSource.create(drownSoundEnt, { audioClipUrl: DROWN_SOUND_SRC, playing: false, loop: false, volume: DROWN_SOUND_VOLUME, global: true })
}

/** Plays once per drown: called only from die(), which runs once when air reaches 0. */
function playDrownSound(): void {
  initDrownSound()
  const a = AudioSource.getMutableOrNull(drownSoundEnt)
  if (a) { a.playing = false; a.currentTime = 0 }
  AudioSource.createOrReplace(drownSoundEnt, { audioClipUrl: DROWN_SOUND_SRC, playing: true, loop: false, volume: DROWN_SOUND_VOLUME, global: true, currentTime: 0 })
}

function setInputLocked(lock: boolean): void {
  if (lock === inputLocked) return
  try {
    if (lock) InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
    else if (InputModifier.getOrNull(engine.PlayerEntity)?.mode?.standard?.disableAll) InputModifier.deleteFrom(engine.PlayerEntity)
    inputLocked = lock
  } catch (err) { console.log('[Drown] input lock failed:', err) }
}

async function respawn(): Promise<void> {
  try {
    const { teleportPlayerToSpawn } = await import('../level/session')
    teleportPlayerToSpawn()
    console.log('[Drown] respawned at the normal spawn')
  } catch (err) { console.log('[Drown] respawn failed:', err) }
}

function die(): void {
  // Drop the key orb before the respawn teleport so it is not carried back to spawn (Luke, Dec 17).
  void import('../level/keyOrb').then(m => m.dropKeyOnDrown()).catch(err => console.log('[Drown] orb drop failed:', err))
  drownState.deathLeft = D.deathS
  drownState.sinkProgress = 0
  teleported = false
  emoteWaitFrames = 2
  emoteSent = false
  drownState.barVisible = false
  setInputLocked(true)
  stopEmote({}).catch(() => {})
  playDrownSound()
  console.log('[Drown] drowned')
}

export function setupDrown(): void {
  if (built || !D.enabled) return
  built = true
  initDrownSound()
  engine.addSystem((dt: number) => {
    if (!Transform.has(engine.PlayerEntity)) return

    // Death sequence: fade to black, teleport while black, fade back.
    if (drownState.deathLeft > 0) {
      if (!emoteSent) {
        if (emoteWaitFrames > 0) emoteWaitFrames--
        else {
          emoteSent = true
          void triggerEmote({ predefinedEmote: LAYDOWN_EMOTE_URN }).catch(err => console.log('[Drown] laydown emote failed:', err))
        }
      }
      drownState.deathLeft = Math.max(0, drownState.deathLeft - dt)
      const elapsed = D.deathS - drownState.deathLeft
      const teleportAt = D.deathS - D.fadeInS
      drownState.sinkProgress = teleported ? 0 : Math.min(1, elapsed / Math.max(0.1, D.fadeInS))
      if (!teleported && drownState.deathLeft <= teleportAt) { teleported = true; drownState.sinkProgress = 0; void respawn() }
      if (drownState.deathLeft <= 0) {
        setInputLocked(false)
        drownState.sinkProgress = 0
        air = 1
        cooldown = D.cooldownS
        outOfWater = 99
        drownState.fraction = 1
      }
      return
    }

    if (cooldown > 0) { cooldown -= dt; return }

    if (swimState.swimming) {
      outOfWater = 0
      air = Math.max(0, air - dt / D.airS)
      drownState.barVisible = true
      if (air <= 0) die()
    } else {
      outOfWater += dt
      if (air < 1) {
        if (outOfWater >= D.rechargeDelayS) {
          air = Math.min(1, air + dt / D.rechargeS)
          drownState.barVisible = air < 1
        } else {
          drownState.barVisible = true
        }
      }
    }
    drownState.fraction = air
  }, 7, 'drown')
}

/** 0..1 black overlay opacity during the death sequence (Flagtag timing: fade in, hold, fade out). */
export function getDrownFadeOpacity(): number {
  const left = drownState.deathLeft
  if (left <= 0) return 0
  const elapsed = D.deathS - left
  if (elapsed < D.fadeInS) return elapsed / D.fadeInS
  if (left < D.fadeOutS) return left / D.fadeOutS
  return 1
}

/** Bottom-centre air bar, Flagtag ProgressBar look (160x10 px desktop, 280x18 mobile), above the ability hotbar. */
export function DrownBar() {
  if (!D.enabled || !drownState.barVisible) return null
  const mobile = isMobile()
  const w = mobile ? 280 : 160, h = mobile ? 18 : 10, border = mobile ? 3 : 2
  const outerW = w + border * 2, outerH = h + border * 2
  const f = drownState.fraction
  return (
    <UiEntity
      uiTransform={{
        positionType: 'absolute', position: { bottom: mobile ? 130 : 118, left: '50%' },
        width: outerW, height: outerH, margin: { left: -outerW / 2 },
        borderRadius: outerH / 2, padding: border, pointerFilter: 'none',
      }}
      uiBackground={{ color: Color4.create(0.05, 0.05, 0.07, 0.7) }}
    >
      <UiEntity
        uiTransform={{ width: ((Math.max(0, Math.min(1, f)) * 100) + '%') as any, height: '100%', borderRadius: h / 2, pointerFilter: 'none' }}
        uiBackground={{ color: f < 0.25 ? RED : BLUE }}
      />
    </UiEntity>
  )
}

/** Full-screen black fade with "You Drowned!" while dead (Flagtag DeathOverlay, without the coin penalty / countdown). */
export function DrownDeathOverlay() {
  if (!D.enabled || drownState.deathLeft <= 0) return null
  const mobile = isMobile()
  const showText = drownState.deathLeft >= D.fadeOutS
  return (
    <UiEntity
      uiTransform={{
        positionType: 'absolute', position: { top: '-10%', left: '-10%' }, width: '120%', height: '120%',
        flexDirection: 'column', justifyContent: 'center', alignItems: 'center', pointerFilter: 'none',
      }}
      uiBackground={{ color: Color4.create(0, 0, 0, getDrownFadeOpacity()) }}
    >
      {showText && <Label value="You Drowned!" fontSize={mobile ? 72 : 42} color={RED} {...UI_FONT_BOLD} />}
    </UiEntity>
  )
}
