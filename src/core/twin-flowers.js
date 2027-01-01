// The flowers of a Japanese honeysuckle: two together on a short stalk out of every leaf axil toward the end of a shoot. Each is a thin tube of two centimetres that parts into two lips, a broad one that stands up, bends back and
// ends in four lobes, and a narrow strap below it that rolls under; out of the mouth stand five long stamens and a style, bowed up at their ends. A flower opens white and is egg-yellow on its third day, so that toward the tip of
// a shoot there are buds, then white pairs, then yellow ones, and lower down nothing any more but, from September on, two and two, shining black berries.
//
// Which shoots flower, which axils and how far each pair has come is drawn from streams of the plant's own by the name of the place (Rng.own). The parts are cut from photographs with their outlines
// (scripts/texture/recipes/japanese_honeysuckle_flowers.json); close by every lip is a bent sheet, the tube is round and every stamen is there; from a few steps away a flower is itself seen from the side, on two cards that cross.

import { Vector3, Matrix4 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { facet, piece } from './flower-cards.js';
import { crossOf, put, rod } from './racemes.js';
import { sack, sheet } from './spurred-flowers.js';
import { ball, thread } from './axil-fruit.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const TWINS = {
  most: 0.06, long: 1.8,     // of the side shoots, so many flower when the dial says 1; and how many long shoots, against the short ones
  axils: 0.96, back: [0.09, 0.15], hidden: 4, // on one that does: how many of its axils, as far back from its tip as this (m), unless more leaves than that are before them
  stalk: [0.007, 0.024], thick: 0.0005, // the stalk two flowers share (m), and its radius
  spread: [26, 52],          // how far the two lean apart (deg off the stalk each)
  bunch: 4,                  // green buds at the shoot's very end
  berry: 0.0033, sets: 0.62, // a ripe berry's radius (m); how many pairs set fruit
  late: 0.14,                // of the shoots that flower, so many do it again in September
  grown: [0.12, 0.3],        // it begins to flower when its oldest wood is so old, and flowers in full from that on (in shares of `age`)
  near: 26,                  // so many flowers are drawn in full close by, those a walker comes near; the rest with fewer turns, but every one in the round
};
const OPEN = 0.3, CREAM = 0.5, YELLOW = 0.62, OVER = 0.9, SET = 0.97, RIPE = 1.12;

/**
 * What stands where (species.foliage): flowers: how many (0..1), bloomStage: 0 in bud, 0.5 June, 1.25 September with its berries, 1.6 the end of winter, headSize: x
 * @param terminals  the places of leaves, from generateTwiner: { axil, of, short, bare }
 * @returns {Map} for blooms.js buildBlooms
 */
