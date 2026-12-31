"""Relief for a photographed bark tile: deep fissures, thick plates that lie over one another, layered flakes.

    python scripts/texture/bark_tile_from_photo.py scripts/texture/recipes/<bark>.json
    python scripts/texture/bark_relief.py          scripts/texture/recipes/<bark>.json [--preview relit.jpg]

Needs Python 3 with opencv-python, numpy and pillow. derive-pbr.mjs reads a tile's brightness as its height, which gives a
shallow, even grain. A bark of thick plates needs more: its fissures are the darkest thing in the photo but no deeper to
that script than a dark stain, and its plates, all about equally bright, come out level. This script reads the tile that
bark_tile_from_photo.py has just written, evens its colour, and writes all three maps: assets/bark/<name>_albedo.png,
_normal.png and _roughness.png. A tile it has evened is marked in the file, so running it again redoes the relief only.
With `even`: false in the recipe's `relief` the colour stays as it was cut.

The photo must be lit head-on where the tile is cut. In light from the side every plate has a bright and a dark edge, and
those edges would stay painted in the colour, lit from one side for ever. The script measures this: it compares the two
sides of the fissures and prints how strongly the light's direction shows. Below about 0.15 it is lost in the bark's own
chance; if it is more, take the tile from another part of the trunk (the recipe's `trunk` and `band`).

The relief, in millimetres (the recipe's `relief` block holds the numbers, the tile's size in metres with them):
- fissures: the darkest places at the scale of a crack, `depth_mm` deep, with steep walls and a floor, deeper where wide
- plates: the pieces of bark between the fissures (a watershed on the brightness), each at a height and a tilt of its own,
  so that they lie over one another; the paler ones, whose skin is freshest, stand a little higher
- flakes and grain: the finer light and dark on the plates, as steps between their layers
- skin: { scan, finer_mm, much }: the plates' own fine roughness, which light and dark in a photograph do not tell, from the
  measured relief of a like bark (`scan` as in bark_from_scan.py): what is finer than `finer_mm` in it, `much` times (1 as
  measured). Flakes and grain can then be small.
The normals are taken at the tile's true size, so a `strength` of 1 is the real bark's steepness. Everything wraps.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse, json, os
import numpy as np
import cv2
from PIL import Image, PngImagePlugin

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)


def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0.04045) + 0.055) / 1.055) ** 2.4).astype(np.float32)


def lin_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0.0031308) ** (1 / 2.4) - 0.055).astype(np.float32)


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, sigma):
    """Gaussian blur that wraps round the tile (done on its spectrum, so any width costs the same)."""
    h, w = a.shape[:2]
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.rfftfreq(w)[None]
    g = np.exp(-2 * (np.pi * sigma) ** 2 * (fx ** 2 + fy ** 2))
    if a.ndim == 3:
        return np.stack([np.fft.irfft2(np.fft.rfft2(a[:, :, k]) * g, s=(h, w)) for k in range(a.shape[2])], 2).astype(np.float32)
    return np.fft.irfft2(np.fft.rfft2(a) * g, s=(h, w)).astype(np.float32)


def slopes(z):
    """The height's slope to the right and downward, per texel (Scharr, wrapping round the tile)."""
    p = np.pad(z, 1, mode='wrap').astype(np.float32)
    return cv2.Scharr(p, cv2.CV_32F, 1, 0)[1:-1, 1:-1] / 32, cv2.Scharr(p, cv2.CV_32F, 0, 1)[1:-1, 1:-1] / 32


def light_shows(log, cracks):
    """How strongly the light's direction shows (0 = lit head-on), and that direction (x right, y down). `cracks` is a
    shape, 1 in a fissure: of a fissure's two sides, the one that falls away toward the sun looks at it and is bright."""
    band = blur(log, 0.8) - blur(log, 10.0)
    gx, gy = slopes(-blur(cracks, 1.6))
    A = np.array([[(gx * gx).sum(), (gx * gy).sum()], [(gx * gy).sum(), (gy * gy).sum()]])
    v = -np.linalg.solve(A, np.array([(gx * band).sum(), (gy * band).sum()]))
    k = float(np.hypot(*v))
    return k, v / max(k, 1e-9)


