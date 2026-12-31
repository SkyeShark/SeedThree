"""Upright shoots whose leaves hang, for a tree's leaf cards, grown from pictures of single leaves.

    python scripts/texture/hanging_shoots.py scripts/texture/recipes/<name>_shoots.json [--preview out.png]

compose_shoots.py sees a shoot from above, its leaves spread. Some trees show another side: a box elder's twigs end upright, each leaf
stands out from them on a long, level stalk, and from the stalk's end the leaflets hang like a half-closed umbrella. This looks at such
a shoot from the side: leaves in opposite pairs, each pair across the one below it, so that some point left and right, some at the
viewer and some away. Every leaf is a bent surface wearing the photographed one: its middle line sags toward the ground, and its two
halves fall from that line like a roof. Such a card has to stand upright on the tree (foliage.droop below 0).

The recipe, the maps and what is printed are those of compose_shoots.py; a piece here has

    { "slot": [0, 0, 1024, 1024], "seed": 3,
      "pairs": 7,                    leaves in opposite pairs, a last single one at the tip if "tip" is given (its share of a full leaf)
      "leaf": 0.15, "leaf_var": 0.1, a leaf's length from the stalk's end to its tip (m): "stalk" in "leaves" leaves the photographed stalk out
      "stalk": 0.06,                 the stalk (m)
      "twig": 0.55, "bare": 0.2,     the twig's length (m), and the share of it without leaves at its foot
      "stand": [40, 88],             how far the stalks stand off the twig (degrees), at its tip and from its middle down
      "sag": [25, 75],               how far the leaves' middle lines turn toward the ground (degrees), at the tip and from the middle down
      "young": 0.6,                  a leaf's size at the tip, as a share of a full one
      "lean": [-9, 0],               how far the shoot leans: to the right in the picture, and back from the viewer (degrees)
      "beside": { ... } }            a second shoot from the same foot; what it says goes before the piece's own words

and the recipe "hang": { "fold": 42 }, how far the halves fall from the middle line (degrees).

Beside its "pieces" a recipe may have twigs laden with winged seeds, their bunches hanging on thin stalks, tier under tier: "laden", a list of

    { "slot": [...], "seed": 41, "seeds": "june",                  which of the skins in "keys"
      "twig": 0.3,                   the twig's length (m)
      "chains": [[1, 25, 5], ...] }  a bunch each: where it leaves the twig (a share of its length), which way (degrees, 0 to the right,
                                     90 to the viewer), and how many tiers of keys hang on it

The keys are those of the finished fruit (scripts/bake_tree_fruit.py), so that what hangs near by as a mesh and farther off as a picture is
the same: "keys": { "of": the file in assets/fruits, "long": a key's length (m), "boxes": where its pictures lie in the fruit's (u0, v0, u1, v1, v
down, for the first skin), "outline": a key's margin in shares of its box, "skins": { "june": { "at": how far along the picture this skin lies,
"through": how much light a wing and a nutlet let pass, "twig": its own "twig" }, ... }, "tone": as the recipe's, for these pieces }.
"""
import io
import json
import os
from types import SimpleNamespace

import cv2
import numpy as np
from PIL import Image

import compose_shoots as shoots
from compose_shoots import WOOD, smooth, tube, unit

UP = np.array([0.0, 1.0, 0.0])


def turned(v, axis, angle):
    """v turned about a unit axis (Rodrigues); `angle` may be a row of angles"""
    c, s = np.cos(angle)[..., None], np.sin(angle)[..., None]
    return v * c + np.cross(axis, v) * s + axis * (axis @ v) * (1 - c)


