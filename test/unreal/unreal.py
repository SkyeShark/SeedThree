"""The module `unreal` without Unreal, as far as engines/unreal/make_plant.py asks for it.

It knows the classes, functions, arguments, types, editor properties and enum values that api.json lists, which come from Epic's pages of the
Python API (5.7; what is listed is the same in 5.8 and 5.9), and refuses every other. What a call does is written here after its description
there. Everything made is kept in WORLD, and `written` tells it as plain data. UNREAL_API names another list to go by.
"""

import json
import math
import os
import re
import struct
import sys
from array import array

with open(os.environ.get('UNREAL_API') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'api.json'), encoding='utf-8') as _file:
    # bases; values of an enum; editor properties with their types; those that are attributes as well; what a struct is made with; functions
    API = {name: {'bases': [], 'values': [], 'properties': {}, 'attributes': [], 'made with': [], 'functions': {}, **listed}
           for name, listed in json.load(_file).items()}
for _listed in API.values():
    if _listed['attributes'] == 'all':
        _listed['attributes'] = list(_listed['properties'])

WORLD, LOG, USED = {}, [], set()  # assets by their path; what was logged; the names that were asked for
NUMBERS = ('float', 'double')


class Refused(Exception):
    """What the editor would refuse, or do in silence and wrongly."""


# ---- names and types ----

def line_of(name):
    """A class and what it comes from, itself first."""
    line = []
    while name in API:
        line.append(name)
        name = (API[name]['bases'] or [None])[0]
    return line


def fits(value, kind, where):
    """Refuses a value that is not of a documented type."""
    kind = kind.strip()
    many = re.fullmatch(r'(?:Array|Set)\[(.*)\]', kind)
    if many:
        if not isinstance(value, (list, tuple)):
            raise Refused(f'{where}: {value!r} is no {kind}')
        for one in value:
            fits(one, many[1], where)
        return
    whole = isinstance(value, int) and not isinstance(value, bool)
    if kind in NUMBERS:
        good = whole or isinstance(value, float)
    elif re.fullmatch(r'u?int\d+', kind):
        good = whole
    elif kind == 'bool':
        good = isinstance(value, bool)
    elif kind in ('str', 'Name', 'Text'):
        good = isinstance(value, str)
    elif kind.startswith('type('):
        good = isinstance(value, type)
    else:
        cls = class_of(kind)
        good = isinstance(value, cls) or value is None and issubclass(cls, Object)
    if not good:
        raise Refused(f'{where}: {value!r} is no {kind}')


def nothing(kind):
    """What a property holds before anybody sets it."""
    if kind in NUMBERS:
        return 0.0
    if re.fullmatch(r'u?int\d+', kind):
        return 0
    if kind == 'bool':
        return False
    if kind in ('str', 'Name', 'Text'):
        return ''
    if kind.startswith(('Array[', 'Set[')):
        return []
    return class_of(kind)() if kind in API and 'StructBase' in line_of(kind) else None


class Editable:
    """Something with editor properties."""

    def _property(self, name):
        for cls in line_of(type(self).__name__):
            if name in API[cls]['properties']:
                USED.add(f'{cls}.{name}')
                return API[cls]['properties'][name]
        raise Refused(f'{type(self).__name__} has no editor property {name}')

    def get_editor_property(self, name):
        kind = self._property(name)
        if name not in self._values:
            self._values[name] = nothing(kind.replace(' (read-only)', ''))
        return self._values[name]

    def set_editor_property(self, name, value):
        kind = self._property(name)
        if kind.endswith('(read-only)'):
            raise Refused(f'{type(self).__name__}.{name} is read-only')
        fits(value, kind, f'{type(self).__name__}.{name}')
        self._values[name] = list(value) if isinstance(value, (list, tuple)) else value

    def set_editor_properties(self, properties):
        for name, value in properties.items():
            self.set_editor_property(name, value)

    # (some properties are attributes as well)
    def __getattr__(self, name):
        if name.startswith('_') or not any(name in API[cls]['attributes'] for cls in line_of(type(self).__name__)):
            raise AttributeError(f'{type(self).__name__} has no attribute {name}')
        return self.get_editor_property(name)

    def __setattr__(self, name, value):
        if name.startswith('_'):
            object.__setattr__(self, name, value)
        elif any(name in API[cls]['attributes'] for cls in line_of(type(self).__name__)):
            self.set_editor_property(name, value)
        else:
            raise Refused(f'{type(self).__name__} has no attribute {name}')


