// The canopy shell: past the last instanced trees, the ground under forest rises
// to the stand's canopy height and wears a texture of crowns seen from above, so
// the forest reaches the horizon for the price of the terrain it stands on.
//
// THE TEXTURE (bakeCanopyTexture, CPU, no GPU). Each species of the biome's mix
// is photographed from straight above already: its impostor (impostor.js) holds
// 144 views of LOD0, and the one nearest the zenith is a top view of the crown
// (albedo + coverage, shading normal, crown-surface depth, translucency). A tile of
// `tileMeters` square is planted on the scatter's own jittered grid with the
// mix's species shares, scales and random yaws, every crown drawn from its top
// view, the highest surface winning per texel (a depth buffer), wrapping at the
// edges so the tile repeats. Two RGBA8 maps with the coverage-preserving mip
// chains (coverage-mips.js), so far away the crowns keep their share of the tile:
//   albedo  RGB crown colour (sRGB), A crown coverage (the impostor's own cut)
//   nh      RG crown normal (world x, z), B crown-surface height / heightScale, A translucency
//
// THE SHELL (makeCanopyShell + applyCanopyShell, TSL). The terrain's vertex stage
// reads the canopy field (forest-scatter.js canopyField: coverage, canopy height
// and species shares per 16 m cell, made from the very trees the forest draws)
// and lifts each vertex by height x coverage x fade, fade = smoothstep(shellStart,
// shellEnd, distance to the view camera). The fragment samples the crown texture
// twice (two rotations and scales, against tiling), and blends it over the ground
// where the canopy covers (k = coverage x fade, opened up toward each crown's
// centre as horizon-drive's far canopy does), tinted toward the species of the
// stand. It is lit like the far impostors: the same analytic sun term past the
// shadow map, and at grazing angles its normal leans toward the camera, as the
// sides of the crowns an impostor shows do. Between the trees, inside the tree
// range, the ground loses some sun under the canopy (the field, read a crown's
// height toward the sun): the forest floor no longer glows through the gaps.

import { DataTexture, RGBAFormat, UnsignedByteType, LinearFilter, ClampToEdgeWrapping, RepeatWrapping, NoColorSpace, Color, Vector3, BufferAttribute } from 'three/webgpu';
import {
  Fn, uniform, texture, vec2, vec3, vec4, float, varyingProperty, positionLocal, positionWorld, cameraPosition, cameraViewMatrix,
  mix, normalize, dot, abs, smoothstep, pow, max, min, normalView, length, attribute, sin,
} from 'three/tsl';
import { buildCoverageMips, mipChainTexture } from './coverage-mips.js';
import { cropFrame, frameDirection, frameBasis, hemiOctDecode } from './impostor-layout.js';
import { hashCell, sampleField } from './forest-scatter.js';
import { sunDirectionUniform } from './wind.js';
import { farSunParams } from './impostor-material.js';
import { snowed } from './snow.js';

const SRGB_TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; SRGB_TO_LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
export const CANOPY_CUTOFF = 0.35; // the impostor's alpha test (impostor.js BAKE_ALPHA_TEST): its coverage, kept

/**
 * The view of an impostor nearest straight down, cut from its level-0 atlases.
 * @param {object} h  an impostor handle (impostor.js impostorOf)
 * @returns {{ albedo: Uint8Array, nd: Uint8Array, size: number, basis, center: number[], radius: number }}
 */
export function zenithView(h) {
  let best = null;
  for (let j = 0; j < h.grid; j++) for (let i = 0; i < h.grid; i++) {
    const d = frameDirection(i, j, h.grid);
    if (!best || d[1] > best.d[1]) best = { i, j, d };
  }
  const A = h.textures.albedo.image.data, N = h.textures.nd.image.data;
  return {
    albedo: cropFrame(A, h.side, h.frameSize, best.i, best.j),
    nd: cropFrame(N, h.side, h.frameSize, best.i, best.j),
    size: h.frameSize, basis: frameBasis(best.d), center: h.center, radius: h.radius, frame: [best.i, best.j],
  };
}

/**
 * A crown's size seen from above, from its top view: the radius (m) within which `pct` of
 * the covered texels lie (its outline, robust to a stray long branch) and the covered
 * area (m^2). Bounding boxes overstate conifers: a few long lower limbs set their width.
 */
