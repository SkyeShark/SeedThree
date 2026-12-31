"""Leafy shoots for a tree's leaf cards, grown from pictures of single leaves.

    python scripts/texture/compose_shoots.py scripts/texture/recipes/<name>_shoots.json [--preview out.png]

A crown has a few hundred thousand leaves and a model some thousand cards. A card with one leaf on it has to be several
times life size to fill the crown; a card with a whole shoot on it carries seven or eight leaves at their real size. This
builds such shoots: each leaf a bent surface wearing the photographed leaf, set on a twig the way the species grows them,
seen from above, the upper ones covering and shading the lower. Out come the four maps of a leaf atlas, in one light:

    assets/leaves/<name>_atlas_albedo.png, _normal.png, _roughness.png, _translucency.png

and, printed, each piece's rectangle for the preset (three.js UV, v up), its width / length and its real length.

Needs Python 3 with numpy, opencv-python and pillow. The recipe:

    { "name": "white_oak",                  (or "out": "white_oak_shoots", if the files are to be named otherwise)
      "leaves": ["white_oak_single"],       single leaves with their maps in assets/leaves or assets/leaves/parts (leaf_card_from_photo.py), or
                                             { "of": "red_maple_single", "stalk": 0.2 }: the lower fifth of the picture is
                                             the photographed stalk, left out here for one of our own; with "uv": [u0, v0,
                                             u1, v1] one piece of an atlas ("of": "american_persimmon_atlas"); with
                                             "narrow": 0.6 drawn in to that share of its width
      "size": 2048,                          the atlas is square
      "pieces": [
        { "slot": [0, 0, 1024, 1024],        where in the atlas: x, y, w, h in pixels from the top left
          "seed": 3, "leaves": 7,
          "leaf": 0.16, "leaf_var": 0.18,    a leaf's length, from where its picture is held to its tip, and how much it varies (m)
          "stalk": 0.0,                      further stalk between the twig and the picture (m)
          "arrangement": "alternate",        or "opposite", or "spiral": all round the twig, so that some point at the viewer; or "feather": the
                                             "leaves" are the leaflets of one feathered leaf, in even pairs along its stalk, the last one alone at its tip
          "sizes": [0.6, 0.9, 1],            (of a feathered leaf) how large the leaflets are at each place along it, against "leaf": a hickory's lowest pair is the smallest
          "each": [[4], [[1], [2]], [0]],    and which of "leaves" stand there: a list for a place, or one for its left side and one for its right
          "twig": 0.3,                       the twig's length (m)
          "bare": 0.25, "crowd": 1.3,        the share of it without leaves at its foot; how much they gather at its end
          "kink": 0.012,                     how far it goes to and fro from leaf to leaf (a share of its length)
          "fan": [10, 14, 85] },             how far they turn from the twig (degrees): the last leaf, how much more each
                                             one before it, and the most
        ... ],
      "bend": { "arch": 30, "fold": 14, "twist": 14, "wave": 0.02 },  (and "face": how
                                             far they lean over to one side or the other, 14 degrees unless told: more, and the light picks
                                             out single leaves from afar; "turned": the share of leaves lying on their backs)
      "tone": { "vary": 0.1, "under": 1.35, "shade": 0.5,
                "mean": [0.06, 0.105, 0.04],  the leaves' mean colour (linear); left out: as photographed
                "even": 0.6 },                how much of the photograph's patches of other hue goes
      "twig": { "rgb": [0.10, 0.085, 0.06], "stalk_rgb": [0.16, 0.19, 0.07], "width": 0.0045 } }

A piece may also be one leaf alone: { "slot": ..., "leaves": 1, "twig": 0, "of": 2 }, the third of `leaves`; and "of": [0, 1] grows a shoot from
the first two only (the others may be flowers for the same atlas).
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LEAVES = os.path.join(ROOT, 'assets', 'leaves')


def picture_of(name):
    """Where a leaf's picture lies: with those the plants wear, or in parts/, with those that only serve to make others."""
    path = os.path.join(LEAVES, name + '.png')
    return path if os.path.exists(path) else os.path.join(LEAVES, 'parts', name + '.png')

OVER = 3        # samples a pixel, each way
WOOD = 1000     # ids from here on: the twig and the stalks


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


