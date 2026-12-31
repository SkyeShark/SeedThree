"""A bark tile from photographs of the species' own trunks, its relief built from what they show, at true depth.

    python scripts/texture/bark_from_photos.py scripts/texture/recipes/<bark>.json [--preview lit.jpg] [--unrolled seen.jpg] [--source <folder>]

Needs Python 3 with opencv-python, numpy and pillow. For the barks nobody has scanned (bark_from_scan.py comes first: a measured
relief is better than any built one). One or more CC0 photographs, each of a trunk seen straight on in soft light, are unrolled
from the cylinder, freed of their broad light and laid side by side at one scale. On each the relief is built before anything is
cut: the things on the bark are found by their size and tone (a pore, a crack, a scar, a plate) and each kind gets a shape and a
height in millimetres. Brightness is never read as height: the skin between those things is flat, or carries the measured grain
of a scanned smooth trunk. Then the clean parts are quilted into a tile that closes, colour, relief and gloss together
(bark_from_scan.py's own cut), and graded to the species' colour.

The recipe:
  photos  a list: url, file, page, license, note; trunk: [left, right] edges in pixels, or [left, right, left, right] at the
          first and the last row when it leans or tapers; rows: [first, last]; radius_m: the trunk's radius there, in metres;
          band: how much of it is taken, as a share of the radius (0.75); arc: how far a level ring's ends stand above its
          middle, as a share of the radius (the camera looked up or down), one number or [at the first row, at the last]; reddest: no
          bark redder than so many times its green (a raw, wet scale would stand out in every repeat); mirror:
          true: the same bark once more, turned about, so that less of it repeats; clean: [[x0, y0, x1, y1], ...] in metres of the
          unrolled bark (--unrolled draws the grid), the parts to cut from: the whole of it if left out; clone: [[x, y, r, dx, dy], ...]
          in the photograph's pixels: a round place covered with the bark that lies dx, dy from it (a crumb of snow, a nail);
          contrast: its light and dark, 1 as photographed (so that a sharp photograph and a hazy one go together)
  cut     metres: the tile's size (the species' tileWorldSize); piece: [wide, high], lap, seed, join: as in bark_from_scan.py
  light   sigma: how broad the light is that is divided out, metres; strength
  forms   pores: [{ dark, wide: [from, to], high: [from, to], share, stand, slit }]: spots that big (mm), darker or paler than
          the bark round them, over that share of it; they stand up so many mm, with a slit so deep in the middle; rough: the lumps on them
          cracks: { wide, share, deep }: thin dark lines
          scars: { wide, share, stand, rough }: large, dark, rough patches; stand: their edge; rough: the lumps on them
          plates: { ... }: a bark of plates between fissures: bark_relief.py's own block (depth_mm, plate_mm, ...)
          flakes: { size, gaps, curl_mm, low_mm, tuck_mm, step_mm, tilt_deg, depth_mm, chip_mm }: a bark of scales that lie over one another
                  and curl off the trunk, as a black cherry's: each about `size` ([across, up], mm), held along its middle, its side edges
                  lifted by about curl_mm, its lower end by low_mm, its upper end tucked tuck_mm under the next (see `flakes`); merge_mm: [across, up],
                  over how far two scales run into one another where no gap parts them (4.5 mm; a shagbark's long plates want more, or the step between them is a dent)
          ropes: { wide, share, stand, deep, crack, chip, uneven }: a bark of stout ropes that part and join again, as a black locust's: each about
                  so many mm wide, its back so many mm above its foot, the furrows between them (that share of the bark) so many mm deeper still;
                  crack: how deep the thin cracks across the backs go; chip: their grain; uneven: by how much their height wanders (see `ropes`)
          ledges: { high, stand }: old leaf stubs one above the other, so high; their edges stand out so many mm (see `ledges`)
          layers: { of, step, smooth }: a bark that sheds thin plates: so many layers, told apart by colour, each so many mm thick
          skin: { scan: { library, id, resolution, metres }, strength, form }: the measured grain that lies under all of them
          steepest: walls steeper than about this rise to one bend off below it (1.6; none if left out)
  loose   whole plates laid over the finished tile, for a bark that sheds them long before they fall, a shagbark hickory's: { plates: [{ name, photo: which
          one, outline: [[x, y], ...] on it, unrolled, in centimetres, at: [x, y] its middle in the tile, in centimetres from the upper left, turn: degrees,
          clockwise, mirror, again: true for one that lies there already, turned about: it is not written down a second time }], thick_mm, rise_mm: [lower, upper end], curl_mm: its sides, dark: how much of the light it keeps from the bark beside it,
          even: how far a plate's own brightness is drawn to the bark's (0.6) }.
          --plates writes their outlines in the tile for the species: near by the same plates stand off the trunk (src/core/bark-plates.js)
  colour as in bark_from_scan.py (white_balance, lum, even, calm, vivid, contrast, shade)
  gloss   mean: the smooth bark's roughness; rough: that of pores, scars and cracks
  store   { colours, relief, gloss }, as in bark_from_scan.py: a large tile at a third of its weight
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import argparse, json, math, os, sys
import numpy as np
import cv2
from PIL import Image, ImageOps
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bark_from_scan as scan
from bark_relief import LUM, ROOT, blur, lin_to_srgb, relief as plate_relief, relit, slopes, smooth, srgb_to_lin

cv2.setNumThreads(1)


def soft(a, x, y=None):
    """A blur over so many texels (x: across, y: up the trunk); the photograph does not wrap."""
    return cv2.GaussianBlur(a, (0, 0), sigmaX=max(x, 0.3), sigmaY=max(x if y is None else y, 0.3), borderType=cv2.BORDER_REFLECT)


# ---- the photograph, unrolled ------------------------------------------------------

def picture(p, folder):
    path = os.path.join(folder, p['file'])
    if not os.path.exists(path):
        os.makedirs(folder, exist_ok=True); print('  fetching', p['file']); scan.get(p['url'], path)
    im = srgb_to_lin(np.asarray(ImageOps.exif_transpose(Image.open(path)).convert('RGB'), np.float32) / 255)
    for x, y, r, dx, dy in p.get('clone', []):                                                # (a crumb of snow, a nail: covered with the bark beside it)
        k = int(1.6 * r) + 2; q = np.mgrid[-k:k + 1, -k:k + 1].astype(np.float32); m = (1 - smooth(0.75 * r, 1.4 * r, np.hypot(q[0], q[1])))[:, :, None]
        a, b = np.s_[y - k:y + k + 1, x - k:x + k + 1], np.s_[y + dy - k:y + dy + k + 1, x + dx - k:x + dx + k + 1]; im[a] = im[a] * (1 - m) + im[b].copy() * m
    return im


def unrolled(p, light, scale, folder):
    """The bark of one photograph as it would lie flat, `scale` texels a metre, its broad light divided out."""
    im = picture(p, folder); y0, y1 = p['rows']; e = p['trunk'] if len(p['trunk']) == 4 else p['trunk'] * 2; R = p['radius_m']; most = math.asin(p.get('band', 0.75))
    mid = lambda t: ((e[0] + e[1]) * (1 - t) + (e[2] + e[3]) * t) / 2; half = lambda t: ((e[1] - e[0]) * (1 - t) + (e[3] - e[2]) * t) / 2
    wide = int(round(2 * most * R * scale)); high = int(round((y1 - y0) * R / half(0.5) * scale))
    a = np.linspace(-most, most, wide)[None].astype(np.float32); t = np.linspace(0, 1, high)[:, None].astype(np.float32)
    arc = p.get('arc', 0); arc = arc[0] * (1 - t) + arc[1] * t if isinstance(arc, list) else arc; lean = (mid(1) - mid(0)) / (y1 - y0)   # (a ring lies square to the trunk)
    x = mid(t) + half(t) * np.sin(a); y = y0 + (y1 - y0) * t - arc * half(t) * (1 - np.cos(a)) - lean * half(t) * np.sin(a)
    shrink = half(0.5) / R / scale                                                             # (photograph's pixels to a texel)
    col = cv2.remap(soft(im, 0.35 * shrink) if shrink > 1.4 else im, x.astype(np.float32), np.broadcast_to(y, x.shape).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    col = np.maximum(col, 1e-4)
    if 'reddest' in p:                                                                        # (a wet or freshly broken scale, brown like the others)
        over = np.maximum(col[:, :, 0] / col[:, :, 1] / p['reddest'], 1); col[:, :, 0] /= over; col[:, :, 2] *= over ** 0.3
    s = light.get('sigma', 0.1) * scale; tone = np.log(col); broad = soft(tone, s)
    tone = tone - light.get('strength', 0.9) * (broad - broad.reshape(-1, 3).mean(0)); own = tone.reshape(-1, 3).mean(0)
    return np.exp(own + p['contrast'] * (tone - own) if 'contrast' in p else tone)


# ---- its forms ---------------------------------------------------------------------

def dome(mask, half):
    """1 in the middle of each patch of `mask`, rounding off to 0 at its edge over `half` texels."""
    d = cv2.distanceTransform((mask > 0.5).astype(np.uint8), cv2.DIST_L2, 5) / max(half, 0.7)
    return soft(np.sqrt(np.maximum(0, 1 - (1 - np.clip(d, 0, 1)) ** 2)).astype(np.float32), 0.6)


def patches(tone, f, scale, dark=True):
    """Where the bark is darker (paler) than what lies round it, in patches of that size: a mask, 0 to 1."""
    w, h = [np.array(f[k] if isinstance(f[k], list) else [f[k] * 0.4, f[k]], float) * scale / 1000 for k in ('wide', 'high')] if 'high' in f else [np.array(f['wide'] if isinstance(f['wide'], list) else [f['wide'] * 0.3, f['wide']], float) * scale / 1000] * 2
    r = soft(tone, w[0] / 3, h[0] / 3) - soft(tone, w[1] * 1.2, h[1] * 1.8); r = -r if dark else r
    at = float(np.percentile(r, 100 * (1 - f['share']))); return smooth(0.75 * at, 1.25 * at, r)


def forms(col, F, scale):
    """The height of an unrolled piece of bark in millimetres, and how rough it is (0: smooth skin, 1: cork)."""
    px = scale / 1000; tone = np.log(np.maximum(col @ LUM, 1e-4)); tone = tone - soft(tone, 40 * px); z = np.zeros_like(tone); cork = np.zeros_like(tone); print_ = []
    if 'plates' in F:
        z, deep, _ = plate_relief(np.ascontiguousarray(col), F['plates'], 1 / px); cork = np.maximum(cork, deep)
    if 'flakes' in F:
        z, deep = flakes(tone, F['flakes'], px); cork = np.maximum(cork, deep)
    if 'ropes' in F:
        z, deep = ropes(tone, F['ropes'], px); cork = np.maximum(cork, deep); print_.append(f'furrows {100 * float((deep > 0.5).mean()):.0f} %')
    if 'ledges' in F:
        L = F['ledges']; z = z + ledges(tone, L['high'] * px, px) * L['stand']; cork = cork + 0.6
    if 'layers' in F:
        L = F['layers']; old = layers(col, L['of'], L.get('smooth', 6) * px, px); z = z + old * L['step']; cork = np.maximum(cork, 0.6 * old / (L['of'] - 1))
    if 'scars' in F:
        S = F['scars']; m = patches(tone, S, scale); own = soft(tone, 1.0 * px) - soft(tone, 7 * px)
        z = z + S.get('stand', 1.5) * dome(m, 6 * px) + S.get('rough', 1.5) * m * np.clip(own * 1.6, -1, 0.8); cork = np.maximum(cork, m); print_.append(f'scars {100 * float((m > 0.5).mean()):.0f} %')
    for f in F.get('pores', []):
        m = patches(tone, f, scale, f.get('dark', True)); thick = (f['high'][1] if isinstance(f['high'], list) else f['high']) * px
        lips = smooth(0.12, 0.5, soft(m, thick * 0.35)); z = z + f['stand'] * dome(lips, thick * 0.55) - f.get('slit', 0) * soft(m, thick * 0.1) * smooth(0.55, 1.0, soft(m, thick * 0.18)); cork = np.maximum(cork, m)
        if 'rough' in f:
            z = z + f['rough'] * m * np.clip((soft(tone, 0.4 * px) - soft(tone, 3 * px)) * 1.6, -1, 0.8)
        print_.append(f'pores {100 * float((m > 0.5).mean()):.1f} %')
    if 'cracks' in F:
        c = F['cracks']; k = max(3, int(round(c['wide'] * 2.2 * px)) | 1); t = soft(tone, 0.4); hat = cv2.morphologyEx(t, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))) - t
        at = float(np.percentile(hat, 100 * (1 - c['share']))); m = smooth(0.6 * at, 1.5 * at, hat); z = z - c['deep'] * soft(m, 0.5); cork = np.maximum(cork, 0.7 * m); print_.append(f'cracks {100 * float((m > 0.5).mean()):.1f} %')
    if print_:
        print('   ', ', '.join(print_))
    return z.astype(np.float32), np.clip(cork, 0, 1).astype(np.float32)


def layers(col, n, r, px):
    """A bark that comes off in thin plates (a plane tree's): its colours, `n` of them, are its layers. The palest has been bare the
    shortest time and lies lowest, the darkest is the oldest skin and lies on top: 0, 1, 2 ... with an edge where one ends."""
    t = np.log(np.maximum(col, 1e-3)); grey = t @ LUM; t = np.dstack([grey, 1.2 * (t[:, :, 0] - t[:, :, 1]), 0.8 * (t[:, :, 1] - t[:, :, 2])]).astype(np.float32)
    k = max(3, int(r) | 1); k = min(k, 5)
    for _ in range(3): t = cv2.bilateralFilter(cv2.medianBlur(t, k), -1, 0.16, max(2.0, r))
    few = t[::3, ::3].reshape(-1, 3); cv2.setRNGSeed(3); _, _, mid = cv2.kmeans(few, n, None, (3, 40, 1e-3), 3, cv2.KMEANS_PP_CENTERS)
    order = np.argsort(-mid[:, 0]); rank = np.empty(n, np.float32); rank[order] = np.arange(n); which = ((t[:, :, None] - mid[None, None]) ** 2).sum(3).argmin(2); z = rank[which].astype(np.float32)
    for _ in range(2): z = cv2.medianBlur(z, 5)
    return soft(z, 0.55)


def flakes(tone, F, px):
    """A bark of thick scales, each growing out from under the next higher one and curling off the trunk at its edges. The photograph
    says where they are: under every lifted edge lies a dark gap, and the scales are the paler pieces between the gaps (a watershed). What
    it does not say is how high they stand: that is built, from how such a scale sits. It is held along its middle; its two side edges rise,
    each by a height of its own, steeper the farther out; its lower end stands off, its upper end lies under its neighbour's. Where two scales
    show no gap between them they have not parted, and the bark runs on without a step. Heights in millimetres; also how deep each texel lies in a gap."""
    h, w = tone.shape; fine = soft(tone, 0.6 * px); lo, hi = np.percentile(fine, F.get('gaps', [4, 24])); gap = 1 - smooth(lo, hi, fine)
    _, lab, st, _ = cv2.connectedComponentsWithStats((gap > 0.45).astype(np.uint8), connectivity=8)      # (a dark dot is a pore, no gap)
    dot = (st[:, cv2.CC_STAT_AREA] < 25 * px * px)[lab] & (lab > 0); gap = np.clip(gap * (1 - soft(dot.astype(np.float32), 0.8 * px)), 0, 1)
    wide, high = F.get('size', [34, 58]); pale = soft(fine - 1.6 * gap, wide * 0.13 * px, high * 0.15 * px)
    reach = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(wide * 0.62 * px) | 1, int(high * 0.62 * px) | 1))
    _, marks = cv2.connectedComponents(cv2.dilate((pale >= cv2.dilate(pale, reach) - 1e-6).astype(np.uint8), np.ones((3, 3), np.uint8)))
    a, b = np.percentile(fine, [1, 97]); view = np.clip((soft(tone, 0.9 * px) - 0.9 * gap - a) / (b - a), 0, 1)
    marks = np.maximum(cv2.watershed(np.repeat((255 - view * 255).astype(np.uint8)[:, :, None], 3, 2), marks.astype(np.int32)), 0)
    marks = np.where(marks < 1, cv2.dilate(marks.astype(np.float32), np.ones((3, 3), np.uint8)).astype(np.int32), marks)
    for _ in range(2): marks = cv2.medianBlur(marks.astype(np.uint16), 5).astype(np.int32)
    n = int(marks.max()) + 1; flat = marks.ravel(); area = np.maximum(np.bincount(flat, minlength=n), 1); shade = np.bincount(flat, soft(tone, 2 * px).ravel(), minlength=n) / area
    shade = np.clip(shade / max(1e-6, float(shade[area > 1].std())), -1.5, 1.5); own = np.random.default_rng(F.get('seed', 5)).uniform(0, 1, (6, n)).astype(np.float32)
    order = np.argsort(flat, kind='stable'); start = np.searchsorted(flat[order], np.arange(n + 1)); z = np.zeros((h, w), np.float32)
    for k in range(n):
        here = order[start[k]:start[k + 1]]
        if here.size < 30:
            continue
        y, x = here // w, here % w; y0 = y.min(); H = int(y.max() - y0) + 1; rows = np.arange(H); left, right = np.full(H, np.inf), np.full(H, -np.inf)
        np.minimum.at(left, y - y0, x); np.maximum.at(right, y - y0, x); ok = np.isfinite(left); sides = np.stack([np.interp(rows, rows[ok], q[ok]) for q in (left, right)], 1).astype(np.float32)
        left, right = cv2.GaussianBlur(sides, (1, 0), sigmaX=0.1, sigmaY=max(0.8, H * 0.09), borderType=cv2.BORDER_REFLECT).T if H > 2 else sides.T
        half = np.maximum((right - left) / 2, 2); u = np.clip((x - ((left + right) / 2)[y - y0]) / half[y - y0], -1.15, 1.15); v = (y - y0) / max(1, H - 1); W = float(np.median(half)) / px
        big = smooth(0.18 * wide, 0.6 * wide, W)                                                  # (a scrap lies flat)
        z[y, x] = F.get('step_mm', 2) * (0.7 * (own[0, k] * 2 - 1) + 0.3 * shade[k]) + np.tan(np.radians(F.get('tilt_deg', 5))) * (own[1, k] * 2 - 1) * u * W \
            + big * (F.get('curl_mm', 6) * (0.25 + np.where(u < 0, own[2, k], own[3, k])) * np.abs(u) ** 2.2 + F.get('low_mm', 5) * (0.3 + own[4, k]) * smooth(0.45, 1.05, v) ** 1.6) \
            - F.get('tuck_mm', 3) * (0.5 + 0.7 * own[5, k]) * (1 - smooth(0.0, 0.34, v))
    over = F.get('merge_mm', [4.5, 4.5]); parted = smooth(0.02, 0.16, soft(gap, 3.5 * px)); z = z * parted + soft(z, over[0] * px, over[1] * px) * (1 - parted); z = soft(z, 0.8 * px)
    z = z * (1 - gap) + np.minimum(z - 1, soft(z, 14 * px) - F.get('depth_mm', 7)) * gap
    return (soft(z, 0.5 * px) + F.get('chip_mm', 0.6) * np.clip(soft(tone, 0.5 * px) - soft(tone, 2.6 * px), -0.7, 0.5) * (1 - gap)).astype(np.float32), gap.astype(np.float32)


def ropes(tone, F, px):
    """A bark of stout ropes that part and join again. In even light two kinds of dark lie on it: the broad bands between the ropes, and thin lines
    across their backs. Their width tells them apart: a crack is gone once every dark thing narrower than 3.6 mm is filled up, a furrow is not.
    A rope is round across: it rises from its furrows over half of `wide` and lies level on its back, so that a thin one stays lower than a stout
    one and where two join they are one. Heights in millimetres; also how deep each texel lies in a furrow."""
    wide = F.get('wide', 34) * px; k = int(3.6 * px) | 1; t = soft(tone, 0.35 * px); full = cv2.morphologyEx(t, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))); thin = full - t
    dark = soft(full, 1.1 * wide, 3 * wide) - soft(full, 0.7 * px, 1.8 * px); at = float(np.percentile(dark, 100 * (1 - F.get('share', 0.24)))); deep = smooth(0.7 * at, 1.4 * at, dark)
    _, lab, st, _ = cv2.connectedComponentsWithStats((deep > 0.45).astype(np.uint8), connectivity=8); dot = (st[:, cv2.CC_STAT_HEIGHT] < 18 * px)[lab] & (lab > 0)      # (a stain is no furrow: those run on)
    deep = np.clip(deep * (1 - soft(dot.astype(np.float32), 1.2 * px)), 0, 1); d = np.clip(cv2.distanceTransform((deep < 0.5).astype(np.uint8), cv2.DIST_L2, 5) / (wide / 2), 0, 1)
    h, w = tone.shape; own = np.random.default_rng(F.get('seed', 5)).normal(0, 1, (max(3, int(h / (4 * wide))), max(3, int(w / (0.9 * wide))))).astype(np.float32); own = np.clip(cv2.resize(own, (w, h), interpolation=cv2.INTER_CUBIC), -1.5, 1.5)
    back = soft(np.sqrt(1 - (1 - d) ** 2), 0.7 * px, 1.4 * px); z = F.get('stand', 9) * back * (1 + F.get('uneven', 0.25) * own) - F.get('deep', 7) * soft(deep, 0.5 * px)
    top = float(np.percentile(thin, 96)); grain = np.clip(soft(tone, 0.4 * px) - soft(tone, 2.4 * px), -0.6, 0.5)
    return (z - (1 - deep) * (F.get('crack', 1.6) * smooth(0.45 * top, 1.4 * top, thin) - F.get('chip', 0.5) * grain)).astype(np.float32), deep.astype(np.float32)


def ledges(tone, high, px):
    """Leaf stubs one above the other, about `high` texels each: 0 in the gaps, 1 at the edges that stand out furthest. Under an open sky
    what looks up is pale and what overhangs is dark, so that at the size of a stub the light tells how steeply it leans, up the trunk:
    summed up, that is its shape."""
    lean = soft(tone, high * 0.3, high * 0.05) - soft(tone, high * 1.6, high * 0.9); lean = np.clip(lean / float(lean.std()), -2.2, 2.2)
    z = np.cumsum(lean, 0, dtype=np.float64).astype(np.float32); z = soft(z - soft(z, 0.3, high * 0.55), high * 0.14, high * 0.03)
    lo, top = np.percentile(z, [3, 97]); return np.clip((z - lo) / (top - lo), -0.15, 1.15)


# ---- whole plates laid over it -----------------------------------------------------

def laid_over(t, sheet, starts, L, scale):
    """Whole plates out of the photographs, cut along their outlines and laid over the finished tile `t`, each at its place (`loose`). A plate is held in its middle and curls
    off the trunk at both ends and a little at its sides; its own cracks and crust keep the relief they have on the sheet. Heights in millimetres. Returns the plates' outlines in
    the tile, in metres from its upper left corner: from the same places the plates that stand off the trunk near by take their skins (src/core/bark-plates.js)."""
    size, px = t['rough'].shape[0], scale / 1000; low, high = L.get('rise_mm', [9, 6]); told = []; mean = float((t['colour'] @ LUM).mean())
    for p in L['plates']:
        q = np.float32(p['outline']) * scale / 100 + np.float32([starts[p['photo']], 0]); mid = (q.min(0) + q.max(0)) / 2; a = math.radians(p.get('turn', 0))
        to = np.float32([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]) @ np.diag(np.float32([-1 if p.get('mirror') else 1, 1])); P = (q - mid) @ to.T
        at = np.round(np.float32(p['at']) * scale / 100); room = int(14 * px); x0, y0 = np.floor(P.min(0)).astype(int) - room; x1, y1 = np.ceil(P.max(0)).astype(int) + room
        X, Y = np.meshgrid(np.arange(x0, x1, dtype=np.float32), np.arange(y0, y1, dtype=np.float32)); S = np.dstack([X, Y]) @ np.linalg.inv(to).T.astype(np.float32) + mid
        take = lambda v: cv2.remap(v, S[:, :, 0], S[:, :, 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); rows, cols = (np.arange(y0, y1) + int(at[1])) % size, (np.arange(x0, x1) + int(at[0])) % size; here = np.ix_(rows, cols)
        fine = np.zeros((X.shape[0] * 4, X.shape[1] * 4), np.uint8); cv2.fillPoly(fine, [np.round((P - [x0, y0] + 0.5) * 4).astype(np.int32)], 255); m = cv2.resize(fine, X.shape[::-1], interpolation=cv2.INTER_AREA).astype(np.float32) / 255; on = m > 0.5
        off = cv2.distanceTransform((~on).astype(np.uint8), cv2.DIST_L2, 5) / px
        # how it stands: v from its upper end (0) to its lower (1), u from its middle line to its sides
        v = np.clip((Y - P[:, 1].min()) / np.ptp(P[:, 1]), 0, 1); wide = np.maximum(on.sum(1), 1); centre = np.where(on.any(1), (on * X).sum(1) / wide, 0); u = np.clip(np.abs(X - centre[:, None]) / (wide[:, None] / 2), 0, 1.2)
        ends = low * smooth(0.55, 1.0, v) ** 1.4 + high * smooth(0.4, 0.0, v) ** 1.4; z = take(sheet['height']); share = soft(m, 12 * px, 40 * px); own = np.clip(z - soft(z * m, 12 * px, 40 * px) / np.maximum(share, 0.05), -4, 3)
        ground = t['height'][here]; z = soft(ground, 30 * px) + L.get('thick_mm', 5) + ends + L.get('curl_mm', 2) * u ** 2.2 + own; both = soft((ground * (1 - m) + z * m).astype(np.float32), 0.4 * px)
        gx = cv2.Scharr(both, cv2.CV_32F, 1, 0, borderType=cv2.BORDER_REPLICATE) / 32 * px; gy = cv2.Scharr(both, cv2.CV_32F, 0, 1, borderType=cv2.BORDER_REPLICATE) / 32 * px
        w = smooth(2.0, 1.0, off)[:, :, None]; t['slope'][here] = t['slope'][here] * (1 - w) + np.dstack([-gx, gy]) * w; t['height'][here] = both
        under = 1 - L.get('dark', 0.45) * np.exp(-off / (3 + 0.5 * ends)); skin = np.maximum(take(sheet['colour']), 1e-4); skin = skin * (mean / float((skin[on] @ LUM).mean())) ** L.get('even', 0.6); t['colour'][here] = (t['colour'][here] * under[:, :, None]) * (1 - m[:, :, None]) + skin * m[:, :, None]; t['rough'][here] = t['rough'][here] * (1 - m) + take(sheet['rough']) * m
        if not p.get('again'):
            told.append((p['name'], (P + at) / scale))
    return told


def written(told, metres, name, path, coarse=0.0012):
    """The outlines as a module the species reads: whole millimetres in the tile, right and down from its upper left corner."""
    rows = []
    for key, q in told:
        few = cv2.approxPolyDP(np.float32(q)[:, None], coarse, True)[:, 0]; rows.append(f"  ['{key}', [{', '.join(str(int(round(v * 1000))) for v in few.ravel())}]],")
    open(path, 'w', encoding='utf-8', newline='\n').write(f"// The whole plates in the picture of this bark (assets/bark/{name}_albedo.png, {metres} m a side): each its name and its outline, x and y in millimetres from the picture's\n// upper left corner. They were cut from photographs of real trunks and laid into the tile together with it: scripts/texture/bark_from_photos.py, recipes/{name}_bark.json (`loose`).\n// src/core/bark-plates.js grows the plates that stand off the trunk from them.\nexport default [\n" + '\n'.join(rows) + '\n];\n')
    print(f'  {os.path.basename(path)}  {len(told)} plates, {sum(r.count(",") // 2 for r in rows)} corners')


# ---- all together ------------------------------------------------------------------

def side_by_side(r, scale, folder, seen=None):
    """All the photographs' bark on one sheet, with its relief: what bark_from_scan.py calls a scan. And its clean parts, in metres; and where on it each photograph begins."""
    parts, clean, at, gap, starts = [], [], 0, 8, []
    for p in r['photos']:
        starts.append(at)
        col = unrolled(p, r.get('light', {}), scale, folder); print(f"  {p['file']}: {col.shape[1] / scale:.2f} x {col.shape[0] / scale:.2f} m of bark"); z, cork = forms(col, r['forms'], scale)
        both = [(col, z, cork)] + ([tuple(np.ascontiguousarray(v[:, ::-1]) for v in (col, z, cork))] if p.get('mirror') else []); w = col.shape[1] / scale
        parts += both; clean += [[at / scale + (2 * w + gap / scale - c[2]), c[1], at / scale + (2 * w + gap / scale - c[0]), min(c[3], col.shape[0] / scale)] for c in ([min(k, w) if i % 2 == 0 else k for i, k in enumerate(q)] for q in p.get('clean', [[0, 0, 9, 9]]))] if len(both) > 1 else []
        clean += [[c[0] + at / scale, c[1], min(c[2], col.shape[1] / scale) + at / scale, min(c[3], col.shape[0] / scale)] for c in p.get('clean', [[0, 0, 9, 9]])]; at += len(both) * (col.shape[1] + gap)
    col0 = np.concatenate([c.reshape(-1, 3) for c, _, _ in parts]).mean(0); high = max(c.shape[0] for c, _, _ in parts); wide = at
    m = dict(colour=np.full((high, wide, 3), 0.1, np.float32), slope=np.zeros((high, wide, 2), np.float32), rough=np.zeros((high, wide), np.float32), height=np.zeros((high, wide), np.float32)); x = 0
    for col, z, cork in parts:
        h, w = z.shape; here = np.s_[:h, x:x + w]; m['colour'][here] = col * (col0 / col.reshape(-1, 3).mean(0)); m['rough'][here] = cork; m['height'][here] = z
        gx = cv2.Scharr(z, cv2.CV_32F, 1, 0, borderType=cv2.BORDER_REPLICATE) / 32 * scale / 1000; gy = cv2.Scharr(z, cv2.CV_32F, 0, 1, borderType=cv2.BORDER_REPLICATE) / 32 * scale / 1000; m['slope'][here] = np.dstack([-gx, gy]); x += w + gap
    if seen:
        g = m['colour'] / max(1e-4, float((m['colour'] @ LUM).mean())) * 0.18; n = np.dstack([m['slope'], np.ones((high, wide), np.float32)]); n /= np.linalg.norm(n, axis=2, keepdims=True); low = math.tan(math.radians(25))
        sheet = np.concatenate([g, relit(np.full_like(g, 0.25), n, (-0.8, 0.6, low))], 1); sheet = (lin_to_srgb(sheet)[:, :, ::-1] * 255).astype(np.uint8).copy(); step = 0.05 if wide / scale < 0.8 else 0.1
        for half in (0, wide):
            for k in range(int(wide / scale / step) + 1):
                q = half + int(k * step * scale); cv2.line(sheet, (q, 0), (q, high), (0, 230, 255), 1); cv2.putText(sheet, f'{k * step:.2f}', (q + 3, 16), 0, 0.5, (0, 230, 255), 1, cv2.LINE_AA)
            for k in range(int(high / scale / step) + 1):
                q = int(k * step * scale); cv2.line(sheet, (half, q), (half + wide, q), (0, 230, 255), 1); cv2.putText(sheet, f'{k * step:.2f}', (half + 3, q - 3), 0, 0.5, (0, 230, 255), 1, cv2.LINE_AA)
        for c in clean: cv2.rectangle(sheet, (int(c[0] * scale), int(c[1] * scale)), (int(c[2] * scale), int(c[3] * scale)), (60, 60, 255), 2)
        cv2.imwrite(seen, sheet, [cv2.IMWRITE_JPEG_QUALITY, 88])
    return m, clean, starts


def make(r, photos, scans, seen=None, plates=None):
    size = r.get('size', 1024); C = r['cut']; scale = size / C['metres']; mm = 1000 / scale
    m, clean, starts = side_by_side(r, scale, photos, seen)
    if seen and not r['forms']:
        return None
    sheet = m; m, price = scan.cut(m, {'cut': {**C, 'from': clean}}, size, scale); m.pop('spread', None); K = r['forms'].get('skin')
    if 'loose' in r:
        m = {k: np.ascontiguousarray(v) for k, v in m.items()}; told = laid_over(m, sheet, starts, r['loose'], scale)
        if plates:
            written(told, C['metres'], r['name'], plates)
    if K:
        s = K['scan']; own = {'scan': s, 'cut': {'metres': C['metres'], 'join': C.get('join', 0.12), **({'at': K['at']} if 'at' in K else {})}}
        g = scan.scaled(scan.fetch(s, scans), *(int(round(k * scale)) for k in s['metres'])); g['slope'] = g['slope'] - blur(g['slope'], K.get('form', 0.05) * scale / 5.3); g, _ = scan.cut(g, own, size, scale)
        m['slope'] = m['slope'] + g['slope'] * K.get('strength', 1.0) * (1 - 0.6 * m['rough'])[:, :, None]
    if 'steepest' in r['forms']:
        top = r['forms']['steepest']; s = np.hypot(m['slope'][:, :, 0], m['slope'][:, :, 1]); m['slope'] = m['slope'] * (top * np.tanh(s / top) / np.maximum(s, 1e-6))[:, :, None]
    m = {k: np.ascontiguousarray(v) for k, v in m.items()}; z = scan.summed(m['slope'], mm); m['shelter'] = scan.shelter_of(z, mm); near = z - blur(z, 0.08 * scale)
    order = np.empty(near.size, np.float32); order[np.argsort(near, axis=None)] = np.linspace(0, 1, near.size, dtype=np.float32)
    col = scan.grade(m, order.reshape(near.shape), r['colour'], scale); n = np.dstack([m['slope'], np.ones((size, size), np.float32)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    G = r.get('gloss', {}); a = G.get('mean', 0.75); rough = np.clip(a + (G.get('rough', 0.95) - a) * m['rough'], 0.2, 1); tilt = np.degrees(np.arccos(np.clip(n[:, :, 2], 0, 1)))
    e, f = scan.closes(np.log(np.maximum(col, 1e-3))), scan.closes(n)
    print(f'  {size} texels for {C["metres"]:.2f} m; relief {np.percentile(near, 99.5) - np.percentile(near, 0.5):.1f} mm; slopes {np.median(tilt):.0f} degrees in the middle, {np.percentile(tilt, 95):.0f} at the edges; luminance {float((col @ LUM).mean()):.3f}; roughness {rough.mean():.2f}')
    print(f'  across the edges, against inside: colour {e[0]:.2f} side to side, {e[1]:.2f} up and down; slopes {f[0]:.2f}, {f[1]:.2f}; the seam costs {price:.2f}')
    return col, n, rough


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('recipe'); ap.add_argument('--preview', help='also save the finished bark in a low sun from the left and from the right')
    ap.add_argument('--unrolled', help='also save the photographs unrolled, their relief beside them, under a grid in metres'); ap.add_argument('--source', default=os.path.join(ROOT, 'assets', 'bark', 'source'), help='where the photographs are kept')
    ap.add_argument('--scans', default=None, help='where the scans are kept (as --source)'); ap.add_argument('--dry', action='store_true', help='leave the tile in assets/bark as it is'); ap.add_argument('--into', default=os.path.join(ROOT, 'assets', 'bark'))
    ap.add_argument('--plates', help='also write the outlines of the plates laid over it (`loose`) as a module for the species, src/species/<name>-plates.js')
    o = ap.parse_args(); r = json.load(open(o.recipe, encoding='utf-8')); made = make(r, o.source, o.scans or o.source, o.unrolled, o.plates)
    if made is None:
        return
    col, n, rough = made
    if not o.dry:
        scan.light(r['name'], col, n, rough, o.into, r['store']) if 'store' in r else scan.save(r['name'], col, n, rough, o.into)
    if o.preview:
        low = np.tan(np.radians(25)); both = [relit(col, n, (x, 0.25, low)) for x in (-1, 1)]
        Image.fromarray((lin_to_srgb(np.concatenate(both, 1)) * 255 + 0.5).astype(np.uint8)).save(o.preview, quality=92)


if __name__ == '__main__':
    main()
