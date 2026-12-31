// Umbels at the nodes of a herb (milkweed): between the two leaves of an upper pair a green stalk leaves the stem and turns over, and from its end, all from one point, some sixty flowers stand out to
// every side on thin downy stalks of their own: a ball as large as an egg or a fist. In August two or three of them have become pods, on stalks that have bent down so that the pods stand up.
//
// The balls stand at the same nodes as the leaves (herb-leaves.js herbNodes). The topmost is the youngest: so one stem has, from above, a ball in rosy bud, one or two in flower, one that is over. The season
// moves all of them on. A flower here is what it is in life, in the round: a crown of five hoods round a white column, open like a hand, and under it five petals folded back along its stalk. Each is cut from
// photographs with its own outline (scripts/texture/flower_pieces.py), the crown a cup of five triangles, a petal one. From some steps on a crown is one card with three petals behind it,
// and from far off the whole ball a picture of itself, composed of the same pieces, on three upright cards that cross.

import { Vector3, Matrix4 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { facet, piece } from './flower-cards.js';
import { herbNodes, outward } from './herb-leaves.js';
import { planPulpits } from './pulpits.js';
import { planRacemes } from './racemes.js';
import { planSpurred } from './spurred-flowers.js';
import { planCrosses } from './cross-flowers.js';
import { planSpathes } from './spathes.js';
import { Rng } from './rng.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, GOLDEN = Math.PI * (3 - Math.sqrt(5)), UP = new Vector3(0, 1, 0), OPEN = 0.3, OVER = 0.72; // the age at which a flower opens, and at which it is over
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const HEAD = {
  count: 56,             // flowers in a ball
  radius: 0.033,         // from its middle to where the flowers sit on their stalks, in full flower (m)
  span: 134,             // how far round the ball they stand, from its foremost point (deg)
  stalk: 0.048, thick: 0.0019, // the stalk of the whole, from the stem to the ball's middle, and its radius (m)
  nod: 0.55,             // how far it turns over: 0 it goes on up and out, 1 the ball looks at the ground
  from: 0.5, to: 0.95,   // the nodes that bear them, by their place on the stem (0 the lowest, 1 the uppermost)
  balls: 3,              // on a stem
  step: 0.17,            // how much older each is than the one above it (of the season)
  young: 0.24,           // how much younger than the season the topmost is
  twin: 0.16,            // the chance of a second one at the same node, across the stem
  pod: { long: 0.1, wide: 0.031 },
};

/**
 * Which stems of a herb flower, and what stands at their nodes (species.foliage):
 *   bloomShare  how many stems       bloomStage  the season: 0 all in green bud, 0.45 June, 1 over      balls      on a stem
 *   bloomCount  x: flowers in a ball headSize x: how large               colour, colourMix  as in flower-heads.js
 *   pods        null, or { state: 'green' | 'ripe' | 'silk' | 'dry', share: of the balls that set fruit, grown: how far (0..1) }: then the flowers are over
 * spec: { map, cut, colours, pieces, at: 'nodes', head: HEAD }
 * @returns {Map} for blooms.js buildBlooms
 */
export function planUmbels(terminals, stems, cfg, rng, spec) {
  if (spec.head?.form === 'pulpit') return planPulpits(terminals, stems, cfg, rng, spec); // (other kinds of head that a herb bears: pulpits.js,
  if (spec.head?.form === 'raceme') return planRacemes(terminals, stems, cfg, rng, spec); // racemes.js,
  if (spec.head?.form === 'spurred') return planSpurred(terminals, stems, cfg, rng, spec); // spurred-flowers.js,
  if (spec.head?.form === 'cross') return planCrosses(terminals, stems, cfg, rng, spec); // cross-flowers.js,
  if (spec.head?.form === 'spathe') return planSpathes(terminals, stems, cfg, rng, spec); // spathes.js)
  for (const s of terminals) s.bears = null;
  const plan = new Map(), k = { ...HEAD, ...spec.head }, map = { pieces: spec.pieces, colours: spec.colours }, share = cfg.bloomOff ? 0 : cfg.bloomShare ?? 0.7, colours = spec.colours.length, stage = cfg.bloomStage ?? 0.45, z = cfg.headSize ?? 1;
  const beds = herbNodes(terminals, stems, cfg.herb), middle = beds.reduce((m, b) => m.addScaledVector(b.foot, 1 / beds.length), new Vector3());
  for (const bed of beds) {
    const r = new Rng(`umbels:${bed.key}`), flowers = r.next(), more = r.range(0.75, 1.25), late = r.vary(0, 0.09), other = r.next(), worn = r.next(), nodes = bed.nodes.filter((q) => q.s >= k.from && q.s <= k.to).reverse();
    if (cfg.pods?.state === 'dry') stumps(plan, bed, map, worn);
    if (flowers >= share) continue;
    const many = Math.max(1, Math.round((cfg.balls ?? k.balls) * more)), hue = ((cfg.colour ?? 0) + (other < (cfg.colourMix ?? 0) ? 1 : 0)) % colours;
    for (const [u, node] of nodes.slice(0, many).entries()) {
      const own = new Rng(`umbel:${bed.key}:${node.i}`), twin = own.next(), turn = own.next() < 0.5 ? 1 : -1, open = own.next(), seeds = [own.next(), own.next()], tones = [own.next(), own.next()], age = stage - k.young + u * k.step + late;
      for (const side of [0, 1]) {
        if (side && (twin >= k.twin || !u)) continue;
        const first = node.az + (turn * Math.PI) / 2, away = outward(node, first).dot(_n.copy(bed.foot).sub(middle)) < 0 && open < 0.8 ? Math.PI : 0, az = first + away + side * Math.PI, out = outward(node, az), // (between the two leaves, most of them on the side that looks out of the patch, to the light)
          grown = growUmbel({ ...k, y: node.y, out, from: out.clone().multiplyScalar(node.r * 0.7), stage: clamp(age - side * 0.1, 0, 1.3), size: z, count: k.count * (cfg.bloomCount ?? 1), colour: hue, pods: cfg.pods ?? null }, `${bed.key}:${u}:${side}:${seeds[side]}`, map);
        if (grown) (bed.stem.bears ??= []).push(...body(grown.plan, node.p)); // (leaves make room for it, herb-leaves.js)
        if (grown) plan.set({ stem: bed.stem, i: u * 2 + side }, { name: 'head', piece: grown, matrix: new Matrix4().makeTranslation(node.p.x, node.p.y, node.p.z), wind: node.wind, centre: node.p.clone(), clear: 0, rnd: tones[side], coarser: 0 });
      }
    }
  }
  return plan;
}

/** Where a ball or its pods are, as a few lines through them: [[from, to], ...] */
function body({ hub, R, units, pods }, at) {
  const c = hub.clone().add(at), r = units.length ? 0.8 * R : 0; return [...(r ? [new Vector3(r, 0, 0), new Vector3(0, r, 0), new Vector3(0, 0, r)].map((v) => [c.clone().sub(v), c.clone().add(v)]) : []), ...pods.map((u) => [u.at.clone().add(at), u.at.clone().add(at).addScaledVector(u.dir, 0.9 * u.long)])];
}

/** What a dry stem keeps of its leaves and of the balls that set nothing: here and there a short crooked stump. */
function stumps(plan, bed, map, seed) {
  const r = new Rng(`stumps:${bed.key}:${seed}`), strip = map.pieces.stalk.dry[0];
  for (const q of bed.nodes) for (const side of [0, 1]) {
    const there = r.next() < 0.3 + 0.3 * q.s, long = r.range(0.006, 0.026) * (0.4 + q.s), lean = r.range(0.5, 1.3), bend = r.vary(0, 0.5), rnd = r.next(); if (!there) continue;
    const out = outward(q, q.az + side * Math.PI), from = out.clone().multiplyScalar(q.r * 0.5), way = q.y.clone().multiplyScalar(Math.cos(lean)).addScaledVector(out, Math.sin(lean)), to = from.clone().addScaledVector(way, long), end = to.clone().addScaledVector(way.clone().applyAxisAngle(q.z, bend), long * 0.5);
    const lods = [0, 1, 2].map((rung) => { const S = new Shape(map); if (rung < 2) rod(S, strip, rung ? [from, end] : [from, to, end], rung ? [0.0016, 0.001] : [0.0018, 0.0012, 0.0011], 3, 0.8); return S.done(); });
    plan.set({ stem: bed.stem, i: `stump${q.i}:${side}` }, { name: 'head', piece: { lods, height: long, radius: long, foot: 0.002, top: [0, 0], hub: end, snow: false }, matrix: new Matrix4().makeTranslation(q.p.x, q.p.y, q.p.z), wind: q.wind, centre: q.p.clone(), clear: 0, rnd, coarser: 0 });
  }
}

const memory = new Map(); // balls that have been grown, by everything they grow from
export function growUmbel(k, seed, map) {
  const key = JSON.stringify([k, seed, map.colours]); if (memory.has(key)) return memory.get(key);
  const plan = planUmbel(k, new Rng(seed)), lods = plan && [0, 1, 2].map((rung) => draw(plan, map, rung)); let grown = null;
  if (plan && lods[0].index.count) { const P = lods[0].attributes.position; let height = 0, radius = 0; for (let i = 0; i < P.count; i++) { height = Math.max(height, P.getY(i)); radius = Math.max(radius, Math.hypot(P.getX(i), P.getZ(i))); } grown = { lods, height, radius, foot: k.thick, top: [plan.hub.x, plan.hub.z], hub: plan.hub, snow: false, count: plan.count, plan }; }
  if (memory.size > 260) memory.delete(memory.keys().next().value); memory.set(key, grown); return grown;
}

/** Everything of one umbel, in metres from the middle of the stem at its node: its stalk, its flowers with what has become of each, its pods. (Every flower draws the same numbers, whatever the season makes of it.) */
export function planUmbel(k, rng) {
  const { y, out } = k, age = k.stage, z = k.size, long = k.stalk * rng.range(0.78, 1.25) * Math.sqrt(z), nod = clamp(k.nod + rng.vary(0, 0.22)), aside = new Vector3().crossVectors(y, out).multiplyScalar(rng.vary(0, 0.3)), young = smooth(0, 0.34, age);
  const grow = lerp(0.5, 1, young), at = [k.from, k.from.clone().addScaledVector(y, long * 0.42 * grow).addScaledVector(out, long * 0.34 * grow), k.from.clone().addScaledVector(y, long * lerp(0.86, 0.34, nod) * grow).addScaledVector(out, long * 0.86 * grow).addScaledVector(aside, long)];
  const curve = (t) => at[0].clone().multiplyScalar((1 - t) ** 2).addScaledVector(at[1], 2 * t * (1 - t)).addScaledVector(at[2], t * t), hub = at[2].clone(), axis = curve(1).sub(curve(0.85)).normalize(), x = new Vector3().crossVectors(axis, Math.abs(axis.y) < 0.9 ? UP : out).normalize(), w = new Vector3().crossVectors(axis, x);
  const units = [], pods = [], count = { bud: 0, flower: 0, past: 0, pod: 0 }, many = Math.max(3, Math.round(k.count * rng.range(0.76, 1.22))), R = k.radius * Math.sqrt(z * clamp(many / 56, 0.55, 1.5)) * lerp(0.34, 1, smooth(0, 0.4, age)), low = 1 - Math.cos(k.span * RAD), first = rng.range(0, TAU), room = Math.sqrt((TAU * low) / many), sets = rng.next(), lots = [rng.next(), rng.next(), rng.next()];
  for (let i = 0; i < many; i++) {
    const j = [rng.vary(0, 1), rng.vary(0, 1), rng.vary(0, 1), rng.vary(0, 1), rng.vary(0, 1)], early = rng.vary(0, 0.055), spin = rng.range(0, TAU), rnd = rng.next(), rnd2 = rng.next(), kept = rng.next(), own = age + early;
    const polar = Math.acos(1 - (low * (i + 0.5)) / many) + j[0] * room * 0.24, az = first + i * GOLDEN + (j[1] * room * 0.24) / Math.max(0.3, Math.sin(polar)), d = axis.clone().multiplyScalar(Math.cos(polar)).addScaledVector(x, Math.sin(polar) * Math.cos(az)).addScaledVector(w, Math.sin(polar) * Math.sin(az));
    const part = own < OPEN ? 'bud' : own < OVER ? 'flower' : 'past', over = smooth(OVER, 1.05, own); if (k.pods || (part === 'past' && kept < smooth(OVER + 0.06, 1.12, own) * 1.05)) continue;
    d.lerp(new Vector3(0, -1, 0), part === 'past' ? 0.18 + 0.42 * over : 0.07).normalize(); const reach = R * (1 + 0.13 * j[2]), foot = hub.clone().addScaledVector(d, reach), look = d.clone().addScaledVector(x, 0.2 * j[3]).addScaledVector(w, 0.2 * j[4]).normalize();
    units.push({ part, at: foot, d, look, spin, rnd, rnd2, age: own, open: smooth(OPEN - 0.03, OPEN + 0.08, own), over, size: z ** 0.5 * (1 + 0.14 * rnd) * (part === 'bud' ? lerp(0.46, 1.06, smooth(0, OPEN - 0.06, own)) : 1), shade: lerp(0.7, 1, smooth(-1, 0.2, d.y)) }); count[part]++;
  }
  if (k.pods && sets < k.pods.share) {
    const n = 1 + Math.floor(lots[0] * lots[1] * 4.4), a0 = rng.range(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i * TAU) / n + rng.vary(0, 0.4), side = new Vector3(Math.cos(a), 0, Math.sin(a)), lean = rng.range(0.16, 0.62) * (n > 1 ? 1 : 0.7), size = rng.range(0.82, 1.12) * lerp(0.3, 1, k.pods.grown ?? 1), foot = hub.clone().addScaledVector(side, 0.011).addScaledVector(UP, rng.range(-0.016, -0.004));
      pods.push({ at: foot, side, dir: UP.clone().multiplyScalar(Math.cos(lean)).addScaledVector(side, Math.sin(lean)).normalize(), bend: rng.range(-0.14, 0.05), long: k.pod.long * size, wide: k.pod.wide * size * rng.range(0.9, 1.1), spin: rng.range(-0.9, 0.9), rnd: rng.next(), gape: rng.range(0.55, 1), silk: rng.next(), shade: 1 }); count.pod++;
    }
  }
  if (k.pods && !pods.length && lots[2] < 0.45) return null; // (most balls set nothing, and their stalks fall)
  return { k, curve, hub, axis, units, pods, count, R, thick: k.thick * Math.sqrt(z) * lerp(0.75, 1, young) * (pods.length ? 1.25 : 1) };
}

