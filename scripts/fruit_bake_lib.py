"""Shared parts of the fruit bakes (Blender 5.x): geometry helpers for authored lows and procedural highs, the
high-to-low bake on the GPU, the fill of every texel the low doesn't cover, and the GLB export with embedded maps.
Used by scripts/bake_shrub_fruit.py and scripts/bake_tree_fruit.py.
"""
import bpy, bmesh, math, random, json
import numpy as np
from mathutils import Vector

scene = bpy.context.scene


def setup():
    """An empty scene with Cycles on the GPU (OptiX, else CUDA)."""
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



def bake_and_export(high, low, name, size, extrude, ray, out_dir, source, before_export=None, ao=None):
    """Bake base colour, normal and roughness from `high` onto `low` (selected-to-active), fill the texels the low
    doesn't cover from the ones it does, and export `low` as <out_dir>/<name>.glb with the maps embedded, plus
    <name>.json. `before_export(low)` may rebuild the baked low first (copies of a baked part sharing its UVs: a fruit
    cluster); it returns the object to export, or a list: the fruit and its other forms, each a mesh of its own.
    ao = {'distance': m, 'power': p}: also bake the high's ambient occlusion within that distance and multiply it (raised
    to p) into the base colour, so a cluster baked onto one surface keeps the crevices between its pieces. Returns the
    report."""
    SIZE, NAME, EXTRUDE, RAY, OUT = size, name, extrude, ray, out_dir
    COVER = uv_mask(low, SIZE)
    mat = bpy.data.materials.new(NAME + '_baked')
    mat.use_nodes = True
    mat.use_backface_culling = False  # the sepals are single blades
    low.data.materials.clear(); low.data.materials.append(mat)
    nt = mat.node_tree; n = nt.nodes; l = nt.links; bs = n.get('Principled BSDF')
    bs.inputs['Metallic'].default_value = 0.0
    images = {}
    ao_map = None
    if ao:
        try:
            bpy.context.scene.world.light_settings.distance = ao.get('distance', 0.05)
        except Exception as e:
            print('[fruit] AO distance not set:', e)
        im = bpy.data.images.new(f'{NAME}_ao', SIZE, SIZE, alpha=True)
        im.generated_color = (0, 0, 0, 0)
        im.colorspace_settings.name = 'Non-Color'
        tex = n.new('ShaderNodeTexImage'); tex.image = im
        for nd in n:
            nd.select = False
        tex.select = True; n.active = tex
        bpy.ops.object.select_all(action='DESELECT')
        high.select_set(True); low.select_set(True)
        bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type='AO', use_selected_to_active=True, cage_extrusion=EXTRUDE, max_ray_distance=RAY, margin=2)
        a = np.array(im.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)
        ao_map = np.where(a[:, :, 3] > 0.5, a[:, :, 0], 1.0) ** ao.get('power', 1.0)
        n.remove(tex)
        print(f'[fruit] baked ambient occlusion within {ao.get("distance", 0.05) * 100:.0f} cm: mean {ao_map[COVER].mean():.2f}')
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
        # fill every texel the bake didn't reach from the ones it did (push-pull), so no mip ever averages in black: a
        # texel counts only where the low covers it AND a ray found the high (a miss keeps the image's clear black)
        px = np.array(im.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)
        if label == 'base_color' and ao_map is not None:
            px[:, :, :3] *= ao_map[:, :, None]
        missed = COVER & (px[:, :, 3] < 0.5)
        cov = (COVER & ~missed).astype(np.float32)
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
        print(f'[fruit] baked {label}: the low covers {COVER.mean() * 100:.1f}% of the texels, rays missed the high on '
              f'{missed.mean() * 100:.2f}%; those and the rest filled from the hits')

    high.hide_render = True
    made = before_export(low) if before_export else low
    low, *forms = made if isinstance(made, (list, tuple)) else (made,)
    tris = sum(len(p.vertices) - 2 for p in low.data.polygons)
    bpy.ops.object.select_all(action='DESELECT')
    for o in (low, *forms):
        o.select_set(True)
    bpy.context.view_layer.objects.active = low
    bpy.ops.export_scene.gltf(filepath=str(OUT / (NAME + '.glb')), export_format='GLB', use_selection=True,
                              export_normals=True, export_texcoords=True, export_yup=True, export_materials='EXPORT')
    report = {
        'asset': NAME,
        'source': source,
        'triangles': tris,
        'dimensionsMeters': [round(x, 5) for x in low.dimensions],
        **({'otherForms': {o.name: {'triangles': sum(len(p.vertices) - 2 for p in o.data.polygons), 'dimensionsMeters': [round(x, 5) for x in o.dimensions]}
                           for o in forms}} if forms else {}),
        'maps': list(images), 'mapSize': SIZE,
        'bakeCoverage': {k: round(v, 3) for k, v in images.items()},
    }
    (OUT / (NAME + '.json')).write_text(json.dumps(report, indent=2) + '\n', newline='\n')
    print(json.dumps(report))
    return report
