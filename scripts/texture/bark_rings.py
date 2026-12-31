"""The black rings of a jointed stem, laid round a finished bark tile, with the relief they have.

    python scripts/texture/bark_rings.py scripts/texture/recipes/<bark>.json [--preview lit.jpg]

The stems of a creosote bush are ash grey and smooth, and every two or three centimetres a ring of black gum runs round them where a pair of leaves once
stood. No scan has them. This lays them on the tile that bark_from_scan.py has just made from the same recipe (assets/bark/<name>_albedo.png, _normal.png,
_roughness.png): bands that wander a little on their way round and are thicker here than there, on a swelling of the stem, sunk a little at their lower
edge. The recipe's `rings`, millimetres: { "apart": [18, 34], "wide": [1.5, 2.8], "swell": 0.8, "over": 7, "wander": 0.7, "colour": [40, 34, 32], "rough": 0.6,
"gaps": 0.15 (the share of a ring that has worn off), "seed": 3 }. A tile that wears its rings is marked in the file, so running it again does nothing.
Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import json, os, sys
import numpy as np
from PIL import Image, PngImagePlugin

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bark_relief import ROOT, blur, lin_to_srgb, relit, slopes, srgb_to_lin


def main():
    r = json.load(open(sys.argv[1], encoding='utf-8'))
    R, metres = r['rings'], r['cut']['metres']
    stem = os.path.join(ROOT, 'assets', 'bark', r['name'])
    im = Image.open(stem + '_albedo.png')
    if im.info.get('rings') == 'laid':
        return print('  it wears its rings already')
    col = srgb_to_lin(np.asarray(im.convert('RGB'), np.float32) / 255)
    n = np.asarray(Image.open(stem + '_normal.png').convert('RGB'), np.float32) / 127.5 - 1
    rough = np.asarray(Image.open(stem + '_roughness.png').convert('L'), np.float32) / 255
    S = col.shape[0]
    px, rng = S / (metres * 1000), np.random.default_rng(R.get('seed', 3))                # texels a millimetre
    many = max(1, int(round(metres * 1000 / np.mean(R['apart']))))
    steps = rng.uniform(*R['apart'], many)
    at = np.cumsum(steps / steps.sum() * S) - S / many / 2
    wander = lambda mm: (lambda a: a / max(a.std(), 1e-6))(blur(rng.standard_normal((S, S)).astype(np.float32), mm * px))
    Y = np.arange(S, dtype=np.float32)[:, None] + 0.5
    band, swell = np.zeros((S, S), np.float32), np.zeros((S, S), np.float32)
    rows = (np.arange(many) * S // many)                                                   # (far apart in the noise: no two rings alike)
    drift, thick, worn = wander(9)[rows], 1 + 0.22 * wander(4)[rows], wander(2.6)[rows]
    grain = 0.6 * wander(0.7) + 0.4 * wander(0.3)
    for k, y in enumerate(at):
        far = Y - (y + drift[k] * R['wander'] * px)[None]
        far = (far + S / 2) % S - S / 2                                                    # (the tile closes on itself)
        half = rng.uniform(*R['wide']) / 2 * px * thick[k][None]
        edge = np.clip((half + 0.2 * px * grain - np.abs(far)) / (0.35 * px) + 0.5, 0, 1)
        gone = np.clip((worn[k] - np.quantile(worn[k], 1 - R.get('gaps', 0.15))) * 3, 0, 1)[None]
        band = np.maximum(band, edge * (1 - 0.8 * gone))
        swell += np.exp(-(far / (R['over'] / 2 * px)) ** 2) - 0.45 * np.exp(-((far - 0.9 * half) / (0.5 * px)) ** 2)
    z = R['swell'] * swell + 0.12 * band * (1 + 0.5 * grain)                               # millimetres
    gx, gy = slopes(z.astype(np.float32))
    n = np.dstack([n[:, :, 0] / np.maximum(n[:, :, 2], 0.2) - gx * px, n[:, :, 1] / np.maximum(n[:, :, 2], 0.2) + gy * px, np.ones((S, S), np.float32)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    gum = srgb_to_lin(np.array(R['colour'], np.float32) / 255) * (1 + 0.18 * grain[:, :, None])
    shade = 1 - 0.18 * np.clip(blur(band, 1.2 * px) - band, 0, 1)[:, :, None]               # (dust and shadow beside it)
    col = col * shade * (1 - band[:, :, None]) + gum * band[:, :, None]
    rough = rough * (1 - band) + R.get('rough', 0.6) * band
    mark = PngImagePlugin.PngInfo()
    mark.add_text('rings', 'laid')
    for what, a in (('albedo', lin_to_srgb(col)), ('normal', n * 0.5 + 0.5), ('roughness', rough)):
        Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{stem}_{what}.png', optimize=True, pnginfo=mark if what == 'albedo' else None)
    print(f'  {many} rings on {metres:.2f} m')
    if '--preview' in sys.argv:
        low = np.tan(np.radians(25))
        both = [relit(col, n, (x, 0.35, low)) for x in (-1, 1)]
        Image.fromarray((lin_to_srgb(np.concatenate(both, 1)) * 255 + 0.5).astype(np.uint8)).save(sys.argv[sys.argv.index('--preview') + 1], quality=92)


if __name__ == '__main__':
    main()