// ---- the shapes --------------------------------------------------------------------------------------------------

const _n = new Vector3(), _q = new Vector3(), pickOf = (list, r) => list[Math.min(list.length - 1, Math.floor(clamp(r) * list.length))];
const put = (S, p, n, u, v, shade) => { S.pos.push(p.x, p.y, p.z); S.nrm.push(n.x, n.y, n.z); S.uv.push(u, v); S.shade.push(shade); return S.n++; };

/** A stalk through these points, its strip up and down again from one to the next; `sides` 2: a ribbon. */
function rod(S, q, points, radii, sides, shade, spin = 0) {
  const [u0, v0, u1, v1] = q.uv, d = points.at(-1).clone().sub(points[0]).normalize(), x = new Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(), y = new Vector3().crossVectors(d, x), half = Math.ceil(sides / 2); let before = null;
  for (const [i, p] of points.entries()) {
    const ring = []; for (let j = 0; j <= (sides === 2 ? 1 : sides); j++) { const g = (j / sides) * TAU + spin, run = sides === 2 ? j : j <= half ? j / half : (sides - j) / (sides - half); _n.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); _q.copy(p).addScaledVector(_n, radii[i]); if (sides === 2) _n.copy(x).multiplyScalar(-Math.sin(spin)).addScaledVector(y, Math.cos(spin)); ring.push(put(S, _q, _n, u0 + (u1 - u0) * (0.06 + 0.88 * run), lerp(v0, v1, i % 2 ? 0.97 : 0.03), shade)); }
    if (before) for (let j = 0; j < ring.length - 1; j++) { facet(S, before[j], before[j + 1], ring[j]); facet(S, before[j + 1], ring[j + 1], ring[j]); } before = ring;
  }
}

