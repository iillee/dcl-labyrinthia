/** state.ts - what the test label shows (ui.tsx), and whether the maze's orb is carried (hotbar, dash, swim) and which one. No imports, so any module can read it. */
export const mazeState = { seed: 1, here: 0, elsewhere: 0, connected: false, carrying: false, orb: 'magenta' as 'magenta' | 'cyan' | 'violet' | 'green' | 'yellow',
  /** Throw: when charging began (ms, 0 = not charging), and until when the hotbar flashes after holding too long. */
  chargeStart: 0, burntUntil: 0 }