export function planTwins(terminals, cfg, rng, spec) {
  const k = { ...TWINS, ...spec.head }, plan = new Map(), much = cfg.bloomOff ? 0 : clamp(cfg.flowers ?? 0.35) * smooth(...k.grown, terminals.reduce((old, s) => Math.max(old, s.axil?.wood ?? 0), 0)), stage = cfg.bloomStage ?? 0.5, size = cfg.headSize ?? 1, tips = new Map(), shoots = new Map(), all = []; if (!(much > 0)) return plan;
  for (const s of terminals) if (s.axil && !(tips.get(s.of)?.axil.u >= s.axil.u)) tips.set(s.of, s);
  // they flower where the light is: at the ends of those shoots that have few leaves before them, and there in those axils that have
  const cell = 0.12, at = (p, dx = 0, dy = 0, dz = 0) => `${Math.floor(p.x / cell) + dx},${Math.floor(p.y / cell) + dy},${Math.floor(p.z / cell) + dz}`, near = new Map(); for (const s of terminals) if (s.axil && !s.bare) { const c = at(s.axil.foot); if (near.has(c)) near.get(c).push(s.axil.foot); else near.set(c, [s.axil.foot]); }
  const before = ({ foot: p, face }) => { // (leaves whose foot lies within so far of the line that leads from there out of the mat, a foot or so long)
    const way = (face ?? UP).clone(), hides = new Set(); if (face) way.y *= 0.5; way.normalize(); for (let l = 0.03; l < 0.4; l += 0.06) { const on = _q.copy(p).addScaledVector(way, l); for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const o of near.get(at(on, x, y, z)) ?? []) { _p.subVectors(o, p); const t = _p.dot(way); if (t > 0.015 && t < 0.42 && _p.addScaledVector(way, -t).lengthSq() < 0.042 ** 2) hides.add(o); } }
    return hides.size;
  };
  // every shoot draws its lot, better ones the more light it has, and as many flower as fall to a plant with so many shoots, the best lots first: more on the dial adds some and takes none away
  for (const [of, s] of tips) { if (s.bare) continue; const r = rng.own(`shoot:${of}`), lot = r.next(), lit = lerp(3, 0.06, smooth(0, 7, before(s.axil))) * (s.short ? 1 : k.long); shoots.set(of, { rank: lot / lit, lit, back: r.next(), again: r.next() }); }
  let many = 0.5; for (const q of shoots.values()) many += Math.min(1, much * k.most * q.lit); [...shoots.values()].sort((a, b) => a.rank - b.rank).forEach((q, i) => { q.flowers = i + 1 <= many; });
  const those = [...shoots.values()].filter((q) => q.flowers).sort((a, b) => a.again - b.again); if (stage > 1 && stage < 1.4) those.forEach((q, i) => { q.late = i < k.late * those.length; });
  for (const s of terminals) {
    const q = s.axil, shoot = shoots.get(s.of); if (!q || s.bare || !shoot?.flowers) continue;
    const { late } = shoot, blooms = late || stage < 0.9, tip = tips.get(s.of), far = tip.axil.u - q.u, r = rng.own(`axil:${q.key}`), n = Array.from({ length: 6 }, () => r.next()), bare = far > lerp(...k.back, shoot.back) || n[0] > k.axils || before(q) > k.hidden; if (bare && !(blooms && s === tip)) continue;
    const own = Math.min(blooms ? SET - 0.03 : Infinity, (blooms ? (late ? 0.5 : stage) + 6.5 * (far - 0.038) : stage + 0.9 * (far - 0.1)) + 0.12 * (n[1] - 0.5)); // (the lowest of a shoot is the oldest: buds at its tip, white ones behind them, yellow ones a hand's breadth farther back)
    const way = q.way.clone().multiplyScalar(0.45).addScaledVector(q.on, 0.4).addScaledVector(q.face ?? (q.pole ? q.out : UP), 0.9).addScaledVector(new Vector3(n[2] - 0.5, n[3] - 0.3, n[4] - 0.5), 0.5).normalize();
    const units = bare ? [] : grow(k, r, way, own, size); if (blooms && s === tip) units.push(...bunch(k, rng.own(`tip:${s.of}`), q, size)); if (units.length) all.push({ s, q, units, rnd: n[5], rank: Math.max(0, q.foot.y - 1.8) + 0.9 * n[4] });
  }
  let drawn = 0; for (const { s, q, units, rnd } of all.sort((a, b) => a.rank - b.rank)) {
    const full = drawn < k.near ? 0 : 1; drawn += units.filter((u) => u.part === 'flower').length; const from = q.foot.clone(), lods = [full, 2, 3].map((detail) => draw(units, k, spec.pieces, detail));
    plan.set({ stem: s, i: 0 }, { name: 'head', piece: { lods, height: 0.05, radius: 0.04, foot: k.thick * 2, top: [0, 0], hub: new Vector3(), snow: false, units }, matrix: new Matrix4().makeTranslation(from.x, from.y, from.z), wind: q.w, centre: from, clear: 0, rnd, coarser: 0 });
  }
  return plan;
}

