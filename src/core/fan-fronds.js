// The fan leaf of a palm: a pleated sheet that opens from the end of its stalk, joined near its heart, parted into free segments farther out, every segment folded along its middle.
//
// The sheet is made of rays. A ray leaves the leaf's heart at its angle and bends under its weight on the way, the more the limper it is and the farther out; ray after ray they alternate between the folds of the segments and the
// ridges where two neighbours are joined, and the ridges stand higher: those are the pleats. Where the leaf is split, each segment goes on alone from its own fold, narrowing to its tip, and hangs as far as its species' do. A costa
// (Sabal: the stalk runs on into the blade and bends down) moves the rays' beginnings along itself, and the blade folds over it like a tent. A dead leaf is the same leaf, limp: its segments fall together and hang, and many of them
// make the skirt round the trunk. Below them stay the feet of older leaves, or the coarse cloth of their sheaths; between the living ones stand the flower stalks, in flower, in fruit, or last year's.
//
// One plan a palm (planFanCrown): where every leaf sits, how it is held, how old it is. Every level draws from that plan, the farther ones with fewer corners and fewer, broader segments.
// A leaf's surfaces are opaque columns of one picture, a segment to a column, its foot at the bottom, its fold in the middle (scripts/texture/fan_segments.py): the outline is the mesh's own, no cut-out card. Each half of a segment
// knows the way it faces (aThickness), so the pleats take the light as pleats do (leaf-cards.js, leaf-light.js).

import { BufferAttribute, BufferGeometry, Vector3 } from 'three/webgpu';
import { WIND_DIR } from './wind.js';
import { Rng } from './rng.js';

const DEG = Math.PI / 180, TAU = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5)), UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** What `v` is at a place: a number is the same everywhere, stops [[place, value], ...] are joined by easy curves. */
const stops = (v, s) => { if (!Array.isArray(v)) return v; if (s <= v[0][0]) return v[0][1]; for (let i = 1; i < v.length; i++) if (s <= v[i][0]) return lerp(v[i - 1][1], v[i][1], smooth(v[i - 1][0], v[i][0], s)); return v.at(-1)[1]; };

export const FAN = {
  // ---- the blade ----
  segments: 60,             // in one leaf
  spread: 300,              // how far round the fan goes (deg)
  long: 1,                  // from the heart to the tip of the middle segments (m)
  sides: 0.6,               // the outermost segments against the middle ones
  opens: [[0, 0.22], [0.12, 0.6], [0.3, 1]],           // how far a leaf has opened, by its age
  split: [0.56, 0.45],      // how much of a segment is joined to its neighbours: in the middle of the fan, at its ends
  pleat: 33,                // how steep the pleats' sides are (deg)
  folded: false,            // its segments stay folded at the middle level too (a small palm, whose levels change close by)
  flat: 0,                  // where a segment is flat: how far neighbours lean to either side instead (share of `pleat`)
  far: null,                // at the far level, where two segments are one: { broad: how much broader still they are, glow: the share of light they let through } (a palm cut deep into narrow ones)
  free: [[0, 1], [0.35, 0.86], [0.7, 0.5], [1, 0.05]], // a free segment's width on the way from the split to its tip, against its width there
  cup: 6,                   // how far the blade is a dish rather than a disc (deg)
  limp: [0.35, 2.2],        // how far a leaf bends under its weight on each metre (radians, held level): joined part, free part
  age: [[0, 0.2], [0.45, 0.8], [1, 1.25]],             // how limp it is by its age (0 the youngest, 1 the oldest)
  unlike: 0.35,             // how much the segments of one leaf differ in that
  turn: 30,                 // how far a free segment turns about itself on its way (deg)
  costa: null,              // { long: how far the stalk runs into the blade (share of `long`), bend: how far an old leaf's has bent down by its end (deg; a young one's hardly) }
  threads: 0,               // threads in a split
  // ---- the stalk ----
  stalk: 1,                 // m, with a grown leaf
  wide: 0.036, thick: 0.017, foot: 2.4, // its width and thickness (m), and how many times as wide it is where it clasps the trunk
  sag: [[0, 4], [1, 26]],   // how far it bends on its way, by age (deg)
  nod: [[0, 3], [0.5, 22], [1, 46]],    // how far the blade bends down from the stalk's end, by age (deg)
  thorns: 0,                // on each margin, and how long they are (m)
  thorn: 0.011,
  // ---- the crown ----
  leaves: 34,
  depth: 0.55,              // how far down the trunk the living leaves sit (m)
  narrow: 0.42,             // how thick the trunk still is at its very top, inside the crown (share)
  rise: [[0, 4], [0.25, 30], [0.5, 62], [0.75, 100], [1, 136]], // from the crown's axis, by age (deg)
  // ---- the skirt ----
  skirt: 0.12,              // how much of the trunk it covers (0 none, 1 down to the ground)
  dense: 1.5,               // how many leaves lie over one another in it
  dead: { segments: 24, spread: 190, long: 0.92, limp: [0.7, 4], pleat: 50, turn: 65, hold: [[0, 118], [0.25, 140], [1, 156]], keep: 0.96, most: 96, stalk: 0.8 }, // (hold: how the stalk leaves the trunk, from the top of the skirt down, deg from upright)
  // ---- what stays on the trunk below the living leaves (null: nothing) ----
  bases: null,              // the feet of old leaves, each split where the trunk grew behind it (BASES)
  fibre: null,              // the coarse cloth of their sheaths (FIBRE)
  flowers: null,            // the flower stalks (FLOWERS)
  // ---- which columns of the picture ----
  cells: { live: [[0, 0, 1, 1]], old: null, dead: [[0, 0, 1, 1]], stalk: [0, 0, 1, 1], under: null, deadStalk: null, thorn: null, thread: null, base: null, cloth: null, bloom: null, berry: null }, // (berry: ripe in its lower half, green above)
};
export const BASES = {
  share: 0.3,               // how far down they reach (of the trunk below the crown)
  per: 26,                  // on each metre
  arm: [0.42, 0.11], apart: 0.42, lift: 0.07, // the two straps of one: long, wide, how far apart their feet are, how far they stand off where they meet (m)
  stump: [0.12, 0.085, 0.025], out: 30,       // what is left of its stalk: long, wide, thick (m), and how far it leans out (deg)
  gone: 0.35,               // the share that has fallen where they end
};
export const FIBRE = {
  share: 1,                 // how far down it wraps the trunk
  rags: 16, rag: [0.26, 0.2], // on each metre; high, wide (m)
  hairs: 150, hair: [0.05, 0.2], lying: 0.6, // threads on each metre, their length (m), the share of them that lies wound round the trunk; the others stand out
  tuft: 0,                  // threads that stand up out of the crown's heart
  off: 0.03,                // how far it stands off (m)
};
export const FLOWERS = {
  many: 5,                  // stalks in the crown
  ages: [0.3, 0.95],        // in the axils of leaves of these ages
  stage: 0.6,               // how far they have come: 0 in flower, 0.5 in green fruit, 1 ripe; each a little ahead or behind
  old: 0.25,                // the share of them that is last year's, dry and empty
  long: [1.6, 2.2],         // from the trunk to the tip (m)
  thick: 0.015,             // radius at the foot (m)
  rise: [[0, 26], [1, 74]], bend: 95, // how it leaves the trunk, by its leaf's age (deg from the crown's axis), and how far it has bent over by its tip
  bare: 0.36,               // the share of it without branches
  branches: 9, branch: [0.6, 0.24], away: 44, // their number, their length (the first, the last; m), how far they stand off (deg)
  strands: 16, strand: 0.15, // on the longest branch, and their length (m)
  hang: 0.8,                // how far branches and strands have turned to the ground by their tips
  bracts: 0, bract: [0.5, 0.045], // papery sheaths that hang from the stalk; long, wide (m)
  bloom: [0.011, 0.068],    // how wide a strand in flower is, and how much of one the picture shows (m)
  berries: 4, berry: [0.0095, 0.0095], set: 0.85, // on a strand; long, wide (m); the share of them that has set
  packed: false,            // berries sit close round their strand, in bunches (or loosely along it)
  most: 1200, mostInFlower: 1700, // berries in one crown, strands in flower: where there would be more, only some strands bear, or, packed, some branches, and those bear all of theirs
};

const more = (base, own) => (own ? { ...base, ...own } : null);
const withDefaults = (fan) => ({ ...FAN, ...fan, dead: { ...FAN.dead, ...fan?.dead }, cells: { ...FAN.cells, ...fan?.cells }, bases: more(BASES, fan?.bases), fibre: more(FIBRE, fan?.fibre), flowers: more(FLOWERS, fan?.flowers) });

// ---- the trunk, as the crown needs it ---------------------------------------------

