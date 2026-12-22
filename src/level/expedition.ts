/** Pure recipe selection. The current vertical builder supports two middle
 * arenas. Each consumes one card, independently of the architecture RNG. */
export const chestsEnabled = false
export type Reward = 'dash'
export type Court = { layer: number; x: number; z: number; top: number; reward: Reward | null; approachM: number }
const cards = [
  { id: 'direct', requires: [] as Reward[], islandIndex: 0, greenHops: 2, extraCells: 0 },
  { id: 'relay', requires: ['dash'] as Reward[], islandIndex: 1, greenHops: 4, extraCells: 2 },
]
export function expedition(seed: number) {
  const stream = (salt: number) => {
    let x = Math.imul(seed ^ salt, 0x45d9f3b)
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296
  }
  const styles = [
    { name: 'court', vistas: 0, rings: 0, pull: 10, jitter: 1 },
    { name: 'spine', vistas: 1, rings: 2, pull: 4, jitter: 3 },
    { name: 'cluster', vistas: 2, rings: 1, pull: 7, jitter: 5 },
  ]
  const style = styles[Math.floor(stream(71) * styles.length)]
  const available = new Set<Reward>(chestsEnabled ? [] : ['dash'])
  const pool = cards.slice()
  function stage(layer: number, reward: Reward | null, base: number) {
    // The arrival court is reachable on foot before this stage's obstacle.
    if (reward) available.add(reward)
    const eligible = pool.filter(c => c.requires.every(r => available.has(r)))
    if (!eligible.length) throw new Error('No eligible puzzle for layer ' + layer)
    const card = eligible[Math.floor(stream(901 + layer) * eligible.length)]
    pool.splice(pool.indexOf(card), 1)
    return { layer, reward, card, cells: base + card.extraCells }
  }
  const cistern: CisternShape = stream(311) < 0.45 ? "elbow" : stream(311) < 0.8 ? "gallery" : "oblong"
  const tutorial = (['court','terrace','elbow','arch'] as const)[Math.floor(stream(209) * 4)]
  return { version: 6, tutorial, cistern, style, yellow: stage(2, chestsEnabled ? 'dash' : null, 10), green: stage(3, null, 18) }
}

export const steps = [16, 12, 8].map((width, i) => ({ width, height: 0.3, bottom: i * 0.3 }))

// Templates are connected, one-bay-wide paths. Removing their internal
// dividers leaves every framing pier on a single closed perimeter.
export const cisternTemplates = {
  elbow: [[0,0],[1,0],[1,1]],
  gallery: [[0,0],[1,0],[2,0]],
  oblong: [[0,0],[1,0]],
  square: [[0,0]],
}
export type CisternShape = keyof typeof cisternTemplates
export type Cistern = {
  shape: CisternShape
  layer: number
  cells: { x: number; z: number }[]
  openings: { x0:number; z0:number; x1:number; z1:number }[]
}
