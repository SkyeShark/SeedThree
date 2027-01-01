// The years of a tree: one and the same tree at an earlier age (species.params.age, 0 a seedling .. 1 full-grown).
//
// A tree does not stretch as it grows. It adds a length at every tip each year and a ring round everything it has, so a limb stays for good where it left the trunk. A young tree is therefore the
// grown one, run backwards: every stem as far as it had come by then, as thick as its years allow, and nothing yet of what came later. The full-grown tree is the skeleton itself, untouched.
//
// What the grown tree no longer shows is added out of its own wood:
//   the tip      a stem that still grows ends in a leafy shoot, which moves on with it
//   side shoots  while it is young a stem bears them all along, closer than the few that became limbs; they are shaded out one after another
//   low limbs    a sapling is leafy from near the ground: boughs of its own crown, set on the bole and up the leader; the lowest fall first, as the crown climbs
// And its bearing: young limbs climb and sink under their weight with the years, and of the parts of a fork the leader stands nearly upright as long as it is ahead of the others.
//
// Every end shoot of a young tree is one of the grown tree's, set where it stands now (stem.shoot). What it wears there, leaves, flowers, fruit, it wears here: core/carried.js.
//
// Units are metres; `now`, `born`, `falls` are ages.

import { Quaternion, Vector3 } from 'three/webgpu';
import { Rng } from './rng.js';

export const YOUTH = {
  flowers: 0.3,          // from which age on it flowers and bears fruit, sparsely at first
  clears: 1,             // how late its bole clears (0.5: when it is half as high as others are then; less than that changes nothing: a low bough stays for a while)
  bare: 0.13,            // the share of its height that is bare stem as a sapling (a fir's is green to the ground)
  side: 1,               // how close the side shoots stand (2: twice as many)
  broad: 1,              // how broad it is as a sapling, against its kind's own crown
  climbs: 1,             // how much steeper its young limbs climb (0: they stand as in the grown tree)
  stout: 1,              // how thick a sapling is for its height
  leaf: 1,               // how large a sapling's leaves are (a princess tree's are twice the grown tree's)
};

const TAU = Math.PI * 2, UP = new Vector3(0, 1, 0), RAD = Math.PI / 180, GOLDEN = 137.5 * RAD;
/** What share of its shoots flowers and bears at an age: none before `flowers`, sparsely at first, and all from 0.93 on. */
export const bearsAt = (now, flowers) => smooth(0, 1, (now - flowers + 0.02) / Math.max(0.05, 0.95 - flowers));
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const median = (list) => Float64Array.from(list).sort()[list.length >> 1];

const TALL = 0.92;       // the age at which the trunk has its full length
const LAG = 0.006;       // how long a bud waits before it breaks
const TWIG = 0.055;      // how long an end shoot takes to its full size
const FADE = 0.06;       // how long a shaded limb takes to lose its shoots, before it falls
const BUD = 0.06;        // a seed's first stem above the ground

const TIP = 1e11, BESIDE = 2e11, SIDE = 1e12; // shoots the grown tree does not have are numbered from here on; its own stems keep their numbers (and a low limb's get a `base` of 1e5 and more)

// ---- when a stem is how long ---------------------------------------------------------------
//
// A clock knows how long its line of wood is at an age (`at`), and when it passed a place (`when`).

// The trunk: a seedling dawdles, a sapling shoots up, an old tree hardly rises any more (Gompertz' curve, as foresters use it).
const PACE = 5.2;
const trunkClock = (all, first, born) => {
  const slow = Math.log(Math.max(8, all / first)), pace = PACE / (TALL - born), curve = (t) => Math.exp(-slow * Math.exp(-pace * t)), from = curve(0), to = curve(TALL - born);
  return { all, born, at: (t) => (t < born ? 0 : first + (all - first) * Math.min(1, (curve(t - born) - from) / (to - from))), when: (a) => (a <= first ? born : born - Math.log(-Math.log(from + clamp((a - first) / (all - first)) * (to - from)) / slow) / pace) };
};
// A limb: fast at first.
const EAGER = 1.5, limbClock = (all, born, end) => ({ all, born, at: (t) => all * (1 - (1 - clamp((t - born) / (end - born))) ** EAGER), when: (a) => born + (end - born) * (1 - (1 - clamp(a / all)) ** (1 / EAGER)) });
// A limb that will not last: it keeps behind the leader (`up`), and falls farther behind the higher that climbs above its place. `less`: so much of its reach is its leafy tip's; `by`: how much longer it is made than the bough it is taken from.
const ROUND = 0.84, reachOf = (over, share, most) => { const far = share * Math.max(0, over) ** ROUND; return far / (1 + far / most); };
const lowClock = (up, place, share, most, all, less, by) => ({ all, born: up.when(place), at: (t) => Math.min(all, Math.max(0, reachOf(up.at(t) - place, share, most) - less) / by), when: (a) => (a * by + less >= most ? Infinity : up.when(place + ((a * by + less) / share / (1 - (a * by + less) / most)) ** (1 / ROUND))) });
const paceOf = (clock, t) => (clock.at(t + 0.01) - clock.at(t - 0.01)) / 0.02;

