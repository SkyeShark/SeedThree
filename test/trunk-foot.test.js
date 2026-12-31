// A trunk spreads into its roots at the ground (weber-penn.js footOf, branch-mesh.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { buildBranchGeometry, estimateBranchTriangles, footWidth } from '../src/core/branch-mesh.js';
import { SPECIES } from '../src/species/index.js';

const stemsOf = (key, seed) => generateSkeleton(SPECIES[key].params, new Rng(`${SPECIES[key].name}:${seed}`)).stems;
const width = (geo, y0, y1) => { const p = geo.attributes.position; let r = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) >= y0 && p.getY(i) <= y1) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); return r; };

test('every tree that widens to its foot has one, and it is widest at the ground', () => {
  for (const [key, s] of Object.entries(SPECIES)) {
    if (!(s.params?.flare > 0) || s.params.foot === false) continue;
    const trunk = stemsOf(key, 2)[0];
    assert.ok(trunk.foot, `${key} has a foot`);
    const { foot } = trunk; assert.ok(foot.height >= 0.1 && foot.height <= 2 && foot.roots.length >= 3, key);
    let least = Infinity, most = 0; for (let a = 0; a < 6.28; a += 0.1) { const w = footWidth(foot, 0, a); least = Math.min(least, w); most = Math.max(most, w); assert.ok(footWidth(foot, foot.height * 1.3, a) < 1.001, `${key}: the trunk above it is its own`); assert.ok(w >= footWidth(foot, foot.height * 0.3, a) - 1e-9, `${key} falls upward`); }
    assert.ok(least >= 1 && most > least + 0.05 && most < 4, `${key}: between ${least.toFixed(2)} and ${most.toFixed(2)} of the trunk`);
  }
});

test('what the levels count is what they draw', () => {
  for (const key of ['whiteOak', 'northernRedOak', 'floweringDogwood', 'apple', 'pine']) for (const seed of [1, 4]) {
    const stems = stemsOf(key, seed);
    for (const foot of [0, 1, 2, undefined]) for (const radialScale of [1, 0.6]) for (const ringStride of [1, 2, 3]) {
      const opts = { foot, radialScale, ringStride, joints: { least: 0.045, rings: 4 } }, geo = buildBranchGeometry(stems, opts);
      assert.equal(geo.index.count / 3, estimateBranchTriangles(stems, opts), `${key} ${seed} foot ${foot} ${radialScale} ${ringStride}`);
      assert.ok([...geo.attributes.normal.array.subarray(0, 900)].every(Number.isFinite));
    }
  }
});

test('the foot is whole: no gap where its finer rings meet the trunk, no side turned inward', () => {
  const stems = stemsOf('whiteOak', 3).slice(0, 1), geo = buildBranchGeometry(stems, { foot: 0 }), p = geo.attributes.position, n = geo.attributes.normal, I = geo.index.array, edges = new Map();
  const at = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((x) => (+x.toFixed(4) + 0).toFixed(4)).join(); // (+ 0: the two zeros are one place)
  for (let t = 0; t < I.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const k = [at(I[t + a]), at(I[t + b])].sort().join('|'); edges.set(k, (edges.get(k) ?? 0) + 1); }
  const h = stems[0].foot.height; let open = 0; for (const [k, c] of edges) { const [y0, y1] = k.split('|').map((v) => +v.split(',')[1]); if (c === 1 && Math.min(y0, y1) > 0.01 && Math.max(y0, y1) < h * 2.5) open++; }
  assert.equal(open, 0);
  let wrong = 0; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]], u = [0, 1, 2].map((k) => p.array[b * 3 + k] - p.array[a * 3 + k]), v = [0, 1, 2].map((k) => p.array[c * 3 + k] - p.array[a * 3 + k]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (f[0] * n.getX(a) + f[1] * n.getY(a) + f[2] * n.getZ(a) < 0 && p.getY(a) < h * 2) wrong++; }
  assert.equal(wrong, 0);
  assert.ok(width(geo, 0, 0.02) > 1.35 * width(geo, h * 1.05, h * 2.2));
});

