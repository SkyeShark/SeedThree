// Brackets: mushrooms that stand out from wood like shelves (turkey tail, chicken of the woods, oysters).
//
// A bracket begins as a knob on the bark and grows at its margin, ring by ring, which is why a turkey tail is striped: its picture, a fan seen from straight above, is laid on by how far out
// a point lies between the wood and the margin. Whatever way the wood turns, the shelf lies level, more or less, its pores or gills looking down. No two have the same outline: lobes, a wavy
// margin, a side that got more room than the other. Beneath it has pores, which are a picture, or gills that spread from its foot, every one of them there (near by; farther off a picture as well).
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
  dome: 0.1, hump: 0,     // how far its back is arched, and how far out it is highest (0: at the wood; 0.45: a shell that sinks in where it grew from)
  lobes: 0.08, wavy: 0.05, // how far its outline goes in and out; how far its margin goes up and down (shares of its reach)
  rise: 8, tilt: 10,      // how far it looks up or down on the average, or that by its age ([[age, degrees], ...]), and how much one differs from another (degrees)
  fan: 0,                 // how far those of one tuft spread from its middle, the upper ones up, the lower down, those at the sides outward (degrees, at its edge)
  scallop: 0,             // how deep its margin is notched into many small lobes (share of its reach)
  pleats: null,           // { n, deep }: folds that run out from its foot: how many, how deep (share of its reach)
  gills: null,            // { n, high, edge, floor, least }: how many on a bracket of 10 cm, how high (mm at that size), how light their edges are and the clefts between them; one that stands out less than `least` (mm) wears their picture; without: pores
  ages: null,             // { from, skin }: from that age on it wears that one of its backs
};

/** One bracket, worked out: a point of it by how far out (0 in the wood .. 1 the margin), how far round (-1 .. 1), how deep below its back (0 .. 1). */
export function planShelf(k, body) {
  const b = { ...SHELF, ...body }, r = new Rng(`mushroom:${k.seed}`), own = Array.from({ length: 24 }, () => r.next()), z = k.size, [reach, wide, root, rim, hang] = curved(b.growth, clamp(k.age));
  const long = reach * z * lerp(0.85, 1.15, own[0]), broad = wide * lerp(0.86, 1.16, own[1]), n = k.n ?? new Vector3(1, 0, 0), flat = new Vector3(n.x, 0, n.z), az = own[2] * TAU;
  // out of the wood, and level; on the top of a log whither it likes, turned up more
  const out = flat.length() > 0.3 ? flat.normalize() : new Vector3(Math.cos(az), 0, Math.sin(az)), part = b.fan ? k.part : null, twist = (lerp(-14, 14, own[3]) - (part ? b.fan * clamp(part.dot(new Vector3().crossVectors(out, UP)), -1, 1) : 0)) * RAD; out.applyAxisAngle(UP, twist);
  const side = new Vector3().crossVectors(UP, out).normalize(), pitch = ((Array.isArray(b.rise) ? curved(b.rise, clamp(k.age))[0] : b.rise) + lerp(-b.tilt, b.tilt, own[4]) + (part ? b.fan * clamp(part.y, -1, 1) : 0) + 55 * smooth(0.55, 1, n.y) - 30 * smooth(0.35, 1, -n.y)) * RAD, roll = lerp(-9, 9, own[5]) * RAD;
  out.applyAxisAngle(side, -pitch); const up = new Vector3().crossVectors(out, side).normalize(); side.applyAxisAngle(out, roll); up.applyAxisAngle(out, roll);
  const inset = b.inset * long, L = long + inset, swing = (e, w) => w.reduce((s, [m, f, p]) => s + m * Math.sin(f * e * Math.PI + p * TAU), 0), lobes = [[0.6, 1.1, own[6]], [0.55, 2.3, own[7]], [0.4, 4.1, own[8]]], waves = [[0.6, 1.7, own[9]], [0.55, 3.2, own[10]], [0.3, 5.3, own[11]]], old = smooth(0.3, 0.9, k.age);
  const notches = [[0.6, 5.3, own[16]], [0.5, 8.7, own[17]]], fold = b.pleats ? (e) => b.pleats.deep * swing(e, [[0.7, b.pleats.n * 0.5, own[18]], [0.45, b.pleats.n * 0.83, own[19]]]) : null;
  // (`drop`: so many millimetres farther down)
  const point = (o, e, deep = 0, puff = 0, drop = 0) => {
    const g = e * b.round * RAD, ragged = 1 + (b.lobes * swing(e, lobes) + b.scallop * swing(e, notches)) * old, edge = L * ragged * lerp(1, 0.9, Math.abs(e) ** 3), t = Math.max(o, 0), thick = lerp(root, rim, smooth(0, 1, t) ** 0.8) * z;
    const arch = t > b.hump ? 1 - ((t - b.hump) / (1 - b.hump)) ** 2 : 1 - 0.75 * ((b.hump - t) / b.hump) ** 2;
    return new Vector3().addScaledVector(out, Math.cos(g) * edge * o - inset + puff * Math.cos(g) * thick).addScaledVector(side, Math.sin(g) * edge * o * broad + puff * Math.sin(g) * thick).addScaledVector(up, long * (b.dome * arch - hang * t * t + b.wavy * swing(e, waves) * old * t ** 3 + (fold ? fold(e) * smooth(0.15, 0.9, t) * lerp(0.4, 1, old) : 0)) - deep * thick - drop);
  };
  return { k, b, own, point, broad: root * z, long };
}

