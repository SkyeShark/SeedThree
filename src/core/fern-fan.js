// The maidenhair fern: a black, shining stalk, upright, that forks at its top into two arms; they curve outward and back until they almost close to a ring, and from their outer side
// run the fingers, level, the longest in front, each with its two rows of small leaflets. So every frond is a half-ring of feathers held out flat to the light.
//
// It comes up from the same creeping root as the other ferns of the ground (fern-patch.js), some stalks from every node, no two of one height, so that one fan lies over the next: a
// fan that would cut through another turns or stands higher, and a finger that still would is raised or lowered.
//
// planFan works out every stalk, arm, finger and leaflet once from the seed; near, every leaflet is its own (two triangles); farther off a finger is one bent sheet with the
// picture of a finger, made of the same leaflets (scripts/texture/fern_feathers.py, "fingers").

import { Vector3 } from 'three/webgpu';
import { Floor, RAD, UP, at, clamp, layFrond, lerp, smooth, spot } from './fern-frond.js';
import { Room, bounds, feathersOf, rootOf } from './fern-patch.js';

const DEFAULTS = {
  patch: { wide: 0.7, dense: 20, tuft: [1, 3] },  // how wide the patch is (m), stalks on a square metre, how many rise from one node
  clusterSize: 0.36,      // how high the stalks are (m)
  clusterSizeVar: 0.18,   // how unlike one another they are
  downAngle: 9,           // how far they lean (deg)
  toLight: 0.8,           // how much all fans look the same way
  fingers: { many: 5, long: 0.23, last: 0.42, arm: 0.095, leaflet: 0.0175, space: 0.0086 },  // on each arm so many, the longest (m), the last against it, an arm's length (m), a leaflet's, and from one to the next
  blade: { curl: 40 },    // how far a finger bends over toward its tip (deg)
  tilt: 9,                // how far a fan dips to the light (deg)
  year: { young: 0, fading: 0, straw: 0 }, loss: 1, sway: 0.1, ground: 0, size: 1, leaflets: null,
};
// a finger's leaflets, as fern-patch.js reads them
const FINGER = {
  opposite: 1, form: [[0, 0.62], [0.12, 1], [0.6, 0.95], [0.86, 0.66], [1, 0.4]], angles: [[0, 86], [0.7, 76], [1, 54]], spaced: [[0, 1.1], [0.2, 1], [0.75, 0.92], [1, 0.55]], below: 0, small: 0, tiny: 0,
  broad: 1, closed: 1.16, faceUp: 0.35, rise: [5, 0], hang: 0.14, sickle: 4, fold: 0, wave: 0, wing: null, stalk: 0.05, least: 0.025, stout: 0.34, tip: [0.035, 0.045],
};
const flat = (az) => new Vector3(Math.cos(az), 0, Math.sin(az));

