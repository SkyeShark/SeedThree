// Fallen limbs: dead branch pieces scattered on the terrain around the tree.
// A few reusable gnarled variants (mini dichotomous skeletons, no foliage),
// textured with the species bark, INSTANCED like the rocks — but placed with
// real RESTING contact: each piece has settled flat (its forks in the ground
// plane), lies on the plane fitted to the ground under it, and is let down
// until its lowest wood sits just inside the ground. No propped ends, no
// floating tips, no buried logs.

import {
  Group, InstancedMesh, Matrix4, Quaternion, Vector3, Euler, BufferGeometry, Float32BufferAttribute,
  MeshStandardNodeMaterial, Color,
} from 'three/webgpu';
import { attribute, float, mix, normalMap, step, texture, uv, vec3 } from 'three/tsl';
import { Rng } from './rng.js';
import { generateDichotomous, buildMergedMesh } from './dichotomous.js';

// How much of its forks' and kinks' rise out of the ground plane a settled limb keeps.
const SETTLE = 0.25;
// How much wood the picture of the torn ends shows (m): assets/bark/broken_wood_albedo.png.
const TORN_METRES = 0.16;

// The thick end, where the piece broke off its tree: a rough slope through the wood, up to the side where the last fibres
// held, splinters standing on it, and the bark ending in teeth all round. The tube (buildMergedMesh) closes all its other
// ends itself; its first `sides` + 1 corners are the ring at its foot. aTorn: 0 where there is bark, else how light the wood is.
function tearFoot(tube, sides, rng, metres) {
  const { position: P, normal: N, uv: U } = tube.attributes, at = (i) => new Vector3().fromBufferAttribute(P, i), TAU = Math.PI * 2;
  const middle = (first) => { const c = new Vector3(); for (let j = 0; j < sides; j++) c.add(at(first + j)); return c.divideScalar(sides); };
  const foot = middle(0), above = middle(sides + 1), out = foot.clone().sub(above).normalize(), thick = at(0).distanceTo(foot);
  const bark = (U.getY(sides + 1) - U.getY(0)) / foot.distanceTo(above); // (the picture's way along the stem, a metre)
  // the break: up along `rise`, whose other way across is `flat`; places on it in shares of the girth
  const e1 = new Vector3(0, 0, 1).cross(out).normalize(), lean = rng.range(0, TAU), rise = e1.clone().applyAxisAngle(out, lean), flat = out.clone().cross(rise), slope = rng.range(0.7, 1.7);
  const high = (up) => slope * Math.min(1, Math.max(0, 0.42 + 0.58 * up)) ** 1.7, place = (up, across, h) => foot.clone().addScaledVector(rise, up * thick).addScaledVector(flat, across * thick).addScaledVector(out, h * thick);
  const n = sides * 3, rim = [], crest = [];
  // (its rings begin where the tube's own first corner stands, and run the same way round)
  const first = at(0).sub(foot), start = Math.atan2(first.dot(flat), first.dot(rise)), second = at(1).sub(foot), turn = Math.sign(Math.sin(Math.atan2(second.dot(flat), second.dot(rise)) - start)) || 1;
  const inner = (many, r, rough) => Array.from({ length: many }, (_, i) => { const g = start + turn * ((i + rng.vary(0, 0.2)) / many) * TAU, k = r * rng.range(0.88, 1.12), up = Math.cos(g) * k; return place(up, Math.sin(g) * k, high(up) + rng.vary(0, rough)); });
  for (let i = 0; i < n; i++) {
    const j = Math.floor(i / 3), s = (i % 3) / 3, p = at(j).lerp(at(j + 1), s), r = p.clone().sub(foot), h = high(r.dot(rise) / thick), tooth = [0.03, 0.2, 0.1][i % 3] * rng.range(0.5, 1.5), skin = h * rng.range(0.7, 0.95) + tooth * 0.5;
    rim.push({ at: p.clone().addScaledVector(out, skin * thick), way: r.clone().normalize(), u: U.getX(j) + (U.getX(j + 1) - U.getX(j)) * s, v: U.getY(0) - skin * thick * bark });
    crest.push(p.clone().addScaledVector(out, (h + tooth + 0.05) * thick).addScaledVector(r, -0.09));
  }
  const pos = [...P.array], nrm = [...N.array], uvs = [...U.array], torn = new Array(P.count).fill(0), index = [...tube.index.array], d = new Vector3(), e = new Vector3(), m = new Vector3();
  const put = (p, way, u, v, wood) => { pos.push(p.x, p.y, p.z); nrm.push(way.x, way.y, way.z); uvs.push(u, v); torn.push(wood); return torn.length - 1; };
  const turned = (p, q, s, way) => m.crossVectors(d.subVectors(q, p), e.subVectors(s, p)).dot(way) < 0; // (three corners that turn their back on `way`)
  // the bark's teeth, on from the tube's own last corners
  const teeth = Array.from({ length: n + 1 }, (_, i) => { const q = rim[i % n]; return put(q.at, q.way, i === n ? U.getX(sides) : q.u, q.v, 0); }), corner = (i) => new Vector3().fromArray(pos, i * 3);
  const join = (i, j, k, way) => index.push(...(turned(corner(i), corner(j), corner(k), way) ? [i, k, j] : [i, j, k]));
  for (let j = 0; j < sides; j++) {
    const [w, x, y, z] = [0, 1, 2, 3].map((k) => teeth[j * 3 + k]), { way } = rim[j * 3 + 1];
    join(j, w, x, way); join(j, x, j + 1, way); join(j + 1, x, y, way); join(j + 1, y, z, way);
  }
  // the wood, every face flat; its picture's grain runs out of the limb and up the slope
  const from = [rng.range(0.35, 0.65), rng.range(0.2, 0.35)];
  const face = (way, light, p, q, s) => {
    const list = turned(p, q, s, way) ? [p, s, q] : [p, q, s], own = m.crossVectors(d.subVectors(list[1], list[0]), e.subVectors(list[2], list[0])).normalize().clone();
    index.push(...list.map((c) => { d.subVectors(c, foot); return put(c, own, from[0] + d.dot(flat) / metres, from[1] + (d.dot(out) + d.dot(rise)) / metres, light); }));
  };
  // between two closed rings of corners, the second with as many or half as many
  const strip = (a, b, light, way) => { const k = a.length / b.length; for (let i = 0; i < a.length; i++) { const p = a[i], q = a[(i + 1) % a.length], s = b[Math.floor(i / k)], t = b[Math.floor((i + 1) / k) % b.length], w = way ?? rim[i].way; face(w, light(), p, q, s); if (s !== t) face(w, light(), q, t, s); } };
  const some = (lo, hi) => () => rng.range(lo, hi), one = inner(n, 0.68, 0.09), two = inner(n / 2, 0.36, 0.1), heart = place(0, 0, high(0) + rng.vary(0, 0.08));
  strip(rim.map((q) => q.at), crest, some(0.8, 0.95)); strip(crest, one, some(0.8, 1), out); strip(one, two, some(0.74, 0.98), out); for (let i = 0; i < two.length; i++) face(out, rng.range(0.72, 0.92), two[i], two[(i + 1) % two.length], heart);
  for (let i = rng.int(8, 12); i > 0; i--) {
    const g = rng.vary(0, 1.5), r = 0.86 * Math.sqrt(rng.range(0.08, 1)), up = Math.cos(g) * r, across = Math.sin(g) * r, h = high(up), base = place(up, across, h - 0.14), wide = rng.range(0.07, 0.16), long = rng.range(0.3, 0.95) * (0.45 + h);
    const spin = rng.range(0, TAU), corners = [0, 1, 2].map((k) => { const s = spin + (k / 3) * TAU; return base.clone().addScaledVector(rise, Math.cos(s) * wide * 0.55 * thick).addScaledVector(flat, Math.sin(s) * wide * thick); });
    const tip = base.clone().addScaledVector(out, (long + 0.14) * thick).addScaledVector(rise, rng.vary(0, 0.05) * thick).addScaledVector(flat, rng.vary(0, 0.05) * thick);
    for (let k = 0; k < 3; k++) { const p = corners[k], q = corners[(k + 1) % 3]; face(p.clone().add(q).multiplyScalar(0.5).sub(base), rng.range(0.85, 1), p, q, tip); } face(out.clone().negate(), 0.6, ...corners);
  }
  const g = new BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uvs, 2], ['aTorn', torn, 1]]) g.setAttribute(name, new Float32BufferAttribute(list, size));
  g.setIndex(index); tube.dispose();
  return g;
}

