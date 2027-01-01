// Mushrooms that grow: a cap on its stalk, from the closed button to the old one whose margin has turned up.
//
// A cap is a skin that unrolls. In the button it is short and turned under all round, shut about the stalk; it lengthens, opens to half a ball, to a shallow dome, to a plate, and in the end the
// margin rises. So one line describes every age: how long the skin is from the middle to the margin, and how far it has turned when it gets there (BODY.growth). The stalk lengthens
// at the same time, the veil between margin and stalk tears and stays behind as a ring, and what lay on the button as a crust, the fly agaric's white warts, drifts apart: they are as many and as
// large as before, only the skin under them has grown.
//
// Every mushroom has its own seed, its own age and size, leans its own way and is uneven in its own way (mushroom-bed.js says where each stands and what it grows from). It is worked out in
// millimetres, in the round; the skins are cut from photographs (scripts/texture/mushroom_skins.py): the cap from straight above, its underside from straight below, the stalk, the veil. Each
// rung draws the same surfaces with fewer rows.

import { Vector3, Matrix4 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { Rng } from './rng.js';
import { drawShelf } from './shelf-fungi.js';
import { makeRoomForShelves } from './shelf-room.js';
import { drawTooth, planX as planTooth } from './tooth-fungi.js';
import { drawMane } from './mane-fungi.js';
import { drawMorel, planX as planMorel } from './morel-fungi.js';
import { drawPuff, planX as planPuff } from './puff-fungi.js';
import { drawGills, drawUnderside, underside } from './mushroom-gills.js';
import { drawPats } from './mushroom-bed.js';
import { drawEnds } from './felled-wood.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, GOLDEN = Math.PI * (3 - Math.sqrt(5)), UP = new Vector3(0, 1, 0);
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** a smooth curve through rows of [t, ...values], level where it begins and ends */
export function curved(rows, t) {
  let i = 1; while (i < rows.length - 1 && rows[i][0] < t) i++;
  const [a, b] = [rows[i - 1], rows[i]], f = clamp((t - a[0]) / (b[0] - a[0])), slope = (j, k) => (j <= 0 || j >= rows.length - 1 ? 0 : (rows[j + 1][k] - rows[j - 1][k]) / (rows[j + 1][0] - rows[j - 1][0])), w = b[0] - a[0], g = f * f, h = g * f;
  return a.slice(1).map((v, n) => (2 * h - 3 * g + 1) * v + (h - 2 * g + f) * w * slope(i - 1, n + 1) + (3 * g - 2 * h) * b[n + 1] + (h - g) * w * slope(i, n + 1));
}

export const BODY = {
  kind: 'cap',            // 'cap': a cap on a stalk; 'shelf': a bracket on wood (shelf-fungi.js)
  // As it grows, by its age: [age, the skin's length from the middle of the cap to its margin (mm), how far it has turned there (degrees: 170 shut round the stalk, 90 half a ball, 0 a plate, below: turned
  // up), its shape (1 round; more: level above and steep at the margin), the knob in its middle (mm; below 0 a hollow), the stalk above the ground (mm), its radius at the top and at the foot (mm),
  // flesh and gills together in the middle (mm)]
  growth: [
    [0, 34, 168, 1, 0, 8, 7, 12, 9], [0.22, 44, 148, 1, 0, 32, 7, 12, 10], [0.45, 48, 104, 1.1, 0, 72, 7, 12, 11], [0.65, 53, 62, 1.25, 0, 100, 7, 12, 11], [0.83, 58, 22, 1.4, 0, 116, 7, 12, 9], [1, 62, -13, 1.5, -2, 122, 7, 12, 8],
  ],
  roll: 0,                // how much farther the outermost part of the margin is curled in (degrees)
  gills: 0.3,             // how high the gills are at the stalk, as a share of the middle's depth (0.3: they turn up before it and leave it free; 1: they reach it at their full height)
  veil: null,             // { tears: the age at which it does, at: where on the stalk it stays (share of its height), long, wide: how far it hangs and stands out (mm), wave, torn: how deep it is torn up (1: to three quarters), hem: how much of it a shut one shows at its margin (mm), ring: false: nothing of it stays on the stalk }
  warts: null,            // { n, size: [from, to] (mm across), high (mm), washed: the share that rain has taken, from: how far out they begin (0 the middle), flap: true: no lumps but torn scales, fast at their inner edge, their tip standing off toward the margin, rings: in about so many rings }
  collars: null,          // { n, high, wide }: what is left of the outer veil round the foot: so many shaggy rings, how far apart and how far out (mm)
  crumbs: 0, crumb: [0.6, 1.9], // crumbs of the outer veil along the margin of a cap that is not old yet, their size (mm)
  shreds: null,           // { n, size: [from, to] (mm wide), from, to }: shreds of skin that stand off the stalk, between these shares of its height; off: how far (mm); lit: how far they take their light from the stalk (many small ones: 0.7, else they are dark specks from behind)
  soil: 0,                // how far out the soil lies round the foot that has pushed through it (mm)
  narrow: 1.6,            // the foot has narrowed to the stalk after so many times its radius
  waist: 0,               // the stalk is thinner in its middle by this share (below 0: a belly)
  tilt: 9, lean: 8,       // how far a cap is tilted, how far a stalk leans (degrees)
  bent: 0.09,             // how far a stalk swings to one side and the other on its way up (share of its height)
  uneven: 0.05, wavy: 0.05, // how far a cap is from round; how far the margin of an old one goes up and down (shares of its radius)
  dents: 0.016,           // humps and dents in its skin (share of its length)
  crooked: 0.05,          // how far the stalk is from round (share of its radius)
  sunk: 9,                // how deep the foot stands in the ground (mm)
  full: 2.6,              // how far out the underside stays thick: 2.6: it thins evenly to the margin (gills); 6: a cushion with a round edge (the tubes of a bolete)
  rim: 0.35,              // how thick the margin is (mm)
  folds: null,            // gills or ridges in the round, near by: { n, short, flesh, sway, run, ... } (mushroom-gills.js); null: a picture of them
  lobes: null,            // { n, deep, lift }: a margin in lobes, how far they go out and in, up and down (shares of the cap's radius)
  sides: [26, 14, 8],     // how many sides a cap as wide as a hand has on each rung (fewer than 24 near by: fewer rows from its middle to its margin as well, for small ones that come in crowds)
  wears: null,            // which skin at which age: { cap: [[0, 'young'], [0.3, 'half'], ...], gill, under, stalk, veil }: names among the preset's pieces, each from that age on; every mushroom changes a little earlier or later
  shows: null,            // how much of its cap's picture a cap shows, from the middle, by age: [[0, 0.5], [0.6, 1]]: a colour the picture has in its middle covers the whole of a young one, and draws back to the middle as the cap grows
  bruised: 0,             // the share of them that wear the stalk called 'blue'
  split: 0,               // how far drought has split their skins (0..1), each a little more or less: they wear those called 'cracked', then 'split'
};

/** A corner of the shape; `uv` within a piece's rectangle. */
export const corner = (S, p, n, q, u, v, shade) => { const [u0, v0, u1, v1] = q.uv; S.pos.push(p.x / 1000, p.y / 1000, p.z / 1000); const l = n.length() || 1; S.nrm.push(n.x / l, n.y / l, n.z / l); S.uv.push(lerp(u0, u1, u), lerp(v0, v1, v)); S.shade.push(clamp(shade)); return S.n++; };

/** A sheet through rows of points, closed round (its last column is its first once more). Its normals are its own, whatever has been done to it; `way`: 1 if they point as rows x columns turn, else -1. */
export function sheet(S, rows, q, uv, shade, way = 1, closed = true) {
  const ids = [], a = new Vector3(), b = new Vector3(), n = new Vector3(), many = rows[0].length, at = (i, j) => rows[i][closed ? (j + many - 1) % (many - 1) : clamp(j, 0, many - 1)];
  for (let i = 0; i < rows.length; i++) {
    const row = [], pole = rows[i][0].distanceToSquared(rows[i][Math.floor(many / 2)]) < 1e-6;
    for (let j = 0; j < many; j++) {
      if (pole) { n.set(0, 0, 0); for (let k = 0; k < many - 1; k++) { const o = i ? i - 1 : i + 1; n.add(a.subVectors(at(o, k), rows[i][0]).cross(b.subVectors(at(o, k + 1), rows[i][0])).multiplyScalar(i ? -1 : 1)); } }
      else n.crossVectors(a.subVectors(at(Math.min(rows.length - 1, i + 1), j), at(Math.max(0, i - 1), j)), b.subVectors(at(i, j + 1), at(i, j - 1)));
      const [u, v] = uv(i, j, rows[i][j]); row.push(corner(S, rows[i][j], n.clone().multiplyScalar(way), q, u, v, typeof shade === 'function' ? shade(i, j) : shade));
    }
    if (i) for (let j = 0; j < many - 1; j++) { const o = ids.at(-1); S.tri(o[j], o[j + 1], row[j]); S.tri(o[j + 1], row[j + 1], row[j]); }
    ids.push(row);
  }
  return ids;
}

const even = (n) => Array.from({ length: n + 1 }, (_, i) => i / n), there = (j) => Math.abs((((j % 2) + 2) % 2) - 1); // (there and back again: a strip goes round without a seam)

/** The skin of a cap seen from the side: from its middle (0) to its margin (1), [distance from the axis, height above the middle of it, how far it has turned (radians)]. */
export function capLine(g, roll = 0, least = 0) {
  const N = 60, out = [[0, 0, 0]]; let r = 0, y = 0;
  for (let i = 1; i <= N; i++) { const turn = (s) => (g.turn * s ** g.bend + roll * smooth(0.8, 1, s)) * RAD, a = turn((i - 0.5) / N); r += (Math.cos(a) * g.arc) / N; y -= (Math.sin(a) * g.arc) / N; out.push([r, y, turn(i / N)]); }
  for (let i = 0; i <= N; i++) { const s = i / N; if (s > 0.5) out[i][0] = Math.max(out[i][0], least * smooth(0.5, 0.9, s)); out[i][1] += g.knob * Math.exp(-((s / 0.22) ** 2)); }
  return (s) => { const x = clamp(s) * N, i = Math.min(N - 1, Math.floor(x)), f = x - i; return out[i].map((v, k) => lerp(v, out[i + 1][k], f)); };
}

/** One mushroom with its cap, worked out: where every point of its surfaces lies, whatever number of them is drawn. k: its age, size, seed, `n` (the way out of what it grows from), `aim` (where its cap is
 * drawn aside to, mm), and its body. Millimetres from its foot. */
export function planCap(k, b) {
  const r = new Rng(`mushroom:${k.seed}`), own = Array.from({ length: 34 }, () => r.next()), z = k.size, [arc, turn, bend, knob, tall, top, foot, deep] = curved(b.growth, clamp(k.age)), g = { arc: arc * z, turn: turn + lerp(-7, 7, own[0]), bend, knob: knob * z };
  const high = tall * z * lerp(0.86, 1.14, own[1]), thin = top * z * lerp(0.9, 1.1, own[2]), broad = foot * z * lerp(0.9, 1.1, own[3]), depth = deep * z, open = smooth(120, 60, g.turn), line = capLine(g, b.roll, thin * 1.02);
  // the stalk leaves its ground straight, turns up, and carries the cap level, more or less
  const n = k.n ?? UP, az = own[4] * TAU, lean = new Vector3(Math.cos(az), 0, Math.sin(az)).multiplyScalar(Math.tan(b.lean * RAD) * own[5]), end = n.clone().multiplyScalar(0.62 * (1 - n.y)).add(UP).add(lean).normalize().multiplyScalar(high); if (k.aim) end.add(k.aim);
  const tz = own[6] * TAU, axis = UP.clone().lerp(end.clone().normalize(), 0.45).addScaledVector(new Vector3(Math.cos(tz), 0, Math.sin(tz)), Math.tan(b.tilt * RAD) * own[7] * open).normalize();
  const P = [n.clone().multiplyScalar(-b.sunk * Math.min(1, z)), n.clone().multiplyScalar(high * 0.42), end.clone().addScaledVector(axis, -high * 0.36), end], bow = new Vector3(own[8] - 0.5, 0, own[9] - 0.5).multiplyScalar(high * b.bent);
  const stem = (t) => { const o = 1 - t; return new Vector3().addScaledVector(P[0], o * o * o).addScaledVector(P[1], 3 * o * o * t).addScaledVector(P[2], 3 * o * t * t).addScaledVector(P[3], t * t * t).addScaledVector(bow, Math.sin(Math.PI * t) * Math.sin(TAU * t + own[10] * 3)); };
  const x = new Vector3().crossVectors(axis, Math.abs(axis.x) < 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1)).normalize(), y = new Vector3().crossVectors(x, axis), O = end.clone().addScaledVector(axis, depth * 0.94);
  const old = smooth(0.62, 1, k.age), swing = (a, w) => w.reduce((s, [m, e, p]) => s + m * Math.cos(e * a - p * TAU), 0), lop = [[0.55, 1, own[11]], [0.5, 2, own[12]], [0.35, 3, own[13]]], wave = [[0.7, 2, own[14]], [0.6, 3, own[15]], [0.35, 5, own[16]]], up = b.wavy * lerp(0.25, 1, old) * open * g.arc;
  const lumps = new Rng(`skin:${k.seed}`), humps = Array.from({ length: 8 }, (_, i) => { const way = lumps.range(0, TAU), many = lerp(2.5, 13, (i / 7) ** 1.4) * lumps.range(0.8, 1.25); return [Math.cos(way) * many, Math.sin(way) * many, lumps.range(0, TAU), 1.7 / (1.2 + many * 0.55)]; }), wells = [0, 1, 2].map(() => lumps.range(0, TAU));
  const dent = (s, a) => { const u = s * Math.cos(a), v = s * Math.sin(a); let h = 0; for (const [p, q, t, m] of humps) h += m * Math.sin(p * u + q * v + t); return h * b.dents * g.arc * lerp(0.45, 1, open) * (1 - 0.6 * smooth(0.9, 1, s)); };
  const e = b.lobes, ripe = smooth(0.3, 0.95, k.age), lobe = (a, q) => (Math.sin(e.n * a + own[26 + q] * TAU) + 0.7 * Math.sin((e.n + 2) * a + own[28 + q] * TAU) + 0.5 * Math.sin((e.n - 2) * a + own[30 + q] * TAU)) / 1.6;
  /** a point of the cap: from its middle out (s), round it (a), so deep below its skin */
  const cap = (s, a, deep = 0) => { const below = deep - dent(s, a), [cr, cy, ct] = line(s), wide = Math.max(cr - Math.sin(ct) * below, deep ? thin * 0.9 : 0) * (1 + b.uneven * swing(a, lop) * smooth(0, 0.7, s) * lerp(0.4, 1, open) + (e ? e.deep * lobe(a, 0) * smooth(0.45, 1, s) * lerp(0.2, 1, ripe) : 0)); return O.clone().addScaledVector(x, Math.cos(a) * wide).addScaledVector(y, Math.sin(a) * wide).addScaledVector(axis, cy - Math.cos(ct) * below + up * swing(a, wave) * s ** 3 + (e ? e.lift * g.arc * lobe(a, 1) * smooth(0.4, 1, s) * lerp(0.15, 1, ripe) : 0)); };
  const thick = (s) => b.rim * z + depth * Math.max(0, 1 - s ** b.full) ** (b.full > 3 ? 0.55 : 0.72) * lerp(b.gills, 1, smooth(0.1, 0.42, s)); // (flesh and gills at the middle, nearly nothing at the margin; free gills turn up before the stalk)
  const narrow = clamp((b.narrow * broad + b.sunk) / (high + b.sunk), 0.08, 0.8), level = b.sunk / (high + b.sunk), girth = (t) => lerp(broad, thin, smooth(narrow * 0.25, narrow, t) * lerp(0.86, 1, t)) * (1 - b.waist * Math.sin(Math.PI * smooth(narrow * 0.6, 1, t))) * (1 - 0.3 * (1 - smooth(0, level + 0.35 * narrow, t)) ** 1.6);
  const across = new Vector3().crossVectors(n, axis); if (across.length() < 0.08) across.copy(x); else across.normalize(); // (square to the bow of the stalk)
  const round = (t, a) => girth(t) * (1 + b.crooked * (Math.sin(2 * a + wells[0] + 1.6 * t) + 0.55 * Math.sin(3 * a + wells[1] - 2.3 * t) + 0.4 * Math.sin(7 * a + wells[2]))); // (never a pipe)
  return { k, b, g, z, own, across, level, round, high, thin, broad, depth, open, line, stem, x, y, axis, O, cap, thick, girth, narrow, old, wide: Math.max(...even(12).map((s) => line(s)[0])), end };
}

