// Balls of hanging spines on wood (lion's mane, Hericium erinaceus).
//
// A knob comes out of a wound in the bark and swells to a ball; two or three cushions run together in it, one below the other. All over it stand spines, points at first, then as long as a finger, and
// they know only one direction: down. On the upper side they lie along the flesh, from the shoulder on they hang free, like thatch, and the lower edge is nothing but tips. With age the ball yellows, its
// upper side first, and every spine from its tip.
//
// So there is a core of a few round bodies grown into one, which wears a photograph of a whole one of its age as seen from the front, and over it combs: each two spines side by side, cut from
// a photograph, with their tips cut into its lower edge. A comb ages for itself, and the ball does not change its colour at once.
//
// Worked out in millimetres from the place on the bark where it stands (mushroom-bed.js).

import { Vector3 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { Rng } from './rng.js';
import { curved, lerp, clamp, smooth, corner } from './mushrooms.js';

const TAU = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5)), UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0);

export const MANE = {
  // As it grows: [age, half its width (mm), half its height, how far it stands out from the bark, how long its spines are (mm)]
  growth: [[0, 6, 6, 9, 0.6], [0.2, 20, 19, 30, 2], [0.4, 38, 36, 55, 6], [0.6, 54, 49, 76, 15], [0.8, 65, 56, 88, 27], [1, 70, 58, 92, 38]],
  cushions: 0.6,          // how readily it is made of several (0: one ball .. 1: three or four)
  uneven: 0.06,           // how far it is from round
  combs: 1300,            // how many combs of spines hang on one of 12 cm
  comb: 3.7,              // how wide one is (mm)
};

/** One body, worked out: a point of its core by the way from its middle (x across, y up, z out of the wood). */
export function planMane(k, body) {
  const of = body.dials ?? {}, b = { ...MANE, ...body }, r = new Rng(`mushroom:${k.seed}`), own = Array.from({ length: 40 }, () => r.next()), z = k.size, age = clamp(k.age), [half, tall, far, spine] = curved(b.growth, age), A = half * z * lerp(0.88, 1.12, own[0]), B = tall * z * lerp(0.88, 1.12, own[1]), D = far * z * lerp(0.9, 1.1, own[2]) * 0.56;
  const n = k.n ?? new Vector3(1, 0, 0), flat = new Vector3(n.x, 0, n.z), out = flat.length() > 0.25 ? n.clone().setY(n.y * 0.7).normalize() : n.clone(), side = Math.abs(out.y) < 0.95 ? new Vector3().crossVectors(UP, out).normalize() : new Vector3(Math.cos(own[3] * TAU), 0, Math.sin(own[3] * TAU)), up = new Vector3().crossVectors(out, side), lean = lerp(-0.22, 0.22, own[4]); side.applyAxisAngle(out, lean); up.applyAxisAngle(out, lean);
  const mid = out.clone().multiplyScalar(D * 0.72).addScaledVector(UP, -B * 0.25 * (1 - Math.abs(n.y)));
  // its cushions, in shares of its half axes: the first is the ball itself, the others sit below it and beside it
  const some = of.cushions ?? b.cushions, many = own[5] < some * 0.45 ? 3 : own[5] < some * 0.85 ? 2 : own[5] < some * 1.15 ? 1 : 0, later = smooth(0.15, 0.5, age), balls = [{ x: 0, y: 0, z: 0, r: 1 }];
  for (let i = 0; i < many; i++) { const a = -Math.PI / 2 + (i ? (i % 2 ? 1 : -1) * lerp(0.9, 1.9, own[6 + i]) : lerp(-0.5, 0.5, own[6])), s = lerp(0.52, 0.8, own[10 + i]), l = lerp(0.55, 0.85, own[14 + i]) * later; balls.push({ x: Math.cos(a) * l, y: Math.sin(a) * l, z: lerp(-0.15, 0.3, own[18 + i]), r: s }); }
  const sine = (d) => 0.5 * Math.sin(2.1 * d.x * 2 + own[22] * TAU) * Math.cos(1.7 * d.y * 2 + own[23] * TAU) + 0.4 * Math.sin(3.7 * d.z + 4.1 * d.y + own[24] * TAU) + 0.35 * Math.sin(5.3 * d.x - 4.7 * d.y + own[25] * TAU);
  const reach = (d) => { let sum = 0; for (const q of balls) { const e = d.x * q.x + d.y * q.y + d.z * q.z, w = q.r * q.r - q.x * q.x - q.y * q.y - q.z * q.z + e * e; if (w > 0) sum += Math.exp((e + Math.sqrt(w)) / 0.045); } return 0.045 * Math.log(sum) * (1 + b.uneven * sine(d)); };
  /** a point of its flesh from the way there: out of the wood (0) and round (radians, 0 across, a quarter up) */
  const at = (f, g) => { const d = new Vector3(Math.sin(f) * Math.cos(g), Math.sin(f) * Math.sin(g), Math.cos(f)), s = reach(d); return mid.clone().addScaledVector(side, d.x * s * A).addScaledVector(up, d.y * s * B).addScaledVector(out, d.z * s * D); };
  const point = (f, g) => { const e = 0.03, p = at(f, g); if (f < 0.02) return { p, n: out.clone() }; const w = new Vector3().crossVectors(at(f + e, g).sub(at(f - e, g)), at(f, g + e).sub(at(f, g - e))); if (w.dot(p.clone().sub(mid)) < 0) w.negate(); return { p, n: w.normalize() }; };
  return { k, b, own, age, z, A, B, D, n, out, side, up, mid, at, point, spine: spine * z * (of.spineLength ?? 1), yellow: of.yellowing ?? 0, broad: A * 0.7, wide: A, high: B, depth: B, end: mid.clone() };
}
export const planX = (k, b) => { const { wide, high, end, depth, broad } = planMane(k, b); return { wide, high, end, depth, broad }; };

