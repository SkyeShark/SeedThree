// The body of a ribbed columnar cactus (saguaro), drawn from the stems the L-system grows (dichotomous.js).
//
// planCactus() works out ONE plant: its axes (the column and each arm as one smooth line instead of a chain of segments),
// how thick each is along its length, how many ribs it has and how they waver, where an arm is necked in, where a hole
// has been pecked, what stands on the tips. Every rung draws its share of that plan, so nothing moves when they change
// over. What it draws:
//   buildCactusBody   the skin: a tube whose cross-section has round ribs and sharp folds between them, closed by a dome;
//   buildAreoleRows   the spines: along every rib crest a ribbon that lies over it and two that stand out from it, wearing
//                     the picture of a row of areoles (scripts/bake_saguaro_areoles.py), up over the crown to the tip;
//   plan.pieces       buds, flowers, fruit and holes for blooms.js buildBlooms.
//
// WIND. Everything carries the wind weight and the centre of the axis at its own height, so the bark's own function moves
// it all as one body.

import { Mesh, BufferGeometry, BufferAttribute, Vector3, Quaternion, Matrix4 } from 'three/webgpu';

const TAU = Math.PI * 2, STEP = 0.025;                     // an axis is tabled every 2.5 cm
const clamp01 = (t) => Math.min(1, Math.max(0, t)), smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/** Cross-section of a rib, 0 in the fold to 1 on the crest, for a place u across it (0 and 1: the folds). */
export const ribProfile = (u) => Math.sin(Math.PI * u) ** 0.62;

// Girth along an axis, from its foot (or neck) to where the dome of its tip begins, against what the L-system gives it: a
// column stands on a narrowed foot, is stoutest below its middle and slims towards the top; so does an arm.
const COLUMN = [[0, 0.8], [0.1, 0.93], [0.36, 1.07], [0.7, 0.97], [1, 0.74]], ARM = [[0, 0.9], [0.28, 1.06], [0.62, 1], [1, 0.72]];
const along = (keys, x) => { let i = 0; while (i < keys.length - 2 && x > keys[i + 1][0]) i++; const [a, u] = keys[i], [b, v] = keys[i + 1]; return mix(u, v, smooth((x - a) / (b - a))); };

/** What each rung draws. gap: metres between rings; bend: degrees it may turn between two; across: where the points stand
 *  across a rib; dome: rings that close a tip; rows: which ribbons (over the crest, how many standing out). */
export const CACTUS_RUNGS = [
  // (across from 0 to 1 itself: each side of a fold has a point of its own there, and the fold is a sharp crease; neck: rings close together where an arm swells)
  { gap: 0.2, bend: 7, across: [0, 0.1, 0.28, 0.5, 0.72, 0.9], dome: [0.35, 0.62, 0.82, 0.94, 1], over: true, out: 2, holes: true, foot: [0.07, 0.15, 0.25, 0.37, 0.52, 0.7] },
  { gap: 0.42, bend: 12, across: [0, 0.22, 0.5, 0.78], dome: [0.45, 0.8, 1], over: true, out: 1, holes: true, foot: [0.1, 0.25, 0.5] },
  { gap: 0.9, bend: 18, across: [0, 0.5], dome: [0.45, 0.8, 1], over: false, out: 1, holes: false, foot: [0.15, 0.5], flat: 0.55 }, // (two sides to a rib shade half of it: flatter, they look like the round ones)
  { gap: 1.4, bend: 26, across: null, sides: 10, dome: [0.7, 1], over: false, out: 0, holes: false },
];

const rungOf = (plan, n) => (typeof n === 'object' ? n : { ...CACTUS_RUNGS[n], ...plan.cfg.rungs?.[n] }); // (a species of slender columns may draw less)

/** What a phone draws of it, from rich to poor: [which rung, its rings so many times farther apart, what else is different]. Two sides to a rib go first, then the spines that stand out or those over the crests, and the ribs last. */
const TWO = { across: [0, 0.5], flat: 0.75 }, PHONE = [[1, 0.7, { out: 1 }], [1, 1, { out: 1 }], [1, 1.5, { out: 1 }], [1, 1, { ...TWO, out: 1 }], [1, 1.5, { ...TWO, out: 1 }], [1, 2.2, { ...TWO, out: 1 }], [1, 3, { ...TWO, out: 1 }], [1, 2.2, { ...TWO, out: 0 }], [1, 1.5, { ...TWO, over: false, out: 1 }], [1, 3, { ...TWO, over: false, out: 1 }], [3, 0.7, { out: 1 }], [3, 1, { out: 1 }], [3, 1], [3, 2]];
/** A phone's rung for so many triangles, skin and spines. `near`: a level on which a hole may be seen; its mouth is cut into the skin where that is fine enough (`holes`). */
export function phoneRung(plan, room, near = true) {
  const count = (rung) => { let n = 0; for (const axis of plan.axes) { const rows = rings(axis, rung).length - 1; n += 2 * rows * (rung.across ? axis.ribs * rung.across.length : rung.sides) + 2 * rows * axis.ribs * ((rung.over ? 2 : 0) + (rung.out ?? 0)) + (rung.out ? 6 : 0); } return n; };
  let rung; for (const [n, by, more] of PHONE) { const own = rungOf(plan, n); rung = { ...own, gap: own.gap * by, bend: own.bend * by ** 0.6, ...more, holes: near && n < 2 }; if (count(rung) <= room) break; } return rung;
}

