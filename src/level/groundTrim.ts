/**
 * Ground trims for the lowered six-layer stack (STACK_DROP).
 * Pieces of the bottom layer that would otherwise reach below the world ground use
 * pre-clipped copies whose geometry stops at world y = 0.02:
 * - bottom orb-hut tile_collider (the visible shaft already ran underground before the drop)
 * - bottom pinkzone roof body, outline and collider
 * Moss drapes on the bottom layer have a different vertical scale each, so instead of a
 * clipped copy their vertical scale is reduced so the drape ends at world y = 0.02.
 */
const GROUND_Y = 0.02

/** Bottom-layer tile origins land near 10.95 after the drop; the next layer up is near 32.5. */
const BOTTOM_LAYER_MAX_Y = 20

export function groundTrimSrc(src: string, y: number): string {
  if (y >= BOTTOM_LAYER_MAX_Y) return src
  if (/\/orb-hut-bowl-(turn|fork-a|fork-b|cross)\.glb$/.test(src)) return src.replace(/\.glb$/, '-groundtrim.glb')
  if (src.endsWith('/pinkzone-tile-flat.glb')) return src.replace(/\.glb$/, '-groundtrim.glb')
  return src
}

/** Native depth below the placement point, including the outline. */
const MOSS_DEPTH: Record<string, number> = { 'drape-a': 5.56, 'drape-b': 7.17, corner: 3.01, 'tuft-a': 2.17 }

export function groundTrimMossScaleY(model: string, y: number, sy: number): number {
  const depth = MOSS_DEPTH[model]
  if (!depth || y >= BOTTOM_LAYER_MAX_Y) return sy
  const maxSy = (y - GROUND_Y) / depth
  return maxSy > 0 && sy > maxSy ? Math.round(maxSy * 1000) / 1000 : sy
}
