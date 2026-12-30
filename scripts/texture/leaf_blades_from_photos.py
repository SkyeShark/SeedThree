"""Leaf blades for leaves that are real geometry, cut from photographs of the living plant.

    python scripts/texture/leaf_blades_from_photos.py scripts/texture/recipes/<blades>.json [--sheet sheet.jpg] [--only 0,3] [--out folder]

Needs Python 3 with opencv-python, numpy and pillow. A leaf card carries its outline in alpha; a leaf that is a mesh
needs only its surface. This script cuts long, sword-shaped leaves (the Joshua tree's) out of CC0 / public-domain photos,
straightens each one and stretches it to constant width, so that the mesh's own taper cuts the outline and no texel is
transparent. It writes four opaque maps into assets/leaves/: <name>_albedo.png, _normal.png, _roughness.png and
_translucency.png (white = light passes).

Atlas: `columns` side by side, `column` texels wide, each holding ONE leaf in its own coordinates: across the column =
across the leaf from margin to margin, the image's bottom row = the leaf's base, its top row = the tip. The leaf fills the
column but for a gutter of `gutter` texels a side, which repeats its edge texels so that filtering never mixes neighbours:
its margins are at u = (column * i + gutter) / width and (column * (i + 1) - gutter) / width.

The recipe names the photos (each with its licence and page) and, for every column, the parts it is made of:
  line    the leaf's centre line in the photo, from base to tip: [x, y, half width] in photo pixels; a fourth number pins
          that point to a place t along the part (0 = its base end, 1 = its tip end)
  t       the stretch of the column this part fills (0 = the leaf's base, 1 = its tip). Parts overlap a little: where one
          photo does not show a whole leaf, the next part takes over along a line torn along the fibres
  cover   [from, to, copy_from]: a stretch (in the part's own t) hidden by a leaf that crosses it, filled from another
          stretch of the same leaf
  flip    turned over left to right, so that one leaf used twice does not look the same twice
  inset   how far inside the found margins the leaf is cut (a share of its width; two numbers: left, right), to leave out a
          neighbour that lies against it; `edges: false` keeps to the picked margins where a neighbour covers the real one
  colour  this part's mean colour, if it is not the column's (a rusty end on a pale leaf). `tissue` names the brightness
          range (two percentiles) that colour is measured on: on a sooty leaf the clean skin, not the soot
  light   for a photo that needs it, other numbers than its kind's: how wide the measured light is (`along`, `across`), how
          much of it is taken out (`strength`, `chroma`, `profile`), the darkest and brightest its tissue may be (`floor`,
          `ceiling`), how much of each texel's own hue stays (`hue`)
And for every column its `kind` (living, straw, grey: the numbers under `kinds`; or any other name, for parts of a flower
stalk: petals, buds, pods, bark of the stalk, which take the photo's surface and none of a leaf's margins), its mean `colour` (sRGB, measured in several
photos and freed of their casts), and where its dry `tip` begins. A living kind's margin: `margin_mm` (the pale line is whole
to the first number of millimetres from the edge, gone at the second), `teeth: false` for leaves without them, `line`
({colour, mm: [from, to]}) for a dark line beside the pale one.
With "orm": true the last two maps are written as one, <name>_orm.png: red 1, green roughness, blue translucency.
Steps:
1. Straighten: the margins are found again beside the picked ones, as the strongest smooth edge, so the picks need not be
   exact; the strip between them is resampled to constant width.
2. Light: `gain` undoes the photo's colour cast. The broad shading along and across the leaf, the lit and the shaded half
   of its channel and the light's drift in colour are divided out; margins, fibres, specks, scars and burnt tips stay,
   because the blur that measures the light leaves out whatever stands out from it.
3. Colour: each part's living (or dead) tissue is brought to the column's measured mean colour, its dry tip to its own.
4. Detail: the leaves in the photos are 15 to 90 pixels wide, a column is 128. What the photo cannot hold is added at the
   leaf's true size: the fine lengthwise fibres and ribs, the margin's pale line and its teeth, splits in dead leaves; and
   the soft edges of stains are frayed along the fibres, as real stains spread.
5. Relief: a height in millimetres is authored at the leaf's true proportions (a shallow channel with raised margins and
   fine ribs; dead leaves rolled at the margins, creased and split; the photo's own cracks and scars) and gives the
   tangent-space normal map (x across, y toward the tip, green up). Roughness and translucency follow the same tissue.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse, json, os, urllib.request
import numpy as np
import cv2
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)
SS = 2                    # everything is built at twice the size and averaged down, so that fine fibres stay clean


def srgb_to_lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0.04045) + 0.055) / 1.055) ** 2.4).astype(np.float32)


def lin_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0.0031308) ** (1 / 2.4) - 0.055).astype(np.float32)


def colour(rgb):
    """An sRGB triple of the recipe as linear light."""
    return srgb_to_lin(np.array(rgb, np.float32) / 255)


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def fetch(src):
    d = os.path.join(ROOT, 'assets', 'leaves', 'sources')
    os.makedirs(d, exist_ok=True)
    path = os.path.join(d, src['file'])
    if not os.path.exists(path):
        req = urllib.request.Request(src['url'], headers={'User-Agent': 'texture-photo-fetch/1.0'})
        with urllib.request.urlopen(req, timeout=120) as r, open(path, 'wb') as f:
            f.write(r.read())
    return path


def blur(a, across, along):
    """Gaussian blur, `across` texels across the leaf and `along` texels along it. A wide one is done on a smaller copy:
    the same picture in a fraction of the time."""
    h, w = a.shape[:2]
    fx, fy = max(1, int(across / 4)), max(1, int(along / 4))
    small = cv2.resize(a, (max(w // fx, 1), max(h // fy, 1)), interpolation=cv2.INTER_AREA) if fx * fy > 1 else a
    small = cv2.GaussianBlur(small, (0, 0), sigmaX=max(across * small.shape[1] / w, 1e-3), sigmaY=max(along * small.shape[0] / h, 1e-3), borderType=cv2.BORDER_REFLECT)
    return cv2.resize(small, (w, h), interpolation=cv2.INTER_LINEAR) if fx * fy > 1 else small


# ---------------------------------------------------------------------------------------------- cutting a leaf out

def centre_line(points, n):
    """The picked points as a smooth line of n samples from base to tip: Catmull-Rom through them, even in arc length
    between the points that carry a t of their own (the first and the last always do)."""
    P = np.array([p[:3] for p in points], np.float64)
    pins = [(i, p[3]) for i, p in enumerate(points) if len(p) > 3]
    if not pins or pins[0][0] != 0:
        pins.insert(0, (0, 0.0))
    if pins[-1][0] != len(points) - 1:
        pins.append((len(points) - 1, 1.0))
    ext = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    dense, seg = [], 40
    u = np.linspace(0, 1, seg, endpoint=False)[:, None]
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1:i + 3]
        dense.append(0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3))
    dense = np.vstack(dense + [P[-1:]])
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(dense[:, :2], axis=0).T))]
    want = np.interp(np.linspace(0, 1, n), [t for _, t in pins], s[[i * seg for i, _ in pins]])
    return np.stack([np.interp(want, s, dense[:, k]) for k in range(3)], 1)


def min_path(cost, stiff):
    """The cheapest path down `cost` (rows x places), moving at most one place a row, each move costing `stiff`."""
    h, w = cost.shape
    acc, back = cost.astype(np.float64).copy(), np.zeros((h, w), np.int8)
    for y in range(1, h):
        p = acc[y - 1]
        three = np.stack([np.r_[np.inf, p[:-1]] + stiff, p, np.r_[p[1:], np.inf] + stiff])
        k = three.argmin(0)
        back[y] = k - 1
        acc[y] += three[k, np.arange(w)]
    path = np.zeros(h, np.int32)
    path[-1] = int(np.argmin(acc[-1]))
    for y in range(h - 1, 0, -1):
        path[y - 1] = path[y] + back[y, path[y]]
    return path


def straighten(photo, part, rows, cols):
    """One picked piece of a leaf, straightened to `rows` x `cols`: row 0 is its tip end, its margins are the sides.
    `inset` steps inside the found margins (a share of the width), clear of the teeth and of what lies behind the leaf.
    Also returns where the left margin, the middle and the right margin lie in the photo, and how many photo pixels the
    leaf is wide and the piece long."""
    line = centre_line(part['line'], rows)[::-1]              # from the tip down, as the image runs
    c, hw = line[:, :2], line[:, 2]
    even = cv2.GaussianBlur(c.astype(np.float32), (1, 0), sigmaX=1e-3, sigmaY=max(rows * 0.01, 1), borderType=cv2.BORDER_REPLICATE)
    d = -np.gradient(even, axis=0)                            # toward the tip
    d /= np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-6)[:, None]
    right = np.stack([-d[:, 1], d[:, 0]], 1)
    u = np.linspace(-1.5, 1.5, 301)

    def places(offset):                                       # photo coordinates of offsets given in half widths
        return ((c[:, :1] + right[:, :1] * hw[:, None] * offset).astype(np.float32),
                (c[:, 1:] + right[:, 1:] * hw[:, None] * offset).astype(np.float32))

    L, R = -np.ones(rows, np.float32), np.ones(rows, np.float32)
    if part.get('edges', True):
        X, Y = places(u[None])
        look = blur(lin_to_srgb(cv2.remap(photo, X, Y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)), 1.5, rows * 0.006)
        g = np.abs(np.gradient(look, axis=1)).sum(2)
        g /= np.percentile(g, 98) + 1e-6
        slack = part.get('slack', 0.22)
        for side in (-1, 1):
            m = np.abs(u - side) <= slack
            cost = 1 - np.clip(g[:, m], 0, 1.5) + 0.35 * (np.abs(u[m] - side) / slack)[None] ** 2
            e = u[m][min_path(cost, 0.12)].astype(np.float32)
            e = cv2.GaussianBlur(e[:, None], (1, 0), sigmaX=1e-3, sigmaY=max(rows * 0.014, 1), borderType=cv2.BORDER_REPLICATE)[:, 0]
            if side < 0:
                L = e
            else:
                R = e
    ins = part.get('inset', 0.03)
    a, b = (ins, ins) if np.isscalar(ins) else ins
    v = ((np.arange(cols) + 0.5) / cols)[None]
    W = (R - L)[:, None]
    X, Y = places((L[:, None] + W * a) * (1 - v) + (R[:, None] - W * b) * v)
    out = np.maximum(cv2.remap(photo, X, Y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), 0)
    marks = [np.stack([X[:, k], Y[:, k]], 1) for k in (0, cols // 2, cols - 1)]
    size = float(np.percentile((R - L) * hw, 80)), float(np.hypot(*np.diff(c, axis=0).T).sum())
    return out, marks, size


# --------------------------------------------------------------------------------------------- light, joins, colour

def broad_light(logy, along, across, keep):
    """The broad light over a strip: a wide weighted blur of its log brightness that leaves out whatever stands out from
    it (scars, specks, cracks), so that those keep their own darkness when the light is divided out."""
    w = keep.astype(np.float32)
    for _ in range(3):
        b = blur(logy * w, across, along) / np.maximum(blur(w, across, along), 1e-4)
        w = keep * np.exp(-((logy - b) / 0.22) ** 2)
    return b, w


def flatten(strip, tip_row, along, across, strength, chroma, profile):
    """Takes the photo's light out of a straightened strip: the broad shading along and across the leaf, what is left of
    the mean brightness across it (the lit and the shaded half of its channel), and the drift in the light's colour. The
    dry tip (the rows above `tip_row`) and the rest are measured apart, or the pale tip would count as light."""
    rows, cols = strip.shape[:2]
    y = np.maximum(strip @ LUM, 1e-4)
    logy = np.log(y)
    share = strip / y[:, :, None]
    body = np.ones((rows, cols), np.float32)
    body[:tip_row] = 0
    out = strip.copy()
    for keep in (body, 1 - body):
        if keep.sum() < cols * 8:
            continue
        b, w = broad_light(logy, along * rows, across * cols, keep)
        mid = float((b * w).sum() / max(w.sum(), 1e-3))
        g = np.clip(np.exp(-strength * (b - mid)), 0.3, 3.5)
        rest = logy + np.log(g)
        w = keep * np.exp(-((rest - mid) / 0.25) ** 2)
        prof = (rest * w).sum(0) / np.maximum(w.sum(0), 1)
        prof = cv2.GaussianBlur(prof[None].astype(np.float32), (0, 0), cols * 0.02, borderType=cv2.BORDER_REPLICATE)[0]
        g = g * np.exp(-profile * (prof - np.median(prof)))[None]
        near = np.maximum(blur(w, across * cols, along * rows), 1e-4)
        c = np.stack([blur(share[:, :, k] * w, across * cols, along * rows) / near for k in range(3)], 2)
        mean = (share * w[:, :, None]).sum((0, 1)) / max(w.sum(), 1)
        tone = np.clip(mean / np.maximum(c, 1e-3), 0.5, 2.0) ** chroma
        k = blur(keep, 0.5, 0.006 * rows)[:, :, None]
        out = out * (1 - k) + strip * g[:, :, None] * tone * k
    return out


def noise(rng, rows, cols, across, along):
    """Unit gaussian noise, smooth over `across` texels across the leaf and `along` texels along it."""
    f = max(1, int(along / 6))
    small = blur(rng.standard_normal((rows // f + 28, cols + 48)).astype(np.float32), across, along / f)[12:-12, 24:-24]
    n = cv2.resize(small, (cols, int(small.shape[0] * f)), interpolation=cv2.INTER_CUBIC)[:rows] if f > 1 else small[:rows]
    return (n - n.mean()) / (n.std() + 1e-6)


def torn(rng, rows, cols, at, reach):
    """A mask, 1 above row `at` (toward the tip) and 0 below, its edge torn along the fibres by about `reach` rows."""
    e = 0.7 * noise(rng, 8, cols, cols * 0.012, 1)[0] + 0.6 * noise(rng, 8, cols, cols * 0.06, 1)[0]
    edge = at + reach * np.clip(e, -2, 2) * 0.6
    return np.clip((edge[None] - np.arange(rows)[:, None]) / max(reach * 0.12, 1.5) + 0.5, 0, 1).astype(np.float32)


def cover(strip, ranges, rng):
    """Fills the stretches a crossing leaf hides, each from another stretch of the same leaf."""
    n, cols = strip.shape[:2]
    for a, b, src in ranges:
        r0, r1 = int((1 - b) * n), int((1 - a) * n)
        shift = int(round((src - a) * n))                     # copied from `shift` rows nearer the tip
        new = strip[np.clip(np.arange(n) - shift, 0, n - 1)]
        # its tone is led from what lies above the stretch to what lies below it, so that neither end shows
        def tone(at):
            here = slice(max(at - n // 60, 0), min(at + n // 60, n))
            return np.clip(np.median(strip[here], (0, 1)) / np.maximum(np.median(new[here], (0, 1)), 1e-4), 0.4, 2.5)
        up, low = tone(max(r0 - n // 50, 0)), tone(min(r1 + n // 50, n - 1))
        u = np.clip((np.arange(n) - r0) / max(r1 - r0, 1), 0, 1)[:, None]
        new = new * (up ** (1 - u) * low ** u)[:, None]
        m = blur(torn(rng, n, cols, r1, n * 0.008) * (1 - torn(rng, n, cols, r0, n * 0.008)), 0.8, n * 0.006)[:, :, None]
        strip = strip * (1 - m) + new * m
    return strip


def set_colour(strip, tip_row, want, tip_want, tissue=None):
    """Brings the tissue below `tip_row` to the mean colour `want`, and the dry tip above it to `tip_want`, which is the
    colour of its pale part (the tip's dark band must not pull the mean about). The tissue is what lies near the median
    brightness, or, on a leaf half black with soot, the share named by `tissue` (two percentiles)."""
    y = strip @ LUM
    body = tip = None
    if tip_row < len(strip) - 8:
        yb = y[tip_row:]
        ok = np.abs(np.log(np.maximum(yb, 1e-4) / max(np.median(yb), 1e-4))) < 0.5
        if tissue:
            ok = (yb >= np.percentile(yb, tissue[0])) & (yb <= np.percentile(yb, tissue[1]))
        body = want / np.maximum(strip[tip_row:][ok].mean(0), 1e-5)
    if tip_row > 8:
        yt = y[:tip_row]
        pale = (yt > np.percentile(yt, 65)) & (yt < np.percentile(yt, 97))
        tip = tip_want / np.maximum(strip[:tip_row][pale].mean(0), 1e-5)
    if body is None or tip is None:
        return strip * (tip if body is None else body)
    k = smooth(-0.008, 0.008, (tip_row - np.arange(len(strip))) / len(strip))[:, None, None]
    return strip * (body * (1 - k) + tip * k)


def calm(strip, floor, ceiling):
    """Keeps a photo's blackest gaps and its burnt-out patches within what the tissue itself can be: between `floor` and
    `ceiling` times the strip's usual brightness, bending softly toward them."""
    y = np.maximum(strip @ LUM, 1e-5)
    m = float(np.percentile(y, 60))
    v = np.sqrt(y ** 2 + (floor * m) ** 2)
    v = v / (1 + (v / (ceiling * m)) ** 4) ** 0.25
    tissue = strip.reshape(-1, 3).mean(0)
    return strip * np.minimum(v / y, 1)[:, :, None] + (tissue / max(float(tissue @ LUM), 1e-5)) * np.maximum(v - y, 0)[:, :, None]


def dry_colour(rgb, amount, least_red, most_blue):
    """Dead tissue has no blue or green of its own (only the sky's light on it has, or a highlight the photo burnt out):
    red at least `least_red` times green, blue at most `most_blue` times green."""
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    y = np.maximum(rgb @ LUM, 1e-5)
    out = np.stack([r + np.maximum(least_red * g - r, 0) * amount, g, b - np.maximum(b - most_blue * g, 0) * amount], 2)
    return out * (y / np.maximum(out @ LUM, 1e-5))[:, :, None]


def assemble(c, K, photo, rows, cols, rng):
    """A column's parts, each straightened, freed of its light and brought to the column's colour, joined base to tip."""
    out, top = None, 0
    tip = int(round((1 - c.get('tip', K.get('tip', 1.0))) * rows))
    tip_want = colour(c.get('tip_colour', K.get('tip_colour', c['colour'])))
    for part in c['parts']:
        a, b = part.get('t', [0, 1])
        r0, r1 = int(round((1 - b) * rows)), int(round((1 - a) * rows))
        n = r1 - r0
        s, _, (wide, long) = straighten(photo(part['photo']), part, n, cols)
        if part.get('flip'):
            s = s[:, ::-1].copy()
        if part.get('cover'):
            s = cover(s, part['cover'], rng)
        L = {**K.get('light', {}), **c.get('light', {}), **part.get('light', {})}
        t0 = int(np.clip(tip - r0, 0, n))
        s = flatten(s, t0, L.get('along', 0.06) * rows / n, L.get('across', 0.2), L.get('strength', 0.9), L.get('chroma', 0.75), L.get('profile', 0.85))
        s = set_colour(s, t0, colour(part.get('colour', c['colour'])), tip_want, part.get('tissue'))
        if 'hue' in L:                                        # how much of each texel's own hue stays (1 = all)
            y = np.maximum(s @ LUM, 1e-5)[:, :, None]
            mean = s.reshape(-1, 3).mean(0)
            s = s * L['hue'] + y * (mean / max(float(mean @ LUM), 1e-5)) * (1 - L['hue'])
        # the photo's pixels are larger than the texels: win back the crispness the enlarging lost, no more than it lost
        bx, by = cols / max(wide, 1), n / max(long, 1)
        if bx > 1.5:
            s = np.clip(s + L.get('crisp', 0.9) * (s - blur(s, 0.6 * bx, 0.6 * by)), s * 0.4, s * 2.0)
        s = calm(s, L.get('floor', 0.15), L.get('ceiling', 2.6))
        full = np.concatenate([np.repeat(s[:1], r0, 0), s, np.repeat(s[-1:], rows - r1, 0)])
        if out is None:
            out = full
        else:
            at, lap = (r1 + top) // 2, max(r1 - top, 16)
            a0, a1 = max(at - lap // 2, 0), min(at + lap // 2, rows)
            ratio = np.clip(np.median(out[a0:a1], (0, 1)) / np.maximum(np.median(full[a0:a1], (0, 1)), 1e-4), 0.4, 2.5)
            near = np.exp(-(np.abs(np.arange(rows) - at) / (0.05 * rows)))[:, None, None] * 0.5
            out, full = out * ratio ** -near, full * ratio ** near
            m = torn(rng, rows, cols, at, min(lap * 0.35, 0.02 * rows))
            m = blur(m, 0.6, 0.12 * lap)[:, :, None]
            out = out * (1 - m) + full * m
        top = r0
    return out


# ---------------------------------------------------------------------------------------------- what the photo lacks

def fray(img, rng, reach, px, py):
    """Moves every fibre's texels a little along the leaf (`reach` millimetres), so that stains and torn edges end in
    fibres rather than in the photo's blur. No more than a little: the photo's own shapes carry the leaf."""
    rows, cols = img.shape[:2]
    dy = reach * py * (0.8 * noise(rng, rows, cols, 0.10 * px, 5 * py) + 0.6 * noise(rng, rows, cols, 0.35 * px, 9 * py))
    dx = 0.05 * px * noise(rng, rows, cols, 0.2 * px, 2.5 * py)
    Y, X = np.mgrid[0:rows, 0:cols].astype(np.float32)
    return cv2.remap(img, X + dx.astype(np.float32), Y + dy.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def splits(rng, rows, cols, count, length, width):
    """Cracks along the fibres: how deep each texel lies in one (0..1). `length` (shares of the leaf), `width` texels."""
    m = np.zeros((rows, cols), np.float32)
    x = np.arange(cols)[None]
    for _ in range(count):
        n = int(rows * rng.uniform(*length))
        r0 = int(rng.uniform(-0.1, 1.0) * (rows - n * 0.5))
        a, b = max(r0, 0), min(r0 + n, rows)
        if b - a < 12:
            continue
        u = (np.arange(a, b) - r0) / n
        drift = cv2.GaussianBlur(rng.standard_normal((b - a, 1)).astype(np.float32), (1, 0), sigmaX=1e-3, sigmaY=n * 0.06)[:, 0]
        xc = rng.uniform(0.04, 0.96) * cols + drift / (drift.std() + 1e-6) * rng.uniform(1.0, 4.0)
        w = width * rng.uniform(0.5, 1.4) * np.sqrt(np.clip(np.sin(np.pi * u), 0, 1)) + 0.05
        k = np.clip(1.4 - np.abs(x - xc[:, None]) / w[:, None], 0, 1) * rng.uniform(0.5, 1.0)
        m[a:b] = np.maximum(m[a:b], k)
    return m


def blade(c, K, photo, rows, cols, mm, long_mm, seed):
    """One column: linear albedo, normal, roughness and translucency, all rows x cols (row 0 = the tip)."""
    rng = np.random.default_rng(seed)
    kind = c['kind']
    a = assemble(c, K, photo, rows, cols, rng)
    t = (1 - (np.arange(rows) + 0.5) / rows)[:, None]                  # 0 at the base, 1 at the tip
    x = ((np.arange(cols) + 0.5) / cols)[None]
    e = np.minimum(x, 1 - x) * mm                                       # millimetres from the nearer margin
    px, py = cols / mm, rows / long_mm                                  # texels per millimetre, across and along
    tip = c.get('tip', K.get('tip', 1.0))
    D = {**K['detail'], **c.get('detail', {})}
    a = fray(a, rng, D['fray'], px, py)
    y0 = np.maximum(a @ LUM, 1e-4)
    seen = np.log(y0) - blur(np.log(y0), 0.9 * px, 9 * py)              # the photo's own detail, light over dark

    fibre = noise(rng, rows, cols, 0.05 * px, 25 * py)
    strand = noise(rng, rows, cols, 0.13 * px, 45 * py)
    rib = noise(rng, rows, cols, 0.30 * px, 70 * py)
    grain = noise(rng, rows, cols, 0.05 * px, 0.35 * py)
    f, s, r, g = D['albedo']
    a = a * np.exp(f * fibre + s * strand + r * rib + g * grain)[:, :, None]
    crack = splits(rng, rows, cols, D.get('splits', 0), D.get('split_length', [0.06, 0.3]), D.get('split_width', 0.07) * px) if D.get('splits') else np.zeros((rows, cols), np.float32)
    a = a * (1 - D.get('split_dark', 0.6) * crack)[:, :, None]

    dry = smooth(tip - 0.006, tip + 0.006, t + 0.004 * noise(rng, 8, cols, 0.4 * px, 1)[:1]) if tip < 1 else np.zeros((rows, 1), np.float32)
    a = dry_colour(a, dry if kind == 'living' else 0.9, *c.get('dry', K.get('dry', [1.02, 0.92])))
    if kind == 'living':
        # the lowest tenth, where the leaf clasps the stem, never saw the sun: almost white-green
        w = (1 - smooth(0.0, c.get('base_to', 0.17), t + 0.006 * noise(rng, 8, cols, 0.8 * px, 1)[:1])) * c.get('base', 0.7)
        lum = (a @ LUM)[:, :, None]
        base = colour(K['base_colour'])
        near = blur(a @ LUM, 1.5 * px, 12 * py)[:, :, None]
        a = a * (1 - w[:, :, None]) + base * (lum / np.maximum(near, 1e-4)) ** 0.8 * w[:, :, None]
        # the margin: a pale yellow line about half a millimetre wide, set with fine teeth a good millimetre apart
        if K.get('line'):                                     # (many yuccas: a thin red-brown line inside the pale one)
            l0, l1 = K['line']['mm']
            k = smooth(l0 * 0.8, l0, e + 0.06 * strand) * (1 - smooth(l1, l1 * 1.25, e + 0.06 * strand)) * (1 - dry) * smooth(0.02, 0.12, t) * K['line'].get('share', 0.8)
            a = a * (1 - k[:, :, None]) + colour(K['line']['colour']) * np.exp(0.12 * strand)[:, :, None] * k[:, :, None]
        m0, m1 = c.get('margin_mm', K.get('margin_mm', [0.22, 0.75]))
        m = (1 - smooth(m0, m1, e + 0.05 * strand)) * (1 - dry) * (0.45 + 0.55 * smooth(0.04, 0.16, t)) * c.get('margin', K.get('margin', 0.7))
        edge = colour(c.get('margin_colour', K['margin_colour'])) * np.exp(0.10 * strand + 0.06 * grain)[:, :, None]
        a = a * (1 - m[:, :, None]) + edge * m[:, :, None]
        for side in (0, 1) if K.get('teeth', True) else ():
            gaps, at = np.zeros(rows, np.float32), 0.0
            while at < rows:
                n = rng.uniform(0.75, 1.9) * py
                k = np.arange(int(at), min(int(at + n) + 1, rows))
                gaps[k] = np.clip(np.sin(np.pi * np.clip((k - at) / n, 0, 1)) * 1.6 - 0.5, 0, 1) * rng.uniform(0.25, 1.0)
                at += n
            es = (x if side == 0 else 1 - x) * mm
            on = smooth(0.12, 0.22, t) * (1 - smooth(tip - 0.03, tip - 0.01, t))
            a = a * (1 - 0.55 * gaps[:, None] * (1 - smooth(0.05, 0.26, es)) * on)[:, :, None]

    # ------------------------------------------------------------------------------------------------- the relief (mm)
    v = 2 * x - 1
    R = {**K['relief'], **c.get('relief', {})}
    h = R['channel'] * v ** 2 + np.zeros((rows, cols), np.float32)
    h += R['margin'] * np.exp(-(np.maximum(e - R.get('margin_at', 0.3), 0) / R['margin_width']) ** 2)
    if R.get('creases'):
        for _ in range(R['creases']):
            xc = rng.uniform(0.15, 0.85) + 0.03 * noise(rng, rows, 8, 3, rows * 0.12)[:, :1]
            h -= R['crease_depth'] * rng.uniform(0.5, 1.0) * np.exp(-((x - xc) * mm / rng.uniform(0.35, 0.8)) ** 2) * (0.6 + 0.4 * noise(rng, rows, 8, 3, rows * 0.1)[:, :1])
    h += R['fibre'] * fibre + R['strand'] * strand + R['rib'] * rib + R['grain'] * grain
    h += R['uneven'] * noise(rng, rows, cols, 1.2 * px, 6 * py)
    h -= R.get('split', 0) * crack
    h += R['seen'] * np.clip(blur(seen, 0.03 * px, 0.06 * py), -1.2, 0.8)
    dhx = np.gradient(h, axis=1) * px
    dhy = -np.gradient(h, axis=0) * py                                  # rows run from the tip down
    n = np.stack([-dhx, -dhy, np.ones_like(h)], 2)
    n /= np.linalg.norm(n, axis=2, keepdims=True)

    # -------------------------------------------------------------------------------------- roughness and translucency
    dark = np.clip(-seen, 0, 1)
    Q = {**K['rough'], **c.get('rough', {})}
    rough = Q['tissue'] + Q.get('fibre', 0.015) * (strand + fibre) + Q.get('dark', 0.1) * dark + 0.012 * grain
    T = {**K['light_through'], **c.get('light_through', {})}
    through = T['middle'] + (T['margin'] - T['middle']) * (1 - smooth(0.15, T.get('margin_mm', 2.4), e))
    through = through * np.exp(0.10 * strand + 0.06 * fibre) * (1 - 0.6 * dark)
    if kind == 'living':
        rough = rough + (Q['margin'] - Q['tissue']) * (1 - smooth(0.25, 0.8, e))
        through = through * (0.55 + 0.45 * smooth(0.03, 0.2, t))
    if tip < 1:
        rough = rough * (1 - dry) + (Q.get('tip', 0.82) + 0.05 * strand) * dry
        pale = smooth(0.06, 0.3, a @ LUM)
        through = through * (1 - dry) + (0.04 + 0.26 * pale) * dry
    rough = rough + 0.25 * crack * (0.97 - rough)
    return a, n, np.clip(rough, 0.05, 1), np.clip(through, 0, 1)


# ------------------------------------------------------------------------------------------------------------- packing

def down(a):
    r, c = a.shape[:2]
    return a.reshape(r // SS, SS, c // SS, SS, -1).mean((1, 3))


def pack(cells, column, gutter):
    """Columns side by side, each with its edge texels repeated into the gutters."""
    out = []
    for a in cells:
        out += [np.repeat(a[:, :1], gutter, 1), a, np.repeat(a[:, -1:], gutter, 1)]
    return np.concatenate(out, 1)


def save(path, a):
    q = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(q[:, :, 0] if q.ndim == 3 and q.shape[2] == 1 else q).save(path, optimize=True)
    print(f'  {os.path.basename(path)}  {q.shape[1]}x{q.shape[0]}  {os.path.getsize(path) / 1e6:.2f} MB')


def build(recipe, only=None):
    A = recipe['atlas']
    rows, cols = A['height'] * SS, (A['column'] - 2 * A['gutter']) * SS
    held = {}

    def photo(name):
        if name not in held:
            p = recipe['photos'][name]
            held[name] = srgb_to_lin(np.asarray(Image.open(fetch(p)).convert('RGB'), np.float32) / 255) * np.array(p.get('gain', [1, 1, 1]), np.float32)
        return held[name]

    cells = []
    for i, c in enumerate(recipe['columns']):
        if only is not None and i not in only:
            continue
        a, n, r, t = blade(c, recipe['kinds'][c['kind']], photo, rows, cols, A['width_mm'], A['length_mm'], c.get('seed', 100 + i))
        a, n, r, t = down(np.clip(a, 0, 1)), down(n), down(r), down(t)
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        body = a[int(A['height'] * (1 - c.get('tip', 0.9))):int(A['height'] * 0.85)].reshape(-1, 3).mean(0)
        print(f"  {i:2d} {c['kind']:7s} mean sRGB {tuple(int(v) for v in (lin_to_srgb(body) * 255).round())}  luminance {float(body @ LUM):.3f}  {c.get('note', '')}")
        cells.append((a, n, r, t))
    return cells


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('recipe')
    ap.add_argument('--sheet', help='also save the columns, unrolled at their true proportions, as one picture')
    ap.add_argument('--only', help='build only these columns, for a look (writes no maps)')
    ap.add_argument('--out', default=os.path.join(ROOT, 'assets', 'leaves'), help='the folder the maps go to')
    o = ap.parse_args()
    recipe = json.load(open(o.recipe, encoding='utf-8'))
    only = [int(v) for v in o.only.split(',')] if o.only else None
    cells = build(recipe, only)
    A = recipe['atlas']
    maps = [pack([c[k] for c in cells], A['column'], A['gutter']) for k in range(4)]
    if only is None:
        stem = os.path.join(o.out, recipe['name'])
        save(stem + '_albedo.png', lin_to_srgb(maps[0]))
        save(stem + '_normal.png', maps[1] * 0.5 + 0.5)
        if recipe.get('orm'):
            save(stem + '_orm.png', np.concatenate([np.ones_like(maps[2]), maps[2], maps[3]], 2))
        else:
            save(stem + '_roughness.png', maps[2])
            save(stem + '_translucency.png', maps[3])
    if o.sheet:
        rows = [lin_to_srgb(maps[0]), maps[1] * 0.5 + 0.5, np.repeat(maps[2], 3, 2), np.repeat(maps[3], 3, 2)]
        Image.fromarray((np.concatenate(rows, 1 if only and len(only) < 5 else 0) * 255).astype(np.uint8)).save(o.sheet, quality=93)


if __name__ == '__main__':
    main()
