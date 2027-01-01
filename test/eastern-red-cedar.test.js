// Eastern red cedar: one tree from a narrow, pointed column to a ragged old dome, its limbs dying and falling on the way (core/self-pruning.js); plumes of fine twigs at life size, dark green in
// summer and bronze in winter; berries by the thousand; needles and dead twigs within; a fluted trunk whose bark hangs in thin strips.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { generate, getSchema } from '../src/api/seedthree.js';
import { planPlates } from '../src/core/bark-plates.js';
import { cardArea, crownArea } from '../src/core/fullness.js';
import { selfPrune } from '../src/core/self-pruning.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';

const root = fileURLToPath(new URL('../', import.meta.url)), S = SPECIES.easternRedCedar, SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [JUNE, OCTOBER, WINTER] = [0, 1, 2];
const json = (path) => JSON.parse(readFileSync(root + path, 'utf8')), recipe = (piece) => json(`scripts/texture/recipes/eastern_red_cedar_${piece}.json`), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const asked = (dials = {}) => S.resolve(applySpeciesControls(S, { ...controlsFromSpecies(S), ...dials })), whole = (seed, dials) => { const s = asked(dials); return { s, stems: generateSkeleton(s.params, new Rng(`${S.name}:${seed}`)).stems }; };
const grown = (seed, dials) => { const { s, stems } = whole(seed, dials); return { s, stems: selfPrune(stems, s.params.pruned, new Rng(`${S.name}:${seed}:pruned`)) }; };
const cards = (level, name) => { const out = []; level.object.traverse((o) => { if (o.isInstancedMesh && name.test(o.name)) for (let i = 0; i < o.count; i++) out.push({ at: new Vector3().fromArray(o.instanceMatrix.array, i * 16 + 12), up: new Vector3().fromArray(o.instanceMatrix.array, i * 16 + 4) }); }); return out; };
const limbs = (stems) => stems.filter((s) => s.level === 1), middle = (s) => s.points[s.points.length >> 1], rise = (s) => s.points[1].clone().sub(s.points[0]).normalize().y;

test('eastern red cedar is registered and owns its pictures, all from free photographs and scans, and they weigh no more than a tree may', () => {
  assert.equal(S.latin, 'Juniperus virginiana'); let bytes = statSync(`${root}assets/fruits/eastern_red_cedar_strings.glb`).size;
  for (const file of [...['albedo', 'normal', 'roughness', 'translucency'].map((m) => `leaves/eastern_red_cedar_shoots_${m}`), ...['albedo', 'normal', 'roughness'].map((m) => `bark/eastern_red_cedar_${m}`)]) { assert.ok(existsSync(`${root}assets/${file}.png`), file); bytes += statSync(`${root}assets/${file}.png`).size; }
  assert.ok(bytes < 9.2e6, `${(bytes / 1e6).toFixed(1)} MB`); assert.equal(recipe('bark').scan.license, 'CC0'); assert.equal(recipe('bark').cut.metres, S.tileWorldSize); for (const k of 'abcd') assert.equal(recipe(`spray_${k}`).source.license, 'CC0', k);
});

