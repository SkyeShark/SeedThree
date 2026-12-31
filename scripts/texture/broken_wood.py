"""The wood that shows where a stick on the ground broke (src/core/fallen-limbs.js): a piece of our weathered wood at its true size, small enough for every page.

    python scripts/texture/broken_wood.py

Needs Python 3 with pillow. Reads assets/bark/bristlecone_wood_albedo.png (sewn from a CC0 scan: wood_from_scan.py) and writes assets/bark/broken_wood_albedo.png:
512 x 512 texels, 0.16 m, the grain running up.
"""
import os

from PIL import Image

BARK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'bark')
AT, SIZE = (1330, 512), 512  # a stretch without knots or dark checks

if __name__ == '__main__':
    tile = Image.open(os.path.join(BARK, 'bristlecone_wood_albedo.png')).convert('RGB')
    tile.crop((*AT, AT[0] + SIZE, AT[1] + SIZE)).save(os.path.join(BARK, 'broken_wood_albedo.png'), optimize=True)
