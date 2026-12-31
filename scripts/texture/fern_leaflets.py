"""The leaflets of a fern, one by one, side by side in an atlas: this year's green ones, last winter's, dead ones, the
narrow fertile ones with their spore cases beneath, the frond's tip, and the skin of its scaly stalk.

    python scripts/texture/fern_leaflets.py scripts/texture/recipes/<name>.json [--sheet out.jpg]

Needs Python 3 with numpy, opencv-python and pillow. The recipe names CC0 photographs (downloaded once into assets/leaves/sources/, which git
ignores) and pieces traced on them:

  "pieces": { "<piece>": { "of": <photo>, "hull": [[x, y], ...]   a polygon a hair outside the leaflet's margin (the teeth themselves are found inside it),
                           "midrib": [[x, y], ...]                from its foot to its tip: the first and the last point also set the leaflet upright
                           "flip": true                           if its ear points left then: in the atlas every ear is on the right, the side of the frond's tip
                           "trust": [[[x, y], ...], ...]          where a neighbour of the same green lies behind: there the polygon is the edge
                           "inpaint": [[x, y, r], ...], "light": { sigma, strength, chroma } } }
  "strips": { "<strip>": { "of", "line": [[x, y], [x, y]], "wide": px } ... }   a stalk, straightened; mirrored end to end until it is as long as the atlas is high
  a strip may also follow a bent path: { "of", "path": [[x, y, half its width], ...] }, a coiled young frond unrolled
  "columns": [ ... ]   opaque stalks, each `wide` texels, over the whole height: { "strip", "mean": [r, g, b], "end": { "strip", "mean", "from" } }
  "rows": [ [ ... ], ... ]   cells from left to right: { "piece", "mean": [r, g, b] linear, "second", "patches", "margin": as in leaf_seasons.py,
             "bites": [[along, across, radius], ...] of the leaflet's length, "rim": [r, g, b], "rough": 0..1, "through": 0..1, "relief": 1 }

  "combs": [ { "name", "of": [cells], "at": [row, column], "step", "wide", "foot" } ]   several leaflets side by side in one cell (null in "rows"), for the far level

Colour: what the photograph's light did to the leaflet is divided out, its veins and spots stay, and its mean is brought to the colour given.
Relief: never brightness taken for height. The midrib is a groove along the traced line, the side veins are the photograph's fine lines that run the
way a vein runs there, each given a round groove of its real depth, the blade swells a little between them and its margin turns down; normals follow
at the leaflet's true size (`length_mm`). On a stalk the pale flakes are its scales, each a sheet of one thickness.
Prints every cell's rectangle [u0, v0, u1, v1], its width / length, where the foot stands in it, and the mean colour it came to.
"""
import importlib.util
import json
import math
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__)); LEAVES = os.path.join(HERE, '..', '..', 'assets', 'leaves')
_spec = importlib.util.spec_from_file_location('leaf_card_from_photo', os.path.join(HERE, 'leaf_card_from_photo.py')); card = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(card)
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32); lin, srgb = card.srgb_to_lin, card.lin_to_srgb
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
blur = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)


def picture(photo):
    return cv2.cvtColor(np.asarray(ImageOps.exif_transpose(Image.open(card.fetch(photo))).convert('RGB')), cv2.COLOR_RGB2BGR)


