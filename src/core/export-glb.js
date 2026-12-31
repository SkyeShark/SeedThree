// Export a tree Group as a binary .glb download.
//
// Instanced foliage is BAKED to real merged geometry on export: per LOD level
// exactly one `<name>_leaves` mesh (multi-material groups for card variants)
// and one `<name>_branches` mesh. DCC imports stay clean — no dependence on
// EXT_mesh_gpu_instancing, whose Blender import scatters instanced cards.

import { Box3, Vector3, Group, Mesh, Matrix4, Texture, BufferAttribute, FrontSide } from 'three/webgpu';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { impostorOf, toneKnotsOf, TONE_KNOTS } from './impostor.js';
import { encodePNG } from './png.js';
import { crownGlow, LEAF_LIGHT } from './leaf-light.js';

// GLTFExporter plugin: writes KHR_materials_diffuse_transmission (the glTF leaf/
// paper translucency extension) from material.userData.gltfDiffuseTransmission,
// since r184's exporter doesn't emit this extension natively.
//
// By the extension's rules the factor is the part of a surface's diffuse light that goes through it, taken from what it throws back. So a leaf that lets a tenth
// through is not written as factor 1 and a dark colour (it would throw nothing back, and be black from the front wherever those rules are kept) but as a small
// factor and a bright colour: a quarter, or as much as its brightest colour needs. The product, which our own loaders read, is the same.
const splitThrough = ({ factor = 1, color }) => {
  if (!color || factor < 1) return { factor, color };
  const part = Math.min(1, Math.max(0.25, ...color)); return { factor: part, color: color.map((c) => +(c / part).toFixed(4)) };
};
class DiffuseTransmissionExtension {
  constructor(writer) { this.writer = writer; this.name = 'KHR_materials_diffuse_transmission'; }
  async writeMaterialAsync(material, materialDef) {
    const dt = material.userData && material.userData.gltfDiffuseTransmission;
    if (!dt) return;
    const { factor, color } = splitThrough(dt), ext = { diffuseTransmissionFactor: factor };
    if (color) ext.diffuseTransmissionColorFactor = color;
    if (dt.map) ext.diffuseTransmissionColorTexture = { index: await this.writer.processTextureAsync(dt.map) };
    materialDef.extensions = materialDef.extensions || {};
    materialDef.extensions[this.name] = ext;
    this.writer.extensionsUsed[this.name] = true;
  }
}

/**
 * What an engine draws an impostor with, besides its two atlases: the fields of the SEEDTHREE_impostor extension and of
 * the engine pack's <name>_impostor.json (engine-pack.js). docs/engine-export.md says how each enters the picture;
 * api/impostor-loader.js reads them for three.js.
 *
 *   version        2. Files without it (1) hold the atlases upside down (view (i, j) in row j from the TOP, its picture
 *                  standing on its head), and their normals and heights are rounded away wherever the translucency is
 *                  low: they went through a 2D canvas (png.js).
 *   layout, grid, frameSize   'hemi-octahedral': grid x grid views of frameSize x frameSize texels, view (i, j) in
 *                  column i from the left and row j from the bottom of the atlas, upright; impostor-layout.js is the
 *                  reference for the direction each was taken from and its right and up.
 *   maxMip         the deepest mip level to read (two texels a view); deeper ones would mix views
 *   center, radius the sphere every view frames, in the node's space (metres, y up): a view spans 2 x radius each way
 *   distances      metres from the viewer from which each _LODn node shows, in the order of their numbers; the last is the
 *                  impostor's. There are as many as the app shows: mostly four, three where it leaves one out (exportedLevels).
 *   coverGain      a factor on the coverage at the switch, so that the impostor is as dense as the level it takes over from:
 *                  over 1 the part-covered texels thicken, under 1 clumps of texels drop out; it eases to 1, LOD0's density,
 *                  by 1.25 x that distance
 *   roughness, farRoughness   at mip level 0 (a texel holds about one leaf) and from level 3 on (a texel averages many
 *                  leaves' normals, and the lobe takes back the spread the filter took out), linear in their squares
 *   transmission   linear RGB: the light through a leaf is this x the atlas' translucency (normal/depth A)
 *   translucency   { ambient, distortion, power, scale } of the light through the leaves: (pow(saturate(dot(V, -normalize(L +
 *                  N * distortion))), power) * scale + ambient) * light, V to the viewer, L to the light
 *   crownGlow      linear RGB: with 0.43 of the leaf's own colour added, what the sunlit leaves throw on the others from every side,
 *                  as a share of the sun's light before any shadow, on leaves only; and where it is given, the leaves' mirror light (specular) is taken times
 *                  1 - acos(dot(V, L)) / pi, the share of them that turn the same side to the viewer and the sun
 *   tone           { cosines, values }: a piecewise-linear factor on all of its light (albedo, translucency and specular)
 *                  over dot(V, L), both from the plant's centre. One surface a pixel shades itself less than layers of leaves
 *                  do; measured against the level before it. (The app's own tone leaves the specular out and is lower for it.)
 *   limbs          only on plants of few, clear limbs: true, or 'bare' where they carry no leaves. One step along a ray walks past a limb a few texels wide, so there
 *                  the ray is followed through the heights to the limb it meets, and the three views vote
 *   opacity        how opaque the crown is from the side, 0 to 1: past the shadow map its own ball shades its far side
 *   shadowFloor    only on see-through crowns: a received shadow never darkens below this
 */