export function crownFromAbove(view, pct = 0.85) {
  const fs = view.size, R = view.radius, texel = (2 * R) / fs;
  const d = [];
  for (let y = 0; y < fs; y++) for (let x = 0; x < fs; x++) {
    if (view.albedo[(y * fs + x) * 4 + 3] < 255 * CANOPY_CUTOFF) continue;
    d.push(Math.hypot(x + 0.5 - fs / 2, y + 0.5 - fs / 2) * texel);
  }
  if (!d.length) return { radius: R * 0.5, area: 0 };
  d.sort((a, b) => a - b);
  return { radius: d[Math.min(d.length - 1, Math.floor(pct * d.length))], area: d.length * texel * texel };
}

function sampleBilinear(img, size, u, v, out) {
  const x = Math.min(size - 1.001, Math.max(0, u * size - 0.5)), y = Math.min(size - 1.001, Math.max(0, v * size - 0.5));
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  for (let c = 0; c < 4; c++) {
    const p = (iy * size + ix) * 4 + c;
    const a = img[p], b = img[p + 4], d = img[p + size * 4], e = img[p + size * 4 + 4];
    out[c] = (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy;
  }
  return out;
}

/**
 * Bake the crowns-from-above tile for a mix (see the header).
 * @param {Array<{view: ReturnType<typeof zenithView>, weight: number}>} species  index = the scatter's species id
 * @param {object} o  { spacing (m, the scatter's), cells=16 (grid cells a side), size=512 (texels), seed=1,
 *                      scaleRange=[0.75, 1.15], heightScale=48 }
 * @returns {{ albedo: object[], nh: object[], tileMeters, size, coverage, meanColor: number[][], ms }}
 */
export function bakeCanopyTexture(species, o) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const N = o.size ?? 512, cells = o.cells ?? 16, S = o.spacing, T = S * cells;
  const sr = o.scaleRange ?? [0.75, 1.15], heightScale = o.heightScale ?? 48, seed = o.seed ?? 1;
  const albedo = new Uint8Array(N * N * 4), nh = new Uint8Array(N * N * 4);
  const zbuf = new Float32Array(N * N).fill(-Infinity);
  const colorSum = species.map(() => [0, 0, 0, 0]);
  const wsum = species.reduce((a, s) => a + s.weight, 0);
  const a = [0, 0, 0, 0], n = [0, 0, 0, 0];
  for (let cj = 0; cj < cells; cj++) for (let ci = 0; ci < cells; ci++) {
    let pick = hashCell(ci, cj, seed * 31 + 1) * wsum, k = 0;
    for (; k < species.length - 1; k++) { pick -= species[k].weight; if (pick < 0) break; }
    const { view } = species[k];
    const s = sr[0] + (sr[1] - sr[0]) * hashCell(ci, cj, seed * 31 + 2);
    const yaw = hashCell(ci, cj, seed * 31 + 3) * Math.PI * 2;
    const tx = (ci + 0.5 + (hashCell(ci, cj, seed * 31 + 4) - 0.5) * 0.92) * S;
    const tz = (cj + 0.5 + (hashCell(ci, cj, seed * 31 + 5) - 0.5) * 0.92) * S;
    const R = view.radius, cy = view.center[1];
    const { right, up, fwd } = view.basis;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const reach = R * s * 1.02;
    const p0 = Math.floor(((tx - reach) / T) * N), p1 = Math.ceil(((tx + reach) / T) * N);
    const r0 = Math.floor(((tz - reach) / T) * N), r1 = Math.ceil(((tz + reach) / T) * N);
    for (let r = r0; r <= r1; r++) {
      const wz = ((r + 0.5) / N) * T - tz;
      const rr = ((r % N) + N) % N;
      for (let p = p0; p <= p1; p++) {
        const wx = ((p + 0.5) / N) * T - tx;
        // world offset -> the tree's own frame (un-yaw, un-scale) -> the view's picture
        const lx = (wx * cos - wz * sin) / s, lz = (wx * sin + wz * cos) / s;
        const u = 0.5 + (lx * right[0] + lz * right[2]) / (2 * R);
        const v = 0.5 + (lx * up[0] + lz * up[2]) / (2 * R);
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        sampleBilinear(view.albedo, view.size, u, v, a);
        if (a[3] < 255 * CANOPY_CUTOFF) continue;
        sampleBilinear(view.nd, view.size, u, v, n);
        const height = s * (cy + ((n[2] / 255) * 2 - 1) * R * fwd[1]);
        const pp = ((p % N) + N) % N, q = rr * N + pp;
        if (height <= zbuf[q]) continue;
        zbuf[q] = height;
        albedo[q * 4] = Math.round(a[0]); albedo[q * 4 + 1] = Math.round(a[1]); albedo[q * 4 + 2] = Math.round(a[2]);
        albedo[q * 4 + 3] = Math.round(a[3]);
        // the shading normal, baked in the tree's own frame (impostor.js) -> world (yaw)
        const nt = hemiOctDecode((n[0] / 255) * 2 - 1, (n[1] / 255) * 2 - 1);
        const nwx = nt[0] * cos + nt[2] * sin, nwz = -nt[0] * sin + nt[2] * cos;
        nh[q * 4] = Math.round((Math.max(-1, Math.min(1, nwx)) * 0.5 + 0.5) * 255);
        nh[q * 4 + 1] = Math.round((Math.max(-1, Math.min(1, nwz)) * 0.5 + 0.5) * 255);
        nh[q * 4 + 2] = Math.max(0, Math.min(255, Math.round((255 * height) / heightScale)));
        nh[q * 4 + 3] = Math.round(n[3]);
        zbuf[q] = height;
      }
    }
  }
  // which species won each texel: re-walk is costly; the mean colour per species comes from its own view instead
  for (const [k, sp] of species.entries()) {
    const img = sp.view.albedo;
    for (let i = 0; i < img.length; i += 4) {
      if (img[i + 3] < 255 * CANOPY_CUTOFF) continue;
      colorSum[k][0] += SRGB_TO_LIN[img[i]]; colorSum[k][1] += SRGB_TO_LIN[img[i + 1]]; colorSum[k][2] += SRGB_TO_LIN[img[i + 2]]; colorSum[k][3]++;
    }
  }
  const meanColor = colorSum.map(([r, g, b, c]) => (c ? [r / c, g / c, b / c] : [0.05, 0.08, 0.03]));
  let covered = 0;
  for (let q = 0; q < N * N; q++) if (albedo[q * 4 + 3] >= 255 * CANOPY_CUTOFF) covered++;
  const chainA = buildCoverageMips({ data: albedo, width: N, height: N }, { cutoff: CANOPY_CUTOFF, srgb: true });
  const chainN = buildCoverageMips({ data: nh, width: N, height: N }, { weights: chainA.alpha, preserveCoverage: false, alphaIsData: true });
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return { albedo: chainA.levels, nh: chainN.levels, tileMeters: T, size: N, heightScale, coverage: covered / (N * N), coverageChain: chainA.coverage, meanColor, ms: t1 - t0 };
}

