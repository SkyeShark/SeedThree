// Common milkweed: a patch of upright stems with large leaves in pairs, on the upper nodes balls of flowers, the topmost the youngest; pods in August that stand up, their silk in October, dry stems in winter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { SPECIES, generate, getSchema } from '../src/api/seedthree.js';
import { herbNodes, onStem } from '../src/core/herb-leaves.js';
import { planUmbels } from '../src/core/umbels.js';
import { Rng } from '../src/core/rng.js';

const root = fileURLToPath(new URL('../', import.meta.url)), S = SPECIES.commonMilkweed, SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], DEG = 180 / Math.PI, UP = new Vector3(0, 1, 0), recipe = (n) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/${n}.json`, 'utf8'));
const part = (level, end) => { let m = null; level.object.traverse((o) => { if (o.isMesh && o.name.endsWith(end)) m = o; }); return m; }, grown = (seed, controls = {}) => { const made = generate({ species: 'commonMilkweed', seed, controls }); return { ...made, stems: made.group.userData.stems.filter((s) => s.terminal), leaves: part(made.group.levels[0], '_leaves').userData.plan.leaves }; };
const heads = (seed, foliage = {}) => { const { stems } = grown(seed); return [...planUmbels(stems, stems, { ...S.foliage, ...foliage }, new Rng(1), S.bloomStalks).values()]; };
const triangles = (level) => { let n = 0; level.object.traverse((o) => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; };

test('its pictures are there and come from CC0 photographs', () => {
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/common_milkweed_leaves_${map}.png`), map); for (const map of ['albedo', 'normal', 'orm']) assert.ok(existsSync(`${root}assets/leaves/common_milkweed_flowers_${map}.png`), map); for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/common_milkweed_stem_${map}.png`), map);
  for (const n of ['leaves', 'flowers', 'stem']) { const photos = Object.values(recipe(`common_milkweed_${n}`).photos); assert.ok(photos.length >= 2 && photos.every((p) => p.license === 'CC0' && /inaturalist\.org\/observations\/\d+$/.test(p.page)), n); }
});

test('a patch of ten to twenty unbranched stems as high as a hip or a chest, a hand to a step apart', () => {
  for (const seed of SEEDS) {
    const { stems } = grown(seed), high = stems.map((s) => s.points.at(-1).y), feet = stems.map((s) => s.points[0]); assert.ok(stems.length >= 9 && stems.length <= 20, `${stems.length} stems`); assert.ok(Math.min(...high) > 0.75 && Math.max(...high) < 1.75, high.map((h) => h.toFixed(2)).join(' '));
    for (const a of feet) { const near = Math.min(...feet.filter((b) => b !== a).map((b) => a.distanceTo(b))); assert.ok(near > 0.05 && near < 0.75, `${near.toFixed(2)} m to the next`); } for (const s of stems) { assert.equal(s.children.length, 0); assert.ok(new Vector3().subVectors(s.points.at(-1), s.points[0]).angleTo(UP) * DEG < 24, 'upright'); }
  }
  assert.equal(grown(3, { stems: 1, unlike: 0 }).stems.length, 1);
});

test('leaves in pairs, the largest as long as a hand, steep above, level in the middle, hanging below', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const { leaves, stems } = grown(seed), long = leaves.map((l) => l.long); assert.ok(Math.max(...long) > 0.17 && Math.max(...long) < 0.27, `${Math.max(...long).toFixed(3)}`); assert.ok(long.filter((l) => l > 0.12).length > long.length * 0.45);
    const lean = (from, to) => { const some = leaves.filter((l) => l.t >= from && l.t <= to).map((l) => l.spine.D[0].angleTo(onStem(stems[l.stem], l.t).y) * DEG); return some.reduce((a, b) => a + b, 0) / some.length; }; assert.ok(lean(0.85, 1) < 38, `${lean(0.85, 1).toFixed(0)}`); assert.ok(lean(0.35, 0.6) > 48 && lean(0.35, 0.6) < 85); assert.ok(lean(0, 0.25) > 75);
    const count = new Map(); for (const l of leaves) count.set(`${l.stem}:${l.node}`, (count.get(`${l.stem}:${l.node}`) ?? 0) + 1); assert.ok([...count.values()].filter((n) => n === 2).length > count.size * 0.85, 'in pairs');
  }
});

test('a stem that stands alone has other leaves with every seed, and keeps them whatever its height', () => {
  const first = (seed, more = {}) => { const { group } = generate({ species: 'commonMilkweed', seed, controls: { stems: 1, bloomShare: 0, ...more } }); let m = null; group.levels[0].object.traverse((o) => { if (o.isMesh && o.name.endsWith('_leaves')) m = o; }); const l = m.userData.plan.leaves.find((q) => q.node === 6), d = l.spine.D[0]; return Math.atan2(d.z, d.x); };
  const ways = Array.from({ length: 10 }, (_, s) => first(s + 1)); assert.equal(new Set(ways.map((w) => w.toFixed(2))).size > 7, true, ways.map((w) => w.toFixed(2)).join(' ')); assert.ok(Math.abs(first(3) - first(3, { height: 0.8 })) < 0.02);
});

test('nothing hangs in the air or lies in the ground, in twenty seeds and at the ends of the dials', () => {
  const look = (seed, controls) => { const { group, leaves, stems } = grown(seed, controls); for (const l of leaves) { const q = onStem(stems[l.stem], l.t); assert.ok(l.foot.distanceTo(q.p) < q.r + 0.03, 'a leaf on its stem'); } for (const [k, level] of group.levels.slice(0, 3).entries()) for (const end of ['_leaves', '_blooms']) { const P = part(level, end)?.geometry.attributes.position; for (let i = 0; P && i < P.count; i++) assert.ok(P.getY(i) > S.plantSink - 1e-4, `seed ${seed}, level ${k}${end}, ${JSON.stringify(controls)}: ${P.getY(i).toFixed(3)}`); } };
  for (let seed = 1; seed <= 20; seed++) look(seed, {}); for (const [i, c] of [{ height: 0.5, leafSize: 0.28 }, { height: 1.9, pairs: 18 }, { patch: 1.6, stems: 40 }, { patch: 0.05, pairs: 6 }, { balls: 6, headSize: 1.5, height: 0.5 }, { season: 0 }, { season: 2 }, { season: 3 }, { season: 4 }].entries()) look(i + 2, c);
});

test('the balls stand at the nodes between the leaves, as large as an egg or a fist, the topmost the youngest', () => {
  const { stems } = grown(4), beds = herbNodes(stems, stems, S.foliage.herb), nodes = beds.flatMap((b) => b.nodes), all = heads(4); assert.ok(all.length > 12, `${all.length} balls`);
  for (const h of all) { const q = nodes.find((n) => n.p.distanceTo(h.centre) < 1e-6); assert.ok(q, 'at a node'); assert.equal(h.wind, q.wind); assert.ok(new Vector3().setFromMatrixPosition(h.matrix).distanceTo(q.p) < 1e-6); }
  const open = all.filter((h) => h.piece.count.flower > 25); assert.ok(open.length >= 5, `${open.length} in flower`); for (const { piece: { plan } } of open) { const wide = 2 * (plan.units.reduce((m, u) => Math.max(m, u.at.distanceTo(plan.hub)), 0) + 0.004); assert.ok(wide > 0.05 && wide < 0.095, `${(wide * 100).toFixed(1)} cm`); assert.ok(plan.units.length >= 26 && plan.units.length <= 70); }
  for (const b of beds) { const mine = all.filter((h) => b.nodes.some((q) => q.p.distanceTo(h.centre) < 1e-6)).sort((x, y) => y.centre.y - x.centre.y), age = mine.map((h) => h.piece.plan.units.reduce((m, u) => m + u.age, 0) / Math.max(1, h.piece.plan.units.length)); for (let i = 1; i < age.length; i++) if (mine[i].centre.y < mine[i - 1].centre.y - 1e-6 && mine[i].piece.plan.units.length) assert.ok(age[i] > age[i - 1] - 0.13, age.map((a) => a.toFixed(2)).join(' ')); }
  assert.equal(heads(4, { bloomShare: 0 }).length, 0); const young = heads(4, { bloomStage: 0 }), old = heads(4, { bloomStage: 1 }), sum = (list, k) => list.reduce((n, h) => n + h.piece.count[k], 0); assert.ok(sum(young, 'bud') > 200 && sum(young, 'past') === 0); assert.ok(sum(old, 'past') > sum(old, 'flower') + sum(old, 'bud'));
});

test('its year: shoots in May, flowers in June, green pods in August that stand up, yellow leaves and silk in October, dry stems and empty pods in winter', () => {
  assert.equal(getSchema('commonMilkweed').shape.find(({ key }) => key === 'season').default, 1); const at = (season) => { const g = grown(5, { season }), F = S.resolve({ ...S, season }).foliage; return { ...g, F, heads: [...planUmbels(g.stems, g.stems, F, new Rng(1), S.bloomStalks).values()] }; }, tall = (g) => Math.max(...g.stems.map((s) => s.points.at(-1).y)), cells = (g) => new Set(g.leaves.map((l) => l.cell));
  const [may, june, august, october, winter] = [0, 1, 2, 3, 4].map(at); assert.ok(tall(may) < tall(june) * 0.6); assert.ok(may.heads.every((h) => h.piece.count.flower === 0)); assert.ok(!cells(june).has('october')); assert.ok(cells(august).has('october') && august.leaves.length < june.leaves.length); assert.ok(october.leaves.length < june.leaves.length * 0.6 && october.leaves.filter((l) => l.cell === 'october').length > october.leaves.length * 0.6); assert.equal(winter.leaves.length, 0);
  for (const g of [august, october, winter]) { const pods = g.heads.flatMap((h) => h.piece.plan?.pods ?? []); assert.ok(pods.length >= 6, `${pods.length} pods`); for (const p of pods) { assert.ok(p.dir.y > 0.75, 'it stands up'); assert.ok(p.long > 0.06 && p.long < 0.125, `${(p.long * 100).toFixed(1)} cm`); } assert.ok(g.heads.every((h) => !h.piece.count?.flower)); }
  assert.equal(S.season, 1); assert.ok(S.params.barkAtlas.regionU > 0, 'the preset itself is left as it was'); assert.ok(winter.F.pods.state === 'dry' && S.resolve({ ...S, season: 4 }).params.barkAtlas.regionU < 0, 'the stem wears its dry skin');
});

test('its triangles: at most some 45, 20 and 6 thousand a patch on the middle of twelve seeds, and the levels have the same balls', () => {
  const all = SEEDS.map((seed) => grown(seed).group.levels.slice(0, 3).map(triangles)), mean = [0, 1, 2].map((k) => all.reduce((n, a) => n + a[k], 0) / all.length); assert.ok(mean[0] < 45000 && mean[1] < 20000 && mean[2] < 6000, mean.map((n) => Math.round(n)).join(' / ')); assert.ok(Math.max(...all.map((a) => a[0])) < 60000);
  for (const h of heads(3)) { const n = h.piece.lods.map((g) => g.index.count / 3); assert.ok(n[2] <= n[1] && n[1] <= n[0], n.join(' / ')); }
});
