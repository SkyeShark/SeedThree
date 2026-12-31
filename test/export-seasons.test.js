// A sheet that holds a leaf's seasons side by side goes into an engine with the season alone that the plant wears: engines blend a picture's neighbours in the distance (src/core/engine-materials.js onlyWorn).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DataTexture, SRGBColorSpace } from 'three/webgpu';
import { generate, placeholderAssets, SPECIES } from '../src/api/seedthree.js';
import { makeFoliageMaterial } from '../src/core/leaf-cards.js';
import { engineMaterials } from '../src/core/engine-materials.js';

const COLOURS = [[40, 120, 30], [200, 190, 40], [220, 120, 30], [200, 40, 30]], N = 128;
const sheet = (srgb) => { const d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, [r, g, b] = COLOURS[Math.floor((x * 4) / N)]; d.set([r, g, b, (x % 32) > 3 && (x % 32) < 28 && y < 92 ? 255 : 0], i); } const t = new DataTexture(d, N, N); if (srgb) t.colorSpace = SRGBColorSpace; return t; };

for (const species of ['poisonIvy', 'virginiaCreeper']) test(`${species}: June goes out as June, September as the leaves it wears`, () => {
  const S = SPECIES[species]; assert.ok(S.foliage.apart);
  for (const [season, worn] of [[0, [0]], [1, [0, 1, 2]]]) {
    const maps = { leafTexture: sheet(true), leafTranslucency: sheet(false) }, built = makeFoliageMaterial(maps, S.foliage), assets = { ...placeholderAssets(species), ...maps, leafMat: built.material, clusterMat: built.material }, { group } = generate({ species, seed: 2, controls: { season }, assets }); let leaf = null;
    group.traverse((o) => { if (o.isMesh && o.material === built.material) leaf ??= o; }); assert.ok(leaf, 'its leaves wear the sheet');
    const { data } = engineMaterials(group)(built.material, species, leaf.name).userData.pictures.baseColor.pixels(), at = (c, y) => [...data.slice((y * N + c * 32 + 16) * 4, (y * N + c * 32 + 16) * 4 + 3)];
    for (let c = 0; c < 4; c++) { const seen = at(c, 40); if (worn.includes(c)) assert.deepEqual(seen, COLOURS[c]); else assert.ok(worn.some((w) => COLOURS[w].join() === seen.join()), `${species} season ${season}: column ${c} holds ${seen}`); }
  }
});
