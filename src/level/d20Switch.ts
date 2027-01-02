/**
 * d20Switch.ts — preload for the d20 portal models and theme assets.
 *
 * The court d20 colour swappers (one floating above each court pedestal, jumped into to cycle the theme) were
 * removed. The d20 look now belongs to the portal d20s at each state's peak and bottom shafts
 * (src/level/bowlPortal.ts), which perform the A/B generation + colour swap.
 */
import { engine, Transform, GltfContainer, AssetLoad } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'

const D20_SRC = 'assets/models/d20-gold.glb'
const D20_WIRE_SRC = 'assets/models/d20-wire-gold.glb'
const TRANSITION_SRCS = [
  'assets/models/d20-transition-double.glb',
  'assets/models/d20-wire-transition-double.glb',
  'assets/models/d20-transition-shell.glb',
]
const CHIME_SRC = 'assets/sounds/d20-trigger.wav'

let preloaded = false

/** Preload the d20 GLBs, the gold and mint lily pad variants and the trigger sound at startup so the first toggle is instant. */
export function preloadThemeAssets(): void {
  if (preloaded) return
  preloaded = true
  AssetLoad.create(engine.addEntity(), { assets: [CHIME_SRC] })
  warmModels([D20_SRC, D20_WIRE_SRC, ...TRANSITION_SRCS, 'assets/models/LilyPad_01/LilyPad_01-gold.glb',
    'assets/models/LilyPad_01/LilyPad_01-mint.glb'])
}

/**
 * Hidden zero-scale copies under the scene keep models decoded and ready.
 * Never use AssetLoad for a model that gets GltfNodeModifiers: the Explorer destroys preloaded models on a reload before it
 * restores their materials, its clean-up throws, and the old tiles stay in the world on top of the new ones.
 */
export function warmModels(srcs: readonly string[]): void {
  for (const src of srcs) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(0, -50, 0), scale: Vector3.Zero() })
    GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  }
}
