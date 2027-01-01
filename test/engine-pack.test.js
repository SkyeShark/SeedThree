import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { BoxGeometry, DataTexture, DoubleSide, Matrix4, MeshStandardMaterial, Vector2, Vector3, Vector4 } from 'three/webgpu';
import { float, uniform } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { strFromU8, unzipSync } from 'three/addons/libs/fflate.module.js';

import { generate } from '../src/api/seedthree.js';
import { impostorForest, impostorPlugin, picturesToward } from '../src/api/impostor-loader.js';
import { buildCoverageMips } from '../src/core/coverage-mips.js';
import { engineMaterials } from '../src/core/engine-materials.js';
import { engineFiles, packFiles, packJSON, zipPack } from '../src/core/engine-pack.js';
import { exportGLB, switchDistances } from '../src/core/export-glb.js';
import { createImpostor, impostorOf, setToneKnots, TONE_KNOTS } from '../src/core/impostor.js';
import { blendFrames, frameDirection } from '../src/core/impostor-layout.js';
import { encodePNG } from '../src/core/png.js';
import { buildTree } from '../src/core/tree.js';
import { SPECIES } from '../src/species/index.js';

// ---- what a browser has and Node lacks, as far as three's exporter and loader ask for it ----
globalThis.self ??= globalThis;
globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); this.onload?.({ target: this }); }); }
};

/** A PNG's pixels as they are stored, RGBA; and its colour type. */
function decodePNG(png) {
  const b = Buffer.from(png), parts = [];
  let w = 0, h = 0, type = 0;
  for (let p = 8; p < b.length;) {
    const n = b.readUInt32BE(p), kind = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n);
    if (kind === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; }
    if (kind === 'IDAT') parts.push(d);
    p += 12 + n;
  }
  const c = type === 6 ? 4 : 3, row = w * c, raw = inflateSync(Buffer.concat(parts)), px = new Uint8Array(row * h), data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < row; x++) {
    const filter = raw[y * (row + 1)], left = x < c ? 0 : px[y * row + x - c], up = y ? px[(y - 1) * row + x] : 0;
    assert.ok(filter === 1 || filter === 2);
    px[y * row + x] = raw[y * (row + 1) + 1 + x] + (filter === 1 ? left : up);
  }
  for (let i = 0; i < w * h; i++) for (let k = 0; k < 4; k++) data[i * 4 + k] = k < c ? px[i * c + k] : 255;
  return { data, width: w, height: h, type };
}

/** A .glb's JSON and its buffer views; and one put together again from a changed JSON. */
function openGLB(glb) {
  const b = Buffer.from(glb), n = b.readUInt32LE(12), json = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = b.subarray(28 + n);
  return { json, view: (i) => { const v = json.bufferViews[i]; return bin.subarray(v.byteOffset, v.byteOffset + v.byteLength); }, bin };
}
function closeGLB(json, bin) {
  const text = Buffer.from(JSON.stringify(json)), pad = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]), head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + pad.length + bin.length, 8); head.writeUInt32LE(pad.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  mid.writeUInt32LE(bin.length, 0); mid.writeUInt32LE(0x004e4942, 4);
  return new Uint8Array(Buffer.concat([head, pad, mid, bin])).buffer;
}

// A small impostor out of nothing: every view a disc in a colour of its own, its left half bark (no light comes through).
function paintedBake(grid, frameSize) {
  const side = grid * frameSize, albedo = new Uint8Array(side * side * 4), nd = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const i = Math.floor(x / frameSize), j = Math.floor(y / frameSize), u = (x % frameSize) / frameSize - 0.45, v = (y % frameSize) / frameSize - 0.4, p = (y * side + x) * 4;
    if (Math.hypot(u, v) > 0.42) continue;
    albedo.set([40 + i * 12, 40 + j * 12, 90, 255], p);
    nd.set([100 + i, 110 + j, 128 + Math.round(60 * v), u < 0 ? 0 : 140], p);
  }
  const A = buildCoverageMips({ data: albedo, width: side, height: side }, { cutoff: 0.35, srgb: true, preserveCoverage: false });
  const N = buildCoverageMips({ data: nd, width: side, height: side }, { weights: A.alpha, preserveCoverage: false, alphaIsData: true });
  return { grid, frameSize, side, center: [0, 7.5, 0], radius: 12, height: 15, albedo: A.levels, nd: N.levels, opacity: 0.6 };
}

