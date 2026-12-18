# Implementation notes — Labyrinthia (engineering companion, not part of the GDD)

Harvested 2026-12-17 from the local repo (read-only pass).

- World `labyrinthia.dcl.eth`; `scene.json`: 100 × 100 parcels (10,000), `scene.base` is `"0,0"` (not -50,-50), SDK 7.35.3 auth-server build, `authoritativeMultiplayer: true`. Server branch only relays the seed.
- Daily seed: UTC date (YYYYMMDD) hashed to a start seed; daily mode ignores the synced seed, so every client builds the same maze, orbs, bowls, finish and lily pads. `retryDaily()` restarts the same seed locally.
- Run timer starts on first movement after the Layer 1 spawn teleport, stops at the white finish bowl. Best time is in memory for the session only (no localStorage in SDK7). `onDailyFinish` and `setDailyLeaderboardEntries` are hooks for a future server leaderboard.
- Water stages: start about 173.25 m, then 108.65, 44.05 and 0.00 m after the magenta, yellow and green orbs seat (3 deck levels per drain, ~9 s).
- Orbs are local to each client (no sync). Pickup is by proximity (1.5 m); tap F drops, hold F charges (1.5 s to burnout, peak at 1.25 s).
- Movement: dash (E), default double jump and glide. The F roll was abandoned (Dec 14). Burst slot is disabled. A wall jump was tried on Dec 14 and is "in review"; no wall-jump code is in `src/` now.
- Mobile: native joystick and jump stay; native E/F/pointer/1–4 buttons hidden; scene circle buttons and top-bar buttons are the touch surface.
- Screen mask: Pixelwars-style sliding cover on resets, with the DUCK hourglass; initial load starts covered and fades in. Being finished by another worker at harvest time.
- Git: one commit on `main` (9356859, Dec 13); later work is uncommitted and local.
