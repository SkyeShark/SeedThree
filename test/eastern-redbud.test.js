import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three/webgpu';
import { generate, getSchema } from '../src/api/seedthree.js';
import { exportGLB } from '../src/core/export-glb.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { easternRedbud } from '../src/species/eastern-redbud.js';
import { SPECIES } from '../src/species/index.js';

const assets = fileURLToPath(new URL('../assets/', import.meta.url));
const middle = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const degrees = (radians) => (radians * 180) / Math.PI;
const grow = (seed) => generateSkeleton(easternRedbud.params, new Rng(`${easternRedbud.name}:${seed}`)).stems;
const pile = (tree, name, lod = 0) => {
  let found = null;
  tree.group.levels[lod].object.traverse((object) => { if (object.isInstancedMesh && object.name === name) found = object; });
  return found;
};
// The wood a spur sits on: up past the short shoots it stands on itself.
const bearer = (spur, byId) => {
  let stem = byId.get(spur.parentId);
  while (stem.level > 0 && stem.length < 0.25) stem = byId.get(stem.parentId);
  return stem;
};

// GLTFExporter's binary path needs FileReader (absent in Node).
globalThis.FileReader ??= class {
  constructor() { this.heard = {}; this.result = null; }
  addEventListener(type, fn) { (this.heard[type] ||= []).push(fn); }
  removeEventListener() {}
  done(result) { this.result = result; for (const type of ['load', 'loadend']) { const event = { target: this, type }; this[`on${type}`]?.(event); for (const fn of this.heard[type] ?? []) fn(event); } }
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((bytes) => this.done(bytes)); }
  readAsDataURL(blob) { blob.arrayBuffer().then((bytes) => this.done(`data:${blob.type};base64,${Buffer.from(bytes).toString('base64')}`)); }
};

test('eastern redbud is registered and owns its leaf atlas, bark and pods', () => {
  assert.equal(SPECIES.easternRedbud, easternRedbud);
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${assets}leaves/eastern_redbud_atlas_${map}.png`), map);
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${assets}bark/eastern_redbud_${map}.png`), map);
  const mesh = readFileSync(`${assets}fruits/${easternRedbud.fruit.mesh}`);
  assert.equal(mesh.subarray(0, 4).toString('ascii'), 'glTF');
  const report = JSON.parse(readFileSync(`${assets}fruits/${easternRedbud.fruit.mesh.replace('.glb', '.json')}`, 'utf8'));
  assert.ok(report.triangles < 130, `a bunch of pods: ${report.triangles} triangles`);
  assert.ok(Math.max(...report.dimensionsMeters) > 0.06 && Math.max(...report.dimensionsMeters) < 0.1, 'pods at their real size');
});

test('redbud divides low into a few leaning stems under a crown broader than high', () => {
  for (const seed of [1, 2, 7, 13, 31]) {
    const stems = grow(seed), bole = stems.find((stem) => stem.role === 'sharedBole'), leaders = stems.filter((stem) => stem.role === 'trunkLeader');
    const top = Math.max(...stems.flatMap((stem) => stem.points.map((point) => point.y)));
    assert.ok(bole.points.at(-1).y / top > 0.09 && bole.points.at(-1).y / top < 0.18, `low fork seed ${seed}`);
    assert.ok(leaders.length >= 3 && leaders.length <= 5, `a few stems seed ${seed}`);
    const leans = leaders.map((stem) => { const way = stem.points.at(-1).clone().sub(stem.points[0]); return degrees(Math.acos(way.y / way.length())); });
    assert.ok(Math.min(...leans) > 10 && Math.max(...leans) < 52 && middle(leans) > 20, `leaning stems seed ${seed}: ${leans.map(Math.round)}`);

    const { stats } = generate({ species: 'easternRedbud', seed });
    const { heightMeters, widthMeters, depthMeters } = stats.summary;
    assert.ok(heightMeters > 5 && heightMeters < 9, `small tree seed ${seed}: ${heightMeters}`);
    const spread = Math.max(widthMeters, depthMeters) / heightMeters;
    assert.ok(spread > 1.05 && spread < 1.7, `broad crown seed ${seed}: ${spread}`);
    const [lod0, lod1, lod2] = stats.perLod.map((lod) => lod.triangles);
    assert.ok(lod0 > 60000 && lod0 < 100000, `LOD0 seed ${seed}: ${lod0}`);
    assert.ok(lod1 < lod0 * 0.6 && lod2 < lod0 * 0.3, `lighter levels seed ${seed}: ${lod1 / lod0}, ${lod2 / lod0}`);
  }
});

test('redbud leaves are life-size hearts on long stalks, in two ranks, hanging', () => {
  const tree = generate({ species: 'easternRedbud', seed: 3 }), leaves = pile(tree, 'foliage');
  const matrix = new Matrix4(), base = new Vector3(), scale = new Vector3(), turn = new Quaternion(), blades = [], drops = [];
  for (let i = 0; i < leaves.count; i++) {
    leaves.getMatrixAt(i, matrix);
    matrix.decompose(base, turn, scale);
    blades.push(scale.x); // the card is as wide as its blade
    drops.push(degrees(Math.asin(-new Vector3(0, 1, 0).applyQuaternion(turn).y)));
  }
  assert.ok(Math.min(...blades) > 0.07 && Math.max(...blades) < 0.145, `blades ${Math.min(...blades)} to ${Math.max(...blades)} m across`);
  assert.ok(middle(drops) > 20 && middle(drops) < 65, `hanging by ${middle(drops)} degrees`);
});

