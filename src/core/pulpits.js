// The pulpit of a jack-in-the-pulpit, one on the end of its own stalk: a leaf rolled up to a tube, whose back grows on into a hood that bends forward over the opening and ends in a drawn-out point; its rim rolls
// outward in front; outside green with paler stripes, inside striped white and brown purple; and in it upright the club, "jack". In September in its place a club of red berries.
//
// The skins are strips cut from photographs (scripts/texture/flower_pieces.py: part `tube`, `throat`, the foot of the hood into which the tube's stripes run on, `hood`, `inner`, `club`, `berry`); the shape is drawn here, in millimetres, each a little otherwise: how tall, how wide, how
// far the hood comes down, how it is turned. A pulpit is two sheets, its outer side and its inner side a hair within, for the two are nothing alike. Each rung draws the same surface with fewer rows.

import { Vector3, Matrix4 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { facet } from './flower-cards.js';
import { herbNodes, onStem } from './herb-leaves.js';
import { Rng } from './rng.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, GOLDEN = Math.PI * (3 - Math.sqrt(5)), UP = new Vector3(0, 1, 0), HAIR = 0.35; // (mm between its two sides)
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const along = (rows, t) => { let i = 1; while (i < rows.length - 1 && rows[i][0] < t) i++; const [a, b] = [rows[i - 1], rows[i]], f = clamp((t - a[0]) / (b[0] - a[0])); return a.slice(1).map((v, k) => lerp(v, b[k + 1], f)); };
/** a smooth curve through rows of [t, ...values] */
const curved = (rows, t) => { let i = 1; while (i < rows.length - 1 && rows[i][0] < t) i++; const p = [rows[Math.max(0, i - 2)], rows[i - 1], rows[i], rows[Math.min(rows.length - 1, i + 1)]], f = clamp((t - p[1][0]) / (p[2][0] - p[1][0])); return p[1].slice(1).map((_, k) => { const [a, b, c, d] = p.map((r) => r[k + 1]); return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - 3 * c + d - a) * f ** 3); }); };

const TUBE = [[0, 0, 2.7], [0.05, 1.6, 5.4], [0.16, 7, 7.3], [0.45, 22, 8.0], [0.8, 41, 9.7], [1, 52, 11.2]];            // [share, height, radius]
const RIM = [[0, 0, 0], [0.34, 2.6, 2.4], [0.68, 6.2, 1.6], [1, 8.4, -2.2]];                                              // how the front of the rim rolls over: [share, out, up]
const HOOD = [[0, -11.3, 49, 19.4, 1.7], [0.14, -14, 62.5, 21.5, 1.4], [0.28, -11.5, 73, 24.5, 1.08], [0.42, -2, 80.5, 26, 0.86], [0.56, 11, 82, 25, 0.76], [0.7, 24, 77, 20.5, 0.66], [0.82, 34.5, 67, 12.5, 0.5], [0.92, 41, 55.5, 4.2, 0.4], [1, 44, 42, 0.5, 0.3]], NECK = 0.26; // up to NECK the stripes of the tube run on into it. [share, forward, up, half its width along the arc, half the angle it bends through]

/** What stands at the ends of a herb's stems: which of them bear a pulpit (bloomShare), and in September which of those have set fruit (cfg.berries: the share). Stems that bear nothing are not there at all: a plant that does not flower is a leaf. */
export function planPulpits(terminals, stems, cfg, rng, spec) {
  const plan = new Map(), map = { pieces: spec.pieces }, share = cfg.bloomOff ? 0 : cfg.bloomShare ?? 0.7;
  for (const bed of herbNodes(terminals, stems, cfg.herb)) {
    const r = new Rng(`pulpit:${bed.key}`), a = Array.from({ length: 12 }, () => r.next()), berries = cfg.berries != null, there = a[0] < share && (!berries || a[1] < cfg.berries); bed.stem.unseen = !there; bed.stem.bears = null; if (!there) continue;
    const end = onStem(bed.stem, 1), k = { y: end.y, az: a[2] * TAU, size: (cfg.headSize ?? 1) * lerp(0.82, 1.14, a[3]), tall: lerp(0.9, 1.12, a[4]), low: lerp(-7, 11, a[5]), turn: lerp(-14, 14, a[6]), wide: lerp(0.9, 1.1, a[7]), slim: lerp(0.74, 1.04, r.next()), dark: a[8] < (cfg.striped ?? 0.35), thick: end.r, berries, many: Math.round(lerp(26, 48, a[9])), seed: a[10] };
    const lods = [0, 1, 2].map((rung) => (berries ? fruit : pulpit)(k, map, rung)); let height = 0, radius = 0; for (const P = lods[0].attributes.position, n = P.count, i = { v: 0 }; i.v < n; i.v++) { height = Math.max(height, P.getY(i.v)); radius = Math.max(radius, Math.hypot(P.getX(i.v), P.getZ(i.v))); }
    bed.stem.bears = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => { const foot = end.p.clone().addScaledVector(end.x, x * radius * 0.35).addScaledVector(end.z, z * radius * 0.35); return [foot, foot.clone().addScaledVector(end.y, height)]; }); // (leaves make room for it, herb-leaves.js)
    plan.set({ stem: bed.stem, i: 0 }, { name: 'head', piece: { lods, height, radius, foot: k.thick, top: [0, 0], hub: new Vector3(0, height * 0.5, 0), snow: false, count: { pulpit: berries ? 0 : 1, berries: berries ? k.many : 0 } }, matrix: new Matrix4().makeTranslation(end.p.x, end.p.y, end.p.z), wind: end.wind, centre: end.p.clone(), clear: 0, rnd: a[11], coarser: 0 });
  }
  return plan;
}