/** The trunk's own line, from its top down: at(d) is the place d metres below the top, its thickness there, the way up, and how far it goes with the wind. */
function trunkLine(top, base, wTop) {
  const pts = [], radii = [], winds = [];
  if (top.stems) for (const s of top.stems) for (let i = pts.length ? 1 : 0; i < s.points.length; i++) { pts.push(s.points[i]); radii.push(s.radii[i]); winds.push(s.winds?.[i] ?? wTop); } else { pts.push(base.pos, top.pos); radii.push(base.radius, top.radius); winds.push(0, wTop); }
  pts.reverse(); radii.reverse(); winds.reverse(); const run = [0]; for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + pts[i].distanceTo(pts[i - 1]));
  return { long: run.at(-1), at(d) { let i = 0; while (i < pts.length - 2 && run[i + 1] < d) i++; const f = clamp((d - run[i]) / Math.max(1e-6, run[i + 1] - run[i]), -1, 1); return { pos: pts[i].clone().lerp(pts[i + 1], f), radius: lerp(radii[i], radii[i + 1], clamp(f)), wind: lerp(winds[i], winds[i + 1], clamp(f)), up: pts[i].clone().sub(pts[i + 1]).normalize() }; } };
}

/** Inside its crown a palm's trunk runs out to a point under the youngest leaves (where its own girth, params.trunk, has not seen to that already). */
function narrowed(stems, depth, least) {
  { let d = 0, k = stems.length - 1, i = stems[k].points.length - 1; const end = stems[k].radii[i]; while (d < depth && (i > 0 || k > 0)) { const p = stems[k].points[i]; if (i > 0) i--; else i = stems[--k].points.length - 1; d += p.distanceTo(stems[k].points[i]); } if (end < stems[k].radii[i] * 0.75) return; }
  let d = 0, last = null; for (let k = stems.length - 1; k >= 0; k--) for (let i = stems[k].points.length - 1; i >= 0; i--) { const p = stems[k].points[i]; if (last) d += p.distanceTo(last); last = p; if (d > depth) return; stems[k].radii[i] *= lerp(least, 1, smooth(0, 1, d / depth)); }
}

// ---- the plan of one palm -----------------------------------------------------------

/**
 * Where every leaf of one palm sits and how it is held.
 * @param {object} top   { pos, dir, radius, stems } the trunk's top, and its line
 * @param {object} base  { pos, radius } its foot
 * @returns {{ fan: object, fronds: Array, thatch, panicles: Array, bases: Array, fibre, bunches: [], peduncles: [], domeOrigin: Vector3, axis: Vector3, trunk }}
 */
export function planFanCrown(top, base, cfg, rng) {
  const F = withDefaults(cfg.fan); if (top.stems) narrowed(top.stems, F.depth, F.narrow);
  const trunk = trunkLine(top, base, cfg.trunkTopWind ?? 0.3), fronds = [], axis = top.dir.clone().add(UP).normalize(), phase = rng.range(0, TAU), n = Math.max(1, Math.round(cfg.frondCount ?? F.leaves)), long = (cfg.frondLength ?? F.long);
  const e1 = new Vector3().crossVectors(axis, Math.abs(axis.y) < 0.95 ? UP : new Vector3(1, 0, 0)).normalize(), e2 = new Vector3().crossVectors(axis, e1).normalize(), out = (a) => e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a)).normalize();
  const limp = cfg.droop ?? 1, onTrunk = (d, h, share) => { const q = trunk.at(d); return q.pos.clone().addScaledVector(h, q.radius * share); };
  for (let i = 0; i < n; i++) {
    const age = n > 1 ? i / (n - 1) : 0.5, h = out(phase + i * GOLDEN + rng.vary(0, 0.14)), grown = lerp(0.72, 1, smooth(0, 0.22, age)) * (1 + rng.vary(0, 0.08));
    fronds.push({
      id: i, key: `f${i}`, dead: false, age, axis: axis.clone(), h, base: onTrunk(age * F.depth + 0.03, h, 0.74), elev: Math.max(2, stops(F.rise, age) + rng.vary(0, 7)) * DEG,
      stalk: F.stalk * (long / F.long) * grown * (1 + rng.vary(0, 0.1)), long: long * grown, sag: stops(F.sag, age) * limp * DEG, nod: (stops(F.nod, age) * limp + rng.vary(0, 7)) * DEG, limp: stops(F.age, age) * limp * (1 + rng.vary(0, 0.2)), roll: rng.vary(0, 22) * DEG, open: stops(F.opens, age) * (1 + rng.vary(0, 0.05)), wBase: trunk.at(age * F.depth).wind, room: trunk.at(age * F.depth).radius,
    });
  }
  // the skirt: dead leaves held where they died, the last on top, those below pressed to the trunk by them
  const S = trunk.long * clamp(F.skirt * (1 + (F.skirt < 0.9 ? rng.vary(0, 0.25) : 0))), reach = (F.stalk * F.dead.stalk + F.dead.long * long) * 0.92, band = Math.max(0.3, S - reach), leaf = F.dead.long * long, round = TAU * (trunk.at(F.depth).radius + 0.5 * F.dead.stalk * F.stalk * (long / F.long)), many = S < 0.2 ? 0 : Math.round(Math.min(F.dead.most, Math.max(9, (F.dense * (band + leaf * 0.5) * round) / (0.62 * leaf * leaf))));
  const slim = F.skirt < 0.95 ? 0.45 : 0; // (its lower end lies close to the trunk; one that reaches the ground stands on it like a column)
  for (let j = 0; j < many; j++) {
    const k = many > 1 ? j / (many - 1) : 0, d = F.depth + 0.04 + k * band, seat = trunk.at(d), h = out(phase + (n + j) * GOLDEN + rng.vary(0, 0.3)); h.addScaledVector(seat.up, -h.dot(seat.up)).normalize();
    fronds.push({
      id: n + j, key: `d${j}`, dead: true, age: k, axis: seat.up, h, base: seat.pos.clone().addScaledVector(h, seat.radius * 0.9), elev: (stops(F.dead.hold, k * clamp(band / 2)) + rng.vary(0, 8)) * DEG,
      stalk: F.dead.stalk * F.stalk * (long / F.long) * rng.range(0.75, 1.2) * (1 - slim * smooth(0.25, 1, k)), long: long * F.dead.long * rng.range(0.82, 1.08), sag: rng.range(6, 20) * DEG, nod: 0, limp: rng.range(0.7, 1.3), roll: rng.vary(0, 26) * DEG, open: rng.range(0.45, 1), plumb: rng.range(164, 179) * DEG, wBase: seat.wind, trunk: seat, faded: smooth(0.1, 0.8, k * clamp(band / 3) + rng.vary(0, 0.18)),
    }); { const l = fronds.at(-1); l.nod = Math.max(0, l.plumb - l.elev - l.sag); }
  }
  const covered = many ? F.depth + band : F.depth * 0.85, live = fronds.slice(0, n), own = new Rng(`palm:${phase}`), bases = F.bases && { ...F.bases, share: clamp(F.bases.share * (F.bases.share < 0.95 ? own.range(0.35, 1.6) : 1)) }, flowers = F.flowers && { ...F.flowers, many: F.flowers.many * own.range(0.6, 1.4) };
  return { fan: F, fronds, thatch: many ? { from: F.depth + 0.3 * F.dead.stalk * F.stalk, to: F.depth + band + reach * 0.72, out: 0.62 * F.dead.stalk * F.stalk * (long / F.long), slim, seed: phase } : null, panicles: flowers ? planPanicles(live, flowers, long / F.long, phase) : [], bases: bases ? planBases(trunk, bases, F.depth, many > 0, covered, phase) : [], fibre: F.fibre ? { from: 0, to: lerp(F.depth, trunk.long, clamp(F.fibre.share)), seed: phase } : null, bunches: [], peduncles: [], axis, trunk, top, domeOrigin: top.pos.clone().addScaledVector(axis, -Math.max(0.8, long * 0.9)) };
}

/**
 * The flower stalks. Each stands in the axil of a leaf, arches out between its neighbours and hangs; branches leave it on all sides, each with its strands. What the strands carry goes by the stalk's stage.
 * @returns {Array} { stage, dry, wind, anchor, line: [Vector3], branches: [{ line, strands: [{ line, r }] }] }
 */
