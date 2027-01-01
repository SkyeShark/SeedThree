// Old wood as geometry: the twisted trunk of a tree some thousands of years old, its dead limbs, stubs and roots.
//
// A trunk like that is no tube. It is a bundle of cords, each with a root at its foot and a limb at its head, wound round one another as the grain
// winds; where one has died, ice and sand have cut the hollows between it and the next deeper every winter. So a stem drawn here (stem.wood, made by
// deadwood.js) is a ring of cords, round, sharp-edged or flat as a board, each of some smaller ones, with creases between them:
//   - the mesh's columns run WITH the grain, one in every crease, one on every crest: a crease stays sharp however far the wood turns, and the picture of
//     the fibres (its v) follows the spiral of itself;
//   - toward the ground the small cords run out, neighbours merge, and a few unequal buttresses spread into roots and go on below it;
//   - the grain parts round a limb's foot, and the wood swells there;
//   - an end is torn away along the grain to a long splinter, or rounded off by the weather; no end is open;
//   - what is left of the bark stands up a little from the wood (stem.wood.bark), and thins out over a hand's breadth.
//
// stem.wood = {
//   upright            a trunk: its columns' angles are the world's (from x toward z), however it leans
//   cords: [{ at, half, high, edge, cleft, tone, slow, parts: [{ a, b, high }] }]   going round it: middle and half width (radians), crest height,
//                      the shape of its back (1.2 an edge, 2 a rope, 4 a board), how far the cleft after it opens, its colour
//   flares: [{ at, wide, much, high }]   a trunk: the roots it spreads into, where, how wide (radians), how far and from how high up (shares of its foot's)
//   depth, fine        how deep the hollows between the cords are, and those between their parts (shares of the radius)
//   turn, sway         the grain's spiral (radians a metre), and how it wanders on its way
//   curl, curls        how far it curls from side to side (share of the radius), and [how often, chance, chance]
//   knots: [{ phi, s, r }]   the feet of its limbs
//   scars: [{ part, from, to, deep }]   where a board has split off one of its parts
//   bark               null: none left; { strips: [{ at, half, top, foot }], feet: [{ phi, s, r }], lift, torn: [how much of it is in patches, chance] }: where some lives (barkOn)
//   columns, u, order  the mesh's columns [{ cord, x, rank, crease }], how far round each lies (metres), and in what order a coarser mesh takes them
//   out                the ring at which it comes out of the wood it grew from: every level draws it
//   end                null, or { from, torn, phi, off, chance, steps: [[where, how much]] }: its last stretch, from so many metres on: torn, in steps (toward the side phi the
//                      splinter is left standing), or worn, its point `off` the middle; `edge`: a torn trunk's ends not at a point but along an edge, where the break is so far from the middle (share)
//   below              a trunk: how far it goes on below the tree's own foot (metres)
//   whole              of a stem that ends along an edge: the ring from which its end begins; coarser levels keep the rings from there on, or the edge would run to one point
//   open               its last ring is no point: a saw has gone through it (felled-wood.js lays the cut on it: rimOf)
//   tones              [from, to] along the stem, added to the cords' own
//   v                  where on the picture's length it begins (metres): no two limbs show the same piece
// }
// For the mesher (branch-mesh.js): oldWoodTriangles(stem, opts) and drawOldWood(stem, opts, out). The attribute aDead holds [how bare, its colour
// 0 dark skin .. 0.5 silver .. 1 gold, how deep in a hollow].

import { Vector3 } from 'three/webgpu';

