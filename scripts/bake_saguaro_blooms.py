"""The saguaro's buds, flowers and fruit, and the holes woodpeckers leave in it (Carnegiea gigantea), one by one.

    blender -b --factory-startup --python scripts/bake_saguaro_blooms.py -- [--size 2048] [--out assets/fruits]
                                                                             [--only flower_a,hole_b] [--draft]

(--factory-startup keeps user add-ons out of the background run; point BLENDER_USER_RESOURCES at an empty folder so the
factory preferences never touch your own. A draft or a part goes to the temporary folder unless --out says otherwise.)
Writes assets/fruits/saguaro_blooms.glb, one material and one texture set shared by 24 nodes, <piece>_lod0 / _lod1 /
_lod2, and saguaro_blooms.json with their sizes and triangle counts. Metres, real size, the origin where the piece sits
on the skin, Y up and away from it, Z the way to the tip of the arm: that is the way the stalks bend.

- bud_a, bud_b: green buds in scales that lie over one another, broad and flat on the pale round head, narrow and fat on
  the darker stalk, with a tuft of wool here and there. a is young, b about to open and longer in the stalk.
- flower_a, flower_b: white waxy petals in two rounds about a bowl of some four thousand anthers, greenish ones under
  them, on a scaled green tube. a is a star, its petals narrow and held up, the stigma spread; b is fully out, its broad
  petals rolled back like a cushion, the stigma still closed.
- fruit_a: a closed fruit, green at the foot and red above, with small scales and cushions of felt all over it and the
  withered flower, dried black, on top.
- fruit_open: split from the top into four lobes, red and wet inside, rolled back from the dark pulp full of black
  seeds; the withered flower hangs on the tip of one.
- hole_a, hole_b: woodpeckers' holes, the mouth 7 cm wide, the hollow behind it 10 cm deep. The lip of cork thins out
  into the skin about it and goes on under that, bent to a trunk of 30 cm radius. a is old, black and cracked; b is
  younger, its lip thicker, paler and healed smooth. The skin needs an opening for them, but not for the farthest level:
  there a dark floor stands in for the hollow.

How it is made:
1. The model, whole and in detail, from formulas and chance alone (no photograph): scales that grow out from under one
   another up a spiral, petals as thick leaves with rolled and wavy edges, every anther on its thread, cork cracked into
   plates and torn. The colours were measured in photographs, beside white petals and white felt.
2. The light meshes, three levels of each, drawn from the same shapes: rings on a round body where they come nearest to
   its outline (least squares), two sheets that meet along the rim for a petal or a lobe, a dish for the stamens. Every
   level is as stout as it must be to cover what the model covers, so a change of level shows no jump in size. Nothing
   may be looked into, but for a hole from behind, inside the plant.
3. The bake: how much of the sky each point of the model sees with the whole piece in its place on the plant, kept with
   the point; then every petal and every body onto its own light mesh, all of them drawn apart, so that none shades or
   hides another.
The third map's blue channel, where glTF has the metal, tells how much light passes through: all that a white petal lets
through, less where it is greener, nothing through buds, fruit and cork. The material's metal factor is 0, so a viewer
that knows nothing of this shows no metal.
"""
import bpy, math, json, sys, pathlib, tempfile
import numpy as np
import OpenImageIO as oiio

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from fruit_bake_lib import setup, principled, noise
from bake_joshua_panicles import (unit, step, mix, lumps, spline, frames, looks, show, occlude, fill, pack, dots, cells, seen_from_behind,
                                  finished_material, Clay, Low, Atlas, PASSES)

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'fruits'
NAME = 'saguaro_blooms'
TAU = 2 * math.pi
GOLDEN = math.pi * (3 - math.sqrt(5))
SINK = .006                                         # a piece goes on this far below the origin, into the felt it grows from

# ---- colours (linear reflectance), measured beside white petals and white felt in the same light ----------------------
HEAD, TUBE, DEEP, RIM, RUDDY = (.335, .395, .120), (.150, .212, .054), (.070, .118, .028), (.500, .510, .190), (.330, .105, .060)
WHITE, CHALK, LIME, SEPAL = (.800, .795, .745), (.700, .705, .480), (.560, .620, .270), (.330, .390, .095)
ANTHER, ANTHER_PALE, HAIR, THROAT = (.700, .420, .165), (.800, .545, .285), (.690, .520, .270), (.200, .112, .040)
STIGMA, WOOL = (.820, .780, .580), (.700, .665, .600)
LEAFY, LEAFY_PALE, ROSE, CORAL, DOT = (.185, .240, .062), (.300, .330, .110), (.430, .078, .066), (.440, .170, .080), (.500, .480, .240)
CRIMSON, PULP, PITH, SEED_BLACK = (.560, .024, .058), (.270, .008, .020), (.640, .330, .300), (.012, .010, .011)
CHAR, UMBER, STRAW = (.026, .019, .015), (.080, .052, .034), (.250, .175, .105)
SOOT, SLATE, TAN, PALE, HOLLOW = (.030, .027, .028), (.095, .088, .087), (.245, .192, .152), (.440, .395, .350), (.008, .006, .0055)


# ---- the model: what a piece is made of ------------------------------------------------------------------------------
SKIN, PETAL, GRAIN, DRY, FLESH, SHINY, CORK = range(7)                      # the surfaces
NET = [1.0]                                         # how fine the models' nets are (a draft's are coarser)


def eased(x, stops):
    """Values along a piece between stops (place, value), its corners rounded."""
    at, v = np.array(stops, float).T
    q = np.linspace(at[0], at[-1], 241); y = np.interp(q, at, v)
    for _ in range(36):
        y[1:-1] = (y[:-2] + 2 * y[1:-1] + y[2:]) / 4
    return np.interp(x, q, y)


def murmur(P, size, seed, octaves=3):
    """Soft noise in space, about -1..1: patches some `size` metres across, and finer ones within them."""
    g = np.random.default_rng(seed); T = g.random((64, 64, 64)) * 2 - 1; q = P / size + g.uniform(0, 64, 3); out, much = np.zeros(P.shape[:-1]), 1.0
    for _ in range(octaves):
        i = np.floor(q).astype(int); f = q - i; f = f * f * f * (f * (6 * f - 15) + 10); a, b = i % 64, (i + 1) % 64; part = 0
        for k in range(8):
            c = [b[..., d] if k >> d & 1 else a[..., d] for d in range(3)]; w = [f[..., d] if k >> d & 1 else 1 - f[..., d] for d in range(3)]
            part = part + T[c[0], c[1], c[2]] * w[0] * w[1] * w[2]
        out += part * much; much *= .5; q = q * 2.03 + 17.3
    return out * 1.35


class Round:
    """A round body about a bent middle line. zr: the distance along the line and the radius there, from the foot to the
    top. Its points stand in rows, evenly up its outline, and columns, evenly about it."""

    def __init__(self, line, zr, rows, columns):
        rows, columns = max(int(rows * NET[0]), 60), max(int(columns * NET[0]), 8); p = spline([(r, 0, z) for z, r in zr], rows)
        self.r, self.z = np.maximum(p[:, 0], 1e-6), p[:, 2]
        self.s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(self.r), np.diff(self.z)))]); self.length = self.s[-1]
        self.dr, self.dz = np.gradient(self.r, self.s), np.gradient(self.z, self.s)
        n = np.hypot(self.dr, self.dz); self.dr, self.dz = self.dr / n, self.dz / n
        self.line = spline(line, 500); self.at = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(self.line, axis=0), axis=1))]); self.f = frames(self.line)
        self.th = TAU * np.arange(columns) / columns
        self.up = np.zeros((rows, columns))          # the relief: how far each point stands off the plain body

    def frame(self, z):
        """The middle line at the distance z along it: the place, the way it runs, and two directions at right angles."""
        over = z - self.at[-1]
        c, t, a, b = (np.stack([np.interp(z, self.at, q[:, k]) for k in range(3)], -1) for q in (self.line, *self.f))
        return c + t * np.maximum(over, 0)[..., None], t, a, b

    def around(self, z, th):
        _, _, a, b = self.frame(z)
        return a[:, None] * np.cos(th)[None, :, None] + b[:, None] * np.sin(th)[None, :, None]

    def normal(self, s, th):
        """The way the plain body faces at the distances s up its outline and the angles th."""
        z, dr, dz = (np.interp(s, self.s, q) for q in (self.z, self.dr, self.dz)); t = self.frame(z)[1]
        return unit(self.around(z, th) * dz[:, None, None] - t[:, None] * dr[:, None, None])

    def points(self):
        c, t, _, _ = self.frame(self.z); e = self.around(self.z, self.th)
        n = e * self.dz[:, None, None] - t[:, None] * self.dr[:, None, None]
        return c[:, None] + e * self.r[:, None, None] + n * self.up[..., None]

    def over(self, s, a, out):
        """Places at the distances s up its outline and the angles a, `out` metres above the relief."""
        shape = np.shape(s); s, a = np.ravel(s), np.ravel(a); r, z, dr, dz = (np.interp(s, self.s, q) for q in (self.r, self.z, self.dr, self.dz)); c, t, x, y = self.frame(z)
        e = x * np.cos(a)[:, None] + y * np.sin(a)[:, None]; i = np.clip(np.searchsorted(self.s, s), 0, len(self.s) - 1); j = np.round(a / TAU * len(self.th)).astype(int) % len(self.th)
        return (c + e * r[:, None] + (e * dz[:, None] - t * dr[:, None]) * (self.up[i, j] + np.ravel(np.broadcast_to(out, shape)))[:, None]).reshape(*shape, 3)

    def uv(self, rng):
        k = len(self.th)
        return np.stack(np.broadcast_arrays((np.arange(k + 1) / k * TAU)[None] * self.r[:, None], self.s[:, None]), -1) + rng.uniform(0, 4, 2)


def spiral(body, rng, room, first=0.0, last=1.0, jitter=.05):
    """Where scales or felt cushions sit on a body: one after the other a turn of the golden angle on, as far up as each
    needs room. room(f): how wide and how long the part of one is that shows, at the share f of the way up. Returns how
    far up each sits, at which angle, its width and its length."""
    f = body.s / body.length; w, l = room(f)
    count = np.cumsum(np.where((f >= first) & (f <= last), TAU * body.r * np.gradient(body.s) / (w * l), 0))
    n = int(count[-1]); s = np.interp(np.arange(n) + .5, count, body.s)
    return s, np.arange(n) * GOLDEN + rng.normal(0, jitter, n), np.interp(s, body.s, w), np.interp(s, body.s, l)


def scales(body, rng, place, reach=2.1, lift=.0009, crown=.0014, edge=.0006, tip=(.60, 2.2, .50)):
    """Scales that lie over one another like an artichoke's, fat and blunt, each growing out from under the ones below it
    and standing highest at its tip: the relief is set on the body. place: from spiral(); reach: how long a scale is
    against the part that shows; lift: how high a tip stands, crown: how round a back is, edge: how thick a rim (metres;
    numbers or functions of the share of the way up); tip: from where on it narrows, and how bluntly. Returns for every
    point which scale it lies on, how far up that (0..1), how far from its rim (metres) and how far off its middle line
    (-1..1)."""
    m, k = body.up.shape; H = np.zeros((m, k)); who = np.full((m, k), -1); Y, D, X = np.zeros((m, k)), np.zeros((m, k)), np.zeros((m, k))
    flat = np.clip(-body.dr, 0, 1)                  # on the crown of a dome a scale runs on across the middle
    for i, (s, a, w, l) in enumerate(zip(*place)):
        f = s / body.length; hi, cr, th = (q(f) if callable(q) else q for q in (lift, crown, edge)); hi, cr = hi * rng.uniform(.8, 1.2), cr * rng.uniform(.8, 1.2)
        L = reach * l; lo = s - .50 * L
        rows = np.nonzero((body.s > lo - (.6 * L if f > .9 else 0)) & (body.s < lo + L + .0012))[0]
        d = (body.th - a + math.pi) % TAU - math.pi
        r, q = body.r[rows][:, None], flat[rows][:, None]
        x = r * (d * (1 - q) + np.sin(d) * q); y = (body.s[rows][:, None] - lo + q * r * (1 - np.cos(d))) / L
        t = np.maximum((y - tip[0]) / (1 - tip[0]), 0); wide = w * .57 * (.80 + .20 * step(.1, .6, y)); half = wide * np.maximum(1 - t ** tip[1], 1e-6) ** tip[2]
        # its rim is where (x / wide)^p + t^q = 1; how far from that a point lies, to first order
        p = 1 / tip[2]; u = np.abs(x) / wide; steep = np.hypot(p * u ** (p - 1) / wide, tip[1] * t ** (tip[1] - 1) / ((1 - tip[0]) * L)); rim = np.clip((1 - u ** p - t ** tip[1]) / np.maximum(steep, 1e-6), -.01, .01)
        e = np.clip(rim / th, 0, 1)
        h = hi * (1.15 * np.clip(y, 0, 1) ** 1.1 - .15) + cr * (1 - np.clip(np.abs(x) / np.maximum(wide, 1e-6), 0, 1) ** 2.4) * step(0, .35, y) * (1 - .45 * y ** 2) - th * (1 - np.sqrt(1 - (1 - e) ** 2))
        h = h + 2.2 * np.minimum(rim, 0)             # beyond its rim it falls off steeply: scales meet along a clean line
        on = (rim > -.0012) & (y > 0) & (h > H[rows])
        for into, value in ((H, h), (Y, np.minimum(y, 1)), (D, rim), (X, np.clip(x / np.maximum(half, 1e-6), -1, 1)), (who, np.full(h.shape, i))):
            part = into[rows]; part[on] = value[on]; into[rows] = part
    for _ in range(2):                              # no point of the net stands out alone along a rim
        H = (np.roll(H, 1, 1) + 2 * H + np.roll(H, -1, 1)) / 4; H[1:-1] = (H[:-2] + 2 * H[1:-1] + H[2:]) / 4
    body.up += H
    return who, Y, D, X


