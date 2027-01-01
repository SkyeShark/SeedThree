// What scripts/plant.mjs draws with, run by Deno: the app's loader, materials, shadows and exporters on a renderer without a page. Called with one JSON argument.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)).replaceAll('\\', '/'), o = JSON.parse(Deno.args[0]), say = (...a) => { if (!o.json) console.log(...a); };
const sharp = createRequire(new URL('../../package.json', import.meta.url))('sharp');

// ---- a renderer without a page ----
globalThis.self ??= globalThis; globalThis.window ??= globalThis; globalThis.requestAnimationFrame ??= (f) => setTimeout(() => f(performance.now()), 0); globalThis.cancelAnimationFrame ??= clearTimeout;
const fail = (text) => { console.error(text); Deno.exit(1); }, soft = !!Deno.env.get('PLANT_SOFT'), gpu = navigator.gpu; if (!gpu) fail('this Deno has no WebGPU: 2.2 or newer is needed');
{ // the device: a graphics card, or with --soft the software one, and never the card by mistake
  const ask = gpu.requestAdapter.bind(gpu), device = await ask(soft ? { forceFallbackAdapter: true } : { powerPreference: 'high-performance' }), what = device ? `${device.info?.vendor ?? ''} ${device.info?.device ?? ''} ${device.info?.description ?? ''}` : '';
  if (!device) fail(soft ? '--soft: the software device does not start' : 'no graphics card answers; --soft draws without one');
  if (soft && !/swiftshader|llvmpipe|lavapipe/i.test(what)) fail(`--soft: this is no software device: ${what}`);
  Object.defineProperty(gpu, 'requestAdapter', { configurable: true, value: (o) => ask({ ...o, ...(soft && { forceFallbackAdapter: true }) }) });
}
const THREE = await import('three/webgpu'), API = await import('../../src/api/seedthree.js'), { CloseShadowNode } = API;
const canvas = { width: 1920, height: 1080, style: {}, setAttribute() {}, addEventListener() {}, removeEventListener() {}, getContext: () => ({ configure() {}, unconfigure() {}, getCurrentTexture() { throw new Error('no screen here'); } }) };
const renderer = new THREE.WebGPURenderer({ canvas, antialias: true }), warn = console.warn; await renderer.init(); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.backend.device.addEventListener?.('uncapturederror', (e) => { console.error('WebGPU:', String(e.error?.message).slice(0, 900)); Deno.exitCode = 1; });

// ---- files ----
const picture = async (bytes, { srgb, flip }) => {
  const { data, info: { width: w, height: h } } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), px = new Uint8Array(data.length), row = w * 4;
  for (let y = 0; y < h; y++) px.set(data.subarray(y * row, y * row + row), (flip ? h - 1 - y : y) * row);
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
};
const loadTexture = async (path, { srgb }) => { if (!existsSync(path)) throw new Error(`no ${path}`); return picture(readFileSync(path), { srgb, flip: true }); };
/** The little of glTF that the fruit files use: meshes with one material, its pictures inside. */
const loadModel = async (path) => {
  const b = readFileSync(path), n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = b.subarray(28 + n), scene = new THREE.Scene();
  const numbers = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType], k = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return new THREE.BufferAttribute(new T(bin.buffer.slice(at, at + a.count * k * T.BYTES_PER_ELEMENT)), k, !!a.normalized); };
  const image = async (use, srgb) => { if (!use) return null; const v = j.bufferViews[j.images[j.textures[use.index].source].bufferView]; return picture(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), { srgb, flip: false }); };
  const materials = await Promise.all((j.materials ?? []).map(async (m) => { const p = m.pbrMetallicRoughness ?? {}, rough = await image(p.metallicRoughnessTexture, false); return new THREE.MeshStandardMaterial({ map: await image(p.baseColorTexture, true), normalMap: await image(m.normalTexture, false), roughnessMap: rough, metalnessMap: rough, roughness: p.roughnessFactor ?? 1, metalness: p.metallicFactor ?? 1 }); }));
  const add = (i, parent) => { const d = j.nodes[i], own = d.mesh === undefined ? new THREE.Object3D() : (() => { const q = j.meshes[d.mesh].primitives[0], g = new THREE.BufferGeometry(); for (const [name, at] of [['POSITION', 'position'], ['NORMAL', 'normal'], ['TEXCOORD_0', 'uv'], ['COLOR_0', 'color']]) if (q.attributes[name] !== undefined) g.setAttribute(at, numbers(q.attributes[name])); if (q.indices !== undefined) g.setIndex(numbers(q.indices)); return new THREE.Mesh(g, materials[q.material ?? 0]); })();
    own.name = d.name ?? ''; if (d.matrix) own.applyMatrix4(new THREE.Matrix4().fromArray(d.matrix)); if (d.translation) own.position.fromArray(d.translation); if (d.rotation) own.quaternion.fromArray(d.rotation); if (d.scale) own.scale.fromArray(d.scale); parent.add(own); for (const c of d.children ?? []) add(c, own); };
  for (const i of j.scenes[j.scene ?? 0].nodes) add(i, scene); return { scene };
};

