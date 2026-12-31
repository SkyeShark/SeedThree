// The heads of a mustard, one on the end of every shoot: in April a flat tuft, green buds in its middle and round them white flowers of four petals; its axis lengthens as they fade, and what were flowers stand along it as
// slender pods, longer than a finger's joint, bent up; in July all of it is straw.
//
// One number, the stage, says how far the season has gone; each flower is so much older than the one above it: bud, flower, a pod that grows, a dry one. How much axis lies between one and the next goes with its age: buds
// sit on one another, pods stand apart. Every flower draws the same random numbers whatever has become of it.
//
// The skins are cut from photographs (scripts/texture/flower_pieces.py): `face` a flower from the front, `side` from the side, `bud`, `disc` a bud as a flat picture, `pod` and `stalk`, green and dry.

import { Vector3, Matrix4 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { facet, piece } from './flower-cards.js';
import { herbNodes, onStem } from './herb-leaves.js';
import { ball, crossOf, put, rod, star } from './racemes.js';
import { Rng } from './rng.js';

const TAU = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5));
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const OPEN = 0.2, OVER = 0.48; // the age at which a flower opens, and at which it is over
const HEAD = {
  count: 31,        // flowers on a head in all its season
  apart: 0.0078,    // the axis between two pods (m); between flowers a tenth of it
  pedicel: 0.0055,  // a flower's stalk (m)
  pod: 0.05,        // a grown pod's length (m)
  thick: 0.0009,    // the radius of the axis at its foot (m)
  spread: 0.85,     // how much of the season lies between the first flower of a head and its last
};

/** Which shoots of a herb bear a head, and how old each is (species.foliage): bloomShare how many shoots, bloomStage the season (0 all in bud, 0.35 April and May, 0.75 June, 1.2 straw), bloomCount x: flowers, headSize x: how large, podLong a pod's length (m), dry: true, all of it straw. */
export function planCrosses(terminals, stems, cfg, rng, spec) {
  const plan = new Map(), k = { ...HEAD, ...spec.head }, map = { pieces: spec.pieces }, share = cfg.bloomOff ? 0 : cfg.bloomShare ?? 1, stage = cfg.bloomStage ?? 0.35; for (const s of stems) s.bears = null;
  for (const bed of herbNodes(terminals, stems, cfg.herb)) {
    if (bed.young || bed.stem.children?.length) continue; const r = new Rng(`cross:${bed.key}`), wanted = r.next(), late = r.vary(0, 0.08), seed = r.next(), rnd = r.next(); if (wanted >= share) continue;
    const end = onStem(bed.stem, 1), side = bed.stem.level ?? 0, grown = growCross({ ...k, y: end.y, from: new Vector3(), thick: Math.max(k.thick * 0.6, end.r), stage: Math.max(0, stage + late - 0.07 * side), size: cfg.headSize ?? 1, count: k.count * (cfg.bloomCount ?? 1) * (side ? 0.72 : 1), pod: cfg.podLong ?? k.pod, dry: !!cfg.dry }, `${bed.key}:${seed}`, map);
    (bed.stem.bears ??= []).push([end.p, grown.hub.clone().multiplyScalar(2).add(end.p)]); plan.set({ stem: bed.stem, i: 0 }, { name: 'head', piece: grown, matrix: new Matrix4().makeTranslation(end.p.x, end.p.y, end.p.z), wind: end.wind, centre: end.p.clone(), clear: 0, rnd, coarser: 0 });
  }
  return plan;
}

const memory = new Map(); // heads that have been grown, by everything they grow from
export function growCross(k, seed, map) {
  const key = JSON.stringify([k, seed]); if (memory.has(key)) return memory.get(key);
  const plan = planCross(k, new Rng(seed)), lods = [0, 1, 2].map((rung) => draw(plan, map, rung)), P = lods[0].attributes.position; let height = 0, radius = 0; for (let i = 0; i < P.count; i++) { height = Math.max(height, P.getY(i)); radius = Math.max(radius, Math.hypot(P.getX(i), P.getZ(i))); }
  const grown = { lods, height, radius, foot: k.thick, top: [0, 0], hub: plan.at(0.5), snow: false, count: plan.count, plan }; if (memory.size > 300) memory.delete(memory.keys().next().value); memory.set(key, grown); return grown;
}

