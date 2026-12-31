import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildBranchGeometry,
  estimateBranchTriangles,
} from '../src/core/branch-mesh.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { floweringDogwood } from '../src/species/flowering-dogwood.js';
import { whiteOak } from '../src/species/white-oak.js';

test('branch LOD estimator exactly matches emitted index triangles', () => {
  const { stems } = generateSkeleton(
    floweringDogwood.params,
    new Rng(`${floweringDogwood.name}:estimator`),
  );
  const variants = [
    {},
    { radialScale: 0.72 },
    { radialScale: 0.31, ringStride: 2 },
    { radialScale: 0.1, ringStride: 3 },
    { radialScale: 0.4, ringStride: 2, terminalSides: 3, terminalRingStride: 4 },
    { joints: { least: 0.03, rings: 4 } },
    { radialScale: 0.5, ringStride: 2, joints: { least: 0.045, rings: 2 } },
    { radialScale: 0.3, ringStride: 2, joints: { least: 0.03, rings: 0 } },
    { bows: true },
    { bows: true, radialScale: 0.5, ringStride: 2, joints: { least: 0.03, rings: 4 }, foot: 1 },
    { bows: true, joints: { least: 0.03, rings: 4 }, foot: 0 },
  ];

  for (const opts of variants) {
    const geometry = buildBranchGeometry(stems, opts);
    assert.equal(
      geometry.index.count / 3,
      estimateBranchTriangles(stems, opts),
      JSON.stringify(opts),
    );
    geometry.dispose();
  }
});

test('dogwood card rung stands its leafy shoots as crossed pairs', () => {
  assert.equal(floweringDogwood.crossedLod2Cards, true);
});

test('thick wood goes round its corners: nowhere does the outline of a trunk turn by more than a few degrees at one ring', () => {
  const { stems } = generateSkeleton(whiteOak.params, new Rng(`${whiteOak.name}:3`)), trunk = [{ ...stems[0], foot: null }], turns = (opts) => {
    const g = buildBranchGeometry(trunk, opts), P = g.attributes.position, C = g.attributes.aStemCenter, way = []; for (let i = 0; i < P.count; i++) { const c = [C.getX(i), C.getY(i), C.getZ(i)]; if (!way.length || Math.hypot(...c.map((v, k) => v - way.at(-1)[k])) > 1e-4) way.push(c); }
    const step = way.slice(1).map((c, i) => c.map((v, k) => v - way[i][k])), len = (v) => Math.hypot(...v); return Math.max(...step.slice(1).map((v, i) => Math.acos(Math.min(1, v.reduce((s, x, k) => s + x * step[i][k], 0) / len(v) / len(step[i]))) * 180 / Math.PI));
  };
  const before = turns({}), after = turns({ bows: true }); assert.ok(before > 6, `before ${before.toFixed(1)} degrees`); assert.ok(after < before * 0.6, `after ${after.toFixed(1)} of ${before.toFixed(1)} degrees`);
});