test('young a narrow, pointed column clothed to the ground, old a dome as wide as it is high on a clear trunk; ten seeds, no two alike', () => {
  const seen = new Set();
  for (const seed of SEEDS) for (const [age, high, wide, clear] of [[0, [3.8, 6.4], [0.25, 0.55], [-0.01, 0.1]], [0.4, [7, 11], [0.3, 0.62], [0, 0.25]], [1, [8, 14], [0.7, 1.25], [0.15, 0.5]]]) {
    const { stats } = generate({ species: 'easternRedCedar', seed, controls: { age } }), { heightMeters: h, widthMeters: w, depthMeters: d } = stats.summary, { stems } = grown(seed, { age }), lowest = (Math.min(...limbs(stems).filter((l) => !l.bare).map((l) => l.points[0].y)) - 0.2) / h, share = (w + d) / 2 / h;
    assert.ok(h > high[0] && h < high[1], `age ${age}, seed ${seed}: ${h.toFixed(1)} m`); assert.ok(share > wide[0] && share < wide[1], `age ${age}, seed ${seed}: ${share.toFixed(2)} as wide as high`); assert.ok(lowest >= clear[0] && lowest < clear[1], `age ${age}, seed ${seed}: green from ${lowest.toFixed(2)} of its height up`);
    // (without its berries, which come as meshes of their own: up to eleven, five and half a thousand triangles more)
    const [near, second, third] = stats.perLod.map((l) => l.triangles); assert.ok(near < 80000 && second < 40000 && third < 14500, `levels, age ${age}, seed ${seed}: ${near}, ${second}, ${third}`); seen.add(`${h.toFixed(3)} ${w.toFixed(3)} ${d.toFixed(3)}`);
  }
  assert.equal(seen.size, SEEDS.length * 3);
});

test('the Age dial ages one tree: limbs keep their places, die and fall for good, and what is left hardly moves from step to step', () => {
  for (const seed of [1, 2, 3, 7]) {
    const dead = new Set(); let was = null, all = null;
    for (let age = 0; age <= 1.0001; age += 0.05) {
      const { stems } = grown(seed, { age }), now = new Map(limbs(stems).map((l) => [l.key, l])), high = Math.max(...stems.filter((s) => s.level === 0).map((s) => s.points.at(-1).y)); all ??= now.size; assert.ok(now.size > 10, `seed ${seed}, age ${age.toFixed(2)}: ${now.size} limbs`);
      if (was) {
        const both = [...now].filter(([k]) => was.now.has(k)), moved = both.map(([k, l]) => middle(l).distanceTo(middle(was.now.get(k)))); assert.equal(both.length, now.size, `seed ${seed}, age ${age.toFixed(2)}: a new limb out of nothing`); assert.ok(was.now.size - both.length <= 5, `seed ${seed}: ${was.now.size - both.length} limbs fell at once`);
        assert.ok(Math.max(...moved) < 0.6 && mean(moved) < 0.4, `seed ${seed}, age ${age.toFixed(2)}: a step moves a limb by ${Math.max(...moved).toFixed(2)} m`);
        for (const [k, l] of both) { const old = was.now.get(k); assert.deepEqual(l.seat, old.seat); assert.ok(Math.abs(l.points[0].y / high - old.points[0].y / was.high) < 0.015, `seed ${seed}: a limb has climbed`); }
      }
      for (const [k, l] of now) if (l.bare === 1) dead.add(k); else assert.ok(!dead.has(k), `seed ${seed}, age ${age.toFixed(2)}: one rose from the dead`);
      was = { now, high };
    }
    assert.ok(was.now.size < all * 0.5, `seed ${seed}: ${was.now.size} of ${all} limbs left`);
  }
});

test('the lowest limbs go first, dead ones stand bare for a while, and the living go bare next to the trunk', () => {
  for (const seed of [1, 4, 6]) {
    const { stems } = grown(seed, { age: 0.7 }), left = limbs(stems), dead = left.filter((l) => l.bare === 1), alive = left.filter((l) => !l.bare), by = new Map(stems.map((s) => [s.id, s])); assert.ok(dead.length >= 3 && dead.length < alive.length, `${dead.length} dead, ${alive.length} alive`);
    const keys = new Set(limbs(grown(seed, { age: 1 }).stems).map((l) => l.key)), fallen = limbs(whole(seed, { age: 1 }).stems).filter((l) => !keys.has(l.key)), under = (list, y) => list.filter((l) => l.seat.share < y).length; assert.ok(under(fallen, 0.2) > 5 && under(limbs(grown(seed, { age: 1 }).stems), 0.2) === 0, 'at the end the lowest fifth of the trunk is clear');
    const boughs = stems.filter((s) => s.level === 2 && !by.get(s.parentId).bare), [low, high] = [boughs.filter((b) => b.bare), boughs.filter((b) => !b.bare)].map((list) => mean(list.map((b) => b.seat.share))); assert.ok(low < high - 0.15, `bare boughs at ${low.toFixed(2)}, green ones at ${high.toFixed(2)} of their limb`);
    for (const s of stems) if (s.parentId >= 0) { assert.ok(by.has(s.parentId), 'nobody hangs in the air'); if (by.get(s.parentId).bare) assert.equal(s.bare, 1, 'nothing green on dead wood'); }
  }
  const { stems } = whole(2, { age: 0.5 }), left = selfPrune(whole(2, { age: 0.5 }).stems, {}, new Rng('x')); assert.equal(left.length, stems.length, 'without a word it takes nothing'); assert.ok(left.every((s) => !s.bare));
});

