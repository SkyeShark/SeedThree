"""Strings of small round berries: a bird cherry's or a black cherry's, a pea on its own stalk every half centimetre along one thin hanging axis. Written
straight to a .glb, as make_berries.py does for bunches (its skins are used here): no Blender, no baking.

    python scripts/make_berry_strings.py black_cherry [--sheet out.jpg]

Needs Python 3 with numpy and pillow. Writes assets/fruits/<name>_strings.glb (metres, Y up, the axis' upper end on top, hanging along -Y, as core/fruit.js
expects) and <name>_strings.json. The file holds several shapes under their own names (fruit.forms): each string whole, as `<shape>_light` with fewer
corners for the many, and as `<shape>_far`. All its skins lie side by side in one picture; the species' `skin` [k / how many, 0] puts on another one.
hanging_shoots.py takes the same strings for the pictures that show the crop from farther off.

A string:
  long, bare     the axis' length (m), and the share of it without berries at its upper end
  berries        how many
  size           a berry's width and height (m)
  stalk          [shortest, longest] of the berries' own stalks (m)
  lean           [least, most]: how far those stand off from the way the axis hangs (degrees)
  bow            how far the axis bends to one side and back (m)
  late           the share of its berries that are one skin behind the others (a few green among the red, a few red among the black)
The skins (as in make_berries.py), each with the colour of the axis and the stalks in that month.
"""
import argparse
import io
import json
import math
import os
import struct

import numpy as np
from PIL import Image

import make_berries as one

STRINGS = {
    # Prunus serotina: green and hard in June, 6 mm; dark red in July, 8 to 9 mm; black in late August on coral-red stalks, a red one or two still among them. The cup
    # of the flower stays round the stalk's end as a small dry collar. Colours read off CC0 photographs (inaturalist.org/photos/543829104 and 144419143 green,
    # 401765365 red, 680984042 black).
    'black_cherry': dict(
        shapes={
            'june_a': dict(long=0.118, bare=0.24, berries=19, size=(0.0062, 0.0058), stalk=(0.0035, 0.0055), lean=(50, 80), bow=0.007, late=0, seed=3),
            'june_b': dict(long=0.094, bare=0.30, berries=13, size=(0.0063, 0.0059), stalk=(0.0035, 0.0055), lean=(48, 78), bow=0.009, late=0, seed=8),
            'ripe_a': dict(long=0.124, bare=0.26, berries=16, size=(0.0089, 0.0085), stalk=(0.0040, 0.0062), lean=(46, 74), bow=0.008, late=0.13, seed=5),
            'ripe_b': dict(long=0.098, bare=0.32, berries=10, size=(0.0091, 0.0087), stalk=(0.0040, 0.0062), lean=(44, 72), bow=0.010, late=0.1, seed=12),
        },
        axis=dict(top=0.0016, end=0.0009), stem=0.0009,
        skins=[dict(rgb=(86, 106, 36), foot=(98, 112, 46), tip=(96, 94, 44), streaks=0.10, dots=0.05, rough=0.34, stalk=(100, 114, 46)),
               dict(rgb=(88, 13, 20), foot=(112, 28, 27), tip=(70, 11, 19), streaks=0.16, dots=0.05, rough=0.24, stalk=(140, 98, 52)),
               dict(rgb=(26, 10, 16), foot=(40, 12, 18), tip=(20, 9, 14), streaks=0.14, dots=0.05, rough=0.22, stalk=(118, 52, 42))],
        end=dict(r=0.0004, lobes=4, rgb=(92, 74, 44)), calyx=dict(r=0.0013, lobes=5, rgb=(112, 92, 48))),
    # Juniperus virginiana: cones that look like berries, 5 to 7 mm, a handful together on the short twigs behind a spray's end; white-green under their wax in June,
    # blue from September until the birds have had them. Both skins are photographed (CC0): two berries each, one for either half.
    'eastern_red_cedar': dict(
        shapes={
            'few': dict(long=0.030, bare=0.12, berries=5, size=(0.0060, 0.0057), stalk=(0.0025, 0.0060), lean=(48, 96), bow=0.004, late=0, seed=4),
            'many': dict(long=0.046, bare=0.10, berries=9, size=(0.0060, 0.0057), stalk=(0.0025, 0.0065), lean=(46, 100), bow=0.005, late=0, seed=9),
        },
        axis=dict(top=0.0014, end=0.0009), stem=0.0009,
        skins=[dict(rgb=(122, 150, 143), foot=(114, 140, 122), tip=(118, 146, 138), streaks=0.04, dots=0.02, rough=0.62, stalk=(92, 112, 48),
                    photo=dict(file='eastern_red_cedar_inat389647426.jpg', url='https://inaturalist-open-data.s3.amazonaws.com/photos/389647426/original.jpg', page='https://www.inaturalist.org/observations/220101043', license='CC0',
                               berries=((248, 1519, 36, 35), (552, 1483, 32, 31)))),
               # (the blue of photographs 337798375, 329316346 and 607595479; the one with the skin was taken with a violet cast)
               dict(rgb=(104, 121, 141), foot=(94, 107, 126), tip=(104, 121, 141), streaks=0.06, dots=0.02, rough=0.6, stalk=(120, 98, 58),
                    photo=dict(file='eastern_red_cedar_inat182775105.jpeg', url='https://inaturalist-open-data.s3.amazonaws.com/photos/182775105/original.jpeg', page='https://www.inaturalist.org/observations/108546453', license='CC0',
                               berries=((1122, 694, 45, 44), (1083, 759, 40, 40))))],
        end=dict(r=0.0003, lobes=3, rgb=(84, 82, 74)), calyx=dict(r=0.0010, lobes=4, rgb=(104, 96, 52))),
}
ROUGHLY ={'': dict(seg=6, rings=(0.27, 0.66), sides=3, steps=6), '_light': dict(seg=5, rings=(0.46,), sides=0, steps=3), '_far': dict(seg=4, rings=(), sides=0, steps=1)}


