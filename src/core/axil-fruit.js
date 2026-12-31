// The fruit in the leaf axils of a vine that winds (twining.js), an Oriental bittersweet's: along a whole side shoot, from every other axil or so, a stalk of a centimetre with two, three or four on it.
// In June they are green balls the size of a small pea with the style still standing on them, by September yellow; in October each splits in three, the boat-shaped valves bend back, and between them hangs
// a glossy scarlet heart in three lobes. That stays all winter, while the valves go one by one and the birds take some of the hearts.
//
// Which shoots bear, which axils and how many is drawn from streams of the plant's own by the name of the place (Rng.own), so that a dial moves the season, or how much there is, and nothing else. The skins
// are cut from photographs (scripts/texture/recipes/oriental_bittersweet_fruit.json); every body is round and every valve bent, close by and from some steps away.

import { Vector3, Matrix4 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { facet, piece } from './flower-cards.js';
import { crossOf, put, rod } from './racemes.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const CAPSULES = {
  most: 0.5,                 // of the side shoots, so many bear when the dial says 1
  axils: 0.5, long: 0.3,     // on one that bears: how many of its axils; and how many long shoots bear, against the short ones
  each: 4.8,                 // up to so many on a stalk
  stalk: [0.005, 0.011], pedicel: [0.005, 0.01], thick: 0.0004, // the common stalk, each one's own (m), and their radius
  ball: [0.0021, 0.0041], heart: 0.0039, // the radius of a fruit just set and of a ripe one, and of the heart (m)
  near: [70, 280],           // so many are drawn in full close by, those a walker comes near; up to so many simpler; the rest simpler still
};

/**
 * What hangs where (species.foliage): fruit: how much of it (0..1), fruitStage: 0 just set, 0.2 June, 0.55 September, 1 October, 1.3 the end of winter, fruitSize: x
 * @param terminals  the places of leaves, from generateTwiner: { axil, of, short, bare }
 * @returns {Map} for blooms.js buildBlooms
 */
export function planAxilFruit(terminals, cfg, rng, spec) {
  const k = { ...CAPSULES, ...spec.head }, plan = new Map(), much = cfg.bloomOff ? 0 : clamp(cfg.fruit ?? 0.3), stage = cfg.fruitStage ?? 1, size = cfg.fruitSize ?? 1, shoots = new Map(), all = []; if (!(much > 0)) return plan;
  for (const s of terminals) {
    const q = s.axil; if (!q || s.bare || q.small < 0.75) continue; // (none in the axils of leaves that have just unfolded, nor on old wood)
    if (!shoots.has(s.of)) shoots.set(s.of, rng.own(`shoot:${s.of}`).next()); if (shoots.get(s.of) > much * k.most * (s.short ? 1 : k.long)) continue;
    const r = rng.own(`axil:${q.key}`), n = Array.from({ length: 6 }, () => r.next()); if (n[0] > k.axils) continue;
    const x = new Vector3().crossVectors(q.on, q.way), way = q.way.clone().multiplyScalar(0.55).addScaledVector(q.on, 0.5 * n[1]).addScaledVector(x, 1.3 * (n[2] - 0.5)).addScaledVector(q.pole ? q.out : UP, 0.35).normalize();
    const units = grow(k, r, way, stage, size, 1 + Math.floor(k.each * n[3] ** 1.25)); if (units.length) all.push({ s, q, units, rnd: n[4], rank: Math.max(0, q.foot.y - 1.8) + 0.9 * n[5], way });
  }
  const seen = lerp(0.45, 1, smooth(0.3, 0.9, stage)); // (green among green leaves they are hardly noticed)
  let drawn = 0; for (const { s, q, units, rnd } of all.sort((a, b) => a.rank - b.rank)) {
    const full = drawn < k.near[0] * seen ? 0 : drawn < k.near[1] * seen ? 1 : 2; drawn += units.length; const from = q.foot.clone(), lods = [full, seen < 0.6 ? 3 : 2, 3].map((detail) => draw(units, k, spec.pieces, detail));
    plan.set({ stem: s, i: 0 }, { name: 'head', piece: { lods, height: 0.03, radius: 0.02, foot: k.thick * 2, top: [0, 0], hub: new Vector3(), snow: false, units }, matrix: new Matrix4().makeTranslation(from.x, from.y, from.z), wind: q.w, centre: from, clear: 0, rnd, coarser: 0 });
  }
  return plan;
}

