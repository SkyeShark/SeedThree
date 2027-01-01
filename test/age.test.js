// The Age dial of the branching trees (core/grow-up.js, core/carried.js): one and the same tree from a seedling to full-grown. Nothing that is there jumps or comes out of nowhere, everything stands in the wood it grew from,
// flowers and fruit wait until it is old enough, and the full-grown tree is the one it was without the dial.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardNodeMaterial, SphereGeometry, Vector3 } from 'three/webgpu';
import { SPECIES, generate, placeholderAssets, skeleton } from '../src/api/seedthree.js';
import { buildCardFoliage } from '../src/core/branch-cards.js';
import { prepareFruitGeometry } from '../src/core/fruit.js';
import { filled } from '../src/core/fullness.js';
import { youngOf } from '../src/core/grow-up.js';
import { Rng } from '../src/core/rng.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';

const TREES = Object.entries(SPECIES).filter(([, s]) => !['rosette', 'sprayClusters', 'fronds'].includes(s.foliageType) && s.age === undefined); // (one that brings an age of its own, as the bristlecone pine does, is left alone)
const grown = (s, seed = 3) => generateSkeleton(s.params, new Rng(`${s.name}:${seed}`)).stems;
const young = (s, stems, age, seed = 3) => youngOf(stems, { ...s, params: { ...s.params, age } }, seed);
const topOf = (stems) => stems.reduce((m, s) => Math.max(m, ...s.points.map((p) => p.y)), -Infinity);
const near = (group) => group.levels.find((l) => l.object.userData.lodName === 'LOD0').object;
/** Every leaf of the near level: its place, and the way it points. */
const leavesOf = (group) => { const out = []; near(group).traverse((m) => { if (/^foliage/.test(m.name) && m.isInstancedMesh) for (let i = 0; i < m.count; i++) out.push(m.instanceMatrix.array.subarray(i * 16, i * 16 + 16)); if (m.userData.vineCount) for (let i = 0; i < m.userData.vineCount; i++) out.push(null); }); return out; };
const quantile = (list, q) => { const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0; };

/** The place on a stem nearest to `at`: how far off, how far along, how thick the stem is there. */
function nearest(stem, at) {
  let far = Infinity, along = 0, thick = 0, run = 0; const d = new Vector3(), q = new Vector3();
  for (let i = 0; i < stem.points.length - 1; i++) {
    d.subVectors(stem.points[i + 1], stem.points[i]); const long = d.length(), t = Math.max(0, Math.min(1, q.subVectors(at, stem.points[i]).dot(d) / Math.max(1e-12, long * long))), off = q.copy(stem.points[i]).addScaledVector(d, t).distanceTo(at);
    if (off < far) { far = off; along = run + t * long; thick = stem.radii[i] * (1 - t) + stem.radii[i + 1] * t; } run += long;
  }
  return { far, along, thick };
}

test('every tree has the dial, before all others, and it stands at full-grown', () => {
  assert.ok(TREES.length > 40, `${TREES.length} trees`);
  for (const [key, s] of TREES) { const [first] = s.controls; assert.equal(first.key, 'age', key); assert.equal(first.get(s), 1); assert.ok(first.min === 0 && first.max === 1 && /seedling to full-grown/i.test(first.name), first.name); }
  for (const [key, s] of Object.entries(SPECIES)) {
    const dials = (s.controls ?? []).filter((c) => c.key === 'age'); assert.ok(dials.length <= 1, `${key}: two ages`); if (s.age === undefined) continue;
    assert.equal(dials[0]?.get(s), s.age, `${key}: its own dial`); const set = applySpeciesControls(s, { ...controlsFromSpecies(s), age: 0.1 }), now = set.resolve ? set.resolve(set) : set; assert.equal(youngOf(grown(now), now, 3), null, `${key} ages in its own way`);
  }
});

test('full-grown it is the skeleton itself; and neither the leaves\' number nor the way they are pictured asks for the age', () => {
  for (const [key, s] of TREES) {
    const stems = grown(s); assert.equal(young(s, stems, 1), null, key); assert.equal(young(s, stems, undefined), null, key);
    const usual = controlsFromSpecies(s), each = (age) => applySpeciesControls(s, { ...usual, age }).foliage.leavesPerBranch; assert.equal(each(0.2), each(1), `${key}: as many leaves to a shoot`); assert.equal(filled({ ...s, params: { ...s.params, age: 0.4 } }).leavesPerBranch, filled(s).leavesPerBranch);
  }
  for (const species of ['whiteOak', 'apple', 'weepingWillow']) { const [a, b] = [{}, { age: 1 }].map((controls) => near(generate({ species, seed: 2, controls }).group)), numbers = (o) => { const out = []; o.traverse((m) => { if (m.isMesh) out.push(m.geometry.attributes.position.array, ...(m.isInstancedMesh ? [m.instanceMatrix.array] : [])); }); return out; }; assert.deepEqual(numbers(a), numbers(b), species); }
});