def places(s):
    """The axis as a line of points, and every berry: { at: its stalk's foot on the axis, way: the stalk's direction, stalk: its length, share: of the full size, late }"""
    rng = np.random.default_rng(s['seed']); t = np.linspace(0, 1, 41); a = rng.uniform(0, 2 * np.pi); side = np.array([math.cos(a), 0, math.sin(a)]); other = np.array([-side[2], 0, side[0]])
    line = np.outer(np.sin(t * np.pi * 1.6) * t, side) * s['bow'] + np.outer(np.sin(t * np.pi * 2.3 + 0.6) * t, other) * s['bow'] * 0.5 - np.outer(t, [0, s['long'], 0]); line -= line[0]
    berries = []; n = s['berries']; first = rng.uniform(0, 360)
    for i in range(n):
        u = s['bare'] + (1 - s['bare']) * min(1, (i + 0.5 + rng.uniform(-0.35, 0.35)) / n); az = math.radians(first + 137.5 * i + rng.normal(0, 16)); lean = math.radians(rng.uniform(*s['lean']) * (1 - 0.5 * max(0, u - 0.8) / 0.2))
        out = np.array([math.cos(az), 0, math.sin(az)]); berries.append(dict(at=np.array([np.interp(u, t, line[:, k]) for k in range(3)]), way=out * math.sin(lean) - np.array([0, 1, 0]) * math.cos(lean), stalk=rng.uniform(*s['stalk']), share=rng.uniform(0.86, 1.06), late=bool(rng.random() < s['late'])))
    return line, berries


def frame(down):
    """Two directions across `down`."""
    down = down / np.linalg.norm(down); a = np.cross(down, [0, 0, 1.0] if abs(down[2]) < 0.9 else [1.0, 0, 0]); a /= np.linalg.norm(a); return a, np.cross(down, a), down


