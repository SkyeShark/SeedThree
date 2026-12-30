"""A single-leaf card from a photograph of the real leaf.

    python scripts/texture/leaf_card_from_photo.py scripts/texture/recipes/<leaf>.json [--preview out.png]

Needs Python 3 with opencv-python, numpy and pillow. The recipe names a CC0 / public-domain photo (downloaded once into
assets/leaves/sources/, which git ignores), points on the leaf, on any leaf touching it and on the background, the
leaf's base (where the petiole joins the blade) and the tip of its terminal lobe. It writes assets/leaves/<name>_albedo.png
in the house layout: 1024² RGBA, the blade upright with its tip at the top and filling the card, the petiole down to
the bottom centre.
Then derive the rest from it as for any leaf card (README, "Adding a species"):

    node scripts/texture/derive-pbr.mjs          assets/leaves/<name>_albedo.png
    node scripts/texture/derive-translucency.mjs assets/leaves/<name>_albedo.png
    node scripts/texture/derive-leaf-roughness.mjs assets/leaves/<name>_albedo.png assets/leaves/<name>_translucency.png

Steps:
1. Cut out: every pixel that isn't leaf-green is background; the green is split between the leaf and its neighbours by
   a watershed from the recipe's points (the split follows the edge where one leaf overlaps another), then GrabCut
   refines the outline with the neighbours held as definite background. An insect's bite or a tear in the margin is
   filled back into the outline (`fill` polygons), since a card repeats over the whole crown and one bite becomes
   every leaf's; a tip curled over in shadow or debris stuck to the margin is cut away (`erase` polygons). Then an
   entire leaf's outline can be smoothed (`smooth`).
2. Light: broad shading is divided out inside the leaf (a blur that only sees the leaf), so sun gradients and soft
   shadows go while the veins stay; `light.chroma` also pulls mottled colour (late-season yellow patches, a sunlit
   half's paler tint) toward the leaf's mean colour, keeping its brightness detail. With `clean`, small pale debris
   specks are inpainted first; `clone` paints sun glare, blotches and filled bites with the leaf's own texture from a
   nearby spot (a smooth inpaint of a large patch reads as a grey smear on the blade); `rim` gives the outermost
   photo pixels of the leaf the colour just inside them (a margin curled under in shadow, or a fringe of background
   caught in the cut, would draw a dark line round every leaf on the card).
3. Colour: the leaf's mean linear albedo, times the species' tint, is brought to the recipe's target luminance and
   hue, so it sits in the library's range (the other broadleaves' effective leaf albedo runs 0.07-0.22).
4. Layout: rotated so base -> tip points up, scaled to fill the card, the petiole drawn from the base down through the
   basal sinus to the card's foot in colours sampled from the photo's own petiole, its edges anti-aliased.
5. Edges: the leaf's own colour is pushed out past the cut, so no background tint survives along the margin.
"""
import json, math, os, sys, urllib.request
import numpy as np
import cv2
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def fetch(src):
    os.makedirs(os.path.join(ROOT, 'assets', 'leaves', 'sources'), exist_ok=True)
    path = os.path.join(ROOT, 'assets', 'leaves', 'sources', src['file'])
    if not os.path.exists(path):
        req = urllib.request.Request(src['url'], headers={'User-Agent': 'texture-photo-fetch/1.0'})
        with urllib.request.urlopen(req, timeout=120) as r, open(path, 'wb') as f:
            f.write(r.read())
    return path


