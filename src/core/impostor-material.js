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
// FRAGMENT (per view, then blended):
//   - the depth at the frame UV moves the sample along the parallax slope, so
//     the three views line up on the crown's real surface instead of ghosting
//     (the views are up to ~10 degrees apart);
//   - the pixel's surface point drives the wind: LOD0's own sway field (wind.js
//     swayAt, windStrength * 0.35 * weight) shifts the sample, so the far crown
//     ripples in step with the near rungs;
//   - albedo, shading normal, surface point and translucency blend by
//     weight * coverage; each view votes covered or not at the atlas chain's
//     own cutoff (one mip level coarser), and the alpha test cuts the weighted
//     votes times the per-bake gain.
// LIGHT: three's own lighting (sun, hemisphere sky, shadows) on the baked LOD0
// shading normals; shadows are RECEIVED at the reconstructed surface point
// (receivedShadowPositionNode) and the depth written is that point's depth, so
// the crown self-shadows like LOD0 and the impostor casts through the same
// alpha it shows. Translucency is LOD0's own thickness colour, baked (its
// luminance) and re-tinted with the species transmit colour; the SSS constants
// are the leaf / card ones. Past the shadow frustum (grove trees over ~60-90 m
// from the centre) the same analytic sun term as the forest cards takes over.
//
// BANDS (p.bands, the horizon forest: forest-scatter.js). Per instance, from its
// rank (aImpBand) and its distance to the VIEW camera (a uniform, so the sun's
// shadow pass sees the same trees): in the sparse band the trees of rank < keep
// widen (the quad and its picture stretch about the crown's centre: the picture's
// own geometry is the unstretched tree), every other tree leaves at its own
// distance, and far out the survivors leave one by one. A leaving tree dissolves
// through alpha to coverage (the scene pass's 4x MSAA: a share of each pixel's
// samples, no screen-space pattern); a gone tree's quad collapses. p.cheap drops
// the per-pixel depth and the received shadow (trees past the shadow map).

import { MeshSSSNodeMaterial, DoubleSide, Color, Vector3, Vector4 } from 'three/webgpu';
import {
  Fn, uniform, attribute, texture, vec2, vec3, vec4, float, varyingProperty,
  cameraPosition, cameraWorldMatrix, cameraProjectionMatrix, cameraViewMatrix,
  modelWorldMatrix, modelWorldMatrixInverse, positionGeometry,
  abs, max, min, clamp, mix, normalize, cross, dot, length, log2, exp2, floor,
  select, dFdx, dFdy, sin, cos, atan, fract, smoothstep, pow, mrt, output, normalView, luminance,
} from 'three/tsl';
import { windStrength, windDir, swayAt, sunDirectionUniform } from './wind.js';

// R_y(psi) and its inverse, from (cos psi, sin psi).
const rotY = (v, c, s) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
const unrotY = (v, c, s) => vec3(v.x.mul(c).sub(v.z.mul(s)), v.y, v.x.mul(s).add(v.z.mul(c)));

