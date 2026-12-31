// How wood grows out of wood. The generator gives every stem a line of its own that starts on the line of the one it grew from; drawn as plain tubes a limb would stand in its bough like a pipe pushed
// into another, and where a trunk ends in several limbs each would stand on its cut end.
//
//   A FORK      A stem that goes on from another's end starts on that one's very last ring, corner on corner, leaves it in the direction it ends in, and bends into its own over two to three radii,
//               while it grows as thin as it is. So the outline runs on, and between two limbs the wood fills the crotch up to where they part.
//   A SIDE      A stem that leaves another's side is cut where it comes out: its first rings follow the line in which it meets the other's skin (as that is drawn, side for side), the first of them
//               just inside, so that nothing stands open; farther out they come back to level ones. There it is wider, most above and beneath, and lit as the skin beside it.
//
// And at a side it wears the other's bark for a hand's breadth, until its own takes over along the plates (bark-layers.js). Not projected onto it, that would draw the bark out into streaks wherever
// the two run nearly the same way, but unrolled: at every place of that line the bark goes straight on across the edge, as if the limb's skin had been pulled out of the disc it covers, at its true
// scale both ways. A disc has not skin enough for that for long: how fast it runs short is known for every side of the limb, and by then the limb wears its own.
//
// Units are metres and radians.

import { Vector3 } from 'three/webgpu';

const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

const FORK = { // in radii of the wood at the fork
  long: 2.9, slow: 3.2,                  // how long the change takes; on a short limb no quicker than this many times what it loses
  stout: [0.5, 1.1, 1.9, 2.9], slight: [1, 2.9], // where it is drawn
  hold: 0.7,                             // up to which share of it a limb keeps the corners it started with
};
const SIDE = {
  inside: 0.06,         // its first ring lies so far within the other, in its own radii
  corners: [8, 6],      // so many at least have the two rings at the line itself, however few the limb has beyond them; and on a slight one
  between: [0.3, 0.64], // rings between the one where the other's bark ends and the level one the joint ends with, on a stout limb: how far on the way
  wide: 0.5, over: 1.7, // it is so much wider where it comes out, and that much farther on (in its own radii) no wider than it is
  short: 0.4, zone: [0.05, 0.12, 0.75], // the disc's skin may run short by so much; and how far the other's bark goes on it: at the very least, at least, at most (in its radii)
};
const OUT = 1.45; // and is drawn out by no more than this on the way

/** How much of what a stem was at its fork is left in it, `t` of the way along the change. */
const left = (t) => (t >= 1 ? 0 : (1 - t) * (1 - t) * (1 + 2 * t));
const forkLength = (R, stem) => Math.min(FORK.long * R, Math.max(0.45 * stem.length, Math.min(FORK.slow * (R - stem.radii[0]), 0.65 * stem.length))), goesOn = (stem, parent) => parent && stem.points[0].distanceToSquared(parent.points.at(-1)) < 1e-8;

/** How thick a stem is drawn at a point of its line (section i, share t of it, s metres along): thicker than it is grown after a fork and over its foot. */
function girthAt(stem, byId, i, t, s, footWidth) {
  let r = lerp(stem.radii[i], stem.radii[i + 1], t); const parent = byId.get(stem.parentId);
  if (goesOn(stem, parent)) { const R = parent.radii.at(-1); r += (R - stem.radii[0]) * left(s / forkLength(R, stem)); }
  return stem.foot && footWidth ? r * Math.max(1, footWidth(stem.foot, s, 0, true)) : r;
}

/**
 * How a stem hangs on the one it grew from, or null where it is too slight to show.
 * @param least  the slightest limb that gets rings of its own for it (m of radius); `rings` how many: 4 (2 on those under twice that girth), 2, or 0: only forks, and without rings of their own
 */
