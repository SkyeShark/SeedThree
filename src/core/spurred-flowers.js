// The flowers of a jewelweed: out of the axils of the upper leaves a short green stalk that parts into two or three threads, and from each hangs, level, an orange flower: a spotted sac drawn out behind to a spur that curls
// under itself, over its mouth a hood, before it a broad red lip in two lobes, and to either side of the thread a pale sepal. Among them buds, and later plump green pods that hang straight down.
//
// They stand at the same nodes as the leaves (herb-leaves.js herbNodes), under them. Every part is cut from a photograph (scripts/texture/flower_pieces.py): `lip`, `hood`, `sepal`, `bud` with their own outlines, `sac` and `pod` as
// the skins of round bodies; the shape is drawn here in millimetres, each flower a little otherwise and turned its own way. From some steps on a flower is two cards that cross, itself from the side and from the front.

import { Vector3, Matrix4 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { facet, piece } from './flower-cards.js';
import { herbNodes, outward } from './herb-leaves.js';
import { crossOf, put, rod } from './racemes.js';
import { Rng } from './rng.js';

const TAU = Math.PI * 2, UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t));

const HEAD = {
  from: 0.42, to: 0.985,  // the nodes that bear them, by their place on the plant (0 the ground, 1 the farthest tip)
  many: [1, 3],           // threads on a stalk
  stalk: [0.007, 0.018],  // how long the common stalk is (m)
  thread: [0.016, 0.031], // and each thread
  thick: 0.00045,         // a thread's radius (m)
  joint: [1.42, 0.0075, 0.0021], // a stem swells at its nodes: so many times as thick, over so many metres to either side, wherever it is thicker than this (its radius, m)
  inner: [0.45, 0.76],    // so many of the flowers, those deepest in the stand, the near level draws as the middle one does, and up to so many with fewer sides
};

/**
 * Which nodes of a herb flower, and what hangs there (species.foliage):
 *   bloomShare  how many of the upper nodes      headSize  x: how large      bloomStage  the season: 0 buds, 0.45 the flowers open one after the other, 1 pods      ground  how high that lies on the plant (m)
 * @returns {Map} for blooms.js buildBlooms
 */
export function planSpurred(terminals, stems, cfg, rng, spec) {
  const plan = new Map(), k = { ...HEAD, ...spec.head }, map = { pieces: spec.pieces }, share = cfg.bloomOff ? 0 : cfg.bloomShare ?? 0.3, stage = cfg.bloomStage ?? 0.45, z = cfg.headSize ?? 1; for (const s of stems) s.bears = null;
  const floor = (cfg.ground ?? 0) + 0.003, beds = herbNodes(terminals, stems, cfg.herb), middle = beds.reduce((m, b) => m.addScaledVector(b.foot, 1 / beds.length), new Vector3());
  for (const bed of beds) for (const node of bed.nodes) {
    if (node.r > k.joint[2] && node.t > 0.02 && node.t < 0.98 && node.p.y - k.joint[1] > floor) plan.set({ stem: bed.stem, i: `joint${node.i}` }, { name: 'head', piece: joint(node, k, map, cfg.jointSkin ?? 'green'), matrix: new Matrix4().makeTranslation(node.p.x, node.p.y, node.p.z), wind: node.wind, centre: node.p.clone(), clear: 0, rnd: 0.5, coarser: 0 });
    const r = new Rng(`spurred:${bed.key}:${node.i}`), wanted = r.next(), seed = r.next(), rnd = r.next(), late = r.vary(0, 0.2), aside = r.vary(0, 0.9); if (node.s < k.from || node.s > k.to || wanted >= share * lerp(0.6, 1.25, (node.s - k.from) / (k.to - k.from))) continue;
    const out = outward(node, node.az + aside); if (out.dot(_a.copy(node.p).sub(middle).setY(0)) < -0.02) out.lerp(_a.normalize(), 0.7).normalize(); // (toward the light at the edge of the stand)
    const of = { ...k, y: node.y, out, from: out.clone().multiplyScalar(node.r * 0.7), size: z, stage: clamp(stage + late - 0.25 * (node.s - 0.7), 0, 1.2) }, name = `${bed.key}:${node.i}:${seed}`, grown = growSpurred(of, name, map); if (grown.plan.units.some((u) => node.p.y + u.at.y - 0.026 * u.size < floor)) continue; // (none lies on the ground)
    (bed.stem.bears ??= []).push(...grown.body.map((l) => l.map((p) => p.clone().add(node.p)))); // (leaves make room for it)
    plan.set({ stem: bed.stem, i: node.i }, { name: 'head', piece: grown, matrix: new Matrix4().makeTranslation(node.p.x, node.p.y, node.p.z), wind: node.wind, centre: node.p.clone(), clear: 0, rnd, coarser: 0, plainer: () => growSpurred({ ...of, plain: true }, name, map) });
  }
  // those deep in the stand are seen between leaves: a step simpler
  const all = [...plan.values()].filter((b) => b.plainer), mid = all.reduce((m, b) => m.addScaledVector(b.centre, 1 / all.length), new Vector3()), far = (b) => Math.hypot(b.centre.x - mid.x, b.centre.z - mid.z) + 0.8 * Math.max(0, b.centre.y - mid.y); if (all.length > 30) for (const [i, b] of all.sort((a, b) => far(a) - far(b)).entries()) if (i < k.inner[0] * all.length) b.coarser = 1; else if (i < k.inner[1] * all.length) b.piece = b.plainer(); for (const b of all) delete b.plainer;
  return plan;
}

