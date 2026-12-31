"""Nuts in a thick husk of four parts, a hickory's: one alone, two on one stalk, and one whose husk has split along its seams, so that the nut shows. Each part of the husk
wears a part of a photographed one, pulled straight between its two seams, and the cut through the wall is a photographed cut. Written straight to a .glb, as make_pods.py does
for pods: no Blender, no baking.

    python scripts/make_husked_nuts.py shagbark_hickory [--sheet out.jpg]

Needs Python 3 with numpy, opencv-python and pillow. The recipe, scripts/texture/recipes/<name>_husks.json, names the photographs (CC0) and in them, in pixels, from the stalk to the
far end: "parts", the two "seams" of a part each; "wall", the outer edge of a cut and the middle of the gap beside it. Writes assets/fruits/<name>_nuts.glb (metres, Y up, the foot
of the stalk on top, hanging along -Y, as core/fruit.js expects) and <name>_nuts.json. The file holds the forms under their own names (fruit.forms), each whole, as `<form>_light`
for the many, and as `<form>_far`. Its skins lie side by side in one picture; the species' `skin` [k / how many, 0] puts on another one.

A nut:
  size       of the husk: its width and height (m)
  lobe       how much nearer to the middle the husk lies at its seams than between them (a share); `furrow`: the same for the shallow furrow down the middle of each part
  stalk      its length and thickness (m)
  wall       how thick the husk is (m); `gap`: how far two parts stand from one another at the end of a split one (m)
  forms      { name: { nuts: [[tilt off the hang (degrees), azimuth, share of the full size, turned about itself], ...], split } }
A skin: the mean colour (sRGB) of each part and of the wall; `keep`: how much of the photograph's own differences stay; rough; the stalk's colour, and that of the shell within.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse
import json
import math
import os

import cv2
import numpy as np
from PIL import Image

import make_berries as one
from make_berry_strings import rod, write

NUTS = {
    # Carya ovata: round, 35 to 45 mm, the husk 5 to 9 mm thick, one or two at the end of a shoot; green until September, when the four parts begin to spread; in October the last
    # ones hang brown and open. Colours read off the CC0 photographs named in the recipe, and 97628002, 570725738.
    'shagbark_hickory': dict(
        size=(0.040, 0.0385), lobe=0.075, furrow=0.018, stalk=(0.009, 0.0046), wall=0.0062, gap=0.0068,
        forms={'one': dict(nuts=[(8, 0, 1.0, 20)]), 'two': dict(nuts=[(52, 0, 0.98, 10), (56, 180, 0.9, 55)]), 'open': dict(nuts=[(10, 0, 1.0, 35)], split=True)},
        skins=[dict(rgb=((146, 163, 76), (138, 158, 68)), wall=(122, 98, 70), keep=0.9, rough=0.5, stalk=(98, 96, 56), shell=(168, 148, 116)),
               dict(rgb=((104, 78, 50), (98, 76, 46)), wall=(98, 74, 52), keep=1.0, rough=0.72, stalk=(84, 70, 52), shell=(160, 140, 108))]),
}
W, H, SIDE, WALL = 76, 160, 10, 20                                    # the pixels of a part's strip, of the stalk's colour (and the shell's) beside it, and of the cut
WIDE = SIDE + 2 * (W + 4) + WALL + 6                                  # one skin's
FINELY = {'': dict(rows=(0, 0.1, 0.24, 0.42, 0.6, 0.78, 0.92, 1), across=(0, 0.16, 0.5, 0.84, 1), sides=5), '_light': dict(rows=(0, 0.2, 0.5, 0.8, 1), across=(0, 0.5, 1), sides=3, fat=1.06), '_far': dict(rows=(0, 0.5, 1), across=(0, 1), sides=0, fat=1.14)}      # (few corners: as wide as the round one on the whole)


def smooth(a, b, x): return one.smooth(a, b, np.asarray(x, float))


def straight(photo, lines, w):
    """What lies between two lines of a photograph, pulled straight: `w` wide, its upper edge their end (H rows)."""
    ways = []
    for line in lines:
        p = np.float64(line); far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; t = np.linspace(far[-1], 0, H); ways.append(np.stack([np.interp(t, far, p[:, k]) for k in (0, 1)], 1))
    u = ((np.arange(w) + 0.5) / w)[None, :, None]; at = ways[0][:, None] * (1 - u) + ways[1][:, None] * u; step = max(1.0, np.linalg.norm(ways[0] - ways[1], axis=1).max() / w)
    soft = cv2.GaussianBlur(photo, (0, 0), 0.45 * step) if step > 1.3 else photo; return cv2.remap(soft, np.float32(at[..., 0] - 0.5), np.float32(at[..., 1] - 0.5), cv2.INTER_LINEAR)


def cut(name):
    """The strips of the photographed husk, linear: its parts without the day's light on them (the sheen that greys them, the shade round the body), and the cut through its wall."""
    recipe = json.load(open(os.path.join(one.ROOT, 'scripts', 'texture', 'recipes', name + '_husks.json'), encoding='utf-8')); own = {}
    for k, p in recipe['photos'].items():
        path = os.path.join(one.ROOT, 'assets', 'leaves', 'sources', p['file'])
        if not os.path.exists(path): raise SystemExit(f"{path} is missing: {p['url']}")
        own[k] = np.float32(one.lin(np.asarray(Image.open(path).convert('RGB'), np.float32)))
    parts = []
    for p in recipe['parts']:
        c = straight(own[p['photo']], p['seams'], W); g = c[..., 1]; sheen = np.clip(c[..., 2] - 0.16 * g, 0, None); c = np.maximum(c - sheen[..., None] * 0.9, 0.004); light = c @ np.float32([0.2126, 0.7152, 0.0722])
        calm = light > cv2.GaussianBlur(light, (0, 0), W / 7) * 0.72; weigh = cv2.GaussianBlur(calm.astype(np.float32), (0, 0), W / 5); broad = cv2.GaussianBlur(light * calm, (0, 0), W / 5) / np.maximum(weigh, 1e-3); parts.append(c * (np.median(light) / np.maximum(broad, 1e-3))[..., None])
    return parts, straight(own[recipe['wall']['photo']], recipe['wall']['edges'], WALL)