/** A picture of the whole ball on a square card about `hub`; it stands along `way` and looks to `face`, lit as the half of a ball is that one sees from there: more from above than from its side. */
function ballCard(S, q, hub, way, face, z, shade) {
  const [u0, v0, u1, v1] = q.uv, h = (q.mm[0] * z) / 2000, f = face.clone().addScaledVector(way, -face.dot(way)).normalize(), x = new Vector3().crossVectors(way, f), ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => put(S, _q.copy(hub).addScaledVector(x, a * h).addScaledVector(way, b * h).addScaledVector(f, 0.0004), _n.copy(f).multiplyScalar(0.5).addScaledVector(x, a * 0.3).addScaledVector(way, 0.62 + b * 0.3).normalize(), a < 0 ? u0 : u1, b < 0 ? v0 : v1, shade));
  facet(S, ids[0], ids[1], ids[2]); facet(S, ids[0], ids[2], ids[3]);
}

/** A flower's own thin stalk: from its foot a ribbon that narrows to nothing in the ball's middle, turned any way round. */
function thread(S, q, hub, to, half, shade, spin) {
  const [u0, v0, u1, v1] = q.uv, d = to.clone().sub(hub).normalize(), x = new Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize().applyAxisAngle(d, spin), n = new Vector3().crossVectors(x, d);
  facet(S, put(S, _q.copy(to).addScaledVector(x, half), n, u1, v1, shade), put(S, _q.copy(to).addScaledVector(x, -half), n, u0, v1, shade), put(S, hub, n, (u0 + u1) / 2, v0, shade * 0.8));
}

