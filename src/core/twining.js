// Stems that wind: a vine without pads and rootlets (Oriental bittersweet, Japanese honeysuckle) goes round whatever it finds, always the same way round, leans
// out searching where there is nothing, and winds round its own kind until several make a rope. (Those that stick to a surface: climber.js, which hands over to here.)
//
// What bears a stem is a `Pole`: a trunk, a limb, a post, a rail, a wire, or an older stem. Every stem is planned whole, as it will be once it has grown as far as it
// ever does, in legs: it WINDS round a pole, its middle its own radius off the skin; where others lie there already it goes over them, as straight as a taut stem does;
// it goes ACROSS to the next pole; and it ends FREE, a shoot that bows under its own weight and that of its leaves, as the beam that it is (`bow`). What there is to climb,
// and which ways the stems take over it: twining-ways.js.
//
// ONE VINE GROWS. `age` says how far it has come. Each stem begins when its turn comes, lengthens at its tip and thickens behind it; what stands stays where it is. Each
// draws from a random stream of its own, by its name (Rng.own), so that one more or less shifts no other. Leaves stand at fixed places along the stems, by name as well.
//
// What comes out are stems as from dichotomous.js, so that wood, leaves, fruit, levels, wind, far pictures and files work as for every shrub.
// Units are metres; angles are radians. `hand` 1 is a right-handed screw: on the side that faces one it rises to the right.

import { Vector3 } from 'three/webgpu';
import { makeStem } from './dichotomous.js';
import { WAYS } from './twining-ways.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, UP = new Vector3(0, 1, 0), DENSE = 950, G = 9.81; // (green wood, kg a cubic metre)
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** So many numbers of a stem's own at once: whatever is made of them, the next one's stay the same. */
export const lots = (rng, n) => Array.from({ length: n }, () => rng.next());

export const WINDS = {
  on: 'tree',              // what it climbs: a young 'tree', a fence of 'rails' or of 'wires', a 'thicket' of its own stems, the 'ground'
  hand: 1,                 // which way round
  age: 0.75,               // how far it has come: 0 the first shoots at the foot, 1 everything under it
  height: 3.8, radius: 0.036, bent: 1, // the young tree: how high, its radius at knee height, how crooked (x)
  width: 4.6,              // how long the fence is; how wide the thicket or the patch
  host: true,              // tree and fence belong to the plant (false: it climbs one of one's own, set at its place)
  starts: 5,               // stems that come out of the ground
  thick: 0.013, thin: 0.0011, // the oldest stem's radius at its foot once all has grown; every stem's at its tip
  turns: 1,                // how close the turns lie (x)
  lower: 0,                // on a fence: the share of those that come up between the posts and go along one of the lower rails
  cuts: 0.001, proud: 0, stout: 0.0022, pieces: [0.075, 0.115, 1], // how finely all this is drawn: how deep a straight piece may cut into what it goes round (m), and by what share of that it stands off at its two ends instead (0.5 for thin stems, that would be out of sight
                           // between them); thicker than that radius a stem has four sides; how long the straight pieces of a shoot in the open are, and of a side shoot (m), and how many that has at least
  wary: false,             // true: shoots are kept out of tree and fence in the quarters of their pieces too, side shoots set out from the skin that bears them and never through it, and where all stems are thin a wound one is drawn finer
  rope: 0.55,              // how readily they wind round one another (0..1)
  bite: 0.6, swell: 0.46, // how deep a stem of many years has sunk into the bark (share of its radius), and how far the trunk has swollen above it (share of the trunk's)
  whips: 1, whip: 1.05,    // long shoots into the open: how many (x), and how long (m)
  dense: 1,                // how close to one another they may stand (x)
  piles: 0,                // over the ground: how much of their height those keep that lie there already when a later stem comes down on them (0: every one comes down to the ground itself)
  twiners: 1,              // thin shoots in close turns between the old stems (x)
  sprays: { every: 0.11, long: 0.24, vary: 0.45, thick: 0.0014 }, // short leafy side shoots: one for so many metres of stem, how long, how unlike, their radius at the foot
  bare: 0.1,               // the lowest share of the height without leaves
  stiff: 3.4e9,            // how stiff its wood is (Young's modulus, Pa)
  leaf: { every: 0.048, close: 0.8, pairs: false, weight: 0.0009, stalk: 0.003, long: 0.09, lasts: 0.42, keep: 1, inner: 0, kinds: 1, light: 0, ends: false }, // a leaf (or a pair) for so many metres, on short side shoots so much closer (x); its weight (kg); the stub that carries it (its stalk is in the picture), and
                           // how long it is with that (m); for how long wood bears leaves (in shares of `age`); how many of them there are at this time of the year (0..1); inner: how much rather those fall that are farther behind the end of their shoot (0: one as soon as the other .. 1); 2: the first half of the pictures is for short side shoots, the second for long ones; light: how far they turn their faces outward, away from what they climb (0: all look up); ends: a shoot ends with its last leaves
  skins: null, skinned: [0.0046, 0.09], // the columns of its bark's picture (wears), and what wears them: old bark above that radius, green skin on what has grown within that share of `age`
};

// ---- what bears a stem ---------------------------------------------------------------------------------------------------------------------------------------------

/** Something round that a stem can go round. A place on it: `s` metres from its foot, and an angle round it, against the clock as seen from its far end. */
export class Pole {
  constructor(name, points, radii, more = {}) {
    const n = points.length; Object.assign(this, { name, points, radii, winds: radii.map(() => 0), on: [], knots: [], soft: false }, more);
    this.s = [0]; for (let i = 1; i < n; i++) this.s.push(this.s[i - 1] + points[i].distanceTo(points[i - 1])); this.long = this.s[n - 1];
    this.t = points.map((_, i) => points[Math.min(n - 1, i + 1)].clone().sub(points[Math.max(0, i - 1)]).normalize()); // (its way, and a side of it that turns no more than the pole itself does)
    let side = Math.abs(this.t[0].y) < 0.9 ? UP : new Vector3(1, 0, 0); this.n = this.t.map((t) => (side = side.clone().addScaledVector(t, -side.dot(t)).normalize()));
  }

  seek(s) { let a = 0, b = this.s.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (this.s[m] <= s) a = m; else b = m - 1; } return [a, clamp((s - this.s[a]) / Math.max(1e-9, this.s[a + 1] - this.s[a]))]; }

  thick(s) { const [i, f] = this.seek(s); return lerp(this.radii[i], this.radii[i + 1], f); }

  /** Its middle at s, the way it runs there, two sides of it, and how far it sways. */
  at(s) { const [i, f] = this.seek(s), t = this.t[i].clone().lerp(this.t[i + 1], f).normalize(), n = this.n[i].clone().lerp(this.n[i + 1], f); n.addScaledVector(t, -n.dot(t)).normalize(); return { p: this.points[i].clone().lerp(this.points[i + 1], f), t, n, b: new Vector3().crossVectors(t, n), w: lerp(this.winds[i], this.winds[i + 1], f) }; }

  /** The angle at which a direction stands off it at s. */
  angle(way, s) { const { n, b } = this.at(s); return Math.atan2(way.dot(b), way.dot(n)); }
}

/** The way out from a pole's middle, at an angle. */
const outward = (q, a) => q.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(q.b, Math.sin(a));

/**
 * How steep a stem of radius r goes round a pole of radius R (its angle above the round itself). A shoot on a trunk ten times its thickness lies in close turns; the thicker
 * it is against what it winds round, the longer they get, and two of a kind in a rope run almost along it (measured on photographs: 45 to 50 degrees for stems of
 * 2 cm on a trunk of 12, 45 on a post of 4 cm for one of 1.5, 22 to 30 for a shoot of 3 mm on the same post, 66 for two of a kind).
 */
