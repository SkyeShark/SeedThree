// Ferns that cover the ground: no fountain on a crown, but a root that creeps under the litter and sends up its fronds one by one or a few together.
//
// The root runs out from the middle of the patch, winds, forks and has a node every hand's breadth; it keeps clear of its own older parts, so the ground is filled
// in loose rows, denser in the middle and open at the edge, where its growing tips are young and their fronds shorter. Whatever rises at a node leans to the light,
// a little away from the crowd, and each its own way.
//
// A frond is a midrib that bends by its own weight (fern-frond.js). Its leaflets are feathers themselves, or broad blades: each is one picture, cut out by its own
// outline and bent along its midrib: it leaves the frond at the angle its place has (the lowest look back, the last ones forward), swings toward the frond's
// tip, hangs, turns its face to the light, arches across and twists a little. No two are alike.
//
// Room: a frond that would cut through one that stands there already looks for another way past it, and a leaflet that still would is lifted over or let down under it.
//
// Two steps, as with the other fern: planPatch works out every frond and leaflet once from the seed, fern.js draws a rung from it: near, a leaflet is cut out along
// three heights and arched across; at the middle rung along two; at the far one each is a single triangle with a leaflet drawn out to fill it.
//
// The pictures (`leaflets`) are cells of one atlas: { uv, widthRatio, foot, rim, hull }, the leaflet's midrib running straight up from its foot, the side of the frond's
// tip to the right; `rim` and `hull` are [v, left, right], the outline the mesh is cut along (scripts/texture/fern_feathers.py prints all of them).

import { Vector3 } from 'three/webgpu';
import { Floor, RAD, STEPS, UP, at, clamp, layFrond, lerp, smooth, spot } from './fern-frond.js';
import { Rng } from './rng.js';

const DEFAULTS = {
  patch: { wide: 1, dense: 33, tuft: [1, 3] },   // how wide the patch is (m), fronds on a square metre, how many rise together from one node
  clusterSize: 0.46,     // how long the fronds are (m), stalk and all
  clusterSizeVar: 0.18,  // how unlike one another: in length, lean, arch, bow
  downAngle: 20,         // how far they lean where they leave the ground (deg from upright)
  downAngleV: 9,
  blade: { curl: 60 },   // how far a level one bends over on its way (deg)
  nod: null,             // [where, over how much of it]: it bends over at one place, a blade on a stiff stalk; else more and more toward its end
  fan: 42,               // how far the fronds of one node turn from one another (deg)
  toLight: 0.6,          // how much all of them lean the same way
  stalk: 0.2,            // the share of a frond that is bare stalk
  stout: 0.6,            // how thick it is, against a Christmas fern's wiry one
  tip: [0.075, 0.09],    // the last piece, where the leaflets have grown together, as a share of the frond
  pairs: 21,             // leaflets on either side
  opposite: 0.2,         // how far one side is ahead of the other, in steps (0 opposite, 0.5 alternate)
  reach: 0.17,           // the longest leaflets, as a share of the frond
  form: [[0, 0.5], [0.3, 1], [1, 0.1]],     // how long they are from the lowest pair (0) to the last (1)
  angles: [[0, 100], [0.5, 85], [1, 50]],   // the angle between them and the way to the frond's tip (deg)
  spaced: [[0, 1], [1, 0.3]],               // how far apart, along the count of them
  broad: 1,              // how wide a leaflet is, against its picture
  closed: 1.08,          // ... and against the room it has: 1 they just touch
  faceUp: 0.55,          // how far leaflets turn their faces to the light
  rise: [8, -4],         // how far they stand up out of the frond's plane, below and at its end (deg)
  hang: 0.3,             // how much a leaflet bends down along its length
  sickle: 16,            // ... and how far it bends toward the frond's tip (deg)
  fold: 11,              // how far its two halves slope away from its midrib (deg)
  wave: 0,               // how far its margin goes up and down, as a share of its width
  wing: null,            // [from, to]: a narrow blade beside the midrib between the upper leaflets, so wide at its beginning and where the joined top begins (m)
  beads: 0,              // stiff brown stalks of beads, the fertile fronds: so many to a green one
  below: 0,              // up to here along the leafy part the leaflets wear the pictures of the lowest ones (`low`)
  small: 0.42,           // leaflets shorter than this share of the longest wear the pictures of small ones, ...
  tiny: 0.2,             // ... and shorter than this, those of the least
  year: { young: 0, fading: 0, straw: 0 },   // the share of the fronds that are still unrolling, that are fading, and that are dead (and `beads`: how many bead stalks against the usual)
  curl: { coil: 0.0075, stalk: 0.0016 },     // the radius of a young one's coil, and of its stalk (m), on a frond of half a metre
  loss: 1,               // how many leaflets the dead ones have lost
  sway: 0.16, ground: 0, size: 1, leaflets: null,
};

/** A value read off a line through [x, y] pairs. */
const through = (list, x) => { let i = 1; while (i < list.length - 1 && list[i][0] < x) i++; const [a, p] = list[i - 1], [b, q] = list[i]; return p + (q - p) * clamp((x - a) / (b - a || 1), 0, 1); };

/**
 * Where a creeping root sends up its fronds: { x, z, out: 0 the middle .. 1 the edge, way: how the root runs there, many: how many fronds }.
 * @param wide, dense, tuft  see DEFAULTS.patch
 */
