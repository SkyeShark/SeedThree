// Bakes. Two consumers share the render-to-texture plumbing here:
//
//   1. bakeGroupToTextures — the multichannel orthographic baker the branch and
//      rosette cards use (branch-cards.js): albedo / normal / roughness /
//      translucency per named view, each a coverage-mipped DataTexture.
//
//   2. The far LOD of every plant: a MULTI-VIEW IMPOSTOR baked from LOD0
//      (bakeImpostorAtlas -> createImpostor). LOD0 is rendered from grid x grid
//      directions over the upper hemisphere (impostor-layout.js: a
//      hemi-octahedral grid, the horizon around its edge, the zenith in its
//      centre) into two atlases:
//        albedo  RGB  LOD0's base colour, as its surfaces have it of themselves,
//                     unlit (ownColour), sRGB
//                A    coverage (LOD0's own alpha cut)
//        nd      RG   LOD0's SHADING normal (normalNode / normal map: the leaves'
//                     canopy dome + relief, the bark's normal map; ShadingNormalCapture)
//                     in the tree's own frame, hemi-octahedral pair about +y
//                B    height of the surface above the view's picture plane
//                     (through the sphere centre), over [-R, R]
//                A    luminance of LOD0's thickness colour (translucency x
//                     per-leaf thickness x transmit; 0 on bark)
//      Roughness is one constant per species (the foliage maps' mean; see
//      meanFoliageRoughness): it varies little across a crown and costs a third
//      atlas. Both atlases get the coverage-preserving mip chain: the albedo's alpha
//      box-filtered (a level's alpha is the share of its footprint LOD0 covers,
//      which the runtime alpha-tests per texel), the nd chain averaged by the
//      albedo's coverage; its push-pull fill gives every empty texel the colour,
//      normal and depth of the foliage around it, so filtering never halos an
//      edge. The runtime material is impostor-material.js; the glTF export carries
//      two crossed cards made from the +z and +x views plus the whole atlas
//      (exportFallback).
//
// WebGPU path: renderer.setRenderTarget + render + readRenderTargetPixelsAsync.
// The impostor's frames render into one atlas target through per-frame
// viewports (autoClear off, one clear per channel), so each channel is one
// readback. Rows leave every bake BOTTOM-first, three's flipY convention, which
// is what a DataTexture uploads and GLTFExporter writes.

import {
  Scene, OrthographicCamera, PerspectiveCamera, RenderTarget, Box3, Vector2, Vector3, Color, Matrix4, Sphere, Quaternion,
  MeshBasicMaterial, MeshBasicNodeMaterial, MeshStandardMaterial, PlaneGeometry, Mesh, InstancedMesh, Group,
  DoubleSide, HalfFloatType, BufferGeometry, BufferAttribute, InstancedBufferAttribute, DataTexture,
  RGBAFormat, UnsignedByteType, SRGBColorSpace, NoColorSpace, LinearFilter, NearestFilter, ClampToEdgeWrapping, DynamicDrawUsage,
} from 'three/webgpu';
import { texture, float, vec2, vec3, vec4, normalWorld, normalView, positionGeometry, positionView, luminance, abs, max, materialNormal } from 'three/tsl';
import { windStrength, inBake, stilled, sunDirectionUniform } from './wind.js';
import { TRANSMIT } from './leaf-light.js';
import { fullPlant } from './lod-distances.js';
import { buildCoverageMips, mipChainTexture, readTexturePixels } from './coverage-mips.js';
import {
  IMPOSTOR_DEFAULTS, frameList, frameBasis, frameDirection, cropFrame, hemiOctDecode, halfToFloat,
  FRONT_FRAME, SIDE_FRAME,
} from './impostor-layout.js';
import { makeImpostorMaterial, TONE_KNOTS, toneAt } from './impostor-material.js';

// The alpha test of the materials that sample a bake: the impostor here and the
// branch / rosette cards (branch-cards.js makeCardMaterial). The bakes' mips are
// solved for this cutoff, so keep the two equal.
export const BAKE_ALPHA_TEST = 0.35;

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const linToSrgb = (u) => {
  const c = u / 255;
  return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
};

// Readback row order differs by backend. Probed ONCE with a known image (white
// quad in the top half) instead of guessing from content — a content heuristic
// misfires on bottom-heavy bakes like drooping branch cards.
let readbackFlipped = null;
async function probeReadbackRowOrder(renderer) {
  if (readbackFlipped !== null) return readbackFlipped;
  const scene = new Scene();
  const quad = new Mesh(new PlaneGeometry(2, 1), new MeshBasicMaterial({ color: 0xffffff }));
  quad.position.y = 0.5; // occupy the TOP half of the frustum
  scene.add(quad);
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  cam.position.z = 2;
  const prevRT = renderer.getRenderTarget();
  const prevColor = renderer.getClearColor(new Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0);
  const rt = new RenderTarget(8, 8);
  renderer.setRenderTarget(rt);
  renderer.render(scene, cam);
  const px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, 8, 8);
  renderer.setRenderTarget(prevRT);
  renderer.setClearColor(prevColor, prevAlpha);
  rt.dispose();
  quad.geometry.dispose();
  quad.material.dispose();
  readbackFlipped = px[3] < 128; // buffer row 0 transparent → bottom-first → flip
  return readbackFlipped;
}

// Where a render-target viewport's y lands, probed the same way: a full-frame
// quad drawn through the viewport (0, 0, 8, 4) of an 8x8 target, read back and
// put bottom-first. Content in the top half means viewport y counts from the
// top (WebGPU's convention, which three's WebGL2 backend mirrors).
let viewportFromTop = null;
async function probeViewportRows(renderer) {
  const flipped = await probeReadbackRowOrder(renderer);
  if (viewportFromTop !== null) return { flipped, fromTop: viewportFromTop };
  const scene = new Scene();
  const quad = new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({ color: 0xffffff }));
  scene.add(quad);
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  cam.position.z = 2;
  const prev = { rt: renderer.getRenderTarget(), color: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha(), autoClear: renderer.autoClear };
  const rt = new RenderTarget(8, 8);
  try {
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.autoClear = false;
    rt.viewport.set(0, 0, 8, 4);
    renderer.render(scene, cam);
    const px = new Uint8Array(await renderer.readRenderTargetPixelsAsync(rt, 0, 0, 8, 8));
    if (!flipped) flipRows(px, 8, 8);
    viewportFromTop = px[(7 * 8) * 4 + 3] > 128; // the top row (bottom-first: row 7) is covered
  } finally {
    renderer.autoClear = prev.autoClear;
    renderer.setRenderTarget(prev.rt);
    renderer.setClearColor(prev.color, prev.alpha);
    rt.dispose();
    quad.geometry.dispose();
    quad.material.dispose();
  }
  return { flipped, fromTop: viewportFromTop };
}

function flipRows(data, w, h) {
  const row = new Uint8Array(w * 4);
  for (let y = 0; y < h >> 1; y++) {
    const a = y * w * 4, b = (h - 1 - y) * w * 4;
    row.set(data.subarray(a, a + w * 4));
    data.copyWithin(a, b, b + w * 4);
    data.set(row, b);
  }
}

// DOM-FREE pixel processing: sRGB convert, row order, then the coverage-preserving
// mip chain (whose colour fill replaces the old alpha-edge dilation: every empty
// texel at every level takes foliage colour). Runs in the bake worker too, where
// `document` doesn't exist. Rows come out BOTTOM-first, three's flipY convention
// applied, which is what a DataTexture uploads and GLTFExporter writes. Only the
// albedo's alpha is ever alpha-tested (the card materials cut on map.a), so only
// the albedo solves its coverage; the data channels share its texels and need
// just the weighted average and the fill. Returns the levels, level 0 first.
// `ss`: the picture was drawn that many times larger and comes down to the mean, each texel's alpha the share of it that is
// there. `shares`: the levels below hold plain means too, for what is drawn by its share (by-share.js), not cut.
export function processPixels(pixels, size, srgb, flip, cutoff = BAKE_ALPHA_TEST, { ss = 1, shares = false } = {}) {
  const half = pixels instanceof Uint16Array, data = half ? boxDownHalf(pixels, size, ss, srgb) : ss > 1 ? boxDown(pixels, size, ss) : new Uint8Array(pixels); // copy out of the GPU readback buffer
  if (srgb && !half) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = linToSrgb(data[i]);
      data[i + 1] = linToSrgb(data[i + 1]);
      data[i + 2] = linToSrgb(data[i + 2]);
    }
  }
  if (!flip) flipRows(data, size, size); // the readback came top-first
  return buildCoverageMips({ data, width: size, height: size }, { cutoff, srgb, preserveCoverage: srgb && !shares }).levels;
}

function pixelsToTexture(pixels, size, srgb, flip, how) {
  return mipChainTexture(processPixels(pixels, size, srgb, flip, undefined, how), { srgb });
}

/** A linear picture `ss` times smaller each way, its colour the mean of what is there. */
function boxDown(px, size, ss) {
  const out = new Uint8Array(size * size * 4), row = size * ss * 4, most = ss * ss;
  for (let y = 0, o = 0; y < size; y++) {
    for (let x = 0; x < size; x++, o += 4) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = 0; j < ss; j++) {
        for (let i = 0, s = (y * ss + j) * row + x * ss * 4; i < ss; i++, s += 4) {
          const w = px[s + 3]; if (!w) continue;
          r += px[s] * w; g += px[s + 1] * w; b += px[s + 2] * w; a += w;
        }
      }
      if (!a) continue;
      out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a); out[o + 3] = Math.round(a / most);
    }
  }
  return out;
}

/** The same of a picture in half floats, its colour encoded only once it is a mean. */
let HALF = null;
function boxDownHalf(px, size, ss, srgb) {
  HALF ??= Float32Array.from({ length: 65536 }, (_, h) => { const v = halfToFloat(h); return Number.isFinite(v) ? v : 0; });
  const out = new Uint8Array(size * size * 4), row = size * ss * 4, most = ss * ss, code = (v) => { const c = Math.min(1, Math.max(0, v)); return Math.round(255 * (!srgb ? c : c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)); };
  for (let y = 0, o = 0; y < size; y++) for (let x = 0; x < size; x++, o += 4) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < ss; j++) for (let i = 0, s = (y * ss + j) * row + x * ss * 4; i < ss; i++, s += 4) { const w = Math.min(1, HALF[px[s + 3]]); if (!(w > 0)) continue; r += HALF[px[s]] * w; g += HALF[px[s + 1]] * w; b += HALF[px[s + 2]] * w; a += w; }
    if (a > 0) { out[o] = code(r / a); out[o + 1] = code(g / a); out[o + 2] = code(b / a); out[o + 3] = Math.round((255 * a) / most); }
  }
  return out;
}

// Unlit capture material for a data channel, preserving the source's alpha cutout.
function captureMaterial(srcMesh, channel) {
  const src = srcMesh.material;
  const m = new MeshBasicNodeMaterial();
  m.side = DoubleSide;
  if (src.alphaTest || src.userData?.coverageCut) m.alphaTest = src.alphaTest || src.userData.coverageCut;
  const alpha = src.map ? texture(src.map).a : float(1);
  if (channel === 'normal') {
    // Raw world-space geometric normals (no face flip) — detail layer.
    m.colorNode = vec4(normalWorld.mul(0.5).add(0.5), alpha);
  } else if (channel === 'rough') {
    const r = src.roughnessMap ? texture(src.roughnessMap).g.mul(src.roughness ?? 1) : float(src.roughness ?? 1);
    m.colorNode = vec4(vec3(r), alpha);
  } else { // 'trans'
    const dtMap = src.userData?.gltfDiffuseTransmission?.map;
    m.colorNode = vec4(dtMap ? texture(dtMap).rgb : vec3(0), alpha);
  }
  return m;
}

