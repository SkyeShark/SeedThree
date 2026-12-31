"""The pieces of a head of flowers, each cut out of a photograph with its own outline: a lavender's cups, flowers, bracts; a princess tree's bells, seen from the side and into the mouth.

    python scripts/texture/flower_pieces.py scripts/texture/recipes/<name>_flowers.json [--look sheet.jpg]

A lavender's spike is a crowd of felted cups a quarter of an inch long. As petals.py cuts them, straightened into a column whose shape the geometry has to draw,
a cup needs two dozen triangles to be round; here it keeps the outline of its photograph, felt and all, in the picture's alpha, and stands on a small folded
card (src/core/flower-spikes.js, flower-bells.js). Out come, in assets/leaves/:

    <name>_albedo.png (with alpha), _normal.png, _orm.png (red: how much sky it sees, green: roughness, blue: how much light passes)

and, printed and written into the recipe as "cells", what the plant needs to know of each piece: its rectangle, its size in millimetres and where its card is folded.

A card is a kite: a foot, a tip, a corner on either side and a point in the middle that stands out (a cup's belly) or lies deep (a flower's throat): four triangles.
The tightest kite round each outline is found here, so that as little as possible of it is empty.

The recipe: "sheet": [width, height] in texels, "cut": the alpha it is drawn at, "photos" as in petals.py ("balance": what the photograph's red, green and blue are taken times,
from something grey in it), and "pieces", each with its "part", "of" (which kind of it) and
  photo, outline  the photograph's id, and the piece's outline in its pixels: [[x, y], ...]; a curve is laid through it (`corners`: true: straight lines)
  foot, tip       where it is fixed, and its other end; `throat`: where a flower's mouth is deepest (its kite is folded there)
  long_mm         from foot to tip; `dense`: texels to a millimetre
  light           how much of the photograph's broad light and shade is taken out (0..1)
  colour          its mean colour (sRGB) in even light; `deepen`: how strongly light and dark in it stand apart (1: as they are)
  petal           { rgb, soft, keep }: everything violet in this colour instead, its light and dark kept `soft`ly; `keep`: what is less violet than this (CIE Lab) stays: a throat's pollen
  ribs            { mm, wide }: furrows along it, dark in the photograph: how deep, how wide (mm). They are found as long dark lines, whatever the light
  felt            mm: threads on it, found as fine light lines; its edge is as woolly as they are
  veins           { mm, wide, dark }: a petal's or a bract's veins, how high (below 0: sunk)
  round           { mm, share, dim }: it turns away at its margins within so many millimetres, by this share of a half circle, and is darker there by so much
  gloss, through  roughness; how much light passes: [in its middle, at its thin margin]
  stain           { at: [x, y], mm, rgb, strong }: round this place of the photograph its colour goes toward another: the yellow of a throat, measured on another flower
  a, b, cell_mm   instead of an outline: a strip between two edges, cut and straightened as petals.py does it, with all that is said there (`even`, `round`, `swap`, `veins` ...), for what is
                  drawn as a round body: a bell's tube, a capsule
  line, wide      instead of an outline: a piece of stalk followed along its middle, so many pixels wide, straightened; it fills its cell
  pick, cell_mm   instead of a photograph: a crowd of the pieces above, { "part/of": how many }, upright row over row as they stand on a spike, without a gap: the coat of the
                  plain bodies that stand for a spike from some metres on; `pitch_mm`: from one to the next across and up

The colours are the photographs', the relief comes from outline, furrows and threads at their true size, never from light and dark.
Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compose_shoots import LEAVES, filled, smooth, to_linear, to_srgb
from small_leaves import LUM, bark, curve, drawn, fetch, sampled
from petals import cut as strip

GUTTER, OVER = 3, 2


def kite(pts, throat=None):
    """the smallest kite round these points (x across the axis, y along it): (left, right, middle, bottom, top), its corners' distances from the axis and heights"""
    x, y = pts[:, 0], pts[:, 1]; lo, hi = y.min(), y.max(); long = hi - lo; best = None; past = np.linspace(0.02, 1.0, 40)[:, None]
    for m in ([throat] if throat is not None else lo + long * np.linspace(0.3, 0.76, 24)):
        up, down = y > m, y <= m; top, bot = hi + past * long, lo - past * long
        side = lambda s: ((np.maximum(s * x[up], 0) * (top - m) / (top - y[up])).max(1, initial=1e-6), (np.maximum(s * x[down], 0) * (m - bot) / (y[down] - bot)).max(1, initial=1e-6))
        (rt, rb), (lt, lb) = side(1), side(-1); kr, kl, tall = np.maximum(rt[:, None], rb[None]), np.maximum(lt[:, None], lb[None]), top - bot.T; area = (kl + kr) * tall * (1 + 0.12 * tall / long); i, j = np.unravel_index(area.argmin(), area.shape)
        if best is None or area[i, j] < best[0]: best = (area[i, j], kl[i, j], kr[i, j], m, bot[j, 0], top[i, 0])
    return best[1:]


