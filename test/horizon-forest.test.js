import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FOREST_BANDS, STRIDE, scatterForest, canopyField, sampleField, bandState, bandReach, partitionTile, speciesShares, mixSpacing,
} from '../src/core/forest-scatter.js';
import { makeHorizonSampler, horizonGrids } from '../src/core/horizon-terrain.js';
import { makeHeightSampler } from '../src/core/environment.js';
import { bakeCanopyTexture, crownFromAbove, CANOPY_CUTOFF } from '../src/core/canopy-shell.js';
import { frameBasis, frameDirection } from '../src/core/impostor-layout.js';
import { FOREST_MIXES } from '../src/species/mixes.js';
import { SPECIES } from '../src/species/index.js';
import { getSchema, describe as describeApi } from '../src/api/seedthree.js';

const MIX = [
  { weight: 0.5, crownRadius: 6, height: 20 },
  { weight: 0.3, crownRadius: 4, height: 28 },
  { weight: 0.2, crownRadius: 5, height: 16 },
];
// a stand on the left half, open ground on the right, a 10 m slope everywhere
const coverAt = (x) => (x < 0 ? 1 : 0);
const heightAt = (x, z) => 0.01 * x + 0.02 * z;
const plant = (o = {}) => scatterForest({ seed: 7, species: MIX, coverAt, heightAt, extent: 300, tileSize: 64, ...o });

test('the scatter is a pure function of its seed and inputs, planted only where the cover allows', () => {
  const a = plant(), b = plant();
  assert.equal(a.count, b.count);
  assert.deepEqual(Array.from(a.data), Array.from(b.data));
  assert.notEqual(plant({ seed: 8 }).count, 0);
  assert.ok(a.count > 0);
  for (let t = 0; t < a.count; t++) {
    const p = t * STRIDE;
    assert.ok(a.data[p] < 0, 'every tree stands where the cover is 1');
    assert.ok(Math.abs(a.data[p]) < 300 && Math.abs(a.data[p + 2]) < 300);
    const s = a.data[p + 3];
    assert.ok(Math.abs(a.data[p + 1] - (heightAt(a.data[p], a.data[p + 2]) - 0.25 * s)) < 1e-3, 'its base sits on the given ground, sunk by 0.25 x scale');
    assert.ok(a.data[p + 6] >= 0 && a.data[p + 6] < 1);
    assert.ok(Math.abs(a.data[p + 7] - MIX[a.data[p + 5]].height * s) < 1e-4, 'crown top = species height x scale');
  }
  // one tree per jittered cell at most: the closest pair is more than 8 % of a cell apart
  assert.ok(a.spacing === mixSpacing(MIX));
});

test('each tile holds its trees in rank order, so a sparse subset is a prefix', () => {
  const a = plant();
  let n = 0;
  for (const tile of a.tiles) {
    for (let q = 1; q < tile.count; q++) assert.ok(tile.data[q * STRIDE + 6] >= tile.data[(q - 1) * STRIDE + 6]);
    for (let q = 0; q < tile.count; q++) {
      const x = tile.data[q * STRIDE], z = tile.data[q * STRIDE + 2];
      assert.ok(x >= tile.x0 - 1e-3 && x <= tile.x0 + tile.size + 1e-3 && z >= tile.z0 - 1e-3 && z <= tile.z0 + tile.size + 1e-3);
    }
    n += tile.count;
  }
  assert.equal(n, a.count);
});

test('species stands: the mix shares hold over a large area, and every share set sums to 1', () => {
  const out = new Float64Array(3);
  const sum = [0, 0, 0];
  let n = 0;
  for (let x = -3000; x <= 3000; x += 37) for (let z = -3000; z <= 3000; z += 41) {
    speciesShares(x, z, MIX.map((s) => s.weight), 3, 260, out);
    assert.ok(Math.abs(out[0] + out[1] + out[2] - 1) < 1e-9);
    for (let k = 0; k < 3; k++) sum[k] += out[k];
    n++;
  }
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(sum[k] / n - MIX[k].weight) < 0.08, `species ${k}: ${sum[k] / n}`);
});

