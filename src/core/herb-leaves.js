// The leaves of herbs, each a bent sheet of its own: a milkweed's in pairs, a goldenrod's one by one up the stem, a bedstraw's in whorls, a mustard's from the ground, a jack-in-the-pulpit's of
// three leaflets.
//
// A herb is a few stems and on each a few dozen leaves, as long as a hand, that one looks at from a step away. What tells the species is how they change on the way up: how long they are, how
// far they stand off, how they bend over, whether they lie open or folded. So everything a leaf has is a function of its place on the stem: a number, the same for all, or stops, [[place, value], ...],
// place 0 the lowest node and 1 the uppermost. Every stem has its nodes (herbNodes), and whatever else grows out of them, the umbels of a milkweed, a goldenrod's side branches, asks for the same ones.
//
// Two steps, as with the fern (fern.js): planHerb lays every leaf once per plant, its midrib bending on its way, its margins waving, clear of the ground; buildHerb draws a rung from that plan. All rungs
// have the same leaves in the same places, with fewer rows. One merged mesh per rung in the leaf material, with the inputs that lights single leaves by (leaf-light.js: aThickness, with the way the sheet faces).
//
// The pictures (`cells`) are whole leaves in one atlas, upright, the midrib straight (scripts/texture/broad_leaves.py): { uv, mid, foot, long, wide, left, right, under }. The sheet is folded along the midrib and as
// wide at every row as its leaf is there, so that next to nothing of it is empty. `under` names the cell of its other side, where a species' leaves differ much beneath: then a second sheet lies a hair's breadth under the first,
// wherever a leaf stands so steep that one who walks by sees that side.
//
// WIND. A leaf goes with its stem: at its foot it moves as the bark does there, at its tip a little farther. Nothing flutters on its own, or its foot would leave the stem.

import { BufferAttribute, BufferGeometry, Mesh, Vector3 } from 'three/webgpu';
import { WIND_DIR } from './wind.js';
import { forGroves } from './fern.js';
import { Rng } from './rng.js';

const RAD = Math.PI / 180, TAU = Math.PI * 2, X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1), UP = new Vector3(0, 1, 0);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const DEFAULTS = {
  // where they stand
  nodes: { from: 0.12, to: 1, every: 0.1, count: 0, gather: 0, stray: 0.15 }, // from and to: shares of a stem's length; a node every so many metres, or `count` of them on every stem; gather: closer and closer toward the end (below 0: toward the foot); stray: how unevenly
  each: 2,             // leaves at a node: 1 one by one, 2 a pair, 3 and more a whorl
  turn: 90,            // from node to node (deg): 90 pairs across one another, 137.5 a spiral, 180 two ranks
  turnVary: 9,
  on: 'ends',          // which runs of the skeleton bear them: 'ends' the last ones, 'all' of them
  whole: false,        // true: a leaf's place is counted from the ground to the farthest tip above it, through every fork (a branched herb changes on its way up, not anew on every branch)
  ground: null,        // besides, leaves out of the ground round the foot of every stem: { count (a number, or [least, most]), spread (m: how far from the foot), and any of the values below }
  firstYear: null,     // a herb of two years: so many of its plants (0..1) are in their first, leaves from the ground and no stem; the others have their stem and no leaves from the ground
  // what each is like: a number, or stops
  long: 0.15,          // from foot to tip (m)
  wide: 1,             // its width against its picture's
  stalk: 0.01,         // its bare stalk (m),
  stalkThick: 0.0016,  // how thick that is (its radius, m),
  stalkLean: null,     // how far it leans where it leaves the stem or the ground (deg; null: with the leaf),
  stalkBend: 0,        // how much further by its end (deg),
  stalkCell: null,     // and the cell of its skin, a strip half round it (null: the colours of the midrib's foot)
  stalkRound: [6, 4, 3], stalkSteps: 6, // how a stalk longer than 5 cm is drawn: sides at the three rungs, and pieces from foot to end
  stalkUnder: false,   // true: it ends beneath its blade, not in it (a stout one would show above)
  lean: 60,            // how far it stands off the stem at its foot (deg): 0 up along it, 90 straight out, more: hanging
  arch: 40,            // how far it has bent over by its tip (deg; below 0: up)
  level: 0,            // 1: it stands off the upright, whichever way its branch leans; 0: off its branch
  fold: 16,            // how far its halves stand up from the midrib (deg)
  bulge: 0.3,          // how round its halves are, against flat ones
  wave: 0.12,          // how high its margins wave (share of its half width),
  waves: 2.4,          // and how often
  twist: 0,            // how far it turns about its own length by its tip (deg), to either side
  bow: 7,              // how far it bends aside (deg), to either side
  roll: 9,             // how far it lies over to one side (deg), to either side
  lost: 0,             // the share of them that has fallen
  vary: 0.12,          // how unlike they are: in length (share), and in every angle by as much in proportion
  pictures: null,      // which cells: [{ cell, share, from, to }], those between these places at random by their share; or a name
  leaflets: null,      // a leaf of several: [{ at (place on its stalk, 1 its end), turn (deg off its way, to the right; below 0 to the left), long (x), drop (deg, further down), cell (its own picture) }]
  // how it is drawn
  rows: [6, 4, 1],     // rows of a sheet at the near, the middle and the far rung (0: one flat piece from foot to tip)
  broad: [0.11, 0.15], // leaves shorter than the first have half as many; near by those longer than the second are round across, the others only folded
  flatFar: false,      // true: a sheet of the far rung lies flat, two points across instead of three
  farWide: 1, farLift: 0, // x: how wide it is there (a flat one shows a little less of itself than one that bends), and how much more its face is lit from above (a bent one has always a part that faces the sky)
  beneath: 0.66,       // the other side is drawn where a leaf's face looks up less than this (its normal's height, 0..1); 1: always
  thin: 0.35,          // how far the light and dark of leaves differs: aThickness, 0.4 to 1,
  tone: 0,             // and by how much those of a place are lighter (above 0) or darker than the others
  cells: null,
};
const HAIR = 0.0005;    // (m) between a leaf's two sheets

