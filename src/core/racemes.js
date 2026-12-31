// Racemes: flowers along an axis of their own, each on a little stalk, the lowest the oldest. A pokeweed's leave the stem opposite a leaf, green and upright at first; they lengthen, bow over and hang, and what were
// white flowers are berries in September, black and round, on magenta stalks.
//
// They stand at the same nodes as the leaves (herb-leaves.js herbNodes). One number, the stage, says how far the season has gone; every raceme is so much older than the one above it, and every flower so much older
// than the one that follows it toward the tip: bud, flower, green berry, one that turns, a ripe one, and the red star that is left where a bird has been. Every flower draws the same random numbers whatever has become
// of it, so a dial for the season moves nothing else.
//
// The skins are cut from photographs (scripts/texture/flower_pieces.py): `face` a flower from the front, `side` from the side with its stamens, `bud`, `berry` unrolled once round with the star at its tip, `star` the
// sepals behind a ripe one, `stalk` the stalks, `disc` a berry as a flat picture, `coat` a crowd of them. Near by a berry is a round body and a flower a cup with its green heart in it; from some steps on a berry has
// eight sides and a flower is a card; far off a raceme is a slender body in a coat of the same flowers or berries.
//
// In winter nothing hangs there: the stems have broken at their joints and lie over one another (`fallen`).

