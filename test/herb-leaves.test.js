// The leaves of herbs (src/core/herb-leaves.js): pairs, spirals, whorls, leaves out of the ground, leaves of several leaflets, each a bent sheet of its own that starts on its stem and keeps clear of the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DoubleSide, MeshBasicMaterial, Raycaster, Vector3 } from 'three/webgpu';
import { along, buildHerb, herbNodes, onStem, outward, planHerb } from '../src/core/herb-leaves.js';
import { WIND_DIR } from '../src/core/wind.js';
import { Rng } from '../src/core/rng.js';

const LEAF = { uv: [0.1, 0, 0.6, 1], mid: 0.5, foot: 0.05, long: 180, wide: 0.66, left: [0, 0.1, 0.2, 0.26, 0.28, 0.27, 0.22, 0.14, 0.03], right: [0.05, 0.14, 0.22, 0.28, 0.29, 0.28, 0.22, 0.13, 0.03] }, cells = { leaf: { ...LEAF, under: 'under' }, under: { ...LEAF, uv: [0.6, 0, 0.9, 1] }, plain: LEAF };
const stem = (x, z, high, lean = 0.05) => { const points = [0, 0.25, 0.5, 0.75, 1].map((t) => new Vector3(x + lean * t * t, high * t, z)); return { points, radii: [0.006, 0.0055, 0.005, 0.004, 0.003], winds: [0, 0.05, 0.12, 0.2, 0.3], children: [] }; };
const bed = [stem(0, 0, 1.2), stem(0.3, 0.02, 1.1), stem(-0.1, 0.28, 0.9)], plan = (herb, stems = bed, seed = 1) => planHerb(stems, { herb: { cells, pictures: 'plain', ...herb }, ground: 0, size: 1 }, new Rng(seed), stems);
const deg = (a) => ((a * 180) / Math.PI + 720) % 360, mesh = (p, o) => buildHerb(p, new MeshBasicMaterial(), o), far = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const azimuth = (l) => { const q = onStem(bed[l.stem], l.t), d = l.spine.D[0]; return deg(Math.atan2(d.dot(q.z), d.dot(q.x))); }, leavesOf = (p, s, n) => p.leaves.filter((l) => l.stem === s && l.node === n);

test('a value may change on the way up a stem: a number is the same everywhere, stops are joined', () => {
  assert.equal(along(3, 0.4), 3); const v = [[0, 1], [0.5, 3], [1, 0]]; assert.equal(along(v, 0), 1); assert.equal(along(v, 0.5), 3); assert.equal(along(v, 1), 0); assert.equal(along(v, -1), 1); assert.ok(along(v, 0.25) > 1.9 && along(v, 0.25) < 2.1);
});

test('leaves stand in pairs across one another, one by one round the stem, in whorls, in a ring on the ground', () => {
  const pairs = plan({ each: 2, turn: 90, turnVary: 0, vary: 0, nodes: { count: 8 } });
  for (let n = 0; n < 6; n++) { const [a, b] = leavesOf(pairs, 0, n).map(azimuth), [c] = leavesOf(pairs, 0, n + 1).map(azimuth); assert.ok(Math.abs(far(a, b) - 180) < 12, `${far(a, b)}`); assert.ok(Math.abs((far(a, c) % 180) - 90) < 14, `${far(a, c)}`); }
  const spiral = plan({ each: 1, turn: 137.5, turnVary: 0, vary: 0, nodes: { count: 12 } }); assert.ok(leavesOf(spiral, 0, 3).length === 1 && Math.abs(far(azimuth(leavesOf(spiral, 0, 3)[0]), azimuth(leavesOf(spiral, 0, 4)[0])) - 137.5) < 12);
  assert.equal(leavesOf(plan({ each: 5, nodes: { count: 6 } }), 0, 2).length, 5);
  const ring = plan({ nodes: { count: 1 }, long: 0.02, ground: { count: 9, long: 0.16, lean: 78, stalk: 0.04 } }), low = ring.leaves.filter((l) => l.node === -1 && l.stem === 0); assert.ok(low.length >= 7, `${low.length}`); assert.ok(low.every((l) => l.foot.y < 0.09)); assert.ok(new Set(low.map((l) => Math.round(deg(Math.atan2(l.spine.D[0].z, l.spine.D[0].x)) / 25))).size >= 6, 'to every side');
});

