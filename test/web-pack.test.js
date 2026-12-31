import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { DataTexture, Matrix4, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three/webgpu';
import { strFromU8, unzipSync, zipSync } from 'three/addons/libs/fflate.module.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import { describe, exportWebPack, generate } from '../src/api/seedthree.js';
import { grownBlooms } from '../src/core/blooms.js';
import { buildCoverageMips } from '../src/core/coverage-mips.js';
import { engineMaterials } from '../src/core/engine-materials.js';
import { impostorFields } from '../src/core/export-glb.js';
import { createImpostor, impostorOf, setToneKnots } from '../src/core/impostor.js';
import { packAttributes, packTriangles } from '../src/core/meshopt.js';
import { buildTree, grownFrom } from '../src/core/tree.js';
import { webGLB } from '../src/core/web-glb.js';
import { joined, laddersOf, packWeb, webFiles } from '../src/core/web-pack.js';
import { encodeWebP, webpWithAlpha } from '../src/core/webp.js';
import { SPECIES } from '../src/species/index.js';

// ---- what a browser has and Node lacks, as far as three's loader asks for it ----
globalThis.self ??= globalThis;
globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });

// A small impostor out of nothing: every view a disc, its left half bark.
function paintedBake(grid, frameSize) {
  const side = grid * frameSize, albedo = new Uint8Array(side * side * 4), nd = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const u = (x % frameSize) / frameSize - 0.45, v = (y % frameSize) / frameSize - 0.4, p = (y * side + x) * 4;
    if (Math.hypot(u, v) > 0.42) continue;
    albedo.set([40, 90, 30, 255], p); nd.set([100, 110, 128, u < 0 ? 0 : 140], p);
  }
  const A = buildCoverageMips({ data: albedo, width: side, height: side }, { cutoff: 0.35, srgb: true, preserveCoverage: false });
  const N = buildCoverageMips({ data: nd, width: side, height: side }, { weights: A.alpha, preserveCoverage: false, alphaIsData: true });
  return { grid, frameSize, side, center: [0, 7.5, 0], radius: 12, height: 15, albedo: A.levels, nd: N.levels, opacity: 0.6 };
}

/** The web pack of a species as exportWebPack writes it, without the renderer that would bake and measure: { files, json, full, phone (levels), sink }. */
async function packOf(key) {
  const grow = (own = {}) => generate({ species: key, seed: 3, lod: { lod1Dist: 35, lod2Dist: 70 }, ...own }).group, dot = () => new DataTexture(new Uint8Array([200, 210, 120, 255]), 1, 1), { bloomStalks: stalks } = SPECIES[key];
  let desk = grow(); if (stalks) desk = grow({ assets: { ...grownFrom(desk).assets, ...grownBlooms(stalks, { albedo: dot(), normal: dot(), orm: dot() }) } }); // (flowers with pictures, as buildAssets has them)
  const { species, seed, assets, lodOpts, sink } = grownFrom(desk);
  const { full, phone } = laddersOf(desk, buildTree(species, seed, assets, { ...lodOpts, mobileTarget: true }).group, [35, 70]);
  const h = impostorOf(createImpostor(paintedBake(16, 8), { name: species.name, lodName: 'LOD3', transmit: [0.42, 0.62, 0.24], roughness: 0.6 })); setToneKnots(h.uniforms, [1.5, 1.2, 1, 0.9, 0.8, 0.75]);
  const glb = webGLB(species.name), { tone, roughness } = impostorFields(h, [120]);
  for (const [key, levels] of Object.entries({ full, ...(phone && { phone }) })) glb.ladder(key, { levels, sink, plainOf: engineMaterials(), impostor: { from: 120, coverGain: 1.2, tone, roughness } });
  glb.impostor({ ...impostorFields(h, []), height: h.height, sway: 0.9 }, { albedo: h.textures.albedo.image, normalDepth: h.textures.nd.image }, sink);
  const model = await glb.bytes();
  return { files: packWeb({ name: 'Test_Plant', model, json: glb.json, texts: await webFiles() }), json: glb.json, full, phone, sink, far: { albedo: h.textures.albedo.image, normalDepth: h.textures.nd.image } };
}
const made = new Map(), pack = (key = 'whiteOak') => { if (!made.has(key)) made.set(key, packOf(key)); return made.get(key); }; // (each takes a second: once for all tests)

