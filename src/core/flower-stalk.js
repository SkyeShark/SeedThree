// Flower stalks that grow with their plant (soaptree and Mojave yucca): a stout axis, side branches round it on the golden-angle
// spiral, and on them flowers that hang, buds, pods, or the husks and stubs these leave behind.
//
// Nothing here is a finished piece. Every stalk grows from its plant's own seed, no two alike, and from the plant's dials: how
// tall and stout, how many flowers, how far the season has gone. A spire opens from below: its lowest flowers are the oldest. So one
// number, the stage, runs up it like a wave: buds before it, open flowers in it, and behind it the pods of those that set fruit.
//
// A stalk is worked out once, in metres, every flower with its place, its way of hanging and its share of light; each rung then draws
// the same flowers with fewer triangles. What comes out is what a modelled file gives (blooms.js prepareBlooms), so whatever places, draws,
// bakes and exports a modelled cluster takes these as well.
//
// One picture for all parts, columns side by side, one part in each, in the part's own coordinates: u across it, v from where
// it is fixed (0) to its free end (1). They are cut from photographs (scripts/texture/leaf_blades_from_photos.py); the shapes
// cut the outline, there is no alpha.

import { BufferGeometry, BufferAttribute, Vector3 } from 'three/webgpu';
import { Rng } from './rng.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5)), TAU = Math.PI * 2, RAD = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t) => Math.max(0, Math.min(1, t)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const DEFAULTS = {
  height: 1.7,            // of the whole stalk above the leaves' heart (m)
  bare: 0.4,              // the share of it below the first flowers
  thick: 0.017, thin: 0.004, // its radius at the foot and at the tip (m)
  bow: 0.05,              // how far its tip leans out of the straight line (share of the height)
  branches: 30,           // side branches
  reach: [0.06, 0.13, 0.3, 0.02], // how long they are: the lowest, the longest, where along the flowering part that one stands, the topmost (m)
  rise: 62,               // their angle off the axis (deg)
  each: 4,                // flowers on a branch
  stage: 0.45,            // how far the season has gone: 0 all in bud, 0.45 in full flower, 1 all over
  spread: 0.55,           // how much of the season lies between its lowest flower and its topmost
  fruitSet: 0.25,         // the share of its flowers that become pods
  old: false,             // a dry stalk of another year: its pods are split husks
  husks: 0.3,             // ...and so many of them are still there
  stubs: 0,               // > 0: its branches have broken off to about so much of their length
  long: 0.046, wide: 0.034, // of an open flower (m)
  gape: 0.75,             // how far its mouth opens: 0.4 a closed lantern, 1.4 wide open
  nod: 0.9,               // 1: it hangs straight down, 0: it looks out along its branch, -1: up
  stem: 0.016,            // the little stalk it hangs on (m)
  bud: 0.5,               // a young bud's size as a share of the flower's
  pod: { long: 0.062, wide: 0.027, nod: -0.35 },
  husk: { long: 0.056, wide: 0.033, nod: -0.2, gape: 1.2 },
  fork: null,             // branches that part again at their ends, like a hand held up: [[into how many, how long (share of the one before), how wide apart (deg)], ...]
  turnUp: 0,              // ...and how far a branch turns up on its way out (share of its length)
  flower: 'bell',         // 'bell' (six petals), or 'tube': a slender one standing up, green below and yellow above
  bracts: 6, bract: 0.07, // papery leaves along the bare part, their length (m)
};
const OPEN = 0.3, OVER = 0.76; // the stage at which a flower opens, and at which it is over

/** The columns of a stalk's picture: part -> [first column, how many of its kind]. */
const PARTS = { petal: [0, 3], bud: [3, 1], pod: [4, 1], husk: [5, 1], stalk: [6, 1], old: [6, 1], bract: [7, 1] };