export function rootOf({ wide, dense, tuft }, size, rng) {
  const R = (wide / 2) * size, fronds = Math.max(1, Math.round(dense * Math.PI * R * R)), [few, most] = tuft, want = Math.max(1, Math.round(fronds / ((few + most) / 2))), turn = [rng.range(0, 7), rng.range(0, 7)];
  const edge = (az) => R * (0.9 + 0.11 * Math.sin(2 * az + turn[0]) + 0.08 * Math.sin(3 * az + turn[1])), clear = R * Math.sqrt(Math.PI / want) * 0.62;
  const node = (x, z, way) => { const r = Math.hypot(x, z); return { x, z, way, out: Math.min(1, r / edge(Math.atan2(z, x))) }; }, nodes = [node(rng.vary(0, R * 0.12), rng.vary(0, R * 0.12), rng.range(0, 7))];
  const free = (x, z, room) => nodes.every((n) => Math.hypot(n.x - x, n.z - z) > room);
  let tips = [0, 1, 2].map((k) => ({ from: nodes[0], way: nodes[0].way + k * 2.1 + rng.vary(0, 0.5) }));
  for (let left = want * 30; nodes.length < want && left > 0; left--) {
    if (!tips.length) { const from = nodes[Math.floor(rng.next() * nodes.length)]; tips.push({ from, way: rng.range(0, 7) }); }   // (an old part of the root buds again)
    const tip = tips.shift(); let next = null;
    for (let k = 0; k < 6 && !next; k++) {
      const way = tip.way + rng.vary(0, 0.45 + 0.35 * k), step = clear * rng.range(1.05, 1.6), x = tip.from.x + Math.cos(way) * step, z = tip.from.z + Math.sin(way) * step, n = node(x, z, way);
      if (n.out < 1 && free(x, z, clear * (0.88 + 0.45 * n.out ** 2))) next = n;
    }
    if (!next) continue;
    nodes.push(next); tips.push({ from: next, way: next.way });
    if (rng.next() < 0.45) tips.push({ from: next, way: next.way + (rng.next() < 0.5 ? -1 : 1) * rng.range(0.6, 1.3) });
  }
  const left = nodes.map((n) => { n.many = clamp(Math.round(lerp(most, few, 0.75 * n.out ** 1.5 + 0.25 * rng.next()) + rng.vary(0, 0.8)), few, most); return n; });
  for (let more = fronds - left.reduce((a, n) => a + n.many, 0), k = 0; more && k < fronds * 40; k++) { const n = left[Math.floor(rng.next() * left.length)], way = Math.sign(more); if (n.many + way >= Math.min(few, 1) && n.many + way <= most + Math.floor(k / (fronds * 8))) { n.many += way; more -= way; } }   // (here one more, there one less, until there are as many as asked for)
  return nodes;
}

/** The fronds that rise at one node: which way, how long, how far each leans, arches, bows and turns, and what the year has done to it. */
function tuftOf(node, c, light, rng) {
  const unlike = c.clusterSizeVar / 0.18, vary = (x) => rng.vary(0, x * unlike), { young = 0, fading = 0, straw = 0 } = c.year ?? {}, own = rng.range(0.88, 1.1);
  const n = node.many, any = rng.range(0, 7), free = 0.3 + 0.6 * rng.next();
  const face = Math.atan2(c.toLight * Math.sin(light) + 0.75 * node.out * Math.sin(Math.atan2(node.z, node.x)) + free * Math.sin(any), c.toLight * Math.cos(light) + 0.75 * node.out * Math.cos(Math.atan2(node.z, node.x)) + free * Math.cos(any));
  return Array.from({ length: n }, (_, i) => {
    const spread = n > 1 ? (2 * i) / (n - 1) - 1 : 0, year = rng.next(), april = rng.next(), state = year < straw ? 2 : year < straw + fading ? 1 : 0, dead = state === 2, off = vary(1);
    const length = c.clusterSize * c.size ** 0.8 * own * (1 - 0.3 * node.out ** 2 * rng.next()) * (i ? 0.95 - 0.12 * Math.abs(spread) : 1) * Math.max(0.45, 1 + vary(c.clusterSizeVar)), tall = rng.next(), early = young && april >= young ? 0.62 : 1, lean = c.downAngle * (0.75 + 0.45 * Math.abs(spread)) + vary(c.downAngleV), arch = (c.blade?.curl ?? 60) * Math.max(0.15, 1 + vary(0.4));
    const az = face + spread * c.fan * RAD + rng.vary(0, 14 * RAD), r = 0.004 * Math.sqrt(n);
    return {
      node, a: 0.5, rooted: true, fertile: 0, state, unrolled: april < young ? 0.1 + 0.68 * tall ** 1.7 : 1, limp: dead ? 2.4 : state ? 1.4 : 1, top: new Vector3(node.x + Math.cos(az) * r, c.ground, node.z + Math.sin(az) * r), thick: 0, az, length: length * early,
      lean: Math.max(2, lean + (dead ? 34 : state * 9)), arch: arch * (dead ? 1.9 : 1 + 0.25 * state), bow: vary(24) + off * 6, wave: vary(8), roll: vary(9), twist: vary(20), kind: rng.next(), rake: rng.vary(0, 6),
      order: (dead ? 10 : 0) + (1 - node.out) * 2 + 0.5 * rng.next() - 0.6 * Math.abs(spread),
    };
  });
}

