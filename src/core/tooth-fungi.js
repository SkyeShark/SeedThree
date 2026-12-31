// Tooth fungi of the ground that grow like dough: a knob that swells into a cushion, a cushion that spreads into a top (the bleeding tooth, Hydnellum peckii).
//
// Such a body has no cap that unrolls. It grows at its margin, over and round whatever lies there: needles stay stuck in it, neighbours run together, no outline is a circle. Its top is all pits and
// knobs, and what was a pit in the young one stays in its place while the margin moves on; so the pits are fixed in the flesh, by how far they lie from the middle, and a growing body only gets
// more of them. In the pits of a young one stand drops of juice, round bodies of their own that sag on a slope and run together where they meet. Below the margin the spines begin, first as
// points, then longer and longer down to the foot, and hang plumb whatever way the flesh turns.
//
// Worked out in millimetres from its foot, in the round, from one seed; the skins are cut from photographs of every age (scripts/texture/mushroom_skins.py).

import { Triangle, Vector3 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { Rng } from './rng.js';
import { curved, lerp, clamp, smooth, corner } from './mushrooms.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, GOLDEN = Math.PI * (3 - Math.sqrt(5)), UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0);

export const TOOTH = {
  // As it grows: [age, half its width (mm), how high its margin stands above the ground, how far its middle stands above that (below 0: sunk in), how thick the margin is, its foot's radius, its spines,
  // how deep the pits are, how high the knobs (all mm), its juice (0..1)]
  growth: [[0, 7, 4, 6, 5, 6, 0.2, 1.2, 0.7, 0.8], [0.2, 13, 8, 8, 7, 7.5, 0.7, 1.8, 1, 1], [0.4, 21, 12, 8, 8, 8.5, 1.7, 2.2, 1.3, 1], [0.6, 30, 22, 4, 7, 10.5, 2.9, 2.6, 1.8, 0.5], [0.8, 38, 32, -2, 4.6, 12.5, 3.9, 2.1, 1.7, 0.1], [1, 46, 37, -4, 2.6, 13.5, 4.5, 1.3, 1, 0]],
  lobes: 0.55,            // how readily several grow together into one (0: never, 1: most often)
  uneven: 0.13, wavy: 0.24, // how far its outline goes in and out; how far its margin goes up and down (shares of its radius and its height)
  tilt: 13,               // how far it stands askew (degrees)
  pits: 7.2, knobs: 5.2,  // how far apart the pits and the knobs are (mm)
  drops: { share: 0.95, size: [0.75, 3.5] }, // how many of the pits hold juice at its best; how large the drops are (radius, mm)
  spines: 460,            // so many of its spines stand out as bodies of their own, on one of 6 cm
  needles: 4, litter: 12, // needles grown into it; needles on the ground about its foot
  sunk: 7,                // how deep its foot stands in the ground (mm)
};

const hash = (...n) => { let h = 2166136261; for (const v of n) { h = Math.imul(h ^ (v | 0), 16777619); h ^= h >>> 13; } h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const numbered = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) | 0; return h; }, there = (t) => Math.abs((((t % 2) + 2) % 2) - 1);

/** Places about `every` apart in the plane, in no order: one in each cell of it, always the same for the same seed, worked out once. more: what else there is to know of it. near: the nine round a point */
function scatter(seed, every, more) {
  const cells = new Map(), at = (i, j) => { const k = i * 4096 + j; let q = cells.get(k); if (!q) cells.set(k, (q = { x: (i + (j & 1 ? 0.5 : 0) + 0.72 * (hash(seed, i, j, 1) - 0.5)) * every, y: (j * 0.866 + 0.62 * (hash(seed, i, j, 2) - 0.5)) * every, ...more(i, j) })); return q; };
  return { at, near: (x, y) => { const j0 = Math.round(y / every / 0.866), out = []; for (let j = j0 - 1; j <= j0 + 1; j++) { const i0 = Math.round(x / every - (j & 1 ? 0.5 : 0)); for (let i = i0 - 1; i <= i0 + 1; i++) out.push(at(i, j)); } return out; } };
}

