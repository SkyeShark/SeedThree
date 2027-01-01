// Every plant belongs to the variation systems: a seed makes another plant, and no dial of a species is dead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES, generate } from '../src/api/seedthree.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';

const SHRUBS = Object.keys(SPECIES).filter((k) => SPECIES[k].foliageType === 'sprayClusters');
const NEEDS_FRUIT = new Set(['berries', 'fruit']); // (a fruit's dial shows only where its model is loaded)
const UNDER = { clipDepth: { clip: 3 }, parentSprays: { clip: 0 }, fruitSet: { bloomStage: 1 }, podShare: { season: 2 }, berrySet: { season: 2 }, eaten: { season: 3 }, turned: { season: 3 }, hoods: { season: 0 }, hoodSize: { season: 0 }, hoodOpen: { season: 0 }, darkShare: { season: 0 }, spikes: { season: 0 }, fruitShare: { season: 3 } };  // (a hedge's depth is seen on a hedge, fruit when the flowers are over)

/** One number for everything the near rung draws: every point, every card. */
function drawn({ group }) {
  let h = 7;
  const eat = (a, n = a.length) => { for (let i = 0; i < n; i++) h = (Math.imul(h, 31) + Math.round(a[i] * 1e5)) | 0; };
  group.levels[0].object.traverse((o) => { if (!o.isMesh) return; eat(o.geometry.attributes.position.array); if (o.geometry.attributes.aBloom) eat(o.geometry.attributes.uv.array); if (o.isInstancedMesh) eat(o.instanceMatrix.array, o.count * 16); });
  return h;
}

test('no dial of a shrub is dead: at one of its two ends the plant is another', () => {
  for (const species of SHRUBS) {
    const S = SPECIES[species], grown = (controls) => drawn(generate({ species, seed: 4, controls })), plain = grown({}), dials = [...S.controls, ...(S.advancedControls ?? [])];
    assert.equal(new Set(dials.map((d) => d.key)).size, dials.length, `${species}: a dial is there twice`);
    for (const d of dials) {
      if (NEEDS_FRUIT.has(d.key)) continue;
      const under = d.only ? Object.fromEntries(Object.entries(d.only).map(([key, values]) => [key, values[0]])) : UNDER[d.key]; // (it does something only then)
      const now = d.get(S), ends = (d.dropdown ? Object.values(d.dropdown) : [d.max, d.min]).filter((v) => v !== now);
      assert.ok(ends.some((v) => grown({ ...under, [d.key]: v }) !== (under ? grown(under) : plain)), `${species}: "${d.name}" changes nothing`);
    }
  }
});

test('a species\' own dial is not overruled by the general leaf slider that nobody moved, and one that was moved wins', () => {
  const S = SPECIES.commonHornbeam, base = controlsFromSpecies(S), start = (c) => applySpeciesControls(S, { ...base, ...c }).foliage.startFrac;
  assert.equal(start({}), S.foliage.startFrac); assert.equal(start({ startFrac: 0.5 }), 0.5); assert.equal(start({ leafStart: 0.3 }), 0.3); assert.equal(start({ startFrac: 0.5, leafStart: 0.3 }), 0.3);
});

test('no two shrubs of a species stand alike', () => {
  const spread = (species) => { const over = SPECIES[species].params.climb?.on === 'rails' ? { climbs: 'tree' } : {} /* (over a fence a vine is as high as that) */, high = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => generate({ species, seed, controls: { clip: 0, ...over } }).stats.summary.heightMeters); return (Math.max(...high) - Math.min(...high)) / (high.reduce((a, b) => a + b) / high.length); };
  for (const species of SHRUBS) { const wide = spread(species); assert.ok(wide > 0.14, `${species}: eight seeds differ by ${(wide * 100).toFixed(0)} % in height`); }
});

test('no cane grows on under the ground: it lies down on it', () => {
  for (const species of SHRUBS.filter((k) => SPECIES[k].params.arch > 0)) for (let seed = 1; seed <= 6; seed++) {
    const low = Math.min(...generate({ species, seed }).group.userData.stems.flatMap((s) => s.points.map((p) => p.y))); assert.ok(low > -0.02, `${species} ${seed}: ${low.toFixed(2)} m`);
  }
});

test('a small plant is as dense as a large one: its leaves go with the square of its size', () => {
  for (const species of ['sagebrush', 'spicebush', 'bilberry']) {
    const plants = Array.from({ length: 14 }, (_, i) => generate({ species, seed: i + 1 })).map(({ group, stats }) => { let n = 0; group.levels[0].object.traverse((o) => { if (o.isInstancedMesh && /^foliage/.test(o.name)) n += o.count; }); return { h: stats.summary.heightMeters, n: n / group.userData.stems.filter((s) => s.terminal).length }; }).sort((a, b) => a.h - b.h);
    const mean = (a) => a.reduce((x, p) => x + p.n, 0) / a.length; assert.ok(mean(plants.slice(-4)) > mean(plants.slice(0, 4)) * 1.1, `${species}: ${mean(plants.slice(0, 4)).toFixed(1)} sprays a twig on the small, ${mean(plants.slice(-4)).toFixed(1)} on the large`);
  }
});
