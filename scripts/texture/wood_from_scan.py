"""A seamless tile of bare weathered wood, sewn from a scan of a real dead trunk: its cracks and fibres as they were measured.

    python scripts/texture/wood_from_scan.py scripts/texture/recipes/<wood>.json [--source <folder>] [--preview lit.jpg] [--dry]

Needs Python 3 with numpy, scipy, opencv-python and pillow. Wood that has lost its bark is a matter of millimetres: fibres
the wind has etched, checks that open and close along the grain. A photograph shows them as light and dark, which is not their
depth; a trunk measured by photogrammetry (many photographs from all sides, solved for its surface) has them as slopes. Such
trunks are given away under CC0, but not as tiles: their picture is a map of the trunk's skin, cut apart and laid out. This
script takes stretches of that map at their true size, turns them so that the grain runs up, and sews them into a tile that
closes on itself both ways. It writes assets/bark/<name>_albedo.png, _normal.png and _roughness.png. The same recipe gives
the same files.

The recipe:
  scan     id of a scanned trunk at Poly Haven, resolution, format (png, or jpg for the largest); metres: how much of the trunk the map's whole width measures (its
           triangles' areas in space against those on the map say it)
  from     [{ box: [x0, y0, x1, y1], turn, not }]: the stretches to take, as shares of the map; turn: quarter turns against the
           clock until the grain runs up; not: [[x0, y0, x1, y1], ...], shares of the turned stretch: what lies on it or
           sticks in it (leaves, twigs) and holes the cameras did not see into (--stretches shows them, with a grid)
  metres, size    the tile and its texels
  piece    [wide, high] metres of a piece; lap: [side by side, end on end], how far pieces lie over one another; calm: 0..1, how
           striking a spot (a knot, a gouge) may be, for whatever the eye knows again gives the repeat away; sharp: 0..1, the share of the scan left out because
           the cameras saw it badly; seed
  level    metres: undulations wider than this belong to that one trunk, not to the wood: out of the relief and the colour
  colour   silver, gold: the sRGB colours of bleached and of sheltered wood, read off photographs of the species; share: how
           much of it is golden, spread: how far the two lie apart (the scan's own play of warm and cold decides where);
           contrast: of light and dark, 1 as scanned; shade: how much of the measured shelter of the cracks goes into the
           colour; lum: the tile's mean linear luminance
  silk     [tone, relief] metres: hard, clean wood (a pine's of the high desert) is not blotched as a trunk on a forest floor is; its colour and its shallow
           relief are drawn out so far along the grain, its cracks stay as they are
  fibre    { url, page, license, mm: millimetres to the photograph's pixel, from: [[x0, y0, x1, y1], ...] pixels, light: "left" or "right", ridge: mm, colour,
           slope, steep }: the species' own finest grooves, from a photograph taken close by in a low sun that shone across them. In such light a groove's two sides
           differ because they face the sun or turn from it: light and dark are its SLOPES there, not its height, so slopes is what they are taken for: `slope` for
           each unit of light (the tangent of the sun's height over the wood), `steep` times, and `colour`: how much of it is colour all the same. Only what is
           finer than `ridge` is taken, straightened along the grain and sewn into the tile as the scan's pieces are
  relief   strength: 1 as measured
  gloss    mean: the roughness on average, spread: 1 as measured

How it sews: a piece is laid where the tile is still bare, over the rims of what lies there. Among many places in the scan,
each used once before any is used twice (then in the mirror), it takes one that fits, and between old and new it finds the
cheapest cut of all (a minimum cut through the net of texels: Kwatra et al. 2003), on tone and slopes together. A cut along
the grain is cheap and one across it dear, so pieces do not end in a line but in fingers, fibre by fibre.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse, json, os, sys, urllib.request
import numpy as np
import cv2
from PIL import Image
from scipy import sparse
from scipy.sparse import csgraph
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bark_relief import LUM, ROOT, blur, lin_to_srgb, slopes, smooth, srgb_to_lin

cv2.setNumThreads(1)
Image.MAX_IMAGE_PIXELS = None


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'texture-download/1.0'}), timeout=300).read()


def fetch(scan, folder):
    """The trunk's colour, normals and roughness, downloaded once."""
    own, out = os.path.join(folder, scan['id']), {}
    os.makedirs(own, exist_ok=True); files = None
    for key, name, short in (('colour', 'Diffuse', 'diff'), ('normal', 'nor_gl', 'nor_gl'), ('rough', 'Rough', 'rough')):
        kind = scan.get('format', 'png'); path = os.path.join(own, f"{scan['id']}_{short}_{scan['resolution']}.{kind}")
        if not os.path.exists(path):
            files = files or json.loads(get('https://api.polyhaven.com/files/' + scan['id'])); one = files[name][scan['resolution']][kind]
            print(f"  fetching {os.path.basename(path)}, {one['size'] / 1e6:.0f} MB"); open(path, 'wb').write(get(one['url']))
        out[key] = path
    return out


