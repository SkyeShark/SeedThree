"""A seamless bark tile from a photograph of the real trunk.

    python scripts/texture/bark_tile_from_photo.py scripts/texture/recipes/<bark>.json [--preview out.png]

Needs Python 3 with opencv-python, numpy and pillow. The recipe names a CC0 / public-domain photo of the trunk, seen
straight on (downloaded once into assets/bark/source/, which git ignores), the trunk's left and right edges in the photo,
the rows to use, and how wide a band round the trunk to take. It writes assets/bark/<name>_albedo.png; derive the rest
as for any bark (README, "Adding a species"):

    node scripts/texture/derive-pbr.mjs assets/bark/<name>_albedo.png

Steps:
1. Unwrap: a trunk is a cylinder, so the photo squeezes the bark toward its edges. Columns are resampled by arc length
   (x = cx + R sin a) across the central `band` of the radius, so fissures keep their true spacing edge to edge.
   A close-up that fills the frame on a much wider trunk is near enough flat: give `flat: {cols: [x0, x1], width_m}`
   instead of `trunk`, with the metres of bark those columns span (judged from the size of its plates or fissures).
2. Light: broad shading (the trunk's round lighting, a cloud's shadow) is divided out; the fissures and plates stay.
   With `lichen`, pale lichen patches keep their texture but most of their contrast goes, so none repeats loudly.
3. Colour: `white_balance` (a mean bark colour, sRGB) undoes a warm or cold cast; then the mean linear luminance is
   brought to the recipe's `lum` (the library's barks run 0.14-0.29; birch and sycamore lighter).
4. Size: a trunk photo shows only a few decimetres of bark, and a tile that small repeats every few decimetres up and
   round the trunk (the woven look). With `grow_to_m` the bark is image-quilted (Efros & Freeman) from the photo's own
   patches to cover that many metres at its true scale, each patch matched to its neighbours and joined along a
   minimum-error cut; aim for about 1.2 m, inside the 0.6-3 m the library's bark tiling runs.
5. Seamless: the tile is made to wrap by image quilting's own trick: the right edge band is laid over the left one and
   cut along the path where the two differ least (a minimum-error boundary, found by dynamic programming), then the
   same for the bottom and top. No mirroring or cross-fading, so nothing ghosts.
Keep `light.sigma` broad (about 0.25 of the band): a narrow one divides out the plates' own shading and leaves noise.
The tile's real size is printed: use it as the species' `tileWorldSize`.
With `patches` the tile is quilted from several clean rectangles of the photo instead of one (a cane between its leaves).
`shrink` takes a photo from very near down to a smaller size first. `crusts` lays the grey crusts of lichen on a smooth bark that wears them:
patches `size_mm` across over the share `cover` of it, in the colour `rgb` (sRGB), a thin dark line where two of them meet.
"""
import json, math, os, sys, urllib.request
import numpy as np
import cv2
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)


