"""A bark tile from a scan of a real trunk: its relief and gloss as they were measured, at true scale, in one species' colour.

    python scripts/texture/bark_from_scan.py scripts/texture/recipes/<bark>.json [--preview lit.jpg] [--source <folder>]

Needs Python 3 with opencv-python, numpy and pillow. A photograph knows a bark's colour, not its shape: a dark stain and a
deep furrow look alike in it. Poly Haven and ambientCG have barks that were measured (photogrammetry: many photographs of
one trunk from all sides, solved for its surface) and given away under CC0. This script fetches one, once, into
assets/bark/source/<id>/ (which git ignores), and writes assets/bark/<name>_albedo.png, _normal.png and _roughness.png.

The recipe:
  scan    library ("Poly Haven" or "ambientCG"), id, resolution ("2k", "4k"), metres: the true width and height of what it
          shows. Poly Haven states them; at ambientCG most have none, so say in the note what they were judged from.
          Look at a scan before choosing it. At ambientCG some are "approximated": one photograph, its relief guessed.
  cut     metres: how much bark the tile covers (the species' tileWorldSize); at: [x, y], where in the scan it begins, in
          metres from its upper left corner (left out: the script looks for the place that closes best and prints it);
          join: how wide a band the seam may wander in (metres); turn: true stands it on its head; mirror: true.
          A scan repeats without a seam as it is; a smaller piece of it is closed again along the cheapest path through its
          colour, its height and its slopes at once, so the seam follows a furrow. The tile is square: a scan that is
          narrower or lower than the tile stands in it a whole number of times.
          from: [[x0, y0, x1, y1], ...]: only these parts of the scan (metres), when the rest is a wound, a knot or a cushion
          of moss; the tile is then laid down from pieces of them, `piece`: [wide, high] metres, that lie over one another
          by `lap` metres ([across, up] if its long ridges need more room for a seam up the trunk than across it; Efros and Freeman's image quilting, on colour, height and slopes together); seed: another laying;
          stagger: true: every other column of pieces lies half a piece higher, so that no seam runs level round the trunk.
          strips: [[x0, x1], ...]: for furrowed barks, whose ridges a level seam would cut: the tile is as high as the scan,
          and is laid side by side from upright strips of it, `strip` metres wide and `lap` over one another, each taken
          from between these places across the scan (x1 may pass its right edge), at any height, some of them mirrored.
  mend    [[x, y, r], ...]: round places of the scan (metres) that would look out of every repeat, a burr, a nail, a scar:
          each is covered with the bark that fits best round its edge, along the cheapest seam between r and 1.6 r.
  colour  white_balance: the bark's mean colour, sRGB, whose hue is read off photographs of the species (`photo`, for the
          record), and lum: its mean linear luminance, which no photograph tells for certain (bark reflects 0.08 to 0.35 of the
          light). Or keep: true, alone: the colour stays the one that is there, a photograph of the species itself
          (bark_tile_from_photo.py, from the same recipe), and the scan gives its relief and its gloss only; for smooth barks,
          where no furrow has to lie under its own shadow. Otherwise, as needed:
          even: { metres, tone, tint }: takes blotches wider than so many metres out, by these shares (0 to 1), so that no
          stain or green cushion of that one trunk comes back with every repeat; contrast: 1 as scanned; vivid: 1 as
          scanned, less for a greyer bark; calm: { above, keep }: what is brighter than so many times the median (resin, a crust of lichen, a
          freshly broken flake) keeps only that share of its excess, so that no pale spot comes back with every repeat; below: the same for what is darker; furrow / plate: { colour, share, from, to }: the colour of the lowest or the
          highest bark, by its measured height (from and to are shares of the tile's area, counted from the bottom); dull: the same for the
          least red bark, the weathered crust between a pine's plates (counted from the least red); shade:
          how much of the measured shelter of the furrows (their ambient occlusion) goes into the colour, for no program
          that draws a smooth trunk can work that out.
  relief  strength: 1 as measured. The tile keeps the scan's scale, so its slopes are the bark's own. form: waves wider than so
          many metres are the shape of that one trunk, not of its bark, and are taken out (a hollow would come back with
          every repeat, and the tree has a shape of its own).
  gloss   mean: the roughness, on average, if the measured one is off; spread: 1 as measured.
  store   { colours, relief, gloss }: the tile at a third of its weight: the colour in so many colours of its own (up to 256, palette.py), relief and gloss
          so many texels wide, in steps of three and of two out of 255, whose last bit is noise.
It prints how deep the relief is in millimetres (summed up from the measured slopes) and how well the tile closes.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse, hashlib, json, os, sys, time, urllib.request, zipfile
import numpy as np
import cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bark_relief import LUM, ROOT, blur, lin_to_srgb, relit, slopes, smooth, srgb_to_lin

cv2.setNumThreads(1)


# ---- the scan's files --------------------------------------------------------------

def get(url, path=None, md5=None):
    for attempt in range(4):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'texture-download/1.0'}), timeout=180).read()
            if md5 and hashlib.md5(data).hexdigest() != md5:
                raise IOError('the file arrived damaged')
            break
        except Exception as e:
            if attempt == 3:
                raise
            print('  again:', e); time.sleep(3 * (attempt + 1))
    if not path:
        return data
    with open(path + '.part', 'wb') as f:
        f.write(data)
    os.replace(path + '.part', path)


def fetch(scan, folder):
    """{colour, normal, rough, height, shelter: file} of a scan, downloaded once."""
    own, res = os.path.join(folder, scan['id']), scan.get('resolution', '4k').lower()
    os.makedirs(own, exist_ok=True)
    if scan['library'].lower().replace(' ', '') == 'polyhaven':
        listing, out = os.path.join(own, 'files.json'), {}
        if not os.path.exists(listing):
            get('https://api.polyhaven.com/files/' + scan['id'], listing)
        files = json.load(open(listing, encoding='utf-8'))
        for key, name, kind in (('colour', 'Diffuse', 'jpg'), ('normal', 'nor_gl', 'jpg'), ('rough', 'Rough', 'jpg'), ('height', 'Displacement', 'png'), ('shelter', 'AO', 'jpg')):
            if name not in files:
                continue
            one = files[name][res][kind]
            out[key] = os.path.join(own, one['url'].rsplit('/', 1)[1])
            if not os.path.exists(out[key]):
                print(f"  fetching {os.path.basename(out[key])}, {one['size'] / 1e6:.0f} MB"); get(one['url'], out[key], one.get('md5'))
        return out
    pack = f"{scan['id']}_{res.upper()}-JPG"
    if not any(f.startswith(pack) and f.endswith('.jpg') for f in os.listdir(own)):
        print(f'  fetching {pack}.zip'); path = os.path.join(own, pack + '.zip'); get(f'https://ambientcg.com/get?file={pack}.zip', path)
        with zipfile.ZipFile(path) as z:
            for n in z.namelist():
                if n.lower().endswith('.jpg') and os.path.basename(n) == n:
                    z.extract(n, own)
        os.remove(path)
    names = dict(colour='Color', normal='NormalGL', rough='Roughness', height='Displacement', shelter='AmbientOcclusion')
    return {k: f for k, f in ((k, os.path.join(own, f'{pack}_{v}.jpg')) for k, v in names.items()) if os.path.exists(f)}


def read(path):
    a = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    a = a.astype(np.float32) / (65535 if a.dtype == np.uint16 else 255)
    return a[:, :, 2::-1] if a.ndim == 3 else a


# ---- the piece of it that becomes the tile -----------------------------------------

def scaled(files, wide, high):
    """The scan's maps at the tile's scale. Colour is averaged as light, and a normal as the slope it stands for."""
    size = lambda a: cv2.resize(a, (wide, high), interpolation=cv2.INTER_AREA if a.shape[1] >= wide else cv2.INTER_CUBIC)
    grey = lambda a: a[:, :, 0] if a.ndim == 3 else a
    m = {'colour': np.maximum(size(srgb_to_lin(read(files['colour']))), 0)}
    n = read(files['normal']) * 2 - 1
    n = size(n[:, :, :2] / np.maximum(n[:, :, 2:], 0.12))                                    # (x: to the right, y: up)
    m['slope'] = n.astype(np.float32)
    m['rough'] = size(grey(read(files['rough']))) if 'rough' in files else np.full((high, wide), 0.9, np.float32)
    if 'height' in files:
        m['height'] = size(grey(read(files['height'])))
    if 'shelter' in files:
        m['shelter'] = size(grey(read(files['shelter'])))
    return m


def closed_path(cost):
    """The cheapest way down the rows of `cost` that ends in the column it began in, so that it closes round the tile."""
    rows, cols = cost.shape
    start = np.arange(1, cols - 1, max(1, cols // 28))
    total = np.full((len(start), cols), np.inf, np.float32)
    total[np.arange(len(start)), start] = cost[0, start]
    came = np.zeros((rows, len(start), cols), np.int8)
    side = np.full((len(start), 1), np.inf, np.float32)
    for i in range(1, rows):
        three = np.stack([np.concatenate([side, total[:, :-1]], 1) * 1.0, total, np.concatenate([total[:, 1:], side], 1)])
        came[i] = three.argmin(0) - 1
        total = three.min(0) + cost[i]
    end = total[np.arange(len(start)), start]
    k = int(end.argmin()); at = int(start[k]); path = np.zeros(rows, int)
    for i in range(rows - 1, -1, -1):
        path[i] = at; at += int(came[i, k, at])
    return path, float(end[k]) / rows


def unlike(a, b):
    """How badly two pieces of bark fit on one another, texel by texel: in tone, in height, in slope."""
    tone = np.log(np.maximum(a['colour'] @ LUM, 1e-3)) - np.log(np.maximum(b['colour'] @ LUM, 1e-3))
    c = np.abs(tone) + 0.5 * np.abs(np.arctan(a['slope']) - np.arctan(b['slope'])).sum(2)
    return c + 2.0 * np.abs(a['height'] - b['height']) / a['spread'] if 'height' in a else c


def joined(m, wide, over, axis):
    """Close a piece `wide` + `over` texels along `axis` into a tile of `wide`: its far end is laid over its beginning, and
    the seam between them runs where they differ least."""
    part = lambda s: {k: (v if np.isscalar(v) else np.take(v, s, axis)) for k, v in m.items()}
    first, last = part(range(over)), part(range(wide, wide + over))
    cost = cv2.blur(unlike(first, last), (3, 3))
    path, price = closed_path(cost if axis == 1 else cost.T)
    away = np.arange(over)[None] - path[:, None]
    w = smooth(-2.5, 2.5, away.astype(np.float32))                                           # 1: the beginning itself
    w = w if axis == 1 else w.T
    out = {}
    for k, v in m.items():
        if np.isscalar(v):
            out[k] = v; continue
        f, l, ww = first[k], last[k], w[:, :, None] if v.ndim == 3 else w
        out[k] = np.concatenate([f * ww + l * (1 - ww), np.take(v, range(over, wide), axis)], axis)
    return out, price


def open_path(cost):
    """The cheapest way down the rows of `cost`: the column it takes in each."""
    total = cost.copy(); rows, cols = cost.shape
    for i in range(1, rows):
        p = np.pad(total[i - 1], 1, constant_values=np.inf); total[i] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
    path = np.empty(rows, int); path[-1] = int(total[-1].argmin())
    for i in range(rows - 2, -1, -1):
        a = max(0, path[i + 1] - 1); path[i] = a + int(total[i, a:path[i + 1] + 2].argmin())
    return path


def mended(m, spots, scale):
    """The scan with other bark of its own laid over the `spots`, colour, slopes and all."""
    m = {k: v.copy() for k, v in m.items()}; high, wide = m['rough'].shape; far = int(max(r for _, _, r in spots) * scale * 1.6) + 8
    spots = [(int(round(x * scale)), int(round(y * scale)), int(round(r * scale))) for x, y, r in spots]
    seen = np.sqrt(np.maximum(m['colour'], 0)); seen = np.pad(seen, ((far, far), (far, far), (0, 0)), mode='wrap').astype(np.float32); taken = np.zeros((high, wide), np.uint8)
    for x, y, r in spots:
        for dx in (-wide, 0, wide):
            for dy in (-high, 0, high):
                cv2.circle(taken, (x + dx, y + dy), int(r * 1.3), 1, -1)
    taken = np.pad(taken, far, mode='wrap').astype(np.float32)
    for x, y, r in spots:
        R = int(r * 1.6) + 2; Y, X = np.mgrid[-R:R + 1, -R:R + 1]; ring = np.hypot(X, Y); cx, cy = x % wide + far, y % high + far; view = seen[cy - R:cy + R + 1, cx - R:cx + R + 1]
        w = ((ring > r) & (ring < R)).astype(np.float32); e = np.maximum(cv2.matchTemplate(seen, view, cv2.TM_SQDIFF, mask=np.repeat(w[:, :, None], 3, 2)), 0) / w.sum()
        bad = cv2.matchTemplate(taken, (ring < R).astype(np.float32), cv2.TM_CCORR) > 0.5; e[bad] = np.inf; b, a = np.unravel_index(int(e.argmin()), e.shape)
        # the seam: round the spot, at the radius where the two barks differ least
        turn = np.linspace(0, 2 * np.pi, max(64, int(2 * np.pi * r)), endpoint=False); out = np.arange(r, R); gx, gy = np.cos(turn)[:, None] * out + R, np.sin(turn)[:, None] * out + R
        unlike_ = cv2.blur(np.abs(view - seen[b:b + 2 * R + 1, a:a + 2 * R + 1]).sum(2), (3, 3)); path, _ = closed_path(cv2.remap(unlike_, gx.astype(np.float32), gy.astype(np.float32), cv2.INTER_LINEAR))
        edge = np.interp(np.arctan2(Y, X) % (2 * np.pi), np.append(turn, 2 * np.pi), np.append(out[path], out[path[0]])); keep = smooth(-1.5, 1.5, (ring - edge).astype(np.float32))
        rows, cols = (y + np.arange(-R, R + 1)) % high, (x + np.arange(-R, R + 1)) % wide; frows, fcols = (b - far + np.arange(2 * R + 1)) % high, (a - far + np.arange(2 * R + 1)) % wide
        for v in m.values():
            k = keep[:, :, None] if v.ndim == 3 else keep; v[np.ix_(rows, cols)] = v[np.ix_(rows, cols)] * k + v[np.ix_(frows, fcols)] * (1 - k)
    return m


def felt(m, scale):
    """What the eye goes by in a bark, in three numbers a texel: tone, slope sideways, height, each about -1 to 1."""
    tone = np.log(np.maximum(m['colour'] @ LUM, 1e-3)); f = [(tone - blur(tone, 0.1 * scale)) / 0.35, np.arctan(m['slope'][:, :, 0]) / 0.5]
    f.append((m['height'] - blur(m['height'], 0.1 * scale)) / (m['spread'] * 0.5) if 'height' in m else f[0])
    return np.dstack(f).astype(np.float32)


def upright(m, C, size, scale):
    """The tile laid side by side from upright strips, each as high as the scan, which closes up and down by itself: every
    seam runs along the furrows, and none is cut across."""
    rng = np.random.default_rng(C.get('seed', 1)); lap = int(round(C.get('lap', 0.06) * scale)); k = 4; q = lap // k; step = C['strip'] * scale - lap
    n = max(2, int(round(size / step))); at = [int(round(i * size / n)) for i in range(n + 1)]; wide = m['rough'].shape[1]; kinds = []
    for flip in ((False, True) if C.get('mirrored', True) else (False,)):
        one = {a: (v[:, ::-1] if flip else v) for a, v in m.items() if not np.isscalar(v)}
        if flip:
            one['slope'] = one['slope'] * np.array([-1, 1], np.float32)
        f = felt({**one, **({'spread': m['spread']} if 'spread' in m else {})}, scale); small = cv2.resize(f, (wide // k, size // k), interpolation=cv2.INTER_AREA)
        spans = [(wide - b, wide - a) if flip else (a, b) for a, b in ((int(round(x * scale)) for x in s) for s in C['strips'])]
        kinds.append((one, f, np.fft.rfft(small, axis=0), (small ** 2).sum((0, 2)), spans))
    out = {a: np.zeros((size, size) + v.shape[2:], np.float32) for a, v in kinds[0][0].items()}; laid = np.zeros((size, size, 3), np.float32); used, price = [], []

    def fit(F, power, first, target):                                     # for each place across and each height: how unlike the lap would be
        T = np.fft.rfft(target, axis=0); cols = [(first + j) % F.shape[1] for j in range(target.shape[1])]
        both = np.fft.irfft((np.conj(T) * F[:, cols]).sum((1, 2)), n=target.shape[0]); return ((target ** 2).sum() + power[cols].sum() - 2 * both) / target.size
    for i in range(n):
        x, W = at[i], at[i + 1] - at[i] + lap; here = (x + np.arange(W)) % size; tries = []
        for kind, (_, _, F, power, spans) in enumerate(kinds):
            for a, b in spans:
                for left in range(a // k, max(a // k + 1, (b - W) // k + 1), 2):
                    e = np.zeros(size // k) if i == 0 else fit(F, power, left, cv2.resize(laid[:, here[:lap]], (q, size // k), interpolation=cv2.INTER_AREA))
                    if i == n - 1:
                        e = e + fit(F, power, left + (W - lap) // k, cv2.resize(laid[:, here[-lap:]], (q, size // k), interpolation=cv2.INTER_AREA))
                    place = wide // k - left - W // k if kind else left
                    for l, up in used:                                    # (not the same bark beside itself, nor beside its mirror image)
                        if abs(l - place) < 0.7 * W / k:
                            gap = np.abs((np.arange(size // k) - up + size // k // 2) % (size // k) - size // k // 2); e = e + 0.1 + 1.5 * np.exp(-(gap / (0.16 * size / k)) ** 2)
                    up = int(e.argmin()); tries.append((float(e[up]), kind, left, up))
        tries.sort(); _, kind, left, up = tries[int(rng.integers(0, len(tries)))] if i == 0 else tries[int(rng.integers(0, min(3, len(tries))))]; used.append((wide // k - left - (at[i + 1] - at[i] + lap) // k if kind else left, up))
        maps, f, _, _, _ = kinds[kind]; rows = (np.arange(size) + up * k) % size; cols = (left * k + np.arange(W)) % wide; new = f[rows][:, cols]; keep = np.zeros((size, W), np.float32)
        if i:
            cost = cv2.blur(np.abs(new - laid[:, here]).sum(2), (3, 3)); path, c = closed_path(cost[:, :lap]); price.append(c)
            keep = smooth(1.5, -1.5, (np.arange(W)[None] - path[:, None]).astype(np.float32))
            if i == n - 1:
                path, c = closed_path(cost[:, -lap:]); price.append(c); keep = np.maximum(keep, smooth(-1.5, 1.5, (np.arange(W)[None] - (W - lap) - path[:, None]).astype(np.float32)))
        for a, v in out.items():
            z = keep[:, :, None] if v.ndim == 3 else keep; v[:, here] = v[:, here] * z + maps[a][rows][:, cols] * (1 - z)
        laid[:, here] = laid[:, here] * keep[:, :, None] + new * (1 - keep[:, :, None])
    return out, max(price)


def quilted(m, C, high, wide, scale):
    """`high` x `wide` texels of bark, laid down from pieces of the scan's clean parts: each piece one of those that fit best
    on what lies there already, joined to it along the cheapest cut."""
    rng = np.random.default_rng(C.get('seed', 1)); W, H = (int(round(k * scale)) for k in C['piece']); over = C.get('lap', 0.08); lap, lip = (int(round(q * scale)) for q in (over if isinstance(over, list) else (over, over))); k = 4
    feel = felt(m, scale); parts = []
    for x0, y0, x1, y1 in C['from']:
        a, b, c, d = (int(round(q * scale)) for q in (x0, y0, x1, y1))
        assert c - a >= W and d - b >= H, 'a clean part is smaller than a piece'
        cols, rows = np.arange(a, c), np.arange(b, d); take = lambda v: np.take(np.take(v, rows, 0, mode='wrap'), cols, 1, mode='wrap')
        f = take(feel); parts.append(({q: take(v) for q, v in m.items() if not np.isscalar(v)}, f, cv2.resize(f, ((c - a) // k, (d - b) // k), interpolation=cv2.INTER_AREA)))
    down, across = max(1, -(-(high - lip) // (H - lip))), max(1, -(-(wide - lap) // (W - lap)))
    low = (H - lip) // 2 if C.get('stagger') else 0; down += 1 if low else 0; big = (down * (H - lip) + lip + low, across * (W - lap) + lap); out = {q: np.zeros(big + v.shape[2:], np.float32) for q, v in parts[0][0].items()}
    laid, have = np.zeros(big + (3,), np.float32), np.zeros(big, np.float32); used = [np.zeros(p[2].shape[:2], np.float32) for p in parts]
    for first in range(across if low else down):
        for second in range(down if low else across):
            i, j = (second, first) if low else (first, second); y, x = i * (H - lip) + low * (1 - j % 2), j * (W - lap); here = np.s_[y:y + H, x:x + W]; small = (W // k, H // k); fits = []
            t = cv2.resize(laid[here], small, interpolation=cv2.INTER_AREA); w = np.repeat((cv2.resize(have[here], small, interpolation=cv2.INTER_AREA) > 0.5).astype(np.float32)[:, :, None], 3, 2)
            for n, (_, _, f) in enumerate(parts):
                e = cv2.matchTemplate(f, t, cv2.TM_SQDIFF, mask=w) if w.any() else np.zeros((f.shape[0] - small[1] + 1, f.shape[1] - small[0] + 1), np.float32)
                e = np.maximum(e, 0) / max(1.0, float(w.sum())); worn = used[n][:e.shape[0], :e.shape[1]]                        # (bark laid down already is taken again last)
                fits += [(e[a, b] + 0.35 * worn[a, b], n, a, b) for a, b in np.argwhere(e + 0.35 * worn <= np.partition((e + 0.35 * worn).ravel(), min(12, e.size - 1))[min(12, e.size - 1)])]
            fits.sort(key=lambda q: q[0]); _, n, a, b = fits[int(rng.integers(0, min(len(fits), 6 if w.any() else len(fits))))] if w.any() else (0, *(lambda n: (n, int(rng.integers(0, parts[n][2].shape[0] - small[1] + 1)), int(rng.integers(0, parts[n][2].shape[1] - small[0] + 1))))(int(rng.integers(0, len(parts)))))
            maps, f, _ = parts[n]; b1, a1 = min(b * k, f.shape[1] - W), min(a * k, f.shape[0] - H); new = np.s_[a1:a1 + H, b1:b1 + W]
            r0, r1, c0, c1 = max(0, a - small[1] // 2), a + small[1] // 2, max(0, b - small[0] // 2), b + small[0] // 2; used[n][r0:r1, c0:c1] += 1
            cost = np.abs(f[new] - laid[here]).sum(2); keep = np.zeros((H, W), np.float32)
            if j:
                keep = np.maximum(keep, smooth(1.5, -1.5, (np.arange(W)[None] - open_path(cv2.blur(cost, (3, 3))[:, :lap])[:, None]).astype(np.float32)))
            if i:
                keep = np.maximum(keep, smooth(1.5, -1.5, (np.arange(H)[:, None] - open_path(cv2.blur(cost, (3, 3))[:lip].T)[None]).astype(np.float32)))
            keep = keep * have[here] if low else keep
            for q, v in out.items():
                z = keep[:, :, None] if v.ndim == 3 else keep; v[here] = v[here] * z + maps[q][new] * (1 - z)
            laid[here] = laid[here] * keep[:, :, None] + f[new] * (1 - keep[:, :, None]); have[here] = 1
    return {q: v[low:low + high, :wide] for q, v in out.items()}


def cut(m, r, size, scale):
    """The tile, `size` texels square, out of the whole scan at `scale` texels a metre."""
    C = r.get('cut', {}); high, wide = m['rough'].shape; over = int(round(C.get('join', 0.12) * scale))
    m = {**m, 'spread': float(m['height'].std() * 2 + 1e-6)} if 'height' in m else m
    if 'strips' in C:
        assert high == size, 'strips: the tile has to be as high as the scan (cut.metres)'
        return upright(m, C, size, scale)
    if 'from' in C:
        more = quilted(m, C, size + over, size + over, scale)
        if 'spread' in m:
            more['spread'] = m['spread']
        more, a = joined(more, size, over, 1); more, b = joined(more, size, over, 0)
        return more, max(a, b)
    whole = [abs(size - n * round(size / n)) <= 0.02 * size and round(size / n) >= 1 for n in (high, wide)]   # (closes by itself)

    def piece(x, y, maps, k=1):
        S, O = size // k, over // k
        rows = np.arange(S + (0 if whole[0] else O)) + y; cols = np.arange(S + (0 if whole[1] else O)) + x
        out = {q: (v if np.isscalar(v) else np.take(np.take(v, rows, 0, mode='wrap'), cols, 1, mode='wrap')) for q, v in maps.items()}
        price = []
        if not whole[1]:
            out, p = joined(out, S, O, 1); price.append(p)
        if not whole[0]:
            out, p = joined(out, S, O, 0); price.append(p)
        return out, max(price, default=0.0)

    if all(whole):
        at = [int(round(c * scale)) for c in C.get('at', [0, 0])]
    elif 'at' in C:
        at = [int(round(c * scale)) for c in C['at']]
    else:                                                                                     # look for the best place, on a small copy
        k = 4; small = {q: (v if np.isscalar(v) else cv2.resize(v, (wide // k, high // k), interpolation=cv2.INTER_AREA)) for q, v in m.items()}
        tries = [(piece(x, y, small, k)[1], x * k, y * k) for x in ([0] if whole[1] else range(0, wide // k, max(1, wide // k // 14))) for y in ([0] if whole[0] else range(0, high // k, max(1, high // k // 14)))]
        price, *at = min(tries)
        print(f'  the best place to cut: "at": [{at[0] / scale:.3f}, {at[1] / scale:.3f}]')
    return piece(at[0], at[1], m)


# ---- its colour --------------------------------------------------------------------

def shelter_of(z, mm):
    """How much of the open sky each texel of a height field (millimetres) sees, 0 to 1 (its horizon in eight directions)."""
    seen = np.zeros_like(z)
    for a in range(8):
        dx, dy = np.cos(a * np.pi / 4), np.sin(a * np.pi / 4); horizon = np.zeros_like(z)
        for far in (1, 2, 3, 5, 8, 12, 18, 27):
            ix, iy = int(round(dx * far)), int(round(dy * far))
            horizon = np.maximum(horizon, (np.roll(z, (-iy, -ix), (0, 1)) - z) / (mm * np.hypot(ix, iy)))
        seen += 1 - horizon / np.sqrt(1 + horizon ** 2)
    return seen / 8


def ranked(a):
    """Each texel's place among all of the tile's, 0 (lowest) to 1."""
    order = np.empty(a.size, np.float32); order[np.argsort(a, axis=None)] = np.linspace(0, 1, a.size, dtype=np.float32)
    return order.reshape(a.shape)


def evened(col, E, scale):
    """A bark's colour without its blotches (`even`): wider than E.metres, by the shares E.tone and E.tint."""
    s = E['metres'] * scale / 2; col = np.maximum(col, 1e-4); low = blur(np.log(col @ LUM), s)
    col = col * np.exp(-E.get('tone', 0.7) * (low - low.mean()))[:, :, None]; tint = col / (col @ LUM)[:, :, None]
    return col * (tint.reshape(-1, 3).mean(0) / np.maximum(blur(tint, s), 1e-3)) ** E.get('tint', 0.8)


