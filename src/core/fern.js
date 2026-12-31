// A fern, grown leaflet by leaflet.
//
// A frond is a midrib that carries its own weight. It leaves the scaly crown at a lean of its own, the young ones upright in the middle, the
// old ones low outside; from there every step bends it a little further over, the more the more level it already runs, and where it meets the
// ground it eases down onto it and goes on along it, never into it: here it lies, there a finger's breadth of air is under it. The first
// quarter is a bare, wiry, shaggy stalk; then come the leaflets, pair by pair, each with its own turn, droop, fold and size, here and there one
// missing. A leaflet leaves the midrib nearly at a right angle, turns its face some way to the light, so that all of them lie over one another
// like tiles, and hangs a little by its own weight. A fertile frond has its last third suddenly narrow, brown with spore cases beneath.
// Under the green ones lie a few of an earlier year, brown and limp.
//
// The fronds are laid from the ground up, the dead first and the youngest last, each over what lies there already (Floor), so none runs
// through the soil or through one that lies below it.
//
// Two steps: planFern works out every frond and every leaflet once per plant (no geometry), buildFern draws a rung from that plan. Near, a leaflet
// is four triangles round its raised middle: it is arched along and across; at the middle rung its two flat halves, at the far one four neighbours
// are one sheet. All rungs have the same leaflets in the same places. One merged mesh per rung in the leaf material.
//
// WIND. Every frond sways as one, from its foot, out of step with the others (aAnchorPos is only where a frond's gust is taken from: a few metres
// out on its own side); its leaflets hardly tremble; what lies on the ground lies still.
//
// The pictures (`leaflets`) are cells of one atlas: { uv, widthRatio, foot }. In each stands a single leaflet, its foot below, its tip above, its ear, the side of
// the frond's tip, to the right; `foot` says where in the cell its foot is. Opaque columns hold the skins of the stalks (scripts/texture/fern_leaflets.py).

import { BufferAttribute, BufferGeometry, Mesh, MeshSSSNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, texture } from 'three/tsl';
import { WIND_DIR, instancedBarkWindPosition } from './wind.js';

const RAD = Math.PI / 180, GOLDEN = Math.PI * (3 - Math.sqrt(5)), STEPS = 30, EYE = 0.37;    // EYE: where across its cell a leaflet's midrib runs, midway along
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const DEFAULTS = {
  clustersPerBranch: 28, // fronds on a crown
  clusterSize: 0.56,     // how long they are (m), stalk and all
  clusterSizeVar: 0.24,  // how unlike one another: in length, lean, arch, bow
  downAngle: 64,         // how far the outermost lean where they leave the crown (deg from upright)
  downAngleEnd: 10,      // ... and the innermost
  downAngleV: 9,
  blade: { curl: 78 },   // how far a level one bends over on its way (deg)
  stalk: 0.25,           // the share of a frond that is bare stalk
  pairs: 28,             // leaflets on either side of a frond of the usual length
  reach: 0.086,          // the longest leaflets, as a share of the frond
  fertile: 0.22,         // the share of the upright fronds that bear spores
  spent: 0.4,            // ... and of those, how many have withered at the end
  lastYear: 0.3,         // the share of the fronds, the outer ones, that are last year's
  wilted: 4,             // dead ones beneath them all, on a crown
  loss: 1,               // how many leaflets they have lost: 1 as many as in the woods
  stubs: 9,              // broken stalks of earlier years on the crown
  crooks: 0,             // young fronds still coiled, on a crown: April (then the green ones are all last year's, and lie lower)
  shag: 1,               // papery scales on the crown and on the stalks near it
  sway: 0.16,            // how much the tip of an upright frond moves, against a tree's twig
  ground: 0,             // where the ground lies on the plant (m; it is sunk in by so much)
  size: 1,               // this plant against the usual one
  leaflets: null,        // the atlas
};

/** The ground, and what lies on it already: how high up the next frond may rest. Squares of two centimetres. */
class Floor {
  constructor(ground) { this.ground = ground; this.cells = new Map(); }
  key(x, z) { return (Math.round(x / 0.02) + 4096) * 8192 + Math.round(z / 0.02) + 4096; }
  at(x, z) { return this.cells.get(this.key(x, z)) ?? this.ground; }
  lay(x, y, z) { if (y - this.ground < 0.05) { const k = this.key(x, z); if ((this.cells.get(k) ?? this.ground) < y) this.cells.set(k, y); } }
}

/** A leaflet's length at `t` along the leafy part (0 the lowest pair, 1 the last), against the longest. */
const outline = (t, widest) => (t < widest ? 0.74 + 0.26 * smooth(0, 1, t / widest) : 1 - 0.7 * ((t - widest) / (1 - widest)) ** 1.55);
/** Where along the leafy part the pair at `u` stands: evenly, closer and closer toward the tip. */
const placeOf = (u) => 1 - (1 - u) * (1 - 0.42 * u ** 3);
const bending = (t) => 0.25 + 2.2 * t * (1 - 0.45 * t);  // how a frond's bend is shared out along it: stiff below, most of it in the middle

/**
 * Every frond and leaflet of one plant.
 * @param {Array} crowns  the stems of the skeleton that carry fronds (their tips)
 * @param {object} cfg    the species' foliage values (see DEFAULTS)
 * @param {Rng} rng
 * @returns {{ fronds, leaflets, crooks, crowns, cells, middle, ground }}
 */
