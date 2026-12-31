// Northern spicebush: a fan of stems and whips from one foot, wider than high and bare within; whole shoots with their leaves at life
// size; bunches of berries along last year's twigs, green or red; in spring flowers on the bare twigs instead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BoxGeometry, Line3, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu';
import { generate, getSchema, placeholderAssets } from '../src/api/seedthree.js';
import { prepareFruitGeometry } from '../src/core/fruit.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';
import { spicebush } from '../src/species/spicebush.js';
import { SPECIES } from '../src/species/index.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = (path) => JSON.parse(readFileSync(root + path, 'utf8'));
const berries = json('assets/fruits/spicebush_berries.json');
const shaped = (controls) => applySpeciesControls(spicebush, { ...controlsFromSpecies(spicebush), ...controls });
const piles = (level) => { const out = []; level.object.traverse((o) => { if (o.isInstancedMesh && o.count && o.name !== 'fruit') out.push(o); }); return out; };
const count = (level) => piles(level).reduce((sum, pile) => sum + pile.count, 0);
// Every card of a pile, as { base, along (its length), up (how level its face lies: 1 as level as its slant allows) }.
const cards = (pile) => Array.from({ length: pile.count }, (_, i) => {
  const [along, face, base] = [4, 8, 12].map((k) => new Vector3().fromArray(pile.instanceMatrix.array, i * 16 + k)), length = along.length();
  return { base, length, up: Math.abs(face.y) / face.length() / Math.max(1e-6, Math.hypot(along.x, along.z) / length) };
});
// How far a point is from the bark of the nearest of these stems (m; below 0: in the wood), and how thick that stem is there.
const nearest = (point, stems) => {
  let best = { off: Infinity }; const on = new Vector3();
  for (const { points, radii } of stems) for (let i = 1; i < points.length; i++) {
    const axis = new Line3(points[i - 1], points[i]), t = axis.closestPointToPointParameter(point, true), radius = radii[i - 1] + (radii[i] - radii[i - 1]) * t, off = axis.at(t, on).distanceTo(point) - radius;
    if (off < best.off) best = { off, radius };
  }
  return best;
};
const bearing = (seed, state) => {
  const assets = placeholderAssets('spicebush'), [x, z, y] = berries.dimensionsMeters;
  assets.fruitGeo = prepareFruitGeometry(new BoxGeometry(x, y, z)); assets.fruitMat = new MeshStandardNodeMaterial();
  const { group } = generate({ species: 'spicebush', seed, assets, controls: { berries: state } });
  const places = group.levels.map(({ object }) => { const mesh = object.userData.fruitMesh; return Array.from({ length: mesh?.count ?? 0 }, (_, i) => new Vector3().fromArray(mesh.instanceMatrix.array, i * 16 + 12)); });
  const first = group.levels[0].object.userData.fruitMesh; // how far each bunch leans from straight down (degrees)
  const leans = Array.from({ length: first?.count ?? 0 }, (_, i) => (new Vector3().fromArray(first.instanceMatrix.array, i * 16 + 4).angleTo(new Vector3(0, 1, 0)) * 180) / Math.PI).sort((a, b) => a - b);
  return { stems: group.userData.stems, places, leans, uv: first?.geometry.attributes.uv, own: assets.fruitGeo.attributes.uv };
};

test('spicebush is registered and owns its leaves, flowers, bark and berries, all from free photographs', () => {
  assert.equal(SPECIES.spicebush, spicebush);
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/spicebush_atlas_${map}.png`), map);
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/spicebush_${map}.png`), map);
  for (const piece of ['shoot_a', 'shoot_b', 'shoot_c', 'leaf', 'leaf_b', 'flowers_a', 'flowers_b', 'bark']) {
    const { species, source } = json(`scripts/texture/recipes/spicebush_${piece}.json`);
    assert.equal(species, 'Lindera benzoin', piece);
    assert.equal(source.license, 'CC0', piece);
  }
  assert.equal(readFileSync(`${root}assets/fruits/${spicebush.fruit.mesh}`).subarray(0, 4).toString('ascii'), 'glTF');
  assert.ok(berries.triangles <= 160, `a bunch of ${berries.triangles} triangles`);
  assert.ok(Math.max(...berries.dimensionsMeters) > 0.016 && Math.max(...berries.dimensionsMeters) < 0.025, 'berries at their real size');
});

