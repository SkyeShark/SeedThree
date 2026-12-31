// Coverage-preserving mip chains for alpha-cut foliage textures.
//
// A GPU-generated mip chain box-filters alpha, and an alpha TEST is a threshold
// on that average, so the share of a card that survives the test drifts with
// distance. Below a 0.5 cutoff (SeedThree's leaves, cards and billboards cut at
// 0.35-0.42) every 2x2 block that is half covered passes: thin sprays and gaps
// fill in mip by mip until a far crown reads as a solid blob. Above 0.5 the
// drift runs the other way and thin foliage erodes. This module builds the chain
// on the CPU instead (Castano 2010, "Computing Alpha Mipmaps"; NVTT's
// scaleAlphaToCoverage; the foliage atlas of vuyp/horizon-drive, MIT):
//
//   1. colour is averaged WEIGHTED BY ALPHA (in linear light for sRGB maps), so a
//      leaf's rim never averages in the empty texels around it;
//   2. texels with no coverage take their colour from the next coarser level
//      (coarse to fine, a push-pull fill), so filtering never pulls black or a
//      key colour into an edge, at any level. This replaces edge dilation;
//   3. each level's alpha is scaled so the share of texels passing the
//      material's real cutoff equals level 0's. The scale is solved directly
//      from a histogram of the level's alpha (its (1 - coverage) quantile).
//
// Pure typed-array work, no DOM and no GPU, so it runs in the bake worker, in
// Node tests and under Deno. The three.js side is two small adapters:
//
//   buildCoverageMips({ data, width, height }, { cutoff, srgb })
//     -> { levels: [{ data, width, height }, ...], coverage, boxCoverage, scales, alpha, ms }
//   mipChainTexture(levels, { srgb })   a DataTexture that uploads exactly these levels
//   applyCoverageMips(texture, { cutoff })  in place on a loaded Texture / DataTexture
//   applyCoverageMipSet(albedo, [normal, roughness, ...], { cutoff })  albedo + companion maps
//
// three r184 (WebGPU and WebGL2 backends) uploads texture.mipmaps level by level
// when the array is non-empty and generateMipmaps is false: a DataTexture's
// levels go through queue.writeTexture (exact bytes), an image texture's through
// copyExternalImageToTexture (an ImageData level keeps straight alpha). It
// allocates exactly texture.mipmaps.length levels (texStorage2D's level count
// on WebGL2) and the sampler clamps at the last one, so a chain may stop early:
// applyCoverageMips ends it at the last level that still holds level 0's share
// (heldLevels). The sizes are mipLevelSizes()'s.

import {
  DataTexture, RGBAFormat, UnsignedByteType, LinearFilter, LinearMipmapLinearFilter,
  SRGBColorSpace, NoColorSpace,
} from 'three/webgpu';

export const SRGB_TO_LINEAR = new Float32Array(256); // sRGB byte -> 0..1
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
const LINEAR_STEPS = 16384; // fine enough that every sRGB byte round-trips exactly
const LINEAR_TO_SRGB = new Uint8Array(LINEAR_STEPS + 1);
for (let i = 0; i <= LINEAR_STEPS; i++) {
  const c = i / LINEAR_STEPS;
  LINEAR_TO_SRGB[i] = Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
}
/** 0..1 -> sRGB byte. */
export const linearToSRGB = (c) => LINEAR_TO_SRGB[Math.round(Math.min(1, Math.max(0, c)) * LINEAR_STEPS)];

const FILL_EPS = 0.02;       // a texel with less coverage than this borrows its colour from coarser levels
const HIST_BINS = 4096;      // alpha resolution of the coverage solve
const MIN_SOLVE_SIZE = 4;    // levels smaller than 4x4 keep the last solved scale
const DEFAULT_SCALE_RANGE = [0.25, 6];
const HELD_TOLERANCE = 0.5;  // a level whose passing share is off level 0's by more than half of it ends the chain

/** The mip level sizes WebGPU and three allocate: halve with floor, never below 1, down to 1x1. */
export function mipLevelSizes(width, height) {
  const sizes = [[width, height]];
  while (width > 1 || height > 1) {
    width = Math.max(1, width >> 1);
    height = Math.max(1, height >> 1);
    sizes.push([width, height]);
  }
  return sizes;
}