/** One stalk: { lods: [near, middle, far], height, radius, foot } (foot: how wide it is where it leaves the leaves). `spec`: the picture's { columns, gutter, parts }. */
export function growStalk(k, seed, spec = {}) {
  const map = { columns: spec.columns ?? 8, gutter: spec.gutter ?? 3 / 128, parts: { ...PARTS, ...spec.parts } }, plan = planStalk({ ...DEFAULTS, ...k }, new Rng(seed));
  const lods = [0, 1, 2].map((rung) => drawStalk(plan, map, rung)), P = lods[0].attributes.position;
  let height = 0, radius = 0; for (let i = 0; i < P.count; i++) { height = Math.max(height, P.getY(i)); radius = Math.max(radius, Math.hypot(P.getX(i), P.getZ(i))); }
  return { lods, near: (share, close) => drawStalk(plan, map, 2, share, close), height, radius, foot: plan.k.thick * 1.6, top: [plan.axis(1).x, plan.axis(1).z], snow: false, count: plan.count };
}

/** Everything on one stalk: its axis, its branches, what hangs on them and its bracts. */
export function planStalk(k, rng) {
  k = { ...DEFAULTS, ...k };
  const H = k.height, side = rng.range(0, TAU), lean = k.bow * H * rng.range(0.6, 1.3), wave = [rng.range(0, TAU), rng.range(0, TAU)], small = 0.006 * H, bark = k.old ? 'old' : 'stalk', count = { bud: 0, bell: 0, pod: 0, husk: 0 };
  const axis = (t) => new Vector3(Math.cos(side) * lean * t ** 1.7 + small * t * Math.sin(5 * t + wave[0]), H * t, Math.sin(side) * lean * t ** 1.7 + small * t * Math.sin(4.3 * t + wave[1]));
  const thick = (t) => lerp(k.thick, k.thin, t ** 0.85), units = [], twigs = [], bracts = [], down = new Vector3(0, -1, 0);
  const [low, most, where, last] = k.reach, long = (s) => (s < where ? lerp(low, most, Math.sin((s / where) * Math.PI / 2)) : lerp(most, last, ((s - where) / (1 - where)) ** 1.4));
  // One flower, or what has become of it, at p, looking out along `about`.
  // (every flower draws the same numbers whatever becomes of it, so that a dial moves the season and nothing else)
  const bear = (p, about, s, t, j, many) => {
    const own = rng.range(0.86, 1.12), slack = rng.range(0.8, 1.3), stray = new Vector3(rng.vary(0, 1), rng.vary(0, 0.6), rng.vary(0, 1));
    const early = rng.vary(0, 0.05), sets = rng.next(), kept = rng.next(), wideOpen = rng.range(0.75, 1.3), spin = rng.range(0, TAU), rnd = rng.next();
    const age = k.old ? 2 : k.stage * (1 + k.spread) - s * k.spread - (j / many) * 0.06 + early;
    let part = null, size = 1, shape = k, gape = k.gape;
    if (k.old) { if (sets < 0.5 && kept < k.husks * 2) { part = 'husk'; shape = { ...k, ...k.husk }; gape = shape.gape * wideOpen; } }
    else if (age < OPEN) { part = 'bud'; size = lerp(k.bud, 0.92, smooth(0, OPEN, age)); }
    else if (age < OVER) { part = 'bell'; const g = smooth(OPEN, OVER, age); size = lerp(0.94, 1.04, g); gape = k.gape * lerp(0.7, 1.35, g) * wideOpen; }
    else if (sets < k.fruitSet) { part = 'pod'; shape = { ...k, ...k.pod }; size = lerp(0.45, 1, smooth(OVER, OVER + 0.22, age)); }
    const hang = shape.nod * (part === 'bud' ? 0.65 : 1), stem = k.stem * slack * (part === 'bud' ? 0.65 : 1);
    if (!part) return; // (fallen)
    const at = p.clone().addScaledVector(about, stem * 0.85); at.y += stem * 0.25 * (hang > 0 ? 1 : 0.6);
    const to2 = about.clone().multiplyScalar(1 - Math.abs(hang) * 0.8).addScaledVector(down, hang).addScaledVector(stray, 0.22).normalize();
    count[part]++; units.push({ part, from: p, at, dir: to2, long: shape.long * size * own, wide: shape.wide * 0.5 * size * own * (part === 'bud' ? 0.68 : 1), gape, spin, rnd, t, s });
  };
  for (let i = 0; i < k.branches; i++) {
    const s = (i + 0.5) / k.branches, t = k.bare + (1 - k.bare) * s ** 0.94 * 0.985, az = i * GOLDEN + rng.vary(0, 0.35), c = axis(t), r = thick(t), out = new Vector3(Math.cos(az), 0, Math.sin(az));
    let L = long(s) * rng.range(0.8, 1.2); if (k.stubs) L = Math.max(0.008, L * k.stubs * rng.range(0.25, 1.7));
    const up = Math.cos(k.rise * RAD * rng.range(0.85, 1.1)), dir = out.clone().multiplyScalar(Math.sqrt(1 - up * up)); dir.y = up;
    const from = c.clone().addScaledVector(out, r * 0.6), sag = k.old || k.fork ? 0 : 0.18 * L * (L / 0.15), mid = from.clone().addScaledVector(dir, L * 0.5), to = from.clone().addScaledVector(dir, L); mid.y -= sag * 0.2 + k.turnUp * L * 0.12; to.y += k.turnUp * L * 0.4 - sag;
    twigs.push({ from, mid, to, r: Math.max(0.0012, Math.min(r * 0.55, 0.0016 + L * 0.018)) });
    if (k.fork) {                                            // a candelabrum: flowers only at the ends of its last twigs
      let tips = [{ at: to, dir: to.clone().sub(mid).normalize(), long: L }];
      for (const [into, share, wide] of k.fork) {
        const next = [];
        for (const tip of tips) { const [x, z] = across(tip.dir, rng.range(0, TAU)); for (let q = 0; q < into; q++) { const g = (q / into) * TAU + rng.vary(0, 0.35), w = wide * RAD * rng.range(0.7, 1.2), d2 = tip.dir.clone().multiplyScalar(Math.cos(w)).addScaledVector(x, Math.sin(w) * Math.cos(g)).addScaledVector(z, Math.sin(w) * Math.sin(g)); d2.y += 0.28; d2.normalize(); const reach = tip.long * share * rng.range(0.75, 1.15), end = tip.at.clone().addScaledVector(d2, reach); twigs.push({ from: tip.at, mid: tip.at.clone().lerp(end, 0.5), to: end, r: Math.max(0.0025, twigs[twigs.length - 1].r * 0.62, 0.012 * tip.long), order: 1 }); next.push({ at: end, dir: d2, long: reach }); } }
        tips = next;
      }
      const many = Math.max(1, Math.round(k.each * rng.range(0.8, 1.2)));
      for (const tip of tips) { const [x, z] = across(tip.dir, rng.range(0, TAU)); for (let j = 0; j < many; j++) { const g = j * GOLDEN, w = 0.75 * Math.sqrt((j + 0.3) / many), about = tip.dir.clone().multiplyScalar(Math.cos(w)).addScaledVector(x, Math.sin(w) * Math.cos(g)).addScaledVector(z, Math.sin(w) * Math.sin(g)).normalize(); bear(tip.at, about, s, t, j, many); } }
      continue;
    }
    const many = Math.max(1, Math.round(k.each * lerp(0.55, 1.15, clamp(L / Math.max(1e-3, most * (k.stubs || 1)))) * rng.range(0.8, 1.2)));
    for (let j = 0; j < many; j++) {
      const e = many > 1 ? lerp(0.25, 1, (j + rng.range(0.2, 0.8)) / many) : 1, p = e < 0.5 ? from.clone().lerp(mid, e * 2) : mid.clone().lerp(to, e * 2 - 1);
      const turn = az + (j % 2 ? 1 : -1) * rng.range(0.3, 1.5), about = new Vector3(Math.cos(turn), rng.range(-0.15, 0.35), Math.sin(turn)).normalize();
      bear(p, about, s, t, j, many);
    }
  }
  // They crowd one another aside until they only touch: each is a ball at its middle, and none sits in the axis.
  const mid = (u) => u.at.clone().addScaledVector(u.dir, u.long * 0.55), ball = (u) => Math.max(u.wide * 0.95, u.long * 0.36), d = new Vector3(), biggest = 2 * units.reduce((m, u) => Math.max(m, ball(u)), 0);
  for (let round = 0; round < (k.fork ? 5 : 12) && units.length; round++) {
    const M = units.map(mid), order = M.map((_, i) => i).sort((a, b) => M[a].y - M[b].y);
    for (let x = 0; x < order.length; x++) {
      const a = order[x], A = units[a], ra = ball(A), c = axis(clamp(M[a].y / H)); d.set(M[a].x - c.x, 0, M[a].z - c.z); const free = thick(clamp(M[a].y / H)) + ra * 0.92 - d.length();
      if (free > 0) A.at.addScaledVector(d.lengthSq() > 1e-8 ? d.normalize() : d.set(1, 0, 0), free * 0.6);
      for (let y = x + 1; y < order.length && M[order[y]].y - M[a].y < biggest; y++) { const b = order[y], B = units[b], need = (ra + ball(B)) * 0.86; d.subVectors(M[a], M[b]); const far = d.length(); if (far >= need || far < 1e-5) continue; d.multiplyScalar(((need - far) * 0.24) / far); A.at.add(d); B.at.sub(d); }
    }
  }
  // how much of the sky each sees past its neighbours: those outside all of it, those within less
  for (const u of units) { const m = mid(u), c = axis(clamp(m.y / H)), wide = long(clamp((m.y / H - k.bare) / (1 - k.bare))) + u.long * 0.6; u.shade = lerp(0.5, 1, smooth(0.2, 0.95, Math.hypot(m.x - c.x, m.z - c.z) / Math.max(1e-3, wide))); }
  for (let i = 0; i < k.bracts; i++) {
    const t = lerp(0.03, k.bare + 0.05, (i + rng.range(0.2, 0.8)) / Math.max(1, k.bracts)), az = i * GOLDEN + 1.3, out = new Vector3(Math.cos(az), 0, Math.sin(az)), c = axis(t), open = rng.range(0.08, 0.5);
    bracts.push({ at: c.addScaledVector(out, thick(t) * 0.92), dir: new Vector3(out.x * open, 1, out.z * open).normalize(), out, long: k.bract * lerp(1.25, 0.6, t / Math.max(0.01, k.bare)) * rng.range(0.75, 1.2), wide: Math.max(thick(t) * 1.5, 0.008) });
  }
  return { k: { ...k, bark }, axis, thick, units, twigs, bracts, H, count };
}