// One dead limb: a short, strongly-kinked forked branch grown along +Y, then
// laid along +X and settled flat. Reuses the dichotomous grammar so the wood
// language (kinks, V-forks, taper) matches the standing trees.
function limbGeometry(seedTag, metres) {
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
    trunkFlare: 0,         // (it broke off: no foot, no collar)
    trunkSegRes: 4,
    branchRepel: 0.3,
    minRadius: 0.004,
    radialSegs: 8,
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
  const geometry = tearFoot(buildMergedMesh(stems, params), params.radialSegs, new Rng(`torn:${seedTag}`), metres);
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
 *   tornWood: the picture of the wood at their torn ends (without it they wear the bark there too), tornMetres: how much wood it shows,
 *   places: [x, z] for each piece instead of anywhere round the plant (driftwood: strand.js), size: [least, most], tint }
 * @returns {Group|null}
 */
export function buildFallenLimbs(opts = {}) {
  if (!opts.barkTexture) return null;
  const tint = opts.tint ?? new Color(0xc9c4b8);
  // Own STATIC material — the species bark material carries the live wind
  // vertex node, and dead wood lying on the ground must not sway. Slight grey
  // pull sells weathered deadfall against the living trunk's warmer bark.
  const mat = new MeshStandardNodeMaterial({
    map: opts.barkTexture,
    normalMap: opts.barkNormal ?? null,
    roughnessMap: opts.barkRoughness ?? null,
    color: tint,
    roughness: opts.barkRoughness ? 1.0 : 0.95,
    metalness: 0,
  });
  if (opts.tornWood) {
    const light = attribute('aTorn', 'float'), wood = step(0.01, light);
    mat.colorNode = mix(texture(opts.barkTexture, uv()).rgb.mul(vec3(tint.r, tint.g, tint.b)), texture(opts.tornWood, uv()).rgb.mul(light), wood);
    if (opts.barkNormal) mat.normalNode = normalMap(mix(texture(opts.barkNormal, uv()).rgb, vec3(0.5, 0.5, 1), wood));
    if (opts.barkRoughness) mat.roughnessNode = mix(texture(opts.barkRoughness, uv()).g, float(0.86), wood);
  }
  const rng = new Rng(`limbs:${opts.seed ?? 1}`);
  const flatR = opts.flatRadius ?? 15;
  const count = opts.count ?? 14;
  const heightAt = opts.sampler?.heightAt ?? (() => 0);
  const maxR = (opts.sampler?.R ?? 75) * 0.6;

  const variants = Array.from({ length: 3 }, (_, i) => limbGeometry(`${opts.seed ?? 1}:${i}`, opts.tornMetres ?? TORN_METRES));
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
