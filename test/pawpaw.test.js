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
import { pawpaw } from '../src/species/pawpaw.js';
import { SPECIES } from '../src/species/index.js';

const assets = fileURLToPath(new URL('../assets/', import.meta.url));
const middle = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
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

test('pawpaw is registered and owns its leaf, bark and fruit', () => {
  assert.equal(SPECIES.pawpaw, pawpaw);
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${assets}leaves/pawpaw_single_${map}.png`), map);
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${assets}bark/pawpaw_${map}.png`), map);
  const mesh = readFileSync(`${assets}fruits/${pawpaw.fruit.mesh}`);
  assert.equal(mesh.subarray(0, 4).toString('ascii'), 'glTF');
});

test('pawpaw is a small tree with one straight leader and a pyramidal crown, its boughs and shoots level', () => {
  for (const seed of [1, 2, 7, 13, 31]) {
    const { stems } = generateSkeleton(pawpaw.params, new Rng(`${pawpaw.name}:${seed}`));
    assert.equal(stems.filter((stem) => stem.level === 0).length, 1);
    const trunk = stems[0], top = trunk.points.at(-1);
    assert.ok(Math.hypot(top.x, top.z) < top.y * 0.12, `straight trunk seed ${seed}`);
    const rise = (stem) => degrees(Math.asin((stem.points.at(-1).y - stem.points[0].y) / stem.points[0].distanceTo(stem.points.at(-1))));
    assert.ok(Math.abs(middle(stems.filter((stem) => stem.level === 3).map(rise))) < 22, `level shoots seed ${seed}`);

    // widest in the lower half, drawn out above: the longest reach of the limbs that start low against those near the top
    const reach = (low, high) => Math.max(...stems.filter((stem) => stem.level > 0 && stem.points[0].y > top.y * low && stem.points[0].y <= top.y * high)
      .map((stem) => Math.hypot(stem.points.at(-1).x, stem.points.at(-1).z)));
    assert.ok(reach(0.2, 0.55) > 1.7 * reach(0.85, 1), `pyramidal crown seed ${seed}`);

    const { stats } = generate({ species: 'pawpaw', seed });
    const { heightMeters, widthMeters, depthMeters } = stats.summary;
    assert.ok(heightMeters > 4.5 && heightMeters < 9, `height seed ${seed}: ${heightMeters}`);
    assert.ok(Math.max(widthMeters, depthMeters) / heightMeters < 0.95, `narrower than tall seed ${seed}`);
    const [lod0, lod1, lod2] = stats.perLod.map((lod) => lod.triangles);
    assert.ok(lod0 > 14000 && lod0 < 62000, `LOD0 seed ${seed}: ${lod0}`); // (eight triangles a leaf: large ones, bent)
    assert.ok(lod1 < lod0 * 0.75 && lod2 < lod0 * 0.45, `lighter levels seed ${seed}: ${lod1 / lod0}, ${lod2 / lod0}`);
  }
});

test('pawpaw leaves are life-size, stand left and right of the shoot, hang obliquely and turn their faces up', () => {
  const { group } = generate({ species: 'pawpaw', seed: 3 });
  let leaves = null;
  group.levels[0].object.traverse((object) => { if (object.isInstancedMesh && object.name === 'foliage') leaves = object; });
  const matrix = new Matrix4(), base = new Vector3(), scale = new Vector3(), turn = new Quaternion();
  const lengths = [], drops = [], faces = [];
  for (let i = 0; i < leaves.count; i++) {
    leaves.getMatrixAt(i, matrix);
    matrix.decompose(base, turn, scale);
    lengths.push(scale.y);
    const along = new Vector3(0, 1, 0).applyQuaternion(turn), face = new Vector3(0, 0, 1).applyQuaternion(turn);
    drops.push(degrees(Math.asin(-along.y)));
    faces.push(Math.abs(face.y) / Math.max(1e-6, Math.hypot(along.x, along.z))); // 1: as level as the leaf's own slant allows
  }
  assert.ok(Math.min(...lengths) > 0.18 && Math.max(...lengths) < 0.35, `${Math.min(...lengths)} to ${Math.max(...lengths)} m`);
  assert.ok(middle(drops) > 30 && middle(drops) < 65, `hanging by ${middle(drops)} degrees`);
  assert.ok(middle(faces) > 0.9, `faces up: ${middle(faces)}`);
});

test('pawpaw exports one leaves primitive: the leaves at the shoot ends join the rows', async () => {
  const { group } = generate({ species: 'pawpaw', seed: 2 });
  const piles = [];
  group.levels[0].object.traverse((object) => { if (object.isInstancedMesh) piles.push(object); });
  assert.deepEqual(piles.map((pile) => pile.name), ['foliage', 'accent0']);
  const shoots = group.userData.tipCount;
  assert.ok(piles[1].count >= shoots && piles[1].count < shoots * 2, `one or two leaves at the end of a shoot: ${piles[1].count} on ${shoots}`);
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

test('pawpaw bears fruit on request only', () => {
  const control = getSchema('pawpaw').shape.find((entry) => entry.key === 'fruit');
  assert.equal(control.default, 0);
  const shaped = (fruit) => applySpeciesControls(pawpaw, { ...controlsFromSpecies(pawpaw), fruit }).fruit;
  assert.equal(shaped(0).maxCount, 0);
  assert.ok(shaped(1).maxCount > 0 && shaped(1).outside > 0, 'bunches hang toward the outside of the crown');
  assert.equal(shaped(1).mesh, shaped(0).mesh); // the mesh loads with the species, so the control needs no reload
  assert.equal(pawpaw.fruit.maxCount, 0); // the preset itself is left as it was
});
