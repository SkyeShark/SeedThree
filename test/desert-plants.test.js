// Desert plants without a trunk: many columns or canes from one root crown (organ pipe cactus, ocotillo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateDichotomous } from '../src/core/dichotomous.js';
import { generate } from '../src/api/seedthree.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';

const root = fileURLToPath(new URL('../', import.meta.url)), has = (f) => assert.ok(existsSync(`${root}${f}`), f);
const grown = (s, seed) => generateDichotomous(s.params, new Rng(`${s.name}:${seed}`)).stems;
const feet = (stems) => stems.filter((s) => s.level === 0 && s.points[0].y === 0);
const within = (many, { trunks, plantVary: { stems } }) => many >= Math.floor(trunks * (1 - stems)) && many <= Math.ceil(trunks * (1 + stems));
const height = (stem) => { let top = 0; for (let s = stem; s; s = s.children.find((k) => k.level === s.level)) top = Math.max(top, ...s.points.map((p) => p.y)); return top; };

test('an organ pipe cactus is a sheaf of slender columns, the tall old ones in the middle, no two as tall', () => {
  const s = SPECIES.organPipeCactus; assert.ok(s.cactus); has(`assets/bark/${s.bark}`); has(`assets/leaves/${s.leaf}`);
  const counts = [], inside = [], rim = [], mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  for (const seed of [1, 4, 9, 12]) {
    const columns = feet(grown(s, seed)), tall = columns.map(height), out = columns.map((c) => Math.hypot(c.points[0].x, c.points[0].z));
    assert.ok(within(columns.length, s.params), `${columns.length} columns`); counts.push(columns.length); assert.ok(new Set(tall.map((h) => h.toFixed(2))).size > columns.length * 0.7, 'heights differ');
    inside.push(...tall.filter((_, i) => out[i] < 0.5 * s.params.rootCrownRadius)); rim.push(...tall.filter((_, i) => out[i] > 0.8 * s.params.rootCrownRadius));
    for (let c of columns) { for (let on = c; on; on = c.children.find((k) => k.level === c.level)) c = on; const top = c.points.at(-1).clone().sub(c.points.at(-2)).normalize(); assert.ok(top.y > 0.8, `they turn upright: ${top.y}`); }
  }
  assert.ok(new Set(counts).size > 1, 'every plant has its own number of columns');
  assert.ok(mean(inside) > mean(rim) * 1.1, `${mean(inside)} in the middle, ${mean(rim)} at the rim`);
  const { stats } = generate({ species: 'organPipeCactus', seed: 2 }); assert.ok(stats.summary.lod0Triangles < 115000 && stats.summary.heightMeters > 2.4 && stats.summary.heightMeters < 7, JSON.stringify(stats.summary));
});

test('an ocotillo is a funnel of canes, leafy from foot to tip after rain and bare in the dry season, in flower either way', () => {
  const s = SPECIES.ocotillo; for (const map of ['albedo', 'normal', 'roughness', 'translucency']) has(`assets/leaves/ocotillo_atlas_${map}.png`); for (const map of ['albedo', 'normal', 'roughness']) has(`assets/bark/ocotillo_${map}.png`);
  for (const part of ['bark', 'leaf_a', 'leaf_b', 'flowers_buds', 'flowers_open']) assert.equal(JSON.parse(readFileSync(`${root}scripts/texture/recipes/ocotillo_${part}.json`, 'utf8')).source.license, 'CC0', part);
  const stems = grown(s, 3); assert.ok(within(feet(stems).length, s.params), `${feet(stems).length} canes`); assert.ok(stems.filter((q) => q.level > 0 && q.baseIsFork).length < s.params.trunks * 0.6, 'hardly a branch');
  const piles = (controls) => { const n = { leaves: 0, flowers: 0, low: 0 }; generate({ species: 'ocotillo', seed: 3, controls }).group.levels[0].object.traverse((o) => { if (!o.isInstancedMesh) return; if (/^foliage/.test(o.name)) { n.leaves += o.count; for (let i = 0; i < o.count; i++) if (o.instanceMatrix.array[i * 16 + 13] < 0.8) n.low++; } if (/^accent/.test(o.name)) n.flowers += o.count; }); return n; };
  const wet = piles({}), dry = piles({ leaves: false });
  assert.ok(wet.leaves > 500 && wet.low > 40, `${wet.leaves} stretches of leaves, ${wet.low} of them near the ground`); assert.equal(dry.leaves, 0); assert.ok(dry.flowers > 10 && dry.flowers === wet.flowers, `${dry.flowers} and ${wet.flowers} spikes`);
});

test('every plane of a crossed card with a picture of its own keeps the picture\'s shape', () => {
  generate({ species: 'ocotillo', seed: 1 }).group.levels[0].object.traverse((o) => {
    if (!o.isInstancedMesh) return; const m = o.instanceMatrix.array, across = Math.hypot(m[0], m[1], m[2]), deep = Math.hypot(m[8], m[9], m[10]), long = Math.hypot(m[4], m[5], m[6]);
    assert.ok(Math.abs(across / deep - 1) < 1e-3 && long > across * 1.5, `${o.name}: ${across} x ${deep} x ${long}`);
  });
});
