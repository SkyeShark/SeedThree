// A plant's materials said in plain glTF, for the engine pack (engine-pack.js).
//
// GLTFExporter writes a material's own fields, and here those are not all of it: the leaves'
// tint and the twig cards' cut live in shader nodes, a card's normal map holds directions of
// the world its picture was taken in.
// It also draws every picture through a 2D canvas, which blackens what lies under a leaf's
// transparent rim (png.js), so that any engine's mipmaps give far leaves dark edges. The
// materials made here have it all worked into their pictures, for an engine that knows
// nothing but base colour, normal map, roughness and alpha cut.
//
// What a glTF material can't say stays in the app: the layers that break up a bark's tile
// (bark-layers.js), the wind, the crown's own dome shading (its normals are exported
// bent instead, export-glb.js).

import { DoubleSide, FrontSide, MeshStandardMaterial } from 'three/webgpu';
import { buildCoverageMips, heldLevels, linearToSRGB, readTexturePixels, SRGB_TO_LINEAR } from './coverage-mips.js';
import { toneKnotsOf, TONE_KNOTS } from './impostor.js';

const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const round = (v) => +v.toFixed(4);
const opaque = (data) => { for (let i = 3; i < data.length; i += 4) data[i] = 255; return data; };

/**
 * Pixels of a leaf atlas's pictures with the leaves' own values where no leaf is, so that mipmaps mix nothing else in: the
 * colour by its own alpha, its companions (relief, roughness, the light through the leaf; some half as large) by the colour's. The bakes'
 * pictures are filled already (`baked`), and an opaque one has nothing to fill. `chain`: the colour's mipmaps (coverage-mips.js).
 */
const filledPixels = (map, chain, baked) => (texture) => {
  const image = readTexturePixels(texture), level = chain && !baked ? chain.levels.findIndex((l) => l.width === image.width && l.height === image.height) : -1;
  if (level < 0) return { ...image, data: new Uint8Array(image.data) };
  if (texture === map) return { ...image, data: chain.levels[0].data.slice() };
  return { ...image, data: buildCoverageMips(image, { weights: chain.alpha.slice(level), preserveCoverage: false }).levels[0].data };
};

/** Which columns of its sheet a material's leaves wear in this plant (foliage.apart: a leaf's seasons side by side). */
function wornColumns(root, material, { n }) {
  const worn = new Set();
  root?.traverse((o) => { if (!o.isMesh || o.material !== material) return; const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) worn.add(Math.min(n - 1, Math.max(0, Math.floor(uv.getX(i) * n)))); });
  return [...worn].sort((a, b) => a - b);
}
/** The same sheet with the columns that nobody wears filled by those that are worn: engines make smaller copies of a picture for the distance, and in those a leaf of June took the colour of the October beside it. */
function onlyWorn(image, { n, top }, worn, flipped) {
  if (!worn.length || worn.length === n) return image;
  const { data, width: w, height: h } = image, wide = Math.floor(w / n), high = Math.min(h, Math.round(top * h)), from = flipped ? h - high : 0;
  for (let c = 0, k = 0; c < n; c++) if (!worn.includes(c)) { const s = worn[k++ % worn.length]; for (let y = from; y < from + high; y++) { const at = (y * w + s * wide) * 4; data.copyWithin((y * w + c * wide) * 4, at, at + wide * 4); } }
  return image;
}

/** Base colour, the leaves' tint in it (leaf-cards.js). */
function colorPicture(m, { data, width, height }) {
  const cut = (m.alphaTest || m.userData.drawnAlphaTest || m.userData.coverageCut) > 0, tint = m.userData.drawn?.tint; // (what is drawn by its share has no alpha test)
  if (tint) {
    const { base: k, toward: { value: t }, amount: { value: a } } = tint, light = Math.max(0.08, luminance(t.r, t.g, t.b));
    for (let i = 0; i < data.length; i += 4) {
      const r = SRGB_TO_LINEAR[data[i]] * k.r, g = SRGB_TO_LINEAR[data[i + 1]] * k.g, b = SRGB_TO_LINEAR[data[i + 2]] * k.b, l = luminance(r, g, b) / light;
      data[i] = linearToSRGB(r + (Math.min(1, t.r * l) - r) * a);
      data[i + 1] = linearToSRGB(g + (Math.min(1, t.g * l) - g) * a);
      data[i + 2] = linearToSRGB(b + (Math.min(1, t.b * l) - b) * a);
    }
  }
  return { data: cut ? data : opaque(data), width, height };
}

