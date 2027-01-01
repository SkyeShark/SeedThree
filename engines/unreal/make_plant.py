"""Makes a SeedThree plant an asset of an Unreal project: one static mesh with every level of detail of the plant's .glb, the last of
them its octahedral impostor, and the materials and textures they are drawn with.

In the editor: Tools > Execute Python Script, this file, where it lies in the pack. For a pack that lies elsewhere, in the console:
    py "<this file>" "<the pack's folder>"

Everything goes to /Game/SeedThree. Run again, it brings the same assets up to date. It needs Unreal Engine 5.7 or newer.
"""

import hashlib
import json
import math
import os
import re
import struct
import sys
import tempfile
import zlib
from array import array
from itertools import permutations, product

import unreal

CONTENT = '/Game/SeedThree'  # with a folder for each plant

# Where the file's axes x, y and z point in an imported mesh. glTF is right-handed with y up, Unreal left-handed with z up, and its glTF
# importer swaps y and z. That is what the script expects. It compares each import with the file, though, and if a version of Unreal does it
# in another way, it takes the way that fits (axes_of).
GLTF_AXES = ((1, 0, 0), (0, 0, 1), (0, 1, 0))

# Leaves in Unreal's light. Its two-sided foliage sends light through a leaf by a rule of its own, so the light that SeedThree lets through is
# shared out: this much of it goes into the subsurface colour, this much joins the base colour; and the third number is the specular. They come
# nearest to SeedThree's light, on real crowns under suns and from sides of every kind, for
ONE_LEAF = (2.25, 0, 0.5)  # a leaf close by, lit by its own lean
MANY_LEAVES = (2.75, 0.3, 0.15)  # leaves of every lean seen as one, lit by the crown's normal: farther off, on cards that picture twigs, on the impostor
OWN_LIGHT = (1, 0, 0.5)  # leaves whose light has numbers of its own: a yucca's blades, the spines of a cactus

# How a level hands over to the next. Unreal's own fade between two LODs shows the next one whole for a picture before it begins, cuts both by
# dots that stand still on the screen, and goes by where the camera was up to a second ago. So the materials do it, pixel by pixel: from this
# share of the next level's distance on that gets more and more of the pixels, and at its distance it has them all. The mesh holds both
# levels meanwhile (steps_of).
HAND_OVER = 0.9

ASSETS = unreal.get_editor_subsystem(unreal.EditorAssetSubsystem)
MESHES = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
MATERIALS = unreal.MaterialEditingLibrary
TOOLS = unreal.AssetToolsHelpers.get_asset_tools()


def make_plant(pack):
    """Makes the assets of the plant in this folder, and returns its static mesh."""
    if not hasattr(unreal.MaterialProperty, 'MP_MATERIAL_ATTRIBUTES'):
        raise RuntimeError('This needs Unreal Engine 5.7 or newer: older ones let no script connect the depth of the impostor')
    if MESHES is None:
        raise RuntimeError('This needs the whole editor: a commandlet (-run=pythonscript) has no tools for static meshes. '
                           'Without a window: UnrealEditor-Cmd <project> -ExecutePythonScript="<this file>" -unattended -RenderOffscreen')
    found = [file for file in os.listdir(pack) if file.endswith('_impostor.json')]
    if len(found) != 1:
        raise RuntimeError(f'{pack} is not the folder of one SeedThree plant: that holds one file whose name ends in _impostor.json')
    with open(os.path.join(pack, found[0]), encoding='utf-8') as file:
        plant = json.load(file)
    if plant['format'] != 'seedthree-impostor' or plant['version'] != 2:
        raise RuntimeError(f'{found[0]} is of a kind that this script does not know')
    name = found[0][:-len('_impostor.json')]
    folder = f'{CONTENT}/{name}'
    gltf, data = read_glb(os.path.join(pack, plant['model']))
    levels, sink = levels_of(gltf, plant)
    plant['center'] = [c + s for c, s in zip(plant['center'], sink)]

    with tempfile.TemporaryDirectory() as temp, unreal.ScopedSlowTask(4, f'SeedThree: {name}') as task:
        task.make_dialog()
        task.enter_progress_frame(1, 'Materials')
        impostor = material_of('M_SeedThree_Impostor', impostor_graph, temp)
        other = material_of('M_SeedThree_Plant', plant_graph, temp)

        task.enter_progress_frame(1, 'Textures')
        materials = {f'{name}_impostor': instance(f'{name}_impostor', folder, impostor)}
        for index in sorted({part['material'] for _, parts in levels for part in parts}):
            wearers = [part for _, parts in levels for part in parts if part['material'] == index]
            made = part_instance(gltf, data, gltf['materials'][index], wearers, folder, other, temp)
            materials[gltf['materials'][index]['name']] = made
        atlases = {'Albedo': picture(os.path.join(pack, plant['albedo']), folder, True, atlas=True),
                   'NormalDepth': picture(os.path.join(pack, plant['normalDepth']), folder, False, atlas=True)}

        task.enter_progress_frame(1, 'Levels of detail')
        x, y, z = (high - low for low, high in zip(*box_of(gltf['accessors'], levels[0][1])))
        steps = steps_of([at for at, _ in levels] + plant['distances'][-1:], math.hypot(x, x, z, z, y) / 2)
        file, low, high = write_levels(os.path.join(temp, f'{name}.glb'), gltf, data, plant, levels, steps, sink, f'{name}_impostor')
        meshes = [import_level(mesh, materials) for mesh in imported(file, f'{folder}/import', unreal.StaticMesh, len(steps))]
        axes, scale = axes_of(meshes[0], low, high)
        far = impostor_numbers(plant, axes, scale)
        set_instance(materials[f'{name}_impostor'], far, atlases)

        task.enter_progress_frame(1, 'Static mesh')
        path = f'{folder}/{name}'
        mesh = ASSETS.load_asset(path) if ASSETS.does_asset_exist(path) else ASSETS.duplicate_loaded_asset(meshes[0], path)
        MESHES.remove_lods(mesh)
        for i, step in enumerate(meshes):
            if MESHES.set_lod_from_static_mesh(mesh, i, step, 0, True) != i:
                raise RuntimeError(f'Unreal did not take LOD {i} of {name}')
        MESHES.remove_collisions(mesh)  # (the importer's own is a box around the whole crown)
        # A LOD shows from where the plant looks this large: the mesh's own sphere as a share of the picture's height, at its distance
        # through a lens of 50 degrees, for which the file's distances are meant. The materials measure from the middle of the same sphere.
        ball = mesh.get_bounds()
        sizes = [ball.sphere_radius / (at * scale * math.tan(math.radians(25))) for at, _ in steps[1:]]
        MESHES.set_lod_screen_sizes(mesh, [max(1.0, 2 * sizes[0])] + sizes)  # (the nearest LOD's own is never asked for)
        for made in materials.values():
            set_instance(made, {'Middle': (ball.origin.x, ball.origin.y, ball.origin.z), 'Centre': far['Centre'], 'Size': far['Size']}, {})
        build = MESHES.get_lod_build_settings(mesh, 0)
        build.distance_field_resolution_scale = 1  # (the shape of the plant for Lumen and for the shade of a sky, from its nearest level)
        MESHES.set_lod_build_settings(mesh, 0, build)
        ASSETS.delete_directory(f'{folder}/import')
        ASSETS.save_directory(CONTENT)
    unreal.log(f'SeedThree: made {path} with {len(levels) + 1} levels of detail')
    return mesh