export function jointOf(stem, byId, { least = 0.045, rings = 4 }, footWidth) {
  const parent = byId.get(stem.parentId); if (!parent || stem.points.length < 2) return null;
  const at = stem.points[0], P = parent.points, r = stem.radii[0];
  if (goesOn(stem, parent)) { const R = parent.radii.at(-1), long = forkLength(R, stem); return { fork: true, R, r, long, marks: rings && r >= least * 0.5 ? (rings > 2 && r >= 2 * least ? FORK.stout : FORK.slight).map((k) => (k / FORK.long) * long) : [] }; }
  if (r < least || !rings) return null;
  let best = Infinity, arc = 0, run = 0, near = 0, share = 0; const a = new Vector3(), q = new Vector3(), foot = new Vector3(), axis = new Vector3();
  for (let i = 0; i + 1 < P.length; i++) {
    a.subVectors(P[i + 1], P[i]); const long = a.length(), t = clamp(q.subVectors(at, P[i]).dot(a) / Math.max(1e-12, long * long)), far = q.copy(P[i]).addScaledVector(a, t).distanceToSquared(at);
    if (far < best) { best = far; foot.copy(q); axis.copy(a); arc = run + t * long; near = i; share = t; } run += long;
  }
  const R = girthAt(parent, byId, near, share, arc, footWidth); if (best > R * R) return null; // (not on it at all: a generator's own idea)
  axis.normalize(); const toward = new Vector3().subVectors(stem.points[1], at).normalize(), cos = toward.dot(axis), sin = Math.sqrt(Math.max(0, 1 - cos * cos)); if (sin < 0.2) return null;
  const more = clamp((R * 0.97) / r - 1, 0, SIDE.wide), rho = r * (1 + more), top = (R + rho * Math.abs(cos)) / sin; if (top > stem.length * 0.5) return null; // (never stouter than what carries it; where its last side is out)
  const slight = r < 2 * least, between = rings > 2 && !slight ? SIDE.between : [], corners = SIDE.corners[rings > 2 && slight ? 1 : 0], up = axis.clone().addScaledVector(toward, -cos); if (up.lengthSq() > 1e-6) up.normalize();
  return { fork: false, R, r, foot, axis, arc, toward, up, sin, more, between, corners, mid: R / sin, top, end: Math.min(top + (between.length ? 1.9 : 1.5) * r, stem.length * 0.75) };
}

/** Where the rings of such a stem are, metres along it, its own (`kept`, those its level draws) and the joint's; and how many of them are the joint's own slanted ones. */
export function ringsWith(joint, kept) {
  const last = kept.at(-1);
  if (joint.fork) return { arcs: joint.marks.length ? [0, ...joint.marks, ...kept.filter((s) => s > joint.long * 1.08 && s < last), last] : kept, slanted: 0 };
  const { between, mid, end, r } = joint, far = Math.min(mid + 0.4 * r, lerp(mid, end, 0.5)); return { arcs: [mid, far, ...between.map((k) => lerp(far, end, k)), end, ...kept.filter((s) => s > end + 0.2 * r && s < last), last], slanted: 3 + between.length };
}
/** How many corners each of its rings has: a stem that goes on from another's end keeps that one's until it has all but left the fork; one that leaves another's side has more where it does. */
export const cornersWith = (joint, arcs, seg, from) => arcs.map((s, i) => (from ? (i === 0 || (from.sides > seg && s <= FORK.hold * joint.long) ? from.sides : seg) : i < 2 ? Math.max(seg, joint.corners) : seg));

const A = new Vector3(), B = new Vector3(), H = new Vector3();
/** The line of a stem that goes on from another's end, s metres along: it leaves in that one's direction and comes back to its own line. Writes the place, and the way it runs there. */
export function forkLine(s, joint, start, startWay, end, endWay, place, way) {
  const L = joint.long, t = clamp(s / L), u = 1 - t, a = u * u * (1 + 2 * t), b = u * u * t * L, c = t * t * (3 - 2 * t), d = -t * t * u * L;
  place.copy(start).multiplyScalar(a).addScaledVector(startWay, b).addScaledVector(end, c).addScaledVector(endWay, d);
  way.copy(start).multiplyScalar((-6 * t * u) / L).addScaledVector(startWay, u * (1 - 3 * t)).addScaledVector(end, (6 * t * u) / L).addScaledVector(endWay, t * (3 * t - 2)).normalize();
}
/** How thick it is there, over what it is grown, and how fast that goes. */
export const forkGirth = (s, joint) => ({ more: (joint.R - joint.r) * left(s / joint.long), fall: s < joint.long ? (-(joint.R - joint.r) * 6 * (s / joint.long) * (1 - s / joint.long)) / joint.long : 0 });

// ---- the skin of a stem as it has been drawn ---------------------------------------------------

/** A stem as it lies there drawn: its line, the frame and the corners of each ring, and its bark. What hangs on it later asks it where its skin is. */
export class Skin {
  /**
   * @param points  the rings' middles; `arcs` metres along; `N`, `B` their frames
   * @param rings   each { arcs: metres along of every corner (or null: level), radii: how far each corner lies out }
   * @param bark    { uScale, v: at each ring } or null; `winds` how far each ring sways, or null
   */
  constructor({ points, arcs, N, B: across, rings, bark, winds }) { Object.assign(this, { points, arcs, N, B: across, rings, bark, winds }); }