const TAU = Math.PI * 2, X = new Vector3(1, 0, 0), UP = new Vector3(0, 1, 0);
export const clamp = (t, a = 0, b = 1) => Math.max(a, Math.min(b, t)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const around = (a) => a - TAU * Math.round(a / TAU);

// ---- the line of a stem ------------------------------------------------------------

/** A stem's rings: how far along each lies, its direction and the two axes across it, turning as little as they can. */
export function lineOf(points, upright = false) {
  const n = points.length, arc = [0], T = [], N = [], B = [], t = new Vector3();
  for (let i = 1; i < n; i++) arc.push(arc[i - 1] + points[i].distanceTo(points[i - 1]));
  for (let i = 0; i < n; i++) {
    t.subVectors(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]); if (t.lengthSq() < 1e-12) t.copy(T[i - 1] ?? UP); T.push(t.clone().normalize());
    const a = i ? N[i - 1].clone() : (upright ? X : UP).clone(); a.addScaledVector(T[i], -a.dot(T[i])); if (a.lengthSq() < 1e-4) a.copy(upright ? UP : X).addScaledVector(T[i], -(upright ? UP : X).dot(T[i]));
    N.push(a.normalize()); B.push(new Vector3().crossVectors(N[i], T[i]).normalize());
  }
  return { points, arc, T, N, B, long: arc[n - 1] };
}
/** The line at `s` metres: { p, t, n, b, i, f } (between ring i and the next, share f). */
export function lineAt(line, s) {
  const { points, arc, T, N, B } = line; let i = 0; while (i < arc.length - 2 && arc[i + 1] < s) i++;
  const f = clamp((s - arc[i]) / Math.max(1e-9, arc[i + 1] - arc[i])), mix = (A) => A[i].clone().lerp(A[i + 1], f);
  return { p: mix(points), t: mix(T).normalize(), n: mix(N).normalize(), b: mix(B).normalize(), i, f };
}
export const mixAt = (list, { i, f }) => list[i] * (1 - f) + list[i + 1] * f;

// ---- the cross-section ---------------------------------------------------------------

/** A ring of cords: `n` of them, no two alike. `apart`: each draws from a stream of its own, so that one of them parting once more changes none of the others. */
export function cordsOf(rng0, n, { uneven = 0.45, clefts = 0.35, fine = 1, apart = false } = {}) {
  const wide = Array.from({ length: n }, () => rng0.range(1 - uneven, 1 + uneven)), sum = wide.reduce((a, b) => a + b, 0); let a = rng0.range(0, TAU);
  return wide.map((w, i) => {
    const rng = apart ? rng0.own(i) : rng0, cut = apart ? rng.own('parts') : rng, half = (Math.PI * w) / sum, at = a + half, m = Math.max(1, Math.round(fine * half * rng.range(0.8, 1.25))), cuts = [-1]; a += 2 * half;
    for (let k = 1; k < m; k++) cuts.push(-1 + (2 * (k + cut.range(-0.22, 0.22))) / m); cuts.push(1);
    return {
      at, half, high: rng.range(0.7, 1), edge: rng.next() < 0.35 ? rng.range(1.15, 1.45) : rng.next() < 0.6 ? rng.range(1.8, 2.4) : rng.range(3, 4.5), cleft: rng.next() < clefts ? rng.range(0.45, 1) : 0,
      tone: rng.next(), slow: [rng.range(0, TAU), rng.range(0.7, 1.5)], parts: cuts.slice(1).map((b, k) => ({ a: cuts[k], b, high: cut.range(0.55, 1) })),
    };
  });
}
const back = (x, edge) => Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(x)) ** edge));
const tall = (c, s) => c.high * (1 + 0.15 * Math.sin(s * c.slow[1] + c.slow[0]) + 0.08 * Math.sin(s * 2.6 * c.slow[1] + 3 * c.slow[0]));

/** How high the wood stands on cord `i`, `x` of its half width from its middle, `s` metres up: 1 a crest, 0 the floor of the deepest cleft. */
function heightOn(w, i, x, s, fine = w.fine) {
  const c = w.cords, N = c.length, own = c[i], side = x < 0 ? -1 : 1, next = c[(i + side + N) % N], gap = side > 0 ? own : next, near = smooth(0.62, 1, Math.abs(x));
  let h = tall(own, s) * back(x * 0.93, own.edge);
  if (near > 0) { const open = gap.cleft * smooth(-0.5, 0.6, Math.sin(s * 0.8 * gap.slow[1] + gap.slow[0] * 2)); h = lerp(h, Math.min(h, tall(next, s) * back(0.93, next.edge)) * (1 - open), near); }
  const p = own.parts.find((q) => x <= q.b) ?? own.parts.at(-1), y = (2 * x - p.a - p.b) / Math.max(1e-6, p.b - p.a); // (the smaller cords it is made of)
  h *= 1 - fine * (1 - p.high * back(y * 0.95, 1.7));
  for (const q of w.scars ?? []) if (q.part === p && s > q.from && s < q.to) h -= q.deep * smooth(0, 0.35, Math.min(s - q.from, q.to - s)); // (where a board has split off: it thinned out along the grain)
  return h;
}
/** Which cord lies toward `phi`, and where on it: [cord, x]. */
export function cordAt(w, phi) {
  let best = 0, x = 0, far = Infinity; for (let i = 0; i < w.cords.length; i++) { const c = w.cords[i], y = around(phi - c.at) / c.half; if (Math.abs(y) < far) { far = Math.abs(y); best = i; x = y; } }
  return [best, clamp(x, -1, 1)];
}
export const turnAt = (w, s) => w.turn * s + w.sway[0] * Math.sin(s * w.sway[2] + w.sway[1]) - w.sway[0] * Math.sin(w.sway[1]);

