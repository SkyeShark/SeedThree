"""The Joshua tree's clusters (Yucca brevifolia): in flower, in fruit, both at once, and last year's empty stalk.

    blender -b --factory-startup --python scripts/bake_joshua_panicles.py -- [--photo pods.jpg] [--size 2048]
                                                                              [--only flowers_a,dry_b] [--draft]

(--factory-startup keeps user add-ons out of the background run; point BLENDER_USER_RESOURCES at an empty folder so the
factory preferences never touch your own.) Writes assets/fruits/joshua_panicles.glb, one material and one texture set
shared by 21 nodes, <cluster>_lod0 / _lod1 / _lod2, and joshua_panicles.json with their sizes and triangle counts.
Metres, Y up along the stalk, the origin where the stalk leaves the leaf head; the stalk runs on 8 cm below it.

- flowers_a, flowers_b: some hundred and forty waxy, half-closed flowers on short side branches, each branch's young
  buds in the middle of its older flowers, withered bracts at the foot. a is the broad egg, b the taller cone.
- fruit_a, fruit_b: pods standing off a branched stalk at all angles, the shrivelled petals of the flower still round
  each one's foot. a is the dense, speckled cluster, b a tall one with plainer pods and more of the withered petals.
- both_a: pods below, late flowers above, on one stalk.
- dry_a, dry_b: the empty stalk, side branches with the stubs the pods broke from, torn bracts on its lower half; b
  still has some dried petals and one old pod.

How it is made:
1. The model, whole and in detail: a flower is six thick petals, a pod has its seams, a withered petal its curl. They are
   crowded together until they only touch. The pods' skin is a photograph's: the seen side of six pods, unrolled, the
   light divided out of it.
2. The light meshes, drawn over the model at three levels. Near by every outer flower, pod and twig is a small piece of its
   own, so the outline is made of real flowers, and a shell between them stands for what is behind. Farther off a shell
   takes the flowers over: a closed surface with a point on each flower and in the gaps, fitted to the model's real depth
   by least squares. The last level is one body (the dry stalk: its axis and longest twigs). Every level is brought to the
   outline of the same model, so a change of level shows no jump in size, and every one is baked from that model, so it
   shows none in colour. No piece is closed off where it can't be seen, none may be looked into, none hangs loose.
3. The bake: how much sky each point of the model sees in its place in the crowd, kept with the point; then every piece on
   its own, away from its neighbours, and the shells from what stands behind the pieces.
"""
import bpy, bmesh, math, json, sys, pathlib, tempfile, urllib.request
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from fruit_bake_lib import setup, principled, noise

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'fruits'
NAME = 'joshua_panicles'
FLOOR = -0.004                                     # no shell reaches lower: the stalk goes on alone
SINK = 0.08                                        # the stalk goes on this far below the origin, into the leaf head
# the photograph the pods' skin is taken from (CC0, iNaturalist observation 351334098), kept with the other photographs
PHOTO = {'url': 'https://inaturalist-open-data.s3.amazonaws.com/photos/641122882/original.jpg', 'file': 'joshua_pods_641122882.jpg'}
TAU = 2 * math.pi
GOLDEN = math.pi * (3 - math.sqrt(5))


# ---- small helpers ---------------------------------------------------------------------------------------------------
def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, f):
    return np.asarray(a) * (1 - np.asarray(f)[..., None]) + np.asarray(b) * np.asarray(f)[..., None]


def lumps(p, size, seed, n=8):
    """Smooth random bumps about `size` metres across, roughly -1..1: a handful of waves crossing at random."""
    r = np.random.default_rng(seed)
    k = unit(r.normal(size=(n, 3))) * (TAU / size) * r.uniform(0.6, 1.3, (n, 1))
    return np.sin(p @ k.T + r.uniform(0, TAU, n)).sum(-1) / math.sqrt(n) * 0.8


def stand(a, spin=0.0):
    """The rotation (its columns: the piece's own x, y, z) that stands a piece built along +Z on the direction a."""
    a = unit(np.asarray(a, float))
    h = np.array([0.0, 0, 1]) if abs(a[2]) < 0.95 else np.array([1.0, 0, 0])
    x = unit(np.cross(h, a)); y = np.cross(a, x)
    return np.stack([x * math.cos(spin) + y * math.sin(spin), y * math.cos(spin) - x * math.sin(spin), a], 1)


def spline(pts, m):
    """m points evenly along a smooth curve through pts (Catmull-Rom)."""
    p = np.asarray(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    q = np.vstack(out + [p[-2:-1]])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    return np.stack([np.interp(np.linspace(0, s[-1], m), s, q[:, k]) for k in range(3)], 1)


def frames(p):
    """Along the points p: the direction, and two more at right angles to it that turn no more than the curve does."""
    t = unit(np.gradient(p, axis=0))
    n = np.empty_like(t)
    h = np.array([1.0, 0, 0]) if abs(t[0][0]) < 0.8 else np.array([0, 1.0, 0])
    n[0] = unit(h - t[0] * (h @ t[0]))
    for i in range(1, len(p)):
        n[i] = unit(n[i - 1] - t[i] * (n[i - 1] @ t[i]))
    return t, n, np.cross(t, n)


# ---- the model: pieces as arrays -------------------------------------------------------------------------------------
PETAL, PAPER, WOOD, POD = range(4)                 # the surfaces a piece can have


class Clay:
    """A piece of the detailed model, gathered part by part: every part is a stack of closed rings. Each point carries its
    colour (linear) and roughness, each face corner its place on the surface in metres (a pod: its place on the skin)."""

    def __init__(self):
        self.P, self.C, self.Q, self.T, self.UQ, self.UT, self.MQ, self.MT, self.n = [], [], [], [], [], [], [], [], 0

    def add(self, P, C, UV, surface, ends=(True, True)):
        """P: (rings, points, 3), turning anticlockwise about the way the rings go. UV has one column more than P (the
        first again), so a surface may wrap round. ends: close the first and the last ring on their centres."""
        m, k = P.shape[:2]
        C = np.broadcast_to(C, (m, k, 4))
        idx = self.n + np.arange(m * k).reshape(m, k)
        nxt = np.roll(idx, -1, 1)
        self.P.append(P.reshape(-1, 3)); self.C.append(C.reshape(-1, 4)); self.n += m * k
        self.Q.append(np.stack([idx[:-1], nxt[:-1], nxt[1:], idx[1:]], -1).reshape(-1, 4))
        self.UQ.append(np.stack([UV[:-1, :-1], UV[:-1, 1:], UV[1:, 1:], UV[1:, :-1]], -2).reshape(-1, 4, 2))
        self.MQ.append(np.full(len(self.Q[-1]), surface))
        for e, row in ((0, 0), (1, m - 1)):
            if not ends[e]:
                continue
            self.P.append(P[row].mean(0, keepdims=True)); self.C.append(C[row].mean(0, keepdims=True))
            hub = np.full(k, self.n); self.n += 1
            a, b, ua, ub = idx[row], nxt[row], UV[row, :-1], UV[row, 1:]
            if e == 0:
                a, b, ua, ub = b, a, ub, ua
            self.T.append(np.stack([a, b, hub], -1)); self.UT.append(np.stack([ua, ub, (ua + ub) / 2], -2))
            self.MT.append(np.full(k, surface))
        return self

    def put(self, other, R=np.eye(3), t=(0, 0, 0), tint=1.0):
        """Another piece, turned and moved into this one, its colour times tint."""
        for P in other.P:
            self.P.append(P @ np.asarray(R).T + np.asarray(t))
        self.C += [c * np.array([tint, tint, tint, 1]) for c in other.C]
        self.Q += [q + self.n for q in other.Q]; self.T += [q + self.n for q in other.T]
        self.UQ += other.UQ; self.UT += other.UT; self.MQ += other.MQ; self.MT += other.MT
        self.n += other.n
        return self

    def points(self):
        return np.vstack(self.P)

    def object(self, name):
        me = bpy.data.meshes.new(name)
        P, C = np.vstack(self.P), np.vstack(self.C)
        Q = np.vstack(self.Q); T = np.vstack(self.T) if self.T else np.zeros((0, 3), int)
        UQ = np.concatenate(self.UQ).reshape(-1, 2); UT = np.concatenate(self.UT).reshape(-1, 2) if self.UT else np.zeros((0, 2))
        loops = np.concatenate([Q.ravel(), T.ravel()]).astype(np.int32)
        size = np.concatenate([np.full(len(Q), 4), np.full(len(T), 3)]).astype(np.int32)
        me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype(np.float32).ravel())
        me.loops.add(len(loops)); me.loops.foreach_set('vertex_index', loops)
        me.polygons.add(len(size))
        me.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(size)[:-1]]).astype(np.int32))
        me.polygons.foreach_set('loop_total', size)
        me.polygons.foreach_set('material_index', np.concatenate(self.MQ + self.MT).astype(np.int32))
        me.polygons.foreach_set('use_smooth', np.ones(len(size), bool))
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.vstack([UQ, UT]).astype(np.float32).ravel())
        me.attributes.new('col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', C.astype(np.float32).ravel())
        me.update(); me.validate()
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        for m in looks():
            me.materials.append(m)
        return o


def blade(M, N, half, bow, thick, k=24, lift=None):
    """Rings round a thin solid sheet with rounded edges: a petal, a bract, a withered strip. M: its middle line (points),
    N: the way its back faces at each, half: its half width, bow: the radius its cross-section is bent to, thick: its
    thickness, lift(u, v): relief along the surface's own outward direction. Returns the rings, and for every point
    where it lies across the sheet (u, -1..1) and on which side (1 the back, -1 the hollow side)."""
    m = len(M)
    T = unit(np.gradient(M, axis=0)); N = unit(N - T * (N * T).sum(1, keepdims=True)); B = np.cross(T, N)
    s = TAU * np.arange(k) / k
    u = np.sin(s); side = np.sign(np.cos(s)) * np.abs(np.cos(s)) ** 0.7
    bow = np.broadcast_to(bow, m)[:, None]; a = u[None] * np.broadcast_to(half, m)[:, None] / bow
    D = N[:, None] * np.cos(a)[..., None] + B[:, None] * np.sin(a)[..., None]
    off = side[None] * np.broadcast_to(thick, m)[:, None] / 2
    if lift is not None:
        off = off + lift
    P = M[:, None] + (D - N[:, None]) * bow[..., None] + D * off[..., None]
    return P, np.broadcast_to(u, (m, k)), np.broadcast_to(side, (m, k))


def sheet_uv(rng, u, half, length):
    """Metres across and along a sheet, from a place of its own, so no two pieces show the same grain."""
    m = len(u); v = np.linspace(0, length, m)[:, None]
    uv = np.stack([u * np.broadcast_to(half, m)[:, None], np.broadcast_to(v, u.shape)], -1) + rng.uniform(0, 4, 2)
    return np.concatenate([uv, uv[:, :1]], 1)