test('spicebushes differ in size, stems and spread, within what the real ones do', () => {
  const all = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => generate({ species: 'spicebush', seed })), high = all.map(({ stats }) => stats.summary.heightMeters), feet = all.map(({ group }) => group.userData.stems.filter((s) => s.points[0].y < 0.01).length);
  assert.ok(Math.min(...high) > 1.7 && Math.max(...high) < 3.6 && Math.max(...high) - Math.min(...high) > 0.4, `${high.map((h) => h.toFixed(2))} m`); assert.ok(new Set(feet).size > 3, `${feet} stems and whips`);
});

test('spicebush is a fan of stems from one foot, wider than high, leafy at its ends only', () => {
  for (const seed of [1, 2, 3, 7, 31]) {
    const { group, stats } = generate({ species: 'spicebush', seed, controls: { unlike: 0 } }), // (the middle plant)
          { stems } = group.userData, { heightMeters: height, widthMeters, depthMeters } = stats.summary;
    assert.ok(height > 2.5 && height < 3.05, `height seed ${seed}: ${height}`);
    const spread = Math.max(widthMeters, depthMeters) / height;
    assert.ok(spread > 1.25 && spread < 1.95, `spread seed ${seed}: ${spread}`);
    const feet = stems.filter((stem) => stem.points[0].y < 0.01), thick = feet.map((stem) => stem.radii[1] * 2).sort((a, b) => b - a);
    assert.equal(feet.length, 22); // ten stems, thick and thin, and a dozen whips between them
    assert.ok(feet.every(({ points: [foot] }) => Math.hypot(foot.x, foot.z) < 0.2), `one foot seed ${seed}`);
    assert.ok(thick[0] < 0.08 && thick[9] > 0.02 && thick[0] > thick[9] * 1.3 && thick[10] < 0.013, `stems and whips seed ${seed}: ${thick.map((d) => (d * 1000).toFixed(0))} mm`);
    const shoots = piles(group.levels[0]).flatMap(cards), low = shoots.map(({ base }) => base.y).sort((a, b) => a - b);
    assert.ok(low[Math.floor(low.length * 0.03)] > 0.6, `bare below seed ${seed}: ${low[Math.floor(low.length * 0.03)]}`);
    const wood = shoots.filter((_, i) => i % 11 === 0).map(({ base }) => nearest(base, stems).radius * 2).sort((a, b) => a - b);
    assert.ok(wood[Math.floor(wood.length * 0.9)] < 0.0105 && wood.at(-1) < 0.024, `wood over a centimetre is bare, but for a tuft here and there, seed ${seed}: ${wood[Math.floor(wood.length * 0.9)]}`);
    const [lod0, lod1, lod2] = stats.perLod.map((lod) => lod.triangles);
    assert.ok(lod0 > 11000 && lod0 < 27000, `LOD0 seed ${seed}: ${lod0}`);
    assert.ok(lod1 < lod0 * 0.87 && lod2 < lod0 * 0.7, `lighter levels seed ${seed}: ${lod1 / lod0}, ${lod2 / lod0}`);
  }
});