/** The two on one stalk, in metres from the axil: each { part, fork, at: where it begins, a: the way its tube sets out, up: toward its upper lip, z: its size (x life), own: how far it has come, ... }. The same draws whatever has become of them. */
function grow(k, rng, way, own, size) {
  const n = Array.from({ length: 6 }, () => rng.next()), fork = way.clone().multiplyScalar(rng.range(...k.stalk) * Math.sqrt(size)), level = new Vector3().crossVectors(way, UP); if (level.lengthSq() < 0.05) level.set(Math.cos(n[0] * TAU), 0, Math.sin(n[0] * TAU)); level.normalize(); level.applyAxisAngle(way, 1.1 * (n[1] - 0.5)); const out = [], leafy = new Vector3().crossVectors(way, level).normalize();
  for (const e of [1, -1]) {
    const m = Array.from({ length: 6 }, () => rng.next()), age = own + 0.05 * (m[0] - 0.5), lean = lerp(...k.spread, m[1]) * RAD, part = age < OPEN ? 'bud' : age < OVER ? 'flower' : age < SET ? null : n[2] < k.sets * (1 - 0.7 * smooth(1.3, 1.6, age)) ? 'berry' : null; if (!part) continue;
    const a = way.clone().multiplyScalar(Math.cos(lean)).addScaledVector(level, e * Math.sin(lean)).normalize(); if (part === 'berry') { const r = k.berry * size * lerp(0.55, 1, smooth(SET, RIPE, age)) * lerp(0.92, 1.08, m[2]) * lerp(1, 0.8, smooth(1.35, 1.6, age)), side = level.clone().multiplyScalar(e).addScaledVector(way, 0.35).normalize(); out.push({ part, fork, leafy, at: fork.clone().addScaledVector(side, r * 0.8), a: side.addScaledVector(DOWN, 0.2).normalize(), r, own: age, ripe: age + 0.1 * (m[3] - 0.5) > RIPE - 0.04, spin: m[4] * TAU, rnd: m[5] }); continue; }
    const up = way.clone().addScaledVector(a, -way.dot(a)).addScaledVector(level, 0.5 * (m[2] - 0.5)).addScaledVector(a, 0).normalize(); up.addScaledVector(a, -up.dot(a)).normalize(); // (its broad lip toward the other flower, its mouth away from it)
    const z = size * lerp(0.88, 1.12, m[3]) * (part === 'bud' ? lerp(0.45, 0.98, smooth(0, OPEN, age)) : 1); out.push({ part, fork, leafy, at: fork, a, up, z, own: age, day: age + 0.06 * (m[4] - 0.5) > YELLOW ? 'yellow' : age > CREAM ? 'cream' : 'white', tired: smooth(YELLOW, OVER, age), rnd: m[5], turn: m[4] });
  }
  return out;
}

/** The youngest at a shoot's very end: a bunch of green clubs of every size, the least in its middle. `q`: the last place of its leaves. */
function bunch(k, rng, q, size) {
  const axis = q.on.clone().addScaledVector(q.face ?? UP, 0.45).normalize(), x = new Vector3().crossVectors(axis, Math.abs(axis.y) > 0.9 ? new Vector3(1, 0, 0) : UP).normalize(), y = new Vector3().crossVectors(axis, x), fork = q.on.clone().multiplyScalar(0.96 * Math.min(0.04, q.left)), spin = rng.next() * TAU;
  return Array.from({ length: k.bunch }, (_, i) => {
    const m = [rng.next(), rng.next(), rng.next(), rng.next()], g = spin + i * 2.4, lean = lerp(0.1, 0.66, (i + m[0]) / k.bunch), a = axis.clone().multiplyScalar(Math.cos(lean)).addScaledVector(x, Math.cos(g) * Math.sin(lean)).addScaledVector(y, Math.sin(g) * Math.sin(lean)), up = axis.clone().addScaledVector(a, -axis.dot(a)).normalize();
    return { part: 'bud', green: true, first: !i, size, fork, leafy: x, at: fork, a, up, z: size * lerp(0.28, 0.68, (i + m[1]) / k.bunch), own: 0.1, day: 'white', tired: 0, rnd: m[2], turn: m[3] };
  });
}

