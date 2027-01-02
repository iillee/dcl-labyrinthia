import { beginThemeRipple } from './themeRipple'

/**
 * themeState.ts — the d20 colour schemes (Luke, Dec 23).
 * Three schemes, cycled by jumping into a d20 above a chest pedestal (src/level/d20Switch.ts):
 *   'default' (the usual terracotta blocks, blue water, green lily pads)
 *   -> 'neon'   (level blocks #FF2D8F, water #00E5FF, lily pads golden yellow #FFE438)
 *   -> 'sunset' (level blocks #FFE000, water #43168F, lily pads mint teal #2EE8B6)
 *   -> 'default' ...
 * Kept free of imports so any module can read the theme without import cycles.
 */
/** 'blue' is the fourth level of the seed maze; the daily game never uses it. */
export type Theme = 'default' | 'neon' | 'sunset' | 'blue'

export const SCHEMES: Record<Exclude<Theme, 'default'>, {
  blocks: [number, number, number]
  water: { r: number; g: number; b: number }
  lilyHex: string
}> = {
  neon: {
    /** Level blocks #FF2D8F. */
    blocks: [1, 45 / 255, 143 / 255],
    /** Water #00E5FF. */
    water: { r: 0, g: 229 / 255, b: 1 },
    /** Lily pads: golden yellow #FFE438 (LilyPad_01-gold.glb / PiratesPack_TX-gold.png). */
    lilyHex: '#FFE438',
  },
  sunset: {
    /** Level blocks #FFE000 (matches the Layer 2 yellow orb in CONFIG.key.layer2.color). */
    blocks: [1, 0.878431, 0],
    /** Water #43168F (deepened royal purple). */
    water: { r: 67 / 255, g: 22 / 255, b: 143 / 255 },
    /** Lily pads: mint teal #2EE8B6 (LilyPad_01-mint.glb / PiratesPack_TX-mint.png). */
    lilyHex: '#2EE8B6',
  },
  blue: {
    blocks: [0.15, 0.5, 1],
    /** Water #FF5FA8, pink against the blue blocks. */
    water: { r: 1, g: 95 / 255, b: 168 / 255 },
    /** Lily pads and hanging plants: lime (scripts/make-blue-theme.cjs). */
    lilyHex: '#A6F03C',
  },
}

const ORDER: Theme[] = ['default', 'neon', 'sunset']

let theme: Theme = 'default'
const listeners = new Set<(t: Theme) => void>()

export function getTheme(): Theme { return theme }
/** Level-block tint for the current scheme, or null for the default (use the configured tile colour). */
export function themeBlocks(): [number, number, number] | null {
  return theme === 'default' ? null : SCHEMES[theme].blocks
}
/** Water colour for the current scheme, or null for the default (use the water look's own colour). */
export function themeWater(of: Theme = theme): { r: number; g: number; b: number } | null {
  return of === 'default' ? null : SCHEMES[of].water
}

export function onThemeChange(fn: (t: Theme) => void): void { listeners.add(fn) }

/** instant = true writes every recolour in this frame (level reset / reseed); otherwise the change ripples out from the player (themeRipple.ts). */
export function setTheme(next: Theme, instant = false): void {
  if (next === theme) return
  theme = next
  beginThemeRipple(instant)
  for (const fn of listeners) {
    try { fn(theme) } catch (e) { console.error('[Theme] listener failed:', e) }
  }
  console.log('[Theme] ' + theme)
}

/** default -> neon -> sunset -> default. */
export function cycleTheme(): Theme {
  setTheme(ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length])
  return theme
}