def hanging(leaf, length, foot, toward, sag, fold, twist, wave, rng, rows=22, cols=14):
    """one leaf in space: points, map places and normals of a grid, and its middle line as far as the last leaflet. It sets out from `foot` in
    the direction `toward` with its upper side to the sky, its middle line sags by `sag`, its halves fall by `fold` (radians); `twist` turns
    it about itself on the way"""
    scale = length / (leaf.h * (1 - leaf.foot))
    t = np.linspace(0, 1, rows + 1)
    past = np.clip((t - leaf.foot) / (1 - leaf.foot), 0, 1)
    side = unit(np.cross(toward, UP) if abs(toward @ UP) < 0.98 else np.array([1.0, 0, 0]))
    over = np.cross(side, toward)                                         # the upper side's normal
    bend = -np.minimum(sag, np.arccos(np.clip(-toward @ UP, -1, 1))) * smooth(past * 1.25)
    step, up = turned(toward, side, bend), turned(over, side, bend)
    line = np.concatenate([np.zeros((1, 3)), np.cumsum((step[1:] + step[:-1]) / 2, 0)]) * (leaf.h * scale / rows)
    line += foot - [np.interp(leaf.foot, t, line[:, k]) for k in range(3)]
    a = twist * past
    across = side * np.cos(a)[:, None] + up * np.sin(a)[:, None]
    up = up * np.cos(a)[:, None] - side * np.sin(a)[:, None]
    x = (np.linspace(0, leaf.w, cols + 1) - leaf.mid) * scale
    f = fold * smooth(past * 5)[:, None]
    ripple = wave * length * np.sin(t[:, None] * rng.uniform(9, 14) + np.sign(x) * 1.3 + rng.uniform(0, 6)) * (np.abs(x) / np.abs(x).max()) ** 1.5
    P = line[:, None] + across[:, None] * (x * np.cos(f))[..., None] - up[:, None] * (np.abs(x) * np.sin(f) + ripple)[..., None]
    uv = np.stack(np.broadcast_arrays(np.linspace(0, leaf.w, cols + 1)[None], ((1 - t) * leaf.h)[:, None]), -1)
    along, wide = np.gradient(P, axis=0), np.gradient(P, axis=1)
    return (P, uv, unit(np.cross(wide, along))), np.stack([np.interp(leaf.foot + (1 - leaf.foot) * np.linspace(0, 0.55, 8), t, (line - up * 0.0006)[:, k]) for k in range(3)], -1)


def leaning(aside, back):
    """the turn that leans a shoot by `aside` to the right in the picture and by `back` away from the viewer, degrees: points and directions as rows"""
    a, b = np.radians(aside), np.radians(back)
    x, z = np.array([np.cos(a), -np.sin(a), 0]), np.array([np.sin(a) * np.sin(b), np.cos(a) * np.sin(b), np.cos(b)])
    return np.stack([x, np.cross(z, x), z])


def upright(piece, hang, wood, leaves, rng, turn, count):
    """one shoot from the picture's foot, turned by `turn`: its twig, stalks and leaves; its leaves are numbered from `count` on"""
    pairs, long, bare, parts = piece.get('pairs', 6), piece.get('twig', 0.5), piece.get('bare', 0.2), []
    nodes = bare + (1 - bare) * (np.arange(pairs) + rng.uniform(-0.16, 0.16, pairs) * (np.arange(pairs) > 0)) / max(1, pairs - 1)
    nodes = np.clip(nodes, 0, 1)
    ts = np.linspace(0, 1, 40)
    bow = rng.uniform(-0.05, 0.05) * long * ts ** 2
    kink = 0.005 * long * np.interp(ts, np.r_[0, nodes], np.r_[0, np.where(np.arange(pairs) % 2, 1, -1) * rng.uniform(0.3, 1, pairs)])
    line = np.stack([bow + kink, ts * long, 0.04 * long * np.sin(ts * np.pi) * rng.uniform(-1, 1) + np.zeros(40)], -1) @ turn
    parts.append((WOOD, *tube(line, wood['width'] / 2, wood['width'] * 0.3)))
    (stand0, stand1), (sag0, sag1), first = piece.get('stand', [40, 88]), piece.get('sag', [25, 75]), rng.uniform(0, 180)
    last = [(1.0, None)] if piece.get('tip') else []
    for i, at in [*enumerate(nodes), *last]:
        low = smooth((1 - at) * 2.2) if at is not None else 0             # 0 at the tip, 1 from the middle down
        if at is None:                                                      # the single leaf a shoot ends in
            at, ways, low = 1.0, [rng.uniform(0, 360)], 0.0
        else:
            ways = [first + 90 * i + 180 * k + rng.normal(0, 13) for k in (0, 1)]
        for way in ways:
            off, a = np.radians(stand0 + (stand1 - stand0) * low + rng.normal(0, 7)), np.radians(way)
            toward = np.array([np.sin(off) * np.sin(a), np.cos(off), np.sin(off) * np.cos(a)]) @ turn
            grown = piece.get('young', 0.6) + (1 - piece.get('young', 0.6)) * smooth((1 - at) * 3.2 + (0.12 if len(ways) > 1 else 0))
            size = piece['leaf'] * grown * (1 + np.clip(rng.normal(0, piece.get('leaf_var', 0.1)), -0.22, 0.22))
            foot = np.array([np.interp(at, ts, line[:, k]) for k in range(3)])
            stalk = piece.get('stalk', 0.06) * grown * rng.uniform(0.8, 1.25)
            s = np.linspace(0, 1, 9)[:, None]
            run = foot + toward * stalk * s + UP * 0.12 * stalk * s * (1 - s)
            sag = np.radians((sag0 + (sag1 - sag0) * low) * rng.uniform(0.8, 1.2))
            leaf = leaves[int(rng.integers(len(leaves)))]
            own, twist, fold = int(rng.integers(1 << 30)), np.radians(rng.normal(0, hang['twist'])), np.radians(hang['fold'] * rng.uniform(0.75, 1.25) * (0.55 + 0.45 * low))
            for _ in range(14):                                            # (hung a little less until it clears the card's lower edge)
                blade, middle = hanging(leaf, size, run[-1], toward, sag, fold, twist, hang['wave'], np.random.default_rng(own))
                if blade[0][..., 1].min() > 0.002:
                    break
                sag, fold = sag * 0.86, fold * 0.9
            parts += [(WOOD + 1, *tube(np.concatenate([run, middle[1:]]), 0.0012, 0.0005, 4)), (count, *blade, leaf)]    # (the stalk, and on to the last leaflet)
            count += 1
    return parts, count