export const steepness = (R, r, turns = 1) => clamp(74 - 13 * Math.log(1 + R / r) - 14 * (turns - 1), 20, 76) * RAD;
/** Metres along a pole for one round of it. */
export const pitch = (R, r, turns = 1) => TAU * (R + r) * Math.tan(steepness(R, r, turns));

/** How far round it the old stems of a pole have gone from its foot to s: they keep the same turns, side by side, and share the round. */
export function rounds(pole, r, turns, wave = 0.18, phase = 0) {
  const n = 200, step = pole.long / n, sum = [0]; for (let i = 0; i < n; i++) { const s = (i + 0.5) * step; sum.push(sum[i] + (TAU * step) / (pitch(pole.thick(s), r, turns) * (1 + wave * Math.sin(s * 2.1 + phase) + 0.5 * wave * Math.sin(s * 5.3 + 2 * phase)))); }
  return (s) => { const x = clamp(s / pole.long) * n, i = Math.min(n - 1, Math.floor(x)); return lerp(sum[i], sum[i + 1], x - i); };
}

const _d = new Vector3(), _q = new Vector3(), _m = new Vector3();
/** Wood on a grid, to keep a stem out of whatever else stands there. */
class Wood {
  constructor(cell = 0.09) { this.cell = cell; this.cells = new Map(); this.runs = []; }

  add(owner, points, radii) {
    const c = this.cell; for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], far = Math.max(radii[i - 1], radii[i]) + 0.02, id = this.runs.push({ owner, a, ab: b.clone().sub(a), ra: radii[i - 1], rb: radii[i] }) - 1, lo = (k) => Math.floor((Math.min(a[k], b[k]) - far) / c), hi = (k) => Math.floor((Math.max(a[k], b[k]) + far) / c);
      for (let x = lo('x'); x <= hi('x'); x++) for (let y = lo('y'); y <= hi('y'); y++) for (let z = lo('z'); z <= hi('z'); z++) { const k = ((x + 512) * 1024 + y + 512) * 1024 + z + 512, list = this.cells.get(k); if (list) list.push(id); else this.cells.set(k, [id]); }
    }
  }

  /** The way out for a stem of radius r whose middle is at p, from what it is deepest in; null where it is clear. `skip`: whose wood does not count. */
  out(p, r, skip) {
    const c = this.cell, list = this.cells.get(((Math.floor(p.x / c) + 512) * 1024 + Math.floor(p.y / c) + 512) * 1024 + Math.floor(p.z / c) + 512); if (!list) return null; let most = 1e-5, way = null;
    for (const id of list) { const q = this.runs[id]; if (skip(q.owner)) continue; _d.subVectors(p, q.a); const t = clamp(_d.dot(q.ab) / Math.max(1e-12, q.ab.lengthSq())), far = _d.addScaledVector(q.ab, -t).length(), deep = lerp(q.ra, q.rb, t) + r - far; if (deep > most) { most = deep; way = far > 1e-6 ? _d.clone().multiplyScalar(deep / far) : new Vector3(0, deep, 0); } }
    return way;
  }
}

/** How high the stems lie that lie on the ground already, as the next one finds them: `share` of it, since it presses them down. */
export class Pile {
  constructor(share, cell = 0.12) { Object.assign(this, { share, cell, tops: new Map() }); }

  lay(points) { for (let i = 1; i < points.length; i++) for (const t of [0.5, 1]) { const p = _m.copy(points[i - 1]).lerp(points[i], t), k = `${Math.floor(p.x / this.cell)},${Math.floor(p.z / this.cell)}`; if (p.y > (this.tops.get(k) ?? 0)) this.tops.set(k, p.y); } }

  at(x, z) { const c = this.cell, i = Math.floor(x / c), j = Math.floor(z / c); let sum = 0, all = 0; for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const w = Math.max(0, 1 - Math.hypot((a + 0.5) * c - x, (b + 0.5) * c - z) / (1.5 * c)); sum += w * (this.tops.get(`${a},${b}`) ?? 0); all += w; } return (this.share * sum) / Math.max(1e-9, all); }
}

// ---- how a shoot bows ----------------------------------------------------------------------------------------------------------------------------------------------

/**
 * The shape of a shoot that is held at its foot and bows under its load: the angle above the level of each of its pieces, all `step` long, when its foot sets out at `rise`.
 * stiff[i]: E x I at the foot of piece i (N m2); load[i]: what hangs at the far end of piece i (N); curl[i]: how it bends of its own accord there (1/m, upward). In balance the moment
 * at every joint is that of all the load beyond it (a beam under large bending). Solved by Newton's method, the load laid on little by little so that it finds the way it bows in life.
 */
export function bow(rise, step, stiff, load, curl) {
  const n = stiff.length, th = new Float64Array(n).fill(rise), V = new Float64Array(n), up = new Float64Array(n), to = new Float64Array(n); let sum = 0; for (let i = n - 1; i >= 0; i--) V[i] = sum += load[i];
  const joint = (i) => stiff[i] / (i ? step : step / 2), hard = (V[0] * (n * step) ** 2) / Math.min(...stiff);
  for (let part = Math.min(1, 0.6 / Math.max(1e-9, hard)); ; part = Math.min(1, part * 2.2)) {
    for (let turn = 0; turn < 5; turn++) { // (each time: down the three-banded system, and back up)
      let most = 0;
      for (let i = 0; i < n; i++) {
        const k0 = joint(i), k1 = i < n - 1 ? joint(i + 1) : 0, w = part * V[i] * step, g = k0 * (th[i] - (i ? th[i - 1] : rise) - curl[i] * (i ? step : step / 2)) - (k1 ? k1 * (th[i + 1] - th[i] - curl[i + 1] * step) : 0) + w * Math.cos(th[i]);
        const m = Math.max(0.15 * (k0 + k1), k0 + k1 - w * Math.sin(th[i])) + (i ? k0 * up[i - 1] : 0); up[i] = -k1 / m; to[i] = (-g + (i ? k0 * to[i - 1] : 0)) / m;
      }
      for (let i = n - 2; i >= 0; i--) to[i] -= up[i] * to[i + 1];
      for (let i = 0; i < n; i++) { const d = clamp(to[i], -0.4, 0.4); th[i] += d; most = Math.max(most, Math.abs(d)); }
      if (most < 2e-3) break;
    }
    if (part >= 1) return th;
  }
}

// ---- a stem, planned whole ------------------------------------------------------------------------------------------------------------------------------------------

/**
 * What one stem will be: its legs one after the other, when it begins and how fast it grows. `u` is a place on it: metres from its foot. `foot`: where it begins, { p, t: the way it sets out, out, w },
 * or `parent` and `from`: the older stem it leaves, and where.
 */
export class Strand {
  constructor(key, c, rng, more) { Object.assign(this, { key, c, rng, legs: [], long: 0, born: 0, pace: 0.5, thick: 0.003, end: 0.0016, foot: null, parent: null, from: 0, level: 2 }, more); }

  /** How far it has come at an age, and at which age its tip was at u: quick at first, slower toward its end. */
  reach(age) { return this.long * (1 - (1 - clamp((age - this.born) / this.pace)) ** 1.5); }

  when(u) { return this.born + this.pace * (1 - (1 - clamp(u / Math.max(1e-6, this.long))) ** (1 / 1.5)); }

  /** Its radius at u once all has grown; and at an age: that of a tip where the tip has just been, and thicker with every year since. */
  full(u) { return lerp(this.thick, this.end, clamp(u / Math.max(1e-6, this.long)) ** 0.8); }

  radius(u, age) { return lerp(this.c.thin, this.full(u), clamp((age - this.when(u)) / 0.62) ** 0.62); }

