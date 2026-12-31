"""Loose leaves out of scanned sets of them, each brought upright into a cell of one picture: the dead leaves of a forest's floor.

    python scripts/texture/leaves_from_scan.py scripts/texture/recipes/<name>.json [--look sheet.jpg]

A set is a zip of colour, normal (green up), roughness and opacity with a dozen leaves side by side. Each leaf is found by its outline, turned so that it stands on its stalk's end or its tip, and laid into
its cell with its relief turned along. Out come, in assets/leaves/: <name>_albedo.png (with alpha), _normal.png, _roughness.png, _translucency.png; and, written into the recipe as "cells", each leaf's
rectangle and its length and width in life (mm).

The recipe: "name", "sheet": [width, height], "grid": [columns, rows], "photos": the sets (id, url, file, page, license, "mm": how wide the whole picture is in life), and "pieces", one a cell:
  scan    the set's id        leaf   which of its leaves, counted from the upper left by rows
  colour  its mean colour (sRGB), if it is to be another; even: how much of its patches of light and dark goes (0..1)
  through how much of its colour the light has that comes through it (0..1)

Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import json, os, sys, zipfile
import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from petals import blur, fetch, lin, srgb
from compose_shoots import LEAVES, filled
from palette import save

SETS = {}


def leaves(src):
    """the leaves of a set: its maps, and every leaf's outline as [mask, middle, the way it lies, half length, half width]"""
    if src['id'] in SETS: return SETS[src['id']]
    z = zipfile.ZipFile(fetch(src)); read = lambda what: np.asarray(Image.open(z.open(next(n for n in z.namelist() if what in n and n.lower().endswith(('.jpg', '.png'))))).convert('RGB'), np.float32) / 255
    maps = {'colour': lin(read('_Color')).astype(np.float32), 'normal': read('_NormalGL') * 2 - 1, 'rough': read('_Roughness')[..., 0], 'alpha': read('_Opacity')[..., 0]}; n, lab, stat, mid = cv2.connectedComponentsWithStats((maps['alpha'] > 0.5).astype(np.uint8)); out = []
    for k in range(1, n):
        if stat[k, 4] < 0.002 * lab.size: continue
        y, x = np.nonzero(lab == k); c = np.array([x.mean(), y.mean()]); d = np.stack([x, y], -1) - c; w, v = np.linalg.eigh(np.cov(d.T)); way = v[:, 1]; along, across = d @ way, d @ np.array([-way[1], way[0]])
        lo, hi = along.min(), along.max(); thin = lambda s: np.ptp(across[np.abs(along - s) < 0.04 * (hi - lo)]) if (np.abs(along - s) < 0.04 * (hi - lo)).any() else 0
        if thin(lo + 0.06 * (hi - lo)) > thin(hi - 0.06 * (hi - lo)): way = -way; along, across = -along, -across; lo, hi = along.min(), along.max() # (the thin end below: its stalk)
        out.append(dict(k=k, c=c + way * (lo + hi) / 2 + np.array([-way[1], way[0]]) * (across.min() + across.max()) / 2, way=way, long=(hi - lo), wide=np.ptp(across)))
    row = 0.09 * maps['alpha'].shape[0]; out.sort(key=lambda l: (round(l['c'][1] / row), l['c'][0])); SETS[src['id']] = maps, lab, out; return SETS[src['id']]