# ---- the files of the pack ----

def read_glb(path):
    """The JSON of a .glb, and its data."""
    with open(path, 'rb') as file:
        glb = file.read()
    length = struct.unpack_from('<I', glb, 12)[0]
    return json.loads(glb[20:20 + length]), glb[28 + length:]


def levels_of(gltf, plant):
    """The levels before the impostor, nearest first: the metres from the camera from which each shows, and the glTF primitives it is made
    of. And how far the plant stands off the file's origin: it sinks a little into the ground."""
    nodes, at = gltf['nodes'], plant['distances']
    where = {node.get('name'): i for i, node in enumerate(nodes)}

    def parts(i):
        own = gltf['meshes'][nodes[i]['mesh']]['primitives'] if 'mesh' in nodes[i] else []
        return own + [part for child in nodes[i].get('children', []) for part in parts(child)]

    # (a level whose range is empty is never shown)
    levels = [(at[i], parts(where[level])) for i, level in enumerate(plant['nodes'][:-1]) if at[i] < at[i + 1]]
    root = next((node for node in nodes if where[plant['nodes'][0]] in node.get('children', [])), {})
    return levels, root.get('translation') or root.get('matrix', [0] * 16)[12:15]


def box_of(accessors, parts):
    """The lower and the upper corner of a box around these primitives."""
    ends = [accessors[part['attributes']['POSITION']] for part in parts]
    return [min(a['min'][k] for a in ends) for k in range(3)], [max(a['max'][k] for a in ends) for k in range(3)]


def steps_of(at, reach):
    """The LODs of the static mesh, nearest first: the metres from which Unreal is to show each, and the levels it holds, each with two
    distances: at the first it has none of the pixels, at the second all (none: it has them everywhere). at: from where each level shows,
    the impostor last. reach: how far from the plant's middle the corner of a box around it can be, whichever way it is turned.

    So Unreal changes from LOD to LOD where both look alike, outside of every hand-over. That holds for all its ways to measure: a single
    plant goes by its sphere; an instanced mesh by the larger one around its box, up to 1.6 times as far away; and foliage by the near side
    of each copy's box and the average size of all copies, of which one can be 0.85 to 1.15 times. A plant that is wide for its distances,
    most of them shrubs, needs more room for that: it keeps a level somewhat longer, a quarter at the most."""
    at, last = list(at), len(at) - 1

    def gone(level):
        """From where on no pixel needs the level before this one any more."""
        return max(1.02 * at[level], 1.15 * (at[level] - 0.7 * reach))

    steps = [(0, [(0,)])]  # (the nearest level has LOD 0 for itself: Lumen takes the plant's shape from that)
    for level in range(last):
        room = max(gone(level) / 0.85 + 1.03 * reach, 1.5 * gone(level)) / HAND_OVER
        at[level + 1] = max(at[level + 1], min(room, 1.25 * at[level + 1]))
        here, there = at[level], at[level + 1]
        begins = max(HAND_OVER * there, (here + there) / 2)
        # (each level comes well before its first pixel, and goes after its last)
        start = min(gone(level), (here + begins) / 2) if level else max(min(0.8 * (begins - reach), begins / 1.75), there / 50)
        steps.append((start, [(level, there, begins), (level + 1, begins, there)]))
    return steps + [(gone(last), [(last,)])]


