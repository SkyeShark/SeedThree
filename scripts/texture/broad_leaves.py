"""The large leaves of a herb, whole, out of photographs: each straightened along its midrib, its upper side, its under side and the colours of its year side by side in one picture.

    python scripts/texture/broad_leaves.py scripts/texture/recipes/<name>_leaves.json [--look sheet.jpg]

A leaf as long as a hand is seen from a hand's breadth, and every one of them is a bent sheet of its own (src/core/herb-leaves.js). So its picture has the whole leaf in it, the midrib
upright and straight (the sheet is folded along it), nothing of the day's light, and a relief in tenths of a millimetre that is built from its veins: they are found as fine light
lines, whatever the light, and stand up or lie sunk; the blade bulges between them. Never brightness as height. Out come, in assets/leaves/:

    <name>_albedo.png (with alpha), _normal.png, _roughness.png, _translucency.png

and, printed and written into the recipe as "cells", what the plant needs to know of each leaf: its rectangle, where in it the midrib runs and the foot stands, its length in life (mm), how wide the
rectangle is, and how far the leaf reaches to either side at even steps from the bottom of its rectangle to its tip (shares of its length), by which its sheet follows the outline.

The recipe: "sheet": [width, height], "photos": { id: { url, file, page, license } }, "leaves": a list, each with "part" and
  photo, midrib   the photograph's id, and the midrib in its pixels from foot to tip (a smooth line is laid through it)
  outline         its outline, traced by hand; `snap`: it may move by so many pixels to the edge the photograph shows there
  zoom            [x0, y0, z]: the points were read off a piece of the photograph that begins at x0, y0 and is drawn z times as large
  long_mm, tall   its length in life, and in the picture (texels); `broad`: x, where the photograph saw it at a slant
  strange         what differs from the leaf beside it by more than this at its margin (24, in steps of CIE Lab) lay behind it, and is covered
  clone           [x, y, radius, dx, dy]: a blemish covered with the leaf's own surface from the place dx, dy away
  half            'left' or 'right': the one half is taken for both (the other lay in shadow, or under another leaf); `twin`: its outline as well
  below           how far lobes at its base reach down past its foot (share of the picture's height)
  light, near     how much of the broad light and shade is taken out (0..1), and how near by (share of its length)
  veins           { mm, wide_mm, net_mm, rib_mm, rib_wide_mm, bulge_mm, dark }: how high the side veins, the fine net between them and the midrib stand (below 0: sunk), how wide they are; how far the blade bulges between them; dark: true: they show as
                  dark furrows in the photograph, not as light lines
  rib             the colour of its midrib (sRGB, in the light its blade reflects), where the photograph's own is not the species' usual one; `rib_strong`: how much of it (0..1)
  clear           how much of the shadow of the side veins is taken out of the light that comes through (0..1): in thin watery leaves they hardly show
  plates, rough, reflects, sheen   as in recipes/leaf_optics.json, for this leaf alone; `hairs`: what fine hairs scatter on top (linear; one number, or red, green and blue)
  under           instead of a photograph: the under side of the leaf before it in the list of that `part`: the same outline, the same veins, which stand up there; { of, blade, vein, rib } its colours (sRGB), measured on
                  photographs of under sides
  under_it        true: it stands in the picture beneath the one before it, not beside it
  left, right     instead of an outline: the two edges of a stalk, from its foot up: its skin, unrolled, `wide_mm` and long_mm of it, `tall` high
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
from compose_shoots import LEAVES, filled, smooth, to_linear, to_srgb
from small_leaves import LUM, curve, fetch, sampled
from leaf_optics import DRAWN, Through, optics
from palette import save

OVER, GUTTER, STEPS, BELOW = 2, 6, 24, 0.0075
blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s) if s > 0.2 else a
within = lambda a, m, s: blur(a * m, s) / np.maximum(blur(m, s), 1e-4)                 # smoothed inside a mask alone
byte = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)


def snapped(photo, line, reach):
    """an outline drawn to the edge that the photograph shows near it: the cheapest way along the strip round it"""
    n = 420; d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[line, line[:1]], axis=0), axis=1))]; at = np.linspace(0, d[-1], n, endpoint=False)
    P = np.stack([np.interp(at, d, np.r_[line[:, k], line[:1, k]]) for k in (0, 1)], -1); t = np.roll(P, -2, 0) - np.roll(P, 2, 0); t /= np.linalg.norm(t, axis=1, keepdims=True); out = np.stack([t[:, 1], -t[:, 0]], -1)
    if ((P - P.mean(0)) * out).sum() < 0: out = -out
    lab = cv2.cvtColor(np.clip(to_srgb(blur(photo, 1.2)), 0, 1).astype(np.float32), cv2.COLOR_RGB2Lab); off = np.arange(-reach, reach + 1); Q = P[:, None] + out[:, None] * off[None, :, None]
    look = lambda s: cv2.remap(lab, (Q[..., 0] + out[:, None, 0] * s).astype(np.float32), (Q[..., 1] + out[:, None, 1] * s).astype(np.float32), cv2.INTER_LINEAR)
    edge = np.linalg.norm(look(2.5) - look(-2.5), axis=-1); cost = -edge / np.percentile(edge, 95) + 0.5 * (off / reach) ** 2; best = None
    for turn in range(2):                                                                # (round once more, so that its end meets its beginning)
        total = cost[0].copy() if best is None else best; back = []
        for i in range(1, n + 1):
            steps = np.stack([np.pad(total, 3, constant_values=1e9)[3 + k:3 + k + len(off)] + 0.16 * abs(k) ** 1.5 for k in (-3, -2, -1, 0, 1, 2, 3)]); j = steps.argmin(0); back.append(np.clip(np.arange(len(off)) + j - 3, 0, len(off) - 1)); total = steps.min(0) + cost[i % n]
        best = total - total.min()
    k = int(best.argmin()); way = np.zeros(n)
    for i in range(n, 0, -1): way[i % n] = off[k]; k = int(back[i - 1][k])
    way = np.convolve(np.r_[way[-4:], way, way[:4]], np.ones(5) / 5, 'same')[4:-4]; return P + out * way[:, None]


def lines(tone, wide):
    """fine light lines of about this width (texels), whichever way they run: 0 and up"""
    s = max(0.8, wide * 0.5); g = blur(tone, s); xx, yy, xy = (cv2.Sobel(g, cv2.CV_32F, *o, ksize=5) for o in ((2, 0), (0, 2), (1, 1))); mean, dev = (xx + yy) / 2, np.sqrt(((xx - yy) / 2) ** 2 + xy ** 2)
    return np.maximum(-(mean - dev), 0) * s * s


def points(r, key): p = np.float64(r[key]); z = r.get('zoom'); return p / z[2] + np.float64(z[:2]) if z else p


def straight(photo, r):
    """the leaf upright: its colour as photographed, its alpha, and its measures; OVER times the texels"""
    rib = curve(points(r, 'midrib'), False); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(rib, axis=0), axis=1))]; long = d[-1]; s = np.linspace(0, 1, 200); fit = [np.poly1d(np.polyfit(d / long, rib[:, k], 4)) for k in (0, 1)]
    line = curve(points(r, 'outline'), True); line = snapped(photo, line, r['snap']) if r.get('snap') else line
    H = r['tall'] * OVER; low = r.get('below', BELOW); px = long / H * (1 / (0.9925 - low)); broad = r.get('broad', 1)           # the photograph's pixels in one of ours along the leaf; across, `broad` times as many of ours
    c = np.stack([f(s) for f in fit], -1); t = np.stack([np.polyder(f)(s) for f in fit], -1); t /= np.linalg.norm(t, axis=1, keepdims=True); side = np.stack([-t[:, 1], t[:, 0]], -1)
    near = np.linalg.norm(line[:, None] - c[None], axis=-1).argmin(1); across = ((line - c[near]) * side[near]).sum(1) / px * broad; left, right = -across.min() + 3 * OVER, across.max() + 3 * OVER; left, right = ([left] * 2 if r.get('half') == 'left' else [right] * 2) if r.get('twin') else (left, right); W = int(np.ceil((left + right) / OVER)) * OVER
    X, Y = np.meshgrid(np.arange(W) + 0.5 - left, (H * (1 - low) - np.arange(H) - 0.5) * px / long)
    place = [fit[k](np.clip(Y, -0.01, 1.01)) + np.interp(Y, s, side[:, k]) * X * px / broad + (np.interp(Y, s, t[:, k]) * (Y - np.clip(Y, -0.01, 1.01)) * long) for k in (0, 1)]
    for x, y, radius, dx, dy in r.get('clone', []):
        if r.get('zoom'): x, y, radius, dx, dy = x / r['zoom'][2] + r['zoom'][0], y / r['zoom'][2] + r['zoom'][1], radius / r['zoom'][2], dx / r['zoom'][2], dy / r['zoom'][2]
        x0, y0, m = int(x - radius * 1.3), int(y - radius * 1.3), int(radius * 2.6); yy, xx = np.mgrid[y0:y0 + m, x0:x0 + m]; k = smooth((1.2 - np.hypot(xx - x, yy - y) / radius) / 0.45)[..., None]; photo[y0:y0 + m, x0:x0 + m] = photo[y0:y0 + m, x0:x0 + m] * (1 - k) + photo[y0 + int(dy):y0 + int(dy) + m, x0 + int(dx):x0 + int(dx) + m] * k
    rgb = sampled(photo, *place, px)
    x0, y0 = np.floor(line.min(0)).astype(int) - 4; w, h = np.ceil(line.max(0)).astype(int) + 4 - [x0, y0]; mask = np.zeros((h * 4, w * 4), np.uint8); cv2.fillPoly(mask, [np.round((line - [x0, y0]) * 64).astype(np.int32)], 255, cv2.LINE_AA, 4)
    alpha = cv2.remap(blur(mask.astype(np.float32) / 255, 0.8), ((place[0] - x0) * 4 - 0.5).astype(np.float32), ((place[1] - y0) * 4 - 0.5).astype(np.float32), cv2.INTER_LINEAR)
    if r.get('half'):                                                                      # one half for both, each within its own outline
        mirror = lambda a: cv2.remap(a, (np.abs(X) * (-1 if r['half'] == 'left' else 1) + left - 0.5).astype(np.float32), np.repeat(np.arange(H, dtype=np.float32)[:, None], W, 1), cv2.INTER_LINEAR)
        core = blur((alpha > 0.98).astype(np.float32), 1.0); rgb = mirror(filled(rgb.astype(np.float32), (core > 0.99).astype(np.float32)))
        if r.get('twin'): alpha = mirror(alpha.astype(np.float32))
    return rgb.astype(np.float32), np.clip(alpha, 0, 1), left, r['long_mm'] / (H * (0.9925 - low))


def strip(photo, r):
    """a stalk's skin, half round it: colour and the light through it (none)"""
    a, b = points(r, 'left'), points(r, 'right'); h = r['tall']; w = round(r['wide_mm'] / r['long_mm'] * h); t = np.linspace(0, 1, 80); run = lambda p: np.stack([np.interp(t, np.linspace(0, 1, len(p)), p[:, k]) for k in (0, 1)], -1); a, b = run(a), run(b)
    v, g = np.meshgrid(np.linspace(1, 0, h), np.linspace(-1.15, 1.15, w), indexing='ij'); s = (0.5 + 0.5 * np.sin(g))[..., None]; at = lambda e: np.stack([np.interp(v, t, e[:, k]) for k in (0, 1)], -1); P = at(a) * (1 - s) + at(b) * s; px = np.linalg.norm(np.diff((a + b) / 2, axis=0), axis=1).sum() / h
    lg = np.log(np.maximum(sampled(photo, P[..., 0], P[..., 1], px).astype(np.float32), 1e-4)); lg = lg - blur(np.median(lg, 0)[None].repeat(5, 0), 1.5)[:1]; lg = lg - 0.7 * cv2.GaussianBlur(lg, (0, 0), sigmaX=w * 0.4, sigmaY=h * 0.12); rgb = np.exp(lg); rgb = rgb * (to_linear(np.float32(r['colour']) / 255) / rgb.reshape(-1, 3).mean(0)); tone = lg.mean(-1); z = 0.05 * (blur(tone, 1.0) - blur(tone, 4.0)) / max(1e-6, tone.std())
    dy, dx = np.gradient(z * h / r['long_mm']); n = np.stack([-dx, dy, np.ones_like(dx)], -1); return rgb.astype(np.float32), np.ones((h, w), np.float32), (n / np.linalg.norm(n, axis=-1, keepdims=True)).astype(np.float32), np.full((h, w), r['rough'], np.float32), np.zeros((h, w, 3), np.float32), w / 2, w