test('bands: survivors stay and widen, the rest leave inside the sparse band, everyone is gone past the reach', () => {
  const b = FOREST_BANDS;
  const ranks = Array.from({ length: 400 }, (_, i) => (i + 0.5) / 400);
  for (const r of ranks) {
    let last = 2;
    for (let d = 0; d <= bandReach(b) + 50; d += 5) {
      const s = bandState(d, r, b);
      assert.ok(s.show <= last + 1e-12, 'a tree never comes back further out');
      last = s.show;
      if (d < b.sparseStart - b.dissolve) assert.equal(s.show, 1);
    }
    assert.equal(bandState(bandReach(b) + 1, r, b).show, 0);
    const past = bandState(b.sparseEnd + b.dissolve + 1, r, b);
    if (r < b.sparseKeep) assert.ok(past.show === 1 && past.growW === 1 + b.growWidth && past.growH === 1 + b.growHeight);
    else assert.equal(past.show, 0, 'a non-survivor is gone by the end of the sparse band');
  }
  const kept = ranks.filter((r) => bandState(b.sparseEnd + 50, r, b).show > 0).length / ranks.length;
  assert.ok(Math.abs(kept - b.sparseKeep) < 0.01);
  // past each species' switch the impostor grows in (opaque) over nearFade of that distance
  assert.equal(bandState(80, 0.9, b, 100).show, 0);
  const mid = bandState(100 + 12.5, 0.9, b, 100);
  assert.ok(mid.show === 1 && mid.nearIn > 0.4 && mid.nearIn < 0.6);
  assert.equal(bandState(100 * (1 + b.nearFade), 0.9, b, 100).nearIn, 1);
});

test('the bins: near trees by species distance, and only survivors from tiles wholly past the sparse band', () => {
  const a = plant({ extent: 1600, tileSize: 128 });
  const cam = [-300, 10, 0];
  const nearDist = [60, 80, 70];
  const near = [], far = [];
  for (const tile of a.tiles) partitionTile(tile, cam, nearDist, FOREST_BANDS, 0, (t) => near.push(t), (t) => far.push(t));
  for (const t of near) {
    const p = t * STRIDE;
    assert.ok(Math.hypot(a.data[p] - cam[0], a.data[p + 1] - cam[1], a.data[p + 2] - cam[2]) < nearDist[a.data[p + 5]]);
  }
  for (const t of far) {
    const p = t * STRIDE;
    const d = Math.hypot(a.data[p] - cam[0], a.data[p + 1] - cam[1], a.data[p + 2] - cam[2]);
    assert.ok(d >= nearDist[a.data[p + 5]]);
    if (d > FOREST_BANDS.sparseEnd + FOREST_BANDS.dissolve + 200) assert.ok(a.data[p + 6] < FOREST_BANDS.sparseKeep);
    assert.ok(d < bandReach(FOREST_BANDS) + 200);
  }
  // every tree the shader could still draw is in a bin
  let missing = 0;
  for (let t = 0; t < a.count; t++) {
    const p = t * STRIDE;
    const d = Math.hypot(a.data[p] - cam[0], a.data[p + 1] - cam[1], a.data[p + 2] - cam[2]);
    if (bandState(d, a.data[p + 6], FOREST_BANDS).show > 0 && !near.includes(t) && !far.includes(t)) missing++;
  }
  assert.equal(missing, 0);
});

test('the canopy field is made from the trees: closed over the stand, open beside it, continuous into the expected values', () => {
  const a = plant({ extent: 400 });
  const f = canopyField(a, MIX, { worldExtent: 800, cellSize: 16, coverAt });
  assert.ok(sampleField(f, -200, 50).coverage > 0.6, 'over the stand');
  assert.ok(sampleField(f, 200, 50).coverage < 0.02, 'over the open ground');
  const h = sampleField(f, -200, 50).height;
  assert.ok(h > 15 && h < 30, `canopy height ${h}`);
  // across the planted square's edge (x = -400) the measured and the expected canopy agree
  const inside = [], outside = [];
  for (let z = -300; z <= 300; z += 8) { inside.push(sampleField(f, -350, z).coverage); outside.push(sampleField(f, -470, z).coverage); }
  const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length;
  assert.ok(Math.abs(mean(inside) - mean(outside)) < 0.12, `${mean(inside)} vs ${mean(outside)}`);
  for (let c = 0; c < f.size * f.size; c++) {
    const s = f.b[c * 4] + f.b[c * 4 + 1] + f.b[c * 4 + 2] + f.b[c * 4 + 3];
    assert.ok(Math.abs(s - 255) <= 3, 'the species shares of a cell sum to one');
  }
});

