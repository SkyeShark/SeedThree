"""The picture of a flower head's parts: petals of every colour, buds, stalks, stamens, fruit, faded petals.

    python scripts/texture/petals.py scripts/texture/recipes/<name>_flowers.json [--sheet sheet.jpg]

Needs Python 3 with numpy, opencv-python and pillow. The flowers of a shrub are real geometry (src/core/flower-heads.js): each petal a strip that
wears one column of this picture, from its foot (bottom row) to its tip (top row), from margin to margin. A petal is a few hundred pixels at most
on any screen, so it is drawn here from what a photograph shows of it: its colours from foot to tip and toward the margin, measured there, its
veins, clouds and spots. Buds, stalks and fruit are bodies: the column runs half round them and back again.

Three opaque maps go to assets/leaves/: <name>_albedo.png, _normal.png and _orm.png (red 1, green roughness, blue how much light passes).

The recipe: "column", "height", "gutter" (texels), "photos" (where the colours were measured: page, licence, what it shows) and "columns", each
  along    colours from the foot to the tip: [[0, [r, g, b]], [0.4, [r, g, b]], ...] (sRGB, as measured on a petal in even light)
  margin   [[r, g, b], how strongly (0..1), how far in (0..1)]: another colour toward the margins
  veins    { n, tone, width, fork }: so many run out of the foot, `tone` times as light as the petal (or `rgb`), and part again from `fork` on
  spots    { n, rgb, at: [from, to], wide, size }: freckles, those of a rhododendron's upper petal
  marks    { at: [[u -1..1, v, size], ...], rgb }: marks at their own places, the ten pockets of a laurel's flower
  ring     { at, wide, rgb }: a jagged ring round the flower's heart, so far up the petal
  beads    { across, along, dark: [r, g, b] }: a mass of small round buds, for the inside of a head: so many side by side, so dark between them
  streaks  fibres along a stalk, their strength; `cloud`, `grain`: soft patches and fine grain in lightness
  ruffle   how much the margins wave; `relief`: how deep the veins lie; `rough`: roughness; `through`: how much light passes (1 a white petal)
"""
import json, os, sys
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import cv2
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SS = 3                                              # drawn at three times the size and averaged down
lin = lambda c: np.where(np.asarray(c, float) <= 0.04045, np.asarray(c, float) / 12.92, ((np.asarray(c, float) + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(np.clip(c, 0, 1) <= 0.0031308, np.clip(c, 0, 1) * 12.92, 1.055 * np.clip(c, 1e-9, 1) ** (1 / 2.4) - 0.055)
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


def noise(rng, h, w, sx, sy):
    """Soft noise, about -1..1, its patches sx by sy texels."""
    n = cv2.GaussianBlur(rng.standard_normal((h, w)).astype(np.float32), (0, 0), sigmaX=sx, sigmaY=sy, borderType=cv2.BORDER_REFLECT)
    return n / max(1e-6, n.std()) / 2


def column(c, w, h, seed):
    """One part: linear colour, height, roughness and light through it, w by h texels, the tip at the top."""
    rng = np.random.default_rng(seed); W, H = w * SS, h * SS
    u = np.linspace(-1, 1, W)[None, :].repeat(H, 0); v = np.linspace(1, 0, H)[:, None].repeat(W, 1)
    at = np.array([a for a, _ in c['along']], float); rgb = lin(np.array([b for _, b in c['along']], float) / 255)
    wander = v + 0.035 * noise(rng, H, W, W * 0.2, W * 0.2)
    col = np.stack([np.interp(wander, at, rgb[:, k]) for k in range(3)], -1)
    if 'margin' in c:
        m, strong, deep = c['margin']; k = (smooth(1 - deep, 1, np.abs(u) + 0.08 * noise(rng, H, W, W * 0.12, W * 0.2)) * strong)[..., None]; col = col * (1 - k) + lin(np.array(m) / 255) * k
    light = 1 + c.get('cloud', 0.05) * noise(rng, H, W, W * 0.16, W * 0.22) + c.get('grain', 0.02) * noise(rng, H, W, 1.6, 2.2)
    if c.get('streaks'): light *= 1 + c['streaks'] * noise(rng, H, W, 2.2, H * 0.12)
    height = 0.25 * c.get('ruffle', 0.3) * np.abs(u) ** 2.4 * v * np.sin(v * 19 + 2.2 * np.sign(u) + 3 * noise(rng, H, W, W * 0.3, W * 0.3)) + 0.02 * noise(rng, H, W, W * 0.1, W * 0.14); vein = np.zeros_like(u)
    if c.get('streaks'): height += 0.03 * c['streaks'] * 6 * noise(rng, H, W, 2.5, H * 0.1)
    V = c.get('veins')
    if V:
        n, fork, wide = V['n'], V.get('fork', 0.5), V.get('width', 0.022)
        for i in range(n):
            c0 = (i + 0.5) / n * 2 - 1 + rng.uniform(-0.25, 0.25) / n; bow = rng.uniform(-0.05, 0.05); f = fork + rng.uniform(-0.12, 0.12)
            for side in (-1, 1):
                line = c0 * (0.72 + 0.22 * v ** 0.7) + bow * np.sin(v * 5 + i) + side * np.maximum(0, v - f) ** 1.3 * 0.75 / n
                thin = wide * (1.15 - 0.75 * v) * (1.5 if abs(c0) < 1 / n else 1); vein = np.maximum(vein, np.exp(-((u - line) / np.maximum(thin, 0.004)) ** 2) * (1 - 0.55 * v) * smooth(0, 0.05, v))
        vein *= smooth(1.0, 0.86, np.abs(u))
        if 'rgb' in V: k = (vein * V.get('strong', 0.7))[..., None]; col = col * (1 - k) + lin(np.array(V['rgb']) / 255) * k
        else: light *= 1 + (V.get('tone', 0.92) - 1) * vein
        height -= 0.05 * c.get('relief', 1) * cv2.GaussianBlur(vein, (0, 0), 1.6)
    if 'marks' in c:
        k = np.zeros_like(u)
        for x, y, r in c['marks']['at']: k = np.maximum(k, smooth(1.3, 0.7, np.hypot((u - x) * 0.5 * w / h * 1.6, v - y) / r * (1 + 0.2 * noise(rng, H, W, W * 0.02, W * 0.02))))
        k = (k * c['marks'].get('strong', 0.85))[..., None]; col = col * (1 - k) + lin(np.array(c['marks']['rgb']) / 255) * k
    if 'ring' in c:
        q = c['ring']; k = (smooth(q['wide'], q['wide'] * 0.35, np.abs(v - q['at'] - 0.35 * q['wide'] * np.sign(np.sin(u * 21))) + 0.012 * noise(rng, H, W, 3, 3)) * q.get('strong', 0.75))[..., None]; col = col * (1 - k) + lin(np.array(q['rgb']) / 255) * k
    if 'beads' in c:
        b = c['beads']; X = (u * 0.5 + 0.5) * b['across']; Y = v * b['along']; far = np.full_like(u, 9.0); tone = np.zeros_like(u); gy, gx = np.floor(Y), np.floor(X)
        jx, jy, lot = (rng.uniform(-0.3, 0.3, (b['along'] + 3, b['across'] + 3)), rng.uniform(-0.3, 0.3, (b['along'] + 3, b['across'] + 3)), rng.uniform(-1, 1, (b['along'] + 3, b['across'] + 3)))
        for oy in (-1, 0, 1):
            for ox in (-1, 0, 1):
                r, q = (gy + oy + 1).astype(int).clip(0, b['along'] + 2), (gx + ox + 1).astype(int).clip(0, b['across'] + 2); d = np.hypot(X - (gx + ox + 0.5 + jx[r, q]), Y - (gy + oy + 0.5 + jy[r, q])); near = d < far; far = np.where(near, d, far); tone = np.where(near, lot[r, q], tone)
        k = smooth(0.42, 0.66, far)[..., None]; col = col * (1 + 0.14 * tone[..., None]) * (1 - k) + lin(np.array(b['dark']) / 255) * k; height += 0.09 * np.sqrt(np.clip(1 - (far / 0.6) ** 2, 0, 1))
    if 'spots' in c:
        s = c['spots']; k = np.zeros_like(u)
        for _ in range(s['n']):
            x, y, r = rng.normal(0, s.get('wide', 0.4) / 2), rng.uniform(*s['at']), s.get('size', 0.02) * rng.uniform(0.6, 1.4); k = np.maximum(k, smooth(1.35, 0.75, np.hypot((u - x) * 0.5 * w / h * 2, (v - y) * 1.0) / r * (1 + 0.15 * np.sin(3 * np.arctan2(v - y, u - x)))))
        k = (k * s.get('strong', 0.85))[..., None]; col = col * (1 - k) + lin(np.array(s['rgb']) / 255) * k
    col = col * light[..., None]; through = c.get('through', 0.8) * (1 - 0.35 * vein) * np.clip(0.75 + 0.35 * v, 0, 1); rough = np.clip(c.get('rough', 0.6) + 0.04 * noise(rng, H, W, 3, 4) + 0.06 * vein, 0.05, 1)
    down = lambda a: cv2.resize(a.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA)
    return down(col), down(height), down(rough), down(through)


def main():
    r = json.load(open(sys.argv[1], encoding='utf-8')); w, h, g = r.get('column', 128), r.get('height', 256), r.get('gutter', 3); many = r.get('wide', len(r['columns'])); out = [np.zeros((h, w * many, 3), np.float32) for _ in range(3)]
    for i, c in enumerate(r['columns']):
        col, height, rough, through = column(c, w - 2 * g, h, 977 * (i + 1) + r.get('seed', 0)); dy, dx = np.gradient(height * (w - 2 * g) * 0.5)
        n = np.stack([-dx, dy, np.ones_like(dx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        for a, m in zip(out, (srgb(col), n * 0.5 + 0.5, np.stack([np.ones_like(rough), rough, through], -1))): a[:, i * w:(i + 1) * w] = np.pad(m, ((0, 0), (g, g), (0, 0)), mode='edge')
    for a, name in zip(out, ('albedo', 'normal', 'orm')): Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(ROOT, 'assets', 'leaves', f"{r['name']}_{name}.png"), optimize=True)
    print(r['name'], w * many, 'x', h, *[f"{i} {c['part']}" for i, c in enumerate(r['columns'])])
    if '--sheet' in sys.argv: Image.fromarray((np.clip(np.concatenate(out[:2], 0), 0, 1) * 255).astype(np.uint8)).save(sys.argv[sys.argv.index('--sheet') + 1], quality=92)


if __name__ == '__main__':
    main()
