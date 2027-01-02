/** Where a hut or tower stands, from one of its four quarters. */
export interface Building { x: number; y: number; z: number; src: string }

const mod = (n: number) => ((n % 4) + 4) % 4
export function columnRotate(x: number, z: number, r: number): [number, number] {
  switch (mod(r)) {
    case 1: return [z, -x]
    case 2: return [-x, -z]
    case 3: return [-z, x]
    default: return [x, z]
  }
}

export function buildingFromPiece(src: string, x: number, y: number, z: number, yaw: number, s: number): Building | null {
  const m = /\/(orb-hut-(?:bowl|peak)|tower05)-(turn|fork-a|fork-b|cross)(?:-(?:c84|c108|s132|s156))?(?:-groundtrim)?\.glb$/.exec(src)
  if (!m) return null
  const v = m[2]
  const c = v === 'turn' || v === 'cross' ? [32, 32] : v === 'fork-a' ? [0, 32] : [0, 0]
  const p = columnRotate(c[0], c[1], Math.round(yaw / 90))
  return { x: x + p[0] * s, y, z: z + p[1] * s, src }
}
