import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three/webgpu';
import { generate } from '../src/api/seedthree.js';
import { horseChestnut } from '../src/species/horse-chestnut.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const grow = (seed, controls = {}) => generate({ species: 'horseChestnut', seed, controls }).group;
const heads = ({ object }) => { let g = null; object.traverse((o) => { if (o.geometry?.attributes.aBloom) g = o.geometry; }); if (!g) return { at: [], triangles: 0 }; const c = g.attributes.aStemCenter, at = new Map(); for (let i = 0; i < c.count; i++) at.set(`${c.getX(i).toFixed(3)} ${c.getY(i).toFixed(3)} ${c.getZ(i).toFixed(3)}`, new Vector3().fromBufferAttribute(c, i)); return { at: [...at.values()], triangles: g.index.count / 3 }; };

test('the candles wear colours measured on free photographs', () => {
  const recipe = JSON.parse(readFileSync(`${root}scripts/texture/recipes/horse_chestnut_flowers.json`, 'utf8')); for (const p of recipe.photos) assert.equal(p.license, 'CC0');
  for (const map of ['albedo', 'normal', 'orm']) assert.ok(existsSync(`${root}assets/leaves/horse_chestnut_flowers_${map}.png`), map);
});

test('candles in May only; the tree of the preset and of summer has none, and conkers hang in September only', () => {
  assert.equal(heads(grow(2).levels[0]).at.length, 0); assert.equal(heads(grow(2, { season: 1 }).levels[0]).at.length, 0);
  const season = horseChestnut.controls.find((c) => c.key === 'season'), as = (v) => { const s = structuredClone({ params: horseChestnut.params, foliage: horseChestnut.foliage, fruit: horseChestnut.fruit }); season.set(s, v); return s; };
  assert.deepEqual([0, 1, 2].map((v) => season.get(as(v))), [0, 1, 2]); assert.equal(season.get(horseChestnut), 2, 'the preset is the tree with its conkers'); assert.equal(as(0).fruit.chance, 0); assert.equal(as(1).fruit.chance, 0);
});

test('every candle stands at the tip of a leafy shoot on the outside of the crown, upright, the same on every level', () => {
  for (const seed of [2, 5]) {
    const tree = grow(seed, { season: 0 }), [near, middle, far] = tree.levels.map(heads); assert.ok(near.at.length > 350 && near.at.length < 1100, `${near.at.length} candles`);
    assert.equal(middle.at.length, near.at.length); assert.equal(far.at.length, near.at.length); assert.ok(middle.triangles < near.triangles * 0.4 && far.triangles < middle.triangles * 0.5, `${near.triangles}, ${middle.triangles}, ${far.triangles}`); assert.ok(near.triangles < 125000, `${near.triangles}`);
    // the tips of the near level's leaf cards: every candle's foot is at one of them
    const tips = []; tree.levels[0].object.traverse((o) => { if (!o.isInstancedMesh) return; const M = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) { const e = i * 16; tips.push(new Vector3(M[e + 12] + M[e + 4], M[e + 13] + M[e + 5], M[e + 14] + M[e + 6])); } });
    for (const p of near.at.filter((_, i) => i % 9 === 0)) assert.ok(tips.some((t) => t.distanceTo(p) < 0.02), 'a candle beside its shoot');
    const mid = tips.reduce((a, t) => a.addScaledVector(t, 1 / tips.length), new Vector3()), out = (list) => list.reduce((s, t) => s + t.distanceTo(mid), 0) / list.length; assert.ok(out(near.at) > 1.12 * out(tips), 'candles stand on the outside');
  }
});
