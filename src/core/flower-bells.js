// Panicles of bells (princess tree): out of cups of golden felt, on stalks that turn over, violet bells hang down and outward: two short lips above, rolled back, three long pale ones below, reaching
// toward the stalk, yellow in the throat.
//
// The panicle is planned with the other heads (flower-heads.js planHead: every flower with its place, its turn in the season, its share of light); here it is drawn, from pieces that are
// cut out of photographs with their own outline (flower-cards.js, scripts/texture/flower_pieces.py). For a head that one can walk up to: every bell a round tube with a deep mouth and a cup
// about its neck. From a few metres on, and so for most of a tree in flower: the whole bell with its cup from two sides, on two cards that cross in it, and its open mouth across them, which is what one
// sees from below. Higher up one card a bell; from far off one body in a coat of bells.

import { Vector3 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { corner, facet, piece } from './flower-cards.js';

const TAU = Math.PI * 2, LIFE = 0.052; // (m, from the cup's foot to the lower lip: the length at which the pieces are as large as in life)
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t) => Math.max(0, Math.min(1, t));
const _p = new Vector3(), _n = new Vector3(), Y = new Vector3(0, 1, 0);

/** A round body: rows of [mm along `dir`, radius (mm), where in the strip (0..1)], in a strip of the picture that runs half round it and back. */
function barrel(S, q, at, dir, rows, sides, spin, z, shade) {
  const [u0, v0, u1, v1] = q.uv, x = new Vector3(1, 0, 0).addScaledVector(dir, -dir.x), m = z / 1000; if (x.lengthSq() < 0.05) x.set(0, 0, 1).addScaledVector(dir, -dir.z); x.normalize(); const y = new Vector3().crossVectors(dir, x), half = Math.ceil(sides / 2); let before = null;
  for (const [r, [t, w, v]] of rows.entries()) {
    const a = rows[Math.max(0, r - 1)], b = rows[Math.min(rows.length - 1, r + 1)], slope = (a[1] - b[1]) / Math.max(1e-6, b[0] - a[0]), ring = [], light = Array.isArray(shade) ? lerp(shade[0], shade[1], r / (rows.length - 1)) : shade;
    for (let j = 0; j <= sides; j++) { const g = (j / sides) * TAU + spin, run = j <= half ? j / half : (sides - j) / (sides - half); _n.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); _p.copy(at).addScaledVector(dir, t * m).addScaledVector(_n, w * m); _n.addScaledVector(dir, w ? slope : Math.sign(slope) * 2).normalize(); S.pos.push(_p.x, _p.y, _p.z); S.nrm.push(_n.x, _n.y, _n.z); S.uv.push(u0 + (u1 - u0) * (0.03 + 0.94 * run), v0 + (v1 - v0) * (0.02 + 0.96 * v)); S.shade.push(light); ring.push(S.n++); }
    if (before) for (let j = 0; j < sides; j++) { if (rows[r - 1][1]) facet(S, before[j], before[j + 1], ring[j]); if (w) facet(S, before[j + 1], ring[j + 1], ring[j]); } before = ring;
  }
}

/** A stalk through these points (m), each with its radius; its strip runs up and down again from point to point. */
function rod(S, q, points, radii, sides, shade) {
  const [u0, v0, u1, v1] = q.uv, d = points.at(-1).clone().sub(points[0]).normalize(), x = new Vector3(0, 0, 1).addScaledVector(d, -d.z).normalize(), y = new Vector3().crossVectors(d, x), half = Math.ceil(sides / 2); let before = null;
  for (const [i, p] of points.entries()) { const ring = []; for (let j = 0; j <= sides; j++) { const g = (j / sides) * TAU, run = j <= half ? j / half : (sides - j) / (sides - half); _n.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); _p.copy(p).addScaledVector(_n, radii[i]); S.pos.push(_p.x, _p.y, _p.z); S.nrm.push(_n.x, _n.y, _n.z); S.uv.push(u0 + (u1 - u0) * (0.04 + 0.92 * run), lerp(v0, v1, i % 2 ? 0.98 : 0.02)); S.shade.push(shade); ring.push(S.n++); } if (before) for (let j = 0; j < sides; j++) { facet(S, before[j], before[j + 1], ring[j]); facet(S, before[j + 1], ring[j + 1], ring[j]); } before = ring; }
}

/**
 * A mouth, photographed from the front: from deep in the tube to its rim, and from there out into the lips, each as long as it is and bent out of the picture's plane at the rim: the lower one and those at the sides
 * reach on the way the bell looks, the upper one rolls back. at: the middle of the rim; dir: from the lower lip to the upper; out: the way the bell looks. `near`: with the rim itself, twelve triangles, else four.
 */
