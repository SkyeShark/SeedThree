// The panel's dials: each holds the value its species comes with (a dial that did not would change the plant when touched), and
// setting it to that value leaves the plant as it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../src/species/index.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { defaultControls, getSchema } from '../src/api/seedthree.js';

const dials = Object.entries(SPECIES).flatMap(([key, s]) => [...(s.controls ?? []), ...(s.advancedControls ?? [])].filter((c) => !c.dropdown && c.min != null).map((c) => [key, s, c]));

test('every dial reaches the value its species comes with', () => {
  const outside = dials.map(([key, s, c]) => [key, c, c.get(s)]).filter(([, c, v]) => !(v >= c.min - 1e-9 && v <= c.max + 1e-9)).map(([key, c, v]) => `${key}: ${c.name} is ${v}, the dial goes from ${c.min} to ${c.max}`);
  assert.deepEqual(outside, []);
});

test('every notch of the levels dial grows one more level of twigs', () => {
  for (const [key, s, c] of dials) {
    if (c.key !== 'levels') continue;
    for (let levels = c.min; levels <= c.max; levels++) {
      const { stems } = generateSkeleton({ ...s.params, levels }, new Rng(`${s.name}:3`));
      assert.equal(stems.reduce((most, stem) => Math.max(most, stem.level), 0), levels - 1, `${key} at ${levels}`);
      assert.ok(stems.every((stem) => stem.points.every((p) => Number.isFinite(p.x + p.y + p.z)) && stem.radii.every((r) => r >= 0)), `${key} at ${levels}`);
    }
  }
});

test('the menu for agents lists the dials a plant has, all of them and no others', () => {
  for (const [key, s] of Object.entries(SPECIES)) {
    const schema = getSchema(key), listed = [...schema.shape, ...schema.advanced, ...schema.global].map((d) => d.key ?? d.path), known = new Set(Object.keys(defaultControls(key)));
    for (const c of [...(s.controls ?? []), ...(s.advancedControls ?? [])]) assert.ok(listed.includes(c.key), `${key}: ${c.key} is not listed`);
    for (const d of listed) assert.ok(d.startsWith('paramOverrides.') ? schema.generator === 'weber-penn' : d === 'seed' || known.has(d), `${key}: ${d} is listed and does nothing`);
  }
});