/** A module's text as a module: what it asks of three.js it gets from this repository's. */
const moduleOf = (text) => import(`data:text/javascript,${encodeURIComponent(text.replace(/from '(three\/[^']+)'/g, (_, name) => `from '${import.meta.resolve(name)}'`))}`);
const plantModule = async () => moduleOf(strFromU8((await pack()).files['plant.js']));
/** What a module (or a page) imports, comments left out. */
const asked = (text) => [...text.replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').matchAll(/(?:\}|\bimport\s+\*\s+as\s+\w+)\s*from\s*['"]([^'"\n]+)['"]/g)].map(([, name]) => name);
/** A .glb's JSON and its lists of numbers as they were before they were packed. */
const readGLB = (glb) => {
  const b = Buffer.from(glb), n = b.readUInt32LE(12), json = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = b.subarray(28 + n);
  return { json, view(i) {
    const v = json.bufferViews[i], packed = v.extensions?.EXT_meshopt_compression, out = Buffer.alloc(v.byteLength);
    if (!packed) return bin.subarray(v.byteOffset, v.byteOffset + v.byteLength);
    MeshoptDecoder.decodeGltfBuffer(out, packed.count, packed.byteStride, bin.subarray(packed.byteOffset, packed.byteOffset + packed.byteLength), packed.mode, packed.filter ?? 'NONE'); return out;
  } };
};
await MeshoptDecoder.ready;
const looking = (from, at = [0, 5, 0]) => { const camera = new PerspectiveCamera(50, 1.6, 0.1, 2000); camera.position.set(...from); camera.lookAt(...at); camera.updateMatrixWorld(true); return camera; };

// ---- the tests ----

test('a WebP out of two: the colour of one, also where it is clear, and the alpha of the other, to the last bit', async () => {
  const width = 90, height = 61, data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([60 + x, 120, 200 - y, Math.hypot(x - 45, y - 30) < 24 ? 255 - ((x * 7) % 90) : 0], (y * width + x) * 4);
  const grey = data.map((v, i) => (i % 4 === 3 ? 255 : data[i - (i % 4) + 3])), opaque = data.map((v, i) => (i % 4 === 3 ? 255 : v)), raw = { raw: { width, height, channels: 4 } };
  const colour = await sharp(opaque, raw).removeAlpha().webp({ quality: 95 }).toBuffer(), alpha = await sharp(grey, raw).removeAlpha().webp({ lossless: true }).toBuffer();
  const file = webpWithAlpha(new Uint8Array(colour), new Uint8Array(alpha), width, height), back = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([back.info.width, back.info.height, back.info.channels], [width, height, 4]);
  let off = 0; for (let i = 0; i < data.length; i += 4) { assert.equal(back.data[i + 3], data[i + 3]); for (let c = 0; c < 3; c++) off = Math.max(off, Math.abs(back.data[i + c] - data[i + c])); }
  assert.ok(off < 24, `${off}`);
  assert.equal(webpWithAlpha(new Uint8Array(alpha), new Uint8Array(alpha), width, height), null); // (the first is none with a loss)

  // outside a browser this repository's sharp writes the same kind of file, nothing asked of the caller
  const whole = await encodeWebP({ data, width, height }, { quality: 0.95 }), again = await sharp(whole).raw().toBuffer(); assert.ok(whole.length < 20000 && whole[8] === 0x57);
  let far = 0; for (let i = 0; i < data.length; i += 4) { assert.equal(again[i + 3], data[i + 3]); for (let c = 0; c < 3; c++) far = Math.max(far, Math.abs(again[i + c] - data[i + c])); } assert.ok(far < 40, `${far}`);

  // and where a canvas is that takes no pixels, as Deno's (scripts/plant.mjs export --as web)
  const had = [globalThis.OffscreenCanvas, globalThis.ImageData]; Object.assign(globalThis, { OffscreenCanvas: class { getContext() { return null; } }, ImageData: class {} });
  try { assert.deepEqual(await encodeWebP({ data, width, height }, { quality: 0.95 }), whole); } finally { [globalThis.OffscreenCanvas, globalThis.ImageData] = had; }
});

test('lists of numbers packed: three\'s reader gets back every byte and every triangle, none turned over', () => {
  let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [count, stride] of [[1, 4], [15, 8], [16, 12], [255, 8], [257, 12], [5000, 8], [100, 256]]) for (const noise of [0, 3, 256]) {
    const data = new Uint8Array(count * stride).map((_, i) => (Math.floor(i / stride) * ((i % stride) + 1)) / 3 + random() * noise), back = new Uint8Array(data.length), packed = packAttributes(data, count, stride);
    MeshoptDecoder.decodeGltfBuffer(back, count, stride, packed, 'ATTRIBUTES', 'NONE'); assert.deepEqual(back, data);
    if (count === 5000 && noise < 256) assert.ok(packed.length < data.length * 0.6);
  }
  const first = ([a, b, c]) => (a <= b && a <= c ? [a, b, c] : b <= c ? [b, c, a] : [c, a, b]).join(); // (a triangle may begin with another corner)
  const grid = []; for (let y = 0; y < 60; y++) for (let x = 0; x < 80; x++) { const a = y * 81 + x; grid.push(a, a + 1, a + 82, a, a + 82, a + 81); }
  for (const [list, most] of [[grid, 2.1], [Array.from({ length: 900 }, (_, i) => Math.floor(i / 3) + (i % 3)), 2.1], [Array.from({ length: 9000 }, () => Math.floor(random() * 90000)), 16], [[0, 1, 2, 2, 1, 3, 0, 1, 2, 2, 1, 3, 5, 4, 6], 16]]) {
    const back = new Uint32Array(list.length), packed = packTriangles(list); MeshoptDecoder.decodeGltfBuffer(new Uint8Array(back.buffer), list.length, 4, packed, 'TRIANGLES', 'NONE');
    for (let t = 0; t < list.length; t += 3) assert.equal(first(back.subarray(t, t + 3)), first(list.slice(t, t + 3)));
    assert.ok(packed.length / (list.length / 3) < most);
  }
});

