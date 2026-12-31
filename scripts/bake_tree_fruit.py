"""Tree fruit, built by hand: a detailed high, an authored low drawn on it, and a bake (Blender 5.x, Cycles on the GPU).

    blender -b --factory-startup --python scripts/bake_tree_fruit.py -- <kind> [--size 512]

(--factory-startup keeps user add-ons out of the background run; point BLENDER_USER_RESOURCES at an empty folder so the
factory preferences never touch your own.) Writes assets/fruits/<name>.glb (metres, Y up, the stalk tip on top and the
fruit hanging below it, as core/fruit.js expects) and <name>.json. The shared parts live in scripts/fruit_bake_lib.py.

Kinds:
- norway_maple (Acer platanoides): a hanging cluster of three samara pairs. Each key is a flat nutlet with a broad
  wing about 4 cm long, the two wings of a pair spread almost straight out (150-180 degrees). The wing's upper margin is
  a thickened, nearly straight rib; its lower margin swells into the broad blade and rounds off at the tip; fine veins
  fan from the nutlet across the blade toward that lower margin. Summer green. One pair is built and baked, high to
  low, then three copies hang on their own pedicels from a common stalk, sharing the bake.
- sycamore_maple (Acer pseudoplatanus): five pairs along a drooping raceme; globular nutlets, the wings hanging in a
  70-degree V, flushed pink-red toward their tips.
- small_leaved_lime (Tilia cordata), common_lime (Tilia x europaea): the pale strap-shaped bract with the peduncle
  fused along its midrib for half its length, then hanging free to a cyme of round nutlets (six small felted ones;
  four larger, faintly ribbed ones).
- english_oak (Quercus robur): two acorns at the end of a 5 cm peduncle, each a third sunk in a cup of small pressed
  scales.
- horse_chestnut (Aesculus hippocastanum): two spiny green husks on stout stalks from the bowed axis of the old candle.
- london_plane (Platanus x hispanica): two balls of achenes strung on a long, thin hanging stalk.
- european_ash (Fraxinus excelsior): a bunch of sixteen narrow, twisted keys on a branched panicle.
- walnut (Juglans regia): two green, lenticelled husks at a shoot's tip.
- olive (Olea europaea): three drupes on a short axis, ripening unevenly: one pale unripe green, one turning
  wine-violet, one ripe purple-black.
- date_bunch (Phoenix dactylifera): the bunch the date palm's LOD0 hangs from each fruit stalk: a short rachis, some
  thirty hanging strands splayed into a broom and about two hundred dates on them, smooth golden among wrinkled brown.
- pawpaw (Asimina triloba): a bunch of four oblong, blunt, pale green berries of 8-11 cm under a grey bloom, spread from
  the woody knob at the end of a thin hanging twig.

- eastern_redbud (Cercis canadensis): a bunch of eight flat, papery pods of 6-8 cm hanging from one spur, pale green
  flushed with pinkish tan, their two seams reddish-brown, a row of seeds showing through.
- black_walnut (Juglans nigra): nuts in thick husks straight at the end of a stout shoot, in two months: June's three,
  pale, warty and drawn out into a beak with the dried flower, 2.5-3 cm; September's two, round, yellowish green with
  brown blotches, twice as large. Both skins lie side by side in one picture, each bunch is a mesh of its own.
- american_persimmon (Diospyros virginiana): one berry of 3-4 cm on a short, stout stalk, the calyx's four lobes standing up
  round it, the dried style at its foot; two skins for one shape, side by side in one picture: summer's, pale green, and
  October's, orange under a bluish bloom.
- box_elder (Acer negundo): a bunch of thirty keys of 4 cm in pairs, tier under tier on two thin stalks from one bud, 17 cm
  long; two skins for one shape, side by side in one picture: June's, a pale, yellowish green, and autumn's, straw to brown.

A cluster is built as bake units (one key, one acorn, a stalk...), each high and low baked in its own slot along X so
no ray reaches a neighbour; copies of the baked units are then placed into the cluster, sharing their texels.
"""
import bpy, bmesh, math, random, sys, pathlib
import numpy as np
from mathutils import Vector, Matrix

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from fruit_bake_lib import (setup, link, smooth, principled, noise, ramp, flat, lathe, tube, join, bake_and_export)

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
kind = argv[0] if argv else 'norway_maple'
SIZE = int(argv[argv.index('--size') + 1]) if '--size' in argv else 512
random.seed(23)
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'fruits'
OUT.mkdir(parents=True, exist_ok=True)
setup()


def vein_wing_material(label, blade, vein, rough, blush=None):
    """A samara wing: blade colour, lighter veins from the 'vein' vertex colour (red channel), a waxy sheen; `blush`
    tints the blade toward that colour where the layer's green channel says (the tip and free margin)."""
    m, nt, n, l, bs = principled(label)
    attr = n.new('ShaderNodeVertexColor'); attr.layer_name = 'vein'
    sep = n.new('ShaderNodeSeparateColor'); l.new(attr.outputs['Color'], sep.inputs['Color'])
    nz = noise(n, 22.0, 3.0, 0.5)
    tone = ramp(n, l, nz.outputs['Fac'], [(0.3, tuple(c * 0.85 for c in blade)), (0.7, blade)])
    if blush:
        bm_ = n.new('ShaderNodeMix'); bm_.data_type = 'RGBA'
        l.new(sep.outputs['Green'], bm_.inputs['Factor']); l.new(tone.outputs['Color'], bm_.inputs['A'])
        bm_.inputs['B'].default_value = (*blush, 1)
        tone = bm_
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    l.new(sep.outputs['Red'], mix.inputs['Factor']); l.new(tone.outputs['Color' if not blush else 'Result'], mix.inputs['A'])
    mix.inputs['B'].default_value = (*vein, 1)
    l.new(mix.outputs['Result'], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = rough
    return m


def samara_wing(L, W, high, uv_rect, droop=0.004, curl=0.0018, rows=None, blush=False):
    """One samara wing along +X from x=0 (the nutlet's edge), in the XZ plane (+Z up), the upper margin a straight
    thickened rib and the lower margin the broad rounded blade. high: a dense displaced grid carrying the veins (and a
    'vein' vertex colour: red = veins, green = the blush mask when `blush`); low: a strip of quads on the same outline,
    one per step of `rows` (6 by default)."""
    def edges(t):
        # the rib (upper margin) runs straight, then bends down into the rounded tip
        up = 0.0026 * (math.sqrt(max(0.0, 1 - ((t - 0.78) / 0.22) ** 2)) if t > 0.78 else 1.0)
        # the blade (lower margin) widens from the nutlet to its broadest at 60 %, then rounds off into the tip
        if t <= 0.6:
            lo = W * (0.28 + 0.72 * math.sin(0.5 * math.pi * t / 0.6))
        else:
            lo = W * math.sqrt(max(0.0, 1 - ((t - 0.6) / 0.4) ** 2))
        return up, lo
    def centre(t):
        return Vector((L * t, curl * math.sin(math.pi * t) * t, -droop * t * t))
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new()
    u0, v0, u1, v1 = uv_rect
    if high:
        nt, ns = 90, 30
        col = bm.loops.layers.color.new('vein')
        K = 11
        grid, vval = [], []
        for i in range(nt + 1):
            t = i / nt
            up, lo = edges(t)
            row, vrow = [], []
            for j in range(ns + 1):
                s = j / ns                                         # 0 on the rib, 1 on the lower margin
                c = centre(t)
                z = c.z + up - (up + lo) * s
                # veins fan from the nutlet end of the rib across the blade, curving toward the lower margin
                phi = math.atan2((up + lo) * s, L * max(t, 1e-3))
                vein = 0.0
                for k in range(K):
                    pk = 0.06 + 1.25 * (k + 0.5) / K * (0.35 + 0.65 * t)
                    vein = max(vein, math.exp(-((phi - pk) / 0.018) ** 2))
                rib = math.exp(-(s / 0.06) ** 2)
                d = 0.00009 * vein + 0.00030 * rib + 0.00004 * math.sin(40 * t + 6 * s)
                row.append(bm.verts.new((c.x, c.y + d, z)))
                vrow.append(max(vein * 0.8, rib))
            grid.append(row); vval.append(vrow)
        for i in range(nt):
            for j in range(ns):
                f = bm.faces.new([grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]])
                for lp, (a, b) in zip(f.loops, [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]):
                    lp[uvl].uv = (u0 + (u1 - u0) * a / nt, v1 - (v1 - v0) * b / ns)
                    v = vval[a][b]
                    if blush:  # flushed toward the tip and the free margin, the rib and the nutlet end stay green
                        tt, ss = a / nt, b / ns
                        g = max(0.0, min(1.0, (tt - 0.15) / 0.6)) * (0.35 + 0.65 * ss)
                        lp[col] = (v, g, 0.0, 1.0)
                    else:
                        lp[col] = (v, v, v, 1.0)
    else:
        ts = rows or [0.0, 0.2, 0.42, 0.6, 0.76, 0.9, 1.0]
        rows = []
        for t in ts:
            up, lo = edges(t)
            c = centre(t)
            rows.append((bm.verts.new((c.x, c.y, c.z + up)), bm.verts.new((c.x, c.y, c.z - lo)), t))
        for (a0, b0, ta), (a1, b1, tb) in zip(rows, rows[1:]):
            f = bm.faces.new([a0, a1, b1, b0])
            for lp, uv in zip(f.loops, [(ta, 0), (tb, 0), (tb, 1), (ta, 1)]):
                lp[uvl].uv = (u0 + (u1 - u0) * uv[0], v1 - (v1 - v0) * uv[1])
    o = link('wing ' + ('high' if high else 'low'), bm)
    smooth(o)
    return o


def ellipsoid(name, rx, ry, rz, seg, rings, uv_rect, along_x=True):
    """A flattened ellipsoid (a nutlet) lying along X: a lathe round X with lat-long UVs."""
    prof = [(math.sin(math.pi * k / rings), -math.cos(math.pi * k / rings)) for k in range(rings + 1)]
    o = lathe(name, [(r, z) for r, z in prof], seg, uv_rect)
    for v in o.data.vertices:  # unit lathe round Z -> ellipsoid along X (Z of the lathe = X of the nutlet)
        x, y, z = v.co
        v.co = Vector((z * rx, y * ry, x * rz))
    o.data.update()
    return o


# ---- generic parts for the units of a fruit cluster ------------------------------------------------------------------
# A kind is built as one or more bake UNITS (one acorn, one key, one samara pair, a stalk...), each high and low pair
# baked in its own slot along X so no ray reaches a neighbour; copies of a baked unit are then placed into the final
# cluster (make_assemble), all sharing the unit's texels.
UNIT_GAP = 0.3


def apply(objs):
    for p in objs:
        bpy.ops.object.select_all(action='DESELECT'); p.select_set(True); bpy.context.view_layer.objects.active = p
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def slot(objs, k):
    """Move a unit's objects (built about the origin) to bake slot k."""
    for o in objs:
        o.location.x += k * UNIT_GAP
    apply(objs)
    return objs


def make_assemble(placements):
    """An assemble(low) for bake_and_export: copies unit k's baked faces (found by their slot along X) through each
    (k, Matrix) placement into the final mesh."""
    def assemble(baked):
        me = baked.data
        bm = bmesh.new(); bm.from_mesh(me)
        uvl_src = bm.loops.layers.uv.active
        units = {}
        for f in bm.faces:
            units.setdefault(int(round(f.calc_center_median().x / UNIT_GAP)), []).append(f)
        out = bmesh.new(); uvl = out.loops.layers.uv.new()
        for k, M in placements:
            T = M @ Matrix.Translation((-k * UNIT_GAP, 0, 0))
            vm = {}
            for f in units.get(k, []):
                vs = []
                for v in f.verts:
                    if v not in vm:
                        vm[v] = out.verts.new(T @ v.co)
                    vs.append(vm[v])
                nf = out.faces.new(vs)
                for a, b in zip(nf.loops, f.loops):
                    a[uvl].uv = b[uvl_src].uv
                nf.smooth = f.smooth
        out.to_mesh(me); out.free(); bm.free(); me.update()
        return baked
    return assemble


def to_srgb(c):
    """A linear colour as the sRGB values a byte colour layer stores (Cycles reads them back as linear)."""
    return tuple((1.055 * x ** (1 / 2.4) - 0.055) if x > 0.0031308 else 12.92 * x for x in c)


def object_space(n, l, tex):
    """Drive a texture node by object coordinates (metres), so its scale is per metre and never stretched by the
    joined high's bounding box (the generated coordinates would be: the bake units sit far apart along X)."""
    tc = n.new('ShaderNodeTexCoord')
    l.new(tc.outputs['Object'], tex.inputs['Vector'])
    return tex


