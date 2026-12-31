// Morels (Morchella): a hollow head of pits between ridges on a hollow stalk, both of one piece.
//
// The pits are there from the beginning. In a head no larger than a hazelnut they are shallow and their ridges as thick as they are; the head stretches, the ridges stretch thin, the pits grow wide and
// deep. So a net of cells is laid over the head once, from its seed, and kept for life: middles strewn over a ball so that none lies too close to another, a few of them taken out (their neighbours are the
// large pits), and between them the lines that lie as far from one middle as from the next. The ball is then drawn out to an egg or a cone. Every cell is a pit of its own: a crest it shares with its
// neighbours, sinuous and a little higher where three meet, a wall, a floor; and it wears one real pit, cut from a photograph along its own crest, at the age it has.
//
// Worked out in millimetres from its foot, in the round.

import { Vector3 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { Rng } from './rng.js';
import { curved, lerp, clamp, smooth, corner, sheet } from './mushrooms.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, GOLDEN = Math.PI * (3 - Math.sqrt(5)), UP = new Vector3(0, 1, 0), there = (t) => Math.abs((((t % 2) + 2) % 2) - 1);

export const MOREL = {
  // As it grows: [age, how high its head is (mm), half its width, the stalk above the ground, its radius at the head, at the foot, how deep the pits are, half the width of a ridge (all mm)]
  growth: [[0, 14, 7.5, 2, 4.5, 6, 1.7, 0.95], [0.25, 28, 12.5, 7, 7, 9.5, 4.2, 1.3], [0.5, 47, 18, 18, 9.5, 13, 6.6, 1.15], [0.75, 65, 22.5, 32, 11.5, 16, 8.4, 1], [1, 78, 25.5, 42, 12.5, 17.5, 9, 0.75]],
  pits: 74,               // how many pits a head has
  strewn: 0.42,           // how far they lie from an even order
  lost: 0.12,             // the share of them that have grown together with a neighbour
  cone: 0.4,              // 0: an egg, 1: a cone
  sinuous: 0.2,           // how far a ridge swings from the straight line
  uneven: 0.06, tilt: 9, lean: 9, // how far the head is from round; how far it is tilted, how far the stalk leans (degrees)
  folds: 0.09,            // how deep the folds of the stalk are (share of its radius)
  sunk: 9,                // how deep its foot stands in the ground (mm)
};

/** The net over a ball: which three middles meet at a corner (the hull of the points, the corners being its faces). Points on a unit ball, none of them inside. */
function net(P) {
  const n = new Vector3(), a = new Vector3(), b = new Vector3(), faces = new Set(), face = (i, j, k) => { n.crossVectors(a.subVectors(P[j], P[i]), b.subVectors(P[k], P[i])).normalize(); const f = { c: [i, j, k], n: n.clone(), d: n.dot(P[i]) }; if (f.d < 0) { f.c.reverse(); f.n.negate(); f.d = -f.d; } faces.add(f); };
  for (const [i, j, k] of [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]]) { const o = [0, 1, 2, 3].find((q) => q !== i && q !== j && q !== k); n.crossVectors(a.subVectors(P[j], P[i]), b.subVectors(P[k], P[i])).normalize(); const out = n.dot(P[o]) > n.dot(P[i]) ? -1 : 1; faces.add({ c: out > 0 ? [i, j, k] : [i, k, j], n: n.clone().multiplyScalar(out), d: out * n.dot(P[i]) }); }
  for (let p = 4; p < P.length; p++) {
    const seen = [...faces].filter((f) => f.n.dot(P[p]) > f.d + 1e-9), rim = new Map(); for (const f of seen) { faces.delete(f); for (let e = 0; e < 3; e++) { const i = f.c[e], j = f.c[(e + 1) % 3], back = `${j}:${i}`; if (rim.has(back)) rim.delete(back); else rim.set(`${i}:${j}`, [i, j]); } }
    for (const [i, j] of rim.values()) { n.crossVectors(a.subVectors(P[j], P[i]), b.subVectors(P[p], P[i])).normalize(); faces.add({ c: [i, j, p], n: n.clone(), d: n.dot(P[i]) }); }
  }
  return [...faces];
}

