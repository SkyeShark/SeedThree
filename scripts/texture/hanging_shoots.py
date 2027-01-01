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
      "beside": { ... } }            a second shoot from the same foot; what it says goes before the piece's own words (or a list of them)

A cherry's shoots rise aslant and arch over, their leaves one by one all round them, each blade folded up along its midrib and bent like a sickle until
its tip hangs plumb. For such a one a piece says as well

      "set": "alternate",            one leaf at each of the "pairs" places, a third of the way round from the one before
      "arch": 40,                    how far the twig bends over to its right on its way (degrees; below 0 to its left)
      "from": 0.3,                   (one that stands "beside") it springs from the first one's twig, so far along it, not from the same foot
      "hangs": true,                 the shoot itself hangs: in the picture it is upside down, its leaves drawn toward its tip (a card that is turned to the ground)

and the recipe "hang": { "fold": 42 }, how far the halves fall from the middle line (degrees).

      "kink": 0.005,                 how far the twig goes to and fro from leaf to leaf (a share of its length): a black locust's zigzags
      "leafless": true,              the bare shoot of winter, "thorns" and all
      "feathered": true,             its leaves are feathered ones: the stalk is drawn on through them to the last pair of leaflets
      "over": true,                  the finished piece stands on its head: a cluster of flowers alone, for a card that is turned to the ground
      "hang": { "fold": 46 },        what this piece alone has of the recipe's "hang": young leaves that are still half shut
      "stuck": [{ "of": "..._catkin_a", "at": [[0, 0.7, 0.11, 180, 0.004], ...] }]     pictures that sit on the twigs as they are, catkins, the scales of an opened bud, a winter shoot's side twigs: on
                                     which twig (as in "spikes"), where on it, how long (m), whither (degrees from upright, to the right; 180 hangs), how far before the twig (m), and -1 for one
                                     the other way round; "anchor": [x, y] the place in the picture that is held there, in shares of it from its lower left (its foot); "mean", "even" as in "wears";
                                     "tips": [r, g, b]: what its colour is taken times at its end and its outer edge, where winter turns it first; "berries": { "of": "eastern_red_cedar",
                                     "skin": 1, "many": 60, "size": 1 }: so many of the berries of scripts/make_berry_strings.py sit on it where it is dense, in handfuls

and a recipe "thorns": { "of": "..._leaves", "uv": [...], "long": 0.017 }, a pair of thorns at every leaf's foot, their picture from small_leaves.py, so many metres long; "share": at so many of the leaves (1).

Beside its "pieces" a recipe may have twigs laden with winged seeds, their bunches hanging on thin stalks, tier under tier: "laden", a list of

    { "slot": [...], "seed": 41, "seeds": "june",                  which of the skins in "keys"
      "twig": 0.3,                   the twig's length (m)
      "chains": [[1, 25, 5], ...] }  a bunch each: where it leaves the twig (a share of its length), which way (degrees, 0 to the right,
                                     90 to the viewer), and how many tiers of keys hang on it

The keys are those of the finished fruit (scripts/bake_tree_fruit.py), so that what hangs near by as a mesh and farther off as a picture is
the same: "keys": { "of": the file in assets/fruits, "long": a key's length (m), "boxes": where its pictures lie in the fruit's (u0, v0, u1, v1, v
down, for the first skin), "outline": a key's margin in shares of its box, "skins": { "june": { "at": how far along the picture this skin lies,
"through": how much light a wing and a nutlet let pass, "twig": its own "twig" }, ... }, "tone": as the recipe's, for these pieces }.

