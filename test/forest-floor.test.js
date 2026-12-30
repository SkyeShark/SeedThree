// The plants of the wood's floor: the Christmas fern, nothing but bent fronds round a crown, and the mayapple, umbrellas on stalks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { SPECIES, generate } from '../src/api/seedthree.js';
import { planHeads } from '../src/core/flower-heads.js';
import { Rng } from '../src/core/rng.js';

const root = fileURLToPath(new URL('../', import.meta.url)), recipe = (n) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/${n}.json`, 'utf8'));
const cards = (level) => { const out = []; level.object.traverse((o) => { if (o.isInstancedMesh && /^foliage/.test(o.name)) for (let i = 0; i < o.count; i++) { const m = o.instanceMatrix.array.slice(i * 16, i * 16 + 16); out.push({ at: new Vector3(m[12], m[13], m[14]), up: new Vector3(m[4], m[5], m[6]), rows: o.geometry.index.count / 3 }); } }); return out; };

test('their pictures are there and come from CC0 photographs', () => {
  for (const name of ['christmas_fern_atlas', 'mayapple_atlas']) for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/${name}_${map}.png`), `${name}_${map}`);
  for (const x of ['a', 'b', 'c', 'd']) assert.equal(recipe(`christmas_fern_frond_${x}`).source.license, 'CC0'); for (const x of ['a', 'b']) assert.equal(recipe(`mayapple_lobe_${x}`).source.license, 'CC0');
  for (const map of ['albedo', 'normal', 'roughness']) for (const n of ['green_stalk', 'rose_cane']) assert.ok(existsSync(`${root}assets/bark/${n}_${map}.png`), n);
});

test('a fern is a fountain: the inner fronds upright, the outer ones lying out, all from one crown, bent on every level', () => {
  for (const seed of [1, 2, 3, 4]) {
    const { group, stats } = generate({ species: 'christmasFern', seed }), near = cards(group.levels[0]); assert.ok(near.length >= 14 && near.length <= 52, `${near.length} fronds`);
    const lean = near.map((c) => (c.up.angleTo(new Vector3(0, 1, 0)) * 180) / Math.PI).sort((a, b) => a - b); assert.ok(lean[0] < 26 && lean.at(-1) > 55, `${lean[0].toFixed(0)} to ${lean.at(-1).toFixed(0)} degrees`);
    for (const c of near) assert.ok(c.at.y < 0.08 && Math.hypot(c.at.x, c.at.z) < 0.06, 'out of the crown');
    const rows = group.levels.map((l) => cards(l)[0].rows); assert.ok(rows[0] > rows[1] && rows[1] > rows[2] && rows[2] > 4, `${rows}: no level lies flat`); assert.ok(stats.summary.lod0Triangles < 1800);
  }
  const wide = (crowns) => { const at = cards(generate({ species: 'christmasFern', seed: 3, controls: { crowns } }).group.levels[0]); return Math.max(...at.map((c) => Math.hypot(c.at.x, c.at.z))); }; assert.ok(wide(6) > wide(1) + 0.05);
});

test('a mayapple\'s umbrella is a closed ring of lobes on the end of its stalk, and a stalk has one or two', () => {
  const { group } = generate({ species: 'mayapple', seed: 3 }), ends = group.userData.stems.filter((s) => s.terminal), lobes = cards(group.levels[0]);
  for (const s of ends) {
    const tip = s.points.at(-1), mine = lobes.filter((l) => l.at.distanceTo(tip) < 0.012); assert.ok(mine.length >= 5 && mine.length <= 10, `${mine.length} lobes`);
    const round = mine.map((l) => Math.atan2(l.up.z, l.up.x)).sort((a, b) => a - b), gaps = round.map((a, i) => (i ? a - round[i - 1] : a + 2 * Math.PI - round.at(-1))); assert.ok(Math.max(...gaps) < (2 * Math.PI / mine.length) * 1.5, `a gap of ${(Math.max(...gaps) * 57.3).toFixed(0)} degrees`);
  }
  const stalks = (twoLeaved) => { const { stems } = generate({ species: 'mayapple', seed: 3, controls: { twoLeaved } }).group.userData; return stems.filter((s) => s.terminal).length / stems.filter((s) => s.points[0].y < 0.001).length; }; assert.equal(stalks(0), 1); assert.equal(stalks(1), 2);
  const tall = group.userData.stems.filter((s) => s.terminal).map((s) => s.points.at(-1).y); assert.ok(Math.max(...tall) < Math.min(...tall) * 2, `${tall.map((h) => h.toFixed(2))}`);
});

test('its flowers and fruits hang at the forks, and only there', () => {
  const S = SPECIES.mayapple, at = (controls) => { const { group } = generate({ species: 'mayapple', seed: 3, controls }), st = group.userData.stems; return { forks: st.filter((s) => s.children.length > 1).map((s) => s.points.at(-1)), heads: [...planHeads(st.filter((s) => s.terminal), st, { ...S.foliage, ...controls }, new Rng(`${S.name}:3:blooms`), S.bloomStalks).values()] }; };
  const { forks, heads } = at({ bloomShare: 1 }); assert.ok(heads.length > forks.length * 0.6 && heads.length <= forks.length, `${heads.length} flowers at ${forks.length} forks`);
  for (const h of heads) { const p = new Vector3().setFromMatrixPosition(h.matrix), up = new Vector3(0, 1, 0).transformDirection(h.matrix); assert.ok(Math.min(...forks.map((f) => f.distanceTo(p))) < 0.01); assert.ok(up.y < 0, 'it nods'); }
  assert.ok(at({ bloomShare: 1, bloomStage: 1, fruitSet: 1 }).heads.some((h) => h.piece.count.fruit === 1)); assert.equal(at({ bloomShare: 1, twoLeaved: 0 }).heads.length, 0);
});