test('every branch end is a plume of the tree\'s own twigs at life size: it stands up on a young tree and sinks on an old one', () => {
  const { pictures, size } = S.foliage, { size: wide, pieces, others } = recipe('shoots'), all = [...pieces, ...others]; assert.equal(pieces.length, 4);
  for (const [i, { uv: [u0, v0, u1, v1], widthRatio, size: share }] of pictures.slice(0, 4).entries()) {
    const [x, y, w, h] = all[i].slot; assert.ok(share * size > 0.3 && share * size < 0.6, `a plume of ${share * size} m`); assert.ok(u0 * wide >= x && u1 * wide <= x + w && (1 - v1) * wide >= y && (1 - v0) * wide <= y + h, `piece ${i} in its slot`); assert.ok(Math.abs((u1 - u0) / (v1 - v0) / widthRatio - 1) < 0.01, `piece ${i} unstretched`);
    for (const { of, at } of all[i].stuck) { const real = { a: 0.242, b: 0.092, c: 0.162, d: 0.15 }[of.at(-1)]; for (const [, , long] of at) assert.ok(long > real * 0.5 && long < real * 1.2, `${of} drawn ${long} m long, ${real} in nature`); }
  }
  const up = [0, 0.4, 1].map((age) => { const all = cards(generate({ species: 'easternRedCedar', seed: 2, controls: { age } }).group.levels[0], /^foliage/); assert.ok(all.length > 1200 && all.length < 18000, `age ${age}: ${all.length} plumes`); return mean(all.map(({ up: v }) => v.y / v.length())); });
  assert.ok(up[0] > up[1] && up[1] > up[2] && up[0] > 0.65, up.map((v) => v.toFixed(2)).join(' '));
});

test('needles and dead twigs stand on the wood within the crown, more the older it is, behind the green', () => {
  for (const age of [0.4, 1]) { const [near] = generate({ species: 'easternRedCedar', seed: 3, controls: { age } }).group.levels, inner = cards(near, /^accent/), green = cards(near, /^foliage/); assert.ok(inner.length > 60, `${inner.length} within, age ${age}`); const from = (list) => mean(list.map(({ at }) => Math.hypot(at.x, at.z))); assert.ok(from(inner) < from(green), 'nearer the trunk than the green'); }
});