test('it only grows: from a hand or two high to its full height, thicker all the time, with ever more leaves', () => {
  for (const [key, s] of TREES) {
    const stems = grown(s), full = topOf(stems), sink = s.plantSink ?? 0.2, trunk = young(s, stems, 0).stems[0].id, foot = stems[trunk].points[0].clone().setY(sink + 0.05); let high = 0, girth = 0;
    for (const age of [0, 0.03, 0.08, 0.15, 0.25, 0.4, 0.55, 0.7, 0.85, 1]) {
      const now = young(s, stems, age)?.stems ?? stems, top = topOf(now) - sink, { thick } = nearest(now.find((x) => x.id === trunk), foot);
      if (age === 0) assert.ok(top > 0.08 && top < 0.7, `${key}: a seedling of ${top.toFixed(2)} m`);
      assert.ok(top > high * 0.985, `${key}: ${top.toFixed(2)} m at ${age}, it was ${high.toFixed(2)} m`); assert.ok(thick >= girth * 0.999, `${key}: thinner at ${age}`); high = top; girth = thick;
      if (age === 0.25) assert.ok(top > 0.2 * full && top < 0.75 * full, `${key}: ${(top / full).toFixed(2)} of its height at a quarter`);
    }
    let many = 0; for (const age of [0, 0.12, 0.35, 0.65, 1]) { const n = leavesOf(generate({ species: key, seed: 1, controls: { age } }).group).length; assert.ok(n > 0 && n >= many * 0.94, `${key}: ${n} leaves at ${age}, it had ${many}`); many = Math.max(many, n); }
  }
});

test('every stem stands in the wood it grew from, no thicker than that; nothing ends like a cut pole', () => {
  for (const [key, s] of TREES) {
    const stems = grown(s);
    for (const age of [0.02, 0.08, 0.2, 0.4, 0.65, 0.9]) {
      const now = young(s, stems, age).stems, by = new Map(), ends = new Map(); for (const x of now) { const who = `${key} at ${age}, stem ${x.id}`; assert.ok(!by.has(x.id), `${who} is there twice`); assert.ok(x.parentId < 0 || by.has(x.parentId), `${who} comes before its bough`); by.set(x.id, x); }
      for (const x of now) {
        assert.ok(x.points.every((p) => Number.isFinite(p.x + p.y + p.z)) && x.radii.every((r) => r > 0) && x.points.length > 1 && x.winds.every((w) => w >= 0 && w <= 1), `${key} ${age} ${x.id}`); const on = by.get(x.parentId); if (!on) continue;
        const { far, thick } = nearest(on, x.points[0]); assert.ok(far < 0.002 + 0.2 * thick, `${key} at ${age}: stem ${x.id} begins ${(1000 * far).toFixed(0)} mm from the middle of its bough`); assert.ok(x.radii[0] <= Math.max(thick * 1.03, 0.0012), `${key} at ${age}: ${(1000 * x.radii[0]).toFixed(1)} mm on ${(1000 * thick).toFixed(1)} mm`);
        if (x.points[0].distanceTo(on.points.at(-1)) < 1e-6) ends.set(on.id, Math.max(ends.get(on.id) ?? 0, x.radii[0]));
      }
      for (const x of now) { const end = x.radii.at(-1), was = stems[x.id]; if (end > 0.0065 && !(ends.get(x.id) >= end * 0.6) && !(was && end <= was.radii.at(-1) * 1.001)) assert.fail(`${key} at ${age}: stem ${x.id} ends ${(2000 * end).toFixed(0)} mm thick`); }
    }
  }
});

test('a limb keeps its place for life', () => {
  for (const [key, s] of TREES) {
    const stems = grown(s), where = (now) => { const by = new Map(now.map((x) => [x.id, x])); return new Map(now.filter((x) => by.has(x.parentId) && x.parentId < stems.length && x.id < stems.length).map((x) => [x.id, nearest(by.get(x.parentId), x.points[0]).along])); }, at = [0.15, 0.4, 0.75].map((age) => where(young(s, stems, age).stems)), last = where(stems); let both = 0;
    for (const now of at) for (const [id, a] of now) { both++; assert.ok(Math.abs(a - last.get(id)) < 0.02 + 0.01 * last.get(id), `${key}: stem ${id} stands ${a.toFixed(2)} m up its bough, and ${last.get(id).toFixed(2)} m in the end`); }
    assert.ok(both > 40, `${key}: ${both}`);
  }
});

