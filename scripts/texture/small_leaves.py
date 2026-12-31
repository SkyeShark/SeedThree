"""Small leaves of one species, each traced on a photograph, upright side by side in one picture, their relief built from their shape.

    python scripts/texture/small_leaves.py scripts/texture/recipes/<name>_leaves.json [--look out.jpg]

Desert shrubs have leaves of half a centimetre to three: too small for a picture each (leaf_card_from_photo.py), and too much like whatever
stands behind them, their own kind, for a cut by colour. Their outlines are traced by hand on CC0 photographs, a few leaves of each species, and
compose_twigs.py grows whole twigs from them. Out come, in assets/leaves/parts/ (they only serve to make others):

    <name>_leaves_albedo.png, _normal.png, _roughness.png, _translucency.png

and, printed, each leaf's rectangle in it. The recipe:

    { "name": "sagebrush",
      "photos": { "hand": { "url": ..., "file": ..., "page": ..., "license": "CC0" }, ... },   fetched once into assets/leaves/sources/;
                                             "balance": [r, g, b]: its colours times these (linear), if it was taken in blue shade
      "cell": [256, 512],                    a leaf's place in the picture, pixels; as many side by side as `across` says
      "across": 4,
      "leaves": [ { "photo": "hand", "outline": [[x, y], ...], "foot": [x, y], "tip": [x, y],     in the photograph's pixels
                    "veins": [[[x, y], ...], ...],             lines along which a vein runs (left out: one from the foot to the tip; []: none)
                    "long_mm": 22, "mirror": false, "note": ... }, ... ],      mirror: the same leaf as the other hand of a pair;
                                             "inside": so many texels within its outline its colour begins, beyond that it is carried out (2);
                                             a flower or a fruit is traced and cut the same way; "light", "relief", "gloss", "through": its own, else as below
      "bark": [ { "photo": ..., "line": [[x, y], ...], "wide": 20, "long_mm": 60 }, ... ],   a piece of twig followed along its middle, `wide` pixels
      "light": 0.8,                          how much of the broad shading is divided out (0 to 1)
      "relief": { "thick_mm": 0.5, "rim_mm": 0.7, "vein_mm": 0.1, "vein_wide_mm": 0.35, "hollow_mm": 0.2, "rolled_mm": 0 },
                                             how thick a leaf is and how wide its rounded margin; how high its veins stand (below 0: sunk) and how wide;
                                             how deep it is hollowed along its middle; how far its margin is rolled up into a rib; `ball_mm`: a
                                             bud or a fruit that stands up so high
      "gloss": 0.9, "through": 0.35 }        roughness, and how much light comes through

The colour is the photograph's own, the relief comes from the outline and the veins at the leaf's true size, never from its light and dark.
Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import json
import os
import sys
import urllib.request

import cv2
import numpy as np
from PIL import Image, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compose_shoots import LEAVES, filled, smooth, to_linear, to_srgb

LUM = np.float32([0.2126, 0.7152, 0.0722])
FILL = 0.955                                                             # the share of its cell's height a leaf takes


def fetch(src):
    folder = os.path.join(LEAVES, 'sources')
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, src['file'])
    if not os.path.exists(path):
        req = urllib.request.Request(src['url'], headers={'User-Agent': 'texture-photo-fetch/1.0'})
        with urllib.request.urlopen(req, timeout=120) as r, open(path, 'wb') as f:
            f.write(r.read())
    return to_linear(np.asarray(ImageOps.exif_transpose(Image.open(path)).convert('RGB'), np.float32) / 255).astype(np.float32)


def curve(points, closed, per=10):
    """a smooth line through hand-set points (Catmull-Rom, its speed by the root of the distance: no loops at close pairs)"""
    P = np.float64(points)
    n = len(P)
    if n < 3:
        return P
    at = (lambda i: P[i % n]) if closed else (lambda i: P[i] if 0 <= i < n else (2 * P[0] - P[1] if i < 0 else 2 * P[-1] - P[-2]))
    out = []
    for i in range(n if closed else n - 1):
        a, b, c, d = at(i - 1), at(i), at(i + 1), at(i + 2)
        t0 = 0.0
        t1 = t0 + max(1e-3, np.linalg.norm(b - a) ** 0.5)
        t2 = t1 + max(1e-3, np.linalg.norm(c - b) ** 0.5)
        t3 = t2 + max(1e-3, np.linalg.norm(d - c) ** 0.5)
        t = np.linspace(t1, t2, per, endpoint=False)[:, None]
        A1 = (t1 - t) / (t1 - t0) * a + (t - t0) / (t1 - t0) * b
        A2 = (t2 - t) / (t2 - t1) * b + (t - t1) / (t2 - t1) * c
        A3 = (t3 - t) / (t3 - t2) * c + (t - t2) / (t3 - t2) * d
        B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2
        B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
        out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    if not closed:
        out.append(P[-1:])
    return np.concatenate(out)


def drawn(shape, lines, closed=False, over=4):
    """lines or an outline as coverage, 0 to 1"""
    h, w = shape
    big = np.zeros((h * over, w * over), np.uint8)
    pts = [np.round(l * over * 16).astype(np.int32) for l in lines]
    if closed:
        cv2.fillPoly(big, pts, 255, cv2.LINE_8, 4)
    else:
        cv2.polylines(big, pts, False, 255, over, cv2.LINE_8, 4)
    return cv2.resize(big, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def sampled(photo, X, Y, step):
    """the photograph at these places, `step` of its pixels apart"""
    if step > 1.2:
        photo = cv2.GaussianBlur(photo, (0, 0), 0.42 * step)
    return np.maximum(cv2.remap(photo, X.astype(np.float32) - 0.5, Y.astype(np.float32) - 0.5, cv2.INTER_CUBIC if step < 1 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), 0)


def leaf(photo, r, recipe, cell):
    W, H = cell
    foot, tip = np.float64(r['foot']), np.float64(r['tip'])
    long = np.linalg.norm(tip - foot)
    way = (tip - foot) / long
    side = np.float64([-way[1], way[0]])                                 # to the right of the upright leaf (x right, y down)
    base = H * (0.5 + FILL / 2)
    step = long / (H * FILL)                                             # the photograph's pixels in one of ours
    reach = (np.float64(r['outline']) - foot) @ side                      # (a leaf that curves aside stands in the middle of its cell all the same)
    shift = (reach.min() + reach.max()) / 2
    place = lambda p: np.stack([((np.float64(p) - foot) @ side - shift) / step + W / 2, base - (np.float64(p) - foot) @ way / step], -1)
    X, Y = np.meshgrid(np.arange(W) + 0.5, np.arange(H) + 0.5)
    along, across = (base - Y) * step, (X - W / 2) * step + shift
    rgb = sampled(photo, foot[0] + way[0] * along + side[0] * across, foot[1] + way[1] * along + side[1] * across, step)
    alpha = drawn((H, W), [place(curve(r['outline'], True))], closed=True)
    inner = cv2.erode((alpha > 0.99).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r.get('inside', 2) + 1,) * 2))
    # its own colour without what stands behind it, and without the broad light on it
    rgb = filled(rgb, inner.astype(np.float32))
    y, m = rgb @ LUM, inner.astype(np.float32)
    broad = cv2.GaussianBlur(y * m, (0, 0), H * 0.07) / np.maximum(cv2.GaussianBlur(m, (0, 0), H * 0.07), 1e-4)
    mean = float((y * m).sum() / m.sum())
    rgb = rgb * np.clip((mean / np.maximum(broad, 1e-4)) ** r.get('light', recipe.get('light', 0.8)), 0.3, 3)[..., None]
    # the relief, in millimetres
    R = {'thick_mm': 0.5, 'rim_mm': 0.7, 'vein_mm': 0.1, 'vein_wide_mm': 0.35, 'hollow_mm': 0.2, 'rolled_mm': 0, **recipe.get('relief', {}), **r.get('relief', {})}
    mm = r['long_mm'] / (H * FILL)
    edge = cv2.distanceTransform((alpha > 0.5).astype(np.uint8), cv2.DIST_L2, 5) * mm
    t = np.clip(edge / R['rim_mm'], 0, 1)
    z = R['thick_mm'] / 2 * np.sqrt(1 - (1 - t) ** 2)
    if R['rolled_mm']:
        z = z + R['rolled_mm'] * np.exp(-((edge - R['rim_mm'] * 0.55) / (R['rim_mm'] * 0.42)) ** 2)
    lines = [place(curve(v, False)) for v in r.get('veins', [[r['foot'], r['tip']]])]
    ridge = np.zeros((H, W), np.float32)
    for v in lines:
        far = cv2.distanceTransform((drawn((H, W), [v], over=1) < 0.5).astype(np.uint8), cv2.DIST_L2, 5) * mm
        thin = 1 - 0.75 * np.clip((base - Y) / (H * FILL), 0, 1)
        ridge = np.maximum(ridge, np.exp(-(far / (R['vein_wide_mm'] * np.maximum(thin, 0.3))) ** 2) * (0.35 + 0.65 * thin) * smooth(edge / (0.6 * R['rim_mm'])))
    wide = max(1e-3, float(edge.max()))
    hollow = 0 if not lines else np.exp(-(cv2.distanceTransform((drawn((H, W), [lines[0]], over=1) < 0.5).astype(np.uint8), cv2.DIST_L2, 5) * mm / wide) ** 2)
    z = z + R['vein_mm'] * ridge - R['hollow_mm'] * hollow
    if R.get('ball_mm'):                                                 # (a bud or a fruit: half a ball that high)
        ys, xs = np.nonzero(alpha > 0.5)
        cx, cy, rx, ry = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2, np.ptp(xs) / 2, np.ptp(ys) / 2
        z = R['ball_mm'] * np.sqrt(np.clip(1 - ((X - cx) / rx) ** 2 - ((Y - cy) / ry) ** 2, 0.03, 1))
    z = cv2.GaussianBlur(z.astype(np.float32), (0, 0), 0.9)
    gx, gy = cv2.Sobel(z, cv2.CV_32F, 1, 0, ksize=3) / 8 / mm, cv2.Sobel(z, cv2.CV_32F, 0, 1, ksize=3) / 8 / mm
    n = np.stack([-gx, gy, np.ones_like(z)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    gloss = np.full((H, W), r.get('gloss', recipe.get('gloss', 0.85)), np.float32) - 0.04 * ridge
    through = r.get('through', recipe.get('through', 0.35)) * (1.25 - 0.35 * t) * (1 - 0.4 * ridge)
    if r.get('mirror'):                                                  # (the other hand of a pair)
        rgb, alpha, n, gloss, through = (m[:, ::-1] for m in (rgb, alpha, n * np.float32([-1, 1, 1]), gloss, through))
    return rgb, alpha, n, gloss, through


def bark(photo, r, cell):
    """a piece of a twig, straightened, without the light on its roundness"""
    W, H = cell
    line = curve(r['line'], False, 24)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    s = (1 - (np.arange(H) + 0.5) / H) * run[-1]
    P = np.stack([np.interp(s, run, line[:, k]) for k in (0, 1)], -1)
    way = np.gradient(P, axis=0)
    way /= np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-9)
    side = np.stack([way[:, 1], -way[:, 0]], -1)
    across = ((np.arange(W) + 0.5) / W - 0.5) * r['wide'] * 0.84
    X, Y = P[:, :1] + side[:, :1] * across, P[:, 1:] + side[:, 1:] * across
    rgb = sampled(photo, X, Y, max(r['wide'] * 0.84 / W, run[-1] / H))
    y = rgb @ LUM
    profile = cv2.GaussianBlur(y.mean(0, keepdims=True), (0, 0), W * 0.06)
    rgb = rgb * (y.mean() / np.maximum(profile, 1e-4))[..., None]
    broad = cv2.GaussianBlur(rgb @ LUM, (0, 0), H * 0.1)
    return rgb * ((rgb @ LUM).mean() / np.maximum(broad, 1e-4))[..., None] ** 0.7


def main():
    recipe = json.load(open(sys.argv[1], encoding='utf-8'))
    look = sys.argv[sys.argv.index('--look') + 1] if '--look' in sys.argv else None
    photos = {k: fetch(s) * np.float32(s.get('balance', [1, 1, 1])) for k, s in recipe['photos'].items()}
    cell, across = recipe.get('cell', [256, 512]), recipe.get('across', 4)
    leaves, barks = recipe['leaves'], recipe.get('bark', [])
    slim = max(24, cell[0] // 4)                                         # (four pieces of bark share a cell)
    many = len(leaves) + -(-len(barks) // 4)
    W, H = cell[0] * across, cell[1] * -(-many // across)
    rgb, alpha = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32)
    normal = np.zeros((H, W, 3), np.float32) + np.float32([0, 0, 1])
    rough, through = np.full((H, W), 0.85, np.float32), np.zeros((H, W), np.float32)
    said = []
    for i, r in enumerate(leaves):
        x, y = i % across * cell[0], i // across * cell[1]
        box = np.s_[y:y + cell[1], x:x + cell[0]]
        rgb[box], alpha[box], normal[box], rough[box], through[box] = leaf(photos[r['photo']], r, recipe, cell)
        said.append(dict(leaf=i, uv=[round(v, 5) for v in (x / W, 1 - (y + cell[1]) / H, (x + cell[0]) / W, 1 - y / H)], long_mm=r['long_mm']))
    for i, r in enumerate(barks):
        k = len(leaves) + i // 4
        x, y = k % across * cell[0] + i % 4 * slim + 3, k // across * cell[1] + 3
        w, h = slim - 6, cell[1] - 6
        box = np.s_[y:y + h, x:x + w]
        rgb[box], alpha[box], rough[box], through[box] = bark(photos[r['photo']], r, (w, h)), 1, r.get('gloss', 0.88), 0.02
        said.append(dict(bark=i, uv=[round(v, 5) for v in (x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H)], long_mm=r['long_mm']))
    for s in said:
        x0, x1, y0, y1 = round(s['uv'][0] * W), round(s['uv'][2] * W), round((1 - s['uv'][3]) * H), round((1 - s['uv'][1]) * H)
        on = alpha[y0:y1, x0:x1] > 0.6
        s['mean_linear'] = [round(float(v), 3) for v in rgb[y0:y1, x0:x1][on].mean(0)]
        s['size'] = round(float(np.ptp(np.nonzero(on.any(0))[0]) + 1) / float(np.ptp(np.nonzero(on.any(1))[0]) + 1), 3)
        print(json.dumps(s))
    rgb = filled(rgb, alpha)
    stem, byte = os.path.join(LEAVES, 'parts', recipe['name'] + '_leaves'), lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
    os.makedirs(os.path.dirname(stem), exist_ok=True)
    Image.fromarray(np.dstack([byte(to_srgb(rgb)), byte(alpha)])).save(stem + '_albedo.png', optimize=True)
    Image.fromarray(byte(normal * 0.5 + 0.5)).save(stem + '_normal.png', optimize=True)
    Image.fromarray(byte(rough)).save(stem + '_roughness.png', optimize=True)
    Image.fromarray(byte(through * (alpha > 0.02))).save(stem + '_translucency.png', optimize=True)
    if look:
        light = np.clip(normal @ (np.float32([-0.6, 0.45, 0.66]) / np.linalg.norm([-0.6, 0.45, 0.66])), 0, 1)[..., None]
        ground, a = np.float32([0.05, 0.06, 0.07]), alpha[..., None]
        shown = lambda c: byte(to_srgb(c * a + ground * (1 - a)))
        Image.fromarray(np.hstack([shown(rgb), shown(rgb * (0.2 + 1.1 * light)), shown((0.35 * (0.15 + light)).repeat(3, 2))])).save(look, quality=92)


if __name__ == '__main__':
    main()