// ---- the shapes --------------------------------------------------------------------------------------------------

export class Shape {
  /** more: numbers of its own for every corner, name -> [how many each, all of them in a row, or a function that gives them at the end]. */
  constructor(map) { this.map = map; this.more = {}; this.pos = []; this.nrm = []; this.uv = []; this.shade = []; this.idx = []; this.n = 0; }
  /** u of a place across a part's column (0..1): `pick` chooses among columns of its kind (parts: [first column, how many kinds, how many of each kind side by side, how many columns wide each is]). */
  u(part, pick, across) { const [first, kinds, each = 1, wide = 1] = this.map.parts[part], many = kinds * each, col = first + wide * Math.min(many - 1, Math.floor(pick * many)), g = this.map.gutter; return (col + g + (wide - 2 * g) * across) / this.map.columns; }
  /** How far across its column the picture has run at the j-th of so many sides round a body: over and back again. `evenly`: with an odd number of sides every one of them gets a piece of it (else the middle one has none). */
  round(j, sides) { if (!this.evenly) return 1 - Math.abs(2 * (j / sides) - 1); const half = Math.ceil(sides / 2); return j <= half ? j / half : (sides - j) / (sides - half); }
  put(p, n, u, v, shade) { this.pos.push(p.x, p.y, p.z); const l = n.length() || 1; this.nrm.push(n.x / l, n.y / l, n.z / l); this.uv.push(u, 0.006 + 0.988 * clamp(v)); this.shade.push(shade); return this.n++; }
  /** Three corners in any order: the triangle faces the way its corners' normals point. (Laid the other way round it counts as seen from behind, and is lit as if the sun stood on its other side.) */
  tri(a, b, c) {
    const { pos: P, nrm: N } = this, i = a * 3, j = b * 3, k = c * 3, ux = P[k] - P[i], uy = P[k + 1] - P[i + 1], uz = P[k + 2] - P[i + 2], vx = P[j] - P[i], vy = P[j + 1] - P[i + 1], vz = P[j + 2] - P[i + 2];
    const out = (uy * vz - uz * vy) * (N[i] + N[j] + N[k]) + (uz * vx - ux * vz) * (N[i + 1] + N[j + 1] + N[k + 1]) + (ux * vy - uy * vx) * (N[i + 2] + N[j + 2] + N[k + 2]);
    if (out < 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  done() {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nrm), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2)); g.setAttribute('aShade', new BufferAttribute(new Float32Array(this.shade), 1)); for (const [name, [size, all]] of Object.entries(this.more)) g.setAttribute(name, new BufferAttribute(new Float32Array(typeof all === 'function' ? all() : all), size));
    g.setIndex(this.n > 65535 ? new BufferAttribute(new Uint32Array(this.idx), 1) : new BufferAttribute(new Uint16Array(this.idx), 1)); return g;
  }
}

