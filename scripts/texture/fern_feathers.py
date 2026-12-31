"""The leaflets of a fern whose leaflets are feathers themselves: each cut from its photograph lobe by lobe, laid straight along
its midrib, and set side by side in an atlas with its three other maps; and the skins of the stalks.

    python scripts/texture/fern_feathers.py scripts/texture/recipes/<name>.json [--sheet out.jpg] [--cuts out.jpg]

Needs Python 3 with numpy, opencv-python and pillow. The recipe names CC0 photographs (downloaded once into assets/leaves/sources/, which
git ignores) and pieces traced on them:

  "pieces": { "<piece>": { "of": <photo>,
      "midrib": [[x, y], ...]     from the leaflet's foot to its tip
      "half": [[t, left, right], ...]   how far it reaches at most to either side, in pixels, at t along the midrib (0 its foot, 1 its tip): the lobes are found inside
      "core": px                  so near to the midrib all is leaflet (3)
      "not": [[[x, y], ...], ...] polygons that belong to something else
      "is": [[[x, y], ...], ...]  polygons that surely are leaflet
      "back": 0.03                how far its lowest lobes reach back behind its foot, as a share of its length
      "stiff": 0.017              over how much of its length the midrib's direction is averaged when the piece is laid straight (more for a broad one)
      "hole": 12                  gaps smaller than so many pixels are leaflet
      "green": false              a leaflet that is not green (else: what is redder than green is not leaflet)
      "bright": [[t, share], ...] cut by colour alone instead (green on skin, or before darker leaves): at t along the midrib at least this share of the midrib's brightness;
                                  "greener": how much greener than red (1.1), "gap": what is darker than this share of its surroundings lies between two lobes (0.62),
                                  "bluer": the least blue it has against its green (0), where a yellower leaf stands behind; "yellower": the most (before grey stone)
      "darker": 0.06              cut by its darkness (linear) instead, before a lighter ground
      "draw_out": [0.8, 1.7]      a tip that bends away from the camera: from there on it is so much longer than it looks
      "light": { sigma, strength, chroma }, "inpaint": [[x, y, r], ...] } }
  "strips", "columns"             stalks, as in fern_leaflets.py; "drawing": how much of the photograph's light and dark stays (1), "through": the light through it against a leaf's (0.02)
  "rows": [ { "high": px, "cells": [ { "name", "piece", "mean": [r, g, b] linear, "mirror": true, "second", "patches", "rim": [r, g, b], "own", "drawing", "rough", "as_it_is": true (the photograph's own light and colours, for beads and other small bodies), "high": 1 (of the row), "stay": true (the next one stands above it, "up" so far) } ] } ]
  "fingers": [ { "name", "of": [cells], "at": [x, y], "wide": px, "high": px, "pairs", "long": a leaflet's length as a share of the width, "rib_mean" } ]   leaflets on a rib, a maidenhair's finger
  "spears": [ { "name", "of": <cell>, "at": [x, y], "wide": px, "high": px } ]   a leaflet drawn out to fill a triangle, for the far level

Colour: what the photograph's light did to the leaflet is divided out, its veins and spots stay, and its mean is brought to the colour given.
Relief: never brightness taken for height. Every lobe is a little pillow whose margin turns down, with a groove for its vein along the
middle; both come from the outline: the middle of a lobe is where its two margins are equally far. The midrib is a groove along the line traced.
All in millimetres (`length_mm`: the leaflet's true length), from which the normals follow.

Prints every cell: its rectangle [u0, v0, u1, v1], width / length, where its foot stands in it (its midrib runs straight up from there), and `rim` and `hull`:
[v, left, right] at three and at two heights (or at those of "rim_at" and "hull_at"), polygons that end in a point at the leaflet's tip, as tight round it as so few corners can be, in shares of the
rectangle: the mesh is cut along them; `cover`: how much of the rectangle (of a spear: of its triangle) is leaf.
"""
import importlib.util
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); LEAVES = os.path.join(HERE, '..', '..', 'assets', 'leaves')
_spec = importlib.util.spec_from_file_location('fern_leaflets', os.path.join(HERE, 'fern_leaflets.py')); fern = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(fern)
card, lin, srgb, blur, smooth, LUM, cloud = fern.card, fern.lin, fern.srgb, fern.blur, fern.smooth, fern.LUM, fern.cloud
RIM, HULL = (0.0, 0.42, 0.78, 1.0), (0.0, 0.55, 1.0)                           # the heights at which `rim` and `hull` have their corners


