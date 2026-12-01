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
   refines the outline with the neighbours held as definite background.
2. Light: broad shading is divided out inside the leaf (a blur that only sees the leaf), so sun gradients and soft
   shadows go while the veins stay. With `clean`, small pale debris specks are inpainted first.
3. Colour: the leaf's mean linear albedo, times the species' tint, is brought to the recipe's target luminance and
   hue, so it sits in the library's range (the other broadleaves' effective leaf albedo runs 0.07-0.22).
4. Layout: rotated so base -> tip points up, scaled to fill the card, the petiole drawn from the base down through the
   basal sinus to the card's foot in colours sampled from the photo's own petiole.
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
        req = urllib.request.Request(src['url'], headers={'User-Agent': 'SeedThree-texture/1.0'})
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
    # the leaf is one piece: keep the component holding the base, fill pin-holes
    n, lab = cv2.connectedComponents(out.astype(np.uint8))
    bx, by = r['base']
    keep = lab[int(by), int(bx)]
    if keep == 0:  # the base sits in the sinus' edge: take the largest component
        keep = 1 + int(np.argmax([(lab == k).sum() for k in range(1, n)]))
    out = lab == keep
    filled = out.astype(np.uint8).copy()
    ff = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(filled, ff, (0, 0), 2)
    out = out | (filled == 0)
    return out


def flatten_light(rgb_lin, mask, sigma, strength):
    lum = rgb_lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    m = mask.astype(np.float32)
    num = cv2.GaussianBlur(lum * m, (0, 0), sigma)
    den = cv2.GaussianBlur(m, (0, 0), sigma)
    broad = num / np.maximum(den, 1e-4)
    mean = (lum * m).sum() / m.sum()
    gain = (mean / np.maximum(broad, 1e-4)) ** strength
    return rgb_lin * gain[:, :, None]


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
    cl = r.get('clean')
    if cl:  # debris and bird-lime specks: small pale, low-saturation spots far above the leaf's local brightness
        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
        v = hsv[:, :, 2]
        local = cv2.medianBlur(img, 21)
        lv = cv2.cvtColor(local, cv2.COLOR_BGR2HSV).astype(np.float32)[:, :, 2]
        spot = mask & (v > lv * cl.get('specks', 1.35)) & (hsv[:, :, 1] < lv * 0 + 110)
        spot = cv2.dilate(spot.astype(np.uint8), np.ones((5, 5), np.uint8))
        n, lab, st, _ = cv2.connectedComponentsWithStats(spot)
        keep = np.zeros_like(spot)
        for k in range(1, n):
            if st[k, cv2.CC_STAT_AREA] <= cl.get('max_area', 900):
                keep[lab == k] = 1
        img = cv2.inpaint(img, keep, 5, cv2.INPAINT_TELEA)
    rgb = srgb_to_lin(img[:, :, ::-1].astype(np.float32) / 255)
    ys, xs = np.nonzero(mask)
    size = max(xs.max() - xs.min(), ys.max() - ys.min())
    L = r.get('light', {})
    rgb = flatten_light(rgb, mask, L.get('sigma', 0.06) * size, L.get('strength', 0.75))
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
    p = np.zeros((S, S), np.float32); pcol = np.zeros((S, S, 3), np.float32)
    steps = 400
    for i in range(steps + 1):
        t = i / steps
        y = (base_y + (end - base_y) * t) * S
        x = S / 2 + curve * S * math.sin(math.pi * t)
        rad = 0.5 * S * (pw0 + (pw1 - pw0) * t)
        cv2.circle(p, (int(round(x)), int(round(y))), max(1, int(round(rad))), 1.0, -1, lineType=cv2.LINE_AA)
    # shade the stalk round: lighter down its middle, darker at its sides
    dist = cv2.distanceTransform((p > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
    rim = np.clip(dist / max(dist.max(), 1), 0, 1)
    shade = 0.62 + 0.45 * np.sqrt(rim)
    pcol = pet_col[None, None, :] * shade[:, :, None]
    under = alpha < 0.5
    card = np.where((p > 0.01)[:, :, None] & under[:, :, None], pcol, card)
    alpha = np.maximum(alpha, np.where(under, p, 0))
    leaf = alpha > 0.5
    card = push_out(card, leaf)
    out = np.dstack([lin_to_srgb(card), np.clip(alpha, 0, 1)])
    dst = os.path.join(ROOT, 'assets', 'leaves', r['name'] + '_albedo.png')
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
