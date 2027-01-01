// A phone's levels (src/core/lod-distances.js): every plant has the same three as on a desk, by the same names and from the same distances, each within its triangles and each the same plant.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Color, HalfFloatType, Matrix4, Vector3 } from 'three/webgpu';

import { generate, placeholderAssets, SPECIES } from '../src/api/seedthree.js';
import { bakeCardSets, stableStemSubset } from '../src/core/branch-cards.js';
import { exportedLevels } from '../src/core/export-glb.js';
import { freeFullPlant, FULL, fullPlant, OUT_OF_SIGHT, PHONE_NEAR, PHONE_SPARE, phoneRooms, setLodDistances, trianglesOf } from '../src/core/lod-distances.js';
import { buildTree } from '../src/core/tree.js';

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

const name = (l) => l.object.userData.lodName, shown = (group) => group.levels.filter((l) => !l.object.userData.hiddenInApp), at = { lod1Dist: 40, lod2Dist: 80 }, rooms = phoneRooms(), level = (group, n) => group.levels.find((l) => name(l) === n)?.object;
const phoneOf = (species, seed, more = {}) => generate({ species, seed, lod: { ...at, mobileTarget: true, ...more } }).group, deskOf = (species, seed) => generate({ species, seed, lod: at }).group;

test('every plant has its levels by the names and from the distances of a desk, each within its triangles and lighter than the one before', () => {
  for (const species of Object.keys(SPECIES)) {
    const desk = deskOf(species, 2), phone = phoneOf(species, 2), from = shown(desk), list = shown(phone), full = trianglesOf(level(desk, 'LOD0')), model = level(phone, FULL);
    assert.deepEqual(list.map((l) => [name(l), l.distance]), from.map((l) => [name(l), l.distance]), species);
    assert.deepEqual(list.map(name), species === 'weepingWillow' ? ['LOD0', 'LOD1'] : ['LOD0', 'LOD1', 'LOD2'], species);
    for (const [i, { object }] of list.entries()) {
      const own = trianglesOf(object), desks = trianglesOf(from[i].object), limit = rooms[i] * PHONE_SPARE;
      assert.ok(own <= Math.min(desks, rooms[i] * (i ? 1.21 : 1.51)), `${species} LOD${i}: ${own} triangles, ${desks} on a desk`);
      if (desks <= limit && !model) assert.equal(own, desks, `${species} LOD${i}: light enough, the same as on a desk`);
      if (i && own > 2000) assert.ok(own <= trianglesOf(list[i - 1].object) * (desks > limit ? 0.8 : 1), `${species} LOD${i}: lighter than the one before`);
    }
    // the full plant stays beside them where it is too heavy, out of sight, as the far picture's model
    assert.ok(model ? full > rooms[0] * PHONE_SPARE : full <= rooms[0] * 1.5 * PHONE_SPARE, species); assert.equal(trianglesOf(fullPlant(phone)), full, species);
    if (model) { const l = phone.levels.at(-1); assert.equal(l.object, model); assert.equal(l.distance, OUT_OF_SIGHT); assert.equal(model.userData.hiddenInApp, true); }
  }
});

test('what stands nearest on a phone reaches as far as the full plant', () => {
  for (const species of Object.keys(SPECIES)) {
    const group = phoneOf(species, 1); if (!level(group, FULL)) continue;
    const a = new Box3().setFromObject(level(group, FULL)), b = new Box3().setFromObject(level(group, 'LOD0')), size = a.getSize(new Vector3()), slack = 0.06 * Math.max(size.x, size.y, size.z);
    for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(a.min[k] - b.min[k]) < slack && Math.abs(a.max[k] - b.max[k]) < slack, `${species}: the same reach in ${k}: ${a.min[k].toFixed(2)}..${a.max[k].toFixed(2)}, ${b.min[k].toFixed(2)}..${b.max[k].toFixed(2)}`);
  }
});

/** Where the leaves of a level are anchored. */
function leavesOf(object) {
  const out = [], m = new Matrix4(); object.traverse((o) => { if (o.isInstancedMesh && o.name !== 'fruit' && !/^cards/.test(o.name)) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); out.push(new Vector3().setFromMatrixPosition(m)); } }); return out;
}