def ball(size, at, down, seg, rings, spin=0.0):
    """One berry hanging from `at` along `down`: points, normals, uv (within one skin), triangles."""
    x, z, y = frame(down); P, N, UV, F = [], [], [], []; ts = (0.0, *rings, 1.0) if rings else (0.0, 0.5, 1.0); fat = {4: 1.16, 5: 1.05}.get(seg, 1.02)      # (few corners: as wide as the round one on the whole)
    for t in ts:
        r, d = one.profile(size, t); r *= fat; r1, d1 = one.profile(size, min(1, t + 0.02)); r0, d0 = one.profile(size, max(0, t - 0.02)); slope = np.array([d1 - d0, r1 - r0]); slope /= np.linalg.norm(slope); pole = t in (0.0, 1.0)
        for k in range(seg + 1):
            a = spin + 2 * math.pi * (k + (0.5 if pole else 0)) / seg; out = x * math.cos(a) + z * math.sin(a); P.append(at + out * r + y * d); N.append((y if t == 1 else -y) if pole else out * slope[0] - y * slope[1]); UV.append((min(1, (k + (0.5 if pole else 0)) / seg), 1 - (1 - one.BODY) * t))
    row = seg + 1
    for j in range(len(ts) - 1):
        for k in range(seg):
            a, b, c, d = j * row + k, j * row + k + 1, (j + 1) * row + k, (j + 1) * row + k + 1
            if j > 0: F.append((a, b, c))
            if j < len(ts) - 2: F.append((b, d, c))
    P, N, F = np.array(P), np.array(N, float), np.array(F); m = P[F]; turned = np.einsum('ij,ij->i', np.cross(m[:, 1] - m[:, 0], m[:, 2] - m[:, 0]), N[F].mean(1)) < 0; F[turned] = F[turned][:, ::-1]
    return P, N, np.array(UV), F


def rod(line, r0, r1, sides, closed=True):
    """A thin round rod along `line` in the colour of the stalks."""
    n = len(line); way = np.gradient(line, axis=0) if n > 2 else np.repeat((line[1:] - line[:1]), n, 0); P, N, UV, F = [], [], [], []
    for i in range(n):
        x, z, _ = frame(way[i]); r = r0 + (r1 - r0) * i / max(1, n - 1)
        for k in range(sides + 1): a = 2 * math.pi * k / sides; out = x * math.cos(a) + z * math.sin(a); P.append(line[i] + out * r); N.append(out); UV.append((0.02 + 0.96 * k / sides, 0.02 + (one.BODY - 0.08) * (1 - i / max(1, n - 1))))
    m = sides + 1
    for i in range(n - 1):
        for k in range(sides): a, b, c, d = i * m + k, i * m + k + 1, (i + 1) * m + k, (i + 1) * m + k + 1; F += [(a, b, c), (b, d, c)]
    P, N, F = np.array(P), np.array(N, float), np.array(F); q = P[F]; turned = np.einsum('ij,ij->i', np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), N[F].mean(1)) < 0; F[turned] = F[turned][:, ::-1]
    return P, N, np.array(UV), F


def ribbon(a, b, wide):
    """A stalk for the light body: two triangles, seen from both sides."""
    x, _, y = frame(b - a); n = np.cross(x, y); return np.array([a - x * wide / 2, a + x * wide / 2, b - x * wide / 2, b + x * wide / 2]), np.repeat(n[None], 4, 0), np.array([(0.1, 0.2), (0.9, 0.2), (0.1, 0.03), (0.9, 0.03)]), np.array([(0, 1, 2), (1, 3, 2)])


def string(b, name, how):
    """One string as a mesh; `how` finely (ROUGHLY). A berry that is `late` wears the skin before."""
    s = b['shapes'][name]; line, berries = places(s); count = len(b['skins']); parts = []; steps = np.linspace(0, len(line) - 1, how['steps'] + 1).round().astype(int)
    parts.append((*rod(line[steps], b['axis']['top'] / 2, b['axis']['end'] / 2, 3 if how['steps'] > 1 else 2), 0))
    for i, q in enumerate(berries):
        end = q['at'] + q['way'] * q['stalk']; size = [v * q['share'] for v in s['size']]; down = q['way'] * 0.75 - np.array([0, 0.35, 0])
        if how['sides']: parts.append((*rod(np.array([q['at'], end + q['way'] * 0.0004]), b['stem'] / 2 * 1.15, b['stem'] / 2, how['sides']), 0))
        elif how['steps'] > 1: parts.append((*ribbon(q['at'], end + q['way'] * 0.0006, b['stem'] * 1.3), 0))
        parts.append((*ball(size, end, down, how['seg'], how['rings'], 2.4 * i), 1 if q['late'] else 0))
    P, N, UV, F, n = [], [], [], [], 0
    for p, q, uv, f, late in parts: P.append(p); N.append(q); UV.append(uv / [count, 1] - [late / count, 0]); F.append(f + n); n += len(p)
    P, N, UV, F = (np.concatenate(x) for x in (P, N, UV, F))
    for _ in range(4):                                                                   # (core/fruit.js hangs a fruit by the middle of its top: the string swings round until its upper end is that)
        off = (P.max(0) + P.min(0)) / 2; share = np.clip(-P[:, 1] / s['long'], 0, 1)[:, None] ** 0.7; P = P - share * [off[0], 0, off[2]] * 1.3
    return P, N / np.linalg.norm(N, axis=1, keepdims=True), UV, F