/** The rows of points round the cap, at these shares of the way out. */
// (drawn with few corners a ring reaches so much farther out that it covers what the round one does)
const rings = (m, S, sides, below) => { const full = 1 / Math.sqrt((sides / TAU) * Math.sin(TAU / sides)); return S.map((s) => { const row = even(sides).map((e) => m.cap(s, e * TAU, below?.(s) ?? 0)); if (sides > 20 || !s) return row; const mid = new Vector3(); for (let j = 0; j < sides; j++) mid.addScaledVector(row[j], 1 / sides); return row.map((p) => p.sub(mid).multiplyScalar(full).add(mid)); }); };

/** One mushroom at one of its rungs. */
function drawCap(k, b, map, rung) {
  const S = new Shape(map), m = planCap(k, b), Q = map.pieces, pick = (set) => set?.[Math.min(set.length - 1, Math.floor(m.own[17] * set.length))], hue = map.colours?.[k.colour];
  const at = clamp(k.age + (m.own[24] - 0.5) * 0.12), worn = (part, other) => { const rows = b.wears?.[part]; return rows ? rows.filter(([from]) => at >= from).at(-1)?.[1] ?? rows[0][1] : other; }; // (the skin it wears at its age)
  const torn = b.split * smooth(0.12, 0.45, k.age) + (m.own[32] - 0.5) * 2.4 * b.split * (1 - b.split), dry = torn > 0.66 ? 'split' : torn > 0.3 ? 'cracked' : null; // (the skin of a young one has not begun to)
  const all = (part, kind) => { const o = Q[part] ?? {}, name = part === 'cap' && dry ? dry : worn(part, kind); return o[`${hue}_${name}`] ?? o[name] ?? o[hue] ?? o.all ?? Object.values(o)[0]; }, of = (part, kind) => pick(all(part, kind)), white = pick(Q.veil?.all);
  const large = clamp(Math.sqrt(m.wide / 45), 0.5, 1.5), sides = Math.max(m.wide < 9 ? [8, 6, 4][rung] : rung === 2 ? 6 : 8, Math.round(b.sides[rung] * large)), spin = m.own[18] * TAU, { z, open } = m;
  // the skin of the cap: its picture is one taken from straight above, laid on by how far out in the skin a point lies, so that it stretches as the cap grows and never slides
  const skin = of('cap', hue), shows = 0.496 * (b.shows ? clamp(curved(b.shows, at)[0]) : 1), C = (b.sides[0] < 24 ? [[0, 0.2, 0.42, 0.62, 0.79, 0.92, 1], [0, 0.5, 0.85, 1], [0, 0.6, 1]] : [[0, 0.1, 0.22, 0.36, 0.5, 0.63, 0.75, 0.86, 0.94, 1], [0, 0.26, 0.55, 0.8, 0.94, 1], [0, 0.55, 1]])[rung], disc = (s, a) => [0.5 + shows * s * Math.cos(a + spin), 0.5 + shows * s * Math.sin(a + spin)];
  sheet(S, rings(m, C, sides), skin, (i, j) => disc(C[i], (j / sides) * TAU), (i) => lerp(1, 0.9, C[i] ** 4), -1);
  // its underside, from the margin in to the stalk; of a shut one there is none to be seen
  const folded = b.folds && m.g.arc >= (b.folds.least ?? 0) && (m.g.turn < 128 || (b.folds.run && m.g.turn < 150)); if (folded) {
    const u = underside(m, b.folds), light = lerp(0.5, 0.62, open), to = u.b.to, margin = Q.lip ? of('lip') : skin, roof = (s) => lerp(b.rim * z, m.thick(s), u.b.flesh), cover = 0.3 * z + m.wide * (1 - Math.cos(Math.PI / sides)); sheet(S, u.run ? [rings(m, [1], sides)[0], rings(m, [lerp(1, to, 0.6)], sides, () => b.rim * z * 0.9)[0], rings(m, [to - 0.03], sides, (s) => m.thick(s) - 0.3)[0]] : [rings(m, [1], sides)[0], rings(m, [lerp(1, to, 0.5)], sides, () => b.rim * z * 0.95)[0], rings(m, [to], sides, (s) => Math.max(b.rim * z, lerp(roof(s), m.thick(s), 0.1)) + cover)[0], rings(m, [to - 0.024], sides, (s) => (u.b.wall ? Math.max(0.1, roof(s) - cover) : Math.max(b.rim * z, lerp(roof(s), m.thick(s), 0.36)) + cover))[0]], margin, (i, j) => (Q.lip ? [there((j / sides) * 6), 1 - i / 3] : disc([1, 0.97, 0.94, 0.9][i], (j / sides) * TAU)), (i) => [0.85, light + 0.2, light + 0.1, light][i], -1); // (over the margin to where they begin, and as a flap over their ends, so thick that it covers them between its corners too; between walls it runs into the flesh)
    if (!rung) drawGills(S, u, m, Q.gill ? { strips: all('gill') } : { disc: of('under') }, [light + 0.08, light * u.b.gap], k.seed, spin); else drawUnderside(S, u, of('under'), sides, [null, u.run ? [0, 0.3, 0.6, 1] : [0, 0.5, 1], u.run ? [0, 0.5, 1] : [0, 1]][rung], (w) => lerp(light * 0.75, light + 0.05, w), spin);
  } else if (m.g.turn < 128) {
    const lip = b.rim > 0.5 && rung < 2 ? 0.955 : 0, near = clamp((m.thin * 0.8) / m.g.arc, 0.02, 0.5), U = [...(lip ? [[lip, 0.94, 0.9, 0.8, 0.62, 0.42], [lip, 0.88, 0.5], [lip, 0.85]] : [[1, 0.93, 0.8, 0.62, 0.42], [1, 0.82, 0.5], [1]])[rung].filter((s) => s > near + 0.08), near], first = m.line(1)[0], under = of('under', k.age > 0.9 ? 'old' : 'all'), dark = lip ? lerp(0.6, 0.78, open) : lerp(0.36, 0.5, open), rows = rings(m, U, sides, (s) => (lip && s === lip ? b.rim * z : m.thick(s)));
    if (lip) sheet(S, rings(m, [1, 0.992, lip - 0.002], sides, (s) => (s < 1 ? b.rim * z * (s > lip ? 0.75 : 1) : 0)), skin, (i, j) => disc([1, 0.97, 0.94][i], (j / sides) * TAU), (i) => [0.9, 0.7, 0.45][i], -1); // (its margin has a thickness, and hangs a little over what is under it)
    const centre = m.O, reach = (p) => clamp(new Vector3().subVectors(p, centre).addScaledVector(m.axis, -new Vector3().subVectors(p, centre).dot(m.axis)).length() / Math.max(first, 1));
    sheet(S, rows, under, (i, j, p) => { const d = Math.min(1, reach(p)), a = (j / sides) * TAU + spin; return [0.5 + 0.496 * d * Math.cos(a), 0.5 + 0.496 * d * Math.sin(a)]; }, (i) => lerp(dark + 0.2, dark, 1 - U[i]), -1);
  }
  // the stalk: its strip goes round it there and back
  const strip = Q.stalk?.blue && m.own[25] < b.bruised ? pick(Q.stalk.blue) : of('stalk', k.age > 0.8 ? 'old' : 'all'), round = 2 * Math.max(rung === 2 || (rung && m.thin < 2.5) ? 2 : 3, Math.round([6, 3.5, 2][rung] * clamp(Math.sqrt(m.thin / 7), 0.55, 1.4))) /* (even: the picture turns back on a corner) */, T = m.narrow < 0.12 ? [[0, 0.07, 0.22, 0.4, 0.58, 0.76, 0.9, 1], [0, 0.15, 0.5, 1], [0, 1]][rung] : [[0, 0.25, 0.55, 1, 1.35, 1.9, 2.8], [0, 0.6, 1.2, 2.2], [0, 1.3]][rung].map((t) => t * m.narrow * 0.8).filter((t) => t < 0.86); if (T.at(-1) < 1) T.push(...[[0.62, 0.86, 1], [0.7, 1], [1]][rung].filter((t) => t > T.at(-1) + 0.05)); // (a long thin one has its rows along its length)
  const frame = (t) => { const p = m.stem(t), d = m.stem(Math.min(1, t + 0.02)).sub(m.stem(Math.max(0, t - 0.02))).normalize(), u = m.across.clone().addScaledVector(d, -m.across.dot(d)).normalize(); return { p, d, u, w: new Vector3().crossVectors(d, u) }; }, about = (f, r, a, up = 0) => f.p.clone().addScaledVector(f.u, Math.cos(a) * r).addScaledVector(f.w, Math.sin(a) * r).addScaledVector(f.d, up);
  const stout = Math.PI / round / Math.sin(Math.PI / round); // (with few corners as broad as the round one)
  const stalk = T.map((t) => { const f = frame(t); return even(round).map((e) => { const a = e * TAU + spin; return about(f, m.round(t, a) * stout, a); }); }); const grown = smooth(0.35, 0.8, b.gills); stalk.push(stalk.at(-1).map((p) => p.clone().lerp(m.end, 0.38 * grown).addScaledVector(m.axis, m.depth * lerp(folded && !rung && b.folds.wall ? 0.86 : 0.8, folded && !rung ? Math.max(0.12, 1.02 - b.gills) : 0.6, grown) + m.g.knob - 0.7 * b.dents * m.g.arc))); T.push(1); // (on into the cap, past the gills that turn up before it; where they are grown to it, narrower)
  const ends = sheet(S, stalk, strip, (i, j) => [there((2 * j) / round), T[i]], (i) => lerp(0.85, 0.34, smooth(0.5, 1, T[i]) * open) * lerp(0.45, 1, smooth(m.level * 0.8, m.level + 0.12, T[i])), -1); // (dark where it comes out of the ground, and under the cap, where little of the sky is seen)
  if (folded && !rung) for (const i of ends.at(-1)) [S.nrm[3 * i], S.nrm[3 * i + 1], S.nrm[3 * i + 2]] = [-m.axis.x, -m.axis.y, -m.axis.z]; // (between the gills it looks down, as they do: it would catch the sun through the cap)
  // shreds of its skin that stand off it
  if (b.shreds && rung < 2 && m.high > 25 * z) {
    const rnd = new Rng(`shreds:${k.seed}`), q = b.shreds; for (let i = 0; i < q.n; i++) {
      const [jt, ja, js, jo, jl] = Array.from({ length: 5 }, () => rnd.next()), t = lerp(q.from, q.to, jt ** 1.3), a = ja * TAU, w = lerp(q.size[0], q.size[1], js ** 1.5) * z * 0.5, f = frame(t), r = m.round(t, a); if (rung && js < 0.55) continue;
      const half = Math.min(1.1, w / r), long = w * lerp(0.7, 1.5, jl), off = lerp(...(q.off ?? [0.5, 1.9]), jo) * z, down = jl < 0.35 ? -1 : 1, C = rung ? [-1, 1] : [-1, -0.2, 1];
      const own = sheet(S, [0, 1].map((h) => C.map((e) => about(f, m.round(t, a + e * half) + (h ? off * (1 - 0.35 * e * e) : -0.1), a + e * half * (h ? 0.72 : 1), down * h * long * (1 - 0.3 * Math.abs(e))))), white, (h, j) => [0.5 + 0.3 * C[j], 0.2 + 0.5 * jt + 0.2 * h], (h) => (h ? 0.85 : 0.5), down, false), side = f.u.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.w, Math.sin(a));
      if (q.lit) for (const i of own.flat()) for (const [k, v] of [side.x, side.y, side.z].entries()) S.nrm[3 * i + k] = lerp(S.nrm[3 * i + k], v, q.lit);
    }
  }
  // the soil it has pushed up
  const earth = pick(Q.soil?.[k.spot?.on] ?? Q.soil?.all); if (b.soil && rung < 2 && earth) {
    const rnd = new Rng(`soil:${k.seed}`), w = b.soil * lerp(0.75, 1.25, rnd.next()) * Math.min(1.3, z), n = rung ? 9 : 18, p = [0, 1, 2, 3].map(() => rnd.range(0, TAU)), lump = (e, i) => 1 + 0.34 * Math.sin(e * TAU * 2 + p[i]) + 0.26 * Math.sin(e * TAU * 5 + p[(i + 1) % 4]) + 0.16 * Math.sin(e * TAU * 9 + p[(i + 2) % 4]), foot = m.stem(m.level), up = w * 0.32;
    sheet(S, (rung ? [0, 1] : [0, 0.35, 0.7, 1]).map((o, i) => even(n).map((e) => { const a = e * TAU, r = m.girth(m.level) * 0.94 + w * o * lump(e, i % 4); return new Vector3(foot.x + Math.cos(a) * r, foot.y + (o < 1 ? up * (1 - o) ** 1.3 * lump(e, (i + 2) % 4) : -2.5), foot.z + Math.sin(a) * r); })), earth, (i, j, p) => [there(p.x / earth.mm[0]), there(p.z / earth.mm[1])], (i) => lerp(0.45, 0.95, i / (rung ? 1 : 3)), 1);
  }
  // what is left of the outer veil: shaggy rings round the foot
  if (b.collars && rung < 2) for (let c = 0; c < b.collars.n; c++) {
    const at = clamp((b.sunk + (1.05 + c * b.collars.high) * m.broad) / (m.high + b.sunk)), f = frame(at), r = m.girth(at), out = b.collars.wide * z * lerp(1, 0.55, c / b.collars.n), n = rung ? 7 : 14, ragged = (j, o) => { const a = ((j % n) / n) * TAU; return Math.max(0.12, 0.72 + 0.42 * Math.sin(a * 2 + c * 2.1 + m.own[19] * 6) + 0.34 * Math.sin((j % n) * 2.4 + c * 5 + o)); }, slope = (j) => m.broad * 0.13 * Math.sin(((j % n) / n) * TAU + c * 2.6 + m.own[19] * 9); if (at > 0.5) break;
    sheet(S, [[0.985, 0.9], [1, 0.15], [0.96, -0.55]].map(([w, up], i) => even(n).map((e, j) => about(f, r * w + (i === 1 ? out * ragged(j, 0) : 0), e * TAU + spin, slope(j) + out * up * (i ? 1.7 * ragged(j, 1.7) : 1)))), white, (i, j) => [there(j / n * 4), [0.9, 0.5, 0.05][i]], 0.75, 1);
  }
  // the veil between the margin and the stalk: whole, or torn and hanging as a ring
  const v = b.veil; if (v && m.g.turn < 128 && k.age < v.tears) {
    const f = frame(0.93), edge = rings(m, [0.985], sides, (s) => m.thick(s))[0], at = edge.map((p) => { const d = p.clone().sub(f.p), a = Math.atan2(d.dot(f.w), d.dot(f.u)); return about(f, m.girth(0.93) * 0.98, a, -0.12 * m.wide); });
    sheet(S, [edge, edge.map((p, j) => p.clone().lerp(at[j], 0.5).addScaledVector(m.axis, -0.05 * m.wide)), at], of('veil'), (i, j) => [there(j / sides * 6), 1 - i / 2], 0.6, -1);
  } else if (v?.hem && k.age < v.tears && rung < 2) { // (of a shut one its hem is seen, white and ragged between the margin and the stalk)
    const n = rung ? 12 : 26, wild = (e) => 0.55 + 0.3 * Math.sin(e * TAU * 3 + m.own[20] * TAU) + 0.22 * Math.sin(e * TAU * 7 + m.own[21] * TAU) + 0.14 * Math.sin(e * TAU * 13 + m.own[22] * TAU), wide = (v.hem * z) / m.g.arc;
    sheet(S, [(e) => 1 - wide * Math.max(0.12, wild(e)), (e) => 1 - 0.45 * wide * Math.max(0.12, wild(e)), () => 1].map((s, i) => even(n).map((e) => m.cap(s(e), e * TAU, [-0.12, -0.35, -0.2][i] * z))), white, (i, j) => [there((j / n) * 5), [0.1, 0.5, 0.9][i]], (i) => [0.9, 0.8, 0.5][i], -1);
  } else if (v && v.ring !== false && k.age >= v.tears) {
    const f = frame(clamp(v.at + lerp(-0.04, 0.04, m.own[20]))), r = m.girth(v.at), n = [30, 13, 6][rung], hang = v.long * z * lerp(0.8, 1.2, m.own[21]) * lerp(1, 0.86, m.old), wide = v.wide * z * lerp(1, 0.5, m.old), W = rung ? [0, 1] : [0, 0.3, 0.68, 1], ruffle = (a) => Math.sin(a * 5 + m.own[22] * TAU) * 0.5 + Math.sin(a * 8 + m.own[23] * TAU) * 0.4 + Math.sin(a * 2 + m.own[21] * TAU) * 0.4, tear = (a) => [0.13, 0.47, 0.71].reduce((s, o, i) => { const d = Math.abs(((a / TAU + o * (0.7 + m.own[20 + i]) + 2) % 1) - 0.5); return Math.max(s, (1 - smooth(0.02, 0.11, d)) * [0.75, 0.5, 0.35][i] * (v.torn ?? 1)); }, 0); // (torn up in two or three places)
    const skirt = (off) => W.map((w) => even(n).map((e) => { const a = e * TAU, q = ruffle(a); return about(f, r * (v.hem ? 1 + 1.3 * b.crooked : 1.01) + off * w + wide * Math.sin(w * Math.PI * 0.62) * (1 + 1.6 * v.wave * q * w), a, -hang * w ** 1.25 * (1 + 0.6 * v.wave * ruffle(a + 1.3) * w) * (1 - tear(a) * w)); }));
    const dusted = of('veil') !== white; sheet(S, skirt(0), of('veil'), (i, j) => [there(j / n * 6), 1 - W[i]], (i) => lerp(0.36, 0.5, W[i]) + (dusted ? 0.22 : 0), 1);
    if (!rung && dusted) sheet(S, skirt(-0.3 * z), white, (i, j) => [there(j / n * 6), 1 - W[i]], (i) => lerp(0.3, 0.45, W[i]), -1); // (the spores fall on its upper face only)
  }
  // the warts: as many and as large as on the button, now farther apart
  const w = b.warts; if (w && Q.wart) {
    const rnd = new Rng(`warts:${k.seed}`), dots = Q.wart[w.of?.[hue]] ?? Q.wart.all ?? Object.values(Q.wart)[0], many = Math.round(w.n * lerp(0.8, 1.2, m.own[16])), washed = w.washed ?? 0, small = clamp(z, 0.4, 1.3);
    for (let i = 0; i < many; i++) {
      const [jr, ja, js, jh, jt, jw, jp, je] = Array.from({ length: 8 }, () => rnd.next()), s = clamp(Math.sqrt(lerp((w.from ?? 0) ** 2, 1, (i + 0.5 + (jr - 0.5) * 0.9) / many)) * 0.965), a = i * GOLDEN + (ja - 0.5) * 0.5, across = lerp(w.size[0], w.size[1], js ** 1.4) * 0.5 * small * lerp(0.72, 1.08, smooth(0.05, 0.42, s)) * lerp(1, 0.55, smooth(0.72, 1, s)) * lerp(1.35, 1, smooth(0, 0.4, k.age)); if (jw < washed + 0.25 * m.old * washed) continue; if (rung === 2 && js < 0.35) continue;
      const dot = dots[Math.floor(jp * dots.length * 0.999)];
      const p = m.cap(s, a), e = 0.02, N = m.cap(Math.min(1, s + e), a).sub(m.cap(Math.max(0, s - e), a)).cross(m.cap(s, a + 0.06).sub(m.cap(s, a - 0.06))); if (s < 0.03) N.copy(m.axis).negate(); N.normalize().negate();
      if (w.flap) { // (a scale the skin has torn into: it lies on it where it is fast, stands off at its tip, and is lit as the skin is; from some steps on the picture of the skin has them)
        if (rung === 2 || (rung && js < 0.5)) continue;
        const o = w.rings ? lerp(s, Math.max(w.from ?? 0, Math.round(s * w.rings) / w.rings), 0.6) * 0.985 : s, wide = lerp(w.size[0], w.size[1], js ** 1.7) * 0.5 * small * lerp(0.6, 1.1, o) * lerp(0.5, 1, smooth(0, 0.7, k.age)), half = wide / Math.max(2, m.line(o)[0]), long = (wide * lerp(0.7, 2.4, jt)) / m.g.arc, tip = lerp(0.25, 0.95, jw), C = rung ? [-1, 1] : [-1, lerp(-0.6, -0.1, je), lerp(0.1, 0.6, jp), 1], ragged = (c) => (rung ? 1 : 0.6 + 0.4 * Math.sin(9 * c + 40 * ja)) * (1 - 0.3 * Math.abs(c)), up = -w.high * small * lerp(0.3, 1.5, jh);
        const own = sheet(S, [0, 1].map((h) => C.map((c) => m.cap(Math.min(1, o + h * long * ragged(c)), a + half * (c * (h ? tip : 1) + h * 1.4 * (jp - 0.5)), h ? up : 0.12))), dry === 'split' ? skin : dot, (h, c) => (dry === 'split' ? disc(Math.min(0.97, o + h * long), a + half * C[c]) : [0.5 + 0.32 * C[c], 0.3 + 0.4 * h]), (h) => (h ? 0.95 : 0.6), -1, false); // (where drought has split the skin they are pieces of it)
        for (const i of own.flat()) for (const [k, v] of [N.x, N.y, N.z].entries()) S.nrm[3 * i + k] = lerp(S.nrm[3 * i + k], v, 0.7); continue;
      }
      const ux = new Vector3().crossVectors(N, Math.abs(N.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(), uz = new Vector3().crossVectors(N, ux), plate = !rung && js > 0.5, n = rung ? (rung === 1 ? 4 : 3) : plate ? (js > 0.78 ? 8 : 6) : 5, up = w.high * small * lerp(0.7, 1.25, jh) * Math.min(1, (2 * across) / (0.6 * w.size[1])) * (rung === 2 ? 0.6 : 1), turnBy = jt * TAU, grow = rung ? 1.12 : 1, pu = 0.5 + 0.12 * (jp - 0.5), pv = 0.5 + 0.12 * (je - 0.5), rim = [], top = []; // (a torn flake with an edge; from some steps on a low hump)
      for (let c = 0; c < n; c++) {
        const g = ((c + 0.3 * Math.sin(c * 2.6 + je * 9)) / n) * TAU + turnBy, l = across * grow * (1 + 0.24 * Math.sin(2 * g + jp * 9) + 0.15 * Math.sin(3 * g + je * 9) + 0.1 * Math.sin(5 * g + jh * 9)), d = ux.clone().multiplyScalar(Math.cos(g)).addScaledVector(uz, Math.sin(g)), at = (e) => [pu + 0.42 * e * Math.cos(g), pv + 0.42 * e * Math.sin(g)];
        rim.push(corner(S, p.clone().addScaledVector(d, l).addScaledVector(N, -0.3), N.clone().multiplyScalar(plate ? 0.25 : 0.75).add(d), dot, ...at(1), plate ? 0.5 : 0.8)); if (plate) top.push(corner(S, p.clone().addScaledVector(d, l * 0.82).addScaledVector(N, up * (0.72 + 0.5 * Math.abs(Math.sin(c * 2.3 + jh * 7)))), N.clone().addScaledVector(d, 0.35), dot, ...at(0.86), 1));
      }
      if (plate) for (let c = 0; c < n; c++) { const e = (c + 1) % n; S.tri(rim[c], rim[e], top[c]); S.tri(rim[e], top[e], top[c]); }
      const heart = corner(S, p.clone().addScaledVector(N, up * (plate ? 0.92 : 1)).addScaledVector(ux, (jh - 0.5) * across * 0.5), N, dot, pu, pv, 1), edge = plate ? top : rim; for (let c = 0; c < n; c++) S.tri(edge[c], edge[(c + 1) % n], heart);
    }
    // crumbs of the veil along the margin
    if (b.crumbs && rung < 2) for (let i = 0, many = Math.round(b.crumbs * (rung ? 0.45 : 1) * (1 - 0.75 * m.old)); i < many; i++) {
      const [ja, js, jw, jt] = Array.from({ length: 4 }, () => rnd.next()), a = ((i + ja) / many) * TAU, s = lerp(0.95, 1, js), w1 = lerp(b.crumb[0], b.crumb[1], jw ** 1.8) * small * (rung ? 1.4 : 1), p = m.cap(s, a), N = m.cap(Math.min(1, s + 0.02), a).sub(m.cap(s - 0.02, a)).cross(m.cap(s, a + 0.06).sub(m.cap(s, a - 0.06))).normalize().negate(), x = new Vector3().crossVectors(N, UP).normalize(), y = new Vector3().crossVectors(N, x), dot = dots[Math.floor(jt * dots.length * 0.999)];
      const rim = [0, 1, 2, 3].slice(0, rung ? 3 : 4).map((c, _, l) => { const g = (c / l.length) * TAU + jt * 6, d = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); return corner(S, p.clone().addScaledVector(d, w1 * (0.8 + 0.5 * Math.abs(Math.sin(c * 2 + ja * 9)))).addScaledVector(N, -0.2), N.clone().multiplyScalar(0.6).add(d), dot, 0.5 + 0.3 * Math.cos(g), 0.5 + 0.3 * Math.sin(g), 0.75); }), top = corner(S, p.clone().addScaledVector(N, w1 * 0.8), N, dot, 0.5, 0.5, 1); for (let c = 0; c < rim.length; c++) S.tri(rim[c], rim[(c + 1) % rim.length], top);
    }
  }
  return { S, m };
}

