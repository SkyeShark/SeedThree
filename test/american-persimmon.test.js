// American persimmon: a slender dark tree with one leader and crooked limbs, alone or as a group from one root; sprays of hanging leaves at
// life size; on request its fruit near the ends of last year's twigs, green in summer, orange in October on a crown half bare.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BoxGeometry, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu';
import { generate, getSchema, placeholderAssets } from '../src/api/seedthree.js';
import { prepareFruitGeometry } from '../src/core/fruit.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { americanPersimmon } from '../src/species/american-persimmon.js';
import { SPECIES } from '../src/species/index.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';

const root = fileURLToPath(new URL('../', import.meta.url)), SEEDS = [1, 2, 3, 7, 31], [EDGE, OPEN, GROVE] = [0, 1, 2];
const json = (path) => JSON.parse(readFileSync(root + path, 'utf8')), recipe = (piece) => json(`scripts/texture/recipes/american_persimmon_${piece}.json`);
const asked = (dials) => applySpeciesControls(americanPersimmon, { ...controlsFromSpecies(americanPersimmon), ...dials });
const grown = (seed, dials = {}) => generateSkeleton(asked(dials).params, new Rng(`${americanPersimmon.name}:${seed}`)).stems;
const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const rise = (a, b) => (Math.asin((b.y - a.y) / a.distanceTo(b)) * 180) / Math.PI;
const piles = (level) => { const out = []; level.object.traverse((o) => { if (o.isInstancedMesh && o.count && o.name !== 'fruit') out.push(o); }); return out; };
const count = (level) => piles(level).reduce((sum, pile) => sum + pile.count, 0);

// One tree's shape: size, trunk at breast height, limbs from the lowest up.
function shape(seed, stand) {
  const stems = grown(seed, { stand }), { stats } = generate({ species: 'americanPersimmon', seed, controls: { stand } }), { heightMeters: height, widthMeters, depthMeters } = stats.summary;
  const trunks = stems.filter((stem) => stem.level === 0), breast = trunks[0].radii[trunks[0].points.findIndex((p) => p.y > 1.4)] * 2;
  return { height, wide: Math.max(widthMeters, depthMeters) / height, breast, trunks, limbs: stems.filter((stem) => stem.level === 1).sort((a, b) => a.points[0].y - b.points[0].y), triangles: stats.perLod.map((level) => level.triangles) };
}

test('American persimmon is registered and owns its sprays, leaves, bark and fruit, the pictures from free photographs', () => {
  assert.equal(SPECIES.americanPersimmon, americanPersimmon);
  for (const sheet of ['shoots', 'atlas']) for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/${sheet === 'atlas' ? 'parts/' : ''}american_persimmon_${sheet}_${map}.png`), `${sheet} ${map}`);
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/american_persimmon_${map}.png`), map);
  for (const piece of ['leaf_long', 'leaf_pointed', 'leaf_round', 'shoot', 'bark']) {
    assert.equal(recipe(piece).species, 'Diospyros virginiana', piece);
    assert.equal(recipe(piece).source.license, 'CC0', piece);
  }
});