import { Vector3, Matrix4 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { facet, piece } from './flower-cards.js';
import { herbNodes, outward } from './herb-leaves.js';
import { Rng } from './rng.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, GOLDEN = Math.PI * (3 - Math.sqrt(5)), UP = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const OPEN = 0.3, OVER = 0.46, GROWN = 0.64, TURNS = 0.76, RIPE = 0.86; // the age at which a flower opens and is over, at which its berry has its size, turns, and is ripe
const HEAD = {
  on: 1.15,                // on every shoot, below its tip: one node after the other bears one
  skip: [2, 4],            // the nodes at a tip that are too young for it (the least, the most)
  older: 0.5,              // the chance of one more on the branch below a fork
  long: 0.142,             // a grown one's length, from the stem to its tip (m)
  bare: 0.24,              // the share of it below the first flower
  thick: 0.0016,           // the radius of its axis at the stem (m)
  count: 44,               // flowers on it
  pedicel: 0.0075,         // a flower's own stalk (m), and a berry's
  rise: 50,                // how far off the stem it sets out (deg)
  step: 0.08,              // how much older each is than the one above it (of the season)
  young: 0.14,             // how much younger than the season the topmost is
  inner: [0.56, 0.8],     // so many of them, those deepest in the plant, the near level draws as the middle one does, and up to so many with plainer berries
  spread: 0.45,            // how much of the season lies between its lowest flower and its last
  berry: 0.0046,           // the radius of a ripe berry (m)
};

/**
 * Which nodes of a herb bear a raceme, and how old each is (species.foliage):
 *   racemes     how many on a shoot        bloomStage  the season: 0.45 June, 0.85 August, 1.15 September
 *   bloomCount  x: flowers on one          headSize    x: how large a flower, a berry is        racemeLong  how long a grown one is (m)
 *   eaten       the share of the ripe berries that birds have taken                              fallen      in winter, when the broken stems are all there is: how high the ground lies on the plant (m)
 * @returns {Map} for blooms.js buildBlooms
 */
export function planRacemes(terminals, stems, cfg, rng, spec) {
  const plan = new Map(), k = { ...HEAD, ...spec.head }, map = { pieces: spec.pieces }, per = cfg.bloomOff ? 0 : cfg.racemes ?? k.on, stage = cfg.bloomStage ?? 0.45, z = cfg.headSize ?? 1;
  for (const s of stems) { s.bears = null; s.unseen = cfg.fallen != null; }
  if (cfg.fallen != null) return fallen(stems, spec, map, cfg.fallen);
  for (const bed of herbNodes(terminals, stems, cfg.herb)) {
    const shoot = !bed.stem.children?.length, own = new Rng(`racemes:${bed.key}`), more = own.range(0.65, 1.35), chance = own.next(), skip = Math.round(own.range(...k.skip)), many = shoot ? Math.floor(per * more + chance) : (bed.stem.level ?? 0) > 0 && chance < k.older * Math.min(1, per) ? 1 : 0, nodes = bed.nodes.slice().reverse().slice(shoot ? skip : 0);
    for (const [rank, node] of nodes.slice(0, many).entries()) {
      const r = new Rng(`raceme:${bed.key}:${node.i}`), late = r.vary(0, 0.06), aside = r.vary(0, 0.3), seed = r.next(), rnd = r.next(), out = outward(node, node.az + Math.PI + aside), age = stage - k.young + (rank + (shoot ? 0 : 1.4)) * k.step + late; if (age < 0.03) continue; // (not yet to be seen among the young leaves)
      const of = { ...k, y: node.y, out, from: out.clone().multiplyScalar(node.r * 0.7), stage: Math.min(1.7, age), size: z, long: cfg.racemeLong ?? k.long, count: k.count * (cfg.bloomCount ?? 1), eaten: cfg.eaten ?? 0 }, name = `${bed.key}:${node.i}:${seed}`, grown = growRaceme(of, name, map);
      (bed.stem.bears ??= []).push(...grown.body.map((l) => l.map((p) => p.clone().add(node.p)))); // (leaves make room for it, herb-leaves.js)
      plan.set({ stem: bed.stem, i: node.i }, { name: 'head', piece: grown, matrix: new Matrix4().makeTranslation(node.p.x, node.p.y, node.p.z), wind: node.wind, centre: node.p.clone(), clear: 0, rnd, coarser: 0, plainer: () => growRaceme({ ...of, plain: true }, name, map) });
    }
  }
  // those deep in the plant are seen between leaves: a step simpler
  const all = [...plan.values()], mid = all.reduce((m, b) => m.addScaledVector(b.centre, 1 / all.length), new Vector3()), far = (b) => Math.hypot(b.centre.x - mid.x, b.centre.z - mid.z) + 0.8 * Math.max(0, b.centre.y - mid.y); if (all.length > 14) for (const [i, b] of all.sort((a, b) => far(a) - far(b)).entries()) if (i < k.inner[0] * all.length) b.coarser = 1; else if (i < k.inner[1] * all.length) b.piece = b.plainer(); for (const b of all) delete b.plainer;
  return plan;
}

const memory = new Map(); // racemes that have been grown, by everything they grow from
export function growRaceme(k, seed, map) {
  const key = JSON.stringify([k, seed]); if (memory.has(key)) return memory.get(key);
  const plan = planRaceme(k, new Rng(seed)), lods = [0, 1, 2].map((rung) => draw(plan, map, rung)), P = lods[0].attributes.position; let height = 0, radius = 0; for (let i = 0; i < P.count; i++) { height = Math.max(height, P.getY(i)); radius = Math.max(radius, Math.hypot(P.getX(i), P.getZ(i))); }
  const { points } = plan, half = Math.round(points.length * 0.6), body = [[points[3], points[half]], [points[half], points.at(-1)]], wide = 0.8 * plan.wide, [bx, bz] = crossOf(plan.ways[half]); if (wide > 0.004) for (let i = 0; i < 3; i++) { const off = bx.clone().multiplyScalar(wide * Math.cos(i * 2.0944)).addScaledVector(bz, wide * Math.sin(i * 2.0944)); body.push([points[5].clone().add(off), points.at(-1).clone().add(off)]); } // (what a leaf must not go through: its axis, and three lines through the berries round it)
  const grown = { lods, height, radius, foot: k.thick, top: [points.at(-1).x, points.at(-1).z], hub: points[points.length >> 1].clone(), snow: false, count: plan.count, plan, body };
  if (memory.size > 700) memory.delete(memory.keys().next().value); memory.set(key, grown); return grown;
}

const STEPS = 12;
/** Everything of one raceme, in metres from the middle of the stem at its node: its axis, its flowers with what has become of each. */
export function planRaceme(k, rng) {
  const { y, out } = k, age = k.stage, z = k.size, slack = rng.range(0.78, 1.2), heavy = rng.vary(0, 0.2), side = rng.vary(0, 0.5), many = Math.max(6, Math.round(k.count * rng.range(0.76, 1.24))), first = rng.range(0, TAU);
  const long = k.long * slack * lerp(0.2, 1, smooth(0, 0.52, age)), load = clamp(smooth(0.26, 0.82, age) + heavy * smooth(0.2, 0.5, age)), a = k.rise * RAD, d = y.clone().multiplyScalar(Math.cos(a)).addScaledVector(out, Math.sin(a)).addScaledVector(new Vector3().crossVectors(y, out), side * 0.3).normalize();
  const points = [k.from.clone()], ways = [d.clone()]; for (let i = 0; i < STEPS; i++) { points.push(points[i].clone().addScaledVector(d, long / STEPS)); d.y += (lerp(0.5, -3.4, load) * lerp(1.5, 0.7, i / STEPS)) / STEPS; d.normalize(); ways.push(d.clone()); }
  const at = (t) => { const x = clamp(t) * STEPS, i = Math.min(STEPS - 1, Math.floor(x)); return points[i].clone().lerp(points[i + 1], x - i); }, way = (t) => { const x = clamp(t) * STEPS, i = Math.min(STEPS - 1, Math.floor(x)); return ways[i].clone().lerp(ways[i + 1], x - i).normalize(); };
  const units = [], count = { bud: 0, flower: 0, green: 0, turning: 0, ripe: 0, star: 0 }, bare = k.bare * lerp(0.5, 1, smooth(0, 0.4, age));
  for (let i = 0; i < many; i++) {
    const n = Array.from({ length: 8 }, () => rng.next()), v = (j) => n[j] * 2 - 1, p = (i + 0.5) / many, own = age * (1 + k.spread) - p * k.spread + 0.05 * v(0), t = lerp(bare, 0.995, p ** 0.92), dir = way(t), g = first + i * GOLDEN + 0.35 * v(1);
    const x = new Vector3().crossVectors(dir, Math.abs(dir.y) < 0.9 ? UP : X).normalize(), w = new Vector3().crossVectors(dir, x), part = own < OPEN ? 'bud' : own < OVER ? 'flower' : own < TURNS ? 'green' : own < RIPE ? 'turning' : n[2] < k.eaten * smooth(RIPE, 1.35, own) ? 'star' : 'ripe'; count[part]++;
    const fruit = smooth(OVER, GROWN, own), lean = lerp(0.55, 0.12, smooth(0.05, 0.4, own)) + 0.12 * v(3), look = x.multiplyScalar(Math.cos(g)).addScaledVector(w, Math.sin(g)).addScaledVector(dir, lean).normalize(), stalk = k.pedicel * Math.sqrt(z) * lerp(0.28, 1, smooth(0, 0.34, own)) * lerp(1, 0.98, fruit) * (1 + 0.16 * v(4)) * lerp(1.06, 0.78, p);
    const foot = at(t), to = foot.clone().addScaledVector(look, stalk), face = look.clone().addScaledVector(UP, 0.12 * v(5)).addScaledVector(x, 0.2 * v(6)).normalize();
    units.push({ part, foot, at: to, look: face, spin: n[7] * TAU, rnd: n[5], rnd2: n[2], own, open: smooth(OPEN - 0.03, OPEN + 0.07, own), size: z * (1 + 0.1 * v(6)), r: k.berry * z * (1 + 0.12 * v(7)) * (part === 'bud' ? lerp(0.12, 0.32, smooth(-0.2, OPEN, own)) : lerp(0.34, 1, fruit)), shade: lerp(0.72, 1, smooth(-1, 0.4, look.y)) });
  }
  return { k, points, ways, units, count, age, long, wide: units.reduce((m, u) => m + u.at.distanceTo(u.foot) + u.r, 0) / units.length, thick: k.thick * Math.sqrt(z) * lerp(0.6, 1, smooth(0.1, 0.6, age)) };
}

// ---- the shapes --------------------------------------------------------------------------------------------------

const _n = new Vector3(), _q = new Vector3(), pickOf = (list, r) => list[Math.min(list.length - 1, Math.floor(clamp(r) * list.length))];
export const put = (S, p, n, u, v, shade) => { S.pos.push(p.x, p.y, p.z); S.nrm.push(n.x, n.y, n.z); S.uv.push(u, v); S.shade.push(shade); return S.n++; };
/** Two ways across a direction. */
export const crossOf = (d) => { const x = new Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? UP : X).normalize(); return [x, new Vector3().crossVectors(d, x)]; };