/** The swollen joint of a stem at one of its nodes: near by a small round body about it, from some steps on nothing. */
function joint(node, k, map, skin) {
  const [girth, long] = k.joint, near = new Shape(map), none = new Shape(map), at = [-1, 0, 1].map((t) => node.y.clone().multiplyScalar(t * long)); sack(near, map.pieces.joint[skin][0], at, [0.96, girth, 0.93].map((m) => node.r * m), [0, 0.5, 1], 5, node.x, 1);
  return { lods: [near.done(), none.done(), none.done()], height: long, radius: node.r * girth, foot: node.r, top: [0, 0], hub: new Vector3(), snow: false, count: { joint: 1 } };
}

const memory = new Map(); // what has been grown, by everything it grows from
export function growSpurred(k, seed, map) {
  const key = JSON.stringify([k, seed]); if (memory.has(key)) return memory.get(key);
  const plan = planThreads(k, new Rng(seed)), lods = [0, 1, 2].map((rung) => draw(plan, map, rung)), P = lods[0].attributes.position; let height = 0, radius = 0; for (let i = 0; i < P.count; i++) { height = Math.max(height, P.getY(i)); radius = Math.max(radius, Math.hypot(P.getX(i), P.getZ(i))); }
  const body = plan.units.map((u) => (u.part === 'flower' ? [u.at.clone().addScaledVector(u.a, -0.016 * u.size), u.at.clone().addScaledVector(u.a, 0.008 * u.size)] : [u.at, u.at.clone().addScaledVector(DOWN, 0.012 * u.size)])), grown = { lods, height, radius, foot: k.thick * 2, top: [0, 0], hub: plan.units[0].at.clone(), snow: false, count: plan.count, plan, body };
  if (memory.size > 700) memory.delete(memory.keys().next().value); memory.set(key, grown); return grown;
}