/** The leaflets of a frond as it has been laid. `dice`: its own chances, the same whichever way it leans in the end; `every`: only every manieth pair, to try a way out. */
export function feathersOf(frond, id, w, c, dice, every = 1) {
  const { L, bare, tip, rings, tone, anchor } = frond, cells = c.leaflets, end = L - tip, out = [], dead = w.state === 2, { pairs, places } = w, longest = c.reach * L * (0.92 + 0.16 * dice[0]) * (dead ? 0.86 : 1), first = dice[1] < 0.5 ? 1 : -1;
  const set = [cells.green, cells.fading, cells.straw][w.state] ?? cells.green, small = [cells.small, cells.fading, cells.straw][w.state] ?? set, tiny = [cells.tiny, cells.fading, cells.straw][w.state] ?? small, tile = (dice[2] < 0.6 ? 1 : -1) * lerp(5, 11, dice[3]);
  const mid = (s) => {                                         // a place on the midrib as the near rung draws it, straight from ring to ring, so that the leaflets stand on it
    let i = 0; while (i < rings.length - 2 && rings[i + 1] < s) i++;
    const A = at(frond, rings[i], _a), B = at(frond, rings[i + 1], _b), C = at(frond, s, _c); C.p.lerpVectors(A.p, B.p, clamp((s - rings[i]) / (rings[i + 1] - rings[i]), 0, 1)); return C;
  };
  for (let k = 0; k < pairs; k += every) for (const sd of [1, -1]) {
    const r = dice.slice(4 + (k * 2 + (sd > 0 ? 0 : 1)) * 9), space = places[k + 1] - places[k], t = clamp((places[k] + places[k + 1]) / 2 + (sd * first * c.opposite * 0.5 + (r[0] - 0.5) * 0.22) * space, 0, 1), s = lerp(bare, end, t);
    if (dead && r[8] < 0.12 * c.loss) continue;
    const share = through(c.form, t), size = longest * share * (0.93 + 0.14 * r[1]), of = share < c.tiny ? tiny : share < c.small ? small : !w.state && t < c.below && cells.low ? cells.low : set, x = r[2] < 0.72 ? w.kind : r[3];
    out.push(featherOf(mid(s), {
      k, sd, t, size, cell: of[Math.floor(x * 0.9999 * of.length)], step: space * (end - bare), angle: through(c.angles, t) + w.rake + (r[4] - 0.5) * (dead ? 44 : 8), rise: lerp(c.rise[0], c.rise[1], t) + (r[5] - 0.5) * (dead ? 50 : 10),
      roll: tile + (r[6] - 0.5) * (dead ? 90 : 12), hang: c.hang * (0.6 + 0.8 * r[7]) * w.limp, sickle: c.sickle * (0.5 + r[3]) * (dead ? 2 : 1), fold: c.fold * (0.5 + r[5]) * (dead ? 3 : 1), twist: (r[6] - 0.5) * (dead ? 130 : 26), wave: c.wave ? c.wave * (0.6 + 0.8 * r[1]) * (r[2] < 0.5 ? 1 : -1) * (dead ? 2.5 : 1) : 0,
      radius: frond.radius(s), sway: frond.sway(s), thick: clamp(tone + (r[1] - 0.5) * 0.16 + 0.06 * t, 0.4, 1), state: w.state, frond: id, anchor,
    }, c));
  }
  const f = mid(c.wing ? end : end - tip * 0.12); out.push(featherOf(f, { k: pairs, ...(c.wing ? { path: frond, from: end } : null), sd: 1, t: 1, size: tip * (c.wing ? 1 : 1.12), cell: cells.tips[w.state], step: 0, angle: 0, rise: 0, roll: 0, hang: 0.4 * w.limp, sickle: 0, fold: 6, twist: 0, radius: 0, sway: frond.sway(L), thick: tone, state: w.state, frond: id, anchor, tip: true }, c));
  return out;
}

/**
 * April: a frond still coming up, `unrolled` so far (0 just out of the soil .. 1): a downy stalk that ends in a coil, each turn against the one before it, and below the
 * coil the first leaflets, small, folded and laid forward. { rings, anchor, scales } as fern.js draws the Christmas fern's, and `leaflets`.
 */
function curlOf(w, id, c, rng) {
  const { az, unrolled: u, length } = w, h = new Vector3(Math.cos(az), 0, Math.sin(az)), S = new Vector3(-Math.sin(az), 0, Math.cos(az)), lean = w.lean * 0.5 * RAD, bend = rng.range(-12, 16) * RAD, high = length * lerp(0.1, 0.72, u), r0 = c.curl.stalk * Math.sqrt(length / 0.5), R = c.curl.coil * lerp(1, 0.62, u) * rng.range(0.85, 1.15) * Math.sqrt(length / 0.5);
  const p = new Vector3(w.top.x, c.ground - 0.01, w.top.z), rings = [], STALK = 7, turns = rng.range(9.5, 12.5), tone = clamp(0.8 + rng.vary(0, 0.1), 0.5, 1), anchor = [p.x + 4 * h.x, 0, p.z + 4 * h.z], leaflets = [], dice = () => Array.from({ length: 6 }, () => rng.next());
  const add = (a, r, v, coiled) => { const t = h.clone().multiplyScalar(Math.sin(a)).addScaledVector(UP, Math.cos(a)); rings.push({ p: p.clone(), t, n: new Vector3().crossVectors(t, S), s: S, r, v, coiled }); return t; };
  for (let j = 0; j <= STALK; j++) { const g = j / STALK, t = add(lean + bend * g * g, lerp(r0, r0 * 0.75, g) + (0.4 * R - r0 * 0.75) * smooth(0.82, 1, g), g, false); if (j < STALK) p.addScaledVector(t, high / STALK); }
  for (let phi = 0; phi < turns;) { const step = phi < 6.3 ? 0.6 : 0.8, rho = R * Math.exp(-0.14 * phi); p.addScaledVector(add(lean + bend - phi, 0.4 * rho, phi / turns, true), rho * step); phi += step; }
  const pairs = Math.round(c.pairs * 0.7 * u), from = clamp(c.stalk * 1.6, 0.34, 0.74);
  if (c.leaflets) for (let k = 0; k < pairs; k++) for (const sd of [1, -1]) {
    const g = lerp(from, 0.97, (k + 0.5 + sd * 0.15) / pairs), x = g * STALK, i = Math.min(STALK - 1, Math.floor(x)), A = rings[i], B = rings[i + 1], r = dice(), open = smooth(1.02, 0.5, g) * u, at = through(c.form, (g - from) * u * 1.1);
    const f = { p: A.p.clone().lerp(B.p, x - i), t: A.t.clone().lerp(B.t, x - i).normalize(), n: A.n.clone().negate(), s: S.clone() }, size = c.reach * length * at * lerp(0.2, 0.68, open) * (0.45 + 0.55 * u) * (0.85 + 0.3 * r[0]), set = c.leaflets.small ?? c.leaflets.green;
    leaflets.push(featherOf(f, { k, sd, t: g, size, cell: set[Math.floor(r[1] * 0.9999 * set.length)], step: size * 0.3, angle: lerp(26, 74, open) + (r[2] - 0.5) * 16, rise: lerp(34, 8, open) + (r[3] - 0.5) * 14, roll: (r[4] - 0.5) * 20, hang: 0.1, sickle: lerp(34, 12, open), fold: -lerp(42, 12, open), twist: 0, radius: lerp(A.r, B.r, x - i), sway: 0.03 * g, thick: tone, state: 0, frond: id, anchor }, c));
  }
  return { rings, anchor, scales: [], leaflets };
}
const _a = spot(), _b = spot(), _c = spot(), d = new Vector3(), n = new Vector3(), e = new Vector3(), q = new Vector3();
/**
 * One leaflet: where its foot stands and how it leaves (d along it, n out of its face, e across it to the side of the frond's tip), and how it bends from there:
 * `lean` is how far it has swung aside and hangs at its tip. featherAt() says where any place of its picture lies.
 */
