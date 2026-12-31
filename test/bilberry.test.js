import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generate } from '../src/api/seedthree.js';
import { bilberry } from '../src/species/bilberry.js';
import { SPECIES } from '../src/species/index.js';

const assets = fileURLToPath(new URL('../assets/', import.meta.url));

test('bilberry is a registered, foliated dichotomous shrub', () => {
  assert.equal(SPECIES.bilberry, bilberry);
  assert.equal(bilberry.foliageType, 'sprayClusters');
  assert.equal(bilberry.fruit.mesh, 'bilberry_berry.glb');
  assert.ok(bilberry.fruit.maxCount > 0 && bilberry.fruit.outside > 0, 'berries hang on the outside of the sprays');
  const grown = generate({ species: 'bilberry', seed: 7 });
  assert.equal(grown.stats.summary.lodCount, 3);
  assert.ok(grown.group.userData.leafInstances > 0);
  assert.ok(grown.stats.summary.widthMeters > 0.4);
  assert.ok(grown.stats.summary.heightMeters > 0.25);
});

test('bilberry owns complete bark, foliage, and binary fruit assets', () => {
  assertTextureSet('bark', 'bilberry_branch', ['albedo', 'normal', 'roughness']);
  assertTextureSet('leaves', 'bilberry_atlas', ['albedo', 'normal', 'roughness', 'translucency']);
  // its shoots are grown from a photographed leaf, at life size: leaves of one to three centimetres, on shoots of a finger's length
  const { pictures, clusterSize } = bilberry.foliage, shoots = JSON.parse(readFileSync(fileURLToPath(new URL('../scripts/texture/recipes/bilberry_shoots.json', import.meta.url)), 'utf8'));
  assert.equal(pictures.length, shoots.pieces.length);
  for (const [i, p] of shoots.pieces.entries()) {
    assert.ok(p.leaf * (1 - p.leaf_var) > 0.01 && p.leaf * (1 + p.leaf_var) < 0.034, `a leaf of ${p.leaf} m`);
    const long = pictures[i].size * clusterSize; assert.ok(long > p.twig && long < p.twig + p.leaf * 1.6, `card ${i} is ${long} m long, its shoot ${p.twig} m and the last leaf`);
  }
  const fruit = `${assets}fruits/bilberry_berry.glb`;
  assert.ok(existsSync(fruit));
  assert.equal(readFileSync(fruit).subarray(0, 4).toString('ascii'), 'glTF');
});

function assertTextureSet(folder, base, maps) {
  for (const map of maps) {
    assert.ok(existsSync(`${assets}${folder}/${base}_${map}.png`), `${base}_${map}.png`);
  }
}
