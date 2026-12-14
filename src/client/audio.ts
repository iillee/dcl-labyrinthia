/**
 * audio.ts — UI click + dash takes (ported from Pixelwars client/audio.ts, music / countdown / combat sounds dropped).
 * Each sound owns a camera-parented AudioSource so a press only restarts it.
 */
import { engine, Entity, Transform, AudioSource, AssetLoad } from '@dcl/sdk/ecs'

const CLICK_SRC = 'assets/sounds/click.wav'
/** Luke's dash takes (WAV, trimmed lead-in). */
export const LUNGE_SRCS = [1, 2, 3, 4, 5, 6].map(n => `assets/sounds/lunge_0${n}.wav`)
let clickEnt: Entity = 0 as Entity
let lastIdx = -1
const takeEnts: Entity[] = []

export function initAudio(): void {
  if (clickEnt) return
  clickEnt = engine.addEntity()
  Transform.create(clickEnt, { parent: engine.CameraEntity })
  AssetLoad.create(engine.addEntity(), { assets: [...LUNGE_SRCS, CLICK_SRC] })
  for (const src of LUNGE_SRCS) {
    const e = engine.addEntity()
    Transform.create(e, { parent: engine.CameraEntity })
    AudioSource.create(e, { audioClipUrl: src, playing: false, loop: false, volume: 0.9, global: true })
    takeEnts.push(e)
  }
}

export function playUiClick(): void {
  if (!clickEnt) return
  AudioSource.createOrReplace(clickEnt, { audioClipUrl: CLICK_SRC, playing: true, loop: false, volume: 0.5, global: true })
}

/** Random dash take, never the same one twice in a row. */
export function playDashSfx(): void {
  if (takeEnts.length === 0) return
  const n = takeEnts.length
  let i = Math.floor(Math.random() * (lastIdx < 0 ? n : n - 1))
  if (lastIdx >= 0 && i >= lastIdx) i++
  lastIdx = i
  AudioSource.createOrReplace(takeEnts[i], { audioClipUrl: LUNGE_SRCS[i], playing: true, loop: false, volume: 0.9, global: true, currentTime: 0 })
}

/** Soft tick when the dash recovery (walk-only) window starts. */
export function playRecoveryClick(): void {
  if (!clickEnt) return
  AudioSource.createOrReplace(clickEnt, { audioClipUrl: CLICK_SRC, playing: true, loop: false, volume: 0.45, global: true, currentTime: 0 })
}
