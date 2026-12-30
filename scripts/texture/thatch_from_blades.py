"""A seamless tile of dead-leaf thatch, laid from the dead leaves of a blade atlas (leaf_blades_from_photos.py).

    python scripts/texture/thatch_from_blades.py scripts/texture/recipes/<blades>.json [--preview repeat.jpg] [--blades folder] [--out folder]

Needs Python 3 with opencv-python, numpy and pillow. The dead leaves of a Joshua tree stay on its arms, folded down over
each other like thatch. Near the camera they are modelled one by one; this tile is what shows between them, and what the
arms wear at a distance. It is made of the same leaves, so the two match: more than a thousand leaves from the atlas's
straw and grey columns, each at its true size, laid point down over the tile, which wraps both ways.

Writes assets/bark/<thatch.name>_albedo.png and _normal.png. The recipe's `thatch` block says how large the
tile is in metres and how the leaves lie. How it works:
- Every leaf is a tapering ribbon with a slight bend of its own. Most hang within a dozen degrees of straight down, a few
  lie across; some have lost their ends.
- A leaf is fixed at its base and rides outward over the leaves fixed below it, so its height rises from base to point; and
  each lies at a depth of its own, so that the outer ones show their whole length. The highest leaf wins each texel. This
  orders the leaves without a first or a last one, which is what lets the tile wrap up and down.
- The outer leaves are the weathered, silver ones; the straw has kept its colour further in, out of the sun, and is
  dirtier there. The atlas's black sooty patches are lightened a little: over a whole tile they would read as confetti.
- The colour is the atlas's own, darkened toward the deep gaps by at most a third (the gaps' occlusion; no sun is baked).
- The normal comes from each leaf's own slopes: how it rises, how it is rolled, its rounded margins and the relief the
  atlas already carries, turned with the leaf. Steps between leaves are left to the occlusion: a height map's cliff there
  would only make a hard bright line.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse, json, os
import numpy as np
import cv2
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)
SS = 2                    # laid at twice the size and averaged down


def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0.04045) + 0.055) / 1.055) ** 2.4).astype(np.float32)


def lin_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0.0031308) ** (1 / 2.4) - 0.055).astype(np.float32)


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def wrap_blur(a, sigma):
    """Gaussian blur that wraps round the tile's edges (a wide one on a smaller copy)."""
    f = max(1, int(sigma / 4))
    n = a.shape[0]
    s = cv2.resize(a, (n // f, n // f), interpolation=cv2.INTER_AREA) if f > 1 else a
    p = int(3 * sigma / f) + 2
    s = cv2.GaussianBlur(np.pad(s, p, mode='wrap'), (0, 0), sigma / f)
    if f == 1:
        return s[p:-p, p:-p]
    big = cv2.resize(s[p - 2:len(s) - p + 2, p - 2:len(s) - p + 2], None, fx=f, fy=f, interpolation=cv2.INTER_LINEAR)
    return big[2 * f:2 * f + n, 2 * f:2 * f + n]


def load(folder, name, A, darkest):
    """The atlas's columns as leaves: colour (linear, nothing under `darkest` times the leaf's usual brightness), slopes
    across and along (millimetre per millimetre), shrunk to about the size they are drawn at so that nothing flickers."""
    def read(kind):
        return np.asarray(Image.open(os.path.join(folder, f'{name}_{kind}.png')).convert('RGB'), np.float32) / 255
    col, n = srgb_to_lin(read('albedo')), read('normal') * 2 - 1
    sx, sy = -n[:, :, :1] / np.maximum(n[:, :, 2:], 0.2), -n[:, :, 1:2] / np.maximum(n[:, :, 2:], 0.2)
    every = np.concatenate([col, sx, sy], 2)
    out = []
    for i in range(A['columns_dead'][0], A['columns_dead'][1]):
        c = every[:, i * A['column'] + A['gutter']:(i + 1) * A['column'] - A['gutter']]
        leaf = np.stack([cv2.resize(c[:, :, k], (40, 640), interpolation=cv2.INTER_AREA) for k in range(5)], 2)[::-1].copy()      # row 0 = the base
        y = np.maximum(leaf[:, :, :3] @ LUM, 1e-4)
        usual = float(np.percentile(y, 60))
        leaf[:, :, :3] *= ((y ** 3 + (darkest * usual) ** 3) ** (1 / 3) / y)[:, :, None]
        out.append(leaf)
    return out


def lay(tile, z, x0, y0, angle, bend, length, width, leaf, px, rng, opt):
    """Draws one leaf (positions and sizes in millimetres, `angle` from straight down) wherever it is the highest."""
    n = z.shape[0]
    end = opt.get('end', 1.0)
    d = np.array([np.sin(angle), np.cos(angle)])                        # base to tip; the image's y runs down
    e = np.array([d[1], -d[0]])                                         # across, to the picture's right for a hanging leaf
    tip = np.array([x0, y0]) + d * length * end
    pad = width * 0.7 + abs(bend) + 2
    lo = np.floor((np.minimum([x0, y0], tip) - pad) * px).astype(int)
    hi = np.ceil((np.maximum([x0, y0], tip) + pad) * px).astype(int)
    X, Y = np.meshgrid(np.arange(lo[0], hi[0]) + 0.5, np.arange(lo[1], hi[1]) + 0.5)
    X, Y = X / px - x0, Y / px - y0
    t = (X * d[0] + Y * d[1]) / length
    across = X * e[0] + Y * e[1] - bend * 4 * t * (1 - t) - opt.get('hook', 0) * np.clip(t - 0.6, 0, 1) ** 2
    half = 0.5 * width * np.interp(t, [0, 0.2, 0.45, 0.75, 0.93, 1], [1.0, 1.0, 0.94, 0.66, 0.26, 0.02])
    v = across / np.maximum(half, 1e-3)
    inside = (t > 0) & (np.abs(v) < 1)
    if end < 1:                                                         # a broken end, torn along the fibres
        inside &= t < end + opt['tear'][np.clip(((v + 1) * 20).astype(int), 0, 39)]
    if not inside.any():
        return
    yy, xx = np.nonzero(inside)
    t, v = t[yy, xx].astype(np.float32), v[yy, xx].astype(np.float32)
    iy, ix = (yy + lo[1]) % n, (xx + lo[0]) % n
    # its height: in at the base, out at the point, its foot tucked under the others (nobody sees where a leaf is fixed);
    # rolled across; the margins rounded off
    rise, roll = opt['rise'], opt['roll']
    edge = smooth(0.72, 1.0, np.abs(v))
    h = opt['z'] + rise * t ** 1.3 - opt['tuck'] * (1 - smooth(0.0, 0.2, t)) + roll * v * v - 0.9 * edge + opt['twist'] * v * t
    win = h > z[iy, ix]
    if not win.any():
        return
    t, v, iy, ix, h, edge = t[win], v[win], iy[win], ix[win], h[win], edge[win]
    side = opt['side']
    m = [cv2.remap(leaf[:, :, k], ((v * side + 1) * 20 - 0.5).reshape(-1, 1), (t * 640 - 0.5).reshape(-1, 1), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)[:, 0] for k in range(5)] if len(t) < 32000 else [
        np.concatenate([cv2.remap(leaf[:, :, k], ((v[i:i + 32000] * side + 1) * 20 - 0.5).reshape(-1, 1), (t[i:i + 32000] * 640 - 0.5).reshape(-1, 1), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)[:, 0] for i in range(0, len(t), 32000)]) for k in range(5)]
    # slopes in the leaf's own frame, then turned into the tile's
    w2 = 0.5 * width
    sa = side * m[3] * min(13 / width, 1.4) + (2 * roll * v + opt['twist'] * t) / w2 - np.sign(v) * 0.75 * smooth(0.66, 1.0, np.abs(v))
    sl = m[4] * 300 / length + (1.3 * rise * t ** 0.3 + opt['twist'] * v) / length
    z[iy, ix] = h
    base = (1 - opt['dirt'] * 0.6 * (1 - smooth(0.02, 0.3, t)))[:, None]     # its foot sits deep among the others, where the dirt gathers
    tile[iy, ix, 0:3] = np.stack(m[0:3], 1) * opt['tone'] * base ** np.array([0.85, 1, 1.3], np.float32)
    tile[iy, ix, 3] = sa * e[0] + sl * d[0]                              # dz/dx
    tile[iy, ix, 4] = sa * e[1] + sl * d[1]                              # dz/dy, y down
    tile[iy, ix, 5] = opt['straw']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('recipe')
    ap.add_argument('--preview', help='also save the tile laid out 3 x 3')
    ap.add_argument('--blades', default=os.path.join(ROOT, 'assets', 'leaves'), help='the folder the blade atlas lies in')
    ap.add_argument('--out', default=os.path.join(ROOT, 'assets', 'bark'), help='the folder the maps go to')
    o = ap.parse_args()
    R = json.load(open(o.recipe, encoding='utf-8'))
    A, T = R['atlas'], R['thatch']
    kinds = [c['kind'] for c in R['columns']]
    first = next(i for i, k in enumerate(kinds) if k != 'living')
    A['columns_dead'] = [first, len(kinds)]
    dead = kinds[first:]
    leaves = load(o.blades, R['name'], A, T['darkest'])
    straw, grey = [i for i, k in enumerate(dead) if k == 'straw'], [i for i, k in enumerate(dead) if k == 'grey']
    size, mm = T['size'], T['metres'] * 1000
    shortest, longest, slimmest, broadest = T.get('limits', [150, 340, 7.5, 16])    # of a leaf (mm)
    n = size * SS
    px = n / mm
    rng = np.random.default_rng(T.get('seed', 3))
    z = np.full((n, n), -1e9, np.float32)
    tile = np.zeros((n, n, 6), np.float32)                              # colour, slope right and down, is it straw
    area = 0.0

    def one(x, y, a, length, width, kind, z0, end=1.0, clean=1.0):
        leaf = leaves[int(rng.choice(straw if kind == 'straw' else grey))]
        warm = rng.normal(0, T['hue_spread'])
        # dirt darkens a leaf and browns it: `clean` is what is left of its green light, less of its blue, more of its red
        tone = np.exp(rng.normal(0, T['tone_spread'])) * np.array([(1 + warm) * clean ** 0.85, clean, (1 - 1.4 * warm) * clean ** 1.3], np.float32)
        lay(tile, z, x, y, a, rng.normal(0, T['bend_mm']), length, width, leaf, px, rng, dict(
            z=z0, tuck=T['tuck_mm'], rise=T['rise_mm'] * rng.uniform(0.7, 1.2), roll=rng.normal(0, 1.3), twist=rng.normal(0, 1.6), hook=rng.normal(0, 25), side=int(rng.choice([-1, 1])),
            tone=tone, dirt=min(T['dirt'], 1), straw=float(kind == 'straw'), end=end, tear=(0.02 * rng.standard_normal(40) + 0.012 * rng.standard_normal(10).repeat(4)).astype(np.float32)))
        return length * end * width * 0.74

    # the leaves stand in loose rows round the stem, so their bases are spread evenly (a jittered grid), not at random:
    # random places leave holes and heaps
    count = T['leaves']
    k = int(np.ceil(np.sqrt(count)))
    spots = [(i, j) for i in range(k) for j in range(k)]
    rng.shuffle(spots)
    clump = wrap_blur(rng.standard_normal((n // 8, n // 8)).astype(np.float32), 14)       # neighbours lean the same way
    clump /= clump.std()
    for i, j in spots[:count]:
        x, y = (i + rng.uniform(0, 1)) / k * mm, (j + rng.uniform(0, 1)) / k * mm
        lean = float(clump[int(y / mm * (n // 8)) % (n // 8), int(x / mm * (n // 8)) % (n // 8)])
        crossed = rng.uniform() < T['crossed']
        a = np.radians(rng.normal(0, T['crossed_deg']) if crossed else lean * T['lean_deg'] + rng.normal(0, T['spread_deg']))
        lies = float(np.clip(rng.normal(0, 1), -2.2, 2.2))              # how far out: straw further in, silver further out
        kind = 'straw' if rng.uniform() < T['straw'] - 0.14 * lies else 'grey'
        broken = rng.uniform() < T['broken']
        area += one(x, y, a, np.clip(rng.normal(*T['length_mm']), shortest, longest), np.clip(rng.normal(*T['width_mm']), slimmest, broadest), kind,
                    lies * T['depth_mm'] + (T['crossed_out'] if crossed else 0), rng.uniform(0.55, 0.92) if broken else 1.0, np.exp(-T['dirt'] * max(0.5 - lies, 0)))
    # loose fibres and slivers, split off old leaves
    for _ in range(T['slivers']):
        one(rng.uniform(0, mm), rng.uniform(0, mm), np.radians(rng.normal(0, 13)), rng.uniform(60, 190), rng.uniform(1.0, 2.6), 'straw' if rng.uniform() < 0.5 else 'grey', T['depth_mm'] * rng.uniform(0, 1.6))
    # no ground may show: whatever is still bare gets a leaf of its own, deep under the others
    more = 0
    while (z < -1e8).any() and more < 400:
        by, bx = np.nonzero(z < -1e8)
        i = int(rng.integers(len(by)))
        length = float(np.clip(rng.normal(*T['length_mm']), shortest + 30, longest))
        one(bx[i] / px, by[i] / px - length * 0.35, np.radians(rng.normal(0, 3)), length, broadest, 'straw' if rng.uniform() < 0.6 else 'grey', -T['rise_mm'] - 3 * T['depth_mm'], 1.0, np.exp(-2.4 * T['dirt']))
        more += 1
    print(f"{count} leaves and {more} under the last gaps, {area / mm ** 2:.1f} layers on average, {int((z < -1e8).sum())} texels bare")

    # occlusion: how far each texel lies below its surroundings, near and wide
    z = np.maximum(z, np.percentile(z[z > -1e8], 0.5))
    occ = sum(w * np.clip((wrap_blur(z, s * px) - z) / d, 0, 1) for s, d, w in ((1.6, 2.5, 0.35), (4.5, 5.0, 0.4), (12.0, 9.0, 0.25)))
    deep = 1 - smooth(np.percentile(z, 1), np.percentile(z, 45), z)
    occ = np.clip(occ * 1.5 + 0.5 * deep, 0, 1)
    col = tile[:, :, :3] * (1 - T['occlusion'] * occ)[:, :, None]
    nrm = np.stack([-tile[:, :, 3], tile[:, :, 4], np.ones((n, n), np.float32)], 2)        # green up: y down turned over
    steep = np.hypot(nrm[:, :, 0], nrm[:, :, 1])
    nrm[:, :, :2] *= (np.minimum(steep, 1.4) / np.maximum(steep, 1e-5))[:, :, None]
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)

    def down(a):
        return a.reshape(size, SS, size, SS, -1).mean((1, 3))
    col, nrm = down(col), down(nrm)
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    mean = col.reshape(-1, 3).mean(0)
    print(f"mean sRGB {tuple(int(v) for v in (lin_to_srgb(mean) * 255).round())}, luminance {float(mean @ LUM):.3f}; straw covers {float(tile[:, :, 5].mean()) * 100:.0f} % of what shows")
    stem = os.path.join(o.out, T['name'])
    for name, a in (('albedo', lin_to_srgb(col)), ('normal', nrm * 0.5 + 0.5)):
        q = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
        path = f'{stem}_{name}.png'
        Image.fromarray(q[:, :, 0] if q.shape[2] == 1 else q).save(path, optimize=True)
        print(f'  {os.path.basename(path)}  {size}x{size}  {os.path.getsize(path) / 1e6:.2f} MB')
    if o.preview:
        Image.fromarray((np.tile(lin_to_srgb(col), (3, 3, 1)) * 255 + 0.5).astype(np.uint8)).resize((1536, 1536), Image.LANCZOS).save(o.preview, quality=92)


if __name__ == '__main__':
    main()