const KINDS = { cap: drawCap, shelf: drawShelf, tooth: drawTooth, mane: drawMane, morel: drawMorel, puff: drawPuff }, PLANS = { puff: (k, b) => planPuff(k, b), cap: (k, b) => planCap(k, b), morel: (k, b) => planMorel(k, b), tooth: (k, b) => planTooth(k, b) }; // (how wide each is, and where its stalk ends)

/** One fruiting body with its three rungs, as blooms.js places it: metres from its foot. */
export function growMushroom(k, b, map) {
  const made = [0, 1, 2].map((rung) => KINDS[b.kind](k, b, map, rung)), lods = made.map((q) => q.S.done()), P = lods[0].attributes.position; let height = 0, radius = 0;
  for (let i = 0; i < P.count; i++) { height = Math.max(height, P.getY(i)); radius = Math.max(radius, Math.hypot(P.getX(i), P.getZ(i))); }
  return { lods, height, radius, foot: made[0].m.broad / 1000, top: [0, 0], hub: new Vector3(0, height * 0.7, 0), snow: false, count: { mushrooms: 1 } };
}

/** What has come up in a bed, each with its age, its size, its colour and the room it has found: { up: [{ stem, s: its spot, k: planCap's, rnd, age }], b: the body, map: the skins } */
export function comeUp(spots, cfg, spec) {
  const b = { ...BODY, ...spec.head, ...spec.forms?.[cfg.headForm], dials: cfg }, map = { pieces: spec.pieces, colours: spec.colours }, off = cfg.bloomOff ? 1 : 0, colours = spec.colours?.length ?? 1; if (b.warts && cfg.washed != null) b.warts = { ...b.warts, washed: cfg.washed }; if (cfg.bruised != null) b.bruised = cfg.bruised; if (cfg.split != null) b.split = cfg.split;
  const all = []; for (const stem of spots) {
    const s = stem.spot, r = new Rng(`spot:${s.key}`), a = Array.from({ length: 8 }, () => r.next()), age = (cfg.growth ?? 0.65) + (cfg.mixedAges ?? 0.4) * (0.22 - 0.95 * s.late); if (off || (age < -0.03 && b.kind !== 'shelf')) continue;
    const size = (cfg.headSize ?? 1) * (s.size ?? 1) * Math.exp((a[0] + a[1] + a[2] - 1.5) * (cfg.sizeVary ?? 0.3)), k = { seed: s.key, age: clamp(age), size, n: s.n, part: s.part, colour: ((cfg.colour ?? 0) + (a[3] < (cfg.colourMix ?? 0) ? 1 : 0)) % colours, spot: s, aim: s.aim ? s.aim.clone().multiplyScalar(1000 * size) : null };
    all.push({ stem, s, k, rnd: a[4], age });
  }
  const up = all.filter((q) => q.age >= -0.03); // (brackets leave room for those as well that are still to come)
  if (b.kind === 'shelf') makeRoomForShelves(all, b, cfg.growth ?? 0.65); else if (b.kind === 'tooth' || b.kind === 'puff') moveOver(up, b); else if (PLANS[b.kind]) makeRoom(up, b);
  return { up, b, map };
}