// ---- one axis: a smooth line through the points of a chain of stems, with a frame that does not twist

class Axis {
  constructor(points, radii, winds, level) {
    const S = [0]; for (let i = 1; i < points.length; i++) S.push(S[i - 1] + points[i].distanceTo(points[i - 1]));
    const L = S[S.length - 1], tip = radii[radii.length - 1], slope = points.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(points.length - 1, i + 1); return points[b].clone().sub(points[a]).multiplyScalar(1 / Math.max(1e-6, S[b] - S[a])); });
    this.level = level; this.straight = L; this.cap = tip * 1.05; this.length = L + this.cap; this.table = [];
    let i = 0, n = null;
    const many = Math.ceil(this.length / STEP);
    for (let k = 0; k <= many; k++) {
      const s = Math.min(this.length, k * STEP), c = new Vector3(), t = new Vector3(); let r, w;
      if (s <= L) {
        while (i < S.length - 2 && S[i + 1] < s) i++;
        const h = Math.max(1e-6, S[i + 1] - S[i]), x = (s - S[i]) / h, x2 = x * x, x3 = x2 * x, a = points[i], b = points[i + 1], u = slope[i], v = slope[i + 1];
        c.copy(a).multiplyScalar(2 * x3 - 3 * x2 + 1).addScaledVector(u, (x3 - 2 * x2 + x) * h).addScaledVector(b, 3 * x2 - 2 * x3).addScaledVector(v, (x3 - x2) * h);
        t.copy(a).multiplyScalar((6 * x2 - 6 * x) / h).addScaledVector(u, 3 * x2 - 4 * x + 1).addScaledVector(b, (6 * x - 6 * x2) / h).addScaledVector(v, 3 * x2 - 2 * x).normalize();
        r = mix(radii[i], radii[i + 1], x); w = mix(winds[i], winds[i + 1], x);
      } else { const e = slope[slope.length - 1]; t.copy(e).normalize(); c.copy(points[points.length - 1]).addScaledVector(t, s - L); r = tip; w = winds[winds.length - 1]; }
      // carry the frame along: no more turn about the axis than the axis itself makes
      if (!n) { n = Math.abs(t.y) > 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0); }
      n = n.clone().addScaledVector(t, -n.dot(t)).normalize();
      this.table.push({ s, c, t, n, b: new Vector3().crossVectors(t, n), r, w });
    }
  }
  /** The table's row nearest below s and how far on: everything between is a straight line. */
  row(s) { const f = clamp01(s / this.length) * this.length / STEP, i = Math.min(this.table.length - 2, Math.floor(f)); return [this.table[i], this.table[i + 1], Math.min(1, (Math.min(s, this.length) - this.table[i].s) / Math.max(1e-6, this.table[i + 1].s - this.table[i].s))]; }
  centre(s, out = new Vector3()) { const [a, b, f] = this.row(s); return out.copy(a.c).lerp(b.c, f); }
  tangent(s, out = new Vector3()) { const [a, b, f] = this.row(s); return out.copy(a.t).lerp(b.t, f).normalize(); }
  grown(s) { const [a, b, f] = this.row(s); return mix(a.r, b.r, f); }
  wind(s) { const [a, b, f] = this.row(s); return mix(a.w, b.w, f); }
  /** Unit vector away from the axis at angle a. */
  away(s, a, out = new Vector3()) { const [p, q, f] = this.row(s), cos = Math.cos(a), sin = Math.sin(a); return out.set(0, 0, 0).addScaledVector(p.n, cos * (1 - f)).addScaledVector(q.n, cos * f).addScaledVector(p.b, sin * (1 - f)).addScaledVector(q.b, sin * f).normalize(); }
}

// The column and the arms, each a chain of stems of one level.
function chains(stems) {
  const heads = new Set(stems); for (const s of stems) for (const k of s.children) if (k.level === s.level) heads.delete(k);
  const out = [], of = new Map();
  for (const head of stems) {
    if (!heads.has(head)) continue;
    const points = [head.points[0]], radii = [head.radii[0]], winds = [head.winds[0]];
    for (let s = head; s; s = s.children.find((k) => k.level === s.level)) {
      for (let i = 1; i < s.points.length; i++) { points.push(s.points[i]); radii.push(s.radii[i]); winds.push(s.winds[i]); }
      of.set(s, out.length);
    }
    out.push({ points, radii, winds, level: head.level, head });
  }
  for (const c of out) { const from = stems.find((s) => s.children.includes(c.head) && s.level !== c.head.level); c.parent = from ? of.get(from) : -1; }
  return out;
}