/** One body, worked out. k: its age, size, seed. A point of it lies so far out from its middle (`e`: 0 .. 1 the top to its widest place, 1 .. 2 on down to the ground) and so far round (radians). */
export function planTooth(k, body) {
  const of = body.dials ?? {}, b = { ...TOOTH, ...body, lobes: of.lobes ?? body.lobes ?? TOOTH.lobes }, r = new Rng(`mushroom:${k.seed}`), own = Array.from({ length: 40 }, () => r.next()), key = numbered(String(k.seed)), z = k.size, age = clamp(k.age), [half, tall, mid, lip, foot, spine, pit, knob, juice] = curved(b.growth, age);
  const R0 = half * z * lerp(0.9, 1.1, own[0]), H = tall * z * lerp(0.82, 1.18, own[1]), rise = mid * z, thick = lip * Math.sqrt(z), broad = foot * z * lerp(0.88, 1.12, own[2]), fine = z ** 0.3, old = smooth(0.35, 0.9, age);
  // its outline: one round body, or several that have run together, each with its own middle; where something stood in its way there is a cleft
  const many = own[3] < b.lobes * 0.3 ? 2 : own[3] < b.lobes ? 1 : 0, a0 = own[4] * TAU, buds = Array.from({ length: many }, (_, i) => { const a = a0 + i * lerp(1.7, 2.7, own[5]), l = R0 * lerp(0.62, 0.95, own[6 + i]); return { x: Math.cos(a) * l, y: Math.sin(a) * l, r: R0 * lerp(0.5, 0.82, own[8 + i]), up: lerp(-0.12, 0.16, own[10 + i]) }; }), all = [{ x: 0, y: 0, r: R0 * (many ? 0.86 : 1), up: 0 }, ...buds], soft = R0 * 0.07, share = all.reduce((s, q) => s + q.r * q.r, 0), mx = all.reduce((s, q) => s + (q.x * q.r * q.r) / share, 0), my = all.reduce((s, q) => s + (q.y * q.r * q.r) / share, 0); for (const q of all) { q.x -= mx; q.y -= my; } // (measured from the middle of them all)
  const cleft = own[12] < 0.55 ? { a: own[13] * TAU, deep: lerp(0.12, 0.4, own[14]) * smooth(0.15, 0.5, age), wide: lerp(0.06, 0.16, own[15]) } : null, off = (a, c) => Math.atan2(Math.sin(a - c), Math.cos(a - c)), wave = (a, f, i) => Math.sin(f * a + own[i] * TAU);
  const swing = (a) => 0.55 * wave(a, 2, 16) + 0.5 * wave(a, 3, 17) + 0.35 * wave(a, 5, 18) + old * (0.4 * wave(a, 8, 19) + 0.3 * wave(a, 13, 20)), kept = (f) => { let at = NaN, was = 0; return (a) => (a === at ? was : ((at = a), (was = f(a)))); }; // (asked for the same way round several times running)
  const waves = kept((a) => 0.6 * wave(a, 2, 23) + 0.5 * wave(a, 3, 24) + 0.4 * wave(a, 5, 25) + 0.25 * wave(a, 9, 26));
  const reach = kept((a) => { const c = Math.cos(a), s = Math.sin(a); let sum = 0; for (const q of all) { const d = c * q.x + s * q.y, w = q.r * q.r - q.x * q.x - q.y * q.y + d * d; if (w > 0) sum += Math.exp((d + Math.sqrt(w)) / soft); } return soft * Math.log(sum) * (1 + b.uneven * swing(a)) * (cleft ? 1 - cleft.deep * Math.exp(-((off(a, cleft.a) / cleft.wide) ** 2)) : 1); });
  const askew = own[21] * TAU, slope = Math.tan(b.tilt * RAD) * own[22] * smooth(0.1, 0.5, age), flat = lerp(2.2, 7, smooth(0.1, 0.75, age)), flare = lerp(1.2, 2, own[27]) + 0.9 * old;
  const inward = (u) => (1 - u ** 1.45) ** flare, node = (i) => (i <= 20 ? 1 - (1 - i / 20) ** 2 : 1 + ((i - 20) / 20) ** 1.5); // (how far below the margin it has gone in to the foot; where along it the line below is measured: close together at the margin)
  const aside = new Vector3(Math.cos(own[36] * TAU), 0, Math.sin(own[36] * TAU)).multiplyScalar(R0 * 0.34 * own[37]); // (its foot seldom stands under its middle)
  const domed = (x, y) => 0.12 * Math.log(1 + all.reduce((m, q) => m + Math.exp((1 - ((x - q.x) ** 2 + (y - q.y) ** 2) / (q.r * q.r) + q.up) / 0.12), 0)), above = (e, a, R) => H * (1 + b.wavy * lerp(0.4, 1, old) * waves(a) * e ** 3) + slope * R * e * Math.cos(a - askew) + thick * Math.sqrt(Math.max(0, 1 - e ** flat)) + rise * (many ? domed(Math.cos(a) * R * e, Math.sin(a) * R * e) : 1 - e * e);
  /** the plain body, without its pits and knobs */
  const plain = (e, a) => { const R = reach(a), c = Math.cos(a), s = Math.sin(a); if (e <= 1) return new Vector3(c * R * e, above(e, a, R), s * R * e); const w = inward(e - 1), l = broad * (1 + 0.16 * swing(a + 1)) * (1 - w) + R * w; return new Vector3(c * l + aside.x * (1 - w), lerp(-b.sunk, above(1, a, R), 2 - e), s * l + aside.z * (1 - w)); };
  // how far a place lies from the middle, along the skin of a round one: so the plane in which the pits are fixed is laid over it
  const line = Array.from({ length: 41 }, (_, i) => { const e = node(i); return e <= 1 ? [R0 * e, H + thick * Math.sqrt(Math.max(0, 1 - e ** flat)) + rise * (1 - e * e)] : [lerp(broad, R0, inward(e - 1)), lerp(-b.sunk, H, 2 - e)]; }), run = [0]; for (let i = 1; i < 41; i++) run.push(run[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) / fine);
  const along = (e) => { const t = e <= 1 ? 20 * (1 - Math.sqrt(1 - Math.max(0, e))) : 20 + 20 * Math.min(1, e - 1) ** (2 / 3), i = Math.min(39, Math.floor(t)); return lerp(run[i], run[i + 1], t - i); };
  const pits = scatter(key, b.pits, (i, j) => ({ wide: b.pits * lerp(0.26, 0.46, hash(key, i, j, 3)), deep: hash(key, i, j, 4) < 0.22 ? 0 : lerp(0.5, 1.2, hash(key, i, j, 5)) })), knobs = scatter(key + 7, b.knobs, (i, j) => ({ wide: b.knobs * lerp(0.6, 0.95, hash(key, i, j, 8)), high: lerp(0.35, 1.15, hash(key, i, j, 9)) }));
  /** how far the skin lies above the plain body there, and how deep in a pit (0 .. 1). coarse: the rung */
  const relief = (e, a, coarse) => {
    const on = smooth(1.3, 1.02, e); if (!on) return [0, 0]; const d = along(e) * (reach(a) / R0), x = Math.cos(a) * d, y = Math.sin(a) * d; let deep = 0, lumps = 0; // (they end where the spines begin)
    for (const q of pits.near(x, y)) { const l = Math.hypot(x - q.x, y - q.y) / (q.wide * 1.35); if (q.deep && l < 1) deep = Math.max(deep, q.deep * (1 - l * l) ** 1.5); }
    if (coarse < 2) for (const q of knobs.near(x, y)) { const l = Math.hypot(x - q.x, y - q.y) / q.wide; if (l < 1) lumps += (1 - l * l) ** 2 * q.high; }
    const broadly = 0.6 * Math.sin(x * 0.17 + own[28] * TAU) * Math.sin(y * 0.16 + own[29] * TAU) + 0.3 * Math.sin(x * 0.27 + y * 0.21 + own[30] * TAU);
    return [on * fine * (coarse ? 0.7 : 1) * (knob * (0.8 * lumps * (1 - 0.8 * Math.min(1, deep)) + broadly) - pit * deep), on * Math.min(1, deep) * clamp(pit / 2)];
  };
  const out = (e, a) => { if (e < 0.02) return new Vector3(-slope * Math.cos(askew), 1, -slope * Math.sin(askew)).normalize(); const h = 0.012, at = (p, q) => plain(clamp(p, 0, 2), q), n = new Vector3().crossVectors(at(e, a + h).sub(at(e, a - h)), at(e + h, a).sub(at(e - h, a))); return n.lengthSq() > 1e-12 ? n.normalize() : n.copy(UP); };
  /** a point of the skin with its pits and knobs, the way out there, and how deep it lies in a pit */
  const skin = (e, a, coarse = 0) => { const [h, dark] = relief(e, a, coarse), n = out(e, a); return { p: plain(e, a).addScaledVector(n, h), n, dark }; };
  /** how far out a place lies that is so many millimetres from the middle; and where a place of that plane lies */
  const outAt = (l) => { let lo = 0, hi = 2; for (let i = 0; i < 18; i++) { const e = (lo + hi) / 2; if (along(e) < l) lo = e; else hi = e; } return lo; }, place = (x, y) => { const a = Math.atan2(y, x); return [outAt((Math.hypot(x, y) * R0) / reach(a)), a]; };
  const round = Array.from({ length: 24 }, (_, i) => reach((i / 24) * TAU));
  return { k, b, own, key, age, old, fine, skin, along, outAt, pits, place, cleft, R: R0, broad, juice, spine: spine * fine, wide: Math.max(...round), high: H, end: new Vector3(0, H, 0), depth: H };
}

