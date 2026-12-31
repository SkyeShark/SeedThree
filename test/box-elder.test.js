// Box elder: a short trunk that parts low into a fan of limbs, as wide as it is high; slender in the wood, leaning over the water; upright shoots
// whose leaves hang, at life size; and its winged seeds, green in June, dry in autumn on a thinner crown, hanging plumb from last year's twigs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BoxGeometry, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu';
import { generate, getSchema, placeholderAssets } from '../src/api/seedthree.js';
import { prepareFruitGeometry } from '../src/core/fruit.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { boxElder } from '../src/species/box-elder.js';
import { SPECIES } from '../src/species/index.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';

const root = fileURLToPath(new URL('../', import.meta.url)), SEEDS = [1, 2, 3, 7, 31], [OPEN, WOOD, WATER] = [0, 1, 2], [OFF, JUNE, AUTUMN] = [0, 1, 2];
const json = (path) => JSON.parse(readFileSync(root + path, 'utf8')), recipe = (piece) => json(`scripts/texture/recipes/box_elder_${piece}.json`);
const asked = (dials) => applySpeciesControls(boxElder, { ...controlsFromSpecies(boxElder), ...dials });
const grown = (seed, dials = {}) => generateSkeleton(asked(dials).params, new Rng(`${boxElder.name}:${seed}`)).stems;
const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const rise = ([a, b]) => (Math.asin((b.y - a.y) / a.distanceTo(b)) * 180) / Math.PI, ends = ({ points }) => [points[0], points.at(-1)];
// the cards of a level: `shoots` the leafy ones on the twigs, `laden` last year's twigs with their seeds (the accents behind the two kinds of sprouts)
const cards = (level, name) => { const out = []; level.object.traverse((o) => { if (o.isInstancedMesh && name.test(o.name)) for (let i = 0; i < o.count; i++) out.push({ at: new Vector3().fromArray(o.instanceMatrix.array, i * 16 + 12), up: new Vector3().fromArray(o.instanceMatrix.array, i * 16 + 4) }); }); return out; };
const shoots = (level) => cards(level, /^foliage/), laden = (level) => cards(level, /^accent[23]$/);

// One tree's shape: size, trunk at breast height, limbs from the lowest up.
function shape(seed, stand) {
  const stems = grown(seed, { stand }), { stats } = generate({ species: 'boxElder', seed, controls: { stand } }), { heightMeters: height, widthMeters, depthMeters } = stats.summary, [trunk] = stems;
  const breast = trunk.radii[trunk.points.findIndex((p) => p.y > 1.4)] * 2, limbs = stems.filter((stem) => stem.level === 1).sort((a, b) => a.points[0].y - b.points[0].y);
  return { height, wide: Math.max(widthMeters, depthMeters) / height, breast, trunk, limbs, first: limbs[0].points[0].y / height, triangles: stats.perLod.map((level) => level.triangles) };
}

test('box elder is registered and owns its shoots, leaves, bark and seeds, the pictures from free photographs', () => {
  assert.equal(SPECIES.boxElder, boxElder);
  for (const sheet of ['shoots', 'parts/box_elder_atlas']) for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/${sheet.includes('/') ? sheet : `box_elder_${sheet}`}_${map}.png`), `${sheet} ${map}`);
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/box_elder_${map}.png`), map);
  for (const piece of ['leaf_five', 'leaf_broad', 'leaf_three', 'leaf_lobed', 'bark']) {
    assert.equal(recipe(piece).species, 'Acer negundo', piece);
    assert.equal(recipe(piece).source.license, 'CC0', piece);
  }
});