const _p = new Vector3(), _q = new Vector3();
/** A way that starts along `a` and turns by so many degrees toward `up` (below 0: away from it) at each of these lengths (mm): the places, and which way is up there. */
function bowed(from, a, up, steps, z) {
  const out = [{ p: from.clone(), d: a.clone(), n: up.clone() }]; let l0 = steps[0][0]; for (const [i, [l, deg]] of steps.entries()) { if (!i) continue; const g = ((deg + steps[i - 1][1]) / 2) * RAD, d = a.clone().multiplyScalar(Math.cos(g)).addScaledVector(up, Math.sin(g)), h = deg * RAD; out.push({ p: out[i - 1].p.clone().addScaledVector(d, ((l - l0) * z) / 1000), d: a.clone().multiplyScalar(Math.cos(h)).addScaledVector(up, Math.sin(h)), n: up.clone().multiplyScalar(Math.cos(h)).addScaledVector(a, -Math.sin(h)) }); l0 = l; }
  return out;
}

/** One lip as a sheet along its bowed middle: `half`, how wide it is to either side there (mm on its picture), `round`: how far it lies round the flower's mouth (0 flat .. 1 half a tube); `sign`: 1 the upper one, whose inside looks down into the mouth. */
function lip(S, q, line, side, rows, z, sign, front, shade, cols) {
  const m = z / 1000; sheet(S, q, rows.map(({ y, half, round }, i) => cols.map((c) => {
    const { p, n } = line[i], x = c * half, g = round * (Math.PI / 2) * c, wide = round > 0.02 ? (half * Math.sin(g)) / (round * (Math.PI / 2)) : x, deep = round > 0.02 ? (half * (1 - Math.cos(g))) / (round * (Math.PI / 2)) : 0;
    return { x, y, p: p.clone().addScaledVector(side, wide * m).addScaledVector(n, -sign * deep * m) };
  })), front, shade, cols.length > 2 ? 0.88 : 1);
}

/** Thin threads that leave the mouth together and bow up at their ends. */
function filament(S, q, points, half, face) {
  const [u0, v0, u1, v1] = q.uv, u = (u0 + u1) / 2; let before = null;
  for (const [i, p] of points.entries()) {
    const d = points[Math.min(points.length - 1, i + 1)].clone().sub(points[Math.max(0, i - 1)]).normalize(), x = new Vector3().crossVectors(d, face).normalize(), n = new Vector3().crossVectors(x, d).normalize(), v = lerp(v0, v1, 0.3 + (0.4 * i) / points.length);
    const now = [put(S, _p.copy(p).addScaledVector(x, half), n, lerp(u, u1, 0.4), v, 1), put(S, _p.copy(p).addScaledVector(x, -half), n, lerp(u, u0, 0.4), v, 1)]; if (before) { facet(S, before[0], before[1], now[0]); facet(S, before[1], now[1], now[0]); } before = now;
  }
}

