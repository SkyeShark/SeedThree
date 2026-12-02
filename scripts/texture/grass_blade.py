"""Grass blade maps for the ground sward (src/core/grass.js), authored here from fixed seeds: no photographs, no
downloads. Needs numpy and Pillow. From the repo root:

    python -I scripts/texture/grass_blade.py [--preview sheet.png]

Writes four 64 x 2048 maps into assets/ground/:
  grass_blade_albedo.png        sRGB colour
  grass_blade_normal.png        tangent-space normal in the blade's own frame (x toward uv.x = 1, y toward the tip,
                                z out of the blade's front face), stored n * 0.5 + 0.5
  grass_blade_roughness.png     linear 0..1
  grass_blade_translucency.png  linear: how much low sun the blade lets through (0 none, 1 all)

Layout: four blade variants, each a 64 x 512 band holding one whole blade, uv.x 0..1 across it and root to tip along
it (as bladePatch lays its uvs), stacked up the texture:
  band 0 (bottom)  fresh green
  band 1           a darker, bluer green
  band 2           green with a browning tip
  band 3 (top)     dry straw
Odd bands run tip-down, so band 0's tip meets band 1's tip, band 1's root meets band 2's root and band 2's tip meets
band 3's tip: where the coarse mips blend neighbouring bands they blend like with like. The bands are stacked rather
than side by side because a lawn at range is seen through mips 6-8, where a 64-texel band is one texel wide or less:
side by side, those mips blend the variants across into each other (a straw blade into a green one); stacked, each
band keeps texels of its own down to mip 9.

The blade's shape (bladePatch): two quads and a tip triangle. The quads take the full width of the map (the geometry
tapers them); the tip triangle spans uv.y 2/3..1 and narrows to uv.x = 0.5, so above 2/3 the map draws the blade
narrowing to its apex, and outside it the margin's colour carries on (only the mips see it). Everything that runs the
blade's length (midrib, veins, streaks, margins) sits at a fixed share of its width, so it converges toward the tip
with the blade.

Each band:
  colour  a green that changes up the blade (grass.js's gradient: a dark root, a fresh mid-blade, a paler, yellower
          tip); the keeled midrib a pale line with darker flanks; 8 fine parallel veins (4 a side), paler, with darker
          furrows between; fine lengthwise streaks; a little speckle; the margins a little lighter and yellower. Each
          row's mean is pinned to the band's gradient, so the detail moves no brightness: the bands' means, at the
          shares grass.js picks them in, average to the old gradient.
  normal  the fold either side of the midrib (the blade a shallow V), the veins' low ridges, the streaks' relief
  rough   glossier along the midrib and veins, matte toward the tip and on dead tissue
  transl. the thin lamina lets most light through, the veins less, the midrib least; none at the root, rising to the
          tip (grass.js's old ramp); dead tissue a share of that
The script prints each band's mean colour against the old gradient.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse
import os

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'ground')
W, H = 64, 512            # one band: texels across x along the blade
SS = 4                    # authored at 4x and box-filtered down (the converging veins stay smooth)
TIP_START = 2 / 3         # grass.js: the tip triangle starts at uv.y = SEGMENTS / (SEGMENTS + 1)
LUM = np.array([0.2126, 0.7152, 0.0722])

# grass.js's gradient (linear): the colour the blades had before the maps; the bands are built round it
OLD_ROOT, OLD_MID, OLD_TIP = (0.018, 0.04, 0.008), (0.055, 0.12, 0.022), (0.13, 0.17, 0.04)
OLD_STRAW = (0.24, 0.19, 0.08)
# The green blades' shares as grass.js's bladeMaterial picks them: browning tip, darker, fresh. The fresh band is lifted
# by as much as the darker one is lowered, so the lawn's mean stays the old gradient's.
SHARE_BROWN, SHARE_DARK = 0.12, 0.30
SHARE_FRESH = 1 - SHARE_BROWN - SHARE_DARK
DARK_LUM = 0.80
FRESH_LUM = (1 - SHARE_DARK * DARK_LUM - SHARE_BROWN * 1.0) / SHARE_FRESH


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def lin_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def lum(c):
    return (c * LUM).sum(-1)


def old_gradient(v):
    a = smoothstep(0, 0.45, v)[..., None]
    b = smoothstep(0.45, 1, v)[..., None]
    c = np.asarray(OLD_ROOT) * (1 - a) + np.asarray(OLD_MID) * a
    return c * (1 - b) + np.asarray(OLD_TIP) * b


def value_noise(rng, a, b, na, nb):
    """Smooth value noise in -1..1 at cell coordinates a (0..na) and b (0..nb)."""
    g = rng.random((nb + 2, na + 2)) * 2 - 1
    ia = np.clip(np.floor(a).astype(int), 0, na)
    ib = np.clip(np.floor(b).astype(int), 0, nb)
    fa, fb = smoothstep(0, 1, a - ia), smoothstep(0, 1, b - ib)
    top = g[ib, ia] * (1 - fa) + g[ib, ia + 1] * fa
    bot = g[ib + 1, ia] * (1 - fa) + g[ib + 1, ia + 1] * fa
    return top * (1 - fb) + bot * fb


def blur(img, sigma):
    """Gaussian blur (sigma in authored texels) by FFT; the image is padded so nothing wraps."""
    p = int(4 * sigma) + 2
    a = np.pad(img, p, mode='edge')
    fy = np.fft.fftfreq(a.shape[0])[:, None]
    fx = np.fft.rfftfreq(a.shape[1])[None, :]
    k = np.exp(-2 * (np.pi * sigma) ** 2 * (fx ** 2 + fy ** 2))
    return np.fft.irfft2(np.fft.rfft2(a) * k, a.shape)[p:-p, p:-p]


def spots(rng, shape, count, sigma, amp):
    """`count` soft round spots of radius ~sigma (authored texels), amplitudes drawn from `amp` (lo, hi)."""
    imp = np.zeros(shape)
    ys = rng.integers(0, shape[0], count)
    xs = rng.integers(0, shape[1], count)
    np.add.at(imp, (ys, xs), rng.uniform(amp[0], amp[1], count))
    return blur(imp, sigma) * (2 * np.pi * sigma * sigma)


def shrink(a):
    """Box-filter an authored (H*SS, W*SS, ...) array down to (H, W, ...)."""
    sh = (a.shape[0] // SS, SS, a.shape[1] // SS, SS) + a.shape[2:]
    return a.reshape(sh).mean(axis=(1, 3))


def blade(kind, seed):
    """One band, rows root (0) to tip: (albedo linear rgb, normal xyz, roughness, translucency, inside-the-blade mask)."""
    rng = np.random.default_rng(seed)
    w, h = W * SS, H * SS
    u, v = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
    hw = np.where(v <= TIP_START, 0.5, 0.5 * (1 - v) / (1 - TIP_START))   # half the blade's width, in uv.x
    hw = np.maximum(hw, 0.25 / W)
    off = u - 0.5
    s = np.clip(off / hw, -1, 1)                    # -1 left margin, 0 midrib, +1 right margin
    inside = (np.abs(off) <= hw).astype(float)
    half_px = hw * W                                # half the blade's width in final texels

    def from_line(s0):                              # distance (final texels) from the line at share s0 of the width
        return np.abs(off - s0 * hw) * W

    d_mid = np.abs(off) * W
    d_margin = np.maximum(hw - np.abs(off), 0) * W

    sa = (s + 1) * 0.5
    # the midrib: a keel some tenth of the blade wide, pale, with a finer bright line down its centre and darker flanks
    # where the blade folds away from it (wide enough to hold through the first mips)
    mid_line = 0.7 * np.exp(-0.5 * (d_mid / 2.0) ** 2) + 0.3 * np.exp(-0.5 * (d_mid / 0.5) ** 2)
    mid_flank = np.exp(-0.5 * ((d_mid - 3.8) / 1.0) ** 2)
    # 8 veins, 4 a side, at near-even shares of the half-width, larger and smaller ones alternating, each a little
    # stronger or fainter along its length: a rounded ridge some 2 texels either side of a fine crest, with a furrow
    # between neighbours. Broad enough that the stripes hold through the first mips (a blade 30 pixels wide on screen
    # is drawn from mip 1), where a hairline would average away; as the tip narrows they crowd together and merge.
    pos = np.array([0.22, 0.42, 0.61, 0.8]) + rng.uniform(-0.02, 0.02, 4)
    weight = np.array([0.6, 1.0, 0.65, 0.9]) * rng.uniform(0.85, 1.15, 4)
    along = 1 + 0.25 * value_noise(rng, sa * 8, v * 6, 8, 6)
    veins = np.zeros_like(u)
    for p, wt in zip(pos, weight):
        for side in (-1, 1):
            d = from_line(side * p)
            ridge = 0.7 * np.exp(-0.5 * (d / (0.062 * half_px + 0.35)) ** 2) + 0.3 * np.exp(-0.5 * (d / 0.5) ** 2)
            veins += ridge * wt * along
    veins = np.clip(veins, 0, 1.2)
    furrows = np.clip(0.75 - veins, 0, 1) * smoothstep(0.12, 0.2, np.abs(s)) * smoothstep(0.97, 0.88, np.abs(s))
    margin = np.exp(-d_margin / 1.2)
    # fine lengthwise streaks (cells ~1.3 texels across, a sixth to a tenth of the blade along), and a finer octave
    streak = value_noise(rng, sa * 48, v * 9, 48, 9) + 0.5 * value_noise(rng, sa * 96, v * 21, 96, 21)
    streak /= 1.5
    speck = spots(rng, u.shape, 260, 0.7 * SS, (-1, 1))

    # -- colour --------------------------------------------------------------------------------------------------------
    vv = v[..., None]
    dead = np.zeros_like(u)                         # 1 on dead tissue (the browning tip, the straw blade)
    if kind == 'straw':
        base = np.asarray(OLD_STRAW) * (0.7 + 0.35 * vv)
        grey = smoothstep(0.2, 0.9, value_noise(rng, sa * 6, v * 5, 6, 5))[..., None]
        base = base * (1 - 0.25 * grey) + lum(base)[..., None] * 0.25 * grey      # weathered, greyer patches
        dead[:] = 1
    else:
        base = old_gradient(v)
        if kind == 'fresh':
            base = base * FRESH_LUM
        elif kind == 'dark':
            bluer = base * np.array([0.82, 1.0, 1.35])
            base = bluer * (DARK_LUM * lum(base) / lum(bluer))[..., None]
        else:  # browning: a little yellower below, then a ragged front where the tip turns yellow, then straw brown
            base = base * np.array([1.1, 1.0, 0.85])
            base = base * (lum(old_gradient(v)) / lum(base))[..., None]
            # a ragged front, not a wave: coarse and fine cells across the blade, lower at the margins, and the dieback
            # reaching further down between the veins in streaks
            flat = np.zeros_like(v)
            front = (0.65 - 0.08 * s * s + 0.02 * value_noise(rng, sa * 5, flat, 5, 1)
                     + 0.015 * value_noise(rng, sa * 17, flat, 17, 1) - 0.05 * furrows)
            t = v - front
            yellow = np.array([0.16, 0.15, 0.04])
            brown = np.array([0.19, 0.135, 0.058]) * (1 + 0.3 * smoothstep(0.1, 0.3, t))[..., None]  # paler to the tip
            turn = smoothstep(-0.01, 0.03, t)[..., None]
            dried = smoothstep(0.02, 0.09, t)[..., None]
            base = base * (1 - turn) + (yellow * (1 - dried) + brown * dried) * turn
            base *= (1 - 0.3 * np.exp(-0.5 * ((t - 0.004) / 0.004) ** 2))[..., None]    # the dark line at the front
            dead = smoothstep(0.0, 0.04, t)

    detail = (1 + 0.4 * mid_line - 0.12 * mid_flank + 0.42 * veins - 0.2 * furrows + 0.14 * margin
              + (0.12 if kind == 'straw' else 0.07) * streak + 0.06 * speck)
    if kind == 'straw':                             # straw: the veins are darker fibres, not pale ridges
        detail = detail - 0.24 * veins
    col = base * detail[..., None]
    # the pale lines lean yellow-white, the margins a little yellower
    pale = np.clip(0.5 * mid_line + 0.25 * veins * (kind != 'straw'), 0, 1)[..., None]
    col = col * (1 - 0.35 * pale) + lum(col)[..., None] * np.array([1.05, 1.08, 0.7]) * 0.35 * pale
    col = col * (1 + np.array([0.06, 0.03, -0.12]) * margin[..., None])
    # rust and dark spots on dead tissue and a few on the green
    rust = spots(rng, u.shape, 34 if kind != 'fresh' else 8, 1.3 * SS, (0.2, 1.0))
    rust = np.clip(rust * (0.25 + 0.75 * np.maximum(dead, 0.15 if kind == 'dark' else 0.0)), 0, 1)[..., None]
    col = col * (1 - 0.5 * rust) + np.array([0.07, 0.04, 0.015]) * 0.5 * rust
    # pin each row's mean (inside the blade) to the band's base colour
    m_in = inside.sum(1)
    target = (lum(base) * inside).sum(1) / m_in
    have = (lum(col) * inside).sum(1) / m_in
    col = col * (target / have)[:, None, None]

    # -- normal: the fold either side of the midrib, the veins' ridges, the streaks ------------------------------------
    height = 0.6 * veins - 0.25 * furrows + 0.05 * streak + 0.18 * np.exp(-d_margin / 0.7) - 0.3 * mid_line
    gy, gx = np.gradient(height, 1 / SS)            # per final texel
    fold = -np.sign(off) * np.tan(np.radians(20)) * smoothstep(0.0, 2.5, d_mid) * (1 - 0.4 * np.abs(s))
    n = np.stack([-gx + fold, -gy, np.ones_like(u)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)

    # -- roughness -------------------------------------------------------------------------------------------------------
    rough = 0.62 + 0.18 * v - 0.07 * mid_line - 0.03 * veins + 0.03 * margin + 0.03 * streak
    rough = rough + (0.12 if kind == 'straw' else 0.08) * dead

    # -- translucency ----------------------------------------------------------------------------------------------------
    ramp = smoothstep(0.2, 1, v)
    lamina = 1 - 0.6 * mid_line - 0.3 * veins - 0.15 * mid_flank
    lamina = lamina / ((lamina * inside).sum(1) / m_in)[:, None]           # each row's mean back to 1
    trans = ramp * lamina * (1 - 0.5 * dead) * (0.8 if kind == 'straw' else 1.0)

    return shrink(col), shrink(n), shrink(np.clip(rough, 0, 1)), shrink(np.clip(trans, 0, 1)), shrink(inside)


KINDS = ['fresh', 'dark', 'browning', 'straw']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', help='also write a side-by-side sheet of every band and map here')
    ap.add_argument('--out', default=OUT)
    args = ap.parse_args()
    bands = [blade(k, 4100 + i) for i, k in enumerate(KINDS)]

    def atlas(i):                                   # band i of each map, stacked; odd bands tip-down; image top = uv.y 1
        rows = [b[i] if j % 2 == 0 else b[i][::-1] for j, b in enumerate(bands)]
        return np.concatenate(rows, 0)[::-1]

    albedo = np.round(lin_to_srgb(atlas(0)) * 255).astype(np.uint8)
    nrm = atlas(1)
    nrm = nrm / np.linalg.norm(nrm, axis=-1, keepdims=True)
    nrm = np.round((nrm * 0.5 + 0.5) * 255).astype(np.uint8)
    rough = np.round(atlas(2) * 255).astype(np.uint8)
    trans = np.round(atlas(3) * 255).astype(np.uint8)
    os.makedirs(args.out, exist_ok=True)
    for name, img, mode in [('albedo', albedo, 'RGB'), ('normal', nrm, 'RGB'), ('roughness', rough, 'L'),
                            ('translucency', trans, 'L')]:
        path = os.path.join(args.out, f'grass_blade_{name}.png')
        Image.fromarray(img, mode).save(path, optimize=True)
        print(f'wrote {path} {img.shape[1]}x{img.shape[0]}')

    # each band's mean (inside the blade) against the colour grass.js gave that blade before the maps
    v = (np.arange(H) + 0.5) / H
    old_green = lum(old_gradient(v))[:, None] * np.ones((1, W))
    old_straw = lum(np.asarray(OLD_STRAW)) * (0.7 + 0.35 * v)[:, None] * np.ones((1, W))

    def mean_in(a, ins):
        return (a * (ins[..., None] if a.ndim == 3 else ins)).sum((0, 1)) / ins.sum()

    rel = {}
    for k, (col, _, rough, trans, ins) in zip(KINDS, bands):
        m = mean_in(col, ins)
        rel[k] = lum(m) / mean_in(old_straw if k == 'straw' else old_green, ins)
        print(f'{k:9s} mean linear rgb {np.round(m, 4)}, luminance {lum(m):.4f} ({rel[k]:.3f} of its old colour); '
              f'translucency {mean_in(trans, ins):.3f}; roughness {mean_in(rough, ins):.3f}')
    greens = SHARE_FRESH * rel['fresh'] + SHARE_DARK * rel['dark'] + SHARE_BROWN * rel['browning']
    print(f'green blades at their shares: {greens:.3f} of the old gradient')

    if args.preview:
        # per band, upright and 2x: the colour (brightened 2.2x to be seen), the colour lit by the normals from the
        # upper left, the normal map, roughness, translucency; grey outside the blade
        parts = []
        light = np.array([-0.55, 0.25, 0.8])
        light /= np.linalg.norm(light)
        for col, n, r, t, ins in bands:
            lit = col * (0.25 + 0.75 * np.clip((n * light).sum(-1), 0, 1))[..., None] * 1.6
            for img in [lin_to_srgb(col * 2.2), lin_to_srgb(lit * 2.2), n * 0.5 + 0.5,
                        np.repeat(r[..., None], 3, -1), np.repeat(t[..., None], 3, -1)]:
                part = img * ins[..., None] + 0.5 * (1 - ins[..., None])
                parts += [np.kron(part[::-1], np.ones((2, 2, 1))), np.ones((H * 2, 6, 3))]
        sheet = np.concatenate(parts[:-1], 1)
        Image.fromarray(np.round(np.clip(sheet, 0, 1) * 255).astype(np.uint8)).save(args.preview)
        print(f'wrote {args.preview}')


if __name__ == '__main__':
    main()