/** One stalk's fruit, in metres from the axil: each { from, knee, at: where the fruit begins, a: which way it looks, open, r, part, valves: which of the three are left, ... }. The same draws whatever has become of them. */
function grow(k, rng, way, stage, size, many) {
  const out = [], long = rng.range(...k.stalk) * Math.sqrt(size), fork = way.clone().multiplyScalar(long), [x, y] = crossOf(way), first = rng.range(0, TAU);
  for (let i = 0; i < 5; i++) {
    const n = Array.from({ length: 10 }, () => rng.next()); if (i >= many) continue;
    const own = stage + 0.24 * (n[0] - 0.5), lone = many === 1, g = first + i * 2.4 + 0.5 * (n[1] - 0.5), lean = (lone ? 0.25 : lerp(35, 80, n[2]) * RAD), far = rng.range(...k.pedicel) * lerp(0.6, 1, smooth(0, 0.5, own)) * Math.sqrt(size);
    if (n[9] < 0.42 * smooth(1.02, 1.5, own)) continue; // (a bird has had it)
    const d = way.clone().multiplyScalar(Math.cos(lean)).addScaledVector(x, Math.sin(lean) * Math.cos(g)).addScaledVector(y, Math.sin(lean) * Math.sin(g)).normalize(), a = d.clone().addScaledVector(DOWN, lerp(0.15, 1.5, n[3])).normalize(), knee = fork.clone().addScaledVector(d, far * 0.55), at = knee.clone().addScaledVector(a, far * 0.45);
    const open = smooth(0.88, 1.02, own), r = size * lerp(0.9, 1.1, n[4]) * (open > 0.05 ? k.heart : lerp(...k.ball, smooth(0, 0.42, own)));
    out.push({ from: fork, knee, at, a, r, open, size, part: open > 0.05 ? 'heart' : own + 0.18 * (n[5] - 0.5) > 0.42 ? 'yellow' : 'green', bent: lerp(88, 128, n[6]) * RAD * lerp(0.55, 1, open), spin: n[7] * TAU, dry: smooth(0.7, 0.95, own), valves: [0, 1, 2].filter((v) => (n[8] * 7.31 + v * 0.37) % 1 >= 0.8 * smooth(1.05, 1.5, own)), rnd: n[8] });
  }
  return out;
}

const _p = new Vector3(), _n = new Vector3();
/** A round body about `c`, its tip toward `a`: rings at these angles from its tip (deg); its skin goes half round it and back. `lobes`: how far three ribs stand out; `drop`: how far its foot is drawn out toward its stalk. */
export function ball(S, q, c, a, spin, R, rings, sides, { lobes = 0, drop = 0 } = {}) {
  const [x0, y0] = crossOf(a), x = x0.clone().multiplyScalar(Math.cos(spin)).addScaledVector(y0, Math.sin(spin)), y = new Vector3().crossVectors(a, x), [u0, v0, u1, v1] = q.uv, half = Math.ceil(sides / 2); let before = null;
  for (const [i, deg] of rings.entries()) {
    const h = Math.cos(deg * RAD), w = Math.sin(deg * RAD), back = h < 0 ? 1 - drop * h * h : 1, ring = [];
    for (let j = 0; j <= sides; j++) {
      const g = (j / sides) * TAU, run = j <= half ? j / half : (sides - j) / (sides - half), out = w * (1 + lobes * Math.cos(3 * g)) * (h < 0 ? 1 - 0.5 * drop * h * h : 1);
      _n.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); _p.copy(c).addScaledVector(a, R * h * (h < 0 ? 2 - back : 1)).addScaledVector(_n, R * out); _n.multiplyScalar(w).addScaledVector(a, h).normalize();
      ring.push(put(S, _p, _n, lerp(u0, u1, 0.04 + 0.92 * run), lerp(v1, v0, 0.03 + 0.94 * (deg / 180)), 1));
    }
    if (before) for (let j = 0; j < sides; j++) { if (rings[i - 1] > 0) facet(S, before[j], before[j + 1], ring[j]); if (deg < 180) facet(S, before[j + 1], ring[j + 1], ring[j]); }
    before = ring;
  }
}