def leaf(photo, r):
    """one leaf's maps: linear colour, alpha, height (mm), its veins, where its midrib runs (texels), a texel in mm"""
    rgb, alpha, mid, mm = straight(photo.copy(), r); H, W = alpha.shape; core = cv2.erode((alpha > 0.97).astype(np.uint8), np.ones((3, 3), np.uint8), iterations=OVER * 2).astype(np.float32)
    deep = cv2.erode((alpha > 0.97).astype(np.uint8), np.ones((3, 3), np.uint8), iterations=round(5 / mm)).astype(np.float32); lab = cv2.cvtColor(np.clip(to_srgb(blur(rgb, OVER)), 0, 1).astype(np.float32), cv2.COLOR_RGB2Lab); near = np.stack([within(lab[..., k], deep, 9 / mm) for k in range(3)], -1)
    odd = (np.linalg.norm((lab - near) * np.float32([0.7, 1, 1]), axis=-1) > r.get('strange', 24)) & (deep < 0.5); core = core * (1 - cv2.dilate(odd.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=OVER * 2)); rgb = filled(rgb, core)
    # without the broad light on it, in lightness and in hue
    y, m = rgb @ LUM, core; share = r.get('light', 0.85); s = H * r.get('near', 0.07); broad = within(y, m, s); mean = float((y * m).sum() / m.sum()); rgb = rgb * np.clip((mean / np.maximum(broad, 1e-4)) ** share, 0.25, 4)[..., None]
    if r.get('hue', 0.7): soft = np.stack([within(rgb[..., k], m, s) for k in range(3)], -1); all_ = (rgb * m[..., None]).sum((0, 1)) / m.sum(); rgb = rgb * np.clip((all_ / np.maximum(soft, 1e-4)) ** r.get('hue', 0.7), 0.3, 3)
    v = {'mm': -0.22, 'wide_mm': 0.8, 'net_mm': -0.07, 'rib_mm': -0.3, 'rib_wide_mm': 3.2, 'bulge_mm': 0.55, **r.get('veins', {})}; Y, X = np.mgrid[0:H, 0:W].astype(np.float32); low = r.get('below', BELOW); up = np.clip((H * (1 - low) - Y) / (H * (0.9925 - low)), 0, 1); from_rib = np.abs(X + 0.5 - mid) * mm
    tone = np.log(np.maximum(rgb @ LUM, 1e-4)).astype(np.float32); hold = blur(core, 2 * OVER) ** 2; wide = v['rib_wide_mm'] * (1 - 0.72 * up); rib = 1 - smooth((from_rib - wide * 0.42) / (wide * 0.22))
    look = -tone if v.get('dark') else tone; main = lines(look, v['wide_mm'] / mm) * hold; main = main / np.maximum(within(main, core, 16 / mm), 0.35 * float(main[core > 0].mean())); main = smooth((main / max(1e-6, np.quantile(main[core > 0], 0.965)) - 0.3) / 0.7); net = lines(look, 0.36 * v['wide_mm'] / mm) * hold; net = smooth((net / max(1e-6, np.quantile(net[core > 0], 0.95)) - 0.25) / 0.75)
    # only what runs on for a while is a side vein: weak specks are the net's
    n, label, stats, _ = cv2.connectedComponentsWithStats((main > 0.35).astype(np.uint8), connectivity=8); far = np.hypot(stats[:, cv2.CC_STAT_WIDTH], stats[:, cv2.CC_STAT_HEIGHT]) * mm; main = main * blur((far > 6)[label] * (label > 0).astype(np.float32), 0.8 * OVER)
    away = cv2.distanceTransform((np.maximum(main, rib) < 0.45).astype(np.uint8), cv2.DIST_L2, 5) * mm; edge = cv2.distanceTransform((alpha > 0.5).astype(np.uint8), cv2.DIST_L2, 5) * mm
    z = v['bulge_mm'] * blur(1 - np.exp(-away / 2.2), 0.5 / mm) + v['mm'] * blur(main, 0.35 * OVER) * (1 - rib) + v['net_mm'] * blur(net, 0.3 * OVER) * (1 - main) * (1 - rib) + v['rib_mm'] * blur(rib, OVER) - 0.35 * np.exp(-edge / 0.5)
    return dict(rgb=rgb, alpha=alpha, z=z, main=main * (1 - rib), net=net * (1 - main) * (1 - rib), rib=rib, mid=mid, mm=mm, up=up, core=core)