def photographed(s, col):
    """A berry's body in the skin of two photographed ones, each seen from the side for one half of it: `berries`, [x, y, half its width, half its height] in pixels. The day's light is taken off, the mean is the skin's `rgb`."""
    path = os.path.join(one.ROOT, 'assets', 'leaves', 'sources', s['photo']['file'])
    if not os.path.exists(path): raise SystemExit(f"{path} is missing: {s['photo']['url']}")
    im = one.lin(np.asarray(Image.open(path).convert('RGB'), np.float64)); U, V = np.meshgrid((np.arange(one.W) + 0.5) / one.W, 1 - (np.arange(one.H) + 0.5) / one.H); t = np.clip((1 - V) / (1 - one.BODY), 0, 1) * np.pi; out, sum_ = np.zeros_like(col), np.zeros(U.shape)
    for half, (cx, cy, rx, ry) in enumerate(s['photo']['berries']):
        off = (U - 0.25 - 0.5 * half + 0.5) % 1 - 0.5; near = 1 - one.smooth(0.21, 0.29, np.abs(off)); x, y = cx + 0.9 * rx * np.sin(2 * np.pi * off).clip(-1, 1) * np.sin(t), cy - 0.9 * ry * np.cos(t); x = np.where(np.abs(off) > 0.25, cx + 0.9 * rx * np.sign(off) * np.sin(t), x)
        i, j = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = (x - i)[..., None], (y - j)[..., None]; got = (im[j, i] * (1 - fx) + im[j, i + 1] * fx) * (1 - fy) + (im[j + 1, i] * (1 - fx) + im[j + 1, i + 1] * fx) * fy; out += np.log(np.maximum(got, 2e-3)) * near[..., None]; sum_ += near
    out /= np.maximum(sum_, 1e-6)[..., None]; body = V >= one.BODY - 0.02; r = one.W // 7; round_ = np.arange(-2 * r, 2 * r + 1); g = np.exp(-0.5 * (round_ / r) ** 2); g /= g.sum(); broad = np.where(body[..., None], out, 0.0)
    wide = lambda m: np.apply_along_axis(lambda v: np.convolve(np.concatenate([v[-2 * r:], v, v[:2 * r]]), g, 'valid'), 1, np.apply_along_axis(lambda v: np.convolve(np.pad(v, 2 * r), g, 'valid'), 0, m))   # (it closes round the berry)
    broad = np.stack([wide(broad[..., k]) for k in range(3)], -1) / np.maximum(wide(body.astype(float)), 1e-3)[..., None]; skin = np.exp(out - broad); skin = skin / skin[body].mean(0) * one.lin(s['rgb']); return np.where(body[..., None], skin, col)


def skins(b):
    """The pictures: normal, colour, roughness, all skins side by side; and each one's parts for the pictures of twigs."""
    rng = np.random.default_rng(11); size = b['shapes'][next(iter(b['shapes']))]['size']; sets = [one.paint(dict(size=size, end=b['end'], calyx=b['calyx'], stalk=dict(rgb=s['stalk'])), s, rng) for s in b['skins']]; sets = [(photographed(s, col), high, rough) if 'photo' in s else (col, high, rough) for s, (col, high, rough) in zip(b['skins'], sets)]; normal = []
    for _, high, _ in sets:
        du = math.pi * size[0] * 0.8 / one.W; dv = math.pi * 0.5 * size[1] / (one.H * (1 - one.BODY)); gx = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) / (2 * du); gy = np.gradient(high, axis=0) / dv; n = np.stack([-gx, gy, np.ones_like(gx)], 2); normal.append(n / np.linalg.norm(n, axis=2, keepdims=True))
    return [dict(rgb=col, rough=rough, normal=n) for (col, _, rough), n in zip(sets, normal)]


