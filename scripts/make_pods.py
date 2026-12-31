"""Bunches of flat pods, a black locust's: three to seven on short stalks along one thin hanging axis. Each has the outline of a photographed pod, and wears that
photograph pulled straight, so that every skin, green, brown or black with winter, fits every outline. Written straight to a .glb, as make_berry_strings.py does
for strings of berries: no Blender, no baking.

    python scripts/texture/small_leaves.py scripts/texture/recipes/black_locust_pods.json      (cuts the photographed pods, once)
    python scripts/make_pods.py black_locust [--sheet out.jpg]

Needs Python 3 with numpy, opencv-python and pillow. Writes assets/fruits/<name>_pods.glb (metres, Y up, the axis' upper end on top, hanging along -Y, as
core/fruit.js expects) and <name>_pods.json. The file holds several bunches under their own names (fruit.forms): each whole, as `<bunch>_light` with a sheet for a pod,
for the many, and as `<bunch>_far`. All its skins lie side by side in one picture; the species' `skin` [k / how many, 0] puts on another one.
hanging_shoots.py takes the same bunches for the pictures that show them from farther off.

A bunch:
  pods           which of the outlines hang on it, from the top
  axis           its length (m); `stalk`: [shortest, longest] of the pods' own stalks (m)
  lean           [least, most]: how far a pod hangs off the plumb line (degrees)
  arch, twist    how far a pod bends flatwise, and turns about its length, on its way (degrees, at the most)
A skin: `of`: which photographed pod each strip wears (`turn`: mirrored); its mean colours (sRGB); `keep`: how much of the photograph's own differences stay;
rough; and the colour of axis and stalks.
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
from make_berry_strings import frame, ribbon, rod, write

PODS = {
    # Robinia pseudoacacia: 5 to 9 cm long, 12 to 15 mm wide, a raised rim along the edge that bears the seeds. Green in June and July; brown from September; dark
    # and weathered through the winter, when they hang on bare twigs. Colours read off the CC0 photographs named in the recipe, and 432248719, 344994763 (in September and January).
    'black_locust': dict(
        picture='black_locust_pods', thick=0.0015,
        bunches={
            'pods_a': dict(pods=(0, 1, 2, 0, 1), axis=0.052, stalk=(0.007, 0.011), lean=(5, 26), arch=16, twist=34, seed=3),
            'pods_b': dict(pods=(1, 0, 2), axis=0.036, stalk=(0.007, 0.010), lean=(4, 22), arch=14, twist=30, seed=8),
            'pods_c': dict(pods=(2, 1, 0, 1, 0, 2, 1), axis=0.066, stalk=(0.007, 0.012), lean=(6, 30), arch=18, twist=38, seed=14),
        },
        axis=0.0016, stem=0.0011,
        skins=[dict(of=((2, 0), (2, 1)), rgb=((98, 128, 50), (104, 131, 54)), keep=0.8, rough=0.5, stalk=(104, 118, 56)),
               dict(of=((0, 0), (1, 0)), rgb=((99, 68, 54), (96, 78, 64)), keep=0.8, rough=0.62, stalk=(98, 78, 58)),
               dict(of=((0, 0), (1, 1)), rgb=((80, 57, 46), (84, 68, 56)), keep=0.75, rough=0.72, stalk=(80, 66, 54))]),
}
W, H, SIDE = 60, 256, 8                                              # a strip's pixels, and those of the colour of the stalks beside it
WIDE = SIDE + 2 * W + 16                                             # one skin's
ROUGHLY = {'': dict(rows=(0, 0.07, 0.24, 0.45, 0.68, 0.88, 1), round=True), '_light': dict(rows=(0, 0.16, 0.56, 0.86, 1), round=False), '_far': dict(rows=(0, 0.45, 1), round=False)}


def cut(b):
    """The photographed pods: each one's outline (the way from its foot to its tip, its two edges, in shares of its length) and its maps pulled straight between them."""
    folder = os.path.join(one.ROOT, 'assets', 'leaves', 'parts'); recipe = json.load(open(os.path.join(one.ROOT, 'scripts', 'texture', 'recipes', b['picture'] + '.json'), encoding='utf-8'))
    read = lambda kind, mode: np.asarray(Image.open(os.path.join(folder, f"{b['picture']}_leaves_{kind}.png")).convert(mode), np.float32) / 255
    rgba, normal, (cw, ch), out = read('albedo', 'RGBA'), read('normal', 'RGB') * 2 - 1, recipe['cell'], []
    for i, leaf in enumerate(recipe['leaves']):
        box = np.s_[:ch, i * cw:(i + 1) * cw]; a = rgba[box][..., 3]; on = np.nonzero((a > 0.5).any(1))[0]; y0, y1 = on[0], on[-1]; t = np.linspace(0, 1, H); rows = y1 - (y1 - y0) * t
        left, right = [], []
        for y in range(y0, y1 + 1): x = np.nonzero(a[y] > 0.5)[0]; left.append(x[0]); right.append(x[-1] + 1)
        smooth = lambda v: cv2.GaussianBlur(np.float32(v)[:, None], (1, 0), sigmaX=0.1, sigmaY=4, borderType=cv2.BORDER_REPLICATE)[:, 0]; left, right = (np.interp(rows, np.arange(y0, y1 + 1), smooth(v)) for v in (left, right))
        X = left[:, None] + (right - left)[:, None] * (np.arange(W) + 0.5) / W; Y = np.repeat(rows[:, None], W, 1)
        take = lambda m: cv2.remap(m, np.float32(X[::-1] - 0.5), np.float32(Y[::-1]), cv2.INTER_LINEAR)                # (upright: the foot below)
        mid = (left[0] + right[0]) / 2; out.append(dict(long=leaf['long_mm'] / 1000, t=t, left=(left - mid) / (y1 - y0), right=(right - mid) / (y1 - y0), rgb=one.lin(take(np.ascontiguousarray(rgba[box][..., :3])) * 255), normal=take(np.ascontiguousarray(normal[box]))))
    return out


