// The trunk of a palm that is more than a tube with bark: a line that leans and turns up again, thick at its foot and wherever its species swells, ringed by the scars of its fallen leaves, with a skirt of roots where it meets
// the ground; and above it, where a species has one, the smooth green shaft of its leaves' sheaths.
//
// The line comes from the same generator as every other stem (dichotomous.js, without forks). Here it gets its girth (`trunk` in the species' params) and its mesh. Bark is one picture that goes once round the trunk and up a few
// steps of leaf scars; where the scars lie in it is known (`rings.at`). Near by the trunk is built of runs of such steps, taken from the picture at random and turned: every run begins and ends at a scar, where bark breaks off in
// life as well, so that nothing repeats and no seam shows, and each scar stands out of the outline as far as it does in the picture's relief. Farther levels take the picture as it is, one length above the other.

import { BufferAttribute, BufferGeometry, Vector3 } from 'three/webgpu';
import { Rng } from './rng.js';
import { stops } from './palm-leaves.js';

const TAU = Math.PI * 2, UP = new Vector3(0, 1, 0), lerp = (a, b, t) => a + (b - a) * t, clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

export const TRUNK = {
  girth: 1,             // x its radius (params.trunkRadius), over its height: a number or stops [[share of the height, x], ...]
  foot: 1,              // and besides near the ground: stops [[metres, x], ...]
  region: [0, 0, 1, 1], // where the bark lies in the picture: once round, and `tall` metres up
  tall: 1.6,
  around: 1,            // so many times it goes round the trunk
  rings: null,          // { at: [0 ... 1] the scars' places in it, from its bottom, lip: how far each stands out below its edge (m) }
  young: null,          // { region, tall, rings, from: [share, share] }: another bark for the upper trunk, taking over at a scar between these places
  base: null,           // { region, tall }: another for its foot, once, from the ground up
  roots: null,          // { many, long: [m, m], thick: [m, m], high (m), rect }: roots out of the foot's side into the ground
  shaft: null,          // { long (m), girth: stops over its length, x the trunk's radius below it, rect }: the leaves' sheaths rolled into one smooth column
};

