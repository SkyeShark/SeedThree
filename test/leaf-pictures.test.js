// Several pictures for one pile of leaves (foliage.pictures), and leaves that gather toward a shoot's end (foliage.crowd).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshBasicMaterial } from 'three/webgpu';
import { buildFoliage, keepSpraySubset, splitPictures } from '../src/core/leaf-cards.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';

const twigs = generateSkeleton(SPECIES.whiteOak.params, new Rng('White Oak:2')).stems.filter((s) => s.level === s.maxLevel);
const PICTURES = [{ uv: [0, 0, 0.5, 1], widthRatio: 0.5, share: 3 }, { uv: [0.5, 0, 1, 0.5], widthRatio: 0.7, size: 0.6 }, { uv: [0.5, 0.5, 1, 1], widthRatio: 0.7, size: 0.8 }];
const grow = (more) => buildFoliage(twigs, { leavesPerBranch: 8, size: 0.2, sizeVar: 0, taper: 0, quads: 1, ...more }, new Rng('leaves'), new MeshBasicMaterial(), null);
const at = (mesh, i) => Array.from(mesh.instanceMatrix.array.subarray(i * 16, i * 16 + 16)).map((x) => x.toFixed(5)).join();
const lengthOf = (mesh, i) => Math.hypot(...mesh.instanceMatrix.array.subarray(i * 16 + 4, i * 16 + 7)), widthOf = (mesh, i) => Math.hypot(...mesh.instanceMatrix.array.subarray(i * 16, i * 16 + 3));

test('a pile is parted by picture: every leaf once, where it was, by its share and with its own size', () => {
  const whole = grow({ pictures: PICTURES }), n = whole.count, before = new Set(Array.from({ length: n }, (_, i) => at(whole, i)));
  const piles = [whole, ...splitPictures(whole)]; assert.equal(piles.length, 3); assert.equal(piles.reduce((k, m) => k + m.count, 0), n);
  piles.forEach((m, k) => {
    assert.ok(Math.abs(m.count / n - [0.6, 0.2, 0.2][k]) < 0.03, `share ${k}: ${(m.count / n).toFixed(3)}`);
    for (let i = 0; i < m.count; i += 37) { assert.ok(before.has(at(m, i))); assert.ok(Math.abs(lengthOf(m, i) - 0.2 * (PICTURES[k].size ?? 1)) < 1e-5); assert.ok(Math.abs(widthOf(m, i) / lengthOf(m, i) - PICTURES[k].widthRatio) < 1e-4); }
    const uv = m.geometry.attributes.uv.array, [u0, v0, u1, v1] = PICTURES[k].uv; assert.deepEqual([Math.min(uv[0], uv[2]), Math.max(uv[0], uv[2]), uv[1], uv[5]], [u0, u1, v0, v1]);
    for (const name of ['aThickness', 'aWindVec', 'aAnchorPos']) assert.equal(m.geometry.attributes[name].count >= m.count, true);
    const p = m.geometry.attributes.aAnchorPos.array, M = m.instanceMatrix.array; for (let i = 0; i < m.count; i += 41) for (let c = 0; c < 3; c++) assert.ok(Math.abs(p[i * 3 + c] - M[i * 16 + 12 + c]) < 1e-5);
  });
  assert.deepEqual(splitPictures(whole), []);
});

test('thinned leaves keep their pictures', () => {
  const full = grow({ pictures: PICTURES }), thin = grow({ pictures: PICTURES }), pics = full.geometry.userData.picture, where = new Map(Array.from({ length: full.count }, (_, i) => [at(full, i), pics[i]]));
  keepSpraySubset(thin, 0.4); for (let i = 0; i < thin.count; i++) assert.equal(thin.geometry.userData.picture[i], where.get(at(thin, i)));
});

test('a pile of one picture is what it always was', () => {
  const a = grow({}), b = grow({ crowd: 0 }); assert.deepEqual(a.instanceMatrix.array, b.instanceMatrix.array); assert.deepEqual(splitPictures(a), []);
});

test('crowded leaves stand nearer to the shoot\'s end', () => {
  const far = (m) => { let s = 0; for (let i = 0; i < m.count; i++) { const t = twigs[m.geometry.userData.stemOf[i]], p = m.instanceMatrix.array.subarray(i * 16 + 12, i * 16 + 15), e = t.points.at(-1), o = t.points[0]; s += Math.hypot(p[0] - o.x, p[1] - o.y, p[2] - o.z) / Math.max(1e-6, e.distanceTo(o)); } return s / m.count; };
  assert.ok(far(grow({ crowd: 1.5 })) > far(grow({})) + 0.1);
});

test('a bent blade folds up along its midrib and curves down to its tip, on its back, and its flat copy reaches from its foot to its tip', () => {
  const blade = { fold: 20, curl: 40, rows: 2 }, near = grow({ blade, pictures: PICTURES }), far = grow({ blade, pictures: PICTURES, bladeFlat: true });
  const M = near.instanceMatrix.array, F = far.instanceMatrix.array, on = (m, i, [x, y, z]) => [0, 1, 2].map((k) => m[i * 16 + k] * x + m[i * 16 + 4 + k] * y + m[i * 16 + 8 + k] * z + m[i * 16 + 12 + k]);
  const q = near.geometry.attributes.position, tip = [q.getX(7), q.getY(7), q.getZ(7)]; assert.equal(near.count, far.count);
  for (let i = 0; i < near.count; i++) for (const [bent, flat] of [[[0, 0, 0], [0, 0, 0]], [tip, [0, 1, 0]]]) { const a = on(M, i, bent), b = on(F, i, flat); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-5, `leaf ${i}: ${a} ${b}`); }
  assert.equal(near.geometry.index.count / 3, 8); assert.equal(far.geometry.index.count / 3, 2);
  const p = near.geometry.attributes.position, n = near.geometry.attributes.normal, at = (r, c) => [p.getX(r * 3 + c), p.getY(r * 3 + c), p.getZ(r * 3 + c)];
  assert.ok(at(0, 0)[2] > 0.1 && Math.abs(at(0, 1)[2]) < 1e-6 && at(0, 2)[2] > 0.1); assert.ok(at(2, 1)[2] < -0.2 && at(2, 1)[1] < 1);
  for (let i = 0; i < n.count; i++) assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-5 && n.getZ(i) > 0);
  for (const m of [near, ...splitPictures(near)]) { assert.equal(m.geometry.index.count / 3, 8); for (let i = 0; i < m.count; i++) assert.ok(m.instanceMatrix.array[i * 16 + 9] >= -1e-6); }
});
