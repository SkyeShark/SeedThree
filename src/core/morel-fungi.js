// Morels (Morchella): a hollow head of pits between ridges on a hollow stalk, both of one piece.
//
// The pits are there from the beginning. In a head no larger than a hazelnut they are shallow and their ridges as thick as they are; the head stretches, the ridges stretch thin, the pits grow wide and
// deep. So a net of cells is laid over the head once, from its seed, and kept for life: middles strewn over a ball so that none lies too close to another, a few of them taken out (their neighbours are the
// large pits), and between them the lines that lie as far from one middle as from the next. Two corners closer together than a ridge is thick are one. The ball is then drawn out to an egg or a cone.
// Every cell is a pit of its own: a crest it shares with its neighbours, sinuous and a little higher where three meet, a round shoulder, a hole rounder than the net, a wall, a floor. Its rings are drawn on the
// ball, each within the one before, and sink toward the middle line of the head, all pits by the same rule: so nothing folds over, and no pit breaks through into the next. It wears one real pit, cut from a photograph along its own crest, at the age it has. Round the stalk the head is closed by a collar.
//
// Worked out in millimetres from its foot, in the round.

import { Vector3 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { Rng } from './rng.js';
import { curved, lerp, clamp, smooth, corner, sheet } from './mushrooms.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, GOLDEN = Math.PI * (3 - Math.sqrt(5)), UP = new Vector3(0, 1, 0), there = (t) => Math.abs((((t % 2) + 2) % 2) - 1);

export const MOREL = {
  // As it grows: [age, how high its head is (mm), half its width, the stalk above the ground, its radius at the head, at the foot, how deep the pits are, half the width of a ridge (all mm)]
  growth: [[0, 14, 7.5, 2, 4.5, 6, 1.7, 1.15], [0.25, 28, 12.5, 7, 7, 9.5, 4, 1.6], [0.5, 47, 18, 18, 9.5, 13, 6.6, 1.35], [0.75, 65, 22.5, 32, 11.5, 16, 8.4, 1.05], [1, 78, 25.5, 42, 12.5, 17.5, 9, 0.8]],
  pits: 74,               // how many pits a head has
  strewn: 0.42, even: 0.6, // how far they lie from an even order; how far each then moves to the middle of its room
  lost: 0.12,             // the share of them that have grown together with a neighbour
  cone: 0.4,              // 0: an egg, 1: a cone
  sinuous: 0.2,           // how far a ridge swings from the straight line
  close: 0.24,            // corners of the net closer together than this grow into one (share of the room a pit has)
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
  // so many millimetres below the surface, on the straight way to the head's middle line
  const within = (d, down) => { const p = at(d), c = end.clone().addScaledVector(axis, tall * lerp(0.32, 0.7, clamp((1 + d.y) / 2))); return p.lerp(c, Math.min(0.6, down / p.distanceTo(c))); };
  // its pits
  const many = Math.max(14, Math.round((of.pits ?? b.pits) * (coarse === 2 ? 0.36 : 1) * lerp(0.86, 1.14, own[12]))), space = Math.sqrt(TAU * 2 / many), strew = new Rng(`pits:${k.seed}`), points = [];
  for (let i = 0; i < many; i++) { const h = 1 - (2 * (i + 0.5)) / many, a = i * GOLDEN, q = Array.from({ length: 4 }, () => strew.next()); if (i > 5 && q[3] < b.lost) continue; const p = new Vector3(Math.cos(a) * Math.sqrt(1 - h * h), h, Math.sin(a) * Math.sqrt(1 - h * h)); p.add(new Vector3(q[0] - 0.5, q[1] - 0.5, q[2] - 0.5).multiplyScalar(2 * b.strewn * space)).normalize(); if (i < 4 || p.y > -Math.cos(space)) points.push(p); }
  const base = points.push(new Vector3(0, -1, 0)) - 1; // (one is where the stalk comes in, and no other near it)
  { const sum = points.map(() => new Vector3()); for (const f of net(points)) for (const c of f.c) sum[c].addScaledVector(f.n, 1); points.forEach((q, i) => { if (i !== base) q.lerp(sum[i].normalize(), b.even).normalize(); }); } // (once evened out: no pit is a mere slit)
  const first = net(points), round = points.map(() => []), into = first.map((_, i) => i), root = (i) => { while (into[i] !== i) i = into[i]; return i; }; first.forEach((f, i) => f.c.forEach((p) => round[p].push(i)));
  const loops = points.map((d, i) => { const u = new Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(), v = new Vector3().crossVectors(d, u); return round[i].map((f) => ({ f, g: Math.atan2(first[f].n.dot(v), first[f].n.dot(u)) })).sort((p, q) => p.g - q.g).map((q) => q.f); });
  const near = []; for (const loop of loops) loop.forEach((f, e) => { const g = loop[(e + 1) % loop.length], l = first[f].n.distanceTo(first[g].n); if (f < g && l < b.close * space) near.push([l, f, g]); }); const parts = first.map(() => 1);
  for (const [, f, g] of near.sort((x, y) => x[0] - y[0])) { const x = root(f), y = root(g); if (x !== y && parts[x] + parts[y] <= 2) { into[x] = y; parts[y] += parts[x]; } } // (never more than four ridges at one corner: a star is no morel's)
  const corners = [], number = new Map(); first.forEach((f, i) => { const o = root(i); if (!number.has(o)) { number.set(o, corners.length); corners.push({ n: new Vector3(), c: [] }); } const f2 = corners[number.get(o)]; f2.n.add(f.n); for (const c of f.c) if (!f2.c.includes(c)) f2.c.push(c); }); for (const f of corners) f.n.normalize();
  const cells = points.map((d, i) => ({ d, i, ring: loops[i].map((f, e) => { const g = loops[i][(e + 1) % loops[i].length]; return { f: number.get(root(f)), g: number.get(root(g)), other: first[f].c.find((q) => q !== i && first[g].c.includes(q)) }; }).filter((s) => s.f !== s.g) }));
  // the stalk: from the ground to the head and a little way up into it
  const foot = n.clone().multiplyScalar(-b.sunk * Math.min(1, z)), bow = new Vector3(own[13] - 0.5, 0, own[14] - 0.5).multiplyScalar(high * 0.16), stem = (t) => foot.clone().lerp(end, t).addScaledVector(bow, Math.sin(Math.PI * t)), level = (b.sunk * Math.min(1, z)) / (high + b.sunk * Math.min(1, z));
  const girth = (t, a) => { const h = clamp((t - level) / (1 - level)), l = lerp(broad, thin, smooth(0, 0.55, h)) * (1 + 0.12 * Math.sin(h * 5 + own[15] * TAU) * (1 - h)); return l * (1 + b.folds * lerp(1.2, 0.6, h) * sine(a + 0.9 * h * (own[16] - 0.5), [[0.6, 3, 17], [0.55, 5, 18], [0.4, 8, 19]])) * lerp(0.86, 1, smooth(0, level, t)); };
  return { k, b, own, age, z, at, within, axis, x, y, end, tall, half, high: high + tall * 0.5, thin, broad, deep, ridge, points, corners, cells, base, stem, girth, level, sinuous: b.sinuous, wide: half, depth: tall * 0.5 };
}
export const planX = (k, b) => { const { wide, high, end, depth, broad } = planMorel(k, b); return { wide, high, end, depth, broad }; };

/** One morel at one of its rungs. */
export function drawMorel(k, body, map, rung) {
  const S = new Shape(map), m = planMorel(k, body, rung), { b, own, age, corners, cells } = m, Q = map.pieces, rnd = new Rng(`cells:${k.seed}`), sum = new Map(), tris = [], pts = [], a = new Vector3(), c = new Vector3(), n = new Vector3();
  // the crests: a corner where three pits meet, and the ridge between two of them bent in its middle; every pit takes the same points
  const high = 0.09 * m.deep, corner3 = corners.map((f) => m.within(f.n, -high)), bends = new Map(), calm = new Map(), name = (i, j) => (i < j ? `${i}:${j}` : `${j}:${i}`);
  const between = (i, j, f, g) => { const key = name(i, j); if (!bends.has(key)) { const r = new Rng(`ridge:${k.seed}:${key}`), [p, q] = i < j ? [i, j] : [j, i], d = corners[f].n.clone().add(corners[g].n).normalize(), long = corners[f].n.distanceTo(corners[g].n); d.addScaledVector(m.points[q].clone().sub(m.points[p]).normalize(), (r.next() - 0.5) * 2 * m.sinuous * long * (calm.get(key) ?? 1)).normalize(); const up = high * lerp(-0.6, 0.7, r.next()); bends.set(key, { d, up, p: m.within(d, -up) }); } return bends.get(key); };
  // a pit's crest all round, from corner to corner; its middle, the way out of it, and every point of the crest by its bearing and distance
  const outline = (cell) => {
    const crest = []; for (const { f, g, other } of cell.ring) { crest.push({ key: `c${f}`, p: corner3[f], d: corners[f].n, up: high }); if (!rung) crest.push({ key: `r${name(cell.i, other)}`, ...between(cell.i, other, f, g), ridge: name(cell.i, other) }); } if (crest.length < 3) return null;
    const mid = crest.reduce((s, q) => s.addScaledVector(q.p, 1 / crest.length), new Vector3()), way = new Vector3(); for (let e = 0; e < crest.length; e++) way.add(a.subVectors(crest[e].p, mid).cross(c.subVectors(crest[(e + 1) % crest.length].p, mid))); way.normalize(); if (way.dot(mid.clone().sub(m.end).addScaledVector(m.axis, -0.45 * m.tall)) < 0) way.negate();
    const heart = crest.reduce((s, q) => s.add(q.d), new Vector3()).normalize(), u = new Vector3().crossVectors(heart, Math.abs(heart.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(), v = new Vector3().crossVectors(heart, u); for (const o of crest) { o.g = Math.atan2(o.d.dot(v), o.d.dot(u)); o.far = o.p.distanceTo(mid); } return { crest, mid, way, heart, u };
  };
  // (no ridge swings so far that its pit's middle no longer sees all of its crest)
  if (!rung) for (let go = 0, again = true; again && go < 6; go++) { again = false; for (const cell of cells) { const o = outline(cell); if (!o) continue; const L = o.crest.length, turn = Math.sign(o.crest.reduce((s, q, e) => s + Math.sin(o.crest[(e + 1) % L].g - q.g), 0)); o.crest.forEach((q, e) => { const next = o.crest[(e + 1) % L], by = Math.atan2(Math.sin(next.g - q.g), Math.cos(next.g - q.g)) * turn; if (by < 0.1) for (const w of [q, next]) if (w.ridge && (calm.get(w.ridge) ?? 1) > 0.05) { calm.set(w.ridge, (calm.get(w.ridge) ?? 1) * 0.4); bends.delete(w.ridge); again = true; } }); } }
  const add = (key, p, n0, uv, shade) => { pts.push({ key, p, n: n0, uv, shade }); if (!sum.has(key)) sum.set(key, new Vector3()); return pts.length - 1; };
  const tri = (i, j, l) => { const [p, q, s] = [pts[i], pts[j], pts[l]]; n.crossVectors(a.subVectors(q.p, p.p), c.subVectors(s.p, p.p)); for (const e of [p, q, s]) sum.get(e.key).add(n); tris.push([i, j, l]); };
  // (all rings run the same way round, seen from outside, so every triangle knows its outer face)
  const join = (A, B) => { for (let e = 0; e < A.length; e++) { const g = (e + 1) % A.length; tri(A[e], A[g], B[e]); tri(A[g], B[g], B[e]); } }, soften = (list) => list.map((l, e) => (list.at(e - 1) + 2 * l + list[(e + 1) % list.length]) / 4);
  for (const cell of cells) {
    const [ja, jb, jc, jd, je] = Array.from({ length: 5 }, () => rnd.next()), t = (1 + cell.d.y) / 2, o = outline(cell); if (!o) continue; const { crest, way, heart, u } = o;
    const reach = crest.reduce((s, q) => s + q.far, 0) / crest.length, thick = Math.min(m.ridge, 0.48 * reach), down = Math.min(m.deep * lerp(0.75, 1.2, jb), reach * 1.25, m.half * lerp(0.3, 0.5, smooth(0.05, 0.3, t)) * lerp(1, 0.6, smooth(0.86, 1, t))), spin = ja * TAU, flip = jc < 0.5 ? -1 : 1;
    const old = age + 0.09 * (jd - 0.5) + 0.05 * (t - 0.5), kind = Q.pit[old < 0.2 ? 'white' : old < 0.4 ? 'grey' : old < 0.8 ? 'honey' : 'old'] ?? Object.values(Q.pit)[0], q = kind[Math.floor(je * kind.length)], uv = (g, l) => [q, 0.5 + 0.488 * l * Math.cos(g * flip + spin), 0.5 + 0.488 * l * Math.sin(g * flip + spin)];
    const top = crest.map((s) => add(s.key, s.p, way, uv(s.g, 1), 1));
    if (cell.i === m.base) { join(top, crest.map((s, e) => { const w = a.subVectors(s.p, m.end), along = w.dot(m.axis), side = w.clone().addScaledVector(m.axis, -along).normalize(); return add(`b${e}`, m.end.clone().addScaledVector(side, m.thin * 0.78).addScaledVector(m.axis, along + 0.05 * m.tall), m.axis.clone().negate(), uv(s.g, 0.93), 0.45); })); continue; } // (the collar round the stalk)
    // its rings, each within the one before: how far from the middle, how deep, how light, where in the picture; the deeper the rounder
    const far = crest.map((s) => s.far), F = [far]; for (let i = 1; i < 9; i++) F.push(soften(F[i - 1])); const young = 1 - smooth(0.2, 0.6, age), of = (i, j) => F[i].map((l, e) => lerp(l, F[j][e], young)); let last = top, inner = far; // (the young ones have round holes in thick flesh)
    const ring = (id, from, less, share, sunk, seen, look, up = 0) => { inner = from.map((l, e) => Math.max(0.1 * reach, Math.min(inner[e] * 0.93, (Math.min(l, far[e] + 0.25 * thick) - less) * share))); const now = crest.map((s, e) => add(`${id}${cell.i}:${e}`, m.within(heart.clone().lerp(s.d, inner[e] / s.far).normalize(), sunk - up * s.up), way, uv(s.g, look), seen)); join(last, now); last = now; };
    if (!rung) { ring('s', of(1, 3), 0.55 * thick, 1, 0.12 * thick, 1, 0.95, 0.92); ring('e', of(1, 7), thick, 1, 0.55 * thick, 0.94, 0.85, 0.6); ring('w', of(3, 8), 1.3 * thick, 0.96, lerp(0.55 * thick, down, 0.5), 0.78, 0.62, 0.2); ring('f', of(3, 8), 1.3 * thick, 0.62, down * 0.93, 0.62, 0.36); } else if (rung === 1) ring('f', of(1, 4), thick, 0.62, down * 0.8, 0.7, 0.5);
    const h = add(`m${cell.i}`, m.within(heart.clone().addScaledVector(u, (jd - 0.5) * 0.02).normalize(), down * (rung === 2 ? 0.6 : 1)), way, [q, 0.5, 0.5], rung === 2 ? 0.75 : 0.62); for (let e = 0; e < last.length; e++) tri(last[e], last[(e + 1) % last.length], h);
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
