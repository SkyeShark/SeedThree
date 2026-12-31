"""Fair-weather clouds, grown as bodies of droplets and pictured so that they can stand in any light.

    python scripts/texture/cumulus.py [--look sheet.jpg] [--only 3: a trial, nothing is written] [--again 1,12: only these anew, into the sheet that is there]

Writes assets/ground/cumulus_sides.png and cumulus_depth.png, a sheet of 4 x 4 clouds each. A cloud is seen from the side, as one sees those over a sea's horizon: a flat base, and on it heads that swell out of one
another. Its pictures hold no light of their own but how bright each point is under a sun in the right (red), the left (green) and above (blue) in the first; in the second under one behind the viewer (red) and one
behind the cloud (green), and how much of the sky it covers (blue). src/core/trade-clouds.js mixes them by where the sun stands.

A cloud's droplets take so much light in a few steps (0.05 a metre) that its rim is sharp and its body white: light goes in and is thrown about many times before it comes out. That is counted here by
letting it through as three kinds: straight, a little deeper, and far in. Needs Python 3 with numpy, opencv-python and pillow; some minutes.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse, os, sys, time
import cv2, numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from petals import ROOT

a = argparse.ArgumentParser(); a.add_argument('--look'); a.add_argument('--only', type=int); a.add_argument('--again', type=lambda t: [int(v) for v in t.split(',')]); a = a.parse_args()
NX, NY, NZ, METRE = 512, 256, 176, 3.4        # a picture's texels, the depth behind it, and how wide one is in life
THICK = 0.05 * METRE                          # what one step through the cloud takes
F = np.float32

def cells(n, count, rng):                     # a cube that goes on into itself: how near the nearest of `count` points is, 0 at a point, 1 halfway to the next
    p = rng.random((count, 3)).astype(F) * n; g = np.stack(np.meshgrid(*[np.arange(n, dtype=F)] * 3, indexing='ij'), -1); best = np.full((n, n, n), 1e9, F)
    for q in p:
        d = np.abs(g - q); d = np.minimum(d, n - d); np.minimum(best, (d * d).sum(-1), out=best)
    return np.sqrt(best) / (0.62 * n / count ** (1 / 3))
rng = np.random.default_rng(5); CUBE = 96; BILLOW = [1 - np.clip(cells(CUBE, c, rng), 0, 1) ** 1.6 for c in (14, 60)]       # bulging cells, coarse and fine
def billow(k, size, shift):                   # the cube laid through the cloud, its side `size` metres
    s = CUBE * METRE / size; i = [((np.arange(n) * s + o * CUBE) % CUBE) for n, o in zip((NY, NX, NZ), shift)]; lo = [np.floor(v).astype(int) for v in i]; f = [(v - l).astype(F) for v, l in zip(i, lo)]; out = 0
    B = BILLOW[k]
    for y in (0, 1):
        for x in (0, 1):
            for z in (0, 1): out = out + B[np.ix_((lo[0] + y) % CUBE, (lo[1] + x) % CUBE, (lo[2] + z) % CUBE)] * ((f[0] if y else 1 - f[0])[:, None, None] * (f[1] if x else 1 - f[1])[None, :, None] * (f[2] if z else 1 - f[2])[None, None, :])
    return out

def cloud(kind, seed):
    # (a kind: how wide and how tall in its picture, of how many bodies, how far these stand apart; how soft its rim (m), how dense, how frayed its foot (m): the small and the torn ones are thin)
    rng = np.random.default_rng(seed); wide, tall, bodies, apart, soft, dense, frayed = {'broad': (0.74, 0.58, 4, 0.62, 8, 1, 10), 'tower': (0.62, 0.80, 5, 0.85, 8, 1, 12), 'puff': (0.34, 0.34, 2, 0.34, 17, 0.55, 26), 'torn': (0.70, 0.27, 5, 0.70, 24, 0.36, 32)}[kind]
    W, T = NX * METRE * wide / 2, NY * METRE * tall * rng.uniform(0.9, 1.06); base = 24.0; size = np.array([NX, NY, NZ]) * METRE / 2
    # A body or a few beside one another, flat below, a tower's falling away to its sides; out of its skin swell heads, out of theirs smaller ones: (middle, radii, how softly it runs into the rest)
    balls = []
    for k in range(bodies): u = 0 if bodies == 1 else (k / (bodies - 1) * 2 - 1) * apart + rng.uniform(-0.12, 0.12); w = W * (1 if bodies == 1 else rng.uniform(0.36, 0.60)); h = T * (1 if bodies == 1 else (1 - abs(u)) ** 1.4 * 0.75 + rng.uniform(0.15, 0.32) if kind == 'tower' else rng.uniform(0.45, 1.0) * (1 - 0.45 * abs(u))); balls.append((np.array([u * W, base + h * 0.16, rng.normal(0, 0.10) * size[2]]), np.array([w, h * 0.80, min(w, size[2] * 0.62)]), 26.0))
    grown = list(balls)
    for many, share in ((9, 0.42), (6, 0.46), (4, 0.5)) if kind != 'puff' else ((9, 0.40), (6, 0.5)):
        out = []
        for c, r, _ in grown:
            for _k in range(many):
                v = rng.normal(size=3); v[1] = abs(v[1]) * 1.15 + 0.12; v /= np.linalg.norm(v); s = r.mean() * share * rng.uniform(0.55, 1.15); p = c + v * r * rng.uniform(0.80, 0.98)
                if p[1] + s > base + T * 1.12 or abs(p[0]) + s > size[0] - 26 or abs(p[2]) + s > size[2] - 14: continue
                out.append((p, np.array([s, s * rng.uniform(0.85, 1.05), s]), max(3.0, s * 0.16)))
        balls += out; grown = [out[i] for i in rng.permutation(len(out))[:26]]
    q = 2; y, x, z = [(np.arange(n // q, dtype=F) + 0.5) * METRE * q for n in (NY, NX, NZ)]; x -= size[0]; z -= size[2]; far = np.full((NY // q, NX // q, NZ // q), 1e4, F)   # metres from the skin, negative inside
    for c, r, k in balls:
        i = [np.nonzero(np.abs(v - m) < s + 60)[0] for v, m, s in ((y, c[1], r[1]), (x, c[0], r[0]), (z, c[2], r[2]))]
        if min(len(v) for v in i) == 0: continue
        at = tuple(slice(v[0], v[-1] + 1) for v in i); d = (np.sqrt(((y[at[0]] - c[1]) / r[1])[:, None, None] ** 2 + ((x[at[1]] - c[0]) / r[0])[None, :, None] ** 2 + ((z[at[2]] - c[2]) / r[2])[None, None, :] ** 2) - 1) * r.min(); old = far[at]; h = np.clip(0.5 + 0.5 * (old - d) / k, 0, 1); far[at] = old * (1 - h) + d * h - k * h * (1 - h)
    far = np.stack([cv2.resize(far[:, :, min(NZ // q - 1, k)], (NX, NY), interpolation=cv2.INTER_LINEAR) for k in range(NZ // q)], -1); far = np.repeat(far, q, 2); far[:, :, 1:-1:2] = (far[:, :, 1:-1:2] + far[:, :, 2::2]) / 2
    y = (np.arange(NY, dtype=F) + 0.5) * METRE; low = np.clip((y - base) / (0.4 * T), 0, 1)[:, None, None]                      # (the lower a place, the less it billows)
    for k, side, deep in ((0, 330, 30), (1, 300, 19), (1, 118, 9)): far -= (billow(k, side, rng.random(3)) - 0.45) * deep * (0.4 + 0.6 * low)
    if kind in ('torn', 'puff'): far += (14 if kind == 'torn' else 4) + 44 * (billow(0, 360, rng.random(3)) - 0.5) + 16 * (billow(1, 170, rng.random(3)) - 0.5)
    ground = base + frayed * (billow(0, 460, rng.random(3)) - 0.5) + 0.5 * frayed * (billow(1, 200, rng.random(3)) - 0.5) + 0.10 * np.maximum(0, far + 60); d = np.clip(-far / soft, 0, 1) * np.clip((y[:, None, None] - ground) / (6 + frayed), 0, 1)   # (its foot rises a little toward its rim)
    return (d * (0.4 + 0.6 * np.clip(-far / 45, 0, 1))).astype(F) * THICK * dense

def through(d, axis, back):                   # the droplets a ray has met before it comes to each place
    s = np.flip(np.cumsum(np.flip(d, axis), axis, dtype=F), axis) if back else np.cumsum(d, axis, dtype=F); return s - d * 0.5
def glow(met): return 0.36 * np.exp(-met) + 0.40 * np.exp(-0.22 * met) + 0.24 * np.exp(-0.045 * met)

def pictured(d):
    met = through(d, 2, False); seen = np.exp(-met) * (1 - np.exp(-d)); cover = 1 - np.exp(-d.sum(2)); by = np.maximum(cover, 1e-3); see = lambda L: (seen * L).sum(2) / by
    # (z runs away from the viewer; row 0 is the lowest)
    right, left, top, front = see(glow(through(d, 1, True))), see(glow(through(d, 1, False))), see(glow(through(d, 0, True))), see(glow(met))
    behind = through(d, 2, True); back = see(0.55 * np.exp(-0.5 * behind) + 0.30 * np.exp(-0.1 * behind) + 0.15 * np.exp(-0.03 * behind))
    return [np.flipud(v) for v in (right, left, top, front, back, cover)]

KINDS = ['broad', 'tower', 'puff', 'torn', 'broad', 'puff', 'broad', 'torn', 'puff', 'broad', 'torn', 'puff', 'tower', 'puff', 'broad', 'torn']
there = lambda name: np.asarray(Image.open(os.path.join(ROOT, 'assets', 'ground', f'cumulus_{name}.png')).convert('RGB')).astype(F) / 255
sides, depth = (there('sides'), there('depth')) if a.again else (np.zeros((4 * NY, 4 * NX, 3), F), np.zeros((4 * NY, 4 * NX, 3), F)); t0 = time.time()
for k, kind in enumerate(KINDS):
    if (a.only is not None and k != a.only) or (a.again and k not in a.again): continue
    R, L, T, V, B, C = pictured(cloud(kind, 100 + k)); edge = np.minimum(1, np.minimum(np.arange(NX), np.arange(NX)[::-1]) / 10)[None, :] * np.minimum(1, np.minimum(np.arange(NY), np.arange(NY)[::-1]) / 8)[:, None]; y, x = k // 4 * NY, k % 4 * NX
    # (the light runs out over the rim a little, so that small copies of the picture do not darken there)
    fill = lambda v: np.where(C > 0.02, v, (cv2.GaussianBlur(v * (C > 0.02), (0, 0), 6) + 1e-4) / (cv2.GaussianBlur((C > 0.02).astype(F), (0, 0), 6) + 2e-4))
    sides[y:y + NY, x:x + NX] = np.dstack([fill(R), fill(L), fill(T)]); depth[y:y + NY, x:x + NX] = np.dstack([fill(V), fill(B), C * edge]); print(k, kind, 'covers', round(float(C.mean()), 3), 'lit from the right', round(float((R * C).sum() / C.sum()), 2), 'top', round(float((T * C).sum() / C.sum()), 2), 'front', round(float((V * C).sum() / C.sum()), 2), f'{time.time() - t0:.0f} s', flush=True)
byte = lambda v: np.clip(np.round(v * 255), 0, 255).astype(np.uint8)
if a.only is None:
    for name, v in (('sides', sides), ('depth', depth)): out = os.path.join(ROOT, 'assets', 'ground', f'cumulus_{name}.png'); Image.fromarray(byte(v)).save(out, optimize=True); print(out, round(os.path.getsize(out) / 1e6, 2), 'MB')
if a.look:                                    # three suns: high at the right, low behind the viewer, behind the cloud
    rows = []
    for l, warm in (((0.55, 0.75, -0.37), (1, 0.97, 0.9)), ((-0.35, 0.35, -0.87), (1, 0.93, 0.8)), ((0.25, 0.45, 0.86), (1, 0.95, 0.85))):
        w = np.array(l) ** 2; s = (sides[..., 0] if l[0] > 0 else sides[..., 1]) * w[0] + sides[..., 2] * w[1] + (depth[..., 0] if l[2] < 0 else depth[..., 1]) * w[2]; amb = (sides.mean(-1) + depth[..., 0]) / 2
        c = s[..., None] * np.array(warm) * 0.95 + amb[..., None] * np.array([0.30, 0.42, 0.62]) * 0.62; sky = np.array([0.16, 0.30, 0.55]); c = sky * (1 - depth[..., 2:]) + c * depth[..., 2:]; rows.append(np.clip(c, 0, 1) ** (1 / 2.2))
    s = np.concatenate(rows, 0); Image.fromarray(byte(s)).resize((s.shape[1] // 2, s.shape[0] // 2), Image.LANCZOS).save(a.look, quality=90)