/** A sheet through a grid of points (rows of them, mm in the frame given), its normals from its own shape; `inside`: seen from its other side, a hair farther in. `uv(row, column)`; `from`, `to`: only these of its rows; `foot`: its first rows are
 * lit as the tube is that they grow out of. */
function sheet(S, q, P, place, uv, inside, shade, from = 0, to = P.length - 1, foot = false) {
  const [u0, v0, u1, v1] = q.uv, rows = P.length, n = P[0].length, a = new Vector3(), b = new Vector3(), ids = [];
  for (let i = from; i <= to; i++) {
    const row = []; for (let j = 0; j < n; j++) {
      a.subVectors(P[i][Math.min(n - 1, j + 1)], P[i][Math.max(0, j - 1)]); b.subVectors(P[Math.min(rows - 1, i + 1)][j], P[Math.max(0, i - 1)][j]); const N = new Vector3().crossVectors(b, a); if (N.lengthSq() < 1e-12) N.set(0, 1, 0); N.normalize(); if (foot && i < 3) { const o = P[0][j]; N.lerp(new Vector3(o.x, -0.13 * Math.hypot(o.x, o.z), o.z).normalize(), 1 - i / 3).normalize(); } const p = P[i][j].clone(); if (inside) { p.addScaledVector(N, -HAIR); N.negate(); }
      const [u, v] = uv(i, j), at = place(p), m = place(N, true).normalize(); S.pos.push(at.x, at.y, at.z); S.nrm.push(m.x, m.y, m.z); S.uv.push(lerp(u0, u1, 0.02 + 0.96 * u), lerp(v0, v1, 0.01 + 0.98 * v)); S.shade.push(typeof shade === 'function' ? shade(i, j) : shade); row.push(S.n++);
    }
    if (i > from) for (let j = 0; j < n - 1; j++) { const o = ids.at(-1); facet(S, o[j], o[j + 1], row[j]); facet(S, o[j + 1], row[j + 1], row[j]); } ids.push(row);
  }
}

const back = (j) => Math.abs((((j % 2) + 2) % 2) - 1), even = (n, from = 0, to = 1) => Array.from({ length: n + 1 }, (_, i) => lerp(from, to, i / n));

