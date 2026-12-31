// The hoods of a skunk cabbage, which stand in the mud in February before any leaf: each one leaf as thick as leather, rolled to an egg with its one margin over the other, open in front in a drop-shaped hole, and drawn out
// above into a beak that bends over. It is mottled maroon and yellow, dark inside, and in it on a short stalk sits a yellow club the size of a walnut, studded with flowers. Beside them stand the leaves, still rolled to spikes;
// in August, when the leaves are gone, in the place of a hood lies a dark warty fruit.
//
// A hood is a sheet of rows from its foot to the tip of its beak and columns from one margin round the back to the other, drawn in millimetres; its outer and its inner side are two sheets, for the two are nothing alike. No two are
// of one size, one turn, one opening. The skins are strips cut from photographs (scripts/texture/flower_pieces.py): `hood` red or dark, `inner`, `club`, `fruit`, `spike`.

import { Vector3, Matrix4 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { facet } from './flower-cards.js';
import { herbNodes } from './herb-leaves.js';
import { crossOf, put } from './racemes.js';
import { Rng } from './rng.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, GOLDEN = Math.PI * (3 - Math.sqrt(5)), UP = new Vector3(0, 1, 0);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** A smooth curve through rows of [place, ...values]. */
const curved = (rows, t) => { let i = 1; while (i < rows.length - 1 && rows[i][0] < t) i++; const p = [rows[Math.max(0, i - 2)], rows[i - 1], rows[i], rows[Math.min(rows.length - 1, i + 1)]], f = clamp((t - p[1][0]) / (p[2][0] - p[1][0])); return p[1].slice(1).map((_, k) => { const [a, b, c, d] = p.map((r) => r[k + 1]); return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - 3 * c + d - a) * f ** 3); }); };

// [place from the foot to the tip, how far forward, how high, its radius (mm), how far its margins reach round from the back (deg: 180 they meet in front, more: the one lies over the other)]
const SHELL = [[0, 0, -16, 12, 204], [0.09, 0, -5, 25, 204], [0.21, 0, 11, 34, 202], [0.34, 0, 30, 38, 195], [0.45, 0, 47, 37.5, 176], [0.57, 1, 65, 33.5, 148], [0.69, 4, 81, 26.5, 132], [0.8, 10, 94, 18, 126], [0.89, 20, 102, 10.5, 122], [0.96, 32, 103, 4.6, 116], [1, 42, 97, 0.5, 110]];
const TALL = [[0, 0, 0], [0.57, -1, 1], [0.69, -3, 4], [0.8, -5, 9], [0.89, -7, 16], [0.96, -9, 27], [1, -9, 41]]; // (and by how much, forward and up, the beak of one that stands up differs from this one, bent over)
const SPIKE = [[0, -8, 8], [0.18, 10, 11], [0.45, 38, 10], [0.75, 68, 6], [0.93, 86, 2.4], [1, 93, 0]];

/**
 * What stands at the foot of each plant (species.foliage): hoods, how many on the middle; hoodOpen, how far they gape (1 as they are); hoodSize; darkShare, how many of the plants have dark ones; spikes, how many rolled leaves beside them; fruitShare, the share of
 * the plants with a fruit. The skeleton's stems are nothing but places: none is drawn.
 */