/** A tree with an impostor (12 x 12 views, as the app bakes it) and another of 16 x 16 for the pack. */
function plantWithImpostors() {
  const { group } = generate({ species: 'whiteOak', seed: 1, lod: { lod1Dist: 35, lod2Dist: 70 } });
  const opts = { name: 'White Oak', lodName: 'LOD3', transmit: [0.42, 0.62, 0.24], roughness: 0.6 };
  group.addLevel(createImpostor(paintedBake(12, 8), opts), 120, 0.05);
  const far = createImpostor(paintedBake(16, 8), opts), u = impostorOf(far).uniforms;
  u.uCoverGain.value = 0.8;
  setToneKnots(u, [1.5, 1.2, 1, 0.9, 0.8, 0.75]);
  return { group, far };
}
let made = null; // (its export takes a second: once for all tests)
const pack = () => (made ??= (async () => {
  const { group, far } = plantWithImpostors();
  return { group, far, files: await packFiles({ group, far, name: 'Test_Oak' }) };
})());

const directions = (n) => Array.from({ length: n }, (_, k) => { // evenly over the hemisphere, the horizon and the zenith among them
  const y = k / (n - 1), a = k * 2.399963, r = Math.sqrt(1 - y * y);
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

// ---- the tests ----

test('the PNG writer keeps every byte, also the colours under alpha 0, and leaves alpha out where there is none', async () => {
  const width = 37, height = 23, data = new Uint8Array(width * height * 4).map((_, i) => (i * 7919 + (i >> 5) * 31) & 255);
  for (let i = 3; i < data.length; i += 12) data[i] = 0;
  const back = decodePNG(await encodePNG({ data, width, height }));
  assert.deepEqual([back.width, back.height, back.type], [width, height, 6]);
  assert.deepEqual(back.data, data);
  const flipped = decodePNG(await encodePNG({ data, width, height }, { flipY: true }));
  for (let y = 0; y < height; y++) assert.deepEqual(flipped.data.subarray(y * width * 4, (y + 1) * width * 4), data.subarray((height - 1 - y) * width * 4, (height - y) * width * 4));
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  const opaque = decodePNG(await encodePNG({ data, width, height }));
  assert.equal(opaque.type, 2);
  assert.deepEqual(opaque.data, data);
});

test('switch distances: of the levels the app shows, near to far', () => {
  const level = (n, distance, flags = {}) => ({ distance, object: { name: `Tree_LOD${n}`, userData: flags } });
  assert.deepEqual(switchDistances({ levels: [level(0, 0), level(1, 35), level(2, 70), level(3, 120)] }), [0, 35, 70, 120]);
  // the weeping willow: its card level parked out of reach
  assert.deepEqual(switchDistances({ levels: [level(0, 0), level(1, 51), level(3, 215), level(2, 1e7, { hiddenInApp: true })] }), [0, 51, 215]);
  // a phone's plant: the full one stands beside its levels
  assert.deepEqual(switchDistances({ levels: [level(0, 0), level(1, 35), level(2, 70), level(3, 120), level(0, 1e7, { hiddenInApp: true })] }), [0, 35, 70, 120]);
});

test('the layout in the JSON is the one the bake used: every view, and the three around any direction', () => {
  const { group, far } = plantWithImpostors(), json = JSON.parse(JSON.stringify(packJSON(impostorOf(far), group, 'Test_Oak')));
  assert.equal(json.layout, 'hemi-octahedral');
  assert.equal(json.views.length, json.grid ** 2);
  for (let j = 0; j < json.grid; j++) for (let i = 0; i < json.grid; i++) {
    const d = frameDirection(i, j, json.grid), v = json.views[j * json.grid + i];
    assert.ok(Math.hypot(d[0] - v[0], d[1] - v[1], d[2] - v[2]) < 2e-6, `view ${i},${j}`);
  }
  // what a shader does with grid alone (docs/engine-export.md) finds, in this list, views that close in on the direction
  for (const [x, y, z] of directions(3000)) {
    const s = Math.abs(x) + Math.abs(z) + y, k = json.grid - 1, at = [((x + z) / s + 1) * k / 2, ((x - z) / s + 1) * k / 2];
    const { frames, weights } = blendFrames([x, y, z], json.grid), sum = [0, 0, 0], where = [0, 0];
    frames.forEach(([i, j], n) => { json.views[j * json.grid + i].forEach((c, a) => { sum[a] += c * weights[n]; }); where[0] += i * weights[n]; where[1] += j * weights[n]; });
    assert.ok(Math.hypot(where[0] - at[0], where[1] - at[1]) < 1e-9);
    assert.ok((sum[0] * x + sum[1] * y + sum[2] * z) / Math.hypot(...sum) > Math.cos((4.5 * Math.PI) / 180), `${[x, y, z]}`);
  }
});

test('the numbers in the JSON are the impostor\'s', () => {
  const { group, far } = plantWithImpostors(), json = packJSON(impostorOf(far), group, 'Test_Oak');
  assert.deepEqual([json.version, json.grid, json.frameSize, json.maxMip, json.radius], [2, 16, 8, 2, 12]);
  assert.deepEqual(json.center, [0, 7.5, 0]);
  assert.deepEqual(json.distances, [0, 35, 70, 120]);
  assert.deepEqual(json.nodes, ['White_Oak_LOD0', 'White_Oak_LOD1', 'White_Oak_LOD2', 'White_Oak_LOD3']);
  assert.equal(json.coverGain, 0.8);
  assert.deepEqual(json.tone, { cosines: TONE_KNOTS, values: [1.5, 1.2, 1, 0.9, 0.8, 0.75] });
  assert.ok(json.roughness === 0.6 && Math.abs(json.farRoughness - Math.sqrt(0.81)) < 1e-5);
  // the atlas holds the light's luminance: times this it is the colour that comes through
  const [r, g, b] = json.transmission;
  assert.ok(Math.abs(0.2126 * r + 0.7152 * g + 0.0722 * b - 1) < 1e-4 && Math.abs(r / g - 0.42 / 0.62) < 1e-4);
});

// The loader's shader code evaluated in plain numbers: as many of three's nodes as its view choice is made of.
function evaluate(node, done = new Map()) {
  if (done.has(node)) return done.get(node);
  const get = (n) => evaluate(n, done), each = (f, ...v) => {
    const n = Math.max(...v.map((a) => a.length));
    return Array.from({ length: n }, (_, i) => f(...v.map((a) => a[a.length === 1 ? 0 : i])));
  };
  const OPS = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '>': (a, b) => +(a > b) };
  const MATH = { abs: Math.abs, max: Math.max, min: Math.min, floor: Math.floor, clamp: (x, a, b) => Math.min(b, Math.max(a, x)) };
  let v;
  if (node.isConstNode || node.isUniformNode) v = typeof node.value === 'number' ? [node.value] : node.value.toArray();
  else if (node.isVarNode) v = get(node.node);
  else if (node.isSplitNode) v = [...node.components].map((c) => get(node.node)['xyzw'.indexOf(c)]);
  else if (node.constructor.type === 'JoinNode') v = node.nodes.flatMap(get);
  else if (node.constructor.type === 'ConditionalNode') v = get(node.condNode)[0] ? get(node.ifNode) : get(node.elseNode);
  else if (node.isOperatorNode) v = each(OPS[node.op], get(node.aNode), get(node.bNode));
  else if (node.isMathNode) v = each(MATH[node.method], ...[node.aNode, node.bNode, node.cNode].filter(Boolean).map(get));
  else throw new Error(`no such node here: ${node.constructor.type}`);
  done.set(node, v);
  return v;
}

test('the loader\'s shader picks the views and weights of blendFrames, wherever the camera stands', () => {
  for (const grid of [8, 12, 16]) {
    const d = uniform(new Vector3()), { a, b, c, wa, wb } = picturesToward(d, float(grid));
    for (const [x, y, z] of [...directions(700), [0.6, -0.2, 0.77], [1, 0, 0], [0, 0, 1], [0, 1, 0]]) {
      d.value.set(x, y, z);
      const done = new Map(), [A] = evaluate(wa, done), [B] = evaluate(wb, done);
      const ours = new Map([[a, A], [b, B], [c, 1 - A - B]].map(([cell, w]) => [evaluate(cell, done).join(), w]));
      const { frames, weights } = blendFrames([x, y, z], grid);
      assert.ok([...ours.values()].every((w) => w > -1e-9));
      // (a view with no weight may be another one: the camera stands on the line between two triangles)
      frames.forEach((f, n) => assert.ok(Math.abs((ours.get(f.join()) ?? 0) - weights[n]) < 1e-6, `grid ${grid} at ${[x, y, z]}: view ${f}`));
    }
  }
});

test('a material in plain glTF: the drawn tint and cut, relief in glTF\'s sense, a card\'s relief in the card\'s own frame', () => {
  const tex = (rgba) => new DataTexture(new Uint8Array(rgba), 1, 1);
  const leaf = new MeshStandardMaterial({ map: tex([200, 200, 200, 255]), normalMap: tex([128, 200, 200, 255]), alphaTest: 0.4, side: DoubleSide, color: 0x808080 });
  const tint = { base: { r: 0.5, g: 1, b: 0.25 }, toward: { value: { r: 1, g: 0, b: 0 } }, amount: { value: 0 } };
  Object.defineProperty(leaf.userData, 'drawn', { value: { tint } });
  leaf.userData.gltfDiffuseTransmission = { factor: 1, color: [0.4, 0.6, 0.2], map: tex([120, 120, 120, 255]) };
  const plainOf = engineMaterials(), out = plainOf(leaf, 'Oak', 'Oak_leaves');
  assert.equal(out.name, 'Oak_leaves');
  assert.equal(plainOf(leaf, 'Oak'), out); // once per material
  assert.deepEqual({ ...out.userData }, { alphaCutoffs: [0.4] }); // the file's extras: nothing of the app's
  assert.equal(out.color.getHex(), 0xffffff); // the tint is in the picture
  const { baseColor, normal, through } = out.userData.pictures, [r, g, b] = baseColor.pixels().data;
  const lin = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  assert.ok(Math.abs(lin(r) / lin(200) - 0.5) < 0.01 && g === 200 && Math.abs(lin(b) / lin(200) - 0.25) < 0.01);
  const [nx, ny, nz] = normal.pixels().data; // green turned round: v runs downward in glTF
  assert.ok(Math.abs(nx - 128) < 2 && ny < 80 && nz > 180);
  assert.deepEqual([...through.pixels().data], [120, 120, 120, 255]);
  assert.deepEqual(out.userData.through, { factor: 1, color: [0.4, 0.6, 0.2] });
  tint.amount.value = 1; // recoloured in the app: the hue goes, the brightness stays
  const [r2, g2, b2] = plainOf.call(null, Object.assign(leaf.clone(), { map: tex([200, 200, 200, 255]) }), 'Oak').userData.pictures.baseColor.pixels().data;
  assert.ok(r2 === 200 && g2 === 200 && b2 === 200); // (a clone has no tint: it stays grey)
  const [r3, g3, b3] = engineMaterials()(leaf, 'Oak').userData.pictures.baseColor.pixels().data;
  assert.ok(r3 > 250 && g3 === 0 && b3 === 0);

  // a card seen from its side (+x): a leaf that faces +z there leans to the picture's left
  const card = new MeshStandardMaterial({ map: tex([90, 120, 60, 255]), normalMap: tex([255, 128, 218, 255]), alphaTest: 0.12 });
  const knots = [0.6, 0.7, 0.8, 0.9, 1, 1.1];
  Object.assign(card.userData, {
    drawnAlphaTest: 0.35, cardCover: { value: 1.4 }, sideView: true, normalMean: [1, 0, 0],
    cardTone: { uTone: { value: new Vector4(...knots) }, uToneEnd: { value: new Vector2(...knots.slice(4)) } },
  });
  const twig = engineMaterials()(card, 'Oak'), n = twig.userData.pictures.normal.pixels().data;
  assert.equal(twig.name, 'Oak_twigs');
  assert.ok(Math.abs(twig.alphaTest - 0.25) < 1e-9);
  assert.ok(n[0] < 100 && Math.abs(n[1] - 127) < 2 && n[2] > 220, `${n}`);
  // its tone: the mean in the material's colour, the rest beside it
  const { cosines, values } = twig.userData.tone, middle = values.slice(1).reduce((s, v, i) => s + ((cosines[i + 1] - cosines[i]) * (v + values[i])) / 4, 0);
  assert.ok(values.every((v, i) => Math.abs(v * twig.color.r - knots[i]) < 1e-3) && Math.abs(middle - 1) < 1e-3);

  // twigs of needles are drawn by their share, without an alpha test (by-share.js): their picture keeps its gaps all the same
  const needles = new MeshStandardMaterial({ map: tex([90, 120, 60, 40]), alphaTest: 0 });
  Object.assign(needles.userData, { drawnAlphaTest: 0.35, cardCover: { value: 2 }, byShare: {} });
  assert.equal(engineMaterials()(needles, 'Pine').userData.pictures.baseColor.pixels().data[3], 40);
});

test('leaves far away: at each mip level its own cut leaves as much leaf as there is up close', () => {
  // round leaves strewn over a card, a quarter of it covered
  const n = 128, data = new Uint8Array(n * n * 4);
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 75; k++) {
    const cx = random() * n, cy = random() * n, r = 3 + random() * 3;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x - cx, y - cy) < r) data[(y * n + x) * 4 + 3] = 255;
  }
  const leaf = new MeshStandardMaterial({ map: new DataTexture(data, n, n), alphaTest: 0.35 });
  Object.defineProperty(leaf.userData, 'drawn', { value: { haze: { level: 1.5, range: [0.07, 0.7] }, shadowCut: 0.49, shadowFloor: 0.3 } });
  const { alphaCutoffs, alphaHaze, alphaShadow, shadowFloor } = engineMaterials()(leaf, 'Oak').userData;
  const share = (a, cut) => a.filter((v) => v > cut).length / a.length;
  let a = Array.from({ length: n * n }, (_, i) => data[i * 4 + 3] / 255), side = n;
  const near = share(a, 0.35), oneCut = [], own = [];
  assert.equal(alphaCutoffs[0], 0.35);
  for (const cut of alphaCutoffs.slice(1)) { // mipmaps as any engine makes them
    const half = side / 2;
    a = Array.from({ length: half * half }, (_, i) => { const x = (i % half) * 2, y = Math.floor(i / half) * 2; return (a[y * side + x] + a[y * side + x + 1] + a[(y + 1) * side + x] + a[(y + 1) * side + x + 1]) / 4; });
    side = half;
    oneCut.push(Math.abs(share(a, 0.35) / near - 1));
    own.push(Math.abs(share(a, cut) / near - 1));
  }
  assert.ok(own.length >= 4 && own.slice(0, 4).every((off) => off < 0.12), `${own}`);
  assert.ok(Math.max(...oneCut) > 0.3, `${oneCut}`); // (what it is for)
  assert.deepEqual([alphaHaze, alphaShadow, shadowFloor], [{ level: 1.5, low: 0.2, high: 2 }, 1.4, 0.3]); // (haze and shadow in shares of the cut)
});

