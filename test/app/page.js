// A page that is not there: as much of a browser as the app asks for (elements, a 2D canvas, pictures, a graphics device that takes notes and draws nothing), so that src/main.js runs from
// its first line in Node, down to every shader three.js writes for it. For test/app-starts.test.js.
import { registerHooks } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)).replaceAll('\\', '/'), nothing = () => {};

/** A graphics device that only takes notes: `pipelines` holds what it was asked to build. What is read back from it is black. */
function noteTaker() {
  const pipelines = [], texture = (d = {}) => { const [w, h, n] = Array.isArray(d.size) ? d.size : [d.size?.width, d.size?.height, d.size?.depthOrArrayLayers]; return { width: w ?? 4, height: h ?? 4, depthOrArrayLayers: n ?? 1, mipLevelCount: d.mipLevelCount ?? 1, sampleCount: d.sampleCount ?? 1, format: d.format, usage: d.usage, dimension: d.dimension ?? '2d', createView: () => ({}), destroy: nothing }; }, pass = () => new Proxy({}, { get: () => nothing });
  const build = (d) => { pipelines.push(d); return { getBindGroupLayout: () => ({}) }; }, limits = { maxVertexBuffers: 8, maxVertexAttributes: 16, maxBindGroups: 4, maxUniformBufferBindingSize: 65536, maxStorageBufferBindingSize: 2 ** 27, maxTextureDimension2D: 8192, maxTextureArrayLayers: 256, maxColorAttachments: 8, minUniformBufferOffsetAlignment: 256, minStorageBufferOffsetAlignment: 256, maxSampledTexturesPerShaderStage: 48, maxSamplersPerShaderStage: 16, maxStorageBuffersPerShaderStage: 8, maxUniformBuffersPerShaderStage: 12 }, features = new Set(['float32-filterable', 'depth-clip-control', 'indirect-first-instance', 'rg11b10ufloat-renderable']);
  const device = {
    features, limits, lost: new Promise(nothing), destroy: nothing, addEventListener: nothing, removeEventListener: nothing, pushErrorScope: nothing, popErrorScope: async () => null,
    createBuffer: (d) => { const bytes = new ArrayBuffer(Math.max(4, d.size)); return { size: d.size, usage: d.usage, mapState: 'unmapped', getMappedRange: () => bytes, mapAsync: async () => {}, unmap: nothing, destroy: nothing }; }, createTexture: texture, createSampler: () => ({}), createBindGroupLayout: (d) => d, createPipelineLayout: (d) => d, createBindGroup: (d) => d, createQuerySet: () => ({ destroy: nothing }),
    createShaderModule: (d) => ({ code: d.code, getCompilationInfo: async () => ({ messages: [] }) }), createRenderPipeline: build, createRenderPipelineAsync: async (d) => build(d), createComputePipeline: () => ({}), createComputePipelineAsync: async () => ({}), createRenderBundleEncoder: pass,
    createCommandEncoder: () => new Proxy({}, { get: (_, k) => (k === 'beginRenderPass' || k === 'beginComputePass' ? pass : k === 'finish' ? () => ({}) : nothing) }), queue: { submit: nothing, writeBuffer: nothing, writeTexture: nothing, copyExternalImageToTexture: nothing, onSubmittedWorkDone: async () => {} },
  };
  return { pipelines, texture, limits, gpu: { requestAdapter: async () => ({ features, limits, info: {}, requestDevice: async (o) => { for (const [k, v] of Object.entries(o?.requiredLimits ?? {})) if (v > limits[k]) throw new Error(`this device has no ${v} ${k}, only ${limits[k]}`); return device; } }), getPreferredCanvasFormat: () => 'bgra8unorm' } };
}

class Pixels { constructor(data, width, height) { Object.assign(this, { data, width, height, naturalWidth: width, naturalHeight: height, complete: true }); } close() {} addEventListener() {} removeEventListener() {} }
/** RGBA of a picture at another size: the nearest pixel (nobody looks at it). */
const fitted = (p, w, h) => { if (p.width === w && p.height === h) return p.data; const out = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (Math.floor((y * p.height) / h) * p.width + Math.floor((x * p.width) / w)) * 4; for (let e = 0; e < 4; e++) out[(y * w + x) * 4 + e] = p.data[i + e]; } return out; };
class Paint {
  constructor(canvas) { this.canvas = canvas; }
  get data() { const n = this.canvas.width * this.canvas.height * 4; return this.own?.length === n ? this.own : (this.own = new Uint8ClampedArray(n)); }
  createRadialGradient() { return { addColorStop: nothing }; } createLinearGradient() { return { addColorStop: nothing }; } fillRect() { this.data.fill(200); } clearRect() { this.data.fill(0); }
  drawImage(img, ...a) { const p = img.data ? img : new Pixels(img.getContext('2d').data, img.width, img.height), { width: w, height: h } = this.canvas; this.data.set(fitted(p, w, h)); }
  getImageData(x, y, w, h) { return { data: fitted({ data: this.data, width: this.canvas.width, height: this.canvas.height }, w, h).slice(), width: w, height: h }; } putImageData(img) { this.data.set(img.data.subarray(0, this.data.length)); } createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; }
}
const many = (C, names) => { for (const k of names) C.prototype[k] = nothing; };
many(Paint, ['save', 'restore', 'translate', 'scale', 'rotate', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'fill', 'stroke']);

