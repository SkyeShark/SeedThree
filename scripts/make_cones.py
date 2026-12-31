"""The cones of a conifer, grown scale by scale and written straight to a .glb: no Blender, no baking on a graphics card.

    python scripts/make_cones.py ponderosa [--sheet out.jpg]

Needs Python 3 with numpy and pillow. scripts/texture/recipes/<name>_cones.json holds everything a species owns: the photographs (CC0 or public domain,
fetched once into assets/leaves/sources/, which git ignores), points marked on real scales in them, the scale's measures in millimetres and the cones to grow.
Writes assets/fruits/<name>_cones.glb (metres, Y up, hanging from the stalk's end, as core/fruit.js expects; one mesh a cone, all over one picture) and
<name>_cones.json (triangles, sizes).

A cone is a spiral of scales, each 137.5 degrees on from the last, the feet on a spindle: small near the stalk, largest in its middle, small again at
the tip. A pine's scale is a tongue with a thick end; what shows of the closed cone is that end, the shield, a low pyramid over a rhomb with a keel from
corner to corner, a boss (the umbo) in its middle and on it the prickle. Dry, the scales turn outward about their feet. A Douglas fir's scale is a
thin round shell, and before each lies a bract with three points.

The picture: 8 by 4 cells, 1024 x 512. Shields and tongues are warped out of the photographs by the marked points; the light in them (one side bright, one in
shade, the glints) is taken out. The relief is built: keel, boss, rounded rim and the fibres as heights in millimetres, normals from them at the cell's
true size. How much of the sky each spot of a cone sees between its neighbours is counted from the cones grown here, and darkens the picture there.
"""
import argparse
import io
import json
import math
import os
import struct
import sys
import urllib.request
import site

site.ENABLE_USER_SITE = True
site.addsitedir(site.getusersitepackages())
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
CELL, COLS, ROWS = 128, 8, 4
W, H = CELL * COLS, CELL * ROWS
GOLDEN = math.pi * (3 - math.sqrt(5))
MARGIN = 0.05                                      # of a cell, on every side


