"""Bunches of small round berries on their stalks, written straight to a .glb: no Blender, no baking.

    python scripts/make_berries.py american_holly [--sheet out.jpg]

Needs Python 3 with numpy and pillow. A berry of a few millimetres is a lathe body with a mark at its end; its maps can be drawn from the same functions
that shape it. Writes assets/fruits/<name>_berries.glb (metres, Y up, the stalks' common foot on top and the berries below it, as core/fruit.js expects)
and <name>_berries.json (triangles, size, maps). Two skins lie side by side in one picture, the second 0.5 further in u (the species' `skin`).

A bunch:
  size        the berry's width and height (m)
  berries     [azimuth, tilt off the hang (degrees), stalk (m), share of the full size] each
  stalk       its thickness at foot and berry (m) and colour (sRGB)
  skins       two of { rgb, foot, tip: colours (sRGB) of the body, round the stalk, at the end; streaks, dots: their strength; rough }
  end         the mark at the far end: { r (m), lobes, rgb }
  calyx       the scales round the stalk's end: { r (m), lobes, rgb }
"""
import argparse
import io
import json
import math
import os
import struct

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BUNCHES = {
    # Ilex opaca: hard round drupes of 8 to 9 mm on stalks of half a centimetre, one to three in a leaf's axil and the leaves close together, so that they
    # sit in bunches of five and six round the twig; dull green in summer, scarlet from October
    # until the birds have had them in spring. At the far end the dried, black, four-lobed stigma.
    'american_holly': dict(size=(0.0086, 0.0084), berries=[(20, 48, 0.0072, 1.0), (142, 38, 0.0080, 0.94), (262, 62, 0.0060, 0.9), (78, 100, 0.0058, 0.97), (205, 106, 0.0064, 0.92), (318, 112, 0.0052, 0.95)], stalk=dict(foot=0.0011, end=0.0008, rgb=(112, 112, 66)),
                           skins=[dict(rgb=(104, 126, 62), foot=(126, 140, 76), tip=(94, 114, 58), streaks=0.10, dots=0.12, rough=0.42), dict(rgb=(184, 24, 18), foot=(164, 34, 20), tip=(196, 30, 20), streaks=0.10, dots=0.08, rough=0.30)],
                           end=dict(r=0.0009, lobes=4, rgb=(38, 28, 22)), calyx=dict(r=0.0017, lobes=4, rgb=(104, 96, 54))),
    # Parthenocissus quinquefolia: a loose, hanging cluster on coral-red stalks, berries of 6 to 8 mm, green, then blue-black under a pale bloom.
    'virginia_creeper': dict(size=(0.0072, 0.0070), berries=[(15, 12, 0.052, 1.0), (75, 34, 0.040, 0.95), (140, 22, 0.058, 0.9), (200, 46, 0.034, 1.0), (262, 28, 0.047, 0.92), (320, 40, 0.042, 1.0), (45, 58, 0.030, 0.88), (170, 64, 0.028, 0.94), (290, 66, 0.031, 0.9), (110, 8, 0.036, 0.97)],
                             stalk=dict(foot=0.0014, end=0.0010, rgb=(176, 66, 58)), skins=[dict(rgb=(118, 134, 76), foot=(134, 128, 82), tip=(112, 126, 74), streaks=0.08, dots=0.1, rough=0.5), dict(rgb=(42, 48, 84), foot=(70, 60, 88), tip=(58, 68, 104), streaks=0.3, dots=0.1, rough=0.52)],
                             end=dict(r=0.0006, lobes=5, rgb=(40, 32, 30)), calyx=dict(r=0.0013, lobes=5, rgb=(150, 60, 54))),
    # Toxicodendron radicans: crowded little drupes of 4 to 5 mm, green, then ivory with fine grooves, all winter long.
    'poison_ivy': dict(size=(0.0048, 0.0043), berries=[(10, 14, 0.030, 1.0), (60, 40, 0.022, 0.95), (105, 24, 0.034, 0.9), (150, 52, 0.018, 1.0), (195, 18, 0.026, 0.92), (240, 44, 0.024, 1.0), (285, 30, 0.031, 0.9), (330, 56, 0.019, 0.96), (35, 70, 0.014, 0.9), (125, 74, 0.013, 1.0), (220, 72, 0.015, 0.94), (310, 78, 0.012, 0.9)],
                       stalk=dict(foot=0.0010, end=0.0007, rgb=(134, 116, 78)), skins=[dict(rgb=(124, 146, 72), foot=(132, 142, 78), tip=(118, 136, 70), streaks=0.1, dots=0.06, rough=0.5), dict(rgb=(214, 204, 172), foot=(188, 172, 132), tip=(204, 192, 158), streaks=0.12, dots=0.05, rough=0.6)],
                       end=dict(r=0.0005, lobes=3, rgb=(60, 46, 34)), calyx=dict(r=0.0010, lobes=5, rgb=(120, 98, 62))),
}
SEG, RINGS, SIDES = 7, (0.24, 0.62), 3      # corners round a berry, its rings from stalk to end, sides of a stalk
W, H, BODY = 256, 256, 0.26                             # one skin's picture; the body above this share of it, the stalk below