const notes = noteTaker();
class Element {
  constructor(tag = 'div') {
    const names = new Set(), found = new Map(), style = {}; Object.assign(this, { tagName: tag.toUpperCase(), children: [], dataset: {}, width: 300, height: 150, textContent: '', value: '', clientWidth: 960, clientHeight: 600, offsetWidth: 960, offsetHeight: 600 });
    this.style = new Proxy(style, { get: (t, k) => ({ setProperty: (a, b) => { t[a] = b; }, removeProperty: (a) => { delete t[a]; }, getPropertyValue: (a) => t[a] ?? '' }[k] ?? t[k] ?? '') });
    this.classList = { add: (...n) => n.forEach((x) => names.add(x)), remove: (...n) => n.forEach((x) => names.delete(x)), toggle: (n, on = !names.has(n)) => { names[on ? 'add' : 'delete'](n); return on; }, contains: (n) => names.has(n) };
    this.querySelector = (q) => { if (!found.has(q)) found.set(q, new Element()); return found.get(q); };
  }
  getContext(kind) { return kind === '2d' ? (this.paint ??= new Paint(this)) : kind === 'webgpu' ? { configure: nothing, unconfigure: nothing, getCurrentTexture: () => notes.texture({ size: [this.width, this.height], format: 'bgra8unorm' }) } : null; }
  appendChild(c) { this.children.push(c); if (c instanceof Element) c.parentElement = c.parentNode = this; return c; } append(...c) { c.forEach((x) => this.appendChild(x)); } prepend(...c) { this.append(...c); } insertBefore(c) { return this.appendChild(c); } replaceChildren(...c) { this.children = []; this.append(...c); } removeChild(c) { this.children = this.children.filter((x) => x !== c); return c; } remove() { this.parentNode?.removeChild(this); }
  querySelectorAll() { return []; } closest() { return null; } contains() { return false; } getRootNode() { return document; } get ownerDocument() { return document; } getBoundingClientRect() { return { left: 0, top: 0, right: 960, bottom: 600, x: 0, y: 0, width: 960, height: 600 }; } setAttribute(k, v) { this[k] = v; } getAttribute(k) { return this[k] ?? null; }
  get options() { return this.children; } get firstChild() { return this.children[0] ?? null; }
}
many(Element, ['addEventListener', 'removeEventListener', 'dispatchEvent', 'removeAttribute', 'insertAdjacentHTML', 'replaceWith', 'focus', 'blur', 'click', 'setPointerCapture', 'releasePointerCapture']);