def tufts(clay, body, rng, s, a, long_, many=26):
    """Little tufts of white wool in the angles between scales, one at each of these places (how far up, at which angle),
    their hairs combed towards the top."""
    n = len(s) * many; s = np.repeat(s, many) + rng.normal(0, .00022, n); a = np.repeat(a, many) + rng.normal(0, .00045, n) / np.interp(s, body.s, body.r)
    way = np.repeat(rng.normal(0, .25, n // many), many) + rng.normal(0, .60, n); g = np.linspace(0, 1, 5)
    ln = long_ * np.repeat(rng.uniform(.6, 1.3, n // many), many) * np.exp(rng.normal(0, .30, n))
    q = s[:, None] + np.cos(way)[:, None] * ln[:, None] * g; b = a[:, None] + np.sin(way)[:, None] * ln[:, None] * g / np.interp(q, body.s, body.r)
    P = body.over(q, b, .0001 + .0003 * np.sin(g * 2.6) * rng.uniform(.2, 1.6, (n, 1)))
    threads(clay, P, np.broadcast_to(.000055 * np.array([1, 1, .9, .7, .3]), (n, 5)), with_rough(np.broadcast_to(WOOL, (n, 5, 3)), .9), GRAIN, 4)


def felt_foot(clay, body, rng, high, thick):
    """The felt a piece grows out of: a ring of white wool round its foot, `high` metres up it."""
    P = body.points(); s = body.s[:, None] + .0011 * lumps(P, .004, int(rng.integers(1 << 30))) + .0006 * lumps(P, .0014, int(rng.integers(1 << 30)))
    f = (1 - step(high * .70, high * .95, s)) * np.sqrt(np.clip(1 - (s / high) ** 4, 0, 1))
    body.up = body.up * (1 - f) + f * thick * (1 + .14 * lumps(P, .0032, int(rng.integers(1 << 30))) + .08 * lumps(P, .0011, int(rng.integers(1 << 30))))
    n = 5000; q0, a0, way, ln, g = rng.uniform(high * .45, high * .93, n), rng.uniform(0, TAU, n), rng.uniform(0, TAU, n), .0015 * np.exp(rng.normal(0, .3, n)), np.linspace(0, 1, 6)
    curl = rng.normal(0, 1.6, (n, 1)) * g ** 1.2                # its loose hairs (none lower down, where the skin hides it)
    q = q0[:, None] + ln[:, None] * g * np.sin(way[:, None] + curl); b = a0[:, None] + ln[:, None] * g * np.cos(way[:, None] + curl) / np.interp(q, body.s, body.r)
    P = body.over(q, b, .0001 + .0005 * np.sin(g * 2.6) * rng.uniform(.0, 1.5, (n, 1)))
    threads(clay, P, np.broadcast_to(.00005 * np.array([1, 1, 1, .9, .7, .4]), (n, 6)), with_rough(np.repeat((np.array(WOOL) * np.exp(rng.normal(0, .10, n))[:, None])[:, None], 6, 1), .95), GRAIN, 4)
    return f


def swarm(clay, P, C, surface):
    """Many small closed pieces of one build at once: P (pieces, rings, points, 3), C (pieces, 4) or (pieces, rings, 4)."""
    n, m, k = P.shape[:3]
    C = np.broadcast_to(C[:, None] if C.ndim == 2 else C, (n, m, 4))
    i = clay.n + np.arange(n * m * k).reshape(n, m, k); j = np.roll(i, -1, 2)
    clay.P.append(P.reshape(-1, 3)); clay.C.append(np.repeat(C[:, :, None], k, 2).reshape(-1, 4)); clay.n += n * m * k
    q = np.stack([i[:, :-1], j[:, :-1], j[:, 1:], i[:, 1:]], -1).reshape(-1, 4)
    clay.Q.append(q); clay.MQ.append(np.full(len(q), surface)); clay.UQ.append(np.zeros((len(q), 4, 2)))
    for e, row in ((0, 0), (1, m - 1)):
        hub = clay.n + np.arange(n); clay.n += n
        clay.P.append(P[:, row].mean(1)); clay.C.append(C[:, row])
        a, b = (j[:, 0], i[:, 0]) if e == 0 else (i[:, -1], j[:, -1])
        t = np.stack([a, b, np.repeat(hub[:, None], k, 1)], -1).reshape(-1, 3)
        clay.T.append(t); clay.MT.append(np.full(len(t), surface)); clay.UT.append(np.zeros((len(t), 3, 2)))


def sheet(clay, P, C, UV, surface, back=False):
    """An open net of points (rows, points, 3), seen from the side where its rows run on anticlockwise, or from the back."""
    m, k = P.shape[:2]; i = clay.n + np.arange(m * k).reshape(m, k); four = lambda a: np.stack([a[:-1, :-1], a[:-1, 1:], a[1:, 1:], a[1:, :-1]], 2).reshape(-1, 4, *a.shape[2:])[:, ::-1 if back else 1]
    clay.P.append(P.reshape(-1, 3)); clay.C.append(C.reshape(-1, 4)); clay.Q.append(four(i)); clay.UQ.append(four(UV)); clay.MQ.append(np.full((m - 1) * (k - 1), surface)); clay.n += m * k


def turned(way, spin):
    """Rotations (pieces, 3, 3; columns: each piece's own x, y, z) that stand pieces built along +Z on the directions way."""
    way = unit(way); h = np.where(np.abs(way[:, 2:]) < .95, np.array([0.0, 0, 1]), np.array([1.0, 0, 0])); x = unit(np.cross(h, way)); y = np.cross(way, x)
    c, s = np.cos(spin)[:, None], np.sin(spin)[:, None]
    return np.stack([x * c + y * s, y * c - x * s, way], -1)


def grains(clay, rng, at, way, size, C, surface, m=7, k=8, rough=.12):
    """Small ellipsoids (anthers, seeds), each a little irregular. size: (pieces, 3), half width, half depth, half length."""
    n = len(at); z = np.linspace(-1, 1, m); th = TAU * np.arange(k) / k; r = np.sqrt(np.clip(1 - (z * .985) ** 2, 0, 1))
    P = np.stack([r[:, None] * np.cos(th), r[:, None] * np.sin(th), np.repeat(z[:, None], k, 1)], -1)[None] * (1 + rough * rng.normal(size=(n, m, k, 1)))
    swarm(clay, np.einsum('nij,nmkj->nmki', turned(way, rng.uniform(0, TAU, n)), P * size[:, None, None]) + at[:, None, None], C, surface)


def threads(clay, pts, radius, C, surface, k=6):
    """Thin round threads: pts (pieces, rings, 3), radius (pieces, rings), C (pieces, rings, 4)."""
    t = unit(np.gradient(pts, axis=1)); a = unit(np.cross(t, np.array([.31, .87, .39]))); b = np.cross(t, a); th = TAU * np.arange(k) / k
    swarm(clay, pts[:, :, None] + (a[:, :, None] * np.cos(th)[None, None, :, None] + b[:, :, None] * np.sin(th)[None, None, :, None]) * radius[..., None, None], C, surface)


class Leaf:
    """A thick leaf: a petal, a lobe of a split fruit, a shrivelled strip. M: its middle line (rows, 3); N: the way its
    front faces at each row; half: its half width there; bow(u, v): how far the front stands forward of the middle line's
    plane at the place u across (-1..1) and v along (0..1); thick(u, v): its thickness."""

    def __init__(self, M, N, half, bow, thick):
        self.M = M; T = unit(np.gradient(M, axis=0)); self.N = unit(N - T * (N * T).sum(1, keepdims=True)); self.B = np.cross(T, self.N)
        self.half, self.bow, self.thick = half, bow, thick; self.v = np.linspace(0, 1, len(M))
        self.s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(M, axis=0), axis=1))])

    def at(self, u, v, side=0.0):
        """Places: u across, v along, side 1 on the front, -1 on the back, 0 in the middle."""
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); side = np.broadcast_to(side, u.shape)
        M, N, B = (np.stack([np.interp(v, self.v, q[:, k]) for k in range(3)], -1) for q in (self.M, self.N, self.B)); h = np.interp(v, self.v, self.half)
        e = .02; w = np.clip(u, -1 + e, 1 - e); n = unit(N - B * ((self.bow(w + e, v) - self.bow(w - e, v)) / np.maximum(2 * e * h, 1e-6))[..., None])
        return M + B * (u * h)[..., None] + N * self.bow(u, v)[..., None] + n * (side * self.thick(u, v) / 2)[..., None], n

    def rings(self, k):
        """Rings of k points round all of it, for Clay.add: for every point u, v and side."""
        s = TAU * np.arange(k) / k; u = np.sin(s); side = np.sign(np.cos(s)) * np.abs(np.cos(s)) ** .6
        return np.broadcast_arrays(u[None], self.v[:, None], side[None])

    def uv(self, rng, u):
        h = np.stack([u * self.half[:, None], np.broadcast_to(self.s[:, None], u.shape)], -1) + rng.uniform(0, 4, 2)
        return np.concatenate([h, h[:, :1]], 1)


# ---- the surfaces ----------------------------------------------------------------------------------------------------
def make_surfaces(shade):
    """The surfaces, in the order of their names above. The colour comes with the points; a surface adds what is finer
    than they are: a grain drawn out along the piece, soft blotches, and the relief that goes with both. Each can show
    itself lit, as its bare colour, as its shade alone (`shade`: how far that reaches, metres), or as occlusion,
    roughness and softness: show() switches them. soft: how far the ways its thousand small faces look are to be drawn
    towards the one the whole looks: felt, or a crowd of anthers, takes the light as one body."""
    def surface(label, grain, grain_depth, blotch, blotch_depth, fine, fine_depth, relief, soft=0.0):
        m, nt, n, l, bs = principled(label)
        def sum_(a, k, b):
            q = n.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; l.new(a, q.inputs[0]); q.inputs[1].default_value = k
            l.new(b, q.inputs[2]) if hasattr(b, 'links') else setattr(q.inputs[2], 'default_value', b)
            return q.outputs['Value']
        at = n.new('ShaderNodeAttribute'); at.attribute_name = 'col'
        uv = n.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'; mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (*grain, 1.0); l.new(uv.outputs['UV'], mp.inputs['Vector'])
        place = n.new('ShaderNodeAttribute'); place.attribute_name = 'home'; g, b, f = noise(n, 1.0, 3.0, .6), noise(n, blotch, 3.0, .55), noise(n, fine, 3.0, .6)
        l.new(mp.outputs['Vector'], g.inputs['Vector']); l.new(place.outputs['Vector'], b.inputs['Vector']); l.new(place.outputs['Vector'], f.inputs['Vector'])
        tone = sum_(g.outputs['Fac'], 2 * grain_depth, sum_(b.outputs['Fac'], 2 * blotch_depth, sum_(f.outputs['Fac'], 2 * fine_depth, 1 - grain_depth - blotch_depth - fine_depth)))
        sc = n.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'; l.new(at.outputs['Color'], sc.inputs['Vector']); l.new(tone, sc.inputs['Scale'])
        bump = n.new('ShaderNodeBump'); bump.inputs['Distance'].default_value = 1.0; l.new(sum_(g.outputs['Fac'], relief[0], sum_(f.outputs['Fac'], relief[1], 0.0)), bump.inputs['Height'])
        l.new(sc.outputs['Vector'], bs.inputs['Base Color']); l.new(at.outputs['Alpha'], bs.inputs['Roughness']); l.new(bump.outputs['Normal'], bs.inputs['Normal'])
        ao = n.new('ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = shade
        occ = n.new('ShaderNodeAttribute'); occ.attribute_name = 'occ'
        orm = n.new('ShaderNodeCombineColor'); l.new(occ.outputs['Fac'], orm.inputs['Red']); l.new(at.outputs['Alpha'], orm.inputs['Green']); orm.inputs['Blue'].default_value = soft
        for name, sock in (('colour', sc.outputs['Vector']), ('orm', orm.outputs['Color']), ('shade', ao.outputs['Color'])):
            e = n.new('ShaderNodeEmission'); e.name = name; l.new(sock, e.inputs['Color'])
        bs.name = 'lit'
        return m
    looks()[:] = [surface('skin', (300, 60), .03, 140, .10, 1300, .06, (.00002, .00006)),
                  surface('petal', (1500, 40), .025, 110, .02, 1800, .015, (.00007, .00003)),
                  surface('grain', (900, 900), .05, 500, .10, 3000, .08, (.0, .0), .62),
                  surface('dry', (900, 60), .22, 260, .20, 1600, .16, (.00025, .00018), .25),
                  surface('flesh', (700, 60), .10, 220, .16, 1100, .10, (.00015, .00014)),
                  surface('shiny', (500, 500), .05, 500, .10, 2500, .05, (.0, .00002)),
                  surface('cork', (420, 260), .10, 170, .16, 1500, .20, (.00010, .00022))]


# ---- buds ------------------------------------------------------------------------------------------------------------
def green_skin(body, rng, laid, deep, tube, head, mark):
    """The colours of a scaled skin: every scale darker where it comes out from under the others and in the furrow beside
    it, its tip rimmed with yellow-green, ruddy at the point. mark: how strong rim and point are (functions of the share
    of the way up)."""
    who, Y, D, X = laid; f = (body.s / body.length)[:, None]; P = body.points()
    own = np.append(rng.normal(0, 1, who.max() + 1), 0)[who]; red = np.append(rng.random(who.max() + 1), 0)[who]
    c = mix(tube, head, step(.34, .68, f + .05 * lumps(P, .02, int(rng.integers(1 << 30)))))
    c = mix(c, deep, np.clip(.60 * (1 - step(.25, .72, Y)) + .55 * step(.0007, -.0001, D) * step(.92, .75, Y), 0, .8) * (1 - .5 * step(.45, .75, f)))      # (the flat broad ones at the top shade each other less)
    c = c * (1 + .07 * own + .06 * lumps(P, .006, int(rng.integers(1 << 30))) + .04 * lumps(P, .0022, int(rng.integers(1 << 30))))[..., None]
    m = mark(f)
    rim = step(.00100, .00015, D) * step(.50, .84, Y)
    c = mix(c, RIM, np.clip(rim * m[0] * (.70 + .25 * own), 0, .95))
    tip = np.exp(-((1 - Y) / .060) ** 2) * np.exp(-(X / .8) ** 2)
    c = mix(c, RUDDY, np.clip(tip * m[1] * step(.25, .75, red) * 1.1, 0, .85))
    c = mix(c, UMBER, .7 * np.exp(-((1 - Y) / .018) ** 2) * (red > .5) * m[1])
    for _ in range(3):                              # colours meet softly, not along the net's own lines
        c = (np.roll(c, 1, 1) + 2 * c + np.roll(c, -1, 1)) / 4; c[1:-1] = (c[:-2] + 2 * c[1:-1] + c[2:]) / 4
    return c


def with_rough(c, r):
    return np.concatenate([c, np.broadcast_to(np.asarray(r, float), c.shape[:-1])[..., None]], -1)


def bud(seed, line, zr, width, long_):
    """A bud: a stalk and a round head, all in scales, narrow and fat below, broad and flat above. width, long_: how much
    of a scale shows, from the foot to the top."""
    rng = np.random.default_rng(seed); body = Round(line, zr, 700, 900)
    place = spiral(body, rng, lambda f: (eased(f, width), eased(f, long_)))
    laid = scales(body, rng, place, 2.15, lambda f: float(eased(f, [(0, .0008), (.4, .0010), (.7, .0012), (1, .0010)])), lambda f: float(eased(f, [(0, .0015), (.40, .0016), (.62, .0010), (.80, .0007), (1, .0005)])))
    c = green_skin(body, rng, laid, DEEP, TUBE, HEAD, lambda f: (eased(f, [(0, .25), (.4, .5), (.7, .95), (1, 1)]), eased(f, [(0, .2), (.5, .6), (.75, .5), (1, .5)])))
    clay = Clay(); low = (place[0] < .38 * body.length) & (rng.random(len(place[0])) < .55)
    foot = felt_foot(clay, body, rng, .0094, .0010); c = mix(c, np.array(WOOL) * .8, foot)
    tufts(clay, body, rng, (place[0] + 1.03 * place[3])[low], place[1][low], .0009)
    clay.add(body.points(), with_rough(c, .46 + .5 * foot), body.uv(rng), SKIN)
    return dict(clays=dict(body=clay), body=body)


# ---- flowers ---------------------------------------------------------------------------------------------------------
def petal(clay, rng, end, F, at, az, length, wide, rise, sepal=0.0, roll=.24, wave=.13, thick=.0017, drift=0.0, pinch=.35):
    """One petal of the open flower. end, F: the middle of its mouth and the frame there (columns: two across, the third
    out of the flower), at: where in it the petal starts (from the axis, along it), az: to which side; rise: how steeply it
    climbs along its length (degrees; below 0 it hangs). sepal: how green it is. Its front bulges, its edges roll back
    (roll) and waver (wave), the tip is pinched."""
    m = 72; v = np.linspace(0, 1, m); a = np.radians(eased(v, rise)); d = np.stack([np.cos(a), np.zeros(m), np.sin(a)], 1)
    M = np.concatenate([np.zeros((1, 3)), np.cumsum((d[1:] + d[:-1]) / 2, 0)]) * length / (m - 1) + np.array([at[0], 0, at[1]])
    M[:, 1] += drift * length * v ** 2
    N = np.stack([-np.sin(a), np.zeros(m), np.cos(a)], 1); tw = rng.normal(0, .16) * v + rng.normal(0, .5) * step(.72, 1, v)
    N = N * np.cos(tw)[:, None] + np.array([0, 1.0, 0]) * np.sin(tw)[:, None]
    half = wide / 2 * eased(v, [(0, .60), (.14, .74), (.34, .94), (.55, 1.0), (.72, .94), (.85, .72), (.93, .43), (.975, .17), (1, .012)]) * (1 + .03 * np.sin(11 * v + rng.uniform(0, TAU)))
    ca, sa = math.cos(az), math.sin(az); R = F @ np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]])
    ph = rng.uniform(0, TAU, 6); rolls = roll * rng.uniform(.75, 1.25, 2); fq = rng.uniform(1.3, 2.2, 2)

    def bow(u, v):
        h = np.interp(v, np.linspace(0, 1, m), half); left = u < 0; r = np.where(left, rolls[0], rolls[1]); k = np.where(left, fq[0], fq[1]); p = np.where(left, ph[0], ph[1])
        bulge = r * eased(v, [(0, -.35), (.25, .7), (.5, 1), (.78, .7), (.92, -pinch), (1, -2 * pinch)])
        return (h * (-bulge * np.abs(u) ** 2.2 + wave * np.abs(u) ** 2.4 * np.sin(TAU * k * v + p) * step(.12, .5, v))
                - .00022 * (np.exp(-((np.abs(u) - .36) / .13) ** 2) + .6 * np.exp(-(u / .08) ** 2)) * np.sin(math.pi * v))

    def body(u, v):
        return np.maximum(thick * (1 - .45 * v) * (1 - .55 * np.abs(u) ** 3), .00035)
    leaf = Leaf(end + M @ R.T, N @ R.T, half, bow, body); seeds = rng.integers(1 << 30, size=4); ruddy, browned = rng.random(), rng.random() < .3; at_uv = rng.uniform(0, 4, 2)

    def dressed(u, v, side):
        """The petal's surface there: places, colour and roughness, and where in the grain."""
        P = leaf.at(u, v, side)[0]; P = P + (leaf.at(u, v)[1] * side[..., None]) * (lumps(P, .009, seeds[0]) * .00016)[..., None]; front = side > 0
        c = mix(WHITE, CHALK, np.clip(.85 * step(.42, .06, v) + .10 + .22 * np.exp(-(u / .22) ** 2) * step(.85, .3, v), 0, 1))
        back = mix(WHITE, mix(CHALK, LIME, .5 * step(.7, .1, v)), np.clip(.25 + .75 * np.exp(-(u / .5) ** 2) * step(.98, .30, v), 0, 1))
        c = np.where(front[..., None], c, back)
        if sepal:
            g = mix(LIME, SEPAL, step(.95, .25, v + .12 * np.abs(u)) * .8); g = mix(g, WHITE, .55 * step(.35, .95, np.abs(u)) * step(.15, .6, v) + .35 * front * step(.2, .5, v))
            c = mix(c, g, np.full(v.shape, sepal)); c = mix(c, RUDDY, .55 * sepal * np.exp(-((1 - v) / .07) ** 2) * ruddy)
        if browned:                                 # a tip that has begun to brown
            c = mix(c, STRAW, .5 * step(.955, 1, v + .02 * lumps(P, .002, seeds[1])))
        dust = step(1.25, 1.75, lumps(P, .0011, seeds[2])) * step(.60, .20, v) * front      # pollen that has dropped on it
        c = mix(c, ANTHER, .75 * dust); c = c * (1 + .02 * lumps(P, .012, seeds[3]))[..., None]
        return P, with_rough(c, .47 + .1 * step(.6, 1, np.abs(u)) + .25 * dust), np.stack([u * np.interp(v, leaf.v, half), np.interp(v, leaf.v, leaf.s)], -1) + at_uv
    u, v, side = leaf.rings(56); P, c, uv = dressed(u, v, side); clay.add(P, c, np.concatenate([uv, uv[:, :1]], 1), PETAL)
    # for the bake both its sides once more as open sheets that run on beyond the rim: what is drawn there is petal, not edge
    sheets, u = Clay(), np.linspace(-1.35, 1.35, 57)
    for way in (1.0, -1.0):
        q = np.stack([M for M in np.broadcast_arrays(u[None], leaf.v[:, None], way)]); sheet(sheets, *dressed(*q), PETAL, way < 0)
    ring = np.round(np.arcsin(np.clip(u, -.92, .92)) / TAU * 56).astype(int)      # (and beside which of the petal's own points each of theirs lies: it sees as much of the sky)
    leaf.sheets = sheets, np.concatenate([(np.arange(m)[:, None] * 56 + r % 56).ravel() for r in (ring, 28 - ring)])
    return leaf


