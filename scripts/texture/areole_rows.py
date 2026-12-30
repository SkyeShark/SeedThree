"""Rows of areoles for the ribs of a cactus, drawn from measurements: felt cushions, each with its star of spines.

    python scripts/texture/areole_rows.py scripts/texture/recipes/<name>.json [--preview check.jpg] [--out folder]

Needs Python 3 with numpy, opencv-python and pillow. Writes assets/leaves/<name>_albedo.png (alpha: how much of a texel is covered),
_normal.png (x across, y up the plant), _roughness.png and _translucency.png, square, in the layout src/core/cactus-body.js reads
(buildAreoleRows): four columns, the same row in each, 0.32 m of rib from bottom to top, repeating without a seam:
  1  young, seen from outside, 0.12 m wide        3  young, in profile: from the crest (its left edge) 0.08 m outward
  2  old, seen from outside                       4  old, in profile
A species may draw its rows smaller than that (cactusBody.spineLength): `scale` in the recipe is that number, and every length in the
recipe is the plant's own, in millimetres.
  areoles   how many cushions in the picture; `spacing_vary`: how unevenly they stand (share of their distance)
  cushion   [wide, high, thick] of the felt; `felt`: its two colours, young and old (sRGB)
  radial    the spines that lie out round the cushion: { count: [from, to], length: [..], rise: [..] degrees off the skin }
  central   the long ones that stand out: { count, length, rise, down: how much they lean down the rib (degrees) }
  width     of a spine at its foot; `bend`: how far a spine curves (share of its length)
  spines    their colours, young and old, each [foot, middle, tip], and `vary`: how much one differs from the next
Photographs to measure from belong beside the recipe's numbers (`from`: their pages); nothing of them is copied.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse, json, os
import numpy as np
import cv2
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SS = 3                                  # drawn at three times the size and averaged down
TALL, WIDE, HIGH = 320.0, 120.0, 80.0   # millimetres of the picture, before `scale`


def linear(rgb):
    c = np.asarray(rgb, np.float32) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def encoded(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0.0031308) ** (1 / 2.4) - 0.055)


def grown(R, age, rng):
    """One row: its cushions and all their spines, in millimetres: x across the rib, y up it, z out from the crest."""
    k = R['scale']
    n, tall = R['areoles'], TALL * k
    ys = (np.arange(n) + 0.5 + rng.uniform(-1, 1, n) * R.get('spacing_vary', 0.12)) * tall / n
    spines, cushions = [], []
    for y in ys:
        x = rng.normal(0, 0.4)
        w, h, z = (v * rng.uniform(0.88, 1.12) for v in R['cushion'])
        cushions.append((x, y, w, h, z))
        for kind in ('radial', 'central'):
            K = R[kind]
            many = int(rng.integers(K['count'][0], K['count'][1] + 1))
            if age:                     # an old cushion has lost some
                many -= int(rng.random() < 0.6) + int(rng.random() < 0.25)
            first = rng.uniform(0, 2 * np.pi)
            for i in range(max(many, 0)):
                a = first + (i + rng.uniform(-0.28, 0.28)) / max(many, 1) * 2 * np.pi
                up = np.radians(rng.uniform(*K['rise']))
                d = np.array([np.cos(a) * np.cos(up), np.sin(a) * np.cos(up), np.sin(up)])
                if kind == 'central':
                    d[1] -= np.tan(np.radians(K.get('down', 0) * rng.uniform(0.3, 1.5)))
                    d /= np.linalg.norm(d)
                foot = np.array([x + d[0] * w * 0.3, y + d[1] * h * 0.3, z * (0.35 + 0.5 * d[2])])
                side = np.cross(d, rng.normal(size=3)); side /= np.linalg.norm(side) + 1e-6
                spines.append(dict(foot=foot, dir=d, side=side, long=rng.uniform(*K['length']), wide=R['width'] * rng.uniform(0.75, 1.15) * (1.15 if kind == 'central' else 1), bend=rng.normal(0, R['bend']),
                                   tone=float(np.exp(rng.normal(0, R['spines'].get('vary', 0.2)))), warm=rng.normal(0, 0.06)))
    return spines, cushions


class Sheet:
    """One column of the picture: what lies highest at every texel."""
    def __init__(self, wide, tall, px):
        self.w, self.h, self.px = int(round(wide * px[0])), int(round(tall * px[1])), px
        self.z = np.full((self.h, self.w), -1e9, np.float32)
        self.a = np.zeros((self.h, self.w), np.float32)
        self.c = np.zeros((self.h, self.w, 3), np.float32)
        self.n = np.zeros((self.h, self.w, 3), np.float32); self.n[..., 2] = 1
        self.r = np.ones((self.h, self.w), np.float32)
        self.t = np.zeros((self.h, self.w), np.float32)

    def region(self, lo, hi):
        """The texels of a box in millimetres (x from the column's left edge, y from its bottom; y wraps)."""
        x0, x1 = max(int(np.floor(lo[0] * self.px[0])), 0), min(int(np.ceil(hi[0] * self.px[0])) + 1, self.w)
        y0, y1 = int(np.floor(lo[1] * self.px[1])), int(np.ceil(hi[1] * self.px[1])) + 1
        if x1 <= x0:
            return None
        X, Y = np.meshgrid((np.arange(x0, x1) + 0.5) / self.px[0], (np.arange(y0, y1) + 0.5) / self.px[1])
        rows = self.h - 1 - (np.arange(y0, y1) % self.h)
        return X.astype(np.float32), Y.astype(np.float32), np.ix_(rows, np.arange(x0, x1))

    def lay(self, at, on, depth, colour, normal, rough, through):
        z = self.z[at]
        win = on & (depth > z)
        if not win.any():
            return
        for a, v in ((self.z, depth), (self.a, 1.0), (self.r, rough), (self.t, through)):
            b = a[at]; b[win] = np.broadcast_to(v, win.shape)[win]; a[at] = b
        for a, v in ((self.c, colour), (self.n, normal)):
            b = a[at]; b[win] = np.broadcast_to(v, win.shape + (3,))[win]; a[at] = b


def draw(R, spines, cushions, age, view, px, rng):
    """view 0: from outside (across, up, out); 1: in profile (out, up, across)."""
    k = R['scale']
    S = Sheet((WIDE if view == 0 else HIGH) * k, TALL * k, px)
    shift = WIDE * k / 2 if view == 0 else 0.0
    def see(p):                                                      # where a point lies in the picture, and how near
        return (np.array([p[0] + shift, p[1]]), p[2]) if view == 0 else (np.array([p[2], p[1]]), p[0])
    felt = [linear(c) for c in R['felt'][age]]
    fuzz = cv2.GaussianBlur(rng.standard_normal((S.h, S.w)).astype(np.float32), (0, 0), 1.2 * SS); fuzz /= fuzz.std()
    hairs = cv2.GaussianBlur(rng.standard_normal((S.h, S.w)).astype(np.float32), (0, 0), 0.5 * SS); hairs /= hairs.std()
    for x, y, w, h, z in cushions:
        c, _ = see((x, y, 0.0))
        rx, ry, rz = (w / 2, h / 2, z) if view == 0 else (z, h / 2, w / 2)
        got = S.region(c - np.array([rx * 1.4, ry * 1.4]), c + np.array([rx * 1.4, ry * 1.4]))
        if got is None:
            continue
        X, Y, at = got
        u, v = (X - c[0]) / rx, (Y - c[1]) / ry
        q = np.sqrt(u ** 2 + v ** 2) + 0.09 * fuzz[at]
        dome = np.sqrt(np.clip(1 - q ** 2, 0, 1))
        colour = felt[0] * (1 - np.clip(0.5 + 0.45 * hairs[at] + 0.5 * v, 0, 1))[..., None] + felt[1] * np.clip(0.5 + 0.45 * hairs[at] + 0.5 * v, 0, 1)[..., None]
        n = np.stack([u, v, dome + 0.35], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        S.lay(at, q < 1, dome * rz * 0.9 - (0.0 if view == 0 else 1.0), colour * (0.62 + 0.38 * dome[..., None]), n, 0.95, 0.03)
    ends = [linear(c) for c in R['spines'][('young', 'old')[age]]]
    for s in spines:
        m = 22
        t = np.linspace(0, 1, m)
        P = s['foot'] + s['dir'] * (s['long'] * t)[:, None] + s['side'] * (s['bend'] * s['long'] * 4 * t * (1 - t))[:, None]
        Q = np.array([see(p)[0] for p in P]); D = np.array([see(p)[1] for p in P])
        half = 0.5 * s['wide'] * np.clip(1 - t, 0, 1) ** 0.62 + 0.09
        pad = s['wide'] + 0.5
        got = S.region(Q.min(0) - pad, Q.max(0) + pad)
        if got is None:
            continue
        X, Y, at = got
        best, along, off = np.full(X.shape, 1e9, np.float32), np.zeros_like(X), np.zeros_like(X)
        for i in range(m - 1):
            a, d = Q[i], Q[i + 1] - Q[i]
            l2 = max(float(d @ d), 1e-9)
            f = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / l2, 0, 1)
            ex, ey = X - a[0] - f * d[0], Y - a[1] - f * d[1]
            e = np.hypot(ex, ey); near = e < best
            best[near] = e[near]; along[near] = ((i + f) / (m - 1))[near]
            l = np.sqrt(l2); off[near] = ((ex * d[1] - ey * d[0]) / l)[near]
        w = np.interp(along, t, half)
        on = best < w
        if not on.any():
            continue
        g = np.clip(off / np.maximum(w, 1e-4), -1, 1)
        run = Q[-1] - Q[0]; run = run / max(np.linalg.norm(run), 1e-6)
        lift = np.sqrt(np.clip(1 - g ** 2, 0, 1))
        n = np.stack([g * run[1], -g * run[0], lift + 0.15], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        mid = along[..., None]
        colour = np.where(mid < 0.45, ends[0] + (ends[1] - ends[0]) * (mid / 0.45), ends[1] + (ends[2] - ends[1]) * (np.maximum(mid - 0.45, 0) / 0.55) ** 1.6)
        colour = colour * s['tone'] * np.array([1 + s['warm'], 1, 1 - s['warm']], np.float32) * (0.8 + 0.2 * lift[..., None])
        colour = colour * (0.55 + 0.45 * np.clip(along / 0.16, 0, 1))[..., None]                # its foot stands in the shade of the others
        S.lay(at, on, np.interp(along, t, D) + 0.3 * lift, colour, n, 0.62, 0.42 if not age else 0.22)
    return S


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('recipe'); ap.add_argument('--preview'); ap.add_argument('--out', default=os.path.join(ROOT, 'assets', 'leaves'))
    o = ap.parse_args()
    R = json.load(open(o.recipe, encoding='utf-8'))
    size, k = R['size'], R['scale']
    column = size // 4
    out = {n: [] for n in ('c', 'a', 'n', 'r', 't')}
    rows = [grown(R, age, np.random.default_rng(R['seed'])) for age in (0, 1)]      # (the same places young and old, seen from outside and from the side)
    for view in (0, 1):
        for age in (0, 1):
            px = (column * SS / ((WIDE if view == 0 else HIGH) * k), size * SS / (TALL * k))
            S = draw(R, *rows[age], age, view, px, np.random.default_rng(R['seed'] + 10 + age))
            f = lambda a: cv2.resize(a, (column, size), interpolation=cv2.INTER_AREA)
            a = f(S.a)
            share = np.maximum(a, 1e-4)[..., None]
            out['a'].append(a); out['c'].append(f(S.c) / share); n = f(S.n * S.a[..., None]) / share
            out['n'].append(np.where(a[..., None] > 0.01, n, [0, 0, 1])); out['r'].append(np.where(a > 0.01, f(S.r * S.a) / share[..., 0], 0.8)); out['t'].append(f(S.t * S.a) / share[..., 0])
    M = {n: np.concatenate(v, 1) for n, v in out.items()}
    # the clear texels take their neighbours' colour, so that no dark rim shows where a row is drawn small
    colour, held = M['c'] * (M['a'] > 0.05)[..., None], (M['a'] > 0.05).astype(np.float32)
    for s in (1, 2, 4, 8, 16, 40):
        near = cv2.GaussianBlur(held, (0, 0), s)
        wide = cv2.GaussianBlur(colour, (0, 0), s) / np.maximum(near, 1e-5)[..., None]
        empty = (held < 0.5) & (near > 0.02)
        colour[empty] = wide[empty]; held[empty] = 1
    colour[held < 0.5] = M['c'][M['a'] > 0.5].mean(0)
    n = M['n'] / np.maximum(np.linalg.norm(M['n'], axis=-1, keepdims=True), 1e-5)
    stem = os.path.join(o.out, R['name'])
    q = lambda a: (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    rgba = np.concatenate([q(encoded(colour)), q(M['a'])[..., None]], -1)
    for name, img in (('albedo', Image.fromarray(rgba)), ('normal', Image.fromarray(q(n * 0.5 + 0.5))), ('roughness', Image.fromarray(q(M['r']))), ('translucency', Image.fromarray(q(M['t'])))):
        img.save(f'{stem}_{name}.png', optimize=True); print(f"  {R['name']}_{name}.png  {size}x{size}  {os.path.getsize(f'{stem}_{name}.png') / 1e6:.2f} MB")
    print('covers', ' '.join(f"{float((M['a'][:, i * column:(i + 1) * column] > 0.4).mean()) * 100:.0f} %" for i in range(4)))
    if o.preview:
        bg = Image.new('RGBA', (size, size), (96, 122, 62, 255)); bg.alpha_composite(Image.fromarray(rgba)); bg.convert('RGB').save(o.preview, quality=92)


if __name__ == '__main__':
    main()
