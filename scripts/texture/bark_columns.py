"""Several barks side by side on one picture, each in a column of its own: a vine's skins by their age, and the bark and wood of what it climbs.

    python scripts/texture/bark_columns.py scripts/texture/recipes/<vine>_bark.json [--look sheet.jpg] [--source <folder>]

A vine and its support are one mesh with one bark. Each stem wears the column of its age, half round it and back again, so a column has to close up and down only (src/core/twining.js, `wears`;
params.climb.skins says where each column lies and how many metres it covers). Out come assets/bark/<name>_albedo.png, _normal.png and _roughness.png.

The recipe: "size": [width, height] (texels), "photos" (url, file, page, license, note), and "columns", from left to right, each with "wide" (texels), "mm" (the size of a texel) and one of
  scan    a measured bark: library, id, resolution, metres as in bark_from_scan.py; the scan has to close up and down over the picture's height by itself. `from`: how far to the right in it the column begins, metres
  tile    a bark of this library: { name, metres }, `from` as above
  photo   the skin of a stem in a photograph: left, right (its two edges, from above down, in pixels), thick_mm, colour, clear, patch_mm, seed: all as in stem_skin.py; vivid, contrast: how much of its colours'
          and its tones' differences stays; clone: [x, y, r, dx, dy], round places covered with the bark that lies dx, dy from them. Its relief is built from what is on it:
          forms: ridges, pores, scars, cracks, found by their size and tone, each with a height in millimetres, as in bark_from_photos.py. Brightness is never read as height
and with
  colour  for a scan or tile as in bark_from_scan.py (white_balance, lum, ...); a tile without it stays as it is
  closes  true, for a scan or tile: it closes from side to side as well, less a margin of 6 texels: for a trunk that wears it once round
  relief  its strength (1 as measured or built)
  gloss   { mean, spread } of a scan or tile; of a photograph { mean, rough }: the smooth skin's roughness and that of the forms on it
Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bark_from_photos as photos
import bark_from_scan as scan
from bark_relief import LUM, ROOT, blur, lin_to_srgb, srgb_to_lin
from palette import save
from small_leaves import sampled
import stem_skin

BARK, MARGIN = os.path.join(ROOT, 'assets', 'bark'), 6 # (texels of a column that closes round a trunk on either side of what the trunk wears)


def measured(c, H, source):
    """a column of a scan or of one of the library's own barks: colour (linear), slopes, roughness"""
    if 'tile' in c:
        files = {k: os.path.join(BARK, f"{c['tile']['name']}_{v}.png") for k, v in (('colour', 'albedo'), ('normal', 'normal'), ('rough', 'roughness'))}; wide = high = c['tile']['metres']
    else:
        files = scan.fetch(c['scan'], source); wide, high = c['scan']['metres']
    times = high * 1000 / (H * c['mm']); assert abs(times - 1) < 0.02, f'the picture is {H * c["mm"]:.0f} mm high, the bark {high * 1000:.0f}: it would not close'
    m = scan.scaled(files, round(wide * 1000 / c['mm']), H); scale = 1000 / c['mm']
    if 'colour' in c:
        z = scan.summed(m['slope'], c['mm']); m.setdefault('shelter', scan.shelter_of(z, c['mm'])); height = m.get('height', z); m['colour'] = scan.grade(m, scan.ranked(height - blur(height, 0.05 * scale)), c['colour'], scale)
    x = np.arange(c['wide']) + round(c.get('from', 0) * scale); take = lambda a: np.take(a, x, 1, mode='wrap'); G = c.get('gloss', {})
    if c.get('closes'): # (it goes once round a trunk: its far edge joined to its near one along the cheapest cut, and a margin of what comes next on either side)
        own, lap = c['wide'] - 2 * MARGIN, round(0.3 * c['wide']); part = {k: np.take(v, np.arange(own + lap) + x[0], 1, mode='wrap') for k, v in m.items() if k in ('colour', 'slope', 'rough', 'height')}; part['spread'] = float(m['height'].std() * 2 + 1e-6) if 'height' in m else 1.0
        closed, price = scan.joined(part, own, lap, 1); m = {**m, **{k: v for k, v in closed.items() if k != 'spread'}}; x = np.arange(c['wide']) - MARGIN; print(f'  closed round the trunk; the seam costs {price:.2f}')
    rough = take(m['rough']); mean = float(rough.mean())
    return take(m['colour']), take(m['slope']) * c.get('relief', 1), np.clip(G.get('mean', mean) + (rough - mean) * G.get('spread', 1), 0.2, 1)