def under(top, r):
    """the other side of a leaf: the same veins, which stand up there, pale; between them felt"""
    q = r['under']; lin = lambda c: to_linear(np.float32(c) / 255); blade, vein, rib = lin(q['blade']), lin(q['vein']), lin(q['rib']); g = top['rgb'] @ LUM; H, W = g.shape; rng = np.random.default_rng(q.get('seed', 3))
    fine = np.clip(g / np.maximum(within(g, top['core'], 1.6 / top['mm']), 1e-4), 0.6, 1.5) ** 0.45; felt = blur(rng.standard_normal((H, W)).astype(np.float32), 0.6 * OVER); felt = 1 + 0.045 * felt / felt.std(); cloud = blur(rng.standard_normal((H, W)).astype(np.float32), H * 0.04); cloud = 1 + 0.05 * cloud / cloud.std()
    a, b, c = (blur(top[k], 0.5 * OVER)[..., None] for k in ('main', 'net', 'rib')); rgb = blade * (fine * felt * cloud)[..., None]; rgb = rgb * (1 - 0.34 * b) + vein * 0.34 * b; rgb = rgb * (1 - 0.8 * a) + vein * 0.8 * a; rgb = rgb * (1 - c) + rib * (0.85 + 0.15 * felt)[..., None] * c
    v = {'mm': 0.45, 'net_mm': 0.1, 'rib_mm': 1.7, **r.get('veins', {})}; round_ = np.sqrt(np.clip(top['rib'], 0, 1)); return {**top, 'rgb': rgb.astype(np.float32), 'z': v['mm'] * blur(top['main'], 0.9 * OVER) + v['net_mm'] * blur(top['net'], 0.5 * OVER) + v['rib_mm'] * blur(round_, 2.2 * OVER) + 0.02 * (felt - 1) / 0.045}