export function planFern(crowns, cfg, rng) {
  const c = { ...DEFAULTS, ...cfg }, floor = new Floor(c.ground), fronds = [], leaflets = [];
  const tips = crowns.map((stem) => ({ top: stem.points[stem.points.length - 1], thick: stem.radii[stem.radii.length - 1] }));
  const middle = new Vector3();
  for (const { top } of tips) middle.add(top);
  middle.divideScalar(Math.max(1, tips.length));

  const wants = tips.flatMap((crown) => frondsOf(crown, middle, c, rng)).sort((a, b) => b.order - a.order);
  for (const w of wants) {                                     // laid one over the other
    const frond = layFrond(w, c, floor, rng);
    fronds.push(frond);
    if (c.leaflets) leaflets.push(...leavesOf(frond, fronds.length - 1, w, c, floor, rng));
  }

  const many = (n, make) => Array.from({ length: Math.max(0, Math.round(n)) }, (_, i) => make(i));
  for (const f of fronds) f.scales = many(c.shag * (f.state === 2 ? 2 : 6), () => stalkScale(f, rng));
  const crooks = tips.flatMap((crown) => { const turn = rng.range(0, 2 * Math.PI); return many(c.crooks * c.size, (i) => crookOf(crown, turn + i * GOLDEN, c, rng, many)); });
  const dressed = tips.map((crown) => ({
    ...crown, scales: many(c.shag * 40, () => crownScale(crown, c.ground, rng)),
    stubs: many(c.stubs * c.size, () => ({ az: rng.range(0, 2 * Math.PI), lean: rng.range(25, 80), long: rng.range(0.018, 0.075), up: rng.next() })),
  }));
  return { fronds, leaflets, crooks, crowns: dressed, cells: c.leaflets, middle, ground: c.ground };
}

/** Which fronds stand on one crown: where, how long, how far each leans, arches, bows and turns; its state (0 this year's, 1 last year's, 2 dead). */
function frondsOf({ top, thick }, middle, c, rng) {
  const april = clamp(c.crooks / 3, 0, 1), unlike = c.clusterSizeVar / 0.24, vary = (x) => rng.vary(0, x * unlike), arch = c.blade?.curl ?? DEFAULTS.blade.curl, long = c.clusterSize * c.size ** 0.8;
  const count = Math.max(3, Math.round(c.clustersPerBranch * c.size)), turn = rng.range(0, 2 * Math.PI), light = rng.range(0, 2 * Math.PI), own = rng.range(0.92, 1.08), out = [];
  const off = Math.hypot(top.x - middle.x, top.z - middle.z), away = Math.atan2(top.z - middle.z, top.x - middle.x);
  const aim = (az) => { let a = az + 0.3 * Math.sin(light - az); if (off > 0.02) a += Math.min(0.9, off * 7) * Math.sin(away - a); return a; };   // to the light, and in a clump away from the others
  for (let k = 0; k < count; k++) {
    const a = (k + 0.5) / count;                               // 0 the youngest, in the middle, 1 the oldest
    const length = long * own * lerp(0.86, 1.04, smooth(0, 0.4, a)) * Math.max(0.45, 1 + vary(c.clusterSizeVar));
    const fertile = rng.next() < c.fertile * (a < 0.62 ? 1.5 : 0.3) * (1 - 0.6 * april), old = (!fertile && a > 1 - c.lastYear * rng.range(0.7, 1.3)) || april > 0.3;
    out.push({
      a, top, thick, order: a, state: old ? 1 : 0, limp: old ? 1.3 : 1,
      az: aim(turn + k * GOLDEN + rng.vary(0, 0.38)),
      lean: Math.max(1, lerp(c.downAngleEnd + 26 * april, c.downAngle + 14 * april, a ** 1.35) * (fertile ? 0.62 : 1) + vary(c.downAngleV)),
      length: length * (fertile ? 1.16 : 1),
      arch: arch * Math.max(0.12, lerp(0.75, 1.1, a) * (fertile ? 0.6 : 1) + vary(0.36)),
      bow: vary(26), wave: vary(9), roll: vary(9), twist: vary(24),
      fertile: fertile ? (rng.next() < c.spent + april ? 2 : 1) : 0,   // 1 with ripe spores, 2 withered at its end
    });
  }
  for (let k = 0; k < Math.round(c.wilted * c.size); k++) out.push({
    a: 1, top, thick, state: 2, fertile: 0, limp: 3,
    az: aim(rng.range(0, 2 * Math.PI)), lean: rng.range(66, 92), length: long * rng.range(0.55, 0.95), arch: arch * rng.range(1, 1.6),
    bow: rng.vary(0, 45), wave: rng.vary(0, 24), roll: rng.vary(0, 30), twist: rng.vary(0, 60), order: 2 + rng.next(),
  });
  return out;
}