/** Everything of one head, in metres from the end of its shoot. */
export function planCross(k, rng) {
  const many = Math.max(5, Math.round(k.count * rng.range(0.78, 1.22))), first = rng.range(0, TAU), z = k.size, lean = [rng.vary(0, 0.1), rng.vary(0, 0.1)], units = [], count = { bud: 0, flower: 0, pod: 0 }, [ex, ez] = crossOf(k.y); let run = 0.002;
  const lots = Array.from({ length: many }, (_, i) => { const n = Array.from({ length: 8 }, () => rng.next()), p = (i + 0.5) / many, own = k.stage * (1 + k.spread) - p * k.spread + 0.05 * (n[0] * 2 - 1); run += k.apart * z * lerp(0.02, 1, smooth(OPEN, OVER + 0.2, own)) * lerp(1.1, 0.75, p) * lerp(0.8, 1.2, n[1]); return { n, p, own, run }; });
  const long = Math.max(0.004, run), at = (t) => k.from.clone().addScaledVector(k.y, long * t).addScaledVector(ex, lean[0] * long * t * t).addScaledVector(ez, lean[1] * long * t * t), way = at(1).sub(at(0.85)).normalize(), [x, w] = crossOf(way);
  for (const [i, { n, p, own, run: d }] of lots.entries()) {
    const v = (j) => n[j] * 2 - 1, part = own < OPEN ? 'bud' : own < OVER ? 'flower' : 'pod', g = first + i * GOLDEN + 0.4 * v(2), grown = smooth(OVER - 0.04, OVER + 0.34, own); if (part === 'pod' && n[3] < 0.3) continue; count[part]++; // (some set no pod)
    const off = lerp(0.12, 1.12, smooth(-0.35, 0.36, own)) * lerp(1, 0.94, grown) + 0.1 * v(4), out = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(w, Math.sin(g)), look = way.clone().multiplyScalar(Math.cos(off)).addScaledVector(out, Math.sin(off)).normalize(), stalk = k.pedicel * z * lerp(0.35, 1, smooth(-0.3, 0.3, own)) * (1 + 0.15 * v(5)), foot = at(d / long);
    units.push({ part, foot, at: foot.clone().addScaledVector(look, stalk), look, out, way, own, grown, open: smooth(OPEN - 0.02, OPEN + 0.08, own), size: z * (1 + 0.1 * v(6)), long: k.pod * z * lerp(0.07, 1, grown) * lerp(0.8, 1.2, n[7]) * lerp(1.05, 0.8, p), spin: n[5] * TAU, rnd: n[6], shade: lerp(0.8, 1, smooth(-0.6, 0.5, look.y)) });
  }
  return { k, units, count, long, at };
}

// ---- the shapes --------------------------------------------------------------------------------------------------

const _n = new Vector3(), _q = new Vector3(), pickOf = (list, r) => list[Math.min(list.length - 1, Math.floor(clamp(r) * list.length))], EIGHT = [0, 90, 180], card = { plain: true, aside: 0.4, along: [-0.1, 0, 0.3, 0] };

/** A thin leaf-like strip through these points, for what is thinner than a pixel is wide: two triangles a piece. */
function ribbon(S, q, points, half, shade, face) { const [u0, v0, u1, v1] = q.uv; let a = null; for (const [i, p] of points.entries()) { const d = new Vector3().subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize(), x = new Vector3().crossVectors(d, face).normalize(), n = new Vector3().crossVectors(x, d), v = lerp(v0, v1, i / (points.length - 1)), b = [-1, 1].map((e) => put(S, _q.copy(p).addScaledVector(x, e * half), _n.copy(n).addScaledVector(x, e * 0.5).normalize(), e < 0 ? u0 : u1, v, shade)); if (a) { facet(S, a[0], a[1], b[0]); facet(S, a[1], b[1], b[0]); } a = b; } }

