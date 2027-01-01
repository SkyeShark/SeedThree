// What the page hands to the program that photographs the far picture (bake-transfer.js): everything there is, and nothing that is empty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, SPECIES } from '../src/api/seedthree.js';
import { serializeSource } from '../src/core/bake-transfer.js';

const handed = async (species, controls) => { const { group } = generate({ species, seed: 3, controls }), near = group.levels[0].object, { payload } = await serializeSource(near, {}, null); return { near, meshes: payload.meshes }; };

test('a young vine hands over no leaf picture that none of its leaves wears', async () => {
  let empty = 0;
  for (const age of [0.05, 0.08, 0.1, 0.2]) for (const season of [0, 2, 3]) {
    const { near, meshes } = await handed('orientalBittersweet', { age, season }); near.traverse((m) => { if (m.isInstancedMesh && !m.count) empty++; });
    for (const m of meshes) { assert.notEqual(m.count, 0, `age ${age}, season ${season}: ${m.name}`); if (m.instanceMatrix) assert.equal(m.instanceMatrix.length, 16 * m.count); for (const [name, a] of Object.entries(m.attrs)) assert.ok(a.array.length, `${m.name}: ${name}`); }
  }
  assert.ok(empty > 0, 'there are such pictures at these ages, or this test looks at nothing');
});

test('and of a grown plant everything is handed over', async () => {
  for (const species of ['whiteOak', 'orientalBittersweet', 'joshuaTree', 'coconutPalm', 'flyAgaric']) {
    assert.ok(SPECIES[species]); const { near, meshes } = await handed(species, {}); let all = 0; near.traverse((m) => { if (m.isMesh && !(m.isInstancedMesh && !m.count)) all++; }); assert.equal(meshes.length, all, species); assert.ok(all >= 2, species);
  }
});