/** One frond's midrib, step by step from the crown to its tip, bending by its own weight and coming to rest on the floor. */
function layFrond(w, c, floor, rng) {
  const L = w.length, dead = w.state === 2, h = L / STEPS, wide = L / 0.56, P = [], T = [], N = [], side = [], near = [], dir = new Vector3(), p = new Vector3();
  const tone = clamp(0.7 + rng.vary(0, 0.17), 0.45, 0.95), ease = dead ? 0.05 : 0.17 * wide, phase = rng.next(), lift = rng.range(0.3, 1);
  let th = w.lean * RAD, psi = w.az, touch = 1;                // its angle from the upright, the way it runs, where along it first touches down
  const head = () => dir.set(Math.sin(th) * Math.cos(psi), Math.cos(th), Math.sin(th) * Math.sin(psi));
  p.set(w.top.x + Math.cos(psi) * w.thick * 0.7, Math.max(c.ground + 0.004, lerp(w.top.y, c.ground + 0.005, dead ? 0.8 : 0.75 * w.a)), w.top.z + Math.sin(psi) * w.thick * 0.7);
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS, air = 0.0035 + (dead ? 0.004 : 0.012 * lift) * Math.max(0, Math.sin(2 * Math.PI * (t * 1.7 + phase))) ** 2; head();
    const under = Math.max(floor.at(p.x, p.z), floor.at(p.x + dir.x * h, p.z + dir.z * h)) + air, high = p.y - under;
    if (i) {                                                   // it eases down on a curve no tighter than `ease`, and runs on along the floor
      const most = high > 0 ? Math.acos(Math.max(-1, 1 - high / ease)) : -Math.atan(Math.min(0.5, -high / 0.03));
      if (th - Math.PI / 2 > most) { th = Math.PI / 2 + most; head(); }
    }
    const lying = 1 - smooth(0.004, 0.03, high);
    if (i > STEPS * 0.2 && lying > 0.5 && touch === 1) touch = t;
    near.push(lying); P.push(p.clone()); T.push(dir.clone());
    N.push(new Vector3(-Math.cos(th) * Math.cos(psi), Math.sin(th), -Math.cos(th) * Math.sin(psi))); side.push(new Vector3(-Math.sin(psi), 0, Math.cos(psi)));
    p.addScaledVector(dir, h);
    const low = floor.at(p.x, p.z) + 0.0025; if (p.y < low) p.y = low;
    th = Math.min(th + (w.arch * RAD * bending(t) * (0.3 + 0.7 * Math.sin(Math.min(th, Math.PI)))) / STEPS, 175 * RAD);
    psi += ((w.bow * (0.4 + 1.2 * t) + w.wave * Math.cos(9 * t + phase * 6)) * RAD) / STEPS;
  }
  for (let i = 0; i <= STEPS; i++) {                           // it turns about itself on its way; what lies on the ground lies flat
    const roll = (w.roll + w.twist * (i / STEPS) ** 1.4) * RAD * lerp(1, dead ? 0.5 : 0.2, near[i]), n = N[i], s = side[i], ca = Math.cos(roll), sa = Math.sin(roll);
    const x = n.x * ca + s.x * sa, y = n.y * ca + s.y * sa, z = n.z * ca + s.z * sa;
    s.set(s.x * ca - n.x * sa, s.y * ca - n.y * sa, s.z * ca - n.z * sa); n.set(x, y, z);
  }
  const bare = clamp(c.stalk + rng.vary(0, 0.05), 0.12, 0.5) * L, tip = L * rng.range(0.058, 0.072) * (w.fertile ? 0.5 : 1), up = clamp(P[STEPS].y / (0.7 * L), 0, 1);
  return {
    P, T, N, side, L, bare, tip, wide, touch, tone, state: w.state, fertile: w.fertile, lean: w.lean, foot: P[0], leaflets: 0, scales: [],
    // where the near rung has a ring of its stalk
    rings: [0, 0.3, 0.68, 1].map((t) => t * bare).concat([0.15, 0.31, 0.47, 0.64, 0.82, 1].map((t) => lerp(bare, L - tip * 0.75, t))),
    radius: (s) => (s < bare ? lerp(0.0027, 0.0017, s / bare) : lerp(0.0016, 0.0005, (s - bare) / (L - bare))) * Math.sqrt(wide) * (dead ? 0.8 : 1),
    // how much the wind moves it: from its foot on more and more; between its foot and where it lies down like a bridge; what lies, not at all
    sway: (s) => { const t = s / L; return touch < 1 ? 0.35 * c.sway * (t >= touch ? 0 : 4 * (t / touch) * (1 - t / touch)) * touch : c.sway * t ** 1.6 * (0.45 + 0.55 * up); },
    anchor: [w.top.x + 4 * Math.cos(w.az), 0, w.top.z + 4 * Math.sin(w.az)],
  };
}

