"""A wrapping tile of a green stalk's skin: smooth, faintly ribbed lengthwise, a little paler and redder here and there.

    python scripts/texture/green_stalk.py scripts/texture/recipes/<name>_stalk.json

Needs Python 3 with numpy, opencv-python and pillow. For stems that never turn to wood (mayapple, the canes of roses): no bark photograph is needed, only
the colours measured on one. Writes assets/bark/<name>_albedo.png, _normal.png and _roughness.png, `size` texels square, the grain upright.

The recipe: "photo" (page, licence, where the colours were measured), "colours": { "skin", "pale", "flush" } (sRGB: the skin, its paler ribs, the red or brown a
sunny side takes on), "flush": how much of it takes that colour, "ribs": how strong they are, "dots": { "n", "rgb" } small pores or glands, "rough".
"""
import json, os, sys
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import cv2
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
lin = lambda c: np.where(np.asarray(c, float) <= 0.04045, np.asarray(c, float) / 12.92, ((np.asarray(c, float) + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(np.clip(c, 0, 1) <= 0.0031308, np.clip(c, 0, 1) * 12.92, 1.055 * np.clip(c, 1e-9, 1) ** (1 / 2.4) - 0.055)


def noise(rng, n, sx, sy):
    """Soft noise that wraps, its patches sx by sy texels."""
    a = np.tile(rng.standard_normal((n, n)).astype(np.float32), (3, 3)); a = cv2.GaussianBlur(a, (0, 0), sigmaX=sx, sigmaY=sy)[n:2 * n, n:2 * n]
    return (a - a.mean()) / max(1e-6, a.std())


def main():
    r = json.load(open(sys.argv[1], encoding='utf-8')); n, rng, c = r.get('size', 512), np.random.default_rng(r.get('seed', 5)), {k: lin(np.array(v) / 255) for k, v in r['colours'].items()}
    ribs = 0.6 * noise(rng, n, 3.5, n * 0.4) + 0.4 * noise(rng, n, 9, n * 0.3); patch = noise(rng, n, n * 0.1, n * 0.16)
    k = np.clip(0.5 + 0.28 * ribs * r.get('ribs', 1), 0, 1)[..., None]; col = c['skin'] * (1 - 0.6 * k) + c['pale'] * 0.6 * k
    f = np.clip((patch - 1.2 + 2.2 * r.get('flush', 0.2)) * 0.8, 0, 1)[..., None] * 0.75; col = col * (1 - f) + c['flush'] * f
    col = col * (1 + 0.05 * noise(rng, n, 2, 14) + 0.05 * patch)[..., None]; height = 0.5 * r.get('ribs', 1) * ribs + 0.08 * noise(rng, n, 1.5, 3)
    if 'dots' in r:
        d = np.zeros((n, n), np.float32)
        for _ in range(r['dots']['n']):
            x, y, s = rng.integers(0, n), rng.integers(0, n), rng.uniform(1.2, 2.6)
            for ox in (-n, 0, n):
                for oy in (-n, 0, n): cv2.circle(d, (int(x + ox), int(y + oy)), int(round(s)), 1.0, -1, cv2.LINE_AA)
        d = cv2.GaussianBlur(d, (0, 0), 0.7)[..., None]; col = col * (1 - 0.7 * d) + lin(np.array(r['dots']['rgb']) / 255) * 0.7 * d; height += 1.2 * d[..., 0]
    dx, dy = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5, (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5; nrm = np.stack([-dx * 0.55, dy * 0.55, np.ones_like(dx)], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    rough = np.clip(r.get('rough', 0.55) + 0.05 * noise(rng, n, 4, 9), 0, 1)
    for a, name in ((srgb(col), 'albedo'), (nrm * 0.5 + 0.5, 'normal'), (np.repeat(rough[..., None], 3, -1), 'roughness')): Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(ROOT, 'assets', 'bark', f"{r['name']}_{name}.png"), optimize=True)
    print(r['name'], n, 'mean sRGB', (srgb(col.reshape(-1, 3).mean(0)) * 255).round().astype(int).tolist())


if __name__ == '__main__':
    main()