def cut_out(img, r):
    h, w = img.shape[:2]
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
    g = r.get('green', {})
    hue = hsv[:, :, 0] * 2.0
    if g.get('paper'):
        # a leaf laid on paper: everything but the bright, pale paper is a candidate (a glossy leaf's sky-blue sheen
        # fails a green test); 'bg' points on the paper and on the leaf's shadow fence the watershed to the real edge
        P = g['paper']
        green = ~((hsv[:, :, 2] / 255 >= P.get('v_min', 0.72)) & (hsv[:, :, 1] / 255 <= P.get('s_max', 0.25)))
    else:
        green = (hue >= g.get('h', [30, 110])[0]) & (hue <= g.get('h', [30, 110])[1]) & \
                (hsv[:, :, 1] / 255 >= g.get('s_min', 0.18)) & (hsv[:, :, 2] / 255 >= g.get('v_min', 0.12))
    green = cv2.morphologyEx(green.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)).astype(bool)
    if g.get('close'):  # bridge pale veins that fail the test and would cut the leaf from its margin
        k = int(g['close'])
        green = cv2.morphologyEx(green.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((k, k), np.uint8)).astype(bool)
    if r.get('cut') == 'colour':
        # needles against clear sky: the colour test alone inside the hull (a watershed has nothing to grow along a
        # needle a few pixels wide); specks under min_area pixels dropped
        inside = np.zeros((h, w), np.uint8)
        cv2.fillPoly(inside, [np.array(r['hull'], np.int32)], 1)
        out = green & inside.astype(bool)
        if r.get('sharp'):  # in focus only: every needle pixel lies within a few pixels of a crisp edge, an out-of-focus
            # branch behind has only soft gradients
            sp = r['sharp']
            gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
            grad = cv2.magnitude(cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3), cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3))
            k = int(sp.get('win', 9))
            out &= cv2.dilate(grad, np.ones((k, k), np.uint8)) >= sp.get('grad', 120)
        if r.get('radial'):  # the needles fan out from the twig's end: round the base each needle is a line of near
            # constant angle. In polar coordinates (rows: angle, columns: radius) an opening along the radius drops
            # what is not a long radial streak (the blocky bits of a blurred branch behind), a closing bridges a
            # needle's breaks where another crosses it or its edge goes soft; the colour test still bounds it
            rd = r['radial']
            bx, by = r['base']
            R = float(np.hypot(max(bx, w - bx), max(by, h - by)))
            size = (int(R), 4096)
            pol = cv2.warpPolar(out.astype(np.uint8) * 255, size, (bx, by), R, cv2.WARP_POLAR_LINEAR)
            pol = cv2.morphologyEx(pol, cv2.MORPH_CLOSE, np.ones((1, int(rd.get('close', 31))), np.uint8))
            pol = cv2.morphologyEx(pol, cv2.MORPH_OPEN, np.ones((1, int(rd.get('open', 61))), np.uint8))
            back = cv2.warpPolar(pol, (w, h), (bx, by), R, cv2.WARP_POLAR_LINEAR | cv2.WARP_INVERSE_MAP)
            back = cv2.GaussianBlur(back, (0, 0), 1.5)  # the polar grid's steps, far from the base, off the outline
            out = (back > 127) & green & inside.astype(bool)
        n, lab, st, _ = cv2.connectedComponentsWithStats(out.astype(np.uint8))
        keep = np.zeros(n, bool)
        keep[1:] = st[1:, cv2.CC_STAT_AREA] >= r.get('min_area', 60)
        return keep[lab]
    markers = np.zeros((h, w), np.int32)
    markers[~cv2.dilate(green.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)] = 3  # not green: background
    if r.get('hull'):  # a rough polygon round the leaf: nothing outside it is leaf (stops a leak where a soft,
        # out-of-focus edge meets the same green behind it)
        outside = np.ones((h, w), np.uint8)
        cv2.fillPoly(outside, [np.array(r['hull'], np.int32)], 0)
        markers[outside.astype(bool)] = 3
    rad = int(r.get('seed_radius', 18))
    for label, key in ((1, 'fg'), (2, 'other'), (3, 'bg')):
        for x, y in r.get(key, []):
            cv2.circle(markers, (int(x), int(y)), rad, label, -1)
    ws = markers.copy()
    cv2.watershed(cv2.GaussianBlur(img, (3, 3), 0), ws)
    leaf = ws == 1
    if r.get('grabcut', True):
        # GrabCut on the watershed's leaf: neighbours and background held as definite background
        gc = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
        gc[ws == 2] = cv2.GC_BGD
        gc[ws == 3] = cv2.GC_BGD
        gc[cv2.dilate(leaf.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool) & (gc != cv2.GC_BGD)] = cv2.GC_PR_BGD
        gc[leaf] = cv2.GC_PR_FGD
        gc[cv2.erode(leaf.astype(np.uint8), np.ones((15, 15), np.uint8)).astype(bool)] = cv2.GC_FGD
        bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
        ys, xs = np.nonzero(cv2.dilate(leaf.astype(np.uint8), np.ones((41, 41), np.uint8)))
        x0, x1, y0, y1 = max(xs.min() - 4, 0), min(xs.max() + 5, w), max(ys.min() - 4, 0), min(ys.max() + 5, h)
        sub = gc[y0:y1, x0:x1].copy()
        cv2.grabCut(img[y0:y1, x0:x1], sub, None, bgd, fgd, 4, cv2.GC_INIT_WITH_MASK)
        out = np.zeros((h, w), bool)
        out[y0:y1, x0:x1] = (sub == cv2.GC_FGD) | (sub == cv2.GC_PR_FGD)
    else:
        # grabcut: false keeps the watershed's cut: for a leaf whose paler parts share colours with what lies behind
        # it (GrabCut's colour models flip them to background), when the colour test alone already finds its edge
        out = cv2.morphologyEx(leaf.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)).astype(bool)
    def leaf_pieces(out):
        # keep the piece holding the base, and every piece holding a leaf point (a compound leaf's leaflets meet only
        # at the petiole's tip, where the cut can part them), drop the rest
        n, lab = cv2.connectedComponents(out.astype(np.uint8))
        bx, by = r['base']
        keep = {int(lab[int(by), int(bx)])}
        keep |= {int(lab[int(y), int(x)]) for x, y in r.get('fg', []) if 0 <= int(y) < h and 0 <= int(x) < w}
        keep.discard(0)
        if not keep:  # the base sits in the sinus' edge and no leaf point landed: take the largest component
            keep = {1 + int(np.argmax([(lab == k).sum() for k in range(1, n)]))}
        return np.isin(lab, list(keep))
    out = leaf_pieces(out)
    # fill pin-holes
    filled = out.astype(np.uint8).copy()
    ff = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(filled, ff, (0, 0), 2)
    out = out | (filled == 0)
    if r.get('drop_dark'):  # the shadowed gaps between overlapping leaflets (a compound leaf in flash light) pass the
        # green test; dark patches of at least min_area pixels inside the cut are background, thin dark veins stay.
        # After the pin-hole fill: a gap ringed by leaflets and the rachis is a hole in the cut, and stays open
        dd = r['drop_dark']
        v = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)[:, :, 2].astype(np.float32) / 255
        dark = (out & (v < dd.get('v_max', 0.3))).astype(np.uint8)
        dark = cv2.morphologyEx(dark, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        nd, labd, st, _ = cv2.connectedComponentsWithStats(dark)
        for k in range(1, nd):
            if st[k, cv2.CC_STAT_AREA] >= dd.get('min_area', 300):
                out &= labd != k
        out = leaf_pieces(out)  # the crumbs of green left between the gaps it opens, each a speck on the card
    return out


def flatten_light(rgb_lin, mask, sigma, strength, chroma=0.0):
    w = np.array([0.2126, 0.7152, 0.0722], np.float32)
    lum = rgb_lin @ w
    m = mask.astype(np.float32)
    num = cv2.GaussianBlur(lum * m, (0, 0), sigma)
    den = cv2.GaussianBlur(m, (0, 0), sigma)
    broad = num / np.maximum(den, 1e-4)
    mean = (lum * m).sum() / m.sum()
    gain = (mean / np.maximum(broad, 1e-4)) ** strength
    out = rgb_lin * gain[:, :, None]
    if chroma > 0:  # each leaf texel moves `chroma` of the way to the leaf's mean colour at its own luminance: the
        # veins and texture keep their light and dark, while patches of another hue (late-season yellowing, the paler
        # tint of a half turned to the sun) take the leaf's colour
        mc = out[mask].mean(0)
        mc = mc / max(float(mc @ w), 1e-6)
        pulled = out * (1 - chroma) + (out @ w)[:, :, None] * mc * chroma
        out = np.where(mask[:, :, None], pulled, out)
    return out


def stalk_coverage(S, path, ss=4):
    """A stalk (petiole, rachis, twig) as anti-aliased coverage on an S x S card. `path(t)` gives (x, y, radius) in card
    pixels for t in [0, 1]. Discs are stamped `ss` times finer than the card, one per fine pixel along the stalk, then
    box-filtered down: discs a card pixel or more apart leave a saw-toothed edge."""
    pts = [path(i / 64) for i in range(65)]
    length = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:]))
    fine = np.zeros((S * ss, S * ss), np.uint8)
    steps = max(2, int(length * ss) + 1)
    for i in range(steps + 1):
        x, y, rad = path(i / steps)
        cv2.circle(fine, (int(round(x * ss)), int(round(y * ss))), max(1, int(round(rad * ss))), 255, -1)
    return cv2.resize(fine, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def grade(rgb_lin, mask, tint_hex, target_lum, target_hue, hue_pull, sat):
    t = int(tint_hex, 16)
    tint = srgb_to_lin(np.array([(t >> 16) & 255, (t >> 8) & 255, t & 255], np.float32) / 255)
    eff = (rgb_lin[mask] * tint).mean(0)
    lum = float(eff @ np.array([0.2126, 0.7152, 0.0722]))
    out = rgb_lin * (target_lum / lum)
    if hue_pull > 0 or sat != 1:  # in HSV on the sRGB values
        s8 = (lin_to_srgb(out) * 255).clip(0, 255).astype(np.uint8)
        hsv = cv2.cvtColor(s8[:, :, ::-1], cv2.COLOR_BGR2HSV).astype(np.float32)
        hdeg = hsv[:, :, 0] * 2
        d = ((target_hue - hdeg + 180) % 360) - 180
        hsv[:, :, 0] = ((hdeg + d * hue_pull) % 360) / 2
        hsv[:, :, 1] = np.clip(hsv[:, :, 1] * sat, 0, 255)
        out = srgb_to_lin(cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)[:, :, ::-1].astype(np.float32) / 255)
        eff = (out[mask] * tint).mean(0)  # hold the target luminance after the hue/sat move
        out *= target_lum / float(eff @ np.array([0.2126, 0.7152, 0.0722]))
    return out