/** How far out the wood reaches at (cord i, x), `s` metres up a stem of radius r there: [metres, how deep in a hollow (0..1)]. */
export function reachOf(w, i, x, s, r, foot) {
  if (!w.cords.length) return [r, 0];
  const c = w.cords[i], phi = c.at + x * c.half, up = foot ? Math.max(0, s - foot.sink - w.below) : 9, low = foot ? clamp(1 - up / foot.height) ** 2.4 : 0, merged = foot ? smooth(0.75, 0.05, up / Math.max(0.5, foot.height * 0.8)) : 0, h = heightOn(w, i, x, s, w.fine * (1 - merged)), depth = w.depth * (1 - 0.72 * merged); let k = 1 + depth * (h - 0.7), hollow = clamp((0.8 - h) * 1.5) * Math.min(1, depth * 2.2);
  if (foot) { // it spreads into its roots, the hollows between them stay
    let root = 0; for (const f of w.flares) { const d = around(phi - f.at) / f.wide; if (d * d < 6) root += f.much * Math.exp(-d * d) * clamp(1 - up / (foot.height * f.high)) ** 2.2; }
    k += foot.spread * (0.16 * low + 0.8 * root); hollow = Math.max(hollow, low * clamp(0.75 - 1.2 * root));
  }
  let out = r * Math.max(0.16, k);
  for (const q of w.knots) { const dz = (s - q.s) / q.r; if (dz > 4 || dz < -7) continue; const d = (around(phi - q.phi) * r) / q.r; out += 0.4 * q.r * Math.exp(-(d * d) / 2.2 - (dz > 0 ? dz * dz / 2 : dz * dz / 9)); }
  return [out, hollow];
}
/** Smooth chance along a line: -1..1, features about 1 long, `k` which line. */
export function rough(x, k) { const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f), h = (n) => { const s = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }; return h(i) * (1 - t) + h(i + 1) * t; }

/** How much bark lies at phi, s metres up: 1 whole, 0 bare wood. It thins out from the middle of a strip to its edges and over its last metre. */
export function barkOn(w, phi, s, r) {
  const b = w.bark; if (!b) return 0; if (b === 1) return 1; let c = 0;
  for (const q of b.strips) { const half = q.half * (1 - 0.35 * clamp(s / q.top)); c = Math.max(c, (1 - smooth(0.25, 1.15, Math.abs(around(phi - q.at)) / half)) * (1 - smooth(q.top - 1.1, q.top, s)) * smooth(q.foot - 0.2, q.foot + 0.4, s)); }
  for (const q of b.feet) { const d = Math.hypot((around(phi - q.phi) * r) / (1.9 * q.r), (s - q.s) / ((s > q.s ? 2.6 : 7) * q.r)); c = Math.max(c, 1 - smooth(0.3, 1.2, d)); }
  return b.torn ? c * clamp(1 + 0.95 * b.torn[0] * (Math.sin(s * 2.7 + phi * 3 + b.torn[1]) * Math.sin(s * 1.3 - phi * 5 + 2 * b.torn[1]) - 0.25)) : c;
}

// ---- its mesh ------------------------------------------------------------------------

