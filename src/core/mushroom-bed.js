// What mushrooms grow from, and where on it each of them stands.
//
//   ground   the floor of a wood or a meadow: scattered, in a ring, in tufts; between them a few dead twigs lie about
//   log      a fallen trunk with the stubs of its limbs, sunk a little into the ground
//   stump    what is left of a felled tree, with its roots
//   trunk    a dead trunk that still stands, broken off above
//   dung     a cow pat in a pasture, dry on top, in the folds in which it fell; a few come up in the ground just beside it
//
// The wood is felled-wood.js's, and wears the bark of the species its preset names, where it has any left. The places are found one after the other: each looks at a
// handful of spots and takes the first that has room enough, or the one with the most. So the first ones stay where they are when more come, and the dial for how many there are adds and takes away and moves none.
//
// Units are metres.

import { Vector3 } from 'three/webgpu';
import { makeStem } from './dichotomous.js';
import { fell } from './felled-wood.js';
import { Shape } from './flower-stalk.js';
import { Rng } from './rng.js';

const TAU = Math.PI * 2, UP = new Vector3(0, 1, 0), lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t));

export const BED = {
  on: 'ground',             // 'ground', 'log', 'stump', 'trunk' or 'dung'
  amount: 7, times: 1,      // how many mushrooms; and how many times as many of a form that comes up in bundles
  stand: 'scattered',       // on the ground: 'scattered', 'ring' or 'tufts'
  spread: 0.45,             // how far from the middle (the ring's radius)
  room: 0.07,               // how much room each looks for
  tuft: [3, 6],             // how many come up together in a tuft (on wood: in one place)
  pack: 0.42,               // how far apart those of a tuft stand, against that room
  least: 0.62,              // how small the smallest of a tuft are, against its first
  tufts: 0,                 // on wood: the share of the places where several come up together
  twigs: 4,                 // dead twigs on the ground
  long: 1.3, thick: 0.12,   // a log's length and its radius
  high: 0.36, vary: 0.15,   // a stump's height, and how unlike they are in it (share)
  tall: 1.7,                // a standing trunk's
  stubs: 3,                 // stubs of limbs on a log or a trunk
  bark: 0.75,               // how much of its bark the wood has kept
  snapped: false,           // a stump: its tree broke off (true), or a saw has cut it
  ribs: 1,                  // how deep its girth goes in and out along the grain: 1 an old oak's, 0.3 a smooth beech's
  rot: 0.3,                 // a sawn stump: how far its heart may have rotted out
  sides: [15, 100],         // on a log: how far round from its top they grow (degrees)
  rows: 0,                  // on a log: in so many rows along it, a hand apart, as on one that was drilled for them (0: where they like)
  from: 0.12, to: 0.94,     // on a trunk: between which shares of its height
  face: 0.6,                // on a trunk or a stump: on this share of its girth
  wide: 0.13, deep: 0.024,  // a cow pat's radius, how high it lies
};

/** @returns {{ stems, terminalStems, size }} as generateDichotomous; the terminal stems are the places, each with its `spot`: { p, n, near(along, round): the place so far from it along the wood (m) and round it (radians), room, late, key, size, aim, on: 'dung' for those in it }. */
export function generateBed(params, rng) {
  const c = { ...BED, ...params.bed }, p = { ...params, radialSegs: params.radialSegs ?? 5 }, stems = [], key = rng.next(), hash = (...what) => new Rng(`bed:${key}:${what.join(':')}`);
  const make = (points, radii, level, more) => { const s = Object.assign(makeStem({ points, radii }, level, 3, 0, 0, p), { baseIsFork: true }, more); s.winds = s.winds.map(() => 0); stems.push(s); return s; };
  const way = c.on === 'ground' ? bareGround(c, hash) : c.on === 'dung' ? cowPat(c, hash, make) : wooden(c, hash, make);
  if (c.on === 'ground') twigs(c, hash, make);

  return { stems, terminalStems: settle(c, way, hash, p, key), size: 1 };
}

/**
 * The places, as stems nobody sees: each looks at a dozen spots and takes the first that has room enough, or else the one with the most.
 * @param way  what they grow from: { look(rng) => { p, n }, beside(place, x, z) => another beside it, near(place, along, round) => the same by how far along the wood and round it }
 */