def tube(clay, rng, pts, radius, col, surface=WOOD, k=12, ridges=0.0, knots=0.0, ends=(True, True), rows=None):
    """A stalk through pts; radius along it, colour (r, g, b, roughness) along it. ridges: how deep the furrows that run
    down a dried stalk are (a share of the radius); knots: how lumpy it is."""
    pts = np.asarray(pts, float)
    ln = np.linalg.norm(np.diff(pts, axis=0), axis=1).sum()
    m = rows or max(4, int(ln / 0.0045))
    p = spline(pts, m) if len(pts) > 2 else pts[0] + (pts[1] - pts[0]) * np.linspace(0, 1, m)[:, None]
    f = np.linspace(0, 1, m)
    radius = np.asarray(radius, float); r = np.interp(f, np.linspace(0, 1, radius.size), radius.ravel())
    col = np.atleast_2d(np.asarray(col, float)); c = np.stack([np.interp(f, np.linspace(0, 1, len(col)), col[:, q]) for q in range(4)], 1)
    _, n, b = frames(p)
    th = TAU * np.arange(k) / k
    ring = n[:, None] * np.cos(th)[None, :, None] + b[:, None] * np.sin(th)[None, :, None]
    P = p[:, None] + ring * r[:, None, None]
    seed = int(rng.integers(1 << 30))
    w = np.zeros((m, k))
    if ridges:
        w -= ridges * np.abs(np.sin(th[None] * max(2, k // 4) + 1.5 * np.sin(f[:, None] * 5 + seed % 7))) ** 0.7
    if knots:
        w += knots * lumps(P, 5 * r.mean(), seed)
    P = p[:, None] + ring * (r[:, None] * (1 + w))[..., None]
    uv = np.stack(np.broadcast_arrays((np.arange(k + 1) / k * TAU)[None] * r[:, None], (f * ln)[:, None]), -1) + rng.uniform(0, 4, 2)
    C = np.repeat(c[:, None], k, 1).copy()
    if ridges:
        C[..., :3] *= (1 + 1.1 * np.minimum(w, 0))[..., None]
    clay.add(P, C, uv, surface, ends)
    return p, r


def knob(clay, rng, at, along, size, col, k=8):
    """A small lumpy end or scar."""
    z = np.linspace(-1, 1, 7); th = TAU * np.arange(k) / k
    r = np.sqrt(np.clip(1 - (z * 0.97) ** 2, 0, 1))
    P = np.stack([r[:, None] * np.cos(th), r[:, None] * np.sin(th), np.repeat(z[:, None], k, 1)], -1)
    P = P * (1 + 0.22 * lumps(P, 1.1, int(rng.integers(1 << 30))))[..., None] * np.asarray(size)
    uv = np.zeros((7, k + 1, 2)) + rng.uniform(0, 4, 2)
    clay.add(P @ stand(along, rng.uniform(0, TAU)).T + np.asarray(at), np.append(col, 0.88) if len(col) == 3 else col, uv, WOOD)


# ---- colours (linear reflectance) ------------------------------------------------------------------------------------
CREAM, WAX, LEAFY, MIDRIB, HOLLOW = (.815, .735, .465), (.735, .670, .350), (.425, .435, .120), (.575, .562, .200), (.54, .53, .205)
WHITE, TAN, BROWN = (.80, .70, .51), (.60, .41, .175), (.255, .130, .048)
FRESH, STRAW = (.33, .385, .155), (.43, .34, .185)
DRY_ROSE, DRY_GREY, DRY_KNOB = (.61, .405, .235), (.64, .505, .350), (.135, .072, .038)


# ---- a flower --------------------------------------------------------------------------------------------------------
def petal(clay, rng, L, R, W, az, hug, tip, gape, thick, green):
    """One of a flower's six: a thick, spoon-shaped petal standing on the flower's axis (+Z), its back outward. hug: how
    tightly its cross-section is bent (a share of its distance from the axis; under 1 it bulges on its own, as they do);
    tip: how far it closes over the mouth (radians past the widest place); gape: how far it leans out."""
    m = 21
    v = np.linspace(0, 1, m)
    psi = -1.25 + (1.25 + tip) * v
    rho = R * np.sign(np.cos(psi)) * np.abs(np.cos(psi)) ** np.where(psi > 0, .80, 1.0)      # fuller above its middle than an egg
    z = L * (0.5 + 0.5 * np.sin(psi) / math.sin(1.25))
    lean, r0 = gape * v ** 1.15, rho[0]
    rho, z = r0 + (rho - r0) * np.cos(lean) + z * np.sin(lean), z * np.cos(lean) - (rho - r0) * np.sin(lean)
    M = np.stack([rho, np.zeros(m), z], 1)
    T = unit(np.gradient(M, axis=0)); N = np.stack([T[:, 2], np.zeros(m), -T[:, 0]], 1)
    ph = rng.uniform(0, TAU, 4)
    half = W * np.where(v < .5, .36 + .64 * np.sin(math.pi / 2 * np.minimum(v / .5, 1)) ** .9, (1 - np.clip((v - .5) / .5, 0, 1) ** 2.7) ** .55)
    half = half * (1 + .04 * np.sin(9 * v + ph[0]))
    th = thick * (1 - .3 * v) * np.sqrt(np.clip(half / W / .55, 0, 1))
    k = 24
    s = TAU * np.arange(k) / k; u = np.sin(s)[None]; out = np.cos(s)[None] > 0
    vv = v[:, None]
    # a low keel down the back between two shallow furrows, a wavering rim, a puckered tip
    lift = out * (.00045 * np.exp(-(u / .15) ** 2) - .0004 * np.exp(-((np.abs(u) - .36) / .14) ** 2)) * np.sin(math.pi * np.clip(vv * 1.12, 0, 1))
    lift = lift + .0007 * np.abs(u) ** 3 * np.sin(11 * vv + 2.2 * u + ph[1]) * R / .019
    P, u, side = blade(M, N, half, hug * np.maximum(rho, .5 * R), th, k, lift)
    P = P + (unit(P - np.array([0, 0, L * .5])) * (lumps(P, .0065, int(rng.integers(1 << 30))) * .00045 * step(.55, 1, vv) + lumps(P, .022, int(rng.integers(1 << 30))) * .0006)[..., None])
    # greener at the foot and down the middle, cream toward the tip and paler still along the woolly rim
    g = green
    body = mix(WAX, MIDRIB, np.full(P.shape[:2], .08 + .62 * g))
    c = mix(LEAFY, body, step(-.02, .42 + .2 * g, vv + .05 * u ** 2 + .05 * lumps(P, .02, int(rng.integers(1 << 30)))))
    c = mix(c, MIDRIB, .45 * np.exp(-(u / .26) ** 2) * (1 - step(.45, .95, vv)) * (.45 + g))
    c = mix(c, CREAM, step(.45, 1.0, vv) * (.8 - .45 * g))
    rim = step(.72, 1, np.abs(u)) * step(.1, .4, vv)
    c = mix(c, CREAM, .55 * rim * (1 - .5 * g))
    c = mix(c, HOLLOW, .55 * (side < 0))
    if rng.random() < .22:                          # a bruise, or the rust a thrips leaves
        spot = np.array([rng.uniform(-.6, .6), rng.uniform(.45, .92)])
        c = mix(c, (.36, .23, .10), .55 * np.exp(-(((u - spot[0]) / .16) ** 2 + ((vv - spot[1]) / .05) ** 2)) * (side > 0))
    c = c * rng.uniform(.94, 1.05)
    rough = .47 + .22 * rim + .10 * step(.8, 1, vv)
    ca, sa = math.cos(az), math.sin(az)
    P = P @ np.array([[ca, sa, 0], [-sa, ca, 0], [0, 0, 1]])
    clay.add(P, np.concatenate([c, np.broadcast_to(rough, P.shape[:2])[..., None]], -1), sheet_uv(rng, u, half, 1.15 * L), PETAL)


def flower(rng, L, R, gape=0.06, green=0.2):
    """A flower on its short stalk, its foot at the origin and its mouth up +Z: three outer petals over three inner ones."""
    c = Clay()
    for q in range(6):
        outer = q % 2 == 0
        az = q * math.pi / 3 + rng.normal(0, .05)
        size = rng.normal(1, .035)
        if outer:
            petal(c, rng, L * size * .97, R, R * .62, az, .72, 1.24 + rng.normal(0, .05), gape + abs(rng.normal(0, .035)), .0044 * R / .019, green)
        else:
            petal(c, rng, L * size, R * .90, R * .64, az, .84, 1.60 if gape < .25 else 1.36, max(gape - .06, 0) * .45, .0034 * R / .019, min(1, green + .1))
    if gape > .30:                                  # the mouth is open: the pistil and its six stamens show
        z = np.linspace(0, 1, 9); th = TAU * np.arange(12) / 12
        r = .27 * R * np.array([1, 1.15, 1.2, 1.15, 1.0, .85, .72, .62, .40])
        P = np.stack([(r[:, None] * (1 + .13 * np.cos(3 * th))) * np.cos(th), (r[:, None] * (1 + .13 * np.cos(3 * th))) * np.sin(th), np.repeat((.05 + .52 * z)[:, None] * L, 12, 1)], -1)
        c.add(P, np.array([.60, .66, .38, .5]), np.zeros((9, 13, 2)), PETAL)
        for q in range(6):
            a = q * math.pi / 3 + .3
            d = np.array([math.cos(a), math.sin(a), 0])
            tube(c, rng, [d * .30 * R + [0, 0, .05 * L], d * .46 * R + [0, 0, .24 * L], d * .50 * R + [0, 0, .40 * L]], [.0014, .0019, .0026], (.74, .74, .56, .6), PETAL, 8, rows=6)
            knob(c, rng, d * .50 * R + [0, 0, .42 * L], (0, 0, 1), (.0022, .0022, .0016), (.66, .50, .10, .7))
    else:                                           # closed: a green heart, so no gap between the petals looks right through
        z = np.linspace(-1, 1, 9); th = TAU * np.arange(12) / 12
        P = np.stack([np.sqrt(1 - z[:, None] ** 2 * .98) * np.cos(th) * .62 * R, np.sqrt(1 - z[:, None] ** 2 * .98) * np.sin(th) * .62 * R, np.repeat((.45 + .40 * z)[:, None] * L, 12, 1)], -1)
        c.add(P, np.array([.34, .40, .16, .6]), np.zeros((9, 13, 2)), PETAL)
    tube(c, rng, [(0, 0, -.016), (0, 0, -.006), (0, 0, .004)], [.0030, .0034, .30 * R], np.append(FRESH, .6), WOOD, 10, rows=6)
    return c


# ---- a pod -----------------------------------------------------------------------------------------------------------
# Six pods of the photograph: foot and point (pixels), then the outline, left and right of the line between them, at
# these shares of the length; the angles seen clearly (degrees round the pod) and where its seams run among them.
AT = (0.0, .05, .1, .15, .2, .3, .4, .5, .6, .7, .8, .9, .95, .98, 1.0)
SKINS = (
    dict(foot=(672, 640), tip=(682, 38), left=(60, 100, 125, 150, 165, 177, 187, 187, 175, 155, 130, 90, 55, 20, 6),
         right=(50, 85, 108, 135, 150, 165, 172, 175, 170, 157, 135, 95, 60, 20, 6), clear=(-74, 60), seams=(-45, 61)),
    dict(foot=(1005, 575), tip=(1042, 72), left=(30, 60, 95, 115, 130, 150, 165, 172, 175, 170, 150, 122, 110, 95, 80),
         right=(40, 85, 115, 140, 160, 180, 205, 217, 220, 210, 190, 150, 130, 115, 105), clear=(-58, 70), seams=(-45, 70)),
    dict(foot=(520, 800), tip=(108, 436), left=(60, 95, 115, 125, 132, 145, 158, 162, 157, 145, 125, 80, 45, 12, 6),
         right=(60, 95, 115, 135, 150, 172, 183, 183, 177, 165, 140, 80, 45, 15, 6), clear=(-66, 46), seams=(-62, 45)),
    dict(foot=(1120, 1420), tip=(792, 1968), left=(60, 100, 135, 160, 175, 195, 205, 205, 195, 170, 135, 80, 30, 9, 6),
         right=(80, 120, 145, 165, 178, 195, 198, 190, 170, 142, 108, 60, 22, 10, 6), clear=(-66, 62), seams=(-58, 38)),
    dict(foot=(545, 1240), tip=(290, 1612), left=(50, 90, 112, 130, 145, 158, 163, 163, 152, 130, 65, 45, 32, 16, 8),
         right=(60, 105, 140, 160, 178, 195, 202, 202, 198, 182, 150, 108, 80, 40, 20), clear=(-60, 72), seams=(-45, -8)),
    dict(foot=(1190, 900), tip=(728, 862), left=(75, 140, 170, 190, 205, 222, 230, 232, 225, 195, 160, 100, 60, 20, 8),
         right=(100, 150, 165, 172, 180, 188, 190, 190, 183, 150, 70, 60, 35, 15, 8), clear=(-70, 64), seams=(12,)),
)
SKIN_TONE = np.array([.452, .470, .264])            # the clean skin between the speckles, pale grey-green (linear)
WRAPS = ((0, 3, 0, 1), (3, 2, 0, 0), (4, 0, 1, 0), (2, 5, 0, 1), (3, 0, 1, 1), (1, 3, 0, 0), (0, 4, 1, 0), (5, 2, 0, 0), (2, 4, 1, 1), (3, 1, 0, 1))
WRAP_W, WRAP_H = 1024, 400                          # one whole skin: the outer half from one pod, the inner from another


def smear(a, r):
    """A soft blur (three passes of a box of radius r), the edges mirrored."""
    for _ in range(3):
        for axis in (0, 1):
            a = np.moveaxis(a, axis, 0)
            p = np.concatenate([a[r:0:-1], a, a[-2:-r - 2:-1]])
            c = np.concatenate([np.zeros_like(p[:1]), np.cumsum(p, 0)])
            a = np.moveaxis((c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1), 0, axis)
    return a


def look_up(im, x, y):
    x = np.clip(x, 0, im.shape[1] - 1.001); y = np.clip(y, 0, im.shape[0] - 1.001)
    i, j = x.astype(int), y.astype(int)
    f, g = (x - i)[..., None], (y - j)[..., None]
    return (im[j, i] * (1 - f) + im[j, i + 1] * f) * (1 - g) + (im[j + 1, i] * (1 - f) + im[j + 1, i + 1] * f) * g


def half_skin(im, s, w=512, h=WRAP_H):
    """The seen side of a photographed pod, unrolled (across: round the pod, up: foot to point), with the light taken
    out: the log of each colour less a soft blur of the clean skin around it, so shading and the sky's tint go while
    speckles and scabs, which the blur leaves out, keep their full depth against the skin. Returns the colour as a share
    of the clean skin's, and how corky it is."""
    foot, tip = np.array(s['foot'], float), np.array(s['tip'], float)
    ax = tip - foot; ln = np.hypot(*ax); ax /= ln; across = np.array([-ax[1], ax[0]])
    th, t = np.meshgrid(np.radians(np.linspace(*s['clear'], w)), (np.arange(h) + .5) / h)
    t = np.where(t < .12, .24 - t, t)               # the foot is hidden by its withered petals: the skin above it again
    lo, hi = -np.interp(t, AT, s['left']), np.interp(t, AT, s['right'])
    x = (lo + hi) / 2 + (hi - lo) / 2 * np.sin(th)
    lg = np.log(look_up(im, foot[0] + ax[0] * t * ln + across[0] * x, foot[1] + ax[1] * t * ln + across[1] * x) + 1e-4)
    lum, green, red = lg.mean(2), lg[..., 1] - lg[..., 2], lg[..., 0] - lg[..., 1]
    spot = np.clip((smear(lum, 22) - lum - .05) / .15, 0, 1)
    for _ in range(2):
        clean = np.clip(1 - np.maximum(spot, np.clip((green - np.quantile(green, .35) - .10) / .15, 0, 1)), .02, 1)
        clean = clean * np.clip(1 - (red - np.quantile(red, .4) - .06) / .12, .02, 1)
        light = np.stack([smear(lg[..., c] * clean, 12) / smear(clean, 12) for c in range(3)], -1)
        spot = np.clip((light.mean(2) - lum - .05) / .15, 0, 1)
    flat = np.clip(np.exp(lg - light), .03, 1.25)
    cork = np.clip((red - np.quantile(red, .4) - .10) / .22, 0, 1)
    return flat, smear(cork, 2)


def pod_skins(photo):
    """All the whole skins of WRAPS one above the other in one image (alpha: how corky), and each one's seam angles."""
    src = bpy.data.images.load(str(photo)); w, h = src.size
    im = np.empty(w * h * 4, np.float32); src.pixels.foreach_get(im)
    im = im.reshape(h, w, 4)[::-1, :, :3].astype(np.float64); bpy.data.images.remove(src)
    im = np.where(im <= .04045, im / 12.92, ((im + .055) / 1.055) ** 2.4)
    halves = [half_skin(im, s) for s in SKINS]
    hw = WRAP_W // 2; pad = 40
    rows, seams = [], []
    for n, (a, b, fa, fb) in enumerate(WRAPS):
        full, weight, lines = np.zeros((WRAP_H, WRAP_W, 4)), np.zeros((WRAP_H, WRAP_W, 1)), []
        for side, (i, flip) in enumerate(((a, fa), (b, fb))):
            tone, cork = halves[i]
            px = np.concatenate([tone, cork[..., None]], -1)
            sm = [(q - SKINS[i]['clear'][0]) / (SKINS[i]['clear'][1] - SKINS[i]['clear'][0]) for q in SKINS[i]['seams']]
            if flip:
                px = px[:, ::-1]; sm = [1 - q for q in sm]
            # this half laid over a little more than its half turn, faded into the other one along a wandering line
            col = (np.arange(-pad, hw + pad) + .5 + pad) / (hw + 2 * pad) * (px.shape[1] - 1)
            i0 = np.minimum(col.astype(int), px.shape[1] - 2); f = (col - i0)[None, :, None]
            wide = px[:, i0] * (1 - f) + px[:, i0 + 1] * f
            y = np.arange(WRAP_H)[:, None]
            wander = 13 * np.sin(y / 23 + n) + 8 * np.sin(y / 9 + 2 * n)
            d = np.minimum(np.arange(hw + 2 * pad)[None] + wander, hw + 2 * pad - 1 - np.arange(hw + 2 * pad)[None] - wander)
            wt = step(pad - 14, pad + 14, d)[..., None] + 1e-4
            at = (np.arange(-pad, hw + pad) + side * hw) % WRAP_W
            full[:, at] += wide * wt; weight[:, at] += wt
            lines += [(side * hw + (q * (hw + 2 * pad) - pad)) / WRAP_W * TAU for q in sm]
        full /= weight
        full[..., :3] *= SKIN_TONE
        rows.append(full); seams.append(sorted(q % TAU for q in lines))
    img = bpy.data.images.new('pod_skins', WRAP_W, WRAP_H * len(WRAPS), alpha=True, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'; img.alpha_mode = 'CHANNEL_PACKED'
    img.pixels.foreach_set(np.vstack(rows).astype(np.float32).ravel())
    return img, seams


POD_T = np.array([0, .025, .06, .1, .2, .3, .4, .5, .6, .7, .8, .88, .93, .96, .98, 1.0])
POD_R = np.array([.20, .38, .55, .67, .86, .955, .995, 1.0, .965, .88, .735, .555, .37, .20, .115, .045])   # the photographed pods' mean outline


def pod(rng, L, R, skin, seams, spin=0.0, tone=1.0, clean=0.0):
    """A pod, its foot at the origin and its point up +Z: three (or so) seams in shallow furrows and a fainter one between
    each two, one side always fuller than the others, the whole a little bent. clean: how far its speckles are faded
    (some trees' pods are nearly plain); a pod's points carry that where the other surfaces have their roughness."""
    c = Clay()
    m, k = 72, 96
    t = 1 - (1 - np.linspace(0, 1, m)) ** 1.15
    th = TAU * np.arange(k) / k
    prof = np.interp(t, POD_T, POD_R)
    for _ in range(3):                              # the measured outline has corners: round them
        prof[1:-1] = (prof[:-2] + 2 * prof[1:-1] + prof[2:]) / 4
    prof = prof * (1 + .05 * rng.normal() * np.sin(TAU * t))
    env = np.sin(math.pi * np.clip(t, 0, 1) ** .9) ** .6
    w = np.zeros((m, k))
    lines = list(seams)
    if len(lines) < 5:                              # the widest stretches without a seam get a fainter furrow
        gaps = sorted(((b - a) % TAU or TAU, a) for a, b in zip(lines, lines[1:] + lines[:1]))[::-1][:3]
        lines += [(a + g / 2 + rng.normal(0, .1)) % TAU for g, a in gaps]
    for n, a in enumerate(lines):
        d = (th - a - .12 * np.sin(4 * t[:, None] + n) + math.pi) % TAU - math.pi
        deep = (.085 if n < len(seams) else .045) * rng.uniform(.7, 1.25)
        w -= deep * np.exp(-(d / .20) ** 2) * env[:, None] - .3 * deep * np.exp(-(d / .045) ** 2) * env[:, None]
    full = rng.uniform(0, TAU)
    w += .045 * np.cos(th - full) * env[:, None] + .02 * np.cos(2 * th + rng.uniform(0, TAU))
    P = np.stack([np.cos(th) * (prof[:, None] * R * (1 + w)), np.sin(th) * (prof[:, None] * R * (1 + w)), np.repeat(t[:, None] * L, k, 1)], -1)
    bumps = (lumps(P, .030, int(rng.integers(1 << 30))) * .0011 + lumps(P, .011, int(rng.integers(1 << 30))) * .00035) * step(0, .1, t)[:, None]
    P[..., 0] += bumps * np.cos(th); P[..., 1] += bumps * np.sin(th)
    bend, ba = rng.normal(0, .10), rng.uniform(0, TAU)
    P[..., :2] += (bend * L * (t - .5) ** 2)[:, None, None] * np.array([math.cos(ba), math.sin(ba)])
    col = np.full((m, k, 4), tone * rng.uniform(.95, 1.05)); col[..., 3] = clean
    dry = step(.955, .985, t)[:, None]              # the withered style at its point
    col[..., :3] = col[..., :3] * (1 - .55 * dry[..., None] * np.array([.55, 1, 1.2]))
    row = skin % len(WRAPS)
    uv = np.stack(np.broadcast_arrays((np.arange(k + 1) / k)[None], ((row + .004 + .992 * t) / len(WRAPS))[:, None]), -1)
    c.add(P, col, uv, POD)
    ca, sa = math.cos(spin), math.sin(spin)
    return Clay().put(c, np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]]))


# ---- what withers ----------------------------------------------------------------------------------------------------
def curl(clay, rng, at, out, up, length, width, turn, col, dark):
    """A withered petal: a strip that leaves `at` along `out` and rolls up toward `up`, tighter and tighter."""
    m = 15
    s = np.linspace(0, 1, m)
    ang = rng.normal(0, .25) + turn * s ** 1.5
    d = np.stack([np.cos(ang), np.zeros(m), np.sin(ang)], 1)
    M = np.concatenate([np.zeros((1, 3)), np.cumsum((d[1:] + d[:-1]) / 2, 0)]) * length / (m - 1)
    M[:, 1] += rng.normal(0, .12) * length * s ** 2
    N = np.stack([d[:, 2], np.zeros(m), -d[:, 0]], 1)
    tw = rng.normal(0, .5) * s + rng.normal(0, .15)
    N = N * np.cos(tw)[:, None] + np.array([0, 1.0, 0]) * np.sin(tw)[:, None]
    half = width / 2 * (.40 + .60 * np.sin(math.pi * np.clip(s * .93 + .04, 0, 1)) ** .7) * (1 + .12 * np.sin(17 * s + rng.uniform(0, TAU)))
    k = 10
    u = np.sin(TAU * np.arange(k) / k)[None]
    lift = .10 * width * np.sin(7 * s[:, None] + 2.5 * u + rng.uniform(0, TAU)) * np.abs(u) ** 1.5
    P, u, side = blade(M, N, half, width * rng.uniform(.45, .9), .00045, k, lift)
    c = mix(col, BROWN, np.clip(dark + .35 * (1 - s[:, None]) + .22 * lumps(P, .012, int(rng.integers(1 << 30))) - .15 * np.abs(u), 0, .9))
    x = unit(np.asarray(out, float)); z = unit(np.asarray(up, float) - x * (np.asarray(up, float) @ x)); y = np.cross(z, x)
    clay.add(P @ np.stack([x, y, z]) + np.asarray(at), np.concatenate([c, np.full(P.shape[:2] + (1,), .82)], -1), sheet_uv(rng, u, half, length), PAPER)


def withered(clay, rng, at, axis, size=1.0, n=6, seat=.0025, pale=None):
    """The six petals of a spent flower, shrivelled round their foot, with a few of the threads that held its pollen."""
    F = stand(axis, rng.uniform(0, TAU))
    pale = rng.random() if pale is None else pale
    col = mix(TAN, WHITE, np.array(np.clip(pale + rng.normal(0, .15), 0, 1)))
    for q in range(n):
        a = q * TAU / n + rng.normal(0, .3)
        r = F @ np.array([math.cos(a), math.sin(a), 0]); z = F[:, 2]
        curl(clay, rng, np.asarray(at) + r * seat, r * rng.uniform(.55, 1) - z * rng.uniform(-.35, .7), z * rng.choice([-1, -1, 1]) + r * .1,
             size * rng.uniform(.014, .027), size * rng.uniform(.0055, .0100), rng.uniform(2.2, 5.6), col, rng.uniform(.0, .35))


def papery(clay, rng, at, out, up, length, width, col, droop=.6, dark=.15, k=26, m=22, tear=.0):
    """A papery bract: broad where it clasps the stalk, drawn out to a point, buckled and streaked, its tip curling away.
    Returns its two edges and the way its back faces, for the light mesh."""
    s = np.linspace(0, 1, m)
    ang = droop * s ** 1.6 * 2.2 + .25 * np.sin(4 * s + rng.uniform(0, TAU)) * s
    d = np.stack([np.sin(ang), np.zeros(m), np.cos(ang)], 1)            # rises along +Z, falls over toward +X
    M = np.concatenate([np.zeros((1, 3)), np.cumsum((d[1:] + d[:-1]) / 2, 0)]) * length / (m - 1)
    M[:, 1] += length * (.10 * rng.normal() * s ** 2 + .025 * np.sin(6 * s + rng.uniform(0, TAU)) * s)
    N = np.stack([d[:, 2], np.zeros(m), -d[:, 0]], 1)
    tw = rng.normal(0, .55) * s ** 1.5
    N = N * np.cos(tw)[:, None] + np.array([0, 1.0, 0]) * np.sin(tw)[:, None]
    half = width / 2 * np.interp(s, [0, .12, .35, .6, .8, .92, 1], [.72, .92, 1, .72, .36, .14, .03])
    u = np.sin(TAU * np.arange(k) / k)[None]; ph = rng.uniform(0, TAU, 5)
    lift = width * (.055 * np.sin(5.5 * u + ph[0] + 3 * s[:, None]) * (.3 + s[:, None]) + .07 * np.abs(u) ** 2 * np.sin(9 * s[:, None] + 1.7 * u + ph[1]))
    if tear:                                        # torn: the rim bitten in here and there
        half = half * (1 - tear * np.clip(np.sin(23 * s + ph[2]) + .3 * np.sin(51 * s + ph[3]), 0, 1) * step(.15, .5, s))
    P, u, side = blade(M, N, half, np.maximum(half * rng.uniform(1.0, 1.8), .004), .0005, k, lift)
    f = np.clip(dark + .30 * step(.75, 1, s)[:, None] + .20 * np.abs(u) ** 6 + .30 * lumps(P, .035, int(rng.integers(1 << 30))) - .1, 0, .85)
    c = mix(col, TAN, f); c = mix(c, BROWN, .55 * step(.55, .95, f + .15 * lumps(P, .010, int(rng.integers(1 << 30)))))
    z = unit(np.asarray(up, float)); x = unit(np.asarray(out, float) - z * (np.asarray(out, float) @ z)); y = np.cross(z, x)
    F = np.stack([x, y, z])
    clay.add(P @ F + np.asarray(at), np.concatenate([c, np.full(P.shape[:2] + (1,), .78)], -1), sheet_uv(rng, u, half, length), PAPER)
    # its two edges and the way its back faces, where the light mesh's strip will lie
    return dict(a=P[:, k // 4] @ F + np.asarray(at), b=P[:, 3 * k // 4] @ F + np.asarray(at), back=unit(P[:, 0] - P[:, k // 2]) @ F)


# ---- the surfaces ----------------------------------------------------------------------------------------------------
_looks = []


def looks():
    return _looks


def make_looks(skins):
    """The four surfaces, in the order PETAL, PAPER, WOOD, POD. The colour comes with the points; a surface adds what is
    finer than they are: a grain drawn out along the piece, soft blotches, and the relief that goes with both. Each can
    show itself lit, as its bare colour, as its shade alone, or as occlusion and roughness: show() switches them."""
    def math_node(n, l, op, *v):
        m = n.new('ShaderNodeMath'); m.operation = op
        for i, x in enumerate(v):
            if isinstance(x, (int, float)):
                m.inputs[i].default_value = x
            else:
                l.new(x, m.inputs[i])
        return m.outputs['Value']

    def surface(label, grain, grain_depth, blotch, blotch_depth, relief, fine, image=None):
        m, nt, n, l, bs = principled(label)
        at = n.new('ShaderNodeAttribute'); at.attribute_name = 'col'
        uv = n.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'
        mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (*grain, 1.0); l.new(uv.outputs['UV'], mp.inputs['Vector'])
        place = n.new('ShaderNodeTexCoord')
        g, b, f = noise(n, 1.0, 3.0, .6), noise(n, blotch, 3.0, .55), noise(n, fine[0], 2.0, .5)
        l.new(mp.outputs['Vector'] if image is None else place.outputs['Object'], g.inputs['Vector'])
        l.new(place.outputs['Object'], b.inputs['Vector']); l.new(place.outputs['Object'], f.inputs['Vector'])
        if image is not None:
            g.inputs['Scale'].default_value = grain[0]
        k = math_node(n, l, 'MULTIPLY_ADD', g.outputs['Fac'], 2 * grain_depth, 1 - grain_depth)
        k = math_node(n, l, 'ADD', k, math_node(n, l, 'MULTIPLY_ADD', b.outputs['Fac'], 2 * blotch_depth, -blotch_depth))
        col, rough = at.outputs['Color'], at.outputs['Alpha']
        height = math_node(n, l, 'ADD', math_node(n, l, 'MULTIPLY', g.outputs['Fac'], relief), math_node(n, l, 'MULTIPLY', f.outputs['Fac'], fine[1]))
        if image is not None:                       # a pod: the photographed skin, its corky places rough and a little raised
            tex = n.new('ShaderNodeTexImage'); tex.image = image; tex.interpolation = 'Cubic'; l.new(uv.outputs['UV'], tex.inputs['Vector'])
            plain = n.new('ShaderNodeMix'); plain.data_type = 'RGBA'; l.new(rough, plain.inputs['Factor'])
            l.new(tex.outputs['Color'], plain.inputs['A']); plain.inputs['B'].default_value = (*SKIN_TONE, 1)
            t = n.new('ShaderNodeMix'); t.data_type = 'RGBA'; t.blend_type = 'MULTIPLY'; t.inputs['Factor'].default_value = 1.0
            l.new(plain.outputs['Result'], t.inputs['A']); l.new(col, t.inputs['B']); col = t.outputs['Result']
            rough = math_node(n, l, 'MULTIPLY_ADD', tex.outputs['Alpha'], .32, .54)
            height = math_node(n, l, 'ADD', height, math_node(n, l, 'MULTIPLY', tex.outputs['Alpha'], math_node(n, l, 'MULTIPLY_ADD', f.outputs['Fac'], .0011, .0001)))
        sc = n.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'; l.new(col, sc.inputs['Vector']); l.new(k, sc.inputs['Scale'])
        bump = n.new('ShaderNodeBump'); bump.inputs['Distance'].default_value = 1.0; l.new(height, bump.inputs['Height'])
        l.new(sc.outputs['Vector'], bs.inputs['Base Color']); l.new(rough, bs.inputs['Roughness']); l.new(bump.outputs['Normal'], bs.inputs['Normal'])
        ao = n.new('ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = .020
        occ = n.new('ShaderNodeAttribute'); occ.attribute_name = 'occ'
        orm = n.new('ShaderNodeCombineColor'); l.new(occ.outputs['Fac'], orm.inputs['Red']); l.new(rough, orm.inputs['Green'])
        for name, sock in (('colour', sc.outputs['Vector']), ('orm', orm.outputs['Color']), ('shade', ao.outputs['Color'])):
            e = n.new('ShaderNodeEmission'); e.name = name; l.new(sock, e.inputs['Color'])
        bs.name = 'lit'
        return m
    _looks[:] = [surface('petal', (950, 45), .055, 95.0, .05, .00012, (1500.0, .00009)),
                 surface('paper', (800, 22), .20, 130.0, .16, .00030, (420.0, .00035)),
                 surface('wood', (620, 30), .24, 160.0, .16, .00050, (700.0, .00030)),
                 surface('pod', (420, 0), .05, 60.0, .035, .00010, (1100.0, .00012), skins)]


def show(what):
    for m in _looks:
        nt = m.node_tree
        out = next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL')
        nt.links.new(nt.nodes[what].outputs[0], out.inputs['Surface'])


# ---- the clusters ----------------------------------------------------------------------------------------------------
class Outline:
    """How far a cluster's flowers reach, as a surface of revolution: (height, radius) from its foot to its top."""

    def __init__(self, zr):
        p = spline([(r, 0, z) for z, r in zr], 240)
        self.r, self.z = np.maximum(p[:, 0], 1e-4), p[:, 2]
        t = unit(np.gradient(np.stack([self.r, self.z], 1), axis=0)); self.n = np.stack([t[:, 1], -t[:, 0]], 1)
        a = self.r * np.hypot(np.gradient(self.r), np.gradient(self.z)); self.share = np.cumsum(a) / a.sum()
        self.area = TAU * a.sum()

    def at(self, f, phi, out=0.0):
        """The place at share f of the surface from the foot up and angle phi, `out` metres off it, and its outward way."""
        r, z, nr, nz = (np.interp(f, self.share, q) for q in (self.r, self.z, self.n[:, 0], self.n[:, 1]))
        r = np.maximum(r + nr * out, 0); z = z + nz * out
        return np.stack([r * np.cos(phi), r * np.sin(phi), z], -1), unit(np.stack([nr * np.cos(phi), nr * np.sin(phi), nz], -1))

    def off(self, P):
        """How far points stand outside it, and which way outward is there."""
        r = np.hypot(P[:, 0], P[:, 1])
        k = ((r[:, None] - self.r) ** 2 + (P[:, 2:3] - self.z) ** 2).argmin(1)
        d = (r - self.r[k]) * self.n[k, 0] + (P[:, 2] - self.z[k]) * self.n[k, 1]
        h = P[:, :2] / np.maximum(r, 1e-6)[:, None]
        return d, unit(np.concatenate([h * self.n[k, :1], self.n[k, 1:]], 1))


def spread(rng, outline, n, lo=0.0, hi=1.0, out=0.0, tries=70):
    """n places spread evenly over an outline: each new one the best of many tries, farthest from those already there."""
    P, N = [], []
    for _ in range(n):
        p, q = outline.at(rng.uniform(lo, hi, tries), rng.uniform(0, TAU, tries), out)
        k = 0 if not P else int(np.linalg.norm(p[:, None] - np.array(P)[None], axis=2).min(1).argmax())
        P.append(p[k]); N.append(q[k])
    return np.array(P), np.array(N)


def settle(tip, axis, L, R, at, wide, outline=None, rounds=90, slack=0.0, hold=.12, fixed=None):
    """Push pieces apart until they only touch. Each is a chain of balls down its axis (at: how far down from the tip as
    a share of L; wide: their radii as shares of R); a push moves it and turns it, and it is drawn back to the way it
    first faced and, with an outline, to its place on that. fixed: balls (centres, radii) nothing may move. Returns the
    tips, the axes and how deep the worst press still is."""
    A0, T0 = axis.copy(), tip.copy()
    at, wide = np.array(at), np.array(wide); m = len(at)
    who = np.repeat(np.arange(len(tip)), m); rad = (wide[None] * R[:, None]).reshape(-1); own = len(rad)
    if fixed is not None:
        who = np.concatenate([who, np.full(len(fixed[0]), -1)]); rad = np.concatenate([rad, fixed[1]])
    want = outline.off(tip)[0] if outline is not None else None
    arm = (at.mean() - at)[None, :, None] * L[:, None, None]
    for turn in range(rounds):
        C = (tip[:, None] - axis[:, None] * (at[None] * L[:, None])[..., None]).reshape(-1, 3)
        if fixed is not None:
            C = np.vstack([C, fixed[0]])
        if turn % 10 == 0:                          # who can touch whom in the next few rounds
            gap = np.sqrt(((C[:own, None] - C[None]) ** 2).sum(2)) - rad[:own, None] - rad[None]
            I, J = np.nonzero((gap < .012) & (who[:own, None] != who[None]))
        d = C[I] - C[J]; ln = np.linalg.norm(d, axis=1) + 1e-9
        o = np.clip(rad[I] + rad[J] - slack - ln, 0, None)
        p = d / ln[:, None] * (o * np.where(who[J] < 0, 1.4, .7))[:, None]; n = np.maximum(np.bincount(I, o > 0, own), 1)
        push = np.stack([np.bincount(I, p[:, k], own) / n for k in range(3)], 1).reshape(-1, m, 3)
        tip = tip + push.mean(1)
        axis = unit(axis + (push * arm).sum(1) / np.maximum((arm ** 2).sum(1), 1e-9) * .8)
        axis = unit(axis * (1 - hold) + A0 * hold)
        if outline is not None:
            off, out = outline.off(tip); tip = tip - out * ((off - want) * .5)[:, None]
        else:
            tip = tip + (T0 - tip) * hold * .5
    return tip, axis, float(o.max()) if len(o) else 0.0


def make_flowers(rng, outline, groups, size, green=.18, open_share=.10):
    """The flowers of a cluster: `groups` side branches ending evenly over the outline, each with a few young green buds
    in the middle and older flowers leaning out around them; more flowers wherever a gap is left; a second, smaller
    layer behind. Returns the outer flowers and the inner ones as lists of pieces."""
    ends, way = spread(rng, outline, groups, .05, 1.0)
    F = []                                          # tip, axis, L, R, gape, green
    for p, n in zip(ends, way):
        young = np.clip((p[2] - outline.z[0]) / (outline.z[-1] - outline.z[0]), 0, 1)
        S = stand(n, rng.uniform(0, TAU)); small = 1 - .16 * young
        for q in range(rng.integers(1, 3)):
            d = S @ np.array([math.cos(q * 2.4), math.sin(q * 2.4), 0]) * rng.uniform(.004, .011)
            F.append((p + d + n * rng.uniform(-.004, .003), unit(n + d * 22), rng.uniform(.026, .035) * small, rng.uniform(.0100, .0128) * small, 0.0, rng.uniform(.55, .95)))
        k = rng.integers(4, 6)
        for q in range(k):
            a = q * TAU / k + rng.normal(0, .18)
            d = S @ np.array([math.cos(a), math.sin(a), 0])
            g = abs(rng.normal(.02, .06)) if rng.random() > open_share else rng.uniform(.30, .46)
            sz = rng.uniform(.92, 1.08) * small
            F.append((p + d * rng.uniform(.030, .038) - n * rng.uniform(0, .008), unit(n + d * rng.uniform(.30, .75)), rng.uniform(*size[0]) * sz, rng.uniform(*size[1]) * sz, g, np.clip(rng.normal(green, .13), 0, .7)))
    shape = dict(at=(.30, .68), wide=(.95, .88), slack=.0015)

    def pack(F):
        tip, ax, L, R = np.array([f[0] for f in F]), np.array([f[1] for f in F]), np.array([f[2] for f in F]), np.array([f[3] for f in F])
        tip, ax, _ = settle(tip, ax, L, R, outline=outline, **shape)
        return [(tip[i], ax[i], *F[i][2:]) for i in range(len(F))]
    F = pack(F)
    for R in (.0200, .0180, .0155, .0120):          # fill what is left open, the big gaps first
        for _ in range(2):
            c, n = outline.at(rng.uniform(.0, 1, 900), rng.uniform(0, TAU, 900))
            heads = np.array([f[0] - f[1] * f[2] * .30 for f in F]); rad = np.array([f[3] for f in F])
            free = (np.linalg.norm((c - n * .013)[:, None] - heads[None], axis=2) - rad[None]).min(1)
            taken = []
            for i in np.argsort(-free):
                if free[i] < R * .80:
                    break
                if all(np.linalg.norm(c[i] - c[j]) > 1.8 * R for j in taken):
                    taken.append(i)
            for i in taken:
                F.append((c[i] - n[i] * rng.uniform(0, .006), unit(n[i] + rng.normal(0, .16, 3)), R * rng.uniform(2.35, 2.75), R * rng.uniform(.95, 1.03), abs(rng.normal(.03, .05)) if R > .012 else 0.0, np.clip(rng.normal(green + (.35 if R < .014 else 0), .13), 0, .95)))
        F = pack(F)
    outer = [dict(kind='flower', clay=flower(rng, L, R, g, gr), R=stand(a, rng.uniform(0, TAU)), t=tip - a * L, L=L, r=R, tip=tip, axis=a) for tip, a, L, R, g, gr in F]
    c, n = spread(rng, outline, int(outline.area / .0030), .03, 1.0, -.021)
    inner = []
    for p, q in zip(c, n):
        a, L, R = unit(q + rng.normal(0, .2, 3)), rng.uniform(.036, .042), rng.uniform(.0150, .0175)
        inner.append(dict(kind='flower', clay=flower(rng, L, R, .03, np.clip(rng.normal(green + .15, .12), 0, .8)), R=stand(a, rng.uniform(0, TAU)), t=p - a * L, L=L, r=R, tip=p, axis=a))
    return outer, inner


def heart(clay, rng, outline, depth, col, floor=.010, rows=40, k=40):
    """The dark inside of a cluster: its outline drawn in by `depth`, closed, so a gap shows depth and never the void."""
    f = np.linspace(.0, 1, rows); f = f ** .8
    r, z, nr, nz = (np.interp(f, outline.share, q) for q in (outline.r, outline.z, outline.n[:, 0], outline.n[:, 1]))
    r, z = np.maximum(r - nr * depth, floor), z - nz * depth
    o = np.argsort(z); r, z = r[o], z[o]
    th = TAU * np.arange(k) / k
    P = np.stack([r[:, None] * np.cos(th), r[:, None] * np.sin(th), np.repeat(z[:, None], k, 1)], -1)
    P[..., :2] *= (1 + .10 * lumps(P, .035, int(rng.integers(1 << 30))))[..., None]
    uv = np.stack(np.broadcast_arrays((np.arange(k + 1) / k * TAU)[None] * r[:, None], z[:, None]), -1)
    clay.add(P, np.append(col, .85), uv, WOOD)


def foot_bracts(rng, n, z, r0, length, width, fall=(-.35, .25), tear=0.0, spin=0.0, pale=(.1, .9)):
    """Withered bracts round the foot of a cluster, each a sheet of its own: a list of pieces."""
    out = []
    for i in range(n):
        a = spin + i * GOLDEN + rng.normal(0, .15); d = np.array([math.cos(a), math.sin(a), 0])
        rise = rng.uniform(*fall)
        up = unit(d + np.array([0, 0, rise])); at = d * r0 + np.array([0, 0, rng.uniform(*z)])
        c = Clay()
        s = papery(c, rng, at, np.array([0, 0, -1.0]) + d * .1, up, rng.uniform(*length), rng.uniform(*width), mix(TAN, WHITE, np.array(rng.uniform(*pale))), droop=rng.uniform(.15, .7), dark=rng.uniform(.05, .35), tear=tear)
        out.append(dict(kind='sheet', clay=c, R=np.eye(3), t=np.zeros(3), **s))
    return out


def behind(flowers, egg, level, share):
    """A flower cluster's shell. Near, every outer flower is a piece of its own and the shell is what shows between them:
    the second layer and the dark inside. Farther off it takes the flowers over, a point on each and in the gaps."""
    if level == 0:
        return dict(egg=egg, share=share, model=('mass',), deepest=.012, grow=.007, fine=.6)
    if level == 1:
        return dict(egg=egg, share=share, model=('mass', 'flower1'), tips=np.array([p['tip'] for p in flowers if p['real'] < 2 and p['r'] > .0145]), deepest=.016)
    return dict(egg=egg, share=share, model=('mass', 'flower1', 'flower2'))


def flower_cluster(seed, zr, groups, size, green):
    rng = np.random.default_rng(seed)
    line = Outline(zr); top, wide = line.z[-1], line.r.max()
    outer, inner = make_flowers(rng, line, groups, size, green)
    mass, trim = Clay(), Clay()
    for p in inner:
        mass.put(p['clay'], p['R'], p['t'], .93)
    heart(mass, rng, line, .044, (.10, .085, .035))
    tube(trim, rng, [(0, 0, -SINK), (0, 0, -.03), (0, 0, .06)], [.0125, .0135, .016], [(*STRAW, .8), (*FRESH, .7)], k=20, knots=.05)
    for i in range(7):                              # a few of the bracts the side branches grew from, tan among the flowers
        p, n = line.at(rng.uniform(.10, .85), i * GOLDEN * 1.7, -.034)
        papery(trim, rng, p, unit(rng.normal(0, 1, 3)), unit(n + rng.normal(0, .25, 3)), rng.uniform(.036, .046), rng.uniform(.014, .022), mix(TAN, WHITE, np.array(rng.uniform(0, .6))), droop=rng.uniform(.2, .8), dark=.35)
    sheets = foot_bracts(rng, 13, (-.010, .016), .012, (.060, .098), (.022, .036), spin=.4)
    egg = Egg(.40 * wide, top - .40 * wide, .40 * wide, .85 * wide)

    def shells(level):
        return [behind(outer, egg, level, 1.0)]
    return dict(mass=mass, middle=None, trim=trim, pieces=outer, sheets=sheets, outline=line, shells=shells, spare=(0, 0), real=dict(flower=(999, 9), sheet=(6, 3)),
                stalk=([(0, 0, -SINK), (0, 0, .03)], [.0130, .0145]))


def bowed(rng, top, drift, n=6, crook=0.0):
    """A stalk's middle line from the foot in the leaf head up to `top`, never quite straight."""
    z = np.linspace(0, top, n); p = np.zeros((n, 3)); p[:, 2] = z
    a = rng.uniform(0, TAU)
    for i in range(1, n):
        a += rng.normal(0, 1.1); p[i:, 0] += drift * math.cos(a); p[i:, 1] += drift * math.sin(a)
    if crook:                                       # the end leaning over
        a = rng.uniform(0, TAU); f = np.clip((z / top - .55) / .45, 0, 1) ** 1.6
        p[:, 0] += crook * f * math.cos(a); p[:, 1] += crook * f * math.sin(a); p[:, 2] -= .45 * crook * f
    return np.vstack([[p[0] - [0, 0, SINK]], p])


def along(line, z):
    """The place on a stalk at height z."""
    return np.array([np.interp(z, line[:, 2], line[:, k]) for k in (0, 1)] + [z])


def on_line(line, f):
    """The place at share f of a stalk's length above the leaf head, and the way it runs there."""
    p = line[1:]; s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); t = unit(np.gradient(p, axis=0)); x = f * s[-1]
    return np.array([np.interp(x, s, p[:, k]) for k in range(3)]), unit(np.array([np.interp(x, s, t[:, k]) for k in range(3)]))


def pod_cluster(rng, skins, line, spec, trim, blocked=None):
    """Pods on their side branches up the stalk `line` (a turn of the golden angle each), pushed apart until they only
    touch; returns the pods, the frills at their feet and the deepest press left. spec: n, the heights they leave the stalk
    at (z), size, how far out (reach; every third by `far` more), how steeply
    they rise (rise), how faded their speckles are (clean)."""
    n = spec['n']; f = (np.arange(n) + .5) / n
    h = spec['z'][0] + (spec['z'][1] - spec['z'][0]) * f ** .95
    az = np.arange(n) * GOLDEN + rng.normal(0, .16, n)
    el = np.radians(np.interp(f, *spec['rise']) + rng.normal(0, 11, n))
    L = rng.uniform(*spec['size'], n) * np.interp(f, [0, .75, 1], [1, 1, .90]); R = L * rng.uniform(.285, .335, n)
    reach = np.interp(f, *spec['reach']) + np.where(np.arange(n) % 3 == 1, spec['far'], 0) + rng.normal(0, .004, n)
    d = np.stack([np.cos(az) * np.cos(el), np.sin(az) * np.cos(el), np.sin(el)], 1)
    root = np.array([along(line, z) for z in h])
    foot = root + np.stack([np.cos(az), np.sin(az), .35 * np.ones(n)], 1) * reach[:, None]
    tip = foot + d * L[:, None]
    tip, d, worst = settle(tip, d, L, R, (.20, .48, .78), (.74, 1.0, .80), slack=.0, hold=.03, rounds=400, fixed=blocked)
    foot = tip - d * L[:, None]
    pieces, frills = [], []
    for i in range(n):
        skin = int(rng.integers(len(WRAPS)))
        # its outer half turned away from the stalk: the photographed seams it was joined along lie at the sides
        c = pod(rng, L[i], R[i], skin, skins[skin], tone=rng.uniform(.90, 1.06), clean=rng.uniform(*spec.get('clean', (0, .3))))
        F = stand(d[i], rng.uniform(0, TAU))
        frill, q = Clay(), rng.uniform(1.2, 1.7)     # the flower's petals, shrivelled round its foot
        withered(frill, rng, (0, 0, -.001), (0, 0, 1), size=q, n=int(rng.integers(6, 9)), seat=.30 * R[i], pale=rng.uniform(.0, .7))
        frills.append(dict(kind='spent', clay=frill, R=F, t=foot[i], L=.02 * q, r=.018 * q, tip=foot[i], axis=d[i], far=float(np.hypot(*(foot[i] - along(line, foot[i][2]))[:2])) + .01))
        low = max(h[i] - rng.uniform(.018, .040), spec['z'][0] - .02)
        start = along(line, low); out = unit(foot[i] - start)
        way = [start, start + out * .45 * np.linalg.norm(foot[i] - start) + np.array([0, 0, .006]), foot[i] - d[i] * .013, foot[i] + d[i] * .003]
        col = [(*STRAW, .8), (*FRESH, .7), (*FRESH, .7)]
        k = .0034 * (L[i] / .07) ** .5
        tube(trim, rng, way, [k * 1.35, k, k, k * 1.6], col, k=12, knots=.10)
        pieces.append(dict(kind='pod', clay=c, R=F, t=foot[i], L=L[i], r=R[i], tip=tip[i], axis=d[i], way=np.array(way), thick=k))
    return pieces, frills, worst


def spent_flowers(rng, middle, line, n, z, reach, size=(.8, 1.2)):
    """The flowers that set no fruit, withered on their stalks all over the middle of a fruiting cluster: their stalks go
    into the middle, each frill of shrivelled petals is a piece of its own (built about the origin, its stalk below)."""
    out = []
    for i in range(n):
        h = rng.uniform(*z); a = i * GOLDEN * 1.3 + rng.normal(0, .3); d = unit(np.array([math.cos(a), math.sin(a), rng.uniform(-.1, .8)])); far = rng.uniform(*reach)
        p = along(line, h) + d * far
        tube(middle, rng, [along(line, h - .008), (along(line, h) + p) / 2, p], [.0026, .0021, .0024], [(*STRAW, .8), (*mix(TAN, BROWN, np.array(.3)), .8)], k=8, knots=.12)
        c = Clay(); q = rng.uniform(*size)
        withered(c, rng, (0, 0, 0), (0, 0, 1), size=q, n=int(rng.integers(6, 9)))
        if rng.random() < .3:
            knob(c, rng, (0, 0, .002), (0, 0, 1), (.0035, .0035, .008), mix(TAN, BROWN, np.array(rng.random())))
        out.append(dict(kind='spent', clay=c, R=stand(d), t=p, L=.02 * q, r=.018 * q, tip=p + d * .01, axis=d, far=far, way=np.array([along(line, h), along(line, h) + d * far * .5, p])))
    return out


def white_petals(rng, line, n, z, reach):
    """Papery white petals still hanging among the pods, each a sheet of its own, its foot well inside the withered middle."""
    out = []
    for i in range(n):
        a = i * GOLDEN + rng.normal(0, .3); h = rng.uniform(*z); d = unit(np.array([math.cos(a), math.sin(a), rng.uniform(-.5, .6)]))
        p = along(line, h) + d * rng.uniform(*reach)
        c = Clay()
        s = papery(c, rng, p, rng.normal(0, 1, 3), unit(d + rng.normal(0, .35, 3)), rng.uniform(.046, .070), rng.uniform(.016, .027), mix(TAN, WHITE, np.array(rng.uniform(.6, 1.0))), droop=rng.uniform(.3, 1.0), dark=rng.uniform(-.1, .12), k=18, m=16)
        out.append(dict(kind='sheet', clay=c, R=np.eye(3), t=np.zeros(3), white=True, **s))
    return out


def fruit_cluster(seed, skins, top, drift, spec, spent, petals, bracts):
    rng = np.random.default_rng(seed)
    line = bowed(rng, top, drift); thick = [.0125, .0125, .0115, .0100, .0085, .0068, .0048]
    middle, trim = Clay(), Clay()
    tube(middle, rng, line, thick, [(*STRAW, .8), (*FRESH, .7), (*FRESH, .7), (*mix(FRESH, TAN, np.array(.5)), .8)], k=22, ridges=.05, knots=.07)
    pieces, frills, worst = pod_cluster(rng, skins, line, spec, trim)
    pieces += frills + spent_flowers(rng, middle, line, *spent)
    sheets = foot_bracts(rng, bracts, (-.008, .055), .011, (.060, .105), (.026, .042), fall=(-.1, .9), pale=(.35, 1.0)) + white_petals(rng, line, petals, (.03, top * .9), (.007, .015))
    print(f'[panicles] {spec["n"]} pods, deepest press into a neighbour {worst * 1000:.1f} mm')
    core, body = Egg(-.002, top + .004, .004, .034, line), Egg(.04, top - .02, .020, .090, line)

    def shells(level):
        if level < 2:
            return [dict(egg=core, share=1.0, model=('middle', 'spent1'), deepest=.018, grow=.002, stiff=.008)]
        return [dict(egg=body, share=1.0, model=('middle', 'spent1', 'pod1', 'pod2'), deepest=.035)]
    return dict(mass=None, middle=middle, trim=trim, pieces=pieces, sheets=sheets, line=line, shells=shells, spare=(90, 60), real=dict(pod=(spec['n'], spec['n']), spent=(22, 0), sheet=(8, 3)), stalk=(line, thick))


def both_cluster(seed, skins, zr, groups, size, spec):
    rng = np.random.default_rng(seed)
    outline = Outline(zr); line = bowed(rng, zr[-1][0] - .03, .0025); wide = outline.r.max(); thick = [.0130, .0130, .0120, .0110, .0100, .0090, .0070]
    outer, inner = make_flowers(rng, outline, groups, size, .22, .08)
    mass, middle, trim = Clay(), Clay(), Clay()
    for p in inner:
        mass.put(p['clay'], p['R'], p['t'], .93)
    heart(mass, rng, outline, .042, (.10, .085, .035))
    tube(middle, rng, line, thick, [(*STRAW, .8), (*FRESH, .7), (*FRESH, .7)], k=22, ridges=.05, knots=.07)
    balls = np.array([p['tip'] - p['axis'] * p['L'] * q for p in outer for q in (.3, .7)]), np.array([p['r'] * .9 for p in outer for q in (.3, .7)])
    pods, frills, worst = pod_cluster(rng, skins, line, spec, trim, blocked=balls)
    spent = frills + spent_flowers(rng, middle, line, 34, (.015, zr[0][0] + .01), (.016, .044), (1.0, 1.6))
    sheets = foot_bracts(rng, 11, (-.008, .035), .011, (.060, .098), (.026, .040), fall=(-.2, .6), pale=(.3, 1.0)) + white_petals(rng, line, 7, (.03, zr[0][0]), (.007, .015))
    print(f'[panicles] both: {len(pods)} pods and {len(outer)} flowers, deepest press into a neighbour {worst * 1000:.1f} mm')
    foot, top = zr[0][0], zr[-1][0]
    egg = Egg(foot + .40 * wide, top - .40 * wide, .40 * wide, .85 * wide)
    core, body = Egg(-.002, foot + .02, .004, .034, line), Egg(.02, foot - .01, .020, .090, line)

    def shells(level):
        if level < 2:
            return [behind(outer, egg, level, (.45, .75)[level]), dict(egg=core, share=(.55, .25)[level], model=('middle', 'spent1'), deepest=.018, grow=.002, stiff=.008)]
        return [behind(outer, egg, level, .5), dict(egg=body, share=.5, model=('middle', 'spent1', 'pod1', 'pod2'), deepest=.035)]
    return dict(mass=mass, middle=middle, trim=trim, pieces=outer + pods + spent, sheets=sheets, outline=outline, line=line, shells=shells, spare=(60, 32),
                real=dict(flower=(999, 4), pod=(len(pods), len(pods)), spent=(9, 0), sheet=(6, 3)), stalk=(line, thick))


def dry_cluster(seed, top, drift, crook, n, longest, relics, tint, skins=None, old_pod=False):
    """Last year's stalk: side branches all round it, each with the stubs its pods broke from, and torn bracts below."""
    rng = np.random.default_rng(seed)
    line = bowed(rng, top, drift, 8, crook)
    middle = Clay()
    bark, end = mix(DRY_ROSE, DRY_GREY, np.array(tint)), mix(DRY_ROSE, DRY_KNOB, np.array(.35))
    thick = np.array([.0082, .0082, .0078, .0071, .0063, .0054, .0046, .0038, .0029])
    p, r = tube(middle, rng, line, thick, [(*bark, .86), (*bark, .86), (*mix(bark, end, np.array(.5)), .86)], k=20, ridges=.16, knots=.10)
    for i in range(16):                             # the scars of the lost bracts and flowers
        q, _ = on_line(line, rng.uniform(.04, .92)); z = q[2]; a = rng.uniform(0, TAU); d = np.array([math.cos(a), math.sin(a), .4])
        knob(middle, rng, q + d * np.interp(z, line[:, 2], thick) * .92, d, (.0022, .0030, .0020), mix(DRY_KNOB, bark, np.array(.4)))
    pieces = []
    for i in range(n):
        f = (i + .5) / n
        a = i * GOLDEN + rng.normal(0, .22); base, way = on_line(line, .16 + .80 * f)
        ln = longest * np.interp(f, [0, .3, .7, 1], [.80, 1.0, .72, .34]) * rng.uniform(.65, 1.08)
        lean = math.radians(rng.normal(50, 8)); up = unit(way + np.array([0, 0, .8]))          # leaning over, the stalk's end still sends its twigs up a little
        h = np.array([math.cos(a), math.sin(a), 0]); h = unit(h - up * (h @ up)); d0 = h * math.sin(lean) + up * math.cos(lean)
        bend = rng.choice([1, 1, -1]) * rng.uniform(.35, 1.0); side = np.cross(up, h) * rng.normal(0, .22)
        pts = np.array([base - d0 * .003, base + d0 * ln * .34, base + d0 * ln * .68 + (up * bend * .10 + side * .5) * ln, base + d0 * ln * .95 + (up * bend * .30 + side) * ln])
        c = Clay(); k0 = .0036 * (ln / .10) ** .35
        shade = mix(bark, DRY_GREY, np.array(rng.uniform(0, .5)))
        q, rr = tube(c, rng, pts, [k0 * 1.45, k0, k0 * .85, k0 * .62], [(*shade, .86), (*shade, .86), (*end, .88)], k=12, ridges=.16, knots=.14)
        t, _, _ = frames(q)
        stubs = []
        m = int(np.clip(round(ln / .017), 1, 6))
        for s in range(m):                          # short pegs, now on this side, now on that, each with its dark scar
            u = .30 + .66 * (s + rng.uniform(.1, .7)) / m; j = min(int(u * len(q)), len(q) - 2)
            w = unit(np.cross(t[j], unit(rng.normal(0, 1, 3)))) * (1 if s % 2 else -1); w = unit(w + t[j] * .55)
            e = q[j] + w * rng.uniform(.0045, .0095)
            tube(c, rng, [q[j], q[j] * .45 + e * .55, e], [rr[j] * .85, .0015, .0017], [(*shade, .86), (*end, .88)], k=8, knots=.12, rows=5)
            knob(c, rng, e, w, (.0025, .0025, .0017), DRY_KNOB)
            stubs.append((q[j], e))
            if rng.random() < relics:
                withered(c, rng, e, w, size=rng.uniform(.55, .85), n=int(rng.integers(3, 6)), pale=rng.uniform(.0, .7))
        knob(c, rng, q[-1], t[-1], (.0032, .0030, .0024), DRY_KNOB)
        if rng.random() < relics:
            withered(c, rng, q[-1], t[-1], size=rng.uniform(.6, .9), n=int(rng.integers(3, 6)), pale=rng.uniform(.0, .7))
        pieces.append(dict(kind='branch', clay=c, R=np.eye(3), t=np.zeros(3), pts=pts, r=k0, stubs=stubs, L=ln, tip=q[-1], axis=d0))
    # the bracts clasp the lower half, torn and bleached
    sheets = []
    for i in range(14):
        f = i / 13; z = -.004 + top * .52 * f ** 1.1; a = i * GOLDEN + 1.0; h = np.array([math.cos(a), math.sin(a), 0])
        c = Clay()
        s = papery(c, rng, along(line, z) + h * .006, h, unit(np.array([0, 0, 1.0]) + h * rng.uniform(.10, .55)), rng.uniform(.050, .090) * (1.1 - .4 * f), rng.uniform(.022, .038) * (1.1 - .3 * f), mix(DRY_ROSE, WHITE, np.array(rng.uniform(.45, .95))), droop=rng.uniform(.05, .55), dark=rng.uniform(-.05, .2), tear=.35)
        sheets.append(dict(kind='sheet', clay=c, R=np.eye(3), t=np.zeros(3), **s))
    if old_pod:                                     # one pod nobody took, dried and brown, at the end of a branch
        b = max(pieces[n // 3:], key=lambda q: q['L']); e, w = b['tip'], unit(b['axis'] + np.array([0, 0, -.35]))
        c = Clay(); skin = 5
        q = pod(rng, .052, .0155, skin, skins[skin])
        q.C = [np.concatenate([x[:, :3] * np.array([.82, .46, .30]), np.full((len(x), 1), .5)], 1) for x in q.C]
        withered(q, rng, (0, 0, -.001), (0, 0, 1), size=.9, seat=.004, pale=.2)
        pieces.append(dict(kind='pod', clay=q, R=stand(w, 1.0), t=e, L=.052, r=.0155, tip=e + w * .052, axis=w, way=None))
    return dict(mass=None, middle=middle, trim=Clay(), pieces=pieces, sheets=sheets, line=line, shells=lambda level: [], real=dict(branch=(99, 99), pod=(1, 1), sheet=(5, 3)), stalk=(line, thick))


def build(name, skins):
    """The detailed model of one cluster."""
    if name == 'flowers_a':
        return flower_cluster(11, [(.000, .030), (.012, .062), (.042, .092), (.090, .1075), (.140, .1090), (.195, .1010), (.248, .0840), (.292, .0610), (.322, .0360), (.332, .0)], 21, ((.047, .056), (.0182, .0208)), .20)
    if name == 'flowers_b':
        return flower_cluster(23, [(.000, .028), (.014, .060), (.052, .087), (.108, .0970), (.175, .0920), (.240, .0785), (.302, .0615), (.352, .0440), (.385, .0260), (.395, .0)], 21, ((.043, .050), (.0194, .0218)), .10)
    if name == 'fruit_a':
        return fruit_cluster(31, skins, .345, .0045, dict(n=30, z=(.040, .335), size=(.066, .086), reach=([0, .3, .7, 1], [.034, .046, .038, .012]), rise=([0, .25, .6, .85, 1], [-16, 4, 26, 48, 78]), far=.026), (46, (.02, .33), (.014, .046), (1.1, 1.7)), 9, 9)
    if name == 'fruit_b':
        return fruit_cluster(47, skins, .430, .0050, dict(n=26, z=(.050, .390), size=(.060, .079), clean=(.35, .80), reach=([0, .3, .7, 1], [.034, .042, .032, .016]), rise=([0, .25, .6, .85, 1], [-10, 8, 25, 38, 55]), far=.020), (62, (.03, .428), (.012, .040), (1.0, 1.6)), 14, 14)
    if name == 'both_a':
        return both_cluster(59, skins, [(.198, .030), (.210, .055), (.236, .0745), (.274, .0815), (.316, .0725), (.352, .0530), (.379, .0300), (.391, .0)], 9, ((.044, .053), (.0178, .0202)), dict(n=15, z=(.034, .178), size=(.062, .080), reach=([0, .5, 1], [.034, .046, .044]), rise=([0, .5, 1], [-20, -2, 6]), far=.020))
    if name == 'dry_a':
        return dry_cluster(67, .440, .0060, .115, 20, .112, .12, .30)
    if name == 'dry_b':
        return dry_cluster(83, .375, .0070, .020, 17, .098, .55, .10, skins=skins, old_pod=True)
    raise SystemExit(f'unknown cluster {name}')


CLUSTERS = ('flowers_a', 'flowers_b', 'fruit_a', 'fruit_b', 'both_a', 'dry_a', 'dry_b')


# ---- the light meshes ------------------------------------------------------------------------------------------------
def tree_of(o):
    return BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())


class Egg:
    """What a shell is measured from: a slim ellipsoid inside the cluster (from z0 to z1, radius a, bent along `line`
    with the stalk). Every direction q (a point of the unit ball) has one place on it and one way out of it. wide: the
    radius the shell will have about there, for spreading its points and joining them into well-shaped triangles."""

    def __init__(self, z0, z1, a, wide, line=None):
        self.c = np.array([0, 0, (z0 + z1) / 2]); self.s = np.array([a, a, (z1 - z0) / 2]); self.w = np.array([wide, wide, (z1 - z0) / 2 + wide - a])
        self.line = line

    def bend(self, P):
        if self.line is not None:
            P = P + np.stack([np.interp(P[:, 2], self.line[:, 2], self.line[:, 0]), np.interp(P[:, 2], self.line[:, 2], self.line[:, 1]), np.zeros(len(P))], 1)
        return P

    def place(self, q):
        return self.bend(self.c + q * self.s)

    def out(self, q):
        return unit(q / self.s)

    def way(self, P):
        """The direction whose way out leads through each point P."""
        q = unit((P - self.bend(self.c[None])) / self.s)
        for _ in range(12):
            h = ((P - self.place(q)) * self.out(q)).sum(1, keepdims=True)
            q = unit((P - self.out(q) * h - (self.place(q) - q * self.s)) / self.s)
        return q


def ball(n):
    """n directions spread evenly (a Fibonacci spiral)."""
    z = 1 - (2 * np.arange(n) + 1) / n; r = np.sqrt(1 - z * z); a = np.arange(n) * GOLDEN
    return np.stack([r * np.cos(a), r * np.sin(a), z], 1)


def join_up(P):
    """The triangles that join points of a convex surface (their hull), facing outward."""
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in P]
    bm.verts.index_update()
    bmesh.ops.convex_hull(bm, input=vs)
    F = np.array([[v.index for v in f.verts] for f in bm.faces if len(f.verts) == 3]); bm.free()
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); turn = (n * (P[F].mean(1) - P.mean(0))).sum(1) < 0
    F[turn] = F[turn][:, ::-1]
    return F


def depths(trees, P, n, far):
    """How far out from P along n the outermost surface of any of the trees stands (0 where there is none)."""
    d = np.zeros(len(P))
    for i in range(len(P)):
        a, w = Vector(P[i] + n[i] * far), Vector(-n[i])
        for t in trees:
            hit = t.ray_cast(a, w, far)
            if hit[0] is not None:
                d[i] = max(d[i], far - hit[3])
    return d


def shell(trees, egg, q, deepest=None, samples=9000, far=.20, stiff=.03, rounds=4, grow=0.0):
    """The closed surface over the points q (directions of the egg) that lies nearest, in the least-squares sense, to the
    outermost surface of the model all over: so it holds the model's outline and bulk, however few its points."""
    F = join_up(q * egg.w)
    s = ball(samples); P, n = egg.place(s), egg.out(s)
    D = depths(trees, P, n, far)
    D = np.where(P[:, 2] + n[:, 2] * D < FLOOR, np.clip((FLOOR - P[:, 2]) / np.minimum(n[:, 2], -1e-6), 0, None), D)
    if deepest is not None:                         # a narrow gap between two flowers is no reason for a pit in the shell
        some = s[::6]; near = np.array([np.sort(D[np.argsort(((s - x) ** 2).sum(1))[:40]])[-8] for x in some])       # how high it stands thereabouts
        top = np.concatenate([near[((s[i:i + 1000, None] - some[None]) ** 2).sum(2).argmin(1)] for i in range(0, samples, 1000)])
        D = np.maximum(D, top - deepest)
    h = np.array([D[np.argsort(((s - x) ** 2).sum(1))[:12]].mean() for x in q])
    A0, N0 = egg.place(q), egg.out(q)
    pairs = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0)
    lap = np.zeros((len(q), len(q))); np.add.at(lap, (pairs[:, 0], pairs[:, 1]), -1); lap = lap + lap.T; np.fill_diagonal(lap, -lap.sum(1))
    rays = [(Vector(a), Vector(w)) for a, w in zip(P + n * far, -n)]
    for _ in range(rounds):
        V = A0 + N0 * h[:, None]
        low = BVHTree.FromPolygons([tuple(v) for v in V], [tuple(int(i) for i in f) for f in F])
        got = [(i, h_[2], h_[3], *h_[0]) for i, h_ in ((i, low.ray_cast(a, w, far)) for i, (a, w) in enumerate(rays)) if h_[0] is not None]
        got = np.array(got); rows, face = got[:, 0].astype(int), got[:, 1].astype(int)
        tri = F[face]; a = V[tri[:, 0]]; e1, e2, e = V[tri[:, 1]] - a, V[tri[:, 2]] - a, got[:, 3:] - a      # where in its triangle each ray lands
        d11, d12, d22, d1, d2 = ((x * y).sum(1) for x, y in ((e1, e1), (e1, e2), (e2, e2), (e, e1), (e, e2))); det = d11 * d22 - d12 * d12 + 1e-18
        v, w = (d22 * d1 - d12 * d2) / det, (d11 * d2 - d12 * d1) / det
        bary = np.clip(np.stack([1 - v - w, v, w], 1), 0, 1); miss = D[rows] - (far - got[:, 2])
        n_ = len(q); w = len(tri) / n_              # the normal equations straight from the three weights of each ray
        M = np.zeros((n_, n_)); np.add.at(M, (tri[:, :, None], tri[:, None, :]), bary[:, :, None] * bary[:, None, :])
        r = np.bincount(tri.ravel(), (bary * miss[:, None]).ravel(), n_)
        h = h + np.linalg.solve(M + w * stiff * lap + 1e-3 * w * np.eye(n_), r - w * stiff * (lap @ h) * .15)
        h = np.maximum(h, .001)
    near = np.diag(lap)                             # no point stands out alone like a thorn
    for _ in range(2):
        h = np.minimum(h, h - (lap @ h) / near + .012)
    return A0 + N0 * (h + grow)[:, None], N0, F, q


def normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    out = np.zeros_like(V)
    for k in range(3):
        a, b = unit(V[F[:, (k + 1) % 3]] - V[F[:, k]]), unit(V[F[:, (k + 2) % 3]] - V[F[:, k]])
        np.add.at(out, F[:, k], unit(n) * np.arccos(np.clip((a * b).sum(1), -1, 1))[:, None])
    return unit(out)


class Low:
    """A light mesh in parts. A part: its points, the cage its bake rays start from, triangles, the edges its skin is cut
    along, how finely it is drawn against the rest, whether the shell's model or the pieces' own is baked on it, and
    whether it is a thin sheet, seen from both sides."""

    def __init__(self):
        self.parts = []

    def add(self, V, F, seams=(), reach=.004, cage=None, fine=1.0, on='pieces', sheet=False, skin=None):
        """skin: the flat place of every triangle's corners in metres, where a part is better laid out by hand."""
        V, F = np.asarray(V, float), np.asarray(F, int)
        self.parts.append(dict(V=V, F=F, seams={tuple(sorted(e)) for e in seams}, cage=V + normals(V, F) * reach if cage is None else cage, fine=fine, on=on, sheet=sheet))
        if skin is not None:
            self.parts[-1].update(uv=np.asarray(skin, float) * np.max(fine), isle=np.zeros(len(F), int), laid=True)
        return self.parts[-1]

    def belongs(self, start, piece):
        """Note whose light mesh the parts from `start` on are."""
        for p in self.parts[start:]:
            p['piece'] = piece['id']

    def triangles(self):
        return sum(len(p['F']) * (2 if p['sheet'] else 1) for p in self.parts)

    def object(self, name, on=None, cage=False, doubled=False, field=None, away=None):
        """The parts as one Blender mesh. doubled: every sheet gets its other side, a hair apart from the first. field: the
        skin laid out over this field alone instead of the whole atlas. away: how far to move each piece's parts."""
        V, F, UV, n = [], [], [], 0
        for p in self.parts:
            if on and p['on'] != on:
                continue
            v = p['cage'] if cage else p['V']; f = p['F']; uv = p.get('uv', np.zeros((len(f), 3, 2)))
            if away is not None and 'piece' in p:
                v = v + away[p['piece']]
            if p['sheet'] and doubled:
                d = normals(v, f) * .0004
                V.append(v + d); F.append(f + n); UV.append(uv); n += len(v)
                V.append(v - d); F.append(f[:, ::-1] + n); UV.append(uv[:, ::-1]); n += len(v)
            else:
                V.append(v); F.append(f + n); UV.append(uv); n += len(v)
        if not V:
            return None
        V, F, UV = np.vstack(V), np.vstack(F), np.concatenate(UV)
        if field is not None:
            UV = (UV * 2048 - np.array(field[:2])) / np.array(field[2:])
        me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel())
        me.loops.add(3 * len(F)); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
        me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, 3 * len(F), 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(F), 3, np.int32))
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', UV.astype(np.float32).ravel())
        me.update(calc_edges=True)
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        return o

    def unwrap(self):
        """Lay every part's skin flat (cut along its seams) at true size, times its fineness: fills in each part's uv in
        metres and `isle`, which of its pieces of skin each triangle belongs to."""
        parts = [p for p in self.parts if not p.get('laid')]
        if not parts:
            return
        some = Low(); some.parts = parts; o = some.object('unwrap'); me = o.data
        cut, n = set(), 0
        for p in parts:
            cut |= {(a + n, b + n) for a, b in p['seams']}; n += len(p['V'])
        for e in me.edges:
            if tuple(sorted(e.vertices)) in cut:
                e.use_seam = True
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=False, correct_aspect=False, margin=0.0)
        bpy.ops.object.mode_set(mode='OBJECT')
        uv = np.empty(6 * len(me.polygons), np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2).astype(float)
        bpy.data.objects.remove(o, do_unlink=True)
        at = 0
        for p in parts:
            F = p['F']; q = uv[at:at + len(F)].copy(); at += len(F)
            who = list(range(len(F)))
            def root(i):
                while who[i] != i:
                    who[i] = who[who[i]]; i = who[i]
                return i
            seen = {}
            for i, f in enumerate(F):
                for a, b in ((0, 1), (1, 2), (2, 0)):
                    e = tuple(sorted((int(f[a]), int(f[b]))))
                    if e in p['seams']:
                        continue
                    if e in seen:
                        who[root(i)] = root(seen[e])
                    seen[e] = i
            isle = np.array([root(i) for i in range(len(F))])
            V = p['V']; area = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) / 2
            flat = np.abs((q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0])) / 2
            fine = np.broadcast_to(p['fine'], len(F))
            for k in np.unique(isle):
                m = isle == k
                q[m] *= math.sqrt(area[m].sum() / max(flat[m].sum(), 1e-12)) * fine[m].max()
            p['uv'], p['isle'] = q, isle


