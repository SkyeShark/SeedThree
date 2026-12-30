"""A flower spike, a twig or a leaf photographed against clear sky, cut out by the sky's own colour and turned upright.

    python scripts/texture/cut_from_sky.py scripts/texture/recipes/<part>.json [--preview out.png]

Writes assets/leaves/<name>_albedo.png (RGBA: foot at the middle of the lower edge, tip above); derive the other maps from it as for any
leaf card (README, "Adding a species"). The recipe:

    { "name": "ocotillo_flowers_a", "species": "...", "source": { "url", "file", "page", "license", "note" },
      "foot": [600, 1420], "tip": [1520, 320],   where the part begins and ends in the photo (x right, y down)
      "wide": 0.22,                              how far it reaches from the line between them, of its length
      "size": [512, 1024],                       the picture's width and height
      "soft": [0.06, 0.16],                      how far a colour is from the sky's where it begins to be the plant, and where it is all plant
      "mean": [0.35, 0.05, 0.03],                its mean colour (linear); left out: as photographed
      "erase": [ [[x, y], ...], ... ],           what else stands before the sky there
      "keep": 400 }                              pieces of fewer pixels than this go

1. The sky is not one colour: a smooth surface (second order) is laid through its pixels, which are found as the bluest and calmest, and again
   through those near it.
2. What differs from that surface is the plant, softly at its edges. The sky's share in those edges is taken out of their colour.
3. The part is turned upright, and its colour pushed out past the cut, so that no blue shows along the margin.

Needs Python 3 with numpy, opencv-python and pillow.
"""
import json
import os
import sys
import urllib.request

import cv2
import numpy as np
from PIL import Image, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LEAVES = os.path.join(ROOT, 'assets', 'leaves')


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def photo(source):
    path = os.path.join(LEAVES, 'sources', source['file'])
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(source['url'], headers={'User-Agent': 'texture-photo-fetch/1.0'}), timeout=120) as r, open(path, 'wb') as f:
            f.write(r.read())
    return np.asarray(ImageOps.exif_transpose(Image.open(path)).convert('RGB'), np.float32) / 255


def sky_of(image):
    """the sky behind everything: a second-order surface through the pixels that are sky"""
    h, w = image.shape[:2]
    small = cv2.resize(image, (320, max(8, round(320 * h / w))), interpolation=cv2.INTER_AREA)
    y, x = np.mgrid[0:small.shape[0], 0:small.shape[1]].astype(np.float32)
    base = lambda x, y: np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], -1)
    A = base(x / small.shape[1], y / small.shape[0]).reshape(-1, 6)
    C = small.reshape(-1, 3)
    calm = cv2.blur(np.abs(small - cv2.blur(small, (7, 7))).max(-1), (7, 7)).reshape(-1)
    blue = (small[..., 2] - small[..., 0]).reshape(-1)
    on = (blue > np.quantile(blue, 0.45)) & (calm < np.quantile(calm, 0.6))
    for _ in range(6):
        fit, *_ = np.linalg.lstsq(A[on], C[on], rcond=None)
        far = np.abs(A @ fit - C).max(-1)
        on = far < max(0.02, 2.2 * np.median(far[on]))
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    return (base((X + 0.5) / w, (Y + 0.5) / h) @ fit).astype(np.float32)


def filled(rgb, alpha):
    """the plant's own colour everywhere, nearest first (a pyramid of its weighted means)"""
    out, done = rgb.copy(), alpha > 0.5
    c, w = rgb * done[..., None], done.astype(np.float32)
    while w.shape[0] > 2 and w.shape[1] > 2:
        c, w = cv2.pyrDown(c), cv2.pyrDown(w)
        up = lambda m: cv2.resize(m, (rgb.shape[1], rgb.shape[0]), interpolation=cv2.INTER_LINEAR)
        have = up(w)
        take = ~done & (have > 0.004)
        out[take] = (up(c) / np.maximum(have, 1e-6)[..., None])[take]
        done |= take
    return out


def main():
    args = sys.argv[1:]
    preview = args.pop(args.index('--preview') + 1) if '--preview' in args else None
    recipe = json.load(open(args[0], encoding='utf-8'))
    image = photo(recipe['source'])
    sky = sky_of(image)
    low, high = recipe.get('soft', [0.06, 0.16])
    differs = np.sqrt((((image - sky) * [1.0, 1.0, 0.8]) ** 2).sum(-1))
    alpha = smooth((differs - low) / (high - low))
    for hole in recipe.get('erase', []):
        cv2.fillPoly(alpha, [np.int32(np.round(hole))], 0.0)
    count, label, stats, _ = cv2.connectedComponentsWithStats((alpha > 0.35).astype(np.uint8))
    few = np.flatnonzero(stats[:, cv2.CC_STAT_AREA] < recipe.get('keep', 400))
    alpha[np.isin(label, few[few > 0])] = 0
    a = alpha[..., None]
    rgb = to_linear(np.where(a > 0.02, np.clip((image - (1 - a) * sky) / np.maximum(a, 0.25), 0, 1), image))
    rgb = filled(rgb.astype(np.float32), alpha)
    # upright: foot at the lower middle, tip above
    foot, tip, (W, H) = np.float32(recipe['foot']), np.float32(recipe['tip']), recipe.get('size', [512, 1024])
    long = float(np.linalg.norm(tip - foot))
    way = (tip - foot) / long
    side = np.float32([-way[1], way[0]])
    step = max(long / (H * 0.985), 2 * recipe.get('wide', 0.25) * long / (W * 0.985))
    X, Y = np.meshgrid(np.arange(W) + 0.5, np.arange(H) + 0.5)
    along, across = (H - 1 - Y) * step, (X - W / 2) * step
    at = [(foot[k] + way[k] * along + side[k] * across - 0.5).astype(np.float32) for k in (0, 1)]
    blur = max(0.0, 0.5 * step - 0.5)
    ready = lambda m: cv2.GaussianBlur(m, (0, 0), blur) if blur > 0.2 else m
    cut = np.clip(cv2.remap(ready(alpha.astype(np.float32)), *at, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0), 0, 1)
    cut[(along > long * 1.01) | (np.abs(across) > recipe.get('wide', 0.25) * long)] = 0
    cut[:2] = cut[-1:] = 0
    cut[:, :2] = cut[:, -2:] = 0
    colour = filled(cv2.remap(ready(rgb), *at, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), cut)
    on = cut > 0.5
    if recipe.get('mean'):
        colour *= np.float32(recipe['mean']) / colour[on].mean(0)
    byte = lambda m: np.clip(np.round(m * 255), 0, 255).astype(np.uint8)
    out = os.path.join(LEAVES, recipe['name'] + '_albedo.png')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    Image.fromarray(np.dstack([byte(to_srgb(colour)), byte(cut)]), 'RGBA').save(out, optimize=True)
    print(json.dumps({'name': recipe['name'], 'cover': round(float(on.mean()), 3), 'mean_linear': [round(float(v), 4) for v in colour[on].mean(0)], 'widthRatio': round(W / H, 4)}))
    if preview:
        ground = np.float32([0.75, 0.75, 0.8])
        Image.fromarray(byte(to_srgb(colour * cut[..., None] + ground * (1 - cut[..., None])))).save(preview)


if __name__ == '__main__':
    main()
