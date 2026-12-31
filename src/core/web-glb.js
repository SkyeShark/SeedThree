// A plant as one small .glb for a web page: its levels and, where a phone needs one, a lighter near one, the far impostor, the wind. Written for
// the web pack (web-pack.js), read by api/plant.js.
//
// The file for other engines (export-glb.js) holds every leaf as triangles and its pictures as PNG. This one is plain glTF too,
// but as light as a browser can take it:
//   - leaves, twig cards and flowers stay what they are here, a few pieces and their places (EXT_mesh_gpu_instancing);
//   - merged meshes in numbers of 8 and 16 bits (KHR_mesh_quantization), and all lists packed (EXT_meshopt_compression: meshopt.js);
//   - pictures as WebP where there is an encoder (webp.js), and each picture and each list of numbers once, whoever uses it.
// The scene shows the finest level alone, so any viewer opens it as a plant. The other levels are nodes beside the scene, named
// _LOD1 ... and _phone0 ...; MSFT_lod names the full ladder's, and SEEDTHREE_plant, at the root of the file, tells all of it:
//
//   size      { height, spread } in metres, of the finest level
//   ladders   { full, phone }: each { levels: [{ node, from }], impostor: { from, coverGain, tone, roughness } }, `from` in metres. They share
//             nodes; phone is left out where it would be the same
//   impostor  the far impostor's numbers (export-glb.js impostorFields), the same for both ladders, and its pictures: albedo; heights, grey, their alpha 1
//             less the light that leaves let through; normals, half as fine, their two numbers as grey pictures, the first below the second
//   ground    y = 0 is the ground; the plant's foot stands a little below it
//
// Beside the attributes glTF knows, a mesh has one of its own, and so has a list of places:
//   _SWAY   (vertex)  first half of how far the wind carries it (wind.js, 1: a twig's tip), then
//           on wood     the share of the sky it sees; its radius in decimetres (1: more)
//           on blades   (a yucca's, an agave's) the share of the sky they see
//           on leaves   how far they flutter (m); their thickness (0.4 to 1)
//           on flowers  0; a number of their own; how open they lie to the sky
//   _LEAF   (place)  thickness (0: fruit in the leaves' picture), half of how far the wind carries it, half its flutter (wind.js flutterScale), 0; of a
//           flower its number, the same half, and how much farther its upper parts swing (blooms.js), 0
//   _JOIN, _DEAD, _COVER   (vertex, on wood) aJoin, aDead and aCover: the bough's bark on a limb, bare wood, the skirt of dead leaves (bark-layers.js)
// A material's extras say what glTF can't: engine-materials.js lists them, and here
//   leaf    (api/plant.js foliage)  center (the crown's dome is round it), many, card, sheet, vary, underside, edge, pair, solids, domed
//   petals  true on flowers; flesh: how much of a sun behind it comes through a mushroom's (leaf-light.js throughFlesh)
//   wood    { foot, layers, skirt, pictures }: how far the plant's own zero lies below the ground (m); what bark-layers.js draws over the one tile of
//           bark, a species' own numbers; under a skirt { greenTint, dryness } of its leaves; and the pictures that takes, by their names there

