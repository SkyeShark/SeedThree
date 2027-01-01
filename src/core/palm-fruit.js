// What hangs under a palm's crown. A coconut's bunches first, one in the axil of leaf after leaf, the youngest a sheaf of orange branches with nuts like buttons on them, the oldest a dozen nuts as large as a head.
//
// Every nut is a body: an egg with three soft edges, a cap of scales where it hangs. The nuts of a bunch push one another aside until none is in another, nor in the trunk. Each wears the skin of its age, a strip of the bark's
// picture. Levels farther away draw every nut with fewer corners; none goes.

import { Vector3 } from 'three/webgpu';
import { Rng } from './rng.js';
import { tube } from './palm-trunk.js';

const TAU = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5)), DEG = Math.PI / 180, UP = new Vector3(0, 1, 0), lerp = (a, b, t) => a + (b - a) * t, clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export const NUTS = {
  bunches: 9,             // in the crown, of every age
  ages: [0.3, 1],         // the leaves in whose axils they sit (0 the youngest leaf, 1 the oldest)
  nuts: [4, 13],          // on a bunch (the least, the most); young ones have more, and lose most of them
  size: [0.045, 0.24],    // a nut's length when it sets, and full-grown (m)
  shape: 0.82,            // how thick it is against its length
  edges: 0.05,            // how much its three soft edges stand out
  stalk: [0.45, 0.75],    // the bunch's stalk (m)
  thick: 0.021,           // its radius at the foot (m)
  branches: 26,           // on its last third
  branchLong: [0.16, 0.36],
  load: 74,               // how far the oldest bunch pulls its stalk down (deg)
  ripe: 0.72,             // the age from which nuts turn to their ripe skin
  skins: { young: [[0, 0, 1, 1]], ripe: [[0, 0, 1, 1]], cap: [0, 0, 1, 1], axis: [0, 0, 1, 1], stalk: [0, 0, 1, 1], dry: [0, 0, 1, 1] }, // strips of the bark's picture (a nut's: a quarter round it, from its cap up to its tip; axis: the bunch's stalk; stalk, dry: its branches)
};

/**
 * The bunches of one crown.
 * @param {Array} leaves  the live leaves, the youngest first ({ base, axis, h, elev, age })
 * @param {object} trunk  { pos, dir, radius } the crown's seat
 * @returns {Array} bunches: { age, wind, stalk: [points], radii, branches: [[points]], nuts: [{ at, dir, long, spin, skin, shade }] }
 */
