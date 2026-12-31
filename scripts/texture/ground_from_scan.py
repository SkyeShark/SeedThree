"""The ground a plant stands on, from a scan of real ground (colour, normal, roughness): the floor of a wood.

    python scripts/texture/ground_from_scan.py scripts/texture/recipes/<name>.json

Writes assets/ground/<name>_albedo.png, _normal.png, _roughness.png. The recipe: "name"; "metres": how wide the scan is in life (src/core/terrain-material.js lays the picture on by it: GROUNDS); "size" in
texels; "maps": { albedo, normal (green up), roughness }, each { url, file }; "photos": page, licence; "colour": its mean colour (sRGB), if it is to be another; "flat": how much of its broad patches of light
and dark goes (0..1), so that one does not see it repeat. Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import json, os, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from petals import ROOT, blur, fetch, lin, srgb
from palette import save

r = json.load(open(sys.argv[1], encoding='utf-8')); n = r['size']; out = os.path.join(ROOT, 'assets', 'ground', r['name']); read = lambda k: Image.open(fetch(r['maps'][k])).convert('RGB').resize((n, n), Image.LANCZOS)
c = lin(np.asarray(read('albedo'), np.float32) / 255).astype(np.float32); lg = np.log(np.maximum(c, 1e-4))
wrap = lambda a, s: blur(np.tile(a, (3, 3, 1)), s, s)[n:2 * n, n:2 * n]                    # (the picture goes on into itself at its edges)
lg = lg - r.get('flat', 0.6) * (wrap(lg, n * 0.11) - lg.mean((0, 1))); c = np.exp(lg)
if 'colour' in r: c = c * (lin(np.array(r['colour'], float) / 255) / c.mean((0, 1))).astype(np.float32)
byte = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8); save(f'{out}_albedo.png', byte(srgb(c)), False)
v = np.asarray(read('normal'), np.float32) / 127.5 - 1; v /= np.linalg.norm(v, axis=-1, keepdims=True); save(f'{out}_normal.png', byte(v * 0.5 + 0.5), True)
Image.fromarray(byte(np.asarray(read('roughness'), np.float32)[..., 0] / 255)).resize((n // 2, n // 2), Image.LANCZOS).save(f'{out}_roughness.png', optimize=True)
print(r['name'], 'mean sRGB', np.round(srgb(c.mean((0, 1))) * 255).astype(int).tolist(), ' '.join(f"{k} {os.path.getsize(f'{out}_{k}.png') / 1e6:.2f} MB" for k in ('albedo', 'normal', 'roughness')))
