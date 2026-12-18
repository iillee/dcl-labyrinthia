/**
 * interact.ts — the general interaction button (F = InputAction.IA_SECONDARY, Luke Dec 17: "this will be our general
 * interaction button"). Each frame an interactable registers itself with offerInteract(label, action, priority, onRelease);
 * at the end of the frame the best offer (highest priority) becomes the current one, shown on the F slot (abilityHotbar.tsx).
 * F press (or pointer down on the slot) runs action(); F release (or pointer up/leave) runs onRelease() when provided.
 * With no offer the slot stays visible but idle and does nothing.
 * The key orb registers in src/level/keyOrb.ts; future interactables just call offerInteract.
 */
import { engine, InputAction, PointerEventType, inputSystem } from '@dcl/sdk/ecs'

export type InteractOffer = { label: string; action: () => void; priority: number; onRelease?: () => void }

let best: InteractOffer | null = null
let current: InteractOffer | null = null
let started = false

export function offerInteract(label: string, action: () => void, priority = 0, onRelease?: () => void): void {
  start()
  if (best === null || priority > best.priority) best = { label, action, priority, onRelease }
}

export function getInteract(): InteractOffer | null { return current }

export function pressInteract(): void {
  if (current !== null) current.action()
}

export function releaseInteract(): void {
  if (current !== null && current.onRelease) current.onRelease()
}

function start(): void {
  if (started) return
  started = true
  engine.addSystem(() => {
    current = best
    best = null
    if (inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_DOWN)) pressInteract()
    if (inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_UP)) releaseInteract()
  }, undefined, 'interact')
}
