// What hangs under a cap, near by and in the round: gills, and the blunt forking ridges of a chanterelle.
//
// Gills are thin walls that hang from the flesh of the cap, from the stalk out to the margin; the spores ripen on their two faces and colour them. Between those that reach the stalk others begin
// on the way out, so that they stand about as close at the margin as in the middle. Every gill has its two faces here, from its edge up to where it meets the flesh: a thin wall (wall), or, where they are
// crowded and shallow, a fold of one sheet. It wears the skin of a single gill cut from a close photograph (u: 0 its edge, 1 the flesh; v: 0 the stalk, 1 the margin), or its place in a photograph of a whole underside. None stands
// quite like the next: they are spaced unevenly, sway on their way out, and differ in height.
//
// Where they RUN DOWN the stalk (run > 0) the underside is no roof on a post but one surface from the margin down the stalk, like a trumpet; its ridges part in two on their way up (fork), and
// at their lower end they sink into the stalk, so that nobody can say where the one ends and the other begins.
//
// Only the near rung has them; from a few steps away an underside is one picture on one smooth surface.

import { Vector3 } from 'three/webgpu';
import { Rng } from './rng.js';
import { lerp, clamp, smooth, corner, sheet } from './mushrooms.js';

const TAU = Math.PI * 2;

export const FOLDS = {
  n: 44,                  // how many reach the stalk, on a cap whose skin is `at` mm long from the middle to the margin (on smaller ones fewer)
  at: 40,
  short: [0.3, 0.75],     // between two of them another begins somewhere here on the way out (0 the stalk .. 1 the margin); null: none
  fork: false,            // ...not between them, but by the parting of one of them
  flesh: 0.22,            // how far down between them the flesh comes (share of their height)
  sway: 0.3,              // how far they stray sideways (share of the room between two)
  uneven: 0.35,           // how unevenly they are spaced
  least: 0,               // a cap whose skin is shorter than this (mm) has the picture only
  gap: 0.62,              // how much of the light at their edges is left between them (crowded shallow ones: more)
  blunt: 0,               // 0: sharp edges; 1: low ridges with round backs
  wall: 0,                // how thick a gill is at its foot, to either side (share of the room between two): thin walls, and the flesh between them one sheet; 0: folds, whose faces meet in the middle of a gap
  rows: null,             // where on its way out a gill has its corners (0 the stalk .. 1 the margin); null: the usual five or six
  to: 0.985,              // how far out they go; from there on it is flesh, over the margin to the skin of the cap
  run: 0,                 // how far down the stalk they run (share of its height)
  high: 2,                // ...and how high these ridges are (mm)
};

/** The underside of a mushroom (planCap's m): at(w, a, up): a point of it, from where it meets the stalk (w 0) out to the margin (1), round it (a), between the flesh (up 0) and the edges of what hangs there (1); far(w): how far out in a picture of it. */
export function underside(m, f) {
  const b = { ...FOLDS, ...f }, near = clamp((m.thin * 0.8) / m.g.arc, 0.02, 0.5), rim = m.thick(1); // (free gills are nothing at the stalk, and the flesh comes down to it there; those that are grown to it close up there, so that nobody looks over its end into the cap)
  if (!b.run) { const roof = (s) => { const t = m.thick(s); return rim + (t - rim) * (b.wall && free ? lerp(Math.max(b.flesh, 0.84), b.flesh, smooth(near, near + 0.2, s)) : b.flesh); }, on = (w) => lerp(near, b.to, w), first = m.line(1)[0], free = m.b.gills < 0.6; return { b, near, at: (w, a, up) => { const s = on(w), h = (free ? up * lerp(0.04, 1, smooth(0, 0.16, w)) : lerp(0.92, up, smooth(0, 0.16, w))) * lerp(1, 0.1, smooth(b.wall ? 0.87 : 0.82, 1, w)); return m.cap(s, a, lerp(roof(s), m.thick(s), h)); }, far: (w) => clamp(m.line(on(w))[0] / Math.max(first, 1)), out: () => m.axis.clone().negate() }; }
  // one curve down every side: along the stalk, out over the bend, along the cap to its margin (Catmull and Rom), with the ridges on it
  const lines = new Map(), t0 = 1 - b.run, side = (t, a) => { const p = m.stem(t), d = m.stem(Math.min(1, t + 0.02)).sub(m.stem(Math.max(0, t - 0.02))).normalize(), u = m.x.clone().multiplyScalar(Math.cos(a)).addScaledVector(m.y, Math.sin(a)); u.addScaledVector(d, -u.dot(d)).normalize(); return p.addScaledVector(u, m.girth(t) * (t <= t0 ? 0.86 : 1)); };
  const line = (a) => { const key = Math.round(a * 1e4); let P = lines.get(key); if (!P) { P = [side(t0, a), side(lerp(t0, 1, 0.45), a), ...[0.42, 0.72, 0.9, b.to].map((s) => m.cap(s, a, m.thick(s)))]; lines.set(key, P); } return P; };
  const along = (w, a) => { const P = line(a), n = P.length - 1, x = clamp(w) * n, i = Math.min(n - 1, Math.floor(x)), g = x - i, p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n, i + 2)], g2 = g * g, g3 = g2 * g; return new Vector3().addScaledVector(p0, (-g3 + 2 * g2 - g) / 2).addScaledVector(p1, (3 * g3 - 5 * g2 + 2) / 2).addScaledVector(p2, (-3 * g3 + 4 * g2 + g) / 2).addScaledVector(p3, (g3 - g2) / 2); };
  const out = (w, a) => { const e = 0.03; return along(Math.min(1, w + e), a).sub(along(Math.max(0, w - e), a)).cross(along(w, a + 0.05).sub(along(w, a - 0.05))).normalize(); };
  const high = (w) => b.high * m.k.size * smooth(0.04, 0.42, w) * lerp(1, 0.45, smooth(0.8, 1, w)) * lerp(0.5, 1, m.open);
  return { b, near: 0, at: (w, a, up) => along(w, a).addScaledVector(out(w, a), high(w) * up), far: (w) => lerp(0.16, 1, w ** 0.9), out, run: true };
}

