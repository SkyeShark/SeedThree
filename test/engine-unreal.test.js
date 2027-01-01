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
  assert.deepEqual(Object.keys(ours).sort(), ['README.md', 'Shaders/Aside.hlsl', 'Shaders/HandOver.hlsl', 'Shaders/HandOverPixel.hlsl', 'Shaders/ImpostorQuad.hlsl', 'Shaders/ImpostorSurface.hlsl', 'Shaders/PlantSurface.hlsl', 'Shaders/seedthree_impostor.hlsl', 'make_plant.py']);
  for (const name of ['M_SeedThree_Plant', 'M_SeedThree_Impostor', 'OneLeaf', 'ManyLeaves', 'Leaves', 'Snow']) assert.ok(script.includes(name) && ours['README.md'].includes(`\`${name}\``), name);
  // (the editor's Python is 3.11: it knows no quotes of the same kind within an f-string's braces)
  for (const [, braces] of script.matchAll(/f'[^'\n]*\{([^}\n]*)$/gm)) assert.fail(`an f-string that ends within its braces: ${braces}`);
});

test('the script gives each shader the pins it reads, no more, and takes each of its outputs', () => {
  const keys = (text) => [...text.matchAll(/(?<=[{,(\s])(\w+)=(?!=)/g)].map((m) => m[1]), tone = [...new RegExp("^TONE = \\{(.*)\\}", 'm').exec(script)[1].matchAll(/'(\w+)':/g)].map((m) => m[1]);
  const [, plantNumbers] = /def plant_graph[\s\S]*?graph\.numbers\(([\s\S]*?), \*\*TONE\)/.exec(script);
  for (const file of ['Aside', 'HandOver', 'HandOverPixel', 'ImpostorQuad', 'ImpostorSurface', 'PlantSurface']) {
    const [, feeds, outputs = ''] = new RegExp(`\\.code\\('${file}', \\{([\\s\\S]*?)\\}, [13](?:, ([^)]*))?\\)`).exec(script), pins = new Set();
    for (const [, pin] of feeds.matchAll(/'(\w+)':/g)) if (!['Default', 'Shadow'].includes(pin)) pins.add(pin); // (those of a node within)
    for (const [, names] of feeds.matchAll(/for name in \(([^)]*)\)/g)) for (const [, pin] of names.matchAll(/'(\w+)'/g)) pins.add(pin);
    if (/\*TONE/.test(feeds)) tone.forEach((pin) => pins.add(pin));
    if (/\*\*axes/.test(feeds)) (file === 'HandOver' ? ['Forward', 'Right', 'Up'] : ['PlantX', 'PlantY', 'PlantZ']).forEach((pin) => pins.add(pin));
    if (/\*\*at\b/.test(feeds)) ['InShadowMap', 'Pixel'].forEach((pin) => pins.add(pin));
    if (/\*\*pixels/.test(feeds)) ['InShadowMap', 'Pixel', 'Shown', 'Turn'].forEach((pin) => pins.add(pin));
    if (/\*\*numbers/.test(feeds)) [...keys(plantNumbers), ...tone].forEach((pin) => pins.add(pin));
    keys(` ${outputs}`).forEach((output) => pins.add(output));
    // in the shaders a pin or an output begins with a capital, and nothing else does but what the engine and the shared file bring
    const code = ours[`Shaders/${file}.hlsl`].replace(/\/\/.*/g, ''), read = [...code.matchAll(/(?<![.\w#])([A-Z]\w*)/g)].map((m) => m[1]).filter((name) => !/^SeedThree|Sampler$|^(Parameters|View|PIXELSHADER)$/.test(name));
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
/** The same pack with fewer levels, as a weeping willow has them: `nodes` and `distances` alone say which there are, and the impostor's is the last. */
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
    for (const material of ['M_SeedThree_Plant', 'M_SeedThree_Impostor']) assert.equal(assets[`/Game/SeedThree/${material}`].properties.dithered_lod_transition, false); // (Unreal's own fade: the materials hand over themselves)
    const byName = Object.fromEntries(json.nodes.map((node, i) => [node.name, i])), root = json.nodes.find((node) => node.children?.includes(byName[plant.nodes[0]])), sink = root.matrix?.slice(12, 15) ?? [0, 0, 0];
    const parts = (i) => [...('mesh' in json.nodes[i] ? json.meshes[json.nodes[i].mesh].primitives : []), ...(json.nodes[i].children ?? []).flatMap(parts)];
    const levels = plant.nodes.slice(0, -1).map((node, i) => ({ from: plant.distances[i], to: plant.distances[i + 1], parts: parts(byName[node]) })).filter((level) => level.from < level.to);

    // the mesh: the nearest level, then each together with the next one, for the hand-over, and the last, the impostor, by itself
    const last = levels.length, from = [...levels.map((level) => level.from), plant.distances.at(-1)], held = [[0], ...levels.map((_, i) => [i, i + 1]), [last]];
    const size = mesh.low.map((v, c) => (mesh.high[c] - v) / 100), reach = Math.hypot(size[0], size[0], size[1], size[1], size[2]) / 2, gone = (i) => Math.max(1.02 * from[i], 1.15 * (from[i] - 0.7 * reach));
    for (let i = 1; i <= last; i++) from[i] = Math.max(from[i], Math.min(1.25 * from[i], Math.max(gone(i - 1) / 0.85 + 1.03 * reach, 1.5 * gone(i - 1)) / 0.9)); // (a wide plant keeps its levels longer)
    const starts = held.map(([a], i) => (i === 1 ? Math.max(Math.min(0.8 * (0.9 * from[1] - reach), (0.9 * from[1]) / 1.75), from[1] / 50) : gone(a)));
    assert.deepEqual([mesh.nanite, mesh.collision, mesh.auto, mesh.levels.length], [false, false, false, held.length], name);
    const slots = mesh.properties.static_materials.map((slot) => slot.material_interface);
    for (const [i, own] of held.entries()) {
      const parts_ = own.filter((level) => level < last).flatMap((level) => levels[level].parts.map((part) => ({ ...part, level })));
      assert.deepEqual(mesh.levels[i].parts.map((part) => slots[part.slot]), [...parts_.map((part) => `${here}/${json.materials[part.material].name}`), ...(own.includes(last) ? [`${here}/${name}_impostor`] : [])], `materials of LOD ${i}`);
      assert.deepEqual([mesh.levels[i].build.recompute_normals, mesh.levels[i].build.recompute_tangents, mesh.levels[i].build.use_full_precision_u_vs, mesh.levels[i].build.generate_lightmap_u_vs, mesh.levels[i].build.distance_field_resolution_scale], [false, true, true, false, i ? 0 : 1]);
      // a level that stays says so; one that goes has all pixels at nine tenths of the next one's distance and none at that, and the next one the other way round
      const there = from[own[1]], range = (level) => (own.length < 2 ? [0, 0] : level === own[0] ? [1000 + there, 1000 + 0.9 * there] : [1000 + 0.9 * there, 1000 + there]);
      for (const [k, part] of mesh.levels[i].parts.entries()) for (const { UV1 } of part.some) near(UV1, range(parts_[k]?.level ?? last), 1e-3, `${name} LOD ${i}, the range of part ${k}`);
      for (const [k, { attributes: a, indices, material }] of parts_.entries()) {
        const part = mesh.levels[i].parts[k], share = 'byShare' in (json.materials[material].extras ?? {}); assert.deepEqual([part.vertices, part.corners], [count(a.POSITION), count(indices)]);
        for (const { vertex, P, N, UV, C } of part.some) {
          near(P, swapped(at(a.POSITION, vertex).map((v, c) => 100 * (v + sink[c]))), 0.01, `${name} LOD ${i}, place of vertex ${vertex}`);
          near(N, swapped(at(a.NORMAL, vertex)), 1e-5, 'normal'); near(UV, at(a.TEXCOORD_0, vertex), 1e-5, 'place in the picture');
          const color = 'COLOR_0' in a ? at(a.COLOR_0, vertex) : [1, 1, 1]; // (as a material reads it)
          near(C, [...three(color), share ? (Math.floor(vertex / 4) % 61) / 60 : color[3] ?? 1], 0.6 / 255, `${name} LOD ${i}, colour of vertex ${vertex}`);
        }
      }
    }
    // each LOD begins where the plant looks as large as at its distance through a lens of 50 degrees
    for (const [i, start] of starts.entries()) if (i) near([mesh.levels[i].screen], [mesh.radius / 100 / (start * Math.tan((25 * Math.PI) / 180))], 1e-6, `LOD ${i} from ${start} m on`);
    assert.ok(mesh.levels.every((level, i) => !i || level.screen < mesh.levels[i - 1].screen));

    // the impostor: its quad across the plant's sphere, and its numbers
    const middle = mesh.low.map((v, c) => (v + mesh.high[c]) / 2); for (const path of new Set(slots)) { near(three(assets[path].parameters.Middle), middle, 0.01, `${path}: the middle that the distances are measured from`); near([...three(assets[path].parameters.Centre), assets[path].parameters.Size], [...swapped(plant.center.map((v, c) => 100 * (v + sink[c]))), 100 * plant.radius], 0.01, `${path}: the sphere that the clumps lie on`); }
    const quad = mesh.levels.at(-1), center = swapped(plant.center.map((v, c) => 100 * (v + sink[c]))), r = 100 * plant.radius;
    for (const lod of mesh.levels.slice(-2)) assert.deepEqual([lod.parts.at(-1).vertices, lod.parts.at(-1).corners], [293, 1542]);
    assert.equal(quad.parts.length, 1);
    // (it stands within the nearest level, so that the sphere around all LODs, by which Unreal measures foliage, is the plant's; the shader knows each vertex by its texture coordinates)
    for (const { P } of quad.parts[0].some) P.forEach((v, c) => assert.ok(v >= mesh.low[c] && v <= mesh.high[c], `${name}: the quad reaches out of the plant`));
    assert.deepEqual(quad.parts[0].some.map(({ UV }) => UV), [[0, 0], [0.625, 0.5], [2.5625, 0.5625]]); // (lower left, one in its middle, the end of the strip for the trunk: u + 2 marks it)
    assert.ok(quad.parts[0].some[1].P[0] > quad.parts[0].some[0].P[0] && quad.parts[0].some[1].P[2] > quad.parts[0].some[0].P[2], `${name}: the quad has a size`);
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
      assert.equal(instance.parent, '/Game/SeedThree/M_SeedThree_Plant'); assert.deepEqual([how.override_blend_mode ?? false, how.shading_model, how.two_sided], [false, light ? 'MSM_TWO_SIDED_FOLIAGE' : 'MSM_DEFAULT_LIT', !!light || !!m.doubleSided], called);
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

// ---- how one level hands over to the next ----

/** The end of a Custom node's body, from a word on, as a function of JavaScript: the hand-over is written in what both languages have. */
function inJavaScript(file, from, ...names) {
  const code = ours[`Shaders/${file}.hlsl`].replace(/\/\/.*/g, ''), body = code.slice(code.indexOf(from)).replaceAll('float ', 'let ');
  const does = { saturate: (x) => Math.min(1, Math.max(0, x)), frac: (x) => x - Math.floor(x), dot: (a, b) => a[0] * b[0] + a[1] * b[1], float2: (x, y) => [x, y], float: (x) => x, reversebits: (x) => { let r = 0; for (let i = 0; i < 32; i++) r = 2 * r + ((x >>> i) & 1); return r; } };
  const made = new Function(...Object.keys(does), ...names, body); return (...values) => made(...Object.values(does), ...values);
}

test('wherever the camera stands each pixel shows one level, and where Unreal changes from LOD to LOD the plant looks the same before and after', { skip: withoutPython }, () => {
  const shareOf = inJavaScript('HandOver', 'float share', 'away', 'Range'), pixelOf = inJavaScript('HandOverPixel', 'Turn = float', 'Share', 'Pixel', 'turn', 'InShadowMap', 'averaged', 'clumps', 'Turn'), ownsPixel = (share, pixel, turn, shadow) => pixelOf(share, pixel, turn, shadow, true, 0.5);
  // distances and reach of an oak, a tulip poplar, a rhododendron, a mushroom, a willow (without its third level), a plant of one level; of plants that are wide for their distances, a multiflora rose, a fig and another
  // rhododendron, and of a pawpaw, whose distances lie close together; and distances as somebody may set them in the app
  const plants = [[[0, 39, 78, 143], 22.4], [[0, 59, 118, 216], 22.4], [[0, 5, 10, 21], 2.94], [[0, 5, 10, 20], 0.2], [[0, 30, 120], 9], [[0, 40], 8], [[0, 5, 11, 21], 5], [[0, 8, 15, 28], 6.81], [[0, 5, 11, 21], 3.97], [[0, 18, 32, 49], 5.35],
    [[0, 35, 36, 37], 9], [[0, 5, 80, 81], 4], [[0, 12, 12.5, 400], 6]], narrow = 6, usual = 10;
  const asks = join(scratch, 'steps.py'), file = join(scratch, 'make_plant.py'); writeFileSync(file, script);
  writeFileSync(asks, `import json, runpy, sys\nsys.path.insert(0, sys.argv[1])\nmade = runpy.run_path(sys.argv[2])\nprint(json.dumps([made['steps_of'](*plant) for plant in json.loads(sys.argv[3])]))\n`);
  const { status, stdout, stderr } = run(python, [asks, beside('.'), file, JSON.stringify(plants)], { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } }); assert.equal(status, 0, stderr);
  const pixels = Array.from({ length: 97 }, (_, i) => [0.5 + i * 7, 0.5 + i * 3]), turns = [0, 1, 7];
  for (const [k, lods] of JSON.parse(stdout).entries()) {
    const [told, reach] = plants[k], at = [0, ...lods.slice(1, -1).map(([, held]) => held[1][2])], what = `levels from ${told}`, of = (x) => lods.findLastIndex(([start]) => start <= x);
    assert.ok(lods.length === at.length + 1 && lods[0][0] === 0 && lods.every(([start], i) => !i || start > lods[i - 1][0]), `${what}: ${lods.map(([start]) => start)}`);
    // (a plant that is wide for its distances keeps its levels longer, a quarter at the most; the others change where the file says)
    assert.ok(at.every((from, i) => from >= told[i] && from <= (k < narrow ? 1.01 : 1.25) * told[i] + 1e-9), `${what} became ${at}`);
    /** Which level each pixel shows of a plant from x metres away, if it were of size 1. */
    const picture = (lod, x) => pixels.flatMap((pixel) => turns.map((turn) => { const levels = lods[lod][1].filter(([, none, all]) => ownsPixel(shareOf(x, none === undefined ? { x: 0, y: 0 } : { x: 1000 + none, y: 1000 + all }), pixel, turn, 0)).map(([level]) => level); assert.equal(levels.length, 1, `${what}, ${x} m: a pixel shows ${levels}`); return levels[0]; }));
    for (let x = 1; x < at.at(-1) * 1.3; x *= 1.013) picture(of(x), x);
    for (const [i, [start]] of lods.entries()) if (i) {
      assert.deepEqual(picture(i - 1, start), picture(i, start), `${what}: at ${start} m the plant changes at once`);
      // an instanced mesh goes by the sphere around its box, foliage by the average size of its copies and the near side of their boxes (here the copy is so many times as large as the average)
      if (k < usual) for (const later of k < narrow ? [1.3, 1.5, 1.57] : [1.3, 1.46]) assert.deepEqual(picture(i - 1, start * later), picture(i, start * later), `${what}: an instance at ${start * later} m`);
      if (k < usual) for (const [large, near] of [[0.85, 1], [1, 1], [1, 0.75], [1.15, 1], [1.15, 0.75]]) { const x = start / large + reach * near; assert.deepEqual(picture(i - 1, x), picture(i, x), `${what}: foliage ${large} times as large as its average, at ${x} m`); }
    }
    // a level has all pixels from its distance on, until the next one begins to come, a tenth of its distance before
    const share = (level, x) => { const seen = picture(of(x), x); return seen.filter((v) => v === level).length / seen.length; };
    for (const [level, from] of at.entries()) assert.equal(share(level, from * 1.0001), 1, `${what}: level ${level} is not whole at ${from} m`);
    for (const [i, next] of at.slice(1).entries()) if (next > 1.3 * at[i]) { assert.equal(share(i, next * 0.899), 1); assert.ok(Math.abs(share(i, next * 0.95) - 0.5) < 0.05, `${what}: ${share(i, next * 0.95)} of the pixels half way`); }
  }
  // of a picture that is drawn sixteen times over each pixel is shared out evenly, so that one level blends into the other
  for (const pixel of pixels) for (const share of [0.2, 0.5, 0.77]) for (const first of [0, 16, 32, 48]) { const has = Array.from({ length: 16 }, (_, i) => ownsPixel(share, pixel, first + i, 0)).reduce((a, b) => a + b); assert.ok(Math.abs(has - 16 * share) < 1.01, `${has} of 16 for ${share}`); }
  // where nothing is averaged the plant goes over clump by clump, wherever on the screen it stands: a pattern on the screen would show as dots
  for (const clumps of [0, 0.3, 0.5, 0.9999]) for (const share of [0, 0.29, 0.31, 1]) { const own = (s) => new Set(pixels.flatMap((pixel) => turns.map((turn) => pixelOf(s, pixel, turn, 0, false, clumps)))); assert.deepEqual([...own(share), ...own(share - 1)], clumps < share ? [1, 0] : [0, 1]); }
  // and a mesh without such distances, as an older script has made them, shows its levels whole: its first pair of texture coordinates stands in for the second
  for (const uv of [{ x: 0.2, y: 0.9 }, { x: 0.9, y: 0.2 }, { x: 3.5, y: 28 }, { x: 0, y: 0 }]) for (const x of [1, 30, 300]) assert.ok(pixels.every((pixel) => ownsPixel(shareOf(x, uv), pixel, 3, 0)));
});

test('in a view without perspective the levels go by how large the plant stands in the picture, as Unreal does it there', () => {
  const [, away] = /^if \(View\.ViewToClip\._44 >= 1\.0\) away = (.*);$/m.exec(ours['Shaders/HandOver.hlsl']), reckoned = new Function('size', 'max', 'View', `return ${away};`), tan25 = Math.tan((25 * Math.PI) / 180);
  for (const [high, wide] of [[20, 35.6], [60, 60], [200, 120], [500, 889]]) for (const size of [0.5, 1, 1.4]) {
    // (a picture so many metres high and wide; Unreal's ComputeBoundsScreenRadiusSquared leaves the distance out there. A LOD shows from the distance at which the sphere would look as large through a lens of 50 degrees)
    const clip = [2 / (100 * wide), 2 / (100 * high)], radius = 930, looks = Math.max(...clip) * radius * size, distance = radius / (looks * tan25 * 100);
    near([reckoned(size, Math.max, { ViewToClip: { _11: clip[0], _22: clip[1] } })], [distance], 1e-3 * distance, `${high} m high, size ${size}`);
  }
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
      case 'TextureCoordinate': assert.ok(vertex || !p.coordinate_index); return [vertex ? `Parameters.TexCoords[${p.coordinate_index ?? 0}]` : 'Parameters.TexCoords', 2];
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
      case 'VertexInterpolator': { const [from, which] = feeds.VS, one = nodes[from].kind === 'Custom' && !which && WIDTH[nodes[from].properties.output_type] === 1, carried = `Parameters.Interpolated[${nodes.slice(0, i).filter((node) => node.kind === kind).length}]`; return one ? [`${carried}.x`, 1] : [carried, 3]; }
      case 'Custom': {
        if (!done.has(i)) {
          const pins = p.inputs.map(({ input_name: pin }) => [pin, ...fed(pin)]), name = `CustomExpression${functions.length}`, more = (p.additional_outputs ?? []).map((o) => [o.output_name, WIDTH[o.output_type]]), returns = type(WIDTH[p.output_type]); // (the pins first: they can come from another such node)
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
    const goes = moves ? at(...moves)[0] : '0.0', carried = nodes.filter((n) => n.kind === 'VertexInterpolator').map((n) => at(...n.feeds.VS)[0]); assert.ok(carried.length <= 5);
    body = `float3 GetMaterialWorldPositionOffset(FMaterialVertexParameters Parameters, out float3 Interpolated[5])\n{\n${lines.join('\n')}\n${[0, 1, 2, 3, 4].map((k) => `Interpolated[${k}] = ${carried[k] ?? '0.0'};`).join('\n')}\nreturn ${goes};\n}\n`;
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
  for (const [name, { nodes }] of materials) { // (Unreal carries 16 numbers to the pixels: what is interpolated, and two for each pair of texture coordinates)
    const width = ({ feeds: { VS: [from, which] } }) => { const { kind, properties: p } = nodes[from]; return kind === 'Custom' ? { CMOT_FLOAT1: 1, CMOT_FLOAT3: 3 }[which ? p.additional_outputs[which - 1].output_type : p.output_type] : 3; };
    const carried = nodes.filter((node) => node.kind === 'VertexInterpolator').reduce((sum, node) => sum + width(node), 2); assert.ok(carried <= 16, `${name} carries ${carried} numbers`);
  }
  for (const [name, material] of materials) for (const [stage, shadow] of [['vs', false], ['ps', false], ['hit', false], ['vs', true], ['ps', true]]) assert.equal(compiled(material, stage, shadow), '', `${name}, ${stage}${shadow ? ', shadow map' : ''}`);
  // (and the check does notice: a ray has no neighbours, an output is one of the names the code assigns)
  const [, plant] = structuredClone(materials[1]), custom = plant.nodes.find((node) => node.properties.description === 'PlantSurface'); custom.properties.code = custom.properties.code.replace('#if PIXELSHADER', '#if 1');
  assert.notEqual(compiled(plant, 'hit', false), ''); custom.properties.additional_outputs[0].output_name = 'Covers'; assert.notEqual(compiled(plant, 'ps', false), '');
});