/** What `v` is at a place on the stem: a number is the same everywhere, stops [[place, value], ...] are joined by easy curves. */
export function along(v, s) {
  if (!Array.isArray(v)) return v;
  let i = 0; while (i < v.length - 1 && v[i + 1][0] < s) i++;
  if (i >= v.length - 1 || s <= v[0][0]) return s <= v[0][0] ? v[0][1] : v.at(-1)[1];
  return lerp(v[i][1], v[i + 1][1], smooth(v[i][0], v[i + 1][0], s));
}

/** The place `t` (0..1 of its length) on a stem: { p, y the way it runs, x and z across it, r its radius, wind }. */
export function onStem(stem, t) {
  const P = stem.points, run = [0]; for (let i = 1; i < P.length; i++) run.push(run[i - 1] + P[i].distanceTo(P[i - 1]));
  const want = clamp(t) * run.at(-1); let i = 0; while (i < P.length - 2 && run[i + 1] < want) i++; const f = clamp((want - run[i]) / Math.max(1e-9, run[i + 1] - run[i]));
  const way = (k) => new Vector3().subVectors(P[Math.min(P.length - 1, k + 1)], P[Math.max(0, k)]).normalize(), y = way(i).lerp(way(Math.min(P.length - 2, f > 0.5 ? i + 1 : Math.max(0, i - 1))), Math.abs(f - 0.5)).normalize();
  const x = new Vector3().copy(Math.abs(y.x) < 0.9 ? X : Z).addScaledVector(y, -(Math.abs(y.x) < 0.9 ? y.x : y.z)).normalize(), R = stem.radii, W = stem.winds;
  return { p: P[i].clone().lerp(P[i + 1], f), y, x, z: new Vector3().crossVectors(x, y), r: lerp(R[i], R[i + 1], f), wind: W ? lerp(W[i], W[i + 1], f) : 0.3, length: run.at(-1) };
}

/** A stem's own number: the same whatever the dials for heights and widths say, another on every plant: where it stands and which way it leans. One that stands alone in the middle leans along x whatever the seed: there it is how far. */
function own(stem, i) {
  const [a, b] = stem.points, e = stem.points.at(-1), way = (p, q) => Math.round(Math.atan2(q.z - p.z, q.x - p.x) * 5e3), far = (q) => Math.round(Math.atan2(q.x - a.x, q.y - a.y) * 2e4);
  return `${i}:${([a, b, e].some((p) => Math.abs(p.z) > 1e-9) ? [way({ x: 0, z: 0 }, a), way(a, b), way(a, e)] : [far(b), far(e)]).join(':')}`;
}

/** How far from the ground each run of a skeleton begins, and how far it is from there to the farthest tip above it (m): Map of { from, all }. */
function waysUp(stems) {
  const long = (s) => { let n = 0; for (let i = 1; i < s.points.length; i++) n += s.points[i].distanceTo(s.points[i - 1]); return n; }, out = new Map(), below = new Set(stems.flatMap((s) => s.children ?? []));
  const climb = (s, from) => { const own = long(s), above = Math.max(0, ...(s.children ?? []).map((c) => climb(c, from + own))); out.set(s, { from, all: from + own + above }); return own + above; }; for (const s of stems) if (!below.has(s)) climb(s, 0); return out;
}

/**
 * The nodes of a herb's stems: [{ stem, key, length, foot, nodes: [{ t, s (its place, 0 the lowest, 1 the uppermost), i, az (which way its first leaf looks), p, y, x, z, r, wind }] }]. Each stem is turned so that its longest leaves
 * go past its neighbours and not into them. The same for whoever asks: leaves and flowers.
 */