export function planSpathes(terminals, stems, cfg, rng, spec) {
  const plan = new Map(), map = { pieces: spec.pieces }, off = !!cfg.bloomOff; for (const s of stems) { s.unseen = true; s.bears = null; }
  for (const bed of herbNodes(terminals, stems, cfg.herb)) {
    const r = new Rng(`spathes:${bed.key}`), n = Array.from({ length: 8 }, () => r.next()), hoods = off ? 0 : Math.round((cfg.hoods ?? 0) * lerp(0.55, 1.45, n[0])), spikes = Math.round((cfg.spikes ?? 0) * lerp(0.6, 1.4, n[1])), fruit = !off && n[2] < (cfg.fruitShare ?? 0), dark = n[3] < (cfg.darkShare ?? 0.4), first = n[4] * TAU; if (!hoods && !spikes && !fruit) continue;
    const parts = []; for (let i = 0; i < 6; i++) { const a = Array.from({ length: 12 }, () => r.next()); if (i >= hoods) continue; const g = first + i * 2.4 + 0.5 * (a[0] - 0.5), away = hoods > 1 ? lerp(0.045, 0.08, a[1]) + 0.012 * i : 0.01; parts.push({ part: 'hood', at: new Vector3(Math.cos(g) * away, cfg.ground ?? 0, Math.sin(g) * away), az: g + 1.3 * (a[2] - 0.5), size: (cfg.hoodSize ?? 1) * lerp(0.74, 1.14, a[3]), tall: lerp(0.88, 1.2, a[4]), open: (cfg.hoodOpen ?? 1) * lerp(0.55, 1.3, a[5]), beak: a[6], twist: 2 * a[7] - 1, lean: [0.24 * (a[8] - 0.35), 0.3 * (a[9] - 0.5)], slim: lerp(0.86, 1.06, a[10]), dark, rnd: a[11] }); }
    for (let i = 0; i < 6; i++) { const a = Array.from({ length: 6 }, () => r.next()); if (i >= spikes) continue; const g = first + 1.2 + i * 2.1 + 0.6 * a[0], away = lerp(0.02, 0.06, a[1]); parts.push({ part: 'spike', at: new Vector3(Math.cos(g) * away, cfg.ground ?? 0, Math.sin(g) * away), az: g, size: (cfg.spikeSize ?? 1) * lerp(0.7, 1.3, a[2]), lean: [0.3 * (a[3] - 0.3), 0.3 * (a[4] - 0.5)], rnd: a[5] }); }
    // none stands in another: the later one moves out
    const wide = (p) => (p.part === 'hood' ? 0.037 : 0.012) * p.size; for (const [i, p] of parts.entries()) { const way = new Vector3(p.at.x, 0, p.at.z); if (way.lengthSq() < 1e-8) way.set(Math.cos(p.az), 0, Math.sin(p.az)); way.normalize(); for (let n = 0; n < 24 && parts.slice(0, i).some((q) => Math.hypot(q.at.x - p.at.x, q.at.z - p.at.z) < wide(p) + wide(q)); n++) p.at.addScaledVector(way, 0.008); }
    if (fruit) parts.push({ part: 'fruit', at: new Vector3(Math.cos(first) * 0.03, cfg.ground ?? 0, Math.sin(first) * 0.03), az: first, size: lerp(0.8, 1.2, n[5]), rnd: n[6] });
    const lods = [0, 1, 2].map((rung) => { const S = new Shape(map); for (const p of parts) ({ hood, spike, fruit: berryHead })[p.part](S, map.pieces, p, rung); return S.done(); }), P = lods[0].attributes.position; let height = 0, radius = 0; for (let i = 0; i < P.count; i++) { height = Math.max(height, P.getY(i)); radius = Math.max(radius, Math.hypot(P.getX(i), P.getZ(i))); }
    bed.stem.bears = parts.map((p) => [p.at.clone().add(bed.foot), p.at.clone().add(bed.foot).addScaledVector(UP, 0.09 * p.size)]); // (leaves make room for them, herb-leaves.js)
    plan.set({ stem: bed.stem, i: 0 }, { name: 'head', piece: { lods, height, radius, foot: 0.03, top: [0, 0], hub: new Vector3(0, height / 2, 0), snow: false, count: { hood: hoods, spike: spikes, fruit: fruit ? 1 : 0 }, parts }, matrix: new Matrix4().makeTranslation(bed.foot.x, bed.foot.y, bed.foot.z), wind: 0, centre: bed.foot.clone(), clear: 0, rnd: n[7], coarser: 0 });
  }
  return plan;
}

// ---- the shapes --------------------------------------------------------------------------------------------------