/** How wide it is for its neighbours, as mushrooms.js asks it of every form: { wide, high, end, depth, broad } (mm). */
export const planX = (k, b) => { const { wide, high, end, depth, broad } = planTooth(k, b); return { wide, high, end, depth, broad }; };

/** A skin over rings with unlike numbers of points, each point { p, n: roughly the way out, uv: [piece, u, v], shade }. closed: a ring goes round (one of a single point is a pole); else its last point lies on its first. */
function weave(rings, closed = true) {
  const tris = [], sum = rings.map((r) => r.map(() => new Vector3())), a = new Vector3(), b = new Vector3(), n = new Vector3();
  for (let i = 1; i < rings.length; i++) { const A = rings[i - 1].length, B = rings[i].length, na = closed ? A : A - 1, nb = closed ? B : B - 1; let x = 0, y = 0; while ((A > 1 && x < na) || (B > 1 && y < nb)) { if (B === 1 || y >= nb || (A > 1 && x < na && (x + 1) / na <= (y + 1) / nb + 1e-9)) { tris.push([i - 1, x % A, i - 1, (x + 1) % A, i, y % B]); x++; } else { tris.push([i - 1, x % A, i, (y + 1) % B, i, y % B]); y++; } } }
  for (const [i, j, k, l, m, o] of tris) { const p = rings[i][j], q = rings[k][l], s = rings[m][o]; n.crossVectors(a.subVectors(q.p, p.p), b.subVectors(s.p, p.p)); if (n.dot(p.n) + n.dot(q.n) + n.dot(s.n) < 0) n.negate(); sum[i][j].add(n); sum[k][l].add(n); sum[m][o].add(n); }
  if (!closed) for (const s of sum) { s[0].add(s.at(-1)); s.at(-1).copy(s[0]); } return { rings, tris, sum };
}
function lay(S, { rings, tris, sum }) { const ids = rings.map((r, i) => r.map((q, j) => corner(S, q.p, sum[i][j].lengthSq() > 1e-12 ? sum[i][j] : q.n, ...q.uv, q.shade))); for (const [i, j, k, l, m, o] of tris) S.tri(ids[i][j], ids[k][l], ids[m][o]); }