def picture(path):
    a = np.asarray(Image.open(path)).astype(np.float32); a /= 65535 if a.max() > 255 else 255
    return a[:, :, :3] if a.ndim == 3 else a


def turned(m, k):
    """A stretch turned by k quarter turns against the clock, its slopes with it."""
    s = np.rot90(m['slope'], k); x, y = s[:, :, 0], s[:, :, 1]
    s = {0: (x, y), 1: (-y, x), 2: (-x, -y), 3: (y, -x)}[k % 4]
    return {'colour': np.rot90(m['colour'], k).copy(), 'slope': np.dstack(s).copy(), 'rough': np.rot90(m['rough'], k).copy(), 'ok': np.rot90(m['ok'], k).copy()}


def mirrored(m):
    return {**{k: v[:, ::-1].copy() for k, v in m.items() if k != 'slope'}, 'slope': (m['slope'][:, ::-1] * np.array([-1, 1], np.float32)).copy()}


def soft(a, s):
    return cv2.GaussianBlur(a, (0, 0), s, borderType=cv2.BORDER_REFLECT)


def under(a, w, s):
    """The mean of `a` round each texel, of what counts (w) alone."""
    n = np.maximum(soft(w, s), 1e-3)
    return np.dstack([soft(a[:, :, k] * w, s) / n for k in range(a.shape[2])]) if a.ndim == 3 else soft(a * w, s) / n