function planPanicles(live, P, size, seed) {
  const all = new Rng(`panicles:${seed}`), many = Math.max(0, Math.round(P.many)), seats = live.filter((l) => l.age >= P.ages[0] && l.age <= P.ages[1]), out = [], last = Math.round(many * P.old); if (!seats.length) return out;
  for (let b = 0; b < many; b++) {
    const r = new Rng(`panicle:${seed}:${b}`), f = clamp((b + r.range(0.1, 0.9)) / many), leaf = seats[Math.min(seats.length - 1, Math.floor(f * seats.length))], dry = b >= many - last, h = leaf.h.clone().applyAxisAngle(leaf.axis, r.vary(0, 0.25)), side = new Vector3().crossVectors(leaf.axis, h).normalize(), up = (stops(P.rise, f) + r.vary(0, 8)) * DEG, bend = P.bend * DEG * r.range(0.8, 1.2) * (dry ? 1.25 : 1), long = r.range(...P.long) * size * (dry ? 0.85 : 1), steps = 10;
    const line = [leaf.base.clone().addScaledVector(leaf.axis, 0.05)], way = (t) => leaf.axis.clone().multiplyScalar(Math.cos(up)).addScaledVector(h, Math.sin(up)).applyAxisAngle(side, bend * t ** 1.5).normalize(), at = (t) => { const x = clamp(t) * steps, i = Math.min(steps - 1, Math.floor(x)); return line[i].clone().lerp(line[i + 1], x - i); };
    for (let i = 0; i < steps; i++) line.push(line[i].clone().addScaledVector(way((i + 0.5) / steps), long / steps));
    const branches = [], twig = (root, d, turn, away, l, hang, n) => { const x = _v.crossVectors(d, Math.abs(d.y) < 0.95 ? UP : _w.set(1, 0, 0)).normalize().clone().applyAxisAngle(d, turn), v = d.clone().applyAxisAngle(x, away), p = [root]; for (let k = 0; k < n; k++) { v.addScaledVector(DOWN, (hang * 1.1) / n).normalize(); p.push(p[k].clone().addScaledVector(v, l / n)); } return p; };
    for (let i = 0; i < P.branches; i++) {
      const g = P.branches > 1 ? i / (P.branches - 1) : 0, t = lerp(P.bare, 0.97, g), l = lerp(P.branch[0], P.branch[1], g) * size * r.range(0.8, 1.2), own = twig(at(t), way(t), i * GOLDEN + r.vary(0, 0.4), P.away * DEG * r.range(0.8, 1.2), l, P.hang, 3), n = Math.max(3, Math.round((P.strands * l) / (P.branch[0] * size))), strands = [];
      for (let j = 0; j < n; j++) { const u = lerp(0.1, 1, (j + 0.6) / n) * 3, k = Math.min(2, Math.floor(u)), d = own[k + 1].clone().sub(own[k]).normalize(); strands.push({ line: twig(own[k].clone().lerp(own[k + 1], u - k), d, j * GOLDEN + r.vary(0, 0.5), r.range(34, 68) * DEG, P.strand * size * r.range(0.65, 1.2), P.hang * 0.7, 2), r: r.next() }); }
      branches.push({ line: own, strands, r: new Rng(`bears:${seed}:${b}:${i}`).next() });
    }
    out.push({ stage: clamp(P.stage + r.vary(0, 0.16) + 0.12 * (f - 0.5)), dry, size, wind: leaf.wBase, anchor: line[0], line, branches });
  }
  return out;
}

/** The feet of old leaves in the crown's own spiral: all of them between the living stalks, then, below the skirt, from `from` metres under the trunk's top down as far as `share` says, fewer and fewer. */
function planBases(trunk, B, depth, skirt, from, seed) {
  const out = [], zone = (a, b, gone) => { const many = Math.round(Math.max(0, b - a) * B.per); for (let i = 0; i < many; i++) { const r = new Rng(`base:${seed}:${a > depth ? 'low' : 'top'}:${i}`), k = (i + 0.5) / many; if (r.next() < gone * smooth(0.1, 1, k)) continue; out.push({ d: lerp(a, b, k), a: seed + i * GOLDEN + r.vary(0, 0.12), size: r.range(0.85, 1.15), arms: [r.range(0.8, 1.15), r.range(0.8, 1.15)], stump: r.range(0.5, 1.4), out: r.range(0.7, 1.3), cell: r.next() }); } };
  zone(depth * 0.3, Math.min(from, skirt ? depth + 0.35 : depth * 0.85), 0); zone(from, lerp(from, trunk.long - 0.15, clamp(B.share)), B.gone); return out;
}

// ---- one leaf -------------------------------------------------------------------------

const _v = new Vector3(), _n = new Vector3(), _q = new Vector3(), _w = new Vector3();

/** A leaf's stalk: its line, the frame at its end where the blade begins (T on outward, L to its left, N the way its upper side looks), and how thick it is on the way. */
function stalkOf(l, F, rings) {
  const side = new Vector3().crossVectors(l.axis, l.h).normalize(), pts = [l.base.clone()], ways = [], start = l.axis.clone().multiplyScalar(Math.cos(l.elev)).addScaledVector(l.h, Math.sin(l.elev)).normalize(), way = (t) => start.clone().applyAxisAngle(side, l.sag * t ** 1.5), fine = 12;
  for (let i = 0; i < fine; i++) pts.push(pts[i].clone().addScaledVector(way((i + 0.5) / fine), l.stalk / fine));
  for (let i = 0; i <= fine; i++) ways.push(way(i / fine));
  if (l.dead && l.trunk) for (const [i, p] of pts.entries()) keepOff(p, l.trunk, 0.02 + 0.03 * i / fine);
  const at = (t) => { const x = clamp(t) * fine, i = Math.min(fine - 1, Math.floor(x)); return { p: pts[i].clone().lerp(pts[i + 1], x - i), T: ways[i].clone().lerp(ways[i + 1], x - i).normalize() }; };
  const end = at(1), L = side.clone().applyAxisAngle(end.T, l.roll), T = end.T.clone().applyAxisAngle(L, l.nod).normalize(), N = new Vector3().crossVectors(T, L).normalize();
  return { line: Array.from({ length: rings + 1 }, (_, i) => ({ t: i / rings, ...at(i / rings) })), heart: end.p, T, L, N, side };
}

/** How far a leaf's costa has bent down by its end. */
const costaBend = (l, F) => F.costa.bend * DEG * (l.dead ? 0.5 : lerp(0.2, 1.05, smooth(0, 0.6, l.age)));

/** Pushes a point out of the trunk it hangs beside. */
function keepOff(p, trunk, gap) {
  _v.subVectors(p, trunk.pos); const up = _v.dot(trunk.up); _v.addScaledVector(trunk.up, -up); const r = _v.length(), least = trunk.radius + gap; if (r < least) p.addScaledVector(_v.lengthSq() > 1e-9 ? _v.normalize() : _v.set(1, 0, 0), least - r);
}

/**
 * The rays of one blade. ray(a, reach, limp) goes out at angle `a` (0 the middle of the fan, radians) and returns { p, t }(s): where it is and how it runs s metres from the heart. `limp`: [joined, free] and the place where the one passes
 * into the other.
 */
function blade(l, F, st, dead) {
  const span = (dead ? F.dead.spread : F.spread) * (l.open ?? 1) * DEG, costa = F.costa ? { long: F.costa.long * l.long, bend: costaBend(l, F) } : null, cup = F.cup * DEG, STEP = 0.045 * Math.max(0.5, l.long);
  return (a, reach, soft, firm, joined) => {
    const share = Math.min(1, Math.abs(a) / (span / 2)), p = st.heart.clone(), T = st.T.clone(), N = st.N.clone();
    if (costa) { // it begins some way along the costa: the middle rays at its end, the outermost at its foot
      const go = costa.long * (1 - share) ** 0.8, steps = 6; for (let i = 0; i < steps; i++) { const b = (costa.bend / steps) * (go / costa.long); T.applyAxisAngle(st.L, b); N.applyAxisAngle(st.L, b); p.addScaledVector(T, go / steps); }
    }
    const t = T.clone().multiplyScalar(Math.cos(a)).addScaledVector(st.L, Math.sin(a)).addScaledVector(N, Math.tan(cup)).normalize(), P = [p], W = [t.clone()], many = Math.max(3, Math.ceil(reach / STEP)), ds = reach / many;
    for (let i = 0; i < many; i++) {
      const s = (i + 0.5) * ds, bend = lerp(firm, soft, smooth(joined * 0.8, joined + (reach - joined) * 0.5, s)) * ds; t.addScaledVector(_v.copy(DOWN).addScaledVector(t, -DOWN.dot(t)), bend).normalize(); const q = P[i].clone().addScaledVector(t, ds); if (l.trunk) keepOff(q, l.trunk, 0.04); P.push(q); W.push(t.clone());
    }
    return (s) => { const x = clamp(s / reach) * many, i = Math.min(many - 1, Math.floor(x)); return { p: P[i].clone().lerp(P[i + 1], x - i), t: W[i].clone().lerp(W[i + 1], x - i).normalize() }; };
  };
}

/** One corner of the mesh: where, which way it faces, its place in the picture, how thick the tissue is there (tone), how far it goes with the wind and about which point, and whether it hangs on the trunk (skirt). */
function corner(m, p, n, u, v, tone, w, c, skirt = 0) {
  const i = m.n++, a = i * 3, b = i * 4; if (i >= m.room) grow(m); const { pos, nrm, uv, own, wind, anchor } = m;
  pos[a] = p.x; pos[a + 1] = p.y; pos[a + 2] = p.z; nrm[a] = own[b + 1] = n.x; nrm[a + 1] = own[b + 2] = n.y; nrm[a + 2] = own[b + 3] = n.z; own[b] = tone; uv[i * 2] = u; uv[i * 2 + 1] = v;
  wind[a] = WIND_DIR.x * w; wind[a + 1] = WIND_DIR.y * w; wind[a + 2] = WIND_DIR.z * w; anchor[a] = c.x; anchor[a + 1] = c.y; anchor[a + 2] = c.z; m.skirt[i] = skirt; return i;
}