/** One morel, worked out: its stalk, its head as a ball drawn out, the net on it. */
export function planMorel(k, body, coarse = 0) {
  const of = body.dials ?? {}, b = { ...MOREL, ...body }, r = new Rng(`mushroom:${k.seed}`), own = Array.from({ length: 40 }, () => r.next()), z = k.size, age = clamp(k.age), row = curved(b.growth, age).map((v) => v * z), slim = lerp(0.86, 1.16, own[0]), tall = row[0] * slim, half = (row[1] / Math.sqrt(slim)) * lerp(0.94, 1.08, own[1]), high = row[2] * lerp(0.75, 1.3, own[2]), thin = row[3] / slim ** 0.4, broad = row[4] * lerp(0.88, 1.14, own[3]), deep = row[5] * (of.pitDepth ?? 1), ridge = row[6];
  const n = k.n ?? UP, az = own[4] * TAU, end = n.clone().multiplyScalar(0.3).add(UP).add(new Vector3(Math.cos(az), 0, Math.sin(az)).multiplyScalar(Math.tan(b.lean * RAD) * own[5])).normalize().multiplyScalar(high); if (k.aim) end.add(k.aim);
  const tz = own[6] * TAU, axis = UP.clone().lerp(end.clone().normalize(), 0.5).addScaledVector(new Vector3(Math.cos(tz), 0, Math.sin(tz)), Math.tan(b.tilt * RAD) * own[7]).normalize(), x = new Vector3().crossVectors(axis, new Vector3(0, 0, 1)).normalize(), y = new Vector3().crossVectors(x, axis), sine = (a, w) => w.reduce((s, [m, f, i]) => s + m * Math.sin(f * a + own[i] * TAU), 0);
  // the head's outline from its rim at the stalk (0) to its tip (1)
  const c = clamp((of.cone ?? b.cone) + 0.5 * (own[8] - 0.5)), wide = 0.34 - 0.1 * c, power = lerp(2.3, 1.25, c), soft = lerp(0.5, 0.72, c), out = (t) => (t < wide ? thin + (half - thin) * Math.sqrt(Math.max(0, 1 - ((wide - t) / wide) ** 2)) : half * Math.max(0, 1 - ((t - wide) / (1 - wide)) ** power) ** soft);
  const at = (d, up = 0) => { const t = clamp((1 + d.y) / 2), a = Math.atan2(d.z, d.x), l = (out(t) + up) * (1 + b.uneven * sine(a + t * 1.4, [[0.6, 2, 9], [0.5, 3, 10]]) + 0.5 * b.uneven * Math.sin(t * 7 + own[11] * TAU)); return end.clone().addScaledVector(x, Math.cos(a) * l).addScaledVector(y, Math.sin(a) * l).addScaledVector(axis, t * tall + (t > 0.9 ? up * (t - 0.9) * 10 : 0) - 0.06 * tall * smooth(0.12, 0, t)); };
  // its pits
  const many = Math.max(14, Math.round((of.pits ?? b.pits) * (coarse === 2 ? 0.36 : 1) * lerp(0.86, 1.14, own[12]))), space = Math.sqrt(TAU * 2 / many), strew = new Rng(`pits:${k.seed}`), points = [];
  for (let i = 0; i < many; i++) { const h = 1 - (2 * (i + 0.5)) / many, a = i * GOLDEN, q = Array.from({ length: 4 }, () => strew.next()); if (i > 5 && q[3] < b.lost) continue; const p = new Vector3(Math.cos(a) * Math.sqrt(1 - h * h), h, Math.sin(a) * Math.sqrt(1 - h * h)); points.push(p.add(new Vector3(q[0] - 0.5, q[1] - 0.5, q[2] - 0.5).multiplyScalar(2 * b.strewn * space)).normalize()); }
  const corners = net(points), round = points.map(() => []); corners.forEach((f, i) => f.c.forEach((p) => round[p].push(i)));
  const cells = points.map((d, i) => { const u = new Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(), v = new Vector3().crossVectors(d, u); return { d, i, ring: round[i].map((f) => ({ f, g: Math.atan2(corners[f].n.dot(v), corners[f].n.dot(u)) })).sort((p, q) => p.g - q.g).map((q) => q.f) }; });
  // the stalk: from the ground to the head and a little way up into it
  const foot = n.clone().multiplyScalar(-b.sunk * Math.min(1, z)), bow = new Vector3(own[13] - 0.5, 0, own[14] - 0.5).multiplyScalar(high * 0.16), stem = (t) => foot.clone().lerp(end, t).addScaledVector(bow, Math.sin(Math.PI * t)), level = (b.sunk * Math.min(1, z)) / (high + b.sunk * Math.min(1, z));
  const girth = (t, a) => { const h = clamp((t - level) / (1 - level)), l = lerp(broad, thin, smooth(0, 0.55, h)) * (1 + 0.12 * Math.sin(h * 5 + own[15] * TAU) * (1 - h)); return l * (1 + b.folds * lerp(1.2, 0.6, h) * sine(a + 0.9 * h * (own[16] - 0.5), [[0.6, 3, 17], [0.55, 5, 18], [0.4, 8, 19]])) * lerp(0.86, 1, smooth(0, level, t)); };
  return { k, b, own, age, z, at, axis, x, y, end, tall, half, high: high + tall * 0.5, thin, broad, deep, ridge, points, corners, cells, stem, girth, level, sinuous: b.sinuous, wide: half, depth: tall * 0.5 };
}
export const planX = (k, b) => { const { wide, high, end, depth, broad } = planMorel(k, b); return { wide, high, end, depth, broad }; };