def numbers_of(gltf, data, index):
    """The numbers of an accessor, one after the other (bytes stand for 0 to 1), and how many of them belong together."""
    accessor = gltf['accessors'][index]
    view, width = gltf['bufferViews'][accessor['bufferView']], {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[accessor['type']]
    code, one = {5126: ('f', 1), 5121: ('B', 255), 5123: ('H', 65535)}[accessor['componentType']]
    numbers, start = array(code), view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
    numbers.frombytes(data[start:start + accessor['count'] * width * numbers.itemsize])
    return numbers if one == 1 else array('f', [n / one for n in numbers]), width


def stand_crossed(gltf, data, part):
    """Whether these leaves are pairs of cards, the second across the first. Each lit by its own lean, one would be bright and the other dark."""
    xyz, _ = numbers_of(gltf, data, part['attributes']['POSITION'])
    corners = [xyz[at:at + 3] for at in range(0, min(len(xyz), 60 * 24), 3)]

    def card(at):
        """Of a card's four corners: their middle, how large it is, and what stands upright on it."""
        a, b, c, d = corners[at:at + 4]
        u, v = [q - p for p, q in zip(a, c)], [q - p for p, q in zip(b, d)]
        return [sum(p) / 4 for p in zip(a, b, c, d)], math.hypot(*u), (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])

    pairs = [(card(at), card(at + 4)) for at in range(0, len(corners) - 7, 8)]
    crossed = [math.dist(m, n) < 0.05 * size and abs(sum(p * q for p, q in zip(f, g))) < 0.3 * math.hypot(*f) * math.hypot(*g)
               for (m, size, f), (n, _, g) in pairs]
    return sum(crossed) > len(crossed) / 2