  /** Round a pole from s0 to s1, beginning at the angle a0. `turn`(s): how far round the stems of this pole have gone at s (else by its own thickness); `sway`(s): how far it strays from that. */
  wind(...how) { return this.add(this.around(...how)); }

  around(pole, s0, s1, a0, { r = lerp(this.thick, this.end, 0.4), turn = null, sway = null } = {}) {
    const c = this.c, way = Math.sign(s1 - s0) || 1, at = [{ s: s0, a: a0, u: 0 }], first = sway?.(s0) ?? 0; let s = s0, own = 0, u = 0;
    for (let i = 0; i < 1200 && (s1 - s) * way > 1e-4; i++) { // (a step so short that the straight piece between two places cuts hardly deeper into the pole than a tenth of the stem's own radius, or a millimetre)
      const R = pole.thick(s) + r, w = Math.max(TAU / pitch(pole.thick(s), r, c.turns), c.proud && turn ? Math.abs(turn(s + 0.02 * way) - turn(s)) / 0.02 : 0), most = clamp(2 * Math.acos(1 - Math.min(0.9, Math.max(0.15 * r, c.cuts) / R)), c.cuts < 0.001 ? 0.2 : 0.34, R < 0.008 ? 1.2 : 0.66), ds = Math.min(most / w, 0.06, Math.abs(s1 - s)), before = at[at.length - 1]; own += way * w * ds; s += way * ds;
      const a = a0 + c.hand * (turn ? turn(s) - turn(s0) : own) + (sway ? sway(s) - first : 0); u += Math.hypot(ds, R * (a - before.a)); at.push({ s, a, u });
    }
    roundKnots(at, pole, r); return { kind: 'wind', pole, r, at, way, long: at[at.length - 1].u };
  }

  /** Into the open, so far: `way`(where it is and how it runs there) says where it sets out to; `with`: how many it carries that wind round it. */
  free(long, more = {}) { const n = lots(this.rng.own(`free:${this.legs.length}`), 6); return this.add({ kind: 'free', long, waves: [0.4 + 0.5 * n[0], n[1] * TAU, 0.9 + 0.9 * n[2], n[3] * TAU, n[4] - 0.5], ...more }); }

  /**
   * Over the ground: it rises, bows under its weight and comes down again, where it roots; or, with `rise` 0, it creeps along so far. What has come down stays as it lies, however thick it gets.
   * `long`: how far it creeps.
   */
  hoop(from, rise, head, long = 0) {
    const c = this.c, n = lots(this.rng.own(`hoop:${this.legs.length}`), 4), r = Math.min(0.0019, 0.8 * this.thick), lies = r + 0.003, /* (it was as thin as that when it came down) */ points = [from.clone().setY(lies)], step = 0.045, wander = (u) => head + 0.5 * (Math.sin(u * 5 + n[0] * TAU) - Math.sin(n[0] * TAU)) + 1.3 * (n[1] - 0.5) * u;
    if (!(rise > 0)) for (let u = 0; u < long; u += step) points.push(points[points.length - 1].clone().add(new Vector3(Math.cos(wander(u)), 0, Math.sin(wander(u))).multiplyScalar(step)));
    else {
      const leaves = (c.leaf.weight * (c.leaf.pairs ? 2 : 1)) / c.leaf.every, bowed = (L) => { const k = Math.max(3, Math.round(L / step)), s = L / k, th = bow(rise, s, Array(k).fill((c.stiff * Math.PI * r ** 4) / 4), Array(k).fill(G * s * (DENSE * Math.PI * r * r + leaves)), Array(k).fill(0.5 * (n[2] - 0.5))); let y = 0; for (const a of th) y += Math.sin(a) * s; return { th, s, y }; };
      let L = 0.12, b = bowed(L); while (b.y > 0 && L < 4) b = bowed((L += 0.06)); let p = points[0]; for (const [i, a] of b.th.entries()) { const g = wander((i + 0.5) * b.s); p = p.clone().add(_q.set(Math.cos(a) * Math.cos(g), Math.sin(a), Math.cos(a) * Math.sin(g)).multiplyScalar(b.s)); if (p.y < lies) p.y = lies; points.push(p); }
    }
    return this.laid(points);
  }

  /** As hoop, but where others lie already: it comes up between them at its foot, rises, bows and comes down on them. `floor`(x, z): how high they lie there (Pile). */
  hoopOver(from, rise, head, long, floor) {
    const c = this.c, n = lots(this.rng.own(`hoop:${this.legs.length}`), 4), r = Math.min(0.0019, 0.8 * this.thick), first = !this.legs.length, step = 0.045, stiff = (c.stiff * Math.PI * r ** 4) / 4, weight = G * (DENSE * Math.PI * r * r + (c.leaf.weight * (c.leaf.pairs ? 2 : 1)) / c.leaf.every);
    const wander = (u) => head + 0.5 * (Math.sin(u * 5 + n[0] * TAU) - Math.sin(n[0] * TAU)) + 1.3 * (n[1] - 0.5) * u, low = (p, u) => r + 0.003 + floor(p.x, p.z) * (first ? smooth(0, 0.3, u) : 1), points = [first ? from.clone().setY(r + 0.003) : from.clone()]; let u = 0;
    const go = (p, a, v, s) => { const g = wander(v + s / 2); return p.clone().add(_q.set(Math.cos(a) * Math.cos(g), Math.sin(a), Math.cos(a) * Math.sin(g)).multiplyScalar(s)); }, on = (a, s) => { const p = go(points[points.length - 1], a, u, s); u += s; p.y = Math.max(p.y, low(p, u)); points.push(p); return p; };
    if (rise > 0) {
      let way = [], s = step; for (let L = 0.12; L < 3; L += 0.06) { // (as long as it takes to come down on them)
        const k = Math.max(3, Math.round(L / step)); s = L / k; way = bow(rise, s, Array(k).fill(stiff), Array(k).fill(s * weight), Array(k).fill(0.5 * (n[2] - 0.5))); let p = points[0], v = 0; for (const a of way) { p = go(p, a, v, s); v += s; } if (p.y <= low(p, L)) break;
      }
      for (const a of way) on(a, s); for (let k = 0, p = points[points.length - 1]; k < 30 && p.y > low(p, u) + 0.004; k++) p = on(-0.9, step); // (and on down where they have held it up on its way)
    } else while (u < long) on(-0.5, step);
    return this.laid(points);
  }

  laid(points) { let far = 0; const at = points.map((p, i) => (far += i ? p.distanceTo(points[i - 1]) : 0)); this.add({ kind: 'hoop', points, at, long: far }); const last = points.length - 1, d = points[last].clone().sub(points[last - 1]); return { p: points[last], head: Math.atan2(d.z, d.x) }; }

  add(leg) {
    const before = this.legs[this.legs.length - 1], a = leg.kind !== 'wind' ? null : before ? this.edge(before, true) : this.start(); // (from where it was across to where it goes on)
    if (a) { const line = across(a, this.edge(leg, false)); let far = 0; for (let i = 1; i < line.length; i++) far += line[i].distanceTo(line[i - 1]); if (far > 1e-4) { this.legs.push({ kind: 'across', u0: this.long, long: far, to: leg }); this.long += far; } }
    leg.u0 = this.long; this.legs.push(leg); this.long += leg.long; return this;
  }

  /** Where it begins, once all has grown; null for one that starts lying on its pole. */
  start() { if (this.foot) return this.foot; if (!this.parent || this.lying) return null; const q = this.parent.place(this.from); return { ...q, t: this.sets ? this.sets(q) : q.t }; }

