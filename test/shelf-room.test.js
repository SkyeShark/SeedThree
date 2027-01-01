// Brackets make room for one another (src/core/shelf-room.js): a bunch of them is tiles on a roof, each with air above and below it, one flesh only at their feet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { generate, SPECIES } from '../src/api/seedthree.js';
import { comeUp } from '../src/core/mushrooms.js';
import { generateBed } from '../src/core/mushroom-bed.js';
import { cornersOf, drawShelf, planShelf } from '../src/core/shelf-fungi.js';
import { Rng } from '../src/core/rng.js';

const KEYS = ['chickenOfTheWoods', 'oysterMushroom', 'turkeyTail'], FOOT = 1 / 6;
const spots = (key, seed, bed) => { const s = SPECIES[key]; return generateBed({ ...s.params, bed: { ...s.params.bed, ...bed } }, new Rng(`${s.name}:${seed}`)).terminalStems; };
const grown = (key, seed, { bed, ...foliage } = {}, stems = spots(key, seed, bed)) => comeUp(stems, { ...SPECIES[key].foliage, ...foliage }, SPECIES[key].bloomStalks);

/** Every bracket of a bunch as triangles of its own, millimetres (an oyster without its stalk, which runs back into the common foot); `out`: how far out on it a place lies, 0 at the wood, 1 at the margin. */
function apart({ up, b, map }, rung) {
  const body = { ...b, stalk: null }; return up.map(({ k, s }) => {
    const { S, m } = drawShelf(k, body, map, rung), f = s.p.clone().multiplyScalar(1000), P = Float64Array.from(S.pos, (v, i) => v * 1000 + f.getComponent(i % 3)), d = new Vector3(), inset = Math.max(m.b.inset * m.long, m.b.sunk * Math.min(1, k.size));
    return mesh(P, S.idx, (p) => { d.copy(p).sub(f); return (Math.hypot(d.dot(m.out) + inset, d.dot(m.side) / m.wide) - inset) / m.long; });
  });
}
/** triangles with their boxes, from the left to the right */
function mesh(P, I, out) {
  const T = []; for (let i = 0; i < I.length; i += 3) { const c = [3 * I[i], 3 * I[i + 1], 3 * I[i + 2]], box = [0, 1, 2].flatMap((e) => { const v = c.map((a) => P[a + e]); return [Math.min(...v), Math.max(...v)]; }); T.push({ c, box }); } T.sort((a, b) => a.box[0] - b.box[0]);
  return { P, T, out, box: [0, 1, 2].flatMap((e) => [Math.min(...T.map((t) => t.box[2 * e])), Math.max(...T.map((t) => t.box[2 * e + 1]))]) };
}
const clear = (a, b) => a[0] > b[1] || b[0] > a[1] || a[2] > b[3] || b[2] > a[3] || a[4] > b[5] || b[4] > a[5];
/** where the edges of one triangle go through another */
function pierce(P, c, Q, [a, b, d], into) {
  const ax = Q[a], ay = Q[a + 1], az = Q[a + 2], ux = Q[b] - ax, uy = Q[b + 1] - ay, uz = Q[b + 2] - az, vx = Q[d] - ax, vy = Q[d + 1] - ay, vz = Q[d + 2] - az;
  for (let e = 0; e < 3; e++) {
    const i = c[e], j = c[(e + 1) % 3], dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2], hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz; if (Math.abs(det) < 1e-9) continue;
    const sx = P[i] - ax, sy = P[i + 1] - ay, sz = P[i + 2] - az, u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue;
    const t = (vx * qx + vy * qy + vz * qz) / det; if (t >= 0 && t <= 1) into.push(new Vector3(P[i] + dx * t, P[i + 1] + dy * t, P[i + 2] + dz * t));
  }
}
/** How long the lines are along which those of a bunch cut each other beyond both their feet: [mm, which two] for each two that do. */
function cuts(all, foot = FOOT) {
  const found = []; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const A = all[i], B = all[j]; if (clear(A.box, B.box)) continue; const a = A.T.filter((t) => !clear(t.box, B.box)), b = B.T.filter((t) => !clear(t.box, A.box)); let long = 0;
    for (const s of a) for (const t of b) { if (t.box[0] > s.box[1]) break; if (clear(s.box, t.box)) continue; const ends = []; pierce(A.P, s.c, B.P, t.c, ends); pierce(B.P, t.c, A.P, s.c, ends); if (ends.length < 2) continue; const p = ends[0], q = ends.reduce((x, y) => (y.distanceTo(p) > x.distanceTo(p) ? y : x)), mid = p.clone().add(q).multiplyScalar(0.5); if (A.out(mid) >= foot && B.out(mid) >= foot) long += p.distanceTo(q); }
    if (long > 1) found.push([long, `${i} and ${j}`]);
  }
  return found;
}
const told = (list) => `${list.length} pairs cut each other: ${list.slice(0, 4).map(([mm, who]) => `${who} along ${mm.toFixed(0)} mm`).join(', ')}`;