def flat_m(label, dark, light, rough, scale=300.0):
    """A plain surface (stalks): two colours mixed by noise of `scale` per metre."""
    m, nt, n, l, bs = principled(label)
    nz = object_space(n, l, noise(n, scale, 4.0, 0.55))
    r = ramp(n, l, nz.outputs['Fac'], [(0.3, dark), (0.7, light)])
    l.new(r.outputs['Color'], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = rough
    return m


def vcol_material(label, rough, layer='col', var=0.12, scale=500.0):
    """Base colour from a vertex colour layer, varied a little by noise of `scale` per metre; one roughness."""
    m, nt, n, l, bs = principled(label)
    attr = n.new('ShaderNodeVertexColor'); attr.layer_name = layer
    nz = object_space(n, l, noise(n, scale, 4.0, 0.55))
    rng = n.new('ShaderNodeMapRange'); l.new(nz.outputs['Fac'], rng.inputs['Value'])
    rng.inputs['To Min'].default_value = 1 - var; rng.inputs['To Max'].default_value = 1 + var
    comb = n.new('ShaderNodeCombineColor')
    for ch in ('Red', 'Green', 'Blue'):
        l.new(rng.outputs['Result'], comb.inputs[ch])
    mul = n.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'
    mul.inputs['Factor'].default_value = 1.0
    l.new(attr.outputs['Color'], mul.inputs['A']); l.new(comb.outputs['Color'], mul.inputs['B'])
    l.new(mul.outputs['Result'], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = rough
    return m


def dotted_material(label, base, dots, dot_scale, dot_size, rough):
    """A smooth skin speckled with small pale dots (lenticels): Voronoi distance (cells of 1/dot_scale m) under a
    threshold."""
    m, nt, n, l, bs = principled(label)
    vor = object_space(n, l, n.new('ShaderNodeTexVoronoi')); vor.inputs['Scale'].default_value = dot_scale
    dot = ramp(n, l, vor.outputs['Distance'], [(dot_size * 0.6, (1, 1, 1)), (dot_size, (0, 0, 0))])
    nz = object_space(n, l, noise(n, 160.0, 3.0, 0.5))
    tone = ramp(n, l, nz.outputs['Fac'], [(0.3, tuple(c * 0.85 for c in base)), (0.7, base)])
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    l.new(dot.outputs['Color'], mix.inputs['Factor']); l.new(tone.outputs['Color'], mix.inputs['A'])
    mix.inputs['B'].default_value = (*dots, 1)
    l.new(mix.outputs['Result'], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = rough
    return m


def blob(name, rx, ry, rz, seg, rings, high, uv_rect=None, disp=None, color=None, pinch=0.0):
    """An ellipsoid about the origin, long axis on Z. high: a dense UV sphere, displaced along its normal by disp(n) and
    painted by color(n) into the 'col' vertex colour; low: the authored lat-long lathe of seg x rings. pinch > 0 draws
    the bottom pole out into a point (an acorn's or a walnut's apex)."""
    def shape(nz_):
        return 1.0 + pinch * max(0.0, -nz_) ** 6
    if high:
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
        col = bm.loops.layers.color.new('col') if color else None
        for v in bm.verts:
            nrm = v.co.normalized()
            p = Vector((nrm.x * rx, nrm.y * ry, nrm.z * rz * shape(nrm.z)))
            if disp:
                p += nrm * disp(nrm)
            v.co = p
        if color:
            for f in bm.faces:
                for lp in f.loops:
                    lp[col] = (*to_srgb(color(lp.vert.co.normalized())), 1.0)
        o = link(name, bm); smooth(o)
        return o
    prof = [(math.sin(math.pi * k / rings), -math.cos(math.pi * k / rings)) for k in range(rings + 1)]
    o = lathe(name, prof, seg, uv_rect)
    for v in o.data.vertices:
        z = v.co.z
        v.co = Vector((v.co.x * rx, v.co.y * ry, z * rz * shape(z)))
    o.data.update()
    return o


def strap(name, L, half, high, uv_rect, bend=0.0, twist=0.0, relief=None, color=None, ts=None, nt=60, ns=16):
    """A blade hanging down -Z from z=0 for length L: a bract or a key's wing. half(t) -> (left, right) half-widths
    along X at t in [0, 1]; the blade bows out of its plane by `bend` and twists by `twist` radians tip to base.
    high: a dense grid lifted along the blade normal by relief(t, s) and painted by color(t, s) (s 0..1 across);
    low: one quad per step of `ts` across the full width."""
    def point(t, s):
        a, b = half(t)
        x = -a + (a + b) * s
        y = bend * math.sin(math.pi * t) * 0.5
        ang = twist * t
        return Vector((x * math.cos(ang), y + x * math.sin(ang), -L * t))
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new()
    u0, v0, u1, v1 = uv_rect
    if high:
        col = bm.loops.layers.color.new('col') if color else None
        grid = []
        for i in range(nt + 1):
            t = i / nt
            row = []
            for j in range(ns + 1):
                s = j / ns
                p = point(t, s)
                if relief:
                    p.y += relief(t, s)
                row.append(bm.verts.new(p))
            grid.append(row)
        for i in range(nt):
            for j in range(ns):
                f = bm.faces.new([grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]])
                for lp, (a, b) in zip(f.loops, [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]):
                    lp[uvl].uv = (u0 + (u1 - u0) * b / ns, v1 - (v1 - v0) * a / nt)
                    if col:
                        lp[col] = (*to_srgb(color(a / nt, b / ns)), 1.0)
    else:
        ts = ts or [0, 0.25, 0.5, 0.75, 1.0]
        rows = [(bm.verts.new(point(t, 0)), bm.verts.new(point(t, 1)), t) for t in ts]
        for (a0, b0, ta), (a1, b1, tb) in zip(rows, rows[1:]):
            f = bm.faces.new([a0, b0, b1, a1])
            for lp, uv in zip(f.loops, [(0, ta), (1, ta), (1, tb), (0, tb)]):
                lp[uvl].uv = (u0 + (u1 - u0) * uv[0], v1 - (v1 - v0) * uv[1])
    o = link(name, bm); smooth(o)
    return o


def fib_dirs(n, zmin=-1.0, zmax=1.0):
    """n directions spread evenly over the band of the unit sphere with zmin <= z <= zmax (a Fibonacci spiral)."""
    out = []
    ga = math.pi * (3 - math.sqrt(5))
    for i in range(n):
        z = zmax - (zmax - zmin) * (i + 0.5) / n
        r = math.sqrt(max(0.0, 1 - z * z))
        out.append(Vector((r * math.cos(ga * i), r * math.sin(ga * i), z)))
    return out


def cone(name, base, tip, r, sides, uv_rect, colors=None):
    """A spine: a cone from a ring of `sides` round `base` to a point at `tip` (`sides` triangles, no cap). colors:
    (base, tip) linear colours painted into the 'col' layer."""
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new()
    col = bm.loops.layers.color.new('col') if colors else None
    base, tip = Vector(base), Vector(tip)
    ax = (tip - base).normalized()
    a = Vector((1, 0, 0)) if abs(ax.x) < 0.9 else Vector((0, 1, 0))
    b1 = ax.cross(a).normalized(); b2 = ax.cross(b1).normalized()
    ring = [bm.verts.new(base + (b1 * math.cos(2 * math.pi * j / sides) + b2 * math.sin(2 * math.pi * j / sides)) * r)
            for j in range(sides)]
    apex = bm.verts.new(tip)
    u0, v0, u1, v1 = uv_rect
    for j in range(sides):
        f = bm.faces.new([ring[j], ring[(j + 1) % sides], apex])
        ua, ub = u0 + (u1 - u0) * j / sides, u0 + (u1 - u0) * (j + 1) / sides
        for lp, uv, w in zip(f.loops, [(ua, v0), (ub, v0), ((ua + ub) / 2, v1)], (0.0, 0.0, 1.0)):
            lp[uvl].uv = uv
            if col:
                lp[col] = (*to_srgb(tuple(colors[0][i] * (1 - w) + colors[1][i] * w for i in range(3))), 1.0)
    o = link(name, bm); smooth(o)
    return o


def stalk_pts(length, sway=0.004, n=4, start=(0, 0, 0), dirn=(0, 0, -1)):
    """A gently swaying stalk of `length` from `start` along `dirn` (n points)."""
    d = Vector(dirn).normalized(); s = Vector(start)
    side = Vector((1, 0, 0)) if abs(d.x) < 0.9 else Vector((0, 1, 0))
    side = (side - d * side.dot(d)).normalized()
    return [tuple(s + d * length * (i / (n - 1)) + side * sway * math.sin(math.pi * i / (n - 1))) for i in range(n)]


if kind == 'norway_maple':
    NAME = 'norway_maple_samaras'
    L, W = 0.040, 0.0130                  # wing length and depth (m)
    NX, NY, NZ = 0.0046, 0.0016, 0.0034   # the nutlet's half-sizes: flat and small, as in Acer platanoides
    wing_mat = vein_wing_material('samara wing', (0.30, 0.42, 0.075), (0.46, 0.55, 0.16), 0.55)
    nut_mat = flat('nutlet', (0.13, 0.22, 0.035), (0.24, 0.34, 0.07), 0.6)
    stalk_mat = flat('pedicel', (0.10, 0.16, 0.03), (0.24, 0.26, 0.07), 0.75)
    WING_UV, NUT_UV, PED_UV, STEM_UV = (0.0, 0.34, 0.66, 1.0), (0.68, 0.56, 1.0, 1.0), (0.68, 0.30, 1.0, 0.52), (0.0, 0.0, 1.0, 0.28)

    def pair(high):
        """One samara pair round the origin: nutlets side by side at +-NX, wings out along +-X, the pedicel rising
        from the pair's centre to (0, 0, PED)."""
        parts = []
        for side in (1, -1):
            w = samara_wing(L, W, high, WING_UV)
            w.location = (side * NX * 1.7, 0, 0)
            w.rotation_euler = (0, 0, 0 if side > 0 else math.pi)   # rotated, never mirrored: tangents stay consistent
            if high: w.data.materials.append(wing_mat)
            parts.append(w)
            nut = ellipsoid('nutlet', NX, NY, NZ, 24 if high else 6, 16 if high else 4, NUT_UV)
            nut.location = (side * NX * 0.95, 0, 0)
            if high: nut.data.materials.append(nut_mat)
            parts.append(nut)
        ped = tube('pedicel ' + ('high' if high else 'low'), [(0, 0, NZ * 0.6), (0.001, 0, 0.012), (0.0015, 0.0005, 0.022)],
                   [0.0006, 0.00045, 0.0004], 12 if high else 4, PED_UV)
        if high: ped.data.materials.append(stalk_mat)
        parts.append(ped)
        for p in parts:
            bpy.ops.object.select_all(action='DESELECT'); p.select_set(True); bpy.context.view_layer.objects.active = p
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        return join(parts, 'pair ' + ('high' if high else 'low'))

    hp, lp = pair(True), pair(False)
    # the common stalk (peduncle), baked out of the pair's way and moved into place afterwards
    stem_pts = [(0.2, 0, -0.03), (0.2005, 0.0005, -0.015), (0.2, 0, 0)]
    sh = tube('stem high', stem_pts, [0.0008, 0.0007, 0.0006], 12, STEM_UV); sh.data.materials.append(stalk_mat)
    sl = tube('stem low', stem_pts, [0.0008, 0.0007, 0.0006], 4, STEM_UV)
    high = join([hp, sh], NAME + '_high')
    low_parts = [lp, sl]
    low = join(low_parts, NAME)
    print(f'[fruit] {NAME}: one pair + stalk, low {sum(len(p.vertices) - 2 for p in low.data.polygons)} triangles')
    EXTRUDE, RAY = 0.0006, 0.0016

    def assemble(baked):
        """Three copies of the baked pair on their pedicels from the stalk's end; the stalk's top is the origin."""
        me = baked.data
        bm = bmesh.new(); bm.from_mesh(me)
        stem = [f for f in bm.faces if f.calc_center_median().x > 0.1]
        pairf = [f for f in bm.faces if f.calc_center_median().x <= 0.1]
        out = bmesh.new()
        uvl_src = bm.loops.layers.uv.active
        uvl = out.loops.layers.uv.new()
        def copy(faces, M):
            vm = {}
            for f in faces:
                vs = []
                for v in f.verts:
                    if v not in vm: vm[v] = out.verts.new(M @ v.co)
                    vs.append(vm[v])
                nf = out.faces.new(vs)
                for a, b in zip(nf.loops, f.loops): a[uvl].uv = b[uvl_src].uv
                nf.smooth = True
        copy(stem, Matrix.Translation((-0.2, 0, 0)))
        rnd = random.Random(5)
        end = Vector((0, 0, -0.03))
        for k in range(3):
            yaw = k * 2 * math.pi / 3 + rnd.uniform(-0.3, 0.3)
            lean = math.radians(rnd.uniform(22, 34))
            # the pedicel top (0, 0, 0.022) of the pair goes to the stalk's end; the pair hangs outward and down
            M = (Matrix.Translation(end) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(lean, 4, 'Y')
                 @ Matrix.Rotation(rnd.uniform(-0.25, 0.25), 4, 'Z') @ Matrix.Translation((-0.0015, -0.0005, -0.022)))
            copy(pairf, M)
        out.to_mesh(me); out.free(); bm.free()
        me.update()
        return baked

elif kind == 'sycamore_maple':
    # Acer pseudoplatanus: pairs of keys whose wings hang in a V (about 70 degrees), the nutlets GLOBULAR, the wings
    # flushed pink-red toward their tips in summer; five pairs hang along a drooping raceme 10 cm long.
    NAME = 'sycamore_maple_samaras'
    L, W = 0.032, 0.0110
    NX, NY, NZ = 0.0040, 0.0036, 0.0038
    wing_mat = vein_wing_material('samara wing', (0.20, 0.30, 0.055), (0.34, 0.40, 0.12), 0.55, blush=(0.42, 0.11, 0.07))
    nut_mat = flat_m('nutlet', (0.10, 0.17, 0.035), (0.20, 0.27, 0.07), 0.6, 900.0)
    stalk_mat = flat_m('stalk', (0.10, 0.14, 0.03), (0.24, 0.20, 0.06), 0.75)
    WING_UV, NUT_UV, PED_UV, AXIS_UV = (0.0, 0.34, 0.66, 1.0), (0.68, 0.56, 1.0, 1.0), (0.68, 0.30, 1.0, 0.52), (0.0, 0.0, 1.0, 0.28)
    DOWN = math.radians(55)   # each wing leaves the nutlets this far below horizontal: a 70-degree V

    def vpair(high):
        parts = []
        for side in (1, -1):
            w = samara_wing(L, W, high, WING_UV, droop=0.002, curl=0.0016, rows=[0.0, 0.25, 0.5, 0.72, 0.9, 1.0], blush=True)
            w.rotation_euler = (0, DOWN, 0 if side > 0 else math.pi)
            w.location = (side * NX * 1.3, 0, -NX * 0.5)
            if high: w.data.materials.append(wing_mat)
            parts.append(w)
            nut = blob('nutlet', NX, NY, NZ, 32 if high else 6, 20 if high else 3, high, NUT_UV)
            nut.rotation_euler = (0, math.pi / 2, 0)
            nut.location = (side * NX * 0.95, 0, 0)
            if high: nut.data.materials.append(nut_mat)
            parts.append(nut)
        ped = tube('pedicel', stalk_pts(0.016, 0.001, 3, start=(0, 0, NZ * 0.6), dirn=(0, 0, 1)), [0.0006, 0.0005, 0.00045],
                   12 if high else 3, PED_UV)
        if high: ped.data.materials.append(stalk_mat)
        parts.append(ped)
        apply(parts)
        return parts

    axis_p = stalk_pts(0.10, 0.010, 5)
    AXIS_R = [0.0009, 0.0008, 0.0007, 0.0006, 0.0006]
    hi = slot(vpair(True), 0) + slot([tube('axis', axis_p, AXIS_R, 12, AXIS_UV)], 1)
    hi[-1].data.materials.append(stalk_mat)
    lo = slot(vpair(False), 0) + slot([tube('axis', axis_p, AXIS_R, 3, AXIS_UV)], 1)
    high, low = join(hi, NAME + '_high'), join(lo, NAME)
    EXTRUDE, RAY = 0.0018, 0.004   # the coarse nutlet lows sit up to 1.2 mm inside their highs
    places = [(1, Matrix())]
    rnd = random.Random(7)
    for i, t in enumerate([0.3, 0.48, 0.66, 0.84, 1.0]):
        k = t * (len(axis_p) - 1); a = int(min(k, len(axis_p) - 2)); f = k - a
        p = Vector(axis_p[a]).lerp(Vector(axis_p[a + 1]), f)
        yaw = (i % 2) * math.pi + rnd.uniform(-0.6, 0.6)
        places.append((0, Matrix.Translation(p) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(math.radians(rnd.uniform(15, 30)), 4, 'Y')
                       @ Matrix.Translation((0, 0, -0.016 - NZ * 0.6))))
    assemble = make_assemble(places)

elif kind in ('small_leaved_lime', 'common_lime'):
    # Tilia: a pale, strap-shaped bract fused to the peduncle along its upper half; below it the peduncle forks into a
    # cyme of small round nutlets. T. cordata: smaller bract, 6 small smooth felted nutlets; T. x europaea: a longer
    # bract, 4 larger nutlets with faint ribs.
    big = kind == 'common_lime'
    NAME = ('common_lime' if big else 'small_leaved_lime') + '_bracts'
    BL, BW = (0.078, 0.0095) if big else (0.064, 0.0080)
    NR, NN = (0.0042, 4) if big else (0.0031, 6)
    BRACT_UV, NUT_UV, PED_UV, STEM_UV = (0.0, 0.30, 0.42, 1.0), (0.46, 0.56, 1.0, 1.0), (0.46, 0.30, 1.0, 0.52), (0.0, 0.0, 1.0, 0.27)

    def bract_half(t):
        w = BW * (0.35 + 0.65 * math.sin(math.pi * min(1.0, 0.08 + t * 0.95)) ** 0.6)
        return w, w
    def bract_relief(t, s):  # midrib and net veins
        mid = math.exp(-((s - 0.5) / 0.03) ** 2)
        net = 0.5 + 0.5 * math.sin(48 * t + 20 * abs(s - 0.5))
        return 0.00018 * mid + 0.00004 * net
    def bract_color(t, s):
        mid = math.exp(-((s - 0.5) / 0.05) ** 2)
        base = (0.24, 0.29, 0.08)   # pale yellow-green, well above the leaves
        return tuple(c * (1 - 0.25 * mid) for c in base)
    bract_mat = vcol_material('bract', 0.62)
    nut_col = (0.10, 0.12, 0.05)    # grey-green, felted
    def nut_disp(n):
        return 0.00012 * math.cos(5 * math.atan2(n.y, n.x)) * (1 - abs(n.z)) if big else 0.00003 * math.sin(23 * n.x + 17 * n.y)
    nut_mat = vcol_material('nutlet', 0.85, var=0.18)
    stalk_mat = flat_m('stalk', (0.10, 0.12, 0.035), (0.20, 0.20, 0.07), 0.78)

    def unit_bract(high):
        b = strap('bract', BL, bract_half, high, BRACT_UV, bend=0.006, twist=0.25,
                  relief=bract_relief if high else None, color=bract_color if high else None, ts=[0, 0.2, 0.4, 0.6, 0.8, 1.0])
        if high: b.data.materials.append(bract_mat)
        return [b]

    def unit_nut(high):
        nb = blob('nutlet', NR, NR, NR * 1.05, 32 if high else 5, 20 if high else 3, high, NUT_UV, disp=nut_disp if high else None,
                  color=(lambda n: nut_col) if high else None)
        if high: nb.data.materials.append(nut_mat)
        ped = tube('pedicel', stalk_pts(0.011, 0.0008, 3, start=(0, 0, NR * 0.9), dirn=(0, 0, 1)), [0.0005, 0.0004, 0.00035],
                   10 if high else 3, PED_UV)
        if high: ped.data.materials.append(stalk_mat)
        apply([nb, ped])
        return [nb, ped]

    # the peduncle runs fused along the bract's midrib for nearly half its length, then leaves it and hangs free,
    # forking into the cyme of nutlets
    FUSE = BL * 0.45
    stem_p = [(0, 0.0009, 0), (0, 0.0010, -FUSE * 0.5), (0, 0.0012, -FUSE), (0.001, 0.009, -FUSE - 0.012), (0.002, 0.018, -FUSE - 0.026)]
    def unit_stem(high):
        s = tube('peduncle', stem_p, [0.0009, 0.0008, 0.0008, 0.0007, 0.0007], 10 if high else 3, STEM_UV)
        if high: s.data.materials.append(stalk_mat)
        return [s]

    hi = slot(unit_bract(True), 0) + slot(unit_nut(True), 1) + slot(unit_stem(True), 2)
    lo = slot(unit_bract(False), 0) + slot(unit_nut(False), 1) + slot(unit_stem(False), 2)
    high, low = join(hi, NAME + '_high'), join(lo, NAME)
    EXTRUDE, RAY = 0.0018, 0.004   # the coarse nutlet lows sit up to 1.3 mm inside their highs
    fork = Vector(stem_p[-1])
    places = [(0, Matrix.Translation((0, 0, -0.002))), (2, Matrix())]
    rnd = random.Random(11)
    for i in range(NN):
        yaw = i * 2 * math.pi / NN + rnd.uniform(-0.3, 0.3)
        places.append((1, Matrix.Translation(fork) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(math.radians(rnd.uniform(25, 45)), 4, 'Y')
                       @ Matrix.Translation((0, 0, -0.011 - NR * 0.9))))
    assemble = make_assemble(places)

elif kind == 'english_oak':
    # Quercus robur, the pedunculate oak: acorns one to three together at the end of a LONG peduncle (5 cm here, 3-8 cm
    # in life), each a smooth, faintly striped nut about 2 cm long, a third of it sunk in a shallow cup of small,
    # tightly pressed scales. Green in summer, browning toward the tip as they ripen.
    NAME = 'english_oak_acorns'
    R, H = 0.0062, 0.0105                       # the nut's radius and half-length: 2.1 x 1.25 cm
    NUT_UV, CUP_UV, STEM_UV, PED_UV = (0.0, 0.32, 0.62, 1.0), (0.64, 0.50, 1.0, 1.0), (0.64, 0.30, 1.0, 0.48), (0.0, 0.0, 1.0, 0.28)
    def nut_color(n):
        stripe = 0.5 + 0.5 * math.sin(14 * math.atan2(n.y, n.x) + 3 * n.z)
        g, b = (0.10, 0.15, 0.03), (0.15, 0.10, 0.03)
        f = 0.2 * stripe + 0.45 * max(0.0, -n.z) ** 2
        return tuple(g[i] * (1 - f) + b[i] * f for i in range(3))
    nut_mat = vcol_material('acorn', 0.3, var=0.06)
    cup_mat = vcol_material('cup', 0.85, var=0.15, scale=900.0)
    stalk_mat = flat_m('peduncle', (0.08, 0.08, 0.035), (0.16, 0.14, 0.07), 0.8)
    CUP_RIM, CUP_TOP = H * 0.32, H * 1.0        # the cup covers the nut's top third

    def nut_r(z):
        return R * math.sqrt(max(0.0, 1 - (z / H) ** 2))

    def scale_at(co):
        """About ten staggered rows of small scales down the cup (rows by the angle from its top), 28 round the rim."""
        theta = math.atan2(math.hypot(co.x, co.y), co.z)
        row = theta * 60.0
        stag = (math.floor(row / (2 * math.pi)) % 2) * math.pi
        return (0.5 + 0.5 * math.cos(row)) * (0.5 + 0.5 * math.cos(28 * math.atan2(co.y, co.x) + stag))

    def cup(high):
        """The cupule: a shallow bowl over the nut's top third, open below, where a lip turns in to meet the nut."""
        n = 64 if high else 3
        rings = [(nut_r(CUP_RIM) + 0.0001, CUP_RIM - 0.0002)]
        for k in range(n + 1):
            u = k / n                                    # 0 at the rim, 1 at the top
            z = CUP_RIM + (CUP_TOP - CUP_RIM) * u
            rings.append((nut_r(min(z, H * 0.985)) * 1.08 + 0.0007 * (1 - 0.6 * u), z))
        rings.append((0.0, CUP_TOP + 0.0009))
        o = lathe('cup', rings, 160 if high else 7, CUP_UV, closed_bottom=False)
        if high:
            bm = bmesh.new(); bm.from_mesh(o.data)
            col = bm.loops.layers.color.new('col')
            for v in bm.verts:
                if math.hypot(v.co.x, v.co.y) > 1e-6 and v.co.z > CUP_RIM:
                    s = scale_at(v.co)
                    v.co.x *= 1 + 0.07 * s; v.co.y *= 1 + 0.07 * s
            for f in bm.faces:
                for lp in f.loops:
                    s = scale_at(lp.vert.co)
                    lp[col] = (*to_srgb((0.07 + 0.05 * s, 0.06 + 0.04 * s, 0.035 + 0.02 * s)), 1.0)
            bm.to_mesh(o.data); bm.free(); o.data.update()
            o.data.materials.append(cup_mat)
        return o

    def unit_acorn(high):
        nut = blob('nut', R, R, H, 64 if high else 7, 48 if high else 5, high, NUT_UV, color=nut_color if high else None, pinch=0.08)
        if high: nut.data.materials.append(nut_mat)
        c = cup(high)
        st = tube('stem', stalk_pts(0.005, 0.0004, 3, start=(0, 0, CUP_TOP), dirn=(0, 0, 1)), [0.0012, 0.001, 0.0009],
                  10 if high else 4, STEM_UV)
        if high: st.data.materials.append(stalk_mat)
        return [nut, c, st]

    ped_p = stalk_pts(0.05, 0.004, 5)
    def unit_ped(high):
        p = tube('peduncle', ped_p, [0.0013, 0.0011, 0.001, 0.0009, 0.0009], 10 if high else 4, PED_UV)
        if high: p.data.materials.append(stalk_mat)
        return [p]

    hi = slot(unit_acorn(True), 0) + slot(unit_ped(True), 1)
    lo = slot(unit_acorn(False), 0) + slot(unit_ped(False), 1)
    high, low = join(hi, NAME + '_high'), join(lo, NAME)
    EXTRUDE, RAY = 0.0012, 0.0028
    end = Vector(ped_p[-1])
    top = CUP_TOP + 0.005
    places = [(1, Matrix())]
    for yaw, tilt in ((0.4, 30), (0.4 + math.pi, 26)):
        places.append((0, Matrix.Translation(end) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(math.radians(tilt), 4, 'Y')
                       @ Matrix.Translation((0, 0, -top))))
    assemble = make_assemble(places)

elif kind == 'horse_chestnut':
    # Aesculus hippocastanum: the conker's husk, a leathery green ball 5-6 cm across set with short, stout, scattered
    # spines and three faint seams where it will split, on a stout stalk; one or two hang from what is left of the
    # flower candle, its axis bowed down by their weight.
    NAME = 'horse_chestnut_husks'
    R = 0.026
    HUSK_UV, SPINE_UV, STALK_UV, AXIS_UV = (0.0, 0.34, 0.64, 1.0), (0.66, 0.70, 1.0, 1.0), (0.66, 0.36, 1.0, 0.66), (0.0, 0.0, 1.0, 0.32)
    rnd = random.Random(3)
    spine_dirs = fib_dirs(44, -0.97, 0.78)      # none under the stalk
    spine_len = [rnd.uniform(0.0025, 0.0062) for _ in spine_dirs]
    low_spines = set(sorted(range(len(spine_dirs)), key=lambda i: -spine_len[i])[:12])
    def husk_disp(n):
        a = math.atan2(n.y, n.x)
        seam = -0.0005 * math.exp(-(math.sin(1.5 * a) / 0.05) ** 2) * (1 - abs(n.z))   # three meridians, 120 deg apart
        wart = 0.00012 * math.sin(97 * n.x + 1.3) * math.sin(89 * n.y + 0.7) * math.sin(83 * n.z + 2.1)
        return seam + wart
    def husk_color(n):
        seam = math.exp(-(math.sin(1.5 * math.atan2(n.y, n.x)) / 0.06) ** 2) * (1 - abs(n.z))
        return tuple(c * (1 - 0.25 * seam) for c in (0.11, 0.19, 0.035))
    husk_mat = vcol_material('husk', 0.5, var=0.15, scale=700.0)
    spine_mat = vcol_material('spine', 0.55, var=0.08, scale=900.0)
    stalk_mat = flat_m('stalk', (0.09, 0.12, 0.03), (0.18, 0.18, 0.06), 0.75)

    def unit_husk(high):
        h = blob('husk', R, R, R * 0.97, 160 if high else 10, 120 if high else 7, high, HUSK_UV,
                 disp=husk_disp if high else None, color=husk_color if high else None)
        if high: h.data.materials.append(husk_mat)
        parts = [h]
        for i, d in enumerate(spine_dirs):
            if not high and i not in low_spines:
                continue
            surf = Vector((d.x * R, d.y * R, d.z * R * 0.97))
            base = surf - d * (0.0006 if high else 0.0016)   # the low's spines sink below its chords
            s = cone('spine', base, surf + d * spine_len[i], 0.0012, 10 if high else 3, SPINE_UV,
                     colors=((0.11, 0.19, 0.035), (0.20, 0.15, 0.06)) if high else None)
            if high: s.data.materials.append(spine_mat)
            parts.append(s)
        st = tube('stalk', stalk_pts(0.022, 0.0015, 3, start=(0, 0, R * 0.9), dirn=(0, 0, 1)), [0.0026, 0.0021, 0.0019],
                  12 if high else 4, STALK_UV)
        if high: st.data.materials.append(stalk_mat)
        parts.append(st)
        return parts

    axis_p = [(0, 0, 0), (0.008, 0.002, -0.022), (0.016, 0.002, -0.045), (0.02, 0.0, -0.068)]
    def unit_axis(high):
        a = tube('axis', axis_p, [0.0032, 0.003, 0.0028, 0.0026], 12 if high else 4, AXIS_UV)
        if high: a.data.materials.append(stalk_mat)
        return [a]

    hi = slot(unit_husk(True), 0) + slot(unit_axis(True), 1)
    lo = slot(unit_husk(False), 0) + slot(unit_axis(False), 1)
    high, low = join(hi, NAME + '_high'), join(lo, NAME)
    EXTRUDE, RAY = 0.008, 0.012                 # the cage clears the spines
    top = R * 0.9 + 0.022
    end, mid = Vector(axis_p[-1]), Vector(axis_p[1]).lerp(Vector(axis_p[2]), 0.5)
    places = [(1, Matrix()),
              (0, Matrix.Translation(end) @ Matrix.Rotation(0.3, 4, 'Z') @ Matrix.Rotation(math.radians(12), 4, 'Y')
               @ Matrix.Translation((0, 0, -top))),
              (0, Matrix.Translation(mid) @ Matrix.Rotation(0.3 + math.pi, 4, 'Z') @ Matrix.Rotation(math.radians(48), 4, 'Y')
               @ Matrix.Translation((0, 0, -top)))]
    assemble = make_assemble(places)

elif kind == 'london_plane':
    # Platanus x hispanica: the "buttonballs", tight spheres of achenes 2.5-3 cm across, each achene's tip a short
    # bristly point; usually two strung on a long, thin, hanging stalk, green in summer, browning through the winter.
    NAME = 'london_plane_balls'
    R = 0.0135
    BALL_UV, STALK_UV = (0.0, 0.30, 0.70, 1.0), (0.72, 0.0, 1.0, 1.0)
    ball_mat = vcol_material('achenes', 0.75, var=0.1, scale=1500.0)
    stalk_mat = flat_m('stalk', (0.08, 0.10, 0.03), (0.17, 0.16, 0.06), 0.8)

    def ball_high():
        """A dense sphere tiled by ~620 achene tips (a Fibonacci spiral): each a low dome with a point at its centre,
        grooves between them (nearest and second-nearest tip per vertex)."""
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=420, v_segments=280, radius=1.0)
        bm.verts.index_update()
        P = np.array([v.co[:] for v in bm.verts], dtype=np.float64)
        P /= np.linalg.norm(P, axis=1, keepdims=True)
        C = np.array([d[:] for d in fib_dirs(620)], dtype=np.float64)
        cell = math.sqrt(4.0 / len(C))           # an achene's angular radius
        d1, d2 = np.empty(len(P)), np.empty(len(P))
        for s in range(0, len(P), 8192):
            top2 = -np.partition(-(P[s:s + 8192] @ C.T), 1, axis=1)[:, :2]
            top2.sort(axis=1)
            d1[s:s + 8192] = np.arccos(np.clip(top2[:, 1], -1, 1))
            d2[s:s + 8192] = np.arccos(np.clip(top2[:, 0], -1, 1))
        edge = np.sqrt(np.clip((d2 - d1) / cell, 0.0, 1.0))      # 0 on a groove, 1 on an achene's face
        point = np.exp(-(d1 / (0.3 * cell)) ** 2)                # the style's point
        h = 0.00055 * edge + 0.00065 * point - 0.0003
        for v, p, hh in zip(bm.verts, P, h):
            v.co = Vector(p * (R + hh))
        groove, face, tipc = np.array((0.035, 0.04, 0.015)), np.array((0.10, 0.12, 0.035)), np.array((0.13, 0.10, 0.045))
        vc = groove[None] * (1 - edge)[:, None] + face[None] * edge[:, None]
        vc = vc * (1 - point)[:, None] + tipc[None] * point[:, None]
        col = bm.loops.layers.color.new('col')
        for f in bm.faces:
            for lp in f.loops:
                lp[col] = (*to_srgb(tuple(vc[lp.vert.index])), 1.0)
        o = link('ball high', bm); smooth(o)
        return o

    stalk_p = [(0, 0, 0), (0.003, 0.001, -0.035), (0.006, 0.001, -0.07), (0.007, 0.0, -0.105), (0.007, 0.0, -0.125)]
    def unit_ball(high):
        b = ball_high() if high else blob('ball', R, R, R, 10, 7, False, BALL_UV)
        if high: b.data.materials.append(ball_mat)
        return [b]
    def unit_stalk(high):
        s = tube('stalk', stalk_p, [0.0009, 0.0008, 0.0008, 0.0007, 0.0007], 10 if high else 3, STALK_UV)
        if high: s.data.materials.append(stalk_mat)
        return [s]

    hi = slot(unit_ball(True), 0) + slot(unit_stalk(True), 1)
    lo = slot(unit_ball(False), 0) + slot(unit_stalk(False), 1)
    high, low = join(hi, NAME + '_high'), join(lo, NAME)
    EXTRUDE, RAY = 0.002, 0.004
    places = [(1, Matrix()),
              (0, Matrix.Translation(Vector(stalk_p[2]) + Vector((0, 0, 0.004))) @ Matrix.Rotation(1.1, 4, 'Z')),
              (0, Matrix.Translation(Vector(stalk_p[-1]) + Vector((0, 0, -R * 0.85))) @ Matrix.Rotation(2.3, 4, 'Z'))]
    assemble = make_assemble(places)

elif kind == 'european_ash':
    # Fraxinus excelsior: dense hanging bunches of keys, each a narrow, flat, slightly twisted wing 3-4 cm long with the
    # seed in its lower half; green in summer, brown and papery as they hang on through the winter.
    NAME = 'european_ash_keys'
    KL = 0.036
    KEY_UV, AXIS_UV = (0.0, 0.0, 0.34, 1.0), (0.36, 0.0, 1.0, 1.0)
    def key_half(t):
        if t <= 0.72:
            w = 0.0038 * (0.36 + 0.64 * math.sin(0.5 * math.pi * t / 0.72))
        else:
            w = 0.0038 * (0.36 + 0.64 * math.sqrt(max(0.0, 1 - ((t - 0.72) / 0.28) ** 2)))
        return w, w
    def key_relief(t, s):
        seed = 0.0011 * math.exp(-((s - 0.5) / 0.2) ** 2) * math.sin(math.pi * max(0.0, min(1.0, (t - 0.02) / 0.5)))
        rib = 0.00018 * math.exp(-((s - 0.5) / 0.04) ** 2) * (1.0 if t > 0.45 else 0.3)
        return seed + rib + 0.00003 * math.sin(70 * s + 4 * t)
    def key_color(t, s):
        seedf = math.exp(-((s - 0.5) / 0.22) ** 2) * math.exp(-((t - 0.26) / 0.2) ** 2)
        wing, seedc = (0.13, 0.19, 0.035), (0.07, 0.11, 0.02)
        edge = max(0.0, abs(s - 0.5) * 2 - 0.8) * 2.5
        return tuple((wing[i] * (1 - seedf) + seedc[i] * seedf) * (1 + 0.25 * edge) for i in range(3))
    key_mat = vcol_material('key', 0.6, var=0.1, scale=900.0)
    axis_mat = flat_m('axis', (0.08, 0.10, 0.03), (0.16, 0.16, 0.06), 0.8)

    def unit_key(high):
        k = strap('key', KL, key_half, high, KEY_UV, bend=0.003, twist=0.7, relief=key_relief if high else None,
                  color=key_color if high else None, ts=[0, 0.3, 0.55, 0.78, 1.0], nt=90, ns=20)
        if high: k.data.materials.append(key_mat)
        return [k]

    axis_p = [(0, 0, 0), (0.004, 0, -0.02), (0.007, 0.001, -0.04), (0.008, 0.0, -0.06)]
    def along(pts, t):
        k = t * (len(pts) - 1); a = int(min(k, len(pts) - 2))
        return Vector(pts[a]).lerp(Vector(pts[a + 1]), k - a)
    side_pts = []
    for t, yaw, ln in [(0.3, 0.3, 0.028), (0.5, 1.9, 0.030), (0.68, 3.6, 0.026), (0.84, 5.0, 0.022)]:
        p0 = along(axis_p, t)
        d = Vector((math.sin(math.radians(52)) * math.cos(yaw), math.sin(math.radians(52)) * math.sin(yaw), -math.cos(math.radians(52))))
        side_pts.append([tuple(p0), tuple(p0 + d * ln * 0.5 + Vector((0, 0, -0.002))), tuple(p0 + d * ln + Vector((0, 0, -0.006)))])
    def unit_panicle(high):
        parts = [tube('axis', axis_p, [0.0011, 0.001, 0.0009, 0.0008], 10 if high else 3, AXIS_UV)]
        for pts in side_pts:
            parts.append(tube('branch', pts, [0.0007, 0.0006, 0.0005], 8 if high else 3, AXIS_UV))
        if high:
            for p in parts: p.data.materials.append(axis_mat)
        return parts

    hi = slot(unit_key(True), 0) + slot(unit_panicle(True), 1)
    lo = slot(unit_key(False), 0) + slot(unit_panicle(False), 1)
    high, low = join(hi, NAME + '_high'), join(lo, NAME)
    EXTRUDE, RAY = 0.0016, 0.0035
    rnd = random.Random(29)
    places = [(1, Matrix())]
    ends = [Vector(p[-1]) for p in side_pts] + [Vector(axis_p[-1])]
    for j, e in enumerate(ends):
        for q in range(4 if j == len(ends) - 1 else 3):
            places.append((0, Matrix.Translation(e) @ Matrix.Rotation(rnd.uniform(0, 2 * math.pi), 4, 'Z')
                           @ Matrix.Rotation(math.radians(rnd.uniform(8, 32)), 4, 'Y')))
    assemble = make_assemble(places)

elif kind == 'walnut':
    # Juglans regia: the green husk round the nut, a smooth, faintly pointed ball 4-5 cm long dotted with pale
    # lenticels; one to three at a shoot's tip, each on a short, stout stalk.
    NAME = 'walnut_husks'
    RX, RZ = 0.019, 0.022
    HUSK_UV, STALK_UV, SHOOT_UV = (0.0, 0.32, 0.68, 1.0), (0.70, 0.5, 1.0, 1.0), (0.0, 0.0, 1.0, 0.30)
    husk_mat = dotted_material('husk', (0.09, 0.15, 0.03), (0.26, 0.28, 0.13), 480.0, 0.15, 0.38)
    stalk_mat = flat_m('stalk', (0.08, 0.11, 0.03), (0.17, 0.17, 0.06), 0.75)
    def husk_disp(n):
        return 0.00008 * math.sin(61 * n.x + 0.4) * math.sin(57 * n.y + 1.1) * math.sin(53 * n.z + 2.3)
    PED = 0.018
    def unit_husk(high):
        h = blob('husk', RX, RX * 0.97, RZ, 128 if high else 10, 96 if high else 7, high, HUSK_UV,
                 disp=husk_disp if high else None, pinch=0.05)
        if high: h.data.materials.append(husk_mat)
        st = tube('stalk', stalk_pts(PED, 0.001, 3, start=(0, 0, RZ * 0.92), dirn=(0, 0, 1)), [0.0024, 0.002, 0.0018],
                  12 if high else 4, STALK_UV)
        if high: st.data.materials.append(stalk_mat)
        return [h, st]
    shoot_p = [(0, 0, 0), (0.006, 0, -0.012), (0.01, 0.001, -0.026)]
    def unit_shoot(high):
        s = tube('shoot', shoot_p, [0.0032, 0.003, 0.0028], 12 if high else 4, SHOOT_UV)
        if high: s.data.materials.append(stalk_mat)
        return [s]

    hi = slot(unit_husk(True), 0) + slot(unit_shoot(True), 1)
    lo = slot(unit_husk(False), 0) + slot(unit_shoot(False), 1)
    high, low = join(hi, NAME + '_high'), join(lo, NAME)
    EXTRUDE, RAY = 0.0015, 0.003
    top = RZ * 0.92 + PED
    end = Vector(shoot_p[-1])
    places = [(1, Matrix())]
    for yaw, tilt in ((0.5, 35), (0.5 + math.pi, 37)):   # two husks side by side, clear of each other
        places.append((0, Matrix.Translation(end) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(math.radians(tilt), 4, 'Y')
                       @ Matrix.Translation((0, 0, -top))))
    assemble = make_assemble(places)

elif kind == 'olive':
    # Olea europaea: small ovoid drupes about 2 cm long, smooth and waxy, in loose clusters of two to five on short
    # stalks from the leaf axils. They ripen unevenly through the autumn: a pale yellow-green, lighter than the grey-green
    # leaves, then wine-violet, then a glossy purple-black, the shades that pick a fruiting tree's olives out against its
    # foliage (a dark leaf-green drupe vanishes into it): here one unripe, one turning and one ripe.
    NAME = 'olive_drupes'
    RX, RZ = 0.0080, 0.0115
    G_UV, V_UV, B_UV = (0.0, 0.42, 0.32, 1.0), (0.34, 0.42, 0.66, 1.0), (0.68, 0.42, 1.0, 1.0)
    PED_UV, AXIS_UV = (0.0, 0.0, 0.48, 0.38), (0.50, 0.0, 1.0, 0.38)
    green_mat = dotted_material('olive unripe', (0.30, 0.37, 0.08), (0.42, 0.46, 0.2), 1400.0, 0.12, 0.3)
    violet_mat = dotted_material('olive turning', (0.16, 0.025, 0.05), (0.24, 0.11, 0.13), 1400.0, 0.12, 0.26)
    black_mat = dotted_material('olive ripe', (0.018, 0.012, 0.022), (0.05, 0.04, 0.05), 1400.0, 0.1, 0.2)
    stalk_mat = flat_m('stalk', (0.09, 0.11, 0.04), (0.17, 0.17, 0.08), 0.75)
    PED = 0.008
    def unit_olive(high, mat, uv):
        o = blob('olive', RX, RX * 0.94, RZ, 96 if high else 8, 72 if high else 6, high, uv, pinch=0.04)
        if high: o.data.materials.append(mat)
        ped = tube('pedicel', stalk_pts(PED, 0.0006, 3, start=(0, 0, RZ * 0.92), dirn=(0, 0, 1)), [0.0007, 0.0006, 0.0006],
                   10 if high else 3, PED_UV)
        if high: ped.data.materials.append(stalk_mat)
        return [o, ped]
    axis_p = [(0, 0, 0), (0.006, 0, -0.012), (0.01, 0.001, -0.024)]
    def unit_axis(high):
        a = tube('axis', axis_p, [0.0009, 0.0008, 0.0007], 10 if high else 3, AXIS_UV)
        if high: a.data.materials.append(stalk_mat)
        return [a]

    hi = (slot(unit_olive(True, green_mat, G_UV), 0) + slot(unit_olive(True, violet_mat, V_UV), 1) + slot(unit_axis(True), 2)
          + slot(unit_olive(True, black_mat, B_UV), 3))
    lo = (slot(unit_olive(False, None, G_UV), 0) + slot(unit_olive(False, None, V_UV), 1) + slot(unit_axis(False), 2)
          + slot(unit_olive(False, None, B_UV), 3))
    high, low = join(hi, NAME + '_high'), join(lo, NAME)
    EXTRUDE, RAY = 0.001, 0.0022
    top = RZ * 0.92 + PED
    def hang(p, yaw, tilt):
        return Matrix.Translation(p) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(math.radians(tilt), 4, 'Y') @ Matrix.Translation((0, 0, -top))
    places = [(2, Matrix()), (3, hang(Vector(axis_p[-1]), 0.2, 12)),
              (0, hang(Vector(axis_p[1]), 2.3, 55)), (1, hang(Vector(axis_p[1]).lerp(Vector(axis_p[2]), 0.6), 4.3, 50))]
    assemble = make_assemble(places)

elif kind == 'date_bunch':
    # Phoenix dactylifera: the bunch at the end of the orange-yellow fruit stalk. A short main axis (rachis) carries
    # some thirty thin strands (rachillae) that hang down and splay into a broom; along each, oblong dates 3-4 cm long
    # hang on short stalks under a three-lobed calyx, ripening unevenly: smooth, glossy golden ones among wrinkled
    # brown ones (as the leaf atlas's bunch card shows, so the near and far bunches match).
    # The high is that whole bunch, ~250 dates on their strands round a dark core (the shaded inside of the bunch).
    # The low is a lumpy bundle: a shell drawn round the outside of the dates (how far they reach, ring by ring and
    # side by side), the bunch baked onto it, with real geometry only where the outline needs it: the rachis and the
    # bare tops of the strands it hangs by, and a few of the outermost dates standing proud of the shell.
    UNIT_GAP = 1.0                            # the shell unit is half a metre across: a metre between bake slots
    NAME = 'date_palm_bunch'
    RX, RZ = 0.0125, 0.021                    # a date 4.2 cm long, 2.5 cm across
    PED, CAL = 0.007, 0.0042                  # its stalk's length, the calyx's radius
    GOLD, BROWN = (0.55, 0.30, 0.04), (0.19, 0.085, 0.035)
    STRAND_COL = ((0.45, 0.25, 0.025), (0.61, 0.35, 0.032))
    STRAND_L, RACHIS_L = 0.5, 0.22
    UV = {'shell': (0.0, 0.42, 1.0, 1.0),
          'gold': (0.0, 0.0, 0.2, 0.36), 'brown': (0.22, 0.0, 0.42, 0.36),
          'strand': (0.44, 0.0, 0.7, 0.36), 'rachis': (0.72, 0.0, 0.98, 0.36),
          # only the high's calyx and pedicel use these (the low dates are too small to model them)
          'gold_cal': (0.0, 0.38, 0.1, 0.4), 'gold_ped': (0.11, 0.38, 0.21, 0.4),
          'brown_cal': (0.22, 0.38, 0.32, 0.4), 'brown_ped': (0.33, 0.38, 0.43, 0.4)}
    gold_mat = vcol_material('golden date', 0.32, var=0.07, scale=600.0)
    brown_mat = vcol_material('brown date', 0.5, var=0.1, scale=900.0)
    calyx_mat = flat_m('calyx', (0.22, 0.12, 0.02), (0.34, 0.2, 0.035), 0.7, 2500.0)
    strand_mat = flat_m('strand', STRAND_COL[0], STRAND_COL[1], 0.6, 400.0)
    # the inside of the bunch: strands and dates in each other's shade, seen between the outer dates
    core_mat = flat_m('bunch core', (0.14, 0.075, 0.018), (0.22, 0.12, 0.03), 0.8, 120.0)
    AO = {'distance': 0.04, 'power': 0.6}        # the crevices between the dates, baked into the shell's colour

    def gold_color(n):
        f = 0.25 * max(0.0, -n.z) ** 2           # a little deeper toward the tip
        return tuple(c * (1 - f) for c in GOLD)

    def brown_disp(n):                            # the ripe date's wrinkled skin: creases along its length, a few across
        a = math.atan2(n.y, n.x)
        along = abs(math.sin(9 * a + 2.0 * n.z + 0.7 * math.sin(5 * n.z)))
        across = abs(math.sin(13 * n.z + 1.3 * math.sin(3 * a)))
        return -0.00045 * (1 - along) ** 3 - 0.00025 * (1 - across) ** 4

    def brown_color(n):
        a = math.atan2(n.y, n.x)
        crease = (1 - abs(math.sin(9 * a + 2.0 * n.z + 0.7 * math.sin(5 * n.z)))) ** 3
        return tuple(c * (1 - 0.45 * crease) for c in BROWN)

    def unit_date(high, golden, hseg=(64, 48)):
        k = 'gold' if golden else 'brown'
        body = blob('date', RX, RX * 0.94, RZ, hseg[0] if high else 6, hseg[1] if high else 3, high, UV[k],
                    disp=(None if golden else brown_disp) if high else None,
                    color=(gold_color if golden else brown_color) if high else None, pinch=0.04)
        body.location = (0, 0, -(PED + RZ * 0.95))
        if high: body.data.materials.append(gold_mat if golden else brown_mat)
        parts = [body]
        if high:                                  # its short stalk (in the low only as the bake: too small to model there)
            ped = tube('pedicel', [(0, 0, 0), (0, 0.0004, -PED * 0.5), (0, 0, -PED - 0.0015)], [0.0013, 0.0012, 0.0012],
                       8, UV[k + '_ped'])
            ped.data.materials.append(strand_mat)
            parts.append(ped)
        if high:                                  # the calyx: a shallow three-lobed cup on the date's shoulder
            cal = lathe('calyx', [(0.0, -0.0022), (CAL * 0.8, -0.0018), (CAL, -0.0008), (CAL * 0.7, 0.0), (0.0, 0.0004)],
                        48, UV[k + '_cal'])
            bm = bmesh.new(); bm.from_mesh(cal.data)
            for v in bm.verts:
                rr = math.hypot(v.co.x, v.co.y)
                if rr > 1e-6:
                    lobe = 0.85 + 0.15 * math.cos(3 * math.atan2(v.co.y, v.co.x))
                    v.co.x *= lobe; v.co.y *= lobe
            bm.to_mesh(cal.data); bm.free()
            cal.location = (0, 0, -PED + 0.0004)
            cal.data.materials.append(calyx_mat)
            parts.append(cal)
        apply(parts)
        return parts

    # a strand leaves the rachis splayed out (+X) and droops to the vertical under its dates: an arc whose angle from
    # the vertical falls from SPLAY to 0 along its length, gathering into the bunch below the rachis
    SPLAY = math.radians(34)
    def strand_point(s):
        x = z = 0.0
        n = 24
        for k in range(int(round(s * n))):
            th = SPLAY * (1 - (k + 0.5) / n) ** 1.6
            x += math.sin(th) / n; z -= math.cos(th) / n
        return Vector((x * STRAND_L, 0, z * STRAND_L))
    strand_p = [tuple(strand_point(k / 6)) for k in range(7)]
    STRAND_R = [0.0022, 0.0021, 0.0019, 0.0017, 0.0015, 0.0014, 0.0013]
    STUB = 3                                      # the low keeps a strand's first two segments: its bare top
    def unit_strand(high):
        n = len(strand_p) if high else STUB
        s = tube('strand', strand_p[:n], STRAND_R[:n], 8 if high else 3, UV['strand'])
        if high: s.data.materials.append(strand_mat)
        return [s]

    rachis_p = [(0, 0, 0), (0.003, 0, -RACHIS_L * 0.5), (0.004, 0.001, -RACHIS_L)]
    def unit_rachis(high):
        r = tube('rachis', rachis_p, [0.011, 0.0095, 0.008], 12 if high else 5, UV['rachis'])
        if high: r.data.materials.append(strand_mat)
        return [r]

    # ---- the strands: where each leaves the rachis (golden-angle turns down it) ----
    rnd = random.Random(41)
    strands = []                                  # (its top's z, its placement)
    NS, GA = 28, math.pi * (3 - math.sqrt(5))
    for i in range(NS):
        t = (i + 0.5) / NS
        top = Vector((0.003 * t, 0, -RACHIS_L * (0.08 + 0.92 * t)))
        az = i * GA + rnd.uniform(-0.2, 0.2)
        sc = rnd.uniform(0.8, 1.05) * (1.0 - 0.3 * t)   # the upper strands are the longest
        R = Matrix.Rotation(az, 4, 'Z') @ Matrix.Rotation(rnd.uniform(-0.12, 0.12), 4, 'Y')
        strands.append((top.z, Matrix.Translation(top) @ R @ Matrix.Scale(sc, 4)))

    # ---- the shell: the bunch's outline, the bunch card's long teardrop (narrow where the strands gather under the
    # rachis, widest a third of the way down, tapering to a rounded tip), lumped where the strands crowd together ----
    RD = 0.5 * (RX + RZ)                          # a date as a ball (its mean radius)
    NRING, NSIDE = 18, 24
    z_top, z_bot = -0.085, -0.6
    zs = np.linspace(z_top, z_bot, NRING)
    phis = np.arange(NSIDE) * 2 * math.pi / NSIDE
    PROF = [(0.0, 0.045), (0.1, 0.078), (0.25, 0.104), (0.4, 0.113), (0.55, 0.109), (0.7, 0.097), (0.85, 0.074),
            (0.95, 0.047), (1.0, 0.03)]           # (fraction down the bunch, radius m)
    u = (zs - z_top) / (z_bot - z_top)
    lrnd = random.Random(5)
    lumps = np.zeros((NRING, NSIDE))
    for f in (2, 3, 5, 7):                        # clumps round it, drifting round as they go down
        a, p0, dp = lrnd.uniform(0.06, 0.09) / f ** 0.4, lrnd.uniform(0, 2 * math.pi), lrnd.uniform(-4.0, 4.0)
        lumps += a * np.cos(f * phis[None, :] + p0 + dp * u[:, None])
    lumps += np.array([[lrnd.uniform(-0.05, 0.05) for _ in range(NSIDE)] for _ in range(NRING)])   # and date by date
    shell_r = np.interp(u, [p[0] for p in PROF], [p[1] for p in PROF])[:, None] * (1 + lumps)
    print(f'[fruit] {NAME}: shell {NRING} x {NSIDE}, {shell_r.min():.3f}..{shell_r.max():.3f} m round')

    def ring_surface(name, radii, uv_rect, cap_lift):
        """A closed surface of revolution about the rachis through the given ring radii (NRING x NSIDE), each end closed by
        two narrowing rings and a point on the axis (cap_lift = how far each point stands past its end ring, as a
        fraction of that ring's mean radius); lat-long UVs over uv_rect, v by arc length."""
        prof = []                                 # (z, radii per side)
        r0, r1 = radii[0], radii[-1]
        m0, m1 = float(r0.mean()), float(r1.mean())
        prof += [(zs[0] + cap_lift * m0, np.zeros(NSIDE)), (zs[0] + 0.8 * cap_lift * m0, 0.35 * r0), (zs[0] + 0.45 * cap_lift * m0, 0.75 * r0)]
        prof += [(z, radii[i]) for i, z in enumerate(zs)]
        prof += [(zs[-1] - 0.45 * cap_lift * m1, 0.75 * r1), (zs[-1] - 0.8 * cap_lift * m1, 0.35 * r1), (zs[-1] - cap_lift * m1, np.zeros(NSIDE))]
        mean_r = [float(r.mean()) for _, r in prof]
        arc = np.concatenate([[0], np.cumsum([math.hypot(prof[k + 1][0] - prof[k][0], mean_r[k + 1] - mean_r[k]) for k in range(len(prof) - 1)])])
        u0, v0, u1, v1 = uv_rect
        vv = v1 - (v1 - v0) * arc / arc[-1]
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new()
        rows = []
        for (z, r) in prof:
            if not r.any():
                rows.append([bm.verts.new((0.003, 0.0, z))] * NSIDE)
            else:
                rows.append([bm.verts.new((r[j] * math.cos(phis[j]), r[j] * math.sin(phis[j]), z)) for j in range(NSIDE)])
        for k in range(len(rows) - 1):
            for j in range(NSIDE):
                jb = (j + 1) % NSIDE
                ua, ub = u0 + (u1 - u0) * j / NSIDE, u0 + (u1 - u0) * (j + 1) / NSIDE
                a, b, c, d = rows[k][j], rows[k][jb], rows[k + 1][jb], rows[k + 1][j]
                quad = [(a, (ua, vv[k])), (d, (ua, vv[k + 1])), (c, (ub, vv[k + 1])), (b, (ub, vv[k]))]
                quad = [q for n_, q in enumerate(quad) if all(q[0] is not p[0] for p in quad[:n_])]   # a pole: a triangle
                f = bm.faces.new([q[0] for q in quad])
                for lp, q in zip(f.loops, quad):
                    lp[uvl].uv = q[1]
        bm.normal_update()
        o = link(name, bm)
        smooth(o)
        return o

    # ---- the bunch's outside: dates packed over the shell below its bare top, hanging down their stalks and leaning a
    # little out of it, as the dates of a ripe bunch cover its strands ----
    LIFT = 0.5                                    # the shell's end points stand this far past its end rings (x mean r)
    m1 = float(shell_r[-1].mean())
    pz = np.concatenate([zs, [zs[-1] - 0.45 * LIFT * m1, zs[-1] - 0.8 * LIFT * m1]])
    pr = np.vstack([shell_r, 0.75 * shell_r[-1:], 0.35 * shell_r[-1:]])
    def shell_at(z, ph):
        """The shell's radius at height z and angle ph (bilinear over its rings and sides) and its slope dr/dz."""
        k = int(np.clip(np.searchsorted(-pz, -z) - 1, 0, len(pz) - 2))
        f = (pz[k] - z) / (pz[k] - pz[k + 1])
        x = (ph % (2 * math.pi)) / (2 * math.pi / NSIDE); j = int(x) % NSIDE; g = x - int(x); jb = (j + 1) % NSIDE
        ra = pr[k, j] * (1 - g) + pr[k, jb] * g; rb = pr[k + 1, j] * (1 - g) + pr[k + 1, jb] * g
        return ra * (1 - f) + rb * f, (ra - rb) / (pz[k] - pz[k + 1])
    prnd = random.Random(7)
    rmax = float(pr.max())
    SH, SV = 1.75 * RX, 1.3 * RZ                  # the dates' spacing round the bunch and down it: touching, overlapping
    def pack(depth, lean):
        """Dates hung over the shell with their centres `depth` out of it (in date radii), each down its stalk,
        leaning out by a share in `lean` and turned a little either way: (unit, placement, centre, lean)."""
        out, P = [], np.zeros((0, 3))
        for _ in range(90000):
            z = prnd.uniform(pz[-1], pz[0]); ph = prnd.uniform(0, 2 * math.pi)
            r, dr = shell_at(z, ph)
            if prnd.random() > r / rmax:          # even over the surface's area
                continue
            n = Vector((math.cos(ph), math.sin(ph), -dr)).normalized()
            c = Vector((r * math.cos(ph), r * math.sin(ph), z)) + n * (depth * RX)
            if len(P) and ((np.hypot(P[:, 0] - c.x, P[:, 1] - c.y) / SH) ** 2 + ((P[:, 2] - c.z) / SV) ** 2 < 1).any():
                continue
            down = Vector((0, 0, -1)) - n * (-n.z)
            down = down.normalized() if down.length > 1e-4 else Vector((0, 0, -1))
            side = n.cross(down)
            a = (down + n * prnd.uniform(*lean) + side * prnd.uniform(-0.55, 0.55)).normalized()
            Rm = Vector((0, 0, -1)).rotation_difference(a).to_matrix().to_4x4() @ Matrix.Rotation(prnd.uniform(0, 2 * math.pi), 4, 'Z')
            out.append((0 if prnd.random() < 0.8 else 1, Matrix.Translation(c - a * (PED + 0.95 * RZ)) @ Rm, c, a.dot(n)))
            P = np.vstack([P, [tuple(c)]])
        return out
    packed = pack(0.3, (0.1, 0.75))               # the outer dates
    under = pack(-0.5, (0.0, 0.4))                # and the ones between and behind them
    # every outer date's far side inside the bake cage, and the rays reach on past it to the core
    EXTRUDE = 0.004 + max(0.3 * RX + math.sqrt((RZ * an) ** 2 + RX * RX * (1 - an * an)) for *_, an in packed)
    RAY = EXTRUDE + 0.03
    print(f'[fruit] {NAME}: {len(packed)} + {len(under)} dates packed over the shell; cage {EXTRUDE * 100:.1f} cm')

    # ---- the units: four baked as themselves, and the shell baked from the whole bunch ----
    def bunch_high():
        """The whole bunch at full detail (copies of the high units at their places) round its dark core."""
        parts = []
        src = {0: unit_date(True, True, (32, 24)), 1: unit_date(True, False, (32, 24)), 2: unit_strand(True), 3: unit_rachis(True)}
        for k, M in [(3, Matrix())] + [(2, M) for _, M in strands] + [(k, M) for k, M, *_ in packed + under]:
            for o in src[k]:
                cp = o.copy(); cp.data = o.data.copy()
                bpy.context.collection.objects.link(cp)
                cp.matrix_world = M @ o.matrix_world
                parts.append(cp)
        for objs in src.values():
            for o in objs:
                bpy.data.objects.remove(o, do_unlink=True)
        core = ring_surface('core', np.maximum(0.5 * RD, shell_r - 0.8 * RD), UV['shell'], LIFT)
        core.data.materials.append(core_mat)
        parts.append(core)
        apply(parts)
        return parts

    def shell_low():
        return [ring_surface('shell', shell_r, UV['shell'], LIFT)]

    hi = (slot(unit_date(True, True), 0) + slot(unit_date(True, False), 1) + slot(unit_strand(True), 2)
          + slot(unit_rachis(True), 3) + slot(bunch_high(), 4))
    lo = (slot(unit_date(False, True), 0) + slot(unit_date(False, False), 1) + slot(unit_strand(False), 2)
          + slot(unit_rachis(False), 3) + slot(shell_low(), 4))
    high, low = join(hi, NAME + '_high'), join(lo, NAME)

    # ---- the low bunch: the shell, the rachis, the bare strand tops above it, and some packed dates as real ones (the
    # ones leaning furthest out, spread round the bunch) ----
    places = [(4, Matrix()), (3, Matrix())]
    places += [(2, M) for z, M in strands if z > z_top - RD]
    picked = []
    for n_ in sorted(range(len(packed)), key=lambda q: -packed[q][3]):
        if len(picked) >= 36:
            break
        if all((packed[n_][2] - packed[m][2]).length > 0.055 for m in picked):
            picked.append(n_)
    places += [(packed[n_][0], packed[n_][1]) for n_ in picked]
    print(f'[fruit] {NAME}: {NS} strands and {len(packed)} dates baked onto the shell; the low keeps '
          f'{sum(1 for z, _ in strands if z > z_top - RD)} strand tops and {len(picked)} dates')
    assemble = make_assemble(places)

elif kind == 'pawpaw':
    # Asimina triloba: one flower grows into a bunch of berries, spread from a small woody knob at the end of a hanging
    # twig. Each is an oblong, blunt-ended, slightly bent capsule of 8-11 cm, uneven where its seeds lie, pale green under
    # a grey bloom, scuffed olive, with a few dark blotches and a fine seam down its inner side.
    NAME = 'pawpaw_fruit'
    BIG_UV, SMALL_UV, STALK_UV, KNOB_UV = (0.0, 0.53, 0.76, 1.0), (0.0, 0.03, 0.76, 0.50), (0.79, 0.45, 1.0, 1.0), (0.79, 0.03, 1.0, 0.42)
    BIG = dict(L=0.105, R=0.0245, bend=0.0085, full=1.10, turn=0.6)
    SMALL = dict(L=0.083, R=0.0228, bend=0.005, full=1.22, turn=2.4)

    def berry_radius(f, t):
        """Its radius at t (0 at the knob, 1 at the blossom end): a short neck, then a capsule, fuller toward its end."""
        u = max(0.0, (t - 0.035) / 0.965)
        body = f['R'] * math.sin(math.pi * u ** f['full']) ** 0.5 if 0 < u < 1 else 0.0
        return max(body, 0.0032 * (1 - t) if t < 0.2 else 0.0)

    def berry_axis(f, t):
        return Vector((f['bend'] * 4 * t * (1 - t), 0, -f['L'] * t))

    def berry_lumps(f, t, a):
        """Seeds pushing the flesh out here and there, and the seam's shallow groove (a = pi: the inner side)."""
        s = f['turn']
        lump = math.sin(9.5 * t + s) * math.cos(a - s) + 0.7 * math.sin(14.0 * t + 2.1 * s) * math.cos(2 * a + s)
        seam = math.exp(-(((a - math.pi + math.pi) % (2 * math.pi) - math.pi) / 0.05) ** 2)
        return 0.00075 * lump * math.sin(math.pi * t) - 0.00045 * seam * math.sin(math.pi * t) ** 0.5

    def berry(f, high, uv_rect, seed):
        seg = 96 if high else 10
        ts = [k / 110 for k in range(111)] if high else [0.0, 0.05, 0.15, 0.35, 0.60, 0.80, 0.925, 0.985, 1.0]
        o = lathe('berry', [(berry_radius(f, t) if 0 < t < 1 else 0.0, -f['L'] * t) for t in reversed(ts)], seg, uv_rect)
        for v in o.data.vertices:
            t = min(1.0, max(0.0, -v.co.z / f['L']))
            r, a = math.hypot(v.co.x, v.co.y), math.atan2(v.co.y, v.co.x)
            if r > 1e-6:
                k = (r + berry_lumps(f, t, a)) / r
                v.co.x *= k; v.co.y *= k
            v.co.x += berry_axis(f, t).x
        o.data.update()
        if high:
            rnd = random.Random(seed)
            # blotches: where, how large, and the wobble of each one's own edge
            spots = [(rnd.uniform(0.2, 0.92), rnd.uniform(0, 2 * math.pi), size, [(k, rnd.uniform(0.05, 0.5 / k), rnd.uniform(0, 7)) for k in range(1, 7)])
                     for size in (0.0062, 0.0036, 0.0022, 0.0016, 0.0013, 0.0011)]
            col = o.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
            for v in o.data.vertices:
                t = min(1.0, max(0.0, -v.co.z / f['L'])); ax = berry_axis(f, t)
                a = math.atan2(v.co.y, v.co.x - ax.x)
                dark = 0.0
                for st, sa, sr, wobble in spots:
                    da, dt = ((a - sa + math.pi) % (2 * math.pi) - math.pi) * f['R'], (t - st) * f['L']
                    turn = math.atan2(da, dt)
                    d = math.hypot(dt, da) / (sr * max(0.35, 1 + sum(w * math.sin(k * turn + ph) for k, w, ph in wobble)))
                    dark = max(dark, 1 - min(1.0, max(0.0, (d - 0.75) / 0.4)))
                seam = math.exp(-(((a - math.pi + math.pi) % (2 * math.pi) - math.pi) / 0.035) ** 2) * math.sin(math.pi * t) ** 0.5
                ends = max(0.0, 1 - t / 0.07) + max(0.0, (t - 0.988) / 0.008)     # brown where it joins, and at the old style
                col.data[v.index].color = (dark, min(1.0, 0.75 * seam), min(1.0, ends), 1.0)
        return o

    def berry_material():
        """Skin: green, under a bloom laid on in clouds; scuffs; fine dark dots; the painted marks (col: blotches, seam, ends)."""
        m, nt, n, l, bs = principled('pawpaw skin')
        attr = n.new('ShaderNodeVertexColor'); attr.layer_name = 'col'
        sep = n.new('ShaderNodeSeparateColor'); l.new(attr.outputs['Color'], sep.inputs['Color'])
        def over(below, colour, fac):
            x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'
            l.new(fac, x.inputs['Factor']); l.new(below, x.inputs['A']); x.inputs['B'].default_value = (*colour, 1)
            return x.outputs['Result']
        clouds = object_space(n, l, noise(n, 42.0, 5.0, 0.62))
        skin = ramp(n, l, clouds.outputs['Fac'], [(0.34, (0.155, 0.245, 0.062)), (0.50, (0.215, 0.305, 0.105)), (0.66, (0.285, 0.365, 0.175))]).outputs['Color']
        scuff = object_space(n, l, noise(n, 95.0, 6.0, 0.72))
        skin = over(skin, (0.125, 0.135, 0.040), ramp(n, l, scuff.outputs['Fac'], [(0.60, (0, 0, 0)), (0.72, (0.75, 0.75, 0.75))]).outputs['Color'])
        dots = object_space(n, l, n.new('ShaderNodeTexVoronoi')); dots.inputs['Scale'].default_value = 420.0
        skin = over(skin, (0.085, 0.090, 0.035), ramp(n, l, dots.outputs['Distance'], [(0.07, (0.8, 0.8, 0.8)), (0.13, (0, 0, 0))]).outputs['Color'])
        skin = over(skin, (0.115, 0.125, 0.045), sep.outputs['Green'])
        skin = over(skin, (0.095, 0.070, 0.036), sep.outputs['Blue'])
        skin = over(skin, (0.026, 0.027, 0.022), sep.outputs['Red'])
        l.new(skin, bs.inputs['Base Color'])
        rgh = ramp(n, l, clouds.outputs['Fac'], [(0.34, (0.48, 0.48, 0.48)), (0.66, (0.70, 0.70, 0.70))])
        l.new(rgh.outputs['Color'], bs.inputs['Roughness'])
        return m
    skin_mat = berry_material()
    wood_mat = flat_m('fruit stalk', (0.070, 0.050, 0.030), (0.185, 0.145, 0.090), 0.85, 260.0)

    # the bunch: two sizes, turned and tilted out from the knob (yaw, tilt off the hanging line, size), none touching
    PLACES = [(0, 18, 76, 1.0), (1, 112, 60, 1.0), (0, 203, 84, 0.93), (1, 292, 70, 1.05)]
    SPECS = (BIG, SMALL)
    def place(k, yaw, tilt, s):
        return (Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(tilt), 4, 'Y')
                @ Matrix.Translation((0, 0, -0.0055)) @ Matrix.Scale(s, 4))
    mats = [place(*p) for p in PLACES]
    def body(i):
        f, M, s = SPECS[PLACES[i][0]], mats[i], PLACES[i][3]
        return [(M @ berry_axis(f, t), s * berry_radius(f, t)) for t in (0.12 + 0.04 * q for q in range(22))]
    for i in range(4):
        for j in range(i):
            gap = min((p - q).length - rp - rq for p, rp in body(i) for q, rq in body(j) if min(rp, rq) > 0.012)
            print(f'[fruit] {NAME}: berries {j} and {i} stand {gap * 1000:.1f} mm apart')
    # the bunch hangs at the end of a thin, bare twig, low among the leaves; the twig rises from the knob, a little bent,
    # to the middle of the bunch's own bounds, for the whole is hung from there
    ends = [c + Vector(d) * r for i in range(4) for c, r in body(i) for d in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0))]
    mid = Vector(((min(p.x for p in ends) + max(p.x for p in ends)) / 2, (min(p.y for p in ends) + max(p.y for p in ends)) / 2, 0))
    TWIG = 0.195
    stalk_p = [(0, 0, 0.002), tuple(mid * 0.10 + Vector((0.003, 0.001, TWIG * 0.24))), tuple(mid * 0.30 + Vector((0.0075, 0.002, TWIG * 0.52))),
               tuple(mid * 0.68 + Vector((0.0045, 0.001, TWIG * 0.8))), (mid.x, mid.y, TWIG)]
    def unit_stalk(high):
        s = tube('stalk', stalk_p, [0.0040, 0.0031, 0.0028, 0.0028, 0.0030], 14 if high else 5, STALK_UV)
        k = blob('knob', 0.0078, 0.0074, 0.0062, 48 if high else 6, 32 if high else 4, high, KNOB_UV,
                 disp=(lambda d: 0.0005 * math.sin(7 * d.x + 1) * math.sin(9 * d.y + 2) * math.sin(8 * d.z)) if high else None)
        if high:
            s.data.materials.append(wood_mat); k.data.materials.append(wood_mat)
        return [s, k]
    def unit_berry(f, high, uv_rect, seed):
        o = berry(f, high, uv_rect, seed)
        if high: o.data.materials.append(skin_mat)
        return [o]
    def units(high):
        return slot(unit_berry(BIG, high, BIG_UV, 4), 0) + slot(unit_berry(SMALL, high, SMALL_UV, 9), 1) + slot(unit_stalk(high), 2)
    high, low = join(units(True), NAME + '_high'), join(units(False), NAME)
    EXTRUDE, RAY = 0.003, 0.0065
    assemble = make_assemble([(p[0], M) for p, M in zip(PLACES, mats)] + [(2, Matrix())])

