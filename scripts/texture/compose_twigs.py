"""Whole leafy twigs of desert shrubs, grown in space from small photographed leaves, then pictured for the cards of a shrub.

    python scripts/texture/compose_twigs.py scripts/texture/recipes/<name>_twigs.json [--preview out.jpg] [--only 0,3]

A tree's shoot (compose_shoots.py) carries a few large leaves, one at a node. A desert shrub's twig carries a hundred small ones: in tufts out of
every node (sagebrush), as pairs of little wings on jointed twigs (creosote bush), in bundles on short spurs between spines (blackbrush). This
grows such twigs, with the twigs that branch off them, leaves at life size on every side, each a bent blade wearing one of the leaves that
small_leaves.py cut, and draws the four maps of an atlas from them, as compose_shoots.py does for a tree:

    assets/leaves/<out>_albedo.png, _normal.png, _roughness.png, _translucency.png

and prints each piece's rectangle for the preset (three.js UV, v up), its width / length and its real length. The recipe (metres, degrees, linear
colours):

    { "name": "sagebrush", "out": "sagebrush_twigs", "size": 2048,
      "from": "sagebrush_leaves",            the picture small_leaves.py made, in assets/leaves/parts/
      "leaves": [ { "uv": [...], "share": 2 }, ... ],      which of its leaves, and how common each is ("of": from another such picture; "mean": its own colour; "narrow": drawn in)
      "mean": [0.2, 0.23, 0.165],            their mean colour
      "old": { "mean": [...], "share": 0.05, "foot": 0.3 }, a leaf that has died on the twig: its colour, how many, how many more at the foot
      "young": { "mean": [...], "tip": 0.6 }, fresh leaves: their colour, and how many of those at the twigs' ends are
      "bark": [ { "uv": [...], "mean": [...], "long": 0.06 }, ... ],   pieces of twig: the youngest first, `long` metres of twig on each
      "tone": { "vary": 0.1, "under": 1.0, "shade": 0.5 },
      "blade": { "arch": 14, "fold": 10, "roll": 40 },     how far a leaf curves outward, how far its halves stand up, how far it turns about itself
      "pieces": [
        { "slot": [0, 0, 512, 1024], "seed": 3,
          "twig": 0.17, "bend": 8, "crook": 3,             its length, how far it curves and how far it veers at each node
          "width": [0.003, 0.0014], "bare": 0.08,
          "grows": "tufts",                  or "pairs" (two leaflets joined at the foot, opposite), or "bundles" (opposite, on spurs)
          "node": 0.0075,                    from one node to the next
          "leaf": 0.021, "leaf_var": 0.2,
          "tuft": [4, 7], "spread": 16,      how many leaves come out of a node, how far they part
          "lean": [48, 12],                  how far they stand off the twig: at its foot, and at its end
          "sides": { "count": 6, "from": 0.15, "to": 0.85, "lean": [38, 24], "length": [0.09, 0.12, 0.04], "flat": 0.7, "again": 0 },
                                             twigs that branch off: the first, the longest and the last one's length; 1: all in the picture's plane;
                                             how many each of them bears itself
          "crowd": 1,                        above 1 the nodes stand closer to one another toward the end
          "blooms": [ { "leaves": [8, 9], "many": 6, "size": 0.022, "stalk": 0.006 }, ... ],     flowers or fruit on the outer nodes: which of `leaves`
          "spine": 0.0,                      a bare, sharp end so long
          "joint": 0.0,                      > 0: every node is a dark joint, so much thicker than the twig (it wears the third bark)
          "ripe": 0.0,                       up to this share of its length the twig wears the second bark, a year older
          "leafless": false },               a dead twig: wood only
        { "slot": ..., "grows": "shreds", "twig": 0.12, "tuft": [0, 4], "leaves": [5, 6] } ] }      strips of bark that hang; which of `leaves` a piece takes
                                             ("grows": "plume": a panicle of flower heads: "leaves" are its heads, "leaf" their length, "node" from one to the next on its twigs)

Needs Python 3 with numpy, opencv-python and pillow.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compose_shoots import LEAVES, OVER, Leaf, Picture, filled, half, smooth, to_srgb, tube, unit

GOLDEN = np.radians(137.508)
Z = np.float64([0, 0, 1])


def turned(v, axis, angle):
    """v turned about a unit axis"""
    c, s = np.cos(angle), np.sin(angle)
    return v * c + np.cross(axis, v) * s + axis * (v @ axis) * (1 - c)


def beside(d):
    """a unit vector across d, in the picture's plane if it can be"""
    s = np.cross(d, Z)
    n = np.linalg.norm(s)
    return s / n if n > 0.05 else unit(np.cross(d, [0, 1.0, 0]))