/** One stalk with its threads, in metres from the middle of the stem at its node. (Every thread draws the same numbers whatever hangs on it.) */
export function planThreads(k, rng) {
  const { y, out } = k, many = Math.round(rng.range(k.many[0] - 0.45, k.many[1] + 0.3)), long = rng.range(...k.stalk), fork = k.from.clone().addScaledVector(y, long * 0.55).addScaledVector(out, long * 0.8), units = [], count = { bud: 0, flower: 0, pod: 0 }, side = new Vector3().crossVectors(UP, out).normalize();
  for (let i = 0; i < 3; i++) {
    const n = Array.from({ length: 9 }, () => rng.next()), v = (j) => n[j] * 2 - 1; if (i >= many) continue;
    const own = k.stage + 0.16 * (many - 1 - 2 * i) + 0.12 * v(0), part = own < 0.27 ? 'bud' : own < 0.72 ? 'flower' : 'pod', far = rng.range(...k.thread) * lerp(1, 0.8, i / 3) * (part === 'bud' ? 0.8 : 1), fan = (many > 1 ? (i / (many - 1) - 0.5) * 1.5 : 0) + 0.35 * v(1);
    const way = out.clone().multiplyScalar(Math.cos(fan)).addScaledVector(side, Math.sin(fan)).normalize(), at = fork.clone().addScaledVector(way, far * lerp(0.35, 0.62, n[2])).addScaledVector(UP, -far * lerp(0.55, 0.85, n[3])), knee = fork.clone().addScaledVector(way, far * 0.5).addScaledVector(UP, far * 0.26), turn = Math.atan2(way.z, way.x) + 0.8 * v(4);
    count[part]++; units.push({ part, fork, knee, at, own, a: new Vector3(Math.cos(turn), 0.16 * v(5), Math.sin(turn)).normalize(), size: k.size * (1 + 0.13 * v(6)) * (part === 'bud' ? lerp(0.62, 1.05, clamp(own / 0.27)) : part === 'pod' ? lerp(0.5, 1, clamp((own - 0.72) / 0.3)) : 1), spin: n[7] * TAU, rnd: n[8], shade: 1 });
  }
  return { k, fork, units, count };
}

// ---- the shapes --------------------------------------------------------------------------------------------------

const _a = new Vector3(), _n = new Vector3(), _q = new Vector3();
/** A round body along these points, its skin half round it and back, from its foot (0) to its end (1); `flat`: how wide it is against its height. The skin's one edge lies on the side of `top`. */
export function sack(S, q, points, radii, vs, sides, top, shade, flat = 1) {
  const [u0, v0, u1, v1] = q.uv, half = Math.ceil(sides / 2); let before = null;
  for (const [i, p] of points.entries()) {
    const d = new Vector3().subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize(), x = top.clone().addScaledVector(d, -top.dot(d)).normalize(), y = new Vector3().crossVectors(d, x), slope = (radii[Math.max(0, i - 1)] - radii[Math.min(radii.length - 1, i + 1)]) / Math.max(1e-6, points[Math.min(points.length - 1, i + 1)].distanceTo(points[Math.max(0, i - 1)])), ring = [];
    for (let j = 0; j <= sides; j++) { const g = (j / sides) * TAU, run = j <= half ? j / half : (sides - j) / (sides - half); _q.copy(p).addScaledVector(x, Math.cos(g) * radii[i]).addScaledVector(y, Math.sin(g) * radii[i] * flat); _n.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g) / flat).addScaledVector(d, slope).normalize(); ring.push(put(S, _q, _n, lerp(u0, u1, 0.03 + 0.94 * run), lerp(v0, v1, 0.01 + 0.98 * vs[i]), shade)); }
    if (before) for (let j = 0; j < sides; j++) { if (radii[i - 1] > 0) facet(S, before[j], before[j + 1], ring[j]); if (radii[i] > 0) facet(S, before[j + 1], ring[j + 1], ring[j]); } before = ring;
  }
}

