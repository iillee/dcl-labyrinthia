export type D20TransitionPhase = 'idle' | 'expand' | 'covered' | 'hold' | 'shrink'
export const D20_EXPAND_S = 0.18
export const D20_SHRINK_S = 0.52
export const D20_PRE_TELEPORT_FRAMES = 2
export const D20_MAX_HOLD_S = 2
export const D20_SETTLE_FRAMES = 2

/** Timing for the full-screen d20 mask. The swap runs only after a fully covered frame. */
export class D20Transition {
  phase: D20TransitionPhase = 'idle'
  progress = 0
  covered = false
  private time = 0
  private frames = 0
  private perform: (() => void) | null = null

  start(perform: () => void): boolean {
    if (this.phase !== 'idle') return false
    this.phase = 'expand'
    this.progress = 0
    this.covered = false
    this.time = 0
    this.frames = 0
    this.perform = perform
    this.onChange?.()
    return true
  }

  constructor(private onChange?: () => void) {}

  get elapsed(): number { return this.time }

  update(dt: number, ready: () => boolean, beforeFinish?: () => void): void {
    if (this.phase === 'idle') return
    const step = Math.max(0, dt)
    if (this.phase === 'expand') {
      this.time += step
      const u = Math.min(1, this.time / D20_EXPAND_S)
      this.progress = u * u
      if (u >= 1) {
        this.progress = 1
        this.covered = true
        this.phase = 'covered'
        this.time = 0
      }
      return
    }
    if (this.phase === 'covered' || this.phase === 'hold') {
      this.time += step
      if (this.phase === 'covered') {
        this.frames++
        // The fully covered frame plus this delay keep the cover visible for at least two frames.
        if (this.frames < D20_PRE_TELEPORT_FRAMES) return
        const perform = this.perform
        this.perform = null
        this.phase = 'hold'
        this.frames = 0
        try {
          perform?.()
        } catch (e) {
          console.error('[D20Transition] teleport failed:', e)
        }
        return
      }
      if (ready()) this.frames++
      else this.frames = 0
      // The frame that first observes arrival, followed by two more fully covered frames.
      if (this.frames > D20_SETTLE_FRAMES || this.time >= D20_MAX_HOLD_S) {
        if (this.frames <= D20_SETTLE_FRAMES) console.log('[D20Transition] hold limit reached; revealing the level')
        this.phase = 'shrink'
        this.time = 0
        this.progress = 1
        this.covered = false
      }
      return
    }
    this.time += step
    const u = Math.min(1, this.time / D20_SHRINK_S)
    // Ease-out cubic: fast start, gentle settle. progress stores the remaining distance.
    const eased = 1 - Math.pow(1 - u, 3)
    this.progress = 1 - eased
    if (u >= 1) {
      beforeFinish?.()
      this.cancel()
    }
  }

  cancel(): void {
    const wasActive = this.phase !== 'idle'
    this.phase = 'idle'
    this.progress = 0
    this.covered = false
    this.time = 0
    this.frames = 0
    this.perform = null
    if (wasActive) this.onChange?.()
  }
}
