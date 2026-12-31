// Eastern skunk cabbage: everything out of the ground: mottled hoods with a yellow club in March, leaves that unroll in April, great rosettes in June, yellow ones and the dark fruit in August.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SPECIES, generate, getSchema } from '../src/api/seedthree.js';
import { planSpathes } from '../src/core/spathes.js';
import { Rng } from '../src/core/rng.js';

const root = fileURLToPath(new URL('../', import.meta.url)), S = SPECIES.skunkCabbage, SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], recipe = (n) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/${n}.json`, 'utf8')), mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
const part = (level, end) => { let m = null; level.object.traverse((o) => { if (o.isMesh && o.name.endsWith(end)) m = o; }); return m; }, triangles = (level) => { let n = 0; level.object.traverse((o) => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; };
const at = (season, more = {}) => S.resolve({ ...S, season, foliage: { ...S.foliage, ...more } }).foliage;
const grown = (seed, controls = {}) => { const made = generate({ species: 'skunkCabbage', seed, controls }), stems = made.group.userData.stems; return { ...made, stems, ends: stems.filter((s) => s.terminal), leaves: part(made.group.levels[0], '_leaves').userData.plan.leaves }; };
const standing = (seed, season, more = {}) => { const { stems, ends } = grown(seed, { season }); return [...planSpathes(ends, stems, at(season, more), new Rng(1), S.bloomStalks).values()]; }, parts = (list, k) => list.flatMap((h) => h.piece.parts.filter((p) => p.part === k).map((p) => ({ ...p, x: p.at.x + h.centre.x, z: p.at.z + h.centre.z })));

test('its pictures are there and come from CC0 photographs', () => {
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/skunk_cabbage_leaves_${map}.png`), map); for (const map of ['albedo', 'normal', 'orm']) assert.ok(existsSync(`${root}assets/leaves/skunk_cabbage_flowers_${map}.png`), map); for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/skunk_cabbage_stalk_${map}.png`), map);
  for (const n of ['leaves', 'flowers', 'stalk']) { const photos = Object.values(recipe(`skunk_cabbage_${n}`).photos); assert.ok(photos.length >= 1 && photos.every((p) => p.license === 'CC0' && /inaturalist\.org\/observations\/\d+$/.test(p.page)), n); }
});

test('nothing of a stem is seen: every leaf comes out of the ground at one of a few crowns', () => {
  for (const seed of SEEDS) { const { stems, leaves } = grown(seed); assert.ok(stems.every((s) => s.unseen)); assert.ok(stems.length >= 3 && stems.length <= 10, `${stems.length} crowns`); assert.ok(leaves.length >= stems.length * 5 && leaves.length <= stems.length * 11); assert.ok(leaves.every((l) => l.node === -1 && l.stalk?.path[0].y < 0.05)); }
});

test('the leaves of June are as long as a forearm on stout stalks, the outer ones spread, the inner ones upright', () => {
  const long = []; for (const seed of SEEDS.slice(0, 8)) { const { leaves } = grown(seed), top = Math.max(...leaves.map((l) => Math.max(...l.spine.C.map((c) => c.y)))); long.push(...leaves.map((l) => l.long)); assert.ok(top > 0.4 && top < 0.85, `${top.toFixed(2)} m high`); const lean = (l) => l.spine.D[2].y; const of = Map.groupBy(leaves, (l) => l.stem); for (const list of of.values()) assert.ok(lean(list.at(-1)) > lean(list[0]), 'the last one is the steepest'); }
  assert.ok(mean(long) > 0.3 && Math.max(...long) > 0.42 && Math.max(...long) < 0.62, `${mean(long).toFixed(2)}, most ${Math.max(...long).toFixed(2)} m`);
});

test('its year: hoods in March, steep young leaves in April, great ones and no hood in June, yellow ones and fruit in August', () => {
  assert.equal(getSchema('skunkCabbage').shape.find(({ key }) => key === 'season').default, 2); const seen = [0, 1, 2, 3].map((s) => SEEDS.slice(0, 6).flatMap((seed) => standing(seed, s))), n = (s, k) => parts(seen[s], k).length; assert.ok(n(0, 'hood') > n(1, 'hood') && n(1, 'hood') > 0 && !n(2, 'hood') && !n(3, 'hood')); assert.ok(n(0, 'spike') > 12 && !n(2, 'spike')); assert.ok(n(3, 'fruit') > 8 && !n(0, 'fruit') && !n(2, 'fruit'));
  const [march, april, june, august] = [0, 1, 2, 3].map((season) => grown(3, { season }).leaves), long = (l) => mean(l.map((q) => q.long)); assert.equal(march.length, 0); assert.ok(april.every((l) => l.cell === 'young') && long(april) < long(june) * 0.65); assert.ok(mean(april.map((l) => l.spine.D[2].y)) > mean(june.map((l) => l.spine.D[2].y)) + 0.1, 'steep'); assert.ok(august.length < june.length * 0.65 && august.some((l) => l.cell === 'fading') && !june.some((l) => l.cell === 'fading'));
});

test('hoods stand beside one another and not in one another, each of its own size, some red, some dark', () => {
  const all = []; for (const seed of SEEDS) { const list = standing(seed, 0); for (const h of list) { const own = h.piece.parts.filter((p) => p.part === 'hood'); for (const [i, p] of own.entries()) for (const q of own.slice(0, i)) assert.ok(Math.hypot(p.at.x - q.at.x, p.at.z - q.at.z) > 0.045, 'side by side'); } all.push(...parts(list, 'hood')); }
  assert.ok(all.length > 60 && new Set(all.map((p) => p.dark)).size === 2); assert.ok(Math.max(...all.map((p) => p.size)) > Math.min(...all.map((p) => p.size)) * 1.3); const one = standing(3, 0)[0].piece, tall = one.height; assert.ok(tall > 0.08 && tall < 0.2, `${(tall * 1000).toFixed(0)} mm`);
  for (const g of one.lods) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) assert.ok(Number.isFinite(P.getX(i) + P.getY(i) + P.getZ(i))); } const n = one.lods.map((g) => g.index.count / 3); assert.ok(n[0] > n[1] * 3 && n[1] > n[2] * 1.6, n.join(' / ')); assert.equal(standing(3, 0, { hoods: 0, spikes: 0 }).length, 0);
});

test('nothing hangs in the air or lies in the ground, in twenty seeds and at the ends of the dials', () => {
  const look = (seed, controls) => { const { group } = grown(seed, controls); for (const [k, level] of group.levels.slice(0, 3).entries()) { const P = part(level, '_leaves').geometry.attributes.position; for (let i = 0; i < P.count; i++) assert.ok(P.getY(i) > -1e-4, `seed ${seed}, level ${k}, ${JSON.stringify(controls)}: ${P.getY(i).toFixed(3)}`); const B = part(level, '_blooms')?.geometry.attributes.position; if (!B) continue; let low = Infinity; for (let i = 0; i < B.count; i++) low = Math.min(low, B.getY(i)); assert.ok(low < S.plantSink + 0.005 && low > -0.05, `hoods stand in the ground: ${low.toFixed(3)}`); } };
  for (let seed = 1; seed <= 20; seed++) look(seed, {}); for (const [i, c] of [{ stems: 1, patch: 0.05 }, { stems: 14, patch: 1.6, leaves: 1.8 }, { leafSize: 0.6, leaves: 0.4 }, { leafSize: 0.2 }, { season: 0 }, { season: 0, hoods: 5, spikes: 5, hoodSize: 1.5, hoodOpen: 1.4 }, { season: 1 }, { season: 3 }, { season: 3, fruitShare: 1 }].entries()) look(i + 1, c);
});

test('its triangles: at most some 20, 8 and 3 thousand on the middle of twelve seeds, whatever the season', () => {
  for (const season of [0, 1, 2, 3]) { const all = SEEDS.map((seed) => grown(seed, { season }).group.levels.slice(0, 3).map(triangles)), m = [0, 1, 2].map((k) => mean(all.map((a) => a[k]))); assert.ok(m[0] < 20000 && m[1] < 8000 && m[2] < 3000, `${season}: ${m.map((n) => Math.round(n)).join(' / ')}`); }
});
