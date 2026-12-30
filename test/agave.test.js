// The century plant: thick toothed leaves in a rosette, its offsets, and a mast that forks like a candelabrum.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generate } from '../src/api/seedthree.js';
import { planAgaveLeaves, buildAgaveLeaves, sizeOffsets } from '../src/core/agave-leaves.js';
import { generateDichotomous } from '../src/core/dichotomous.js';
import { planStalk } from '../src/core/flower-stalk.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';

const root = fileURLToPath(new URL('../', import.meta.url)), S = SPECIES.centuryPlant;
const grown = (seed, more = {}) => { const { terminalStems } = generateDichotomous(S.params, new Rng(`agave:${seed}`)); sizeOffsets(terminalStems, S.foliage, new Rng(`size:${seed}`), S.plantSink); return { stems: terminalStems, plan: planAgaveLeaves(terminalStems, { ...S.foliage, ground: S.plantSink, ...more }, new Rng(`leaves:${seed}`)) }; };

test('its pictures are there, cut from CC0 photographs', () => {
  for (const f of [S.leaf, ...['albedo', 'normal', 'orm'].map((m) => `${S.bloomStalks.map}_${m}.png`)]) assert.ok(existsSync(`${root}assets/leaves/${f}`), f);
  for (const r of ['agave_leaf', 'agave_stalk']) for (const p of Object.values(JSON.parse(readFileSync(`${root}scripts/texture/recipes/${r}.json`, 'utf8')).photos)) assert.equal(p.license, 'CC0', p.file);
});

test('no leaf runs into the ground, and every one is thick at its foot and ends in a point', () => {
  for (const seed of [1, 2, 3, 4]) for (const { C, w, h, dead } of grown(seed).plan.leaves) {
    const last = w.length - 1; for (let i = 0; i <= last; i++) { assert.ok(Number.isFinite(C[i * 3] + C[i * 3 + 1] + C[i * 3 + 2])); if (i > 2) assert.ok(C[i * 3 + 1] > S.plantSink - 0.025, `a leaf at ${C[i * 3 + 1].toFixed(3)} m`); }
    if (!dead) assert.ok(h[0] > h[6] * 2 && w[last] < w[7] * 0.05);
  }
});

test('young ones stand upright in the middle, old ones low outside, some folded over; the offsets are smaller plants', () => {
  const { stems, plan } = grown(5), tipHeight = (l) => l.C[l.C.length - 2], old = plan.leaves.filter((l) => l.size === 1 && !l.dead), young = old.slice(0, 8), rim = old.slice(-10), mean = (a) => a.reduce((x, l) => x + tipHeight(l), 0) / a.length;
  assert.equal(old.length, S.foliage.leaves); assert.ok(mean(young) > mean(rim) * 1.15, `${mean(young)} and ${mean(rim)}`); assert.ok(stems.slice(1).every((s) => s.size < 0.7)); assert.ok(stems.length > 1);
  const folded = (more) => grown(5, more).plan.leaves.filter((l) => l.size === 1 && !l.dead && tipHeight(l) < Math.max(...Array.from({ length: 15 }, (_, i) => l.C[i * 3 + 1])) * 0.75).length; assert.ok(folded({ folded: 1 }) > folded({ folded: 0 }) + 6);
});

test('three rungs of the same leaves; teeth near by only; the garden form wears another picture', () => {
  const { plan } = grown(3), rungs = [0, 1, 2].map((detail) => buildAgaveLeaves(plan, null, { detail })), tris = rungs.map((m) => m.geometry.index.count / 3); assert.ok(tris[0] > tris[1] * 2 && tris[1] > tris[2] * 2 && tris[0] < 60000, `${tris}`);
  const horn = (m) => { const U = m.geometry.attributes.uv; let n = 0; for (let i = 0; i < U.count; i++) if (U.getX(i) > 7 / 8) n++; return n; }; assert.ok(horn(rungs[0]) > 1500 && !horn(rungs[1]), `${horn(rungs[0])} points of teeth`);
  assert.ok(grown(3, { form: 'edged' }).plan.leaves.filter((l) => !l.dead).every((l) => l.column === 3 || l.column === 4));
});

test('one mast in its life: on the old plant alone, in flower or dry; its branches fork, and the flowers stand at their ends', () => {
  const name = (controls) => { let blooms = null; generate({ species: 'centuryPlant', seed: 3, controls }).group.levels[0].object.traverse((o) => { if (/bloom/.test(o.name)) blooms = o; }); return blooms; };
  assert.equal(name({ bloomShare: 0, oldStalks: 0 }), null); const fresh = name({ bloomShare: 1, oldStalks: 0 }), dry = name({ oldStalks: 1 }); assert.ok(fresh && dry); for (const m of [fresh, dry]) { m.geometry.computeBoundingBox(); assert.ok(m.geometry.boundingBox.max.y > 4, 'a mast of metres'); }
  const { units, twigs, axis, H } = planStalk({ ...S.bloomStalks.stalk, stage: 0.5 }, new Rng('mast')); assert.ok(twigs.filter((t) => t.order).length > 200 && units.length > 900); let near = 0; for (const u of units) { const c = axis(Math.min(1, u.at.y / H)); if (Math.hypot(u.at.x - c.x, u.at.z - c.z) < 0.12) near++; } assert.ok(near / units.length < 0.1, `${near} of ${units.length} flowers at the mast itself`);
});
