/**
 * wind.ts — Deterministic session wind field for Labyrinthia.
 *
 * Drives seagull gliding, soaring, banking, and drift, plus optional gentle
 * sway on nearby hanging moss drapes. Pure math, zero per-frame allocations,
 * and never applies forces to the player.
 */
import { CONFIG } from '../config'

export interface WindSample {
  /** Normalized horizontal wind direction X (points downwind). */
  dirX: number
  /** Normalized horizontal wind direction Z (points downwind). */
  dirZ: number
  /** Downwind angle in radians (atan2(dirX, dirZ)). */
  angleRad: number
  /** Effective wind speed in m/s at the sampled altitude (base + gust) * heightMult. */
  speed: number
  /** Normalized gust intensity 0..1 at the current moment. */
  gust: number
  /** Normalized overall strength 0..1 for subtle visual effects like moss sway. */
  strength: number
}

// Module-level state (deterministic per session seed + elapsed time)
let sessionSeed = 1
let windTime = 0
let baseAngleOffset = 0
let phaseA = 0
let phaseB = 0
let gustPhase = 0
let driftSign = 1

function hashUnit(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}

/**
 * Initialize or re-seed the wind system for a level session.
 * Passing the same seed and starting clock keeps every client in sync.
 */
export function setWindSeed(seed: number, startTimeSec?: number): void {
  sessionSeed = (seed | 0) || 1
  baseAngleOffset = hashUnit(sessionSeed * 17 + 3) * Math.PI * 2
  phaseA = hashUnit(sessionSeed * 31 + 11) * Math.PI * 2
  phaseB = hashUnit(sessionSeed * 53 + 29) * Math.PI * 2
  gustPhase = hashUnit(sessionSeed * 71 + 47)
  driftSign = hashUnit(sessionSeed * 97 + 7) > 0.5 ? 1 : -1
  if (typeof startTimeSec === 'number' && Number.isFinite(startTimeSec)) {
    windTime = startTimeSec
  } else {
    // Use UTC seconds-of-day modulo 1 hour so clients joining the same session share rough wind phase
    const nowSec = typeof Date !== 'undefined' ? (Date.now() * 0.001) % 3600 : 0
    windTime = nowSec
  }
}

/** Advance the deterministic wind clock. Clamps huge frame spikes. */
export function stepWind(dt: number): void {
  if (!CONFIG.wind.enabled) return
  const clamped = dt > 0.25 ? 0.25 : dt < 0 ? 0 : dt
  windTime += clamped
}

/** Read current internal wind clock in seconds (useful for tests/diagnostics). */
export function getWindTime(): number {
  return windTime
}

/**
 * Sample wind at world altitude `y` into `out` (zero allocations when `out` is reused).
 */
export function sampleWind(y: number, out: WindSample): WindSample {
  const cfg = CONFIG.wind
  if (!cfg.enabled) {
    out.dirX = 1
    out.dirZ = 0
    out.angleRad = Math.PI * 0.5
    out.speed = 0
    out.gust = 0
    out.strength = 0
    return out
  }

  const t = windTime
  // Slow deterministic direction drift: steady gentle veer + two slow waves
  const driftRadPerSec = (cfg.driftSpeedDegPerMin * Math.PI) / (180 * 60)
  const angle =
    baseAngleOffset +
    driftSign * t * driftRadPerSec +
    0.42 * Math.sin(t * 0.019 + phaseA) +
    0.21 * Math.sin(t * 0.043 + phaseB)

  const dirX = Math.sin(angle)
  const dirZ = Math.cos(angle)

  // Periodic smooth gusts with deterministic per-cycle variation
  const period = cfg.gustIntervalSec > 1 ? cfg.gustIntervalSec : 24
  const dur = cfg.gustDurationSec > 0.5 ? cfg.gustDurationSec : 6
  const cyclePos = t / period + gustPhase
  const cycleIdx = Math.floor(cyclePos)
  const localSec = (cyclePos - cycleIdx) * period
  // Slight deterministic jitter on when the gust occurs inside each cycle and its peak amplitude
  const gustStart = 0.2 * period + hashUnit(sessionSeed + cycleIdx * 37) * Math.max(0.5, period - dur - 0.25 * period)
  const gustAmp = 0.55 + 0.45 * hashUnit(sessionSeed + cycleIdx * 89 + 5)
  let gust = 0
  if (localSec >= gustStart && localSec <= gustStart + dur) {
    const u = (localSec - gustStart) / dur
    // Smooth raised cosine bell 0 -> 1 -> 0
    gust = 0.5 * (1 - Math.cos(u * Math.PI * 2)) * gustAmp
  }

  // Gentle baseline speed breathing (+/- 12%)
  const breath = 1 + 0.12 * Math.sin(t * 0.071 + phaseB)
  const rawSpeed = Math.max(0.5, cfg.baseSpeed * breath + cfg.gustStrength * gust)

  // Altitude multiplier (stronger breeze higher up on towers/upper decks)
  const alt = y > 0 ? y : 0
  const heightMult = Math.min(
    cfg.maxHeightMultiplier,
    1 + (alt * cfg.heightScalePer100m) / 100
  )
  const speed = rawSpeed * heightMult
  const maxRef = (cfg.baseSpeed + cfg.gustStrength) * cfg.maxHeightMultiplier
  const strength = maxRef > 0 ? Math.min(1, speed / maxRef) : 0

  out.dirX = dirX
  out.dirZ = dirZ
  out.angleRad = angle
  out.speed = speed
  out.gust = gust
  out.strength = strength
  return out
}

const SHARED_SAMPLE: WindSample = {
  dirX: 1,
  dirZ: 0,
  angleRad: Math.PI * 0.5,
  speed: 0,
  gust: 0,
  strength: 0,
}

/** Convenience accessor returning a shared reusable WindSample (do not retain across calls). */
export function getSharedWindSample(y: number): WindSample {
  return sampleWind(y, SHARED_SAMPLE)
}

export interface WindAudioMix {
  volume: number
  pitch: number
}

function windAudioClamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

/** Target volume and pitch for the global wind ambience at the player's altitude. */
export function sampleWindAudio(y: number, out: WindAudioMix): WindAudioMix {
  const cfg = CONFIG.wind
  const c = cfg.sound
  if (!cfg.enabled || !c.enabled) {
    out.volume = 0
    out.pitch = 1
    return out
  }
  const wind = sampleWind(y, SHARED_SAMPLE)
  const heightRange = cfg.maxHeightMultiplier - 1
  const height = heightRange > 0
    ? windAudioClamp(((y > 0 ? y : 0) * cfg.heightScalePer100m) / 100 / heightRange, 0, 1)
    : 0
  const cap = windAudioClamp(c.maxVolume, 0, 1)
  const volume = c.baseVolume + c.gustBoost * wind.gust + c.heightBoost * height
  out.volume = windAudioClamp(volume, 0, cap)
  out.pitch = 0.98 + 0.045 * windAudioClamp(wind.strength, 0, 1)
  return out
}