  /** Where a leg round a pole begins or ends, and the way it runs there. */
  edge(leg, end, far = null) {
    const k = end ? leg.at.length - 1 : 0, q = leg.at[k], o = leg.at[end ? k - 1 : 1], f = leg.pole.at(q.s), R = far ?? leg.pole.thick(q.s) + leg.r, out = outward(f, q.a), ds = end ? q.s - o.s : o.s - q.s, da = end ? q.a - o.a : o.a - q.a;
    const t = f.t.clone().multiplyScalar(ds).addScaledVector(f.n, -Math.sin(q.a) * R * da).addScaledVector(f.b, Math.cos(q.a) * R * da).normalize(); return { p: f.p.addScaledVector(out, R), t, out, w: f.w };
  }

  /** A place on it once all has grown (only where it winds or goes across): where it is, how it runs, which way is out, and on which pole. */
  place(u) {
    const leg = this.legs.findLast((l) => l.u0 <= u + 1e-9 && l.kind !== 'free') ?? this.legs[0]; if (leg.kind === 'across') { const a = this.legs[0] === leg ? this.start() : this.edge(this.legs[this.legs.indexOf(leg) - 1], true), b = this.edge(leg.to, false), line = across(a, b), x = clamp((u - leg.u0) / leg.long) * (line.length - 1), i = Math.min(line.length - 2, Math.floor(x)); return { p: line[i].clone().lerp(line[i + 1], x - i), t: line[i + 1].clone().sub(line[i]).normalize(), out: a.out.clone().lerp(b.out, x / (line.length - 1)).normalize(), w: a.w, pole: null }; }
    const x = u - leg.u0; let i = 0; while (i < leg.at.length - 2 && leg.at[i + 1].u < x) i++; const a = leg.at[i], b = leg.at[i + 1], f = clamp((x - a.u) / Math.max(1e-9, b.u - a.u)), s = lerp(a.s, b.s, f), g = lerp(a.a, b.a, f), q = leg.pole.at(s), R = leg.pole.thick(s) + leg.r, out = outward(q, g);
    return { p: q.p.clone().addScaledVector(out, R), t: q.t.clone().multiplyScalar(b.s - a.s).addScaledVector(q.n, -Math.sin(g) * R * (b.a - a.a)).addScaledVector(q.b, Math.cos(g) * R * (b.a - a.a)).normalize(), out, w: q.w, pole: leg.pole, s, a: g };
  }
}

/** Where a limb leaves its pole a stem cannot be: it goes round it, above or below, whichever is nearer. */
function roundKnots(at, pole, r) {
  for (const k of pole.knots) {
    const R = pole.thick(k.s) + r, need = k.r + r + 0.002; let near = 0, best = Infinity, x = 0, y = 0; for (const [i, q] of at.entries()) { const g = Math.atan2(Math.sin(q.a - k.a), Math.cos(q.a - k.a)) * R, h = q.s - k.s, d = Math.hypot(g, h); if (d < best) { best = d; near = i; x = g; y = h; } }
    if (best >= need) continue; const a = at[Math.max(0, near - 1)], b = at[Math.min(at.length - 1, near + 1)], ex = (b.a - a.a) * R, ey = b.s - a.s, l = Math.hypot(ex, ey) || 1, mx = -ey / l, my = ex / l, side = x * mx + y * my, go = (side >= 0 ? 1 : -1) * need - side, wide = Math.max(0.07, 4 * need), u0 = at[near].u;
    for (const q of at) { const f = 1 - Math.abs(q.u - u0) / wide; if (f > 0) { const by = f * f * (3 - 2 * f) * go; q.a += (by * mx) / R; q.s = clamp(q.s + by * my, 0, pole.long); } }
  }
}

/** A stem's way through the air from one hold to the next: it leaves the one as it ran there and comes to the other as it will run on. */
function across(a, b, step = 0.035) {
  const D = a.p.distanceTo(b.p), n = clamp(Math.ceil(D / step), 2, 40), out = [], along = b.p.clone().sub(a.p).divideScalar(Math.max(1e-6, D)), pull = (t) => t.clone().multiplyScalar(D * (0.75 + 0.35 * Math.max(0, t.dot(along)))), m0 = pull(a.t), m1 = pull(b.t);
  for (let i = 0; i <= n; i++) { const t = i / n, t2 = t * t, t3 = t2 * t; out.push(a.p.clone().multiplyScalar(2 * t3 - 3 * t2 + 1).addScaledVector(m0, t3 - 2 * t2 + t).addScaledVector(b.p, 3 * t2 - 2 * t3).addScaledVector(m1, t3 - t2)); }
  return out;
}

// ---- a stem, as far as it has come --------------------------------------------------------------------------------------------------------------------------------------

/** How far out from the pole's middle a stem has to be at (s, a) to lie on the ones that lie there already; 0 where it finds room beside them. */
function over(pole, s, a, r, self, base = pole.thick(s) + r) {
  let need = 0; const R = pole.thick(s) + r;
  for (const o of pole.on) {
    if (o.strand === self || s < o.s[0] - 0.05 || s > o.s[o.s.length - 1] + 0.05) continue; let i = 0, j = o.s.length - 1; while (i < j - 1) { const m = (i + j) >> 1; if (o.s[m] <= s) i = m; else j = m; }
    for (let k = Math.max(1, i - 4); k <= Math.min(o.s.length - 1, i + 6); k++) { // (how near it comes, on the pole laid out flat)
      const x0 = Math.atan2(Math.sin(o.a[k - 1] - a), Math.cos(o.a[k - 1] - a)) * R, dx = (o.a[k] - o.a[k - 1]) * R, y0 = o.s[k - 1] - s, dy = o.s[k] - o.s[k - 1], t = clamp(-(x0 * dx + y0 * dy) / Math.max(1e-12, dx * dx + dy * dy)), d = Math.hypot(x0 + dx * t, y0 + dy * t), both = r + lerp(o.r[k - 1], o.r[k], t);
      if (d < both) { const it = lerp(o.far[k - 1], o.far[k], t), high = Math.sqrt(both * both - d * d); if (base > it - high) need = Math.max(need, it + high); } // (a thin one fits under the round of a thick one)
    }
  }
  return need;
}

/** Over a bump a taut stem leaves the wood before it and comes down behind it, as straight as its turn allows: `need`, how far out it must be at each place `u`; `bend`, how sharply its turn bends there (1/m). */
function taut(need, u, bend) {
  const out = need.slice(), n = need.length, least = Math.min(...need);
  for (let j = 0; j < n; j++) for (const way of [-1, 1]) for (let i = j + way; i >= 0 && i < n; i += way) { const v = need[j] - 0.42 * bend[j] * (u[i] - u[j]) ** 2; if (v <= least) break; if (v > out[i]) out[i] = v; }
  return out;
}