test('redbud keeps spurs on its old wood: on limbs and on the stems, none with more than a leaf', () => {
  for (const seed of [1, 2, 7, 13, 31]) {
    const stems = grow(seed), byId = new Map(stems.map((stem) => [stem.id, stem]));
    const spurs = stems.filter((stem) => stem.level === stem.maxLevel && stem.length < 0.09), on = [0, 0, 0];
    for (const spur of spurs) on[bearer(spur, byId).level]++;
    assert.ok(on[0] >= 4, `spurs on the stems seed ${seed}: ${on[0]}`);
    assert.ok(on[1] >= 50, `spurs on the limbs seed ${seed}: ${on[1]}`);
  }
  const leaves = pile(generate({ species: 'easternRedbud', seed: 1 }), 'foliage'), stems = grow(1), shoots = stems.filter((stem) => stem.level === stem.maxLevel), count = shoots.map(() => 0);
  for (let i = 0; i < leaves.count; i++) count[leaves.geometry.userData.stemOf[i]]++;
  shoots.forEach((stem, i) => { if (stem.length < 0.05) assert.ok(count[i] <= 2, `${count[i]} leaves on a spur of ${stem.length} m`); });
});

test('redbud flowers on request: no leaves, no pods, clusters along the wood of every order', () => {
  const control = getSchema('easternRedbud').shape.find((entry) => entry.key === 'flowers');
  assert.equal(control.default, 0); // summer by default
  const shaped = (flowers) => applySpeciesControls(easternRedbud, { ...controlsFromSpecies(easternRedbud), flowers });
  assert.ok(shaped(0).fruit.maxCount > 0);
  assert.equal(shaped(1).fruit, null);
  assert.notDeepEqual(shaped(1).foliage.leafUV, shaped(0).foliage.leafUV);

  const at = (controls) => generate({ species: 'easternRedbud', seed: 1, controls });
  const summer = at({}), spring = at({ flowers: 1 });
  assert.equal(pile(summer, 'accent0'), null);
  assert.equal(spring.group.userData.tipCount, summer.group.userData.tipCount); // the same tree
  const clusters = ['foliage', 'accent0', 'accent1'].map((name) => pile(spring, name));
  assert.ok(clusters.reduce((sum, mesh) => sum + mesh.count, 0) > 8000);

  // some of them sit on the stems themselves, above the fork and right at the bark
  const stems = grow(1), leaders = stems.filter((stem) => stem.role === 'trunkLeader'), byId = new Map(stems.map((stem) => [stem.id, stem]));
  const shoots = stems.filter((stem) => stem.level === stem.maxLevel), onStem = new Set();
  for (let i = 0; i < clusters[0].count; i++) {
    const shoot = shoots[clusters[0].geometry.userData.stemOf[i]];
    if (shoot.length < 0.09 && bearer(shoot, byId).level === 0) onStem.add(shoot.id);
  }
  assert.ok(onStem.size >= 4, `clusters on the stems: ${onStem.size}`);
  for (const id of onStem) {
    const seat = byId.get(id).points[0];
    assert.ok(Math.min(...leaders.flatMap((stem) => stem.points.map((point) => point.distanceTo(seat)))) < 0.25, 'at the bark');
  }

  // the leaf dials leave a cluster's pose alone, the size dial does not
  const dialled = at({ flowers: 1, leafAngle: 10, leafStart: 0.4, leafSizeVar: 0.9, leafQuads: 1 });
  assert.deepEqual(Array.from(pile(dialled, 'foliage').instanceMatrix.array), Array.from(clusters[0].instanceMatrix.array));
  const small = at({ flowers: 1, leafSize: 0.07 }), size = (mesh) => new Vector3().setFromMatrixScale(new Matrix4().fromArray(mesh.instanceMatrix.array)).y;
  assert.ok(Math.abs(size(pile(small, 'foliage')) / size(clusters[0]) - 0.5) < 1e-6);
});

test('redbud dials say what they do: the height is the tree\'s', () => {
  const dial = (key) => getSchema('easternRedbud').shape.find((entry) => entry.key === key);
  assert.equal(dial('height').default, 7);
  for (const key of ['height', 'levels', 'branchDensity', 'leafSize', 'leavesPerBranch']) {
    const { default: value, min, max } = dial(key);
    assert.ok(value >= min && value <= max, `${key}: ${value} within ${min} to ${max}`);
  }
  const heights = [1, 2, 3, 4, 5, 6].map((seed) => generate({ species: 'easternRedbud', seed }).stats.summary.heightMeters);
  const mean = heights.reduce((sum, value) => sum + value, 0) / heights.length;
  assert.ok(Math.abs(mean - 7) < 0.7, `mean height ${mean}`);
});

test('redbud exports one leaves primitive in bloom', async () => {
  const { group } = generate({ species: 'easternRedbud', seed: 2, controls: { flowers: 1 } });
  const plain = new Map(); // stand-ins that keep which meshes share a material (the placeholder textures need a canvas)
  group.traverse((object) => {
    if (!object.isMesh) return;
    if (!plain.has(object.material)) plain.set(object.material, new MeshStandardMaterial());
    object.material = plain.get(object.material);
  });
  const file = await exportGLB(group), length = new DataView(file).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, length)));
  const leaves = json.nodes.find((node) => node.name === `${group.levels[0].object.name}_leaves`);
  assert.equal(json.meshes[leaves.mesh].primitives.length, 1);
});