def write_levels(path, gltf, data, plant, levels, steps, sink, impostor):
    """A .glb of the geometry alone for Unreal's importer: one mesh for each LOD with all parts of the levels it holds, the impostor's a quad.
    Returns the file, and the corners of the nearest level's box in it."""
    source, data, accessors, views = data, bytearray(data), [dict(a) for a in gltf['accessors']], list(gltf['bufferViews'])
    for i in {part['attributes']['POSITION'] for _, parts in levels for part in parts}:
        accessor = accessors[i]
        start = views[accessor['bufferView']].get('byteOffset', 0) + accessor.get('byteOffset', 0)
        xyz = array('f', bytes(data[start:start + 12 * accessor['count']]))
        for k in range(3):
            xyz[k::3] = array('f', [v + sink[k] for v in xyz[k::3]])
        data[start:start + 12 * accessor['count']] = xyz.tobytes()
        accessor.update({end: [v + s for v, s in zip(accessor[end], sink)] for end in ('min', 'max')})

    def add(values, kind, width, code, **bounds):
        """More numbers at the end of the data; returns their accessor."""
        data.extend(bytes(-len(data) % 4))
        views.append({'buffer': 0, 'byteOffset': len(data), 'byteLength': len(values) * values.itemsize})
        data.extend(values.tobytes())
        accessors.append({'bufferView': len(views) - 1, 'componentType': code, 'count': len(values) // width, 'type': kind, **bounds})
        return len(accessors) - 1

    def colored(part):
        """The primitive with its vertex colours as PlantSurface.hlsl reads them. Unreal keeps those of a mesh as sRGB and hands a material what
        it keeps, 0.73 for a 0.5: so they go in the other way round. Alpha it leaves alone; that of needles and spines is the number of their card."""
        attributes, share = part['attributes'], 'byShare' in gltf['materials'][part['material']].get('extras', {})
        if not share and 'COLOR_0' not in attributes:
            return part
        count = accessors[attributes['POSITION']]['count']
        colors, width = numbers_of(gltf, source, attributes['COLOR_0']) if 'COLOR_0' in attributes else (array('f', [1] * 3 * count), 3)
        rgba = array('f')
        for v in range(count):
            rgba.extend([c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in colors[v * width:v * width + 3]])
            rgba.append(v // 4 % 61 / 60 if share else colors[v * width + 3] if width == 4 else 1)
        return {**part, 'attributes': {**attributes, 'COLOR_0': add(rgba, 'VEC4', 4, 5126)}}

    def ranged(part, *distances):
        """The primitive with the two distances of its level (steps_of) at every vertex, in a second pair of texture coordinates: plus 1000,
        which no place in a picture is, so that HandOver.hlsl knows a level that stays by its lower numbers."""
        attributes, distances = part['attributes'], tuple(1000 + metres for metres in distances) or (0, 0)
        if (attributes['POSITION'], distances) not in ranges:
            count = accessors[attributes['POSITION']]['count']
            ranges[attributes['POSITION'], distances] = add(array('f', distances * count), 'VEC2', 2, 5126)
        return {**part, 'attributes': {**attributes, 'TEXCOORD_1': ranges[attributes['POSITION'], distances]}}

    # The quad across the plant's sphere, cut into 16 x 16: while a shadow map is drawn it takes on the plant's shape (with 8 x 8 an arm of a
    # cactus fell between the vertices, and stood in the shade of its own plant). Its texture coordinates tell the shader which vertex it moves.
    # The last four are a strip up its middle that is there in shadow maps alone, for the trunk (the shader knows it by u + 2).
    # Here in the file it stands small, within the nearest level: Unreal measures foliage by a sphere around all LODs, and with the quad at its
    # full size that one would be 1.4 times as large as the plant's, and all levels would change so much farther away.
    low, high = box_of(accessors, levels[0][1])
    cuts, middle, half = 16, [(a + b) / 2 for a, b in zip(low, high)], [(b - a) / 4 for a, b in zip(low, high)]
    corners = [(column / cuts, row / cuts) for row in range(cuts + 1) for column in range(cuts + 1)]
    strip = [(0.4375, 0), (0.5625, 0), (0.4375, 0.5625), (0.5625, 0.5625)]
    spots = [n for u, v in corners + strip for n in (middle[0] + (2 * u - 1) * half[0], middle[1] + (2 * v - 1) * half[1], middle[2])]
    faces, last = array('H'), len(corners)
    for a in (row * (cuts + 1) + column for row in range(cuts) for column in range(cuts)):
        faces.extend([a, a + 1, a + cuts + 2, a, a + cuts + 2, a + cuts + 1])
    faces.extend([last, last + 1, last + 3, last, last + 3, last + 2])
    corners += [(u + 2, v) for u, v in strip]
    quad = {'attributes': {
        'POSITION': add(array('f', spots), 'VEC3', 3, 5126, min=[m - h for m, h in zip(middle, half[:2] + [0])], max=[m + h for m, h in zip(middle, half[:2] + [0])]),
        'NORMAL': add(array('f', [0, 0, 1] * len(corners)), 'VEC3', 3, 5126),
        'TEXCOORD_0': add(array('f', [n for corner in corners for n in corner]), 'VEC2', 2, 5126),
    }, 'indices': add(faces, 'SCALAR', 1, 5123), 'material': len(gltf['materials'])}

    name, ranges, painted = os.path.splitext(os.path.basename(path))[0], {}, [[colored(part) for part in parts] for _, parts in levels] + [[quad]]
    # (called steps: by names that end in _lod1 Unreal's importer expects LODs of one mesh, and warns)
    meshes = [{'name': f'{name}_step{i}', 'primitives': [ranged(part, *distances) for level, *distances in held for part in painted[level]]}
              for i, (_, held) in enumerate(steps)]
    data.extend(bytes(-len(data) % 4))
    text = json.dumps({
        'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(meshes)))}],
        'nodes': [{'name': mesh['name'], 'mesh': i} for i, mesh in enumerate(meshes)], 'meshes': meshes,
        'materials': [{'name': material['name']} for material in gltf['materials']] + [{'name': impostor}],
        'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(data)}]}).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as file:
        file.write(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(text) + len(data), len(text), b'JSON') + text)
        file.write(struct.pack('<I4s', len(data), b'BIN\0') + data)
    return path, low, high


# ---- meshes ----

def imported(path, folder, kind, count=1):
    """What Unreal makes of a file: so many assets of a kind, in the order of their names."""
    task = unreal.AssetImportTask()
    task.set_editor_properties({'filename': path, 'destination_path': folder, 'automated': True, 'replace_existing': True, 'save': False})
    TOOLS.import_asset_tasks([task])
    made = sorted((asset for asset in task.get_objects() if isinstance(asset, kind)), key=lambda asset: asset.get_name())
    if len(made) != count:
        raise RuntimeError(f'Unreal made {len(made)} assets out of {os.path.basename(path)}, not {count}'
                           + (': is "Combine Static Meshes" on in the project\'s settings for importing glTF?' if count > 1 else ''))
    return made


def import_level(mesh, materials):
    """An imported level as the plant needs it: with the normals of the file, which are the crown's and not the leaves' own, and with our
    materials."""
    build = MESHES.get_lod_build_settings(mesh, 0)
    build.recompute_normals, build.recompute_tangents, build.generate_lightmap_u_vs = False, True, False
    build.use_full_precision_u_vs = True  # (bark runs up a tall trunk in thirty tiles: half precision would shift it by a centimetre)
    build.distance_field_resolution_scale = 0  # (none yet: Unreal would build it anew at every step. The finished plant gets one)
    MESHES.set_lod_build_settings(mesh, 0, build)
    nanite = MESHES.get_nanite_settings(mesh)
    nanite.enabled = False  # (it would replace the levels of detail)
    MESHES.set_nanite_settings(mesh, nanite)

    def plain(text):
        return re.sub(r'\W', '_', str(text))
    for i, slot in enumerate(mesh.static_materials):
        # The slot, or the material that the importer has put there, is called as it is in the file. (Of all names that fit the longest:
        # Oak_twigs_2 holds Oak_twigs as well.)
        called = plain(slot.material_slot_name) + (plain(slot.material_interface.get_name()) if slot.material_interface else '')
        mesh.set_material(i, materials[max((name for name in materials if plain(name) in called), key=len)])
    return mesh


def axes_of(mesh, low, high):
    """How the importer has turned the file: where its axes point in the mesh, and how long a metre is there. Of all ways to turn it, the one
    that brings the file's box, from low to high, onto the mesh's."""
    box = mesh.get_bounding_box()
    there = [(box.min.x, box.max.x), (box.min.y, box.max.y), (box.min.z, box.max.z)]
    size = math.dist(*zip(*there))
    scale = size / math.dist(low, high)

    def off(axes):
        turned = [[scale * sum(axes[i][k] * corner[i] for i in range(3)) for corner in (low, high)] for k in range(3)]
        return sum(abs(min(ends) - least) + abs(max(ends) - most) for ends, (least, most) in zip(turned, there)) / size

    if off(GLTF_AXES) < 0.001:
        return GLTF_AXES, scale
    ways = [tuple(tuple(sign if k == axis else 0 for k in range(3)) for axis, sign in zip(order, signs))
            for order in permutations(range(3)) for signs in product((1, -1), repeat=3)]
    best = min(ways, key=off)
    if off(best) > 0.01:
        raise RuntimeError('the imported mesh does not have the shape that it has in the file')
    unreal.log_warning(f'SeedThree: this version of Unreal turns glTF files in another way, their axes to {best}. The impostor turns with it.')
    return best, scale


# ---- textures ----

def picture(path, folder, color, normals=False, atlas=False):
    """A picture file as a texture. color: it holds a colour, else plain numbers. normals: a normal map, as glTF has it. atlas: one of the
    impostor's two."""
    kinds = unreal.TextureCompressionSettings
    [texture] = imported(path, folder, unreal.Texture2D)
    texture.set_editor_properties({
        'srgb': color,
        # (block compression would bend the normals packed into the impostor's second picture by several degrees: that one stays as it is)
        'compression_settings': kinds.TC_BC7 if color else kinds.TC_NORMALMAP if normals else kinds.TC_VECTOR_DISPLACEMENTMAP if atlas else kinds.TC_DEFAULT,
        'flip_green_channel': normals,  # (green leads up in glTF's normal maps, and down in Unreal's)
        'mip_gen_settings': unreal.TextureMipGenSettings.TMGS_SIMPLE_AVERAGE,  # (each texel of a mipmap the mean of its four)
        'virtual_texture_streaming': False})
    if atlas:
        texture.set_editor_properties({
            'filter': unreal.TextureFilter.TF_TRILINEAR, 'address_x': unreal.TextureAddress.TA_CLAMP, 'address_y': unreal.TextureAddress.TA_CLAMP,
            'never_stream': True})  # (Unreal would take it for one picture across the quad, and not load the levels that 16 x 16 of them need)
    return texture


def plain_picture(name, rgb, temp, **kind):
    """A texture of one colour, for the parts of a plant that have no picture there."""
    def chunk(called, body):
        return struct.pack('>I', len(body)) + called + body + struct.pack('>I', zlib.crc32(called + body))
    path = os.path.join(temp, f'{name}.png')
    with open(path, 'wb') as file:
        file.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 4, 4, 8, 2, 0, 0, 0))
                   + chunk(b'IDAT', zlib.compress((b'\0' + bytes(rgb) * 4) * 4)) + chunk(b'IEND', b''))
    return picture(path, CONTENT, **kind)


# ---- materials ----

def asset(name, folder, kind, factory):
    """The asset of this name, made if there is none yet."""
    path = f'{folder}/{name}'
    return ASSETS.load_asset(path) if ASSETS.does_asset_exist(path) else TOOLS.create_asset(name, folder, kind, factory)


def struct_of(kind, **values):
    """One of Unreal's structs, with these values."""
    made = kind()
    made.set_editor_properties(values)
    return made


def material_of(name, build, temp):
    """One of the two materials that those of all plants are instances of. It is built anew only if this script or its shaders have
    changed since: all its instances would compile again."""
    material = asset(name, CONTENT, unreal.Material, unreal.MaterialFactoryNew())
    texts = [shader(file) for file in sorted(os.listdir(os.path.join(HERE, 'Shaders')))] + [shader(os.path.join('..', os.path.basename(FILE)))]
    mark = hashlib.sha1(''.join(texts).encode()).hexdigest()
    if ASSETS.get_metadata_tag(material, 'SeedThree') != mark:
        build(Graph(material), temp)
        ASSETS.set_metadata_tag(material, 'SeedThree', mark)
    return material


class Graph:
    """The nodes that a material is made of. What feeds a pin is a node, or a node and the name of its output."""

    def __init__(self, material):
        self.material = material
        MATERIALS.delete_all_material_expressions(material)
        material.set_editor_properties({
            'blend_mode': unreal.BlendMode.BLEND_MASKED, 'opacity_mask_clip_value': 0.5, 'two_sided': True,
            'shading_model': unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE, 'use_material_attributes': True,
            'dithered_lod_transition': False, 'used_with_static_mesh': True, 'used_with_instanced_static_meshes': True})

    def node(self, kind, feeds=None, **settings):
        node = MATERIALS.create_material_expression(self.material, getattr(unreal, f'MaterialExpression{kind}'))
        node.set_editor_properties(settings)
        for pin, source in (feeds or {}).items():
            source, output = source if isinstance(source, tuple) else (source, '')
            if not MATERIALS.connect_material_expressions(source, output, node, pin):
                raise RuntimeError(f'{self.material.get_name()}: nothing goes from {source.get_name()} {output} to {kind} {pin}')
        return node

    def numbers(self, **defaults):
        """The numbers that each plant's own material sets, one or three under a name."""
        return {name: self.node('VectorParameter', parameter_name=name, default_value=unreal.LinearColor(*value, 0)) if isinstance(value, tuple)
                else self.node('ScalarParameter', parameter_name=name, default_value=value) for name, value in defaults.items()}

    def code(self, file, feeds, returns, **outputs):
        """A Custom node with the code of a file in Shaders/. returns, and each of the other outputs: of how many numbers."""
        types = {n: getattr(unreal.CustomMaterialOutputType, f'CMOT_FLOAT{n}') for n in (1, 3)}
        return self.node(
            'Custom', feeds, description=file, code=shared_code() + shader(f'{file}.hlsl'), output_type=types[returns],
            inputs=[struct_of(unreal.CustomInput, input_name=pin) for pin in feeds],
            additional_outputs=[struct_of(unreal.CustomOutput, output_name=name, output_type=types[n]) for name, n in outputs.items()])

    def share(self, camera, numbers):
        """For the vertices, how much of the plant's pixels their level has, and where the camera is from the plant's middle. camera: its
        place in the mesh's space."""
        node = self.node
        axes = {name: node('Transform', {'': node('Constant3Vector', constant=unreal.LinearColor(*axis, 0))},
                           transform_source_type=unreal.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_INSTANCE,
                           transform_type=unreal.MaterialVectorCoordTransform.TRANSFORM_WORLD)
                for name, axis in {'Forward': (1, 0, 0), 'Right': (0, 1, 0), 'Up': (0, 0, 1)}.items()}
        return self.code('HandOver', {
            'Camera': camera, **{name: numbers[name] for name in ('Middle', 'Centre', 'Size')}, **axes, 'Range': node('TextureCoordinate', coordinate_index=1),
            'TanHalfView': node('ViewProperty', property_=unreal.MaterialExposedViewProperty.MEVP_TAN_HALF_FIELD_OF_VIEW)}, 1, Aside=3)

    def shown(self, share, aside, in_shadow_map):
        """What the pixels are fed of the hand-over: whether each is its level's, and the turn that its dithers take. aside: where the camera is
        from the plant's middle."""
        node = self.node
        at = {'InShadowMap': in_shadow_map, 'Pixel': (node('ScreenPosition'), 'PixelPosition')}
        shown = self.code('HandOverPixel', {
            'Share': node('VertexInterpolator', {'': share}), 'Aside': aside, 'ToCamera': node('CameraVectorWS'),
            'Frame': node('ViewProperty', property_=unreal.MaterialExposedViewProperty.MEVP_TEMPORAL_SAMPLE_INDEX), **at}, 1, Turn=1)
        return {**at, 'Shown': shown, 'Turn': (shown, 'Turn')}

    def finish(self, **looks):
        """What the material looks like, and compiles it."""
        attributes = self.node('MakeMaterialAttributes', looks)
        MATERIALS.connect_material_property(attributes, '', unreal.MaterialProperty.MP_MATERIAL_ATTRIBUTES)
        MATERIALS.layout_material_expressions(self.material)
        try:
            faults = MATERIALS.recompile_material(self.material)  # (from 5.8 on it tells them)
        except Exception as reason:  # (an editor started with -nullrhi compiles nothing, and from 5.9 on it says so. The rest can be made)
            unreal.log_warning(f'SeedThree: {self.material.get_name()} will be compiled when it is first drawn. {reason}')
            faults = None
        if faults:
            raise RuntimeError(f'{self.material.get_name()} does not compile: ' + '\n'.join(faults))


def shader(file):
    with open(os.path.join(HERE, 'Shaders', file), encoding='utf-8') as text:
        return text.read()


def shared_code():
    """seedthree_impostor.hlsl for a Custom node. The code of a node is the inside of a function, where structs may stand, but functions only
    within a struct: the file's become those of one struct, `plant`."""
    code = re.sub(r'//.*|^#.*', '', shader('seedthree_impostor.hlsl'), flags=re.M)
    structs = re.compile(r'^struct .*?^};', re.M | re.S)
    code = '\n'.join(structs.findall(code)) + '\nstruct SeedThree\n{\n' + structs.sub('', code) + '};\nSeedThree plant;\n'
    return re.sub(r'\n\s*\n', '\n', code) + '\n'


TONE = {'ToneAt0': (-1, -0.75, -0.5), 'ToneAt1': (-0.25, 0.5, 1), 'Tone0': (1, 1, 1), 'Tone1': (1, 1, 1)}


def impostor_graph(graph, temp):
    """The material of the impostors."""
    graph.material.set_editor_properties({
        'always_evaluate_world_position_offset': True,
        'pixel_depth_offset_mode': unreal.PixelDepthOffsetMode.PDOM_LEGACY})  # (measured along the view's own axis, as ImpostorSurface.hlsl does)
    node = graph.node
    numbers = graph.numbers(
        Middle=(0, 0, 500), Centre=(0, 0, 500), Size=600, AxisX=GLTF_AXES[0], AxisY=GLTF_AXES[1], AxisZ=GLTF_AXES[2], Views=(16, 128, 6), Limbs=0, Switch=(100, 1, 0),
        Roughness=(0.6, 0.9, 0), Transmission=(0.7, 1.2, 0.1), Leaves=MANY_LEAVES, ShadowFloor=0, Snow=0, **TONE)
    samplers = unreal.MaterialSamplerType
    albedo = node('TextureObjectParameter', parameter_name='Albedo', sampler_type=samplers.SAMPLERTYPE_COLOR,
                  texture=plain_picture('T_SeedThree_White', (255, 255, 255), temp, color=True))
    normal_depth = node('TextureObjectParameter', parameter_name='NormalDepth', sampler_type=samplers.SAMPLERTYPE_LINEAR_COLOR,
                        texture=plain_picture('T_SeedThree_Ones', (255, 255, 255), temp, color=False))
    corner = node('TextureCoordinate')

    # Who looks at the plant, in the mesh's space: the camera, as a place; or, while a shadow map is drawn, the light, as the direction toward
    # it. (View space is then the light's. A view without perspective is seen from one direction as well.) Instance space is that of each
    # single plant of a forest.
    place, source, goal = unreal.MaterialPositionTransformSource, unreal.MaterialVectorCoordTransformSource, unreal.MaterialVectorCoordTransform
    camera = node('TransformPosition', {'': node('CameraPositionWS')},
                  transform_source_type=place.TRANSFORMPOSSOURCE_WORLD, transform_type=place.TRANSFORMPOSSOURCE_INSTANCE)
    back = node('Transform', {'': node('Constant3Vector', constant=unreal.LinearColor(0, 0, -1, 0))},
                transform_source_type=source.TRANSFORMSOURCE_VIEW, transform_type=goal.TRANSFORM_INSTANCE)
    in_shadow_map = node('ShadowReplace', {'Default': node('Constant', r=0), 'Shadow': node('Constant', r=1)})
    share = graph.share(camera, numbers)

    # the vertices
    quad = graph.code('ImpostorQuad', {
        'Camera': camera, 'Back': back, 'InShadowMap': in_shadow_map, 'Corner': corner, 'NormalDepth': normal_depth, 'Share': share,
        **{name: numbers[name] for name in ('Centre', 'Size', 'AxisX', 'AxisY', 'AxisZ', 'Views', 'Limbs')}}, 3, Eye=3)
    goes = node('TransformPosition', {'': quad},
                transform_source_type=place.TRANSFORMPOSSOURCE_INSTANCE, transform_type=place.TRANSFORMPOSSOURCE_WORLD)
    stands = node('WorldPosition', world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_EXCLUDE_ALL_SHADER_OFFSETS)

    # the pixels, which know no single plants: what they need of theirs comes from the vertices
    axes = {f'Plant{axis}': node('VertexInterpolator', {'': node(
        'Transform', {'': numbers[f'Axis{axis}']},
        transform_source_type=source.TRANSFORMSOURCE_INSTANCE, transform_type=goal.TRANSFORM_WORLD)}) for axis in 'XYZ'}
    eye = node('VertexInterpolator', {'': (quad, 'Eye')})
    # (a material hands 16 numbers from the vertices to the pixels and no more: these know by what they have where the camera is)
    pixels = graph.shown(share, graph.code('Aside', {'Eye': eye, **axes}, 3), in_shadow_map)
    ahead = node('Transform', {'': node('Constant3Vector', constant=unreal.LinearColor(0, 0, 1, 0))},
                 transform_source_type=source.TRANSFORMSOURCE_VIEW, transform_type=goal.TRANSFORM_WORLD)
    seen = graph.code('ImpostorSurface', {
        'Albedo': albedo, 'NormalDepth': normal_depth, 'Corner': corner, **pixels,
        'Eye': eye, **axes, 'Ahead': ahead, 'ToSun': node('SkyAtmosphereLightDirection'),
        'TanHalfView': node('ViewProperty', property_=unreal.MaterialExposedViewProperty.MEVP_TAN_HALF_FIELD_OF_VIEW),
        **{name: numbers[name] for name in ('Size', 'Views', 'Limbs', 'Switch', 'Roughness', 'Transmission', 'Leaves', 'ShadowFloor', 'Snow', *TONE)},
    }, 3, Cover=1, Rough=1, Shiny=1, Through=3, Facing=3, Deeper=1)
    facing = node('Transform', {'': (seen, 'Facing')}, transform_source_type=source.TRANSFORMSOURCE_WORLD, transform_type=goal.TRANSFORM_TANGENT)
    graph.finish(
        BaseColor=seen, OpacityMask=(seen, 'Cover'), Roughness=(seen, 'Rough'), Specular=(seen, 'Shiny'), SubsurfaceColor=(seen, 'Through'),
        Normal=node('Multiply', {'A': facing, 'B': node('TwoSidedSign')}),  # (Unreal turns the normal round on the back of a face)
        WorldPositionOffset=node('Subtract', {'A': goes, 'B': stands}), PixelDepthOffset=(seen, 'Deeper'))


def plant_graph(graph, temp):
    """The material of everything else: leaves, twig cards, bark, spines, fruit."""
    node, samplers = graph.node, unreal.MaterialSamplerType
    numbers = graph.numbers(
        Color=(1, 1, 1), Roughness=1, UseVertexColor=0, Picture=(1024, 1024, 0), Cuts0=(0, 0, 0), Cuts1=(0, 0, 0), Cuts2=(0, 0, 0), Cuts3=(0, 0, 0),
        ByShare=0, Haze=(99, 1, 1), ShadowCut=1, ShadowFloor=0, Card=0, Single=0, Many=0, OneLeaf=ONE_LEAF, ManyLeaves=MANY_LEAVES,
        Transmission=(0, 0, 0), **TONE)
    white = plain_picture('T_SeedThree_White', (255, 255, 255), temp, color=True)
    ones = plain_picture('T_SeedThree_Ones', (255, 255, 255), temp, color=False)
    flat = plain_picture('T_SeedThree_Flat', (128, 128, 255), temp, color=False, normals=True)
    color, relief, roughness, shine = (
        node('TextureSampleParameter2D', parameter_name=name, texture=texture, sampler_type=sampler) for name, texture, sampler in (
            ('BaseColor', white, samplers.SAMPLERTYPE_COLOR), ('Relief', flat, samplers.SAMPLERTYPE_NORMAL),
            ('RoughnessMap', ones, samplers.SAMPLERTYPE_LINEAR_COLOR), ('Shine', ones, samplers.SAMPLERTYPE_LINEAR_COLOR)))
    vertex = node('VertexColor')
    place = unreal.MaterialPositionTransformSource
    camera = node('TransformPosition', {'': node('CameraPositionWS')},
                  transform_source_type=place.TRANSFORMPOSSOURCE_WORLD, transform_type=place.TRANSFORMPOSSOURCE_INSTANCE)
    share = graph.share(camera, graph.numbers(Middle=(0, 0, 500), Centre=(0, 0, 500), Size=600))
    pixels = graph.shown(share, node('VertexInterpolator', {'': (share, 'Aside')}),
                         node('ShadowReplace', {'Default': node('Constant', r=0), 'Shadow': node('Constant', r=1)}))
    seen = graph.code('PlantSurface', {
        'BaseColor': color, 'Alpha': (color, 'A'), 'Relief': relief, 'RoughnessMap': (roughness, 'G'), 'Shine': shine,
        'VertexColor': vertex, 'VertexAlpha': (vertex, 'A'), 'UV': node('TextureCoordinate'), 'Side': node('TwoSidedSign'),
        'Place': node('WorldPosition', world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE_NO_OFFSETS),
        'ToCamera': node('CameraVectorWS'), 'ToSun': node('SkyAtmosphereLightDirection'),
        **pixels, **numbers}, 3, Cover=1, Rough=1, Shiny=1, Through=3, Facing=3)
    graph.finish(BaseColor=seen, OpacityMask=(seen, 'Cover'), Roughness=(seen, 'Rough'), Specular=(seen, 'Shiny'), SubsurfaceColor=(seen, 'Through'),
                 Normal=(seen, 'Facing'))


def instance(name, folder, parent):
    made = asset(name, folder, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    MATERIALS.set_material_instance_parent(made, parent)
    return made


def set_instance(made, numbers, pictures):
    for name, value in numbers.items():
        if isinstance(value, tuple):
            MATERIALS.set_material_instance_vector_parameter_value(made, name, unreal.LinearColor(*value, 0))
        else:
            MATERIALS.set_material_instance_scalar_parameter_value(made, name, value)
    for name, texture in pictures.items():
        MATERIALS.set_material_instance_texture_parameter_value(made, name, texture)
    MATERIALS.update_material_instance(made)


def tone_numbers(tone):
    at, values = tone['cosines'], tone['values']
    return {'ToneAt0': tuple(at[:3]), 'ToneAt1': tuple(at[3:]), 'Tone0': tuple(values[:3]), 'Tone1': tuple(values[3:])}


def impostor_numbers(plant, axes, scale):
    """The numbers of an impostor, its lengths and axes in the mesh's space."""
    many = 'crownGlow' in plant  # (that marks a crown of common leaves. They lean every way, which spreads its glint also where a texel holds one)
    return {
        'Centre': tuple(scale * sum(axes[i][k] * plant['center'][i] for i in range(3)) for k in range(3)), 'Size': scale * plant['radius'],
        'AxisX': axes[0], 'AxisY': axes[1], 'AxisZ': axes[2],
        'Views': (plant['grid'], plant['frameSize'], plant['maxMip']), 'Limbs': {None: 0, True: 1, 'bare': 2}[plant.get('limbs')],
        'Switch': (plant['distances'][-1], plant['coverGain'], 0),
        'Roughness': (plant['farRoughness' if many else 'roughness'], plant['farRoughness'], 0),
        'Transmission': tuple(plant['transmission']), 'Leaves': MANY_LEAVES if many else OWN_LIGHT,
        'ShadowFloor': plant.get('shadowFloor', 0), **tone_numbers(plant['tone'])}


def part_instance(gltf, data, material, wearers, folder, parent, temp):
    """The instance for a material of the .glb, with its pictures. wearers: the primitives of all levels that have this material."""
    look, extras = material.get('pbrMetallicRoughness', {}), material.get('extras', {})
    light = material.get('extensions', {}).get('KHR_materials_diffuse_transmission', {})
    cut, share, own = material.get('alphaMode') == 'MASK', extras.get('byShare', 0), extras.get('lightThrough')
    cuts = [0] if not cut else extras['alphaCutoffs'] if 'alphaCutoffs' in extras and not share else [material.get('alphaCutoff', 0.5)]
    cuts = (cuts + cuts[-1:] * 12)[:12]  # (one for each mip level; the last goes for all deeper ones)
    haze = extras.get('alphaHaze', {'level': 99, 'low': 1, 'high': 1})
    through = 0.7 * light.get('diffuseTransmissionFactor', 0)  # (0.7: how thick a leaf is on average)
    # Leaves on cards are many seen as one where a card pictures a whole twig, or a tuft of needles; a card that is one leaf becomes that with
    # distance. Real blades have normals of their own, and some leaves a light of their own.
    card = bool(light and cut)
    many = card and not own
    single = many and not share and 'tone' not in extras and not any(stand_crossed(gltf, data, part) for part in wearers)
    numbers = {
        'Color': tuple(look.get('baseColorFactor', (1, 1, 1))[:3]), 'Roughness': look.get('roughnessFactor', 1),
        'UseVertexColor': int(any('COLOR_0' in part['attributes'] for part in wearers)),
        **{f'Cuts{i}': tuple(cuts[3 * i:3 * i + 3]) for i in range(4)}, 'ByShare': share,
        'Haze': (haze['level'], haze['low'], haze['high']), 'ShadowCut': extras.get('alphaShadow', 1), 'ShadowFloor': extras.get('shadowFloor', 0),
        'Card': int(card), 'Single': int(single), 'Many': int(many), 'OneLeaf': OWN_LIGHT if own else ONE_LEAF,
        'Transmission': tuple(own['color'] if own else [through * c for c in light.get('diffuseTransmissionColorFactor', (1, 1, 1))]),
        **(tone_numbers(extras['tone']) if 'tone' in extras else TONE)}

    pictures = {}
    for pin, kind, use in (
            ('BaseColor', {'color': True}, look.get('baseColorTexture')), ('Relief', {'color': False, 'normals': True}, material.get('normalTexture')),
            ('RoughnessMap', {'color': False}, look.get('metallicRoughnessTexture')), ('Shine', {'color': False}, light.get('diffuseTransmissionColorTexture'))):
        if use:
            image = gltf['images'][gltf['textures'][use['index']]['source']]
            view, png = gltf['bufferViews'][image['bufferView']], image['mimeType'] == 'image/png'  # (that of a fruit can be a JPEG)
            found = data[view.get('byteOffset', 0):view.get('byteOffset', 0) + view['byteLength']]
            path = os.path.join(temp, f'{material["name"]}_{pin}.{"png" if png else "jpg"}')
            with open(path, 'wb') as file:
                file.write(found)
            pictures[pin] = picture(path, folder, **kind)
            if pin == 'BaseColor' and png:
                numbers['Picture'] = (*struct.unpack('>II', found[16:24]), 0)  # (its width and height)

    made = instance(material['name'], folder, parent)
    made.set_editor_property('base_property_overrides', struct_of(  # (what is solid lets no light through; but it hands over, so it is masked as well)
        unreal.MaterialInstanceBasePropertyOverrides, override_shading_model=True,
        shading_model=unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE if light else unreal.MaterialShadingModel.MSM_DEFAULT_LIT,
        override_two_sided=True, two_sided=bool(light) or material.get('doubleSided', False)))
    set_instance(made, numbers, pictures)
    return made


FILE = os.path.abspath(make_plant.__code__.co_filename)
HERE = os.path.dirname(FILE)
if __name__ == '__main__':
    make_plant(sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(HERE))