/** One body at one of its rungs. */
export function drawTooth(k, body, map, rung) {
  const S = new Shape(map), m = planTooth(k, body), { b, own, age, old } = m, Q = map.pieces, large = clamp((m.wide / 30) ** 0.35, 0.7, 1.15), spin = own[32] * TAU, rim = lerp(1.13, 1.05, old), last = m.along(rim);
  // the pictures of its top are laid out by age (species.ages); no two bodies change theirs at the same moment
  const worn = clamp(age + lerp(-0.055, 0.055, own[31])), ages = b.ages ?? [[1, 'all']], tops = Q.top[(ages.find(([t]) => worn <= t) ?? ages.at(-1))[1]], top = tops[Math.floor(own[35] * tops.length)], n = Math.max(rung === 2 ? 2 : 4, Math.round([17, 8, 3][rung] * large)), sides = 6 * n, disc = (l, a) => [0.5 + 0.488 * l * Math.cos(a + spin), 0.5 + 0.488 * l * Math.sin(a + spin)];
  const rings = Array.from({ length: n + 1 }, (_, i) => { const e = m.outAt((last * i) / n), many = Math.max(1, 6 * i); return Array.from({ length: many }, (_, j) => { const a = (j / many) * TAU, s = m.skin(e, a, rung); return { p: s.p, n: s.n, uv: [top, ...disc(Math.min(1, ((i / n) * last) / m.along(lerp(rim, 1.015, smooth(0.86, 0.92, worn)))), a)], shade: lerp(1, 0.62, s.dark * (rung ? 0.6 : 1)) }; }); });
  // on over the margin, down to the spines and the foot; the picture of them goes round there and back again
  const under = Q.under[old > 0.72 && Q.under.old ? 'old' : 'all'][0], from = last, len = (m.along(2) - from) * m.fine, scale = Math.max(len, under.mm[1] * lerp(0.62, 0.8, own[33])), U = [[0.07, 0.2, 0.38, 0.6, 0.85], [0.35, 0.8], [0.8]][rung].map((u) => lerp(rim, 2, u)), turns = Math.max(2, 2 * Math.round((Math.PI * lerp(m.R, m.broad, 0.45)) / under.mm[0])), round = turns * Math.max(1, Math.round((rung ? sides : sides / 2) / turns));
  const lower = [rim, ...U, 2].map((e, i) => { const many = i ? round : sides; return Array.from({ length: many + 1 }, (_, j) => { const a = (j / many) * TAU, s = m.skin(e, a, rung); return { p: s.p, n: s.n, uv: [under, there((j / many) * turns), 0.93 - 0.92 * clamp(((m.along(e) - from) * m.fine) / scale)], shade: lerp(0.8, 0.38, smooth(rim, 1.85, e)) }; }); });
  const above = weave(rings), below = weave(lower, false); for (let j = 0; j <= sides; j++) below.sum[0][j].add(above.sum[n][j % sides]); for (let j = 0; j < sides; j++) above.sum[n][j].copy(below.sum[0][j]); lay(S, above); lay(S, below); const flesh = S.idx.length; // (one skin in two pictures)
  if (rung < 2) spines(S, m, Q, rung); const drops = juice(S, m, Q, rung); if (!rung) gleam(S, flesh, drops); if (rung < 2) grownIn(S, m, Q, rung); return { S, m };
}

