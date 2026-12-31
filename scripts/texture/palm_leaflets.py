"""The leaflets of a feather palm, out of photographs: each drawn out straight into a column of its own, foot at the bottom, its midrib up the middle, its edges at the column's edges.

    python scripts/texture/palm_leaflets.py scripts/texture/recipes/<palm>_leaflets.json [--seen folder]

A palm's leaflet is a long strip, and in the plant it is one (src/core/palm-leaves.js): the mesh has the outline, the taper and the fold, so the picture needs no alpha, only the skin. The midrib is marked roughly and found: the pale
(or dark) line that runs near those points. Broad light and shade are divided out along the leaflet and across each half, the colour is brought to what such a leaf reflects, and leaf_optics.py works out the light that passes through it.
Relief is built in millimetres from what a leaflet has: its midrib, the veins that run along it, a little unevenness. Never brightness as height. Out come assets/leaves/<name>_albedo.png, _normal.png, _roughness.png, _translucency.png
and, written into the recipe as "cells", the rectangle of every column by its kind.

The recipe: "sheet": [w, h]; "column": texels across, "gutter"; "photos": { id: { url, file, page, license } }; "leaflets": a list:
  part, kind      its name; live, old (fading) or dead
  photo, mid      the photograph, and its midrib from foot to tip, roughly (pixels); zoom: [x0, y0, z]: read off a piece that begins at x0, y0, drawn z times as large; snap: how far it may be from there; dark: true: a dark line
  reach           how far the leaflet reaches to either side of it (pixels): one number, or stops [[share of its length, pixels], ...]; left, right: the same for one side alone
  half            left or right (seen from its foot): this half is taken for both, the other being folded out of sight
  of              instead of a photograph: another leaflet's skin, in another colour (`mean`), with the blotches of `blotch` { mm: [across, along], share, mean, seed }
  odd             [darker, brighter]: what differs from the skin round it by more (in the logarithm of its light) is covered with that skin (0.75, 0.42)
  light           how much of the broad light is taken out (0..1); calm: how much of the differences between its halves
  reflects        [r, g, b], linear: what its green reflects; or mean: its mean colour (sRGB)
  plates, rough   as in recipes/leaf_optics.json; mm: [wide, long]; rib: { mm, wide_mm, colour, strong }; veins: { mm, apart_mm }
Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import json, os, sys
import cv2
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compose_shoots import LEAVES, smooth, to_linear, to_srgb
from small_leaves import LUM, curve, fetch
from leaf_optics import DRAWN, Through, optics
from palette import save

OVER = 2
soft = lambda a, x, y: cv2.GaussianBlur(a, (0, 0), sigmaX=max(x, 0.3), sigmaY=max(y, 0.3), borderType=cv2.BORDER_REFLECT)
byte = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
lin = lambda c: to_linear(np.float32(c) / 255)


def stops(v, t): return np.interp(t, *zip(*v)) if isinstance(v, list) else np.full_like(t, v)


def midrib(photo, r, n):
    """`n` points along the midrib, foot to tip, on the line the photograph shows, and the way across at each"""
    p = np.float64(r['mid']); z = r.get('zoom'); p = p / z[2] + np.float64(z[:2]) if z else p; line = curve(p, False); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]; at = np.linspace(0, d[-1], n); P = np.stack([np.interp(at, d, line[:, k]) for k in (0, 1)], -1)
    across = lambda P: (lambda t: np.stack([-t[:, 1], t[:, 0]], -1) / np.linalg.norm(t, axis=1, keepdims=True))(cv2.GaussianBlur(np.gradient(P, axis=0), (1, 0), 0.0 + n / 60, borderType=cv2.BORDER_REPLICATE) if False else np.stack([np.convolve(np.pad(np.gradient(P[:, k]), n // 40, 'edge'), np.ones(2 * (n // 40) + 1) / (2 * (n // 40) + 1), 'valid') for k in (0, 1)], -1)); s = across(P); reach = r.get('snap', 0)
    if not reach: return P, s, d[-1]
    tone = np.log(np.maximum(photo @ LUM, 1e-4)).astype(np.float32); w = r.get('line', 2.0); g = cv2.GaussianBlur(tone, (0, 0), w * 0.6); off = np.arange(-reach, reach + 0.01, 0.5); see = lambda e: cv2.remap(g, (P[:, None, 0] + s[:, None, 0] * (off + e)).astype(np.float32), (P[:, None, 1] + s[:, None, 1] * (off + e)).astype(np.float32), cv2.INTER_LINEAR)
    ridge = see(0) - np.maximum(see(-2 * w), see(2 * w)); ridge = -ridge if r.get('dark') else ridge; ridge = soft(ridge, 0.3, n / 200); cost = -np.clip(ridge / np.percentile(np.abs(ridge), 95), -1, 1.2) + 0.35 * (off / reach) ** 2; total = cost[0].copy(); back = []
    for i in range(1, n): steps = np.stack([np.pad(total, 1, constant_values=1e9)[1 + k:1 + k + len(off)] + 0.25 * abs(k) for k in (-1, 0, 1)]); j = steps.argmin(0); back.append(np.arange(len(off)) + j - 1); total = steps.min(0) + cost[i]
    k = int(total.argmin()); way = [k]
    for b in back[::-1]: k = int(np.clip(b[k], 0, len(off) - 1)); way.append(k)
    way = off[np.array(way[::-1])]; m = n // 50; way = np.convolve(np.pad(way, m, 'edge'), np.ones(2 * m + 1) / (2 * m + 1), 'valid'); P = P + s * way[:, None]; return P, across(P), d[-1]


def skin(photo, r, w, h):
    """the leaflet drawn out: its colour as photographed, OVER times the texels"""
    W, H = w * OVER, h * OVER; P, s, long = midrib(photo, r, H); t = np.linspace(0, 1, H); a, b = (stops(r.get(k, r.get('reach')), t) for k in ('left', 'right')); e = (np.arange(W) + 0.5) / W * 2 - 1; e = -np.abs(e) if r.get('half') == 'left' else np.abs(e) if r.get('half') == 'right' else e; far = np.where(e[None] < 0, a[:, None], b[:, None]) * e[None]                       # (across: s points to the right of the way from foot to tip, as the picture's y runs down)
    X, Y = (P[:, None, k] + s[:, None, k] * far for k in (0, 1)); px = max(1.0, 2 * float(np.mean(a + b) / 2) / W, long / H); im = cv2.GaussianBlur(photo, (0, 0), 0.45 * px) if px > 1.5 else photo
    return cv2.remap(im.astype(np.float32), X.astype(np.float32), Y.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)[::-1], P                          # (its tip on top)


def even(c, r):
    """without the light of the day: along it, and across each half, but for the midrib's own line"""
    H, W = c.shape[:2]; lg = np.log(np.maximum(c, 1e-3)); g = (lg @ LUM); e = np.abs((np.arange(W) + 0.5) / W * 2 - 1); blade = (e > 0.22) & (e < 0.93); k = r.get('light', 0.9)
    along = soft(np.median(g[:, blade], 1)[:, None].repeat(3, 1), 0.3, H * 0.02)[:, :1]; lg = lg - (k * (along - along.mean()))[..., None]; g = lg @ LUM
    sides = np.stack([soft(np.median(g[:, on & blade], 1)[:, None].repeat(3, 1), 0.3, H * 0.03)[:, 0] for on in (np.arange(W) < W / 2, np.arange(W) >= W / 2)], 1); d = (sides - sides.mean(1, keepdims=True)) * r.get('calm', 0.9); x = (np.arange(W) + 0.5) / W; ease = smooth((x - 0.4) / 0.2); lg = lg - (d[:, :1] * (1 - ease)[None] + d[:, 1:] * ease[None])[..., None]
    # what is far brighter or darker than the skin round it is a fleck of sun or lay behind the leaflet: it is covered with that skin
    g = lg @ LUM; near = soft(np.median(g[:, blade], 1)[:, None].repeat(3, 1), 0.3, H * 0.06)[:, :1]; lo, hi = r.get('odd', [0.75, 0.42]); odd = np.clip(smooth((g - near - hi) / 0.12) + smooth((near - g - lo) / 0.2), 0, 1) * (e > 0.1); odd = cv2.dilate(odd.astype(np.float32), np.ones((9, 5), np.uint8)); m = (1 - odd)[..., None]
    skin_ = np.dstack([soft(lg[..., i] * m[..., 0], W * 0.12, H * 0.035) for i in range(3)]) / np.maximum(soft(m[..., 0].astype(np.float32), W * 0.12, H * 0.035), 1e-3)[..., None]; odd = soft(odd, 1.5, 4)[..., None]; lg = lg * (1 - odd) + skin_ * odd
    broad = soft(np.dstack([lg[..., i] for i in range(3)]), W * 0.2, H * 0.03); mean = broad.mean((0, 1)); inner = 1 - smooth((0.2 - e) / 0.1); lg = lg - 0.75 * k * (broad - mean) * inner[None, :, None]; edge = smooth((e - 0.9) / 0.1); lg = lg * (1 - edge[None, :, None]) + soft(lg, W * 0.05, H * 0.01) * edge[None, :, None] * 1.0; return np.exp(lg).astype(np.float32)