def grow(piece, recipe, leaves):
    """the shoot, and the one beside it, in metres, their foot at the origin, standing up along +y, seen from +z: a list of (kind, P, uv, N)"""
    rng = np.random.default_rng(piece.get('seed', 1))
    hang = {'fold': 42, 'twist': 16, 'wave': 0.014, **recipe.get('hang', {})}
    wood = {'rgb': [0.1, 0.085, 0.06], 'stalk_rgb': [0.16, 0.19, 0.07], 'width': 0.0045, **recipe.get('twig', {})}
    parts, count = [], 0
    for one in [piece, *([{**piece, **piece['beside']}] if piece.get('beside') else [])]:
        more, count = upright(one, hang, wood, leaves, rng, leaning(*one.get('lean', [0, 0])), count)
        parts += more
    return parts, wood


class Key(shoots.Leaf):
    """one winged seed out of a fruit's pictures, held where its nutlet meets the stalk"""

    def __init__(self, fruit, box, outline, through):
        colour, normal, rough = fruit
        x0, y0, x1, y1 = (round(v * colour.shape[0]) for v in box)
        cut, fine = np.s_[y0:y1, x0:x1], 4
        mask = np.zeros(((y1 - y0) * fine, (x1 - x0) * fine), np.uint8)
        cv2.fillPoly(mask, [np.round(np.float32(outline) * [mask.shape[1], mask.shape[0]]).astype(np.int32)], 255)
        over = lambda m: m[::-1, ::-1]                                    # (turned over: its stalk below, as a leaf's)
        self.alpha = over(cv2.resize(mask, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA)).astype(np.float32) / 255
        self.rgb = shoots.to_linear(over(colour[cut]))
        self.normal = unit((over(normal[cut]) * 2 - 1) * np.float32([-1, -1, 1])).astype(np.float32)
        self.rough = over(rough[cut])[..., 1].copy()
        self.h, self.w = self.alpha.shape
        lowest = np.nonzero((self.alpha > 0.4).any(1))[0][-1]
        self.mid, self.foot = float(np.nonzero(self.alpha[lowest - 2] > 0.4)[0].mean() + 0.5), 0.0
        up = np.linspace(1, 0, self.h, dtype=np.float32)[:, None] + np.zeros((1, self.w), np.float32)
        self.through = through[1] + (through[0] - through[1]) * smooth((up - 0.36) / 0.1)


def fruit_pictures(name):
    """the colour, normal and roughness pictures inside a fruit's .glb, 0 to 1"""
    data = open(os.path.join(shoots.ROOT, 'assets', 'fruits', name + '.glb'), 'rb').read()
    size = int.from_bytes(data[12:16], 'little')
    file, body = json.loads(data[20:20 + size]), data[28 + size:]
    skin = file['materials'][0]

    def picture(texture):
        view = file['bufferViews'][file['images'][file['textures'][texture['index']]['source']]['bufferView']]
        at = view.get('byteOffset', 0)
        return np.asarray(Image.open(io.BytesIO(body[at:at + view['byteLength']])).convert('RGB'), np.float32) / 255
    plain = skin['pbrMetallicRoughness']
    return picture(plain['baseColorTexture']), picture(skin['normalTexture']), picture(plain['metallicRoughnessTexture'])