test('every leaf begins on its stem, on the end of its own short stalk, and none touches the ground', () => {
  for (let seed = 1; seed <= 12; seed++) for (const herb of [{}, { lean: 150, arch: 90, long: 0.22 }, { lean: 20, arch: -30 }, { stalk: 0.05, long: [[0, 0.24], [1, 0.05]], nodes: { from: 0.02, every: 0.06 } }]) {
    const p = plan(herb, bed, seed); assert.ok(p.leaves.length > 20);
    for (const l of p.leaves) { const q = onStem(bed[l.stem], l.t); assert.ok(l.centre.distanceTo(q.p) < 1e-6); assert.ok(l.foot.distanceTo(q.p) < q.r * 2 + (herb.stalk ?? 0.01) * 1.3, 'on its stem'); assert.ok(l.spine.C.every((c) => c.y > 0.003), 'above the ground'); }
    for (const detail of [0, 1, 2]) { const P = mesh(p, { detail }).geometry.attributes.position; for (let i = 0; i < P.count; i++) assert.ok(P.getY(i) >= 0.0009); }
  }
});

test('no stem goes through a leaf, however close they stand, nor a long stalk through leaflets that have room', () => {
  const ray = new Raycaster(), thicket = [stem(0, 0, 1), stem(0.09, 0.02, 1.1, -0.03), stem(0.03, 0.1, 0.9), stem(-0.07, 0.06, 1), stem(-0.04, -0.09, 1.05, 0)];
  for (let seed = 1; seed <= 8; seed++) for (const herb of [{ each: 1, turn: 137.5, long: 0.19, nodes: { count: 14 } }, { each: 2, long: 0.17, lean: 70, nodes: { count: 9 } }, { each: 0, long: 0.16, ground: { count: 2, stalk: 0.4, stalkLean: 14, lean: 112, arch: 60, leaflets: [{ at: 1, turn: 0, long: 1 }, { at: 1, turn: 104, long: 0.9 }, { at: 1, turn: -104, long: 0.9 }] } }]) {
    const near = herb.each ? thicket : bed, p = plan(herb, near, seed), sheet = buildHerb({ ...p, leaves: p.leaves.map((l) => ({ ...l, stalk: null })) }, new MeshBasicMaterial({ side: DoubleSide })), wood = [...near.map((s, k) => [s.points, k]), ...p.leaves.filter((l) => l.stalk?.path.length > 2).map((l) => [l.stalk.path, -1])]; assert.ok(p.leaves.length > (herb.each ? 60 : 14), `${p.leaves.length}`);
    for (const [P, k] of wood) for (let i = 1; i < P.length; i++) {
      const d = P[i].clone().sub(P[i - 1]); ray.far = d.length(); ray.set(P[i - 1], d.normalize());
      for (const { point } of ray.intersectObject(sheet)) { const deep = p.leaves.find((l) => !(l.node >= 0 && l.stem === k) && l.foot.distanceTo(point) > 0.15 * l.long && l.spine.C.some((c) => c.distanceTo(point) < 0.07 * l.long)); assert.ok(!deep, `seed ${seed}: a leaf of stem ${deep?.stem}, node ${deep?.node}, is pierced`); }
    }
  }
});

test('stems beside one another turn their leaves past each other', () => {
  const near = [stem(0, 0, 1, 0), stem(0.2, 0, 1, 0)], beds = herbNodes(near, near, { each: 2, turn: 90, turnVary: 0, long: 0.18, nodes: { count: 8 } });
  for (const [k, b] of beds.entries()) { const to = new Vector3(k ? -1 : 1, 0, 0), meets = b.nodes.map((q) => Math.max(outward(q, q.az).dot(to), outward(q, q.az + Math.PI).dot(to))); assert.ok(Math.max(...meets) < 0.86, `${Math.max(...meets).toFixed(2)}: a leaf points straight at the other stem`); }
  assert.deepEqual(herbNodes(near, near, { nodes: { count: 8 } }).map((b) => b.nodes.map((q) => q.az)), herbNodes(near, near, { nodes: { count: 8 } }).map((b) => b.nodes.map((q) => q.az)), 'the same for whoever asks');
});

test('a branched herb bears leaves on its last shoots, or on every branch and the stem below', () => {
  const trunk = stem(0, 0, 0.8, 0), shoot = (x, z) => { const points = [0, 0.33, 0.67, 1].map((t) => new Vector3(x * t, 0.8 + 0.5 * t, z * t)); return { points, radii: [0.004, 0.0035, 0.003, 0.002], winds: [0.2, 0.25, 0.3, 0.4], children: [] }; }, ends = [shoot(0.25, 0), shoot(-0.2, 0.12)], all = [trunk, ...ends];
  const at = (on) => { const p = planHerb(ends, { herb: { cells, pictures: 'plain', on, each: 1, turn: 137.5, long: 0.12, nodes: { every: 0.07 } }, ground: 0, size: 1 }, new Rng(2), all); for (const l of p.leaves) assert.ok(l.centre.distanceTo(onStem(p.stems[l.stem], l.t).p) < 1e-6); return p; };
  const last = at('ends'), every = at('all'); assert.equal(last.stems.length, 2); assert.ok(last.leaves.length > 8 && last.leaves.every((l) => l.centre.y > 0.8)); assert.equal(every.stems.length, 3); assert.ok(every.leaves.filter((l) => l.stem === 0).length > 6 && [1, 2].every((k) => every.leaves.some((l) => l.stem === k)));
});

