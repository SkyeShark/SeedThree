"""One ribbon of a weeping tree's curtain: a hanging branchlet and its shoots, some metres long, every leaf at life size.

    python scripts/texture/curtain_shoots.py scripts/texture/recipes/<name>_curtain.json [--preview out.png]

A weeping willow's crown is long ribbons that hang from its boughs (src/core/willow-curtains.js), and each ribbon wears the whole picture once from
its top to its hem. So the picture has to show all of it: a thin branchlet that comes in at the middle of the upper edge, gives off its shoots there
and lets them hang side by side, each with a leaf every three centimetres. Leaves that hang are ten times as long as wide: the picture may be coarser
along them than across, so its two scales differ (`metres` over `size`). The maps and their colours are made as compose_shoots.py makes them. The recipe:

    { "name": "weeping_willow", "out": "weeping_willow_spray",
      "leaves": [{ "of": "weeping_willow_single_a", "stalk": 0.06 }, ...],
      "size": [1536, 2048], "metres": [1.2, 5.8],   width and height: in pixels, and in life
      "seed": 4,
      "shoots": 11, "spread": 0.53,                 how many hang side by side (one of them is the branchlet's own end), and how far
                                                    from the middle the outermost (m)
      "part": [0.0, 0.13],                          where they leave the branchlet, as shares of the picture's height
      "ends": [0.8, 1.0],                           and how far down they reach
      "leaf": 0.1, "leaf_var": 0.18, "stalk": 0.006, "every": 0.03,   a leaf's blade, its stalk, the way from one leaf to the next (m)
      "young": 0.45,                                the size of the last leaf at a shoot's end, as a share of a full one
      "stand": [14, 40],                            how far a leaf stands off its shoot where it leaves it (degrees)
      "hang": 0.75,                                 how far it has turned plumb at its tip (1: all the way)
      "sickle": 26,                                 how far it bends to one side on its way, like a sickle (degrees)
      "turned": 0.3, "face": 38,                    the share of leaves that show their backs; how far they are turned about themselves (degrees)
      "tone": { ... }, "twig": { "rgb": [...], "width": 0.0024 } }
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

import compose_shoots as shoots
from compose_shoots import LEAVES, OVER, WOOD, Leaf, Picture, smooth, to_srgb, tube, unit

BAND, ROOM = 256, 20                                                     # the picture is drawn in bands so many pixels high, with some room above and below


def blade(leaf, length, foot, out, stand, hang, sickle, roll, fold, rng, rows=10, cols=4):
    """one hanging leaf: points, map places and normals of a grid. y runs down, z to the viewer; it leaves its shoot toward `out` (degrees round it), `stand` off
    it, and turns plumb on its way"""
    t = np.linspace(0, 1, rows + 1)[:, None]
    away = np.array([np.cos(out), 0, np.sin(out)])
    down = np.array([0.0, 1.0, 0.0])
    first = down * np.cos(stand) + away * np.sin(stand)
    way = unit(first * (1 - hang * smooth(t)) + down * hang * smooth(t))
    bent = sickle * (t[:, 0] - 0.25)
    way = unit(np.stack([way[:, 0] * np.cos(bent) + way[:, 1] * np.sin(bent), way[:, 1] * np.cos(bent) - way[:, 0] * np.sin(bent), way[:, 2]], -1))
    line = np.concatenate([np.zeros((1, 3)), np.cumsum((way[1:] + way[:-1]) / 2, 0)]) * length / rows + foot
    side = unit(np.cross(way, [0.0, 0.0, 1.0]))
    face = np.cross(side, way)
    a = roll + rng.normal(0, 0.35) * t[:, 0]
    side, face = side * np.cos(a)[:, None] + face * np.sin(a)[:, None], face * np.cos(a)[:, None] - side * np.sin(a)[:, None]
    x = (np.linspace(0, leaf.w, cols + 1) - leaf.mid) * length / leaf.long
    P = line[:, None] + side[:, None] * (x * np.cos(fold))[None, :, None] + face[:, None] * (np.abs(x) * np.sin(fold))[None, :, None]
    uv = np.stack(np.broadcast_arrays(np.linspace(0, leaf.w, cols + 1)[None], (1 - leaf.foot - t * (1 - leaf.foot)) * leaf.h), -1)
    return P, uv, unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)))


def pressed(leaf, length, scale):
    """a leaf's maps at about the size they are drawn at, for a blade of `length` metres in a picture that is coarser along it than across. `long`: the blade's
    length in pixels of its width"""
    leaf.long = leaf.h * (1 - leaf.foot)
    size = [max(16, min(have, round(1.5 * OVER * want))) for have, want in ((leaf.w, leaf.w / leaf.long * length * scale[0]), (leaf.h, length / (1 - leaf.foot) * scale[1]))]
    for name in ('rgb', 'alpha', 'normal', 'rough', 'through'):
        setattr(leaf, name, cv2.resize(getattr(leaf, name), tuple(size), interpolation=cv2.INTER_AREA))
    leaf.mid, leaf.long = leaf.mid * size[0] / leaf.w, leaf.long * size[0] / leaf.w
    leaf.w, leaf.h = size
    return leaf


def curtain(r, leaves):
    """the branchlet, its shoots and their leaves in metres, from the middle of the upper edge down: a list of (kind, P, uv, N[, leaf])"""
    rng, (_, high), n, parts, count = np.random.default_rng(r.get('seed', 1)), r['metres'], r['shoots'], [], 0
    wide, wood = r.get('spread', 0.5), r.get('twig', {}).get('width', 0.0024)
    order = rng.permutation(n)                                             # which place across the ribbon a shoot takes
    first, last = r.get('part', [0, 0.16])
    leave = (first + (last - first) * (np.arange(n) + rng.uniform(0.2, 0.8, n)) / n) * high
    main = lambda y: 0.05 * np.sin(y * 1.1 + 0.6) - 0.05 * np.sin(0.6)
    for i in range(n):
        goes_on = order[i] == n // 2                                       # (the branchlet itself, which hangs on in the middle)
        at = -wide + 2 * wide * (order[i] + 0.5 + rng.uniform(-0.3, 0.3)) / n
        top, end = 0.0 if goes_on else leave[i], high * rng.uniform(*r.get('ends', [0.8, 1.0]))
        y = np.arange(top, end, 0.02)
        soon, sway = rng.uniform(0.2, 0.36) * (0.5 + abs(at) / wide), rng.uniform(0.006, 0.02)
        x = (main(y) if goes_on else main(top) + (at - main(top)) * (1 - np.exp(-(y - top) / soon))) + sway * (np.sin(y * rng.uniform(1.6, 3.4) + (q := rng.uniform(0, 6))) - np.sin(top + q)) * smooth((y - top) / 0.6)
        z = rng.uniform(-0.12, 0.12) * (1 - np.exp(-(y - top) / soon)) * (not goes_on)
        line = np.stack([x, y, z], -1)
        run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
        places, turn = np.arange(rng.uniform(0.1, 0.2), run[-1], r['every']), rng.uniform(0, 6.28)
        places = places + rng.uniform(-0.25, 0.25, len(places)) * r['every']
        kink = 0.0011 * np.where(np.arange(len(places)) % 2, 1, -1)        # (a little crooked from leaf to leaf)
        line[:, 0] += np.interp(run, places, kink)
        parts.append((WOOD, *tube(line, wood * (0.8 if goes_on else 0.5), wood * 0.22)))
        for k, s in enumerate(places):
            left = run[-1] - s
            grown = r.get('young', 0.45) + (1 - r.get('young', 0.45)) * smooth(np.array(left / 0.4))
            foot = np.array([np.interp(s, run, line[:, c]) for c in range(3)])
            turn += np.radians(137.5) + rng.normal(0, 0.2)
            stand = np.radians(rng.uniform(*r.get('stand', [14, 40]))) * (0.5 + 0.5 * smooth(np.array(left / 0.15)))
            leaf = leaves[int(rng.integers(len(leaves)))]
            size = r['leaf'] * grown * (1 + np.clip(rng.normal(0, r.get('leaf_var', 0.18)), -0.4, 0.4))
            away = np.array([np.cos(turn), 0, np.sin(turn)])
            hold = foot + (away * np.sin(stand) + np.array([0, 1.0, 0]) * np.cos(stand)) * r.get('stalk', 0.006)
            roll = np.radians(rng.normal(0, r.get('face', 38))) + (np.pi if rng.random() < r.get('turned', 0.3) else 0)
            parts.append((WOOD + 1, *tube(np.linspace(foot, hold, 4), 0.0006, 0.0005, 4)))
            parts.append((count, *blade(leaf, size, hold, turn, stand, r.get('hang', 0.75) * rng.uniform(0.7, 1.25), np.radians(rng.normal(0, r.get('sickle', 26))), roll, np.radians(rng.uniform(4, 22)), rng), leaf))
            count += 1
    return parts, count


def drawn(r, parts, count, top, high, scale):
    """the maps of one band of the picture, from the row `top` on, as compose_shoots.shoot makes them"""
    (W, _), (kx, ky), wood = r['size'], scale, {'rgb': [0.16, 0.14, 0.05], 'stalk_rgb': [0.2, 0.2, 0.07], **r.get('twig', {})}
    tone, big, used = {'vary': 0.12, 'under': 1.35, 'shade': 0.5, **r.get('tone', {})}, Picture(W * OVER, high * OVER), {}
    tints = np.random.default_rng(r.get('seed', 1) + 77).uniform(-1, 1, (count, 2))
    for ident, P, uv, N, *own in parts:
        rows = P[..., 1] * ky - top
        if rows.max() < 0 or rows.min() > high:
            continue
        big.draw(ident, np.stack([(P[..., 0] * kx + W / 2) * OVER, rows * OVER, P[..., 2] * kx * OVER], -1), uv, N, own[0].alpha if own else None)
        if own:
            value, warm = 1 + tints[ident, 0] * tone['vary'], tints[ident, 1] * tone['vary'] * 0.5
            used[ident] = (own[0], np.float32([value * (1 + warm), value, value * (1 - warm)]))
    H = high * OVER
    rgb, rough, through = np.zeros((H, W * OVER, 3), np.float32), np.full((H, W * OVER), 0.8, np.float32), np.zeros((H, W * OVER), np.float32)
    normal, N, solid = np.zeros((H, W * OVER, 3), np.float32), unit(big.n), big.id >= 0
    for ident, (leaf, tint) in used.items():
        ys, xs = np.nonzero(big.id == ident)
        if not len(ys):
            continue
        place = big.uv[ys, xs] - 0.5
        read = lambda m: cv2.remap(m, place[None, :, 0], place[None, :, 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).reshape(len(ys), -1) if len(ys) < 32000 else np.concatenate([cv2.remap(m, p[None, :, 0], p[None, :, 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).reshape(len(p), -1) for p in np.array_split(place, len(ys) // 30000 + 1)])
        n = N[ys, xs]
        back = n[:, 2] < 0
        n = np.where(back[:, None], -n, n)
        t = big.t[ys, xs]
        t = unit(t - n * (t * n).sum(-1, keepdims=True))
        m = read(leaf.normal)
        tip = unit(np.cross(n, t))
        normal[ys, xs] = unit(t * m[:, :1] * np.where(back, -1, 1)[:, None] + tip * m[:, 1:2] + n * np.maximum(m[:, 2:3], 0.2))
        c = read(leaf.rgb) * tint
        grey = c @ np.float32([0.2126, 0.7152, 0.0722])
        rgb[ys, xs] = np.where(back[:, None], (c * 0.72 + grey[:, None] * 0.28) * tone['under'], c)
        rough[ys, xs] = np.where(back, 0.88, read(leaf.rough)[:, 0])
        through[ys, xs] = read(leaf.through)[:, 0]
    for ident, colour in ((WOOD, wood['rgb']), (WOOD + 1, wood['stalk_rgb'])):
        on = big.id == ident
        rgb[on], normal[on], through[on] = np.float32(colour), np.where(N[on][:, 2:] < 0, -N[on], N[on]), 0.02
    cover, small = solid.astype(np.float32), lambda m: cv2.resize(m, (W, high), interpolation=cv2.INTER_AREA)
    alpha = small(cover)
    mean = lambda m: small(m * (cover[..., None] if m.ndim == 3 else cover)) / np.maximum(alpha, 1e-6)[(..., None) if m.ndim == 3 else ...]
    z = np.where(solid, big.z, -1e6)[OVER // 2::OVER, OVER // 2::OVER].astype(np.float32) / OVER
    shade, dirs, reach = np.zeros((high, W), np.float32), 10, (0.006, 0.014, 0.03)
    for q in reach:
        for a in np.arange(dirs) / dirs * 2 * np.pi + q * 100:
            higher = cv2.warpAffine(z, np.float32([[1, 0, np.cos(a) * q * kx], [0, 1, np.sin(a) * max(1.0, q * ky)]]), (W, high), flags=cv2.INTER_NEAREST, borderValue=-1e6) - z
            shade += smooth(higher / (1.1 * q * kx)) / (dirs * len(reach))
    dim = np.clip(1 - tone['shade'] * 1.6 * cv2.GaussianBlur(shade, (0, 0), 1.0), 0.35, 1)[..., None]
    return {'rgb': mean(rgb) * dim, 'alpha': alpha, 'normal': unit(mean(normal)), 'rough': mean(rough), 'through': mean(through)}


def main():
    args = sys.argv[1:]
    preview = args.pop(args.index('--preview') + 1) if '--preview' in args else None
    r = json.load(open(args[0], encoding='utf-8'))
    (W, H), (wide, high), tone = r['size'], r['metres'], r.get('tone', {})
    scale = (W / wide, H / high)
    leaves = [pressed(Leaf(s).graded(tone.get('mean'), tone.get('even', 0)), r['leaf'], scale) for s in r['leaves']]
    parts, count = curtain(r, leaves)
    maps = {k: np.zeros((H, W, 3) if k in ('rgb', 'normal') else (H, W), np.float32) for k in ('rgb', 'alpha', 'normal', 'rough', 'through')}
    for y in range(0, H, BAND):
        band = drawn(r, parts, count, y - ROOM, BAND + 2 * ROOM, scale)
        for k, m in maps.items():
            m[y:y + BAND] = band[k][ROOM:ROOM + BAND][:H - y]
    alpha, on = maps['alpha'], maps['alpha'] > 0.5
    rgb, normal = shoots.filled(maps['rgb'], alpha), np.where(alpha[..., None] > 1e-3, maps['normal'], np.float32([0, 0, 1]))
    # (y ran down as in the picture: a normal's y is counted up)
    normal = normal * np.float32([1, -1, 1])
    rough, through = np.where(alpha > 1e-3, maps['rough'], 0.7), maps['through'] * (alpha > 0.02)
    stem, byte = os.path.join(LEAVES, r.get('out', r['name'] + '_curtain')), lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
    Image.fromarray(np.dstack([byte(to_srgb(rgb)), byte(alpha)]), 'RGBA').save(stem + '_albedo.png', optimize=True)
    lean = np.dstack([shoots.half(normal[..., k], alpha) for k in range(3)])  # (at half the size like the two below: which way a leaf twenty pixels wide leans changes slowly)
    Image.fromarray(byte(unit(lean) * 0.5 + 0.5), 'RGB').save(stem + '_normal.png', optimize=True)
    Image.fromarray(byte(shoots.half(rough, alpha)), 'L').save(stem + '_roughness.png', optimize=True)
    Image.fromarray(byte(shoots.half(through, alpha)), 'L').save(stem + '_translucency.png', optimize=True)
    print(json.dumps({'leaves': count, 'widthRatio': round(wide / high, 4), 'cover': round(float(on.mean()), 4), 'leaf_m2': round(float(on.mean()) * wide * high, 3), 'mean_linear': [round(float(v), 4) for v in maps['rgb'][on].mean(0)]}))
    if preview:
        ground = np.float32([0.21, 0.24, 0.27])
        light = np.clip(normal @ unit(np.float32([-0.45, 0.5, 0.74])), 0, 1)[..., None]
        a = alpha[..., None]
        lit = byte(to_srgb(rgb * (0.25 + 1.05 * light) * a * 1.9 + ground * (1 - a)))
        Image.fromarray(lit).save(preview)


if __name__ == '__main__':
    main()