def husk(b, t, c, k, share, opened):
    """A point of part k of the husk: t from its foot (0) to its end (1), c from one seam (0) to the next (1). The middle of its foot is the origin, it hangs along -Y."""
    t, c = np.broadcast_arrays(np.asarray(t, float), np.asarray(c, float)); w, h = b['size'][0] * share, b['size'][1] * share; mid = (k + 0.5) * np.pi / 2; r = 0.5 * w * np.sin(np.pi * np.clip(t, 0, 1)) ** 0.9
    y = -0.5 * h * (1 - np.cos(np.pi * t)) + 0.06 * h * np.exp(-(r / (0.13 * w)) ** 2) * (t > 0.5); deep = smooth(0.02, 0.3, t); r = r * (1 - deep * (b['lobe'] * np.abs(2 * c - 1) ** 3.2 + b['furrow'] * np.exp(-((c - 0.5) / 0.13) ** 2)))
    apart = b['gap'] * share * smooth(0.12, 0.95, t) if opened else 0 * t; a = mid + (c - 0.5) * np.pi / 2; out = 0.72 * apart; return np.stack([r * np.cos(a) + out * np.cos(mid), y, r * np.sin(a) + out * np.sin(mid)], -1)


def sheet(P, N, uv):
    """A grid of points as triangles that look where its normals do; what has no surface is left out."""
    rows, cols = P.shape[:2]; i = (np.arange(rows - 1)[:, None] * cols + np.arange(cols - 1)).ravel(); F = np.concatenate([np.stack([i, i + 1, i + cols], 1), np.stack([i + 1, i + cols + 1, i + cols], 1)]); at, no = P.reshape(-1, 3), N.reshape(-1, 3); m = at[F]
    face = np.cross(m[:, 1] - m[:, 0], m[:, 2] - m[:, 0]); keep = np.linalg.norm(face, axis=1) > 2e-9; F, face = F[keep], face[keep]; back = np.einsum('ij,ij->i', face, no[F].mean(1)) < 0; F[back] = F[back][:, ::-1]; return at, no, uv.reshape(-1, 2), F


