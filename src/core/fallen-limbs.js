// Fallen limbs: dead branch pieces scattered on the terrain around the tree.
// A few reusable gnarled variants (mini dichotomous skeletons, no foliage),
// textured with the species bark, INSTANCED like the rocks — but placed with
// real RESTING contact: each piece has settled flat (its forks in the ground
// plane), lies on the plane fitted to the ground under it, and is let down
// until its lowest wood sits just inside the ground. No propped ends, no
// floating tips, no buried logs.

import {
  Group, InstancedMesh, Matrix4, Quaternion, Vector3, Euler,
  MeshStandardNodeMaterial, Color,
} from 'three/webgpu';
import { Rng } from './rng.js';
import { generateDichotomous, buildMergedMesh } from './dichotomous.js';

// How much of its forks' and kinks' rise out of the ground plane a settled limb keeps.
const SETTLE = 0.25;

// One dead limb: a short, strongly-kinked forked branch grown along +Y, then
// laid along +X and settled flat. Reuses the dichotomous grammar so the wood
// language (kinks, V-forks, taper) matches the standing trees.
function limbGeometry(rng, seedTag) {
  const params = {
    trunks: 1,
    firstForkHeight: 0.28,
    armLength: 0.24,
    armFalloff: 0.8,
    forkGenerations: 3,
    branchiness: 0.75,
    forkSpread: 34,
    forkTriChance: 0.1,
    curlUp: 0,             // dead wood: no tropism
    armBend: 14,
    gnarliness: 26,        // weathered, erratic
    continuationKink: 18,
    forkRadiusKeep: 0.7,
    trunkRadius: 0.028,
    trunkFlare: 1.25,      // torn root/break end reads thicker
    trunkSegRes: 4,
    branchRepel: 0.3,
    minRadius: 0.004,
    radialSegs: 6,
    segCurveRes: 2,
    tileWorldSize: 0.5,
  };
  const { stems } = generateDichotomous(params, new Rng(`limb:${seedTag}`));
  // Settle the skeleton before it is meshed (the wood stays round): lay it down (growth axis +Y -> ground axis +X),
  // turn it about that axis until its forks spread least upward, and keep only a share of what still rises out of
  // that plane. Grown upright, the forks fan out all round the axis; laid down as grown, one fork's tip propped the
  // whole piece up to ~40 cm off the ground. A fallen limb settles until its forks lie on the ground.
  const pts = [...new Set(stems.flatMap((s) => s.points))];
  for (const p of pts) p.set(p.y, -p.x, p.z);
  let my = 0, mz = 0;
  for (const p of pts) { my += p.y; mz += p.z; }
  my /= pts.length; mz /= pts.length;
  let syy = 0, szz = 0, syz = 0;
  for (const p of pts) { const y = p.y - my, z = p.z - mz; syy += y * y; szz += z * z; syz += y * z; }
  const spreadUp = (phi) => { const c = Math.cos(phi), s = Math.sin(phi); return c * c * syy - 2 * s * c * syz + s * s * szz; };
  const phi0 = 0.5 * Math.atan2(2 * syz, syy - szz);
  const phi = spreadUp(phi0) < spreadUp(phi0 + Math.PI / 2) ? phi0 : phi0 + Math.PI / 2;
  const c = Math.cos(phi), s = Math.sin(phi);
  for (const p of pts) {
    const y = p.y - my, z = p.z - mz;
    p.set(p.x, my + (y * c - z * s) * SETTLE, mz + y * s + z * c);
  }
  const geometry = buildMergedMesh(stems, params);
  geometry.computeBoundingBox();
  return geometry;
}

// A strided handful of a piece's vertices: its rest pose is solved on these.
function restSamples(geo, n = 120) {
  const p = geo.attributes.position, step = Math.max(1, Math.floor(p.count / n)), out = [];
  for (let k = 0; k < p.count; k += step) out.push(new Vector3().fromBufferAttribute(p, k));
  return out;
}

/**
 * @param {object} opts { barkTexture, barkNormal, barkRoughness, sampler, seed, flatRadius, count,
 *   places: [x, z] for each piece instead of anywhere round the plant (driftwood: strand.js), size: [least, most], tint }
 * @returns {Group|null}
 */