def lin(c): c = np.asarray(c, np.float64); return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)
def smooth(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def lum(c): return c @ np.array([0.2126, 0.7152, 0.0722])


def blur(a, s):
    """Gaussian over the first two axes, the edges held."""
    if s <= 0: return a
    n = max(1, int(3 * s)); k = np.exp(-0.5 * (np.arange(-n, n + 1) / s) ** 2); k /= k.sum()
    for ax in (0, 1):
        pad = [(0, 0)] * a.ndim; pad[ax] = (n, n); b = np.pad(a, pad, 'edge'); a = sum(w * np.take(b, range(i, i + a.shape[ax]), ax) for i, w in enumerate(k))
    return a


# ---- the photographs ------------------------------------------------------------------------------------------------------------------------------

class Photos:
    def __init__(self, recipe): self.of = {p['id']: p for p in recipe['photos']}; self.kept = {}

    def __getitem__(self, i):
        if i not in self.kept:
            src = self.of[i]; d = os.path.join(ROOT, 'assets', 'leaves', 'sources'); os.makedirs(d, exist_ok=True); path = os.path.join(d, src['file'])
            if not os.path.exists(path):
                data = urllib.request.urlopen(urllib.request.Request(src['url'], headers={'User-Agent': 'texture-photo-fetch/1.0'}), timeout=120).read()
                with open(path, 'wb') as f: f.write(data)
            self.kept[i] = lin(np.asarray(Image.open(path).convert('RGB'), float) / 255)
        return self.kept[i]


def take(img, p):
    """The photograph's light at points p (x, y in its pixels), between its pixels."""
    x, y = np.clip(p[..., 0] - 0.5, 0, img.shape[1] - 1.001), np.clip(p[..., 1] - 0.5, 0, img.shape[0] - 1.001); i, j = x.astype(int), y.astype(int); a, b = (x - i)[..., None], (y - j)[..., None]
    return (img[j, i] * (1 - a) + img[j, i + 1] * a) * (1 - b) + (img[j + 1, i] * (1 - a) + img[j + 1, i + 1] * a) * b


def spline(src, dst):
    """A thin plate through marked points: src (n, 2) goes to dst (n, 2)."""
    src, dst = np.asarray(src, float), np.asarray(dst, float); n = len(src)
    def U(r2): return r2 * np.log(np.maximum(r2, 1e-12))
    K = U(((src[:, None] - src[None]) ** 2).sum(-1)); P = np.c_[np.ones(n), src]; A = np.zeros((n + 3, n + 3)); A[:n, :n] = K + 1e-3 * np.eye(n); A[:n, n:] = P; A[n:, :n] = P.T
    c = np.linalg.solve(A, np.r_[dst, np.zeros((3, 2))])
    return lambda q: U(((q[..., None, :] - src) ** 2).sum(-1)) @ c[:n] + c[n] + q @ c[n + 1:]


# ---- one scale's picture --------------------------------------------------------------------------------------------------------------------------
# A cell's own measure: x -1..1 from corner to corner, y 0 at the scale's foot, 1 at the middle of its rim.

U_, V_ = np.meshgrid((np.arange(CELL) + 0.5) / CELL, 1 - (np.arange(CELL) + 0.5) / CELL)
X_, Y_ = (U_ * 2 - 1) * (1 + 2 * MARGIN), V_ * (1 + 2 * MARGIN) - MARGIN


def cell_uv(x, y): return (np.asarray(x) / (1 + 2 * MARGIN) + 1) / 2, (np.asarray(y) + MARGIN) / (1 + 2 * MARGIN)


class Outline:
    """The shield: keel at 0.62 of the cell, its lower corner at 0.5, the rim at 1 (`whole`, a closed cone's: over the whole cell). `keel` in a recipe: how much of a shield's height lies below the keel; `round`, `under`: how full its rim and its lower side are (1 a rhomb, 2 an ellipse)."""

    def __init__(self, s, whole=False): self.keel, self.low, self.p, self.q = (0.5, 0.0, s['round'], s['under']) if whole else (0.62, 0.5, s['round'], s['under']); self.keel_true = s['keel']

    def out(self, x, y):
        """How far out a point lies: 0 on the boss, 1 on the outline."""
        up = (np.abs(x) ** self.p + (np.maximum(y - self.keel, 0) / (1 - self.keel)) ** self.p) ** (1 / self.p); down = (np.abs(x) ** self.q + (np.maximum(self.keel - y, 0) / (self.keel - self.low)) ** self.q) ** (1 / self.q)
        return np.where(y >= self.keel, up, down)

    def rim(self, x): return self.keel + (1 - self.keel) * (1 - abs(x) ** self.p) ** (1 / self.p)
    def base(self, x): return self.keel - (self.keel - self.low) * (1 - abs(x) ** self.q) ** (1 / self.q)


def even(col, on, strength, size=0.17):
    """The broad light taken out of a piece of picture: what is bright over a sixth of the cell is light, what is finer is the surface."""
    w = on.astype(float); y = lum(col); wide = blur(y * w, size * CELL) / np.maximum(blur(w, size * CELL), 1e-4); mean = (y * w).sum() / max(w.sum(), 1)
    col = col * ((mean / np.maximum(wide, 1e-4)) ** strength)[..., None]; y = lum(col); top = 1.75 * mean                              # (glints: held under it)
    return col * (np.where(y > top, top + (y - top) * 0.15, y) / np.maximum(y, 1e-6))[..., None]


def toned(col, on, rgb, own=0.25):
    """Its mean colour laid on `rgb` (sRGB); `own`: how much of its own difference in lightness it keeps."""
    mean = (col * on[..., None]).sum((0, 1)) / max(on.sum(), 1); want = lin(np.asarray(rgb) / 255); keep = (lum(mean) / lum(want)) ** own
    return col * (want * np.clip(keep, 0.7, 1.35) / np.maximum(mean, 1e-5))


def calmed(col, on, tone):
    """Hard sun makes a surface look rougher than it is: its lightness drawn toward its mean by tone['calm']."""
    k = tone.get('calm', 0); y = np.maximum(lum(col), 1e-5); mean = np.exp((np.log(y) * on).sum() / max(on.sum(), 1)); return col * ((mean / y) ** k)[..., None]


def shield(photos, m, o, tongue, tone, mirror=False):
    """One scale from outside, tongue and shield, out of its marks m. The lower half of a shield no photograph shows is its upper half again (`half`); so is
    a left or right half that the photograph shows foreshortened (`side`: 'L' or 'R', the good one)."""
    img = photos[m['photo']]; side = m.get('side'); x, y = (np.abs(X_) * (1 if side == 'R' else -1) if side else -X_ if mirror else X_), Y_; half = m.get('half'); a, b = 0.6, 0.5
    src = [(-1, o.keel), (1, o.keel), (0, 1), (-a, o.rim(a)), (a, o.rim(a)), (0, o.keel)]; dst = [m['L'], m['R'], m['T'], m['A1'], m['A2'], m['U']]
    if half: src += [(-b, o.keel), (b, o.keel)]; dst += [m['UL'], m['UR']]
    else: src += [(0, o.low), (-b, o.base(b)), (b, o.base(b))]; dst += [m['D'], m['DL'], m['DR']]
    f = spline(src, dst); far = o.out(x, y); k = np.where(far > 0.95, 0.95 / np.maximum(far, 1e-6), 1); px, dy = x * k, (y - o.keel) * k
    if half: dy = np.where(dy < 0, -dy * (1 - o.keel) / (o.keel - o.low) * 0.92, dy)
    col = sum(take(img, f(np.stack([px + i / CELL, o.keel + dy + j / CELL], -1))) for i in (-0.5, 0.5) for j in (-0.25, 0.25)) / 4
    on = far <= 1; col = toned(calmed(even(col, on, m.get('even', 0.8)), on, tone), on, tone['shield'])
    if tongue is None: return col, on
    t = smooth(0.97, 1.05, far) * (y < o.keel); return col * (1 - t[..., None]) + tongue * t[..., None], on


def patch(photos, m, rgb, strength=0.9, flip=False):
    """A piece of surface between four corners (top left, top right, bottom right, bottom left), over a whole cell."""
    img = photos[m['photo']]; q = np.asarray(m['quad'], float); u, v = (1 - U_ if flip else U_), 1 - V_
    p = ((1 - u) * (1 - v))[..., None] * q[0] + (u * (1 - v))[..., None] * q[1] + (u * v)[..., None] * q[2] + ((1 - u) * v)[..., None] * q[3]; on = np.ones((CELL, CELL)); return toned(even(take(img, p), on, strength), on, rgb, 0)


def inner(photos, m, o, tone, mirror=False):
    """A scale from inside: smooth, two seeds' hollows, out of its marks: rim L, A1, T, A2, R and the foot's corners F1, F2."""
    if 'quad' in m: col = patch(photos, m, tone['inner'], 0.9, mirror); wide = o.out(X_, np.maximum(Y_, o.keel)); t = smooth(0.84, 0.93, wide) * (Y_ >= o.keel - 0.12) * 0.7; return col * (1 - t[..., None]) + lin(np.asarray(tone['shield']) / 255) * t[..., None]
    img = photos[m['photo']]; x, y = (-X_ if mirror else X_), Y_; a = 0.6
    f = spline([(-1, o.keel), (1, o.keel), (0, 1), (-a, o.rim(a)), (a, o.rim(a)), (-0.45, 0.12), (0.45, 0.12)], [m[k] for k in ('L', 'R', 'T', 'A1', 'A2', 'F1', 'F2')])
    wide = np.where(y >= o.keel, (np.abs(x) ** o.p + (np.maximum(y - o.keel, 0) / (1 - o.keel)) ** o.p) ** (1 / o.p), np.abs(x) / (0.36 + 0.64 * np.clip(y / o.keel, 0, 1))); k = np.where(wide > 0.93, 0.93 / np.maximum(wide, 1e-6), 1)
    px, py = x * k, np.where(y >= o.keel, o.keel + (y - o.keel) * k, np.maximum(y, 0.1)); col = take(img, f(np.stack([px, py], -1))); on = wide <= 1
    col = toned(calmed(even(col, on, m.get('even', 0.85), 0.2), on, tone), on, tone['inner']); t = smooth(0.84, 0.93, wide) * (y >= o.keel - 0.12) * 0.85; return col * (1 - t[..., None]) + (col / np.maximum(lum(col), 1e-4)[..., None] * 0 + lin(np.asarray(tone['shield']) / 255) * (lum(col) / max(lum(col)[on].mean(), 1e-4))[..., None] ** 0.5) * t[..., None]


# ---- the relief, in millimetres -------------------------------------------------------------------------------------------------------------------

def grain(rng, across, along, n=5):
    """Fine irregular lines along the scale: `across` of them side by side, each running on for 1 / `along` of its length."""
    g = np.zeros((CELL, CELL))
    for k in range(n): g += np.cos(2 * np.pi * (across * (0.6 + 0.8 * rng.random()) * U_ + along * rng.uniform(-1, 1) * V_ + rng.random() + 0.35 * np.sin(2 * np.pi * (along * V_ * rng.uniform(0.5, 1.5) + rng.random()))))
    return g / math.sqrt(n / 2)


def relief(o, s, rng, kind, col=None):
    """Heights of a cell (mm) and its roughness."""
    x, y = X_, Y_; wide, long = s['width'] / 2, stretch(o, s); far = o.out(x, y); r = np.hypot(x * wide, (y - o.keel) * long)
    if kind in ('shield', 'young'):
        a = np.arctan2((y - o.keel) * long, x * wide); rays = sum(np.cos(n * a + rng.uniform(0, 6.28) + 1.4 * np.sin(rng.integers(2, 6) * a + rng.uniform(0, 6.28)) + 5 * rng.uniform(-1, 1) * far) for n in rng.integers(24, 80, 8)) / 2; on = far < 1
        h = s['ridge'] * np.exp(-(np.abs(y - o.keel) * long / 0.9) ** 1.3) * smooth(1.02, 0.7, np.abs(x)); boss = s['boss']; h = h + boss[1] * np.maximum(0, 1 - (r / boss[0]) ** 2) ** 1.6
        h = h + s['wrinkle'] * rays * smooth(0.1, 0.5, far) * smooth(1.05, 0.9, far); h = np.where(on, h - s['lip'] * smooth(0.8, 1.0, far) ** 2, h - s['lip'])
        if col is not None:                                                          # what is a dark fleck or a crack in the photograph lies deeper, by as much as such things do
            v = np.log(np.maximum(lum(col), 1e-4)); dark = blur(v, 4) - blur(v, 0.5); h = h - s.get('fleck', 0.1) * blur(smooth(0.06, 0.4, dark), 0.6) * (far < 0.94)
        if kind == 'shield': t = smooth(1, 1.06, far) * (y < o.keel); h = h * (1 - t) + (0.05 * grain(rng, 20, 1.5) - s['lip']) * t
        rough = np.where(far < 1, s['rough'][0], s['rough'][1])
    elif kind == 'inner':
        h = 0.03 * grain(rng, 14, 1.0); rough = np.full((CELL, CELL), s['rough'][1])
        for side in (-1, 1): e = np.hypot((x - side * 0.4) / 0.34, (y - 0.52) / 0.44); h = h - 0.28 * smooth(1.05, 0.7, e)
        h = h + 0.3 * smooth(0.86, 0.98, far) * (y > o.keel)
    else: h = 0.06 * grain(rng, 16, 1.2); rough = np.full((CELL, CELL), s['rough'][1])
    return h, rough + 0.05 * grain(rng, 9, 6, 3)


def stretch(o, s): up, down = s['high'] * (1 - o.keel_true) / (1 - o.keel), (s['high'] * o.keel_true / o.keel if o.low == 0 else s['reach'] / o.keel); return np.where(Y_ >= o.keel, up, down)      # mm to the whole cell's height


def normals(h, s, o):
    dx, dy = s['width'] * (1 + 2 * MARGIN) / CELL, stretch(o, s) * (1 + 2 * MARGIN) / CELL; gx = np.gradient(h, axis=1) / dx; gy = -np.gradient(h, axis=0) / dy; return unit(np.stack([-gx, -gy, np.ones_like(h)], -1))


# ---- a cone's shape -------------------------------------------------------------------------------------------------------------------------------

class Mesh:
    def __init__(self): self.P, self.N, self.T, self.F, self.H, self.n = [], [], [], [], [], 0

    def add(self, p, n, uv, f, hold=False):
        """`hold`: what makes the outline (prickles, bracts) or carries the cone (its stalk) stays, however little of it shows."""
        self.P.append(np.asarray(p, float)); self.N.append(unit(n)); self.T.append(np.asarray(uv, float)); self.F.append(np.asarray(f, int).reshape(-1, 3) + self.n); self.H.append(np.full(len(self.F[-1]), hold)); self.n += len(p)

    def arrays(self): return [np.concatenate(a) for a in (self.P, self.N, self.T, self.F, self.H)]


def at(cell, x, y):
    """A cell's point in the whole picture (u, v from the top left)."""
    u, v = cell_uv(x, y); return np.stack([(cell % COLS + u) / COLS, (cell // COLS + 1 - v) / ROWS], -1)


def profile(c, t):
    """Half the closed cone's width at t from stalk (0) to tip (1), widest 1 at c['belly']."""
    t = np.clip(t, 0, 1); b = c['belly']; k = math.log(0.5) / math.log(b); return np.sin(np.pi * t ** k) ** c['full']


def places(c, n):
    """Where along the cone each of n scales stands: as many at each height as its girth has room for, each as large as it is there."""
    t = np.linspace(0, 1, 400); r = profile(c, t) + 0.03; g = sizes(c, t); d = r / g ** 2; s = np.cumsum(d); s = (s - s[0]) / (s[-1] - s[0]); return np.interp((np.arange(n) + 0.5) / n, s, t)


def feet(c, n):
    """Where on the spindle the feet of an open cone's scales stand: closer together at the stalk and at the tip (c['crowd']: how many times)."""
    t = np.linspace(0, 1, 400); a, b = c.get('crowd', [2.0, 1.4]); d = 1 + (a - 1) * (1 - smooth(0, 0.32, t)) + (b - 1) * smooth(0.6, 1, t); s = np.cumsum(d); s = (s - s[0]) / (s[-1] - s[0]); return np.interp((np.arange(n) + 0.5) / n, s, t)


def sizes(c, t): lo, hi = c['ends']; return lo + (1 - lo) * smooth(-0.02, c['belly'], t) - (1 - hi) * smooth(c['belly'] + 0.12, 1.02, t)


def grow(c, s, s_o, cells, rng):
    """One cone hanging along -Y from the origin (mm): c its own measures, s the scale's, cells its pictures. A closed one is laid out by the room on
    its skin, an open one by the feet of its scales, which stand evenly along the spindle."""
    o = Outline(s_o); M = Mesh(); L, R = c['length'], c['radius']; n = c['scales']; T = places(c, n) if c['state'] == 'closed' else feet(c, n); g = sizes(c, T); turn0 = rng.uniform(0, 6.28); a, dn = np.array([0, -1.0, 0]), None
    crook, side = c.get('crook', 0), rng.uniform(0, 6.28); sw = np.array([math.cos(side), 0, math.sin(side)]); foot = c.get('stalk', [6, 2.2]); top = foot[0]
    def spine(t): return a * (top + L * t) + sw * crook * ((t - 0.35) ** 2 - 0.1225) * 1.6                         # the axis, a little bent
    young = c['state'] == 'closed'; tiles = skin(c, T, turn0) if young else None; thin = s.get('shell'); gone = rng.random(n) < c.get('lost', 0); tilt = c.get('lean', s.get('lean', [[0, 1], [40, 40]]))
    for i in range(n):
        if gone[i] and 0.12 < T[i] < 0.93: continue
        t, z = T[i], g[i] * (1 + rng.normal(0, 0.045)); phi = turn0 + i * GOLDEN + (0 if young else rng.normal(0, 0.035)); er = np.array([math.cos(phi), 0, math.sin(phi)]); et = np.cross(a, er); w, h = s['width'] / 2 * z, s['high'] * z
        flip = -1 if rng.random() < 0.5 else 1; cell = cells['shield'][rng.integers(len(cells['shield']))]; r = profile(c, t) * R
        if young:
            q = (profile(c, min(1, t + 0.02)) - profile(c, max(0, t - 0.02))) * R / (L * (min(1, t + 0.02) - max(0, t - 0.02))); up = unit(a + er * q); out = unit(er - a * q); C = spine(t) + er * r
            tile_mesh(M, C, er, et, up, out, tiles[i], lambda x, y: skin_point(c, spine, x, y), flip, phi, t, z, s, Outline(s_o, True), cell, rng, c, cells)
            if thin: bract_mesh(M, C - up * h * 0.55, et, up, unit(out * 0.6 + up), out, z, s, cells, c)
            continue
        th = math.radians(np.interp(t, *c['open']) + rng.normal(0, c.get('loose', 3.5)) + c.get('lop', 0) * math.cos(phi - side)); d = math.cos(th) * a + math.sin(th) * er; nn = -math.sin(th) * a + math.cos(th) * er
        tw = rng.normal(0, 0.06); d, et = d, et * math.cos(tw) + nn * math.sin(tw); nn = unit(np.cross(et, d)) * (1 if np.dot(np.cross(et, d), nn) > 0 else -1)
        O = spine(c.get('from', 0.0) + (c.get('to', 0.74) - c.get('from', 0.0)) * t) + er * c['core'] * (0.55 + 0.45 * math.sin(math.pi * min(1, 0.15 + t)))
        lc = s['reach'] * z ** 0.8; thc = math.radians(np.interp(t, *tilt)); ua, na = math.cos(thc) * d - math.sin(thc) * nn, math.sin(thc) * d + math.cos(thc) * nn; C = O + d * lc + nn * s['thick'] * z
        if thin: shell_mesh(M, O, C, et * flip, d, nn, w, h, z, s, o, cell, rng, c); 0 if rng.random() < c.get('bare', 0) else bract_mesh(M, O + d * lc * 0.42 + nn * (s['thick'] * z * 0.5 + s['bulge'] * z * 0.5), et, d, unit(d + nn * c.get('flare', 0.1) + et * rng.normal(0, 0.1)), nn, z, s, cells, c); continue
        shield_mesh(M, C, et * flip, ua, na, w, h * (1 - o.keel_true), z, s, o, cell, cells['inner'][rng.integers(len(cells['inner']))], O, rng, c, cells, z < c.get('plain', 0.74), c.get('look_in', 0.45) < t < 0.97)
    core(M, spine, c, s, cells); P = M.arrays()[0]
    mid = (P.max(0) + P.min(0)) / 2; mid[1] = max(0.0, P[:, 1].max() + 0.6); stalk(M, spine(0.03), mid, foot, cells, s); return M.arrays()


def girth(c):
    """The closed cone's outline as a table: t, half its width (mm), the way along the skin from the stalk (mm)."""
    t = np.linspace(0, 1, 600); r = profile(c, t) * c['radius']; return t, r, np.r_[0, np.cumsum(np.hypot(np.diff(r), np.diff(t) * c['length']))]


def skin(c, T, turn0):
    """The skin of a closed cone, shared out among its scales: each has what lies nearer to it than to any other. Corners as (angle, way along the skin)."""
    t, r, way = girth(c); at_ = np.interp(T, t, way); rad = np.maximum(np.interp(T, t, r), 1.5); phi = turn0 + np.arange(len(T)) * GOLDEN; out = []
    for i in range(len(T)):
        poly = np.array([[-30.0, -30], [30, -30], [30, 30], [-30, 30]]); poly[:, 1] = np.clip(poly[:, 1], -at_[i], way[-1] - at_[i])
        for j in range(max(0, i - 60), min(len(T), i + 61)):
            if j == i: continue
            n = np.array([((phi[j] - phi[i] + np.pi) % (2 * np.pi) - np.pi) * (rad[i] + rad[j]) / 2, at_[j] - at_[i]]); k = n @ n / 2; d = poly @ n - k; new = []
            for a in range(len(poly)):                                             # cut along the middle between the two
                b = (a + 1) % len(poly)
                if d[a] <= 0: new.append(poly[a])
                if (d[a] <= 0) != (d[b] <= 0): new.append(poly[a] + (poly[b] - poly[a]) * d[a] / (d[a] - d[b]))
            poly = np.array(new)
            if len(poly) < 3: break
        keep = [a for a in range(len(poly)) if np.linalg.norm(poly[a] - poly[a - 1]) > 0.9]; poly = poly[keep] if len(keep) > 2 else poly; out.append((poly, rad[i], at_[i]))
    return out


def skin_point(c, spine, phi, way):
    t, r, w = girth(c); u = np.interp(way, w, t); return spine(u) + np.array([math.cos(phi), 0, math.sin(phi)]) * np.interp(u, t, r)


def tile_mesh(M, C, er, et, up, out, tile, point, flip, phi, t, z, s, o, cell, rng, c, cells):
    """A shield of a closed cone: its cell of the skin, the corners sunk where the neighbours meet, the boss raised."""
    poly, rad, way = tile; sink, b = s.get('groove', 0.9) * z, s['bulge'] * z; ring = np.array([point(phi + x / rad, way + y) for x, y in poly]) - out * sink * 0.5; top = C + out * b; m = len(poly); wide, hi, lo = max(np.abs(poly[:, 0]).max(), 1e-3), max(poly[:, 1].max(), 1e-3), max(-poly[:, 1].min(), 1e-3)
    x = np.clip(poly[:, 0] / wide, -1, 1) * flip; y = np.where(poly[:, 1] >= 0, o.keel + poly[:, 1] / hi * (1 - o.keel), o.keel + poly[:, 1] / lo * (o.keel - o.low)); far = np.maximum(o.out(x, y), 1e-3); k = np.minimum(1.0, 0.97 / far); x, y = x * k, o.keel + (y - o.keel) * k
    f = [(0, j + 1, (j + 1) % m + 1) for j in range(m)]; f = f if np.dot(sum(np.cross(ring[j] - top, ring[(j + 1) % m] - top) for j in range(m)), out) > 0 else [(p, r, q) for p, q, r in f]; mid = ring.mean(0)
    M.add([top, *ring], [out, *[unit(out + unit(q - mid) * s.get('soft', 0.55)) for q in ring]], at(cell, [0, *x], [o.keel, *y]), f); prickle(M, top, et, up, out, z, s, o, cell, rng, c, cells, small=True)


def shield_mesh(M, C, ex, up, out, w, h, z, s, o, cell, inside, foot, rng, c, cells, small, seen_in):
    """A pine's scale, open: a wedge from its foot. A roof of two sides runs from the foot to the keel (the tongue, and on its last fifth the shield's
    lower half), from the keel the shield's upper half falls away to the rim, and under it lies the flat inner side. `droop`: a scale is bent across like a roof
    tile, the ends of its keel hang so far toward the rim (0 not at all, 1 as low as the rim)."""
    k = o.keel; b, turn, cut = s['bulge'] * z, s['back'] * z, c.get('chip', 0); rim = [(0.0, 1.0)] if small or not s['corner'] else [(-s['corner'], o.rim(s['corner'])), (s['corner'], o.rim(s['corner']))]
    pts = [(-1, k), *[(x * q, k + (y - k) * q) for x, y in rim for q in [rng.uniform(0.45, 0.8) if rng.random() < cut else 1.0]], (1, k)]; m = len(pts)
    bend = c.get('droop', s.get('droop', 0)); ring = np.array([C + ex * x * w + up * h * max((y - k) / (1 - k), bend * x * x) - out * turn * x * x for x, y in pts]); U = C + out * b
    def face(ids, q, n): return [t if np.dot(np.cross(q[t[1]] - q[t[0]], q[t[2]] - q[t[0]]), n) > 0 else (t[0], t[2], t[1]) for t in ids]
    mid = ring.mean(0); q = np.array([U, *ring]); M.add(q, [out, *[unit(out + unit(r - mid) * s.get('soft', 0.5)) for r in ring]], at(cell, [0, *[p[0] for p in pts]], [k, *[p[1] for p in pts]]), face([(0, i + 1, i + 2) for i in range(m - 1)], q, out))
    q = np.array([foot, ring[0], U, ring[-1]]); roof = unit(np.cross(ring[-1] - foot, ring[0] - foot)); roof = roof if np.dot(roof, out) > 0 else -roof
    M.add(q, [roof, unit(roof - ex * 0.5), roof, unit(roof + ex * 0.5)], at(cell, [0, -1, 0, 1], [0.0, k, k, k]), face([(0, 1, 2), (0, 2, 3)], q, roof))
    if seen_in: q = np.array([foot, *ring]); ids = [(0, i + 1, i + 2) for i in range(m - 1)]; uv = at(inside, [0, *[p[0] for p in pts]], [0.0, *[p[1] for p in pts]])
    else: q = np.array([foot, ring[0], ring[-1]]); ids = [(0, 1, 2)]; uv = at(inside, [0, -1, 1], [0.0, k, k])
    M.add(q, [-roof] * len(q), uv, face(ids, q, -roof)); prickle(M, U, ex, up, out, z, s, o, cell, rng, c, cells, small)


def prickle(M, U, ex, up, out, z, s, o, cell, rng, c, cells, small=False):
    """The point on the boss, turned back toward the stalk: a roof of two sides, or one blade."""
    sp = s.get('spine'); k = o.keel
    if sp and rng.random() < sp.get('some', 1):
        ln, wd = sp['long'] * z * rng.uniform(0.75, 1.15) * c.get('spines', 1), sp['wide'] * z; lean = sp['back']; tip = U + (out * math.cos(lean) - up * math.sin(lean)) * ln + ex * rng.normal(0, 0.12) * ln
        if rng.random() < c.get('blunt', 0): tip = U + (tip - U) * 0.4
        lu, lv = at(cells['spine'], [-0.8, 0.8, 0.0], [0.05, 0.05, 0.98]) if sp.get('fine') else at(cell, [-0.12, 0.12, 0.0], [k + 0.05, k + 0.05, k + 0.16]), None
        bl, br, bt = U - ex * wd / 2 - out * 0.3, U + ex * wd / 2 - out * 0.3, U + up * wd * 0.55 - out * 0.3; n1 = unit(np.cross(br - bl, tip - bl)); n1 = n1 if np.dot(n1, up) > 0 else -n1
        if small or sp.get('blade'): M.add([bl, br, tip], [unit(n1 + out)] * 3, lu, [(0, 1, 2)], True)
        else: M.add([bl, bt, tip, br], [unit(n1 * 0.4 + out - ex * 0.7), unit(n1 + out * 0.4), unit(n1 * 0.6 + out), unit(n1 * 0.4 + out + ex * 0.7)], np.array([lu[0], at(cell, 0.0, k + 0.1), lu[2], lu[1]]), [(0, 1, 2), (1, 3, 2)], True)


def shell_mesh(M, O, C, ex, d, nn, w, h, z, s, o, cell, rng, c):
    """A Douglas fir's scale: a thin round shell, bent about the cone, a little hollow toward the axis."""
    long = np.linalg.norm(C - O) + h * 0.5; o = Outline({'keel': 0.5, 'round': o.p, 'under': o.q}, True); a = 0.7
    #       across, along the scale, and the same point in the picture
    pts = [(0, 0.1, 0, 0.03), (-1, 0.64, -1, 0.5), (-a, 0.9, -a, o.rim(a)), (0, 1.0, 0, 1.0), (a, 0.9, a, o.rim(a)), (1, 0.64, 1, 0.5)]; chip = {j: rng.uniform(0.8, 0.93) for j in range(2, 5) if rng.random() < c.get('chip', 0)}
    def P(x, y, lift=0.0): return O + d * y * long + ex * x * w + nn * (lift + s['thick'] * z * y - s['back'] * z * x * x - s.get('cup', 0) * z * max(0, y - 0.6) ** 2 * 6)
    ring = np.array([P(x * chip.get(j, 1), y * chip.get(j, 1)) for j, (x, y, _, _) in enumerate(pts)]); mid = P(0, 0.66, s['bulge'] * z); f = [(0, j + 1, (j + 1) % 6 + 1) for j in range(6)]
    f = f if np.dot(sum(np.cross(ring[j] - mid, ring[(j + 1) % 6] - mid) for j in range(6)), nn) > 0 else [(a_, c_, b_) for a_, b_, c_ in f]
    M.add([mid, *ring], [nn, *[unit(nn + unit(q - mid) * 0.5) for q in ring]], at(cell, [0, *[p[2] for p in pts]], [0.5, *[p[3] for p in pts]]), f)


def bract_mesh(M, B, ex, along, run, out, z, s, cells, c):
    """The bract before a scale: a strap that ends in three points, the middle one longest."""
    b = s['bract']; q = z ** 0.6 * c.get('bracts', 1); w, ln, tooth, awn = b['wide'] / 2 * z, b['strap'] * q, b['tooth'] * q, b['awn'] * q; lift = out * b['lift']; cell = cells['bract']
    E = B + along * ln + lift; pts = [B - ex * w * 0.8 + lift * 0.4, B + ex * w * 0.8 + lift * 0.4, E + ex * w, E - ex * w, E + ex * w * 0.3, E - ex * w * 0.3, E + run * tooth + ex * w * 1.25, E + run * tooth - ex * w * 1.25, E + run * awn + out * b['lift'] * 1.2]
    uv = at(cell, [-0.6, 0.6, 0.75, -0.75, 0.22, -0.22, 0.9, -0.9, 0.0], [0.0, 0.0, 0.5, 0.5, 0.5, 0.5, 0.78, 0.78, 1.0]); n = unit(out)
    if b.get('plain'): M.add([pts[0], pts[1], pts[8]], [n] * 3, uv[[0, 1, 8]], [(0, 1, 2)], True)
    else: M.add(pts, [n] * 9, uv, [(0, 1, 2), (0, 2, 3)]); M.add([pts[i] for i in (4, 2, 6, 3, 5, 7, 8)], [n] * 7, uv[[4, 2, 6, 3, 5, 7, 8]], [(0, 1, 2), (3, 4, 5), (4, 0, 6)], True)


def core(M, spine, c, s, cells):
    """The heart of an open cone: its spindle and the straps of its scales, which lie on one another there and let no light through (c['heart']: its half width, mm)."""
    if c['state'] == 'closed': return
    k, rows, r1 = c.get('sides', 6), [(-0.03, 0.0), (0.06, 0.72), (0.4, 1.0), (0.8, 0.62), (1.06, 0.0)], c.get('heart', 11); P, N, T, F = [], [], [], []
    for j, (t, r) in enumerate(rows):
        for i in range(k + 1): p = 2 * math.pi * i / k; e = np.array([math.cos(p), 0, math.sin(p)]); P.append(spine(c.get('to', 0.74) * t) + e * r1 * r); N.append(e if 0 < j < len(rows) - 1 else [0, 1 if j == 0 else -1, 0]); T.append(at(cells['bark'], -0.9 + 1.8 * i / k, 0.03 + 0.36 * np.clip(t, 0, 1)))
    for j in range(len(rows) - 1):
        for i in range(k): q = j * (k + 1) + i; F += ([(q, q + 1, q + k + 1)] if j else []) + ([(q + 1, q + k + 2, q + k + 1)] if j < len(rows) - 2 else [])
    M.add(P, N, T, F)


def stalk(M, foot, end, size, cells, s):
    """The short stalk, from the cone's first scales up to the origin's height; its end is the highest point and stands over the middle of the cone's box, where fruit.js holds it."""
    k = 4; P, N, T, F = [], [], [], []
    for j, (p, r) in enumerate(((end, size[1] * 0.8), (foot, size[1] * 1.15))):
        for i in range(k + 1): a = 2 * math.pi * (i + 0.5) / k; e = np.array([math.cos(a), 0, math.sin(a)]); P.append(p + e * r); N.append(e); T.append(at(cells['bark'], -0.9 + 1.8 * i / k, 0.6 + 0.35 * j))
    for i in range(k): F += [(i, i + 1, i + k + 1), (i + 1, i + k + 2, i + k + 1)]
    M.add(P, N, T, F, True)


# ---- seen from everywhere: what no eye reaches goes, and how much sky each spot has -------------------------------------------------------------------

def directions(n): i = np.arange(n) + 0.5; y = 1 - 2 * i / n; r = np.sqrt(1 - y * y); return np.stack([r * np.cos(GOLDEN * i), y, r * np.sin(GOLDEN * i)], 1)


def seen(P, F, d, size):
    """The cone from far away in direction d: the nearest triangle and its distance for every pixel, and the frame."""
    e1 = unit(np.cross(d, [0.0, 1.0, 0.0] if abs(d[1]) < 0.9 else [1.0, 0, 0])); e2 = np.cross(e1, d); c = (P.max(0) + P.min(0)) / 2; half = np.linalg.norm(P - c, axis=1).max() * 1.02; q = P - c; k = size / 2 / half
    S = np.stack([(q @ e1) * k + size / 2, (q @ e2) * k + size / 2, q @ d], 1); Z = np.full((size, size), -1e9); I = np.full((size, size), -1); A = S[F]
    for t, (a, b, c3) in enumerate(A):
        area = (b[0] - a[0]) * (c3[1] - a[1]) - (c3[0] - a[0]) * (b[1] - a[1])
        if abs(area) < 1e-9: continue
        x0, x1 = max(0, math.ceil(min(a[0], b[0], c3[0]) - 0.5)), min(size - 1, math.floor(max(a[0], b[0], c3[0]) - 0.5)); y0, y1 = max(0, math.ceil(min(a[1], b[1], c3[1]) - 0.5)), min(size - 1, math.floor(max(a[1], b[1], c3[1]) - 0.5))
        if x1 < x0 or y1 < y0: continue
        x, y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5); k1 = ((x - a[0]) * (c3[1] - a[1]) - (c3[0] - a[0]) * (y - a[1])) / area; k2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area; k0 = 1 - k1 - k2
        z = k0 * a[2] + k1 * b[2] + k2 * c3[2]; win = Z[y0:y1 + 1, x0:x1 + 1]; hit = (k0 >= 0) & (k1 >= 0) & (k2 >= 0) & (z > win); win[hit] = z[hit]; I[y0:y1 + 1, x0:x1 + 1][hit] = t
    return Z, I, (e1, e2, c, k)


def survey(P, F, n=96, size=160):
    """Views from all round; how many pixels each triangle ever shows."""
    views, shown = [], np.zeros(len(F))
    for d in directions(n): Z, I, f = seen(P, F, d, size); views.append((d, Z, f)); shown += np.bincount(I[I >= 0], minlength=len(F))
    return views, shown


def sky(views, p, n, bias):
    """For points p with normals n: the share of the sky they see past the rest of the cone (weighted by the angle it comes in at)."""
    got, all_ = np.zeros(len(p)), np.zeros(len(p))
    for d, Z, (e1, e2, c, k) in views:
        w = np.maximum(0, n @ d); q = p + n * bias - c; size = Z.shape[0]; i = np.clip(((q @ e1) * k + size / 2).astype(int), 0, size - 1); j = np.clip(((q @ e2) * k + size / 2).astype(int), 0, size - 1); got += w * (q @ d >= Z[j, i] - bias); all_ += w
    return got / np.maximum(all_, 1e-6)


# ---- the file -------------------------------------------------------------------------------------------------------------------------------------

def write_glb(path, name, meshes, images):
    blobs, acc, views, nodes, defs, data = [], [], [], [], [], b''
    def put(raw, target=None):
        nonlocal data
        views.append({'buffer': 0, 'byteOffset': len(data), 'byteLength': len(raw), **({'target': target} if target else {})}); data += raw + b'\0' * (-len(raw) % 4); return len(views) - 1
    for form, (P, N, UV, F) in meshes:
        P, N, UV = P.astype('<f4'), N.astype('<f4'), UV.astype('<f4'); k = len(acc)
        acc += [{'bufferView': put(P.tobytes(), 34962), 'componentType': 5126, 'count': len(P), 'type': 'VEC3', 'min': P.min(0).tolist(), 'max': P.max(0).tolist()}, {'bufferView': put(N.tobytes(), 34962), 'componentType': 5126, 'count': len(N), 'type': 'VEC3'},
                {'bufferView': put(UV.tobytes(), 34962), 'componentType': 5126, 'count': len(UV), 'type': 'VEC2'}, {'bufferView': put(F.astype('<u2').tobytes(), 34963), 'componentType': 5123, 'count': int(F.size), 'type': 'SCALAR'}]
        defs.append({'name': form, 'primitives': [{'attributes': {'POSITION': k, 'NORMAL': k + 1, 'TEXCOORD_0': k + 2}, 'indices': k + 3, 'material': 0}]}); nodes.append({'mesh': len(defs) - 1, 'name': form})
    pics = []
    for im in images: f = io.BytesIO(); im.save(f, 'PNG', optimize=True); pics.append({'bufferView': put(f.getvalue()), 'mimeType': 'image/png'})
    doc = {'asset': {'version': '2.0', 'generator': 'scripts/make_cones.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': defs,
           'materials': [{'name': name, 'doubleSided': True, 'normalTexture': {'index': 0}, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 1}, 'metallicFactor': 0, 'metallicRoughnessTexture': {'index': 2}}}],
           'textures': [{'source': k, 'sampler': 0} for k in range(3)], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'images': pics, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(data)}]}
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + data)