def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def crusts(t, real, c):
    """Lichen crusts on a finished tile `t` (linear, square, `real` metres across): rounded, uneven patches that wrap round it. The bark's own light and dark
    shows through them."""
    S, rng = t.shape[0], np.random.default_rng(c.get('seed', 3)); px = S / (real * 1000)          # texels a millimetre
    fy, fx = np.fft.fftfreq(S)[:, None], np.fft.rfftfreq(S)[None]

    def cloud(mm):                                                                                # noise of that size, about -2 to 2, wrapping
        n = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((S, S))) * np.exp(-2 * (np.pi * mm * px) ** 2 * (fx ** 2 + fy ** 2)), s=(S, S)); return (n / n.std()).astype(np.float32)

    size = c['size_mm'] * px; n = max(3, int(round((S / size) ** 2))); at = rng.random((n, 2)) * S; tone = rng.uniform(0.82, 1.12, n)
    Y, X = np.mgrid[0:S, 0:S].astype(np.float32); X, Y = X + cloud(c['size_mm'] * 0.12) * size * 0.1 + cloud(1.2) * 0.5 * px, Y + cloud(c['size_mm'] * 0.12) * size * 0.1 + cloud(1.2) * 0.5 * px
    near, next_, which = np.full((S, S), 1e9, np.float32), np.full((S, S), 1e9, np.float32), np.zeros((S, S), np.int32)
    for k, (x, y) in enumerate(at):
        dx, dy = np.abs(X - x) % S, np.abs(Y - y) % S; d = np.hypot(np.minimum(dx, S - dx), np.minimum(dy, S - dy)); first = d < near
        next_ = np.where(first, near, np.minimum(next_, d)); which = np.where(first, k, which); near = np.where(first, d, near)
    has = rng.random(n) < c.get('cover', 0.5); reach = rng.uniform(0.38, 0.75, n) * size                # a crust ends of itself, or where it meets the next
    inside = has[which] * np.clip((reach[which] - near) / (0.8 * px) + 0.5, 0, 1); seam = has[which] * np.clip(1 - (next_ - near) / (1.1 * px), 0, 1) * inside
    own = (t @ LUM) / float((t @ LUM).mean()); skin = srgb_to_lin(np.array(c['rgb'], np.float32) / 255)[None, None] * (tone[which] * (1 + 0.06 * cloud(4)) * (0.45 + 0.55 * own))[..., None]
    k = (inside * c.get('strong', 0.75))[..., None]; return (t * (1 - k) + skin * k) * (1 - 0.45 * seam[..., None])


def fetch(src):
    d = os.path.join(ROOT, 'assets', 'bark', 'source')
    os.makedirs(d, exist_ok=True)
    path = os.path.join(d, src['file'])
    if not os.path.exists(path):
        req = urllib.request.Request(src['url'], headers={'User-Agent': 'texture-photo-fetch/1.0'})
        with urllib.request.urlopen(req, timeout=120) as r, open(path, 'wb') as f:
            f.write(r.read())
    return path


def seam_wrap(img, overlap, axis):
    """Make `img` wrap along `axis` (1 = left/right edges meet, 0 = top/bottom) by a minimum-error boundary cut:
    the last `overlap` columns are laid over the first ones; each row takes the far band left of the cut and the near
    band right of it. Returns the image shortened by `overlap` along that axis."""
    if axis == 0:
        return seam_wrap(img.transpose(1, 0, 2), overlap, 1).transpose(1, 0, 2)
    h, w = img.shape[:2]
    a, b = img[:, w - overlap:], img[:, :overlap]          # a: right band (continues past the right edge), b: left band
    cut = min_cut(((a - b) ** 2).sum(2))
    out = img[:, :w - overlap].copy()
    cols = np.arange(overlap)[None, :]
    take_a = cols < cut[:, None]                            # left of the cut: the right band's pixels
    out[:, :overlap] = np.where(take_a[:, :, None], a, b)
    # soften the cut itself by a pixel or two so a single-row jump never shows
    blend = np.clip((cols - cut[:, None] + 1.5) / 3.0, 0, 1)[:, :, None]
    out[:, :overlap] = a * (1 - blend) + b * blend
    return out


def min_cut(err):
    """The minimum-error vertical path through `err` (rows x cols, one column step per row at most): per row, the
    column where the path crosses."""
    h, w = err.shape
    cost = err.copy()
    for y in range(1, h):
        prev = cost[y - 1]
        left = np.r_[np.inf, prev[:-1]]; right = np.r_[prev[1:], np.inf]
        cost[y] += np.minimum(np.minimum(left, prev), right)
    cut = np.zeros(h, int)
    cut[-1] = int(np.argmin(cost[-1]))
    for y in range(h - 2, -1, -1):
        c = cut[y + 1]
        lo, hi = max(c - 1, 0), min(c + 2, w)
        cut[y] = lo + int(np.argmin(cost[y, lo:hi]))
    return cut


