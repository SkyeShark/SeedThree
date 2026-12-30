"""A seamless tile of old bare wood: what wind, ice and sun leave of a trunk that has lost its bark.

    python scripts/texture/weathered_wood.py scripts/texture/recipes/<name>.json [--preview check.jpg]

Needs Python 3 with numpy, opencv-python and pillow. A photograph near enough to show the grain shows a hand's breadth of it, and one that shows a
trunk shows no grain; so the tile is drawn, from what both show: `colours` are measured in the photographs the recipe names, the sizes below too.
Writes assets/bark/<name>_albedo.png, _normal.png and _roughness.png. The grain runs up the picture (v); everything wraps both ways.
  metres, size    the tile and its texels
  fibre           [width mm, length mm, depth mm] of the finest lines
  ridge           the same of the ridges the soft wood between has worn away from
  furrow          the same of the cracks; `furrows`: how much of the wood they take (0..1)
  meander         [how far (mm), over what length (mm)] the grain wanders from side to side
  colours         silver (bleached ridges), gold (sheltered wood), dark (in the cracks), sRGB; `gold`: how much of the wood is golden; `bands` [width, length] mm of
                  the streaks they lie in
  lum             the tile's mean brightness, linear
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse, json, os
import numpy as np
import cv2
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)


def linear(rgb):
    c = np.asarray(rgb, np.float32) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def encoded(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0.0031308) ** (1 / 2.4) - 0.055)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('recipe'); ap.add_argument('--preview'); o = ap.parse_args()
    R = json.load(open(o.recipe, encoding='utf-8')); n, mm = R['size'], R['metres'] * 1000; px = n / mm; rng = np.random.default_rng(R.get('seed', 4))
    fy, fx = np.meshgrid(np.fft.fftfreq(n), np.fft.rfftfreq(n), indexing='ij')

    def grain(wide, long):
        """Unit noise that wraps, its features about `wide` mm across the grain and `long` mm along it."""
        f = np.fft.rfft2(rng.standard_normal((n, n))) * np.exp(-2 * np.pi ** 2 * ((fx * wide * px * 0.42) ** 2 + (fy * long * px * 0.42) ** 2))
        a = np.fft.irfft2(f, s=(n, n)); a -= a.mean(); return (a / a.std()).astype(np.float32)

    smooth = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
    fibre, ridge, furrow = R['fibre'], R['ridge'], R['furrow']
    fine, finer = grain(fibre[0], fibre[1]), grain(fibre[0] * 0.5, fibre[1] * 0.6)
    broad, broader = grain(ridge[0], ridge[1]), grain(ridge[0] * 2.6, ridge[1] * 1.5)
    # a crack is where a smooth field runs through nothing: a long line, thin, that opens and closes
    line = np.abs(grain(furrow[0] * 9, furrow[1])); wide = furrow[0] / (furrow[0] * 9) * (0.6 + 0.8 * smooth(-0.6, 1.2, grain(furrow[0] * 14, furrow[1] * 0.4)))
    here = smooth(1 - 2 * R['furrows'], 1.4 - 2 * R['furrows'], grain(60, furrow[1] * 0.9))
    crack = (1 - smooth(wide * 0.35, wide * 1.6, line)) * here
    h = ridge[2] * (0.62 * broad + 0.5 * broader) + fibre[2] * (0.8 * fine + 0.5 * finer) - furrow[2] * crack
    bands = smooth(0.9 - 1.8 * R['gold'], 2.1 - 1.8 * R['gold'], grain(*R['bands']) + 0.45 * grain(R['bands'][0] * 0.35, R['bands'][1] * 0.7) - 0.35 * broad)
    # the grain wanders: the whole picture is drawn aside, row by row
    aside = R['meander'][0] * px * (0.8 * grain(90, R['meander'][1]) + 0.35 * grain(40, R['meander'][1] * 0.45))
    Y, X = np.mgrid[0:n, 0:n].astype(np.float32); X = X + aside
    def drawn(a):
        w = np.concatenate([a, a, a], 1); return cv2.remap(w, X + n, Y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    h, crack, bands, fine, finer, broad = (drawn(a.astype(np.float32)) for a in (h, crack, bands, fine, finer, broad))
    C = {k: linear(v) for k, v in R['colours'].items()}
    col = C['silver'] * (1 - bands[..., None]) + C['gold'] * bands[..., None]
    col = col * np.exp(0.10 * fine + 0.06 * finer + 0.075 * broad)[..., None]                       # the ridges bleach, the hollows keep their brown
    hollow = np.clip(smooth(0.0, -1.9, broad) * 0.26, 0, 1)[..., None]; col = col * (1 - hollow) + C['gold'] * 0.62 * hollow
    k = np.clip(crack, 0, 1)[..., None]; col = col * (1 - 0.92 * k) + C['dark'] * 0.92 * k
    col = np.maximum(col, 0.004); col *= R['lum'] / float((col @ LUM).mean())
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * px; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * px
    nrm = np.stack([-gx, gy, np.ones_like(h)], -1); steep = np.hypot(nrm[..., 0], nrm[..., 1]); nrm[..., :2] *= (np.minimum(steep, 1.6) / np.maximum(steep, 1e-5))[..., None]; nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    rough = np.clip(0.78 + 0.05 * fine - 0.05 * broad + 0.16 * crack - 0.06 * bands, 0.5, 1)
    stem = os.path.join(ROOT, 'assets', 'bark', R['name']); q = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    for name, a in (('albedo', encoded(col)), ('normal', nrm * 0.5 + 0.5), ('roughness', rough)):
        q(a).save(f'{stem}_{name}.png', optimize=True); print(f"  {R['name']}_{name}.png  {n}x{n}  {os.path.getsize(f'{stem}_{name}.png') / 1e6:.2f} MB")
    print('mean sRGB', (encoded(col).reshape(-1, 3).mean(0) * 255).round())
    if o.preview:
        light = np.clip(nrm @ np.array([-0.55, 0.35, 0.76]), 0, 1)[..., None]; q(np.tile(np.concatenate([encoded(col), encoded(col * light * 1.35)], 1), (1, 1, 1))).save(o.preview, quality=92)


if __name__ == '__main__':
    main()
