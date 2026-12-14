
import bpy, os, math
import numpy as np
D = r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia"
OUT = os.path.join(D, "assets", "textures")
log = open(r"C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia\tilework\bump_log.txt", "w")
N = 512; rng = np.random.default_rng(7)
def lowpass(scale):
    w = rng.standard_normal((N, N)); f = np.fft.fft2(w)
    ky = np.fft.fftfreq(N)[:, None]; kx = np.fft.fftfreq(N)[None, :]
    f *= np.exp(-(kx**2 + ky**2) * (N / scale) ** 2)
    a = np.real(np.fft.ifft2(f)); return (a - a.mean()) / (a.std() + 1e-9)
rows, per = 4, 2
bh, bw = N // rows, N // per
y, x = np.mgrid[0:N, 0:N]
row = y // bh
xo = (x + (row % 2) * (bw // 2)) % N
# distance to the nearest mortar line (tile edges / courses), periodic
dy = np.minimum(y % bh, bh - 1 - (y % bh)); dx = np.minimum(xo % bw, bw - 1 - (xo % bw))
d = np.minimum(dx, dy).astype(np.float64)
# soft, wide groove: smoothstep profile ~9 px wide on each side (≈ 14 cm at 2x)
W_ = 9.0
t = np.clip(d / W_, 0, 1); prof = t * t * (3 - 2 * t)
# slight rounding of block faces near edges + gentle stone unevenness per block
h = prof + 0.05 * lowpass(10) + 0.02 * lowpass(3)
def normals(h, strength):
    # periodic gradients (array row 0 = image TOP; pixel rows increase downward => v decreases, so d/dv = -d/drow)
    dxr = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2.0
    dyr = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2.0
    nx = -dxr * strength
    ny = dyr * strength      # OpenGL +Y (v up)
    nz = np.ones_like(h)
    L = np.sqrt(nx*nx + ny*ny + nz*nz)
    return np.stack([nx/L, ny/L, nz/L], -1)
for name, s in [("faint", 0.35), ("light", 0.7), ("medium", 1.2)]:
    nm = normals(h, s)
    img = bpy.data.images.new("bump_" + name, N, N, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    px = np.ones((N, N, 4), np.float32)
    px[..., :3] = nm[::-1] * 0.5 + 0.5
    img.pixels = px.ravel().tolist()
    p = os.path.join(OUT, "masonry_bump_%s.png" % name); img.filepath_raw = p; img.file_format = 'PNG'; img.save()
    tilt = np.degrees(np.arccos(np.clip(nm[..., 2], -1, 1)))
    log.write("%s: strength %.2f  mean tilt %.2f deg  max tilt %.2f deg  bytes %d\n" % (p, s, tilt.mean(), tilt.max(), os.path.getsize(p)))
# seam check: compare edges
for name in ["faint","light","medium"]:
    im = bpy.data.images.load(os.path.join(OUT, "masonry_bump_%s.png" % name))
    a = np.array(im.pixels[:]).reshape(N, N, 4)
    log.write("%s seam: left-right diff %.4f, top-bottom diff %.4f\n" % (name, np.abs(a[:,0]-a[:,-1]).mean(), np.abs(a[0]-a[-1]).mean()))
log.close()