// impostor-layout.js hemiOctEncode / hemiOctDecode (y up) and the view-space
// normal pair (z toward the view).
const hemiOctEncodeY = (d) => {
  const s = abs(d.x).add(abs(d.z)).add(max(d.y, 0)).max(1e-6);
  const px = d.x.div(s), pz = d.z.div(s);
  return vec2(px.add(pz), px.sub(pz));
};
const hemiOctDecodeY = (e) => {
  const px = e.x.add(e.y).mul(0.5), pz = e.x.sub(e.y).mul(0.5);
  return normalize(vec3(px, float(1).sub(abs(px)).sub(abs(pz)), pz));
};
const hemiOctDecodeZ = (e) => {
  const px = e.x.add(e.y).mul(0.5), py = e.x.sub(e.y).mul(0.5);
  return normalize(vec3(px, py, float(1).sub(abs(px)).sub(abs(py))));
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
 * @param {number} [p.roughness=0.85]
 * @param {number} [p.windWeight=0.9]  foliage sway weight (LOD0's twig weights)
 * @param {number} [p.cutoff=0.35]  the cutoff the atlas's coverage chain holds (impostor.js BAKE_ALPHA_TEST)
 * @param {object} [p.bands]  horizon-forest bands (forestBandUniforms): instances carry aImpBand (rank)
 * @param {boolean} [p.cheap=false]  no per-pixel depth, no received shadow (trees past the shadow map)
 */
export function makeImpostorMaterial(tex, p) {
  const uGrid = uniform(p.grid);
  const uFrame = uniform(p.frameSize);
  const uMaxLod = uniform(Math.max(0, Math.log2(p.frameSize) - 1));
  const uCenter = uniform(new Vector3(...p.center));
  const uRadius = uniform(p.radius);
  const uHeight = uniform(p.height ?? p.radius * 1.6);
  const uCanopy = uniform(new Vector3(...(p.canopy ?? p.center)));
  const tr = p.transmit ?? [0.42, 0.62, 0.24];
  const lum = Math.max(1e-3, 0.2126 * tr[0] + 0.7152 * tr[1] + 0.0722 * tr[2]);
  const uTransmitHue = uniform(new Color().setRGB(tr[0] / lum, tr[1] / lum, tr[2] / lum));
  const uRoughness = uniform(p.roughness ?? 0.85);
  const uWindWeight = uniform(p.windWeight ?? 0.9);
  // the receiver moves toward the sun by ~2.5 depth steps (8-bit depth over 2R)
  const uShadowBias = uniform(2.5 / 127.5);
  const viewCutoff = p.cutoff ?? 0.35;
  const uCoverGain = uniform(1);
  const uNearDist = uniform(0); // bands: this species' switch distance (the impostor grows in past it)

  const vA = varyingProperty('vec4', 'vImpA');       // frame A: uv, parallax slope
  const vB = varyingProperty('vec4', 'vImpB');
  const vC = varyingProperty('vec4', 'vImpC');
  const vCells = varyingProperty('vec4', 'vImpCells'); // iA, jA, iB, jB
  const vCellW = varyingProperty('vec4', 'vImpCellW'); // iC, jC, wA, wB
  const vCtr = varyingProperty('vec4', 'vImpCtr');     // centre (world), radius (scaled)
  const vRot = varyingProperty('vec4', 'vImpRot');     // cos yaw, sin yaw, tint amount, phase mode
  const vBase = varyingProperty('vec4', 'vImpBase');   // tree base (world), height (scaled)
  const vCan = varyingProperty('vec4', 'vImpCan');     // canopy origin (world), far-analytic share
  const BD = p.bands ?? null;
  const vBand = BD ? varyingProperty('vec4', 'vImpBand') : null; // show (dissolve), sparse thinning, survivor, -

  const mat = new MeshSSSNodeMaterial({ side: DoubleSide, alphaTest: 0.35, roughness: 1, metalness: 0 });
  mat.name = BD ? (p.cheap ? 'impostor_forest_far' : 'impostor_forest') : 'impostor';

  mat.positionNode = Fn(() => {
    const aO = attribute('aImpOrigin', 'vec4'); // tree base (object space), scale
    // yaw, far-analytic share (grove: 1), tint amount (grove: 1), wind phase (0 per point, 1 per tree)
    const aP = attribute('aImpParams', 'vec4');
    const col0 = modelWorldMatrix.element(0).xyz;
    const mScale = length(col0);
    const yaw = atan(col0.z.negate(), col0.x).add(aP.x);
    const cY = cos(yaw), sY = sin(yaw);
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
      // draws it out to the end of this window, horizon-forest.js): opaque, from the core its
      // three views agree on outward (its vote gain ramps up), never see-through
      const nearIn = smoothstep(uNearDist, uNearDist.mul(BD.uGrow.z.add(1)), dv);
      show = select(survivor, float(1), leave).mul(float(1).sub(smoothstep(last.sub(BD.uFar.z), last.add(BD.uFar.z), dv)))
        .mul(select(nearIn.greaterThan(0), float(1), float(0)));
      vBand.assign(vec4(show, thin, select(survivor, float(1), float(0)), nearIn));
    }
    const C = BD ? base.add(rotY(uCenter, cY, sY).mul(s).mul(vec3(1, growH, 1))) : base.add(rotY(uCenter, cY, sY).mul(s));
    const Rs = uRadius.mul(s);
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
    if (!BD) return modelWorldMatrixInverse.mul(vec4(P, 1)).xyz;
    // the drawn quad: widened about the crown's centre (the picture's rays stay the
    // unwidened tree's, so the picture stretches with it); a gone tree collapses
    const Pg = C.add(P.sub(C).mul(vec3(growW, growH, growW)).mul(select(show.greaterThan(0.002), float(1), float(0))));
    return modelWorldMatrixInverse.mul(vec4(Pg, 1)).xyz;
  })();

  // ---- fragment: three views, parallax-aligned, wind-shifted, blended ---------
  const C = vCtr.xyz, Rs = vCtr.w, cY = vRot.x, sY = vRot.y;
  const k = uGrid.sub(1);
  const duv = max(length(dFdx(vA.xy)), length(dFdy(vA.xy))).mul(uFrame);
  const lod = clamp(log2(duv.max(1e-6)), 0, uMaxLod).toVar('impLod');
  const halfTexel = exp2(lod).mul(0.5).div(uFrame);
  const atlasUv = (cell, uv) => cell.add(clamp(uv, halfTexel, float(1).sub(halfTexel))).div(uGrid);
  const view = (cellRaw, vk) => {
    const cell = floor(cellRaw.add(0.5));
    const fl = hemiOctDecodeY(cell.div(k).mul(2).sub(1));
    const rL = frameRight(fl);
    const fw = rotY(fl, cY, sY), rw = rotY(rL, cY, sY), uw = rotY(cross(fl, rL), cY, sY);
    const toWorld = (uv, h) => C.add(rw.mul(uv.x.sub(0.5).mul(Rs.mul(2)))).add(uw.mul(uv.y.sub(0.5).mul(Rs.mul(2)))).add(fw.mul(h));
    // parallax: the depth under the plane hit moves the sample along the ray
    const nd0 = texture(tex.nd, atlasUv(cell, vk.xy)).level(lod);
    const uv1 = vk.xy.add(vk.zw.mul(nd0.z.sub(0.5)));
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
    // the vote reads coverage one level coarser: same share (the chain holds it), but
    // in blobs twice the size, which neighbouring views overlap on instead of
    // disagreeing needle by needle
    const voteAlpha = texture(tex.albedo, auv).level(lod.add(1).min(uMaxLod)).w;
    const nd = texture(tex.nd, auv).level(lod);
    const nV = hemiOctDecodeZ(nd.xy.mul(2).sub(1));
    const nW = rw.mul(nV.x).add(uw.mul(nV.y)).add(fw.mul(nV.z));
    const pS = toWorld(uv2, nd.z.mul(2).sub(1).mul(Rs)).add(sway);
    return { alb, voteAlpha, nd, nW, pS };
  };
  const A = view(vCells.xy, vA), B = view(vCells.zw, vB), Cv = view(vCellW.xy, vC);
  const wA = vCellW.z, wB = vCellW.w, wC = float(1).sub(wA).sub(wB);
  const aA = A.alb.w.mul(wA), aB = B.alb.w.mul(wB), aC = Cv.alb.w.mul(wC);
  const wsum = aA.add(aB).add(aC);
  // coverage: each view votes covered where its alpha passes the cutoff its coverage
  // chain holds, and the votes add up by the views' weights (continuous as the
  // camera moves). Deciding per view keeps the far LOD's density as it shrinks: the
  // chain holds each view's passing share at every mip level, but only at that
  // cutoff. Thresholding the blended raw alpha with a gain off 1 moved the effective
  // cutoff away from it, and the white oak's impostor was gone at 1.5x its switch
  // distance (gain 0.375: the views' alpha had to agree above 0.93).
  const vote = (a, w) => select(a.greaterThan(viewCutoff), w, float(0));
  const coverRaw = vote(A.voteAlpha, wA).add(vote(B.voteAlpha, wB)).add(vote(Cv.voteAlpha, wC)).toVar('impCoverRaw');
  // uCoverGain: set per bake by calibrateImpostorCoverage (impostor.js) so that, at
  // the switch, the impostor covers as many pixels as the rung it replaces: the alpha
  // test passes a pixel where views of weight >= 0.35 / gain vote for it. Between two
  // view directions only what the views share passes at the lower gains, so the
  // density still swells a little at each view direction in an orbit (one mip level
  // coarser votes halved the frame-to-frame change). Tried and dropped, both keeping
  // the mean coverage the same whichever views the camera is between: alpha-to-
  // coverage (the gain became transparency over the whole crown, a pale see-through
  // tree) and a screen-space dither (a screen-door lattice over the white oak's and
  // Douglas fir's crowns at their gains of ~0.6).
  const cover = coverRaw.mul(uCoverGain).toVar('impCover');
  const inv = float(1).div(wsum.max(1e-4));
  const albedo = A.alb.xyz.mul(aA).add(B.alb.xyz.mul(aB)).add(Cv.alb.xyz.mul(aC)).mul(inv).toVar('impAlbedo');
  const nWorld = normalize(A.nW.mul(aA).add(B.nW.mul(aB)).add(Cv.nW.mul(aC))).toVar('impNormal');
  const surf = A.pS.mul(aA).add(B.pS.mul(aB)).add(Cv.pS.mul(aC)).mul(inv).toVar('impSurface');
  const thick = A.nd.w.mul(aA).add(B.nd.w.mul(aB)).add(Cv.nd.w.mul(aC)).mul(inv).toVar('impThick');
  const leafy = smoothstep(0.004, 0.03, thick);

  // grove tint (foliage only) and, past the shadow frustum, the forest cards' analytic sun term
  const tint = mix(vec3(1), groveTint(vBase.xz), leafy.mul(vRot.z));
  const domeDir = normalize(normalize(surf.sub(vCan.xyz)).add(vec3(0, 0.45, 0)));
  const sunFacing = dot(domeDir, sunDirectionUniform).mul(0.5).add(0.5);
  const occl = mix(float(1), pow(sunFacing, 1.4).mul(0.78).add(0.22), vCan.w);
  const lit = albedo.mul(tint).mul(occl);
  if (BD) {
    // Two discards. First a cheap one (the mask runs before any colour work): none of the three
    // views has coverage near this ray at mip 4 (a texel = 1/8 of a view, wider than any depth
    // parallax shift) -> the empty parts of the quad cost three fetches, not twelve. Then the
    // real alpha test on the votes (it discards in the shadow pass too, through the colour's
    // alpha). Alpha carries the dissolve to the samples (alpha to coverage), so a leaving tree
    // fades out per pixel.
    const coarse = (cellRaw, vk) => texture(tex.albedo, floor(cellRaw.add(0.5)).add(clamp(vk.xy, 0, 1)).div(uGrid)).level(float(4).min(uMaxLod)).w;
    mat.maskNode = max(max(coarse(vCells.xy, vA), coarse(vCells.zw, vB)), coarse(vCellW.xy, vC)).greaterThan(0.004);
    // band colours (debug): every tree green until the sparse band; there survivors blue, leavers yellow
    const dbg = select(vBand.y.lessThan(0.001), vec3(0.2, 0.85, 0.3), select(vBand.z.greaterThan(0.5), vec3(0.2, 0.45, 1), vec3(1, 0.78, 0.1)));
    mat.alphaTest = 0;
    mat.alphaToCoverage = true;
    // growing in past the switch: the gain ramps from "all three views agree" (0.35) to the calibrated one
    const coverIn = coverRaw.mul(mix(float(0.35), uCoverGain, vBand.w));
    mat.colorNode = Fn(() => {
      coverIn.lessThanEqual(0.35).discard();
      return vec4(mix(lit, dbg.mul(luminance(lit).mul(1.6).add(0.08)), BD.uDebug), vBand.x);
    })();
  } else {
    mat.colorNode = vec4(lit, cover);
  }
  mat.normalNode = normalize(cameraViewMatrix.mul(vec4(nWorld, 0)).xyz);
  mat.roughnessNode = uRoughness;
  mat.metalnessNode = float(0);
  mat.thicknessColorNode = uTransmitHue.mul(thick);
  mat.thicknessDistortionNode = uniform(0.3);
  mat.thicknessAmbientNode = uniform(0.16);
  mat.thicknessAttenuationNode = uniform(1.0);
  mat.thicknessPowerNode = uniform(6.0);
  mat.thicknessScaleNode = uniform(3.0);
  // the receiver moves toward the sun by the depth steps its footprint spans: a texel
  // of mip level `lod` averages 2^lod x 2^lod texels' depths, deeper into the crown
  // than its front leaves (at a constant bias the far crown self-shadowed more with
  // every halving: the white oak's far LOD fell to 0.74 of LOD0's luminance at 6x)
  if (!p.cheap) {
    mat.receivedShadowPositionNode = surf.add(sunDirectionUniform.mul(uShadowBias.mul(Rs).mul(exp2(lod))));
    const clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(surf, 1));
    mat.depthNode = clip.z.div(clip.w);
  }
  // N8AO: the scene MRT's receiver mask stays 0 here, as for every baked card
  mat.mrtNode = mrt({ output, normal: normalView, aomask: float(0) });

  return {
    material: mat,
    uniforms: { uGrid, uFrame, uMaxLod, uCenter, uRadius, uHeight, uCanopy, uTransmitHue, uRoughness, uWindWeight, uShadowBias, uCoverGain, uNearDist },
    // the blend's intermediate values, for the coverage calibration and debug views (an unlit material
    // can show them through this material's positionNode): blended albedo, coverage (before and after
    // the gain), world normal, surface point, translucency, mip level
    nodes: { albedo, cover, coverRaw, normal: nWorld, surface: surf, thick, lod },
  };
}
