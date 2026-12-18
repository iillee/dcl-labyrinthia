/**
 * uiSounds.ts — Luke's UI sounds (Dec 17): "3 is for click" (assets/sounds/ui-click.wav, 0.53 s, peak -10 dBFS) on UI
 * button clicks, and "51" (assets/sounds/win-celebration.wav, 5.26 s, peak -8.8 dBFS) when the win popup opens.
 * Global (non-positional) one-shots on camera-parented AudioSource entities, like audio.ts.
 * Clicks use a small round-robin pool so rapid clicks overlap cleanly instead of cutting each other off; each play does
 * playing: false then playing: true + currentTime: 0, so a reused voice always restarts from the beginning.
 */
import { engine, Entity, Transform, AudioSource, AssetLoad } from '@dcl/sdk/ecs'

export const UI_CLICK_SRC = 'assets/sounds/ui-click.wav'
export const WIN_CELEBRATION_SRC = 'assets/sounds/win-celebration.wav'
/** Volumes (0..1). Both clips peak well below 0 dBFS, so these cannot clip. */
export const UI_CLICK_VOLUME = 0.6
export const WIN_CELEBRATION_VOLUME = 0.75
const CLICK_POOL = 3

let clickEnts: Entity[] = []
let clickNext = 0
let winEnt: Entity = 0 as Entity

function makeVoice(): Entity {
  const e = engine.addEntity()
  Transform.create(e, { parent: engine.CameraEntity })
  return e
}

/** Creates the sound entities and preloads both clips. Safe to call more than once. */
export function initUiSounds(): void {
  if (clickEnts.length > 0) return
  AssetLoad.create(engine.addEntity(), { assets: [UI_CLICK_SRC, WIN_CELEBRATION_SRC] })
  for (let i = 0; i < CLICK_POOL; i++) {
    const e = makeVoice()
    AudioSource.create(e, { audioClipUrl: UI_CLICK_SRC, playing: false, loop: false, volume: UI_CLICK_VOLUME, global: true })
    clickEnts.push(e)
  }
  winEnt = makeVoice()
  AudioSource.create(winEnt, { audioClipUrl: WIN_CELEBRATION_SRC, playing: false, loop: false, volume: WIN_CELEBRATION_VOLUME, global: true })
}

function restart(e: Entity, src: string, volume: number): void {
  const a = AudioSource.getMutableOrNull(e)
  if (a) { a.playing = false; a.currentTime = 0 }
  AudioSource.createOrReplace(e, { audioClipUrl: src, playing: true, loop: false, volume, global: true, currentTime: 0 })
}

/** UI button click (ui-click.wav). */
export function playUiClick(): void {
  initUiSounds()
  const e = clickEnts[clickNext]
  clickNext = (clickNext + 1) % clickEnts.length
  restart(e, UI_CLICK_SRC, UI_CLICK_VOLUME)
}

/** Victory celebration (win-celebration.wav), once when the win popup opens. */
export function playWinCelebration(): void {
  initUiSounds()
  restart(winEnt, WIN_CELEBRATION_SRC, WIN_CELEBRATION_VOLUME)
}