function fieldTexture(bytes, size) {
  const t = new DataTexture(bytes, size, size, RGBAFormat, UnsignedByteType);
  t.colorSpace = NoColorSpace;
  t.magFilter = LinearFilter; t.minFilter = LinearFilter;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

/**
 * The shell's textures and uniforms (one per forest).
 * @param {object} o
 * @param {ReturnType<import('./forest-scatter.js').canopyField>} o.field
 * @param {ReturnType<typeof bakeCanopyTexture>} o.canopy
 * @param {object} o.bands  FOREST_BANDS (shellStart / shellEnd)
 * @param {number[]} o.weights  the mix's species weights
 * @param {Vector3} [o.viewPos]  a shared uniform's value holder: the VIEW camera's position
 * @param {number[]} [o.transmit]  linear transmit colour of the crowns
 */
export function makeCanopyShell(o) {
  const { field, canopy } = o;
  const fieldA = fieldTexture(field.a, field.size);
  const fieldB = fieldTexture(field.b, field.size);
  const albedo = mipChainTexture(canopy.albedo, { srgb: true, anisotropy: 16 });
  const nh = mipChainTexture(canopy.nh, { srgb: false, anisotropy: 16 });
  for (const t of [albedo, nh]) t.wrapS = t.wrapT = RepeatWrapping;
  const mixMean = [0, 0, 0];
  const wsum = o.weights.reduce((a, b) => a + b, 0) || 1;
  canopy.meanColor.forEach((c, k) => { for (let ch = 0; ch < 3; ch++) mixMean[ch] += (c[ch] * (o.weights[k] ?? 0)) / wsum; });
  const cols = [0, 1, 2, 3].map((k) => {
    const c = canopy.meanColor[k] ?? mixMean;
    return new Vector3(c[0] / Math.max(1e-4, mixMean[0]), c[1] / Math.max(1e-4, mixMean[1]), c[2] / Math.max(1e-4, mixMean[2]));
  });
  const tr = o.transmit ?? [0.42, 0.62, 0.24];
  const lum = Math.max(1e-3, 0.2126 * tr[0] + 0.7152 * tr[1] + 0.0722 * tr[2]);
  const uniforms = {
    uViewPos: o.viewPosUniform ?? uniform(o.viewPos ?? new Vector3()),
    uShell: uniform(new Vector3(o.bands.shellStart, o.bands.shellEnd, o.heightGain ?? 0.92)),
    uField: uniform(new Vector3(field.half, field.size * field.cellSize, field.heightScale)),
    uTile: uniform(canopy.tileMeters),
    uCanopyH: uniform(canopy.heightScale),
    uStandTint0: uniform(cols[0]), uStandTint1: uniform(cols[1]), uStandTint2: uniform(cols[2]), uStandTint3: uniform(cols[3]),
    uTransmitHue: uniform(new Color().setRGB(tr[0] / lum, tr[1] / lum, tr[2] / lum)),
    uGapShare: uniform(1 - canopy.coverage), // the tile's open share seen straight down (a closed stand)
    uCrownRough: uniform(o.roughness ?? 0.85), // the impostors' (the mix's mean foliage roughness): the same sky sheen
    uUnderShade: uniform(0.5),   // how much sun the forest floor loses under a closed canopy
    uShellGain: uniform(1),      // albedo gain against the far impostors (set from a measurement)
    // the sun through the crowns, as the far trees take it (impostor-material.js farSunShare), at the
    // mix's crown opacity (its species' impostors, weighted)
    uFarSun: uniform(farSunParams(o.opacity ?? 0.5)),
    uEnabled: uniform(1),        // 0 = the shell off (the A/B view): no raise, no crowns
    uDebug: uniform(0),          // 1 = paint the shell's blend weight magenta
  };
  return {
    uniforms, textures: { fieldA, fieldB, albedo, nh }, field, canopy,
    gpuBytes: [canopy.albedo, canopy.nh].reduce((s, lv) => s + lv.reduce((m, l) => m + l.data.length, 0), 0) + 2 * field.a.length,
    dispose() { for (const t of [fieldA, fieldB, albedo, nh]) t.dispose(); },
  };
}

/**
 * The forest floor's shade under the canopy, per vertex of a terrain geometry (world =
 * local): the shell's own floor term (the field's coverage here and a crown's height
 * toward the sun, past the shadow map), for a material with no sampler to spare.
 * Re-run when the sun moves. Sets geometry attribute `aFloorShade`.
 */
export function floorShadeAttribute(geometry, shell, sunDir) {
  const pos = geometry.attributes.position;
  let attr = geometry.attributes.aFloorShade;
  if (!attr) { attr = new BufferAttribute(new Float32Array(pos.count).fill(1), 1); geometry.setAttribute('aFloorShade', attr); }
  const k = shell.uniforms.uUnderShade.value;
  const off = 9 / Math.max(sunDir.y, 0.25);
  const ox = sunDir.x * off, oz = sunDir.z * off;
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const past = sstep(60, 90, Math.hypot(x, z));
    if (past <= 0) { attr.array[i] = 1; continue; }
    const c = Math.min(sampleField(shell.field, x, z).coverage, sampleField(shell.field, x + ox, z + oz).coverage);
    attr.array[i] = 1 - k * c * past;
  }
  attr.needsUpdate = true;
  return attr;
}