function featherOf(f, l, c) {
  const { cell, size, sd } = l, fv = cell.foot[1], h = size / (1 - fv), natural = h * cell.widthRatio * c.broad, angle = l.angle * RAD, rise = l.rise * RAD;
  if (l.tip) d.copy(f.t);
  else d.copy(f.t).multiplyScalar(Math.cos(angle)).addScaledVector(f.s, sd * Math.sin(angle)).multiplyScalar(Math.cos(rise)).addScaledVector(f.n, Math.sin(rise));
  n.copy(f.n).addScaledVector(d, -f.n.dot(d)).normalize(); e.crossVectors(n, d); if (!l.tip && e.dot(f.t) < 0) e.negate();
  if (!l.tip) {
    q.set(0, 1, 0).addScaledVector(d, -d.y);                    // its face turns to the light about its own length ...
    if (q.lengthSq() > 0.02) { q.normalize(); const full = Math.acos(clamp(n.dot(q), -1, 1)), turn = Math.min(full * c.faceUp, 42 * RAD); if (full > 0.02) n.multiplyScalar(Math.sin(full - turn) / Math.sin(full)).addScaledVector(q, Math.sin(turn) / Math.sin(full)).normalize(); }
    e.crossVectors(n, d); if (e.dot(f.t) < 0) e.negate();
    const roll = l.roll * RAD, ca = Math.cos(roll), sa = Math.sin(roll); q.copy(n).multiplyScalar(ca).addScaledVector(e, sa); e.multiplyScalar(ca).addScaledVector(n, -sa); n.copy(q);   // ... and one edge lies over its neighbour
  }
  const foot = f.p.clone().addScaledVector(f.s, l.tip ? 0 : sd * (l.radius * 0.6 - Math.min(0.0016, size * 0.016))).addScaledVector(f.n, l.radius * (l.tip ? 0.35 : -0.1)),   // (its lowest lobes reach under the midrib)
    side = Math.tan(l.sickle * RAD), down = l.hang;
  return {
    ...l, h, size, w: l.tip ? natural : natural * clamp((l.step * c.closed) / (0.86 * natural), 0.82, 1.25), foot: foot.toArray(), d: d.toArray(), n: n.toArray(), e: e.toArray(), fu: cell.foot[0], fv, feather: true,
    lean: [e.x * side + d.x * d.y * down, e.y * side - (1 - d.y * d.y) * down, e.z * side + d.z * d.y * down],            // (the way down, less what lies along it)
  };
}

const _p = new Float64Array(15);
/** Where a place of a leaflet's picture lies: [x, y, z, and the way its face looks there], from how far up (`v`) and across (`u`) the picture. `wide`: drawn so much wider. */
export function featherAt(l, v, u, wide = 1, out = _p) {
  if (l.path) return onFrond(l, v, u, wide, out);
  const s = (v - l.fv) / (1 - l.fv), g = Math.max(0, s), [dx, dy, dz] = l.d, [ax, ay, az] = l.lean, H = l.size;
  let Dx = dx + ax * g, Dy = dy + ay * g, Dz = dz + az * g; const m = Math.hypot(Dx, Dy, Dz); Dx /= m; Dy /= m; Dz /= m;
  let [nx, ny, nz] = l.n; let k = nx * Dx + ny * Dy + nz * Dz; nx -= k * Dx; ny -= k * Dy; nz -= k * Dz; k = Math.hypot(nx, ny, nz); nx /= k; ny /= k; nz /= k;
  let [ex, ey, ez] = l.e; k = ex * Dx + ey * Dy + ez * Dz; ex -= k * Dx; ey -= k * Dy; ez -= k * Dz; k = ex * nx + ey * ny + ez * nz; ex -= k * nx; ey -= k * ny; ez -= k * nz; k = Math.hypot(ex, ey, ez); ex /= k; ey /= k; ez /= k;
  if (l.twist && g) { const a = l.twist * RAD * g, ca = Math.cos(a), sa = Math.sin(a), x = nx * ca + ex * sa, y = ny * ca + ey * sa, z = nz * ca + ez * sa; ex = ex * ca - nx * sa; ey = ey * ca - ny * sa; ez = ez * ca - nz * sa; nx = x; ny = y; nz = z; }
  const off = (u - l.fu) * l.w * wide, fold = l.fold * RAD, cf = Math.cos(fold), sf = Math.sin(fold), side = Math.sign(off), b = (g * g) / 2;
  out[0] = l.foot[0] + H * (dx * s + ax * b) + ex * off * cf - nx * Math.abs(off) * sf; out[1] = l.foot[1] + H * (dy * s + ay * b) + ey * off * cf - ny * Math.abs(off) * sf; out[2] = l.foot[2] + H * (dz * s + az * b) + ez * off * cf - nz * Math.abs(off) * sf;
  out[3] = nx * cf + ex * side * sf; out[4] = ny * cf + ey * side * sf; out[5] = nz * cf + ez * side * sf; return out;
}