def lin(c): c = np.asarray(c, np.float64) / 255; return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def profile(size, t):
    """Radius and depth below the stalk's end at t, 0 there and 1 at the far end: a ball, a little hollow at the stalk."""
    r, z = 0.5 * size[0] * np.sin(np.pi * t) ** 0.94, 0.5 * size[1] * (1 - np.cos(np.pi * t))
    return r, z + 0.0004 * np.exp(-(r / 0.0012) ** 2) * (np.asarray(t) < 0.5)


def body(size):
    """One berry hanging from the origin along -Y: points, normals, uv (within one skin), triangles."""
    P, N, UV, F = [], [], [], []
    for t in (0.0, *RINGS, 1.0):
        r, z = profile(size, t); r1, z1 = profile(size, min(1, t + 0.02)); r0, z0 = profile(size, max(0, t - 0.02)); slope = np.array([z1 - z0, r1 - r0]); slope /= np.linalg.norm(slope)
        for k in range(SEG + 1):
            a = 2 * math.pi * (k + (0.5 if t in (0.0, 1.0) else 0)) / SEG; c, s = math.cos(a), math.sin(a)
            P.append((r * c, -z, r * s)); N.append((slope[0] * c, slope[1], slope[0] * s) if 0 < t < 1 else (0, 1 if t == 0 else -1, 0)); UV.append((min(1, (k + (0.5 if t in (0.0, 1.0) else 0)) / SEG), 1 - (1 - BODY) * t))
    row = SEG + 1; rows = len(RINGS) + 2
    for j in range(rows - 1):
        for k in range(SEG):
            a, b, c, d = j * row + k, j * row + k + 1, (j + 1) * row + k, (j + 1) * row + k + 1
            if j > 0: F.append((a, b, c))
            if j < rows - 2: F.append((b, d, c))
    return np.array(P), np.array(N, float), np.array(UV), np.array(F)


def turned(v, tilt, azimuth):
    """v, hanging along -Y, leaned out by `tilt` toward `azimuth`."""
    c, s = math.cos(tilt), math.sin(tilt); x, y, z = v[:, 0], v[:, 1], v[:, 2]; x, y = x * c - y * s, x * s + y * c
    c, s = math.cos(azimuth), math.sin(azimuth); return np.stack([x * c - z * s, y, x * s + z * c], 1)