def skins(b, pods):
    """Every skin: its two strips and the colour of its stalks, linear."""
    out = []
    for s in b['skins']:
        strips = []
        for (k, turn), rgb in zip(s['of'], s['rgb']):
            col, n = pods[k]['rgb'], pods[k]['normal']; tone = np.log(np.maximum(col, 1e-3)); tone = tone - tone.reshape(-1, 3).mean(0); col = np.exp(tone * s['keep']); col = col / col.reshape(-1, 3).mean(0) * one.lin(rgb)
            if turn: col, n = col[:, ::-1], n[:, ::-1] * np.float32([-1, 1, 1])
            strips.append(dict(rgb=np.float32(col), normal=np.float32(n), rough=np.full(col.shape[:2], s['rough'], np.float32)))
        out.append(dict(strips=strips, stalk=np.float32(one.lin(s['stalk']))))
    return out


def plan(b, name):
    """One bunch: its axis as a line of points, and every pod { of, foot, stalk (its line), across, down, flat (three directions), arch, twist (radians) }."""
    s = b['bunches'][name]; rng = np.random.default_rng(s['seed']); t = np.linspace(0, 1, 21); a = rng.uniform(0, 2 * np.pi); side = np.array([math.cos(a), 0, math.sin(a)])
    line = np.outer(np.sin(t * np.pi * 1.4) * t, side) * 0.12 * s['axis'] - np.outer(t, [0, s['axis'], 0]); n = len(s['pods']); first, out = rng.uniform(0, 360), []
    for i, of in enumerate(s['pods']):
        u = 1 if i == n - 1 else 0.28 + 0.66 * (i + rng.uniform(-0.2, 0.2)) / max(1, n - 1); at = np.array([np.interp(np.clip(u, 0, 1), t, line[:, k]) for k in range(3)]); az = math.radians(first + 137.5 * i + rng.normal(0, 14)); away = np.array([math.cos(az), 0, math.sin(az)])
        stalk = rng.uniform(*s['stalk']); foot = at + away * stalk * 0.72 - np.array([0, stalk * 0.6, 0]); lean = math.radians(rng.uniform(*s['lean'])); down = away * math.sin(lean) - np.array([0, 1, 0]) * math.cos(lean)
        x, z, y = frame(down); spin = rng.uniform(0, 2 * np.pi); out.append(dict(of=of, foot=foot, stalk=np.array([at, at + away * stalk * 0.5 - np.array([0, stalk * 0.12, 0]), foot]), across=x * math.cos(spin) + z * math.sin(spin), flat=z * math.cos(spin) - x * math.sin(spin), down=y,
                                                                              arch=math.radians(s['arch']) * rng.uniform(-1, 1), twist=math.radians(s['twist']) * rng.uniform(-1, 1), size=rng.uniform(0.86, 1.1)))
    return line, out