export function herbNodes(terminals, stems, herb) {
  const h = { ...DEFAULTS, ...herb, nodes: { ...DEFAULTS.nodes, ...herb?.nodes } }, n = h.nodes, bearers = h.on === 'all' && stems?.length ? stems : terminals, feet = bearers.map((s) => s.points[0]), out = [], ways = h.whole && stems?.length ? waysUp(stems) : null;
  const up = h.firstYear != null ? new Map((stems ?? terminals).flatMap((s) => (s.children ?? []).map((c) => [c, s]))) : null, yearOf = (s) => { let root = s; while (up.has(root)) root = up.get(root); return { young: new Rng(`year:${own(root, 0)}`).next() < h.firstYear, root: root === s }; }; // (a plant is in its first year or its second with all its branches)
  for (const [k, stem] of bearers.entries()) {
    const key = own(stem, k), rng = new Rng(`herb:${key}`), length = onStem(stem, 1).length, few = rng.range(0.9, 1.1), jitter = Array.from({ length: 96 }, () => [rng.vary(0, 1), rng.vary(0, 1)]), first = rng.range(0, TAU);
    const many = Math.max(1, Math.min(90, Math.round((n.count || 1 + ((n.to - n.from) * length) / n.every) * few))), nodes = [];
    for (let i = 0; i < many; i++) {
      const u = many > 1 ? clamp((i + (i && i < many - 1 ? jitter[i][0] * n.stray : 0)) / (many - 1)) : 1, e = n.gather >= 0 ? 1 - (1 - u) ** (1 + n.gather) : u ** (1 - n.gather), t = lerp(n.from, n.to, e);
      nodes.push({ t, s: ways?.has(stem) ? (ways.get(stem).from + t * length) / ways.get(stem).all : u, i, az: i * h.turn * RAD + jitter[i][1] * h.turnVary * RAD, ...onStem(stem, t) });
    }
    // the turn at which its leaves meet the fewest of those beside it
    const longest = nodes.reduce((m, q) => Math.max(m, along(h.long, q.s)), 0), near = feet.map((p, j) => ({ d: Math.hypot(p.x - feet[k].x, p.z - feet[k].z), a: Math.atan2(p.z - feet[k].z, p.x - feet[k].x), j })).filter((q) => q.j !== k && q.d > 1e-4 && q.d < 2.2 * longest);
    let best = first, least = Infinity;
    for (let c = 0; near.length && c < 24; c++) {
      const turned = first + (c / 24) * TAU; let cost = 0;
      for (const q of nodes) for (let j = 0; j < h.each; j++) for (const o of near) { const g = Math.max(0, Math.cos(q.az + turned + (j / h.each) * TAU - o.a)); cost += along(h.long, q.s) * (1 - o.d / (2.2 * longest)) * g ** 6; }
      if (cost < least) { least = cost; best = turned; }
    }
    for (const q of nodes) q.az += best;
    out.push({ stem, key, length, foot: stem.points[0], nodes, ...(h.firstYear != null && yearOf(stem)) });
  }
  return out;
}

/** The way out of the stem at a node, at the angle `az` round it. */
export const outward = (q, az) => q.x.clone().multiplyScalar(Math.cos(az)).addScaledVector(q.z, Math.sin(az));

/**
 * Every leaf of one plant.
 * @param {Array} terminals  the last runs of its skeleton; `stems`: all of them
 * @param {object} cfg       the species' foliage: { herb (see DEFAULTS), ground: where the ground lies on the plant (m), size }
 * @param {Rng} rng
 */
