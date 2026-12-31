// A dial for the levels of detail that the panel shows for a plant changes that level of it (src/core/level-dials.js). One plant of every kind there is, and every palm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, SPECIES } from '../src/api/seedthree.js';
import { levelDials } from '../src/core/level-dials.js';

const kindOf = (s) => [s.foliageType ?? 'tree', s.params?.bed ? 'mushroom' : '', s.cactus ? 'cactus' : '', s.woodless ? 'woodless' : '', s.foliage?.mode ?? '', s.foliage?.kind ?? '', s.params?.climb ? 'climber' : ''].join(' '), one = new Map();
for (const [key, s] of Object.entries(SPECIES)) { const kind = s.foliageType === 'fronds' ? key : kindOf(s); if (!one.has(kind)) one.set(kind, key); }
const drawn = (species, lod) => { const out = {}; for (const { object } of generate({ species, seed: 1, lod }).group.levels) { let n = 0; object.traverse((m) => { if (m.isMesh) n += ((m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3) * (m.isInstancedMesh ? m.count : 1); }); out[object.userData.lodName] = n; } return out; };

for (const key of [...one.values(), 'pawpaw']) test(`${key}: the dials for its levels move them`, () => {
  const dials = levelDials(SPECIES[key]), usual = drawn(key, {}), wrong = [], less = (name, lod, level) => { const now = drawn(key, lod)[level]; if (!(now < usual[level])) wrong.push(`${name}: ${level} ${usual[level]} -> ${now}`); };
  if (dials.quality) less('quality', { meshQuality: 0.3 }, 'LOD0');
  if (dials.density) { less('LOD1 density', { lod1Density: 0.35 }, 'LOD1'); if (!dials.variants) less('LOD2 density', { lod2Density: 0.35 }, 'LOD2'); } // (a tree's LOD2 thins its baked cards: they need a graphics device)
  if (dials.budgets) less('LOD1 budget', { lod1Pct: 25 }, 'LOD1');
  assert.deepEqual(wrong, []);
});
