// Shared wind system: one set of uniforms driving TSL vertex sway on the tree
// (bark cylinders via the baked aWind weight, foliage cards via per-anchor
// weights + per-instance flutter) and the ground grass. GUI writes the
// uniforms directly — wind changes never trigger a rebuild.
//
// Not exported to glTF (vertex animation is engine-specific); the aWind
// attribute stays available in the app for future engine-side wind.
//
// PIPELINE FACT (verified by reading the COMPILED WGSL, r184 WebGPU backend —
// do not trust the JS setupPosition order): for InstancedMeshes the instance
// matrix is composed into the model transform AFTER positionNode runs. Inside
// positionNode, positionLocal is the RAW quad-local vertex and positionWorld
// is modelWorld·(raw local) — NO instance transform. Consequences for any
// instanced wind:
//   phase     — positionWorld is ~the mesh origin for every instance: all
//               leaves share one phase while branch vertices ripple by true
//               position. THE leaf-detachment mechanism. Fix: per-instance
//               aAnchorPos (anchor in the mesh's object space); phase from
//               modelWorld·aAnchorPos — byte-identical to the bark's phase
//               at that point.
//   direction — offsets added here get instance-ROTATED afterward. Fix:
//               per-instance aWindVec = R⁻¹S⁻¹·windDir so the downstream
//               transform maps the offset back onto the true world heading.
//   amplitude — offsets get instance-SCALED afterward; aWindVec's /S folds
//               that away.

import { Vector3 } from 'three/webgpu';
import { Fn, uniform, time, sin, mix, normalize, positionLocal, positionWorld, positionGeometry, attribute, float, vec3, vec4, modelWorldMatrix, uv } from 'three/tsl';

export const windStrength = uniform(0.5); // 0..1 (GUI)
/** 1 while the far impostor is baked (impostor.js): what the leaves of a dense head throw on each other as shadow, the
 *  shadow map gives the near rungs; a picture must bring it along (yucca-leaves.js). */
export const inBake = uniform(0);
export const windSpeed = uniform(1.0);    // gust tempo multiplier (GUI)
// Fixed heading, exported so instance builders can pre-transform it into each
// instance's local frame (see aWindVec above).
export const WIND_DIR = new Vector3(0.85, 0, 0.53).normalize();
export const windDir = uniform(WIND_DIR.clone());

// Shared sun direction (main.js updateSun writes it) — lets far materials that
// sit OUTSIDE the shadow frustum fake their own sun occlusion analytically.
export const sunDirectionUniform = uniform(new Vector3(0.5, 0.7, 0.5));

// Two-octave sway at an explicit phase-driving world position, so the canopy
// ripples instead of rocking as one rigid body. (The far impostor samples it at
// each pixel's reconstructed surface point, so it sways in step with LOD0.)
export function swayAt(phaseWorld, phaseScale = 1) {
  const t = time.mul(windSpeed);
  const phase = phaseWorld.x.mul(0.35).add(phaseWorld.z.mul(0.27)).mul(phaseScale);
  return sin(t.mul(1.15).add(phase)).mul(0.72)
    .add(sin(t.mul(2.63).add(phase.mul(1.9))).mul(0.28));
}

// The weight of the sway, the first number of aWind; the second, where there is one, is how much sky the wood sees (leaf-light.js woodInLeaves).
// Both read it by the same type: three tells attribute nodes apart by their names alone, and whoever asks second gets what the first one asked for.
const barkWeight = Fn((_, builder) => (builder.geometry.getAttribute('aWind')?.itemSize === 2 ? attribute('aWind', 'vec2').x : attribute('aWind', 'float')));

// Branch cylinders on the HERO tree (plain Mesh — positionLocal IS tree space
// and positionWorld is true world): amplitude from the baked aWind (0 at trunk
// base → 1 at tips). The sway PHASE is taken from the stem CENTERLINE
// (aStemCenter), not the offset surface vertex — otherwise a thick trunk's
// surface sways on a different phase than the centerline-anchored foliage
// (aAnchorPos) and the skirts clip through it. Both now share the centerline.
export function barkWindPosition() {
  const amp = windStrength.mul(0.35).mul(barkWeight());
  const centerWorld = modelWorldMatrix.mul(vec4(attribute('aStemCenter', 'vec3'), 1)).xyz;
  return positionLocal.add(windDir.mul(swayAt(centerWorld).mul(amp)));
}

// Branch cylinders on FOREST INSTANCES: same per-vertex aWind amplitude, but
// heading and phase come from per-slot instance attributes (see pipeline note
// at the top). A whole slot shares one phase — the distant copy sways
// coherently, which is exactly what keeps its cards welded to its branches.
export function instancedBarkWindPosition() {
  const amp = windStrength.mul(0.35).mul(barkWeight());
  const anchorWorld = modelWorldMatrix.mul(vec4(attribute('aAnchorPos', 'vec3'), 1)).xyz;
  return positionLocal.add(attribute('aWindVec', 'vec3').mul(swayAt(anchorWorld).mul(amp)));
}