def flower(seed, line, zr, size, white, green, open_):
    """An open flower on its scaled tube. size: how long and how wide a white petal is; white: the two rounds of them,
    (how many, where they start, how steeply they climb along their length), green: the leaves under them, green to
    greenish white, the same; open_: how far the ten-pointed stigma spreads."""
    rng = np.random.default_rng(seed); body = Round(line, zr, 800, 900); L = body.length
    place = spiral(body, rng, lambda f: (eased(f, [(0, .0040), (.25, .0050), (.55, .0063), (.8, .0084), (1, .0110)]), eased(f, [(0, .0042), (.2, .0062), (.5, .0112), (.8, .0150), (1, .0135)])))
    laid = scales(body, rng, place, 2.2, lambda f: float(eased(f, [(0, .0008), (.5, .0010), (1, .0014)])), lambda f: float(eased(f, [(0, .0015), (.4, .0018), (.8, .0014), (1, .0010)])))
    c = green_skin(body, rng, laid, DEEP, TUBE, np.array(HEAD) * [1.06, 1.02, .9], lambda f: (eased(f, [(0, .25), (.5, .45), (1, .8)]), eased(f, [(0, .2), (.6, .5), (1, 1)])))
    tube = Clay(); low = (place[0] < .42 * L) & (rng.random(len(place[0])) < .65)
    foot = felt_foot(tube, body, rng, .0097, .0010); c = mix(c, np.array(WOOL) * .8, foot)
    tufts(tube, body, rng, (place[0] + 1.06 * place[3])[low], place[1][low], .0010)
    tube.add(body.points(), with_rough(c, .46 + .5 * foot), body.uv(rng), SKIN, ends=(True, False))
    clays = dict(tube=tube)
    end, t, a, b = (q[0] for q in body.frame(np.array([body.z[-1]]))); F = np.stack([a, b, t], 1)

    leaves, toward = {}, {}
    turn = rng.uniform(0, TAU)
    for w, (n, at, rise, sepal, scale) in enumerate((*white, *green)):
        for i in range(n):
            az = turn + (i + .5 * (w % 2) + rng.normal(0, .07)) * TAU / n; key = f'petal{w}_{i}'; clays[key] = Clay(); toward[key] = az
            jolt = rng.normal(0, 5); tip = rng.normal(0, 16)
            leaves[key] = petal(clays[key], rng, end, F, (at[0], at[1] + rng.normal(0, .0005)), az, size[0] * scale * rng.normal(1, .045), size[1] * rng.uniform(.88, 1.12) * (1.12 if sepal else 1),
                                [(q, r + jolt + tip * q ** 3) for q, r in rise], sepal, drift=rng.normal(0, .05))

    # the stamens: a bowl of thousands, their anthers standing close all over it, down into the dark throat
    crowd = Clay(); n = 4300
    bowl = [(.0, -.0150), (.0045, -.0140), (.0068, -.0095), (.0092, -.0036), (.0128, .0014), (.0165, .0042), (.0195, .0050), (.0218, .0034), (.0226, -.0010)]      # (from the axis, along it)
    q = spline([(r, 0, z) for r, z in bowl], 300); share = np.cumsum(q[:, 0] + .0004); share /= share[-1]
    def on_bowl(f, az, out):
        r, z = np.interp(f, share, q[:, 0]), np.interp(f, share, q[:, 2]); g = np.gradient(q[:, [0, 2]], axis=0); g /= np.linalg.norm(g, axis=1, keepdims=True)
        nr, nz = -np.interp(f, share, g[:, 1]), np.interp(f, share, g[:, 0]); r, z = r + nr * out, z + nz * out
        return end + (a * np.cos(az)[:, None] + b * np.sin(az)[:, None]) * r[:, None] + t * z[:, None], unit((a * np.cos(az)[:, None] + b * np.sin(az)[:, None]) * nr[:, None] + t * nz[:, None])
    f, az = rng.random(n) ** .9, rng.uniform(0, TAU, n); f = np.where(rng.random(n) < .06, 1.0, f)
    P, N = on_bowl(f, az, rng.normal(-.0003, .0012, n) + .0016 * (rng.random(n) < .12)); way = unit(N + .75 * rng.normal(size=(n, 3)))
    fresh = mix(ANTHER, ANTHER_PALE, np.clip(rng.normal(.50, .34, n), 0, 1)) * np.exp(rng.normal(0, .10, n))[:, None]
    fresh = mix(fresh, np.array(THROAT) * 1.2, .8 * step(.34, .06, f)); fat = np.stack([rng.uniform(.00034, .00047, n), rng.uniform(.00030, .00042, n), rng.uniform(.00058, .00088, n)], 1)
    grains(crowd, rng, P, way, fat, with_rough(fresh, .82), GRAIN, 7, 7, .10)
    # the outermost hang over the petals' feet: for the bake each white petal gets those that lie before it
    for key, leaf in leaves.items():
        i = ((P[:, None] - leaf.M[None]) ** 2).sum(2).argmin(1); over = (f > .80) & (np.abs((az - toward[key] + math.pi) % TAU - math.pi) < .44) & (((P - leaf.M[i]) * leaf.N[i]).sum(1) > .0002)
        if key[5] != '2':
            grains(leaf.sheets[0], rng, P[over], way[over], fat[over], with_rough(fresh[over], .82), GRAIN, 7, 7, .10)
    root, _ = on_bowl(np.clip(f + .02, 0, 1), az + rng.normal(0, .06, n), np.full(n, -.0055)); mid = (P + root) / 2 + rng.normal(0, .0006, (n, 3))
    pts = np.stack([root, (root + mid) / 2 + (mid - root) * .05, mid, (mid + P) / 2, P], 1)
    threads(crowd, pts, np.full((n, 5), .00013), with_rough(np.repeat(mix(HAIR, THROAT, .55 * step(.35, .05, f))[:, None], 5, 1), .6), GRAIN, 4)
    rows = 120; fr = np.linspace(0, 1, rows)[::-1]; thb = TAU * np.arange(160) / 160
    wall = np.stack([on_bowl(np.full(160, g_), thb, np.full(160, -.0034))[0] for g_ in fr]); tone = mix(np.array(HAIR) * .62, THROAT, np.clip(1 - fr * 1.6, 0, 1))
    crowd.add(wall, with_rough(np.repeat(tone[:, None], 160, 1), .8), np.zeros((rows, 161, 2)), GRAIN, ends=(False, True))      # what is behind them
    hem = np.stack([end + (a * np.cos(thb)[:, None] + b * np.sin(thb)[:, None]) * (r_ * (1 + .014 * np.cos(20 * thb)))[:, None] + t * z_
                    for r_, z_ in ((.0240, -.0026), (.0239, .0004), (.0234, .0026), (.0226, .0041), (.0216, .0045))])
    crowd.add(hem, (*(np.array(CHALK) * .6 + np.array(LIME) * .4), .5), np.zeros((5, 161, 2)), PETAL, ends=(False, False))      # and outside them the petals' feet, grown together
    clays['stamens'] = crowd

    # the pistil: a stout style, and at its end ten fingers
    pistil = Clay(); k = 24; z = np.linspace(0, 1, 40); top = .0085; foot_ = -.0125
    r = .0017 * eased(z, [(0, 1.05), (.6, .92), (.9, 1.05), (1, 1.3)])
    p = end + t * (foot_ + (top - foot_) * z)[:, None] + (a * rng.normal(0, .0011) + b * rng.normal(0, .0011)) * (z ** 2)[:, None]
    ring = a * np.cos(TAU * np.arange(k) / k)[:, None] + b * np.sin(TAU * np.arange(k) / k)[:, None]
    flute = 1 + .05 * np.cos(10 * TAU * np.arange(k) / k)[None] * z[:, None]
    pistil.add(p[:, None] + ring[None] * (r[:, None] * flute)[..., None], (*(np.array(STIGMA) * .97), .55), np.zeros((40, k + 1, 2)), PETAL)
    fingers = 10; ang = TAU * np.arange(fingers) / fingers + rng.normal(0, .12, fingers); ln = rng.uniform(.0065, .0085, fingers); g = np.linspace(0, 1, 12)
    lean = np.radians(open_ * rng.uniform(.75, 1.2, fingers))[:, None] * (.35 + .65 * g[None]) ** 1.2 + np.radians(rng.normal(0, 7, fingers))[:, None]
    d = (a * np.cos(ang)[:, None] + b * np.sin(ang)[:, None])[:, None] * np.sin(lean)[..., None] + t * np.cos(lean)[..., None]
    pts = p[-1] - t * .0008 + (a * np.cos(ang)[:, None] + b * np.sin(ang)[:, None])[:, None] * .0013
    pts = pts + np.concatenate([np.zeros((fingers, 1, 3)), np.cumsum((d[:, 1:] + d[:, :-1]) / 2, 1)], 1) * (ln / 11)[:, None, None]
    threads(pistil, pts, .00062 * np.broadcast_to(eased(g, [(0, 1), (.5, 1.1), (.9, .95), (1, .35)]), (fingers, 12)), np.broadcast_to(np.array([*STIGMA, .7]), (fingers, 12, 4)), GRAIN, 9)
    clays['pistil'] = pistil
    return dict(clays=clays, body=body, leaves=leaves, frame=(end, F), bowl=bowl)


