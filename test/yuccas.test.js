// Soaptree and Mojave yucca: heads, skirts and threads leaf by leaf, and flower stalks that each plant grows for itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { generate } from '../src/api/seedthree.js';
import { planStalk, growStalk } from '../src/core/flower-stalk.js';
import { planStalks } from '../src/core/yucca-blooms.js';
import { generateDichotomous } from '../src/core/dichotomous.js';
import { planYuccaLeaves, AT, STRIDE } from '../src/core/yucca-leaves.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';

const root = fileURLToPath(new URL('../', import.meta.url)), YUCCAS = ['soaptreeYucca', 'mojaveYucca'];
const stalk = (key, more, seed = 'a') => planStalk({ ...SPECIES[key].bloomStalks.stalk, ...more }, new Rng(seed));
const stalksOf = (key, more, seed = 5) => { const s = SPECIES[key], { stems, terminalStems } = generateDichotomous(s.params, new Rng(`${s.name}:${seed}`)); return { heads: terminalStems.length, plan: planStalks(terminalStems, stems, { ...s.foliage, ...more }, new Rng(`${s.name}:${seed}:blooms`), s.bloomStalks) }; };

test('every picture a yucca needs is there, cut from CC0 photographs', () => {
  for (const key of YUCCAS) {
    const s = SPECIES[key]; for (const f of [`leaves/${s.leaf}`, `bark/${s.thatchBark}`, `bark/${s.headBark}`, ...['albedo', 'normal', 'orm'].map((m) => `leaves/${s.bloomStalks.map}_${m}.png`)]) assert.ok(existsSync(`${root}assets/${f}`), f);
    for (const r of [s.leaf.replace('_albedo.png', ''), s.bloomStalks.map]) { const { photos, columns } = JSON.parse(readFileSync(`${root}scripts/texture/recipes/${r}.json`, 'utf8')); for (const p of Object.values(photos)) assert.equal(p.license, 'CC0', `${r}: ${p.file}`); if (r === s.bloomStalks.map) assert.equal(columns.length, s.bloomStalks.columns, r); }
  }
});

test('the season runs up a spire: buds, then open flowers from below, then pods', () => {
  for (const key of YUCCAS) {
    const at = (stage) => stalk(key, { stage, fruitSet: 0.5 }), young = at(0.02).count, open = at(0.45), late = at(1).count;
    assert.ok(young.bud > 50 && !young.bell && !young.pod, `${key} ${JSON.stringify(young)}`); assert.ok(open.count.bell > 60, `${key} ${JSON.stringify(open.count)}`); assert.ok(late.pod > 20 && !late.bell && !late.bud, `${key} ${JSON.stringify(late)}`);
    const half = at(0.36).units, mean = (part) => { const u = half.filter((x) => x.part === part); return u.reduce((a, x) => a + x.s, 0) / u.length; }; assert.ok(mean('bud') > mean('bell') + 0.2, `${key}: buds stand above the open flowers`);
  }
});

test('no flower sits in the axis or in its neighbour', () => {
  for (const key of YUCCAS) {
    const { units, axis, thick, H } = stalk(key, { stage: 0.45 }), mid = units.map((u) => u.at.clone().addScaledVector(u.dir, u.long * 0.55)); let close = 0, within = 0;
    for (let a = 0; a < units.length; a++) { const c = axis(Math.min(1, Math.max(0, mid[a].y / H))); if (Math.hypot(mid[a].x - c.x, mid[a].z - c.z) < thick(mid[a].y / H) + units[a].wide * 0.45) within++; for (let b = a + 1; b < units.length; b++) if (mid[a].distanceTo(mid[b]) < (units[a].wide + units[b].wide) * 0.6) close++; }
    assert.ok(within / units.length < 0.02 && close / units.length < 0.12, `${key}: ${within} in the axis, ${close} pairs too close, of ${units.length}`);
  }
});

