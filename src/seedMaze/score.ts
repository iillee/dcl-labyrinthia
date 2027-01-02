/**
 * score.ts - how runs of a seed maze rank (Luke, Jan 2): most drains first, then the time at which the last of them was
 * reached. Whoever also reached the white d20 comes before everyone who did not. No engine; used by server and client.
 */
export interface Score { address: string; name: string; drains: number; finished: boolean; ms: number }

/** Below 0: a ranks before b. */
export function rank(a: Score, b: Score): number {
  return Number(b.finished) - Number(a.finished) || b.drains - a.drains || a.ms - b.ms
}
/** Keep the better run of each player. True when this one is now theirs. Merging twice, or in any order, gives the same board. */
export function keepBest(board: Map<string, Score>, s: Score): boolean {
  const old = board.get(s.address)
  if (old && rank(old, s) <= 0) return false
  board.set(s.address, s)
  return true
}
export function isScore(v: unknown, drains: number): v is Score {
  const s = v as Score
  return !!s && typeof s === 'object' && typeof s.address === 'string' && typeof s.name === 'string' && typeof s.finished === 'boolean'
    && Number.isInteger(s.drains) && s.drains >= 1 && s.drains <= drains && Number.isFinite(s.ms) && s.ms > 0
}
export function ordinal(n: number): string {
  const t = n % 100
  return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
}
/** A name from outside: one line, no more than 24 characters. */
export function cleanName(name: string): string { return name.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 24) || 'Guest' }