/** A round stalk along `pts`, its column of the picture there and back round it. winds: at its foot, at its end. */
function limb(m, pts, radii, sides, cell, winds, c, { from = 0.01, to = 0.99, skirt = 0 } = {}) {
  let before = null, x = null; const n = pts.length - 1;
  for (let i = 0; i <= n; i++) {
    const T = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); x = x ? x.addScaledVector(T, -x.dot(T)).normalize() : new Vector3().crossVectors(T, Math.abs(T.y) < 0.9 ? UP : _w.set(1, 0, 0)).normalize(); const z = new Vector3().crossVectors(x, T), ring = [];
    for (let j = 0; j <= sides; j++) { const a = (j / sides) * TAU, N = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)); ring.push(corner(m, pts[i].clone().addScaledVector(N, radii[i]), N, lerp(cell[0], cell[2], 0.06 + 0.88 * (1 - Math.abs(1 - (2 * j) / sides))), lerp(cell[1], cell[3], lerp(from, to, i / n)), 0.7, lerp(winds[0], winds[1], i / n), c, skirt)); }
    if (before) for (let j = 0; j < sides; j++) m.idx.push(before[j], before[j + 1], ring[j], before[j + 1], ring[j + 1], ring[j]); before = ring;
  }
}

const SIZES = { pos: 3, nrm: 3, uv: 2, own: 4, wind: 3, anchor: 3, skirt: 1 };
const newMesh = () => ({ n: 0, room: 0, idx: [], ...Object.fromEntries(Object.keys(SIZES).map((k) => [k, new Float32Array(0)])) });
function grow(m) { m.room = Math.max(8192, m.room * 2); for (const [k, size] of Object.entries(SIZES)) { const old = m[k]; m[k] = new Float32Array(m.room * size); m[k].set(old); } }
function finish(m) {
  if (!m.idx.length) return null; const g = new BufferGeometry(), { pos: p, nrm: n, idx } = m;
  for (let i = 0; i < idx.length; i += 3) { // every triangle is wound the way its corners look: the light tells a leaf's upper side from its under side by that
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2];
    if ((y * w - z * v) * (n[a] + n[b] + n[c]) + (z * u - x * w) * (n[a + 1] + n[b + 1] + n[c + 1]) + (x * v - y * u) * (n[a + 2] + n[b + 2] + n[c + 2]) < 0) { idx[i + 1] = c / 3; idx[i + 2] = b / 3; }
  }
  for (const [name, k] of [['position', 'pos'], ['normal', 'nrm'], ['uv', 'uv'], ['aThickness', 'own'], ['aWindVec', 'wind'], ['aAnchorPos', 'anchor'], ['aSkirt', 'skirt']]) g.setAttribute(name, new BufferAttribute(m[k].slice(0, m.n * SIZES[k]), SIZES[k]));
  g.setIndex(m.idx); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.exportAttributes = ['position', 'normal', 'uv']; return g; // (the others drive this app's shader only)
}

/** How each level draws a leaf: the rows of corners on the joined part and on the free one (shares of either), folded or flat, `merge` segments drawn as one (`most` in all), `keep` the share of a dead leaf's that is drawn. */
const RUNGS = [
  { inner: [1], outer: [0.3, 0.66, 1], fold: true, rings: 6, thorns: true, threads: true, dead: { inner: [1], outer: [0.5, 1], fold: true, rings: 3, keep: 1 } },
  { inner: [1], outer: [0.55, 1], fold: false, rings: 3, wider: 1.05, dead: { inner: [1], outer: [1], fold: false, rings: 2, keep: 0.85 } },
  { inner: [1], outer: [0.5, 1], fold: false, rings: 2, merge: 2, most: 26, wider: 1.03, far: true, dead: { inner: [1], outer: [1], fold: false, rings: 1, merge: 2, keep: 0.9 } },
];
const NEAR = { inner: [1], outer: [0.45, 1], fold: true, rings: 4, dead: { inner: [1], outer: [1], fold: true, rings: 2, keep: 1 } }; // (the middle level of a palm that is `folded`)
/** A phone's ways, from rich to poor (opts.room): `points`, each segment begins and ends in one triangle; its nearest level may take them all, the middle one from the second on, the far one from the third. */
const PHONE = [
  { inner: [1], outer: [0.45, 1], fold: true, points: true, rings: 4, wider: 1.07, dead: { inner: [1], outer: [1], fold: false, points: true, rings: 2, keep: 1 } },
  { inner: [1], outer: [0.55, 1], fold: false, points: true, rings: 3, wider: 1.12, dead: { inner: [1], outer: [1], fold: false, points: true, rings: 2, keep: 0.85 } },
  { inner: [1.3], outer: [1], fold: false, points: true, rings: 2, wider: 1.12, far: true, dead: { inner: [1], outer: [1], fold: false, points: true, rings: 1, keep: 0.9 } },
]; // (inner 1.3: segments of two triangles hold together a little beyond the split, or their long tips would leave too much sky)