def spline(points, n, stiff=1 / 60):
    """A smooth line through the points (Catmull-Rom), n places evenly spaced along it, and the way it runs there, averaged over `stiff` of its length."""
    P = np.array(points, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        t = np.linspace(0, 1, 60, endpoint=False)[:, None]; out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    Q = np.vstack(out + [P[-2:-1]]); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]); at = np.linspace(0, s[-1], n)
    X = np.stack([np.interp(at, s, Q[:, k]) for k in (0, 1)], 1); D = np.gradient(X, axis=0); D = np.stack([cv2.GaussianBlur(D[:, k][None].astype(np.float32), (0, 0), max(1.0, n * stiff), borderType=cv2.BORDER_REPLICATE)[0] for k in (0, 1)], 1)
    return X, D / np.linalg.norm(D, axis=1, keepdims=True), s[-1]


def region(p):
    """The polygon a little outside the leaflet, from its midrib and `half`."""
    X, D, _ = spline(p['midrib'], 200); t = np.linspace(0, 1, 200); H = np.array(p['half'], float); N = np.stack([-D[:, 1], D[:, 0]], 1)      # (N: to the right of the way it runs, y pointing down)
    l, r = np.interp(t, H[:, 0], H[:, 1]), np.interp(t, H[:, 0], H[:, 2]); size = np.linalg.norm(np.diff(X, axis=0), axis=1).sum(); back = p.get('back', 0.03) * size
    foot = [X[0] - D[0] * back + N[0] * r[0], X[0] - D[0] * back - N[0] * l[0]]; return np.array([*(X - N * l[:, None]), X[-1] + D[-1] * 3, *(X + N * r[:, None])[::-1], *foot])


