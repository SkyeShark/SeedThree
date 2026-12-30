import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Texture } from 'three/webgpu';
import { makeBarkMaterial, forestBarkMaterial, barkLayersFor } from '../src/core/tree.js';
import { SPECIES } from '../src/species/index.js';

test('bark layers: every tree breaks its tile up by its own bark; moss only where its species sets it; dust on dry ones', () => {
  for (const [key, sp] of Object.entries(SPECIES)) {
    const L = barkLayersFor(sp);
    if (sp.cactus || sp.thatchBark || sp.params?.barkAtlas || (sp.category === 'shrub' && !sp.barkLayers) || sp.barkLayers === false) { // (a climber says itself what tells its stems from the trunk they climb)
      assert.equal(L, null, `${key}: keeps its own bark`);
      continue;
    }
    assert.ok(L, `${key}: its bark varies (the break-up layers on)`);
    // no moss by default: only a species that carries it in its range says so
    assert.equal(L.moss ?? 0, sp.barkLayers?.moss ?? 0, `${key}: moss only from its own barkLayers`);
    if (sp.biome === 'desert') assert.ok(!L.moss && L.dust > 0, `${key}: dust, no moss`);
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