/**
 * All that has come up in a bed (species.foliage):
 *   growth      how far the oldest of them are: 0 buttons, 0.5 half open, 1 old       mixedAges  how far the others are behind them; what is not up yet is not there
 *   headSize    x                   sizeVary  how unlike they are in size             headForm  another shape the species has (spec.forms, by its name)
 *   colour, colourMix  as of flowers (flower-heads.js)          washed  the share of its warts that rain has taken     bruised  the share of them whose stalk is stained blue     split  how far drought has split their skins     bloomOff  none just now
 * spots: the bed's (mushroom-bed.js), each a foot and the way out of what it grows from.
 * @returns {Map} for blooms.js buildBlooms
 */
export function planMushrooms(spots, stems, cfg, rng, spec) {
  const plan = new Map(), { up, b, map } = comeUp(spots, cfg, spec);
  for (const { stem, s, k, rnd } of up) plan.set({ stem, i: 0 }, { name: 'head', piece: growMushroom(k, b, map), matrix: new Matrix4().makeTranslation(s.p.x, s.p.y, s.p.z), wind: 0, centre: s.p.clone(), clear: 0, rnd });
  return setDown(plan, [...drawPats(stems, map), ...drawEnds(stems, map)]); // (what they grow in, the sawn ends of what they grow on)
}
const setDown = (plan, pieces) => { for (const [i, piece] of pieces.entries()) plan.set({ stem: piece.stem, i: i + 1 }, { name: 'end', piece, matrix: new Matrix4(), wind: 0, centre: new Vector3(), clear: 0, rnd: 0.5 }); return plan; };
/** The same of a bed on which nothing is shown to grow: the sawn ends alone, without which its wood would be open pipes. */
export const planEnds = (stems, spec) => setDown(new Map(), drawEnds(stems, { pieces: spec.pieces, colours: spec.colours }));

