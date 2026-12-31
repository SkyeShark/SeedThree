"""The moss on bark and dead wood, from a scan of real moss: colour, and in its alpha how high each shoot stands.

    python scripts/texture/moss_from_scan.py scripts/texture/recipes/moss.json

Writes assets/bark/moss_albedo.png. src/core/bark-layers.js lays it on where moss grows; the colour of a species' moss is its own (mossColor, mossLight), the picture brings the shoots: so it is laid on by what sets a
place apart from the mean. The recipe: "metres": how wide the scan is in life; "size" in texels; "scan": an archive { url, file, colour, height } and the two pictures in it; "photos": page, licence. Chips of
wood, needles and stones that lie on the scanned moss are found by their colour and filled from the same moss a little further on. Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import io, json, os, sys, zipfile
import cv2, numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from petals import ROOT, blur, fetch, lin, srgb

r = json.load(open(sys.argv[1], encoding='utf-8')); n = r['size']; pack = zipfile.ZipFile(fetch(r['scan'])); read = lambda k: Image.open(io.BytesIO(pack.read(r['scan'][k])))
c = lin(np.asarray(read('colour').convert('RGB').resize((n, n), Image.LANCZOS), np.float32) / 255).astype(np.float32); h = np.asarray(read('height').convert('F').resize((n, n), Image.LANCZOS), np.float32)
wrap = lambda a, s: blur(np.tile(a, (3, 3) + (1,) * (a.ndim - 2)), s, s)[n:2 * n, n:2 * n]  # (the picture goes on into itself at its edges)
fine = cv2.GaussianBlur(c, (0, 0), 1.1); hi, lo = fine.max(-1), fine.min(-1); moss = (fine[..., 0] < 1.22 * fine[..., 1]) & ((lo < 0.62 * hi) | (hi < 0.12))
bad = cv2.dilate(np.tile((~moss).astype(np.uint8), (3, 3)), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))[n:2 * n, n:2 * n] > 0
h = h - wrap(h, n * 0.05); left, seen = bad.copy(), round(100 * float(bad.mean())); C, H = c.copy(), h.copy()
for k in range(1, 60): # (from ever another place of the same moss)
    if not left.any(): break
    dy, dx = int(n * (0.11 + 0.37 * k % 0.83)), int(n * (0.17 + 0.61 * k % 0.79)); there = ~np.roll(bad, (dy, dx), (0, 1)) & left; C[there] = np.roll(c, (dy, dx), (0, 1))[there]; H[there] = np.roll(h, (dy, dx), (0, 1))[there]; left &= ~there
soft = np.clip(wrap(bad.astype(np.float32), 1.2), 0, 1); C = np.where(bad[..., None], C, c * (1 - soft[..., None]) + C * soft[..., None])
lg = np.log(np.maximum(C, 1e-4)); lg -= 0.85 * (wrap(lg, n * 0.08) - lg.mean((0, 1))); C = np.exp(lg)           # (no broad patches: one would see it repeat)
lo, hi = np.quantile(H, [0.02, 0.98]); H = np.clip((H - lo) / (hi - lo), 0, 1); byte = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
out = os.path.join(ROOT, 'assets', 'bark', f"{r['name']}_albedo.png"); Image.fromarray(np.dstack([byte(srgb(C)), np.maximum(1, byte(H))])).save(out, optimize=True)
print(r['name'], f'{seen} % filled, {100 * left.mean():.1f} % left', 'mean sRGB', np.round(srgb(C.mean((0, 1))) * 255).astype(int).tolist(), 'height mean', round(float(H.mean()), 2), f'{os.path.getsize(out) / 1e6:.2f} MB')