/** The gills or ridges of one mushroom. skins: { strips } the skins of single ones, or { disc } a picture of the whole underside, turned by spin; light: at their edges, and between them. */
export function drawGills(S, u, m, skins, [light, dark], seed, spin = 0) {
  const { b } = u, r = new Rng(`gills:${seed}`), n = Math.max(b.run ? 10 : 14, Math.round(b.n * clamp(Math.sqrt(m.g.arc / b.at), 0.45, 1.25))), W = b.rows ?? (b.run ? [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.84, 1] : b.short ? [0, 0.2, 0.44, 0.68, 0.88, 1] : [0, 0.14, 0.5, 0.84, 1]), last = W.length - 1;
  const own = Array.from({ length: n }, () => ({ a: (r.next() - 0.5) * b.uneven, p: r.next() * TAU, q: r.next(), s: r.next(), h: lerp(0.88, 1, r.next()), k: r.next() })), step = TAU / n, of = (i) => own[((i % n) + n) % n];
  const first = own.map((g) => (b.short ? clamp(W.findIndex((w) => w >= lerp(b.short[0], b.short[1], g.s)), 1, last - 1) : last)), angle = (i, w) => { const g = of(i); return (i + g.a + b.sway * Math.sin(5.5 * w + g.p) * smooth(0, 0.4, w) * 0.6) * step; };
  // a line from the stalk out: the edge of a gill, the floor of a gap, or the edge of one that begins on the way
  const line = (i, kind) => W.map((w, j) => {
    const a = angle(i, w); if (!kind) return [a, u.at(w, a, of(i).h)]; const c = angle(i + 1, w), at = first[i], open = j > at ? 1 : 0, mid = lerp(a, c, 0.5); if (kind === 'gap') return [mid, u.at(w, mid, 0)];
    const grown = smooth(W[at], Math.min(1, W[at] + 0.36), w);
    if (b.fork) { const e = kind === 'short' ? lerp(0, 0.5, grown) : kind === 'left' ? lerp(0, 0.25, grown) : lerp(0.5, 0.75, grown), g = lerp(a, c, e); return [g, u.at(w, g, kind === 'short' ? of(i).h * 0.96 : kind === 'left' ? of(i).h * (1 - grown) : 0)]; }
    const e = kind === 'short' ? 0.5 + (own[i].q - 0.5) * 0.3 * open : open ? (kind === 'left' ? 0.25 : 0.75) : 0.5, g = lerp(a, c, e); return [g, u.at(w, g, kind === 'short' ? 0.92 * open * grown : 0)];
  });
  const x = new Vector3(), y = new Vector3(), nrm = new Vector3(), way = new Vector3();
  /** three corners that face as the wall does (n), not as their normals do, which are bent: else one half of a wall would count as seen from behind, and be dark */
  const tri = (a, b, c, n) => { const p = (i, k) => S.pos[i * 3 + k], v = [0, 1, 2].map((k) => p(b, k) - p(a, k)), w = [0, 1, 2].map((k) => p(c, k) - p(a, k)); if ((v[1] * w[2] - v[2] * w[1]) * n.x + (v[2] * w[0] - v[0] * w[2]) * n.y + (v[0] * w[1] - v[1] * w[0]) * n.z > 0) S.idx.push(a, b, c); else S.idx.push(a, c, b); };
  /** one face of a gill: from its edge (P) to the gap beside it (Q), between two of the rows */
  const face = (P, Q, from, to, k) => {
    const q = skins.strips?.[Math.floor(k * skins.strips.length)] ?? skins.disc; let before = null; for (let j = from; j <= to; j++) {
      const o = Math.min(to, j + 1), i = Math.max(from, j - 1), [pa, p] = P[j], [qa, g] = Q[j]; x.subVectors(P[o][1], P[i][1]); y.subVectors(g, p); if (y.lengthSq() < 1e-6) y.subVectors(Q[o][1], P[o][1]); nrm.crossVectors(x, y).normalize(); way.copy(u.out(W[j], pa)); if (nrm.dot(way) < 0) nrm.negate(); const down = u.run ? 0 : 4 * smooth(0.6, 0.9, W[j]), flat = nrm.clone().addScaledVector(way, lerp(0.35, 0.8, b.blunt) + down), top = nrm.clone().addScaledVector(way, lerp(0.35, 2.4, b.blunt) + down); // (towards the margin they look down: the cap is thinner there than a shadow is exact, and what looked sideways would catch the sun through it)
      const put = (c, a, nn, e, l) => { if (skins.strips) return corner(S, c, nn, q, e, clamp(W[j], 0.05, 0.95), l); const d = 0.496 * u.far(W[j]); return corner(S, c, nn, q, 0.5 + d * Math.cos(a + spin), 0.5 + d * Math.sin(a + spin), l); }, fade = u.run ? 0 : smooth(0.85, 1, W[j]), low = u.run ? smooth(0.42, 0.06, W[j]) : fade;
      const ids = [put(p, pa, top, 0.02, lerp(light, 0.95, 0.5 * fade)), put(g, qa, flat, 0.98, lerp(dark, light, low))];
      if (before) { const n = nrm.clone().add(before[2]); tri(before[0], before[1], ids[0], n); if (p.distanceToSquared(g) > 1e-6) tri(before[1], ids[1], ids[0], n); } ids.push(nrm.clone()); before = ids;
    }
  };
  if (b.wall && !u.run) {
    const q = skins.strips?.[0] ?? skins.disc, feet = (L, side) => L.map(([a], j) => { const g = a + side * b.wall * step; return [g, u.at(W[j], g, -0.1)]; }), walls = (L, from, k) => { for (const side of [-1, 1]) face(L, feet(L, side), from, last, k); }; // (their feet stand a little in the flesh)
    sheet(S, W.map((w) => Array.from({ length: n + 1 }, (_, j) => u.at(w, angle(j, w), 0))), q, (i, j) => { if (skins.strips) return [j % 2 ? 0.97 : 0.86, clamp(W[i], 0.05, 0.95)]; const d = 0.496 * u.far(W[i]), a = angle(j, W[i]) + spin; return [0.5 + d * Math.cos(a), 0.5 + d * Math.sin(a)]; }, (i) => lerp(dark * 0.9, light, smooth(0.85, 1, W[i])), 1);
    for (let i = 0; i < n; i++) { walls(line(i), 0, own[i].k); if (first[i] < last) walls(line(i, 'short'), first[i], of(i + 1).k); }
    return;
  }
  for (let i = 0; i < n; i++) {
    const a = line(i), c = line(i + 1), gap = line(i, 'gap'), at = first[i], k = own[i].k, e = of(i + 1).k; face(a, gap, 0, at, k); face(c, gap, 0, at, e); if (at >= last) continue;
    const left = line(i, 'left'), right = line(i, 'right'), mid = line(i, 'short'); face(a, left, at, last, k); face(mid, left, at, last, e); face(mid, right, at, last, k); face(c, right, at, last, e);
  }
}

/** The same underside as one smooth surface under a picture of it, for the farther rungs. */
export function drawUnderside(S, u, disc, sides, rows, shade, spin) {
  sheet(S, rows.map((w) => Array.from({ length: sides + 1 }, (_, j) => u.at(w, (j / sides) * TAU, 0.6))), disc, (i, j) => { const d = 0.496 * u.far(rows[i]), a = (j / sides) * TAU + spin; return [0.5 + d * Math.cos(a), 0.5 + d * Math.sin(a)]; }, (i) => shade(rows[i]), 1);
}