test('needles: near by their plain alpha is cut, far away it is drawn times `byShare`, by every engine\'s shader alike', () => {
  const mix = (a, b, t) => a + (b - a) * t, six = { mix, lerp: mix, float: (v) => v, ByShare: 6, by_share: 6, times: 6, share: 6, _Picture: { w: 6 } };
  for (const [file, factor] of Object.entries({ // what each multiplies the alpha by
    'engines/unreal/Shaders/PlantSurface.hlsl': /saturate\(Alpha \* (.+?)\) :/, 'engines/unity/Shaders/LeavesSurface.hlsl': /saturate\(base\.a \* (.+?)\);/, 'engines/godot/shaders/plant.gdshaderinc': /alpha \*= (.+?);/,
    'src/api/impostor-loader.js': /min\(texel\.a\.mul\((.+?)\), 1\)/, 'src/api/plant.js': /min\(texel\.a\.mul\((.+?)\), 1\)/,
  })) {
    const [, code] = factor.exec(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')) ?? assert.fail(`${file}: no share`);
    const at = (fine) => new Function(...Object.keys(six), 'fine', `return ${code}`)(...Object.values(six), fine);
    assert.deepEqual([at(0), at(1)], [1, 6], `${file}: ${code}`);
  }
});

test('the pack: the .glb, the two atlases, the numbers, and a folder for each engine, under one folder in the zip', async () => {
  const { files } = await pack(), zip = unzipSync(zipPack('Test_Oak', files));
  assert.deepEqual(Object.keys(zip).sort(), Object.keys(files).map((f) => `Test_Oak/${f}`).sort());
  for (const [path, data] of Object.entries(files)) assert.deepEqual(zip[`Test_Oak/${path}`], data, path);
  const json = JSON.parse(strFromU8(files['Test_Oak_impostor.json']));
  for (const key of ['model', 'albedo', 'normalDepth']) assert.ok(files[json[key]], key);
  // every engine's folder is complete, and speaks of this plant's files
  const engines = new URL('../engines/', import.meta.url);
  for (const engine of readdirSync(engines).filter((e) => !['shared', 'unity'].includes(e))) assert.ok(files[`${engine}/README.md`], `engines/${engine}/README.md`);
  assert.ok(!Object.keys(files).some((path) => path.startsWith('unity/'))); // (nobody has opened those files in its editor)
  for (const [path, data] of Object.entries(files)) if (/\.(md|html|js|json|cs|shader|hlsl|usf|ush|py|txt|gd|gdshader|gdshaderinc|import)$/.test(path)) assert.ok(!strFromU8(data).includes('<name>'), path);
  assert.ok(strFromU8(files['three/index.html']).includes('../Test_Oak.glb'));
  // the loader is the repository's own, unchanged
  assert.equal(strFromU8(files['three/impostor-loader.js']), readFileSync(new URL('../src/api/impostor-loader.js', import.meta.url), 'utf8'));
  const home = (path) => path.replace('three/impostor-loader.js', '../src/api/impostor-loader.js').replace(/^\w+\/Shaders\/seedthree/, 'shared/seedthree').replace('<name>.glb.import', 'godot/plant.glb.import');
  assert.ok((await engineFiles()).every(([path]) => !path.includes('\\') && existsSync(new URL(home(path), engines))));
  // what several engines' shaders include is written once, and lies where each of them looks for it
  for (const engine of ['unreal']) assert.equal(strFromU8(files[`${engine}/Shaders/seedthree_impostor.hlsl`]), readFileSync(new URL('shared/seedthree_impostor.hlsl', engines), 'utf8'));
  assert.ok(!Object.keys(files).some((path) => path.startsWith('shared/')));
});

test('the atlases: upright, view (i, j) in column i and row j from the bottom, every byte of the bake', async () => {
  const { far, files } = await pack(), h = impostorOf(far), { json, view } = openGLB(files['Test_Oak.glb']);
  const ext = json.materials.find((m) => m.extensions?.SEEDTHREE_impostor).extensions.SEEDTHREE_impostor, side = h.side;
  for (const [key, file, tex] of [['albedoTexture', 'albedo', h.textures.albedo], ['normalDepthTexture', 'normal_depth', h.textures.nd]]) {
    const png = files[`Test_Oak_impostor_${file}.png`], inside = view(json.images[json.textures[ext[key].index].source].bufferView);
    assert.deepEqual(new Uint8Array(inside.subarray(0, png.length)), png); // the same file inside the .glb
    const { data, width, height } = decodePNG(png), bake = tex.image.data;
    assert.deepEqual([width, height], [side, side]);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) for (let c = 0; c < 4; c++) {
      const was = bake[(y * side + x) * 4 + c], is = data[((side - 1 - y) * side + x) * 4 + c];
      if (is !== (file === 'normal_depth' && c === 3 ? Math.max(1, was) : was)) assert.fail(`${file} at ${x},${y} channel ${c}: ${is}, not ${was}`);
    }
  }
});