def bunch(b):
    P, N, UV, F, n = [], [], [], [], 0

    def add(p, q, uv, f):
        nonlocal n
        P.append(p); N.append(q); UV.append(uv); F.append(f + n); n += len(p)

    for i, (azimuth, tilt, stalk, share) in enumerate(b['berries']):
        a, t = math.radians(azimuth), math.radians(tilt); p, q, uv, f = body([s * share for s in b['size']])
        spin = 2.4 * i; c, s = math.cos(spin), math.sin(spin); R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]); p, q = p @ R, q @ R
        add(turned(p + [0, -stalk, 0], t, a), turned(q, t, a), uv, f)
        ring = [(math.cos(2 * math.pi * k / SIDES), math.sin(2 * math.pi * k / SIDES), k / SIDES) for k in range(SIDES + 1)]; lines = [(0.0, b['stalk']['foot']), (-stalk - 0.0005, b['stalk']['end'])]
        p = np.array([(r / 2 * x, y, r / 2 * z) for y, r in lines for x, z, _ in ring]); q = np.array([(x, 0, z) for _ in lines for x, z, _ in ring], float)
        uv = np.array([(0.02 + 0.96 * u, 0.02 + (BODY - 0.08) * (1 - j)) for j in range(2) for _, _, u in ring]); m = SIDES + 1
        add(turned(p, t, a), turned(q, t, a), uv, np.array([t3 for k in range(SIDES) for t3 in ((k, k + 1, m + k), (k + 1, m + k + 1, m + k))]))
    return [np.concatenate(x) for x in (P, N, UV, F)]


def paint(b, skin, rng):
    """One skin's colour (linear), height (m) and roughness, W x H, v up."""
    U, V = np.meshgrid((np.arange(W) + 0.5) / W, 1 - (np.arange(H) + 0.5) / H); t = np.clip((1 - V) / (1 - BODY), 0, 1); a = 2 * np.pi * U; r = 0.5 * b['size'][0] * np.sin(np.pi * t)
    def wave(n, m): return sum(np.cos(k * a + rng.uniform(0, 6.28) + j * 2.2 * t + rng.uniform(0, 6.28)) for k in range(1, n) for j in range(m)) / math.sqrt(n * m / 2)
    col = lin(skin['rgb'])[None, None] * np.ones((H, W, 1)); f = smooth(0.42, 0.02, t)[..., None]; col = col * (1 - f) + lin(skin['foot']) * f; f = smooth(0.62, 0.98, t)[..., None]; col = col * (1 - f) + lin(skin['tip']) * f
    col = col * (1 + skin['streaks'] * 0.5 * wave(5, 2))[..., None]; high = 2e-5 * wave(4, 3); rough = skin['rough'] + 0.03 * wave(4, 3)
    for _ in range(46):                                                                  # small pale pores
        u0, t0 = rng.random(), 0.12 + 0.76 * rng.random(); d = np.hypot(((U - u0 + 0.5) % 1 - 0.5) * 2 * np.pi * np.maximum(r, 1e-4), (t - t0) * np.pi * 0.5 * b['size'][1]); k = np.exp(-(d / 0.00012) ** 2); col = col * (1 + skin['dots'] * 4 * k)[..., None]; high = high - 1.5e-5 * k
    for mark, near in ((b['end'], t > 0.5), (b['calyx'], t < 0.5)):                       # a lobed button at the end, small scales round the stalk
        edge = mark['r'] * (0.72 + 0.28 * np.abs(np.cos(mark['lobes'] * a / 2)) ** 0.7); k = near * smooth(1.08, 0.9, r / edge); shade = 0.75 + 0.25 * smooth(0, 1, r / edge)
        col = col * (1 - k[..., None]) + lin(mark['rgb']) * shade[..., None] * k[..., None]; high = high + 1.6e-4 * k; rough = rough * (1 - k) + 0.8 * k
    s = V < BODY - 0.02; col[s] = (lin(b['stalk']['rgb'])[None, None] * (0.8 + 0.3 * rng.random((H, 1, 1))) * np.ones((H, W, 1)))[s]; rough[s] = 0.7; high[s] = 0
    return col, high, rough