/** Those of its spines that stand out as bodies; the others lie between them in the picture. */
function spines(S, m, Q, rung) {
  const many = Math.round(m.b.spines * (m.R / 30) ** 1.5 * [1, 0.16][rung] * smooth(0.12, 0.45, m.age)), r = new Rng(`spines:${m.k.seed}`), set = Q.spine.all;
  for (let i = 0; i < many; i++) {
    const [ju, ja, jl, jt, jx, jz, jp, js] = Array.from({ length: 8 }, () => r.next()), u = 0.05 + 0.82 * ((i + ju) / many) ** 1.1, s = m.skin(1 + u, i * GOLDEN + ja * 0.3), foot = s.p.clone().addScaledVector(s.n, -0.25); if (foot.y < 1.2) continue;
    const long = 0.4 + m.spine * [1, 1.4][rung] * smooth(0, 0.3, u) * lerp(1, 0.55, smooth(0.6, 0.95, u)) * lerp(0.7, 1.15, jl), thick = [0.34, 0.7][rung] * m.fine * lerp(0.8, 1.15, jt), d = DOWN.clone().addScaledVector(s.n, 0.24).add(new Vector3(jx - 0.5, 0, jz - 0.5).multiplyScalar(0.16)).normalize(), x = new Vector3().crossVectors(d, s.n).normalize(), y = new Vector3().crossVectors(x, d), q = set[Math.floor(jp * set.length)];
    const ring = [0, 1, 2].map((j) => { const g = (js + j / 3) * TAU, o = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); return corner(S, foot.clone().addScaledVector(o, thick), o, q, 0.2 + 0.3 * j, 0.04, lerp(0.5, 0.25, m.old)); }), tip = corner(S, foot.clone().addScaledVector(d, long), d.clone().addScaledVector(s.n, 0.9), q, 0.5, 0.9, lerp(0.8, 0.42, m.old)); for (let j = 0; j < 3; j++) S.tri(ring[j], ring[(j + 1) % 3], tip);
  }
}