/** Those without a stalk to lean: the later one has come up beside the earlier, touching it, or as far off as the room it looks for. */
function moveOver(up, b) {
  const all = up.map((q) => ({ q, r: PLANS[b.kind](q.k, b).wide / 1000 }));
  for (let n = 0; n < 12; n++) for (let j = 1; j < all.length; j++) for (let i = 0; i < j; i++) {
    const a = all[i].q.s, c = all[j].q.s, want = Math.max(0.9 * (all[i].r + all[j].r), c.room ?? 0), x = c.p.x - a.p.x, z = c.p.z - a.p.z, d = Math.hypot(x, z) || 1e-4; if (d >= want || a.n.y < 0.9 || c.n.y < 0.9) continue;
    c.p = c.p.clone().add(new Vector3((x / d) * (want - d), 0, (z / d) * (want - d)));
  }
}

/** Where a mushroom of a group stands (mm): its cap, how wide it is, and its stalk, some points of it with how far each follows when the cap is drawn aside. */
const standing = (q, b) => { const m = PLANS[b.kind](q.k, b), f = q.s.p.clone().multiplyScalar(1000); return { q, m, x: f.x + m.end.x, y: f.y + m.end.y, z: f.z + m.end.z, r: Math.max(m.wide, m.broad) * 1.04, dx: 0, dz: 0, stalk: m.stem ? [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1].map((t) => { const p = m.stem(t); return [f.y + p.y, f.x + p.x, f.z + p.z, t * t * (3 - 2 * t)]; }) : [] }; }; // (a morel's plan knows no stalk: there caps make room for caps alone)