def nut(b, how, share, split, full):
    """One nut, its foot at the origin: a list of (points, normals, uv within the first skin, triangles)."""
    t, c, parts = np.array(how['rows'], float)[:, None], np.array(how['across'], float)[None], []; e = 1e-3; strip = lambda k, u: SIDE + 2 + (k % 2) * (W + 4) + u * W
    for k in range(4):
        P = husk(b, t, c, k, share, split); ts, cs = np.clip(t, 0.02, 0.98), np.clip(c, 0.02, 0.98); N = np.cross(husk(b, ts + e, cs, k, share, split) - husk(b, ts - e, cs, k, share, split), husk(b, ts, cs + e, k, share, split) - husk(b, ts, cs - e, k, share, split)); N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-12)
        N *= np.sign((N * (P - [0, -0.5 * b['size'][1] * share, 0])).sum(2, keepdims=True)); N[t[:, 0] <= 0] = [0, 1, 0]; N[t[:, 0] >= 1] = [0, -1, 0]; u = c if k < 2 else 1 - c      # (across from one another the same part, the other way round)
        parts.append(sheet(P, N, np.stack(np.broadcast_arrays(strip(k, 0.02 + 0.96 * u) / full, 0.01 + 0.98 * t), -1)))
        if split and how['sides']:                                    # the cut through the wall, on both sides of the part
            for edge, sign in ((0.0, -1), (1.0, 1)):
                outer = husk(b, t[:, 0], edge, k, share, True); axis = np.stack([0 * t[:, 0], outer[:, 1], 0 * t[:, 0]], 1); way = axis - outer; far = np.linalg.norm(way, axis=1, keepdims=True); inner = outer + way / np.maximum(far, 1e-6) * np.minimum(far * 0.9, b['wall'] * share)
                inner[:, 1] = inner[:, 1] + (-0.5 * b['size'][1] * share - inner[:, 1]) * 0.16; a = (k + edge) * np.pi / 2; look = np.array([-math.sin(a), 0, math.cos(a)]) * sign; x = SIDE + 2 + 2 * (W + 4) + 1
                parts.append(sheet(np.stack([outer, inner], 1), np.broadcast_to(look, (len(outer), 2, 3)).copy(), np.stack(np.broadcast_arrays(np.array([[x, x + 0.62 * WALL]]) / full, 0.02 + 0.96 * t), -1)))
    if split and how['sides']:                                        # the pale shell within
        w, h = 0.62 * b['size'][0] * share, 0.66 * b['size'][1] * share; ts, a = np.linspace(0, 1, 5 if len(how['rows']) > 5 else 4)[:, None], np.linspace(0, 2 * np.pi, 9)[None]; r = 0.5 * w * np.sin(np.pi * ts) * (1 + 0.05 * np.cos(4 * a)); y = -0.17 * b['size'][1] * share - 0.5 * h * (1 - np.cos(np.pi * ts)) + 0 * a
        P = np.stack([r * np.cos(a), y, r * np.sin(a)], -1); N = P - [0, -0.5 * b['size'][1] * share, 0]; N /= np.linalg.norm(N, axis=2, keepdims=True); parts.append(sheet(P, N, np.stack(np.broadcast_arrays((1 + a / (2 * np.pi) * (SIDE - 2)) / full, 0.56 + 0.4 * ts), -1)))
    if len(how['rows']) > 5:                                          # the four dry points at its far end, in the dark of the gap
        y0 = husk(b, 0.985, 0.5, 0, share, False)[1]; x = (SIDE + 2 + 2 * (W + 4) + 0.86 * WALL) / full
        for k in range(4):
            a = k * np.pi / 2 + 0.4; d, s = np.array([math.cos(a), 0, math.sin(a)]), np.array([-math.sin(a), 0, math.cos(a)]); P = np.array([d * 0.0004 - s * 0.0009 + [0, y0, 0], d * 0.0004 + s * 0.0009 + [0, y0, 0], d * 0.0024 + [0, y0 - 0.0026, 0]]); n = np.cross(P[1] - P[0], P[2] - P[0]); n /= np.linalg.norm(n); parts.append((P, np.repeat(n[None], 3, 0), np.full((3, 2), [x, 0.5]), np.array([[0, 1, 2]])))
    wide = how.get('fat', 1); return [(P * [wide, 1, wide], N, uv, F) for P, N, uv, F in parts]


def bunch(b, name, how, full):
    """One form as a mesh: points, normals, uv (within the first skin), triangles; the foot of its stalk is the origin."""
    form, (long, thick), parts = b['forms'][name], b['stalk'], []
    for tilt, azimuth, share, spin in form['nuts']:
        a, az, s = math.radians(tilt), math.radians(azimuth), math.radians(spin); down = np.array([math.sin(a) * math.cos(az), -math.cos(a), math.sin(a) * math.sin(az)]); x = np.cross(down, [0, 0, 1.0]); x /= np.linalg.norm(x); z = np.cross(x, down); R = np.stack([x * math.cos(s) + z * math.sin(s), -down, z * math.cos(s) - x * math.sin(s)])
        end = np.array([0, -0.45 * long, 0]) + down * 0.55 * long
        for P, N, uv, F in nut(b, how, share, form.get('split'), full): parts.append((P @ R + end, N @ R, uv, F))
        if how['sides']: line = np.array([[0, 0, 0], [0, -0.45 * long, 0] + down * 0.1 * long, end + down * 0.0012]); P, N, uv, F = rod(line, thick / 2 * 0.86, thick / 2 * 1.12, how['sides']); parts.append((P, N, np.stack([(1 + (SIDE - 2) * uv[:, 0]) / full, 0.02 + uv[:, 1]], 1), F))
    P, N, UV, F, n = [], [], [], [], 0
    for p, q, uv, f in parts: P.append(p); N.append(q); UV.append(uv); F.append(f + n); n += len(p)
    P, N, UV, F = (np.concatenate(x) for x in (P, N, UV, F)); high = -P[:, 1].min()
    for _ in range(4): off = (P.max(0) + P.min(0)) / 2; P = P - np.clip(-P[:, 1] / high, 0, 1)[:, None] ** 0.7 * [off[0], 0, off[2]] * 1.3       # (core/fruit.js hangs a fruit by the middle of its top)
    used = np.unique(F); new = np.full(len(P), -1); new[used] = np.arange(len(used)); return P[used], (N / np.linalg.norm(N, axis=1, keepdims=True))[used], UV[used], new[F]