export function settle(c, way, hash, p = { radialSegs: 5 }, key = 0) {
  const taken = [], spots = [], many = Math.max(0, Math.round(c.amount * (c.times ?? 1))), inTufts = c.on === 'ground' ? (c.stand === 'tufts' ? 1 : 0) : c.tufts; let made = 0;
  for (let i = 0; made < many && i < 400; i++) {
    const r = hash('place', i), group = r.next() < inTufts, size = group ? Math.max(1, Math.round(lerp(c.tuft[0], c.tuft[1], r.next()))) : 1, wide = c.room * (group ? 0.75 + 0.35 * Math.sqrt(size) : 1); r.next(); let best = null, most = -Infinity, found = false;
    for (let k = 0; k < 12; k++) { const at = way.look(r), free = taken.reduce((m, t) => Math.min(m, t.p.distanceTo(at.p) - t.wide - wide), 0.5) - (at.less ?? 0) * c.room; if (!found && free > most) { most = free; best = at; found = free >= 0 && !at.less; } }
    taken.push({ p: best.p, wide }); const late = r.next();
    for (let j = 0; j < size && made < many; j++, made++) {
      const q = hash('body', i, j), first = j === 0, a = j * 2.39996 + r.next(), off = first && size > 1 ? 0.15 : Math.sqrt(j / size), at = size > 1 ? way.beside(best, Math.cos(a) * off * c.room * c.pack, Math.sin(a) * off * c.room * c.pack) : best;
      const aim = size > 1 && !first ? at.p.clone().sub(best.p).multiplyScalar(0.7) : null; if (aim) aim.y = 0; // (those of a tuft lean apart)
      spots.push(Object.assign(makeStem({ points: [at.p.clone().addScaledVector(at.n, -0.01), at.p.clone()], radii: [0.002, 0.002] }, 3, 3, 0, 0, p), { terminal: true, unseen: true, winds: [0, 0], spot: { p: at.p, n: at.n, on: at.on, near: way.near && ((along, round) => way.near(at, along, round)), room: c.room, key: `${key}:${i}:${j}`, late: clamp(late * 0.7 + (first ? 0 : 0.15 + 0.45 * q.next())), size: first ? 1 : lerp(c.least ?? 0.62, 1, q.next()), aim, part: size > 1 ? at.p.clone().sub(best.p).divideScalar(Math.max(1e-4, c.room * c.pack)) : null } })); // (part: where in its tuft it stands, 1 its edge)
    }
  }
  return spots;
}

/** The floor: places round the middle, or on a ring. */
function bareGround(c, hash) {
  const r0 = hash('ground'), gap = r0.next() * TAU, uneven = r0.next() * TAU;
  return {
    look: (r) => { const a = r.next() * TAU, e = r.next(), w = r.next() - 0.5; if (c.stand !== 'ring') { const d = c.spread * Math.sqrt(e); return { p: new Vector3(Math.cos(a) * d, 0, Math.sin(a) * d), n: UP.clone() }; } const d = c.spread * (1 + 0.1 * w + 0.07 * Math.sin(2 * a + uneven)); return { p: new Vector3(Math.cos(a) * d, 0, Math.sin(a) * d), n: UP.clone(), less: Math.max(0, Math.cos(a - gap) - 0.75) * 6 }; }, // (a ring has its gap)
    beside: (q, x, z) => ({ p: q.p.clone().add(new Vector3(x, 0, z)), n: new Vector3(x * 6, 1, z * 6).normalize() }),
  };
}

/** Dead twigs that lie about, each bent a little, on the ground along its whole length. */
function twigs(c, hash, make) {
  for (let i = 0; i < c.twigs; i++) {
    const r = hash('twig', i), a = r.next() * TAU, d = Math.max(0.12, c.spread) * Math.sqrt(r.next()) * 1.15, turn = r.next() * TAU, long = lerp(0.07, 0.24, r.next()), thick = lerp(0.0016, 0.0042, r.next()), points = [], n = 5; let g = turn; const at = new Vector3(Math.cos(a) * d, thick * 0.7, Math.sin(a) * d);
    for (let k = 0; k <= n; k++) { points.push(at.clone()); g += (r.next() - 0.5) * 0.55; at.add(new Vector3(Math.cos(g) * long / n, 0, Math.sin(g) * long / n)); } make(points, points.map((_, k) => thick * lerp(1, 0.6, k / n)), 1, { shut: true });
    if (r.next() < 0.6) { const k = 1 + Math.floor(r.next() * 3), s = g + (r.next() < 0.5 ? 1 : -1) * lerp(0.6, 1, r.next()), side = lerp(0.25, 0.5, r.next()) * long, foot = points[k]; make([foot.clone(), foot.clone().add(new Vector3(Math.cos(s) * side * 0.5, 0, Math.sin(s) * side * 0.5)), foot.clone().add(new Vector3(Math.cos(s + 0.2) * side, 0, Math.sin(s + 0.2) * side))], [thick * 0.62, thick * 0.55, thick * 0.4], 2, { shut: true }); }
  }
}

