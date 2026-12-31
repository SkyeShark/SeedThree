import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generate } from '../src/api/seedthree.js';
import { princessTree } from '../src/species/princess-tree.js';
import { SPECIES } from '../src/species/index.js';
import { HEAD, growHead, planHead } from '../src/core/flower-heads.js';
import { Rng } from '../src/core/rng.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const recipe = (piece) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/princess_tree_${piece}.json`, 'utf8'));
const grow = (seed, controls = {}) => generate({ species: 'princessTree', seed, controls });
// what stands on each level: triangles of the flower heads, and the leaves' cards
const parts = (tree) => tree.group.levels.map(({ object }) => {
  const out = { blooms: 0, leaves: 0, wood: 0, heads: new Set() };
  object.traverse((o) => {
    if (!o.isMesh || !o.visible) return; const g = o.geometry, tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (g.attributes.aBloom) { out.blooms += tris; const c = g.attributes.aStemCenter; for (let i = 0; i < c.count; i++) out.heads.add(`${c.getX(i).toFixed(3)} ${c.getY(i).toFixed(3)} ${c.getZ(i).toFixed(3)}`); } else if (o.isInstancedMesh) out.leaves += o.count; else out.wood += tris;
  });
  return out;
});

test('princess tree is registered and owns its leaf, bark and flowers, all from free photographs and scans', () => {
  assert.equal(SPECIES.princessTree, princessTree);
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/princess_tree_single_${map}.png`), map);
  for (const map of ['albedo', 'normal', 'orm']) assert.ok(existsSync(`${root}assets/leaves/${princessTree.bloomStalks.map}_${map}.png`), `flowers ${map}`);
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/princess_tree_${map}.png`), map);
  for (const piece of ['single', 'bark']) { assert.equal(recipe(piece).species, 'Paulownia tomentosa', piece); assert.equal((recipe(piece).source ?? recipe(piece).scan).license, 'CC0', piece); }
  for (const photo of recipe('flowers').photos) assert.equal(photo.license, 'CC0');
});

test('April: violet bells on bare wood; summer: leaves and a few capsules; winter: neither leaves nor flowers', () => {
  for (const seed of [1, 4]) {
    const [april, summer, winter] = [0, 1, 2].map((season) => parts(grow(seed, { season })));
    assert.equal(april[0].leaves, 0, 'no leaf before the flowers'); assert.equal(winter[0].leaves, 0); assert.ok(summer[0].leaves > 4000, `leaves in summer: ${summer[0].leaves}`);
    assert.ok(april[0].heads.size > 200, `panicles in April: ${april[0].heads.size}`); assert.ok(summer[0].heads.size > 10 && summer[0].heads.size < april[0].heads.size / 3, `panicles of capsules: ${summer[0].heads.size}`); assert.ok(winter[0].heads.size > 10);
    // the same heads on every level, each with fewer triangles than on the one before
    for (const tree of [april, summer, winter]) { assert.equal(tree[1].heads.size, tree[0].heads.size); assert.equal(tree[2].heads.size, tree[0].heads.size); assert.ok(tree[1].blooms < tree[0].blooms * 0.7 && tree[2].blooms <= tree[1].blooms, `${tree.map((l) => l.blooms)}`); }
    assert.ok(april[0].blooms + april[0].wood < 145000, `a tree in full flower: ${april[0].blooms + april[0].wood}`);
  }
});

test('its bells hang, mouths down and outward, out of cups that stand on their stalks', () => {
  const { head, pieces, cut, above, high } = princessTree.bloomStalks, r = recipe('flowers'), all = Object.entries(pieces).flatMap(([part, kinds]) => Object.entries(kinds).flatMap(([of, list]) => list.map((q) => ({ part, of, ...q }))));
  assert.equal(cut, r.cut); assert.equal(all.length, r.cells.length); for (const c of r.cells) assert.ok(all.some((q) => q.part === c.part && q.of === c.of && q.uv.every((v, i) => Math.abs(v - c.uv[i]) < 1e-4)), `${c.part} ${c.of} is where the picture has it`);
  for (const seed of [1, 2, 3]) {
    const { units } = planHead({ ...HEAD, ...head, stage: 0.44 }, new Rng(`bells ${seed}`)), open = units.filter((u) => u.part === 'flower'); assert.ok(open.length > units.length * 0.5, `${open.length} of ${units.length} open`);
    for (const u of open) { assert.ok(u.look.y < -0.45, `hangs: ${u.look.y}`); assert.ok(u.look.x * u.face.x + u.look.z * u.face.z > -0.12, 'and not into the panicle'); }
    assert.ok(open.reduce((n, u) => n + u.look.y, 0) / open.length < -0.7, 'most of them steeply');
  }
  const lods = growHead({ ...head, stage: 0.44, loft: true }, 5, { colours: ['violet'], pieces }).lods.map((g) => g.index.count / 3); assert.equal(lods.length, 4); assert.ok(lods[0] < 3400 && lods[1] < 520 && lods[2] < 130 && lods[3] < 12 && lods.every((t, i) => !i || t < lods[i - 1] * 0.4), `triangles of a panicle: ${lods}`);
  assert.ok(above < 4.5 && high > above, 'round bells where one can walk up to them, whole ones on crossed cards as far as one looks into their mouths');
});

test('the panicles are the tree\'s own: another seed other places, more or fewer by the dial, none at nought', () => {
  const [a, b] = [2, 3].map((seed) => [...parts(grow(seed, { season: 0 }))[0].heads].sort().join()); assert.notEqual(a, b);
  const many = [0, 0.06, 0.12].map((bloomShare) => parts(grow(2, { bloomShare, season: 0 }))[0].heads.size); assert.equal(many[0], 0); assert.ok(many[1] < many[2] * 0.85, `${many}`);
});

test('a broad dome on stout limbs, its leaves at life size', () => {
  const heights = [];
  for (const seed of [1, 2, 3, 7, 31]) {
    const { heightMeters: height, widthMeters, depthMeters } = grow(seed).stats.summary, spread = Math.max(widthMeters, depthMeters) / height; heights.push(height);
    assert.ok(height > 9 && height < 15, `height seed ${seed}: ${height}`); assert.ok(spread > 0.7 && spread < 1.25, `spread seed ${seed}: ${spread}`);
  }
  assert.ok(Math.max(...heights) - Math.min(...heights) > 0.6);
  // the blade is three quarters of the card, the rest its stalk: 15 to 30 cm of leaf
  const { size, sizeVar } = princessTree.foliage; assert.ok(size * (1 - sizeVar) * 0.75 > 0.15 && size * (1 + sizeVar) * 0.75 < 0.33);
});