def pictures(b, parts, wall):
    """Normal, colour, roughness: all skins side by side, the strips' margins carried out so that far off nothing foreign bleeds in. The husk is smooth: what relief it has, its mesh has."""
    full = len(b['skins']) * WIDE; rgb, rough, grain = np.zeros((H, full, 3), np.float32), np.full((H, full), 0.8, np.float32), np.random.default_rng(4).normal(0, 0.06, (H, SIDE + 1, 1))
    toned = lambda c, mean, keep: (lambda v: v / v.reshape(-1, 3).mean(0) * np.float32(one.lin(mean)))(np.exp((np.log(np.maximum(c, 3e-3)) - np.log(np.maximum(c, 3e-3)).reshape(-1, 3).mean(0)) * keep))
    for k, s in enumerate(b['skins']):
        x = k * WIDE; rgb[:, x:x + SIDE + 1] = np.float32(one.lin(s['stalk'])) * np.exp(grain); rgb[:round(H * 0.46), x:x + SIDE + 1] = np.float32(one.lin(s['shell'])) * np.exp(grain[:round(H * 0.46)])
        for i, (strip, mean) in enumerate([*zip(parts, s['rgb']), (wall, s['wall'])]):
            c, w = toned(strip, mean, s['keep']), strip.shape[1]; a = x + SIDE + 2 + i * (W + 4); places = np.clip(np.arange(-1, w + 3), 0, w - 1); to = np.s_[:, a - 1:a - 1 + len(places)]; dark = c.mean(2) / np.median(c.mean(2)); m = c[:, places]; g = np.clip(s['rough'] + 0.3 * (1 - np.clip(dark, 0, 1)), 0, 0.95)[:, places]; rgb[to], rough[to] = m[:, :rgb[to].shape[1]], g[:, :rgb[to].shape[1]]
    return np.zeros((H, full, 3), np.float32) + np.float32([0, 0, 1]), rgb, rough


def main():
    a = argparse.ArgumentParser(); a.add_argument('kind', choices=NUTS); a.add_argument('--sheet'); a = a.parse_args(); b = NUTS[a.kind]; name = a.kind + '_nuts'; full = len(b['skins']) * WIDE; parts, wall = cut(a.kind)
    meshes = {k + more: bunch(b, k, how, full) for more, how in FINELY.items() for k in b['forms']}; normal, rgb, rough = pictures(b, parts, wall); to = lambda x: Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB'); ones = np.ones_like(rough)
    images = to(normal * 0.5 + 0.5).resize((full // 8, H // 8)), to(one.srgb(rgb)), to(np.stack([ones, rough, 0 * ones], 2)); out = os.path.join(one.ROOT, 'assets', 'fruits', name); write(out + '.glb', name, meshes, images)
    told = {k: dict(triangles=len(m[3]), dimensionsMeters=[round(float(v), 5) for v in m[0].max(0) - m[0].min(0)]) for k, m in meshes.items()}
    json.dump({'asset': name, 'source': 'scripts/make_husked_nuts.py: nuts in a husk of four parts, in the skin of photographed ones', 'forms': told, 'maps': ['base_color', 'normal', 'roughness'], 'mapSize': [full, H]}, open(out + '.json', 'w', newline='\n'), indent=2)
    if a.sheet: images[1].resize((full * 3, H * 3), Image.LANCZOS).save(a.sheet)
    for k, v in told.items(): print(f"{k:12s} {v['triangles']:4d} triangles  {' x '.join(f'{1000 * d:.0f}' for d in v['dimensionsMeters'])} mm")
    print(os.path.getsize(out + '.glb') // 1000, 'kB')


if __name__ == '__main__':
    main()