test('spicebush wears whole shoots at life size, turned toward the sky, every one of them at the second level too', () => {
  const real = [0.282, 0.245, 0.285, 0.116, 0.135], { pictures } = spicebush.foliage, { group } = generate({ species: 'spicebush', seed: 2 }), near = piles(group.levels[0]), sizes = [], faces = [];
  assert.equal(pictures.length, real.length);
  for (const { uv: [u0, v0, u1, v1], widthRatio } of pictures) assert.ok(Math.abs((u1 - u0) / (v1 - v0) / widthRatio - 1) < 0.01, 'unstretched');
  for (const pile of near) {
    const u0 = Math.min(...pile.geometry.attributes.uv.array.filter((_, i) => i % 2 === 0)), k = pictures.findIndex(({ uv }) => Math.abs(uv[0] - u0) < 1e-4);
    for (const { length, up } of cards(pile)) { sizes.push(length / real[k]); faces.push(up); }
  }
  for (const list of [sizes, faces]) list.sort((a, b) => a - b);
  const at = (list, share) => list[Math.floor(share * (list.length - 1))];
  assert.ok(at(sizes, 0.5) > 0.8 && at(sizes, 0.5) < 1.05 && at(sizes, 0) > 0.55 && at(sizes, 0.95) < 1.25, `against life size: ${[0, 0.5, 0.95].map((s) => at(sizes, s).toFixed(2))}`);
  assert.ok(at(faces, 0.5) > 0.8, `faces up: ${at(faces, 0.5)}`);
  assert.equal(count(group.levels[1]), count(group.levels[0]));
  assert.ok(count(group.levels[2]) > count(group.levels[0]) * 0.85);
});

test('spicebush bears its berries along last year\'s twigs: green in June, red in September, the farther levels bear them in the same places', () => {
  const control = getSchema('spicebush').shape.find(({ key }) => key === 'berries');
  assert.equal(control.default, 1);
  assert.deepEqual(Object.values(control.options), [0, 1, 2]);
  for (const seed of [1, 7]) for (const state of [1, 2]) {
    const { stems, places: [near, far, last], leans, uv, own } = bearing(seed, state), twigs = stems.filter((stem) => stem.terminal);
    assert.ok(near.length > 70 && near.length < 160, `${near.length} bunches`);
    assert.ok(leans[leans.length >> 1] > 30 && leans.at(-1) < 90, `off the twig to every side, not hanging: ${leans[leans.length >> 1]}, ${leans.at(-1)}`);
    for (const place of near) { const { off, radius } = nearest(place, twigs); assert.ok(off > -0.004 && off < 0.0005 && radius < 0.0065, `on a twig: ${off}, ${radius}`); }
    assert.ok(far.length > near.length * 0.6 && far.length <= near.length && last.length > 20 && last.length <= near.length / 2 + 1, `${near.length}, ${far.length}, ${last.length}`);
    for (const place of [...far, ...last]) assert.ok(near.some((other) => other.distanceTo(place) < 0.02), 'where the near level has it');
    for (let i = 0; i < uv.count; i++) assert.ok(Math.abs(uv.getX(i) - own.getX(i) - (state === 2 ? 0.5 : 0)) < 1e-6 && uv.getY(i) === own.getY(i), 'the skin of its season');
  }
  assert.deepEqual(bearing(1, 0).places.map((list) => list.length), [0, 0, 0]);
  assert.equal(shaped({ berries: 0 }).fruit.mesh, shaped({ berries: 2 }).fruit.mesh); // (the mesh loads with the species: no reload)
});

test('spicebush flowers before its leaves: bare twigs and clusters of flowers, neither leaves nor berries', () => {
  assert.equal(getSchema('spicebush').shape.find(({ key }) => key === 'flowers').default, 0);
  const bloom = shaped({ flowers: 1, berries: 2 }), leaves = spicebush.foliage.pictures.map(({ uv }) => uv[0]);
  assert.equal(bloom.fruit.maxCount, 0);
  assert.ok(bloom.foliage.pictures.every(({ uv }) => uv[3] < 0.41 && uv[2] < 0.29), 'from the flowers\' corner of the atlas');
  const [plain, flowering] = [0, 1].map((flowers) => generate({ species: 'spicebush', seed: 2, controls: { flowers } }).group);
  assert.ok(count(flowering.levels[0]) > count(plain.levels[0]) * 1.8, 'last year\'s twigs, and single clusters between them');
  assert.equal(count(flowering.levels[1]), count(flowering.levels[0]));
  assert.deepEqual(spicebush.foliage.pictures.map(({ uv }) => uv[0]), leaves); // the preset itself is left as it was
});