  /** Where a point lies against it: { i, t: the section and the share of it, s: metres along, a: round it, out: from its middle line, n: that way } */
  of(p, to = {}) {
    const { points, arcs } = this; let best = Infinity;
    for (let i = 0; i + 1 < points.length; i++) {
      A.subVectors(points[i + 1], points[i]); const long = A.lengthSq(); let t = B.subVectors(p, points[i]).dot(A) / Math.max(1e-12, long); t = clamp(t, i ? 0 : -Infinity, i + 2 < points.length ? 1 : Infinity);
      const far = B.addScaledVector(A, -t).lengthSq(); if (far < best) { best = far; to.i = i; to.t = t; to.s = lerp(arcs[i], arcs[i + 1], t); H.copy(B); }
    }
    this.frame(to.i, to.t, A, B); to.a = Math.atan2(H.dot(B), H.dot(A)); to.out = Math.sqrt(best); (to.n ??= new Vector3()).copy(H); return to;
  }
  frame(i, t, n, b) { const k = clamp(t); n.copy(this.N[i]).lerp(this.N[i + 1], k).normalize(); b.copy(this.B[i]).lerp(this.B[i + 1], k).normalize(); }
  /** A ring round an angle: [how far along its edge is there, how far out]. */
  edge(i, a) {
    const { arcs, radii } = this.rings[i], n = radii.length, f = ((((a / TAU) % 1) + 1) % 1) * n, j = Math.min(n - 1, Math.floor(f)), k = (j + 1) % n, x = f - j, side = TAU / n, p = radii[j], q = radii[k], r = (p * q * Math.sin(side)) / Math.max(1e-9, p * Math.sin(x * side) + q * Math.sin((1 - x) * side));
    return [arcs ? lerp(arcs[j], arcs[k], x) : this.arcs[i], r];
  }
  /** How far its skin lies from its middle line, `s` metres along and toward `a`, side for side as it is drawn. */
  radius(s, a, i = 0) {
    const n = this.rings.length; i = clamp(i, 0, n - 2); let [s0, r0] = this.edge(i, a), [s1, r1] = this.edge(i + 1, a);
    while (s > s1 && i < n - 2) { i++; [s0, r0] = [s1, r1]; [s1, r1] = this.edge(i + 1, a); } while (s < s0 && i > 0) { i--; [s1, r1] = [s0, r0]; [s0, r0] = this.edge(i, a); }
    return lerp(r0, r1, clamp((s - s0) / Math.max(1e-9, s1 - s0)));
  }
  /** Its bark's place along it (v), and how much of that goes by with every metre. */
  bark_(s) { const { arcs, bark: { v } } = this; let i = 0; while (i < arcs.length - 2 && arcs[i + 1] < s) i++; const rate = (v[i + 1] - v[i]) / Math.max(1e-9, arcs[i + 1] - arcs[i]); return [v[i] + (s - arcs[i]) * rate, rate]; }
}
/** The skin of a stem that is drawn elsewhere (old-wood.js), round, as it was grown. */
export function roundSkin(stem) {
  const { points, radii } = stem, arcs = [0], N = [], across = []; for (let i = 1; i < points.length; i++) arcs.push(arcs[i - 1] + points[i].distanceTo(points[i - 1]));
  for (let i = 0; i < points.length; i++) { const w = new Vector3().subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize(), n = (N[i - 1] ?? new Vector3(1, 0, 0)).clone(); n.addScaledVector(w, -n.dot(w)); if (n.lengthSq() < 1e-6) n.set(0, 0, 1).addScaledVector(w, -w.z); N.push(n.normalize()); across.push(new Vector3().crossVectors(n, w)); }
  return new Skin({ points, arcs, N, B: across, rings: radii.map((r) => ({ arcs: null, radii: new Array(16).fill(r) })), bark: null, winds: stem.winds ?? null });
}

// ---- a limb at another's side ------------------------------------------------------------------

/** How small a triangle's bark is at its smallest, as a share of its true size: p its corners (m), t their places on the other's bark (m). 1: as it is; 0.5: drawn out to twice its length. */
export function shrunk(p0, p1, p2, t0, t1, t2) {
  A.subVectors(p1, p0); B.subVectors(p2, p0); const long = A.length() || 1e-9, x = B.dot(A) / long, y = Math.sqrt(Math.max(1e-14, B.lengthSq() - x * x)), a = (t1[0] - t0[0]) / long, c = (t1[1] - t0[1]) / long, b = (t2[0] - t0[0] - a * x) / y, d = (t2[1] - t0[1] - c * x) / y;
  return Math.abs(Math.hypot(a + d, c - b) - Math.hypot(a - d, c + b)) / 2;
}

