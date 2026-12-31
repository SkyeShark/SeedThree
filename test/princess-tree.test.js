import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generate } from '../src/api/seedthree.js';
import { princessTree } from '../src/species/princess-tree.js';
import { SPECIES } from '../src/species/index.js';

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