/** A stalk through these points, a strip half round it and back, up it and down again from one point to the next. */
export function rod(S, q, points, radii, sides, shade, spin = 0, ends = false) {
  const [u0, v0, u1, v1] = q.uv, half = Math.ceil(sides / 2); let before = null, x = null;
  for (const [i, p] of points.entries()) {
    const d = new Vector3().subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize(); x = (x ?? crossOf(d)[0]).clone().addScaledVector(d, -(x ? x.dot(d) : 0)); if (x.lengthSq() < 1e-4) [x] = crossOf(d); x.normalize(); const y = new Vector3().crossVectors(d, x), ring = [];
    for (let j = 0; j <= sides; j++) { const g = (j / sides) * TAU + spin, run = j <= half ? j / half : (sides - j) / (sides - half); _n.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); _q.copy(p).addScaledVector(_n, radii[i]); ring.push(put(S, _q, _n, lerp(u0, u1, 0.06 + 0.88 * run), lerp(v0, v1, i % 2 ? 0.97 : 0.03), shade)); }
    if (before) for (let j = 0; j < sides; j++) { facet(S, before[j], before[j + 1], ring[j]); facet(S, before[j + 1], ring[j + 1], ring[j]); }
    if (ends && (i === 0 || i === points.length - 1)) { _n.copy(d).multiplyScalar(i ? 1 : -1); const c = put(S, p, _n, (u0 + u1) / 2, lerp(v0, v1, 0.5), shade * 0.8), rim = ring.slice(0, sides).map((j) => { const o = j * 3; _q.set(S.pos[o], S.pos[o + 1], S.pos[o + 2]); return put(S, _q, _n, (u0 + u1) / 2, lerp(v0, v1, 0.45), shade * 0.8); }); for (let j = 0; j < sides; j++) facet(S, c, rim[j], rim[(j + 1) % sides]); }
    before = ring;
  }
}

