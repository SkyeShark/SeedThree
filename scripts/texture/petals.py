"""The picture of a flower head's parts: petals of every colour, buds, stalks, stamens, fruit, faded petals.

    python scripts/texture/petals.py scripts/texture/recipes/<name>_flowers.json [--sheet sheet.jpg] [--nets]

Needs Python 3 with numpy, opencv-python and pillow. The flowers of a shrub are real geometry (src/core/flower-heads.js): each petal a sheet that
wears one column of this picture, from its foot (bottom row) to its tip (top row), from margin to margin. Buds, stalks and fruit are bodies: the
column runs half round them and back again. Where a flower has several petals of a kind, their columns stand side by side.

Three opaque maps go to assets/leaves/: <name>_albedo.png, _normal.png and _orm.png (red 1, green roughness, blue how much light passes).

The recipe: "column", "height", "gutter" (texels), "photos" (page, licence, what it shows; for one that a column is cut from also "id", "url", "file") and
"columns", each with its "part" and either cut from a photograph or drawn ("span": so many columns wide, for what is large). All colours are sRGB.

Cut from a photograph:
  photo    the id of the photograph
  a, b     the petal's two edges in the photograph's pixels, each from its foot to its tip: [[x, y], ...], a curve is laid through them. Where the two end in one
           point that is the tip; where they begin or end apart, a straight line closes the petal there (the foot of a lobe, the mouth of a bell)
  blunt    how wide the end is that the picture's top row runs along: the tip's own round edge, between the two places where the petal has narrowed to this
           share of its width (0: the top row is the one point of the tip). The shape in flower-heads.js ends as blunt
  heart    { at: [x, y], from, to, turn: [deg, deg] } instead of a and b: what stands round a flower's heart, its stamens: across the column the way round it, from foot to
           tip from the first radius to the second
  times    [across, along]: a piece of a mass (buds, scales) so many times side by side, each beside its own mirror image
  inset    how far inside its edges it is cut (share of its width), so that nothing of what lies behind comes along; what still differs there from the petal beside it by
           `strange` (26 if not said, in steps of CIE Lab) is not petal, and is covered
  hidden   [[x, y, radius], ...]: what lies before it in the photograph (a stamen, a drop, a hole): there the petal's other half shows, or what is round it
  clean    specks darker than the petal round them by this much (0.1: a tenth) go
  even     how much of the light's broad and one-sided shading is taken out (0..1); what goes from foot to tip and from the middle to both margins alike is the
           petal's own colour and stays. `round`: true for a bud or a fruit: the dark toward its two sides is shade as well
  flat     [from, how much]: from so far up the light no longer goes brighter or darker toward the tip, by so much (0..1): for a petal that bends away from the light
  along    other colours from foot to tip than the photograph's: [[0, [r, g, b]], [1, [r, g, b]]]; its veins, spots and clouds stay
  swap     [[r, g, b], from, to]: what is not green (CIE Lab's a* above the second number, wholly above the third) in this colour, its light and dark kept: one bud for every colour of flower
  colour   the mean colour of its blade (without its lowest third), measured in even light; `clear`: how strongly its veins and grain show against the photograph (1 as they are)
  veins    { dark: true or false (against the petal), mm: how far they are sunk (below 0: how far they stand out), fine: their width in texels, share: how much
           of the petal they take }: found in the picture as lines, whatever the light
  puff     mm that the petal bulges between its veins; `crepe`: mm of fine creases along the petal
  drupes   { wide, mm }: a berry of many small fruits, each so wide and so high (mm): found by the light on each
  mm       [how wide, how long] the petal is

Drawn, for parts of a millimetre or two:
  along    colours from the foot to the tip: [[0, [r, g, b]], [0.4, [r, g, b]], ...] (as measured on a petal in even light)
  margin   [[r, g, b], how strongly (0..1), how far in (0..1)]: another colour toward the margins
  veins    { n, tone, width, fork }: so many run out of the foot, `tone` times as light as the petal (or `rgb`), and part again from `fork` on
  spots    { n, rgb, at: [from, to], wide, size }: freckles, those of a rhododendron's upper petal
  marks    { at: [[u -1..1, v, size], ...], rgb }: marks at their own places, the ten pockets of a laurel's flower
  ring     { at, wide, rgb }: a jagged ring round the flower's heart, so far up the petal
  beads    { across, along, dark: [r, g, b] }: a mass of small round buds, for the inside of a head: so many side by side, so dark between them
  streaks  fibres along a stalk, their strength; `cloud`, `grain`: soft patches and fine grain in lightness
  ruffle   how much the margins wave; `relief`: how deep the veins lie
Either: `rough`: roughness (0.45 to 0.55 a waxy petal, 0.7 to 0.85 a velvety one); `through`: the share of the light that passes: 0.75 to 0.9 through a thin petal, 0.3 through a
thick one, 0.05 or less through a bud, a stalk, a stamen; [at the foot, toward the tip] for one that is thick at its foot.
"""
import json, os, sys, urllib.request
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import cv2
import numpy as np
from PIL import Image, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SS = 3                                              # drawn at three times the size and averaged down
lin = lambda c: np.where(np.asarray(c, float) <= 0.04045, np.asarray(c, float) / 12.92, ((np.asarray(c, float) + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(np.clip(c, 0, 1) <= 0.0031308, np.clip(c, 0, 1) * 12.92, 1.055 * np.clip(c, 1e-9, 1) ** (1 / 2.4) - 0.055)
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


def noise(rng, h, w, sx, sy):
    """Soft noise, about -1..1, its patches sx by sy texels."""
    n = cv2.GaussianBlur(rng.standard_normal((h, w)).astype(np.float32), (0, 0), sigmaX=sx, sigmaY=sy, borderType=cv2.BORDER_REFLECT)
    return n / max(1e-6, n.std()) / 2


def column(c, w, h, seed):
    """One part: linear colour, height, roughness and light through it, w by h texels, the tip at the top."""
    rng = np.random.default_rng(seed); W, H = w * SS, h * SS
    u = np.linspace(-1, 1, W)[None, :].repeat(H, 0); v = np.linspace(1, 0, H)[:, None].repeat(W, 1)
    at = np.array([a for a, _ in c['along']], float); rgb = lin(np.array([b for _, b in c['along']], float) / 255)
    wander = v + 0.035 * noise(rng, H, W, W * 0.2, W * 0.2)
    col = np.stack([np.interp(wander, at, rgb[:, k]) for k in range(3)], -1)
    if 'margin' in c:
        m, strong, deep = c['margin']; k = (smooth(1 - deep, 1, np.abs(u) + 0.08 * noise(rng, H, W, W * 0.12, W * 0.2)) * strong)[..., None]; col = col * (1 - k) + lin(np.array(m) / 255) * k
    light = 1 + c.get('cloud', 0.05) * noise(rng, H, W, W * 0.16, W * 0.22) + c.get('grain', 0.02) * noise(rng, H, W, 1.6, 2.2)
    if c.get('streaks'): light *= 1 + c['streaks'] * noise(rng, H, W, 2.2, H * 0.12)
    height = 0.25 * c.get('ruffle', 0.3) * np.abs(u) ** 2.4 * v * np.sin(v * 19 + 2.2 * np.sign(u) + 3 * noise(rng, H, W, W * 0.3, W * 0.3)) + 0.02 * noise(rng, H, W, W * 0.1, W * 0.14); vein = np.zeros_like(u)
    if c.get('streaks'): height += 0.03 * c['streaks'] * 6 * noise(rng, H, W, 2.5, H * 0.1)
    V = c.get('veins')
    if V:
        n, fork, wide = V['n'], V.get('fork', 0.5), V.get('width', 0.022)
        for i in range(n):
            c0 = (i + 0.5) / n * 2 - 1 + rng.uniform(-0.25, 0.25) / n; bow = rng.uniform(-0.05, 0.05); f = fork + rng.uniform(-0.12, 0.12)
            for side in (-1, 1):
                line = c0 * (0.72 + 0.22 * v ** 0.7) + bow * np.sin(v * 5 + i) + side * np.maximum(0, v - f) ** 1.3 * 0.75 / n
                thin = wide * (1.15 - 0.75 * v) * (1.5 if abs(c0) < 1 / n else 1); vein = np.maximum(vein, np.exp(-((u - line) / np.maximum(thin, 0.004)) ** 2) * (1 - 0.55 * v) * smooth(0, 0.05, v))
        vein *= smooth(1.0, 0.86, np.abs(u))
        if 'rgb' in V: k = (vein * V.get('strong', 0.7))[..., None]; col = col * (1 - k) + lin(np.array(V['rgb']) / 255) * k
        else: light *= 1 + (V.get('tone', 0.92) - 1) * vein
        height -= 0.05 * c.get('relief', 1) * cv2.GaussianBlur(vein, (0, 0), 1.6)
    if 'marks' in c:
        k = np.zeros_like(u)
        for x, y, r in c['marks']['at']: k = np.maximum(k, smooth(1.3, 0.7, np.hypot((u - x) * 0.5 * w / h * 1.6, v - y) / r * (1 + 0.2 * noise(rng, H, W, W * 0.02, W * 0.02))))
        k = (k * c['marks'].get('strong', 0.85))[..., None]; col = col * (1 - k) + lin(np.array(c['marks']['rgb']) / 255) * k
    if 'ring' in c:
        q = c['ring']; k = (smooth(q['wide'], q['wide'] * 0.35, np.abs(v - q['at'] - 0.35 * q['wide'] * np.sign(np.sin(u * 21))) + 0.012 * noise(rng, H, W, 3, 3)) * q.get('strong', 0.75))[..., None]; col = col * (1 - k) + lin(np.array(q['rgb']) / 255) * k
    if 'beads' in c:
        b = c['beads']; X = (u * 0.5 + 0.5) * b['across']; Y = v * b['along']; far = np.full_like(u, 9.0); tone = np.zeros_like(u); gy, gx = np.floor(Y), np.floor(X)
        jx, jy, lot = (rng.uniform(-0.3, 0.3, (b['along'] + 3, b['across'] + 3)), rng.uniform(-0.3, 0.3, (b['along'] + 3, b['across'] + 3)), rng.uniform(-1, 1, (b['along'] + 3, b['across'] + 3)))
        for oy in (-1, 0, 1):
            for ox in (-1, 0, 1):
                r, q = (gy + oy + 1).astype(int).clip(0, b['along'] + 2), (gx + ox + 1).astype(int).clip(0, b['across'] + 2); d = np.hypot(X - (gx + ox + 0.5 + jx[r, q]), Y - (gy + oy + 0.5 + jy[r, q])); near = d < far; far = np.where(near, d, far); tone = np.where(near, lot[r, q], tone)
        k = smooth(0.42, 0.66, far)[..., None]; col = col * (1 + 0.14 * tone[..., None]) * (1 - k) + lin(np.array(b['dark']) / 255) * k; height += 0.09 * np.sqrt(np.clip(1 - (far / 0.6) ** 2, 0, 1))
    if 'spots' in c:
        s = c['spots']; k = np.zeros_like(u)
        for _ in range(s['n']):
            x, y, r = rng.normal(0, s.get('wide', 0.4) / 2), rng.uniform(*s['at']), s.get('size', 0.02) * rng.uniform(0.6, 1.4); k = np.maximum(k, smooth(1.35, 0.75, np.hypot((u - x) * 0.5 * w / h * 2, (v - y) * 1.0) / r * (1 + 0.15 * np.sin(3 * np.arctan2(v - y, u - x)))))
        k = (k * s.get('strong', 0.85))[..., None]; col = col * (1 - k) + lin(np.array(s['rgb']) / 255) * k
    col = col * light[..., None]; through = c.get('through', 0.8) * (1 - 0.35 * vein) * np.clip(0.75 + 0.35 * v, 0, 1); rough = np.clip(c.get('rough', 0.6) + 0.04 * noise(rng, H, W, 3, 4) + 0.06 * vein, 0.05, 1)
    down = lambda a: cv2.resize(a.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA)
    return down(col), down(height), down(rough), down(through)


def curve(points, n=600):
    """A smooth curve through picked points, n places evenly along it."""
    p = np.array(points, float)
    if len(p) > 2:
        q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); k = np.concatenate([[0], np.cumsum(np.sqrt(np.maximum(np.linalg.norm(np.diff(q, axis=0), axis=1), 1e-6)))]); out = []
        for i in range(1, len(q) - 2):
            t = np.linspace(k[i], k[i + 1], 40, endpoint=False)[:, None]; A = [((k[j + 1] - t) * q[j] + (t - k[j]) * q[j + 1]) / (k[j + 1] - k[j]) for j in (i - 1, i, i + 1)]
            B = [((k[i + 1] - t) * A[0] + (t - k[i - 1]) * A[1]) / (k[i + 1] - k[i - 1]), ((k[i + 2] - t) * A[1] + (t - k[i]) * A[2]) / (k[i + 2] - k[i])]; out.append(((k[i + 1] - t) * B[0] + (t - k[i]) * B[1]) / (k[i + 1] - k[i]))
        p = np.vstack(out + [q[-2]])
    return evenly(p, n)


def evenly(p, n=600):
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); t = np.linspace(0, far[-1], n)
    return np.stack([np.interp(t, far, p[:, 0]), np.interp(t, far, p[:, 1])], -1) if far[-1] else np.repeat(p[:1], n, 0)


def frame(c):
    """The four sides of a petal in its photograph: up one edge, along the foot, along the tip, up the other edge; each evenly divided."""
    a, b = curve(c['a']), curve(c['b']); foot, tip = (a[0] + b[0]) / 2, (a[-1] + b[-1]) / 2
    if np.linalg.norm(a[-1] - b[-1]) < 1e-3 and c.get('blunt', 0.5) > 0:
        ax = (tip - foot) / np.linalg.norm(tip - foot); cut = []
        for e in (a, b): off = np.abs((e - foot) @ np.array([-ax[1], ax[0]])); cut.append(max(1, int(np.nonzero(off >= c.get('blunt', 0.5) * off.max())[0].max())))
        top = evenly(np.vstack([a[cut[0]:], b[cut[1]:-1][::-1]])); a, b = evenly(a[:cut[0] + 1]), evenly(b[:cut[1] + 1])
    else: top = evenly(np.stack([a[-1], b[-1]]))
    return a, evenly(np.stack([a[0], b[0]])), top, b, foot, tip


def place(f, u, v, times=(1, 1)):
    """Where (u 0..1 across, v 0..1 from foot to tip) lies in the photograph: the sheet spanned by the four sides (or, round a heart, the way round it and out from it)."""
    u, v = [1 - np.abs(1 - (np.asarray(t, float) * n) % 2) if n > 1 else np.asarray(t, float) for t, n in zip((u, v), times)]
    if isinstance(f, dict): g = np.radians(f['turn'][0] + (f['turn'][1] - f['turn'][0]) * u); far = f['from'] + (f['to'] - f['from']) * v; return np.stack([f['at'][0] + np.cos(g) * far, f['at'][1] + np.sin(g) * far], -1)
    a, bottom, top, b, _, _ = f; at = lambda e, t: np.stack([np.interp(t, np.linspace(0, 1, len(e)), e[:, k]) for k in (0, 1)], -1); u, v = np.asarray(u, float), np.asarray(v, float); U, V = u[..., None], v[..., None]
    return (1 - V) * at(bottom, u) + V * at(top, u) + (1 - U) * at(a, v) + U * at(b, v) - ((1 - U) * (1 - V) * a[0] + U * (1 - V) * b[0] + (1 - U) * V * a[-1] + U * V * b[-1])


def net(c, rows):
    """The petal's outline for the shape that wears it: per row [v, y of its middle, x and y of its left edge, x and y of its right edge], in lengths of the petal."""
    f = frame(c); foot, tip = f[4], f[5]; long = np.linalg.norm(tip - foot); ax = (tip - foot) / long; side = np.array([-ax[1], ax[0]]); side = side if (f[3].mean(0) - f[0].mean(0)) @ side > 0 else -side; out = []
    for v in rows:
        l, m, r = [(place(f, u, v) - foot) / long for u in (0.0, 0.5, 1.0)]; mid = m @ side; out.append([v, *(round(float(x), 3) for x in (m @ ax, l @ side - mid, l @ ax, r @ side - mid, r @ ax))])
    return out


def blur(a, sx, sy, mask=None):
    """Gaussian blur, a wide one on a smaller copy: the same picture in a fraction of the time. With a mask, of what the mask shows."""
    h, w = a.shape[:2]; fx, fy = max(1, int(sx / 5)), max(1, int(sy / 5))
    def g(x):
        s = cv2.resize(x, (max(4, w // fx), max(4, h // fy)), interpolation=cv2.INTER_AREA) if fx * fy > 1 else x
        s = cv2.GaussianBlur(s, (0, 0), sigmaX=max(sx * s.shape[1] / w, 1e-3), sigmaY=max(sy * s.shape[0] / h, 1e-3), borderType=cv2.BORDER_REFLECT); return cv2.resize(s, (w, h), interpolation=cv2.INTER_LINEAR) if fx * fy > 1 else s
    if mask is None: return g(a)
    m = g(mask.astype(np.float64)); return (g(a.astype(np.float64) * (mask[..., None] if a.ndim == 3 else mask)) / np.maximum(m[..., None] if a.ndim == 3 else m, 1e-12)).astype(np.float32)


def lines(tone, wide, share, dark):
    """The veins of a petal: where its tone is a line of about this width, darker or lighter than what is on both sides of it. 0..1."""
    best = np.zeros_like(tone)
    for s in (wide * 0.6, wide, wide * 1.7):
        g = cv2.GaussianBlur(tone, (0, 0), s); xx, yy, xy = cv2.Sobel(g, cv2.CV_32F, 2, 0, ksize=5), cv2.Sobel(g, cv2.CV_32F, 0, 2, ksize=5), cv2.Sobel(g, cv2.CV_32F, 1, 1, ksize=5); mean, dev = (xx + yy) / 2, np.sqrt(((xx - yy) / 2) ** 2 + xy ** 2)
        across, along = (mean + dev, mean - dev) if dark else (-(mean - dev), -(mean + dev)); best = np.maximum(best, np.maximum(across - 1.2 * np.abs(along), 0) * s ** 1.6)
    hi, lo = np.quantile(best, 1 - share), np.quantile(best, 1 - share * 2.6); n, lab, stat, _ = cv2.connectedComponentsWithStats((best > lo).astype(np.uint8), connectivity=8)
    keep = np.zeros(n, bool); keep[1:] = (np.maximum(stat[1:, 2], stat[1:, 3]) > wide * 9) & (np.bincount(lab.ravel(), weights=(best > hi).ravel(), minlength=n)[1:] > wide * 3)
    return cv2.GaussianBlur((smooth(lo, hi * 1.5, best) * keep[lab]).astype(np.float32), (0, 0), 0.6 * SS)


def fetch(src):
    d = os.path.join(ROOT, 'assets', 'leaves', 'sources'); os.makedirs(d, exist_ok=True); path = os.path.join(d, src['file'])
    if not os.path.exists(path):
        with urllib.request.urlopen(urllib.request.Request(src['url'], headers={'User-Agent': 'texture-photo-fetch/1.0'}), timeout=120) as r, open(path, 'wb') as f: f.write(r.read())
    return path


SEEN = {}


def cut(c, photos, w, h, seed):
    """One part, cut from its photograph: linear colour, height (mm), roughness and light through it, w by h texels, the tip at the top."""
    rng = np.random.default_rng(seed); W, H = w * SS, h * SS; src = next(p for p in photos if p.get('id') == c['photo'])
    if src['id'] not in SEEN: SEEN.clear(); SEEN[src['id']] = lin(np.asarray(ImageOps.exif_transpose(Image.open(fetch(src))).convert('RGB'), np.float32) / 255).astype(np.float32)
    im, f, inset = SEEN[src['id']], c.get('heart') or frame(c), 0 if 'heart' in c else c.get('inset', 0.03); uu = np.linspace(0, 1, W); u, v = np.meshgrid(inset + (1 - 2 * inset) * uu, np.linspace(1 - inset * 0.7, inset * 0.7, H)); at = place(f, u, v, c.get('times', (1, 1))).astype(np.float32)
    step = np.median(np.linalg.norm(np.diff(at, axis=1), axis=-1)); x0, y0 = np.floor(at.reshape(-1, 2).min(0)).astype(int) - 12; x1, y1 = np.ceil(at.reshape(-1, 2).max(0)).astype(int) + 12; x0, y0 = max(0, x0), max(0, y0); piece = im[y0:y1, x0:x1]
    if step > 1.2: piece = cv2.GaussianBlur(piece, (0, 0), 0.45 * step)
    look = lambda p: cv2.remap(piece, (p[..., 0] - x0).astype(np.float32), (p[..., 1] - y0).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    col = np.clip(look(at), 2e-4, 4); seen = np.ones((H, W), np.float32); wide = float(np.linalg.norm(at[H // 2, -1] - at[H // 2, 0]))
    for x, y, r in c.get('hidden', []): seen = np.minimum(seen, smooth(r * 0.92, r * 1.15, np.hypot(at[..., 0] - x, at[..., 1] - y)).astype(np.float32))
    lg = np.log(col)
    if 'heart' not in c and 'times' not in c and c.get('strange', 26):                     # what lies behind the petal and came along at its margins
        X = np.linspace(-1, 1, W)[None]; Y = np.linspace(1, 0, H)[:, None]; core = ((np.abs(X) < 0.6) & (Y < 0.88)).astype(np.float32); lab3 = cv2.cvtColor(np.clip(srgb(cv2.GaussianBlur(col, (0, 0), 1.5 * SS)), 0, 1).astype(np.float32), cv2.COLOR_RGB2Lab); d = lab3 - blur(lab3, W * 0.2, H * 0.03, np.maximum(core * seen, 1e-8))
        odd = (0.6 * np.abs(d[..., 0]) + np.hypot(d[..., 1], d[..., 2]) > c.get('strange', 26)).astype(np.uint8); n, lab = cv2.connectedComponents(odd); rim = np.zeros(n, bool); rim[np.unique(np.concatenate([lab[:, :2 * SS].ravel(), lab[:, -2 * SS:].ravel(), lab[:2 * SS].ravel()]))] = True; rim[0] = False
        seen = np.minimum(seen, 1 - np.minimum(1, 1.6 * cv2.GaussianBlur(cv2.dilate(cv2.GaussianBlur(rim[lab].astype(np.float32), (0, 0), 1.5 * SS), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3 * SS, 3 * SS))), (0, 0), 1.5 * SS)))
    if seen.min() < 1:                                                                      # what is hidden: the other half, brought to the tone it has here; else what is round it
        other = lg[:, ::-1]; both = seen * seen[:, ::-1]; there = seen[:, ::-1]; shift = blur(lg - other, W * 0.12, H * 0.05, np.maximum(both, 1e-6)); round_ = blur(lg, W * 0.05, H * 0.03, np.maximum(seen, 1e-7)); fill = (other + shift) * there[..., None] + round_ * (1 - there[..., None]); lg = lg * seen[..., None] + fill * (1 - seen[..., None])
    if c.get('clean'):
        tone = lg.mean(-1).astype(np.float32); soft = cv2.morphologyEx(cv2.GaussianBlur(tone, (0, 0), 0.7 * SS), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5 * SS, 5 * SS))); speck = cv2.GaussianBlur(cv2.dilate((soft - tone > c['clean']).astype(np.float32), np.ones((SS + 2, SS + 2), np.uint8)), (0, 0), 0.6 * SS)[..., None]; lg = lg * (1 - speck) + blur(lg, W * 0.03, W * 0.03, np.maximum(1 - (speck[..., 0] > 0.2), 1e-4).astype(np.float32)) * speck
    # the light: what goes from foot to tip, and from the middle to both margins alike, is the petal's; the rest of what is broad is light
    V, U = np.linspace(1, 0, H), np.abs(np.linspace(-1, 1, W)); inner = U < 0.86; P = np.median(lg[:, inner], axis=1).astype(np.float32); P = cv2.GaussianBlur(P[:, None], (0, 0), sigmaX=0.01, sigmaY=H * 0.025, borderType=cv2.BORDER_REPLICATE)[:, 0]
    Q = np.median(lg - P[:, None], axis=0).astype(np.float32); Q = (Q + Q[::-1]) / 2; Q = cv2.GaussianBlur(Q[None], (0, 0), sigmaX=W * 0.03, sigmaY=0.01, borderType=cv2.BORDER_REPLICATE)[0]; own = P[:, None] + Q[None]; even = c.get('even', 0.75)
    lg = lg - even * (blur(lg, W * 0.17, H * 0.09) - blur(own.astype(np.float32), W * 0.17, H * 0.09))
    if c.get('flat'): from_, strong = c['flat']; Y = P.mean(-1); blade = V >= from_; shift = strong * (Y - Y[blade].mean()); shift[~blade] = shift[blade][-1]; lg = lg - shift[:, None, None]
    if c.get('round'): lg = lg - Q[None] * (c['round'] if c['round'] is not True else 1)
    if 'along' in c: want = np.log(np.maximum(lin(np.array([b for _, b in c['along']], float) / 255), 2e-4)); lg = lg - P[:, None] + np.stack([np.interp(V, [a for a, _ in c['along']], want[:, k]) for k in range(3)], -1)[:, None]
    if c.get('clear', 1) != 1: soft = blur(lg.astype(np.float32), W * 0.05, W * 0.05); lg = soft + (lg - soft) * c['clear']
    col = np.exp(lg)
    if 'swap' in c:                                                                         # what is redder than green leaves (or than so much) in another colour, as light and dark as it was
        to, a0, a1 = c['swap']; soft = cv2.cvtColor(np.clip(srgb(cv2.GaussianBlur(col.astype(np.float32), (0, 0), SS)), 0, 1).astype(np.float32), cv2.COLOR_RGB2Lab); k = smooth(a0, a1, soft[..., 1])[..., None]; light = col @ np.array([0.2126, 0.7152, 0.0722]); mid = np.median(light[k[..., 0] > 0.5]) if (k > 0.5).any() else 1; col = col * (1 - k) + lin(np.array(to, float) / 255) * np.clip(light / mid, 0.2, 2.2)[..., None] ** 0.8 * k
    if 'colour' in c: col *= lin(np.array(c['colour'], float) / 255) / col[H // 12:round(H * 0.62), inner].reshape(-1, 3).mean(0)
    # its relief in millimetres, from where its veins run
    mm, S = c.get('mm', [20, 20]), c.get('veins') or {}; drupes = 0
    if 'drupes' in c:                                                                       # each small fruit of a berry is found by the light on it; that light goes, and it gets its round back
        q = c['drupes']; light = (np.log(np.maximum(col, 1e-5)) @ np.array([0.2, 0.5, 0.3])).astype(np.float32); g = cv2.GaussianBlur(light, (0, 0), sigmaX=0.16 * q['wide'] / mm[0] * W, sigmaY=0.16 * q['wide'] / mm[1] * H); top = (g >= cv2.dilate(g, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(0.8 * q['wide'] / mm[0] * W) | 1, int(0.8 * q['wide'] / mm[1] * H) | 1))) - 1e-7) & (g > np.quantile(g, 0.3)); ys, xs = np.nonzero(top)
        Y0, X0 = np.mgrid[0:H, 0:W]; far = np.full((H, W), 9.0)
        for y, x in zip(ys, xs): far = np.minimum(far, np.hypot((X0 - x) * mm[0] / W, (Y0 - y) * mm[1] / H))
        drupes = np.sqrt(np.clip(1 - (far / (0.62 * q['wide'])) ** 2, 0, 1)).astype(np.float32); shine = smooth(np.quantile(light, 0.62), np.quantile(light, 0.9), light)[..., None]; col = col * (1 - shine) + np.median(col.reshape(-1, 3), 0) * shine; col *= (0.42 + 0.58 * smooth(0, 0.5, drupes))[..., None]
        if 'colour' in c: col *= lin(np.array(c['colour'], float) / 255) / col.reshape(-1, 3).mean(0)
        drupes = q['mm'] * drupes
    tone = lg.mean(-1).astype(np.float32); tone = tone - blur(tone, W * 0.05, W * 0.05); vein = lines(tone, S.get('fine', 1.4) * SS, S.get('share', 0.09), S.get('dark', True)) if S else np.zeros((H, W), np.float32); vein = vein * smooth(1.0, 0.93, U)[None]
    height = drupes - S.get('mm', 0.12) * vein + c.get('cloudy', 0.02) * noise(rng, H, W, W * 0.09, W * 0.11)
    if c.get('puff'):
        far = cv2.distanceTransform((vein < 0.35).astype(np.uint8), cv2.DIST_L2, 5); height += c['puff'] * cv2.GaussianBlur((1 - np.exp(-far / (W * 0.035))).astype(np.float32), (0, 0), 1.2 * SS)
    if c.get('crepe'): height += c['crepe'] * (noise(rng, H, W, W * 0.012, H * 0.05) + 0.6 * noise(rng, H, W, W * 0.022, H * 0.03)) * (0.4 + 0.6 * V[:, None])
    if c.get('ruffle'): height += c['ruffle'] * U[None] ** 3 * V[:, None] * np.sin(V[:, None] * 23 + 2.2 * np.sign(np.linspace(-1, 1, W))[None] + 3 * noise(rng, H, W, W * 0.3, W * 0.3))
    thin = c.get('through', 0.8); claw, thin = thin if isinstance(thin, list) else (0.55 * thin, thin); through = (claw + (thin - claw) * smooth(0.04, 0.6, V)[:, None]) * (0.92 + 0.08 * U[None] ** 2) * (1 - 0.3 * vein); rough = np.clip(c.get('rough', 0.6) + 0.04 * noise(rng, H, W, 3, 4) + 0.05 * vein, 0.05, 1)
    down = lambda a: cv2.resize(a.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA); H1 = down(height); dy, dx = np.gradient(H1); print(f"  {c['part']:7} {c.get('note', '')[:44]:44} {wide:5.0f} px wide in its photograph, veins on {100 * float((vein > 0.4).mean()):4.1f} %")
    return down(col), (dx * w / mm[0], dy * h / mm[1]), down(rough), down(through)


def main():
    r = json.load(open(sys.argv[1], encoding='utf-8')); w, h, g = r.get('column', 128), r.get('height', 256), r.get('gutter', 3); many = sum(c.get('span', 1) for c in r['columns']); first = 0; out = [np.zeros((h, w * many, 3), np.float32) for _ in range(3)]
    if '--nets' in sys.argv:
        for i, c in enumerate(r['columns']):
            if 'photo' in c and c.get('rows') or 'photo' in c and c['part'] == 'petal': print(i, c.get('note', ''), json.dumps(net(c, c.get('rows', r.get('rows', [0, 0.35, 0.7, 1])))))
        return
    for i, c in enumerate(r['columns']):
        seed = 977 * (i + 1) + r.get('seed', 0); W = w * c.get('span', 1)
        if 'photo' in c: col, (dx, dy), rough, through = cut(c, r['photos'], W - 2 * g, h, seed)
        else: col, height, rough, through = column(c, W - 2 * g, h, seed); dy, dx = np.gradient(height * (w - 2 * g) * 0.5)
        n = np.stack([-dx, dy, np.ones_like(dx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        for a, m in zip(out, (srgb(col), n * 0.5 + 0.5, np.stack([np.ones_like(rough), rough, through], -1))): a[:, first * w:first * w + W] = np.pad(m, ((0, 0), (g, g), (0, 0)), mode='edge')
        first += c.get('span', 1)
    for a, name in zip(out, ('albedo', 'normal', 'orm')): Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(ROOT, 'assets', 'leaves', f"{r['name']}_{name}.png"), optimize=True)
    print(r['name'], w * many, 'x', h, *[f"{i} {c['part']}" for i, c in enumerate(r['columns'])])
    if '--sheet' in sys.argv: Image.fromarray((np.clip(np.concatenate(out[:2], 0), 0, 1) * 255).astype(np.uint8)).save(sys.argv[sys.argv.index('--sheet') + 1], quality=92)


if __name__ == '__main__':
    main()