export function planHerb(terminals, cfg, rng, stems = terminals) {
  const h = { ...DEFAULTS, ...cfg.herb }, floor = (cfg.ground ?? 0) + 0.004, leaves = [], middle = new Vector3(), lot = rng.next(), beds = herbNodes(terminals, stems, h);
  for (const { foot } of beds) middle.addScaledVector(foot, 1 / Math.max(1, beds.length));
  for (const [k, bed] of beds.entries()) {
    if (bed.young) bed.stem.unseen = true; else for (const node of bed.nodes) for (let j = 0; j < h.each; j++) grow(h, node, node.az + (j / h.each) * TAU, `${bed.key}:${node.i}:${j}`, k, node.t);
    if (h.ground && (h.firstYear == null || (bed.young && bed.root))) { const g = { ...h, leaflets: null, ...h.ground }, node = { ...onStem(bed.stem, 0), s: 0, i: -1 }, r = new Rng(`${bed.key}:ground`), first = r.range(0, TAU), many = Math.round(Array.isArray(g.count) ? r.range(...g.count) : g.count), step = many === 2 ? 0.86 * Math.PI : 2.39996; for (let j = 0; j < many; j++) grow(g, { ...node, r: node.r + (g.spread ?? 0), s: many > 1 ? j / (many - 1) : 0 }, first + j * step, `${bed.key}:g${j}`, k, 0); }
  }
  giveWay(leaves, beds, h.cells, floor);
  return { leaves, cells: h.cells, rows: h.rows, broad: h.broad, beneath: h.beneath, flatFar: h.flatFar, farWide: h.farWide, farLift: h.farLift, stalkRound: h.stalkRound, middle, ground: cfg.ground ?? 0, lot, stems: beds.map((b) => b.stem) };

  function grow(g, node, az, key, stem, t) {
    // (every leaf draws the same numbers whatever becomes of it, so that a dial for the season moves nothing else)
    const r = new Rng(`leaf:${key}`), s = node.s, v = (name) => along(g[name], s), a = Array.from({ length: 16 }, () => r.next()), n = (i) => a[i] * 2 - 1, unlike = v('vary');
    const long = v('long') * (1 + unlike * n(0)) * (cfg.size ? cfg.size ** 0.4 : 1), angle = unlike / 0.12; if (a[1] < v('lost') || long < 0.004) return;
    const out = outward(node, az + n(2) * 0.1 * angle), lean = v('lean') + 9 * n(3) * angle, rise = g.level ? upright(node.y, out, v('level')) : node.y, down = (deg) => rise.clone().multiplyScalar(Math.cos(deg * RAD)).addScaledVector(out, Math.sin(deg * RAD));
    const bare = v('stalk') * (1 + unlike * n(4)) * (cfg.size ? cfg.size ** (v('stalk') > 0.05 ? 1 : 0.4) : 1), from = node.p.clone().addScaledVector(out, node.r * 0.6), off = g.stalkLean == null ? lean * 0.86 : v('stalkLean') + 5 * n(7) * angle, bend = v('stalkBend') * (1 + 0.5 * n(8)), path = [from];
    for (let i = 1, many = bare > 0.05 ? g.stalkSteps : 1; i <= many; i++) path.push(path[i - 1].clone().addScaledVector(down(off + bend * ((i - 0.5) / many)), (bare + node.r * 0.4) / many)); const to = path.at(-1), pictures = typeof g.pictures === 'string' ? [{ cell: g.pictures }] : g.pictures;
    const fits = pictures.filter((p) => s >= (p.from ?? 0) && s <= (p.to ?? 1)), all = fits.reduce((m, p) => m + along(p.share ?? 1, s), 0); let x = a[5] * all, pick = fits[0]; for (const p of fits) { pick = p; if ((x -= along(p.share ?? 1, s)) < 0) break; }
    if (!pick) return;
    const base = { stem, t, node: node.i, cell: pick.cell, tone: clamp(0.7 + v('tone') + g.thin * 0.8 * n(6), 0.4, 1), wind: node.wind, centre: node.p, lot: ((node.i * 0.618034 + stem * 0.37 + lot) % 1 + 1) % 1 };
    const d = down(lean), up = rise.clone().multiplyScalar(Math.sin(lean * RAD)).addScaledVector(out, -Math.cos(lean * RAD));
    const blades = g.leaflets ?? [{ at: 1, turn: 0, long: 1 }];
    for (const [i, q] of blades.entries()) {
      const b = (m) => { const y = a[(m + i * 5) % 16] * 7.3 + i * 0.37; return (y - Math.floor(y)) * 2 - 1; }, way = d.clone().applyAxisAngle(up, -(q.turn + (i ? 5 * b(7) : 0)) * RAD), face = up.clone().applyAxisAngle(new Vector3().crossVectors(way, up).normalize(), -(q.drop ?? 0) * RAD); way.applyAxisAngle(new Vector3().crossVectors(way, up).normalize(), -(q.drop ?? 0) * RAD);
      const one = { ...base, cell: q.cell ?? base.cell, foot: path[Math.round((q.at ?? 1) * (path.length - 1))].clone(), long: long * q.long * (i ? 1 + 0.05 * b(8) : 1), wide: v('wide') * (1 + 0.6 * unlike * b(9)), fold: v('fold') * (1 + 1.6 * unlike * b(10)), bulge: v('bulge'), wave: v('wave') * (1 + 0.5 * b(11)), waves: v('waves') * (1 + 0.25 * b(12)), at: [b(13) * 3, b(14) * 3], flip: q.turn ? Math.sign(q.turn) : b(15) > 0 ? 1 : -1, // (the two at the sides mirror one another)
        tone: clamp(base.tone + 0.05 * b(3), 0.4, 1) };
      let arch = v('arch') * (1 + 1.4 * unlike * b(16)) + 6 * angle * b(17);
      // laid from its foot; where it would touch the ground it is held up a little more
      const lay = () => spine(one.foot, way, face, one.long, { arch, twist: v('twist') * b(18), bow: v('bow') * b(19), roll: v('roll') * b(20) });
      one.spine = lay(); for (let e = 0; e < 7 && one.spine.C.some((c) => c.y < floor + 0.012); e++) { arch = arch * 0.6 - 4; way.lerp(face, 0.14).normalize(); face.addScaledVector(way, -face.dot(way)).normalize(); one.spine = lay(); }
      if (one.spine.C.some((c) => c.y < floor)) continue;
      if (!i && bare > 0.002) one.stalk = { path, thick: v('stalkThick') * Math.sqrt(long / 0.15), cell: g.stalkCell, ...(g.stalkUnder && { under: true }) };
      leaves.push(one);
    }
  }
}