import { Box3, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { linearToSRGB, readTexturePixels, SRGB_TO_LINEAR } from './coverage-mips.js';
import { packAttributes, packTriangles } from './meshopt.js';
import { encodePNG } from './png.js';

const TYPES = new Map([[Int8Array, 5120], [Uint8Array, 5121], [Int16Array, 5122], [Uint16Array, 5123], [Uint32Array, 5125], [Float32Array, 5126]]);
const SHAPE = { 1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4' };
const round = (v, n = 5) => +v.toFixed(n), clamp1 = (v) => Math.min(1, Math.max(-1, v));
const STEP = 4096, FINE = 16384; // to a metre (or a tile of bark): a quarter of a millimetre; and what a petal takes
/** Floats as the filter EXPONENTIAL has them, a power of two (here always 1 / step) and how many of it: near ones differ in their last bytes alone. */
const asSteps = (array, step) => new Uint8Array(Int32Array.from(array, (v) => (-Math.log2(step) << 24) | (Math.round(v * step) & 0xffffff)).buffer);
/** Unit vectors (x, y, z and a byte that stays empty) as the filter OCTAHEDRAL has them: laid out on a square, in two bytes. */
const asOctants = (array) => {
  const out = new Int8Array(array.length);
  for (let i = 0; i < out.length; i += 4) { const [x, y, z] = array.subarray(i, i + 3), s = 1 / Math.max(1, Math.abs(x) + Math.abs(y) + Math.abs(z)), u = x * s, v = y * s, back = z < 0; out[i] = snorm8(back ? (1 - Math.abs(v)) * (x < 0 ? -1 : 1) : u); out[i + 1] = snorm8(back ? (1 - Math.abs(u)) * (y < 0 ? -1 : 1) : v); out[i + 2] = 127; }
  return new Uint8Array(out.buffer);
};
const snorm16 = (v) => Math.round(clamp1(v) * 32767), snorm8 = (v) => Math.round(clamp1(v) * 127), unorm8 = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255);

/**
 * How well each kind of picture is kept, 0 to 1 (a browser's WebP). Beyond these the files grow by half and more, and what stays wrong stays wrong: it is
 * the half as fine colour every such picture has. (Hence the far impostor's heights and normals go as grey ones: as colours they came back a twentieth off.)
 */
const KEPT = { baseColor: 0.84, normal: 0.82, roughness: 0.7, through: 0.76, albedo: 0.8, heights: 0.82, normals: 0.8 };
/** Bark has texels no smaller than this (m) in the file: finer than a pixel from half a metre away, and a thin shrub's would be a fifth of its file. */
const FINEST = 3e-4;

/**
 * @param {string} name  of the plant, for its nodes and materials
 * @param {(image: { data, width, height }, how: { quality: number }) => Promise<Uint8Array>} [encode]  a picture's file (WebP, PNG
 *        or JPEG), its rows from the top; PNG by default
 */
export function webGLB(name, encode = null) {
  const json = {
    asset: { version: '2.0', generator: 'SeedThree' }, scene: 0, scenes: [{ name, nodes: [] }], nodes: [], meshes: [], materials: [], textures: [], images: [],
    accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }, { byteLength: 0, extensions: { EXT_meshopt_compression: { fallback: true } } }], extensionsUsed: [], extensionsRequired: [],
    extensions: { SEEDTHREE_plant: { version: 1, name, ladders: {} } },
  };
  const plant = json.extensions.SEEDTHREE_plant, uses = (extension, required = false) => { for (const list of required ? [json.extensionsUsed, json.extensionsRequired] : [json.extensionsUsed]) if (!list.includes(extension)) list.push(extension); };
  uses('SEEDTHREE_plant');

  // ---- numbers
  const parts = [], held = new Map(); let size = 0;
  const store = (bytes) => { const at = size; parts.push(bytes); size += bytes.length; const gap = -size & 3; if (gap) { parts.push(new Uint8Array(gap)); size += gap; } return at; };
  /** A list of `n` numbers an item as an accessor; the same list again is the same accessor. */
  const accessor = (array, n, { normalized = false, bounds = null, index = false, metres = 0, directions = false } = {}) => { // (`metres`: floats that need no finer steps than so many to one; `directions`: unit vectors in three bytes)
    if (metres) array = array.map((v) => Math.round(v * metres) / metres);
    let padded = array, step = n; const unit = array.BYTES_PER_ELEMENT;
    if (!index) while ((step * unit) % 4) step++; // (each item of a vertex attribute begins at a multiple of four bytes)
    if (step !== n) { padded = new array.constructor((array.length / n) * step); for (let i = 0, k = 0; i < array.length; i += n, k += step) for (let c = 0; c < n; c++) padded[k + c] = array[i + c]; }
    const bytes = new Uint8Array(padded.buffer, padded.byteOffset, padded.byteLength); let hash = 0x811c9dc5; for (let i = 0; i < bytes.length; i++) hash = Math.imul(hash ^ bytes[i], 0x01000193);
    const key = `${hash}|${bytes.length}|${n}|${unit}|${normalized}|${array.constructor.name}|${index}`, same = held.get(key)?.find((o) => o.bytes.every((v, i) => v === bytes[i]));
    if (same) return same.id;
    const count = array.length / n, each = step * unit, packed = index ? packTriangles(array) : packAttributes(metres ? asSteps(array, metres) : directions ? asOctants(padded) : bytes, count, each), how = { byteLength: bytes.length, ...(!index && { byteStride: each }), target: index ? 34963 : 34962 };
    if (packed.length < bytes.length) { // (the second buffer is not there: it says where the lists would lie unpacked)
      const all = json.buffers[1]; json.bufferViews.push({ buffer: 1, byteOffset: all.byteLength, ...how, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: store(packed), byteLength: packed.length, byteStride: each, count, mode: index ? 'TRIANGLES' : 'ATTRIBUTES', ...(metres ? { filter: 'EXPONENTIAL' } : directions && { filter: 'OCTAHEDRAL' }) } } });
      all.byteLength += (bytes.length + 3) & ~3; uses('EXT_meshopt_compression', true);
    } else json.bufferViews.push({ buffer: 0, byteOffset: store(bytes), ...how });
    const id = json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: TYPES.get(array.constructor), count, type: SHAPE[n], ...(normalized && { normalized }), ...bounds }) - 1;
    if (!held.has(key)) held.set(key, []); held.get(key).push({ bytes, id });
    return id;
  };

  // ---- pictures: told of now, written at the end, one after the other
  const pictures = new Map();
  const picture = (p, kind) => {
    const key = p.texture ? `${p.texture.uuid}|${kind}` : p;
    if (!pictures.has(key)) {
      const { wrapS = 1000, wrapT = 1000 } = p.texture ?? {}, clamped = wrapS === 1001 || wrapT === 1001; // (three's ClampToEdgeWrapping)
      if (clamped) json.samplers ??= [{ wrapS: 33071, wrapT: 33071 }];
      pictures.set(key, { index: json.textures.push(clamped ? { sampler: 0 } : {}) - 1, kind, pixels: p.pixels, flipY: p.texture?.flipY ?? p.flipY });
    }
    return pictures.get(key).index;
  };

  // ---- materials (engineMaterials' plain copies)
  const materials = new Map();
  const material = (plain, source, sink) => {
    if (materials.has(plain)) return materials.get(plain);
    const { pictures: own, through } = plain.userData, drawn = source.userData.drawn ?? {}, is = (map) => map && { texture: map, pixels: () => readTexturePixels(map) };
    const from = own ?? { baseColor: is(plain.map), normal: is(plain.normalMap), roughness: is(plain.roughnessMap) }; // (fruit out of a file of its own, as it is)
    const def = { name: plain.name, pbrMetallicRoughness: { baseColorFactor: [...plain.color.toArray().map((v) => round(v)), 1], metallicFactor: 0, roughnessFactor: round(plain.roughness, 3) } }, extras = { ...plain.userData };
    if (source.side !== 0 || through) def.doubleSided = true; // (three's FrontSide)
    if (plain.alphaTest > 0) Object.assign(def, { alphaMode: 'MASK', alphaCutoff: round(plain.alphaTest, 4) });
    if (from.baseColor) def.pbrMetallicRoughness.baseColorTexture = { index: picture(from.baseColor, 'baseColor') };
    if (from.roughness) def.pbrMetallicRoughness.metallicRoughnessTexture = { index: picture(from.roughness, 'roughness') };
    if (from.normal) def.normalTexture = { index: picture(from.normal, 'normal') };
    if (through) {
      const part = Math.min(1, Math.max(0.25, ...through.color));
      def.extensions = { KHR_materials_diffuse_transmission: { diffuseTransmissionFactor: round(part), diffuseTransmissionColorFactor: through.color.map((c) => round((c * through.factor) / part)), ...(own?.through && { diffuseTransmissionColorTexture: { index: picture(own.through, 'through') } }) } };
      uses('KHR_materials_diffuse_transmission');
      if (drawn.center) {
        const { x, y, z } = drawn.center.value; // (the app's light takes it as a place in the world, where the plant stands `sink` lower: so it is one of the pack's own, as it is)
        extras.leaf = { center: [round(x), round(y), round(z)], ...(drawn.many && { many: true }), ...(drawn.card && { card: true }), ...(drawn.sheet && { sheet: true }), ...(drawn.vary && { vary: drawn.vary }), ...(drawn.underside && { underside: drawn.underside }), ...(drawn.edge && { edge: drawn.edge }), ...(drawn.pair && { pair: true }), ...(drawn.solids && { solids: true }), ...(drawn.domed && { domed: true }) };
      }
    } else if (drawn.petals) { extras.petals = true; if (drawn.flesh) extras.flesh = drawn.flesh; }
    else if (/_bark|bare_wood/.test(plain.name)) {
      const { barkLayers: layers, deadMaps, skirt } = source.userData, maps = Object.entries(skirt?.maps ?? (layers && deadMaps) ?? {}).filter(([, map]) => map);
      const relief = (map) => ({ ...is(map), pixels: () => { const p = readTexturePixels(map); return { ...p, data: p.data.map((v, i) => (i % 4 === 1 ? 255 - v : v)) }; } }); // (glTF's green points up the picture: engine-materials.js)
      const kind = (key) => (/Normal$/.test(key) ? 'normal' : /Roughness$/.test(key) ? 'roughness' : 'baseColor'), moss = (map) => ({ ...is(map), pixels: () => halved(readTexturePixels(map), 'baseColor', true) }); // (half as fine, its height kept)
      extras.wood = {
        foot: round(sink), ...(layers && { layers }), ...(skirt && { skirt: { greenTint: skirt.dials.greenTint?.value.toArray().map((v) => round(v)) ?? [1, 1, 1], dryness: skirt.dials.dryness?.value ?? 0 } }),
        ...(maps.length && { pictures: Object.fromEntries(maps.map(([key, map]) => [key, { index: picture(kind(key) === 'normal' ? relief(map) : key === 'moss' ? moss(map) : is(map), kind(key)) }])) }),
      };
    }
    if (Object.keys(extras).length) def.extras = extras;
    const same = json.materials.findIndex((m) => JSON.stringify(m) === JSON.stringify(def)); // (the bark of the other ladder)
    materials.set(plain, same < 0 ? json.materials.push(def) - 1 : same);
    return materials.get(plain);
  };

  // ---- meshes
  const node = (def) => json.nodes.push(def) - 1;
  const mesh = (attributes, indices, materialIndex, label) => json.meshes.push({ name: label, primitives: [{ attributes, indices, material: materialIndex }] }) - 1;
  const whole = new Box3(), each = new Box3(); // the finest level's
  const written = new Map(), tiles = new Map(); // level -> its node; material of wood or skin -> how many metres of it one tile of its picture covers
  let ground = 0;
  const indexOf = (list, vertices) => accessor(vertices < 65535 ? Uint16Array.from(list) : Uint32Array.from(list), 1, { index: true });

  /** A pile of equal pieces: the piece, and where each stands. */
  const pile = (im, toTree, materialIndex, drawn, label) => {
    const { position, normal, uv, aThickness, aWindVec } = im.geometry.attributes, n = position.count, N = new Float32Array(n * 3);
    // Crossed cards take the light by one face for both, the way the piece looks (leaf-cards.js): so their planes never disagree.
    let apart = 1; for (let i = 1; i < n; i++) apart = Math.min(apart, normal.getX(0) * normal.getX(i) + normal.getY(0) * normal.getY(i) + normal.getZ(0) * normal.getZ(i));
    const crossed = apart < 0.3 && im.name !== 'fruit' && !!drawn.center && !drawn.domed; for (let i = 0; i < n; i++) N.set(crossed ? [0, 0, 1] : [normal.getX(i), normal.getY(i), normal.getZ(i)], i * 3);
    const P = listOf(position, 3), attributes = { POSITION: accessor(P, 3, { bounds: boundsOf(P) }), NORMAL: accessor(N, 3) }; if (uv) attributes.TEXCOORD_0 = accessor(listOf(uv, 2), 2);
    const swayAt = (i, s) => (aWindVec ? Math.hypot(aWindVec.getX(i) * s.x, aWindVec.getY(i) * s.y, aWindVec.getZ(i) * s.z) : 0);
    const extensions = standing(P, im.count, (i, m) => { im.getMatrixAt(i, m); m.premultiply(toTree); }, (i, s) => [aThickness ? aThickness.getX(i) : 1, swayAt(i, s) / 2, (drawn.flutter ?? 0) / 2, 0]);
    return node({ name: label, mesh: mesh(attributes, indexOf(im.geometry.index?.array ?? Array.from({ length: n }, (_, i) => i), n), materialIndex, label), extensions });
  };
  const listOf = (a, size, steps = 0) => Float32Array.from({ length: a.count * size }, (_, i) => { const v = a.getComponent(Math.floor(i / size), i % size); return steps ? Math.round(v * steps) / steps : v; });
  const boundsOf = (P) => { const min = [Infinity, Infinity, Infinity], max = min.map((v) => -v); P.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); }); return { min, max }; };

  /** Where `count` equal pieces (their corners: P) stand: `matrixAt(i, m)` in the plant's own space, and `own(i, size)`, the four numbers of _LEAF. */
  const standing = (P, count, matrixAt, own) => {
    const T = new Float32Array(count * 3), Q = new Int16Array(count * 4), S = new Float32Array(count * 3), L = new Uint8Array(count * 4), m = new Matrix4(), t = new Vector3(), q = new Quaternion(), s = new Vector3(), box = new Box3().setFromArray(P);
    for (let i = 0; i < count; i++) {
      matrixAt(i, m); m.decompose(t, q, s); whole.union(each.copy(box).applyMatrix4(m));
      t.toArray(T, i * 3); s.toArray(S, i * 3); Q.set([q.x, q.y, q.z, q.w].map(snorm16), i * 4); L.set(own(i, s).map(unorm8), i * 4);
    }
    uses('EXT_mesh_gpu_instancing');
    return { EXT_mesh_gpu_instancing: { attributes: { TRANSLATION: accessor(T, 3, { metres: STEP }), ROTATION: accessor(Q, 4, { normalized: true }), SCALE: accessor(S, 3, { metres: STEP }), _LEAF: accessor(L, 4, { normalized: true }) } } };
  };

  /** Flowers and fruit, which are a few kinds of pieces over and over (blooms.js): each kind once, and where it stands. */
  const pieces = (list, toTree, materialIndex, label) => {
    const kinds = new Map(); for (const p of list) { if (!kinds.has(p.geometry)) kinds.set(p.geometry, []); kinds.get(p.geometry).push(p); }
    return [...kinds].map(([g, stand], k) => {
      const { position, normal, uv, aShade } = g.attributes, n = position.count, P = listOf(position, 3, FINE), W = new Uint8Array(n * 4); for (let i = 0; i < n; i++) W[i * 4 + 3] = unorm8(Math.round(15 * (aShade ? aShade.getX(i) : 1)) / 15);
      const attributes = { POSITION: accessor(P, 3, { metres: FINE, bounds: boundsOf(P) }), NORMAL: accessor(Int8Array.from(listOf(normal, 3), snorm8), 3, { normalized: true, directions: true }), _SWAY: accessor(W, 4, { normalized: true }) }; if (uv) attributes.TEXCOORD_0 = accessor(listOf(uv, 2), 2, { metres: STEP });
      uses('KHR_mesh_quantization', true);
      return node({ name: `${label}_${k}`, mesh: mesh(attributes, indexOf(g.index?.array ?? Array.from({ length: n }, (_, i) => i), n), materialIndex, `${label}_${k}`), extensions: standing(P, stand.length, (i, m) => m.multiplyMatrices(toTree, stand[i].matrix), (i) => [stand[i].rnd * 0.999, stand[i].wind / 2, stand[i].climb, 0]) });
    });
  };

  /**
   * How far the wind carries the vertices of `geometry`, and how much sky they see: [far, sky] each. A layer cut out of `source` (cork, bare wood) has it
   * from there. (Every vertex swings by its own place in the plant, not by its stem's middle or its flower's foot, as in the app: a hand's breadth beside.)
   */
  const swayOf = (geometry, source) => {
    const read = ({ attributes: { aWind, aWindVec } }) => (aWind ? (i) => [aWind.getX(i), aWind.itemSize > 1 ? aWind.getY(i) : 1] : aWindVec ? (i) => [Math.hypot(aWindVec.getX(i), aWindVec.getY(i), aWindVec.getZ(i)), 0] : null);
    const own = read(geometry); if (own || geometry === source) return own ?? (() => [0, 1]);
    const from = read(source); if (!from) return () => [0, 1];
    const cells = new Map(), P = source.attributes.position, G = geometry.attributes.position, key = (a, i, x = 0, y = 0, z = 0) => `${Math.round(a.getX(i) * 100) + x},${Math.round(a.getY(i) * 100) + y},${Math.round(a.getZ(i) * 100) + z}`;
    for (let i = 0; i < P.count; i++) cells.set(key(P, i), i);
    return (i) => { for (const x of [0, 1, -1]) for (const y of [0, 1, -1]) for (const z of [0, 1, -1]) { const k = cells.get(key(G, i, x, y, z)); if (k !== undefined) return from(k); } return [0, 1]; };
  };

  /** A mesh whose vertices stand in the plant's own space, in whole numbers over the box they fill. */
  const merged = (geometry, source, toTree, materialIndex, leaf, label) => { // (`leaf`: of leaves, what their material says of them)
    const { position, normal, uv, color, aThickness, aBloom, aStemCenter, aJoin, aDead, aCover, aLeaf, aBlade } = geometry.attributes, all = geometry.index?.array ?? Array.from({ length: position.count }, (_, i) => i), end = Math.min(all.length, geometry.drawRange.start + geometry.drawRange.count);
    const at = new Map(), used = [], list = new Uint32Array(Math.max(0, end - geometry.drawRange.start));
    for (let i = 0; i < list.length; i++) { const v = all[geometry.drawRange.start + i]; let k = at.get(v); if (k === undefined) { at.set(v, k = used.length); used.push(v); } list[i] = k; }
    const n = used.length; if (!n) return null;
    const p = new Vector3(), core = new Vector3(), places = new Float32Array(n * 3), lo = new Vector3(Infinity, Infinity, Infinity), hi = lo.clone().negate();
    used.forEach((v, i) => { p.fromBufferAttribute(position, v).applyMatrix4(toTree).toArray(places, i * 3); lo.min(p); hi.max(p); }); whole.expandByPoint(lo).expandByPoint(hi);
    const mid = lo.clone().add(hi).multiplyScalar(0.5), wide = Math.max(32767 / 8192, hi.x - mid.x, hi.y - mid.y, hi.z - mid.z); // (in steps of an eighth of a millimetre, or as fine as 16 bits go)
    const P = new Int16Array(n * 3), N = new Int8Array(n * 3), W = new Uint8Array(n * 4), sway = swayOf(geometry, source), min = [32767, 32767, 32767], max = min.map((v) => -v);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) { const v = P[i * 3 + c] = snorm16((places[i * 3 + c] - mid.getComponent(c)) / wide); min[c] = Math.min(min[c], v); max[c] = Math.max(max[c], v); }
      p.fromBufferAttribute(normal, used[i]).transformDirection(toTree); N.set([p.x, p.y, p.z].map(snorm8), i * 3);
      const [far, seen] = sway(used[i]), sky = aLeaf ? aLeaf.getY(used[i]) * 0.6 + 0.4 : aBlade ? aBlade.getX(used[i]) * 0.65 + 0.35 : seen, thick = aThickness?.getX(used[i]) ?? 1, kept = aBloom?.getX(used[i]), stout = aStemCenter ? p.fromBufferAttribute(position, used[i]).distanceTo(core.fromBufferAttribute(aStemCenter, used[i])) * 10 : 1;
      W.set((leaf ? [far / 2, Math.max(0, places[i * 3 + 1] - ground) * Math.min(1, 2.5 * far) * thick * (leaf.flutter ?? 0), thick, 1] : aBloom ? [far / 2, sky, kept % 1, Math.floor(kept) / 15] : [far / 2, sky, stout, 1]).map(unorm8), i * 4); // (a flower's number: blooms.js)
    }
    const attributes = { POSITION: accessor(P, 3, { normalized: true, bounds: { min, max } }), NORMAL: accessor(N, 3, { normalized: true, directions: true }), _SWAY: accessor(W, 4, { normalized: true }) };
    if (uv) {
      const U = new Float32Array(n * 2); used.forEach((v, i) => { U[i * 2] = uv.getX(v); U[i * 2 + 1] = uv.getY(v); });
      attributes.TEXCOORD_0 = accessor(U, 2, { metres: STEP });
    }
    const triple = (a, keep = null) => { const out = new Float32Array(n * 3); used.forEach((v, i) => { if (!keep || keep[i]) for (let c = 0; c < 3; c++) out[i * 3 + c] = a.getComponent(v, c); }); return out; };
    if (aJoin && !leaf) { // (its place in the bough's bark counts wherever a triangle shows some of it)
      const near = new Uint8Array(n); let any = false;
      for (let i = 0; i < list.length; i += 3) if ([0, 1, 2].some((k) => aJoin.getZ(used[list[i + k]]) !== 0)) { any = true; for (let k = 0; k < 3; k++) near[list[i + k]] = 1; }
      if (any) attributes._JOIN = accessor(triple(aJoin, near), 3, { metres: STEP });
    }
    if (aDead && !leaf) attributes._DEAD = accessor(Uint8Array.from(triple(aDead), unorm8), 3, { normalized: true });
    if (aCover && !leaf) attributes._COVER = accessor(triple(aCover), 3, { metres: STEP });
    if (color && !aBloom) { const C = new Uint8Array(n * 4).fill(255); used.forEach((v, i) => { for (let c = 0; c < color.itemSize; c++) C[i * 4 + c] = unorm8([color.getX(v), color.getY(v), color.getZ(v), color.itemSize > 3 ? color.getW(v) : 1][c]); }); attributes.COLOR_0 = accessor(C, 4, { normalized: true }); }
    uses('KHR_mesh_quantization', true);
    if (uv && !leaf && !aBloom) { // (how wide a tile of its picture lies on it: on nine tenths of it no wider than this)
      const corner = (i) => [0, 1, 2].map((c) => places[list[i] * 3 + c]), at2 = (i) => [uv.getX(used[list[i]]), uv.getY(used[list[i]])], each = []; let all = 0, some = 0;
      for (let i = 0; i < list.length; i += 3) {
        const [a, b, c] = [i, i + 1, i + 2].map(corner), [u, v, w] = [i, i + 1, i + 2].map(at2), e = b.map((x, k) => x - a[k]), f = c.map((x, k) => x - a[k]);
        const real = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]), flat = Math.abs((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])); all += real; each.push([flat ? Math.sqrt(real / flat) : Infinity, real]);
      }
      const [tile] = each.sort((a, b) => a[0] - b[0]).find(([, real]) => (some += real) >= all * 0.9) ?? [Infinity]; tiles.set(materialIndex, Math.max(tiles.get(materialIndex) ?? 0, tile));
    }
    return node({ name: label, mesh: mesh(attributes, indexOf(list, n), materialIndex, label), translation: mid.toArray().map((v) => round(v, 6)), scale: [wide, wide, wide].map((v) => round(v, 6)) });
  };

  /**
   * One ladder: its levels, nearest first, and the impostor's numbers against the last of them.
   * @param {string} key  'full' | 'phone'
   * @param {object} o
   * @param {{ object: Object3D, from: number }[]} o.levels  a plant's levels and from how many metres each is shown
   * @param {number} o.sink  how far the plant's foot stands below the ground (m)
   * @param {(material, plant: string, mesh: string) => Material} o.plainOf  engineMaterials(), of this ladder (its cards' tone and cover are read now)
   * @param {object} o.impostor  { from, coverGain, tone, roughness }: from how many metres it is shown, and what sets it beside the last level
   */
  const ladder = (key, { levels, sink, plainOf, impostor }) => {
    ground = -sink; // (the plant's own zero, from which its leaves' flutter grows)
    const label = name.replace(/\s+/g, '_'), nodes = levels.map(({ object }, i) => {
      if (written.has(object)) return written.get(object);
      if (!i) whole.makeEmpty();
      const title = key === 'full' ? `${label}_LOD${i}` : `${label}_${key}${i}`, children = [];
      object.updateWorldMatrix(true, true);
      const toRoot = new Matrix4().copy((object.parent ?? object).matrixWorld).invert().premultiply(new Matrix4().makeTranslation(0, -sink, 0));
      object.traverse((o) => {
        if (!o.isMesh || !o.visible || (o.isInstancedMesh && !o.count)) return;
        const layers = (!o.material.userData.barkLayers && o.userData.exportLayers?.()) || [o], toTree = toRoot.clone().multiply(o.matrixWorld); // (bark with its layers needs no bare wood cut out of it)
        for (const layer of layers) {
          const plain = plainOf(layer.material, label, o.name), id = material(plain, layer.material, sink), drawn = layer.material.userData.drawn ?? {}, called = `${title}_${children.length}`;
          const made = layer.isInstancedMesh ? pile(layer, toTree, id, drawn, called) : drawn.petals && o.userData.pieces ? pieces(o.userData.pieces, toTree, id, called) : merged(layer.geometry, o.geometry, toTree, id, drawn.center ? drawn : null, called);
          if (made !== null) children.push(...[made].flat());
        }
      });
      if (!i && key === 'full') plant.size = { height: round(whole.max.y, 2), spread: round(Math.max(whole.max.x - whole.min.x, whole.max.z - whole.min.z), 2) };
      written.set(object, node({ name: title, children }));
      return written.get(object);
    });
    plant.ladders[key] = { levels: nodes.map((id, i) => ({ node: id, from: round(levels[i].from, 2) })), impostor };
    if (key !== 'full') return;
    json.scenes[0].nodes = [nodes[0]];
    if (nodes.length > 1) { json.nodes[nodes[0]].extensions = { MSFT_lod: { ids: nodes.slice(1) } }; uses('MSFT_lod'); }
  };

  /** The far impostor: its numbers (export-glb.js impostorFields) and its two pictures, { data, width, height } with their rows from the bottom. */
  const impostor = ({ distances, coverGain, tone, ...fields }, { albedo, normalDepth }, sink) => {
    const [x, y, z] = fields.center, { data: nd, width, height } = normalDepth, cover = (i) => albedo.data[i + 3] + 1e-3;
    // The heights, grey, and in the alpha how much light a texel's leaves let through. That differs from one to the next, and kept to the letter it weighs four times as much as the
    // heights: so every four by four texels of leaf have their mean. (Under 8 of 255 it says how much of a texel is wood, and stays. All of it turned round, 255 for no light: it is
    // little everywhere, and under a low alpha some browsers round away the heights.)
    const heights = () => {
      const data = new Uint8Array(nd.length);
      for (let y = 0; y < height; y += 4) for (let x = 0; x < width; x += 4) {
        const leaves = []; let sum = 0, many = 0;
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const k = ((y + j) * width + x + i) * 4; data[k] = data[k + 1] = data[k + 2] = nd[k + 2]; data[k + 3] = 255 - nd[k + 3]; if (nd[k + 3] >= 8) { leaves.push(k); sum += nd[k + 3] * cover(k); many += cover(k); } }
        for (const k of leaves) data[k + 3] = 255 - Math.round(sum / many);
      }
      return { data, width, height };
    };
    // The normals, half as fine: their two numbers as grey pictures, the first below the second. Of four texels those count that are of the kind, wood or leaf, that covers more.
    const normals = () => {
      const w = width / 2, h = height / 2, data = new Uint8Array(w * h * 8).fill(255);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const four = [0, 4, width * 4, width * 4 + 4].map((d) => (y * width + x) * 8 + d), much = (list) => list.reduce((s, i) => s + cover(i), 0), wood = four.filter((i) => nd[i + 3] < 8), leaf = four.filter((i) => nd[i + 3] >= 8), own = much(wood) > much(leaf) ? wood : leaf;
        for (const c of [0, 1]) data.fill(Math.round(own.reduce((s, i) => s + nd[i + c] * cover(i), 0) / much(own)), ((c * h + y) * w + x) * 4, ((c * h + y) * w + x) * 4 + 3);
      }
      return { data, width: w, height: h * 2 };
    };
    const as = (pixels, kind) => ({ index: picture({ pixels, flipY: true }, kind) });
    plant.impostor = { ...fields, center: [x, round(y - sink), z], albedoTexture: as(() => albedo, 'albedo'), heightTexture: as(heights, 'heights'), normalTexture: as(normals, 'normals') };
  };

  /** The file. `onProgress`: 0 to 1. */
  const bytes = async (onProgress) => {
    let done = 0; const wide = new Map(); // picture -> the metres its width covers
    json.materials.forEach((m, i) => { for (const slot of [m.pbrMetallicRoughness.baseColorTexture, m.pbrMetallicRoughness.metallicRoughnessTexture, m.normalTexture]) if (slot) wide.set(slot.index, Math.max(wide.get(slot.index) ?? 0, (!m.alphaMode && tiles.get(i)) || Infinity)); });
    for (const { index, kind, pixels, flipY } of pictures.values()) {
      let picture = upright(pixels(), flipY); while (picture.width > 256 && wide.get(index) / picture.width < FINEST) picture = halved(picture, kind);
      const { data, width, height } = picture, file = (await encode?.({ data, width, height }, { quality: KEPT[kind] })) ?? await encodePNG({ data, width, height }), webp = file[8] === 0x57, mimeType = webp ? 'image/webp' : file[0] === 0xff ? 'image/jpeg' : 'image/png';
      const source = json.images.push({ mimeType, bufferView: json.bufferViews.push({ buffer: 0, byteOffset: store(file), byteLength: file.length }) - 1, name: kind }) - 1;
      if (webp) { json.textures[index].extensions = { EXT_texture_webp: { source } }; uses('EXT_texture_webp', true); } else json.textures[index].source = source;
      onProgress?.(++done / pictures.size);
    }
    for (const key of ['materials', 'textures', 'images', 'extensionsRequired']) if (!json[key].length) delete json[key];
    if (!json.buffers[1].byteLength) json.buffers.pop();
    json.buffers[0].byteLength = size;
    const text = new TextEncoder().encode(JSON.stringify(json)), room = (text.length + 3) & ~3, out = new Uint8Array(28 + room + size), view = new DataView(out.buffer);
    [0x46546c67, 2, out.length, room, 0x4e4f534a].forEach((v, i) => view.setUint32(i * 4, v, true));
    out.fill(32, 20, 20 + room); out.set(text, 20); view.setUint32(20 + room, size, true); view.setUint32(24 + room, 0x004e4942, true);
    let at = 28 + room; for (const part of parts) { out.set(part, at); at += part.length; }
    return out;
  };
  return { ladder, impostor, bytes, json };
}