// ---- places on a stem ----------------------------------------------------------------------

const arcsOf = (points) => { const out = [0]; for (let i = 1; i < points.length; i++) out.push(out[i - 1] + points[i].distanceTo(points[i - 1])); return out; };
/** How far along a stem the point of it lies that is nearest to p. */
function placeOn(points, arcs, p) {
  const d = new Vector3(), q = new Vector3(); let best = Infinity, at = 0;
  for (let i = 0; i < points.length - 1; i++) {
    d.subVectors(points[i + 1], points[i]); const t = clamp(q.subVectors(p, points[i]).dot(d) / Math.max(1e-12, d.lengthSq())), far = q.copy(points[i]).addScaledVector(d, t).distanceToSquared(p);
    if (far < best) { best = far; at = arcs[i] + t * (arcs[i + 1] - arcs[i]); }
  }
  return at;
}
/** The section a place falls in, and how far through it: [i, t], between the points i and i + 1. */
const section = (arcs, a) => { let i = 0; while (i < arcs.length - 2 && arcs[i + 1] < a) i++; return [i, clamp((a - arcs[i]) / Math.max(1e-9, arcs[i + 1] - arcs[i]))]; };
const along = (list, arcs, a) => { const [i, t] = section(arcs, a); return lerp(list[i], list[i + 1], t); };
const pointAt = (points, arcs, a) => { const [i, t] = section(arcs, a); return points[i].clone().lerp(points[i + 1], t); };
const slopeOf = (d) => Math.acos(clamp(d.y, -1, 1)); // (radians from upright)

/** The turn that brings a shoot that points along `a` to point along `b`: about the upright as far as it goes, so that what looked up still does. `swing`: that first turn, where the caller wants it to stay the same. */
function turnTo(a, b, swing = Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z)) {
  const first = new Quaternion().setFromAxisAngle(UP, swing); return new Quaternion().setFromUnitVectors(a.clone().applyQuaternion(first), b).multiply(first);
}

// While the dial moves, only the age changes: the full-grown tree stays the same, and with it whatever is worked out or dealt on it alone. So the last one is kept, and what belongs to it hangs on its list of stems.
const kept = new WeakMap(); let latest = null;
/** The full-grown skeleton of a species with its dials set, grown by `grow`, or the last one if it is the same but for its age. */
export function sameGrown(species, seed, grow) {
  const key = JSON.stringify([seed, { ...species, params: { ...species.params, age: 0 } }], (name, value) => (name === 'controls' || name === 'advancedControls' ? undefined : value));
  if (latest?.key !== key) latest = { key, grown: grow() }; return latest.grown;
}
/** What `make` makes of a grown tree: once, for each `of` it depends on. */
export function onceOf(stems, of, make) {
  let own = kept.get(stems); if (!own || own.size > 24) kept.set(stems, (own = new Map())); if (!own.has(of)) own.set(of, make()); return own.get(of);
}

/** How large a picture of a whole leafy twig is (branch-cards.js, the sprays of a far level) where it stands for a young tree's shoot: between its stalk, which is short, and its leaves, which are not so small. */
export const spraySize = ({ shoot }) => (shoot ? Math.sqrt(shoot.k * shoot.leaf) : 1);

/** The tree of a species, its dials set, at the age they say: growUp for the skeleton it has grown from that seed. Null for a full-grown one, and for a species that ages in a way of its own (species.age). */
export const youngOf = (stems, species, seed) => growUp(stems, species.params, { seed: new Rng(`${species.name}:${seed}:youth`).next(), sink: species.plantSink ?? 0.2, leaf: species.foliage?.size, pictured: species.foliage?.pictures?.[0]?.cover != null });

