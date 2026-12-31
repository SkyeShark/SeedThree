// Spikes of small flowers in whorls (lavender): on a bare, four-edged stalk one ring of felted cups above the other, the lowest often apart, out of a few of them at a
// time a two-lipped flower, on others the dark rest of one, brown bracts below each ring.
//
// A spike is a head like those of flower-heads.js, which grows it from the plant's seed and dials. It differs in its pictures: each piece, a cup, a flower from the front,
// a flower from the side, a bract, has its own outline in the picture's alpha (scripts/texture/flower_pieces.py), felt and all, and stands on a small folded card: a kite with a foot, a tip,
// a corner on either side and a point in the middle that stands out (the cup's belly) or lies deep (the flower's throat). Four triangles make a round cup so.
//
// The whole spike is planned once, every cup with its place, its lean, its age. Close by all of it is drawn; from a few metres on a plain body in a coat of the same cups stands for
// them, with the open flowers before it, and from far off the body alone.

import { Vector3 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { corner, facet, piece } from './flower-cards.js';
import { Rng } from './rng.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, OPEN = 0.3; // the age at which a flower opens
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t) => Math.max(0, Math.min(1, t)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** One spike, as growHead gives a head. `map`: { colours: names, cups: which cups each colour has, pieces: part -> kind -> [{ uv, mm, mid, foot, long }] }. `k`: planHeads' measures (HEAD in flower-heads.js), and in it
 *  flower.long: a cup's length (m), by which every piece is as large as life or larger; lasts: how much of the season one flower is open; vary: how unlike the spikes are. */
export function growSpike(k, seed, map) {
  const plan = planSpike(k, new Rng(seed)), lods = [0, 1, 2].map((rung) => drawSpike(plan, map, rung));
  return { lods, height: plan.top, radius: plan.radius, foot: k.thick, top: [plan.axis(1).x, plan.axis(1).z], hub: plan.axis(0.5), snow: false, count: plan.count, simple: () => lods[0] };
}

/** Everything on one spike, in metres. (Every cup draws the same numbers whatever becomes of it: the season moves nothing else.) */
export function planSpike(k, rng) {
  const vary = k.vary ?? 0.3, own = (a) => 1 + rng.vary(0, a * vary), stage = clamp(k.stage + rng.vary(0, 0.5 * vary)), long = k.flower.long, grown = lerp(k.tight, 1, smooth(0.05, OPEN + 0.1, stage)), // (some spikes are in bud while others are half over)
    pitch = long * 0.94, each = k.count / Math.max(1, k.height / pitch);
  const tall = k.height * Math.max(0.42, own(1.5)), many = Math.max(3, Math.round(tall / pitch)), side = rng.range(0, TAU), bow = rng.range(0.01, 0.05) * (k.stalk + tall), apart = rng.next() < k.lone, gap = rng.range(1.1, 2.6) * (rng.next() < 0.25 ? 1.9 : 1), first = rng.range(0, TAU), late = rng.next();
  const H = k.stalk + (apart ? gap * pitch : 0) + tall * grown, axis = (t) => { const b = bow * t * t; return new Vector3(Math.cos(side) * b, H * t, Math.sin(side) * b); };
  const units = [], bracts = [], count = { bud: 0, flower: 0, faded: 0, fruit: 0 }, Y = new Vector3(), out = new Vector3(), whorls = [];
  for (let w = 0; w < many; w++) {
    const lowest = apart && w === 0, e = many > 1 ? w / (many - 1) : 1, up = lowest ? k.stalk : k.stalk + (apart ? gap * pitch : 0) + tall * grown * (apart ? (w - 1) / Math.max(1, many - 1.4) : w / (many - 0.6)) * lerp(1.04, 0.96, e);
    const t = Math.min(1, up / H), full = lowest ? rng.range(0.35, 0.8) : lerp(1, 0.45, smooth(0.72, 1, e)) * lerp(0.85, 1, smooth(0, 0.25, e)), cups = Math.max(2, Math.round(each * full * rng.range(0.85, 1.15))), turn = first + w * (Math.PI / 2) + rng.vary(0, 0.2), z0 = lowest ? 0.95 : lerp(1.04, 0.8, smooth(0.6, 1, e));
    const c = axis(t); Y.copy(axis(Math.min(1, t + 0.02))).sub(axis(Math.min(1, t + 0.02) - 0.02)).normalize(); const y = Y.clone(); whorls.push({ t, at: c, size: z0, cups });
    for (let i = 0; i < cups; i++) {
      // two bunches opposite each other, a quarter turn on from ring to ring; in each the oldest cup in the middle, the younger, greener ones to its sides
      const bunch = i % 2, j = Math.floor(i / 2), half = Math.ceil(cups / 2), off = (j % 2 ? 1 : -1) * Math.ceil(j / 2), wide = Math.min(55, 180 / half), rnd = rng.next(), rnd2 = rng.next(), rnd3 = rng.next(), early = rng.vary(0, 0.06), az = turn + bunch * Math.PI + (off + rng.vary(0, 0.22)) * wide * RAD;
      const young = clamp(Math.abs(off) / Math.max(1, half / 2)), lean = (lerp(lerp(46, 33, smooth(0, 0.45, e)), 14, smooth(0.65, 1, e)) * lerp(0.86, 1.2, young) + rng.vary(0, 7)) * RAD, size = z0 * lerp(1.12, 0.88, young) * rng.range(0.93, 1.07);
      out.set(Math.cos(az), 0, Math.sin(az)).addScaledVector(y, -out.dot(y)).normalize(); const dir = y.clone().multiplyScalar(Math.cos(lean)).addScaledVector(out, Math.sin(lean)), face = out.clone().multiplyScalar(Math.cos(lean)).addScaledVector(y, -Math.sin(lean));
      const s = clamp(0.62 * rnd + 0.24 * young + 0.14 * Math.abs(e - 0.35) / 0.65), age = stage * (1 + k.spread) - s * k.spread + early, over = OPEN + k.lasts;
      const part = age < OPEN ? 'bud' : age < over ? 'flower' : 'faded', at = c.clone().addScaledVector(out, k.thick * 0.7).addScaledVector(y, rng.vary(0, 0.05) * pitch + 0.05 * pitch * young); count[part]++;
      units.push({ part, at, dir, face, lean, young, rnd, rnd2, rnd3, age, since: age - over, size: size * (part === 'bud' ? lerp(0.62, 1, smooth(0, OPEN, age)) : 1), e, whorl: w });
    }
    for (const b of [0, 1]) { const az = turn + b * Math.PI + rng.vary(0, 0.3), lean = rng.range(42, 70) * RAD, rnd = rng.next(), size = z0 * rng.range(0.7, 1.1); out.set(Math.cos(az), 0, Math.sin(az)); bracts.push({ at: c.clone().addScaledVector(out, k.thick * 0.6).addScaledVector(y, -0.1 * pitch), dir: y.clone().multiplyScalar(Math.cos(lean)).addScaledVector(out, Math.sin(lean)), face: out.clone().multiplyScalar(Math.cos(lean)).addScaledVector(y, -Math.sin(lean)), rnd, size }); }
  }
  const z = long / 0.0062; return { k, units, bracts, whorls, count, axis, H, top: H + long * 0.95, z, long, pitch, apart, late, radius: long * lerp(0.9, 1.35, clamp(count.flower / Math.max(1, units.length) * 4)) };
}

// ---- the shapes --------------------------------------------------------------------------------------------------

const _p = new Vector3(), _n = new Vector3();
/**
 * A cup: two cards that cross along its axis, so that it is as thick from every side. The one across looks outward, and its upper half leans in to the stalk by `end`: of an upright cup that is all one sees
 * from above, its round end; one that leans out shows its flank.
 * The other stands square to it. Its roundness is in the picture's relief, which holds from both sides of a card. A lesser one between the others is the first card alone, its sides turned back a little, so
 * that no one sees it on its edge. `light`: at its foot, its belly, its tip.
 */
function cup(S, q, at, dir, face, z, light, { flip, twist, single, end }) {
  const [w, h] = q.mm, [mx, my] = q.mid, m = z / 1000, y0 = -q.foot * m, belly = y0 + my * h * m, half = q.wide * 0.5 * m;
  for (const across of single ? [true] : [true, false]) {
    const out = face.clone().applyAxisAngle(dir, twist + (across ? 0 : Math.PI / 2)), c = { at, dir, face: out, side: new Vector3().crossVectors(dir, out).multiplyScalar(flip === across ? -1 : 1), uv: q.uv }, x0 = -mx * w * m, back = across ? (single ? -0.3 : 0.15) * half : 0;
    const foot = corner(S, c, 0, y0, 0, mx, 0, 0, 0.45, light[0]), left = corner(S, c, x0, belly, back, 0, my, 0, 0.45, light[1]), right = corner(S, c, x0 + w * m, belly, back, 1, my, 0, 0.45, light[1]), tip = corner(S, c, 0, y0 + h * m, across ? -end * half : 0, mx, 1, 0, 0.75, light[2]);
    if (across) { facet(S, foot, right, left); facet(S, left, right, tip); } else { facet(S, foot, right, tip); facet(S, foot, tip, left); }
  }
}

const pickOf = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

function drawSpike(plan, map, rung) {
  const S = new Shape(map), { k, units, bracts, axis, z } = plan, P = map.pieces, name = map.colours[k.colour] ?? map.colours[0], own = map.cups[name];
  rod(S, plan, P.stalk.all[0], rung);
  if (rung) { coat(S, plan, map, rung, name, own); return S.done(); }
  for (const b of bracts) if (b.rnd < 0.86) { const q = pickOf(P.bract.all, b.rnd); piece(S, q, b.at, b.dir, b.face, z * b.size * (q.long < 3 ? 1.3 : 0.85), { bend: [0, 0.7, 0.4, 0], aside: 0.45, dark: [0.45, 0.8, 0.95, 0.8], plain: true, flip: b.rnd > 0.5 }); }
  for (const u of units) {
    const pale = own === 'pale'; let q;
    if (u.part === 'bud') q = u.age > OPEN - 0.13 && P.tip[own] ? pickOf(P.tip[own], u.rnd2) : pickOf(u.rnd3 < 0.35 + 0.5 * u.young - (own === 'deep' ? 0.6 : 0) ? P.cup.green : P.cup[own], u.rnd2);
    else if (u.part === 'flower') q = pickOf(P.tip[own] ?? P.cup[own], u.rnd2);
    else if (u.since > 0.62 + 0.25 * u.rnd3) q = pickOf(u.rnd < 0.55 ? P.dry.all : P.dry.open, u.rnd2);
    else if (u.since < 0.3 && u.rnd3 < 0.72) q = pickOf(pale ? P.dry.all : P.past.all, u.rnd2);
    else q = pickOf(u.rnd3 < 0.3 + 0.35 * u.young && own !== 'deep' ? P.cup.green : P.cup[own], u.rnd2);
    cup(S, q, u.at, u.dir, u.face, z * u.size, [0.55, 0.94, 1], { flip: u.rnd > 0.5, twist: (u.rnd3 - 0.5) * 0.9, end: lerp(2.3, 0.3, smooth(0.25, 0.66, u.lean)), single: u.young > 0.45 || u.size < 0.86 });
    if (u.part !== 'flower') continue;
    // the open flower: its tube from the side, and its lips as a funnel round the throat
    const open = smooth(OPEN - 0.02, OPEN + 0.05, u.age), old = u.age > OPEN + k.lasts * 0.72, mouth = u.at.clone().addScaledVector(u.dir, q.long * 0.86 * z * u.size / 1000), way = u.dir.clone().addScaledVector(u.face, 0.12 + 0.3 * (u.rnd3 - 0.4)).normalize(), up = u.face.clone().addScaledVector(way, -u.face.dot(way)).normalize(), side = new Vector3().crossVectors(up, way);
    const lips = pickOf(P.lips[name], u.rnd2), f = P.face[name], front = f.length > 1 && !old ? f[0] : pickOf(f, 0.99), s = z * (0.86 + 0.2 * u.rnd2) * lerp(0.6, 1, open);
    piece(S, lips, mouth, way, side, s * 0.66, { bend: [0, 0, 0, 0], aside: 0.5, dark: [0.7, 0.9, 1, 1], plain: true });
    piece(S, front, mouth.clone().addScaledVector(way, 3.5 * s / 1000), up.clone().negate(), way, s * lerp(0.7, 0.92, u.rnd3), { bend: [1.5, -1.5, 1.7], aside: 0.25, dark: [1, 0.8, 1], centre: front.mid[1] * front.mm[1] - front.foot, flip: u.rnd > 0.5, lips: true });
  }
  return S.done();
}

/** The stalk: four flat sides close by, each with the picture's felted edges; three from some metres on. */
function rod(S, { k, axis, H }, q, rung) {
  const sides = rung ? 3 : 4, T = rung === 2 ? [0, 0.97] : [0, k.stalk / H, 0.985], low = axis(0); low.y = -0.012; const at = [low, ...T.slice(1).map(axis)], [u0, v0, u1, v1] = q.uv, x = new Vector3(1, 0, 0), y = new Vector3(0, 0, 1);
  for (let j = 0; j < sides; j++) {
    const a = ((j - 0.5) / sides) * TAU, b = ((j + 0.5) / sides) * TAU, n = x.clone().multiplyScalar(Math.cos((a + b) / 2)).addScaledVector(y, Math.sin((a + b) / 2)); let before = null;
    for (const [i, c] of at.entries()) {
      const r = k.thick * lerp(1.18, 0.72, i / (at.length - 1)) * (sides === 4 ? 1.2 : 1.12), v = (i % 2 ? v1 : v0), row = [a, b].map((g, e) => { _p.copy(c).addScaledVector(x, Math.cos(g) * r).addScaledVector(y, Math.sin(g) * r); S.pos.push(_p.x, _p.y, _p.z); _n.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)).multiplyScalar(0.8).add(n).normalize(); S.nrm.push(_n.x, _n.y, _n.z); S.uv.push(e ? u1 : u0, v); S.shade.push(T[i] > k.stalk / H + 0.01 ? 0.6 : 0.95); return S.n++; });
      if (before) { facet(S, before[0], row[0], before[1]); facet(S, before[1], row[0], row[1]); } before = row;
    }
  }
}

