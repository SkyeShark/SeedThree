"""The skin of a herb's stem, as it is in summer and as it stands dry in winter, side by side in one picture that wraps.

    python scripts/texture/stem_skin.py scripts/texture/recipes/<name>_stem.json [--look sheet.jpg]

A stem as thick as a finger is a small trunk: between its two edges in a photograph lies nearly half of its round. Each skin is taken from there, unrolled, without the light on it, and quilted (Efros and Freeman
2001, as bark_tile_from_photo.py does it) to go once round the stem and wrap up and down. Its relief is built: the fine ribs along the stem are found as lines and stand up, dark cracks lie deep, down is a little noise.
Out come assets/bark/<name>_albedo.png, _normal.png and _roughness.png: the skins side by side, each as wide as once round the stem. A species wears one of them by
params.barkAtlas { regionU: 1 / n, tilesAround: 1, tileAspect } (the left one; below 0 the picture runs the other way round, and the last one shows).

The recipe: "size": [width, height] (texels, all skins together), "photos", and "skins", each with
  photo, left, right   the two edges of a straight piece of stem in the photograph's pixels, from above down; `zoom` [x0, y0, z]: read off a piece of it that begins at x0, y0 and is drawn z times as large
  thick_mm             how thick the stem is there
  colour               its mean colour (sRGB); `clear`: how strongly its pattern shows (1 as it is)
  ribs, cracks, down   mm: how high the ribs, how deep the cracks, how rough the down; rough: its roughness
  patch_mm, seed       how large the pieces are that it is quilted from
Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bark_tile_from_photo import quilt, seam_wrap
from compose_shoots import smooth, to_linear, to_srgb
from palette import save
from small_leaves import LUM, fetch, sampled

BARK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'bark'); SIDE = np.radians(66)      # so far round from its middle a stem is still seen
wrapped = lambda a, sx, sy: cv2.GaussianBlur(np.tile(a, (3, 3)), (0, 0), sigmaX=sx, sigmaY=sy)[a.shape[0]:2 * a.shape[0], a.shape[1]:2 * a.shape[1]]


def skin(photo, r, W, H):
    """one skin, W x H texels: linear colour, height (mm)"""
    z = r.get('zoom'); at = lambda k: np.float64(r[k]) / z[2] + np.float64(z[:2]) if z else np.float64(r[k]); a, b = at('left'), at('right'); round_ = np.pi * r['thick_mm']; fine = W / round_                     # texels to a millimetre
    t = np.linspace(0, 1, 60); run = lambda p: np.stack([np.interp(t, np.linspace(0, 1, len(p)), p[:, k]) for k in (0, 1)], -1); a, b = run(a), run(b); wide = np.linalg.norm(a - b, axis=1).mean(); long = np.linalg.norm(np.diff((a + b) / 2, axis=0), axis=1).sum(); scale = r['thick_mm'] / wide          # mm to a pixel
    h, w = round(long * scale * fine), round(2 * SIDE * r['thick_mm'] / 2 * fine); v, g = np.meshgrid(np.linspace(0, 1, h), np.linspace(-SIDE, SIDE, w), indexing='ij'); A = np.stack([np.interp(v, t, a[:, k]) for k in (0, 1)], -1); B = np.stack([np.interp(v, t, b[:, k]) for k in (0, 1)], -1); s = (0.5 + 0.5 * np.sin(g))[..., None]; P = A * (1 - s) + B * s
    rgb = sampled(photo, P[..., 0], P[..., 1], 1 / (fine * scale)).astype(np.float32); lg = np.log(np.maximum(rgb, 1e-4))
    lg = lg - cv2.GaussianBlur(np.median(lg, 0)[None].repeat(3, 0), (0, 0), sigmaX=w * 0.03, sigmaY=0.01)[:1] ; lg = lg - cv2.GaussianBlur(lg, (0, 0), sigmaX=w * 0.3, sigmaY=h * 0.12, borderType=cv2.BORDER_REFLECT) * 0.85; src = lg * r.get('clear', 1)
    patch = min(round(r.get('patch_mm', 6) * fine), min(h, w) - 2); over = max(4, patch // 3); q = quilt(np.exp(src).astype(np.float32), H + over, W + over, patch, over, r.get('seed', 7)); q = seam_wrap(seam_wrap(q, over, 1), over, 0)[:H, :W]
    q = q * (to_linear(np.float32(r['colour']) / 255) / q.reshape(-1, 3).mean(0)); tone = np.log(np.maximum(q @ LUM, 1e-4)).astype(np.float32); rng = np.random.default_rng(r.get('seed', 7)); zed = np.zeros((H, W), np.float32)
    line = wrapped(tone, 0.16 * fine, 1.6 * fine) - wrapped(tone, 0.7 * fine, 1.6 * fine); rib = np.clip(line / max(1e-6, 2.2 * line.std()), -1, 1); zed += r.get('ribs', 0.05) * rib
    if r.get('cracks'): d = tone - wrapped(tone, 0.5 * fine, 1.2 * fine); zed -= r['cracks'] * wrapped(smooth(-d / max(1e-6, 2.4 * d.std())).astype(np.float32), 0.7, 1.0)
    if r.get('down'): n = wrapped(rng.standard_normal((H, W)).astype(np.float32), 0.8, 1.4); zed += r['down'] * n / n.std()
    return q, zed, fine


def main():
    file = sys.argv[1]; r = json.load(open(file, encoding='utf-8')); (W, H), many = r['size'], len(r['skins']); photos = {k: fetch(p) for k, p in r['photos'].items()}; rgb, nrm, rough = [], [], []
    for s in r['skins']:
        q, z, fine = skin(photos[s['photo']].astype(np.float32), s, W // many, H); dx, dy = ((np.roll(z, -1, k) - np.roll(z, 1, k)) * 0.5 * fine for k in (1, 0)); n = np.stack([-dx, dy, np.ones_like(z)], -1)
        rgb.append(q); nrm.append(n / np.linalg.norm(n, axis=-1, keepdims=True)); rough.append(np.full((H, W // many), s.get('rough', 0.7), np.float32)); print(f"{s['photo']:8} once round is {np.pi * s['thick_mm']:.1f} mm, the picture {H / fine:.1f} mm high, mean sRGB {np.round(to_srgb(q.reshape(-1, 3).mean(0)) * 255).astype(int).tolist()}")
    byte = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8); stem = os.path.join(BARK, r['name']); c, n = np.hstack(rgb), np.hstack(nrm)
    save(stem + '_albedo.png', byte(to_srgb(c))); save(stem + '_normal.png', byte(n * 0.5 + 0.5), True); Image.fromarray(byte(np.hstack(rough))).convert('RGB').save(stem + '_roughness.png', optimize=True); print('tileAspect', H / (W // many))
    if '--look' in sys.argv: L = np.float32([-0.7, 0.2, 0.6]); s = np.clip(n @ (L / np.linalg.norm(L)), 0, 1)[..., None]; Image.fromarray(np.vstack([np.tile(byte(to_srgb(c)), (2, 2, 1)), np.tile(byte(to_srgb(c * (0.3 + s))), (2, 2, 1))])).save(sys.argv[sys.argv.index('--look') + 1], quality=92)


if __name__ == '__main__':
    main()
