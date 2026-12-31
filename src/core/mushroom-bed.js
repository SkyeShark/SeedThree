// What mushrooms grow from, and where on it each of them stands.
//
//   ground   the floor of a wood or a meadow: scattered, in a ring, in tufts; between them a few dead twigs lie about
//   log      a fallen trunk with the stubs of its limbs, sawn at both ends, sunk a little into the ground
//   stump    what is left of a felled tree, widening to its roots
//   trunk    a dead trunk that still stands, broken off above
//
// The wood is made of the same stems as every other plant's (dichotomous.js), and wears the bark of the species its preset names. The places are found one after the other: each looks at a
// handful of spots and takes the one with the most room. So the first ones stay where they are when more come, and the dial for how many there are adds and takes away and moves none.
//
// Units are metres.

import { Vector3 } from 'three/webgpu';
import { makeStem } from './dichotomous.js';
import { Shape } from './flower-stalk.js';
import { Rng } from './rng.js';

const TAU = Math.PI * 2, UP = new Vector3(0, 1, 0), lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t));

export const BED = {
  on: 'ground',             // 'ground', 'log', 'stump' or 'trunk'
  amount: 7,                // how many mushrooms
  stand: 'scattered',       // on the ground: 'scattered', 'ring' or 'tufts'
  spread: 0.45,             // how far from the middle (the ring's radius)
  room: 0.07,               // how much room each looks for
  tuft: [3, 6],             // how many come up together in a tuft (on wood: in one place)
  pack: 0.42,               // how far apart those of a tuft stand, against that room
  tufts: 0,                 // on wood: the share of the places where several come up together
  twigs: 4,                 // dead twigs on the ground
  long: 1.3, thick: 0.12,   // a log's length and its radius
  high: 0.36,               // a stump's height
  tall: 1.7,                // a standing trunk's
  stubs: 3,                 // stubs of limbs on a log or a trunk
  sides: [15, 100],         // on a log: how far round from its top they grow (degrees)
  from: 0.12, to: 0.94,     // on a trunk: between which shares of its height
  face: 0.6,                // on a trunk or a stump: on this share of its girth
};

/** @returns {{ stems, terminalStems, size }} as generateDichotomous; the terminal stems are the places, each with its `spot`: { p, n, late, key, size, aim }. */
export function generateBed(params, rng) {
  const c = { ...BED, ...params.bed }, p = { ...params, radialSegs: params.radialSegs ?? 5 }, stems = [], key = rng.next(), hash = (...what) => new Rng(`bed:${key}:${what.join(':')}`);
  const make = (points, radii, level, more) => { const s = Object.assign(makeStem({ points, radii }, level, 3, 0, 0, p), { baseIsFork: true }, more); s.winds = s.winds.map(() => 0); stems.push(s); return s; };
  const way = c.on === 'ground' ? bareGround(c, hash) : c.on === 'log' ? log(c, hash, make) : c.on === 'stump' ? stump(c, hash, make) : trunk(c, hash, make);
  if (c.on === 'ground') twigs(c, hash, make);

  // the places: each looks at a dozen spots and takes the one with the most room
  const taken = [], spots = [], many = Math.max(0, Math.round(c.amount)), inTufts = c.on === 'ground' ? (c.stand === 'tufts' ? 1 : 0) : c.tufts; let made = 0;
  for (let i = 0; made < many && i < 400; i++) {
    const r = hash('place', i), group = r.next() < inTufts, size = group ? Math.max(1, Math.round(lerp(c.tuft[0], c.tuft[1], r.next()))) : 1, wide = c.room * (group ? 0.75 + 0.35 * Math.sqrt(size) : 1); r.next(); let best = null, most = -Infinity;
    for (let k = 0; k < 12; k++) { const at = way.look(r), free = taken.reduce((m, t) => Math.min(m, t.p.distanceTo(at.p) - t.wide - wide), 0.5) - (at.less ?? 0) * c.room; if (free > most) { most = free; best = at; } }
    taken.push({ p: best.p, wide }); const late = r.next();
    for (let j = 0; j < size && made < many; j++, made++) {
      const q = hash('body', i, j), first = j === 0, a = j * 2.39996 + r.next(), off = first && size > 1 ? 0.15 : Math.sqrt(j / size), at = size > 1 ? way.beside(best, Math.cos(a) * off * c.room * c.pack, Math.sin(a) * off * c.room * c.pack) : best;
      const aim = size > 1 && !first ? at.p.clone().sub(best.p).multiplyScalar(0.7) : null; if (aim) aim.y = 0; // (those of a tuft lean apart)
      spots.push(Object.assign(makeStem({ points: [at.p.clone().addScaledVector(at.n, -0.01), at.p.clone()], radii: [0.002, 0.002] }, 3, 3, 0, 0, p), { terminal: true, unseen: true, winds: [0, 0], spot: { p: at.p, n: at.n, key: `${key}:${i}:${j}`, late: clamp(late * 0.7 + (first ? 0 : 0.15 + 0.45 * q.next())), size: first ? 1 : lerp(0.62, 1, q.next()), aim } }));
    }
  }
  return { stems, terminalStems: spots, size: 1 };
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
    for (let k = 0; k <= n; k++) { points.push(at.clone()); g += (r.next() - 0.5) * 0.55; at.add(new Vector3(Math.cos(g) * long / n, 0, Math.sin(g) * long / n)); } make(points, points.map((_, k) => thick * lerp(1, 0.6, k / n)), 1);
    if (r.next() < 0.6) { const k = 1 + Math.floor(r.next() * 3), s = g + (r.next() < 0.5 ? 1 : -1) * lerp(0.6, 1, r.next()), side = lerp(0.25, 0.5, r.next()) * long, foot = points[k]; make([foot.clone(), foot.clone().add(new Vector3(Math.cos(s) * side * 0.5, 0, Math.sin(s) * side * 0.5)), foot.clone().add(new Vector3(Math.cos(s + 0.2) * side, 0, Math.sin(s + 0.2) * side))], [thick * 0.62, thick * 0.55, thick * 0.4], 2); }
  }
}

