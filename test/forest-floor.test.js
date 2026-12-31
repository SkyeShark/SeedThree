// The plants of the wood's floor: the Christmas fern, every leaflet its own on fronds that lie down on the ground, and the mayapple, umbrellas on stalks.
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
  for (const name of ['christmas_fern_leaflets', 'mayapple_atlas']) for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/${name}_${map}.png`), `${name}_${map}`);
  const photos = Object.values(recipe('christmas_fern_leaflets').photos); assert.ok(photos.length >= 4 && photos.every((p) => p.license === 'CC0' && p.page)); for (const x of ['a', 'b']) assert.equal(recipe(`mayapple_lobe_${x}`).source.license, 'CC0');
  for (const map of ['albedo', 'normal', 'roughness']) for (const n of ['green_stalk', 'rose_cane']) assert.ok(existsSync(`${root}assets/bark/${n}_${map}.png`), n);
});

// ---- the fern
const DEG = 180 / Math.PI, UP = new Vector3(0, 1, 0), FERN = SPECIES.christmasFern, leaves = (level) => { let m = null; level.object.traverse((o) => { if (o.isMesh && /_leaves$/.test(o.name)) m = o; }); return m; };
const fern = (seed, controls = {}, lod = {}) => { const made = generate({ species: 'christmasFern', seed, controls, lod }), meshes = made.group.levels.map(leaves); return { ...made, meshes, plan: meshes[0].userData.plan }; };
const points = (m) => { const p = m.geometry.attributes.position; return Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i)); };

test('a fern is a fountain: the inner fronds upright, the outer ones lying out, all from one crown, every one bent, no two alike', () => {
  for (const seed of [1, 2, 3, 4]) {
    const { plan } = fern(seed), green = plan.fronds.filter((f) => f.state < 2); assert.ok(green.length >= 16 && green.length <= 48, `${green.length} fronds`);
    const lean = plan.fronds.map((f) => f.T[0].angleTo(UP) * DEG).sort((a, b) => a - b); assert.ok(lean[0] < 26 && lean.at(-1) > 55, `${lean[0].toFixed(0)} to ${lean.at(-1).toFixed(0)} degrees`);
    for (const f of plan.fronds) assert.ok(f.foot.y < 0.08 && Math.hypot(f.foot.x, f.foot.z) < 0.06, 'out of the crown');
    const bend = green.map((f) => f.T[0].angleTo(f.T.at(-1)) * DEG).sort((a, b) => a - b); assert.ok(bend[Math.floor(bend.length / 2)] > 30, `half of them bend by less than ${bend[Math.floor(bend.length / 2)].toFixed(0)} degrees`);
    const long = green.map((f) => f.L).sort((a, b) => a - b); assert.ok(long.at(-1) > long[0] * 1.3 && long[0] > 0.2 && long.at(-1) < 1.1, `${long[0].toFixed(2)} to ${long.at(-1).toFixed(2)} m`); assert.equal(new Set(long.map((l) => l.toFixed(5))).size, long.length);
  }
  const wide = (crowns) => Math.max(...fern(3, { crowns }).plan.fronds.map((f) => Math.hypot(f.foot.x, f.foot.z))); assert.ok(wide(6) > wide(1) + 0.05);
});

test('a frond is a bare stalk and then pair by pair its leaflets, the longest below its middle, short ones at the end', () => {
  for (const seed of [2, 5, 9]) for (const [n, f] of fern(seed).plan.fronds.entries()) {
    if (f.state === 2 || f.fertile) continue;
    const mine = fern(seed).plan.leaflets.filter((l) => l.frond === n && !l.tip), pairs = 1 + Math.max(...mine.map((l) => l.k)), third = (a, b) => { const some = mine.filter((l) => l.k >= pairs * a && l.k < pairs * b); return some.reduce((x, l) => x + l.h, 0) / some.length; };
    assert.ok(pairs >= 14 && pairs <= 44, `${pairs} pairs`); assert.ok(f.bare > f.L * 0.12);
    assert.ok(Math.min(...mine.map((l) => new Vector3(...l.foot).distanceTo(f.foot))) > f.bare * 0.6, 'the stalk is bare'); assert.ok(third(0.1, 0.45) > third(0.75, 1) * 1.35, 'drawn out to a point');
  }
});

test('nothing of a fern lies below the ground, on no level, for twenty seeds and for dials pushed to their ends', () => {
  const look = (seed, controls) => { for (const [k, m] of fern(seed, controls).meshes.entries()) { const low = Math.min(...points(m).map((p) => p.y)) - FERN.plantSink; assert.ok(low > 0, `seed ${seed}, level ${k}, ${JSON.stringify(controls ?? {})}: ${(low * 1000).toFixed(1)} mm`); } };
  for (let seed = 1; seed <= 20; seed++) look(seed); look(3, { arching: 140, spread: 88 }); look(4, { arching: 0, spread: 88, wilted: 16 }); look(5, { crooks: 16, crowns: 7 }); look(6, { frondLength: 1, frondVary: 0.6 });
  // and the outer ones come to rest on it: they run on along it, a finger's breadth of air under them at most
  const { plan } = fern(3), lying = plan.fronds.filter((f) => f.touch < 0.9); assert.ok(lying.length >= 4, `${lying.length} lie down`); for (const f of lying) for (const p of f.P.slice(Math.ceil(f.touch * 30) + 2)) assert.ok(p.y - FERN.plantSink < 0.07, `${((p.y - FERN.plantSink) * 100).toFixed(1)} cm up`);
});

test('its levels have the same leaflets in the same places, with fewer triangles', () => {
  for (const seed of [3, 7]) {
    const { meshes, stats } = fern(seed), n = meshes.map((m) => m.geometry.index.count / 3); assert.ok(n[0] < 13000 && n[1] < n[0] * 0.7 && n[2] < n[1] * 0.45 && n[2] > 600, n.join(' / ')); assert.equal(stats.perLod.length >= 3, true);
    const near = points(meshes[0]), cell = new Map(), key = (p) => [p.x, p.y, p.z].map((v) => Math.round(v / 0.01)).join(); for (const p of near) (cell.get(key(p)) ?? cell.set(key(p), []).get(key(p))).push(p);
    const by = (p) => { let best = Infinity; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const q of cell.get([Math.round(p.x / 0.01) + x, Math.round(p.y / 0.01) + y, Math.round(p.z / 0.01) + z].join()) ?? []) best = Math.min(best, q.distanceTo(p)); return best; };
    const off = points(meshes[1]).map(by).filter((d) => d > 0.004).length / points(meshes[1]).length; assert.ok(off < 0.03, `${(off * 100).toFixed(1)} % of the middle level's points stand elsewhere`);
  }
});