/** A tube or whatever else wears the bark's picture: the attributes of the trunk's own mesh. */
export const barkAcc = () => ({ pos: [], nrm: [], uv: [], wind: [], center: [], idx: [] });
export function barkGeometry(a) {
  if (!a.idx.length) return null; const g = new BufferGeometry();
  for (const [name, array, size] of [['position', a.pos, 3], ['normal', a.nrm, 3], ['uv', a.uv, 2], ['aWind', a.wind, 1], ['aStemCenter', a.center, 3]]) g.setAttribute(name, new BufferAttribute(new Float32Array(array), size));
  g.setIndex(a.idx); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

const _x = new Vector3(), _y = new Vector3(), _d = new Vector3(), _q = new Vector3(), _n = new Vector3();
/** A round stalk along these points, its strip of the picture once round it (`across`: so much of it) and up it once. `ends`: its last end closed. wind: one number, or one a point. */
export function tube(acc, points, radii, sides, rect, { wind = 0, spin = 0, ends = false, anchor = null, across = 1, flat = 1, face = null } = {}) {
  const [u0, v0, u1, v1] = rect, first = acc.pos.length / 3, many = points.length; let side = null;
  for (let i = 0; i < many; i++) {
    _d.subVectors(points[Math.min(many - 1, i + 1)], points[Math.max(0, i - 1)]).normalize(); if (!side) { side = new Vector3().crossVectors(_d, face ?? (Math.abs(_d.y) < 0.9 ? UP : new Vector3(1, 0, 0))).normalize(); } side.addScaledVector(_d, -side.dot(_d)).normalize(); _y.crossVectors(side, _d);
    const w = Array.isArray(wind) ? wind[i] : wind, c = anchor ?? points[i], r = radii[i];
    for (let j = 0; j <= sides; j++) { const a = (j / sides) * TAU + spin, cs = Math.cos(a), sn = Math.sin(a); _q.copy(points[i]).addScaledVector(side, cs * r).addScaledVector(_y, sn * r * flat); _n.copy(side).multiplyScalar(cs).addScaledVector(_y, sn / flat).normalize(); acc.pos.push(_q.x, _q.y, _q.z); acc.nrm.push(_n.x, _n.y, _n.z); acc.uv.push(lerp(u0, u1, (j / sides) * across), lerp(v0, v1, i / (many - 1))); acc.wind.push(w); acc.center.push(c.x, c.y, c.z); }
  }
  for (let i = 0; i < many - 1; i++) for (let j = 0; j < sides; j++) { const a = first + i * (sides + 1) + j, b = a + sides + 1; acc.idx.push(a, b, a + 1, a + 1, b, b + 1); }
  if (ends) { const p = points[many - 1], c = acc.pos.length / 3, w = Array.isArray(wind) ? wind[many - 1] : wind, k = anchor ?? p, last = first + (many - 1) * (sides + 1); acc.pos.push(p.x, p.y, p.z); acc.nrm.push(_d.x, _d.y, _d.z); acc.uv.push((u0 + u1) / 2, v1); acc.wind.push(w); acc.center.push(k.x, k.y, k.z); for (let j = 0; j < sides; j++) acc.idx.push(last + j, c, last + j + 1); }
}

/**
 * The trunk of one palm: its line, how thick it is everywhere, the runs of bark it is built of, its roots and its shaft. Writes the thickness back into the stems.
 * @returns {{ long: number, at: Function, radius: Function, runs: Array, roots: Array, top: { pos, dir, radius }, shaft }}
 */
export function planTrunk(stems, params, seed) {
  const T = { ...TRUNK, ...params.trunk }, points = [], winds = []; for (const s of stems) for (let i = points.length ? 1 : 0; i < s.points.length; i++) { points.push(s.points[i]); winds.push(s.winds[i]); }
  const run = [0]; for (let i = 1; i < points.length; i++) run.push(run[i - 1] + points[i].distanceTo(points[i - 1])); const long = run.at(-1), rng = new Rng(`${seed}:trunk`), R = params.trunkRadius * (1 + rng.vary(0, 0.08));
  const frames = [], way = (i) => new Vector3().subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize(); { let x = null; for (let i = 0; i < points.length; i++) { const y = way(i); x = (x ? x.clone() : new Vector3(1, 0, 0)).addScaledVector(y, -(x ? x.dot(y) : y.x)).normalize(); frames.push({ x, y }); } }
  /** The place `s` metres up the line. */
  const at = (s) => { let i = 0; while (i < points.length - 2 && run[i + 1] < s) i++; const f = clamp((s - run[i]) / Math.max(1e-6, run[i + 1] - run[i]), -4, 1), y = frames[i].y.clone().lerp(frames[i + 1].y, clamp(f)).normalize(), x = frames[i].x.clone().lerp(frames[i + 1].x, clamp(f)); x.addScaledVector(y, -x.dot(y)).normalize(); return { pos: points[i].clone().lerp(points[i + 1], f), x, y, z: new Vector3().crossVectors(x, y), wind: lerp(winds[i], winds[i + 1], clamp(f)) }; };
  const uneven = Array.from({ length: 24 }, () => rng.vary(0, params.trunkUneven ?? 0.02)), wander = (s) => { const k = clamp(s / long) * 22.99, i = Math.floor(k); return lerp(uneven[i], uneven[i + 1], k - i); };
  const radius = (s) => R * stops(T.girth, clamp(s / long)) * stops(T.foot, Math.max(0, s)) * (1 + wander(s)); { let s = 0; for (const stem of stems) for (let i = 0; i < stem.points.length; i++) { if (i) s += stem.points[i].distanceTo(stem.points[i - 1]); stem.radii[i] = radius(s); } }
  // the runs of leaf scars it is built of, foot to top
  const barks = [T, T.young, T.base], change = T.young ? long * lerp(...T.young.from, rng.next()) : Infinity, runs = []; let s = -0.05, last = -1; if (T.base) { runs.push({ bark: 2, turn: 0, parts: [{ s0: s, s1: Math.min(long, s + T.base.tall), v0: 0, v1: 1, lip: 0 }] }); s = runs[0].parts[0].s1; }
  while (s < long && runs.length < 400) {
    const bark = s >= change ? 1 : 0, B = barks[bark], scars = B.rings?.at ?? [0, 1], steps = scars.length - 1, take = Math.min(steps, 1 + rng.int(1, 4)); let from = rng.int(0, steps - take); if (from === last && steps > take) from = (from + 1) % (steps - take + 1); last = from;
    const grown = 1 + rng.vary(0, 0.07), parts = []; let p = s; for (let i = 0; i < take && p < long; i++) { const high = (scars[from + i + 1] - scars[from + i]) * B.tall * grown, to = Math.min(long, p + high); parts.push({ s0: p, s1: to, v0: scars[from + i], v1: lerp(scars[from + i], scars[from + i + 1], (to - p) / high), lip: B.rings?.lip?.[(from + i + 1) % (steps + 1)] ?? 0 }); p = to; } runs.push({ bark, turn: B.rings ? rng.next() : 0, parts }); s = p;
  }
  const roots = []; if (T.roots) for (let i = 0; i < T.roots.many; i++) { const g = (i + rng.next()) * TAU * 0.61803, high = T.roots.high * rng.next() ** 1.6; roots.push({ g, high, long: rng.range(...T.roots.long), thick: rng.range(...T.roots.thick), out: rng.range(0.15, 0.75), aside: rng.vary(0, 0.5), spin: rng.next() }); }
  const end = at(long), top = { pos: end.pos.clone(), dir: end.y.clone(), radius: radius(long) };
  const shaft = T.shaft ? { from: { pos: top.pos.clone(), dir: top.dir.clone(), radius: top.radius, x: end.x.clone(), wind: end.wind }, long: T.shaft.long * (1 + rng.vary(0, 0.12)) } : null; if (shaft) { top.pos.addScaledVector(top.dir, shaft.long); top.radius *= stops(T.shaft.girth, 1); }
  return { T, long, at, radius, runs, roots, top, shaft, barks, change, winds };
}

/**
 * What is left round the feet of a crown's leaves: the brown cloth of their sheaths, a barrel from the trunk's end up between them, and the old bracts and rags that hang from it.
 * h: { girth: stops over its height, x the trunk's radius, low, high (m below and above the crown's seat), rect, flaps, flapLong: [m, m], flapWide (half, m), flapRects }
 */
export function planHeart(top, axis, h, seed) {
  const rng = new Rng(`${seed}:heart`), x = new Vector3().crossVectors(axis, Math.abs(axis.y) < 0.95 ? UP : new Vector3(1, 0, 0)).normalize(), z = new Vector3().crossVectors(axis, x), rows = 7, points = [], radii = [], flaps = [];
  for (let i = 0; i <= rows; i++) { const t = i / rows, s = lerp(-h.low, h.high, t); points.push(top.pos.clone().addScaledVector(s < 0 ? top.dir : axis, s)); radii.push(top.radius * stops(h.girth, t) * (1 + rng.vary(0, 0.05))); }
  for (let i = 0; i < (h.flaps ?? 0); i++) { const a = i * Math.PI * (3 - Math.sqrt(5)) + rng.vary(0, 0.4), out = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)), long = rng.range(...h.flapLong), from = top.pos.clone().addScaledVector(axis, rng.range(-0.5 * h.low, 0.35 * h.high)).addScaledVector(out, top.radius * 0.95), wide = h.flapWide * rng.range(0.6, 1.25), away = rng.range(0.12, 0.6), p1 = from.clone().addScaledVector(out, 0.1).addScaledVector(axis, 0.04), p2 = p1.clone().addScaledVector(out, long * 0.45 * away).addScaledVector(UP, -long * 0.35), p3 = p2.clone().addScaledVector(out, long * rng.range(-0.05, 0.25) * away).addScaledVector(UP, -long * 0.6); flaps.push({ line: [from, p1, p2, p3], radii: [wide * 0.55, wide * 0.8, wide, 0.004], out, rect: rng.next() }); }
  return { points, radii, flaps, face: x };
}
export function emitHeart(plan, h, rung, wind, acc, few = 1) {
  tube(acc, rung ? plan.points.filter((_, i) => i % 2 === 1 || !i) : plan.points, rung ? plan.radii.filter((_, i) => i % 2 === 1 || !i) : plan.radii, [12, 8, 6][rung], h.rect, { wind, across: 1 });
  for (const [i, f] of plan.flaps.entries()) if (i % ((rung < 2 ? 1 : 2) * few) === 0) tube(acc, f.line, f.radii, [6, 4, 3][rung], h.flapRects[Math.floor(f.rect * h.flapRects.length)], { wind, anchor: f.line[0], flat: 0.3, face: f.out });
}

