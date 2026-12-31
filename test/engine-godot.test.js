// Godot's folder of the engine pack. What can be checked anywhere: the files, whether the scripts give the shaders what they read, and whether the impostor's functions are
// those of the shared HLSL. And the real engine, headless, if GODOT names it: it unpacks packs into an empty project, imports them, and tells what it has made of them.
// SEEDTHREE_PACKS, a folder of unpacked engine packs, has those checked as well.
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

const packed = Object.fromEntries(await engineFiles()), ours = Object.fromEntries(Object.entries(packed).filter(([path]) => path.startsWith('godot/')).map(([path, text]) => [path.slice(6), text]));
const shader = (name) => ours[`shaders/${name}`], plain = (code) => code.replace(/\/\/.*|^\s*##.*/gm, '');
const godot = process.env.GODOT, withoutGodot = godot && existsSync(godot) ? false : 'GODOT names no Godot 4.8';

// ---- what can be checked anywhere ----

test('the folder is whole, and the import file beside the .glb points at its script', () => {
  assert.deepEqual(Object.keys(ours).sort(), ['README.md', 'forest.gd', 'plant.gd', 'plant_import.gd', 'shaders/impostor.gdshader', 'shaders/plant.gdshader', 'shaders/plant.gdshaderinc',
    'shaders/plant_light.gdshaderinc', 'shaders/plant_two_sided.gdshader', 'shaders/seedthree_impostor.gdshaderinc']);
  const how = packed['<name>.glb.import'], [, script] = /^import_script\/path="([^"]+)"$/m.exec(how);
  assert.ok(packed[script], script); // (Godot takes the path from where the .glb lies)
  for (const line of ['importer="scene"', 'meshes/generate_lods=false', 'gltf/embedded_image_handling=0']) assert.ok(how.split('\n').includes(line), line);
  for (const [path, text] of Object.entries(ours)) for (const [, file] of text.matchAll(/^#include "([^"]+)"/gm)) assert.ok(shader(file), `${path} includes ${file}`);
  for (const [, file] of ours['plant_import.gd'].matchAll(/path_join\("(?!textures)([\w/]+\.\w+)"\)/g)) assert.ok(ours[file], file);
});

/** The uniforms of a shader and of what it includes. */
const uniforms = (name) => { const code = plain(shader(name)); return [...[...code.matchAll(/^uniform \w+ (\w+)/gm)].map((m) => m[1]), ...[...shader(name).matchAll(/^#include "([^"]+)"/gm)].flatMap(([, file]) => uniforms(file))]; };

test('the import script sets every uniform of the shaders, and no others', () => {
  const script = plain(ours['plant_import.gd']), of = (name) => new RegExp(`^func ${name}\\([\\s\\S]*?(?=^func |^# ----|(?![\\s\\S]))`, 'm').exec(script)[0];
  const keys = (text) => [...text.matchAll(/"(\w+)":/g)].map((m) => m[1]), shared = [...of('_material').matchAll(/set_shader_parameter\("(\w+)"/g)].map((m) => m[1]).concat('tone_a', 'tone_b', 'tone_c');
  const impostor = keys(/_material\("impostor"[\s\S]*?\n\t\}/.exec(of('_impostor_material'))[0]), part = [...keys(/var numbers := \{[\s\S]*?\n\t\}/.exec(of('_part_material'))[0]).filter((key) => !['level', 'low', 'high'].includes(key)), ...[...of('_part_material').matchAll(/\["(\w+_picture)"/g)].map((m) => m[1])];
  assert.deepEqual([...impostor, ...shared, 'snow'].sort(), uniforms('impostor.gdshader').sort()); // (snow: the user's)
  for (const name of ['plant.gdshader', 'plant_two_sided.gdshader']) assert.deepEqual([...part, ...shared].sort(), uniforms(name).sort(), name);
});

test('the impostor is found by the functions of the shared HLSL, one by one', () => {
  // the shared file's words in Godot's language; what differs besides is said here
  const words = (code) => plain(code).replace(/^\s*#.*$/gm, '').match(/[A-Za-z_]\w*|\d+\.?\d*(?:e[-+]?\d+)?u?|&&|\|\||[<>=]=|[-+*/]=|<<|>>|\+\+|\S/g).map((w) => (/^[A-Za-z_]/.test(w) ? w.replaceAll('_', '').toLowerCase() : w));
  const inside = (text, open) => { let depth = 0, at = open; do { depth += { '(': 1, ')': -1 }[text[at]] ?? 0; at++; } while (depth); return at; };
  let hlsl = readFileSync(new URL('../engines/shared/seedthree_impostor.hlsl', import.meta.url), 'utf8').replace(/\/\/.*/g, '');
  for (let at; (at = hlsl.indexOf('saturate(')) >= 0;) { const end = inside(hlsl, at + 8); hlsl = `${hlsl.slice(0, at)}clamp(${hlsl.slice(at + 9, end - 1)}, 0.0, 1.0)${hlsl.slice(end)}`; }
  for (const [from, to] of [
    [/float(\d)x\d/g, 'mat$1'], [/\bfloat([234])/g, 'vec$1'], [/\blerp\(/g, 'mix('], [/Texture2D/g, 'sampler2D'], [/, SamplerState trilinear/g, ''], [/, trilinear\b/g, ''], [/(\w+)\.SampleLevel\(trilinear, /g, 'textureLod($1, '],
    [/mul\(view, on\)/, 'on * view'], [/mul\(view, normalize\(ray\)\)/, 'normalize(ray) * view'], [/mul\((vec3\(.*?\) \* 2\.0 - 1\.0), (.*?\))\);/, '$2 * ($1);'], // (its matrices hold the axes as rows, Godot's as columns)
    [/\[loop\] /g, ''], [/\(uint\)place\.(\w)/g, 'uint(int(place.$1))'], [/\(float\)\(/g, 'float('], [/\(2 \* i \+ 1\)/, 'float(2 * i + 1)'], [/p\.vDown > 0\.5 \? 1\.0 - uv\.y : uv\.y/, '1.0 - uv.y'], [/, p\.maxMip\);/, ', p.maxMip);'],
    [/look\.color = (textureLod\(albedo, found, lod\));/, 'look.color = SeedThreeTexel($1);'], // (one of Godot's renderers hands colours over in sRGB)
    [/trilinear,/g, ''], [/SeedThreeLookInto\(p, albedo, normalDepth\s+/g, 'SeedThreeLookInto(p, albedo, normalDepth '],
  ]) hlsl = hlsl.replace(from, to);
  const functions = (code) => { const all = words(code), out = {}; for (let i = 0; i < all.length; i++) if (/^seedthree/.test(all[i]) && all[i + 1] === '(' && all[i - 1] !== '.' && /^(vec\d|mat\d|float|int|seedthree\w+)$/.test(all[i - 1] ?? '')) { let depth = 0, end = i; do { depth += { '{': 1, '}': -1 }[all[end]] ?? 0; end++; } while (depth || all[end - 1] !== '}'); out[all[i]] = all.slice(i - 1, end).filter((w) => !['{', '}', '(', ')', 'uint'].includes(w)).join(' '); i = end - 1; } return out; };
  const theirs = functions(hlsl), godots = functions(shader('seedthree_impostor.gdshaderinc'));
  assert.ok(Object.keys(theirs).length > 18); assert.deepEqual(Object.keys(godots).sort(), [...Object.keys(theirs), 'seedthreetexel', 'seedthreealbedo'].sort());
  for (const name of Object.keys(theirs)) assert.equal(godots[name], theirs[name], name);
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
  if (species === 'saguaro') { // as a phone's plant, without its full level: the pack has one level less, or one that is never shown
    const [full, next] = group.levels; Object.assign(full, { distance: 1e7 }).object.userData.hiddenInApp = true; next.distance = 0; group.levels.sort((a, b) => a.distance - b.distance);
  }
  return { name, files: await packFiles({ group, far: far(), name }) };
}

test('in a pack the import file has the .glb\'s name', async () => {
  const { files } = await packOf('Test_Oak', 'whiteOak'), text = (path) => Buffer.from(files[path]).toString();
  assert.ok(text('Test_Oak.glb.import').includes('"godot/plant_import.gd"')); assert.ok(files['godot/plant_import.gd'] && !Object.keys(files).some((path) => path.includes('plant.glb.import')));
  assert.ok(text('godot/README.md').includes('Test_Oak.glb'));
});

// ---- the real engine ----

const scratch = mkdtempSync(join(tmpdir(), 'seedthree-godot-'));
test.after(() => rmSync(scratch, { recursive: true, force: true }));

/** Runs Godot without a window, with a home of its own, on the project in `scratch`. */
function engine(...args) {
  const home = join(scratch, 'home'), of = Object.fromEntries(['APPDATA', 'LOCALAPPDATA', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME'].map((key) => [key, home])); mkdirSync(home, { recursive: true });
  const { status, stdout, stderr } = spawnSync(godot, ['--headless', '--path', join(scratch, 'project'), ...args], { encoding: 'utf8', windowsHide: true, env: { ...process.env, ...of }, maxBuffer: 1e8 });
  const said = `${stdout}${stderr}`, wrong = said.split('\n').filter((line) => /ERROR|WARNING/.test(line));
  assert.deepEqual([status, wrong], [0, []], said.slice(-4000)); return said;
}

let kept = null; // (made once for all tests)
/** Packs, what Godot has made of them. A script that Godot would warn of does not run there. */
const imported = () => (kept ??= (async () => {
  const packs = [await packOf('Test_Oak', 'whiteOak'), await packOf('Test_Saguaro', 'saguaro')], more = process.env.SEEDTHREE_PACKS, files = (folder, path = '') => readdirSync(join(folder, path), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(folder, `${path}${e.name}/`) : [[`${path}${e.name}`, readFileSync(join(folder, path, e.name))]]));
  if (more) for (const name of readdirSync(more)) packs.push({ name, files: { ...Object.fromEntries(files(join(more, name))), ...Object.fromEntries(Object.entries(packed).map(([path, text]) => [path.replace('<name>', name), text.replaceAll('<name>', name)])) } });
  const project = join(scratch, 'project'), write = (path, data) => { mkdirSync(dirname(join(project, path)), { recursive: true }); writeFileSync(join(project, path), data); };
  const warnings = ['confusable_capture_reassignment', 'confusable_identifier', 'confusable_local_declaration', 'confusable_local_usage', 'incompatible_ternary', 'int_as_enum_without_cast', 'integer_division', 'narrowing_conversion', 'shadowed_global_identifier', 'shadowed_variable',
    'shadowed_variable_base_class', 'standalone_expression', 'standalone_ternary', 'unassigned_variable', 'unreachable_code', 'untyped_declaration', 'unused_local_constant', 'unused_parameter', 'unused_private_class_variable', 'unused_variable'];
  write('project.godot', `config_version=5\n[application]\nconfig/name="Plants"\n[debug]\n${warnings.map((name) => `gdscript/warnings/${name}=2`).join('\n')}\n`);
  write('check.gd', readFileSync(fileURLToPath(new URL('./godot/check.gd', import.meta.url))));
  for (const { name, files: all } of packs) for (const [path, data] of Object.entries(all)) write(`plants/${name}/${path}`, data);
  engine('--import'); engine('-s', 'res://check.gd', '--', join(scratch, 'told.json').replaceAll('\\', '/'));
  const told = JSON.parse(readFileSync(join(scratch, 'told.json'), 'utf8')); return packs.map((pack) => ({ ...pack, told: told[pack.name] }));
})());

/** A .glb's JSON; and the first numbers of an accessor that holds corners. */
const jsonOf = (glb) => { const b = Buffer.from(glb); return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))); };
const cornersOf = (glb, json, index, most) => { const b = Buffer.from(glb), a = json.accessors[index], start = 28 + b.readUInt32LE(12) + (json.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0), wide = a.componentType === 5125 ? 4 : 2; return Array.from({ length: Math.min(a.count, most) }, (_, i) => (wide === 4 ? b.readUInt32LE(start + 4 * i) : b.readUInt16LE(start + 2 * i))); };
const cardsOf = (corners) => { const least = Math.min(...corners); return corners.map((corner) => (corner - least) >> 2); }; // (which card each corner belongs to)
const near = (a, b, off, what) => assert.ok(a.length === b.length && a.every((v, k) => Math.abs(v - b[k]) <= off), `${what}: ${a} is not ${b}`);
const three = (v) => v.slice(0, 3), mean = ({ cosines: at, values: v }) => at.slice(1).reduce((sum, c, i) => sum + ((c - at[i]) * (v[i] + v[i + 1])) / 4, 0);
const EVEN = { cosines: [-1, -0.75, -0.5, -0.25, 0.5, 1], values: [1, 1, 1, 1, 1, 1] };

test('Godot makes of a pack what its files say: every level that is ever shown, its distances, its materials and pictures', { skip: withoutGodot }, async () => {
  for (const { name, files, told } of await imported()) {
    const plant = JSON.parse(Buffer.from(files[`${name}_impostor.json`]).toString()), json = jsonOf(files[`${name}.glb`]), byName = Object.fromEntries(json.nodes.map((node, i) => [node.name, i]));
    const parts = (i) => [...('mesh' in json.nodes[i] ? json.meshes[json.nodes[i].mesh].primitives : []), ...(json.nodes[i].children ?? []).flatMap(parts)], root = json.nodes.find((node) => node.children?.includes(byName[plant.nodes[0]]));
    const levels = plant.nodes.map((node, i) => ({ node, from: plant.distances[i], to: plant.distances[i + 1] ?? 0, parts: parts(byName[node]) })).filter((level) => level.from !== level.to);
    assert.equal(told.name, name); near(told.stands, root.matrix?.slice(12, 15) ?? [0, 0, 0], 1e-6, 'where it stands'); near(told.distances, levels.map((level) => level.from), 1e-4, 'distances'); assert.deepEqual(told.levels.map((level) => level.name), levels.map((level) => level.node));

    const boxes = told.levels.flatMap((level) => level.parts.map((part) => part.box)); boxes.forEach((box) => assert.deepEqual(box, boxes[0])); near(boxes[0][0].map((v, k) => (v + boxes[0][1][k]) / 2), plant.center, 1e-3, 'the middle, from which Godot counts the distance');
    for (const [i, level] of levels.entries()) {
      const far = i === levels.length - 1, made = told.levels[i];
      for (const part of made.parts) { near(part.shows, [level.from * 0.95, level.to * 1.05], 1e-2, `${name}: where ${part.name} shows`); assert.equal(part.gi, 0); }
      for (const [begin, end] of [told.doubled[i]]) near([begin, end], [level.from * 1.9, level.to * 2.1], 2e-2, `${name}: a copy twice as large`);
      const surfaces = made.parts.flatMap((part) => part.surfaces);
      if (far) {
        const [{ shader: file, numbers: n }] = surfaces; assert.deepEqual([surfaces.length, file], [1, 'impostor.gdshader']);
        const is = (key, value) => near([n[key]].flat().map(Number), [value].flat(), 1e-4 * Math.max(1, ...[value].flat().map(Math.abs)), `${name}: ${key} of the impostor`);
        is('center', plant.center); is('radius', plant.radius); is('range', [level.from, 0]); is('views', [plant.grid, plant.frameSize, plant.maxMip]); is('limbs', { undefined: 0, true: 1, bare: 2 }[plant.limbs]); is('cover_gain', plant.coverGain); is('rough', [plant.roughness, plant.farRoughness]);
        is('transmission', plant.transmission); is('translucency', ['ambient', 'distortion', 'power', 'scale'].map((key) => plant.translucency[key])); is('glow', plant.crownGlow ? [...plant.crownGlow, 1] : [0, 0, 0, 0]); is('shadow_floor', plant.shadowFloor ?? 0); is('crown_opacity', plant.limbs ? 0 : plant.opacity); is('tone_mean', mean(plant.tone));
        for (const [k, key] of ['tone_a', 'tone_b', 'tone_c'].entries()) is(key, [0, 1].flatMap((j) => [plant.tone.cosines[2 * k + j], plant.tone.values[2 * k + j]]));
        const side = plant.grid * plant.frameSize; for (const [key, file_, mode] of [['albedo', plant.albedo, 2], ['normal_depth', plant.normalDepth, 0]]) { const t = n[key]; assert.deepEqual([t.file, t.size, t.mipmaps, t.mode, t.normal, t.detect], [`res://plants/${name}/${file_}`, [side, side], true, mode, 2, 0]); }
        continue;
      }
      assert.deepEqual(surfaces.map((s) => [s.material, s.corners]).sort(), level.parts.map((p) => [json.materials[p.material].name, json.accessors[p.indices].count]).sort(), `${name}: parts of ${level.node}`);
      for (const { material, shader: file, numbers: n, index } of surfaces) {
        const m = json.materials.find((one) => one.name === material), { extras: x = {}, pbrMetallicRoughness: pbr } = m, light = m.extensions?.KHR_materials_diffuse_transmission, cut = m.alphaMode === 'MASK', own = x.lightThrough, card = !!(light && cut);
        const is = (key, value) => near([n[key]].flat().map(Number), [value].flat(), 1e-4, `${name}: ${key} of ${material}`), cuts = x.byShare || !x.alphaCutoffs ? [m.alphaCutoff ?? 0.5] : x.alphaCutoffs, haze = x.alphaHaze ?? { level: 99, low: 1, high: 1 }, through = own ?? plant.translucency;
        assert.equal(file, m.doubleSided ? 'plant_two_sided.gdshader' : 'plant.gdshader'); is('range', [level.from, level.to]); is('tint', three(pbr.baseColorFactor ?? [1, 1, 1])); is('rough', pbr.roughnessFactor ?? 1); is('cut_out', +cut); is('cuts', Array.from({ length: 12 }, (_, k) => cuts[Math.min(k, cuts.length - 1)])); is('deepest', cuts.length - 1);
        is('by_share', x.byShare ?? 0); is('haze', [haze.level, haze.low, haze.high]); is('shadow_cut', x.alphaShadow ?? 1); is('shadow_floor', x.shadowFloor ?? 0); is('card', +card); is('glow', card && !own ? [...plant.crownGlow, 1] : [0, 0, 0, 0]); if (x.tone || x.byShare || own || !card) is('single', 0);
        is('transmission', own?.color ?? (light?.diffuseTransmissionColorFactor ?? [0, 0, 0]).map((c) => 0.7 * light?.diffuseTransmissionFactor * c || 0)); is('translucency', ['ambient', 'distortion', 'power', 'scale'].map((key) => through[key])); is('tone_mean', mean(x.tone ?? EVEN));
        // (the shader numbers cards by their corners, four each: what is one card in the file has to be one in Godot; ribbons and bark have none)
        const inFile = cardsOf(cornersOf(files[`${name}.glb`], json, level.parts.find((p) => json.materials[p.material].name === material).indices, index.length));
        if (inFile.every((card, i) => card === inFile[i - (i % 6)])) assert.deepEqual(index.map((corner) => corner >> 2), inFile, `${name}: cards of ${material}`);
        for (const [key, picture, normal] of [['color_picture', pbr.baseColorTexture, 2], ['relief_picture', m.normalTexture, 1], ['rough_picture', pbr.metallicRoughnessTexture, 2], ['light_picture', light?.diffuseTransmissionColorTexture, 2]]) {
          assert.equal(!!n[key], !!picture, `${material} ${key}`); if (!picture) continue; const t = n[key]; assert.ok(t.file.startsWith(`res://plants/${name}/godot/textures/`)); assert.deepEqual([t.mipmaps || Math.max(...t.size) === 1, t.mode, t.normal, t.detect], [true, 2, normal, 0], `${material} ${key}`);
        }
      }
    }
  }
});

test('Godot\'s forest: each plant is handed out in every level that its distance and its size ask for, and few others; and its impostor is always there', { skip: withoutGodot }, async () => {
  for (const { name, told: { distances: at, forest: { slack, plants, drawn } } } of await imported()) {
    assert.deepEqual([plants.length, drawn.filter(([from]) => from === at.at(-1)).reduce((sum, [, , count]) => sum + count, 0)], [300, 300], `${name}: impostors`);
    for (let k = 0; k < at.length - 1; k++) {
      for (const [away, size, levels] of plants) { const reaches = (more) => away < at[k + 1] * 1.05 + more && away > at[k] * 0.95 - more; assert.ok(levels.includes(k) ? reaches(slack / size + 1e-3) : !reaches(-1e-3), `${name}: a plant of size ${size} at ${away} in level ${k}: ${levels}`); }
      const there = plants.filter(([, , levels]) => levels.includes(k)).length, one = drawn.find(([from]) => Math.abs(from - at[k]) < 1e-3)?.[1]; assert.ok(there > 0);
      assert.equal(drawn.filter(([from, mesh, , visible]) => Math.abs(from - at[k]) < 1e-3 && mesh === one && visible).reduce((sum, [, , count]) => sum + count, 0), there, `${name}: what draws level ${k}`);
    }
  }
});