def main():
    file = sys.argv[1]; recipe = json.load(open(file, encoding='utf-8')); W, H = recipe['sheet']; cols, rows = recipe['grid']; src = {p['id']: p for p in recipe['photos']}; cells = []; cw, ch = W // cols, H // rows; SS = 2
    rgb, alpha, normal, rough, thru = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32), np.zeros((H, W, 3), np.float32) + np.float32([0, 0, 1]), np.zeros((H, W), np.float32) + 0.8, np.zeros((H, W, 3), np.float32)
    for i, r in enumerate(recipe['pieces']):
        maps, lab, found = leaves(src[r['scan']]); l = found[r['leaf']]; side, up = np.array([-l['way'][1], l['way'][0]]), l['way']; px = max(l['long'] / (ch - 14), l['wide'] / (cw - 14)); w, h = cw * SS, ch * SS
        u, v = np.meshgrid(((np.arange(w) + 0.5) / SS - cw / 2) * px, (ch / 2 - (np.arange(h) + 0.5) / SS) * px); at = (l['c'] + u[..., None] * side + v[..., None] * up).astype(np.float32); only = cv2.dilate((lab == l['k']).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32)
        soft = max(0.3, 0.45 * px / SS); look = lambda m: cv2.resize(cv2.remap(cv2.GaussianBlur(m, (0, 0), soft), at[..., 0], at[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT), (cw, ch), interpolation=cv2.INTER_AREA)
        a = look(maps['alpha'] * only); c = look(maps['colour'] * (maps['alpha'] * only)[..., None]) / np.maximum(a, 1e-3)[..., None]; n = look(maps['normal']); x, y = side * [1, -1], up * [1, -1] # (the picture's own y runs down, its relief's green up)
        n = np.stack([n[..., 0] * x[0] + n[..., 1] * x[1], n[..., 0] * y[0] + n[..., 1] * y[1], n[..., 2]], -1); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6); on = a > 0.5
        lg = np.log(np.maximum(c, 1e-4)); lg = lg - r.get('even', 0.0) * (blur(lg, cw * 0.18, cw * 0.18, np.maximum(a, 1e-6)) - lg[on].mean(0)); c = np.exp(lg)
        if 'colour' in r: c = c * (lin(np.array(r['colour'], float) / 255) / c[on].mean(0)).astype(np.float32)
        x0, y0 = i % cols * cw, i // cols * ch; box = np.s_[y0:y0 + ch, x0:x0 + cw]; rgb[box], alpha[box], normal[box], rough[box] = filled(c.astype(np.float32), a), a, n, look(maps['rough']); thru[box] = rgb[box] * r.get('through', 0.25); mm = src[r['scan']]['mm'] / maps['alpha'].shape[1]
        cells.append(dict(uv=[round(q, 5) for q in (x0 / W, 1 - (y0 + ch) / H, (x0 + cw) / W, 1 - y0 / H)], mm=[round(cw * px * mm, 1), round(ch * px * mm, 1)])); print(f"{i:3} {r['scan']} {r['leaf']:2}  {l['long'] * mm:.0f} x {l['wide'] * mm:.0f} mm, {1 / px:.2f} texels a pixel, mean sRGB {np.round(srgb(c[on].mean(0)) * 255).astype(int).tolist()}")
    byte = lambda q: np.clip(np.round(q * 255), 0, 255).astype(np.uint8); stem = os.path.join(LEAVES, recipe['name']); Image.fromarray(np.dstack([byte(srgb(rgb)), byte(alpha)])).save(f'{stem}_albedo.png', optimize=True); save(f'{stem}_normal.png', byte(normal * 0.5 + 0.5), True)
    Image.fromarray(byte(np.clip(rough, 0.3, 1))).save(f'{stem}_roughness.png', optimize=True); save(f'{stem}_translucency.png', byte(srgb(thru)), False); print(' '.join(f"{k} {os.path.getsize(f'{stem}_{k}.png') / 1e6:.2f} MB" for k in ('albedo', 'normal', 'roughness', 'translucency'))); recipe['cells'] = cells
    text = json.dumps({k: v for k, v in recipe.items() if k not in ('photos', 'pieces', 'cells')}, ensure_ascii=False)[:-1] + ''.join(f',\n "{k}": [\n  ' + ',\n  '.join(json.dumps(v, ensure_ascii=False) for v in recipe[k]) + '\n ]' for k in ('photos', 'pieces', 'cells')) + '\n}\n'; open(file, 'w', encoding='utf-8', newline='\n').write(text)
    if '--look' in sys.argv: light = np.float32([-0.62, 0.42, 0.66]); shade = np.clip(normal @ (light / np.linalg.norm(light)), 0, 1)[..., None]; A = alpha[..., None]; back = np.float32([0.13, 0.14, 0.15]); Image.fromarray(np.hstack([byte(srgb(rgb * A + back * (1 - A))), byte(srgb(rgb * (0.25 + 1.05 * shade) * A + back * (1 - A)))])).save(sys.argv[sys.argv.index('--look') + 1], quality=90)


if __name__ == '__main__':
    main()