/** A thin stalk as one triangle, its point where it begins. */
export function thread(S, q, from, to, half) {
  const [u0, v0, u1, v1] = q.uv, d = to.clone().sub(from).normalize(), [x, n] = crossOf(d);
  facet(S, put(S, _p.copy(to).addScaledVector(x, half), n, u1, v1, 1), put(S, _p.copy(to).addScaledVector(x, -half), n, u0, v1, 1), put(S, from, n, (u0 + u1) / 2, v0, 1));
}

const FULL = [0, 46, 100, 180], ROUND = [0, 62, 118, 180], SIMPLE = [0, 90, 180];
/** detail 0: in full; 1: a simpler body, valves folded once; 2: for a few steps away; 3: from afar all fruit of a stalk is one body, with a valve or two. */
function draw(units, k, P, detail) {
  const S = new Shape({ pieces: P }), stalk = (u) => P.stalk[u.dry > 0.5 ? 'brown' : 'green'][0], skin = (u) => (u.part === 'heart' ? P.heart.scarlet[0] : P.ball[u.part][0]), t = k.thick; if (!units.length) return S.done();
  if (detail === 3) {
    const u = units[0], c = units.reduce((m, o) => m.addScaledVector(o.at, 1 / units.length).addScaledVector(o.a, o.r / units.length), new Vector3()), wide = Math.sqrt(units.reduce((m, o) => m + o.r ** 2, 0)); ball(S, skin(u), c, u.a, u.spin, wide * 1.2, SIMPLE, 3, {});
    const all = units.reduce((m, o) => m + (o.open > 0.3 ? o.valves.length : 0), 0); if (all) { const [x] = crossOf(u.a); for (const e of all > 2 ? [1, -1] : [1]) valve(S, P, u, c.clone().addScaledVector(u.a, -wide), x.clone().multiplyScalar(e), Math.PI / 2, Math.sqrt(all / (all > 2 ? 2 : 1)) * u.size * 0.95, true); }
    return S.done();
  }
  if (detail === 0) rod(S, stalk(units[0]), [new Vector3(), units[0].from], [t * 1.5, t * 1.2], 3, 1);
  for (const u of units) {
    const red = u.part === 'heart', c = u.at.clone().addScaledVector(u.a, u.r * (red ? 1.05 : 0.96)), [rings, sides, wide] = [[FULL, 6, 1], [ROUND, 5, 1.06], [SIMPLE, 4, 1.12]][detail]; // (a body of few sides, a little larger, covers as much as a round one)
    if (detail === 0) rod(S, stalk(u), [u.from, u.knee, u.at], [t, t, t * 1.3], 3, 1); else thread(S, stalk(u), detail === 1 ? u.from : new Vector3(), u.at, t * 1.6);
    ball(S, skin(u), c, u.a, u.spin, u.r * wide, rings, sides, red ? { lobes: detail ? 0 : 0.055, drop: 0.12 } : {});
    if (u.part !== 'heart') { if (detail === 0) thread(S, stalk(u), c.clone().addScaledVector(u.a, u.r + 0.0022 * u.size), c.clone().addScaledVector(u.a, u.r * 0.9), t); continue; } // (its style)
    const [x0, y0] = crossOf(u.a); for (const v of u.valves) { const g = u.spin + Math.PI / 3 + (v * TAU) / 3; valve(S, P, u, u.at, x0.clone().multiplyScalar(Math.cos(g)).addScaledVector(y0, Math.sin(g)), u.bent + 0.16 * Math.sin(v * 2.1 + u.rnd * 9), u.size, detail > 0); }
  }
  return S.done();
}

/** One valve: from the foot of the fruit toward `side`, bent back by so much from the way the fruit looks; its inside, a boat with raised margins, looks where the heart hangs. */
function valve(S, P, u, foot, side, bent, z, plain) {
  const way = u.a.clone().multiplyScalar(Math.cos(bent)).addScaledVector(side, Math.sin(bent)), face = side.clone().multiplyScalar(-Math.cos(bent)).addScaledVector(u.a, Math.sin(bent));
  const q = P.valve.yellow[0]; piece(S, { ...q, mm: [q.mm[0] * 1.4, q.mm[1]] }, foot, way, face, z * 0.82, { plain, bend: [0, 1.7, 1, -0.6], aside: -0.55, along: [-0.2, 0, -0.35, 0] }); // (the photograph shows it aslant: laid flat it is broader)
}
