// Birch, aspen, cherry, apple, willow, fig and pomegranate wear leaves cut from photographs: where every leaf comes from, that it keeps its real size on the way
// to the tree, and what the fig's habit and the willow's ribbons have to do with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';

const file = (path) => new URL(`../${path}`, import.meta.url), recipe = (name) => JSON.parse(readFileSync(file(`scripts/texture/recipes/${name}.json`), 'utf8')), recipes = readdirSync(file('scripts/texture/recipes'));
// species: the picture it wears, the recipe that composes it, its photographed leaves, and how long a leaf (blade and stalk, metres) is in a flora
const SEVEN = {
  paperBirch: ['paper_birch_shoots', 'paper_birch_single_', [0.05, 0.13]], quakingAspen: ['quaking_aspen_shoots', 'quaking_aspen_single_', [0.04, 0.12]],
  cherry: ['cherry_shoots', 'cherry_single_', [0.08, 0.18]], apple: ['apple_shoots', 'apple_single_', [0.06, 0.14]],
  weepingWillow: ['weeping_willow_curtain', 'weeping_willow_single_', [0.07, 0.16]], fig: ['fig_atlas', 'fig_single_', [0.15, 0.4]], pomegranate: ['pomegranate_shoots', 'pomegranate_single_', [0.03, 0.09]],
};
const composing = Object.fromEntries(recipes.filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), recipe(f.slice(0, -5))]).filter(([, r]) => r.out && r.leaves)), named = (l) => (typeof l === 'string' ? l : l.of ?? '');
/** The cut leaves a composed picture goes back to, through all its steps. */
const leavesOf = (r) => r.leaves.flatMap((l) => { const from = Object.values(composing).find((q) => q.out === named(l)); return from ? leavesOf(from) : [named(l)]; });

test('every leaf of the seven goes back to a photograph in the public domain', () => {
  for (const [key, [composed, single]] of Object.entries(SEVEN)) {
    const used = new Set(leavesOf(composing[composed])), own = [...used].filter((n) => n.startsWith(single)); assert.ok(own.length >= 3, `${key}: ${own.length} leaves`);
    assert.ok(SPECIES[key].leaf === `${composing[composed].out}_albedo.png`, `${key} wears ${SPECIES[key].leaf}`);
    for (const n of used) {
      const { source } = recipe(n); assert.equal(source.license, 'CC0', n); assert.match(source.page, /^https:\/\/www\.inaturalist\.org\/observations\/\d+$/, n); assert.match(source.url, /^https:/, n);
    }
    for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(file(`assets/leaves/${composing[composed].out}_${map}.png`)), `${key}: ${map}`);
  }
});

test('their leaves are as long as real ones', () => {
  for (const [key, [composed, single, [least, most]]] of Object.entries(SEVEN)) {
    const steps = Object.values(composing).filter((r) => r.leaves.every((l) => named(l).startsWith(single))); assert.ok(steps.length, key); // (the first of its steps: the leaves themselves)
    for (const r of steps) for (const p of r.pieces ?? [r]) assert.ok(p.leaf >= least && p.leaf <= most, `${key}, ${r.out}: a leaf of ${p.leaf} m`);
    assert.ok(composing[composed]);
  }
});

test('a willow ribbon has the shape of its picture, and its leaves hang three centimetres apart', () => {
  const r = composing.weeping_willow_curtain, f = SPECIES.weepingWillow.foliage; assert.ok(Math.abs(f.widthRatio - r.metres[0] / r.metres[1]) < 0.005, `${f.widthRatio}`);
  assert.ok(Math.abs(f.length - r.metres[1]) < 0.3, 'and is about as long'); assert.ok(r.every >= 0.02 && r.every <= 0.045); assert.equal(f.tint, 0xffffff);
});

test('the skins of the fruits lie where the presets look for them, clear of leaves and flowers', () => {
  for (const [key, name, slots] of [['fig', 'fig_skin', ['skin', 'neck']], ['pomegranate', 'pomegranate_skin', ['skin', 'calyx']]]) {
    const { atlas, skins } = recipe(name), S = SPECIES[key], n = composing[SEVEN[key][0]].size; assert.equal(S.leaf, `${atlas}_albedo.png`);
    skins.forEach(({ slot: [x, y, w, h], source }, i) => {
      assert.equal(source.license, 'CC0'); const uv = [x / n, 1 - (y + h) / n, (x + w) / n, 1 - y / n]; uv.forEach((v, k) => assert.ok(Math.abs(v - S.fruit.atlas[slots[i]][k]) < 1e-6, `${key} ${slots[i]}`));
      for (const p of [...S.foliage.pictures, ...(S.foliage.accents ?? [])]) assert.ok(p.uv[2] <= uv[0] || p.uv[0] >= uv[2] || p.uv[3] <= uv[1] || p.uv[1] >= uv[3], `${key}: a leaf lies on the ${slots[i]}`);
    });
  }
});

test('a fig grows as a broad low bush of several stems, its leaves toward the ends of its shoots', () => {
  const { params, foliage } = SPECIES.fig; let wide = 0, high = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { stems } = generateSkeleton(structuredClone(params), new Rng(`fig:${seed}`)), points = stems.flatMap((s) => s.points), out = (p) => Math.hypot(p.x, p.z);
    assert.ok(stems.filter((s) => s.level === 0).length >= 5, 'several stems'); wide += Math.max(...points.map(out)) * 2; high += Math.max(...points.map((p) => p.y));
    for (const p of points) assert.ok(out(p) < 0.7 || p.y > 0, `seed ${seed}: wood under the ground, ${p.y.toFixed(2)} m, ${out(p).toFixed(2)} m from the middle`);
    const shoots = stems.filter((s) => s.level === params.levels - 1); assert.ok(shoots.length > 150, `${shoots.length} shoots`);
    const thick = shoots.map((s) => s.radii.at(-1) * 2000).sort((a, b) => a - b)[shoots.length >> 1]; assert.ok(thick > 7 && thick < 16, `shoots ${thick.toFixed(0)} mm through at their ends`);
  }
  assert.ok(wide > high * 1.4, `${(wide / 12).toFixed(1)} m wide, ${(high / 12).toFixed(1)} m high`); assert.ok(high / 12 > 2.8 && high / 12 < 4.4); assert.ok(foliage.startFrac >= 0.4);
});