/** The columns of a stem's mesh: a crease or a crest each, `sides` on a stem without cords; then how far round each lies. */
export function layColumns(stem, { sides = 5, flanks = 1 } = {}) {
  const w = stem.wood, C = [];
  if (!w.cords.length) for (let j = 0; j < sides; j++) C.push({ phi: (j / sides) * TAU, rank: 0, much: w.uneven[j % w.uneven.length] });
  else w.cords.forEach((c, i) => c.parts.forEach((p, k) => {
    const top = c.parts.every((q) => q.high <= p.high), at = (y) => lerp(p.a, p.b, y), put = (x, rank, crease) => C.push({ cord: i, x, phi: c.at + x * c.half, rank, crease });
    put(p.a, k ? 3 : 1, true); if (flanks > 1) put(at(0.22), 5); put(at(0.5), top ? 0 : 2); if (flanks) put(at(0.78), 4);
  }));
  // (the picture's two ends meet in a crease, on the side where no bark lies)
  const far = (w.bark?.strips[0]?.at ?? 0) + Math.PI, from = C.filter((c) => c.crease || c.much).reduce((a, b) => (Math.abs(around(b.phi - far)) < Math.abs(around(a.phi - far)) ? b : a)).phi; for (const c of C) c.phi = from + ((((c.phi - from) % TAU) + TAU + 1e-7) % TAU);
  C.sort((a, b) => a.phi - b.phi); w.columns = C;
  // in what order a coarser mesh takes them: the crests of the cords first, then the hollows between them, each as far round from those it has as can be
  const free = new Set(C.map((_, j) => j)), room = C.map(() => TAU); w.order = [];
  while (free.size) { let best = -1; for (const j of free) if (best < 0 || C[j].rank < C[best].rank || (C[j].rank === C[best].rank && room[j] > room[best] + 1e-6)) best = j; free.delete(best); w.order.push(best); for (const j of free) room[j] = Math.min(room[j], Math.abs(around(C[j].phi - C[best].phi))); }
  // how far round each lies, at a third of its length: the picture is laid by that, so it is not stretched on the flanks of a cord
  const line = lineOf(stem.points, w.upright), s = line.long * 0.33, r = mixAt(stem.radii, lineAt(line, s)), out = C.map((c) => { const [k] = c.much ? [r * c.much] : reachOf(w, c.cord, c.x, s, r); return [k * Math.cos(c.phi), k * Math.sin(c.phi)]; }); w.u = [0];
  for (let j = 1; j <= C.length; j++) { const a = out[j - 1], b = out[j % C.length]; w.u.push(w.u[j - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); }
}
// What of it a level draws: which columns, which rings (always the one where it comes out of the wood it grew from, w.out; twice as many of a root's, that winds over the ground and into it), and how much wider so few corners must stand to look as thick.
function planOf(stem, opts) {
  const w = stem.wood, rung = Math.min(2, opts.foot ?? 0), all = w.columns.length, least = Math.min(all, w.least?.[rung] ?? (w.upright ? [16, 10, 7][rung] : 3)), many = Math.max(least, Math.min(all, Math.round(all * Math.min(1, opts.radialScale ?? 1)))), stride = Math.max(1, Math.round(opts.ringStride ?? 1)) * (rung && !stem.root ? 2 : 1), last = stem.points.length - 1, from = w.upright ? 0 : Math.min(w.out ?? 1, last - 1), rings = [];
  for (let i = 0; i < last; i++) if (i === 0 || (i - from) % stride === 0 || (i >= w.whole && (rung < 2 || (i - w.whole) % 2 === 0))) rings.push(i); rings.push(last);
  const cols = many === all ? w.columns.map((_, j) => j) : w.order.slice(0, many).sort((a, b) => a - b);
  return { cols, rings, wider: many === all || w.upright ? 1 : 1 + 0.45 * Math.max(0, 1 / many - 1 / 8) * 2 };
}
/** Exactly as many triangles as drawOldWood makes: every stem comes to a point at its end, and all but a trunk at their beginning, deep in the wood they grew from. */
export function oldWoodTriangles(stem, opts = {}) { const { cols, rings } = planOf(stem, opts); return cols.length * (2 * (rings.length - 1) - (stem.wood.upright ? 0 : 1) - (stem.wood.open ? 0 : 1)); }

/**
 * The end of a stem, from end.from metres on: where the wood of one column has gone to, [outward along the end's own side, across it] in shares of the radius, from [k cos, k sin] of its angle
 * against that side; and whether that is torn wood. `t` 0..1 through the end.
 *   torn: it broke, and tore away along its grain: a slope from the one side to a long splinter on the other, its face all ridges and grooves of fibres
 *   worn: weather has rounded it off, and it thins out to a point
 */
function endOf(end, t, x, y, j) {
  if (!end.torn) { const f = Math.max(0, 1 - t ** 1.45) ** 0.85; return [x * f + end.off * t * t, y * f, false]; }
  let gone = 0; for (const [at, much] of end.steps) gone += much * smooth(at - 0.13, at + 0.13, t); const cut = -1.12 + (end.edge ? end.edge + 1.12 : 2.02) * (0.45 * t + 0.55 * gone), k = Math.hypot(x, y) || 1e-6, edge = Math.acos(clamp(cut, -1, 1)), a = Math.atan2(y, x), side = a < 0 ? -1 : 1; if (cut <= -1 || Math.abs(a) < edge) return [x, y, false];
  const u = (Math.abs(a) - edge) / Math.max(1e-6, Math.PI - edge), wide = Math.sqrt(Math.max(0, 1 - cut * cut)), groove = (0.2 * rough(j * 0.9 + 0.35 * t, end.chance) + 0.14 * rough(j * 0.31 + 5, end.chance + 3)) * wide * smooth(0, 0.25, u) * (end.edge ? 0.5 * (1 - smooth(0.5, 1, t)) : 1); // (each fibre stands a little higher or lower than the next, all the way; towards an edge less and less)
  return [Math.min(cut + groove, 0.98) * Math.min(1, k), side * wide * (1 - u) * Math.min(1, k), true];
}

/** One corner of a ring, before the stem's end does anything to it: column j, `s` metres up a stem of radius r there: { phi: which way, k: how far out (metres), hollow, bark }. */
function cornerOf(w, j, s, r, foot) {
  const col = w.columns[j], lift = w.bark?.lift ?? 0; let phi = col.phi, [k, hollow] = col.much ? [r * col.much, 0] : reachOf(w, col.cord, col.x, s, r, foot);
  for (const q of w.knots) { const dz = (s - q.s) / q.r, e = around(phi - q.phi) * r / q.r; if (dz > 4 || dz < -5 || Math.abs(e) > 4) continue; phi += (q.r / r) * 0.85 * (e / (Math.abs(e) + 0.5)) * Math.exp(-Math.abs(e) / 1.5 - (dz * dz) / 5); } // (the grain parts round a limb)
  const bark = barkOn(w, col.phi, s, r); if (lift && bark > 0) k += lift * smooth(0.25, 0.8, bark);
  if (!col.much) { const y = s / Math.min(0.3, 4 * r + 0.05), chip = Math.min(0.016, 0.05 * r); phi += (chip * 1.2 * rough(y, j) + w.curl * r * (Math.sin(s * w.curls[0] + 2.1 * Math.sin(col.phi + w.curls[2]) + w.curls[1]) + 0.6 * Math.sin(s * w.curls[0] * 2.3 - 3.3 * Math.sin(col.phi * 2 + w.curls[1])))) / r; k += chip * (0.9 * rough(y * 1.4 + 9, j) + 0.5 * rough(y * 3.1, j + 50)); } // (no edge of old wood runs straight)
  return { phi, k, hollow, bark };
}
const _out = new Vector3();
/** Sets p to a corner of the ring `at` where nothing has torn or worn it: toward `theta`, k metres from its middle. */
const onRing = (line, at, theta, k, p) => p.copy(line.points[at]).addScaledVector(_out.copy(line.N[at]).multiplyScalar(Math.cos(theta)).addScaledVector(line.B[at], Math.sin(theta)), k);

/**
 * The edge at which a torn trunk ends. Of its last ring the corners that are left of the bark side step up and down a little (`line`: along the trunk, `r`: its radius), and those of the wood side come to them, each to the
 * one it stands before: so both sides have the same corners there, and nothing gapes. `torn`: which of them are of the wood side, `across`: how far along the edge each stands (-1 to 1), `cols`: which columns they are.
 */
function meetAtEdge(row, torn, across, cols, { chance }, way, r) {
  const n = row.length, first = torn.findIndex((x, q) => !x && torn[(q + n - 1) % n]); if (first < 0) { const mid = row.reduce((m, p) => m.addScaledVector(p, 1 / n), new Vector3()); for (const p of row) p.copy(mid); return; } let many = 1; // (so few corners that none of them is left of the bark side: it closes in its middle)
  while (many < n && (many < 2 || !torn[(first + many) % n])) many++; // (two at the least: one alone would be a point)
  const lean = 0.5 * (((chance * 0.618) % 1) - 0.5); for (let i = 0; i < many; i++) { const q = (first + i) % n; row[q].addScaledVector(way, r * (lean * across[q] - 0.13 * (1 + rough(cols[q] * 1.7, chance + 7)))); }
  const rest = n - many, stands = Array.from({ length: rest }, (_, i) => many - 1 - Math.round((i / Math.max(1, rest - 1)) * (many - 1)));
  for (let i = many - 2; i >= 0; i--) if (!stands.includes(i)) row[(first + i) % n].copy(row[(first + i + 1) % n]); // (more corners of the bark side than of the wood side: those that nobody stands before go to the next)
  for (const [i, k] of stands.entries()) row[(first + many + i) % n].copy(row[(first + k) % n]);
}

/** Adds a stem to the mesher's lists ({ positions, normals, uvs, winds, centers, indices, bared, joins }); returns how many vertices that were. */
export function drawOldWood(stem, opts, out, first) {
  const w = stem.wood, { cols, rings, wider } = planOf(stem, opts), tile = opts.tileWorldSize ?? 1.5, line = lineOf(stem.points, w.upright), n = cols.length, m = rings.length, foot = stem.foot && w.upright ? stem.foot : null, end = w.end, last = stem.points.length - 1, side = new Vector3(), over = new Vector3();
  const P = [], info = []; let count = 0;
  for (let i = 0; i < m; i++) {
    const at = rings[i], s = line.arc[at], r = stem.radii[at], c = stem.points[at], turn = turnAt(w, s), point = (at === last && !w.open) || (at === 0 && !w.upright), t = end && s > end.from ? clamp((s - end.from) / Math.max(1e-6, line.long - end.from)) : 0, row = [], facts = [], tears = [], acrosses = [];
    if (t > 0) { const a = end.phi + turnAt(w, end.from); side.copy(line.N[at]).multiplyScalar(Math.cos(a)).addScaledVector(line.B[at], Math.sin(a)); over.copy(line.N[at]).multiplyScalar(-Math.sin(a)).addScaledVector(line.B[at], Math.cos(a)); }
    for (const j of cols) {
      const col = w.columns[j]; let { phi, k, hollow, bark } = cornerOf(w, j, s, r, foot), torn = false, across = 0;
      k *= wider;
      const theta = phi + turn, p = new Vector3().copy(c);
      if (point) { if (t > 0) p.addScaledVector(side, r * (end.torn ? 0.9 : end.off)); }
      else if (t > 0) { const a = theta - end.phi - turnAt(w, end.from), [x, y, gone] = endOf(end, t, (k / r) * Math.cos(a), (k / r) * Math.sin(a), j); p.addScaledVector(side, x * r).addScaledVector(over, y * r); torn = gone; across = y; }
      else onRing(line, at, theta, k, p);
      row.push(p); facts.push([torn && end.edge ? 1 : 1 - bark, torn ? 0.85 : col.much ? 0.5 : w.cords[col.cord].tone, torn ? 0.2 : hollow, torn && !!end.edge]); tears.push(torn); acrosses.push(across);
    }
    if (at === last && end?.edge) meetAtEdge(row, tears, acrosses, cols, end, line.T[at], r);
    P.push(row); info.push(facts);
  }
  // the light: of each corner the one of the wood to its left and to its right; at a point or an edge, that of the ring before it
  const along = new Vector3(), a = new Vector3(), b = new Vector3(), Lt = [], Rt = [], isPoint = (i) => (rings[i] === last && !w.open) || (rings[i] === 0 && !w.upright);
  for (let i = 0; i < m; i++) { const l = [], g = []; for (let q = 0; q < n; q++) { const p = P[i][q]; along.subVectors(P[Math.min(m - 1, i + 1)][q], P[Math.max(0, i - 1)][q]); a.subVectors(p, P[i][(q + n - 1) % n]); b.subVectors(P[i][(q + 1) % n], p); const L = new Vector3().crossVectors(along, a), R = new Vector3().crossVectors(along, b); if (L.lengthSq() < 1e-16) L.copy(R); if (R.lengthSq() < 1e-16) R.copy(L); if (L.lengthSq() < 1e-16) { L.subVectors(p, stem.points[rings[i]]); if (L.lengthSq() < 1e-16) L.copy(line.N[rings[i]]); R.copy(L); } l.push(L.normalize()); g.push(R.normalize()); } Lt.push(l); Rt.push(g); }
  for (const [i, k] of [[0, 1], [m - 1, m - 2]]) if (isPoint(i) || (i && end?.edge)) for (let q = 0; q < n; q++) { Lt[i][q].copy(Lt[k][q]); Rt[i][q].copy(Rt[k][q]); }
  const put = (p, nrm, u, i, q) => {
    const at = rings[i], c = stem.points[at], fact = info[i][q], s = line.arc[at]; out.positions.push(p.x, p.y, p.z); out.normals.push(nrm.x, nrm.y, nrm.z); out.uvs.push(u / tile, (s + w.v) / tile); out.winds.push(stem.winds?.[at] ?? 0.05); out.centers.push(c.x, c.y, c.z);
    out.bared?.push(fact[0], clamp(fact[1] + lerp(w.tones[0], w.tones[1], clamp(s / line.long)) + 0.16 * Math.sin(s * 1.9 + fact[1] * 40)), fact[2]); out.joins?.push(0, 0, 0); return first + count++;
  }, left = [], right = [], mean = new Vector3();
  for (let i = 0; i < m; i++) {
    const l = [], g = [];
    for (let j = 0; j <= n; j++) {
      const q = j % n, L = Lt[i][q], R = Rt[i][q], u = w.u[cols[q]] + (j === n ? w.u.at(-1) : 0), sharp = w.columns[cols[q]].crease && !info[i][q][3] ? L.dot(R) < 0.94 : L.dot(R) < 0.45;
      if (!sharp) { mean.addVectors(L, R).normalize(); const k = put(P[i][q], mean, u, i, q); l.push(k); g.push(k); } else { l.push(j > 0 ? put(P[i][q], L, u, i, q) : -1); g.push(j < n ? put(P[i][q], R, u, i, q) : -1); }
    }
    left.push(l); right.push(g);
  }
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) {
    let [p0, p1, q0, q1] = [right[i][j], right[i + 1][j], left[i][j + 1], left[i + 1][j + 1]];
    if (i === m - 2 && end?.edge) { // (the last strip bends over to the edge: where it looks another way than the ring before is lit, it takes light of its own)
      const k = (j + 1) % n, own = new Vector3().crossVectors(a.subVectors(P[i + 1][k], P[i][j]), b.subVectors(P[i][k], P[i + 1][j])).normalize(), u = w.u[cols[j]], u1 = w.u[cols[k]] + (k ? 0 : w.u.at(-1));
      if (Math.min(own.dot(Rt[i][j]), own.dot(Lt[i][k])) < 0.7) [p0, p1, q0, q1] = [put(P[i][j], own, u, i, j), put(P[i + 1][j], own, u, i + 1, j), put(P[i][k], own, u1, i, k), put(P[i + 1][k], own, u1, i + 1, k)];
    }
    if (!isPoint(i)) out.indices.push(p0, p1, q0); if (!isPoint(i + 1)) out.indices.push(q0, p1, q1);
  }
  return count;
}

/**
 * The edge of a saw's cut: the corners of a stem's first or last ring as a level draws it, going round, the very same numbers, so that what is laid on the cut meets the wood without a gap.
 * Each { p, under: where the wood's skin goes on to from there, bark: how much bark lies there (0..1) }.
 */
export function rimOf(stem, opts, far) {
  const w = stem.wood, { cols, rings, wider } = planOf(stem, opts), line = lineOf(stem.points, w.upright), foot = stem.foot && w.upright ? stem.foot : null, [end, next] = far ? [rings.at(-1), rings.at(-2)] : rings;
  const corner = (at, j) => { const s = line.arc[at], { phi, k, bark } = cornerOf(w, j, s, stem.radii[at], foot); return { p: onRing(line, at, phi + turnAt(w, s), k * wider, new Vector3()), bark }; };
  return cols.map((j) => ({ ...corner(end, j), under: corner(next, j).p }));
}