test('leaflets stand at the end of their common stalk, each its own way', () => {
  const p = plan({ each: 1, vary: 0, stalk: 0.06, leaflets: [{ at: 1, turn: 0, long: 1 }, { at: 1, turn: 110, long: 0.8 }, { at: 1, turn: -110, long: 0.8 }], nodes: { count: 4 } }), three = leavesOf(p, 0, 2); assert.equal(three.length, 3);
  assert.ok(three.every((l) => l.foot.distanceTo(three[0].foot) < 1e-6)); const [a, b, c] = three.map((l) => l.spine.D[0]); assert.ok(a.angleTo(b) > 1.7 && a.angleTo(c) > 1.7 && b.angleTo(c) > 1.9); assert.equal(three.filter((l) => l.stalk).length, 1);
});

test('a sheet follows the outline of its leaf and never cuts it; every level has the same leaves with fewer triangles', () => {
  const p = plan({ wave: 0, fold: 0, bulge: 0, vary: 0, arch: 0, twist: 0, bow: 0, roll: 0, lean: 90, long: 0.18, nodes: { count: 9 }, beneath: 0 }), meshes = [0, 1, 2].map((detail) => mesh(p, { detail })), n = meshes.map((m) => m.geometry.index.count / 3); assert.ok(n[1] < n[0] * 0.65 && n[2] < n[1] * 0.6, n.join(' / ')); assert.equal(new Set(meshes.map((m) => m.userData.leafCount)).size, 1);
  for (const m of meshes.slice(0, 2)) { // (far off three rows are enough, and a margin may lose a hair)
    const U = m.geometry.attributes.uv, spots = LEAF.left.flatMap((l, i) => [[0.35 - (l / 0.66) * 0.5, (i / 8) * 0.9925], [0.35 + (LEAF.right[i] / 0.66) * 0.5, (i / 8) * 0.9925]]), I = m.geometry.index.array;
    for (const [u, v] of spots.slice(2, -2)) { let inside = false; for (let t = 0; t < Math.min(I.length, 180) && !inside; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => [U.getX(I[t + k]), U.getY(I[t + k])]), s = (p1, p2) => (u - p2[0]) * (p1[1] - p2[1]) - (p1[0] - p2[0]) * (v - p2[1]), d = [s(a, b), s(b, c), s(c, a)]; inside = d.every((x) => x > -1e-3) || d.every((x) => x < 1e-3); } assert.ok(inside, `${u.toFixed(3)}, ${v.toFixed(3)} is cut off`); }
  }
});

test('the light and the wind of a leaf: a vec4 with the way its sheet faces, and at its foot the bark\'s own sway', () => {
  const p = plan({ pictures: 'leaf', beneath: 1 }), g = mesh(p).geometry, A = g.attributes, own = A.aThickness; assert.equal(own.itemSize, 4);
  for (let i = 0; i < own.count; i += 7) { assert.ok(own.getX(i) >= 0.4 && own.getX(i) <= 1); assert.ok(Math.abs(Math.hypot(own.getY(i), own.getZ(i), own.getW(i)) - 1) < 1e-3); assert.ok(Math.abs(own.getY(i) - A.normal.getX(i)) < 1e-6); }
  const l = p.leaves[5], at = [...Array(A.position.count).keys()].filter((i) => A.aAnchorPos.getX(i) === Math.fround(l.centre.x) && A.aAnchorPos.getY(i) === Math.fround(l.centre.y)), sway = at.map((i) => A.aWindVec.getX(i) / WIND_DIR.x); assert.ok(Math.abs(Math.min(...sway) - l.wind) < 1e-6 && Math.max(...sway) < l.wind * 1.5);
  const down = plan({ pictures: 'leaf', beneath: 1, nodes: { count: 3 } }), two = mesh(down).geometry.index.count, one = mesh({ ...down, beneath: 0 }).geometry.index.count; assert.ok(two > one * 1.7, 'its other side is a sheet of its own'); assert.ok(mesh(plan({ lost: 1 })).geometry.attributes.position.count === 3, 'a plant without leaves is still a mesh');
});

test('fewer leaves on a slow device are larger in return, and which stay does not depend on chance', () => {
  const p = plan({ nodes: { count: 14 } }), all = mesh(p), half = mesh(p, { density: 0.5 }); assert.ok(half.userData.leafCount < all.userData.leafCount * 0.7 && half.userData.leafCount > all.userData.leafCount * 0.3); assert.deepEqual(half.geometry.attributes.position.array, mesh(p, { density: 0.5 }).geometry.attributes.position.array);
});
