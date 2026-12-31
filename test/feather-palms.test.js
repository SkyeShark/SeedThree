// The feather palms whose leaflets are bodies of their own (src/core/palm-leaves.js), on a trunk with a girth of its own (palm-trunk.js), their fruit in the round (palm-fruit.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { SPECIES, generate, getSchema } from '../src/api/seedthree.js';
import { individualizePalm } from '../src/core/tree.js';
import { generateDichotomous } from '../src/core/dichotomous.js';
import { FROND_LOD_SPECS, buildCrownGeometry, layoutCrown } from '../src/core/frond-builder.js';
import { BROOMS, emitBrooms, emitNuts, planNuts } from '../src/core/palm-fruit.js';
import { bladeAcc, leaflet, stops } from '../src/core/palm-leaves.js';
import { barkAcc, planTrunk, trunkGeometry } from '../src/core/palm-trunk.js';
import { Rng } from '../src/core/rng.js';

const root = fileURLToPath(new URL('../', import.meta.url)), SEEDS = [1, 2, 3, 4, 5, 6, 7, 8], recipe = (n) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/${n}.json`, 'utf8')), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
// what each of them has in life: leaves at once, their length (m), leaflets on a leaf, the longest (m), the trunk's thickness at breast height and its length (m)
const PALMS = {
  coconutPalm: { bark: 'coconut_palm', leaves: 'coconut_palm_leaflets', scan: 'palm_bark', fronds: [22, 36], long: [4, 6], leaflets: [160, 240], leaflet: [0.7, 1.2], thick: [0.22, 0.36], high: [7, 20] },
  canaryIslandDatePalm: { bark: 'canary_palm', leaves: 'canary_palm_leaflets', scan: null, fronds: [90, 118], long: [3.6, 5.6], leaflets: [140, 200], leaflet: [0.35, 0.6], thick: [0.5, 0.9], high: [5, 13] },
  royalPalm: { bark: 'royal_palm', leaves: 'royal_palm_leaflets', scan: 'palm_tree_bark', fronds: [13, 19], long: [3.2, 5], leaflets: [230, 300], leaflet: [0.6, 1.1], thick: [0.36, 0.62], high: [8, 19] },
  queenPalm: { bark: 'queen_palm', leaves: 'queen_palm_leaflets', scan: 'palm_tree_bark', fronds: [12, 19], long: [3.2, 5.4], leaflets: [380, 500], leaflet: [0.6, 1], thick: [0.24, 0.42], high: [5, 13] },
};
const each = (name, fn) => { for (const [key, life] of Object.entries(PALMS)) test(`${SPECIES[key].name}: ${name}`, () => fn(key, life, SPECIES[key])); };
/** A palm's own plan, as buildFrondTree lays it. */
const planned = (key, seed, change = null) => { const S = SPECIES[key], ind = individualizePalm(change ? { ...S, foliage: { ...S.foliage, ...change } } : S, seed), { stems } = generateDichotomous(ind.params, new Rng(`${S.name}:${seed}`)); for (const s of stems) s.winds = s.points.map(() => 0); const trunk = planTrunk(stems, ind.params, `${S.name}:${seed}`), base = { pos: stems[0].points[0].clone(), radius: stems[0].radii[0] }; return { ind, stems, trunk, crown: layoutCrown(trunk.top, base, ind.foliage, new Rng(`${S.name}:${seed}:crown`)) }; };
const meshes = (level) => { const out = []; level.object.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };

each('its pictures are there, and come from a scan and photographs under CC0', (key, life) => {
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/${life.bark}_${map}.png`), map); for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/${life.leaves}_${map}.png`), map);
  const bark = recipe(`${life.bark}_bark`), leaves = recipe(life.leaves); for (const p of [...Object.values(bark.photos), ...Object.values(leaves.photos)]) assert.ok(p.license === 'CC0' && /inaturalist\.org\/observations\/\d+$/.test(p.page), JSON.stringify(p));
  if (life.scan) assert.ok(bark.barks.some((b) => b.scan?.library === 'Poly Haven' && b.scan.id === life.scan)); assert.ok(leaves.leaflets.some((l) => l.photo ?? leaves.all?.photo));
});

each('three levels within their limits, one bark and one leaves mesh each near by, and never a fork', (key) => {
  for (const seed of SEEDS) {
    const { group, stats } = generate({ species: key, seed }), t = (n) => stats.perLod.find((l) => l.name === n).triangles; assert.equal(stats.summary.lodCount, 3); assert.ok(t('LOD0') <= 90000 && t('LOD0') > 30000, `seed ${seed}: ${t('LOD0')}`); assert.ok(t('LOD1') <= 50000 && t('LOD1') < 0.65 * t('LOD0'), `seed ${seed}: ${t('LOD1')}`); assert.ok(t('LOD2') < 0.6 * t('LOD1'), `seed ${seed}: ${t('LOD2')}`);
    for (const level of group.levels.slice(0, 2)) { const m = meshes(level); assert.equal(m.length, 2); assert.ok(m.every((x) => !x.isInstancedMesh)); assert.ok(m[0].geometry.attributes.aStemCenter && m[0].geometry.attributes.aWind); const g = m[1].geometry; assert.ok(m[1].name.endsWith('_leaves') && g.attributes.aThickness && g.attributes.aWindVec && g.attributes.aAnchorPos); assert.deepEqual(g.userData.exportAttributes, ['position', 'normal', 'uv']); for (const x of m) for (const v of x.geometry.attributes.position.array) assert.ok(Number.isFinite(v)); }
    assert.ok(group.userData.stems.every((s) => s.children.length <= 1));
  }
});

each('every face of trunk, stalks, feet and fruit is wound the way it looks: nothing is culled that should be seen', (key) => {
  const { group } = generate({ species: key, seed: 3 }), a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), m = new Vector3();
  for (const level of group.levels) { const g = meshes(level)[0].geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index.array; let bad = 0, all = 0; for (let t = 0; t < I.length; t += 3) { a.fromBufferAttribute(P, I[t]); b.fromBufferAttribute(P, I[t + 1]).sub(a); c.fromBufferAttribute(P, I[t + 2]).sub(a); b.cross(c); if (b.length() < 1e-11) continue; n.set(0, 0, 0); for (let k = 0; k < 3; k++) n.add(m.fromBufferAttribute(N, I[t + k])); all++; if (b.dot(n) < 0) bad++; } assert.ok(bad < 0.002 * all, `${level.object.name}: ${bad} of ${all}`); }
});

each('every seed is another palm, and the same seed the same', (key, life) => {
  const of = (seed) => generate({ species: key, seed }).stats.summary; assert.deepEqual(of(3), of(3)); assert.notDeepEqual(of(3), of(4));
  const drawn = SEEDS.map((s) => individualizePalm(SPECIES[key], s)), high = drawn.map((d) => d.height); assert.ok(Math.min(...high) >= life.high[0] && Math.max(...high) <= life.high[1] && Math.max(...high) - Math.min(...high) > 1.5, high.map((h) => h.toFixed(1)).join()); assert.ok(new Set(drawn.map((d) => d.lean.toFixed(1))).size > 5);
});

each('as many leaves and leaflets as in life, and as long', (key, life, S) => {
  for (const seed of SEEDS.slice(0, 4)) {
    const { ind, crown } = planned(key, seed), live = crown.fronds.filter((f) => !f.dead); assert.ok(live.length >= life.fronds[0] && live.length <= life.fronds[1], `${live.length} leaves`); const long = Math.max(...live.map((f) => f.length)); assert.ok(long >= life.long[0] && long <= life.long[1], `${long} m`);
    const { leaflets } = buildCrownGeometry({ ...crown, fronds: live }, { ...ind.foliage, dome: false }, FROND_LOD_SPECS.LOD0); assert.ok(leaflets / live.length >= life.leaflets[0] && leaflets / live.length <= life.leaflets[1], `${leaflets / live.length} leaflets a leaf`);
  }
  assert.ok(S.foliage.blades.longest >= life.leaflet[0] && S.foliage.blades.longest <= life.leaflet[1]);
});

each('the trunk: thick at its foot, its bark unbroken from the ground to the crown, nearer and farther', (key, life) => {
  for (const seed of SEEDS.slice(0, 4)) {
    const { trunk, stems } = planned(key, seed), at = (s) => 2 * trunk.radius(s); assert.ok(at(1.4) >= life.thick[0] && at(1.4) <= life.thick[1], `${at(1.4)} m`); assert.ok(at(0) > 1.15 * at(1.4)); assert.ok(Math.abs(stems.at(-1).radii.at(-1) - trunk.radius(trunk.long)) < 0.02);
    let up = trunk.runs[0].parts[0].s0; assert.ok(up < 0); for (const { parts } of trunk.runs) for (const p of parts) { assert.ok(Math.abs(p.s0 - up) < 1e-9 && p.s1 > p.s0 && p.v0 >= 0 && p.v1 <= 1 + 1e-9); up = p.s1; } assert.ok(Math.abs(up - trunk.long) < 1e-6);
    for (const spec of [FROND_LOD_SPECS.LOD0, FROND_LOD_SPECS.LOD1, FROND_LOD_SPECS.LOD2]) { const g = trunkGeometry(trunk, spec.trunk); g.computeBoundingBox(); assert.ok(g.boundingBox.min.y < 0 && g.boundingBox.max.y > trunk.top.pos.y - 0.35); }
  }
});

each('a dial set to the value it stands at changes nothing, at its ends it still grows a palm', (key, life, S) => {
  const near = (a, b, at) => { if (typeof a === 'number') return assert.ok(Math.abs(a - b) < 1e-9, `${at}: ${a}, ${b}`); if (a && typeof a === 'object') { assert.equal(Object.keys(a).length, Object.keys(b).length, at); for (const k of Object.keys(a)) near(a[k], b[k], `${at}.${k}`); } else assert.equal(a, b, at); };
  for (const c of [...S.controls, ...S.advancedControls]) { const own = structuredCloneOf(S), v = c.get(own); assert.ok(c.dropdown ? Object.values(c.dropdown).includes(v) : v >= c.min && v <= c.max, `${c.key}: ${v}`); c.set(own, v); near(own.foliage, S.foliage, c.key); near(own.params, S.params, c.key); }
  for (const c of S.controls) for (const v of c.dropdown ? Object.values(c.dropdown).slice(-1) : [c.min, c.max]) { const { stats } = generate({ species: key, seed: 2, controls: { [c.key]: v } }); assert.ok(stats.summary.lod0Triangles > 5000 && Number.isFinite(stats.summary.heightMeters), `${c.key} ${v}`); }
});

test('a leaflet: it hangs as far as it is told, ends in a point, and keeps its width where it is folded', () => {
  const out = new Vector3(1, 0, 0), up = new Vector3(0, 1, 0), of = (hang, more = {}) => { const a = bladeAcc(); leaflet(a, new Vector3(), out, up, 1, 0.02, [[0, 0.5], [0.3, 1], [1, 0]], [0, 0, 1, 1], { hang, bow: 0.6, ...more }); return a; }, tip = (a) => new Vector3().fromArray(a.pos, a.pos.length - 3);
  assert.ok(Math.abs(tip(of(0)).x - 1) < 1e-9 && Math.abs(tip(of(0)).y) < 1e-9); const down = [0.3, 0.6, 0.95].map((h) => tip(of(h)).y); assert.ok(down[0] < -0.15 && down[1] < down[0] - 0.15 && down[2] < down[1] - 0.1, down.join());
  const flat = of(0.5), folded = of(0.5, { folded: true, fold: -0.35 }); assert.equal(flat.idx.length / 3, 3); assert.equal(folded.idx.length / 3, 6); const wide = (a, n) => new Vector3().fromArray(a.pos, 3 * n).distanceTo(new Vector3().fromArray(a.pos, 3 * (n + (a === flat ? 1 : 2)))); assert.ok(Math.abs(wide(flat, 2) - 0.04) < 1e-6); assert.ok(wide(folded, 3) > 0.037 && wide(folded, 3) < 0.04);
  assert.equal(stops([[0, 1], [1, 3]], 0.5), 2); assert.equal(stops(7, 0.2), 7);
});

test('the coconut\'s old leaves are curtains: their leaflets hang, those of the youngest stand out', () => {
  const { ind, crown } = planned('coconutPalm', 3), drop = (fr) => { const acc = buildCrownGeometry({ ...crown, fronds: [fr], nuts: null, heart: null }, ind.foliage, { ...FROND_LOD_SPECS.LOD1, bunches: false }).leaves, p = acc.attributes.position, uv = acc.attributes.uv, out = []; for (let i = 1; i < p.count; i++) if (uv.getY(i) > 0.9 && uv.getY(i - 1) < uv.getY(i)) { let k = i; while (k && uv.getY(k - 1) < uv.getY(k) + 1e-6 && uv.getY(k) > 0.01) k--; const d = new Vector3().fromBufferAttribute(p, i).sub(new Vector3().fromBufferAttribute(p, k)); out.push(d.y / d.length()); } return mean(out); };
  const live = crown.fronds.filter((f) => !f.dead), young = live.slice(1, 5).map(drop), old = live.slice(-8, -2).map(drop); assert.ok(mean(old) < -0.7, `old ${mean(old)}`); assert.ok(mean(young) > mean(old) + 0.35, `young ${mean(young)}`);
});

test('coconuts: a bunch to a leaf, from buttons to heads, none in another and none in the trunk, all of them at every level', () => {
  for (const seed of SEEDS.slice(0, 5)) {
    const { ind, trunk, crown } = planned('coconutPalm', seed), { nuts } = crown; assert.equal(nuts.length, ind.foliage.nuts.bunches); assert.ok(mean(nuts[0].nuts.map((n) => n.long)) < 0.1 && mean(nuts.at(-1).nuts.map((n) => n.long)) > 0.2); assert.ok(nuts.slice(3).every((b) => b.nuts.length >= 5 && b.nuts.length <= 16), nuts.map((b) => b.nuts.length).join());
    for (const b of nuts) for (const [i, n] of b.nuts.entries()) { for (const m of b.nuts.slice(0, i)) assert.ok(n.p.distanceTo(m.p) > 0.85 * (n.wide + m.wide), `bunch ${b.age}: two nuts in one place`); const v = n.p.clone().sub(trunk.top.pos), y = v.dot(trunk.top.dir); if (y < 0) assert.ok(v.addScaledVector(trunk.top.dir, -y).length() > trunk.top.radius + 0.5 * n.wide, 'a nut in the trunk'); }
    for (const rung of [0, 1, 2]) { const acc = barkAcc(); emitNuts(nuts, ind.foliage.nuts, rung, acc); const P = acc.pos; for (const b of nuts) for (const n of b.nuts) { let near = false; for (let i = 0; i < P.length && !near; i += 3) near = Math.hypot(P[i] - n.at.x - n.dir.x * n.long, P[i + 1] - n.at.y - n.dir.y * n.long, P[i + 2] - n.at.z - n.dir.z * n.long) < 1e-4; assert.ok(near, `level ${rung}: a nut is missing`); } }
  }
  assert.equal(planNuts([], { pos: new Vector3(), dir: new Vector3(0, 1, 0), radius: 0.1 }, {}, 'x').length, 0);
});

test('the coconut\'s dials: nuts and their colour, dead leaves, the curtain, the foot, the lean', () => {
  const plain = generate({ species: 'coconutPalm', seed: 4 }), t = (c) => generate({ species: 'coconutPalm', seed: 4, controls: c }).stats.summary.lod0Triangles, n = plain.stats.summary.lod0Triangles; assert.ok(t({ bunches: 0 }) < n - 5000 && t({ bunches: 14 }) > n + 2000); assert.ok(t({ deadLeaves: 8 }) > n + 4000); assert.ok(t({ roots: 0 }) < n - 800);
  const keys = [...getSchema('coconutPalm').shape, ...(getSchema('coconutPalm').advanced ?? [])].map(({ key }) => key); for (const k of ['trunkHeight', 'lean', 'frondCount', 'frondLength', 'droop', 'curtain', 'deadLeaves', 'bunches', 'nutColour']) assert.ok(keys.includes(k), k);
  const S = structuredCloneOf(SPECIES.coconutPalm), dial = (key, v) => [...S.controls, ...S.advancedControls].find((c) => c.key === key).set(S, v), read = (key) => [...S.controls, ...S.advancedControls].find((c) => c.key === key).get(S);
  assert.equal(read('nutColour'), 0); dial('nutColour', 2); assert.equal(read('nutColour'), 2); assert.notDeepEqual(S.foliage.nuts.skins.young, SPECIES.coconutPalm.foliage.nuts.skins.young); dial('curtain', 0); assert.equal(S.foliage.blades.hang.at(-1)[1], 0); dial('foot', 0); assert.equal(S.params.trunk.foot[0][1], 1); assert.ok(SPECIES.coconutPalm.params.trunk.foot[0][1] > 1.5);
});
const structuredCloneOf = (s) => ({ ...s, foliage: { ...s.foliage }, params: { ...s.params } });

test('small fruit in the round: as many on a bunch as in life, every one of them at every level, no two stages in one bunch', () => {
  for (const [key, least, most] of [['canaryIslandDatePalm', 450, 1400], ['royalPalm', 900, 2000], ['queenPalm', 600, 1100]]) {
    const { ind, crown, trunk } = planned(key, 3), { brooms } = crown, c = { ...BROOMS, ...ind.foliage.brooms }; assert.equal(brooms.length, c.bunches); for (const b of brooms) { const n = b.strands.reduce((t, s) => t + s.fruits.length, 0); assert.ok(n >= least && n <= most, `${key}: ${n} on a bunch`); assert.ok(b.line[0].distanceTo(trunk.top.pos) < 2.4 && b.radii[0] > b.radii.at(-1)); }
    const bodies = (rung) => { const acc = barkAcc(); emitBrooms([{ ...brooms[1], core: null }], { ...c, stages: null, spathe: null, skins: { ...c.skins, fruit: [[9, 9, 9, 9]] } }, rung, acc); let n = 0; for (let i = 0; i < acc.uv.length; i += 2) if (acc.uv[i] === 9) n++; return n; }, own = brooms[1].strands.reduce((t, s) => t + s.fruits.length, 0); assert.equal(brooms.every((b) => !!b.core === (!!c.core && (c.stages?.[b.old % c.stages.length].fruits ?? 1) > 0)), true, 'a core where there is fruit');
    assert.ok(bodies(2) > 0.4 * own * 6, 'the far level: every second strand'); for (const rung of [0, 1]) assert.equal(bodies(rung), own * ((c.faces[rung] === 8 ? 5 : 4) + 2), `${key} level ${rung}`);
  }
});

test('the cut feet of old leaves stand round the trunk\'s end: a pineapple half as thick again as the trunk, a vase under the queen\'s crown', () => {
  const of = (key) => { const { crown, trunk } = planned(key, 3); return crown.stubs.map((s) => { const v = s.at.clone().addScaledVector(s.dir, s.long).sub(trunk.top.pos), y = v.dot(trunk.top.dir); return { y, out: v.addScaledVector(trunk.top.dir, -y).length() / trunk.top.radius, up: s.dir.y, long: s.long }; }); };
  const pine = of('canaryIslandDatePalm'), vase = of('queenPalm'), widest = Math.max(...pine.map((s) => s.out)); assert.ok(pine.length > 80 && widest > 1.45 && widest < 2.4, `${widest}`); assert.ok(Math.min(...pine.map((s) => s.y)) < -0.8 && pine.every((s) => s.up < 0.75)); assert.ok(vase.length > 12 && vase.every((s) => s.up > 0.7 && s.long > 0.35));
});

test('a leaf turns about its own length no farther than it may, and the date palm knows none of all this', () => {
  const { ind, crown } = planned('coconutPalm', 2); assert.ok(crown.fronds.filter((f) => !f.dead).every((f) => Math.abs(f.twist) <= ind.foliage.twist * Math.PI / 180 + 1e-9));
  const f = SPECIES.datePalm.foliage; assert.ok(!f.blades && !f.nuts && !f.brooms && !f.stubs && !f.heart && !SPECIES.datePalm.params.trunk); const d = layoutCrown({ pos: new Vector3(0, 9, 0), dir: new Vector3(0, 1, 0), radius: 0.24 }, { pos: new Vector3(), radius: 0.3 }, f, new Rng('x')); assert.deepEqual(Object.keys(d).sort(), ['axis', 'boots', 'bunches', 'domeOrigin', 'fronds', 'peduncles']); assert.ok(d.fronds.every((q) => !('twist' in q)));
});
