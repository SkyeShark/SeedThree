"""A round fruit that a photograph shows from its end, unrolled: a pokeweed's berry with the star at its tip and its ten lobes, once round in the picture, the tip at the top.

A kind of piece for flower_pieces.py (its "end" pieces); nothing to run by itself. The recipe's piece has

  photo, end      the photograph's id, and the middle of the star at the fruit's tip, in its pixels
  middle, radius  the middle of the fruit's outline and its radius (pixels): from the two together follows how far it is turned out of the line of sight
  cell_mm         [once round it, from its widest to its tip and `past` degrees more] in millimetres
  past            how far beyond its widest the picture goes on (deg, 12); what the photograph did not see there is filled from what it saw beside it
  light, glints   how much of the broad light on it is taken out (0..1); how much of what shines, everywhere but on the star (0..1); `star`: how far round the tip that reaches (deg, 14)
  colour, deepen  its mean colour (sRGB) in even light; how strongly light and dark in it stand apart (1: as they are)
  furrows         { mm, wide }: the lines from its foot to its tip, dark in the photograph: how deep they lie, how wide they are (deg); the lobes between them stand round
  gloss, through  roughness; how much light passes

Relief comes from where the furrows run, never from light and dark.
"""
import cv2
import numpy as np

from compose_shoots import smooth, to_linear
from small_leaves import LUM, sampled

OVER = 2


def round_blur(a, sx, sy, weight=None):
    """smoothed on a picture that closes from side to side, within a mask alone"""
    many = 1 if a.ndim == 2 else a.shape[2]; wide = a.shape[1]; lay = lambda b: np.concatenate([b, b, b], 1); g = lambda b: cv2.GaussianBlur(lay(b).astype(np.float32), (0, 0), sigmaX=max(sx, 0.01), sigmaY=max(sy, 0.01), borderType=cv2.BORDER_REPLICATE)[:, wide:2 * wide]
    if weight is None: return g(a)
    w = g(weight); up = g(a * (weight if many == 1 else weight[..., None])); return up / np.maximum(w if many == 1 else w[..., None], 1e-4)


def unrolled(photo, r, w, h, dense):
    """linear colour, alpha, normal, sky, roughness, light through it"""
    W, H = w * OVER, h * OVER; past = r.get('past', 12); c, R = np.float64(r['middle']), float(r['radius']); d = (np.float64(r['end']) - c) / R
    tip = np.float64([d[0], -d[1], np.sqrt(max(0.05, 1 - d @ d))]); a = np.cross(tip, [0.3, 1.0, 0.1]); a /= np.linalg.norm(a); b = np.cross(tip, a)
    turn, polar = np.meshgrid((np.arange(W) + 0.5) / W * 2 * np.pi, np.radians((np.arange(H) + 0.5) / H * (90 + past)))                        # (its tip in the first row)
    where = lambda t, p: tip[None, None] * np.cos(p)[..., None] + np.sin(p)[..., None] * (a[None, None] * np.cos(t)[..., None] + b[None, None] * np.sin(t)[..., None])
    edge, P = 0.4, where(turn, polar)
    # what the photograph did not see: rows past the last that lies in sight run back over it, and on the far side of a fruit that is turned the way round runs back at the last place in sight
    seen = P[..., 2] > edge; last = int(np.nonzero(seen.mean(1) > 0.3)[0].max()); polar = np.stack([polar[y if y <= last else max(0, 2 * last - y)] for y in range(H)]); P = where(turn, polar); seen = P[..., 2] > edge; first = np.argmax(P[..., 2], 1); out = turn.copy()
    for y in range(H):
        if seen[y].all(): continue
        at = turn[y, first[y]]; way = (turn[y] - at + np.pi) % (2 * np.pi) - np.pi; far = max(0.5, np.abs(way[seen[y]]).max()); fold = np.abs((way + far) % (4 * far) - 2 * far) - far; out[y] = at - fold
    P = where(out, polar); rgb = sampled(photo, c[0] + R * P[..., 0], c[1] - R * P[..., 1], max(0.5, R * 1.6 / H)).astype(np.float32); lg = np.log(np.maximum(rgb, 2e-4)).astype(np.float32); deg = np.degrees(polar); star = smooth((deg - r.get('star', 14)) / 9).astype(np.float32)
    tone = np.log(np.maximum(rgb @ LUM, 2e-4)).astype(np.float32); own = np.median(tone, 1, keepdims=True); glint = smooth((tone - own - 0.25) / 0.5) * star * r.get('glints', 0.9)                       # (a lamp in a smooth skin: gone, and the skin beside it in its place)
    hold = np.clip(1 - 1.4 * glint, 0, 1); soft = round_blur(lg, W * 0.035, H * 0.05, np.maximum(hold, 1e-3)); lg = lg * (1 - glint[..., None]) + soft * glint[..., None]
    broad = round_blur(lg, W * 0.11, H * 0.10); lg = lg - r.get('light', 0.85) * (broad - np.median(broad, 1, keepdims=True)); mean = lg.mean((0, 1)); lg = mean + (lg - mean) * r.get('deepen', 1); rgb = np.exp(lg)
    if 'colour' in r: rgb = rgb * (to_linear(np.float32(r['colour']) / 255) / rgb[deg[:, 0] > 20].reshape(-1, 3).mean(0))
    z = np.zeros((H, W), np.float32); furrow = np.zeros_like(z); mm = r['cell_mm'][0]; ring = np.maximum(np.sin(polar), 0.22).astype(np.float32)
    if 'furrows' in r:
        q = r['furrows']; tone = np.log(np.maximum(rgb @ LUM, 1e-4)).astype(np.float32); s = q.get('wide', 9) / 360 * W * 0.5; line = round_blur(tone, s, H * 0.07) - round_blur(tone, s * 3.2, H * 0.07); furrow = smooth(-line / max(1e-6, float(np.quantile(-line[deg > 20], 0.93)))) * smooth((deg - 3) / 14)
        far = cv2.distanceTransform(np.concatenate([(furrow < 0.5).astype(np.uint8)] * 3, 1), cv2.DIST_L2, 5)[:, W:2 * W] / W * mm * ring; z = q['mm'] * (1 - np.exp(-far / (0.045 * mm))) - 0.35 * q['mm'] * round_blur(furrow, s * 0.7, H * 0.03)
    dent = r.get('dent', 0.0); z = z - dent * np.exp(-(deg / 13) ** 2)                                                                               # (its tip lies a little deep)
    fine = W / mm; gy, gx = np.gradient(round_blur(z, 0.5 * OVER, 0.5 * OVER)); n = np.stack([-gx * fine / ring, gy * H / r['cell_mm'][1], np.ones_like(z)], -1); down = lambda v: cv2.resize(v.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA); n = down(n / np.linalg.norm(n, axis=-1, keepdims=True)); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return down(rgb), np.ones((h, w), np.float32), n, down(1 - 0.35 * furrow), np.full((h, w), r.get('gloss', 0.3), np.float32), np.full((h, w), r.get('through', 0.05), np.float32)
