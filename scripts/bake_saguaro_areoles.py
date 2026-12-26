"""The saguaro's spine rows (Carnegiea gigantea): the line of areoles down every rib, as an atlas that repeats up the rib.

    blender -b --factory-startup --python scripts/bake_saguaro_areoles.py -- [--size 2048] [--out assets/leaves] [--draft]
                                                                              [--only front_old,profile_old] [--occlusion]

(--factory-startup keeps user add-ons out of the background run; point BLENDER_USER_RESOURCES at an empty folder so the
factory preferences never touch your own.) An areole is a small cushion of felt with a star of spines; a rib carries one
every two or three centimetres, all along its crest. Two rows are modelled here at true size, and each is drawn from the
front and in profile. Writes assets/leaves/saguaro_areoles_albedo.png (alpha: coverage), _normal.png (green up),
_roughness.png and _translucency.png, square. Up in the picture is up the plant; from bottom to top it covers 0.32 m of
rib and repeats. Four columns of equal width, from the left:

  0  front, young     looking straight at the crest from outside, 0.12 m wide, the crest line in the middle
  1  front, old
  2  profile, young   the row from the side, 0.08 m high: the crest line along the left edge, outwards to the right
  3  profile, old

young: the upper plant and the arms. Pale, woolly cushions, some with a dark scar where a flower has dropped off; thin
cream-coloured spines spread all round and longer golden ones, reddish brown towards their points, standing out. old: the
lower trunk. The felt is ash-grey on top and black with dirt below, the cushions stand on dark cork that has grown into a
line along the crest; the spines are fewer and stouter, slate-dark to bleached, their feet black, one in six broken. Both
rows have their areoles at the same heights, in front view and profile, so a plant can change from one to the other along
a rib without a cushion moving.

How it is made: every spine is a tapering, slightly bowed needle of its own length, colour and direction; every cushion
wears thousands of curled hairs drawn together in tufts; the cork is a carved strip that joins its own end. Sizes, colours
and the way the spines lie are measured on photographs of living plants; none is copied into the maps. What reaches over
the top of the picture comes in again at the bottom. An orthographic camera draws bare colour, surface direction, roughness
and how much light passes, at four times the size, averaged down (a spine is two to seven texels wide), and the colours run
on under the empty texels so that smaller copies stay clean. No light is in the colour.
--occlusion also writes _occlusion.png: how much of the sky within a centimetre each point sees between the rib and the
other spines. --only draws just those columns and leaves the others empty, --draft makes them a quarter of the size: for a
look, and unless --out names a folder they go to the system's temporary one.
"""
import bpy, math, sys, pathlib, tempfile
import numpy as np
import OpenImageIO as oiio

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from fruit_bake_lib import setup, principled, noise
from bake_joshua_panicles import unit, step, mix, lumps, fill

ROOT = pathlib.Path(__file__).resolve().parents[1]
NAME = 'saguaro_areoles'
TALL, WIDE, DEEP = .32, .12, .08                    # metres: the rib's length in the atlas, a front's width, a profile's height
AREOLES = 14                                        # to a row
GAP = 14                                            # texels that stay empty at a column's edges (of 512)
TIP = .00009                                        # half the thickness a needle's point keeps: about one texel
TAU = 2 * math.pi
DOWN = -math.pi / 2
X, Z = np.array([1.0, 0, 0]), np.array([0, 0, 1.0])
COLUMNS = ('front_young', 'front_old', 'profile_young', 'profile_old')


# ---- colours (linear reflectance); a spine's with its roughness and how much light passes ----------------------------
IVORY, STRAW, GOLD = (.640, .555, .400, .50, .85), (.590, .445, .245, .48, .80), (.500, .315, .130, .46, .68)
AMBER, RUST, SEPIA = (.350, .180, .072, .48, .46), (.165, .070, .038, .50, .24), (.055, .030, .022, .52, .10)
BLUSH, ASH = (.560, .375, .275, .50, .55), (.470, .440, .410, .62, .38)
SOOT, SLATE, IRON = (.015, .014, .016, .74, .02), (.027, .024, .027, .78, .03), (.066, .060, .064, .80, .05)
TAUPE, ROSE, BONE = (.172, .128, .118, .78, .11), (.345, .238, .212, .74, .18), (.530, .475, .465, .72, .26)
CORK, CORK_DARK, CORK_PALE = (.066, .057, .052), (.021, .019, .019), (.240, .205, .178)
WOOL, WOOL_AGED, WOOL_DEEP = (.660, .615, .540), (.430, .405, .372), (.330, .250, .168)
FELT, FELT_DEEP, FELT_DIRT = (.470, .458, .462), (.150, .138, .136), (.048, .043, .044)
SCAR, SCAR_RIM = (.020, .014, .011), (.115, .075, .050)