def maps(q, r, table):
    """what goes into the picture: colour, alpha, normal, roughness, the light through (linear), at the picture's own texels"""
    H, W = q['alpha'].shape; tall = r['tall']; w = round(W / H * tall); down = lambda a: cv2.resize(a.astype(np.float32), (w, tall), interpolation=cv2.INTER_AREA)
    dy, dx = np.gradient(blur(q['z'], 0.6 * OVER) / q['mm']); n = np.stack([-dx, dy, np.ones_like(dx)], -1); n = down(n / np.linalg.norm(n, axis=-1, keepdims=True)); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    rgb, alpha, ribs = down(q['rgb']), down(q['alpha']), down(np.clip(0.75 * q['rib'] + 0.3 * q['main'] + 0.08 * q['net'], 0, 1)); old = 0.85 * (1 - ribs); old = np.maximum(old, 0.16)
    if r.get('reflects'): green = rgb[down(q['core']) > 0.9].mean(0); rgb = rgb * (1.2 * r['reflects'][1] / green[1])                             # (exposed as it should be, before the leaf's own colour is worked out)
    own, through, facts, _ = optics(np.dstack([to_srgb(rgb), alpha]).astype(np.float32), old, r['plates'], r.get('reflects'), r.get('sheen', True), table); hairs = r.get('hairs', 0)
    if r.get('mean'): core = down(q['core']) > 0.9; own = own * (to_linear(np.float32(r['mean']) / 255) / own[core].mean(0))                       # (a yellow or a felted leaf: brought to its own mean colour)
    if r.get('mean'): through = np.stack([table(own[..., k] + table.surface, r['plates'] * (1 + 1.5 * ribs)) for k in range(3)], -1)
    if r.get('clear'): side = np.clip(cv2.dilate(down(q['main'] + 0.5 * q['net']), np.ones((3, 3), np.uint8)) * 1.5, 0, 1); soft = np.stack([within(through[..., k], (1 - side) * alpha, 5) for k in range(3)], -1); side = (r['clear'] * side)[..., None]; through = through * (1 - side) + soft * side
    if 'under' in r: own, through = rgb, cv2.resize(q['through'], (w, tall), interpolation=cv2.INTER_AREA)                                            # (what passes a leaf upward passes it downward)
    if 'rib' in r: g = own @ LUM; k = (r.get('rib_strong', 0.6) * blur(down(q['rib']), 0.8))[..., None]; fine = np.clip(g / np.maximum(blur(g, 3), 1e-4), 0.75, 1.3)[..., None]; own = own * (1 - k) + to_linear(np.float32(r['rib']) / 255) * fine * k              # (a stout pale midrib, as the species has it)
    own = own + np.float32(hairs)
    rough = np.clip(r['rough'] * (1 - 0.1 * down(q['main']) - 0.06 * down(q['rib'])), 0, 1); on = alpha > 0.9; print(f"{r['part']:8} {w:4} x {tall}  own colour {np.round(own[on].mean(0), 3)}  through {np.round(through[on].mean(0), 3)}")
    return own, alpha, n, rough, through, q['mid'] / OVER * (w / (W / OVER)), w