/** The leaflets of a frond that has been laid, pair by pair, and its tip; what they cover is floor for the next one. */
function leavesOf(frond, id, w, c, floor, rng) {
  const { L, bare, tip, rings, tone, anchor } = frond, cells = c.leaflets, dead = w.state === 2, spent = w.fertile === 2, end = L - tip, out = [], gap = [0, 0];
  const pairs = Math.max(5, Math.round(c.pairs * (0.45 + 0.55 * frond.wide) * rng.range(0.92, 1.08))), widest = rng.range(0.24, 0.4), lean = rng.vary(0, 5);
  const longest = c.reach * L * rng.range(0.9, 1.12) * (dead ? 0.82 : 1), from = w.fertile ? rng.range(0.6, 0.72) : 2;     // from: where a fertile one narrows
  const first = rng.next() < 0.5 ? 1 : -1, kind = rng.next(), tile = (rng.next() < 0.6 ? 1 : -1) * rng.range(7, 15);        // which side leads; its leaflets are alike; tile over tile
  const lost = [0.01, 0.03, 0.13][w.state] * c.loss, kinds = dead ? cells.dead : w.state ? cells.old : cells.green, pick = (x) => kinds[Math.floor(x ** 1.5 * kinds.length)];
  // a place on the midrib as the near rung draws it, straight from ring to ring, so that the leaflets stand on it
  const mid = (s) => {
    let i = 0; while (i < rings.length - 2 && rings[i + 1] < s) i++;
    const A = at(frond, rings[i], _a), B = at(frond, rings[i + 1], _b), C = at(frond, s, _c);
    C.p.lerpVectors(A.p, B.p, clamp((s - rings[i]) / (rings[i + 1] - rings[i]), 0, 1)); return C;
  };
  for (let k = 0; k < pairs; k++) for (const sd of [1, -1]) {
    const u = (k + 0.5 + sd * first * 0.2 + rng.vary(0, 0.13)) / pairs, t = placeOf(clamp(u, 0, 1)), s = lerp(bare, end, t), poor = t > from;
    const step = (placeOf(Math.min(1, u + 0.5 / pairs)) - placeOf(Math.max(0, u - 0.5 / pairs))) * (end - bare), r = Array.from({ length: 8 }, () => rng.next()), g = sd > 0 ? 0 : 1;
    if (gap[g] > 0) { gap[g]--; continue; }                    // (where one is torn off, sometimes its neighbours are too)
    if (r[0] < lost) { if (r[1] < 0.2 && w.state) gap[g] = 1 + Math.floor(r[2] * 2); continue; }
    const size = longest * outline(t, widest) * (0.93 + 0.14 * r[5]) * (poor ? (spent ? 0.34 : 0.44) : 1), nibbled = !w.state && r[2] < 0.045 * c.loss && t > 0.05;
    const cell = poor ? (spent ? cells.spent : cells.fertile) : nibbled ? cells.bitten : pick(r[1] < 0.75 ? kind : (r[2] * 7.3) % 1);
    out.push(leafletOf({ k, f: mid(s), sd, t, size, cell, step, r, lean, limp: w.limp * (poor ? 0.7 : 1), dead: dead || (poor && spent), poor, tile, radius: frond.radius(s), sway: frond.sway(s), tone, anchor, floor, frond: id, beneath: poor ? (spent ? cells.spent : cells.spores) : null }));
    frond.leaflets++;
  }
  out.push(tipOf({ f: mid(end - tip * 0.1), size: tip * (w.fertile ? 0.75 : 1.1), cell: dead ? cells.deadTip : spent ? cells.spent : w.fertile ? cells.fertile : w.state ? cells.oldTip : cells.tip, r: rng.next(), limp: w.limp, sway: frond.sway(L), tone, anchor, floor, frond: id }));
  for (let i = out.length - 1; i >= 0; i--) for (const [a, b] of COVER) {
    const q = out[i].corners; floor.lay((q[a * 3] + q[b * 3]) / 2, Math.max(q[a * 3 + 1], q[b * 3 + 1]) + 0.003, (q[a * 3 + 2] + q[b * 3 + 2]) / 2);
  }
  return out;
}
const COVER = [[2, 2], [0, 2], [1, 2], [2, 3], [2, 4], [0, 3], [1, 4]];   // half-way between which corners a leaflet covers the floor

/** A papery scale on a stalk, most of them near its foot; and one on the crown: where, which way, facing what. */
function stalkScale(f, rng) {
  const s = f.bare * rng.next() ** 1.7 * 0.95;
  return { s, round: rng.range(0, 2 * Math.PI), off: rng.range(22, 62) * RAD, long: rng.range(0.004, 0.009) * lerp(1.25, 0.7, s / f.bare), wide: rng.range(0.0012, 0.0024) };
}
function crownScale({ top, thick }, ground, rng) {
  const az = rng.range(0, 2 * Math.PI), h = new Vector3(Math.cos(az), 0, Math.sin(az)), up = rng.next(), lean = rng.range(10, 75) * RAD * lerp(1.15, 0.6, up), r = thick * lerp(1.1, 0.5, up);
  return {
    p: new Vector3(top.x + h.x * r, lerp(ground + 0.001, top.y + 0.004, up), top.z + h.z * r),
    d: h.clone().multiplyScalar(Math.sin(lean)).addScaledVector(UP, Math.cos(lean)), n: h.clone().multiplyScalar(Math.cos(lean)).addScaledVector(UP, -Math.sin(lean)),
    long: rng.range(0.009, 0.022), wide: rng.range(0.0022, 0.0045),
  };
}

/** April: a young frond, a stalk that ends in a coil turned in to the middle, each turn against the one before it. */
function crookOf({ top, thick }, about, c, rng, many) {
  const az = about + rng.vary(0, 0.5), h = new Vector3(Math.cos(az), 0, Math.sin(az)), S = new Vector3(-Math.sin(az), 0, Math.cos(az)), lean = rng.range(2, 20) * RAD, high = rng.range(0.035, 0.2) * c.size;
  const R = rng.range(0.0085, 0.0125) * lerp(1.1, 0.8, high / 0.2), p = top.clone().addScaledVector(h, thick * rng.range(0.1, 0.7)), bend = rng.range(-8, 22) * RAD, coil = rng.range(11, 14), rings = [], STALK = 5;
  const add = (angle, r, v, coiled) => { const t = h.clone().multiplyScalar(Math.sin(angle)).addScaledVector(UP, Math.cos(angle)); rings.push({ p: p.clone(), t, n: new Vector3().crossVectors(t, S), s: S, r, v, coiled }); return t; };
  p.y = Math.max(c.ground + 0.004, p.y - 0.008);
  for (let j = 0; j <= STALK; j++) { const g = j / STALK, t = add(lean + bend * g, lerp(0.0021, 0.0026, g) + (0.41 * R - 0.0026) * smooth(0.7, 1, g), g, false); if (j < STALK) p.addScaledVector(t, high / STALK); }
  for (let phi = 0; phi < coil;) { const step = phi < 6.3 ? 0.55 : 0.75, rho = R * Math.exp(-0.13 * phi); p.addScaledVector(add(lean + bend - phi, 0.41 * rho, phi / coil, true), rho * step); phi += step; }
  return { rings, anchor: [p.x + 4 * h.x, 0, p.z + 4 * h.z], scales: many(c.shag * 34, () => ({ at: rng.next() ** 1.3, round: rng.range(-1.2, 1.2), off: rng.range(12, 50) * RAD, long: rng.range(0.004, 0.0085), wide: rng.range(0.0011, 0.0021) })) };
}