def photographed(c, H, folder, notes):
    """a column of a stem's skin out of a photograph, its relief built from the forms on it"""
    p = photos.picture({**notes[c['photo']], **({'clone': c['clone']} if 'clone' in c else {})}, folder); W = c['wide']; again = 1 / (np.pi * c['thick_mm'] / c['mm'] / W)          # (stem_skin.py goes once round a stem; a column holds so much of it)
    r = {**c, 'thick_mm': c['thick_mm'], 'ribs': 0}; whole = round(np.pi * c['thick_mm'] / c['mm']); col, _, _ = stem_skin.skin(p, r, max(whole, W), H); col = np.ascontiguousarray(col[:, :W]); reach = 160
    if {'vivid', 'contrast'} & set(c): col = scan.grade({'colour': col}, None, {'white_balance': c['colour'], 'lum': float(srgb_to_lin(np.float32(c['colour']) / 255) @ LUM), 'vivid': c.get('vivid', 1), 'contrast': c.get('contrast', 1)}, 1000 / c['mm']).astype(np.float32)
    more = np.concatenate([col[-reach:], col, col[:reach]]); z, cork = photos.forms(more, c['forms'], 1000 / c['mm']); z, cork = z[reach:-reach] * c.get('relief', 1), cork[reach:-reach]      # (its ends see one another: it closes)
    up = lambda a: np.concatenate([a[-1:], a, a[:1]]); d = up(z); dy = (d[:-2] - d[2:]) * 0.5 / c['mm']; dx = np.gradient(z, axis=1) / c['mm']; G = c.get('gloss', {})
    return col, np.stack([-dx, -dy], -1), np.clip(G.get('mean', 0.8) + (G.get('rough', 0.95) - G.get('mean', 0.8)) * cork, 0.2, 1)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('recipe'); ap.add_argument('--look', help='also save the columns, plain and in a low light'); ap.add_argument('--source', default=os.path.join(BARK, 'source'), help='where scans and photographs are kept')
    o = ap.parse_args(); r = json.load(open(o.recipe, encoding='utf-8')); W, H = r['size']; assert sum(c['wide'] for c in r['columns']) == W, 'the columns do not fill the picture'; parts = []
    for c in r['columns']:
        col, slope, rough = photographed(c, H, o.source, r['photos']) if 'photo' in c else measured(c, H, o.source); s = c.get('steepest', 2.5); t = np.linalg.norm(slope, axis=2, keepdims=True); slope = slope / np.sqrt(1 + (t / s) ** 2)
        n = np.dstack([slope, np.ones(slope.shape[:2], np.float32)]); n /= np.linalg.norm(n, axis=2, keepdims=True); parts.append((col, n, rough)); tilt = np.degrees(np.arccos(np.clip(n[..., 2], 0, 1))); a = col.reshape(-1, 3).mean(0)
        print(f"{c.get('photo') or c.get('scan', c.get('tile')).get('id', c.get('tile', {}).get('name')):24} {c['wide'] * c['mm']:.0f} x {H * c['mm']:.0f} mm, linear {np.round(a, 3).tolist()}, luminance {float(a @ LUM):.3f}, slopes {np.median(tilt):.0f} degrees in the middle and {np.percentile(tilt, 95):.0f} at the walls, "
              f"roughness {rough.mean():.2f}, across its upper and lower edge {scan.closes(np.log(np.maximum(col, 1e-3)))[1]:.2f}")
    col, n, rough = (np.concatenate([p[k] for p in parts], 1) for k in range(3)); byte = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8); stem = os.path.join(BARK, r['name'])
    save(stem + '_albedo.png', byte(lin_to_srgb(col))); save(stem + '_normal.png', byte(n * 0.5 + 0.5), True); Image.fromarray(byte(rough)).quantize(24).convert('L').save(stem + '_roughness.png', optimize=True); print({k: f"{os.path.getsize(f'{stem}_{k}.png') / 1e6:.2f} MB" for k in ('albedo', 'normal', 'roughness')})
    if o.look:
        L = np.float32([-0.72, 0.25, 0.55]); lit = np.clip(n @ (L / np.linalg.norm(L)), 0, 1)[..., None]; Image.fromarray(np.hstack([byte(lin_to_srgb(col)), byte(lin_to_srgb(np.clip(col * (0.25 + 1.35 * lit), 0, 1)))])).save(o.look, quality=93)


if __name__ == '__main__':
    main()