function emitLeaf(l, F, how, m, seedKey) {
  const D = l.dead ? { ...F, ...F.dead, costa: F.costa, cells: F.cells } : F, dress = l.dead ? how.dead : how, rng = new Rng(`fan:${seedKey ?? ''}:${l.key}`), st = stalkOf(l, F, dress.rings), windEnd = lerp(l.wBase, 1, l.dead ? 0.35 : 0.7), skirt = l.dead ? 1 : 0, clasp = l.room ? Math.max(1, Math.min(F.foot, (1.3 * l.room * F.stalk) / (F.wide * l.stalk))) : F.foot; // (no broader than that its corners sink into the trunk)
  const put = (p, n, u, v, tone, w, c) => corner(m, p, n, u, v, tone, w, c, skirt);
  const C = F.cells, tone0 = 0.7;
  // ---- the stalk: flat above, rounded beneath
  {
    const upper = (l.dead ? C.deadStalk : C.stalk) ?? C.stalk, under = (l.dead ? C.deadStalk : C.under) ?? C.stalk, scale = l.stalk / F.stalk, ring = [], shape = dress.rings > 3 ? [[-1, 0], [-0.62, -0.8], [0.62, -0.8], [1, 0]] : [[-1, 0], [0, -1], [1, 0]];
    for (const { t, p, T } of st.line) {
      const L = st.side.clone().addScaledVector(T, -st.side.dot(T)).normalize(), N = new Vector3().crossVectors(T, L), w = 0.5 * F.wide * scale * lerp(clasp, 1, smooth(0, 0.16, t)) * lerp(1, 0.72, t), h = F.thick * scale * lerp(1.5, 1, smooth(0, 0.2, t)) * lerp(1, 0.7, t), sway = lerp(l.wBase, windEnd, t ** 1.2), v = (c) => lerp(c[1], c[3], 0.01 + 0.98 * t), top = [], low = [];
      for (const x of dress.rings > 3 ? [-1, 0, 1] : [-1, 1]) { _q.copy(p).addScaledVector(L, x * w).addScaledVector(N, x ? 0 : -0.12 * h); _n.copy(N).addScaledVector(L, x * 0.35).normalize(); top.push(put(_q, _n, lerp(upper[0], upper[2], (x + 1) / 2), v(upper), tone0, sway, p)); }
      for (const [x, y] of shape) { _q.copy(p).addScaledVector(L, x * w).addScaledVector(N, y * h); _n.copy(L).multiplyScalar(x).addScaledVector(N, y - 0.35).normalize(); low.push(put(_q, _n, lerp(under[0], under[2], (x + 1) / 2), v(under), tone0, sway, p)); }
      ring.push([top, low]);
    }
    for (let i = 1; i < ring.length; i++) for (const [k, turn] of [[0, 0], [1, 1]]) { const a = ring[i - 1][k], b = ring[i][k]; for (let j = 0; j < a.length - 1; j++) if (turn) m.idx.push(a[j], b[j], a[j + 1], a[j + 1], b[j], b[j + 1]); else m.idx.push(a[j], a[j + 1], b[j], a[j + 1], b[j + 1], b[j]); }
    if (F.costa && F.costa.long > 0.2) {
      const long = F.costa.long * l.long, bend = costaBend(l, F), steps = dress.rings > 3 ? 5 : 3, p = st.heart.clone(), T = st.T.clone(), N = st.N.clone(), L = st.L, cell = l.dead ? upper : C.costa ?? under; let before = null;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps, w = 0.5 * F.wide * scale * 0.72 * (1 - 0.86 * f), h = F.thick * scale * 0.8 * (1 - 0.8 * f), v = lerp(cell[1], cell[3], 0.96 - 0.5 * f), ring = [[-1, 0.1], [0, 0.42], [1, 0.1], [0, -1], [-1, 0.1]].map(([x, y], k) => { _q.copy(p).addScaledVector(L, x * w).addScaledVector(N, y * h); _n.copy(N).multiplyScalar(k === 3 ? -1 : 1).addScaledVector(L, x * 0.7).normalize(); return put(_q, _n, lerp(cell[0], cell[2], k === 1 || k === 3 ? 0.5 : x < 0 ? 0.03 : 0.97), v, tone0, windEnd, st.heart); });
        if (before) for (let j = 0; j < 4; j++) m.idx.push(before[j], before[j + 1], ring[j], before[j + 1], ring[j + 1], ring[j]); before = ring;
        if (i < steps) for (let k = 0; k < 2; k++) { T.applyAxisAngle(L, bend / steps / 2); N.applyAxisAngle(L, bend / steps / 2); p.addScaledVector(T, long / steps / 2); }
      }
    }
    if (dress.thorns && F.thorns && C.thorn) for (const side of [-1, 1]) for (let i = 0; i < F.thorns; i++) {
      const t = lerp(0.035, 0.94, ((i + rng.range(0.1, 0.9)) / F.thorns) ** 1.5), a = st.line[Math.min(st.line.length - 1, Math.floor(t * (st.line.length - 1)))], b = st.line[Math.min(st.line.length - 1, Math.floor(t * (st.line.length - 1)) + 1)], f = t * (st.line.length - 1) % 1, p = a.p.clone().lerp(b.p, f), T = a.T, w = 0.5 * F.wide * scale * lerp(clasp, 1, smooth(0, 0.16, t)) * lerp(1, 0.72, t);
      const L = st.side.clone().addScaledVector(T, -st.side.dot(T)).normalize(), N = new Vector3().crossVectors(T, L), size = F.thorn * scale * rng.range(0.7, 1.25) * lerp(1.25, 0.6, smooth(0, 0.7, t)), foot = p.clone().addScaledVector(L, side * w * 0.94), c = C.thorn, sway = lerp(l.wBase, windEnd, t ** 1.2), lean = rng.vary(0, 0.35);
      const q = [foot.clone().addScaledVector(T, -0.45 * size), foot.clone().addScaledVector(T, 0.4 * size), foot.clone().addScaledVector(L, side * 0.55 * size).addScaledVector(T, -0.42 * size).addScaledVector(N, lean * 0.4 * size), foot.clone().addScaledVector(L, side * 1.05 * size).addScaledVector(T, -1.05 * size).addScaledVector(N, lean * size)], v = (k) => lerp(c[1], c[3], clamp(t + k * 0.01)), id = [[0, 0], [0, 1], [0.6, 0.5], [1, 1]].map(([x, y], k) => put(q[k], N, lerp(c[0], c[2], 0.2 + 0.6 * y), v(x), tone0, sway, p));
      m.idx.push(id[0], id[1], id[2], id[1], id[3], id[2]);
    }
  }
  // ---- the blade
  const span = D.spread * (l.open ?? 1) * DEG, count = Math.max(5, Math.min(dress.most ?? 200, Math.round((D.segments * (l.dead ? 0.5 + 0.5 * (l.open ?? 1) : 1)) / (dress.merge ?? 1)))), step = span / count, firm = D.limp[0] * l.limp, ray = blade(l, F, st, l.dead), reachOf = (a) => l.long * lerp(1, F.sides, Math.min(1, Math.abs(a) / (span / 2)) ** 1.7), splitOf = (a) => reachOf(a) * lerp(F.split[0], F.split[1], Math.min(1, Math.abs(a) / (span / 2)));
  const ridges = Array.from({ length: count + 1 }, (_, k) => { const a = -span / 2 + k * step, s = splitOf(a) * (1 + rng.vary(0, 0.09)); return { a, s, at: ray(a, s * 1.02 * Math.max(1, dress.inner.at(-1)), firm, firm, s) }; });
  const HEART = 0.004 * l.long, rise = Math.min(3.2, Math.tan(D.pleat * DEG) / Math.max(0.25, l.open ?? 1)) * Math.tan(step / 2);
  for (let i = 0; i < count; i++) {
    const r = Array.from({ length: 8 }, () => rng.next()); if (r[7] > (dress.keep ?? 1) * (l.dead ? D.keep : 1)) continue;
    const a = -span / 2 + (i + 0.5) * step, A = ridges[i], B = ridges[i + 1], reach = reachOf(a) * lerp(0.95, 1.05, r[0]), s1 = (A.s + B.s) / 2, soft = D.limp[1] * l.limp * (1 + (r[1] - 0.5) * 2 * D.unlike), at = ray(a, reach, soft, firm, s1), grow = ((how.wider ?? 1) * (how.far ? F.far?.broad ?? 1 : 1)) / Math.sqrt((dress.keep ?? 1) * (l.dead ? D.keep : 1));
    const pool = l.dead ? (F.cells.faded && r[2] < l.faded ? F.cells.faded : F.cells.dead) : F.cells.old && r[2] < smooth(0.55, 1.1, l.age) ? F.cells.old : F.cells.live, cell = pool[Math.floor(r[3] * pool.length) % pool.length], flip = r[4] < 0.5, U = (x) => lerp(cell[0], cell[2], flip ? 1 - x : x), V = (s) => lerp(cell[1], cell[3], clamp(s / reach, 0.004, 0.996)), tone = (0.4 + 0.6 * r[5]) * (how.far ? F.far?.glow ?? 1 : 1);
    const rows = [], e = st.T.clone().multiplyScalar(-Math.sin(a)).addScaledVector(st.L, Math.cos(a));
    for (const f of [0, ...dress.inner]) { // joined: the ridges are the neighbours' too
      const sl = lerp(HEART, A.s, f), sr = lerp(HEART, B.s, f), sm = (sl + sr) / 2, c = at(sm), left = A.at(sl).p, right = B.at(sr).p, across = right.clone().sub(left), n = new Vector3().crossVectors(c.t, across).normalize(); left.addScaledVector(n, rise * sl); right.addScaledVector(n, rise * sr);
      rows.push({ c: c.p, left, right, s: sm, sl, sr });
    }
    const last = rows.at(-1), half = last.left.distanceTo(last.right) / 2, lift = last.c.clone().lerp(last.left.clone().add(last.right).multiplyScalar(0.5), 1).sub(last.c).length(), b = last.right.clone().sub(last.left).normalize(), twist = (r[6] - 0.5) * 2 * D.turn * DEG;
    const early = lerp(1, 1.8, smooth(0.6, 2.4, soft * (reach - s1))); // (a limp one bends right behind the split, its corners go there)
    for (const f of dress.outer.map((e) => e ** early)) { // free
      const s = lerp(s1, reach, f), c = at(s), w = stops(D.free, f) * grow, x = b.clone().addScaledVector(c.t, -b.dot(c.t)).normalize().applyAxisAngle(c.t, twist * f ** 1.4), n = new Vector3().crossVectors(c.t, x).normalize();
      rows.push({ c: c.p, left: c.p.clone().addScaledVector(x, -half * w).addScaledVector(n, lift * w), right: c.p.clone().addScaledVector(x, half * w).addScaledVector(n, lift * w), s, sl: s, sr: s });
    }
    const heart = st.heart, sway = windEnd, lean = (i % 2 ? 1 : -1) * F.flat * D.pleat * DEG;
    if (dress.fold) for (const half of [0, 1]) {
      let before = null; for (let j = 0; j < rows.length; j++) {
        const q = rows[j], o = rows[Math.min(rows.length - 1, j + 1)], u = rows[Math.max(0, j - 1)]; _w.subVectors(o.c, u.c); _v.subVectors(half ? q.right : q.c, half ? q.c : q.left); _n.crossVectors(_w, _v).normalize(); if (!_n.lengthSq()) _n.copy(st.N);
        const pair = half ? [put(q.c, _n, U(0.5), V(q.s), tone, sway, heart), put(q.right, _n, U(1), V(q.sr), tone, sway, heart)] : [put(q.left, _n, U(0), V(q.sl), tone, sway, heart), put(q.c, _n, U(0.5), V(q.s), tone, sway, heart)];
        if (before && !(dress.points && j === 1)) m.idx.push(before[0], before[1], pair[1]); if (before && !(dress.points && j === rows.length - 1)) m.idx.push(before[0], pair[1], pair[0]); before = pair;
      }
    } else {
      let before = null; for (let j = 0; j < rows.length; j++) {
        const q = rows[j], o = rows[Math.min(rows.length - 1, j + 1)], u = rows[Math.max(0, j - 1)]; _w.subVectors(o.c, u.c); _v.subVectors(q.right, q.left); _n.crossVectors(_w, _v).normalize(); _n.multiplyScalar(Math.cos(lean)).addScaledVector(_v, Math.sin(lean) / Math.max(1e-6, _v.length())).normalize(); // (flat, but it takes the light like one side of a pleat)
        const mid = _q.copy(q.left).add(q.right).multiplyScalar(0.25).addScaledVector(q.c, 0.5).sub(_v.clone().multiplyScalar(0)), low = mid.clone().sub(q.left.clone().add(q.right).multiplyScalar(0.5)), pair = [put(q.left.clone().add(low), _n, U(0), V(q.sl), tone, sway, heart), put(q.right.clone().add(low), _n, U(1), V(q.sr), tone, sway, heart)];
        if (before && !(dress.points && j === 1)) m.idx.push(before[0], before[1], pair[1]); if (before && !(dress.points && j === rows.length - 1)) m.idx.push(before[0], pair[1], pair[0]); before = pair;
      }
    }
    // ---- a thread or two, torn from the split, curling
    if (dress.threads && F.threads && F.cells.thread && !l.dead) for (let k = r[0] < F.threads % 1 ? -1 : 0; k < Math.floor(F.threads); k++) {
      const c = F.cells.thread, tr = new Rng(`thread:${seedKey ?? ''}:${l.key}:${i}:${k}`), p = last.right.clone(), dir = at(s1).t.clone(), x = b.clone(), n = new Vector3().crossVectors(dir, x), long = tr.range(0.12, 0.34) * l.long, bits = 4, curl = tr.vary(0, 9), out2 = tr.vary(0, 6), wide = 0.0013; let before = null;
      for (let j = 0; j <= bits; j++) {
        const f = j / bits, y = _w.crossVectors(dir, n).normalize().clone(), pair = [put(p.clone().addScaledVector(y, -wide * (1 - 0.6 * f)), n, lerp(c[0], c[2], 0.3), lerp(c[1], c[3], f), 0.7, sway, heart), put(p.clone().addScaledVector(y, wide * (1 - 0.6 * f)), n, lerp(c[0], c[2], 0.7), lerp(c[1], c[3], f), 0.7, sway, heart)];
        if (before) m.idx.push(before[0], before[1], pair[1], before[0], pair[1], pair[0]); before = pair; dir.applyAxisAngle(n, (curl * long) / bits / l.long * 1.6).applyAxisAngle(y, (out2 * long) / bits / l.long).addScaledVector(DOWN, 0.12).normalize(); p.addScaledVector(dir, long / bits);
      }
    }
  }
  return count;
}