def laden(piece, recipe):
    """last year's twig, upright and bare, and the bunches that hang from it"""
    rng, own = np.random.default_rng(piece.get('seed', 1)), recipe['keys']
    fruit, skin = fruit_pictures(own['of']), own['skins'][piece['seeds']]
    keys = [Key(fruit, [u0 + skin['at'], v0, u1 + skin['at'], v1], own['outline'], skin['through']) for u0, v0, u1, v1 in own['boxes']]
    wood = {'rgb': [0.1, 0.085, 0.06], 'stalk_rgb': [0.16, 0.19, 0.07], 'width': 0.0045, **recipe.get('twig', {}), **skin.get('twig', {})}
    long, count, ts = piece['twig'], 0, np.linspace(0, 1, 30)
    line = np.stack([rng.uniform(-0.06, 0.06) * long * ts ** 2 + 0.01 * long * np.sin(ts * 9 + rng.uniform(0, 6)), ts * long, 0.02 * long * np.sin(ts * np.pi)], -1)
    parts = [(WOOD, *tube(line, wood['width'] / 2, wood['width'] * 0.3))]
    for at, turn, tiers in piece['chains']:
        a, reach, drop, gap = np.radians(turn + rng.normal(0, 10)), rng.uniform(0.016, 0.030), rng.uniform(0.034, 0.052), rng.uniform(0.0185, 0.0225)
        out, s = np.array([np.cos(a), 0, np.sin(a)]), np.linspace(0, 1, 14)[:, None]
        # the stalk leaves the twig in an arch and hangs plumb from there
        arch = [np.interp(at, ts, line[:, k]) for k in range(3)] + out * reach * (1 - (1 - s) ** 2.2) + UP * (0.030 * s * (1 - s) - drop * s ** 1.8)
        top = arch[-1]
        end = top - UP * gap * (tiers - 1) + out * rng.uniform(-0.006, 0.010)
        parts.append((WOOD + 1, *tube(np.concatenate([arch, top + (end - top) * np.linspace(0.1, 1, 10)[:, None]]), 0.0008, 0.0005, 4)))
        first = rng.uniform(0, 180)
        for i in range(tiers):
            tier, last = top + (end - top) * (i / max(1, tiers - 1)), i == tiers - 1
            for n in range(4 if rng.random() < 0.75 else 3):
                # two pairs to a tier, across from each other, each tier crosswise to the one above; the two of a pair hang like the legs of a compass
                yaw, hand = np.radians(first + 90 * i + 180 * (n // 2) + rng.uniform(-22, 22)), 1 if n % 2 else -1
                away, side = np.array([np.cos(yaw), 0, np.sin(yaw)]), np.array([-np.sin(yaw), 0, np.cos(yaw)]) * hand
                lean, spread, spin = (np.radians(rng.uniform(*r)) for r in ((5, 15) if last else (10, 25), (12, 24) if last else (17, 31), (-35, 35)))
                fall = -UP * np.cos(lean) + away * np.sin(lean)
                down, wide = fall * np.cos(spread) + side * np.sin(spread), side * np.cos(spread) - fall * np.sin(spread)
                wide = turned(wide, down, np.float64(spin))
                key, size, t = keys[int(rng.choice([0, 0, 1, 1, 2]))], own['long'] * rng.uniform(0.88, 1.1), np.linspace(0, 1, 13)
                across = np.linspace(0, key.w, 7)
                P = tier + away * 0.0028 - UP * rng.uniform(0, 0.007) + down * (t * size)[:, None] + np.cross(down, wide) * (0.05 * size * np.sin(t * 2.6))[:, None]
                P = P[:, None] + wide * ((across - key.mid) * size / key.h)[None, :, None]
                uv = np.stack(np.broadcast_arrays(across[None], ((1 - t) * key.h)[:, None]), -1)
                facing = lambda: unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)))
                if facing()[..., 2].mean() < 0:                              # (both sides of a wing are alike: the one that is seen is its front)
                    P, uv = P[:, ::-1], uv[:, ::-1]
                parts.append((count, P, uv, facing(), key))
                count += 1
    return parts, wood


def shoot(piece, recipe, leaves, leafy=shoots.shoot):
    """a piece's maps; those of a laden twig in tones of their own"""
    return leafy(piece, {**recipe, 'tone': {**recipe.get('tone', {}), **recipe['keys'].get('tone', {})}} if 'seeds' in piece else recipe, leaves)


def both(file):
    """a recipe as compose_shoots.py reads it: the laden twigs behind the shoots"""
    recipe = json.load(file)
    return {**recipe, 'pieces': recipe['pieces'] + recipe.get('laden', [])}


if __name__ == '__main__':
    shoots.grow = lambda piece, recipe, leaves: laden(piece, recipe) if 'seeds' in piece else grow(piece, recipe, leaves)
    shoots.shoot = shoot
    shoots.json = SimpleNamespace(load=both, dumps=json.dumps)
    shoots.main()