/**
 * @param {object} cfg  species.cactusBody: ribs (on the column; an arm carries fewer, by its girth), ribDepth (half the
 *                      height from fold to crest, as a share of the radius), spineLength, blooms, bloomShare, holes; and
 *                      spineAge (0..1: spines of one age from foot to tip; [foot, tip]: from the one to the other), waists
 *                      [fewest, most] on a column, footHeight (how far up an old foot has lost its ribs, m), neck (how narrow
 *                      an arm begins, share of its girth), rungs (its own numbers over CACTUS_RUNGS)
 * @param {Rng} rng     decides everything the L-system leaves open; its own seed, so the plant's shape never depends on it
 */
export function planCactus(stems, cfg = {}, rng, pieces = null) {
  const axes = [], ribsOf = Math.max(6, Math.round(cfg.ribs || 20)), full = Math.max(...stems.map((s) => Math.max(...s.radii)));
  for (const c of chains(stems)) {
    const axis = new Axis(c.points, c.radii, c.winds, c.level); axes.push(axis); axis.parent = c.parent;
    const mean = axis.grown(axis.straight * 0.6), k = c.parent < 0 ? 1 : (mean / full) ** 0.75;
    axis.ribs = Math.max(8, Math.round(ribsOf * k)); axis.depth = Math.max(0, cfg.ribDepth ?? 0.12);
    // it swells and draws in with wet and dry years, and its ribs waver a little about the axis
    const phase = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)], waists = [];
    for (let n = c.parent < 0 ? rng.int(...(cfg.waists ?? [1, 3])) : rng.int(0, 1); n > 0; n--) waists.push([rng.range(0.25, 0.9) * axis.straight, rng.range(0.05, 0.1), rng.range(0.03, 0.065)]);
    axis.swell = (s) => { let f = 1 + 0.02 * Math.sin(s * 2.1 + phase[0]) + 0.014 * Math.sin(s * 6.3 + phase[1]); for (const [at, wide, deep] of waists) f -= deep * Math.exp(-(((s - at) / wide) ** 2)); return f; };
    // an old column stands on a lumpy woody foot that widens into the ground; the cork climbs higher on some ribs
    if (c.parent < 0) {
      const [f0, f1, f2, f3, f4, f5] = Array.from({ length: 6 }, () => rng.range(0, TAU));
      axis.crown = (s, a) => (s > 1 ? 0 : (1 - smooth((s - 0.3) / 0.7)) * (0.06 * Math.sin(3 * a + f0 + 5 * s) + 0.045 * Math.sin(5 * a + f1 - 8 * s) + 0.03 * Math.sin(8 * a + f2 + 13 * s)) + 0.36 * Math.exp(-((s / 0.17) ** 2)) * (0.55 + 0.45 * Math.sin(4 * a + f3 + Math.sin(2 * a + f1))));
      axis.corked = (a) => smooth((axis.age(0) - 0.3) / 0.6) * Math.max(0.2, 0.6 + 0.2 * Math.sin(2 * a + f4) + 0.17 * Math.sin(5 * a + f5) + 0.12 * Math.sin(9 * a + f0));
    }
    axis.waver = (s) => 0.05 * Math.sin(s * 0.9 + phase[2]) + 0.022 * Math.sin(s * 2.7 + phase[3]);
    axis.from = 0; axis.neck = null; axis.holes = [];
    /** Radius of the axis at s before the ribs, and how deep they are cut there (a share of it). */
    axis.radius = (s) => {
      const foot = axis.neck ?? 0; let r = axis.grown(s) * axis.swell(Math.min(s, axis.straight)) * along(axis.neck === null ? COLUMN : ARM, clamp01((s - foot) / (axis.straight - foot)));
      if (axis.neck !== null) r *= mix(cfg.neck ?? 0.5, 1, smooth((s - axis.neck + 0.03) / 0.42));
      if (s > axis.straight) r *= Math.max(0, 1 - ((s - axis.straight) / axis.cap) ** 2.1) ** (1 / 2.1);
      return r;
    };
    axis.cut = (s) => axis.depth * mix(1.25, 0.72, smooth((axis.length - s) / 5)) * (axis.neck === null ? mix(0.3, 1, smooth((s - 0.1 * (cfg.footHeight ?? 1.1)) / (cfg.footHeight ?? 1.1))) : mix(0.35, 1, smooth((s - axis.neck) / 0.4))); // (under the cork of an old foot, and in a neck, they fade)
    /** How old the skin is there: 0 at the growing tip, near 1 at the foot of a tall column. */
    axis.age = (s) => 1 - Math.exp(-Math.max(0, axis.length - s) / 2.8);
  }
  // An arm leaves the column through a narrow, woody neck and swells to its full girth over its first forearm's length.
  for (const arm of axes) {
    if (arm.parent < 0) continue;
    const trunk = axes[arm.parent]; let s = 0;
    const reach = (at) => { let best = Infinity, where = 0; const c = arm.centre(at); for (const row of trunk.table) { const d = row.c.distanceToSquared(c); if (d < best) { best = d; where = row.s; } } return { d: Math.sqrt(best), s: where }; };
    while (s < arm.straight * 0.8 && reach(s).d < trunk.radius(reach(s).s) * 0.94) s += STEP;
    const at = reach(s), c = arm.centre(s), out = c.clone().sub(trunk.centre(at.s)).normalize();
    arm.neck = s; arm.from = Math.max(0, s - 0.14);
    (trunk.joints ??= []).push({ at: trunk.centre(at.s).addScaledVector(out, trunk.radius(at.s)), wide: arm.grown(arm.straight * 0.5) * 0.55 });
  }
  const plan = { axes, pieces: new Map(), cfg };
  if (cfg.holes > 0) pecked(plan, rng, cfg.holes, pieces);
  if (pieces) crowned(plan, rng, cfg, pieces);
  return plan;
}