// Foliage cards (leaves + branch cards; always instanced): aWindVec carries
// R⁻¹S⁻¹·windDir × (fork-continuous twig weight at the anchor) — direction,
// downstream-scale compensation, AND amplitude packed into one vec3, because
// WebGPU allows only 8 vertex buffers and a separate weight attribute blew
// the forest-card pipeline past it. Sway phase comes from modelWorld·
// aAnchorPos — so the card base receives the exact world offset its twig
// surface does. The whole card shares its anchor's phase (a rigid
// translation; losing the sub-30cm phase gradient across one leaf is
// invisible). Flutter scales by leaf-LOCAL height: zero at the anchor.
export function foliageWindPosition(withFlutter = true, flutterScale = 1) {
  const windLocal = attribute('aWindVec', 'vec3'); // heading × weight, instance frame
  const anchorWorld = modelWorldMatrix.mul(vec4(attribute('aAnchorPos', 'vec3'), 1)).xyz;
  const base = windLocal.mul(swayAt(anchorWorld).mul(windStrength.mul(0.35)));
  // withFlutter=false: CROSSED card pairs skip the flutter term entirely. Its
  // phase rides the RANDOM per-instance aThickness and its vector is instance-
  // LOCAL, so the two halves of a cross flutter apart at the shared seam. The
  // base sway alone is world-identical across the pair (aWindVec is per-copy
  // pre-rotated) → the cross stays welded. aThickness itself must stay random —
  // it also drives SSS thickness color (zeroing it shifted the leaf color).
  if (!withFlutter) return positionLocal.add(base);
  const rnd = attribute('aThickness', 'vec4').x; // 0.4..1 per instance
  const local = positionGeometry.y.max(0.0);
  const flutterT = time.mul(windSpeed).mul(5.2).add(rnd.mul(37.7));
  // Gate flutter by the anchor's wind weight (carried in aWindVec's length ≈
  // weight/size): a leaf whose twig is pinned must not shimmer — low-anchored
  // shrub sprays fluttering over dead-still wood read as broken wind.
  const gate = windLocal.length().mul(2.5).clamp(0, 1);
  const flutter = vec3(sin(flutterT), sin(flutterT.mul(1.31)).mul(0.6), sin(flutterT.mul(0.77)))
    .mul(windStrength.mul(0.05 * flutterScale)).mul(rnd).mul(local).mul(gate);
  return positionLocal.add(base).add(flutter);
}

// Dev-only probe hook: lets a browser-console harness build tiny meshes that
// run the EXACT wind node graphs and measure their GPU displacement (see the
// wind-weld debugging session). No effect on the app.
if (typeof window !== 'undefined') {
  window.__windProbe = {
    barkWindPosition, foliageWindPosition, instancedBarkWindPosition, windStrength, windSpeed,
    tsl: { uniform, positionWorld, positionGeometry, positionLocal, attribute, vec3, vec4, float },
  };
}

// Grass blades: bottom pinned, tips bend — quadratic in local height so the
// base never slides off the ground. (Instanced: per-blade rotated bend
// directions and near-uniform phase — reads as natural chaos on grass, so it
// deliberately skips the aWindVec/aAnchorPos machinery.)
export function grassWindPosition(bladeHeight = 1) {
  const k = positionLocal.y.div(float(bladeHeight)).pow(2);
  const amp = windStrength.mul(0.22);
  const gust = swayAt(positionWorld, 2.2).mul(amp);
  const jitterT = time.mul(windSpeed).mul(3.1).add(positionWorld.z.mul(1.7)).add(positionWorld.x.mul(1.3));
  const jitter = sin(jitterT).mul(amp).mul(0.25);
  return positionLocal.add(windDir.mul(gust.add(jitter)).mul(k));
}

// Instanced ground-cover cards: pinned at the root like grass, but with
// per-instance phase and a pre-transformed wind vector. This keeps wide,
// rotated clumps such as reeds welded together while their tips sway in one
// world-space direction. Builders provide aAnchorPos and aWindVec.
export function groundCoverWindPosition(amount = 0.16) {
  const k = uv().y.mul(uv().y);
  const amp = windStrength.mul(amount);
  const anchorWorld = modelWorldMatrix.mul(vec4(attribute('aAnchorPos', 'vec3'), 1)).xyz;
  const gust = swayAt(anchorWorld, 2).mul(amp);
  const jitterT = time.mul(windSpeed).mul(3)
    .add(anchorWorld.z.mul(1.7))
    .add(anchorWorld.x.mul(1.3));
  const jitter = sin(jitterT).mul(amp).mul(0.18);
  return positionLocal.add(attribute('aWindVec', 'vec3').mul(gust.add(jitter).mul(k)));
}

/** Runs `work` (async) with the wind held still: a crown measured while it sways is up to an eighth brighter or darker each time. */
export async function stilled(work) {
  const was = windStrength.value;
  windStrength.value = 0;
  try { return await work(); } finally { windStrength.value = was; }
}
