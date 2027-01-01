// Pure portal state machine, shared by the scene and the headless smoke test.
export type PortalPoint = { x: number; y: number; z: number }
export type PortalSlotId = 'A' | 'B' | 'C'
export type PortalSide = 'top' | 'bottom'
export const NEXT_PORTAL_SLOT: Record<PortalSlotId, PortalSlotId> = { A: 'B', B: 'C', C: 'A' }
export const PREV_PORTAL_SLOT: Record<PortalSlotId, PortalSlotId> = { A: 'C', B: 'A', C: 'B' }
export type PortalState = 'ARMED' | 'PENDING_ARRIVAL' | 'LANDED'

export const PORTAL_ARRIVAL_TIMEOUT = 3
export const PORTAL_EXIT_TIME = 0.3
export const PORTAL_MARGIN = 1.5

// Same base footprint as the stepped court pedestal (expedition.ts steps): 16 x 16 m.
export const PORTAL_PEDESTAL_HALF = 8
export const PORTAL_PEDESTAL_TOP = 0.9
/** d20 centre above the pedestal's top step. */
export const PORTAL_D20_HOVER = 2.9
/** Same jump trigger as the former court d20 swappers: feet must rise above the top step, near the d20 centre. */
export const PORTAL_JUMP_HIT_R = 1.9
export const PORTAL_JUMP_RISE = 0.55
export const PORTAL_JUMP_REARM_RISE = 0.3
export const PORTAL_JUMP_REARM_R = 2.6

export function isJumpingIntoD20(p: PortalPoint, b: PortalPoint): boolean {
  const d = Math.hypot(p.x - b.x, p.z - b.z)
  const rise = p.y - (b.y + PORTAL_PEDESTAL_TOP)
  return d < PORTAL_JUMP_HIT_R && rise >= PORTAL_JUMP_RISE && rise < PORTAL_D20_HOVER + 1.5
}

/** Hysteresis: the player must land back down or move away before another jump can fire. */
export function remainsInD20Jump(p: PortalPoint, b: PortalPoint, pad = 0): boolean {
  const d = Math.hypot(p.x - b.x, p.z - b.z)
  const rise = p.y - (b.y + PORTAL_PEDESTAL_TOP)
  return d <= PORTAL_JUMP_REARM_R && rise >= PORTAL_JUMP_REARM_RISE && rise < PORTAL_D20_HOVER + 1.5 + pad
}
/** Clearance above the pedestal's top step on arrival (< PORTAL_JUMP_REARM_RISE so landing never triggers). */
export const PORTAL_LANDING_CLEARANCE = 0.15

/** Centred on the pedestal's top step, directly beneath the floating d20. */
export function portalLanding(dst: PortalPoint): PortalPoint {
  return { x: dst.x, y: dst.y + PORTAL_PEDESTAL_TOP + PORTAL_LANDING_CLEARANCE, z: dst.z }
}

/** Local, per-session reveal flags. Each peak appears only after arriving there from the previous act's bottom portal. */
export class PeakRevealState {
  private revealed: Record<PortalSlotId, boolean> = { A: false, B: false, C: false }
  private pending: PortalSlotId | null = null

  isRevealed(slot: PortalSlotId): boolean { return this.revealed[slot] }

  /** Called when the teleport starts. Going back via a peak never reveals a peak. */
  beginTravel(from: PortalSide, to: PortalSlotId): void {
    this.pending = from === 'bottom' && !this.revealed[to] ? to : null
  }

  /** Returns the slot whose peak must appear now, once. */
  arrive(active: PortalSlotId): PortalSlotId | null {
    const slot = this.pending
    this.pending = null
    if (slot === null || slot !== active || this.revealed[slot]) return null
    this.revealed[slot] = true
    return slot
  }

  cancel(): void { this.pending = null }
}

export class BowlPortalController {
  state: PortalState = 'LANDED'
  destination: PortalSide | null = null
  private pendingTime = 0
  private outsideTime = 0
  private cooldown = 0
  private previous: PortalSide | null = null
  private respawnTarget: PortalPoint | null = null
  private last: PortalPoint | null = null
  private lastStore: PortalPoint = { x: 0, y: 0, z: 0 }
  private landing: PortalPoint | null = null
  private jumpLatch: PortalSide | null = null
  /** True on the frame a portal trip confirms its arrival. */
  arrivedNow = false

  constructor(public radius: number, public triggerRadius: number = radius, public pedestal = false) {}