def ringed(rings, base=None, tip=None, phase=0.0):
    """A closed or open body of rings [(z, radii)], base and tip the heights of its end points (None: left open).
    Returns points and triangles."""
    n = len(rings[0][1]); a = phase + TAU * np.arange(n) / n
    V = [np.stack([r * np.cos(a), r * np.sin(a), np.full(n, z)], 1) for z, r in rings]; F = []
    for i in range(len(rings) - 1):
        for j in range(n):
            p, q = i * n + j, i * n + (j + 1) % n
            F += [(p, q, q + n), (p, q + n, p + n)]
    m = n * len(rings)
    if tip is not None:
        V.append(np.array([[*(tip[:2] if np.ndim(tip) else (0, 0)), tip[2] if np.ndim(tip) else tip]])); F += [(m - n + j, m - n + (j + 1) % n, m) for j in range(n)]; m += 1
    if base is not None:
        V.append(np.array([[0, 0, base]])); F += [((j + 1) % n, j, m) for j in range(n)]
    return np.vstack(V), np.array(F)


def girth(P, z, sides, phase, dz):
    """How far a piece's points reach from its axis around height z, to each side."""
    r, a = np.hypot(P[:, 0], P[:, 1]), np.arctan2(P[:, 1], P[:, 0])
    m = np.abs(P[:, 2] - z) < dz; r, a = r[m], a[m]
    out = []
    for j in range(sides):
        d = np.abs((a - phase - TAU * j / sides + math.pi) % TAU - math.pi) < math.pi / sides * .62
        out.append(r[d].max() if d.any() else r.max() if len(r) else .001)
    return np.array(out)


