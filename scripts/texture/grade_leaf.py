"""Bring a leaf picture to the colour a real leaf reflects, keeping its drawing.

    python scripts/texture/grade_leaf.py assets/leaves/<name>_albedo.png <red> <green> <blue> [--tint rrggbb] [--check]

red, green, blue: the mean linear albedo wanted of the leaf as the plant shows it, that is after the species' leaf tint
(foliage.tint), if it has one: give it with --tint and the picture is made so that picture x tint lands on the target.
--check prints what the picture has now and writes nothing.

A summer leaf reflects about 0.05-0.08 of the red, 0.10-0.14 of the green and 0.03-0.05 of the blue light that falls on
it. Pictures painted by eye or by a model sit far outside: almost no blue, twice the green, and a crown of them glows like
plastic under any sky. Scaling the channels alone would not do, for a channel that is nearly black holds only noise: each
is drawn anew from its own pattern and that of the leaf's brightness, the more from the latter the less of its own it has.
Veins, spots and edges stay where they are, and so does the alpha.
"""
import sys
import numpy as np
import cv2

LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)
to_linear = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
to_srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-7) ** (1 / 2.4) - 0.055)


def main():
    args = [a for a in sys.argv[1:]]
    check = '--check' in args
    if check:
        args.remove('--check')
    tint = np.ones(3, np.float32)
    if '--tint' in args:
        i = args.index('--tint')
        tint = to_linear(np.array([int(args[i + 1][k:k + 2], 16) / 255 for k in (0, 2, 4)], np.float32))
        del args[i:i + 2]
    path = args[0]
    img = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    rgb = to_linear(img[..., 2::-1].astype(np.float32) / 255) * tint
    leaf = img[..., 3] > 200 if img.shape[2] == 4 else np.ones(img.shape[:2], bool)
    mean = rgb[leaf].mean(0)
    print('%s: %s, saturation %.2f' % (path.split('/')[-1], np.round(mean, 3), 1 - mean.min() / mean.max()))
    if check:
        return
    want = np.array([float(v) for v in args[1:4]], np.float32)
    bright = rgb @ LUM
    bright = (bright / bright[leaf].mean())[..., None]
    own = rgb / np.maximum(mean, 1e-4)
    borrowed = np.clip(1 - mean / 0.03, 0.25, 1)          # how much of a channel's drawing comes from the brightness
    out = want * (own * (1 - borrowed) + bright * borrowed)
    out *= want / out[leaf].mean(0)
    out = np.clip(out / tint, 0, 1)
    img[..., 2::-1] = np.round(np.clip(to_srgb(out), 0, 1) * 255).astype(np.uint8)
    cv2.imwrite(path, img, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    print('  -> %s' % np.round((to_linear(img[..., 2::-1].astype(np.float32) / 255) * tint)[leaf].mean(0), 3))


main()