/** Two ways across a direction, turned by `spin`. */
export function across(dir, spin) { const h = Math.abs(dir.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0), x = new Vector3().crossVectors(h, dir).normalize(), z = new Vector3().crossVectors(x, dir).normalize(); return [x.clone().multiplyScalar(Math.cos(spin)).addScaledVector(z, Math.sin(spin)), z.multiplyScalar(Math.cos(spin)).addScaledVector(x, -Math.sin(spin))]; }

const _p = new Vector3(), _n = new Vector3();
/**
 * A round body along `dir`: rows of [t along it, share of `wide`, and where in the picture, if not at t], `sides` round. It closes on its axis where a row's share is 0.
 * The picture runs across the column and back again, so it meets itself without a seam.
 */
export function body(S, at, dir, long, wide, rows, sides, spin, part, pick, shade) {
  const [x, z] = across(dir, spin); let before = null;
  for (let r = 0; r < rows.length; r++) {
    const [t, w, v = t] = rows[r], a = rows[Math.max(0, r - 1)], b = rows[Math.min(rows.length - 1, r + 1)], slope = ((a[1] - b[1]) * wide) / Math.max(1e-6, (b[0] - a[0]) * long), ring = [];
    for (let j = 0; j <= sides; j++) {
      const g = (j / sides) * TAU, c = Math.cos(g), s = Math.sin(g); _n.copy(x).multiplyScalar(c).addScaledVector(z, s);
      _p.copy(at).addScaledVector(dir, long * t).addScaledVector(_n, wide * w); _n.addScaledVector(dir, w ? slope : Math.sign(slope) * 2.5);
      ring.push(S.put(_p, _n, S.u(part, pick, S.round(j, sides)), v, shade));
    }
    if (before) for (let j = 0; j < sides; j++) { if (rows[r - 1][1]) S.tri(before[j], before[j + 1], ring[j]); if (w) S.tri(before[j + 1], ring[j + 1], ring[j]); }
    before = ring;
  }
}