test('the folder: complete, of this plant, with three.js as it is and nothing asked for from elsewhere', async () => {
  const { files } = await pack(), text = (path) => strFromU8(files[path]);
  assert.deepEqual(Object.keys(files).sort(), ['AGENTS.md', 'README.md', 'Test_Plant.glb', 'Test_Plant.html', 'index.html', 'plant.d.ts', 'plant.js',
    ...['LICENSE', 'addons/controls/OrbitControls.js', 'addons/libs/meshopt_decoder.module.js', 'addons/loaders/GLTFLoader.js', 'addons/utils/BufferGeometryUtils.js', 'addons/utils/SkeletonUtils.js', 'three.core.min.js', 'three.tsl.min.js', 'three.webgpu.min.js'].map((f) => `lib/${f}`)].sort());
  for (const file of ['three.webgpu.min.js', 'three.core.min.js', 'three.tsl.min.js']) {
    assert.equal(text(`lib/${file}`), readFileSync(new URL(file, import.meta.resolve('three/webgpu')), 'utf8'));
    assert.ok(text(`lib/${file}`).startsWith('/**\n * @license'));
  }
  assert.ok(/MIT License/i.test(text('lib/LICENSE')));
  for (const path of ['README.md', 'AGENTS.md', 'index.html']) {
    assert.ok(text(path).includes('Test_Plant.glb') && text(path).includes('White Oak'), path);
    assert.equal(/<(name|plant|height|spread|from|full|phone|size|ground|sky|bright)>/.exec(text(path)), null, path);
  }
  assert.ok(/on a desk: from 0 m: [\d,]+ triangles; from 35 m: [\d,]+ triangles; from 70 m: [\d,]+ triangles; from 120 m: the impostor/.test(text('README.md')), text('README.md'));
  for (const path of Object.keys(files).filter((p) => /^[^/]+\.(js|html|md)$/.test(p) && p !== 'Test_Plant.html')) assert.equal(/https?:\/\/(?!threejs\.org|github\.com)/.exec(text(path)), null, path);
  // every file that a module or the page asks for is there
  const map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(text('index.html'))[1]).imports;
  const found = (name, from) => (name.startsWith('.') ? new URL(name, `file:///${from}`).pathname.slice(1) : map[name] ? map[name].slice(2) : `${map['three/addons/'].slice(2)}${name.replace('three/addons/', '')}`);
  for (const path of ['index.html', 'plant.js', ...Object.keys(files).filter((p) => /^lib\/.*\.js$/.test(p))]) for (const name of asked(text(path))) assert.ok(files[found(name, path)], `${path} asks for ${name}`);
  const { zip } = { zip: zipSync(Object.fromEntries(Object.entries(files).map(([path, data]) => [`Test_Plant/${path}`, [data, { level: 1 }]]))) }; assert.equal(Object.keys(unzipSync(zip)).length, Object.keys(files).length);
});

