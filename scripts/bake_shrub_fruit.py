"""Shrub fruit: a detailed high, an authored low drawn on it, and a bake (Blender 5.x, Cycles on the GPU).

    blender -b --factory-startup --python scripts/bake_shrub_fruit.py -- juniper|bilberry|raspberry [--size 512]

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
  remesh) into one surface; five reflexed sepals and a stalk on top; red, darker in the crevices.
The low is never decimated: it is a lat-long lathe fitted ring by ring to the high's own profile, with the stalk and
sepals as simple tubes and strips. Base colour, tangent-space normal (OpenGL, +Y) and roughness are baked from the
high onto the low, empty texels are filled from the baked ones, and the maps are embedded in the GLB.
"""
import bpy, bmesh, math, random, sys, json, pathlib
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
kind = argv[0] if argv else 'juniper'
SIZE = int(argv[argv.index('--size') + 1]) if '--size' in argv else 512
NAME = {'bilberry': 'bilberry_berry', 'juniper': 'juniper_berry', 'raspberry': 'raspberry_cluster'}[kind]
random.seed(719)
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'fruits'
OUT.mkdir(parents=True, exist_ok=True)

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
try:  # the bake's shading runs on the GPU (OptiX, else CUDA)
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for dev in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = dev
            prefs.get_devices()
            if any(d.type == dev for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == dev
                scene.cycles.device = 'GPU'
                print('[fruit] Cycles on', dev)
                break
        except TypeError:
            continue
except Exception as e:  # no GPU: Cycles bakes on the CPU
    print('[fruit] GPU setup failed, CPU bake:', e)
scene.cycles.samples = 64


def link(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o


def smooth(o):
    for p in o.data.polygons:
        p.use_smooth = True


# ---- materials of the high -------------------------------------------------------------------------------------
def principled(label):
    m = bpy.data.materials.new(label)
    m.use_nodes = True
    nt = m.node_tree
    return m, nt, nt.nodes, nt.links, nt.nodes.get('Principled BSDF')


def noise(n, scale, detail=4.0, rough=0.55):
    t = n.new('ShaderNodeTexNoise')
    t.inputs['Scale'].default_value = scale
    t.inputs['Detail'].default_value = detail
    t.inputs['Roughness'].default_value = rough
    return t


def ramp(n, l, fac, stops):
    r = n.new('ShaderNodeValToRGB')
    els = r.color_ramp.elements
    while len(els) < len(stops):
        els.new(0.5)
    for e, (pos, col) in zip(els, stops):
        e.position = pos
        e.color = (*col, 1) if len(col) == 3 else col
    l.new(fac, r.inputs['Fac'])
    return r


def bloom_skin(label, under, bloom, cover, rough_under, rough_bloom, crown=None):
    """Waxy fruit skin: a dark under-colour patchily covered by a matte whitish bloom (noise-driven)."""
    m, nt, n, l, bs = principled(label)
    nz = noise(n, 9.0, 5.0, 0.6)
    fine = noise(n, 90.0, 2.0, 0.5)
    mix_n = n.new('ShaderNodeMath'); mix_n.operation = 'MULTIPLY_ADD'
    l.new(nz.outputs['Fac'], mix_n.inputs[0]); mix_n.inputs[1].default_value = 0.8
    l.new(fine.outputs['Fac'], mix_n.inputs[2])
    # cover: the share of the skin under bloom
    mask = ramp(n, l, mix_n.outputs['Value'], [(0.92 - cover * 0.5, (0, 0, 0)), (1.08 - cover * 0.5, (1, 1, 1))])
    col = n.new('ShaderNodeMix'); col.data_type = 'RGBA'
    l.new(mask.outputs['Color'], col.inputs['Factor'])
    col.inputs['A'].default_value = (*under, 1); col.inputs['B'].default_value = (*bloom, 1)
    rgh = n.new('ShaderNodeMapRange')
    l.new(mask.outputs['Color'], rgh.inputs['Value'])
    rgh.inputs['To Min'].default_value = rough_under; rgh.inputs['To Max'].default_value = rough_bloom
    out_col, out_rgh = col.outputs['Result'], rgh.outputs['Result']
    if crown:  # the calyx crown: a vertex-colour mask (1 in the sunken disc, 0.5 on the rim)
        attr = n.new('ShaderNodeVertexColor'); attr.layer_name = 'crown'
        sep = n.new('ShaderNodeSeparateColor'); l.new(attr.outputs['Color'], sep.inputs['Color'])
        disc = ramp(n, l, sep.outputs['Red'], [(0.0, (0, 0, 0)), (0.6, (0, 0, 0)), (0.8, (1, 1, 1))])
        rim = ramp(n, l, sep.outputs['Red'], [(0.2, (0, 0, 0)), (0.45, (1, 1, 1)), (0.7, (0, 0, 0))])
        c2 = n.new('ShaderNodeMix'); c2.data_type = 'RGBA'
        l.new(rim.outputs['Color'], c2.inputs['Factor']); l.new(out_col, c2.inputs['A'])
        c2.inputs['B'].default_value = (*crown['rim'], 1)
        c3 = n.new('ShaderNodeMix'); c3.data_type = 'RGBA'
        l.new(disc.outputs['Color'], c3.inputs['Factor']); l.new(c2.outputs['Result'], c3.inputs['A'])
        c3.inputs['B'].default_value = (*crown['disc'], 1)
        out_col = c3.outputs['Result']
    l.new(out_col, bs.inputs['Base Color'])
    l.new(out_rgh, bs.inputs['Roughness'])
    return m


def flat(label, dark, light, rough, scale=14.0):
    m, nt, n, l, bs = principled(label)
    nz = noise(n, scale, 4.0, 0.55)
    r = ramp(n, l, nz.outputs['Fac'], [(0.3, dark), (0.7, light)])
    l.new(r.outputs['Color'], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = rough
    return m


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


# ---- shared geometry ----------------------------------------------------------------------------------------------
def lathe(name, rings, segments, uv_rect, closed_top=True, closed_bottom=True):
    """A closed lathe round +Z with lat-long UVs. rings: [(radius, z), ...] from the bottom to the top (the first and
    last are the poles when closed). uv_rect = (u0, v0, u1, v1)."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new()
    u0, v0, u1, v1 = uv_rect
    n = len(rings)
    # arc length along the profile for v, so the texels spread evenly down the fruit
    acc = [0.0]
    for i in range(1, n):
        (ra, za), (rb, zb) = rings[i - 1], rings[i]
        acc.append(acc[-1] + math.hypot(rb - ra, zb - za))
    vt = [v0 + (v1 - v0) * a / acc[-1] for a in acc]
    grid = []
    for i, (r, z) in enumerate(rings):
        pole = (i == 0 and closed_bottom) or (i == n - 1 and closed_top)
        if pole:
            grid.append([bm.verts.new((0, 0, z))])
        else:
            grid.append([bm.verts.new((r * math.cos(2 * math.pi * j / segments), r * math.sin(2 * math.pi * j / segments), z)) for j in range(segments)])

    def face(vs, uvs):
        f = bm.faces.new(vs)
        for lp, uv in zip(f.loops, uvs):
            lp[uvl].uv = uv
    for i in range(n - 1):
        a, b = grid[i], grid[i + 1]
        for j in range(segments):
            ja, jb = j, (j + 1) % segments
            ua, ub = u0 + (u1 - u0) * j / segments, u0 + (u1 - u0) * (j + 1) / segments
            if len(a) == 1:
                face([a[0], b[jb], b[ja]], [((ua + ub) / 2, vt[i]), (ub, vt[i + 1]), (ua, vt[i + 1])])
            elif len(b) == 1:
                face([a[ja], a[jb], b[0]], [(ua, vt[i]), (ub, vt[i]), ((ua + ub) / 2, vt[i + 1])])
            else:
                face([a[ja], a[jb], b[jb], b[ja]], [(ua, vt[i]), (ub, vt[i]), (ub, vt[i + 1]), (ua, vt[i + 1])])
    o = link(name, bm)
    smooth(o)
    return o


def tube(name, pts, radius, sides, uv_rect, cap_top=True):
    """A thin tube along pts (bottom to top), lat-long UVs in uv_rect, capped at the top."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new()
    u0, v0, u1, v1 = uv_rect
    rings = []
    for k, p in enumerate(pts):
        t = Vector(pts[min(k + 1, len(pts) - 1)]) - Vector(pts[max(k - 1, 0)])
        t.normalize()
        a = Vector((1, 0, 0)) if abs(t.x) < 0.9 else Vector((0, 1, 0))
        b1 = t.cross(a).normalized(); b2 = t.cross(b1).normalized()
        rad = radius[k] if isinstance(radius, (list, tuple)) else radius
        rings.append([bm.verts.new(Vector(p) + (b1 * math.cos(2 * math.pi * j / sides) + b2 * math.sin(2 * math.pi * j / sides)) * rad) for j in range(sides)])
    for k in range(len(rings) - 1):
        for j in range(sides):
            jb = (j + 1) % sides
            f = bm.faces.new([rings[k][j], rings[k][jb], rings[k + 1][jb], rings[k + 1][j]])
            ua, ub = u0 + (u1 - u0) * j / sides, u0 + (u1 - u0) * (j + 1) / sides
            va, vb = v0 + (v1 - v0) * k / (len(rings) - 1), v0 + (v1 - v0) * (k + 1) / (len(rings) - 1)
            for lp, uv in zip(f.loops, [(ua, va), (ub, va), (ub, vb), (ua, vb)]):
                lp[uvl].uv = uv
    if cap_top:
        f = bm.faces.new(rings[-1])
        for lp in f.loops:
            lp[uvl].uv = (u1 - 0.002, v1 - 0.002)
    o = link(name, bm)
    smooth(o)
    return o


def blade(name, base_angle, z, r0, length, width, droop, segs, uv_rect):
    """A sepal: a tapering strip leaving the receptacle at base_angle; droop < 0 curls it back up (reflexed)."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new()
    u0, v0, u1, v1 = uv_rect
    ca, sa = math.cos(base_angle), math.sin(base_angle)
    rows = []
    for i in range(segs + 1):
        t = i / segs
        r = r0 + length * t
        h = z - droop * t * t
        w = width * math.sin(math.pi * min(0.999, 0.15 + 0.85 * t)) * (1 - 0.55 * t)
        cx, cy = r * ca, r * sa
        rows.append([bm.verts.new((cx + sa * w, cy - ca * w, h)), bm.verts.new((cx - sa * w, cy + ca * w, h))])
    for i in range(segs):
        f = bm.faces.new([rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]])
        va, vb = v0 + (v1 - v0) * i / segs, v0 + (v1 - v0) * (i + 1) / segs
        for lp, uv in zip(f.loops, [(u0, va), (u1, va), (u1, vb), (u0, vb)]):
            lp[uvl].uv = uv
    o = link(name, bm)
    smooth(o)
    return o


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    return o


def sphere_high(r, rz, seg=128, rings=96):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * r, v.co.y * r, v.co.z * rz))
    return bm


def wobble(bm, amp, freq, seed):
    rnd = random.Random(seed)
    ph = [rnd.uniform(0, 6.283) for _ in range(6)]
    for v in bm.verts:
        n = v.co.normalized()
        w = (math.sin(freq * n.x + ph[0]) * math.sin(freq * n.y + ph[1]) + math.sin(freq * 1.3 * n.z + ph[2]) * 0.6) * amp
        v.co += n * w


# ---- the fruits -----------------------------------------------------------------------------------------------------
BODY_UV = (0.0, 0.2, 1.0, 1.0)     # the fruit's skin: lat-long over the top four fifths
lows, highs = [], []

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
tris = sum(len(p.vertices) - 2 for p in low.data.polygons)
print(f'[fruit] {NAME}: low {tris} triangles, high {sum(len(p.vertices) - 2 for p in high.data.polygons)}')

# ---- bake -------------------------------------------------------------------------------------------------------------
def uv_mask(obj, size):
    """Texels whose centres fall inside the low's UV triangles (row 0 = v 0, as Blender stores pixels)."""
    me = obj.data
    uvd = me.uv_layers.active.data
    mask = np.zeros((size, size), dtype=bool)
    for poly in me.polygons:
        uv = [np.array(uvd[i].uv[:]) * size for i in poly.loop_indices]
        for k in range(1, len(uv) - 1):
            t = np.array([uv[0], uv[k], uv[k + 1]])
            x0, y0 = np.floor(t.min(0)).astype(int); x1, y1 = np.ceil(t.max(0)).astype(int)
            x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, size), min(y1, size)
            if x1 <= x0 or y1 <= y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
            def edge(a, b):
                return (b[0] - a[0]) * (gy - a[1]) - (b[1] - a[1]) * (gx - a[0])
            e0, e1, e2 = edge(t[0], t[1]), edge(t[1], t[2]), edge(t[2], t[0])
            inside = ((e0 >= 0) & (e1 >= 0) & (e2 >= 0)) | ((e0 <= 0) & (e1 <= 0) & (e2 <= 0))
            mask[y0:y1, x0:x1] |= inside
    return mask


COVER = uv_mask(low, SIZE)
mat = bpy.data.materials.new(NAME + '_baked')
mat.use_nodes = True
mat.use_backface_culling = False  # the sepals are single blades
low.data.materials.clear(); low.data.materials.append(mat)
nt = mat.node_tree; n = nt.nodes; l = nt.links; bs = n.get('Principled BSDF')
bs.inputs['Metallic'].default_value = 0.0
images = {}
for label, btype in [('base_color', 'DIFFUSE'), ('normal', 'NORMAL'), ('roughness', 'ROUGHNESS')]:
    im = bpy.data.images.new(f'{NAME}_{label}', SIZE, SIZE, alpha=True)
    im.generated_color = (0, 0, 0, 0)
    if label != 'base_color':
        im.colorspace_settings.name = 'Non-Color'
    tex = n.new('ShaderNodeTexImage'); tex.image = im
    for nd in n:
        nd.select = False
    tex.select = True; n.active = tex
    bpy.ops.object.select_all(action='DESELECT')
    high.select_set(True); low.select_set(True)
    bpy.context.view_layer.objects.active = low
    kw = dict(type=btype, use_selected_to_active=True, cage_extrusion=EXTRUDE, max_ray_distance=RAY, margin=2)
    if btype == 'DIFFUSE':
        kw['pass_filter'] = {'COLOR'}
    bpy.ops.object.bake(**kw)
    # fill every texel the bake didn't reach from the ones it did (push-pull), so no mip ever averages in black
    px = np.array(im.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)
    cov = COVER.astype(np.float32)
    levels = [(px[:, :, :3] * cov[:, :, None], cov)]
    while levels[-1][1].shape[0] > 1:
        c, w = levels[-1]
        h = c.shape[0] // 2
        levels.append((c.reshape(h, 2, h, 2, 3).sum((1, 3)), w.reshape(h, 2, h, 2).sum((1, 3))))
    col = levels[-1][0] / max(float(levels[-1][1].max()), 1e-6)
    for c, w in reversed(levels[:-1]):
        up = np.repeat(np.repeat(col, 2, 0), 2, 1)
        col = np.where((w > 0)[:, :, None], c / np.maximum(w, 1e-6)[:, :, None], up)
    px[:, :, :3] = np.where(cov[:, :, None] > 0, px[:, :, :3], col)
    px[:, :, 3] = 1.0
    im.pixels = px.ravel().tolist()
    im.pack()
    images[label] = float(cov.mean())
    if label == 'base_color':
        l.new(tex.outputs['Color'], bs.inputs['Base Color'])
    elif label == 'roughness':
        l.new(tex.outputs['Color'], bs.inputs['Roughness'])
    else:
        nm = n.new('ShaderNodeNormalMap'); l.new(tex.outputs['Color'], nm.inputs['Color'])
        l.new(nm.outputs['Normal'], bs.inputs['Normal'])
    print(f'[fruit] baked {label}: the low covers {cov.mean() * 100:.1f}% of the texels; the rest filled from them')

high.hide_render = True
bpy.ops.object.select_all(action='DESELECT')
low.select_set(True)
bpy.context.view_layer.objects.active = low
bpy.ops.export_scene.gltf(filepath=str(OUT / (NAME + '.glb')), export_format='GLB', use_selection=True,
                          export_normals=True, export_texcoords=True, export_yup=True, export_materials='EXPORT')
report = {
    'asset': NAME,
    'source': 'scripts/bake_shrub_fruit.py: procedural high, authored lathe low (no decimation), Cycles bake',
    'triangles': tris,
    'dimensionsMeters': [round(x, 5) for x in low.dimensions],
    'maps': list(images), 'mapSize': SIZE,
    'bakeCoverage': {k: round(v, 3) for k, v in images.items()},
}
(OUT / (NAME + '.json')).write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps(report))