export function planNuts(leaves, trunk, cfg, seed) {
  const c = { ...NUTS, ...cfg, skins: { ...NUTS.skins, ...cfg.skins } }, rng = new Rng(`${seed}:nuts`), many = Math.max(0, Math.round(c.bunches)), seats = leaves.filter((l) => !l.dead && !l.scale && l.age >= c.ages[0] - 1e-6 && l.age <= c.ages[1] + 1e-6), out = []; if (!seats.length) return out;
  for (let b = 0; b < many; b++) {
    const r = Array.from({ length: 8 }, () => rng.next()), age = many > 1 ? b / (many - 1) : 0.8, leaf = seats[Math.min(seats.length - 1, Math.round((many > 1 ? b / (many - 1) : 0.8) * (seats.length - 1)))], grown = smooth(0.05, 0.62, age), long = lerp(...c.size, grown), own = new Rng(`${seed}:bunch:${b}`);
    const n = Math.round(lerp(c.nuts[1] * 1.7, lerp(...c.nuts, r[0]), smooth(0.05, 0.4, age))), h = leaf.h.clone().applyAxisAngle(leaf.axis, 0.3 * (r[1] - 0.5)), elev = leaf.elev - 7 * DEG, side = new Vector3().crossVectors(leaf.axis, h).normalize(), tall = lerp(...c.stalk, r[2]) * lerp(0.75, 1, grown), bend = c.load * DEG * lerp(0.15, 1, smooth(0.1, 0.75, age)) * lerp(0.8, 1.15, r[3]);
    const points = [leaf.base.clone().addScaledVector(leaf.axis, 0.12).addScaledVector(h, -0.02)], d = leaf.axis.clone().multiplyScalar(Math.cos(elev)).addScaledVector(h, Math.sin(elev)).normalize(), steps = 5; for (let i = 0; i < steps; i++) { points.push(points[i].clone().addScaledVector(d, tall / steps)); d.applyAxisAngle(side, bend / steps); }
    const end = points.at(-1), R = long * 0.5, wide = R * c.shape, thick = c.thick * lerp(0.7, 1, grown), nuts = [], radii = points.map((_, i) => thick * lerp(1.15, 0.6, i / steps)), heart = end.clone().addScaledVector(UP, -wide * lerp(0.2, 0.9, grown)).addScaledVector(d, long * 0.2);
    for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, a = i * GOLDEN + r[4] * TAU, q = Math.sqrt(1 - y * y), v = own.range(0.75, 1.1); nuts.push({ p: new Vector3(Math.cos(a) * q, y * 0.8, Math.sin(a) * q).multiplyScalar(wide * (1 + n * 0.16)).add(heart), wide: wide * v, long: long * v, spin: own.next() * TAU, skin: own.next(), shade: own.next() }); }
    // they push one another aside, away from the trunk and its stalk, and hang as low as that lets them
    for (let k = 0; k < 60; k++) {
      for (const q of nuts) q.p.lerp(heart, 0.05).addScaledVector(UP, -0.03 * wide);
      for (let i = 0; i < nuts.length; i++) for (let j = 0; j < i; j++) { const a = nuts[i], z = nuts[j], v = a.p.clone().sub(z.p), l = v.length() || 1e-4, want = (a.wide + z.wide) * 1.02; if (l < want) { v.multiplyScalar(((want - l) / l) * 0.5); a.p.add(v); z.p.sub(v); } }
      for (const q of nuts) { const v = q.p.clone().sub(trunk.pos), y = v.dot(trunk.dir), out = v.addScaledVector(trunk.dir, -y), l = out.length() || 1e-4, want = trunk.radius * 1.12 + q.wide; if (y < 0.5 && l < want) q.p.addScaledVector(out, (want - l) / l); for (let i = 1; i < points.length; i++) { const a = points[i - 1], ab = points[i].clone().sub(a), t = clamp(q.p.clone().sub(a).dot(ab) / ab.lengthSq()), w = q.p.clone().sub(a).addScaledVector(ab, -t), m = w.length() || 1e-4, need = q.wide * 0.98 + thick; if (m < need) q.p.addScaledVector(w, (need - m) / m); } }
    }
    const ripe = age >= c.ripe, branches = [], from = (t) => { const x = lerp(0.62, 1, t) * steps, i = Math.min(steps - 1, Math.floor(x)); return points[i].clone().lerp(points[i + 1], x - i); };
    for (const [i, q] of nuts.entries()) { const root = from((i + 0.5) / nuts.length), v = q.p.clone().sub(root).normalize(); q.dir = v.multiplyScalar(0.75).addScaledVector(UP, -0.62 * lerp(0.4, 1, grown)).normalize(); q.at = q.p.clone().addScaledVector(q.dir, -q.long * 0.5); branches.push({ line: [root, root.clone().lerp(q.at, 0.55).addScaledVector(UP, 0.03), q.at], thick: 0.006 * lerp(0.7, 1.2, grown) }); }
    for (let i = nuts.length; i < c.branches; i++) { const root = from(own.next()), a = own.range(0, TAU), out = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(new Vector3().crossVectors(side, d), Math.sin(a)).addScaledVector(d, own.range(0.3, 1.4)).normalize(), l = own.range(...c.branchLong), mid = root.clone().addScaledVector(out, l * 0.55); branches.push({ line: [root, mid, mid.clone().addScaledVector(out, l * 0.45).addScaledVector(UP, -l * own.range(0.02, 0.3))], thick: 0.0042 }); }
    out.push({ age, ripe, dry: age > 0.55, wind: leaf.wBase + 0.04, points, radii, branches, nuts, heart });
  }
  return out;
}