// ---- the app's light over a plain meadow, desert floor or beach ----
const PLACES = { // the sky's and the ground's light and how strong they are; what is behind the plant; the sun's strength; the ground's colour
  temperate: { light: [0xaac0e8, 0x5a7346, 1.8], back: 0xa9bccb, sun: 1.35, floor: [0.05, 0.095, 0.022] }, desert: { light: [0xbecfe2, 0x8a7355, 1.2], back: 0xb9cbdc, sun: 1, floor: [0.36, 0.27, 0.18] },
  island: { light: [0xaac0e8, 0xd3c7b8, 1.4], back: 0xb4cde0, sun: 1.16, floor: [0.62, 0.55, 0.45] },
};
const { species, seed } = o, S = API.SPECIES[species], place = PLACES[S.biome] ?? PLACES.temperate, scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 3), sky = new THREE.HemisphereLight(...place.light);
scene.background = new THREE.Color(place.back); scene.add(sun, sun.target, sky); sun.target.position.set(0, 7, 0); sun.castShadow = true; sun.shadow.mapSize.setScalar(o.phone ? 2048 : 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { left: -74, right: 74, top: 76, bottom: -30, near: 1, far: 340 }); const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 900), looked = new THREE.Vector3();
sun.shadow.shadowNode = new CloseShadowNode(sun, (at) => { at.copy(looked); return camera.position.distanceTo(looked); });
const RAD = Math.PI / 180, way = (az, el) => new THREE.Vector3(Math.cos(el * RAD) * Math.cos(az * RAD), Math.sin(el * RAD), Math.cos(el * RAD) * Math.sin(az * RAD));
const shine = (az, el) => { const t = Math.min(1, el / 60); API.setSun(way(az, el)); sun.position.copy(way(az, el)).multiplyScalar(100); sun.color.setHSL(0.095 + 0.045 * t, 0.55 - 0.35 * t, 0.62 + 0.24 * t); sun.intensity = (2.2 + 1.1 * t) * place.sun; };
const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial({ color: new THREE.Color(...place.floor), roughness: 1 })); floor.receiveShadow = true;