/** A log that was drilled: hole after hole along it, row beside row, every other row half a step on. */
const drilled = (q, c, long) => { const k = Math.floor(q.next() * c.rows), many = Math.max(2, Math.round(long / 0.13)), i = Math.floor(q.next() * many); return [(i + 0.3 + 0.4 * (k % 2) + 0.12 * (q.next() - 0.5)) / many, (c.rows > 1 ? (2 * k) / (c.rows - 1) - 1 : 0) * c.sides[1] * 0.85 + 5 * (q.next() - 0.5)]; };

/** Dead wood (felled-wood.js): places on it, on bark or bare wood, whichever is there. */
function wooden(bed, hash, make) {
  const much = 2 * hash('high').next() - 1, c = { ...bed, high: bed.high * (1 + bed.vary * much), tall: bed.tall * (1 + 0.32 * much) }; // (no two stand equally high)
  const f = fell(c.on, c, hash('wood'), make), lies = c.on === 'log', span = lies ? [0.05, 0.95] : c.on === 'stump' ? [0.24, 0.95] : [c.from, c.to];
  const near = (q, along, round) => f.on(clamp(q.t + along / f.long, lies ? 0.01 : 0.06, 0.99), q.g + round);
  return {
    near, look: (q) => (lies && c.rows ? (([e, g]) => f.on(lerp(...span, e), g * Math.PI / 180))(drilled(q, c, f.long)) : lies ? f.on(lerp(...span, q.next()), (q.next() < 0.5 ? -1 : 1) * lerp(c.sides[0], c.sides[1], q.next()) * Math.PI / 180) : f.on(lerp(...span, c.on === 'stump' ? q.next() ** 0.7 : q.next()), (c.on === 'stump' ? 2 * q.next() - 1 : q.next() + q.next() - 1) * Math.PI * c.face)),
    beside: (q, x, z) => (lies ? near(q, x, z / Math.max(q.r, 0.01)) : near(q, z, x / Math.max(q.r, 0.01))),
  };
}

const FOLDS = [[0, -0.5], [0.18, -0.55], [0.37, 1], [0.5, 0.05], [0.61, 0.9], [0.73, 0.1], [0.83, 0.55], [1, -0.4]]; // (how it fell: a hollow in the middle, ring after ring round it)
const row = (rows, t) => { let i = 1; while (i < rows.length - 1 && rows[i][0] < t) i++; const [a, b] = [rows[i - 1], rows[i]], f = clamp((t - a[0]) / (b[0] - a[0])); return lerp(a[1], b[1], f * f * (3 - 2 * f)); };