test('its year and its berries: white-green in June, blue in October, blue among bronze in winter; none on a tree that bears pollen', () => {
  const shape = getSchema('easternRedCedar').shape, dial = (key) => shape.find((d) => d.key === key); assert.equal(dial('season').default, JUNE); assert.equal(dial('berries').default, 1);
  const wears = (dials) => asked(dials).foliage.pictures.map((p) => p.uv.join()), year = [JUNE, OCTOBER, WINTER].map((season) => wears({ season })); assert.equal(year[JUNE].length, 5); assert.deepEqual(year[JUNE].slice(0, 4), year[OCTOBER].slice(0, 4)); assert.notEqual(year[JUNE][4], year[OCTOBER][4]); assert.ok(year[WINTER].every((uv) => !year[JUNE].includes(uv)));
  assert.equal(wears({ berries: 0 }).length, 4); assert.equal(asked({ berries: 0 }).fruit.maxCount, 0); assert.ok(asked({ berries: 2 }).fruit.maxCount > asked({ berries: 1 }).fruit.maxCount && asked({ berries: 2 }).foliage.pictures[4].share > asked({ berries: 1 }).foliage.pictures[4].share);
  assert.notDeepEqual(asked({ season: JUNE }).fruit.skin, asked({ season: OCTOBER }).fruit.skin); assert.deepEqual(asked({ season: OCTOBER }).fruit.skin, asked({ season: WINTER }).fruit.skin);
  for (const [name, { triangles, dimensionsMeters: [w, h] }] of Object.entries(json('assets/fruits/eastern_red_cedar_strings.json').forms)) { assert.ok(w < 0.03 && h < 0.06, `${name}: ${w} by ${h} m`); assert.ok(triangles <= (/_far$/.test(name) ? 80 : /_light$/.test(name) ? 130 : 310), `${name}: ${triangles} triangles`); }
});

test('its trunk grows flutes with the years, and bark that hangs in thin strips', () => {
  const trunk = (age, seed = 2) => grown(seed, { age }).stems[0], deep = (age) => Math.max(...(trunk(age).foot.folds?.map((f) => f.deep) ?? [0])); assert.ok(deep(0) < deep(0.4) && deep(0.4) < deep(1), `${deep(0)} ${deep(0.4)} ${deep(1)}`);
  const strips = (age, seed = 2) => { const { s, stems } = grown(seed, { age }); return [...planPlates(stems, s.loosePlates, `${S.name}:${seed}`).values()].flat(); }; assert.ok(strips(0).length < 20, 'a young tree is all but smooth'); const on = strips(0.8); assert.ok(on.length > 60, `${on.length} strips`);
  for (const p of on) assert.ok(p.slim && p.shape.long * p.scale > 0.06 && p.thick < 0.004, `a strip ${p.shape.wide * p.scale} by ${p.shape.long * p.scale} m`);
});

test('at the ends of its dials nothing sinks into the ground and nothing floats', () => {
  for (const dials of [{ height: 3 }, { height: 15 }, { levels: 3 }, { branchAngle: 40 }, { branchAngle: 100 }, { branchDensity: 20 }, { branchDensity: 80 }, { fullness: 1.5 }, { leafSize: 0.7 }, { age: 0 }, { age: 1, branchAngle: 100 }]) for (const seed of [1, 4]) {
    const { group } = generate({ species: 'easternRedCedar', seed, controls: dials }), all = cards(group.levels[0], /^foliage/), low = Math.min(...all.map(({ at }) => at.y)); assert.ok(all.length > 100, `${JSON.stringify(dials)} seed ${seed}: ${all.length} plumes`); assert.ok(low > 0.02, `${JSON.stringify(dials)} seed ${seed}: ${low} m above the ground`);
  }
});

test('its crown is about as full at every age, whatever the number of its twigs, and the fullness dial moves it', () => {
  const layers = (dials) => { const s = asked(dials), { stems } = grown(1, dials), ends = stems.filter((q) => q.level === q.maxLevel && !q.bare); return (cards(generate({ species: 'easternRedCedar', seed: 1, controls: dials }).group.levels[0], /^foliage/).length * cardArea(s.foliage)) / crownArea(ends, s.foliage.size * 0.6); };
  const at = [0, 0.4, 0.7, 1].map((age) => layers({ age })); for (const [i, n] of at.entries()) assert.ok(n > 4 && n < 9, `age ${[0, 0.4, 0.7, 1][i]}: ${n.toFixed(1)} layers`);
  for (const age of [0, 1]) assert.ok(layers({ age, fullness: 3 }) < 0.7 * layers({ age }), `the dial, age ${age}`);
});
