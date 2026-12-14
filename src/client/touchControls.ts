/**
 * touchControls.ts — mobile native on-screen button layout (ported from Pixelwars).
 * Hides the native E / F / pointer / 1-4 buttons: the scene's own buttons (dash slot, overview eye + zoom) are the touch surface.
 * Only the joystick and jump stay native. No-op on desktop.
 */
import { engine, InputAction, TouchScreenControls } from '@dcl/sdk/ecs'
import { isMobile } from '@dcl/sdk/platform'

export function setupTouchControls(): void {
  if (!isMobile()) return
  TouchScreenControls.createOrReplace(engine.RootEntity, {
    touchInputs: [
      { inputAction: InputAction.IA_PRIMARY, hide: true },
      { inputAction: InputAction.IA_SECONDARY, hide: true },
      { inputAction: InputAction.IA_POINTER, hide: true },
      { inputAction: InputAction.IA_ACTION_3, hide: true },
      { inputAction: InputAction.IA_ACTION_4, hide: true },
      { inputAction: InputAction.IA_ACTION_5, hide: true },
      { inputAction: InputAction.IA_ACTION_6, hide: true },
    ],
    hideJoystick: false,
    hideCrosshair: false,
  })
}