/** A flower of six petals, three outside and three within, or the three valves of an open husk: blades that bend out of one foot. */
function blades(S, u, many, rows, part) {
  const [x, z] = across(u.dir, u.spin), side = new Vector3();
  for (let i = 0; i < many; i++) {
    const inner = many > 3 && i % 2, mid = (i / many) * TAU, size = inner ? 0.95 : 1, pick = (u.rnd * 7.3 + i * 0.37) % 1; let a = -1, b = -1;
    for (let r = 0; r < rows.length; r++) {
      const [t, w, span] = rows[r], round = w * u.wide * (inner ? 0.88 : 1), next = rows[Math.min(rows.length - 1, r + 1)], prev = rows[Math.max(0, r - 1)], slope = ((prev[1] - next[1]) * u.wide) / Math.max(1e-6, (next[0] - prev[0]) * u.long), ids = [];
      for (const e of span ? [-1, 1] : [0]) {
        const g = mid + e * span, c = Math.cos(g), s = Math.sin(g); side.copy(x).multiplyScalar(c).addScaledVector(z, s); _p.copy(u.at).addScaledVector(u.dir, u.long * t * size).addScaledVector(side, round);
        _n.copy(side).addScaledVector(u.dir, slope); ids.push(S.put(_p, _n, S.u(part, pick, (e + 1) / 2), t, u.shade * lerp(0.86, 1, t)));
      }
      if (r) { if (ids.length > 1) { S.tri(a, b, ids[0]); S.tri(b, ids[1], ids[0]); } else S.tri(a, b, ids[0]); }
      a = ids[0]; b = ids[ids.length - 1];
    }
  }
}

