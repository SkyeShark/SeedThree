// Runtime material of the multi-view impostor: the far LOD of every SeedThree
// plant, the hero's last rung and every grove tree past the billboard distance.
// The view grid and the atlas layout are in impostor-layout.js, the bake in
// impostor.js; this file mirrors the layout math in TSL.
//
// VERTEX (per instance, the same at the quad's four corners):
//   - a camera-facing quad over the plant's bounding sphere, built for WHICHEVER
//     camera renders it: the view camera in the main pass, the sun's orthographic
//     shadow camera in the shadow pass (so the shadow is cast by the views that
//     look from the sun, through the same coverage);
//   - the view direction in the tree's own frame (per-instance yaw and scale
//     undone) -> the hemi-oct grid cell -> the three views of its triangle and
//     their barycentric weights;
//   - per view, each corner's ray through that view's own picture plane: the
//     frame UV the pixel sees, and the parallax slope (in-plane shift per unit
//     of height above the plane).
// FRAGMENT (one of the three views per pixel, picked with probability = its weight):
//   - the depth at the frame UV moves the sample along the parallax slope, so
//     the view lands on the crown's real surface (the views are up to ~10
//     degrees apart);
//   - the pixel's surface point drives the wind: LOD0's own sway field (wind.js
//     swayAt, windStrength * 0.35 * weight) shifts the sample, so the far crown
//     ripples in step with the near rungs;
//   - albedo, shading normal, surface point and translucency are the picked view's;
//     its coverage (the box-filtered atlas alpha, sharpened when magnified) is
//     alpha-tested against a threshold hashed per atlas texel, so a far crown is
//     LOD0's speckle of whole pixels, at its density; just past the switch the density
//     gain thins it to the rung it replaces, whole 4 x 4-texel clumps at a time.
// LIGHT: three's own lighting (sun, hemisphere sky, shadows) on LOD0's shading
// normals (canopy dome + relief, baked in the tree's frame), with a roughness widened
// for the filtering they went through; shadows are RECEIVED at the reconstructed
// surface point (receivedShadowPositionNode) and the depth written is that point's
// depth, so the crown self-shadows like LOD0 and the impostor casts through the same
// texels it shows. Translucency is LOD0's own thickness colour, baked (its luminance)
// and re-tinted with the species transmit colour; the SSS constants are the leaf /
// card ones. Past the shadow frustum (grove and forest trees over ~60-90 m from the
// centre) the sun reaches the crown through the crown itself (farSunShare), as it
// reaches the forest's and grove's LOD2 cards and the canopy shell.
//
// BANDS (p.bands, the horizon forest: forest-scatter.js). Per instance, from its
// rank (aImpBand) and its distance to the VIEW camera (a uniform, so the sun's
// shadow pass sees the same trees): in the sparse band the trees of rank < keep
// widen (the quad and its picture stretch about the crown's centre: the picture's
// own geometry is the unstretched tree), every other tree leaves at its own
// distance, and far out the survivors leave one by one. A leaving tree dissolves
// through the same per-texel alpha test (its texels leave one by one, attached to
// the tree, no screen-space pattern); a gone tree's quad collapses. p.cheap drops
// the per-pixel depth and the received shadow (trees past the shadow map).

import { MeshSSSNodeMaterial, DoubleSide, Color, Vector2, Vector3, Vector4 } from 'three/webgpu';
import {
  Fn, If, Loop, Break, uniform, attribute, texture, vec2, vec3, vec4, float, varyingProperty,
  cameraPosition, cameraWorldMatrix, cameraProjectionMatrix, cameraViewMatrix,
  modelWorldMatrix, modelWorldMatrixInverse, positionGeometry,
  abs, max, min, clamp, mix, normalize, cross, dot, length, log2, exp2, floor,
  select, dFdx, dFdy, sin, cos, fract, smoothstep, luminance,
  screenCoordinate, hash, uint, sqrt,
  positionPrevious, step,
} from 'three/tsl';
import { windStrength, windDir, swayAt, sunDirectionUniform } from './wind.js';
import { shineThrough, TRANSMIT } from './leaf-light.js';
import { keepsAlpha, sampled } from './by-share.js';
import { snowCover, snowColor } from './snow.js';
import { cardOutputs } from './card-outputs.js';

// R_y(psi) and its inverse, from (cos psi, sin psi).
const rotY = (v, c, s) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
const unrotY = (v, c, s) => vec3(v.x.mul(c).sub(v.z.mul(s)), v.y, v.x.mul(s).add(v.z.mul(c)));

// impostor-layout.js hemiOctEncode / hemiOctDecode (y up): the view directions, and the
// baked normals (in the tree's own frame).
const hemiOctEncodeY = (d) => {
  const s = abs(d.x).add(abs(d.z)).add(max(d.y, 0)).max(1e-6);
  const px = d.x.div(s), pz = d.z.div(s);
  return vec2(px.add(pz), px.sub(pz));
};
const hemiOctDecodeY = (e) => {
  const px = e.x.add(e.y).mul(0.5), pz = e.x.sub(e.y).mul(0.5);
  return normalize(vec3(px, float(1).sub(abs(px)).sub(abs(pz)), pz));
};
// impostor-layout.js frameBasis: right = normalize(Y x f), +x straight down.
const frameRight = (f) => {
  const r = vec2(f.z, f.x.negate());
  const l = length(r);
  const rn = select(l.greaterThan(1e-5), r.div(l.max(1e-5)), vec2(1, 0));
  return vec3(rn.x, 0, rn.y);
};

/**
 * The band uniforms one horizon forest shares across its species' impostors and its
 * canopy shell (forest-scatter.js FOREST_BANDS). uViewPos is the VIEW camera's
 * position, written every frame (the shadow pass must thin the same trees).
 */