// ---- pictures ----
const HALF = Float32Array.from({ length: 65536 }, (_, h) => { const s = h >> 15 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * m * 2 ** -24 : e === 31 ? 65504 : s * (1 + m / 1024) * 2 ** (e - 15); });
const IN = [[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]], OUT = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]], mul = (M, c) => M.map((r) => r[0] * c[0] + r[1] * c[1] + r[2] * c[2]);
const filmic = (c) => mul(OUT, mul(IN, c.map((x) => (x * 1.3) / 0.6)).map((v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081))).map((x) => { x = Math.min(1, Math.max(0, x)); return x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055; }); // (the app's tone curve: ACES, exposure 1.3)
/** One frame of the scene as it stands: a PNG at `file` if one is named, and what is on it: mean light of the plant's pixels, the share of the picture it covers. */
async function shoot(w, h, file) {
  const target = new THREE.RenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType }); target.texture.name = 'output'; // (the scene pass's name for its colour)
  renderer._nodes.nodeFrame.frameId++; renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(null);
  const px = await renderer.readRenderTargetPixelsAsync(target, 0, 0, w, h), row = Math.ceil((w * 8) / 256) * 128, out = new Uint8Array(w * h * 3), sum = [0, 0, 0]; let cover = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * row + x * 4, c = [HALF[px[i]], HALF[px[i + 1]], HALF[px[i + 2]]]; cover += Math.min(1, HALF[px[i + 3]]); for (let e = 0; e < 3; e++) sum[e] += c[e]; if (file) { const q = filmic(c); for (let e = 0; e < 3; e++) out[(y * w + x) * 3 + e] = Math.round(q[e] * 255); } }
  target.dispose(); if (file) { mkdirSync(dirname(resolve(file)), { recursive: true }); await sharp(out, { raw: { width: w, height: h, channels: 3 } }).png().toFile(file); }
  return { light: sum.map((v) => v / Math.max(1, cover)), cover: cover / w / h };
}
const only = (group, level) => { for (const l of group.levels) l.object.visible = l === level; };
const numbers = (text, n) => { const v = text.split(',').map(Number); if (v.length !== n || v.some((x) => !Number.isFinite(x))) fail(`"${text}" should be ${n} numbers with commas`); return v; };