const BODY = [[[0, 0.3], [0.1, 0.62], [0.3, 0.94], [0.52, 1], [0.76, 0.82], [0.93, 0.42], [1, 0]], [[0, 0.32], [0.24, 0.9], [0.55, 1], [0.86, 0.6], [1, 0]], [[0, 0.4], [0.45, 1], [1, 0]]];
const _q = new Vector3(), _n = new Vector3(), _x = new Vector3(), _y = new Vector3();
/** One nut: from its cap at `at` along `dir`, an egg with three soft edges. */
function nut(acc, q, c, rect, rung, wind, heart) {
  const rows = BODY[Math.min(2, rung)], sides = [10, 7, 5, 4][rung], [u0, v0, u1, v1] = rect, first = acc.pos.length / 3; _x.crossVectors(q.dir, Math.abs(q.dir.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(); _y.crossVectors(q.dir, _x); let before = null;
  for (const [i, [t, w]] of rows.entries()) {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)], slope = ((a[1] - b[1]) * q.wide) / Math.max(1e-6, (b[0] - a[0]) * q.long), here = acc.pos.length / 3, many = w ? sides : 0;
    for (let j = 0; j <= many; j++) { const g = (j / sides) * TAU, r = q.wide * w * (1 + c.edges * Math.cos(3 * g)), s = g + q.spin, u = 1 - Math.abs(1 - ((j / sides) * 4) % 2); _n.copy(_x).multiplyScalar(Math.cos(s)).addScaledVector(_y, Math.sin(s)); _q.copy(q.at).addScaledVector(q.dir, q.long * t).addScaledVector(_n, r); if (w) _n.addScaledVector(q.dir, slope).normalize(); else _n.copy(q.dir); acc.pos.push(_q.x, _q.y, _q.z); acc.nrm.push(_n.x, _n.y, _n.z); acc.uv.push(lerp(u0, u1, w ? u : 0.5), lerp(v0, v1, t)); acc.wind.push(wind); acc.center.push(heart.x, heart.y, heart.z); }
    if (before) for (let j = 0; j < sides; j++) { if (many) acc.idx.push(before.at + j, before.at + j + 1, here + j, before.at + j + 1, here + j + 1, here + j); else acc.idx.push(before.at + j, before.at + j + 1, here); } before = { at: here };
  }
  if (rung < 2) { // its cap: scales that hold it
    const [a0, b0, a1, b1] = c.skins.cap, scales = rung ? 4 : 6, rim = q.wide * 0.52, c0 = acc.pos.length / 3, put = (p, n, u, v) => { acc.pos.push(p.x, p.y, p.z); acc.nrm.push(n.x, n.y, n.z); acc.uv.push(lerp(a0, a1, u), lerp(b0, b1, v)); acc.wind.push(wind); acc.center.push(heart.x, heart.y, heart.z); };
    put(_q.copy(q.at).addScaledVector(q.dir, -0.06 * q.long), _n.copy(q.dir).negate(), 0.5, 0);
    for (let j = 0; j <= scales * 2; j++) { const s = (j / (scales * 2)) * TAU + q.spin, tip = j % 2; _n.copy(_x).multiplyScalar(Math.cos(s)).addScaledVector(_y, Math.sin(s)); _q.copy(q.at).addScaledVector(q.dir, q.long * (tip ? 0.1 : 0.035)).addScaledVector(_n, rim * (tip ? 1.28 : 0.98)); _n.addScaledVector(q.dir, -0.8).normalize(); put(_q, _n, (j / (scales * 2)) * 3 % 1, 1); }
    for (let j = 0; j < scales * 2; j++) acc.idx.push(c0, c0 + 2 + j, c0 + 1 + j);
  }
}

/** All bunches of a crown at one level (rung 0, 1, 2), into the bark's mesh. `few`: every so manieth of the small ones, and none rounder than it must be (a phone's levels). */
export function emitNuts(bunches, cfg, rung, acc, few = 1) {
  const c = { ...NUTS, ...cfg, skins: { ...NUTS.skins, ...cfg.skins } }, pickOf = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];
  for (const b of bunches) {
    tube(acc, rung === 2 ? [b.points[0], b.points[3], b.points.at(-1)] : b.points, rung === 2 ? [b.radii[0], b.radii[3], b.radii.at(-1)] : b.radii, [7, 5, 3][rung], c.skins.axis, { wind: b.wind, anchor: b.points[0] });
    if (rung < 2) for (const [i, s] of b.branches.entries()) { if (rung && i % 2 && i >= b.nuts.length) continue; tube(acc, rung ? [s.line[0], s.line[2]] : s.line, rung ? [s.thick, s.thick] : [s.thick, s.thick * 0.85, s.thick * 0.6], 3, b.dry ? c.skins.dry : c.skins.stalk, { wind: b.wind, anchor: b.points[0] }); }
    for (const [i, q] of b.nuts.entries()) if (q.long >= 0.09 || i % few === 0) nut(acc, q, c, pickOf(b.ripe && q.shade < 0.75 ? c.skins.ripe : c.skins.young, q.skin), q.long < 0.09 ? Math.min(few > 1 ? 3 : 2, rung + 1) : few > 1 ? 3 : rung, b.wind, b.points[0]);
  }
}

