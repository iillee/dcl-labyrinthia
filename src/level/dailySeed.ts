/**
 * Pure UTC daily seed helpers (no @dcl/sdk/ecs imports so both the offline prebuild script
 * and the scene runtime share the exact same seed formula as src/level/daily.ts).
 */

export interface UtcDayInfo {
  /** YYYY-MM-DD in UTC. */
  day: string
  /** YYYYMMDD integer in UTC. */
  ymd: number
}

const pad2 = (n: number) => (n < 10 ? '0' : '') + n

export function utcDayInfo(date: Date = new Date()): UtcDayInfo {
  const y = date.getUTCFullYear()
  const mo = date.getUTCMonth() + 1
  const d = date.getUTCDate()
  return {
    day: `${y}-${pad2(mo)}-${pad2(d)}`,
    ymd: y * 10000 + mo * 100 + d,
  }
}

export function parseUtcDay(day: string): UtcDayInfo {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m) throw new Error(`Invalid UTC day string: "${day}" (expected YYYY-MM-DD)`)
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  return { day, ymd: y * 10000 + mo * 100 + d }
}

export function addUtcDays(day: string, offsetDays: number): UtcDayInfo {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m) throw new Error(`Invalid UTC day string: "${day}"`)
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + offsetDays))
  return utcDayInfo(dt)
}

export function daysBetweenUtc(fromDay: string, toDay: string): number {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromDay)
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toDay)
  if (!a || !b) return 0
  const ta = Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]))
  const tb = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]))
  return Math.round((tb - ta) / 86400000)
}

/** Fixed 32-bit hash (murmur3 finalizer) of YYYYMMDD -> start seed in 1..999999. */
export function dailySeedFor(ymd: number): number {
  let h = (ymd ^ 0x4d92b7a1) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0
  h = (h ^ (h >>> 16)) >>> 0
  return (h % 999999) + 1
}