/** A thin stalk as a ribbon that ends in a point, or as two that cross. */
function thread(S, q, from, to, half, shade, spin, many = 1) {
  const [u0, v0, u1, v1] = q.uv, d = to.clone().sub(from).normalize(), [x0, y0] = crossOf(d);
  for (let i = 0; i < many; i++) { const g = spin + (i * Math.PI) / many, x = x0.clone().multiplyScalar(Math.cos(g)).addScaledVector(y0, Math.sin(g)), n = new Vector3().crossVectors(x, d); facet(S, put(S, _q.copy(to).addScaledVector(x, half), n, u1, v1, shade), put(S, _q.copy(to).addScaledVector(x, -half), n, u0, v1, shade), put(S, from, n, (u0 + u1) / 2, v0, shade * 0.85)); }
}

const PAST = 12, EDGE = 90 + PAST; // (deg: how far beyond a berry's widest its picture goes, scripts/texture/round_fruit.py)
/** A round fruit about `c`, its tip toward `d`: rings at these angles from its tip (deg), its unrolled skin once round it; past its widest that runs back again. `flat`: how much shorter it is than wide; `dent`: how deep its tip lies (of its radius). */
export function ball(S, q, c, d, r, rings, sides, spin, shade, flat = 0.86, dent = 0.1) {
  const [u0, v0, u1, v1] = q.uv, [x, y] = crossOf(d); let before = null;
  for (const [i, g] of rings.entries()) {
    const s = Math.sin(g * RAD), co = Math.cos(g * RAD), v = 1 - (g <= EDGE ? g : 2 * EDGE - g) / EDGE, h = co * flat - (g < 40 ? dent * (1 - g / 40) : 0), ring = [];
    for (let j = 0; j <= sides; j++) { const f = (j / sides) * TAU + spin; _n.copy(x).multiplyScalar(Math.cos(f)).addScaledVector(y, Math.sin(f)); _q.copy(c).addScaledVector(d, h * r).addScaledVector(_n, s * r); _n.multiplyScalar(s * flat).addScaledVector(d, co).normalize(); ring.push(put(S, _q, _n, lerp(u0, u1, 0.004 + 0.992 * (j / sides)), lerp(v0, v1, clamp(v, 0.02, 0.985)), shade * lerp(0.82, 1, smooth(150, 70, g)))); }
    if (before) for (let j = 0; j < sides; j++) { if (rings[i - 1] > 0) facet(S, before[j], before[j + 1], ring[j]); if (g < 180) facet(S, before[j + 1], ring[j + 1], ring[j]); } before = ring;
  }
}