// Box footprints along one axis: dst texel i covers src texels [lo[i], hi[i]),
// and parent[j] is the dst texel that src texel j falls in. Exactly 2:1 for
// even sizes; odd sizes (1254 -> 627 -> 313) give one texel a 3-wide footprint
// so no source texel is dropped.
function axisSpans(src, dst) {
  const lo = new Int32Array(dst), hi = new Int32Array(dst), parent = new Int32Array(src);
  for (let i = 0; i < dst; i++) {
    lo[i] = Math.floor((i * src) / dst);
    hi[i] = Math.max(lo[i] + 1, Math.floor(((i + 1) * src) / dst));
    for (let j = lo[i]; j < hi[i]; j++) parent[j] = i;
  }
  return { lo, hi, parent };
}

// The smallest alpha byte an alpha test keeps: three discards `alpha <= alphaTest`,
// so byte b survives when b / 255 > cutoff.
const passingByte = (cutoff) => Math.min(255, Math.floor(cutoff * 255 + 1e-9) + 1);

function byteCoverage(alphaBytes, stride, offset, count, minByte) {
  let n = 0;
  for (let i = 0, p = offset; i < count; i++, p += stride) if (alphaBytes[p] >= minByte) n++;
  return count ? n / count : 0;
}

// Share of a float-alpha level that passes once scaled by s and stored as a byte.
function scaledCoverage(a, s, minByte) {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.round(Math.min(1, a[i] * s) * 255) >= minByte) n++;
  return a.length ? n / a.length : 0;
}

// The alpha scale that makes `target` of this level pass. round(min(1, a s) 255)
// >= minByte  <=>  a >= (minByte - 0.5) / (255 s), so the scale follows from the
// level's (1 - target) quantile of alpha, read off a histogram.
function solveScale(a, target, minByte, range) {
  const n = a.length;
  if (!n || target <= 0) return 1;
  const hist = new Uint32Array(HIST_BINS);
  for (let i = 0; i < n; i++) hist[Math.min(HIST_BINS - 1, (a[i] * HIST_BINS) | 0)]++;
  const want = target * n;
  let cum = 0, bin = HIST_BINS - 1;
  for (; bin > 0; bin--) {
    const next = cum + hist[bin];
    if (next >= want) {
      // Take whichever side of this bin lands closer to the target count.
      if (next - want > want - cum && cum > 0) bin++;
      break;
    }
    cum = next;
  }
  const threshold = Math.max(1 / HIST_BINS, bin / HIST_BINS);
  const s = (minByte - 0.5) / (255 * threshold);
  return Math.min(range[1], Math.max(range[0], s));
}

/**
 * Build a coverage-preserving mip chain from straight-alpha RGBA8 pixels.
 *
 * @param {{data: Uint8Array|Uint8ClampedArray, width: number, height: number}} image  level 0
 * @param {object} opts
 * @param {number}  opts.cutoff  the alpha test of the material that samples this texture
 * @param {boolean} [opts.srgb=false]  RGB is sRGB-encoded: average colour in linear light
 * @param {Float32Array[]} [opts.weights]  per-level colour weights from another chain (a
 *        companion map such as a leaf's normal map, weighted by its albedo's alpha); when
 *        given, this map's own alpha is box-averaged and left unscaled
 * @param {boolean} [opts.preserveCoverage]  solve the per-level alpha scale (default: true
 *        unless `weights` is given)
 * @param {boolean} [opts.keepBase=false]  the caller keeps its own level 0 (skip the
 *        level-0 colour fill; levels[0] still carries the source bytes)
 * @param {boolean} [opts.alphaIsData=false]  with `weights`: this map's alpha holds data
 *        (the impostor's translucency), not coverage, so it is averaged and filled
 *        exactly like the colour channels
 * @param {number[]} [opts.scaleRange=[0.25, 6]]  clamp on the solved alpha scale
 * @returns {{levels: Array<{data: Uint8Array, width: number, height: number}>,
 *   coverage: number[], boxCoverage: number[], scales: number[], alpha: Float32Array[], ms: number}}
 *   coverage = share passing the cutoff at each level as written; boxCoverage = what a
 *   plain box-filtered chain would keep (the drift this removes); alpha = the unscaled
 *   per-level alpha, for use as a companion map's `weights`.
 */