/** Wood with a line down its middle: a point on its bark and the way out of it, by how far along (0..1) and how far round. */
function bark(points, radii, side0) {
  const n = points.length - 1, at = (t) => { const x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, d = points[i + 1].clone().sub(points[i]).normalize(), a = side0.clone().addScaledVector(d, -side0.dot(d)).normalize(); return { p: points[i].clone().lerp(points[i + 1], f), r: lerp(radii[i], radii[i + 1], f), d, a, b: new Vector3().crossVectors(d, a) }; };
  return (t, g, deep = 0.006) => { const q = at(t), out = q.a.clone().multiplyScalar(Math.cos(g)).addScaledVector(q.b, Math.sin(g)); return { p: q.p.clone().addScaledVector(out, q.r - deep), n: out, t, g, r: q.r }; };
}

const wavy = (r, n, m) => { const a = r.next() * TAU, b = r.next() * TAU; return Array.from({ length: n + 1 }, (_, i) => [m * Math.sin((i / n) * 3.1 + a), m * Math.sin((i / n) * 4.3 + b)]); };

/** Stubs of limbs that have broken off. */
function stubs(c, hash, on, make) {
  for (let i = 0; i < c.stubs; i++) { const r = hash('stub', i), q = on(lerp(0.12, 0.9, r.next()), r), thick = c.thick * lerp(0.14, 0.3, r.next()), long = thick * lerp(1.2, 3.6, r.next()), dir = q.n.clone().addScaledVector(q.d ?? UP, 0.5).normalize(), foot = q.p.clone().addScaledVector(q.n, -thick); make([foot, foot.clone().addScaledVector(dir, thick + long * 0.5), foot.clone().addScaledVector(dir, thick + long)], [thick * 1.25, thick, thick * 0.92], 1, { broken: r.next() * TAU, more: 2 }); }
}

function log(c, hash, make) {
  const r = hash('log'), n = 9, turn = r.next() * TAU, along = new Vector3(Math.cos(turn), 0, Math.sin(turn)), side = new Vector3(-along.z, 0, along.x), bend = wavy(r, n, c.long * 0.022), taper = lerp(0.8, 0.95, r.next()), points = [], radii = [];
  for (let i = 0; i <= n; i++) { const t = i / n, R = c.thick * lerp(1, taper, t) * (1 + 0.04 * Math.sin(i * 2.4 + turn)); radii.push(R); points.push(along.clone().multiplyScalar((t - 0.5) * c.long).addScaledVector(side, bend[i][0]).setY(R * 0.84 + bend[i][1] * 0.35)); } // (sunk a little: old wood settles)
  make(points, radii, 0, { more: 4, sawn: true, ends: true }); const on = bark(points, radii, UP);
  stubs(c, hash, (t, q) => ({ ...on(t, (q.next() < 0.5 ? -1 : 1) * lerp(0.1, 1.3, q.next())), d: along }), make);
  return { look: (q) => { const t = lerp(0.05, 0.95, q.next()), g = (q.next() < 0.5 ? -1 : 1) * lerp(c.sides[0], c.sides[1], q.next()) * Math.PI / 180; return on(t, g); }, beside: (q, x, z) => on(q.t + x / c.long, q.g + z / Math.max(q.r, 0.01)) };
}

