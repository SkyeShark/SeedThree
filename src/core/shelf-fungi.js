// Brackets: mushrooms that stand out from wood like shelves (turkey tail, chicken of the woods, oysters).
//
// A bracket begins as a knob on the bark and grows at its margin, ring by ring, which is why a turkey tail is striped: its picture, a fan seen from straight above, is laid on by how far out
// a point lies between the wood and the margin. Whatever way the wood turns, the shelf lies level, more or less, its pores or gills looking down. No two have the same outline: lobes, a wavy
// margin, a side that got more room than the other.
//
// Worked out in millimetres from the place on the bark where it stands (mushroom-bed.js); its middle lies a little inside the wood, so that it sits on it with a broad foot.

import { Vector3 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { Rng } from './rng.js';
import { curved, lerp, clamp, smooth, sheet } from './mushrooms.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, UP = new Vector3(0, 1, 0);

export const SHELF = {
  // As it grows: [age, how far it stands out from the wood (mm), how wide it is on either side, against that, how thick at the wood and at the margin (mm), how far its margin hangs (share of its reach)]
  growth: [[0, 6, 0.8, 6, 5, 0], [0.35, 24, 0.95, 9, 4, 0.02], [0.7, 48, 1.1, 11, 2.5, 0.06], [1, 62, 1.15, 12, 1.6, 0.14]],
  inset: 0.3,             // how far inside the wood its middle lies (share of its reach)
  round: 104,             // how far round it goes on either side (degrees; 90: half a disc)
  dome: 0.1,              // how far its back is arched
  lobes: 0.08, wavy: 0.05, // how far its outline goes in and out; how far its margin goes up and down (shares of its reach)
  rise: 8, tilt: 10,      // how far it looks up or down on the average, and how much one differs from another (degrees)
};

/** One bracket, worked out: a point of it by how far out (0 in the wood .. 1 the margin), how far round (-1 .. 1), how deep below its back (0 .. 1). */
export function planShelf(k, body) {
  const b = { ...SHELF, ...body }, r = new Rng(`mushroom:${k.seed}`), own = Array.from({ length: 16 }, () => r.next()), z = k.size, [reach, wide, root, rim, hang] = curved(b.growth, clamp(k.age));
  const long = reach * z * lerp(0.85, 1.15, own[0]), broad = wide * lerp(0.86, 1.16, own[1]), n = k.n ?? new Vector3(1, 0, 0), flat = new Vector3(n.x, 0, n.z), az = own[2] * TAU;
  // out of the wood, and level; on the top of a log whither it likes, turned up more
  const out = flat.length() > 0.3 ? flat.normalize() : new Vector3(Math.cos(az), 0, Math.sin(az)), twist = lerp(-14, 14, own[3]) * RAD; out.applyAxisAngle(UP, twist);
  const side = new Vector3().crossVectors(UP, out).normalize(), pitch = (b.rise + lerp(-b.tilt, b.tilt, own[4]) + 55 * smooth(0.55, 1, n.y) - 30 * smooth(0.35, 1, -n.y)) * RAD, roll = lerp(-9, 9, own[5]) * RAD;
  out.applyAxisAngle(side, -pitch); const up = new Vector3().crossVectors(out, side).normalize(); side.applyAxisAngle(out, roll); up.applyAxisAngle(out, roll);
  const inset = b.inset * long, L = long + inset, swing = (e, w) => w.reduce((s, [m, f, p]) => s + m * Math.sin(f * e * Math.PI + p * TAU), 0), lobes = [[0.6, 1.1, own[6]], [0.55, 2.3, own[7]], [0.4, 4.1, own[8]]], waves = [[0.6, 1.7, own[9]], [0.55, 3.2, own[10]], [0.3, 5.3, own[11]]], old = smooth(0.3, 0.9, k.age);
  const point = (o, e, deep = 0, puff = 0) => {
    const g = e * b.round * RAD, ragged = 1 + b.lobes * swing(e, lobes) * old, edge = L * ragged * lerp(1, 0.9, Math.abs(e) ** 3), t = Math.max(o, 0), thick = lerp(root, rim, smooth(0, 1, t) ** 0.8) * z;
    return n.clone().multiplyScalar(0).addScaledVector(out, Math.cos(g) * edge * o - inset + puff * Math.cos(g) * thick).addScaledVector(side, Math.sin(g) * edge * o * broad + puff * Math.sin(g) * thick).addScaledVector(up, long * (b.dome * (1 - t * t) - hang * t * t + b.wavy * swing(e, waves) * old * t ** 3) - deep * thick);
  };
  return { k, b, own, point, broad: root * z, long };
}

/** One bracket at one of its rungs. */
export function drawShelf(k, body, map, rung) {
  const S = new Shape(map), m = planShelf(k, body), Q = map.pieces, of = (part, kind) => { const set = Q[part]?.[kind] ?? Q[part]?.all ?? Object.values(Q[part] ?? {})[0]; return set?.[Math.min(set.length - 1, Math.floor(m.own[12] * set.length))]; };
  const large = clamp(Math.sqrt(m.long / 40), 0.45, 1.5), n = Math.max(rung === 2 ? 5 : 7, Math.round([20, 11, 6][rung] * large)), E = Array.from({ length: n + 1 }, (_, j) => (2 * j) / n - 1), fan = (o, e) => [0.5 + 0.494 * o * Math.sin((e * Math.PI) / 2), 0.01 + 0.98 * o * Math.cos((e * Math.PI) / 2)];
  // its back, over the rounded margin to its underside
  const T = [[0.12, 0.34, 0.54, 0.71, 0.85, 0.95, 1], [0.12, 0.55, 0.88, 1], [0.12, 1]][rung], rows = T.map((o) => E.map((e) => m.point(o, e))), at = T.map((o) => o);
  if (rung < 2) for (const [deep, puff] of rung ? [[0.9, 0.12]] : [[0.4, 0.3], [0.9, 0.16]]) { rows.push(E.map((e) => m.point(1, e, deep, puff))); at.push(1); }
  sheet(S, rows, of('back', map.colours?.[k.colour] ?? 'all'), (i, j) => fan(at[i], E[j]), (i) => (i >= T.length ? 0.75 : 1), 1, false);
  const D = [[1, 0.9, 0.66, 0.36, 0.12], [1, 0.6, 0.12], [1, 0.12]][rung]; sheet(S, D.map((o) => E.map((e) => m.point(o, e, 1))), of('under'), (i, j) => fan(D[i], E[j]), (i) => lerp(0.35, 0.6, D[i]), 1, false);
  return { S, m };
}