const spot = () => ({ p: new Vector3(), t: new Vector3(), n: new Vector3(), s: new Vector3() }), _a = spot(), _b = spot(), _c = spot();
/** The midrib `s` metres from its foot: place, direction, the side its face looks to, and across. */
function at(frond, s, out) {
  const x = clamp(s / frond.L, 0, 1) * STEPS, i = Math.min(STEPS - 1, Math.floor(x)), g = x - i;
  out.p.lerpVectors(frond.P[i], frond.P[i + 1], g); out.t.lerpVectors(frond.T[i], frond.T[i + 1], g).normalize(); out.n.lerpVectors(frond.N[i], frond.N[i + 1], g).normalize(); out.s.lerpVectors(frond.side[i], frond.side[i + 1], g).normalize();
  return out;
}

const UP = new Vector3(0, 1, 0), d = new Vector3(), n = new Vector3(), e = new Vector3(), foot = new Vector3(), q = new Vector3();
/** The five points of a leaflet, kept out of the floor: its lower edge (0 the side of the frond's foot, 1 the ear's), its raised middle (2), its upper edge (3, 4). */
function cornersOf({ cell, h, w, eye, top, arch, drop, edge, ear, floor }) {
  const [fu, fv] = cell.foot, out = new Float32Array(15); let pressed = 0;
  const put = (i, u, v, up) => {
    q.copy(foot).addScaledVector(e, (u - fu) * w).addScaledVector(d, (v - fv) * h).addScaledVector(n, up);
    const low = floor.at(q.x, q.z) + 0.0015; if (q.y < low) { pressed = Math.max(pressed, low - q.y); q.y = low; }
    out[i * 3] = q.x; out[i * 3 + 1] = q.y; out[i * 3 + 2] = q.z;
  };
  put(0, -0.02, 0, -edge * 0.5); put(1, 1.02, 0, ear); put(2, eye, 0.5, arch); put(3, 0, 1, -drop - edge * 0.5); put(4, top, 1, -drop - edge * 0.5);
  return { out, pressed };
}

/**
 * One leaflet. `f`: the midrib where it stands; `sd` 1 or -1, its side; `t` how far along the leafy part; `step` the room it has; `r` eight chances of its own.
 * It keeps d, along it, n, out of its face, and e, across it to the side of its ear (the frond's tip).
 */
function leafletOf({ k, f, sd, t, size, cell, step, r, lean, limp, dead, poor, tile, radius, sway, tone, anchor, floor, frond, beneath }) {
  const h = size / (1 - cell.foot[1]), natural = h * cell.widthRatio;
  const w = natural * (poor ? 0.8 + 0.3 * r[3] : clamp((step * 1.22) / (0.72 * natural), 0.6, 1.5) * (0.96 + 0.08 * r[3])) * (dead ? 0.68 : 1);
  // out from the midrib nearly at a right angle, the lowest a little back, the last ones forward; and hanging by its own weight
  const usual = lerp(99, 85, smooth(0, 0.2, t)) - 7 * smooth(0.2, 0.8, t) - 19 * smooth(0.7, 1, t) ** 2 + lean;
  const angle = (usual * (dead ? 0.66 : 1) + (r[4] - 0.5) * (dead ? 56 : 7)) * RAD, rise = ((dead ? -10 : 5 - 9 * t) + (r[5] - 0.5) * (dead ? 60 : 11)) * RAD;
  d.copy(f.t).multiplyScalar(Math.cos(angle)).addScaledVector(f.s, sd * Math.sin(angle)).multiplyScalar(Math.cos(rise)).addScaledVector(f.n, Math.sin(rise));
  d.y -= limp * (0.1 + 0.14 * r[6]) * (0.4 + 0.6 * Math.min(1.4, size / 0.045)); d.normalize();
  // its face: the frond's own (`flat`: so the far rung's sheets of four lie), turned some way to the light about its own length ...
  const across = () => { e.crossVectors(n, d); if (e.dot(f.t) < 0) e.negate(); };
  n.copy(f.n).addScaledVector(d, -f.n.dot(d)).normalize(); across();
  const flat = [n.x, n.y, n.z, e.x, e.y, e.z];
  e.copy(UP).addScaledVector(d, -d.y);
  if (e.lengthSq() > 0.02) {
    e.normalize(); const full = Math.acos(clamp(n.dot(e), -1, 1)), turn = Math.min(full * 0.45, 28 * RAD);
    if (full > 0.02) n.multiplyScalar(Math.sin(full - turn) / Math.sin(full)).addScaledVector(e, Math.sin(turn) / Math.sin(full)).normalize();
  }
  across(); flat.push(n.x, n.y, n.z);
  // ... and with one edge over its neighbour, tile over tile
  const roll = ((r[7] - 0.5) * (dead ? 110 : 15) + (dead ? 0 : tile)) * RAD, ca = Math.cos(roll), sa = Math.sin(roll);
  q.copy(n).multiplyScalar(ca).addScaledVector(e, sa); e.multiplyScalar(ca).addScaledVector(n, -sa); n.copy(q);
  foot.copy(f.p).addScaledVector(f.s, sd * radius * 0.5).addScaledVector(f.n, radius * 0.35);
  const arch = h * (dead ? 0.1 + 0.16 * r[5] : 0.035 + 0.06 * r[6]) * (poor ? 1.6 : 1), edge = w * (dead ? 0.2 : 0.09 + 0.06 * r[4]);
  const drop = h * (dead ? 0.1 + 0.2 * r[6] : (0.03 + 0.075 * r[5]) * Math.sqrt(limp)) * (poor ? 2.6 : 1);
  const { out, pressed } = cornersOf({ cell, h, w, eye: EYE, top: 0.74, arch, drop, edge, ear: radius * 0.6, floor });
  if (pressed) n.lerp(UP, Math.min(0.85, pressed / 0.012)).normalize();
  return {
    corners: out, n: n.toArray(), d: d.toArray(), e: e.toArray(), w, h, eye: EYE, top: 0.74, along: (2 * (arch + drop)) / (0.5 * h), across: (2 * (edge + arch * 0.5)) / (0.4 * w),
    cell, beneath, thick: clamp(tone + (r[3] - 0.5) * 0.16, 0.4, 1), sway, anchor, frond, k, sd, step, flat, foot: foot.toArray(), loose: dead || poor,
  };
}