const angleOf = (axis, rib, s) => (rib + 0.5) / axis.ribs * TAU + axis.waver(s);

// Distance (metres, along the skin) from a place to the nearest hole.
function holeNear(axis, s, a) {
  let best = 9;
  for (const h of axis.holes) { let d = a - h.a; d -= TAU * Math.round(d / TAU); best = Math.min(best, Math.hypot(s - h.s, d * h.r)); }
  return best;
}
/** Distance from the axis to the skin at height s and angle a (u: the place across its rib). */
function skinAt(axis, s, a, u, cut = axis.cut(s), r = axis.radius(s)) {
  let d = cut * (2 * ribProfile(u) - 1);
  if (axis.holes.length) { const near = holeNear(axis, s, a); if (near < 0.2) d = mix(cut * 0.35, d, smooth((near - 0.05) / 0.13)); } // the skin has healed flat about a hole
  return r * (1 + d + (axis.crown ? axis.crown(s, a) : 0));
}

// Woodpeckers nest in the upper half of a thick column, clear of its arms.
function pecked(plan, rng, many, pieces) {
  const trunk = plan.axes[0], names = pieces ? ['hole_a', 'hole_b'].filter((n) => pieces[n]) : [];
  if (!names.length) return;
  for (let tries = 0; tries < 60 && trunk.holes.length < many; tries++) {
    const s = rng.range(0.42, 0.9) * trunk.straight, rib = rng.int(0, trunk.ribs - 1), a = angleOf(trunk, rib, s), r = trunk.radius(s), turn = rng.range(-0.25, 0.25), size = rng.range(0.86, 1.12), name = names[rng.int(0, names.length - 1)], rnd = rng.next();
    const at = trunk.centre(s).addScaledVector(trunk.away(s, a), r);
    if ((trunk.joints ?? []).some((j) => j.at.distanceTo(at) < 0.42) || trunk.holes.some((h) => Math.abs(h.s - s) < 0.4)) continue;
    if (plan.axes.some((o) => o !== trunk && o.table.some((row) => row.s > o.neck && row.c.distanceTo(at) < row.r + 0.3))) continue;
    trunk.holes.push({ s, a, rib, r, size });
    // the piece: +y out of the skin, +z up the column
    const Y = trunk.away(s, a), Z = trunk.tangent(s).addScaledVector(Y, -trunk.tangent(s).dot(Y)).normalize().applyAxisAngle(Y, turn), X = new Vector3().crossVectors(Y, Z), sc = new Vector3().setScalar(size);
    plan.pieces.set(`hole${trunk.holes.length}`, { name, matrix: new Matrix4().makeBasis(X, Y, Z).scale(sc).setPosition(at.addScaledVector(Y, r * trunk.cut(s) * 0.35)), wind: trunk.wind(s), centre: trunk.centre(s), rnd, hole: true });
  }
}

/** What the species' "Blooms" control offers; the share of each piece. */
export const CROWNS = { None: 'none', Buds: 'buds', Flowers: 'flowers', 'Flowers and fruit': 'fruit' };
const CROWN_MIX = {
  buds: [['bud_a', 0.55], ['bud_b', 0.45]],
  flowers: [['bud_a', 0.2], ['bud_b', 0.5], ['flower_a', 0.17], ['flower_b', 0.13]],
  fruit: [['bud_a', 0.12], ['bud_b', 0.3], ['flower_a', 0.12], ['flower_b', 0.09], ['fruit_a', 0.25], ['fruit_open', 0.12]],
};

