"""The skin of a fruit, unrolled from a photograph into its place in a leaf atlas.

    python scripts/texture/fruit_skin.py scripts/texture/recipes/<name>_skin.json [--preview out.png]

The fruits of some shrubs wear a corner of their leaves' picture (src/core/fruit.js makeAtlasFruitGeometry): once round the fruit across, from its stalk to its
end down. A photograph shows half of a fruit. That half is unrolled as if from a ball (or an egg), and laid out twice, the second time mirrored, so that it closes
round the fruit without a seam. What its wax mirrored of the sky is taken off, and the light and shade of its roundness; blush, speckles and scars stay. The recipe:

    { "atlas": "pomegranate_atlas",                  in assets/leaves; all four maps are written into
      "skins": [ {
        "slot": [1024, 0, 1024, 1024],               where, in pixels of the atlas from its top left
        "source": { "url", "file", "page", "license", "note" },
        "stalk": [880, 990], "end": [1150, 1520],    the two ends of the fruit's axis in the photograph, in its pixels
        "wide": 330,                                 half its width across the axis, in the same
        "reach": 74,                                 how far round to the side the photograph is good (degrees from the middle)
        "along": [0.06, 0.94],                       and from where to where along the axis (0: stalk, 1: end)
        "sheen": 0.8, "flat": 0.7,                   how much of the mirrored sky, and of the broad light and shade, is taken off
        "blue": 0.12,                                a red skin: its own blue as a share of its red, whatever is over it is mirrored sky
                                                     (without it: what all three colours have in common is)
        "reflects": [0.33, 0.1, 0.05],               its mean colour, linear
        "rough": 0.42, "ribs": [14, 0.05] } ] }      its gloss; how many shallow ribs run from end to end, and how steep their sides are
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

from compose_shoots import LEAVES, to_linear, to_srgb
from leaf_card_from_photo import fetch

SKY = np.float32([0.55, 0.55, 1.0])   # the colour of the light a skin mirrors, the blue sky (measured in the shine on a red fruit)


def unrolled(s, photo):
    """the skin at the size of its slot, linear: across it once round the fruit, down it from stalk to end"""
    _, _, w, h = s['slot']
    a, b, wide = np.float32(s['stalk']), np.float32(s['end']), s['wide']
    middle, axis = (a + b) / 2, b - a
    half = np.linalg.norm(axis) / 2
    down = axis / (2 * half)
    across = np.float32([down[1], -down[0]])                              # to the right of the axis when it points down
    across = across if across[0] > 0 else -across
    u, v = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
    side = np.radians(s.get('reach', 74)) * np.interp(u, [0, 0.25, 0.5, 0.75, 1], [0, 1, 0, -1, 0])   # out to one side and back, then to the other
    lo, hi = s.get('along', [0.05, 0.95])
    turn = np.pi * (lo + (hi - lo) * v)
    x, y = np.sin(turn) * np.sin(side) * wide, -np.cos(turn) * half
    at = middle + x[..., None] * across + y[..., None] * down
    return cv2.remap(photo, at[..., 0].astype(np.float32) - 0.5, at[..., 1].astype(np.float32) - 0.5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def evened(c, s):
    """without the mirrored sky and without the shading of a ball"""
    c = np.clip(c, 0, 1)
    lo, hi = c.min(-1), c.max(-1)
    if 'blue' in s:
        mirrored = np.clip((c[..., 2] - s['blue'] * c[..., 0]) / (SKY[2] - s['blue'] * SKY[0]), 0, 1) * s.get('sheen', 0.8)
        c = np.maximum(c - mirrored[..., None] * SKY, 0.03 * hi[..., None])
    else:
        c = c - (np.clip(lo - 0.08 * hi, 0, 1) * s.get('sheen', 0.8))[..., None]
    light = c @ np.float32([0.2126, 0.7152, 0.0722]) * 0.5 + c.max(-1) * 0.5
    wrap = lambda m, r: cv2.GaussianBlur(np.concatenate([m[:, -3 * r:], m, m[:, :3 * r]], 1), (0, 0), r, borderType=cv2.BORDER_REPLICATE)[:, 3 * r:3 * r + m.shape[1]]
    broad = wrap(light, max(2, c.shape[1] // 14))
    c = c * ((broad.mean() / np.maximum(broad, 1e-4)) ** s.get('flat', 0.7))[..., None]
    return np.clip(c * np.float32(s['reflects']) / np.maximum(c.reshape(-1, 3).mean(0), 1e-4), 0, 1)


def main():
    args = sys.argv[1:]
    preview = args.pop(args.index('--preview') + 1) if '--preview' in args else None
    r = json.load(open(args[0], encoding='utf-8'))
    stem, maps, few = os.path.join(LEAVES, r['atlas']), {}, set()
    for kind, mode in (('albedo', 'RGBA'), ('normal', 'RGB'), ('roughness', 'L'), ('translucency', None)):
        im = Image.open(f'{stem}_{kind}.png')
        if im.mode == 'P':                                                # (leaf_optics.py keeps the light through in 256 colours)
            few.add(kind)
        maps[kind] = np.asarray(im.convert(mode or ('RGB' if im.mode in ('P', 'RGB') else 'L'))).copy()
    S, seen = maps['albedo'].shape[0], []
    for s in r['skins']:
        x, y, w, h = s['slot']
        photo = to_linear(np.asarray(Image.open(fetch(s['source'])).convert('RGB'), np.float32) / 255).astype(np.float32)
        skin = evened(unrolled(s, photo), s)
        seen.append(skin)
        maps['albedo'][y:y + h, x:x + w] = np.dstack([np.round(to_srgb(skin) * 255), np.full((h, w), 255)]).astype(np.uint8)
        n, steep = s.get('ribs', [0, 0])
        lean = steep * np.sin((np.arange(w) + 0.5) / w * 2 * np.pi * n) if n else np.zeros(w)
        normal = np.stack([lean, 0 * lean, 1 + 0 * lean], -1)
        normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
        maps['normal'][y:y + h, x:x + w] = np.round((normal * 0.5 + 0.5) * 255).astype(np.uint8)[None]
        for kind, value in (('roughness', round(s.get('rough', 0.45) * 255)), ('translucency', 0)):
            m, k = maps[kind], maps[kind].shape[0] / S
            m[round(y * k):round((y + h) * k), round(x * k):round((x + w) * k)] = value
    for kind, m in maps.items():
        im = Image.fromarray(m)
        (im.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE) if kind in few else im).save(f'{stem}_{kind}.png', optimize=True)
    print(json.dumps([{'slot': s['slot'], 'mean_linear': [round(float(v), 3) for v in k.reshape(-1, 3).mean(0)]} for s, k in zip(r['skins'], seen)]))
    if preview:
        high = max(k.shape[0] for k in seen)
        Image.fromarray(np.hstack([cv2.copyMakeBorder((to_srgb(k) * 255).astype(np.uint8), 0, high - k.shape[0], 0, 8, cv2.BORDER_CONSTANT) for k in seen])).save(preview)


if __name__ == '__main__':
    main()
