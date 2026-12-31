"""The segments of a fan palm's leaves, living and dead, cut from photographs of the plant.

    python scripts/texture/fan_segments.py scripts/texture/recipes/<name>_leaf.json [--sheet sheet.jpg] [--only 0,3] [--out folder]

A fan is a pleated sheet (src/core/fan-fronds.js): every segment is folded along its middle, and the sun lights its two halves differently. So here a segment is three
lines in the photograph, its left margin, its fold and its right margin, all from the leaf's heart outward; each half is straightened between margin and fold for itself, and
the two are brought to one light. In the picture the fold is the middle of the column, where the mesh folds it.

Everything else is leaf_blades_from_photos.py's, whose recipe this is: the photographs, `kinds`, `columns` with their `parts`, the measured light taken out, the fine veins and the
relief at true size, one opaque column for each segment, its foot at the bottom. What is new in a part:
  fold            instead of `line`: the fold, [x, y] from foot to tip; a third number pins that point to a place along the part (0 its foot, 1 its tip end)
  left, right     the two margins, [x, y], in the same direction (they may be a little off: `slack`, a share of the half's width, lets them find the edge)
  inset           how far inside the margins it is cut (a share of a half's width: 0.04)
  even            how much of the difference between the halves goes (1: all of it)
and in a photograph's entry:
  threads         [[width, [x, y], [x, y], ...], ...]: threads or stalks that lie across the leaf, covered with what is beside them
Stalks and threads are columns as well, by their `line`, as that script knows them. In a column:
  cut             [channel, from, to]: a thing with gaps in it (a strand of flowers, a rag of fibre): where that channel of the photograph (r, g, b as
                  displayed, 0 to 1) is below `from` nothing is there, above `to` all of it; the picture's alpha. Every other column is whole.
  frayed          the share of the column's length by which such a thing's two ends are torn, thread by thread
Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import leaf_blades_from_photos as blades
from leaf_blades_from_photos import LUM, blur, centre_line, lin_to_srgb, min_path

whole, plain_fetch = blades.straighten, blades.fetch


def fetch(src):
    """The photograph; where threads lie across the leaf, a copy without them."""
    path = plain_fetch(src)
    if not src.get('threads'):
        return path
    clean = os.path.splitext(path)[0] + '_clean.png'
    img = cv2.cvtColor(np.asarray(Image.open(path).convert('RGB')), cv2.COLOR_RGB2BGR)
    mask = np.zeros(img.shape[:2], np.uint8)
    for width, *points in src['threads']:
        line = centre_line([[*p, 1] for p in points], 600)[:, :2] if len(points) > 2 else np.array(points, np.float32)
        cv2.polylines(mask, [np.round(line).astype(np.int32)], False, 255, int(width), cv2.LINE_AA)
    cv2.imwrite(clean, cv2.inpaint(img, (mask > 60).astype(np.uint8), 7, cv2.INPAINT_TELEA))
    return clean


def reach(points, p, d, right, rows):
    """How far from each point `p` of the fold the margin through `points` lies, square to the fold (photo pixels)."""
    line = centre_line([[*q[:2], 1] for q in points], 900)[:, :2]
    out = np.zeros(rows, np.float32)
    for i in range(rows):
        q = line - p[i]
        along, across = q @ d[i], q @ right[i]
        k = int(np.argmin(np.abs(along) + 0.02 * np.abs(across)))
        out[i] = across[k]
    return cv2.GaussianBlur(out[:, None], (1, 0), sigmaX=1e-3, sigmaY=max(rows * 0.01, 1), borderType=cv2.BORDER_REPLICATE)[:, 0]


def halves(photo, part, rows, cols):
    """A segment, straightened to `rows` x `cols`, row 0 its tip end, its fold in the middle: what leaf_blades_from_photos.straighten does for a flat leaf."""
    line = centre_line([[p[0], p[1], 1, *p[2:]] for p in part['fold']], rows)[::-1]
    c = line[:, :2]
    even = cv2.GaussianBlur(c.astype(np.float32), (1, 0), sigmaX=1e-3, sigmaY=max(rows * 0.012, 1), borderType=cv2.BORDER_REPLICATE)
    d = -np.gradient(even, axis=0)
    d /= np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-6)[:, None]
    right = np.stack([-d[:, 1], d[:, 0]], 1)
    n, slack, inset, out, wide = cols // 2, part.get('slack', 0.14), part.get('inset', 0.04), [], 0.0
    for name in ('left', 'right'):
        r = reach(part[name], c, d, right, rows)
        at = lambda k: ((c[:, :1] + right[:, :1] * r[:, None] * k).astype(np.float32), (c[:, 1:] + right[:, 1:] * r[:, None] * k).astype(np.float32))
        if slack:
            u = np.linspace(1 - 1.6 * slack, 1 + 1.6 * slack, 61)
            X, Y = at(u[None])
            g = np.abs(np.gradient(blur(lin_to_srgb(cv2.remap(photo, X, Y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)), 1.2, rows * 0.006), axis=1)).sum(2)
            m = np.abs(u - 1) <= slack
            cost = 1 - np.clip(g[:, m] / (np.percentile(g, 97) + 1e-6), 0, 1.5) + 0.4 * (np.abs(u[m] - 1) / slack)[None] ** 2
            e = u[m][min_path(cost, 0.12)].astype(np.float32)
            r = r * cv2.GaussianBlur(e[:, None], (1, 0), sigmaX=1e-3, sigmaY=max(rows * 0.014, 1), borderType=cv2.BORDER_REPLICATE)[:, 0]
        v = (np.arange(n) + 0.5) / n                                     # 0 at the fold, 1 at the margin
        v = v * (1 - inset) + 0.004
        X, Y = at((v if name == 'right' else v[::-1])[None])
        out.append(np.maximum(cv2.remap(photo, X, Y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), 1e-5))
        wide += float(np.percentile(np.abs(r), 80)) / 2
    # the two halves in one light: each row's usual colour, smooth along the leaf, brought to what the two have in common
    usual = []
    for s in out:
        m = np.median(s, 1)
        usual.append(np.exp(cv2.GaussianBlur(np.log(m)[:, None], (1, 0), sigmaX=1e-3, sigmaY=rows * 0.025, borderType=cv2.BORDER_REPLICATE)[:, 0]))
    both, k = np.sqrt(usual[0] * usual[1]), part.get('even', 1)
    strip = np.concatenate([s * ((both / u) ** k)[:, None] for s, u in zip(out, usual)], 1)
    # (the shade in the fold is the photograph's light: only as much of it stays as a crease keeps in any light; the pale line on it is the leaf's)
    y, near = strip @ LUM, blur(strip @ LUM, cols * 0.05, 1)
    crease = np.exp(-((np.arange(cols) - cols / 2 + 0.5) / (cols * 0.03)) ** 2)[None] * 0.6
    strip = strip * ((near / np.maximum(y, 1e-5)) ** (crease * np.where(y < near, 1, 0.15)))[:, :, None]
    marks = [np.stack([c[:, 0], c[:, 1]], 1)] * 3
    return strip.astype(np.float32), marks, (wide, float(np.hypot(*np.diff(c, axis=0).T).sum()))


def outline(cells, recipe, only):
    """The alpha of every column: whole, but for those with a `cut`; what lies outside those takes the colour of what is next to it."""
    out, k = [], 0
    for i, c in enumerate(recipe['columns']):
        if only is not None and i not in only:
            continue
        a, *rest = cells[k]
        rows, cols = a.shape[:2]
        alpha = np.ones((rows, cols, 1), np.float32)
        if c.get('cut'):
            channel, lo, hi = c['cut']
            for part in c['parts']:
                s, e = part.get('t', [0, 1])
                r0, r1 = int(round((1 - e) * rows)), int(round((1 - s) * rows))
                p = recipe['photos'][part['photo']]
                img = blades.srgb_to_lin(np.asarray(Image.open(blades.fetch(p)).convert('RGB'), np.float32) / 255)
                strip = lin_to_srgb(whole(img, part, (r1 - r0) * 2, cols * 2)[0]).reshape(r1 - r0, 2, cols, 2, 3).mean((1, 3))
                alpha[r0:r1, :, 0] = blades.smooth(lo, hi, strip[:, :, 'rgb'.index(channel)])
            near, w = a * alpha, alpha
            if c.get('frayed'):
                far, rng = c['frayed'] * rows, np.random.default_rng(c.get('seed', 100 + i))
                whole_part = (1 - blades.torn(rng, rows, cols, 0.6 * far, 0.5 * far)) * blades.torn(rng, rows, cols, rows - 0.6 * far, 0.5 * far)
                alpha = alpha * whole_part[:, :, None]
            for r in (2, 6, 20):
                near, w = near + 1e-3 * blur(near, r, r), w + 1e-3 * np.atleast_3d(blur(w[:, :, 0], r, r))
            a = a * alpha + (1 - alpha) * near / np.maximum(w, 1e-6)
        cells[k] = (a, *rest)
        out.append(alpha)
        k += 1
    return out


def build(recipe, only=None):
    global shape
    cells = plain_build(recipe, only)
    shape = blades.pack(outline(cells, recipe, only), recipe['atlas']['column'], recipe['atlas']['gutter'])
    return cells


def save(path, a):
    plain_save(path, np.dstack([a, shape]) if path.endswith('_albedo.png') and shape is not None and shape.min() < 1 else a)


shape, plain_build, plain_save = None, blades.build, blades.save
blades.build, blades.save = build, save
blades.straighten = lambda photo, part, rows, cols: (halves if 'fold' in part else whole)(photo, part, rows, cols)
blades.fetch = fetch

if __name__ == '__main__':
    blades.main()