/** Normal map in glTF's sense: green toward v = 0. The app's pictures run the other way, v and green upward. */
function normalPicture(m, { data, width, height }) {
  // A twig card's picture holds its leaves' normals as directions of the world its camera stood in, before the twig (+z) or
  // at its side (+x), and the app adds them, less their mean, at 0.45 to the crown's normal (branch-cards.js).
  const card = m.userData.drawnAlphaTest != null, side = !!m.userData.sideView;
  const [mx, my, mz] = m.userData.normalMean ?? [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    let x = data[i] / 127.5 - 1, y = data[i + 1] / 127.5 - 1, z = data[i + 2] / 127.5 - 1;
    if (card) {
      const a = x - mx, b = y - my, c = z - mz;
      x = 0.45 * (side ? -c : a); y = 0.45 * b; z = 1 + 0.45 * (side ? a : c);
    }
    const l = 127.5 / Math.max(1e-6, Math.hypot(x, y, z));
    data[i] = Math.round(127.5 + x * l); data[i + 1] = Math.round(127.5 - y * l); data[i + 2] = Math.round(127.5 + z * l); data[i + 3] = 255;
  }
  return { data, width, height };
}

/**
 * How a leaf picture is cut far away, in the glTF extras of its material. Under one cut plain mipmaps close dense cards up
 * with distance and empty sparse ones. The app has the cure in its own mipmaps (coverage-mips.js); as numbers it is
 *   alphaCutoffs  the cut for each mip level, 0 first, that leaves as much leaf as the first does up close; deeper levels
 *                 than these hold too few texels for it and are not to be read
 *   alphaShadow   the share of that cut above which a texel casts a shadow; left out, 1
 *   alphaHaze     only on crowns of thread-thin twigs: from this mip `level` on (all of it one level later) each pixel cuts
 *                 at its own random share, `low` to `high`, of that cut, and the card is as thin as its mean alpha
 * Beside them `tone` on twig cards (cardTone), and `shadowFloor` where leaves let light pass: a received shadow never
 * darkens them below it. And on leaves of every kind
 *   lightThrough  { color, ambient, distortion, power, scale } of the light through leaves unlike a broad leaf's (spines, a
 *                 Joshua tree's blades), in the impostor's terms (export-glb.js impostorFields, translucency), x its picture
 *   sheet         on a date palm's fronds and a willow's curtains: their leaflets are lit as many, by the crown's round, near by as far
 *                 off, never each by its own lean
 *   byShare       on needles and spines: from where two texels fall into a pixel they are drawn by the share of it they cover,
 *                 the picture's alpha x this number, instead of a cut (by-share.js)
 */
function farCut({ scales, coverage, cutoff }, { haze, shadowCut }, cover) {
  const share = (v) => round(v / cutoff);
  return {
    alphaCutoffs: scales.slice(0, heldLevels(coverage)).map((s) => round(Math.min(0.98, cutoff / cover / s))),
    ...(shadowCut && { alphaShadow: share(shadowCut * cover) }),
    ...(haze && { alphaHaze: { level: haze.level, low: share(haze.range[0]), high: share(haze.range[1]) } }),
  };
}

/** A picture whose columns differ in colour (an atlas of living and dead leaves): `of` gives the factors at u, null for none. */
function across(picture, of) {
  if (!of) return picture;
  const { data, width } = picture;
  for (let x = 0; x < width; x++) { const k = of((x + 0.5) / width); if (k) for (let i = x * 4; i < data.length; i += width * 4) for (let c = 0; c < 3; c++) data[i + c] = Math.round(data[i + c] * k[c]); }
  return picture;
}

// The tone of a card that pictures a whole twig (branch-cards.js cardToneNode), measured against the leaves it stands for: its
// mean over all directions, for the material's own colours, and what is left of it, the extra `tone`, in the form of the
// impostor's (export-glb.js impostorFields).
function cardTone(tone) {
  const values = toneKnotsOf(tone);
  const mean = TONE_KNOTS.slice(1).reduce((s, k, i) => s + ((k - TONE_KNOTS[i]) * (values[i] + values[i + 1])) / 4, 0);
  return { mean, tone: { cosines: TONE_KNOTS, values: values.map((v) => round(v / mean)) } };
}