const _s = spot();
/** ... of the joined top of a frond: it bends as the midrib it grows on bends, and its lobes hang to both sides. */
function onFrond(l, v, u, wide, out) {
  const { p, t, n: N } = at(l.path, l.from + ((v - l.fv) / (1 - l.fv)) * l.size, _s), off = (u - l.fu) * l.w * wide, x = Math.abs(off), side = Math.sign(off), fold = l.fold * RAD, sf = Math.sin(fold), cf = Math.cos(fold), sag = (l.hang * x * x) / l.w, ex = N.y * t.z - N.z * t.y, ey = N.z * t.x - N.x * t.z, ez = N.x * t.y - N.y * t.x;
  out[0] = p.x + ex * off * cf - N.x * x * sf; out[1] = p.y + ey * off * cf - N.y * x * sf - sag; out[2] = p.z + ez * off * cf - N.z * x * sf; const a = sf + (2 * l.hang * x) / l.w;
  out[3] = N.x + ex * side * a; out[4] = N.y + ey * side * a; out[5] = N.z + ez * side * a; const m = Math.hypot(out[3], out[4], out[5]); out[3] /= m; out[4] /= m; out[5] /= m; return out;
}

// ---- room for one another ----------------------------------------------------------------------------------------

const CELL = 0.05, LINES = [[5, 6], [6, 4], [0, 2], [2, 4], [1, 3], [3, 4]], FACES = [[0, 1, 3], [0, 3, 2], [2, 3, 4]];   // (a leaflet as lines and faces: 0, 1 its foot's width; 2, 3 half-way; 4 its tip; 5, 6 its midrib)
export const bounds = (s) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < s.p.length; i++) { const v = s.p[i], k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } return Object.assign(s, { lo, hi }); };
function leafShape(l) {
  const p = new Float64Array(21), [v0, a0, b0] = l.cell.hull[0], [v1, a1, b1] = l.cell.hull.at(-1), put = (i, v, u) => { const o = featherAt(l, v, u); p[i * 3] = o[0]; p[i * 3 + 1] = o[1]; p[i * 3 + 2] = o[2]; };
  put(0, v0, lerp(a0, l.fu, 0.12)); put(1, v0, lerp(b0, l.fu, 0.12)); put(2, v1, lerp(a1, l.fu, 0.12)); put(3, v1, lerp(b1, l.fu, 0.12)); put(4, 1, l.fu); put(5, l.fv + 0.03, l.fu); put(6, v1, l.fu); return bounds({ p, lines: LINES, faces: FACES, frond: l.frond });
}
const stalkShapes = (frond, id) => Array.from({ length: STEPS / 5 }, (_, k) => bounds({ p: Float64Array.from(frond.P.slice(k * 5, k * 5 + 6).flatMap((v) => v.toArray())), lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]], faces: [], frond: id }));

/** How many of a's lines go through b's faces. */
function pierced(a, b) {
  let count = 0; const A = a.p, B = b.p;
  for (const [i, j, k] of b.faces) {
    const x = B[i * 3], y = B[i * 3 + 1], z = B[i * 3 + 2], ux = B[j * 3] - x, uy = B[j * 3 + 1] - y, uz = B[j * 3 + 2] - z, vx = B[k * 3] - x, vy = B[k * 3 + 1] - y, vz = B[k * 3 + 2] - z, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nn = nx * nx + ny * ny + nz * nz;
    if (nn < 1e-16) continue;
    for (const [g, h] of a.lines) {
      const px = A[g * 3] - x, py = A[g * 3 + 1] - y, pz = A[g * 3 + 2] - z, qx = A[h * 3] - x, qy = A[h * 3 + 1] - y, qz = A[h * 3 + 2] - z, s = px * nx + py * ny + pz * nz, t = qx * nx + qy * ny + qz * nz; if (s * t >= 0) continue;
      const m = s / (s - t), X = px + (qx - px) * m, Y = py + (qy - py) * m, Z = pz + (qz - pz) * m;                  // where it goes through the plane; inside the triangle?
      const c1 = ((uy * Z - uz * Y) * nx + (uz * X - ux * Z) * ny + (ux * Y - uy * X) * nz) / nn, c2 = ((Y * vz - Z * vy) * nx + (Z * vx - X * vz) * ny + (X * vy - Y * vx) * nz) / nn;
      if (c1 >= 0 && c2 >= 0 && c1 + c2 <= 1) count++;
    }
  }
  return count;
}

/** What stands in the air already, leaflet by leaflet and stalk by stalk, in cells of five centimetres. */
export class Room {
  constructor() { this.cells = new Map(); this.turn = 0; }
  each({ lo, hi }, visit) { for (let i = Math.floor(lo[0] / CELL); i <= hi[0] / CELL; i++) for (let j = Math.floor(lo[1] / CELL); j <= hi[1] / CELL; j++) for (let k = Math.floor(lo[2] / CELL); k <= hi[2] / CELL; k++) if (visit(((i + 512) * 1024 + j + 512) * 1024 + k + 512) === false) return; }
  add(s) { s.seen = 0; this.each(s, (key) => { const here = this.cells.get(key); if (here) here.push(s); else this.cells.set(key, [s]); }); }
  /** How often `s` cuts what stands there, or is cut by it; not counted beyond `enough`. */
  cuts(s, enough = Infinity) {
    const turn = ++this.turn, { lo, hi } = s; let count = 0;
    this.each(s, (key) => {
      for (const t of this.cells.get(key) ?? []) {
        if (t.seen === turn || t.frond === s.frond) continue; t.seen = turn;
        if (t.lo[0] > hi[0] || t.hi[0] < lo[0] || t.lo[1] > hi[1] || t.hi[1] < lo[1] || t.lo[2] > hi[2] || t.hi[2] < lo[2]) continue;
        count += pierced(s, t) + pierced(t, s); if (count >= enough) return false;
      }
    });
    return count;
  }
}