def high(a, s, wide):
    """what is finer than `wide`, smoothed by `s`"""
    return cv2.GaussianBlur(a, (0, 0), s) - cv2.GaussianBlur(a, (0, 0), wide)


def threads(tone, wide, along, light):
    """lines of about this width (texels): dark or light against both their sides; along: how much longer than wide they are looked for along the piece (1: any way they run). 0..1"""
    s = max(0.7, wide * 0.5)
    if along > 1:
        g = cv2.GaussianBlur(tone, (0, 0), sigmaX=s, sigmaY=s * along)
        k = cv2.Sobel(g, cv2.CV_32F, 2, 0, ksize=5) * s * s
    else:
        g = cv2.GaussianBlur(tone, (0, 0), s)
        xx, yy, xy = (cv2.Sobel(g, cv2.CV_32F, *o, ksize=5) for o in ((2, 0), (0, 2), (1, 1)))
        mean, dev = (xx + yy) / 2, np.sqrt(((xx - yy) / 2) ** 2 + xy ** 2)
        k = (mean + dev if not light else mean - dev) * s * s
    return -k if light else k


def cut(photo, r, mm_w, mm_h, fit, dense):
    """one piece on its cell: linear colour, alpha, normal, sky, roughness, light through it"""
    kl, _, mid, bot, top = fit; D = dense * OVER; W, H = round(mm_w * dense) * OVER, round(mm_h * dense) * OVER
    foot, tip = np.float64(r['foot']), np.float64(r['tip']); px = np.linalg.norm(tip - foot) / r['long_mm']; way = (tip - foot) / np.linalg.norm(tip - foot); side = np.float64([-way[1], way[0]])
    if r.get('mirror'): side = -side
    X, Y = np.meshgrid((np.arange(W) + 0.5) / D - kl, top - (np.arange(H) + 0.5) / D)          # millimetres across and along
    axis = foot + side * r['x0'] * px
    rgb = sampled(photo, axis[0] + (way[0] * Y + side[0] * X) * px, axis[1] + (way[1] * Y + side[1] * X) * px, px / D).astype(np.float32)
    put = lambda p: np.stack([(((np.float64(p) - axis) @ side) / px + kl) * D, (top - ((np.float64(p) - axis) @ way) / px) * D], -1)
    line = put(np.float64(r['outline']) if r.get('corners') else curve(r['outline'], True))
    body = drawn((H, W), [line], closed=True); inside = (body > 0.5).astype(np.uint8)
    far = cv2.distanceTransform(inside, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - inside, cv2.DIST_L2, 5)        # texels inside the outline
    mm = far / D
    # its own colour carried out over what stands behind it, then without the broad light on it
    keep = r.get('inset_mm', 0.08); core = (mm > keep).astype(np.float32); rgb = filled(rgb, core); y = rgb @ LUM
    s = r['long_mm'] * D * 0.11; broad = cv2.GaussianBlur(y * core, (0, 0), s) / np.maximum(cv2.GaussianBlur(core, (0, 0), s), 1e-4); mean = float((y * core).sum() / core.sum())
    rgb = rgb * (np.clip(mean / np.maximum(broad, 1e-4), 0.25, 4) ** r.get('light', 0.6))[..., None]
    if 'petal' in r:                                                                            # another colour for all that is violet, its light and dark kept
        q = r['petal']; lab = cv2.cvtColor(np.clip(to_srgb(cv2.GaussianBlur(rgb, (0, 0), OVER)), 0, 1).astype(np.float32), cv2.COLOR_RGB2Lab); violet = smooth((-lab[..., 2] - q.get('keep', 8)) / 14)[..., None]; y = rgb @ LUM; on = core * violet[..., 0]
        rgb = rgb * (1 - violet) + to_linear(np.float32(q['rgb']) / 255) * (np.clip(y / max(1e-4, float((y * on).sum() / max(1, on.sum()))), 0.12, 3) ** q.get('soft', 0.7))[..., None] * violet
    if 'stain' in r: q = r['stain']; at = put([q['at']])[0]; Y0, X0 = np.mgrid[0:H, 0:W]; k = (smooth(1 - np.hypot(X0 - at[0], Y0 - at[1]) / (q['mm'] * D)) * q['strong'])[..., None]; rgb = rgb * (1 - k) + to_linear(np.float32(q['rgb']) / 255) * ((rgb @ LUM) / float((to_linear(np.float32(q['rgb']) / 255) * LUM).sum()))[..., None] * k
    if r.get('deepen', 1) != 1: mean = (rgb * core[..., None]).sum((0, 1)) / core.sum(); rgb = mean * (np.maximum(rgb, 1e-5) / mean) ** r['deepen']
    if 'colour' in r: rgb = rgb * (to_linear(np.float32(r['colour']) / 255) / ((rgb * core[..., None]).sum((0, 1)) / core.sum()))
    tone = np.log(np.maximum(rgb @ LUM, 1e-4)).astype(np.float32); z = np.zeros((H, W), np.float32); furrow = np.zeros_like(z); hair = np.zeros_like(z); vein = np.zeros_like(z); on = mm > keep
    if 'ribs' in r:
        k = threads(tone, r['ribs'].get('wide', 0.16) * D, 7, False) * core; furrow = smooth(k / max(1e-6, np.quantile(k[on], 0.93))); furrow = cv2.GaussianBlur(furrow, (0, 0), sigmaX=0.6 * OVER, sigmaY=1.6 * OVER); z -= r['ribs']['mm'] * furrow
    if 'felt' in r:
        k = threads(tone, 0.055 * D, 1, True) * core; hair = smooth(k / max(1e-6, np.quantile(k[on], 0.94))); z += r['felt'] * cv2.GaussianBlur(hair, (0, 0), 0.4 * OVER)
    if 'veins' in r:
        q = r['veins']; k = threads(tone, q.get('wide', 0.12) * D, 1, not q.get('dark', True)) * core; vein = smooth((k / max(1e-6, np.quantile(k[on], 0.95)) - 0.25) / 0.75); z += q['mm'] * cv2.GaussianBlur(vein, (0, 0), 0.8 * OVER)
    if 'round' in r:
        q = r['round']; t = np.clip(mm / q['mm'] * 0.88 + 0.12, 0.12, 1); z += q['share'] * q['mm'] * np.sqrt(1 - (1 - t) ** 2)
    # where it ends: at its outline, a felted one as far out or in as its threads reach there
    wool = r.get('felt', 0) and np.clip(high(tone, 0.5 * OVER, 3.0 * OVER) * 4, -1, 1) * r.get('woolly_mm', 0.07) * D
    alpha = smooth((far + wool) / (1.2 * OVER) + 0.5).astype(np.float32) if r.get('felt') else cv2.GaussianBlur(body, (0, 0), 0.5)
    down = lambda a: cv2.resize(a.astype(np.float32), (W // OVER, H // OVER), interpolation=cv2.INTER_AREA)
    dy, dx = np.gradient(cv2.GaussianBlur(z, (0, 0), 0.5 * OVER) * D); n = np.stack([-dx, dy, np.ones_like(z)], -1); n = down(n / np.linalg.norm(n, axis=-1, keepdims=True)); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    if 'round' in r: rgb = rgb * (1 - r['round'].get('dim', 0.25) * (1 - smooth((mm - 0.1) / 0.8)) * smooth(mm / 0.14))[..., None]                 # (its sides see less of the sky than its front; the felt at its very edge all of it)
    thin = r.get('through', 0.1); thin = thin if isinstance(thin, list) else [thin, thin]; edge = 1 - smooth(mm / 0.35)
    return down(rgb), down(alpha), n, down(1 - 0.3 * furrow - 0.2 * vein), down(np.clip(r.get('gloss', 0.85) + 0.05 * hair, 0, 1)), down(thin[0] + (thin[1] - thin[0]) * edge)


def stalk(photo, r, W, H, dense):
    """a piece of stalk, straightened; its light edges stand up"""
    rgb = bark(photo, r, (W, H)).astype(np.float32); mean = rgb.reshape(-1, 3).mean(0); rgb = mean * (np.maximum(rgb, 1e-5) / mean) ** r.get('deepen', 1)
    if 'colour' in r: rgb = rgb * (to_linear(np.float32(r['colour']) / 255) / rgb.reshape(-1, 3).mean(0))
    tone = np.log(np.maximum(rgb @ LUM, 1e-4)).astype(np.float32); k = threads(tone, 0.14 * dense, 6, True); rib = smooth(k / max(1e-6, np.quantile(k, 0.9))); z = 0.09 * cv2.GaussianBlur(rib, (0, 0), 0.8)
    dy, dx = np.gradient(z * dense); n = np.stack([-dx, dy, np.ones_like(z)], -1)
    return rgb, np.ones((H, W), np.float32), n / np.linalg.norm(n, axis=-1, keepdims=True), 1 - 0.25 * (1 - rib), np.full((H, W), r.get('gloss', 0.8), np.float32), np.full((H, W), r.get('through', 0.04), np.float32)


def crowd(r, W, H, dense, cuts, cells):
    """many pieces upright row over row, the lower ones before the upper; what is left between them is their own dark"""
    rng = np.random.default_rng(r.get('seed', 7)); S = 4; D = dense * S; w, h = W * S, H * S; (ax, ay), names, odds = r.get('pitch_mm', [2.5, 4.6]), list(r['pick']), np.float64(list(r['pick'].values()))
    col, nrm, orm = np.zeros((h, w, 3), np.float32), np.zeros((h, w, 3), np.float32) + np.float32([0, 0, 1]), np.zeros((h, w, 3), np.float32); done = np.zeros((h, w), np.float32)
    rows, across = int(np.ceil(r['cell_mm'][1] / ay)) + 2, int(np.ceil(r['cell_mm'][0] / ax)) + 2; last = []
    for j in range(rows):
        row = [(i, names[rng.choice(len(names), p=odds / odds.sum())]) for i in range(across)]; row.sort(key=lambda q: q[1].startswith(('face', 'lips')))       # (flowers before the cups)
        for i, name in row:
            k = [n for n, c in enumerate(cells) if f"{c['part']}/{c['of']}" == name and n in cuts]; k = k[rng.integers(len(k))]; c, (a_rgb, a_al, a_n, *a_orm) = cells[k], cuts[k]; d = a_al.shape[1] / c['mm'][0]
            face = name.startswith('face'); turn = np.radians(rng.normal(0, 13)); z = D / d * rng.uniform(0.88, 1.08); foot = np.float64([c['mid'][0] * c['mm'][0], c['mm'][1] - c['foot'] - (c['long'] * 0.5 if face else 0)]) * d       # (its foot in its own cell, texels)
            at = np.float64([(i - 0.5 + (j % 2) * 0.5 + rng.normal(0, 0.12)) * ax, (j + 0.6 + rng.normal(0, 0.1)) * ay - (c['long'] * 0.4 if face else 0)]) * D; m = np.float64([[np.cos(turn), -np.sin(turn)], [np.sin(turn), np.cos(turn)]]) * z; M = np.c_[m, at - m @ foot]
            put = lambda a, fill=0: cv2.warpAffine(a.astype(np.float32), M, (w, h), flags=cv2.INTER_AREA if z < 1 else cv2.INTER_LINEAR, borderValue=fill)
            al = (put(a_al) > 0.5).astype(np.float32)[..., None]; Y = (at[1] - (np.arange(h) + 0.5)) / (c['long'] * z * d); low = (1 if face else 0.45 + 0.55 * smooth(Y / 0.7))
            col = col * (1 - al) + put(a_rgb) * al * (low[:, None, None] if not face else 1); nrm = nrm * (1 - al) + put(a_n) * al; orm = orm * (1 - al) + put(np.stack(a_orm, -1)) * al; done = np.maximum(done, al[..., 0])
    on = done > 0; col[~on] = col[on].mean(0) * 0.4; orm[~on] = [0.5, 0.85, 0.05]; down = lambda a: cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA); n = down(nrm); n /= np.linalg.norm(n, axis=-1, keepdims=True); o = down(orm)
    return down(col), np.ones((H, W), np.float32), n, o[..., 0], o[..., 1], o[..., 2]


def main():
    file = sys.argv[1]; recipe = json.load(open(file, encoding='utf-8')); W, H = recipe['sheet']; photos = {}
    for p in recipe['photos']:
        if 'url' in p: photos[p['id']] = fetch(p) * np.float32(p.get('balance', [1, 1, 1]))
    todo = []
    for r in recipe['pieces']:
        dense, info = r.get('dense', recipe.get('dense', 14)), {'part': r['part'], 'of': r.get('of', 'all')}
        if 'cell_mm' in r:
            w, h = r['cell_mm']; info['mm'] = [w, h]; fit = None
        else:
            foot, tip = np.float64(r['foot']), np.float64(r['tip']); px = np.linalg.norm(tip - foot) / r['long_mm']; way = (tip - foot) / np.linalg.norm(tip - foot); side = np.float64([-way[1], way[0]]) * (-1 if r.get('mirror') else 1)
            line = np.float64(r['outline']) if r.get('corners') else curve(r['outline'], True); P = np.stack([(line - foot) @ side, (line - foot) @ way], -1) / px; line = P.copy()
            if 'throat' in r: x0, y0 = (np.float64(r['throat']) - foot) @ side / px, (np.float64(r['throat']) - foot) @ way / px
            else: x0, y0 = float((P[:, 0].min() + P[:, 0].max()) / 2) * 0.7, None
            P[:, 0] -= x0; r['x0'] = x0; grow = 1 + 0.1 / max(1e-6, np.abs(P).max()); fit = kite(P * grow, y0); w, h = fit[0] + fit[1], fit[4] - fit[3]
            info.update(mm=[round(float(w), 3), round(float(h), 3)], mid=[round(float(fit[0] / w), 4), round(float((fit[2] - fit[3]) / h), 4)], foot=round(float(-fit[3]), 3), long=r['long_mm'], wide=round(float(np.ptp(line[:, 0])), 3))
        todo.append((r, info, fit, round(w * dense), round(h * dense), dense))
    # the tallest first, each as low as it goes on the skyline of those before it
    order = sorted(range(len(todo)), key=lambda i: (-todo[i][4], -todo[i][3])); sky = np.zeros(W, int); spot = {}
    for i in order:
        w, h = todo[i][3] + 2 * GUTTER, todo[i][4] + 2 * GUTTER; low = np.lib.stride_tricks.sliding_window_view(sky, w).max(1); x = int(low.argmin()); y = int(low[x]); sky[x:x + w] = y + h; spot[i] = (x + GUTTER, y + GUTTER)
    if sky.max() > H: sys.exit(f"the sheet is full: {sky.max()} of {H} rows; all pieces together take {100 * sum((t[3] + 2 * GUTTER) * (t[4] + 2 * GUTTER) for t in todo) / (W * H):.0f} % of it")
    rgb, alpha = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32); normal = np.zeros((H, W, 3), np.float32) + np.float32([0, 0, 1]); orm = np.zeros((H, W, 3), np.float32) + np.float32([1, 0.85, 0.05]); cells, cuts = [t[1] for t in todo], {}
    for i, (r, info, fit, w, h, dense) in enumerate(todo):
        x0, y0 = spot[i]; box = np.s_[y0:y0 + h, x0:x0 + w]; info['uv'] = [round(v, 5) for v in (x0 / W, 1 - (y0 + h) / H, (x0 + w) / W, 1 - y0 / H)]
        if 'line' in r: got = stalk(photos[r['photo']], r, w, h, dense)
        elif 'a' in r:
            col, (dx, dy), rough, thin = strip(r, recipe['photos'], w, h, 977 * (i + 1)); n = np.stack([-dx, dy, np.ones_like(dx)], -1); got = [col, np.ones((h, w), np.float32), n / np.linalg.norm(n, axis=-1, keepdims=True), np.ones((h, w), np.float32), rough, thin]
        elif 'pick' in r: got = crowd(r, w, h, dense, cuts, cells)
        else: got = cuts[i] = cut(photos[r['photo']], r, info['mm'][0], info['mm'][1], fit, dense)
        got = [cv2.resize(g, (w, h), interpolation=cv2.INTER_AREA) if g.shape[:2] != (h, w) else g for g in got]
        rgb[box], alpha[box], normal[box] = got[0], got[1], got[2]; orm[box] = np.stack(got[3:6], -1)
        on = got[1] > 0.5; print(f"{i:3} {info['part']:7} {info['of']:8} {w:4} x {h:4}  {info['mm']} mm, covers {100 * on.mean() * 2:4.0f} % of its kite, mean sRGB {np.round(to_srgb(got[0][on].mean(0)) * 255).astype(int).tolist()}")
    print(f"{100 * sum(t[3] * t[4] for t in todo) / (W * H):.0f} % of the sheet taken, {sky.max()} of {H} rows")
    rgb = filled(rgb, alpha); byte = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8); stem = os.path.join(LEAVES, recipe['name'])
    Image.fromarray(np.dstack([byte(to_srgb(rgb)), byte(alpha)])).save(stem + '_albedo.png', optimize=True)
    Image.fromarray(byte(normal * 0.5 + 0.5)).save(stem + '_normal.png', optimize=True); Image.fromarray(byte(orm)).save(stem + '_orm.png', optimize=True)
    recipe['cells'] = cells
    for r in recipe['pieces']: r.pop('x0', None)
    text = json.dumps({k: v for k, v in recipe.items() if k not in ('photos', 'pieces', 'cells')}, ensure_ascii=False)[:-1] + ''.join(f',\n "{k}": [\n  ' + ',\n  '.join(json.dumps(v, ensure_ascii=False) for v in recipe[k]) + '\n ]' for k in ('photos', 'pieces', 'cells')) + '\n}\n'
    open(file, 'w', encoding='utf-8', newline='\n').write(text)
    if '--look' in sys.argv:
        light = np.float32([-0.62, 0.42, 0.66]); shade = np.clip(normal @ (light / np.linalg.norm(light)), 0, 1)[..., None]; a = alpha[..., None]; back = np.float32([0.13, 0.14, 0.15]); show = lambda c: byte(to_srgb(c * a + back * (1 - a)))
        Image.fromarray(np.vstack([show(rgb), show(rgb * (0.25 + 1.05 * shade)), show((0.4 * (0.2 + shade)).repeat(3, 2)), byte(orm * a)])).save(sys.argv[sys.argv.index('--look') + 1], quality=92)


if __name__ == '__main__':
    main()