/**
 * Generic multichannel bake: renders `sourceRoot` through each view's camera in
 * albedo/normal/rough/trans channels and returns mip-chained DataTextures per
 * view: { [viewName]: { albedo, normal, rough, trans } } — or, with
 * opts.rawPixels, each channel's levels as { levels, srgb } for transfer. The
 * root is temporarily reparented into a throwaway flat-lit scene and handed back
 * after. Caller must pause its animation loop — this re-targets the renderer.
 */
export async function bakeGroupToTextures(renderer, sourceRoot, views, opts = {}) {
  const size = opts.size ?? 1024;
  const flip = await probeReadbackRowOrder(renderer);

  const scene = new Scene();
  scene.add(sourceRoot);

  // Collect meshes and build per-channel capture materials.
  const meshes = [];
  sourceRoot.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isInstancedMesh && !o.boundingSphere) o.computeBoundingSphere();
    meshes.push(o);
  });
  // Capture materials are built from each mesh's ORIGINAL material and precomputed
  // BEFORE the channel loop — never read m.material during the loop, since
  // setChannel() reassigns it each channel (reading it mid-loop would build the
  // rough/trans capture from the PREVIOUS channel's capture material, which has no
  // map/roughnessMap/transmission → those channels bake with no alpha cutout and
  // wrong data). WebGPU compiles per render object regardless, so there's no win
  // from sharing capture materials across meshes anyway.
  const original = new Map(meshes.map((m) => [m, m.material]));
  const captures = {};
  for (const ch of ['albedo', 'normal', 'rough', 'trans']) captures[ch] = new Map(meshes.map((m) => [m, ch === 'albedo' ? ownColour(m.material, m.geometry.userData.gaps) : captureMaterial(m, ch)]));
  const setChannel = (ch) => {
    for (const m of meshes) m.material = ch ? captures[ch].get(m) : original.get(m);
  };

  const prevRT = renderer.getRenderTarget();
  const prevColor = renderer.getClearColor(new Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0);
  const prevWind = windStrength.value;
  windStrength.value = 0; // bake a still tree — swaying mid-bake smears the cards

  const how = { ss: opts.supersample ?? 1, shares: !!opts.shares }, drawn = size * how.ss;
  const rt = new RenderTarget(drawn, drawn), rtColour = new RenderTarget(drawn, drawn, { type: HalfFloatType }); // (a leaf's blue is a hundredth of white: eight bits of plain light have two steps for it)
  const out = {};
  let step = 0; const total = views.length * 4;
  try {
    for (const view of views) {
      const channels = {};
      for (const ch of ['albedo', 'normal', 'rough', 'trans']) {
        setChannel(ch); const into = ch === 'albedo' ? rtColour : rt;
        renderer.setRenderTarget(into);
        renderer.render(scene, view.camera);
        const pixels = await renderer.readRenderTargetPixelsAsync(into, 0, 0, drawn, drawn);
        channels[ch] = opts.rawPixels
          ? { levels: processPixels(pixels, size, ch === 'albedo', flip, undefined, how), srgb: ch === 'albedo' }
          : pixelsToTexture(pixels, size, ch === 'albedo', flip, how);
        opts.onProgress?.(++step, total);
        // Hand a frame back to the main loop between bakes so the engine never
        // freezes and the progress readout can repaint (the main loop re-targets
        // to the screen; we re-set our RT before the next bake render).
        if (opts.yield) await opts.yield();
      }
      out[view.name] = channels;
    }
  } finally {
    setChannel(null); // restore before the root is handed back
    for (const ch of Object.values(captures)) for (const m of ch.values()) m.dispose();
    renderer.setRenderTarget(prevRT);
    renderer.setClearColor(prevColor, prevAlpha);
    windStrength.value = prevWind;
    rt.dispose(); rtColour.dispose();
    scene.remove(sourceRoot);
  }
  return out;
}

// ---- the multi-view impostor ------------------------------------------------

// hemi-oct pair of a normal in the tree's own frame, about +y (impostor-layout.js hemiOctEncode).
// LOD0's foliage normals all point up (leaf-cards.js: the canopy dome's origin sits under the
// crown, plus an up-bias), so the fold at the horizon costs them nothing; in a VIEW's space the
// fold flattened every normal facing away from that view into its picture plane (a sparse crown
// shows many through its gaps): front-lit crowns read brighter, back-lit ones darker.
const hemiOctEncodeY = (n) => {
  const s = abs(n.x).add(abs(n.z)).add(max(n.y, 0)).max(1e-6);
  const px = n.x.div(s), pz = n.z.div(s);
  return vec2(px.add(pz), px.sub(pz));
};

// An unlit material with a source material's own diffuse alpha path and alpha test
// (its colour / map / opacity nodes, so exactly its cut) and a custom output,
// written after the alpha test has run.
function cutoutMaterial(src, outputNode, m = new MeshBasicNodeMaterial()) {
  m.side = src.side ?? DoubleSide;
  m.alphaTest = src.alphaTest ?? 0;
  if (src.colorNode) m.colorNode = src.colorNode;
  if (src.map) m.map = src.map;
  if (src.color) m.color.copy(src.color);
  if (src.opacityNode) m.opacityNode = src.opacityNode;
  if (src.maskNode) m.maskNode = src.maskNode;
  if (src.contextNode) m.contextNode = src.contextNode; // (inside.js: read where the surface is)
  m.opacity = src.opacity ?? 1;
  if (outputNode) m.outputNode = outputNode;
  return m;
}

/**
 * The colour a surface has of itself, with its own shade in it, whatever light it stands in: that is what a picture of it holds. (Lit by a white sky for it, leaves brought the sky's mirror in their wax and the
 * light through their blades into the picture, a grey cast that was then lit a second time: a persimmon's twig came out half as green as its leaves, and every crown greyer from its card level on.)
 * `gaps`, 0..1: how dark a leaf is at its foot, where the others stand round it.
 */
function ownColour(src, gaps = 0) {
  const m = cutoutMaterial(src); m.transparent = src.transparent; m.alphaToCoverage = src.alphaToCoverage; m.vertexColors = src.vertexColors;
  if (src.alphaTestNode) m.alphaTestNode = src.alphaTestNode; if (src.aoNode) m.aoNode = src.aoNode;
  if (gaps && m.colorNode) { const lit = positionGeometry.y.mul(0.7 * gaps).add(1 - 0.5 * gaps); m.colorNode = vec4(m.colorNode).mul(vec4(lit, lit, lit, 1)); }
  return m;
}

// The same cut in opaque white, to count pixels by. The rung's own cut where its material sets one (a card's coverage gain,
// its edge-on fade, a haze's dither): measured at the plain cut, the rung read thinner than it draws and the impostor matched
// the thinner one. What is drawn by its share of a pixel (a cactus's spines) counts where that is most of it.
function whiteCutout(src) {
  if (src.userData.byShare) { // needles: white by the same share
    const white = cutoutMaterial(src, vec4(1, 1, 1, src.opacityNode));
    white.alphaToCoverage = true;
    return white;
  }
  const cut = cutoutMaterial(src, vec4(1, 1, 1, 1));
  if (src.alphaTestNode) cut.alphaTestNode = src.alphaTestNode;
  if (src.userData.coverageCut) cut.maskNode = src.opacityNode.greaterThan(src.userData.coverageCut);
  return cut;
}

// three's MeshBasicNodeMaterial.setupNormal() returns the face-flipped GEOMETRIC
// normal and ignores normalNode and normalMap, so a basic capture's normalView is
// the leaf card's own orientation: random per card, always facing the bake camera.
// LOD0's leaves shade with no card orientation at all (leaf-cards.js: the canopy
// dome + the normal map's relief), so a basic capture baked a different surface
// (the impostor's normals pointed at the camera, 64 degrees off LOD0's up-facing
// dome on the white oak). This capture shades with the source's own normal: its
// normalNode, else its normal map (materialNormal), else the geometric one.
class ShadingNormalCapture extends MeshBasicNodeMaterial {
  setupNormal() {
    return this.normalNode ? vec3(this.normalNode) : materialNormal;
  }
}

// The impostor's 'nd' capture: LOD0's own alpha cut (cutoutMaterial), its own
// shading normal (normalNode, or the normal map), the surface's height above the
// view's picture plane, and the luminance of its thickness colour.
function impostorCaptureMaterial(src, plane) {
  const m = cutoutMaterial(src, null, new ShadingNormalCapture());
  if (src.normalNode) m.normalNode = src.normalNode;
  if (src.normalMap) {
    m.normalMap = src.normalMap;
    m.normalMapType = src.normalMapType ?? 0;
    m.normalScale = src.normalScale?.clone?.() ?? new Vector2(1, 1);
  }
  // A material may name a shadow-free twin of its thickness colour for bakes
  // (cactus spines multiply theirs by the live sun's shadow map).
  const thick = src.userData?.bakeThicknessNode ?? src.thicknessColorNode ?? null;
  const t = thick ? luminance(vec3(thick)).clamp(0, 1) : float(0);
  // (the bake scene's world is the tree's frame: the source sits at the origin, unrotated)
  const enc = hemiOctEncodeY(normalWorld).mul(0.5).add(0.5);
  const h = positionView.z.add(plane.camDist).div(plane.radius).mul(0.5).add(0.5).clamp(0, 1);
  m.outputNode = vec4(enc, h, t);
  return m;
}

/** Bounding-sphere radius about `center` over every vertex (instances by their bounding spheres). */
function sphereRadiusAbout(root, center) {
  const v = new Vector3(), m = new Matrix4(), s = new Sphere();
  let r = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const g = o.geometry;
    if (o.isInstancedMesh) {
      if (!g.boundingSphere) g.computeBoundingSphere();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        m.premultiply(o.matrixWorld);
        s.copy(g.boundingSphere).applyMatrix4(m);
        r = Math.max(r, s.center.distanceTo(center) + s.radius);
      }
    } else {
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) r = Math.max(r, v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).distanceTo(center));
    }
  });
  return r;
}

let HALF_TO_SRGB8 = null, HALF_TO_UNORM8 = null;
function halfTables() {
  if (HALF_TO_SRGB8) return;
  HALF_TO_SRGB8 = new Uint8Array(65536); HALF_TO_UNORM8 = new Uint8Array(65536);
  for (let h = 0; h < 65536; h++) {
    const f = halfToFloat(h);
    const c = Number.isFinite(f) ? Math.min(1, Math.max(0, f)) : 0;
    HALF_TO_SRGB8[h] = Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
    HALF_TO_UNORM8[h] = Math.round(255 * c);
  }
}

// A readback (rows padded to 256 bytes) -> tight RGBA8 rows, bottom-first.
/**
 * Box a supersampled pair of atlases down by `ss`: each texel's alpha is the share of its ss x ss block the foliage
 * covered; its colour the coverage-weighted mean in linear light (sRGB bytes in and out); the normal/depth atlas is
 * weighted by the same coverage (its texels are data). Returns { albedo, nd } at sideR / ss.
 */
