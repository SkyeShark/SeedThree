import test from 'node:test';
import assert from 'node:assert/strict';

import { generate, SPECIES } from '../src/api/seedthree.js';
import { stableStemSubset } from '../src/core/branch-cards.js';
import { exportedLevels } from '../src/core/export-glb.js';
import { OUT_OF_SIGHT, PHONE_NEAR, setLodDistances, trianglesOf } from '../src/core/lod-distances.js';

test('stable stem subsets are exact, ordered, and nested', () => {
  const stems = Array.from({ length: 100 }, (_, id) => ({ id }));
  const full = stableStemSubset(stems, 1);
  const mid = stableStemSubset(stems, 0.5);
  const far = stableStemSubset(stems, 0.18);
  assert.equal(full.length, 100);
  assert.equal(mid.length, 50);
  assert.equal(far.length, 18);
  assert.deepEqual(full, stems);
  assert.ok(mid.every((stem, index, array) => index === 0 || array[index - 1].id < stem.id));
  const midSet = new Set(mid);
  assert.ok(far.every((stem) => midSet.has(stem)));
});

const name = (l) => l.object.userData.lodName, shown = (group) => group.levels.filter((l) => !l.object.userData.hiddenInApp), at = { lod1Dist: 40, lod2Dist: 80 };

test('a phone goes without the full plant only where that is too heavy, and then stands before real leaves: all it can draw', () => {
  for (const species of Object.keys(SPECIES)) {
    const desk = generate({ species, seed: 2, lod: at }).group, phone = generate({ species, seed: 2, lod: { ...at, mobileTarget: true } }).group;
    const full = trianglesOf(desk.levels.find((l) => name(l) === 'LOD0').object), list = shown(phone), near = trianglesOf(list[0].object);
    assert.equal(list[0].distance, 0, species);
    if (full <= PHONE_NEAR) {
      assert.deepEqual(list.map((l) => [name(l), l.distance, trianglesOf(l.object)]), shown(desk).map((l) => [name(l), l.distance, trianglesOf(l.object)]), `${species}: light enough, the same as on a desk`);
      continue;
    }
    assert.equal(name(list[0]), 'LOD1', species); assert.ok(near < full, species);
    assert.ok(near <= PHONE_NEAR * 1.2 + 500, `${species}: ${near} triangles nearest`);
    assert.ok(near >= Math.min(PHONE_NEAR, trianglesOf(desk.levels.find((l) => name(l) === 'LOD1').object)) * 0.93, `${species}: no poorer than the desk's middle level`);
    if (list[1]) { assert.equal(name(list[1]), 'LOD2', species); assert.equal(list[1].distance, 40, species); }
    assert.equal(phone.levels.find((l) => name(l) === 'LOD0').distance, OUT_OF_SIGHT, species);
  }
});

test('what stands nearest on a phone carries every twig and stands where the full tree does', () => {
  for (const species of ['whiteOak', 'pine', 'floweringDogwood']) {
    const { group } = generate({ species, seed: 1, lod: { ...at, mobileTarget: true } }), wood = (n) => group.levels.find((l) => name(l) === n).object.children.find((m) => m.isMesh && !m.isInstancedMesh).geometry;
    for (const g of [wood('LOD0'), wood('LOD1')]) g.computeBoundingBox();
    const a = wood('LOD0').boundingBox, b = wood('LOD1').boundingBox;
    for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(a.min[k] - b.min[k]) < 0.12 && Math.abs(a.max[k] - b.max[k]) < 0.12, `${species}: the same reach in ${k} (a thin end twig left out would shorten it)`);
  }
});

test('its leaves come first: nearly all of them, and the wood gives way', () => {
  for (const species of ['whiteOak', 'pine', 'easternRedbud', 'americanSycamore', 'princessTree']) {
    const { group } = generate({ species, seed: 3, lod: { ...at, mobileTarget: true } }), leaves = (n) => { let count = 0; group.levels.find((l) => name(l) === n).object.traverse((m) => { if (m.isInstancedMesh && m.name !== 'fruit') count += m.count; }); return count; };
    assert.ok(leaves('LOD1') >= leaves('LOD0') * 0.9, `${species}: ${leaves('LOD1')} of ${leaves('LOD0')}`);
  }
});

test('its limit is a dial', () => {
  const near = (phoneNear) => { const l = shown(generate({ species: 'whiteOak', seed: 1, lod: { ...at, mobileTarget: true, phoneNear } }).group)[0]; return [name(l), trianglesOf(l.object)]; };
  assert.equal(near(120000)[0], 'LOD0'); const [n, count] = near(30000); assert.equal(n, 'LOD1'); assert.ok(count <= 36500, `${count}`);
});

test('distances: a level out of sight stays there whatever the dials say, and the export carries what is shown', () => {
  const { group } = generate({ species: 'whiteOak', seed: 1, lod: { ...at, mobileTarget: true } });
  setLodDistances(group, { lod1Dist: 25, lod2Dist: 60 });
  assert.deepEqual(group.levels.map((l) => [name(l), l.distance]), [['LOD1', 0], ['LOD2', 25], ['LOD0', OUT_OF_SIGHT]]);
  assert.deepEqual(exportedLevels(group).map((l) => [l.name, l.at]), [['White_Oak_LOD0', 0], ['White_Oak_LOD1', 25]]);
  const willow = generate({ species: 'weepingWillow', seed: 1, lod: at }).group; // (its sheets are for the forest)
  assert.deepEqual(exportedLevels(willow).map((l) => [l.name, l.at]), [['Weeping_Willow_LOD0', 0], ['Weeping_Willow_LOD1', 40]]);
});

test('a shrub in full flower keeps within its triangles: the heads deep inside are drawn simpler, the outer ones are not', () => {
  const { group } = generate({ species: 'oleander', seed: 2, lod: at }), heads = (n) => group.levels.find((l) => name(l) === n).object.userData.bloomMesh.geometry;
  assert.ok(trianglesOf(group.levels[0].object) <= 131000); assert.ok(trianglesOf(group.levels[1].object) <= 66000);
  // the outermost tenth of the flowers' points is as dense as it was: some thousand points stand there
  const P = heads('LOD0').getAttribute('position'), mid = [0, 1, 2].map((k) => { let s = 0; for (let i = 0; i < P.count; i++) s += P.getComponent(i, k); return s / P.count; });
  const out = Array.from({ length: P.count }, (_, i) => Math.hypot(P.getX(i) - mid[0], P.getY(i) - mid[1], P.getZ(i) - mid[2])), far = Math.max(...out.filter((_, i) => i % 7 === 0));
  assert.ok(out.filter((d) => d > far * 0.8).length / P.count > 0.08);
});
