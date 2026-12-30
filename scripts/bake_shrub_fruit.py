"""Shrub fruit: a detailed high, an authored low drawn on it, and a bake (Blender 5.x, Cycles on the GPU).

    blender -b --factory-startup --python scripts/bake_shrub_fruit.py -- juniper|bilberry|raspberry|spicebush [--size 512]

(--factory-startup keeps user add-ons out of the background run; point BLENDER_USER_RESOURCES at an empty folder so
the factory preferences never touch your own.)

Writes assets/fruits/<name>.glb (metres, Y up, the stalk tip on top and the fruit hanging below it, as
core/fruit.js expects) and <name>.json (the triangle count, size and maps).

The high is built from the fruit's own parts:
- juniper (Juniperus communis): a near-sessile cone on a 1 mm stalk, its apex marked by three shallow sutures that
  meet in a three-pointed star; blue-black under a patchy whitish bloom;
- bilberry (Vaccinium myrtillus): a slightly flattened sphere whose apex carries the persistent calyx crown, a raised
  ring round a sunken purple disc; dusty blue bloom; a short curved stalk;
- raspberry (Rubus idaeus): ~90 drupelets set in a golden-angle spiral over a rounded-cone receptacle, fused (voxel
  remesh) into one surface; five reflexed sepals and a stalk on top; red, darker in the crevices;
- spicebush (Lindera benzoin): a bunch of three glossy ovals, 9 by 6.6 mm, on short stalks that thicken toward the
  berry, from a knob of brown bud scales on the bark. Two skins side by side in one picture: green as in June in its left half,
  scarlet with fine dark dots as in September in its right half, 0.5 further in u.
The low is never decimated: it is a lat-long lathe fitted ring by ring to the high's own profile, with the stalk and
sepals as simple tubes and strips. Base colour, tangent-space normal (OpenGL, +Y) and roughness are baked from the
high onto the low, empty texels are filled from the baked ones, and the maps are embedded in the GLB.
"""
import bpy, bmesh, math, random, sys, pathlib
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from fruit_bake_lib import (setup, link, smooth, principled, noise, ramp, bloom_skin, flat, lathe, tube, blade, join,
                            sphere_high, wobble, bake_and_export)

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
kind = argv[0] if argv else 'juniper'
SIZE = int(argv[argv.index('--size') + 1]) if '--size' in argv else 512
NAME = {'bilberry': 'bilberry_berry', 'juniper': 'juniper_berry', 'raspberry': 'raspberry_cluster', 'spicebush': 'spicebush_berries'}[kind]
random.seed(719)
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'fruits'
OUT.mkdir(parents=True, exist_ok=True)
setup()


def drupelet_skin(label):
    """Raspberry: glossy red drupelets, darker and matte down in the crevices between them (AO-driven)."""
    m, nt, n, l, bs = principled(label)
    ao = n.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.0012; ao.samples = 16
    nz = noise(n, 30.0, 3.0, 0.5)
    tone = ramp(n, l, nz.outputs['Fac'], [(0.35, (0.50, 0.018, 0.04)), (0.75, (0.70, 0.05, 0.07))])
    col = n.new('ShaderNodeMix'); col.data_type = 'RGBA'
    cav = ramp(n, l, ao.outputs['AO'], [(0.25, (0, 0, 0)), (0.75, (1, 1, 1))])
    l.new(cav.outputs['Color'], col.inputs['Factor'])
    col.inputs['A'].default_value = (0.16, 0.004, 0.012, 1)
    l.new(tone.outputs['Color'], col.inputs['B'])
    rg = n.new('ShaderNodeMapRange')
    l.new(cav.outputs['Color'], rg.inputs['Value'])
    rg.inputs['To Min'].default_value = 0.75; rg.inputs['To Max'].default_value = 0.38
    l.new(col.outputs['Result'], bs.inputs['Base Color'])
    l.new(rg.outputs['Result'], bs.inputs['Roughness'])
    return m


GREEN = flat('living stalk', (0.06, 0.12, 0.02), (0.20, 0.27, 0.06), 0.8)


# ---- the fruits -----------------------------------------------------------------------------------------------------
BODY_UV = (0.0, 0.2, 1.0, 1.0)     # the fruit's skin: lat-long over the top four fifths
lows, highs = [], []
bunch = None                        # a bunch: built from the baked parts before the export

