"""A leaf's own colour, the light it lets through and its gloss, point by point, from its photograph.

    python scripts/texture/leaf_optics.py scripts/texture/recipes/leaf_optics.json [picture ...] [--from <assets/leaves of another checkout>] [--gloss: only that] [--dry]

Reads assets/leaves/<picture>_albedo.png, _translucency.png and _roughness.png and writes them anew. Needs Pillow and numpy.

The colour. A photograph of a leaf holds two lights: what comes out of its tissue, and what its wax mirrors, about 4 % of whatever is
around it, white or sky blue. A renderer adds the mirror light itself, by where sun, sky and viewer stand; left in the picture it is paint,
the same from every side, and greys the leaf. Leaf green swallows nearly all blue, so the blue in a leaf's picture is that mirror light:
it is taken off all three colours. (Not on felted, frosted or silver leaves, whose hairs do scatter blue: "sheen": false; "green": on the green ones of a picture alone.)
A photograph's exposure is anybody's guess, so the mean of the green tissue is then brought to what leaves of the kind reflect
("reflects": linear red, green, blue, measured in an integrating sphere, the mirror light not counted).

The light through it. What a leaf reflects and what it lets through hang together: both are what its layers did not swallow. The leaf is
taken as a pile of `plates` thin sheets (Allen 1969, Jacquemoud and Baret 1990); from the reflected colour follows how much each sheet
swallows, and from that the light on the far side, in each colour for itself. One number for a kind of leaf, its plates, says how thick and
spongy it is: 1.2 to 1.6 a thin leaf of a summer tree, 1.8 to 2.5 the leather of an evergreen, 4 and more a needle. Held against
the spectra of 620 leaves of some hundred kinds it gives the light through them within 0.01 to 0.02. Ribs, dark in the old picture of
the light through, are thicker: more plates. Wood lets nothing through. Petals: 0.6 of what they reflect.

The gloss. The blade's roughness is the kind's ("rough": 0.38 the wax of a holly, 0.45 to 0.55 most leaves, 0.65 to 0.75 downy ones); veins and margin keep
their distance to it.

The written map holds the light through as a share of its brightest (1 %) in each colour; that brightest, over 0.7 (the mean of the
thickness each leaf draws, aThickness), is printed as the species' `transmit`. (White petals that fill less than that hundredth of a leafy
picture would be cut to the leaves' yellow light: "brightest": 99.8 lets only 0.2 % lie above it.)

Where a picture holds dead leaves beside living ones, "dry" names them ([[from, to], ...], shares of its width): they keep the colour they have.
Where red and yellow stand among the green ones, the cup of a flower, a leaf that has turned, "keep": "red" leaves alone what is redder than green.
"ground": 16 evens out the colours under nothing, far from any leaf, in blocks of so many texels: a picture of many loose shoots weighs a fifth less.
"steps": 2 writes the colours, and the relief in <picture>_normal.png, in steps of two out of 255: the last bit is noise, and weighs a seventh.
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); LEAVES = os.path.join(ROOT, 'assets', 'leaves')
WAX = 1.42      # the refractive index of a leaf's surface
DRAWN = 0.7     # the mean of aThickness
BAND = (1.16, 1.0, 1.0)  # a colour is a wide band: where leaf green swallows only part of it, more red comes through than its mean would let (measured)


def linear(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def display(a): a = np.clip(a, 0, 1); return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)
def smooth(lo, hi, x): t = np.clip((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)


def enters(alpha, n):
    """The share of light from within `alpha` degrees of upright that enters a surface of refractive index n."""
    t = np.radians(np.linspace(0, alpha, 2001)[1:]); s, c = np.sin(t), np.cos(t); k = np.sqrt(n * n - s * s)
    lost = 0.5 * (((c - k) / (c + k)) ** 2 + ((n * n * c - k) / (n * n * c + k)) ** 2); return ((1 - lost) * s * c).sum() / (s * c).sum()


def pile(tissue, plates, n=WAX):
    """What a pile of plates reflects and lets through, whose tissue lets the share `tissue` pass."""
    all_, near = enters(90, n), enters(40, n); q = n * n - all_; d = n ** 4 - (tissue * q) ** 2
    r1, t1 = (1 - near) + all_ * near * tissue ** 2 * q / d, all_ * near * tissue * n * n / d              # the first, lit from above
    r, t = (1 - all_) + all_ * all_ * tissue ** 2 * q / d, all_ * all_ * tissue * n * n / d                # the others, lit from everywhere
    e = np.sqrt(np.maximum((1 + r + t) * (1 + r - t) * (1 - r + t) * (1 - r - t), 1e-12))
    a, b = (1 + r * r - t * t + e) / (2 * r), np.minimum((1 - r * r + t * t + e) / (2 * np.maximum(t, 1e-9)), 1e6) ** (plates - 1)
    rest = a * a * b * b - 1; rn, tn = a * (b * b - 1) / rest, b * (a * a - 1) / rest; return r1 + t1 * rn * t / (1 - rn * r), t1 * tn / (1 - rn * r)


class Through:
    """The light through a leaf by what it reflects (surface included) and its plates: a table, read between its lines."""
    PLATES = np.array([1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3, 4, 6, 9, 14.0])
    def __init__(self):
        self.surface = float(pile(1e-4, 1)[0]); self.r = np.linspace(0.03, 0.75, 721); tissue = np.linspace(1e-4, 0.9999, 6000); rows = []
        for p in self.PLATES: r, t = pile(tissue, p); rows.append(np.interp(self.r, r, t))
        self.t = np.stack(rows)
    def __call__(self, reflects, plates):
        x = np.clip((reflects - self.r[0]) / (self.r[1] - self.r[0]), 0, len(self.r) - 1.001); i = x.astype(int); fx = x - i
        p = np.clip(plates, 1, 14); j = np.clip(np.searchsorted(self.PLATES, p, side='right') - 1, 0, len(self.PLATES) - 2); fp = (p - self.PLATES[j]) / (self.PLATES[j + 1] - self.PLATES[j])
        at = lambda jj, ii: self.t[jj, ii]; return (at(j, i) * (1 - fx) + at(j, i + 1) * fx) * (1 - fp) + (at(j + 1, i) * (1 - fx) + at(j + 1, i + 1) * fx) * fp


def soften(a, r): return np.asarray(Image.fromarray((np.clip(a / 0.1, 0, 1) * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255 * 0.1


def optics(rgba, old, plates, reflects=None, sheen=True, table=None, dry=None, keep=False):
    """rgba: 0..1, colours as displayed; old: the present light-through picture, 0..1 (its ribs and its wood). Returns the leaf's own colour (linear), the light through it (linear) and facts."""
    c = linear(rgba[..., :3]); inside = rgba[..., 3] > 0.6; hi, lo = c.max(-1), c.min(-1); r, g, b = c[..., 0], c[..., 1], c[..., 2]
    petal = smooth(0.55, 0.75, lo / np.maximum(hi, 1e-4)) * smooth(0.2, 0.35, hi); wood = (old < 0.12) & (hi < 0.6)
    dead = np.zeros_like(inside); [dead.__setitem__((slice(None), slice(round(a * dead.shape[1]), round(z * dead.shape[1]))), True) for a, z in dry or []]; petal, wood = petal * ~dead, wood & ~dead
    leaf = inside & ~wood & ~dead & (petal < 0.5); green = leaf & (g > r * 1.02) & (g > b * 1.15); facts = {'green': float(green.sum() / max(1, inside.sum()))}
    off = np.zeros_like(hi)
    if sheen: # (and never so much that the leaf has less red than any has: a third of its green)
        off = np.minimum(np.minimum(soften(np.clip((lo - 0.05 * hi) / 0.95, 0, 0.06), max(1, rgba.shape[0] / 1024)), lo * 0.97), np.maximum(r - 0.34 * g, 0) / 0.66) * (1 - petal) * ~wood
        off = off * ~dead
        if sheen == 'green': off = off * smooth(0, 0.3, (g - r) / np.maximum(g, 1e-4)) # (a bronzed or a dead leaf keeps its grey)
    turned = 1 - smooth(-0.04, 0.1, (g - r) / np.maximum(g, 1e-4)) if keep else np.zeros_like(hi); own = c - (off * (1 - turned))[..., None]; facts['sheen'] = float(off[green].mean()) if green.any() else 0.0; facts['was'] = c[green].mean(0) if green.any() else c[inside].mean(0)
    if reflects is not None and green.any():
        gain = np.clip(np.array(reflects) / np.maximum(own[green].mean(0), 1e-4), (0.35, 0.35, 0.0), (2.4, 1.6, 1.6)); own = np.where((wood | dead | (petal > 0.5))[..., None], own, own * (1 + (gain - 1) * (1 - turned[..., None])) if keep else own * gain); facts['gain'] = gain
    facts['reflects'] = own[green].mean(0) if green.any() else own[inside].mean(0)
    typical = np.median(old[green]) if green.any() else 0.8; rib = np.clip(1 - old / max(typical, 0.05), 0, 1); table = table or Through()
    through = np.stack([BAND[k] * table(own[..., k] + table.surface, plates * (1 + 1.5 * rib)) for k in range(3)], -1)
    through = through * (1 - petal[..., None]) + 0.6 * own * petal[..., None]; through[wood] = 0; facts['through'] = through[green].mean(0) if green.any() else through[inside].mean(0)
    return own, np.where(inside[..., None], through, through * smooth(0.0, 0.6, rgba[..., 3])[..., None]), facts, inside