test('the one file: all modules in it, each asked for by a name it has, and the same plant', async () => {
  const { files } = await pack(), page = strFromU8(files['Test_Plant.html']), blocks = new Map([...page.matchAll(/<script type="text\/plain" data-module="([^"]+)">\n([\s\S]*?)\n<\/script>/g)].map(([, name, text]) => [name, text]));
  assert.deepEqual([...blocks.keys()].sort(), ['plant', 'three/addons/controls/OrbitControls.js', 'three/addons/libs/meshopt_decoder.module.js', 'three/addons/loaders/GLTFLoader.js', 'three/addons/utils/BufferGeometryUtils.js', 'three/addons/utils/SkeletonUtils.js', 'three/core', 'three/tsl', 'three/webgpu']);
  for (const [name, text] of [...blocks, ['page', /<script type="module">([\s\S]*?)<\/script>/.exec(page)[1]]]) for (const from of asked(text)) assert.ok(blocks.has(from) || from === 'three', `${name} asks for ${from}`);
  assert.equal(page.split('</script>').length, page.split('<script').length); // (no text in it ends its own block)
  const glb = Buffer.from(/id="glb">([^<]+)</.exec(page)[1], 'base64');
  assert.deepEqual(new Uint8Array(glb), new Uint8Array(files['Test_Plant.glb']));
  assert.ok(!page.includes('./lib/') && !/<(script|link|img)[^>]*\s(src|href)=/.test(page) && !page.includes('type="importmap">'));
});

test('the .glb: one scene of the finest level, the others beside it, a phone\'s own only where it differs, nothing twice', async () => {
  const { files, full, phone } = await pack(), { json } = readGLB(files['Test_Plant.glb']), { SEEDTHREE_plant: plant } = json.extensions;
  assert.deepEqual(json.scenes, [{ name: 'White Oak', nodes: [plant.ladders.full.levels[0].node] }]);
  assert.deepEqual(json.nodes[json.scenes[0].nodes[0]].extensions.MSFT_lod.ids, plant.ladders.full.levels.slice(1).map((l) => l.node));
  assert.ok(json.extensionsRequired.every((e) => json.extensionsUsed.includes(e)) && json.extensionsUsed.includes('EXT_mesh_gpu_instancing'));
  // as many triangles at each level as the app draws there
  const inFile = (id) => json.nodes[id].children.reduce((sum, k) => { const { mesh, extensions } = json.nodes[k], places = extensions?.EXT_mesh_gpu_instancing?.attributes; return sum + (json.accessors[json.meshes[mesh].primitives[0].indices].count / 3) * (places ? json.accessors[places.TRANSLATION].count : 1); }, 0);
  const inApp = ({ object }) => { let sum = 0; object.traverse((o) => { if (o.isMesh) sum += (o.geometry.index.count / 3) * (o.isInstancedMesh ? o.count : 1); }); return sum; };
  assert.deepEqual([full.length, ...plant.ladders.full.levels.map((l) => inFile(l.node))], [3, ...full.map(inApp)]);
  assert.deepEqual(plant.ladders.phone.levels.map((l) => [inFile(l.node), l.from]), phone.map((l, i) => [inApp(l), [0, 35, 70][i]])); // (this oak's finest level is too heavy for a phone)
  assert.ok(inApp(phone[0]) < inApp(full[0]) && plant.ladders.phone.levels.every((l, i) => (l.node === plant.ladders.full.levels.find((_, k) => full[k].object === phone[i].object)?.node) === full.some((f) => f.object === phone[i].object)));
  // no list of numbers, no material and no picture is there twice
  const { view } = readGLB(files['Test_Plant.glb']), seen = new Set();
  json.bufferViews.forEach(({ byteStride, target }, i) => { if (!target) return; const key = `${target}|${byteStride}|${view(i).toString('latin1')}`; assert.ok(!seen.has(key)); seen.add(key); });
  assert.equal(new Set(json.materials.map((m) => JSON.stringify(m))).size, json.materials.length);
  assert.equal(new Set(json.images.map((i) => i.bufferView)).size, json.images.length);
  // the far pictures, upright: cover and heights to the letter; how much light the leaves let through by fours the same mean, wood (0) as it was; the
  // normals half as fine, their first number in the lower picture (bottom rows last)
  const { far } = await pack(), side = far.albedo.width, half = side / 2, read = async ({ index }) => sharp(view(json.images[json.textures[index].source].bufferView)).ensureAlpha().raw().toBuffer(), { albedoTexture, heightTexture, normalTexture } = plant.impostor;
  const [cover, height, normal] = await Promise.all([albedoTexture, heightTexture, normalTexture].map(read)); assert.deepEqual([cover.length, height.length, normal.length].map((n) => n / 4), [side * side, side * side, half * side]);
  for (let y = 0; y < side; y += 4) for (let x = 0; x < side; x += 4) {
    let was = 0, now = 0; const direction = [0, 0], few = [[255, 0], [255, 0]];
    for (let k = 0; k < 16; k++) {
      const i = ((y + (k >> 2)) * side + x + (k % 4)) * 4, up = ((side - 1 - y - (k >> 2)) * side + x + (k % 4)) * 4, nd = far.normalDepth.data;
      was += nd[up + 3]; now += 255 - height[i + 3]; assert.ok((nd[up + 3] === 0) === (height[i + 3] === 255) && cover[i + 3] === far.albedo.data[up + 3] && height[i] === nd[up + 2] && height[i + 1] === nd[up + 2]);
      for (const c of [0, 1]) { few[c][0] = Math.min(few[c][0], nd[up + c]); few[c][1] = Math.max(few[c][1], nd[up + c]); direction[c] += normal[((((1 - c) * half + ((y + (k >> 2)) >> 1)) * half) + ((x + (k % 4)) >> 1)) * 4] / 16; }
    }
    assert.ok(Math.abs(was - now) <= 16, `${x} ${y}: ${was} ${now}`); for (const c of [0, 1]) assert.ok(direction[c] >= few[c][0] - 1 && direction[c] <= few[c][1] + 1, `${x} ${y}: ${direction}`);
  }
});

test('numbers in few bits: every vertex of the wood within half a millimetre, its normal within a degree, the wind on it', async () => {
  const { files, full, sink } = await pack(), { json, view } = readGLB(files['Test_Plant.glb']), lists = new Map(), wood = full[0].object.children.find((o) => o.isMesh && !o.isInstancedMesh);
  const node = json.nodes[json.nodes[json.scenes[0].nodes[0]].children.find((k) => !json.nodes[k].extensions)], { attributes } = json.meshes[node.mesh].primitives[0], { position, normal, uv, aWind, aJoin } = wood.geometry.attributes;
  const read = (id, i, c) => { const { bufferView: v, componentType } = json.accessors[id], at = i * json.bufferViews[v].byteStride; if (!lists.has(v)) lists.set(v, view(v)); const bin = lists.get(v); return { 5122: () => bin.readInt16LE(at + c * 2) / 32767, 5120: () => bin.readInt8(at + c) / 127, 5121: () => bin.readUInt8(at + c) / 255, 5126: () => bin.readFloatLE(at + c * 4) }[componentType](); };
  // (the file has the vertices in the order in which the triangles first ask for them)
  const order = [...new Set(wood.geometry.index.array)]; assert.equal(json.accessors[attributes.POSITION].count, order.length);
  for (let i = 0; i < order.length; i += 97) {
    const v = order[i], p = [0, 1, 2].map((c) => read(attributes.POSITION, i, c) * node.scale[c] + node.translation[c]), n = [0, 1, 2].map((c) => read(attributes.NORMAL, i, c));
    assert.ok(Math.hypot(p[0] - position.getX(v), p[1] + sink - position.getY(v), p[2] - position.getZ(v)) < 5e-4, `${i}`);
    assert.ok((n[0] * normal.getX(v) + n[1] * normal.getY(v) + n[2] * normal.getZ(v)) / Math.hypot(...n) > 0.9997);
    assert.ok(Math.abs(read(attributes.TEXCOORD_0, i, 0) - uv.getX(v)) < 2e-4 && Math.abs(read(attributes.TEXCOORD_0, i, 1) - uv.getY(v)) < 2e-4);
    assert.ok(Math.abs(read(attributes._SWAY, i, 0) * 2 - aWind.getX(v)) < 0.005 && Math.abs(read(attributes._SWAY, i, 1) - (aWind.itemSize > 1 ? aWind.getY(v) : 1)) < 0.005);
  }
  let theirs = 0; for (let i = 0; i < order.length; i++) if (aJoin.getZ(order[i]) > 0) { theirs++; for (const c of [0, 1, 2]) assert.ok(Math.abs(read(attributes._JOIN, i, c) - aJoin.getComponent(order[i], c)) < 2e-4, `where a limb wears its bough's bark: ${i}`); }
  assert.ok(theirs > 50, `${theirs} corners in the bough's bark`);
});

test('loadPlant: the ladder asked for and no other, every leaf where the app has it, levels by distance, lens and size', async () => {
  const { loadPlant } = await plantModule(), { files, full, phone, sink } = await pack(), bytes = files['Test_Plant.glb'], plant = await loadPlant(bytes, { phone: false }), light = await loadPlant(bytes, { phone: true });
  assert.ok(plant.isLOD && plant.levels.length === 4 && !plant.phone && light.phone && light.levels.length === phone.length + 1 && light.levels[0].distance === 0);
  assert.deepEqual(plant.levels.map((l) => l.distance), [0, 35, 70, 120]);
  assert.ok((await loadPlant(bytes)).phone === false); // (Node is no phone)
  const triangles = (level) => level.object.children.reduce((sum, m) => sum + m.geometry.index.count / 3, 0);
  assert.ok(triangles(light.levels[0]) < triangles(plant.levels[0]) && triangles(plant.levels[3]) === 2);
  assert.ok(plant.levels.every((l) => l.object.children.every((m) => m.castShadow && m.receiveShadow && m.geometry.boundingSphere.radius > 0)));

  // a leaf's four corners stand where its place in the app puts them
  const piles = full[0].object.children.filter((o) => o.isInstancedMesh), [pile] = piles, each = pile.geometry.attributes.position.count, m = new Matrix4(), v = new Vector3(), got = new Vector3();
  const [{ geometry: { attributes: leaves } }, ...others] = plant.levels[0].object.children.filter((mesh) => mesh.geometry.attributes.leaf);
  assert.ok(!others.length && piles.length > 1 && leaves.position.count === piles.reduce((sum, p) => sum + p.count * p.geometry.attributes.position.count, 0)); // (all leaves of one material in one mesh)
  for (let i = 0; i < pile.count; i += 311) for (let k = 0; k < each; k++) {
    pile.getMatrixAt(i, m); v.fromBufferAttribute(pile.geometry.attributes.position, k).applyMatrix4(m); v.y -= sink; got.fromBufferAttribute(leaves.position, i * each + k);
    assert.ok(v.distanceTo(got) < 1e-3, `leaf ${i}`);
    const own = pile.geometry.attributes.aThickness; assert.ok(Math.abs(leaves.leaf.getW(i * each + k) - own.getX(i)) < 0.005);
    if (leaves.plane) assert.ok(new Vector3().fromBufferAttribute(leaves.plane, i * each + k).dot(v.set(own.getY(i), own.getZ(i), own.getW(i))) > 0.9999); // (the way its card faces: seen on its edge it thins out)
  }
  assert.equal(!!leaves.plane, !!pile.material.userData.drawn.edge);

  // in its first two pictures every level is drawn, all but one as a grain, so that no shader is built later
  const scene = new Scene().add(plant); for (let k = 0; k < 2; k++) { scene.updateMatrixWorld(true); plant.update(looking([0, 0, 10])); assert.deepEqual(plant.levels.map((l) => [l.object.visible, l.object.scale.x]), [[true, 1], [true, 1e-6], [true, 1e-6], [true, 1e-6]]); }
  const level = (camera) => { scene.updateMatrixWorld(true); plant.update(camera); assert.deepEqual(plant.levels.filter((l) => l.object.visible).map((l) => l.object.scale.x), [1]); return plant.getCurrentLevel(); };
  assert.deepEqual([10, 40, 80, 130, 116, 100, 30].map((d) => level(looking([0, 0, d]))), [0, 1, 2, 3, 3, 2, 0]); // (5 % of slack on the way back)
  const long = looking([0, 0, 130]); long.fov = 12; long.updateProjectionMatrix(); assert.equal(level(long), 0); // through a long lens it is near
  plant.scale.setScalar(2); assert.deepEqual([60, 80].map((d) => level(looking([0, 0, d]))), [0, 1]); // twice as large: twice as far
  scene.overrideMaterial = { isShadowPassMaterial: true }; level(looking([0, 0, 900])); assert.equal(plant.getCurrentLevel(), 1); // a light's camera changes nothing
  scene.overrideMaterial = null;

  const twin = plant.clone(); assert.ok(twin !== plant && twin.levels.length === 4 && twin.levels[0].object.children[0].geometry === plant.levels[0].object.children[0].geometry && twin.scale.x === 2);
  plant.wind = { strength: 0.8 }; assert.deepEqual([twin.wind.strength, twin.wind.speed], [0.8, 1]); twin.wind.speed = 2; assert.equal(plant.wind.speed, 2);
  let freed = 0; for (const mesh of plant.levels[0].object.children) mesh.geometry.addEventListener('dispose', () => freed++); plant.dispose(); assert.ok(freed > 0 && !plant.parent);
  await assert.rejects(loadPlant(new Uint8Array(32)), /./);
});

test('bark is more than its one tile here too: twigs, joints, bare wood and skirts have what the app draws them by', async () => {
  const { loadPlant } = await plantModule(), wood = (level) => level.object.children.map((m) => m.geometry.attributes).filter((a) => !a.leaf), barkOf = ({ json }) => json.materials.find((m) => m.extras?.wood).extras.wood;
  const oak = await pack(), plant = await loadPlant(oak.files['Test_Plant.glb'], { phone: false }), mesh = oak.full[0].object.children.find((o) => o.isMesh && !o.isInstancedMesh), { position, aStemCenter, aWind, aJoin } = mesh.geometry.attributes, [own] = wood(plant.levels[0]);
  assert.deepEqual([barkOf(oak).layers, barkOf(oak).foot], [mesh.material.userData.barkLayers, oak.sink]);
  const order = [...new Set(mesh.geometry.index.array)], a = new Vector3(), b = new Vector3(); let joined = 0;
  for (let i = 0; i < order.length; i++) {
    const v = order[i]; if (i % 53 && !(aJoin.getZ(v) > 0)) continue;
    const told = own.sway.getW(i), radius = a.fromBufferAttribute(position, v).distanceTo(b.fromBufferAttribute(aStemCenter, v));
    assert.ok(Math.abs(Math.floor(told) / 255 - aWind.getY(v)) < 0.004 && Math.abs((told % 1) / 9.9 - Math.min(0.1, radius)) < 4e-4, `${i}`);
    assert.ok(Math.abs(own.aJoin.getZ(i) - aJoin.getZ(v)) < 2e-4); if (aJoin.getZ(v) > 0) { joined++; assert.ok(Math.abs(own.aJoin.getX(i) - aJoin.getX(v)) < 2e-4); }
  }
  assert.ok(joined > 5);
  const pine = await pack('bristleconePine'), yucca = await pack('joshuaTree');
  assert.deepEqual(Object.keys(barkOf(pine).pictures).sort(), ['dead', 'deadNormal', 'deadRoughness']); assert.ok(barkOf(yucca).skirt && barkOf(yucca).pictures.thatch);
  for (const [{ files }, name] of [[pine, 'aDead'], [yucca, 'aCover']]) for (const phone of [false, true]) { const other = await loadPlant(files['Test_Plant.glb'], { phone }); assert.ok(other.levels.slice(0, 3).some((l) => wood(l).some((attributes) => attributes[name])), name); other.dispose(); }
  plant.dispose();
});

test('flowers: each kind of head once in the file, and every petal where the app has it', async () => {
  const { loadPlant } = await plantModule(), { files, json, full, sink } = await pack('hydrangea'), plant = await loadPlant(files['Test_Plant.glb'], { phone: false });
  const app = full[0].object.children.find((o) => o.userData.pieces), { position: P, aWind, aBloom } = app.geometry.attributes, petals = plant.levels[0].object.children.filter((m) => /fruit/.test(m.material.name));
  assert.equal(petals.length, 1); const { position: Q, sway, leaf } = petals[0].geometry.attributes; assert.equal(Q.count, P.count);
  const kinds = new Set(app.userData.pieces.map((p) => p.geometry)); assert.equal(json.nodes.filter((n) => /_LOD0_\d+_\d+$/.test(n.name)).length, kinds.size); assert.ok(kinds.size < app.userData.pieces.length / 2);
  for (let i = 0; i < Q.count; i += 4999) {
    let best = 1, at = 0; for (let k = 0; k < P.count; k++) { const d = Math.hypot(P.getX(k) - Q.getX(i), P.getY(k) - sink - Q.getY(i), P.getZ(k) - Q.getZ(i)); if (d < best) { best = d; at = k; } }
    assert.ok(best < 5e-4, `${i}: ${best}`); assert.ok(Math.abs(sway.getX(i) - aWind.getX(at)) < 0.006 && Math.abs(leaf.getZ(i) - Math.floor(aBloom.getX(at)) / 15) < 0.41, `${i}`);
  }
  plant.dispose();
});

test('plantForest: every tree at one level, the one its distance asks for; out of sight an impostor; never more triangles than told', async () => {
  const { loadPlant, plantForest } = await plantModule(), { files } = await pack(), plant = await loadPlant(files['Test_Plant.glb'], { phone: false }), last = 3;
  const places = Array.from({ length: 200 }, (_, i) => ({ x: ((i % 20) - 10) * 14 + (i % 3), y: (i % 7) * 0.3, z: -Math.floor(i / 20) * 14, turn: i * 0.7, size: 0.7 + (i % 5) * 0.15 }));
  const wood = plantForest(plant, places, { budget: 1e9 }), scene = new Scene().add(wood); scene.updateMatrixWorld(true); assert.equal(wood.count, 200);
  /** What the lists on their way to the graphics card say of each tree: at which levels it stands there. */
  const drawn = () => {
    const at = places.map(() => []), key = (a, i) => [12, 13, 14].map((k) => a[i * 16 + k].toFixed(2)).join(), index = new Map(places.map((p, i) => [[p.x, p.y, p.z].map((v) => v.toFixed(2)).join(), i]));
    wood.near.forEach(({ buffer, meshes, count }, l) => { for (const mesh of meshes) assert.deepEqual([mesh.geometry.instanceCount, mesh.visible], [count, count > 0]); for (let k = 0; k < count; k++) at[index.get(key(buffer.array, k))].push(l); });
    for (let i = 0; i < places.length; i++) if (wood.farBuffer.array[i * 16 + 15] === 1) at[i].push(last);
    return at;
  };
  for (let k = 0; k < 2; k++) { wood.update(looking([0, 1.7, 400])); assert.ok(wood.near.every(({ meshes, count }) => count === 0 && meshes.every((m) => m.visible && m.geometry.instanceCount === 1 && Math.abs(m.geometry.attributes.plantX.getX(0)) < 1e-5))); } // (the first two pictures: grains)
  let shown = 0;
  for (let step = 0; step <= 60; step++) { // a walk through the wood, turning
    const camera = looking([step - 30, 1.7, 40 - step * 3], [step - 30 + Math.sin(step / 5) * 20, 2, 10 - step * 3]); wood.update(camera);
    const at = drawn(); at.forEach((list, i) => assert.equal(list.length, 1, `tree ${i} is at ${list} at step ${step}`)); // no holes, no doubles
    at.forEach(([l], i) => {
      const { x, y, z, size } = places[i], d = camera.position.distanceTo(new Vector3(x, y, z)) / size, asked = [35, 70, 120].filter((from) => d >= from).length;
      if (l < last) { shown++; assert.ok(l === asked || (l === asked + 1 && d > [35, 70, 120][asked] * 0.95), `tree ${i} at ${d.toFixed(1)} m stands at level ${l}`); }
      else if (d < 110) { const p = new Vector3(x, y + 7 * size, z).project(camera); assert.ok(Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || p.z > 1, `tree ${i}, near and in sight, is an impostor`); }
    });
    assert.equal(wood.stats.levels.reduce((a, b) => a + b, 0), 200);
  }
  assert.ok(shown > 500);
  // a dense wood seen whole: the levels change nearer, at once; with room again farther off, a few trees at a time, also while the camera stands
  wood.budget = 300000; const whole = looking([0, 1.7, 30], [0, 5, -60]); wood.update(whole); assert.ok(wood.stats.triangles <= 300000 && wood.stats.levels[last] < 195, JSON.stringify(wood.stats)); drawn().forEach((list) => assert.equal(list.length, 1));
  wood.budget = 1e9; let steps = 0; for (let was = [...wood.level]; wood.detail < 1 && steps < 900; was = [...wood.level], steps++) { wood.update(whole); assert.ok(was.filter((l, i) => l !== wood.level[i]).length < 12); } assert.ok(steps > 40);

  // its places: a matrix as well, and others later
  const m = new Matrix4().compose(new Vector3(1, 2, 3), new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.2), new Vector3(2, 2, 2)); wood.setPlaces([m, { x: 5, z: 5 }]);
  assert.deepEqual([wood.count, +wood.size[0].toFixed(5), wood.size[1]], [2, 2, 1]); for (let k = 0; k < 3; k++) wood.update(looking([0, 2, 20 + k])); assert.deepEqual(wood.stats.levels, [2, 0, 0, 0]);
  assert.deepEqual([...wood.near[0].buffer.array.subarray(0, 16)].map((v) => +v.toFixed(5)), m.elements.map((v) => +v.toFixed(5)));
  wood.dispose(); assert.ok(!wood.parent && !wood.children.length);
});

