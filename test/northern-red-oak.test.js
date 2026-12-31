import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three/webgpu';
import { generate } from '../src/api/seedthree.js';
import { exportGLB } from '../src/core/export-glb.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { northernRedOak } from '../src/species/northern-red-oak.js';
import { SPECIES } from '../src/species/index.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const degrees = (radians) => (radians * 180) / Math.PI;

// GLTFExporter's binary path needs FileReader (absent in Node).
globalThis.FileReader ??= class {
  constructor() { this.heard = {}; this.result = null; }
  addEventListener(type, fn) { (this.heard[type] ||= []).push(fn); }
  removeEventListener() {}
  done(result) { this.result = result; for (const type of ['load', 'loadend']) { const event = { target: this, type }; this[`on${type}`]?.(event); for (const fn of this.heard[type] ?? []) fn(event); } }
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((bytes) => this.done(bytes)); }
  readAsDataURL(blob) { blob.arrayBuffer().then((bytes) => this.done(`data:${blob.type};base64,${Buffer.from(bytes).toString('base64')}`)); }
};

test('northern red oak is registered and owns its leaves and bark, cut from free photographs', () => {
  assert.equal(SPECIES.northernRedOak, northernRedOak);
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/northern_red_oak_atlas_${map}.png`), map);
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/northern_red_oak_${map}.png`), map);
  for (const piece of ['bunch', 'leaf', 'bark']) {
    const recipe = JSON.parse(readFileSync(`${root}scripts/texture/recipes/northern_red_oak_${piece}.json`, 'utf8'));
    assert.equal(recipe.species, 'Quercus rubra', piece);
    assert.equal(recipe.source.license, 'CC0', piece);
  }
});

test('northern red oak is a big tree: one straight trunk into a round crown, low limbs spreading, upper ones climbing', () => {
  for (const seed of [1, 2, 7, 13, 31]) {
    const { stems } = generateSkeleton(northernRedOak.params, new Rng(`${northernRedOak.name}:${seed}`));
    assert.equal(stems.filter((stem) => stem.level === 0).length, 1);
    const top = stems[0].points.at(-1);
    assert.ok(Math.hypot(top.x, top.z) < top.y * 0.08, `straight trunk seed ${seed}`);

    const rise = (stem) => degrees(Math.asin((stem.points.at(-1).y - stem.points[0].y) / stem.points[0].distanceTo(stem.points.at(-1))));
    const limbs = stems.filter((stem) => stem.level === 1).sort((a, b) => a.points[0].y - b.points[0].y);
    const quarter = limbs.length / 4, low = average(limbs.slice(0, quarter).map(rise)), high = average(limbs.slice(-quarter).map(rise));
    assert.ok(low > 12 && low < 36, `spreading low limbs seed ${seed}: ${low}`);
    assert.ok(high > low + 15, `climbing upper limbs seed ${seed}: ${high}`);

    const { stats } = generate({ species: 'northernRedOak', seed });
    const { heightMeters, widthMeters, depthMeters } = stats.summary;
    assert.ok(heightMeters > 20 && heightMeters < 28, `height seed ${seed}: ${heightMeters}`);
    const spread = Math.max(widthMeters, depthMeters) / heightMeters;
    assert.ok(spread > 0.78 && spread < 1.05, `almost as wide as tall seed ${seed}: ${spread}`);

    // round: widest about its middle, closed above, not drawn out to a point
    const reach = (from, to) => Math.max(...stems.filter((stem) => stem.level > 0).flatMap((stem) => stem.points)
      .filter((p) => p.y >= from * heightMeters && p.y < to * heightMeters).map((p) => Math.hypot(p.x, p.z)));
    const middle = reach(0.45, 0.7), crown = reach(0.9, 1);
    assert.ok(reach(0.2, 0.45) > middle * 0.75 && crown > middle * 0.35 && crown < middle * 0.8, `round crown seed ${seed}: ${crown / middle}`);

    const [lod0, lod1, lod2] = stats.perLod.map((lod) => lod.triangles);
    assert.ok(lod0 > 45000 && lod0 < 100000, `LOD0 seed ${seed}: ${lod0}`);
    assert.ok(lod1 < lod0 * 0.65 && lod2 < lod0 * 0.45, `lighter levels seed ${seed}: ${lod1 / lod0}, ${lod2 / lod0}`);
  }
});

test('northern red oak holds whole branchlets out all round its shoots, their leaves at life size', () => {
  const { group } = generate({ species: 'northernRedOak', seed: 3 });
  const piles = [];
  group.levels[0].object.traverse((object) => { if (object.isInstancedMesh) piles.push(object); });
  assert.deepEqual(piles.map((pile) => pile.name).sort(), ['foliage', 'foliage1', 'foliage2', 'foliage3']);

  const matrix = new Matrix4(), base = new Vector3(), scale = new Vector3(), turn = new Quaternion();
  const facing = [0, 0, 0, 0];
  let count = 0, shortened = 0;
  for (const pile of piles) for (let i = 0; i < pile.count; i++, count++) {
    pile.getMatrixAt(i, matrix);
    matrix.decompose(base, turn, scale);
    assert.ok(scale.y > 0.2 && scale.y < 1.15, `branchlet ${scale.y} m`);
    if (scale.y <= 0.6) shortened++; // a bough stands in its way (leaf-cards.js turnFromWood)
    const along = new Vector3(0, 1, 0).applyQuaternion(turn);
    facing[(along.x > 0 ? 1 : 0) + (along.z > 0 ? 2 : 0)]++;
  }
  assert.ok(shortened <= count / 1000, `${shortened} of ${count} branchlets shortened by a bough`);
  assert.ok(Math.min(...facing) > count * 0.18, `no side of the crown without: ${facing}`);
});

test('northern red oak exports one leaves primitive: its four pictures of branchlets join', async () => {
  const { group } = generate({ species: 'northernRedOak', seed: 2 });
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
