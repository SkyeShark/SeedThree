// What the sea has thrown up: here and there along the line where the last high tide turned dry ribbons of sea grass, most of them single, a few tangled into tufts, a handful of small heaps; bleached fingers of
// dead coral, a few pieces of driftwood. The shells between them, and the shreds of weed too small to be things, are in the ground's own picture (island-ground.js, on the same line).

import { Color, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardNodeMaterial, Quaternion, Vector3 } from 'three/webgpu';
import { attribute, vec4 } from 'three/tsl';
import { cardOutputs } from './card-outputs.js';
import { Sheets } from './cay-plants.js';
import { buildFallenLimbs } from './fallen-limbs.js';
import { strandLineAt, weedRunsAt } from './island-ground.js';
import { Rng } from './rng.js';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), UP = V(0, 1, 0), BONE = [[0.60, 0.555, 0.48], [0.52, 0.47, 0.40], [0.66, 0.62, 0.55]];
const WEED = [[0.115, 0.082, 0.052], [0.195, 0.150, 0.098], [0.270, 0.222, 0.155], [0.345, 0.300, 0.232], [0.400, 0.378, 0.325]]; // light brown to grey, as the sun leaves it, seldom still dark

/** Dried sea grass: `n` ribbons as wide as a straw, a finger to a foot long, strewn over `wide` metres (the longer way along x), each curled its own way; in the middle piled `high` metres. */
function weed(rng, n, wide, high = 0) {
  const s = new Sheets();
  for (let k = 0; k < n; k++) {
    const long = rng.range(0.07, 0.30), half = rng.range(0.0014, 0.0032), r = Math.sqrt(rng.next()), a = rng.range(0, 6.2832), m = long > 0.17 ? 6 : 4, c = WEED[Math.min(WEED.length - 1, Math.floor(rng.range(0.35, 1.02) * WEED.length))], v = rng.range(0.8, 1.2), pile = high * Math.sqrt(k / n) * (1 - r * r), lifts = rng.range(0.001, 0.010), turns = rng.range(0, 6.28);
    let way = rng.vary(0, high ? 1.5 : 0.8) + (rng.chance(0.5) ? Math.PI : 0), curl = rng.vary(0, 0.30), p = V((Math.cos(a) * r * wide) / 2, 0, Math.sin(a) * r * wide * (high ? 0.42 : 0.24)), last = null;
    for (let i = 0; i <= m; i++) {
      const t = i / m, d = V(Math.cos(way), 0, Math.sin(way)), across = V(-d.z, 0, d.x), twist = 0.75 * Math.sin(turns + 2.6 * t), side = across.clone().addScaledVector(UP, twist).normalize(), up = UP.clone().addScaledVector(across, -0.3 * twist).normalize(), w = half * (i === m || !i ? 0.45 : 1); // (thin as they are light comes through: they are lit by their twist only in part)
      p.y = 0.0025 + half * Math.abs(twist) + pile * (1 - 0.75 * (2 * t - 1) ** 2) + lifts * Math.sin(turns + 5 * t) ** 2;
      const here = [-1, 1].map((e) => s.point(p.clone().addScaledVector(side, e * w), up, 0, 0, 1, 1, [...c.map((q) => q * v), 1])); if (last) s.index.push(last[0], here[1], here[0], last[0], last[1], here[1]); last = here;
      way += curl + rng.vary(0, 0.16); p = p.clone().addScaledVector(d, long / m);
    }
  }
  return s.geometry();
}

/** A finger of dead branching coral, worn round: a knobbly tube, sometimes with the stump of a branch. */
function finger(rng) {
  const s = new Sheets(), tube = (from, way, long, thick, c) => {
    const rows = 7, sides = 7, [x, y] = [V(-way.z, 0, way.x).normalize(), V()]; y.crossVectors(way, x).normalize(); let last = null, bend = way.clone();
    for (let i = 0; i <= rows; i++) {
      const t = i / rows, r = thick * Math.sqrt(Math.max(0.02, 1 - (2 * t - 1) ** 6)) * rng.range(0.82, 1.18), p = from.clone().addScaledVector(bend, t * long); bend = bend.clone().addScaledVector(x, rng.vary(0, 0.10)).normalize();
      const ring = Array.from({ length: sides }, (_, k) => { const a = (k / sides) * 6.2832, n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), pit = rng.next() ** 2; return s.point(p.clone().addScaledVector(n, r * (1.1 - 0.24 * pit)), n.clone().addScaledVector(way, (2 * t - 1) ** 5 * 1.4 + rng.vary(0, 0.35)).normalize(), 0, 0, 1, 1, [...c.map((q) => q * (n.y < -0.3 ? 0.7 : 1) * (1.05 - 0.45 * pit)), 1]); }); // (worn and pitted, dark in the pits)
      if (last) for (let k = 0; k < sides; k++) s.index.push(last[k], last[(k + 1) % sides], ring[(k + 1) % sides], last[k], ring[(k + 1) % sides], ring[k]); last = ring;
    }
  };
  const c = BONE[Math.floor(rng.next() * BONE.length)], long = rng.range(0.035, 0.085), thick = long * rng.range(0.10, 0.17); tube(V(-long / 2, thick * 0.55, 0), V(1, 0, 0), long, thick, c); if (rng.chance(0.55)) tube(V(rng.vary(0, long * 0.2), thick * 0.55, 0), V(0.55, 0.05, rng.chance(0.5) ? 0.8 : -0.8).normalize(), long * rng.range(0.3, 0.55), thick * 0.8, c);
  return s.geometry();
}

