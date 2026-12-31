"""The bark's picture of a palm: its trunk between leaf scar and leaf scar, and beside it the skins of everything in its crown that is not a leaflet: midribs, fruit stalks, nuts, roots, fibre.

    python scripts/texture/palm_bark.py scripts/texture/recipes/<palm>_bark.json [--seen folder] [--only seen]

A palm's trunk is a pile of rings. So its tile is laid ring by ring: on each photograph of a trunk the scars are marked, the bark is unrolled from the cylinder and freed of its light, and the pieces between two scars go, side by side
and drawn to one height, round the trunk; next to one another they join along a line torn where they differ least, and one ring meets the next at the scar, where bark breaks off in life. The tile closes round the trunk and upward.
Relief is built in millimetres: cracks, pores and rough patches by bark_from_photos.py's `forms`, and at every scar the ledge it has (`scar`). Where a trunk of the kind has been scanned and given away
(CC0), the tile is a piece of the scan instead, with the relief and the gloss that were measured, and in the colour photographs of the species show. Out come assets/bark/<name>_albedo.png, _normal.png, _roughness.png and, written into the
recipe as "cells", what the preset needs: each bark's `region`, how `tall` it is, where its scars lie (`rings.at`) and how far they stand out (`rings.lip`), and the rectangle of every strip.

The recipe: "sheet": [w, h]; "photos": { id: { url, file, page, license } };
  barks   a list, each from photographs (`views`) or from a scan (`scan`): part; x: [from, to] and y: [from, to] its place in the sheet (texels from the left and from the top); metres: once round the trunk; steps: how many rings; tall: their height together (m);
          views: a list: photo, edges: [[y, left, right], ...] the trunk's outline, radius_m, scars: the rows where scars run at the trunk's middle, from the lowest up, arc: how far a ring's ends lie below its middle (share of the radius; below 0 above it),
          slant: how much lower its right end is than its left (share of the radius), band: how much of the trunk is taken (0.8), mirror: true: turned about as well
          light: { sigma (m), strength }; forms: as in bark_from_photos.py; scar: { stand, over, notch, deep } (mm): below each scar the bark swells to a ledge so high over so many mm, above it lies a notch
          colour: { mean: [r, g, b] (sRGB), own: how much of each texel's own hue stays, contrast }; gloss: { mean, rough }; seed
          scan: { library, id, resolution, metres } as in bark_from_scan.py; at: [x, y] where the piece begins in it (m); size: so many times as large as scanned; join: [m, m] the band its seams wander in, across and up;
          even: { metres, tone, tint }: blotches wider than so taken out by these shares; strength: x the measured relief; foot: { tall, mean }: the lowest metres of the piece are the trunk's foot, once, and go over into that colour; scars: [m, ...] from the top of the piece, where rings run all the way round
          tile: a whole recipe of bark_from_photos.py (photos, cut, light, forms, colour, gloss), for a trunk without rings: its square tile, cut.metres wide, goes round the trunk so many times as the preset says (`around`)
  strips  a list: part, x, y; photo, a, b: the two edges of the piece from its foot up; round: true: seen from one side, laid once round by its mirror image; repeat: laid so many times one above the other, to and fro; colour, own, contrast, rough, bump_mm: fine ribs along it, mm: [wide, long]
Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import json, os, sys
import cv2
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bark_from_photos as tiles
import bark_from_scan as scan
import palette
from bark_from_photos import forms, picture, soft
from bark_relief import LUM, ROOT, lin_to_srgb, normal_map, smooth, srgb_to_lin

FOLDER = os.path.join(ROOT, 'assets', 'bark', 'source')
lin = lambda c: srgb_to_lin(np.float32(c) / 255)


def curve(points, y):
    p = np.float32(points); o = np.argsort(p[:, 0]); return [np.interp(y, p[o, 0], p[o, k]) for k in range(1, p.shape[1])]


def unroll(im, v, scale, light):
    """one view of a trunk as it would lie flat, `scale` texels a metre: its colour, and the rows of its scars"""
    s = np.float32(v['scars']); m = lambda y: (lambda l, r: ((l + r) / 2, (r - l) / 2))(*curve(v['edges'], y)); most = np.arcsin(v.get('band', 0.8)); pad = 0.02
    rows = [0.0]                                                                                    # the way up the trunk in metres, by the trunk's width at each place
    for a, b in zip(s[:-1], s[1:]): rows.append(rows[-1] + abs(a - b) * v['radius_m'] / float(m((a + b) / 2)[1]))
    rows = np.float32(rows); H = int(round((rows[-1] + 2 * pad) * scale)); W = int(round(2 * most * v['radius_m'] * scale)); up = (np.arange(H) + 0.5) / scale - pad
    each = float(m(s[0])[1]) / v['radius_m'], float(m(s[-1])[1]) / v['radius_m']; y = np.interp(up, rows, s); y = np.where(up < 0, s[0] - up * each[0], np.where(up > rows[-1], s[-1] - (up - rows[-1]) * each[1], y))
    mid, half = m(y); a = np.linspace(-most, most, W, dtype=np.float32)[None]; X = (mid[:, None] + half[:, None] * np.sin(a)).astype(np.float32); Y = (y[:, None] + half[:, None] * (v.get('arc', 0) * (1 - np.cos(a)) + 0.5 * v.get('slant', 0) * np.sin(a))).astype(np.float32)
    out = cv2.remap(im, X, Y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT); out = np.maximum(out, 1e-4)[::-1]; at = H - (rows + pad) * scale                 # (row 0 of the picture is the top)
    t = np.log(out @ LUM); sg = light.get('sigma', 0.06) * scale; broad = soft(t, sg); k = light.get('strength', 0.85); out = out * np.exp(-k * (broad - broad.mean()))[..., None]
    c = np.log(out); g = c @ LUM; hue = c - g[..., None]; hue = hue - 0.8 * np.dstack([soft(hue[..., i], sg) - hue[..., i].mean() for i in range(3)]); return np.exp(g[..., None] + hue).astype(np.float32), at


def path(cost):
    """the cheapest way from the first row to the last, one step a row"""
    H, W = cost.shape; best = cost.copy(); K = np.arange(W)
    for y in range(1, H): p = best[y - 1]; best[y] += np.minimum(p, np.minimum(np.r_[1e9, p[:-1]], np.r_[p[1:], 1e9]))
    x = int(best[-1].argmin()); out = [x]
    for y in range(H - 2, -1, -1): lo, hi = max(0, x - 1), min(W, x + 2); x = lo + int(best[y, lo:hi].argmin()); out.append(x)
    return np.array(out[::-1])


def joined(a, b, lap, axis):
    """two pieces of maps side by side (axis 1: b to the right; 0: b below), `lap` texels over one another, along the way where they differ least"""
    if axis == 0: return joined(a.transpose(1, 0, 2), b.transpose(1, 0, 2), lap, 1).transpose(1, 0, 2)
    A, B = a[:, -lap:], b[:, :lap]; d = np.abs(np.log(np.maximum(A[..., :3], 1e-3)) - np.log(np.maximum(B[..., :3], 1e-3))).sum(-1); edge = np.abs(np.linspace(-1, 1, lap))[None] ** 4 * 0.6; at = path(cv2.GaussianBlur(d, (0, 0), 1.2).astype(np.float64) + edge + 0.02)
    m = np.clip((np.arange(lap)[None] - at[:, None]) / 2.5 + 0.5, 0, 1)[..., None]; return np.concatenate([a[:, :-lap], A * (1 - m) + B * m, b[:, lap:]], 1)


def bark(b, photos, seen):
    x0, x1 = b['x']; y0, y1 = b.get('y', [0, b['sheet'][1]]); W, H = x1 - x0, y1 - y0; scale = W / b['metres']; high = H / b['tall']; rng = np.random.default_rng(b.get('seed', 1)); pieces = []
    for n, v in enumerate(b['views']):
        col, at = unroll(photos[v['photo']], v, scale, b.get('light', {}))
        if seen: look(col, at, scale, os.path.join(seen, f"{b['part']}_{n}.jpg"))
        z, cork = forms(np.ascontiguousarray(col), b.get('forms', {}), scale); m = np.dstack([col / (col @ LUM).mean() * 0.2, z, cork]).astype(np.float32)
        for lo, hi in zip(at[:-1], at[1:]): pieces.append((n, m, lo, hi))                         # (lo: its lower scar's row, hi its upper one's: smaller)
    over = 0.012 * scale; lap = int(0.055 * scale); steps = b['steps']; heights = np.array([pieces[i % len(pieces)][2] - pieces[i % len(pieces)][3] for i in rng.permutation(max(steps, len(pieces)))[:steps]]); heights = heights / heights.sum() * H; tops = np.round(np.r_[0, np.cumsum(heights)]).astype(int)
    rows, last = [], []
    for j in range(steps):
        h = tops[j + 1] - tops[j]; tall = int(round(h + 2 * over * high / scale)); row, used = None, []
        while row is None or row.shape[1] < W + lap:
            free = [i for i in range(len(pieces)) if i not in used[-2:] and i not in last[:2]] or list(range(len(pieces))); i = int(rng.choice(free)); used.append(i); n, m, lo, hi = pieces[i]; r = np.arange(tall) + 0.5; src = hi - over + r / tall * (lo - hi + 2 * over)
            p = cv2.remap(m[..., :3], np.repeat(np.arange(m.shape[1], dtype=np.float32)[None], tall, 0), np.repeat(src[:, None].astype(np.float32), m.shape[1], 1), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); q = cv2.remap(m[..., 3:], np.repeat(np.arange(m.shape[1], dtype=np.float32)[None], tall, 0), np.repeat(src[:, None].astype(np.float32), m.shape[1], 1), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
            p = np.concatenate([p, q], 2); p = p[:, ::-1] if rng.random() < 0.5 and b['views'][n].get('mirror', True) else p; row = p if row is None else joined(row, p, lap, 1)
        last = used; extra = row.shape[1] - W; k = min(lap, extra); ring = joined(row[:, W:W + k], row[:, :W], k, 1) if k > 4 else row[:, :W]                      # (what runs over at its end is joined onto its beginning)
        ring = ring[:, :W] if ring.shape[1] >= W else cv2.resize(ring, (W, tall)); rows.append(np.roll(ring, int(rng.integers(W)), 1))
    lapv = int(round(2 * over * high / scale)); tile = rows[0]
    for r in rows[1:]: tile = joined(tile, r, lapv, 0)
    k = lapv; top = joined(tile[-k:], tile[:-k], k, 0) if tile.shape[0] > H else tile; tile = top[:H]; tile = cv2.resize(tile, (W, H)) if tile.shape[0] != H else tile; tile = np.roll(tile, -(lapv // 2), 0)
    # the scars' ledges, wandering a little round the trunk
    S = b.get('scar', {}); mm = 1000 / scale; col, z, cork = tile[..., :3], tile[..., 3], tile[..., 4]; noise = cv2.resize(np.float32(rng.standard_normal((steps + 1, 9))), (W, steps + 1), interpolation=cv2.INTER_CUBIC); fine = soft(np.float32(rng.standard_normal((H, W))), 5, 2); fine /= fine.std() + 1e-6
    away = np.full((H, W), 1e6, np.float32); Y = np.arange(H, dtype=np.float32)[:, None] + 0.5
    for j, t in enumerate(tops[:-1]):
        line = t + 1.4 / mm * noise[j]; line = line + (line[0] - line[-1]) * np.linspace(0, 1, W); d = (Y - line[None] + H / 2) % H - H / 2; away = np.where(np.abs(d) < np.abs(away), d, away)      # (+: below the scar)
    d = away * 1000 / high + 0.8 * fine; z = z + S.get('stand', 0) * np.where(d >= 0, np.exp(-d / max(S.get('over', 10), 0.1)), 0) * smooth(-0.2, 1.6, d) - S.get('deep', 0) * np.where(d < 0, np.exp(-((d + S.get('notch', 2) * 0.6) / max(S.get('notch', 2), 0.1)) ** 2), 0)
    C = b['colour']; want = lin(C['mean']); mean = col.reshape(-1, 3).mean(0); g = col @ LUM; hue = (col / np.maximum(g, 1e-5)[..., None]) / (mean / (mean @ LUM)); tone = (g / g.mean()) ** C.get('contrast', 1); out = want * tone[..., None] * hue ** C.get('own', 0.6); out = out * (want / out.reshape(-1, 3).mean(0))
    G = b.get('gloss', {'mean': 0.88, 'rough': 0.95}); rough = G['mean'] + (G['rough'] - G['mean']) * np.clip(cork, 0, 1); n = normal_map(soft(z, 0.5), mm, 1, b.get('steepest', 1.4))
    if abs(high - scale) > 1: n[..., 1] *= high / scale; n /= np.linalg.norm(n, axis=2, keepdims=True)
    lip = S.get('stand', 0) / 1000; at = [round(float(1 - t / H), 5) for t in tops[::-1]]; print(f"  {b['part']}: {W} x {H}, {scale:.0f} texels a metre, {len(pieces)} pieces, scars every {b['tall'] / steps * 100:.0f} cm"); return out, n, rough, dict(at=at, lip=[lip] * len(at))


def scanned(b, seen):
    """a bark from a scan: a piece of it, closed round the trunk and upward along the ways that cost least"""
    S = b['scan']; x0, x1 = b['x']; y0, y1 = b.get('y', [0, b['sheet'][1]]); W, H = x1 - x0, y1 - y0; k = b.get('size', 1); scale = W / b['metres']; high = H / b['tall']; wide, tall = (int(round(v * k * f)) for v, f in zip(S['metres'], (scale, high)))
    m = scan.scaled(scan.fetch(S, FOLDER), wide, tall); m['slope'] = m['slope'] * np.float32([1, high / scale]); E = b.get('even')
    if E: m['colour'] = scan.evened(m['colour'], E, scale)
    lap = [int(round(v * f)) for v, f in zip(b.get('join', [0.08, 0.05]), (scale, high))]; ax, ay = (int(round(v * k * f)) for v, f in zip(b.get('at', [0, 0]), (scale, high))); take = lambda n, a: np.arange(a, a + n); F = b.get('foot'); foot = int(round(F['tall'] * high)) if F else 0; H -= foot; whole = abs(tall - H) <= 2 and not foot
    m = {q: np.take(np.take(v, take(H if whole else H + max(lap[1], foot), ay) % tall, 0), take(W + lap[0], ax) % wide, 1) for q, v in m.items()}; m['spread'] = float(np.std(m['height'])) + 1e-6; m, price = scan.joined(m, W, lap[0], 1); m['spread'] = float(np.std(m['height'])) + 1e-6
    if not whole: under = {q: v if np.isscalar(v) else v[H:H + foot] for q, v in m.items()}; m, more = scan.joined({q: v if np.isscalar(v) else v[:H + lap[1]] for q, v in m.items()}, H, lap[1], 0); price += more      # (the trunk's bark closes upward; its foot goes on from its lower edge, once)
    if foot: m = {q: v if np.isscalar(v) else np.concatenate([v, under[q]], 0) for q, v in m.items()}; H += foot
    col = m['colour']; C = b['colour']; want = lin(C['mean']); g = col @ LUM; mean = col.reshape(-1, 3).mean(0); hue = (col / np.maximum(g, 1e-5)[..., None]) / (mean / (mean @ LUM)); shade = 1 - C.get('shade', 0.5) * (1 - m['shelter'][..., None] if 'shelter' in m else 0); out = want * ((g / g.mean()) ** C.get('contrast', 1))[..., None] * np.clip(hue, 0.5, 2) ** C.get('own', 0.6) * shade; out = out * (want / out.reshape(-1, 3).mean(0))
    if foot: out = out * (1 + (lin(F['mean']) / want - 1) * smooth(H - foot, H - 0.12 * foot, np.arange(H, dtype=np.float32))[:, None, None])
    n = np.dstack([m['slope'] * b.get('strength', 1), np.ones((H, W), np.float32)]); n /= np.linalg.norm(n, axis=2, keepdims=True); G = b.get('gloss', {}); rough = m['rough']; rough = np.clip(G.get('mean', float(rough.mean())) + (rough - rough.mean()) * G.get('spread', 1), 0.3, 1)
    if seen: Image.fromarray((np.clip(lin_to_srgb(out), 0, 1) * 255).astype(np.uint8)).save(os.path.join(seen, b['part'] + '.jpg'), quality=92)
    at = [round(1 - v / b['tall'], 5) for v in sorted(b.get('scars', []), reverse=True)]; rings = dict(at=[0] + at + [1], lip=[b.get('lip', 0)] * (len(at) + 2)) if at else None; b['tall'] -= F['tall'] if F else 0; b['footTexels'] = foot; print(f"  {b['part']}: {W} x {H}, {scale:.0f} texels a metre across, {high:.0f} up, from the scan {S['id']}; the seams cost {price:.2f}"); return np.clip(out, 0, 1).astype(np.float32), n.astype(np.float32), rough.astype(np.float32), rings


def quilted(b, seen):
    """a bark laid from pieces of photographs, a square tile (bark_from_photos.py)"""
    t = b['tile']; W, H = b['x'][1] - b['x'][0], b['y'][1] - b['y'][0]; assert W == H, 'a square'; t['size'] = W; b['tall'] = t['cut']['metres']; col, n, rough = tiles.make(t, FOLDER, FOLDER, os.path.join(seen, b['part'] + '_unrolled.jpg') if seen else None); return col, n, rough, None


def strip(s, photos, seed):
    x0, x1 = s['x']; y0, y1 = s['y']; W, H = x1 - x0, y1 - y0; w = W // 2 if s.get('round') else W; t = np.linspace(1, 0, H)[:, None]; R = s.get('repeat', 1); t = 1 - np.abs(1 - (t * R) % 2) if R > 1 else t; run = lambda p: (lambda p, d: np.stack([np.interp(t[:, 0], d / d[-1], p[:, k]) for k in (0, 1)], -1))(np.float32(p), np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.float32(p), axis=0), axis=1))])
    a, b = run(s['a']), run(s['b']); k = np.linspace(s.get('inset', 0.06), 1 - s.get('inset', 0.06), w)[None, :, None]; P = (a[:, None] * (1 - k) + b[:, None] * k).astype(np.float32); im = photos[s['photo']]; step = max(1.0, float(np.linalg.norm(a - b, axis=1).mean()) / w); im = cv2.GaussianBlur(im, (0, 0), 0.4 * step) if step > 1.6 else im
    c = np.maximum(cv2.remap(im, P[..., 0], P[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT), 1e-4); g = np.log(c @ LUM); L = s.get('light', [0.5, 0.06]); broad = cv2.GaussianBlur(g, (0, 0), sigmaX=max(w * L[0], 0.5), sigmaY=max(H * L[1], 0.5), borderType=cv2.BORDER_REFLECT); c = c * np.exp(-s.get('even', 0.9) * (broad - broad.mean()))[..., None]
    if s.get('ends'): c = c * 1.0                                                                       # (its own way from foot to tip stays)
    want = lin(s['colour']); mean = c.reshape(-1, 3).mean(0); g = c @ LUM; hue = (c / np.maximum(g, 1e-5)[..., None]) / (mean / (mean @ LUM)); out = want * ((np.clip(g / g.mean(), 0.2, 3)) ** s.get('contrast', 1))[..., None] * np.clip(hue, 0.4, 2.5) ** s.get('own', 0.6)
    if 'tip' in s: f = smooth(0.1, 0.9, 1 - t)[..., None] if s.get('down') else smooth(0.1, 0.9, t)[..., None]; out = out * (1 - f) + out * (lin(s['tip']) / want) * f
    out = np.concatenate([out, out[:, ::-1]], 1) if s.get('round') else out; out = out if out.shape[1] == W else cv2.resize(out, (W, H)); rng = np.random.default_rng(seed); ribs = soft(np.float32(rng.standard_normal((H, W))), 0.8, H * 0.05); ribs /= ribs.std() + 1e-6; mm = s.get('mm', [60, 600])[0] / W
    n = normal_map(ribs * s.get('bump_mm', 0.1), mm, 1, 1.2); return out.astype(np.float32), n, np.full((H, W), s.get('rough', 0.6), np.float32) + 0.03 * np.clip(ribs, -1, 1)


def look(col, at, scale, file):
    im = Image.fromarray((np.clip(lin_to_srgb(col / max(1e-4, np.percentile(col, 97)) * 0.7), 0, 1) * 255).astype(np.uint8)); k = max(1, 700 / im.height); im = im.resize((round(im.width * k), round(im.height * k))); d = ImageDraw.Draw(im)
    for y in at: d.line([(0, y * k), (14, y * k)], fill=(255, 60, 0), width=2); d.line([(im.width - 14, y * k), (im.width, y * k)], fill=(255, 60, 0), width=2)
    im.save(file, quality=92)


def main():
    file = sys.argv[1]; r = json.load(open(file, encoding='utf-8')); seen = sys.argv[sys.argv.index('--seen') + 1] if '--seen' in sys.argv else None; W, H = r['sheet']; photos = {k: picture(p, FOLDER) for k, p in r['photos'].items()}; G = r.get('gutter', 12)
    col = np.tile(lin([120, 112, 100])[None, None], (H, W, 1)).astype(np.float32); nrm = np.zeros((H, W, 3), np.float32); nrm[..., 2] = 1; rough = np.full((H, W), 0.85, np.float32); cells = {'barks': {}, 'strips': {}}
    if seen: os.makedirs(seen, exist_ok=True)
    def lay(x0, y0, c, n, g, wrap):
        h, w = c.shape[:2]; xs = np.arange(x0 - G, x0 + w + G); ys = np.arange(y0 - G, y0 + h + G); X = (xs - x0) % w if wrap else np.clip(xs - x0, 0, w - 1); Y = np.clip(ys - y0, 0, h - 1) if not wrap or h < H else (ys - y0) % h; ok = (xs >= 0) & (xs < W); oy = (ys >= 0) & (ys < H)
        for to, a in ((col, c), (nrm, n), (rough, g)): to[np.ix_(ys[oy], xs[ok])] = a[np.ix_(Y[oy], X[ok])]
    uv = lambda x, y, inset=0: [round(v, 5) for v in ((x[0] + inset) / W, 1 - (y[1] - inset) / H, (x[1] - inset) / W, 1 - (y[0] + inset) / H)]
    for b in r['barks']:
        b['sheet'] = r['sheet']; c, n, g, rings = scanned(b, seen) if 'scan' in b else quilted(b, seen) if 'tile' in b else bark(b, photos, seen); y = b.get('y', [0, H]); lay(b['x'][0], y[0], c, n, g, True); low = b.pop('footTexels', 0); cells['barks'][b['part']] = dict(region=uv(b['x'], [y[0], y[1] - low]), tall=round(b['tall'], 4), rings=rings); del b['sheet']
        if low: cells['barks']['foot'] = dict(region=uv(b['x'], [y[1] - low, y[1]]), tall=b['foot']['tall']); b['tall'] = round(b['tall'] + b['foot']['tall'], 4)
    for i, s in enumerate(r['strips']): c, n, g = strip(s, photos, i + 1); lay(s['x'][0], s['y'][0], c, n, g, False); cells['strips'][s['part']] = uv(s['x'], s['y'], 1.5)
    if '--only' in sys.argv: return
    # (the colour in 256 colours of its own, the normals to half a degree, the roughness at half the size: a third less to load, nothing less to see)
    stem = os.path.join(ROOT, 'assets', 'bark', r['name']); byte = lambda a: (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8); palette.save(stem + '_albedo.png', byte(lin_to_srgb(np.clip(col, 0, 1)))); steps = lambda a: np.clip(np.round((a * 127.5 - 0.5) / 3) * 3 + 128, 0, 255).astype(np.uint8)
    Image.fromarray(steps(nrm)).save(stem + '_normal.png', optimize=True); Image.fromarray(byte(cv2.resize(np.clip(rough, 0.05, 1), (W // 2, H // 2), interpolation=cv2.INTER_AREA))).save(stem + '_roughness.png', optimize=True); [print(f'  {os.path.basename(f)}  {os.path.getsize(f) / 1e6:.2f} MB') for f in (f'{stem}_{m}.png' for m in ('albedo', 'normal', 'roughness'))]; r['cells'] = cells; json.dump(r, open(file, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False); print(json.dumps(cells)[:900])


if __name__ == '__main__': main()