/**
 * The rings of a limb where it leaves another's side. The first lies just inside that one's skin, along the line in which the two meet, the second where that one's bark ends on it, the last is level.
 * @param joint  jointOf(); `skin` the other's; `corners` how many each ring has; and the limb's own line(s, place), way(turn, s, out) straight out from it (turn: 0 to 1 round it), girth(s), s metres along
 * @returns each ring's corners { s, far: from its line, p, centre, n: its normal, u, v, z: the other's bark there, and how much of it, wind: of the first ring, which moves with the skin it stands in }
 */
export function seamOf({ joint, skin, corners, line, way, girth }) {
  const { r, up, toward, end } = joint, n = corners[0], sides = Array.from({ length: n }, (_, j) => j), out = new Vector3(), p = new Vector3(), at = {}, next = (j) => (j + 1) % n;
  skin.of(line(joint.mid, p), at); const a0 = at.a, s0 = at.s; let room = Infinity; for (let k = 0; k < 12; k++) for (const s of [joint.arc, s0]) room = Math.min(room, skin.radius(s, (k / 12) * TAU, at.i)); // (the other as it is drawn, with its flat sides)
  const more = Math.min(joint.more, (0.96 * room) / r - 1), wide = (turn) => { const q = way(turn, joint.mid, out).dot(up); return more * (0.62 + 0.38 * q * q); }, swell = (much, d) => { const x = 1 - clamp(d / (SIDE.over * r)); return r * much * x * x; };
  const put = (turn, s, much, p) => { const far = Math.max(0.2 * r, girth(s) + much); line(s, p).addScaledVector(way(turn, s, out), far); return far; }, off = (p) => { skin.of(p, at); return at.out - skin.radius(at.s, at.a, at.i); }, deep = (q, s, p) => { put(q.turn, s, r * q.wide, p); return off(p); };
  // where each side comes out: the last place along it that is still within
  const seat = sides.map((j) => {
    const q = { turn: j / n, wide: wide(j / n), p: new Vector3(), n: new Vector3(), w: new Vector3() }; for (let k = 0, o; k < 8 && (o = deep(q, 0, p)) > -0.03 * r; k++) q.wide = Math.max(-0.75, q.wide - o / r - 0.05); // (a limb that starts beside the other's middle is slimmer there on the side that would stand out of it)
    let lo = 0, hi = joint.mid; while (deep(q, hi, p) < 0 && hi < end) { lo = hi; hi += 0.35 * joint.mid; }
    let a = deep(q, lo, p), b = deep(q, hi, p); q.free = a >= 0; if (a < 0) for (let k = 0; k < 9 && hi - lo > 2e-4; k++) { const m = k % 3 === 2 ? (lo + hi) / 2 : clamp(lo + ((hi - lo) * -a) / Math.max(1e-9, b - a), lo + 0.04 * (hi - lo), hi - 0.04 * (hi - lo)), c = deep(q, m, p); if (c < 0) { lo = m; a = c; } else { hi = m; b = c; } }
    q.along = Math.min(lo, end - 0.35 * r); deep(q, q.along, q.p); q.s = at.s; q.R = Math.max(1e-4, at.out); q.a = a0 + Math.atan2(Math.sin(at.a - a0), Math.cos(at.a - a0)); // (round the other from the limb's middle, either way, and not back over the seam of its bark)
    q.w.subVectors(skin.points[at.i + 1], skin.points[at.i]).normalize(); q.n.copy(at.n).addScaledVector(q.w, -at.n.dot(q.w)).normalize();
    const k = clamp(at.t); q.middle = skin.points[at.i].clone().lerp(skin.points[at.i + 1], k); q.wind = skin.winds ? lerp(skin.winds[at.i], skin.winds[at.i + 1], k) : null; return q;
  });
  const t = new Vector3(), over = new Vector3(), into = new Vector3(), round = new Vector3();
  for (const j of sides) {
    const q = seat[j]; t.subVectors(seat[next(j)].p, seat[(j + n - 1) % n].p).normalize(); over.crossVectors(t, way(q.turn, q.along, out)).normalize(); if (over.dot(toward) < 0) over.negate(); // on the limb, away from the line
    into.crossVectors(t, q.n).normalize(); round.crossVectors(q.n, q.w); if (into.dot(round) * (a0 - q.a) * q.R + into.dot(q.w) * (s0 - q.s) < 0) into.negate();                      // on the other, into the disc
    into.multiplyScalar(toward.dot(over)).addScaledVector(t, toward.dot(t)); q.da = into.dot(round); q.ds = into.dot(q.w);                                                         // the limb's own way, unfolded about the line: metres round and along for each metre of it
  }
  for (const j of sides) { // how fast the disc's skin runs short there, and how far the bark can go
    const q = seat[j], a = seat[(j + n - 1) % n], b = seat[next(j)], x = (b.a - a.a) * q.R, y = b.s - a.s, area = x * q.ds - y * q.da; q.short = Math.abs(area) < 1e-9 ? 1 / r : -((b.da - a.da) * q.ds - (b.ds - a.ds) * q.da) / area;
    q.zone = q.free ? SIDE.zone[0] * r : Math.min(0.7 * (end - q.along), r * clamp(q.short > 0 ? SIDE.short / (q.short * r) : Infinity, SIDE.zone[1], SIDE.zone[2])); // (free: a limb that runs along beside the other is out of it on that side from its start)
  }
  const { bark } = skin, goes = (q, d) => (d > 0 && q.short > 0 ? (1 - Math.exp(-d * q.short)) / q.short : d), on = (q, d) => { const e = goes(q, d); return [(q.a - a0) * q.R + q.da * e, q.s + q.ds * e]; };
  const inside = (q) => Math.max(0, q.along - SIDE.inside * r) - q.along, spot = (q, d) => { const place = new Vector3(); put(q.turn, q.along + d, swell(q.wide, d), place); return { p: place, t: on(q, d) }; }, near = seat.map((q) => spot(q, inside(q)));
  if (bark) for (let turn = 0, again = true; again && turn < 14; turn++) { // taken back where it would be drawn out by more
    again = false; const least = SIDE.zone[0] * r, far = seat.map((q) => spot(q, q.zone));
    for (const j of sides) {
      const k = next(j), a = seat[j], b = seat[k], low = shrunk(near[j].p, far[j].p, near[k].p, near[j].t, far[j].t, near[k].t), high = shrunk(near[k].p, far[j].p, far[k].p, near[k].t, far[j].t, far[k].t);
      if (low < 1 / OUT && a.zone > least) { a.zone = Math.max(least, a.zone * 0.8); again = true; } if (high < 1 / OUT && (a.zone > least || b.zone > least)) { a.zone = Math.max(least, a.zone * 0.85); b.zone = Math.max(least, b.zone * 0.85); again = true; }
    }
  }
  const corner = (turn, s, q, d, much, last) => {
    const place = new Vector3(), centre = line(s, new Vector3()); let far = put(turn, s, swell(much, d), place); way(turn, s, out);
    if (d <= 0) { const least = Math.min(0.001, 0.02 * r); for (let k = 0, o = off(place); o > -least && k < 6; k++, o = off(place)) place.addScaledVector(at.n.normalize(), -o - 2 * least); far = place.distanceTo(centre); } // (never open, however stout it is)
    const x = clamp(d / (SIDE.over * r)), slope = d > 0 && x < 1 ? (-2 * much * (1 - x)) / SIDE.over : 0, normal = out.clone().addScaledVector(toward, -slope).normalize().lerp(q.n, 0.85 * Math.exp(-Math.max(0, d) / (0.5 * r))).normalize(); // (lit as the other beside it)
    if (!bark || last) return { s, far, p: place, centre: d > 0 ? centre : q.middle, wind: d > 0 ? null : q.wind, n: normal, u: 0, v: 0, z: 0 };
    const e = goes(q, d), [v, rate] = skin.bark_(q.s); return { s, far, p: place, centre: d > 0 ? centre : q.middle, wind: d > 0 ? null : q.wind, n: normal, u: ((q.a + (q.da * e) / q.R) / TAU) * bark.uScale, v: v + q.ds * e * rate, z: d >= q.zone * 0.999 ? 0 : 1 - d / q.zone };
  };
  const ring = (m, k) => Array.from({ length: m }, (_, j) => { const f = (j / m) * n, i = Math.floor(f + 1e-9), a = seat[i], b = seat[next(i)], x = f - i, along = lerp(a.along, b.along, x), s = lerp(along + lerp(a.zone, b.zone, x), end, k); return corner(j / m, s, x > 0.5 ? b : a, s - along, lerp(a.wide, b.wide, x), true); });
  return [seat.map((q) => corner(q.turn, q.along + inside(q), q, inside(q), q.wide)), seat.map((q) => corner(q.turn, q.along + q.zone, q, q.zone, q.wide)), ...[...joint.between, 1].map((k, i) => ring(corners[i + 2], k))];
}