/** A sheet through a grid of places on a piece (mm across it, mm from its foot) and where each lies: lit by its own shape, its front to `front`; `throat`: how much of the light is left in its middle, near its foot. */
export function sheet(S, q, rows, front, shade, throat = 0.75) {
  const [u0, v0, u1, v1] = q.uv, [w, h] = q.mm, P = rows.map((r) => r.map((c) => c.p)), ids = rows.map((r, i) => r.map(({ x, y, p }, j) => {
    const across = new Vector3().subVectors(P[i][Math.min(r.length - 1, j + 1)], P[i][Math.max(0, j - 1)]), along = new Vector3().subVectors(P[Math.min(P.length - 1, i + 1)][j], P[Math.max(0, i - 1)][j]); _n.crossVectors(across, along).normalize(); if (_n.dot(front) < 0) _n.negate();
    return put(S, p, _n, lerp(u0, u1, (q.mid[0] * w + x) / w), lerp(v0, v1, (q.foot + y) / h), shade * (i === 1 && j === 1 ? throat : 1));
  }));
  for (let i = 1; i < ids.length; i++) for (let j = 1; j < ids[i].length; j++) { facet(S, ids[i - 1][j - 1], ids[i - 1][j], ids[i][j - 1]); facet(S, ids[i - 1][j], ids[i][j], ids[i][j - 1]); }
}

const POD = [[0, 0.22], [0.16, 0.7], [0.55, 1], [0.86, 0.55], [1, 0]], POD_FAR = [[0, 0.3], [0.5, 1], [1, 0]];

/** One open flower in the round, hanging by its thread from `o`, its mouth toward `a` (level, more or less). */
function flower(S, P, u, plain = false) {
  const m = u.size / 1000, { a, at: o, rnd } = u, up = UP.clone().addScaledVector(a, -a.y).normalize(), side = new Vector3().crossVectors(a, up), at = (x, y, s = 0) => o.clone().addScaledVector(a, x * m).addScaledVector(up, y * m).addScaledVector(side, s * m), L = u.shade, wide = lerp(0.92, 1.1, rnd), deep = lerp(0.9, 1.12, (rnd * 7.3) % 1);
  // the sac, from its spur to its mouth, and the spur, curled under
  const line = [[-14.8, -3.3, 1.0], [-10.5, -2.9, 2.5], [-5, -3.5, 3.9], [1.2, -4.4, 4.5]].map(([x, y, r]) => [at(x * deep, y), r * m]); sack(S, P.sac.orange[0], line.map((l) => l[0]), line.map((l) => l[1]), [0.06, 0.34, 0.68, 1], plain ? 6 : 8, up, L * 0.95, 0.9);
  const curl = [[-14.8, -3.3, 1.0], [-17.2, -4.1, 0.95], [-17.7, -6.0, 0.9], [-15.9, -7.0, 0.85], [-13.6, -6.5, 0.75]].map(([x, y, r]) => [at(x * deep, y, (rnd - 0.5) * 1.5), r * m]); sack(S, P.sac.orange[0], curl.map((l) => l[0]), curl.map((l) => l[1]), [0.1, 0.02, 0.1, 0.02, 0.1], plain ? 3 : 4, side, L);
  // the lip: round the lower half of the mouth, its throat lying deep, its two lobes hanging and folded back to either side; the hood, bent round the upper half; the two sepals on the flanks
  const open = lerp(-1.2, 1.6, (rnd * 13.7) % 1), g = (x, y, fx, fy) => ({ x, y, p: at(fx, fy, x * wide) });
  sheet(S, P.lip.orange[0], [[g(-6.4, -0.7, -2.6, -1.2), g(0, -0.7, 2.2, -0.2), g(6.4, -0.7, -2.6, -1.2)], [g(-9.2, 5.2, -2.2, -6.6), g(0, 5.2, 2.4, -6.4), g(9.2, 5.2, -2.2, -6.6)], [g(-9.4, 11.2, 0.4 + open, -11.4), g(0, 11.2, 5.4 + open, -11.8), g(9.4, 11.2, 0.4 + open, -11.4)], [g(-9.2, 15.2, 1.9 + open * 1.5, -14.8), g(0, 15.2, 6.6 + open * 1.5, -15.4), g(9.2, 15.2, 1.9 + open * 1.5, -14.8)]], a, L);
  const rise = lerp(0.2, 0.95, (rnd * 5.1) % 1), hood = (x, y, drop) => ({ x, y, p: at(1.0 + y * Math.cos(rise) + drop * Math.sin(rise), 0.1 + y * Math.sin(rise) - drop * Math.cos(rise), x * 0.86) }); // (its margins hang down round the mouth)
  sheet(S, P.hood.orange[0], [[hood(-8.6, -2.2, 4.6), hood(0, -0.6, 0), hood(8.6, -2.2, 4.6)], [hood(-9.4, 4.2, 3.4), hood(0, 4.2, -0.5), hood(9.4, 4.2, 3.4)], [hood(-7.6, 10.6, 1.0), hood(0, 10.6, 0.3), hood(7.6, 10.6, 1.0)]], a.clone().multiplyScalar(Math.sin(rise)).addScaledVector(up, -Math.cos(rise)), L * 0.97);
  for (const e of [-1, 1]) piece(S, P.sepal.pale[0], at(-0.6, 0.6, e * 1.7), up.clone().multiplyScalar(-0.79).addScaledVector(a, -0.12).addScaledVector(side, e * 0.6).normalize(), side.clone().multiplyScalar(e * 0.8).addScaledVector(up, 0.6), u.size, { plain: true, aside: 0.4, along: [-0.2, 0, 0.3, 0], bend: [0, 0.9, -0.2, 0], dark: [L, L, L, L], flip: e < 0 });
}