/** The stem at this age: { strand, points, radii, u, out, on, winds, reach }, or null while it has not begun. `on[i]`: the pole that bears it there, null in the open. */
function grow(st, age, world) {
  const L = st.reach(age), up = st.parent && world.grown.get(st.parent.key); if (L < 0.012 || (st.parent && (!up || up.reach < st.from + 0.01))) return null;
  const c = st.c, P = [], U = [], O = [], B = [], W = [], rad = (u) => st.radius(u, age), put = (p, u, out, on, w) => { P.push(p); U.push(u); O.push(out); B.push(on); W.push(w); };
  let end = st.foot; if (!end) { const q = seen(up, st.from); end = { ...q, t: st.sets ? st.sets(q) : q.t }; } if (!st.lying) put(end.p.clone(), 0, end.out.clone(), null, end.w);
  for (const leg of st.legs) {
    if (leg.u0 >= L - 1e-6) break; const part = clamp((L - leg.u0) / leg.long);
    if (leg.kind === 'across') {
      const { pole, at: [q] } = leg.to, r = rad(leg.to.u0), land = st.edge(leg.to, false, Math.max(pole.thick(q.s) + r, over(pole, q.s, q.a, r, st))), line = across(end, land), n = line.length - 1;
      for (let i = 1; i <= n; i++) { const f = clamp(part * n - (i - 1)); if (f <= 1e-3 || (part >= 1 && i === n)) break; put(line[i - 1].clone().lerp(line[i], f), leg.u0 + (leg.long * (i - 1 + f)) / n, end.out.clone().lerp(land.out, i / n).normalize(), null, lerp(end.w, land.w, i / n)); }
      end = land; continue;
    }
    if (leg.kind === 'hoop') { // (as it came down, so far as it has come)
      for (let i = P.length ? 1 : 0; i < leg.points.length; i++) { const f = clamp((L - leg.u0 - leg.at[i - 1]) / Math.max(1e-9, leg.at[i] - leg.at[i - 1])); if (i && f <= 1e-3) break; const p = i ? leg.points[i - 1].clone().lerp(leg.points[i], f) : leg.points[0].clone(), u = leg.u0 + (i ? lerp(leg.at[i - 1], leg.at[i], f) : 0), low = p.y < 0.012, t = leg.points[Math.max(1, i)].clone().sub(leg.points[Math.max(0, i - 1)]).normalize(); put(p, u, UP.clone().addScaledVector(t, -t.y).normalize(), low ? world.ground : null, low ? 0 : 0.35 * p.y); end = { p, t, out: O[O.length - 1], w: W[W.length - 1] }; if (f < 1) break; }
      continue;
    }
    if (leg.kind === 'wind') {
      const pole = leg.pole.host ? world.shoot(leg.pole) : leg.pole, S = [], A = [], V = []; if (!pole) break; const stop = leg.pole.host ? pole.long - 0.012 : Infinity; // (what goes round a shoot in the open can get no farther than that has come)
      for (const q of leg.at) { const o = leg.at[S.length - 1], beyond = leg.u0 + q.u > L || q.s > stop, f = beyond && o ? Math.min((L - leg.u0 - o.u) / (q.u - o.u), (stop - o.s) / Math.max(1e-9, q.s - o.s), 1) : 1; if (f > 1e-3 && (o || !beyond)) { S.push(o && f < 1 ? lerp(o.s, q.s, f) : q.s); A.push(o && f < 1 ? lerp(o.a, q.a, f) : q.a); V.push(leg.u0 + (o && f < 1 ? lerp(o.u, q.u, f) : q.u)); } if (beyond) break; }
      const n = S.length; if (n < 2) { if (leg.pole.host) break; if (n) end = st.edge(leg, false); continue; }
      const r = V.map(rad), sunk = V.map((u, i) => (pole.soft ? c.bite * r[i] * smooth(0.05, 0.55, age - st.when(u)) : 0)), need = S.map((s, i) => { const base = pole.thick(s) * (st.level > 1 && pole.swell ? pole.swell(s, A[i]) : 1) - sunk[i] + r[i]; return Math.max(base, over(pole, s, A[i], r[i], st, base)); }), bend = S.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); return need[i] * ((A[b] - A[a]) / (V[b] - V[a])) ** 2; }), far = taut(need, V, bend);
      const off = S.map((_, i) => (c.proud > 0 ? c.proud * far[i] * (1 - Math.cos(Math.abs(A[Math.min(n - 1, i + 1)] - A[Math.max(0, i - 1)]) / (i && i < n - 1 ? 4 : 2))) : 0)); // (how far its rings stand off; what lies on it later lies on its middle line, not on those)
      for (let i = 0; i < n; i++) { const q = pole.at(S[i]), out = outward(q, A[i]), p = q.p.addScaledVector(out, far[i] + off[i]); if (leg.pole.host && p.y < r[i]) p.y = r[i]; put(p, V[i], out, pole, q.w); } // (round a shoot that has come down to the ground it does not go under it)
      if (up && P.length === n) { const q = seen(up, Math.max(0, st.from - 2 * (up.radii[0] + r[0]))); for (const [l, v] of [[P, q.p], [U, 0], [O, q.out], [B, null], [W, q.w]]) l.unshift(v); } // (one that lies on its parent from the first comes out of its middle)
      const lies = leg.way < 0 ? [S, A, far, r, V, sunk].map((x) => x.slice().reverse()) : [S, A, far, r, V, sunk]; pole.on.push({ strand: st, s: lies[0], a: lies[1], far: lies[2], r: lies[3], u: lies[4], sunk: lies[5] }); if (leg.pole.host) break; end = st.edge(leg, true, far[n - 1] + off[n - 1]); continue;
    }
    // the open: how it bows, and which way it wanders
    const ell = Math.min(L - leg.u0, leg.long), from = P[P.length - 1] ?? end.p, way = (leg.way ? leg.way(end) : end.t).clone().normalize(), n = clamp(Math.ceil(ell / c.pieces[st.short ? 1 : 0]), st.short ? c.pieces[2] : 3, 40), step = ell / n, many = 1 + (leg.with ?? 0), leaves = (c.leaf.weight * (c.leaf.pairs ? 2 : 1)) / c.leaf.every, stiff = [], load = [], curl = [], [w1, p1, w2, p2, turned] = leg.waves;
    for (let i = 0; i < n; i++) { const r = rad(leg.u0 + i * step), u = i * step; stiff.push((c.stiff * Math.PI * r ** 4 * many) / 4); load.push(G * step * many * (DENSE * Math.PI * r * r + leaves)); curl.push(st.short ? 0.8 + 2.2 * Math.sin(p1) : 0.5 * Math.sin((u / w1) * TAU + p1) + 0.4 * Math.sin((u / w2) * TAU + p2) + 5 * smooth(0.16, 0, ell - u) * smooth(0.1, 0.4, ell)); } // (a side shoot has a bend of its own, more often upward; the tip of a long one looks up)
    const th = bow(Math.asin(clamp(way.y, -1, 1)), step, stiff, load, curl), head = Math.atan2(way.z, way.x); let p = from.clone(), lies = false, t = way;
    for (let i = 0; i < n; i++) {
      const u = leg.u0 + (i + 1) * step, mid = (i + 0.5) * step, r = rad(u), g = head + 0.22 * (Math.sin((mid / (w1 * 1.7)) * TAU + p2) - Math.sin(p2)) + turned * (st.short ? 3.4 : 0.9) * mid, next =p.clone().add(_q.set(Math.cos(th[i]) * Math.cos(g), Math.sin(th[i]), Math.cos(th[i]) * Math.sin(g)).multiplyScalar(step));
      if (next.y < r + 0.003) { lies = true; const flat = new Vector3(next.x - p.x, 0, next.z - p.z); if (flat.lengthSq() < 1e-10) flat.set(Math.cos(g), 0, Math.sin(g)); next.copy(p).addScaledVector(flat.normalize(), Math.sqrt(Math.max(1e-8, step * step - (r + 0.003 - p.y) ** 2))).setY(r + 0.003); } // (come down to the ground it lies on it)
      t = next.clone().sub(p).normalize(); const out = UP.clone().addScaledVector(t, -t.y); if (out.lengthSq() < 1e-6) out.set(Math.cos(g), 0, Math.sin(g)); put(next, u, out.normalize(), lies ? world.ground : null, Math.min(0.95, end.w + 0.42 * ((u - leg.u0) / 1.1) ** 1.4)); p = next;
    }
    end = { p, t, out: O[O.length - 1], w: W[W.length - 1] };
  }
  if (P.length < 2) return null; const g = { strand: st, points: P, radii: U.map(rad), u: U, out: O, on: B, winds: W, reach: L }; if (c.leaf.ends) endInLeaves(g, c); keepClear(st, P, g.radii, U, B, world); return g;
}