def even(tile, r, mm):
    """The tile's colour without its drift between warm and cool or the sky's blue in the fissures, its fissures no blacker
    than bark in shade is (the engine darkens them again), at the recipe's mean colour and brightness."""
    tint = tile / np.maximum(tile @ LUM, 1e-4)[:, :, None]
    col = tile * (tint.reshape(-1, 3).mean(0) / np.maximum(blur(tint, 30 / mm), 1e-3)) ** 0.8
    y = np.maximum(col @ LUM, 1e-5)
    k = 0.85 * (1 - smooth(0.12, 0.55, y / float(np.median(y))))[:, :, None]             # shadow is lit by the sky alone
    col = col * (1 - k) + y[:, :, None] * tint.reshape(-1, 3).mean(0) * np.array([1.06, 1, 0.9], np.float32) * k
    floor = r['relief'].get('floor', 0.12) * float(np.median(y))
    col = col * ((y + floor * np.exp(-y / floor)) / y)[:, :, None]
    want = srgb_to_lin(np.array(r['white_balance'], np.float32) / 255)
    col = col * (want / np.maximum(col.reshape(-1, 3).mean(0), 1e-5))
    return col * (r['lum'] / float((col @ LUM).mean()))


def relief(col, R, mm):
    """The height in millimetres and how deep each texel lies in a fissure (0..1); `mm` is a texel's size."""
    h, w = col.shape[:2]
    px = 1 / mm                                                          # texels per millimetre
    log = np.log(np.maximum(col @ LUM, 1e-4))
    log = log - blur(log, 40 * px)
    crack = blur(log, 0.35 * px)
    lo, hi = np.percentile(crack, R.get('fissure', [6, 26]))
    deep = 1 - smooth(lo, hi, crack)
    deep = np.clip(deep * (0.55 + 0.9 * smooth(0.15, 0.6, blur(deep, 1.6 * px))), 0, 1)

    # the plates: flooded from their brightest middles until they meet in the fissures. Worked out on a tile with a margin
    # of itself all round; a plate cut by the edge gets its height and tilt from where its middle lies in the tile, so that
    # its two halves agree
    pad = int(40 * px)
    ridge = np.pad(blur(crack, 1.2 * px) - 1.2 * deep, pad, mode='wrap')
    reach = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(9 * px) | 1, int(22 * px) | 1))
    tops = cv2.dilate((ridge >= cv2.dilate(ridge, reach) - 1e-6).astype(np.uint8), np.ones((3, 3), np.uint8))
    count, marks, _, middle = cv2.connectedComponentsWithStats(tops)
    a, b = np.percentile(crack, [1, 99])
    view = np.pad(np.clip((crack - a) / (b - a), 0, 1), pad, mode='wrap')
    marks = cv2.watershed(np.repeat((255 - view * 255).astype(np.uint8)[:, :, None], 3, 2), marks.astype(np.int32))
    marks = np.where(marks < 1, cv2.dilate(marks.astype(np.float32), np.ones((3, 3), np.uint8)).astype(np.int32), marks)
    cx, cy = middle[:, 0], middle[:, 1]
    iy, ix = (np.floor(cy).astype(int) - pad) % h, (np.floor(cx).astype(int) - pad) % w
    own = np.random.default_rng(R.get('seed', 5)).uniform(-1, 1, (3, h, w))
    pale = blur(log, 3 * px)
    stand = 0.6 * own[0, iy, ix] + 0.4 * np.clip(pale[iy, ix] / (pale.std() + 1e-6), -2, 2)
    lean = np.tan(np.radians(R.get('tilt_deg', 6)))
    Y, X = np.mgrid[0:h + 2 * pad, 0:w + 2 * pad]
    slant = np.clip((X - cx[marks]) * own[1, iy, ix][marks] + 0.5 * (Y - cy[marks]) * own[2, iy, ix][marks], -18 * px, 18 * px)
    plate = R.get('plate_mm', 1.6) * stand[marks] + lean * mm * slant
    plate = blur(plate[pad:-pad, pad:-pad].astype(np.float32), 0.45 * px)

    flakes = blur(log, 0.45 * px) - blur(log, 3.0 * px)
    grain = log - blur(log, 1.2 * px)
    z = -R.get('depth_mm', 7) * deep + plate + R.get('flake_mm', 1.3) * np.clip(flakes, -0.8, 0.6) + R.get('grain_mm', 0.18) * np.clip(grain, -0.6, 0.6)
    return z.astype(np.float32), deep, light_shows(log, 1 - smooth(np.percentile(crack, 5), np.percentile(crack, 20), crack))