function draw(plan, map, rung) {
  const S = new Shape(map), { k, fork, units } = plan, P = map.pieces, green = P.stalk.green[0], r = k.thick * Math.sqrt(k.size);
  if (rung < 2) rod(S, green, [k.from, fork], [r * 1.9, r * 1.5], 3, 0.9);
  for (const u of units) {
    const L = u.shade; // (a thread leaves the fork outward and ends hanging)
    if (rung === 0) rod(S, green, [0, 0.36, 0.68, 1].map((t) => u.fork.clone().multiplyScalar((1 - t) ** 2).addScaledVector(u.knee, 2 * t * (1 - t)).addScaledVector(u.at, t * t)), [r * 1.2, r, r, r * 1.6], 3, 0.95); else if (rung === 1) rod(S, green, [u.fork, u.at], [r * 1.2, r * 1.2], 3, 0.95);
    if (u.part === 'flower') {
      if (rung === 0) { flower(S, P, u, k.plain); continue; }
      const m = u.size / 1000, side = new Vector3().crossVectors(u.a, UP).normalize(), s = u.size * 1.02; // (from the side its spur lies to the picture's right)
      piece(S, P.side.orange[0], u.at, DOWN, side, s, { plain: true, side: u.a.clone().negate(), aside: 0.3, along: [-0.5, 0, 0.2, 0], dark: [L, L, L, L] }); piece(S, P.front.orange[0], u.at.clone().addScaledVector(u.a, 0.004 * u.size).addScaledVector(UP, 5 * m), DOWN, u.a, s * 0.92, { plain: true, aside: 0.3, along: [-0.5, 0, 0.2, 0], dark: [L, L, L, L] }); continue;
    }
    if (u.part === 'bud') { const q = P.bud.yellow[0], d = DOWN.clone().addScaledVector(u.a, 0.25).normalize(), [x, y] = crossOf(d); for (const f of rung === 2 ? [x] : [x, y]) piece(S, q, u.at, d, f.clone().applyAxisAngle(d, u.spin), u.size, { plain: true, aside: 0.55, along: [-0.2, 0, 0.3, 0], dark: [L, L, L, L] }); continue; }
    const q = P.pod.green[0], d = DOWN.clone().addScaledVector(u.a, 0.18).normalize(), rows = rung ? POD_FAR : POD, long = 0.024 * u.size, x = crossOf(d)[0].applyAxisAngle(d, u.spin); sack(S, q, rows.map(([t]) => u.at.clone().addScaledVector(d, long * t)), rows.map(([, w]) => 0.0031 * u.size * w), rows.map(([t]) => t), rung ? 3 : 6, x, L);
  }
  return S.done();
}