/** The juice that stands in its pits. */
function juice(S, m, Q, rung) {
  const { b, key, fine } = m, d = b.drops, wet = m.juice * (d?.share ?? 0) * (b.dials?.drops ?? 1); if (wet <= 0 || !Q.drop) return []; const all = [], edge = 1.18, far = Math.ceil((m.along(edge) * m.wide) / m.R / b.pits) + 1, size = b.dials?.dropSize ?? 1;
  const set = (x, y, rad, lift, id, big) => { const [e, a] = m.place(x, y); if (e > edge) return; const s = m.skin(e, a, rung); all.push({ p: s.p.addScaledVector(s.n, rad * lift), r: rad, n: s.n, lift, id }); };
  for (let j = -far; j <= far; j++) for (let i = -far; i <= far; i++) {
    const q = m.pits.at(i, j), u = (n) => hash(key, i, j, n), [e] = m.place(q.x, q.y); if (e > edge) continue; const many = wet * lerp(0.6, 1.2, smooth(0.3, 1, e));
    if (u(11) < many * (q.deep ? 1 : 0.35)) { const big = u(12) ** 1.7; set(q.x, q.y, lerp(d.size[0], d.size[1], big) * size * lerp(0.62, 1, smooth(6, 20, m.R)) * lerp(0.55, 1, smooth(0, 0.5, m.juice)) * fine, lerp(0.62, 0.28, big), u(13), big); }
    for (let t = 0; t < 2; t++) if (u(20 + t) < 0.22 * wet) { const g = u(22 + t) * TAU, w = b.pits * lerp(0.42, 0.75, u(24 + t)); set(q.x + Math.cos(g) * w, q.y + Math.sin(g) * w, lerp(0.35, 1.05, u(26 + t) ** 1.6) * fine * Math.sqrt(size), 0.6, u(28 + t), 0); } // (small ones beside it)
  }
  // where two touch they are one; what lies within a larger one is gone
  all.sort((x, y) => y.r - x.r); const done = [];
  for (const o of all) { const at = done.find((q) => q.some((w) => w.p.distanceTo(o.p) < (w.r + o.r) * 0.93)); if (!at) done.push([o]); else if (at.length < 2 && o.r > at[0].r * 0.4 && at[0].p.distanceTo(o.p) > at[0].r * 0.8) at.push(o); }
  for (const o of done) if (o[0].r >= [0, 0.8, 1.5][rung]) drop(S, o, Q.drop, rung); return done.flat();
}