/** The end of a frond, where its last leaflets have grown together. */
function tipOf({ f, size, cell, r, limp, sway, tone, anchor, floor, frond }) {
  const h = size / (1 - cell.foot[1]), w = h * cell.widthRatio, arch = h * 0.03, drop = h * (0.05 + 0.1 * r), edge = w * 0.08;
  d.copy(f.t); d.y -= 0.12 * limp; d.normalize(); n.copy(f.n).addScaledVector(d, -f.n.dot(d)).normalize(); e.crossVectors(n, d); foot.copy(f.p);
  const { out } = cornersOf({ cell, h, w, eye: 0.5, top: 1, arch, drop, edge, ear: -edge * 0.5, floor });
  return { corners: out, n: n.toArray(), d: d.toArray(), e: e.toArray(), w, h, eye: 0.5, top: 1, along: (2 * (arch + drop)) / (0.5 * h), across: (2 * (edge + arch)) / (0.5 * w), cell, beneath: null, thick: tone, sway, anchor, frond, tip: true };
}

// ---- the mesh ----------------------------------------------------------------------------------------------------

// What a rung draws: whether a leaflet has its raised middle; whether four neighbours are one sheet with their picture (`comb`), and the rest wider in return; every how
// manieth of the midrib's rings (0: a strip); whether the scales show.
const RUNGS = [
  { bent: true, comb: false, wide: 1, rings: 1, scales: true },
  { bent: false, comb: false, wide: 1.05, rings: 2, scales: false },
  { bent: false, comb: true, wide: 1.9, rings: 0, scales: false },
];
// corner, how far across its cell (-1: at its midrib, 9: at the upper edge's far end), how far along
const CORNERS = [[0, 0, 0], [1, 1, 0], [2, -1, 0.5], [3, 0, 1], [4, 9, 1]], CORNERS_FLAT = [[0, 0, 0], [1, 1, 0], [3, 0, 1], [4, 9, 1]];
/** Whether across x along looks out of the face: which way round a sheet is wound depends on the side of the frond it stands on. */
const facing = ([ex, ey, ez], [dx, dy, dz], [nx, ny, nz]) => (ey * dz - ez * dy) * nx + (ez * dx - ex * dz) * ny + (ex * dy - ey * dx) * nz > 0;

/**
 * One rung of a plant's fronds as a mesh. `density` thins its leaflets evenly and widens the rest; `center`: the leaf material's uniform for the middle of the crown.
 * @param {MeshSSSNodeMaterial} material  the species' leaf material (leaf-cards.js makeFoliageMaterial)
 */