def faces(shape, q, thick, rows, round_):
    """A pod's two sides, or, not round, one sheet: grids of points, places on its strip (u, v from below), normals."""
    long = shape['long'] * q['size']; t = np.array(rows, float); fine = np.linspace(0, 1, 65); phi = q['arch'] * fine
    step = np.outer(np.cos(phi), q['down']) + np.outer(np.sin(phi), q['flat']); run = np.concatenate([np.zeros((1, 3)), np.cumsum((step[1:] + step[:-1]) / 2, 0)]) * long / 64; run = np.stack([np.interp(t, fine, run[:, k]) for k in range(3)], 1)
    down = np.outer(np.cos(q['arch'] * t), q['down']) + np.outer(np.sin(q['arch'] * t), q['flat']); turn = (q['twist'] * t)[:, None]; out0 = np.cross(q['across'], down); out0 = out0 * np.sign((out0 * q['flat']).sum(1, keepdims=True)); across, out = q['across'] * np.cos(turn) + out0 * np.sin(turn), out0 * np.cos(turn) - q['across'] * np.sin(turn)
    end = np.where((t <= 0) | (t >= 1), 0.25 if round_ else 0, 1.0); mid = (np.interp(t, shape['t'], shape['left']) + np.interp(t, shape['t'], shape['right'])) / 2 * long; half = (np.interp(t, shape['t'], shape['right']) - np.interp(t, shape['t'], shape['left'])) / 2 * long * end
    swell = (thick * np.sin(np.pi * np.clip(t * 0.94 + 0.03, 0, 1)) ** 0.5)[:, None]; grids, v = [], t[:, None]; line = q['foot'] + run + across * mid[:, None]
    for sign in ((1, -1) if round_ else (1,)):
        P = np.stack([line - across * half[:, None], line + sign * out * swell, line + across * half[:, None]] if round_ else [line - across * half[:, None], line + across * half[:, None]], 1); lie = 0.55 if round_ else 0.45
        N = np.stack([sign * out - across * lie, sign * out, sign * out + across * lie] if round_ else [out - across * lie, out + across * lie], 1); u = np.array([0.02, 0.5, 0.98] if round_ else [0.04, 0.96])
        grids.append((P, np.stack(np.broadcast_arrays(u[None], 0.01 + 0.98 * v), -1), N / np.linalg.norm(N, axis=2, keepdims=True)))
    return grids


def bunch(b, pods, name, how):
    """One bunch as a mesh: points, normals, uv (within the first skin), triangles."""
    line, hung = plan(b, name); parts, count = [], len(b['skins']); whole = how['round']; full = count * WIDE; onstalk = lambda uv: np.stack([(1 + (SIDE - 2) * uv[:, 0]) / full, uv[:, 1]], 1)
    if whole: P, N, UV, F = rod(line[[0, 7, 14, 20]], b['axis'] / 2, b['axis'] / 2 * 0.7, 3); parts.append((P, N, onstalk(UV), F))
    elif len(how['rows']) > 3: P, N, UV, F = ribbon(line[0], line[-1], b['axis'] * 1.2); parts.append((P, N, onstalk(UV), F))
    for q in hung:
        if whole or len(how['rows']) > 3: P, N, UV, F = rod(q['stalk'], b['stem'] / 2, b['stem'] / 2 * 1.3, 3) if whole else ribbon(q['stalk'][0], q['stalk'][-1], b['stem'] * 1.3); parts.append((P, N, onstalk(UV), F))
        for P, uv, N in faces(pods[q['of']], q, b['thick'], how['rows'], whole):
            r, c = P.shape[:2]; i = (np.arange(r - 1)[:, None] * c + np.arange(c - 1)).ravel(); F = np.concatenate([np.stack([i, i + 1, i + c], 1), np.stack([i + 1, i + c + 1, i + c], 1)]); at = P.reshape(-1, 3); m = at[F]; area = np.linalg.norm(np.cross(m[:, 1] - m[:, 0], m[:, 2] - m[:, 0]), axis=1); F = F[area > 1e-9]
            no = N.reshape(-1, 3); m = at[F]; back = np.einsum('ij,ij->i', np.cross(m[:, 1] - m[:, 0], m[:, 2] - m[:, 0]), no[F].mean(1)) < 0; F[back] = F[back][:, ::-1]; strip = q['of'] % 2
            uv = uv.reshape(-1, 2); parts.append((at, no, np.stack([(SIDE + 4 + strip * (W + 4) + uv[:, 0] * W) / full, uv[:, 1]], 1), F))
    P, N, UV, F, n = [], [], [], [], 0
    for p, q, uv, f in parts: P.append(p); N.append(q); UV.append(uv); F.append(f + n); n += len(p)
    P, N, UV, F = (np.concatenate(x) for x in (P, N, UV, F)); high = -P[:, 1].min()
    for _ in range(4): off = (P.max(0) + P.min(0)) / 2; P = P - np.clip(-P[:, 1] / high, 0, 1)[:, None] ** 0.7 * [off[0], 0, off[2]] * 1.3       # (core/fruit.js hangs a fruit by the middle of its top)
    used = np.unique(F); new = np.full(len(P), -1); new[used] = np.arange(len(used)); return P[used], (N / np.linalg.norm(N, axis=1, keepdims=True))[used], UV[used], new[F]