/** One fan: its stalk, two arms and all fingers' midribs, laid out from what is wanted. `higher`: so much taller than it would be; `lifts`: degrees each finger is raised. */
function layFan(w, c, floor, seedOf, higher = 1, turn = 0) {
  const rng = seedOf(), { fingers: g } = c, dead = w.state === 2, az = w.az + turn, F0 = flat(az), high = w.high * higher * (dead ? 0.3 : 1), lean = w.lean * RAD * (dead ? 5 : 1), way = flat(w.way), size = w.size;
  const foot = new Vector3(w.x, c.ground, w.z), top = foot.clone().addScaledVector(way, high * Math.sin(lean)).addScaledVector(UP, Math.max(0.03, high * Math.cos(Math.min(lean, 1.35)))), side = new Vector3().crossVectors(way, UP);
  const stem = Array.from({ length: 7 }, (_, i) => { const t = i / 6, p = foot.clone().lerp(top, t).addScaledVector(way, -0.1 * high * Math.sin(Math.PI * t) * Math.sin(lean) * 3).addScaledVector(side, w.bow * high * Math.sin(Math.PI * t)); if (!i) p.y -= 0.012; return p; });
  const dip = (w.tilt + (dead ? 14 : 0)) * RAD, F = F0.clone().multiplyScalar(Math.cos(dip)).addScaledVector(UP, -Math.sin(dip)), S0 = new Vector3().crossVectors(F0, UP), S = S0.clone().multiplyScalar(Math.cos(w.roll)).addScaledVector(UP, Math.sin(w.roll)), N = new Vector3().crossVectors(S, F).normalize(); if (N.y < 0) N.negate();
  const swayTop = c.sway * (high / 0.36), anchor = [foot.x + 4 * Math.cos(az), 0, foot.z + 4 * Math.sin(az)], stems = [{ points: stem, r: [0.0013, 0.00095], sway: (t) => swayTop * t ** 1.7, anchor, tone: w.tone, dead }], ribs = [];
  for (const sd of [1, -1]) {
    const many = Math.max(2, Math.round(w.many + rng.vary(0, 0.8))), A = g.arm * size * (0.75 + 0.05 * many) * rng.range(0.9, 1.12), n = 7, arm = [top.clone()], from = rng.range(56, 70), to = rng.range(185, 215), dir = (deg) => F.clone().multiplyScalar(Math.cos(deg * RAD)).addScaledVector(S, sd * Math.sin(deg * RAD));
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; arm.push(arm[i].clone().addScaledVector(dir(lerp(from, to, t ** 0.95)), A / n).addScaledVector(N, (A / n) * 0.35 * Math.cos(Math.PI * t))); }
    stems.push({ points: arm, r: [0.0009, 0.0005], sway: () => swayTop, anchor, tone: w.tone, dead });
    for (let j = 0; j < many; j++) {
      const t = j / (many - 1), x = clamp(0.05 + 0.95 * t, 0, 0.9999) * n, i = Math.floor(x), p = arm[i].clone().lerp(arm[i + 1], x - i), out = dir(lerp(9, 172, t ** 0.88) + rng.vary(0, 5)), rise = rng.range(3, 11) * RAD, L = g.long * size * lerp(1, g.last, t ** 1.15) * rng.range(0.92, 1.08) * (dead ? 0.9 : 1);
      out.multiplyScalar(Math.cos(rise)).addScaledVector(N, Math.sin(rise)).normalize();
      ribs.push({ top: p, thick: 0, az: Math.atan2(out.z, out.x), lean: Math.acos(clamp(out.y, -1, 1)) / RAD, length: L, arch: c.blade.curl * rng.range(0.7, 1.3) * (dead ? 2.4 : 1 + 0.2 * w.state), bow: sd * rng.range(-6, 12), wave: rng.vary(0, 6), roll: sd * rng.range(5, 10), twist: rng.vary(0, 12), state: w.state, a: 0, fertile: 0, limp: dead ? 2.2 : 1, kind: rng.next(), rake: rng.vary(0, 4), own: rng.next() });
    }
  }
  return { stems, ribs, swayTop, anchor, top };
}

/** A finger as a strip of sheets, to see whether it runs through another. */
function strip(f, id, half) {
  const p = new Float64Array(36), g = spot(); for (let i = 0; i < 4; i++) { at(f, lerp(0.12, 0.98, i / 3) * f.L, g); const w = half * (i === 3 ? 0.45 : 0.86); for (const [k, x] of [[0, -w], [1, 0], [2, w]]) { const q = (i * 3 + k) * 3; p[q] = g.p.x + g.s.x * x; p[q + 1] = g.p.y + g.s.y * x; p[q + 2] = g.p.z + g.s.z * x; } }
  const lines = [], faces = []; for (let i = 0; i < 3; i++) { const a = i * 3; lines.push([a, a + 3], [a + 1, a + 4], [a + 2, a + 5]); faces.push([a, a + 1, a + 4], [a, a + 4, a + 3], [a + 1, a + 2, a + 5], [a + 1, a + 5, a + 4]); }
  return bounds({ p, lines, faces, frond: id });
}
const stalkShape = (stem, id) => bounds({ p: Float64Array.from(stem.points.flatMap((v) => v.toArray())), lines: stem.points.slice(1).map((_, i) => [i, i + 1]), faces: [], frond: id });

/**
 * Every stalk, arm, finger and leaflet of one patch.
 * @returns {{ fronds, leaflets, stems, crooks, crowns, cells, middle, ground, nodes, spikes }}   fronds: the fingers' midribs; stems: the black ones that carry them
 */