def plain_ground(rgb, alpha, block):
    """The colours under nothing, more than ten texels from any leaf, evened out in blocks: their means are what smaller levels of the picture need, and it weighs a fifth less."""
    im = Image.fromarray(rgb, 'RGB'); w, h = im.size; even = np.asarray(im.resize((w // block, h // block), Image.BOX).resize((w, h), Image.NEAREST)); near = np.asarray(Image.fromarray(((alpha > 0) * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(21))) > 0
    return np.where(near[..., None], rgb, even)


def gloss(name, source, rough, colour, old):
    """The roughness picture with its blades (all but veins, margin and wood) at `rough`."""
    im = Image.open(f'{source}/{name}_roughness.png'); a = np.asarray(im.convert('RGB').resize(colour.size, Image.BILINEAR))[..., 1].astype(np.float32) / 255; blade = (np.asarray(colour)[..., 3] > 150) & (old > 0.5)
    a = np.clip(a * rough / np.median(a[blade] if blade.any() else a), 0.2, 0.95); return Image.fromarray((a * 255 + 0.5).astype(np.uint8), 'L').resize(im.size, Image.BOX)


def main():
    args = sys.argv[1:]; dry = '--dry' in args and not args.remove('--dry'); only = '--gloss' in args and not args.remove('--gloss'); source = LEAVES
    if '--from' in args: i = args.index('--from'); source = args[i + 1]; del args[i:i + 2]
    recipe = json.load(open(args[0], encoding='utf-8')); table = Through(); told = []
    for name in args[1:] or [k for k in recipe if not k.startswith('_')]:
        q = recipe[name]; colour = Image.open(f'{source}/{name}_albedo.png').convert('RGBA'); light = Image.open(f'{source}/{name}_translucency.png'); size = light.size
        rgba = np.asarray(colour).astype(np.float32) / 255; old = np.asarray(light.convert('RGB').resize(colour.size, Image.BILINEAR)).astype(np.float32).max(-1) / 255
        if 'rough' in q and not dry: gloss(name, source, q['rough'], colour, old).save(f'{LEAVES}/{name}_roughness.png', optimize=True)
        if only: continue
        own, through, f, inside = optics(rgba, old, q['plates'], q.get('reflects'), q.get('sheen', True), table, q.get('dry'), q.get('keep') == 'red')
        peak = np.maximum(np.percentile(through[inside], q.get('brightest', 99), axis=0), 0.002); transmit = [round(float(v), 3) for v in peak / DRAWN]
        n3 = lambda v: ' '.join(f'{x:.3f}' for x in v); told.append((name, transmit))
        print(f"{name:27s} plates {q['plates']:<4} was {n3(f['was'])} | own colour {n3(f['reflects'])} | through {n3(f['through'])} | transmit {transmit}")
        if dry: continue
        rgb, alpha = (display(own) * 255 + 0.5).astype(np.uint8), np.asarray(colour)[..., 3]; rgb = plain_ground(rgb, alpha, q['ground']) if 'ground' in q else rgb
        if 'steps' in q:
            coarse = lambda a: np.clip(np.round(a / q['steps']) * q['steps'], 0, 255).astype(np.uint8); rgb = coarse(rgb)
            Image.fromarray(coarse(np.asarray(Image.open(f'{source}/{name}_normal.png').convert('RGB')).astype(np.float32)), 'RGB').save(f'{LEAVES}/{name}_normal.png', optimize=True)
        Image.fromarray(np.dstack([rgb, alpha]), 'RGBA').save(f'{LEAVES}/{name}_albedo.png', optimize=True)
        share = Image.fromarray((np.clip(through / peak, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB').resize(size, Image.BOX)
        share.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(f'{LEAVES}/{name}_translucency.png', optimize=True)
    return told


if __name__ == '__main__': main()