/** An open flower in the round. `plain`: with fewer turns. */
function flower(S, P, u, plain) {
  const { z, a, up } = u, m = z / 1000, tone = u.day, side = new Vector3().crossVectors(a, up).normalize(), sag = lerp(-4, 10, u.turn) + 8 * u.tired, T = lerp(17, 21, u.rnd);
  const tube = bowed(u.at, a, up, plain ? [[0, -sag], [T, sag * 0.6]] : [[0, -sag], [T * 0.55, 0], [T, sag * 0.6]], z), mouth = tube.at(-1); sack(S, P.tube[tone][0], tube.map((t) => t.p), plain ? [0.95 * m, 2 * m] : [0.95 * m, 0.95 * m, 2 * m], plain ? [0, 1] : [0, 0.5, 1], plain ? 3 : 4, up, 0.96);
  // the upper lip goes on where the tube ends, full and round, stands up and rolls back, its lobes last; the lower one is a strap that drops and ends in a hook. (t: how far along it; g: how much of its turn it has made by then)
  const over = Math.min(174, lerp(112, 158, (u.rnd * 7.3) % 1) + 25 * u.tired), down = Math.max(-190, lerp(-138, -180, (u.turn * 5.7) % 1) - 20 * u.tired), top = P.upper[tone][0], strap = P.lower[tone][0], L = top.long * 1.025, l = strap.mm[1], hw = strap.mm[0] / 2;
  const hood = plain ? [[0, 0, 2.6, 0.9], [0.32, 0.22, 4.5, 0.5], [0.68, 0.6, 5.3, 0.3], [1, 1, 5.3, 0.1]] : [[0, 0, 2.6, 0.9], [0.24, 0.14, 4.2, 0.6], [0.48, 0.36, 5.1, 0.42], [0.74, 0.68, 5.3, 0.28], [1, 1, 5.3, 0.1]];
  lip(S, top, bowed(mouth.p.clone().addScaledVector(mouth.n, 0.9 * m), mouth.d, mouth.n, hood.map(([t, g]) => [L * t, lerp(6, over, g)]), z), side, hood.map(([t, , half, round]) => ({ y: L * t, half, round })), z, 1, mouth.d, 1, plain ? [-1, 1] : [-1, 0, 1]);
  const hook = plain ? [[0, 0, 0.8], [0.56, 0.42, 0.92], [1, 1, 0.4]] : [[0, 0, 0.8], [0.3, 0.2, 0.88], [0.58, 0.44, 0.94], [0.84, 0.76, 0.82], [1, 1, 0.34]];
  lip(S, strap, bowed(mouth.p.clone().addScaledVector(mouth.n, -1.2 * m), mouth.d, mouth.n, hook.map(([t, g]) => [l * t, lerp(-12, down, g)]), z), side, hook.map(([t, , half]) => ({ y: l * t, half: hw * half, round: 0 })), z, -1, mouth.d, 1, [-1, 1]);
  // five stamens, bowed up at their ends, and the style between and beyond them
  const pale = P.tube.white[0], reach = lerp(19, 25, (u.rnd * 3.1) % 1); for (let i = 0; i < (plain ? 3 : 6); i++) {
    const last = i === (plain ? 2 : 5), g = last ? 0.1 : (i / (plain ? 1 : 4) - 0.5) * 1.05 + 0.12 * Math.sin(i * 5.1 + u.rnd * 9), drop = last ? 0.02 : -0.16 - 0.3 * u.tired - 0.18 * ((i * 0.37 + u.turn) % 1), dir = mouth.d.clone().addScaledVector(side, Math.sin(g)).addScaledVector(mouth.n, drop).normalize(), far = reach * (last ? 1.12 : lerp(0.86, 1.05, (i * 0.61 + u.rnd) % 1)), lift = lerp(6, 13, (i * 0.43 + u.turn) % 1) * (1 - 0.6 * u.tired);
    const from = mouth.p.clone().addScaledVector(mouth.n, -0.3 * m), points = (plain ? [0, 0.6, 1] : [0, 0.32, 0.58, 0.8, 1]).map((t) => from.clone().addScaledVector(dir, far * (t - 0.12 * t * t * t) * m).addScaledVector(mouth.n, (t * t * t * lift - 2.4 * Math.sin(Math.PI * t)) * m)), end = points.at(-1), d = end.clone().sub(points.at(-2)).normalize();
    filament(S, pale, points, 0.24 * m, mouth.n.clone().addScaledVector(side, i % 2 ? 0.9 : -0.9)); /* (aslant, so that no side sees them all from their edge) */ if (plain && i === 1) continue; const q = last ? P.stigma.green[0] : P.anther.tan[0], across = last ? d : d.clone().multiplyScalar(0.35).addScaledVector(mouth.n, 0.9).normalize(); piece(S, q, end.clone().addScaledVector(across, (-q.long / 2) * m), across, side.clone().addScaledVector(d, 0.5).normalize(), z, { plain: true, aside: 0.5, along: [-0.2, 0, 0.2, 0] });
  }
}