# ---- fruit -----------------------------------------------------------------------------------------------------------
# a fruit's outline, from SINK below the origin
EGG = [(0, .0080), (.004, .0094), (.010, .0122), (.020, .0160), (.032, .0180), (.044, .0175), (.055, .0148), (.064, .0110), (.070, .0077), (.0735, .0058)]


def rind(rng, s, th, r, length, place, ripe, P):
    """A fruit's skin at the distances s up its outline and the angles th, where the outline is r from the axis: how far
    it stands out, and its colour and roughness. Some three dozen low swellings, each ending in a small dry scale with a
    pale cushion of felt over it; green at the foot, red above and on the side the sun gets at. ripe: how red."""
    s, th, r = np.broadcast_arrays(s, th, r); f = s / length; h, halo, felt, flap = (np.zeros(s.shape) for _ in range(4))
    for s0, a, w, l in zip(*place):
        y, x = s - s0, r * ((th - a + math.pi) % TAU - math.pi); near = (np.abs(y) < 1.6 * l) & (np.abs(x) < 1.6 * w); y, x = y[near], x[near]
        h[near] += .0015 * rng.uniform(.6, 1.3) * np.exp(-(x / (.33 * w)) ** 2 - ((y + .22 * l) / (.46 * l)) ** 2)
        d = np.hypot(x, y - .0010); q = rng.uniform(.0008, .0013); turn = np.arctan2(y - .0010, x)
        halo[near] = np.maximum(halo[near], np.exp(-(d / (2.3 * q)) ** 2))
        felt[near] = np.maximum(felt[near], step(1.15 * q, .55 * q, d * (1 + .20 * np.sin(5 * turn + s0 * 7e3) + .18 * np.sin(8 * turn + s0 * 9e3) + .16 * np.sin(13 * turn + s0 * 4e3))))
        flap[near] = np.maximum(flap[near], step(1.1, .7, np.abs(x + rng.uniform(-.0002, .0002)) / np.maximum(.0011 * np.clip((.0008 - y) / .0030, 0, 1) ** .6, 1e-6))
                                * step(-.0026, .0004, y) * (y < .0008))
    sun = math.radians(-60); big, mid_, fine = (lumps(P, k, int(rng.integers(1 << 30))) for k in (.020, .007, .0022))
    red = np.clip(step(.14, .74, f + .12 * np.cos(th - sun) + .06 * big) * (.80 + .20 * np.cos(th - sun)) * ripe + .06 * mid_, 0, 1)
    c = mix(mix(LEAFY, LEAFY_PALE, np.clip(.4 + .35 * big, 0, 1)), mix(ROSE, CORAL, np.clip(.45 - .5 * (f - .5) + .35 * mid_, 0, 1)), red)
    c = c * (1 + .06 * mid_ + .05 * fine)[..., None]
    pale = step(1.15, 1.7, lumps(P, .0013, int(rng.integers(1 << 30))) + .3 * mid_) * .35                     # fine pale flecks
    c = mix(c, np.array(LEAFY_PALE) * 1.15, pale * (1 - .5 * red)); c = mix(c, DOT, .62 * halo)
    pucker = step(.80, .985, f); h = h - pucker * (.0004 + .0008 * (.5 + .5 * np.cos(15 * th + 1.2 * np.sin(2 * th) + 3 * f)))
    c = mix(c, UMBER, .75 * step(.90, .985, f + .015 * fine)); c = mix(c, CHAR, .9 * step(.955, .995, f + .010 * fine))
    c = mix(c, mix(DOT, WOOL, .45), felt * .9); c = mix(c, mix(UMBER, STRAW, np.clip(.5 + .5 * fine, 0, 1)), flap * .85)
    h = h + .00020 * felt * (1 + .5 * fine) + .00050 * flap + .00012 * mid_
    return h, with_rough(c, np.clip(.42 + .45 * np.maximum(felt, .7 * flap) + .35 * step(.93, .99, f), 0, 1))


def shreds(clay, rng, at, way, out, length, width, curl, C, thick=.00022):
    """Shrivelled strips: each leaves its place along `way` and rolls over towards `out` (curl: by how much, radians),
    twisting as it goes."""
    n = len(at); m, k = 14, 8; g = np.linspace(0, 1, m); a = curl[:, None] * g ** 1.3; way = unit(way); out = unit(out - way * (out * way).sum(1, keepdims=True))
    d = way[:, None] * np.cos(a)[..., None] + out[:, None] * np.sin(a)[..., None]; N = out[:, None] * np.cos(a)[..., None] - way[:, None] * np.sin(a)[..., None]
    M = at[:, None] + np.concatenate([np.zeros((n, 1, 3)), np.cumsum((d[:, 1:] + d[:, :-1]) / 2, 1)], 1) * (length / (m - 1))[:, None, None]
    B = np.cross(way, out)[:, None]; w = (rng.normal(0, .9, n)[:, None] * g)[..., None]; B, N = B * np.cos(w) + N * np.sin(w), N * np.cos(w) - B * np.sin(w)
    half = width[:, None] / 2 * (.45 + .55 * np.sin(math.pi * (.12 + .80 * g))) * (1 + .22 * np.sin(9 * g + rng.uniform(0, TAU, (n, 1)))); f = TAU * np.arange(k) / k; cup = rng.uniform(-.9, .9, (n, 1, 1))
    swarm(clay, M[:, :, None] + B[:, :, None] * (np.sin(f) * half[..., None])[..., None] + N[:, :, None] * (np.cos(f) * thick + cup * half[..., None] * np.sin(f) ** 2)[..., None], C, DRY)


def withered(rng, at, way, side, size=1.0, lean=32, seat=1.0):
    """The spent flower, dried black on top of its fruit: a wrinkled neck that leans over to `side` and a frayed head.
    seat: how broad its foot is."""
    clay = Clay(); way = unit(way); side = unit(side - way * (side @ way)); g = np.linspace(0, 1, 7); a = np.radians(lean) * step(.05, .8, g); L = .0405 * size
    d = way * np.cos(a)[:, None] + side * np.sin(a)[:, None]; line = np.vstack([at - way * .004, at + np.concatenate([np.zeros((1, 3)), np.cumsum(d[:-1], 0)]) * L / 6])
    body = Round(line, [(0, .0064 * size * seat ** 4), (.004, .0056 * size * seat), (.0085, .0040 * size), (.018, .0036 * size), (.026, .0044 * size), (.033, .0060 * size), (.039, .0068 * size),
                        (.0425 * size + .001, .0056 * size), (.0440 * size + .001, .0)], 300, 220)
    P = body.points(); th, z = body.th[None], body.s[:, None]; tw = 1.3 * np.sin(z * 90) + z * 60
    ridge = np.abs(np.sin(5.5 * th + tw + .5 * np.sin(3 * th))) ** .55; ridge = .65 * ridge + .35 * np.abs(np.sin(11 * th - .6 * tw + .7 * np.sin(2 * th + 1))) ** .6
    big, fine = lumps(P, .006, int(rng.integers(1 << 30))), lumps(P, .0016, int(rng.integers(1 << 30)))
    body.up = body.r[:, None] * (.34 * (ridge - .75)) + .0005 * big * size + .00018 * fine
    c = mix(CHAR, UMBER, np.clip(.15 + .75 * step(.55, 1, ridge) + .30 * big + .2 * fine, 0, 1)); c = mix(c, STRAW, .35 * step(.75, 1, ridge) * step(.3, 1, fine))
    clay.add(body.points(), with_rough(c, .88), body.uv(rng), DRY)
    # what is left of its petals, scales and stamens
    n = 64; f = rng.random(n) ** .55; s = body.length * (.56 + .43 * f); a0 = rng.uniform(0, TAU, n); foot = body.over(s, a0, -.0004)
    _, t, x, y = body.frame(np.interp(s, body.s, body.z)); e = x * np.cos(a0)[:, None] + y * np.sin(a0)[:, None]
    dark = np.clip(rng.normal(.35, .3, n), 0, 1); C = mix(CHAR, UMBER, dark)[:, None] * np.ones((1, 14, 1)); C = mix(C, STRAW, np.clip(rng.uniform(-.3, .8, (n, 1)) * np.linspace(0, 1, 14) ** 2, 0, .7))
    shreds(clay, rng, foot, t * rng.uniform(.5, 1.3, (n, 1)) + e * rng.uniform(.15, .9, (n, 1)), e * rng.choice([-1, 1, 1], n)[:, None] + t * .15 + rng.normal(0, .3, (n, 3)),
           size * rng.uniform(.0050, .0125, n), size * rng.uniform(.0014, .0036, n), rng.uniform(.3, 3.6, n), with_rough(C, .9))
    # and of the scales on its neck
    s = body.length * rng.uniform(.15, .55, 16); a0 = rng.uniform(0, TAU, 16); foot = body.over(s, a0, -.0003)
    _, t, x, y = body.frame(np.interp(s, body.s, body.z)); e = x * np.cos(a0)[:, None] + y * np.sin(a0)[:, None]
    shreds(clay, rng, foot, t + e * .35, e, size * rng.uniform(.0022, .0042, 16), size * rng.uniform(.0012, .0020, 16), rng.uniform(.2, 1.4, 16),
           with_rough(np.repeat(mix(UMBER, STRAW, rng.uniform(.1, .9, 16))[:, None], 14, 1), .9))
    return clay, body


def fruit(seed, line, ripe):
    """A closed fruit, egg-shaped, with the withered flower on top."""
    rng = np.random.default_rng(seed); body = Round(line, [*EGG, (.0745, .0)], 640, 820)
    place = spiral(body, rng, lambda f: (eased(f, [(0, .0100), (.4, .0140), (1, .0110)]), eased(f, [(0, .0095), (.4, .0140), (1, .0105)])), .10, .90, .09)
    h, c = rind(rng, body.s[:, None], body.th[None], body.r[:, None], body.length, place, ripe, body.points()); body.up += h
    clay = Clay(); foot = felt_foot(clay, body, rng, .0097, .0010); c[..., :3] = mix(c[..., :3], np.array(WOOL) * .8, foot); c[..., 3] = c[..., 3] * (1 - foot) + .95 * foot
    clay.add(body.points(), c, body.uv(rng), SKIN)
    end, t, _, _ = (q[0] for q in body.frame(np.array([.0735]))); dry, stub = withered(rng, end, t, np.array([.55, -.5, 0]))
    return dict(clays=dict(body=clay, dry=dry), body=body, stub=stub)


def split_fruit(seed, lobes, ripe):
    """A ripe fruit split open from the top: its lobes rolled back, red and wet inside, round the heart of dark pulp full
    of black seeds; the withered flower still hangs on the tip of one. lobes: (to which side, how wide: degrees; how far
    it has rolled back: degrees; how long against the closed fruit)."""
    rng = np.random.default_rng(seed); p = spline([(r, 0, z - SINK) for z, r in EGG], 400); r, z = p[:, 0], p[:, 2]; s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(r), np.diff(z)))]); S = s[-1]
    ang = np.unwrap(np.arctan2(np.gradient(z, s), np.gradient(r, s))); whole = Round(np.array([[0, 0, -SINK], [0, 0, .03], [0, 0, .068]]), [*EGG, (.0745, .0)], 640, 64)
    place = spiral(whole, rng, lambda f: (eased(f, [(0, .0100), (.4, .0140), (1, .0110)]), eased(f, [(0, .0095), (.4, .0140), (1, .0105)])), .10, .90, .09)
    clays, leaves = {}, {}; m = 150; v = np.linspace(0, 1, m)
    for i, (az, wide, back, long_) in enumerate(lobes):
        az, half_ = math.radians(az), math.radians(wide) / 2; f = v * long_; open_ = step(.30, 1.0, f) ** 1.1
        a = np.interp(f * S, s, ang) - math.radians(back) * open_; d = np.stack([np.cos(a), np.zeros(m), np.sin(a)], 1)
        M = np.concatenate([np.zeros((1, 3)), np.cumsum((d[1:] + d[:-1]) / 2, 0)]) * S * long_ / (m - 1) + np.array([r[0], 0, z[0]]); N = np.stack([-np.sin(a), np.zeros(m), np.cos(a)], 1)
        M[:, 1] += rng.normal(0, .0016) * open_ ** 2; tw = rng.normal(0, .22) * open_; N = N * np.cos(tw)[:, None] + np.array([0, 1.0, 0]) * np.sin(tw)[:, None]
        R = np.array([[math.cos(az), -math.sin(az), 0], [math.sin(az), math.cos(az), 0], [0, 0, 1]]); rv = np.interp(f * S, s, r)
        half = rv * math.sin(half_) * (1 - .16 * open_) * (1 - step(.90, 1.02, v) * .75) * (1 + .05 * open_ * np.sin(26 * v + i) + .04 * open_ * np.sin(61 * v + 2 * i))
        ph = rng.uniform(0, TAU, 3)

        def bow(u, w, rv=rv, open_=open_, half_=half_, ph=ph):
            q, o = np.interp(w, v, rv), np.interp(w, v, open_); x = np.clip(np.abs(u) * math.sin(half_), 0, .995)
            return q * (1 - np.sqrt(1 - x * x)) * (1 - .75 * o) + o * .0022 * np.abs(u) ** 2.5 * np.sin(17 * w + 2 * np.sign(u) + ph[0])

        def thick(u, w, open_=open_):
            return (.0030 - .0013 * np.interp(w, v, open_)) * (1 - .35 * np.abs(u) ** 6)
        leaf = Leaf(M @ R.T, N @ R.T, half, bow, thick); u, w, side = leaf.rings(150); P, n = leaf.at(u, w, side); fv = w * long_
        h, skin = rind(np.random.default_rng(seed + 1), fv * S + SINK, az + u * half_, np.interp(fv * S, s, r), whole.length, place, ripe, P)
        wet, fine = lumps(P, .006, int(rng.integers(1 << 30))), lumps(P, .0018, int(rng.integers(1 << 30))); strand = np.sin(38 * u + 2.5 * np.sin(9 * w + i) + 1.3 * lumps(P, .009, int(rng.integers(1 << 30))))
        inner = mix(CRIMSON, PULP, np.clip(.30 + .32 * wet + .16 * strand + .45 * step(.55, .1, w), 0, 1))
        inner = mix(inner, PITH, .75 * step(.80, 1.0, np.abs(u) + .06 * fine) * step(.15, .45, w) + .30 * step(.93, 1, w))
        cut = step(.55, .05, side) * step(.98, .70, side * -1); c = mix(skin[..., :3], inner, step(-.75, .05, side))
        c = mix(c, np.array(PITH) * [1.05, 1.1, 1.05], .45 * cut * (np.abs(u) > .9) * step(.2, .4, w))
        c = mix(c, CHAR, .8 * step(.965, 1.0, w + .012 * fine))
        rough = np.where(side > 0, .30 + .10 * np.abs(fine), skin[..., 3]); P = P + n * (np.where(side > 0, .00045 * wet + .00020 * strand + .00012 * fine, -h * step(0, -.5, side)))[..., None]
        clays[f'lobe{i}'] = Clay().add(P, with_rough(c, rough), leaf.uv(rng, u), FLESH); leaves[f'lobe{i}'] = leaf
    foot = Round(np.array([[0, 0, -SINK], [0, 0, 0], [0, 0, .012]]), [(0, .0088), (.003, .0102), (.0062, .0122), (.0082, .0130), (.0094, .0108), (.0104, .0)], 160, 420); stem = Clay()
    cover = felt_foot(stem, foot, rng, .0096, .0022); stem.add(foot.points(), with_rough(mix(CRIMSON, np.array(WOOL) * .8, cover), .5 + .45 * cover), foot.uv(rng), SKIN); clays['foot'] = stem
    # the heart: a lumpy mass of pulp, its seeds half sunk in it
    heart = Round(np.array([[0, 0, -.005], [0, 0, .02], [.0008, -.0006, .045]]), [(0, .0046), (.006, .0066), (.013, .0104), (.022, .0145), (.031, .0150), (.040, .0128), (.047, .0085), (.0505, .0)], 320, 420)
    P = heart.points(); big, small, fine = (murmur(P, k, int(rng.integers(1 << 30)), 2) for k in (.0110, .0036, .0013))
    heart.up += (.0030 * big + .0010 * small) * step(.18, .62, heart.s / heart.length)[:, None] + .0002 * fine; P = heart.points()
    pulp = Clay().add(P, with_rough(mix(mix(PULP, CRIMSON, np.clip(.30 + .45 * big + .25 * small, 0, 1)), np.array(PULP) * .45, np.clip(-.35 * big - .3 * small, 0, .7)), .26), heart.uv(rng), FLESH)
    k = 950; sd, ad = heart.length * rng.uniform(.30, .985, k), rng.uniform(0, TAU, k); at = heart.over(sd, ad, rng.uniform(-.0005, .00035, k)); _, t, x, y = heart.frame(np.interp(sd, heart.s, heart.z))
    flat_ = np.cross(x * np.cos(ad)[:, None] + y * np.sin(ad)[:, None], rng.normal(size=(k, 3)))      # lying in the surface
    grains(pulp, rng, at, flat_, np.stack([rng.uniform(.00056, .00070, k), rng.uniform(.00044, .00056, k), rng.uniform(.00085, .00110, k)], 1),
           with_rough(np.array(SEED_BLACK) * rng.uniform(.7, 1.6, (k, 1)), .24), SHINY, 9, 10, .03)
    clays['heart'] = pulp
    leaf = leaves[f'lobe{int(np.argmax([q[3] for q in lobes]))}']; tip = leaf.M[-1]; way = unit(leaf.M[-1] - leaf.M[-8])      # the longest lobe carries the withered flower
    dry, stub = withered(rng, tip - way * .001, way, np.array([0, 0, -1.0]) + way * .1, .80, 62, .72); clays['dry'] = dry
    return dict(clays=clays, leaves=leaves, heart=heart, foot=foot, stub=stub)