const _n = new Vector3(), _a = new Vector3(), _b = new Vector3(), fold = (x) => { const t = ((x % 2) + 2) % 2; return t > 1 ? 2 - t : t; };
/** A grid of points as a sheet lit by its own shape; `out`: +1 its normals away from the axis, -1 toward it. */
function sheet(S, q, G, uv, middle, out, shade) {
  const [u0, v0, u1, v1] = q.uv, ids = G.map((row, i) => row.map((p, j) => { _a.subVectors(row[Math.min(row.length - 1, j + 1)], row[Math.max(0, j - 1)]); _b.subVectors(G[Math.min(G.length - 1, i + 1)][j], G[Math.max(0, i - 1)][j]); _n.crossVectors(_a, _b); if (_n.lengthSq() < 1e-16) _n.set(0, 1, 0); _n.normalize(); if (_n.dot(_a.subVectors(p, middle[i])) * out < 0) _n.negate(); const [u, v] = uv(i, j); return put(S, p, _n, lerp(u0, u1, 0.02 + 0.96 * u), lerp(v0, v1, 0.01 + 0.98 * v), shade(i, j)); }));
  for (let i = 1; i < ids.length; i++) for (let j = 1; j < ids[i].length; j++) { facet(S, ids[i - 1][j - 1], ids[i - 1][j], ids[i][j - 1]); facet(S, ids[i - 1][j], ids[i][j], ids[i][j - 1]); }
}

/** The directions of a thing that stands at `p`: forward, up (leaning), aside. */
function frame(p) { const f0 = new Vector3(Math.cos(p.az), 0, Math.sin(p.az)), s0 = new Vector3().crossVectors(f0, UP), up = UP.clone().addScaledVector(f0, p.lean?.[0] ?? 0).addScaledVector(s0, p.lean?.[1] ?? 0).normalize(), fwd = f0.addScaledVector(up, -f0.dot(up)).normalize(); return { up, fwd, side: new Vector3().crossVectors(fwd, up) }; }