/**
 * One level of a crown. `spec.rung`: 0 near, 1 middle, 2 far; `spec.density` below 1: that share of its segments, each so much broader; `opts.room`: so many triangles for all of it, its leaves drawn with as many segments as that leaves.
 * @returns {{ bark: null, leaves: BufferGeometry|null, leaflets: number }}
 */
export function buildFanGeometry(layout, cfg, spec, opts = {}) {
  if (opts.pedunclesOnly) return { bark: null, leaves: null, leaflets: 0 };
  const F = layout.fan ?? withDefaults(cfg.fan), rung = spec.rung ?? 0, fewer = (h, by) => ({ ...h, merge: (h.merge ?? 1) / by }), drawn = (by) => (by < 1 ? { ...fewer(own, by), dead: fewer(own.dead, by) } : own), m = newMesh(), fronds = layout.fronds.filter((l) => !(opts.skipDead && l.dead)); let leaflets = 0, density = spec.density ?? 1, own = rung === 1 && F.folded ? NEAR : RUNGS[rung];
  let stalks = [rung, 1]; const flowers = (m) => { if (layout.panicles.length) { const bear = bearing(layout.panicles, F.flowers); for (const p of layout.panicles) emitPanicle(p, F, m, stalks[0], bear, stalks[1]); } }, others = (m) => {
    emitBud(layout, F, m, rung); if (layout.thatch && !opts.skipDead) emitThatch(layout, F, m, rung, !!opts.room);
    for (const b of layout.bases) emitBase(b, layout.trunk, F, m, rung); if (layout.fibre) emitFibre(layout, F, m, rung); flowers(m);
  };
  if (opts.room && fronds.length) { // (what a leaf costs is tried on some of them, whole and with half its segments)
    const cost = (draw) => { const tried = newMesh(); draw(tried); return tried.idx.length / 3; }; for (stalks of [[rung, 1], [2, 1], [2, 2], [2, 4]]) if (cost(flowers) <= 0.12 * opts.room) break;
    const some = fronds.filter((_, i) => i % 5 === 0), at = (by) => cost((t) => { for (const l of some) emitLeaf(l, F, drawn(by), t, l.seedKey); }) * (fronds.length / some.length), room = opts.room - cost(others);
    for (own of PHONE.slice(spec.cuts)) { const whole = at(1), half = at(0.5); density = Math.max(0.15, Math.min(1, whole <= room ? 1 : 0.5 + (0.5 * (room - half)) / Math.max(1, whole - half))); if (density > 0.72) break; }
  }
  const how = drawn(density); for (const l of fronds) leaflets += emitLeaf(l, F, how, m, l.seedKey);
  others(m);
  return { bark: null, leaves: finish(m), leaflets };
}

/** What lies behind the skirt's leaves: older ones in shreds, strip beside strip, close round the trunk, row over row. Nobody looks through a palm's skirt. `phone`: broader strips that end in one triangle. */
function emitThatch(layout, F, m, rung, phone = false) {
  const { trunk, thatch: S } = layout, rng = new Rng(`thatch:${S.seed}`), pool = [...F.cells.dead, ...(F.cells.faded ?? [])], girth = TAU * (trunk.at(S.from).radius + S.out), around = Math.min([150, 80, 40][rung], Math.round(girth / [0.045, 0.085, 0.17][rung])), strip = girth / around, tall = 0.95 + 0.35 * F.long, rows = Math.max(1, Math.round((S.to - S.from) / (tall * [0.42, 0.5, 0.62][rung])));
  for (let k = 0; k < rows; k++) for (let i = 0; i < around; i++) {
    const r = Array.from({ length: 5 }, () => rng.next()), d0 = lerp(S.from, S.to - tall * 0.8, rows > 1 ? k / (rows - 1) : 0) + (r[0] - 0.5) * 0.45, a = ((i + (k % 2) / 2 + (r[1] - 0.5) * 0.9) / around) * TAU, cell = pool[Math.floor(r[2] * pool.length) % pool.length], turn = ((i + k) % 2 ? 1 : -1) * lerp(0.1, 0.9, r[4]), drift = (r[1] - 0.5) * 0.12; let before = null;
    for (const [f, away, broad] of phone ? [[0, 0.3, 1.2], [0.55, 0.95, 1.3], [1, 1.05, 0.1]] : [[0, 0.15, 0.9], [0.4, 0.75, 1], [0.78, 1, 0.6], [1, 1.05, 0.08]].slice(rung === 2 ? 1 : 0)) {
      const q = trunk.at(Math.min(trunk.long, d0 + f * tall * lerp(0.55, 1.2, r[3]))), x = across(q, a + drift * f), z = new Vector3().crossVectors(q.up, x), far = q.radius + S.out * away * lerp(0.8, 1.12, r[4]) * (1 - S.slim * smooth(0.25, 1, (d0 + f * tall - S.from) / (S.to - S.from))), wide = strip * 0.62 * broad * lerp(0.7, 1.25, r[0]), o = q.pos.clone().addScaledVector(x, far);
      const n = x.clone().multiplyScalar(Math.cos(turn)).addScaledVector(z, Math.sin(turn)), s = z.clone().multiplyScalar(Math.cos(turn)).addScaledVector(x, -Math.sin(turn)), pair = [-1, 1].map((e) => corner(m, o.clone().addScaledVector(s, e * wide), n, e < 0 ? cell[0] : cell[2], lerp(cell[1], cell[3], 0.15 + 0.84 * f), 0.45, q.wind, q.pos, 1));
      if (before) m.idx.push(before[0], pair[0], before[1]); if (before && !(phone && f === 1)) m.idx.push(before[1], pair[0], pair[1]); before = pair;
    }
  }
}

/** The youngest leaves, still rolled: spears that stand up out of the crown's middle. */
function emitBud(layout, F, m, rung) {
  const { top, axis } = layout, w = layout.fronds[0]?.wBase ?? 0.3, sides = [6, 5, 3][rung], x = new Vector3(1, 0, 0).addScaledVector(axis, -axis.x).normalize(), z = new Vector3().crossVectors(x, axis), long = layout.fronds[0]?.long ?? F.long;
  for (const [k, [tall, thick, lean]] of [[1, 0.042, 0.03], [0.72, 0.036, 0.1], [0.5, 0.03, 0.16]].entries()) {
    const H = tall * (F.stalk * 0.8 + long * 0.75), a0 = k * 2.4 + 0.7, way = axis.clone().addScaledVector(x, Math.cos(a0) * lean).addScaledVector(z, Math.sin(a0) * lean).normalize(), foot = top.pos.clone().addScaledVector(axis, -0.12), c = F.cells.live[k % F.cells.live.length], s = F.cells.under ?? F.cells.stalk; let before = null;
    for (const [t, r, cell] of [[0, 0.7, s], [0.42, 0.62, s], [0.42, 0.62, c], [0.68, 1, c], [0.88, 0.62, c], [1, 0.04, c]]) {
      const o = foot.clone().addScaledVector(way, t * H), ring = [];
      for (let i = 0; i <= sides; i++) { const a = (i / sides) * TAU, n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)); ring.push(corner(m, o.clone().addScaledVector(n, r * thick * long), n, lerp(cell[0], cell[2], i % 2 ? 0.95 : 0.05), lerp(cell[1], cell[3], cell === c ? t : 0.2 + t), 0.7, w, o)); }
      if (before && !(t === 0.42 && cell === c)) for (let i = 0; i < sides; i++) m.idx.push(before[i], ring[i], before[i + 1], before[i + 1], ring[i], ring[i + 1]); before = ring;
    }
  }
}

// ---- what stays on the trunk ---------------------------------------------------------------

const across = (q, a) => { const x = new Vector3(Math.cos(a), 0, Math.sin(a)); return x.addScaledVector(q.up, -x.dot(q.up)).normalize(); };