/** detail 0: in full; 1: with fewer turns; 2: for a few steps away; 3: from afar. */
function draw(units, k, P, detail) {
  const S = new Shape({ pieces: P }), t = k.thick, green = P.stalk.green[0]; if (!units.length) return S.done();
  if (!units[0].green) { if (!detail) rod(S, green, [new Vector3(), units[0].fork], [t * 1.3, t], 3, 1); else if (detail < 3) thread(S, green, new Vector3(), units[0].fork, t * 1.6); }
  if (detail < 2) { const { fork, leafy, z = 1 } = units[0], way = fork.clone().normalize(); for (const e of detail ? [1] : [1, -1]) piece(S, P.bract.green[0], fork, leafy.clone().multiplyScalar(e).addScaledVector(way, 0.55).normalize(), way.clone().addScaledVector(leafy, -0.5 * e).normalize(), 0.75 * z, { plain: true, aside: 0.5 }); } // (two small leaves under the pair)
  for (const [i, u] of units.entries()) {
    if (u.part === 'berry') { if (detail < 3 || !i) ball(S, P.berry[u.ripe ? 'black' : 'green'][0], u.at, u.a, u.spin, u.r * (detail === 3 ? 1.35 : detail ? 1.08 : 1), detail === 0 ? [0, 38, 78, 122, 180] : detail === 1 ? [0, 62, 118, 180] : [0, 90, 180], detail === 0 ? 8 : detail === 1 ? 6 : 4); continue; }
    if (u.part === 'bud') {
      // (a club: a thin tube, and from half its length on as thick as the lips folded up in it; the small ones green, stouter for their length, and from a few steps away, green among green leaves, one thread for all of them)
      if (u.green) { if (detail > 1) { if (u.first) thread(S, P.bud.green[0], u.at, u.at.clone().addScaledVector(u.a, 0.022 * u.size), 0.0014 * u.size); continue; } const club = bowed(u.at, u.a, u.up, detail ? [[0, -6], [22, 8], [29, 14]] : [[0, -6], [13, 0], [24, 10], [29, 14]], u.z), w = (0.35 + 0.65 * u.z) / 1000; sack(S, P.bud.green[0], club.map((l) => l.p), detail ? [0.8 * w, 1.9 * w, 0.7 * w] : [0.8 * w, 1.3 * w, 1.95 * w, 0.7 * w], detail ? [0, 0.8, 1] : [0, 0.45, 0.85, 1], detail ? 3 : 4, u.up, 0.97); continue; }
      const line = bowed(u.at, u.a, u.up, detail > 1 ? [[0, -6], [28, 14]] : detail ? [[0, -8], [14, 4], [27, 17], [29, 20]] : [[0, -8], [10, 0], [16, 6], [26, 16], [29, 20]], u.z), r = u.z / 1000; if (detail === 3) { thread(S, P.tube.white[0], u.at, line.at(-1).p, 1.6 * r); continue; }
      sack(S, P.tube.white[0], line.map((l) => l.p), detail > 1 ? [0.9 * r, 2 * r] : detail ? [0.85 * r, 1.5 * r, 1.9 * r, 0.6 * r] : [0.85 * r, 1 * r, 1.9 * r, 1.9 * r, 0.6 * r], detail > 1 ? [0, 1] : detail ? [0, 0.48, 0.93, 1] : [0, 0.35, 0.6, 0.9, 1], detail === 0 ? 5 : 3, u.up, 0.97); continue;
    }
    if (detail < 2) { flower(S, P, u, detail === 1); continue; }
    const dir = u.a.clone().addScaledVector(u.up, 0.08).normalize(), across = new Vector3().crossVectors(u.a, u.up).normalize(), soft = { plain: true, aside: 0.4, along: [-0.2, 0, 0.3, 0] }; piece(S, P.side[u.day][0], u.at, dir, across, u.z, { ...soft, side: u.up.clone().negate() }); // (itself from the side, in the plane of its two lips ...
    if (detail === 2) { const stands = u.up.clone().addScaledVector(u.a, 0.35).normalize(); piece(S, P.front[u.day][0], u.at.clone().addScaledVector(u.a, 0.019 * u.z).addScaledVector(stands, -0.008 * u.z), stands, u.a, u.z, soft); } // ... and from the front, where its mouth is)
  }
  return S.done();
}