/** One hood. */
export function hood(S, P, p, rung) {
  const { up, fwd, side } = frame(p), m = p.size / 1000, high = (y) => (y < 0 ? y : y * p.tall), row = (s) => { const [x, y, r, a] = curved(SHELL, s), [fx, fy] = curved(TALL, s); return { x: x + p.beak * fx, y: high(y + p.beak * fy), r: Math.max(0.3, r) * p.slim, a: a > 180 ? a : 180 - (180 - a) * clamp(p.open, 0.2, 1.45), off: p.twist * 16 * smooth(0.55, 1, s) ** 1.5 }; };
  const place = (x, y, z) => p.at.clone().addScaledVector(fwd, x * m).addScaledVector(up, y * m).addScaledVector(side, z * m), ring = (s, columns, inside = 0) => {
    const o = row(s), a = row(Math.max(0, s - 0.02)), b = row(Math.min(1, s + 0.02)), l = Math.hypot(b.x - a.x, b.y - a.y) || 1, dx = (b.x - a.x) / l, dy = (b.y - a.y) / l; return { middle: place(o.x, o.y, o.off), points: columns.map((e) => { const g = e * o.a * RAD, r = o.r * (1 + 0.05 * e * smooth(0.5, 1, Math.abs(e)) * (1 - smooth(0.4, 0.6, s))) - inside, roll = 2.4 * smooth(0.88, 1, Math.abs(e)) * smooth(0.38, 0.5, s) * (1 - smooth(0.85, 1, s)), c = Math.cos(g) * (r + roll); return place(o.x - dy * c, o.y + dx * c, o.off + Math.sin(g) * (r + roll)); }), reach: o.a }; }; // (its margins turn outward a little round the opening)
  const rows = [[0, 0.06, 0.13, 0.21, 0.3, 0.38, 0.45, 0.52, 0.6, 0.68, 0.76, 0.84, 0.91, 0.96, 1], [0, 0.18, 0.36, 0.52, 0.7, 0.87, 1], [0, 0.3, 0.62, 1]][rung], many = [18, 9, 6][rung], E = Array.from({ length: many + 1 }, (_, i) => { const x = -1 + (2 * i) / many; return rung ? x : lerp(x, Math.sin((x * Math.PI) / 2), 0.35); }), R = rows.map((s) => ring(s, E));
  sheet(S, P.hood[p.dark ? 'dark' : 'red'][0], R.map((o) => o.points), (i, j) => [fold((3 * j) / many), rows[i]], R.map((o) => o.middle), 1, (i) => lerp(0.72, 1, smooth(0, 0.35, rows[i])));
  const deep = [[0.26, 0.36, 0.45, 0.54, 0.64, 0.74, 0.84, 0.93], [0.3, 0.52, 0.72, 0.92], [0.34, 0.86]][rung], I = deep.map((s) => ring(s, E, 1.1)); sheet(S, P.inner.dark[0], I.map((o) => o.points), (i, j) => [fold((3 * j) / many), (deep[i] - deep[0]) / (deep.at(-1) - deep[0])], I.map((o) => o.middle), -1, (i, j) => lerp(0.35, 0.9, smooth(0.35, 0.8, deep[i])) * lerp(0.75, 1, Math.abs(E[j])));
  if (rung === 0) for (const e of [-1, 1]) sheet(S, P.hood[p.dark ? 'dark' : 'red'][0], rows.slice(1).map((s) => [ring(s, [e]).points[0], ring(s, [e], 1.1).points[0]]), (i, j) => [0.02 + 0.05 * j, rows[i + 1]], rows.slice(1).map((s) => ring(s, [e * 0.85]).points[0]), 1, () => 1); // (its margin is as thick as leather)
  // the club, studded with flowers
  const c = place(1.5, high(33), 0), d = fwd.clone().multiplyScalar(0.55).add(up).normalize(), r = 12.8 * m; knob(S, P.club.yellow[0], c, d, r, [[0, 34, 68, 102, 140], [0, 80, 150], [0, 90, 160]][rung], [12, 6, 4][rung], 6, 13, p.rnd * TAU, 0.92, 1.08);
  if (rung === 0) studs(S, P.club.yellow[0], c, d, r, { many: 40, wide: 1.45 * m, high: 1.25 * m, flat: 1.08, round: 1.5, spin: p.rnd * 6 });
}

/** A round knob about `c`, its end toward `d`: rings at these angles from its end (deg), the same patch of skin there and back `folds` times round it; `high`: how much of its length one patch covers (mm). */
function knob(S, q, c, d, r, rings, sides, folds, high, spin, shade, flat) {
  const [u0, v0, u1, v1] = q.uv, [x, y] = crossOf(d); let before = null;
  for (const [i, g] of rings.entries()) {
    const s = Math.sin(g * RAD), co = Math.cos(g * RAD), ring = []; for (let j = 0; j <= sides; j++) { const f = (j / sides) * TAU + spin; _n.copy(x).multiplyScalar(Math.cos(f)).addScaledVector(y, Math.sin(f)); _a.copy(c).addScaledVector(d, co * flat * r).addScaledVector(_n, s * r); _n.multiplyScalar(s * flat).addScaledVector(d, co).normalize(); ring.push(put(S, _a, _n, lerp(u0, u1, 0.02 + 0.96 * fold((j / sides) * folds)), lerp(v0, v1, 0.02 + 0.96 * fold((g * RAD * r * 1000) / high)), shade * lerp(0.7, 1, smooth(150, 60, g)))); }
    if (before) for (let j = 0; j < sides; j++) { if (rings[i - 1] > 0) facet(S, before[j], before[j + 1], ring[j]); if (g < 180) facet(S, before[j + 1], ring[j + 1], ring[j]); } before = ring;
  }
}

