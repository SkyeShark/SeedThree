// The bristlecone pine: a Weber-Penn tree that deadwood.js weathers, from a young cone to an ancient ruin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generate } from '../src/api/seedthree.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { weather, bareAt, flutesAt, deadLayers } from '../src/core/deadwood.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';
import { atAge } from '../src/species/bristlecone-pine.js';

const root = fileURLToPath(new URL('../', import.meta.url)), S = SPECIES.bristleconePine;
const grown = (age, seed = 3) => { const s = atAge({ ...S, age }), { stems } = generateSkeleton(s.params, new Rng(`b:${seed}`)); const all = stems.length; return { all, s, stems: weather(stems, s.params.weather, new Rng(`w:${seed}`)) }; };

test('its pictures are there, the bark from a CC0 photograph', () => {
  for (const f of [`leaves/${S.leaf}`, ...['albedo', 'normal', 'roughness'].flatMap((m) => [`bark/bristlecone_${m}.png`, `bark/bristlecone_wood_${m}.png`])]) assert.ok(existsSync(`${root}assets/${f}`), f);
  assert.equal(JSON.parse(readFileSync(`${root}scripts/texture/recipes/bristlecone_bark.json`, 'utf8')).source.license, 'CC0');
});

test('a young tree is whole; with age limbs die, the trunk thickens, and the living bark shrinks to a strip', () => {
  const young = grown(0), old = grown(0.75), ruin = grown(1), dead = (t) => t.stems.filter((s) => s.bare === 1 && s.level === 1).length / t.stems.filter((s) => s.level === 1).length;
  assert.equal(young.stems.length, young.all); assert.ok(young.stems.every((s) => !s.bare)); assert.ok(dead(old) > 0.25 && dead(ruin) > dead(old), `${dead(old)} and ${dead(ruin)} of the limbs are dead`);
  const girth = (t) => t.stems[0].radii[3] / t.stems[0].length; assert.ok(girth(ruin) > girth(young) * 2.5);
  const living = (t) => { const b = t.stems[0].bare, y = t.stems[0].points[4].y; let n = 0; for (let k = 0; k < 72; k++) if (bareAt(t.stems[0], y, (k / 72) * Math.PI * 2, 0.3) < 0.5) n++; return b ? n / 72 : 1; }; assert.ok(living(old) < 0.6 && living(ruin) < living(old), `${living(old)} and ${living(ruin)} of its girth lives`);
});

test('what lives stands on the strip, and dead wood carries no needles', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const { stems } = grown(0.8, seed), by = new Map(stems.map((s) => [s.id, s])), alive = (s) => { for (let p = s; p; p = by.get(p.parentId)) if (p.bare === 1) return false; return true; };
    const shoots = stems.filter((s) => s.level === s.maxLevel); assert.ok(shoots.filter(alive).length > 20, `${shoots.filter(alive).length} living shoots`); assert.ok(shoots.every((s) => alive(s) || s.bare === 1), 'no living shoot on a dead limb');
    for (const s of stems.filter((x) => x.level > 0)) { const p = by.get(s.parentId), q = s.points[0]; let near = Infinity; for (let i = 1; i < p.points.length; i++) { const a = p.points[i - 1], d = p.points[i].clone().sub(a), t = Math.max(0, Math.min(1, q.clone().sub(a).dot(d) / d.lengthSq())); near = Math.min(near, a.clone().addScaledVector(d, t).distanceTo(q)); } assert.ok(near < 0.02 + p.radii[0] * 0.2, `a stem hangs ${near.toFixed(3)} m beside the wood it grew from`); }
  }
});

test('age and the other dials do not overrule one another', () => {
  const high = (controls) => generate({ species: 'bristleconePine', seed: 3, controls }).stats.summary.heightMeters, height = S.controls.find((c) => /height/i.test(c.name));
  assert.ok(high({ age: 0 }) < high({ age: 0.6 })); assert.ok(high({ age: 0.4, [height.key]: height.get(S) * 1.5 }) > high({ age: 0.4 }) * 1.25);
});

test('ridges run up the trunk and turn with the grain', () => {
  const { stems } = grown(1), f = stems[0].flutes, wide = Array.from({ length: 90 }, (_, k) => flutesAt(f, 1, (k / 90) * Math.PI * 2)); assert.ok(Math.max(...wide) - Math.min(...wide) > 0.2); assert.ok(Math.abs(f.turn) > 0.3 && Math.min(...wide) > 0.5);
});

test('an exported tree brings its bare wood as a mesh of its own, no triangle lost', () => {
  const { group } = generate({ species: 'bristleconePine', seed: 3 }); let bark = null; group.levels[0].object.traverse((o) => { if (o.isMesh && o.geometry.attributes.aDead) bark = o; });
  const layers = bark.userData.exportLayers(); assert.equal(layers.length, 2); assert.ok(/bare_wood/.test(layers[1].name)); assert.equal(layers.reduce((n, m) => n + m.geometry.index.count, 0), bark.geometry.index.count); assert.equal(deadLayers.length, 4);
});