/** A round body out of `at`: rows of [mm along `dir`, radius (mm), where in the strip], the strip once half round it and back. */
function barrel(S, q, at, dir, rows, sides, spin, z, shade) {
  const [u0, v0, u1, v1] = q.uv, m = z / 1000, x = new Vector3().crossVectors(dir, Math.abs(dir.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(), y = new Vector3().crossVectors(dir, x), half = Math.ceil(sides / 2); let before = null;
  for (const [r, [t, w, v]] of rows.entries()) {
    const a = rows[Math.max(0, r - 1)], b = rows[Math.min(rows.length - 1, r + 1)], slope = (a[1] - b[1]) / Math.max(1e-6, b[0] - a[0]), ring = [];
    for (let j = 0; j <= sides; j++) { const g = (j / sides) * TAU + spin, run = j <= half ? j / half : (sides - j) / (sides - half); _n.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); _q.copy(at).addScaledVector(dir, t * m).addScaledVector(_n, w * m); _n.addScaledVector(dir, w ? slope : Math.sign(slope) * 2).normalize(); ring.push(put(S, _q, _n, u0 + (u1 - u0) * (0.03 + 0.94 * run), v0 + (v1 - v0) * (0.02 + 0.96 * v), shade)); }
    if (before) for (let j = 0; j < sides; j++) { if (rows[r - 1][1]) facet(S, before[j], before[j + 1], ring[j]); if (w) facet(S, before[j + 1], ring[j + 1], ring[j]); } before = ring;
  }
}

const HOODS = { tip: [5.7, 4.5], column: 2.2 }; // (mm: how far from the flower's axis, how high above its foot)
/** The crown of a flower: a cup of five triangles from the white column in its middle to the tips of its hoods; between those its picture is cut out. */
function crown(S, q, at, a, spin, z, shade, open) {
  const x = new Vector3().crossVectors(a, Math.abs(a.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(), y = new Vector3().crossVectors(x, a), m = z / 1000, [cu, cv] = q.marks[5], reach = lerp(0.62, 1, open), ids = [], p = new Vector3(), n = new Vector3(), o = new Vector3();
  const middle = put(S, p.copy(at).addScaledVector(a, HOODS.column * m), a, cu, cv, shade);
  for (let i = 0; i < 5; i++) {
    const g = spin - (i / 5) * TAU, [out, up] = HOODS.tip, A = q.marks[i]; o.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g));
    p.copy(at).addScaledVector(o, out * 1.05 * reach * m).addScaledVector(a, (up + (1 - reach) * 3) * m); n.copy(a).multiplyScalar(0.86).addScaledVector(o, 0.42).normalize();
    ids.push(put(S, p, n, cu + (A[0] - cu) * 1.16, cv + (A[1] - cv) * 1.16, shade));
  }
  for (let i = 0; i < 5; i++) facet(S, middle, ids[i], ids[(i + 1) % 5]);
}

/** Its petals, folded back along the stalk, each on a triangle that is a point under the crown and widens past the petal's tip. */
function skirt(S, list, at, a, spin, z, shade, u, many = 5) {
  const x = new Vector3().crossVectors(a, Math.abs(a.y) < 0.9 ? UP : new Vector3(1, 0, 0)).normalize(), y = new Vector3().crossVectors(x, a), r = new Vector3(), w = new Vector3(), p = new Vector3(), m = z / 1000;
  for (let i = 0; i < many; i++) {
    const h = (u.rnd * 17.3 + i * 0.618) % 1, g = spin + ((i + 0.5) / many) * TAU, back = (30 + 18 * h + 30 * (1 - u.open)) * RAD, q = pickOf(list, (h * 7.7) % 1), [u0, v0, u1, v1] = q.uv, [wide, high] = q.mm, flip = h > 0.5 ? -1 : 1; r.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); w.crossVectors(a, r);
    const dir = a.clone().multiplyScalar(-Math.cos(back)).addScaledVector(r, Math.sin(back)), face = r.clone().multiplyScalar(Math.cos(back)).addScaledVector(a, Math.sin(back)), foot = at.clone().addScaledVector(r, 0.0013 * z).addScaledVector(a, 0.0005 * z), half = 0.5 * wide / 0.82, up = high - q.foot, tone = shade * lerp(0.86, 1, h);
    const place = (across, along) => p.copy(foot).addScaledVector(w, across * m).addScaledVector(dir, along * m), at2 = (across) => u0 + (u1 - u0) * clamp(q.mid[0] + (across * flip) / wide, -0.18, 1.18), n = face.clone().lerp(a, 0.25).normalize();
    const root = put(S, place(0, -0.6), n, u0 + (u1 - u0) * q.mid[0], v0 + (v1 - v0) * (q.foot - 0.6) / high, tone * 0.8), left = put(S, place(-half, up), n, at2(-half), v1, tone), right = put(S, place(half, up), n, at2(half), v1, tone); facet(S, root, right, left);
  }
}