elif kind == 'eastern_redbud':
    # Cercis canadensis: legumes hanging in bunches from the old wood where the flowers stood, green by May, flushed pinkish
    # tan through the summer, brown and still there in winter; built as in June. Each is flat and papery, 6-8 cm by 1.4 cm,
    # drawn out at both ends, its upper seam nearly straight with a narrow wing, the lower one bowed; eight to ten seeds
    # stand out along it.
    NAME = 'eastern_redbud_pods'
    STALK, POD = 0.014, 0.078                 # the thin stalk and the pod below it (m)
    L, HALF, T0 = STALK + POD, 0.0070, STALK / (STALK + POD)
    # three pods, from fresh green to half flushed: (UV across, seeds, flush, seed of the flush's patches)
    PODS = [((0.0, 0.32), 9, 0.0, 0.7), ((0.34, 0.66), 8, 0.12, 2.9), ((0.68, 1.0), 10, 0.42, 5.1)]

    def pod_half(t):
        """Half-widths on the straight and on the bowed side at t (0 at the spur, 1 at the beak)."""
        if t <= T0:
            return 0.0006, 0.0006
        u = (t - T0) / (1 - T0)
        body = max(0.0, math.sin(math.pi * u ** 0.92)) ** 0.62
        return 0.0004 + HALF * 0.86 * body, 0.0004 + HALF * 1.14 * body

    def pod_seeds(t, s, n):
        """How much of a seed lies under (t, s): ovals in a row down the middle, none in the ends."""
        u = (t - T0) / (1 - T0)
        k = (u - 0.14) / 0.72 * n
        if not 0 <= k < n:
            return 0.0
        return math.exp(-((k % 1 - 0.5) / 0.26) ** 2 - ((s - 0.5) / 0.2) ** 2)

    def pod_relief(n):
        def relief(t, s):
            if t <= T0:
                return 0.0004 * math.sin(math.pi * s)
            seam = math.exp(-((s - 0.03) / 0.03) ** 2) + math.exp(-((s - 0.97) / 0.03) ** 2) + 0.6 * math.exp(-((s - 0.12) / 0.02) ** 2)
            net = math.sin(260 * t + 26 * s) * math.sin(150 * t - 34 * s)
            return 0.0008 * pod_seeds(t, s, n) + 0.00035 * seam + 0.00006 * net
        return relief

    def pod_color(n, flush, ph):
        green, tan, seam_c = (0.250, 0.318, 0.088), (0.310, 0.215, 0.125), (0.150, 0.062, 0.036)
        def color(t, s):
            if t <= T0:
                return (0.150, 0.095, 0.045)
            patch = 0.5 + 0.5 * math.sin(17 * t + 3.1 * s + ph) * math.sin(9 * t - 5.3 * s + 2 * ph)
            f = max(0.0, min(1.0, flush * 1.25 + (patch - 0.5) * 0.9 * min(1.0, 0.35 + flush)))
            c = [green[i] * (1 - f) + tan[i] * f for i in range(3)]
            shade = 1 - 0.10 * pod_seeds(t, s, n) + 0.05 * math.sin(260 * t + 26 * s) * math.sin(150 * t - 34 * s)
            seam = min(1.0, max(0.0, (abs(s - 0.5) * 2 - 0.88) / 0.08) + 0.35 * math.exp(-((s - 0.12) / 0.02) ** 2) + max(0.0, (t - 0.95) / 0.05))
            return tuple(c[i] * shade * (1 - seam) + seam_c[i] * seam for i in range(3))
        return color
    pod_mat = vcol_material('pod', 0.62, var=0.10, scale=900.0)

    def unit_pod(k, high):
        (u0, u1), n, flush, ph = PODS[k]
        o = strap('pod', L, pod_half, high, (u0, 0.0, u1, 1.0), bend=0.006 - 0.005 * k, twist=0.35 - 0.3 * k,
                  relief=pod_relief(n) if high else None, color=pod_color(n, flush, ph) if high else None,
                  ts=[0, T0, T0 + (1 - T0) * 0.14, T0 + (1 - T0) * 0.40, T0 + (1 - T0) * 0.68, T0 + (1 - T0) * 0.90, 1.0], nt=170, ns=26)
        if high: o.data.materials.append(pod_mat)
        return [o]

    def units(high):
        return [o for k in range(len(PODS)) for o in slot(unit_pod(k, high), k)]
    high, low = join(units(True), NAME + '_high'), join(units(False), NAME)
    EXTRUDE, RAY = 0.0022, 0.0048
    # the bunch: (pod, turned about its own length, leaning toward, by how much, size), the longest hanging lowest
    HANG = [(1, 20, 10, 4, 1.04), (0, 95, 62, 17, 0.96), (2, 160, 118, 13, 1.0), (1, 250, 171, 24, 0.86), (0, 310, 214, 9, 0.92),
            (2, 60, 259, 21, 0.95), (1, 200, 305, 15, 1.0), (0, 140, 346, 29, 0.82)]
    assemble = make_assemble([(k, Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(lean), 4, 'Y')
                               @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(size, 4)) for k, turn, yaw, lean, size in HANG])