# ---- the model: parts as arrays --------------------------------------------------------------------------------------
class Model:
    """A row's parts, gathered one by one. Every point carries its colour and roughness, how much light passes there, how
    strong the grain is, and its place in the grain. spines: how long and thick each one is, and whether it is broken."""

    def __init__(self):
        self.P, self.C, self.M, self.G, self.Q, self.n = [], [], [], [], [], 0
        self.hair, self.hair_r, self.hair_c, self.hair_n, self.spines = [], [], [], [], []

    def sheet(self, P, C, grain, depth, closed=True, again=True):
        """A grid of points (rows, points, 3), rows running along the part; C: colour, roughness, light passing. closed:
        the last point of a row joins the first. again: drawn once more a tile up or down where it reaches past an end."""
        m, k = P.shape[:2]
        i = np.arange(m * k).reshape(m, k); j = np.roll(i, -1, 1)
        if not closed:
            i, j = i[:, :-1], j[:, :-1]
        q = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4)
        C = np.broadcast_to(C, (m, k, 5)).reshape(-1, 5); P = P.reshape(-1, 3)
        for up in (-TALL, 0, TALL) if again else (0,):
            if P[:, 2].max() + up > -.02 and P[:, 2].min() + up < TALL + .02:
                self.P.append(P + Z * up); self.C.append(C[:, :4]); self.G.append(grain.reshape(-1, 3)); self.Q.append(q + self.n); self.n += m * k
                self.M.append(np.stack([C[:, 4], np.full(m * k, depth), np.zeros(m * k), np.zeros(m * k)], 1))

    def hairs(self, P, radius, C, N):
        """Hairs (hairs, points, 3) with a radius and a colour along them; N: the way the cushion under each one faces."""
        for up in (-TALL, 0, TALL):
            if P[..., 2].max() + up > -.02 and P[..., 2].min() + up < TALL + .02:
                self.hair.append(P + Z * up); self.hair_r.append(np.broadcast_to(radius, P.shape[:2])); self.hair_c.append(np.broadcast_to(C, P.shape[:2] + (5,)))
                self.hair_n.append(np.broadcast_to(N[:, None], P.shape))

    def objects(self, name, material):
        """The finished meshes and hairs, in the scene."""
        P, Q = np.vstack(self.P), np.vstack(self.Q)
        me = bpy.data.meshes.new(name)
        me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype(np.float32).ravel())
        me.loops.add(4 * len(Q)); me.loops.foreach_set('vertex_index', Q.astype(np.int32).ravel())
        me.polygons.add(len(Q)); me.polygons.foreach_set('loop_start', np.arange(0, 4 * len(Q), 4, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(Q), 4, np.int32))
        me.polygons.foreach_set('use_smooth', np.ones(len(Q), bool))
        for what, a in (('col', self.C), ('more', self.M)):
            me.attributes.new(what, 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.vstack(a).astype(np.float32).ravel())
        me.attributes.new('grain', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.vstack(self.G).astype(np.float32).ravel())
        me.update()
        H, C = np.concatenate(self.hair), np.concatenate(self.hair_c).reshape(-1, 5); n, k = H.shape[:2]
        hc = bpy.data.hair_curves.new(name + '_wool'); hc.add_curves([k] * n)
        hc.attributes['position'].data.foreach_set('vector', H.astype(np.float32).ravel())
        hc.attributes.new('radius', 'FLOAT', 'POINT').data.foreach_set('value', np.concatenate(self.hair_r).astype(np.float32).ravel())
        hc.attributes.new('col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', C[:, :4].astype(np.float32).ravel())
        hc.attributes.new('more', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', (C[:, 4:] * [1, 0, 0, 0] + [0, 0, 1, 0]).astype(np.float32).ravel())      # (the third: this is a hair)
        hc.attributes.new('lean', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.concatenate(self.hair_n).astype(np.float32).ravel())
        out = [bpy.data.objects.new(name, me), bpy.data.objects.new(name + '_wool', hc)]
        for o in out:
            o.data.materials.append(material); bpy.context.scene.collection.objects.link(o)
        return out


def along(t, stops):
    """Colour, roughness and light passing at the places t (0 the foot, 1 the point) between stops (place, the five)."""
    at = [s[0] for s in stops]
    return np.stack([np.interp(t, at, [s[1][k] for s in stops]) for k in range(5)], -1)


def blend(a, b, f):
    return tuple(np.asarray(a) * (1 - f) + np.asarray(b) * f)


def needle(model, rng, at, way, length, thick, stops, bow=.03, keep=1.0, depth=.16):
    """A spine from `at` along `way`: thickest at its foot, which is swollen, and tapering ever faster to a point. bow: how
    far it leaves the straight line by its end (a share of its length); keep: how much of it is left, if it has broken."""
    m, k = 30, 12
    way = unit(np.asarray(way, float)); a = unit(np.cross(X if abs(way[2]) > .9 else Z, way)); b = np.cross(way, a)
    q = rng.uniform(0, TAU); a, b = a * math.cos(q) + b * math.sin(q), b * math.cos(q) - a * math.sin(q)
    t = np.linspace(0, 1, m) ** 1.15 * keep
    line = at + way * (t * length)[:, None] + a * (bow * length * t * t)[:, None] + b * (.3 * bow * length * np.sin(math.pi * t))[:, None]
    r = np.maximum(thick / 2 * (1 - .30 * t - .70 * t ** 2.6), TIP) * (1 + .32 * np.exp(-(t * length / .0011) ** 2))
    th = TAU * np.arange(k) / k
    out = a * np.cos(th)[:, None] + b * np.sin(th)[:, None]
    # no spine is quite round: two or three flat sides run down it
    r = r[:, None] * (1 + .11 * np.cos(2 * th + rng.uniform(0, TAU)) + .06 * np.cos(3 * th + rng.uniform(0, TAU)))
    P = line[:, None] + out[None] * r[..., None]
    C = np.repeat(along(t, stops)[:, None], k, 1)
    place = np.stack([np.repeat(np.cos(th)[None], m, 0), np.repeat(np.sin(th)[None], m, 0), np.repeat((t * length)[:, None], k, 1)], -1)
    C[..., :3] *= (math.exp(rng.normal(0, .09)) * (1 + .5 * depth * lumps(place * [.0012, .0012, 1], .004, int(rng.integers(1 << 30)))))[..., None]
    C[..., 4] *= np.clip(.0007 / thick, .65, 1.1)   # a stout one lets less through
    if keep < 1:                                    # splintered, the break paler than the skin
        P[-1] += way * rng.normal(0, .45 * thick, k)[:, None] * (1 - keep * .5)
        C[-1] = C[-1] * .4 + np.array([.24, .19, .155, .85, .05]) * .6
    end = P[-1].mean(0) + way * (0 if keep < 1 else 1.5 * TIP)
    P = np.concatenate([P, np.repeat(end[None, None], k, 1)]); C = np.concatenate([C, C[-1:]])
    place = np.concatenate([place, place[-1:]]) * [1.1, 1.1, 260] + rng.uniform(0, 90, 3)
    model.sheet(P, C, place, depth); model.spines.append((length * keep, thick, keep < 1))


# ---- the cushions ----------------------------------------------------------------------------------------------------
def facing(rng, nod, roll):
    """An areole's own right, up and outward directions; it looks a little up or down, and to one side."""
    o = unit(np.array([math.sin(rng.normal(0, roll)), -1, math.sin(rng.normal(.04, nod))]))
    u = unit(Z - o * (Z @ o))
    return np.stack([np.cross(u, o), u, o])


def heading(face, side, lean):
    """The direction `lean` radians off the areole's outward axis, towards `side` (0 right, pi/2 up)."""
    return np.array([math.cos(side) * math.sin(lean), math.sin(side) * math.sin(lean), math.cos(lean)]) @ face


def seat(at, face, size, side, f, sink=.0009):
    """A spine's place on a cushion: f of the way out to its rim, towards `side`, its foot sunk into the wool."""
    return at + np.array([size[0] * f * math.cos(side), size[1] * f * math.sin(side), size[2] * math.sqrt(max(0, 1 - f * f)) - sink]) @ face


def wool(model, rng, at, face, size, count, long, thick, tuft, loose, tint, pit=None):
    """A cushion: a flat dome (centre `at`; size: its half width, half height and rise) and `count` hairs rooted all over
    it, curled and drawn together in tufts of about `tuft`, some of them loose. tint(place, tufts): the colour deep in the
    wool and at the hairs' ends, for the places on the dome (right, up and out, each -1..1) and the hairs' tufts. pit: the
    place and size (right, up, radius) of a dark scar without wool, where a flower has dropped off."""
    turns = rng.uniform(0, TAU, 2)
    def shape(e):                                   # no cushion is quite round
        a, r = np.arctan2(e[..., 1], e[..., 0]), np.hypot(e[..., 0], e[..., 1])
        return e * size * (1 + r * (.09 * np.cos(2 * a + turns[0]) + .07 * np.cos(3 * a + turns[1])))[..., None]
    el, az = np.linspace(-.25, math.pi / 2, 16)[:, None], (TAU * np.arange(40) / 40)[None]
    e = np.stack([np.cos(el) * np.cos(az), np.cos(el) * np.sin(az), np.broadcast_to(np.sin(el), (16, 40))], -1)
    P = at + (shape(e) * (1 + .05 * lumps(e, .9, int(rng.integers(1 << 30))))[..., None]) @ face
    deep, _ = tint(e.reshape(-1, 3), np.zeros(e.size // 3, int))
    model.sheet(P, np.concatenate([deep * .8, np.broadcast_to([.95, 0], (len(deep), 2))], -1).reshape(16, 40, 5), P * 900, .25)

    e = unit(rng.normal(size=(count, 3))); e[:, 2] = np.abs(e[:, 2]) * 1.12 - .12
    if pit:
        r = np.linspace(1.2, 0, 9)[:, None]; x, y = pit[0] + pit[2] * r * np.cos(az), pit[1] + pit[2] * r * np.sin(az)
        d = np.stack([x, y, np.sqrt(np.clip(1 - x * x - y * y, 0, 1)) + .05], -1); d[..., 2] += .05 * lumps(d, .25, int(rng.integers(1 << 30)))
        P = at + shape(d) @ face
        model.sheet(P, np.concatenate([np.broadcast_to(mix(SCAR, SCAR_RIM, step(.55, 1.1, r[:, 0]))[:, None], P.shape), np.broadcast_to([.90, 0], P.shape[:2] + (2,))], -1), P * 1500, .40)
        e = e[(np.hypot(e[:, 0] - pit[0], e[:, 1] - pit[1]) > pit[2] * (1 + .15 * lumps(e, .5, int(rng.integers(1 << 30))))) | (e[:, 2] < .1)]; count = len(e)
    root = at + shape(e) @ face; N = unit((e / size) @ face)
    lead = rng.choice(count, max(4, count // tuft), replace=False)
    mine = np.concatenate([((root[i:i + 500, None] - root[lead][None]) ** 2).sum(-1).argmin(1) for i in range(0, count, 500)])
    free = rng.random(count) < loose
    toward = unit(N[lead] + .60 * rng.normal(size=(len(lead), 3)))[mine]
    toward = np.where(free[:, None], unit(N + .8 * rng.normal(size=(count, 3))), unit(toward + .24 * rng.normal(size=(count, 3))))
    ln = long * np.exp(rng.normal(0, .25, count)) * np.where(free, 1.35, 1) * np.exp(rng.normal(0, .22, len(lead)))[mine]
    end = root + (root[lead][mine] - root) * np.where(free, 0, .66)[:, None] + toward * ln[:, None]
    f = np.linspace(0, 1, 7)
    a = unit(np.cross(toward, rng.normal(size=(count, 3)))); b = np.cross(toward, a)
    turn, ph = rng.uniform(.5, 1.7, (count, 1)) * TAU, rng.uniform(0, TAU, (count, 1))
    curl = a[:, None] * (np.cos(turn * f + ph) - np.cos(ph))[..., None] + b[:, None] * (np.sin(turn * f + ph) - np.sin(ph))[..., None]
    H = root[:, None] + (end - root)[:, None] * f[None, :, None] + curl * (.13 * ln)[:, None, None]
    deep, tips = tint(e, np.where(free, len(lead), mine))
    C = deep[:, None] + (tips - deep)[:, None] * step(.05, .85, f)[None, :, None]
    model.hairs(H, thick / 2 * np.linspace(1, .55, 7)[None], np.concatenate([C, np.broadcast_to([.95, .05], (count, 7, 2))], -1), N)


# ---- the rows --------------------------------------------------------------------------------------------------------
def spots(seed):
    """Where a row's areoles sit: how high, and how far beside the crest line. The spacing is uneven, as it is on a rib."""
    rng = np.random.default_rng(seed)
    gap = rng.uniform(.80, 1.22, AREOLES); gap *= TALL / gap.sum()
    z = np.cumsum(gap) - gap[0] * .5
    return np.stack([.0011 * np.sin(TAU * 2 * z / TALL + 1.0) + rng.normal(0, .0005, AREOLES), np.zeros(AREOLES), z], 1)


def bowed(rng, usual):
    """How far a spine is bowed: mostly a little, one in twelve a good deal."""
    return rng.uniform(.13, .26) if rng.random() < .08 else abs(rng.normal(0, usual))


def young_row(model, at, seed):
    """Pale wool, thin cream spines spread all round, longer golden ones with reddish-brown points standing out."""
    rng = np.random.default_rng(seed); scarred = rng.permutation(len(at)) < 4
    for p, scar in zip(at, scarred):
        face = facing(rng, .12, .11); p = p - face[2] * .0004
        grown, age = rng.uniform(.86, 1.12), rng.uniform(0, 1) ** 1.2
        size = np.array([rng.uniform(.0039, .0049), rng.uniform(.0035, .0048), rng.uniform(.0028, .0036)]) * grown
        pit = (rng.uniform(-.25, .25), rng.uniform(-.45, .20), rng.uniform(.24, .36)) if scar else None
        pale = np.array(blend(WOOL, WOOL_AGED, age)); own = np.exp(rng.normal(0, .15, 4000)); own[-1] = 1; patch = int(rng.integers(1 << 30))

        def tint(e, tuft):
            f = np.clip(.42 + .30 * lumps(e, .8, patch), .1, .8)[:, None]         # the depth of the wool is tan here, grey there
            tone = own[np.minimum(tuft, 3999)][:, None] * np.exp(rng.normal(0, .06, len(e)))[:, None]
            return (pale * .62 * (1 - f) + np.array(WOOL_DEEP) * f) * tone, pale * 1.06 * tone
        wool(model, rng, p, face, size, 8500, .00130, .000026, 34, .12, tint, pit)

        count, spare, bald = int(rng.integers(12, 17)), rng.uniform(0, TAU), rng.uniform(0, TAU)
        for i in range(count):                      # the radial ones, spread flat, thinned out on one side
            a = spare + TAU * (i + rng.normal(0, .33)) / count
            if rng.random() < .04 + .45 * max(0, math.cos(a - bald)) ** 4:
                continue
            ln = grown * .0142 * (1 + .22 * abs(math.cos(a)) - .16 * math.sin(a)) * math.exp(rng.normal(0, .22))
            lean = math.radians(rng.uniform(55, 88) - 4 * abs(math.sin(a))); kind = rng.random(); e = rng.uniform(.60, .86)
            if kind < .60 - .3 * age:
                st = [(0, blend(IVORY, STRAW, .5)), (.12, IVORY), (e, blend(IVORY, STRAW, rng.uniform(0, .5))), (1, AMBER)]
            elif kind < .90 - .2 * age:
                st = [(0, STRAW), (.45, blend(STRAW, GOLD, rng.uniform(.2, 1))), (e + .1, AMBER), (1, RUST)]
            else:                                   # an older one, its foot dark
                st = [(0, SOOT), (.0022 / ln, blend(SLATE, ASH, .5)), (.0045 / ln, ASH), (.85, ASH), (1, AMBER)]
            needle(model, rng, seat(p, face, size, a, rng.uniform(.58, .95)), heading(face, a, lean), ln, rng.uniform(.00044, .00066), st, bowed(rng, .065), depth=.14)
        inner, spare = int(rng.integers(8, 13)), rng.uniform(0, TAU)
        for i in range(inner):                      # a second ring, standing up more
            a = spare + TAU * (i + rng.normal(0, .30)) / inner; e = rng.uniform(.38, .70)
            ln = grown * rng.uniform(.0165, .0330) * (1 - .10 * math.sin(a)); lean = math.radians(rng.uniform(26, 64))
            st = [(0, blend(STRAW, BLUSH, rng.uniform(0, .6))), (.10, STRAW), (e - .15, blend(GOLD, STRAW, rng.uniform(0, .7))), (e + .12, blend(AMBER, RUST, rng.uniform(0, 1))), (1, RUST)]
            needle(model, rng, seat(p, face, size, a, rng.uniform(.30, .68)), heading(face, a, lean), ln, rng.uniform(.00064, .00090), st, bowed(rng, .045), depth=.16)
        middle = int(rng.integers(4, 7))
        for i in range(middle):                     # the central ones: long, outwards and a little down
            lean = math.radians(rng.uniform(12, 38) if i == 0 else abs(rng.normal(0, 19)) + 5)
            a = DOWN + rng.normal(0, .45) if i == 0 else rng.uniform(0, TAU)
            way = heading(face, a, lean) - Z * rng.uniform(.0, .22)
            ln = grown * (rng.uniform(.038, .060) if i == 0 else rng.uniform(.024, .046)); d = rng.uniform(.00088, .00115) if i == 0 else rng.uniform(.00072, .00100)
            e, kind = rng.uniform(.24, .54), rng.random()
            if kind < .60 - .1 * age:
                st = [(0, blend(STRAW, BLUSH, rng.uniform(.2, .9))), (.07, blend(STRAW, IVORY, rng.uniform(0, .5))), (e - .10, blend(STRAW, GOLD, rng.uniform(.2, 1))), (e + .10, blend(AMBER, RUST, rng.uniform(.2, .9))), (.86, RUST), (1, blend(RUST, SEPIA, .5))]
            elif kind < .84 - .2 * age:             # a dark band, and paler again beyond it
                st = [(0, blend(BLUSH, STRAW, .4)), (.08, STRAW), (e - .12, GOLD), (e, SEPIA), (e + .14, blend(RUST, SEPIA, .4)), (e + .26, blend(AMBER, BLUSH, .5)), (.90, AMBER), (1, RUST)]
            else:                                   # an older one, bleached beyond its dark foot
                st = [(0, SOOT), (.0035 / ln, blend(SLATE, ASH, .3)), (.0075 / ln, ASH), (.8, blend(ASH, BLUSH, .5)), (1, RUST)]
            keep = rng.uniform(.45, .85) if rng.random() < .05 else 1.0
            foot = [(rng.uniform(0, TAU), rng.uniform(0, .45)) for _ in range(12)]
            foot = next((q for q in foot if not pit or math.hypot(q[1] * math.cos(q[0]) - pit[0], q[1] * math.sin(q[0]) - pit[1]) > pit[2] * 1.15), foot[0])      # (none in the scar)
            needle(model, rng, seat(p, face, size, *foot, .0012), way, ln, d, st, bowed(rng, .035), keep, .18)


def cork(model, rng, at, broad, high):
    """What the cushions stand on in an old row: dark, cracked cork, as broad as each cushion under it, running out below
    it into a thin seam along the crest that joins them, here and there broken off. A strip that closes on itself."""
    z, v = np.arange(-.012, TALL + .012, .0001), np.linspace(-1, 1, 96)
    seed = int(rng.integers(1 << 20))
    def ripple(p, size, k, count=12):               # as lumps(), with whole waves to the tile, so that its ends meet
        r = np.random.default_rng(seed + k); w = unit(r.normal(size=(count, 3))) * (TAU / size) * r.uniform(.6, 1.3, (count, 1))
        w[:, 2] = np.round(w[:, 2] * TALL / TAU) * TAU / TALL
        return np.sin(p @ w.T + r.uniform(0, TAU, count)).sum(-1) / math.sqrt(count) * .8
    up = np.stack([0 * z, 0 * z, z], -1)            # the crest line; moved aside, the same waves give other values
    w = np.clip(.0006 + .0011 * ripple(up, .034, 0) + .0005 * ripple(up, .009, 1), 0, .0019); h = .8 * w
    for p, b, t in zip(at, broad, high):
        d = (z - p[2] + TALL / 2) % TALL - TALL / 2
        body = np.where(d > 0, np.exp(-np.abs(d / .0056) ** 3.2), np.exp(-np.abs(d / rng.uniform(.0072, .0094)) ** rng.uniform(1.7, 2.6)))
        w, h = np.maximum(w, b * body), np.maximum(h, t * .75 * body)
    ends = lambda a: np.concatenate([a[-1:] - Z * TALL, a, a[:1] + Z * TALL])
    mid = np.interp(z, ends(at)[:, 2], ends(at)[:, 0]) + .0006 * ripple(up, .025, 2)
    x = v * w[:, None] * (1 + np.where(v > 0, .20 * ripple(up + X * .01, .0040, 3)[:, None] + .05 * ripple(up + X * .03, .0015, 4)[:, None], .20 * ripple(up - X * .05, .0040, 3)[:, None] + .05 * ripple(up - X * .09, .0015, 4)[:, None]))
    rise = h[:, None] * (1 - np.abs(v) ** 2.4) ** .6
    q = np.stack(np.broadcast_arrays(x, 0.0, z[:, None]), -1)
    crack = np.zeros_like(x)
    for _ in range(90):                             # it splits across, less often along
        c, tilt, off, half, wide = rng.uniform(0, TALL), rng.normal(0, .35), rng.uniform(-.0040, .0040), rng.uniform(.0008, .0036), rng.uniform(.00010, .00022)
        d = (z[:, None] - c + tilt * x + .0003 * np.sin(x * 2600 + c * 900) + TALL / 2) % TALL - TALL / 2
        crack = np.maximum(crack, rng.uniform(.3, 1) * np.exp(-(d / wide) ** 2) * (1 - step(half * .5, half, np.abs(x - off))))
    for i in range(5):
        c = ((i - 2) * .0015 + .0009 * ripple(up + X * i, .014, 5))[:, None]
        crack = np.maximum(crack, .8 * np.exp(-((x - c) / .00014) ** 2) * step(-.1, .5, ripple(up + X * (i + .5), .010, 6))[:, None])
    relief = .00042 * ripple(q, .0036, 7) + .00020 * ripple(q, .0014, 8) + .00008 * ripple(q, .0006, 9)
    P = np.stack([mid[:, None] + x, .0003 - rise - (relief - .0006 * crack) * step(0, .0010, rise), q[..., 2]], -1)
    c = mix(CORK_DARK, CORK, np.clip(.40 + .30 * ripple(q, .0050, 10) + .6 * relief / .0004, 0, 1)) * (1 - .72 * crack)[..., None]
    rim = step(.70, .97, np.abs(v) + .16 * ripple(q, .0024, 11)) * np.clip(.45 + .60 * ripple(q, .011, 12), 0, 1)
    c = mix(c, CORK_PALE, rim * .8)                 # where it meets the green skin its edge is pale
    model.sheet(P, np.concatenate([c, np.broadcast_to([.93, 0], c.shape[:2] + (2,))], -1), q * 1500, .34, closed=False, again=False)


def old_row(model, at, seed):
    """Felt that is ash-grey on top and black with dirt below, on cork that has grown into a line; slate-dark to bleached
    spines with black feet, the lower ones pressed down along the rib in a fan, about one in six broken off."""
    rng = np.random.default_rng(seed)
    broad, high = rng.uniform(.0038, .0055, len(at)), rng.uniform(.0026, .0043, len(at))
    cork(model, rng, at, broad, high)
    felted = rng.permutation(np.concatenate([rng.uniform(.75, 1.1, len(at) - 6), rng.uniform(.08, .40, 6)]))     # how pale each one's felt still is
    for p, b, t, left in zip(at, broad, high, felted):
        face = facing(rng, .10, .12)
        grown = rng.uniform(.84, 1.12)
        lost = rng.uniform(.30, .50) if rng.random() < .12 else rng.uniform(0, .10)                 # here and there an areole has shed many
        size = np.array([b, b * rng.uniform(1.0, 1.22), t]); p = p + face[1] * rng.uniform(0, .0012) - face[2] * .0003
        own = np.exp(rng.normal(0, .20, 4000)) * np.where(rng.random(4000) < .07, .45, 1); patch, edge = int(rng.integers(1 << 30)), rng.uniform(-.25, .45)

        def tint(e, tuft):
            pale = left * step(edge - .28, edge + .30, e[:, 1] + .30 * lumps(e, .75, patch) + .12 * e[:, 2])
            tone = own[np.minimum(tuft, 3999)][:, None] * np.exp(rng.normal(0, .08, len(e)))[:, None]
            return mix(FELT_DIRT, FELT_DEEP, pale) * tone, mix(FELT_DIRT, FELT, pale) * tone
        wool(model, rng, p, face, size, 9500, .00068, .000030, 22, .06, tint)

        def spine(a, f, lean, ln, thick, dark, snap):
            if rng.random() < lost:
                return
            black = rng.uniform(.0014, .0040) / ln; pick = rng.random()
            if pick < dark:                         # slate, sometimes paler towards the point
                body = blend(SLATE, IRON, rng.uniform(0, 1)); outer = blend(body, blend(IRON, TAUPE, rng.uniform(0, 1)), rng.uniform(.1, 1)); point = blend(outer, SOOT, rng.uniform(.2, .8))
            elif pick < dark + (1 - dark) * .52:    # brown with a flush of pink
                body = blend(TAUPE, IRON, rng.uniform(0, .6)); outer = blend(TAUPE, ROSE, rng.uniform(0, 1)); point = RUST
            else:                                   # bleached
                body = blend(ROSE, BONE, rng.uniform(.2, 1)); outer = blend(BONE, ROSE, rng.uniform(0, .5)); point = blend(RUST, ROSE, rng.uniform(0, .6))
            st = [(0, SOOT), (black * .6, blend(SOOT, SLATE, .6)), (min(.4, black * 1.8), body), (.55, blend(body, outer, .6)), (.84, outer), (1, point)]
            keep = rng.uniform(.30, .82) if rng.random() < snap else 1.0
            needle(model, rng, seat(p, face, size, a, f), heading(face, a, math.radians(lean)), grown * ln, thick, st, bowed(rng, .055), keep, .50)

        fan = int(rng.integers(10, 15))
        for k in range(fan):                        # the lower half: a fan of dark ones in several ranks, the outermost closest to the rib
            f = rng.uniform(.45, 1.0)
            spine(DOWN + (2 * (k + .5) / fan - 1) * 1.75 + rng.normal(0, .16), f, min(88, rng.normal(46 + 36 * f, 6)), rng.uniform(.0130, .0330), rng.uniform(.00062, .00096), .84, .15)
        for _ in range(int(rng.integers(1, 4))):    # long ones hanging down over the next areole
            spine(DOWN + rng.normal(0, .30), rng.uniform(.30, .80), rng.uniform(56, 82), rng.uniform(.0260, .0440), rng.uniform(.00085, .00112), .60, .16)
        for side in (0, math.pi):                   # to either side: long, more of them pale
            for _ in range(int(rng.integers(1, 4))):
                spine(side + rng.normal(.05 - side * .04, .36), rng.uniform(.55, .92), rng.uniform(48, 82), rng.uniform(.0230, .0440), rng.uniform(.00086, .00115), .34, .14)
        for _ in range(int(rng.integers(4, 7))):    # upwards and out
            spine(-DOWN + rng.normal(0, .60), rng.uniform(.25, .75), rng.uniform(20, 60), rng.uniform(.0180, .0400), rng.uniform(.00080, .00108), .40, .16)
        for _ in range(int(rng.integers(3, 5))):    # the central ones: outwards and down
            spine(DOWN + rng.normal(0, .60), rng.uniform(.05, .45), rng.uniform(12, 50), rng.uniform(.0320, .0580), rng.uniform(.00100, .00125), .48, .26)


def rib():
    """The rib the row stands on: seen by the occlusion, not by the camera."""
    x = np.linspace(-.05, .05, 61); z = np.array([-.06, TALL + .06])
    P = np.stack(np.broadcast_arrays(x[None], (.0225 * (1 - np.cos(x / .05 * math.pi)))[None] + .0002, z[:, None]), -1).reshape(-1, 3)
    me = bpy.data.meshes.new('rib'); me.from_pydata(P.tolist(), [], [(i, i + 1, i + 62, i + 61) for i in range(60)])
    o = bpy.data.objects.new('rib', me); bpy.context.scene.collection.objects.link(o); o.visible_camera = False
    return o


# ---- drawing it ------------------------------------------------------------------------------------------------------
def surface():
    """The one material of a row: it can show the bare colour, the way the surface faces, or roughness, light passing and
    occlusion together, always as light of its own, so that nothing else falls on it."""
    m, nt, n, l, _ = principled('areole')
    def attribute(name):
        a = n.new('ShaderNodeAttribute'); a.attribute_name = name
        return a
    def vector(op, a, b):
        v = n.new('ShaderNodeVectorMath'); v.operation = op; l.new(a, v.inputs[0])
        if op == 'SCALE':
            l.new(b, v.inputs['Scale']) if hasattr(b, 'links') else setattr(v.inputs['Scale'], 'default_value', b)
        elif b is not None:
            l.new(b, v.inputs[1]) if hasattr(b, 'links') else setattr(v.inputs[1], 'default_value', b)
        return v.outputs['Vector']
    def math_node(op, a, b, c=0.0):
        q = n.new('ShaderNodeMath'); q.operation = op
        for i, x in enumerate((a, b, c)):
            l.new(x, q.inputs[i]) if hasattr(x, 'links') else setattr(q.inputs[i], 'default_value', x)
        return q.outputs['Value']
    col, more, grain, lean = (attribute(k) for k in ('col', 'more', 'grain', 'lean'))
    part = n.new('ShaderNodeSeparateColor'); l.new(more.outputs['Color'], part.inputs['Color'])
    g = noise(n, 1.0, 4.0, .62); l.new(grain.outputs['Vector'], g.inputs['Vector'])
    tone = math_node('MULTIPLY_ADD', math_node('MULTIPLY_ADD', g.outputs['Fac'], 4.0, -2.0), part.outputs['Green'], 1.0)      # (the noise keeps within .25 of its middle)
    geo = n.new('ShaderNodeNewGeometry')
    # a hair faces partly its own way, partly the way its cushion does (`lean`, which only hairs have)
    way = vector('NORMALIZE', vector('ADD', vector('SCALE', geo.outputs['Normal'], .42), vector('SCALE', lean.outputs['Vector'], .58)), None)
    ao = n.new('ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = .010
    open_ = math_node('ADD', ao.outputs['AO'], math_node('MULTIPLY', math_node('SUBTRACT', 1.0, ao.outputs['AO']), math_node('MULTIPLY', part.outputs['Blue'], .6)))      # (hairs shade one another; the wool as a whole is open)
    data = n.new('ShaderNodeCombineColor'); l.new(col.outputs['Alpha'], data.inputs['Red']); l.new(part.outputs['Red'], data.inputs['Green']); l.new(open_, data.inputs['Blue'])
    for name, sock in (('albedo', vector('SCALE', col.outputs['Color'], tone)), ('normal', vector('ADD', vector('SCALE', way, .5), (.5, .5, .5))), ('data', data.outputs['Color'])):
        e = n.new('ShaderNodeEmission'); e.name = name; l.new(sock, e.inputs['Color'])
    return m


def draw(material, what, view, tall_px, wide, samples, folder):
    """The scene as the camera sees it: premultiplied colour and coverage, the top row first."""
    nt = material.node_tree
    nt.links.new(nt.nodes[what].outputs[0], next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL').inputs['Surface'])
    scene = bpy.context.scene; r = scene.render
    cam = bpy.data.objects.get('eye')
    if cam is None:
        cam = bpy.data.objects.new('eye', bpy.data.cameras.new('eye')); scene.collection.objects.link(cam); scene.camera = cam
        cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'VERTICAL'; cam.data.clip_start, cam.data.clip_end = .01, 2.0
    cam.data.ortho_scale = TALL
    if view == 'front':                             # from outside, the plant's up is up
        cam.location, cam.rotation_euler = (0, -1, TALL / 2), (math.pi / 2, 0, 0)
    else:                                           # from the row's left, so that outwards runs to the right
        cam.location, cam.rotation_euler = (-1, -wide / 2, TALL / 2), (math.pi / 2, 0, -math.pi / 2)
    r.resolution_x, r.resolution_y, r.resolution_percentage = round(tall_px * wide / TALL), tall_px, 100
    r.film_transparent = True; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '32'
    c = scene.cycles; c.samples = samples; c.use_adaptive_sampling = False; c.use_denoising = False; c.max_bounces = 0; c.pixel_filter_type = 'BOX'
    scene.cycles_curves.shape = 'THICK'; scene.cycles_curves.subdivisions = 2
    r.filepath = str(pathlib.Path(folder) / f'{what}.exr'); bpy.ops.render.render(write_still=True)
    return oiio.ImageBuf(r.filepath).get_pixels(oiio.FLOAT)[..., :4]


def run_on(px, cover):
    """A column's values carried on under its empty texels: for four texels beside a spine the spine's own, farther off the
    mean of what is near, round over top and bottom. Neither a blend at an edge nor a smaller copy mixes in anything else."""
    w = np.where(cover > .004, cover, 0); px = np.where(w[..., None] > 0, px, 0)
    for _ in range(4):
        total, sum_ = np.zeros_like(w), np.zeros_like(px)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            near = np.roll(w, (dy, dx), (0, 1)) * (1 if dy == 0 or dx == 0 else .7)
            total += near; sum_ += np.roll(px, (dy, dx), (0, 1)) * near[..., None]
        new = (w == 0) & (total > 0)
        px[new] = sum_[new] / total[new][:, None]; w[new] = 1e-4                    # (counts as filled, but weighs nothing against real cover)
    return fill(np.tile(px, (1, 4, 1)), np.tile(w, (1, 4)))[:, :px.shape[1]]


def column(material, name, size, over, samples, folder):
    """One column of the atlas at its final size: colour, coverage, surface direction, roughness, light passing, occlusion."""
    view = name.split('_')[0]; wide = WIDE if view == 'front' else DEEP; w = size // 4
    out = {}
    for what in ('albedo', 'normal', 'data'):
        px = draw(material, what, view, size * over, wide, samples, folder)
        a = px.reshape(size, over, w, px.shape[1] // w, 4).mean((1, 3))
        cover = np.clip(a[..., 3], 0, 1); out[what] = a[..., :3] / np.maximum(a[..., 3:], 1e-6)
    x, y, z = np.moveaxis(out['normal'] * 2 - 1, -1, 0)                                         # the world's; to right, up, towards the eye
    out['normal'] = np.stack([x, z, -y] if view == 'front' else [-y, z, -x], -1)
    keep = GAP * size // 2048
    edges = np.concatenate([cover[:, :keep if view == 'front' else 0], cover[:, w - keep:]], 1)
    if edges.max() > 0:
        raise SystemExit(f'{name}: something reaches into the empty edge of its column')
    px = run_on(np.concatenate([out['albedo'], out['normal'], out['data']], -1), cover)
    n = px[..., 3:6]; n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6); n[..., 2] = np.maximum(n[..., 2], .02)
    return np.clip(px[..., :3], 0, 1), cover, n / np.linalg.norm(n, axis=-1, keepdims=True), px[..., 6:9]


def write(path, a):
    """An image of 0..1 values as an 8-bit PNG: colour kept where alpha is nothing, and nothing in the file but the picture
    (a colour-space tag on a normal map could make a loader convert it)."""
    a = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); a = a[..., None] if a.ndim == 2 else a
    spec = oiio.ImageSpec(a.shape[1], a.shape[0], a.shape[2], oiio.UINT8)
    spec.attribute('oiio:UnassociatedAlpha', 1); spec.attribute('png:compressionLevel', 9)
    if a.shape[2] == 4:
        spec.alpha_channel = 3
    out = oiio.ImageOutput.create(str(path)); out.open(str(path), spec); out.write_image(a); out.close()
    raw = path.read_bytes(); keep, at = [raw[:8]], 8
    while at < len(raw):
        n = int.from_bytes(raw[at:at + 4], 'big') + 12
        if raw[at + 4:at + 8] in (b'IHDR', b'IDAT', b'IEND'):
            keep.append(raw[at:at + n])
        at += n
    path.write_bytes(b''.join(keep))
    print(f'[areoles] {path}  {a.shape[1]} x {a.shape[0]}  {path.stat().st_size / 1e6:.2f} MB')


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    def option(name, default):
        return argv[argv.index(name) + 1] if name in argv else default
    draft = '--draft' in argv
    size = int(option('--size', 512 if draft else 2048)); wanted = option('--only', ','.join(COLUMNS)).split(','); over, samples = (2, 6) if draft else (4, 16)
    look = pathlib.Path(tempfile.gettempdir()) / NAME                                           # (a draft or a part never lands on the finished maps by itself)
    out = pathlib.Path(option('--out', str(look if draft or '--only' in argv else ROOT / 'assets' / 'leaves')))
    setup()
    material = surface(); rib()
    at = spots(11)
    print('[areoles] heights of the areoles, as shares of the atlas from the bottom:', ' '.join(f'{v:.4f}' for v in at[:, 2] / TALL))
    rows = {}
    for age, make in (('young', young_row), ('old', old_row)):
        model = Model(); make(model, at, 5)
        rows[age] = model.objects(age, material)
        long, thick, broken = np.array(model.spines).T
        print(f'[areoles] {age}: {len(long)} spines on {AREOLES} areoles, {long.min() * 1000:.0f} to {long.max() * 1000:.0f} mm long ({long.mean() * 1000:.0f} on average), '
              f'{thick.min() * 1000:.2f} to {thick.max() * 1000:.2f} mm thick, {broken.sum():.0f} of them broken; {sum(len(h) for h in model.hair)} hairs', flush=True)
    w = size // 4
    maps = {k: np.zeros((size, size) + (() if c == 1 else (c,)), np.float32) for k, c in (('albedo', 4), ('normal', 3), ('roughness', 1), ('translucency', 1), ('occlusion', 1))}
    maps['normal'][:] = (0, 0, 1)
    with tempfile.TemporaryDirectory() as folder:
        for i, name in enumerate(COLUMNS):
            if name not in wanted:
                continue
            for age, objects in rows.items():
                for o in objects:
                    o.hide_render = age != name.split('_')[1]
            col, cover, n, data = column(material, name, size, over, samples, folder)
            s = np.s_[:, i * w:(i + 1) * w]
            maps['albedo'][s] = np.concatenate([np.where(col <= .0031308, col * 12.92, 1.055 * np.maximum(col, 1e-6) ** (1 / 2.4) - .055), cover[..., None]], -1)
            maps['normal'][s] = n; maps['roughness'][s], maps['translucency'][s], maps['occlusion'][s] = np.moveaxis(data, -1, 0)
            mean = (col * cover[..., None]).sum((0, 1)) / cover.sum()
            print(f'[areoles] {name}: covers {cover.mean() * 100:.1f} % ({(cover > .4).mean() * 100:.1f} % above an alpha of 0.4), mean linear colour {mean.round(3)}', flush=True)
    maps['normal'] = maps['normal'] * .5 + .5
    out.mkdir(parents=True, exist_ok=True)
    for what, a in maps.items():
        if what != 'occlusion' or '--occlusion' in argv:
            write(out / f'{NAME}_{what}.png', a)


if __name__ == '__main__':
    main()