test('at a wood edge it is slender, bare to a third, one leader to the top, its crooked limbs level below and climbing above', () => {
  for (const seed of SEEDS) {
    const { height, wide, breast, trunks, limbs, triangles: [near, second, third] } = shape(seed, EDGE), top = trunks[0].points.at(-1);
    assert.ok(height > 12 && height < 15, `height seed ${seed}: ${height}`);
    assert.ok(wide > 0.42 && wide < 0.58, `spread seed ${seed}: ${wide}`);
    assert.ok(height / breast > 54 && height / breast < 64, `slender seed ${seed}: ${height / breast}`);
    assert.equal(trunks.length, 1);
    assert.ok(top.y > 0.85 * height && Math.hypot(top.x, top.z) < 0.18 * height, `leader seed ${seed}`);

    const first = limbs[0].points[0].y / height, low = average(limbs.slice(0, 6).map(({ points }) => rise(points[0], points.at(-1)))), high = average(limbs.slice(-6).map(({ points }) => rise(points[0], points.at(-1))));
    assert.ok(first > 0.26 && first < 0.34, `first limb seed ${seed}: ${first}`);
    assert.ok(low < 24 && high > low + 14, `level below, climbing above seed ${seed}: ${low}, ${high}`);
    const knees = limbs.flatMap(({ points }) => points.slice(2).map((p, i) => (p.clone().sub(points[i + 1]).angleTo(points[i + 1].clone().sub(points[i])) * 180) / Math.PI));
    assert.ok(average(knees) > 24 && average(knees) < 37, `a knee at every joint seed ${seed}: ${average(knees)}`);
    assert.ok(near > 45000 && near < 70000, `near level seed ${seed}: ${near}`);
    assert.ok(second < near * 0.55 && third < near * 0.25, `lighter levels seed ${seed}: ${second / near}, ${third / near}`);
  }
});

test('in the open it stands broad and low-branched on a stouter trunk, in a grove as slender stems from one root', () => {
  assert.equal(getSchema('americanPersimmon').shape.find(({ key }) => key === 'stand').default, EDGE);
  for (const seed of SEEDS) {
    const edge = shape(seed, EDGE), open = shape(seed, OPEN), grove = shape(seed, GROVE);
    assert.ok(open.wide > 0.66 && open.wide < 0.9 && open.wide > edge.wide + 0.15, `spread seed ${seed}: ${open.wide} against ${edge.wide}`);
    assert.ok(open.limbs[0].points[0].y < 0.2 * open.height && open.breast > edge.breast * 1.3, `low limbs, stout trunk seed ${seed}`);
    assert.ok(open.triangles[0] < 108000, `near level seed ${seed}: ${open.triangles[0]}`);
    assert.equal(grove.trunks.length, 3);
    for (const { points: [foot] } of grove.trunks.slice(1)) assert.ok(foot.distanceTo(grove.trunks[0].points[0]) > 0.4 && foot.distanceTo(grove.trunks[0].points[0]) < 2.4, `apart seed ${seed}`);
    assert.ok(grove.breast < edge.breast * 0.8 && grove.height > 12, `slender stems seed ${seed}: ${grove.breast}`);
  }
  const [usual, more] = [{}, { height: 18, branchDensity: 40, branchAngle: 80 }].map((dials) => asked({ stand: OPEN, ...dials }).params); // the sliders count here too
  assert.ok(more.scale > usual.scale * 1.3 && more.branches[1] > usual.branches[1] && more.downAngle[1] === usual.downAngle[1] + 10);
});

test('it wears whole sprays with their leaves at life size, four kinds, hanging, and keeps every one at the second level', () => {
  const { size, pieces } = recipe('shoots'), { pictures } = americanPersimmon.foliage;
  for (const { leaf } of recipe('twigs').pieces) assert.ok(leaf > 0.075 && leaf < 0.105, `a leaf of ${leaf} m`);
  assert.equal(pictures.length, 4);
  for (const [i, { uv: [u0, v0, u1, v1], widthRatio }] of pictures.entries()) {
    const [x, y, w, h] = pieces[i].slot;
    assert.ok(u0 * size >= x && u1 * size <= x + w && (1 - v1) * size >= y && (1 - v0) * size <= y + h, `piece ${i} in its slot`);
    assert.ok(Math.abs((u1 - u0) / (v1 - v0) / widthRatio - 1) < 0.01, `piece ${i} unstretched`);
  }
  const { group } = generate({ species: 'americanPersimmon', seed: 2 }), [near, second] = group.levels.map(piles), along = new Vector3();
  assert.deepEqual([near, second].map((level) => level.map((pile) => pile.geometry.index.count / 3)), [[4, 4, 4, 4], [2, 2, 2, 2]]); // a roof close by, flat farther off
  assert.equal(count(group.levels[1]), count(group.levels[0]));
  assert.ok(count(group.levels[0]) < 12000, `${count(group.levels[0])} cards`);
  for (const level of [near, second]) {
    let hanging = 0;
    for (const pile of level) for (let i = 0; i < pile.count; i++) {
      const length = along.fromArray(pile.instanceMatrix.array, i * 16 + 4).length();
      assert.ok(length > 0.25 && length < 0.51, `a spray of ${length} m`);
      if (along.y < 0) hanging++;
    }
    assert.ok(hanging > count(group.levels[0]) * 0.85, `they hang: ${hanging}`);
  }
});