def seen_from_behind(low, gap=.004):
    """Which parts show the back of a face to somebody looking from outside (a hole one could look into), and how large
    a share of all the glances at the mesh that is. The thin sheets do not count: they have two sides."""
    V, F, who, n = [], [], [], 0
    for i, p in enumerate(low.parts):
        V.append(p['V']); F.append(p['F'] + n); who += [i] * len(p['F']); n += len(p['V'])
    V, F = np.vstack(V), np.vstack(F); tree = BVHTree.FromPolygons([tuple(v) for v in V], [tuple(int(i) for i in f) for f in F])
    mid = (V.max(0) + V.min(0)) / 2; half = np.linalg.norm(np.ptp(V, 0)) / 2; bad, hits, wrong = {}, 0, 0
    for el in (-30, 5, 40):
        for az in range(0, 360, 45):
            S = stand([math.cos(math.radians(el)) * math.cos(math.radians(az)), math.cos(math.radians(el)) * math.sin(math.radians(az)), math.sin(math.radians(el))])
            g = np.arange(-half, half, gap); way = Vector(-S[:, 2])
            uv = (V - mid) @ S[:, :2]; box = uv.min(0), uv.max(0)
            for a in g[(g > box[0][0]) & (g < box[1][0])]:
                for b in g[(g > box[0][1]) & (g < box[1][1])]:
                    hit = tree.ray_cast(Vector(mid + S[:, 0] * a + S[:, 1] * b + S[:, 2] * half), way)
                    if hit[0] is None:
                        continue
                    hits += 1; i = who[hit[2]]
                    if hit[1].dot(way) > 0 and not low.parts[i]['sheet']:
                        wrong += 1; bad[i] = bad.get(i, 0) + 1
    return bad, wrong / max(hits, 1)