const POD = [[0, 0.16], [0.05, 0.46], [0.16, 0.84], [0.33, 1], [0.52, 0.88], [0.7, 0.56], [0.86, 0.27], [1, 0.05]], POD_FAR = [[0, 0.2], [0.3, 1], [0.62, 0.7], [1, 0]];
/** A pod: a warty spindle drawn out to a beak, a little bent; an old one has split down its one side and gapes, silk or nothing inside. */
function pod(S, P, u, season, rung) {
  const state = season === 'silk' && u.rnd < 0.3 ? 'ripe' : season; // (some open later than the others)
  const rows = rung ? POD_FAR : POD, sides = [8, 5, 4][rung], split = state === 'silk' || state === 'dry', skin = P.pod[split ? 'dry' : state][0], x = new Vector3().crossVectors(u.dir, u.side).normalize().applyAxisAngle(u.dir, u.spin), y = new Vector3().crossVectors(x, u.dir).normalize(), mid = (t) => u.at.clone().addScaledVector(u.dir, u.long * t).addScaledVector(u.side, u.bend * u.long * Math.sin(Math.PI * t * 0.9));
  const shell = (q, inside) => {
    const [u0, v0, u1, v1] = q.uv; let before = null;
    for (const [i, [t, w]] of rows.entries()) {
      const c = mid(t), gap = split ? u.gape * 1.15 * Math.sin(Math.PI * clamp(t * 0.96 + 0.02)) ** 0.7 : 0, r = u.wide * 0.5 * w * (inside ? 0.93 : 1), a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)], slope = ((a[1] - b[1]) * u.wide * 0.5) / ((b[0] - a[0]) * u.long), ring = [];
      for (let j = 0; j <= sides; j++) {
        const f = j / sides, g = gap + f * (TAU - 2 * gap), run = split ? f : 1 - Math.abs(2 * f - 1); _n.copy(y).multiplyScalar(Math.cos(g)).addScaledVector(x, Math.sin(g) * (split ? 1 + 0.18 * u.gape : 1)); _q.copy(c).addScaledVector(_n, r); _n.normalize().addScaledVector(u.dir, slope).normalize(); if (inside) _n.negate();
        ring.push(put(S, _q, _n, u0 + (u1 - u0) * (split && !inside ? 1 - Math.abs(2 * run - 1) : 0.02 + 0.96 * run), v0 + (v1 - v0) * (0.01 + 0.98 * t), u.shade * (inside ? 0.8 : 1)));
      }
      if (before) for (let j = 0; j < sides; j++) { facet(S, before[j], before[j + 1], ring[j]); if (w > 0) facet(S, before[j + 1], ring[j + 1], ring[j]); } before = ring;
    }
  };
  shell(skin, false); if (split) shell(P.pod.inner[0], true);
  if (state === 'silk' && u.silk > 0.14) for (let i = 0; i < (rung ? 3 : 5); i++) { const q = P.silk.all[0], fan = (u.rnd * 7 + i * 0.618) % 1, way = y.clone().addScaledVector(UP, 0.75 - 1.1 * u.silk).addScaledVector(x, 1.3 * (fan - 0.5)).normalize(), face = x.clone().addScaledVector(way, -x.dot(way)).normalize().applyAxisAngle(way, u.spin + i * (rung ? 1.05 : 0.7)); piece(S, q, mid(0.52), way, face, (0.5 + 0.32 * u.silk) * (0.8 + 0.4 * fan), { bend: [0, 5, -3, 0], aside: 0.5, along: [0.1, 0, 0.4, 0], dark: [0.9, 1, 1, 1], plain: true, flip: i % 2 === 1 }); }
}

