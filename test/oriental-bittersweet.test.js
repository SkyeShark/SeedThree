// Oriental bittersweet: a woody vine that winds to the right round young trees, fences and itself; a leaf at every joint, green fruit in June, yellow in September, in October split in three round a scarlet heart, on bare stems in winter.
// (How it winds, and that nothing of it floats or sinks: twining.test.js.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { generate, SPECIES } from '../src/api/seedthree.js';
import { planHeads } from '../src/core/flower-heads.js';
import { generateTwiner } from '../src/core/twining.js';
import { Rng } from '../src/core/rng.js';
import { applySpeciesControls } from '../src/ui/controls.js';

const root = fileURLToPath(new URL('../', import.meta.url)), S = SPECIES.orientalBittersweet, SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], ON = ['tree', 'rails', 'wires', 'thicket', 'ground'], recipe = (n) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/${n}.json`, 'utf8')), mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
const vine = (seed, controls = {}) => { const s = applySpeciesControls(S, controls), g = generateTwiner(s.params, new Rng(`${S.name}:${seed}`)); return { ...g, s, leaves: g.terminalStems.filter((t) => !t.leafless), hang: () => planHeads(g.terminalStems, g.stems, s.foliage, new Rng(`${S.name}:${seed}:blooms`), S.bloomStalks) }; };
const fruits = (seed, controls) => [...vine(seed, controls).hang().values()].flatMap((b) => b.piece.units.map((u) => ({ ...u, key: b.centre }))), count = (list, part) => list.filter((u) => u.part === part).length;
/** From a point to the skin of the stem it stands on. */
const off = (p, g) => { let best = Infinity; for (let i = 1; i < g.points.length; i++) { const a = g.points[i - 1], ab = g.points[i].clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / Math.max(1e-12, ab.lengthSq()))); best = Math.min(best, p.distanceTo(a.clone().addScaledVector(ab, t)) - (g.radii[i - 1] + (g.radii[i] - g.radii[i - 1]) * t)); } return best; };

test('its pictures are there, come from CC0 photographs and scans, and weigh no more than six megabytes', () => {
  const files = [...['albedo', 'normal', 'roughness', 'translucency'].map((m) => `leaves/oriental_bittersweet_seasons_${m}`), ...['albedo', 'normal', 'orm'].map((m) => `leaves/oriental_bittersweet_fruit_${m}`), ...['albedo', 'normal', 'roughness'].map((m) => `bark/oriental_bittersweet_${m}`)].map((f) => `${root}assets/${f}.png`);
  for (const f of files) assert.ok(existsSync(f), f); const all = files.reduce((n, f) => n + statSync(f).size, 0); assert.ok(all < 6e6, `${(all / 1e6).toFixed(2)} MB`);
  const said = [...Object.values(recipe('oriental_bittersweet_bark').photos), ...recipe('oriental_bittersweet_fruit').photos, recipe('oriental_bittersweet_round').source, recipe('oriental_bittersweet_pointed').source]; assert.ok(said.length >= 8); for (const p of said) { assert.equal(p.license, 'CC0'); assert.match(p.page, /inaturalist\.org\/observations\/\d+$/); }
});

test('a leaf at every joint of every young stem, two to three inches long, on its wood and above the ground', () => {
  for (const on of ON) for (const seed of [1, 2]) {
    const g = vine(seed, { climbs: on }), of = new Map(g.strands.map((q) => [q.strand.key, q])), long = S.foliage.clusterSize * 0.453; assert.ok(g.leaves.length > 2200, `${on} ${seed}: ${g.leaves.length} leaves`); assert.ok(long > 0.06 && long < 0.09, `${(long * 100).toFixed(1)} cm`);
    for (const [i, t] of g.leaves.entries()) { if (i % 7 === 0) assert.ok(off(t.points[0], of.get(t.of)) < 0.0012, `${on} ${seed}: ${t.key} stands ${(off(t.points[0], of.get(t.of)) * 1000).toFixed(1)} mm off its stem`); assert.ok(t.points[0].y > 0 && t.points[1].y > 0, `${t.key} in the ground`); }
    assert.equal(new Set(g.terminalStems.map((t) => t.key)).size, g.terminalStems.length, 'one to a joint');
  }
  const { terminalStems } = vine(3), byStem = Map.groupBy(terminalStems, (t) => t.of); let turns = 0, all = 0; for (const list of byStem.values()) for (let i = 1; i < list.length; i++) { const [a, b] = [list[i - 1].axil, list[i].axil]; if (Math.abs(a.on.y) > 0.6 || a.pole || b.pole) continue; all++; /* (round one that stands or hangs) */ const side = new Vector3().crossVectors(a.on, new Vector3(0, 1, 0)); if (side.dot(a.way) * side.dot(b.way) < 0) turns++; } assert.ok(turns > 0.95 * all, `to one side and to the other: ${turns} of ${all}`);
});

test('its fruit hangs in the axils along whole shoots, at the same places all year: green in June, yellow in September, split round a scarlet heart in October, and in winter the valves and some of the fruit are gone', () => {
  for (const seed of [1, 4]) {
    const [june, september, october, winter] = [0, 1, 2, 3].map((season) => fruits(seed, { season })); assert.ok(june.length > 200, `${june.length}`); assert.equal(count(june, 'green'), june.length); assert.ok(count(september, 'yellow') > 0.8 * september.length && !count(september, 'heart')); assert.ok(count(october, 'heart') > 0.8 * october.length && !count(october, 'green')); assert.equal(count(winter, 'heart'), winter.length); assert.ok(winter.length < 0.92 * october.length && winter.length > 0.6 * october.length);
    const valves = (list) => mean(list.filter((u) => u.part === 'heart').map((u) => u.valves.length)); assert.ok(valves(october) > 2.6 && valves(winter) < 2.2 && valves(winter) > 0.8, `${valves(october).toFixed(1)} valves on a heart in October, ${valves(winter).toFixed(1)} in winter`);
    assert.ok(mean(june.map((u) => u.r)) < mean(september.map((u) => u.r)) * 0.85); for (const u of [...september, ...october]) assert.ok(u.r > 0.0032 && u.r < 0.0052, `${(u.r * 2000).toFixed(1)} mm`);
    const places = new Set(june.map((u) => u.key.toArray().map((v) => v.toFixed(5)).join())); for (const u of october) assert.ok(places.has(u.key.toArray().map((v) => v.toFixed(5)).join()), 'at another place than in June');
  }
  const { hang, strands } = vine(2, { season: 2 }), of = new Map(strands.map((q) => [q.strand.key, q])), plan = hang(); for (const [{ stem }, b] of plan) { assert.ok(off(b.centre, of.get(stem.of)) < 0.0012, 'its stalk begins on a stem'); for (const u of b.piece.units) assert.ok(u.at.length() < 0.03 && b.centre.y + u.at.y > -0.01); }
  const shoots = Map.groupBy([...plan.keys()], ({ stem }) => stem.of); assert.ok([...shoots.values()].filter((l) => l.length >= 3).length > 0.4 * shoots.size, 'several axils of one shoot bear');
});

test('more fruit with the dial, and what hung there hangs there still; none at its lower end', () => {
  assert.equal(fruits(3, { fruit: 0 }).length, 0); let before = null; for (const fruit of [0.1, 0.35, 0.7, 1]) { const now = new Set(fruits(3, { fruit, season: 2 }).map((u) => u.key.toArray().map((v) => v.toFixed(5)).join())); if (before) { assert.ok(now.size > before.size * 1.2); for (const k of before) assert.ok(now.has(k)); } before = now; }
});

test('its year: every leaf in June, two in three left in October, none in winter, when no shoot is green any more', () => {
  const [june, september, october, winter] = [0, 1, 2, 3].map((season) => vine(5, { season })); assert.equal(june.leaves.length, september.leaves.length); assert.ok(october.leaves.length < 0.75 * june.leaves.length && october.leaves.length > 0.5 * june.leaves.length); assert.equal(winter.leaves.length, 0); assert.equal(winter.terminalStems.length, june.terminalStems.length, 'the axils stay');
  const wears = (g) => g.stems.filter((s) => s.wear && s.wear(0.01, 0.3)[0] > S.params.climb.skins.shoot.u[0] - 0.01).length; assert.ok(wears(june) > 60); assert.equal(wears(winter), 0); for (const [i, g] of [june, september, october].entries()) assert.ok(g.s.foliage.pictures.length === [2, 6, 6][i]);
  assert.deepEqual([june, winter].map((g) => g.strands.map((q) => q.reach.toFixed(5)).join()), Array(2).fill(october.strands.map((q) => q.reach.toFixed(5)).join()), 'the same vine in every season');
});

test('the thing it climbs can be left out, and the vine stays as it is', () => {
  for (const on of ['tree', 'rails', 'wires']) { const with_ = vine(2, { climbs: on }), without = vine(2, { climbs: on, host: 0 }), skin = (g) => g.strands.map((q) => q.points.map((p) => p.toArray().map((v) => v.toFixed(5)).join()).join()).join(); assert.ok(with_.stems.some((s) => s.level === 0)); assert.ok(!without.stems.some((s) => s.level === 0)); assert.equal(skin(with_), skin(without)); }
});

test('its triangles, tree or fence and fruit and all: some sixty, thirty and twelve thousand on the middle of the seeds', () => {
  const read = (seed, controls) => generate({ species: 'orientalBittersweet', seed, controls }).stats.perLod.map((l) => l.triangles);
  for (const on of ON) { const all = (on === 'tree' ? SEEDS.slice(0, 6) : [1, 2, 3]).map((seed) => read(seed, { climbs: on, season: on === 'tree' && seed % 2 ? 2 : 0 })), m = [0, 1, 2].map((k) => mean(all.map((a) => a[k]))); assert.ok(m[0] < 64000 && m[1] < 32000 && m[2] < 14000, `${on}: ${m.map((n) => Math.round(n)).join(' / ')}`); assert.ok(Math.max(...all.map((a) => a[0])) < 76000, `${on}: ${all.map((a) => a[0]).join(', ')}`); }
});
