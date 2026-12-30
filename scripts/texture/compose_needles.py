"""Needle shoots for a conifer's cards: every needle grown in space round its twig, then pictured.

    python scripts/texture/compose_needles.py scripts/texture/recipes/<name>_needles.json [--preview out.png]

A conifer's shoot is no flat feather. A pine's needles burst from the last hand's breadth of a twig toward every side; a
fir's stand round twigs that fork and hang. Pressed flat in one picture, with one tidy outline, they read as the lobed leaf of
a broadleaf tree. Here each needle is a thin round strip in space, at its real length and thickness: those that point at
the viewer look short, near ones cover and shade those behind. Out come the four maps of an atlas, as from compose_shoots.py:

    assets/leaves/<out>_albedo.png, _normal.png, _roughness.png, _translucency.png

and, printed, each piece's rectangle for the preset (three.js UV, v up), its width / length and its real length.

Needs Python 3 with numpy, opencv-python and pillow. The recipe (metres, degrees, linear colours):

    { "name": "loblolly", "out": "loblolly_tufts", "size": 2048,
      "needle": {
        "length": 0.18, "vary": 0.14,        a needle's length and how much it varies
        "width": 0.0015,
        "bundle": 3, "spread": 8,            needles that share one foot (pines), and how far they stand apart
        "bend": [4, 26],                     how far each one curves over its length, toward where the twig points
        "rgb": [0.07, 0.1, 0.035], "tone": 0.16,   its colour, and how much bundles differ in lightness and hue
        "pale": [0.3, 1.25],                 the share of them seen from their paler side, and how much paler that is
        "old": [0.04, [0.2, 0.15, 0.05]],    the share that has yellowed, and that colour
        "tip": [0.15, 0.13, 0.05],           the colour of their very ends
        "sheath": [0.012, [0.1, 0.06, 0.035]],     the brown sleeve at a bundle's foot: its length and colour
        "inner": 0.45,                       how dark it is at a needle's foot, deep in the shoot, against its tip (1: no darker)
        "rough": 0.55, "through": 0.4 },
      "twig": { "rgb": [0.12, 0.08, 0.05], "old_rgb": [0.1, 0.09, 0.08], "width": 0.006 },
      "shade": 0.55,                         how dark it gets between the needles
      "pieces": [
        { "slot": [0, 0, 1024, 1024],        where in the atlas: x, y, w, h in pixels from the top left
          "seed": 3,
          "twig": 0.05,                      the twig's length; "hide": true leaves its wood out of the picture (the tree's own is there)
          "bundles": 24,                     how many bundles stand on it, or "per_cm": 14 on each centimetre of twig
          "lean": [70, 8],                   how far they stand off the twig: at its foot, and at its end (a pine's evenly over the ball)
          "flat": 0,                         0..1 how much they part to the two sides (a fir's twigs seen from above)
          "bare": 0.1,                       the share of the twig without needles at its foot
          "bud": 0.012,                      a bud at its end, that long
          "sides": {                         side twigs, for a whole spray
            "count": 12, "from": 0.12,       how many, and where the first one stands
            "length": [0.12, 0.2, 0.05],     of the first, of the longest (at "peak" 0.3 of the way) and of the last one
            "lean": [58, 40], "vary": 0.3,   how far they stand off the axis (first, last), and how much their lengths differ
            "rise": 12,                      how far they leave the picture's plane, either way
            "fork": 3,                       small twigs on each long one
            "bare": 0.4, "bundles": 40 } }   a pine's: their share without needles, and the bundles of the tuft at their end
      ] }
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

from compose_shoots import LEAVES, OVER, Picture, filled, smooth, to_srgb, unit

GOLDEN = np.radians(137.508)
Z = np.float64([0, 0, 1])
LIGHT = np.float32([0.2126, 0.7152, 0.0722])


def strip(line, radius):
    """a round thing as the strip of it that is seen from +z, three points across, lit as round"""
    way = unit(np.gradient(line, axis=0))
    side = np.stack([way[:, 1], -way[:, 0], np.zeros(len(way))], -1)
    flat = np.linalg.norm(side, axis=1, keepdims=True)
    side = np.where(flat > 1e-3, side / np.maximum(flat, 1e-9), [1, 0, 0])
    up = unit(np.cross(side, way))
    up = np.where(up[:, 2:] < 0, -up, up)
    a = np.radians([-78, 0, 78])[None, :, None]
    normal = side[:, None] * np.sin(a) + up[:, None] * np.cos(a)
    return line[:, None] + normal * np.asarray(radius)[:, None, None], normal


def turned(d, toward, angle):
    """direction `d` turned by `angle` toward the direction `toward`"""
    axis = np.cross(d, toward)
    size = np.linalg.norm(axis)
    if size < 1e-6:
        return d
    axis = axis / size
    return d * np.cos(angle) + np.cross(axis, d) * np.sin(angle)


def bent(start, d0, toward, length, bend, steps):
    """a line of `length` that leaves `start` along d0 and has turned by `bend` toward `toward` at its end"""
    axis = np.cross(d0, toward)
    size = np.linalg.norm(axis)
    axis = axis / size if size > 1e-6 else np.cross(d0, [0.3, 0.5, 0.8])
    a = (np.arange(steps) + 0.5)[:, None] / steps * bend
    way = d0 * np.cos(a) + np.cross(axis, d0) * np.sin(a)
    return np.concatenate([[start], start + np.cumsum(way, 0) * (length / steps)])


class Shoot:
    """the strips of one piece, in metres, its foot at the origin, growing toward +y, seen from +z"""

    def __init__(self, piece, recipe):
        self.rng = np.random.default_rng(piece.get('seed', 1))
        self.piece = piece
        self.n = {'length': 0.03, 'vary': 0.12, 'width': 0.0014, 'bundle': 1, 'spread': 8, 'bend': [0, 14], 'rgb': [0.05, 0.08, 0.035], 'tone': 0.15, 'pale': [0.25, 1.25],
                  'old': [0, [0.2, 0.15, 0.05]], 'tip': None, 'sheath': None, 'inner': 0.6, 'rough': 0.55, 'through': 0.4, **recipe.get('needle', {}), **piece.get('needle', {})}
        self.wood = {'rgb': [0.12, 0.08, 0.05], 'old_rgb': [0.1, 0.09, 0.08], 'width': 0.006, **recipe.get('twig', {})}
        self.parts = []           # (points, normals, share of the length at each row, colour at each row, roughness, translucency)
        long = piece.get('twig', 0.05)
        ts = np.linspace(0, 1, 30)
        sway, lift = self.rng.uniform(-0.05, 0.05), self.rng.uniform(-0.04, 0.04)
        axis = np.stack([sway * long * ts ** 2 + 0.008 * long * np.sin(ts * self.rng.uniform(5, 9)), long * ts, lift * long * np.sin(ts * np.pi)], -1)
        self.twig(axis, self.wood['width'], piece.get('bare', 0), piece.get('bundles'), piece.get('bud', 0), drawn=not piece.get('hide'))
        sides = piece.get('sides')
        if sides:
            self.sides(axis, long, sides)

    def sides(self, axis, long, sides):
        rng, count = self.rng, sides['count']
        first, longest, last = sides['length']
        peak, start = sides.get('peak', 0.3), sides.get('from', 0.12)
        ts, hand = np.linspace(0, 1, len(axis)), rng.integers(2) * 2 - 1
        for i in range(count):
            t = start + (0.97 - start) * (i + rng.uniform(-0.35, 0.35)) / max(1, count - 1)
            t = min(0.985, max(start * 0.7, t))
            k = (t - start) / (0.97 - start)
            size = np.interp(k, [0, peak, 1], [first, longest, last]) * (1 + rng.uniform(-1, 0.6) * sides.get('vary', 0.3))
            hand = -hand if rng.random() < 0.86 else hand
            lean = np.radians(np.interp(k, [0, 1], sides.get('lean', [58, 40])) + rng.normal(0, 7))
            rise = np.radians(rng.normal(0, sides.get('rise', 12)))
            at = np.array([np.interp(t, ts, axis[:, c]) for c in range(3)])
            d = np.array([hand * np.sin(lean) * np.cos(rise), np.cos(lean) * np.cos(rise), np.sin(rise)])
            line = bent(at, d, np.array([hand * 0.15, 1, 0]), size, np.radians(rng.uniform(4, 26)), 12)
            self.twig(line, self.wood['width'] * (0.45 + 0.5 * size / max(longest, 1e-6)), sides.get('bare', 0.02), sides.get('bundles') and int(sides['bundles'] * rng.uniform(0.8, 1.2)), 0)
            forks = int(round(sides.get('fork', 0) * min(1.3, size / longest) + rng.uniform(-0.5, 0.5)))
            other = rng.integers(2) * 2 - 1
            for j in range(forks):
                u = 0.22 + 0.6 * (j + rng.uniform(0, 1)) / max(1, forks)
                way = unit(np.array([np.interp(u, np.linspace(0, 1, 13), np.gradient(line[:, c])) for c in range(3)]))
                foot = np.array([np.interp(u, np.linspace(0, 1, 13), line[:, c]) for c in range(3)])
                other = -other
                off = np.radians(rng.uniform(30, 50)) * other
                d2 = np.array([way[0] * np.cos(off) + way[1] * np.sin(off), -way[0] * np.sin(off) + way[1] * np.cos(off), way[2] + rng.normal(0, 0.12)])
                self.twig(bent(foot, unit(d2), way, size * rng.uniform(0.32, 0.62) * (1.1 - 0.55 * u), np.radians(rng.uniform(2, 18)), 8), self.wood['width'] * 0.42, 0.02, None, 0)

    def twig(self, line, width, bare, bundles, bud, drawn=True):
        """one twig with its needles"""
        rng, n, piece = self.rng, self.n, self.piece
        steps = np.linalg.norm(np.diff(line, axis=0), axis=1)
        s = np.concatenate([[0], np.cumsum(steps)])
        long, share = s[-1], s / s[-1]
        way = unit(np.gradient(line, axis=0))
        if drawn:
            grey = smooth((0.55 - share) / 0.6)[:, None] * min(1, long / 0.3)
            colour = np.float32(self.wood['rgb']) * (1 - grey) + np.float32(self.wood['old_rgb']) * grey
            colour = colour * (1 + 0.22 * np.sin(share * long * 900 + rng.uniform(0, 6)))[:, None]
            self.parts.append((*strip(line, width / 2 * (1 - 0.55 * share)), share, colour, 0.85, 0.02))
        if bud:
            t = np.linspace(0, 1, 9)
            self.parts.append((*strip(line[-1] + way[-1] * (t * bud)[:, None], np.maximum(1e-5, width * 0.75 * np.sin(np.pi * np.clip(t * 0.86 + 0.14, 0, 1)) ** 0.8)), t, np.tile(np.float32(self.wood['rgb']) * [1.5, 1.15, 0.9], (9, 1)), 0.6, 0.03))
        count = bundles if bundles is not None else int(round(piece.get('per_cm', 14) * long * 100 * (1 - bare)))
        lean0, lean1 = piece.get('lean', [65, 20])
        flat, spin = piece.get('flat', 0), rng.uniform(0, 7)
        whole = 1 + rng.normal(0, n['tone'] * 0.7)                            # (one twig is lighter than the next)
        for i in range(count):
            u = bare + (1 - bare) * (i + rng.random()) / count
            at = np.array([np.interp(u, share, line[:, c]) for c in range(3)])
            T = unit(np.array([np.interp(u, share, way[:, c]) for c in range(3)]))
            S = unit(np.cross(T, Z)) if abs(T[2]) < 0.97 else np.array([1.0, 0, 0])
            U = np.cross(S, T)
            az = spin + GOLDEN * i + rng.normal(0, 0.25)
            out = unit(U * np.cos(az) * (1 - 0.75 * flat) + S * np.sin(az))
            # ever more along the twig toward its end: a pine's over the whole tuft, a fir's over the last three centimetres
            if bundles is not None:
                lean = np.arccos(np.interp((u - bare) / (1 - bare), [0, 1], np.cos(np.radians([lean0, lean1])))) + np.radians(rng.normal(0, 6))
            else:
                lean = np.radians(lean0 + (lean1 - lean0) * max(0, 1 - (1 - u) * long / 0.05) + rng.normal(0, 7))
            d0 = T * np.cos(lean) + out * np.sin(lean)
            value, warm = whole + rng.normal(0, 1) * n['tone'], rng.normal(0, 1) * n['tone'] * 0.45
            tint = np.float32([value * (1 + warm), value, value * (1 - warm)]).clip(0.35, 2)
            colour = np.float32(n['rgb'])
            if rng.random() < n['old'][0]:
                colour = np.float32(n['old'][1])
            elif rng.random() < n['pale'][0]:
                grey = float(colour @ LIGHT)
                colour = (colour * 0.62 + grey * 0.38) * n['pale'][1]
            colour = colour * tint
            base = at + out * width * 0.3
            for _ in range(max(1, n['bundle'])):
                d = d0
                if n['bundle'] > 1:
                    d = turned(d0, unit(rng.normal(0, 1, 3)), np.radians(n['spread']) * rng.uniform(0.4, 1.3))
                size = n['length'] * (1 + rng.normal(0, n['vary']))
                bend = np.radians(rng.uniform(*n['bend']))
                k = 3 if n['length'] < 0.05 else 6
                run = bent(base, d, T, size, bend, k)
                t = np.linspace(0, 1, k + 1)
                if k == 3:
                    t = np.array([0, 0.3, 0.85, 1])
                    run = np.stack([np.interp(t, np.linspace(0, 1, 4), run[:, c]) for c in range(3)], -1)
                radius = n['width'] / 2 * np.where(t > 0.999, 0.18, 1) * (0.85 + 0.15 * np.minimum(1, t * 8))
                rgb = np.tile(colour, (k + 1, 1)) * (n['inner'] + (1.08 - n['inner']) * smooth(t * 1.25))[:, None]
                if n['sheath']:
                    on = smooth((n['sheath'][0] * 1.4 - t * size) / (n['sheath'][0] * 0.8))[:, None]
                    rgb = rgb * (1 - on) + np.float32(n['sheath'][1]) * on
                if n['tip']:
                    on = (smooth((t - 0.9) / 0.1) * 0.7)[:, None]
                    rgb = rgb * (1 - on) + np.float32(n['tip']) * on
                self.parts.append((*strip(run, radius), t, rgb, n['rough'], n['through']))


def picture(piece, recipe):
    """one piece's maps at the size of its slot, and its width and length (m)"""
    parts = Shoot(piece, recipe).parts
    pts = np.concatenate([p[0].reshape(-1, 3) for p in parts])
    half, top = np.abs(pts[:, 0]).max() * 1.012, pts[:, 1].max() * 1.006
    w, h = piece['slot'][2], piece['slot'][3]
    margin = recipe.get('margin', 10)
    scale = min((w - 2 * margin) / (2 * half), (h - 2 * margin) / top)       # pixels a metre
    pw, ph = int(round(2 * half * scale)), int(round(top * scale))
    big, k = Picture(pw * OVER, ph * OVER), scale * OVER
    for i, (P, N, share, *_) in enumerate(parts):
        Q = np.stack([(P[..., 0] + half) * k, (top - P[..., 1]) * k, P[..., 2] * k], -1)
        big.draw(i, Q, np.stack(np.broadcast_arrays(np.arange(len(share), dtype=float)[:, None], np.zeros(3)), -1), N, None)
    solid = big.id >= 0
    H, W = solid.shape
    rgb, rough, through, normal = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32), np.zeros((H, W), np.float32), np.zeros((H, W, 3), np.float32)
    # each sample's colour: between the rows of its strip
    first = np.cumsum([0] + [len(p[2]) for p in parts])
    rows = np.concatenate([p[3] for p in parts]).astype(np.float32)
    ids, along = big.id[solid], big.uv[solid][:, 0]
    last = first[ids + 1] - 1
    low = np.minimum(first[ids] + along.astype(int), last)
    high, mix = np.minimum(low + 1, last), (along - along.astype(int))[:, None]
    rgb[solid] = rows[low] * (1 - mix) + rows[high] * mix
    rough[solid], through[solid] = np.float32([p[4] for p in parts])[ids], np.float32([p[5] for p in parts])[ids]
    n = unit(big.n[solid])
    normal[solid] = np.where(n[:, 2:] < 0, -n, n)
    cover = solid.astype(np.float32)
    small = lambda m: cv2.resize(m, (pw, ph), interpolation=cv2.INTER_AREA)
    alpha = small(cover)
    whole = np.maximum(alpha, 1e-6)
    mean = lambda m: small(m * (cover[..., None] if m.ndim == 3 else cover)) / (whole[..., None] if m.ndim == 3 else whole)
    # the light that finds its way between the needles: how many stand higher close by, and how deep inside the shoot a place is
    z = np.where(solid, big.z / k, -9).astype(np.float32)
    top_z = cv2.dilate(z, np.ones((OVER, OVER), np.uint8))[OVER // 2::OVER, OVER // 2::OVER][:ph, :pw]
    shade, dirs, reach = np.zeros((ph, pw), np.float32), 10, (0.0025, 0.006, 0.014)
    for r in reach:
        d = max(1.0, r * scale)
        for a in np.arange(dirs) / dirs * 2 * np.pi + r * 1000:
            higher = cv2.warpAffine(top_z, np.float32([[1, 0, np.cos(a) * d], [0, 1, np.sin(a) * d]]), (pw, ph), flags=cv2.INTER_NEAREST, borderValue=-9) - top_z
            shade += smooth(higher / (1.2 * r)) / (dirs * len(reach))
    dim = np.clip(1 - recipe.get('shade', 0.5) * 1.6 * cv2.GaussianBlur(shade, (0, 0), 0.8), 0.3, 1)[..., None]
    return {'rgb': mean(rgb) * dim, 'alpha': alpha, 'normal': unit(mean(normal)), 'rough': mean(rough), 'through': mean(through)}, 2 * half, top


def half(m, alpha):
    """a map at half its size, each texel the mean of the leaf's own four: gloss and translucency change slowly over a leaf"""
    area = lambda a: cv2.resize(a.astype(np.float32), (m.shape[1] // 2, m.shape[0] // 2), interpolation=cv2.INTER_AREA)
    share = area(alpha)
    return np.where(share > 1e-4, area(m * alpha) / np.maximum(share, 1e-4), area(m))


def main():
    args = sys.argv[1:]
    preview = args.pop(args.index('--preview') + 1) if '--preview' in args else None
    recipe = json.load(open(args[0], encoding='utf-8'))
    S = recipe.get('size', 2048)
    rgb, alpha = np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.float32)
    normal, rough, through = np.zeros((S, S, 3), np.float32) + np.float32([0, 0, 1]), np.full((S, S), 0.7, np.float32), np.zeros((S, S), np.float32)
    said = []
    for piece in recipe['pieces']:
        maps, width, length = picture(piece, recipe)
        h, w = maps['alpha'].shape
        x, y, sw, sh = piece['slot']
        x0, y0 = x + (sw - w) // 2, y + sh - recipe.get('margin', 10) - h      # its foot at the slot's lower edge
        box = np.s_[y0:y0 + h, x0:x0 + w]
        rgb[box], alpha[box], normal[box], rough[box], through[box] = maps['rgb'], maps['alpha'], maps['normal'], maps['rough'], maps['through']
        on = maps['alpha'] > 0.5
        said.append({'uv': [round(v, 5) for v in (x0 / S, 1 - (y0 + h) / S, (x0 + w) / S, 1 - y0 / S)], 'widthRatio': round(width / length, 4), 'length_m': round(length, 3),
                     'cover': round(float(maps['alpha'].mean()), 3), 'mean_linear': [round(float(v), 4) for v in maps['rgb'][on].mean(0)]})
    rgb = filled(rgb, alpha)
    stem = os.path.join(LEAVES, recipe.get('out', recipe['name'] + '_needles'))
    byte = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
    Image.fromarray(np.dstack([byte(to_srgb(rgb)), byte(alpha)]), 'RGBA').save(stem + '_albedo.png', optimize=True)
    Image.fromarray(byte(normal * 0.5 + 0.5), 'RGB').save(stem + '_normal.png', optimize=True)
    through = through * (alpha > 0.02)
    if 'sources/' not in stem.replace(os.sep, '/'):                       # (what another recipe grows from stays whole)
        rough, through = half(rough, alpha), half(through, alpha)
    Image.fromarray(byte(rough), 'L').save(stem + '_roughness.png', optimize=True)
    Image.fromarray(byte(through), 'L').save(stem + '_translucency.png', optimize=True)
    for s in said:
        print(json.dumps(s))
    if preview:
        ground = np.float32([0.42, 0.47, 0.52])
        light = np.clip(normal @ unit(np.float32([-0.45, 0.5, 0.74])), 0, 1)[..., None]
        lit = rgb * (0.3 + 1.05 * light) * alpha[..., None] * 1.9 + ground * (1 - alpha[..., None])
        Image.fromarray(byte(to_srgb(lit))).save(preview, quality=92)


if __name__ == '__main__':
    main()