/** Gills from the foot to the margin: one folded sheet, an edge and a cleft in turn; between two that reach the foot stands a short one. Each wears one line of the picture, along which the real ones run as well. */
function drawBladesUnder(S, m, q, fan) {
  const { b, k } = m, size = m.long / 100, n = 2 * Math.max(9, Math.round(b.gills.n * clamp(size, 0.35, 1.7) ** 0.6 * 0.5)), high = b.gills.high * clamp(size, 0.1, 1.5) * lerp(0.6, 1, smooth(0.1, 0.5, k.age)), O = [0.99, 0.93, 0.78, 0.55, 0.33, 0.12];
  const hangs = (o, i) => high * smooth(1, 0.86, o) * lerp(0.35, 1, smooth(0.08, 0.35, o)) * (i % 2 ? smooth(0.36, 0.6, o) : 1), way = (i, o) => (2 * i) / n - 1 + 0.35 / n * Math.sin(i * 2.3 + o * 7);
  for (let i = 0; i < n; i++) for (const [from, to, light, less] of [[i, i + 0.5, 1, 0], [i + 0.5, i + 1, 0.9, 1]]) { // (one side of a gill, the other of the next)
    const line = fan(1, way(i + less, 0.6)), at = (o, x) => (x === from ? (less ? m.point(o, way(i + 0.5, o), 1) : m.point(o, way(i, o), 1, 0, hangs(o, i))) : less ? m.point(o, way(i + 1, o), 1, 0, hangs(o, i + 1)) : m.point(o, way(i + 0.5, o), 1));
    sheet(S, O.map((o) => [at(o, from), at(o, to)]), q, (r) => { const u = fan(O[r], way(i + less, 0.6)); return line && u; }, (r, j) => ((j === 0) === !less ? b.gills.edge : b.gills.floor) * light * lerp(0.75, 1, O[r]), 1, false);
  }
}

/** One bracket at one of its rungs. */
export function drawShelf(k, body, map, rung) {
  const S = new Shape(map), m = planShelf(k, body), { b } = m, Q = map.pieces, of = (part, kind) => { const set = Q[part]?.[kind] ?? Q[part]?.all ?? Object.values(Q[part] ?? {})[0]; return set?.[Math.min(set.length - 1, Math.floor(m.own[12] * set.length))]; };
  const large = clamp(Math.sqrt(m.long / 40), 0.45, 1.5), n = Math.max(rung === 2 ? 5 : 7, Math.round([20, 11, 6][rung] * large)), E = Array.from({ length: n + 1 }, (_, j) => (2 * j) / n - 1), fan = (o, e) => [0.5 + 0.494 * o * Math.sin((e * Math.PI) / 2), 0.01 + 0.98 * o * Math.cos((e * Math.PI) / 2)];
  // its back, over the rounded margin to its underside
  const T = [[0.12, 0.34, 0.54, 0.71, 0.85, 0.95, 1], [0.12, 0.55, 0.88, 1], [0.12, 1]][rung], rows = T.map((o) => E.map((e) => m.point(o, e))), at = T.map((o) => o);
  if (rung < 2) for (const [deep, puff] of rung ? [[0.9, 0.12]] : [[0.4, 0.3], [0.9, 0.16]]) { rows.push(E.map((e) => m.point(1, e, deep, puff))); at.push(1); }
  sheet(S, rows, of('back', b.ages && k.age + 0.12 * (m.own[20] - 0.5) > b.ages.from ? b.ages.skin : map.colours?.[k.colour] ?? 'all'), (i, j) => fan(at[i], E[j]), (i) => (i >= T.length ? 0.75 : 1), 1, false);
  if (b.gills && !rung && m.long >= (b.gills.least ?? 0)) { drawBladesUnder(S, m, of('under'), fan); return { S, m }; }
  const D = [[1, 0.9, 0.66, 0.36, 0.12], [1, 0.6, 0.12], [1, 0.12]][rung]; sheet(S, D.map((o) => E.map((e) => m.point(o, e, 1))), of('under'), (i, j) => fan(D[i], E[j]), (i) => lerp(0.35, 0.6, D[i]) * (b.gills ? 1.12 : 1), 1, false);
  return { S, m };
}