// Buds, flowers and fruit stand on the youngest areoles, a wreath about each tip, more of them on its sunny side.
function crowned(plan, rng, cfg, pieces) {
  const offered = (CROWN_MIX[cfg.blooms ?? 'fruit'] ?? []).filter(([n]) => pieces[n]), sum = offered.reduce((a, [, w]) => a + w, 0), Y = new Vector3(0, 1, 0);
  for (const axis of plan.axes) {
    const wanted = rng.next(), many = Math.round(rng.range(0.65, 1.1) * (axis.parent < 0 ? 44 : 34)), sun = rng.range(0, TAU), taken = [];
    if (!offered.length || wanted > (cfg.bloomShare ?? 0.8)) continue;
    for (let i = 0; i < many * 8 && taken.length < many; i++) {
      const rib = rng.int(0, axis.ribs - 1), high = rng.next(), which = rng.next() * sum, spin = rng.range(0, TAU), size = rng.range(0.82, 1.15), lean = rng.range(-0.16, 0.16), side = rng.range(-0.16, 0.16), rnd = rng.next(), shy = rng.next();
      const s = axis.length - axis.cap * 0.42 - high ** 1.3 * 0.14, a = angleOf(axis, rib, s);
      if (shy > 0.6 + 0.4 * Math.cos(a - sun)) continue;
      const u = axis.away(s, a), foot = axis.centre(s).addScaledVector(u, axis.radius(s) * (1 + axis.cut(s)) - 0.004);
      let left = which, name = offered[offered.length - 1][0]; for (const [n, w] of offered) { if (left < w) { name = n; break; } left -= w; }
      const room = (name.startsWith('flower') ? 0.05 : name === 'fruit_open' ? 0.042 : 0.024) * size;
      if (taken.some((t) => t.foot.distanceTo(foot) < (t.room + room) * 0.74)) continue;
      taken.push({ foot, room });
      const up = axis.tangent(s), across = new Vector3().crossVectors(up, u), steep = 0.75 + 0.7 * clamp01((s - axis.straight) / axis.cap + 0.35), dir = u.clone().addScaledVector(up, steep + lean).addScaledVector(across, side).normalize();
      // a piece's stalk bends towards its own +z: that is towards the tip, a little to either side
      const Z = up.clone().addScaledVector(dir, -up.dot(dir)).normalize(), X = new Vector3().crossVectors(dir, Z), turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(X, dir, Z)).multiply(new Quaternion().setFromAxisAngle(Y, (spin / TAU - 0.5) * 1.1));
      plan.pieces.set(`${plan.axes.indexOf(axis)}:${taken.length}`, { name, matrix: new Matrix4().compose(foot, turn, new Vector3().setScalar(size)), wind: axis.wind(s), centre: axis.centre(s), rnd });
    }
  }
}

/** Heights of a rung's rings on an axis: closer where it bends, swells or carries a hole; rows and skin share them. */
function rings(axis, rung) {
  const out = [axis.from], t0 = axis.tangent(axis.from), t = new Vector3(), must = []; let r0 = axis.radius(axis.from);
  if (axis.crown && rung.foot) must.push(...rung.foot);
  if (axis.neck !== null && rung.neck) must.push(...[0.01, 0.06, 0.12, 0.2, 0.3, 0.42].map((d) => axis.neck + d));
  if (rung.holes) for (const h of axis.holes) for (const d of rung.gap < 0.3 ? [0.045 * h.size, 0.08, 0.115, 0.16] : [0.045 * h.size, 0.12]) must.push(h.s - d, h.s + d);
  must.sort((a, b) => a - b); let next = 0;
  for (let s = axis.from + STEP; s < axis.straight - rung.gap * 0.3; s += STEP) {
    while (next < must.length && must[next] <= s) { out.push(must[next]); axis.tangent(must[next], t0); r0 = axis.radius(must[next]); next++; }
    const r = axis.radius(s), last = out[out.length - 1]; axis.tangent(s, t);
    if (s - last < rung.gap * 0.18 || must.some((m) => Math.abs(m - s) < 0.03)) continue;
    if (s - last >= rung.gap || t.angleTo(t0) * 180 / Math.PI >= rung.bend || Math.abs(r - r0) > r0 * 0.09) { out.push(s); t0.copy(t); r0 = r; }
  }
  out.push(axis.straight); for (const d of rung.dome) out.push(axis.straight + axis.cap * d);
  return out;
}

const put = (mesh, material, arrays, index, name) => {
  const out = mesh ?? new Mesh(new BufferGeometry(), material), g = out.geometry;
  for (const [key, array, size] of arrays) g.setAttribute(key, new BufferAttribute(new Float32Array(array), size));
  g.setIndex(index); g.setDrawRange(0, index.length); g.computeBoundingSphere(); g.computeBoundingBox();
  if (!mesh) out.name = name;
  out.visible = index.length > 0; out.receiveShadow = true;
  return out;
};

/** How a fold darkens the skin of an exported body, u across the rib: as in cactus-material.js, but of the occlusion, which dims the
 *  light of the sky alone, only as much as is left where the sun shines too. */
export function foldShade(u) {
  const crest = Math.max(0, Math.sin(u * Math.PI));
  return mix(0.6, 1, smooth(crest / 0.6)) * mix(0.45, 1, smooth(crest / 0.65)) ** 0.3;
}

/**
 * The skin of a rung as one mesh. aSkin: the place about the axis counted in ribs, its age, how much of it is cork, and
 * whether the shader has to shade the ribs the mesh leaves out.
 */