def pictures(own):
    """Normal, colour, roughness: all skins side by side, a strip's margins carried out so that far off nothing foreign bleeds in."""
    full = len(own) * WIDE; rgb, normal, rough = np.zeros((H, full, 3), np.float32), np.zeros((H, full, 3), np.float32) + np.float32([0, 0, 1]), np.full((H, full), 0.8, np.float32); grain = np.random.default_rng(4).normal(0, 0.07, (H, SIDE + 2, 1))
    for k, s in enumerate(own):
        x = k * WIDE; rgb[:, x:x + SIDE + 2] = s['stalk'] * np.exp(grain)
        for i, p in enumerate(s['strips']):
            a = x + SIDE + 4 + i * (W + 4); places = np.clip(np.arange(-2, W + (2 if i == 0 else WIDE - SIDE - 8 - 2 * W - 0)), 0, W - 1); to = np.s_[:, a - 2:a - 2 + len(places)]
            for m, name in ((rgb, 'rgb'), (normal, 'normal'), (rough, 'rough')): m[to] = p[name][:, places][:, :m[to].shape[1]]
    return normal, rgb, rough


def main():
    a = argparse.ArgumentParser(); a.add_argument('kind', choices=PODS); a.add_argument('--sheet'); a = a.parse_args(); b = PODS[a.kind]; name = a.kind + '_pods'; pods = cut(b); own = skins(b, pods)
    meshes = {k + more: bunch(b, pods, k, how) for more, how in ROUGHLY.items() for k in b['bunches']}; normal, rgb, rough = pictures(own); to = lambda x: Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB'); full = np.ones_like(rough)
    images = to(normal * 0.5 + 0.5), to(one.srgb(rgb)), to(np.stack([full, rough, 0 * full], 2)); out = os.path.join(one.ROOT, 'assets', 'fruits', name); write(out + '.glb', name, meshes, images)
    told = {k: dict(triangles=len(m[3]), dimensionsMeters=[round(float(v), 5) for v in m[0].max(0) - m[0].min(0)]) for k, m in meshes.items()}
    json.dump({'asset': name, 'source': 'scripts/make_pods.py: bunches of pods in the outlines and the skins of photographed ones', 'forms': told, 'maps': ['base_color', 'normal', 'roughness'], 'mapSize': [len(own) * WIDE, H]}, open(out + '.json', 'w', newline='\n'), indent=2)
    if a.sheet: s = Image.new('RGB', (images[0].width, 3 * H)); [s.paste(im, (0, k * H)) for k, im in enumerate((images[1], images[0], images[2]))]; s.save(a.sheet)
    for k, v in told.items(): print(f"{k:14s} {v['triangles']:4d} triangles  {' x '.join(f'{1000 * d:.0f}' for d in v['dimensionsMeters'])} mm")
    print(os.path.getsize(out + '.glb') // 1024, 'kB')


if __name__ == '__main__':
    main()