/** Two caps at one height: [how far they stand in each other, the way from the first to the second (x, z), how far apart they would have to be], or null. */
function pressed(a, c) {
  const want = a.r + c.r, ex = c.x + c.dx - a.x - a.dx, ez = c.z + c.dz - a.z - a.dz, d = Math.hypot(ex, ez) || 1e-3, low = Math.min(a.m.depth, c.m.depth) + 0.35 * Math.min(a.r, c.r);
  return d >= want || Math.abs(a.y - c.y) > low ? null : [want - d, ex / d, ez / d, want];
}

/** The stalk of a and the cap of c: [how far the one stands in the other, the way from the stalk to the cap (x, z), how far the stalk follows its cap there], or null. */
function pierced(a, c) {
  let worst = null; for (const y of [c.y + 0.5 * c.m.depth, c.y - 0.35 * c.r]) {
    const i = a.stalk.findIndex((p) => p[0] >= y); if (i < 1) continue; // (c is higher than its cap, or lower than its foot)
    const [p, q] = [a.stalk[i - 1], a.stalk[i]], g = (y - p[0]) / (q[0] - p[0] || 1), w = lerp(p[3], q[3], g), ex = c.x + c.dx - lerp(p[1], q[1], g) - a.dx * w, ez = c.z + c.dz - lerp(p[2], q[2], g) - a.dz * w, d = Math.hypot(ex, ez) || 1e-3, far = c.r + a.m.thin * 1.1 - d; if (far > (worst?.[0] ?? 0)) worst = [far, ex / d, ez / d, w];
  }
  return worst;
}