def cut(img, p):
    """The leaflet, lobe by lobe: GrabCut inside its polygon, sure along its midrib."""
    poly = region(p); x0, y0 = np.maximum(poly.min(0).astype(int) - 24, 0); x1, y1 = np.minimum(poly.max(0).astype(int) + 25, [img.shape[1], img.shape[0]]); sub = img[y0:y1, x0:x1]; h, w = sub.shape[:2]
    fill = lambda q: cv2.fillPoly(np.zeros((h, w), np.uint8), [np.round(np.array(q, float) - [x0, y0]).astype(np.int32)], 1)
    inside = fill(poly); core = np.zeros((h, w), np.uint8); cv2.polylines(core, [np.round(spline(p['midrib'], 80)[0][:int(80 * p.get('sure', 0.86))] - [x0, y0]).astype(np.int32)], False, 1, 2 * p.get('core', 3) + 1)
    gc = np.where(core > 0, cv2.GC_FGD, np.where(inside > 0, cv2.GC_PR_FGD, cv2.GC_BGD)).astype(np.uint8)
    if p.get('green', True):                                                   # skin, litter and twigs are redder than green
        c = cv2.GaussianBlur(sub, (0, 0), 1).astype(np.int32); gc[(c[..., 2] > c[..., 1] * p.get('red', 1.0)) & (core == 0)] = cv2.GC_BGD
    for q in p.get('not', []): gc[fill(q) > 0] = cv2.GC_BGD
    for q in p.get('is', []): gc[fill(q) > 0] = cv2.GC_FGD
    if p.get('bright'):                                                        # by its colour alone: greener than red, bright enough, no shaded gap between two lobes
        c = lin(cv2.GaussianBlur(sub, (0, 0), p.get('soft', 0.6))[:, :, ::-1].astype(np.float32) / 255); lum = c @ LUM; usual = np.median(lum[core > 0]); near = blur(lum * inside, 5) / np.maximum(blur(inside, 5), 1e-3); X = spline(p['midrib'], 200)[0] - [x0, y0]
        yy, xx = np.mgrid[0:h, 0:w]; along = np.argmin((xx[..., None] - X[::8, 0]) ** 2 + (yy[..., None] - X[::8, 1]) ** 2, axis=2) / 24.9; least = np.interp(along, *np.array(p['bright'], float).T) * usual
        leafy = (c[..., 1] > c[..., 0] * p.get('greener', 1.1 if p.get('green', True) else 0)) & (c[..., 2] < c[..., 1] * p.get('yellower', 9)) & (c[..., 2] > c[..., 1] * p.get('bluer', 0)) & (lum > least) & (lum > near * p.get('gap', 0.62)); m = ((leafy & (gc != cv2.GC_BGD)) | (gc == cv2.GC_FGD)).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    elif p.get('darker'): c = lin(cv2.GaussianBlur(sub, (0, 0), p.get('soft', 0.8))[:, :, ::-1].astype(np.float32) / 255); m = ((((c @ LUM) < p['darker']) & (gc != cv2.GC_BGD)) | (gc == cv2.GC_FGD)).astype(np.uint8); m = cv2.morphologyEx(cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    else: b, f = np.zeros((1, 65)), np.zeros((1, 65)); cv2.grabCut(sub, gc, None, b, f, 6, cv2.GC_INIT_WITH_MASK); m = ((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=4); keep = np.unique(lab[core > 0]); m = np.isin(lab, keep[keep > 0]).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(1 - m, connectivity=4)                                                                                # (pinholes are leaflet, the gaps between lobes are not)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < p.get('hole', 12): m[lab == i] = 1
    out = np.zeros(img.shape[:2], np.float32); out[y0:y1, x0:x1] = m; return out


def straight(p, high, mirror=False):
    """Cell pixel -> photograph, for a cell in which the leaflet stands upright, `high` pixels long: maps for cv2.remap, how many of the photograph's pixels a cell's pixel is, and the foot."""
    X, D, size = spline(p['midrib'], 400, p.get('stiff', 1 / 60)); back = p.get('back', 0.03); a, by = p.get('draw_out', (1, 1)); whole = a + (1 - a) * by; k = size * (whole + back) / (high - 2); H = np.array(p['half'], float); l, r = H[:, 1].max(), H[:, 2].max()
    if mirror: l, r = r, l
    wide = int(np.ceil((l + r) / k)) + 4; foot = np.array([2 + l / k, high - 1 - back * size / k]); s = (foot[1] - np.arange(high)) * k / size; s = np.where(s > a, a + (s - a) / by, s)   # along: 0 at the foot, 1 at the tip
    i = np.clip(s, 0, 1) * 399; at = lambda a: np.stack([np.interp(i, np.arange(400), a[:, j]) for j in (0, 1)], 1); P, T = at(X), at(D); P = P + T * ((s - np.clip(s, 0, 1)) * size)[:, None]
    N = np.stack([-T[:, 1], T[:, 0]], 1) * (-1 if mirror else 1); off = (np.arange(wide) - foot[0])[None, :, None] * k; M = P[:, None] + N[:, None] * off; return M.astype(np.float32), k, foot, wide


def seams(lum, on, foot):
    """Where two lobes touch or lie over one another: the dark lines of the photograph that run out from the midrib, as a mask of thin gaps."""
    h, w = lum.shape; flat = np.log(np.maximum(lum, 1e-4)); weight = np.maximum(blur(on, 5), 1e-3); flat = np.where(on, flat - blur(np.where(on, flat, 0), 5) / weight, 0).astype(np.float32); side = np.sign(np.arange(w)[None, :] - foot[0]); best = np.zeros((h, w), np.float32)
    for deg in (42, 54, 66, 78, 90, 102):
        for s in (-1, 1):
            t = np.radians(deg); dx, dy = s * np.sin(t), -np.cos(t); r = 12; yy, xx = np.mgrid[-r:r + 1, -r:r + 1].astype(np.float32); u, v = xx * dx + yy * dy, -xx * dy + yy * dx
            g = (1 - (v / 1.5) ** 2) * np.exp(-0.5 * (v / 1.5) ** 2 - 0.5 * (u / 5) ** 2); g -= g.mean(); g /= np.abs(g).sum(); best = np.where(side == s, np.maximum(best, -cv2.filter2D(flat, -1, g)), best)
    away = np.abs(np.arange(w)[None, :] - foot[0]); inside = best[on & (away > 6)]; ref = np.quantile(inside, 0.9) if inside.size else 1; return on & (best > max(0.55 * ref, 0.022)) & (away > 7)


def relief(on, foot, mm, k, gaps=None):
    """Heights in millimetres, from the outline of every lobe: each a pillow, its vein a groove along the middle of it, the midrib a deeper one."""
    big = 3; h, w = on.shape
    if gaps is not None: on = on & ~gaps
    m = cv2.resize(on.astype(np.float32), (w * big, h * big), interpolation=cv2.INTER_CUBIC) > 0.5; edge = cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5).astype(np.float32)
    gx, gy = cv2.Sobel(blur(edge, 1.2), cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(blur(edge, 1.2), cv2.CV_32F, 0, 1, ksize=3) / 8; axis = blur((1 - smooth(0.35, 0.8, np.hypot(gx, gy))) * smooth(2.5, 6, edge), 1.5)   # (where the two margins are equally far the way to the nearest one has no direction)
    small = lambda a: cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA); edge, axis = small(edge) / big * mm, small(axis)
    off = np.abs(np.arange(w)[None, :] - foot[0]) * mm; t = np.clip((foot[1] - np.arange(h)) / max(foot[1], 1), 0, 1)[:, None]; rib = np.exp(-(off / (0.42 * (1 - 0.6 * t))) ** 2)
    H = 0.34 * (1 - np.exp(-edge / 0.55)) - 0.075 * axis * (1 - rib) - 0.2 * (1 - 0.65 * t) * rib; H = blur((H * k).astype(np.float32), 0.7); gx, gy = cv2.Sobel(H, cv2.CV_32F, 1, 0, ksize=3) / (8 * mm), cv2.Sobel(H, cv2.CV_32F, 0, 1, ksize=3) / (8 * mm)
    n = np.dstack([-gx, gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return n * 0.5 + 0.5, axis, rib, edge


def rim(on, foot, at):
    """[v, left, right] at the heights `at`, shares of the rectangle, the last one a point on the midrib: straight lines between them leave nothing of the leaflet outside (but the last hair of its tip), and as little else inside as they can."""
    h, w = on.shape; ys = np.nonzero(on.any(1))[0]; v = (h - 0.5 - ys) / h; near = v < 0.965; ys, v = ys[near], v[near]; rows, lost = [], []
    for side in (-1, 1):
        reach = np.array([(foot[0] - np.nonzero(on[y])[0].min() + 1.5) if side < 0 else (np.nonzero(on[y])[0].max() + 1.5 - foot[0]) for y in ys]) / w; best = np.append(np.full(len(at) - 1, reach.max() * 4), 0.0)
        for _ in range(80):                                                    # corner by corner as far in as the lines through it and its neighbours allow, a little at a time, so that no corner takes all the room
            for i in range(len(at) - 1):
                lo, hi = 0.0, best[i]
                for _ in range(14):
                    q = best.copy(); q[i] = (lo + hi) / 2
                    if (np.interp(v, at, q) >= reach - 1e-4).all(): hi = q[i]
                    else: lo = q[i]
                best[i] += (hi - best[i]) * 0.3
        rows.append(np.minimum(best, ((foot[0] if side < 0 else w - foot[0]) + 9) / w)); lost.append(np.clip(reach - np.interp(v, at, rows[-1]), 0, 1).sum())   # (never beyond the empty rim round its cell)
    if sum(lost) * w > 0.012 * on.sum(): print(f'  an outline of {len(at) - 1} heights cuts off {100 * sum(lost) * w / on.sum():.1f} % of a leaflet {w} x {h}')
    fx = foot[0] / w; return [[round(t, 3), round(float(fx - a), 3), round(float(fx + b), 3)] for t, a, b in zip(at, *rows)][:-1]


def leaflet(c, r, photos, high, seed):
    """One cell: colour with alpha, normals, roughness, light through it, and the facts for the preset."""
    p = r['pieces'][c['piece']]; img = photos(p['of'])
    if p.get('inpaint'): spot = np.zeros(img.shape[:2], np.uint8); [cv2.circle(spot, (x, y), q, 1, -1) for x, y, q in p['inpaint']]; img = cv2.inpaint(img, spot, 5, cv2.INPAINT_TELEA)
    on = cut(img, p); ys, xs = np.nonzero(on); box = (slice(max(ys.min() - 60, 0), ys.max() + 61), slice(max(xs.min() - 60, 0), xs.max() + 61)); mask = on[box] > 0; img = img[box]; rgb = lin(img[:, :, ::-1].astype(np.float32) / 255)
    q = 2 * p.get('margin', 2) + 1; inner = cv2.erode(mask.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (q, q))) > 0; rgb = card.push_out(rgb, inner); L = p.get('light', {}); rgb = rgb if c.get('as_it_is') else card.flatten_light(rgb, mask, L.get('sigma', 0.06) * max(mask.shape), L.get('strength', 0.9), L.get('chroma', 0.6)); rgb = card.push_out(rgb, inner)
    M, k, foot, wide = straight(p, high, c.get('mirror', False)); M = M - np.array([box[1].start, box[0].start], np.float32); take = lambda a, how=cv2.INTER_CUBIC: cv2.remap(a.astype(np.float32), M[..., 0], M[..., 1], how, borderMode=cv2.BORDER_REPLICATE)
    soft = max(0.7, 0.45 * k); alpha = np.clip((take(blur(mask, soft), cv2.INTER_LINEAR) - 0.5) * max(1.6, 1.4 * soft / k) + 0.5, 0, 1); rgb = np.maximum(take(blur(rgb, 0.4 * k) if k > 1 else rgb), 0); alpha[:, :2] = 0; alpha[:, -2:] = 0
    solid = alpha > 0.42; k5 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)); body = cv2.morphologyEx(solid.astype(np.uint8), cv2.MORPH_OPEN, k5); body[:, int(max(foot[0] - 5, 0)):int(foot[0] + 6)] |= solid[:, int(max(foot[0] - 5, 0)):int(foot[0] + 6)].astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(body, connectivity=4); keep = np.unique(lab[:, int(max(foot[0] - 3, 0)):int(foot[0] + 4)]); body = np.isin(lab, keep[keep > 0]).astype(np.uint8); alpha = alpha * np.clip(blur(cv2.dilate(body, np.ones((3, 3), np.uint8)), 0.7) * 1.4, 0, 1)   # (slivers thinner than any lobe, and what hangs on them, are a stalk's or a neighbour's edge)
    solid = alpha > 0.42; size = foot[1]; mm = c.get('length_mm', p.get('length_mm', r.get('length_mm', 75))) / size; gaps = seams(rgb @ LUM, solid, foot) if p.get('seams', True) else None; N, axis, rib, edge = relief(solid, foot, mm, c.get('relief', 1), gaps); rng = np.random.default_rng(c.get('seed', seed)); h, w = solid.shape
    lum = rgb @ LUM; near = blur(np.where(solid, lum, 0), w * 0.09) / np.maximum(blur(solid, w * 0.09), 1e-3); detail = np.clip(lum / np.maximum(near, 1e-4), 0.45, 1.9) ** c.get('drawing', 0.75); field = np.ones((h, w, 1), np.float32) * np.array(c['mean'], np.float32)
    if c.get('second'):                                                        # a second colour in patches, or creeping in from the margin
        m = c.get('from_margin', 0); where = (1 - m) * (0.7 * cloud(rng, h, w, w * 0.2) + 0.4 * cloud(rng, h, w, w * 0.05)) + m * 2.2 * (1 - 2 * np.clip(edge / max(edge.max(), 1e-3), 0, 1)); t = np.quantile(where[solid], 1 - c.get('patches', 0.4)); a = smooth(t - 0.9, t + 0.9, where)[..., None]; field = field * (1 - a) + np.array(c['second'], np.float32) * a
    hue = rgb / np.maximum(lum, 1e-4)[..., None]; hue = hue / np.maximum(hue[solid].mean(0), 1e-3); colour = field * detail[..., None] * (1 + (np.clip(hue, 0.3, 2.2) - 1) * c.get('own', 0.4))
    if c.get('veins'): a = np.clip(c.get('lobe_veins', 0.35) * axis + rib, 0, 1)[..., None] * c.get('veined', 0.5); colour = colour * (1 - a) + np.array(c['veins'], np.float32) * a
    if c.get('as_it_is'):                                                      # what shines through green between small bodies takes their own mean colour
        usual = np.median(rgb[solid], 0); a = blur(smooth(1.0, 1.12, rgb[..., 1] / np.maximum(rgb[..., 0], 1e-3)) * smooth(1.05, 1.3, rgb[..., 1] / np.maximum(rgb[..., 2], 1e-3)), 0.7)[..., None]; colour = rgb * (1 - a) + usual * 0.8 * a
    colour = colour * (field[solid].mean(0) / np.maximum(colour[solid].mean(0), 1e-4)); colour = card.push_out(colour.astype(np.float32), alpha > 0.7)
    rough = np.clip(c.get('rough', 0.6) + 0.05 * axis + 0.08 * rib + 0.02 * cloud(rng, h, w, 9), 0.2, 1); through = np.clip(c.get('through', 0.8) * (1 - 0.3 * axis) * (1 - 0.6 * rib), 0, 1)
    ys, xs = np.nonzero(solid); edge0 = [xs.min() - 1, xs.max() + 2]; box = (slice(None), slice(max(edge0[0], 0), edge0[1])); fx = foot[0] - box[1].start; w = box[1].stop - box[1].start; crop = lambda a: a[box]
    told = {'widthRatio': round(w / h, 4), 'foot': [round(fx / w, 3), round((h - foot[1]) / h, 3)], 'rim': rim(crop(solid), (fx, foot[1]), c.get('rim_at', r.get('rim_at', RIM))), 'hull': rim(crop(solid), (fx, foot[1]), c.get('hull_at', r.get('hull_at', HULL))), 'cover': round(float(crop(solid).mean()), 3), 'mean': [round(float(v), 4) for v in colour[solid].mean(0)]}
    return crop(np.dstack([colour, alpha])), crop(N), crop(rough), crop(through), told