def grade(m, rank, C, scale):
    """The scan's colour, brought to the species'."""
    col = np.maximum(m['colour'], 1e-4); E = C.get('even')
    if E:
        col = evened(col, E, scale)
    y = col @ LUM; tint = col / y[:, :, None]; mean = tint.reshape(-1, 3).mean(0)
    tint = np.maximum(mean + (tint - mean) * C.get('vivid', 1.0), 0.02)
    mid = float(np.median(y)); y = mid * (y / mid) ** C.get('contrast', 1.0)
    if 'calm' in C:
        top = C['calm']['above'] * mid; over = np.maximum(y / top, 1); keep = C['calm'].get('keep', 0.4)
        tint = mean + (tint - mean) * (over ** (keep - 1))[:, :, None]; y = y * over ** (keep - 1)
        if 'below' in C['calm']:
            y = y * np.minimum(y / (C['calm']['below'] * mid), 1) ** (keep - 1)
    col = tint * (y / np.maximum(tint @ LUM, 1e-4))[:, :, None]
    want = srgb_to_lin(np.array(C['white_balance'], np.float32) / 255)
    col = col * (want / np.maximum(col.reshape(-1, 3).mean(0), 1e-5))                          # the mean hue ...
    for key, low in (('furrow', True), ('plate', False), ('dull', True)):
        if key in C:
            F = C[key]; w = smooth(F['from'], F['to'], rank if key != 'dull' else ranked(blur(np.log(tint[:, :, 0] / np.maximum(tint[:, :, 1], 1e-3)), 0.004 * scale))); w = (1 - w if low else w)[:, :, None] * F.get('share', 0.6)
            aim = srgb_to_lin(np.array(F['colour'], np.float32) / 255); is_now = (col * w).reshape(-1, 3).sum(0) / max(1e-6, float(w.sum()))
            col = col * (1 + w * (aim / np.maximum(is_now, 1e-5) - 1))
    if C.get('shade', 0) and 'shelter' in m:
        col = col * (np.clip(m['shelter'], 0.05, 1) ** C['shade'])[:, :, None]
    return np.clip(col * (C['lum'] / float((col @ LUM).mean())), 0, 1)                         # ... and the mean brightness