export function tube(S, points, radii, sides, part, pick, shade, metres = 0.4) {
  const t = new Vector3(), x = new Vector3(), z = new Vector3(); let before = null, run = 0;
  for (let i = 0; i < points.length; i++) {
    t.subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize(); if (i) run += points[i].distanceTo(points[i - 1]);
    if (!i) x.crossVectors(t, Math.abs(t.x) < 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1)).normalize(); else x.addScaledVector(t, -x.dot(t)).normalize(); z.crossVectors(t, x);
    const ring = [], turn = metres ? (run / metres) % 2 : 0, v = metres ? (turn > 1 ? 2 - turn : turn) : i / (points.length - 1);   // up the column and down again
    for (let j = 0; j <= sides; j++) { const g = (j / sides) * TAU; _n.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(z, Math.sin(g)); _p.copy(points[i]).addScaledVector(_n, radii[i]); ring.push(S.put(_p, _n, S.u(part, pick, S.round(j, sides)), v, shade)); }
    if (before) for (let j = 0; j < sides; j++) { S.tri(before[j], ring[j], before[j + 1]); S.tri(before[j + 1], ring[j], ring[j + 1]); }
    before = ring;
  }
}

const DROP = [[0, 0], [0.42, 1], [1, 0]]; // (a flower, a bud or a pod from far off)
const BRUSH = [[0, 0.28], [1, 1]];        // (a tube that flares into its anthers: many together make a flat brush)

