// The fan palms: pleated blades of rays, skirts, old leaf feet, fibre, flowers and fruit (src/core/fan-fronds.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SPECIES, generate, getSchema } from '../src/api/seedthree.js';
import { planFanCrown } from '../src/core/fan-fronds.js';
import { individualizePalm } from '../src/core/tree.js';
import { generateDichotomous } from '../src/core/dichotomous.js';
import { Rng } from '../src/core/rng.js';

const root = fileURLToPath(new URL('../', import.meta.url)), SEEDS = [1, 2, 3, 4, 5, 6, 7, 8], DEG = 180 / Math.PI;
// what each has in life: living leaves at once, a fan from its heart to its longest tips (m), its stalk (m), segments on a leaf, the trunk's thickness a metre up (m) and its length (m)
const PALMS = {
  mexicanFanPalm: { files: 'mexican_fan_palm', leaves: [28, 46], long: [0.85, 1.25], stalk: [0.9, 1.4], segments: [50, 75], thick: [0.22, 0.36], high: [11, 25] },
  californiaFanPalm: { files: 'california_fan_palm', leaves: [28, 46], long: [1.0, 1.6], stalk: [1.2, 1.9], segments: [40, 70], thick: [0.5, 0.95], high: [6, 15] },
  cabbagePalmetto: { files: 'cabbage_palmetto', leaves: [25, 45], long: [0.8, 1.3], stalk: [0.9, 1.5], segments: [50, 90], thick: [0.25, 0.45], high: [4.5, 14] },
  windmillPalm: { files: 'windmill_palm', leaves: [26, 46], long: [0.45, 0.75], stalk: [0.5, 1.0], segments: [35, 55], thick: [0.18, 0.32], high: [3, 9] },
};
const each = (name, fn) => { for (const [key, life] of Object.entries(PALMS)) test(`${SPECIES[key].name}: ${name}`, () => fn(key, life, SPECIES[key])); };
const leavesOf = (group, level) => { let found = null; group.levels[level].object.traverse((o) => { if (o.isMesh && /_leaves$/.test(o.name)) found = o; }); return found.geometry; };
const barkOf = (group, level) => { let found = null; group.levels[level].object.traverse((o) => { if (o.isMesh && !/_leaves$/.test(o.name)) found ??= o; }); return found.geometry; };
/** How many triangles wear each of the picture's sixteen columns. */
const columns = (g) => { const uv = g.attributes.uv.array, ix = g.index.array, n = new Array(16).fill(0); for (let i = 0; i < ix.length; i += 3) n[Math.min(15, Math.floor(((uv[ix[i] * 2] + uv[ix[i + 1] * 2] + uv[ix[i + 2] * 2]) / 3) * 16))]++; return n; };
/** One palm's plan, as a tree lays it. */
const planned = (key, seed, change = {}) => {
  const S = SPECIES[key], ind = individualizePalm({ ...S, foliage: { ...S.foliage, fan: { ...S.foliage.fan, ...change } } }, seed), { stems } = generateDichotomous(ind.params, new Rng(`${S.name}:${seed}`)), last = stems.at(-1), tip = last.points.at(-1);
  for (const s of stems) s.winds = s.points.map((p) => 0.3 * Math.max(0, p.y / tip.y) ** 1.5);
  return planFanCrown({ pos: tip.clone(), dir: tip.clone().sub(last.points.at(-2)).normalize(), radius: last.radii.at(-1), stems }, { pos: stems[0].points[0].clone(), radius: stems[0].radii[0] }, ind.foliage, new Rng(`crown:${seed}`));
};