test('in the wind each frond sways from its foot, out of step with the others, and what lies on the ground lies still', () => {
  const { plan } = fern(3), tips = plan.leaflets.filter((l) => l.tip), up = tips.filter((l) => plan.fronds[l.frond].touch === 1 && plan.fronds[l.frond].lean < 30); assert.ok(up.length && up.every((l) => l.sway > 0.05 && l.sway < 0.3));
  for (const l of plan.leaflets) { const f = plan.fronds[l.frond]; if (f.touch < 1 && l.tip) assert.equal(l.sway, 0); } for (const f of plan.fronds) assert.ok(f.sway(0) < 1e-6);
  assert.ok(new Set(plan.leaflets.map((l) => l.anchor.map((v) => v.toFixed(2)).join())).size >= plan.fronds.length - 1);
});

test('its dials: spores under the narrow ends of fertile fronds, last year\'s bronze ones, brown ones beneath, and the crooks of April', () => {
  const S = FERN.foliage.leaflets, worn = (controls) => { const { plan } = fern(4, controls); return { plan, has: (...cells) => plan.leaflets.some((l) => cells.includes(l.cell) || cells.includes(l.beneath)) }; };
  assert.ok(worn({ fertile: 1 }).has(S.fertile, S.spent)); assert.ok(!worn({ fertile: 0 }).has(S.fertile, S.spent, S.spores)); assert.ok(worn({ lastYear: 1 }).has(...S.old)); assert.ok(!worn({ lastYear: 0 }).has(...S.old)); assert.ok(!worn({ wilted: 0 }).has(...S.dead));
  const all = worn({ wilted: 6 }).plan.fronds, brown = all.filter((f) => f.state === 2); assert.ok(brown.length >= 4 && brown.every((f) => f.P.at(-1).y < 0.06), 'they lie on the ground'); assert.ok(all.findIndex((f) => f.state < 2) === brown.length, 'laid first, so beneath the others');
  const { plan } = worn({ crooks: 8 }); assert.ok(plan.crooks.length >= 5); for (const k of plan.crooks) { const coil = k.rings.filter((r) => r.coiled); assert.ok(coil[0].r > coil.at(-1).r * 2 && coil[0].p.distanceTo(coil.at(-1).p) < 0.03, 'a coil that narrows to its middle'); } assert.ok(plan.fronds.every((f) => f.state >= 1 || f.fertile), 'in April the green ones are last year\'s'); assert.equal(worn({}).plan.crooks.length, 0);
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