if kind == 'juniper':
    R, RZ = 0.0042, 0.0040
    skin = bloom_skin('cone skin', (0.020, 0.040, 0.120), (0.20, 0.30, 0.50), 0.50, 0.35, 0.78)
    bm = sphere_high(R, RZ)
    wobble(bm, 0.00004, 7.0, 3)
    for v in bm.verts:  # three sutures meeting at the apex (the bottom pole) in a three-pointed star
        n = v.co.normalized()
        polar = math.acos(max(-1.0, min(1.0, -n.z)))
        if polar < 0.8:
            phi = math.atan2(n.y, n.x)
            g = 0.0
            for k in range(3):
                d = (phi - k * 2 * math.pi / 3 + math.pi) % (2 * math.pi) - math.pi
                g = max(g, math.exp(-(d / 0.10) ** 2))
            fall = (1 - polar / 0.8) ** 1.2 * min(1.0, polar / 0.06)
            v.co -= n * 0.00022 * g * fall
    body = link('cone', bm); body.data.materials.append(skin); smooth(body)
    stalk = tube('stalk high', [(0, 0, RZ * 0.92), (0, 0, RZ + 0.0007), (0, 0, RZ + 0.0013)], [0.0009, 0.0006, 0.0005], 12, (0, 0, 1, 1))
    stalk.data.materials.append(GREEN)
    highs = [body, stalk]
    prof = [(math.sin(math.pi * k / 7) * R, -math.cos(math.pi * k / 7) * RZ) for k in range(8)]
    lows.append(lathe('cone low', prof, 9, BODY_UV))
    lows.append(tube('stalk low', [(0, 0, RZ * 0.9), (0, 0, RZ + 0.0013)], [0.0009, 0.0005], 5, (0.02, 0.02, 0.4, 0.16)))
    EXTRUDE, RAY = 0.0004, 0.0012

elif kind == 'bilberry':
    R, RZ = 0.0040, 0.0037
    skin = bloom_skin('berry skin', (0.012, 0.012, 0.040), (0.085, 0.095, 0.24), 0.50, 0.32, 0.74,
                      crown={'rim': (0.05, 0.05, 0.10), 'disc': (0.30, 0.07, 0.20)})
    bm = sphere_high(R, RZ)
    wobble(bm, 0.00003, 6.0, 5)
    col = bm.loops.layers.color.new('crown')
    for v in bm.verts:  # the persistent calyx crown at the apex (bottom pole): a raised rim round a sunken disc
        n = v.co.normalized()
        polar = math.acos(max(-1.0, min(1.0, -n.z)))
        rim = math.exp(-((polar - 0.30) / 0.055) ** 2)
        disc = max(0.0, 1 - polar / 0.25)
        v.co += n * (0.00024 * rim - 0.00032 * disc ** 0.7)
    for f in bm.faces:
        for lp in f.loops:
            n = lp.vert.co.normalized()
            polar = math.acos(max(-1.0, min(1.0, -n.z)))
            val = 1.0 if polar < 0.24 else (0.5 if polar < 0.36 else 0.0)
            lp[col] = (val, val, val, 1.0)
    body = link('berry', bm); body.data.materials.append(skin); smooth(body)
    pts = [(0, 0, RZ * 0.9), (0.0003, 0, RZ + 0.0015), (0.0009, 0.0002, RZ + 0.003), (0.0010, 0.0003, RZ + 0.0045)]
    stalk = tube('stalk high', pts, [0.0007, 0.00038, 0.00034, 0.00032], 12, (0, 0, 1, 1))
    stalk.data.materials.append(flat('stalk', (0.10, 0.12, 0.03), (0.30, 0.20, 0.08), 0.78))
    highs = [body, stalk]
    prof = [(math.sin(math.pi * k / 7) * R, -math.cos(math.pi * k / 7) * RZ) for k in range(8)]
    lows.append(lathe('berry low', prof, 9, BODY_UV))
    lows.append(tube('stalk low', [(0, 0, RZ * 0.88), (0.0003, 0, RZ + 0.0015), (0.0010, 0.0003, RZ + 0.0045)], [0.0007, 0.00038, 0.00032], 4, (0.02, 0.02, 0.4, 0.16)))
    EXTRUDE, RAY = 0.0005, 0.0014