export function planFan(cfg, rng) {
  const c = { ...DEFAULTS, ...cfg, patch: { ...DEFAULTS.patch, ...cfg.patch }, fingers: { ...DEFAULTS.fingers, ...cfg.fingers } }, floor = new Floor(c.ground), room = new Room(), light = rng.range(0, 2 * Math.PI), nodes = rootOf(c.patch, c.size ** 0.6, rng), unlike = c.clusterSizeVar / 0.18, { young = 0, fading = 0, straw = 0 } = c.year ?? {};
  const fronds = [], leaflets = [], stems = [], crooks = [], fans = [], half = c.fingers.leaflet * 0.95;
  const wants = nodes.flatMap((n) => Array.from({ length: n.many }, (_, i) => {
    const any = rng.range(0, 7), free = 0.25 + 0.5 * rng.next(), out = Math.atan2(n.z, n.x), az = Math.atan2(c.toLight * Math.sin(light) + 0.7 * n.out * Math.sin(out) + free * Math.sin(any), c.toLight * Math.cos(light) + 0.7 * n.out * Math.cos(out) + free * Math.cos(any)), year = rng.next(), april = rng.next(), size = clamp(1 + rng.vary(0, 0.2 * unlike), 0.5, 1.5) * c.size ** 0.6 * (1 - 0.2 * n.out * rng.next());
    return { x: n.x + rng.vary(0, 0.012), z: n.z + rng.vary(0, 0.012), az, way: az + rng.vary(0, 0.9), high: c.clusterSize * c.size ** 0.8 * Math.max(0.5, 1 + rng.vary(0, 0.3 * unlike)) * (1 - 0.14 * n.out), lean: c.downAngle * rng.range(0.4, 1.5), bow: rng.vary(0, 0.05), tilt: c.tilt * rng.range(0.1, 1.9), roll: rng.vary(0, 7) * RAD, many: c.fingers.many * (0.6 + 0.4 * size), size, state: year < straw ? 2 : year < straw + fading ? 1 : 0, unrolled: april < young ? 0.1 + 0.8 * rng.next() : 1, tone: clamp(0.7 + rng.vary(0, 0.17), 0.45, 0.95), seed: Math.floor(rng.next() * 1e9), order: rng.next() };
  })).sort((a, b) => (b.state === 2) - (a.state === 2) || b.high - a.high);
  const small = (seed) => { let s = seed >>> 0; const next = () => { s = (s + 0x9e3779b9) >>> 0; let z = s; z = Math.imul(z ^ (z >>> 16), 0x21f0aaad); z = Math.imul(z ^ (z >>> 15), 0x735a2d97); return ((z ^ (z >>> 15)) >>> 0) / 4294967296; }; return { next, range: (a, b) => a + (b - a) * next(), vary: (a, b) => a + (next() * 2 - 1) * b }; };
  for (const w of wants) {
    if (w.unrolled < 1) { crooks.push(...youngFan(w, c, rng)); continue; }
    const id = fans.length, lay = (rib, more = 0) => layFrond({ ...rib, lean: rib.lean - more }, { ...FINGER, ground: c.ground, sway: 0 }, floor, small(w.seed + Math.floor(rib.own * 1e6))); let best = null;
    for (const [k, [higher, turn]] of [[1, 0], [1.12, 0.2], [0.88, -0.25], [1.24, -0.3], [0.78, 0.3], [1.06, 0.7], [1.34, 0.1], [0.94, -0.75], [1.2, 1.1]].entries()) {
      const fan = layFan(w, c, floor, () => small(w.seed), higher, turn), laid = fan.ribs.map((rib) => lay(rib)); let cost = k * 0.4; for (const f of laid) { cost += room.cuts(strip(f, id, half)); if (best && cost >= best.cost) break; } for (const s of fan.stems) cost += 0.5 * room.cuts(stalkShape(s, id));
      if (!best || cost < best.cost) best = { cost, fan, laid }; if (cost < 0.4 * (k + 1)) break;
    }
    const { fan, laid } = best; fans.push(fan); stems.push(...fan.stems);
    for (const [k, rib] of fan.ribs.entries()) {
      let f = laid[k], shape = strip(f, id, half), cut = room.cuts(shape); for (const more of cut ? [7, -7, 14, -14, 22] : []) { const g = lay(rib, more), s = strip(g, id, half), n0 = room.cuts(s, cut); if (n0 < cut) { cut = n0; f = g; shape = s; } if (!cut) break; }
      f.cut = cut; f.shape = shape; f.anchor = fan.anchor; f.sway = (s) => fan.swayTop + 0.05 * (s / f.L) ** 1.5 * (f.touch < 1 ? 0.2 : 1); f.rings = [0, f.bare, ...[0.45, 1].map((t) => lerp(f.bare, f.L - f.tip * 0.6, t))]; f.tone = w.tone; const fid = fronds.length; fronds.push(f); if (!c.leaflets) continue;
      const pairs = Math.max(5, Math.round((f.L - f.bare) / (c.fingers.space * w.size ** 0.5))), places = [0]; for (let q = 0; q < pairs; q++) { const t = (q + 0.5) / pairs; places.push(places[q] + (t < 0.2 ? 1.1 : t < 0.75 ? 1 : lerp(1, 0.55, (t - 0.75) / 0.25))); }
      const chances = small(w.seed + 77 + k), dice = Array.from({ length: 4 + pairs * 18 + 9 }, () => chances.next()), cfg2 = { ...FINGER, leaflets: c.leaflets, loss: c.loss, reach: (c.fingers.leaflet * w.size ** 0.5) / f.L };
      const mine = feathersOf(f, fid, { ...rib, pairs, places: places.map((v) => v / places[pairs]) }, cfg2, dice); f.leaflets = mine.length; leaflets.push(...mine);
      if (Math.min(...f.P.map((p) => p.y)) < c.ground + 0.06) for (const l of mine) floor.lay(l.foot[0] + l.d[0] * l.size * 0.5, l.foot[1] + 0.003, l.foot[2] + l.d[2] * l.size * 0.5);
    }
    for (const f of fronds.slice(-fan.ribs.length)) { room.add(f.shape); delete f.shape; } for (const s of fan.stems) room.add(stalkShape(s, id));
  }
  return { fronds, leaflets, stems, crooks, crowns: [], cells: c.leaflets, middle: new Vector3(0, c.ground, 0), ground: c.ground, nodes, spikes: [], fans: fans.length, leaflet: c.fingers.leaflet };
}

