"""
Regenerate the shoreline wave textures: thick, painterly organic foam ribbons
(Palmwater Cove / Spilled!-style shoreline foam) that travel outward from the orange tiles.

  python scripts/make-water-lap.py

Writes (RGBA, white strokes, alpha = coverage):
  assets/images/water-lap.png              1024x256: one travelling shoreline wave made of long,
                                           broken foam ribbons. Each ribbon gently undulates, its
                                           width swells and thins along its length, and it tapers
                                           into rounded brush tips at both ends. Uneven lengths and
                                           gaps (~2/3 coverage). Vertically centred.
  assets/images/water-lap-corner-atlas.png 1024x1024: 8x8 atlas of quarter-arc corner wraps at 64
                                           radii; frame k (radius grows with k) sits at column k%8,
                                           row k//8 counted from the TOP of the image. Each frame is
                                           centred on the tile corner, arc in the upper-right
                                           quadrant (local +X / +Y). Same ribbon thickness, wobble
                                           and width modulation as the straight strips, so arcs and
                                           straight ribbons read as one continuous coastal band.

Layout contract with src/client/waterLap.ts (keep constants in sync):
  straight strip: plane height = bandW metres across the texture height; ribbon centred.
  corner plane:   CORNER_SIZE metres square, shows one atlas frame (tiling 1/8).
  frame k arc radius (m) = CORNER_R0 + k * CORNER_DR
"""
import math
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'images')
SS = 3

# ---- Straight strip -------------------------------------------------------------------------
SW, SH = 1024, 256
TILE_M = 23.0              # config water.lap.tileM: metres of shoreline one texture repeat covers
BAND_M = 1.3               # config water.lap.band: metres across the strip (texture height)
PPM_X = SW / TILE_M        # ~44.5 px / m along the shore
PPM_Y = SH / BAND_M        # ~197 px / m across the strip

# Ribbon body ~0.19 m thick (was ~0.06 m: roughly 3x), swelling/thinning between ~0.14 and ~0.24 m.
RIBBON_HALF_M = 0.096
WIDTH_MOD = [(0.17, 2, 0.4), (0.10, 3, 2.2), (0.05, 5, 4.1)]   # (fraction, cycles per repeat, phase)
# Gentle hand-drawn undulation of the centreline (~+-0.065 m).
WOBBLE = [(0.046, 2, 0.0), (0.020, 5, 1.9), (0.009, 9, 0.7)]    # (metres, cycles per repeat, phase)
FEATHER_M = 0.046          # soft antialiased edge
RIBBON_ALPHA = 255
# Long broken ribbons with uneven lengths and gaps: ~9.4 m ribbon, ~3.2 m gap, ~5.2 m ribbon, ~5.2 m gap.
STROKES_M = [(0.6, 9.4), (13.2, 5.2)]   # px lengths ~420 / ~230 (>= 1.3x uneven)
TIP_M = 0.95               # length of the rounded brush tip at each ribbon end

# ---- Corner atlas ---------------------------------------------------------------------------
ATLAS = 1024
GRID = 8
CELL = ATLAS // GRID
CORNER_SIZE = 8.0          # metres, corner plane side (waterLap.ts CORNER_SIZE)
CORNER_R0 = 0.16           # metres, frame 0 arc radius
CORNER_DR = 0.06           # metres per frame (63 steps of 0.06 m: 0.16 .. 3.94 m)
CORNER_HALF_M = RIBBON_HALF_M
CORNER_FEATHER_M = FEATHER_M
CORNER_ALPHA = RIBBON_ALPHA
ARC_WOBBLE_M = 0.035       # gentle radial waviness of the arc
ARC_WIDTH_MOD = 0.14


