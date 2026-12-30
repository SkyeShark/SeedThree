// Leaves and flowers that the shoots carry besides their main pile (foliage.accents) stand still where one level hands over to the next.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../src/api/seedthree.js';
import { SPECIES } from '../src/species/index.js';

test('at the second level every accent leaf stands where the near level has one', () => {
  for (const key of ['northernRedOak', 'pawpaw', 'sassafras']) {
    if (!SPECIES[key]?.foliage.accents?.length) continue;
    const { group } = generate({ species: key, seed: 1 }), seats = (k) => { const at = new Map(); group.levels[k].object.traverse((o) => { if (!/^accent/.test(o.name)) return; const own = at.get(o.name) ?? new Set(); at.set(o.name, own); for (let i = 0; i < o.count; i++) own.add([12, 13, 14].map((c) => o.instanceMatrix.array[i * 16 + c].toFixed(3)).join()); }); return at; };
    const near = seats(0), next = seats(1); let all = 0;
    for (const [name, places] of next) for (const p of places) { all++; assert.ok(near.get(name)?.has(p), `${key} ${name}: a leaf at ${p} that the near level has not`); }
    assert.ok(all > 100, `${key}: ${all}`);
  }
});