# ---- woodpecker holes ------------------------------------------------------------------------------------------------
def cracked(p, size, seed):
    """Cracked ground: for places p of a plane, how far (in cells of `size`) the nearest and the second nearest are of the
    points strewn over it, and a number of its own for the nearest."""
    g = np.random.default_rng(seed).random((128, 128, 3)); q = p / size; c = np.floor(q).astype(int); a = np.full(q.shape[:-1], 9.0); b = a.copy(); who = a.copy()
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            n = c + np.array([i, j]); r = g[n[..., 0] % 128, n[..., 1] % 128]; d = np.hypot(n[..., 0] + r[..., 0] - q[..., 0], n[..., 1] + r[..., 1] - q[..., 1]); closer = d < a
            b = np.where(closer, a, np.minimum(b, d)); who = np.where(closer, r[..., 2], who); a = np.minimum(a, d)
    return a, b, who


COLUMN = .30                                        # the trunk's radius the rim is bent to


def hole(seed, mouth, rim, lip, corky, pale, splits):
    """A nest hole: a mouth with a lip of cork that thins out flat and ragged into the skin about it, and behind it a
    hollow 10 cm deep that widens downwards. In its frame x runs across, y up the plant, z out of it. mouth, rim: the
    radius of the opening and of the cork about it (functions of the angle; the cork goes on under the skin beyond that),
    lip: how high it stands; corky: how dark and cracked its cork is, against healed skin, pale: how pale that is; splits:
    at which angles it has torn."""
    rng = np.random.default_rng(seed); rows, columns = int(820 * NET[0]), int(750 * NET[0]) * 2; th = TAU * np.arange(columns) / columns; ro, ri, up = rim(th), mouth(th), lip(th)
    x, y = np.cos(th), np.sin(th); down = np.clip(-y, 0, 1)
    # the outline, from under the skin over the lip and down the hollow: how far from the middle, how far out of it
    knots = [(ro + .0110, -.0270), (ro + .0080, -.0190), (ro + .0045, -.0085), (ro + .0010, -.0014), (ro * .84 + ri * .16, up * .13), (ro * .56 + ri * .44, up * .30),
             (ri + .0108, up * .62), (ri + .0050, up * 1.12), (ri + .0006, up * 1.02), (ri - .0010, up * .30), (ri - .0012, -.0095), (ri + .0010, -.0210), (ri + .0065, -.0360),
             (.0450 + .010 * down, -.0560), (.0450 + .012 * down, -.0760), (.0330 + .010 * down, -.0930), (.0150, -.0995), (1e-4, -.1000)]
    K = np.array([[a + 0 * th, b + 0 * th] for a, b in knots]); K = np.concatenate([K[:1], K, K[-1:]])

    def curve(K, t):                                # a smooth line that runs near the knots (cubic B-spline)
        i = t.astype(int); u = (t - i)[:, None, None]
        return sum(w * K[i + k] for k, w in enumerate(((1 - u) ** 3 / 6, (3 * u ** 3 - 6 * u ** 2 + 4) / 6, (-3 * u ** 3 + 3 * u ** 2 + 3 * u + 1) / 6, u ** 3 / 6)))
    t = np.linspace(0, len(K) - 3 - 1e-6, 4000); ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(curve(K[:, :, ::50], t), axis=0), axis=2).mean(1))]); f = np.linspace(0, 1, 400)
    close = np.interp(np.linspace(0, 1, rows), f, np.cumsum(np.interp(f, [0, .06, .10, .45, .55, 1], [.6, 1, 1.5, 1.5, .8, .5]))); close = (close - close[0]) / (close[-1] - close[0])      # the net's rows are finest on the rim
    r, h = np.moveaxis(curve(K, np.interp(close * ln[-1], ln, t)), 1, 0); top = int(np.argmax(h.mean(1))); q = np.arange(rows)[:, None]
    out = np.clip((r - ri) / (ro - ri), 0, 1.2) * (q <= top) + 0.0; inside = step(.004, -.012, h) * (q > top)          # how far out on the rim; how far down the hollow
    X, Y = r * x, r * y; Y = Y - .010 * step(-.03, -.09, h) * inside                                                      # (it goes down inside)
    flat = np.stack([np.where(q > top, th[None] * .036, X), np.where(q > top, .3 + h, Y)], -1)                            # the plane its cork is drawn on
    P = np.stack([X, Y, h], -1); rim_ = 1 - inside
    big, mid_, small, fine = (murmur(P, k, int(rng.integers(1 << 30)), n) for k, n in ((.030, 2), (.012, 3), (.0045, 3), (.0015, 2)))
    wob = np.stack([murmur(P, .010, int(rng.integers(1 << 30)), 2), murmur(P, .010, int(rng.integers(1 << 30)), 2)], -1) * .0030
    a1, b1, own1 = cracked(flat + wob, .0095, seed + 5); a2, b2, own2 = cracked(flat + .5 * wob, .0036, seed + 6)
    rough_ = np.clip(corky + .45 * big + .20 * mid_ + .45 * step(.70, .1, out) - .15 * step(.60, 1, out), 0, 1) * rim_     # where it is old cork, and where it has only healed
    crack = np.maximum(.95 * np.exp(-((b1 - a1) / .085) ** 2) * step(-.4, .5, mid_ + .7), .6 * np.exp(-((b2 - a2) / .12) ** 2)) * rough_
    tear = np.zeros_like(r)
    for a in splits:                                # it has torn outwards from the mouth
        d = r * ((th - math.radians(a) - .10 * np.sin(r * 210 + a) - .05 * np.sin(r * 520 + 2 * a) + math.pi) % TAU - math.pi)
        wide = .0016 * (1 - .75 * np.clip(out, 0, 1)); tear = np.maximum(tear, np.exp(-(d / wide) ** 2) * step(1.05, .55, out) * rim_)
    # the rib it was pecked into comes in at the top and the bottom, felt cushions and all; its neighbours pass at the sides
    rib = np.cos(TAU * np.clip(X / .094, -.75, .75)) * step(.15, .9, out) * rim_; button = np.zeros_like(r); ring = np.zeros_like(r)
    for bx, by in [(k * .094 + rng.normal(0, .0020), j) for k in (-1, 0, 1) for j in np.arange(-.098, .10, .0175) + rng.uniform(-.004, .004, 12)]:
        x_, y_ = X - bx + .0016 * mid_, (Y - by) * rng.uniform(.75, 1.0) + .0016 * big; size = rng.uniform(.0030, .0046)
        d = np.hypot(x_, y_) * (1 + .22 * small + .14 * np.sin(5 * np.arctan2(y_, x_) + by * 900)); here = step(.25, .50, out) * rim_ * rng.uniform(.45, 1)
        button = np.maximum(button, step(size, .35 * size, d) * here); ring = np.maximum(ring, np.exp(-((d - 1.15 * size) / (.30 * size)) ** 2) * here)
    relief = (.0018 * big + .0021 * mid_ + .0009 * small + .0003 * fine) * rim_ * step(1.18, .9, out) + (.0013 * (own1 - .5) + .0005 * (own2 - .5)) * rough_
    relief = relief - .0013 * crack - .0045 * tear + .0030 * rib + .0009 * ring - .0011 * button + inside * (.0016 * mid_ + .0006 * small + .0003 * fine)
    du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0); du[:, [0, -1]] = (P[:, [1, 0]] - P[:, [-1, -2]]) / 2; nrm = unit(np.cross(du, dv))
    P = P + nrm * relief[..., None]; P[..., 2] -= np.where(q > top, 0, X ** 2 / (2 * COLUMN)) + np.where(q > top, (ri * x) ** 2 / (2 * COLUMN) * np.exp(np.minimum(h, 0) / .02), 0)
    old = mix(SOOT, SLATE, np.clip(.35 + .40 * mid_ + .35 * (own2 - .5) + .3 * fine, 0, 1)); healed = mix(TAN, PALE, np.clip(pale + .14 * small + .30 * mid_ + .35 * big, 0, 1))
    healed = mix(healed, np.array(TAN) * [.62, .55, .52], np.clip(.55 * mid_ + .15 * small, 0, .7))
    c = mix(healed, old, step(.36, .66, rough_ + .10 * small)); c = mix(c, SOOT, .85 * np.maximum(crack, tear))
    c = mix(c, PALE, .40 * step(.10, .22, b1 - a1) * step(.55, .25, b1 - a1) * rough_ * step(.1, .7, mid_ + own1 - .5))      # some of the plates weathered paler
    c = mix(c, PALE, .6 * ring); c = mix(c, SOOT, .75 * button)
    c = mix(c, mix(TAN, PALE, np.clip(.6 + .4 * small, 0, 1)), .65 * np.exp(-((out - .97 + .05 * mid_) / .05) ** 2))      # and a pale line round the whole, where it meets the skin
    deep = mix(mix(np.array(TAN) * .34, SLATE, np.clip(.4 + .4 * mid_, 0, 1)), HOLLOW, step(-.002, -.024, h)) * (1 + .22 * mid_ + .14 * fine)[..., None]
    c = mix(c, deep, inside); P = P * np.array([1, -1, 1]); P = P[:, ::-1]; c = c[:, ::-1]       # (up the plant is -y in the scene, +z in the file)
    uv = np.concatenate([flat[:, ::-1], flat[:, -1:]], 1)
    return dict(clays=dict(body=Clay().add(P, with_rough(c, .93), uv, CORK, ends=(False, True))), grid=P, rows=dict(out=out, h=h, top=top))


# ---- all of them -----------------------------------------------------------------------------------------------------
def arched(length, bend, start=0.0):
    """A middle line from SINK below the origin, `length` metres above it, turning `bend` degrees towards the plant's top."""
    s = np.linspace(0, 1, 9); a = np.radians(start + bend * step(0, .75, s)); h = length / 8
    p = np.concatenate([np.zeros((1, 3)), np.cumsum(np.stack([np.zeros(9), -np.sin(a), np.cos(a)], 1)[:-1] * h, 0)])
    return np.vstack([[0, 0, -SINK], p])