elif kind == 'spicebush':
    LONG, WIDE, STALK = 0.0092, 0.0066, 0.0042          # a ripe berry and its stalk (m); the preset draws June's a little smaller
    SKINS = {'june': 0.0, 'september': 0.5}             # where each skin's half of the picture begins
    A_UV, B_UV, STALK_UV, KNOB_UV = (0.012, 0.56, 0.488, 0.995), (0.012, 0.11, 0.488, 0.54), (0.012, 0.01, 0.24, 0.09), (0.27, 0.01, 0.488, 0.09)

    def shifted(uv, skin):
        return (uv[0] + SKINS[skin], uv[1], uv[2] + SKINS[skin], uv[3])

    def in_metres(n, l, tex):
        l.new(n.new('ShaderNodeTexCoord').outputs['Object'], tex.inputs['Vector'])
        return tex

    def berry_skin(label, dark, light, dots, cover, scar):
        """A waxy skin in two tones of one colour, set with fine dots; at the end the scar of the flower (vertex colour)."""
        m, nt, n, l, bs = principled(label)
        def over(below, colour, fac):
            x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'
            l.new(fac, x.inputs['Factor']); l.new(below, x.inputs['A']); x.inputs['B'].default_value = (*colour, 1)
            return x.outputs['Result']
        tone = ramp(n, l, in_metres(n, l, noise(n, 210.0, 3.0, 0.55)).outputs['Fac'], [(0.32, dark), (0.66, light)]).outputs['Color']
        pores = in_metres(n, l, n.new('ShaderNodeTexVoronoi')); pores.inputs['Scale'].default_value = 1250.0
        tone = over(tone, dots, ramp(n, l, pores.outputs['Distance'], [(0.13, (cover,) * 3), (0.24, (0, 0, 0))]).outputs['Color'])
        attr = n.new('ShaderNodeVertexColor'); attr.layer_name = 'scar'
        tone = over(tone, scar, attr.outputs['Color'])
        l.new(tone, bs.inputs['Base Color'])
        rough = n.new('ShaderNodeMapRange'); l.new(in_metres(n, l, noise(n, 420.0, 4.0, 0.6)).outputs['Fac'], rough.inputs['Value'])
        rough.inputs['To Min'].default_value = 0.22; rough.inputs['To Max'].default_value = 0.36
        l.new(rough.outputs['Result'], bs.inputs['Roughness'])
        return m

    SKIN = {'june': berry_skin('green berry', (0.108, 0.222, 0.017), (0.158, 0.300, 0.028), (0.185, 0.320, 0.055), 0.35, (0.060, 0.050, 0.022)),
            'september': berry_skin('red berry', (0.350, 0.006, 0.017), (0.480, 0.011, 0.026), (0.120, 0.003, 0.009), 0.75, (0.210, 0.110, 0.055))}

    def plain(label, dark, light, rough, scale):
        m, nt, n, l, bs = principled(label)
        l.new(ramp(n, l, in_metres(n, l, noise(n, scale, 4.0, 0.55)).outputs['Fac'], [(0.32, dark), (0.68, light)]).outputs['Color'], bs.inputs['Base Color'])
        bs.inputs['Roughness'].default_value = rough
        return m
    LIVE = {'june': plain('stalk in June', (0.115, 0.205, 0.030), (0.175, 0.285, 0.055), 0.55, 700.0),
            'september': plain('stalk in September', (0.085, 0.120, 0.032), (0.150, 0.180, 0.060), 0.62, 700.0)}
    SCALES = plain('bud scales', (0.045, 0.030, 0.019), (0.130, 0.092, 0.058), 0.85, 1500.0)

    def berry(high, uv, seed=0):
        """An oval hanging from the origin down -Z; its low a lathe of seven sides, five rings."""
        a, b = WIDE / 2, LONG / 2
        if not high:
            k = 1.04                                    # seven sides as wide on the average as the round they stand for
            return lathe('berry low', [(a * k * math.sin(t), -b - b * k * math.cos(t)) for t in (0, 0.63, math.pi / 2, math.pi - 0.63, math.pi)], 7, uv)
        bm = sphere_high(a, b, 128, 96); wobble(bm, 0.00005, 3.1, seed); wobble(bm, 0.000012, 23.0, seed + 1)
        col = bm.loops.layers.color.new('scar'); polar = {}
        for v in bm.verts:
            r = math.hypot(v.co.x, v.co.y); polar[v] = r if v.co.z < 0 else 1.0
            if v.co.z < 0:                              # a small dimple at the end, the scar standing in it
                v.co.z += 0.00016 * math.exp(-(r / 0.0008) ** 2) - 0.00012 * math.exp(-(r / 0.00028) ** 2)
        for f in bm.faces:
            for lp in f.loops:
                x = max(0.0, min(1.0, (0.00042 - polar[lp.vert]) / 0.00016)); lp[col] = (x, x, x, 1.0)
        for v in bm.verts:
            v.co.z -= b
        o = link('berry high', bm); smooth(o)
        return o

    def stalk(high, uv):
        """From the origin down -Z, twice as thick where it widens into the cup under the berry."""
        pts, rad = [(0, 0, 0.0002), (0, 0, -STALK * 0.62), (0, 0, -STALK * 0.86), (0, 0, -STALK - 0.0003)], [0.00055, 0.00066, 0.00112, 0.00124]
        return tube('stalk', pts, rad, 24, uv) if high else tube('stalk low', [pts[0], pts[3]], [0.00066, 0.00126], 3, uv, cap_top=False)

    def knob(high, uv):
        if not high:
            return lathe('knob low', [(0.0, -0.0010), (0.00145, 0.0002), (0.0, 0.0009)], 4, uv)
        bm = sphere_high(0.0014, 0.0010, 64, 48); wobble(bm, 0.00022, 5.0, 7); wobble(bm, 0.00008, 13.0, 9)
        o = link('knob high', bm); smooth(o)
        return o

    # each part baked by itself, 5 cm from the next, in both skins
    k = 0
    for skin in SKINS:
        for make, mat in ((lambda hi, s=skin: berry(hi, shifted(A_UV, s), 3), SKIN[skin]), (lambda hi, s=skin: berry(hi, shifted(B_UV, s), 11), SKIN[skin]),
                          (lambda hi, s=skin: stalk(hi, shifted(STALK_UV, s)), LIVE[skin]), (lambda hi, s=skin: knob(hi, shifted(KNOB_UV, s)), SCALES)):
            hi, lo = make(True), make(False)
            hi.data.materials.append(mat)
            for o, side in ((hi, highs), (lo, lows)):
                o.data.transform(Matrix.Translation((0.05 * k, 0, 0))); side.append(o)
            k += 1
    EXTRUDE, RAY = 0.0006, 0.0016

    def bunch(baked):
        """Three berries in June's skin round the knob: (its picture, turned toward, leaning out by, stalk, size)."""
        mat, parts = baked.data.materials[0], []
        bpy.data.objects.remove(baked, do_unlink=True)
        for uv, yaw, lean, reach, size in ((A_UV, 12, 56, 1.0, 1.0), (B_UV, 138, 61, 0.82, 0.93), (A_UV, 262, 44, 1.12, 0.97)):
            out = Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(-lean), 4, 'Y')
            s, o = stalk(False, STALK_UV), berry(False, uv)
            s.data.transform(out @ Matrix.Diagonal((1, 1, reach, 1)))
            o.data.transform(out @ Matrix.Translation((0, 0, -STALK * reach)) @ Matrix.Rotation(math.radians(yaw * 1.7), 4, 'Z') @ Matrix.Scale(size, 4))
            parts += [s, o]
        # the whole is hung from the middle of its bounds: the knob goes there, and the stalks' feet with it
        pts = [v.co for o in parts for v in o.data.vertices]
        mid = [(min(p[i] for p in pts) + max(p[i] for p in pts)) / 2 for i in (0, 1)]
        for o in parts[::2]:
            for v in o.data.vertices[:3]:
                v.co.x += mid[0]; v.co.y += mid[1]
        parts.append(knob(False, KNOB_UV)); parts[-1].data.transform(Matrix.Translation((mid[0], mid[1], 0)))
        whole = join(parts, NAME)
        whole.data.materials.clear(); whole.data.materials.append(mat)
        return whole