export function forestBandUniforms(b, viewPos = new Vector3()) {
  return {
    uViewPos: uniform(viewPos),
    uSparse: uniform(new Vector4(b.sparseKeep, b.sparseStart, b.sparseEnd, b.dissolve)),
    // survivors' widening and heightening; z: the impostor's grow-in window past the switch, a share of it
    uGrow: uniform(new Vector3(b.growWidth, b.growHeight, b.nearFade ?? 0.3)),
    uFar: uniform(new Vector3(b.fadeStart, b.fadeEnd, b.fadeDissolve)),
    uDebug: uniform(0),
  };
}

/**
 * The tone curves' knots (the impostor's tone and the card sets', impostor.js calibrateImpostorTone,
 * calibrateCardTone): their values at these cosines between the sun and the viewer, seen from the crown's centre (a
 * vec4 uTone for the first four, a vec2 uToneEnd for the last two). Four lie against the sun, where the tone climbs
 * steeply: with knots at -1, -0.5, 0, 0.5 and 1 the straight line from -1 to -0.5 missed the calibration cameras
 * between by 6 % at the median for the cards and 8 % for the impostors (up to 39 %), and the fig's cards against the
 * sun read 1.08x its leaves. The flat range from beside the sun to behind the viewer keeps 0.5 and 1.
 */
export const TONE_KNOTS = [-1, -0.75, -0.5, -0.25, 0.5, 1];

/** A piecewise-linear tone (its values at TONE_KNOTS) at cosine c, as the materials evaluate it (toneCurveNode). */
export function toneAt(knots, c) {
  const K = TONE_KNOTS, x = Math.min(K[K.length - 1], Math.max(K[0], c));
  let i = 0;
  while (i < K.length - 2 && x > K[i + 1]) i++;
  return knots[i] + ((knots[i + 1] - knots[i]) * (x - K[i])) / (K[i + 1] - K[i]);
}

/** The same in TSL: the tone at cosine `c` from a curve's uniforms, U (vec4: knots 0-3) and E (vec2: knots 4-5). */
export function toneCurveNode(U, E, c) {
  const [k0, k1, k2, k3, k4, k5] = TONE_KNOTS;
  const x = c.clamp(k0, k5);
  const seg = (a, b, ka, kb) => mix(a, b, x.sub(ka).div(kb - ka));
  return select(x.lessThan(k1), seg(U.x, U.y, k0, k1),
    select(x.lessThan(k2), seg(U.y, U.z, k1, k2),
      select(x.lessThan(k3), seg(U.z, U.w, k2, k3),
        select(x.lessThan(k4), seg(U.w, E.x, k3, k4), seg(E.x, E.y, k4, k5)))));
}

/**
 * An SSS material whose DIRECT light (the sun: its diffuse, specular and translucency) is scaled
 * by `sunScaleNode`, the sky untouched. Past the sun's shadow map the far trees (impostors, the
 * forest's and grove's LOD2 cards, the canopy shell) have no shadow of their own crown: this is
 * its stand-in (farSunShare). Scaling the albedo instead (the earlier analytic term) dimmed the
 * sky with the sun and left the sun's specular and translucency whole: a far crown read 1.2-1.8x
 * a shadowed LOD0, white toward the sun.
 */
export class FarLitSSSMaterial extends MeshSSSNodeMaterial {
  get isFarLit() { return true; }
  setupLightingModel(builder) {
    const model = super.setupLightingModel(builder);
    const k = this.sunScaleNode ?? null;
    if (k) {
      const direct = model.direct.bind(model);
      model.direct = (input, b) => direct({ ...input, lightColor: input.lightColor.mul(k) }, b);
    }
    return model;
  }
}

/**
 * The share of the sun a point of a crown gets through the crown itself, past the shadow map:
 * from where it sits along the sun's direction in its crown's sphere (s = (p - centre) . sun / R:
 * +1 the side facing the sun, -1 the far side, which the sun reaches only through the crown), and
 * `far` (0 inside the shadow map, where the real shadow does this). The impostors and the forest's
 * and grove's LOD2 cards take the same sphere (the impostor's), so a tree keeps its light across
 * the switch. (The canopy dome can't tell the sides apart: its origin sits under the crown, so it
 * points up everywhere.) farSunParams calibrated against LOD0 under its real shadow (the tree
 * moved past the map, the same camera, front- and back-lit).
 */
// F (a vec4 uniform, farSunParams): x the share on the crown's far side, y on its sun side,
// z..w the s over which it ramps
export const farSunShare = (p, centre, radius, far, F) => {
  const s = p.sub(centre).dot(sunDirectionUniform).div(radius.max(1e-3));
  return mix(float(1), mix(F.x, F.y, smoothstep(F.z, F.w, s)), far);
};
/**
 * farSunShare's parameters for a crown of this opacity (impostor.js crownOpacity: ~0.3 the
 * sparse conifers, ~0.72 the white oak): a dense crown's far side gets almost no sun (its
 * camera side, back-lit, is dark under LOD0's real shadow), a sparse one's a quarter.
 */
export function farSunParams(opacity = 0.5) {
  const d = Math.min(1, Math.max(0, (opacity - 0.3) / 0.42));
  return new Vector4(0.25 - 0.17 * d, 0.8, -0.6 + 0.25 * d, 0.6);
}

// Grove variation: a per-tree foliage tint keyed on the tree's base position in
// the world, so the forest cards (branch-cards.js forestCardMaterial) and this
// impostor give the same tree the same colour across the grove's LOD switch.
export function groveTint(xz) {
  const h1 = fract(sin(dot(xz, vec2(12.9898, 78.233))).mul(43758.5453));
  const h2 = fract(sin(dot(xz, vec2(39.3468, 11.1351))).mul(24634.6345));
  const v = h1.sub(0.5).mul(0.16);  // value +-8 %
  const w = h2.sub(0.5).mul(0.10);  // warm <-> cool +-5 %
  return vec3(float(1).add(v).add(w), float(1).add(v).add(w.mul(0.35)), float(1).add(v).sub(w.mul(1.2)));
}