test('one notch of the dial is a small step, and the last one changes nothing that one could see', () => {
  for (const [key, s] of TREES) {
    const stems = grown(s), last = stems[0].maxLevel;
    for (const age of [0.12, 0.25, 0.4, 0.6, 0.8, 0.95, 0.99]) {
      const a = young(s, stems, age).stems, b = young(s, stems, age + 0.01)?.stems ?? stems, size = Math.max(0.5, topOf(a)), next = new Map(b.map((x) => [x.id, x])), shoots = a.filter((x) => x.level === last), stay = shoots.filter((x) => next.has(x.id)), moved = stay.map((x) => x.points[0].distanceTo(next.get(x.id).points[0]) / size);
      assert.ok(shoots.length - stay.length <= Math.max(6, shoots.length * 0.24), `${key} at ${age}: ${shoots.length - stay.length} of ${shoots.length} shoots fall at once`); assert.ok(quantile(moved, 0.95) < (age < 0.2 ? 0.2 : age < 0.5 ? 0.075 : 0.03), `${key} at ${age}: shoots move by ${(100 * quantile(moved, 0.95)).toFixed(1)} % of its height`);
      const limbs = a.filter((x) => x.level < last && x.length > 0.15 * size && !next.has(x.id)).length; assert.ok(limbs <= 4, `${key} at ${age}: ${limbs} limbs fall at once`);
    }
  }
  for (const [key] of TREES) { // (leaf by leaf, in the order they were dealt in)
    const [a, b] = [0.99, 1].map((age) => leavesOf(generate({ species: key, seed: 1, controls: { age } }).group)); assert.ok(Math.abs(a.length - b.length) <= b.length * 0.004, `${key}: ${a.length} leaves, and ${b.length} full-grown`); if (!a[0] || a.length !== b.length) continue;
    const far = (m, n) => Math.hypot(m[12] - n[12], m[13] - n[13], m[14] - n[14]), cells = new Map(), cell = (m, x = 0, y = 0, z = 0) => `${Math.floor(m[12] / 0.2) + x},${Math.floor(m[13] / 0.2) + y},${Math.floor(m[14] / 0.2) + z}`; for (const m of b) { const k = cell(m); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(m); }
    const step = Math.max(1, Math.floor(a.length / 400)), off = a.filter((_, i) => i % step === 0).map((m) => { let best = 1; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) for (const n of cells.get(cell(m, x, y, z)) ?? []) best = Math.min(best, far(m, n)); return best; }); assert.ok(quantile(off, 0.97) < 0.04, `${key}: on the last step its leaves move by ${(100 * quantile(off, 0.97)).toFixed(1)} cm`);
  }
});

test('no flowers, no fruit and no mushrooms on a seedling; then more and more of them', () => {
  const fruitGeo = prepareFruitGeometry(new SphereGeometry(0.03, 6, 5)), DIALS = { princessTree: { season: 0 }, floweringDogwood: { flowers: 1 }, easternRedbud: { flowers: 1 }, blackCherry: { season: 0 }, blackLocust: { season: 0 }, horseChestnut: { season: 0 }, shagbarkHickory: { season: 0 }, tamarisk: { flowers: 1 } }; let bearing = 0;
  const borne = (species, age, more = {}) => {
    const s = SPECIES[species], assets = placeholderAssets(species); if (s.fruit?.mesh) Object.assign(assets, { fruitGeo, fruitMat: new MeshStandardNodeMaterial() }); const { group, shaped } = generate({ species, seed: 2, assets, controls: { ...more, age } }); let n = 0;
    near(group).traverse((m) => { if (m.name === 'fruit') n += m.count; if (/_(blooms|guests)$/.test(m.name)) n += m.geometry.attributes.position.count; if (/^accent/.test(m.name)) { const a = shaped.foliage.accents[Number(m.name.slice(6))]; if (!a.wood && !a.leafy) n += m.count; } if (/^foliage/.test(m.name) && shaped.foliage.flowers) n += m.count; }); return n;
  };
  for (const [key, s] of TREES) {
    const dials = DIALS[key], known = Object.keys(controlsFromSpecies(s)), more = dials && Object.keys(dials).every((k) => known.includes(k)) ? dials : {}, full = borne(key, 1, more); if (!full) continue; bearing++;
    const count = [0.03, 0.12].map((age) => borne(key, age, more)), half = borne(key, 0.5, more), late = borne(key, 0.8, more); assert.deepEqual(count, [0, 0], `${key}: a seedling in flower`); assert.ok(late > 0 && half <= late * 1.15 && late <= full * 1.35, `${key}: ${half}, ${late}, ${full}`);
  }
  assert.ok(bearing > 24, `${bearing} trees flower or bear`);
  const [none, some, all] = [0.08, 0.7, 1].map((age) => borne('whiteOak', age, { guest: 1 })); assert.equal(none, 0); assert.ok(some > 0 && all > 0, `${some}, ${all}`);
});