export function buildFallenLimbs(opts = {}) {
  if (!opts.barkTexture) return null;
  // Own STATIC material — the species bark material carries the live wind
  // vertex node, and dead wood lying on the ground must not sway. Slight grey
  // pull sells weathered deadfall against the living trunk's warmer bark.
  const mat = new MeshStandardNodeMaterial({
    map: opts.barkTexture,
    normalMap: opts.barkNormal ?? null,
    roughnessMap: opts.barkRoughness ?? null,
    color: opts.tint ?? new Color(0xc9c4b8),
    roughness: opts.barkRoughness ? 1.0 : 0.95,
    metalness: 0,
  });
  const rng = new Rng(`limbs:${opts.seed ?? 1}`);
  const flatR = opts.flatRadius ?? 15;
  const count = opts.count ?? 14;
  const heightAt = opts.sampler?.heightAt ?? (() => 0);
  const maxR = (opts.sampler?.R ?? 75) * 0.6;

  const variants = Array.from({ length: 3 }, (_, i) => limbGeometry(rng, `${opts.seed ?? 1}:${i}`));
  const samples = variants.map((g) => restSamples(g));

  const group = new Group();
  group.name = 'fallenLimbs';
  const m = new Matrix4();
  const q = new Quaternion();
  const qYaw = new Quaternion();
  const qTilt = new Quaternion();
  const pos = new Vector3();
  const scl = new Vector3();
  const perVariant = variants.map(() => []);
  const Y = new Vector3(0, 1, 0);

  for (let i = 0; i < count; i++) {
    const vi = i % variants.length;
    const a = rng.range(0, Math.PI * 2);
    // Bias under/near the canopy (limbs fall from the tree) with a tail
    // scattered out into the field.
    const r = rng.next() < 0.6 ? rng.range(1.6, flatR * 0.7) : flatR * 0.7 + (maxR - flatR * 0.7) * rng.next();
    const [x, z] = opts.places?.[i] ?? [Math.cos(a) * r, Math.sin(a) * r];
    const s = rng.range(...(opts.size ?? [0.6, 1.5]));
    const yaw = rng.range(0, Math.PI * 2);

    // RESTING pose: the piece (its forks already flat) lies on the plane fitted to the ground under its outline,
    // turned a little about its own length, then is let down until its lowest wood sinks ~1.5 cm into the
    // ground under it, vertex by vertex: so it lies along the ground, not propped on one end or one fork.
    qYaw.setFromEuler(new Euler(0, yaw, 0));
    const pts = samples[vi].map((v) => v.clone().multiplyScalar(s).applyQuaternion(qYaw));
    let sw = 0, sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0, sh = 0, sxh = 0, szh = 0;
    for (const v of pts) {
      const h = heightAt(x + v.x, z + v.z);
      sw++; sx += v.x; sz += v.z; sxx += v.x * v.x; szz += v.z * v.z; sxz += v.x * v.z; sh += h; sxh += v.x * h; szh += v.z * h;
    }
    // least squares h = a + b x + c z over the outline (the 3 x 3 normal equations, Cramer's rule)
    const det3 = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    const A = [sw, sx, sz, sx, sxx, sxz, sz, sxz, szz];
    const D = det3(A);
    let b = 0, c = 0;
    if (Math.abs(D) > 1e-9) {
      b = det3([sw, sh, sz, sx, sxh, sxz, sz, szh, szz]) / D;
      c = det3([sw, sx, sh, sx, sxx, sxh, sz, sxz, szh]) / D;
    }
    qTilt.setFromUnitVectors(Y, new Vector3(-b, 1, -c).normalize());
    q.copy(qTilt).multiply(qYaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), rng.vary(0, 0.08)));
    let lift = -Infinity;
    for (const v0 of samples[vi]) {
      const v = v0.clone().multiplyScalar(s).applyQuaternion(q);
      lift = Math.max(lift, heightAt(x + v.x, z + v.z) - v.y);
    }
    pos.set(x, lift - 0.015, z);
    scl.setScalar(s);
    perVariant[vi].push(new Matrix4().compose(pos, q, scl));
  }

  perVariant.forEach((mats, vi) => {
    if (!mats.length) return;
    const im = new InstancedMesh(variants[vi], mat, mats.length);
    mats.forEach((mm, i) => im.setMatrixAt(i, mm));
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = true;
    im.receiveShadow = true;
    group.add(im);
  });
  group.userData.material = mat; // disposal alongside the environment
  return group;
}