/** One morel at one of its rungs. */
export function drawMorel(k, body, map, rung) {
  const S = new Shape(map), m = planMorel(k, body, rung), { b, own, age, corners, cells } = m, Q = map.pieces, rnd = new Rng(`cells:${k.seed}`), sum = new Map(), tris = [], pts = [], a = new Vector3(), c = new Vector3(), n = new Vector3();
  // the crests: a corner where three pits meet, and the ridge between two of them bent in its middle; every pit takes the same points
  const high = 0.09 * m.deep, corner3 = corners.map((f) => m.at(f.n, high)), bends = new Map(), between = (i, j, f, g) => { const key = i < j ? `${i}:${j}` : `${j}:${i}`; if (!bends.has(key)) { const r = new Rng(`ridge:${k.seed}:${key}`), [p, q] = i < j ? [i, j] : [j, i], d = corners[f].n.clone().add(corners[g].n).normalize(), long = corners[f].n.distanceTo(corners[g].n); d.addScaledVector(m.points[q].clone().sub(m.points[p]).normalize(), (r.next() - 0.5) * 2 * m.sinuous * long).normalize(); bends.set(key, m.at(d, high * lerp(-0.6, 0.7, r.next()))); } return bends.get(key); };
  const add = (key, p, n0, uv, shade) => { pts.push({ key, p, n: n0, uv, shade }); if (!sum.has(key)) sum.set(key, new Vector3()); return pts.length - 1; };
  const tri = (i, j, l) => { const [p, q, s] = [pts[i], pts[j], pts[l]]; n.crossVectors(a.subVectors(q.p, p.p), c.subVectors(s.p, p.p)); const o = n.dot(p.n) + n.dot(q.n) + n.dot(s.n); if (o < 0) n.negate(); for (const e of [p, q, s]) sum.get(e.key).add(n); tris.push([i, j, l]); };
  for (const cell of cells) {
    const [ja, jb, jc, jd, je] = Array.from({ length: 5 }, () => rnd.next()), t = (1 + cell.d.y) / 2, L = cell.ring.length; if (L < 3 || t < 0.012) continue; // (where the stalk is there is none)
    // its crest all round, from corner to corner
    const crest = []; for (let e = 0; e < L; e++) { const f = cell.ring[e], g = cell.ring[(e + 1) % L]; crest.push({ key: `c${f}`, p: corner3[f] }); if (!rung) { const other = corners[f].c.find((q) => q !== cell.i && corners[g].c.includes(q)); crest.push({ key: `r${Math.min(cell.i, other)}:${Math.max(cell.i, other)}`, p: between(cell.i, other, f, g) }); } }
    const mid = crest.reduce((s, q) => s.addScaledVector(q.p, 1 / crest.length), new Vector3()), way = new Vector3(); for (let e = 0; e < crest.length; e++) way.add(a.subVectors(crest[e].p, mid).cross(c.subVectors(crest[(e + 1) % crest.length].p, mid))); way.normalize(); if (way.dot(mid.clone().sub(m.end).addScaledVector(m.axis, -0.45 * m.tall)) < 0) way.negate();
    const reach = crest.reduce((s, q) => s + q.p.distanceTo(mid), 0) / crest.length, down = Math.min(m.deep * lerp(0.75, 1.2, jb), reach * 1.25, m.half * lerp(0.3, 0.5, smooth(0.05, 0.3, t))), u = new Vector3().crossVectors(way, Math.abs(way.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(), v = new Vector3().crossVectors(way, u), spin = ja * TAU, flip = jc < 0.5 ? -1 : 1;
    const old = age + 0.09 * (jd - 0.5) + 0.05 * (t - 0.5), kind = Q.pit[old < 0.4 ? 'grey' : old < 0.8 ? 'honey' : 'old'] ?? Object.values(Q.pit)[0], q = kind[Math.floor(je * kind.length)], uv = (p, l) => { a.subVectors(p, mid); const g = Math.atan2(a.dot(v), a.dot(u)) * flip + spin; return [q, 0.5 + 0.488 * l * Math.cos(g), 0.5 + 0.488 * l * Math.sin(g)]; };
    const far = crest.map((o) => o.p.distanceTo(mid)), least = Math.min(...far), ring = (l, sunk, seen, name, round, look) => crest.map((o, e) => { const p = name ? mid.clone().addScaledVector(a.subVectors(o.p, mid).normalize(), lerp(far[e], Math.min(far[e], lerp(least, reach, 0.35)), round) * (1 - l)).addScaledVector(way, -sunk) : o.p; return add(name ? `${name}${cell.i}:${e}` : o.key, p, way, uv(o.p, look), seen); }), // (the holes are rounder than the net, and the ridges broad where three meet)
      join = (A, B) => { for (let e = 0; e < A.length; e++) { const g = (e + 1) % A.length; tri(A[e], A[g], B[e]); tri(A[g], B[g], B[e]); } };
    const rim = Math.min(0.36, m.ridge / reach), top = ring(0, 0, 1, null, 0, 1), heart = () => add(`m${cell.i}`, mid.clone().addScaledVector(way, -down * (rung === 2 ? 0.6 : 1)).addScaledVector(u, (jd - 0.5) * reach * 0.3), way, [q, 0.5, 0.5], rung === 2 ? 0.75 : 0.62);
    let last = top; if (!rung) { const edge = ring(rim, 0.6 * m.ridge, 0.96, 'e', 0.4, 0.87), wall = ring(lerp(rim, 0.64, 0.42), down * 0.52, 0.8, 'w', 0.7, 0.64), floor = ring(lerp(0.6, 0.7, jb), down * 0.92, 0.62, 'f', 0.9, 0.36); join(top, edge); join(edge, wall); join(wall, floor); last = floor; } else if (rung === 1) { const floor = ring(0.45, down * 0.8, 0.7, 'f', 0.8, 0.5); join(top, floor); last = floor; }
    const h = heart(); for (let e = 0; e < last.length; e++) tri(last[e], last[(e + 1) % last.length], h);
  }
  const ids = pts.map((q) => { const s = sum.get(q.key); return corner(S, q.p, s.lengthSq() > 1e-12 ? s : q.n, ...q.uv, q.shade); }); for (const t of tris) S.tri(ids[t[0]], ids[t[1]], ids[t[2]]);
  stalk(S, m, Q, rung); return { S, m };
}

/** The stalk, folded, its foot swollen, in the ground below and in the head above. */
function stalk(S, m, Q, rung) {
  const set = Q.stalk[m.age > 0.86 && Q.stalk.old ? 'old' : 'all'], q = set[Math.floor(m.own[20] * set.length)], sides = [18, 9, 5][rung], T = [[0, 0.5, 1, 1.25, 1.6, 2.1], [0, 1, 1.5], [0.4]][rung].map((t) => t * m.level).filter((t) => t < 0.8), n = [6, 3, 1][rung], from = T.at(-1); for (let i = 1; i <= n; i++) T.push(lerp(from, 1, i / n)); const long = m.high, times = Math.min(1, Math.max(0.5, long / q.mm[1])), spin = m.own[21] * TAU;
  const rows = T.map((t) => { const p = m.stem(t), d = m.stem(Math.min(1, t + 0.02)).sub(m.stem(Math.max(0, t - 0.02))).normalize(), u = new Vector3().crossVectors(d, new Vector3(0, 0, 1)).normalize(), v = new Vector3().crossVectors(u, d); return Array.from({ length: sides + 1 }, (_, j) => { const a = ((j % sides) / sides) * TAU + spin, l = m.girth(t, a); return p.clone().addScaledVector(u, Math.cos(a) * l).addScaledVector(v, Math.sin(a) * l); }); });
  rows.push(rows.at(-1).map((p) => p.clone().lerp(m.end, 0.6).addScaledVector(m.axis, 0.03 * m.tall))); T.push(1);
  sheet(S, rows, q, (i, j) => [there((2 * j) / sides), clamp(T[i] * times, 0.005, 0.995)], (i) => lerp(0.45, 1, smooth(m.level * 0.8, m.level + 0.14, T[i])) * lerp(1, 0.6, smooth(0.8, 1, T[i])), -1);
}