def picture(recipe, photos, rng):
    """All cells: colour (linear), height normals, roughness; and which cell is what."""
    o, s = Outline(recipe['outline']), recipe['scale']; col, nor, rough = np.zeros((H, W, 3)), np.zeros((H, W, 3)), np.ones((H, W)); nor[..., 2] = 1; col[:] = lin(np.array([0.3, 0.2, 0.14])); of = {}
    def put(i, c, h, r, o): y, x = i // COLS * CELL, i % COLS * CELL; col[y:y + CELL, x:x + CELL] = c; nor[y:y + CELL, x:x + CELL] = normals(h, s, o); rough[y:y + CELL, x:x + CELL] = r
    for name, k in recipe['cells'].items():
        tone = recipe['tones'][k['tone']]; ids = k['at']; of[name] = ids
        for j, i in enumerate(ids):
            o_ = o; m = recipe['marks'][k['marks'][j % len(k['marks'])]]; again = j >= len(k['marks'])                      # (a second time round: as its mirror image)
            if k['kind'] in ('shield', 'young'):
                T = recipe.get(k['tone'] + '_tongues', recipe['tongues']); t = T[j % len(T)] if k['kind'] == 'shield' else None; o_ = o if t else Outline(recipe['outline'], True); c, on = shield(photos, m, o_, patch(photos, t, tone['tongue'], flip=j % 2 == 1) if t else None, tone, again); h, r = relief(o_, s, rng, k['kind'], c)
            elif k['kind'] == 'inner': c = inner(photos, m, o, tone, again); h, r = relief(o, s, rng, 'inner')
            else: c = patch(photos, m, tone[k['kind']], m.get('even', 0.8)); h, r = relief(o, s, rng, k['kind']); c = c * np.where(Y_ < 0.46, 0.42, 1)[..., None] if k['kind'] == 'bark' else c      # (the spindle's part of the bark: deep within)
            put(i, c, h, r, o_)
    return col, nor, rough, of