export function impostorFields(h, distances) {
  const u = h.uniforms, round = (v, n = 5) => +v.toFixed(n), hue = u.uTransmitHue.value;
  return {
    version: 2,
    layout: 'hemi-octahedral', grid: h.grid, frameSize: h.frameSize, maxMip: Math.log2(h.frameSize) - 1,
    center: h.center.map((v) => round(v)), radius: round(h.radius), distances,
    coverGain: round(u.uCoverGain.value),
    roughness: round(u.uLeafRoughness.value), farRoughness: round(u.uRoughness.value),
    transmission: [hue.r, hue.g, hue.b].map((v) => round(v)),
    translucency: (({ ambient, distortion, power, scale }) => ({ ambient, distortion, power, scale }))(h.options.light ?? LEAF_LIGHT),
    ...(!h.options.light && { crownGlow: crownGlow(h.options.transmit ?? undefined).map((v) => round(v)) }),
    tone: { cosines: TONE_KNOTS, values: (h.toneCalibration?.whole ?? toneKnotsOf(u)).map((v) => round(v)) },
    ...(h.options.limbs && { limbs: h.options.limbs }),
    opacity: round(h.opacity),
    ...(h.options.selfShadowFloor != null && { shadowFloor: h.options.selfShadowFloor }),
  };
}

const ATLASES = new WeakMap();
/**
 * An impostor's two atlases as PNG files, level 0, the right way up; written once, however many files carry them.
 *   albedo       RGB base colour (sRGB), A coverage: the share of the texel the plant fills. The empty texels hold the
 *                colour of the leaves around them, for the mipmaps.
 *   normalDepth  RG the shading normal in the plant's own frame, a hemi-octahedral pair about +y (impostor-layout.js
 *                hemiOctEncode, 0..1); B the surface's height above the view's plane through the sphere's centre, over
 *                [-radius, radius]; A how much light the leaf lets through (1 of 255 on bark, never 0: some importers
 *                repaint the colour under an alpha of 0).
 * @returns {Promise<{albedo: Uint8Array, normalDepth: Uint8Array}>}
 */
export function atlasPNGs(h) {
  if (!ATLASES.has(h)) {
    const { image: a } = h.textures.albedo, { image: n } = h.textures.nd, data = n.data.slice();
    for (let i = 3; i < data.length; i += 4) data[i] = Math.max(1, data[i]);
    ATLASES.set(h, Promise.all([encodePNG(a, { flipY: true }), encodePNG({ ...n, data }, { flipY: true })])
      .then(([albedo, normalDepth]) => ({ albedo, normalDepth })));
  }
  return ATLASES.get(h);
}

/**
 * The levels of a plant that are exported, near to far: those the app shows, [{ object, name, at }], `name` numbered from _LOD0, `at` the metres from which it shows. (A phone's plant may go without its full
 * level, a weeping willow without its sheets: lod-distances.js.)
 */