/** A place on a stem as it stands now: where, how it runs, which way is out, on which pole. */
export function seen(g, u) {
  let a = 0, b = g.u.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (g.u[m] <= u) a = m; else b = m - 1; } const i = Math.max(0, a), f = clamp((u - g.u[i]) / Math.max(1e-9, g.u[i + 1] - g.u[i]));
  return { p: g.points[i].clone().lerp(g.points[i + 1], f), t: g.points[i + 1].clone().sub(g.points[i]).normalize(), out: g.out[i].clone().lerp(g.out[i + 1], f).normalize(), w: lerp(g.winds[i], g.winds[i + 1], f), r: lerp(g.radii[i], g.radii[i + 1], f), pole: g.on[f < 0.5 ? i : i + 1] };
}

/** Out of whatever else stands in its way, its neighbours a little with it, so that no kink stays. */
function keepClear(st, P, radii, U, B, world) {
  const n = P.length, D = P.map(() => null), own = st.parent?.key, near = (st.parent?.thick ?? 0) * 3 + 0.01; let any = false;
  const others = (i, last) => (owner) => owner === st.key || owner === B[i]?.name || (owner === own && U[i] < near) || (last && !world.holds.has(owner)) || (B[i] && world.sharing(B[i], owner)), at = (i, to) => { to.copy(P[i]); return D[i] ? to.add(D[i]) : to; };
  for (let turn = 0; turn < 24; turn++) { // (in the corner between a post and its rail the one hands it to the other a few times; where there is no room at all it presses into its own kind, never into tree or fence)
    let hit = false; const last = turn > 11; for (let i = 1; i < n; i++) {
      const v = world.wood.out(at(i, _q), radii[i] * 0.96, others(i, last)); if (v) { hit = any = true; D[i] = D[i] ? D[i].add(v) : v; } if (B[i] || B[i - 1]) continue;
      const m = world.wood.out(at(i, _q).add(at(i - 1, _m)).multiplyScalar(0.5), radii[i] * 0.96, others(i - 1, last)); if (m) { hit = any = true; for (const k of i > 1 ? [i - 1, i] : [i]) D[k] = D[k] ? D[k].addScaledVector(m, i > 1 ? 1 : 2) : m.clone().multiplyScalar(i > 1 ? 1 : 2); } // (and the piece between two places)
      if (st.c.wary && P[i].distanceToSquared(P[i - 1]) > 0.0025) for (const f of [0.25, 0.75]) { // (a long one in its quarters too: a thin limb fits between)
        const q = world.wood.out(at(i - 1, _m).lerp(at(i, _q), f), radii[i] * 0.96, others(i - 1, last)); if (!q) continue; hit = any = true; const all = f * f + (1 - f) ** 2;
        for (const [k, by] of i > 1 ? [[i, f / all], [i - 1, (1 - f) / all]] : [[i, 1 / f]]) D[k] = D[k] ? D[k].addScaledVector(q, by) : q.clone().multiplyScalar(by);
      }
    }
    if (!hit) break; if (turn < 5) for (let s = 0; s < 2; s++) { const now = D.map((d) => d && d.clone()); for (let i = 1; i < n; i++) { const a = now[i - 1], b = now[Math.min(n - 1, i + 1)], c = now[i]; if ((!a && !b && !c) || B[i]) continue; /* (what lies on a pole stays on it) */ const m = new Vector3(); if (a) m.add(a); if (b) m.add(b); m.multiplyScalar(0.5); D[i] = c ? c.clone().lerp(m, 0.35) : m.multiplyScalar(0.6); } }
  }
  if (any) for (let i = 1; i < n; i++) if (D[i]) { P[i].add(D[i]); if (P[i].y < radii[i] && U[i] > 0.05) P[i].y = radii[i]; }
}

// ---- side shoots and leaves --------------------------------------------------------------------------------------------------------------------------------------------

/** The short leafy shoots along a stem, as far as they have come: at places of their own, by number from its foot, so that none moves when the stem gets longer. */
function* shootsOf(g, c) {
  const { strand: st } = g, q = c.sprays, rng = st.rng.own('sprays'), every = q.every * (st.sparse ?? 1); if (!(every > 0) || st.level > 2) return;
  for (let k = 0, u = every * (0.4 + 0.6 * rng.next()); u < g.reach; k++) {
    const n = lots(rng, 7), key = `${st.key}:s${k}`, from = u; u += every * (0.65 + 0.7 * n[0]); if (n[1] > 0.86 || (st.legs[0].kind === 'across' && from < st.legs[0].long)) continue; // (none in the air between the ground and its hold)
    const s = new Strand(key, c, rng.own(`${k}`), { level: 3, parent: st, from, born: st.when(from) + 0.035 + 0.12 * n[2], pace: 0.17, thick: Math.min(0.85 * st.full(from), q.thick * lerp(0.8, 1.25, n[3])), end: 0.0009, short: true }), side = k % 2 ? 1 : -1;
    s.sets = (at) => { // out from what bears it; from a shoot in the open to either side, the more upright the more it runs level
      const away = at.pole ? at.out.clone() : new Vector3().crossVectors(at.t, UP); if (away.lengthSq() < 0.02) away.set(Math.cos(n[4] * TAU), 0, Math.sin(n[4] * TAU)); away.normalize().multiplyScalar(at.pole ? 1 : side); const rise = lerp(8, 58, n[5]) * RAD, across = new Vector3().crossVectors(away, UP).normalize();
      away.addScaledVector(at.t, at.pole ? 0.25 : 0.7).addScaledVector(across, (n[4] - 0.5) * (at.pole ? 1.5 : 0.4)).setY(0).normalize().multiplyScalar(Math.cos(rise)).addScaledVector(UP, Math.sin(rise));
      const off = at.pole && c.wary ? away.dot(at.out) : 1; return off < 0.25 ? away.addScaledVector(at.out, 0.25 - off).normalize() : away; // (from under a rail not up through it)
    };
    s.free(q.long * (1 + q.vary * (2 * n[6] - 1))); yield s;
  }
}

/** A shoot goes no farther than its last leaves (counted as nodesOf counts them): it has no bare stub at its end. */
function endInLeaves(g, c) {
  const { strand: st } = g, rng = st.rng.own('leaves'), every = c.leaf.every * (st.short ? c.leaf.close : 1); if (!(every > 0)) return; rng.next(); let last = 0;
  for (let u = every * (st.short ? 0.35 : 0.2 + 0.8 * rng.next()); u < g.reach - 0.004; u += every * (0.8 + 0.4 * lots(rng, 6)[0])) last = u;
  const end = last + 0.0045, i = g.u.findIndex((u) => u >= end); if (!last || i < 1) return; const a = i - 1, f = (end - g.u[a]) / Math.max(1e-9, g.u[i] - g.u[a]);
  g.points[i] = g.points[a].clone().lerp(g.points[i], f); for (const list of [g.radii, g.winds]) list[i] = lerp(list[a], list[i], f); g.u[i] = g.reach = end; for (const list of [g.points, g.radii, g.winds, g.u, g.out, g.on]) list.length = i + 1;
}

/**
 * Where a stem's leaves stand: { foot, way: how the leaf runs, on: how the stem runs, out, r, w, u, small: 0.2 for one that has just unfolded .. 1, wood: how old the wood is there (in shares of `age`), lot: a number of its own }, by number from
 * the stem's foot. (The same draws for every one, whatever becomes of it.)
 */
