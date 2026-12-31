// Unreal's folder of the engine pack, as far as it can be checked without Unreal: whether the script gives the shaders what they read; the script run on
// packs, against a stand-in for the editor (test/unreal/, takes Python); and its materials through Microsoft's shader compilers (dxc and fxc, of a
// Windows SDK or on the path). PYTHON, DXC and FXC name others. SEEDTHREE_PACKS, a folder of unpacked engine packs, has those checked as well.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DataTexture, DoubleSide, MeshStandardMaterial, Vector2, Vector4 } from 'three/webgpu';

import { generate, placeholderAssets } from '../src/api/seedthree.js';
import { engineFiles, packFiles } from '../src/core/engine-pack.js';
import { createImpostor } from '../src/core/impostor.js';

// ---- what a browser has and Node lacks, as far as the export asks for it: a canvas is no more here than its pixels ----
globalThis.self ??= globalThis;
globalThis.FileReader ??= class { readAsArrayBuffer(blob) { blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); }); } };
globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
globalThis.OffscreenCanvas ??= class { constructor(width, height) { Object.assign(this, { width, height }); } getContext() { return { putImageData: ({ data }) => { this.data = data; } }; } };

const ours = Object.fromEntries((await engineFiles()).filter(([path]) => path.startsWith('unreal/')).map(([path, text]) => [path.slice(7), text]));
const script = ours['make_plant.py'], beside = (path) => fileURLToPath(new URL(`./unreal/${path}`, import.meta.url));
const run = (command, args, options) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true, ...options });

const python = [process.env.PYTHON, 'python3', 'python'].filter(Boolean).find((command) => /^Python 3\.(9|\d\d)/.test(run(command, ['--version']).stdout ?? ''));
const kits = `${process.env['ProgramFiles(x86)'] ?? ''}/Windows Kits/10/bin`, sdks = existsSync(kits) ? readdirSync(kits).filter((v) => v.startsWith('10.')).sort().reverse() : [];
const compiler = (name) => [process.env[name.toUpperCase()], ...sdks.map((v) => `${kits}/${v}/x64/${name}.exe`)].filter(Boolean).find(existsSync) ?? (run(name, ['--version']).status === 0 ? name : null);
const dxc = compiler('dxc'), fxc = compiler('fxc'), withoutPython = python ? false : 'no Python 3.9 or newer here', withoutDxc = withoutPython || (dxc ? false : 'no dxc here');

// ---- what can be checked anywhere ----

const triple = (name) => new RegExp(`^${name} = \\(([^)]*)\\)`, 'm').exec(script)[1].split(',').map(Number);
const [ONE_LEAF, MANY_LEAVES, OWN_LIGHT] = ['ONE_LEAF', 'MANY_LEAVES', 'OWN_LIGHT'].map(triple);

test('the folder is whole: the script, how to use it, and the shaders with the shared one beside them', () => {
  assert.deepEqual(Object.keys(ours).sort(), ['README.md', 'Shaders/ImpostorQuad.hlsl', 'Shaders/ImpostorSurface.hlsl', 'Shaders/PlantSurface.hlsl', 'Shaders/seedthree_impostor.hlsl', 'make_plant.py']);
  for (const name of ['M_SeedThree_Plant', 'M_SeedThree_Impostor', 'OneLeaf', 'ManyLeaves', 'Leaves', 'Snow']) assert.ok(script.includes(name) && ours['README.md'].includes(`\`${name}\``), name);
  // (the editor's Python is 3.11: it knows no quotes of the same kind within an f-string's braces)
  for (const [, braces] of script.matchAll(/f'[^'\n]*\{([^}\n]*)$/gm)) assert.fail(`an f-string that ends within its braces: ${braces}`);
});