/** Each triangle of the flesh near a drop learns where that drop stands, in radii of it: so the light that has gone through it falls red on the flesh, pixel by pixel (leaf-light.js underDrops). until: where the flesh ends among the triangles */
function gleam(S, until, drops) {
  const balls = drops.filter((o) => o.r > 0.85), at = (i, v) => v.set(S.pos[i * 3], S.pos[i * 3 + 1], S.pos[i * 3 + 2]).multiplyScalar(1000), tri = new Triangle(), near = new Vector3(), mid = new Vector3(), of = [];
  for (let t = 0; t < until; t += 3) { // (which: between two the one whose red shows more; beyond the wet ring of both the larger one, its light falls farther)
    at(S.idx[t], tri.a); at(S.idx[t + 1], tri.b); at(S.idx[t + 2], tri.c); mid.copy(tri.a).add(tri.b).add(tri.c).divideScalar(3); const size = Math.max(mid.distanceTo(tri.a), mid.distanceTo(tri.b), mid.distanceTo(tri.c)); let which = -1, best = Infinity;
    for (let i = 0; i < balls.length; i++) { const o = balls[i]; if (mid.distanceToSquared(o.p) > (2.6 * o.r + size) ** 2) continue; const d = tri.closestPointToPoint(o.p, near).distanceTo(o.p) / o.r, score = d < 1.7 ? o.r * (d - 1.7) : d / o.r; if (d < 2.6 && score < best) { best = score; which = i; } } of.push(which);
  }
  // where the triangles of two drops meet, both take the distance to the nearer one: the red of the one runs on into the other's, without an edge
  const place = (i) => `${Math.round(S.pos[i * 3] * 1e6)},${Math.round(S.pos[i * 3 + 1] * 1e6)},${Math.round(S.pos[i * 3 + 2] * 1e6)}`, least = new Map(), each = (then) => of.forEach((which, t) => { if (which >= 0) for (let e = t * 3; e < t * 3 + 3; e++) then(which, e, S.idx[e]); });
  each((which, e, i) => { const k = place(i), d = at(i, near).distanceTo(balls[which].p) / balls[which].r; if (!(least.get(k) <= d)) least.set(k, d); });
  const away = [], twins = new Map(); // (its own corners, for the next triangle may lie by another drop)
  each((which, e, i) => {
    const name = i * 1024 + which; let twin = twins.get(name);
    if (twin === undefined) { const { p, r } = balls[which]; twins.set(name, (twin = S.n++)); for (const [all, n] of [[S.pos, 3], [S.nrm, 3], [S.uv, 2], [S.shade, 1]]) for (let q = 0; q < n; q++) all.push(all[i * n + q]); at(i, near).sub(p).divideScalar(r); away[twin] = near.multiplyScalar(Math.min(1, least.get(place(i)) / Math.max(near.length(), 1e-6))).toArray(); }
    S.idx[e] = twin;
  });
  S.more.aDrop = [3, () => { const all = new Float32Array(S.n * 3); away.forEach((v, i) => all.set(v, i * 3)); return all; }]; // (what is drawn after it lies by none)
}

/** A drop: a round body in its pit, or two run together. Black where it is thick, ruby where it is thin; on a slope it sags and draws a tail behind it. */
function drop(S, balls, set, rung) {
  const { n, r: R, id, lift } = balls[0], big = R > 1.35, q = (big ? set.large : set.small)[0], dark = big ? lerp(0.47, 0.66, smooth(1.3, 3.4, R)) : 0.95, bright = big ? 0.375 : 0.57, c = balls.reduce((m, o) => m.addScaledVector(o.p, 1 / balls.length), new Vector3()), low = 1 / (1 + R * 0.06);
  const axis = n.clone().multiplyScalar(0.8).addScaledVector(UP, 0.35).normalize(), x = new Vector3().crossVectors(axis, Math.abs(axis.x) < 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1)).normalize(), y = new Vector3().crossVectors(x, axis), hill = UP.clone().addScaledVector(n, -UP.dot(n)), steep = hill.length(); if (steep > 1e-3) hill.divideScalar(steep);
  const far = (d) => { let s = 0; for (const o of balls) { const v = o.p.clone().sub(c), g = d.dot(v), w = o.r * o.r - v.lengthSq() + g * g; if (w > 0) s = Math.max(s, g + Math.sqrt(w)); } const up = d.dot(n), tail = Math.max(0, d.dot(hill)); return s * lerp(1, low, up * up) * (1 + 0.55 * smooth(0.35, 0.95, steep) * tail ** 3 - 0.12 * steep * tail); };
  // rows from its top to where it meets the flesh, and a little on into it: few points round its top, the most where it is widest, for there one sees its outline; two run together have theirs closer at the two ends
  const meets = Math.acos(-clamp(lift, 0, 0.8)), [rows, round] = rung === 2 ? [[0, 0.95], [1, 4]] : rung ? [[0, 0.55, 1.05], [1, 5, 5]] : R > 1.9 ? [[0, 0.24, 0.47, 0.69, 0.87, 1.12], [1, 6, 11, 16, 18, 11]] : big ? [[0, 0.32, 0.62, 0.87, 1.12], [1, 6, 11, 14, 10]] : R > 0.6 ? [[0, 0.42, 0.8, 1.1], [1, 6, 11, 9]] : [[0, 0.62, 1.05], [1, 6, 6]];
  const two = balls.length > 1; if (two) { x.subVectors(balls[1].p, balls[0].p).addScaledVector(axis, -x.dot(axis)).normalize(); y.crossVectors(x, axis); } const thin = two ? Math.sqrt(far(y) / far(x)) : 1;
  lay(S, weave(rows.map((t, i) => { const many = i && two && !rung ? Math.round(round[i] * 1.25) : round[i]; return Array.from({ length: many }, (_, j) => { const f = t * meets, u = (j / many) * TAU, g = two ? Math.atan2(thin * Math.sin(u), Math.cos(u)) : u, w = axis.clone().multiplyScalar(Math.cos(f)).addScaledVector(x, Math.sin(f) * Math.cos(g)).addScaledVector(y, Math.sin(f) * Math.sin(g)); return { p: c.clone().addScaledVector(w, far(w)), n: w, uv: [q, 0.1 + 0.8 * there((2 * j) / many + id), lerp(dark, bright, smooth(0.3, 1.02, t))], shade: 1 }; }); })));
}