/**
 * @param {object} o  { sampler (island.js), seed, wood: { albedo, normal, roughness }: bare weathered wood }
 * @returns {Group}
 */
export function buildStrand({ sampler, seed = 1, wood = {} }) {
  const rng = new Rng(`strand:${seed}`), { shoreAt, heightAt, seaward } = sampler, group = new Group(), m = new Matrix4(), q = new Quaternion(), pos = V(), scl = V(); group.name = 'strand';
  const mat = new MeshStandardNodeMaterial({ roughness: 0.86, metalness: 0, side: DoubleSide }); mat.colorNode = vec4(attribute('aPaint', 'vec4').rgb.mul(attribute('aTint', 'vec3')), 1); mat.mrtNode = cardOutputs(); // (too small for darkened corners, and the sand under them is white)
  // a place `off` metres from the line, more or less: from anywhere on the beach straight toward the water, or away from it, until one is there; `weedy`: only where weed lies
  const beach = []; for (let x = -130; x <= 130; x += 1.3) for (let z = -130; z <= 130; z += 1.3) { const d = shoreAt(x, z); if (d > 2 && d < 9) beach.push([x, z]); }
  const near = (off, spread, weedy) => {
    for (let t = 0; t < 400; t++) {
      const at = beach[Math.floor(rng.next() * beach.length)], x0 = at[0] + rng.vary(0, 0.65), z0 = at[1] + rng.vary(0, 0.65); if (weedy && rng.next() > weedRunsAt(x0, z0)) continue;
      const want = strandLineAt(x0, z0) + off + spread * Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(6.2832 * rng.next()), way = seaward(x0, z0), step = shoreAt(x0, z0) - want, x = x0 + Math.cos(way) * step, z = z0 + Math.sin(way) * step;
      if (want > 1.2 && Math.abs(shoreAt(x, z) - want) < 0.4) return [x, z];
    }
    return null;
  };
  const lay = (geometries, many, { off = 0, spread, size, weedy = false, beside = 0, along = 6.2832, shadow = false }) => {
    const lots = geometries.map(() => []); let at = null;
    for (let i = 0; i < many; i++) {
      // (what the same wave has left lies together: `beside` of them by the last one)
      at = at && rng.chance(beside) ? [at[0] + rng.vary(0, 0.7), at[1] + rng.vary(0, 0.7)] : near(off, spread, weedy); if (!at) continue; const [x, z] = at, s = rng.range(...size), yaw = Math.PI / 2 - seaward(x, z) + rng.vary(0, along), v = rng.range(0.85, 1.12);
      const e = 0.4, up = V(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); q.setFromUnitVectors(UP, up).multiply(new Quaternion().setFromAxisAngle(UP, yaw)); lots[i % lots.length].push([m.compose(pos.set(x, heightAt(x, z), z), q, scl.setScalar(s)).clone(), [v, v, v]]);
    }
    for (const [k, lot] of lots.entries()) { if (!lot.length) continue; const mesh = new InstancedMesh(geometries[k], mat, lot.length); lot.forEach(([mm], i) => mesh.setMatrixAt(i, mm)); geometries[k].setAttribute('aTint', new InstancedBufferAttribute(Float32Array.from(lot.flatMap(([, t]) => t)), 3)); mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.computeBoundingSphere(); group.add(mesh); }
  };
  lay([weed(rng, 7, 0.9), weed(rng, 5, 0.7), weed(rng, 9, 1.1), weed(rng, 4, 0.6)], 300, { spread: 0.30, size: [0.8, 1.2], weedy: true, beside: 0.55, along: 0.6 });
  lay([weed(rng, 20, 0.34, 0.022), weed(rng, 26, 0.42, 0.028), weed(rng, 15, 0.28, 0.018)], 80, { spread: 0.16, size: [0.8, 1.25], weedy: true, beside: 0.35, along: 1.2, shadow: true });
  lay([weed(rng, 120, 0.46, 0.085), weed(rng, 85, 0.36, 0.065)], 9, { spread: 0.10, size: [0.8, 1.2], weedy: true, shadow: true });
  lay(Array.from({ length: 6 }, () => finger(rng)), 420, { off: 0.1, spread: 0.7, size: [0.6, 1.5], shadow: true });
  if (wood.albedo) {
    const places = Array.from({ length: 5 }, () => near(1.1, 0.7)).filter(Boolean), logs = buildFallenLimbs({ barkTexture: wood.albedo, barkNormal: wood.normal, barkRoughness: wood.roughness, tornWood: wood.albedo, tornMetres: 0.64, sampler, seed, count: places.length, places, size: [0.8, 1.7], tint: new Color(0xd9d4c8) }); if (logs) group.add(logs);
  }
  return group;
}
