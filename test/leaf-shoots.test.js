// Plants whose cards carry whole leafy shoots (foliage.pictures from scripts/texture/compose_shoots.py) or tufts and sprays of needles
// (compose_needles.py): the pictures, and that their leaves stay at life size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { generate } from '../src/api/seedthree.js';
import { SPECIES } from '../src/species/index.js';

const file = (path) => new URL(`../${path}`, import.meta.url), recipeOf = (s) => `scripts/texture/recipes/${s.leaf.replace(/_(atlas|shoots|tufts|sprays)?_?albedo\.png$/, '')}_${/_(tufts|sprays)_/.test(s.leaf) ? 'needles' : 'shoots'}.json`;
const shooting = Object.entries(SPECIES).filter(([, s]) => s.foliage?.pictures && existsSync(file(recipeOf(s)))), size = (path) => { const b = readFileSync(file(path)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

const needled = ([, s]) => recipeOf(s).endsWith('_needles.json'), cardOf = ({ foliage: f }) => (f.clusterSize && f.mode !== 'leaves' ? { size: f.clusterSize, quads: f.clusterQuads } : f); // (a shrub's cards)

test('the broadleaf trees and the hornbeam bush carry shoots, the conifers needles', () => {
  assert.ok(shooting.length - shooting.filter(needled).length >= 20, `${shooting.length} species`);
  assert.deepEqual(shooting.filter(needled).map(([key]) => key).sort(), ['douglasFir', 'loblolly', 'pine']);
});

test('every shoot is where the preset says, in the shape it has, with all four maps', () => {
  for (const [key, s] of shooting) {
    const [w, h] = size(`assets/leaves/${s.leaf}`);
    for (const map of ['normal', 'roughness', 'translucency']) assert.ok(existsSync(file(`assets/leaves/${s.leaf.replace('albedo', map)}`)), `${key}: ${map}`);
    for (const { uv: [u0, v0, u1, v1], widthRatio } of s.foliage.pictures) {
      assert.ok(u0 >= 0 && v0 >= 0 && u1 <= 1 && v1 <= 1 && u0 < u1 && v0 < v1, key);
      assert.ok(Math.abs(((u1 - u0) * w) / ((v1 - v0) * h) / widthRatio - 1) < 0.02, `${key}: width / length ${widthRatio}`);
    }
  }
});

test('a shoot is as long as its recipe grows it: the leaves are at life size', () => {
  for (const [key, s] of shooting.filter((e) => !needled(e))) {
    const all = JSON.parse(readFileSync(file(recipeOf(s)), 'utf8')).pieces, plumes = all.every((p) => p.stuck), pieces = plumes || all.length === s.foliage.pictures.length ? all : all.filter((p) => p.leaves > 1); // (an ocotillo's single ones are flowers in the same atlas)
    if (plumes) assert.ok(s.foliage.pictures.length >= all.length, key); else assert.equal(pieces.length, s.foliage.pictures.length, key);
    pieces.forEach((p, i) => { // (a red cedar's plume is dressed in pictures of real sprays, not in leaves: the longest a piece of it reaches past its twig is one of those)
      const long = s.foliage.pictures[i].size * cardOf(s).size, past = plumes ? Math.max(...p.stuck.flatMap(({ at }) => at.map(([, , l]) => l))) : p.leaf * 1.8 + (p.stalk ?? 0) * 1.4; assert.ok(long > p.twig * 0.95 && long < p.twig + past, `${key}: ${long.toFixed(2)} m of a twig of ${p.twig} with ${plumes ? 'sprays' : 'leaves'} of ${plumes ? past : p.leaf}`);
    });
    assert.equal(cardOf(s).quads, s.foliage.fromTheFoot ? 2 : 1, key); assert.equal(s.foliage.tint, 0xffffff, key);
  }
});

test('needles have the length and thickness of real ones, and their picture the length of its twig and needles', () => {
  const real = { loblolly: [0.15, 0.23, 3], pine: [0.13, 0.25, 3], douglasFir: [0.02, 0.03, 1] }; // metres, needles to a bundle
  for (const [key, s] of shooting.filter(needled)) {
    const { needle, pieces } = JSON.parse(readFileSync(file(recipeOf(s)), 'utf8')), [least, most, together] = real[key];
    assert.ok(needle.length >= least && needle.length <= most && (needle.bundle ?? 1) === together, key);
    assert.ok(needle.width >= 0.001 && needle.width <= 0.002, `${key}: ${needle.width}`);
    pieces.forEach((p, i) => { const long = s.foliage.pictures[i].size * s.foliage.size; assert.ok(long > p.twig * 0.9 && long < p.twig + needle.length * 1.6 + (p.sides ? 0.2 : 0), `${key}: ${long.toFixed(2)} m of a twig of ${p.twig}`); });
    assert.ok(s.foliage.fine >= 1 && s.foliage.quads === 1, key);
  }
});

test('their near level stays in the budget, and the next keeps most of the leaves', () => {
  for (const [key] of shooting) {
    const { group } = generate({ species: key, seed: 2 }), count = (k) => { let tris = 0, cards = 0; group.levels[k].object.traverse((o) => { if (!o.isMesh) return; const t = o.geometry.index.count / 3; tris += t * (o.isInstancedMesh ? o.count : 1); if (o.isInstancedMesh) cards += o.count; }); return { tris, cards }; };
    const near = count(0), next = count(1);
    assert.ok(near.tris < 128000, `${key}: ${near.tris} triangles`); assert.ok(next.tris < near.tris * (near.tris < 10000 ? 0.7 : key === 'boxwood' ? 0.74 : 0.62), `${key}: ${next.tris} of ${near.tris}`); assert.ok(next.cards >= near.cards * 0.48, `${key}: ${next.cards} of ${near.cards} cards`);
  }
});