const WAYS = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.4, -1.4, 1.9], LIFTS = [0, 9, -9, 18, -18, 28, -28, 40];

/**
 * Every frond and leaflet of one patch.
 * @param {object} cfg  the species' foliage values (see DEFAULTS), with `patch`
 * @returns {{ fronds, leaflets, crooks, crowns, cells, middle, ground, nodes }}
 */
export function planPatch(cfg, rng) {
  const c = { ...DEFAULTS, ...cfg, patch: { ...DEFAULTS.patch, ...cfg.patch } }, floor = new Floor(c.ground), room = new Room(), fronds = [], leaflets = [], light = rng.range(0, 2 * Math.PI), nodes = rootOf(c.patch, c.size ** 0.6, rng);
  const wants = nodes.flatMap((node) => tuftOf(node, c, light, rng)), crooks = []; for (const [i, w] of wants.entries()) w.chances = `${light}:${i}`; wants.sort((a, b) => b.order - a.order);   // (each frond has chances of its own, so that what becomes of one, by the season or a dial, changes no other)
  for (const w of wants) if (w.unrolled < 1) { const curl = curlOf(w, wants.length + crooks.length, c, new Rng(w.chances)); crooks.push(curl); leaflets.push(...curl.leaflets); }
  for (const w of wants) {
    if (w.unrolled < 1) continue;
    const id = fronds.length, own = new Rng(w.chances), form = Math.floor(own.next() * 1e9); w.pairs = Math.max(6, Math.round(c.pairs * (0.45 + (0.55 * w.length) / c.clusterSize)));
    w.places = [0]; for (let k = 0; k < w.pairs; k++) w.places.push(w.places[k] + through(c.spaced, (k + 0.5) / w.pairs)); w.places = w.places.map((v) => v / w.places[w.pairs]);
    const dice = Array.from({ length: 4 + w.pairs * 18 + 9 }, () => own.next()); let best = null;
    for (let k = 0; k < WAYS.length; k++) {                    // the way it wants to go, else a little beside it, and so on
      const way = k ? { ...w, az: w.az + WAYS[k] * own.range(0.8, 1.2), lean: Math.max(2, w.lean + own.vary(0, 8)), arch: w.arch * own.range(0.75, 1.2) } : w, frond = layFrond(way, c, floor, new Rng(form)); let cost = k * 0.35;
      if (c.leaflets) for (const l of feathersOf(frond, id, way, c, dice, 3)) { cost += room.cuts(leafShape(l)); if (best && cost >= best.cost) break; }
      for (const s of stalkShapes(frond, id)) cost += room.cuts(s);
      if (!best || cost < best.cost) best = { cost, frond, way }; if (cost < 0.35 * (k + 1)) break;
    }
    const { frond, way } = best; frond.rings = (c.stalk > 0.3 ? [0, 0.3, 0.55, 0.78, 1] : [0, 0.5, 1]).map((t) => t * frond.bare).concat([0.22, 0.44, 0.64, 0.84, 1].map((t) => lerp(frond.bare, frond.L - frond.tip * 0.75, t))); fronds.push(frond); if (!c.leaflets) continue;
    for (const l of feathersOf(frond, id, way, c, dice)) {
      let one = l, shape = leafShape(l), cut = room.cuts(shape) + under(shape, floor);
      if (cut && !l.tip) for (const lift of LIFTS.slice(1)) {   // over it or under it
        const other = lifted(l, lift), s = leafShape(other), n0 = room.cuts(s, cut) + under(s, floor); if (n0 < cut) { cut = n0; one = other; shape = s; } if (!cut) break;
      }
      one.cut = cut; one.shape = shape; leaflets.push(one); frond.leaflets++;
    }
    for (const l of leaflets) if (l.shape) { room.add(l.shape); for (const [i, j] of [[2, 3], [5, 6], [6, 4], [2, 6], [3, 6]]) { const p = l.shape.p; floor.lay((p[i * 3] + p[j * 3]) / 2, Math.max(p[i * 3 + 1], p[j * 3 + 1]) + 0.003, (p[i * 3 + 2] + p[j * 3 + 2]) / 2); } delete l.shape; }
    for (const s of stalkShapes(frond, id)) room.add(s);
  }
  const middle = new Vector3(0, c.ground, 0); return { fronds, leaflets, crooks, crowns: [], cells: c.leaflets, middle, ground: c.ground, nodes, farWide: c.farWide ?? 1, wing: c.wing, spikes: c.beads && c.leaflets?.beads ? spikesOf(nodes, wants.length * c.beads * (c.year?.beads ?? 1), c, new Rng(`${light}:beads`)) : [] };
}
/** The fertile stalks: where they stand, how high, how the branches of beads are set on them, two by two, the longest below. */
function spikesOf(nodes, many, c, rng) {
  return Array.from({ length: Math.round(many) }, () => {
    const n = nodes[Math.floor(rng.next() * nodes.length)], az = rng.range(0, 7), off = rng.range(0.02, 0.07), high = c.clusterSize * rng.range(0.42, 0.66) * c.size ** 0.8, lean = rng.range(0.01, 0.14), way = rng.range(0, 7), from = rng.range(0.66, 0.73), end = rng.range(0.89, 0.92), pairs = rng.int(5, 8), turn = rng.range(0, 7), foot = [n.x + Math.cos(az) * off, c.ground, n.z + Math.sin(az) * off];
    return { foot, high, dir: [Math.cos(way) * lean, Math.sin(way) * lean], bow: [rng.vary(0, 0.1), rng.vary(0, 0.1)], thick: rng.range(0.0011, 0.0016), from, end, turn, tone: clamp(0.7 + rng.vary(0, 0.2), 0.45, 0.95), anchor: [foot[0] + 4 * Math.cos(way), 0, foot[2] + 4 * Math.sin(way)],
      branches: Array.from({ length: pairs * 2 }, (_, i) => { const g = Math.floor(i / 2) / pairs; return { g: lerp(from, end, g) + rng.vary(0, 0.008), az: turn + (i % 2) * Math.PI + rng.vary(0, 0.7), off: rng.range(0.1, 0.34), long: high * lerp(0.125, 0.075, g) * rng.range(0.8, 1.15), kind: rng.next() < 0.5 ? 0 : 1 }; }) };
  });
}