export function buildCactusBody(plan, rungNumber, material, reuse = null) {
  const rung = rungOf(plan, rungNumber), pos = [], nrm = [], uvs = [], wind = [], centre = [], skin = [], tint = [], index = [], e = new Vector3(), side = new Vector3(), t = new Vector3(), c = new Vector3(), p = new Vector3(), n = new Vector3();
  for (const axis of plan.axes) {
    const heights = rings(axis, rung), across = rung.across, crease = across?.at(-1) === 1, columns = across ? axis.ribs * across.length : rung.sides, wraps = Math.max(1, Math.round(TAU * axis.grown(axis.straight * 0.5) * 1.3 / 0.6)) /* (measured over crest and fold) */, first = pos.length / 3;
    for (const s of heights) {
      const r = axis.radius(s), cut = axis.cut(s) * (rung.flat ?? 1), w = axis.wind(s), age = axis.age(s), turn = axis.waver(s); axis.centre(s, c); axis.tangent(s, t);
      for (let j = 0; j <= columns; j++) {
        const rib = across ? Math.floor(j / across.length) + across[j % across.length] : j / columns * axis.ribs, u = crease ? across[j % across.length] : rib - Math.floor(rib), a = rib / axis.ribs * TAU + turn;
        axis.away(s, a, e); side.crossVectors(t, e);
        const R = across ? skinAt(axis, s, a, u, cut, r) : r; p.copy(c).addScaledVector(e, R); pos.push(p.x, p.y, p.z);
        // the slope of the skin: about the axis and along it (measured either side; in a fold both sides cancel out)
        const da = 0.05 / axis.ribs * TAU, ds = 0.02, ahead = crease && u === 1 ? 0 : 1, behind = crease && u === 0 ? 0 : 1, slope = across && across.length > 2 && R > 0.01 ? (skinAt(axis, s, a + da * ahead, crease ? Math.min(1, u + 0.05) : (u + 0.05) % 1, cut, r) - skinAt(axis, s, a - da * behind, crease ? Math.max(0, u - 0.05) : (u + 0.95) % 1, cut, r)) / ((ahead + behind) * da * R) : 0;
        const low = Math.max(axis.from, s - ds), high = Math.min(axis.length, s + ds), rise = s >= axis.length - 1e-4 ? -1e3 : (axis.crown && across && s < 1 ? skinAt(axis, high, a, u) - skinAt(axis, low, a, u) : axis.radius(high) - axis.radius(low)) / (high - low);
        n.copy(e).addScaledVector(side, -slope).addScaledVector(t, -rise).normalize(); nrm.push(n.x, n.y, n.z);
        uvs.push(rib / axis.ribs * wraps, s / 0.6); wind.push(w); centre.push(c.x, c.y, c.z);
        // cork: the foot of an old column, the neck of an arm and the skin about it
        let cork = axis.parent < 0 ? smooth(1 - s / Math.max(0.05, 2 * axis.corked(a))) : 1 - smooth((s - axis.neck - 0.02) / 0.2);
        for (const j of axis.joints ?? []) cork = Math.max(cork, 0.85 * (1 - smooth((p.distanceTo(j.at) - j.wide * 0.8) / 0.1)));
        if (axis.holes.length) cork = Math.max(cork, 0.72 * (1 - smooth((holeNear(axis, s, a) - 0.06 - 0.018 * Math.sin(a * axis.ribs * 1.7 + s * 41)) / 0.075))); // (a hole has healed with cork)
        skin.push(rib, age, cork, across && across.length > 2 ? 0 : 1);
        // for hosts without the shader (an exported GLB): the shade in the folds, straw towards the tip, cork
        const shade = across && across.length > 2 ? foldShade(u) : 1, old = smooth(age / 0.45); tint.push(shade * mix(1, 0.62, cork), shade * mix(mix(0.97, 1, old), 0.5, cork), shade * mix(mix(0.6, 1, old), 0.42, cork));
      }
    }
    // the skin is open behind a hole's rim: where its mouth is (3.5 cm to either side) and no farther than the rim hides (6.5 cm)
    const beside = (j, h) => (Math.floor(j / across.length) + (across[j % across.length] || 0) - h.rib - 0.5) / axis.ribs * TAU * h.r / h.size;
    const open = (i, j) => rung.holes && axis.holes.some((h) => { if (heights[i] < h.s - 0.046 * h.size || heights[i + 1] > h.s + 0.046 * h.size) return false; const l = Math.abs(beside(j, h)), r = Math.abs(beside(j + 1, h)); return Math.min(l, r) < 0.04 && Math.max(l, r) < 0.066; });
    for (let i = 0; i + 1 < heights.length; i++) for (let j = 0; j < columns; j++) {
      if (crease && j % across.length === across.length - 1) continue; // (from one rib to the next there is only the fold)
      if (open(i, j)) continue;   // the mouth of a hole: its rim lies over the edge
      const a = first + i * (columns + 1) + j, b = a + 1, d = a + columns + 1, f = d + 1; index.push(a, b, d); if (i + 2 < heights.length) index.push(b, f, d);
    }
  }
  const mesh = put(reuse, material, [['position', pos, 3], ['normal', nrm, 3], ['uv', uvs, 2], ['aWind', wind, 1], ['aStemCenter', centre, 3], ['aSkin', skin, 4], ['color', tint, 3]], index, 'cactus_body');
  mesh.geometry.userData.exportAttributes = ['position', 'normal', 'uv', 'color']; mesh.castShadow = true;
  return mesh;
}

/**
 * The body of a rung for programs that cannot run its material (an exported .glb), in two layers of plain pictures:
 *   skin  what is not all cork, tinted by vertex (young and old, the shade in the folds); a rung whose mesh leaves the ribs
 *         out (aSkin.w) looks into a picture that has them, FAR_RIBS wide (cactus-export.js)
 *   cork  over the places it has reached, 3 mm thick, or null where there is none. Its picture carries 0.5 + height / 2 as
 *         alpha and its vertices how far it has come; cut at 0.5, it begins with its highest plates and ends in all of them,
 *         as makeCactusSkinMaterial draws it.
 */