def skin(R, size, mm, source):
    """The fine relief of a measured bark, in millimetres, laid over the tile a whole number of times at (very nearly) its size."""
    from bark_from_scan import fetch, scaled, summed                                          # (which takes its sums from here)
    K = R['skin']; wide, high = K['scan']['metres']; n, m = (max(1, round(R['metres'] / k)) for k in (wide, high))
    s = scaled(fetch(K['scan'], source), size // n, size // m)['slope']; s = np.tile(s, (m + 1, n + 1, 1))[:size, :size]
    z = summed(s, mm); return (z - blur(z, K.get('finer_mm', 12) / mm / 5.3)) * K.get('much', 1.0)


def normal_map(z, mm, strength, steepest):
    """Tangent-space normals (green up) at the relief's true steepness, times `strength`, bending off below `steepest`."""
    gx, gy = slopes(z)
    n = np.stack([-gx * strength / mm, gy * strength / mm, np.ones_like(z)], 2)
    s = np.hypot(n[:, :, 0], n[:, :, 1])
    n[:, :, :2] *= (steepest * np.tanh(s / steepest) / np.maximum(s, 1e-6))[:, :, None]
    return n / np.linalg.norm(n, axis=2, keepdims=True)


def relit(col, n, toward):
    """A plain look at the finished maps: a sun toward `toward` (x right, y up, z out of the bark) and an even sky."""
    v = np.array(toward, np.float32)
    d = np.clip(n @ (v / np.linalg.norm(v)), 0, 1)[:, :, None]
    return col * (d * np.array([2.7, 2.5, 2.2], np.float32) + np.array([0.22, 0.26, 0.33], np.float32) * (0.55 + 0.45 * n[:, :, 2:]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('recipe')
    ap.add_argument('--preview', help='also save the finished bark lit from the left and from the right')
    ap.add_argument('--source', default=os.path.join(ROOT, 'assets', 'bark', 'source'), help='where scans are kept (for `skin`)')
    ap.add_argument('--into', default=os.path.join(ROOT, 'assets', 'bark'), help='where the three maps go')
    o = ap.parse_args()
    r = json.load(open(o.recipe, encoding='utf-8'))
    R = r['relief']
    stem = os.path.join(ROOT, 'assets', 'bark', r['name'])
    im = Image.open(stem + '_albedo.png')
    col = srgb_to_lin(np.asarray(im.convert('RGB'), np.float32) / 255)
    mm = R['metres'] * 1000 / col.shape[1]
    if im.info.get('colour') != 'evened' and R.get('even', True):
        col = even(col, r, mm)
    z, deep, (shows, way) = relief(col, R, mm)
    if 'skin' in R:                                                                          # (less of it down in the fissures)
        z = z + skin(R, col.shape[1], mm, o.source) * (1 - 0.6 * deep)
    n = normal_map(z, mm, R.get('strength', 1.0), R.get('steepest', 1.8))
    y = np.maximum(col @ LUM, 1e-4) / float(np.median(col @ LUM))
    # dry cork is rough; the plates' pale outer skin is a little smoother, the fissures rougher still
    rough = np.clip(R.get('rough', 0.92) - 0.12 * smooth(1.0, 1.9, blur(y, 0.8 / mm)) * (1 - deep) + 0.05 * deep - 0.03 * np.clip(np.log(y), -1, 1), 0.7, 0.98)
    mark = PngImagePlugin.PngInfo()
    mark.add_text('colour', 'evened')
    for name, a in (('albedo', lin_to_srgb(col)), ('normal', n * 0.5 + 0.5), ('roughness', rough)):
        path = os.path.join(o.into, f"{r['name']}_{name}.png")
        Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path, optimize=True, pnginfo=mark if name == 'albedo' else None)
        print(f"  {os.path.basename(path)}  {os.path.getsize(path) / 1e6:.2f} MB")
    slope = np.degrees(np.arccos(np.clip(n[:, :, 2], 0, 1)))
    print(f"mean luminance {float((col @ LUM).mean()):.3f}; relief {np.percentile(z, 99) - np.percentile(z, 1):.1f} mm, slopes {np.median(slope):.0f} degrees in the middle, {np.percentile(slope, 95):.0f} at the walls")
    print(f"the light's direction shows at {shows:.2f} ({way[0]:+.2f} right, {-way[1]:+.2f} up)" + (': lit head-on' if shows < 0.15 else ': LIT FROM THE SIDE, cut the tile elsewhere'))
    if o.preview:
        both = [relit(col, n, (x, 0.35, 0.55)) for x in (-0.75, 0.75)]
        Image.fromarray((lin_to_srgb(np.concatenate(both, 1)) * 255 + 0.5).astype(np.uint8)).save(o.preview, quality=92)


if __name__ == '__main__':
    main()