test('a patch of stems: apart, the tallest in the middle, each with its own foot', () => {
  const patch = { spread: 1.2, small: 0.5, lean: 6 }, grow = (more, seed = 'patch') => generateSkeleton({ ...SPECIES.pawpaw.params, ...more }, new Rng(seed)).stems.filter((s) => s.level === 0);
  const trunks = grow({ baseSplits: 5, patch }); assert.equal(trunks.length, 6);
  const at = trunks.map((s) => s.points[0]), high = trunks.map((s) => Math.max(...s.points.map((q) => q.y)));
  for (let i = 0; i < 6; i++) for (let j = 0; j < i; j++) assert.ok(at[i].distanceTo(at[j]) > 0.25, `stems ${i} and ${j}: ${at[i].distanceTo(at[j]).toFixed(2)} m`);
  assert.ok(at.every((q) => Math.hypot(q.x, q.z) <= 1.2 * 1.18 && q.y === 0)); assert.equal(Math.max(...high), high[0]);
  assert.ok(high[5] < 0.75 * high[0]); assert.ok(trunks.every((s) => s.foot));
  assert.deepEqual(grow({ baseSplits: 5, patch: undefined }).map((s) => s.points[0].length()), [0, 0, 0, 0, 0, 0]); // without it, one base as ever
});

test('its height counts from the ground the plant stands in', () => {
  const { foot } = stemsOf('floweringDogwood', 1)[0], at = (s, sink) => footWidth({ ...foot, sink }, s, foot.roots[0].at);
  assert.equal(at(0.2, 0.2), at(0, 0)); assert.equal(at(0.05, 0.2), at(0, 0)); assert.ok(Math.abs(at(0.27, 0.2) - at(0.07, 0)) < 1e-12);
});

test('its upper edge stands out from no side of a trunk of few sides', () => {
  for (const foot of [0, 1]) for (const seed of [1, 3]) {
    const [trunk] = stemsOf('pine', seed); trunk.foot.sink = 0.2;
    const geo = buildBranchGeometry([trunk], { foot, radialScale: 0.3 }), p = geo.attributes.position, c = geo.attributes.aStemCenter, rings = new Map(), top = 0.2 + trunk.foot.height;
    for (let i = 0; i < p.count; i++) { const y = c.getY(i).toFixed(5); rings.set(y, [...(rings.get(y) ?? []), [p.getX(i) - c.getX(i), p.getZ(i) - c.getZ(i)]]); }
    const ys = [...rings.keys()].map(Number).sort((a, b) => a - b), last = ys.filter((y) => y <= top * 1.02).at(-1), above = ys.find((y) => y > last);
    // the outline as seen from sixteen directions: the foot's last ring is hardly wider than the trunk's next
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, wide = (y) => Math.max(...rings.get(y.toFixed(5)).map(([x, z]) => x * Math.cos(a) + z * Math.sin(a))); assert.ok(wide(last) / wide(above) < 1.12, `rung ${foot}, seed ${seed}: ${(wide(last) / wide(above)).toFixed(3)}`); }
  }
});

test('from afar it is even all round, and a trunk keeps sides enough at every rung', () => {
  const { foot } = stemsOf('whiteOak', 1)[0], w = [0, 1, 2, 3, 4, 5].map((a) => footWidth(foot, 0.1, a, true)); assert.ok(Math.max(...w) - Math.min(...w) < 1e-12 && w[0] > 1.2);
  const [trunk] = stemsOf('tulipPoplar', 1), sides = [0, 1, 2].map((k) => { const geo = buildBranchGeometry([trunk], { foot: k, radialScale: 0.2 }), p = geo.attributes.position, y = Math.max(...Array.from({ length: p.count }, (_, i) => p.getY(i))); let n = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - y) < 0.02) n++; return n; });
  assert.ok(sides[0] >= 16 && sides[1] >= 10 && sides[2] >= 7, sides.join());
});

test('a bark\'s blocks shrink with the wood where the species says so', () => {
  const limb = (r) => ({ level: 1, maxLevel: 2, points: [0, 1, 2, 3].map((y) => ({ x: 0, y, z: 0 })).map((p) => stemsOf('pine', 1)[0].points[0].clone().set(p.x, p.y, p.z)), radii: [r, r, r, r], radialSegments: 8, id: 1, parentId: -1, length: 3 });
  const turns = (r, tileThin) => Math.max(...buildBranchGeometry([limb(r)], { tileWorldSize: 1, tileThin }).attributes.uv.array.filter((_, i) => i % 2)); // tiles over its 3 metres
  assert.ok(Math.abs(turns(0.03) - 3) < 0.01 && Math.abs(turns(0.03, 0.5) - 6) < 0.01); assert.ok(Math.abs(turns(0.3, 0.5) - turns(0.3)) < 1e-6);
});