each('its pictures are there, cut from photographs and scans under CC0, named by their numbers', (key, life, S) => {
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/${life.files}_bark_${map}.png`), map);
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/${life.files}_leaf_${map}.png`), map);
  const read = (n) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/${n}.json`, 'utf8')), leaf = read(`${life.files}_leaf`), bark = read(`${life.files}_bark`);
  assert.equal(leaf.columns.length, 16); assert.equal(leaf.species, S.latin); assert.equal(bark.scan.license, 'CC0'); assert.equal(bark.colour.photo.license, 'CC0');
  for (const [name, p] of Object.entries(leaf.photos)) { assert.equal(p.license, 'CC0', name); const nr = p.file.match(/inat(\d+)/)?.[1]; if (nr) assert.ok(p.url.includes(`/photos/${nr}/`), `${name}: ${p.file} is another photograph than ${p.url}`); }
  for (const c of leaf.columns) for (const part of c.parts) assert.ok(leaf.photos[part.photo], `${part.photo} is not among the photographs`);
});

each('keeps to its budgets, a level lighter than the one before, two meshes, every number finite', (key) => {
  for (const seed of SEEDS) {
    const { group, stats } = generate({ species: key, seed }), t = stats.perLod.map((l) => l.triangles);
    assert.equal(stats.summary.lodCount, 3); assert.ok(t[0] > 35000 && t[0] <= 90000, `seed ${seed}: ${t[0]} near`); assert.ok(t[1] <= 50000 && t[1] < t[0] * 0.6, `seed ${seed}: ${t[1]} middle`); assert.ok(t[2] <= 12000 && t[2] < t[1] * 0.6, `seed ${seed}: ${t[2]} far`);
    if (seed > 2) continue; let n = 0; group.levels[0].object.traverse((o) => { n += o.isMesh ? 1 : 0; }); assert.equal(n, 2);
    for (const l of [0, 1, 2]) for (const [name, a] of Object.entries(leavesOf(group, l).attributes)) assert.ok(a.array.every(Number.isFinite), `${name} at level ${l}`);
  }
});

each('has the size it has in life, and every seed its own', (key, life) => {
  const seen = new Set(), heights = [];
  for (const seed of SEEDS) {
    const plan = planned(key, seed), live = plan.fronds.filter((l) => !l.dead), old = live.slice(Math.floor(live.length / 2)), mid = (f) => old.map(f).sort((a, b) => a - b)[old.length >> 1], within = (v, [a, b], what) => assert.ok(v >= a && v <= b, `seed ${seed}: ${what} ${v.toFixed(2)}`);
    within(live.length, life.leaves, 'leaves'); within(mid((l) => l.long), life.long, 'fan'); within(mid((l) => l.stalk), life.stalk, 'stalk'); within(plan.trunk.long, life.high, 'trunk'); within(2 * plan.trunk.at(plan.trunk.long - 1).radius, life.thick, 'thickness'); heights.push(plan.trunk.long); seen.add(`${live.length}:${plan.trunk.long.toFixed(2)}`);
  }
  assert.ok(SPECIES[key].foliage.fan.segments >= life.segments[0] && SPECIES[key].foliage.fan.segments <= life.segments[1]); assert.ok(seen.size >= SEEDS.length - 1); assert.ok(Math.max(...heights) / Math.min(...heights) > 1.2);
  const [a, b] = [0, 1].map(() => leavesOf(generate({ species: key, seed: 3 }).group, 0).attributes.position.array); assert.deepEqual(a, b, 'the same seed grows the same palm');
});

each('young fans stand up, old ones hang below level, and the blade bends down from its heart', (key) => {
  const { fronds } = planned(key, 2), live = fronds.filter((l) => !l.dead), rise = (l) => l.elev * DEG; assert.ok(rise(live[0]) < 20 && rise(live.at(-1)) > 90); assert.ok(live.filter((l) => rise(l) < 60).length > live.length * 0.3);
  for (const l of fronds.filter((q) => q.dead)) assert.ok((l.elev + l.sag + l.nod) * DEG > 150, 'a dead fan hangs');
});

each('its dials: skirt, old leaf bases, flower stalks, from flower to fruit', (key) => {
  const grow = (controls) => generate({ species: key, seed: 2, controls }).group, at = (controls) => columns(leavesOf(grow(controls), 0)), [bare, coat] = [0, 1].map((v) => planned(key, 2, { skirt: v })), hang = coat.fronds.filter((l) => l.dead);
  assert.equal(bare.fronds.filter((l) => l.dead).length, 0); assert.equal(bare.thatch, null); assert.ok(hang.length > 20); assert.ok(coat.thatch.to > coat.trunk.long * 0.85, `the full skirt ends ${(coat.trunk.long - coat.thatch.to).toFixed(1)} m above the ground`);
  const feet = (share) => planned(key, 2, { bases: { ...SPECIES[key].foliage.fan.bases, share } }), depth = SPECIES[key].foliage.fan.depth; assert.ok(feet(0).bases.every((b) => b.d < depth + 0.4), 'none below the crown'); assert.ok(feet(1).bases.length > 40 && Math.max(...feet(1).bases.map((b) => b.d)) > feet(1).trunk.long * 0.75, 'down to the ground');
  const none = at({ flowers: 0 }), bloom = at({ flowers: 8, stage: 0 }), ripe = at({ flowers: 8, stage: 1 }); assert.equal(none[14] + none[15], 0); assert.ok(bloom[14] > 500 && bloom[15] === 0, 'in flower'); assert.ok(ripe[15] > 1500 && ripe[14] === 0, 'in fruit');
  const names = getSchema(key).shape.map((c) => c.key); for (const k of ['trunkHeight', 'frondCount', 'frondLength', 'droop', 'skirt', 'bases', 'flowers', 'stage']) assert.ok(names.includes(k), k);
});

each('ripe berries wear the ripe skin, and the middle level leaves none of them out', (key) => {
  const F = SPECIES[key].foliage.fan.flowers, { group } = generate({ species: key, seed: 2, controls: { flowers: 6, stage: 1 } }), [near, middle] = [0, 1].map((l) => leavesOf(group, l)), core = (l) => (F.packed ? [12, 6][l] : 0); // (a packed strand's core: three sides, two pieces near by, one farther off)
  const [a, b] = [columns(near)[15], columns(middle)[15]], strands = (a * 4 - b * 12) / (core(0) * 4 - core(1) * 12 || 1), berries = [(a - strands * core(0)) / 12, (b - strands * core(1)) / 4]; assert.ok(berries[0] > 400, `${berries[0]} berries`); assert.equal(berries[0], berries[1]);
  const uv = near.attributes.uv.array, v = []; for (let i = 0; i < uv.length; i += 2) if (uv[i] > 15 / 16) v.push(uv[i + 1]); assert.ok(v.filter((x) => x < 0.5).length > v.length * 0.9, 'nearly all of them ripe');
});

each('what hangs on the trunk sways as the trunk does at its height', (key) => {
  const { group } = generate({ species: key, seed: 3 }), bark = barkOf(group, 0).attributes, g = leavesOf(group, 0).attributes, trunk = []; for (let i = 0; i < bark.position.count; i++) trunk.push([bark.position.getY(i), bark.aWind.getX(i)]); trunk.sort((a, b) => a[0] - b[0]);
  const sway = (y) => { const k = trunk.findIndex((q) => q[0] >= y); if (k < 1) return trunk[k < 0 ? trunk.length - 1 : 0][1]; const [a, b] = [trunk[k - 1], trunk[k]]; return a[1] + (b[1] - a[1]) * ((y - a[0]) / Math.max(1e-6, b[0] - a[0])); }; /* (between two rings as the wall between them) */ let worst = 0, n = 0;
  for (let i = 0; i < g.position.count; i++) { const u = g.uv.getX(i) * 16; if (g.aSkirt.getX(i) !== 1 || u < 12) continue; n++; worst = Math.max(worst, Math.abs(Math.hypot(g.aWindVec.getX(i), g.aWindVec.getY(i), g.aWindVec.getZ(i)) - sway(g.aAnchorPos.getY(i)))); }
  if (n) assert.ok(worst < 0.03, `off by ${worst.toFixed(3)}`);
});

each('every triangle is wound the way its corners look', (key) => {
  const g = leavesOf(generate({ species: key, seed: 1 }).group, 0), p = g.attributes.position.array, n = g.attributes.normal.array, ix = g.index.array; let wrong = 0;
  for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], e = [0, 1, 2].map((k) => p[b + k] - p[a + k]), f = [0, 1, 2].map((k) => p[c + k] - p[a + k]), q = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; if (q[0] * (n[a] + n[b] + n[c]) + q[1] * (n[a + 1] + n[b + 1] + n[c + 1]) + q[2] * (n[a + 2] + n[b + 2] + n[c + 2]) < -1e-9) wrong++; }
  assert.equal(wrong, 0);
});

each('says where on its sheet every picture lies: sixteen columns side by side, none over another', (key, life, S) => {
  const rects = [], look = (r) => { if (Array.isArray(r) && typeof r[0] === 'number') rects.push(r); else for (const q of Object.values(r)) look(q); }; look(S.foliage.atlas); look(S.foliage.fan.cells);
  const starts = [...new Set(rects.map((r) => Math.floor(r[0] * 16)))]; assert.ok(starts.length >= 15); for (const [a, b, c, d] of rects) assert.ok(b === 0 && d === 1 && Math.floor(a * 16) === Math.floor(c * 16) && c - a > 0.055);
});

test('each of them has its own mark: threads, a midrib in the blade, fibre, thorns', () => {
  const F = (k) => SPECIES[k].foliage.fan; assert.ok(F('californiaFanPalm').threads > F('mexicanFanPalm').threads); assert.ok(F('cabbagePalmetto').costa.long >= 0.4 && F('cabbagePalmetto').thorns === 0); assert.ok(F('windmillPalm').fibre && !F('mexicanFanPalm').fibre); assert.ok(F('mexicanFanPalm').thorns > 0);
  assert.ok(F('windmillPalm').split[0] < F('mexicanFanPalm').split[0], 'the windmill palm is cut deepest'); assert.ok(SPECIES.californiaFanPalm.params.trunkRadius > 2 * SPECIES.mexicanFanPalm.params.trunkRadius);
});