def leaflet(q, r, w, h, table, rng):
    """its maps at the picture's texels: colour, normal, roughness, the light through"""
    H, W = q.shape[:2]; e = np.abs((np.arange(W) + 0.5) / W * 2 - 1)[None]; wide, long = r['mm']; mm = wide / W; R = {'mm': 0.5, 'wide_mm': 2.2, 'strong': 0, **r.get('rib', {})}; V = {'mm': 0.05, 'apart_mm': 1.6, **r.get('veins', {})}; rib = 1 - smooth((e * wide / 2 - R['wide_mm'] * 0.35) / (R['wide_mm'] * 0.3)); rib = np.repeat(rib, H, 0).astype(np.float32); c = q
    if 'mean' in r: g = c @ LUM; hue = np.clip((c / np.maximum(g, 1e-4)[..., None]) / (c.mean((0, 1)) / float(g.mean())), 0.6, 1.6) ** r.get('own', 0.5); c = lin(r['mean']) * ((g / g.mean()) ** r.get('contrast', 1))[..., None] * hue
    if 'blotch' in r: B = r['blotch']; n = soft(np.float32(np.random.default_rng(B.get('seed', 1)).standard_normal((H, W))), B['mm'][0] / mm, B['mm'][1] / (long / H)); m = smooth((n - np.quantile(n, 1 - B['share'])) / (0.5 * n.std()))[..., None]; c = c * (1 - m) + lin(B['mean']) * (c @ LUM / float((c @ LUM).mean()))[..., None] * m
    if R['strong']: c = c * (1 - R['strong'] * rib[..., None]) + lin(R['colour']) * np.clip(c @ LUM / np.maximum(soft(c @ LUM, 3, 30), 1e-4), 0.8, 1.25)[..., None] * (R['strong'] * rib)[..., None]
    fine = soft(np.float32(rng.standard_normal((H, W))), 0.28 * V['apart_mm'] / mm, H * 0.05); fine /= fine.std() + 1e-6; uneven = soft(np.float32(rng.standard_normal((H, W))), W * 0.12, H * 0.012); uneven /= uneven.std() + 1e-6; z = R['mm'] * np.sqrt(np.clip(rib, 0, 1)) + V['mm'] * fine + 0.12 * uneven
    gy, gx = np.gradient(soft(z.astype(np.float32), OVER * 0.6, OVER * 0.6)); down = lambda a: cv2.resize(a.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA); n = np.dstack([-gx / mm, gy / (long / H), np.ones_like(gx)]); n = down(n / np.linalg.norm(n, axis=2, keepdims=True)); n /= np.linalg.norm(n, axis=2, keepdims=True)
    rgb, ribs = down(c), down(rib); old = np.maximum(0.85 * (1 - 0.8 * ribs), 0.16); one = np.ones((h, w), np.float32)
    if 'reflects' in r: g = rgb[:, np.abs(np.linspace(-1, 1, w)) > 0.2].mean((0, 1)); rgb = rgb * (1.2 * r['reflects'][1] / g[1])
    own, through, _, _ = optics(np.dstack([np.clip(to_srgb(rgb), 0, 1), one]).astype(np.float32), old, r['plates'], r.get('reflects'), r.get('sheen', 'reflects' in r), table)
    if 'mean' in r: own = rgb; through = np.stack([table(own[..., k] + table.surface, r['plates'] * (1 + 1.5 * ribs)) for k in range(3)], -1)
    print(f"{r['part']:10} {r['kind']:5} own colour {np.round(own.mean((0, 1)), 3)}  through {np.round(through.mean((0, 1)), 3)}"); return own.astype(np.float32), n, np.full((h, w), r['rough'], np.float32) - 0.05 * ribs, through.astype(np.float32)