/** What a grown tree tells of itself, whatever age is asked for. */
function study(stems) {
  const N = stems.length, last = stems[0].maxLevel;
  // who stands on whom, where, and which stem goes on in which
  const arcs = stems.map((s) => arcsOf(s.points)), lengths = Float64Array.from(arcs, (a) => a[a.length - 1]), long = (s) => lengths[s.id], kids = stems.map(() => []), sits = new Float64Array(N);
  for (const s of stems) if (s.parentId >= 0) { kids[s.parentId].push(s); sits[s.id] = placeOn(stems[s.parentId].points, arcs[s.parentId], s.points[0]); }
  const high = new Float64Array(N), all = new Float64Array(N), next = new Array(N).fill(null), crest = stems.reduce((m, s) => Math.max(m, s.points.at(-1).y), 0);
  for (let i = N - 1; i >= 0; i--) { // (a trunk goes on in the limb at its end that rises highest, a limb that parts in the higher of its parts)
    const s = stems[i], end = s.points.at(-1).y; let on = null; high[i] = end;
    for (const k of kids[i]) if (k.level < last) { high[i] = Math.max(high[i], high[k.id]); if ((k.level === s.level || s.level === 0) && sits[k.id] > (k.level === s.level || s.openTip ? 0.985 : 0.86) * long(s) && !(on && high[on.id] >= high[k.id])) on = k; }
    if (on && (on.level === s.level || s.openTip || high[on.id] > end + 0.06 * crest)) next[i] = on;
    all[i] = next[i] ? sits[next[i].id] + all[next[i].id] : long(s);
  }
  const roots = stems.filter((s) => s.parentId < 0).sort((a, b) => high[b.id] - high[a.id] || a.id - b.id);
  const apart = (s) => Math.hypot(s.points[0].x, s.points[0].z), ends = stems.filter((s) => s.level === last && s.points.length > 1), wayOf = (s) => s.points.at(-1).clone().sub(s.points[0]).normalize(), ways = new Array(N), way = (s) => (ways[s.id] ??= wayOf(s));
  if (!ends.length || last < 1) return null;
  const twig = median(ends.map(long)), thin = median(ends.map((s) => s.radii[0])), wide = Float64Array.from(ends, apart).sort()[Math.floor(ends.length * 0.9)] / crest;
  const gap = 1.1 * median(stems.filter((s) => s.level === last - 1 && kids[s.id].length > 2).map((s) => { let from = Infinity, to = 0; for (const k of kids[s.id]) { from = Math.min(from, sits[k.id]); to = Math.max(to, sits[k.id]); } return (to - from) / (kids[s.id].length - 1); }).concat(0.62 * twig)); // (how far apart shoots stand on its boughs)
  // shoots and boughs to set where it has none any more: the leafy ones of its outer crown, by how steeply they stand
  const outer = (list, share) => { const far = median(list.map(apart)) * share, some = list.filter((s) => apart(s) >= far); return (some.length > 4 ? some : list).map((s) => ({ s, slope: slopeOf(way(s)) })).sort((a, b) => a.slope - b.slope || a.s.id - b.s.id); };
  const shoots = outer(ends.filter((s) => long(s) > 0.7 * twig), 0.7), index = new Int32Array(N); ends.forEach((s, i) => { index[s.id] = i; });
  const boughs = last > 1 ? (() => { const list = stems.filter((s) => s.level === last - 1 && s.points.length > 2), many = (s) => kids[s.id].length, some = median(list.map(many)), far = list.map(long).sort((a, b) => a - b)[Math.floor(list.length * 0.6)]; return outer(list.filter((s) => many(s) >= Math.min(3, some) && long(s) >= far), 0.6); })() : [];
  return { arcs, long, kids, sits, next, all, crest, roots, ends, way, twig, thin, wide, gap, shoots, boughs, index };
}

/**
 * The tree at an earlier age.
 * @param {Array} stems    the grown skeleton (weber-penn.js generateSkeleton), parents before children
 * @param {object} params  species.params: `age`, and `youth`, what its species does otherwise than YOUTH
 * @param {object} of      { seed: a number of its own for what the grown tree does not tell; sink: how deep it stands in the ground; leaf: how long its leaves are; pictured: they are pictures of whole shoots }
 * @returns null for a full-grown tree; else { now: its age, stems, ends: the grown tree's end shoots, woods: Map(id -> { grown, own, place, turn }) of the grown tree's stems that are there, tall: how high its trunk is, girth: how thick against the grown one, bears: 0..1 the share of flowers and fruit }.
 *          Every stem keeps its number at every age. End shoots have `shoot`: { from: which of `ends`, turn, foot, k: their size, leaf: their leaves', keep: the share of them }.
 */