test('its fruit hangs near the ends of last year\'s twigs: none in June, green in summer, orange in October on a thinner crown', () => {
  const control = getSchema('americanPersimmon').shape.find(({ key }) => key === 'fruit'), berry = json('assets/fruits/american_persimmon_fruit.json');
  assert.equal(control.default, 0);
  assert.deepEqual(Object.values(control.options), [0, 1, 2]);
  assert.equal(readFileSync(`${root}assets/fruits/${americanPersimmon.fruit.mesh}`).subarray(0, 4).toString('ascii'), 'glTF');
  const [wide, deep, high] = berry.dimensionsMeters;
  assert.ok(wide > 0.032 && wide < 0.038 && high > 0.034 && high < 0.044, `at its real size: ${wide} by ${high} m, the stalk with it`);
  assert.ok(berry.triangles <= 160, `${berry.triangles} triangles`);
  const assets = placeholderAssets('americanPersimmon'); assets.fruitGeo = prepareFruitGeometry(new BoxGeometry(wide, high, deep)); assets.fruitMat = new MeshStandardNodeMaterial();
  const bearing = (seed, fruit) => {
    const { group } = generate({ species: 'americanPersimmon', seed, assets, controls: { fruit } });
    const levels = group.levels.map(({ object }) => { const mesh = object.children.find((child) => child.name === 'fruit'), M = mesh?.instanceMatrix.array; return Array.from({ length: mesh?.count ?? 0 }, (_, i) => ({ at: new Vector3().fromArray(M, i * 16 + 12), scale: Math.hypot(M[i * 16], M[i * 16 + 1], M[i * 16 + 2]), u: mesh.geometry.attributes.uv.getX(0) })); });
    return { levels, sprays: count(group.levels[0]) };
  };
  for (const seed of [1, 4]) {
    const none = bearing(seed, 0), twigs = grown(seed).filter((stem) => stem.level === 3), own = assets.fruitGeo.attributes.uv.getX(0);
    assert.deepEqual(none.levels.map((level) => level.length), [0, 0, 0]);
    for (const [kind, most, scale, skin] of [[1, 120, 0.86, 0], [2, 320, 1, 0.5]]) {
      const { levels: [near, second, third], sprays } = bearing(seed, kind);
      assert.ok(near.length > most * 0.8 && near.length <= most, `seed ${seed}: ${near.length} fruits`);
      for (const { at, scale: its, u } of near) {
        assert.ok(Math.min(...twigs.map((twig) => twig.points.at(-1).distanceTo(at))) < 0.2, `near a twig's end, seed ${seed}`);
        assert.ok(Math.abs(its / scale - 1) < 0.17 && Math.abs(u - own - skin) < 1e-6, 'the size and the skin of its month');
      }
      const paired = near.filter((one) => near.some((other) => other !== one && other.at.distanceTo(one.at) < 0.16)).length;
      assert.ok(paired > near.length * 0.3, `singly and in twos and threes, seed ${seed}: ${paired} of ${near.length}`);
      assert.ok(second.length > 0 && second.every((few) => near.some((one) => one.at.distanceTo(few.at) < 0.02)), 'the second level keeps some of them in place');
      assert.equal(third.length, 0);
      assert.ok(kind === 1 ? sprays === none.sprays : sprays < none.sprays * 0.55, `leaves, seed ${seed}: ${sprays} of ${none.sprays}`);
    }
  }
});
