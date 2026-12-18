/**
 * audio.ts — UI click + dash takes (ported from Pixelwars client/audio.ts, music / countdown / combat sounds dropped).
 * Each sound owns a camera-parented AudioSource so a press only restarts it.
 */
import { engine, Entity, Transform, AudioSource, AssetLoad } from '@dcl/sdk/ecs'
import { CONFIG } from '../config'
import { initUiSounds, playUiClick as playUiClickSound } from './uiSounds'

const CLICK_SRC = 'assets/sounds/click.wav'
/** Roll sound: Flagtag's swoosh (copied from its assets/sounds). */
const ROLL_SRC = 'assets/sounds/roll_swoosh.mp3'
/** Luke's dash takes (WAV, trimmed lead-in). */
export const LUNGE_SRCS = [1, 2, 3, 4, 5, 6].map(n => `assets/sounds/lunge_0${n}.wav`)
let clickEnt: Entity = 0 as Entity
let rollEnt: Entity = 0 as Entity
let lastIdx = -1
const takeEnts: Entity[] = []

export function initAudio(): void {
  if (clickEnt) return
  initUiSounds()
  clickEnt = engine.addEntity()
  Transform.create(clickEnt, { parent: engine.CameraEntity })
  const rollOn = CONFIG.abilities.roll.enabled   // roll abandoned: its sound is not loaded while the roll is off
  AssetLoad.create(engine.addEntity(), { assets: rollOn ? [...LUNGE_SRCS, CLICK_SRC, ROLL_SRC] : [...LUNGE_SRCS, CLICK_SRC] })
  if (rollOn) {
    rollEnt = engine.addEntity()
    Transform.create(rollEnt, { parent: engine.CameraEntity })
    AudioSource.create(rollEnt, { audioClipUrl: ROLL_SRC, playing: false, loop: false, volume: CONFIG.abilities.roll.soundVolume, global: true })
  }
  for (const src of LUNGE_SRCS) {
    const e = engine.addEntity()
    Transform.create(e, { parent: engine.CameraEntity })
    AudioSource.create(e, { audioClipUrl: src, playing: false, loop: false, volume: CONFIG.abilities.dash.soundVolume, global: true })
    takeEnts.push(e)
  }
}

/** Random dash take, never the same one twice in a row. */
export function playDashSfx(): void {
  if (takeEnts.length === 0) return
  const n = takeEnts.length
  let i = Math.floor(Math.random() * (lastIdx < 0 ? n : n - 1))
  if (lastIdx >= 0 && i >= lastIdx) i++
  lastIdx = i
  AudioSource.createOrReplace(takeEnts[i], { audioClipUrl: LUNGE_SRCS[i], playing: true, loop: false, volume: CONFIG.abilities.dash.soundVolume, global: true, currentTime: 0 })
}

/**
 * UI button click. Luke (Dec 17): plays "3 is for click" (assets/sounds/ui-click.wav, uiSounds.ts) instead of the old
 * click.wav, so every existing playUiClick() call site (top bar, overview, leaderboard, reset confirm, win popup) gets it.
 */
export function playUiClick(): void {
  playUiClickSound()
}

/** Soft tick when the dash recovery (walk-only) window starts. */
export function playRecoveryClick(): void {
  if (!clickEnt) return
  AudioSource.createOrReplace(clickEnt, { audioClipUrl: CLICK_SRC, playing: true, loop: false, volume: 0.45, global: true, currentTime: 0 })
}

/** Roll swoosh (light, one take). */
export function playRollSfx(): void {
  if (!rollEnt) return
  AudioSource.createOrReplace(rollEnt, { audioClipUrl: ROLL_SRC, playing: true, loop: false, volume: CONFIG.abilities.roll.soundVolume, global: true, currentTime: 0 })
}