/** Sets the page up; `species`: what the app begins with, `pictures`: how many the graphics device lets a shader read. Returns the app's own handles once it is ready. */
export async function startApp({ species, pictures = 48 } = {}) {
  notes.limits.maxSampledTexturesPerShaderStage = pictures;
  const byId = new Map(), put = (k, value) => Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
  put('window', globalThis); put('self', globalThis); put('innerWidth', 960); put('innerHeight', 600); put('devicePixelRatio', 1); put('matchMedia', () => ({ matches: false, addEventListener: nothing })); put('location', { pathname: '/', search: '', hash: '', href: 'http://page/' });
  put('document', { body: new Element('body'), head: new Element('head'), documentElement: new Element('html'), visibilityState: 'visible', createElement: (t) => new Element(t), createElementNS: (_, t) => new Element(t), getElementById: (i) => { if (!byId.has(i)) byId.set(i, new Element()); return byId.get(i); }, querySelector: () => null, querySelectorAll: () => [], addEventListener: nothing, removeEventListener: nothing });
  put('OffscreenCanvas', class extends Element { constructor(w, h) { super('canvas'); this.width = w; this.height = h; } }); put('HTMLImageElement', Pixels); put('HTMLCanvasElement', class {}); put('HTMLVideoElement', class {}); put('VideoFrame', class {}); put('ImageBitmap', Pixels); put('ImageData', class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } });
  put('Worker', class { constructor() { throw new Error('no worker on this page'); } }); put('addEventListener', nothing); put('removeEventListener', nothing); put('requestAnimationFrame', (f) => setTimeout(() => f(performance.now()), 0)); put('cancelAnimationFrame', clearTimeout);
  const decode = async (bytes) => { const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return new Pixels(new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), info.width, info.height); }, file = (url) => readFileSync(fileURLToPath(url)), fetched = globalThis.fetch;
  put('createImageBitmap', async (b) => (b instanceof Pixels ? b : decode(Buffer.from(await b.arrayBuffer())))); put('fetch', async (u, ...o) => (String(u).startsWith('file:') ? new Response(file(String(u))) : fetched(u, ...o)));
  Object.defineProperty(navigator, 'gpu', { configurable: true, value: notes.gpu });
  for (const [k, names] of [['GPUShaderStage', ['VERTEX', 'FRAGMENT', 'COMPUTE']], ['GPUBufferUsage', ['MAP_READ', 'MAP_WRITE', 'COPY_SRC', 'COPY_DST', 'INDEX', 'VERTEX', 'UNIFORM', 'STORAGE', 'INDIRECT', 'QUERY_RESOLVE']], ['GPUTextureUsage', ['COPY_SRC', 'COPY_DST', 'TEXTURE_BINDING', 'STORAGE_BINDING', 'RENDER_ATTACHMENT']], ['GPUMapMode', ['READ', 'WRITE']], ['GPUColorWrite', ['RED', 'GREEN', 'BLUE', 'ALPHA']]]) put(k, Object.fromEntries(names.map((n, i) => [n, 1 << i]))); GPUColorWrite.ALL = 15;
  // Vite's words in the sources, and the sound left out
  put('__glob', (patterns) => { const out = {}; for (const p of [patterns].flat()) { const [, dir, ends] = /^(\/assets\/[\w/]+)\/\*\.\{?([\w,]+)\}?$/.exec(p) ?? []; if (dir && existsSync(ROOT + dir)) for (const f of readdirSync(ROOT + dir)) if (ends.split(',').some((e) => f.endsWith(`.${e}`))) out[`${dir}/${f}`] = new URL(`file:///${ROOT}${dir.slice(1)}/${f}`).href; } return out; }); put('__startWith', species);
  registerHooks({ load(url, context, next) {
    if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' };
    const r = next(url, context); if (!/\/src\/.*\.js$/.test(url)) return r; let c = String(r.source).replaceAll('import.meta.glob(', 'globalThis.__glob(');
    if (url.endsWith('/audio/ambience.js')) c = 'export const mountAmbience = () => new Proxy({}, { get: (_, k) => (k === "then" ? undefined : () => {}) });';
    if (url.endsWith('/species/index.js')) c = c.replace(/export const DEFAULT_SPECIES = ('\w+');/, 'export const DEFAULT_SPECIES = globalThis.__startWith ?? $1;');
    if (url.endsWith('/src/main.js')) c = c.replace('Object.assign(window, { THREE,', `Object.assign(window, { __app: {
      busy: () => rebuilding || baking || needsRebuild, hud: () => hud.textContent, light: () => ({ sun: sunLight, sky: skyLight, haze: [hazeColor.value, hazeDensity.value, hazeStart.value] }), ground: () => currentSampler,
      change: (key, seed) => { state.speciesKey = key; state.controls = controlsFromSpecies(SPECIES[key]); if (seed) state.controls.seed = seed; return heavyRebuild('', () => buildBiome(SPECIES[key])); },
    }, THREE,`);
    return { ...r, source: c };
  } });
  const THREE = await import('three/webgpu'), R = Object.getPrototypeOf(THREE.WebGPURenderer.prototype);
  THREE.ImageLoader.prototype.load = function (url, done, _, wrong) { decode(file(this.manager.resolveURL((this.path ?? '') + url))).then(done, wrong); return {}; };
  let draw = null; R.setAnimationLoop = async (f) => { draw = f; }; // (its loop is run by hand)
  const errors = [], tell = console.error; console.error = (...a) => { if (!/bake-worker/.test(String(a[0]))) errors.push(a.map((x) => x?.stack ?? String(x)).join(' ')); }; process.on('unhandledRejection', (e) => errors.push(e?.stack ?? String(e)));
  await import('../../src/main.js'); const loading = document.getElementById('loading'), pause = (ms) => new Promise((d) => setTimeout(d, ms)), settled = async () => { for (let still = 0; still < 3; ) { draw?.(); await pause(150); still = window.__app?.busy() ? 0 : still + 1; } };
  for (let i = 0; !(window.getTree?.() && loading.querySelector('.msg').textContent === 'Ready' && !window.__app.busy()); i++) { if (document.getElementById('err').textContent || i > 2400) { console.error = tell; throw new Error(`the app does not start: ${document.getElementById('err').textContent || loading.querySelector('.msg').textContent}\n${errors.join('\n')}`); } await pause(50); }
  await settled(); return { errors, pipelines: notes.pipelines, asksFor: () => notes.pipelines.map((d) => { const code = d.fragment?.module.code ?? '', count = (r) => (code.match(r) ?? []).length; return { samplers: count(/var \w+ : sampler(_comparison)?;/g), pictures: count(/var \w+ : texture_\w+(<\w+>)?;/g), buffers: d.vertex.buffers?.length ?? 0 }; }), settled, tree: () => window.getTree(), hud: () => window.__app.hud(), options: window.optState, state: window.state, draw: () => draw(), camera: window.camera, controls: window.controls, scene: window.scene, light: () => window.__app.light(), ground: () => window.__app.ground(), change: async (key, seed) => { await window.__app.change(key, seed); await settled(); }, rebuild: async () => { window.rebuild(); await pause(200); await settled(); for (let i = 0; i < 200 && !window.getTree().levels.some((l) => l.object.userData.isBillboard); i++) await pause(100); await settled(); } }; // (the far picture follows a moment later)
}