def quilt(src, out_h, out_w, patch, overlap, seed=7, tol=0.15, scale=0.5):
    """Image quilting (Efros & Freeman 2001): an out_h x out_w texture laid down from square `patch` windows of `src`.
    Each window is picked at random among the source windows that best match what is already laid down in its overlaps
    (within (1 + tol) of the best, matched at `scale` resolution), and joined to it along minimum-error cuts. The bark
    keeps its true scale; there is just more of it than the photo showed in one piece."""
    rnd = np.random.default_rng(seed)
    H, W = src.shape[:2]
    step = patch - overlap
    ny = max(1, math.ceil((out_h - overlap) / step)); nx = max(1, math.ceil((out_w - overlap) / step))
    Ht, Wt = ny * step + overlap, nx * step + overlap
    out = np.zeros((Ht, Wt, 3), np.float32)
    have = np.zeros((Ht, Wt), np.float32)
    src_s = cv2.resize(src, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    ps = max(4, int(round(patch * scale)))
    for iy in range(ny):
        for ix in range(nx):
            y, x = iy * step, ix * step
            if iy == 0 and ix == 0:
                sy, sx = int(rnd.integers(0, H - patch + 1)), int(rnd.integers(0, W - patch + 1))
            else:
                t = cv2.resize(out[y:y + patch, x:x + patch], (ps, ps), interpolation=cv2.INTER_AREA)
                m = cv2.resize(have[y:y + patch, x:x + patch], (ps, ps), interpolation=cv2.INTER_AREA)
                m = np.repeat((m > 0.5).astype(np.float32)[:, :, None], 3, 2)
                res = np.maximum(cv2.matchTemplate(src_s, t, cv2.TM_SQDIFF, mask=m), 0)   # rounding can dip below 0
                best = float(res.min())
                cand = np.argwhere(res <= best * (1 + tol) + 1e-6)
                cy, cx = cand[int(rnd.integers(0, len(cand)))]
                sy = int(min(H - patch, round(cy / scale))); sx = int(min(W - patch, round(cx / scale)))
            new = src[sy:sy + patch, sx:sx + patch]
            old = out[y:y + patch, x:x + patch]
            keep_old = np.zeros((patch, patch), bool)
            if ix > 0:   # the left overlap: old left of the cut
                cut = min_cut(((new[:, :overlap] - old[:, :overlap]) ** 2).sum(2))
                keep_old[:, :overlap] |= np.arange(overlap)[None, :] < cut[:, None]
            if iy > 0:   # the top overlap: old above the cut
                cut = min_cut(((new[:overlap] - old[:overlap]) ** 2).sum(2).T)
                keep_old[:overlap, :] |= (np.arange(overlap)[:, None] < cut[None, :])
            k = cv2.GaussianBlur(keep_old.astype(np.float32), (0, 0), 1.0)[:, :, None]   # a pixel or two of softening
            if ix == 0 and iy == 0:
                k[:] = 0
            out[y:y + patch, x:x + patch] = old * k + new * (1 - k)
            have[y:y + patch, x:x + patch] = 1
    return out[:out_h, :out_w]


def main():
    r = json.load(open(sys.argv[1], encoding='utf-8'))
    preview = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    img = cv2.imread(fetch(r['source']), cv2.IMREAD_COLOR)[:, :, ::-1].astype(np.float32) / 255
    rgb = srgb_to_lin(img)
    if r.get('lean'):     # a stem that leans in the photo, set upright: so many columns to the right for each row down
        h, w = rgb.shape[:2]; Y, X = np.mgrid[0:h, 0:w].astype(np.float32); rgb = cv2.remap(rgb, X + r['lean'] * (Y - h / 2), Y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    if r.get('patches'):  # a bark that no photo shows clean in one piece (leaves, spines): its clean rectangles [x0, y0, x1, y1], brought to one width
        w = r['patches'][0][2] - r['patches'][0][0]     # and laid under one another; `rows` and `flat.cols` then count in that strip
        rgb = np.vstack([cv2.resize(rgb[b:d, a:c], (w, round((d - b) * w / (c - a))), interpolation=cv2.INTER_CUBIC) for a, b, c, d in r['patches']])
    y0, y1 = r['rows']
    if r.get('flat'):
        # a close-up filling the frame on a trunk far wider than it: the curvature across the frame is negligible, so
        # the columns are taken as they are; `width_m` is the bark the columns span (judged from the plates' size)
        x0, x1 = r['flat']['cols']
        arc_px = float(x1 - x0)
        nw = int(x1 - x0)
        xs = np.arange(x0, x1).astype(np.float32)
        metres_per_px = r['flat']['width_m'] / arc_px
    else:
        xl, xr = r['trunk']             # the trunk's left and right edges (px) across the rows used
        cx, R = (xl + xr) / 2, (xr - xl) / 2
        band = r.get('band', 0.75)      # take the central part of the radius: |sin a| <= band
        amax = math.asin(band)
        arc_px = 2 * R * amax           # the band's arc length in photo pixels (true bark width)
        nw = int(round(arc_px))
        a = np.linspace(-amax, amax, nw)
        xs = (cx + R * np.sin(a)).astype(np.float32)
        metres_per_px = 2 * amax * r.get('trunk_radius_m', 0.2) / arc_px
    ys = np.arange(y0, y1).astype(np.float32)
    mapx = np.tile(xs[None, :], (len(ys), 1)); mapy = np.tile(ys[:, None], (1, nw))
    un = cv2.remap(rgb, mapx, mapy, cv2.INTER_LANCZOS4)
    # broad light divided out
    L = r.get('light', {})
    lum = un @ LUM
    sigma = L.get('sigma', 0.12) * nw
    broad = cv2.GaussianBlur(lum, (0, 0), sigma)
    un = un * ((lum.mean() / np.maximum(broad, 1e-4)) ** L.get('strength', 0.9))[:, :, None]
    # lichen: pale grey patches far above the local brightness keep their texture but lose most of their contrast
    # (pulled toward the bark around them), so no blob stands out tile after tile
    cl = r.get('lichen')
    if cl:
        lum = un @ LUM
        local = cv2.GaussianBlur(lum, (0, 0), 0.03 * un.shape[1])
        s8 = (lin_to_srgb(un) * 255).astype(np.uint8)
        sat = cv2.cvtColor(s8[:, :, ::-1], cv2.COLOR_BGR2HSV)[:, :, 1].astype(np.float32)
        pale = np.clip((lum / np.maximum(local, 1e-4) - 1.0) / max(cl.get('ratio', 1.18) - 1.0, 1e-3), 0, 1)
        pale *= np.clip((cl.get('sat_max', 70) - sat) / 30.0, 0, 1)
        pale = cv2.GaussianBlur(pale, (0, 0), 2.0)
        keep = cl.get('keep', 0.35)         # how much of a patch's excess brightness and greyness stays
        bark = cv2.GaussianBlur(un, (0, 0), 0.03 * un.shape[1])
        ratio = un / np.maximum(bark, 1e-4)
        toned = bark * (1 + (ratio - 1) * keep)
        un = un * (1 - pale[:, :, None]) + toned * pale[:, :, None]
    # algae: green-tinged patches keep their texture but lose most of their green, toward the bark's own colour
    al = r.get('algae')
    if al:
        mean = un.reshape(-1, 3).mean(0)
        green = un[:, :, 1] > al.get('margin', 1.03) * np.maximum(un[:, :, 0], un[:, :, 2])
        g = cv2.GaussianBlur(green.astype(np.float32), (0, 0), 2.0)[:, :, None] * (1 - al.get('keep', 0.3))
        neutral = (un @ LUM)[:, :, None] * (mean / max(float(mean @ LUM), 1e-5))[None, None, :]
        un = un * (1 - g) + neutral * g
    if r.get('shrink'): un = cv2.resize(un, None, fx=1 / r['shrink'], fy=1 / r['shrink'], interpolation=cv2.INTER_AREA); metres_per_px *= r['shrink']
    # square, then seamless both ways
    if r.get('fold'):     # a bark of long streaks breaks at every seam of a quilt: its strip is laid out and back instead, both ways, and wavers slowly, so
        f = r['fold']     # that the streaks run on. `across` and `along`: how often it is laid; `waver`: how far it sways, of its width
        t = np.vstack([un, un[::-1]] * f.get('along', 1)); t = np.hstack([t, t[:, ::-1]] * f.get('across', 1))
        h, w = t.shape[:2]; side = max(h, w); Y, X = np.mgrid[0:side, 0:side].astype(np.float32); two = 2 * math.pi
        sway = f.get('waver', 0.3) * un.shape[1] * (np.sin(two * Y / side) + 0.5 * np.sin(two * (2 * Y / side + 0.3)) + 0.35 * np.sin(two * (3 * Y / side + X / side)))
        slip = f.get('waver', 0.3) * un.shape[0] * 0.6 * (np.sin(two * (X / side + 0.2)) + 0.6 * np.sin(two * (3 * X / side + 0.7)))
        un = cv2.remap(t, np.mod((X * w / side) + sway, w), np.mod((Y * h / side) + slip, h), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        metres_per_px *= w / side
    side = min(un.shape[0], un.shape[1])
    if r.get('grow_to_m') and not r.get('fold'):
        # a tile covering grow_to_m metres of bark at its true scale: quilted from the photographed bark (a trunk photo
        # shows only a band of a few decimetres; a tile that small repeats every few decimetres up and round the trunk)
        g = r['grow_to_m'] / (side * metres_per_px)
        if g > 1:
            q = r.get('quilt', {})
            n = int(round(side * g * (1 + r.get('overlap', 0.12))))
            patch = int(q.get('patch', 0.45) * side)
            un = quilt(un, n, n, patch, max(8, int(q.get('overlap', 0.18) * patch)), seed=q.get('seed', 7), tol=q.get('tol', 0.15))
            side = n
            print(f'quilted to {n} px ({n * metres_per_px:.2f} m before the wrap), patches of {patch} px')
    un = un[:side, :side] if un.shape[0] >= side else un
    if r.get('fold'):
        t = un                                                             # (it closes on itself already)
    else:
        ov = int(r.get('overlap', 0.12) * side)
        t = seam_wrap(un, ov, 1)
        t = seam_wrap(t, ov, 0)
    # colour: an optional white balance to the recipe's mean bark colour (sRGB), then the mean luminance to the target
    if r.get('white_balance'):
        want = srgb_to_lin(np.array(r['white_balance'], np.float32) / 255)
        t *= (want / np.maximum(t.reshape(-1, 3).mean(0), 1e-5))[None, None, :]
    t *= r.get('lum', 0.2) / float((t @ LUM).mean())
    S = int(r.get('size', 1024))
    real = t.shape[1] * metres_per_px   # metres across the tile
    if r.get('crusts'):
        t = crusts(cv2.resize(t.astype(np.float32), (S, S), interpolation=cv2.INTER_AREA), real, r['crusts']); t *= r.get('lum', 0.2) / float((t @ LUM).mean())
    out = cv2.resize(lin_to_srgb(t), (S, S), interpolation=cv2.INTER_AREA)
    dst = os.path.join(ROOT, 'assets', 'bark', r['name'] + '_albedo.png')
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGB').save(dst)
    print(f"bark tile -> {os.path.relpath(dst, ROOT)}  ({S}x{S}; covers {real:.2f} m of bark across: tileWorldSize {real:.2f})")
    if preview:  # 2x2 repeat, to see the wrap
        Image.fromarray((np.tile(out, (2, 2, 1)) * 255).astype(np.uint8)).resize((S, S)).save(preview)


if __name__ == '__main__':
    main()
