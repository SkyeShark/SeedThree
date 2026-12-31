"""The skins of a mushroom, cut from photographs: its cap from straight above, its underside from straight below, its stalk, its veil, its warts, the sawn wood it grows on.

    python scripts/texture/mushroom_skins.py scripts/texture/recipes/<name>.json [--look sheet.jpg]

src/core/mushrooms.js draws a mushroom in the round, at any age; what it wears are the pictures made here. Out come, in assets/leaves/:

    <name>_albedo.png, _normal.png, _orm.png (red: how much sky it sees, green: roughness, blue: how much light passes)

and, printed and written into the recipe as "cells", each skin's rectangle. None has an outline: the shapes cut it.

The recipe: "name", "species", "sheet": [width, height] in texels, "photos" as in petals.py, and "pieces", each with its "part", "of" (which kind of it), "slot": [x, y, w, h] in the sheet, "mm": its size in life, and

  photo           the photograph's id; or a list of them, one for each of ellipses, so that every cap has its own
  a disc
    ellipse       [x, y, rx, ry, turn]: the cap's margin in the photograph: its middle, its half axes (pixels), how far the first of them is turned (degrees)
    outline       or, for one that is far from round, points along its margin ([[x, y], ...], the way round) and `apex`, its middle: the picture is drawn out to a full disc
    apex          [x, y]: where the middle of the cap is, if it was not taken from straight above
    seen          how far the skin has turned at that margin (degrees; 90: half a ball seen from above). The picture is laid out along the skin, so what the photograph shows drawn together at the margin gets its room
    dome          for a cap photographed from the side and from above: from how high (degrees above the level). "ellipse" is then [x, y, radius, height, turn]: the middle of the level its margin lies in, how wide and
                  how high the cap is; its near side ("near": this share of the half that is seen, 0.78) is laid on all round, there and back again; "over": true: what is seen of its far side, over its top, goes where it belongs; "turned": true: its
                  far half is the near one turned round instead (nothing to be seen of a mirror)
    sector        [from, to]: only this part of it is used (degrees, from right over down), there and back again all round: an underside whose other half is behind the stalk
    from          the share of the radius that a stalk covers: what lies within goes on with the tone it has there
    rim           beyond this share of the radius the margin's tone goes on outward (0.97)
  a fan           a bracket seen from above, laid out as half a disc: every ring of its growth lies as far out as it grew
    centre        [x, y]: the middle that its rings run round: where it is fixed, or behind it
    outline       [[x, y], ...]: the margin it grows at, from one side to the other, without the sides where it was cut or ran into a neighbour; from: the share of the way out where the picture begins
  a scan          the sawn end of a trunk, with the relief that was measured: a zip of colour, normal, roughness and opacity
    scan          its id among the photos; its outline is brought to a circle, bark and all
  a strip         a stalk or what else goes round
    a, b          its two edges in the photograph, from its foot up; it is taken for a round body seen from the side and laid out flat
    gutter        so many texels round it go on in the tone of its edge, and the rectangle that is printed lies inside them: for thin walls (gills), which a picture is read beyond the edge of where they are seen edge-on
    half          true: `a` is the line down its middle, for a hand or a leaf hides the other side: a quarter of the way round, not half
  a patch
    box           [x0, y0, x1, y1] in the photograph
  what is not skin
    odd           how far a texel is from the skin round it before it counts as something else: a wart, a needle, a glare (CIE Lab); it is filled from the skin beside it
    keep          { a: [from, to], b: ..., L: ... }: only what lies in these ranges counts as skin (CIE Lab), the rest is filled
    holes         [[x, y, r], ...]: round places in the photograph that are not skin whatever their colour is: a straw lies there, a piece is missing; filled in the same way
    grow          how far round it the filling reaches (texels)
    beside        true: the grain of what is filled may also come from beside it, not only from farther round (a hole in the very middle)
  its light
    even          how much of the photograph's broad light and shade goes (0..1; what goes from the middle outward, the same all round, is the skin's own)
    colours       [[how far out or how far up (0..1), [r, g, b]], ...]: the colours it has in even light, measured on other photographs of the species (sRGB); or
    colour        its mean colour
    deepen        how strongly light and dark stand apart in it (1: as they are)
    plain         how much of its pattern is taken as light and dark alone (1: all of it), where a photograph has next to no blue and what is left of it is noise
  its relief      in millimetres
    gills         { mm, wide, share }: dark lines between them, found as lines: how deep they are drawn, how wide (mm)
    fibres        the same for the threads of a stalk (light lines)
    lumps         { mm, wide, share }: light knobs with dark between them, found as shapes: how high they are, how wide (mm), how much of the skin they cover; `dark`: true for pits instead
    flesh         { mm, L: [from, to] }: the white flesh between the plates of a skin that has split: known by its colour (CIE Lab lightness in the photograph: skin below the first, flesh above the second), it lies so much deeper
    grain         { mm, wide }: a fine unevenness
    strands       { mm, wide, long }: the same, drawn out along a stalk
    furrows       { n, from, mm }: grooves round the margin of a cap, from this share of the way out
  rough, through  roughness; how much light passes: a number, or [in the middle, at the margin]
  patchy          how much its gloss differs from place to place
  a mixture
    mix           { inner, outer, at, soft, ragged }: no photograph, but two of the discs above (by `of`): the one within this share of the radius, the other outside it: a middle that has aged before its margin

Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import json, os, sys, zipfile
import cv2
import numpy as np
from PIL import Image, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from petals import blur, curve, fetch, lin, lines, noise, smooth, srgb
from compose_shoots import LEAVES
from palette import save

SS = 2                                              # drawn at twice the size and averaged down
SEEN = {}
back = lambda t: 1 - np.abs(1 - np.asarray(t, float) % 2)   # there and back again


def photo(src):
    if src['id'] not in SEEN: SEEN[src['id']] = (lin(np.asarray(ImageOps.exif_transpose(Image.open(fetch(src))).convert('RGB'), np.float32) / 255) * np.float32(src.get('balance', [1, 1, 1]))).astype(np.float32)
    return SEEN[src['id']]


def look(im, at):
    """The photograph at these places (…, x and y), averaged where several of its pixels fall on one texel."""
    step = max(float(np.median(np.linalg.norm(np.diff(at, axis=1), axis=-1))), 1e-3); x0, y0 = np.maximum(np.floor(at.reshape(-1, 2).min(0)).astype(int) - 14, 0); x1, y1 = np.ceil(at.reshape(-1, 2).max(0)).astype(int) + 14; piece = im[y0:y1, x0:x1]
    if step > 1.2: piece = cv2.GaussianBlur(piece, (0, 0), 0.45 * step)
    return np.clip(cv2.remap(piece, (at[..., 0] - x0).astype(np.float32), (at[..., 1] - y0).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT), 2e-4, 4), step


def lab(col):
    return cv2.cvtColor(np.clip(srgb(col), 0, 1).astype(np.float32), cv2.COLOR_RGB2Lab)


def fill(lg, good, others):
    """What is not skin: the broad tone of the skin beside it, near first, and the fine grain of the same skin elsewhere (`others`: how to look there)."""
    out, have = lg.copy(), good.copy()
    for s in (2, 5, 12, 30, 80, 200):
        w = blur(good.astype(np.float64), s, s); c = blur(lg.astype(np.float64) * good[..., None], s, s) / np.maximum(w, 1e-9)[..., None]; take = ~have & (w > 0.12); out[take] = c[take]; have |= take
    out[~have] = lg[good].mean(0); soft = blur(out.astype(np.float32), 5, 5); fine, done = (lg - soft) * good[..., None], good.copy()
    for turn in others:
        f, g = turn(fine), turn(good.astype(np.float32)) > 0.98; take = ~done & g; out[take] = soft[take] + f[take]; done |= take
    edge = np.clip(blur(good.astype(np.float32), 1.5, 1.5) * 2 - 1, 0, 1)[..., None]
    return np.where(good[..., None], lg * edge + (soft + (lg - soft) * 0.6) * (1 - edge), out).astype(np.float32)


def skin(r, col, own, wide, others, at=None):
    """Colour of a skin in even light. own(field): the part of a broad tone that belongs to the skin itself; wide: how broad the light on it is (texels); at: where in the photograph each texel lies."""
    lg = np.log(col); L = lab(cv2.GaussianBlur(col, (0, 0), 0.8 * SS)); good = np.ones(L.shape[:2], bool)
    for x, y, reach in r.get('holes', []): good &= np.hypot(at[..., 0] - x, at[..., 1] - y) > reach
    for k, i in (('L', 0), ('a', 1), ('b', 2)):
        if k in r.get('keep', {}): lo, hi = r['keep'][k]; good &= (L[..., i] >= lo) & (L[..., i] <= hi)
    if 'odd' in r:
        for _ in range(3): round_ = blur(L, wide * 0.4, wide * 0.4, np.maximum(good, 1e-6)); good &= np.linalg.norm((L - round_) * [0.7, 1, 1], axis=-1) < r['odd']
    if not good.all():
        g = int(r.get('grow', 3) * SS); good = cv2.erode(good.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * g + 1, 2 * g + 1))) > 0; print(f"      {100 * (1 - good.mean()):.0f} % of it is not skin and is filled"); lg = fill(lg, good, others)
    broad = blur(lg, wide, wide); lg = lg - r.get('even', 0.8) * (broad - own(broad)); return lg


def knobs(tone, wide, share, dark):
    """Round lumps that lie close together (or the pits between ridges): where the tone stands out at that width, each a dome from its outline to its middle. 0..1."""
    t = -tone if dark else tone; d = cv2.GaussianBlur(t, (0, 0), wide * 0.2) - blur(t, wide * 0.75, wide * 0.75); on = (d > np.quantile(d, 1 - share)).astype(np.uint8); on = cv2.morphologyEx(on, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    e = np.clip(cv2.distanceTransform(on, cv2.DIST_L2, 5) / (wide * 0.4), 0, 1); return cv2.GaussianBlur(np.sqrt(1 - (1 - e) ** 2).astype(np.float32), (0, 0), max(wide * 0.07, 0.6))


def finish(r, lg, far, own, mm, seed, W, H, w, h):
    """Colours, relief, gloss. far: how far out (or up) each texel lies, 0..1."""
    rng = np.random.default_rng(seed); px = W / mm[0]; bare = smooth(*r['flesh']['L'], lab(cv2.GaussianBlur(np.exp(lg).astype(np.float32), (0, 0), 0.8 * SS))[..., 0]) if 'flesh' in r else None
    if 'colours' in r:
        want = np.log(np.maximum(lin(np.array([c for _, c in r['colours']], float) / 255), 2e-4)); at = [a for a, _ in r['colours']]; lg = lg - own(lg) + np.stack([np.interp(far, at, want[:, k]) for k in range(3)], -1)
    if 'plain' in r: soft = own(lg); lg = soft + (lg - soft) * (1 - r['plain']) + (lg - soft)[..., :2].mean(-1, keepdims=True) * r['plain']
    if r.get('deepen', 1) != 1: soft = own(lg); lg = soft + (lg - soft) * r['deepen']
    col = np.exp(lg)
    if 'colour' in r: col *= lin(np.array(r['colour'], float) / 255) / col[far <= 1].mean(0)
    tone = lg.mean(-1).astype(np.float32); tone = tone - blur(tone, W * 0.03, W * 0.03); height, shut = np.zeros((H, W), np.float32), np.zeros((H, W), np.float32)
    for key, dark in (('gills', True), ('fibres', False)):
        q = r.get(key)
        if q: v = lines(tone, max(1.0, q['wide'] * px * 0.4), q.get('share', 0.2), dark); height += (-1 if dark else 1) * q['mm'] * v; shut = np.maximum(shut, v if dark else 0)
    if 'strands' in r: g = r['strands']; height += g['mm'] * noise(rng, H, W, g['wide'] * px * 0.4, g['long'] * px * 0.4)
    for q in r['lumps'] if isinstance(r.get('lumps'), list) else [r['lumps']] if 'lumps' in r else []:
        v = knobs(tone, max(3.0, q['wide'] * px), q.get('share', 0.55), q.get('dark', False)); height += (-1 if q.get('dark') else 1) * q['mm'] * v; shut = np.maximum(shut, 0.8 * (v if q.get('dark') else 1 - v))
    if bare is not None: height -= r['flesh']['mm'] * blur(bare.astype(np.float32), 0.25 * px, 0.25 * px)
    if 'grain' in r: g = r['grain']; height += g['mm'] * noise(rng, H, W, g['wide'] * px * 0.5, g['wide'] * px * 0.5)
    if 'furrows' in r:
        q = r['furrows']; y, x = np.mgrid[0:H, 0:W]; a = np.arctan2(y - H / 2, x - W / 2) + 0.05 * noise(rng, H, W, W * 0.05, W * 0.05); height -= q['mm'] * smooth(q['from'], 1, far) * (0.5 + 0.5 * np.cos(a * q['n'])) ** 2
    grade = lambda v: (v[0] + (v[1] - v[0]) * smooth(0.2, 1, far)) if isinstance(v, list) else np.full((H, W), v, np.float32)
    down = lambda a: cv2.resize(a.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA); H1 = down(height); dy, dx = np.gradient(H1); n = np.stack([-dx * w / mm[0], dy * h / mm[1], np.ones_like(dx)], -1)
    return down(col), n / np.linalg.norm(n, axis=-1, keepdims=True), down(1 - 0.45 * shut), down(np.clip(grade(r.get('rough', 0.6)) + 0.03 * noise(rng, H, W, W * 0.02, W * 0.02) + r.get('patchy', 0) * noise(rng, H, W, W * 0.07, W * 0.07), 0.04, 1)), down(grade(r.get('through', 0.0)))


def disc(r, src, w, h, seed):
    W, H = w * SS, h * SS; x, y = np.meshgrid((np.arange(W) + 0.5) / W * 2 - 1, (np.arange(H) + 0.5) / H * 2 - 1); far, a = np.minimum(np.hypot(x, y) / 0.992, 1), np.arctan2(y, x)
    if 'outline' in r: # (so far from the middle on every side)
        cx, cy = r['apex']; q = np.array(r['outline'], float) - [cx, cy]; g = np.unwrap(np.arctan2(q[:, 1], q[:, 0])); q = q[::-1] if g[-1] < g[0] else q; g = np.arctan2(q[:, 1], q[:, 0]); k = np.argsort(g); g, l = g[k], np.hypot(*q[k].T); t = np.linspace(-np.pi, np.pi, 721)
        l = cv2.GaussianBlur(np.interp(np.concatenate([t[:-1]] * 3) + np.repeat([-2 * np.pi, 0, 2 * np.pi], 720), np.concatenate([g - 2 * np.pi, g, g + 2 * np.pi]), np.concatenate([l] * 3))[None].astype(np.float32), (0, 0), 4)[0][720:1441]; reach = np.interp(a, t, l); r = {**r, 'ellipse': [cx, cy, 1, 1]}
    cx, cy, rx, ry, turn = [*r['ellipse'], 0][:5]; seen = np.radians(r.get('seen', 1)); out = np.sin(np.maximum(far, r.get('from', 0)) * seen) / np.sin(seen); g = a
    if 'outline' in r: rx = ry = reach
    if 'sector' in r: g0, g1 = np.radians(r['sector']); many = max(1, round(np.pi / (g1 - g0))); g = g0 + back((a / (2 * np.pi) + 0.5) * 2 * many) * (g1 - g0) - np.radians(turn)
    ex, ey = rx * out * np.cos(g), ry * out * np.sin(g); c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn)); ax, ay = [cx, cy] if 'outline' in r else r.get('apex', [cx, cy]); k = 1 - out ** 2
    if 'dome' in r:
        def seen_from(a): t, up = np.maximum(far, r.get('from', 0)) * seen, np.radians(r['dome']); seen_over = smooth(0.2 * up, 0.7 * up, t) if r.get('over') else 1; near = np.pi / 2 + (np.arccos(np.cos(a)) - np.pi / 2) * (1 + (r.get('near', 0.78) - 1) * seen_over); far_side = np.where(np.sin(a) < 0, 2 * seen_over - 1, 1); return rx * np.sin(t) * np.cos(near), rx * np.sin(t) * np.sin(near) * far_side * np.sin(up) - ry * np.cos(t) * np.cos(up), 0
        ex, ey, k = seen_from(a)
    put = lambda ex, ey, k: np.stack([cx + c * ex - s * ey + (ax - cx) * k, cy + s * ex + c * ey + (ay - cy) * k], -1); at = put(ex, ey, k); col, step = look(photo(src), at)
    if r.get('turned'): # (the far half: the near one once more, turned round, with a ragged border)
        two = put(*seen_from(a + np.pi)); far_half = smooth(-0.05, 0.05, -np.sin(a) + 0.13 * noise(np.random.default_rng(seed + 5), H, W, W * 0.03, W * 0.03)) * smooth(0.12, 0.3, far); col = np.exp(np.log(col) * (1 - far_half[..., None]) + np.log(look(photo(src), two)[0]) * far_half[..., None]).astype(np.float32); at = np.where(far_half[..., None] > 0.5, two, at)
    bins = np.linspace(0, 1, 65); which = np.clip(np.digitize(far, bins) - 1, 0, 63)
    def own(f): # the same all round: what goes from the middle outward
        m = np.bincount(which.ravel(), minlength=64); p = np.stack([np.bincount(which.ravel(), weights=f[..., k].ravel(), minlength=64) / np.maximum(m, 1) for k in range(3)], -1); p = cv2.GaussianBlur(p.astype(np.float32), (1, 0), sigmaX=0.01, sigmaY=2.0, borderType=cv2.BORDER_REPLICATE); return np.stack([np.interp(far, (bins[:-1] + bins[1:]) / 2, p[:, k]) for k in range(3)], -1).astype(np.float32)
    others = [(lambda deg: lambda f: cv2.warpAffine(f.astype(np.float32), cv2.getRotationMatrix2D((W / 2, H / 2), deg, 1), (W, H), flags=cv2.INTER_LINEAR))(d) for d in (17, -23, 41, -58, 77, 104, -131, 163)]
    if r.get('beside'): others += [(lambda x, y: lambda f: cv2.warpAffine(f.astype(np.float32), np.float32([[1, 0, x * W], [0, 1, y * H]]), (W, H), flags=cv2.INTER_LINEAR))(*d) for d in ((0.3, 0.04), (-0.29, -0.05), (0.03, 0.31), (-0.04, -0.3))]
    lg = skin(r, col, own, W * 0.12, others, at); print(f"  {r['part']:6} {r.get('of', 'all'):8} {1 / step * SS:4.1f} pixels of the photograph a texel"); return outward(finish(r, lg, far, own, r['mm'], seed, W, H, w, h), w, h, r.get('rim', 0.97))


def outward(maps, w, h, rim):
    """What lies outside the margin of a disc: the tone of the margin, carried out, so that no far copy of the picture takes in what stood behind the mushroom."""
    x, y = np.meshgrid((np.arange(w) + 0.5) / w * 2 - 1, (np.arange(h) + 0.5) / h * 2 - 1); d = np.maximum(np.hypot(x, y), 1e-6); k = np.where(d > rim, rim / d, 1); mx, my = ((x * k + 1) * w / 2 - 0.5).astype(np.float32), ((y * k + 1) * h / 2 - 0.5).astype(np.float32)
    return [cv2.remap(m.astype(np.float32), mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) for m in maps]


def carried(maps, w, h, rim=0.95, end=0.98):
    """The same for a bracket, half a disc: beyond its margin the tone it has there, a middle one of so many degrees round about, so that no crumb of what stood behind it becomes a dark ray."""
    x, y = np.meshgrid((np.arange(w) + 0.5) / w * 2 - 1, 1 - (np.arange(h) + 0.5) / h); d, e = np.hypot(x, y), np.arctan2(x, y) / np.pi + 0.5; q = (np.arange(720) + 0.5) / 720; t = smooth(rim, end, d); near = np.pad(np.arange(720), 40, 'edge')[np.arange(720)[:, None] + np.arange(81)]
    mx, my = ((np.sin((q - 0.5) * np.pi) * rim + 1) * w / 2 - 0.5).astype(np.float32)[None], ((1 - np.cos((q - 0.5) * np.pi) * rim) * h - 0.5).astype(np.float32)[None]; out = []
    for m in maps: m = m.astype(np.float32); ring = np.median(cv2.remap(m, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).reshape(720, -1)[near], 1); far = np.stack([np.interp(e, q, ring[:, k]) for k in range(ring.shape[1])], -1).reshape(m.shape); s = t[..., None] if m.ndim == 3 else t; out.append((m * (1 - s) + far * s).astype(np.float32))
    return out


def edged(m, g):
    """A strip with so many texels round it in the tone of its own edges."""
    k = max(2, m.shape[1] // 4); side = lambda a: np.repeat(cv2.GaussianBlur(a.mean(1).astype(np.float32).reshape(len(a), -1), (1, 0), sigmaX=0.01, sigmaY=2.0).reshape(len(a), 1, *a.shape[2:]), g, 1)
    m = np.concatenate([side(m[:, :k]), m, side(m[:, -k:])], 1); return np.concatenate([np.repeat(m[:3].mean(0, keepdims=True), g, 0), m, np.repeat(m[-3:].mean(0, keepdims=True), g, 0)])


def strip(r, src, w, h, seed):
    if r.get('gutter', 0): g = r['gutter']; return [edged(m, g) for m in strip({**r, 'gutter': 0}, src, w - 2 * g, h - 2 * g, seed)]
    W, H = w * SS, h * SS; a, b = curve(r['a']), curve(r['b']); u, v = np.meshgrid((np.arange(W) + 0.5) / W, 1 - (np.arange(H) + 0.5) / H); round_ = np.radians(r.get('round', 72)); k = 1 - 2 * r.get('inset', 0.04); e = np.sin(u * round_) / np.sin(round_) * k if r.get('half') else 0.5 + 0.5 * np.sin((2 * u - 1) * round_) / np.sin(round_) * k
    at = lambda line: np.stack([np.interp(v, np.linspace(0, 1, len(line)), line[:, k]) for k in (0, 1)], -1); where = at(a) * (1 - e[..., None]) + at(b) * e[..., None]; col, step = look(photo(src), where)
    def own(f): p = cv2.GaussianBlur(f.mean(1).astype(np.float32), (1, 0), sigmaX=0.01, sigmaY=H * 0.02, borderType=cv2.BORDER_REPLICATE); return np.repeat(p[:, None], W, 1)
    others = [(lambda d: lambda f: np.roll(f, (int(d * H), int(d * W * 0.7)), (0, 1)))(d) for d in (0.11, -0.13, 0.27, -0.31, 0.46)]
    lg = skin(r, col, own, W * 0.3, others, where); print(f"  {r['part']:6} {r.get('of', 'all'):8} {1 / step * SS:4.1f} pixels of the photograph a texel"); return finish(r, lg, v, own, r['mm'], seed, W, H, w, h)


def fan(r, src, w, h, seed):
    W, H = w * SS, h * SS; x, y = np.meshgrid((np.arange(W) + 0.5) / W * 2 - 1, 1 - (np.arange(H) + 0.5) / H); far = np.minimum(np.hypot(x, y) / 0.985, 1); e = np.arctan2(x, y) / np.pi + 0.5; line = curve(r['outline']); c = np.float64(r['centre']); inner = r.get('from', 0)
    way = np.unwrap(np.arctan2(line[:, 1] - c[1], line[:, 0] - c[0])); way = (way - way[0]) / (way[-1] - way[0]); way = np.maximum.accumulate(way); margin = np.stack([np.interp(e, way, line[:, k]) for k in (0, 1)], -1); out = (inner + (1 - inner) * far)[..., None]; where = c + (margin - c) * out; col, step = look(photo(src), where); bins = np.linspace(0, 1, 97); which = np.clip(np.digitize(far, bins) - 1, 0, 95)
    def own(f): # its rings
        m = np.bincount(which.ravel(), minlength=96); p = np.stack([np.bincount(which.ravel(), weights=f[..., k].ravel(), minlength=96) / np.maximum(m, 1) for k in range(3)], -1); p = cv2.GaussianBlur(p.astype(np.float32), (1, 0), sigmaX=0.01, sigmaY=1.0, borderType=cv2.BORDER_REPLICATE); return np.stack([np.interp(far, (bins[:-1] + bins[1:]) / 2, p[:, k]) for k in range(3)], -1).astype(np.float32)
    lg = skin(r, col, own, W * 0.12, [lambda f: f[:, ::-1]] + [(lambda d: lambda f: np.roll(f, int(d * W), 1))(d) for d in (0.06, -0.08, 0.13)], where); print(f"  {r['part']:6} {r.get('of', 'all'):8} {1 / step * SS:4.1f} pixels of the photograph a texel"); return carried(finish(r, lg, far, own, r['mm'], seed, W, H, w, h), w, h)


def scan(r, src, w, h, seed):
    z = zipfile.ZipFile(fetch(src)); read = lambda what: np.asarray(Image.open(z.open(next(n for n in z.namelist() if what in n and n.lower().endswith(('.jpg', '.png'))))).convert('RGB'), np.float32) / 255
    col, normal, rough, mask = lin(read('_Color')).astype(np.float32), read('_NormalGL') * 2 - 1, read('_Roughness')[..., 0], (read('_Opacity')[..., 0] > 0.5).astype(np.uint8); n, lab_, stat, mid = cv2.connectedComponentsWithStats(mask); k = 1 + int(stat[1:, 4].argmax()); there = lab_ == k; cx, cy = mid[k]
    yy, xx = np.nonzero(there); a, d = np.arctan2(yy - cy, xx - cx), np.hypot(xx - cx, yy - cy); bins = 180; reach = np.zeros(bins); np.maximum.at(reach, ((a / (2 * np.pi) + 0.5) * bins).astype(int) % bins, d); reach = np.convolve(np.concatenate([reach[-6:], reach, reach[:6]]), np.ones(7) / 7, 'same')[6:-6] * r.get('within', 0.97)
    W, H = w * SS, h * SS; x, y = np.meshgrid((np.arange(W) + 0.5) / W * 2 - 1, (np.arange(H) + 0.5) / H * 2 - 1); g, far = np.arctan2(y, x), np.minimum(np.hypot(x, y) / 0.985, 1); R = np.interp((g / (2 * np.pi) + 0.5) * bins - 0.5, np.arange(-1, bins + 1), np.concatenate([reach[-1:], reach, reach[:1]])); mx, my = (cx + far * R * np.cos(g)).astype(np.float32), (cy + far * R * np.sin(g)).astype(np.float32); step = R.mean() * 2 / W
    at = lambda m: cv2.resize(cv2.remap(cv2.GaussianBlur(m.astype(np.float32), (0, 0), max(0.3, 0.45 * step)), mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT), (w, h), interpolation=cv2.INTER_AREA); c = at(col)
    if 'colour' in r: c = c * (lin(np.array(r['colour'], float) / 255) / c.reshape(-1, 3).mean(0)).astype(np.float32)
    if r.get('deepen', 1) != 1: M = c.reshape(-1, 3).mean(0); c = M * (np.maximum(c, 1e-4) / M) ** r['deepen']; c = (c * (M / c.reshape(-1, 3).mean(0))).astype(np.float32)
    if r.get('grey'): L = (c @ np.float32([0.2126, 0.7152, 0.0722]))[..., None]; c = c + (L * np.float32([1.03, 1, 0.95]) - c) * r['grey'] # (what sun and rain leave of the colour of old wood)
    nn = at(normal); nn = np.stack([nn[..., 0] * r.get('steep', 1), nn[..., 1] * r.get('steep', 1), np.maximum(nn[..., 2], 0.05)], -1); print(f"  {r['part']:6} {r.get('of', 'all'):8} {step * SS:4.1f} pixels of the scan a texel"); return c, nn / np.linalg.norm(nn, axis=-1, keepdims=True), np.ones((h, w), np.float32), np.clip(at(rough), 0.3, 1), np.zeros((h, w), np.float32)


def patch(r, src, w, h, seed):
    W, H = w * SS, h * SS; x0, y0, x1, y1 = r['box']; u, v = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(H) + 0.5) / H); where = np.stack([x0 + (x1 - x0) * u, y0 + (y1 - y0) * v], -1); col, step = look(photo(src), where); own = lambda f: np.broadcast_to(f.mean((0, 1)), f.shape).astype(np.float32)
    others = [(lambda d: lambda f: np.roll(f, (int(d * H), int(-0.6 * d * W)), (0, 1)))(d) for d in (0.13, -0.17, 0.29, -0.37, 0.48)]
    lg = skin(r, col, own, W * 0.3, others, where); print(f"  {r['part']:6} {r.get('of', 'all'):8} {1 / step * SS:4.1f} pixels of the photograph a texel"); return finish(r, lg, np.zeros((H, W)), own, r['mm'], seed, W, H, w, h)


def mixed(m, a, b, w, h, seed):
    """Two discs in one: a within, b outside, the border between them as ragged as growth is."""
    x, y = np.meshgrid((np.arange(w) + 0.5) / w * 2 - 1, (np.arange(h) + 0.5) / h * 2 - 1); rng = np.random.default_rng(seed); far = np.hypot(x, y) + m.get('ragged', 0.12) * (noise(rng, h, w, w * 0.06, w * 0.06) + 0.7 * noise(rng, h, w, w * 0.02, w * 0.02)); t = smooth(m['at'] - m.get('soft', 0.08), m['at'] + m.get('soft', 0.08), far)
    t = t.astype(np.float32); return [np.exp(np.log(np.maximum(p, 2e-4)) * (1 - t[..., None]) + np.log(np.maximum(q, 2e-4)) * t[..., None]) if i == 0 else p * (1 - (t[..., None] if p.ndim == 3 else t)) + q * (t[..., None] if p.ndim == 3 else t) for i, (p, q) in enumerate(zip(a, b))]


def main():
    file = sys.argv[1]; recipe = json.load(open(file, encoding='utf-8')); W, H = recipe['sheet']; src = {p['id']: p for p in recipe['photos']}; cells, made = [], {}
    rgb, normal, orm = np.zeros((H, W, 3), np.float32) + 0.2, np.zeros((H, W, 3), np.float32) + np.float32([0, 0, 1]), np.zeros((H, W, 3), np.float32) + np.float32([1, 0.8, 0])
    for i, r in enumerate(recipe['pieces']):
        x, y, w, h = r['slot']; box = np.s_[y:y + h, x:x + w]; made[r.get('of', 'all')] = maps = mixed(r['mix'], made[r['mix']['inner']], made[r['mix']['outer']], w, h, 911 * (i + 1)) if 'mix' in r else (disc if 'ellipse' in r or 'apex' in r else fan if 'outline' in r else scan if 'scan' in r else strip if 'a' in r else patch)(r, src[r.get('scan') or r['photo']], w, h, 911 * (i + 1)); col, n, open_, rough, thin = maps; rgb[box], normal[box], orm[box] = col, n, np.stack([open_, rough, thin], -1)
        g = r.get('gutter', 2 if 'a' in r or 'box' in r else 0); cells.append({'part': r['part'], 'of': r.get('of', 'all'), 'uv': [round(v, 5) for v in ((x + g) / W, 1 - (y + h - g) / H, (x + w - g) / W, 1 - (y + g) / H)], 'mm': r['mm']}); print(f"      mean sRGB {np.round(srgb(col.mean((0, 1))) * 255).astype(int).tolist()}  uv {cells[-1]['uv']}")
    byte = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8); stem = os.path.join(LEAVES, recipe['name']); maps = [('albedo', byte(srgb(rgb))), ('normal', byte(normal * 0.5 + 0.5)), ('orm', byte(orm))]; few = recipe.get('palette', ['normal', 'orm'])
    for k, a in maps: save(f'{stem}_{k}.png', a, k != 'albedo') if k in few else Image.fromarray(a).save(f'{stem}_{k}.png', optimize=True)
    print(' '.join(f"{k} {os.path.getsize(f'{stem}_{k}.png') / 1e6:.2f} MB" for k, _ in maps)); recipe['cells'] = cells
    text = json.dumps({k: v for k, v in recipe.items() if k not in ('photos', 'pieces', 'cells')}, ensure_ascii=False)[:-1] + ''.join(f',\n "{k}": [\n  ' + ',\n  '.join(json.dumps(v, ensure_ascii=False) for v in recipe[k]) + '\n ]' for k in ('photos', 'pieces', 'cells')) + '\n}\n'
    open(file, 'w', encoding='utf-8', newline='\n').write(text)
    if '--look' in sys.argv:
        light = np.float32([-0.62, 0.42, 0.66]); shade = np.clip(normal @ (light / np.linalg.norm(light)), 0, 1)[..., None]; Image.fromarray(np.hstack([byte(srgb(rgb)), byte(srgb(rgb * (0.25 + 1.05 * shade))), byte(srgb((0.4 * (0.2 + shade)).repeat(3, 2)))])).save(sys.argv[sys.argv.index('--look') + 1], quality=90)


if __name__ == '__main__':
    main()
