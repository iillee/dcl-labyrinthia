/**
 * themeState.ts — the d20 colour-scheme toggle (Luke, Dec 23).
 * Two schemes: 'default' (the usual terracotta blocks, blue water, green lily pads) and 'neon'
 * (level blocks #FF2D8F, water #00E5FF, lily pads golden yellow #FFE438).
 * Walking over a d20 on a chest pedestal toggles between them (src/level/d20Switch.ts).
 * Kept free of imports so any module can read the theme without import cycles.
 */
export type Theme = 'default' | 'neon'

export const NEON = {
  /** Level blocks #FF2D8F. */
  blocks: [1, 45 / 255, 143 / 255] as [number, number, number],
  /** Water #00E5FF. */
  water: { r: 0, g: 229 / 255, b: 1 },
  /** Lily pads: golden yellow #FFE438 (baked into LilyPad_01-gold.glb / PiratesPack_TX-gold.png). */
  lilyHex: '#FFE438',
}

let theme: Theme = 'default'
const listeners = new Set<(t: Theme) => void>()

export function getTheme(): Theme { return theme }
export function isNeon(): boolean { return theme === 'neon' }

export function onThemeChange(fn: (t: Theme) => void): void { listeners.add(fn) }

export function setTheme(next: Theme): void {
  if (next === theme) return
  theme = next
  for (const fn of listeners) {
    try { fn(theme) } catch (e) { console.error('[Theme] listener failed:', e) }
  }
  console.log('[Theme] ' + theme)
}

export function toggleTheme(): Theme {
  setTheme(theme === 'default' ? 'neon' : 'default')
  return theme
}
