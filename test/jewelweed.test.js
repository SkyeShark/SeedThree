// Spotted jewelweed: a dense stand of single watery stems with swollen joints, thin toothed leaves on stalks, orange spurred flowers level on threads under the upper ones, pods from August.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { SPECIES, generate, getSchema } from '../src/api/seedthree.js';
import { herbNodes, onStem } from '../src/core/herb-leaves.js';
import { growSpurred, planSpurred } from '../src/core/spurred-flowers.js';
import { Rng } from '../src/core/rng.js';

const root = fileURLToPath(new URL('../', import.meta.url)), S = SPECIES.jewelweed, SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], recipe = (n) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/${n}.json`, 'utf8')), mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
const part = (level, end) => { let m = null; level.object.traverse((o) => { if (o.isMesh && o.name.endsWith(end)) m = o; }); return m; }, triangles = (level) => { let n = 0; level.object.traverse((o) => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; };
const grown = (seed, controls = {}) => { const made = generate({ species: 'jewelweed', seed, controls }), stems = made.group.userData.stems; return { ...made, stems, ends: stems.filter((s) => s.terminal), leaves: part(made.group.levels[0], '_leaves').userData.plan.leaves }; };
const at = (season, more = {}) => S.resolve({ ...S, season, foliage: { ...S.foliage, ...more } }).foliage, hanging = (seed, season = 1, more = {}) => { const { stems, ends } = grown(seed, { season }), all = [...planSpurred(ends, stems, at(season, more), new Rng(1), S.bloomStalks).entries()].map(([k, v]) => ({ ...k, ...v })); return { flowers: all.filter((h) => !h.piece.count.joint), joints: all.filter((h) => h.piece.count.joint), stems, ends }; }, sum = (list, k) => list.reduce((n, h) => n + h.piece.count[k], 0);

test('its pictures are there and come from CC0 photographs', () => {
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/jewelweed_leaves_${map}.png`), map); for (const map of ['albedo', 'normal', 'orm']) assert.ok(existsSync(`${root}assets/leaves/jewelweed_flowers_${map}.png`), map); for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/jewelweed_stem_${map}.png`), map);
  for (const n of ['leaves', 'flowers', 'stem']) { const photos = Object.values(recipe(`jewelweed_${n}`).photos); assert.ok(photos.length >= 1 && photos.every((p) => p.license === 'CC0' && /inaturalist\.org\/observations\/\d+$/.test(p.page)), n); }
});

test('a dense stand of single stems, to the hip in June and to the chest in August, bare below and a roof of leaves above', () => {
  const high = [], late = []; for (const seed of SEEDS) {
    const { stems, ends, leaves } = grown(seed), below = new Set(stems.flatMap((s) => s.children)), feet = stems.filter((s) => !below.has(s)), top = Math.max(...ends.map((s) => s.points.at(-1).y)); high.push(top); assert.ok(feet.length >= 12 && feet.length <= 30, `${feet.length} stems`); assert.ok(Math.max(...feet.map((s) => s.radii[0])) < 0.008);
    const low = leaves.filter((l) => l.foot.y < top * 0.2).length; assert.ok(low < leaves.length * 0.12, `${low} of ${leaves.length} leaves near the ground`); late.push(Math.max(...grown(seed, { season: 2 }).ends.map((s) => s.points.at(-1).y)));
  }
  assert.ok(mean(high) > 0.65 && mean(high) < 1.05, `${mean(high).toFixed(2)} m`); assert.ok(mean(late) > mean(high) * 1.15 && mean(late) < 1.45, `${mean(late).toFixed(2)} m`);
});

test('leaves one by one on stalks of their own, as long as a finger, small at the tip', () => {
  for (const seed of SEEDS.slice(0, 5)) {
    const { stems, ends, leaves } = grown(seed), beds = herbNodes(ends, stems, S.foliage.herb), place = (l) => beds[l.stem].nodes.find((q) => q.i === l.node).s; assert.equal(new Set(leaves.map((l) => `${l.stem}:${l.node}`)).size, leaves.length, 'one to a joint');
    const long = leaves.map((l) => l.long); assert.ok(Math.max(...long) > 0.09 && Math.max(...long) < 0.16, `${Math.max(...long).toFixed(3)}`); assert.ok(mean(leaves.filter((l) => place(l) > 0.985).map((l) => l.long)) < mean(leaves.filter((l) => place(l) < 0.7).map((l) => l.long)) * 0.7);
    for (const l of leaves) { const q = onStem(beds[l.stem].stem, l.t); assert.ok(l.foot.distanceTo(q.p) < q.r + 0.06, 'on its stem'); } assert.ok(leaves.filter((l) => l.stalk).length > leaves.length * 0.95, 'on stalks'); assert.ok(leaves.filter((l) => l.spine.N[3].y < -0.2).length < leaves.length * 0.06, 'their upper sides up');
  }
});

test('flowers hang level under the leaves of the upper half, each on a thread; a stem swells at its joints', () => {
  let many = 0; for (const seed of SEEDS.slice(0, 6)) {
    const { flowers, joints, stems, ends } = hanging(seed), beds = new Map(herbNodes(ends, stems, S.foliage.herb).map((b) => [b.stem, b])); many += sum(flowers, 'flower');
    for (const h of flowers) { const node = beds.get(h.stem).nodes.find((q) => q.i === h.i); assert.ok(node.s >= 0.42 && h.centre.distanceTo(node.p) < 1e-6); for (const u of h.piece.plan.units) { assert.ok(u.at.y < u.fork.y - 0.004, 'below its fork'); assert.ok(Math.abs(u.a.y) < 0.2, 'level'); } }
    assert.ok(joints.length > 100); for (const h of joints) { const node = beds.get(h.stem).nodes.find((q) => `joint${q.i}` === h.i); assert.ok(h.piece.radius > node.r * 1.3 && h.piece.height < 0.012); assert.equal(h.piece.lods[1].index.count, 0, 'near by only'); }
  }
  assert.ok(many / 6 > 20 && many / 6 < 160, `${many / 6} flowers in June`); assert.equal(hanging(3, 1, { bloomShare: 0 }).flowers.length, 0);
});

test('its year: a foot high in May, first flowers in June, full flower in August, pods and yellow leaves in October', () => {
  assert.equal(getSchema('jewelweed').shape.find(({ key }) => key === 'season').default, 1); const [may, june, august, october] = [0, 1, 2, 3].map((s) => hanging(3, s).flowers); assert.equal(may.length, 0); assert.ok(sum(august, 'flower') > sum(june, 'flower') * 1.6, `${sum(june, 'flower')} and ${sum(august, 'flower')}`); assert.ok(sum(october, 'pod') > sum(october, 'flower') && sum(june, 'pod') < sum(june, 'flower') * 0.5);
  const [spring, summer, autumn] = [0, 1, 3].map((season) => grown(3, { season })), tall = (g) => Math.max(...g.stems.map((s) => s.points.at(-1).y)); assert.ok(tall(spring) < tall(summer) * 0.55, `${tall(spring).toFixed(2)}`); assert.ok(!summer.leaves.some((l) => l.cell === 'yellow') && autumn.leaves.filter((l) => l.cell === 'yellow').length > autumn.leaves.length * 0.35);
});

test('a flower is as large as in life, its spur behind and its lip below; with fewer triangles from step to step', () => {
  const k = { many: [1, 1], stalk: [0.01, 0.01], thread: [0.02, 0.02], thick: 0.00045, y: new Vector3(0, 1, 0), out: new Vector3(1, 0, 0), from: new Vector3(), size: 1, stage: 0.45 }, map = { pieces: S.bloomStalks.pieces }, one = growSpurred(k, 'a', map), u = one.plan.units[0]; assert.equal(u.part, 'flower'); const n = one.lods.map((g) => g.index.count / 3); assert.ok(n[0] < 170 && n[0] > n[1] * 6 && n[1] >= n[2], n.join(' / '));
  const P = one.lods[0].attributes.position; let back = 0, front = 0, low = 0; for (let i = 0; i < P.count; i++) { const v = new Vector3().fromBufferAttribute(P, i).sub(u.at), x = v.dot(u.a); assert.ok(Number.isFinite(x)); back = Math.min(back, x); front = Math.max(front, x); low = Math.min(low, v.y); } assert.ok(back < -0.013 && back > -0.026 && front > 0.004 && front < 0.018, `${(back * 1000).toFixed(1)} to ${(front * 1000).toFixed(1)} mm`); assert.ok(low < -0.011 && low > -0.022, `${(low * 1000).toFixed(1)} mm`);
});

test('nothing hangs in the air or lies in the ground, in twenty seeds and at the ends of the dials', () => {
  const look = (seed, controls) => { const { group } = grown(seed, controls); for (const [k, level] of group.levels.slice(0, 3).entries()) for (const end of ['_leaves', '_blooms']) { const P = part(level, end)?.geometry.attributes.position; for (let i = 0; P && i < P.count; i++) assert.ok(P.getY(i) > S.plantSink - 1e-4, `seed ${seed}, level ${k}${end}, ${JSON.stringify(controls)}: ${P.getY(i).toFixed(3)}`); } };
  for (let seed = 1; seed <= 20; seed++) look(seed, {}); for (const [i, c] of [{ height: 0.35, leafSize: 0.14 }, { height: 1.4, branches: 1 }, { stems: 1, patch: 0.05 }, { stems: 40, patch: 1.6, leaves: 0.4 }, { bloomShare: 1, headSize: 1.6, height: 0.35 }, { season: 0 }, { season: 2 }, { season: 3, bloomStage: 1 }].entries()) look(i + 1, c);
});

test('its triangles: at most some 46, 18 and 5.5 thousand on the middle of twelve seeds', () => {
  const all = SEEDS.map((seed) => grown(seed).group.levels.slice(0, 3).map(triangles)), m = [0, 1, 2].map((k) => mean(all.map((a) => a[k]))); assert.ok(m[0] < 46000 && m[1] < 18000 && m[2] < 5500, m.map((n) => Math.round(n)).join(' / ')); assert.ok(Math.max(...all.map((a) => a[0])) < 66000, `${Math.max(...all.map((a) => a[0]))}`);
});