test('in the open it is as wide as high on a short trunk that parts low: the lowest limbs level, the last ones steep', () => {
  assert.equal(getSchema('boxElder').shape.find(({ key }) => key === 'stand').default, OPEN);
  for (const seed of SEEDS) {
    const { height, wide, breast, trunk, limbs, first, triangles: [near, second, third] } = shape(seed, OPEN);
    assert.ok(height > 9.5 && height < 13, `height seed ${seed}: ${height}`);
    assert.ok(wide > 0.76 && wide < 1.18, `spread seed ${seed}: ${wide}`);
    assert.ok(breast > 0.38 && breast < 0.5, `trunk seed ${seed}: ${breast}`);
    assert.ok(first > 0.08 && first < 0.17 && trunk.points.at(-1).y < 0.42 * height, `parts low seed ${seed}: from ${first}, the trunk ends at ${trunk.points.at(-1).y / height}`);
    assert.equal(limbs.length, 8);
    const [low, high] = [limbs.slice(0, 3), limbs.slice(-3)].map((some) => average(some.map((limb) => rise(ends(limb)))));
    assert.ok(low < 34 && high > 48, `a fan seed ${seed}: ${low}, ${high}`);
    assert.ok(near > 70000 && near < 118000, `near level seed ${seed}: ${near}`);
    assert.ok(second < near * 0.52 && third < near * 0.2, `lighter levels seed ${seed}: ${second / near}, ${third / near}`);
  }
});

test('in the wood it is slender and parts higher, over the water it leans far out and is no pole, and the sliders still count', () => {
  for (const seed of SEEDS) {
    const open = shape(seed, OPEN), wood = shape(seed, WOOD), water = shape(seed, WATER), [foot, top] = ends(water.trunk);
    assert.ok(wood.breast < open.breast * 0.75 && wood.height / wood.breast > 36, `slender seed ${seed}: ${wood.height / wood.breast}`);
    assert.ok(wood.wide < 0.92 && wood.limbs.at(-1).points[0].y > open.limbs.at(-1).points[0].y * 1.5, `a high, narrow crown seed ${seed}: ${wood.wide}`);
    const lean = 90 - rise([foot, top]);
    assert.ok(lean > 30 && lean < 60 && top.x - foot.x > 2.5, `leans seed ${seed}: ${lean} degrees`);
    const line = top.clone().sub(foot).normalize(), off = Math.max(...water.trunk.points.map((p) => p.clone().sub(foot).cross(line).length()));
    assert.ok(off > 0.12 && off < 1.6, `no pole seed ${seed}: ${off} m off the straight line`);
  }
  for (const stand of [OPEN, WOOD, WATER]) {
    const usual = asked({ stand }).params, more = asked({ stand, height: 16, branchDensity: 12, branchAngle: 101 }).params;
    assert.ok(more.scale > usual.scale * 1.3 && more.branches[1] > usual.branches[1] && more.downAngle[1] === usual.downAngle[1] + 10, `stand ${stand}`);
  }
});

test('it wears whole shoots with their leaves at life size, upright so that the leaves hang, and keeps every one at the second level', () => {
  const { size, pieces: leafy } = recipe('shoots'), { pictures, size: longest } = boxElder.foliage;
  assert.equal(pictures.length, leafy.length);
  for (const [i, { leaf, stalk, slot: [x, y, w, h] }] of leafy.entries()) {
    const { uv: [u0, v0, u1, v1], widthRatio, size: long } = pictures[i];
    assert.ok(leaf + stalk > 0.19 && leaf + stalk < 0.25, `a leaf of ${leaf + stalk} m with its stalk`);
    assert.ok(u0 * size >= x && u1 * size <= x + w && (1 - v1) * size >= y && (1 - v0) * size <= y + h, `piece ${i} in its slot`);
    assert.ok(Math.abs((u1 - u0) / (v1 - v0) / widthRatio - 1) < 0.01, `piece ${i} unstretched`);
    assert.ok(long * longest > 0.4 && long * longest < 0.7, `piece ${i}: ${long * longest} m`);
  }
  const { group } = generate({ species: 'boxElder', seed: 2 }), [near, second] = group.levels.map(shoots);
  assert.equal(second.length, near.length);
  assert.ok(near.length > 8000 && near.length < 17000, `${near.length} shoots`);
  for (const level of [near, second]) assert.ok(level.filter(({ up }) => up.y / up.length() > 0.7).length > level.length * 0.72, 'they stand upright');
});