test('the .glb: plain materials with names, nothing of the app in its extras, the extension as the JSON says it', async () => {
  const { files } = await pack(), { json } = openGLB(files['Test_Oak.glb']);
  const { albedoTexture, normalDepthTexture, ...fields } = json.materials.find((m) => m.extensions?.SEEDTHREE_impostor).extensions.SEEDTHREE_impostor;
  const { format, model, albedo, normalDepth, nodes, views, ...numbers } = JSON.parse(strFromU8(files['Test_Oak_impostor.json']));
  assert.deepEqual(fields, numbers);
  assert.ok(json.materials.every((m) => m.name && Object.keys(m.extras ?? {}).every((key) => ['alphaCutoffs', 'alphaShadow', 'tone', 'shadowFloor'].includes(key) && m.alphaMode === 'MASK')));
  assert.deepEqual(new Set(json.materials.map((m) => m.name)).size, json.materials.length);
  for (const name of ['White_Oak_bark', 'White_Oak_leaves']) assert.ok(json.materials.some((m) => m.name === name), name);
  assert.deepEqual(json.nodes.filter((n) => /_LOD\d$/.test(n.name)).map((n) => n.name), nodes);
  for (const m of json.meshes) for (const p of m.primitives) assert.deepEqual(Object.keys(p.attributes).filter((a) => !/^(POSITION|NORMAL|TEXCOORD_0|COLOR_0)$/.test(a)), []);
});