def low_flower(low, p, sort):
    """The outer part of a flower as a dome, open below, where it stands among its neighbours. sort 2 and 1: five or four
    sides in two rings, the upper turned by half a side so the corners do not line up, and a point (15 and 12 triangles);
    0: a bud, four sides to a point (4)."""
    P, L = p['clay'].points(), p['L']; P = P[P[:, 2] > 0]
    n = (4, 4, 5)[sort]; round_ = math.pi / (n * math.sin(math.pi / n))      # so few sides, as wide on average as the round flower
    def ring(z, f, turn):
        r = girth(P, z * L, n, turn, .05 * L); return f * round_ * (.5 * r + .5 * girth(P, z * L, 12, 0.0, .05 * L).mean())
    mid = P[np.hypot(P[:, 0], P[:, 1]) < .30 * p['r']]; top = float(np.quantile(mid[:, 2], .97)); half = math.pi / n
    if sort:
        foot, neck = .12, .80
        a = np.concatenate([TAU * np.arange(n) / n, TAU * np.arange(n) / n + half]); r = np.concatenate([ring(.45, .94, 0.0), ring(neck, .95, half)])
        V = np.vstack([np.stack([r * np.cos(a), r * np.sin(a), np.repeat([foot * L, neck * L], n)], 1), [[0, 0, top + .05 * L]]])
        F = [f for j in range(n) for f in ((j, (j + 1) % n, n + j), ((j + 1) % n, n + (j + 1) % n, n + j), (n + j, n + (j + 1) % n, 2 * n))]
    else:
        V, F = ringed([(.16 * L, ring(.45, 1.0, 0.0))], tip=top + .04 * L)
    F = np.array(F)
    # its skin is laid out round the mouth like a dial: true to size on top, the sides (half hidden) at half their length.
    # (Unwrapped by angles, so deep a cup would give its rim nearly all the texels and the mouth, which one sees, none.)
    a = np.arctan2(V[:, 1], V[:, 0]); d = np.zeros(len(V))
    if sort:
        d[n:2 * n] = np.linalg.norm(V[n:2 * n] - V[2 * n], axis=1); d[:n] = d[n:2 * n].mean() + .5 * np.linalg.norm(V[:n] - V[n:2 * n], axis=1).mean()
    else:
        d[:n] = .7 * np.linalg.norm(V[:n] - V[n], axis=1)
    flat = np.stack([d * np.cos(a), d * np.sin(a)], 1)
    low.add(V @ p['R'].T + p['t'], F, reach=.013, skin=flat[F])['cap'] = n