export function buildCoverageMips(image, opts = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const { data: src, width, height } = image;
  if (!src || src.length < width * height * 4) throw new Error('buildCoverageMips: expected RGBA8 pixels');
  const cutoff = opts.cutoff ?? 0.5;
  const srgb = !!opts.srgb;
  const weights = opts.weights ?? null;
  const preserve = opts.preserveCoverage ?? !weights;
  const keepBase = !!opts.keepBase;
  const alphaIsData = !!opts.alphaIsData && !!weights;
  const range = opts.scaleRange ?? DEFAULT_SCALE_RANGE;
  const minByte = passingByte(cutoff);
  const sizes = mipLevelSizes(width, height);
  if (weights && (weights.length !== sizes.length || weights[0].length !== width * height)) {
    throw new Error('buildCoverageMips: companion weights do not match this map\'s mip chain');
  }

  // Level 0 in float: linear (or raw) RGB, alpha, and the colour weights.
  const n0 = width * height;
  const rgb0 = new Float32Array(n0 * 3);
  const a0 = new Float32Array(n0);
  for (let i = 0, p = 0, q = 0; i < n0; i++, p += 4, q += 3) {
    if (srgb) {
      rgb0[q] = SRGB_TO_LINEAR[src[p]]; rgb0[q + 1] = SRGB_TO_LINEAR[src[p + 1]]; rgb0[q + 2] = SRGB_TO_LINEAR[src[p + 2]];
    } else {
      rgb0[q] = src[p] / 255; rgb0[q + 1] = src[p + 1] / 255; rgb0[q + 2] = src[p + 2] / 255;
    }
    a0[i] = src[p + 3] / 255;
  }
  const chain = [{ w: width, h: height, rgb: rgb0, a: a0, wt: weights ? weights[0] : a0 }];
  const spans = [];

  // 1. Alpha-weighted downsample (premultiplied box chain, divided back out).
  for (let k = 1; k < sizes.length; k++) {
    const s = chain[k - 1];
    const [dw, dh] = sizes[k];
    const sx = axisSpans(s.w, dw), sy = axisSpans(s.h, dh);
    spans.push({ sx, sy });
    const n = dw * dh;
    const rgb = new Float32Array(n * 3), a = new Float32Array(n);
    const srgbIn = s.rgb, sa = s.a, swt = s.wt, sw = s.w;
    for (let y = 0; y < dh; y++) {
      const y0 = sy.lo[y], y1 = sy.hi[y];
      for (let x = 0; x < dw; x++) {
        const x0 = sx.lo[x], x1 = sx.hi[x];
        let r = 0, g = 0, b = 0, wsum = 0, ur = 0, ug = 0, ub = 0, asum = 0, wa = 0, cnt = 0;
        for (let yy = y0; yy < y1; yy++) {
          for (let xx = x0, i = yy * sw + x0; xx < x1; xx++, i++) {
            const w = swt[i], q = i * 3;
            const cr = srgbIn[q], cg = srgbIn[q + 1], cb = srgbIn[q + 2];
            r += cr * w; g += cg * w; b += cb * w; wsum += w;
            ur += cr; ug += cg; ub += cb;
            asum += sa[i]; wa += sa[i] * w; cnt++;
          }
        }
        const o = y * dw + x, q = o * 3;
        if (wsum > 1e-7) { rgb[q] = r / wsum; rgb[q + 1] = g / wsum; rgb[q + 2] = b / wsum; }
        else { rgb[q] = ur / cnt; rgb[q + 1] = ug / cnt; rgb[q + 2] = ub / cnt; }
        a[o] = alphaIsData && wsum > 1e-7 ? wa / wsum : asum / cnt;
      }
    }
    chain.push({ w: dw, h: dh, rgb, a, wt: weights ? weights[k] : a });
  }

  // 2. Push-pull colour fill, coarse to fine: empty texels take their parent's
  // (already filled) colour, so every level is foliage-coloured edge to edge.
  for (let k = chain.length - 2; k >= (keepBase ? 1 : 0); k--) {
    const lv = chain[k], up = chain[k + 1];
    const { sx, sy } = spans[k];
    for (let y = 0; y < lv.h; y++) {
      const rowUp = sy.parent[y] * up.w;
      for (let x = 0; x < lv.w; x++) {
        const i = y * lv.w + x;
        if (lv.wt[i] > FILL_EPS) continue;
        const q = i * 3, p = (rowUp + sx.parent[x]) * 3;
        lv.rgb[q] = up.rgb[p]; lv.rgb[q + 1] = up.rgb[p + 1]; lv.rgb[q + 2] = up.rgb[p + 2];
        if (alphaIsData) lv.a[i] = up.a[rowUp + sx.parent[x]];
      }
    }
  }

  // 3. Per-level alpha scale that keeps level 0's share of passing texels.
  const target = byteCoverage(src, 4, 3, n0, minByte);
  const scales = [1], coverage = [target], boxCoverage = [target];
  let last = 1;
  for (let k = 1; k < chain.length; k++) {
    const lv = chain[k];
    let s = 1;
    if (preserve && target > 0) {
      s = Math.max(lv.w, lv.h) >= MIN_SOLVE_SIZE ? solveScale(lv.a, target, minByte, range) : last;
    }
    last = s;
    scales.push(s);
  }

  // Encode. Level 0 keeps the source bytes exactly; only its filled texels change colour.
  const levels = [];
  for (let k = 0; k < chain.length; k++) {
    const lv = chain[k], n = lv.w * lv.h, s = scales[k];
    const out = new Uint8Array(n * 4);
    for (let i = 0, p = 0, q = 0; i < n; i++, p += 4, q += 3) {
      if (k === 0 && (keepBase || lv.wt[i] > FILL_EPS)) {
        out[p] = src[p]; out[p + 1] = src[p + 1]; out[p + 2] = src[p + 2]; out[p + 3] = src[p + 3];
        continue;
      }
      for (let c = 0; c < 3; c++) {
        const v = Math.min(1, Math.max(0, lv.rgb[q + c]));
        out[p + c] = srgb ? LINEAR_TO_SRGB[Math.round(v * LINEAR_STEPS)] : Math.round(v * 255);
      }
      out[p + 3] = k === 0 && !alphaIsData ? src[p + 3] : Math.round(Math.min(1, lv.a[i] * s) * 255);
    }
    levels.push({ data: out, width: lv.w, height: lv.h });
    if (k > 0) {
      coverage.push(byteCoverage(out, 4, 3, n, minByte));
      boxCoverage.push(scaledCoverage(lv.a, 1, minByte));
    }
  }
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return { levels, coverage, boxCoverage, scales, alpha: chain.map((lv) => lv.a), cutoff, ms: t1 - t0 };
}