def build(name):
    """The detailed model of one piece: its parts by name, and what the light meshes are drawn from."""
    if name == 'bud_a':
        return bud(3, arched(.0455, 9), [(0, .0086), (.006, .0093), (.0120, .0088), (.0195, .0108), (.0280, .0152), (.0365, .0172), (.0440, .0156), (.0495, .0098), (.0515, .0)],
                   [(0, .0042), (.3, .0056), (.55, .0092), (.8, .0108), (1, .0088)], [(0, .0042), (.3, .0070), (.55, .0082), (.8, .0078), (1, .0062)])
    if name == 'bud_b':
        return bud(8, arched(.0710, 14), [(0, .0096), (.006, .0104), (.014, .0095), (.027, .0097), (.0375, .0120), (.0470, .0165), (.0560, .0200), (.0640, .0207), (.0710, .0176), (.0760, .0106), (.0780, .0)],
                   [(0, .0042), (.3, .0053), (.5, .0078), (.7, .0116), (.88, .0120), (1, .0092)], [(0, .0046), (.3, .0104), (.5, .0116), (.7, .0094), (.88, .0082), (1, .0066)])
    if name == 'flower_a':                          # a star: narrow petals held out and up, the stigma spread wide over them
        return flower(21, arched(.0850, 24), [(0, .0102), (.006, .0110), (.016, .0104), (.030, .0105), (.045, .0121), (.059, .0151), (.073, .0188), (.084, .0220), (.0905, .0238)], (.0345, .0172),
                      ((10, (.0182, -.0015), [(0, 74), (.25, 48), (.5, 24), (.78, 8), (1, 14)], 0, 1.0), (10, (.0204, -.0035), [(0, 64), (.25, 32), (.5, 6), (.78, -10), (1, -4)], 0, 1.03)),
                      ((7, (.0226, -.0070), [(0, 56), (.3, 18), (.6, -22), (1, -48)], .85, .80),), 38)
    if name == 'flower_b':                          # fully out: broad petals rolled back all round like a cushion, the stigma still closed
        return flower(34, arched(.0800, 17, -4), [(0, .0106), (.006, .0114), (.016, .0108), (.029, .0110), (.043, .0128), (.056, .0160), (.069, .0198), (.079, .0229), (.0855, .0246)], (.0335, .0205),
                      ((9, (.0188, -.0015), [(0, 66), (.25, 34), (.5, 2), (.78, -28), (1, -44)], 0, 1.0), (9, (.0210, -.0040), [(0, 56), (.25, 16), (.5, -18), (.78, -44), (1, -60)], 0, 1.02)),
                      ((7, (.0232, -.0075), [(0, 48), (.3, 2), (.6, -40), (1, -70)], .9, .76),), 9)
    if name == 'fruit_a':
        return fruit(55, arched(.0690, 7), .92)
    if name == 'fruit_open':
        return split_fruit(61, ((20, 104, 96, 1.0), (117, 90, 118, .93), (208, 92, 104, .97), (299, 90, 74, 1.04)), 1.15)
    waves = lambda th, *k: sum(a * np.cos(n * (th - math.radians(p))) for n, a, p in k)
    if name == 'hole_a':                            # an old one: black, cracked cork
        return hole(71, lambda th: .0355 + waves(th, (2, .0013, 8), (3, .0012, 40), (5, .0008, 10)), lambda th: .0755 + waves(th, (2, .0046, 92), (3, .0018, 255), (5, .0030, 46), (7, .0024, 53), (11, .0010, 10)),
                    lambda th: .0120 + waves(th, (1, .0020, 250), (3, .0020, 70), (4, .0012, 0)), .50, .25, (24, 158, 262, 318))
    if name == 'hole_b':                            # a younger one: a thicker, paler lip, healed smooth
        return hole(83, lambda th: .0345 + waves(th, (2, .0022, 84), (3, .0010, 100), (4, .0009, 45)), lambda th: .0740 + waves(th, (2, .0036, 84), (3, .0016, 90), (4, .0018, 45), (5, .0022, 130), (7, .0020, 46), (9, .0010, 0)),
                    lambda th: .0150 + waves(th, (1, .0024, 200), (2, .0014, 10), (5, .0012, 0)), .12, .62, (40, 200))
    raise SystemExit(f'unknown piece {name}')


PIECES = ('bud_a', 'bud_b', 'flower_a', 'flower_b', 'fruit_a', 'fruit_open', 'hole_a', 'hole_b')
BUDGET = {'bud': (70, 30, 10), 'flower': (420, 150, 36), 'fruit_a': (110, 44, 12), 'fruit_open': (240, 90, 24), 'hole': (260, 100, 30)}      # triangles, at most


# ---- the light meshes ------------------------------------------------------------------------------------------------
class Draft:
    """A light mesh in the making. Its parts come in groups, and each group is baked from its own share of the model
    alone (`groups`: which parts of that), the groups drawn apart from one another, so that no ray meets a neighbour.
    swell: how much stouter than the model it is drawn, so that with its few corners it covers as much."""

    def __init__(self, swell=1.0):
        self.low, self.groups, self.swell = Low(), [], swell

    def group(self, *clays):
        self.groups.append(clays)

    def add(self, V, F, N, seams=(), reach=.004, fine=1.0, skin=None):
        """N: the way the model faces at every point: the light mesh is shaded as if it were as round."""
        V, N = np.asarray(V, float), unit(np.asarray(N, float)); p = self.low.add(V, F, seams, cage=V + N * reach, fine=fine, skin=skin); p.update(N=N, piece=len(self.groups) - 1)
        return p


def between(a, b, pa, pb):
    """The triangles between two rings of points, the lower or outer one first. pa, pb: where each ring starts, in turns."""
    n, m = len(a), len(b); i = j = 0; F = []
    while i < n or j < m:
        if j == m or (i < n and pa + (i + .5) / n <= pb + (j + .5) / m):
            F.append((a[i % n], a[(i + 1) % n], b[j % m])); i += 1
        else:
            F.append((a[i % n], b[(j + 1) % m], b[j % m])); j += 1
    return F


def stack(draft, rows, top=None, cap=False, fine=1.0, reach=.004):
    """A round body of rings, each (points, the way the model faces there, where it starts in turns), from the foot up.
    top: the place and facing of a point that closes it, cap: its triangles an island of their own. The skin is cut up one
    side."""
    ids, n = [], 0
    for P, _, _ in rows:
        ids.append(np.arange(n, n + len(P))); n += len(P)
    V, N, F = np.vstack([r[0] for r in rows]), np.vstack([r[1] for r in rows]), []
    for a, b, p, q in zip(ids, ids[1:], rows, rows[1:]):
        F += between(a, b, p[2], q[2])
    joined = {tuple(sorted(e)) for f in F for e in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0]))}; here, cut = ids[0][0], []
    for row in ids[1:]:
        up = min((v for v in row if tuple(sorted((here, v))) in joined), key=lambda v: np.linalg.norm(V[v] - V[here])); cut.append((here, up)); here = up
    if top is not None:
        V, N, last = np.vstack([V, top[0]]), np.vstack([N, top[1]]), ids[-1]; F += [(last[i], last[(i + 1) % len(last)], n) for i in range(len(last))]
        cut += [(last[i], last[(i + 1) % len(last)]) for i in range(len(last))] if cap else [(here, n)]
    return draft.add(V, F, N, cut, reach, fine)


def lid(draft, P, facing, fine=.15):
    """A flat closing of a ring that nobody sees: few texels for it."""
    k = len(P); a = TAU * np.arange(k) / k; r = np.linalg.norm(P - P.mean(0), axis=1).mean(); flat = np.stack([-np.cos(a), np.sin(a)], 1) * r
    F = np.array([(0, j + 1, j) for j in range(1, k - 1)]); draft.add(P, F, np.repeat([facing], k, 0), fine=fine, skin=flat[F])


def drum(draft, body, at, sides, top='cap', foot=True, fine=1.0, reach=.004, start=0.0, swell=None, drop=0.0):
    """A light mesh over a round body: a ring of `sides` points at each share `at` of the way up its outline, every other
    one turned by half a side, set so that the outline they make lies nearest to the model's (least squares), and as wide
    on average as the round body. top: 'cap' or 'point' closes it (see stack), 'crown' with a frayed end, its last ring
    now long, now short round a hollow, None leaves it open; foot: close that too; drop: how far the first ring is drawn
    down over the pointed tip it stands on (metres). Returns its last ring."""
    up = body.up.mean(1); R, Z = body.r + up * body.dz, body.z - up * body.dr; point = top in ('cap', 'point')
    at = np.append(at, 1.0 if point else []) * body.length; k = len(at); on = (body.s >= at[0] - 1e-9) & (body.s <= at[-1] + 1e-9)
    A = np.stack([np.interp(body.s, at, row) for row in np.eye(k)], 1)[on]; hold = np.eye(k) * .02 * math.sqrt(on.sum()); free = k - 1 if point else k
    r = np.linalg.lstsq(np.vstack([A, hold])[:, :free], np.append(R[on], .02 * math.sqrt(on.sum()) * np.interp(at, body.s, R) * (np.arange(k) < free)), rcond=None)[0]
    z = np.linalg.lstsq(np.vstack([A, hold]), np.append(Z[on], .02 * math.sqrt(on.sum()) * np.interp(at, body.s, Z)), rcond=None)[0]
    grow = (swell or draft.swell) * math.pi / (sides * math.sin(math.pi / sides)); rows = []
    for i in range(free):
        p = start + (i % 2) * .5 / sides; th = TAU * (p + np.arange(sides) / sides); c, t = (q[0] for q in body.frame(z[i:i + 1])[:2]); e = body.around(z[i:i + 1], th)[0]; fray = np.zeros(sides)
        if top == 'crown' and i == free - 1:
            fray = np.array([.32, -.22, .12, -.10, .25, -.28, .18])[:sides]; r[i] *= 1.08
        rows.append((c + e * (r[i] * grow * (1 + fray))[:, None] + t * (fray * .012)[:, None] - t * (drop if i == 0 else 0), body.normal(at[i:i + 1], th)[0], p))
    c, t, _, _ = body.frame(z[-1:] - (.0060 if top == 'crown' else 0)); stack(draft, rows, (c[0], t[0]) if point else None, top == 'cap', fine, reach)
    if top == 'crown':
        P, e, p = rows[-1]; stack(draft, [(P, t - .5 * e, p)], (c[0], t[0]), fine=fine, reach=reach)
    if foot:
        lid(draft, rows[0][0], -body.frame(z[:1])[1][0])
    return rows[-1]


HAIR_APART = .00012                                 # metres between a leaf's two sheets and its middle along the rim: under a texel, but never one in the other


def flag(draft, leaf, front, back, grow=1.04, fine=1.0, reach=.004, lift=(.0004, .0), rim=0.0, pad=0.0):
    """A light leaf: two sheets that meet along its rim, a hair apart, so that it has a front and a back. front, back:
    their rows of points, (how far along, the places across), the first and the last a single point or an edge; lift: how
    far the points between the rims stand out beyond the model's surface, to make up for the straight lines between; rim:
    where in the leaf's thickness its rim lies (1 front, -1 back); pad: how much stouter the back is drawn at the foot."""
    grow = grow * draft.swell
    for rows, side, up in ((front, 1, lift[0]), (back, -1, lift[1])):
        V, N, flat, F, before = [], [], [], [], None
        for v, us in rows:
            u = np.array(us, float); inner = np.abs(u) < .99 if len(u) > 1 else np.zeros(1, bool); P, n = leaf.at(u, np.full(len(u), v), np.where(inner, side, rim))
            P = P - n * (np.where(inner & (side > 0), 0, pad) * step(.30, .12, v))[:, None]
            h, B = np.interp(v, leaf.v, leaf.half), np.array([np.interp(v, leaf.v, leaf.B[:, k]) for k in range(3)]); ids = np.arange(len(u)) + sum(map(len, V))
            V.append(P + B * (u * h * (grow - 1))[:, None] + n * (side * np.where(inner, up, HAIR_APART))[:, None]); N.append(n * side)
            flat.append(np.stack([side * u * h * grow, np.full(len(u), np.interp(v, leaf.v, leaf.s))], 1))
            if before is not None and len(ids) == len(before[0]) == 2:      # a bent field of four corners: folded along the diagonal that bulges outwards, so the sheets never cut one another
                (a, b), (c, e) = before[0], ids; Q = np.vstack(V); high = (Q[b] + Q[c] - Q[a] - Q[e]) @ np.cross(Q[e] - Q[a], Q[c] - Q[b]) * side > 0
                F += [(a, b, c), (b, e, c)] if high else [(a, b, e), (a, e, c)]
            elif before is not None:
                (a, ua), i, j = before, 0, 0
                while i < len(a) - 1 or j < len(ids) - 1:
                    if j == len(ids) - 1 or (i < len(a) - 1 and ua[i] + ua[i + 1] <= u[j] + u[j + 1]):
                        F.append((a[i], a[i + 1], ids[j])); i += 1
                    else:
                        F.append((a[i], ids[j + 1], ids[j])); j += 1
            before = (ids, u)
        F = np.array(F)[:, ::side]; flat = np.vstack(flat); draft.add(np.vstack(V), F, np.vstack(N), fine=fine, reach=reach, skin=flat[F])


def dial(draft, frame, rows, first=None, reach=.006, fine=1.0):
    """A dish seen from above, its skin laid out like a dial. frame: its middle and axes; rows: (radius, height, points,
    where it starts in turns) from the outside in, the last one a single point; first: a finished ring it starts from."""
    end, F = frame; V, N, flat, T, ids, starts = [], [], [], [], [], []; k = 0
    if first is not None:
        q = (first[0] - end) @ F; rows = [(np.hypot(q[:, 0], q[:, 1]).mean(), q[:, 2].mean(), len(q), first[2]), *rows]
    rz = np.array([r[:2] for r in rows], float); far = np.concatenate([np.cumsum(np.hypot(*np.diff(rz, axis=0).T)[::-1])[::-1], [0]]); d = np.gradient(rz, axis=0)
    for i, (r, z, n, p) in enumerate(rows):
        a = TAU * (p + np.arange(n) / n); e = np.stack([np.cos(a), np.sin(a)], 1); P = end + np.concatenate([e * r, np.full((n, 1), z)], 1) @ F.T if i or first is None else first[0]
        V.append(P); N.append(np.concatenate([e * d[i, 1] * (n > 1), np.full((n, 1), max(-d[i, 0], 1e-4))], 1) @ F.T); flat.append(e * far[i]); ids.append(np.arange(k, k + n)); starts.append(p); k += n
    for a, b, p, q in zip(ids, ids[1:], starts, starts[1:]):
        T += between(a, b, p, q) if len(b) > 1 else [(a[i], a[(i + 1) % len(a)], b[0]) for i in range(len(a))]
    T = np.array(T); flat = np.vstack(flat); return draft.add(np.vstack(V), T, np.vstack(N), reach=reach, fine=fine, skin=flat[T])


def husk(clay, body, steps, share=1.0, foot=1.0):
    """The outline of a ragged thing as a plain round body: at each of these places along its middle line (metres) the
    radius it fills on average, and closed where the last of its points end. foot: how much of that it has at its foot."""
    line = np.vstack([body.line, body.line[-1] + unit(body.line[-1] - body.line[-20]) * .03]); q = spline(line[::25], 260); at = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    P = clay.points()[::3]; k = np.concatenate([((P[i:i + 4000, None] - q[None]) ** 2).sum(2).argmin(1) for i in range(0, len(P), 4000)])
    d = P - q[k]; far = np.linalg.norm(d, axis=1); z = at[k]; end = np.quantile(z, .998)
    _, a, b = frames(q); side = np.floor((np.arctan2((d * b[k]).sum(1), (d * a[k]).sum(1)) / TAU % 1) * 12).astype(int); zr = []
    for s in steps:                                 # how far it reaches to each of twelve sides, on average
        near = np.abs(z - s) < .0025; reach = [np.quantile(far[near & (side == i)], .98) for i in range(12) if (near & (side == i)).any()]
        if s < end - .002 and reach:
            zr.append((s, np.mean(reach) * share * (foot + (1 - foot) * float(step(0, .006, s)))))
    return Round(line[::25], [*zr, (end, 0)], 200, 8)


EDGE = (-1, 1)