else:  # raspberry
    H, RB = 0.0175, 0.0088

    def prof_r(t):  # t 0 = the rounded tip (bottom), 1 = the flat base under the calyx (top)
        return RB * (1 - (1 - t) ** 1.6) ** 0.65 * (1 - 0.25 * t ** 8)  # a rounded thimble, widest near the top

    def prof_z(t):
        return -H * 0.55 + H * t
    skin = drupelet_skin('drupelets')
    parts = []
    core = [(prof_r(k / 39) * 0.92, prof_z(k / 39)) for k in range(40)]  # the receptacle: solid right under the drupelets
    N = 92
    for i in range(N):
        t = 0.035 + 0.94 * (i + 0.5) / N
        a = i * math.radians(137.508)
        r, z = prof_r(t), prof_z(t)
        dr = (prof_r(min(1, t + 0.01)) - prof_r(max(0, t - 0.01))) / 0.02
        nrm = Vector((H * math.cos(a), H * math.sin(a), -dr)).normalized()
        c = Vector((r * math.cos(a), r * math.sin(a), z))
        size = 0.00145 * random.uniform(0.92, 1.08) * (0.82 + 0.18 * math.sin(math.pi * min(1, t * 1.1)))
        sb = bmesh.new()
        bmesh.ops.create_uvsphere(sb, u_segments=16, v_segments=12, radius=size)
        for v in sb.verts:  # each drupelet a little longer along its outward normal
            v.co += nrm * v.co.dot(nrm) * 0.12
            v.co += c
        parts.append(link('drupelet', sb))
    parts.append(lathe('receptacle', core, 24, (0, 0, 1, 1)))
    body = join(parts, 'raspberry')
    rm = body.modifiers.new('fuse', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = 0.00016
    bpy.ops.object.modifier_apply(modifier=rm.name)
    sm = body.modifiers.new('soften', 'SMOOTH'); sm.factor = 0.5; sm.iterations = 4
    bpy.ops.object.modifier_apply(modifier=sm.name)
    body.data.materials.clear(); body.data.materials.append(skin); smooth(body)
    top = prof_z(1.0)
    sepal_mat = flat('sepal', (0.07, 0.14, 0.03), (0.22, 0.32, 0.08), 0.82)
    sepals_h = []
    for j in range(5):
        s = blade('sepal high', j * 2 * math.pi / 5 + 0.3, top + 0.0004, 0.0016, 0.0052, 0.0016, -0.0030, 12, (0, 0, 1, 1))
        sl = s.modifiers.new('thick', 'SOLIDIFY'); sl.thickness = 0.00016
        bpy.ops.object.select_all(action='DESELECT'); s.select_set(True); bpy.context.view_layer.objects.active = s
        bpy.ops.object.modifier_apply(modifier=sl.name)
        s.data.materials.append(sepal_mat); sepals_h.append(s)
    ped = [(0, 0, top - 0.0004), (0.0004, 0, top + 0.004), (0.0016, 0.0004, top + 0.008), (0.0030, 0.0008, top + 0.012)]
    stalk = tube('stalk high', ped, [0.0011, 0.0008, 0.0007, 0.00065], 14, (0, 0, 1, 1))
    stalk.data.materials.append(GREEN)
    highs = [body, stalk] + sepals_h
    # the low body: a lathe fitted ring by ring to the fused high (just inside the drupelets' tops)
    verts = np.array([v.co[:] for v in body.data.vertices])
    rad = np.hypot(verts[:, 0], verts[:, 1])
    zmin, zmax = verts[:, 2].min(), verts[:, 2].max()
    rings_n = 15
    prof = [(0.0, float(zmin) + 0.0002)]
    for k in range(1, rings_n - 1):
        z = zmin + (zmax - zmin) * (1 - math.cos(math.pi * k / (rings_n - 1))) / 2
        sel = np.abs(verts[:, 2] - z) < (zmax - zmin) / rings_n * 0.6
        rmax = rad[sel].max() if sel.any() else 0.0
        prof.append((float(rmax) * 0.93, float(z)))
    prof.append((0.0, float(zmax) - 0.0002))
    lows.append(lathe('raspberry low', prof, 18, BODY_UV))
    for j in range(5):
        lows.append(blade('sepal low', j * 2 * math.pi / 5 + 0.3, top + 0.0004, 0.0016, 0.0052, 0.0016, -0.0030, 3,
                          (0.45 + 0.1 * j, 0.02, 0.53 + 0.1 * j, 0.17)))
    lows.append(tube('stalk low', ped, [0.0011, 0.0008, 0.0007, 0.00065], 5, (0.02, 0.02, 0.42, 0.17)))
    EXTRUDE, RAY = 0.0011, 0.0030

high = join(highs, NAME + '_high') if len(highs) > 1 else highs[0]
low = join(lows, NAME)
print(f'[fruit] {NAME}: low {sum(len(p.vertices) - 2 for p in low.data.polygons)} triangles, '
      f'high {sum(len(p.vertices) - 2 for p in high.data.polygons)}')
bake_and_export(high, low, NAME, SIZE, EXTRUDE, RAY, OUT,
                'scripts/bake_shrub_fruit.py: procedural high, authored lathe low (no decimation), Cycles bake', before_export=bunch)
