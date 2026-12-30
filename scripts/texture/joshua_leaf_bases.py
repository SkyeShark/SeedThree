"""The shoot of a Joshua tree inside its green head: leaf bases, one over the other, as a seamless PBR tile.

    python scripts/texture/joshua_leaf_bases.py [--size 1024] [--out assets/bark/joshua_head]

Under the living leaves no bark shows: every leaf clasps the shoot with a broad pale base, and the bases overlap like the
scales of an artichoke, the older, lower ones outside. This lays them out on the plant's own spiral (a Fibonacci
lattice, so the tile closes on itself both ways: once round the shoot, as far along it), takes their colour and
roughness from the lower part of the living leaves in assets/leaves/joshua_blade_*.png (columns 0-5 of 16, v from base
to tip), and works out relief, normals (OpenGL, +Y up) and the dark between them from their real thickness.
"""
import argparse
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('--size', type=int, default=1024)
ap.add_argument('--leaves', default='assets/leaves/joshua_blade')
ap.add_argument('--out', default='assets/bark/joshua_head')
ap.add_argument('--living', type=int, default=6, help='how many of the first columns are living leaves')
a = ap.parse_args()

S = a.size
N, STEP = 89, 55                       # leaves in the tile; each stands STEP/N of a turn (0.618) on from the one below it
CELL = 1 / np.sqrt(N)                  # their mean distance, in tiles
LONG, WIDE = 4.3 * CELL, 0.86 * CELL   # a base as it shows on the shoot: how far up, half as wide
LIFT = 0.42 * CELL                     # how far its upper end stands off the shoot
rng = np.random.default_rng(7)

load = lambda kind, mode: np.asarray(Image.open(f'{a.leaves}_{kind}.png').convert(mode), np.float32) / 255
albedo, rough = load('albedo', 'RGB') ** 2.2, load('roughness', 'L')
H, W = rough.shape
column = W // 16


def leaf(img, c, across, along):
    """The living leaf in column c: across -1..1, along 0 (base) .. 1 (tip); smooth between texels."""
    x = np.clip((across * 0.5 + 0.5) * (column - 8) + 4, 0, column - 1.001) + c * column
    y = np.clip((1 - along) * (H - 1), 0, H - 1.001)
    x0, y0 = x.astype(int), y.astype(int); fx, fy = x - x0, y - y0
    if img.ndim == 3: fx, fy = fx[..., None], fy[..., None]
    return (img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx) * (1 - fy) + (img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx) * fy


height = np.full((S, S), -1.0, np.float32)
color = np.zeros((S, S, 3), np.float32)
gloss = np.ones((S, S), np.float32)
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)

for i in range(N):
    u0, v0 = (i * STEP / N) % 1, (i + 0.5) / N
    c, turn, size, tone = rng.integers(0, a.living), rng.normal(0, 0.05), rng.uniform(0.92, 1.08), rng.uniform(0.9, 1.1)
    # the texels this base can reach, on a tile without edges
    u = (xx + 0.5) / S - u0; u -= np.round(u)
    v = 1 - (yy + 0.5) / S - v0; v -= np.floor(v + 0.25)          # image rows run down, the shoot runs up
    s, t = u * np.cos(turn) - v * np.sin(turn), v * np.cos(turn) + u * np.sin(turn)
    y = t / (LONG * size)
    half = WIDE * size * np.sqrt(np.clip(1 - np.clip(y, 0, 1) ** 1.9, 0, 1)) * np.clip(0.75 + y * 3, 0.75, 1)
    inside = (y > 0) & (y < 1) & (np.abs(s) < half)
    if not inside.any(): continue
    y, x = y[inside], (s[inside] / np.maximum(half[inside], 1e-6))
    # it leaves the shoot as it goes up, its middle thicker than its thin margins, a soft keel down the back
    h = LIFT * (0.12 + 0.88 * y ** 1.15) + 0.2 * CELL * (1 - np.abs(x) ** 2.4) + 0.05 * CELL * np.exp(-(x / 0.16) ** 2)
    sub = height[inside]; top = h > sub
    where = np.argwhere(inside)[top]
    along = 0.015 + 0.3 * y[top]
    height[where[:, 0], where[:, 1]] = h[top]
    col = leaf(albedo, c, x[top] * 0.96, along) * tone
    pale = np.clip(1 - y[top] / 0.5, 0, 1)[:, None] ** 1.5         # near its foot a base is pale, almost without green
    color[where[:, 0], where[:, 1]] = col * (1 - 0.35 * pale) + np.array([0.52, 0.52, 0.34]) * tone * 0.35 * pale
    gloss[where[:, 0], where[:, 1]] = leaf(rough, c, x[top] * 0.96, along)

height = np.maximum(height, 0)


def blur(img, r):
    """A soft mean on the closed tile."""
    f = np.fft.rfft2(img); ky, kx = np.fft.fftfreq(S)[:, None], np.fft.rfftfreq(S)[None]
    return np.fft.irfft2(f * np.exp(-2 * (np.pi * r) ** 2 * (kx ** 2 + ky ** 2)), s=(S, S)).astype(np.float32)


relief = blur(height, 0.8 * S / 1024)
gy, gx = np.gradient(np.pad(relief, 1, mode='wrap') * S)
n = np.stack([-gx[1:-1, 1:-1], gy[1:-1, 1:-1], np.ones((S, S), np.float32)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
# what lies lower than its surroundings sees less sky
sky = np.ones((S, S), np.float32)
for r, k in ((0.012, 1.0), (0.03, 0.9), (0.07, 0.7)):
    sky *= np.clip(1 - k * np.clip(blur(height, r * S) - height, 0, None) / (0.42 * CELL), 0.25, 1)
sky = np.clip(sky, 0.12, 1)

save = lambda img, name: Image.fromarray(np.clip(img * 255 + 0.5, 0, 255).astype(np.uint8)).save(f'{a.out}_{name}.png', optimize=True)
save(np.clip(color * (0.35 + 0.65 * sky[..., None]), 0, 1) ** (1 / 2.2), 'albedo')
save(n * 0.5 + 0.5, 'normal')
save(np.clip(gloss + 0.2 * (1 - sky), 0, 1), 'roughness')
print(f'{a.out}: {N} leaf bases, mean albedo {np.round(color.mean((0, 1)), 3)}, sky {sky.mean():.2f}')