function mouth(S, q, at, dir, out, z, shade, near, open = 1) {
  const [w, h] = q.mm, [mx, my] = q.mid, m = z / 1000, c = { at, dir, face: out, side: new Vector3().crossVectors(dir, out), uv: q.uv }, R = 5.6, put = (x, y, deep, aside, along, light) => corner(S, c, x[0] * m, y[0] * m, deep * m, mx + x[1] / w, my + y[1] / h, aside, along, light * shade);
  const lip = (long, turn) => [R + (long - R) * Math.cos(turn), (long - R) * Math.sin(turn)], up = lip((1 - my) * h, lerp(1.2, -0.45, open)), right = lip((1 - mx) * w, lerp(1.3, 0.58, open)), low = lip(my * h, lerp(1.4, 0.72, open)), left = lip(mx * w, lerp(1.3, 0.58, open));
  const middle = put([0, 0], [0, 0], near ? -17 : -9, 0, 0, near ? 0.42 : 0.6), far = [put([0, 0], [up[0], (1 - my) * h], up[1], 0, 0.3, 1), put([right[0], (1 - mx) * w], [0, 0], right[1], -0.35, 0, 1), put([0, 0], [-low[0], -my * h], low[1], 0, 0.4, 1), put([-left[0], -mx * w], [0, 0], left[1], 0.35, 0, 1)];
  if (!near) { for (let i = 0; i < 4; i++) facet(S, middle, far[i], far[(i + 1) % 4]); return; }
  const rim = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, y]) => put([x * 5.6, x * 5.6], [y * 5.2, y * 5.2], 0, -x * 0.3, -y * 0.25, 0.85));
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; facet(S, middle, rim[i], rim[j]); facet(S, far[j], rim[i], rim[j]); facet(S, far[i], far[j], rim[i]); }
}

const pickOf = (list, r) => list[Math.min(list.length - 1, Math.floor(clamp(r) * list.length))];