def stretches(R, files):
    """The stretches of the scan at the tile's scale: grain up, level, evenly lit, and what may be taken of each."""
    S = R['scan']; col, nor, rgh = (picture(files[k]) for k in ('colour', 'normal', 'rough')); n = col.shape[0]
    px = R['size'] / R['metres']; k = px * S['metres'] / n                                       # (tile texels a scan texel)
    out = []
    for F in R['from']:
        x0, y0, x1, y1 = (int(v * n) for v in F['box']); cut = np.s_[y0:y1, x0:x1]; size = (int((x1 - x0) * k), int((y1 - y0) * k))
        small = lambda a: cv2.resize(a.copy(), size, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
        v = nor[cut] * 2 - 1
        m = {'colour': np.maximum(small(srgb_to_lin(col[cut])), 1e-4), 'slope': small(v[:, :, :2] / np.maximum(v[:, :, 2:], 0.15)), 'rough': small(rgh[cut] if rgh.ndim == 2 else rgh[cut][:, :, 0]), 'ok': np.ones(size[::-1], np.float32)}
        m = turned(m, F.get('turn', 0)); H, W = m['ok'].shape
        for a, b, c, d in F.get('not', []):
            m['ok'][int(b * H):int(d * H), int(a * W):int(c * W)] = 0
        w = m['ok']; s = R['level'] * px / 2
        m['slope'] = m['slope'] - under(m['slope'], w, s)
        y = m['colour'] @ LUM; m['tone'] = np.log(y) - under(np.log(y), w, s)
        warm = np.log(m['colour'][:, :, 0] / m['colour'][:, :, 2]); m['warm'] = warm - under(warm, w, s)
        m['ok'] = m['ok'] > 0.98; out.append(m)
    return out, px


def striking(m, px):
    """How much a spot stands out from the wood round it: rough places, dark or pale ones."""
    return soft((m['slope'] ** 2).sum(2), 0.008 * px) ** 0.5 + 0.8 * np.abs(soft(m['tone'], 0.006 * px))


def sharp(m, px):
    """How much fine detail a spot has: the cameras did not see every side of the trunk equally well."""
    return soft((m['tone'] - soft(m['tone'], 1.1)) ** 2, 0.02 * px) ** 0.5


def poor(m, px, limits):
    return ((striking(m, px) > limits[0]) | (sharp(m, px) < limits[1])) & m['ok']


def limits_of(R, parts, px):
    every = lambda f: np.concatenate([f(m, px)[m['ok']][::7] for m in parts]); return float(np.quantile(every(striking), R.get('calm', 0.95))), float(np.quantile(every(sharp), R.get('sharp', 0.25)))


def cheapest(cost, old, new, along, ends):
    """Which texels stay old (True) where `old` must and `new` must not: the minimum cut. A cut along the grain costs `along` as much as one across it, and that is dearer or cheaper by `ends`."""
    H, W = cost.shape; at = np.arange(H * W).reshape(H, W); S, T = H * W, H * W + 1; c = np.maximum(1, np.round(cost * 1000)).astype(np.int64)
    a = np.concatenate([at[:, :-1].ravel(), at[:-1].ravel()]); b = np.concatenate([at[:, 1:].ravel(), at[1:].ravel()])
    w = np.concatenate([np.maximum(1, (c[:, :-1] + c[:, 1:]) * along).astype(np.int64).ravel(), np.maximum(1, (c[:-1] + c[1:]) * ends[:-1]).astype(np.int64).ravel()]); big = 10 ** 8
    so, tn = at[old], at[new]; I = np.concatenate([a, b, np.full(len(so), S), tn]); J = np.concatenate([b, a, so, np.full(len(tn), T)]); V = np.concatenate([w, w, np.full(len(so), big), np.full(len(tn), big)])
    g = sparse.csr_matrix((np.minimum(V, big).astype(np.int32), (I, J)), shape=(H * W + 2, H * W + 2)); f = csgraph.maximum_flow(g, S, T); left = g - f.flow; left.data[left.data < 0] = 0; left.eliminate_zeros()
    seen = np.zeros(H * W + 2, bool); seen[csgraph.breadth_first_order(left, S, directed=True, return_predecessors=False)] = True
    return seen[:-2].reshape(H, W), f.flow_value / 1000


def drawn(a, s):
    """Drawn out along the grain, s texels either way; it wraps."""
    f = np.fft.rfftfreq(a.shape[0])[:, None]; return np.fft.irfft(np.fft.rfft(a, axis=0) * np.exp(-2 * (np.pi * s * f) ** 2), n=a.shape[0], axis=0).astype(np.float32)


def fibres(h, w, px, rng):
    """Where fibres like to end: bundles some millimetres wide, each cheap to cut at heights of its own."""
    out, x = np.empty((h, w), np.float32), 0; y = np.arange(h)
    while x < w:
        wide = max(1, int(rng.uniform(0.002, 0.010) * px)); out[:, x:x + wide] = (0.12 + 1.6 * np.abs(((y / (rng.uniform(0.05, 0.11) * px) + rng.uniform(0, 1)) % 1) * 2 - 1))[:, None]; x += wide
    return out


def sewn(R, parts, px):
    """Lays the tile, piece by piece in staggered rows. Returns all maps, sewn."""
    N = R['size']; q = max(1, N // 512); n = N // q; rng = np.random.default_rng(R.get('seed', 1)); few = lambda a: cv2.resize(a, (a.shape[1] // q, a.shape[0] // q), interpolation=cv2.INTER_AREA)
    limits, src = limits_of(R, parts, px), []
    for m in parts:
        for twin in (False, True):
            t = mirrored(m) if twin else m; e = poor(t, px, limits)
            src.append(dict(full=t, feel=np.dstack([few(t['tone']) / 0.35, few(np.arctan(t['slope'][:, :, 0])) / 0.4, few(np.arctan(t['slope'][:, :, 1])) / 0.5, few(t['warm']) / 0.2]).astype(np.float32), bad=few(np.where(t['ok'], e.astype(np.float32), 8)), used=np.zeros((t['tone'].shape[0] // q, t['tone'].shape[1] // q), np.float32), twin=twin))
    for i in range(0, len(src), 2):
        src[i]['other'], src[i + 1]['other'] = src[i + 1], src[i]
    w, h = (int(v * px / q) for v in R['piece']); lw, lh = (int(v * px / q) for v in R['lap']); across, down = max(1, round(n / (w - lw))), max(1, round(n / (h - lh)))
    label = np.full((n, n), -1, int); feel = np.zeros((n, n, 4), np.float32); laid = []
    order = [(i, j) for j in range(down) for i in range(across)]
    for i, j in order:
        x, y = round(i * n / across) + int(rng.integers(-lw // 5, lw // 5 + 1)), round((j + (0.5 * (i % 2))) * n / down) + int(rng.integers(-lh // 5, lh // 5 + 1)); iy, ix = np.broadcast_arrays(np.arange(y, y + h)[:, None] % n, np.arange(x, x + w)[None] % n); old = label[iy, ix] >= 0; here = feel[iy, ix]; fits = []
        for k in range(R.get('tries', 1500)):
            s = src[int(rng.integers(len(src)))]; H, W = s['used'].shape
            if H < h or W < w:
                continue
            a, b = int(rng.integers(0, H - h + 1)), int(rng.integers(0, W - w + 1)); cut = np.s_[a:a + h:3, b:b + w:3]; o3 = old[::3, ::3]; miss = np.abs(s['feel'][cut] - here[::3, ::3]).sum(2)
            fits.append(((float(miss[o3].mean()) if o3.any() else 0) + 25 * float(s['bad'][cut].mean()) + 7 * float(s['used'][cut].mean()) + (0.3 if s['twin'] else 0), k, s, a, b))
        fits.sort(key=lambda t: t[:2]); best = None
        for _, _, s, a, b in fits[:4]:
            f, bad = s['feel'][a:a + h, b:b + w], s['bad'][a:a + h, b:b + w]; cost = cv2.blur(np.abs(f - here).sum(2), (3, 3)) + 0.03; edge = np.ones((h, w), bool); edge[1:-1, 1:-1] = False; must, fresh = old & (edge | (bad > 4)), ~old
            if not fresh.any():
                fresh[int(h * 0.35):int(h * 0.65), int(w * 0.35):int(w * 0.65)] = True; must &= ~fresh
            stays, price = cheapest(cost, must, fresh, R.get('along', 0.07), fibres(h, w, px / q, rng)) if must.any() else (np.zeros((h, w), bool), 0.0); price = price / (h + w) + 25 * float(bad[~stays].mean()) + 7 * float(s['used'][a:a + h, b:b + w][~stays].mean())
            if best is None or price < best[0]:
                best = (price, s, a, b, stays)
        price, s, a, b, stays = best; take = ~stays; label[iy[take], ix[take]] = len(laid); feel[iy[take], ix[take]] = s['feel'][a:a + h, b:b + w][take]
        s['used'][a:a + h, b:b + w][take] += 1; s['other']['used'][:, ::-1][a:a + h, b:b + w][take] += 1   # (taken: for itself and for its mirror image)
        laid.append((s['full'], a * q, b * q, y * q, x * q, h * q, w * q)); print(f'  piece {len(laid)} of {len(order)}{" (mirrored)" if s["twin"] else ""}: seam {price:.2f}', flush=True)
    label[label < 0] = 0
    out = {k: np.zeros((N, N) + v.shape[2:], np.float32) for k, v in laid[0][0].items() if k in ('tone', 'warm', 'slope', 'rough')}; total = np.zeros((N, N), np.float32)
    for i, (m, a, b, y, x, h, w) in enumerate(laid):
        mask = np.tile((label == i).astype(np.float32), (3, 3)); mask = cv2.GaussianBlur(cv2.resize(mask, (3 * N, 3 * N), interpolation=cv2.INTER_LINEAR)[N - 8:2 * N + 8, N - 8:2 * N + 8], (0, 0), 0.8)[8:-8, 8:-8]
        iy, ix = np.arange(y, y + h)[:, None] % N, np.arange(x, x + w)[None] % N; v = mask[iy, ix]; total[iy, ix] += v
        for k in out:
            out[k][iy, ix] += (m[k][a:a + h, b:b + w] * (v[:, :, None] if m[k].ndim == 3 else v)).astype(np.float32)
    total = np.maximum(total, 1e-3)
    return {k: v / (total[:, :, None] if v.ndim == 3 else total) for k, v in out.items()}


def fibres_of(F, folder):
    """The clean parts of the close photograph, their grain straightened upright: how much lighter each pixel is than the wood round it, finer than `ridge`."""
    path = os.path.join(folder, 'wood', os.path.basename(os.path.dirname(F['url'])) + os.path.splitext(F['url'])[1]); os.makedirs(os.path.dirname(path), exist_ok=True)
    if not os.path.exists(path):
        open(path, 'wb').write(get(F['url']))
    im = np.log(np.maximum(srgb_to_lin(np.asarray(Image.open(path).convert('RGB'), np.float32) / 255) @ LUM, 0.004)); wide = F['ridge'] / F['mm'] / 2.4; out = []
    fine = im - cv2.GaussianBlur(im, (0, 0), sigmaX=wide, sigmaY=wide * 0.4, borderType=cv2.BORDER_REFLECT); gx, gy = cv2.Sobel(cv2.GaussianBlur(fine, (0, 0), 1.2), cv2.CV_32F, 1, 0), cv2.Sobel(cv2.GaussianBlur(fine, (0, 0), 1.2), cv2.CV_32F, 0, 1)
    lean = np.clip(-soft(gx * gy, 22) / np.maximum(soft(gx * gx, 22), 1e-9), -0.7, 0.7)                 # (how far the grain goes sideways for a step down)
    for x0, y0, x1, y1 in F['from']:
        x = np.arange(x0, x1, dtype=np.float32) + 0; mid = (y0 + y1) // 2; X = np.empty((y1 - y0, x1 - x0), np.float32)
        for way in (1, -1):
            at = x.copy()
            for y in (range(mid, y1) if way > 0 else range(mid - 1, y0 - 1, -1)):
                X[y - y0] = at; at = at + way * cv2.remap(lean[y:y + 1], at[None], np.zeros((1, len(at)), np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)[0]
        p = cv2.remap(fine, X, np.broadcast_to(np.arange(y0, y1, dtype=np.float32)[:, None], X.shape).copy(), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT); p = p - p.mean(); out.append(np.clip(p, -3 * p.std(), 2.2 * p.std()))                          # (a pale speck would come back with every piece)
    return out


def fibre_tile(R, folder, px):
    """A whole tile of those fibres."""
    F = R['fibre']; N = R['size']; k = px * F['mm'] / 1000; rng = np.random.default_rng(R.get('seed', 1) + 100); parts = [cv2.resize(p, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC) for p in fibres_of(F, folder)]; q = 2; n = N // q; few = lambda a: cv2.resize(a, (a.shape[1] // q, a.shape[0] // q), interpolation=cv2.INTER_AREA)
    src = [(p, few(p)) for p in parts] + [(p[::-1].copy(), few(p[::-1].copy())) for p in parts]; h = min(s[1].shape[0] for s in src) - 1; w = min(min(s[1].shape[1] for s in src) - 1, int(0.026 * px / q)); lw, lh = int(w * 0.3), int(h * 0.34); across, down = round(n / (w - lw)), round(n / (h - lh)); label = np.full((n, n), -1, int); feel = np.zeros((n, n), np.float32); laid = []; put = []
    for j in range(down):
        for i in range(across):
            x, y = round(i * n / across), round((j + 0.5 * (i % 2) + rng.uniform(-0.1, 0.1)) * n / down); iy, ix = np.broadcast_arrays(np.arange(y, y + h)[:, None] % n, np.arange(x, x + w)[None] % n); old = label[iy, ix] >= 0; here = feel[iy, ix]; best = None
            for _ in range(40):
                s = int(rng.integers(len(src))); H, W = src[s][1].shape; a, b = int(rng.integers(0, H - h + 1)), int(rng.integers(0, W - w + 1)); f = src[s][1][a:a + h, b:b + w]; miss = float(np.abs(f - here)[old].mean()) if old.any() else rng.uniform()
                if best is None or miss < best[0]:
                    best = (miss, s, a, b)
            _, s, a, b = best; f = src[s][1][a:a + h, b:b + w]; edge = np.ones((h, w), bool); edge[1:-1, 1:-1] = False; must, fresh = old & edge, ~old
            if not fresh.any():
                fresh[int(h * 0.4):int(h * 0.6), int(w * 0.4):int(w * 0.6)] = True; must &= ~fresh
            stays = cheapest(np.abs(f - here) * 8 + 0.02, must, fresh, 0.15, fibres(h, w, px / q, rng))[0] if must.any() else np.zeros((h, w), bool); take = ~stays; label[iy[take], ix[take]] = len(laid); feel[iy[take], ix[take]] = f[take]; laid.append((src[s][0], a * q, b * q, y * q, x * q, h * q, w * q))
    out, total = np.zeros((N, N), np.float32), np.zeros((N, N), np.float32); label[label < 0] = 0; big = cv2.resize(label.astype(np.float32), (N, N), interpolation=cv2.INTER_NEAREST).astype(int)
    for i, (p, a, b, y, x, h1, w1) in enumerate(laid):
        iy, ix = np.arange(y, y + h1)[:, None] % N, np.arange(x, x + w1)[None] % N; v = cv2.GaussianBlur((big[iy, ix] == i).astype(np.float32), (0, 0), sigmaX=1.0, sigmaY=5.0); out[iy, ix] += p[a:a + h1, b:b + w1] * v; total[iy, ix] += v
    print(f'  fibres: {len(laid)} pieces of {w * q / px * 1000:.0f} x {h * q / px * 1000:.0f} mm, light and dark by {out.std():.3f}'); return out / np.maximum(total, 0.05)


def summed(slope, mm):
    """The height in millimetres whose slopes these are (on the tile's spectrum, so it wraps)."""
    h, w = slope.shape[:2]; fy, fx = 2j * np.pi * np.fft.fftfreq(h)[:, None], 2j * np.pi * np.fft.rfftfreq(w)[None]; X, Y = np.fft.rfft2(-slope[:, :, 0]), np.fft.rfft2(slope[:, :, 1]); d = np.abs(fx) ** 2 + np.abs(fy) ** 2; d[0, 0] = 1
    return np.fft.irfft2((np.conj(fx) * X + np.conj(fy) * Y) / d, s=(h, w)).astype(np.float32) * mm


def shelter_of(z, mm):
    """How much of the open sky each texel sees, 0 to 1."""
    seen = np.zeros_like(z)
    for a in range(8):
        dx, dy = np.cos(a * np.pi / 4), np.sin(a * np.pi / 4); top = np.zeros_like(z)
        for far in (1, 2, 3, 5, 8, 12, 18):
            ix, iy = int(round(dx * far)), int(round(dy * far)); top = np.maximum(top, (np.roll(z, (-iy, -ix), (0, 1)) - z) / (mm * np.hypot(ix, iy)))
        seen += 1 - top / np.sqrt(1 + top ** 2)
    return seen / 8


def show(parts, px, R, path):
    limits = limits_of(R, parts, px); s = np.array([-0.85, 0.25, 0.46]); s /= np.linalg.norm(s); H = max(m['ok'].shape[0] for m in parts); row = []
    for m in parts:
        v = np.dstack([m['slope'], np.ones(m['ok'].shape, np.float32)]); v /= np.linalg.norm(v, axis=2, keepdims=True); c = np.exp(m['tone'])[:, :, None] * 0.22 * np.array([1.1, 1, 0.85]) * (np.clip(v @ s, 0, 1)[:, :, None] * 1.9 + 0.2)
        im = (lin_to_srgb(np.clip(c, 0, 1)) * 255).astype(np.uint8).copy(); h, w = m['ok'].shape; im[~m['ok']] = im[~m['ok']] // 4 + np.array([120, 0, 0], np.uint8); e = poor(m, px, limits); im[e] = im[e] // 2 + np.array([0, 40, 90], np.uint8)
        for i in range(1, 10):
            cv2.line(im, (w * i // 10, 0), (w * i // 10, h), (255, 255, 0), 1); cv2.line(im, (0, h * i // 10), (w, h * i // 10), (255, 255, 0), 1); cv2.putText(im, str(i), (w * i // 10 + 2, 12), 0, 0.4, (255, 255, 0)); cv2.putText(im, str(i), (2, h * i // 10 - 2), 0, 0.4, (255, 255, 0))
        row += [np.pad(im, ((0, H - h), (0, 8), (0, 0)))]
    Image.fromarray(np.concatenate(row, 1)).save(path, quality=92)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('recipe'); ap.add_argument('--preview'); ap.add_argument('--source', default=os.path.join(ROOT, 'assets', 'bark', 'source')); ap.add_argument('--dry', action='store_true'); ap.add_argument('--stretches', help='only show the stretches the recipe takes, lit, with a grid of tenths')
    o = ap.parse_args(); R = json.load(open(o.recipe, encoding='utf-8')); C = R['colour']; parts, px = stretches(R, fetch(R['scan'], o.source))
    if o.stretches:
        return show(parts, px, R, o.stretches)
    m = sewn(R, parts, px); mm = 1000 / px; N = R['size']
    slope = m['slope'] * R.get('relief', {}).get('strength', 1.0); tone = m['tone'] - blur(m['tone'], R['level'] * px / 2); warm = m['warm'] - blur(m['warm'], R['level'] * px / 2)
    if 'silk' in R:
        crack = np.maximum(smooth(0.45, 0.95, -tone), smooth(0.5, 1.0, np.hypot(slope[:, :, 0], slope[:, :, 1]))); crack = np.minimum(1, blur(crack, 0.0006 * px) * 1.6); a, b = (v * px / 2 for v in R['silk'])
        tone = drawn(tone, a) * (1 - crack) + tone * crack; warm = drawn(warm, a * 1.5); slope = np.dstack([drawn(slope[:, :, i], b) * (1 - crack) + slope[:, :, i] * crack for i in (0, 1)])
    z = summed(slope, mm); shelter = shelter_of(z, mm); light = 0
    if 'fibre' in R:
        F = R['fibre']; light = fibre_tile(R, o.source, px); slope[:, :, 0] += (-1 if F['light'] == 'left' else 1) * light * F['slope'] * F.get('steep', 1)   # (lit from the left, what faces left is bright)
    silver, gold = (np.log(srgb_to_lin(np.array(C[k], np.float32) / 255)) for k in ('silver', 'gold')); silver, gold = (v - np.log(np.exp(v) @ LUM) for v in (silver, gold))
    t = np.clip(C.get('share', 0.4) + C.get('spread', 0.3) * warm / warm.std(), 0, 1)[:, :, None]; col = np.exp(silver * (1 - t) + gold * t) * np.exp(tone * C.get('contrast', 1.0) + light * R.get('fibre', {}).get('colour', 0))[:, :, None] * (shelter ** C.get('shade', 0.5))[:, :, None]
    col = np.clip(col * C['lum'] / float((col @ LUM).mean()), 0.002, 1)
    v = np.dstack([slope, np.ones((N, N), np.float32)]); v /= np.linalg.norm(v, axis=2, keepdims=True); G = R.get('gloss', {}); rough = np.clip(G.get('mean', 0.75) + (m['rough'] - m['rough'].mean()) * G.get('spread', 1.0), 0.3, 1)
    print(f'  {N} texels for {R["metres"]} m, {mm:.2f} mm each; relief {np.percentile(z, 99) - np.percentile(z, 1):.1f} mm; slopes {np.degrees(np.arctan(np.median(np.hypot(*np.moveaxis(slope, 2, 0))))):.0f} degrees in the middle; tone spread {tone.std():.2f} as scanned; roughness as scanned {m["rough"].mean():.2f}')
    if not o.dry:
        for what, a in (('albedo', lin_to_srgb(col)), ('normal', v * 0.5 + 0.5), ('roughness', rough)):
            path = os.path.join(ROOT, 'assets', 'bark', f"{R['name']}_{what}.png"); Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path, optimize=True); print(f'  {os.path.basename(path)}  {os.path.getsize(path) / 1e6:.2f} MB')
    if o.preview:
        s = np.array([-0.85, 0.25, 0.46]); s /= np.linalg.norm(s); lit = lin_to_srgb(np.clip(col * (np.clip(v @ s, 0, 1)[:, :, None] * 1.9 + 0.2), 0, 1)); Image.fromarray((np.clip(np.concatenate([lin_to_srgb(col), lit], 1), 0, 1) * 255).astype(np.uint8)).save(o.preview, quality=93)


if __name__ == '__main__':
    main()