function draw(plan, map, rung) {
  const S = new Shape(map), { k, curve, hub, axis, units, pods, R, thick } = plan, P = map.pieces, name = map.colours[k.colour], dry = k.pods && k.pods.state !== 'green', n = units.length, stem = dry ? P.stalk.dry[0] : P.stalk.green[0];
  const T = rung === 2 ? [0, 1] : rung ? [0, 0.5, 1] : [0, 0.3, 0.62, 1]; rod(S, stem, T.map(curve), T.map((t) => thick * lerp(1.12, 0.92, t)), [5, 4, 3][rung], 0.9);
  for (const u of pods) { const to = u.at.clone().addScaledVector(u.dir, 0.003); rod(S, stem, rung ? [hub, to] : [hub, hub.clone().lerp(u.at, 0.6).addScaledVector(UP, -0.006), to], rung ? [thick, thick] : [thick * 0.9, thick, thick * 1.15], rung ? 3 : 4, 0.85); pod(S, P, u, k.pods.state, rung); }
  if (!n) return S.done();
  if (rung === 2) { // far off the whole ball as one sees it from outside, on three upright cards that cross in the middle of it, front and back each with its own light
    const young = plan.count.flower + plan.count.past === 0, q = P.ball[plan.count.past > n * 0.6 ? 'past' : plan.count.flower > n * 0.3 ? name : units[0].age > 0.15 || !young ? 'bud' : 'green'][0], reach = units.reduce((m, u) => Math.max(m, u.at.distanceTo(hub)), 0), z = (reach * 1000) / (q.mm[0] * 0.475), g0 = Math.atan2(axis.z, axis.x);
    for (let i = 0; i < 6; i++) { const g = g0 + (i * TAU) / 6; ballCard(S, q, hub, UP.clone().addScaledVector(axis, 0.15).normalize(), new Vector3(Math.cos(g), 0, Math.sin(g)), z, 0.5); } return S.done();
  }
  for (const [i, u] of units.entries()) {
    const a = u.look, s = u.size, L = u.shade, across = new Vector3().crossVectors(a, Math.abs(a.y) < 0.9 ? UP : axis).normalize().applyAxisAngle(a, u.spin);
    for (const g of rung === 0 && u.part !== 'flower' ? [0, 1.6] : [0]) thread(S, u.part === 'past' ? P.stalk.old[0] : P.stalk.fresh[0], hub, u.at, rung ? 0.0009 : 0.0007, L * 0.85, u.spin + g);
    if (u.part === 'bud') { const kind = u.age + 0.1 * u.rnd2 < 0.17 ? 'green' : 'rose', q = P.bud[kind][0]; if (rung) { for (const g of [0, 1.57]) piece(S, P.buds[kind][0], u.at, a, across.clone().applyAxisAngle(a, g), s * 1.06, { plain: true, aside: 0.5, along: [-0.1, 0, 0.6, 0], dark: [L * 0.85, L, L, L] }); continue; } barrel(S, q, u.at, a, [[-0.6, 0, 0], [3, 3.6, 0.36], [6.7, 3.4, 0.74], [9.1, 0, 1]], 5, u.spin, s, L); continue; }
    if (u.part === 'past' && u.over > 0.25 + 0.4 * u.rnd2) { const q = pickOf(P.past.all, u.rnd); for (const g of rung ? [0] : [0, 1]) piece(S, q, u.at, a, across.clone().applyAxisAngle(a, g * 1.6), s * (rung ? 1.35 : 1), { plain: true, aside: 0.35, along: [0, 0, 0.3, 0], dark: [L * 0.9, L, L, L], flip: u.rnd2 > 0.5 }); continue; }
    const kind = u.part === 'past' ? 'past' : name;
    if (rung === 0) { crown(S, P.face[kind][0], u.at, a, u.spin, s * lerp(1, 0.86, u.part === 'past' ? 1 : 0), L, u.open); if (u.d.dot(axis) > -0.3 && u.d.y > -0.6) skirt(S, P.petal[kind], u.at, a, u.spin, s, L * 0.92, u); continue; } // (round the stalk, and from below, their petals are out of sight)
    const q = P.face[kind][0], [cu, cv] = q.marks[5], [u0, v0, u1, v1] = q.uv, z = 1.08 * s; skirt(S, P.petal[kind], u.at, a, u.spin, s * 1.22, L * 0.92, u, 3); piece(S, q, u.at.clone().addScaledVector(a, 0.0038), across, a, z, { plain: true, aside: 0.3, along: [-0.2, 0, 0.2, 0], bend: [1.5, 1.5, 1.5, 0], dark: [L, L, L, L], centre: ((cv - v0) / (v1 - v0)) * q.mm[1] - q.foot });
  }
  return S.done();
}