// ---- brooms: a stout stalk that ends in a sheaf of strands, beaded with fruit: a Canary Island date palm's, a queen palm's, a royal palm's ----

export const BROOMS = {
  bunches: 4,
  ages: [0.45, 0.95],       // the leaves in whose axils they stand; below: they stand on the trunk under the crown instead (m, from .. to)
  below: null, out: 1,      // (out: how thick the trunk is there, x its end)
  stalk: [0.8, 1.2],        // from the trunk to the first strand (m)
  thick: 0.022, flat: 0.55,
  up: 55,                   // the way it leaves the trunk (deg from straight up)
  load: 85,                 // how far it bends down on its way (deg)
  early: 1,                 // by which share of its length it has done so (1: evenly to its end; less: it hangs from there on)
  spine: 0.3,               // the length over which the strands leave it (m)
  strands: 40, long: [0.4, 0.6], spread: 48, // their number, length (m), how far the outermost stand off (deg)
  hang: 0.9,                // how far they have turned toward the ground by their tips
  strandThick: 0.0022,
  fruits: 14, from: 0.35,   // on a strand; where on it they begin
  size: [0.022, 0.015],     // long, thick (m)
  bare: 0.1,                // the share of places where one is missing
  faces: [8, 6, 3],         // so many a fruit has at each level: 8 or 6 all round, 3 its outer half alone
  core: null,               // how thick (half, m) the body of the bunch is that no light comes through: a core along its stalk, each of its facets a hand's breadth of fruit side by side (skins.core), the modelled fruit round it
  spathe: null,             // { long, wide (half, m), rect }: the woody boat it came out of, standing over it
  skins: { stalk: [0, 0, 1, 1], strand: [0, 0, 1, 1], fruit: [[0, 0, 1, 1]] },
  stages: null,             // [{ skins, fruits (x their size, 0: none), thick, long (x its strands), hang }, ...]: one after the other, from bunch to bunch: in flower, green, ripe, dry
};