/** A needle, thin and flat, bowed a little, from a to b. */
function needle(S, a, b, bow, q, thick, sides, parts, shade) {
  const d = b.clone().sub(a).normalize(), x = new Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(), y = new Vector3().crossVectors(x, d);
  lay(S, weave(Array.from({ length: parts + 1 }, (_, i) => { const t = i / parts, c = a.clone().lerp(b, t).addScaledVector(bow, Math.sin(Math.PI * t)), w = thick * (i === parts ? 0.25 : i ? 1 : 0.7); return Array.from({ length: sides }, (_, j) => { const g = ((j + 0.5) / sides) * TAU, n = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, 0.62 * Math.sin(g)); return { p: c.clone().addScaledVector(n, w), n, uv: [q, there((2 * j) / sides), 0.02 + 0.96 * t], shade }; }); })));
}

/** What lay in its way and is stuck in it now; and needles on the ground about its foot. */
function grownIn(S, m, Q, rung) {
  if (!Q.needle) return; const { b, k, own } = m, much = b.dials?.needles ?? 1, r = new Rng(`needles:${k.seed}`), set = Q.needle.all, draw = (n) => Array.from({ length: n }, () => r.next()), many = Math.round(b.needles * much * lerp(0.4, 1.6, own[34]) * smooth(0.1, 0.4, m.age)), bend = ([x, y, z], l) => new Vector3(x - 0.5, (y - 0.3) * 0.6, z - 0.5).multiplyScalar(l * 0.12);
  for (let i = 0; i < many; i++) {
    const [ja, je, jt, jl, jd, jw, jq, ...jb] = draw(10); if (rung && jl < 0.4) continue; const s = m.skin(lerp(0.3, 1.02, je ** 0.6), m.cleft && !i ? m.cleft.a : ja * TAU), long = lerp(12, 24, jl), across = new Vector3(Math.cos(jt * TAU), 0, Math.sin(jt * TAU)), d = across.addScaledVector(s.n, -across.dot(s.n)).normalize().addScaledVector(s.n, lerp(0.05, 0.75, jd ** 1.5)).normalize(), inside = lerp(0.12, 0.45, jw), at = (l) => s.p.clone().addScaledVector(d, l).addScaledVector(s.n, 0.35);
    needle(S, at(-long * inside), at(long * (1 - inside)), bend(jb, long), set[Math.floor(jq * set.length)], lerp(0.42, 0.6, jw), rung ? 3 : 4, rung ? 1 : 4, 0.95);
  }
  const strewn = Math.round(b.litter * much * (rung ? 0.4 : 1));
  for (let i = 0; i < strewn; i++) { const [ja, jr, jt, jl, jh, jq, ...jb] = draw(9), a = ja * TAU, l = m.broad + 3 + (m.wide * 1.15 + 8 - m.broad) * jr, long = lerp(10, 20, jl), c = new Vector3(Math.cos(a) * l, 0.7 + jh * 1.6, Math.sin(a) * l), d = new Vector3(Math.cos(jt * TAU), (jh - 0.5) * 0.12, Math.sin(jt * TAU)).multiplyScalar(long / 2), bow = bend(jb, long); bow.y = Math.abs(bow.y) * 0.5; needle(S, c.clone().sub(d), c.clone().add(d), bow, set[Math.floor(jq * set.length)], lerp(0.42, 0.6, jh), 3, rung ? 1 : 3, 0.7); }
}
