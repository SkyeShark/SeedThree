"""A picture stored with 256 colours of its own: found by k-means in CIE Lab, the error spread over the neighbours. A photographed leaf or flower looks the same at three times its size and takes a third of the room.

    python scripts/texture/palette.py picture.png [...]        rewrites them in place

Pictures with alpha keep colours of their own for their edges and for what lies under them (mip levels and other engines read that). Not for pictures whose every value counts, a height or a mask.
Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import os
import sys

import cv2
import numpy as np
from PIL import Image


def means(px, many, plain, seed=1):
    """the `many` colours that stand for these (n x 3, 0..255) best, as the eye counts (plain: as numbers, for normals)"""
    px = px[np.random.default_rng(seed).integers(0, len(px), min(len(px), 90000))].astype(np.float32); many = min(many, len(np.unique(px, axis=0))); lab = px if plain else cv2.cvtColor(px[None] / 255, cv2.COLOR_RGB2Lab)[0]; cv2.setRNGSeed(seed)
    _, _, c = cv2.kmeans(lab, many, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.05), 1, cv2.KMEANS_PP_CENTERS); c = c if plain else cv2.cvtColor(c[None], cv2.COLOR_Lab2RGB)[0] * 255; return np.clip(np.round(c), 0, 255).astype(np.uint8)


def nearest(px, colours):
    out = np.zeros(len(px), np.uint8); c = colours.astype(np.float32)
    for i in range(0, len(px), 20000): out[i:i + 20000] = ((px[i:i + 20000, None].astype(np.float32) - c[None]) ** 2).sum(-1).argmin(1)
    return out


def spread(rgb, colours):
    p = Image.new('P', (1, 1)); p.putpalette(list(np.vstack([colours, np.repeat(colours[:1], 256 - len(colours), 0)]).ravel())); return np.asarray(Image.fromarray(rgb).quantize(palette=p, dither=Image.Dither.FLOYDSTEINBERG))


def save(path, a, plain=False):
    """`a`: height x width x 3 or 4, bytes"""
    rgb = np.ascontiguousarray(a[..., :3])
    if a.shape[2] == 3: colours = means(rgb.reshape(-1, 3), 256, plain); index, alpha = spread(rgb, colours), None
    else:
        al = a[..., 3]; inner, edge, none = al >= 250, (al > 4) & (al < 250), al <= 4; c1, c2, c3 = means(rgb[inner], 200, plain), means(rgb[edge], 8, plain) if edge.any() else np.zeros((0, 3), np.uint8), means(rgb[none], 16, plain) if none.any() else np.zeros((0, 3), np.uint8); steps = np.array([40, 92, 128, 170, 220]); colours = np.vstack([c1, np.repeat(c2, len(steps), 0), c3]); alpha = np.concatenate([np.full(len(c1), 255), np.tile(steps, len(c2)), np.zeros(len(c3))]).astype(np.uint8)
        index = np.zeros(al.shape, np.uint8); index[inner] = np.minimum(spread(rgb, c1)[inner], len(c1) - 1)
        if edge.any(): index[edge] = len(c1) + nearest(rgb[edge], c2).astype(int) * len(steps) + np.abs(al[edge][:, None].astype(int) - steps).argmin(1)
        if none.any(): index[none] = len(c1) + len(c2) * len(steps) + nearest(rgb[none], c3)
    im = Image.fromarray(index, 'P'); im.putpalette(list(colours.ravel()) + [0] * (768 - colours.size)); im.save(path, optimize=True, **({'transparency': alpha.tobytes()} if alpha is not None else {}))


if __name__ == '__main__':
    for f in sys.argv[1:]:
        im = Image.open(f); before, a = os.path.getsize(f), np.asarray(im.convert('RGBA' if im.mode in ('RGBA', 'P') and ('transparency' in im.info or im.mode == 'RGBA') else 'RGB')); save(f, a, '_normal' in f or '_orm' in f); e = np.asarray(Image.open(f).convert('RGB'), np.float32) - a[..., :3]; on = a[..., 3] > 128 if a.shape[2] == 4 else np.ones(a.shape[:2], bool); print(f"{os.path.basename(f)}: {before // 1024} -> {os.path.getsize(f) // 1024} kB, off by {np.sqrt((e[on] ** 2).mean()):.1f} of 255")