/** The foot of one old leaf: two straps that come up round the trunk from left and right, crossing their neighbours', and where they meet the stump of the stalk. */
function emitBase(b, trunk, F, m, rung) {
  const B = F.bases, cell = F.cells.base ?? F.cells.deadStalk ?? F.cells.stalk, [tall, wide] = B.arm, U = (x) => lerp(cell[0], cell[2], 0.5 + 0.48 * x), V = (v) => lerp(cell[1], cell[3], v), rows = [[0, 0.55, 1], [0, 1], [0, 1]][rung], cols = rung ? [-1, 1] : [-1, 0, 1];
  const strip = (list) => { for (let i = 1; i < list.length; i++) for (let j = 0; j < list[i].length - 1; j++) m.idx.push(list[i - 1][j], list[i - 1][j + 1], list[i][j], list[i - 1][j + 1], list[i][j + 1], list[i][j]); };
  const place = (d, a, off) => { const q = trunk.at(Math.min(trunk.long, d)), n = across(q, a); return { p: q.pos.clone().addScaledVector(n, q.radius + off), n, q }; }, turn = (B.apart * b.size) / 2 / trunk.at(b.d).radius;
  for (const [k, e] of [[0, -1], [1, 1]]) {
    const H = tall * b.size * b.arms[k], at = (t) => place(b.d + H * (1 - t), b.a + e * turn * (1 - t), lerp(0.006, B.lift, t ** 1.4));
    strip(rows.map((t) => { const { p, n, q } = at(t), T = at(Math.min(1, t + 0.1)).p.sub(at(Math.max(0, t - 0.1)).p).normalize(), S = new Vector3().crossVectors(T, n).normalize(), w = 0.5 * wide * b.size * lerp(1.05, 0.9, t); return cols.map((x) => { const N = n.clone().addScaledVector(S, x * 0.45).normalize(); return corner(m, p.clone().addScaledVector(S, x * w).addScaledVector(n, x ? -0.012 : 0.006), N, U(x), V(0.03 + 0.6 * t), 0.6, q.wind, q.pos, 1); }); }));
  }
  const top = place(b.d, b.a, B.lift), lean = B.out * DEG * b.out, T = top.q.up.clone().multiplyScalar(Math.cos(lean)).addScaledVector(top.n, Math.sin(lean)).normalize(), S = new Vector3().crossVectors(T, top.n).normalize(), N = new Vector3().crossVectors(S, T).normalize(), [long, broad, thick] = B.stump, shape = [[[-1, 0.1], [0, 0.5], [1, 0.1], [0.8, -0.5], [-0.8, -0.5], [-1, 0.1]], [[-1, 0.2], [1, 0.2], [0, -0.5], [-1, 0.2]], [[-1, 0], [1, 0]]][rung];
  const ring = (t) => shape.map(([x, y]) => { const w = 0.5 * lerp(wide * 0.94, broad, t) * b.size, h = thick * b.size; return corner(m, top.p.clone().addScaledVector(T, -0.02 + t * long * b.stump).addScaledVector(S, x * w).addScaledVector(N, y * h), S.clone().multiplyScalar(x).addScaledVector(N, y * 2 + (rung === 2 ? 1 : 0)).normalize(), U(x), V(0.62 + 0.3 * t), 0.6, top.q.wind, top.q.pos, 1); }), end = [ring(0), ring(1)];
  strip(end); if (rung) return;
  const cut = end[1].slice(0, -1).map((i, k) => corner(m, new Vector3().fromArray(m.pos, i * 3), T, U(shape[k][0] * 0.5), V(0.95 + 0.04 * shape[k][1]), 0.6, top.q.wind, top.q.pos, 1)); for (let i = 1; i < cut.length - 1; i++) m.idx.push(cut[0], cut[i], cut[i + 1]);
}

/** The coarse brown cloth of the leaves' sheaths, wound round the trunk in rags, and the threads that have come loose from it. */
function emitFibre(layout, F, m, rung) {
  const { trunk, fibre: S } = layout, B = F.fibre, r = new Rng(`fibre:${S.seed}`), cell = F.cells.cloth, hair = F.cells.thread, high = S.to - S.from, share = [1, 0.6, 0.3][rung], grow = [1, 1.3, 1.8][rung];
  if (cell) for (let i = 0, n = Math.round(high * B.rags * share); i < n; i++) {
    const d0 = S.from + ((i + r.next()) / n) * high, a = i * GOLDEN + r.vary(0, 0.5), tall = B.rag[0] * r.range(0.7, 1.3) * grow, wide = (B.rag[1] * r.range(0.7, 1.3) * grow) / trunk.at(d0).radius, slant = r.vary(0, 0.5), off = B.off * r.range(0.6, 1.5), flip = r.next() < 0.5; let before = null;
    for (const t of rung ? [0, 1] : [0, 0.5, 1]) {
      const row = [-1, 0, 1].map((x) => { const q = trunk.at(Math.min(trunk.long - 0.02, Math.max(0, d0 + tall * (t + 0.12 * x * slant)))), n = across(q, a + (x * wide) / 2 + slant * t * 0.4); return corner(m, q.pos.clone().addScaledVector(n, q.radius + lerp(0.004, off, t) * (x ? 1.15 : 0.8)), n, lerp(cell[0], cell[2], 0.5 + (flip ? -0.5 : 0.5) * x), lerp(cell[1], cell[3], 1 - t), 0.5, q.wind, q.pos, 1); });
      if (before) for (const j of [0, 1]) m.idx.push(before[j], row[j], before[j + 1], before[j + 1], row[j], row[j + 1]); before = row;
    }
  }
  const thread = (q, n0, z, v, long, w, curl) => {
    const s = new Vector3().crossVectors(v, n0).normalize(), bits = rung ? 1 : 2, p = q.pos.clone().addScaledVector(n0, q.radius * 0.97), side = r.vary(0, 0.5); let before = null;
    for (let k = 0; k <= bits; k++) { const pair = [-1, 1].map((e) => corner(m, p.clone().addScaledVector(s, e * w * (1 - 0.65 * (k / bits))), n0, lerp(hair[0], hair[2], 0.5 + e * 0.2), lerp(hair[1], hair[3], k / bits), 0.6, q.wind, q.pos, 1)); if (before) m.idx.push(before[0], before[1], pair[0], before[1], pair[1], pair[0]); before = pair; p.addScaledVector(v, long / bits); v.addScaledVector(DOWN, curl).addScaledVector(z, side).normalize(); }
  };
  if (hair && rung < 2) for (let i = 0, loose = Math.round(high * B.hairs * (rung ? 0.35 : 1)), tuft = Math.round(B.tuft * (rung ? 0.4 : 1)); i < loose + tuft; i++) {
    const up = i >= loose, d = up ? r.range(0, 0.3) : Math.min(trunk.long - 0.02, S.from + ((i + r.next()) / loose) ** 1.3 * high), q = trunk.at(d), a = r.range(0, TAU), n0 = across(q, a), z = new Vector3().crossVectors(q.up, n0), rise = up ? r.range(0.6, 2) : r.vary(0, 0.8), w = r.range(0.0009, 0.0021) * (rung ? 1.8 : 1), long = r.range(...B.hair);
    if (!up && r.next() < B.lying) { // wound round the trunk, a finger's breadth off it at most
      const slant = r.vary(0, 1.1), turn = ((r.next() < 0.5 ? -1 : 1) * 1.5 * long * Math.cos(slant)) / q.radius, fall = 1.5 * long * Math.sin(slant), bits = rung ? 1 : 3, off = r.range(0.004, 0.6 * B.off); let before = null;
      for (let k = 0; k <= bits; k++) { const f = k / bits, e = trunk.at(Math.min(trunk.long - 0.01, Math.max(0, d + fall * f))), n = across(e, a + turn * f), p = e.pos.clone().addScaledVector(n, e.radius + off * (0.5 + Math.sin(f * Math.PI))), pair = [-1, 1].map((s) => corner(m, p.clone().addScaledVector(e.up, s * w * Math.cos(slant)).addScaledVector(z, s * w * Math.sin(slant)), n, lerp(hair[0], hair[2], 0.5 + s * 0.2), lerp(hair[1], hair[3], f), 0.6, e.wind, e.pos, 1)); if (before) m.idx.push(before[0], before[1], pair[0], before[1], pair[1], pair[0]); before = pair; }
      continue;
    }
    thread(q, n0, z, n0.clone().multiplyScalar(r.range(0.25, 0.9)).addScaledVector(z, r.vary(0, 0.8)).addScaledVector(q.up, rise).normalize(), long * (up ? 1.15 : 1), w, up ? 0.12 : 0.4);
  }
}

// ---- flowers and fruit -----------------------------------------------------------------------