/** The brooms of one crown: { wind, line, radii, strands: [{ line, fruits: [{ at, dir, long, wide, spin, skin }] }] } */
export function planBrooms(leaves, trunk, cfg, seed) {
  const c = { ...BROOMS, ...cfg, skins: { ...BROOMS.skins, ...cfg.skins } }, rng = new Rng(`${seed}:brooms`), many = Math.max(0, Math.round(c.bunches)), seats = leaves.filter((l) => !l.dead && !l.scale && l.age >= c.ages[0] - 1e-6 && l.age <= c.ages[1] + 1e-6), out = []; if (!many || !seats.length) return out;
  const start = rng.next();
  for (let b = 0; b < many; b++) {
    const r = Array.from({ length: 10 }, () => rng.next()), stage = c.stages?.[b % c.stages.length] ?? {}, hang = stage.hang ?? c.hang, leaf = seats[Math.min(seats.length - 1, Math.floor(((b + r[0] * 0.8) / many) * seats.length))], own = new Rng(`${seed}:broom:${b}`), a = c.below ? (start + b * 0.61803) * TAU : 0, axis = c.below ? trunk.dir : leaf.axis;
    const h = c.below ? new Vector3().crossVectors(axis, Math.abs(axis.y) < 0.95 ? UP : new Vector3(1, 0, 0)).normalize().applyAxisAngle(axis, a) : leaf.h.clone().applyAxisAngle(leaf.axis, 0.5 * (r[1] - 0.5)), side = new Vector3().crossVectors(axis, h).normalize(), tall = lerp(...c.stalk, r[2]) + c.spine, up = c.up * DEG * lerp(0.85, 1.15, r[3]), bend = c.load * DEG * lerp(0.8, 1.2, r[4]), steps = 7;
    const line = [c.below ? trunk.pos.clone().addScaledVector(trunk.dir, -lerp(...c.below, r[5])).addScaledVector(h, trunk.radius * c.out * 0.9) : leaf.base.clone().addScaledVector(leaf.axis, 0.08)], d = axis.clone().multiplyScalar(Math.cos(up)).addScaledVector(h, Math.sin(up)).normalize(), dirs = [d.clone()]; for (let i = 0; i < steps; i++) { line.push(line[i].clone().addScaledVector(d, tall / steps)); d.applyAxisAngle(side, bend * (Math.min(1, (i + 1) / steps / c.early) - Math.min(1, i / steps / c.early))); dirs.push(d.clone()); }
    const radii = line.map((_, i) => c.thick * lerp(1.2, 0.35, (i / steps) ** 1.4)), strands = [], first = 1 - c.spine / tall, wide = lerp(0.85, 1.15, r[6]);
    for (let i = 0; i < c.strands; i++) {
      const t = lerp(first, 1, (i + 0.5) / c.strands), x = t * steps, k = Math.min(steps - 1, Math.floor(x)), root = line[k].clone().lerp(line[k + 1], x - k), g = i * GOLDEN, away = c.spread * DEG * wide * Math.sqrt(own.range(0.05, 1)), q = side.clone().multiplyScalar(Math.cos(g)).addScaledVector(new Vector3().crossVectors(side, dirs[k]), Math.sin(g)), way = dirs[k].clone().multiplyScalar(Math.cos(away)).addScaledVector(q, Math.sin(away)).normalize(), long = own.range(...c.long) * (stage.long ?? 1), n = 4, pts = [root];
      for (let j = 0; j < n; j++) { const at = (j + 0.5) / n, v = way.clone().lerp(new Vector3(0, -1, 0), hang * at ** 0.8).normalize(); pts.push(pts[j].clone().addScaledVector(v, long / n)); }
      const fruits = []; for (let j = 0; j < c.fruits; j++) { const at = c.from + (1 - c.from) * ((j + own.range(0.1, 0.9)) / c.fruits), miss = own.next(), e = own.range(0, TAU), l = own.range(0.85, 1.12), spin = own.next() * TAU, skin = own.next(), y = at * n, m = Math.min(n - 1, Math.floor(y)); if (miss < c.bare) continue; const p = pts[m].clone().lerp(pts[m + 1], y - m), off = new Vector3(Math.cos(e), 0, Math.sin(e)); fruits.push({ at: p.addScaledVector(off, c.strandThick), dir: off.addScaledVector(UP, -0.55).normalize(), long: c.size[0] * l, wide: c.size[1] * l * 0.5, spin, skin }); }
      strands.push({ line: pts, fruits });
    }
    const inner = c.core && (stage.fruits ?? 1) ? [0, 0.12, 0.4, 0.72, 0.94, 1.06].map((t) => { const x = lerp(first, 1, Math.min(1, t)) * steps, k = Math.min(steps - 1, Math.floor(x)); return line[k].clone().lerp(line[k + 1], x - k).addScaledVector(dirs[steps], Math.max(0, t - 1) * c.spine); }) : null;
    out.push({ wind: c.below ? 0.3 : leaf.wBase + 0.05, old: b, ...(inner && { core: { points: inner, radii: [0.25, 0.72, 1, 0.92, 0.6, 0.02].map((w) => w * c.core * wide * (stage.fruits ?? 1)) } }), line, radii, strands, face: side });
  }
  return out;
}

