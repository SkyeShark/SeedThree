// The levels of the mobile performance target with the plants' own fruit and cones on them: the models themselves, out of assets/, and not a stand-in. Every species that bears any, full-grown, and the trees half-grown too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BufferAttribute, BufferGeometry, DataTexture, Mesh, MeshStandardNodeMaterial, Scene } from 'three/webgpu';
import { SPECIES, buildAssets, generate } from '../src/api/seedthree.js';
import { fullPlant } from '../src/core/lod-distances.js';

const root = new URL('../', import.meta.url), TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
/** The meshes of a .glb, without its pictures (Node has no decoder for them). */
function modelOf(path) {
  const b = readFileSync(new URL(path, root)), n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = b.subarray(28 + n), scene = new Scene();
  const numbers = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = TYPES[a.componentType], at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), many = a.count * SIZES[a.type]; return new T(bin.buffer.slice(at, at + many * T.BYTES_PER_ELEMENT)); };
  for (const o of j.nodes) {
    if (o.mesh === undefined) continue; const p = j.meshes[o.mesh].primitives[0], g = new BufferGeometry(); for (const [name, at] of [['POSITION', 'position'], ['NORMAL', 'normal'], ['TEXCOORD_0', 'uv']]) if (p.attributes[name] !== undefined) g.setAttribute(at, new BufferAttribute(numbers(p.attributes[name]), SIZES[j.accessors[p.attributes[name]].type]));
    g.setIndex(new BufferAttribute(numbers(p.indices), 1)); const m = new Mesh(g, new MeshStandardNodeMaterial({ map: new DataTexture(new Uint8Array([120, 90, 60, 255]), 1, 1) })); m.name = o.name ?? ''; if (o.translation) m.position.fromArray(o.translation); if (o.rotation) m.quaternion.fromArray(o.rotation); if (o.scale) m.scale.fromArray(o.scale); scene.add(m);
  }
  scene.updateMatrixWorld(true); return { scene };
}
const fruits = (level) => { let n = 0; level.traverse((o) => { if (o.isMesh && o.name === 'fruit') n += o.count ?? 1; }); return n; };

test('every plant that bears fruit or cones grows with the mobile performance target on, and bears them there', async () => {
  const blank = async () => new DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1), bearing = Object.keys(SPECIES).filter((k) => SPECIES[k].fruit); assert.ok(bearing.length > 30); let seen = 0;
  for (const species of bearing) {
    const assets = await buildAssets({ species, loadTexture: blank, loadModel: async (path) => modelOf(path), assetsDir: 'assets' }), young = SPECIES[species].controls?.[0]?.key === 'age' && SPECIES[species].age === undefined;
    for (const controls of young ? [{}, { age: 0.65 }] : [{}]) {
      const { group } = generate({ species, seed: 2, assets, controls, lod: { mobileTarget: true } }), levels = group.levels.filter((l) => !l.object.userData.hiddenInApp).map((l) => l.object), who = `${species}${controls.age ? ` at ${controls.age}` : ''}`;
      assert.deepEqual(levels.map((l) => l.userData.lodName), species === 'weepingWillow' ? ['LOD0', 'LOD1'] : ['LOD0', 'LOD1', 'LOD2'], who);
      const own = fruits(fullPlant(group)); if (own) { seen++; /* (a pomegranate deals its fruit anew: a few more or less) */ assert.ok(fruits(levels[0]) > 0 && fruits(levels[0]) <= 1.1 * own + 1, `${who}: ${fruits(levels[0])} of ${own}`); }
    }
  }
  assert.ok(seen > 25, `${seen} bear some as they open`);
});

test('a saguaro\'s woodpecker holes keep the rim that their mouth is cut for with the mobile performance target on, at their own size, however many flowers go', async () => {
  const blank = async () => new DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1), assets = await buildAssets({ species: 'saguaro', loadTexture: blank, loadModel: async (path) => modelOf(path), assetsDir: 'assets' });
  const fine = new Set(['hole_a', 'hole_b'].flatMap((n) => assets.blooms[n].lods.slice(0, 2))), piecesOf = (level) => { let all = []; level.traverse((o) => { if (o.isMesh && o.userData.pieces) all = all.concat(o.userData.pieces); }); return all; }, at = (p) => p.matrix.elements.slice(12, 15).map((x) => x.toFixed(5)).join(), size = (p) => p.matrix.elements.map((x) => +x.toFixed(5)); let open = 0;
  for (const seed of [1, 2, 3, 4]) for (const phoneNear of [5000, 20000]) {
    const { group } = generate({ species: 'saguaro', seed, assets, lod: { mobileTarget: true, phoneNear } }), own = new Map(piecesOf(fullPlant(group)).filter((p) => fine.has(p.geometry)).map((p) => [at(p), size(p)]));
    for (const { object: level } of group.levels.slice(0, 2)) {
      const drawn = piecesOf(level).filter((p) => own.has(at(p))), who = `seed ${seed}, ${phoneNear} triangles, ${level.userData.lodName}`; if (!drawn.length) continue; /* (so few that no mouth is cut: then no rim either) */ open += drawn.length;
      assert.equal(drawn.length, own.size, who); for (const p of drawn) { assert.ok(fine.has(p.geometry), `${who}: too narrow a rim`); assert.deepEqual(size(p), own.get(at(p)), `${who}: its own size`); }
    }
  }
  assert.ok(open >= 8, `${open} rims in all`);
});