export function boxDownAtlases(albedoR, ndR, sideR, ss) {
  const side = sideR / ss;
  const toLin = new Float32Array(256), n2 = ss * ss;
  for (let i = 0; i < 256; i++) { const c = i / 255; toLin[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
  const toS8 = (l) => { const c = l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055; return Math.max(0, Math.min(255, Math.round(c * 255))); };
  const albedo = new Uint8Array(side * side * 4), nd = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      let w = 0, r = 0, g = 0, b = 0, d0 = 0, d1 = 0, d2 = 0, d3 = 0;
      for (let dy = 0; dy < ss; dy++) {
        let s = ((y * ss + dy) * sideR + x * ss) * 4;
        for (let dx = 0; dx < ss; dx++, s += 4) {
          const a = albedoR[s + 3] / 255;
          if (a <= 0) continue;
          w += a;
          r += toLin[albedoR[s]] * a; g += toLin[albedoR[s + 1]] * a; b += toLin[albedoR[s + 2]] * a;
          d0 += ndR[s] * a; d1 += ndR[s + 1] * a; d2 += ndR[s + 2] * a; d3 += ndR[s + 3] * a;
        }
      }
      const o = (y * side + x) * 4;
      if (w <= 0) continue;
      albedo[o] = toS8(r / w); albedo[o + 1] = toS8(g / w); albedo[o + 2] = toS8(b / w);
      albedo[o + 3] = Math.round((w / n2) * 255);
      nd[o] = Math.round(d0 / w); nd[o + 1] = Math.round(d1 / w); nd[o + 2] = Math.round(d2 / w); nd[o + 3] = Math.round(d3 / w);
    }
  }
  return { albedo, nd };
}

function atlasBytes(px, side, half, flipped) {
  const elem = half ? 2 : 1;
  const rowElems = Math.ceil((side * 4 * elem) / 256) * 256 / elem;
  const out = new Uint8Array(side * side * 4);
  if (half) halfTables();
  for (let y = 0; y < side; y++) {
    const s0 = (flipped ? y : side - 1 - y) * rowElems, d0 = y * side * 4;
    if (!half) { out.set(px.subarray(s0, s0 + side * 4), d0); continue; }
    for (let x = 0; x < side * 4; x += 4) {
      out[d0 + x] = HALF_TO_SRGB8[px[s0 + x]];
      out[d0 + x + 1] = HALF_TO_SRGB8[px[s0 + x + 1]];
      out[d0 + x + 2] = HALF_TO_SRGB8[px[s0 + x + 2]];
      out[d0 + x + 3] = HALF_TO_UNORM8[px[s0 + x + 3]];
    }
  }
  return out;
}

/**
 * How many samples each way a species' far picture is baked with (bakeImpostorAtlas opts.supersample). Its own `impostorSupersample`, else two where its
 * cards carry whole shoots (foliage.pictures): a view shows a tree of 38 m in 128 texels, leaves at life size are half of one, and with a single sample
 * a shoot was there or not. The white oak's far picture held 0.56 of the pixels its near rung covers; with two it holds 1.1.
 */
export const bakeSamples = (species) => species?.impostorSupersample ?? (species?.foliage?.pictures ? 2 : 1);

/**
 * Bake `sourceRoot` (LOD0, in the tree's own frame, base at the origin) from
 * every view of the grid into the two impostor atlases and their coverage mip
 * chains. Runs on the bake worker's own device or, without one, on the main
 * renderer (the caller pauses its loop). Returns plain data (transferable).
 * @returns {Promise<{grid, frameSize, side, center: number[], radius, height, albedo: object[], nd: object[], stats}>}
 */
export async function bakeImpostorAtlas(renderer, sourceRoot, opts = {}) {
  const grid = opts.grid ?? IMPOSTOR_DEFAULTS.grid;
  const fs = opts.frameSize ?? IMPOSTOR_DEFAULTS.frameSize;
  const side = grid * fs;
  // opts.supersample (a species' impostorSupersample): render every view at that many times the frame size and box it
  // down, so foliage finer than a bake texel (an olive's narrow leaves) lands as partial coverage instead of failing
  // the alpha cut whole, which left such a crown's impostor its bare grey branches. 1 (the default) bakes as before.
  const ss = Math.max(1, Math.round(opts.supersample ?? 1));
  const fsR = fs * ss, sideR = side * ss;
  // Each view renders LOD0 at about the scale the viewer sees it at the switch
  // (one texel ~ one pixel), so it holds the coverage LOD0 itself shows there.
  // (Measured: a 2x supersampled bake made the white oak denser than LOD0 and the
  // Douglas fir sparser; see docs/foliage-materials.md.)
  const t0 = now();
  const { flipped, fromTop } = await probeViewportRows(renderer);

  // The sphere sits on the trunk axis (plants grow from their origin), at the
  // box's mid-height; its radius reaches the farthest vertex.
  sourceRoot.updateMatrixWorld(true);
  const box = new Box3().setFromObject(sourceRoot);
  const center = new Vector3(0, (box.min.y + box.max.y) / 2, 0);
  const radius = sphereRadiusAbout(sourceRoot, center) * 1.01;
  const plane = { camDist: radius + 1, radius };

  const scene = new Scene();
  scene.add(sourceRoot);
  const meshes = [];
  sourceRoot.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const original = new Map(meshes.map((m) => [m, m.material]));
  const captures = new Map(meshes.map((m) => [m, impostorCaptureMaterial(m.material, plane)])), colours = new Map(meshes.map((m) => [m, ownColour(m.material)]));

  const prev = {
    rt: renderer.getRenderTarget(), color: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha(),
    autoClear: renderer.autoClear, wind: windStrength.value,
  };
  const rtAlbedo = new RenderTarget(sideR, sideR, { type: HalfFloatType });
  const rtNd = new RenderTarget(sideR, sideR);
  // three (r184) skips setViewport when a viewport equals the CANVAS's drawing-buffer
  // rect, even while rendering to a target: on the bake worker's 64 x 64 canvas, the
  // 64-texel view at (0, 0) drew across the whole atlas. Shrink the canvas while baking.
  const dbs = renderer.getDrawingBufferSize(new Vector2());
  const canvasSize = dbs.x === fsR && dbs.y === fsR ? renderer.getSize(new Vector2()) : null;
  if (canvasSize) renderer.setSize(1, 1, false);
  const cam = new OrthographicCamera(-radius, radius, radius, -radius, 0.05, plane.camDist + radius + 1);
  const frames = frameList(grid);
  const total = frames.length * 2;
  let step = 0;
  let pxAlbedo, pxNd;
  const tRender = now();
  let tRead = tRender;
  try {
    renderer.setClearColor(0x000000, 0);
    windStrength.value = 0; // a still tree
    inBake.value = 1;
    for (const [ch, rt] of [['albedo', rtAlbedo], ['nd', rtNd]]) {
      for (const m of meshes) m.material = (ch === 'albedo' ? colours : captures).get(m);
      renderer.setRenderTarget(rt);
      rt.viewport.set(0, 0, sideR, sideR);
      renderer.autoClear = true;
      renderer.clear();
      renderer.autoClear = false; // every frame keeps the others
      for (const fr of frames) {
        rt.viewport.set(fr.i * fsR, (fromTop ? grid - 1 - fr.j : fr.j) * fsR, fsR, fsR);
        cam.position.set(center.x + fr.dir[0] * plane.camDist, center.y + fr.dir[1] * plane.camDist, center.z + fr.dir[2] * plane.camDist);
        cam.up.set(fr.basis.up[0], fr.basis.up[1], fr.basis.up[2]);
        cam.lookAt(center);
        cam.updateMatrixWorld();
        renderer.render(scene, cam);
        opts.onProgress?.(++step, total);
        if (opts.yield && step % 24 === 0) {
          renderer.autoClear = prev.autoClear; // the host's own frame clears as usual
          await opts.yield();
          renderer.autoClear = false;
          renderer.setRenderTarget(rt);
        }
      }
    }
    tRead = now();
    pxAlbedo = await renderer.readRenderTargetPixelsAsync(rtAlbedo, 0, 0, sideR, sideR);
    pxNd = await renderer.readRenderTargetPixelsAsync(rtNd, 0, 0, sideR, sideR);
  } finally {
    for (const m of meshes) m.material = original.get(m);
    for (const c of [...captures.values(), ...colours.values()]) c.dispose();
    if (canvasSize) renderer.setSize(canvasSize.x, canvasSize.y, false);
    renderer.autoClear = prev.autoClear;
    renderer.setRenderTarget(prev.rt);
    renderer.setClearColor(prev.color, prev.alpha);
    windStrength.value = prev.wind; inBake.value = 0;
    rtAlbedo.dispose();
    rtNd.dispose();
    scene.remove(sourceRoot);
  }
  const tMips = now();
  let albedo = atlasBytes(pxAlbedo, sideR, true, flipped);
  let nd = atlasBytes(pxNd, sideR, false, flipped);
  pxAlbedo = pxNd = null;
  if (ss > 1) ({ albedo, nd } = boxDownAtlases(albedo, nd, sideR, ss));
  // Box-filtered alpha: a level's alpha is the share of its footprint LOD0 covers, which the
  // runtime alpha-tests texel by texel against a hashed threshold, so that share of the texels
  // stays (impostor-material.js). (A coverage-preserving
  // chain rescales alpha so an alpha TEST keeps level 0's share, and fills that share with the
  // densest texels first: at range only the trunk-near core passed.)
  const chainA = buildCoverageMips({ data: albedo, width: side, height: side }, { cutoff: BAKE_ALPHA_TEST, srgb: true, preserveCoverage: false });
  const chainN = buildCoverageMips({ data: nd, width: side, height: side }, { weights: chainA.alpha, preserveCoverage: false, alphaIsData: true });
  const t1 = now();
  return {
    grid, frameSize: fs, side,
    center: center.toArray(), radius, height: box.max.y,
    albedo: chainA.levels, nd: chainN.levels,
    opacity: crownOpacity(chainA.levels, grid, fs),
    stats: {
      frames: frames.length, renderMs: tRead - tRender, readbackMs: tMips - tRead, mipsMs: t1 - tMips, totalMs: t1 - t0,
      coverage: chainA.coverage[0],
    },
  };
}

/**
 * How opaque the crown is seen from the side: the mean coverage of the occupied 4 x 4 blocks
 * (level 2 of the box-filtered chain, blocks over 5 % covered) of the horizon views. The white
 * oak's crown is 0.72, the pines' 0.30. The far trees' sun stand-in (impostor-material.js
 * farSunShare) darkens a denser crown's far side more.
 */
export function crownOpacity(levels, grid, fs) {
  const lv = levels[Math.min(2, levels.length - 1)];
  const f = Math.max(1, fs >> 2), w = lv.width;
  let sum = 0, n = 0;
  for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++) {
    if (i !== 0 && j !== 0 && i !== grid - 1 && j !== grid - 1) continue; // the horizon ring
    for (let y = 0; y < f; y++) for (let x = 0; x < f; x++) {
      const a = lv.data[((j * f + y) * w + i * f + x) * 4 + 3] / 255;
      if (a > 0.05) { sum += a; n++; }
    }
  }
  return n ? sum / n : 0.5;
}

// ---- assembly ---------------------------------------------------------------