And behind them there may be other things for the same atlas, in a list of their own, "others" (the "pieces" are what the tree wears, foliage.pictures):

    { ..., "wears": [ ... ] }        a shoot in other leaves than the recipe's, as they are photographed (its autumn dress; written as in "leaves", with
                                     "mean", "even": [r, g, b] linear, as in the recipe's tone, where the same leaf turns another colour)
    { ..., "leaves": 14, ... }       a shoot seen from above, as compose_shoots.py grows it (with the recipe's "bend"): one that hangs, its leaves along it
    { "slot": [...], "seed": 5, "twig": 0.2, "lean": [20, 0], "arch": 40,                          a bare twig hung with strings of berries,
      "strings": [[1, "june_a", 30], ...], "of": "black_cherry", "skin": 0 }                       the very ones of scripts/make_berry_strings.py: where on the twig
                                     (a share of its length), which shape, turned which way; in which of their skins
    { ..., "pods": [[1, "pods_a", 30], ...], "of": "black_locust", "skin": 0 }                   the same with bunches of pods, those of scripts/make_pods.py
    { ..., "hung": [[0, 0.9, "pods_a", 30], ...], "of": "black_locust", "skin": 2 }              a shoot with such bunches on its twigs (which one, as in "spikes")
    { ..., "bears": { "spikes": [[2, 1, 40, 30, 0.12, 34], ...],                                   a leafy shoot in flower. A spike: on which of its twigs (0 the first,
                                     1, 2 ... those "beside"), where on it (a share of its length), whither (degrees, 0 to the
      "flowers": { "of": "..._leaves", "front": [uv, ...], "side": [...], "bud": [...],            right, 90 to the viewer), how steeply up it sets out, its length (m),
                   "wide": 0.0095, "stalk": 0.005, "open": 0.85, "sag": 60 } } }                   how many flowers; those come from pictures of single ones (small_leaves.py)
                                     "up": [-1, 1, ...]: they are pea flowers, which keep their banner up: on which side of each "side" picture it stands (-1 left, 1 right, 0
                                     neither; those in "front" are cut upright); "flat", "shut": how long one from the side, a bud is, against "wide" (0.84, 0.45)
    { "slot": [...], "bark": "black_cherry", "metres": 1.05, "outline": [[x, y], ...],             a single scale of the bark, cut out of the species' own tile (its pixels) and
      "gain": 0.8 }                  stood on its upper end: held there, it curls off the trunk (foliage.accents with "wood"); its brightness: a scale by itself is paler
                                     than the tile, whose gaps are dark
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


def hanging(leaf, length, foot, toward, sag, fold, twist, wave, rng, rows=22, cols=14, UP=UP):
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


def upright(piece, hang, wood, leaves, rng, turn, count, root=0.0):
    """one shoot from the picture's foot (or `root`), turned by `turn`: its twig, stalks and leaves; its leaves are numbered from `count` on. And its twig's line"""
    pairs, long, bare, parts, sky = piece.get('pairs', 6), piece.get('twig', 0.5), piece.get('bare', 0.2), [], -UP if piece.get('hangs') else UP
    nodes = bare + (1 - bare) * (np.arange(pairs) + rng.uniform(-0.16, 0.16, pairs) * (np.arange(pairs) > 0)) / max(1, pairs - 1)
    nodes = np.clip(nodes, 0, 1)
    ts = np.linspace(0, 1, 40)
    bow = rng.uniform(-0.05, 0.05) * long * ts ** 2
    kink = piece.get('kink', 0.005) * long * np.interp(ts, np.r_[0, nodes], np.r_[0, np.where(np.arange(pairs) % 2, 1, -1) * rng.uniform(0.3, 1, pairs)])
    line, arch = np.stack([bow + kink, ts * long, 0.04 * long * np.sin(ts * np.pi) * rng.uniform(-1, 1) + np.zeros(40)], -1), np.radians(piece.get('arch', 0))
    if arch:                                                                # (laid along a line that turns evenly)
        way = np.stack([np.sin(arch * ts), np.cos(arch * ts)], -1) * long / 39
        run = np.concatenate([np.zeros((1, 2)), np.cumsum((way[1:] + way[:-1]) / 2, 0)])
        line = np.stack([run[:, 0] + line[:, 0] * np.cos(arch * ts), run[:, 1] - line[:, 0] * np.sin(arch * ts), line[:, 2]], -1)
    line = line @ turn + root
    parts.append((WOOD, *tube(line, wood['width'] / 2 * piece.get('thick', 1), wood['width'] * 0.3)))
    (stand0, stand1), (sag0, sag1), first = piece.get('stand', [40, 88]), piece.get('sag', [25, 75]), rng.uniform(0, 180)
    last = [(1.0, None)] if piece.get('tip') else []
    for i, at in [*enumerate(nodes), *last]:
        low = smooth((1 - at) * 2.2) if at is not None else 0             # 0 at the tip, 1 from the middle down
        if at is None:                                                      # the single leaf a shoot ends in
            at, ways, low = 1.0, [rng.uniform(0, 360)], 0.0
        elif piece.get('set') == 'alternate':
            ways = [first + 137.5 * i + rng.normal(0, 13)]
        else:
            ways = [first + 90 * i + 180 * k + rng.normal(0, 13) for k in (0, 1)]
        if wood.get('thorns') and at > 0.02 and rng.random() < wood['thorns'].get('share', 1):                               # (beside the leaf, to either side of the twig)
            pair, k = wood['thorns'], min(38, int(at * 39)); along = unit(line[k + 1] - line[k]); across = unit(np.cross(along, [np.sin(np.radians(ways[0])), 0.0, np.cos(np.radians(ways[0]))])) * [1, 1, 0.5]
            size, foot = pair['long'] * rng.uniform(0.45, 1.15) * (0.55 + 0.45 * min(1, 2.5 * (1 - at) + 0.2)), np.array([np.interp(at, ts, line[:, q]) for q in range(3)]) + [0, 0, 0.002]
            grid = np.array([[foot + across * x * size * pair['leaf'].w / pair['leaf'].h + along * (y - 0.12) * size for x in (-0.5, 0.0, 0.5)] for y in (0.0, 0.5, 1.0)])
            parts.append((count, grid, np.array([[(x * pair['leaf'].w, (1 - y) * pair['leaf'].h) for x in (0.0, 0.5, 1.0)] for y in (0.0, 0.5, 1.0)]), np.broadcast_to(np.array([0, 0, 1.0]), grid.shape).copy(), pair['leaf']))
            count += 1
        if piece.get('leafless'):
            continue
        for way in ways:
            off, a = np.radians(stand0 + (stand1 - stand0) * low + rng.normal(0, 7)), np.radians(way)
            toward = np.array([np.sin(off) * np.sin(a), np.cos(off), np.sin(off) * np.cos(a)])
            if arch:
                c, q = np.cos(arch * at), np.sin(arch * at)
                toward = np.array([toward[0] * c + toward[1] * q, toward[1] * c - toward[0] * q, toward[2]])
            toward = toward @ turn
            grown = piece.get('young', 0.6) + (1 - piece.get('young', 0.6)) * smooth((1 - at) * 3.2 + (0.12 if len(ways) > 1 else 0))
            size = piece['leaf'] * grown * (1 + np.clip(rng.normal(0, piece.get('leaf_var', 0.1)), -0.22, 0.22))
            foot = np.array([np.interp(at, ts, line[:, k]) for k in range(3)])
            stalk = piece.get('stalk', 0.06) * grown * rng.uniform(0.8, 1.25)
            s = np.linspace(0, 1, 9)[:, None]
            run = foot + toward * stalk * s + sky * 0.12 * stalk * s * (1 - s)
            sag = np.radians((sag0 + (sag1 - sag0) * low) * rng.uniform(0.8, 1.2))
            leaf = leaves[int(rng.integers(len(leaves)))]
            own, twist, fold = int(rng.integers(1 << 30)), np.radians(rng.normal(0, hang['twist'])), np.radians(hang['fold'] * rng.uniform(0.75, 1.25) * (0.55 + 0.45 * low))
            for _ in range(14):                                            # (hung a little less until it clears the card's lower edge)
                blade, middle = hanging(leaf, size, run[-1], toward, sag, fold, twist, hang['wave'], np.random.default_rng(own), UP=sky)
                if blade[0][..., 1].min() > 0.002:
                    break
                sag, fold = sag * 0.86, fold * 0.9
            on = middle[1:round(0.84 * len(middle))] if piece.get('feathered') else middle[1:2] if piece.get('set') == 'alternate' else middle[1:]                        # (the stalk, and of a feathered leaf on to the last leaflet)
            parts += [(WOOD + 1, *tube(np.concatenate([run, on]), 0.0012, 0.0005 if len(on) > 1 else 0.0011, 4)), (count, *blade, leaf)]
            count += 1
    return parts, count, line


def grow(piece, recipe, leaves):
    """the shoot, and the one beside it, in metres, their foot at the origin, standing up along +y, seen from +z: a list of (kind, P, uv, N)"""
    rng = np.random.default_rng(piece.get('seed', 1))
    hang = {'fold': 42, 'twist': 16, 'wave': 0.014, **recipe.get('hang', {}), **piece.get('hang', {})}
    wood = {'rgb': [0.1, 0.085, 0.06], 'stalk_rgb': [0.16, 0.19, 0.07], 'width': 0.0045, **recipe.get('twig', {})}
    if 'thorns' in recipe:
        wood['thorns'] = {'long': 0.017, **recipe['thorns'], 'leaf': WORN.setdefault('thorns', worn({k: recipe['thorns'][k] for k in ('of', 'uv', 'mean', 'even') if k in recipe['thorns']}))}
    parts, count, lines = [], 0, []
    beside = piece.get('beside') or []
    for one in [piece, *({**piece, **b} for b in (beside if isinstance(beside, list) else [beside]))]:
        root = [np.interp(one['from'], np.linspace(0, 1, len(lines[0])), lines[0][:, k]) for k in range(3)] if 'from' in one and lines else 0.0
        more, count, line = upright(one, hang, wood, leaves, rng, leaning(*one.get('lean', [0, 0])), count, root)
        lines.append(line)
        parts += more
    if 'bears' in piece:
        parts += flowering(lines, piece['bears'], rng, count)
    for twig, *one in piece.get('hung', []):
        more, wood['stalk_rgb'] = bunches(lines[twig], [one], piece['of'], piece.get('skin', 0), count)
        parts, count = parts + more, count + len(more)
    for one in piece.get('stuck', []):
        more = stuck(lines, one, count, rng)
        parts, count = parts + more, count + len(more)
    if piece.get('over'):
        parts = [(kind, P * [-1, -1, 1], uv, N * [-1, -1, 1], *rest) for kind, P, uv, N, *rest in parts]
    return parts, wood


def stuck(lines, one, count, rng):
    """pictures that sit on the twigs as they are, a little round across, so that the light finds them so; numbered from `count` on"""
    key = json.dumps({k: v for k, v in one.items() if k not in ('at', 'berries')})
    if key not in WORN:
        WORN[key] = turned_at_its_tips(worn({k: v for k, v in one.items() if k in ('of', 'uv', 'mean', 'even')}), one.get('tips'))
    leaf, parts, own = WORN[key], [], one.get('berries')
    ax, ay = one.get('anchor', [leaf.mid / leaf.w, 0.0])
    x, y = np.linspace(0, 1, 7), np.linspace(0, 1, 9)
    for twig, at, long, way, front, *hand in one['at']:
        a, size, side = np.radians(way), np.array([leaf.w / leaf.h, 1.0]) * long, hand[0] if hand else 1
        along, across = np.array([np.sin(a), np.cos(a), 0]), np.array([np.cos(a), -np.sin(a), 0])
        foot = np.array([np.interp(at, np.linspace(0, 1, len(lines[twig])), lines[twig][:, k]) for k in range(3)]) + [0, 0, front]
        place = lambda u, v: foot + across * ((u - ax) * size[0] * side)[..., None] + along * ((v - ay) * size[1])[..., None]
        lean = np.radians(50) * (2 * x - 1) * side
        P = place(*np.meshgrid(x, y))
        N = np.broadcast_to(across * np.sin(lean)[:, None] + np.array([0, 0, 1.0]) * np.cos(lean)[:, None], P.shape).copy()
        parts.append((count + len(parts), P, np.stack(np.broadcast_arrays((x * leaf.w)[None], ((1 - y) * leaf.h)[:, None]), -1), N, leaf))
        if own:                                                              # (where a hand's breadth round a twig is green a berry finds a twig to sit on)
            dense = cv2.blur((leaf.alpha > 0.5).astype(np.float32), (max(3, leaf.w // 24),) * 2)
            v, u = np.nonzero((dense > 0.35) & (leaf.alpha > 0.5))
            home, near = rng.integers(len(u), size=max(1, round(own['many'] / 8))), own.get('near', 0.011) * leaf.h / long      # (a handful together, and nothing for a while)
            for i in range(own['many']):
                h = home[i % len(home)]
                k = rng.choice(np.nonzero((u - u[h]) ** 2 + (v - v[h]) ** 2 < near ** 2)[0])
                parts.append((count + len(parts), *ball(place(u[k] / leaf.w, 1 - v[k] / leaf.h) + [0, 0, 0.003], along, own, rng)))
    return parts


def turned_at_its_tips(leaf, tips):
    """a spray whose outer ends have another colour: by how far a place lies from its foot and from its middle"""
    if tips:
        y, x = np.mgrid[0:leaf.h, 0:leaf.w].astype(np.float32)
        far = smooth(0.55 * (1 - y / leaf.h) + 1.1 * np.abs(x - leaf.mid) / leaf.w)[..., None]
        leaf.rgb = leaf.rgb * (1 + (np.float32(tips) - 1) * far)
    return leaf


def ball(at, down, own, rng):
    """one berry as the meshes have it (scripts/make_berry_strings.py), its far end anywhere but behind: points, map places, normals, skin"""
    import sys
    sys.path.insert(0, os.path.join(shoots.ROOT, 'scripts'))
    import make_berry_strings as berries
    b = berries.STRINGS[own['of']]
    if ('berry', own['of']) not in WORN:
        WORN['berry', own['of']] = [Skin(m) for m in berries.skins(b)]
    wears, much = WORN['berry', own['of']][own.get('skin', 0)], own.get('size', 1) * rng.uniform(0.82, 1.1)
    way = unit(down * rng.uniform(-0.4, 0.9) + [rng.normal(0, 0.8), rng.normal(0, 0.5) - 0.3, rng.uniform(0, 0.9)])
    x = unit(np.cross(way, [0.0, 0.3, 1.0]))
    z, size = np.cross(way, x), [v * much for v in next(iter(b['shapes'].values()))['size']]
    t, a = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 2 * np.pi, 13), indexing='ij')
    r, d = berries.one.profile(size, t)
    out = x * np.cos(a)[..., None] + z * np.sin(a)[..., None]
    P = at + out * r[..., None] + way * (d - 0.5 * size[1])[..., None]
    uv = np.stack([a / (2 * np.pi) * (wears.w - 1), t * (1 - berries.one.BODY) * wears.h], -1)
    return P, uv, unit(out * np.sin(np.pi * t)[..., None] - way * np.cos(np.pi * t)[..., None]), wears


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


class Skin(shoots.Leaf):
    """a berry's skin (or its stalk's) as a picture to dress a round body in"""

    def __init__(self, maps):
        self.rgb, self.normal, self.rough = (maps[k].astype(np.float32) for k in ('rgb', 'normal', 'rough'))
        self.h, self.w = self.rough.shape
        self.alpha, self.through = np.ones((self.h, self.w), np.float32), np.full((self.h, self.w), 0.04, np.float32)
        self.mid, self.foot = 0.0, 0.0


def bare(piece, wood, rng):
    """a leafless twig: its line, leaning and arching as a shoot does"""
    ts, long, arch = np.linspace(0, 1, 40), piece['twig'], np.radians(piece.get('arch', 0))
    way = np.stack([np.sin(arch * ts), np.cos(arch * ts), 0.06 * np.sin(ts * 5 + rng.uniform(0, 6))], -1) * long / 39
    line = np.concatenate([np.zeros((1, 3)), np.cumsum((way[1:] + way[:-1]) / 2, 0)])
    line[:, 0] += 0.008 * long * np.sin(ts * 11 + rng.uniform(0, 6)) * np.minimum(ts * 6, 1)
    return line @ leaning(*piece.get('lean', [0, 0]))


def strung(piece, recipe):
    """a twig hung with strings of berries: the meshes' own, with rounder bodies"""
    import sys
    sys.path.insert(0, os.path.join(shoots.ROOT, 'scripts'))
    import make_berry_strings as berries
    rng, b, ts = np.random.default_rng(piece.get('seed', 1)), berries.STRINGS[piece['of']], np.linspace(0, 1, 40)
    own, which = berries.skins(b), piece.get('skin', 0)
    wood = {'rgb': [0.1, 0.085, 0.06], 'width': 0.0045, **recipe.get('twig', {}), 'stalk_rgb': [float(v) for v in shoots.to_linear(np.float64(b['skins'][which]['stalk']) / 255)]}
    line, skin, count = bare(piece, wood, rng), [Skin(m) for m in own], 0
    parts = [(WOOD, *tube(line, wood['width'] / 2, wood['width'] * 0.3))]
    t, a = np.meshgrid(np.linspace(0, 1, 13), np.linspace(0, 2 * np.pi, 17), indexing='ij')
    for at, name, turn in piece['strings']:
        s = b['shapes'][name]
        axis, all_ = berries.places(s)
        c, q = np.cos(np.radians(turn)), np.sin(np.radians(turn))
        R, top = np.array([[c, 0, q], [0, 1, 0], [-q, 0, c]]), np.array([np.interp(at, ts, line[:, k]) for k in range(3)])
        parts.append((WOOD + 1, *tube(axis @ R.T + top, b['axis']['top'] / 2, b['axis']['end'] / 2, 5)))
        for i, one in enumerate(all_):
            foot, way = one['at'] @ R.T + top, one['way'] @ R.T
            end, down = foot + way * one['stalk'], unit(way * 0.75 - UP * 0.35)
            parts.append((WOOD + 1, *tube(np.linspace(foot, end + way * 0.0004, 4), b['stem'] / 2 * 1.15, b['stem'] / 2, 5)))
            x, z, _ = berries.frame(down)
            r, d = berries.one.profile([v * one['share'] for v in s['size']], t)
            out = x * np.cos(a)[..., None] + z * np.sin(a)[..., None]
            wears = skin[max(0, which - 1) if one['late'] else which]
            P = end + out * r[..., None] + down * d[..., None]
            uv = np.stack([a / (2 * np.pi) * (wears.w - 1), t * (1 - berries.one.BODY) * wears.h], -1)
            parts.append((count, P, uv, unit(out * np.sin(np.pi * t)[..., None] - down * np.cos(np.pi * t)[..., None]), wears))
            count += 1
    return parts, wood


def bunches(line, hung, of, which, count):
    """bunches of pods on a twig, [where on it, which bunch, turned which way]: the meshes' own (scripts/make_pods.py), finer; and the colour of their stalks"""
    import sys
    sys.path.insert(0, os.path.join(shoots.ROOT, 'scripts'))
    import make_pods as make
    b, ts, rows, parts = make.PODS[of], np.linspace(0, 1, 40), np.linspace(0, 1, 15), []
    pods = make.cut(b)
    own = make.skins(b, pods)[which]
    skin = [Skin(s) for s in own['strips']]
    for at, name, turn in hung:
        axis, each = make.plan(b, name)
        c, q = np.cos(np.radians(turn)), np.sin(np.radians(turn))
        R, top = np.array([[c, 0, q], [0, 1, 0], [-q, 0, c]]), np.array([np.interp(at, ts, line[:, k]) for k in range(3)])
        parts.append((WOOD + 1, *tube(axis @ R.T + top, b['axis'] / 2, b['axis'] * 0.35, 5)))
        for one in each:
            parts.append((WOOD + 1, *tube(one['stalk'] @ R.T + top, b['stem'] / 2, b['stem'] * 0.65, 5)))
            for P, uv, N in make.faces(pods[one['of']], one, b['thick'], rows, True):
                wears = skin[one['of'] % 2]
                parts.append((count, P @ R.T + top, np.stack([uv[..., 0] * wears.w, (1 - uv[..., 1]) * wears.h], -1), N @ R.T, wears))
                count += 1
    return parts, [float(v) for v in own['stalk']]


def podded(piece, recipe):
    """a leafless twig hung with bunches of pods"""
    wood = {'rgb': [0.1, 0.085, 0.06], 'width': 0.0045, **recipe.get('twig', {})}
    line = bare(piece, wood, np.random.default_rng(piece.get('seed', 1)))
    parts, wood['stalk_rgb'] = bunches(line, piece['pods'], piece['of'], piece.get('skin', 0), 0)
    return [(WOOD, *tube(line, wood['width'] / 2, wood['width'] * 0.3))] + parts, wood


def flowering(lines, piece, rng, count):
    """spikes of small flowers on these twigs, each flower a picture of a single one, turned the way it looks; numbered from `count` on"""
    F, ts, parts = piece['flowers'], np.linspace(0, 1, 40), []
    pick = {k: [shoots.Leaf({'of': F['of'], 'uv': uv}) for uv in F[k]] for k in ('front', 'side', 'bud')}
    for twig, at, whither, up, long, many in piece['spikes']:
        line = lines[twig]
        a, e = np.radians(whither), np.radians(up) - np.radians(F.get('sag', 60)) * ts ** 1.4
        way = np.stack([np.cos(a) * np.cos(e), np.sin(e), np.sin(a) * np.cos(e)], -1)
        axis = np.concatenate([np.zeros((1, 3)), np.cumsum((way[1:] + way[:-1]) / 2, 0)]) * long / 39 + [np.interp(at, ts, line[:, k]) for k in range(3)]
        parts.append((WOOD + 1, *tube(axis, 0.0008, 0.0004, 5)))
        side = unit(np.cross(way, [0.3, 0.2, 1.0]))
        other, first = np.cross(way, side), rng.uniform(0, 360)
        for i in range(many):
            u = 0.16 + 0.84 * (i + 0.5 + rng.uniform(-0.3, 0.3)) / many
            k, g = int(u * 39), np.radians(first + 137.5 * i + rng.normal(0, 14))
            out, tip = side[k] * np.cos(g) + other[k] * np.sin(g), smooth(np.array((u - 0.8) / 0.2))
            look = unit(out * (1 - 0.6 * tip) + way[k] * (0.35 + 0.6 * tip))
            shut = u > F.get('open', 0.85) + rng.normal(0, 0.04)
            foot, stalk = axis[k], F['stalk'] * rng.uniform(0.8, 1.2) * (0.6 if shut else 1)
            end = foot + look * stalk
            parts.append((WOOD + 1, *tube(np.linspace(foot, end, 4), 0.00035, 0.0003, 4)))
            flat, size = look[2] < 0.35, F['wide'] * rng.uniform(0.88, 1.1)
            kind = pick['bud' if shut else 'side' if flat else 'front']
            which = int(rng.integers(len(kind)))
            leaf, banner = kind[which], F['up'][which] if 'up' in F and flat and not shut else 0
            if shut or flat:                                                    # held at its foot, drawn along the way it looks
                size *= F.get('shut', 0.45) if shut else F.get('flat', 0.84)
                along = unit(look * [1, 1, 0.25] + [0, 1e-4, 0])
                across = unit(np.cross(along, [0, 0, 1.0])) * (1 if rng.random() < 0.5 else -1)
                across = across * (np.sign(across[1] * banner) or 1)
                n, corner = np.array([0, 0, 1.0]), end - along * size * 0.06
                P = lambda x, y: corner + across * x * size * leaf.w / leaf.h + along * y * size
            else:                                                                 # seen into, turned any way round
                n = unit(look + [0, 0, 0.7])
                x0 = unit(np.cross([0, 1.0, 0], n))
                y0, r = np.cross(n, x0), rng.normal(0, 0.3) if 'up' in F else rng.uniform(0, 2 * np.pi)
                across, along = x0 * np.cos(r) + y0 * np.sin(r), y0 * np.cos(r) - x0 * np.sin(r)
                P = lambda x, y: end + across * x * size * leaf.w / leaf.h + along * (y - 0.5) * size
            grid = np.array([[P(x, y) for x in (-0.5, 0.0, 0.5)] for y in (0.0, 0.5, 1.0)])
            uv = np.array([[(x * leaf.w, (1 - y) * leaf.h) for x in (0.0, 0.5, 1.0)] for y in (0.0, 0.5, 1.0)])
            parts.append((count, grid, uv, np.broadcast_to(n, grid.shape).copy(), leaf))
            count += 1
    return parts


def chip(piece, recipe):
    """a scale of the bark: its maps, upside down, its width and its length (m)"""
    path = os.path.join(shoots.ROOT, 'assets', 'bark', piece['bark'])
    colour, normal, rough = (np.asarray(Image.open(f'{path}_{k}.png').convert('RGB'), np.float32) / 255 for k in ('albedo', 'normal', 'roughness'))
    P, (_, _, w, h), edge = np.float32(piece['outline']), piece['slot'], recipe.get('margin', 10)
    lo, hi = P.min(0) - 0.5, P.max(0) + 0.5
    k = min((w - 2 * edge) / (hi[0] - lo[0]), (h - 2 * edge) / (hi[1] - lo[1]))
    pw, ph = (int(round(v * k)) for v in hi - lo)
    X, Y = np.meshgrid(hi[0] - (np.arange(pw) + 0.5) / k, hi[1] - (np.arange(ph) + 0.5) / k)
    take = lambda m: np.clip(cv2.remap(m, X.astype(np.float32) - 0.5, Y.astype(np.float32) - 0.5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP), 0, 1)
    mask = np.zeros((ph * 4, pw * 4), np.uint8)
    cv2.fillPoly(mask, [np.round((hi - P) * k * 4).astype(np.int32)], 255)
    alpha = cv2.resize(cv2.GaussianBlur(mask, (0, 0), 3), (pw, ph), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    n = (take(normal) * 2 - 1) * np.float32([-1, -1, 1])
    metre = piece['metres'] / colour.shape[0]
    return {'rgb': (shoots.to_linear(take(colour)) * piece.get('gain', 1)).astype(np.float32), 'alpha': alpha, 'normal': unit(n), 'rough': take(rough)[..., 0], 'through': np.full((ph, pw), 0.02, np.float32)}, float(hi[0] - lo[0]) * metre, float(hi[1] - lo[1]) * metre


FROM_ABOVE, WORN = shoots.grow, {}


def worn(which):
    """a leaf for one dress alone; "mean", "even": its colour in it, as the recipe's tone gives it to all"""
    leaf = shoots.Leaf(which)
    return leaf.graded(which.get('mean'), which.get('even', 0)) if 'mean' in which else leaf


def grown(piece, recipe, leaves):
    """whatever a piece is"""
    if 'seeds' in piece:
        return laden(piece, recipe)
    if 'strings' in piece:
        return strung(piece, recipe)
    if 'pods' in piece:
        return podded(piece, recipe)
    return (FROM_ABOVE if 'leaves' in piece else grow)(piece, recipe, leaves)


def shoot(piece, recipe, leaves, leafy=shoots.shoot):
    """a piece's maps; those of a laden twig in tones of their own"""
    if 'bark' in piece:
        return chip(piece, recipe)
    if 'wears' in piece:
        leaves = [WORN.setdefault(json.dumps(w), worn(w)) for w in piece['wears']]
    if 'tone' in piece:
        recipe = {**recipe, 'tone': {**recipe.get('tone', {}), **piece['tone']}}
    return leafy(piece, {**recipe, 'tone': {**recipe.get('tone', {}), **recipe['keys'].get('tone', {})}} if 'seeds' in piece else recipe, leaves)


def both(file):
    """a recipe as compose_shoots.py reads it: the laden twigs and the other things behind the shoots"""
    recipe = json.load(file)
    return {**recipe, 'pieces': recipe['pieces'] + recipe.get('laden', []) + recipe.get('others', [])}


if __name__ == '__main__':
    shoots.grow = grown
    shoots.shoot = shoot
    shoots.json = SimpleNamespace(load=both, dumps=json.dumps)
    shoots.main()