test('the script gives each shader the pins it reads, no more, and takes each of its outputs', () => {
  const keys = (text) => [...text.matchAll(/(?<=[{,(\s])(\w+)=(?!=)/g)].map((m) => m[1]), tone = [...new RegExp("^TONE = \\{(.*)\\}", 'm').exec(script)[1].matchAll(/'(\w+)':/g)].map((m) => m[1]);
  const [, plantNumbers] = /def plant_graph[\s\S]*?graph\.numbers\(([\s\S]*?), \*\*TONE\)/.exec(script);
  for (const file of ['ImpostorQuad', 'ImpostorSurface', 'PlantSurface']) {
    const [, feeds, outputs] = new RegExp(`graph\\.code\\('${file}', \\{([\\s\\S]*?)\\}, 3, ([^)]*)\\)`).exec(script), pins = new Set();
    for (const [, pin] of feeds.matchAll(/'(\w+)':/g)) if (!['Default', 'Shadow'].includes(pin)) pins.add(pin); // (those of a node within)
    for (const [, names] of feeds.matchAll(/for name in \(([^)]*)\)/g)) for (const [, pin] of names.matchAll(/'(\w+)'/g)) pins.add(pin);
    if (/\*TONE/.test(feeds)) tone.forEach((pin) => pins.add(pin));
    if (/\*\*axes/.test(feeds)) ['PlantX', 'PlantY', 'PlantZ'].forEach((pin) => pins.add(pin));
    if (/\*\*numbers/.test(feeds)) [...keys(plantNumbers), ...tone].forEach((pin) => pins.add(pin));
    keys(` ${outputs}`).forEach((output) => pins.add(output));
    // in the shaders a pin or an output begins with a capital, and nothing else does but what the engine and the shared file bring
    const code = ours[`Shaders/${file}.hlsl`].replace(/\/\/.*/g, ''), read = [...code.matchAll(/(?<![.\w#])([A-Z]\w*)/g)].map((m) => m[1]).filter((name) => !/^SeedThree|Sampler$|^(Parameters|PIXELSHADER)$/.test(name));
    assert.deepEqual([...new Set(read)].sort(), [...pins].sort(), file);
    for (const output of keys(` ${outputs}`)) assert.match(code, new RegExp(`(^|[^.\\w])${output} = `), `${file} writes ${output}`);
  }
});

// ---- packs: real levels of real plants, small pictures, an impostor that shows nothing ----

const texture = (w, h, rgba) => new DataTexture(new Uint8Array(Array.from({ length: w * h }, () => rgba).flat()), w, h);

async function packOf(name, species) {
  const assets = placeholderAssets(species); for (const picture of Object.values(assets)) if (picture?.isTexture) picture.flipY = true; // (as loaded ones are)
  const { group } = generate({ species, seed: 1, assets }), side = 128, blank = () => [{ data: new Uint8Array(side * side * 4).fill(90), width: side, height: side }];
  const own = species === 'saguaro' ? { limbs: 'bare', transmit: [0.8, 0.62, 0.3], light: { ambient: 0.03, distortion: 0.35, power: 5, scale: 2.5 } } : { transmit: [0.2, 0.3, 0.02], selfShadowFloor: 0.2 };
  const last = group.levels.at(-1), far = () => createImpostor({ grid: 16, frameSize: 8, side, center: [0, 5, 0], radius: 7, height: 11, albedo: blank(), nd: blank(), opacity: 0.6 }, { name: last.object.name.replace(/_LOD\d$/, ''), lodName: 'LOD3', roughness: 0.6, ...own });
  // the farthest level's leaves as a graphics card would have pictured them: whole twigs, with a tone and the light through them; and two of the piles as needles, which are drawn by their share
  const twigs = []; if (species !== 'saguaro') last.object.traverse((o) => { if (o.isInstancedMesh) twigs.push(o); });
  for (const [i, o] of twigs.entries()) {
    const card = new MeshStandardMaterial({ map: texture(8, 4, [90, 120, 60, 200]), normalMap: texture(8, 4, [128, 128, 255, 255]), roughnessMap: texture(8, 4, [255, 150, 0, 255]), alphaTest: 0.12, side: DoubleSide });
    Object.assign(card.userData, { drawnAlphaTest: 0.35, cardCover: { value: 1.25 }, cardTone: { uTone: { value: new Vector4(1.3, 1.1, 1, 0.9) }, uToneEnd: { value: new Vector2(0.85, 0.8) } }, gltfDiffuseTransmission: { factor: 1, color: [0.1, 0.2, 0.02], map: texture(8, 4, [60, 200, 90, 255]) }, ...(i % 2 && { byShare: 1.6 }) });
    Object.defineProperty(card.userData, 'drawn', { value: { shadowCut: 0.49, ...(i === 0 && { haze: { level: 1.5, range: [0.07, 0.7] }, shadowFloor: 0.3 }) } });
    o.material = card;
  }
  group.addLevel(far(), Math.max(120, last.distance * 1.7), 0.05);
  return { name, files: await packFiles({ group, far: far(), name }) };
}

const scratch = mkdtempSync(join(tmpdir(), 'seedthree-unreal-'));
test.after(() => rmSync(scratch, { recursive: true, force: true }));

/** Unpacks a pack, runs its script against the stand-in, and gives back what that says was made. */
function made({ name, files }, { times = 1, variants = '' } = {}) {
  const folder = join(scratch, name), out = join(scratch, `${name}.json`);
  for (const [path, data] of Object.entries(files)) { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), data); }
  const { status, stderr } = run(python, [beside('run.py'), join(folder, 'unreal/make_plant.py'), folder, out, `${times}`], { env: { ...process.env, UNREAL_VARIANTS: variants, PYTHONDONTWRITEBYTECODE: '1' } });
  assert.equal(status, 0, stderr);
  return JSON.parse(readFileSync(out, 'utf8'));
}
/** The same pack with fewer levels, as a plant for phones has them, or a willow: `nodes` and `distances` alone say which there are, and the impostor's is the last. */
function fewer({ name, files }, as, keep) {
  const { [`${name}_impostor.json`]: text, [`${name}.glb`]: model, ...rest } = files, plant = JSON.parse(Buffer.from(text).toString());
  const less = { ...plant, model: `${as}.glb`, nodes: keep.map((i) => plant.nodes[i]), distances: keep.map((i, k) => (k ? plant.distances[i] : 0)) };
  return { name: as, files: { ...rest, [`${as}.glb`]: model, [`${as}_impostor.json`]: Buffer.from(JSON.stringify(less)) } };
}

let kept = null; // (made once for all tests)
const packs = () => (kept ??= (async () => {
  const all = [await packOf('Test_Oak', 'whiteOak'), await packOf('Test_Saguaro', 'saguaro')], more = process.env.SEEDTHREE_PACKS, files = (folder, path = '') => readdirSync(join(folder, path), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(folder, `${path}${e.name}/`) : [[`${path}${e.name}`, readFileSync(join(folder, path, e.name))]]));
  all.push(fewer(all[0], 'Test_Oak_of_three', [1, 2, 3]), fewer(all[1], 'Test_Saguaro_of_two', [2, 3]));
  if (more) for (const name of readdirSync(more)) all.push({ name, files: { ...Object.fromEntries(files(join(more, name))), ...Object.fromEntries(Object.entries(ours).map(([path, text]) => [`unreal/${path}`, text])) } });
  return all.map((pack) => ({ ...pack, ...made(pack) }));
})());

/** A .glb's JSON, and the numbers of an accessor from the i-th thing on. */
function openGLB(glb) {
  const b = Buffer.from(glb), n = b.readUInt32LE(12), json = JSON.parse(b.toString('utf8', 20, 20 + n)), WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const at = (index, i) => { const a = json.accessors[index], start = 28 + n + (json.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0), w = WIDTH[a.type]; return Array.from({ length: w }, (_, k) => (a.componentType === 5126 ? b.readFloatLE(start + (i * w + k) * 4) : b[start + i * w + k] / 255)); };
  return { json, at, count: (index) => json.accessors[index].count };
}
const near = (a, b, off, what) => assert.ok(a.length === b.length && a.every((v, k) => Math.abs(v - b[k]) <= off), `${what}: ${a.slice(0, 4)} is not ${b.slice(0, 4)}`);
const three = (v) => v.slice(0, 3), swapped = ([x, y, z]) => [x, z, y]; // (the file's y and z change places)

test('the script makes of a pack what its files say: the levels, their numbers, distances and pictures', { skip: withoutPython }, async () => {
  for (const { name, files, assets, log } of await packs()) {
    const plant = JSON.parse(Buffer.from(files[`${name}_impostor.json`]).toString()), { json, at, count } = openGLB(files[`${name}.glb`]), here = `/Game/SeedThree/${name}`, mesh = assets[`${here}/${name}`];
    assert.deepEqual(log.map(([kind]) => kind), ['log'], `${log}`); // (nothing to warn of)
    assert.ok(!Object.keys(assets).some((path) => path.includes('/import/')), 'what was imported in between is gone');
    const byName = Object.fromEntries(json.nodes.map((node, i) => [node.name, i])), root = json.nodes.find((node) => node.children?.includes(byName[plant.nodes[0]])), sink = root.matrix?.slice(12, 15) ?? [0, 0, 0];
    const parts = (i) => [...('mesh' in json.nodes[i] ? json.meshes[json.nodes[i].mesh].primitives : []), ...(json.nodes[i].children ?? []).flatMap(parts)];
    const levels = plant.nodes.slice(0, -1).map((node, i) => ({ from: plant.distances[i], to: plant.distances[i + 1], parts: parts(byName[node]) })).filter((level) => level.from < level.to);

    // the mesh: every level that is ever shown, then the impostor
    assert.deepEqual([mesh.nanite, mesh.collision, mesh.auto, mesh.levels.length], [false, false, false, levels.length + 1], name);
    const slots = mesh.properties.static_materials.map((slot) => slot.material_interface);
    for (const [i, level] of levels.entries()) {
      assert.deepEqual(mesh.levels[i].parts.map((part) => slots[part.slot]), level.parts.map((part) => `${here}/${json.materials[part.material].name}`), `materials of level ${i}`);
      assert.deepEqual([mesh.levels[i].build.recompute_normals, mesh.levels[i].build.recompute_tangents, mesh.levels[i].build.use_full_precision_u_vs, mesh.levels[i].build.generate_lightmap_u_vs, mesh.levels[i].build.distance_field_resolution_scale], [false, true, true, false, i ? 0 : 1]);
      for (const [k, { attributes: a, indices, material }] of level.parts.entries()) {
        const part = mesh.levels[i].parts[k], share = 'byShare' in (json.materials[material].extras ?? {}); assert.deepEqual([part.vertices, part.corners], [count(a.POSITION), count(indices)]);
        for (const { vertex, P, N, UV, C } of part.some) {
          near(P, swapped(at(a.POSITION, vertex).map((v, c) => 100 * (v + sink[c]))), 0.01, `${name} level ${i}, place of vertex ${vertex}`);
          near(N, swapped(at(a.NORMAL, vertex)), 1e-5, 'normal'); near(UV, at(a.TEXCOORD_0, vertex), 1e-5, 'place in the picture');
          const color = 'COLOR_0' in a ? at(a.COLOR_0, vertex) : [1, 1, 1]; // (as a material reads it)
          near(C, [...three(color), share ? (Math.floor(vertex / 4) % 61) / 60 : color[3] ?? 1], 0.6 / 255, `${name} level ${i}, colour of vertex ${vertex}`);
        }
      }
    }
    // each level begins where the plant looks as large as at its distance through a lens of 50 degrees
    for (const [i, from] of [...levels.slice(1).map((level) => level.from), plant.distances.at(-1)].entries()) near([mesh.levels[i + 1].screen], [mesh.radius / 100 / (from * Math.tan((25 * Math.PI) / 180))], 1e-6, `level ${i + 1} from ${from} m on`);
    assert.ok(mesh.levels.every((level, i) => !i || level.screen < mesh.levels[i - 1].screen));

    // the impostor: its quad across the plant's sphere, and its numbers
    const quad = mesh.levels.at(-1), center = swapped(plant.center.map((v, c) => 100 * (v + sink[c]))), r = 100 * plant.radius;
    assert.deepEqual([quad.parts.length, quad.parts[0].vertices, quad.parts[0].corners], [1, 293, 1542]);
    near(quad.parts[0].some[0].P, [center[0] - r, center[1], center[2] - r], 0.02, 'lower left of the quad'); near(quad.parts[0].some[1].P, [center[0] + r / 4, center[1], center[2]], 0.02, 'a corner in its middle'); assert.deepEqual(quad.parts[0].some[1].UV, [0.625, 0.5]);
    near(quad.parts[0].some[2].P, [center[0] + r / 8, center[1], center[2] + r / 8], 0.02, 'the end of the strip for the trunk'); assert.deepEqual(quad.parts[0].some[2].UV, [2.5625, 0.5625]); // (u + 2 marks it)
    const impostor = assets[slots[quad.parts[0].slot]], n = impostor.parameters, { tone } = plant;
    assert.equal(impostor.parent, '/Game/SeedThree/M_SeedThree_Impostor');
    for (const [key, value] of Object.entries({
      Centre: center, Size: r, AxisX: [1, 0, 0], AxisY: [0, 0, 1], AxisZ: [0, 1, 0], Views: [plant.grid, plant.frameSize, plant.maxMip], Limbs: { undefined: 0, true: 1, bare: 2 }[plant.limbs],
      Switch: [plant.distances.at(-1), plant.coverGain, 0], Roughness: [plant.crownGlow ? plant.farRoughness : plant.roughness, plant.farRoughness, 0], Transmission: plant.transmission, Leaves: plant.crownGlow ? MANY_LEAVES : OWN_LIGHT, ShadowFloor: plant.shadowFloor ?? 0,
      ToneAt0: three(tone.cosines), ToneAt1: tone.cosines.slice(3), Tone0: three(tone.values), Tone1: tone.values.slice(3),
    })) near([n[key]].flat().slice(0, Array.isArray(value) ? 3 : 1), [value].flat(), 1e-4 * Math.max(1, Math.abs(r)), `${name} ${key}`);
    const set = (path) => { const { srgb, compression_settings: kind, flip_green_channel: flip, mip_gen_settings: mips } = assets[path].properties; return [srgb, kind, flip, mips]; }, AVERAGE = 'TMGS_SIMPLE_AVERAGE';
    assert.deepEqual([set(n.Albedo), set(n.NormalDepth)], [[true, 'TC_BC7', false, AVERAGE], [false, 'TC_VECTOR_DISPLACEMENTMAP', false, AVERAGE]]);
    for (const path of [n.Albedo, n.NormalDepth]) { const p = assets[path].properties; assert.deepEqual([assets[path].file.size, p.filter, p.address_x, p.address_y, p.never_stream], [[plant.grid * plant.frameSize, plant.grid * plant.frameSize], 'TF_TRILINEAR', 'TA_CLAMP', 'TA_CLAMP', true]); }

    // the materials of the other levels
    for (const index of new Set(levels.flatMap((level) => level.parts.map((part) => part.material)))) {
      const m = json.materials[index], { extras: x = {}, pbrMetallicRoughness: pbr, name: called } = m, light = m.extensions?.KHR_materials_diffuse_transmission, cut = m.alphaMode === 'MASK', own = x.lightThrough;
      const instance = assets[`${here}/${called}`], q = instance.parameters, cuts = !cut ? [0] : x.byShare || !x.alphaCutoffs ? [m.alphaCutoff ?? 0.5] : x.alphaCutoffs, how = instance.properties.base_property_overrides, haze = x.alphaHaze ?? { level: 99, low: 1, high: 1 };
      const is = (key, value) => near([q[key]].flat().slice(0, [value].flat().length), [value].flat(), 1e-5, `${called} ${key}`);
      assert.equal(instance.parent, '/Game/SeedThree/M_SeedThree_Plant'); assert.deepEqual([how.blend_mode, how.shading_model, how.two_sided], [cut ? 'BLEND_MASKED' : 'BLEND_OPAQUE', light ? 'MSM_TWO_SIDED_FOLIAGE' : 'MSM_DEFAULT_LIT', !!light || !!m.doubleSided], called);
      is('Color', three(pbr.baseColorFactor ?? [1, 1, 1])); is('Roughness', pbr.roughnessFactor ?? 1); is('UseVertexColor', +levels.some((level) => level.parts.some((part) => part.material === index && 'COLOR_0' in part.attributes)));
      for (let i = 0; i < 12; i++) near([q[`Cuts${Math.floor(i / 3)}`][i % 3]], [cuts[Math.min(i, cuts.length - 1)]], 1e-5, `${called}, cut of mip ${i}`);
      is('ByShare', x.byShare ?? 0); is('Haze', [haze.level, haze.low, haze.high]); is('ShadowCut', x.alphaShadow ?? 1); is('ShadowFloor', x.shadowFloor ?? 0); is('Tone0', three(x.tone?.values ?? [1, 1, 1])); is('Tone1', x.tone?.values.slice(3) ?? [1, 1, 1]);
      is('Card', +!!(light && cut)); is('Many', +!!(light && cut && !own)); is('OneLeaf', own ? OWN_LIGHT : ONE_LEAF);
      if (x.tone || x.byShare || own || !light || !cut) is('Single', 0); else assert.ok(q.Single === 0 || q.Single === 1);
      is('Transmission', own?.color ?? (light?.diffuseTransmissionColorFactor ?? [0, 0, 0]).map((c) => 0.7 * light?.diffuseTransmissionFactor * c || 0));
      for (const [pin, picture, looks] of [['BaseColor', pbr.baseColorTexture, [true, 'TC_BC7', false, AVERAGE]], ['Relief', m.normalTexture, [false, 'TC_NORMALMAP', true, AVERAGE]], ['RoughnessMap', pbr.metallicRoughnessTexture, [false, 'TC_DEFAULT', false, AVERAGE]], ['Shine', light?.diffuseTransmissionColorTexture, [false, 'TC_DEFAULT', false, AVERAGE]]]) {
        assert.equal(!!q[pin], !!picture, `${called} ${pin}`); if (!picture) continue; const image = json.images[json.textures[picture.index].source];
        assert.deepEqual([set(q[pin]), assets[q[pin]].file.bytes, assets[q[pin]].file.ending], [looks, json.bufferViews[image.bufferView].byteLength, image.mimeType === 'image/png' ? '.png' : '.jpg'], `${called} ${pin}`);
        if (pin === 'BaseColor' && image.mimeType === 'image/png') is('Picture', assets[q[pin]].file.size);
      }
    }
  }
});

test('leaves: one by one, many as one, or with a light of their own, by what the file says and how the cards stand', { skip: withoutPython }, async () => {
  const [oak, saguaro] = await packs(), of = ({ name, assets }, material) => { const { Single, Many, OneLeaf, Transmission } = assets[`/Game/SeedThree/${name}/${material}`].parameters; return [Single, Many, three(OneLeaf), Transmission.some((v) => v > 0)]; };
  assert.deepEqual(of(oak, 'White_Oak_leaves'), [1, 1, ONE_LEAF, true]); assert.deepEqual(of(oak, 'White_Oak_twigs'), [0, 1, ONE_LEAF, true]); assert.deepEqual(of(oak, 'White_Oak_bark'), [0, 0, ONE_LEAF, false]);
  assert.deepEqual(of(saguaro, 'Saguaro_spines'), [0, 0, OWN_LIGHT, true]); assert.deepEqual(of(saguaro, 'Saguaro_skin'), [0, 0, ONE_LEAF, false]);
  // two cards across each other for one leaf (a fig): each by its own lean, one would be bright and the other dark
  const { group } = generate({ species: 'fig', seed: 1 }), blank = [{ data: new Uint8Array(128 * 128 * 4).fill(90), width: 128, height: 128 }], far = () => createImpostor({ grid: 16, frameSize: 8, side: 128, center: [0, 2, 0], radius: 3, height: 4, albedo: blank, nd: blank, opacity: 0.6 }, { name: 'Fig', lodName: 'LOD3' }); group.addLevel(far(), 120, 0.05);
  const fig = { name: 'Test_Fig', files: await packFiles({ group, far: far(), name: 'Test_Fig' }) }, leaves = Object.entries(made(fig).assets).filter(([path, asset]) => /leaves$/.test(path) && asset.parameters);
  assert.ok(leaves.length > 0); for (const [path, { parameters }] of leaves) assert.deepEqual([parameters.Single, parameters.Many], [0, 1], path);
});

test('run again it makes the same once more in its place; and it goes with an importer that turns files another way or sorts them into folders, and without a renderer', { skip: withoutPython }, async () => {
  const [oak, saguaro] = await packs(), { name, files } = saguaro;
  assert.deepEqual(made({ name, files }, { times: 2 }).assets, saguaro.assets);
  const turned = made({ name, files }, { variants: 'turned folders' }), { parameters: n } = turned.assets[`/Game/SeedThree/${name}/${name}_impostor`];
  assert.deepEqual(turned.log.map(([kind]) => kind), ['warning', 'log']); assert.deepEqual([n.AxisX, n.AxisY, n.AxisZ].map(three), [[0, 1, 0], [0, 0, 1], [1, 0, 0]]);
  assert.equal(turned.assets[`/Game/SeedThree/${name}/${name}`].levels.length, saguaro.assets[`/Game/SeedThree/${name}/${name}`].levels.length); assert.ok(oak);
  // an editor without a renderer compiles nothing and says so; all the rest is made
  const blind = made({ name, files }, { variants: 'blind' }); assert.deepEqual(blind.assets, saguaro.assets); assert.deepEqual(blind.log.map(([kind]) => kind), ['warning', 'warning', 'log']);
  // a commandlet has no tools for static meshes: the script says how to start it instead
  const { status, stderr } = run(python, [beside('run.py'), join(scratch, name, 'unreal/make_plant.py'), join(scratch, name), join(scratch, 'nothing.json')], { env: { ...process.env, UNREAL_VARIANTS: 'commandlet', PYTHONDONTWRITEBYTECODE: '1' } });
  assert.notEqual(status, 0); assert.match(stderr, /-ExecutePythonScript/); assert.ok(!existsSync(join(scratch, 'nothing.json')));
});

// ---- the materials as shaders ----

/** A material's graph as HLSL, the way Unreal writes it: each Custom node a function, its pins the arguments. shadow: in the pass that draws a shadow map. */
function hlslOf({ nodes, looks }, vertex, shadow) {
  const lines = [], functions = [], done = new Map(), WIDTH = { CMOT_FLOAT1: 1, CMOT_FLOAT3: 3 };
  const type = (n) => (n === 'Texture2D' ? n : n === 1 ? 'MaterialFloat' : `MaterialFloat${n}`), number = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);
  const local = (code, n) => { lines.push(`${type(n)} Local${lines.length} = ${code};`); return [`Local${lines.length - 1}`, n]; };
  const channel = (code, output) => [`${code}.${['rgb', 'r', 'g', 'b', 'a', 'rgba'][output]}`, [3, 1, 1, 1, 1, 4][output]];
  const at = (i, output = 0) => { const key = `${i}.${output}`; if (!done.has(key)) done.set(key, make(nodes[i], i, output)); return done.get(key); };
  function make({ kind, properties: p, feeds }, i, output) {
    const fed = (pin) => { assert.ok(feeds[pin], `${kind}: nothing goes into ${pin}`); return at(...feeds[pin]); };
    if (/Vertex(Color|Interpolator)|TwoSided|CameraVector|ScreenPosition|TextureSample/.test(kind)) assert.ok(!vertex, `${kind} is for pixels`);
    const spaces = [p.transform_source_type, p.transform_type].map((space) => space?.replace(/^TRANSFORM(POSSOURCE|SOURCE)?_/, '')); if (spaces.includes('INSTANCE')) assert.ok(vertex, 'pixels know no instance');
    switch (kind) {
      case 'Constant': return [number(p.r), 1];
      case 'Constant3Vector': return [`MaterialFloat3(${three(p.constant).map(number)})`, 3];
      case 'ScalarParameter': return [`Material.${p.parameter_name}.x`, 1];
      case 'VectorParameter': return channel(`Material.${p.parameter_name}`, output);
      case 'TextureObjectParameter': return [p.parameter_name, 'Texture2D'];
      case 'TextureSampleParameter2D': { if (!done.has(i)) done.set(i, local(`Texture2DSample(${p.parameter_name}, ${p.parameter_name}Sampler, Parameters.TexCoords)`, 4)); const [code] = done.get(i); return p.sampler_type === 'SAMPLERTYPE_NORMAL' ? [`(${code}.rgb * 2.0 - 1.0)`, 3] : channel(code, output); }
      case 'VertexColor': return channel('Parameters.VertexColor', output);
      case 'TextureCoordinate': return ['Parameters.TexCoords', 2];
      case 'TwoSidedSign': return ['Parameters.TwoSidedSign', 1];
      case 'CameraVectorWS': return ['Parameters.CameraVector', 3];
      case 'CameraPositionWS': return ['ResolvedView.CameraOrigin', 3];
      case 'SkyAtmosphereLightDirection': return ['ResolvedView.AtmosphereLight', 3];
      case 'ScreenPosition': assert.equal(output, 1); return ['Parameters.SvPosition.xy', 2];
      case 'ViewProperty': return { MEVP_TAN_HALF_FIELD_OF_VIEW: ['ResolvedView.TanHalfFieldOfView', 2], MEVP_TEMPORAL_SAMPLE_INDEX: ['ResolvedView.TemporalSampleIndex', 1] }[p.property_];
      case 'WorldPosition': { const relative = p.world_position_shader_offset === 'WPT_CAMERA_RELATIVE_NO_OFFSETS'; assert.equal(relative, !vertex); return [relative ? 'Parameters.WorldPosition_CamRelative' : 'Parameters.WorldPosition', 3]; }
      case 'ShadowReplace': { const both = [fed('Default'), fed('Shadow')]; assert.equal(both[0][1], both[1][1]); return both[+shadow]; }
      case 'Multiply': case 'Subtract': { const [a, b] = [fed('A'), fed('B')]; assert.ok(a[1] === b[1] || b[1] === 1); return local(`${a[0]} ${kind === 'Multiply' ? '*' : '-'} ${b[0]}`, a[1]); }
      case 'TransformPosition': return local(`mul(MaterialFloat4(${fed('Input')[0]}, 1.0), Primitive.${{ 'WORLD,INSTANCE': 'WorldToInstance', 'INSTANCE,WORLD': 'InstanceToWorld' }[spaces]}).xyz`, 3);
      case 'Transform': {
        let [code, n] = fed('Input'); assert.equal(n, 3);
        if (spaces[0] === 'VIEW') [code] = local(`ResolvedView.ViewRight * ${code}.x + ResolvedView.ViewUp * ${code}.y + ResolvedView.ViewForward * ${code}.z`, 3);
        else if (spaces[0] === 'INSTANCE') [code] = local(`mul(${code}, (float3x3)Primitive.InstanceToWorld)`, 3);
        return { WORLD: () => [code, 3], INSTANCE: () => local(`mul(${code}, (float3x3)Primitive.WorldToInstance)`, 3), TANGENT: () => local(`mul(Parameters.TangentToWorld, ${code})`, 3) }[spaces[1]]();
      }
      case 'VertexInterpolator': return [`Parameters.Interpolated[${nodes.slice(0, i).filter((node) => node.kind === kind).length}]`, 3];
      case 'Custom': {
        if (!done.has(i)) {
          const name = `CustomExpression${functions.length}`, more = (p.additional_outputs ?? []).map((o) => [o.output_name, WIDTH[o.output_type]]), pins = p.inputs.map(({ input_name: pin }) => [pin, ...fed(pin)]), returns = type(WIDTH[p.output_type]);
          const takes = [...pins.map(([pin, , n]) => (n === 'Texture2D' ? `Texture2D ${pin}, SamplerState ${pin}Sampler` : `${type(n)} ${pin}`)), ...more.map(([output_, n]) => `inout ${type(n)} ${output_}`)];
          functions.push(`${returns} ${name}(FMaterial${vertex ? 'Vertex' : 'Pixel'}Parameters Parameters, ${takes.join(', ')})\n{\n${p.code}\n}\n`);
          lines.push(...more.map(([output_, n]) => `${type(n)} ${name}_${output_} = 0.0;`), `${returns} ${name}_return = ${name}(${['Parameters', ...pins.map(([, code, n]) => (n === 'Texture2D' ? `${code}, ${code}Sampler` : code)), ...more.map(([output_]) => `${name}_${output_}`)].join(', ')});`);
          done.set(i, [[`${name}_return`, WIDTH[p.output_type]], ...more.map(([output_, n]) => [`${name}_${output_}`, n])]);
        }
        return done.get(i)[output];
      }
      default: return assert.fail(`no such node here: ${kind}`);
    }
  }
  const { WorldPositionOffset: moves, ...seen } = nodes[looks.MP_MATERIAL_ATTRIBUTES[0]].feeds, numbers = nodes.filter((n) => /^(Scalar|Vector)Parameter$/.test(n.kind)), textures = nodes.filter((n) => /^Texture(Object|Sample)Parameter/.test(n.kind));
  let body;
  if (vertex) {
    const goes = moves ? at(...moves)[0] : '0.0', carried = nodes.filter((n) => n.kind === 'VertexInterpolator').map((n) => at(...n.feeds.VS)[0]); assert.ok(carried.length <= 4);
    body = `float3 GetMaterialWorldPositionOffset(FMaterialVertexParameters Parameters, out float3 Interpolated[4])\n{\n${lines.join('\n')}\n${[0, 1, 2, 3].map((k) => `Interpolated[${k}] = ${carried[k] ?? '0.0'};`).join('\n')}\nreturn ${goes};\n}\n`;
  } else {
    const sets = Object.entries(seen).map(([look, feed]) => { const [code, n] = at(...feed); assert.equal(n, /Color|Normal/.test(look) ? 3 : 1, look); return `m.${look} = ${code};`; });
    body = `FPixelMaterialInputs CalcPixelMaterialInputs(FMaterialPixelParameters Parameters)\n{\nFPixelMaterialInputs m = (FPixelMaterialInputs)0;\n${lines.join('\n')}\n${sets.join('\n')}\nreturn m;\n}\n`;
  }
  return `struct FMaterialNumbers { ${numbers.map((n) => `float4 ${n.properties.parameter_name};`).join(' ')} };\ncbuffer Numbers { FMaterialNumbers Material; };\n${textures.map((t) => `Texture2D ${t.properties.parameter_name};\nSamplerState ${t.properties.parameter_name}Sampler;`).join('\n')}\n${functions.join('\n')}${body}`;
}

/** What the compilers say to a material in one stage and pass: '' for nothing. */
function compiled(material, stage, shadow) {
  const file = join(scratch, `${stage}.hlsl`), defines = { VERTEXSHADER: stage === 'vs', PIXELSHADER: stage === 'ps', RAYHITGROUPSHADER: stage === 'hit', SHADOW_DEPTH_SHADER: shadow };
  writeFileSync(file, readFileSync(beside('engine.hlsl'), 'utf8').replace(/^MATERIAL$/m, () => hlslOf(material, stage === 'vs', shadow)));
  const say = ({ status, stdout, stderr }) => `${stdout}${stderr}`.split('\n').filter((line) => /error|warning/i.test(line)).join('\n') || (status ? 'failed' : '');
  const told = [say(run(dxc, ['-T', stage === 'hit' ? 'lib_6_6' : `${stage}_6_6`, ...(stage === 'hit' ? [] : ['-E', 'Main']), '-Fo', join(scratch, 'shader.bin'), ...Object.entries(defines).flatMap(([k, v]) => ['-D', `${k}=${+v}`]), file]))];
  if (fxc && stage !== 'hit') told.push(say(run(fxc, ['/nologo', '/T', `${stage}_5_0`, '/E', 'Main', '/Fo', join(scratch, 'shader.bin'), ...Object.entries(defines).flatMap(([k, v]) => ['/D', `${k}=${+v}`]), file])));
  return told.filter(Boolean).join('\n');
}

test('both materials compile without a warning: vertices, pixels, what a ray hits, and in a shadow map', { skip: withoutDxc }, async () => {
  const [{ assets }] = await packs(), materials = ['M_SeedThree_Impostor', 'M_SeedThree_Plant'].map((name) => [name, assets[`/Game/SeedThree/${name}`]]);
  for (const [name, material] of materials) for (const [stage, shadow] of [['vs', false], ['ps', false], ['hit', false], ['vs', true], ['ps', true]]) assert.equal(compiled(material, stage, shadow), '', `${name}, ${stage}${shadow ? ', shadow map' : ''}`);
  // (and the check does notice: a ray has no neighbours, an output is one of the names the code assigns)
  const [, plant] = structuredClone(materials[1]), custom = plant.nodes.find((node) => node.kind === 'Custom'); custom.properties.code = custom.properties.code.replace('#if PIXELSHADER', '#if 1');
  assert.notEqual(compiled(plant, 'hit', false), ''); custom.properties.additional_outputs[0].output_name = 'Covers'; assert.notEqual(compiled(plant, 'ps', false), '');
});
