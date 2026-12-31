// Big sagebrush, creosote bush and blackbrush: whole twigs with leaves at life size (small_leaves.py, compose_twigs.py), and their seasons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { SPECIES } from '../src/species/index.js';
import { generate } from '../src/api/seedthree.js';

const file = (path) => new URL(`../${path}`, import.meta.url), recipe = (name) => JSON.parse(readFileSync(file(`scripts/texture/recipes/${name}.json`), 'utf8')), KEYS = ['sagebrush', 'creosote', 'blackbrush'];
const LEAF = { sagebrush: [0.012, 0.035], creosote: [0.006, 0.016], blackbrush: [0.005, 0.014] }; // metres, from floras
const cards = (key, controls = {}, level = 0, seed = 3) => { const out = []; generate({ species: key, seed, controls }).group.levels[level].object.traverse((o) => { if (!o.isInstancedMesh) return; const uv = o.geometry.attributes.uv.array, M = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) out.push({ name: o.name, u: (uv[0] + uv[2]) / 2, v: uv[1], at: [12, 13, 14].map((k) => M[i * 16 + k].toFixed(4)).join(), long: Math.hypot(M[i * 16 + 4], M[i * 16 + 5], M[i * 16 + 6]) }); }); return out; };
const worn = (list, picture) => list.filter((c) => Math.abs(c.u - (picture.uv[0] + picture.uv[2]) / 2) < 1e-4 && Math.abs(c.v - picture.uv[1]) < 1e-4);

test('leaves, flowers and barks come from CC0 photographs and scans, and all their maps are there', () => {
  for (const key of KEYS) {
    for (const name of [`${key}_leaves`, ...(key === 'sagebrush' ? [] : [`${key}_flowers_leaves`])]) for (const p of Object.values(recipe(name).photos)) assert.ok(p.license === 'CC0' && p.page.startsWith('https://'), `${name}: ${p.file}`);
    const bark = recipe(`${key}_branch`); assert.equal(bark.scan.license, 'CC0'); assert.equal(bark.cut.metres, SPECIES[key].tileWorldSize, `${key}: the bark at the size it was made for`);
    for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(file(`assets/bark/${key}_branch_${map}.png`)), key);
    for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(file(`assets/leaves/${SPECIES[key].leaf.replace('albedo', map)}`)), key);
  }
});

test('every twig stands on its card in its own shape and length, with leaves at life size', () => {
  for (const key of KEYS) {
    const { foliage: f, leaf } = SPECIES[key], png = readFileSync(file(`assets/leaves/${leaf}`)), side = png.readUInt32BE(16), { pieces } = recipe(leaf.replace('_albedo.png', ''));
    const all = [...f.pictures.map((p) => ({ ...p, long: p.size * f.clusterSize })), ...(f.accents ?? []).filter((a) => a.slim && a.widthRatio > 0.16).map((a) => ({ ...a, long: a.size }))]; let twigs = 0;
    for (const { uv: [u0, v0, u1, v1], widthRatio, long } of all) {
      assert.ok(Math.abs((u1 - u0) / (v1 - v0) / widthRatio - 1) < 0.02, `${key}: width / length ${widthRatio}`);
      const x = ((u0 + u1) / 2) * side, y = (1 - v0) * side - 12, piece = pieces.find(({ slot: [a, b, w, h] }) => x > a && x < a + w && y > b && y < b + h); assert.ok(piece, `${key}: ${u0}`);
      if (piece.grows === 'plume') continue; twigs++;
      assert.ok(long > piece.twig * 0.8 && long < piece.twig * 1.45, `${key}: ${long.toFixed(3)} m for a twig of ${piece.twig}`);
      if (!piece.leafless) assert.ok(piece.leaf >= LEAF[key][0] && piece.leaf <= LEAF[key][1], `${key}: leaves of ${piece.leaf} m`);
    }
    assert.ok(twigs >= 5, `${key}: ${twigs} twigs`); assert.equal(f.tint, 0xffffff);
  }
});