export function* nodesOf(g, c, age, light = null) {
  const { strand: st } = g, rng = st.rng.own('leaves'), every = c.leaf.every * (st.short ? c.leaf.close : 1), spin = rng.next() * TAU; if (!(every > 0)) return;
  for (let k = 0, u = every * (st.short ? 0.35 : 0.2 + 0.8 * rng.next()); u < g.reach - 0.004; k++) {
    const n = lots(rng, 6), here = u; u += every * (0.8 + 0.4 * n[0]); const q = seen(g, here), wood = age - st.when(here), left = g.reach - here;
    const face = light?.(q.p) ?? null; for (const side of c.leaf.pairs ? [1, -1] : [k % 2 ? 1 : -1]) {
      const steep = Math.abs(q.t.y), flat = new Vector3().crossVectors(q.t, face ?? UP), round = spin + k * (c.leaf.pairs ? Math.PI / 2 : 2.4); if (flat.lengthSq() < 1e-4) flat.set(1, 0, 0); flat.normalize();
      // to either side of a shoot that lies or leans; round it where it stands or hangs; and away from what bears it. (Where they turn their faces to the light, a hanging shoot's pairs lie side by side as well, like shingles.)
      const about = flat.clone().applyAxisAngle(q.t, steep > 0.8 || c.leaf.pairs ? round + (side < 0 ? Math.PI : 0) : side < 0 ? Math.PI : 0), level = smooth(0.95, 0.6, steep), way = about.lerp(flat.clone().multiplyScalar(side), face ? 0.88 : c.leaf.pairs ? 0.75 * level : level).normalize();
      if (q.pole) way.multiplyScalar(0.75).addScaledVector(q.out, 0.95 + 0.4 * n[1]).addScaledVector(UP, 0.12); way.addScaledVector(q.t, lerp(0.35, 0.8, n[2]) * (left < 0.02 ? 2.5 : 1)).addScaledVector(UP, 0.35 * (n[3] - 0.35) - 0.25 * smooth(0.5, 1, -q.t.y)).normalize();
      yield { foot: q.p.clone().addScaledVector(q.pole ? q.out : way, q.r * 0.7), way, face, on: q.t, out: q.out, r: q.r, w: q.w, u: here, left, small: lerp(0.24, 1, smooth(0, 0.13, left)) * (st.short ? lerp(0.72, 1, smooth(0, 0.07, here)) : 1), wood, lot: n[4], own: n[5], key: `${st.key}:${k}${side < 0 && c.leaf.pairs ? 'b' : ''}`, k };
    }
  }
}

// ---- what they wear ----------------------------------------------------------------------------------------------------------------------------------------------------

/** Metres along a line -> what a list says there. */
function along(points, values) {
  const at = [0]; for (let i = 1; i < points.length; i++) at.push(at[i - 1] + points[i].distanceTo(points[i - 1])); let i = 0;
  return (arc) => { while (i > 0 && at[i] > arc) i--; while (i < at.length - 2 && at[i + 1] < arc) i++; return lerp(values[i], values[i + 1], clamp((arc - at[i]) / Math.max(1e-9, at[i + 1] - at[i]))); };
}

/**
 * Which part of the bark's picture a stem wears. The picture holds several skins side by side (params.climb.skins: { u: [from, to], wide, tall: the metres it covers }); a stem has one of them half round it and back again,
 * so that it closes; a thick one more often. (`closes`: a trunk's bark, that closes by itself, once round.) `other(metres from its foot)` -> [the skin next to it on the same stem, how much of that is left here (0..0.5)]: the one gives way to
 * the other along its plates.
 */
function wears(points, radii, skin, turn, other = null) {
  const once = skin.closes && (TAU * radii[0]) / skin.wide, thick = along(points, radii), on = (skin, arc, x) => { if (once > 0.65) return [lerp(skin.u[0], skin.u[1], x), arc / (skin.tall * Math.sqrt(once)) + turn * 7]; const round = TAU * thick(arc), folds = 2 * Math.max(1, Math.round((TAU * radii[0]) / (2 * skin.wide))), share = Math.min(1, round / (folds * skin.wide)), there = (1 - share) * turn + share * (1 - Math.abs(1 - ((x * folds) % 2))); return [lerp(skin.u[0], skin.u[1], there), arc / skin.tall + turn * 7]; };
  return (arc, x) => { const [next, much] = other?.(arc) ?? []; return much > 0.004 ? [...on(skin, arc, x), ...on(next, arc, x), much] : [...on(skin, arc, x), 0, 0, 0]; };
}

/** How a stem is drawn on each rung: eight sides where it is as thick as a thumb, three where it is a shoot among leaves; and how few rings do from some steps away. */
const drawnAs = (st, r, old = false) => ({ sides: old && r > 0.0085 ? [8, 5, 4] : old && r > 0.0045 ? [6, 4, 3] : !st.short && r > st.c.stout ? [4, 3, 3] : [3, 3, 3], rings: st.short || st.lying ? THIN : STOUT, open: !!st.short }); // (a side shoot's end is under its last leaf)
const THIN = [{}, { ringMaxSpacing: 0.3, ringKeepAngle: 52, ringKeepDrift: 0.6 }, { ringMaxSpacing: 0.6, ringKeepAngle: 70, ringKeepDrift: 0.8 }], STOUT = [{}, { ringMaxSpacing: 0.3, ringKeepAngle: 26, ringKeepDrift: 0.35 }, { ringMaxSpacing: 0.6, ringKeepAngle: 44, ringKeepDrift: 0.5 }];

/** A stem in the skins of its age, from its foot to its tip: old bark where it is thicker than `c.skinned`[0], smooth brown skin, and green where it has grown just now. Each begins in the last ring of the one before. */
function dressed(g, c, age, turn, make, more) {
  const { points: P, radii: R, winds: W, u: U, strand: st } = g, end = P.length - 1, { old, young, shoot } = c.skins, [thick, fresh] = c.skinned, parts = [];
  if (st.short) parts.push([age - st.when(0.4 * U[end]) < fresh * 2 ? shoot : young, 0, end]); // (a side shoot is of one year)
  else { let k = 0; while (k < end && R[k] > thick) k++; if (k > 0) parts.push([old, 0, k]); let f = end; while (fresh > 0 && f > k && age - st.when(U[f]) < fresh) f--; if (f > k) parts.push([young, k, f]); if (f < end) parts.push([shoot, f, end]); }
  let before = null; for (const [i, [skin, a, b]] of parts.entries()) {
    const points = P.slice(a, b + 1), radii = R.slice(a, b + 1); let long = 0; for (let j = 1; j < points.length; j++) long += points[j].distanceTo(points[j - 1]); const fades = (from, to) => Math.min(long * 0.8, from === old || to === old ? 0.16 : 0.07), last = parts[i - 1]?.[0], next = parts[i + 1]?.[0];
    const other = parts.length < 2 ? null : (arc) => { const x = last ? 0.5 * (1 - smooth(0, fades(last, skin), arc)) : 0, y = next ? 0.5 * (1 - smooth(0, fades(skin, next), long - arc)) : 0; return x >= y ? [last, x] : [next, y]; };
    before = make(points, radii, W.slice(a, b + 1), st.level, { ...more, wear: wears(points, radii, skin, turn, other), ...drawnAs(st, R[0], skin === old) }, before);
  }
}

/** The place on an upright pole that is as high as a point, and the angle of a way out of it there. */
export function placeAt(pole, p, way) {
  let a = 0, b = pole.points.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (pole.points[m].y <= p.y) a = m; else b = m - 1; } const y0 = pole.points[a].y, y1 = pole.points[a + 1].y, s = lerp(pole.s[a], pole.s[a + 1], clamp((p.y - y0) / Math.max(1e-6, y1 - y0))); return [s, pole.angle(way, s)];
}