def main():
    file = sys.argv[1]; R = json.load(open(file, encoding='utf-8')); W, H = R['sheet']; w, G = R['column'], R.get('gutter', 6); h = H; table = Through(); photos = {k: fetch(p).astype(np.float32) for k, p in R['photos'].items()}; seen = sys.argv[sys.argv.index('--seen') + 1] if '--seen' in sys.argv else None; skins, cells, lines, x, last = {}, {}, {}, G, None
    rgb, nrm, rough, light = np.zeros((H, W, 3), np.float32), np.zeros((H, W, 3), np.float32) + np.float32([0, 0, 1]), np.full((H, W), 0.6, np.float32), np.zeros((H, W, 3), np.float32); base = R.get('all', {})
    for i, r in enumerate(R['leaflets']):
        r = {**base, **R.get(r['kind'], {}), **r}
        if 'of' in r: q = skins[r['of']][:, ::-1] if r.get('mirror') else skins[r['of']]
        else: raw, P = skin(photos[r['photo']], r, w, h); q = even(raw, r); lines.setdefault(r['photo'], []).append(P)
        skins[r['part']] = q; maps = leaflet(q, r, w, h, table, np.random.default_rng(50 + i)); x += G if last and last != r['kind'] else 0; last = r['kind']
        if x + w + G > W: sys.exit(f"the sheet is full at {r['part']}")
        columns = np.clip(np.arange(x - G, x + w + G) - x, 0, w - 1)
        for to, a in zip((rgb, nrm, rough, light), maps): to[:, x - G:x + w + G] = a[:, columns]
        cells.setdefault(r['kind'], []).append([round(v, 5) for v in ((x + 0.5) / W, 0.5 / H, (x + w - 0.5) / W, 1 - 0.5 / H)]); x += w + 2 * G
    print(f'{x} of {W} columns taken'); peak = np.maximum(np.percentile(light[:, :x].reshape(-1, 3), 99, axis=0), 0.002); print('transmit', [round(float(v), 3) for v in peak / DRAWN]); stem = os.path.join(LEAVES, R['name']); half = lambda a: cv2.resize(a, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
    if x < W: rgb[:, x:] = rgb[:, x - G - 1:x - G]; light[:, x:] = light[:, x - G - 1:x - G]
    save(stem + '_albedo.png', byte(to_srgb(rgb))); Image.fromarray(byte(nrm * 0.5 + 0.5)).save(stem + '_normal.png', optimize=True); Image.fromarray(byte(half(rough))).save(stem + '_roughness.png', optimize=True); Image.fromarray(byte(np.clip(half(light) / peak, 0, 1))).quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(stem + '_translucency.png', optimize=True)
    R['cells'] = cells; R['transmit'] = [round(float(v), 3) for v in peak / DRAWN]; json.dump(R, open(file, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False); print(json.dumps(cells))
    if seen:
        os.makedirs(seen, exist_ok=True); show = np.concatenate([byte(to_srgb(np.clip(rgb * 1.8, 0, 1))), byte(nrm * 0.5 + 0.5), byte(to_srgb(np.clip(light * 2.5, 0, 1)))], 1); Image.fromarray(show).save(os.path.join(seen, R['name'] + '_columns.jpg'), quality=92)
        for k, L in lines.items():
            im = np.ascontiguousarray(byte(to_srgb(np.clip(photos[k], 0, 1)))); [cv2.polylines(im, [np.round(P * 8).astype(np.int32)], False, (255, 0, 200), 1, cv2.LINE_AA, 3) for P in L]; A = np.concatenate(L); a, b = np.maximum(A.min(0) - 40, 0).astype(int), (A.max(0) + 40).astype(int); Image.fromarray(im[a[1]:b[1], a[0]:b[0]]).save(os.path.join(seen, f"{R['name']}_{k}_lines.jpg"), quality=92)


if __name__ == '__main__': main()
