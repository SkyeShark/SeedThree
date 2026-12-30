import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { generate } from '../src/api/seedthree.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { sassafras } from '../src/species/sassafras.js';
import { SPECIES } from '../src/species/index.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const recipe = (piece) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/sassafras_${piece}.json`, 'utf8'));
const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const rise = (a, b) => (Math.asin((b.y - a.y) / a.distanceTo(b)) * 180) / Math.PI;
const piles = (level) => { const out = []; level.object.traverse((object) => { if (object.isInstancedMesh && object.count) out.push(object); }); return out; };

test('sassafras is registered and owns its shoots, leaves and bark, all from free photographs', () => {
  assert.equal(SPECIES.sassafras, sassafras);
  for (const sheet of ['shoots', 'atlas']) for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/${sheet === 'atlas' ? 'parts/' : ''}sassafras_${sheet}_${map}.png`), `${sheet} ${map}`);
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/sassafras_${map}.png`), map);
  for (const piece of ['broad', 'oval', 'mitten', 'trident', 'bark']) {
    assert.equal(recipe(piece).species, 'Sassafras albidum', piece);
    assert.equal(recipe(piece).source.license, 'CC0', piece);
  }
});

test('sassafras is slender and crooked, few stout limbs rising and then running out level, bare within', () => {
  for (const seed of [1, 2, 3, 7, 31]) {
    const { stems } = generateSkeleton(sassafras.params, new Rng(`${sassafras.name}:${seed}`));
    const { stats } = generate({ species: 'sassafras', seed });
    const { heightMeters: height, widthMeters, depthMeters } = stats.summary;
    assert.ok(height > 11 && height < 14.5, `height seed ${seed}: ${height}`);
    const spread = Math.max(widthMeters, depthMeters) / height;
    assert.ok(spread > 0.58 && spread < 0.82, `spread seed ${seed}: ${spread}`);

    const trunk = stems[0], top = trunk.points.findIndex((p) => p.y > 1.3), thick = trunk.radii[top] * 2;
    assert.ok(height / thick > 38 && height / thick < 50, `slender seed ${seed}: ${height / thick}`);
    let bends = 0;
    for (let i = 2; i < trunk.points.length; i++) bends += trunk.points[i].clone().sub(trunk.points[i - 1]).angleTo(trunk.points[i - 1].clone().sub(trunk.points[i - 2]));
    assert.ok(bends > 1.7, `crooked trunk seed ${seed}: ${bends}`);

    const limbs = stems.filter((stem) => stem.level === 1).sort((a, b) => a.points[0].y - b.points[0].y);
    assert.ok(limbs.length < 40 && limbs[0].points[0].y > 0.17 * height && limbs[0].points[0].y < 0.3 * height, `first limb seed ${seed}: ${limbs[0].points[0].y / height}`);
    const large = limbs.slice(0, 14), half = Math.floor(large[0].points.length / 2);
    const from = average(large.map(({ points }) => rise(points[0], points[2]))), on = average(large.map(({ points }) => rise(points[half], points.at(-1))));
    assert.ok(from > on + 12 && on > -12 && on < 16, `rising, then level seed ${seed}: ${from} -> ${on}`);
    const stout = average(large.map((limb) => limb.radii[0] / trunk.radii[trunk.points.findIndex((p) => p.y > limb.points[0].y)]));
    assert.ok(stout > 0.5 && stout < 0.7, `stout limbs seed ${seed}: ${stout}`);
    for (const bough of stems.filter((stem) => stem.level === 2)) {
      const { points } = stems[bough.parentId];
      assert.ok(bough.points[0].distanceTo(points[0]) > 0.2 * stems[bough.parentId].length, `bare within seed ${seed}`);
    }

    const [lod0, lod1, lod2] = stats.perLod.map((lod) => lod.triangles);
    assert.ok(lod0 > 60000 && lod0 < 98000, `LOD0 seed ${seed}: ${lod0}`);
    assert.ok(lod1 < lod0 * 0.55 && lod2 < lod0 * 0.3, `lighter levels seed ${seed}: ${lod1 / lod0}, ${lod2 / lod0}`);
  }
});

test('with more than one trunk sassafras stands as a group from one root, the tallest in the middle', () => {
  const { stems } = generateSkeleton({ ...sassafras.params, baseSplits: 2 }, new Rng('group'));
  const trunks = stems.filter((stem) => stem.level === 0), feet = trunks.map((trunk) => trunk.points[0]);
  assert.equal(trunks.length, 3);
  for (let i = 1; i < 3; i++) {
    assert.ok(feet[i].distanceTo(feet[0]) > 0.8 && feet[i].distanceTo(feet[0]) < 3.2, `apart: ${feet[i].distanceTo(feet[0])}`);
    assert.ok(trunks[i].length < trunks[0].length * 0.9, 'the outer stems smaller');
  }
});

test('sassafras wears whole shoots with its leaves at life size, four kinds, hanging at every level', () => {
  const { size, pieces } = recipe('shoots'), { pictures } = sassafras.foliage;
  assert.equal(pictures.length, 4);
  for (const [i, piece] of pieces.entries()) {
    assert.ok(piece.leaf + piece.stalk > 0.12 && piece.leaf + piece.stalk < 0.16, `a leaf's length ${i}`);
    // the piece's rectangle in the atlas and its real size are of one scale: nothing is stretched
    const [u0, v0, u1, v1] = pictures[i].uv, [x, y, w, h] = piece.slot;
    assert.ok(u0 * size >= x && u1 * size <= x + w && (1 - v1) * size >= y && (1 - v0) * size <= y + h, `piece ${i} in its slot`);
    assert.ok(Math.abs((u1 - u0) / (v1 - v0) / pictures[i].widthRatio - 1) < 0.01, `piece ${i} unstretched`);
  }
  const { group } = generate({ species: 'sassafras', seed: 2 }), along = new Vector3();
  const [near, far] = [piles(group.levels[0]), piles(group.levels[1])];
  assert.equal(near.length, 4);
  assert.deepEqual(near.map((pile) => pile.geometry.index.count / 3), [4, 4, 4, 4], 'bent like a roof close by');
  assert.deepEqual(far.map((pile) => pile.geometry.index.count / 3), [2, 2, 2, 2], 'flat farther off');
  const cards = near.reduce((sum, pile) => sum + pile.count, 0);
  assert.ok(cards < 13000, `few cards: ${cards}`);
  assert.equal(far.reduce((sum, pile) => sum + pile.count, 0), cards, 'the second level keeps every shoot');
  for (const level of [near, far]) {
    let hanging = 0;
    for (const pile of level) for (let i = 0; i < pile.count; i++) {
      along.fromArray(pile.instanceMatrix.array, i * 16 + 4);
      const length = along.length();
      assert.ok(length > 0.22 && length < 0.43, `a shoot of ${length} m`);
      if (along.y < 0) hanging++;
    }
    assert.ok(hanging > cards * 0.7, `they hang: ${hanging / cards}`);
  }
});