/** How a living trunk has grown over the old stems that sit in it: it swells above each, where the sap is held up, most just above it and less and less up to the next turn. (s, angle) -> x its radius there. */
function swollen(trunk, c, age) {
  const tight = trunk.on.filter((o) => o.strand.level === 1 && o.r[0] > 0.0025); if (!tight.length || !(c.swell > 0)) return null;
  return (s, angle) => {
    const R = trunk.thick(s); let most = 0;
    for (const o of tight) {
      const n = o.s.length, s0 = Math.min(s, o.s[n - 1]); if (s < o.s[0]) continue; let i = 0, j = n - 1; while (i < j - 1) { const m = (i + j) >> 1; if (o.s[m] <= s0) i = m; else j = m; } const f = clamp((s0 - o.s[i]) / Math.max(1e-9, o.s[j] - o.s[i])), w = Math.abs(o.a[j] - o.a[i]) / Math.max(1e-6, o.s[j] - o.s[i]); if (w < 0.5) continue;
      const past = ((((lerp(o.a[i], o.a[j], f) - angle) * c.hand) % TAU) + TAU) % TAU, up = past / w + (s - s0); if (s - up < o.s[0]) continue; // (so far below on this side it went by)
      const off = up / Math.hypot(1, 1 / (w * R)), r = lerp(o.r[i], o.r[j], f), years = smooth(0.08, 0.75, age - o.strand.when(lerp(o.u[i], o.u[j], f))); most = Math.max(most, years * clamp(r / (0.16 * R)) * Math.exp(-((Math.max(0, off - 1.4 * r) / (1.55 * R)) ** 1.5)) * smooth(0, 1.6 * r, off));
    }
    return 1 + c.swell * most;
  };
}

// ---- the whole vine ----------------------------------------------------------------------------------------------------------------------------------------------------

/**
 * @returns {{ stems, terminalStems, size, strands, poles }} as generateDichotomous. terminalStems are the places where leaves stand, each the foot of one leaf (`grown`: how large it is, `lot`: its own number for its picture,
 * `axil`: the place itself, for flowers and fruit; `leafless`: its leaf has fallen, or, `bare`, there is none any more in any season); `strands`: every stem as it is now, `poles`: what they climb
 */
export function generateTwiner(params, rng) {
  const c = { ...WINDS, ...params.climb, leaf: { ...WINDS.leaf, ...params.climb?.leaf }, sprays: { ...WINDS.sprays, ...params.climb?.sprays } }, p = { ...params, radialSegs: params.radialSegs ?? 4 }, v = params.plantVary ?? {}, plant = lots(rng.own('plant'), 4), own = (share = 0, k = 0) => Math.max(0.3, 1 + (plant[k] * 2 - 1) * share * (params.unlike ?? 1));
  for (const key of ['starts', 'width']) if (typeof c[key] === 'object') c[key] = c[key][c.on]; // (its own number for each thing it climbs)
  if (c.wary) c.cuts = Math.min(c.cuts, 0.28 * c.thick); // (where all its stems are thin, finer: they would be out of sight in the wood between two rings)
  c.height *= own(v.size, 0); c.radius *= own(v.girth, 1); c.whip *= own(v.long, 3); c.starts = Math.max(1, Math.round(c.starts * own(v.stems, 2))); const { age } = c;
  const world = {
    wood: new Wood(), grown: new Map(), ground: { name: 'ground' }, sharing: (pole, owner) => pole.on?.some((o) => o.strand.key === owner),
    shoot: ({ host, base }) => { const g = world.grown.get(host.key), i = g ? g.u.findIndex((u) => u >= base - 1e-6) : -1; return i < 0 || i > g.u.length - 3 ? null : (g.pole ??= new Pole(host.key, g.points.slice(i), g.radii.slice(i), { winds: g.winds.slice(i) })); }, // (the part of a shoot that stands in the open, as a pole)
  };
  const { poles, drawn, strands, trunk = null, high = 1, away = null } = WAYS[c.on](c, rng), stems = [], terminalStems = [];
  const make = (points, radii, winds, level, more, before = null) => { const s = Object.assign(makeStem({ points, radii }, level, 4, 0, 0, p), { baseIsFork: true }, more); if (winds) s.winds = winds; stems.push(s); before?.children.push(s); return s; };
  world.holds = new Set(poles.map((q) => q.name)); for (const q of poles) world.wood.add(q.name, q.points, q.radii);
  const come = (st) => { const g = grow(st, age, world); if (g) { world.grown.set(st.key, g); if (g.radii[0] > 0.0022) world.wood.add(st.key, g.points, g.radii); } return g; };
  for (const st of strands) { if (trunk && st.level > 1 && trunk.swell === undefined) trunk.swell = swollen(trunk, c, age); come(st); } // (the old stems first; the bark has grown over them, and the young ones lie on that)
  for (const g of [...world.grown.values()]) for (const st of shootsOf(g, c)) if (st.born < age) come(st);
  // the wood
  const grown = [...world.grown.values()], skin = (key) => rng.own(`skin:${key}`).next();
  if (c.host) for (const [i, d] of drawn.entries()) make(d.points, d.radii, d.winds, 0, { ...d.more, ...(d.trunk && trunk.swell && { swell: (p, way) => trunk.swell(...placeAt(trunk, p, way)) }), ...(c.skins && { wear: wears(d.points, d.radii, c.skins[d.skin ?? 'tree'], skin(i)) }) });
  for (const g of grown) {
    const { strand: st } = g, more = { of: st.key, ...((st.short || st.lying) && { until: 1 }) }; // (from afar one sees the leaves, the old stems and the long shoots)
    if (c.skins) dressed(g, c, age, skin(st.key), make, more); else make(g.points, g.radii, g.winds, st.level, { ...more, ...drawnAs(st, g.radii[0], g.radii[0] > 0.0045) });
  }
  // the leaves, and the places of those that have fallen
  const light = c.leaf.light > 0 && away ? (p) => away(p).multiplyScalar(c.leaf.light).addScaledVector(UP, 0.55).normalize() : null;
  const far = c.leaf.stalk, reach = c.leaf.long; for (const g of grown) for (const q of nodesOf(g, c, age, light)) {
    const old = q.wood > c.leaf.lasts * (g.strand.short ? 1.7 : 0.8 + 0.4 * q.own), inner = (g.strand.short ? g.strand.parent : g.strand).level === 1, shaded = inner && q.foot.y < c.bare * high * (0.55 + 0.9 * q.own) && age > 0.3; if (q.r > 0.0042) continue; // (in the shade close to the ground the old stems are bare)
    if (q.foot.y + q.way.y * reach < 0.012) { q.way.y = Math.min(0.9, (0.012 - q.foot.y) / reach); const flat = Math.hypot(q.way.x, q.way.z) || 1, by = Math.sqrt(1 - q.way.y ** 2) / flat; q.way.x *= by; q.way.z *= by; } // (none in the ground)
    const s = Object.assign(makeStem({ points: [q.foot, q.foot.clone().addScaledVector(q.way, far)], radii: [0.0006, 0.0005] }, 4, 4, 0, 0, p), { winds: [q.w, q.w], terminal: true, unseen: true, key: q.key, grown: q.small, lot: c.leaf.kinds > 1 ? ((g.strand.short ? 0 : 1) + 0.9999 * q.lot) / 2 : q.lot, bare: old || shaded, leafless: old || shaded || (c.leaf.inner ? lerp(q.own, clamp(q.left / 0.2), c.leaf.inner) : q.own) > c.leaf.keep, axil: q, of: g.strand.key, short: !!g.strand.short, ...(q.face && { face: q.face }) }); stems.push(s); terminalStems.push(s);
  }
  if ((params.windWeightScale ?? 1) !== 1) for (const s of stems) s.winds = s.winds.map((w) => w * params.windWeightScale);
  return { stems, terminalStems, size: 1, strands: grown, poles };
}