export const FAR_RIBS = 8;
export function cactusLayers(geometry) {
  const { position, normal, uv, color, aSkin } = geometry.attributes, index = geometry.index.array, end = Math.min(index.length, geometry.drawRange.count);
  // the lowest plates that are cork yet, 0 to 1: at 0 all of it is, over 1 none
  const from = (i) => 0.5 - (aSkin.getZ(i) * 2.7 - 1.3 + 0.35 * Math.sin(position.getX(i) * 23 + position.getY(i) * 9) * Math.sin(position.getZ(i) * 21 - position.getY(i) * 7) * Math.min(1, aSkin.getZ(i) * 5)) / 0.9;
  const layer = (keep, write) => {
    const at = new Map(), out = [], made = [];
    for (let i = 0; i < end; i += 3) { const t = [index[i], index[i + 1], index[i + 2]]; if (keep(t.map(from))) for (const v of t) { if (!at.has(v)) { at.set(v, made.length); made.push(v); } out.push(at.get(v)); } }
    if (!out.length) return null;
    const g = new BufferGeometry(), pos = [], nrm = [], uvs = [], col = [];
    for (const v of made) write(v, pos, nrm, uvs, col);
    for (const [key, array, size] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uvs, 2], ['color', col, col.length / made.length]]) g.setAttribute(key, new BufferAttribute(new Float32Array(array), size));
    g.setIndex(out); return g;
  };
  const skin = layer((f) => f.some((v) => v > 0), (v, pos, nrm, uvs, col) => {
    pos.push(position.getX(v), position.getY(v), position.getZ(v)); nrm.push(normal.getX(v), normal.getY(v), normal.getZ(v)); uvs.push(aSkin.getW(v) ? aSkin.getX(v) / FAR_RIBS : uv.getX(v), uv.getY(v)); col.push(color.getX(v), color.getY(v), color.getZ(v));
  });
  const cork = layer((f) => f.some((v) => v < 1), (v, pos, nrm, uvs, col) => {
    const n = [normal.getX(v), normal.getY(v), normal.getZ(v)], shade = aSkin.getW(v) ? 0.9 : foldShade(aSkin.getX(v) - Math.floor(aSkin.getX(v)));
    pos.push(position.getX(v) + n[0] * 0.003, position.getY(v) + n[1] * 0.003, position.getZ(v) + n[2] * 0.003); nrm.push(...n); uvs.push(uv.getX(v) * 1.5, uv.getY(v) * 1.5); col.push(shade, shade, shade, 1 / (1 + Math.max(0, Math.min(1.2, from(v)))));
  });
  return { skin, cork };
}

/**
 * The spines of a rung as one mesh. The picture (four columns, 0.32 m of rib from bottom to top): seen from outside 12 cm
 * wide, young and old; in profile 8 cm high, young and old. uv points into the young column, the old one lies a quarter to
 * the right (the material blends the two by aRow.x, the age). The ribbons of a rib start at the same height of the picture,
 * so that a cushion's spines sprout from it in all three; they are no wider than the longest spines. aRow.y: no two rows of
 * one colour.
 */