/** The way up that a leaf stands off: its branch's, or by so much the true one. `out`, the way the leaf goes, is turned to stay square to it; on the upper side of a branch that leans far over it goes with the branch. */
function upright(y, out, level) {
  const rise = y.clone().lerp(UP, level).normalize(); out.add(_p.set(y.x, 0, y.z).multiplyScalar(0.5 * level)).addScaledVector(rise, -out.dot(rise)); if (out.lengthSq() < 0.02) out.set(y.x, 0, y.z).addScaledVector(rise, -out.dot(rise)); if (out.lengthSq() < 1e-6) out.copy(X); out.normalize(); return rise;
}

const TRIES = [[12, 0], [-12, 0], [24, 0], [-24, 0], [0, 14], [0, -14], [36, 0], [-36, 0], [24, 14], [-24, 14], [24, -14], [-24, -14], [48, 0], [-48, 0], [36, 22], [-36, 22], [0, 30], [24, 30], [-24, 30], [48, 24], [-48, 24], [0, 48]], ACROSS = [0.1, 0.28, 0.46, 0.64, 0.82, 1]; // (deg aside, deg up)
/** No stem goes through a leaf: one that would be pierced, by a neighbour's stem, by a long stalk, by a ball of flowers (`stem.bears`: lines through what it bears), turns a little to one side or the other, or up, until
 * it is free. One of a stem's many that finds no room among the stems has not grown. */
function giveWay(leaves, beds, cells, floor) {
  const wood = [], add = (P, own, soft = false) => { for (let i = 1; i < P.length; i++) wood.push({ a: P[i - 1], b: P[i], own, soft, m: P[i - 1].clone().lerp(P[i], 0.5), half: P[i].distanceTo(P[i - 1]) / 2 }); };
  for (const [k, { stem }] of beds.entries()) { if (stem.unseen) continue; add(stem.points, k); for (const line of stem.bears ?? []) add(line, -1, true); }
  for (const l of leaves) if (l.stalk?.path.length > 2) add(l.stalk.path, -1);
  for (const l of leaves) {
    const mid = l.spine.C[BEND >> 1], near = wood.filter((w) => !(w.own === l.stem && l.node >= 0) && w.m.distanceTo(mid) < w.half + 0.85 * l.long); if (!near.length || !pierced(l, cells[l.cell], near)) continue;
    const was = l.spine, stem = l.node >= 0, axis = stem ? onStem(beds[l.stem].stem, l.t).y : was.N[0], pivot = stem ? l.centre : l.foot, path = l.stalk?.path, hard = near.filter((w) => !w.soft), stuck = pierced(l, cells[l.cell], hard); let best = null;
    for (const [aside, up] of TRIES) {
      const turn = (v) => v.clone().applyAxisAngle(was.S[0], up * RAD).applyAxisAngle(axis, aside * RAD), lift = (p) => p.clone().sub(l.foot).applyAxisAngle(was.S[0], up * RAD).add(l.foot).sub(pivot).applyAxisAngle(axis, aside * RAD).add(pivot);
      l.spine = { C: was.C.map(lift), D: was.D.map(turn), N: was.N.map(turn), S: was.S.map(turn) }; if (l.spine.C.some((c) => c.y < floor) || pierced(l, cells[l.cell], hard)) continue; const clear = !pierced(l, cells[l.cell], near); if (clear || (stuck && !best)) best = { spine: l.spine, aside }; if (clear) break;
    }
    if (best) { l.spine = best.spine; l.foot = l.spine.C[0].clone(); if (stem && path) l.stalk.path = path.map((p) => p.clone().sub(pivot).applyAxisAngle(axis, best.aside * RAD).add(pivot)); } else l.spine = stem && stuck ? null : was; // (a ball in the way is no reason for a leaf to be missing)
  }
  for (let i = leaves.length - 1; i >= 0; i--) if (!leaves[i].spine) leaves.splice(i, 1);
}
/** Whether one of these pieces of wood goes through a blade, its foot left out. */
function pierced(l, cell, wood) {
  const out = reach(cell, ACROSS), size = l.long * l.wide, rows = ACROSS.map((v, j) => { const [left, right] = l.flip > 0 ? out[j] : [out[j][1], out[j][0]]; return [-1, 0, 1].map((e) => spot(l, v, e, (e < 0 ? left : right) * size, new Vector3())); });
  for (const { a, b } of wood) { _c.subVectors(b, a); for (let j = 1; j < rows.length; j++) for (let i = 0; i < 2; i++) { const [p, q, r, s] = [rows[j - 1][i], rows[j - 1][i + 1], rows[j][i], rows[j][i + 1]]; if (crosses(a, _c, p, q, s) || crosses(a, _c, p, s, r)) return true; } }
  return false;
}
/** Whether the way from `a` along `d` crosses the triangle p, q, r. */
function crosses(a, d, p, q, r) {
  _d.subVectors(q, p); _e.subVectors(r, p); _f.crossVectors(d, _e); const k = _d.dot(_f); if (Math.abs(k) < 1e-14) return false;
  _g.subVectors(a, p); const u = _g.dot(_f) / k; if (u < 0 || u > 1) return false; _g.cross(_d); const v = d.dot(_g) / k; if (v < 0 || u + v > 1) return false; const t = _e.dot(_g) / k; return t >= 0 && t <= 1;
}