export function growUp(stems, params, { seed = 0, sink = 0.2, leaf = 0.3, pictured = false } = {}) {
  const now = Math.max(0, params.age ?? 1); if (!(now < 1) || !stems.length) return null;
  const y = { ...YOUTH, ...params.youth }, last = stems[0].maxLevel, root = (seed * 4294967296) >>> 0;
  /** A number of 0..1 that belongs to a thing, by its numbers. */
  const stir = (h, n) => { h = Math.imul(h ^ (n + 0x9e3779b9), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return h ^ (h >>> 16); }, lot = (a, b, c) => { let h = stir(stir(root, a), b); if (c !== undefined) h = stir(h, c); return (h >>> 0) / 4294967296; };

  // ---- the grown tree ----
  const seen = onceOf(stems, 'study', () => study(stems)); if (!seen) return null;
  const { arcs, long, kids, sits, next, all, crest, roots, ends, way, twig, thin, wide, gap, shoots, boughs, index } = seen, chief = roots[0];

  // ---- its measures ----
  const up = trunkClock(all[chief.id], Math.min(0.5 * all[chief.id], sink + BUD), 0), tall = Math.max(0.02, up.at(now) - sink);
  const spread = y.broad * lerp(0.42, 0.6, clamp((wide - 0.2) / 0.4));
  // a small tree has small shoots, fewer leaves on each, but these nearly as large as the grown tree's
  const reach = 0.1 + 0.23 * tall, grown = smooth(0.45, 0.85, now), size = lerp(clamp(reach / (1.55 * twig), 0.06, 1), 1, grown), leafy = lerp(clamp(reach / leaf, Math.min(0.9, size), size ** (pictured ? 0.65 : 0.35)), 1, grown) * lerp(y.leaf, 1, smooth(0.15, 0.6, now)), keep = clamp((size / leafy) ** 2 * 1.25);
  const close = clamp(gap, 0.07, Math.max(0.4, 0.4 * twig)); // (how far apart side shoots stand)
  const stemmed = Math.max(0.03 + 0.5 * y.bare, y.bare * tall), least = clamp(thin * size ** 0.6, 0.0011, Math.min(0.006, y.stout * (0.0016 + 0.001 * tall))), slim = y.stout / 175, breeze = lerp(0.1, 1, smooth(0, 1, clamp(tall / Math.min(9, 0.9 * crest)) ** 0.7)); // (how high its stem is bare; a tip's radius; a sapling's, for each metre above a place; how far wind of the same strength bends it)

  // ---- what is set where the grown tree has nothing any more ----
  /** One of a pool that stands about so steeply, by lot. */
  const pick = (pool, slope, by) => { const from = (x) => { let a = 0, b = pool.length; while (a < b) { const m = (a + b) >> 1; if (pool[m].slope < x) a = m + 1; else b = m; } return a; }; let a = from(slope - 0.2), b = from(slope + 0.2); if (b - a < 8) { a = Math.max(0, Math.min(a, pool.length - 8, Math.floor((a + b) / 2) - 4)); b = Math.min(pool.length, a + 8); } return pool[a + Math.floor(by * (b - a))].s; };

  const out = [], woods = new Map(), q = new Quaternion(), v = new Vector3();
  const frame = (turn, from, to, by = 1) => {
    const { x, y, z, w } = turn, a = by * (1 - 2 * (y * y + z * z)), b = 2 * by * (x * y - z * w), c = 2 * by * (x * z + y * w), d = 2 * by * (x * y + z * w), e = by * (1 - 2 * (x * x + z * z)), g = 2 * by * (y * z - x * w), h = 2 * by * (x * z - y * w), i = 2 * by * (y * z + x * w), j = by * (1 - 2 * (x * x + y * y));
    return { turn, from, to, by, place: (p) => { const u = p.x - from.x, v = p.y - from.y, t = p.z - from.z; return new Vector3(a * u + b * v + c * t + to.x, d * u + e * v + g * t + to.y, h * u + i * v + j * t + to.z); } };
  };
  /** Raised toward the upright by so many radians, about its foot. */
  const raised = (f, from, dir, by) => { const to = f.place(from), d = dir.clone().applyQuaternion(f.turn), axis = v.crossVectors(d, UP); if (by < 1e-5 || axis.lengthSq() < 1e-8) return frame(f.turn, from, to); return frame(q.clone().setFromAxisAngle(axis.normalize(), Math.min(by, slopeOf(d))).multiply(f.turn), from, to); };

  /** An end shoot of the grown tree, set at `foot`. on: { id, r, wind } what it stands on; full: how many of its leaves it has, against a small tree's other shoots. */
  function shoot(s, id, turn, foot, k, on, full = 1) {
    const r = s.radii[0], fat = Math.min(k ** 0.6, (0.9 * on.r) / r);
    out.push({ ...s, id, parentId: on.id, points: s.points.map(frame(turn, s.points[0], foot, k).place), radii: s.radii.map((x, i) => Math.max(0.0009 * (1 - (0.7 * i) / (s.radii.length - 1)), x * fat)), // (at the least it is a stalk that tapers to its bud)
      orients: s.orients.map((o) => turn.clone().multiply(o)),
      winds: s.winds.map((w) => on.wind + (w - s.winds[0]) * Math.min(1, (1 - on.wind) / Math.max(1e-9, s.winds.at(-1) - s.winds[0]))), length: long(s) * k, shoot: { from: index[s.id], turn, foot, k, leaf: (leafy * k) / size, keep: Math.min(1, keep * full) * clamp((1.25 * k) / size) } }); // (it opens leaf by leaf)
  }
  /** How far a bud has opened, 0..1: it breaks when the tip of its stem has passed, and is a full shoot when that is a shoot's length farther on, or some while later. `past`: how far that is, metres. */
  const opens = (born, past) => { const t = clamp(Math.max((now - born) / Math.max(0.02, Math.min(TWIG, 0.995 - born)), past / (1.3 * twig * size + 0.04))); return t * (2 - t); };

  /**
   * A stem and all it bears.
   * @param s      the grown stem
   * @param line   the clock of the line it belongs to, `off` metres of which lie below it
   * @param f      where it stands now (frame)
   * @param on     what it stands on: { id, r, wind }
   * @param o      { base: what is added to its number, first: the stem its line begins with, open: 0..1 how far that has opened, leads: it is the trunk or goes on where the trunk ended; of a low limb: passing, shades: 0..1 how much of it has been shaded out }
   */
  function grow(s, line, off, f, on, o) {
    const L = long(s), A = arcs[s.id], ahead = line.at(now) - off, has = Math.min(L, ahead), on1 = next[s.id], passed = on1 && ahead > sits[on1.id] + 0.03 && line.all > off + L * 0.5, id = o.base + s.id, passing = !!o.passing;
    const thick = (a) => {
      const full = along(s.radii, A, a), born = line.when(off + a), left = passed && a <= sits[on1.id] ? ahead - a : has - a, slender = least + (o.leads ? slim : slim * 1.15) * left * f.by;
      return Math.min(on.r, passing ? slender : lerp(Math.min(full, slender), full, clamp((now - born) / (1 - born)) ** 2));
    };
    const windAt = (a) => Math.min(1, on.wind + along(s.winds, A, (a / Math.max(has, 1e-6)) * L) - s.winds[0]);
    const goesOn = (k) => (o.leads ? raised(f, k.points[0], start(k), upright(k, f)) : frame(f.turn, k.points[0], f.place(k.points[0], 1), f.by)), own = { ...s, id, parentId: on.id, points: [], radii: [], orients: [], winds: [], length: has }, put = (p, a, turn) => { own.points.push(f.place(p)); own.radii.push(thick(a)); own.orients.push(f.turn.clone().multiply(turn)); own.winds.push(windAt(a)); };
    if (has > 0.02) {
      for (let i = 0; i < A.length; i++) {
        if (i === 0 || A[i] < has - 1e-4) { put(s.points[i], A[i], s.orients[i]); continue; }
        const [j, t] = section(A, has); put(s.points[j].clone().lerp(s.points[j + 1], t), has, s.orients[j].clone().slerp(s.orients[j + 1], t)); break;
      }
      if (s.foot) { const k = (o.stout ??= own.radii[0] / s.radii[0]), old = smooth(0, 1, now); if (old > 0.01) own.foot = { ...s.foot, height: s.foot.height * k ** 0.6, spread: s.foot.spread * old, run: (s.foot.run ?? 0) * old, ...(s.foot.girth && { girth: s.foot.girth * k }) }; else delete own.foot; } // (the leaders of a low fork stand on the bole's foot: as stout as that is by now)
      own.openTip = !!(s.openTip && passed) || has < L - 1e-4;
      out.push(own); if (!passing) woods.set(s.id, { grown: s, own, place: f.place, turn: f.turn });
    }
    const drawn = own.points.length > 1, upTo = A.slice(0, own.points.length - 1).concat(has), wood = (a) => along(own.radii, upTo, a), standing = (a) => (drawn ? { id, r: wood(a), wind: windAt(a) } : on), tip = drawn ? own.points.at(-1) : f.to; // (as thick as it is drawn there)

    // the leafy tip: it heads where the wood will follow it, round every bend and into the limb the trunk goes on in
    const f1 = on1 && goesOn(on1), spot = (a) => (on1 && a > sits[on1.id] ? f1.place(a - sits[on1.id] <= long(on1) ? pointAt(on1.points, arcs[on1.id], a - sits[on1.id]) : on1.points.at(-1).clone().addScaledVector(headOf(on1), a - sits[on1.id] - long(on1))) : f.place(a <= L ? pointAt(s.points, A, a) : s.points.at(-1).clone().addScaledVector(headOf(s), a - L)));
    const ahead1 = (a, step) => spot(a + step).sub(spot(a)).normalize();
    const left = passing ? 1 : clamp((line.all - off - ahead) / Math.max(0.08 * line.all, 1.6 * twig)), step = Math.max(0.06, 1.2 * twig * size) / f.by, tag = o.base + o.first.id;
    /** One of the shoots a leader's last length bears beside its tip: the j-th, at `a`, leaning out by so many radians. */
    const beside = (j, lean, a, foot, k, stand) => { const round = lot(tag, 2) * TAU + j * GOLDEN, d = new Vector3(Math.sin(lean) * Math.sin(round), Math.cos(lean), Math.sin(lean) * Math.cos(round)).applyQuaternion(q.setFromUnitVectors(UP, ahead1(a, step))), src = pick(shoots, slopeOf(d), lot(tag, 3, j)); shoot(src, BESIDE + tag * 4 + j, turnTo(way(src), d), foot, k, stand, 1.3); };
    if (!passed && ahead < line.all - off - 1e-6 || passing && !passed) {
      const d = ahead1(has, step);
      const whole = way(o.first), slope = o.leads ? 0.1 : clamp(slopeOf(whole) - 0.2, 0.3, 1.4), src = pick(shoots, slope, lot(tag, 1)), swing = o.leads ? lot(tag, 2) * TAU : Math.atan2(whole.x, whole.z) - Math.atan2(way(src).x, way(src).z) + (o.swing ?? 0), k = size * (o.open ?? 1) * left * (passing ? 1 - 0.6 * o.shades : 1);
      if (k > 0.05 * size) shoot(src, TIP + tag, turnTo(way(src), d, swing), tip, k, { ...standing(has), r: drawn ? own.radii.at(-1) / 0.9 : on.r }, o.leads ? 2 : 1.3); // (it goes on as thick as the wood ends)
      if (o.leads && 0.5 * k > 0.05 * size) { beside(0, 0.77, has, tip, 0.8 * k, standing(has)); beside(3, 0.35, has, tip, 0.5 * k, standing(has)); } // (a leader ends in a cluster of buds)
    }
    if (o.leads && drawn) for (let j = 1; j < 3; j++) { // (the last length of a leader is leafy all along)
      const a = ahead - j * 0.42 * twig * size, k = 0.85 * size * o.open * left * clamp((a + off - sink) / stemmed - 1); if (a < 0 || a >= (passed ? sits[on1.id] : has) || k < 0.05 * size) continue;
      beside(j, 0.77, a, f.place(pointAt(s.points, A, a)), k, standing(a));
    }

    // what the grown tree has on it
    for (const k of kids[s.id]) {
      const a = sits[k.id], born = line.when(off + a) + LAG; if (k === on1) { if (passed) grow(k, line, off + a, f1, standing(Math.min(a, has)), o); continue; }
      if (!drawn || ahead < a - 1e-6 || now <= born) continue;
      if (k.level === last) { // (of a shaded limb they go one by one)
        if (passing && lot(o.base + k.id, 3) < o.shades) continue; const size1 = size * opens(born, ahead - a); if (size1 > 0.05 * size) shoot(k, o.base + k.id, f.turn, f.place(k.points[0]), size1, standing(a));
      } else if (!passing) {
        const slow = (EAGER * all[k.id]) / Math.max(1e-6, 0.4 * paceOf(line, Math.max(born, 0.012))), most = k.level === 1 || s.level === 0 ? 1 : 0.24, end = Math.max(born + 0.03, Math.min(born + clamp(slow, 0.05, most), 0.95 + 0.03 * lot(k.id, 4) + (s.level > 0 ? 0.012 : 0)));
        const clock = limbClock(all[k.id], born, Math.min(end, 0.996)); if (clock.at(now) < 0.004) continue;
        grow(k, clock, 0, o.leads ? raised(f, k.points[0], start(k), climbing(k, f, (now - born) / (1 - born))) : frame(f.turn, k.points[0], f.place(k.points[0])), { ...standing(a), r: 0.94 * standing(a).r }, { base: 0, first: k, open: opens(born, ahead - a), stout: o.stout });
      }
    }
    if (drawn) sides(s, line, off, f, on1 && passed ? sits[on1.id] : has, standing, o); if (o.leads) lows(s, line, off, f, on1 && passed ? sits[on1.id] : has, standing, o);
  }

  // How young limbs bear themselves: which way a stem sets out, how much nearer to the upright it stands than in the grown tree. A limb sinks as it ages; the leader leans over to its side of a fork as the others catch up.
  const start = (s) => pointAt(s.points, arcs[s.id], 0.35 * long(s)).sub(s.points[0]).normalize(), headOf = (s) => s.points.at(-1).clone().sub(s.points.at(-2)).normalize();
  const climbing = (s, f, aged) => { const slope = slopeOf(start(s).applyQuaternion(f.turn)); return y.climbs * 0.62 * Math.max(0, slope - 0.62) * (1 - smooth(0, 1, aged)); };
  const upright = (s, f) => { const slope = slopeOf(start(s).applyQuaternion(f.turn)); return 0.8 * Math.max(0, slope - 0.1) * (1 - smooth(0.12, 0.8, now)); };

  /** The side shoots of young wood, between those of the grown tree, and as close; the smaller the shoots themselves are, the closer they stand, up to four times. The leader has them for its last few metres. (Where the grown tree's own shoots begin, only as long as they leave gaps.) */
  function sides(s, line, off, f, has, standing, o) {
    const every = close / y.side / 4, first = s.level === last - 1 ? Math.min(...kids[s.id].map((k) => sits[k.id]), long(s)) - 2 * every : long(s), dressed = 0.6 + 0.09 * crest;
    for (let j = 0, a = every * (0.35 + 0.4 * lot(s.id, 5)); a < has; a += every * (0.75 + 0.5 * lot(s.id, 6, j)), j++) {
      const born = line.when(off + a), room = (o.leads ? 0.5 : 0.25) / (0.02 + ((j * 0.618034 + lot(s.id, 18)) % 1)); if (size > room || (a > first && room >= 1) || (o.leads && a + off < sink + stemmed)) continue;
      const falls = o.passing ? 1 : o.leads ? Math.min(line.when(off + a + dressed * (0.5 + lot(s.id, 7, j))), 0.92 - 0.25 * lot(s.id, 8, j)) : Math.min(born + 0.1 + 0.16 * lot(s.id, 7, j), 0.92 - 0.35 * lot(s.id, 8, j)); if (now <= born || now >= falls || (o.passing && lot(o.base + s.id, 7, j) < o.shades)) continue;
      const [i, t] = section(arcs[s.id], a), round = lot(s.id, 9) * TAU + j * GOLDEN, d = new Vector3(Math.sin(round), 1, Math.cos(round)).applyQuaternion(s.orients[i].clone().slerp(s.orients[i + 1], t)); d.normalize(); d.y += 0.3; d.normalize();
      const src = pick(shoots, slopeOf(d), lot(s.id, 10, j)); shoot(src, SIDE + o.base * 1e5 + s.id * 8192 + j, f.turn.clone().multiply(turnTo(way(src), d)), f.place(pointAt(s.points, arcs[s.id], a)), 0.8 * size * opens(born, (has - a) * (o.leads ? 3 : 1)) * (0.4 + 0.6 * Math.min(clamp((falls - now) / 0.05), clamp((room - size) / (0.3 * room)))), standing(a));
    }
  }

  // The low limbs: on the bole up to where the grown tree has its first one, until the crown has climbed past them; above that only while the leader's own limbs are still short.
  const firsts = new Map(roots.map((r) => { let off = 0, s = r, low = Infinity; for (; s; off += next[s.id] ? sits[next[s.id].id] : 0, s = next[s.id]) for (const k of kids[s.id]) if (k !== next[s.id]) low = Math.min(low, off + sits[k.id]); return [r.id, low]; }));
  const lowest = median(stems.filter((s) => s.level > 0 && s.level < last && (stems[s.parentId].level === 0)).sort((a, b) => a.points[0].y - b.points[0].y).slice(0, 7).map((s) => slopeOf(start(s))).concat(1.2)); // (how level the grown tree's lowest limbs stand)
  function lows(s, line, off, f, has, standing, o) {
    const low = Math.max(firsts.get(o.root), sink + 0.3), over = line.at(now), tip = size * 1.5 * twig, ripe = line.all - Math.max(0.08 * line.all, 1.6 * twig), done = line.when(ripe); let place = sink + 0.09; // (near the top they go when the leader itself comes to its end)
    for (let k = 0; place < line.all * 0.985; k++) {
      const a = place - off, above = place - sink, every = Math.min(0.045 + 0.06 * above, 0.1 + 0.006 * crest) / y.side / (o.root === chief.id ? 1 : 0.7); place += every * (0.75 + 0.5 * lot(o.root, 11, k)); if (a < 0) continue; if (a >= has) break;
      const born = line.when(a + off + 0.1), own = lot(o.root, 12, k), lives = a + off < low ? line.when(sink + y.clears * lerp(0.1 * crest + 1.8, 0.93 * (line.all - sink), (a + off - sink) / (low - sink))) + 0.05 * (own - 0.5) : line.when(a + off + (0.15 + 0.25 * own) * crest), falls = Math.min(Math.max(lives, born + 0.1 + 0.1 * own), 0.92 - 0.26 * own, a + off > ripe ? done + 0.12 * own : 1, line.when(sink + (a + off - sink) / (y.bare * (0.8 + 0.4 * own)))); if (now <= born || now >= falls) continue;
      const aged = clamp((now - born) / 0.5), round = lot(o.root, 13) * TAU + k * GOLDEN + 0.5 * (lot(o.root, 14, k) - 0.5), slope = lerp(lerp(lowest, Math.min(lowest, 0.72), y.climbs), lerp(lowest, 0.9, 0.35), smooth(0, 1, aged)) + 0.2 * (lot(o.root, 15, k) - 0.5), d = new Vector3(Math.sin(round) * Math.sin(slope), Math.cos(slope), Math.cos(round) * Math.sin(slope));
      const src = pick(boughs.length ? boughs : shoots, 1, lot(o.root, 16, k)), foot = f.place(pointAt(s.points, arcs[s.id], a)), stand = standing(a), swing = Math.atan2(d.x, d.z) - Math.atan2(way(src).x, way(src).z), turn = turnTo(way(src), d, swing), share = 1.2 * spread * lerp(0.75, 1.15, lot(o.root, 17, k)), most = 0.5 * crest * (spread / 0.5), by = clamp(reachOf(line.at(falls) - a - off, share, most) / (0.95 * all[src.id]), 1, 1.8), base = 1e5 * (1 + k + 300 * roots.findIndex((r) => r.id === o.root)), shades = clamp((now - (falls - FADE)) / FADE);
      const open = opens(born, over - a - off - 0.1); if (!boughs.length) { shoot(src, base + src.id, turn, foot, size * open, stand); continue; }
      const clock = lowClock(line, a + off, share, most, all[src.id], 0.7 * tip * open, by);
      grow(src, clock, 0, frame(turn, src.points[0], foot, by), { ...stand, r: 0.5 * stand.r }, { base, first: src, passing: true, shades, swing, open });
    }
  }

  for (const [i, r] of roots.entries()) {
    const line = i ? trunkClock(all[r.id], Math.min(0.5 * all[r.id], sink + BUD), 0.02 + 0.26 * (i / roots.length)) : up; if (now < line.born) continue;
    grow(r, line, 0, raised(frame(new Quaternion(), r.points[0], r.points[0]), r.points[0], start(r), upright(r, { turn: new Quaternion() })), { id: -1, r: Infinity, wind: r.winds[0] }, { base: 0, first: r, leads: true, root: r.id, open: i ? smooth(0, 0.07, now - line.born) : 1 });
  }
  for (const s of out) s.winds = s.winds.map((w) => w * breeze);
  const mid = (s) => s.radii[Math.floor(s.radii.length * 0.3)], girth = woods.has(chief.id) ? mid(woods.get(chief.id).own) / mid(chief) : 0;
  return { now, stems: out, ends, woods, tall, girth, bears: bearsAt(now, y.flowers) };
}