export function buildAreoleRows(plan, rungNumber, rng, material, reuse = null) {
  const rung = rungOf(plan, rungNumber), long = plan.cfg.spineLength ?? 1, pos = [], nrm = [], uvs = [], wind = [], centre = [], row = [], index = [], e = new Vector3(), side = new Vector3(), t = new Vector3(), c = new Vector3(), p = new Vector3(), n = new Vector3(), d = new Vector3();
  const LEAN = 0.5, WIDE = 0.045 * long, EDGE = WIDE / long / 0.12 * 0.25, FAR = 0.68, HIGH = 0.08 * long * (FAR - 0.5) / 0.25, TALL = 0.32 * long;
  const vertex = (at, normal, u, v, w, age, own) => { pos.push(at.x, at.y, at.z); nrm.push(normal.x, normal.y, normal.z); uvs.push(u, v); wind.push(w); centre.push(c.x, c.y, c.z); row.push(age, own); return pos.length / 3 - 1; };
  const quad = (a, b, x, y) => index.push(a, b, x, b, y, x);
  if (rung.over || rung.out) for (const axis of plan.axes) {
    const heights = rings(axis, rung), start = axis.neck === null ? 0.12 : axis.neck + 0.1;
    for (let rib = 0; rib < axis.ribs; rib++) {
      const own = rng.next(), phase = rng.next(), flip = rng.next() < 0.5, bare = axis.corked ? axis.corked((rib + 0.5) / axis.ribs * TAU) * rng.range(0.85, 1.3) : 0;
      const ribbons = []; if (rung.over) ribbons.push(null); if (rung.out > 1) ribbons.push(-LEAN, LEAN); else if (rung.out) ribbons.push(0);
      for (const lean of ribbons) {
        let before = null;
        for (const s of heights) {
          // the old spines at the foot are worn away, and a hole and its scar carry none
          const a = angleOf(axis, rib, s), hidden = s < start || s < bare || (axis.holes.length && holeNear(axis, s, a) < 0.1) || s >= axis.length - 1e-4;
          if (hidden) { before = null; continue; }
          axis.centre(s, c); axis.tangent(s, t); axis.away(s, a, e); side.crossVectors(t, e);
          const R = skinAt(axis, s, a, 0.5, axis.cut(s) * (rung.flat ?? 1)), w = axis.wind(s), age = Array.isArray(plan.cfg.spineAge) ? mix(plan.cfg.spineAge[0], plan.cfg.spineAge[1], smooth(1 - (axis.length - s) / 0.8)) : plan.cfg.spineAge ?? axis.age(s), v = s / TALL + phase;
          // over the dome the crest runs inwards: there "out" turns towards the tip with the skin
          const rise = (axis.radius(Math.min(axis.length, s + 0.02)) - axis.radius(s - 0.02)) / 0.04; n.copy(e).addScaledVector(t, -Math.max(-3, Math.min(0, rise))).normalize();
          p.copy(c).addScaledVector(e, R);
          let now;
          if (lean === null) {
            const l = d.copy(p).addScaledVector(side, -WIDE).addScaledVector(n, -0.012 * long), a0 = vertex(l, l.clone().sub(p).normalize().multiplyScalar(0.7).add(n).normalize(), 0.125 + (flip ? EDGE : -EDGE), v, w, age, own);
            const m = vertex(d.copy(p).addScaledVector(n, 0.006), n, 0.125, v, w, age, own);
            const r = d.copy(p).addScaledVector(side, WIDE).addScaledVector(n, -0.012 * long), a1 = vertex(r, r.clone().sub(p).normalize().multiplyScalar(0.7).add(n).normalize(), 0.125 + (flip ? -EDGE : EDGE), v, w, age, own);
            now = [a0, m, a1];
          } else {
            d.copy(n).multiplyScalar(Math.cos(lean)).addScaledVector(side, Math.sin(lean));
            const foot = vertex(p.clone().addScaledVector(n, -0.001), n, 0.5, v, w, age, own); now = [foot, vertex(p.clone().addScaledVector(d, HIGH), n, FAR, v, w, age, own)];
          }
          if (before) for (let i = 0; i + 1 < now.length; i++) quad(before[i], before[i + 1], now[i], now[i + 1]);
          before = now;
        }
      }
    }
    // the tuft at the very tip, where all rows meet
    if (rung.out) {
      const s = axis.length, own = rng.next(), turn = rng.range(0, Math.PI), starts = [rng.next(), rng.next(), rng.next(), rng.next(), rng.next()]; axis.centre(s, c); axis.tangent(s, t); const w = axis.wind(s), many = rung.out > 1 ? 5 : 3;
      for (let k = 0; k < many; k++) {
        axis.away(s, turn + k / many * Math.PI, e); const v0 = starts[k], half = 0.055, q = [-1, 1].map((x) => { p.copy(c).addScaledVector(e, x * half).addScaledVector(t, -0.012); const v = v0 + (x + 1) * half / TALL; return [vertex(p, t, 0.5, v, w, 0, own), vertex(d.copy(p).addScaledVector(t, HIGH), t, FAR, v, w, 0, own)]; });
        quad(q[0][0], q[0][1], q[1][0], q[1][1]);
      }
    }
  }
  if (!index.length) { if (reuse) reuse.visible = false; return reuse; }
  const mesh = put(reuse, material, [['position', pos, 3], ['normal', nrm, 3], ['uv', uvs, 2], ['aWind', wind, 1], ['aStemCenter', centre, 3], ['aRow', row, 2]], index, 'cactus_spines');
  mesh.geometry.userData.exportAttributes = ['position', 'normal', 'uv']; mesh.castShadow = false; mesh.userData.snowSoft = true;
  return mesh;
}

/**
 * Points on the skin where snow would rest, for a host's snow (snow.js): the dome of every tip as far as it is not too steep,
 * and the upper side of an arm where it runs level. They lie on the crests of the ribs, which carry it.
 */
export function cactusSnowSeats(plan) {
  const out = [], e = new Vector3(), c = new Vector3(), t = new Vector3();
  const seat = (axis, s, a) => { const R = axis.radius(s) * (1 + axis.cut(s)); axis.centre(s, c); axis.away(s, a, e); out.push(c.x + e.x * R, c.y + e.y * R, c.z + e.z * R); };
  for (const axis of plan.axes) {
    for (let k = 0; k <= 14; k++) {                        // rings a few centimetres apart down to where the dome falls away by 60 degrees
      const s = axis.length - axis.cap * 0.62 * (k / 14) ** 1.6, many = Math.max(1, Math.round(TAU * axis.radius(s) / 0.03));
      for (let i = 0; i < many; i++) seat(axis, s, (i + (k * 0.618) % 1) / many * TAU);
    }
    if (axis.neck === null) continue;
    for (let s = axis.neck + 0.12; s < axis.straight; s += 0.03) {
      if (Math.abs(axis.tangent(s, t).y) > 0.3) continue;
      for (let k = 0; k < 48; k++) if (axis.away(s, k / 48 * TAU, e).y > 0.8) seat(axis, s, k / 48 * TAU);
    }
  }
  return new Float32Array(out);
}