test('drawn from a knob to a shelf, chicken of the woods is tiers at every growth and on every rung: no cap cuts another', () => {
  for (const [rung, steps] of [[0, 10], [1, 6], [2, 6]]) for (let i = 0; i <= steps; i++) { const growth = 0.04 + (0.81 * i) / steps, found = cuts(apart(grown('chickenOfTheWoods', 3, { growth, mixedAges: 0.25 }), rung)); assert.equal(found.length, 0, `growth ${growth.toFixed(2)}, rung ${rung}: ${told(found)}`); }
});

test('no bracket cuts another away from the foot they share: every species, on each wood, young and old', () => {
  for (const key of KEYS) for (const on of ['trunk', 'log', 'stump']) for (const seed of key === 'turkeyTail' ? [1] : [1, 2, 3]) for (const growth of [0.35, 0.7, 1]) { const all = apart(grown(key, seed, { growth, bed: { on } }), 0), found = cuts(all), sum = found.reduce((s, [mm]) => s + mm, 0); assert.ok(found.length <= 1 && sum < 20, `${key} ${seed} on a ${on}, growth ${growth}: ${told(found)}`); } // (two margins that just touch now and then)
});

test('nor do the guests on a living trunk', () => {
  for (const guest of [1, 3]) for (const seed of [1, 2]) {
    let found = null; generate({ species: 'whiteOak', seed, controls: { guest, guestAmount: 40, guestGrowth: 0.85 } }).group.levels[0].object.traverse((o) => { if (/_guests$/.test(o.name)) found = o.userData.pieces; }); assert.ok(found.length > 30);
    const all = found.map(({ geometry: g, matrix }) => { const f = new Vector3().setFromMatrixPosition(matrix).multiplyScalar(1000), P = Float64Array.from(g.attributes.position.array, (v, i) => v * 1000 + f.getComponent(i % 3)); let far = 0; for (let i = 0; i < P.length; i += 3) far = Math.max(far, Math.hypot(P[i] - f.x, P[i + 1] - f.y, P[i + 2] - f.z)); return mesh(P, g.index.array, (p) => p.distanceTo(f) / far); }), cut = cuts(all, 0.25); // (a piece tells no more than where its foot is)
    assert.ok(cut.length <= 1, `guest ${guest}, oak ${seed}: ${told(cut)}`);
  }
});

test('while the dial is drawn a bracket keeps its foot and its size, and makes way without a jump, however mixed their ages', () => {
  for (const [key, seed, mixedAges] of [['chickenOfTheWoods', 3, 1], ['oysterMushroom', 1, 0.45]]) {
    let before = null; for (let growth = 0.1; growth < 1.001; growth += 0.03) {
      const { up, b } = grown(key, seed, { growth, mixedAges }), now = new Map(up.map(({ k, s }) => { const m = planShelf(k, b, Infinity, k.ways?.[0]), P = []; for (const o of [0.2, 0.6, 1]) for (let e = -1; e <= 1; e += 0.25) for (const deep of [0, 1]) P.push(m.point(o, e, deep).addScaledVector(s.p, 1000)); return [s.key, { p: s.p.clone(), size: k.size, P }]; }));
      for (const [id, { p, size, P }] of now) { const was = before?.get(id); if (!was) continue; assert.ok(p.distanceTo(was.p) < 1e-9 && size === was.size, `${key} ${id} has moved at growth ${growth.toFixed(2)}`); const far = P.reduce((d, q, i) => Math.max(d, q.distanceTo(was.P[i])), 0); assert.ok(far < 24, `${key} ${id} jumps ${far.toFixed(0)} mm at growth ${growth.toFixed(2)}`); }
      if (before) for (const id of before.keys()) assert.ok(now.has(id)); before = now;
    }
  }
});

test('as many as have come up, and as large as they would be alone; who has nobody in its way is as it grew, to the last bit', () => {
  for (const key of KEYS) for (const seed of [1, 2]) {
    const { up, b, map } = grown(key, seed, { growth: 0.9 }), alone = new Map(spots(key, seed).flatMap((stem) => grown(key, seed, { growth: 0.9 }, [stem]).up).map((q) => [q.s.key, q])); let same = 0; assert.equal(up.length, alone.size);
    for (const { k, s } of up) {
      const one = alone.get(s.key), off = 1000 * s.p.distanceTo(one.s.p), reach = planShelf({ ...k, age: 1 }, b).long; assert.ok(!one.k.turn && !one.k.ways); assert.equal(k.size, one.k.size, `${key} ${s.key}`); assert.ok(off < 0.8 * reach, `${key} ${s.key}, ${reach.toFixed(0)} mm large, stands ${off.toFixed(0)} mm from where it came up`);
      if (k.turn || k.ways) continue; same++; assert.equal(off, 0); for (const rung of [0, 1, 2]) assert.deepEqual(drawShelf(k, b, map, rung).S.pos, drawShelf(one.k, b, map, rung).S.pos);
    }
    if (key === 'turkeyTail') assert.ok(same > 10, `${same} of ${up.length} are as they grew`);
  }
});

