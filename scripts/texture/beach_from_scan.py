"""The sand of a beach, from a scan of real sand: its colour, and its relief in one picture.

    python scripts/texture/beach_from_scan.py scripts/texture/recipes/<name>.json

Writes assets/ground/<name>_albedo.png and <name>_relief.png: in red and green the normal's x and y (green up), in blue the height. Two pictures a layer instead of four, because the ground of the island blends several
layers and a shader reads sixteen pictures at most. The recipe: "name"; "metres": how wide the scan is in life (src/core/island-ground.js lays it on by it: LAYERS); "size" in texels; "scan": an archive { url, file }
of the scan's maps; "photos": page, licence; "colour": the mean colour (sRGB) the sand is to have; "flat": how much of its broad patches of light and dark, and of its broad humps, goes (0..1), so that one does not
see it repeat; "contrast": how strongly the grains stand out in colour; "albedo": false for a layer that lends its relief alone. Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import io, json, os, sys, zipfile
import cv2, numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from petals import ROOT, blur, fetch, lin, srgb
from palette import save

r = json.load(open(sys.argv[1], encoding='utf-8')); n = r['size']; pack = zipfile.ZipFile(fetch(r['scan'])); out = os.path.join(ROOT, 'assets', 'ground', r['name'])
def read(what, mode): return Image.open(io.BytesIO(pack.read(next(f for f in pack.namelist() if what in f and f.lower().endswith(('.jpg', '.png')))))).convert(mode)
wrap = lambda a, s: blur(np.tile(a, (3, 3) + (1,) * (a.ndim - 2)), s, s)[n:2 * n, n:2 * n]  # (the picture goes on into itself at its edges)
byte = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8); flat = r.get('flat', 0.7); said = []

if r.get('albedo', True):
    lg = np.log(np.maximum(lin(np.asarray(read('_Color', 'RGB').resize((n, n), Image.LANCZOS), np.float32) / 255).astype(np.float32), 1e-4)); mean = lg.mean((0, 1))
    lg = lg - flat * (wrap(lg, n * 0.06) - mean); c = np.exp(mean + (lg - mean) * r.get('contrast', 1)); c = c * (lin(np.array(r['colour'], float) / 255) / c.mean((0, 1))).astype(np.float32)
    save(f'{out}_albedo.png', byte(srgb(np.clip(c, 0, 1))), False); said.append(f"mean sRGB {np.round(srgb(c.mean((0, 1))) * 255).astype(int).tolist()}")

v = np.asarray(read('_NormalGL', 'RGB'), np.float32) / 127.5 - 1; slope = v[..., :2] / np.maximum(v[..., 2:], 0.15); slope = cv2.resize(slope, (n, n), interpolation=cv2.INTER_AREA); slope = slope - flat * wrap(slope, n * 0.10)
h = np.asarray(read('_Displacement', 'F').resize((n, n), Image.LANCZOS), np.float32); h = h - flat * wrap(h, n * 0.10); lo, hi = np.quantile(h, [0.005, 0.995])
up = 1 / np.sqrt(1 + (slope ** 2).sum(-1, keepdims=True)); relief = np.dstack([slope * up * 0.5 + 0.5, np.clip((h - lo) / (hi - lo), 0, 1)[..., None]]); save(f'{out}_relief.png', byte(relief), True)
print(r['name'], *said, f'steepness {np.sqrt((slope ** 2).sum(-1).mean()):.3f}', ' '.join(f"{k} {os.path.getsize(f'{out}_{k}.png') / 1e6:.2f} MB" for k in ('albedo', 'relief') if os.path.exists(f'{out}_{k}.png')))