test('its outline is drawn by real leaves, each where it is on the full plant', () => {
  for (const species of ['whiteOak', 'englishOak', 'commonLime', 'pine', 'easternRedbud', 'americanSycamore', 'rhododendron', 'boxwood']) {
    const group = phoneOf(species, 3), all = leavesOf(level(group, FULL)), own = leavesOf(level(group, 'LOD0')), key = (p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}`, kept = new Set(own.map(key)), mid = all.reduce((a, p) => a.add(p), new Vector3()).divideScalar(all.length); let there = 0, looked = 0;
    for (let el = -1; el <= 4; el++) for (let az = 0; az < 12; az++) { // (the farthest leaf in each of so many directions)
      const e = el * 0.35, d = new Vector3(Math.cos(e) * Math.cos(az / 12 * 2 * Math.PI), Math.sin(e), Math.cos(e) * Math.sin(az / 12 * 2 * Math.PI)); let far = null, most = -Infinity; for (const p of all) { const v = p.clone().sub(mid).dot(d); if (v > most) { most = v; far = p; } } looked++; if (kept.has(key(far))) there++;
    }
    assert.ok(there >= looked * 0.9, `${species}: ${there} of ${looked}`);
  }
});

test('its limit is a dial, from 5,000 triangles to 60,000, and the other levels go with it', () => {
  for (const species of ['whiteOak', 'englishOak', 'weepingWillow', 'datePalm', 'californiaFanPalm', 'rhododendron', 'pokeweed', 'saguaro', 'joshuaTree', 'centuryPlant', 'flyAgaric']) for (const phoneNear of [5000, 60000]) {
    const limits = phoneRooms(phoneNear), list = shown(phoneOf(species, 1, { phoneNear })); assert.deepEqual(list.map(name), species === 'weepingWillow' ? ['LOD0', 'LOD1'] : ['LOD0', 'LOD1', 'LOD2'], species);
    // (so few are not enough for the ribs of a palm far off: there a level may have some more, if it is lighter than the one before)
    for (const [i, { object }] of list.entries()) { const own = trianglesOf(object); assert.ok(own <= limits[i] * (phoneNear > 5000 ? 1.25 : i ? 4 : 1.55) && (!i || own < trianglesOf(list[i - 1].object)), `${species} at ${phoneNear}, LOD${i}: ${own}`); }
  }
  const near = (phoneNear) => phoneOf('whiteOak', 1, { phoneNear }), big = near(70000); assert.ok(!level(big, FULL), 'light enough for that'); assert.equal(trianglesOf(level(big, 'LOD0')), trianglesOf(level(deskOf('whiteOak', 1), 'LOD0')));
  assert.ok(trianglesOf(level(near(60000), 'LOD0')) > 40000, 'a dial turned up is used');
});

test('distances: a plant out of sight stays there whatever the dials say, and the export carries what is shown', () => {
  const group = phoneOf('whiteOak', 1); setLodDistances(group, { lod1Dist: 25, lod2Dist: 60 });
  assert.deepEqual(group.levels.map((l) => [name(l), l.distance]), [['LOD0', 0], ['LOD1', 25], ['LOD2', 60], [FULL, OUT_OF_SIGHT]]);
  assert.deepEqual(exportedLevels(group).map((l) => [l.name, l.at]), [['White_Oak_LOD0', 0], ['White_Oak_LOD1', 25], ['White_Oak_LOD2', 60]]);
  const sheets = [deskOf, phoneOf].map((grow) => trianglesOf(level(grow('weepingWillow', 1), 'LOD2'))); assert.ok(sheets[1] < sheets[0] && sheets[1] <= rooms[2] * 1.2, `${sheets}`);
  for (const grow of [deskOf, phoneOf]) { // (its sheets are for the forest, and the lighter ones for a phone's)
    const willow = grow('weepingWillow', 1); assert.deepEqual(exportedLevels(willow).map((l) => [l.name, l.at]), [['Weeping_Willow_LOD0', 0], ['Weeping_Willow_LOD1', 40]]); assert.equal(level(willow, 'LOD2').userData.hiddenInApp, true);
  }
  // once the far picture is taken the full plant leaves the graphics card
  let freed = 0, all = 0; const model = level(group, FULL); model.traverse((m) => { if (m.geometry) { all++; m.geometry.addEventListener('dispose', () => freed++); } }); freeFullPlant(group); assert.ok(all && freed === all);
});

test('the report names a phone\'s levels as it does a desk\'s, and the full plant apart', () => {
  const { stats } = generate({ species: 'whiteOak', seed: 1, lod: { ...at, mobileTarget: true } }), desk = generate({ species: 'whiteOak', seed: 1, lod: at }).stats;
  assert.deepEqual(stats.perLod.map((l) => [l.name, l.hiddenInApp]), [['LOD0', false], ['LOD1', false], ['LOD2', false]]); assert.equal(stats.summary.lodCount, 3);
  assert.ok(stats.summary.lod0Triangles <= PHONE_NEAR * 1.2); assert.equal(stats.summary.fullTriangles, desk.summary.lod0Triangles); assert.equal(desk.summary.fullTriangles, undefined);
});

/** A renderer that draws nothing: pictures of twigs have their sizes and places, and stay blank. */
const blind = {
  rt: null, autoClear: true, getRenderTarget() { return this.rt; }, setRenderTarget(rt) { this.rt = rt; }, getClearColor: (c) => (c ?? new Color()).set(0), getClearAlpha: () => 0, setClearColor() {}, render() {}, clear() {},
  async readRenderTargetPixelsAsync({ texture }, x, y, w, h) { const half = texture.type === HalfFloatType, n = Math.ceil((w * (half ? 8 : 4)) / 256) * 256 * h; return half ? new Uint16Array(n / 2) : new Uint8Array(n); },
};

test('with the pictures of its twigs a crown goes on inside: what has no leaves of its own wears them, and the same triangles are enough', async () => {
  for (const species of ['commonLime', 'whiteOak', 'paperBirch', 'rhododendron', 'hydrangea']) {
    const assets = placeholderAssets(species), { shaped } = generate({ species, seed: 1, assets }), branchCards = await bakeCardSets(blind, shaped, assets, { size: 64, phone: true }), grow = (mobileTarget) => buildTree(shaped, 1, assets, { ...at, mobileTarget, branchCards }).group;
    const phone = grow(true), list = shown(phone); assert.deepEqual(list.map(name), ['LOD0', 'LOD1', 'LOD2'], species); let pictures = 0;
    for (const [i, { object }] of list.entries()) { assert.ok(trianglesOf(object) <= rooms[i] * 1.2, `${species} LOD${i}: ${trianglesOf(object)}`); object.traverse((m) => { if (m.isMesh && (/^cards/.test(m.name) || /_bloomcards$/.test(m.name))) pictures++; }); }
    assert.ok(pictures, `${species}: pictures on it`);
  }
});

test('a shrub in full flower keeps within its triangles: the heads deep inside are drawn simpler, the outer ones are not', () => {
  const group = deskOf('oleander', 2), heads = (n) => level(group, n).userData.bloomMesh.geometry;
  assert.ok(trianglesOf(group.levels[0].object) <= 131000); assert.ok(trianglesOf(group.levels[1].object) <= 66000);
  // the outermost tenth of the flowers' points is as dense as it was: some thousand points stand there
  const P = heads('LOD0').getAttribute('position'), mid = [0, 1, 2].map((k) => { let s = 0; for (let i = 0; i < P.count; i++) s += P.getComponent(i, k); return s / P.count; });
  const out = Array.from({ length: P.count }, (_, i) => Math.hypot(P.getX(i) - mid[0], P.getY(i) - mid[1], P.getZ(i) - mid[2])), far = Math.max(...out.filter((_, i) => i % 7 === 0));
  assert.ok(out.filter((d) => d > far * 0.8).length / P.count > 0.08);
});