test('Unity\'s script finds in the JSON and in the .glb what it reads from them', async () => {
  const { files } = await pack(), script = readFileSync(new URL('../engines/unity/Editor/PlantPrefab.cs', import.meta.url), 'utf8');
  const json = JSON.parse(strFromU8(files['Test_Oak_impostor.json'])), { json: gltf } = openGLB(files['Test_Oak.glb']);
  const is = {
    string: (v) => typeof v === 'string', int: Number.isInteger, float: Number.isFinite,
    'string[]': (v) => v.every(is.string), 'float[]': (v) => v.every(is.float),
  };
  // the fields of one of its classes as [type, name], and that a value has each of them
  const fields = (name) => [...new RegExp(`class ${name}\\b[^{]*\\{([^}]*)\\}`).exec(script)[1].matchAll(/public ([\w[\]]+) ([^;]+);/g)]
    .flatMap(([, type, names]) => names.split(', ').map((n) => [type, n.split(' ')[0]]));
  const check = (name, value, optional = []) => {
    for (const [type, key] of fields(name)) {
      if (optional.includes(key) && value[key] === undefined) continue;
      if (is[type]) assert.ok(is[type](value[key]), `${name} ${key}`);
      else check(type, value[key], optional);
    }
  };
  check('Plant', json, ['shadowFloor']);
  assert.equal(json.tone.cosines.length, 6);
  const leaves = gltf.materials.filter((m) => m.extensions?.KHR_materials_diffuse_transmission);
  assert.ok(leaves.length > 1);
  for (const m of leaves) {
    check('GltfMaterial', m, ['alphaMode', 'alphaCutoff', 'baseColorFactor', 'extras', 'alphaShadow', 'shadowFloor', 'alphaHaze', 'tone', 'byShare', 'lightThrough']);
    assert.ok((m.extras?.alphaCutoffs?.length ?? 0) <= 12); // (the shader has room for so many)
  }
  for (const [name, list] of [['GltfTexture', gltf.textures], ['GltfImage', gltf.images], ['BufferView', gltf.bufferViews]]) {
    for (const v of list) check(name, v, ['byteOffset']);
  }
});