def main():
    r = json.load(open(sys.argv[1], encoding='utf-8')); W, H = r['size']; G = r.get('gutter', 6); loaded = {}; photos = lambda n: loaded.setdefault(n, fern.picture(r['photos'][n])); told = {}
    maps = [np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32), np.full((H, W, 3), (0.5, 0.5, 1), np.float32), np.full((H, W), 0.6, np.float32), np.zeros((H, W), np.float32)]; x = 0
    if '--cuts' in sys.argv:                                                   # every outline over its photograph, to judge the cut before anything else
        tiles = []
        for name, p in r['pieces'].items():
            img = photos(p['of']).copy(); m = cut(img, p); poly = region(p).astype(int); x0, y0 = np.maximum(poly.min(0) - 20, 0); x1, y1 = poly.max(0) + 21; img = img[y0:y1, x0:x1]; m = m[y0:y1, x0:x1]; z = min(4, 620 / img.shape[0]); img = cv2.resize(img, None, fx=z, fy=z, interpolation=cv2.INTER_CUBIC); m = cv2.resize(m, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_LINEAR); side = img.copy()
            cs, _ = cv2.findContours((m > 0.5).astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE); cv2.drawContours(side, cs, -1, (255, 0, 255), 1); cv2.polylines(side, [((spline(p['midrib'], 60)[0] - [x0, y0]) * z).astype(np.int32)], False, (255, 160, 0), 1); cv2.putText(side, name, (6, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2); t = np.zeros((640, side.shape[1] + 8, 3), np.uint8); t[:side.shape[0], :side.shape[1]] = side; tiles.append(t)
        rows, row, w = [], [], 0
        for t in tiles:
            if w + t.shape[1] > 2300 and row: rows.append(np.hstack(row)); row, w = [], 0
            row.append(t); w += t.shape[1]
        rows.append(np.hstack(row)); full = max(a.shape[1] for a in rows); cv2.imwrite(sys.argv[sys.argv.index('--cuts') + 1], np.vstack([np.pad(a, ((0, 0), (0, full - a.shape[1]), (0, 0))) for a in rows])); return
    for c in r.get('columns', []):                                             # the stalks' skins, over the whole height
        w, inner = c['wide'], c['wide'] - 8; mean, mono = np.array(c['mean'], np.float32), c.get('mono', 0.45); a = fern.strip(r['strips'][c['strip']], photos, inner, H); a = a * ((a @ LUM / (a @ LUM).mean()) ** (c.get('drawing', 1) - 1))[..., None]; a = a * (mean / a.reshape(-1, 3).mean(0)) * (1 - mono) + (a @ LUM / (a @ LUM).mean())[..., None] * mean * mono
        if c.get('end'): e = c['end']; b = fern.strip(r['strips'][e.get('strip', c['strip'])], photos, inner, H); b = (b @ LUM / (b @ LUM).mean())[..., None] * np.array(e['mean'], np.float32); t = smooth(e['from'][0], e['from'][1], 1 - np.arange(H) / H)[:, None, None]; a = a * (1 - t) + b * t
        wide = lambda m: np.concatenate([m[:, :1]] * 4 + [m] + [m[:, -1:]] * 4, 1); box = (slice(None), slice(x, x + w)); maps[0][box] = wide(a); maps[1][box] = 1; maps[3][box] = c.get('rough', 0.7); maps[4][box] = c.get('through', 0.02); told[c['name']] = {'uv': [round((x + 4) / W, 5), 0.0, round((x + w - 4) / W, 5), 1.0]}; x += w
    x += 10; top = 0; cells = {}                                               # (the columns are opaque to their edge: an empty strip, so that no outline reaches into them)
    for k, row in enumerate(r['rows']):
        high = row['high'] - 2 * G; at = x; held = 0
        for i, c in enumerate(row['cells']):
            hh = int(high * c.get('high', 1)); a, n, q, t, facts = leaflet(c, r, photos, hh, 11 + 17 * k + i); h, w = q.shape
            if at + w + 2 * G > W: print('NO ROOM for', c['name'], at, w); continue
            py, px = top + row['high'] - G - h - row['high'] * c.get('up', 0) // 1, at + G; py = int(py); big = (slice(max(py - G, 0), min(py + h + G, H)), slice(px - G, px + w + G)); pad = lambda m: np.pad(m, ((py - big[0].start, big[0].stop - py - h), (G, G)) + ((0, 0),) * (m.ndim - 2), mode='edge'); maps[0][big] = pad(a[..., :3])
            box = (slice(py, py + h), slice(px, px + w)); maps[1][box] = a[..., 3]; maps[2][box] = n; maps[3][box] = q; maps[4][box] = t * (a[..., 3] > 0.02); cells[c['name']] = (box, facts); told[c['name']] = {'uv': [round(v, 5) for v in (px / W, 1 - (py + h) / H, (px + w) / W, 1 - py / H)], **facts}
            held = max(held, w + 2 * G)
            if not c.get('stay'): at += held; held = 0                         # ("stay": the next one stands above it, "up" so much of the row)
        print(f'  row {k}: {at} of {W} pixels'); top += row['high']
    for c in r.get('fingers', []):                                             # a whole finger of a maidenhair: leaflets left and right of a dark rib, the smaller ones toward its end, for the farther levels
        px, py = c['at'][0] + G, c['at'][1] + G; w, h = c['wide'] - 2 * G, c['high'] - 2 * G; layer = [np.zeros((h, w) + m.shape[2:], np.float32) for m in maps]; layer[2][:] = (0.5, 0.5, 1); layer[3][:] = 0.6; rng = np.random.default_rng(c.get('seed', 5)); n = c['pairs']; long = c['long'] * w
        for k in range(n):
            for side in ((1, -1) if k % 2 else (-1, 1)):
                name = c['of'][int(rng.integers(len(c['of'])))]; box, f = cells[name]; hh = maps[1][box].shape[0]; t = (k + 0.5 + side * 0.22 + rng.uniform(-0.05, 0.05)) / n; size = long * np.interp(t, [0, 0.12, 0.6, 0.86, 1], [0.66, 1, 0.94, 0.62, 0.34]) * rng.uniform(0.94, 1.06); a = np.radians(np.interp(t, [0, 0.7, 1], [82, 72, 48]) + rng.uniform(-4, 4)); k2 = size / hh
                foot = np.array([w / 2 - side * 0.045 * long, h - 3 - t * (h - 6 - 0.2 * long)]); d = np.array([side * np.sin(a), -np.cos(a)]); e = np.array([-d[1] * side, d[0] * side]) * k2; up = -d * k2; o = foot - e * f['foot'][0] * maps[1][box].shape[1] - up * (hh * (1 - f['foot'][1])); M = np.array([[e[0], up[0], o[0]], [e[1], up[1], o[1]]], np.float32)
                parts = [cv2.warpAffine(cv2.GaussianBlur(m[box], (0, 0), max(0.35 / k2 - 0.35, 0.05)), M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0) for m in maps]; on = parts[1]
                for j, (m, q) in enumerate(zip(layer, parts)):
                    keep = on if m.ndim == 2 else on[..., None]
                    if j == 1: m[:] = np.maximum(m, q)
                    elif j == 0: m[:] = m * (1 - keep) + q * keep / np.maximum(on, 1e-3)[..., None] * np.clip(on * 1.2, 0, 1)[..., None]
                    else: m[:] = m * (1 - keep) + q * keep
        rib = np.clip(1.6 - np.abs(np.arange(w) - w / 2)[None, :] / (c.get('rib', 1.3) * np.linspace(0.6, 1, h)[:, None]), 0, 1) * (np.arange(h)[:, None] > 0.03 * h); layer[0] = layer[0] * (1 - rib[..., None]) + np.array(c['rib_mean'], np.float32) * rib[..., None]; layer[1] = np.maximum(layer[1], rib); layer[4] = layer[4] * (1 - rib)
        full = card.push_out(layer[0], layer[1] > 0.6); big = (slice(max(py - G, 0), min(py + h + G, H)), slice(px - G, px + w + G)); pad = np.pad(full, ((py - big[0].start, big[0].stop - py - h), (G, G), (0, 0)), mode='edge'); maps[0][big] = pad; box = (slice(py, py + h), slice(px, px + w)); maps[1][box] = layer[1]; maps[2][box] = layer[2]; maps[3][box] = layer[3]; maps[4][box] = layer[4]
        told[c['name']] = {'uv': [round(v, 5) for v in (px / W, 1 - (py + h) / H, (px + w) / W, 1 - py / H)], 'cover': round(float((layer[1] > 0.42).mean()), 3), 'finger': round(c['long'], 3)}
    for c in r.get('spears', []):                                              # a leaflet drawn out to fill a triangle, its foot the whole of one side: for the far level, where each is one triangle
        px, py = c['at'][0] + G, c['at'][1] + G; w, h = c['wide'] - 2 * G, c['high'] - 2 * G; box, f = cells[c['of']]; src = [m[box] for m in maps]; hh, ww = src[1].shape; on = src[1] > 0.42; fx = f['foot'][0] * ww; edge = np.zeros((2, hh), np.float32)
        for y in range(hh):
            xs = np.nonzero(on[y])[0]
            if len(xs): edge[0, y], edge[1, y] = max(fx - xs.min(), 1), max(xs.max() + 1 - fx, 1)
        edge = np.stack([blur(np.repeat(np.maximum(cv2.dilate(e[:, None], np.ones((int(hh * 0.05), 1), np.uint8))[:, 0], 1)[:, None], 3, 1), hh * 0.02)[:, 1] for e in edge]); y = (np.arange(h) + 0.5) / h * hh - 0.5; half = np.maximum((np.arange(h) + 0.5) / h * w / 2, 0.5); x = (np.arange(w) + 0.5 - w / 2)[None, :] / half[:, None]
        reach = np.stack([np.interp(y, np.arange(hh), e) for e in edge]); X = (fx + np.where(x < 0, x * reach[0][:, None], x * reach[1][:, None])).astype(np.float32); Y = np.repeat(y[:, None], w, 1).astype(np.float32); inside = np.abs(x) <= 1.0; out = [cv2.remap(m, X, Y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) for m in src]; a = out[1] * inside
        full = card.push_out(out[0], (a > 0.6)); big = (slice(max(py - G, 0), py + h + G), slice(px - G, px + w + G)); pad = lambda m: np.pad(m, ((py - big[0].start, G), (G, G)) + ((0, 0),) * (m.ndim - 2), mode='edge')[:big[0].stop - big[0].start]; maps[0][big] = pad(full)[:maps[0][big].shape[0]]
        box = (slice(py, py + h), slice(px, px + w)); maps[1][box] = a; maps[2][box] = np.where(a[..., None] > 0.42, out[2], (0.5, 0.5, 1)); maps[3][box] = out[3]; maps[4][box] = out[4]; told[c['name']] = {'uv': [round(v, 5) for v in (px / W, 1 - (py + h) / H, (px + w) / W, 1 - py / H)], 'cover': round(float((a > 0.42).sum() / inside.sum()), 3)}
    write = lambda m, name, mode: Image.fromarray((np.clip(m, 0, 1) * 255 + 0.5).astype(np.uint8), mode).save(os.path.join(LEAVES, f"{r['name']}_{name}.png"), optimize=True); grey = lambda m: np.repeat(m[..., None], 3, 2)
    write(np.dstack([srgb(maps[0]), maps[1]]), 'albedo', 'RGBA'); write(maps[2], 'normal', 'RGB'); write(grey(maps[3]), 'roughness', 'RGB'); write(grey(maps[4]), 'translucency', 'RGB')
    for k, v in told.items(): print(f'  {k}: {json.dumps(v)},')
    if '--sheet' in sys.argv:                                                  # on grey, and beneath it lit flat from the side: the relief alone
        a = srgb(maps[0]); on = maps[1][..., None]; L = np.array([-0.72, 0.42, 0.55]); L /= np.linalg.norm(L); s = np.clip((maps[2] * 2 - 1) @ L, 0, 1)[..., None]; lit = srgb(np.repeat(s * 0.5, 3, 2)); g = np.array([0.62, 0.66, 0.7]); Image.fromarray((np.clip(np.concatenate([a * on + g * (1 - on), lit * on + g * (1 - on)]), 0, 1) * 255).astype(np.uint8)).save(sys.argv[sys.argv.index('--sheet') + 1], quality=93)


if __name__ == '__main__':
    main()