/** `share`: of the flowers the far level has; `close`: that level from nearer by, as a phone sees it, with its bracts and every branch. */
function drawStalk(plan, map, rung, share = 1, close = false) {
  const S = new Shape(map), { k, axis, thick, units, twigs, bracts, H } = plan;
  // the axis, 8 cm down into the leaves; its turning points in the picture fall on rings
  const rows = [Math.max(9, Math.ceil(H / 0.13)), 5, 3][rung], T = Array.from({ length: rows + 1 }, (_, i) => i / rows), foot = axis(0); foot.y = -0.08;
  tube(S, [foot, ...T.slice(1).map(axis)], T.map(thick), [9, 6, 4][rung], k.bark, 0, 0.9, rung ? 0 : (H / rows) * 3);
  const tip = axis(1); body(S, tip, new Vector3(0, 1, 0), k.thin * 3, k.thin, [[0, 1], [1, 0]], [6, 4, 3][rung], 0, k.bark, 0, 0.95);
  for (const [i, w] of twigs.entries()) {
    if (rung === 2 && !close && (w.order || w.from.distanceTo(w.to) < 0.05)) continue;
    const bent = (t) => w.from.clone().multiplyScalar((1 - t) ** 2).addScaledVector(w.mid, 2 * t * (1 - t)).addScaledVector(w.to, t * t).addScaledVector(w.mid.clone().multiplyScalar(2).sub(w.from).sub(w.to), t * (1 - t)); // (through its middle)
    if (k.fork && !w.order && rung < 2) tube(S, (rung ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map(bent), (rung ? [1.25, 1, 0.7] : [1.35, 1.1, 0.95, 0.8, 0.7]).map((f) => w.r * f), rung ? 3 : 5, k.bark, 0, 0.8, 0);
    else if (rung || w.order) tube(S, [w.from, w.to], [w.r, w.r * (w.order ? 0.8 : 0.6)], 3, k.bark, 0, 0.8, 0); else tube(S, [w.from, w.mid, w.to], [w.r * 1.25, w.r, w.r * 0.7], 4, k.bark, (i * 0.618) % 1, 0.8, 0);
    if (k.stubs && !rung) body(S, w.to, w.to.clone().sub(w.from).normalize(), w.r * 1.4, w.r * 0.95, [[0, 0.74], [1, 0]], 4, 0, k.bark, 0, 0.8);
  }
  for (const [i, u] of units.entries()) {
    if (rung === 2 && (i % 5 > 1 || ((i + 1) * 0.618034) % 1 > share)) continue; // two of five, larger in return
    const far = rung === 2 ? (close ? 1.9 : 1.5) / Math.sqrt(share) : rung ? 1.06 : 1, within = u.part === 'bell' && k.flower !== 'tube' && u.shade < 0.7; // (behind the others a flower is a mere body)
    if (rung || within) { body(S, u.at, u.dir, u.long * (rung === 2 ? 1.2 : 1), u.wide * far, u.part === 'bell' && k.flower === 'tube' ? BRUSH : DROP, rung < 2 && u.part !== 'bud' ? 4 : 3, u.spin, u.part === 'bell' ? 'petal' : u.part, u.rnd, u.shade * (u.part === 'bell' ? 0.95 : 1)); continue; }
    if (!k.fork) tube(S, [u.from, u.at.clone().addScaledVector(u.dir, u.long * 0.04)], [0.0011 + k.long * 0.012, 0.0013 + k.long * 0.018], 3, k.bark, 0, u.shade, 0);
    if (u.part === 'bell' && k.flower === 'tube') body(S, u.at, u.dir, u.long, u.wide, BRUSH, 5, u.spin, 'petal', u.rnd, u.shade);
    else if (u.part === 'bell') {
      const g = u.gape, bend = clamp((g - 0.8) / 0.8); // (a wide mouth turns its petals' ends out)
      blades(S, u, 6, [[0, 0.2, 0.7], [0.3, 0.86, 0.66], [0.7 - 0.06 * bend, lerp(0.98, g, 0.35), 0.58], [1 - 0.1 * bend, g, 0]], 'petal');
      if (g > 0.85) body(S, u.at, u.dir, u.long * 0.62, u.wide * 0.26, [[0.1, 1], [1, 0]], 3, u.spin, 'pod', 0.5, u.shade * 0.8);
    } else if (u.part === 'husk') blades(S, u, 3, [[0, 0.3, 1], [0.42, 0.95, 0.92], [0.78, lerp(0.8, u.gape, 0.7), 0.66], [1, u.gape * 1.15, 0]], 'husk');
    else if (u.part === 'bud') body(S, u.at, u.dir, u.long, u.wide, [[0, 0.3], [0.3, 0.95], [0.68, 0.78], [1, 0]], 5, u.spin, 'bud', u.rnd, u.shade);
    else body(S, u.at, u.dir, u.long, u.wide, [[0, 0.34], [0.16, 0.8], [0.5, 1], [0.82, 0.78], [0.95, 0.24], [1, 0]], 6, u.spin, 'pod', u.rnd, u.shade);
  }
  if (rung < 2 || close) for (const b of bracts) {
    const w = new Vector3().crossVectors(b.dir, b.out).normalize(), at = (t, e, off) => _p.copy(b.at).addScaledVector(b.dir, b.long * t).addScaledVector(b.out, off * b.long).addScaledVector(w, e * b.wide), row = (t, wide, off) => [-1, 1].map((e) => S.put(at(t, e * wide, off), _n.copy(b.out).addScaledVector(w, e * 0.5), S.u('bract', 0.5, (e + 1) / 2), t, 0.9));
    if (close) { const a = row(0, 1, 0), e = S.put(at(1, 0, 0.12), b.out, S.u('bract', 0.5, 0.5), 1, 0.95); S.tri(a[0], e, a[1]); continue; }
    const a = row(0, 1, 0), m = row(0.45, 0.72, 0.03), e = S.put(at(1, 0, 0.12), b.out, S.u('bract', 0.5, 0.5), 1, 0.95); S.tri(a[0], m[0], a[1]); S.tri(a[1], m[0], m[1]); S.tri(m[0], e, m[1]);
  }
  return S.done();
}
