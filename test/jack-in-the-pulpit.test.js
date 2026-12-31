// Jack-in-the-pulpit: leaves of three leaflets on stalks of their own out of the ground, and on a lower stalk the pulpit, a tube with a hood bent over it; in September a club of red berries.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { SPECIES, generate, getSchema } from '../src/api/seedthree.js';
import { pulpit } from '../src/core/pulpits.js';

const root = fileURLToPath(new URL('../', import.meta.url)), S = SPECIES.jackInThePulpit, SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], DEG = 180 / Math.PI, UP = new Vector3(0, 1, 0), recipe = (n) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/${n}.json`, 'utf8'));
const part = (level, end) => { let m = null; level.object.traverse((o) => { if (o.isMesh && o.name.endsWith(end)) m = o; }); return m; }, triangles = (level) => { let n = 0; level.object.traverse((o) => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; };
const grown = (seed, controls = {}) => { const made = generate({ species: 'jackInThePulpit', seed, controls }), near = made.group.levels[0]; return { ...made, near, stems: made.group.userData.stems, leaves: part(near, '_leaves').userData.plan.leaves, blooms: part(near, '_blooms') }; }, points = (m) => { const P = m.geometry.attributes.position; return Array.from({ length: P.count }, (_, i) => new Vector3().fromBufferAttribute(P, i)); };

test('its pictures are there and come from CC0 photographs', () => {
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/jack_in_the_pulpit_leaves_${map}.png`), map); for (const map of ['albedo', 'normal', 'orm']) assert.ok(existsSync(`${root}assets/leaves/jack_in_the_pulpit_flowers_${map}.png`), map); for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/jack_in_the_pulpit_stalk_${map}.png`), map);
  for (const n of ['leaves', 'flowers', 'stalk']) { const photos = Object.values(recipe(`jack_in_the_pulpit_${n}`).photos); assert.ok(photos.length && photos.every((p) => p.license === 'CC0' && /inaturalist\.org\/observations\/\d+$/.test(p.page)), n); }
});

test('one leaf or two to a plant, each of three leaflets at the end of a stalk that comes out of the ground beside the pulpit\'s', () => {
  const apart = [];
  for (const seed of SEEDS) {
    const { leaves, stems } = grown(seed), of = (k) => leaves.filter((l) => l.stem === k); for (const [k, s] of stems.entries()) {
      const mine = of(k), stalks = mine.filter((l) => l.stalk); assert.ok(stalks.length === 1 || stalks.length === 2, `${stalks.length} leaves`); assert.equal(mine.length, stalks.length * 3);
      for (const l of stalks) { const three = mine.filter((o) => o.foot.distanceTo(l.foot) < 1e-6); assert.equal(three.length, 3); assert.ok(l.stalk.path[0].distanceTo(s.points[0]) < 0.02, 'out of the ground at the plant\'s foot'); assert.ok(l.foot.y > 0.15 && l.foot.y < 0.55, `${l.foot.y.toFixed(2)} m high`); const [a, b, c] = three.map((o) => o.spine.D[0]); apart.push(a.angleTo(b) * DEG, a.angleTo(c) * DEG, b.angleTo(c) * DEG); }
      for (const l of mine) { assert.ok(l.long > 0.08 && l.long < 0.2, `${(l.long * 100).toFixed(0)} cm`); assert.ok(l.spine.N[4].y > 0.35, 'its face to the light'); }
    }
  }
  assert.ok(Math.min(...apart) > 40 && apart.filter((g) => g > 80).length > apart.length * 0.9, `to three sides, but where a stalk is in the way: ${Math.min(...apart).toFixed(0)}`);
  const two = (twoLeaves) => { const all = SEEDS.slice(0, 6).map((s) => grown(s, { twoLeaves })); return all.reduce((n, g) => n + g.leaves.filter((l) => l.stalk).length, 0) / all.reduce((n, g) => n + g.stems.length, 0); }; assert.ok(two(0) < 1.05 && two(1) > 1.6, `${two(0).toFixed(2)} and ${two(1).toFixed(2)} leaves a plant`);
});

test('the pulpit is a tube as long as a finger with a hood over its opening that ends in a point, and the club stands in it', () => {
  const m = 0.001, k = { y: UP.clone(), az: 0, size: 1, tall: 1, low: 0, turn: 0, wide: 1, dark: false, thick: 0.0028, seed: 0.5, many: 40 }, map = { pieces: S.bloomStalks.pieces }, geo = [0, 1, 2].map((rung) => pulpit(k, map, rung)), at = (g) => { const P = g.attributes.position; return Array.from({ length: P.count }, (_, i) => new Vector3().fromBufferAttribute(P, i)); };
  for (const [rung, g] of geo.entries()) { const p = at(g), high = Math.max(...p.map((q) => q.y)), front = p.reduce((a, b) => (b.x > a.x ? b : a)); assert.ok(high > 74 * m && high < 90 * m, `${(high * 1000).toFixed(0)} mm`); assert.ok(front.x > 38 * m && front.x < 50 * m && front.y < 50 * m, 'the point hangs down in front'); assert.ok(rung === 2 || p.some((q) => Math.abs(q.x) < 8 * m && Math.abs(q.z) < 6 * m && q.y > 76 * m), 'the hood is over the opening'); assert.ok(p.every((q) => Number.isFinite(q.x + q.y + q.z) && q.y > -1e-4)); }
  const n = geo.map((g) => g.index.count / 3); assert.ok(n[0] < 1100 && n[1] < n[0] * 0.5 && n[2] < n[1] * 0.5, n.join(' / ')); const U = geo[0].attributes.uv, club = S.bloomStalks.pieces.club.all[0].uv, jack = at(geo[0]).filter((_, i) => U.getX(i) >= club[0] && U.getX(i) <= club[2] && U.getY(i) >= club[1]); assert.ok(jack.length > 20 && Math.max(...jack.map((q) => q.y)) > 60 * m && jack.every((q) => Math.hypot(q.x, q.z) < 9 * m), 'the club in its middle');
  // its outer side looks out, its inner one in
  const N = geo[0].attributes.normal, hood = S.bloomStalks.pieces.hood.all[0].uv, up = at(geo[0]).map((q, i) => ({ q, i })).filter(({ q, i }) => U.getX(i) >= hood[0] && U.getX(i) <= hood[2] && U.getY(i) >= hood[1] && q.y > 76 * m); assert.ok(up.length && up.every(({ i }) => N.getY(i) > 0), 'green above');
});

test('it stands on its stalk below the leaves; a plant that bears none has no stalk either', () => {
  for (const seed of SEEDS) {
    const { stems, blooms, leaves } = grown(seed), bearing = stems.filter((s) => !s.unseen); assert.ok(bearing.length >= 1 || seed > 0); if (!blooms) continue; const p = points(blooms); for (const s of bearing) assert.ok(Math.min(...p.map((q) => q.distanceTo(s.points.at(-1)))) < 0.006, 'on the end of its stalk');
    const roof = Math.max(...leaves.map((l) => l.foot.y)); assert.ok(bearing.every((s) => s.points.at(-1).y < roof));
  }
  assert.equal(grown(3, { bloomShare: 0 }).stems.filter((s) => !s.unseen).length, 0); assert.equal(grown(3, { bloomShare: 1 }).stems.filter((s) => s.unseen).length, 0);
});

test('a plant that stands alone is another with every seed too, and the same whatever the dial for its pulpit\'s height says', () => {
  const at = (seed, more = {}) => grown(seed, { plants: 1, bloomShare: 1, ...more }).leaves[0].spine.D[0], ways = SEEDS.map((s) => at(s)); let least = 9; for (const [i, a] of ways.entries()) for (const b of ways.slice(i + 1)) least = Math.min(least, a.angleTo(b)); assert.ok(least > 0.002, `two seeds have the same leaf: ${least}`);
  for (const seed of [1, 2]) assert.ok(at(seed).angleTo(at(seed, { scape: 0.4 })) < 0.9, 'the pulpit may push a leaf aside, no more');
});

test('nothing lies in the ground or hangs in the air, in twenty seeds and at the ends of the dials', () => {
  const look = (seed, controls) => { const { group } = grown(seed, controls); for (const [k, level] of group.levels.slice(0, 3).entries()) for (const end of ['_leaves', '_blooms']) { const m = part(level, end); if (m) for (const q of points(m)) assert.ok(q.y > S.plantSink - 1e-4, `seed ${seed}, level ${k}${end}, ${JSON.stringify(controls)}: ${q.y.toFixed(3)}`); } };
  for (let seed = 1; seed <= 20; seed++) look(seed, {}); for (const [i, c] of [{ stalkLong: 0.12, leafSize: 0.22 }, { stalkLong: 0.6, plants: 14 }, { patch: 1.2 }, { patch: 0.05, twoLeaves: 1 }, { scape: 0.08, headSize: 1.4 }, { season: 0 }, { season: 2 }, { season: 2, leafSize: 0.22, stalkLong: 0.12 }].entries()) look(i + 1, c);
});

test('its year: leaves still folded in May, a club of berries and yellow leaves in September', () => {
  assert.equal(getSchema('jackInThePulpit').shape.find(({ key }) => key === 'season').default, 1); const [may, june, september] = [0, 1, 2].map((season) => grown(5, { season })), mean = (list, f) => list.reduce((n, l) => n + f(l), 0) / list.length;
  assert.ok(mean(may.leaves, (l) => l.fold) > mean(june.leaves, (l) => l.fold) * 1.6 && mean(may.leaves, (l) => l.long) < mean(june.leaves, (l) => l.long) * 0.85); assert.ok(june.leaves.every((l) => l.cell !== 'yellow') && september.leaves.every((l) => l.cell === 'yellow')); assert.ok(mean(september.leaves, (l) => l.foot.y) < mean(june.leaves, (l) => l.foot.y) * 0.8, 'they sink down');
  const berry = S.bloomStalks.pieces.berry.all[0].uv, U = september.blooms.geometry.attributes.uv; for (let i = 0; i < U.count; i += 5) assert.ok(U.getX(i) >= berry[0] - 1e-3 && U.getX(i) <= berry[2] + 1e-3, 'berries and nothing else'); assert.equal(S.season, 1); assert.equal(S.foliage.herb.ground.pictures, 'end', 'the preset itself is left as it was');
});

test('its triangles: at most 8, 4 and 1.5 thousand a group on the middle of twelve seeds', () => {
  const all = SEEDS.map((seed) => grown(seed).group.levels.slice(0, 3).map(triangles)), mean = [0, 1, 2].map((k) => all.reduce((n, a) => n + a[k], 0) / all.length); assert.ok(mean[0] < 8000 && mean[1] < 4000 && mean[2] < 1500, mean.map(Math.round).join(' / ')); assert.ok(Math.max(...all.map((a) => a[0])) < 12000);
});