/** A picture half as wide and high, opaque unless its alpha is to be kept: colours by their light, a relief's directions as directions. */
function halved({ data, width, height }, kind, alpha = false) {
  const w = width >> 1, h = height >> 1, out = new Uint8Array(w * h * 4).fill(255), light = kind === 'baseColor';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const at = (y * 2 * width + x * 2) * 4, sum = [0, 1, 2].map((c) => [at, at + 4, at + width * 4, at + width * 4 + 4].reduce((s, i) => s + (light ? SRGB_TO_LINEAR[data[i + c]] : data[i + c]), 0) / 4), long = kind === 'normal' ? 127.5 / Math.max(1, Math.hypot(...sum.map((v) => v - 127.5))) : 0;
    out.set(light ? sum.map(linearToSRGB) : long ? sum.map((v) => Math.round(127.5 + (v - 127.5) * long)) : sum.map(Math.round), (y * w + x) * 4);
    if (alpha) out[(y * w + x) * 4 + 3] = Math.max(1, Math.round((data[at + 3] + data[at + 7] + data[at + width * 4 + 3] + data[at + width * 4 + 7]) / 4));
  }
  return { data: out, width: w, height: h };
}

/** RGBA pixels with their rows from the top. */
function upright({ data, width, height }, flipY) {
  if (!flipY) return { data, width, height };
  const out = new Uint8Array(data.length), row = width * 4;
  for (let y = 0; y < height; y++) out.set(data.subarray(y * row, (y + 1) * row), (height - 1 - y) * row);
  return { data: out, width, height };
}