/** One panicle at one of its four levels, from planHead's plan. map: { pieces, ... }. */
export function drawBells(plan, map, rung) {
  const S = new Shape(map), { k, units, axis } = plan, P = map.pieces, n = units.length, count = (part) => units.filter((u) => u.part === part).length, ripe = clamp(k.ripe ?? 1) > 0.5 ? P.strip.brown[0] : P.strip.green[0];
  if (rung === 3) { // far off: one body, as thick as the panicle looks through its gaps, in a coat of what most of it is
    const c = { flower: count('flower'), bud: count('bud'), fruit: count('fruit') }, [part, most] = Object.entries(c).reduce((a, b) => (b[1] > a[1] ? b : a)); if (!most) return S.done();
    const q = part === 'flower' ? P.crowd.all[0] : part === 'bud' ? P.strip.felt[0] : ripe, out = part === 'flower' ? 0.03 : 0.006, tall = k.height * 1000, wide = (k.radius + out) * 1000 * 0.72 * Math.sqrt(Math.min(1, most / n + 0.2)); barrel(S, q, axis(0).addScaledVector(Y, -out), axis(1).sub(axis(0)).normalize(), [[0, 0, 0], [tall * 0.36, wide, 0.4], [tall * 1.04, 0, 1]], 4, 0.4, 1, 0.84); return S.done();
  }
  const low = axis(0).setY(-0.012), T = [[0, 0.3, 0.62, 1], [0, 0.45, 1], [0, 1]][rung]; rod(S, P.strip.axis[0], [low, ...T.map(axis)], [1.05, ...T.map((t) => lerp(1, 0.42, t))].map((w) => w * k.thick), [6, 4, 3][rung], 0.9);
  if (k.core && rung && count('flower') > 0.4 * n) { // (in full flower a panicle is closed within: between its outer bells one sees more of them, in their shade, and not the sky)
    const tall = k.height * 1000, wide = k.radius * 1000 * k.core; barrel(S, P.crowd.all[0], axis(0), axis(1).sub(axis(0)).normalize(), [[tall * 0.03, wide * 0.55, 0], [tall * 0.36, wide, 0.4], [tall * 0.96, 0, 1]], 4, 0.4, 1, 0.66);
  }
  for (const [i, u] of units.entries()) {
    if (!u.part && !k.fruit || rung === 2 && k.core && u.part === 'flower' && u.rnd > 0.6) continue; // (high up, before a closed heart, three bells of five make the outline)
    // its frame: the way it goes, the way out of the panicle that stands square to that, and the way round
    const a = u.look, o = u.face.clone().setY(0); if (o.lengthSq() < 0.02) o.set(Math.cos(u.spin), 0, Math.sin(u.spin)); o.addScaledVector(a, -o.dot(a)).normalize(); const t = new Vector3().crossVectors(a, o), L = u.shade, z = (k.flower.long / LIFE) * u.size, foot = axis(u.node ?? clamp((u.at.y - k.stalk) / Math.max(1e-6, k.height) - 0.05));
    if (rung === 0) { const knee = foot.clone().lerp(u.at, 0.62).addScaledVector(Y, 0.3 * foot.distanceTo(u.at)); rod(S, P.strip.stalk[0], [foot, knee, u.at], [k.thick * 0.55, k.thick * 0.42, k.thick * 0.5], 3, L * 0.85); }
    else if (rung === 1 && u.part) { const g = u.at.clone().sub(foot).normalize(), s = new Vector3().crossVectors(g, Math.abs(g.y) < 0.8 ? Y : o).normalize(), c = { at: foot, dir: g, face: new Vector3().crossVectors(s, g), side: s, uv: P.strip.stalk[0].uv }, far = foot.distanceTo(u.at), w = k.thick * 0.5, ids = [[-w, 0, 0, 0], [w, 0, 1, 0], [w, far, 1, 0.6], [-w, far, 0, 0.6]].map(([x, y, uu, v]) => corner(S, c, x, y, 0, uu, v, 0, 0, L * 0.8)); facet(S, ids[0], ids[1], ids[2]); facet(S, ids[0], ids[2], ids[3]); }
    if (!u.part) continue;
    const cup = (scale) => { const q = pickOf(P.cup.all, u.rnd); for (const [face, side] of [[o, t], [t, o]]) piece(S, q, u.at, a, face, z * scale, { aside: 0, along: [0.1, 0.1, 0.1], dark: [L * 0.85, L, L], plain: true, side }); };
    if (u.part === 'flower' || u.part === 'faded') {
      const shut = u.open < 0.55, turned = (u.rnd * 7.7) % 1, front = shut ? P.closed.all[0] : pickOf(P.bell.front, turned), sideways = shut ? P.closed.all[0] : pickOf(P.bell.side, turned), stem = sideways === P.bell.side[0] ? o : o.clone().negate(), across = { aside: 0, along: [0.25, 0.25, 0.1], dark: [L, L, L], plain: true }, grow = rung === 2 ? 1.42 : 1;
      if (rung === 0) { // round within; the cup's lobes and a closed bell's folds stand out from it on cards
        barrel(S, P.strip.felt[0], u.at, a, [[-0.6, 1.6, 0], [4.6, 5.4, 0.45], [11, 6, 1]], 4, u.spin, z, [L * 0.8, L]);
        if (shut) barrel(S, P.strip.tube[0], u.at, a, [[8, 4.4, 0.05], [24, 5.7, 0.5], [36, 6.2, 0.8], [43, 2.8, 0.97], [45, 0, 1]], 5, u.spin, z, L);
        if (shut) for (const [q, face, side] of [[front, o, u.rnd > 0.5 ? t : t.clone().negate()], [sideways, t, stem]]) piece(S, q, u.at, a, face, z * 1.04, { ...across, side });
        else { cup(1.06); barrel(S, P.strip.tube[0], u.at, a, [[8, 4.9, 0.03], [24, 6.3, 0.5], [39.5, 7.9, 1]], 5, u.spin, z, [L * 0.9, L]); mouth(S, P.mouth.all[0], u.at.clone().addScaledVector(a, 0.0395 * z), o, a, z * lerp(0.75, 1, u.open), L, true, u.open); }
        continue;
      }
      // (high up one card a bell: this one from outside, that one from its side, the third its mouth, as one sees them from below)
      const all = rung === 1, which = shut ? i % 2 : i % 3; if (all || which === 0) piece(S, front, u.at, a, o, z * grow, { ...across, side: u.rnd > 0.5 ? t : t.clone().negate() });
      if (all || which === 1) piece(S, sideways, u.at, a, t, z * grow, { ...across, side: stem });
      if (which === 2 && !all) { const q = P.mouth.all[0]; piece(S, q, u.at.clone().addScaledVector(a, 0.036 * z), o, a, z * 0.95, { bend: [12, 6, 0, 0], aside: 0, along: [0, 0, 0], dark: [L, L, L], centre: q.mid[1] * q.mm[1] - q.foot, lips: true }); }
      if (rung === 1 && !shut) mouth(S, P.mouth.all[0], u.at.clone().addScaledVector(a, 0.041 * z), o, a, z * lerp(0.75, 1, u.open), L, false, u.open);
    } else if (u.part === 'bud') {
      if (rung === 2 && i % 3) continue; const q = P.bud.all[0], big = z * (rung === 2 ? 1.7 : 1.25), w = { aside: 0, along: [0.1, 0.1, 0.4], dark: [L * 0.8, L, L], plain: true };
      if (!rung) { const r = big * 1.02; barrel(S, P.strip.felt[0], u.at, a, [[-0.5, 1.4, 0], [2.6, 4.3, 0.3], [6.2, 4.4, 0.7], [9.2, 1.9, 0.98], [9.6, 0, 1]], 6, u.spin, r, [L * 0.85, L]); continue; }
      piece(S, q, u.at, a, o, big, { ...w, side: t }); if (rung < 2) piece(S, q, u.at, a, t, big, { ...w, side: o });
    } else { // a capsule out of its cup
      const f = k.fruit, dir = a.clone().addScaledVector(Y, -(f.nod ?? 0) * 1.6).normalize(), long = f.long * u.size * 1000, wide = f.wide * 0.5 * u.size * 1000, rows = (rung === 2 ? [[0, 0], [0.45, 1], [1, 0]] : rung ? [[0, 0.3], [0.45, 1], [1, 0]] : f.rows).map(([y, w]) => [y * long, w * wide, y]);
      barrel(S, ripe, u.at, dir, rows, [6, 3, 3][rung], u.spin, rung === 2 ? 1.15 : 1, L); if (!rung) cup(0.95);
    }
  }
  return S.done();
}