test('its seeds: a bunch at its real size under the twigs, and twigs full of them that hang plumb; none on request, more in autumn on fewer leaves', () => {
  const control = getSchema('boxElder').shape.find(({ key }) => key === 'seeds'), bunch = json('assets/fruits/box_elder_samaras.json'), { size, laden: twigsOf, keys } = recipe('shoots');
  assert.equal(control.default, JUNE);
  assert.deepEqual(Object.values(control.options), [OFF, JUNE, AUTUMN]);
  assert.equal(readFileSync(`${root}assets/fruits/${boxElder.fruit.mesh}`).subarray(0, 4).toString('ascii'), 'glTF');
  const [wide, deep, high] = bunch.dimensionsMeters;
  assert.ok(high > 0.14 && high < 0.2 && wide > 0.045 && wide < 0.09, `a bunch of ${wide} by ${high} m`);
  assert.ok(bunch.triangles <= 160, `${bunch.triangles} triangles`);
  assert.ok(keys.long > 0.035 && keys.long < 0.05, `a key of ${keys.long} m`);
  for (const [month, kind] of [['june', JUNE], ['autumn', AUTUMN]]) {
    const own = asked({ seeds: kind }).foliage.accents.slice(2), twigs = twigsOf.filter((piece) => piece.seeds === month);
    assert.equal(own.length, twigs.length);
    for (const [i, { uv: [u0, v0, u1, v1], widthRatio, size: long }] of own.entries()) {
      const [x, y, w, h] = twigs[i].slot;
      assert.ok(u0 * size >= x && u1 * size <= x + w && (1 - v1) * size >= y && (1 - v0) * size <= y + h, `${month}'s twig ${i} in its slot`);
      assert.ok(Math.abs((u1 - u0) / (v1 - v0) / widthRatio - 1) < 0.01 && Math.abs(long / twigs[i].twig - 1) < 0.1, `${month}'s twig ${i} at life size`);
    }
  }
  const [poor, usual, rich] = [0.4, 1, 2].map((crop) => { const { fruit, foliage } = asked({ crop }); return [fruit.maxCount, foliage.accents[2].chance, foliage.accents[0].chance]; });
  assert.ok(poor[0] < usual[0] && usual[0] < rich[0] && poor[1] < usual[1] && usual[1] < rich[1] && poor[2] === rich[2], 'the crop dial changes the seeds and not the sprouts');
  const assets = placeholderAssets('boxElder'); assets.fruitGeo = prepareFruitGeometry(new BoxGeometry(wide, high, deep)); assets.fruitMat = new MeshStandardNodeMaterial();
  for (const seed of [1, 4]) {
    const [none, june, autumn] = [OFF, JUNE, AUTUMN].map((seeds) => {
      const { group } = generate({ species: 'boxElder', seed, assets, controls: { seeds } }), hung = group.levels.map(({ object }) => object.children.find((child) => child.name === 'fruit'));
      return { hung: hung.map((mesh) => mesh?.count ?? 0), skin: hung[0]?.geometry.attributes.uv.getX(0), twigs: group.levels.slice(0, 2).map(laden), leafy: shoots(group.levels[0]).length };
    });
    assert.deepEqual([none.hung[0], none.twigs[0].length], [0, 0]);
    assert.ok(june.hung[0] > 45 && june.hung[1] > 0 && june.hung[2] === 0, `bunches seed ${seed}: ${june.hung}`);
    assert.ok(june.twigs[0].length > 800 && june.leafy === none.leafy, `laden twigs seed ${seed}: ${june.twigs[0].length}`);
    assert.ok(autumn.twigs[0].length > june.twigs[0].length * 1.5 && autumn.leafy < june.leafy * 0.5, `autumn seed ${seed}: ${autumn.twigs[0].length}, ${autumn.leafy / june.leafy} of the leaves`);
    assert.ok(Math.abs(autumn.skin - june.skin - 0.5) < 1e-6, 'the skin of its season');
    for (const { twigs: [near, second] } of [june, autumn]) {
      for (const { up } of near) assert.ok(up.y / up.length() > 0.999 && up.length() > 0.24 && up.length() < 0.36, 'plumb, at life size');
      const places = new Set(near.map(({ at }) => at.toArray().map((v) => v.toFixed(3)).join()));
      assert.ok(second.length > near.length * 0.4 && second.every(({ at }) => places.has(at.toArray().map((v) => v.toFixed(3)).join())), `the second level keeps half of them, in place, seed ${seed}`);
    }
  }
});