const IMPOSTORS = new WeakMap(); // BB group -> its impostor handle (kept out of userData: clone() JSON-copies that)

/** The impostor handle of a BB level (or of any object inside it), else null. */
export function impostorOf(obj) {
  for (let o = obj; o; o = o.parent) { const h = IMPOSTORS.get(o); if (h) return h; }
  return null;
}

// One quad (2 triangles) whose corners the material places, plus the
// per-instance data: aImpOrigin (tree base, scale) and aImpParams (yaw, far
// analytic share, tint amount, wind phase mode). The hero draws it once; the
// grove's InstancedMesh draws it per tree (its instance matrices stay identity:
// the material builds the world position itself).
function impostorGeometry(capacity) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const origin = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const params = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  for (let i = 0; i < capacity; i++) origin.setW(i, 1);
  if (capacity > 1) { origin.setUsage(DynamicDrawUsage); params.setUsage(DynamicDrawUsage); }
  g.setAttribute('aImpOrigin', origin);
  g.setAttribute('aImpParams', params);
  return g;
}

/**
 * Each view's covered rectangle in its own frame, [u0, v0, u1, v1] over [0, 1] (bottom-first
 * rows), as a grid x grid RGBA8 texture (frame (i, j) at texel (i, j)), rounded outward. The
 * horizon forest's impostors shrink their quad to the union of their three views' rectangles.
 */
