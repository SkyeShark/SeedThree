// Shrubs (dichotomous stems with spray cards): stems of different ages, whips, arching stems, thin twig ends, flowers on old wood.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDichotomous } from '../src/core/dichotomous.js';
import { buildTree } from '../src/core/tree.js';
import { placeholderAssets } from '../src/api/seedthree.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';

const params = { ...SPECIES.raspberry.params, trunks: 6, armBend: 22, stemVary: 0, whips: null, arch: 0, fineEnds: 0, plantVary: null }, grow = (more = {}, seed = 'shrub') => generateDichotomous({ ...params, ...more }, new Rng(seed));
const feet = (plant) => plant.stems.filter((s) => s.level === 0 && s.points[0].y === 0);

test('without the new settings a shrub grows as it always did', () => {
  const a = grow(), b = grow({ stemVary: 0, whips: null, arch: 0 });
  assert.deepEqual(a.geometry.attributes.position.array, b.geometry.attributes.position.array);
});

test('stemVary: old thick stems beside young thin ones, and the young ones fork less', () => {
  const thick = feet(grow({ stemVary: 0.5 })).map((s) => s.radii.at(-1)), even = feet(grow()).map((s) => s.radii.at(-1));
  assert.ok(Math.max(...thick) / Math.min(...thick) > 1.6, `${thick}`); assert.ok(Math.max(...even) / Math.min(...even) < 1.05);
});

test('whips stand between the stems: as many, as thin and as tall as asked, and leave the old stems alone', () => {
  const plain = grow(), more = grow({ whips: { count: 14, radius: 0.004, height: 1.2, lean: 9, spread: 0.2 } });
  const young = feet(more).slice(feet(plain).length); assert.equal(young.length, 14);
  assert.deepEqual(more.stems.slice(0, plain.stems.length).map((s) => s.points.at(-1).toArray()), plain.stems.map((s) => s.points.at(-1).toArray()));
  for (const s of young) { assert.ok(Math.hypot(s.points[0].x, s.points[0].z) <= 0.2001); assert.ok(s.radii.at(-1) < 0.0056); }
  const top = (s) => { let y = s.points.at(-1).y; for (const c of s.children) y = Math.max(y, top(c)); return y; }, tall = young.map(top);
  assert.ok(Math.max(...tall) < 1.2 * 1.3 && Math.min(...tall) > 1.2 * 0.5, `${tall.map((v) => v.toFixed(2))}`);
});

test('arch leans every stem outward from the plant, each to its own side', () => {
  const reach = (plant) => plant.terminalStems.reduce((sum, s) => sum + Math.hypot(s.points.at(-1).x, s.points.at(-1).z), 0) / plant.terminalStems.length;
  assert.ok(reach(grow({ arch: 14, armBend: 0, branchRepel: 0 })) > 1.15 * reach(grow({ armBend: 0, branchRepel: 0 })));
  const middle = grow({ arch: 14, armBend: 0 }).terminalStems.reduce(([x, z], s, _, all) => [x + s.points.at(-1).x / all.length, z + s.points.at(-1).z / all.length], [0, 0]);
  assert.ok(Math.hypot(...middle) < 0.35, `the middle of its tips stays over its foot: ${middle}`);
});

test('a twig thinner than a pencil ends in a point, a thick stem in a dome', () => {
  const triangles = (radius) => grow({ trunkRadius: radius, minRadius: radius, trunks: 1 }).geometry.index.count / 3, tips = grow({ trunkRadius: 0.02, minRadius: 0.02, trunks: 1 }).terminalStems.length, sides = params.radialSegs;
  assert.equal(triangles(0.02) - triangles(0.004), tips * sides * 7); // (eight times its sides against once)
});

test('with fine ends the last run of every stem narrows to a twig, and nothing else changes', () => {
  const cut = grow(), fine = grow({ fineEnds: 0.8 }), last = (s) => s.radii[s.radii.length - 1];
  assert.equal(fine.stems.length, cut.stems.length);
  fine.stems.forEach((s, i) => {
    if (s.children.length) assert.deepEqual(s.radii, cut.stems[i].radii); else assert.ok(last(s) < 0.25 * last(cut.stems[i]) + 0.0008, `${last(s)} of ${last(cut.stems[i])}`);
    assert.deepEqual(s.points, cut.stems[i].points);
  });
});

test('a shrub flowers on its old wood, at the same places on every rung', () => {
  const species = { ...SPECIES.raspberry, fruit: null, foliage: { ...SPECIES.raspberry.foliage, accents: [{ uv: [0, 0, 0.5, 0.5], wood: { radius: [0.003, 0.02], every: 0.06 }, chance: 0.6, size: 0.02, quads: 1 }] } };
  const { group } = buildTree(species, 3, placeholderAssets('raspberry')), seats = group.levels.map((l) => { let at = null; l.object.traverse((o) => { if (o.name === 'accent0') at = new Set([...Array(o.count).keys()].map((i) => [12, 13, 14].map((k) => o.instanceMatrix.array[i * 16 + k].toFixed(4)).join())); }); return at; });
  assert.ok(seats[0]?.size > 30, `${seats[0]?.size} flowers`);
  for (const far of seats.slice(1)) if (far) assert.ok([...far].every((p) => seats[0].has(p)), 'a flower moved');
});