def blade(leaf, long, foot, d, face, arch, fold, rows=9, twist=0.0):
    """a leaf in space: held at `foot`, reaching along `d`, its upper side toward `face`; it curves away from that side by `arch` radians and turns about itself by `twist`"""
    f = unit(face - d * (face @ d))
    k = long / leaf.h
    t = np.linspace(0, 1, rows + 1)
    a = arch * smooth(t * 0.6 + 0.2 * t ** 2) / smooth(0.8)
    way = d * np.cos(a)[:, None] - f * np.sin(a)[:, None]
    up = f * np.cos(a)[:, None] + d * np.sin(a)[:, None]
    line = foot + np.concatenate([np.zeros((1, 3)), np.cumsum((way[1:] + way[:-1]) / 2, 0)]) * (long / rows)
    side = np.cross(way, up)
    if twist:
        c, q = np.cos(twist * t)[:, None], np.sin(twist * t)[:, None]
        side, up = side * c + up * q, up * c - side * q
    across = np.r_[np.linspace(0, leaf.mid, 3), np.linspace(leaf.mid, leaf.w, 3)[1:]]
    x = (across - leaf.mid) * k
    P = line[:, None] + side[:, None] * (x * np.cos(fold))[None, :, None] + up[:, None] * (np.abs(x) * np.sin(fold))[None, :, None]
    uv = np.stack(np.broadcast_arrays(across[None], ((1 - t) * leaf.h)[:, None]), -1)
    over, along = np.gradient(P, axis=1), np.gradient(P, axis=0)
    return P, uv, unit(np.cross(over, along))


def rod(line, radius, bark, long):
    """a twig as the strip of it that is seen, round, wearing a piece of bark `long` metres long"""
    P, _, N = tube(line, 1, 1, 7)
    P = line[:, None] + (P - line[:, None]) * np.asarray(radius)[:, None, None]
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    v = (1 - run / max(long, run[-1])) * bark.h
    uv = np.stack(np.broadcast_arrays(np.linspace(0, 1, 7)[None] * (bark.w - 1) + 0.5, v[:, None]), -1)
    return P, uv, N