export function frameCoverRects(albedoLevel0, side, grid, frameSize, cutoff = BAKE_ALPHA_TEST) {
  const out = new Uint8Array(grid * grid * 4);
  const cut = Math.ceil(cutoff * 255);
  for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++) {
    let x0 = frameSize, y0 = frameSize, x1 = -1, y1 = -1;
    for (let y = 0; y < frameSize; y++) {
      const row = ((j * frameSize + y) * side + i * frameSize) * 4;
      for (let x = 0; x < frameSize; x++) {
        if (albedoLevel0[row + x * 4 + 3] < cut) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    const o = (j * grid + i) * 4;
    if (x1 < 0) { out[o] = out[o + 1] = 128; out[o + 2] = out[o + 3] = 128; continue; } // an empty view: a point
    out[o] = Math.floor((x0 / frameSize) * 255); out[o + 1] = Math.floor((y0 / frameSize) * 255);
    out[o + 2] = Math.ceil(((x1 + 1) / frameSize) * 255); out[o + 3] = Math.ceil(((y1 + 1) / frameSize) * 255);
  }
  const t = new DataTexture(out, grid, grid, RGBAFormat, UnsignedByteType);
  t.colorSpace = NoColorSpace;
  t.magFilter = t.minFilter = NearestFilter;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.flipY = false;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

function dataTexture(bytes, size, srgb) {
  const t = new DataTexture(bytes, size, size, RGBAFormat, UnsignedByteType);
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.magFilter = LinearFilter; t.minFilter = LinearFilter;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

/**
 * The BB level from a bake (bakeImpostorAtlas's result, from the worker or the
 * main thread): a Group holding one impostor Mesh, flagged like the crossed
 * cards were (userData.lodName 'BB', isBillboard) plus isImpostor.
 * @param {object} bake
 * @param {object} [opts]  name, lodName, transmit, selfShadowFloor, roughness, windWeight, canopy (tree-frame canopy origin)
 */
export function createImpostor(bake, opts = {}) {
  const { grid, frameSize, side, center, radius, height } = bake;
  const albedo = mipChainTexture(bake.albedo, { srgb: true, anisotropy: 1 });
  const nd = mipChainTexture(bake.nd, { srgb: false, anisotropy: 1 });
  for (const t of [albedo, nd]) t.wrapS = t.wrapT = ClampToEdgeWrapping;
  const transmit = opts.transmit ?? TRANSMIT;
  const roughness = opts.roughness ?? 0.85;
  const params = {
    grid, frameSize, center, radius, height, canopy: opts.canopy, transmit, roughness, windWeight: opts.windWeight,
    selfShadowFloor: opts.selfShadowFloor, limbs: opts.limbs, light: opts.light,
    opacity: bake.opacity ?? 0.5,
  };
  const { material, uniforms, nodes } = makeImpostorMaterial({ albedo, nd }, params);
  const bandMats = new Map(); // band uniforms -> { full, cheap } material variants (horizon forest)
  let rects = null;           // per-view covered rectangles (frameCoverRects), made with the first band variant
  const geometry = impostorGeometry(1);
  geometry.boundingSphere = new Sphere(new Vector3(...center), radius * 1.05);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'impostor';
  mesh.castShadow = true;    // the hero's shadow must not vanish at the last switch
  mesh.receiveShadow = true; // received at each pixel's surface point, not the quad
  const group = new Group();
  group.name = `${(opts.name ?? 'tree').replace(/\s+/g, '_')}_${opts.lodName ?? 'LOD3'}`;
  group.userData.lodName = 'BB';
  group.userData.isBillboard = true;
  group.userData.isImpostor = true;
  group.add(mesh);

  const grove = new Set();
  const handle = {
    grid, frameSize, side, center, radius, height, material, uniforms, nodes, textures: { albedo, nd },
    options: { ...opts, transmit, roughness }, // what it was made with: the engine pack bakes its own from the same (engine-pack.js)
    bakeStats: bake.stats ?? null,
    opacity: bake.opacity ?? 0.5, // crownOpacity: the far sun stand-in's density
    gpuBytes: [bake.albedo, bake.nd].reduce((n, lv) => n + lv.reduce((m, l) => m + l.data.length, 0), 0),
    /**
     * A grove bucket: an InstancedMesh of `capacity` trees sharing this impostor's
     * material. `tint` 0 when the grove's near rung draws its foliage untinted
     * (rosettes share the hero's own material there).
     */
    makeInstances(capacity, { tint = 1 } = {}) {
      const g = impostorGeometry(capacity);
      g.userData.impostorInstances = true;
      const im = new InstancedMesh(g, material, capacity);
      im.name = 'impostor_grove';
      im.count = 0;
      im.frustumCulled = false; // counts churn with the camera
      im.castShadow = true;
      im.receiveShadow = true;
      const o = g.attributes.aImpOrigin, p = g.attributes.aImpParams;
      // slot i: tree base (world), uniform scale, yaw; grove trees take the tint,
      // the far analytic sun term and one wind phase per tree (as their LOD2 does)
      im.userData.setSlot = (i, x, y, z, s, yaw) => { o.setXYZW(i, x, y, z, s); p.setXYZW(i, yaw, 1, tint, 1); };
      im.userData.commit = (n) => {
        im.count = n;
        for (const a of [o, p]) { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * 4); a.needsUpdate = true; } }
      };
      grove.add(im);
      return im;
    },
    /**
     * A horizon-forest bucket (horizon-forest.js): like makeInstances, plus the band logic
     * (impostor-material.js p.bands: `bands` = forestBandUniforms, shared by the forest)
     * and each tree's rank (aImpBand). `cheap` = the variant for trees past the shadow map:
     * no per-pixel depth, no received or cast shadow. The variant takes this bake's
     * calibrated density gain (and the full one its calibrated tone).
     */
    makeBandInstances(capacity, { bands, cheap = false, tint = 1 } = {}) {
      let set = bandMats.get(bands);
      if (!set) { set = {}; bandMats.set(bands, set); }
      const key = cheap ? 'cheap' : 'full';
      if (!rects) rects = frameCoverRects(bake.albedo[0].data, side, grid, frameSize);
      if (!set[key]) {
        set[key] = makeImpostorMaterial({ albedo, nd, rects }, { ...params, bands, cheap });
        set[key].uniforms.uCoverGain.value = uniforms.uCoverGain.value;
        // and whether its leaves keep their own roughness near the switch (calibrateImpostorTone may widen it)
        set[key].uniforms.uLeafRoughness.value = uniforms.uLeafRoughness.value;
        // the calibrated tone too, for the trees inside the shadow map (the cheap variant past it is lit by the
        // crown-sphere sun share, matched to LOD0 under its real shadow on its own: farSunParams)
        if (!cheap) {
          set[key].uniforms.uTone.value.copy(uniforms.uTone.value);
          set[key].uniforms.uToneEnd.value.copy(uniforms.uToneEnd.value);
        }
      }
      const g = impostorGeometry(capacity);
      const rank = new InstancedBufferAttribute(new Float32Array(capacity), 1);
      if (capacity > 1) rank.setUsage(DynamicDrawUsage);
      g.setAttribute('aImpBand', rank);
      g.userData.impostorInstances = true;
      const im = new InstancedMesh(g, set[key].material, capacity);
      im.name = cheap ? 'impostor_forest_far' : 'impostor_forest';
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = !cheap;
      im.receiveShadow = !cheap;
      const o = g.attributes.aImpOrigin, p = g.attributes.aImpParams;
      im.userData.arrays = { origin: o.array, params: p.array, rank: rank.array, tint };
      im.userData.commit = (n) => {
        im.count = n;
        for (const a of [o, p, rank]) { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
      };
      im.userData.bandMaterial = set[key];
      grove.add(im);
      return im;
    },
    /** Two crossed cards (the +z and +x views) + the whole atlas, for the glTF export. */
    exportFallback() { return buildExportFallback(handle, bake, group.name, transmit, roughness); },
    dispose() {
      albedo.dispose(); nd.dispose(); material.dispose(); geometry.dispose();
      for (const im of grove) { im.geometry.dispose(); im.dispose(); }
      grove.clear();
      for (const set of bandMats.values()) for (const v of Object.values(set)) v.material.dispose();
      bandMats.clear();
      rects?.dispose();
    },
  };
  IMPOSTORS.set(group, handle);
  return group;
}

/**
 * Bake + assemble on the given renderer in one call (no worker). Caller must
 * pause its animation loop while this runs — it re-targets the renderer.
 * @returns {Promise<Group>} the BB level, named for export as `<Species>_LOD3`
 */
export async function bakeImpostor(renderer, sourceGroup, opts = {}) {
  const bake = await bakeImpostorAtlas(renderer, meshesOf(sourceGroup), {
    grid: opts.grid, frameSize: opts.frameSize, supersample: opts.supersample, onProgress: opts.onProgress, yield: opts.yield,
  });
  return createImpostor(bake, opts);
}

// A level's visible meshes (the level itself may be LOD-hidden right now) in the level's own frame, new ones on the same
// geometries, materials and instance matrices. clone() would copy userData through JSON, where the dichotomous builder
// keeps its meshes: seconds of serialising.
function meshesOf(level) {
  const out = new Group(), toLevel = new Matrix4();
  level.updateMatrixWorld(true);
  toLevel.copy(level.matrixWorld).invert();
  for (const child of level.children) child.traverseVisible((m) => {
    if (!m.isMesh || (m.isInstancedMesh && !m.count)) return; // (nothing to copy: a buffer of nothing is an error)
    const copy = m.isInstancedMesh ? new InstancedMesh(m.geometry, m.material, 0) : new Mesh(m.geometry, m.material);
    if (m.isInstancedMesh) { copy.instanceMatrix = m.instanceMatrix; copy.instanceColor = m.instanceColor; copy.count = m.count; }
    copy.applyMatrix4(toLevel.clone().multiply(m.matrixWorld));
    copy.frustumCulled = false;
    out.add(copy);
  });
  return out;
}

/** Dispose a BB level's impostor (textures, material, its grove buckets). */
export function disposeBillboard(group) {
  impostorOf(group)?.dispose();
}

/** How many lines high the picture is that the levels are matched for: the renderer's own, but no fewer than a small screen has (without a page a renderer stands on a canvas of a few pixels). */
const linesOf = (renderer, o) => o.canvasHeight ?? Math.max(720, renderer.getDrawingBufferSize(new Vector2()).y);

/**
 * Match the impostor's density to the rung it replaces, at the switch. The views
 * hold LOD0 at about the switch's scale, but LOD2 does not always look like LOD0
 * there (the white oak's LOD2 covers ~0.7 of LOD0's pixels at its switch). So: from
 * `directions` cameras at `distance` (the app's fov and pixel density), sum how much
 * of each pixel the rung covers (4x MSAA, its alpha cut drawn as coverage only; to
 * count each half covered pixel as a whole one made the far picture of a fern a
 * quarter too dense, for few of a fine leaf's pixels are ever full) and sum the
 * impostor's coverage over its pixels (a pixel keeps its texel where coverage x gain
 * beats a uniform threshold, so that sum is how many it keeps), then set uCoverGain
 * so the two match, and uNearDist to `distance`: the material applies the gain at
 * the switch and eases it to 1 (LOD0's density) over a quarter of that distance
 * past it. One gain per bake; the content stays LOD0's. The rung renders as a clone
 * with coverage-only materials (the live tree never flashes) and the impostor at the
 * tree's transform, so the caller's loop may keep running between the readbacks.
 * @param {object} o  { rung: the last mesh LOD's Object3D, tree: the LOD, distance, fov=50, canvasHeight }
 * @returns {Promise<{gain:number, rungPx:number, impostorPx:number, size:number, distance:number}|null>}
 */
export const calibrateImpostorCoverage = (...what) => stilled(() => measureImpostorCoverage(...what));
async function measureImpostorCoverage(renderer, group, o) {
  const h = impostorOf(group);
  if (!h || !o?.rung || !o?.tree || !(o.distance > 0)) return null;
  const { rung, tree, distance } = o;
  const fov = o.fov ?? 50;
  const canvasH = linesOf(renderer, o);
  tree.updateMatrixWorld(true);
  const pos = new Vector3(), quat = new Quaternion(), scl = new Vector3();
  tree.matrixWorld.decompose(pos, quat, scl);
  const prevT = { p: group.position.clone(), q: group.quaternion.clone(), s: group.scale.clone() };
  group.position.copy(pos); group.quaternion.copy(quat); group.scale.copy(scl);
  group.updateMatrixWorld(true);
  const C = new Vector3(...h.center).applyMatrix4(tree.matrixWorld);
  const R = h.radius * scl.x;
  // a square view just holding the sphere, at the app's pixel density at this distance
  const half = Math.atan((1.05 * R) / distance);
  const size = Math.max(32, Math.min(512, Math.round((canvasH * Math.tan(half)) / Math.tan((fov * Math.PI) / 360))));
  const cam = new PerspectiveCamera((2 * half * 180) / Math.PI, 1, Math.max(0.05, distance - 2 * R), distance + 2 * R);
  const rt = new RenderTarget(size, size, { samples: 4 });
  const mesh = group.children.find((c) => c.isMesh);
  // the rung where it stands, every mesh drawing its own alpha cut as opaque white: new
  // meshes on its geometry (a clone() would JSON-copy userData, where the dichotomous
  // builder keeps mesh references), each with its own copy of the instance matrices
  rung.updateMatrixWorld(true);
  const probeRung = new Group();
  const cuts = new Map();
  rung.traverse((m) => {
    if (!m.isMesh || (m.isInstancedMesh && !m.count)) return;
    if (!cuts.has(m.material)) cuts.set(m.material, whiteCutout(m.material));
    const pm = m.isInstancedMesh ? new InstancedMesh(m.geometry, cuts.get(m.material), m.count) : new Mesh(m.geometry, cuts.get(m.material));
    if (m.isInstancedMesh) pm.instanceMatrix.array.set(m.instanceMatrix.array.subarray(0, m.count * 16));
    m.matrixWorld.decompose(pm.position, pm.quaternion, pm.scale);
    pm.frustumCulled = false;
    probeRung.add(pm);
  });
  probeRung.updateMatrixWorld(true);
  const probe = new MeshBasicNodeMaterial({ side: DoubleSide });
  probe.positionNode = h.material.positionNode;
  probe.colorNode = vec4(h.nodes.coverRaw.clamp(0, 1), 0, 0, 1);
  const lit = mesh.material;
  // (the wind keeps running: the host's frames go on between these renders)
  const prev = { rt: renderer.getRenderTarget(), color: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha() };
  let impostorPx = 0;
  let rungPx = 0;
  try {
    renderer.setClearColor(0x000000, 0);
    // four cameras round the horizon, two raised ones
    for (const [az, elDeg] of o.directions ?? [[20, 10], [110, 10], [200, 10], [290, 10], [65, 40], [245, 70]]) {
      const a = (az * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
      cam.position.set(C.x + Math.cos(a) * Math.cos(el) * distance, C.y + Math.sin(el) * distance, C.z + Math.sin(a) * Math.cos(el) * distance);
      cam.lookAt(C);
      cam.updateMatrixWorld();
      renderer.setRenderTarget(rt);
      renderer.render(probeRung, cam);
      const a1 = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, size, size);
      for (let i = 0; i < size * size * 4; i += 4) rungPx += a1[i] / 255;
      mesh.material = probe;
      renderer.setRenderTarget(rt);
      renderer.render(group, cam);
      mesh.material = lit;
      const a2 = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, size, size);
      // a pixel keeps its texel where coverage x gain beats a uniform threshold: its expected
      // share is the coverage itself
      for (let i = 0; i < size * size * 4; i += 4) if (a2[i + 3] > 0) impostorPx += a2[i] / 255;
    }
  } finally {
    mesh.material = lit;
    probe.dispose();
    for (const m of cuts.values()) m.dispose();
    for (const m of probeRung.children) if (m.isInstancedMesh) m.dispose(); // its own instance matrices only
    rt.dispose();
    renderer.setRenderTarget(prev.rt);
    renderer.setClearColor(prev.color, prev.alpha);
    group.position.copy(prevT.p); group.quaternion.copy(prevT.q); group.scale.copy(prevT.s);
    group.updateMatrixWorld(true);
  }
  if (!rungPx || !(impostorPx > 0)) return null;
  // the gain that covers as many pixels as the rung at the switch. It thins (or thickens) the
  // impostor evenly, texel by texel, and only at the switch: the material eases it to 1 (LOD0's
  // own density) over a quarter of the switch distance past it (uNearDist = this distance)
  // o.minGain (a species' impostorMinGain): a solid plant (a cactus) has nothing to thin: its impostor, baked from LOD0,
  // carries a fringe of spines its LOD2 lacks, and a gain below 1 punched holes through the opaque body.
  const gain = Math.min(1.5, Math.max(o.minGain ?? 0.5, rungPx / impostorPx));
  h.uniforms.uCoverGain.value = gain;
  h.uniforms.uNearDist.value = distance;
  h.calibration = { gain, rungPx, impostorPx: Math.round(impostorPx), size, distance };
  return h.calibration;
}

// A frame of its own for a shot. three draws a light's shadow map once a frame, whoever asks, and only its animation loop
// counts the frames: of two plants measured within one frame, or with the loop paused for an export, the second stood in the
// first one's shadow, and the first in none or in an old one (the tone read 0.2 instead of 1 from the first cameras).
async function nextFrame(renderer) {
  const frame = renderer._nodes?.nodeFrame;
  if (frame) frame.frameId++; else await new Promise((done) => requestAnimationFrame(done));
}

// The tone calibration's lights: one standing copy of each of the scene's lights. three keys a material's lighting
// by its lights' ids, so fresh copies at every bake rebuilt every pipeline they lit (about a second a bake). Each
// call syncs a copy to its source (colour, intensity, shadow settings, direction), a directional one aimed through
// the plant's crown centre C; the shadow maps are freed after each calibration and drawn again at the next.
const TONE_RIG = { lit: null, plain: null, pairs: new Map() };
function syncToneLights(scene, C, distance) {
  if (!TONE_RIG.lit) { TONE_RIG.lit = new Scene(); TONE_RIG.plain = new Scene(); }
  const { lit, pairs } = TONE_RIG;
  lit.environment = scene.environment ?? null;
  if (scene.environmentIntensity != null) lit.environmentIntensity = scene.environmentIntensity;
  scene.updateMatrixWorld(true);
  const seen = new Set();
  scene.traverseVisible((l) => {
    if (!l.isLight) return;
    seen.add(l);
    let c = pairs.get(l);
    if (!c || c.type !== l.type) {
      if (c) { lit.remove(c); if (c.target) lit.remove(c.target); }
      c = l.clone(false);
      pairs.set(l, c);
      lit.add(c);
      if (c.target) lit.add(c.target);
    }
    c.color.copy(l.color);
    c.intensity = l.intensity;
    if (l.groundColor) c.groundColor.copy(l.groundColor);
    for (const k of ['distance', 'decay', 'angle', 'penumbra']) if (k in l) c[k] = l[k];
    c.castShadow = l.castShadow;
    if (l.shadow && c.shadow) {
      c.shadow.bias = l.shadow.bias; c.shadow.normalBias = l.shadow.normalBias; c.shadow.radius = l.shadow.radius;
      c.shadow.mapSize.copy(l.shadow.mapSize);
      const sc = c.shadow.camera, lc = l.shadow.camera;
      for (const k of ['left', 'right', 'top', 'bottom', 'near', 'far', 'fov', 'aspect', 'zoom']) if (k in lc) sc[k] = lc[k];
      sc.updateProjectionMatrix();
      l.shadow.shadowNode?.fit?.(c.shadow, distance); // (seen from there through the fine map: close-shadow.js)
    }
    c.position.setFromMatrixPosition(l.matrixWorld);
    if (l.target) {
      const dir = c.position.clone().sub(new Vector3().setFromMatrixPosition(l.target.matrixWorld));
      c.target.position.copy(C);
      c.position.copy(C).add(dir);
      c.target.updateMatrixWorld(true);
    }
    c.updateMatrixWorld(true);
  });
  for (const [l, c] of pairs) if (!seen.has(l)) { lit.remove(c); if (c.target) lit.remove(c.target); pairs.delete(l); }
  return { lit, plain: TONE_RIG.plain, lights: [...pairs.values()] };
}

// The tone curve (its knots, toneAt) lives with the materials that read it (impostor-material.js).
export { TONE_KNOTS, toneAt };

/** A tone's values at TONE_KNOTS, from its uniforms ({ uTone: vec4, uToneEnd: vec2 }). */
export function toneKnotsOf(tone) {
  const T = tone.uTone.value, E = tone.uToneEnd.value;
  return [T.x, T.y, T.z, T.w, E.x, E.y];
}
/** Set a tone's uniforms to the values `k` at TONE_KNOTS. */
export function setToneKnots(tone, k) {
  tone.uTone.value.set(k[0], k[1], k[2], k[3]);
  tone.uToneEnd.value.set(k[4], k[5]);
}

/**
 * The impostor's tone as a function of c, the cosine between the sun and the viewer seen from the crown's centre,
 * through the calibration cameras' matching tones `pts` ([{ c, r }]): cameras at about the same cosine averaged
 * (within 0.05), then the line through the neighbouring cameras read at each knot, held flat past the outermost
 * ones. The tone is flat from the sun behind the viewer to well past beside it and climbs steeply against it (the
 * rung's backlight), which no low-order curve through the cameras followed.
 * @returns {number[]} the values at TONE_KNOTS, each within 0.35 to 2.5
 */
export function fitTone(pts) {
  if (!pts.length) return TONE_KNOTS.map(() => 1);
  const sorted = [...pts].sort((a, b) => a.c - b.c);
  const groups = [];
  for (const p of sorted) {
    const g = groups[groups.length - 1];
    if (g && p.c - g.c0 <= 0.05) { g.cs.push(p.c); g.rs.push(p.r); } else groups.push({ c0: p.c, cs: [p.c], rs: [p.r] });
  }
  const at = groups.map((g) => ({ c: g.cs.reduce((s, v) => s + v, 0) / g.cs.length, r: g.rs.reduce((s, v) => s + v, 0) / g.rs.length }));
  return TONE_KNOTS.map((k) => {
    let v;
    if (k <= at[0].c) v = at[0].r;
    else if (k >= at[at.length - 1].c) v = at[at.length - 1].r;
    else {
      let j = 0;
      while (at[j + 1].c < k) j++;
      const a = at[j], b = at[j + 1];
      v = a.r + ((b.r - a.r) * (k - a.c)) / (b.c - a.c);
    }
    // (the back-lit olive and hornbeam need 2.2; the weeping willow's sheets against the sun 0.44)
    return Math.min(2.5, Math.max(0.35, v));
  });
}

/**
 * Match the impostor's lit colour to the rung it replaces, at the switch, under the
 * scene's own light. Its density is the rung's already (calibrateImpostorCoverage);
 * its tone was not: one reconstructed surface per pixel casts and receives less of
 * the crown's own shadow than LOD0's layers of leaves do (LOD0 lit under the
 * impostor's shadow map read 1.10-1.72x its own luminance, the impostor under LOD0's
 * map 0.83-1.03), so it read 1.1-1.7x as bright as LOD0 at the switch. So: copies of
 * the scene's lights (syncToneLights: a directional light aimed through this crown,
 * its shadow map the scene's own size, bias and frustum) light the rung and then the
 * impostor from the coverage calibration's cameras, and each is drawn white through
 * its own alpha as well; a crown's mean lit colour is its lit sum over its white one
 * (both resolved over the same 4x MSAA samples, on black). The ratio, rung over
 * impostor, depends on where the viewer stands against the sun (the ash's 0.76-0.83
 * from the sun behind the viewer to 60 degrees past beside it, 1.53 against it), so
 * the cameras stand round the sun's azimuth, closer together against it, and the
 * tone is a piecewise-linear curve in c, the cosine between the sun and the camera
 * seen from the crown's centre, through their ratios (fitTone: uTone, uToneEnd); the
 * material reads it per tree, within 0.5 to 2.5. It holds at every distance (the bias
 * is the impostor's own shading, not the switch's). Run after
 * calibrateImpostorCoverage.
 * @param {object} o  { rung, tree, distance, scene: whose lights (and environment) light the plant, fov=50,
 *   canvasHeight, directions }
 * @returns {Promise<{tone:number[], perCamera:number[][], rungLum:number, impostorLum:number, ms:number, passMs:object}|null>}
 */
export const calibrateImpostorTone = (...what) => stilled(() => measureImpostorTone(...what));
async function measureImpostorTone(renderer, group, o) {
  const h = impostorOf(group);
  if (!h || !h.uniforms.uTone || !h.uniforms.uToneEnd || !h.nodes.alpha || !o?.rung || !o?.tree || !o?.scene || !(o.distance > 0)) return null;
  const { rung, tree } = o;
  tree.updateMatrixWorld(true);
  const pos = new Vector3(), quat = new Quaternion(), scl = new Vector3();
  tree.matrixWorld.decompose(pos, quat, scl);
  // the impostor at the tree's transform: its own material, and white through the same alpha (alpha to coverage)
  const mesh = group.children.find((c) => c.isMesh);
  const white = new MeshBasicNodeMaterial({ side: DoubleSide });
  white.positionNode = h.material.positionNode;
  white.colorNode = vec4(1, 1, 1, h.nodes.alpha);
  white.maskNode = h.nodes.alpha.greaterThan(0);
  white.alphaTest = 0;
  white.alphaToCoverage = true;
  const impAs = (mat, shadows) => {
    const m = new Mesh(mesh.geometry, mat);
    m.position.copy(pos); m.quaternion.copy(quat); m.scale.copy(scl);
    m.castShadow = m.receiveShadow = shadows;
    m.frustumCulled = false;
    return m;
  };
  const reference = rungProbes(rung);
  const tone = { uTone: h.uniforms.uTone, uToneEnd: h.uniforms.uToneEnd };
  const lit = impAs(h.material, true), whiteMesh = impAs(white, false);
  const measure = () => measureTone(renderer, {
    ...o, C: new Vector3(...h.center).applyMatrix4(tree.matrixWorld), R: h.radius * scl.x,
    reference, subject: { lit, white: whiteMesh }, was: toneKnotsOf(tone), tone,
  });
  try {
    let m = await measure();
    if (!m) return null;
    setToneKnots(tone, m.knots);
    // Near the switch the impostor shades at its leaves' own roughness (impostor-material.js: the widening by the
    // level read), and the glints catch the sun as LOD0's do. On some crowns, against the sun, they catch it as a
    // sheet the rung doesn't: the light the tone does not scale outshines the rung by itself, and a camera's tone
    // falls under 0.5 (the ash's, the pine's below 0). Those widen the roughness they keep there,
    // by the least share (a half, three quarters, all of it: the widened roughness at every level) that brings every
    // camera against the sun over 0.5, the tone measured again at each.
    const LR = h.uniforms.uLeafRoughness, WR = h.uniforms.uRoughness;
    const sheet = (mm) => mm.perCamera.some(([c, r]) => c < 0 && r < 0.5);
    let widened = 0;
    if (LR && WR && LR.value < WR.value && sheet(m)) {
      const r0 = LR.value, rw = WR.value;
      for (const share of [0.5, 0.75, 1]) {
        LR.value = Math.sqrt(r0 * r0 + share * (rw * rw - r0 * r0));
        const m2 = await measure();
        if (!m2) break;
        m = m2;
        widened = share;
        setToneKnots(tone, m.knots);
        if (!sheet(m)) break;
      }
    }
    h.toneCalibration = { tone: m.knots, whole: m.whole, perCamera: m.perCamera, fixed: m.fixed, widened, rungLum: m.referenceLum, impostorLum: m.subjectLum, ms: m.ms, passMs: m.passMs };
    return h.toneCalibration;
  } finally {
    white.dispose();
    reference.dispose();
  }
}

// A rung where it stands, as the tone measurement draws it: lit with its own materials, and white through its own
// cut (new meshes on its geometry, each with its own copy of the instance matrices, as in calibrateImpostorCoverage).
function rungProbes(rung) {
  rung.updateMatrixWorld(true);
  const cuts = new Map();
  const as = (white) => {
    const g = new Group();
    rung.traverse((m) => {
      if (!m.isMesh || (m.isInstancedMesh && !m.count)) return;
      let mat = m.material;
      if (white) {
        if (!cuts.has(m.material)) cuts.set(m.material, whiteCutout(m.material));
        mat = cuts.get(m.material);
      }
      const pm = m.isInstancedMesh ? new InstancedMesh(m.geometry, mat, m.count) : new Mesh(m.geometry, mat);
      if (m.isInstancedMesh) {
        pm.instanceMatrix.array.set(m.instanceMatrix.array.subarray(0, m.count * 16));
        if (m.instanceColor) pm.instanceColor = m.instanceColor;
      }
      m.matrixWorld.decompose(pm.position, pm.quaternion, pm.scale);
      pm.castShadow = m.castShadow; pm.receiveShadow = m.receiveShadow;
      pm.frustumCulled = false;
      g.add(pm);
    });
    return g;
  };
  const lit = as(false), white = as(true);
  return {
    lit, white,
    dispose() {
      for (const m of cuts.values()) m.dispose();
      for (const g of [lit, white]) for (const m of g.children) if (m.isInstancedMesh) m.dispose();
    },
  };
}

/**
 * One camera's matching tone: the tone that puts a subject's mean lit colour at a reference's. `rl`, `rw`: the
 * reference's lit and white sums; `sl`, `sw`: the subject's, drawn at tone `w`; `S`: the subject's lit sum at tone 0,
 * the part of its light the tone does not scale (left out: all of it scales). The subject's lit sum that matches is
 * the reference's colour over the subject's coverage; S of it stands, the rest (sl - S at tone w) scales.
 * @returns {{r:number, fixed:number}}  the tone, and S's share of the subject's light (0 when it is not known)
 */
export function matchTone(rl, rw, sl, sw, w, S) {
  const match = (rl / rw) * sw;
  if (S >= 0 && sl - S > 1e-3 * sl) return { r: ((match - S) * w) / (sl - S), fixed: S / sl };
  return { r: (match / sl) * w, fixed: 0 };
}

/**
 * The tone measurement both rungs' calibrations share. `reference` and `subject` are { lit, white } pairs of
 * Object3Ds standing where the plant stands; each is drawn lit by copies of the scene's lights (syncToneLights) and
 * white through its own alpha, from cameras round the sun's azimuth at `distance` (centre C, radius R, the viewer's
 * fov and pixel density). Per camera the subject's tone that matches puts its mean lit colour (lit sum over white
 * sum, both resolved over the same 4x MSAA samples on black) at the reference's. Not all of the subject's light
 * scales with its tone (`o.tone`, its { uTone, uToneEnd }): the subject is drawn lit a second time with its tone at
 * 0, and that part (S, the specular and whatever else the tone does not multiply) stands, the rest (its lit sum less
 * S, drawn at `was`, values at TONE_KNOTS) scales. Against the sun S was 36-45 % of a card rung's light, and a tone
 * solved as if all of it scaled left the cards 8-14 % brighter than LOD0's leaves. fitTone draws the curve.
 * @returns {Promise<{knots:number[], perCamera:number[][], fixed:number[], referenceLum:number, subjectLum:number, ms:number, passMs:object}|null>}
 */
async function measureTone(renderer, o) {
  const t0 = now();
  const { C, R, distance, scene, reference, subject, was } = o;
  const fov = o.fov ?? 50;
  const canvasH = linesOf(renderer, o);
  const half = Math.atan((1.05 * R) / distance);
  const size = Math.max(32, Math.min(512, Math.round((canvasH * Math.tan(half)) / Math.tan((fov * Math.PI) / 360))));
  const cam = new PerspectiveCamera((2 * half * 180) / Math.PI, 1, Math.max(0.05, distance - 2 * R), distance + 2 * R);
  // the lit shots in half float (the sun's light runs past 1), the white ones in RGBA8 (the coverage calibration's
  // cutouts, so their pipelines are already built)
  const rt = new RenderTarget(size, size, { samples: 4, type: HalfFloatType });
  const rtWhite = new RenderTarget(size, size, { samples: 4 });
  // the plant's materials write the scene pass's MRT (output, normal, aomask: mrtNode), matched to a target's textures
  // by name: this target's one texture takes `output` (an unnamed one matched nothing, and their pipelines failed)
  rt.texture.name = 'output';
  // the scene's lights, copied (a light is in one scene at a time, and the host's frames go on between these renders)
  const { lit, plain, lights } = syncToneLights(scene, C, distance);
  for (const g of [reference.lit, reference.white, subject.lit, subject.white]) g.updateMatrixWorld(true);
  // linear luminance summed over a readback (rows padded to 256 bytes): half floats, or bytes over 255
  const rowElems = (Math.ceil((size * 8) / 256) * 256) / 2, rowBytes = Math.ceil((size * 4) / 256) * 256;
  const lumSum = (px, isHalf) => {
    let s = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0, i = y * (isHalf ? rowElems : rowBytes); x < size; x++, i += 4) {
        s += isHalf
          ? 0.2126 * halfToFloat(px[i]) + 0.7152 * halfToFloat(px[i + 1]) + 0.0722 * halfToFloat(px[i + 2])
          : (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
      }
    }
    return s;
  };
  const prev = { rt: renderer.getRenderTarget(), color: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha() };
  // the cameras round the sun's azimuth (the sun behind the viewer, beside, against it: the tone depends on that),
  // low as the viewer of a far tree mostly is, a second ring higher with the sun behind and against the viewer (the
  // same cosine to the sun from higher up shows more of the crown's lit top and less of its shaded underside), and one
  // raised beside it; without a sun, the coverage calibration's six
  const sun = lights.find((l) => l.isDirectionalLight);
  const toSun = sun ? sun.position.clone().sub(sun.target.position).normalize() : null;
  // (the materials' tones and the far picture's shade go by this uniform; a page that is not the app may never have set it)
  const told = sunDirectionUniform.value.clone(); if (toSun) sunDirectionUniform.value.copy(toSun);
  const sunAz = toSun ? (Math.atan2(toSun.z, toSun.x) * 180) / Math.PI : 0;
  // Straight against the sun a viewer on the ground looks only when it stands low: with the scene's sun 38 degrees up no camera came nearer than 130 degrees, and what lies beyond was a guess that left every crown
  // too dark before an evening sun (the coconut palm 0.75, pine and persimmon 0.81). So three more look into the same sun brought down to 10 degrees.
  const toLow = toSun && toSun.y > 0.27 ? new Vector3(Math.cos((sunAz * Math.PI) / 180) * 0.985, 0.174, Math.sin((sunAz * Math.PI) / 180) * 0.985).normalize() : null, sunFar = sun ? sun.position.distanceTo(sun.target.position) : 0;
  const stand = (to) => { sun.position.copy(sun.target.position).addScaledVector(to, sunFar); sun.updateMatrixWorld(true); sunDirectionUniform.value.copy(to); if (sun.castShadow && sun.shadow) sun.shadow.needsUpdate = true; };
  const dirs = o.directions ?? (toSun
    ? [[sunAz, 12], [sunAz + 60, 12], [sunAz + 120, 12], [sunAz + 150, 12], [sunAz + 180, 12], [sunAz + 210, 12],
      [sunAz + 240, 12], [sunAz + 300, 12], [sunAz + 90, 50],
      [sunAz, 24], [sunAz + 150, 24], [sunAz + 180, 24], [sunAz + 210, 24], ...(toLow ? [[sunAz + 180, 6, true], [sunAz + 150, 6, true], [sunAz + 210, 6, true]] : [])]
    : [[20, 10], [110, 10], [200, 10], [290, 10], [65, 40], [245, 70]]);
  const sums = { refLit: [], refWhite: [], subLit: [], subWhite: [], subZero: [] }; // per camera
  const shot = async (sc, obj, key, di) => {
    const isHalf = sc === lit, target = isHalf ? rt : rtWhite;
    await nextFrame(renderer);
    sc.add(obj);
    renderer.setRenderTarget(target);
    if (key === 'subZero') {
      // the subject's tone at 0 for one synchronous render and put back after it: the host's frames, which go on
      // between these shots, draw the same uniforms
      const keep = toneKnotsOf(o.tone);
      setToneKnots(o.tone, TONE_KNOTS.map(() => 0));
      try { renderer.render(sc, cam); } finally { setToneKnots(o.tone, keep); }
    } else {
      renderer.render(sc, cam);
    }
    sc.remove(obj);
    sums[key][di] = lumSum(await renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size), isHalf);
  };
  // each camera's cosine to the sun from the crown's centre (the first directional light), as the materials take it
  const cosSun = dirs.map(([az, elDeg, low]) => {
    const a = (az * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
    const v = new Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    return toSun ? v.dot(low ? toLow : toSun) : 0;
  });
  // one object at a time through every camera: its shadow map (the sun's view of it, whatever the camera) is drawn
  // once, at its first lit shot, not once a shot
  const shadowed = lights.filter((l) => l.castShadow && l.shadow);
  const pass = async (sc, obj, key) => {
    for (const l of shadowed) { l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; }
    let down = false;
    for (let di = 0; di < dirs.length; di++) {
      const [az, elDeg, low] = dirs[di];
      const a = (az * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
      if (low && !down) { stand(toLow); down = true; }
      cam.position.set(C.x + Math.cos(a) * Math.cos(el) * distance, C.y + Math.sin(el) * distance, C.z + Math.sin(a) * Math.cos(el) * distance);
      cam.lookAt(C);
      cam.updateMatrixWorld();
      await shot(sc, obj, key, di);
    }
    if (down) stand(toSun);
  };
  const passMs = {};
  try {
    renderer.setClearColor(0x000000, 0);
    const passes = [[lit, reference.lit, 'refLit'], [plain, reference.white, 'refWhite'], [lit, subject.lit, 'subLit'], [plain, subject.white, 'subWhite']];
    if (o.tone?.uTone && o.tone?.uToneEnd) passes.push([lit, subject.lit, 'subZero']);
    for (const [sc, obj, key] of passes) {
      const t = now();
      await pass(sc, obj, key);
      passMs[key] = Math.round(now() - t);
    }
  } finally {
    sunDirectionUniform.value.copy(told);
    for (const l of lights) l.shadow?.dispose?.(); // the shadow maps' memory (the lights stay: syncToneLights)
    rt.dispose(); rtWhite.dispose();
    renderer.setRenderTarget(prev.rt);
    renderer.setClearColor(prev.color, prev.alpha);
  }
  const pts = [];
  for (let di = 0; di < dirs.length; di++) {
    const rw = sums.refWhite[di], sw = sums.subWhite[di], sl = sums.subLit[di], rl = sums.refLit[di];
    if (!(rw > 0) || !(sw > 0) || !(sl > 0) || !(rl >= 0)) continue;
    const w = toneAt(was, cosSun[di]), S = sums.subZero[di] ?? 0;
    // `whole`: the factor on all of the subject's light, S included, that matches as well (for the engines: export-glb.js)
    pts.push({ c: cosSun[di], ...matchTone(rl, rw, sl, sw, w, sums.subZero[di]), whole: ((rl / rw) * sw) / (S + (sl - S) / w) });
  }
  if (!pts.length) return null;
  const sumOf = (k) => sums[k].reduce((s, v) => s + (v || 0), 0);
  return {
    knots: fitTone(pts), whole: fitTone(pts.map(({ c, whole }) => ({ c, r: whole }))), perCamera: pts.map((p) => [+p.c.toFixed(3), +p.r.toFixed(3)]), fixed: pts.map((p) => +p.fixed.toFixed(3)),
    referenceLum: sumOf('refLit') / sumOf('refWhite'), subjectLum: sumOf('subLit') / sumOf('subWhite'),
    // the subject's coverage over the reference's, per camera (their white sums)
    coverage: dirs.map((_, di) => +((sums.subWhite[di] || 0) / Math.max(1e-9, sums.refWhite[di] || 0)).toFixed(3)),
    ms: now() - t0, passMs,
  };
}

/**
 * Match the card rung's lit colour to LOD0's, under the scene's own light: the same measurement as the impostor's
 * (measureTone), LOD0 against LOD2 at LOD2's switch distance, the tone set on the twig cards' shared uniforms (every
 * card material of the set: branch-cards.js cardTone, so LOD1's inner twigs take it too and both switches close).
 * A card pictures its twig's leaves on one plane, lit by the crown's dome with one shadow over it all; against
 * LOD0's own leaves it read up to 1.22x as bright at the switch (the weeping willow's sheets; ash 1.14, horse
 * chestnut 1.11).
 * @param {object} o  { tree: the LOD, distance: LOD2's switch, scene, fov=50, canvasHeight, directions }
 * @returns {Promise<{tone:number[], perCamera:number[][], lod0Lum:number, cardsLum:number, ms:number, passMs:object}|null>}
 */
export const calibrateCardTone = (...what) => stilled(() => measureCardTone(...what));
async function measureCardTone(renderer, o) {
  const { tree, scene, distance } = o ?? {};
  if (!tree?.levels || !scene || !(distance > 0)) return null;
  const level = (n) => tree.levels.find((l) => l.object.userData?.lodName === n)?.object ?? null;
  const lod0 = fullPlant(tree), lod2 = level('LOD2');
  if (!lod0 || !lod2) return null;
  let tone = null;
  lod2.traverse((m) => { if (!tone && m.isMesh && m.material?.userData?.cardTone) tone = m.material.userData.cardTone; });
  if (!tone) return null;
  tree.updateMatrixWorld(true);
  const sphere = new Box3().setFromObject(lod0).getBoundingSphere(new Sphere());
  const reference = rungProbes(lod0), subject = rungProbes(lod2);
  try {
    const m = await measureTone(renderer, { ...o, C: sphere.center, R: sphere.radius, reference, subject, was: toneKnotsOf(tone), tone });
    if (!m) return null;
    setToneKnots(tone, m.knots);
    tone.calibration = { tone: m.knots, perCamera: m.perCamera, fixed: m.fixed, lod0Lum: m.referenceLum, cardsLum: m.subjectLum, coverage: m.coverage, ms: m.ms, passMs: m.passMs };
    return tone.calibration;
  } finally {
    reference.dispose();
    subject.dispose();
  }
}

/**
 * Match the card rung's coverage to LOD0's at the card switch: both drawn white through their own cut (rungProbes)
 * from six cameras round the plant and two above it at that distance with the viewer's fov and pixel density, and
 * the card set's coverage gain (branch-cards.js: the drawn cut falls by it, every card material of the rung and its
 * forest copies share it) bisected until the cards' white sum matches LOD0's. A card pictures its twig's leaves on
 * one plane: at the switch some sets covered 0.8 of LOD0's crown (it thinned, the limbs showing through: apple,
 * American sycamore, dogwood), the conifers' needle sprays up to 1.5x (the needles thickened into solid blades:
 * ponderosa pine). Run before the card tone and the impostor's calibrations, which measure the rung as it then draws.
 * @param {object} o  { tree: the LOD, distance: LOD2's switch, fov=50, canvasHeight, level: 'LOD2'; 'LOD1' matches, at LOD1's own switch, the pictures that only the nearer levels wear (a phone's twigs: branch-cards.js bakeCardSets) }
 * @returns {Promise<{gain:number, coverage:number, before:number, ms:number}|null>}
 */
export const calibrateCardCoverage = (...what) => stilled(() => measureCardCoverage(...what));
async function measureCardCoverage(renderer, o) {
  const { tree, distance } = o ?? {};
  if (!tree?.levels || !(distance > 0)) return null;
  const level = (n) => tree.levels.find((l) => l.object.userData?.lodName === n)?.object ?? null;
  const lod0 = fullPlant(tree), rung = level(o.level ?? 'LOD2');
  if (!lod0 || !rung) return null;
  const coversOf = (object) => { const covers = new Set(); object?.traverse((m) => { if (m.isMesh && m.material?.userData?.cardCover) covers.add(m.material.userData.cardCover); }); return covers; };
  const covers = coversOf(rung);
  if (o.level === 'LOD1') for (const u of coversOf(level('LOD2'))) covers.delete(u); // (matched at LOD2's switch already)
  if (!covers.size) return null;
  const t0 = now();
  tree.updateMatrixWorld(true);
  const sphere = new Box3().setFromObject(lod0).getBoundingSphere(new Sphere());
  const C = sphere.center, R = sphere.radius;
  const fov = o.fov ?? 50;
  const canvasH = linesOf(renderer, o);
  const half = Math.atan((1.05 * R) / distance);
  const size = Math.max(32, Math.min(512, Math.round((canvasH * Math.tan(half)) / Math.tan((fov * Math.PI) / 360))));
  const cam = new PerspectiveCamera((2 * half * 180) / Math.PI, 1, Math.max(0.05, distance - 2 * R), distance + 2 * R);
  const rt = new RenderTarget(size, size, { samples: 4 });
  if (!TONE_RIG.plain) { TONE_RIG.lit = new Scene(); TONE_RIG.plain = new Scene(); }
  const plain = TONE_RIG.plain;
  const dirs = [[20, 10], [80, 10], [140, 10], [200, 10], [260, 10], [320, 10], [50, 40], [230, 40]];
  const rowBytes = Math.ceil((size * 4) / 256) * 256;
  const reference = rungProbes(lod0), subject = rungProbes(rung);
  const prev = { rt: renderer.getRenderTarget(), color: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha() };
  // the white sum (coverage) of one rung from every camera
  const shoot = async (obj) => {
    obj.updateMatrixWorld(true);
    const out = [];
    for (const [az, elDeg] of dirs) {
      const a = (az * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
      cam.position.set(C.x + Math.cos(a) * Math.cos(el) * distance, C.y + Math.sin(el) * distance, C.z + Math.sin(a) * Math.cos(el) * distance);
      cam.lookAt(C); cam.updateMatrixWorld();
      plain.add(obj);
      renderer.setRenderTarget(rt);
      renderer.render(plain, cam);
      plain.remove(obj);
      const px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, size, size);
      let s = 0;
      for (let y = 0; y < size; y++) for (let x = 0, i = y * rowBytes; x < size; x++, i += 4) s += px[i];
      out.push(s / 255);
    }
    return out;
  };
  try {
    renderer.setClearColor(0x000000, 0);
    const ref = await shoot(reference.white);
    const ratio = async (g) => {
      for (const u of covers) u.value = g;
      const sub = await shoot(subject.white);
      let s = 0, n = 0;
      for (let i = 0; i < dirs.length; i++) if (ref[i] > 0) { s += sub[i] / ref[i]; n++; }
      return n ? s / n : 1;
    };
    const start = [...covers][0].value;
    const before = await ratio(start);
    // coverage rises with the gain: bisect its log between 0.4 and 8 (the cut from 0.88 down to 0.044) for a match
    // within ~1 % (nearer by no more than 2.5: beyond it one sees that the leaves swell)
    let lo = 0.4, hi = o.level === 'LOD1' ? 2.5 : 8;
    if (before < 1) lo = start; else hi = start;
    let r = before, g = start;
    for (let it = 0; it < 8 && Math.abs(r - 1) > 0.01; it++) {
      g = Math.sqrt(lo * hi);
      r = await ratio(g);
      if (r < 1) lo = g; else hi = g;
    }
    for (const u of covers) u.value = g;
    const result = { gain: +g.toFixed(3), coverage: +r.toFixed(3), before: +before.toFixed(3), ms: Math.round(now() - t0) };
    for (const u of covers) u.calibration = result;
    return result;
  } finally {
    renderer.setRenderTarget(prev.rt);
    renderer.setClearColor(prev.color, prev.alpha);
    rt.dispose();
    reference.dispose();
    subject.dispose();
  }
}

/**
 * The species' foliage roughness for the impostor: the foliage roughness map's
 * mean over the leaf's own coverage (green channel, as the leaf material reads
 * it), else the material's scalar. Measured once per bake.
 */
export function meanFoliageRoughness(assets) {
  const mat = assets?.leafMat ?? assets?.rosetteMat ?? assets?.spineMat ?? null;
  const fallback = mat?.roughnessMap ? 0.85 : (mat?.roughness ?? 0.85);
  const r = assets?.leafRoughness ? readTexturePixels(assets.leafRoughness) : null;
  const a = assets?.leafTexture ? readTexturePixels(assets.leafTexture) : null;
  if (!r) return fallback;
  let sum = 0, w = 0;
  const sameSize = a && a.width === r.width && a.height === r.height;
  for (let i = 0; i < r.width * r.height; i++) {
    const wt = sameSize ? a.data[i * 4 + 3] / 255 : 1;
    sum += (r.data[i * 4 + 1] / 255) * wt; w += wt;
  }
  return w > 0 ? Math.min(1, Math.max(0.3, (sum / w) * (mat?.roughnessMap ? mat.roughness : 1))) : fallback;
}

/**
 * The colour of the light through a plant's leaves, for its far picture (which holds only how much of it there is): the species' `transmit` times the mean of
 * its light-through picture over the pieces its leaves are cut from. (The picture is in colour, and beside leaves it may hold petals, fruit or another
 * month's leaves: a green creeper lit through in its October red.)
 */
export function lightThroughColour(species, assets) {
  if (species?.impostorLight?.color) return species.impostorLight.color;
  const f = species?.foliage, tr = f?.transmit ?? TRANSMIT, t = assets?.leafTranslucency ? readTexturePixels(assets.leafTranslucency) : null, a = assets?.leafTexture ? readTexturePixels(assets.leafTexture) : null;
  if (!t || !a) return tr;
  const pieces = (f?.pictures ?? []).filter((p) => p.uv && (p.share ?? 1) > 0), sum = [0, 0, 0], up = assets.leafTexture.flipY !== false, step = Math.max(1, Math.floor(t.width / 256));
  for (const { uv, share = 1 } of pieces.length ? pieces : [{ uv: f?.leafUV ?? [0, 0, 1, 1] }]) {
    const part = [0, 0, 0]; let n = 0;
    for (let y = 0; y < t.height; y += step) { const v = (y + 0.5) / t.height, w = up ? 1 - v : v; if (w < uv[1] || w > uv[3]) continue;
      for (let x = 0; x < t.width; x += step) { const u = (x + 0.5) / t.width; if (u < uv[0] || u > uv[2] || a.data[(Math.floor(v * a.height) * a.width + Math.floor(u * a.width)) * 4 + 3] < 128) continue;
        const i = (y * t.width + x) * 4; for (let k = 0; k < 3; k++) part[k] += t.data[i + k]; n++; } }
    if (n) for (let k = 0; k < 3; k++) sum[k] += (part[k] / n) * share;
  }
  return sum[1] > 0 ? tr.map((c, k) => (c * sum[k]) / Math.max(...sum)) : tr;
}

// ---- glTF export: two crossed cards from the impostor's own views ----------

const hidden = (obj, key, value) => Object.defineProperty(obj, key, { value, enumerable: false, configurable: true });

function buildExportFallback(handle, bake, name, transmit, roughness) {
  const { grid, frameSize: fs, side, center, radius } = handle;
  const A0 = bake.albedo[0].data, N0 = bake.nd[0].data;
  const lum = Math.max(1e-3, 0.2126 * transmit[0] + 0.7152 * transmit[1] + 0.0722 * transmit[2]);
  const disposables = [];
  const tex = (bytes, srgb) => { const t = dataTexture(bytes, fs, srgb); disposables.push(t); return t; };
  const card = ([i, j], label) => {
    const albedo = cropFrame(A0, side, fs, i, j);
    const nd = cropFrame(N0, side, fs, i, j);
    const normal = new Uint8Array(fs * fs * 4), trans = new Uint8Array(fs * fs * 4);
    const { right: rt, up: ut, fwd: ft } = frameBasis(frameDirection(i, j, grid));
    for (let p = 0; p < fs * fs * 4; p += 4) {
      // the tree-frame normal in the view's own space, which IS the card's tangent space
      // (x right, y up, z out of the card)
      const nt = hemiOctDecode((nd[p] / 255) * 2 - 1, (nd[p + 1] / 255) * 2 - 1);
      const n = [nt[0] * rt[0] + nt[1] * rt[1] + nt[2] * rt[2], nt[0] * ut[0] + nt[1] * ut[1] + nt[2] * ut[2], nt[0] * ft[0] + nt[1] * ft[1] + nt[2] * ft[2]];
      normal[p] = Math.round((n[0] * 0.5 + 0.5) * 255);
      normal[p + 1] = Math.round((n[1] * 0.5 + 0.5) * 255);
      normal[p + 2] = Math.round((Math.max(0, n[2]) * 0.5 + 0.5) * 255);
      normal[p + 3] = 255;
      const t = Math.min(255, Math.round(nd[p + 3] / lum));
      trans[p] = trans[p + 1] = trans[p + 2] = t; trans[p + 3] = 255;
    }
    const mat = new MeshStandardMaterial({
      map: tex(albedo, true), normalMap: tex(normal, false), roughness, metalness: 0,
      alphaTest: BAKE_ALPHA_TEST, side: DoubleSide,
    });
    mat.name = `${name}_${label}`;
    // export-glb.js plugins read these; non-enumerable, so GLTFExporter's userData
    // -> extras copy (JSON.stringify) never serializes the textures inline
    hidden(mat.userData, 'gltfDiffuseTransmission', { factor: 1, color: transmit, map: tex(trans, false) });
    disposables.push(mat);
    // the card lies in the view's picture plane through the sphere centre: U along
    // the view's right, V along its up, spanning its [-R, R] framing exactly
    const { right, up, fwd } = frameBasis(frameDirection(i, j, grid));
    const c = new Vector3(...center), r = new Vector3(...right).multiplyScalar(radius), u = new Vector3(...up).multiplyScalar(radius);
    const corners = [c.clone().sub(r).sub(u), c.clone().add(r).sub(u), c.clone().add(r).add(u), c.clone().sub(r).add(u)];
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(corners.flatMap((v) => v.toArray())), 3));
    geo.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 2, 3].flatMap(() => fwd)), 3));
    geo.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    disposables.push(geo);
    const mesh = new Mesh(geo, mat);
    mesh.name = `billboard_${label}`;
    return mesh;
  };
  const group = new Group();
  group.name = name;
  const front = card(FRONT_FRAME(grid), 'front');
  const sideCard = card(SIDE_FRAME(grid), 'side');
  // the whole impostor rides the front card's material (SEEDTHREE_impostor, export-glb.js)
  hidden(front.material.userData, 'seedthreeImpostor', handle);
  group.add(front, sideCard);
  return { group, dispose: () => disposables.forEach((d) => d.dispose()) };
}