/**
 * Put the shell on a terrain material, in place: its vertex stage rises under forest
 * past shellStart (positionNode), its fragment blends the crowns over the ground
 * (colorNode / normalNode / roughnessNode, and thicknessColorNode on an SSS material).
 * The mesh must sit at the origin, unrotated (local = world), as every SeedThree terrain does.
 * @param {import('three/webgpu').NodeMaterial} mat
 * @param {ReturnType<typeof makeCanopyShell>} shell
 * @param {object} [opts]  { shadeOnly: false } shadeOnly: only the forest floor's shade under the canopy, read
 *   from the vertex attribute floorShadeAttribute() writes (the hero's plane: its 5-way rock blend holds all 16 of
 *   WebGPU's samplers, and it lies inside the tree range of any camera the app frames)
 */
export function applyCanopyShell(mat, shell, opts = {}) {
  const U = shell.uniforms, T = shell.textures;
  const fieldUv = (xz) => xz.add(U.uField.x).div(U.uField.y);
  if (opts.shadeOnly) {
    const base = mat.userData.shellBase?.colorNode ?? mat.colorNode ?? vec3(0.2, 0.3, 0.1);
    mat.userData.shellBase = { colorNode: base };
    mat.colorNode = vec4(vec3(base.xyz).mul(attribute('aFloorShade', 'float')), 1);
    return mat;
  }
  const vShell = varyingProperty('vec4', 'vCanopyShell'); // fade, coverage, raise, -
  const raiseOn = opts.raise !== false;
  const basePos = mat.positionNode ?? positionLocal;
  mat.positionNode = Fn(() => {
    const p = basePos;
    const fa = texture(T.fieldA, fieldUv(p.xz)).level(0);
    const fade = smoothstep(U.uShell.x, U.uShell.y, length(p.sub(U.uViewPos))).mul(U.uEnabled);
    const cov = fa.x;
    const raise = raiseOn ? fa.y.mul(U.uField.z).mul(U.uShell.z).mul(smoothstep(0.06, 0.5, cov)).mul(fade) : float(0);
    vShell.assign(vec4(fade, cov, raise, 0));
    return p.add(vec3(0, raise, 0));
  })();

  // ---- fragment ----
  const xz = positionWorld.xz;
  const fade = vShell.x, cov = vShell.y;
  const uv1 = xz.div(U.uTile);
  // a second sample, rotated ~37 degrees, 0.83x the scale and offset: no visible repeat
  const rx = xz.x.mul(0.799).sub(xz.y.mul(0.602)), rz = xz.x.mul(0.602).add(xz.y.mul(0.799));
  const uv2 = vec2(rx, rz).div(U.uTile.mul(0.83)).add(vec2(0.37, 0.61));
  const a1 = texture(T.albedo, uv1), a2 = texture(T.albedo, uv2);
  const n1 = texture(T.nh, uv1), n2 = texture(T.nh, uv2);
  // one sample or the other over patches a few hundred metres across (a slow world-space
  // wave), crossing at the taller crown (horizon-drive's far canopy blends its two the same
  // way). Not their union: that would close gaps the forest has.
  const patch = sin(xz.x.mul(0.0093).add(sin(xz.y.mul(0.0071)).mul(1.7))).mul(sin(xz.y.mul(0.0081).add(0.6))).mul(0.5).add(0.5);
  const pick = n2.z.mul(a2.w).sub(n1.z.mul(a1.w)).mul(2).add(patch.sub(0.5).mul(3)).add(0.5).clamp(0, 1);
  const crownA = mix(a1, a2, pick), crownN = mix(n1, n2, pick);
  // Gaps between crowns show from above, not across: a line of sight at elevation theta
  // crosses ~1/sin(theta) canopy layers, so a gap share p stays open only p^(1/sin(theta)) of
  // the time (the crowns behind fill the rest). The tile's gap texels carry crown colour (the
  // chain's push-pull fill), so a filled gap simply reads as crown.
  const toCam = cameraPosition.sub(positionWorld);
  const viewDir = normalize(toCam);
  const gapShare = float(1).sub(float(1).sub(U.uGapShare).mul(vShell.y.max(0.05)));
  const gapOpen = pow(gapShare, float(1).div(abs(viewDir.y).max(0.02)).sub(1));
  const mask = float(1).sub(float(1).sub(smoothstep(0.25, 0.45, crownA.w)).mul(gapOpen));
  // stand tint: the species shares of this cell against the mix the tile was planted with
  const fb = texture(T.fieldB, fieldUv(xz));
  // (half way: the tile already shows each species' crowns in its own colour)
  const tint = mix(vec3(1), U.uStandTint0.mul(fb.x).add(U.uStandTint1.mul(fb.y)).add(U.uStandTint2.mul(fb.z)).add(U.uStandTint3.mul(fb.w))
    .div(fb.x.add(fb.y).add(fb.z).add(fb.w).max(1e-3)), 0.5);
  // the crowns come in first where they are densest (their centres), then close up over the gaps
  const cf = cov.mul(fade);
  const k = cf.mul(1.7).sub(float(1).sub(mask).mul(0.6).mul(float(1).sub(cf))).clamp(0, 1).mul(U.uEnabled);
  // crown normal (world), leaning toward the camera at grazing angles like the crown sides an impostor shows
  const nx = crownN.x.mul(2).sub(1), nz = crownN.y.mul(2).sub(1);
  const nTop = normalize(vec3(nx, float(1).sub(nx.mul(nx)).sub(nz.mul(nz)).max(0.05).sqrt(), nz));
  // the dome normals an impostor shows of a crown's camera-facing side: up, tipped toward the camera
  // (the cards' and impostors' canopy dome has its origin at the crown's bottom, so its visible
  // normals point well above the horizon)
  const side = normalize(nTop.add(vec3(toCam.x, 0, toCam.z).normalize().mul(0.55)));
  const grazing = float(1).sub(abs(viewDir.y));
  const nCrown = normalize(mix(nTop, side, grazing));
  // the sun through the crowns, as the far trees take it (impostor-material.js farSunShare: the
  // sun's light scaled, the sky's not), the crown's surface normal standing for where the point
  // sits on its crown (s = n . sun); the material is a FarLitSSSMaterial (horizon-terrain.js)
  const F = U.uFarSun;
  const crownSun = mix(F.x, F.y, smoothstep(F.z, F.w, dot(nCrown, sunDirectionUniform)));
  const crownCol = snowed(crownA.xyz.mul(tint).mul(U.uShellGain), nCrown.y, 0.55);
  // under the canopy: the forest floor loses sun (the field a crown's height toward the sun), past
  // the shadow map; the gaps of the shell show that same shaded floor, as the trees' gaps do
  const sunOff = sunDirectionUniform.xz.div(max(sunDirectionUniform.y, 0.25)).mul(9);
  const covSun = texture(T.fieldA, fieldUv(xz.add(sunOff))).x;
  const pastShadowMap = smoothstep(60, 90, length(xz));
  const floorShade = float(1).sub(U.uUnderShade.mul(min(cov, covSun)).mul(pastShadowMap));

  const baseColor = mat.colorNode ?? vec3(0.2, 0.3, 0.1);
  const baseNormal = mat.normalNode ?? normalView;
  const baseRough = mat.roughnessNode ?? float(0.9);
  const ground = vec3(baseColor.xyz).mul(floorShade);
  const crownK = k.mul(mask); // where a crown, not a gap, is drawn
  const debug = vec3(1, 0, 1);
  mat.colorNode = vec4(mix(mix(ground, crownCol, crownK), debug, k.mul(U.uDebug)), 1);
  const nCrownView = normalize(cameraViewMatrix.mul(vec4(nCrown, 0)).xyz);
  mat.normalNode = normalize(mix(baseNormal, nCrownView, crownK));
  mat.roughnessNode = mix(baseRough, U.uCrownRough, crownK);
  if (mat.isFarLit) mat.sunScaleNode = mix(float(1), crownSun, crownK);
  if ('thicknessColorNode' in mat) { // a MeshSSSNodeMaterial (three gives it no is* flag)
    mat.thicknessColorNode = U.uTransmitHue.mul(crownN.w.mul(crownK));
    mat.thicknessDistortionNode = uniform(0.3);
    mat.thicknessAmbientNode = uniform(0.16);
    mat.thicknessAttenuationNode = uniform(1.0);
    mat.thicknessPowerNode = uniform(6.0);
    mat.thicknessScaleNode = uniform(3.0);
  }
  mat.userData.canopyShell = { k, fade, cov };
  return mat;
}