test('a small tree has small levels: each farther one lighter, its twig pictures as small as its shoots', () => {
  for (const species of ['whiteOak', 'pine', 'floweringDogwood', 'weepingWillow']) {
    const [now, full] = [0.09, 1].map((age) => generate({ species, seed: 1, controls: { age } })), count = ({ stats }) => stats.perLod.map((l) => l.triangles), [a, b, c] = count(now); assert.ok(now.stats.summary.heightMeters < 2.9, species); assert.ok(a > b && a > c && (b > c || species === 'weepingWillow') && c > 20, `${species}: ${a}, ${b}, ${c}`);
    count(full).forEach((n, i) => assert.ok(count(now)[i] < n * 0.3, `${species}: ${count(now)}, full-grown ${count(full)}`)); assert.ok(now.group.levels.every((l) => l.object.children.length > 0));
  }
  const geometry = placeholderAssets('whiteOak').leafMat && new SphereGeometry(1, 3, 2), material = new MeshStandardNodeMaterial(), set = () => { const g = geometry.clone(); g.setAttribute('aWindVec', { setXYZ() {}, needsUpdate: false }); g.setAttribute('aAnchorPos', { setXYZ() {}, needsUpdate: false }); return { foliageOnly: true, centerUniform: { value: new Vector3() }, variants: [{ geometry: g, material, chordLen: 0.5 }] }; };
  const twig = (k) => ({ id: 1, points: [new Vector3(), new Vector3(0, 0.5 * k, 0)], radii: [0.003, 0.001], winds: [0.5, 1], ...(k < 1 && { shoot: { k, leaf: 0.48 } }) }), size = (k) => buildCardFoliage([twig(k)], set(), new Rng('x'), { growScale: 1 }).children[0].instanceMatrix.array[5]; assert.ok(Math.abs(size(0.3) / size(1) - Math.sqrt(0.3 * 0.48)) < 1e-6, `${size(0.3)} against ${size(1)}`); // (between its stalk and its leaves)
});

test('its dials work beside its age: height, trunks, levels of branches; bare it is the same tree; the same seed the same tree, another seed another', () => {
  const high = (controls, seed = 1) => generate({ species: 'whiteOak', seed, controls }).stats.summary.heightMeters, wood = (controls) => { let p = null; near(generate({ species: 'redMaple', seed: 2, controls }).group).traverse((m) => { if (m.geometry?.attributes.aStemCenter) p = m.geometry.attributes.position.array; }); return [p.length, ...p.subarray(0, 900)]; }; // (its trunk, and how many corners all its wood has)
  assert.ok(high({ age: 0.4, height: 22 }) > 1.25 * high({ age: 0.4, height: 14 })); assert.equal(high({ age: 0.3 }), high({ age: 0.3 })); assert.notEqual(high({ age: 0.3 }), high({ age: 0.3 }, 5)); assert.equal(skeleton({ species: 'whiteOak', seed: 1, controls: { age: 0.3 } }).stems, generate({ species: 'whiteOak', seed: 1, controls: { age: 0.3 } }).group.userData.stemCount); assert.deepEqual(wood({ age: 0.3, showLeaves: false }), wood({ age: 0.3 }));
  for (const [key, s] of TREES) for (const c of [{ levels: 3 }, { levels: 2 }, { trunks: 3 }]) { const [[k, v]] = Object.entries(c), dial = s.controls.find((d) => d.key === k); if (!dial || v < dial.min || v > dial.max) continue; assert.ok(leavesOf(generate({ species: key, seed: 1, controls: { ...c, age: 0.15 } }).group).length > 0, `${key}: ${k} ${v}`); }
});

test('it is grown as fast as the full-grown tree', () => {
  const some = ['whiteOak', 'redMaple', 'paperBirch', 'pine', 'apple', 'weepingWillow'], ms = (species, age) => { const t = performance.now(); generate({ species, seed: 1, controls: { age } }); return performance.now() - t; }, best = (ages) => some.reduce((sum, key) => sum + Math.min(...ages.map((age) => ms(key, age))), 0);
  best([1]); const full = best([1, 1, 1, 1]), at = [0.2, 0.5, 0.85].map((age) => best([age, age, age, age])); for (const t of at) assert.ok(t < full * 1.5 + 60, `${at.map((x) => x.toFixed(0)).join(', ')} ms, full-grown ${full.toFixed(0)} ms`);
});