function draw(plan, map, rung) {
  const S = new Shape(map), { k, units, long, at } = plan, P = map.pieces, hue = k.dry ? 'dry' : 'green', stem = P.stalk[hue][0], T = [[0, 0.25, 0.5, 0.75, 1], [0, 0.5, 1], [0, 1]][rung]; rod(S, stem, [k.from.clone().addScaledVector(k.y, -0.006), ...T.map(at)], [k.thick * 0.96, ...T.map((t) => k.thick * lerp(1.03, 0.5, t))], [6, 4, 3][rung], 0.9); // (it begins inside the end of its shoot)
  const flowers = units.filter((u) => u.part === 'flower'), buds = units.filter((u) => u.part === 'bud');
  for (const [i, u] of units.entries()) {
    const L = u.shade, m = u.size, d = u.look;
    if (u.part === 'pod') { // a slender rod with four edges that leaves its stalk and bends up
      const bend = d.clone().multiplyScalar(0.55).addScaledVector(u.way, 0.62).normalize(), up = u.way.clone().multiplyScalar(0.9).addScaledVector(u.out, 0.42).normalize(), a = u.at, b = a.clone().addScaledVector(d, u.long * 0.12).addScaledVector(bend, u.long * 0.26), c = b.clone().addScaledVector(up, u.long * 0.62), q = P.pod[hue][0], r = 0.00095 * Math.sqrt(m) * lerp(0.55, 1, u.grown);
      if (rung === 0) { rod(S, stem, [u.foot, a], [0.0007 * m, 0.0009 * m], 3, L); rod(S, q, [a, b, c], [r, r, r * 0.22], 4, L, u.spin); } else { const face = u.out.clone().cross(u.way).addScaledVector(u.out, (i % 3) - 1).normalize(); ribbon(S, q, rung === 1 ? [u.foot, b.clone().lerp(c, 0.12), c] : [u.foot, c], r * (rung === 1 ? 1.5 : 1.15), L * (rung === 1 ? 1 : 1.18), face); } continue;
    }
    if (u.part === 'flower') {
      const q = pickOf(P.face.white, u.rnd), mid = ((q.marks.at(-1)[1] - q.uv[1]) / (q.uv[3] - q.uv[1])) * q.mm[1] - q.foot; if (rung === 0) { rod(S, stem, [u.foot, u.at], [0.0004 * m, 0.0005 * m], 3, L); piece(S, P.side.white[0], u.at.clone().addScaledVector(d, -0.0008 * m), d, crossOf(d)[0].applyAxisAngle(d, u.spin), m * 0.86, { ...card, dark: [L * 0.9, L, L, L] }); star(S, q, u.at.clone().addScaledVector(d, 0.0026 * m), d, u.spin, m, L, lerp(1.6, 0.25, u.open)); continue; }
      if (rung === 2 && flowers.indexOf(u) % 3) continue; piece(S, q, u.at.clone().addScaledVector(d, 0.002 * m), crossOf(d)[0].applyAxisAngle(d, u.spin), d, m * (rung === 2 ? 1.65 : 1.04), { ...card, centre: mid, dark: [L, L, L, L] }); continue;
    }
    if (rung === 0) ball(S, P.bud.green[0], u.at, d, 0.00125 * m * lerp(0.45, 1.05, smooth(-0.6, OPEN, u.own)), EIGHT, 4, u.spin, L, 1.25, 0);
  }
  if (rung && buds.length) { const c = buds.reduce((s, u) => s.addScaledVector(u.at, 1 / buds.length), new Vector3()), r = Math.max(0.0016, 1.25 * Math.max(...buds.map((u) => u.at.distanceTo(c)))); ball(S, P.bud.green[0], c, units[0].way, r * 0.8, EIGHT, 4, 0, 0.9, 0.9, 0); }
  return S.done();
}