/** April: a wine-dark wiry stalk with a bunch of small coils at its top, the fingers still rolled up. */
function youngFan(w, c, rng) {
  const h = flat(w.az), high = w.high * lerp(0.22, 0.8, w.unrolled), p0 = new Vector3(w.x, c.ground - 0.01, w.z), lean = w.lean * 0.6 * RAD, dir = h.clone().multiplyScalar(Math.sin(lean)).addScaledVector(UP, Math.cos(lean)), anchor = [w.x + 4 * h.x, 0, w.z + 4 * h.z], out = [];
  const crook = (p, az, tilt, long, r, R, turns) => {
    const f = flat(az), S = new Vector3(-Math.sin(az), 0, Math.cos(az)), rings = [], q = p.clone(), add = (a, rr, v, coiled) => { const t = f.clone().multiplyScalar(Math.sin(a)).addScaledVector(UP, Math.cos(a)); rings.push({ p: q.clone(), t, n: new Vector3().crossVectors(t, S), s: S, r: rr, v, coiled }); return t; };
    for (let j = 0; j <= 3; j++) { const t = add(tilt, lerp(r, r * 0.8, j / 3), j / 3, false); if (j < 3) q.addScaledVector(t, long / 3); }
    for (let phi = 0; phi < turns;) { const step = 0.7, rho = R * Math.exp(-0.15 * phi); q.addScaledVector(add(tilt - phi, 0.36 * rho, phi / turns, true), rho * step); phi += step; }
    out.push({ rings, anchor, scales: [], leaflets: [] });
  };
  crook(p0, w.az, lean, high, 0.0013, 0.0066, 8); const top = p0.clone().addScaledVector(dir, high * 0.97), many = 4 + Math.floor(rng.next() * 3);
  for (let k = 0; k < many; k++) crook(top.clone().addScaledVector(dir, -rng.range(0, 0.012)), w.az + (k + 0.5) * (6.28 / many) + rng.vary(0, 0.4), rng.range(35, 75) * RAD, rng.range(0.01, 0.03) * (0.6 + w.unrolled), 0.0009, rng.range(0.0042, 0.0062), rng.range(6, 9));
  return out;
}