def cut(img, p):
    """The leaflet's outline inside its polygon: teeth and notches by colour (GrabCut), the largest piece, holes filled."""
    hull = np.array(p['hull'], np.int32); x0, y0 = np.maximum(hull.min(0) - 16, 0); x1, y1 = hull.max(0) + 17; box = (slice(y0, min(y1, img.shape[0])), slice(x0, min(x1, img.shape[1])))
    sub = img[box]; inside = np.zeros(sub.shape[:2], np.uint8); cv2.fillPoly(inside, [hull - [x0, y0]], 1); deep = cv2.distanceTransform(inside, cv2.DIST_L2, 5)
    gc = np.where(deep > p.get('sure', 9), cv2.GC_FGD, np.where(inside > 0, cv2.GC_PR_FGD, cv2.GC_BGD)).astype(np.uint8)
    b, f = np.zeros((1, 65)), np.zeros((1, 65)); cv2.grabCut(cv2.GaussianBlur(sub, (0, 0), 0.6), gc, None, b, f, 5, cv2.GC_INIT_WITH_MASK)
    m = ((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD)).astype(np.uint8)
    for poly in p.get('trust', []): t = np.zeros_like(m); cv2.fillPoly(t, [np.array(poly, np.int32) - [x0, y0]], 1); m[(t > 0)] = inside[(t > 0)]
    n, lab, st, _ = cv2.connectedComponentsWithStats(m); m = (lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
    hole = np.zeros((m.shape[0] + 2, m.shape[1] + 2), np.uint8); flood = m.copy(); cv2.floodFill(flood, hole, (0, 0), 2); m |= (flood == 0).astype(np.uint8)
    out = np.zeros(img.shape[:2], bool); out[box] = m > 0
    return out


def upright(p, cell, length):
    """Cell pixel -> photograph: the leaflet's foot at the bottom, its tip above it, its ear to the right. (2 x 3 matrix, foot in the cell, scale)"""
    a, b = np.array(p['midrib'][0], float), np.array(p['midrib'][-1], float); up = (b - a) / np.linalg.norm(b - a); right = np.array([-up[1], up[0]]) * (-1 if p.get('flip') else 1)
    pts = np.array(p['hull'], float) - a; along, across = pts @ up, pts @ right; lo, hi, left, rite = along.min(), along.max(), across.min(), across.max()
    s = max((hi - lo) / length, (rite - left) / cell[0]); wide = (rite - left) / s; foot = np.array([(cell[0] - wide) / 2 - left / s, cell[1] - 1 + lo / s])
    M = np.array([[right[0] * s, -up[0] * s, a[0] - right[0] * s * foot[0] + up[0] * s * foot[1]], [right[1] * s, -up[1] * s, a[1] - right[1] * s * foot[0] + up[1] * s * foot[1]]])
    return M, foot, s, wide, (hi - lo) / s


def veins(lum, on, rib, foot):
    """0..1: the photograph's fine lines that run as a side vein runs there, away from the midrib and toward the tip."""
    h, w = lum.shape; flat = np.log(np.maximum(lum, 1e-4)); weight = np.maximum(blur(on, 6), 1e-3); flat = np.where(on, flat - blur(np.where(on, flat, 0), 6) / weight, 0).astype(np.float32); best = np.zeros((h, w), np.float32)
    side = np.sign(np.arange(w)[None, :] - rib[:, None])                       # left or right of the midrib
    for deg in (28, 40, 52, 64):
        for s in (-1, 1):
            t = math.radians(deg); dx, dy = s * math.sin(t), -math.cos(t); r = 10; yy, xx = np.mgrid[-r:r + 1, -r:r + 1].astype(np.float32); u, v = xx * dx + yy * dy, -xx * dy + yy * dx
            k = (1 - (v / 1.15) ** 2) * np.exp(-0.5 * (v / 1.15) ** 2 - 0.5 * (u / 5.5) ** 2); k -= k.mean(); k /= np.abs(k).sum(); a = cv2.filter2D(flat, -1, k); best = np.where(side == s, np.maximum(best, a), best)
    ref = np.quantile(best[on], 0.93) + 1e-6
    return np.clip(best / ref - 0.28, 0, 1) * blur(on, 2.5)


def relief(lum, on, rib, foot, size, mm, k):
    """Heights in millimetres: groove of the midrib, side veins as grooves, the blade swollen between them, the margin turned down."""
    h, w = lum.shape; x = np.arange(w)[None, :].astype(np.float32); t = np.clip((foot[1] - np.arange(h)) / size, 0, 1)[:, None]; edge = cv2.distanceTransform(on.astype(np.uint8), cv2.DIST_L2, 5) * mm
    off = np.abs(x - rib[:, None]) * mm; deep, half = 0.2 * (1 - 0.75 * t), 0.34 * (1 - 0.5 * t); H = -deep * np.exp(-(off / half) ** 2) + 0.06 * np.exp(-((off - 0.75) / 0.45) ** 2) * (1 - t)
    V = veins(lum, on, rib, foot); H = H - 0.055 * blur(V, 0.8) + 0.05 * blur(1 - V, 3) - 0.22 * (1 - smooth(0, 0.7, edge)); H = (H * k).astype(np.float32)
    gx, gy = cv2.Sobel(H, cv2.CV_32F, 1, 0, ksize=3) / (8 * mm), cv2.Sobel(H, cv2.CV_32F, 0, 1, ksize=3) / (8 * mm); n = np.dstack([-gx, gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True); n[cv2.erode(on.astype(np.uint8), np.ones((3, 3), np.uint8)) == 0] = (0, 0, 1)
    return n * 0.5 + 0.5, V, edge


def cloud(rng, h, w, size):
    n = blur(rng.standard_normal((h, w)), size); return (n - n.mean()) / n.std()


def coloured(rgb, on, c, rng, edge, V):
    """The leaflet's drawing (its light and dark about its own mean) in the colours asked for."""
    h, w = on.shape; lum = rgb @ LUM; broad = blur(np.where(on, lum, 0), w * 0.12) / np.maximum(blur(on, w * 0.12), 1e-3); detail = np.clip(lum / np.maximum(broad, 1e-4), 0.4, 2.0) ** c.get('drawing', 1.0); field = np.ones((h, w, 1), np.float32) * np.array(c['mean'], np.float32)
    if c.get('second'):
        m = c.get('margin', 0); where = (1 - m) * (0.7 * cloud(rng, h, w, w * 0.14) + 0.4 * cloud(rng, h, w, w * 0.035)) + m * 2.2 * (1 - 2 * np.clip(edge / max(edge.max(), 1e-3), 0, 1)); q = np.quantile(where[on], 1 - c.get('patches', 0.4)); p = smooth(q - 1, q + 1, where)[..., None]; field = field * (1 - p) + np.array(c['second'], np.float32) * p
    own = rgb / np.maximum(lum, 1e-4)[..., None]; own = own / np.maximum(own[on].mean(0), 1e-3); out = field * detail[..., None] * (1 + (own - 1) * c.get('own', 0.35))
    if c.get('veins'): out = out * (1 - 0.55 * V[..., None]) + np.array(c['veins'], np.float32) * 0.55 * V[..., None]
    if c.get('rim'): g = cloud(rng, h, w, 2.2); r = (1 - smooth(0.05, 0.3, edge - 0.34 - 0.3 * g))[..., None]; out = out * (1 - r) + np.array(c['rim'], np.float32) * (0.8 + 0.35 * cloud(rng, h, w, 1.3))[..., None].clip(0.3, 1.8) * r   # (spore cases that show past the margin, here more, there none)
    return out * (field[on].mean(0) / np.maximum(out[on].mean(0), 1e-4)) if not c.get('rim') else out


def leaflet(c, r, photos, cell, seed):
    """One cell: colour with alpha, normals, roughness, light through it."""
    p = r['pieces'][c['piece']]; img = photos(p['of']).copy()
    if p.get('inpaint'): spot = np.zeros(img.shape[:2], np.uint8); [cv2.circle(spot, (x, y), q, 1, -1) for x, y, q in p['inpaint']]; img = cv2.inpaint(img, spot, 5, cv2.INPAINT_TELEA)
    on = cut(img, p); ys, xs = np.nonzero(on); y0, y1, x0, x1 = max(ys.min() - 60, 0), ys.max() + 61, max(xs.min() - 60, 0), xs.max() + 61; img, on = img[y0:y1, x0:x1], on[y0:y1, x0:x1]
    rgb = lin(img[:, :, ::-1].astype(np.float32) / 255); k = 2 * p.get('rim', 3) + 1; inner = cv2.erode(on.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))) > 0; rgb = card.push_out(rgb, inner)
    L = p.get('light', {}); rgb = card.flatten_light(rgb, on, L.get('sigma', 0.1) * max(on.shape), L.get('strength', 0.9), L.get('chroma', 0.5)); rgb = card.push_out(rgb, inner)
    shifted = {**p, 'hull': [[x - x0, y - y0] for x, y in p['hull']], 'midrib': [[x - x0, y - y0] for x, y in p['midrib']]}; M, foot, s, wide, high = upright(shifted, cell, cell[1] - 2)
    take = lambda a, how=cv2.INTER_CUBIC: cv2.warpAffine(a.astype(np.float32), M, cell, flags=how | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    alpha = np.clip(take(blur(on, max(0.35, 0.35 * s)), cv2.INTER_LINEAR), 0, 1); rgb = np.maximum(take(blur(rgb, 0.3 * s) if s > 1.2 else rgb), 0)
    if c.get('skin'): other = leaflet({'piece': c['skin'], 'mean': [0.1, 0.1, 0.1], 'own': 1}, r, photos, cell, seed)[0][..., :3]; rgb = other
    inv = np.linalg.inv(np.vstack([M, [0, 0, 1]])); rib = np.array([(inv @ [x, y, 1])[:2] for x, y in shifted['midrib']]); rib = np.interp(np.arange(cell[1]), rib[::-1, 1], rib[::-1, 0]).astype(np.float32); size = foot[1]; mm = c.get('length_mm', r.get('length_mm', 45)) / size
    gone = np.zeros(alpha.shape, np.float32)
    for along, across, radius in c.get('bites', []): cv2.circle(gone, (int(foot[0] + across * size), int(foot[1] - along * size)), int(radius * size), 1, -1, cv2.LINE_AA)
    alpha = alpha * (1 - blur(gone, 0.6)); mask = alpha > 0.42; N, V, edge = relief(rgb @ LUM, mask, rib, foot, size, mm, c.get('relief', 1)); rng = np.random.default_rng(c.get('seed', seed)); colour = coloured(rgb, mask, c, rng, edge, V)
    if c.get('bites'): scar = (blur(gone, 0.02 * size) > 0.02)[..., None] * smooth(0.95, 0.15, edge)[..., None] * 0.85; colour = colour * (1 - scar) + np.array([0.085, 0.05, 0.026], np.float32) * scar
    colour = card.push_out(colour.astype(np.float32), alpha > 0.6); t = np.clip((foot[1] - np.arange(cell[1])) / size, 0, 1)[:, None]; off = np.abs(np.arange(cell[0])[None, :] - rib[:, None]) * mm; stalk = np.exp(-(off / 0.55) ** 2) * (1 - 0.7 * t)
    rough = np.clip(c.get('rough', 0.4) + 0.09 * V + 0.16 * stalk + 0.14 * (1 - smooth(0, 0.5, edge)) + 0.025 * cloud(rng, cell[1], cell[0], 9), 0.2, 1); through = c.get('through', 0.6) * (1 - 0.35 * V) * (1 - 0.75 * stalk) * (1 + 0.25 * (1 - smooth(0, 0.8, edge)))
    return np.dstack([colour, alpha]), N, rough, np.clip(through, 0, 1), dict(foot=foot, wide=wide, high=high)


def unrolled(img, path, half):
    """The skin along a bent path [[x, y, half its width], ...] as a straight band, half pixels wide."""
    P = np.array(path, float); t = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]); fine = np.linspace(0, t[-1], 2000); ease = lambda v: cv2.GaussianBlur(np.interp(fine, t, v)[None].astype(np.float32), (0, 0), 45, borderType=cv2.BORDER_REPLICATE)[0]
    x, y, w = (ease(P[:, k]) for k in range(3)); step = np.hypot(np.gradient(x), np.gradient(y)) / (2 * w / half); at = np.cumsum(step); n = int(at[-1]); row = np.interp(np.arange(n), at, np.arange(2000)); X, Y, Wd = (np.interp(row, np.arange(2000), v) for v in (x, y, w)); dx, dy = np.gradient(X), np.gradient(Y); l = np.maximum(np.hypot(dx, dy), 1e-6); u = np.linspace(-1, 1, half)
    band = cv2.remap(cv2.GaussianBlur(img, (0, 0), max(0.3, np.median(w) / half * 0.8)), (X[:, None] - dy[:, None] / l[:, None] * u * Wd[:, None]).astype(np.float32), (Y[:, None] + dx[:, None] / l[:, None] * u * Wd[:, None]).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return band[::-1]                                                          # (its beginning at the bottom, as on a stalk)


def strip(s, photos, wide, length):
    """A stalk straightened: what the photograph shows of its round on the left half, mirrored on the right, mirrored end to end along the atlas."""
    img = lin(photos(s['of'])[:, :, ::-1].astype(np.float32) / 255)
    if s.get('path'):
        band = np.maximum(unrolled(img, s['path'], wide // 2), 0); lum = band @ LUM; band = band * ((lum.mean() / np.maximum(blur(lum, wide * 0.6), 1e-4)) ** 0.7)[..., None]; run = np.concatenate([band[::-1], band] * (length // (2 * len(band)) + 1))[::-1][-length:]
        return np.concatenate([run, run[:, ::-1]], 1)
    a, b = (np.array(q, float) for q in s['line']); up = (b - a) / np.linalg.norm(b - a); right = np.array([-up[1], up[0]]); half = wide // 2; k = s['wide'] / half; n = int(np.linalg.norm(b - a) / k)
    # its axis, row by row: the brightest band as wide as the stalk near the line drawn (it stands before dark ground)
    w3 = 3 * half; M = np.array([[right[0] * k, -up[0] * k, a[0] - right[0] * k * (w3 - 1) / 2 + up[0] * k * (n - 1)], [right[1] * k, -up[1] * k, a[1] - right[1] * k * (w3 - 1) / 2 + up[1] * k * (n - 1)]]); near = np.maximum(cv2.warpAffine(img, M, (w3, n), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE), 0)
    band = cv2.blur(cv2.GaussianBlur((near @ LUM).astype(np.float32), (0, 0), sigmaX=0.8, sigmaY=9), (half, 1)); cols = np.arange(half // 2, w3 - half // 2); best = cols[np.argmax(band[:, cols] * (1 - 0.35 * np.abs(cols - w3 / 2) / half), axis=1)].astype(np.float32); best = cv2.GaussianBlur(best[None], (0, 0), 14, borderType=cv2.BORDER_REPLICATE)[0]
    one = np.maximum(cv2.remap(near.astype(np.float32), (best[:, None] - (half - 1) / 2 + np.arange(half)[None]).astype(np.float32), np.repeat(np.arange(n, dtype=np.float32)[:, None], half, 1), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), 0)
    lum = one @ LUM; one = one * ((lum.mean() / np.maximum(blur(lum, half * 0.45), 1e-4)) ** s.get('calm', 1.0))[..., None]; one = one * (np.clip((one @ LUM) / (one @ LUM).mean(), 0.5, 1.7) / np.maximum((one @ LUM) / (one @ LUM).mean(), 1e-3))[..., None]; run = np.concatenate([one, one[::-1]] * (length // (2 * n) + 1))[:length]
    return np.concatenate([run, run[:, ::-1]], 1)


def main():
    r = json.load(open(sys.argv[1], encoding='utf-8')); W, H = r['size']; loaded = {}; out = [np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32), np.zeros((H, W, 3), np.float32), np.full((H, W), 0.6, np.float32), np.zeros((H, W), np.float32)]; out[2][:] = (0.5, 0.5, 1); told = {}
    photos = lambda n: loaded.setdefault(n, picture(r['photos'][n])); x = 0; G = r.get('gutter', 6)
    for c in r['columns']:
        w, inner = c['wide'], c['wide'] - 8; tone = lambda s, mean: (lambda a: a * (np.array(mean, np.float32) / a.reshape(-1, 3).mean(0)) * (1 - c.get('mono', 0.45)) + (a @ LUM / (a @ LUM).mean())[..., None] * np.array(mean, np.float32) * c.get('mono', 0.45))(strip(r['strips'][s], photos, inner, H)); a = tone(c['strip'], c['mean']) if c.get('mean') else strip(r['strips'][c['strip']], photos, inner, H) * c.get('gain', 1)
        if c.get('end'): e = c['end']; t = smooth(e['from'][0], e['from'][1], 1 - np.arange(H) / H)[:, None, None]; a = a * (1 - t) + tone(e['strip'], e['mean']) * t
        lum = a @ LUM; chaff = smooth(1.1, 1.32, lum / np.maximum(blur(lum, 5), 1e-4)); mm = 9.0 / inner; Hh = (0.13 * blur(chaff, 0.8)).astype(np.float32);   # (the pale flakes are scales: their outlines from the photograph, all of one thickness)
        gx, gy = cv2.Sobel(Hh, cv2.CV_32F, 1, 0, ksize=3) / (8 * mm), cv2.Sobel(Hh, cv2.CV_32F, 0, 1, ksize=3) / (8 * mm); n = np.dstack([-gx, gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
        wide = lambda m: np.concatenate([m[:, :1]] * 4 + [m] + [m[:, -1:]] * 4, 1); box = (slice(None), slice(x, x + w)); out[0][box] = wide(a); out[1][box] = 1; out[2][box] = wide(n * 0.5 + 0.5); out[3][box] = c.get('rough', 0.8); out[4][box] = 0.02; told[c['name']] = {'uv': [round((x + 4) / W, 5), 0.0, round((x + w - 4) / W, 5), 1.0]}; x += w
    top, high = 0, H // len(r['rows'])
    for k, row in enumerate(r['rows']):
        cw = (W - x) // len(row)
        for i, c in enumerate(row):
            if not c: continue
            cell = (cw - 2 * G, high - 2 * G); px, py = x + i * cw + G, top + G; a, n, q, t, at = leaflet(c, r, photos, cell, 11 + 17 * k + i); room = (slice(top, top + high), slice(x + i * cw, x + (i + 1) * cw)); pad = lambda m: np.pad(m, ((G, high - G - cell[1]), (G, cw - G - cell[0])) + ((0, 0),) * (m.ndim - 2), mode='edge'); out[0][room] = pad(a[..., :3])
            box = (slice(py, py + cell[1]), slice(px, px + cell[0])); out[1][box] = a[..., 3]; out[2][box] = n; out[3][box] = q; out[4][box] = t * (a[..., 3] > 0.02); fx, fy = at['foot']; y1 = fy + 1; y0 = y1 - at['high'] if fy >= cell[1] - 1.5 else 0
            on = a[..., 3] > 0.42; ys, xs = np.nonzero(on); l, rr, t0, b0 = xs.min() - 2, xs.max() + 3, ys.min() - 2, ys.max() + 3; told[c['name']] = {'uv': [round(v, 5) for v in ((px + l) / W, 1 - (py + b0) / H, (px + rr) / W, 1 - (py + t0) / H)], 'widthRatio': round((rr - l) / (b0 - t0), 4), 'foot': [round((fx - l) / (rr - l), 3), round((b0 - fy) / (b0 - t0), 3)], 'cover': round(float(on[t0 if t0 > 0 else 0:b0, l if l > 0 else 0:rr].mean()), 3), 'mean': [round(float(v), 4) for v in a[..., :3][on].mean(0)]}
        top += high
    for c in r.get('combs', []):                                               # `of` cells of leaflets, their feet `step` apart (of a leaflet's length), each lying over the next
        cw = (W - x) // len(r['rows'][0]); px, py = x + c['at'][1] * cw + G, H // len(r['rows']) * c['at'][0] + G; w, high = cw - 2 * G, H // len(r['rows']) - 2 * G; k = w / ((len(c['of']) - 1) * c['step'] + c['wide']); size = int(k); layer = [np.zeros((high, w) + m.shape[2:], np.float32) for m in out]; layer[2][:] = (0.5, 0.5, 1)
        for i, n in enumerate(c['of']):
            q = told[n]; u0, v0, u1, v1 = q['uv']; cut_ = (slice(int(round((1 - v1) * H)), int(round((1 - v0) * H))), slice(int(round(u0 * W)), int(round(u1 * W)))); cx = int(round(k * (i * c['step'] + c['foot']) - q['foot'][0] * k * c['wide'])); ww = min(int(round(k * c['wide'])), w - cx); parts = [cv2.resize(m[cut_], (ww, size), interpolation=cv2.INTER_AREA) for m in out]; room = (slice(high - size, high), slice(max(cx, 0), cx + ww)); parts = [m[:, max(-cx, 0):] for m in parts]; on = parts[1]
            for m, a in zip(layer, parts): keep = on if m.ndim == 2 else on[..., None]; m[room] = m[room] * (1 - keep) + a * keep if m is not layer[1] else np.maximum(m[room], a)
        full = card.push_out(layer[0] / np.maximum(layer[1], 1e-3)[..., None] * (layer[1] > 0.6)[..., None], layer[1] > 0.6); out[0][py - G:py + high + G, px - G:px + w + G] = np.pad(full, ((G, G), (G, G), (0, 0)), mode='edge'); box = (slice(py, py + high), slice(px, px + w)); out[1][box] = layer[1]; out[2][box] = layer[2]; out[3][box] = np.where(layer[3] > 0.05, layer[3], 0.6); out[4][box] = layer[4]
        told[c['name']] = {'uv': [round(v, 5) for v in (px / W, 1 - (py + high) / H, (px + w) / W, 1 - (py + high - size) / H)], 'widthRatio': round(w / size, 4), 'foot': [round(k * ((len(c['of']) // 2) * c['step'] + c['foot']) / w, 3), 0.004]}
    write = lambda m, name, mode: Image.fromarray((np.clip(m, 0, 1) * 255 + 0.5).astype(np.uint8), mode).save(os.path.join(LEAVES, f"{r['name']}_{name}.png"), optimize=True); grey = lambda m: np.repeat(m[..., None], 3, 2)
    write(np.dstack([srgb(out[0]), out[1]]), 'albedo', 'RGBA'); write(out[2], 'normal', 'RGB'); write(grey(out[3]), 'roughness', 'RGB'); write(grey(out[4]), 'translucency', 'RGB')
    for k, v in told.items(): print(f'  {k}: {json.dumps(v)},')
    if '--sheet' in sys.argv:                                                  # on grey, and beside it lit flat from the side: the relief alone
        a = srgb(out[0]); on = out[1][..., None]; L = np.array([-0.72, 0.42, 0.55]); L /= np.linalg.norm(L); s = np.clip((out[2] * 2 - 1) @ L, 0, 1)[..., None]; lit = srgb(np.repeat(s * 0.5, 3, 2)); g = np.array([0.62, 0.66, 0.7]); Image.fromarray((np.clip(np.concatenate([a * on + g * (1 - on), lit * on + g * (1 - on)]), 0, 1) * 255).astype(np.uint8)).save(sys.argv[sys.argv.index('--sheet') + 1], quality=93)


if __name__ == '__main__':
    main()