export function exportedLevels(lod) {
  return lod.levels.filter((l) => !l.object.userData?.hiddenInApp).sort((a, b) => a.distance - b.distance)
    .map((l, i) => ({ object: l.object, name: l.object.name.replace(/_LOD\d+$/, '') + `_LOD${i}`, at: l.distance }));
}
/** The metres from which each of them shows (impostorFields, distances). */
export const switchDistances = (lod) => exportedLevels(lod).map((l) => l.at);

// A PNG file into the .glb as it is (the exporter's own textures pass through a 2D canvas: png.js); `texture` gives the
// sampler. Returns the texture's index.
async function writePNG(writer, png, texture) {
  const { json } = writer;
  const bufferView = await writer.processBufferViewImage(new Blob([png], { type: 'image/png' }));
  const source = (json.images ??= []).push({ mimeType: 'image/png', bufferView }) - 1;
  return (json.textures ??= []).push({ source, sampler: writer.processSampler(texture) }) - 1;
}

// GLTFExporter plugin: the pictures of the engine pack's materials (engine-materials.js), each once.
class PicturesExtension {
  constructor(writer) { this.writer = writer; this.name = 'pictures'; this.written = new Map(); }
  async writeMaterialAsync(material, materialDef) {
    const { pictures, through } = material.userData ?? {};
    if (!pictures) return;
    const { baseColor, normal, roughness, through: shine } = pictures, pbr = materialDef.pbrMetallicRoughness;
    const put = (p) => {
      if (!this.written.has(p)) this.written.set(p, encodePNG(p.pixels(), { flipY: p.texture.flipY }).then((png) => writePNG(this.writer, png, p.texture)));
      return this.written.get(p).then((index) => ({ index }));
    };
    if (baseColor) pbr.baseColorTexture = await put(baseColor);
    if (roughness) pbr.metallicRoughnessTexture = await put(roughness);
    if (normal) materialDef.normalTexture = await put(normal);
    if (!through) return;
    (materialDef.extensions ??= {}).KHR_materials_diffuse_transmission = {
      diffuseTransmissionFactor: splitThrough(through).factor, diffuseTransmissionColorFactor: splitThrough(through).color,
      ...(shine && { diffuseTransmissionColorTexture: await put(shine) }),
    };
    this.writer.extensionsUsed.KHR_materials_diffuse_transmission = true;
  }
}

// GLTFExporter plugin: SEEDTHREE_impostor, the far LOD's whole multi-view impostor on the material of its front fallback
// card, for programs that draw one (the cards themselves are plain glTF for every other): impostorFields, and the two
// atlases as albedoTexture and normalDepthTexture (atlasPNGs).
class ImpostorAtlasExtension {
  constructor(writer, lod) { this.writer = writer; this.lod = lod; this.name = 'SEEDTHREE_impostor'; }
  async writeMaterialAsync(material, materialDef) {
    const h = material.userData?.seedthreeImpostor;
    if (!h) return;
    const { albedo, normalDepth } = await atlasPNGs(h);
    materialDef.extensions = materialDef.extensions || {};
    materialDef.extensions[this.name] = {
      ...impostorFields(h, switchDistances(this.lod)),
      albedoTexture: { index: await writePNG(this.writer, albedo, h.textures.albedo) },
      normalDepthTexture: { index: await writePNG(this.writer, normalDepth, h.textures.nd) },
    };
    this.writer.extensionsUsed[this.name] = true;
  }
}

// GLTFExporter plugin: SEEDTHREE_snow, on the nodes of meshes that tell a host where snow comes to rest on them (snow.js):
//   seats   an accessor of points (VEC3, in the node's space); left out where the plant's other meshes hold all of it
//   soft    true on leaves
class SnowExtension {
  constructor(writer) { this.writer = writer; this.name = 'SEEDTHREE_snow'; this.written = []; }
  writeNode(object, nodeDef) {
    const { snow } = object;
    if (!snow) return;
    const { seats, soft } = snow;
    let own = seats.length ? this.written.find((w) => w.seats.length === seats.length && w.seats.every((v, i) => v === seats[i])) : null; // (every level of a plant has the same)
    if (seats.length && !own) this.written.push(own = { seats, index: this.writer.processAccessor(new BufferAttribute(seats, 3)) });
    (nodeDef.extensions ??= {})[this.name] = { ...(own && { seats: own.index }), ...(soft && { soft: true }) };
    this.writer.extensionsUsed[this.name] = true;
  }
}