test('the loader: one level at a time at the file\'s distances, the impostor for the cards, a forest of it', async () => {
  const { files } = await pack(), load = (glb) => { const l = new GLTFLoader(); l.register(impostorPlugin); return l.parseAsync(glb, ''); };
  const glb = files['Test_Oak.glb'], { scene } = await load(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength));
  let lod = null, meshes = 0;
  scene.traverse((o) => { if (o.isLOD) lod = o; if (o.isMesh) meshes++; });
  assert.deepEqual(lod.levels.map((l) => l.distance), [0, 35, 70, 120]);
  assert.deepEqual(lod.levels.map((l) => l.object.name), ['White_Oak_LOD0', 'White_Oak_LOD1', 'White_Oak_LOD2', 'White_Oak_LOD3']);
  const far = lod.levels[3].object;
  assert.deepEqual(far.children.map((c) => c.name), ['impostor']); // the crossed cards are gone
  // the leaves let light through, face outward on both sides, and are cut by their mip level, their shadow too
  const leaves = lod.levels[0].object.children.find((c) => c.material.name === 'White_Oak_leaves').material;
  assert.equal(leaves.type, 'MeshSSSNodeMaterial');
  for (const node of ['thicknessColorNode', 'normalNode', 'alphaTestNode', 'maskShadowNode']) assert.ok(leaves[node], node);
  const camera = { matrixWorld: new Matrix4().makeTranslation(0, 5, 100), zoom: 1 };
  lod.updateMatrixWorld(true);
  for (const [z, level] of [[10, 0], [50, 1], [100, 2], [150, 3], [116, 3], [100, 2]]) { // (5 % of slack on the way back)
    camera.matrixWorld.setPosition(0, 0, z);
    lod.update(camera);
    assert.deepEqual(lod.levels.map((l) => l.object.visible), [0, 1, 2, 3].map((n) => n === level), `at ${z} m`);
  }
  // a light's camera, while its shadow map is drawn, leaves the viewer's level alone
  scene.overrideMaterial = { isShadowPassMaterial: true };
  camera.matrixWorld.setPosition(0, 0, 500);
  lod.update(camera);
  assert.ok(lod.levels[2].object.visible && !lod.levels[3].object.visible);

  const forest = impostorForest(scene, 5), m = new Matrix4().makeRotationY(1).scale(new Vector3(2, 2, 2)).setPosition(3, 4, 5), back = new Matrix4();
  assert.ok(forest.isInstancedMesh && forest.count === 5 && forest.frustumCulled === false);
  forest.setMatrixAt(3, m);
  forest.getMatrixAt(3, back);
  assert.ok(back.elements.every((v, i) => Math.abs(v - m.elements[i]) < 1e-6));
  const { plantX, plantFoot } = forest.geometry.attributes, was = plantX.data.version;
  assert.ok(Math.abs(Math.hypot(plantX.getX(3), plantX.getY(3), plantX.getZ(3)) - 2) < 1e-6); // the shader reads the same numbers
  assert.deepEqual([plantFoot.getX(3), plantFoot.getY(3), plantFoot.getZ(3)], [3, 4, 5]);
  forest.instanceMatrix.needsUpdate = true;
  assert.equal(plantX.data.version, was + 1);
  assert.ok(impostorForest(scene, 1).isInstancedMesh);
  assert.throws(() => impostorForest(lod.levels[0].object, 2), /holds no SeedThree impostor/);
});