/** A berry from `p` along `d`. sides 4: a round body of twelve faces; 3: one of four, for farther off. */
function emitBerry(m, p, d, long, wide, cell, green, sides, w, c) {
  const x = new Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? UP : _w.set(1, 0, 0)).normalize(), z = new Vector3().crossVectors(x, d), V = (t) => lerp(cell[1], cell[3], (green ? 0.53 : 0.03) + 0.44 * t), U = (u) => lerp(cell[0], cell[2], u), heart = p.clone().addScaledVector(d, long * 0.5), n = new Vector3();
  const ring = (t, r, turn) => Array.from({ length: sides }, (_, j) => { const a = ((j + turn) / sides) * TAU, q = heart.clone().addScaledVector(d, long * (t - 0.5)).addScaledVector(x, wide * r * Math.cos(a)).addScaledVector(z, wide * r * Math.sin(a)); return corner(m, q, n.subVectors(q, heart).normalize(), U(j % 2 ? 0.85 : 0.15), V(t), 0.9, w, c); });
  if (sides === 3) { const k = ring(0.28, 0.66, 0), end = corner(m, p.clone().addScaledVector(d, long * 1.05), d, U(0.5), V(1), 0.9, w, c); m.idx.push(k[0], k[1], end, k[1], k[2], end, k[2], k[0], end, k[0], k[2], k[1]); return; }
  const a = ring(0.21, 0.48, 0), b = ring(0.79, 0.48, 0.5); for (let j = 0; j < 4; j++) { const e = (j + 1) % 4; m.idx.push(a[j], a[e], b[j], a[e], b[e], b[j]); } m.idx.push(a[0], a[2], a[1], a[0], a[3], a[2], b[0], b[1], b[2], b[0], b[2], b[3]);
}

/** Up to which draw (r) branches or strands bear, so that a crown keeps to its most. */
function bearing(panicles, Q) {
  const upTo = (list, most) => { let n = 0; for (const [r, k] of list.sort((a, b) => a[0] - b[0])) { n += k; if (n > most) return r; } return Infinity; }, ripe = panicles.filter((p) => !p.dry && p.stage >= 0.34).flatMap((p) => p.branches), bloom = panicles.filter((p) => !p.dry && p.stage < 0.34).flatMap((p) => p.branches), all = (list) => list.reduce((n, b) => n + b.strands.length, 0), part = all(ripe) / Math.max(1, all(ripe) + all(bloom)); // (a crown with both shares its allowance)
  return { fruit: upTo(Q.packed ? ripe.map((b) => [b.r, b.strands.length * Q.berries * Q.set]) : ripe.flatMap((b) => b.strands.map((s) => [s.r, Q.berries * Q.set])), Q.most * part), bloom: upTo(bloom.flatMap((b) => b.strands.map((s) => [s.r, 1])), Q.mostInFlower * (1 - part)) };
}

/** One flower stalk with all it carries. */
function emitPanicle(P, F, m, rung, bear, few = 1) {
  const Q = F.flowers, C = F.cells, wood = (P.dry ? C.deadStalk : null) ?? C.stalk, twig = (P.dry ? C.deadStalk : C.under) ?? C.stalk, end = lerp(P.wind, 1, 0.55), tip = lerp(P.wind, 1, 0.75), c = P.anchor, thin = (list, every) => list.filter((_, i) => i % every === 0 || i === list.length - 1), size = P.size;
  { const line = thin(P.line, [1, 2, 5][rung]), n = line.length - 1; limb(m, line, line.map((_, i) => Q.thick * size * lerp(1.1, 0.28, i / n)), [6, 4, 3][rung], wood, [P.wind, end], c); }
  if (Q.bracts && rung < 2) for (let k = 0; k < Q.bracts; k++) {
    const r = new Rng(`bract:${P.line[3].x.toFixed(4)}:${k}`), x = lerp(0.1, Q.bare + 0.22, (k + 0.5) / Q.bracts) * (P.line.length - 1), i = Math.floor(x), p = P.line[i].clone().lerp(P.line[i + 1], x - i), T = P.line[i + 1].clone().sub(P.line[i]).normalize(), S = new Vector3().crossVectors(T, UP).normalize(), pale = P.dry || r.next() < 0.5 ? C.faded ?? C.dead : C.dead, cell = pale[Math.floor(r.next() * pale.length) % pale.length], long = Q.bract[0] * size * r.range(0.7, 1.3), wide2 = Q.bract[1] * size * r.range(0.7, 1.2), v = T.clone().addScaledVector(S, r.vary(0, 0.4)), bits = rung ? 3 : 7, spin = r.vary(0, 1.6) / bits; let before = null;
    for (let j = 0; j <= bits; j++) { const f = j / bits, N = new Vector3().crossVectors(v, S).normalize(), w = 0.5 * wide2 * (f < 0.3 ? lerp(0.5, 1, f / 0.3) : lerp(1, 0.08, (f - 0.3) / 0.7)), pair = [-1, 1].map((e) => corner(m, p.clone().addScaledVector(S, e * w), N, e < 0 ? cell[0] : cell[2], lerp(cell[1], cell[3], 0.1 + 0.88 * f), 0.6, lerp(P.wind, 1, 0.3 + 0.3 * f), c)); if (before) m.idx.push(before[0], before[1], pair[0], before[1], pair[1], pair[0]); before = pair; v.addScaledVector(DOWN, 4 / bits).normalize(); S.applyAxisAngle(v, spin).addScaledVector(v, -S.dot(v)).normalize(); p.addScaledVector(v, long / bits); }
  }
  const flower = !P.dry && P.stage < 0.34, grown = lerp(0.4, 1, smooth(0.3, 0.6, P.stage)), ripe = smooth(0.62, 0.9, P.stage), [bw, shown] = Q.bloom, every = [1, 1, 3][rung] * few, wide = [1, 1.25, 2.4][rung] * few ** 0.7; // (few: so many times fewer strands, on a phone)
  for (const b of P.branches) {
    const line = rung ? [b.line[0], b.line.at(-1)] : b.line; limb(m, line, line.map((_, i) => Q.thick * size * lerp(0.34, 0.16, i / (line.length - 1)) * (rung ? 1.15 : 1)), 3, twig, [end, end], c);
    for (const [j, s] of b.strands.entries()) {
      if (j % every || (P.dry && Q.packed && j % 2)) continue; const pts = rung ? [s.line[0], s.line.at(-1)] : s.line, T = pts.at(-1).clone().sub(pts[0]).normalize(), x = new Vector3().crossVectors(T, Math.abs(T.y) < 0.95 ? UP : _w.set(1, 0, 0)).normalize().applyAxisAngle(T, s.r * TAU), z = new Vector3().crossVectors(x, T), away = s.line[1].clone().sub(P.line[Math.min(P.line.length - 1, 6)]).normalize().addScaledVector(UP, 0.7).normalize();
      if (flower && C.bloom) { if (s.r >= bear.bloom) continue; // in flower: the strand's picture on two strips that cross
        for (const side of rung === 2 ? [x] : [x, z]) { let before = null; for (let i = 0; i < pts.length; i++) { const v = rung ? i : i % 2, pair = [-1, 1].map((e) => corner(m, pts[i].clone().addScaledVector(side, e * 0.5 * bw * wide * size), away, e < 0 ? C.bloom[0] : C.bloom[2], lerp(C.bloom[1], C.bloom[3], v), 0.7, tip, c)); if (before) m.idx.push(before[0], before[1], pair[0], before[1], pair[1], pair[0]); before = pair; } }
        continue;
      }
      const bears = (Q.packed ? b.r : s.r) < bear.fruit; if (!P.dry && C.berry && !bears && (Q.packed ? j % 4 : s.r >= bear.fruit * 1.2)) continue;
      const full = !P.dry && C.berry && bears, L = Q.berry[0] * grown * size, W = Q.berry[1] * grown * size, core = full && Q.packed, w = core ? W * (rung === 2 ? 0.8 : 0.42) : 0.0011 * (rung ? 1.5 : 1) * size;
      if (core) { const k = C.berry, half = [k[0], ripe > 0.5 ? k[1] : lerp(k[1], k[3], 0.52), k[2], ripe > 0.5 ? lerp(k[1], k[3], 0.48) : k[3]]; limb(m, pts, pts.map((_, i) => w * (i ? 1 : 0.5)), 3, half, [tip, tip], c); }
      else if (rung === 0) { const bare = full ? pts : [pts[0], pts.at(-1)]; limb(m, bare, bare.map((_, i) => w * (1 - 0.3 * i)), 3, twig, [tip, tip], c); }
      else if (rung === 1 || P.dry) { const k = [0, 1].map((i) => [-1, 1].map((e) => corner(m, pts[i].clone().addScaledVector(x, e * w * wide * 1.4), away, lerp(twig[0], twig[2], 0.5 + 0.3 * e), lerp(twig[1], twig[3], i), 0.7, tip, c))); m.idx.push(k[0][0], k[0][1], k[1][0], k[0][1], k[1][1], k[1][0]); }
      if (!full || (rung === 2 && Q.packed)) continue; const own = new Rng(`berry:${s.r}`), n = Q.berries, turn = own.range(0, TAU), grow = rung === 2 ? 1.7 : 1;
      for (let i = 0; i < n; i++) {
        const has = own.next(), a = Q.packed ? turn + i * GOLDEN : own.range(0, TAU), black = own.next() < ripe, lean = own.range(0.1, 0.6); if (has > Q.set || (rung === 2 && i % 2)) continue;
        const f = lerp(Q.packed ? 0.1 : 0.2, 1, (i + 0.7) / n), root = f < 0.5 ? s.line[0].clone().lerp(s.line[1], f * 2) : s.line[1].clone().lerp(s.line[2], f * 2 - 1), d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)).addScaledVector(T, lean).addScaledVector(DOWN, 0.25).normalize();
        emitBerry(m, root, d, L * grow, W * grow, C.berry, !black, rung ? 3 : 4, tip, c);
      }
    }
  }
}