def light(name, piece, level, swell=1.0):
    """The light mesh of a piece at one of its three levels."""
    d = Draft(swell)
    if name.startswith('bud'):
        at, n, top, reach = (((0, .29, .54, .74, .90), 7, 'cap', .004), ((0, .36, .74), 5, 'cap', .006), ((0, .70), 3, 'point', .015))[level]
        d.group('body'); drum(d, piece['body'], at, n, top, reach=reach)
    elif name.startswith('flower'):
        flower_light(d, piece, level)
    elif name == 'fruit_a':
        body, stub = piece['body'], husk(piece['clays']['dry'], piece['stub'], (.0015, .006, .011, .018, .025, .032, .039, .044)); d.group('body')
        if level == 2:
            spindle(d, body, .50, 4, .975); d.group('dry'); c, t, a, b = (q[0] for q in stub.frame(np.array([stub.z[-1] * .90]))); r = 1.25 * swell * np.interp(.7, stub.s / stub.length, stub.r)
            ring = np.array([c + (a * math.cos(q) + b * math.sin(q)) * r for q in TAU * np.arange(3) / 3]); foot = stub.line[0]; F = [(j, 3, (j + 1) % 3) for j in range(3)] + [(0, 1, 2)]
            d.add(np.vstack([ring, foot]), F, np.vstack([ring - c + t * r * .5, -t]), [(0, 3), (0, 1), (1, 2), (2, 0)], reach=.012)
        else:
            drum(d, body, ((0, .21, .47, .74, .93), (0, .34, .74))[level], (7, 5)[level], 'point', reach=(.004, .006)[level]); d.group('dry')
            drum(d, stub, ((.03, .30, .62, .95), (.04, .92))[level], (6, 4)[level], 'crown', foot=False, reach=(.006, .009)[level], drop=(0, .006)[level])
    elif name == 'fruit_open':
        split_light(d, piece, level)
    else:
        hole_light(d, piece, level)
    much = BUDGET[name if name in BUDGET else name.split('_')[0]][level]
    if d.low.triangles() > much:
        raise SystemExit(f'[blooms] {name} level {level}: {d.low.triangles()} triangles, more than {much}')
    return d


def spindle(draft, body, at, sides, end=1.0, reach=.015):
    """The simplest light mesh of a round body: a ring where it is widest, a point below and a point above it."""
    s = at * body.length; r, z = (np.interp(s, body.s, q) for q in (body.r + body.up.mean(1), body.z)); th = TAU * np.arange(sides) / sides; z = np.array([z]); c = body.frame(z)[0]
    (lo, hi), way = body.frame(np.array([0, np.interp(end * body.length, body.s, body.z)]))[0], body.frame(z)[1][0]
    P = np.vstack([c + body.around(z, th)[0] * r * math.pi / (sides * math.sin(math.pi / sides)) * draft.swell, lo, hi + way * .0006]); k = sides
    F = [(k, (j + 1) % k, j) for j in range(k)] + [(j, (j + 1) % k, k + 1) for j in range(k)]
    draft.add(P, F, np.vstack([body.normal(np.array([s]), th)[0], -way, way]), [(0, k), *((j, (j + 1) % k) for j in range(k))], reach)


def flower_light(d, piece, level):
    body, (end, F), leaves = piece['body'], piece['frame'], piece['leaves']
    if level == 2:                                  # a funnel and a dish, eight-cornered, with all the petals on it
        d.group('tube'); s = np.array([.0, .50, .88]) * body.length; r, z = (np.interp(s, body.s, q) for q in (body.r + body.up.mean(1), body.z)); foot = body.frame(z[:1]); rows = []
        for i in (1, 2):
            p = .125 * (i % 2); th = TAU * (p + np.arange(4) / 4); rows.append((body.frame(z[i:i + 1])[0] + body.around(z[i:i + 1], th)[0] * r[i] * 1.11 * d.swell, body.normal(s[i:i + 1], th)[0], p))
        P = np.vstack([rows[0][0], rows[1][0], foot[0]]); N = np.vstack([rows[0][1], rows[1][1], -foot[1]]); a = np.arange(4)
        d.add(P, [(8, (j + 1) % 4, j) for j in range(4)] + between(a, a + 4, rows[0][2], rows[1][2]), N, [(8, 0), (0, 4)], .012)
        q = (np.array([leaf.M[-1] - (leaf.M[-1] - end) * .10 for k, leaf in leaves.items() if not k.startswith('petal2')]) - end) @ F
        rim, high = np.hypot(q[:, 0], q[:, 1]).mean() * .97 * d.swell, q[:, 2].mean() * .8; under = rows[1]
        d.group(*(k for k in piece['clays'] if k != 'tube')); a = TAU * np.arange(8) / 8; e = np.stack([np.cos(a), np.sin(a), 0 * a], 1); out = end + (e * rim + [0, 0, high - HAIR_APART]) @ F.T
        i4, i8 = np.arange(4), np.arange(8) + 4; T = np.array(between(i4, i8, under[2], 0.0)); low = (under[0] - end) @ F; r0 = np.hypot(low[:, 0], low[:, 1]).mean(); b = TAU * (under[2] + np.arange(4) / 4)
        flat = np.vstack([np.stack([np.cos(b), -np.sin(b)], 1) * r0, np.stack([np.cos(a), -np.sin(a)], 1) * (r0 + math.hypot(rim - r0, high - low[:, 2].mean()))])
        d.add(np.vstack([under[0], out]), T, np.vstack([(np.stack([np.cos(b), np.sin(b), 0 * b - .8], 1)) @ F.T, (e * .25 - [0, 0, 1]) @ F.T]), reach=.020, skin=flat[T])
        dial(d, (end, F), [(rim, high, 8, 0.0), (0, .0035, 1, 0.0)], reach=.020)
        return
    d.group('tube'); ring = drum(d, body, ((0, .33, .69, .985), (0, .52, .985))[level], (8, 6)[level], None, swell=1.0)      # (what it lacks the petals make up for)
    if level == 0:
        d.group('stamens'); dial(d, (end, F), ((.0207, .0050, 11, 0.0), (.0105, -.0016, 7, 0.0), (0, -.0145, 1, 0.0)), ring)
    else:                                           # farther off it is wider, the petals' feet drawn on its rim: between two petals there is no gap down to the skin
        a = TAU * np.arange(7) / 7; e = np.stack([np.cos(a), np.sin(a), 0 * a], 1); d.group('stamens', *(k for k in leaves if k[5] != '2'))
        stack(d, [ring, (end + (e * .0242 + [0, 0, .0038]) @ F.T, e @ F.T, 0.0)]); dial(d, (end, F), ((.0242, .0038, 7, 0.0), (0, -.0110, 1, 0.0)))
    P = (piece['clays']['pistil'].points() - end) @ F; tip = P[P[:, 2] > .0105]; mid = tip[:, :2].mean(0); wide = np.quantile(np.linalg.norm(tip[:, :2] - mid, axis=1), .90); high = np.quantile(tip[:, 2], .97)
    low_ = P[np.abs(P[:, 2] + .002) < .002][:, :2].mean(0); neck = P[np.abs(P[:, 2] - .0070) < .001][:, :2].mean(0); rows = []
    for (x, y), r, z, n, lean in ((low_, .0023, -.0124, 3, 0), (neck, .0022, .0080, 3, 0), (mid, wide * 1.08, high, 5, .5))[:: 1 if level == 0 else 2]:
        n = 3 if level else n; a = TAU * np.arange(n) / n; e = np.stack([np.cos(a), np.sin(a), 0 * a], 1); rows.append((end + (e * r + [x, y, z]) @ F.T, (e + [0, 0, lean]) @ F.T, 0.0))
    d.group('pistil')
    if level == 0:
        stack(d, rows[:2]); d.group('pistil', 'stamens')      # (what shows between its fingers is the throat below)
    stack(d, rows[-2:], (end + F @ [*mid, high + .0004], F[:, 2]), True)
    for key, leaf in leaves.items():
        whorl = int(key[5]); few = sum(k.startswith('petal1') for k in leaves) > 9
        if level and whorl == 2:                    # farther off a green one is a mere point under the white ones, as many as there is room for
            if d.low.triangles() + 2 <= BUDGET['flower'][1]:
                d.group(key); flag(d, leaf, *2 * [[(.10, EDGE), (1, (0,))]], grow=1.25, reach=.008)
            continue
        d.group(key)
        if level:
            flag(d, leaf, *2 * [[(.03, (0,)), (.52, EDGE), (1, (0,))]], grow=1.10, reach=.008)
        elif whorl == 2:
            flag(d, leaf, *2 * [[(.05, EDGE), (.58, EDGE), (1, (0,))]], reach=.006)
        elif whorl == 1:                            # the lower round, half hidden under the upper one
            flag(d, leaf, [(.04, EDGE), (.42, EDGE if few else (-1, 0, 1)), (.82, EDGE), (1, (0,))], [(.04, EDGE), (.42, EDGE), (.82, EDGE), (1, (0,))], reach=.006)
        else:
            flag(d, leaf, [(.04, EDGE), (.36, (-1, 0, 1)), (.70, EDGE), (.89, EDGE), (1, (0,))], [(.04, EDGE), (.36, EDGE), (.70, EDGE), (.89, EDGE), (1, (0,))], reach=.006)


def split_light(d, piece, level):
    leaves, heart = piece['leaves'], piece['heart']
    for key, leaf in leaves.items():
        d.group(key, 'foot')                        # (the felt round the foot is drawn on the lobes)
        if level == 0:
            wide = (-1, -.36, .36, 1)
            flag(d, leaf, [(.01, EDGE), (.28, (-1, 0, 1)), (.56, (-1, 0, 1)), (.84, EDGE), (1, (0,))], [(.01, EDGE), (.28, wide), (.56, wide), (.84, EDGE), (1, (0,))],
                 1.02 / d.swell ** .5, reach=.009, lift=(.0, .0012), rim=-1, pad=.0024)
        elif level == 1:
            rows = [(.01, EDGE), (.44, (-1, 0, 1)), (.82, EDGE), (1, (0,))]; flag(d, leaf, rows, rows, 1.03 / d.swell ** .3, reach=.010, lift=(.0, .0016), rim=-1, pad=.0024)
        else:
            flag(d, leaf, *2 * [[(.0, (0,)), (.52, EDGE), (1, (0,))]], grow=1.10, reach=.012, rim=-1, pad=.002)
    # (down to the foot, so that nobody looks through between two lobes, and no stouter than they leave room for)
    d.group('heart'); drum(d, heart, ((.0, .42, .66, .86), (.0, .60), (.64,))[level], (8, 6, 4)[level], 'cap', foot=False, reach=(.005, .007, .009)[level], swell=None if level == 2 else 1.04)
    if level < 2:
        base = np.array([leaf.at(u, .01, -1)[0] for leaf in leaves.values() for u in (-.98, .98)])
        d.group('foot'); lid(d, base[np.argsort(np.arctan2(base[:, 1], base[:, 0]))] * [1.30, 1.30, 1], np.array([0, 0, -1.0]))
        stub = husk(piece['clays']['dry'], piece['stub'], (.0005, .005, .009, .015, .021, .027, .032, .036), foot=.3)
        d.group('dry'); drum(d, stub, ((.0, .26, .62, .95), (.0, .92))[level], (6, 3)[level], 'crown', foot=False, reach=(.006, .009)[level])
    else:                                           # a pointed cup under the lobes
        a = np.array([leaf.at(1.0, .52, -1)[0] for leaf in leaves.values()]); foot = np.array([0, 0, -SINK]); a = a[np.argsort(np.arctan2(a[:, 1], a[:, 0]))]; d.group('foot', *leaves)
        d.add(np.vstack([a, foot]), [(4, (j + 1) % 4, j) for j in range(4)], np.vstack([a * [1, 1, 0], [0, 0, -.02]]), [(4, 0)], .012)