/**
 * A DataTexture carrying a whole chain from buildCoverageMips (level 0 first).
 * Rows are uploaded as given, so pass bottom-first rows (three's flipY convention
 * applied), as impostor.js's bakes do. GLTFExporter writes level 0 unchanged.
 */
export function mipChainTexture(levels, { srgb = false, anisotropy = 8 } = {}) {
  const base = levels[0];
  const tex = new DataTexture(base.data, base.width, base.height, RGBAFormat, UnsignedByteType);
  tex.mipmaps = levels.map((l) => ({ data: l.data, width: l.width, height: l.height }));
  tex.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  tex.generateMipmaps = false;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.anisotropy = anisotropy;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

/** Whether pixels can be put on a canvas here, as in a browser. (Node has no canvas, and Deno's knows WebGPU alone: its 2D context is null.) */
export const hasCanvas2D = () => typeof OffscreenCanvas !== 'undefined' && typeof ImageData !== 'undefined' && !!new OffscreenCanvas(1, 1).getContext('2d');

/**
 * Straight-alpha RGBA8 pixels of a texture's level 0, or null when they can't be
 * read here. A DataTexture (eidoverse's loader, the bakes) gives its bytes exactly.
 * A browser image is drawn through an OffscreenCanvas: the 2D canvas stores
 * premultiplied colour, so fully transparent texels come back black and faint ones
 * lose a little colour precision; the colour fill rebuilds both, and alpha is exact.
 */
export function readTexturePixels(texture) {
  const img = texture?.image;
  if (!img) return null;
  const w = img.width, h = img.height;
  if (!w || !h) return null;
  if (img.data && (img.data instanceof Uint8Array || img.data instanceof Uint8ClampedArray)) {
    return img.data.length === w * h * 4 ? { data: img.data, width: w, height: h, source: 'data' } : null;
  }
  if (typeof OffscreenCanvas === 'undefined') return null;
  try {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    return { data: ctx.getImageData(0, 0, w, h).data, width: w, height: h, source: 'canvas' };
  } catch {
    return null; // a shimmed or tainted image: leave the texture to the GPU's mips
  }
}

/**
 * How many leading levels of a chain hold level 0's passing share (`coverage` as
 * buildCoverageMips reports it). A 2x2 or 1x1 level can't hold a share like a
 * needle atlas's 31 %: it rounds to none of its texels (or all of them), so a card
 * a pixel or two across sampled nothing there. The Douglas fir's 0.6 m needle cards
 * vanished from its impostor's every view that way (and thinned its LOD1 near the
 * LOD2 switch); all 26 foliage atlases end in such a level at a 0.4 cutoff, most
 * dropping to nothing, some (rosettes, dogwood) turning solid. Ending the chain at
 * the last level that holds the share makes the sampler clamp there, so a tiny card
 * keeps it as a speckle of the right density. A texture with no or full coverage
 * keeps every level.
 */
export function heldLevels(coverage, tolerance = HELD_TOLERANCE) {
  const c0 = coverage[0];
  if (!(c0 > 0) || c0 >= 1) return coverage.length;
  let k = 1;
  while (k < coverage.length && Math.abs(coverage[k] - c0) <= tolerance * c0) k++;
  return k;
}

/** Every rect [u0, v0, u1, v1] in what is given, however deep it lies: the pictures on a sheet. */
export function rectsIn(...what) {
  const out = [], look = (r) => { if (Array.isArray(r) && r.length === 4 && r.every((v) => typeof v === 'number')) out.push(r); else if (r && typeof r === 'object') for (const v of Object.values(r)) look(v); };
  what.forEach(look);
  return out;
}
/** The pictures a plant's leaves take from their sheet. */
export const leafRects = (f) => rectsIn(f?.leafUV, f?.pictures?.map((p) => p.uv), f?.atlas);

/**
 * How many levels a sheet of several pictures keeps: in the last one the narrowest of them is still `least` texels across (strips far narrower than the rest do not count). In smaller levels they run into one
 * another, and a leaf takes on the colour of what lies beside it on the sheet: at 20 m a poison ivy in June was orange from its own October, and a date palm's leaflets pale from the withered ones.
 */
export function levelsApart(rects, width, height, least = 4) {
  if (!rects?.length || !(width > 0)) return Infinity;
  const across = rects.map(([a, b, c, d]) => Math.min(Math.abs(c - a) * width, Math.abs(d - b) * height)).filter((v) => v > 0).sort((a, b) => a - b), counts = across.find((v) => v >= across[across.length >> 1] / 4);
  return counts >= Math.min(width, height) ? Infinity : Math.max(1, Math.floor(Math.log2(Math.max(1, counts / least))) + 1);
}

/**
 * Replace a texture's mips with a coverage-preserving chain, in place, before its
 * first upload. Level 0 stays the texture's own image (bit-identical up close);
 * levels 1+ come from buildCoverageMips, down to the last level that holds level
 * 0's share (heldLevels; `opts.levels` sets the count instead, as a companion map
 * follows its albedo), and none in which the sheet's pictures (`opts.rects`) run
 * into one another (levelsApart). Returns the chain, with `held` = the levels kept (its
 * `alpha` feeds companion maps), or null when the pixels can't be read (the GPU
 * mips stay).
 */
export function applyCoverageMips(texture, opts = {}) {
  const px = readTexturePixels(texture);
  if (!px) return null;
  const srgb = opts.srgb ?? texture.colorSpace === SRGBColorSpace;
  const chain = buildCoverageMips(px, { ...opts, srgb, keepBase: true });
  const preserve = opts.preserveCoverage ?? !opts.weights;
  chain.held = Math.max(1, Math.min(chain.levels.length, levelsApart(opts.rects, px.width, px.height), opts.levels ?? (preserve ? heldLevels(chain.coverage) : chain.levels.length)));
  const fromImage = px.source === 'canvas';
  const mips = [texture.image];
  for (let k = 1; k < chain.held; k++) {
    const l = chain.levels[k];
    mips.push(fromImage
      ? new ImageData(new Uint8ClampedArray(l.data.buffer, l.data.byteOffset, l.data.length), l.width, l.height)
      : l);
  }
  texture.mipmaps = mips;
  texture.generateMipmaps = false;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  texture.userData.coverageMips = {
    cutoff: chain.cutoff, coverage: chain.coverage, boxCoverage: chain.boxCoverage,
    scales: chain.scales, levels: chain.held, ms: chain.ms,
  };
  return chain;
}

/**
 * An albedo and its companion maps (normal, roughness, translucency...) as one set:
 * the albedo gets coverage-preserving alpha at `cutoff`, the companions are averaged
 * with the albedo's alpha as their weights, so a leaf's normals and roughness at
 * every level describe the same texels its colour does. Null entries are skipped;
 * a companion half or a quarter as large takes the weights from the level of its own
 * size on, one of any other size falls back to its own alpha.
 * @returns {{albedo: object|null, companions: Array<object|null>, ms: number}}
 */
export function applyCoverageMipSet(albedo, companions = [], opts = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const base = albedo ? applyCoverageMips(albedo, opts) : null;
  const out = [];
  for (const tex of companions) {
    if (!tex) { out.push(null); continue; }
    const down = base ? base.levels.findIndex((l) => l.width === tex.image?.width && l.height === tex.image?.height) : -1;
    out.push(applyCoverageMips(tex, down >= 0
      ? { weights: base.alpha.slice(down), preserveCoverage: false, srgb: tex.colorSpace === SRGBColorSpace, levels: Math.max(1, base.held - down) }
      : { cutoff: opts.cutoff, preserveCoverage: false }));
  }
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return { albedo: base, companions: out, ms: t1 - t0 };
}

/**
 * A species' foliage maps, as main.js loadSpeciesAssets and api/seedthree.js
 * buildAssets bag them, once the materials exist: the leaf / frond / spine atlas
 * at the alphaTest of the material that samples it (leafMat, rosetteMat or
 * spineMat), its normal / roughness / translucency maps as companions, and a
 * rosette's dry and driest albedos (each alpha-cut at the rosette's cutoff).
 * `foliage`: the species' own, which says where on the sheet its pictures are.
 * Call before the first render. Returns { ms, levels } or null.
 */
export function applyFoliageAssetMips(assets, foliage = null) {
  const mat = assets?.leafMat ?? assets?.rosetteMat ?? assets?.spineMat;
  // needles (foliage.fine) are drawn by their share: plain means, nothing kept up to a cut
  const fine = !!mat?.userData?.coverageCutNode, cutoff = mat?.alphaTest || mat?.userData?.coverageCut;
  if (!assets?.leafTexture || !cutoff) return null;
  const set = applyCoverageMipSet(assets.leafTexture,
    [assets.leafNormal, assets.leafRoughness, assets.leafTranslucency], { cutoff, rects: leafRects(foliage), ...(fine && { preserveCoverage: false }) });
  let ms = set.ms;
  const rosetteCut = (assets.rosetteMat ?? mat).alphaTest;
  for (const tex of [assets.leafDryTexture, assets.leafDryestTexture]) {
    if (tex) ms += applyCoverageMips(tex, { cutoff: rosetteCut })?.ms ?? 0;
  }
  return { ms, levels: set.albedo?.levels.length ?? 0 };
}