class Struct(Editable):
    def __init__(self, *values, **named):
        self._values, order = {}, API[type(self).__name__]['made with']
        if len(values) > len(order) or not set(named) <= set(order):
            raise Refused(f'{type(self).__name__} is made with {order}')
        self.set_editor_properties({**dict(zip(order, values)), **named})


class Object(Editable):
    def __init__(self, name='None'):
        self._values, self._name, self._path = {}, name, None

    def get_name(self):
        return self._name


class Enum:
    def __init__(self, name):
        self.name = name

    def __repr__(self):
        return f'{type(self).__name__}.{self.name}'


def function_of(cls, name, listed):
    """A documented function that checks its arguments and does what DOES says."""
    static = listed.get('static', False)

    def call(*given, **named):
        this, given = ([], given) if static else ([given[0]], given[1:])
        arguments, where = dict(zip(listed['takes'], given)), f'{cls}.{name}'
        if len(given) > len(listed['takes']) or not set(named) <= set(listed['takes']) or set(named) & set(arguments):
            raise Refused(f'{where} takes {list(listed["takes"])}, not {given} {named}')
        arguments.update(named)
        for argument, kind in listed['takes'].items():
            if argument in arguments:
                fits(arguments[argument], kind.replace(' (optional)', ''), f'{where}, {argument}')
            elif not kind.endswith('(optional)'):
                raise Refused(f'{where} lacks {argument}')
        USED.add(where)
        return DOES[where](*this, *arguments.values())
    return staticmethod(call) if static else call


CLASSES = {'Object': Object, 'StructBase': Struct}


def class_of(name):
    if name not in CLASSES:
        if name not in API:
            raise AttributeError(f'unreal.{name} is not in the list: look it up in Epic\'s pages, then add it to api.json')
        listed, line = API[name], line_of(name)
        USED.add(name)
        if listed['values']:
            CLASSES[name] = cls = type(name, (Enum,), {})
            for value in listed['values']:
                setattr(cls, value, cls(value))
        else:
            parent = class_of(line[1]) if len(line) > 1 and line[1] not in ('StructBase', 'Object') else Struct if 'StructBase' in line else Object
            functions = {f: function_of(name, f, how) for f, how in listed['functions'].items()}
            CLASSES[name] = type(name, (parent,), functions)
    return CLASSES[name]


def __getattr__(name):  # (a class, asked for by its name)
    return class_of(name)


def log(arg):
    LOG.append(('log', str(arg)))


def log_warning(arg):
    LOG.append(('warning', str(arg)))


def get_editor_subsystem(subsystem):
    if 'EditorSubsystem' not in line_of(subsystem.__name__):
        raise Refused(f'{subsystem.__name__} is no subsystem of the editor')
    return None if 'commandlet' in VARIANTS and subsystem.__name__ == 'StaticMeshEditorSubsystem' else subsystem()


class ScopedSlowTask:
    def __init__(self, work, desc='', enabled=True):
        self.left = work

    def __enter__(self):
        return self

    def __exit__(self, kind, value, traceback):
        return False

    def make_dialog(self, can_cancel=False, allow_in_pie=False):
        pass

    def enter_progress_frame(self, work=1.0, desc=''):
        self.left -= work
        if self.left < -1e-6:
            raise Refused('more progress than was announced')


# ---- assets ----

def put(made, path):
    made._path, made._name = path, path.rsplit('/', 1)[1]
    WORLD[path] = made
    return made


