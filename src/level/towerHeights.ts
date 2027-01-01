/**
 * Tower height variants (Luke, Dec 31: buildings of varying heights for more variety).
 * Each variant is the full tower05 with only vertical faces shortened (shaft and roof-band lengths),
 * so every sloped face keeps the original tower05 angle and size.
 *  compact: roof setback steps stacked with no vertical space between them, like the hut cap.
 *  spaced:  roof steps separated by vertical bands, like the full tower05.
 * Model names: tower05-<shape>-<id>.glb; the full tower keeps tower05-<shape>.glb.
 */
export interface TowerHeightVariant {
  id: string
  style: 'compact' | 'spaced'
  /** Height of the roof top above the tower deck, metres. */
  height: number
  /** Roof top in native model units. */
  topNative: number
}

export const TOWER_HEIGHT_VARIANTS: readonly TowerHeightVariant[] = [
  { id: 'c84', style: 'compact', height: 84, topNative: 42.25 },
  { id: 'c108', style: 'compact', height: 108, topNative: 54.25 },
  { id: 's132', style: 'spaced', height: 132, topNative: 66.25 },
  { id: 's156', style: 'spaced', height: 156, topNative: 78.25 },
  { id: 'tower05', style: 'spaced', height: 179.081665, topNative: 89.791 },
]

const VARIANT_SUFFIX = /\/tower05-(?:turn|fork-a|fork-b|cross)-(c84|c108|s132|s156)\.glb$/

/** Variant suffix of a tower model source ('' for the full tower or non-variant models). */
export function towerVariantSuffix(src: string): string {
  const m = VARIANT_SUFFIX.exec(src)
  return m ? '-' + m[1] : ''
}

export function towerVariantOf(src: string): TowerHeightVariant {
  const suffix = towerVariantSuffix(src)
  const id = suffix ? suffix.slice(1) : 'tower05'
  return TOWER_HEIGHT_VARIANTS.find(v => v.id === id) ?? TOWER_HEIGHT_VARIANTS[TOWER_HEIGHT_VARIANTS.length - 1]
}

export function towerModelSrc(shape: string, variantId: string): string {
  return 'assets/models/infill/tower05-' + shape + (variantId === 'tower05' ? '' : '-' + variantId) + '.glb'
}

/** Matches the four tower quarter shapes, with or without a height-variant suffix. */
export const TOWER_SHAPE_RE = /\/tower05-(turn|fork-a|fork-b|cross)(?:-(?:c84|c108|s132|s156))?\.glb$/

const mod4 = (n: number) => ((n % 4) + 4) % 4
function quarterRotate(x: number, z: number, r: number): [number, number] {
  switch (mod4(r)) {
    case 1: return [z, -x]
    case 2: return [-x, -z]
    case 3: return [-z, x]
    default: return [x, z]
  }
}

/** Height (m above deck) of the tower whose centre is at (x, z), from its quarter models. */
export function towerHeightAt(
  day: { lt: number[]; cb: number[] }, strings: readonly string[], x: number, z: number, deck: number,
): number {
  for (const city of [false, true]) {
    const arr = city ? day.cb : day.lt, o = city ? 1 : 0
    for (let i = 0; i < arr.length; i += 10) {
      if (city && arr[i] !== 2) continue
      const src = strings[arr[i + o]] ?? ''
      const m = TOWER_SHAPE_RE.exec(src)
      if (!m) continue
      const y = arr[i + o + 2]
      if (Math.abs(y + 0.5 - deck) > 1.5 && Math.abs(y - deck) > 1.5) continue
      const v = m[1]
      const c = v === 'turn' || v === 'cross' ? [32, 32] : v === 'fork-a' ? [0, 32] : [0, 0]
      const s = arr[i + o + 5]
      const q = quarterRotate(c[0], c[1], Math.round(arr[i + o + 4] / 90))
      const cx = arr[i + o + 1] + q[0] * s, cz = arr[i + o + 3] + q[1] * s
      if (Math.hypot(cx - x, cz - z) < 2) return towerVariantOf(src).height
    }
  }
  return TOWER_HEIGHT_VARIANTS[TOWER_HEIGHT_VARIANTS.length - 1].height
}

export function towerHeightForSet(id: string | undefined): number {
  return (TOWER_HEIGHT_VARIANTS.find(v => v.id === id) ?? TOWER_HEIGHT_VARIANTS[TOWER_HEIGHT_VARIANTS.length - 1]).height
}
