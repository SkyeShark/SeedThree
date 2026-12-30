import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { generate } from '../src/api/seedthree.js';
import { generateClimber } from '../src/core/climber.js';
import { Rng } from '../src/core/rng.js';
import { virginiaCreeper } from '../src/species/virginia-creeper.js';
import { poisonIvy } from '../src/species/poison-ivy.js';
import { applySpeciesControls } from '../src/ui/controls.js';

const root = fileURLToPath(new URL('../', import.meta.url)), BOTH = { virginiaCreeper, poisonIvy }, slug = { virginiaCreeper: 'virginia_creeper', poisonIvy: 'poison_ivy' };
const grown = (s, seed, controls = {}) => generateClimber(applySpeciesControls(s, controls).params, new Rng(`${s.name}:${seed}`));
const kinds = ({ stems }) => ({ trunk: stems.find((s) => s.level === 0), runners: stems.filter((s) => s.level === 1), shoots: stems.filter((s) => s.level === 2), stalks: stems.filter((s) => s.level === 3) });
// how far a point is from the trunk's bark (below 0: inside it)
const clear = (trunk, p) => { let best = Infinity; for (let i = 0; i < trunk.points.length - 1; i++) { const a = trunk.points[i], b = trunk.points[i + 1], ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq())); best = Math.min(best, p.distanceTo(a.clone().addScaledVector(ab, t)) - (trunk.radii[i] + (trunk.radii[i + 1] - trunk.radii[i]) * t)); } return best; };

test('both climbers own their leaves of every season and their berries, all from free photographs or our own hand', () => {
  for (const [key, s] of Object.entries(BOTH)) {
    for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/${slug[key]}_seasons_${map}.png`), `${key} ${map}`);
    const r = JSON.parse(readFileSync(`${root}scripts/texture/recipes/${slug[key]}_single.json`, 'utf8')); assert.equal(r.source.license, 'CC0'); assert.equal(r.species, s.latin); assert.ok(existsSync(`${root}assets/fruits/${s.fruit.mesh}`));
  }
});

test('on a trunk every stem lies on the bark, every leaf stands off it, and nothing grows in the wood or in the ground', () => {
  for (const [key, s] of Object.entries(BOTH)) for (const seed of [1, 2, 3, 4]) {
    const { trunk, runners, shoots, stalks } = kinds(grown(s, seed)); assert.ok(runners.length >= 4 && stalks.length > 60, `${key} ${seed}: ${runners.length} runners, ${stalks.length} leaves`);
    for (const r of runners) for (const p of r.points) { const d = clear(trunk, p); assert.ok(d > -0.03 && d < 0.05, `${key} ${seed}: a stem ${d.toFixed(3)} m off the bark`); }
    for (const q of stalks) { const end = q.points.at(-1); assert.ok(clear(trunk, end) > 0.012, `${key} ${seed}: a leaf in the wood`); assert.ok(end.y > 0, `${key} ${seed}: a leaf in the ground`); }
    for (const q of shoots) assert.ok(clear(trunk, q.points.at(-1)) > 0.01, `${key} ${seed}: a side shoot in the wood`);
  }
});

test('the stems keep clear of one another, whatever the seed', () => {
  for (const [key, s] of Object.entries(BOTH)) for (const seed of [1, 2, 3]) {
    const { runners } = kinds(grown(s, seed)); let near = 0, all = 0;
    runners.forEach((r, i) => r.points.forEach((p, n) => { if (n < 6) return; all++; if (runners.some((o, k) => k !== i && o.points.some((q, m) => m > 5 && q.distanceTo(p) < 0.035))) near++; }));
    assert.ok(near < all * 0.1, `${key} ${seed}: ${near} of ${all} steps on another stem`);
  }
});

test('a wall, the ground, a trunk of one\'s own', () => {
  for (const s of Object.values(BOTH)) {
    const wall = kinds(grown(s, 2, { climbs: 'wall' })), poles = grown(s, 2, { climbs: 'wall' }).stems.filter((q) => q.level === 0); assert.ok(poles.length > 6 && poles.every((q) => q.points.every((p) => p.z < 0)), 'a trellis behind the climber'); assert.equal(kinds(grown(s, 2, { climbs: 'wall', host: 0 })).trunk, undefined); for (const q of wall.stalks) assert.ok(q.points.at(-1).z > 0.01); assert.ok(Math.max(...wall.runners.flatMap((r) => r.points.map((p) => p.y))) > 1.5);
    const low = kinds(grown(s, 2, { climbs: 'ground' })), far = low.stalks.map((q) => q.points.at(-1)); assert.equal(low.trunk, undefined); assert.ok(Math.max(...far.map((p) => p.y)) < 0.35 && Math.min(...far.map((p) => p.y)) > 0.02); assert.ok(far.length > 80);
    const quarters = new Set(far.map((p) => (p.x > 0 ? 1 : 0) + (p.z > 0 ? 2 : 0))); assert.equal(quarters.size, 4, 'a patch, not a row');
    const bare = grown(s, 2, { host: 0 }), with_ = grown(s, 2); assert.equal(kinds(bare).trunk, undefined); assert.equal(kinds(bare).stalks.length, kinds(with_).stalks.length, 'left out, the trunk changes nothing in the climber');
  }
});

test('the year: green, turning, red; every leaf of one colour, and the berries follow', () => {
  for (const [key, s] of Object.entries(BOTH)) {
    const pictures = [0, 1, 2].map((season) => applySpeciesControls(s, { season }).foliage.pictures); assert.equal(pictures[0].length, 1); assert.ok(pictures[1].length > 1 && pictures[2].length > 1); assert.ok(!pictures[2].some((p) => p.uv[0] < 0.2 && p.share > 0.1), 'hardly a green leaf in October');
    assert.equal(s.foliage.picturePer, 'twig');
    assert.equal(applySpeciesControls(s, {}).fruit.maxCount, 0); assert.deepEqual(applySpeciesControls(s, { season: 2, berries: 40 }).fruit.skin, [0.5, 0]); assert.equal(applySpeciesControls(s, { season: 0, berries: 40 }).fruit.skin, undefined);
    const { stats } = generate({ species: key, seed: 3, controls: { season: 2 } }), [a, b, c] = stats.perLod.map((l) => l.triangles); assert.ok(a < 80000 && b < a * 0.7 && c <= b, `${key}: ${a}, ${b}, ${c}`); // (the rootlets of the hairy vine and the leaf stalks are the near level's alone)
  }
});