class Twig:
    """everything on one piece, in metres: its foot at the origin, growing toward +y, seen from +z; a list of (number, points, map places, normals, what they wear)"""

    def __init__(self, piece, recipe, wears):
        self.k = {'bend': 8, 'crook': 3, 'width': [0.003, 0.0014], 'bare': 0.08, 'grows': 'tufts', 'node': 0.0075, 'leaf': 0.02, 'leaf_var': 0.18, 'tuft': [4, 7], 'spread': 16,
                  'lean': [48, 12], 'spine': 0, 'joint': 0, 'leafless': False, 'thin': 0.6, **piece}
        self.rng = np.random.default_rng(piece.get('seed', 1))
        self.shape = {'arch': 14, 'fold': 10, 'roll': 40, **recipe.get('blade', {}), **piece.get('blade', {})}
        self.leaves, self.old, self.young, self.barks, self.long = wears['leaves'], wears['old'], wears['young'], wears['barks'], wears['long']
        share = np.float64(wears['share'])
        self.share = share / share.sum()
        self.dying, self.sprouting = recipe.get('old') or {}, recipe.get('young') or {}
        if 'leaves' in piece:                                                           # (only these of them)
            self.leaves, self.old, self.young, self.share = [self.leaves[i] for i in piece['leaves']], [], [], np.ones(len(piece['leaves'])) / len(piece['leaves'])
        self.parts, self.spots = [], []
        if self.k['grows'] in ('shreds', 'plume'):
            getattr(self, self.k['grows'])()
        else:
            self.axis(np.zeros(3), np.float64([0, 1, 0]), self.k['twig'], self.k['width'], self.k.get('sides'), 0, self.rng.uniform(0, 7))
            for b in piece.get('blooms', []):
                self.bloom(b, wears['leaves'])

    def place(self, q):
        """where a node stands that would stand at q were they all as far apart: closer together toward the end (`crowd`, 1: evenly)"""
        return 1 - (1 - q) ** self.k.get('crowd', 1)

    def add(self, shape, wears):
        self.parts.append((len(self.parts), *shape, wears))

    def axis(self, foot, d, long, width, sides, order, spin):
        """one twig: its wood, its leaves, and the twigs that branch off it"""
        k, rng = self.k, self.rng
        many = max(2, int(round(long / k['node'])))
        steps = 4 * many
        # it curves one way as a whole and veers a little at every node
        bow, axis = np.radians(k['bend']) * rng.uniform(-1.2, 1.2), unit(np.cross(d, unit(rng.normal(0, 1, 3) * [0.35, 0.35, 1])))
        if order and d[1] < 0.98:                                                       # (a side twig curves up toward the light)
            axis, bow = unit(np.cross(d, [0, 1.0, 0])), np.radians(k['bend']) * rng.uniform(0.6, 2.2)
        ways, at, veer = [], d, None
        for i in range(steps):
            if i % 4 == 0:
                veer = unit(np.cross(at, unit(rng.normal(0, 1, 3)))), np.radians(k['crook']) * rng.normal(0, 1)
            at = turned(turned(at, axis, bow / steps), veer[0], veer[1] / 4)
            ways.append(at)
        ways = np.float64(ways)
        line = foot + np.concatenate([np.zeros((1, 3)), np.cumsum(ways, 0) * (long / steps)])
        ts = np.linspace(0, 1, steps + 1)
        radius = np.interp(ts, [0, 1], np.float64(width) / 2)
        spine = min(k['spine'], 0.6 * long)
        if spine:
            radius = radius * np.clip((1 - ts) * long / spine, 0.12, 1)
        on = lambda t: np.array([np.interp(t, ts, line[:, c]) for c in range(3)])
        way = lambda t: ways[min(steps - 1, int(t * steps))]
        joints = k['joint'] > 0
        if joints:                                                                      # (swollen a little at every node)
            nodes = self.place(np.arange(many + 1) / many)
            near = np.abs(ts[:, None] - nodes[None]).min(1) * long
            radius = radius * (1 + k['joint'] * np.exp(-(near / 0.0012) ** 2))
        old = min(len(self.barks) - 1, (1 if width[0] > 0.0026 or k['leafless'] else 0) if len(self.barks) > 1 else 0)
        old = k.get('wood', old)
        ripe = int(round(k.get('ripe', 0) * steps)) if order == 0 else 0                 # (so far up it is a year older)
        if ripe:
            self.add(rod(line[:ripe + 1], radius[:ripe + 1], self.barks[1], self.long[1]), self.barks[1])
        self.add(rod(line[ripe:], radius[ripe:], self.barks[0 if ripe else old], self.long[0 if ripe else old]), self.barks[0 if ripe else old])
        if joints and len(self.barks) > 2:                                              # the dark, gummy ring at each of them
            for q in self.place(np.arange(1, many) / many):
                e = 0.0011 / long
                bit = np.float64([on(np.clip(q + s * e, 0, 1)) for s in (-1, -0.4, 0.4, 1)])
                r = np.interp(q, ts, radius) * 1.04
                self.add(rod(bit, [r * 0.93, r * 1.12, r * 1.12, r * 0.93], self.barks[2], self.long[2]), self.barks[2])
        if not k['leafless']:
            end = 1 - spine / long
            getattr(self, k['grows'])(on, way, long, many, end, order, spin, np.interp(0.5, ts, radius))
        if sides:
            self.branch(on, way, long, width, sides, order, spin, many)

    def branch(self, on, way, long, width, s, order, spin, many):
        k, rng, count = self.k, self.rng, s['count']
        first, longest, last = s['length']
        peak, lean, flat = s.get('peak', 0.35), s.get('lean', [40, 25]), s.get('flat', 0.7)
        paired = k['grows'] != 'tufts'
        hand = rng.integers(2) * 2 - 1
        for i in range(count):
            q = (i // 2 if paired else i) / max(1, (count - 1) // 2 if paired else count - 1)
            t = s.get('from', 0.15) + (s.get('to', 0.85) - s.get('from', 0.15)) * np.clip(q + (0 if paired else rng.uniform(-0.3, 0.3) / count), 0, 1)
            if paired:
                t = float(np.clip(self.place(round(t * many) / many), 0.02, 0.98))          # (out of a node)
            size = np.interp(q, [0, peak, 1], [first, longest, last]) * rng.uniform(0.72, 1.2)
            if rng.random() < s.get('gaps', 0):
                continue
            hand = -hand
            T, S = way(t), beside(way(t))
            U = np.cross(S, T)
            az = np.pi / 2 * hand + rng.normal(0, 1) * (1 - flat) * 1.1 + (0.35 * (1 if (i // 2) % 2 else -1) * (1 - flat) if paired else 0)
            out = S * np.sin(az) + U * np.cos(az)
            a = np.radians(np.interp(q, [0, 1], lean) + rng.normal(0, 5))
            d = unit(T * np.cos(a) + out * np.sin(a))
            thick = np.interp(t, [0, 1], width)
            w = [min(thick * 0.8, 0.0008 + size * 0.017) * k.get('thick', 1), min(width[1], 0.0011)]
            again = {**s, 'count': s.get('again', 0), 'length': [size * 0.4, size * 0.5, size * 0.25], 'from': 0.25, 'to': 0.8, 'again': 0} if s.get('again', 0) else None
            self.axis(on(t), d, size, w, again, order + 1, rng.uniform(0, 7))

    def bloom(self, b, pictures):
        """flowers, buds or fruit on some of the outer nodes, each on a stalk of its own and with its face to the light"""
        rng, taken = self.rng, []
        spots = [self.spots[i] for i in rng.permutation(len(self.spots))]
        for foot, T, out in sorted(spots, key=lambda q: -b.get('outside', 0.03) * q[0][1] / self.k['twig'] - 0.02 * rng.random() - 0.02 * abs(q[0][0]) / 0.05):
            if len(taken) >= b['many']:
                break
            if any(np.linalg.norm((foot - o)[:2]) < b['size'] * b.get('apart', 0.8) for o in taken):
                continue
            taken.append(foot)
            up = unit(out + T * 0.5 + [0, 0.35, 0.6])
            size, at = b['size'] * (1 + rng.normal(0, 0.1)), foot + up * b.get('stalk', 0.006) + [0, 0, b.get('lift', 0.004)]
            self.add(rod(np.float64([foot, (foot + at) / 2 + [0, 0, 0.001], at]), [0.0006, 0.0005, 0.0006], self.barks[0], self.long[0]), self.barks[0])
            a = rng.normal(0, b.get('turn', 0.9))
            d, face = np.float64([np.sin(a), np.cos(a), rng.normal(0, 0.15)]), unit(Z + rng.normal(0, 0.3, 3))
            leaf = pictures[int(rng.choice(b['leaves']))]
            self.add(blade(leaf, size, at - unit(d) * size * b.get('held', 0.5), unit(d), face, 0.12, 0.05), leaf)

    def shreds(self):
        """a few strips of bark that have come loose above and hang"""
        k, rng = self.k, self.rng
        for i in range(k['tuft'][1]):
            foot = np.float64([rng.normal(0, 1) * k['width'][0], abs(rng.normal(0, 1)) * 0.004, rng.normal(0, 1) * k['width'][0]])
            a, g = np.radians(k['spread']) * rng.uniform(-1, 1), rng.uniform(-0.25, 0.25)
            d, size = unit(np.float64([np.sin(a), np.cos(a), g])), k['twig'] * rng.uniform(0.45, 1)
            leaf = self.leaves[int(rng.integers(len(self.leaves)))]
            self.add(blade(leaf, size, foot, d, turned(Z, d, rng.normal(0, 0.8)), np.radians(self.shape['arch']) * rng.normal(0, 1), np.radians(self.shape['fold']), 18, np.radians(self.shape['roll']) * rng.normal(0, 1)), leaf)

    def plume(self):
        """a narrow panicle: short twigs all round a straight stalk, crowded with heads of a few millimetres"""
        k, rng, long = self.k, self.rng, self.k['twig']
        ts = np.linspace(0, 1, 40)
        bow, side = np.radians(k['bend']) * rng.uniform(-1, 1), rng.uniform(0, 7)
        line = np.stack([np.sin(bow) * long * ts ** 2 * np.cos(side) + 0.004 * long * np.sin(ts * 21 + side), long * ts, np.sin(bow) * long * ts ** 2 * np.sin(side)], -1)
        on = lambda t: np.array([np.interp(t, ts, line[:, c]) for c in range(3)])
        wood = k.get('wood', 0)
        self.add(rod(line, np.interp(ts, [0, 1], k['width']) / 2, self.barks[wood], self.long[wood]), self.barks[wood])
        first, longest, last = k['sides']['length']
        spin, n = rng.uniform(0, 7), k['sides']['count']
        for i in range(n + 1):
            t = min(1, k['bare'] + (1 - k['bare']) * max(0, (i + rng.uniform(-0.3, 0.3)) / n) ** 0.92)
            size = np.interp(t, [k['bare'], k['bare'] + 0.25, 1], [first, longest, last]) * rng.uniform(0.6, 1.25)
            az, lean = spin + GOLDEN * i + rng.normal(0, 0.3), np.radians(np.interp(t, [0, 1], k['lean']) + rng.normal(0, 5))
            d = np.float64([np.sin(lean) * np.cos(az), np.cos(lean), np.sin(lean) * np.sin(az)])
            up = unit(d + [0, 0.5, 0])
            run = on(t) + np.stack([d * size * q * (1 - 0.35 * q) + up * size * 0.35 * q * q for q in np.linspace(0, 1, 6)])
            if i < n:
                self.add(rod(run, np.linspace(0.00038, 0.00025, 6), self.barks[wood], self.long[wood]), self.barks[wood])
            many = max(1, int(round(size / k['node'])))
            for j in range(many + 1):
                if rng.random() < k.get('lost', 0) and j < many:
                    continue
                q = 0.18 + 0.82 * j / many
                foot = np.array([np.interp(q, np.linspace(0, 1, 6), run[:, c]) for c in range(3)])
                e = unit(d * 0.6 + np.float64([0, 0.7, 0]) + rng.normal(0, 0.55, 3))
                self.one(foot, e, unit(Z + rng.normal(0, 0.45, 3)), k['leaf'] * (1 + rng.normal(0, k['leaf_var'])), 0.5)

    def one(self, foot, d, face, long, t=0.5, roll=None, kind=None):
        """a leaf; now and then one that has died, the more the nearer to the twig's foot"""
        rng, b = self.rng, self.shape
        which = int(rng.choice(len(self.leaves), p=self.share)) if kind is None else kind
        chance = self.dying.get('share', 0) + self.dying.get('foot', 0) * max(0, 1 - t / 0.35) ** 1.5
        fresh = self.sprouting.get('tip', 0) * smooth((t - 0.55) / 0.45)
        leaf = (self.old if self.old and rng.random() < chance else self.young if self.young and rng.random() < fresh else self.leaves)[which]
        face = turned(face, d, np.radians(b['roll'] if roll is None else roll) * rng.normal(0, 1))
        self.add(blade(leaf, long, foot, d, face, np.radians(b['arch']) * rng.uniform(-0.3, 1.8), np.radians(b['fold']) * rng.uniform(0.3, 1.6)), leaf)

    def tufts(self, on, way, long, many, end, order, spin, r):
        """out of every node a leaf, and out of its axil a tuft of smaller ones; at the end the youngest, close together"""
        k, rng = self.k, self.rng
        for i in range(many + 1):
            t = k['bare'] * (1 if order == 0 else 0.5) + (1 - k['bare'] * (1 if order == 0 else 0.5)) * min(1, (i + rng.uniform(-0.25, 0.25)) / many)
            t, last = float(np.clip(t, 0, 1)), i == many
            T, foot = way(min(t, 0.999)), on(t)
            S = beside(T)
            U = np.cross(S, T)
            az = spin + GOLDEN * i + rng.normal(0, 0.25)
            out = S * np.sin(az) + U * np.cos(az)
            lean = np.radians(np.interp(t, [0, 0.7, 1], [k['lean'][0], 0.5 * sum(k['lean']), k['lean'][1]]) + rng.normal(0, 5))
            young = np.interp(t, [0, 0.12, 0.8, 1], [0.75, 1, 0.95, 0.72])
            size = k['leaf'] * young * (1 + rng.normal(0, k['leaf_var']))
            d = unit(T * np.cos(lean) + out * np.sin(lean))
            foot = foot + out * r * 0.6
            self.one(foot, d, T - d * (T @ d) + 1e-3 * Z, size, t)
            n = int(rng.integers(k['tuft'][0], k['tuft'][1] + 1)) + (3 if last else 0)
            axis = unit(T * np.cos(lean * 0.62) + out * np.sin(lean * 0.62))
            for j in range(n):
                a, g = np.radians(k['spread']) * rng.uniform(0.35, 1.35) * (1.25 if last else 1), GOLDEN * j + rng.uniform(0, 7)
                X = unit(np.cross(axis, out + 1e-3))
                e = unit(axis * np.cos(a) + (X * np.sin(g) + np.cross(X, axis) * np.cos(g)) * np.sin(a))
                self.one(foot + e * 0.0008, e, T - e * (T @ e) + 1e-3 * Z, size * np.clip(rng.normal(0.72, 0.17), 0.38, 1.05), t)

    def pairs(self, on, way, long, many, end, order, spin, r):
        """at every node two leaves across from one another, each of two leaflets joined at the foot and spread like wings"""
        k, rng = self.k, self.rng
        for i in range(max(1, int(round(many * k['bare']))) if order == 0 else 1, many + 1):
            t, last = float(self.place(min(1, i / many))), i == many
            T, foot = way(min(t, 0.999)), on(t)
            S = beside(T)
            U = np.cross(S, T)
            self.spots.append((foot, T, S * (1 if i % 2 else -1)))
            az = spin + np.pi / 2 * (i % 2) * 0.8 + rng.normal(0, 0.25)
            for h in (0, 1):
                if not last and rng.random() < k.get('lost', 0.1):
                    continue
                out = S * np.sin(az + np.pi * h) + U * np.cos(az + np.pi * h)
                lean = np.radians(np.interp(t, [0, 1], k['lean']) * rng.uniform(0.8, 1.25))
                d = unit(T * np.cos(lean) + out * np.sin(lean))
                size = k['leaf'] * (1 + rng.normal(0, k['leaf_var'])) * (rng.uniform(0.6, 0.85) if last else np.interp(t, [0, 0.4, 1], [0.95, 1.05, 0.85]))
                face = unit(T - d * (T @ d) + rng.normal(0, 0.3, 3))
                wide, side = np.radians(k['spread']) * rng.uniform(0.75, 1.2) * (0.6 if last else 1), np.cross(d, unit(face - d * (face @ d)))
                for w in (-1, 1):
                    e = unit(d * np.cos(wide) + side * w * np.sin(wide))
                    # (the two stand up from one another as a book half open)
                    self.one(foot + out * r * 0.7, e, unit(face - side * w * 0.55), size, t, kind=(0 if w > 0 else 1) + 2 * int(rng.integers(int((self.share > 0).sum()) // 2)))

    def bundles(self, on, way, long, many, end, order, spin, r):
        """at every node, on either side, a bundle of narrow leaves on a short spur; the twig runs on into a bare point"""
        k, rng = self.k, self.rng
        for i in range(max(1, int(round(many * k['bare']))), many + 1):
            t = float(self.place(i / many)) * end
            T, foot = way(min(t, 0.999)), on(t)
            S = beside(T)
            U = np.cross(S, T)
            self.spots.append((foot, T, S * (1 if i % 2 else -1)))
            az = spin + np.pi / 2 * (i % 2) + rng.normal(0, 0.3)
            for h in (0, 1):
                if rng.random() < k.get('lost', 0.12):
                    continue
                out = S * np.sin(az + np.pi * h) + U * np.cos(az + np.pi * h)
                lean = np.radians(np.interp(t, [0, 1], k['lean']) + rng.normal(0, 8))
                d = unit(T * np.cos(lean) + out * np.sin(lean))
                spur = rng.uniform(0.0008, k.get('spur', 0.004))
                tip = foot + out * r * 0.8 + d * spur
                self.add(rod(np.float64([foot, foot * 0.5 + tip * 0.5, tip]), [0.0008, 0.00075, 0.0007], self.barks[0], self.long[0]), self.barks[0])
                for j in range(int(rng.integers(k['tuft'][0], k['tuft'][1] + 1))):
                    a, g = np.radians(k['spread']) * np.sqrt((j + 0.4) / k['tuft'][1]) * rng.uniform(0.8, 1.25), GOLDEN * j + rng.uniform(0, 1)
                    X = unit(np.cross(d, T + 1e-3))
                    e = unit(d * np.cos(a) + (X * np.sin(g) + np.cross(X, d) * np.cos(g)) * np.sin(a))
                    self.one(tip, e, d - e * (d @ e) + 1e-3 * Z, k['leaf'] * np.clip(rng.normal(1 - 0.25 * (1 - j / k['tuft'][1]) * 0.5, k['leaf_var']), 0.45, 1.4), t)


def pictured(parts, piece, recipe):
    """the maps of one piece at the size of its slot (linear colour, alpha, normal, roughness, light let through), and its width and length (m)"""
    pts = np.concatenate([p[1].reshape(-1, 3) for p in parts])
    wide, top = np.abs(pts[:, 0]).max() * 1.012, pts[:, 1].max() * 1.006
    w, h, margin = piece['slot'][2], piece['slot'][3], recipe.get('margin', 10)
    scale = min((w - 2 * margin) / (2 * wide), (h - 2 * margin) / top)                    # pixels a metre
    pw, ph, k = int(round(2 * wide * scale)), int(round(top * scale)), scale * OVER
    big, tone, rng = Picture(pw * OVER, ph * OVER), {'vary': 0.1, 'under': 1.0, 'shade': 0.5, **recipe.get('tone', {})}, np.random.default_rng(piece.get('seed', 1) + 77)
    small, fits = [], {}
    for i, P, uv, N, leaf in parts:
        Q = np.stack([(P[..., 0] + wide) * k, (top - P[..., 1]) * k, P[..., 2] * k], -1)
        size = int(np.linalg.norm(np.diff(Q.mean(1), axis=0), axis=1).sum() / 12) * 12 + 12
        one = fits.get((id(leaf), size)) or fits.setdefault((id(leaf), size), leaf.scaled(size))
        small.append(one)
        big.draw(i, Q, uv * [one.w / leaf.w, one.h / leaf.h], N, one.alpha)
    seen = big.id >= 0
    H, W = seen.shape
    rgb, rough, through, normal = np.zeros((H * W, 3), np.float32), np.full(H * W, 0.8, np.float32), np.zeros(H * W, np.float32), np.zeros((H * W, 3), np.float32)
    ids, place, facing, across = big.id.ravel(), big.uv.reshape(-1, 2), big.n.reshape(-1, 3), big.t.reshape(-1, 3)
    order = np.argsort(ids, kind='stable')
    first = np.searchsorted(ids[order], np.arange(len(parts) + 1))
    for i, leaf in enumerate(small):
        value, warm = 1 + rng.uniform(-1, 1) * tone['vary'], rng.uniform(-1, 1) * tone['vary'] * 0.5
        at = order[first[i]:first[i + 1]]
        if not len(at):
            continue
        u, v = np.clip(place[at, 0] - 0.5, 0, leaf.w - 1.001), np.clip(place[at, 1] - 0.5, 0, leaf.h - 1.001)
        x, y = u.astype(int), v.astype(int)
        fx, fy = (u - x)[:, None], (v - y)[:, None]
        read = lambda m: (lambda m: (m[y, x] * (1 - fx) + m[y, x + 1] * fx) * (1 - fy) + (m[y + 1, x] * (1 - fx) + m[y + 1, x + 1] * fx) * fy)(m.reshape(leaf.h, leaf.w, -1))
        n = unit(facing[at])
        back = n[:, 2:] < 0
        n = np.where(back, -n, n)
        t = across[at]
        t = unit(t - n * (t * n).sum(-1, keepdims=True))
        m = read(leaf.normal)
        # (the leaf's own relief: x across it, y toward its tip; from beneath it is the same relief from behind)
        normal[at] = unit(t * m[:, :1] * np.where(back, -1, 1) + unit(np.cross(n, t)) * m[:, 1:2] + n * np.maximum(m[:, 2:3], 0.2))
        c = read(leaf.rgb) * np.float32([value * (1 + warm), value, value * (1 - warm)])
        rgb[at] = np.where(back, c * tone['under'], c)
        rough[at], through[at] = read(leaf.rough)[:, 0], read(leaf.through)[:, 0]
    rgb, normal, rough, through = rgb.reshape(H, W, 3), normal.reshape(H, W, 3), rough.reshape(H, W), through.reshape(H, W)
    # down to the picture: the mean of the samples that hit something
    cover = seen.astype(np.float32)
    down = lambda m: cv2.resize(m, (pw, ph), interpolation=cv2.INTER_AREA)
    alpha = down(cover)
    whole = np.maximum(alpha, 1e-6)
    mean = lambda m: down(m * (cover[..., None] if m.ndim == 3 else cover)) / (whole[..., None] if m.ndim == 3 else whole)
    # how much of the sky the leaves above leave a place: what stands higher around it, out to three centimetres
    z = np.where(seen, big.z, -1e6)[OVER // 2::OVER, OVER // 2::OVER].astype(np.float32) / OVER
    shade, dirs, reach = np.zeros((ph, pw), np.float32), 10, tone.get('reach', [0.004, 0.01, 0.025])
    for r in reach:
        d = max(1.0, r * scale)
        for a in np.arange(dirs) / dirs * 2 * np.pi + r * 100:
            higher = cv2.warpAffine(z, np.float32([[1, 0, np.cos(a) * d], [0, 1, np.sin(a) * d]]), (pw, ph), flags=cv2.INTER_NEAREST, borderValue=-1e6) - z
            shade += smooth(higher / (1.1 * d)) / (dirs * len(reach))
    dim = np.clip(1 - tone['shade'] * 1.6 * cv2.GaussianBlur(shade, (0, 0), 1.0), 0.35, 1)[..., None]
    return {'rgb': mean(rgb) * dim, 'alpha': alpha, 'normal': unit(mean(normal)), 'rough': mean(rough), 'through': mean(through)}, 2 * wide, top


def main():
    args = sys.argv[1:]
    preview = args.pop(args.index('--preview') + 1) if '--preview' in args else None
    only = [int(v) for v in args.pop(args.index('--only') + 1).split(',')] if '--only' in args else None
    recipe = json.load(open(args[0], encoding='utf-8'))
    tone, atlas = recipe.get('tone', {}), recipe['from']
    worn = lambda q, mean: Leaf({'of': q.get('of', atlas), 'uv': q['uv'], 'narrow': q.get('narrow')}).graded(mean, tone.get('even', 0))
    wears = dict(leaves=[worn(q, q.get('mean', recipe['mean'])) for q in recipe['leaves']], share=[q.get('share', 1) for q in recipe['leaves']],
                 old=[worn(q, recipe['old']['mean']) for q in recipe['leaves']] if recipe.get('old') else [], young=[worn(q, recipe['young']['mean']) for q in recipe['leaves']] if recipe.get('young') else [],
                 barks=[worn(q, q['mean']) for q in recipe['bark']], long=[q.get('long', 0.05) for q in recipe['bark']])
    S = recipe.get('size', 2048)
    rgb, alpha = np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.float32)
    normal, rough, through = np.zeros((S, S, 3), np.float32) + np.float32([0, 0, 1]), np.full((S, S), 0.7, np.float32), np.zeros((S, S), np.float32)
    said = []
    for i, piece in enumerate(recipe['pieces']):
        if only and i not in only:
            continue
        maps, width, length = pictured(Twig(piece, recipe, wears).parts, piece, recipe)
        h, w = maps['alpha'].shape
        x, y, sw, sh = piece['slot']
        x0, y0 = x + (sw - w) // 2, y + sh - recipe.get('margin', 10) - h                  # its foot at the slot's lower edge
        box = np.s_[y0:y0 + h, x0:x0 + w]
        rgb[box], alpha[box], normal[box], rough[box], through[box] = maps['rgb'], maps['alpha'], maps['normal'], maps['rough'], maps['through']
        on = maps['alpha'] > 0.5
        said.append({'piece': i, 'uv': [round(v, 5) for v in (x0 / S, 1 - (y0 + h) / S, (x0 + w) / S, 1 - y0 / S)], 'widthRatio': round(width / length, 4), 'length_m': round(length, 3),
                     'cover': round(float(maps['alpha'].mean()), 3), 'mean_linear': [round(float(v), 4) for v in maps['rgb'][on].mean(0)]})
        print(json.dumps(said[-1]), flush=True)
    rgb = filled(rgb, alpha)
    byte = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
    if not only:
        stem = os.path.join(LEAVES, recipe.get('out', recipe['name'] + '_twigs'))
        Image.fromarray(np.dstack([byte(to_srgb(rgb)), byte(alpha)])).save(stem + '_albedo.png', optimize=True)
        Image.fromarray(byte(normal * 0.5 + 0.5)).save(stem + '_normal.png', optimize=True)
        Image.fromarray(byte(half(rough, alpha))).save(stem + '_roughness.png', optimize=True)
        Image.fromarray(byte(half(through * (alpha > 0.02), alpha))).save(stem + '_translucency.png', optimize=True)
    if preview:
        light = np.clip(normal @ unit(np.float32([-0.5, 0.5, 0.7])), 0, 1)[..., None]
        ground = np.float32([0.05, 0.055, 0.06])
        lit = rgb * (0.22 + 1.0 * light) * alpha[..., None] * 1.6 + ground * (1 - alpha[..., None])
        Image.fromarray(byte(to_srgb(lit))).save(preview, quality=92)


if __name__ == '__main__':
    main()