const BEND = 12;
/** A midrib step by step: it bends over by `arch` on its way, most of it in its outer half, turns by `twist`, and aside by `bow`: its places, and at each the way it runs, the way its face looks and the way to its right. */
function spine(foot, d0, n0, long, { arch, twist, bow, roll }) {
  const C = [foot.clone()], D = [], N = [], S = [], d = d0.clone().normalize(), n = n0.clone().addScaledVector(d, -n0.dot(d)).normalize().applyAxisAngle(d, roll * RAD), s = new Vector3(); let was = 0;
  for (let i = 0; i <= BEND; i++) {
    s.crossVectors(d, n).normalize(); D.push(d.clone()); N.push(n.clone()); S.push(s.clone()); if (i === BEND) break;
    C.push(C[i].clone().addScaledVector(d, long / BEND)); const v = (i + 1) / BEND, now = 0.3 * v + 0.7 * v * v, g = -arch * (now - was) * RAD; was = now;
    d.applyAxisAngle(s, g); n.applyAxisAngle(s, g); d.applyAxisAngle(n, (bow / BEND) * RAD); n.applyAxisAngle(d, (twist / BEND) * RAD); d.normalize(); n.addScaledVector(d, -n.dot(d)).normalize();
  }
  return { C, D, N, S };
}

// ---- the mesh ----------------------------------------------------------------------------------------------------

const TOP = 0.9925;    // where in its cell a leaf's tip is (broad_leaves.py)
const outlines = new Map();
/** How far a sheet of these rows has to reach to either side so that the leaf's outline lies within it: [[left, right], ...], shares of its length. */
function reach(cell, rows) {
  const key = `${cell.uv}:${rows}`; if (outlines.has(key)) return outlines.get(key);
  const many = cell.left.length - 1, seen = [cell.left, cell.right].map((w) => w.map((x, i) => [((i / many) * TOP - cell.foot) / (TOP - cell.foot), x + 0.004])), between = (list, v) => { for (let i = 1; i < list.length; i++) if (v <= list[i][0]) return lerp(list[i - 1][1], list[i][1], clamp((v - list[i - 1][0]) / (list[i][0] - list[i - 1][0]))); return list.at(-1)[1]; };
  const sides = seen.map((list) => {
    const w = rows.map((v) => Math.max(0.006, between(list, v)));
    for (let round = 0; round < 12; round++) for (const [v, x] of list) for (let j = 1; j < rows.length; j++) if (v >= rows[j - 1] && v <= rows[j]) { const f = (v - rows[j - 1]) / (rows[j] - rows[j - 1]), lack = x - lerp(w[j - 1], w[j], f); if (lack > 0) { const k = lack / (f * f + (1 - f) * (1 - f)); w[j - 1] += k * (1 - f); w[j] += k * f; } }
    return w;
  });
  const out = rows.map((_, j) => [sides[0][j], sides[1][j]]); outlines.set(key, out); return out;
}

/** Where the rows of a sheet lie: closer together toward the foot and the tip, the first as far below the foot as the leaf's lobes reach. */
const placed = (cell, many) => { const low = -cell.foot / (TOP - cell.foot) * 0.98; return many === 0 ? [low * 0.5, 1] : many === 1 ? [low * 0.5, 0.5, 1] : [low, ...Array.from({ length: many }, (_, i) => { const u = (i + 1) / many; return lerp(u, u - 0.5 * Math.sin(TAU * u) / TAU, 0.35); })]; };

const _p = new Vector3(), _q = new Vector3(), _a = new Vector3(), _b = new Vector3(), _n = new Vector3(), _c = new Vector3(), _d = new Vector3(), _e = new Vector3(), _f = new Vector3(), _g = new Vector3();
/** A place on a leaf: `v` along it (0 its foot, 1 its tip), `e` across (-1 its left margin, 1 its right), `w` how far that margin is (m). */
function spot(l, v, e, w, out) {
  const x = clamp(v) * BEND, i = Math.min(BEND - 1, Math.floor(x)), f = x - i, { C, D, N, S } = l.spine, side = Math.abs(e), g = l.fold * RAD * (1 - 0.55 * clamp(v)), wide = 0.3 * l.long * l.wide;
  const wave = l.wave * Math.min(w, wide) * smooth(-0.02, 0.22, v) * (1 - 0.6 * smooth(0.82, 1, v)) * Math.sin(TAU * l.waves * v + l.at[e < 0 ? 0 : 1]) * side;
  const up = w * Math.sin(g) * (side * (1 + 0.5 * l.bulge) - 0.5 * l.bulge * side * side) + wave, over = e * w * Math.cos(g);
  out.copy(C[i]).lerp(C[i + 1], f); if (v < 0) out.addScaledVector(D[0], v * l.long);
  _a.copy(S[i]).lerp(S[i + 1], f).normalize(); _b.copy(N[i]).lerp(N[i + 1], f).normalize(); return out.addScaledVector(_a, over).addScaledVector(_b, up);
}