/** One body at one of its rungs. */
export function drawMane(k, body, map, rung) {
  const S = new Shape(map), m = planMane(k, body), { own, age } = m, Q = map.pieces, large = clamp(Math.sqrt(m.A / 55), 0.4, 1.3), back = 2.25, flip = own[30] < 0.5 ? -1 : 1, old = age + m.yellow;
  // its core, from the front pole round to the wood
  const worn = old + lerp(-0.05, 0.05, own[31]), kind = worn < 0.4 ? 'young' : worn < 0.74 ? 'white' : worn < 0.94 ? 'cream' : 'old', skin = (Q.ball[kind] ?? Object.values(Q.ball)[0])[0], rows = Math.max([5, 3, 2][rung], Math.round([11, 6, 3][rung] * large)), rings = [];
  for (let i = 0; i <= rows; i++) { const f = (i / rows) * back, many = i ? Math.max([9, 6, 5][rung], Math.round([26, 14, 8][rung] * large * Math.max(0.35, Math.sin(Math.min(f, 1.9))))) : 1; rings.push(Array.from({ length: many }, (_, j) => { const g = (j / many) * TAU, s = m.point(f, g), l = 0.488 * Math.min(1, f / 1.75) ** 0.92; return { p: s.p, n: s.n, uv: [skin, 0.5 + flip * l * Math.cos(g), 0.5 + l * Math.sin(g)], shade: lerp(0.95, 0.72, smooth(0.3, -0.9, s.n.y)) * lerp(1, 0.6, smooth(1.6, 2.2, f)) * lerp(1, 0.8, smooth(4, 18, m.spine)) }; })); }
  weave(S, rings);
  // the combs of its spines
  const tall = m.spine; if (tall < 1.3 && rung) return { S, m }; const rnd = new Rng(`spines:${k.seed}`), many = Math.round(m.b.combs * [1, 0.17, 0.035][rung] * clamp(((m.A * m.B) / 3000) ** 0.55, 0.25, 1.4) * smooth(0.8, 3.5, tall)), wide = m.b.comb * [1, 2.3, 5][rung] * clamp(tall / 9, 0.6, 1.1) * m.z ** 0.3, bristling = smooth(16, 3, tall);
  for (let i = 0; i < many; i++) {
    const [jz, ja, jl, jw, jq, ju, jt, jx, jy, js] = Array.from({ length: 10 }, () => rnd.next()), low = i % 10 < 3, f = low ? lerp(0.45, 2.1, Math.sqrt(jz)) : Math.acos(1 - ((i + jz) / many) * (1 - Math.cos(back))), g = low ? -Math.PI / 2 + lerp(-1.35, 1.35, ja) : i * GOLDEN + ja * 0.6, s = m.point(f, g), inWood = s.p.dot(m.n); if (inWood < (rung === 2 ? 6 : 1) || (s.n.y > 0.8 && js > 0.25 + 0.5 * bristling)) continue; // (some more below, where they hang away from one another; few on its crown)
    // down: along the flesh where it is in the way, then free
    const lying = smooth(0.12, 0.8, s.n.y), long = tall * lerp(0.72, 1.2, jl) * lerp(1, lerp(0.62, 0.2, m.age), lying) * lerp(0.85, 1.12, js) + 0.8, w = wide * lerp(0.75, 1.25, jw) * 0.5, loose = new Vector3(jx - 0.5, 0, jy - 0.5), d0 = DOWN.clone().addScaledVector(s.n, Math.max(0, 0.15 + s.n.y) + 0.9 * bristling).addScaledVector(loose, 0.2 + 0.9 * lying).normalize(), d1 = d0.clone().multiplyScalar(0.45).addScaledVector(DOWN, 0.85 * (1 - 0.75 * lying) * (1 - 0.5 * bristling)).addScaledVector(s.n, 0.06 + 0.3 * bristling).normalize(); // (short ones bristle)
    let x = new Vector3().crossVectors(d0, s.n); if (x.length() < 0.3) x = new Vector3(Math.cos(js * TAU), 0, Math.sin(js * TAU)); x.normalize(); const face = new Vector3().crossVectors(x, d0).normalize(); if (face.dot(s.n) < 0) face.negate(); if (Math.abs(face.dot(s.n)) < 0.2 && face.dot(m.out) < 0) face.negate();
    const q = pick(Q.comb, old + 0.12 * (jq - 0.5) + 0.12 * s.n.y, jt), span = Math.min(0.96, (2 * w) / q.mm[0]), u0 = ju * (1 - span), foot = s.p.clone().addScaledVector(s.n, -1.2), half = foot.clone().addScaledVector(d0, long * 0.5), under = lerp(0.62, 1, smooth(-0.95, 0.1, s.n.y));
    const put = (e, t, more = 0) => { const p = t <= 0.5 ? foot.clone().addScaledVector(d0, long * t) : half.clone().addScaledVector(d1, long * (t - 0.5)); p.addScaledVector(x, e * w * lerp(0.42, 1, smooth(0, 0.3, t)) * (1 - 0.18 * Math.max(0, t - 0.6))).addScaledVector(face, -0.1 * w * e * e + more); return corner(S, p, face.clone().multiplyScalar(1 - 0.8 * lying).addScaledVector(s.n, 0.9 * lying + 0.25 * bristling).addScaledVector(x, e * 0.75), q, u0 + span * (0.5 + 0.5 * e), 1 - clamp(t / 1.12, 0, 0.995), under * lerp(0.6, 1, smooth(0, 0.5, t))); };
    const teeth = 2, tips = [], gaps = []; for (let c = 0; c < teeth; c++) tips.push(put(((c + 0.5 + 0.28 * (rnd.next() - 0.5)) / teeth) * 2 - 1, lerp(0.82, 1.12, rnd.next()), 0.5)); for (let c = 1; c < teeth; c++) gaps.push(put((c / teeth) * 2 - 1 + 0.3 * (rnd.next() - 0.5), lerp(0.55, 0.78, rnd.next())));
    const a = put(-1, 0), b = put(1, 0); let l = a, o = b; if (!rung) { l = put(-1, 0.52); o = put(1, 0.52); S.tri(a, b, l); S.tri(b, o, l); } // (near by it bends)
    const edge = [l, ...gaps, o]; for (let c = 0; c < teeth; c++) S.tri(edge[c], tips[c], edge[c + 1]); for (let c = 1; c < teeth; c++) S.tri(l, edge[c], edge[c + 1]);
  }
  return { S, m };
}