elif kind == 'black_walnut':
    # Juglans nigra: one to three nuts straight at the end of a stout shoot, almost without stalks, each in its thick husk. In
    # June the husks are fig-shaped, 2.5-3 cm long, drawn out into a beak that still carries the dried flower, pale green,
    # dull, rough with fine warts; in September round, 5-6 cm, yellowish green and leathery, with brown blotches and black
    # specks. Two skins in one picture: June's in its left half, September's in its right half, 0.5 further in u. The file's
    # first mesh is June's bunch of three; its second, `september`, is September's pair, as large as June's and mapped to June's
    # half too, so that one shift of the picture and one scale (BIG) fit both.
    NAME = 'black_walnut_nuts'
    SIZES = {'june': (0.0275, 0.0114), 'september': (0.0560, 0.0268)}   # length without the flower, half the width (m)
    BIG, HALVES = 1.95, {'june': 0.0, 'september': 0.5}
    A_UV, B_UV = (0.012, 0.565, 0.488, 0.990), (0.012, 0.125, 0.488, 0.550)
    SHOOT_UV, STUB_UV, FLOWER_UV = (0.012, 0.012, 0.200, 0.108), (0.215, 0.012, 0.310, 0.108), (0.325, 0.012, 0.488, 0.108)

    def half_of(uv, month):
        return (uv[0] + HALVES[month], uv[1], uv[2] + HALVES[month], uv[3])

    def outline(month, t):
        """A husk's half-width at t (0 at the shoot, 1 at its end) against its widest."""
        s = 2 * math.sqrt(max(0.0, t * (1 - t)))
        if month == 'june':
            return max(s ** 1.3 * (1 - 0.42 * t ** 2.5) / 0.937, 0.125 if 0.9 < t < 1 else 0.0)
        return s ** (1.15 - 0.45 * t) * (1 - 0.04 * t) / 0.978

    def lumps(month, t, a, seed):
        """Out and in of the round, as a share of the half-width: June's nearly even, September's a little angular."""
        k = 0.012 if month == 'june' else 0.022
        return k * math.sin(math.pi * t) * (math.sin(2 * a + 5 * t + seed) + 0.7 * math.sin(3 * a - 4 * t + 2.3 * seed) + 0.4 * math.sin(5 * a + 9 * t + 1.7 * seed))

    def nut(month, high, uv, seed):
        """A husk hanging from the origin down -Z. high: painted with its two browns (red: round its end, green: round its foot)."""
        L, R = SIZES[month]
        seg, ts, wide = (200, [(1 - math.cos(math.pi * i / 150)) / 2 for i in range(151)], 1.0) if high else (8, [0, 0.085, 0.32, 0.62, 0.87, 1], 1.035)
        o = lathe('nut', [(R * wide * outline(month, t) if 0 < t < 1 else 0.0, -L * t) for t in reversed(ts)], seg, half_of(uv, month))
        for v in o.data.vertices:
            t = min(1.0, max(0.0, -v.co.z / L)); k = 1 + lumps(month, t, math.atan2(v.co.y, v.co.x), seed)
            v.co.x *= k; v.co.y *= k
        o.data.update()
        if high:
            col = o.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
            for v in o.data.vertices:
                t = min(1.0, max(0.0, -v.co.z / L))
                col.data[v.index].color = (max(0.0, (t - 0.95) / 0.05) * (1.0 if month == 'june' else 0.6), max(0.0, 1 - t / 0.10), 0.0, 1.0)
            o.data.materials.append(SKIN[month])
        return [o]

    def husk_material(month):
        m, nt, n, l, bs = principled(f'husk in {month}')
        def over(below, colour, fac):
            x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'
            l.new(fac, x.inputs['Factor']); l.new(below, x.inputs['A']); x.inputs['B'].default_value = (*colour, 1)
            return x.outputs['Result']
        def cells(scale):
            """Points strewn `scale` a metre: how far the nearest lies (in cells), and that point's own lot (0 to 1)."""
            v = object_space(n, l, n.new('ShaderNodeTexVoronoi')); v.inputs['Scale'].default_value = scale
            sep = n.new('ShaderNodeSeparateColor'); l.new(v.outputs['Color'], sep.inputs['Color'])
            return v.outputs['Distance'], sep.outputs['Red']
        def reckon(op, a, b):
            x = n.new('ShaderNodeMath'); x.operation = op
            for k, y in enumerate((a, b)):
                if isinstance(y, (int, float)): x.inputs[k].default_value = y
                else: l.new(y, x.inputs[k])
            return x.outputs['Value']
        def spots(scale, reach, none, soft, most=1.0):
            """Marks on a part of the cells: a point's lot decides how large its mark is (`reach` at most, in cells)."""
            dist, lot = cells(scale)
            ragged = reckon('MULTIPLY', reckon('SUBTRACT', object_space(n, l, noise(n, scale * 4.5, 3.0, 0.6)).outputs['Fac'], 0.5), 0.35 * reach)
            size = reckon('MULTIPLY', reckon('SUBTRACT', lot, none), reach / (1 - none))
            return ramp(n, l, reckon('DIVIDE', reckon('SUBTRACT', size, reckon('ADD', dist, ragged)), soft), [(0.0, (0, 0, 0)), (1.0, (most,) * 3)]).outputs['Color']
        def relief(value, deep, on=None):
            b = n.new('ShaderNodeBump'); b.inputs['Distance'].default_value = deep; l.new(value, b.inputs['Height'])
            if on: l.new(on, b.inputs['Normal'])
            return b.outputs['Normal']
        attr = n.new('ShaderNodeVertexColor'); attr.layer_name = 'col'
        sep = n.new('ShaderNodeSeparateColor'); l.new(attr.outputs['Color'], sep.inputs['Color'])
        if month == 'june':
            # warts closer than a millimetre, pale on a darker ground, some larger than others
            dist, lot = cells(1250.0)
            wart = ramp(n, l, reckon('ADD', dist, reckon('MULTIPLY', lot, 0.22)), [(0.26, (1, 1, 1)), (0.80, (0, 0, 0))]).outputs['Color']
            ground = ramp(n, l, object_space(n, l, noise(n, 70.0, 4.0, 0.6)).outputs['Fac'], [(0.32, (0.182, 0.198, 0.066)), (0.68, (0.252, 0.262, 0.100))]).outputs['Color']
            skin = over(ground, (0.440, 0.462, 0.225), wart)
            skin = over(skin, (0.270, 0.140, 0.070), sep.outputs['Red'])
            normal, rough = relief(wart, 0.00020), 0.88
        else:
            skin = ramp(n, l, object_space(n, l, noise(n, 38.0, 5.0, 0.6)).outputs['Fac'], [(0.30, (0.185, 0.215, 0.036)), (0.50, (0.235, 0.268, 0.042)), (0.70, (0.285, 0.310, 0.058))]).outputs['Color']
            grain = object_space(n, l, noise(n, 1100.0, 3.0, 0.6)).outputs['Fac']
            skin = over(skin, (0.330, 0.345, 0.085), ramp(n, l, grain, [(0.52, (0, 0, 0)), (0.74, (0.55, 0.55, 0.55))]).outputs['Color'])
            skin = over(skin, (0.105, 0.086, 0.040), spots(150.0, 0.50, 0.35, 0.22, 0.66))
            skin = over(skin, (0.022, 0.018, 0.012), spots(330.0, 0.26, 0.45, 0.05))
            skin = over(skin, (0.110, 0.080, 0.040), sep.outputs['Red']); skin = over(skin, (0.150, 0.125, 0.055), sep.outputs['Green'])
            normal, rough = relief(grain, 0.00016, on=relief(object_space(n, l, noise(n, 240.0, 3.0, 0.5)).outputs['Fac'], 0.0007)), 0.62
        l.new(skin, bs.inputs['Base Color']); l.new(normal, bs.inputs['Normal']); bs.inputs['Roughness'].default_value = rough
        return m
    SKIN = {month: husk_material(month) for month in SIZES}

    # the dried flower at the beak's end: brown in June, green at its foot; black crumbs in September
    def flower_colour(month):
        def colour(d):
            if month == 'september':
                return tuple(c * (0.8 + 0.5 * math.sin(9 * d.x + 7 * d.z) ** 2) for c in (0.040, 0.026, 0.017))
            green = min(1.0, max(0.0, (d.z - 0.35) / 0.25)); shade = 0.75 + 0.5 * math.sin(8 * d.x + 11 * d.z + 1) * math.sin(9 * d.y - 6 * d.z)
            return tuple(a * green + b * (1 - green) * shade for a, b in zip((0.150, 0.210, 0.050), (0.235, 0.108, 0.064)))
        return colour
    crumb_mat = vcol_material('dried flower', 0.9, var=0.2, scale=1500.0)
    def flower(month, high):
        o = blob('flower', 0.0018, 0.0015, 0.0030, 72 if high else 3, 54 if high else 2, high, half_of(FLOWER_UV, month),
                 disp=(lambda d: 0.0007 * math.sin(7 * d.x + 3 * d.z + 1) * math.sin(8 * d.y - 5 * d.z + 2) + 0.0004 * math.sin(19 * d.x + 2) * math.sin(17 * d.y + 1) * math.sin(15 * d.z)) if high else None,
                 color=flower_colour(month) if high else None)
        if high: o.data.materials.append(crumb_mat)
        return [o]

    # the shoot's end, green-brown in June, grey-brown with pale pores in September; there it parts into two short stubs
    WOOD = {'june': flat_m('shoot in June', (0.130, 0.125, 0.055), (0.215, 0.200, 0.095), 0.8, 420.0),
            'september': dotted_material('shoot in September', (0.150, 0.108, 0.072), (0.340, 0.300, 0.240), 620.0, 0.16, 0.8)}
    LONG, STUB = {'june': 0.021, 'september': 0.036}, 0.0120
    def wood(name, month, high, pts, radii, uv):
        o = tube(name, pts, radii, 16 if high else 4, half_of(uv, month))
        if high: o.data.materials.append(WOOD[month])
        return [o]
    def shoot(month, high):
        r = (0.0020, 0.0031) if month == 'june' else (0.0040, 0.0046)
        return wood('shoot', month, high, [(0, 0, LONG[month]), (0, 0, -0.0015)], [r[0] + (0 if high else 0.0001), r[1]], SHOOT_UV)

    def units(high):
        out, k = [], 0
        for month in SIZES:
            for part in (nut(month, high, A_UV, 1.0), nut(month, high, B_UV, 4.2), shoot(month, high), flower(month, high)):
                out += slot(part, k); k += 1
        return out + slot(wood('stub', 'september', high, [(0, 0, 0.001), (0, 0, -STUB - 0.002)], [0.0034, 0.0042], STUB_UV), k)
    high, low = join(units(True), NAME + '_high'), join(units(False), NAME)
    EXTRUDE, RAY = 0.0035, 0.009

    # how the nuts sit: (picture, toward, leaning out by, turned about its own length, size, seated how much higher)
    THREE = [(0, 12, 61, 40, 1.0, 0.0), (1, 131, 70, 160, 0.97, 0.0018), (0, 254, 56, 250, 0.93, -0.0012)]
    PAIR = [(0, 20, 46, 30, 1.0, 0.0), (1, 204, 41, 140, 0.95, 0.0)]
    def outward(yaw, lean, up):
        return Matrix.Translation((0, 0, up)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(-lean), 4, 'Y')
    def seat(yaw, lean, turn, size, up, off):
        return outward(yaw, lean, up) @ Matrix.Translation((0, 0, -off)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(size, 4)
    def bunch(o, month, nuts, off):
        first, size = (0 if month == 'june' else 4), Matrix.Scale(1.0 if month == 'june' else 1 / BIG, 4)
        L, R = SIZES[month]
        seats = [(p[0], seat(*p[1:], off), p[4]) for p in nuts]
        skin = [Vector((R * outline(month, t) * math.cos(a), R * outline(month, t) * math.sin(a), -L * t))
                for t in (0.02 + 0.96 * i / 30 for i in range(31)) for a in (math.pi * j / 18 for j in range(36))]
        for i in range(len(seats)):
            for j in range(i):
                near = [seats[j][1].inverted() @ (seats[i][1] @ p) for p in skin]
                gap = np.linalg.norm(np.array(near)[:, None] - np.array(skin)[None], axis=2).min(1)
                inside = [0 < -p.z < L and math.hypot(p.x, p.y) < R * outline(month, -p.z / L) for p in near]
                print(f'[fruit] {NAME}: nuts {j} and {i} of {month}:', f'{gap[inside].max() * 1000:.1f} mm into each other' if any(inside) else f'{gap.min() * 1000:.1f} mm apart')
        parts = [(first + k, size @ M) for k, M, _ in seats] + [(first + 3, size @ M @ Matrix.Translation((0, 0, -L - 0.0018))) for _, M, _ in seats] + [(first + 2, size)]
        if month == 'september':
            parts += [(8, size @ outward(yaw, lean, up)) for _, yaw, lean, _, _, up in nuts]
        make_assemble(parts)(o)
        # the whole is hung from the middle of its bounds: the shoot's upper end bends over to there
        top = LONG[month] * size[2][2] - 0.0005; rest = [v.co for v in o.data.vertices if v.co.z < top]
        for v in o.data.vertices:
            if v.co.z >= top:
                for i in (0, 1):
                    v.co[i] += (min(p[i] for p in rest) + max(p[i] for p in rest)) / 2
        o.data.update()
        return o
    def assemble(baked):
        pair = baked.copy(); pair.data = baked.data.copy(); pair.name = pair.data.name = 'september'; bpy.context.scene.collection.objects.link(pair)
        bunch(baked, 'june', THREE, 0.0026); bunch(pair, 'september', PAIR, STUB)
        for uv in pair.data.uv_layers.active.data:
            uv.uv.x -= HALVES['september']
        return [baked, pair]

elif kind == 'american_persimmon':
    # Diospyros virginiana: a berry of 3 to 4 cm, a little flatter than a ball and faintly four-sided, close under last year's twig
    # on a short, stout stalk. On its top the calyx, a woody disc with four broad, pointed lobes that stand up round the stalk,
    # their margins rolled back; at its foot the dried style, a black thorn. Two skins in one picture: summer's in its left half,
    # pale green under a whitish bloom, yellower in streaks where that is rubbed off, the calyx green and red; October's in its
    # right half, orange under a bluish bloom with black specks, the calyx dried black. One shape fits both.
    from mathutils import noise as perlin
    NAME = 'american_persimmon_fruit'
    R, H, NECK = 0.0172, 0.0288, 0.0092            # half its width, its height, the stalk above the calyx (m)
    HALVES = {'summer': 0.0, 'october': 0.5}
    BODY_UV, LOBE_UV = (0.010, 0.400, 0.490, 0.990), [(0.010, 0.205, 0.245, 0.390), (0.255, 0.205, 0.490, 0.390)]
    STALK_UV, STYLE_UV = (0.010, 0.010, 0.330, 0.195), (0.345, 0.010, 0.490, 0.195)

    def half_of(uv, month):
        return (uv[0] + HALVES[month], uv[1], uv[2] + HALVES[month], uv[3])

    def profile(t):
        """(radius, height) of the skin at t, 0 at the calyx, 1 at the style: squarer than a circle, a hollow at either end."""
        s, c = math.sin(math.pi * t), math.cos(math.pi * t)
        r = R * s ** 0.86
        z = -H / 2 * (1 - math.copysign(abs(c) ** 0.92, c))
        return r, z - 0.0013 * math.exp(-(r / 0.0060) ** 2) * (t < 0.5) + 0.0009 * math.exp(-(r / 0.0030) ** 2) * (t > 0.5)

    def lumps(t, a):
        """Out and in of the round, as a share of the radius: four soft sides, a little uneven."""
        return math.sin(math.pi * t) * (0.016 * math.cos(4 * a + 0.4) + 0.008 * math.sin(2 * a + 3 * t + 1) + 0.005 * math.sin(3 * a - 5 * t))

    def grain(x, y, z=0.0):
        return perlin.noise(Vector((x, y, z)))                      # about -0.6 to 0.6
    def streaks(t, a):
        """Uneven lines from pole to pole, here and there on the skin, 0 to 1: where leaves and wind have rubbed the bloom away."""
        x, y = math.cos(a), math.sin(a)
        line = grain(5.0 * x + 3, 5.0 * y, 1.3 * t) + 0.55 * grain(13.0 * x, 13.0 * y + 5, 2.0 * t) + 0.25 * grain(31.0 * x, 31.0 * y, 3.2 * t + 9)
        where = min(1.0, max(0.0, 0.35 + 1.6 * grain(1.7 * x + 11, 1.7 * y, 2.2 * t)))
        return min(1.0, max(0.0, 0.5 + 1.5 * line * where))

    def body(month, high):
        seg, ts = (260, [k / 190 for k in range(191)]) if high else (9, [0.045, 0.165, 0.375, 0.605, 0.825, 1.0])
        o = lathe('berry', [(profile(t)[0] * (1.0 if high else 1.024), profile(t)[1]) if 0 < t < 1 else (0.0, profile(t)[1]) for t in reversed(ts)], seg,
                  half_of(BODY_UV, month), closed_top=high)
        rows = [t for t in reversed(ts) for _ in range(1 if t in (0.0, 1.0) else seg)]
        for v, t in zip(o.data.vertices, rows):
            k = 1 + lumps(t, math.atan2(v.co.y, v.co.x))
            v.co.x *= k; v.co.y *= k
        o.data.update()
        if high:  # red: how near the style, green: how near the calyx, blue: the streaks
            col = o.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
            for v, t in zip(o.data.vertices, rows):
                col.data[v.index].color = (max(0.0, (t - 0.55) / 0.45), max(0.0, 1 - t / 0.30), streaks(t, math.atan2(v.co.y, v.co.x)), 1.0)
            o.data.materials.append(SKIN[month])
        return [o]

    def skin_material(month):
        m, nt, n, l, bs = principled(f'persimmon in {month}')
        def over(below, colour, fac):
            x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'
            l.new(fac, x.inputs['Factor']); l.new(below, x.inputs['A']); x.inputs['B'].default_value = (*colour, 1)
            return x.outputs['Result']
        def reckon(op, a, b):
            x = n.new('ShaderNodeMath'); x.operation = op
            for k, y in enumerate((a, b)):
                if isinstance(y, (int, float)): x.inputs[k].default_value = y
                else: l.new(y, x.inputs[k])
            return x.outputs['Value']
        def clouds(scale, detail=5.0):
            return object_space(n, l, noise(n, scale, detail, 0.6)).outputs['Fac']
        def step(value, lo, hi, most=1.0):
            return ramp(n, l, value, [(lo, (0, 0, 0)), (hi, (most,) * 3)]).outputs['Color']
        def specks(scale, reach, share):
            """Small dark points: on `share` of the cells of 1/scale metres, at most `reach` of a cell wide."""
            v = object_space(n, l, n.new('ShaderNodeTexVoronoi')); v.inputs['Scale'].default_value = scale
            lot = n.new('ShaderNodeSeparateColor'); l.new(v.outputs['Color'], lot.inputs['Color'])
            size = reckon('MULTIPLY', reckon('SUBTRACT', share, lot.outputs['Red']), reach / share)
            return reckon('SUBTRACT', size, v.outputs['Distance'])
        attr = n.new('ShaderNodeVertexColor'); attr.layer_name = 'col'
        sep = n.new('ShaderNodeSeparateColor'); l.new(attr.outputs['Color'], sep.inputs['Color'])
        foot, crown, rubbed = (sep.outputs[k] for k in ('Red', 'Green', 'Blue'))
        # the bloom lies in clouds and is rubbed off in streaks
        film = reckon('SUBTRACT', clouds(75.0), reckon('MULTIPLY', reckon('SUBTRACT', rubbed, 0.5), 0.22 if month == 'summer' else 0.13))
        if month == 'summer':
            skin = ramp(n, l, clouds(48.0), [(0.32, (0.128, 0.200, 0.052)), (0.52, (0.175, 0.240, 0.055)), (0.70, (0.225, 0.268, 0.056))]).outputs['Color']
            bloom = step(film, 0.30, 0.64, 0.86)
            skin = over(skin, (0.238, 0.330, 0.188), bloom)
            skin = over(skin, (0.255, 0.275, 0.070), reckon('MULTIPLY', crown, 0.55))
            skin = over(skin, (0.050, 0.050, 0.026), step(specks(330.0, 0.20, 0.30), 0.0, 0.05, 0.8))
            rough = (0.46, 0.64)
        else:
            skin = ramp(n, l, clouds(40.0), [(0.30, (0.500, 0.096, 0.010)), (0.50, (0.560, 0.134, 0.014)), (0.70, (0.600, 0.184, 0.024))]).outputs['Color']
            skin = over(skin, (0.500, 0.072, 0.009), reckon('MULTIPLY', foot, 0.70))
            bloom = reckon('MULTIPLY', step(film, 0.32, 0.72, 0.62), reckon('SUBTRACT', 1.0, reckon('MULTIPLY', foot, 0.75)))
            skin = over(skin, (0.560, 0.232, 0.148), bloom)
            blue = reckon('SUBTRACT', reckon('ADD', clouds(62.0, 6.0), reckon('MULTIPLY', crown, 0.12)), reckon('MULTIPLY', foot, 0.12))
            skin = over(skin, (0.262, 0.182, 0.222), step(blue, 0.50, 0.70, 0.66))
            dots = reckon('ADD', specks(420.0, 0.34, 0.45), reckon('SUBTRACT', reckon('MULTIPLY', foot, 0.13), 0.10))
            skin = over(skin, (0.034, 0.024, 0.022), step(dots, 0.0, 0.07, 0.9))
            rough = (0.40, 0.60)
        l.new(skin, bs.inputs['Base Color'])
        rg = n.new('ShaderNodeMapRange'); l.new(bloom, rg.inputs['Value'])
        rg.inputs['To Min'].default_value, rg.inputs['To Max'].default_value = rough; l.new(rg.outputs['Result'], bs.inputs['Roughness'])
        b = n.new('ShaderNodeBump'); b.inputs['Distance'].default_value = 0.0003 if month == 'summer' else 0.0005
        l.new(clouds(210.0, 3.0), b.inputs['Height']); l.new(b.outputs['Normal'], bs.inputs['Normal'])
        return m
    SKIN = {month: skin_material(month) for month in HALVES}

    # the calyx: two lobes, each used twice: (length, half width, the angle it leaves the disc at and climbs to, how far its tip bends out
    # again, how far the margins roll back, twist)
    LOBES = [(0.0132, 0.0064, 6, 54, -40, 0.0021, 0.16), (0.0124, 0.0061, 2, 32, -14, 0.0018, -0.22)]
    def lobe_point(k, u, v, crease=0.0):
        """A point of lobe k at u (0 at the disc, 1 at its tip) and v (-1 to 1 across), the lobe growing along +X; `crease`: how crumpled."""
        L, W, low, up, out, roll, twist = LOBES[k]
        def lean(q):
            s = min(1.0, q / 0.7)
            return math.radians(low + (up - low) * s * s * (3 - 2 * s) + out * max(0.0, (q - 0.7) / 0.3) ** 2)
        x, z, e = 0.0038, 0.0, lean(u)
        for i in range(24):
            q = lean(u * (i + 0.5) / 24)
            x += L * u / 24 * math.cos(q); z += L * u / 24 * math.sin(q)
        half = W * ((0.54 + 0.46 * math.sin(0.5 * math.pi * u / 0.48)) if u < 0.48 else max(0.0, 1 - ((u - 0.48) / 0.52) ** 2.2))
        w = half * v * (1 - 0.10 * v * v)
        d = -roll * abs(v) ** 2.4 * math.sin(math.pi * min(1.0, 0.12 + 0.88 * u)) * min(1.0, half / W + 0.2) + 0.0005 * (1 - abs(v)) ** 2 * (1 - u)
        if crease:
            vein = max(math.exp(-(((abs(v) - 0.95 * u + 0.20 * q) / 0.035) ** 2)) for q in range(6)) * (1 - abs(v)) ** 0.5
            d += crease * (0.00110 * grain(2.6 * u, 1.9 * v, 5 * k) * abs(v) + 0.00016 * grain(8 * u, 6 * v, 5 * k + 2) - 0.00007 * vein - 0.00014 * math.exp(-((v / 0.06) ** 2)))
        w, d = w * math.cos(twist * u) - d * math.sin(twist * u), w * math.sin(twist * u) + d * math.cos(twist * u)
        return Vector((x - math.sin(e) * d, w, z + math.cos(e) * d))
    def lobe(k, month, high):
        """high: a fine grid, creased and painted; low: seven triangles on its outline and its middle line."""
        if high:
            us, vs = [i / 64 for i in range(65)], [-1 + j / 20 for j in range(41)]
            faces = [[(a, c), (b, c), (b, d), (a, d)] if b < 1 else [(a, c), (1, 0), (a, d)] for a, b in zip(us, us[1:]) for c, d in zip(vs, vs[1:])]
        else:
            m, s = 0.46, 0.82                                       # its middle and its shoulders
            faces = [[(0, -1), (m, -1), (m, 0)], [(0, -1), (m, 0), (0, 1)], [(0, 1), (m, 0), (m, 1)], [(m, -1), (s, -1), (m, 0)],
                     [(m, 0), (s, -1), (s, 1)], [(m, 0), (s, 1), (m, 1)], [(s, -1), (1, 0), (s, 1)]]
        def colour(u, v):
            edge, fleck = abs(v) ** 5, min(1.0, max(0.0, 0.5 + 0.9 * grain(5 * u, 3.5 * v, 7 * k + 1) + 0.6 * grain(13 * u, 9 * v, 7 * k + 3)))
            if month == 'summer':  # green, flushed red toward the margin and the tip, black along the edge
                red = min(1.0, max(0.0, 0.62 * u * u + 0.45 * edge + 0.7 * (fleck - 0.60)))
                c = [a * (1 - red) + b * red for a, b in zip((0.180, 0.222, 0.072), (0.285, 0.090, 0.068))]
                dark = min(1.0, 0.7 * abs(v) ** 14 + 0.7 * min(1.0, max(0.0, 0.5 + 1.1 * grain(12 * u, 9 * v, 7 * k + 5) - 0.86) / 0.12))
                return tuple(a * (1 - dark) + 0.028 * dark for a in c)
            grey = 0.45 * fleck + 0.25 * (1 - u)
            return tuple((a * (1 - grey) + b * grey) * (1 - 0.45 * edge) for a, b in zip((0.046, 0.036, 0.031), (0.112, 0.102, 0.092)))
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new(); col = bm.loops.layers.color.new('col') if high else None
        u0, v0, u1, v1 = half_of(LOBE_UV[k], month); verts, crease = {}, (1.0 if month == 'summer' else 1.6) if high else 0.0
        for face in faces:
            for p in face:
                if p not in verts: verts[p] = bm.verts.new(lobe_point(k, *p, crease))
            for lp, (u, v) in zip(bm.faces.new([verts[p] for p in face]).loops, face):
                lp[uvl].uv = (u0 + (u1 - u0) * (v + 1) / 2, v0 + (v1 - v0) * u)
                if high: lp[col] = (*to_srgb(colour(u, v)), 1.0)
        o = link('lobe', bm); smooth(o)
        if high: o.data.materials.append(CALYX[month])
        return [o]
    CALYX = {'summer': vcol_material('calyx in summer', 0.60, var=0.12, scale=500.0), 'october': vcol_material('calyx in October', 0.62, var=0.16, scale=500.0)}

    WOOD = {'summer': flat_m('stalk in summer', (0.105, 0.088, 0.045), (0.205, 0.165, 0.090), 0.78, 520.0),
            'october': flat_m('stalk in October', (0.052, 0.042, 0.034), (0.135, 0.104, 0.076), 0.84, 520.0)}
    def stalk(month, high):
        """The woody disc and the stalk that rises from it."""
        o = tube('stalk', [(0, 0, 0.0002), (0, 0, 0.0017), (0, 0, NECK)], [0.0052, 0.0019, 0.0015], 28 if high else 4, half_of(STALK_UV, month), cap_top=high)
        if high: o.data.materials.append(WOOD[month])
        return [o]
    THORN = vcol_material('dried style', 0.8, var=0.3, scale=1500.0)
    def style(month, high):
        o = cone('style', (0, 0, -H + 0.0016), (0.0007, 0.0004, -H - 0.0024), 0.00070, 20 if high else 3, half_of(STYLE_UV, month),
                 ((0.090, 0.064, 0.040), (0.018, 0.014, 0.012)) if high else None)
        if high: o.data.materials.append(THORN)
        return [o]

    def units(high):
        out, k = [], 0
        for month in HALVES:
            for part in (body(month, high), lobe(0, month, high), lobe(1, month, high), stalk(month, high), style(month, high)):
                out += slot(part, k); k += 1
        return out
    high, low = join(units(True), NAME + '_high'), join(units(False), NAME)
    EXTRUDE, RAY = 0.0022, 0.0055
    # the calyx lies in the hollow; its lobes stand crosswise, not quite square to one another
    SEAT = Matrix.Translation((0, 0, -0.0006))
    assemble = make_assemble([(0, Matrix()), (3, SEAT), (4, Matrix())]
                             + [(1 + i % 2, SEAT @ Matrix.Rotation(math.radians(a), 4, 'Z')) for i, a in enumerate((4, 91, 186, 272))])

elif kind == 'box_elder':
    # Acer negundo: keys of 4 cm in pairs, each a slender, ribbed nutlet and a wing with one thick, straight margin and one thin, wavy
    # one, its fine veins running over it aslant; between the two a notch. The two of a pair hang down like the legs of a compass,
    # 40 to 60 degrees apart. The pairs stand in tiers, crosswise, along thin stalks that hang from last year's twigs, two or three
    # stalks from one bud, 10 to 20 cm long. Two skins in one picture: June's in its left half, a paler, yellower green than the
    # leaves; autumn's in its right half, straw to brown, the nutlets grey and shrunken. One shape fits both.
    from mathutils import noise as perlin
    NAME = 'box_elder_samaras'
    L = 0.042                                                       # a key, from the stalk to the wing's tip (m)
    HALVES = {'june': 0.0, 'autumn': 0.5}
    KEY_UV = [(0.010 + 0.162 * k, 0.420, 0.164 + 0.162 * k, 0.990) for k in range(3)]
    STALK_UV = (0.010, 0.300, 0.490, 0.400)
    # the outline off a photographed key: (along, sideways), in shares of its length, down the thick outer margin and the thin inner one;
    # and the low's, which leaves out the notch: the joint, the wing where it is widest, its blunt tip
    OUTER = [(-0.01, 0.020), (0.035, 0.038), (0.146, 0.072), (0.29, 0.093), (0.428, 0.096), (0.589, 0.128), (0.731, 0.146), (0.862, 0.118), (0.955, 0.056), (1.0, -0.016)]
    INNER = [(-0.01, 0.000), (0.075, -0.026), (0.193, -0.060), (0.32, -0.044), (0.385, -0.004), (0.49, -0.044), (0.60, -0.093), (0.718, -0.124), (0.84, -0.127), (0.94, -0.092), (1.0, -0.016)]
    LOW = [[(-0.012, 0.033), (0.085, -0.036)], [(0.765, 0.152), (0.790, -0.136)], [(0.968, 0.056), (0.968, -0.086)]]
    # the three keys: (June: how far flushed with red, how green), (autumn: how brown), the wave of the margin, a phase
    KEYS = [((0.00, 0.0), 0.05, 0.9, 0.0), ((0.30, 0.5), 0.45, 1.4, 2.3), ((0.08, 0.9), 0.95, 1.1, 4.1)]

    def half_of(uv, month):
        return (uv[0] + HALVES[month], uv[1], uv[2] + HALVES[month], uv[3])

    def along(line, t):
        """The line through these points at t, smooth (cubic, its slopes from the neighbours)."""
        i = max(0, min(len(line) - 2, sum(1 for p in line if p[0] <= t) - 1))
        (a, p), (b, q) = line[i], line[i + 1]
        def slope(k):
            j, m = max(0, k - 1), min(len(line) - 1, k + 1)
            return (line[m][1] - line[j][1]) / (line[m][0] - line[j][0])
        h = b - a; u = min(1.0, max(0.0, (t - a) / h)); u2, u3 = u * u, u * u * u
        return (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * h * slope(i) + (3 * u2 - 2 * u3) * q + (u3 - u2) * h * slope(i + 1)

    def chord(side, t):
        """The low's outline at t, its outer (0) or inner (1) line, straight from corner to corner."""
        c = [r[side] for r in LOW]
        (a, p), (b, q) = (c[0], c[1]) if t < c[1][0] else (c[1], c[2])
        return p + (q - p) * (t - a) / (b - a)

    def grain(x, y, z=0.0):
        return perlin.noise(Vector((x, y, z)))                      # about -0.6 to 0.6

    def step(x, a, b):
        x = min(1.0, max(0.0, (x - a) / (b - a)))
        return x * x * (3 - 2 * x)

    BOW = [(-0.01, 0.0), (0.40, 0.030), (0.77, 0.044), (1.0, 0.010)]     # out of its plane: it bows, and its tip turns back

    def key_uv(k, month, t, x):
        u0, v0, u1, v1 = half_of(KEY_UV[k], month)
        return (u0 + (u1 - u0) * (0.153 - x) / 0.290, v1 - (v1 - v0) * (t + 0.015) / 0.985)

    def key_high(k, month):
        """A fine grid a little wider than the low, raised and painted: nutlet, thick margin, veins; what lies outside the key's own
        outline, the notch above all, is dark, as the gaps of a bunch are."""
        (flush, green), brown, wave, ph = KEYS[k]
        dry = month == 'autumn'
        nt, ns = 300, 96
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new(); col = bm.loops.layers.color.new('col')
        rows, paint = [], []
        for i in range(nt + 1):
            t = -0.02 + 1.0 * i / nt
            a, b = along(OUTER, t), min(along(INNER, t), along(OUTER, t) - 0.004)
            x0, x1 = chord(0, t) + 0.012, chord(1, t) - 0.012
            row, shades = [], []
            for j in range(ns + 1):
                x = x0 + (x1 - x0) * j / ns
                s = min(1.0, max(0.0, (a - x) / (a - b))); q = 1 - 2 * s; edge = s * (a - b)          # q: 1 at the outer margin, -1 at the inner
                off = max(0.0, x - a, b - x, 0.8 * (t - 0.985))                                       # how far outside the key
                wing = step(t + 0.05 * q, 0.35, 0.43)
                # the nutlet, plump in June, shrunken between its ribs in autumn; six ribs run together at both ends of it
                plump = math.sqrt(max(0.0, 1 - ((t - 0.195) / 0.225) ** 2)) * math.sqrt(max(0.0, 1 - q * q))
                crook = 0.12 * grain(9 * t, 2 * q, ph) + 0.06 * grain(23 * t, 5 * q, ph + 3)
                rib = max(math.exp(-(((q + crook - (n - 2.5) / 2.9) / (0.055 if dry else 0.045)) ** 2)) for n in range(6)) * min(1.0, 1.6 * plump) * (1 - wing)
                rise = (0.040 if dry else 0.052) * plump + (0.0085 if dry else 0.0034) * rib
                # the thick margin, a cord that thins out toward the tip
                cord = math.exp(-(((edge - 0.014) / 0.013) ** 2)) * step(t, 0.05, 0.3) * (1 - 0.85 * step(t, 0.74, 0.97))
                rise += 0.013 * cord
                # the wing's veins leave it aslant, steep at first, fork, and run out toward the thin margin
                run = t - 0.150 * (1 - (1 - s) ** 2.1) + 0.0075 * grain(6 * t, 4 * s, ph + 7) + 0.0034 * grain(21 * t, 8 * s, ph)
                line = max(abs(math.sin(math.pi * 47 * run)) ** 1.7, 0.75 * step(s, 0.35, 0.8) * abs(math.cos(math.pi * 47 * run)) ** 2.2)
                line = min(1.0, line * (0.55 + 0.9 * max(0.0, grain(15 * run, 3.2 * s, ph + 5) + 0.35))) * step(s, 0.05, 0.16) * wing
                rise += (0.0028 if dry else 0.0015) * line + wave * 0.0085 * wing * s * s * math.sin(19 * t + 3 * s + ph) + 0.004 * wing * grain(5 * t, 3 * s, ph + 11)
                row.append((bm.verts.new((x * L, (along(BOW, t) + rise) * L, -t * L)), t, x))
                shades.append((*to_srgb(colour(dry, flush, green, brown, ph, t, s, q, rib, cord, line, wing, off)), 1.0))
            rows.append(row); paint.append(shades)
        for i in range(nt):
            for j in range(ns):
                at = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                f = bm.faces.new([rows[a][b][0] for a, b in at])
                for lp, (a, b) in zip(f.loops, at):
                    lp[uvl].uv = key_uv(k, month, rows[a][b][1], rows[a][b][2]); lp[col] = paint[a][b]
        o = link('key high', bm); smooth(o)
        o.data.materials.append(SKIN[month])
        return [o]

    def blend(a, b, f):
        return [p + (q - p) * f for p, q in zip(a, b)]

    def colour(dry, flush, green, brown, ph, t, s, q, rib, cord, line, wing, off):
        cloud, fine = 0.5 + 0.8 * grain(6 * t, 5 * s, ph + 17), 0.5 + 0.8 * grain(30 * t, 21 * s, ph + 23)
        if dry:
            blade = [c * (0.80 + 0.32 * line) for c in blend((0.500, 0.385, 0.225), (0.330, 0.205, 0.100), min(1.0, max(0.0, brown + 0.45 * (cloud - 0.5))))]
            nut = blend([c * (0.78 + 0.35 * fine) for c in (0.215, 0.150, 0.105)], (0.400, 0.300, 0.205), 0.75 * rib)
            margin, scorch, burnt = (0.270, 0.150, 0.080), (0.235, 0.120, 0.058), 0.55 * step(t, 0.90, 1.0) * cloud
        else:
            blade = [c * (0.90 + 0.16 * line) for c in blend((0.290, 0.322, 0.058), (0.212, 0.272, 0.047), min(1.0, max(0.0, green * 0.8 + 0.5 * (cloud - 0.5))))]
            nut = blend([c * (0.88 + 0.22 * fine) for c in (0.180, 0.218, 0.052)], (0.242, 0.278, 0.074), 0.6 * rib)
            margin, scorch, burnt = (0.252, 0.258, 0.052), (0.300, 0.140, 0.050), min(1.0, flush * (0.35 + 0.9 * step(s, 0.55, 1.0) + 0.7 * step(t, 0.80, 1.0)) * (0.5 + cloud))
        c = blend(blend(blend(nut, blade, wing), margin, 0.75 * cord), scorch, burnt * wing)
        # each key hangs from between the wings of the tier above: its nutlet lies in their shade
        shade = (0.72 + 0.28 * step(t, 0.05, 0.50)) * (1 - 0.62 * step(off, 0.002, 0.028))
        return tuple(min(1.0, max(0.0, p * shade)) for p in c)

    def key_low(k, month):
        """Four triangles on the low's outline."""
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new()
        vs = [[(bm.verts.new((x * L, along(BOW, t) * L, -t * L)), t, x) for t, x in r] for r in LOW]
        for (a, b), (d, c) in zip(vs, vs[1:]):
            f = bm.faces.new([p[0] for p in (a, b, c, d)])
            for lp, (_, t, x) in zip(f.loops, (a, b, c, d)):
                lp[uvl].uv = key_uv(k, month, t, x)
        o = link('key', bm); smooth(o)
        return [o]
    SKIN = {'june': vcol_material('key in June', 0.64, var=0.07, scale=900.0), 'autumn': vcol_material('key in autumn', 0.72, var=0.10, scale=900.0)}

    STEM = 0.05                                                    # the piece of stalk the picture shows (m); stretched to length
    WOOD = {'june': flat_m('stalk in June', (0.115, 0.135, 0.042), (0.205, 0.165, 0.070), 0.65, 260.0),
            'autumn': flat_m('stalk in autumn', (0.115, 0.070, 0.042), (0.235, 0.155, 0.095), 0.75, 260.0)}
    def stalk(month, high):
        o = tube('stalk', [(0, 0, -STEM), (0, 0, 0)], [0.00062, 0.00062] if high else [0.00078, 0.00078], 20 if high else 3, half_of(STALK_UV, month), cap_top=False)
        if high: o.data.materials.append(WOOD[month])
        return [o]

    def units(high):
        out, k = [], 0
        for month in HALVES:
            for part in (*((key_high if high else key_low)(n, month) for n in range(3)), stalk(month, high)):
                out += slot(part, k); k += 1
        return out
    high, low = join(units(True), NAME + '_high'), join(units(False), NAME)
    EXTRUDE, RAY = 0.0040, 0.0085

    # the bunch: two stalks from one bud: where each bends down beside the twig, its first tier, its last, how many keys hang on each
    # tier, the way the first one faces
    rnd = random.Random(11)
    CHAINS = [((0.004, 0.003, -0.012), (0.007, 0.005, -0.046), (0.004, 0.004, -0.126), (4, 4, 4, 4, 4), 20),
              ((-0.006, -0.005, -0.009), (-0.013, -0.011, -0.050), (-0.017, -0.013, -0.090), (3, 4, 3), 65)]
    DOWN = Vector((0, 0, -1))
    places, span = [], []
    for _, first, last, tiers, turn in CHAINS:
        first, last = Vector(first), Vector(last)
        for i, count in enumerate(tiers):
            tier, end = first.lerp(last, i / (len(tiers) - 1)), i == len(tiers) - 1
            for n in range(count):
                # two pairs to a tier, across from each other, each tier crosswise to the one above
                yaw = math.radians(turn + 90 * i + 180 * (n // 2) + rnd.uniform(-22, 22)); hand = 1 if n % 2 else -1
                away, side = Vector((math.cos(yaw), math.sin(yaw), 0)), Vector((-math.sin(yaw), math.cos(yaw), 0)) * hand
                lean, spread, twist = (math.radians(rnd.uniform(*r)) for r in ((5, 15) if end else (10, 25), (12, 24) if end else (17, 31), (-22, 22)))
                fall = DOWN * math.cos(lean) + away * math.sin(lean)
                z = -(fall * math.cos(spread) + side * math.sin(spread)); x = side * math.cos(spread) - fall * math.sin(spread)
                M = (Matrix.Translation(tier + away * 0.0028 + DOWN * rnd.uniform(0.0, 0.007)) @ Matrix((x, z.cross(x), z)).transposed().to_4x4()
                     @ Matrix.Rotation(twist, 4, 'Z') @ Matrix.Scale(rnd.uniform(0.88, 1.1), 4))
                places.append((rnd.choice((0, 0, 1, 1, 2)), M))
                span += [M @ Vector((across * L, along(BOW, t) * L, -t * L)) for r in LOW for t, across in r]
    # a fruit hangs from the middle of its box: there the stalks leave the twig
    top = Vector([(min(p[a] for p in span) + max(p[a] for p in span)) / 2 for a in (0, 1)] + [0.0])
    for bend, first, last, _, _ in CHAINS:
        for a, b in ((top, top + Vector(bend)), (top + Vector(bend), Vector(first)), (Vector(first), Vector(last))):
            d = a - b
            places.append((3, Matrix.Translation(a) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((1, 1, d.length / STEM, 1))))
    assemble = make_assemble(places)

else:
    raise SystemExit(f'unknown kind {kind}')

bake_and_export(high, low, NAME, SIZE, EXTRUDE, RAY, OUT,
                'scripts/bake_tree_fruit.py: procedural high, authored low (no decimation), Cycles bake',
                before_export=assemble, ao=globals().get('AO'))