function upright(c, r, high, n, foot) {
  const lean = wavy(r, n, high * 0.012), points = [], radii = []; for (let i = 0; i <= n; i++) { const h = lerp(-0.08, high, i / n); points.push(new Vector3(lean[i][0], h, lean[i][1])); radii.push(c.thick * (1 + foot * Math.exp(-Math.max(0, h) / (c.thick * 0.7))) * (1 - 0.05 * Math.max(0, h)) * (1 + 0.025 * Math.sin(i * 2.4))); }
  return { points, radii };
}

function stump(c, hash, make) {
  const r = hash('stump'), { points, radii } = upright(c, r, c.high, 8, 0.55), face = r.next() * TAU; make(points, radii, 0, { more: 5, sawn: true, ends: true }); const on = bark(points, radii, new Vector3(Math.cos(face), 0, Math.sin(face)));
  return { look: (q) => on(lerp(0.26, 0.97, q.next() ** 0.7), (q.next() - 0.5) * TAU * c.face), beside: (q, x, z) => on(clamp(q.t + z / c.high, 0.22, 0.99), q.g + x / Math.max(q.r, 0.01)) };
}

function trunk(c, hash, make) {
  const r = hash('trunk'), { points, radii } = upright(c, r, c.tall, 12, 0.4), face = r.next() * TAU; make(points, radii, 0, { more: 4, broken: r.next() * TAU }); const on = bark(points, radii, new Vector3(Math.cos(face), 0, Math.sin(face)));
  stubs(c, hash, (t, q) => on(lerp(0.4, 0.95, t), q.next() * TAU), make);
  return { look: (q) => on(lerp(c.from, c.to, q.next()), (q.next() + q.next() - 1) * Math.PI * c.face), beside: (q, x, z) => on(clamp(q.t + z / c.tall, 0.05, 0.97), q.g + x / Math.max(q.r, 0.01)) };
}

/** The sawn ends of the wood: its rings, a picture of a real one, on a disc before each end. */
export function drawEnds(stems, map) {
  const set = map.pieces.end?.all; if (!set) return []; const out = [];
  for (const stem of stems) if (stem.ends) for (const first of stem.points[0].y < -0.01 ? [false] : [true, false]) {
    const P = stem.points, i = first ? 0 : P.length - 1, at = P[i], d = at.clone().sub(P[first ? 1 : i - 1]).normalize(), R = stem.radii[i], x = new Vector3().crossVectors(d, Math.abs(d.y) < 0.8 ? UP : new Vector3(1, 0, 0)).normalize(), y = new Vector3().crossVectors(d, x), q = set[first ? 0 : set.length - 1], [u0, v0, u1, v1] = q.uv;
    const lods = [24, 14, 8].map((n) => { const S = new Shape(map), put = (l, g, u, v) => { const p = at.clone().addScaledVector(d, 0.0012).addScaledVector(x, Math.cos(g) * l).addScaledVector(y, Math.sin(g) * l); S.pos.push(p.x, p.y, p.z); S.nrm.push(d.x, d.y, d.z); S.uv.push(lerp(u0, u1, u), lerp(v0, v1, v)); S.shade.push(0.95); return S.n++; }, heart = put(0, 0, 0.5, 0.5), rim = Array.from({ length: n }, (_, j) => { const g = (j / n) * TAU; return put(R * 1.004, g, 0.5 + 0.49 * Math.cos(g), 0.5 + 0.49 * Math.sin(g)); }); for (let j = 0; j < n; j++) S.tri(heart, rim[j], rim[(j + 1) % n]); return S.done(); });
    out.push({ stem, lods, height: 0, radius: R, foot: R, top: [0, 0], hub: at.clone(), snow: false, count: {} });
  }
  return out;
}