def pictures(b):
    rng = np.random.default_rng(11); sets = [paint(b, s, rng) for s in b['skins']]; col = np.concatenate([s[0] for s in sets], 1); rough = np.concatenate([s[2] for s in sets], 1); normal = []
    for _, high, _ in sets:
        du = math.pi * b['size'][0] * 0.8 / W; dv = math.pi * 0.5 * b['size'][1] / (H * (1 - BODY)); gx = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) / (2 * du); gy = np.gradient(high, axis=0) / dv
        n = np.stack([-gx, gy, np.ones_like(gx)], 2); normal.append(n / np.linalg.norm(n, axis=2, keepdims=True))
    to = lambda x: Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB'); one = np.ones_like(rough)
    return to(np.concatenate(normal, 1) * 0.5 + 0.5), to(srgb(col)), to(np.stack([one, np.clip(rough, 0.05, 1), 0 * one], 2))


def write_glb(path, name, P, N, UV, F, images):
    UV = UV * [0.5, 1]; UV[:, 1] = 1 - UV[:, 1]                                             # glTF counts v from the top
    blobs = [P.astype('<f4').tobytes(), N.astype('<f4').tobytes(), UV.astype('<f4').tobytes(), F.astype('<u2').tobytes()]
    for im in images: f = io.BytesIO(); im.save(f, 'PNG', optimize=True); blobs.append(f.getvalue())
    views, data = [], b''
    for i, x in enumerate(blobs): views.append({'buffer': 0, 'byteOffset': len(data), 'byteLength': len(x), **({'target': 34963 if i == 3 else 34962} if i < 4 else {})}); data += x + b'\0' * (-len(x) % 4)
    acc = lambda v, t, n, c=5126, **k: {'bufferView': v, 'componentType': c, 'count': n, 'type': t, **k}
    doc = {'asset': {'version': '2.0', 'generator': 'scripts/make_berries.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': name}],
           'meshes': [{'name': name, 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
           'materials': [{'name': name, 'doubleSided': True, 'normalTexture': {'index': 0}, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 1}, 'metallicFactor': 0, 'metallicRoughnessTexture': {'index': 2}}}],
           'textures': [{'source': k, 'sampler': 0} for k in range(3)], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'images': [{'bufferView': 4 + k, 'mimeType': 'image/png'} for k in range(3)],
           'accessors': [acc(0, 'VEC3', len(P), min=P.min(0).tolist(), max=P.max(0).tolist()), acc(1, 'VEC3', len(N)), acc(2, 'VEC2', len(UV)), acc(3, 'SCALAR', F.size, 5123)], 'bufferViews': views, 'buffers': [{'byteLength': len(data)}]}
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + data)


def main():
    a = argparse.ArgumentParser(); a.add_argument('kind', choices=BUNCHES); a.add_argument('--sheet'); a = a.parse_args(); b = BUNCHES[a.kind]; name = a.kind + '_berries'
    P, N, UV, F = bunch(b); images = pictures(b); out = os.path.join(ROOT, 'assets', 'fruits', name); write_glb(out + '.glb', name, P, N, UV, F, images); size = P.max(0) - P.min(0)
    json.dump({'asset': name, 'source': 'scripts/make_berries.py: lathe bodies and stalks, their maps drawn from the same functions', 'triangles': len(F), 'dimensionsMeters': [round(float(x), 5) for x in size], 'maps': ['base_color', 'normal', 'roughness'], 'mapSize': [2 * W, H]}, open(out + '.json', 'w', newline='\n'), indent=2)
    if a.sheet: s = Image.new('RGB', (2 * W, 3 * H)); [s.paste(im, (0, k * H)) for k, im in enumerate((images[1], images[0], images[2]))]; s.save(a.sheet)
    print(name, len(F), 'triangles', os.path.getsize(out + '.glb') // 1024, 'kB', [round(float(x) * 1000, 1) for x in size], 'mm')


if __name__ == '__main__':
    main()
