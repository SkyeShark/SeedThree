// Puffballs on a stalk (Lycoperdon): a ball drawn out below into a thick foot, all of one skin, like a pear standing on its thin end.
//
// The young one is white and stuck all over with soft cones, each in a ring of grains; a rain or a finger takes them off, and where one stood a smooth spot is left in a net. While the inside ripens to
// dust the skin turns from white to cream and ochre and thin as paper, the cones fall, the hump in the middle opens to a ragged pore, and every drop that falls on the ball blows dust out of it. At the
// end stands a brown, wrinkled bag, its pore torn wide, often till the next spring.
//
// Worked out in millimetres from its foot, in the round; the skins are cut from photographs of every age (scripts/texture/mushroom_skins.py).

import { Vector3 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { Rng } from './rng.js';
import { curved, lerp, clamp, smooth, corner, sheet } from './mushrooms.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, GOLDEN = Math.PI * (3 - Math.sqrt(5)), UP = new Vector3(0, 1, 0), there = (t) => Math.abs((((t % 2) + 2) % 2) - 1);

export const PUFF = {
  // As it grows: [age, half its width (mm), how high above the ground it is widest, how far its top stands above that, its foot's radius, how long its cones are, how high the hump in its middle (all mm),
  // how wide its pore is (radius, mm), how far it has collapsed (0..1)]
  growth: [[0, 6, 4, 5, 5, 0.7, 0.4, 0, 0], [0.3, 13, 13, 10.5, 7.5, 1.35, 0.8, 0, 0], [0.55, 18.5, 23, 14, 9.5, 1.4, 1.3, 0, 0], [0.72, 21, 28, 15, 10, 1.15, 1.4, 0.2, 0.05], [0.86, 21.5, 28, 14.5, 9.8, 0.6, 1.2, 3.4, 0.3], [1, 20.5, 25, 11.5, 9.2, 0, 1, 6, 1]],
  cones: 820,             // how many cones stand on one of 4 cm
  uneven: 0.05,           // how far it is from round
  lean: 9,                // how far it leans (degrees)
  sunk: 6,                // how deep its foot stands in the ground (mm)
};

/** One puffball, worked out: a point of its skin by how far down from its top (`e`: 0 .. 1 the ball to where it is widest, 1 .. 2 on down to the ground) and how far round (radians). */
export function planPuff(k, body) {
  const b = { ...PUFF, ...body }, r = new Rng(`mushroom:${k.seed}`), own = Array.from({ length: 40 }, () => r.next()), z = k.size, age = clamp(k.age), [half, belly, crown, foot, cone, hump, pore, sagged] = curved(b.growth, age), W = half * z * lerp(0.9, 1.1, own[0]), C = crown * z * lerp(0.85, 1.12, own[2]), broad = foot * z * lerp(0.88, 1.14, own[3]);
  const torn = pore * z * lerp(0.75, 1.3, own[4]), hole = torn > 0.6 ? torn : 0, limp = clamp(sagged), first = Math.min(0.6, hole / W); // (its pore begins where the skin is torn; before that the skin is whole)
  // it leans its own way, in a tuft a little aside; it has no stalk to give way with: its neighbours stand beside it
  const az = own[5] * TAU, end = UP.clone().add(new Vector3(Math.cos(az), 0, Math.sin(az)).multiplyScalar(Math.tan(b.lean * RAD) * own[6])).normalize().multiplyScalar(belly * z * lerp(0.72, 1.3, own[1])); if (k.aim) end.addScaledVector(k.aim, 0.25);
  const H = end.length(), dir = end.clone().normalize(), x = new Vector3().crossVectors(dir, new Vector3(0, 0, 1)).normalize(), y = new Vector3().crossVectors(x, dir), sine = (a, w) => w.reduce((s, [m, f, i]) => s + m * Math.sin(f * a + own[i] * TAU), 0), under = C * lerp(0.8, 1.45, own[7]), long = H + b.sunk, seam = 1 + Math.min(0.66, (under * Math.sqrt(Math.max(0.1, 1 - ((1.12 * broad) / W) ** 2))) / long), turned = (e) => lerp(Math.asin(first), Math.PI / 2, e);
  // (seam: where the ball has drawn in to its foot, and the one picture ends and the other begins)
  const at = (e, a, up = 0) => {
    const bag = 1 + b.uneven * sine(a, [[0.6, 2, 8], [0.45, 3, 9], [0.3, 5, 10]]), f = turned(Math.min(e, 1)); let l, h;
    if (e <= 1) { l = Math.sin(f) * W * bag; h = H + C * Math.cos(f) + hump * z * Math.exp(-((f / 0.34) ** 2)); } else { const d = (e - 1) * long, thin = broad * (1 + 0.1 * sine(a, [[0.6, 3, 11], [0.5, 4, 12]])), round = W * bag * Math.sqrt(Math.max(0, 1 - (d / under) ** 2)), both = (p, q) => (p ** 4.5 + q ** 4.5) ** (1 / 4.5); l = (both(round, thin) * W * bag) / both(W * bag, thin); h = H - d; } // (round below as above, and over into the foot)
    // an old one has lost what held it up: folds from its pore down, its flanks sunk in
    const folds = limp * W * (0.075 * sine(a + 0.7 * Math.sin(e * 3 + own[13] * TAU), [[0.7, 5, 14], [0.6, 8, 15], [0.4, 13, 16]]) + 0.05 * Math.sin(e * 7 + 3 * a + own[17] * TAU)) * smooth(0, 0.25, e) * smooth(1.9, 1.2, e), s = l + folds + up * Math.sin(f), v = h - limp * C * 0.25 * smooth(0.6, 0, e) * (0.5 + 0.5 * Math.sin(a + own[18] * TAU)) + up * Math.cos(f);
    return new Vector3().addScaledVector(x, Math.cos(a) * s).addScaledVector(y, Math.sin(a) * s).addScaledVector(dir, v);
  };
  /** a point of its skin and the way out there */
  const point = (e, a) => { const q = 0.02, p = at(e, a); if (e < 0.02 && !hole) return { p, n: dir.clone() }; const n = new Vector3().crossVectors(at(Math.min(2, e + q), a).sub(at(Math.max(0, e - q), a)), at(e, a + q).sub(at(e, a - q))), from = p.clone().addScaledVector(dir, e > 1.2 ? -p.dot(dir) : -H); if (n.dot(from) < 0) n.negate(); return { p, n: n.normalize() }; };
  const arc = (Math.PI * (W + C)) / 4, far = (e) => (e <= 1 ? e * arc : arc + (e - 1) * long * 1.1) / (arc + (seam - 1) * long * 1.1); // (how far out in the picture of the ball that place lies: along the skin)
  return { k, b, own, age, z, at, point, seam, far, long, W, H, C, broad, hole, limp, cone: cone * z ** 0.5, dir, wide: W, high: H + 0.6 * C, end, depth: C };
}
export const planX = (k, b) => { const { wide, high, end, depth, broad } = planPuff(k, b); return { wide, high, end, depth, broad }; };

/** Two sheets that meet in the same corners are one skin, lit as one. */
function sew(S, A, B) { for (let j = 0; j < A.length; j++) { const n = [0, 1, 2].map((c) => S.nrm[A[j] * 3 + c] + S.nrm[B[j] * 3 + c]), l = Math.hypot(...n) || 1; n.forEach((v, c) => { S.nrm[A[j] * 3 + c] = S.nrm[B[j] * 3 + c] = v / l; }); } }

/** One puffball at one of its rungs. */
export function drawPuff(k, body, map, rung) {
  const S = new Shape(map), m = planPuff(k, body), { b, own, age } = m, Q = map.pieces, spin = own[20] * TAU, worn = age + lerp(-0.05, 0.05, own[21]), kind = worn < 0.6 ? 'white' : worn < 0.7 ? 'cream' : worn < 0.8 ? 'ochre' : worn < 0.93 ? 'pore' : 'old', skins = Q.top[kind], skin = skins[Math.floor(own[22] * skins.length)], strip = Q.stalk[kind][0];
  // the ball, from its top or the edge of its pore to below its widest place, in a photograph from straight above, laid on along the skin; its foot goes on from the same corners in a strip that runs round it there and back
  const large = clamp(Math.sqrt(m.W / 20), 0.55, 1.2), turns = Math.max(2, 2 * Math.round((TAU * m.broad) / strip.mm[0] / 2)), n = Math.max(rung === 2 ? 6 : 8, Math.round(([26, 12, 6][rung] * large) / turns) * turns), round = Array.from({ length: n + 1 }, (_, j) => (j / n) * TAU), seam = rung === 2 ? 1 : m.seam, ring = (e) => round.map((a) => m.at(e, a % TAU));
  const inner = kind === 'pore' ? 0.2 : 0, disc = (l, a) => [0.5 + 0.488 * l * Math.cos(a + spin), 0.5 + 0.488 * l * Math.sin(a + spin)], E = [[0, 0.1, 0.22, 0.36, 0.52, 0.7, 0.88, lerp(1, seam, 0.36), lerp(1, seam, 0.72), seam], [0, 0.28, 0.6, 0.9, seam], [0, 0.6, seam]][rung], T = [[0, 0.14, 0.3, 0.52, 0.76, 1], [0, 0.35, 1], [0, 0.35, 1]][rung]; // (the photographed pore ends at a fifth of the way out)
  const ball = sheet(S, E.map(ring), skin, (i, j) => disc(lerp(inner, 1, Math.min(1, m.far(E[i]))), round[j]), (i) => lerp(1, 0.74, smooth(0.75, 1.25, E[i])), 1), foot = sheet(S, T.map((t) => ring(lerp(seam, 2, t))), strip, (i, j) => [there((j / n) * turns), clamp(1 - T[i], 0.01, 0.99)], (i) => lerp(lerp(1, 0.74, smooth(0.75, 1.25, seam)), 0.42, smooth(0.05, 0.95, T[i])), 1); sew(S, ball.at(-1), foot[0]);
  if (m.hole && rung < 2) pore(S, m, Q, skin, inner ? [0.21, 0.165] : [0.05, 0.015], disc, rung);
  if (rung < 2 && m.cone > 0.25) cones(S, m, Q, rung); return { S, m };
}

/** The pore: its torn edge stands up a little, and one looks past it into the dust. */
function pore(S, m, Q, skin, at, disc, rung) {
  const c = rung ? 8 : 18, edge = Array.from({ length: c + 1 }, (_, j) => (j / c) * TAU), h = m.hole, ragged = (j) => { const g = edge[j % c]; return 0.5 + 0.28 * Math.sin(g * 3 + m.own[23] * TAU) + 0.22 * Math.sin(g * 7 + m.own[24] * TAU) + (j % 2 ? 0.12 : -0.12); };
  const foot = edge.map((a) => m.at(0.03, a % TAU)), lip = edge.map((a, j) => { const p = m.at(0, a % TAU), out = p.clone().addScaledVector(m.dir, -p.dot(m.dir)); return p.addScaledVector(m.dir, h * 0.24 * ragged(j)).addScaledVector(out, -0.12 * ragged(j + 1)); }), floor = lip.reduce((s, p, j) => (j < c ? s + p.dot(m.dir) / c : s), 0), down = (l, far) => lip.map((p) => p.clone().addScaledVector(m.dir, -p.dot(m.dir)).multiplyScalar(l).addScaledVector(m.dir, floor - h * far));
  sheet(S, [foot, lip], skin, (i, j) => disc(at[i], edge[j]), (i) => (i ? 0.8 : 0.92), 1); sheet(S, [lip, down(1.12, 0.55), down(0, 0.85)], Q.inside.all[0], (i, j) => [0.5 + 0.46 * [1, 0.7, 0][i] * Math.cos(edge[j]), 0.5 + 0.46 * [1, 0.7, 0][i] * Math.sin(edge[j])], (i) => [0.8, 0.42, 0.36][i], -1);
}

/** Its cones, the largest round the hump; fallen where rain and age have been, last of all from its underside, where they are no more than grains. */
function cones(S, m, Q, rung) {
  const { age } = m, rnd = new Rng(`cones:${m.k.seed}`), all = Math.round((m.b.dials?.cones ?? 1) * m.b.cones * [1, 0.16][rung] * clamp((m.W / 20) ** 1.2, 0.3, 1.5)), fallen = smooth(0.52, 0.86, age);
  for (let i = 0; i < all; i++) {
    const [je, ja, jl, jw, js, jf, jx, jz] = Array.from({ length: 8 }, () => rnd.next()), e = (m.seam + 0.16) * Math.sqrt((i + je) / all), a = i * GOLDEN + ja * 0.4, below = smooth(0.8, 1.05, e); if (jf < fallen * lerp(lerp(1.25, 0.8, smooth(0.15, 0.8, e)), 0.25, below) || (m.hole && e < 0.12)) continue;
    const s = m.point(e, a), near = smooth(0.5, 0.08, e), size = lerp(m.cone, Math.max(m.cone, 0.9 * m.z ** 0.5), below) * lerp(1, 0.45, smooth(1, m.seam + 0.16, e)), high = size * lerp(0.55, 1.15, jl) * lerp(1, 1.35, near) * (rung ? 1.35 : 1), w = size * lerp(0.26, 0.4, jw) * lerp(1, 1.3, below * fallen) * (rung ? 2 : 1), u = new Vector3().crossVectors(s.n, Math.abs(s.n.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(), v = new Vector3().crossVectors(s.n, u), q = Q.spine[near > 0.35 + 0.5 * js || (age > 0.5 && jx < 0.4) ? 'dark' : 'white'][0];
    const foot = [0, 1, 2].map((j) => { const g = (js + j / 3) * TAU, o = u.clone().multiplyScalar(Math.cos(g)).addScaledVector(v, Math.sin(g)); return corner(S, s.p.clone().addScaledVector(o, w).addScaledVector(s.n, -0.1), o.addScaledVector(s.n, 0.55), q, 0.2 + 0.3 * j, 0.04, 0.8); }), tip = corner(S, s.p.clone().addScaledVector(s.n, high).addScaledVector(u, (jx - 0.5) * high * 0.6).addScaledVector(v, (jz - 0.5) * high * 0.6), s.n, q, 0.5, 0.96, 1); for (let j = 0; j < 3; j++) S.tri(foot[j], foot[(j + 1) % 3], tip);
  }
}
