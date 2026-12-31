// American pokeweed: thick stems from one root that fork and fork again, a large leaf at every joint and opposite some of them a raceme, white in June, green in August, black in October; broken pale stems in winter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { SPECIES, generate, getSchema } from '../src/api/seedthree.js';
import { herbNodes, onStem } from '../src/core/herb-leaves.js';
import { growRaceme, planRacemes } from '../src/core/racemes.js';
import { Rng } from '../src/core/rng.js';

const root = fileURLToPath(new URL('../', import.meta.url)), S = SPECIES.pokeweed, SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], DEG = 180 / Math.PI, UP = new Vector3(0, 1, 0), recipe = (n) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/${n}.json`, 'utf8')), mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
const part = (level, end) => { let m = null; level.object.traverse((o) => { if (o.isMesh && o.name.endsWith(end)) m = o; }); return m; }, triangles = (level) => { let n = 0; level.object.traverse((o) => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; };
const grown = (seed, controls = {}) => { const made = generate({ species: 'pokeweed', seed, controls }), stems = made.group.userData.stems; return { ...made, stems, ends: stems.filter((s) => s.terminal), leaves: part(made.group.levels[0], '_leaves').userData.plan.leaves }; };
const at = (season, more = {}) => S.resolve({ ...S, season, foliage: { ...S.foliage, ...more } }).foliage, racemes = (seed, season = 1, more = {}) => { const { stems, ends } = grown(seed); return [...planRacemes(ends, stems, at(season, more), new Rng(1), S.bloomStalks).entries()].map(([k, v]) => ({ ...k, ...v })); }, sum = (list, k) => list.reduce((n, h) => n + h.piece.count[k], 0);

test('its pictures are there and come from CC0 photographs', () => {
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/pokeweed_leaves_${map}.png`), map); for (const map of ['albedo', 'normal', 'orm']) assert.ok(existsSync(`${root}assets/leaves/pokeweed_flowers_${map}.png`), map); for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/pokeweed_stem_${map}.png`), map);
  for (const n of ['leaves', 'flowers', 'stem']) { const photos = Object.values(recipe(`pokeweed_${n}`).photos); assert.ok(photos.length >= 2 && photos.every((p) => p.license === 'CC0' && /inaturalist\.org\/observations\/\d+$/.test(p.page)), n); }
});

test('as high as a man and higher, on several stems as thick as a thumb that fork', () => {
  const high = []; for (const seed of SEEDS) {
    const { stems, ends } = grown(seed), below = new Set(stems.flatMap((s) => s.children)), feet = stems.filter((s) => !below.has(s)), top = Math.max(...ends.map((s) => s.points.at(-1).y)); high.push(top); assert.ok(top > 1.3 && top < 2.8, `${top.toFixed(2)} m`); assert.ok(feet.length >= 3 && feet.length <= 9, `${feet.length} stems`);
    assert.ok(Math.max(...feet.map((s) => s.radii[0])) > 0.011, 'as a thumb'); assert.ok(feet.filter((s) => s.children.length > 1).length >= feet.length * 0.6, 'they fork'); assert.ok(ends.length >= feet.length * 2);
  }
  assert.ok(mean(high) > 1.6 && mean(high) < 2.3, `${mean(high).toFixed(2)} m on the middle`);
});

test('a leaf at every joint, one after the other round the stem, the largest a foot long: hanging below, standing out above, small and upright at the tips', () => {
  for (const seed of SEEDS.slice(0, 5)) {
    const { stems, ends, leaves } = grown(seed), beds = herbNodes(ends, stems, S.foliage.herb), place = (l) => beds[l.stem].nodes.find((q) => q.i === l.node).s, tip = (l) => l.spine.C.at(-1).y - l.foot.y; assert.ok(leaves.length > 220, `${leaves.length}`); const long = leaves.map((l) => l.long); assert.ok(Math.max(...long) > 0.27 && Math.max(...long) < 0.42, `${Math.max(...long).toFixed(2)}`);
    assert.equal(new Set(leaves.map((l) => `${l.stem}:${l.node}`)).size, leaves.length, 'one to a joint'); const low = leaves.filter((l) => place(l) < 0.4), last = leaves.filter((l) => place(l) > 0.985); assert.ok(low.filter((l) => tip(l) < -0.4 * l.long).length > low.length * 0.7, 'the lower ones hang'); assert.ok(mean(last.map((l) => l.long)) < mean(low.map((l) => l.long)) * 0.6); assert.ok(mean(last.map((l) => l.spine.D[0].y)) > 0.4, 'the last stand up');
    for (const l of leaves) { const q = onStem(beds[l.stem].stem, l.t); assert.ok(l.foot.distanceTo(q.p) < q.r + 0.085, 'on its stem'); }
  }
});

test('a leaf\'s place is counted up the whole plant, and its branch\'s lean does not turn it over', () => {
  const { stems, ends } = grown(4), beds = herbNodes(ends, stems, S.foliage.herb), of = (s) => beds.find((b) => b.stem === s); for (const s of stems) for (const c of s.children) assert.ok(of(c).nodes[0].s > of(s).nodes.at(-1).s - 0.12 && of(c).nodes[0].s < of(s).nodes.at(-1).s + 0.25, 'it goes on through a fork'); for (const s of ends) assert.ok(of(s).nodes.at(-1).s > 0.45 && of(s).nodes.at(-1).s <= 1 + 1e-9);
  const { leaves } = grown(4), faces = leaves.map((l) => l.spine.N[3].y); assert.ok(faces.filter((y) => y < -0.35).length < leaves.length * 0.12, 'nearly every leaf shows its upper side to the sky');
});

test('a raceme leaves its joint opposite the leaf; the topmost of a shoot is the youngest', () => {
  let many = 0; for (const seed of SEEDS.slice(0, 6)) {
    const { stems, ends } = grown(seed), beds = new Map(herbNodes(ends, stems, S.foliage.herb).map((b) => [b.stem, b])), all = racemes(seed); many += all.length; assert.ok(all.length >= 10 && all.length < 75, `${all.length} racemes`);
    for (const h of planRacemes(ends, stems, at(1), new Rng(1), S.bloomStalks)) { const [{ stem, i }, v] = h, q = beds.get(stem).nodes.find((n) => n.i === i); assert.ok(v.centre.distanceTo(q.p) < 1e-6); const out = v.piece.plan.points[2].clone().sub(v.piece.plan.points[0]), leaf = q.x.clone().multiplyScalar(Math.cos(q.az)).addScaledVector(q.z, Math.sin(q.az)); assert.ok(out.dot(leaf) < 0, 'on the other side'); }
    const shoots = Map.groupBy(all.filter((h) => !h.stem.children.length), (h) => h.stem); for (const list of shoots.values()) { list.sort((a, b) => b.i - a.i); for (let n = 1; n < list.length; n++) assert.ok(list[n].piece.plan.age > list[n - 1].piece.plan.age - 0.05); }
  }
  assert.ok(many / 6 > 18); assert.equal(racemes(3, 1, { racemes: 0 }).length, 0);
});

test('its year: shoots in May, white flowers in June, green berries in August, black ones and red leaves in October, broken stems that lie on the ground in winter', () => {
  assert.equal(getSchema('pokeweed').shape.find(({ key }) => key === 'season').default, 1); const [june, august, october] = [1, 2, 3].map((s) => racemes(3, s));
  assert.ok(sum(june, 'flower') > 120 && sum(june, 'ripe') + sum(june, 'turning') < 12, 'no ripe berry in June'); assert.ok(sum(august, 'green') > sum(august, 'ripe') && sum(august, 'green') > sum(august, 'flower')); assert.ok(sum(october, 'ripe') > 0.6 * (sum(october, 'green') + sum(october, 'turning') + sum(october, 'ripe') + sum(october, 'star')) && sum(october, 'flower') === 0); assert.ok(sum(racemes(3, 3, { eaten: 1 }), 'star') > sum(october, 'star') * 1.7, 'birds');
  const hang = (list) => mean(list.map((h) => { const { points } = h.piece.plan; return points.at(-1).y - points[4].y; })); assert.ok(hang(october) < -0.05 && hang(october) < hang(june) - 0.05, 'under their load they hang');
  const [may, summer, autumn, winter] = [0, 1, 3, 4].map((season) => grown(3, { season })), tall = (g) => Math.max(...g.stems.map((s) => s.points.at(-1).y)); assert.ok(tall(may) < tall(summer) * 0.6); assert.ok(!summer.leaves.some((l) => l.cell === 'turned') && autumn.leaves.some((l) => l.cell === 'turned') && autumn.leaves.length < summer.leaves.length * 0.85); assert.equal(winter.leaves.length, 0); assert.ok(winter.stems.every((s) => s.unseen));
  const sticks = [...planRacemes(winter.ends, winter.stems, at(4), new Rng(1), S.bloomStalks).values()]; assert.ok(sticks.length >= 3); const spots = sticks.flatMap((h) => h.piece.sticks.flatMap(({ at: line }) => line.filter((p) => p.lengthSq() > 0).map((p) => p.y))); assert.ok(Math.min(...spots) > S.plantSink && spots.filter((y) => y < 0.06).length > 6, 'many of them have come down to the ground'); assert.ok(S.params.barkAtlas.regionU > 0 && S.resolve({ ...S, season: 3 }).params.barkAtlas.regionU < 0, 'its stems are magenta in October');
});

test('a berry is round, as large as a pea, the green ones smaller, and wears its own skin', () => {
  const k = { ...at(3), y: UP.clone(), out: new Vector3(1, 0, 0), from: new Vector3(), long: 0.13, bare: 0.24, thick: 0.0016, count: 34, pedicel: 0.0075, rise: 50, spread: 0.45, berry: 0.0046, size: 1, eaten: 0, stage: 1.1 }, map = { pieces: S.bloomStalks.pieces }, ripe = growRaceme(k, 'ripe', map), young = growRaceme({ ...k, stage: 0.5 }, 'ripe', map); assert.equal(ripe.plan.units.length, young.plan.units.length);
  for (const u of ripe.plan.units) assert.ok(u.r > 0.0036 && u.r < 0.0056, `${(u.r * 2000).toFixed(1)} mm`); assert.ok(mean(young.plan.units.filter((u) => u.part === 'green').map((u) => u.r)) < mean(ripe.plan.units.map((u) => u.r))); const n = ripe.lods.map((g) => g.index.count / 3); assert.ok(n[0] > n[1] * 2.5 && n[1] > n[2] * 4, n.join(' / '));
  const U = ripe.lods[0].attributes.uv, P = ripe.lods[0].attributes.position, [u0, v0, u1, v1] = map.pieces.berry.ripe[0].uv; let on = 0; for (let i = 0; i < U.count; i++) if (U.getX(i) >= u0 && U.getX(i) <= u1 && U.getY(i) >= v0 && U.getY(i) <= v1) on++; assert.ok(on > U.count * 0.5, 'most of it is berries'); for (let i = 0; i < P.count; i++) assert.ok(Number.isFinite(P.getX(i) + P.getY(i) + P.getZ(i)));
});

test('nothing hangs in the air or lies in the ground, in twenty seeds and at the ends of the dials', () => {
  const look = (seed, controls) => { const { group } = grown(seed, controls); for (const [k, level] of group.levels.slice(0, 3).entries()) for (const end of ['_leaves', '_blooms']) { const P = part(level, end)?.geometry.attributes.position; if (controls.season === 4 && end === '_blooms') continue; for (let i = 0; P && i < P.count; i++) assert.ok(P.getY(i) > S.plantSink - 1e-4, `seed ${seed}, level ${k}${end}, ${JSON.stringify(controls)}: ${P.getY(i).toFixed(3)}`); } };
  for (let seed = 1; seed <= 20; seed++) look(seed, {}); for (const [i, c] of [{ height: 0.3, leafSize: 0.36 }, { height: 1.3, forks: 4 }, { stems: 1, forks: 1 }, { stems: 10, leaves: 1.8 }, { racemes: 5, racemeLong: 0.24, headSize: 1.5, height: 0.3, season: 3 }, { armLength: 0.75, girth: 0.026 }, { season: 0 }, { season: 2 }, { season: 4, stems: 10 }, { season: 4, height: 0.3 }].entries()) look(i + 1, c);
});

test('its triangles: at most some 46, 18 and 6 thousand on the middle of twelve seeds', () => {
  const all = SEEDS.map((seed) => grown(seed).group.levels.slice(0, 3).map(triangles)), m = [0, 1, 2].map((k) => mean(all.map((a) => a[k]))); assert.ok(m[0] < 46000 && m[1] < 18000 && m[2] < 6000, m.map((n) => Math.round(n)).join(' / ')); assert.ok(Math.max(...all.map((a) => a[0])) < 64000, `${Math.max(...all.map((a) => a[0]))}`);
});
