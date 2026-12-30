"""Single leaves out of the picture of a whole shoot, each turned upright, for compose_shoots.py to grow new shoots from.

    python scripts/texture/cut_leaves.py scripts/texture/recipes/<name>_single.json

Reads assets/leaves/<from>_{albedo,normal,roughness,translucency}.png and writes up to four leaves, two by two, stalk below and tip
above, as assets/leaves/parts/<name>_single_*.png. The normals turn with the leaf. The recipe:

    { "name": "common_hornbeam", "from": "sources/hornbeam_spray",
      "grid": 620,                               the picture's width in the unit the places below are given in
      "wide": 0.46,                              how far a leaf reaches from its midline, of its length
      "leaves": [ [[294, 370], [84, 300]], ... ] }   where each leaf's blade begins, and its tip (x right, y down)

What touches the leaf (its twig, a neighbour) is left behind. Needs Python 3 with numpy, opencv-python and pillow.
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

LEAVES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'leaves')
SIDE = 512      # pixels a leaf's quarter is wide and high


def disk(r):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def upright(maps, foot, tip, wide):
    """one leaf's four maps, SIDE pixels square, from the picture's: foot and tip in its pixels"""
    n, long = SIDE, float(np.linalg.norm(tip - foot))
    way = (tip - foot) / long
    side = np.float32([-way[1], way[0]])                                  # to the right of the upright leaf (picture axes: x right, y down)
    step = long / (n * 0.94)                                              # the picture's pixels in one of ours
    X, Y = np.meshgrid(np.arange(n) + 0.5, np.arange(n) + 0.5)
    along, across = (n * 0.985 - Y) * step, (X - n / 2) * step
    at = [(foot[k] + way[k] * along + side[k] * across - 0.5).astype(np.float32) for k in (0, 1)]
    read = lambda m, beyond: cv2.remap(m, *at, cv2.INTER_LINEAR if step < 1.4 else cv2.INTER_AREA, borderMode=cv2.BORDER_CONSTANT, borderValue=beyond)
    rgba = read(maps['albedo'], (0, 0, 0, 0))
    whole = ((rgba[..., 3] > 90) & (np.abs(across) < np.minimum(wide, 0.03 + 2.6 * np.maximum(along / long, 0)) * long)).astype(np.uint8)
    # the leaf without its thin neighbours: worn down until twigs are gone, the piece over the midline kept, then grown back to its own edge
    _, label = cv2.connectedComponents(cv2.erode(whole, disk(7)), connectivity=4)
    middle = label[(np.abs(across) < 0.14 * long) & (along > 0.2 * long) & (along < 0.8 * long)]
    keep = (label == np.bincount(middle[middle > 0]).argmax()).astype(np.uint8)
    for _ in range(26):
        keep = cv2.dilate(keep, disk(1)) & whole
    keep[(along < 0) & (np.abs(across) > 0.02 * long)] = 0
    rgba[..., 3] *= cv2.dilate(cv2.morphologyEx(keep, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)), np.ones((3, 3), np.uint8))
    v = read(maps['normal'], (128, 128, 255)) / 127.5 - 1
    x, y = v[..., 0], -v[..., 1]
    turned = np.stack([x * side[0] + y * side[1], x * way[0] + y * way[1], v[..., 2]], -1)
    return {'albedo': rgba, 'normal': (turned + 1) * 127.5, 'roughness': read(maps['roughness'], 200), 'translucency': read(maps['translucency'], 0)}


def main():
    recipe = json.load(open(sys.argv[1], encoding='utf-8'))
    maps = {k: np.asarray(Image.open(next(p for p in (os.path.join(LEAVES, d, f"{recipe['from']}_{k}.png") for d in ('', 'parts')) if os.path.exists(p))).convert(m), np.float32)
            for k, m in (('albedo', 'RGBA'), ('normal', 'RGB'), ('roughness', 'L'), ('translucency', 'L'))}
    scale, n = maps['albedo'].shape[1] / recipe['grid'], SIDE
    out = {k: np.zeros((2 * n, 2 * n) + m.shape[2:], np.float32) for k, m in maps.items()}
    out['normal'][:] = (128, 128, 255)
    for i, (foot, tip) in enumerate(recipe['leaves']):
        y, x = (i // 2) * n, (i % 2) * n
        for k, m in upright(maps, np.float32(foot) * scale, np.float32(tip) * scale, recipe.get('wide', 0.46)).items():
            out[k][y:y + n, x:x + n] = m
    for k, m in out.items():
        Image.fromarray(np.clip(m + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(LEAVES, 'parts', f"{recipe['name']}_single_{k}.png"), optimize=True)


if __name__ == '__main__':
    main()