def main():
    file = sys.argv[1]; recipe = json.load(open(file, encoding='utf-8')); W, H = recipe['sheet']; table = Through(); photos = {k: fetch(p) for k, p in recipe['photos'].items()}; done, x, cells, col = {}, GUTTER, [], None
    rgb, alpha, normal, rough, light = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32), np.zeros((H, W, 3), np.float32) + np.float32([0, 0, 1]), np.full((H, W), 0.7, np.float32), np.zeros((H, W, 3), np.float32)
    for r in recipe['leaves']:
        if 'left' in r: own, al, n, ro, thr, mid, w = strip(photos[r['photo']].astype(np.float32), r)
        else: q = done[r['part']] = under(done[r['under']['of']], r) if 'under' in r else leaf(photos[r['photo']].astype(np.float32), r); own, al, n, ro, thr, mid, w = maps(q, r, table); q['through'] = thr
        h = r['tall']; stacked = r.get('under_it')
        if stacked: x0, y0 = col[0], col[1]
        else: x0, y0 = x, GUTTER; x += w + GUTTER
        col = (x0, y0 + h + GUTTER); box = np.s_[y0:y0 + h, x0:x0 + w]
        if x0 + w > W or y0 + h > H: sys.exit(f"the sheet is full at {r['part']}: {x0 + w} x {y0 + h} of {W} x {H}")
        if stacked: x = max(x, x0 + w + GUTTER)
        rgb[box], alpha[box], normal[box], rough[box], light[box] = own, al, n, ro, thr
        if 'left' in r: cells.append({'part': r['part'], 'uv': [round(v, 5) for v in (x0 / W, 1 - (y0 + h) / H, (x0 + w) / W, 1 - y0 / H)], 'long': r['long_mm'], 'wide': r['wide_mm']}); continue
        # how far it reaches at even steps from its lowest point to its tip, in shares of its length from foot to tip
        low = r.get('below', BELOW); long = h * (0.9925 - low); rows = []
        for i in range(STEPS + 1):
            a, b = (int(np.clip(h - (i + e) / STEPS * h * 0.9925, 0, h - 1)) for e in (0.5, -0.5)); on = np.nonzero((al[a:b + 1] > 0.3).any(0))[0]; rows.append((round(float(mid - on.min()) / long, 4), round(float(on.max() + 1 - mid) / long, 4)) if len(on) else (0.0, 0.0))
        cells.append({'part': r['part'], 'uv': [round(v, 5) for v in (x0 / W, 1 - (y0 + h) / H, (x0 + w) / W, 1 - y0 / H)], 'mid': round(float(mid / w), 4), 'foot': round(float(low), 4), 'long': r['long_mm'], 'wide': round(w / long, 4), 'left': [a for a, _ in rows], 'right': [b for _, b in rows]})
    print(f'{x} of {W} columns taken'); rgb = filled(rgb, alpha); light = filled(light, alpha); inside = alpha > 0.6; peak = np.maximum(np.percentile(light[inside], 99, axis=0), 0.002); print('transmit', [round(float(v), 3) for v in peak / DRAWN]); stem = os.path.join(LEAVES, recipe['name'])
    half = lambda a: cv2.resize(a, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
    save(stem + '_albedo.png', np.dstack([byte(to_srgb(rgb)), byte(alpha)])); n = half(normal) if recipe.get('half_normals', True) else normal; n /= np.linalg.norm(n, axis=-1, keepdims=True); Image.fromarray(byte(n * 0.5 + 0.5)).save(stem + '_normal.png', optimize=True)
    Image.fromarray(byte(half(rough))).save(stem + '_roughness.png', optimize=True); Image.fromarray(byte(np.clip(half(light) / peak, 0, 1))).quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(stem + '_translucency.png', optimize=True)
    recipe['cells'] = cells; head = {k: v for k, v in recipe.items() if k not in ('photos', 'leaves', 'cells')}; one = lambda v: json.dumps(v, ensure_ascii=False)
    text = one(head)[:-1] + ',\n "photos": {\n  ' + ',\n  '.join(f'{one(k)}: {one(v)}' for k, v in recipe['photos'].items()) + '\n }' + ''.join(f',\n "{k}": [\n  ' + ',\n  '.join(one(v) for v in recipe[k]) + '\n ]' for k in ('leaves', 'cells')) + '\n}\n'
    open(file, 'w', encoding='utf-8', newline='\n').write(text)
    if '--look' in sys.argv:
        L = np.float32([-0.62, 0.42, 0.66]); shade = np.clip(normal @ (L / np.linalg.norm(L)), 0, 1)[..., None]; a = alpha[..., None]; back = np.float32([0.13, 0.14, 0.15]); show = lambda c: byte(to_srgb(c * a + back * (1 - a)))
        Image.fromarray(np.vstack([show(rgb * 2.2), show(rgb * 2.2 * (0.25 + 1.05 * shade)), show((0.4 * (0.2 + shade)).repeat(3, 2)), show(light * 3)])).save(sys.argv[sys.argv.index('--look') + 1], quality=92)


if __name__ == '__main__':
    main()