class Leaf:
    """a photographed leaf: its maps, cropped to it, colours outside its outline filled from inside"""

    def __init__(self, which):
        stem, stalk = (which, 0) if isinstance(which, str) else (which['of'], which.get('stalk', 0))
        u0, v0, u1, v1 = (0, 0, 1, 1) if isinstance(which, str) else which.get('uv', (0, 0, 1, 1))

        def read(kind, mode, like=None):
            im = Image.open(picture_of(f'{stem}_{kind}')).convert(mode)
            im = im.crop([round(u0 * im.width), round((1 - v1) * im.height), round(u1 * im.width), round((1 - v0) * im.height)])
            if like is not None and im.size != like.shape[1::-1]:        # (gloss and translucency are kept at half the size)
                im = im.resize(like.shape[1::-1], Image.BILINEAR)
            return np.asarray(im, dtype=np.float32) / 255
        rgba = read('albedo', 'RGBA')
        alpha = rgba[..., 3]
        if (u0, v0, u1, v1) != (0, 0, 1, 1):                             # what reaches into the piece's rectangle from its neighbours
            count, label = cv2.connectedComponents((alpha > 0.1).astype(np.uint8))
            whole = np.bincount(label[alpha > 0.4]).argmax()
            edge = set(np.unique(np.concatenate([label[0], label[-1], label[:, 0], label[:, -1]]))) - {0, whole}
            rgba[np.isin(label, list(edge)), 3] = 0
        ys, xs = np.nonzero(alpha > 0.4)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        foot = np.nonzero(alpha[y1 - max(2, (y1 - y0) // 60):y1].max(0) > 0.4)[0]
        self.mid = float(foot.mean() + 0.5) - x0                         # the stalk's foot, across
        box = np.s_[y0:y1, x0:x1]
        rgb, a = to_linear(rgba[..., :3])[box], alpha[box].copy()
        self.foot = float(stalk)                                         # where the blade is held, as a share of its picture's height
        if stalk:                                                        # followed up from its foot to the blade, however it bends
            across, widest = self.mid, (x1 - x0) * 0.05
            for y in range(y1 - y0 - 1, int((y1 - y0) * (1 - stalk)), -1):
                on = np.nonzero(a[y] > 0.1)[0]
                runs = np.split(on, np.nonzero(np.diff(on) > 1)[0] + 1) if len(on) else []
                near = min(runs, key=lambda r: abs(r.mean() - across), default=None)
                if near is not None and len(near) < widest and abs(near.mean() - across) < widest:
                    across = float(near.mean())
                    a[y, near[0]:near[-1] + 1] = 0
            self.mid = across + 0.5
            parts, label = cv2.connectedComponents((a > 0.4).astype(np.uint8))
            whole = np.bincount(label[a > 0.4]).argmax()
            a[(label != whole) & (label > 0)] = 0                        # (crumbs of the stalk beside the cut)
        solid = (a > 0.6).astype(np.float32)
        wide = np.zeros_like(rgb)
        weight = np.zeros_like(a)
        for sigma in (2, 6, 20, 60):                                     # its own colour carried out past its edge
            w = cv2.GaussianBlur(solid, (0, 0), sigma)
            c = cv2.GaussianBlur(rgb * solid[..., None], (0, 0), sigma) / np.maximum(w, 1e-6)[..., None]
            take = (weight <= 0) & (w > 0.004)
            wide[take] = c[take]
            weight[take] = 1
        self.rgb = np.where(solid[..., None] > 0, rgb, wide).astype(np.float32)
        self.alpha = a.copy()
        n = read('normal', 'RGB', rgba)[box] * 2 - 1
        self.normal = np.where(solid[..., None] > 0, n, np.float32([0, 0, 1])).astype(np.float32)
        self.rough = np.where(solid > 0, read('roughness', 'L', rgba)[box], 0.7).astype(np.float32)
        t = read('translucency', 'L', rgba)[box]
        mean = float(t[solid > 0].mean())
        self.through = np.where(solid > 0, t, mean).astype(np.float32)
        self.h, self.w = a.shape
        if not isinstance(which, str) and which.get('narrow'):
            wide = max(8, round(self.w * which['narrow']))
            for name in ('rgb', 'alpha', 'normal', 'rough', 'through'):
                setattr(self, name, cv2.resize(getattr(self, name), (wide, self.h), interpolation=cv2.INTER_AREA))
            self.mid, self.w = self.mid * wide / self.w, wide

    def graded(self, mean, even):
        """its colour brought to `mean` (linear), and patches of another hue (a sheen of sky, a yellowed lobe) pulled to it"""
        on = self.alpha > 0.6
        light = np.float32([0.2126, 0.7152, 0.0722])
        if even:
            grey = (self.rgb @ light)[..., None]
            broad = cv2.GaussianBlur(self.rgb * on[..., None], (0, 0), self.h / 28) / np.maximum(cv2.GaussianBlur((self.rgb @ light) * on, (0, 0), self.h / 28), 1e-5)[..., None]
            whole = self.rgb[on].mean(0) / (self.rgb[on].mean(0) @ light)
            pulled = self.rgb * (whole / np.maximum(broad, 1e-3)) ** even
            self.rgb = (pulled * grey / np.maximum((pulled @ light)[..., None], 1e-5)).astype(np.float32)
        if mean:
            self.rgb = self.rgb * np.float32(np.float32(mean) / self.rgb[on].mean(0))
        return self

    def scaled(self, px):
        """the maps at about the size they are drawn at (`px` samples long), so that sampling them misses nothing"""
        k = min(1.0, 1.25 * px / self.h)
        if k > 0.98:
            return self
        out = object.__new__(Leaf)
        size = (max(8, round(self.w * k)), max(8, round(self.h * k)))
        for name in ('rgb', 'alpha', 'normal', 'rough', 'through'):
            setattr(out, name, cv2.resize(getattr(self, name), size, interpolation=cv2.INTER_AREA))
        out.w, out.h, out.mid, out.foot = size[0], size[1], self.mid * size[0] / self.w, self.foot
        return out


def surface(leaf, length, foot, azimuth, rise, fall, roll, bend, rng, rows=22, cols=14):
    """one leaf in space: points and map places of a grid, foot at `foot`, drawn out toward `azimuth` (from the twig's
    direction, to the right), leaving the plane by `rise` and ending in `fall` (radians), turned about itself by `roll`"""
    scale = length / (leaf.h * (1 - leaf.foot))
    t = np.linspace(0, 1, rows + 1)
    across = np.linspace(0, leaf.w, cols + 1)
    pitch = rise + (fall - rise) * smooth(t)
    turn = azimuth + rng.uniform(-0.25, 0.25) * t ** 2
    step = np.stack([np.sin(turn) * np.cos(pitch), np.cos(turn) * np.cos(pitch), np.sin(pitch)], -1)
    line = np.concatenate([np.zeros((1, 3)), np.cumsum((step[1:] + step[:-1]) / 2, 0)]) * (leaf.h * scale / rows)
    line += foot - [np.interp(leaf.foot, t, line[:, k]) for k in range(3)]      # held where the stalk meets the blade
    side = np.stack([np.cos(turn), -np.sin(turn), np.zeros_like(turn)], -1)
    up = unit(np.cross(side, step))
    twist = roll + np.radians(rng.normal(0, bend['twist'])) * t
    c, s = np.cos(twist)[:, None], np.sin(twist)[:, None]
    side, up = side * c + up * s, up * c - side * s
    x = (across - leaf.mid) * scale
    fold = np.radians(bend['fold']) * smooth((t - leaf.foot) * 4)[:, None] * rng.uniform(0.6, 1.3)
    wave = bend['wave'] * length * np.sin(t[:, None] * rng.uniform(9, 14) + np.sign(x) * 1.3 + rng.uniform(0, 6)) * (np.abs(x) / np.abs(x).max()) ** 1.5
    P = line[:, None] + side[:, None] * (x * np.cos(fold))[..., None] + up[:, None] * (np.abs(x) * np.sin(fold) + wave)[..., None]
    uv = np.stack(np.broadcast_arrays(across[None], ((1 - t) * leaf.h)[:, None]), -1)
    along, over = np.gradient(P, axis=0), np.gradient(P, axis=1)
    N = unit(np.cross(over, along))
    return P, uv, N


def tube(points, r0, r1, sides=5):
    """a round twig or stalk as the strip of it that is seen, lit as the round thing it is"""
    points = np.asarray(points, float)
    way = unit(np.gradient(points, axis=0))
    side = unit(np.stack([way[:, 1], -way[:, 0], np.zeros(len(way))], -1))
    up = unit(np.cross(side, way))
    r = np.linspace(r0, r1, len(points))[:, None, None]
    a = np.linspace(-np.pi / 2, np.pi / 2, sides)[None, :, None]
    N = side[:, None] * np.sin(a) + up[:, None] * np.cos(a)
    return points[:, None] + N * r, np.zeros((len(points), sides, 2)), N


class Picture:
    """samples of what is seen from above (+z): which leaf, where on it, how it is turned, how high it lies"""

    def __init__(self, w, h):
        self.id = np.full((h, w), -1, np.int32)
        self.z = np.full((h, w), -np.inf, np.float32)
        self.uv = np.zeros((h, w, 2), np.float32)
        self.n = np.zeros((h, w, 3), np.float32)
        self.t = np.zeros((h, w, 3), np.float32)

    def draw(self, ident, P, uv, N, alpha):
        """a grid of points (pixels, z in the same unit), each cell two triangles; `alpha` cuts it out by its picture"""
        h, w = self.id.shape
        side = np.gradient(P, axis=1)
        for i in range(P.shape[0] - 1):
            for j in range(P.shape[1] - 1):
                for tri in (((i, j), (i, j + 1), (i + 1, j)), ((i, j + 1), (i + 1, j + 1), (i + 1, j))):
                    a, b, c = (P[k] for k in tri)
                    x0, x1 = int(max(0, np.floor(min(a[0], b[0], c[0])))), int(min(w, np.ceil(max(a[0], b[0], c[0])) + 1))
                    y0, y1 = int(max(0, np.floor(min(a[1], b[1], c[1])))), int(min(h, np.ceil(max(a[1], b[1], c[1])) + 1))
                    area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
                    if x1 <= x0 or y1 <= y0 or abs(area) < 1e-9:
                        continue
                    X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
                    k1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / area
                    k2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / area
                    k0 = 1 - k1 - k2
                    e = -1e-6
                    hit = (k0 >= e) & (k1 >= e) & (k2 >= e)
                    if not hit.any():
                        continue
                    box = np.s_[y0:y1, x0:x1]
                    z = k0 * a[2] + k1 * b[2] + k2 * c[2]
                    hit &= z > self.z[box]
                    if not hit.any():
                        continue
                    mixed = lambda A: k0[hit][:, None] * A[tri[0]] + k1[hit][:, None] * A[tri[1]] + k2[hit][:, None] * A[tri[2]]
                    at = mixed(uv)
                    ys, xs = np.nonzero(hit)
                    if alpha is not None:
                        ah, aw = alpha.shape
                        solid = alpha[np.clip(at[:, 1].astype(int), 0, ah - 1), np.clip(at[:, 0].astype(int), 0, aw - 1)] > 0.5
                        ys, xs, at = ys[solid], xs[solid], at[solid]
                        keep = solid
                    else:
                        keep = slice(None)
                    ys, xs = ys + y0, xs + x0
                    self.id[ys, xs] = ident
                    self.z[ys, xs] = z[hit][keep]
                    self.uv[ys, xs] = at
                    self.n[ys, xs] = mixed(N)[keep]
                    self.t[ys, xs] = mixed(side)[keep]


def grow(piece, recipe, leaves):
    """the shoot in metres, twig foot at the origin, growing toward +y, seen from +z: a list of (kind, P, uv, N)"""
    rng = np.random.default_rng(piece.get('seed', 1))
    bend = {'arch': 30, 'fold': 14, 'twist': 14, 'face': 14, 'wave': 0.02, **recipe.get('bend', {})}
    wood = {'rgb': [0.1, 0.085, 0.06], 'stalk_rgb': [0.16, 0.19, 0.07], 'width': 0.0045, **recipe.get('twig', {})}
    n, long, parts = piece.get('leaves', 7), piece.get('twig', 0.3), []
    if n == 1 and not long:
        leaf = leaves[piece.get('of', 0)]
        parts.append((0, *surface(leaf, piece['leaf'], np.zeros(3), 0, 0.12, -0.2, 0, bend, rng)))
        return parts, wood
    feather = piece.get('arrangement') == 'feather'
    pairs = feather or piece.get('arrangement', 'alternate') == 'opposite'
    nodes = -(-n // 2) if pairs else n
    t = (np.arange(nodes) + 0.5 + rng.uniform(-0.28, 0.28, nodes) * (0.25 if feather else 1)) / (nodes - 0.5 if feather else nodes)
    t = piece.get('bare', 0.25) + (1 - piece.get('bare', 0.25)) * (1 - (1 - t) ** (1 + piece.get('crowd', 1.0)))
    t[-1] = 1
    # the twig: a little crooked, a kink at each leaf
    ts = np.linspace(0, 1, 40)
    sway = rng.uniform(-0.05, 0.05) * long * ts ** 2 + piece.get('kink', 0 if feather else 0.012) * long * np.interp(ts, np.r_[0, t], np.r_[0, np.where(np.arange(nodes) % 2, 1, -1) * rng.uniform(0.3, 1, nodes)])
    lift = 0.06 * long * np.sin(ts * np.pi) * rng.uniform(-1, 1)
    line = np.stack([sway, ts * long, lift], -1)
    parts.append((WOOD, *tube(line, wood['width'] / 2, wood['width'] * 0.28)))
    last, more, most = piece.get('fan', [10, 14, 85])
    first = rng.integers(2)
    count = 0
    for i in range(nodes):
        at = np.array([np.interp(t[i], ts, line[:, k]) for k in range(3)])
        for k in range(2 if pairs else 1):
            if count >= n:
                break
            hand = (1 if (i + first) % 2 else -1) if not pairs else (1 if k else -1)
            size = piece['leaf'] * (1 + rng.normal(0, piece.get('leaf_var', 0.15))) * (piece['sizes'][i] if 'sizes' in piece else 0.78 + 0.3 * np.sin(np.pi * min(1, 0.25 + 0.6 * t[i])))
            turn = np.radians(min(most, last + more * (nodes - 1 - i)) + rng.normal(0, 7))
            if pairs and i % 2 and not feather:
                turn *= 0.62                                              # every other pair stands across the first: turned more along
            azimuth = hand * turn
            high = rng.uniform(-0.3, 0.55) + (0.25 if i % 2 else -0.05)   # some look up at one, some hang
            if feather:                                                   # (all in one plane, or nearly)
                high = 0.22 * high
            spin = None
            if piece.get('arrangement') == 'spiral':
                spin = 2.39996 * i + rng.normal(0, 0.3)
                hand = 1 if np.sin(spin) >= 0 else -1
                azimuth, high = np.arctan2(np.sin(turn) * np.sin(spin), np.cos(turn)), np.arcsin(np.sin(turn) * np.cos(spin))
            stalk = piece.get('stalk', 0) * rng.uniform(0.75, 1.2)
            kinds = piece['each'][i] if 'each' in piece else piece.get('of', range(len(leaves)))
            kinds = kinds[k] if isinstance(kinds, list) and isinstance(kinds[0], list) else kinds
            leaf = leaves[kinds[int(rng.integers(len(kinds)))]]
            down = high - np.radians(bend['arch']) * rng.uniform(0.6, 1.4)
            roll, own = np.radians(rng.normal(0, bend['face'])) + hand * 0.12, int(rng.integers(1 << 30))
            if spin is not None:
                roll += 0.9 * np.sin(spin)                                # (those at the sides turn their faces to the twig)
            if bend.get('turned') and rng.random() < bend['turned']:
                roll += np.pi
            for _ in range(12):                                          # (turned up a little until it clears the card's lower edge)
                foot, held = at.copy(), []
                if stalk > 0:
                    out = np.array([np.sin(azimuth) * np.cos(high), np.cos(azimuth) * np.cos(high), np.sin(high) + 0.12]) * stalk
                    s = np.linspace(0, 1, 9)[:, None]
                    run = at + out * s + np.array([0, 0.18, 0]) * stalk * s * (1 - s)
                    held, foot = [(WOOD + 1, *tube(run, 0.0011, 0.0007, 4))], run[-1]
                blade = surface(leaf, size, foot, azimuth, high, down, roll, bend, np.random.default_rng(own))
                if blade[0][..., 1].min() > 0.002:
                    break
                azimuth *= 0.93
            parts += [*held, (count, *blade, leaf)]
            count += 1
    return parts, wood


def shoot(piece, recipe, leaves):
    """one piece's maps at the size of its slot: { rgb (linear), alpha, normal, rough, through }, and its width and length (m)"""
    parts, wood = grow(piece, recipe, leaves)
    pts = np.concatenate([p[1].reshape(-1, 3) for p in parts])
    half, top, low = np.abs(pts[:, 0]).max(), pts[:, 1].max(), min(0, pts[:, 1].min())
    half, top = half * 1.012, top * 1.006
    w, h = piece['slot'][2], piece['slot'][3]
    margin = recipe.get('margin', 10)
    scale = min((w - 2 * margin) / (2 * half), (h - 2 * margin) / top)       # pixels a metre
    pw, ph = int(round(2 * half * scale)), int(round(top * scale))
    big = Picture(pw * OVER, ph * OVER)
    k = scale * OVER
    tone = {'vary': 0.1, 'under': 1.35, 'shade': 0.5, **recipe.get('tone', {})}
    rng = np.random.default_rng(piece.get('seed', 1) + 77)
    used = {}
    for part in parts:
        ident, P, uv, N = part[:4]
        leaf = part[4] if len(part) > 4 else (leaves[piece.get('of', 0)] if ident < WOOD else None)
        Q = np.stack([(P[..., 0] + half) * k, (top - P[..., 1]) * k, P[..., 2] * k], -1)
        if leaf is not None:
            px = np.linalg.norm(np.diff(Q.mean(1), axis=0), axis=1).sum()
            small = leaf.scaled(px)
            uv = uv * [small.w / leaf.w, small.h / leaf.h]
            value, warm = 1 + rng.uniform(-1, 1) * tone['vary'], rng.uniform(-1, 1) * tone['vary'] * 0.5
            used[ident] = (small, np.float32([value * (1 + warm), value, value * (1 - warm)]))
            big.draw(ident, Q, uv, N, small.alpha)
        else:
            big.draw(ident, Q, uv, N, None)
    H, W = big.id.shape
    solid = big.id >= 0
    rgb, rough, through = np.zeros((H, W, 3), np.float32), np.full((H, W), 0.8, np.float32), np.zeros((H, W), np.float32)
    normal = np.zeros((H, W, 3), np.float32)
    N = unit(big.n)
    for ident, (leaf, tint) in used.items():
        on = big.id == ident
        if not on.any():
            continue
        ys, xs = np.nonzero(on)
        window = np.s_[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        place = big.uv[window] - 0.5
        def read(m):
            got = cv2.remap(m, place[..., 0], place[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            return got[on[window]].reshape(len(ys), -1)
        n = N[on]
        back = n[:, 2] < 0
        n = np.where(back[:, None], -n, n)
        t = big.t[on]
        t = unit(t - n * (t * n).sum(-1, keepdims=True))
        m = read(leaf.normal)
        # (the leaf's own relief: x across it, y toward its tip; from beneath it is the same relief from behind)
        tip = unit(np.cross(n, t))
        normal[on] = unit(t * m[:, :1] * np.where(back, -1, 1)[:, None] + tip * m[:, 1:2] + n * np.maximum(m[:, 2:3], 0.2))
        c = read(leaf.rgb) * tint
        grey = c @ np.float32([0.2126, 0.7152, 0.0722])
        c = np.where(back[:, None], (c * 0.72 + grey[:, None] * 0.28) * tone['under'], c)
        rgb[on], rough[on] = c, np.where(back, 0.88, read(leaf.rough)[:, 0])
        through[on] = read(leaf.through)[:, 0]
    for ident, colour in ((WOOD, wood['rgb']), (WOOD + 1, wood['stalk_rgb'])):
        on = big.id == ident
        rgb[on] = np.float32(colour)
        normal[on] = np.where(N[on][:, 2:] < 0, -N[on], N[on])
        through[on] = 0.02
    # down to the picture: the mean of the samples that hit something
    cover = solid.astype(np.float32)
    small = lambda m: cv2.resize(m, (pw, ph), interpolation=cv2.INTER_AREA)
    alpha = small(cover)
    solidity = np.maximum(alpha, 1e-6)
    mean = lambda m: small(m * (cover[..., None] if m.ndim == 3 else cover)) / (solidity[..., None] if m.ndim == 3 else solidity)
    n = unit(mean(normal))
    # how much of the sky the leaves above leave a place: what stands higher around it, out to three centimetres
    z = np.where(solid, big.z, -1e6)[OVER // 2::OVER, OVER // 2::OVER].astype(np.float32) / OVER
    shade, dirs, reach = np.zeros((ph, pw), np.float32), 10, (0.006, 0.014, 0.03)
    for r in reach:
        d = max(1.0, r * scale)
        for a in np.arange(dirs) / dirs * 2 * np.pi + r * 100:
            higher = cv2.warpAffine(z, np.float32([[1, 0, np.cos(a) * d], [0, 1, np.sin(a) * d]]), (pw, ph), flags=cv2.INTER_NEAREST, borderValue=-1e6) - z
            shade += smooth(higher / (1.1 * d)) / (dirs * len(reach))
    dim = np.clip(1 - tone['shade'] * 1.6 * cv2.GaussianBlur(shade, (0, 0), 1.0), 0.35, 1)[..., None]
    return {'rgb': mean(rgb) * dim, 'alpha': alpha, 'normal': np.stack([n[..., 0], n[..., 1], n[..., 2]], -1), 'rough': mean(rough), 'through': mean(through)}, 2 * half, top


def filled(rgb, alpha):
    """colours carried out from the leaves over the empty ground between them, near ones first (no dark rims, no dark far mips)"""
    out, have = rgb.copy(), alpha > 0.5
    known = have.astype(np.float32)
    done = have.copy()
    for sigma in (1.5, 4, 12, 36, 110):
        w = cv2.GaussianBlur(known, (0, 0), sigma)
        c = cv2.GaussianBlur(rgb * known[..., None], (0, 0), sigma) / np.maximum(w, 1e-6)[..., None]
        take = ~done & (w > 0.003)
        out[take], done[take] = c[take], True
    out[~done] = rgb[have].mean(0) if have.any() else 0
    return out


def half(m, alpha):
    """a map at half its size, each texel the mean of the leaf's own four: gloss and translucency change slowly over a leaf"""
    area = lambda a: cv2.resize(a.astype(np.float32), (m.shape[1] // 2, m.shape[0] // 2), interpolation=cv2.INTER_AREA)
    share = area(alpha)
    return np.where(share > 1e-4, area(m * alpha) / np.maximum(share, 1e-4), area(m))


def main():
    args = sys.argv[1:]
    preview = args.pop(args.index('--preview') + 1) if '--preview' in args else None
    recipe = json.load(open(args[0], encoding='utf-8'))
    tone = recipe.get('tone', {})
    leaves = [Leaf(s).graded(tone.get('mean'), tone.get('even', 0)) for s in recipe['leaves']]
    S = recipe.get('size', 2048)
    rgb, alpha = np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.float32)
    normal, rough, through = np.zeros((S, S, 3), np.float32) + [0, 0, 1], np.full((S, S), 0.7, np.float32), np.zeros((S, S), np.float32)
    said = []
    for piece in recipe['pieces']:
        maps, width, length = shoot(piece, recipe, leaves)
        h, w = maps['alpha'].shape
        x, y, sw, sh = piece['slot']
        x0, y0 = x + (sw - w) // 2, y + sh - recipe.get('margin', 10) - h                      # its foot at the slot's lower edge
        box = np.s_[y0:y0 + h, x0:x0 + w]
        rgb[box], alpha[box], normal[box], rough[box], through[box] = maps['rgb'], maps['alpha'], maps['normal'], maps['rough'], maps['through']
        on = maps['alpha'] > 0.5
        said.append({'uv': [round(v, 5) for v in (x0 / S, 1 - (y0 + h) / S, (x0 + w) / S, 1 - y0 / S)], 'widthRatio': round(width / length, 4), 'length_m': round(length, 3),
                     'cover': round(float(on.mean()), 3), 'mean_linear': [round(float(v), 4) for v in maps['rgb'][on].mean(0)]})
    rgb = filled(rgb, alpha)
    stem = os.path.join(LEAVES, recipe.get('out', recipe['name'] + '_atlas'))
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
        ground = np.float32([0.21, 0.24, 0.27])
        light = np.clip(normal @ unit(np.float32([-0.45, 0.5, 0.74])), 0, 1)[..., None]
        flat = rgb * alpha[..., None] + ground * (1 - alpha[..., None])
        lit = rgb * (0.25 + 1.05 * light) * alpha[..., None] * 1.9 + ground * (1 - alpha[..., None])
        Image.fromarray(np.hstack([byte(to_srgb(flat * 1.6)), byte(to_srgb(lit))])).save(preview, quality=92)


if __name__ == '__main__':
    main()
