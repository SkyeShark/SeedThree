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


def vein_wing_material(label, blade, vein, rough):
    """A samara wing: blade colour, lighter veins from the 'vein' vertex colour, a waxy sheen."""
    m, nt, n, l, bs = principled(label)
    attr = n.new('ShaderNodeVertexColor'); attr.layer_name = 'vein'
    sep = n.new('ShaderNodeSeparateColor'); l.new(attr.outputs['Color'], sep.inputs['Color'])
    nz = noise(n, 22.0, 3.0, 0.5)
    tone = ramp(n, l, nz.outputs['Fac'], [(0.3, tuple(c * 0.85 for c in blade)), (0.7, blade)])
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    l.new(sep.outputs['Red'], mix.inputs['Factor']); l.new(tone.outputs['Color'], mix.inputs['A'])
    mix.inputs['B'].default_value = (*vein, 1)
    l.new(mix.outputs['Result'], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = rough
    return m


def samara_wing(L, W, high, uv_rect, droop=0.004, curl=0.0018):
    """One samara wing along +X from x=0 (the nutlet's edge), in the XZ plane (+Z up), the upper margin a straight
    thickened rib and the lower margin the broad rounded blade. high: a dense displaced grid carrying the veins (and a
    'vein' vertex colour); low: a strip of 6 quads on the same outline."""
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
                    v = vval[a][b]; lp[col] = (v, v, v, 1.0)
    else:
        ts = [0.0, 0.2, 0.42, 0.6, 0.76, 0.9, 1.0]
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

else:
    raise SystemExit(f'unknown kind {kind}')

bake_and_export(high, low, NAME, SIZE, EXTRUDE, RAY, OUT,
                'scripts/bake_tree_fruit.py: procedural high, authored low (no decimation), Cycles bake',
                before_export=assemble)