/** Small three-sided points all over a round body, evenly strewn: the flowers of a club, the scales of a fruit. `round`: how far down it they go (1 to its middle, 2 all over). */
function studs(S, q, c, d, r, { many, wide, high, flat, round, spin }) {
  const [u0, v0, u1, v1] = q.uv, [x, z] = crossOf(d);
  for (let i = 0; i < many; i++) {
    const g = Math.acos(1 - (round * (i + 0.5)) / many), t = i * GOLDEN + spin, o = d.clone().multiplyScalar(Math.cos(g) * flat).addScaledVector(x, Math.sin(g) * Math.cos(t)).addScaledVector(z, Math.sin(g) * Math.sin(t)), at = c.clone().addScaledVector(o, r * 0.98); o.normalize(); const [a, b] = crossOf(o), u = lerp(u0, u1, 0.06 + 0.88 * ((i * 0.377) % 1)), v = lerp(v0, v1, 0.15 + 0.7 * ((i * 0.713) % 1)), du = 0.04 * (u1 - u0);
    const tip = put(S, _a.copy(at).addScaledVector(o, high), o, u, v, 1), base = [0, 1, 2].map((k) => { _n.copy(a).multiplyScalar(Math.cos(k * 2.0944 + i)).addScaledVector(b, Math.sin(k * 2.0944 + i)); return put(S, _b.copy(at).addScaledVector(_n, wide), _n.clone().addScaledVector(o, 0.6).normalize(), u + du * Math.cos(k * 2.0944), v, 0.9); }); for (let k = 0; k < 3; k++) facet(S, tip, base[k], base[(k + 1) % 3]);
  }
}

/** A round body that stands at `p`: rows of [place, height, radius (mm)], a strip half round it and back. */
function standing(S, q, p, rows, sides, shade) {
  const { up, fwd, side } = frame(p), m = p.size / 1000, half = Math.ceil(sides / 2), [u0, v0, u1, v1] = q.uv; let before = null;
  for (const [i, [t, y, r]] of rows.entries()) {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)], slope = (a[2] - b[2]) / Math.max(1e-6, b[1] - a[1]), bow = 9 * t * t, ring = [];
    for (let j = 0; j <= sides; j++) { const g = (j / sides) * TAU + p.rnd * 6, run = j <= half ? j / half : (sides - j) / (sides - half); _n.copy(fwd).multiplyScalar(Math.cos(g)).addScaledVector(side, Math.sin(g)); _a.copy(p.at).addScaledVector(up, y * m).addScaledVector(fwd, bow * m).addScaledVector(_n, r * m); _n.addScaledVector(up, slope).normalize(); ring.push(put(S, _a, _n, lerp(u0, u1, 0.03 + 0.94 * run), lerp(v0, v1, 0.01 + 0.98 * t), shade)); }
    if (before) for (let j = 0; j < sides; j++) { facet(S, before[j], before[j + 1], ring[j]); if (r > 0) facet(S, before[j + 1], ring[j + 1], ring[j]); } before = ring;
  }
}
/** A leaf still rolled up, a pointed spike. */
const spike = (S, P, p, rung) => standing(S, P.spike.green[0], p, rung ? SPIKE.filter((_, i) => [0, 2, 3, 5].includes(i)) : SPIKE, [8, 5, 3][rung], 0.95);
/** The fruit of a hood, half sunk in the mud. */
function berryHead(S, P, p, rung) {
  const c = p.at.clone().addScaledVector(UP, 0.018 * p.size), d = UP.clone().addScaledVector(new Vector3(Math.cos(p.az), 0, Math.sin(p.az)), 0.7).normalize(), r = 0.0275 * p.size; knob(S, P.fruit.black[0], c, d, r, [[0, 30, 60, 90, 116], [0, 58, 114], [0, 90]][rung], [12, 6, 4][rung], 4, 40, p.rnd * TAU, 0.95, 1.12);
  if (rung === 0) studs(S, P.fruit.black[0], c, d, r, { many: 64, wide: 0.0036 * p.size, high: 0.0026 * p.size, flat: 1.12, round: 1.35, spin: p.rnd * 6 });
}