export function buildFern(plan, material, { detail = 0, density = 1, center = null } = {}) {
  center?.value.set(plan.middle.x, plan.ground - 0.6, plan.middle.z);
  const rung = RUNGS[clamp(detail, 0, RUNGS.length - 1)], { cells } = plan, low = plan.ground + 0.0008, pos = [], nrm = [], uvs = [], own = [], wind = [], anchors = [], sways = [], index = [];
  const vertex = (x, y, z, nx, ny, nz, u, v, thick, sway, anchor) => {
    pos.push(x, Math.max(low, y), z); nrm.push(nx, ny, nz); uvs.push(u, v); own.push(thick, nx, ny, nz);
    wind.push(WIND_DIR.x * sway, 0, WIND_DIR.z * sway); anchors.push(anchor[0], anchor[1], anchor[2]); sways.push(sway); return pos.length / 3 - 1;
  };

  // ---- leaflets
  const keep = clamp(density, 0.05, 1), fours = Math.max(0.55, keep), wide = rung.wide * keep ** -0.7, combs = new Map(); let count = 0;
  const sheet = (l, cell, flat, down) => {                    // `down`: metres under its face, looking down (the spore cases)
    const [u0, v0, u1, v1] = cell.uv, [nx, ny, nz] = l.n, [dx, dy, dz] = l.d, [ex, ey, ez] = l.e, C = l.corners, way = down ? -1 : 1;
    const base = (flat ? CORNERS_FLAT : CORNERS).map(([i, u, v]) => {
      const x = u < 0 ? l.eye : u === 9 ? l.top : u, more = l.tip ? 0 : (x - l.eye) * l.w * (wide - 1);
      const a = i === 2 ? 0 : (x - l.eye > 0 ? 1 : -1) * l.across * 0.5, b = i === 2 ? 0 : (v - 0.5) * 2 * l.along * 0.5;       // rounded: each corner looks a little outward
      const X = nx + ex * a + dx * b, Y = ny + ey * a + dy * b, Z = nz + ez * a + dz * b, len = Math.hypot(X, Y, Z) * way;
      return vertex(C[i * 3] + ex * more - nx * down, C[i * 3 + 1] + ey * more - ny * down, C[i * 3 + 2] + ez * more - nz * down, X / len, Y / len, Z / len, lerp(u0, u1, clamp(x, 0, 1)), lerp(v0, v1, v), l.thick, l.sway, l.anchor);
    });
    const right = facing(l.e, l.d, l.n) !== !!down, tri = (a, b, c) => (right ? index.push(base[a], base[b], base[c]) : index.push(base[a], base[c], base[b]));
    if (flat) { tri(0, 1, 3); tri(0, 3, 2); } else { tri(0, 1, 2); tri(1, 4, 2); tri(4, 3, 2); tri(3, 0, 2); }
  };
  // four neighbours in one sheet: it lies in the frond's plane, so that no steps show between one and the next, and takes its light as the second leaflet does
  const comb = (l) => {
    const cell = plan.fronds[l.frond].state ? cells.oldComb : cells.greenComb, [u0, v0, u1, v1] = cell.uv, [fu, fv] = cell.foot, [nx, ny, nz, ex, ey, ez, lx, ly, lz] = l.flat, [dx, dy, dz] = l.d, C = l.foot, w = l.step * 4.5 * fours ** -0.7, hang = l.h * 0.05;
    const [o, i, up, far] = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => {
      const x = (u - fu) * w, y = (v - fv) * l.h, a = (u - 0.5) * 0.3, b = (v - 0.5) * 0.7, X = lx + ex * a + dx * b, Y = ly + ey * a + dy * b, Z = lz + ez * a + dz * b, len = Math.hypot(X, Y, Z);
      return vertex(C[0] + ex * x + dx * y - nx * hang * v, C[1] + ey * x + dy * y - ny * hang * v, C[2] + ez * x + dz * y - nz * hang * v, X / len, Y / len, Z / len, lerp(u0, u1, u), lerp(v0, v1, v), l.thick, l.sway, l.anchor);
    });
    if (facing([ex, ey, ez], [dx, dy, dz], [nx, ny, nz])) index.push(o, i, far, o, far, up); else index.push(o, far, i, o, up, far);
  };
  for (const l of plan.leaflets) {
    const four = Math.floor(l.k / 4), joined = rung.comb && !l.loose, lot = ((((joined ? four : l.k) * 2 + (l.sd > 0 ? 1 : 0)) * 0.618034 + l.frond * 0.37) % 1);
    if (!l.tip && lot >= (joined ? fours : keep)) continue;
    if (rung.comb && !l.tip) {
      if (joined) { const key = `${l.frond}:${l.sd}:${four}`; if (!combs.has(key) || l.k % 4 === 1) combs.set(key, l); continue; }
      if (l.k % 2) continue;                                   // (dead ones, and the narrow ones of a fertile end: every second, wider)
    }
    sheet(l, l.cell, !rung.bent || (l.h < 0.037 && !l.tip), 0); count++;
    if (l.beneath && !rung.comb) sheet(l, l.beneath, true, 0.0006);
  }
  for (const l of combs.values()) { comb(l); count += 4; }

  // ---- stalks
  const tube = (rings, thick, anchor, sides = 3) => rings.forEach(({ p, n: N, s: S, r, u0, u1, v, sway, joint }, k) => {   // (a three-sided one has its flat side up; joint: a ring that only begins the next picture)
    const first = pos.length / 3;
    for (let j = 0; j <= sides; j++) {
      const a = (-90 + (j * 360) / sides) * RAD, ca = Math.cos(a), sa = Math.sin(a), x = S.x * ca + N.x * sa, y = S.y * ca + N.y * sa, z = S.z * ca + N.z * sa;
      vertex(p.x + x * r, p.y + y * r, p.z + z * r, x, y, z, lerp(u0, u1, j / sides), v, thick, sway, anchor);
    }
    if (k && !joint) for (let j = 0; j < sides; j++) { const a = first - sides - 1 + j, b = first + j; index.push(a, b, a + 1, a + 1, b, b + 1); }
  });
  const every = (list, n0) => list.filter((_, i) => i % n0 === 0 || i === list.length - 1);
  const stalk = (f) => {
    const ring = (s, part, v, joint = false) => { const g = at(f, s, spot()), [u0, , u1] = cells[f.state === 2 ? 'deadStalk' : part].uv; return { ...g, r: f.radius(s) * 1.2, u0, u1, v, sway: f.sway(s), joint }; };
    if (rung.rings) {
      const bare = every(f.rings.filter((s) => s <= f.bare + 1e-6), rung.rings), leafy = every(f.rings.filter((s) => s > f.bare - 1e-6), rung.rings);
      tube([...bare.map((s) => ring(s, 'stalk', lerp(0.03, 0.97, s / f.bare))), ...leafy.map((s, i) => ring(s, 'rib', lerp(0.03, 0.97, (s - f.bare) / (f.L - f.bare)), !i))], f.tone, f.anchor);
      return;
    }
    const strip = [0, f.bare, (f.bare + f.L) / 2].map((s, i) => {
      const { p, n: N, s: S, r, u0, u1, v, sway } = ring(s, i ? 'rib' : 'stalk', i * 0.4 + 0.05);
      return [-1.8 * r, 1.8 * r].map((x, k) => vertex(p.x + S.x * x, p.y + S.y * x, p.z + S.z * x, N.x, N.y, N.z, lerp(u0, u1, k ? 0.45 : 0.05), v, f.tone, sway, f.anchor));
    });
    for (let i = 0; i < 2; i++) { const [a, b] = strip[i], [c, far] = strip[i + 1]; index.push(a, b, c, b, far, c); }
  };
  // a papery scale: one long triangle, its foot on what it grows from
  const scale = (p, dir, N, long, across, thick, sway, anchor, cell = cells.scale) => {
    const [u0, v0, u1, v1] = cell.uv, S = new Vector3().crossVectors(N, dir).normalize().multiplyScalar(across / 2), put = (x, y, z, u, v) => vertex(x, y, z, N.x, N.y, N.z, u, v, thick, sway, anchor);
    index.push(put(p.x - S.x, p.y - S.y, p.z - S.z, u0, v0), put(p.x + S.x, p.y + S.y, p.z + S.z, u1, v0), put(p.x + dir.x * long, p.y + dir.y * long, p.z + dir.z * long, (u0 + u1) / 2, v1));
  };
  /** One that stands off a stalk: `g` the place, `out` the way out of it. */
  const standing = (g, out, r, { off, long, wide: across }, thick, sway, anchor, cell) => scale(g.p.clone().addScaledVector(out, r), g.t.clone().multiplyScalar(Math.cos(off)).addScaledVector(out, Math.sin(off)), out.clone().addScaledVector(g.t, -Math.sin(off)).normalize(), long, across, thick, sway, anchor, cell);
  if (cells) for (const f of plan.fronds) stalk(f);
  if (cells && rung.scales) for (const f of plan.fronds) for (const h of f.scales) {
    const g = at(f, h.s, spot()); standing(g, g.s.clone().multiplyScalar(Math.cos(h.round)).addScaledVector(g.n, Math.sin(h.round)), f.radius(h.s) * 0.8, h, f.tone, f.sway(h.s), f.anchor, cells.scale);
  }

  // ---- the crooks of April: the coil in its silver skin, the stalk green under pale scales
  if (cells) for (const { rings, anchor, scales } of plan.crooks) {
    const [skip, sides] = [[1, 5], [2, 4], [3, 3]][clamp(detail, 0, 2)], straight = rings.filter((r) => !r.coiled), coil = rings.filter((r) => r.coiled);
    const dress = (r, cell, v, joint) => ({ ...r, u0: cell.uv[0], u1: cell.uv[2], v, sway: 0.02 * (r.coiled ? 1 : r.v), joint });
    tube([...every(straight, skip).map((r) => dress(r, cells.rib, lerp(0.45, 0.95, r.v))), ...every(coil, skip).map((r, i) => dress(r, cells.crook, 0.86 - 0.43 * r.v, !i))], 0.75, anchor, sides);
    if (rung.scales) for (const h of scales) {
      const x = h.at * (straight.length + 6), r = rings[Math.min(rings.length - 1, Math.floor(x))], next = rings[Math.min(rings.length - 1, Math.floor(x) + 1)];
      standing({ p: r.p.clone().lerp(next.p, x % 1), t: r.t }, r.n.clone().multiplyScalar(Math.cos(h.round)).addScaledVector(r.s, Math.sin(h.round)), r.r * 0.9, h, 0.9, 0.02, anchor, cells.silver);
    }
  }

  // ---- on the crown: stubs of broken stalks, and near by its shaggy scales
  if (cells && detail < 2) for (const { top, thick, stubs, scales } of plan.crowns) {
    const [u0, , u1] = cells.deadStalk.uv, still = [0, 0, 0];
    for (const b of stubs) {
      const a = b.lean * RAD, h = new Vector3(Math.cos(b.az), 0, Math.sin(b.az)), p = top.clone().addScaledVector(h, thick * 0.8), t = h.clone().multiplyScalar(Math.sin(a)).addScaledVector(UP, Math.cos(a));
      const frame = { n: h.clone().multiplyScalar(-Math.cos(a)).addScaledVector(UP, Math.sin(a)), s: new Vector3(-Math.sin(b.az), 0, Math.cos(b.az)), u0, u1, sway: 0 }; p.y = lerp(plan.ground + 0.003, top.y, b.up);
      tube([{ ...frame, p, r: 0.0036, v: 0.02 }, { ...frame, p: p.clone().addScaledVector(t, b.long), r: 0.0022, v: 0.02 + b.long * 5 }], 0.7, still);
    }
    if (rung.scales) for (const h of scales) scale(h.p, h.d, h.n, h.long, h.wide, 0.75, 0, still);
  }

  const g = new BufferGeometry();
  for (const [name, array, size] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uvs, 2], ['aThickness', own, 4], ['aWindVec', wind, 3], ['aAnchorPos', anchors, 3]]) g.setAttribute(name, new BufferAttribute(new Float32Array(array), size));
  if (detail > 0) g.setAttribute('aWind', new BufferAttribute(new Float32Array(sways), 1));   // (the grove's copies of a far rung sway by this)
  g.setIndex(index); g.userData.exportAttributes = ['position', 'normal', 'uv'];              // (the others drive this app's shader only)
  g.computeBoundingBox(); g.computeBoundingSphere();
  const mesh = new Mesh(g, forGroves(material)); mesh.name = 'fern'; mesh.castShadow = true; mesh.receiveShadow = true;
  Object.assign(mesh.userData, { leafCount: count, frondCount: plan.fronds.length });
  Object.defineProperty(mesh.userData, 'plan', { value: plan });                              // (every frond and leaflet, to look at; not enumerable, so no copy and no file takes it along)
  return mesh;
}

/** The leaf material lights every leaflet by its own lean (leaf-light.js); here it only gets the twin that a grove's copies need, whose wind comes by the plant. */
export function forGroves(material) {
  if (!material?.isNodeMaterial || material.userData.groveTwin) return material;
  material.userData.groveTwin = () => {
    const twin = new MeshSSSNodeMaterial({ map: material.map, normalMap: material.normalMap, roughnessMap: material.roughnessMap, color: material.color.clone(), roughness: material.roughness, metalness: 0, side: material.side, alphaTest: material.alphaTest });
    if (material.map) { const texel = texture(material.map); twin.colorNode = texel.rgb.mul(attribute('aThickness', 'vec4').x.sub(0.7).mul(0.45).add(1)); twin.opacityNode = texel.a; }
    for (const k of ['thicknessColorNode', 'thicknessDistortionNode', 'thicknessAmbientNode', 'thicknessAttenuationNode', 'thicknessPowerNode', 'thicknessScaleNode', 'setupLightingModel']) twin[k] = material[k];
    twin.positionNode = instancedBarkWindPosition(); return twin;
  };
  return material;
}