/** The pairs of a group that still stand in each other: [the smaller one, the larger one, 'cap' or 'stalk']. A little pressing is as in life. */
export function crowded(up, b) {
  const all = up.map((q) => standing(q, b)), out = []; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const [c, a] = all[i].r < all[j].r ? [all[i], all[j]] : [all[j], all[i]], p = pressed(a, c), s = pierced(a, c) ?? pierced(c, a); if (p && p[0] > 0.12 * p[3]) out.push([c.q, a.q, 'cap']); else if (s && s[0] > 0.18 * c.r) out.push([c.q, a.q, 'stalk']);
  }
  return out;
}

/** No cap grows into another, and no stalk through a cap: where two would meet their stalks lean apart, the smaller one's more; and who finds no room all the same has stayed young: a small knob at the feet of the others. */
function makeRoom(up, b) {
  const all = up.map((q) => standing(q, b));
  for (let n = 0; n < 40; n++) for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], c = all[j], p = pressed(a, c); if (p) { const [far, x, z, want] = p, push = far * 0.5, sa = c.r / want, sc = a.r / want; a.dx -= x * push * sa; a.dz -= z * push * sa; c.dx += x * push * sc; c.dz += z * push * sc; }
    for (const [s, o] of [[a, c], [c, a]]) { const t = pierced(s, o); if (!t) continue; const [far, x, z, w] = t; if (o.r <= s.r) { o.dx += x * far * 0.5; o.dz += z * far * 0.5; } else { const by = (far * 0.5) / Math.max(0.35, w); s.dx -= x * by; s.dz -= z * by; } }
  }
  for (const o of all) { const far = Math.hypot(o.dx, o.dz), most = o.m.high * lerp(0.15, 0.42, smooth(0.15, 0.5, o.q.k.age)), f = far > most ? most / far : 1; if (far > 0.5) o.q.k.aim = (o.q.k.aim ?? new Vector3()).add(new Vector3(o.dx * f, 0, o.dz * f)); }
  if (all[0]?.stalk.length) for (let n = 0; n < 14; n++) { const young = new Set(crowded(up, b).map(([q]) => q)); if (!young.size) break; for (const q of young) { const was = planCap(q.k, b).high; q.k.age *= 0.86; q.k.size *= 0.96; q.k.aim?.multiplyScalar(planCap(q.k, b).high / was); } }
}