// ---- the three commands ----
const common = { species, seed, controls: o.controls, loadTexture, loadModel, assetsDir: `${ROOT}assets`, sunLight: sun, phone: !!o.phone }, out = o.out ?? `out/${species}`; shine(...(o.sun ? numbers(o.sun, 2) : [95, 38])); scene.updateMatrixWorld(true);
if (o.command === 'look') {
  const which = o.level ?? 'near', far = o.phone || ['far', 'picture'].includes(which), [w, h] = o.size ? o.size.split('x').map(Number) : [900, 900];
  const { group } = far ? await API.createFullTree({ ...common, renderer, scene, farPicture: which === 'picture' }) : await API.createTree(common); group.autoUpdate = false; scene.add(floor, group); scene.updateMatrixWorld(true);
  const shown = group.levels.filter((l) => !l.object.userData.hiddenInApp).sort((a, b) => a.distance - b.distance), level = { near: shown[0], middle: shown[1], far: shown.filter((l) => !l.object.userData.isBillboard).at(-1), picture: shown.at(-1) }[which]; if (!level) fail(`--level ${which}: near, middle, far or picture`);
  const box = new THREE.Box3().setFromObject(shown[0].object), top = box.max.y, foot = group.position.y, high = Math.max(top - Math.min(foot, Math.max(0, box.min.y)), Math.max(box.max.x - box.min.x, box.max.z - box.min.z), 0.4), made = [];
  const VIEWS = { whole: { far: 1.25, el: 5, up: 0.5 }, near: { far: 0.42, el: 6, up: 0.55 }, against: { far: 0.8, el: 4, up: 0.55, sun: [215, 30] }, bare: { far: 1.25, el: 3, up: 0.5, bare: true }, foot: { far: 0, el: 14, up: 0, near: 2.6 }, above: { far: 0.9, el: 55, up: 0.6 } };
  for (const name of o.at ? ['view'] : (o.view ?? 'whole').split(',')) {
    const v = VIEWS[name]; if (!v && !o.at) fail(`--view ${name}: ${Object.keys(VIEWS).join(', ')}, or a camera of your own with --at and --look`);
    if (o.at) { camera.position.set(...numbers(o.at, 3)); looked.set(...numbers(o.look ?? `0,${(top / 2).toFixed(2)},0`, 3)); } else { looked.set(0, v.near ? 0.5 : foot + v.up * (top - foot), 0); camera.position.copy(looked).addScaledVector(way(40, v.el), v.near ?? v.far * high); }
    if (!o.sun) shine(...(v?.sun ?? [95, 38])); camera.aspect = w / h; camera.updateProjectionMatrix(); camera.lookAt(looked); only(group, level); level.object.traverse((m) => { if (m.isMesh) m.visible = !(v?.bare && (m.isInstancedMesh || m.geometry.getAttribute('aThickness'))); }); scene.updateMatrixWorld(true);
    const file = out.endsWith('.png') ? (made.length ? out.replace(/\.png$/, `_${name}.png`) : out) : `${out}/${species}_${seed}_${name}${which === 'near' ? '' : `_${which}`}${o.phone ? '_phone' : ''}.png`; await shoot(w, h, file); made.push(resolve(file)); say(resolve(file));
  }
  if (o.json) console.log(JSON.stringify({ species, seed, level: which, pictures: made }));
} else if (o.command === 'levels') {
  const { group, distances } = await API.createFullTree({ ...common, renderer, scene }), box = new THREE.Box3().setFromObject(group.levels[0].object), C = box.getCenter(new THREE.Vector3()), R = box.getSize(new THREE.Vector3()).length() / 2, lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, rows = [];
  scene.background = null; renderer.setClearColor(0x000000, 0); group.autoUpdate = false; scene.add(group); const list = group.levels.filter((l) => !l.object.userData.hiddenInApp).sort((a, b) => a.distance - b.distance), name = (l) => l.object.userData.lodName ?? l.object.name;
  for (let i = 1; i < list.length; i++) for (const [from, az, el] of [['side', 95, 38], ['front', 40, 45], ['behind', 215, 30]]) {
    const d = list[i].distance, size = Math.max(48, Math.min(720, Math.round(((1.1 * R) / d / Math.tan(25 * RAD)) * 1080))); shine(az, el); looked.copy(C); camera.fov = (2 * Math.atan((1.1 * R) / d)) / RAD; camera.near = Math.max(0.05, d - 2.5 * R); camera.far = d + 4 * R; camera.aspect = 1; camera.updateProjectionMatrix(); camera.position.copy(C).addScaledVector(way(40, 5), d); camera.lookAt(C); scene.updateMatrixWorld(true);
    only(group, list[i - 1]); const a = await shoot(size, size); only(group, list[i]); const b = await shoot(size, size), r = { from: name(list[i - 1]), to: name(list[i]), distance: d, sun: from, light: +(lum(b.light) / lum(a.light)).toFixed(3), cover: +(b.cover / a.cover).toFixed(3), redOverGreen: +((b.light[0] / b.light[1]) / (a.light[0] / a.light[1])).toFixed(3) }; rows.push(r);
    say(`${r.from} to ${r.to} at ${d} m, sun ${from.padEnd(6)}  light ${r.light.toFixed(2)}  cover ${r.cover.toFixed(2)}  red over green ${r.redOverGreen.toFixed(2)}`);
  }
  if (o.json) console.log(JSON.stringify({ species, seed, distances, switches: rows }));
} else {
  const as = o.as ?? 'engine', name = o.name ?? `${S.name.replace(/[^\w]+/g, '_')}_seed${seed}`, { group, assets } = await API.createFullTree({ ...common, renderer, scene }); group.autoUpdate = false; scene.add(group); scene.updateMatrixWorld(true); let files;
  if (as === 'glb') { // (the app's own file: every level by its name, its pictures in it)
    const { exportGLB } = await import('../../src/core/export-glb.js'), { engineMaterials } = await import('../../src/core/engine-materials.js'); files = { [`${name}.glb`]: new Uint8Array(await exportGLB(group, { plainOf: engineMaterials(group) })) };
  }
  else { const make = { engine: API.exportEnginePack, web: API.exportWebPack }[as]; if (!make) fail(`--as ${as}: glb, engine${API.exportWebPack ? ' or web' : ''}`); files = (await make({ renderer, group, assets, name, scene })).files; }
  const folder = as === 'glb' ? out : `${out}/${name}`; for (const [path, data] of Object.entries(files)) { const f = `${folder}/${path}`; mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, data); }
  if (o.json) console.log(JSON.stringify({ species, seed, as, folder: resolve(folder), files: Object.fromEntries(Object.entries(files).map(([p, d]) => [p, d.length])) })); else { say(resolve(folder)); for (const [p, d] of Object.entries(files)) say(`  ${p}  ${(d.length / 1024).toFixed(0)} KB`); }
}
console.warn = warn; Deno.exit(Deno.exitCode ?? 0);