/** A flower open to its front: five triangles from its middle to beyond the tips of its petals, each corner where its picture has it; between the petals that is cut out. `cup`: how far the tips stand forward (mm). */
export function star(S, q, at, d, spin, z, shade, cup = 0, over = 1.14) {
  const [u0, v0, u1, v1] = q.uv, [w, h] = q.mm, [cu, cv] = q.marks.at(-1), [x0, y0] = crossOf(d), x = x0.clone().multiplyScalar(Math.cos(spin)).addScaledVector(y0, Math.sin(spin)), y = new Vector3().crossVectors(d, x), m = z / 1000, tips = q.marks.slice(0, -1), middle = put(S, at, d, cu, cv, shade);
  const ids = tips.map(([u, v]) => { const a = ((u - cu) / (u1 - u0)) * w * over, b = ((v - cv) / (v1 - v0)) * h * over, l = Math.hypot(a, b); _n.copy(d).addScaledVector(x, (-0.5 * cup * a) / (l * l) * 2).addScaledVector(y, (-0.5 * cup * b) / (l * l) * 2).normalize(); return put(S, _q.copy(at).addScaledVector(x, a * m).addScaledVector(y, b * m).addScaledVector(d, cup * m), _n, cu + (u - cu) * over, cv + (v - cv) * over, shade); });
  for (let i = 0; i < ids.length; i++) facet(S, middle, ids[i], ids[(i + 1) % ids.length]);
}

const ROUND = [0, 50, 100, 150], PLAIN = [0, 60, 120, 180], EIGHT = [0, 90, 180], card = { plain: true, aside: 0.4, along: [-0.1, 0, 0.3, 0] }, skinOf = (P, u) => P.berry[u.part === 'green' ? (u.own > 0.7 && u.rnd < 0.4 ? 'half' : 'green') : u.part === 'turning' ? (u.rnd < 0.5 ? 'half' : 'turning') : 'ripe'][0];