// GLTFExporter plugin: MSFT_lod — the de-facto glTF LOD extension (Babylon.js,
// Windows MR, Unreal's glTF importer). glTF core has NO LOD concept, so we ship
// both conventions: `_LODn` node names (Unity-style pipelines key on these) and
// this extension, which wires those sibling nodes into a machine-readable chain
// with screen-coverage switch hints derived from the live LOD distances.
class MSFTLodExtension {
  constructor(writer, lodSource) { this.writer = writer; this.name = 'MSFT_lod'; this.lodSource = lodSource; }
  afterParse() {
    const json = this.writer.json;
    if (!json.nodes) return;
    const groups = new Map(); // base name → [{ i: node index, n: LOD rank }]
    json.nodes.forEach((node, i) => {
      const m = /^(.*)_LOD(\d+)$/.exec(node.name || '');
      if (!m) return;
      const list = groups.get(m[1]) ?? [];
      list.push({ i, n: +m[2] });
      groups.set(m[1], list);
    });
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      list.sort((a, b) => a.n - b.n);
      const base = json.nodes[list[0].i]; // extension lives on the LOD0 node
      base.extensions = base.extensions || {};
      base.extensions[this.name] = { ids: list.slice(1).map((e) => e.i) };
      const cov = this.coverages(list.length);
      if (cov) {
        base.extras = base.extras || {};
        base.extras.MSFT_screencoverage = cov; // per spec: ids.length + 1 entries
      }
      this.writer.extensionsUsed[this.name] = true;
    }
  }
  coverages(levelCount) {
    const src = this.lodSource;
    if (!src || !src.isLOD || src.levels.length < levelCount) return null;
    const height = new Box3().setFromObject(src).getSize(new Vector3()).y;
    if (!height) return null;
    // Screen coverage ≈ (projected height fraction)² at each switch distance,
    // for a 50°-vertical-fov reference camera; final entry = cull threshold.
    const covAt = (d) => Math.min(1, ((height / (2 * d * Math.tan(25 * Math.PI / 180))) ** 2));
    return [...switchDistances(src).slice(1, levelCount).map(covAt), 0.001];
  }
}

// One instance of an InstancedMesh's geometry, transformed, stripped to the
// attributes glTF cares about (custom per-instance attrs don't survive baking).
// `bend` > 0 bends vertex normals toward the canopy sphere around `center` —
// the exported counterpart of the live TSL dome shading (which, being a shader
// node, cannot serialize to glTF). Keeps engine imports shading like the app.
function expandInstances(im, bend = 0, center = null) {
  const geos = [];
  const m = new Matrix4();
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, m);
    const g = im.geometry.clone();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    g.applyMatrix4(m);
    if (bend > 0 && center) bendNormals(g, bend, center);
    geos.push(g);
  }
  return geos;
}

function bendNormals(g, bend, center) {
  const p = new Vector3(), n = new Vector3();
  const pos = g.attributes.position, nrm = g.attributes.normal;
  for (let v = 0; v < pos.count; v++) {
    // Up-biased dome (matches the live shader): never point down, or the
    // lower canopy samples dark ground ambient and goes black in engines.
    p.set(pos.getX(v), pos.getY(v), pos.getZ(v)).sub(center).normalize();
    p.y += 0.45;
    p.normalize();
    n.set(nrm.getX(v), nrm.getY(v), nrm.getZ(v)).lerp(p, bend).normalize();
    nrm.setXYZ(v, n.x, n.y, n.z);
  }
}