/** One pulpit at one of its rungs, from the end of its stalk. */
export function pulpit(k, map, rung) {
  const S = new Shape(map), P = map.pieces, m = k.size / 1000, slim = (t) => lerp(k.slim ?? 1, 1, smooth(0.1, 0.9, t)), fwd = new Vector3(Math.cos(k.az), 0, Math.sin(k.az)).addScaledVector(k.y, -(Math.cos(k.az) * k.y.x + Math.sin(k.az) * k.y.z)).normalize(), side = new Vector3().crossVectors(k.y, fwd);
  const place = (p, way) => new Vector3().addScaledVector(fwd, p.x * (way ? 1 : m)).addScaledVector(k.y, p.y * (way ? 1 : m * 1)).addScaledVector(side, p.z * (way ? 1 : m)), tube = P.tube[k.dark ? 'dark' : 'pale'][0], inner = P.inner.all[0], sides = [16, 8, 6][rung], fine = rung ? 1 : 2, tall = (y) => y * k.tall; // (`fine`: columns to a strip of the inside's stripes)
  const ring = (y, r, from = 0, to = TAU, n = sides) => even(n, from, to).map((g) => new Vector3(Math.cos(g) * r, y, Math.sin(g) * r));
  // the tube, outside; inside as far down as one can look
  const T = [[0, 0.05, 0.16, 0.45, 0.8, 1], [0, 0.12, 0.45, 1], [0, 0.14, 1]][rung]; sheet(S, tube, T.map((t) => { const [y, r] = curved(TUBE, t); return ring(tall(y), Math.max(r * slim(t), k.thick / m)); }), place, (i, j) => [back((2 * j) / sides + 0), T[i]], false, (i) => lerp(0.9, 1, T[i]));
  if (rung < 2) { const D = rung ? [0.5, 1] : [0.35, 0.7, 1]; sheet(S, inner, D.map((t) => { const [y, r] = curved(TUBE, t); return ring(tall(y), r * slim(t) - HAIR); }), place, (i, j) => [back(j / fine), 0.62 * ((i + 0.4) / D.length)], true, (i) => lerp(0.3, 0.85, i / (D.length - 1))); }
  // the rim in front rolls over; it runs on behind the margins of the hood, so that no notch shows between the two
  const [top] = curved(TUBE, 1), wide = 112 * RAD, n = [12, 6, 3][rung], W = rung === 2 ? [0, 1] : rung ? [0, 0.6, 1] : [0, 0.34, 0.68, 1], roll = W.map((w) => even(n, -wide, wide).map((g) => { const [out, up] = curved(RIM, w), full = lerp(1, 0.45, smooth(0.6, 1, Math.abs(g) / wide)); return new Vector3(Math.cos(g) * (11.2 + out * full), tall(top) + up * full + 3 * smooth(0.5, 1, Math.abs(g) / wide) * w, Math.sin(g) * (11.2 + out * full)); }));
  sheet(S, inner, roll, place, (i, j) => [back(j / fine), lerp(0.55, 0.9, W[i])], true, 0.95); if (rung < 2) sheet(S, tube, roll, place, (i, j) => [back(j * 0.5), lerp(0.86, 1, W[i])], false, 0.8);
  // the hood: up from the back of the tube, over the opening, down to its point; its lower margins roll outward like the rim
  const H = [[0, 0.065, 0.13, 0.195, NECK, 0.33, 0.4, 0.48, 0.57, 0.66, 0.75, 0.83, 0.9, 0.96, 1], [0, 0.13, NECK, 0.42, 0.6, 0.77, 0.91, 1], [0, NECK, 0.62, 1]][rung], E = [[1, 0.924, 0.693, 0.462, 0.231, 0, -0.231, -0.462, -0.693, -0.924, -1], [1, 0.462, 0, -0.462, -1], [1, 0, -1]][rung], turn = k.turn * RAD, neck = H.indexOf(NECK); // (its columns stand over the corners of the tube)
  const [[ya, ra], [yb, rb]] = [T.at(-2), 1].map((t) => { const [y, r] = curved(TUBE, t); return [tall(y), r * slim(t)]; }), onTube = (p) => { const y = Math.min(p.y, yb), g = Math.atan2(p.z, p.x), r = lerp(ra, rb, (y - ya) / (yb - ya)) + 0.05; return p.set(Math.cos(g) * r, y, Math.sin(g) * r); }, first = []; // (its foot lies on the tube; the rows above it follow, less and less)
  const hood = H.map((t, i) => {
    const [x, y0, w0, bend] = curved(HOOD, t), [x1, y1] = curved(HOOD, Math.min(1, t + 0.02)), [x2, y2] = curved(HOOD, Math.max(0, t - 0.02)), dip = k.low * smooth(0.4, 1, t), Y = tall(52) + (y0 - 52) * lerp(1, k.tall, 0.6) - dip, d = new Vector3(x1 - x2, y1 - y2 - k.low * 0.04 * (t > 0.4 ? 1 : 0), 0).normalize(), N = new Vector3(-d.y, d.x, 0), w = w0 * lerp(1, k.wide, smooth(0, 0.3, t)), R = w / bend, g = turn * smooth(0.3, 1, t);
    return E.map((e, j) => { const a = e * bend, curl = 5 * smooth(0.02, 0.24, t) * (1 - smooth(0.28, 0.76, t)) * smooth(0.45, 1, Math.abs(e)) ** 1.4, s = R * Math.sin(a) + Math.sign(e) * curl * 0.45, p = new Vector3(x, Y, 0).addScaledVector(N, -R * (1 - Math.cos(a)) + curl); const own = new Vector3(p.x * Math.cos(g) - s * Math.sin(g), p.y, p.x * Math.sin(g) + s * Math.cos(g)); if (!i) { const at = onTube(own.clone()); first.push(at.clone().sub(own)); return at; } return own.addScaledVector(first[j], 1 - smooth(0, 0.24, t)); });
  });
  sheet(S, P.throat[k.dark ? 'dark' : 'pale'][0], hood, place, (i, j) => [(E[j] + 1) / 2, H[i] / NECK], false, 1, 0, neck, true); sheet(S, P.hood.all[0], hood, place, (i, j) => [(E[j] + 1) / 2, H[i]], false, 1, neck); if (rung < 2) sheet(S, inner, hood, place, (i, j) => [back(j / fine), lerp(0.5, 1, smooth(0, 0.55, H[i]))], true, (i) => lerp(0.85, 0.7, H[i]));
  // jack
  const J = rung ? [[0, 2.4], [0.8, 3.2], [1, 0]] : [[0, 2.2], [0.55, 2.6], [0.86, 3.4], [0.97, 2.4], [1, 0]], long = rung === 2 ? 0 : 1; if (long) sheet(S, P.club.all[0], J.map(([t, r]) => ring(lerp(tall(16), tall(52) + 16, t), r, 0, TAU, rung ? 4 : 8).map((p) => { p.x += lerp(0, -1.8, t); return p; })), place, (i, j) => [back((2 * j) / (rung ? 4 : 8)), J[i][0]], false, (i) => lerp(0.35, 0.95, J[i][0]));
  return S.done();
}