function draw(plan, map, rung) {
  const S = new Shape(map), { k, points, units, age, thick } = plan, P = map.pieces, stem = P.stalk[age < 0.24 ? 'young' : age < 0.56 ? 'flower' : 'ripe'][0], keep = [1, 3, 6][rung], axis = points.filter((_, i) => i % keep === 0 || i === points.length - 1), run = (i) => i / (axis.length - 1);
  if (units.length) { const last = units.at(-1).foot; while (axis.length > 2 && axis.at(-2).distanceTo(points[0]) > last.distanceTo(points[0])) axis.pop(); axis[axis.length - 1] = last.clone().addScaledVector(plan.ways.at(-1), 0.0012); } // (it ends with its last flower)
  rod(S, stem, axis, axis.map((_, i) => thick * lerp(1.15, 0.45, run(i))), [5, 3, 3][rung], 0.9);
  if (rung === 2) { // far off a slender body in a coat of what it bears
    const n = plan.count, fruit = n.green + n.turning + n.ripe, coat = P.coat[n.ripe + n.turning > units.length * 0.3 ? 'ripe' : fruit > units.length * 0.45 ? 'green' : 'flower'][0], bearing = units.filter((u) => u.part !== 'star'); if (!bearing.length) return S.done();
    const wide = bearing.reduce((m, u) => m + u.at.distanceTo(u.foot) + (u.part === 'flower' ? 0.0026 : u.r) , 0) / bearing.length, thin = lerp(0.36, 0.74, clamp(fruit / units.length)) * clamp(bearing.length / 22, 0.5, 1.1), rows = [0, 0.28, 0.72, 1], a = bearing[0].foot, b = bearing.at(-1).foot, mid = bearing[bearing.length >> 1].foot, line = [a, a.clone().lerp(mid, 0.7), mid.clone().lerp(b, 0.55), b];
    const [u0, v0, u1, v1] = coat.uv; let before = null, x = null; for (const [i, p] of line.entries()) { const d = new Vector3().subVectors(line[Math.min(3, i + 1)], line[Math.max(0, i - 1)]).normalize(); x = (x ?? crossOf(d)[0]).clone().addScaledVector(d, -(x ? x.dot(d) : 0)).normalize(); const y = new Vector3().crossVectors(d, x), ring = [], w = wide * thin * [0.5, 1, 0.85, 0][i]; for (let j = 0; j <= 4; j++) { const g = (j / 4) * TAU; _n.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); _q.copy(p).addScaledVector(_n, w); ring.push(put(S, _q, _n, lerp(u0, u1, j % 2 ? 0.98 : 0.02), lerp(v0, v1, 0.98 - 0.96 * rows[i]), 0.84)); } if (before) for (let j = 0; j < 4; j++) { facet(S, before[j], before[j + 1], ring[j]); if (i < 3) facet(S, before[j + 1], ring[j + 1], ring[j]); } before = ring; }
    return S.done();
  }
  for (const u of units) {
    const L = u.shade, d = u.look, m = u.size, fine = rung === 0; thread(S, stem, u.foot.clone().addScaledVector(d, -thick * 0.8), u.at, (fine ? 0.0005 : 0.0007) * Math.sqrt(m) * lerp(0.8, 1.2, smooth(0.1, 0.8, u.own)), L * 0.95, u.spin, fine ? 2 : 1);
    if (u.part === 'bud') { if (fine) { const small = k.plain || u.r < 0.0011; ball(S, P.bud.white[0], u.at.clone().addScaledVector(d, u.r * 0.85), d, u.r * 1.1, small ? EIGHT : [0, 66, 128], small ? 4 : 5, u.spin, L, 1.06, 0); } else piece(S, P.disc.bud[0], u.at.clone().addScaledVector(d, u.r), crossOf(d)[0], d, (u.r * 2000) / P.disc.bud[0].long, { ...card, centre: P.disc.bud[0].long / 2, dark: [L, L, L, L] }); continue; }
    if (u.part === 'flower') {
      const q = pickOf(P.face.open, u.rnd); if (!fine) { piece(S, q, u.at, crossOf(d)[0].applyAxisAngle(d, u.spin), d, m, { ...card, centre: ((q.marks.at(-1)[1] - q.uv[1]) / (q.uv[3] - q.uv[1])) * q.mm[1] - q.foot, dark: [L, L, L, L] }); continue; }
      star(S, q, u.at, d, u.spin, m, L, lerp(1.7, 0.1, u.open)); const heart = P.berry.green[0]; ball(S, heart, u.at.clone().addScaledVector(d, 0.0003 * m), d, 0.00118 * m, [0, 92], 5, u.spin, L * 0.95, 1.05, 0); piece(S, P.side.open[0], u.at, d, crossOf(d)[0].applyAxisAngle(d, u.spin + 0.6), m, { ...card, dark: [L * 0.9, L, L, L] }); continue;
    }
    if (u.part === 'star') { const q = P.star.ripe[0]; if (fine) star(S, q, u.at, d, u.spin, m * 0.92, L, 0.6); else piece(S, q, u.at, crossOf(d)[0], d, m * 0.9, { ...card, centre: q.long / 2, dark: [L, L, L, L] }); continue; }
    const q = skinOf(P, u), c = u.at.clone().addScaledVector(d, u.r * 0.72); ball(S, q, c, d, u.r, !fine ? EIGHT : k.plain || u.r < 0.0033 ? PLAIN : ROUND, fine ? (u.r < 0.0033 ? 6 : k.plain ? 7 : 10) : 4, u.spin, L, 0.86, u.part === 'ripe' ? 0.05 : 0.16);
    if (fine) { const back = u.part === 'green' ? pickOf(P.face.open, u.rnd) : P.star.ripe[0]; piece(S, back, u.at.clone().addScaledVector(d, u.r * 0.02), crossOf(d)[0].applyAxisAngle(d, u.spin), d.clone().negate(), m * lerp(0.72, 0.98, smooth(0.5, 0.8, u.own)), { ...card, centre: back.long / 2, bend: [0, 0.8, 0, 0], dark: [L * 0.85, L * 0.85, L * 0.85, L * 0.85] }); }
  }
  return S.done();
}

