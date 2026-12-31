"""Lighter pictures that look the same: one colour for the empty ground of a leaf atlas, and no last bit in normals and roughness.

    python scripts/texture/lighter_png.py assets/leaves/<name>_albedo.png [... more] [--margin 4] [--dry]
    python scripts/texture/lighter_png.py --normals assets/leaves/<name>_normal.png assets/bark/<name>_roughness.png [... more] [--dry]

Between the leaves of an atlas the picture carries their colour on, so that no dark or foreign rim shows at an edge and in the smaller levels
(coverage-mips.js fills those anew from the leaves themselves). A few texels round a leaf are enough for that. Farther out the ground still holds the
grain of whatever was done to the whole picture, and noise does not compress: up to a third of the file. Here everything farther than `margin`
texels from any leaf takes the leaves' mean colour. The leaves and their rims stay byte for byte.

--normals: normals and roughness in steps of two instead of one (half a degree at most), about a tenth less. A second run changes nothing.
--dry says what it would save and writes nothing; a file that would not get smaller stays as it is. Needs numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import os
import sys

import cv2
import numpy as np
from PIL import Image

args = sys.argv[1:]
dry = '--dry' in args and not args.remove('--dry')
normals = '--normals' in args and not args.remove('--normals')
margin = int(args.pop(args.index('--margin') + 1)) if '--margin' in args else 4
for path in [a for a in args if a != '--margin']:
    before, out = os.path.getsize(path), path + '.new'
    if normals:
        im = Image.open(path)
        a = np.asarray(im if im.mode == 'L' else im.convert('RGB')).astype(int)
        Image.fromarray(np.clip((a + 1) // 2 * 2, 0, 255).astype(np.uint8)).save(out, 'PNG', optimize=True)
        told = 'every other step'
    else:
        a = np.asarray(Image.open(path).convert('RGBA')).copy()
        near = cv2.dilate((a[..., 3] > 0).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * margin + 1, 2 * margin + 1)))
        leaf = a[a[..., 3] > 200][:, :3]
        a[near == 0] = (*np.round(leaf.mean(0)).astype(int), 0)
        Image.fromarray(a, 'RGBA').save(out, 'PNG', optimize=True)
        told = f'{100 * float((near == 0).mean()):.0f} % of it empty ground'
    print(f'{os.path.basename(path):44s} {before / 1e6:.2f} -> {os.path.getsize(out) / 1e6:.2f} MB, {told}')
    os.remove(out) if dry or os.path.getsize(out) >= before else os.replace(out, path)
