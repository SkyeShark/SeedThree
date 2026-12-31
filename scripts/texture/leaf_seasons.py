"""One leaf in the colours of its year, side by side in one atlas: green, turning, red.

    python scripts/texture/leaf_seasons.py scripts/texture/recipes/<name>_seasons.json [--sheet out.jpg]

Needs Python 3 with numpy, opencv-python and pillow. A leaf cut from a photograph (leaf_card_from_photo.py) keeps its drawing, its veins, its relief and its
outline, and is given other colours: a species' season dial then only changes which columns of the atlas its leaves wear, and one plant can wear several at once.

The recipe:
  { "name": "virginia_creeper",            writes assets/leaves/<name>_seasons_albedo.png, _normal.png, _roughness.png, _translucency.png
    "size": [2048, 1024],
    "columns": [ { "of": "virginia_creeper_single",   the leaf, with its maps
                   "mean": [r, g, b],       the colour most of it has, linear
                   "second": [r, g, b],     another that comes in patches (or left out)
                   "patches": 0.4,          their share
                   "margin": 0.5,           how much they keep to the leaf's margin (0 anywhere, 1 only there)
                   "veins": [r, g, b],      the main veins, which often keep their colour longest (or left out)
                   "light": [r, g, b] },    what shines through it (sRGB-like shares, 1 the most) ... ] }

It prints each column's rectangle [u0, v0, u1, v1] and its width / length. A leaf's foot stands in the middle of its column.

"kite": 0.5 leaves room round each leaf for a card of two triangles that meet along its midrib (foliage.blade.kite), its two corners so far up: the smallest one that holds the leaf. Printed with
it is "long", the leaf's length as a share of the card's.
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

LEAVES = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'leaves')); LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)
to_linear = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
to_srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-7) ** (1 / 2.4) - 0.055)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def cloud(rng, h, w, size):
    n = cv2.GaussianBlur(rng.standard_normal((h, w)).astype(np.float32), (0, 0), size); return (n - n.mean()) / n.std()


def leaf_of(name):
    """The leaf's maps, cropped to it with its foot in the middle."""
    at = lambda f: f if os.path.exists(f) else os.path.join(LEAVES, 'parts', os.path.basename(f)); read = lambda m: np.asarray(Image.open(at(os.path.join(LEAVES, f'{name}_{m}.png'))).convert('RGBA' if m == 'albedo' else 'RGB')).astype(np.float32) / 255
    a, n, r, t = (read(m) for m in ('albedo', 'normal', 'roughness', 'translucency')); h, w = a.shape[:2]
    n_, lab, stat, _ = cv2.connectedComponentsWithStats((a[..., 3] > 0.4).astype(np.uint8)); blade = lab == 1 + int(np.argmax(stat[1:, cv2.CC_STAT_AREA])); a = a.copy(); a[..., 3] *= cv2.dilate(blade.astype(np.uint8), np.ones((3, 3), np.uint8)); ys, xs = np.nonzero(blade)   # (a loose end of the stalk stays behind)
    half = min(w // 2, int(max(w / 2 - xs.min(), xs.max() - w / 2)) + 6); y0, y1, x0, x1 = max(0, ys.min() - 5), min(h, ys.max() + 6), w // 2 - half, w // 2 + half
    return [m[y0:y1, x0:x1] for m in (a, n, r, t)]


def kite_round(on, up):
    """The smallest kite with its foot at the leaf's, its corners `up` of its height: { half: its half width, high }, both in lengths of the leaf."""
    h, w = on.shape; ys, xs = np.nonzero(on); y, x = (h - ys) / h, np.abs(xs + 0.5 - w / 2) / h; keep = y > 0.03; y, x = y[keep], x[keep]; best = None   # (the stalk's very end is as narrow as the kite there)
    for high in np.linspace(1.0, 1.6, 121):
        low = y <= up * high; half = max(float((x[low] * up * high / y[low]).max(initial=0)), float((x[~low] * (1 - up) * high / np.maximum(high - y[~low], 1e-6)).max(initial=0)))
        if best is None or half * high < best[0]: best = (half * high, half, high)
    return best[1] + 0.004, best[2]


def main():
    r = json.load(open(sys.argv[1], encoding='utf-8')); W, H = r.get('size', [2048, 1024]); cols = r['columns']; cw = W // len(cols); G = 8; out = [np.zeros((H, W, c), np.float32) for c in (4, 3, 3, 3)]; out[1][:] = (0.5, 0.5, 1); out[2][:] = 0.6
    for k, c in enumerate(cols):
        maps = leaf_of(c['of']); h, w = maps[0].shape[:2]; room = None
        if r.get('kite'): half, high = kite_round(maps[0][..., 3] > 0.4, r['kite']); room = (2 * half * h, high * h)
        s = min((cw - 2 * G) / (room[0] if room else w), (H - 2 * G) / (room[1] if room else h)); size = (int(w * s), int(h * s)); a, n, q, t = (cv2.resize(m, size, interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC) for m in maps)
        rng = np.random.default_rng(c.get('seed', 5 + k)); on = a[..., 3] > 0.4; rgb = to_linear(np.clip(a[..., :3], 0, 1)); lum = rgb @ LUM; broad = cv2.GaussianBlur(lum * on, (0, 0), size[0] * 0.09) / np.maximum(cv2.GaussianBlur(on.astype(np.float32), (0, 0), size[0] * 0.09), 1e-3)
        detail = np.clip(lum / np.maximum(broad, 1e-4), 0.45, 2.2); vein = smooth(1.1, 1.45, cv2.GaussianBlur(detail.astype(np.float32), (0, 0), 1.2)); field = np.ones((size[1], size[0], 1)) * np.array(c['mean'])
        if c.get('second'):
            edge = 1 - cv2.distanceTransform(on.astype(np.uint8), cv2.DIST_L2, 5) / max(1, 0.5 * size[0] * 0.8); m = c.get('margin', 0); where = (1 - m) * (0.7 * cloud(rng, size[1], size[0], size[0] * 0.07) + 0.4 * cloud(rng, size[1], size[0], size[0] * 0.02)) + m * 2.2 * (edge * 2 - 1)
            cut = np.quantile(where[on], 1 - c.get('patches', 0.4)); p = smooth(cut - 1.15, cut + 1.15, where)[..., None]; field = field * (1 - p) + np.array(c['second']) * p
        colour = field * (0.25 + 0.75 * detail[..., None])
        if c.get('veins'): colour = colour * (1 - 0.8 * vein[..., None]) + np.array(c['veins']) * 0.8 * vein[..., None]
        x, y = k * cw + (cw - size[0]) // 2, H - G - size[1]; box = (slice(y, y + size[1]), slice(x, x + size[0])); mean = colour[on].mean(0)
        full = np.zeros((H, cw, 3), np.float32); full[y:y + size[1], x - k * cw:x - k * cw + size[0]] = colour; inside = np.zeros((H, cw), np.float32); inside[y:y + size[1], x - k * cw:x - k * cw + size[0]] = on     # the leaf's colour runs on past its outline
        blur, weight = full * inside[..., None], inside
        for sigma in (3, 9, 27): b, m = cv2.GaussianBlur(full * inside[..., None], (0, 0), sigma), cv2.GaussianBlur(inside, (0, 0), sigma); take = (weight < 0.02) & (m > 0.004); blur[take] = b[take] / m[take][:, None]; weight = np.maximum(weight, take)
        blur[weight < 0.02] = mean; blur[inside > 0] = full[inside > 0]; out[0][:, k * cw:(k + 1) * cw, :3] = to_srgb(np.clip(blur, 0, 1)); out[0][box][..., 3] = a[..., 3]; out[1][box] = n; out[2][box] = q
        light = np.array(c.get('light', [0.6, 1, 0.2])); out[3][box] = np.clip(t * light, 0, 1); x0, y0, x1, y1 = x - 2, y - 2, x + size[0] + 2, y + size[1] + 2
        if room: x0, y0, x1, y1 = x + size[0] / 2 - room[0] * s / 2, y + size[1] - room[1] * s, x + size[0] / 2 + room[0] * s / 2, y + size[1]
        print(json.dumps({'uv': [round(v, 5) for v in (x0 / W, 1 - y1 / H, x1 / W, 1 - y0 / H)], 'widthRatio': round((x1 - x0) / (y1 - y0), 4), **({'long': round(size[1] / (y1 - y0), 4)} if room else {}), 'mean_linear': [round(float(v), 4) for v in mean]}))
    for m, name in zip(out, ('albedo', 'normal', 'roughness', 'translucency')): Image.fromarray((np.clip(m, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA' if name == 'albedo' else 'RGB').save(os.path.join(LEAVES, f"{r['name']}_seasons_{name}.png"), optimize=True)
    if '--sheet' in sys.argv:
        a = out[0]; g = np.array([0.62, 0.67, 0.72]); Image.fromarray((np.clip(a[..., :3] * a[..., 3:] + g * (1 - a[..., 3:]), 0, 1) * 255).astype(np.uint8)).save(sys.argv[sys.argv.index('--sheet') + 1], quality=92)


if __name__ == '__main__':
    main()
