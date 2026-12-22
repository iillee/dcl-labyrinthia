/**
 * abilityState.ts — HUD state + triggers for the Dash, Roll and Burst slots. Pure TS (no runtime-only imports), so ui.tsx can import
 * it statically; the gameplay (client/dash.ts, loaded dynamically because it uses ~system/RestrictedActions) registers itself here.
 */
import { CONFIG } from '../config'

export type Hud = { show: boolean; enabled: boolean; ready: boolean; cooldown: number; cooldownFrac: number; recovering?: boolean }

export const dashState = { cooldownLeft: 0, cooldownTotal: CONFIG.abilities.dash.cooldownS, recovering: false, ready: false }
let dashHandler: (() => void) | null = null
export function registerDash(h: () => void): void { dashHandler = h; dashState.ready = true }

export function getDashHud(): Hud {
  const enabled = equipment.dash && CONFIG.abilities.dash.enabled && dashHandler !== null
  const cd = Math.max(0, dashState.cooldownLeft)
  return { show: equipment.dash && CONFIG.abilities.dash.enabled, enabled, ready: enabled && cd <= 0 && !dashState.recovering, cooldown: cd, cooldownFrac: cd / (dashState.cooldownTotal || 1), recovering: dashState.recovering }
}
export function triggerDash(): void { if (equipment.dash && dashHandler) dashHandler() }

/** Roll (F): same shape as the dash. 'active' = the roll window; dash.ts refuses to start while it is true. */
export const rollState = { cooldownLeft: 0, cooldownTotal: CONFIG.abilities.roll.cooldownS, active: false }
let rollHandler: (() => void) | null = null
export function registerRoll(h: () => void): void { rollHandler = h }
export function getRollHud(): Hud {
  const enabled = CONFIG.abilities.roll.enabled && rollHandler !== null
  const cd = Math.max(0, rollState.cooldownLeft)
  return { show: CONFIG.abilities.roll.enabled, enabled, ready: enabled && cd <= 0 && !rollState.active && !dashState.recovering, cooldown: cd, cooldownFrac: cd / (rollState.cooldownTotal || 1), recovering: rollState.active }
}
export function triggerRoll(): void { if (rollHandler) rollHandler() }

/** Burst: UI only. No handler is ever registered (the paint / team effect does not exist here), so the slot stays disabled
 *  and pressing it does nothing. To wire an effect later: call registerBurst(fn) and set CONFIG.abilities.burst.enabled. */
export const burstState = { cooldownLeft: 0, cooldownTotal: CONFIG.abilities.burst.cooldownS }
let burstHandler: (() => void) | null = null
export function registerBurst(h: () => void): void { burstHandler = h }
export function getBurstHud(): Hud {
  const enabled = CONFIG.abilities.burst.enabled && burstHandler !== null
  const cd = Math.max(0, burstState.cooldownLeft)
  return { show: CONFIG.abilities.burst.enabled, enabled, ready: enabled && cd <= 0, cooldown: cd, cooldownFrac: cd / (burstState.cooldownTotal || 1) }
}
/** Slot press. Inert unless a handler is registered; never bound to a key. */
export function requestBurst(): void { if (CONFIG.abilities.burst.enabled && burstHandler) burstHandler() }

// Client-local run inventory. Rebuilding the same daily also resets rewards.
export const equipment = { dash: true }
export function resetEquipment(earning: boolean): void {
  equipment.dash = !earning
  dashState.cooldownLeft = 0
  dashState.cooldownTotal = CONFIG.abilities.dash.cooldownS
}
export function grantEquipment(reward: import('../level/expedition').Reward): void {
  equipment.dash = reward === 'dash'
  dashState.cooldownLeft = 0
}
