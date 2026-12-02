import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Texture } from 'three/webgpu';
import { makeBarkMaterial, forestBarkMaterial, barkLayersFor } from '../src/core/tree.js';
import { SPECIES } from '../src/species/index.js';

test('bark layers: moss on temperate trees, dust on dry ones, none on special barks or shrubs', () => {
  for (const [key, sp] of Object.entries(SPECIES)) {
    const L = barkLayersFor(sp);
    if (sp.cactus || sp.thatchBark || sp.params?.barkAtlas || sp.category === 'shrub' || sp.barkLayers === false) {
      assert.equal(L, null, `${key}: keeps its own bark`);
    } else if (sp.biome === 'desert') {
      assert.ok(L && !L.moss && L.dust > 0, `${key}: dust, no moss`);
    } else {
      assert.ok(L && L.moss > 0, `${key}: moss`);
    }
  }
});

test('a layered bark drives colour, normal and roughness; its plain twin (the card bake) and the forest copy follow', () => {
  const t = () => new Texture();
  const assets = { barkTexture: t(), barkNormal: t(), barkRoughness: t(), barkLayers: barkLayersFor(SPECIES.whiteOak) };
  const m = makeBarkMaterial(assets);
  assert.ok(m.colorNode && m.normalNode && m.roughnessNode, 'layered nodes');
  const plain = m.userData.plainTwin;
  assert.ok(plain && !plain.colorNode && !plain.userData.barkLayers, 'the card bake twin is the plain tile');
  const f = forestBarkMaterial(m);
  assert.ok(f.colorNode && f.roughnessNode, 'the forest copy carries the layers');
  const none = makeBarkMaterial({ barkTexture: t() });
  assert.ok(!none.colorNode && !none.userData.plainTwin, 'no layers asked, none built');
});