/**
 * The cut feet of old leaves, one close beside the other in the crown's own spiral, their pale cut faces outward: a Canary Island date palm's "pineapple", the few that stay on a queen palm.
 * c: { many, from, to (m below the crown's seat, up to m above it), girth: stops from the lowest to the highest, x the trunk's radius: where they stand, long: [m, m] how far they stand out, up (deg from level), wide, high (half, m), end: how wide they still are where they are cut, uneven, cut: how far a cut leans out over itself (1: 45 deg), rect (their skin), cuts: [rects] }
 */
export function planStubs(top, axis, c, seed) {
  const rng = new Rng(`${seed}:stubs`), x = new Vector3().crossVectors(axis, Math.abs(axis.y) < 0.95 ? UP : new Vector3(1, 0, 0)).normalize(), z = new Vector3().crossVectors(axis, x), out = [], many = Math.round(c.many);
  for (let i = 0; i < many; i++) {
    const t = (i + 0.5) / many, s = lerp(-c.from, c.to, t), a = i * Math.PI * (3 - Math.sqrt(5)) + rng.vary(0, 0.08), h = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)), up = (c.up + rng.vary(0, 9)) * Math.PI / 180, u = c.uneven ?? 0.2, long = lerp(...c.long, t) * (1 + rng.vary(0, u)), dir = h.clone().multiplyScalar(Math.cos(up)).addScaledVector(axis, Math.sin(up)).normalize();
    out.push({ at: top.pos.clone().addScaledVector(s < 0 ? top.dir : axis, s).addScaledVector(h, top.radius * stops(c.girth, t) - 0.04), dir, long: long + 0.04, side: new Vector3().crossVectors(axis, h).normalize(), wide: c.wide * (1 + rng.vary(0, u)), high: c.high * (1 + rng.vary(0, u)), slant: rng.vary(0, 0.35), cut: rng.next() });
  }
  return out;
}
/** `phone`: each for five triangles, its two upper sides and the pale cut, and one in `phone` of them. */
export function emitStubs(stubs, c, rung, wind, acc, phone = 0) {
  const lens = phone ? [[-1, -0.35], [0.1, 1], [1, -0.35]] : rung ? [[-1, 0], [-0.1, 1], [1, 0], [0.1, -0.7]] : [[-1, 0], [-0.55, 0.72], [0.1, 1], [0.7, 0.6], [1, 0], [0.2, -0.75], [-0.5, -0.5]], n = lens.length, [u0, v0, u1, v1] = c.rect;
  for (const [i, s] of stubs.entries()) {
    if (i % (phone || (rung === 2 ? 2 : 1))) continue; const up = _d.crossVectors(s.dir, s.side).normalize().clone(); if (up.dot(UP) < 0) up.negate(); const cut = c.cuts[Math.floor(s.cut * c.cuts.length)], first = acc.pos.length / 3, put = (p, m, u, v) => { acc.pos.push(p.x, p.y, p.z); acc.nrm.push(m.x, m.y, m.z); acc.uv.push(u, v); acc.wind.push(wind); acc.center.push(s.at.x, s.at.y, s.at.z); };
    for (let k = 0; k < 2; k++) for (let j = 0; j <= n; j++) { const [e, f] = lens[j % n], w = k ? (c.end ?? 1) : 1.25; _q.copy(s.at).addScaledVector(s.dir, k ? s.long * (1 + (c.cut ?? 0.9) * f * (s.high / s.long)) + e * s.slant * s.wide * 0.4 : 0).addScaledVector(s.side, e * s.wide * w).addScaledVector(up, f * s.high * w); _n.copy(s.side).multiplyScalar(e / s.wide).addScaledVector(up, f / s.high).normalize(); put(_q, _n, lerp(u0, u1, j / n), lerp(v0, v1, k)); }
    for (let j = 0; j < (phone ? 2 : n); j++) { const a = first + j, b = a + n + 1; acc.idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const face = acc.pos.length / 3; if (phone) { for (let j = 0; j < 3; j++) { const [e, f] = lens[j]; _q.fromArray(acc.pos, (first + n + 1 + j) * 3); put(_q, s.dir, lerp(cut[0], cut[2], 0.5 + 0.5 * e), lerp(cut[1], cut[3], 0.5 + 0.5 * f)); } acc.idx.push(face, face + 2, face + 1); continue; }
    const mid = new Vector3(); for (let j = 0; j < n; j++) mid.add(_q.fromArray(acc.pos, (first + n + 1 + j) * 3)); mid.multiplyScalar(1 / n); put(mid, s.dir, (cut[0] + cut[2]) / 2, (cut[1] + cut[3]) / 2); for (let j = 0; j <= n; j++) { const [e, f] = lens[j % n]; _q.fromArray(acc.pos, (first + n + 1 + j) * 3); put(_q, s.dir, lerp(cut[0], cut[2], 0.5 + 0.5 * e), lerp(cut[1], cut[3], 0.5 + 0.5 * f)); } for (let j = 0; j < n; j++) acc.idx.push(face, face + 2 + j, face + 1 + j);
  }
}

/** One level of it. spec: { sides, rows ('rings': every scar with its lip; else a row every so many metres), roots (the share of them) } */
export function trunkGeometry(plan, spec) {
  const { T, long, at, radius, barks } = plan, acc = barkAcc(), arcs = Math.max(1, T.around), per = Math.max(3, Math.round(spec.sides / arcs)), sides = per * arcs;
  const ring = (s, r, slope, B, v, turn = 0) => {
    const f = at(s), [u0, v0, u1, v1] = B.region, k = Math.floor(turn * sides), first = acc.pos.length / 3;
    for (let q = 0; q < arcs; q++) for (let j = 0; j <= per; j++) {
      const a = ((q * per + j + k) / sides) * TAU, c = Math.cos(a), e = Math.sin(a); _x.copy(f.x).multiplyScalar(c).addScaledVector(f.z, e); _n.copy(_x).addScaledVector(f.y, -slope).normalize();
      acc.pos.push(f.pos.x + _x.x * r, f.pos.y + _x.y * r, f.pos.z + _x.z * r); acc.nrm.push(_n.x, _n.y, _n.z); acc.uv.push(lerp(u1, u0, j / per), lerp(v0, v1, v)); acc.wind.push(f.wind); acc.center.push(f.pos.x, f.pos.y, f.pos.z);
    }
    return first;
  };
  const join = (a, b) => { for (let q = 0; q < arcs; q++) for (let j = q * (per + 1), end = j + per; j < end; j++) acc.idx.push(a + j, b + j, a + j + 1, a + j + 1, b + j, b + j + 1); }, slope = (s) => (radius(Math.min(long, s + 0.04)) - radius(Math.max(-0.05, s - 0.04))) / 0.08;
  const between = (s0, high) => { const list = []; let s = s0; for (;;) { s += s < 0.5 ? 0.12 : s < 1.5 ? 0.2 : 0.42; if (s > s0 + high - 0.08) return list; list.push([(s - s0) / high, 0]); } }; // (rows for a bark whose scars run nowhere all the way round: as its curve needs them)
  if (spec.rows === 'rings') for (const run of plan.runs) {
    const B = barks[run.bark]; let from = null;
    for (const p of run.parts) { const high = p.s1 - p.s0, near = p.s0 < (spec.fine ?? 5), a = from ?? ring(p.s0, radius(p.s0), slope(p.s0), B, p.v0, run.turn), rows = B.rings ? (near ? [[0.55, 0.15], [0.93, 1]] : []) : between(p.s0, high); let was = a; for (const [t, out] of rows) { const s = p.s0 + high * t, b = ring(s, radius(s) + p.lip * out, slope(s) + (out < 1 ? p.lip / high : 0), B, lerp(p.v0, p.v1, t), run.turn); join(was, b); was = b; } from = ring(p.s1, radius(p.s1), slope(p.s1), B, p.v1, run.turn); join(was, from); }
  } else {
    let s = -0.05; while (s < long - 1e-4) { const B = barks[T.base && s < 0 ? 2 : s >= plan.change - 1e-4 ? 1 : 0], stop = Math.min(long, s + B.tall, s < plan.change - 1e-4 ? plan.change : Infinity), places = []; { let p = s; while (p < stop - 1e-4) { places.push(p); p += Math.min(spec.rows, p < 0.9 ? spec.rows * 0.35 + 0.05 : spec.rows); } if (stop - places.at(-1) < spec.rows * 0.3 && places.length > 1) places.pop(); places.push(stop); } let was = null; for (const p of places) { const b = ring(p, radius(p), slope(p), B, (p - s) / B.tall); if (was != null) join(was, b); was = b; } s = stop; }
  }
  if (T.roots && spec.roots > 0) for (const [i, r] of plan.roots.entries()) {
    if (i >= plan.roots.length * spec.roots) break; const f = at(r.high), R = radius(r.high), out = f.x.clone().multiplyScalar(Math.cos(r.g)).addScaledVector(f.z, Math.sin(r.g)).setY(0).normalize(), side = new Vector3().crossVectors(UP, out), a = f.pos.clone().addScaledVector(out, R * 0.9), low = r.high * 0.45, ground = at(0), mid = at(low).pos.addScaledVector(out, radius(low) + r.thick + r.long * r.out * 0.3).addScaledVector(side, r.aside * r.long * 0.3), end = ground.pos.addScaledVector(out, radius(0) + r.long * r.out).addScaledVector(side, r.aside * r.long * 0.8); mid.y = low; end.y = -0.06; // (over the flare of the foot, not through it)
    tube(acc, [a, mid, end], [r.thick, r.thick * 0.95, r.thick * 0.8], spec.rootSides ?? 3, T.roots.rect, { spin: r.spin * TAU });
  }
  if (plan.shaft) {
    const { from, long: tall } = plan.shaft, rows = spec.shaft ?? 8, points = [], radii = []; for (let i = 0; i <= rows; i++) { const t = i / rows; points.push(from.pos.clone().addScaledVector(from.dir, tall * t - (i ? 0 : 0.02))); radii.push(from.radius * stops(T.shaft.girth, t)); } tube(acc, points, radii, sides, T.shaft.rect, { wind: from.wind });
  }
  return barkGeometry(acc);
}