/** Which rung each leaf is drawn at for so many triangles: `from`, and the smallest ones a step coarser, then another. */
function simpler(plan, from, room) {
  const cost = (l, rung) => { const top = plan.cells[l.cell], large = l.long >= plan.broad[0], rows = placed(top, large ? plan.rows[rung] : Math.ceil(plan.rows[rung] / 2)).length, across = rung === 0 && l.long >= plan.broad[1] ? 4 : rung === 2 && plan.flatFar ? 1 : 2, path = l.stalk?.path.length ?? 0; return 2 * (rows - 1) * across * (top.under && rung < 2 && l.spine.N[BEND >> 1].y < plan.beneath ? 2 : 1) + (l.stalk && (rung < 2 || path > 2) ? 2 * (path > 2 ? plan.stalkRound[rung] * (Math.ceil((path - 1) / (rung + 1))) : rung ? 1 : 3) : 0); };
  const own = new Map(plan.leaves.map((l) => [l, from])), list = [...plan.leaves].sort((a, b) => a.long - b.long); let sum = list.reduce((n, l) => n + cost(l, from), 0);
  for (let rung = from + 1; rung <= 2; rung++) for (const l of list) { if (sum <= room) return own; sum -= cost(l, rung - 1) - cost(l, rung); own.set(l, rung); }
  return own;
}

/**
 * One rung of a plant's leaves as a mesh.
 * @param {MeshSSSNodeMaterial} material  the species' leaf material (leaf-cards.js makeFoliageMaterial)
 * @param {object} o  detail: 0 near, 1 middle, 2 far; density: the share of the leaves it draws, the rest so much larger; center: the material's uniform for the middle of the crown; view: how this rung draws a stem (its bark has fewer rings),
 *                    so that the leaves stand on that; room: so many triangles at the most, the small leaves drawn coarser for it (a phone's)
 */