test('other plants: flowers, needles, blades and cards all come through, for a desk and for a phone', async () => {
  const { loadPlant, plantForest } = await plantModule();
  for (const key of ['hydrangea', 'christmasFern', 'douglasFir', 'weepingWillow', 'joshuaTree', 'saguaro']) {
    const { files, json } = await pack(key), materials = json.materials.map((m) => m.extras ?? {});
    for (const phone of [false, true]) {
      const plant = await loadPlant(files['Test_Plant.glb'], { phone }); assert.ok(plant.height > 0.3 && plant.spread > 0.3, key);
      for (const { object } of plant.levels) for (const { geometry, material } of object.children) { assert.ok(material.positionNode && geometry.index.count, key); for (const { array } of Object.values(geometry.attributes)) assert.ok(array ? array.every(Number.isFinite) : true, key); }
      const wood = plantForest(plant, [{ x: 0, z: 0 }]); wood.update(looking([0, 1, 5])); assert.equal(wood.stats.levels[0], 1); wood.dispose(); plant.dispose();
    }
    assert.ok(materials.some((m) => m.leaf || m.lightThrough), key);
    if (SPECIES[key].bloomStalks) assert.ok(json.materials.some((m) => /fruit/.test(m.name)), key);
  }
});

test('plant.js is one module of whole modules; the texts for people and agents speak of what it has', async () => {
  const { files } = await pack(), text = strFromU8(files['plant.js']), module = await plantModule(), agents = strFromU8(files['AGENTS.md']), readme = strFromU8(files['README.md']);
  assert.deepEqual(Object.keys(module).sort(), ['closeShadow', 'loadPlant', 'plantForest']);
  assert.ok(text.startsWith('// SeedThree plants in three.js') && !/from '\.\.?\//.test(text.replace(/^\/\/.*$/gm, '')) && (text.match(/^import /gm) ?? []).length === 4);
  for (const part of ['../src/api/impostor-loader.js', '../src/core/leaf-light.js', '../src/core/bark-layers.js', '../src/core/bare-wood.js', '../src/core/by-share.js', '../src/core/close-shadow.js']) { // each is in it as it stands, but for its imports
    const body = readFileSync(new URL(part, import.meta.url), 'utf8').replaceAll('\r\n', '\n').replace(/^import[\s\S]*?from '[^']+';\n/gm, '').replace(/^export (?=const|function|class)/gm, '').trim();
    assert.ok(text.includes(body), part);
  }
  assert.throws(() => joined('// a\nconst x = 1;', { y: 'export { z };' }), /joined/);
  // the code in the texts: it is well formed, takes from plant.js what is there, and hands loadPlant this plant's file
  const blocks = [agents, readme].flatMap((t) => [...t.matchAll(/```js\n([\s\S]*?)```/g)].map(([, code]) => code)); assert.equal(blocks.length, 5);
  for (const code of blocks) {
    for (const [, names, from] of code.matchAll(/import \{ ([^}]+) \} from '([^']+)'/g)) if (from === './plant.js') for (const n of names.split(', ')) assert.ok(module[n], n);
    new (Object.getPrototypeOf(async () => {}).constructor)(code.replace(/^import .*$/gm, '').replace(/^export /gm, '')); // (throws where it does not parse)
    for (const [, file] of code.matchAll(/loadPlant\('\.\/([^']+)'/g)) assert.ok(files[file], file);
  }
  assert.deepEqual([...strFromU8(files['plant.d.ts']).matchAll(/^export function (\w+)/gm)].map(([, n]) => n).sort(), Object.keys(module).sort());
  for (const name of Object.keys(module)) assert.ok(agents.includes(`${name}(`) && text.slice(0, 5000).includes(`${name}(`), name);
});

test('for agents who work with SeedThree itself: exportWebPack is told of, and asks for what it needs', async () => {
  assert.ok(describe().includes('exportWebPack({') && describe('whiteOak').includes('exportWebPack({') && describe().includes('exportEnginePack({'));
  await assert.rejects(exportWebPack({}), /needs a renderer/);
  await assert.rejects(exportWebPack({ renderer: {}, group: {} }), /THREE\.LOD/);
  const { group } = generate({ species: 'christmasFern', seed: 2 }), { species, seed, sink } = grownFrom(group);
  assert.deepEqual([species.name, seed, sink], [SPECIES.christmasFern.name, 2, -group.position.y]);
});