def write(path, title, meshes, images):
    """All meshes in one .glb, one material: the first is the fruit, the others its forms."""
    blobs, acc, nodes, shapes = [], [], [], []
    def put(data, target): blobs.append((data, target)); return len(blobs) - 1
    for name, (P, N, UV, F) in meshes.items():
        UV = np.stack([UV[:, 0], 1 - UV[:, 1]], 1); at = len(acc)                                    # (glTF counts v from the top)
        for data, kind, what in ((P, 'VEC3', 5126), (N, 'VEC3', 5126), (UV, 'VEC2', 5126), (F, 'SCALAR', 5123)):
            raw = data.astype('<f4' if what == 5126 else '<u2').tobytes(); e = {'bufferView': put(raw, 34963 if what == 5123 else 34962), 'componentType': what, 'count': int(F.size if what == 5123 else len(data)), 'type': kind}
            if data is P: e.update(min=[float(v) for v in P.astype('<f4').min(0)], max=[float(v) for v in P.astype('<f4').max(0)])
            acc.append(e)
        nodes.append({'mesh': len(shapes), 'name': name}); shapes.append({'name': name, 'primitives': [{'attributes': {'POSITION': at, 'NORMAL': at + 1, 'TEXCOORD_0': at + 2}, 'indices': at + 3, 'material': 0}]})
    pics = []
    for im in images: f = io.BytesIO(); im.save(f, 'PNG', optimize=True); pics.append(put(f.getvalue(), None))
    views, data = [], b''
    for raw, target in blobs: views.append({'buffer': 0, 'byteOffset': len(data), 'byteLength': len(raw), **({'target': target} if target else {})}); data += raw + b'\0' * (-len(raw) % 4)
    doc = {'asset': {'version': '2.0', 'generator': 'scripts/make_berry_strings.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': shapes,
           'materials': [{'name': title, 'doubleSided': True, 'normalTexture': {'index': 0}, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 1}, 'metallicFactor': 0, 'metallicRoughnessTexture': {'index': 2}}}],
           'textures': [{'source': k, 'sampler': 0} for k in range(3)], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'images': [{'bufferView': v, 'mimeType': 'image/png'} for v in pics],
           'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(data)}]}
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + data)


def main():
    a = argparse.ArgumentParser(); a.add_argument('kind', choices=STRINGS); a.add_argument('--sheet'); a = a.parse_args(); b = STRINGS[a.kind]; name = a.kind + '_strings'
    meshes = {shape + more: string(b, shape, how) for more, how in ROUGHLY.items() for shape in b['shapes']}; own = skins(b); to = lambda x: Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB'); beside = lambda k: np.concatenate([s[k] for s in own], 1); rough = beside('rough'); full = np.ones_like(rough)
    images = to(beside('normal') * 0.5 + 0.5), to(one.srgb(beside('rgb'))), to(np.stack([full, np.clip(rough, 0.05, 1), 0 * full], 2)); out = os.path.join(one.ROOT, 'assets', 'fruits', name); write(out + '.glb', name, meshes, images)
    told = {k: dict(triangles=len(m[3]), dimensionsMeters=[round(float(v), 5) for v in m[0].max(0) - m[0].min(0)]) for k, m in meshes.items()}
    json.dump({'asset': name, 'source': 'scripts/make_berry_strings.py: lathe bodies on their stalks along an axis, their maps drawn from the functions that shape them', 'forms': told, 'maps': ['base_color', 'normal', 'roughness'], 'mapSize': [len(own) * one.W, one.H]}, open(out + '.json', 'w', newline='\n'), indent=2)
    if a.sheet: s = Image.new('RGB', (images[0].width, 3 * one.H)); [s.paste(im, (0, k * one.H)) for k, im in enumerate((images[1], images[0], images[2]))]; s.save(a.sheet)
    for k, v in told.items(): print(f"{k:14s} {v['triangles']:4d} triangles  {' x '.join(f'{1000 * d:.0f}' for d in v['dimensionsMeters'])} mm")
    print(os.path.getsize(out + '.glb') // 1024, 'kB')


if __name__ == '__main__':
    main()