/** One small fruit, of so many faces. */
function berry(acc, q, rect, faces, wind, seat) {
  const sides = faces === 8 ? 4 : 3, first = acc.pos.length / 3, [u0, v0, u1, v1] = rect; _x.crossVectors(q.dir, Math.abs(q.dir.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(); _y.crossVectors(q.dir, _x); const put = (p, n, u, v) => { acc.pos.push(p.x, p.y, p.z); acc.nrm.push(n.x, n.y, n.z); acc.uv.push(lerp(u0, u1, u), lerp(v0, v1, v)); acc.wind.push(wind); acc.center.push(seat.x, seat.y, seat.z); };
  const full = faces === 3 ? 1.25 : 1.18; put(_q.copy(q.at), _n.copy(q.dir).negate(), 0.5, 0); for (let j = 0; j <= sides; j++) { const a = (j / sides) * TAU + q.spin; _n.copy(_x).multiplyScalar(Math.cos(a)).addScaledVector(_y, Math.sin(a)); put(_q.copy(q.at).addScaledVector(q.dir, q.long * 0.52).addScaledVector(_n, q.wide * full), _n, j % 2, 0.55); } put(_q.copy(q.at).addScaledVector(q.dir, q.long), _n.copy(q.dir), 0.5, 1);
  for (let j = 0; j < sides; j++) { if (faces > 3) acc.idx.push(first, first + 2 + j, first + 1 + j); acc.idx.push(first + sides + 2, first + 1 + j, first + 2 + j); }
}

/** The inner body of a bunch: a rough spindle; the picture lies on every facet once, to and fro, so that it keeps its scale. */
function heap(acc, { points, radii }, sides, every, rect, wind, seat) {
  const [u0, v0, u1, v1] = rect, rows = points.map((p, i) => [p, radii[i]]).filter((_, i) => i % every === 0 || i === points.length - 1), first = acc.pos.length / 3, last = rows.length - 1; let side = null;
  for (const [i, [p, r]] of rows.entries()) {
    _x.subVectors(rows[Math.min(last, i + 1)][0], rows[Math.max(0, i - 1)][0]).normalize(); if (!side) side = new Vector3().crossVectors(_x, Math.abs(_x.y) < 0.9 ? UP : new Vector3(1, 0, 0)); side.addScaledVector(_x, -side.dot(_x)).normalize(); _y.crossVectors(side, _x);
    for (let j = 0; j <= sides; j++) { const a = (j / sides) * TAU, rough = 1 + 0.2 * Math.sin(2.7 * (j % sides) + 1.9 * i); _n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(_y, Math.sin(a)); _q.copy(p).addScaledVector(_n, r * rough); acc.pos.push(_q.x, _q.y, _q.z); acc.nrm.push(_n.x, _n.y, _n.z); acc.uv.push(j % 2 ? u1 : u0, i % 2 ? v1 : v0); acc.wind.push(wind); acc.center.push(seat.x, seat.y, seat.z); }
  }
  for (let i = 0; i < last; i++) for (let j = 0; j < sides; j++) { const a = first + i * (sides + 1) + j, b = a + sides + 1; acc.idx.push(a, b, a + 1, a + 1, b, b + 1); }
}

/** All brooms of a crown at one level, into the bark's mesh. The far one draws every second strand, its fruit so much larger that they cover the same; `few`: so many times fewer still (a phone's levels). */
export function emitBrooms(brooms, cfg, rung, acc, few = 1) {
  const c = { ...BROOMS, ...cfg, skins: { ...BROOMS.skins, ...cfg.skins } };
  for (const b of brooms) {
    const age = c.stages?.[b.old % c.stages.length] ?? {}, skins = { ...c.skins, ...age.skins }, grown = age.fruits ?? 1;
    const every = (rung === 2 ? 2 : 1) * few, half = (list) => (rung ? list.filter((_, i) => i % 2 === 1 || !i) : list); tube(acc, half(b.line), half(b.radii), [6, 5, 3][rung], skins.stalk, { wind: b.wind, anchor: b.line[0], flat: c.flat, face: b.face });
    if (b.core) heap(acc, b.core, [8, 6, 4][rung], rung === 2 ? 2 : 1, skins.core, b.wind + 0.03, b.line[0]);
    if (c.spathe) { const { long, wide, rect } = c.spathe, from = b.line[0], d = b.line[1].clone().sub(from).normalize(), line = [0, 0.22, 0.6, 1].map((t) => from.clone().addScaledVector(d, long * t).addScaledVector(UP, 0.1 * long * t * (1.6 - t))); tube(acc, line, [wide * 0.3, wide * 0.85, wide, 0.004], [7, 5, 3][rung], rect, { wind: b.wind, anchor: from, flat: 0.42, face: UP }); }
    for (const [i, s] of b.strands.entries()) { if (i % every) continue; const line = rung === 0 ? [s.line[0], s.line[2], s.line[4]] : [s.line[0], s.line[4]]; tube(acc, line, line.map((_, i) => c.strandThick * (age.thick ?? 1) * (rung ? 1.3 : 1) * (i ? 0.8 : 1.1)), 3, skins.strand, { wind: b.wind + 0.05, anchor: b.line[0] }); const size = grown * (rung === 2 ? 1.36 * few ** 0.4 : few ** 0.4); if (grown) for (const q of s.fruits) berry(acc, size === 1 ? q : { ...q, long: q.long * size, wide: q.wide * size }, skins.fruit[Math.min(skins.fruit.length - 1, Math.floor(q.skin * skins.fruit.length))], c.faces[rung], b.wind + 0.05, b.line[0]); }
  }
}