// ---- winter ------------------------------------------------------------------------------------------------------

/** What a stand of thick soft stems is in winter: each has broken at a joint, its upper part hangs over or lies on the ground, straight pale sticks crossing one another. Every stick is one of the plant's runs and as long as that was. */
function fallen(stems, spec, map, ground) {
  const plan = new Map(), below = new Set(stems.flatMap((s) => s.children ?? [])), q = spec.pieces.stalk.winter[0], floor = ground + 0.002;
  for (const [i, root] of stems.filter((s) => !below.has(s)).entries()) {
    const r = new Rng(`fallen:${i}:${Math.round(root.points.at(-1).x * 1e4)}`), sticks = [], foot = root.points[0].clone();
    const lay = (from, d, long, thick, tall) => { // a stick from here, held up by the ground where it meets it
      const n = [r.vary(0, 1), r.vary(0, 1), r.vary(0, 1)], at = [from]; const kink = 0.35 + 0.3 * Math.abs(n[0]); for (const t of [kink, 1]) { const p = at.at(-1).clone().addScaledVector(d, long * (t === 1 ? 1 - kink : kink)); if (p.y < floor + thick) { p.y = floor + thick * (1 + Math.abs(n[1])); } at.push(p); d.addScaledVector(X, 0.12 * n[1]).addScaledVector(new Vector3(0, 0, 1), 0.12 * n[2]).normalize(); } sticks.push({ at, thick, tall }); return at.at(-1); };
    const fall = (s, from, order, loose) => {
      const long = s.points.reduce((n, p, j) => n + (j ? p.distanceTo(s.points[j - 1]) : 0), 0), thick = Math.max(0.002, s.radii[0] * 0.82), az = r.range(0, TAU), was = new Vector3().subVectors(s.points.at(-1), s.points[0]).normalize(), breaks = r.next(), gone = r.next(), drop = r.range(0.45, 1.25), much = r.next(); if (order > 1 && gone < 0.22) return; // (some of the thin ends have blown away)
      const d = loose ? was.clone().multiplyScalar(0.45).add(new Vector3(Math.cos(az) * 0.8, -drop - 0.25 * order, Math.sin(az) * 0.8)).normalize() : was, end = from.clone();
      if (!order && breaks < 0.9) { const stand = lerp(0.35, 0.95, much), knee = lay(end, d, long * stand, thick, true), over = was.clone().multiplyScalar(0.2).add(new Vector3(Math.cos(az), -drop, Math.sin(az))).normalize(), to = lay(knee, over, Math.max(0.05, long * (1 - stand)), thick * 0.92, false); for (const c of s.children ?? []) fall(c, to, 1, true); return; }
      const to = lay(end, d, long, thick, !order); for (const c of s.children ?? []) fall(c, to, order + 1, loose || breaks < 0.85);
    };
    fall(root, new Vector3(), 0, false);
    const lods = [0, 1, 2].map((rung) => { const S = new Shape(map); for (const { at, thick } of sticks) { if (rung === 2 && thick < 0.0032) continue; const line = rung ? [at[0], at.at(-1)] : at; rod(S, q, line, line.map((_, j) => thick * lerp(1, 0.86, j / (line.length - 1))), [6, 4, 3][rung], 0.95, 0.4, !rung); } return S.done(); }), P = lods[0].attributes.position; let height = 0, radius = 0; for (let j = 0; j < P.count; j++) { height = Math.max(height, P.getY(j)); radius = Math.max(radius, Math.hypot(P.getX(j), P.getZ(j))); }
    plan.set({ stem: root, i: 0 }, { name: 'head', piece: { lods, height, radius, foot: root.radii[0], top: [0, 0], hub: new Vector3(0, height / 2, 0), snow: false, count: { sticks: sticks.length }, sticks }, matrix: new Matrix4().makeTranslation(foot.x, foot.y, foot.z), wind: 0, centre: foot, clear: 0, rnd: r.next(), coarser: 0 });
  }
  return plan;
}