def create_asset(_, asset_name, package_path, asset_class, factory, *more):
    path = f'{package_path}/{asset_name}'
    if path in WORLD or not re.fullmatch(r'[\w-]+', asset_name) or f'{asset_class.__name__}FactoryNew' != type(factory).__name__:
        raise Refused(f'{type(factory).__name__} makes no {asset_class.__name__} at {path}')
    made = put(asset_class(), path)
    if asset_class.__name__ == 'Material':
        made._nodes, made._looks = [], {}
    else:
        made._parent, made._parameters = None, {}
    return made


def copy_of(struct_or_mesh):
    """A copy that shares nothing with it but other assets."""
    made = type(struct_or_mesh)()
    made._values.update({name: [copy_of(v) if isinstance(v, Struct) else v for v in value] if isinstance(value, list)
                         else copy_of(value) if isinstance(value, Struct) else value for name, value in struct_or_mesh._values.items()})
    return made


def duplicate(_, source, path):
    if path in WORLD:
        raise Refused(f'{path} is there already')
    made = copy_of(source)
    made._levels, made._nanite, made._collision, made._auto = [dict(level) for level in source._levels], source._nanite, source._collision, source._auto
    return put(made, path)


def uses(asset, other):
    return (other in getattr(asset, '_parameters', {}).values() or getattr(asset, '_parent', None) is other
            or any(slot._values['material_interface'] is other for slot in asset._values.get('static_materials', [])))


def delete_directory(_, path):
    gone = [at for at in WORLD if at.startswith(f'{path}/')]
    for at in gone:
        if any(uses(asset, WORLD[at]) for where, asset in WORLD.items() if where not in gone):
            raise Refused(f'{at} is deleted while something uses it')
    for at in gone:
        del WORLD[at]
    return bool(gone)


def import_tasks(_, tasks):
    for task in tasks:
        v = task._values
        if not (v.get('automated') and v.get('replace_existing')):
            raise Refused('an import that would open a window')
        name, ending = os.path.splitext(os.path.basename(v['filename']))
        with open(v['filename'], 'rb') as file:
            data = file.read()
        folder = v['destination_path'] + ('/Sub' if 'folders' in VARIANTS else '')  # (a project can have a folder for each kind of asset)
        task._objects = meshes_of(data, folder) if ending == '.glb' else [picture_of(data, ending, f'{folder}/{name}')]


def picture_of(data, ending, path):
    if not data.startswith({'.png': b'\x89PNG\r\n\x1a\n', '.jpg': b'\xff\xd8\xff'}[ending]):
        raise Refused(f'{path}: its file is no {ending}')
    made = WORLD.get(path) or put(class_of('Texture2D')(), path)
    made._file = {'ending': ending, 'bytes': len(data)}
    if ending == '.png':
        made._file.update(size=list(struct.unpack('>II', data[16:24])), channels={2: 3, 6: 4}[data[25]])
    made._values['srgb'] = True
    return made


# ---- the glTF importer ----

# other ways in which a version or a project might import: turned, folders; blind, an editor without a renderer (-nullrhi); and commandlet, where
# Unreal has no subsystem for static meshes
VARIANTS = set((os.environ.get('UNREAL_VARIANTS') or '').split())
AXES = ((0, 1, 0), (0, 0, 1), (1, 0, 0)) if 'turned' in VARIANTS else ((1, 0, 0), (0, 0, 1), (0, 1, 0))  # where x, y and z of the file point


def turned(v):
    return [sum(AXES[i][k] * v[i] for i in range(3)) for k in range(3)]