test('a stalk is a closed set of shapes in three rungs, each lighter than the one before, all faces outward', () => {
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), m = new Vector3();
  for (const key of YUCCAS) for (const more of [{ stage: 0.45 }, { stage: 1 }, { old: true, husks: 0.5 }]) {
    const { lods, height } = growStalk({ ...SPECIES[key].bloomStalks.stalk, ...more }, 7, SPECIES[key].bloomStalks), T = lods.map((g) => g.index.count / 3); assert.ok(T[0] > T[1] && T[1] > T[2] && T[0] < 9500, `${key} ${T}`); assert.ok(height > 0.4 && height < 2.6);
    for (const g of lods) { const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index.array; let wrong = 0; for (let i = 0; i < I.length; i += 3) { a.fromBufferAttribute(P, I[i]); b.fromBufferAttribute(P, I[i + 1]).sub(a); c.fromBufferAttribute(P, I[i + 2]).sub(a); n.crossVectors(b, c); m.set(0, 0, 0); for (let e = 0; e < 3; e++) m.add(a.fromBufferAttribute(N, I[i + e])); if (n.dot(m) < 0) wrong++; } assert.equal(wrong, 0, key); for (let i = 0; i < U.count; i++) assert.ok(U.getX(i) >= 0 && U.getX(i) <= 1 && U.getY(i) >= 0 && U.getY(i) <= 1); }
  }
});

test('the dials do what they say, and leave the rest of the plant alone', () => {
  for (const key of YUCCAS) {
    const f = SPECIES[key].foliage, spires = (p) => [...p.values()].filter((b) => b.name === 'stalk'), old = (p) => [...p.values()].filter((b) => b.name !== 'stalk');
    const all = stalksOf(key, { bloomShare: 1, oldStalks: 0 }); assert.ok(spires(all.plan).length >= all.heads * 0.6, `${key}: ${spires(all.plan).length} of ${all.heads} heads`); assert.equal(stalksOf(key, { bloomShare: 0, oldStalks: 0 }).plan.size, 0);
    const many = stalksOf(key, { bloomShare: 1, oldStalks: 4 }); assert.ok(old(many.plan).length > all.heads * 2); assert.deepEqual(spires(many.plan).map((b) => b.matrix.elements), spires(all.plan).map((b) => b.matrix.elements), 'old stalks leave the spires where they are');
    const tall = (h) => spires(stalksOf(key, { bloomShare: 1, oldStalks: 0, stalkHeight: h }).plan)[0].piece.height; assert.ok(tall(f.stalkHeight * 1.5) > tall(f.stalkHeight) * 1.4);
    const count = (more) => { const c = spires(stalksOf(key, { bloomShare: 1, oldStalks: 0, ...more }).plan)[0].piece.count; return c.bud + c.bell + c.pod; }; assert.ok(count({ bloomCount: 1.8 }) > count({ bloomCount: 0.6 }) * 1.8); assert.ok(count({ bloomStage: 1, fruitSet: 0.8 }) > count({ bloomStage: 1, fruitSet: 0.2 }) * 2);
    const two = spires(all.plan).slice(0, 2).map((b) => b.piece); assert.notEqual(two[0].lods[0].attributes.position.count, two[1].lods[0].attributes.position.count, 'no two spires alike');
  }
});

test('its skirt reaches the ground, and the threads leave their leaves at the margin', () => {
  for (const key of YUCCAS) {
    const s = SPECIES[key], { stems, terminalStems } = generateDichotomous(s.params, new Rng(`${s.name}:3`)), p = planYuccaLeaves(terminalStems, stems, s.foliage, new Rng('leaves')); let low = Infinity;
    for (let i = p.live; i < p.fallen; i++) low = Math.min(low, p.data[i * STRIDE + 1]); assert.ok(low < 0.35, `${key}: its lowest dead leaf hangs at ${low.toFixed(2)} m`);
    assert.ok(p.count - p.fallen > p.live * 0.5, `${key}: ${p.count - p.fallen} threads on ${p.live} leaves`); for (let i = p.fallen; i < p.count; i++) assert.ok(p.data[i * STRIDE + AT.width] < 0.004);
  }
});

test('two seeds are two plants', () => {
  for (const key of [...YUCCAS, 'organPipeCactus', 'ocotillo', 'centuryPlant']) { const high = [1, 2, 3, 4, 5, 6].map((seed) => generate({ species: key, seed }).stats.summary.heightMeters); assert.ok(Math.max(...high) / Math.min(...high) > 1.15, `${key}: ${high}`); }
});
