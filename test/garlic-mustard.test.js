// Garlic mustard: a drift of plants of two years, rosettes of kidney-shaped leaves and flowering stems with triangular ones; white crosses in April and May, long pods in June, straw from July.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { SPECIES, generate, getSchema } from '../src/api/seedthree.js';
import { herbNodes, onStem } from '../src/core/herb-leaves.js';
import { growCross, planCrosses } from '../src/core/cross-flowers.js';
import { Rng } from '../src/core/rng.js';

const root = fileURLToPath(new URL('../', import.meta.url)), S = SPECIES.garlicMustard, SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], recipe = (n) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/${n}.json`, 'utf8')), mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
const part = (level, end) => { let m = null; level.object.traverse((o) => { if (o.isMesh && o.name.endsWith(end)) m = o; }); return m; }, triangles = (level) => { let n = 0; level.object.traverse((o) => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; };
const at = (season, more = {}) => S.resolve({ ...S, season, foliage: { ...S.foliage, ...more } }).foliage;
const grown = (seed, controls = {}) => { const made = generate({ species: 'garlicMustard', seed, controls }), stems = made.group.userData.stems, ends = stems.filter((s) => s.terminal), below = new Set(stems.flatMap((s) => s.children)); return { ...made, stems, ends, feet: stems.filter((s) => !below.has(s)), leaves: part(made.group.levels[0], '_leaves').userData.plan.leaves }; };
const heads = (seed, season, more = {}) => { const { stems, ends } = grown(seed, { season }); return [...planCrosses(ends, stems, at(season, more), new Rng(1), S.bloomStalks).values()]; }, sum = (list, k) => list.reduce((n, h) => n + h.piece.count[k], 0);

test('its pictures are there and come from CC0 photographs', () => {
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/garlic_mustard_leaves_${map}.png`), map); for (const map of ['albedo', 'normal', 'orm']) assert.ok(existsSync(`${root}assets/leaves/garlic_mustard_flowers_${map}.png`), map); for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/garlic_mustard_stem_${map}.png`), map);
  for (const n of ['leaves', 'flowers', 'stem']) { const photos = Object.values(recipe(`garlic_mustard_${n}`).photos); assert.ok(photos.length >= 2 && photos.every((p) => p.license === 'CC0' && /inaturalist\.org\/observations\/\d+$/.test(p.page)), n); }
});

test('each plant of the drift is in its first year or in its second: a rosette and no stem, or a stem and no rosette', () => {
  let young = 0, all = 0; for (const seed of SEEDS) {
    const { stems, ends, feet, leaves } = grown(seed), beds = herbNodes(ends, stems, at(2).herb); assert.ok(feet.length >= 11 && feet.length <= 32, `${feet.length} plants`); all += feet.length; young += beds.filter((b) => b.young && b.root).length;
    for (const [k, b] of beds.entries()) { const own = leaves.filter((l) => l.stem === k); assert.equal(!!b.stem.unseen, !!b.young, 'a rosette has no stem'); if (b.young) assert.ok(own.every((l) => l.cell === 'kidney' && l.node === -1)); else assert.ok(own.every((l) => l.cell !== 'kidney' && l.node >= 0)); if (b.young && b.root) assert.ok(own.length >= 3, `${own.length} leaves`); }
  }
  assert.ok(young / all > 0.28 && young / all < 0.52, `${(young / all).toFixed(2)} of them are young`); assert.equal(new Set(grown(3, { firstYear: 1 }).leaves.map((l) => l.cell)).size, 1); assert.ok(!grown(3, { firstYear: 0 }).leaves.some((l) => l.cell === 'kidney'));
});

test('kidney leaves lie open to the sky on long stalks near the ground; those of a stem are triangular and smaller from node to node', () => {
  for (const seed of SEEDS.slice(0, 5)) {
    const { stems, ends, leaves } = grown(seed), beds = herbNodes(ends, stems, at(2).herb), low = leaves.filter((l) => l.cell === 'kidney'), high = leaves.filter((l) => l.cell !== 'kidney'), place = (l) => beds[l.stem].nodes.find((q) => q.i === l.node).s;
    assert.ok(low.every((l) => Math.max(...l.spine.C.map((c) => c.y)) < 0.16 && l.long < 0.06)); assert.ok(low.filter((l) => l.spine.N[4].y > 0.6).length > low.length * 0.75, 'open to the sky'); const bare = mean(low.map((l) => l.stalk ? l.stalk.path.at(-1).distanceTo(l.stalk.path[0]) : 0)); assert.ok(bare > 0.035 && bare < 0.1, `on stalks of ${(bare * 1000).toFixed(0)} mm`);
    assert.ok(mean(high.filter((l) => place(l) > 0.85).map((l) => l.long)) < mean(high.filter((l) => place(l) < 0.5).map((l) => l.long)) * 0.75); for (const l of high) { const q = onStem(beds[l.stem].stem, l.t); assert.ok(l.foot.distanceTo(q.p) < q.r + 0.09, 'on its stem'); }
  }
});

test('the stems are from knee to hip high and bear one head on every end', () => {
  const tall = []; for (const seed of SEEDS) { const { ends, stems } = grown(seed), up = ends.filter((s) => !s.unseen), list = heads(seed, 2); tall.push(Math.max(...up.map((s) => s.points.at(-1).y))); assert.equal(list.length, up.length); for (const h of list) { const at = up.find((s) => s.points.at(-1).distanceTo(h.centre) < 1e-6); assert.ok(at, 'on an end'); } assert.ok(stems.length); }
  assert.ok(mean(tall) > 0.45 && mean(tall) < 1, `${mean(tall).toFixed(2)} m`); assert.equal(heads(3, 2, { bloomShare: 0 }).length, 0);
});

test('its year: rosettes in March, flowers in April and May, pods in June, straw from July with the young ones still green', () => {
  assert.equal(getSchema('garlicMustard').shape.find(({ key }) => key === 'season').default, 2); const [march, april, june, july] = [0, 1, 2, 3].map((s) => heads(3, s)); assert.equal(march.length, 0);
  assert.ok(sum(april, 'flower') > sum(april, 'pod') && sum(april, 'bud') > 20, 'buds and flowers'); assert.ok(sum(june, 'pod') > 12 * sum(june, 'flower') && sum(june, 'flower') + sum(heads(5, 2), 'flower') > 0, 'pods, and here and there a last flower'); assert.ok(sum(july, 'pod') > 100 && sum(july, 'flower') === 0 && july.every((h) => h.piece.plan.k.dry));
  const long = (list) => mean(list.flatMap((h) => h.piece.plan.units.filter((u) => u.part === 'pod').map((u) => u.long))); assert.ok(long(june) > 0.032 && long(june) < 0.06, `${(long(june) * 1000).toFixed(0)} mm`); const axis = (list) => mean(list.map((h) => h.piece.plan.long)); assert.ok(axis(june) > axis(april) * 1.8, 'the axis lengthens');
  const summer = grown(3, { season: 3 }); assert.ok(summer.leaves.length > 20 && summer.leaves.every((l) => l.cell === 'kidney')); const [spring] = [grown(3, { season: 0 })]; assert.ok(spring.leaves.length > 60 && spring.leaves.every((l) => l.cell === 'kidney') && spring.stems.every((s) => s.unseen));
});

test('a flower has four petals and is as large as in life; the oldest stand lowest; fewer triangles from step to step', () => {
  const k = { y: new Vector3(0, 1, 0), from: new Vector3(), thick: 0.0009, stage: 0.35, size: 1, count: 31, apart: 0.0078, pedicel: 0.0055, pod: 0.05, spread: 0.85, dry: false }, map = { pieces: S.bloomStalks.pieces }, one = growCross(k, 'a', map), older = growCross({ ...k, stage: 0.77 }, 'a', map); assert.equal(map.pieces.face.white[0].marks.length, 5); for (const q of map.pieces.face.white) assert.ok(q.long > 5.5 && q.long < 9);
  const age = one.plan.units.map((u) => u.own); for (let i = 4; i < age.length; i++) assert.ok(age[i] < age[i - 4] + 0.02, 'the younger ones above'); assert.ok(older.plan.count.pod > one.plan.count.pod * 2); const n = older.lods.map((g) => g.index.count / 3); assert.ok(n[0] > n[1] * 3 && n[1] > n[2] * 1.5, n.join(' / ')); for (const g of one.lods) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) assert.ok(Number.isFinite(P.getX(i) + P.getY(i) + P.getZ(i))); }
});

test('nothing hangs in the air or lies in the ground, in twenty seeds and at the ends of the dials', () => {
  const look = (seed, controls) => { const { group } = grown(seed, controls); for (const [k, level] of group.levels.slice(0, 3).entries()) for (const end of ['_leaves', '_blooms']) { const P = part(level, end)?.geometry.attributes.position; for (let i = 0; P && i < P.count; i++) assert.ok(P.getY(i) > S.plantSink - 1e-4, `seed ${seed}, level ${k}${end}, ${JSON.stringify(controls)}: ${P.getY(i).toFixed(3)}`); } };
  for (let seed = 1; seed <= 20; seed++) look(seed, {}); for (const [i, c] of [{ height: 0.25, leafSize: 0.11 }, { height: 1.1, branches: 1 }, { stems: 1, patch: 0.05, firstYear: 0 }, { stems: 1, patch: 0.05, firstYear: 1 }, { stems: 40, patch: 1.4, leaves: 0.4 }, { headSize: 1.6, podLong: 0.075, height: 0.25 }, { season: 0 }, { season: 1 }, { season: 3 }].entries()) look(i + 1, c);
});

test('its triangles: at most some 21, 8 and 3.2 thousand on the middle of twelve seeds', () => {
  const all = SEEDS.map((seed) => grown(seed).group.levels.slice(0, 3).map(triangles)), m = [0, 1, 2].map((k) => mean(all.map((a) => a[k]))); assert.ok(m[0] < 21000 && m[1] < 8000 && m[2] < 3200, m.map((n) => Math.round(n)).join(' / ')); assert.ok(Math.max(...all.map((a) => a[0])) < 30000, `${Math.max(...all.map((a) => a[0]))}`);
});