def read(gltf, data, index):
    """An accessor, as lists of its numbers."""
    a = gltf['accessors'][index]
    view, width = gltf['bufferViews'][a['bufferView']], {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    numbers, start = array({5126: 'f', 5125: 'I', 5123: 'H', 5121: 'B'}[a['componentType']]), view.get('byteOffset', 0) + a.get('byteOffset', 0)
    size = a['count'] * width * numbers.itemsize
    if start % numbers.itemsize or a.get('byteOffset', 0) + size > view['byteLength'] or start + size > len(data):
        raise Refused(f'accessor {index} reaches out of its data')
    numbers.frombytes(data[start:start + size])
    out = [list(numbers[at:at + width]) for at in range(0, len(numbers), width)]
    if a.get('normalized'):
        out = [[n / 255 for n in one] for one in out]
    if 'min' in a and any(abs(min(one[k] for one in out) - a['min'][k]) + abs(max(one[k] for one in out) - a['max'][k]) > 1e-3 for k in range(width)):
        raise Refused(f'accessor {index} does not keep to its min and max')
    return out


def meshes_of(data, folder):
    kind, version, length, text, called = struct.unpack('<4sIII4s', data[:20])
    more, name = struct.unpack('<I4s', data[20 + text:28 + text])
    if (kind, version, length, called, name) != (b'glTF', 2, len(data), b'JSON', b'BIN\0') or text % 4 or more % 4 or 28 + text + more != length:
        raise Refused('no proper .glb')
    gltf, data = json.loads(data[20:20 + text]), data[28 + text:]
    materials = [put(class_of('MaterialInstanceConstant')(), f'{folder}/{m["name"]}') for m in gltf['materials']]
    made = []
    for node in gltf['nodes']:
        if set(node) - {'name', 'mesh'}:
            raise Refused('a node with a place of its own, which the importer may or may not keep')
        parts, slots = [], []
        for primitive in gltf['meshes'][node['mesh']]['primitives']:
            at = primitive['attributes']
            part = {'P': [[100 * n for n in turned(v)] for v in read(gltf, data, at['POSITION'])], 'N': [turned(v) for v in read(gltf, data, at['NORMAL'])],
                    'UV': read(gltf, data, at['TEXCOORD_0']), 'corners': [v for [v] in read(gltf, data, primitive['indices'])]}
            part['UV1'] = read(gltf, data, at['TEXCOORD_1']) if 'TEXCOORD_1' in at else part['UV']  # (a vertex without a second pair gives its first)
            # (a mesh is built with its vertex colours as sRGB, in bytes; a material reads the bytes)
            colors = read(gltf, data, at['COLOR_0']) if 'COLOR_0' in at else [[1, 1, 1, 1]] * len(part['P'])
            part['C'] = [[round(255 * (12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055)) / 255 for c in color[:3]]
                         + [round(255 * (color[3] if len(color) > 3 else 1)) / 255] for color in colors]
            if len({len(part[k]) for k in ('P', 'N', 'C', 'UV', 'UV1')}) != 1 or max(part['corners']) >= len(part['P']) or len(part['corners']) % 3:
                raise Refused('a primitive whose parts do not go together')
            if primitive['material'] not in slots:
                slots.append(primitive['material'])
            part['slot'] = slots.index(primitive['material'])
            parts.append(part)
        mesh = put(class_of('StaticMesh')(), f'{folder}/{gltf["meshes"][node["mesh"]]["name"]}')
        build = class_of('MeshBuildSettings')()
        build._values.update(recompute_normals=True, recompute_tangents=False, generate_lightmap_u_vs=True, use_full_precision_u_vs=False, distance_field_resolution_scale=1.0)
        mesh._levels, mesh._nanite, mesh._collision, mesh._auto = [{'parts': parts, 'build': build, 'screen': 1.0}], True, True, True
        mesh._values['static_materials'] = []
        for index in slots:
            slot = class_of('StaticMaterial')()
            slot._values.update(material_interface=materials[index], material_slot_name=gltf['materials'][index]['name'])
            mesh._values['static_materials'].append(slot)
        made.append(mesh)
    return made + materials


# ---- static meshes ----

def box_of(mesh):
    """The box and the sphere of a mesh are those of its nearest level."""
    points = [p for part in mesh._levels[0]['parts'] for p in part['P']]
    low, high = ([end(p[k] for p in points) for k in range(3)] for end in (min, max))
    middle = [(a + b) / 2 for a, b in zip(low, high)]
    return low, high, middle, max(math.dist(p, middle) for p in points)


def vector(v):
    return class_of('Vector')(*v)


def struct_with(kind, **values):
    made = class_of(kind)()
    made._values.update(values)
    return made


def bounds(mesh):
    low, high, middle, radius = box_of(mesh)
    return struct_with('BoxSphereBounds', origin=vector(middle), box_extent=vector([(b - a) / 2 for a, b in zip(low, high)]), sphere_radius=radius)


def set_level(_, mesh, index, source, source_index, reuse):
    level, slots, own = dict(source._levels[source_index]), {}, mesh._values['static_materials']
    for i, slot in enumerate(source._values['static_materials']):
        same = [j for j, other in enumerate(own) if other._values['material_interface'] is slot._values['material_interface']] if reuse else []
        slots[i] = same[0] if same else len(own)
        if not same:
            own.append(copy_of(slot))
    level['parts'] = [{**part, 'slot': slots[part['slot']]} for part in level['parts']]
    index = min(index, len(mesh._levels))
    mesh._levels[index:index + 1] = [level]
    return index


def set_screen_sizes(_, mesh, sizes):
    if len(sizes) != len(mesh._levels) or any(a <= b for a, b in zip(sizes, sizes[1:])):
        raise Refused(f'screen sizes {sizes} for {len(mesh._levels)} levels: one each, and each less than the one before')
    mesh._auto = False
    for level, size in zip(mesh._levels, sizes):
        level['screen'] = size
    return True


def set_material(mesh, index, material):
    mesh._values['static_materials'][index]._values['material_interface'] = material


def set_flag(name, value):
    def do(_, mesh, *more):
        setattr(mesh, name, value)
        return True
    return do


# ---- materials ----

CHANNELS = ['RGB', 'R', 'G', 'B', 'A']
# What goes into a node and what comes out of it. (The page of get_material_expression_output_names: an output without a name goes by its channels.)
PINS = {
    'CameraPositionWS': ([], ['']), 'CameraVectorWS': ([], ['']), 'Constant': ([], ['']), 'Constant3Vector': ([], CHANNELS[:4]),
    'MakeMaterialAttributes': (['BaseColor', 'Metallic', 'Specular', 'Roughness', 'Anisotropy', 'EmissiveColor', 'Opacity', 'OpacityMask', 'Normal',
                                'Tangent', 'WorldPositionOffset', 'SubsurfaceColor', 'ClearCoat', 'ClearCoatRoughness', 'AmbientOcclusion', 'Refraction',
                                'PixelDepthOffset', 'ShadingModel', 'Displacement'], ['']),
    'Multiply': (['A', 'B'], ['']), 'ScalarParameter': ([], ['']), 'ScreenPosition': ([], ['ViewportUV', 'PixelPosition']),
    'ShadowReplace': (['Default', 'Shadow'], ['']), 'SkyAtmosphereLightDirection': ([], ['']), 'Subtract': (['A', 'B'], ['']),
    'TextureCoordinate': ([], ['']), 'TextureObjectParameter': ([], ['']), 'TextureSampleParameter2D': (['UVs'], CHANNELS + ['RGBA']),
    'Transform': (['Input'], ['']), 'TransformPosition': (['Input'], ['']), 'TwoSidedSign': ([], ['']), 'VectorParameter': ([], CHANNELS),
    'VertexColor': ([], CHANNELS), 'VertexInterpolator': (['VS'], ['PS']), 'ViewProperty': ([], ['Property', 'InvProperty']), 'WorldPosition': ([], ['']),
}


def kind_of(node):
    return type(node).__name__[len('MaterialExpression'):]


def pins(node):
    if kind_of(node) != 'Custom':
        return PINS[kind_of(node)]
    more = [output._values['output_name'] for output in node._values.get('additional_outputs', [])]
    return [pin._values['input_name'] for pin in node._values['inputs']], ['return'] + more if more else ['']


def new_node(material, kind, *where):
    if 'MaterialExpression' not in line_of(kind.__name__):
        raise Refused(f'{kind.__name__} is no node')
    node = kind(f'{kind.__name__}_{len(material._nodes)}')
    node._feeds, node._of = {}, material
    material._nodes.append(node)
    return node


def output_of(node, name):
    """Which output has this name (no name: the first), if one has."""
    names = [n.lower() for n in pins(node)[1]]
    return 0 if not name else names.index(name.lower()) if name.lower() in names else None


def connect(source, output, node, pin):
    names, index = pins(node)[0], output_of(source, output)
    if index is None or not names or pin and pin not in names or source._of is not node._of:
        return False
    node._feeds[pin or names[0]] = (source, index)
    return True


def connect_look(source, output, look):
    index = output_of(source, output)
    if index is not None:
        source._of._looks[look.name] = (source, index)
    return index is not None


def delete_nodes(material):
    material._nodes, material._looks = [], {}


def recompile(material):
    if 'blind' in VARIANTS:
        raise Exception(f"MaterialEditingLibrary: Cannot compile material '{material._path}': this editor has no renderer")
    faults = []
    for node in material._nodes:
        needs = [pin for pin in pins(node)[0] if pin not in node._feeds] if kind_of(node) not in ('MakeMaterialAttributes', 'TextureSampleParameter2D') else []
        if needs:
            faults.append(f'{kind_of(node)} {node._values.get("description", "")}: nothing goes into {needs}')
        if 'parameter_name' in node._values and sum(other._values.get('parameter_name') == node._values['parameter_name'] for other in material._nodes) > 1:
            faults.append(f'two parameters are called {node._values["parameter_name"]}')
    return faults


def set_parameter(instance, name, value, *more):
    instance._parameters[name] = value
    return True


def sampler_of(texture):
    """The kind of sampler that a texture with these settings needs."""
    kind, colored = texture._values['compression_settings'].name, texture._values['srgb']
    if kind == 'TC_NORMALMAP':
        return 'SAMPLERTYPE_NORMAL'
    if kind not in ('TC_DEFAULT', 'TC_BC7', 'TC_VECTOR_DISPLACEMENTMAP'):
        raise Refused(f'{kind}: not thought of here')
    return 'SAMPLERTYPE_COLOR' if colored else 'SAMPLERTYPE_LINEAR_COLOR'


def update_instance(instance):
    """Refuses a parameter that its parent does not have: the editor takes it without a word, and nothing changes."""
    known = {node._values['parameter_name']: node for node in instance._parent._nodes if 'parameter_name' in node._values}
    for name, value in instance._parameters.items():
        kind = 'Texture' if isinstance(value, Object) else 'Vector' if isinstance(value, Struct) else 'Scalar'
        if name not in known or not kind_of(known[name]).startswith(kind):
            raise Refused(f'{instance._name}: its parent has no {kind} parameter {name}')
        if kind == 'Texture' and sampler_of(value) != known[name]._values['sampler_type'].name:
            raise Refused(f'{instance._name}: {name} is read as {known[name]._values["sampler_type"].name}, its texture is {sampler_of(value)}')


def set_parent(instance, parent):
    instance._parent = parent


_L, _A, _S, _M = 'MaterialEditingLibrary.', 'EditorAssetSubsystem.', 'StaticMeshEditorSubsystem.', 'StaticMesh.'
DOES = {
    'AssetToolsHelpers.get_asset_tools': lambda: class_of('AssetTools')(), 'AssetTools.create_asset': create_asset,
    'AssetTools.import_asset_tasks': import_tasks, 'AssetImportTask.get_objects': lambda task: task._objects,
    _A + 'does_asset_exist': lambda _, path: path in WORLD, _A + 'load_asset': lambda _, path: WORLD.get(path),
    _A + 'duplicate_loaded_asset': duplicate, _A + 'delete_directory': delete_directory, _A + 'save_directory': lambda _, path, *more: True,
    _A + 'get_metadata_tag': lambda _, asset, tag: getattr(asset, '_tags', {}).get(tag, ''),
    _A + 'set_metadata_tag': lambda _, asset, tag, value: setattr(asset, '_tags', {**getattr(asset, '_tags', {}), tag: value}),
    _M + 'get_bounds': bounds, _M + 'set_material': set_material,
    _M + 'get_bounding_box': lambda mesh: struct_with('Box', min=vector(box_of(mesh)[0]), max=vector(box_of(mesh)[1])),
    _S + 'get_nanite_settings': lambda _, mesh: struct_with('MeshNaniteSettings', enabled=mesh._nanite),
    _S + 'set_nanite_settings': lambda _, mesh, settings, *more: setattr(mesh, '_nanite', settings.enabled),
    _S + 'get_lod_build_settings': lambda _, mesh, index: copy_of(mesh._levels[index]['build']),
    _S + 'set_lod_build_settings': lambda _, mesh, index, build: mesh._levels[index].update(build=copy_of(build)),
    _S + 'remove_lods': lambda _, mesh: not mesh._levels.__delitem__(slice(1, None)), _S + 'remove_collisions': set_flag('_collision', False),
    _S + 'set_lod_from_static_mesh': set_level, _S + 'set_lod_screen_sizes': set_screen_sizes,
    _L + 'create_material_expression': new_node, _L + 'delete_all_material_expressions': delete_nodes, _L + 'connect_material_expressions': connect,
    _L + 'connect_material_property': connect_look, _L + 'layout_material_expressions': lambda material: None, _L + 'recompile_material': recompile,
    _L + 'set_material_instance_parent': set_parent, _L + 'update_material_instance': update_instance,
    **{_L + f'set_material_instance_{kind}_parameter_value': set_parameter for kind in ('scalar', 'vector', 'texture')},
}


# ---- what was made, as plain data ----

def plain(value):
    if isinstance(value, Enum):
        return value.name
    if isinstance(value, Struct):
        numbers = {name: plain(v) for name, v in value._values.items()}
        return [numbers[c] for c in 'rgba'] if type(value).__name__ == 'LinearColor' else numbers
    if isinstance(value, Object):
        return value._path
    return [plain(v) for v in value] if isinstance(value, (list, tuple)) else value


def written():
    """The assets by their path. Of a mesh's geometry its box, and of each part how many vertices and corners it has, and three of its vertices."""
    out = {}
    for path, asset in WORLD.items():
        is_ = {'class': type(asset).__name__, 'properties': {name: plain(v) for name, v in asset._values.items()}}
        if hasattr(asset, '_file'):
            is_['file'] = asset._file
        if hasattr(asset, '_nodes'):
            index = {id(node): i for i, node in enumerate(asset._nodes)}
            is_['nodes'] = [{'kind': kind_of(node), 'properties': {name: plain(v) for name, v in node._values.items()},
                             'feeds': {pin: [index[id(source)], output] for pin, (source, output) in node._feeds.items()}} for node in asset._nodes]
            is_['looks'] = {look: [index[id(source)], output] for look, (source, output) in asset._looks.items()}
        if hasattr(asset, '_parameters'):
            is_.update(parent=plain(asset._parent), parameters={name: plain(v) for name, v in asset._parameters.items()})
        if hasattr(asset, '_levels'):
            low, high, _, radius = box_of(asset)
            is_.update(nanite=asset._nanite, collision=asset._collision, auto=asset._auto, low=low, high=high, radius=radius, levels=[{
                'screen': level['screen'], 'build': plain(level['build']), 'parts': [{
                    'slot': part['slot'], 'vertices': len(part['P']), 'corners': len(part['corners']),
                    'some': [{'vertex': v, **{k: part[k][v] for k in ('P', 'N', 'UV', 'UV1', 'C')}} for v in (0, len(part['P']) // 2, len(part['P']) - 1)]}
                    for part in level['parts']]} for level in asset._levels])
        out[path] = is_
    return out