/** A cow pat: a low cake with an uneven outline, in rings that have run into one another, lumpy, dry on top. */
function cowPat(c, hash, make) {
  const r = hash('pat'), a = Array.from({ length: 12 }, () => r.next()), R = c.wide * lerp(0.88, 1.12, a[0]), high = c.deep * lerp(0.85, 1.2, a[1]), wave = (g, w) => w.reduce((s, [m, n, p]) => s + m * Math.sin(n * g + p * TAU), 0);
  const rim = (g) => R * (1 + wave(g, [[0.055, 2, a[2]], [0.045, 3, a[3]], [0.028, 5, a[4]], [0.016, 9, a[5]]])), stir = (g) => wave(g, [[0.045, 1, a[6]], [0.035, 2, a[7]], [0.02, 4, a[8]]]);
  /** how high it lies at a share of the way out, on this side of it */
  const lie = (o, g) => { const e = clamp((o - 0.62) / 0.38), body = (1 - e ** 2.4) ** 0.85, lumps = 0.0022 * (Math.sin(g * 5 + o * 9 + a[9] * TAU) * Math.sin(o * 17 + a[10] * TAU) + 0.7 * Math.sin(g * 11 + o * 21 + a[11] * TAU)); return -0.006 + (0.006 + high * (0.74 + 0.24 * row(FOLDS, clamp(o + stir(g) * Math.sin(Math.PI * o)))) + lumps * Math.min(1, 6 * o)) * body; };
  const at = (x, z) => { const l = Math.hypot(x, z), g = Math.atan2(z, x), o = l / rim(g); return new Vector3(x, o < 1 ? Math.max(0, lie(o, g)) : 0, z); };
  const place = (x, z) => { const d = 0.004, p = at(x, z), n = new Vector3(at(x - d, z).y - at(x + d, z).y, 2 * d, at(x, z - d).y - at(x, z + d).y).normalize(); return { p: p.addScaledVector(n, -0.002), n: n.lerp(UP, 0.35).normalize(), on: p.y > 0.004 ? 'dung' : undefined }; };
  make([new Vector3(0, -0.02, 0), new Vector3(0, -0.01, 0)], [0.001, 0.001], 0, { unseen: true, pat: { rim, lie, high, wide: R, spin: a[2] * TAU } });
  return { look: (q) => { const g = q.next() * TAU, e = q.next(), out = q.next() < 0.16 ? lerp(1.12, 1.5, e) : 0.88 * Math.sqrt(e), l = rim(g) * out; return place(Math.cos(g) * l, Math.sin(g) * l); }, beside: (q, x, z) => place(q.p.x + x, q.p.z + z) };
}

/** The pats among the stems, in the picture of a real one from straight above. */
export function drawPats(stems, map) {
  const q = map.pieces.dung?.all?.[0], out = []; if (!q) return out; const [u0, v0, u1, v1] = q.uv;
  for (const stem of stems) if (stem.pat) {
    const { rim, lie, high, wide, spin } = stem.pat, on = (o, g) => { const l = rim(g) * o; return new Vector3(Math.cos(g) * l, lie(o, g), Math.sin(g) * l); };
    const run = [0]; for (let i = 1; i <= 40; i++) run.push(run[i - 1] + Math.hypot(wide / 40, lie(i / 40, 0.7) - lie((i - 1) / 40, 0.7), lie(i / 40, 3.6) - lie((i - 1) / 40, 3.6))); const far = (o) => { const x = o * 40, i = Math.min(39, Math.floor(x)); return lerp(run[i], run[i + 1], x - i) / run[40]; }; // (the picture goes along its surface, not over the edge in one stroke)
    const lods = [[44, [0, 0.12, 0.24, 0.33, 0.4, 0.47, 0.54, 0.61, 0.68, 0.75, 0.82, 0.88, 0.94, 0.98, 1]], [22, [0, 0.22, 0.38, 0.5, 0.62, 0.76, 0.9, 1]], [12, [0, 0.4, 0.8, 1]]].map(([n, O]) => {
      const S = new Shape(map); let before = null;
      for (const o of O) {
        const line = Array.from({ length: n + 1 }, (_, j) => {
          const g = (j / n) * TAU, p = on(o, g), e = 0.03, w = 0.06, k = o < 0.02 ? UP.clone() : on(Math.min(1, o + e), g).sub(on(o - e, g)).cross(on(o, g + w).sub(on(o, g - w))).negate().normalize(); if (o > 0.99) k.set(Math.cos(g), 0.25, Math.sin(g));
          S.pos.push(p.x, p.y, p.z); const l = k.length() || 1; S.nrm.push(k.x / l, k.y / l, k.z / l); S.uv.push(lerp(u0, u1, 0.5 + 0.486 * far(o) * Math.cos(g + spin)), lerp(v0, v1, 0.5 - 0.486 * far(o) * Math.sin(g + spin))); S.shade.push(clamp(0.72 + 0.2 * row(FOLDS, o) * (1 - o ** 6) + 0.1 - 0.5 * o ** 24)); return S.n++;
        });
        if (before) for (let j = 0; j < n; j++) { if (o > O[1]) S.tri(before[j], before[j + 1], line[j]); S.tri(before[j + 1], line[j + 1], line[j]); } before = line;
      }
      return S.done();
    });
    out.push({ stem, lods, height: high, radius: wide, foot: wide, top: [0, 0], hub: new Vector3(0, high, 0), snow: false, count: {} });
  }
  return out;
}