/** The club of berries in its place: ripe ones as large as a pea and larger, pressed against one another. */
export function fruit(k, map, rung) {
  const S = new Shape(map), P = map.pieces, q = P.berry.all[0], m = k.size / 1000, r = new Rng(`berries:${k.seed}`), long = 40 * k.tall, up = k.y, x = new Vector3().crossVectors(up, new Vector3(Math.cos(k.az), 0, Math.sin(k.az))).normalize(), z = new Vector3().crossVectors(up, x), wide = (t) => 9.5 * Math.sqrt(Math.max(0.02, 1 - (2 * t - 0.86) ** 2 * 0.86));
  const ball = (at, way, a, b, sides, rows, shade, open = 0, dull = null) => { // (`open`: so much of it, on the side that nobody sees, is left out; `dull`: one normal for all of it, so that no light gathers on it)
    const u = new Vector3().crossVectors(way, Math.abs(way.y) < 0.9 ? UP : x).normalize(), v = new Vector3().crossVectors(way, u), [u0, v0, u1, v1] = q.uv; let before = null;
    for (let i = 0; i <= rows; i++) { const g = lerp(open, 1, i / rows) * Math.PI, ringOf = []; for (let j = 0; j <= sides; j++) { const f = (j / sides) * TAU, n = way.clone().multiplyScalar(-Math.cos(g)).addScaledVector(u, Math.sin(g) * Math.cos(f)).addScaledVector(v, Math.sin(g) * Math.sin(f)), p = at.clone().addScaledVector(way, -Math.cos(g) * a).addScaledVector(u, Math.sin(g) * Math.cos(f) * b).addScaledVector(v, Math.sin(g) * Math.sin(f) * b).multiplyScalar(m); S.pos.push(p.x, p.y, p.z); S.nrm.push(...(dull ?? n)); S.uv.push(lerp(u0, u1, 0.04 + 0.92 * back((2 * j) / sides)), lerp(v0, v1, 0.04 + 0.92 * (g / Math.PI))); S.shade.push(shade); ringOf.push(S.n++); } if (before) for (let j = 0; j < sides; j++) { if (i > 1 || open) facet(S, before[j], before[j + 1], ringOf[j]); if (i < rows) facet(S, before[j + 1], ringOf[j + 1], ringOf[j]); } before = ringOf; }
  };
  if (rung === 2) { ball(up.clone().multiplyScalar(long * 0.5), up, long * 0.58, 13, 6, 4, 0.8); return S.done(); }
  ball(up.clone().multiplyScalar(long * 0.46), up, long * 0.46, 7, 6, 3, 0.4, 0, new Vector3(0, -1, 0));
  for (let i = 0; i < k.many; i++) { const t = (i + 0.5) / k.many, g = i * GOLDEN + r.vary(0, 0.2), size = r.range(0.8, 1.15) * lerp(1, 0.8, t ** 3), out = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(z, Math.sin(g)).addScaledVector(up, lerp(-0.35, 1.2, t ** 1.6)).normalize(), at = up.clone().multiplyScalar(long * lerp(0.04, 0.97, t)).addScaledVector(out, wide(t) * r.range(0.9, 1.08)); ball(at, out, 5 * size, 4.6 * size, rung ? 5 : 7, rung ? 2 : 4, lerp(0.75, 1, smooth(-0.6, 0.3, out.y)), rung ? 0.4 : 0.34); }
  return S.done();
}