test('a file of the first kind still loads: distances from its screen shares, the look by default numbers', async () => {
  const { files } = await pack(), { json, bin } = openGLB(files['Test_Oak.glb']);
  const m = json.materials.find((x) => x.extensions?.SEEDTHREE_impostor), { layout, grid, frameSize, center, radius, albedoTexture, normalDepthTexture } = m.extensions.SEEDTHREE_impostor;
  m.extensions.SEEDTHREE_impostor = { layout, grid, frameSize, center, radius, albedoTexture, normalDepthTexture };
  const loader = new GLTFLoader();
  loader.register(impostorPlugin);
  const { scene } = await loader.parseAsync(closeGLB(json, bin), '');
  let lod = null;
  scene.traverse((o) => { if (o.isLOD) lod = o; });
  assert.equal(lod.levels.length, 4);
  lod.levels.forEach((l, i) => assert.ok(Math.abs(l.distance - [0, 35, 70, 120][i]) < 0.2 * [0, 35, 70, 120][i] + 1e-6, `level ${i} at ${l.distance}`));
  assert.equal(lod.levels[3].object.children[0].name, 'impostor');
});

test('flowers and snow: the .glb holds the flowers that are drawn, none once they are switched off, and where snow rests', async () => {
  const plain = () => new MeshStandardMaterial({ side: DoubleSide }), piece = new BoxGeometry(0.2, 0.4, 0.2).translate(0, 0.2, 0);
  const blooms = Object.fromEntries(['flowers_a', 'flowers_b', 'fruit_a', 'fruit_b', 'both_a', 'dry_a', 'dry_b'].map((name) => [name, { lods: [piece, piece, piece], height: 0.4, radius: 0.1, top: [0, 0] }]));
  const assets = { rosetteMat: plain(), barkMat: plain(), bloomMat: plain(), blooms }, joshua = SPECIES.joshuaTree;
  const inFile = async (group) => { const { json } = openGLB(await exportGLB(group)); return json.nodes.filter((n) => 'mesh' in n).map((n) => n.name); };
  const { group } = buildTree(joshua, 2, assets), names = await inFile(group);
  assert.deepEqual(names.filter((n) => /blooms/.test(n)), [0, 1, 2].map((n) => `Joshua_Tree_LOD${n}_blooms`));

  const loader = new GLTFLoader(); loader.register(impostorPlugin);
  const { scene } = await loader.parseAsync(await exportGLB(group), ''), loaded = {}, live = {};
  scene.traverse((o) => { if (o.isMesh) loaded[o.name] = o; });
  group.traverse((o) => { if (o.isMesh) live[o.name] = o; });
  for (const part of ['leaves', 'blooms']) {
    const name = `Joshua_Tree_LOD1_${part}`, seats = loaded[name].userData.snowSeats();
    assert.ok(seats.length > 30 && loaded[name].userData.snowSoft, name);
    assert.deepEqual(seats, live[name].userData.snowSeats());
  }

  const bare = { ...joshua, foliage: { ...joshua.foliage, blooms: 'none' } }; // the same meshes, edited
  buildTree(bare, 2, assets, {}, group);
  assert.deepEqual((await inFile(group)).filter((n) => /blooms/.test(n)), []);
  buildTree(joshua, 2, assets, {}, group);
  assert.deepEqual((await inFile(group)).sort(), names.sort());
});