def low_pod(low, p, level, sides=6):
    P, L = p['clay'].points(), p['L']
    at = (.10, .42, .80) if level == 0 else (.20, .74)
    wide = {4: 1.17, 5: 1.05, 6: 1.04}[sides]       # as wide on average as the round pod
    rings = [(z * L, girth(P, z * L, sides, 0.0, .04 * L) * wide) for z in at]
    end = P[P[:, 2].argmax()]
    V, F = ringed(rings, base=.012 * L, tip=end)
    n = sides; m = len(rings) * n                   # unrolled round its girth, cut down the side that faces the stalk
    inward = p['R'].T @ -np.append(unit(p['t'][:2] - p.get('hub', np.zeros(2))), 0)
    j0 = int(round((math.atan2(inward[1], inward[0]) % TAU) / TAU * n)) % n
    mean = [np.zeros(1)] + [np.array([r.mean()]) for _, r in rings] + [np.zeros(1)]; hs = [.012 * L] + [z for z, _ in rings] + [end[2]]
    y = np.concatenate([[0], np.cumsum([math.hypot(hs[i + 1] - hs[i], float(mean[i + 1][0] - mean[i][0])) for i in range(len(hs) - 1)])]); round_ = TAU * max(float(q[0]) for q in mean) * .92 / n
    skin = []
    for f in F:
        ring = [int(v) for v in f if v < m]; k = {v: (v % n - j0) % n for v in ring}
        if max(k.values()) == n - 1 and min(k.values()) == 0:        # the last side ends where the first began
            k = {v: n if q == 0 else q for v, q in k.items()}
        middle = sum(k.values()) / len(k)
        skin.append([(round_ * k[int(v)], y[1 + int(v) // n]) if v < m else (round_ * middle, y[-1] if v == m else 0.0) for v in f])
    low.add(V @ p['R'].T + p['t'], F, reach=.010, skin=skin)


def rod(low, pts, radius, sides, closed=(False, True), fine=1.4, on='pieces', reach=.004, lengths=1):
    """A thin stalk with few sides, as wide on average as the round one (its sides make up the same girth). lengths: a
    long one's skin is cut into so many, or it would set the scale of its whole field."""
    pts = np.asarray(pts, float); r = np.broadcast_to(radius, len(pts)) * math.pi / (sides * math.sin(math.pi / sides))
    _, n, b = frames(pts); a = TAU * np.arange(sides) / sides
    V = (pts[:, None] + (n[:, None] * np.cos(a)[None, :, None] + b[:, None] * np.sin(a)[None, :, None]) * r[:, None, None]).reshape(-1, 3)
    F, cut, m = [], [(i * sides, (i + 1) * sides) for i in range(len(pts) - 1)], len(pts)
    for i in {round(q * (m - 1) / lengths) for q in range(1, lengths)}:
        cut += [(i * sides + j, i * sides + (j + 1) % sides) for j in range(sides)]
    for i in range(m - 1):
        for j in range(sides):
            p, q = i * sides + j, i * sides + (j + 1) % sides
            F += [(p, q, q + sides), (p, q + sides, p + sides)]
    if closed[1]:
        e = (m - 1) * sides; F += [(e, e + j, e + j + 1) for j in range(1, sides - 1)]; cut += [(e + j, e + (j + 1) % sides) for j in range(1, sides)]
    if closed[0]:
        F += [(0, j + 1, j) for j in range(1, sides - 1)]; cut += [(j, (j + 1) % sides) for j in range(1, sides)]
    low.add(V, F, cut, reach=reach, fine=fine, on=on)


def spike(low, a, b, r):
    """A stub: three triangles from a small foot, sunk into what carries it, to a point."""
    d = unit(b - a); n = unit(np.cross(d, [.31, .87, .39])); m = np.cross(d, n)
    V = [a + (n * math.cos(q) + m * math.sin(q)) * r * 1.5 for q in (0, TAU / 3, 2 * TAU / 3)] + [b]
    low.add(V, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], [(0, 3)], fine=1.4)


def strip(low, s, stations):
    """A papery bract: a strip between its two edges, drawn to a point."""
    m = len(s['a']); idx = np.array([int(round(f * (m - 1))) for f in stations])
    a, b, back = s['a'][idx], s['b'][idx], s['back'][idx]
    mid = (a + b) / 2; a, b = mid + (a - mid) * 1.04, mid + (b - mid) * 1.04
    V = np.concatenate([np.stack([a[:-1], b[:-1]], 1).reshape(-1, 3), mid[-1:]]); k = len(idx) - 1
    F = []
    for i in range(k - 1):
        F += [(2 * i, 2 * i + 1, 2 * i + 3), (2 * i, 2 * i + 3, 2 * i + 2)]
    F.append((2 * k - 2, 2 * k - 1, 2 * k)); F = np.array(F)
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]).sum(0)
    if n @ back.mean(0) < 0:
        F = F[:, ::-1]
    low.add(V, F, reach=.012, sheet=True)


def cut_shell(q, F, egg, cap=.80, foot=-.80):
    """Where a shell's skin is cut: round its top and its foot, and down one side between them."""
    m = unit(q[F].mean(1)); up = m[:, 2]
    zone = np.where(up > cap, 2, np.where(up < foot, 0, 1)); left = (m[:, 1] > 0)
    seen, cut = {}, []
    for i, f in enumerate(F):
        for a, b in ((0, 1), (1, 2), (2, 0)):
            e = tuple(sorted((int(f[a]), int(f[b]))))
            if e in seen:
                j = seen[e]
                if zone[i] != zone[j] or (zone[i] == 1 and left[i] != left[j] and m[i, 0] + m[j, 0] < 0):
                    cut.append(e)
            seen[e] = i
    return cut, np.where(zone == 0, .55, 1.0)


def low_shell(low, trees, egg, q, fine=1.0, out=.030, **kw):
    V, N, F, q = shell(trees, egg, q, **kw)
    cut, zone = cut_shell(q, F, egg)
    return low.add(V, F, cut, cage=V + N * out, fine=zone * fine, on='shell')


def choose(pieces, worth, n, gap, given=()):
    """The n pieces worth most as real ones, at least `gap` apart at their tips (the gap gives way until there are n)."""
    order = np.argsort(-np.asarray(worth)); got = list(given)
    while True:
        for i in order:
            if len(got) >= n:
                return got
            if i not in got and all(np.linalg.norm(pieces[i]['tip'] - pieces[j]['tip']) > gap for j in got):
                got.append(int(i))
        if len(got) >= min(n, len(pieces)):
            return got
        gap *= .9


def drape(trees, egg, tips, count, near=.010):
    """Where the points of a flower shell go: one on every flower's tip (as far as they fit), the rest in the deepest of
    the gaps where three flowers meet, so its creases run where the flowers' do."""
    q = egg.way(tips); Q = q * egg.w

    def apart(X, order, gap, most, given=None):
        """The first of X in this order that keep `gap` from each other (and from what is given), at most so many."""
        d = np.full(len(X), np.inf) if given is None or not len(given) else np.linalg.norm(X[:, None] - given[None], axis=2).min(1); got = []
        for i in order:
            if len(got) >= most:
                break
            if d[i] > gap:
                got.append(int(i)); d = np.minimum(d, np.linalg.norm(X - X[i], axis=1))
        return got
    keep = apart(Q, range(len(Q)), near, len(Q)); most = int(count * .42)
    if len(keep) > most:                            # more flowers than points for them: an even choice
        got = [keep[0]]; d = np.linalg.norm(Q[keep] - Q[keep[0]], axis=1)
        while len(got) < most:
            k = int(d.argmax()); got.append(keep[k]); d = np.minimum(d, np.linalg.norm(Q[keep] - Q[keep[k]], axis=1))
        keep = got
    q = np.vstack([q[keep], [[0, 0, 1.0], [0, 0, -1.0]]])
    F = join_up(q * egg.w); g = unit(q[F].mean(1)); G = g * egg.w
    dq, dg = depths(trees, egg.place(q), egg.out(q), .2), depths(trees, egg.place(g), egg.out(g), .2)
    order = np.argsort(dg - dq[F].mean(1))          # the deepest gap first
    room, gap = count - len(q), .017; got = []
    while len(got) < min(room, len(g)) and gap > .003:
        got += apart(G, [i for i in order if i not in got], gap, room - len(got), G[got]); gap *= .85
    return np.vstack([q, g[got]])


# how many triangles a level may have, and how it spends them
BUDGET = {'flowers': (1600, 600, 110), 'fruit': (1600, 600, 110), 'both': (1600, 600, 110), 'dry': (520, 220, 60)}


def cells(P, az, el, px):
    """The area points cover seen from one side."""
    a, e = math.radians(az), math.radians(el)
    x = -P[:, 0] * math.sin(a) + P[:, 1] * math.cos(a)
    y = P[:, 2] * math.cos(e) - (P[:, 0] * math.cos(a) + P[:, 1] * math.sin(a)) * math.sin(e)
    n = int(1.2 / px); seen = np.zeros(n * n, bool)
    seen[((x + .6) / px).astype(np.int64) * n + ((y + .4) / px).astype(np.int64)] = True
    return int(seen.sum()) * px * px


VIEWS = [(az, el) for el in (-15, 20) for az in range(0, 180, 36)]


def outline_area(P, px):
    return float(np.mean([cells(P, az, el, px) for az, el in VIEWS]))


def dots(V, F, px):
    """Points all over a mesh, close enough together to fill cells of px."""
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    n = np.ceil(np.maximum.reduce([np.linalg.norm(b - a, axis=1), np.linalg.norm(c - b, axis=1), np.linalg.norm(a - c, axis=1)]) / (px * .8)).astype(int)
    n = np.maximum(n, 1); out = []
    for k in np.unique(n):
        m = n == k; i, j = np.meshgrid(np.arange(k + 1), np.arange(k + 1)); ok = i + j <= k; u, v = i[ok] / k, j[ok] / k
        out.append((a[m][:, None] * (1 - u - v)[None, :, None] + b[m][:, None] * u[None, :, None] + c[m][:, None] * v[None, :, None]).reshape(-1, 3))
    return np.vstack(out)


def model_dots(objects, px, fine):
    """The same for the detailed model, whose own points lie close enough together (unless it is a thin thing: fine)."""
    out = []
    for o in objects:
        me = o.data; P = np.empty(3 * len(me.vertices), np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); out.append(P)
        if fine:
            me.calc_loop_triangles(); T = np.empty(3 * len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('vertices', T); out.append(dots(P, T.reshape(-1, 3), px))
    return np.vstack(out).astype(np.float32)


def lows(name, c, high):
    """The three light meshes of a cluster, `high` its model as Blender objects by name (see stage)."""
    kind = name.split('_')[0]; budget = BUDGET[kind]
    line, pieces, sheets, stalk = c.get('line'), c['pieces'], c['sheets'], c['stalk']
    out = []
    px = .0012 if kind == 'dry' else .0025
    want = outline_area(model_dots(high.values(), px, kind == 'dry'), px)
    tree = {k: tree_of(o) for k, o in high.items() if o}
    for level in range(3):
        low = Low()
        real = [p for p in pieces if p['real'] > level]
        if kind != 'dry':
            at = np.linspace(0, 1, len(stalk[0])); f = [0, float(np.interp((.012, .012, .060)[level], [q[2] for q in stalk[0]], at))]      # up into the shell
            rod(low, [[np.interp(g, at, [q[k] for q in stalk[0]]) for k in range(3)] for g in f], np.interp(f, np.linspace(0, 1, len(stalk[1])), stalk[1]), (5, 3, 3)[level], closed=(level == 0, level < 2), fine=.7, on='shell', reach=.006)
        for p in real:
            here = len(low.parts)
            if p['kind'] == 'pod' and kind != 'dry':
                p['hub'] = along(line, p['t'][2])[:2]
                low_pod(low, p, level, 6 if level == 0 else 4)
            elif p['kind'] == 'spent':              # a frill of withered petals: four sides to a point
                P = p['clay'].points(); r = girth(P, 0.0, 4, .4, .02); top = float(np.quantile(P[:, 2], .97)) + .003; foot = float(np.quantile(P[:, 2], .15))
                V, F = ringed([(foot, r)], tip=max(top, .008), base=foot - .004, phase=.4)
                low.add(V @ p['R'].T + p['t'], F, [(0, 1), (1, 2), (2, 3)], reach=.014)
            low.belongs(here, p)
            if p.get('way') is not None and len(low.parts) > here:
                low.parts[-1].update(way=p['way'], thick=p.get('thick', 0))
        if kind == 'dry':                           # its knobs and curls are lost to the light mesh: the twigs make up for their area
            stout = 1.0
            for _ in range(4):
                low.parts = []; low_dry(low, level, c, stout)
                stout = float(np.clip(stout * (1 + 1.5 * (want / outline_area(np.vstack([dots(p['V'], p['F'], px) for p in low.parts]), px) - 1)), .8, (1.18, 1.35, 1.7)[level]))
        else:
            for s in sheets:
                if s['real'] > level:
                    strip(low, s, ((0, .34, .70, 1.0), (0, .45, 1.0))[level]); low.belongs(len(low.parts) - 1, s)
        blooms = [p for p in real if p['kind'] == 'flower']
        if blooms:                                  # the flowers standing farthest out are drawn best, as far as the budget goes
            big = sorted((p for p in blooms if p['r'] > .0145), key=lambda p: -p['worth']); buds = [p for p in blooms if p['r'] <= .0145]
            spare = budget[level] - low.triangles() - (130 if kind == 'flowers' else 210) - 12 * len(big) - 4 * len(buds) if level == 0 else 0
            fine, plain = max(0, spare // 3), max(0, -spare // 8 + 1) if spare < 0 else 0     # (over the budget: the most hidden ones are drawn as simply as buds)
            for i, p in enumerate(big):
                low_flower(low, p, 2 if i < fine else 0 if i >= len(big) - plain else 1); low.belongs(len(low.parts) - 1, p)
            for p in buds:
                low_flower(low, p, 0); low.belongs(len(low.parts) - 1, p)
            print(f'[panicles] {name} level {level}: {len(big)} flowers, {min(fine, len(big))} of them finer, {plain} simplest, and {len(buds)} buds')
        # what is left goes to the shells
        shells = c['shells'](level); start = len(low.parts); spare = c['spare'][level] if level < 2 and shells else 0
        while True:
            left = budget[level] - low.triangles() - spare - (30 if blooms and level == 0 else 0)      # (some kept back for branches and floors)
            if shells and left < 16:
                raise SystemExit(f'[panicles] {name} level {level}: no triangles left for its shell')
            for s in shells:
                count = max(8, int((left * s['share'] + 4) // 2)); trees = [tree[k] for k in s['model'] if k in tree]
                q = drape(trees, s['egg'], s['tips'], count) if s.get('tips') is not None else np.vstack([ball(count - 1), [[0, 0, 1.0]]])
                low_shell(low, trees, s['egg'], q, deepest=s.get('deepest'), samples=(9000, 9000, 3000)[level], stiff=s.get('stiff', (.03, .006, .01)[level]), grow=s.get('grow', 0.0), fine=s.get('fine', 1.0), out=(.03, .03, .07)[level])
            if level < 2 and kind in ('fruit', 'both'):
                low_branches(low, low.parts[start + len(shells) - 1], budget[level], level)
            over = low.triangles() + (30 if blooms and level == 0 else 0) - budget[level]
            if over <= 0:
                break
            low.parts = low.parts[:start]; spare += over + 2      # the branches needed more: the shells give it up
        if blooms:                                  # a cap whose open foot can be seen gets a floor
            bad, _ = seen_from_behind(low)
            for i, much in sorted(bad.items(), key=lambda b: -b[1]):
                q = low.parts[i]; n = q.get('cap', 0)
                if n and low.triangles() + n - 2 <= budget[level]:
                    f = np.array([(0, j + 1, j) for j in range(1, n - 1)]); a = TAU * np.arange(n) / n
                    flat = np.stack([-np.cos(a), np.sin(a)], 1) * .5 * np.linalg.norm(q['V'][0] - q['V'][n // 2]) / 2
                    q['F'] = np.vstack([q['F'], f]); q['uv'] = np.concatenate([q['uv'], flat[f]]); q['isle'] = np.append(q['isle'], np.ones(n - 2, int)); q['cap'] = 0

        if level > (0 if blooms else 1):            # each shell that stands for a whole cluster is brought to that one's own outline
            for s, p in zip(shells, low.parts[start:]):
                if s.get('grow') is not None:
                    continue
                aim = outline_area(model_dots([high[k] for k in s['model'] if k in high], px, False), px); rim = 2.5 * math.sqrt(math.pi * aim)      # (about how long the outline is: turns area into a step outward)
                for _ in range(3):
                    n = normals(p['V'], p['F']); d = float(np.clip((aim - outline_area(dots(p['V'], p['F'], px), px)) / rim, -.02, .02))
                    p['V'] = p['V'] + n * d; p['cage'] = p['cage'] + n * d
        got = outline_area(np.vstack([dots(p['V'], p['F'], px) for p in low.parts]), px)
        print(f'[panicles] {name} level {level}: {low.triangles()} triangles, {len(real)} real pieces, outline {got / want * 100:.0f} % of the model\'s, {seen_from_behind(low)[1] * 100:.2f} % of glances meet a back', flush=True)
        out.append(low)
    return out


def low_branches(low, core, budget, level):
    """Ties every pod and every free frill to the withered middle, so nothing hangs in the air (a frill at a pod's foot sits
    on the pod). Where the foot stands only a
    little off its surface, the point at the foot is drawn in to it along the stalk; a pod farther out gets its branch: a
    three-sided stalk near by, a sliver seen from both sides farther off, running a little into both."""
    tree = BVHTree.FromPolygons([tuple(v) for v in core['V']], [tuple(int(i) for i in f) for f in core['F']]); bare = []
    for p in [q for q in low.parts if q.get('way') is not None]:
        q = spline(p['way'], 24)[::-1]; inside = 23
        for i, x in enumerate(q):                   # from the foot inward to the first point under the middle's surface
            out = Vector(unit(np.array([x[0], x[1], .02]))); hit = tree.ray_cast(Vector(x), out, .3)
            if hit[0] is not None and hit[1].dot(out) > 0:
                inside = i
                break
        i = min(inside + 2, 23); ln = np.linalg.norm(np.diff(q[:i + 1], axis=0), axis=1).sum(); home = p.setdefault('home', (p['V'][-1].copy(), p['cage'][-1].copy()))
        if ln > (.014, .018)[level] and p['thick']:
            p['V'][-1], p['cage'][-1] = home; bare.append((ln, q[i], q[i // 2], q[0] - unit(q[1] - q[0]) * .004, p['thick']))
        elif inside:
            p['V'][-1] = q[i]; p['cage'][-1] = q[i] + home[1] - home[0]
    bare.sort(key=lambda b: -b[0])
    for n, (ln, a, m, b, r) in enumerate(bare):
        if level == 0:
            rod(low, [a, m, b] if ln > .032 and low.triangles() + 12 + 6 * (len(bare) - n - 1) <= budget else [a, b], r, 3, closed=(False, False), on='shell')
        else:
            w = np.array([0, 0, r * 1.5]); low.add([a - w, a + w, b], [(0, 1, 2)], reach=.006, on='shell', fine=1.4, sheet=True)


def low_dry(low, level, c, stout):
    """The empty stalk: its axis, every side branch, and as many of the stubs and bracts as the level has room for."""
    line, thick = c['stalk']; sides, n = ((5, 9), (4, 6), (3, 4))[level]
    f = np.linspace(0, 1, len(line)); g = np.linspace(0, 1, n) ** .9
    pts = np.stack([np.interp(g, f, line[:, k]) for k in range(3)], 1); r = np.interp(g, np.linspace(0, 1, len(thick)), thick) * (1.0, 1.04, 1.3)[level]
    if level == 2:                                  # its lower half stands for the bracts that clasp it as well
        r = r * np.where((pts[:, 2] > -.01) & (pts[:, 2] < .5 * line[-1][2]), 1.5, 1.0)
    rod(low, pts, r, sides, closed=(level == 0, level < 2), on='shell', reach=.006, lengths=(3, 2, 2)[level])
    br = [p for p in c['pieces'] if p['kind'] == 'branch']
    if level == 2:
        br = sorted(br, key=lambda p: -p['L'])[:(BUDGET['dry'][2] - low.triangles() - 6 * (len(c['pieces']) - len(br))) // 3]
    for p in br:
        q = p['pts']; here = len(low.parts); room = .8 * float(np.interp(q[0][2], pts[:, 2], r))      # its foot stays inside the stalk
        if level == 0:
            long_ = p['L'] > .078                   # (its end thickens into the knob there)
            w = np.array([1.35, 1.0, .85, 1.12] if long_ else [1.35, .95, 1.12]) * p['r'] * stout; w[0] = min(w[0], room)
            rod(low, q if long_ else q[[0, 2, 3]], w, 3)
        elif level == 1:
            rod(low, q[[0, 3]], np.array([min(1.35 * p['r'] * stout, room), 1.25 * p['r'] * stout]), 3)
        else:
            spike(low, q[0], q[3] + (q[3] - q[0]) * .12, min(p['r'] * 1.6 * stout, room))
        low.belongs(here, p)
    for p in c['pieces']:                           # the one old pod
        here = len(low.parts)
        if p['kind'] == 'pod' and level < 2:
            low_pod(low, p, level, 6 if level == 0 else 4)
        elif p['kind'] == 'pod':
            V, F = ringed([(p['L'] * .45, np.full(3, p['r'] * 1.35))], base=0.0, tip=p['L']); low.add(V @ p['R'].T + p['t'], F, [(0, 3), (0, 4)])
        if p['kind'] == 'pod':
            low.belongs(here, p)
    if level < 2:
        for s in c['sheets']:
            if s['real'] > level:
                strip(low, s, ((0, .36, .72, 1.0), (0, .45, 1.0))[level]); low.belongs(len(low.parts) - 1, s)
    if level == 0:
        stubs = sorted(((np.linalg.norm(b - a), a, b, p) for p in br for a, b in p['stubs']), key=lambda s: -s[0])
        for ln, a, b, p in stubs[:max(0, (BUDGET['dry'][0] - low.triangles()) // 3)]:
            spike(low, a, b + unit(b - a) * .0035, .0026); low.belongs(len(low.parts) - 1, p)


# ---- the atlas -------------------------------------------------------------------------------------------------------
# Each cluster's level has a field of its own (x, y, width, height, in 1/2048 of the atlas), so the far mip levels mix a
# flower only with other flowers. The nearer level needs the fine texels; the others are never seen close.
FIELDS = {'flowers_a': (0, 0, 868, 880), 'flowers_b': (868, 0, 868, 880), 'dry_a': (1736, 0, 312, 440), 'dry_b': (1736, 440, 312, 440),
          'fruit_a': (0, 880, 700, 900), 'fruit_b': (700, 880, 648, 900), 'both_a': (1348, 880, 700, 900)}
x = 0
for _n, _w1, _w2 in (('flowers_a', 212, 100), ('flowers_b', 212, 100), ('fruit_a', 212, 100), ('fruit_b', 212, 100), ('both_a', 212, 100), ('dry_a', 152, 88), ('dry_b', 152, 88)):
    FIELDS[_n + '_lod1'] = (x, 1780, _w1, 268); FIELDS[_n + '_lod2'] = (x + _w1, 1780, _w2, 268); x += _w1 + _w2
CELL = 4                                            # islands are placed on a grid of this many texels, one cell apart


def pack(low, field):
    """Lay a mesh's islands into its field as large as they will go: turned to their narrowest, biggest first, each in the
    lowest free place it fits; the common scale found by halving."""
    isles = []
    for p in low.parts:
        for k in np.unique(p['isle']):
            m = np.nonzero(p['isle'] == k)[0]; pts = p['uv'][m].reshape(-1, 2); best = None
            for a in np.linspace(0, math.pi / 2, 24, endpoint=False):
                q = pts @ np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]); s = np.ptp(q, 0)
                if best is None or s[0] * s[1] < best[0]:
                    best = (s[0] * s[1], q)
            isles.append((p, m, best[1].reshape(-1, 3, 2)))
    isles.sort(key=lambda i: -np.ptp(i[2].reshape(-1, 2), 0).prod())
    x0, y0, w, h = field; W, H = w // CELL, h // CELL

    def covered(T):
        """The cells an island lies on."""
        T = T / CELL; M = np.zeros(tuple(T.reshape(-1, 2).max(0).astype(int)[::-1] + 1), bool)
        n = max(2, int(np.ceil(np.ptp(T, 1).max() / .45)) + 1); i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1)); ok = i + j <= n; u, v = i[ok] / n, j[ok] / n
        P = (T[:, None, 0] * (1 - u - v)[None, :, None] + T[:, None, 1] * u[None, :, None] + T[:, None, 2] * v[None, :, None]).reshape(-1, 2).astype(int)
        M[P[:, 1], P[:, 0]] = True
        return M

    def attempt(scale):
        taken = np.ones((H, W), bool); taken[1:-1, 1:-1] = False; places = []       # (a cell of air along the field's edges too)
        for p, m, T in isles:
            field_ = np.fft.rfft2(taken.astype(float)); best = None; size = np.ptp(T.reshape(-1, 2), 0); long_ = size.max() > 1.25 * size.min()
            for turn in range(2 if long_ else 1):
                Q = (T, np.stack([-T[..., 1], T[..., 0]], -1))[turn]
                Q = (Q - Q.min((0, 1))) * scale; M = covered(Q); mh, mw = M.shape
                if mh > H or mw > W:
                    continue
                pad = np.zeros((H, W)); pad[:mh, :mw] = M
                free = np.argwhere(np.fft.irfft2(np.conj(np.fft.rfft2(pad)) * field_, (H, W))[:H - mh + 1, :W - mw + 1] < .5)
                if len(free) and (best is None or (free[0][0] + mh, free[0][1]) < best[0]):
                    best = ((free[0][0] + mh, free[0][1]), *free[0], Q, M)
            if best is None:
                return None
            _, y, x, Q, M = best
            wide = np.zeros((H + 2, W + 2), bool)    # one cell of air round every island
            for a in range(3):
                for b in range(3):
                    wide[y + a:y + a + M.shape[0], x + b:x + b + M.shape[1]] |= M
            taken |= wide[1:-1, 1:-1]
            places.append((p, m, Q + np.array([x, y]) * CELL))
        return places
    area = sum(np.abs((T[:, 1, 0] - T[:, 0, 0]) * (T[:, 2, 1] - T[:, 0, 1]) - (T[:, 1, 1] - T[:, 0, 1]) * (T[:, 2, 0] - T[:, 0, 0])).sum() / 2 for _, _, T in isles)
    hi = math.sqrt(w * h / area); lo = hi * .3; best = None; mid = hi * .82
    for _ in range(8):
        got = attempt(mid)
        if got is None:
            hi = mid
        else:
            lo, best = mid, got
        mid = (lo + hi) / 2
    if best is None:
        raise SystemExit('[panicles] the islands do not fit their field')
    for p, m, T in best:
        p['uv'][m] = (T + np.array([x0, y0])) / 2048
    return lo, area * lo * lo / (w * h)


# ---- the bake --------------------------------------------------------------------------------------------------------
def stage(c, seed):
    """Settle which pieces stay real at which level (real: how many levels, from the nearest), and put the detailed model
    into the scene as the objects the bake picks from: what is never real, and each kind of piece by how long it is."""
    rng = np.random.default_rng(seed)
    for p in c['pieces'] + c['sheets']:
        p['real'] = 0
    for kind, (near, both) in c['real'].items():
        some = c['sheets'] if kind == 'sheet' else [p for p in c['pieces'] if p['kind'] == kind]
        if kind == 'flower':                        # the ones standing farthest out, the buds left to the shell
            worth = c['outline'].off(np.array([p['tip'] for p in some]))[0] * 60 + np.array([p['r'] for p in some]) * 200 - np.array([2.0 * (p['r'] < .0150) for p in some])
            for p, w in zip(some, worth):
                p['worth'] = w
            first = choose(some, worth, both, .085); more = range(len(some))
        elif kind == 'pod':                         # the ones farthest from the stalk
            worth = [np.hypot(*(p['t'] + p['axis'] * p['L'] * .5)[:2]) + .25 * p['t'][2] for p in some]
            first = choose(some, worth, both, .0); more = choose(some, worth, near, .0, first)
        elif kind == 'spent':                       # the ones that reach farthest out
            worth = [p['far'] for p in some]; first = []; more = choose(some, worth, near, .03)
        elif kind == 'sheet':
            worth = [np.linalg.norm(p['a'][0] + p['b'][0] - p['a'][-1] - p['b'][-1]) + (.07 if p.get('white') else 0) for p in some]
            for p in some:
                p['tip'] = p['a'][-1]
            first = choose(some, worth, both, .05); more = choose(some, worth, near, .03, first)
        else:
            first = more = range(len(some))
        for i in more:
            some[i]['real'] = 1
        for i in first:
            some[i]['real'] = 2
    clay = {k: c[k] for k in ('mass', 'middle', 'trim') if c[k] is not None and c[k].n}; whose = {}
    for n, p in enumerate(c['pieces'] + c['sheets']):
        k = p['kind'] + str(p['real']) if p['real'] else {'flower': 'mass', 'spent': 'middle'}.get(p['kind'], 'trim')
        q = clay.setdefault(k, Clay()); p['id'] = n; first = q.n; q.put(p['clay'], p['R'], p['t']); whose.setdefault(k, []).append((n, first, q.n))
    c['whose'] = whose                              # which of an object's points are which piece's
    return {k: q.object(k) for k, q in clay.items()}


def occlude(high, samples):
    """Work out for every point of the model, in its place among the others, how much of the sky within a few centimetres
    it sees, and keep that with the point: the pieces can then be baked one by one, away from their neighbours."""
    show('shade'); bpy.context.scene.cycles.samples = samples
    for o in high.values():
        a = o.data.color_attributes.new('occ', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='EMIT', target='VERTEX_COLORS')


PASSES = (('colour', 'EMIT', 'colour'), ('normal', 'NORMAL', 'lit'), ('orm', 'EMIT', 'orm'))


def bake_level(low, level, high, whose, field, scale, samples):
    """Bake the model onto a level's light mesh. The shells take what is not a real piece at this level, all in its place,
    their rays running in along the ways out of their egg. Each real piece takes its own model alone: the pieces are
    drawn apart for it, so no ray meets a neighbour. Each field is baked into images of its own size (scale: texels per
    texel of the 2048 layout; a bake costs what its image holds, covered or not) and comes back as arrays: colour, normal,
    occlusion and roughness, and whether a texel was met."""
    own = {k: o for k, o in high.items() if k[:-1] == 'branch' or k == 'pod2' and 'branch2' in high or k[-1].isdigit() and int(k[-1]) > level}
    rest = [o for k, o in high.items() if k not in own or k == 'spent1'] if level < 2 else list(high.values())      # (the frills are drawn on the middle too: it stands for the ones among them)
    w, h = int(field[2] * scale), int(field[3] * scale)
    mat = bpy.data.materials.new('target'); mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage'); mat.node_tree.nodes.active = node; node.select = True
    images = {}
    for what, *_ in PASSES:
        im = images[what] = bpy.data.images.new('bake_' + what, w, h, alpha=True, float_buffer=True)
        im.colorspace_settings.name = 'Non-Color'; im.generated_color = (0, 0, 0, 0)
    total = 1 + max((n for v in whose.values() for n, _, _ in v), default=0); side = math.ceil(math.sqrt(total))
    away = np.array([(2 + .3 * (i % side), .3 * (i // side), 0) for i in range(total)])
    for on, picked, far in (('shell', rest, (.085, .085, .16)[level]), ('pieces', list(own.values()), .050)):
        o = low.object('light', on, field=field, away=away if on == 'pieces' else None)
        if o is None:
            continue
        cage = low.object('cage', on, cage=True, field=field, away=away if on == 'pieces' else None)
        o.data.materials.append(mat); home = {}
        for q in high.values():
            q.hide_render = q not in picked
        if on == 'pieces':
            for k, q in own.items():
                P = np.empty(3 * len(q.data.vertices), np.float32); q.data.vertices.foreach_get('co', P); home[k] = P.copy(); P = P.reshape(-1, 3)
                for n, a, b in whose[k]:
                    P[a:b] += away[n]
                q.data.vertices.foreach_set('co', P.ravel()); q.data.update()
        bpy.ops.object.select_all(action='DESELECT')
        for q in picked:
            q.select_set(True)
        o.select_set(True); cage.hide_render = True; bpy.context.view_layer.objects.active = o
        for what, how, face in PASSES:
            show(face); node.image = images[what]; bpy.context.scene.cycles.samples = samples
            bpy.ops.object.bake(type=how, use_selected_to_active=True, use_cage=True, cage_object=cage.name, max_ray_distance=far, margin=0, use_clear=False)
        for k, P in home.items():
            high[k].data.vertices.foreach_set('co', P); high[k].data.update()
        for q in (o, cage):
            bpy.data.objects.remove(q, do_unlink=True)
    for q in high.values():
        q.hide_render = False
    out = {}
    for what, im in images.items():
        a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); out[what] = a.reshape(h, w, 4); bpy.data.images.remove(im)
    bpy.data.materials.remove(mat)
    return out


class Atlas:
    """The finished size's texels as they come in, field by field: each map's values, and which texels have any."""

    def __init__(self, size):
        self.size = size; self.maps = {what: np.zeros((size, size, 3), np.float32) for what, *_ in PASSES}; self.cover = np.zeros((size, size), bool)

    def take(self, field, baked, k):
        """Lay a baked field in, k x k of its texels to one (only the ones that were met count)."""
        x, y, w, h = (int(q * self.size / 2048) for q in field)
        for what, a in baked.items():
            if what == 'normal':
                n = a[..., :3] * 2 - 1; a = np.concatenate([np.where(n[..., 2:] < 0, -n, n), a[..., 3:]], -1)      # (a sheet met from behind)
            m = (a[..., 3] > .5).astype(np.float32)
            q = (a[..., :3] * m[..., None]).reshape(h, k, w, k, 3).sum((1, 3)); n = m.reshape(h, k, w, k).sum((1, 3))
            self.maps[what][y:y + h, x:x + w] = q / np.maximum(n, 1e-6)[..., None]
            if what == 'colour':
                self.cover[y:y + h, x:x + w] = n > 0


def fill(px, cover):
    """Every empty texel from the nearest full ones (averaged up the mip levels and back down), so no mip mixes in black."""
    levels = [(px * cover[..., None], cover.astype(np.float32))]
    while levels[-1][1].shape[0] > 1:
        c, w = levels[-1]; h = c.shape[0] // 2
        levels.append((c.reshape(h, 2, h, 2, -1).sum((1, 3)), w.reshape(h, 2, h, 2).sum((1, 3))))
    col = levels[-1][0] / max(float(levels[-1][1].max()), 1e-6)
    for c, w in reversed(levels[:-1]):
        up = np.repeat(np.repeat(col, 2, 0), 2, 1)
        col = np.where((w > 0)[..., None], c / np.maximum(w, 1e-6)[..., None], up)
    return col


SHADE = .62                                         # how much of the crevices' occlusion goes into the colour


def compose(atlas, folder):
    """The three finished maps: the crevices' shade worked into the colour the way light bounces between pale petals (a
    bright surface darkens less, and warms), every gap filled, saved as JPEG."""
    size, cover = atlas.size, atlas.cover
    col, orm, n = (fill(atlas.maps[what], cover) for what in ('colour', 'orm', 'normal'))
    ao = np.clip(orm[..., :1] / .92, 0, 1); alb = np.clip(col, 0, .95)
    a, b, c = 2.0404 * alb - .3324, -4.7951 * alb + .6417, 2.7552 * alb + .6903
    bounced = np.maximum(ao, ((ao * a + b) * ao + c) * ao)
    lum = alb @ np.array([.2126, .7152, .0722], np.float32)       # and every bounce tints the light once more: the deeper, the fuller the colour
    deep = alb ** 1.9; deep *= (lum / np.maximum(deep @ np.array([.2126, .7152, .0722], np.float32), 1e-4))[..., None]
    col = (alb + (deep - alb) * (1 - ao) * .75) * (1 - SHADE + SHADE * bounced)
    orm = np.concatenate([ao, np.clip(orm[..., 1:2], .3, 1), np.zeros_like(ao)], -1)
    n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
    out = {}
    for what, px, quality in (('base_color', np.where(col <= .0031308, col * 12.92, 1.055 * np.maximum(col, 1e-6) ** (1 / 2.4) - .055), 90), ('normal', n * .5 + .5, 91), ('occlusion_roughness_metallic', orm, 86)):
        im = bpy.data.images.new(f'{NAME}_{what}', size, size, alpha=False)
        im.colorspace_settings.name = 'sRGB' if what == 'base_color' else 'Non-Color'
        im.pixels.foreach_set(np.concatenate([np.clip(px, 0, 1), np.ones(px.shape[:2] + (1,))], -1).astype(np.float32).ravel())
        path = pathlib.Path(folder) / f'{NAME}_{what}.jpg'
        im.file_format = 'JPEG'; im.filepath_raw = str(path); im.save(quality=quality); bpy.data.images.remove(im)
        im = bpy.data.images.load(str(path)); im.name = f'{NAME}_{what}'; im.colorspace_settings.name = 'sRGB' if what == 'base_color' else 'Non-Color'; im.pack(); out[what] = im
        print(f'[panicles] {what}: {path.stat().st_size / 1e6:.2f} MB')
    return out, float(cover.mean())


def finished_material(maps):
    """The one material of all the clusters: closed single-sided surfaces, occlusion, roughness and metal in one map."""
    m, nt, n, l, bs = principled(NAME)
    m.use_backface_culling = True
    def tex(im):
        t = n.new('ShaderNodeTexImage'); t.image = im
        return t
    l.new(tex(maps['base_color']).outputs['Color'], bs.inputs['Base Color'])
    sep = n.new('ShaderNodeSeparateColor'); l.new(tex(maps['occlusion_roughness_metallic']).outputs['Color'], sep.inputs['Color'])
    l.new(sep.outputs['Green'], bs.inputs['Roughness']); l.new(sep.outputs['Blue'], bs.inputs['Metallic'])
    nm = n.new('ShaderNodeNormalMap'); l.new(tex(maps['normal']).outputs['Color'], nm.inputs['Color']); l.new(nm.outputs['Normal'], bs.inputs['Normal'])
    g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')      # the exporter's way to be told of occlusion
    g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    box = n.new('ShaderNodeGroup'); box.node_tree = g; l.new(sep.outputs['Red'], box.inputs['Occlusion'])
    return m


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    def option(name, default):
        return argv[argv.index(name) + 1] if name in argv else default
    draft = '--draft' in argv
    size = int(option('--size', 2048)); out = pathlib.Path(option('--out', str(OUT))); wanted = option('--only', '').split(',') if '--only' in argv else CLUSTERS
    photo = pathlib.Path(option('--photo', str(ROOT / 'assets' / 'leaves' / 'sources' / PHOTO['file'])))
    if not photo.exists():
        photo.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(PHOTO['url'], headers={'User-Agent': 'texture-photo-fetch/1.0'}), timeout=120) as r:
            photo.write_bytes(r.read())
    setup()
    bpy.context.scene.cycles.use_denoising = False
    skins, seams = pod_skins(photo); make_looks(skins)
    k = 1 if draft else 2                           # baked at twice the size and brought down, for clean edges
    atlas = Atlas(size)
    done, report = [], {'asset': NAME, 'source': 'scripts/bake_joshua_panicles.py: modelled whole, light meshes drawn over it (no decimation), Cycles bake; pod skin from a CC0 photograph (iNaturalist observation 351334098)',
                        'units': 'metres, Y up along the stalk, origin where the stalk leaves the leaf head, stalk to 0.08 below it', 'mapSize': size, 'clusters': {}}
    for name in wanted:
        c = build(name, seams); high = stage(c, 5); lv = lows(name, c, high); report['clusters'][name] = {}
        occlude(high, 4 if draft else 12)
        for level, low in enumerate(lv):
            field = FIELDS[name if level == 0 else f'{name}_lod{level}']
            low.unwrap(); scale, full = pack(low, field)
            atlas.take(field, bake_level(low, level, high, c['whose'], field, k * size / 2048, 1 if draft else 4), k)
            print(f'[panicles] {name} level {level}: baked, {scale * size / 2048 / 1000:.2f} texels a millimetre, field {full * 100:.0f} % full', flush=True)
            o = low.object(f'{name}_lod{level}', doubled=True); done.append(o)
            o.hide_render = True                        # (all clusters stand on the origin: a finished one must not shade the next)
            V = np.array([v.co[:] for v in o.data.vertices]); up = V[V[:, 2] > 0]
            report['clusters'][name][f'lod{level}'] = dict(triangles=len(o.data.polygons), top=round(float(V[:, 2].max()), 4), radius=round(float(np.hypot(up[:, 0], up[:, 1]).max()), 4),
                                                         size=[round(float(q), 4) for q in (np.ptp(V[:, 0]), np.ptp(V[:, 2]), np.ptp(V[:, 1]))], texelsPerMillimetre=round(scale * size / 2048 / 1000, 2))
        for q in high.values():
            bpy.data.meshes.remove(q.data)
    with tempfile.TemporaryDirectory() as folder:
        maps, cover = compose(atlas, folder)
        mat = finished_material(maps)
        bpy.ops.object.select_all(action='DESELECT')
        for o in done:
            o.hide_render = False; o.data.materials.append(mat); o.select_set(True)
        bpy.context.view_layer.objects.active = done[0]
        out.mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=str(out / (NAME + '.glb')), export_format='GLB', use_selection=True, export_normals=True, export_texcoords=True, export_yup=True, export_materials='EXPORT', export_image_format='AUTO')
    report['atlasFull'] = round(cover, 3); report['bytes'] = (out / (NAME + '.glb')).stat().st_size
    (out / (NAME + '.json')).write_text(json.dumps(report, indent=2) + '\n', newline='\n')
    print('[panicles]', json.dumps(report)[:1500])


if __name__ == '__main__':
    main()