/**
 * @param {{albedo: Texture, nd: Texture}} tex  atlases (coverage mips, explicit levels)
 * @param {object} p
 * @param {number} p.grid, p.frameSize  the layout (impostor-layout.js)
 * @param {number[]} p.center  bounding-sphere centre, tree frame (on the trunk axis)
 * @param {number} p.radius  bounding-sphere radius
 * @param {number} p.height  plant height (m) above its base
 * @param {number[]} [p.canopy]  canopy-dome origin, tree frame (the cards' centre: far analytic term)
 * @param {number[]} [p.transmit]  species transmit colour (linear RGB)
 * @param {object} [p.light]  { ambient, distortion, power, scale } of the light through leaves unlike a broad leaf (leaf-light.js)
 * @param {number} [p.selfShadowFloor]  a see-through crown's shadow floor (foliage.selfShadowFloor, leaf-cards.js)
 * @param {number} [p.roughness=0.85]
 * @param {number} [p.windWeight=0.9]  foliage sway weight (LOD0's twig weights)
 * @param {object} [p.bands]  horizon-forest bands (forestBandUniforms): instances carry aImpBand (rank)
 * @param {boolean} [p.cheap=false]  no per-pixel depth, no received shadow (trees past the shadow map)
 * @param {number} [p.opacity=0.5]  the crown's opacity (impostor.js crownOpacity): the far sun stand-in
 */