export function buildHerb(plan, material, { detail = 0, density = 1, center = null, view = null, room = 0 } = {}) {
  center?.value.set(plan.middle.x, plan.ground - 1.5, plan.middle.z);
  const own = room ? simpler(plan, clamp(detail, 0, 2), room) : null, keep = clamp(density, 0.05, 1), grow = keep ** -0.35, low = plan.ground + 0.001, pos = [], nrm = [], uvs = [], own4 = [], wind = [], anchors = [], sways = [], index = [], shift = new Vector3(), views = view ? plan.stems.map(view) : null; let count = 0;
  const put = (p, n, u, v, l, sway) => { pos.push(p.x, Math.max(low, p.y), p.z); nrm.push(n.x, n.y, n.z); uvs.push(u, v); own4.push(l.tone, n.x, n.y, n.z); wind.push(WIND_DIR.x * sway, 0, WIND_DIR.z * sway); anchors.push(l.centre.x, l.centre.y, l.centre.z); sways.push(sway); return pos.length / 3 - 1; };
  /** A leaf's stalk: near by round, from a few steps on a ribbon if it is short; a long one bends on its way. Its skin runs up it and down again from ring to ring. */
  const stalk = (l, top, rung) => {
    const { path, thick, cell } = l.stalk, own = cell ? plan.cells[cell] : null, long = path.length > 2, points = (long && rung ? path.filter((_, i) => i % (rung + 1) === 0 || i === path.length - 1) : path).map((p) => p.clone()), sides = long ? plan.stalkRound[rung] : rung ? 1 : 3, half = Math.ceil(sides / 2);
    points[points.length - 1].addScaledVector(l.spine.D[0], 0.02 * l.long); if (l.stalk.under) points[points.length - 1].addScaledVector(l.spine.N[0], -0.9 * thick); const [u0, v0, u1, v1] = (own ?? top).uv; let before = null, x = null;
    for (const [j, p] of points.entries()) {
      const y = _q.subVectors(points[Math.min(points.length - 1, j + 1)], points[Math.max(0, j - 1)]).normalize().clone(); x = (x ?? new Vector3().crossVectors(y, l.spine.N[0])).addScaledVector(y, -(x ? x.dot(y) : 0)).normalize(); const z = new Vector3().crossVectors(x, y), t = j / (points.length - 1), r = thick * lerp(1.15, 0.85, t), ring = [];
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * TAU + Math.PI / 6, cx = sides === 1 ? i * 2 - 1 : Math.cos(a), cz = sides === 1 ? 0 : Math.sin(a), run = i <= half ? i / half : (sides - i) / Math.max(1, sides - half); _n.copy(x).multiplyScalar(cx).addScaledVector(z, sides === 1 ? 1 : cz).normalize(); _p.copy(p).addScaledVector(x, cx * r).addScaledVector(z, cz * r).add(shift);
        ring.push(put(_p, _n, own ? lerp(u0, u1, 0.04 + 0.92 * run) : lerp(u0, u1, top.mid + ((run - 0.5) * 0.02) / top.wide), own ? lerp(v0, v1, j % 2 ? 0.98 : 0.02) : lerp(v0, v1, top.foot + 0.006 + 0.03 * t), l, l.wind));
      }
      if (before) for (let i = 0; i < ring.length - 1; i++) index.push(before[i], ring[i + 1], before[i + 1], before[i], ring[i], ring[i + 1]); before = ring;
    }
  };
  for (const l of plan.leaves) {
    if (keep < 1 && l.lot >= keep) continue; const rung = own?.get(l) ?? clamp(detail, 0, 2);
    const top = plan.cells[l.cell], sides = [top, ...(top.under && rung < 2 && l.spine.N[BEND >> 1].y < plan.beneath ? [plan.cells[top.under]] : [])], large = l.long >= plan.broad[0], rows = placed(top, large ? plan.rows[rung] : Math.ceil(plan.rows[rung] / 2)), out = reach(top, rows), across = rung === 0 && l.long >= plan.broad[1] ? [-1, -0.52, 0, 0.52, 1] : rung === 2 && plan.flatFar ? [-1, 1] : [-1, 0, 1], size = l.long * l.wide * grow;
    if (views && views[l.stem] !== plan.stems[l.stem]) shift.copy(onStem(views[l.stem], l.t).p).sub(l.centre); else shift.set(0, 0, 0);
    for (const [under, cell] of sides.entries()) {
      const cols = across, [u0, v0, u1, v1] = cell.uv, first = pos.length / 3;
      for (const [j, v] of rows.entries()) for (const e of cols) {
        const [left, right] = l.flip > 0 ? out[j] : [out[j][1], out[j][0]], w = (e < 0 ? left : right) * size * (rung === 2 ? plan.farWide : 1), d = 0.02; spot(l, v, e, w, _p);
        // its face there: across it, along it
        spot(l, v, e + d, w, _q); _n.copy(_q).sub(spot(l, v, e - d, w, _q)); const ax = _n.x, ay = _n.y, az = _n.z; spot(l, Math.min(1, v + d), e, w, _q); _n.copy(_q).sub(spot(l, Math.max(0, v - d), e, w, _q)); const nx = ay * _n.z - az * _n.y, ny = az * _n.x - ax * _n.z, nz = ax * _n.y - ay * _n.x, m = 1 / Math.max(1e-12, Math.hypot(nx, ny, nz)); _n.set(nx * m, ny * m, nz * m); if (rung === 2 && plan.farLift && _n.y > 0) { _n.y += plan.farLift; _n.normalize(); }
        _p.add(shift); if (under) { _p.addScaledVector(_n, -HAIR); _n.negate(); }
        const x = ((e * (e < 0 ? left : right)) * l.flip) / cell.wide; put(_p, _n, lerp(u0, u1, clamp(cell.mid + x)), lerp(v0, v1, clamp(cell.foot + v * (TOP - cell.foot))), l, l.wind * (1 + 0.3 * clamp(v) * l.long / 0.15));
      }
      const c = cols.length; for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < c - 1; i++) { const a = first + j * c + i, b = a + c; if (under) index.push(a, b + 1, a + 1, a, b, b + 1); else index.push(a, a + 1, b + 1, a, b + 1, b); }
    }
    count++;
    if (l.stalk && (rung < 2 || l.stalk.path.length > 2)) stalk(l, top, rung);
  }
  if (!pos.length) { const c = plan.stems[0]?.points[0] ?? _p.set(0, 0, 0); for (let i = 0; i < 3; i++) index.push(put(c, _n.set(0, 1, 0), 0, 0, { tone: 0.7, centre: c }, 0)); } // (a plant in winter: one point, so that whatever looks for its leaves finds a mesh)
  const g = new BufferGeometry();
  for (const [name, array, size] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uvs, 2], ['aThickness', own4, 4], ['aWindVec', wind, 3], ['aAnchorPos', anchors, 3]]) g.setAttribute(name, new BufferAttribute(new Float32Array(array), size));
  if (detail > 0) g.setAttribute('aWind', new BufferAttribute(new Float32Array(sways), 1));   // (the grove's copies of a far rung sway by this)
  g.setIndex(index); g.userData.exportAttributes = ['position', 'normal', 'uv'];              // (the others drive this app's shader only)
  g.computeBoundingBox(); g.computeBoundingSphere();
  const mesh = new Mesh(g, forGroves(material)); mesh.name = 'herb'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.leafCount = count;
  Object.defineProperty(mesh.userData, 'plan', { value: plan });                              // (every leaf, to look at; not enumerable, so no copy and no file takes it along)
  return mesh;
}