test('while the growth is drawn everybody keeps its place, looked for once: the brackets are the very same as if they were looked for anew', () => {
  const shape = (o) => { const out = []; for (const { object } of generate(o).group.levels) object.traverse((m) => { if (m.isMesh && m.userData.pieces) out.push(Array.from(m.geometry.attributes.position.array)); }); return out; }, forget = () => { for (let seed = 91; seed < 99; seed++) generate({ species: 'turkeyTail', seed }); };
  for (const [species, controls] of [['chickenOfTheWoods', {}], ['oysterMushroom', { mixedAges: 1, amount: 14 }], ['turkeyTail', { growsFrom: 1 }]]) {
    const at = (growth) => ({ species, seed: 5, controls: { ...controls, growth } }); for (const g of [0.3, 0.42, 0.9, 0.6]) generate(at(g)); const drawn = shape(at(0.55)), other = shape({ ...at(0.55), controls: { ...at(0.55).controls, headSize: 1.2 } }); forget(); assert.deepEqual(drawn, shape(at(0.55)), species); assert.notDeepEqual(other, drawn);
  }
});

test('however it makes way, the middle of a shell stays one point, and every corner of a bracket knows where its light comes from', () => {
  const n = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), at = (A, i, v) => v.set(A[3 * i], A[3 * i + 1], A[3 * i + 2]);
  for (const key of KEYS) for (const on of ['trunk', 'log', 'stump']) for (const seed of [1, 4, 5]) for (const rung of [0, 1, 2]) {
    const { up, b: body, map } = grown(key, seed, { bed: { on }, growth: 0.8 }); let behind = 0, all = 0; for (const { k } of up) {
      const { S } = drawShelf(k, { ...body, stalk: null }, map, rung); for (let i = 0; i < S.n; i++) { const l = at(S.nrm, i, n).length(); assert.ok(l > 0.99 && l < 1.01, `${key} on a ${on}, ${seed}, rung ${rung}: a corner without light`); }
      for (let i = 0; i < S.idx.length; i += 3) { at(S.pos, S.idx[i], a); n.subVectors(at(S.pos, S.idx[i + 1], b), a).cross(at(S.pos, S.idx[i + 2], c).sub(a)); if (n.length() < 2e-5) continue; all++; if ([0, 1, 2].some((e) => at(S.nrm, S.idx[i + e], b).dot(n) < 0)) behind++; }
    }
    assert.ok(behind <= 0.03 * all, `${key} on a ${on}, ${seed}, rung ${rung}: ${behind} of ${all} triangles lit from behind`);
  }
});

test('the stalk of a shell stays in its flesh, however thin that has become where it makes way: nothing of it comes out of the back', () => {
  const key = 'oysterMushroom', p = new Vector3(), T = [0, 1, 2].map(() => new Vector3()), a = new Vector3(), b = new Vector3(), d = new Vector3(); let looked = 0, through = 0;
  for (const on of ['trunk', 'log', 'stump']) for (const seed of [3, 6]) for (const growth of [0.72, 1]) for (const rung of [0, 1]) {
    const { up, b: body, map } = grown(key, seed, { bed: { on }, growth }); for (const { k } of up) {
      const { S, m } = drawShelf(k, body, map, rung), plain = drawShelf(k, { ...body, stalk: null }, map, rung).S, c = cornersOf(k, body, rung), back = (c.T.length + c.lips.length) * (c.n + 1 + (c.shell ? 1 : 0)), stalk = S.n - plain.n; assert.ok(stalk > 10); let most = -9;
      const at = (i, v) => v.set(S.pos[3 * i], S.pos[3 * i + 1], S.pos[3 * i + 2]).multiplyScalar(1000), flat = (v) => v.addScaledVector(m.up, -v.dot(m.up)), faces = []; for (let i = 0; i < S.idx.length; i += 3) if (S.idx[i] < back && S.idx[i + 1] < back && S.idx[i + 2] < back) faces.push([S.idx[i], S.idx[i + 1], S.idx[i + 2]]);
      for (let i = back; i < back + stalk; i++) { at(i, p); const h = p.dot(m.up); flat(p); for (const f of faces) { const H = f.map((q, e) => at(q, T[e]).dot(m.up)); T.forEach(flat); a.subVectors(T[1], T[0]); b.subVectors(T[2], T[0]); d.subVectors(p, T[0]); const N = a.clone().cross(b).dot(m.up); if (Math.abs(N) < 1e-6) continue; const u = d.clone().cross(b).dot(m.up) / N, v = a.clone().cross(d).dot(m.up) / N; if (u < 0 || v < 0 || u + v > 1) continue; most = Math.max(most, h - (H[0] * (1 - u - v) + H[1] * u + H[2] * v)); } }
      looked++; if (most > 3) through++; }
  }
  assert.ok(looked > 200, `${looked}`); assert.equal(through, 0, `${through} of ${looked} shells with their stalk more than 3 mm above their back`);
});