test('the plumes of a sagebrush: none, in bud, in flower or dry, as many and as tall as asked, in the same places, and none lost farther off', () => {
  const plumes = (c, level = 0) => { const s = structuredClone({ foliage: { ...SPECIES.sagebrush.foliage, accents: null } }); s.foliage = { ...SPECIES.sagebrush.foliage }; for (const d of SPECIES.sagebrush.controls) if (d.key in c) d.set(s, c[d.key]); const tall = s.foliage.accents.filter((a) => a.widthRatio < 0.16); const list = cards('sagebrush', c, level); return tall.flatMap((a) => worn(list, a)); };
  assert.equal(plumes({ plumeSeason: 0 }).length, 0); const dry = plumes({ plumeSeason: 3, plumeShare: 0.5 }), flower = plumes({ plumeSeason: 2, plumeShare: 0.5 }), bud = plumes({ plumeSeason: 1, plumeShare: 0.5 });
  assert.ok(dry.length > 15, `${dry.length} plumes`); assert.deepEqual(flower.map((c) => c.at), dry.map((c) => c.at)); assert.deepEqual(bud.map((c) => c.at), dry.map((c) => c.at)); assert.ok(flower.every((c, i) => c.u !== dry[i].u && c.u !== bud[i].u));
  assert.ok(plumes({ plumeSeason: 3, plumeShare: 1 }).length > dry.length * 1.6); const mean = (l) => l.reduce((n, c) => n + c.long, 0) / l.length; assert.ok(mean(plumes({ plumeSeason: 3, plumeShare: 0.5, plumeHeight: 35 })) > mean(plumes({ plumeSeason: 3, plumeShare: 0.5, plumeHeight: 10 })) * 1.8);
  for (const level of [1, 2]) assert.equal(plumes({ plumeSeason: 3, plumeShare: 0.5 }, level).length, dry.length, `level ${level}`);
});

test('a creosote bush flowers, then wears seed balls; a blackbrush flowers, keeps its calyces, and drops its leaves in a drought: the twigs stay where they are', () => {
  const share = (key, c, wanted) => { const s = { foliage: { ...SPECIES[key].foliage } }; for (const d of SPECIES[key].controls) if (d.key in c) d.set(s, c[d.key]); const list = cards(key, c).filter((q) => /^foliage/.test(q.name)); return s.foliage.pictures.filter(wanted).reduce((n, p) => n + worn(list, p).length, 0) / list.length; };
  const [, , , fa, , ba] = SPECIES.creosote.foliage.pictures, bloom = (p) => p.uv[0] < 0.4 && p.uv[1] < 0.3, balls = (p) => p.uv[0] > 0.5 && p.uv[1] < 0.3; assert.ok(bloom(fa) && balls(ba));
  assert.ok(share('creosote', { season: 0 }, (p) => bloom(p) || balls(p)) < 0.01); assert.ok(share('creosote', { season: 1, bloom: 0.8 }, bloom) > 0.6 && share('creosote', { season: 1, bloom: 0.8 }, balls) < 0.01); assert.ok(share('creosote', { season: 2, bloom: 0.8 }, balls) > 0.6);
  const bare = (p) => p.uv[0] < 0.4 && p.uv[1] < 0.3; assert.ok(share('blackbrush', { leafy: 0 }, bare) > 0.9 && share('blackbrush', { leafy: 1 }, bare) < 0.1);
  assert.deepEqual(new Set(cards('blackbrush', { leafy: 0 }).map((c) => c.at)), new Set(cards('blackbrush', { leafy: 1 }).map((c) => c.at)));
});

test('the farther levels keep the twigs of the near one, and all are light', () => {
  for (const key of KEYS) for (const seed of [1, 4, 6]) {
    const leaves = [0, 1, 2].map((level) => cards(key, {}, level, seed).filter((c) => /^foliage/.test(c.name))), near = leaves[0].length; // (farther off a share of the same twigs, and those larger)
    assert.ok(near > 250, `${key} ${seed}: ${near} twigs`); const { keep } = SPECIES[key].foliage.farther; assert.ok(Math.abs(leaves[1].length / near - keep[0]) < 0.02, `${key} ${seed}: ${leaves[1].length} of ${near}`); assert.ok(Math.abs(leaves[2].length / near - 0.9 * keep[1]) < 0.03, `${key} ${seed}: ${leaves[2].length} of ${near}`);
    const [a, b, c] = generate({ species: key, seed }).stats.perLod.map((l) => l.triangles); assert.ok(a < 45000 && b < Math.min(a, 14000) && c < b, `${key} ${seed}: ${a}, ${b}, ${c}`);
  }
});