def hole_light(d, piece, level):
    """The rim down to where it is hidden under the skin, the lip, and the hollow behind it. The farthest one has no hollow:
    a dark floor just below the lip, on a long skirt, so that it can stand on a skin that has no opening."""
    G, h, out, top = piece['grid'], piece['rows']['h'].mean(1), piece['rows']['out'].mean(1), piece['rows']['top']; m, k = G.shape[:2]; i = np.arange(m)
    def row(test):
        return int(i[test][0])
    lines = {'skirt': 2, 'edge': row(h > -.0010), 'slope': row(out < .52), 'top': top, 'lip': row((i > top) & (h < .0050)), 'throat': row((i > top) & (h < -.0130)), 'hollow': row((i > top) & (h < -.0560))}
    back = (np.array([0, 0, -.1000]) + [0, G[-1, 0, 1], 0], np.array([0, 0, 1.0])); d.group('body')
    used = (('skirt', 'edge', 'slope', 'top', 'lip', 'throat', 'hollow'), ('skirt', 'edge', 'top', 'lip', 'hollow'), ('skirt', 'edge', 'top', 'lip'))[level]
    def places(what, n, start):                     # the model's own form there, its lumps left out
        r = lines[what]; at = np.round((start + np.arange(n) / n) * k).astype(int) % k; w = max(2, int(k / n * .22))
        return np.mean([np.roll(G[max(0, r - 5):r + 6].mean(0), -q, 0)[at] for q in range(-w, w + 1)], 0)
    def ring(what, n, start=0.0, side=0):           # ... and the way the light mesh faces there: halfway between the faces on both its sides, or like one of them (side 1 the next, -1 the last)
        i = used.index(what); P = places(what, n, start); along = np.roll(P, -1, 0) - np.roll(P, 1, 0)
        before = places(used[i - 1], n, start) if i else P; after = places(used[i + 1], n, start) if i + 1 < len(used) else back[0]
        return P, unit(unit(np.cross(along, P - before)) * (side < 1) + unit(np.cross(along, after - P)) * (side > -1)), start
    if level == 2:
        a, b = ring('edge', 6), ring('top', 6); skirt = (a[0] * [1, 1, 0] * 1.02 - [0, 0, .055], unit(a[1] * [1, 1, 0]), 0.0)
        stack(d, [skirt, a, b], (b[0].mean(0) * [1, 1, 0] + [0, 0, .0040], np.array([0, 0, 1.0])), True, reach=.012)
        return
    n = (20, 12)[level]; half = .5 / n
    rim = [ring('edge', n, side=1), ring('slope', n, half), ring('top', n), ring('lip', n, half)] if level == 0 else [ring('edge', n, side=1), ring('top', n), ring('lip', n)]
    stack(d, [ring('skirt', n, half if level == 0 else 0.0), ring('edge', n, side=-1)], fine=.45, reach=.006); stack(d, rim, reach=.006)      # (creased where it goes under the skin)
    stack(d, [rim[-1], *([ring('throat', n)] if level == 0 else []), ring('hollow', n // 2)], back, True, fine=.5, reach=.010)


# ---- the atlas and the bake ------------------------------------------------------------------------------------------
# Every piece's level has a field of its own (x, y, width, height, in 1/2048 of the atlas), so the far mip levels mix a
# piece only with itself.
FIELDS = {'flower_a': (0, 0, 800, 800), 'flower_b': (800, 0, 800, 800), 'bud_b': (1600, 0, 448, 440), 'bud_a': (1600, 440, 448, 360),
          'hole_a': (0, 800, 640, 780), 'hole_b': (640, 800, 640, 780), 'fruit_open': (1280, 800, 768, 480), 'fruit_a': (1280, 1280, 768, 300)}
_x = 0
for _n, _w1, _w2 in (('flower_a', 260, 124), ('flower_b', 260, 124), ('hole_a', 240, 120), ('hole_b', 240, 120), ('fruit_open', 200, 100), ('fruit_a', 136, 124)):
    FIELDS[_n + '_lod1'] = (_x, 1580, _w1, 268); FIELDS[_n + '_lod2'] = (_x + _w1, 1580, _w2, 268); _x += _w1 + _w2
for _i, _n in enumerate(('bud_a', 'bud_b')):
    FIELDS[_n + '_lod1'] = (_i * 420, 1848, 260, 200); FIELDS[_n + '_lod2'] = (_i * 420 + 260, 1848, 160, 200)


def outline(P, px=.0008):
    """How much of the view points cover, seen from fifteen sides, on average (square metres)."""
    return float(np.mean([cells(P, az, el, px) for el in (-20, 20, 65) for az in range(0, 180, 36)]))


def fitted(name, piece, level, want):
    """A piece's light mesh, as stout as it must be to cover as much as the model does (`want`): no piece grows or shrinks
    when its level changes. Returns it and what it covers as a share of that."""
    swell = 1.0
    for _ in range(12):
        d = light(name, piece, level, swell); got = outline(np.vstack([dots(p['V'], p['F'], .0008) for p in d.low.parts])) / want
        if name.startswith('hole') or abs(got - 1) < .012:
            break
        swell = float(np.clip(swell * got ** -.7, .9, (1.08, 1.4, 1.7)[level]))      # (near by it keeps the model's own proportions)
    return d, got


def ground(name):
    """The skin a piece stands on, there only while the occlusion is worked out: it shades the foot, or a hole's rim."""
    r, a = np.linspace(.056, .130, 12) if name.startswith('hole') else np.linspace(.0, .045, 8), TAU * np.arange(48) / 48; x, y = r[:, None] * np.cos(a), r[:, None] * np.sin(a)
    z = -.0005 - x ** 2 / (2 * COLUMN) if name.startswith('hole') else np.full_like(x, .0035) - (x ** 2 + y ** 2) * 6
    c = Clay().add(np.stack([x, y, z], -1), np.array([.5, .5, .5, .5]), np.zeros((len(r), 49, 2)), SKIN, ends=(False, False)); return c.object('ground')


def model(piece, groups, away, sky=None):
    """The model as one object, group by group, each moved to its place `away`: `groups` names the parts in each. Every
    point keeps where it was at home (the grain is drawn there) and, if given (for a bake), how much of the sky it sees
    there. A petal that is baked alone is drawn from its open sheets."""
    whole, home, occ = Clay(), [], []
    for at, parts in zip(away, groups):
        for k in parts:
            c, seen = piece['clays'][k], sky[k] if sky else None; sheets = getattr(piece.get('leaves', {}).get(k), 'sheets', None)
            if sky and sheets and len(parts) == 1:
                c, i = sheets; seen = np.concatenate([seen[i], np.full((c.n - len(i), 4), .50, np.float32)])      # (then come the anthers that hang over it)
            whole.put(c, t=at); home.append(c.points()); occ.append(seen)
    o = whole.object('model'); o.data.attributes.new('home', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.vstack(home).astype(np.float32).ravel())
    if sky:
        o.data.attributes.new('occ', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.vstack(occ).astype(np.float32).ravel())
    return o


def skylight(piece, samples):
    """How much of the sky every point of a piece sees, each part in its place among the others, standing on the plant."""
    parts = list(piece['clays']); o = model(piece, [parts], [np.zeros(3)]); occlude({'model': o}, samples)
    a = np.empty(4 * len(o.data.vertices), np.float32); o.data.color_attributes['occ'].data.foreach_get('color', a); bpy.data.meshes.remove(o.data)
    return dict(zip(parts, np.split(a.reshape(-1, 4), np.cumsum([piece['clays'][k].n for k in parts])[:-1])))


def finished(d, name, **kw):
    """A light mesh as a Blender object, shaded the way its model faces."""
    o = d.low.object(name, **kw); o.data.normals_split_custom_set_from_vertices(np.vstack([p['N'] for p in d.low.parts]).tolist())
    return o


def bright(colour):
    return colour[..., :3] @ np.array([.2126, .7152, .0722], np.float32)


def lets_light_through(d, field, w, h):
    """The texels of a field that belong to petals, stamens or pistil."""
    mask = np.zeros((h, w), bool)
    for p in d.low.parts:
        if not d.groups[p['piece']][0].startswith(('petal', 'stamens', 'pistil')):
            continue
        for a, b, c in (p['uv'] * 2048 - np.array(field[:2])) / np.array(field[2:]) * [w, h]:
            (x0, y0), (x1, y1) = (np.clip(q, 0, [w, h]).astype(int) for q in (np.minimum(np.minimum(a, b), c) - 2, np.maximum(np.maximum(a, b), c) + 3)); y, x = np.mgrid[y0:y1, x0:x1] + .5
            turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); inside = np.ones(x.shape, bool)
            for p0, p1 in ((a, b), (b, c), (c, a)):     # a texel and a half of air, so that none along the rim is missed
                e = p1 - p0; inside &= ((e[0] * (y - p0[1]) - e[1] * (x - p0[0])) * np.sign(turn)) / max(np.hypot(*e), 1e-9) > -1.5
            mask[y0:y1, x0:x1] |= inside
    return mask


def bake_level(d, piece, sky, field, scale, samples, far=.040):
    """Bake the model onto a light mesh, every group from its own parts of the model, all of them side by side in the
    scene. Comes back as arrays, each with whether a texel was met: colour; normal; occlusion, roughness and how much
    light passes through."""
    w, h = int(field[2] * scale), int(field[3] * scale); mat = bpy.data.materials.new('target'); mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage'); mat.node_tree.nodes.active = node; node.select = True; images = {}
    for what, *_ in PASSES:
        im = images[what] = bpy.data.images.new('bake_' + what, w, h, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.generated_color = (0, 0, 0, 0)
    away = np.array([(1 + .4 * (i % 8), .4 * (i // 8), 0) for i in range(len(d.groups))]); high = model(piece, d.groups, away, sky)
    low, cage = finished(d, 'light', field=field, away=away), d.low.object('cage', field=field, away=away, cage=True); low.data.materials.append(mat); cage.hide_render = True
    bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active = low
    for what, how, face in PASSES:
        show(face); node.image = images[what]; bpy.context.scene.cycles.samples = samples
        bpy.ops.object.bake(type=how, use_selected_to_active=True, use_cage=True, cage_object=cage.name, max_ray_distance=far, margin=0, use_clear=False)
    out = {}
    for what, im in images.items():
        a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); out[what] = a.reshape(h, w, 4); bpy.data.images.remove(im)
    met = (out['normal'][..., 3] > .5) & (out['normal'][..., 2] > .66)      # (a ray that only grazed the model's edge says nothing about the face it was meant for)
    for a in out.values():
        a[..., 3] *= met
    out['normal'][..., :2] = .5 + (out['normal'][..., :2] - .5) * (1 - out['orm'][..., 2:3])      # (soft surfaces: see make_surfaces)
    out['orm'][..., 2] = step(.30, .74, bright(out['colour'])) * lets_light_through(d, field, w, h)      # the whiter, the more
    for o in (high, low, cage):
        bpy.data.meshes.remove(o.data)
    bpy.data.materials.remove(mat)
    return out


def run_on(px, cover, steps=26):
    """Values carried on over the empty texels beside them, one texel at a time: a rim whose rays met nothing takes after
    its own piece of skin, and only what lies farther off is left to the average of what is near (fill)."""
    px, have = px * cover[..., None], cover.copy()
    for _ in range(steps):
        total, sum_ = np.zeros(have.shape, np.float32), np.zeros_like(px)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            near = np.roll(have, (dy, dx), (0, 1)) * np.float32(1 if dy == 0 or dx == 0 else .5); total += near; sum_ += np.roll(px, (dy, dx), (0, 1)) * near[..., None]
        new = ~have & (total > 0); px[new] = sum_[new] / total[new][:, None]; have |= new
    return fill(px, have)


def write_maps(atlas, folder):
    """The three finished maps, every gap filled, as JPEG with its colours at full size (a normal map's are directions).
    The colour is the bare thing's; what shades it from its own surroundings is in the occlusion alone, with the light that
    a pale thing throws back into its own folds counted in: white petals never shade one another as deeply as green scales
    do. The third map's blue tells how much light passes through."""
    size, cover = atlas.size, atlas.cover; col, orm, n = (run_on(atlas.maps[what], cover) for what in ('colour', 'orm', 'normal')); col = np.clip(col, 0, 1)
    n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6); out = {}
    sky = np.clip(orm[..., 0] * 1.05, 0, 1); orm = np.stack([sky / (1 - bright(col) * (1 - sky)), np.clip(orm[..., 1], .2, 1), orm[..., 2]], -1)
    srgb = np.where(col <= .0031308, col * 12.92, 1.055 * np.maximum(col, 1e-6) ** (1 / 2.4) - .055)
    for what, px, quality in (('base_color', srgb, 92), ('normal', n * .5 + .5, 88), ('occlusion_roughness_metallic', orm, 84)):
        path = pathlib.Path(folder) / f'{NAME}_{what}.jpg'; spec = oiio.ImageSpec(size, size, 3, oiio.UINT8); spec.attribute('Compression', f'jpeg:{quality}'); spec.attribute('jpeg:subsampling', '4:4:4')
        im = oiio.ImageOutput.create(str(path)); im.open(str(path), spec); im.write_image((np.clip(px[::-1], 0, 1) * 255 + .5).astype(np.uint8)); im.close()
        im = bpy.data.images.load(str(path)); im.name = f'{NAME}_{what}'; im.colorspace_settings.name = 'sRGB' if what == 'base_color' else 'Non-Color'; im.pack(); out[what] = im
        print(f'[blooms] {what}: {path.stat().st_size / 1e6:.2f} MB')
    return out, float(cover.mean())


def no_metal(path):
    """Set the metal factor of a written file's material to nothing: its third map's blue is something else. (Told so
    beforehand, the exporter would put that map together anew, without its blue.)"""
    raw = path.read_bytes(); n = int.from_bytes(raw[12:16], 'little'); told = json.loads(raw[20:20 + n])
    for m in told['materials']:
        m['pbrMetallicRoughness']['metallicFactor'] = 0
    text = json.dumps(told, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4); rest = raw[20 + n:]
    path.write_bytes(raw[:8] + (20 + len(text) + len(rest)).to_bytes(4, 'little') + len(text).to_bytes(4, 'little') + b'JSON' + text + rest)


SOURCE = 'scripts/bake_saguaro_blooms.py: modelled whole, light meshes drawn from the same shapes (no decimation), Cycles bake'
UNITS = 'metres, Y up and away from the skin, Z up the plant, origin where the piece sits; buds, flowers and fruit go on 0.006 below it, a hole 0.1'


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    def option(name, default):
        return argv[argv.index(name) + 1] if name in argv else default
    draft = '--draft' in argv; size = int(option('--size', 2048)); wanted = option('--only', ','.join(PIECES)).split(',')
    out = pathlib.Path(option('--out', str(pathlib.Path(tempfile.gettempdir()) / NAME if draft or '--only' in argv else OUT)))      # (a draft or a part never lands on the finished file by itself)
    setup(); bpy.context.scene.cycles.use_denoising = False; make_surfaces(.025)
    k = 1 if draft else 2; NET[0] = .55 if draft else 1.0      # baked at twice the size and brought down, for clean edges
    atlas = Atlas(size); done, report = [], {'asset': NAME, 'source': SOURCE, 'units': UNITS, 'mapSize': size, 'pieces': {}}
    for name in wanted:
        piece = build(name); rec = report['pieces'][name] = {}
        for m in looks():                           # how far shade reaches: a hole is deep
            next(n for n in m.node_tree.nodes if n.type == 'AMBIENT_OCCLUSION').inputs['Distance'].default_value = .120 if name.startswith('hole') else .025
        floor = ground(name); sky = skylight(piece, 4 if draft else 16); bpy.data.meshes.remove(floor.data)
        want = outline(np.vstack([c.points() for c in piece['clays'].values()]))
        for level in range(3):
            d, got = fitted(name, piece, level, want); field = FIELDS[name if level == 0 else f'{name}_lod{level}']; d.low.unwrap(); scale, full = pack(d.low, field)
            atlas.take(field, bake_level(d, piece, sky, field, k * size / 2048, 1 if draft else 4, .130 if name.startswith('hole') else .040), k)
            o = finished(d, f'{name}_lod{level}'); done.append(o); o.hide_render = True      # (all pieces stand on the origin: a finished one must not shade the next)
            V = np.array([v.co[:] for v in o.data.vertices]); fine = scale * size / 2048 / 1000
            rec[f'lod{level}'] = dict(triangles=len(o.data.polygons), height=round(float(V[:, 2].max()), 4), radius=round(float(np.hypot(V[:, 0], V[:, 1]).max()), 4),
                                      size=[round(float(q), 4) for q in (np.ptp(V[:, 0]), np.ptp(V[:, 2]), np.ptp(V[:, 1]))], texelsPerMillimetre=round(fine, 2))
            print(f"[blooms] {name} level {level}: {len(o.data.polygons)} triangles, drawn {d.swell:.2f} as stout, covers {got * 100:.0f} % of what the model does, "
                  f"{seen_from_behind(d.low, .002)[1] * 100:.2f} % of glances meet a back, {fine:.2f} texels a millimetre, field {full * 100:.0f} % full", flush=True)
        if name.startswith('hole'):                 # the radius of the opening at its narrowest, and of the rim where it dips under the skin
            r = piece['rows']; h = r['h'].mean(1); far_ = np.linalg.norm(piece['grid'][..., :2], axis=2).mean(1); q = np.arange(len(h)); m = int(np.argmin(np.abs(h[:r['top']])))
            rec.update(mouth=round(float(far_[(q > r['top']) & (h > -.03)].min()), 4), rim=round(float(far_[m]), 4), depth=.1, bentToRadius=COLUMN)
    with tempfile.TemporaryDirectory() as folder:
        maps, cover = write_maps(atlas, folder); mat = finished_material(maps); mat.name = NAME
        bpy.ops.object.select_all(action='DESELECT')
        for o in done:
            o.hide_render = False; o.data.materials.append(mat); o.select_set(True)
        bpy.context.view_layer.objects.active = done[0]; out.mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=str(out / (NAME + '.glb')), export_format='GLB', use_selection=True, export_normals=True, export_texcoords=True, export_yup=True,
                                  export_materials='EXPORT', export_image_format='AUTO')
    no_metal(out / (NAME + '.glb')); report['atlasFull'] = round(cover, 3); report['bytes'] = (out / (NAME + '.glb')).stat().st_size
    (out / (NAME + '.json')).write_text(json.dumps(report, indent=2) + '\n', newline='\n')
    print('[blooms]', json.dumps(report)[:1500])


if __name__ == '__main__':
    main()
