"""A seamless tile sewn together from the clean patches of several photographs, with its relief and roughness.

    python scripts/texture/tile_from_patches.py scripts/texture/recipes/<tile>.json [--size 512] [--out folder] [--look folder]

Needs Python 3 with opencv-python, numpy and pillow. For a surface that no photograph shows clean in one piece: the skin
of a big cactus lies in strips a few centimetres wide between rows of spines, its cork in patches. The recipe names CC0 or
public-domain photographs (downloaded once into assets/leaves/sources/, which git ignores), what a centimetre measures in
each, and where the surface is seen. It writes assets/bark/<name>_albedo.png, _normal.png and _roughness.png (and
_height.png where the recipe asks for it). `--size` makes a small one to try, `--look` saves the steps to look at. A tile of
2048 texels from eight photographs takes about a quarter of an hour, one of 512 about four minutes. The same recipe gives
the same files.

1. Clean patches. Every photograph is brought to the tile's scale. Its surface is what has the surface's own tint (from the
   recipe's `sample` box, followed as the light's tint drifts over the picture); spines, their felt, wounds and scars have
   another, and dark lines are left out too. Specks and small scars surrounded by clean surface stay in.
2. Light. A straight-line fit under a moving window, which sees clean surface only, is divided out of the brightness, and a
   wider one out of the tint. What is left between a millimetre and that window is bloom (it turns the surface paler and
   bluer together) or the light on soft folds (it does not): with `bloom` the first stays in the colour, the second goes
   into the relief.
3. Sewing. The tile starts empty and closes on itself both ways. Upright oval patches are laid over its largest bare place
   until none is left. Each draws its photograph (by its area and `most`), then takes the best of many places in it, turned
   over or upside down where the surface allows it, and is cut along the closed line round it on which it differs least
   from what lies there already: the minimum-error cut of image quilting (Efros & Freeman 2001), found in polar
   coordinates. Then the most visible seams are sewn over again where a better patch is found. Nothing is mirrored at the
   edges and nothing is cross-faded: only brightness and tint broader than a few millimetres run into each other across a
   seam. A part already seen in the tile counts as worse, copies of it keep `apart_cm` apart, none is seen more than `most`
   times while anything else fits (a soft photograph can be given a lower `most` of its own), and what the eye would know
   again (`once`) is seen a single time.
4. Calm. Marks that stand out far more than the rest are held back (`calm`), so that no smudge gives the repeat away. Then
   the recipe's scars, each used once, are laid on top at random, none near another.
5. Colour. The tile carries only differences from the surface's mean; the recipe's `colour` (sRGB) says what that mean is,
   and its `colour_note` why.
6. Relief, in millimetres at the tile's true size, and the roughness that goes with it. `relief.kind` is `skin` (specks and
   scars stand up, fine lines run across, the soft folds of step 2) or `cork` (bulges, cups and rims from the light of the
   sky on them, cracks and hollows from their darkness). The cork's colour is then freed of the light on that relief; how
   much of the light's direction still shows in it is measured at the cracks as in bark_relief.py and printed: below about
   0.15 it is lost in chance.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse, json, os, sys, time
import numpy as np
import cv2
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bark_relief import LUM, blur, lin_to_srgb, light_shows, normal_map, relit, slopes, smooth, srgb_to_lin
from leaf_blades_from_photos import fetch

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ANGLES, STEPS = 360, 96                  # how finely a patch's rim is looked at: rays round it, places along each


# ------------------------------------------------------------------------------------------------ clean patches

def soft(a, s):
    return cv2.GaussianBlur(a, (0, 0), s, borderType=cv2.BORDER_REFLECT)


def mean_under(a, w, s):
    """The mean of `a` under a Gaussian window of s pixels, weighted by w."""
    n = np.maximum(soft(w, s), 1e-3)
    return np.stack([soft(a[..., k] * w, s) / n for k in range(a.shape[2])], 2) if a.ndim == 3 else soft(a * w, s) / n


def line_under(a, w, s):
    """The straight line through `a` that fits best under a Gaussian window of s pixels round each pixel, weighted by w,
    read at that pixel: unlike a mean it follows a slope right to the edge of what is known. Done on a smaller copy."""
    f = max(1, int(s / 6))
    H, W = w.shape
    h, l = max(1, H // f), max(1, W // f)
    small = lambda v: cv2.resize(v, (l, h), interpolation=cv2.INTER_AREA).astype(np.float64)
    a = a[..., None] if a.ndim == 2 else a
    w1, s1 = small(w.astype(np.float32)), s / f
    x, y = np.meshgrid((np.arange(l) - l / 2) / s1, (np.arange(h) - h / 2) / s1)
    m = lambda v: soft(v, s1)
    m0, mx, my = m(w1) + 1e-9, m(w1 * x), m(w1 * y)
    sx, sy = mx - x * m0, my - y * m0
    xx, yy = m(w1 * x * x) - 2 * x * mx + x * x * m0 + 0.02 * m0, m(w1 * y * y) - 2 * y * my + y * y * m0 + 0.02 * m0
    xy = m(w1 * x * y) - x * my - y * mx + x * y * m0
    c1, c2, c3 = xx * yy - xy ** 2, sy * xy - sx * yy, sx * xy - sy * xx
    det = m0 * c1 + sx * c2 + sy * c3
    out = []
    for k in range(a.shape[2]):
        v = small(a[..., k] * w)
        t = m(v)
        out.append(cv2.resize(((c1 * t + c2 * (m(v * x) - x * t) + c3 * (m(v * y) - y * t)) / det).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC))
    return out[0] if len(out) == 1 else np.stack(out, 2)


def parts(mask, holes=0, least=0):
    """`mask` with its holes smaller than `holes` pixels filled, then without parts smaller than `least`."""
    if holes:
        _, lab, st, _ = cv2.connectedComponentsWithStats((~mask).astype(np.uint8), connectivity=4)
        few = st[:, cv2.CC_STAT_AREA] < holes
        few[0] = False
        mask = mask | few[lab]
    if least:
        _, lab, st, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), connectivity=4)
        many = st[:, cv2.CC_STAT_AREA] >= least
        many[0] = False
        mask = many[lab]
    return mask


def strokes(mark, long, thin, grow):
    """The parts of `mark` longer than `long` pixels that cover less than `thin` of a square as wide as they are long, a
    little widened: hairs and the tips of spines inside holes that were filled. The rims and pits of specks are shorter."""
    _, lab, st, _ = cv2.connectedComponentsWithStats(mark.astype(np.uint8), connectivity=8)
    far = np.hypot(st[:, cv2.CC_STAT_WIDTH], st[:, cv2.CC_STAT_HEIGHT])
    far = (far > long) & (st[:, cv2.CC_STAT_AREA] < thin * far ** 2)
    far[0] = False
    return cv2.dilate(far[lab].astype(np.uint8), grow) > 0


def clean_patches(s, R, ppc, scars=()):
    """One photograph at the tile's scale (ppc pixels a centimetre): differences from the surface's mean, as logarithms
    (brightness, red to green, blue to green, the light on soft folds), where its surface is clean and may be taken, and
    where it is clean but for `scars` (x, y and radius of each) and others like them."""
    k = ppc / s['px_per_cm']
    im = srgb_to_lin(np.asarray(Image.open(fetch(s)).convert('RGB'), np.float32) / 255)
    im = np.maximum(cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC), 1e-4)
    H, W = im.shape[:2]
    y = im @ LUM
    tint = np.stack([np.log(im[..., 0] / im[..., 1]), np.log(im[..., 2] / im[..., 1])], 2)
    shape = lambda polygons, v: [cv2.fillPoly(area, [np.round(np.array(p, np.float64) * k).astype(np.int32)], v) for p in polygons]
    area = np.zeros((H, W), np.uint8)
    shape(s.get('use', [[[0, 0], [1e4, 0], [1e4, 1e4], [0, 1e4]]]), 1)
    shape(s.get('not', []), 0)
    x0, y0, x1, y1 = [int(v * k) for v in s['sample']]
    own, usual = np.median(tint[y0:y1, x0:x1].reshape(-1, 2), 0), float(np.median(y[y0:y1, x0:x1]))
    near = np.array(R.get('tint_near', [0.16, 0.30]), np.float32)
    lines = y / soft(y, 0.18 * ppc)
    lo, hi = R.get('bright_near', [0.3, 2.4])
    follow = own[None, None]
    for turn in range(3):                                            # the surface's tint as this photograph's light has it, place by place
        d = np.hypot(*np.moveaxis((tint - follow) / near / (1 if turn == 0 else 0.8), 2, 0))
        raw = (d < 1) & (lines > R.get('line', 0.88)) & (y > lo * usual) & (y < hi * usual)
        raw = cv2.morphologyEx(raw.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
        clean = parts(raw, (R.get('speck_cm', 0.32) * ppc) ** 2, (0.8 * ppc) ** 2)
        w = clean.astype(np.float32)
        follow = (soft(tint * w[..., None], 1.2 * ppc) + 0.02 * own) / (soft(w, 1.2 * ppc)[..., None] + 0.02)
    inner = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    shrink = lambda m: parts(cv2.erode(m.astype(np.uint8), inner) > 0, 0, (1.2 * ppc) ** 2)
    if R.get('hairs', True):
        clean &= ~strokes(lines < 0.80, 0.2 * ppc, 1, inner) & ~strokes(lines > 1.25, 0.2 * ppc, 0.22, inner)
    ok = shrink(clean & (area > 0))
    whole = raw.astype(np.uint8)
    for cx, cy, r in scars:
        cv2.circle(whole, (round(cx * k), round(cy * k)), round(r * ppc) + 3, 1, -1)
    whole = shrink(parts(whole > 0, (1.3 * ppc) ** 2, (0.8 * ppc) ** 2))
    plain = (clean & (np.abs(lines - 1) < R.get('plain', 0.07))).astype(np.float32)
    L = np.log(y)
    L = L - line_under(L, plain, s.get('light_cm', R['light_cm']) * ppc)
    tint = s.get('tint_share', 1) * (tint - line_under(tint, plain, s.get('tint_cm', R['tint_cm']) * ppc))
    fold = np.zeros_like(L)
    if R.get('bloom'):
        mid, mt = mean_under(L, plain, 0.12 * ppc), mean_under(tint, plain, 0.12 * ppc)
        bloom = R['bloom'] * mt[..., 1]
        fold = mid - bloom
        grain = L - mid
        gain = np.clip(R['grain'] / max(float(grain[plain > 0].std()), 1e-4), 0.6, 1.5)      # one camera's grain is another's blur
        speck = np.clip(np.abs(grain) / (3 * R['grain']), 0, 1)
        L = grain * (gain * (1 - speck) + R['specks'] * speck) + bloom + R['fold_left'] * fold
    return np.stack([L, tint[..., 0], tint[..., 1], fold], 2).astype(np.float32), ok, whole


# ------------------------------------------------------------------------------------------------------- sewing

def rims(E, reach, first, out):
    """The closed line of least error round each candidate patch. E: the error met on each ray (candidates x rays x places
    along it); a line stays under `reach` and beyond `first` on every ray, moves two places at most from ray to ray, and
    gains `out` for running along the outside. Returns the line and the error along it."""
    K, A, J = E.shape
    j = np.arange(J, dtype=np.float32)[None, None]
    cost = (np.where((j < reach[:, :, None]) & (j >= first), E, 1e6) - out * j / J).astype(np.float32).transpose(1, 0, 2)
    T = A + A // 3                                                    # once round and a third again, so that its ends meet
    best = np.full((T, K, J + 4), 1e9, np.float32)                    # two places of margin either side
    best[0, :, 2:-2] = cost[0]
    side, least = np.empty((K, J), np.float32), np.empty((K, J), np.float32)
    for i in range(1, T):
        p = best[i - 1]
        np.minimum(p[:, :-4], p[:, 4:], out=least)
        np.add(least, 0.004, out=least)
        np.minimum(p[:, 1:-3], p[:, 3:-1], out=side)
        np.minimum(least, side, out=least)
        np.add(least, 0.004, out=least)
        np.minimum(least, p[:, 2:-2], out=least)
        np.add(least, cost[i % A], out=best[i, :, 2:-2])
    every, moves, dear = np.arange(K), np.arange(-2, 3), np.array([0.008, 0.004, 0, 0.004, 0.008], np.float32)
    at, line = best[-1].argmin(1), np.zeros((K, A), int)
    for i in range(T - 1, A // 3 - 1, -1):
        line[:, i % A] = at - 2
        at = np.clip(at + (best[i - 1][every[:, None], np.clip(at[:, None] + moves, 0, J + 3)] + dear).argmin(1) - 2, 2, J + 1)
    return line, E[every[:, None], np.arange(A)[None], line]


class Cloth:
    """The tile while it is being sewn: n x n texels that close on themselves both ways."""

    def __init__(self, photos, n, ppc, q, seed):
        self.n, self.ppc, self.q, self.rng = n, ppc, q, np.random.default_rng(seed)
        D, pad = photos[0]['im'].shape[2], 8
        W = max(p['ok'].shape[1] for p in photos) + 2 * pad
        tops = np.cumsum([pad] + [p['ok'].shape[0] + pad for p in photos])
        # all photographs on one sheet, so that a whole set of candidates is read at once
        self.im, self.low = np.zeros((tops[-1], W, D), np.float32), np.zeros((tops[-1], W, D), np.float32)
        self.ok, self.whole, self.of = np.zeros((tops[-1], W), bool), np.zeros((tops[-1], W), bool), np.full((tops[-1], W), -1, np.int16)
        self.corner, self.scale = [(int(t), pad) for t in tops[:-1]], [p['scale'] for p in photos]
        for i, p in enumerate(photos):
            h, w = p['ok'].shape
            at = np.s_[tops[i]:tops[i] + h, pad:pad + w]
            self.im[at], self.ok[at], self.whole[at], self.of[at] = p['im'], p['ok'], p['whole'], i
            self.low[at] = mean_under(p['im'], p['ok'].astype(np.float32), q['run_cm'] * ppc)
        deep = cv2.distanceTransform(self.ok.astype(np.uint8), cv2.DIST_L2, 5)
        self.middles = np.argwhere(deep > q['deep_cm'] * ppc)
        self.first = np.searchsorted(self.middles[:, 0], tops)       # where each photograph's middles begin
        wide, most = np.diff(self.first), np.array([p['most'] for p in photos])
        area = np.array([p['ok'].sum() for p in photos]) * (wide > 0)
        self.chances = [v / v.sum() for v in (area * most, wide * most)]         # how often each photograph is drawn, at first and for the last pinholes
        self.used = np.zeros(self.ok.shape, np.float32)              # how often each part can be seen in the tile
        for i, p in enumerate(photos):                               # a photograph that may be seen less often starts partly used up
            self.used[tops[i]:tops[i + 1]] = q['most'] - p['most']
            for poly in p['once']:                                   # and so does what the eye would know again
                cv2.fillPoly(self.used, [np.round(np.array(poly, np.float64) * p['scale'] + pad + np.array([0, tops[i] - pad])).astype(np.int32)], q['most'] - 1)
        self.start = self.used.copy()
        self.sum, self.broad = np.zeros((n, n, D), np.float32), np.zeros((n, n, D), np.float32)
        self.have, self.seam = np.zeros((n, n), bool), np.zeros((n, n), np.float32)
        self.at = np.full((n, n), -1, np.int64)                      # where on the sheet each texel was taken from
        self.weigh = np.array([1.0, 0.6, 0.35, 0.3], np.float32)[:D]
        self.errors, self.most, self.laid, self.nearly = [], q['most'], [], False

    def rays(self, A, J):
        t, r = np.arange(A) / A * 2 * np.pi, (np.arange(J) + 1) / J
        return (np.cos(t)[:, None] * r).astype(np.float32), (np.sin(t)[:, None] * r).astype(np.float32), r

    def judge(self, tx, ty, a, b, c, turn, A, J, clean, first=5):
        """The candidates with middles c, cut as well as each can be on A rays of J places: the ones that fit at all, their
        lines (as shares of the patch's half size), the errors along them and how good each is on the whole."""
        n, (ux, uy, r) = self.n, self.rays(A, J)
        gx, gy = np.round(tx + a * ux).astype(int) % n, np.round(ty + b * uy).astype(int) % n
        there, bare = self.sum[gy, gx], ~self.have[gy, gx]
        H, W = self.ok.shape
        x, y = np.round(c[:, 1, None, None] + turn[:, 0, None, None] * a * ux).astype(int), np.round(c[:, 0, None, None] + turn[:, 1, None, None] * b * uy).astype(int)
        inside = (x >= 0) & (x < W) & (y >= 0) & (y < H)
        x, y = np.clip(x, 0, W - 1), np.clip(y, 0, H - 1)
        ok = inside & clean[y, x] & (self.of[y, x] == self.of[c[:, 0], c[:, 1]][:, None, None]) & (self.used[y, x] < self.most)
        reach = np.where(ok.all(2), J, np.argmin(ok, 2))
        fit = np.nonzero(reach.min(1) > first)[0]
        if not len(fit):
            return fit, None, None, None
        x, y, reach = x[fit], y[fit], reach[fit]
        d = (self.im[y, x] - there) * self.weigh
        E = np.where(bare, self.q['bare'], np.einsum('kajc,kajc->kaj', d, d) * self.q['sharp']).astype(np.float32)
        line, err = rims(E, reach, first, 0.12)
        within = (np.arange(J)[None, None] <= line[:, :, None]) * r
        used = (self.used[y, x] * within).sum((1, 2)) / within.sum((1, 2))
        return fit, (line + 0.5) / J, err, err.mean(1) + self.q['again'] * used - 0.3 * (line / J).mean(1)

    def lay(self, tx, ty, a, b, better=False, scar=None):
        """Lays one patch, half as wide as a and half as high as b, at (tx, ty). `better`: only if its seam shows less than
        those it covers. `scar`: a middle on the sheet, the share of the patch that must stay inside the line and how
        much of the scar's contrast it keeps."""
        rng, n, clean = self.rng, self.n, self.whole if scar else self.ok
        K = 1 if scar else self.q['tries']
        # one photograph a patch: over all of them at once the least visible seam would always find the softest picture
        chance = self.chances[int(self.nearly)]
        k = rng.choice(len(chance), p=chance)
        c = np.array([scar[0]]) if scar else self.middles[rng.integers(self.first[k], self.first[k + 1], K)]
        turn = np.where(rng.random((K, 2)) < 0.5, -1, 1)
        turn = np.where(np.array(self.q['turn'])[None] > 0, turn, 1)
        A, J = ANGLES, STEPS
        if not scar:                                                 # a quick look at all, a close one at the best few
            fit, _, _, worth = self.judge(tx, ty, a, b, c, turn, A // 4, J // 3, clean, 2)
            if not len(fit):
                return False
            best = fit[np.argsort(worth + self.twins(tx, ty, a, b, c[fit]))[:5]]
            c, turn = c[best], turn[best]
        fit, line, err, worth = self.judge(tx, ty, a, b, c, turn, A, J, clean, int(scar[1] * J) if scar else 6)
        if not len(fit):
            return False
        k = int(np.argmin(worth if scar else worth + self.twins(tx, ty, a, b, c[fit])))
        (cy, cx), (fx, fy), r, e = c[fit[k]], turn[fit[k]], line[k].astype(np.float32), err[k]
        X, Y = np.meshgrid(np.arange(-int(a) - 14, int(a) + 15), np.arange(-int(b) - 14, int(b) + 15))
        R = np.maximum(np.hypot(X / a, Y / b), 0.5 / a)
        t = np.arctan2(Y / b, X / a) / (2 * np.pi) * A
        t0 = np.floor(t).astype(int)
        rim = r[t0 % A] * (1 - t + t0) + r[(t0 + 1) % A] * (t - t0)
        deep = (rim - R) * np.maximum(np.hypot(X, Y), 0.5) / R        # how far inside the seam a texel lies
        px, py = (int(tx) + X) % n, (int(ty) + Y) % n
        cut = np.clip(deep / 1.6 + 0.5, 0, 1)
        m = cut > 0.5
        around = np.pi * (a + b) * float(r.mean())                    # the seam's length
        if better and e.mean() * around > 0.8 * self.seam[py[m], px[m]].sum():
            return False
        x, y = np.clip(cx + fx * X, 0, self.ok.shape[1] - 1), np.clip(cy + fy * Y, 0, self.ok.shape[0] - 1)
        run = smooth(-0.5, 0.5, deep / (2 * self.q['run_cm'] * self.ppc))
        bare = ~self.have[py, px]
        run, cut = np.where(bare, np.maximum(run, cut > 0), run), np.where(bare, cut > 0, cut).astype(np.float32)
        run = np.where(self.of[y, x] == self.of[cy, cx], run, 0)[..., None]
        low = self.low[y, x]
        fine = np.where(clean[y, x][..., None], self.im[y, x] - low, 0) * (scar[2] if scar else 1)
        b0, f0 = self.broad[py, px], self.sum[py, px] - self.broad[py, px]
        b1 = b0 + (low - b0) * run
        self.broad[py, px], self.sum[py, px] = b1, b1 + f0 + (fine - f0) * cut[..., None]
        self.have[py, px] |= cut > 0
        gone, new, used = self.at[py[m], px[m]], y[m] * self.ok.shape[1] + x[m], self.used.reshape(-1)
        np.subtract.at(used, gone[gone >= 0], 1)                     # `used` counts what can be seen in the tile, not what lies underneath
        np.add.at(used, new, 1)
        self.at[py[m], px[m]], self.seam[py[m], px[m]] = new, 0
        q = np.arange(int(around) + 1) / around * A
        g = np.interp(q, np.arange(A + 1), np.r_[r, r[0]])
        ex, ey = np.round(tx + a * g * np.cos(q / A * 2 * np.pi)).astype(int) % n, np.round(ty + b * g * np.sin(q / A * 2 * np.pi)).astype(int) % n
        self.seam[ey, ex] = np.interp(q, np.arange(A + 1), np.r_[e, e[0]])
        self.errors.append(float(e.mean()))
        self.laid.append((tx, ty, cy, cx))
        return True

    def twins(self, tx, ty, a, b, c):
        """What speaks against each candidate because the same part of a photograph lies near this place already: two
        copies side by side, above all when one is turned over, are the first thing the eye finds."""
        if not self.laid:
            return np.zeros(len(c))
        q = np.array(self.laid)
        d = np.abs(q[:, :2] - np.array([tx, ty]))
        d = np.hypot(*np.minimum(d, self.n - d).T) / (self.q['apart_cm'] * self.ppc)
        same = np.hypot((c[:, None, 0] - q[None, :, 2]) / b, (c[:, None, 1] - q[None, :, 3]) / a)
        return (np.clip(1.6 - same, 0, 1) * np.clip(1.5 * (1 - d), 0, 1)[None]).max(1)

    def size(self):
        a = self.rng.uniform(*self.q['wide_cm']) / 2
        return a * self.ppc, a * self.rng.uniform(*self.q['tall']) * self.ppc

    def sew(self, say):
        n, f, rng, t = self.n, max(1, round(self.ppc / 8)), self.rng, time.time()
        c, laid, tried, missed = int(np.ceil(n / f)), 0, 0, 0
        while True:                                                  # the largest bare place first
            bare = cv2.resize((~self.have).astype(np.float32), (c, c), interpolation=cv2.INTER_AREA) > 0
            if not bare.any() or tried > 20000:
                break
            p = c // 4
            d = cv2.distanceTransform(np.pad(bare, p, mode='wrap').astype(np.uint8), cv2.DIST_L2, 3)[p:-p, p:-p]
            i, r = int(d.argmax()), float(d.max()) * f
            a, b = self.size()
            j = 0.25 * min(r, a)
            done = self.lay(((i % c + 0.5) * f + rng.normal(0, j)) % n, ((i // c + 0.5) * f + rng.normal(0, j)) % n, a, b)
            missed, self.nearly = 0 if done else missed + 1, self.have.mean() > 0.98
            self.most = self.q['most'] + (1 if self.nearly else 0.2) * missed      # nothing fits here any more: a part may be seen once more
            laid, tried = laid + done, tried + 1
            if tried % 500 == 0:
                say(f'{laid} of {tried} patches laid, {100 * self.have.mean():.2f} % covered ({time.time() - t:.0f} s)')
        say(f'{laid} patches cover {100 * self.have.mean():.2f} % of the tile; seams differ by {100 * np.sqrt(np.mean(self.errors) / self.q["sharp"]):.1f} % on average ({time.time() - t:.0f} s)')
        again, tries, self.most = 0, int(self.q['again_over'] * laid), self.q['most']
        for _ in range(tries):                                       # then the seams that show most
            s = cv2.resize(self.seam, (c, c), interpolation=cv2.INTER_AREA)
            p = 12
            s = cv2.GaussianBlur(np.pad(s, p, mode='wrap'), (0, 0), 2.0)[p:-p, p:-p]
            i = int((s * rng.random(s.shape) ** 0.3).argmax())
            again += self.lay(((i % c + rng.random()) * f) % n, ((i // c + rng.random()) * f) % n, *self.size(), better=True)
        say(f'{again} of {tries} more laid over the worst seams ({time.time() - t:.0f} s); each part of the photographs is seen {(self.used - self.start)[self.ok].mean():.1f} times on average, at most {(self.used - self.start).max():.0f}')

    def calm(self, least, most, far):
        """Marks between `least` and `most` centimetres that stand out more than `far` times the usual are held back to
        that: a single smudge or pale plate is what gives a repeat away."""
        for k in range(self.sum.shape[2]):
            band = blur(self.sum[..., k], least * self.ppc) - blur(self.sum[..., k], most * self.ppc)
            top = far * max(float(band.std()), 1e-9)
            change = top * np.tanh(band / top) - band
            self.sum[..., k] += change
            self.broad[..., k] += change

    def scars(self, S, say):
        """The recipe's scars, laid at random, none near another (seen over the tile's edges too)."""
        places, n, rng, lost, self.most = [], self.n, self.rng, [], np.inf        # each is laid once, however often its place was used
        for i, x, y, r in S['from']:
            best = None
            for _ in range(8):                                       # the loneliest of a few places: apart, but not in rows
                q = rng.random(2) * n
                d = min([np.hypot(*(np.abs(q - o) - n * (np.abs(q - o) > n / 2))) for o in places] or [n])
                if best is None or d > best[0]:
                    best = (d, q)
            k = self.scale[i]
            a = (r + S.get('margin_cm', 0.5)) * self.ppc
            c = (int(round(y * k)) + self.corner[i][0], int(round(x * k)) + self.corner[i][1])
            for grow in (1, 0.8, 0.6, 0.45, 0.3):
                b = r * self.ppc + (a - r * self.ppc) * grow
                if self.lay(*best[1], b, b, scar=(c, r * self.ppc / b, S.get('keep', 1))):
                    places.append(best[1])
                    break
            else:
                lost.append(f'{i} ({x}, {y})')
        say(f'{len(places)} of {len(S["from"])} scars laid' + (f'; no clean margin round {", ".join(lost)}' if lost else ''))


# ------------------------------------------------------------------------------------------- colour and relief

def mean_of(a):
    """The mean of each channel, summed in double precision: over four million texels a single one drifts by a hundredth."""
    return a.reshape(-1, a.shape[-1]).mean(0, dtype=np.float64)


def coloured(t, rgb):
    """The tile's logarithms as linear colour round the mean `rgb` (linear)."""
    r, g, b = rgb
    y = float(np.array(rgb) @ LUM) * np.exp(t[..., 0])
    red, blue = r / g * np.exp(t[..., 1]), b / g * np.exp(t[..., 2])
    green = y / (LUM[0] * red + LUM[1] + LUM[2] * blue)
    return np.stack([red * green, green, blue * green], 2)


def across(a, long, high):
    """Gaussian blur that wraps round the tile, `long` texels to the side and `high` up and down."""
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None], np.fft.rfftfreq(a.shape[1])[None]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * np.pi ** 2 * ((long * fx) ** 2 + (high * fy) ** 2)), s=a.shape).astype(np.float32)


def from_folds(light, k, px, least, most):
    """The height (in texels) of a surface seen under a wide sky: what looks up is brighter, by k of its brightness for a
    slope of one. Only the slope up and down shows, so of all surfaces that explain it the one least steep sideways. It
    keeps to forms between `least` and `most` centimetres."""
    fy, fx = np.fft.fftfreq(light.shape[0])[:, None], np.fft.rfftfreq(light.shape[1])[None]
    f, band = fx ** 2 + fy ** 2, lambda s: np.exp(-2 * (np.pi * s * px) ** 2 * (fx ** 2 + fy ** 2))
    w = 2j * np.pi * fy
    s = np.fft.rfft2(light) / k * (band(least) - band(most))
    return np.fft.irfft2(np.conj(w) * s / (4 * np.pi ** 2 * f + (2 * np.pi / (2.5 * most * px)) ** 2), s=light.shape).astype(np.float32)


def skin(t, S, ppc):
    """Relief in millimetres and roughness of a waxy skin: specks and scars stand up from it, fine lines run across."""
    mm, px = 10 / ppc, ppc
    L = t[..., 0] - blur(t[..., 0], 0.35 * px)
    pale = L + 1.2 * np.clip(t[..., 1] - blur(t[..., 1], 0.35 * px), 0, None)      # corky specks are paler than the skin, and less green
    cork = smooth(*S.get('cork_from', [0.07, 0.24]), blur(pale, 0.35 * px / 34))
    body = blur(cork, 0.022 * px)                                                # a speck's body, without its ring and its pit
    lines = across(L * (1 - cork), 0.10 * px, 0.012 * px) - across(L * (1 - cork), 0.10 * px, 0.05 * px)
    z = S['speck_mm'] * np.sqrt(np.clip(body, 0, 1)) * (0.75 + 0.25 * cork) + S['line_mm'] * np.clip(lines / 0.012, -2, 2)
    z = z + S['grain_mm'] * np.clip(L * (1 - cork) / 0.03, -2, 2) + S['fold'] * from_folds(t[..., 3], 0.7, px, 0.08, 1.6) * mm
    bloom = blur(t[..., 2], 0.05 * px)                                           # where the bloom is rubbed off the skin is greener, and shinier
    rough = S['rough'] + 0.05 * np.clip(bloom / 0.10, -1, 1) + 0.02 * np.clip(L / 0.05, -1, 1)
    return z.astype(np.float32), rough * (1 - body) + S['cork_rough'] * body


def cork(t, S, ppc):
    """Relief in millimetres of dead cork photographed under an open sky, its roughness, and its brightness (as a logarithm)
    without the light on that relief: the sky from above on bulges, cups and rims, the dark in cracks and hollows. Last,
    how strongly the light's direction shows at the cracks, in the photographs and in what is left."""
    mm, px = 10 / ppc, ppc
    L = np.clip(t[..., 0] - np.median(t[..., 0]), -2.6, 1.8)
    L = L - blur(L, 3 * px)
    form = from_folds(np.clip(L, -1.2, 0.8), 1.0, px, 0.05, 2.0) * mm
    thin, wide = blur(L, 0.16 * px) - blur(L, 0.025 * px), blur(L, 0.7 * px) - blur(L, 0.07 * px)
    crack, hollow = smooth(*np.percentile(thin, S['cracks']), thin), smooth(*np.percentile(wide, S['hollows']), wide)
    layers = np.clip((blur(L, 0.03 * px) - blur(L, 0.12 * px)) / 0.12, -2, 2)
    z = S['form'] * form - S['crack_mm'] * crack - S['hollow_mm'] * hollow + S['layer_mm'] * layers
    gx, gy = [g / mm for g in slopes(blur(form, 0.6))]                            # the height grows down the picture where the surface looks up
    up = blur(gy / np.sqrt(1 + gx ** 2 + gy ** 2), 0.6)
    bare = L - 0.8 * np.log(np.clip(1 + up, 0.25, 2)) - 0.75 * np.log(1 - 0.55 * np.clip(0.8 * crack + 0.7 * hollow, 0, 1))
    k, way = light_shows(bare, crack)                                             # what is left of the light on the two sides of the cracks
    gx, gy = slopes(-blur(crack, 1.6))
    bare = bare + k * (way[0] * gx + way[1] * gy)
    broad = blur(bare, 0.25 * px)                                                 # plates differ less than the photograph shows them; their own grain stays
    bare = S['contrast'][0] * (broad - np.median(broad)) + S['contrast'][1] * (bare - broad)
    bare = np.where(bare < 0, 1.3 * np.tanh(bare / 1.3), 0.8 * np.tanh(bare / 0.8))         # and no crack is black by itself, no fibre white
    rough = S['rough'] + 0.05 * np.clip(0.8 * crack + 0.7 * hollow, 0, 1) - 0.05 * smooth(0.1, 0.9, blur(bare, 0.05 * px))
    left = [light_shows(v, crack)[0] for v in (L, bare)]
    return (S['deep'] * z).astype(np.float32), rough, bare.astype(np.float32), left


def finish(R, t, ppc, o, say):
    """The maps from the sewn tile."""
    mm, S = 10 / ppc, R['relief']
    want = srgb_to_lin(np.array(R['colour'], np.float32) / 255)
    t[..., :3] -= mean_of(t[..., :3])
    if o.look:
        Image.fromarray((lin_to_srgb(coloured(t, want)) * 255 + 0.5).astype(np.uint8)).save(os.path.join(o.look, 'tile.png'))
    if S['kind'] == 'cork':
        seen = smooth(-1.9, -0.5, t[..., 0] - np.median(t[..., 0]))              # in the dark of a crack the camera's tint is noise
        z, rough, t[..., 0], left = cork(t, S, ppc)
        say(f"the light's direction showed at {left[0]:.2f} in the photographs, {left[1]:.2f} in the colour that is left")
        t[..., 1:3] *= seen[..., None]
    else:
        z, rough = skin(t, S, ppc)
    col = coloured(t, want)
    col = (col * (want / mean_of(col))).astype(np.float32)
    n = normal_map(z, mm, S.get('strength', 1.0), S.get('steepest', 1.0))
    os.makedirs(o.out, exist_ok=True)
    maps = [('albedo', lin_to_srgb(col)), ('normal', n * 0.5 + 0.5), ('roughness', rough)]
    if S.get('height'):
        lo, hi = np.percentile(z, S['height'])
        maps.append(('height', (z - lo) / (hi - lo)))
        say(f'height map: black {lo:.2f} mm, white {hi:.2f} mm')
    for name, a in maps:
        path = os.path.join(o.out, f"{R['name']}_{name}.png")
        Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path, optimize=True)
        say(f"{os.path.basename(path)}  {os.path.getsize(path) / 1e6:.2f} MB")
    slope = np.degrees(np.arccos(np.clip(n[..., 2], 0, 1)))
    say(f"mean linear colour {np.round(mean_of(col), 3)}, luminance {float((col @ LUM).mean()):.3f}; relief {np.percentile(z, 99.5) - np.percentile(z, 0.5):.2f} mm, slopes {np.median(slope):.1f} degrees in the middle, {np.percentile(slope, 99):.0f} at the steepest; roughness {np.percentile(rough, 1):.2f} to {np.percentile(rough, 99):.2f}")
    if o.look:
        both = np.concatenate([relit(col, n, (x, 0.45, 0.6)) for x in (-0.75, 0.75)], 1)
        Image.fromarray((lin_to_srgb(both) * 255 + 0.5).astype(np.uint8)).save(os.path.join(o.look, 'lit.jpg'), quality=93)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('recipe')
    ap.add_argument('--size', type=int, help='texels across, in place of the recipe\'s (to try something quickly)')
    ap.add_argument('--out', default=os.path.join(ROOT, 'assets', 'bark'), help='the folder the maps go to')
    ap.add_argument('--look', help='a folder for pictures of the steps')
    o = ap.parse_args()
    R = json.load(open(o.recipe, encoding='utf-8'))
    n = o.size or R['size']
    ppc = n / (R['metres'] * 100)
    say = lambda s: print('  ' + s, flush=True)
    photos = []
    for i, s in enumerate(R['photos']):
        im, ok, whole = clean_patches(s, R['patches'], ppc, [q[1:4] for q in R.get('scars', {}).get('from', []) if q[0] == i])
        photos.append(dict(im=im, ok=ok, whole=whole, most=s.get('most', R['sewing']['most']), once=s.get('once', []), scale=ppc / s['px_per_cm']))
        say(f'{s["file"]}: {ok.sum() / ppc ** 2:.0f} cm2 of clean surface')
        if o.look:
            os.makedirs(o.look, exist_ok=True)
            v = lin_to_srgb(coloured(im, srgb_to_lin(np.array(R['colour'], np.float32) / 255)))
            v[~whole] *= 0.3
            v[whole & ~ok] *= np.array([1.2, 0.8, 0.8])
            Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8)).save(os.path.join(o.look, s['file'].rsplit('.', 1)[0] + '.png'))
    cloth = Cloth(photos, n, ppc, R['sewing'], R['sewing'].get('seed', 1))
    cloth.sew(say)
    if R.get('calm'):
        cloth.calm(*R['calm'])
    if R.get('scars'):
        cloth.scars(R['scars'], say)
    t = cloth.sum
    of = cloth.of.reshape(-1)[cloth.at]                               # which photograph each texel comes from
    say('shares of the tile: ' + ', '.join(f"{100 * (of == i).mean():.0f} %" for i in range(len(photos))))
    if o.look:
        np.save(os.path.join(o.look, 'tile.npy'), t)
        pal = np.random.default_rng(0).integers(60, 255, (len(photos), 3))
        Image.fromarray(pal[of].astype(np.uint8)).save(os.path.join(o.look, 'patches.png'))
        Image.fromarray((np.clip(cloth.seam / 0.4, 0, 1) * 255).astype(np.uint8)).save(os.path.join(o.look, 'seams.png'))
    finish(R, t, ppc, o, say)


if __name__ == '__main__':
    main()