// GLTFExporter merges metalnessMap + roughnessMap by drawing both images into a
// 2D canvas, which takes images but not a DataTexture's raw pixels — and the
// bakes are DataTextures (they upload explicit mip chains: coverage-mips.js).
// Hand the exporter a canvas copy of such a map's level 0 (same rows, flipY
// false, so it is written exactly like the bake's other maps); every other
// property reads through to the live material, which stays untouched.
function exportMaterial(material, cache, disposables) {
  if (Array.isArray(material)) return material.map((m) => exportMaterial(m, cache, disposables));
  if (!material || cache.has(material)) return cache.get(material) ?? material;
  let out = material;
  // a card's plain alphaTest is its shadow cut (branch-cards.js makeCardMaterial): the exported cutoff is the drawn one
  // (and needles, drawn by their share, are cut where the panel says)
  const cut = material.userData?.drawnAlphaTest ?? material.userData?.coverageCut;
  if (cut != null) {
    out = Object.create(material);
    out.alphaTest = cut;
  }
  for (const key of ['roughnessMap', 'metalnessMap']) {
    const tex = material[key];
    if (!tex?.isDataTexture || typeof document === 'undefined') continue;
    const { data, width, height } = tex.image;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, width * height * 4), width, height), 0, 0);
    const copy = new Texture(canvas);
    for (const p of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'channel']) copy[p] = tex[p];
    disposables.push(copy);
    if (out === material) out = Object.create(material); // shadows the map, reads the rest through
    out[key] = copy;
  }
  cache.set(material, out);
  return out;
}

// A copy of an (indexed) geometry with every triangle's winding reversed and the
// SAME vertex normals. Paired with the original it makes a single-sided card that
// shows the same outward (dome) normal from both sides — see singleSidedCards.
function reversedWinding(geo) {
  const r = geo.clone();
  const a = r.index.array.slice();
  for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
  r.setIndex(new BufferAttribute(a, 1));
  return r;
}

// Opt-in single-sided dome-card export (leaf material userData.exportSingleSided,
// set from foliage.singleSidedExport). The live shader shades both faces of a
// card with the OUTWARD canopy-dome normal, but a glTF `doubleSided` material
// makes a conformant renderer flip the normal on the back face — so half of the
// exported crown's card faces shade as if they faced into the canopy. For
// opted-in species the dome-bent card piles are written as BOTH windings with
// the same outward normals, and the leaf material is exported single-sided
// (doubleSided: false) through a per-export copy: each face carries the normal
// the app shades it with. Fruit (solid, bend 0) is kept as is. Species without
// the flag export byte-identically.
const singleSidedCards = (material) => !!material?.userData?.exportSingleSided;

// A FrontSide copy of an opted-in material, so the export never touches the
// live material. A SHALLOW copy (same prototype, same textures / nodes /
// userData references): `material.clone()` is not usable here — node
// materials drop their map/normalMap/roughnessMap on copy() and Material.copy
// JSON-round-trips userData (the transmission texture). The copy is never
// rendered and is not disposed: it shares the original's event listeners, so a
// dispose() on it would release the LIVE material's GPU resources.
function singleSidedCopy(material) {
  const copy = Object.assign(Object.create(Object.getPrototypeOf(material)), material);
  copy.side = FrontSide;
  return copy;
}

// Where snow rests on these meshes, if they say so (snow.js), for the one mesh they are written as (`all` false: for a
// further layer of it, which holds none).
function seatsOf(meshes, all = true) {
  const told = meshes.filter((m) => m.userData.snowSeats);
  if (!told.length) return null;
  const lists = all ? told.map((m) => m.userData.snowSeats()) : [], seats = new Float32Array(lists.reduce((n, l) => n + l.length, 0));
  let at = 0;
  for (const list of lists) { seats.set(list, at); at += list.length; }
  return { seats, soft: told.some((m) => m.userData.snowSoft) };
}