/** ... whether it runs into the ground, or into what lies on it. */
const under = ({ p }, floor) => { let deep = 0; for (const i of [2, 3, 4, 6]) if (p[i * 3 + 1] < floor.at(p[i * 3], p[i * 3 + 2]) + 0.0015) deep++; return deep; };
/** The same leaflet, its far end lifted by so many degrees about its foot. */
function lifted(l, deg) {
  const a = deg * RAD, ca = Math.cos(a), sa = Math.sin(a), turn = (v) => { const [x, y, z] = v, [ex, ey, ez] = l.e, k = (ex * x + ey * y + ez * z) * (1 - ca), s = facing(l.e, l.d, l.n) ? sa : -sa; return [x * ca + (ey * z - ez * y) * s + ex * k, y * ca + (ez * x - ex * z) * s + ey * k, z * ca + (ex * y - ey * x) * s + ez * k]; };
  return { ...l, d: turn(l.d), n: turn(l.n) };
}

// ---- the mesh ----------------------------------------------------------------------------------------------------

/** Whether across x along looks out of the face: which way round a sheet is wound depends on the side of the frond it stands on. */
const facing = ([ex, ey, ez], [dx, dy, dz], [nx, ny, nz]) => (ey * dz - ez * dy) * nx + (ez * dx - ex * dz) * ny + (ex * dy - ey * dx) * nz > 0;

/** A leaflet's lot, 0 to 1: where a level draws only a share of them, these are spread evenly. */
export const lotOf = (l) => ((l.k * 2 + (l.sd > 0 ? 1 : 0)) * 0.618034 + l.frond * 0.37) % 1;
const WHOLE = [[0, 0, 1], [1, 0, 1]];                       // (a small blunt one without an outline of its own: its whole rectangle)
/**
 * One leaflet's triangles, row by row up its picture. Near, with its midrib and its wavy margins; a joined top with two more lines between midrib and margin; else flat.
 * @param vertex  (x, y, z, nx, ny, nz, u, v, thick, sway, anchor) => its number
 */
export function drawFeather(l, detail, wide, vertex, index) {
  const { cell, fu } = l, [u0, v0, u1, v1] = cell.uv, near = detail === 0, ribbed = near && l.size > 0.024, rows = !cell.hull ? WHOLE : near && l.size > (cell.rim.length > 3 ? 0.04 : 0.066) ? cell.rim : cell.hull, right = l.path ? true : facing(l.e, l.d, l.n);
  const put = (v, u, up = 0) => { const o = featherAt(l, v, u, wide); return vertex(o[0] + o[3] * up, o[1] + o[4] * up, o[2] + o[5] * up, o[3], o[4], o[5], lerp(u0, u1, u), lerp(v0, v1, v), l.thick, l.path ? l.path.sway(Math.min(l.path.L, l.from + v * l.size)) : l.sway, l.anchor); };
  const tri = (a, b, c) => (right ? index.push(a, b, c) : index.push(a, c, b)); let last = null;
  rows.forEach(([v, a, b], k) => {
    const up = ribbed && l.wave && k ? l.wave * l.w * (k % 2 ? 1 : -1) : 0, row = !ribbed || (!last && !l.path) ? [put(v, a), put(v, b)] : l.path ? [put(v, a), put(v, (a + fu) / 2), put(v, fu), put(v, (b + fu) / 2), put(v, b)] : [put(v, a, up), put(v, fu), put(v, b, -up)];
    if (last && row.length > last.length) { tri(last[0], last[1], row[1]); tri(last[0], row[1], row[0]); tri(last[1], row[2], row[1]); }   // (its foot is too narrow to need a midrib)
    else if (last) for (let i = 1; i < row.length; i++) { tri(last[i - 1], last[i], row[i]); tri(last[i - 1], row[i], row[i - 1]); }
    last = row;
  });
  if (rows === WHOLE) return;
  const end = put(1, fu); for (let i = 1; i < last.length; i++) tri(last[i - 1], last[i], end);
}

/** The narrow blade along the midrib between the upper leaflets, which widens into the joined top. */
export function drawWing(plan, detail, vertex, index) {
  const [from, to] = plan.wing, [u0, , u1] = plan.cells.wing.uv; if (detail > 1) return;
  for (const f of plan.fronds) {
    if (f.state === 2) continue; const a = lerp(f.bare, f.L - f.tip, 0.3), b = f.L - f.tip * 0.94, n = detail ? 2 : 4; let last = null;
    for (let i = 0; i <= n; i++) {
      const s = lerp(a, b, i / n), { p, n: N, s: S } = at(f, s, _s), half = lerp(from, to, (i / n) ** 1.6) * f.wide, sag = half * 0.12, row = [-1, 1].map((x) => vertex(p.x + S.x * half * x - N.x * sag, p.y + S.y * half * x - N.y * sag, p.z + S.z * half * x - N.z * sag, N.x, N.y, N.z, x < 0 ? u0 : u1, 0.1 + 0.8 * (i / n), f.tone, f.sway(s), f.anchor));
      if (last) index.push(last[0], row[0], row[1], last[0], row[1], last[1]); last = row;
    }
  }
}

/**
 * The fertile stalks: stiff, straight, and at the upper end branches held close to it, each a double row of beads. Near by a branch is two sheets through one another, farther off
 * one; far away the whole head is two.
 */