def lathe(c, cell, sides=6):
    """The cone from afar: a round body in one picture of the whole cone."""
    k = sides; rows = [(0.0, 0.0), (0.16, 0.8), (0.42, 1.0), (0.74, 0.72), (1.0, 0.0)]; P, N, T, F = [], [], [], []; top, L, R = c['box']
    for t, r in rows:
        for i in range(k + 1): a = 2 * math.pi * (i + (0.5 if r == 0 else 0)) / k; e = np.array([math.cos(a), 0, math.sin(a)]); P.append(np.array([0, -(top + L * t), 0]) + e * R * r); N.append(unit(e * max(r, 0.05) + [0, (0.42 - t) * 1.1, 0])); T.append(((cell % COLS + (0.02 + 0.96 * min(1, (i + (0.5 if r == 0 else 0)) / k)) * 2) / COLS, (cell // COLS + 0.03 + 0.94 * t) / ROWS))
    for j in range(len(rows) - 1):
        for i in range(k):
            q = j * (k + 1) + i
            if j > 0: F.append((q, q + 1, q + k + 1))
            if j < len(rows) - 2: F.append((q + 1, q + k + 2, q + k + 1))
    P.append(np.array([0, 0.0, 0])); N.append([0, 1, 0]); T.append(T[0]); return np.array(P), np.array(N, float), np.array(T), np.array(F)


def unrolled(P, UV, F, col, c, wide, high):
    """The grown cone's colours as they show from all round, unrolled: what the far body wears."""
    top, L, R = c['box']; Z, out = np.full((high, wide), -1.0), np.zeros((high, wide, 3)); f = np.arctan2(P[:, 2], P[:, 0]) / (2 * np.pi) % 1; r = np.hypot(P[:, 0], P[:, 2]); t = (-P[:, 1] - top) / L
    for tri in F:
        a = f[tri].copy(); a[a < a.max() - 0.5] += 1
        for shift in (0, -1):
            q = np.stack([((a + shift) * 0.96 + 0.02) * wide, (t[tri] * 0.94 + 0.03) * high], 1); area = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
            if abs(area) < 1e-6: continue
            x0, x1, y0, y1 = max(0, int(q[:, 0].min())), min(wide - 1, int(q[:, 0].max()) + 1), max(0, int(q[:, 1].min())), min(high - 1, int(q[:, 1].max()) + 1)
            if x1 < x0 or y1 < y0: continue
            x, y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5); k1 = ((x - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (y - q[0, 1])) / area; k2 = ((q[1, 0] - q[0, 0]) * (y - q[0, 1]) - (x - q[0, 0]) * (q[1, 1] - q[0, 1])) / area; k0 = 1 - k1 - k2
            z = k0 * r[tri[0]] + k1 * r[tri[1]] + k2 * r[tri[2]]; win = Z[y0:y1 + 1, x0:x1 + 1]; hit = (k0 >= 0) & (k1 >= 0) & (k2 >= 0) & (z > win)
            if not hit.any(): continue
            uv = k0[hit][:, None] * UV[tri[0]] + k1[hit][:, None] * UV[tri[1]] + k2[hit][:, None] * UV[tri[2]]; win[hit] = z[hit]; out[y0:y1 + 1, x0:x1 + 1][hit] = col[np.clip((uv[:, 1] * H).astype(int), 0, H - 1), np.clip((uv[:, 0] * W).astype(int), 0, W - 1)]
    bare = Z < 0; out[bare] = out[~bare].mean(0) * 0.5; return out


def twin(c, scale):
    """A cone's light twin, for the many that nobody comes near: the same shape and pictures, 0.58 of the scales, each so much larger, a rim of one corner, prickles only where they make the species."""
    k = 0.58; s = {**scale, 'width': scale['width'] * k ** -0.5, 'high': scale['high'] * k ** -0.42, 'corner': 0.0, 'reach': scale['reach'] * 1.02}
    if 'spine' in s: s['spine'] = {**s['spine'], 'long': s['spine']['long'] * 1.1, 'blade': True, 'some': s['spine'].get('light', 0.0)}
    if 'bract' in s: s['bract'] = {**s['bract'], 'wide': s['bract']['wide'] * 1.25, 'plain': True}
    return {**c, 'scales': round(c['scales'] * k), 'look_in': 2, 'plain': 2, 'sides': 4}, s


def make(name, sheet=None):
    recipe = json.load(open(os.path.join(ROOT, 'scripts', 'texture', 'recipes', f'{name}_cones.json'), encoding='utf-8')); rng = np.random.default_rng(recipe.get('seed', 5)); photos = Photos(recipe); o, s = Outline(recipe['outline']), recipe['scale']
    col, nor, rough, of = picture(recipe, photos, rng); grown = []; light = {k: (np.zeros((H, W)), np.zeros((H, W))) for k in ('all',)}; got, n_ = light['all']
    every = [(form, c, s, recipe.get('seen', 0.955)) for form, c in recipe['forms'].items()]; every += [(f'{form}_light', *twin(c, s), 0.93) for form, c, _, _ in every]
    for form, c, s_, seen_ in every:
        use = {k: (of[v] if k in ('shield', 'inner') else of[v][0]) for k, v in {**recipe['wears'], **c.get('wears', {})}.items() if v}; P, N, UV, F, hold = grow(c, s_, recipe['outline'], use, np.random.default_rng(c['seed']))
        views, shown = survey(P, F); order = np.argsort(np.where(hold, np.inf, shown), kind='stable'); gone = np.cumsum(shown[order]) <= (0 if c['state'] == 'closed' else 1 - seen_) * shown.sum()        # what hardly ever shows, up to so small a share of all that is seen (a closed cone is hollow: there only what never shows)
        keep = np.ones(len(F), bool); keep[order[gone]] = False; keep |= hold; lost = (~keep).sum(); F = F[keep]
        for tri in F:                                                              # how much sky each spot of the picture has, on all scales that wear it
            q = UV[tri] * [W, H]; x0, x1, y0, y1 = int(q[:, 0].min()), int(q[:, 0].max()) + 1, int(q[:, 1].min()), int(q[:, 1].max()) + 1; x, y = np.meshgrid(np.arange(x0, x1, 4) + 0.5, np.arange(y0, y1, 4) + 0.5); area = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
            if abs(area) < 1e-6: continue
            k1 = ((x - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (y - q[0, 1])) / area; k2 = ((q[1, 0] - q[0, 0]) * (y - q[0, 1]) - (x - q[0, 0]) * (q[1, 1] - q[0, 1])) / area; k0 = 1 - k1 - k2; hit = (k0 >= -0.02) & (k1 >= -0.02) & (k2 >= -0.02)
            if not hit.any(): continue
            K = np.stack([k0[hit], k1[hit], k2[hit]], 1); fn = unit(np.cross(P[tri[1]] - P[tri[0]], P[tri[2]] - P[tri[0]])); fn = fn if np.dot(fn, N[tri].mean(0)) > 0 else -fn; v = sky(views, K @ P[tri], np.repeat(fn[None], len(K), 0), 0.9); np.add.at(got, (y[hit].astype(int), x[hit].astype(int)), v); np.add.at(n_, (y[hit].astype(int), x[hit].astype(int)), 1)
        used = np.unique(F); back = np.zeros(len(P), int); back[used] = np.arange(len(used)); P, N, UV, F = P[used], N[used], UV[used], back[F]
        end = P[:, 1] > P[:, 1].max() - 1e-6; box = P[~end]; P[end] += ((box.max(0) + box.min(0)) / 2 - P[end][:-1].mean(0)) * [1, 0, 1]                                  # (the stalk's end over the middle of what is left)
        grown.append((form, c, P, N, UV, F)); print(f'  {form}: {len(F)} triangles ({lost} that hardly ever show left out), {len(P)} corners')
    a, b = blur(got, 3.2), blur(n_, 3.2); open_ = np.where(b > 1e-3, a / np.maximum(b, 1e-3), 1); dark = recipe.get('shade', 0.72); dark = np.full((H, W), dark)
    for i in (i for k, v in recipe['cells'].items() if v['kind'] == 'inner' for i in of[k]): dark[i // COLS * CELL:(i // COLS + 1) * CELL, i % COLS * CELL:(i % COLS + 1) * CELL] *= 0.75
    col = col * ((1 - dark) + dark * np.clip(open_ / recipe.get('full', 0.62), 0, 1))[..., None]
    meshes = []
    for form, c, P, N, UV, F in grown: meshes.append((form, (P / 1000, N, UV, F)))
    for far, (src, cell) in recipe['far'].items():
        form, c, P, N, UV, F = next(g for g in grown if g[0] == src); body = P[:, 1] < -c.get('stalk', [6, 2])[0] * 0.8; q = P[body]; c = {'box': (-q[:, 1].max(), q[:, 1].max() - q[:, 1].min(), np.percentile(np.hypot(q[:, 0], q[:, 2]), 88))}
        y, x = cell // COLS * CELL, cell % COLS * CELL; pic = unrolled(P, UV, F, col, c, 2 * CELL, CELL); col[y:y + CELL, x:x + 2 * CELL] = pic; nor[y:y + CELL, x:x + 2 * CELL] = [0, 0, 1]; rough[y:y + CELL, x:x + 2 * CELL] = 0.8; p2, n2, t2, f2 = lathe(c, cell); meshes.append((far, (p2 / 1000, n2, t2, f2)))
    to = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB'); r = np.clip(rough, 0.05, 1); images = [to(nor * 0.5 + 0.5), to(srgb(col)), to(np.stack([np.ones_like(r), r, np.zeros_like(r)], -1)).resize((W // 2, H // 2), Image.BOX)]
    out = os.path.join(ROOT, 'assets', 'fruits', f'{name}_cones'); write_glb(out + '.glb', f'{name}_cones', meshes, images); box = lambda P: [round(float(v), 4) for v in P.max(0) - P.min(0)]
    json.dump({'asset': f'{name}_cones', 'species': recipe['species'], 'source': f'scripts/make_cones.py {name}: scales grown on a spiral, their surface from CC0 and public domain photographs (scripts/texture/recipes/{name}_cones.json)', 'forms': {f: {'triangles': len(m[3]), 'dimensionsMeters': box(m[0])} for f, m in meshes}, 'maps': ['base_color', 'normal', 'roughness'], 'mapSize': [W, H]}, open(out + '.json', 'w', newline='\n'), indent=2)
    if sheet: s2 = Image.new('RGB', (W, 3 * H)); [s2.paste(im.resize((W, H)), (0, k * H)) for k, im in enumerate((images[1], images[0], images[2]))]; s2.save(sheet, quality=93)
    print(f'{name}_cones:', os.path.getsize(out + '.glb') // 1024, 'kB;', ', '.join(f'{f} {len(m[3])} triangles {[round(v * 1000) for v in box(m[0])]} mm' for f, m in meshes))


def main():
    a = argparse.ArgumentParser(description='The cones of a conifer as a .glb'); a.add_argument('name', help='ponderosa, loblolly, douglas_fir or bristlecone: scripts/texture/recipes/<name>_cones.json'); a.add_argument('--sheet', help='its pictures, one below the other'); a = a.parse_args(); make(a.name, a.sheet)


if __name__ == '__main__':
    main()