// Rebuild the LOD tree as plain groups with baked geometry: per level one
// `_branches` mesh and one `_leaves` mesh (material groups keep card variants).
// `far` and `plainOf`: see exportGLB.
function buildExportTree(lodRoot, far, plainOf) {
  const root = new Group();
  root.name = lodRoot.name;
  root.position.copy(lodRoot.position);
  const disposables = [];
  const materials = new Map();
  const asExported = (mesh, level) => (plainOf
    ? plainOf(mesh.material, level.replace(/_LOD\d+$/, ''), mesh.name) : exportMaterial(mesh.material, materials, disposables));
  // Opt-in pile merge (species foliage.mergeExportPiles → LOD root userData,
  // core/tree.js): GLTFExporter writes one primitive per geometry group, so the
  // instanced piles that share a material (leaf cards, accent cards and atlas
  // fruit on one leaf-atlas material; a palm's frond-card piles) are merged into
  // one group first → one primitive per material. Species without the flag keep
  // one group per pile and export exactly as before.
  const mergeByMaterial = !!lodRoot.userData?.exportMergePiles;

  for (const { object: src, name: level } of exportedLevels(lodRoot)) {
    const lg = new Group();
    lg.name = level;
    lg.visible = true;

    // The far LOD is a shader impostor: export its glTF fallback instead (two
    // crossed cards baked from its own +z / +x views, the atlas riding along).
    const impostor = impostorOf(src) && impostorOf(far ?? src);
    let content = src;
    if (impostor) {
      const fb = impostor.exportFallback();
      disposables.push({ dispose: fb.dispose });
      content = fb.group;
    }

    const instanced = [];   // foliage/card InstancedMeshes → baked into _leaves
    const plain = [];       // bark cylinders (and the far LOD's cards) → kept as real meshes
    content.traverse((o) => {
      if (!o.isMesh) return;
      (o.isInstancedMesh ? instanced : plain).push(o);
    });

    // what only the app's shaders can draw as one says itself how it is written: as layers of plain meshes (cactus-export.js)
    const written = plain.flatMap((mesh) => (mesh.userData.exportLayers?.() ?? [mesh]).map((layer, k) => [layer, seatsOf([mesh], !k)]));
    for (const [i, [mesh, snow]] of written.entries()) {
      // Opt-in attribute whitelist (palm frond leaves: a merged mesh whose wind /
      // SSS attributes are shader-only) — engines get position/normal/uv only.
      let geo = mesh.geometry;
      const layer = !plain.includes(mesh), keepAttrs = layer ? null : geo.userData?.exportAttributes ?? (plainOf && ['position', 'normal', 'uv']);
      if (layer) disposables.push(geo);
      if (keepAttrs) {
        geo = geo.clone();
        for (const name of Object.keys(geo.attributes)) if (!keepAttrs.includes(name)) geo.deleteAttribute(name);
        disposables.push(geo);
      }
      // leaves in one merged mesh whose normals are their own sheets' (the willow's curtains): the crown's, as below
      // (a palm's fronds are lit as sheets, in the app as well; its geometry says so by one number a corner)
      if (plainOf && mesh.material.userData?.drawn?.tint && (!mesh.geometry.userData?.exportAttributes || mesh.geometry.getAttribute('aThickness')?.itemSize === 4)) {
        geo.computeBoundingBox();
        bendNormals(geo, 0.85, geo.boundingBox.getCenter(new Vector3()).setY(geo.boundingBox.min.y - 0.5));
      }
      const out = new Mesh(geo, asExported(mesh, level));
      out.name = mesh.name.replace(src.name, level) || `${level}_branches${written.length > 2 ? `_${i}` : ''}`;
      out.snow = snow;
      lg.add(out);
    }

    if (instanced.length) {
      // Merge per material first (each card variant has its own bake), then
      // merge the piles with groups → ONE mesh, one primitive per material.
      const piles = instanced.map((im) => {
        // Match the live dome shading: foliage shades (nearly) fully by the
        // canopy sphere — card orientation contributes nothing, which is what
        // kills the crossed-card light/dark disagreement in engines too.
        // Dome origin at the canopy BOTTOM (mid-canopy origins give downward
        // normals below them → black underside in engines).
        // Fruit is SOLID geometry with real baked normals — dome-bending them
        // would shade every apple like a leaf card; export those untouched.
        if (!im.boundingSphere) im.computeBoundingSphere();
        if (!im.boundingBox) im.computeBoundingBox();
        const domeOrigin = im.boundingSphere.center.clone();
        domeOrigin.y = im.boundingBox.min.y - 0.5;
        const bend = im.name === 'fruit' ? 0 : 0.85;
        let merged = mergeGeometries(expandInstances(im, bend, domeOrigin), false);
        disposables.push(merged);
        if (bend > 0 && singleSidedCards(im.material)) {
          const back = reversedWinding(merged);
          merged = mergeGeometries([merged, back], false);
          disposables.push(back, merged);
        }
        return { geo: merged, material: asExported(im, level) };
      });
      let grouped = piles;
      if (mergeByMaterial) {
        const byMat = new Map(); // material → its piles, in first-seen order
        for (const p of piles) {
          if (!byMat.has(p.material)) byMat.set(p.material, []);
          byMat.get(p.material).push(p.geo);
        }
        grouped = [...byMat.entries()].map(([material, geos]) => {
          if (geos.length === 1) return { geo: geos[0], material };
          const g = mergeGeometries(geos, false);
          disposables.push(g);
          return { geo: g, material };
        });
      }
      const geo = mergeGeometries(grouped.map((p) => p.geo), true);
      disposables.push(geo);
      const leaves = new Mesh(geo, grouped.map((p) => p.material));
      // fruit alone (a palm's modelled date bunches beside its merged frond mesh, already `_leaves`) exports as `_fruit`
      leaves.name = `${level}_${instanced.every((im) => im.name === 'fruit') ? 'fruit' : 'leaves'}`;
      leaves.snow = seatsOf(instanced);
      lg.add(leaves);
    }

    root.add(lg);
  }
  // Opted-in dome-card materials export single-sided via per-export copies.
  const sided = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const swap = (m) => {
      if (!singleSidedCards(m)) return m;
      if (!sided.has(m)) sided.set(m, singleSidedCopy(m));
      return sided.get(m);
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  return { root, dispose: () => disposables.forEach((g) => g.dispose()) };
}

// Parse to a binary glTF ArrayBuffer (no download) — also used by tests/tools.
// The engine pack (engine-pack.js) hands in two things of its own: `far`, an
// impostor level (createImpostor) to write in place of the tree's, and `plainOf`,
// (material, plant, mesh name) -> its plain glTF copy (engine-materials.js).
export async function exportGLB(object3d, { far = null, plainOf = null } = {}) {
  // Bake LOD trees to plain merged-mesh hierarchies; the MSFT_lod extension
  // still reads distances/coverage from the ORIGINAL live LOD object.
  const baked = object3d.isLOD ? buildExportTree(object3d, far, plainOf) : null;
  const exporter = new GLTFExporter();
  exporter.register((writer) => new DiffuseTransmissionExtension(writer));
  exporter.register((writer) => new PicturesExtension(writer));
  exporter.register((writer) => new ImpostorAtlasExtension(writer, object3d));
  exporter.register((writer) => new SnowExtension(writer));
  exporter.register((writer) => new MSFTLodExtension(writer, object3d));
  if (baked) {
    try {
      return await exporter.parseAsync(baked.root, { binary: true, onlyVisible: false });
    } finally {
      baked.dispose();
    }
  }
  return exporter.parseAsync(object3d, {
    binary: true,
    // Include LOD-hidden levels: the tree is a THREE.LOD whose non-current
    // levels have visible=false, but the export wants them all, _LOD0 and on
    // (Unity/Unreal auto-detect the suffix convention).
    onlyVisible: false,
  });
}

export function downloadGLB(object3d, filename) {
  const name = filename.endsWith('.glb') ? filename : `${filename}.glb`;
  return saveFile(name, 'Binary glTF', 'model/gltf-binary', () => exportGLB(object3d));
}

/** Save what `make` returns (bytes) under a name the user may change; resolves to its size, 0 if they cancelled. */
export async function saveFile(name, description, type, make) {
  // Ask for the save destination FIRST, synchronously with the user's click.
  // The export itself takes seconds, and by the time it finishes the click's
  // transient activation has expired — Chrome then treats an <a download>
  // click as an automatic download and silently blocks it after the first few.
  let handle = null;
  if (window.showSaveFilePicker) {
    try {
      handle = await window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description, accept: { [type]: [name.slice(name.lastIndexOf('.'))] } }],
      });
    } catch (e) {
      if (e.name === 'AbortError') return 0; // user cancelled the save dialog
      handle = null; // no activation / unsupported → fall back to anchor download
    }
  }

  const blob = new Blob([await make()], { type });

  if (handle) {
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
  } else {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return blob.size;
}