def smoothstep(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def soft_stroke(dist, half, feather):
    core = np.clip((half - dist) / max(feather, 1e-6) + 0.5, 0, 1)
    return core * core * (3 - 2 * core)


def harmonics(s, terms):
    out = np.zeros_like(s)
    for amp, cycles, phase in terms:
        out = out + amp * np.sin(2 * math.pi * cycles * s + phase)
    return out


def ribbon_mask(x_m, strokes, tip):
    """Union of ribbons (start m, length m), wrapping across the repeat seam.
    Returns a width factor that stays 1 in the body and rounds off to brush tips at the ends."""
    out = np.zeros_like(x_m)
    for start, length in strokes:
        u = np.mod(x_m - start, TILE_M)
        inside = u < length
        edge = np.minimum(u, length - u)
        t = np.clip(edge / min(tip, length / 2), 0, 1)
        # Rounded tip: elliptical end cap, slightly softened so the very tip is not a hard point.
        cap = np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1))
        cap = np.maximum(cap, 0.0) ** 0.85
        out = np.maximum(out, np.where(inside, cap, 0.0))
    return out


def down(a, w, h):
    return a.reshape(h, SS, w, SS).mean(axis=(1, 3))


def save(alpha, name):
    a = np.clip(np.round(alpha), 0, 255).astype(np.uint8)
    rgba = np.zeros(a.shape + (4,), dtype=np.uint8)
    rgba[..., :3] = 255
    rgba[..., 3] = a
    Image.fromarray(rgba, 'RGBA').save(os.path.join(OUT, name), optimize=True)
    print('wrote', name, a.shape[1], 'x', a.shape[0])


def make_strip():
    xs = (np.arange(SW * SS) + 0.5) / SS / PPM_X          # metres along the shore
    ys = (np.arange(SH * SS) + 0.5) / SS / PPM_Y          # metres across the strip
    X, Y = np.meshgrid(xs, ys)
    s = X / TILE_M
    centre = BAND_M / 2 + harmonics(s, WOBBLE)
    half = RIBBON_HALF_M * (1 + harmonics(s, WIDTH_MOD))
    tip = ribbon_mask(X, STROKES_M, TIP_M)
    # Tips shrink the width (rounded brush end) and fade slightly so the end melts softly.
    local_half = half * tip
    a = soft_stroke(np.abs(Y - centre), local_half, FEATHER_M) * (tip > 0) * (0.55 + 0.45 * tip) * RIBBON_ALPHA
    save(down(a, SW, SH), 'water-lap.png')


def make_corner_atlas():
    atlas = np.zeros((ATLAS, ATLAS), dtype=np.float32)
    px_per_m = CELL / CORNER_SIZE
    xs = (np.arange(CELL * SS) + 0.5) / SS
    X, Y = np.meshgrid(xs, xs)
    dx = X - CELL / 2
    dy = CELL / 2 - Y  # up positive
    R = np.hypot(dx, dy) / px_per_m  # metres
    ang = np.degrees(np.arctan2(dy, dx))
    quad = (ang >= -2.0) & (ang <= 92.0)
    t_ang = np.clip(ang, 0, 90) / 90.0
    for k in range(GRID * GRID):
        radius = CORNER_R0 + k * CORNER_DR
        # Same organic language as the strips: gentle radial wobble + width swelling around the arc.
        wob = ARC_WOBBLE_M * np.sin(2 * math.pi * 1.5 * t_ang + 0.5) \
            + 0.4 * ARC_WOBBLE_M * np.sin(2 * math.pi * 3.0 * t_ang + 1.7)
        half = CORNER_HALF_M * (1 + ARC_WIDTH_MOD * np.sin(2 * math.pi * 2.0 * t_ang + 1.1)
                                + 0.06 * np.sin(2 * math.pi * 3.0 * t_ang + 2.4))
        a = soft_stroke(np.abs(R - radius - wob), half, CORNER_FEATHER_M) * CORNER_ALPHA
        # Arc ends run slightly past the quadrant edge and fade over ~0.3 m so they melt into the
        # straight ribbons instead of ending in a flat cut.
        arc_len = np.radians(np.minimum(ang + 2.0, 92.0 - ang)) * np.maximum(radius, 0.3)
        end = smoothstep(arc_len / 0.3)
        a = a * np.where(quad, end, 0)
        cell = down(a, CELL, CELL)
        col, row = k % GRID, k // GRID
        atlas[row * CELL:(row + 1) * CELL, col * CELL:(col + 1) * CELL] = cell
    save(atlas, 'water-lap-corner-atlas.png')


if __name__ == '__main__':
    make_strip()
    make_corner_atlas()