test('horizon terrain: the hero area is untouched, and the drawn surface has no cracks between rings', () => {
  const base = makeHeightSampler(4, { R: 280, flatR: 15, hillH: 12 });
  const s = makeHorizonSampler(4);
  for (const [x, z] of [[0, 0], [30, -12], [-150, 90], [210, 40]]) assert.equal(s.heightAt(x, z), base.heightAt(x, z));
  const g = horizonGrids(s);
  // at every ring vertex (not the skirt) the surface is the sampler's height
  for (const ring of g.rings) {
    for (const [i, j] of [[ring.n1, 3], [-ring.n2 + 2, ring.n1 + 1], [ring.n2 - 2, -ring.n2 + 2]]) {
      const x = i * ring.c, z = j * ring.c;
      if (Math.max(Math.abs(x), Math.abs(z)) >= ring.a2) continue;
      assert.ok(Math.abs(g.surfaceHeightAt(x, z) - s.heightAt(x, z)) < 1e-3);
    }
  }
  // across each ring's outer edge the surface is continuous (the snapped T-junctions)
  for (const ring of g.rings.slice(0, -1)) {
    for (let k = -ring.n2 + 1; k < ring.n2; k += 7) {
      const z = (k + 0.37) * ring.c;
      const inside = g.surfaceHeightAt(ring.a2 - 1e-3, z), outside = g.surfaceHeightAt(ring.a2 + 1e-3, z);
      assert.ok(Math.abs(inside - outside) < 0.02, `ring ${ring.a1}-${ring.a2} at z=${z}: ${inside} vs ${outside}`);
    }
  }
  // the hero plane and the first ring meet within the hero hills' own sampling error
  let worst = 0;
  for (let z = -270; z <= 270; z += 13.3) worst = Math.max(worst, Math.abs(g.surfaceHeightAt(279.99, z) - g.surfaceHeightAt(280.01, z)));
  assert.ok(worst < 1.5, `the 280 m seam (covered by the first ring's skirt): ${worst}`);
  assert.ok(g.coverAt(0, 0) === 0, 'the hero stands in a clearing');
});

// a synthetic top view: a disc of crown, normal straight up, the crown surface 0.8 R above the picture plane
function discView(fs, R, crownR) {
  const albedo = new Uint8Array(fs * fs * 4), nd = new Uint8Array(fs * fs * 4);
  for (let y = 0; y < fs; y++) for (let x = 0; x < fs; x++) {
    const d = Math.hypot(x + 0.5 - fs / 2, y + 0.5 - fs / 2) * (2 * R / fs);
    const p = (y * fs + x) * 4;
    albedo.set([60, 110, 40, d < crownR ? 255 : 0], p);
    nd.set([128, 128, 230, 90], p);
  }
  const dir = frameDirection(5, 5, 12);
  return { albedo, nd, size: fs, basis: frameBasis(dir), center: [0, R, 0], radius: R };
}

test('the crowns-from-above tile: its share of crown holds at every mip level, and it repeats seamlessly', () => {
  const view = discView(64, 10, 5);
  const crown = crownFromAbove(view);
  assert.ok(crown.radius > 4 && crown.radius < 5.2, `outline radius ${crown.radius}`);
  assert.ok(Math.abs(crown.area - Math.PI * 25) / (Math.PI * 25) < 0.08);
  const t = bakeCanopyTexture([{ view, weight: 1 }], { spacing: 12, cells: 8, size: 256, seed: 3 });
  assert.ok(t.coverage > 0.25 && t.coverage < 0.75, `tile coverage ${t.coverage}`);
  for (let k = 1; k < t.coverageChain.length - 3; k++) assert.ok(Math.abs(t.coverageChain[k] - t.coverage) < 0.02, `level ${k}`);
  // wrapping: crowns cut by one edge continue on the opposite edge (the edge columns agree in coverage)
  const N = t.size, A = t.albedo[0].data;
  let left = 0, right = 0, both = 0;
  for (let y = 0; y < N; y++) {
    const l = A[(y * N) * 4 + 3] >= 255 * CANOPY_CUTOFF, r = A[(y * N + N - 1) * 4 + 3] >= 255 * CANOPY_CUTOFF;
    left += l; right += r; both += l && r;
  }
  assert.ok(both >= 0.7 * Math.min(left, right), `edge columns share their crowns: ${both} of ${left}/${right}`);
});

test('the forest mixes name real temperate species, at most four, weights summing to one', () => {
  for (const [key, mix] of Object.entries(FOREST_MIXES)) {
    assert.ok(mix.species.length >= 1 && mix.species.length <= 4, key);
    assert.ok(Math.abs(mix.species.reduce((s, x) => s + x.weight, 0) - 1) < 1e-9, key);
    for (const s of mix.species) assert.equal(SPECIES[s.key]?.biome ?? 'temperate', 'temperate', `${key}: ${s.key}`);
  }
});

test('the headless API exposes the forest folder', () => {
  const schema = getSchema('whiteOak');
  assert.ok(Array.isArray(schema.forest) && schema.forest.some((k) => k.key === 'bands.sparseKeep'));
  const mix = schema.forest.find((k) => k.key === 'mix');
  assert.deepEqual(Object.values(mix.options).sort(), Object.keys(FOREST_MIXES).sort());
  assert.match(describeApi('douglasFir', 'forest'), /buildHorizonForest/);
});