/** The farther levels: a body as thick as the spike, in a coat of its cups; before it its open flowers, and from far off a coat that has some in it. */
function coat(S, plan, map, rung, name, own) {
  const { units, whorls, axis, z, long, apart, count } = plan, P = map.pieces, many = units.length, dry = units.filter((u) => u.since > 0.7).length > many * 0.5, share = count.flower / many, full = (units.reduce((n, u) => n + u.size, 0) / many) ** 1.35, far = rung === 2; // (full: how large its cups are by now)
  const cups = P.crowd[dry ? 'dry' : own === 'violet' && count.bud > many * 0.6 ? 'green' : own][0], light = (dry ? 0.92 : 0.8) * (far ? 1.08 : 1), bloom = P.bloom[name][0], coatOf = far && share * 7 > plan.late ? bloom : cups;
  const lump = (from, to, thick, rows, sides, q, shade) => {
    const [u0, v0, u1, v1] = q.uv, c0 = axis(from), dir = axis(to).sub(c0), tall = dir.length() + long * 0.8; dir.normalize(); c0.addScaledVector(dir, -long * 0.1); const x = new Vector3(1, 0, 0).addScaledVector(dir, -dir.x).normalize(), y = new Vector3().crossVectors(dir, x); let before = null;
    for (const [r, [t, w]] of rows.entries()) {
      const a = rows[Math.max(0, r - 1)], b = rows[Math.min(rows.length - 1, r + 1)], slope = ((a[1] - b[1]) * thick) / Math.max(1e-6, (b[0] - a[0]) * tall), ring = [];
      for (let j = 0; j <= sides; j++) { const g = (j / sides) * TAU + 0.5, cs = Math.cos(g), sn = Math.sin(g), run = j <= Math.ceil(sides / 2) ? j / Math.ceil(sides / 2) : (sides - j) / (sides - Math.ceil(sides / 2)); _n.copy(x).multiplyScalar(cs).addScaledVector(y, sn); _p.copy(c0).addScaledVector(dir, tall * t).addScaledVector(_n, thick * w); _n.addScaledVector(dir, slope).normalize(); S.pos.push(_p.x, _p.y, _p.z); S.nrm.push(_n.x, _n.y, _n.z); S.uv.push(u0 + (u1 - u0) * (0.04 + 0.92 * run), v0 + (v1 - v0) * (0.02 + 0.96 * clamp(tall * t / 0.036 / z))); S.shade.push(shade); ring.push(S.n++); }
      if (before) for (let j = 0; j < sides; j++) { if (rows[r - 1][1]) facet(S, before[j], before[j + 1], ring[j]); if (w) facet(S, before[j + 1], ring[j + 1], ring[j]); } before = ring;
    }
  };
  const body = long * (far ? 0.95 * full + 1.45 * share : (dry ? 0.86 : 0.97) * full), low = apart ? 1 : 0; if (apart) lump(whorls[0].t, whorls[0].t, body * 0.85, far ? [[0, 0], [0.6, 1], [1, 0]] : [[0, 0.3], [0.6, 1], [1, 0]], 3, coatOf, light);
  lump(whorls[low].t, whorls.at(-1).t, body, far ? [[0, 0.62], [0.64, 1], [1, 0]] : [[0, 0.35], [0.14, 1], [0.72, 0.9], [1, 0.12]], far ? 3 : 5, coatOf, light);
  if (far) return;
  for (const u of units) if (u.part === 'flower') { const f = P.face[name][0], at = u.at.clone().addScaledVector(u.dir, long * 1.25), out = u.dir.clone().addScaledVector(u.face, 0.5).normalize(); piece(S, f, at, u.face.clone().addScaledVector(out, -u.face.dot(out)).normalize().negate(), out, z * 0.95, { aside: 0.2, plain: true, centre: f.mid[1] * f.mm[1] - f.foot }); }
}