export function drawSpikes(plan, detail, vertex, index) {
  const { beads, beadsEnd, deadStalk } = plan.cells, [s0, , s1] = deadStalk.uv, up = new Vector3(), a = new Vector3(), b = new Vector3(), p = new Vector3(), w = new Vector3();
  for (const k of plan.spikes) {
    const T = (g) => up.set(k.dir[0] + k.bow[0] * g, 1, k.dir[1] + k.bow[1] * g).normalize(), place = (g, out) => out.set(k.foot[0] + k.high * (k.dir[0] * g + k.bow[0] * g * g * 0.5), k.foot[1] + k.high * g, k.foot[2] + k.high * (k.dir[1] * g + k.bow[1] * g * g * 0.5)), sway = (g) => 0.05 * g * g;
    const sides = detail ? 3 : 4, rings = detail > 1 ? [-0.04, 0.8] : [-0.04, 0.3, 0.6, 0.97]; let last = null;
    for (const g of rings) {
      place(g, p); T(g); a.set(1, 0, 0).addScaledVector(up, -up.x).normalize(); b.crossVectors(up, a); const r = k.thick * lerp(1, 0.55, g), row = Array.from({ length: sides + 1 }, (_, i) => { const x = (i / sides) * 2 * Math.PI, c = Math.cos(x), s = Math.sin(x); return vertex(p.x + (a.x * c + b.x * s) * r, p.y + (a.y * c + b.y * s) * r, p.z + (a.z * c + b.z * s) * r, a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s, lerp(s0, s1, i / sides), 0.05 + 0.9 * g, k.tone, sway(g), k.anchor); });
      if (last) for (let i = 0; i < sides; i++) index.push(last[i], row[i], last[i + 1], last[i + 1], row[i], row[i + 1]); last = row;
    }
    // a sheet of beads: its foot, the way it grows, the way its face looks
    const sheet = (cell, foot, dir, face, long, g) => {
      const [u0, v0, u1, v1] = cell.uv, wide = long * cell.widthRatio, fu = cell.foot[0], n0 = w.copy(face).addScaledVector(dir, -face.dot(dir)).normalize().clone(), e0 = new Vector3().crossVectors(dir, n0), corner = (u, v) => vertex(foot.x + dir.x * long * v + e0.x * wide * (u - fu), foot.y + dir.y * long * v + e0.y * wide * (u - fu), foot.z + dir.z * long * v + e0.z * wide * (u - fu), n0.x + e0.x * (u - 0.5) * 1.2, n0.y + e0.y * (u - 0.5) * 1.2, n0.z + e0.z * (u - 0.5) * 1.2, lerp(u0, u1, u), lerp(v0, v1, v), k.tone, sway(g), k.anchor), c = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
      index.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    };
    if (detail > 1) { place(k.from, p); const dir = T(0.9).clone(), foot = p.clone(); for (const x of [0, 1]) sheet(beadsEnd, foot, dir, x ? a : b, k.high * (1 - k.from) * 1.06, 0.8); continue; }
    for (const q of k.branches) {
      place(q.g, p); const T0 = T(q.g).clone(), out = new Vector3(Math.cos(q.az), 0, Math.sin(q.az)), dir = T0.clone().multiplyScalar(Math.cos(q.off)).addScaledVector(out, Math.sin(q.off)).normalize(), foot = p.clone().addScaledVector(out, k.thick * 0.6), cell = beads[q.kind]; sheet(cell, foot, dir, out, q.long, q.g); if (!detail) sheet(cell, foot, dir, new Vector3(-out.z, 0, out.x), q.long, q.g);
    }
    place(k.end, p); const dir = T(1).clone(), foot = p.clone(); for (const x of detail ? [0, 1] : [0, 1, 2]) sheet(beadsEnd, foot, dir, new Vector3(Math.cos(k.turn + x * 1.05), 0, Math.sin(k.turn + x * 1.05)), k.high * (1 - k.end) * 1.05, 0.95);
  }
}

/**
 * The far rung: every leaflet one triangle, its foot one side of it, with the picture of a leaflet drawn out to fill it, and as wide as gives it the area of leaf it has
 * near by. So the fronds stay as full and as light as they were, and nothing moves. (The ears far down a stalk are less than a pixel there.)
 * `keep`: the share of the leaflets drawn, the rest so much wider. A plan's `farWide`: how much wider still, where a triangle's fine end is lost between the pixels.
 */
export function drawSpears(plan, keep, vertex, index) {
  const longest = new Map(); for (const l of plan.leaflets) longest.set(l.frond, Math.max(longest.get(l.frond) ?? 0, l.size)); let count = 0;
  for (const l of plan.leaflets) {
    if ((l.t < 0.3 && l.size < longest.get(l.frond) * 0.2) || (!l.tip && lotOf(l) >= keep)) continue; count++;
    if (l.tip || !plan.cells.spears) { drawFeather(l, 2, l.tip ? 1 : keep ** -0.8, vertex, index); continue; }
    const { uv: [u0, v0, u1, v1], cover } = plan.cells.spears[l.state], half = ((l.w * l.cell.cover) / cover) * keep ** -0.8 * plan.farWide, [fx, fy, fz] = l.foot, [ex, ey, ez] = l.e, o = featherAt(l, 0.55, l.fu), n0 = [o[3], o[4], o[5]], end = featherAt(l, 1, l.fu), put = (x, y, z, side, u, v) => vertex(x, y, z, n0[0] + ex * side, n0[1] + ey * side, n0[2] + ez * side, u, v, l.thick, l.sway, l.anchor);
    const tip = put(end[0], end[1], end[2], 0, (u0 + u1) / 2, v1), a = put(fx - ex * half, fy - ey * half, fz - ez * half, -0.2, u0, v0), b = put(fx + ex * half, fy + ey * half, fz + ez * half, 0.2, u1, v0); if (facing(l.e, l.d, l.n)) index.push(a, b, tip); else index.push(a, tip, b);
  }
  return count;
}