def compose_compound(rgb_r, m_r, big, cp, S, pet_col):
    """A pinnate leaf composed from ONE real leaflet: the terminal leaflet on top of a rachis, `pairs` of lateral
    leaflets below it (each a scaled copy of the leaflet, the left one mirrored), angled out from the rachis.
    rgb_r / m_r: the leaflet turned upright on a big x big canvas, its base at the centre. Returns (card, alpha)."""
    ys, xs = np.nonzero(m_r)
    L_px = big / 2 - ys.min()                               # the leaflet's length, base to tip
    Lt = cp.get('terminal', 0.34)                           # the terminal leaflet's length, fraction of the card
    pre = max(1.0, L_px / (Lt * S * 1.2))                   # pre-shrink so every warp below is close to 1:1
    if pre > 1.0:
        n = int(round(big / pre))
        rgb_r = cv2.resize(rgb_r, (n, n), interpolation=cv2.INTER_AREA)
        m_r = cv2.resize(m_r.astype(np.float32), (n, n), interpolation=cv2.INTER_AREA)
        big, L_px = n, L_px / pre
    m_r = m_r.astype(np.float32)
    flips = (rgb_r[:, ::-1].copy(), m_r[:, ::-1].copy())    # mirrored about the base (the centre column)
    top, end = cp.get('top', 0.03), cp.get('petiole_end', 0.975)
    y = top + Lt
    rach_top = y
    places = [(y, 0.0, Lt, False)]
    for pr in cp['pairs']:                                  # from the top pair down
        y += pr['gap']
        L = Lt * pr['scale']
        # (the two of a pair may differ: `shift` moves the left one down the rachis, `scale2`, `angle2` are its own)
        places += [(y, pr['angle'], L, False), (y + pr.get('shift', 0), -pr.get('angle2', pr['angle']), Lt * pr.get('scale2', pr['scale']), True)]
    card = np.zeros((S, S, 3), np.float32)
    acc = np.zeros((S, S), np.float32)
    for (yy, ang, L, flip) in sorted(places, key=lambda q: -q[0]):              # the lowest pair first, the terminal leaflet on top
        M = cv2.getRotationMatrix2D((big / 2, big / 2), -ang, L * S / L_px)
        M[0, 2] += S / 2 - big / 2
        M[1, 2] += yy * S - big / 2
        src, srcm = flips if flip else (rgb_r, m_r)
        c_ = cv2.warpAffine(src, M, (S, S), flags=cv2.INTER_LINEAR)
        a_ = cv2.warpAffine(srcm, M, (S, S), flags=cv2.INTER_LINEAR)
        card = card * (1 - a_[:, :, None]) + c_ * a_[:, :, None]
        acc = acc * (1 - a_) + a_
    # the rachis and petiole, on top of the leaflets' bases: from the card's foot up to the terminal leaflet
    w0, w1 = cp.get('rachis_width', [0.014, 0.008])
    p = stalk_coverage(S, lambda t: (S / 2, (end + (rach_top - end) * t) * S, 0.5 * S * (w0 + (w1 - w0) * t)))
    dist = cv2.distanceTransform((p > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
    shade = 0.62 + 0.45 * np.sqrt(np.clip(dist / max(dist.max(), 1), 0, 1))
    pcol = pet_col[None, None, :] * shade[:, :, None]
    card = card * (1 - p[:, :, None]) + pcol * p[:, :, None]
    acc = np.maximum(acc, p)
    return card, acc


def push_out(rgb, mask, iters=64):
    """Fill every texel outside the mask with the colour of the nearest leaf texels (push-pull), so edges and mips
    carry leaf colour, never background."""
    m = mask.astype(np.float32)
    levels = [(rgb * m[:, :, None], m)]
    while min(levels[-1][1].shape) > 1:
        c, w = levels[-1]
        c = cv2.resize(c, (max(1, c.shape[1] // 2), max(1, c.shape[0] // 2)), interpolation=cv2.INTER_AREA) * 4
        w = cv2.resize(w, (max(1, w.shape[1] // 2), max(1, w.shape[0] // 2)), interpolation=cv2.INTER_AREA) * 4
        levels.append((c, w))
    col = levels[-1][0] / max(float(levels[-1][1].max()), 1e-6)
    for c, w in reversed(levels[:-1]):
        up = cv2.resize(col, (c.shape[1], c.shape[0]), interpolation=cv2.INTER_LINEAR)
        own = c / np.maximum(w, 1e-6)[:, :, None]
        col = np.where((w > 0.999)[:, :, None], own, up * (1 - np.clip(w, 0, 1)[:, :, None]) + own * np.clip(w, 0, 1)[:, :, None])
    return np.where(mask[:, :, None], rgb, col)


def main():
    rpath = sys.argv[1]
    preview = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    r = json.load(open(rpath, encoding='utf-8'))
    img = cv2.imread(fetch(r['source']), cv2.IMREAD_COLOR)
    if r.get('inpaint'):  # named blemishes the speck test misses (galls, larger debris, a hole): [x, y, radius] in photo
        # pixels; filled before the cut, so a blemish on the margin doesn't leave a notch in the outline
        spot = np.zeros(img.shape[:2], np.uint8)
        for x, y, rad in r['inpaint']:
            cv2.circle(spot, (int(x), int(y)), int(rad), 1, -1)
        img = cv2.inpaint(img, spot, 7, cv2.INPAINT_TELEA)
    mask = cut_out(img, r)
    if r.get('inner'):  # a hull traced along the margin: whatever lies more than `inner` photo pixels inside it is leaf (a pale midrib and
        # a shiny patch fail the colour test)
        deep = np.zeros(mask.shape, np.uint8)
        cv2.fillPoly(deep, [np.array(r['hull'], np.int32)], 1)
        mask = mask | (cv2.distanceTransform(deep, cv2.DIST_L2, 5) > float(r['inner']))
    for poly in r.get('fill', []):  # an insect's bite or a tear in the margin: the polygon's texels are leaf, so the
        # card keeps the whole outline (on a card repeated over a crown, one bite becomes every leaf's); `clone` below
        # gives them the leaf's own texture
        f = np.zeros(mask.shape, np.uint8)
        cv2.fillPoly(f, [np.array(poly, np.int32)], 1)
        mask = mask | f.astype(bool)
    for poly in r.get('erase', []):  # a tip curled over in shadow, debris or a hair stuck to the margin: the polygon's
        # texels are background
        e = np.zeros(mask.shape, np.uint8)
        cv2.fillPoly(e, [np.array(poly, np.int32)], 1)
        mask = mask & ~e.astype(bool)
    if r.get('smooth'):  # an entire (smooth-edged) leaf such as the olive's: the cut, blurred by `smooth` photo pixels
        # and taken at half, loses the notches and stair-steps a pale or soft margin leaves in it (and a fill polygon's
        # corners), while its straight runs stay in place. Never on a toothed leaf: it rounds the teeth off too
        mask = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), float(r['smooth'])) > 0.5
    fc = r.get('fan_copy')
    if fc:  # a needle tuft partly out of focus in its photo: only the pieces of the cut that reach the base (the in-focus
        # needles from the twig's end) are kept, and copies of them turned about the base (`angles`, degrees,
        # counter-clockwise as the photo is seen) fill the fan out. Needles radiate from the twig's end, so a turned copy
        # reads as more of the fan, where a mirrored half read as a V and the soft needles as ragged blobs
        bx, by = r['base']
        n, lab, st, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
        ys, xs = np.nonzero(mask)
        near = np.hypot(xs - bx, ys - by) <= fc.get('keep_near_base', 40)
        keep = np.isin(lab, [k for k in set(lab[ys[near], xs[near]].tolist()) if k])
        h, w = mask.shape
        out_img, out_mask = img.copy(), keep.copy()
        for a in fc.get('angles', []):
            M = cv2.getRotationMatrix2D((float(bx), float(by)), float(a), 1.0)
            rm = cv2.warpAffine(keep.astype(np.uint8), M, (w, h), flags=cv2.INTER_NEAREST).astype(bool)
            ri = cv2.warpAffine(img, M, (w, h), flags=cv2.INTER_LINEAR)
            add = rm & ~out_mask
            out_img[add] = ri[add]
            out_mask |= rm
        img, mask = out_img, out_mask
    cl = r.get('clean')
    if cl:  # debris and bird-lime specks: small pale, low-saturation spots far above the leaf's local brightness
        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
        v = hsv[:, :, 2]
        local = cv2.medianBlur(img, 21)
        lv = cv2.cvtColor(local, cv2.COLOR_BGR2HSV).astype(np.float32)[:, :, 2]
        spot = mask & (v > lv * cl.get('specks', 1.35)) & (hsv[:, :, 1] < lv * 0 + 110)
        if cl.get('dark'):  # ...and specks of soot: darker than this share of the leaf round them
            spot |= mask & (v < lv * cl['dark'])
        spot = cv2.dilate(spot.astype(np.uint8), np.ones((5, 5), np.uint8))
        n, lab, st, _ = cv2.connectedComponentsWithStats(spot)
        keep = np.zeros_like(spot)
        for k in range(1, n):
            if st[k, cv2.CC_STAT_AREA] <= cl.get('max_area', 900):
                keep[lab == k] = 1
        img = cv2.inpaint(img, keep, 5, cv2.INPAINT_TELEA)
    if r.get('clone'):  # sun glare or a blemish too large to inpaint (a smooth fill reads as a grey smear on the
        # blade): [x, y, radius, dx, dy] paints the disc at (x, y) with the leaf's own texture from (x + dx, y + dy),
        # feathered over its outer third, on leaf texels only, so the outline stays the cut's. Where the source would
        # fall outside the photo, the disc is left as it is
        img = img.astype(np.float32)
        h, w = mask.shape
        for x, y, rad, dx, dy in r['clone']:
            x0, x1 = max(x - rad, 0, -dx), min(x + rad + 1, w, w - dx)
            y0, y1 = max(y - rad, 0, -dy), min(y + rad + 1, h, h - dy)
            if x1 <= x0 or y1 <= y0:
                continue
            yy, xx = np.mgrid[y0:y1, x0:x1]
            wgt = np.clip((rad - np.hypot(xx - x, yy - y)) / (rad / 3), 0, 1) * mask[y0:y1, x0:x1]
            src = img[y0 + dy:y1 + dy, x0 + dx:x1 + dx]
            img[y0:y1, x0:x1] = img[y0:y1, x0:x1] * (1 - wgt[:, :, None]) + src * wgt[:, :, None]
        img = img.clip(0, 255).astype(np.uint8)
    if r.get('rim'):  # the outermost `rim` photo pixels of the leaf take the colour of the leaf just inside them: a
        # margin curled under in shadow, or a fringe of background caught in the cut, would otherwise draw a dark line
        # round every leaf on the card. The outline itself stays the cut's
        k = int(r['rim'])
        inner = cv2.erode(mask.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * k + 1, 2 * k + 1)))
        inner = inner.astype(bool)
        ys, xs = np.nonzero(mask)
        y0, y1, x0, x1 = max(ys.min() - 2, 0), ys.max() + 3, max(xs.min() - 2, 0), xs.max() + 3
        sub = push_out(img[y0:y1, x0:x1].astype(np.float32), inner[y0:y1, x0:x1])
        band = (mask & ~inner)[y0:y1, x0:x1]
        img[y0:y1, x0:x1][band] = sub[band].clip(0, 255).astype(np.uint8)
    rgb = srgb_to_lin(img[:, :, ::-1].astype(np.float32) / 255)
    ys, xs = np.nonzero(mask)
    size = max(xs.max() - xs.min(), ys.max() - ys.min())
    L = r.get('light', {})
    rgb = flatten_light(rgb, mask, L.get('sigma', 0.06) * size, L.get('strength', 0.75), L.get('chroma', 0.0))
    G = r['grade']
    rgb = grade(rgb, mask, r['tint'], G['lum'], G.get('hue', 88), G.get('hue_pull', 0.0), G.get('sat', 1.0))
    # sample the petiole colour from the photo (before any rotation): mean over the recipe's petiole points
    pc = r.get('petiole', {})
    pet_cols = [rgb[int(y), int(x)] for x, y in pc.get('sample', [])] or [rgb[mask].mean(0) * 0.8]
    pet_col = np.mean(pet_cols, 0) * pc.get('gain', 1.0)   # gain < 1 for a pale petiole graded up with a dark leaf
    # ---- layout: base -> tip upright, blade filling the card ------------------------------------------------------
    bx, by = r['base']; tx, ty = r['tip']
    ang = math.degrees(math.atan2(ty - by, tx - bx))  # image coords: y down
    rot = ang + 90  # rotate so (tip - base) points to -y (up)
    M = cv2.getRotationMatrix2D((bx, by), rot, 1.0)
    H, W = img.shape[:2]
    big = max(H, W) * 2
    M[0, 2] += big / 2 - bx; M[1, 2] += big / 2 - by
    rgb_r = cv2.warpAffine(rgb, M, (big, big), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    m_r = cv2.warpAffine(mask.astype(np.float32), M, (big, big), flags=cv2.INTER_LINEAR) > 0.5
    ys, xs = np.nonzero(m_r)
    c = r.get('card', {})
    S = int(c.get('size', 1024))
    if r.get('compound'):                 # a pinnate leaf composed from this one leaflet
        card, alpha = compose_compound(rgb_r, m_r, big, r['compound'], S, pet_col)
        return finish(r, card, alpha, S, preview)
    top = c.get('top', 0.025)             # the highest lobe tip, fraction of the card height
    bottom = c.get('blade_bottom', 0.9)   # the lowest point of the blade (basal lobes), room left for the petiole
    side = c.get('side', 0.03)            # margin each side
    cx = big / 2                          # the base sits at the centre of the rotated canvas
    up, down = big / 2 - ys.min(), ys.max() - big / 2
    scale = min((bottom - top) * S / (up + down), (0.5 - side) * S / max(cx - xs.min(), xs.max() - cx))
    base_y = top + up * scale / S         # where the base (the vein junction) lands
    A = np.array([[scale, 0, S / 2 - cx * scale], [0, scale, base_y * S - (big / 2) * scale]], np.float32)
    card = cv2.warpAffine(rgb_r, A, (S, S), flags=cv2.INTER_AREA)
    alpha = cv2.warpAffine(m_r.astype(np.float32), A, (S, S), flags=cv2.INTER_AREA)
    # ---- the petiole: from the base down through the basal sinus to the card's foot --------------------------------
    end = c.get('petiole_end', 0.975)
    pw0, pw1 = pc.get('width', [0.016, 0.011])
    curve = pc.get('curve', 0.012)
    p = stalk_coverage(S, lambda t: (S / 2 + curve * S * math.sin(math.pi * t), (base_y + (end - base_y) * t) * S,
                                     0.5 * S * (pw0 + (pw1 - pw0) * t)))
    # shade the stalk round: lighter down its middle, darker at its sides
    dist = cv2.distanceTransform((p > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
    rim = np.clip(dist / max(dist.max(), 1), 0, 1)
    shade = 0.62 + 0.45 * np.sqrt(rim)
    pcol = pet_col[None, None, :] * shade[:, :, None]
    under = alpha < 0.5
    card = np.where((p > 0.01)[:, :, None] & under[:, :, None], pcol, card)
    alpha = np.maximum(alpha, np.where(under, p, 0))
    finish(r, card, alpha, S, preview)


def finish(r, card, alpha, S, preview):
    """Fill the transparent texels from the leaf, write the card, report its coverage and effective albedo."""
    leaf = alpha > 0.5
    card = push_out(card, leaf)
    out = np.dstack([lin_to_srgb(card), np.clip(alpha, 0, 1)])
    dst = os.path.join(ROOT, 'assets', 'leaves', r['name'] + '_albedo.png')
    if os.path.exists(os.path.join(ROOT, 'assets', 'leaves', 'parts', os.path.basename(dst))):  # (a leaf no plant wears by itself: it only serves to make others)
        dst = os.path.join(ROOT, 'assets', 'leaves', 'parts', os.path.basename(dst))
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA').save(dst)
    t = int(r['tint'], 16)
    tint = srgb_to_lin(np.array([(t >> 16) & 255, (t >> 8) & 255, t & 255], np.float32) / 255)
    eff = (srgb_to_lin(out[:, :, :3])[leaf] * tint).mean(0)
    print(f"leaf card -> {os.path.relpath(dst, ROOT)}  ({S}x{S}, coverage {leaf.mean():.3f}, "
          f"effective albedo luminance {float(eff @ np.array([0.2126, 0.7152, 0.0722])):.3f})")
    if preview:
        mag = np.zeros_like(out[:, :, :3]); mag[:] = (1, 0, 1)
        pv = out[:, :, :3] * out[:, :, 3:] + mag * (1 - out[:, :, 3:])
        Image.fromarray((pv * 255).astype(np.uint8)).save(preview)


if __name__ == '__main__':
    main()