/** the comb of an age: white, then cream with tips turning orange, then yellow all over */
const pick = (set, t, j) => { const kind = set[t < 0.75 ? 'white' : t < 0.96 ? 'cream' : 'old'] ?? Object.values(set)[0]; return kind[Math.floor(j * kind.length)]; };

/** A closed skin over rings with unlike numbers of points, the first of them a pole: { p, n: roughly the way out, uv: [piece, u, v], shade }. */
function weave(S, rings) {
  const sum = rings.map((r) => r.map(() => new Vector3())), tris = [], a = new Vector3(), b = new Vector3(), n = new Vector3();
  for (let i = 1; i < rings.length; i++) { const A = rings[i - 1].length, B = rings[i].length; let x = 0, y = 0; while ((A > 1 && x < A) || y < B) { if (y >= B || (A > 1 && x < A && (x + 1) / A <= (y + 1) / B + 1e-9)) { tris.push([i - 1, x % A, i - 1, (x + 1) % A, i, y % B]); x++; } else { tris.push([i - 1, x % A, i, (y + 1) % B, i, y % B]); y++; } } }
  for (const [i, j, k, l, m, o] of tris) { const p = rings[i][j], q = rings[k][l], s = rings[m][o]; n.crossVectors(a.subVectors(q.p, p.p), b.subVectors(s.p, p.p)); if (n.dot(p.n) + n.dot(q.n) + n.dot(s.n) < 0) n.negate(); sum[i][j].add(n); sum[k][l].add(n); sum[m][o].add(n); }
  const ids = rings.map((r, i) => r.map((q, j) => corner(S, q.p, sum[i][j].lengthSq() > 1e-12 ? sum[i][j] : q.n, ...q.uv, q.shade))); for (const [i, j, k, l, m, o] of tris) S.tri(ids[i][j], ids[k][l], ids[m][o]);
}
