import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generate } from '../src/api/seedthree.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { americanHolly } from '../src/species/american-holly.js';
import { SPECIES } from '../src/species/index.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const recipe = (piece) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/american_holly_${piece}.json`, 'utf8'));
const dial = (key) => americanHolly.controls.find((c) => c.key === key);
const withDial = (key, value) => { const s = structuredClone({ params: americanHolly.params, foliage: americanHolly.foliage, fruit: americanHolly.fruit }); dial(key).set(s, value); return s; };

test('American holly is registered and owns its leaves, bark and berries, all from free photographs and scans or our own hand', () => {
  assert.equal(SPECIES.americanHolly, americanHolly);
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/american_holly_shoots_${map}.png`), map);
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/american_holly_${map}.png`), map);
  for (const piece of ['single', 'second', 'bark']) { assert.equal(recipe(piece).species, 'Ilex opaca', piece); assert.equal((recipe(piece).source ?? recipe(piece).scan).license, 'CC0', piece); }
  const berries = JSON.parse(readFileSync(`${root}assets/fruits/american_holly_berries.json`, 'utf8'));
  assert.ok(existsSync(`${root}assets/fruits/${americanHolly.fruit.mesh}`));
  assert.ok(berries.triangles <= 240, `a bunch hangs by the hundred: ${berries.triangles} triangles`);
  assert.ok(Math.max(...berries.dimensionsMeters) < 0.035, 'a bunch of berries of eight millimetres');
});

test('every leaf keeps its spines and its size', () => {
  // the leaves are set on their shoots at 5 to 9 cm, and the shoots stand on the tree at the length they were drawn
  for (const piece of recipe('shoots').pieces) assert.ok(piece.leaf * (1 - piece.leaf_var) > 0.045 && piece.leaf * (1 + piece.leaf_var) < 0.09, `${piece.leaf}`);
  const lengths = [0.212, 0.215, 0.25, 0.177];
  americanHolly.foliage.pictures.forEach((p, i) => assert.ok(Math.abs(p.size * americanHolly.foliage.size - lengths[i]) < 1e-6, `shoot ${i}`));
  assert.equal(recipe('single').smooth, undefined, 'a smoothed outline loses its spines');
});

test('a narrow pyramid on short, level branches, green to the ground in the open, bare below in a wood', () => {
  const heights = [];
  for (const seed of [1, 2, 3, 7, 31]) {
    const { stats } = generate({ species: 'americanHolly', seed }), { heightMeters: height, widthMeters, depthMeters } = stats.summary, spread = Math.max(widthMeters, depthMeters) / height; heights.push(height);
    assert.ok(height > 8.5 && height < 13, `height seed ${seed}: ${height}`);
    assert.ok(spread > 0.36 && spread < 0.62, `spread seed ${seed}: ${spread}`);
    const { stems } = generateSkeleton(americanHolly.params, new Rng(`${americanHolly.name}:${seed}`)), limbs = stems.filter((s) => s.level === 1), reach = (s) => { const a = s.points[0], b = s.points.at(-1); return Math.hypot(b.x - a.x, b.z - a.z); };
    const half = Math.max(...stems[0].points.map((p) => p.y)) / 2, low = limbs.filter((s) => s.points[0].y < half).map(reach), high = limbs.filter((s) => s.points[0].y > half * 1.5).map(reach), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    assert.ok(mean(low) > 1.35 * mean(high), `seed ${seed} narrows upward: ${mean(low)} below, ${mean(high)} above`);
    assert.ok(Math.min(...limbs.map((s) => s.points[0].y)) < 1.1, `seed ${seed}: branches from the ground on`);
    const [a, b, c] = stats.perLod.map((l) => l.triangles); assert.ok(a < 95000 && b < a * 0.6 && c < a * 0.32, `seed ${seed}: ${a}, ${b}, ${c}`);
  }
  assert.ok(Math.max(...heights) - Math.min(...heights) > 0.5, 'seeds differ in height');
  const wood = withDial('stand', 1); assert.ok(wood.params.baseSize > 0.15 && wood.params.scale < americanHolly.params.scale && wood.foliage.fullness < americanHolly.foliage.fullness * 0.7);
  assert.equal(dial('stand').get(wood), 1);
});

test('berries: none on a male tree, green in summer, scarlet from autumn to spring', () => {
  const [none, green, red] = [0, 1, 2].map((v) => withDial('berries', v)); assert.deepEqual([none, green, red].map((s) => dial('berries').get(s)), [0, 1, 2]);
  assert.equal(none.fruit.maxCount, 0); assert.ok(green.fruit.maxCount > 0 && green.fruit.maxCount < red.fruit.maxCount && !green.fruit.skin); assert.deepEqual(red.fruit.skin, [0.5, 0]);
});