export function makeImpostorMaterial(tex, p) {
  const uGrid = uniform(p.grid);
  const uFrame = uniform(p.frameSize);
  const uMaxLod = uniform(Math.max(0, Math.log2(p.frameSize) - 1));
  // At the switch the mip level read is this many levels finer than a pixel's footprint (vLodBias): LOD0 and the card
  // rung draw a far crown a few point samples a pixel, each one leaf lit or in shadow, a fine mottle; the footprint's
  // own level averaged dozens of leaves a texel, and the olive's impostor at 200 m read as a smooth pale lit half and a
  // dark half, its limbs solid shapes between them. One level finer it mottles as they do.
  const uLodBias = uniform(p.lodBias ?? 1);
  const uCenter = uniform(new Vector3(...p.center));
  const uRadius = uniform(p.radius);
  const uHeight = uniform(p.height ?? p.radius * 1.6);
  const uCanopy = uniform(new Vector3(...(p.canopy ?? p.center)));
  const tr = p.transmit ?? TRANSMIT;
  const lum = Math.max(1e-3, 0.2126 * tr[0] + 0.7152 * tr[1] + 0.0722 * tr[2]);
  const uTransmitHue = uniform(new Color().setRGB(tr[0] / lum, tr[1] / lum, tr[2] / lum));
  // The baked normals are LOD0's FILTERED (a texel, a mip, holds many leaves' normals averaged into
  // one smooth dome), so the lobe widens by the spread the filter took out (in quadrature, Toksvig
  // style: the foliage mean 0.6 -> 0.9). At the leaves' own roughness the smooth crown tops caught
  // the sun as one sheet of grazing specular: a forest seen toward the sun read white. The spread
  // grows with the level read, so the widening does too (roughnessNode, below): none at level 0,
  // where a texel holds about one leaf's normal, all of it by level 3. uRoughness is the widened
  // value (the forest's merged far material takes it), uLeafRoughness the leaves' own.
  const uLeafRoughness = uniform(Math.min(1, p.roughness ?? 0.85));
  const uRoughness = uniform(Math.min(1, Math.sqrt((p.roughness ?? 0.85) ** 2 + 0.45)));
  const uWindWeight = uniform(p.windWeight ?? 0.9);
  // the receiver moves toward the sun by one depth step (8-bit depth over 2R) per mip footprint
  const uShadowBias = uniform(1 / 127.5);
  const uCoverGain = uniform(1); // the density at the switch, against the rung it replaces (calibrateImpostorCoverage)
  const uNearDist = uniform(0);  // the switch distance (the hero's calibration distance; bands: the species' switch)
  // the lit crown's colour against the rung it replaces, under the scene's own light (calibrateImpostorTone): one
  // reconstructed surface per pixel casts and receives less of the crown's shadow than LOD0's layers of leaves do,
  // so the impostor read 1.1-1.7x as bright as LOD0 at the switch with the sun behind the viewer, and darker than the
  // rung against the sun (the cards' backlight). A piecewise-linear curve in c, the cosine between the sun and the
  // viewer as seen from the crown's centre: its values at TONE_KNOTS (the first four in uTone, the last two in uToneEnd)
  const uTone = uniform(new Vector4(1, 1, 1, 1));
  const uToneEnd = uniform(new Vector2(1, 1));
  const uFarSun = uniform(farSunParams(p.opacity)); // the sun through the crown past the shadow map (farSunShare)

  const vA = varyingProperty('vec4', 'vImpA');       // frame A: uv, parallax slope
  const vB = varyingProperty('vec4', 'vImpB');
  const vC = varyingProperty('vec4', 'vImpC');
  const vCells = varyingProperty('vec4', 'vImpCells'); // iA, jA, iB, jB
  const vCellW = varyingProperty('vec4', 'vImpCellW'); // iC, jC, wA, wB
  const vCtr = varyingProperty('vec4', 'vImpCtr');     // centre (world), radius (scaled)
  const vRot = varyingProperty('vec4', 'vImpRot');     // cos yaw, sin yaw, tint amount, phase mode
  const vBase = varyingProperty('vec4', 'vImpBase');   // tree base (world), height (scaled)
  const vCan = varyingProperty('vec4', 'vImpCan');     // canopy origin (world), far-analytic share
  const vGain = varyingProperty('float', 'vImpGain');  // the coverage gain at this tree's distance
  const vLodBias = varyingProperty('float', 'vImpLodBias'); // the mip bias at this tree's distance
  const BD = p.bands ?? null;
  const vBand = BD ? varyingProperty('vec4', 'vImpBand') : null; // show (dissolve), sparse thinning, survivor, -

  const mat = new FarLitSSSMaterial({ side: DoubleSide, alphaTest: 0.35, roughness: 1, metalness: 0 });
  mat.name = BD ? (p.cheap ? 'impostor_forest_far' : 'impostor_forest') : 'impostor';

  mat.positionNode = Fn((_, builder) => {
    // (for a pass that asks how pixels move, temporal antialiasing: the quad turns with the camera, the plant stands still)
    const placed = (at) => { const local = modelWorldMatrixInverse.mul(vec4(at, 1)).xyz.toVar(); if (builder.needsPreviousData?.()) positionPrevious.assign(local); return local; };
    const aO = attribute('aImpOrigin', 'vec4'); // tree base (object space), scale
    // yaw, far-analytic share (grove: 1), tint amount (grove: 1), wind phase (0 per point, 1 per tree)
    const aP = attribute('aImpParams', 'vec4');
    const col0 = modelWorldMatrix.element(0).xyz;
    const mScale = length(col0);
    // the tree's own turn (aP.x) on top of its object's, which is read off the matrix as a cosine and a sine: the atan of a zero may be anything
    const flat = length(col0.xz).max(1e-6), c0 = col0.x.div(flat), s0 = col0.z.negate().div(flat), c1 = cos(aP.x), s1 = sin(aP.x);
    const cY = c0.mul(c1).sub(s0.mul(s1)), sY = s0.mul(c1).add(c0.mul(s1));
    const base = modelWorldMatrix.mul(vec4(aO.xyz, 1)).xyz;
    const s = aO.w.mul(mScale);
    // bands: the tree's share of the sparse band, its widening, its dissolve
    let growW = null, growH = null, show = null;
    if (BD) {
      const rank = attribute('aImpBand', 'float');
      const dv = length(base.sub(BD.uViewPos));
      const thin = smoothstep(BD.uSparse.y, BD.uSparse.z, dv);
      const survivor = rank.lessThan(BD.uSparse.x);
      growW = select(survivor, thin.mul(BD.uGrow.x).add(1), float(1));
      growH = select(survivor, thin.mul(BD.uGrow.y).add(1), float(1));
      const gone = mix(BD.uSparse.y, BD.uSparse.z, fract(rank.mul(91.73)));
      const leave = float(1).sub(smoothstep(gone.sub(BD.uSparse.w), gone.add(BD.uSparse.w), dv));
      const last = mix(BD.uFar.x, BD.uFar.y.sub(BD.uFar.z), fract(rank.mul(37.17)));
      // past the species' switch the impostor grows in over its LOD2 tree (the near bucket
      // draws it out to the end of this window, horizon-forest.js): from its densest coverage
      // outward (the fragment's `grown`), never see-through
      const nearIn = smoothstep(uNearDist, uNearDist.mul(BD.uGrow.z.add(1)), dv);
      show = select(survivor, float(1), leave).mul(float(1).sub(smoothstep(last.sub(BD.uFar.z), last.add(BD.uFar.z), dv)))
        .mul(select(nearIn.greaterThan(0), float(1), float(0)));
      vBand.assign(vec4(show, thin, select(survivor, float(1), float(0)), nearIn));
    }
    const C = BD ? base.add(rotY(uCenter, cY, sY).mul(s).mul(vec3(1, growH, 1))) : base.add(rotY(uCenter, cY, sY).mul(s));
    const Rs = uRadius.mul(s);
    // the density at the switch: LOD2's (the calibrated gain, impostor.js), easing to LOD0's own
    // over a quarter of the switch distance past it (uNearDist 0: not calibrated, LOD0's throughout).
    // The sun's shadow camera (orthographic) always takes LOD0's: the gain matches what the viewer
    // saw a moment before, the crown's shadow is the tree's (at the gain the far crowns lost a third
    // of their self-shadow and read 1.2-1.5x LOD0's luminance)
    const dView = BD ? length(base.sub(BD.uViewPos)) : length(cameraPosition.sub(C));
    const win = BD ? BD.uGrow.z : float(0.25);
    const shadowCam = cameraProjectionMatrix.element(3).w.greaterThan(0.5);
    vGain.assign(select(shadowCam, float(1), mix(uCoverGain, float(1), smoothstep(uNearDist, uNearDist.mul(win.add(1)), dView))));
    // and there the mip level read uLodBias finer than the pixel's footprint, easing to the footprint's own over the
    // same window (the main view only; uNearDist 0: none)
    vLodBias.assign(select(shadowCam.or(uNearDist.lessThanEqual(0)), float(0),
      uLodBias.mul(float(1).sub(smoothstep(uNearDist, uNearDist.mul(win.add(1)), dView)))));
    // which camera: perspective (main view) or orthographic (the sun's shadow camera)
    const ortho = cameraProjectionMatrix.element(3).w;
    const camBack = normalize(cameraWorldMatrix.element(2).xyz);
    const d = normalize(mix(cameraPosition.sub(C), camBack, ortho));
    // the quad, facing that camera (2 % margin over the sphere for perspective)
    const rh = vec2(d.z, d.x.negate());
    const rl = length(rh);
    const right = select(rl.greaterThan(1e-4), vec3(rh.x, 0, rh.y).div(rl.max(1e-4)), normalize(cameraWorldMatrix.element(0).xyz));
    const up = cross(d, right);
    // the three views of the triangle the view direction falls in
    const k = uGrid.sub(1);
    const g = clamp(hemiOctEncodeY(unrotY(d, cY, sY)).mul(0.5).add(0.5).mul(k), 0, k);
    const cell = floor(g).min(k.sub(1));
    const f = g.sub(cell);
    const upper = f.x.add(f.y).greaterThan(1);
    const cellA = select(upper, cell.add(vec2(1, 1)), cell);
    const cellB = select(upper, cell.add(vec2(0, 1)), cell.add(vec2(1, 0)));
    const cellC = select(upper, cell.add(vec2(1, 0)), cell.add(vec2(0, 1)));
    const wA = select(upper, f.x.add(f.y).sub(1), float(1).sub(f.x).sub(f.y));
    const wB = select(upper, float(1).sub(f.x), f.x);
    let qx = positionGeometry.x, qy = positionGeometry.y;
    if (tex.rects) {
      // trimmed quad (forest buckets): only the union of the three views' covered rectangles
      // (impostor.js frameCoverRects), projected on the quad's own axes, plus a margin for the
      // depth parallax (views <= ~12 degrees apart shift a texel by <= 0.21 R) and the sway
      const extent = (cellK) => {
        const fl = hemiOctDecodeY(cellK.div(k).mul(2).sub(1));
        const rL = frameRight(fl);
        const rw = rotY(rL, cY, sY), uw = rotY(cross(fl, rL), cY, sY);
        const r = texture(tex.rects, cellK.add(0.5).div(uGrid)).level(0).mul(2).sub(1); // [-1, 1] of the frame
        const px = dot(rw, right), qxx = dot(uw, right), py = dot(rw, up), qyy = dot(uw, up);
        const lo = vec2(min(r.x.mul(px), r.z.mul(px)).add(min(r.y.mul(qxx), r.w.mul(qxx))), min(r.x.mul(py), r.z.mul(py)).add(min(r.y.mul(qyy), r.w.mul(qyy))));
        const hi = vec2(max(r.x.mul(px), r.z.mul(px)).add(max(r.y.mul(qxx), r.w.mul(qxx))), max(r.x.mul(py), r.z.mul(py)).add(max(r.y.mul(qyy), r.w.mul(qyy))));
        return vec4(lo, hi);
      };
      const eA = extent(cellA), eB = extent(cellB), eC = extent(cellC);
      const lo = min(min(eA.xy, eB.xy), eC.xy).div(1.02).sub(0.22).max(-1);
      const hi = max(max(eA.zw, eB.zw), eC.zw).div(1.02).add(0.22).min(1);
      qx = mix(lo.x, hi.x, positionGeometry.x.mul(0.5).add(0.5));
      qy = mix(lo.y, hi.y, positionGeometry.y.mul(0.5).add(0.5));
    }
    const P = C.add(right.mul(qx).add(up.mul(qy)).mul(Rs.mul(1.02)));
    // each view's picture plane: where this corner's ray crosses it
    const O = mix(cameraPosition, P, ortho);
    const ray = mix(P.sub(cameraPosition), camBack.negate(), ortho);
    const toCam = normalize(ray).negate();
    const project = (cellK) => {
      const fl = hemiOctDecodeY(cellK.div(k).mul(2).sub(1));
      const rL = frameRight(fl);
      const fw = rotY(fl, cY, sY), rw = rotY(rL, cY, sY), uw = rotY(cross(fl, rL), cY, sY);
      const t = dot(C.sub(O), fw).div(dot(ray, fw).min(-1e-5));
      const rel = O.add(ray.mul(t)).sub(C);
      const uv = vec2(dot(rel, rw), dot(rel, uw)).div(Rs.mul(2)).add(0.5);
      const slope = vec2(dot(toCam, rw), dot(toCam, uw)).div(dot(toCam, fw).max(0.05));
      return vec4(uv, slope);
    };
    vA.assign(project(cellA));
    vB.assign(project(cellB));
    vC.assign(project(cellC));
    vCells.assign(vec4(cellA, cellB));
    vCellW.assign(vec4(cellC, wA, wB));
    vCtr.assign(vec4(C, Rs));
    vRot.assign(vec4(cY, sY, aP.z, aP.w));
    vBase.assign(vec4(base, uHeight.mul(s)));
    const canopy = base.add(rotY(uCanopy, cY, sY).mul(s));
    vCan.assign(vec4(canopy, smoothstep(60, 90, length(canopy.xz)).mul(aP.y)));
    if (!BD) return placed(P);
    // the drawn quad: widened about the crown's centre (the picture's rays stay the
    // unwidened tree's, so the picture stretches with it); a gone tree collapses
    const Pg = C.add(P.sub(C).mul(vec3(growW, growH, growW)).mul(select(show.greaterThan(0.002), float(1), float(0))));
    return placed(Pg);
  })();

  // ---- fragment: one of the three views per pixel, parallax-aligned, wind-shifted ----
  const C = vCtr.xyz, Rs = vCtr.w, cY = vRot.x, sY = vRot.y;
  const k = uGrid.sub(1);
  const duv = max(length(dFdx(vA.xy)), length(dFdy(vA.xy))).mul(uFrame);
  const lod = clamp(log2(duv.max(1e-6)).sub(vLodBias), 0, uMaxLod).toVar('impLod');
  // Magnified (a texel spans more than a pixel), a view's bilinear coverage is sharpened so its
  // edges stay a pixel wide: crisp leaves instead of soft, half-transparent smudges. The centre
  // 0.38 keeps a lone covered texel's area (a bilinear tent is above t over 4(1 - t + t ln t)
  // texels: 1.0 at t = 0.38, 0.61 at one half, which thinned needle speckle by 40 %). At a
  // texel a pixel or less this is the identity, and the mips' fractional coverage carries the
  // density.
  const sharp = float(1).div(duv.max(1e-4)).max(1).toVar('impSharp');
  const sharpen = (a) => clamp(a.sub(0.38).mul(sharp).add(0.38), 0, 1);
  const halfTexel = exp2(lod).mul(0.5).div(uFrame);
  const atlasUv = (cell, uv) => cell.add(clamp(uv, halfTexel, float(1).sub(halfTexel))).div(uGrid);
  // A plant of few, clear limbs (p.limbs: a Joshua tree, a cactus): one step along the parallax finds a leaf among many,
  // but walks past an arm three texels wide that stands off the view's plane, and between the three views the arms
  // dissolved. Here the ray is followed through the view's depth, nearest first, to the first surface it meets: from the
  // front, or from the side as long as it is no deeper behind the front than a limb is thick.
  const STEPS = 12, LIMB = 0.03;
  const follow = Fn(([cell, uv0, slope, level]) => {
    const at = vec2(uv0.add(slope.mul(texture(tex.nd, atlasUv(cell, uv0)).level(level).z.sub(0.5)))).toVar();
    Loop(STEPS, ({ i }) => {
      const h = float(0.5).sub(float(i).add(0.5).div(STEPS)).toVar();
      const q = atlasUv(cell, uv0.add(slope.mul(h))).toVar();
      const front = texture(tex.nd, q).level(level).z.sub(0.5).toVar();
      If(texture(tex.albedo, q).level(level).w.greaterThan(0.25).and(h.lessThan(front.add(0.5 / STEPS))).and(h.greaterThan(front.sub(LIMB))), () => {
        at.assign(uv0.add(slope.mul(clamp(front, h.sub(0.5 / STEPS), h.add(0.5 / STEPS)))));
        Break();
      });
    });
    return at;
  });
  const view = (cellRaw, vk) => {
    const cell = floor(cellRaw.add(0.5));
    const fl = hemiOctDecodeY(cell.div(k).mul(2).sub(1));
    const rL = frameRight(fl);
    const fw = rotY(fl, cY, sY), rw = rotY(rL, cY, sY), uw = rotY(cross(fl, rL), cY, sY);
    const toWorld = (uv, h) => C.add(rw.mul(uv.x.sub(0.5).mul(Rs.mul(2)))).add(uw.mul(uv.y.sub(0.5).mul(Rs.mul(2)))).add(fw.mul(h));
    // parallax: the depth under the plane hit moves the sample along the ray
    const nd0 = texture(tex.nd, atlasUv(cell, vk.xy)).level(lod);
    const uv1 = p.limbs ? follow(cell, vk.xy, vk.zw, lod).toVar() : vk.xy.add(vk.zw.mul(nd0.z.sub(0.5)));
    const p1 = toWorld(uv1, nd0.z.mul(2).sub(1).mul(Rs));
    // wind: LOD0's sway at this surface point (or at the tree base, for grove
    // trees, whose near rungs sway with one phase per tree)
    const leaf = smoothstep(0.004, 0.03, nd0.w);
    const ramp = clamp(p1.y.sub(vBase.y).div(vBase.w.mul(0.6).max(0.1)), 0, 1).mul(0.45);
    const phaseAt = mix(p1, vBase.xyz, vRot.w);
    const sway = windDir.mul(swayAt(phaseAt).mul(windStrength.mul(0.35)).mul(uWindWeight.mul(mix(ramp, 1, leaf))));
    const uv2 = uv1.sub(vec2(dot(sway, rw), dot(sway, uw)).div(Rs.mul(2)));
    const auv = atlasUv(cell, uv2);
    const alb = texture(tex.albedo, auv).level(lod);
    const nd = texture(tex.nd, auv).level(lod);
    // LOD0's shading normal, in the tree's own frame (impostor.js: hemi-oct about +y) -> world
    const nW = rotY(hemiOctDecodeY(nd.xy.mul(2).sub(1)), cY, sY);
    const pS = toWorld(uv2, nd.z.mul(2).sub(1).mul(Rs)).add(sway);
    // the alpha test's threshold, one per level-0 texel of this view: the kept texels belong to
    // the tree and travel with it (and with the sway), as LOD0's own alpha-tested leaves do
    const texel = floor(auv.mul(uGrid.mul(uFrame)));
    // (in [1/16, 15/16]: the test's soft band never lets an empty texel through, nor drops a full one)
    const cut = hash(texel.x.toUint().add(texel.y.toUint().mul(uint(4096)))).mul(0.875).add(0.0625);
    // the switch's density gain thins whole 4 x 4-texel clumps (LOD2's sparseness is gaps between
    // clusters; thinning texel by texel turned the crown into a pale dust at the switch)
    const clump = floor(texel.div(4));
    const clumpCut = hash(clump.x.toUint().add(clump.y.toUint().mul(uint(1024))).add(uint(0x9e3779b9)));
    return { alb, nd, nW, pS, cut, clumpCut, cell, uv: uv2, rise: vec2(rw.y, uw.y).div(Rs.mul(2)) };
  };
  // ONE view per pixel, picked with a chance in proportion to the cube of its barycentric weight: the
  // nearest view has most of the pixels, the next takes over as smoothly as the weights change (at the
  // plain weights three slightly different pictures were always mixed, a grain on trunks above all). Blending the three
  // (as before) averaged three different pictures wherever they disagree: needle speckle that
  // doesn't line up between views came out as a third of its coverage three times over (a pale,
  // see-through haze), and three different needles' normals averaged into a smoother, up-facing
  // one that shaded brighter than LOD0's leaves. A picked view keeps its own speckle and its own
  // normals, the views' shares of the crown still follow the weights continuously, and the pixel
  // costs three fetches instead of nine. The views take their shares of [0, 1) in a fixed order
  // (by atlas index), so crossing into the next grid triangle (a view leaves at weight 0, another
  // enters at 0) moves no pixel's pick.
  const wA = vCellW.z, wB = vCellW.w, wC = float(1).sub(wA).sub(wB);
  const idx = (c) => floor(c.y.add(0.5)).mul(uGrid).add(floor(c.x.add(0.5)));
  const iA = idx(vCells.xy), iB = idx(vCells.zw), iC = idx(vCellW.xy);
  const before = (i, j, w) => select(j.lessThan(i), w, float(0));
  const cubes = [wA, wB, wC].map((w) => w.max(0).pow(3)), all3 = cubes[0].add(cubes[1]).add(cubes[2]), [cA, cB, cC] = cubes.map((w) => w.div(all3));
  const startA = before(iA, iB, cB).add(before(iA, iC, cC));
  const startB = before(iB, iA, cA).add(before(iB, iC, cC));
  // The pick's noise, per screen pixel. (Per texel-sized cell of the tree's own quad was tried:
  // magnified, the texel grid showed as square blocks, nearer the old blobs than this fine stipple.)
  // Integer seeds: a float pixel id past 2^24 would repeat across neighbouring pixels.
  const u = hash(screenCoordinate.x.toUint().add(screenCoordinate.y.toUint().mul(uint(8192))));
  const pickA = u.greaterThanEqual(startA).and(u.lessThan(startA.add(cA)));
  const pickB = u.greaterThanEqual(startB).and(u.lessThan(startB.add(cB)));
  // Clear limbs (p.limbs) stand in the same place in all three views once the ray has been followed to them, so there the
  // views vote: a pixel is the plant's as far as they agree. The nearest view has by far the most votes, so its own leaves
  // show, and the next one takes over smoothly. A picked view would fray every arm's edge where they differ by a texel.
  const vote = () => {
    const votes = [wA, wB, wC].map((w) => w.max(0).pow(6).toVar()), sum = votes[0].add(votes[1]).add(votes[2]);
    const v = [view(vCells.xy, vA), view(vCells.zw, vB), view(vCellW.xy, vC)], share = votes.map((w, i) => sharpen(v[i].alb.w).mul(w).div(sum).toVar());
    const all = share[0].add(share[1]).add(share[2]).toVar(), mean = (of) => of(v[0]).mul(share[0]).add(of(v[1]).mul(share[1])).add(of(v[2]).mul(share[2])).div(all.max(1e-4));
    const most = (key) => select(share[0].greaterThanEqual(max(share[1], share[2])), v[0][key], select(share[1].greaterThanEqual(share[2]), v[1][key], v[2][key]));
    return { alb: vec4(mean((o) => o.alb.xyz), all).toVar(), nd: most('nd').toVar(), nW: mean((o) => o.nW), pS: most('pS'), cut: most('cut').mul(0.3).add(0.35), clumpCut: float(0), cell: most('cell'), uv: most('uv'), rise: most('rise') };
  };
  const P = p.limbs ? vote() : view(select(pickA, vCells.xy, select(pickB, vCells.zw, vCellW.xy)), select(pickA, vA, select(pickB, vB, vC)));
  // coverage: the share of this pixel the plant covers in the picked view. The albedo chain's
  // alpha is box-filtered (impostor.js), so a level's alpha IS the covered share of its footprint,
  // and the same density holds at every distance. (Before: each view voted at a 0.35 cut one mip
  // level coarser and a gain set how many views had to agree; a coverage-preserving chain fills
  // its share with the densest texels first, so at range the vote kept the trunk-near core and
  // the Douglas fir's lower limbs dropped out.)
  const coverRaw = (p.limbs ? P.alb.w : sharpen(P.alb.w)).toVar('impCoverRaw');
  // the switch's gain: under 1 a clump keeps its texels where the gain beats its threshold; over 1
  // (an impostor thinner than the rung it replaces) it thickens the partly covered texels
  // (Bark, which no light passes, is neither thinned nor diced: a trunk one or two texels wide came apart into dots.)
  const thick = P.nd.w.toVar('impThick'), leafy = smoothstep(0.004, 0.03, thick).toVar('impLeafy');
  // (No select() here: what one of its branches works out first, thick and leafy, would be missing everywhere else.)
  const thin = max(step(P.clumpCut.add(1e-6), vGain), leafy.oneMinus());
  const cover = coverRaw.mul(mix(vGain, thin, step(vGain, 0.9999))).toVar('impCover');
  const albedo = P.alb.xyz.toVar('impAlbedo');
  const nWorld = normalize(P.nW).toVar('impNormal');
  const surf = P.pS.toVar('impSurface');
  // Drawn as LOD0's leaves are, with an alpha test: a pixel keeps its texel where the coverage
  // beats that texel's threshold, so a far crown is a speckle of whole pixels of the right
  // density (alpha to coverage on the share itself drew every pixel part-covered, a pale haze
  // over the sky); a band 1/8 wide about the threshold rides alpha to coverage, so edges that
  // cross it stay antialiased.
  // (Clear limbs, and bark, are covered whole, so there the share itself can be the alpha, and only the leaves' fringe lets the
  // ground through.)
  const whole = (a) => clamp(a.sub(0.12).mul(1.3), 0, 1);
  const keep = (a) => (p.limbs ? whole(a) : mix(whole(a), clamp(a.sub(P.cut).mul(8).add(0.5), 0, 1), leafy));
  const shadowCut = p.limbs ? P.cut : mix(P.cut.mul(0.3).add(0.35), P.cut, leafy);

  // grove tint (foliage only) and, past the shadow frustum, the sun through the crown (farSunShare)
  const tint = mix(vec3(1), groveTint(vBase.xz), leafy.mul(vRot.z));
  mat.sunScaleNode = farSunShare(surf, C, Rs, vCan.w, uFarSun);
  const tone = toneCurveNode(uTone, uToneEnd, dot(normalize(cameraPosition.sub(C)), sunDirectionUniform)).toVar('impTone');
  // A host's snow (snow.js) lies where nothing stands above: a hand's breadth higher up, this view shows sky, or some part
  // of the tree far behind. So heads and boughs wear caps, as the near rungs do; what else looks up is dusted.
  const lit = Fn(() => {
    const c = albedo.mul(tint).toVar();
    // (everything the branch shares with the rest is worked out before it: what a branch computes first exists only there)
    const up = nWorld.y.toVar(), soft = leafy.toVar(), depth = P.nd.z.toVar(), here = P.uv.toVar(), rise = P.rise.toVar(), cell = P.cell.toVar(), level = lod.toVar(), wide = Rs.mul(2).toVar();
    If(snowCover.greaterThan(0), () => {
      const at = atlasUv(cell, here.add(rise.mul(mix(float(0.05), mix(float(0.1), float(0.24), soft), snowCover)))).toVar();
      const above = texture(tex.albedo, at).level(level).w.mul(smoothstep(-0.5, -0.2, texture(tex.nd, at).level(level).z.sub(depth).mul(wide)));
      const cap = smoothstep(0.25, 0.6, above).oneMinus().mul(p.limbs === 'bare' ? smoothstep(0.15, 0.6, up) : smoothstep(-0.3, 0.4, up).mul(0.6).add(0.4)); // (leaves catch it whichever way they turn, bare skin where it looks up)
      const dust = smoothstep(0.6, 1, up).mul(snowCover).mul(mix(float(0.4), float(0.12), soft));
      c.assign(mix(c, snowColor, cap.add(dust).min(0.95).mul(snowCover.mul(8).min(1))));
    });
    return c;
  })().mul(tone).toVar('impLit');
  // The shadow map takes the same test (maskShadowNode, its one sample a texel): the texels the
  // viewer sees are the ones that cast, and the crown passes the light its gaps pass, where the
  // vote's cut one level coarser cast a solid blob (the far crowns self-shadowed darker).
  mat.alphaTest = 0;
  mat.alphaToCoverage = true; keepsAlpha(mat);
  let alphaOut = null; // the alpha the pixel's samples are covered by (the tone calibration's white probe)
  const least = mix(float(0.5), float(0), sampled); // (a pass with one sample a pixel draws it whole or not at all)
  if (BD) {
    // A cheap discard first (the mask runs before any colour work): none of the three views has
    // coverage near this ray at mip 4 (a texel = 1/8 of a view, wider than any depth parallax
    // shift) -> the empty parts of the quad cost three fetches, not six.
    const coarse = (cellRaw, vk) => texture(tex.albedo, floor(cellRaw.add(0.5)).add(clamp(vk.xy, 0, 1)).div(uGrid)).level(float(4).min(uMaxLod)).w;
    const hit = max(max(coarse(vCells.xy, vA), coarse(vCells.zw, vB)), coarse(vCellW.xy, vC)).greaterThan(0.004);
    mat.maskNode = hit;
    // band colours (debug): every tree green until the sparse band; there survivors blue, leavers yellow
    const dbg = select(vBand.y.lessThan(0.001), vec3(0.2, 0.85, 0.3), select(vBand.z.greaterThan(0.5), vec3(0.2, 0.45, 1), vec3(1, 0.78, 0.1)));
    // growing in past the switch over its LOD2 tree (drawn to the window's end): the densest
    // coverage first, all of it by the end (t = vBand.w: 0 at the switch, 1 at the window's end);
    // the far dissolves (vBand.x) thin it through the same test, texel by texel
    const t = vBand.w.max(1e-3);
    const grown = clamp(cover.sub(float(1).sub(t)).div(t), 0, 1);
    const share = grown.mul(vBand.x).toVar('impShare');
    const alpha = keep(share).toVar('impAlpha');
    alphaOut = alpha;
    mat.maskShadowNode = hit.and(share.greaterThan(shadowCut));
    mat.colorNode = Fn(() => {
      alpha.lessThanEqual(least).discard();
      return vec4(mix(lit, dbg.mul(luminance(lit).mul(1.6).add(0.08)), BD.uDebug), alpha);
    })();
  } else {
    const alpha = keep(cover).toVar('impAlpha');
    alphaOut = alpha;
    mat.maskNode = alpha.greaterThan(least);
    mat.maskShadowNode = cover.greaterThan(shadowCut);
    mat.colorNode = vec4(lit, alpha);
  }
  mat.normalNode = normalize(cameraViewMatrix.mul(vec4(nWorld, 0)).xyz);
  // the widening by the level read (above): at the switch, read finer, the impostor keeps the glints LOD0's and the
  // cards' sunlit leaves catch (their roughness maps, per texel); widened throughout, its crown lost them (the
  // hornbeam's, seen with the sun behind the viewer: 15 % of LOD0's pixels near white, none of the impostor's)
  const leafR2 = uLeafRoughness.mul(uLeafRoughness);
  mat.roughnessNode = sqrt(leafR2.add(uRoughness.mul(uRoughness).sub(leafR2).mul(clamp(lod.div(3), 0, 1))));
  mat.metalnessNode = float(0);
  mat.thicknessColorNode = uTransmitHue.mul(thick).mul(tone);
  shineThrough(mat, p.light, p.light ? null : undefined, { leafy, tone }); // (leaves unlike a broad leaf bring numbers of their own, as on the near rungs)
  // the receiver moves toward the sun by the depth steps its footprint spans: a texel
  // of mip level `lod` averages 2^lod x 2^lod texels' depths, deeper into the crown
  // than its front leaves (at a constant bias the far crown self-shadowed more with
  // every halving: the white oak's far LOD fell to 0.74 of LOD0's luminance at 6x)
  if (!p.cheap) {
    mat.receivedShadowPositionNode = surf.add(sunDirectionUniform.mul(uShadowBias.mul(Rs).mul(exp2(lod))));
    const clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(surf, 1));
    mat.depthNode = clip.z.div(clip.w);
    // A see-through crown (foliage.selfShadowFloor) passes light: its received shadow never darkens it below this
    // share, as for its leaves and cards (leaf-cards.js, branch-cards.js). Without it the impostor read as a dark,
    // mottled mass beside the pale haze of the rung it replaces.
    if (p.selfShadowFloor != null) {
      const shadowFloor = uniform(p.selfShadowFloor);
      mat.receivedShadowNode = Fn(([shadow]) => shadow.mul(float(1).sub(shadowFloor)).add(shadowFloor));
    }
  }
  // N8AO: the scene MRT's receiver mask stays 0 here, as for every baked card
  mat.mrtNode = cardOutputs();

  return {
    material: mat,
    uniforms: { uGrid, uFrame, uMaxLod, uLodBias, uCenter, uRadius, uHeight, uCanopy, uTransmitHue, uRoughness, uLeafRoughness, uWindWeight, uShadowBias, uCoverGain, uNearDist, uFarSun, uTone, uToneEnd },
    // the blend's intermediate values, for the calibrations and debug views (an unlit material can
    // show them through this material's positionNode): blended albedo, coverage (before and after
    // the gain), the pixel's alpha, world normal, surface point, translucency, mip level
    nodes: { albedo, cover, coverRaw, alpha: alphaOut, normal: nWorld, surface: surf, thick, lod },
  };
}