  private remember(p: PortalPoint): void {
    this.lastStore.x = p.x
    this.lastStore.y = p.y
    this.lastStore.z = p.z
    this.last = this.lastStore
  }

  private triggered(p: PortalPoint, b: PortalPoint): boolean {
    const dx = p.x - b.x, dz = p.z - b.z, r = this.triggerRadius
    if (this.pedestal) return isJumpingIntoD20(p, b)
    return dx * dx + dz * dz <= r * r && p.y >= b.y - 3 && p.y <= b.y + 4
  }

  inside(p: PortalPoint, b: PortalPoint, pad = 0): boolean {
    const dx = p.x - b.x, dz = p.z - b.z, r = this.radius + pad
    if (this.pedestal) return remainsInD20Jump(p, b, pad)
    return dx * dx + dz * dz <= r * r && p.y >= b.y - 3 - pad && p.y <= b.y + 4 + pad
  }

  reset(): void {
    this.jumpLatch = null
    this.state = 'LANDED'
    this.destination = null
    this.pendingTime = 0
    this.outsideTime = 0
    this.cooldown = 0
    this.previous = null
    this.respawnTarget = null
    this.last = null
    this.landing = null
    this.arrivedNow = false
  }

  teleported(destination: PortalSide, landing?: PortalPoint): void {
    this.reset()
    this.state = 'PENDING_ARRIVAL'
    this.destination = destination
    this.landing = landing ? { x: landing.x, y: landing.y, z: landing.z } : null
    this.cooldown = 1
  }

  respawned(target: PortalPoint): void {
    this.reset()
    this.state = 'PENDING_ARRIVAL'
    this.respawnTarget = { x: target.x, y: target.y, z: target.z }
  }

  update(dt: number, p: PortalPoint, top: PortalPoint, bottom: PortalPoint, bottomBlocked: boolean, topHidden = false): PortalSide | null {
    this.arrivedNow = false
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt)
    const current: PortalSide | null = !topHidden && this.triggered(p, top) ? 'top' : this.triggered(p, bottom) ? 'bottom' : null

    if (this.state === 'PENDING_ARRIVAL') {
      this.pendingTime += dt
      let arrived = false
      if (this.respawnTarget) {
        const r = this.respawnTarget
        arrived = Math.hypot(p.x - r.x, p.z - r.z) <= 2 && Math.abs(p.y - r.y) <= 4
      } else if (this.destination && this.landing) {
        arrived = Math.hypot(p.x - this.landing.x, p.z - this.landing.z) <= 2 && Math.abs(p.y - this.landing.y) <= 4
      } else if (this.destination) {
        arrived = this.inside(p, this.destination === 'top' ? top : bottom)
      }
      if (arrived || this.pendingTime >= PORTAL_ARRIVAL_TIMEOUT) {
        if (!arrived) {
          console.log('[BowlPortal] arrival timeout; re-evaluating the player position')
          // If the move never landed, still require a fresh exit before any teleport.
        }
        this.arrivedNow = arrived
        this.landing = null
        this.state = 'LANDED'
        this.destination = null
        this.respawnTarget = null
        this.outsideTime = 0
        this.previous = current
      }
      this.remember(p)
      return null
    }

    // A discontinuous move (for example a respawn by the explorer) also disarms the portal.
    if (this.last && Math.hypot(p.x - this.last.x, p.y - this.last.y, p.z - this.last.z) > Math.max(30, dt * 40)) {
      this.state = 'LANDED'
      this.outsideTime = 0
      this.previous = current
      this.remember(p)
      return null
    }
    this.remember(p)

    if (this.state === 'LANDED') {
      const outsideBoth = !this.inside(p, top, PORTAL_MARGIN) && !this.inside(p, bottom, PORTAL_MARGIN)
      this.outsideTime = outsideBoth ? this.outsideTime + dt : 0
      this.previous = current
      if (this.outsideTime >= PORTAL_EXIT_TIME && this.cooldown <= 0) {
        this.state = 'ARMED'
        this.previous = null
        this.outsideTime = 0
      }
      return null
    }

    if (this.pedestal && this.jumpLatch) {
      const b = this.jumpLatch === 'top' ? top : bottom
      if (!remainsInD20Jump(p, b)) this.jumpLatch = null
    }
    const entered = current !== null && this.previous === null && (!this.pedestal || this.jumpLatch === null)
    this.previous = current
    if (this.pedestal && current !== null) this.jumpLatch = current
    if (!entered || current === null) return null
    if (current === 'bottom' && bottomBlocked) return null
    return current
  }
}