/** The black stalks and arms, near as round wires, far away as strips. */
export function drawStems(plan, detail, vertex, index) {
  const a = new Vector3(), b = new Vector3(), t = new Vector3(), sides = 3, skip = [1, 2, 3][detail];
  for (const { points, r, sway, anchor, tone, dead } of plan.stems) {
    const [u0, , u1] = plan.cells[dead ? 'deadStalk' : 'stalk'].uv, kept = points.map((p, i) => [p, i / (points.length - 1)]).filter((_, i) => i % skip === 0 || i === points.length - 1); let last = null;
    kept.forEach(([p, g], i) => {
      t.subVectors(kept[Math.min(i + 1, kept.length - 1)][0], kept[Math.max(i - 1, 0)][0]).normalize(); a.set(0, 1, 0); if (Math.abs(t.y) > 0.8) a.set(1, 0, 0); a.addScaledVector(t, -a.dot(t)).normalize(); b.crossVectors(t, a); const rr = lerp(r[0], r[1], g) * [1, 1.15, 1.7][detail];
      const row = Array.from({ length: sides + 1 }, (_, k) => { const x = (k / sides) * 2 * Math.PI, ca = Math.cos(x), sa = Math.sin(x), X = a.x * ca + b.x * sa, Y = a.y * ca + b.y * sa, Z = a.z * ca + b.z * sa; return vertex(p.x + X * rr, p.y + Y * rr, p.z + Z * rr, X, Y, Z, lerp(u0, u1, k / sides), 0.05 + 0.9 * g, tone, sway(g), anchor); });
      if (last) for (let k = 0; k < sides; k++) index.push(last[k], last[k + 1], row[k], last[k + 1], row[k + 1], row[k]); last = row;
    });
  }
}

/** How wide a finger's sheet is against the finger, and how steeply its halves hang (degrees): seen from the side leaflets that lie level hardly show. */
const SHEET = [null, { wide: 0.84, roof: 4 }, { wide: 0.9, roof: 5 }];
/** Farther off: every finger one sheet, bent with its midrib and a little roofed, with the picture of a finger; of a short one the picture's upper end. `keep`: the share of the fingers drawn. */
export function drawFingers(plan, detail, keep, vertex, index) {
  const g = spot(), n = detail > 1 ? 2 : 5; let count = 0;
  for (const [k, f] of plan.fronds.entries()) {
    if ((k * 0.618034) % 1 >= keep) continue;
    const set = plan.cells.fingers[f.state], cell = set[k % set.length], [u0, v0, u1, v1] = cell.uv, half = ((plan.leaflet * 0.5) / cell.finger) * SHEET[detail].wide, from = clamp(1 - (f.L - f.bare * 0.5) / 0.2, 0, 0.7), drop = Math.sin(SHEET[detail].roof * RAD); let last = null; count += f.leaflets;
    for (let i = 0; i <= n; i++) {
      const q = i / n, s = lerp(f.bare * 0.5, f.L, q), { p, n: N, s: S } = at(f, s, g), sway = f.sway(s), v = lerp(v0, v1, lerp(from, 1, q));
      const row = (detail > 1 ? [-1, 1] : [-1, 0, 1]).map((x) => { const d = Math.abs(x) * half * drop; return vertex(p.x + S.x * half * x - N.x * d, p.y + S.y * half * x - N.y * d, p.z + S.z * half * x - N.z * d, N.x + S.x * x * drop, N.y + S.y * x * drop, N.z + S.z * x * drop, lerp(u0, u1, (x + 1) / 2), v, f.tone, sway, f.anchor); });
      if (last) for (let j = 1; j < row.length; j++) index.push(last[j - 1], row[j], last[j], last[j - 1], row[j - 1], row[j]); last = row;
    }
  }
  return count;
}