def summed(slope, mm):
    """The height, in millimetres, whose slopes these are (Frankot and Chellappa: on the tile's spectrum, so it wraps)."""
    h, w = slope.shape[:2]; fy, fx = 2j * np.pi * np.fft.fftfreq(h)[:, None], 2j * np.pi * np.fft.rfftfreq(w)[None]
    X, Y = np.fft.rfft2(-slope[:, :, 0]), np.fft.rfft2(slope[:, :, 1]); d = np.abs(fx) ** 2 + np.abs(fy) ** 2; d[0, 0] = 1
    return np.fft.irfft2((np.conj(fx) * X + np.conj(fy) * Y) / d, s=(h, w)).astype(np.float32) * mm


def closes(a):
    """How much a picture jumps across its own edges, against the jumps between neighbours inside it (about 1: no seam)."""
    a = a if a.ndim == 3 else a[:, :, None]; inside = lambda ax: float(np.abs(np.diff(a, axis=ax)).mean())
    return float(np.abs(a[:, 0] - a[:, -1]).mean()) / inside(1), float(np.abs(a[0] - a[-1]).mean()) / inside(0)


# ---- all together ------------------------------------------------------------------

def make(r, folder):
    S, size = r['scan'], r.get('size', 1024); metres = r.get('cut', {}).get('metres', min(S['metres']))
    scale = size / metres; wide, high = (int(round(k * scale)) for k in S['metres'])
    # (a scan that fits into the tile a whole number of times, or nearly, does so exactly)
    wide, high = (size // max(1, round(size / k)) if abs(size - k * max(1, round(size / k))) <= 0.02 * size else k for k in (wide, high))
    m = scaled(fetch(S, folder), wide, high); form = r.get('relief', {}).get('form')
    if 'mend' in r:
        m = mended(m, r['mend'], scale)
    if form:
        s = form * scale / 5.3; m['slope'] = m['slope'] - blur(m['slope'], s)                 # (a wave of that width loses half its height)
        if 'height' in m:
            m['height'] = m['height'] - blur(m['height'], s)
    if {'from', 'strips'} & set(r.get('cut', {})) and 'even' in r['colour']:                                  # (before its pieces are laid, or each would bring a tone of its own)
        m['colour'] = evened(m['colour'], r['colour']['even'], scale)
    m, price = cut(m, r, size, scale)
    m.pop('spread', None); mm = 1000 / scale
    if r.get('cut', {}).get('turn'):
        m = {k: v[::-1, ::-1] for k, v in m.items()}; m['slope'] = -m['slope']
    if r.get('cut', {}).get('mirror'):
        m = {k: v[:, ::-1] for k, v in m.items()}; m['slope'] = m['slope'] * np.array([-1, 1], np.float32)
    m = {k: np.ascontiguousarray(v) for k, v in m.items()}
    z = summed(m['slope'], mm); height = m.get('height', z)
    if 'shelter' not in m:
        m['shelter'] = shelter_of(z, mm)
    near = height - blur(height, 0.08 * scale)                                                # (height over its own surroundings)
    rank = ranked(near)
    if r['colour'].get('keep'):
        path = os.path.join(ROOT, 'assets', 'bark', r['name'] + '_albedo.png'); col = srgb_to_lin(read(path)); assert col.shape[0] == size, 'the colour there has another size'
    else:
        col = grade(m, rank, r['colour'], scale)
    k = r.get('relief', {}).get('strength', 1.0); n = np.dstack([m['slope'] * k, np.ones((size, size), np.float32)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    G = r.get('gloss', {}); rough = m['rough']; mean = float(rough.mean()); rough = np.clip(G.get('mean', mean) + (rough - mean) * G.get('spread', 1.0), 0.2, 1)
    own = z - blur(z, 0.05 * scale); tilt = np.degrees(np.arccos(np.clip(n[:, :, 2], 0, 1)))
    print(f"  {size} texels for {metres:.2f} m; relief {k * (np.percentile(own, 99) - np.percentile(own, 1)):.1f} mm from the furrows' floors to the ridges; slopes {np.median(tilt):.0f} degrees in the middle, {np.percentile(tilt, 95):.0f} at the walls; "
          f"luminance {float((col @ LUM).mean()):.3f}; roughness {rough.mean():.2f}")
    a, b = closes(np.log(np.maximum(col, 1e-3))), closes(n)
    print(f'  across the edges, against inside: colour {a[0]:.2f} side to side, {a[1]:.2f} up and down; slopes {b[0]:.2f}, {b[1]:.2f}' + (f'; the seam costs {price:.2f}' if price else '; the scan closes by itself'))
    return col, n, rough


def save(name, col, n, rough, folder, keep=False):
    for what, a in (('albedo', lin_to_srgb(col)), ('normal', n * 0.5 + 0.5), ('roughness', rough))[1 if keep else 0:]:
        path = os.path.join(folder, f'{name}_{what}.png')
        Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path, optimize=True)
        print(f'  {os.path.basename(path)}  {os.path.getsize(path) / 1e6:.2f} MB')


def light(name, col, n, rough, folder, how):
    """The finished tile stored lightly (`store`): the relief is made smaller as slopes, or its steep edges would sink."""
    import palette
    a = (np.clip(lin_to_srgb(col), 0, 1) * 255 + 0.5).astype(np.uint8); own = palette.means(a.reshape(-1, 3), how['colours'], False); own = own[np.argsort(own @ LUM)]; colour = Image.fromarray(palette.spread(a, own), 'P'); colour.putpalette(list(own.ravel()) + [0] * (768 - own.size))
    small = lambda m, k: cv2.resize(m, (how[k], how[k]), interpolation=cv2.INTER_AREA); s = np.dstack([small(n[:, :, :2] / np.maximum(n[:, :, 2:], 0.12), 'relief'), np.ones((how['relief'],) * 2, np.float32)]); s /= np.linalg.norm(s, axis=2, keepdims=True)
    relief = Image.fromarray(np.clip(np.round(s * 127.5 / 3) * 3 + 128, 0, 255).astype(np.uint8)); gloss = Image.fromarray(np.clip(np.round(small(np.float32(rough), 'gloss') * 127.5) * 2, 0, 255).astype(np.uint8), 'L')
    for what, im in (('albedo', colour), ('normal', relief), ('roughness', gloss)):
        path = os.path.join(folder, f'{name}_{what}.png'); im.save(path, optimize=True); print(f'  {os.path.basename(path)}  {im.width} texels, {os.path.getsize(path) / 1e6:.2f} MB')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('recipe')
    ap.add_argument('--preview', help='also save the finished bark in a low sun from the left and from the right')
    ap.add_argument('--source', default=os.path.join(ROOT, 'assets', 'bark', 'source'), help='where the scans are kept')
    ap.add_argument('--into', default=os.path.join(ROOT, 'assets', 'bark'), help='where the three maps go')
    ap.add_argument('--dry', action='store_true', help='only the preview: write no maps')
    o = ap.parse_args(); r = json.load(open(o.recipe, encoding='utf-8'))
    col, n, rough = make(r, o.source)
    if not o.dry:
        os.makedirs(o.into, exist_ok=True); light(r['name'], col, n, rough, o.into, r['store']) if 'store' in r else save(r['name'], col, n, rough, o.into, r['colour'].get('keep', False))
    if o.preview:
        low = np.tan(np.radians(25)); both = [relit(col, n, (x, 0.25, low)) for x in (-1, 1)]
        Image.fromarray((lin_to_srgb(np.concatenate(both, 1)) * 255 + 0.5).astype(np.uint8)).save(o.preview, quality=92)


if __name__ == '__main__':
    main()