/**
 * The materials of one export: (material, plant, mesh name) -> its plain copy, named <plant>_bark, _leaves, _twigs (cards
 * that picture whole twigs), _spines or _fruit, numbered from the second on. The pictures hang on the copy as
 * userData.pictures, { baseColor, normal, roughness, through }, each { texture (its sampler), pixels() }, and a leaf's
 * light as userData.through, { factor, color }: export-glb.js PicturesExtension writes both. `root`: the plant, to see which of a sheet's seasons it wears.
 */
export function engineMaterials(root = null) {
  const made = new Map(), named = {}, pictures = new Map(), chains = new Map();
  const picture = (texture, pixels, key = '') => {
    if (!texture) return null;
    const id = texture.uuid + key;
    if (!pictures.has(id)) pictures.set(id, { texture, pixels });
    return pictures.get(id);
  };
  const chainOf = (map, cutoff) => {
    if (!chains.has(map)) chains.set(map, buildCoverageMips(readTexturePixels(map), { cutoff, srgb: true }));
    return chains.get(map);
  };
  const hide = (o, key, value) => Object.defineProperty(o, key, { value }); // not enumerable: no glTF extra
  return function plain(m, plant, mesh = '') {
    if (Array.isArray(m)) return m.map((one) => plain(one, plant, mesh));
    if (made.has(m)) return made.get(m);
    const light = m.userData.gltfDiffuseTransmission, drawn = m.userData.drawn ?? {};
    const cut = m.userData.drawnAlphaTest ?? m.userData.coverageCut ?? m.alphaTest, cover = m.userData.cardCover?.value ?? 1; // (a card's own alphaTest is its shadow's)
    const { mean, tone } = m.userData.cardTone ? cardTone(m.userData.cardTone) : { mean: 1 };
    const kind = m.userData.drawnAlphaTest != null ? 'twigs' : /spine/.test(mesh) ? 'spines' : light ? 'leaves' : /fruit|bloom|bunch/.test(mesh) ? 'fruit' : 'bark';
    const count = (named[kind] = (named[kind] ?? 0) + 1);
    const map = m.map, rough = m.roughnessMap;
    const out = new MeshStandardMaterial({
      name: m.name || `${plant}_${kind}${count > 1 ? `_${count}` : ''}`,
      side: m.userData.exportSingleSided ? FrontSide : m.side ?? DoubleSide,
      alphaTest: cut > 0 ? Math.min(0.98, cut / cover) : 0,
      roughness: m.roughness, metalness: 0, vertexColors: !!m.vertexColors,
    });
    if (!drawn.tint) out.color.copy(m.color);
    out.color.multiplyScalar(mean);
    if (map && !map.flipY && !map.isDataTexture) Object.assign(out, { map, normalMap: m.normalMap, roughnessMap: rough }); // out of a glTF, right as they are (fruit)
    else if (map) {
      const chain = out.alphaTest ? chainOf(map, cut) : null;
      const filled = filledPixels(map, chain, kind === 'twigs'), worn = drawn.columns ? wornColumns(root, m, drawn.columns) : null, pixels = (t) => (worn ? onlyWorn(filled(t), drawn.columns, worn, t.flipY) : filled(t)), plainPicture = (t) => { const p = pixels(t); return { ...p, data: opaque(p.data) }; };
      hide(out.userData, 'pictures', {
        baseColor: picture(map, () => colorPicture(m, pixels(map))),
        normal: picture(m.normalMap, () => normalPicture(m, pixels(m.normalMap)), 'normal'),
        roughness: picture(rough, () => plainPicture(rough)),
        through: picture(light?.map, () => across(plainPicture(light.map), light.across)),
      });
      if (chain) Object.assign(out.userData, farCut(chain, drawn, cover));
      if (tone) out.userData.tone = tone;
      if (drawn.shadowFloor != null) out.userData.shadowFloor = drawn.shadowFloor;
      if (drawn.sheet) out.userData.sheet = true;
    }
    if (light?.light) out.userData.lightThrough = light.light;
    const share = m.userData.byShare; // (by-share.js; the number: what the picture's share is multiplied by)
    if (share) out.userData.byShare = round(typeof share === 'number' ? share : cover * (1 + 0.6 * ((m.userData.needleDepth ?? 1) - 1)));
    if (light) hide(out.userData, 'through', { factor: light.factor ?? 1, color: (light.color ?? [1, 1, 1]).map((v) => round(v * mean)) });
    if (m.userData.seedthreeImpostor) hide(out.userData, 'seedthreeImpostor', m.userData.seedthreeImpostor);
    made.set(m, out);
    return out;
  };
}
