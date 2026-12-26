// The ribbed cactus (core/cactus-body.js): one plan per plant, drawn by every rung.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { SPECIES } from '../src/species/index.js';
import { generateDichotomous } from '../src/core/dichotomous.js';
import { planCactus, buildCactusBody, buildAreoleRows, cactusSnowSeats, cactusLayers, CACTUS_RUNGS } from '../src/core/cactus-body.js';
import { Rng } from '../src/core/rng.js';

const sp = SPECIES.saguaro, PIECES = Object.fromEntries(['hole_a', 'hole_b', 'bud_a', 'bud_b', 'flower_a', 'flower_b', 'fruit_a', 'fruit_open'].map((n) => [n, {}]));
const grow = (seed, params = {}) => generateDichotomous({ ...sp.params, ...params, tipClearance: 0.45 }, new Rng(`${sp.name}:${seed}`)).stems;
const planOf = (seed, cfg = {}, params) => planCactus(grow(seed, params), { ...sp.cactusBody, ...cfg }, new Rng(`${sp.name}:${seed}:body`), PIECES);
const body = (plan, rung) => buildCactusBody(plan, rung, null).geometry, rows = (plan, rung) => buildAreoleRows(plan, rung, new Rng('rows'), null)?.geometry;
const point = (g, i, key = 'position') => new Vector3().fromBufferAttribute(g.attributes[key], i);

test('every rung is whole, and each costs clearly less than the one before', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const plan = planOf(seed); let before = Infinity;
    CACTUS_RUNGS.forEach((_, rung) => {
      let tris = 0;
      for (const g of [body(plan, rung), rows(plan, rung)]) {
        if (!g) continue;
        for (const [name, a] of Object.entries(g.attributes)) assert.ok(a.array.every(Number.isFinite), `seed ${seed} rung ${rung}: ${name}`);
        const last = g.attributes.position.count; assert.ok(g.index.array.every((i) => i < last)); tris += g.index.count / 3;
      }
      assert.ok(tris < before * 0.6, `seed ${seed} rung ${rung}: ${tris} triangles after ${before}`); before = tris;
    });
  }
});

test('the skin faces outwards everywhere', () => {
  const plan = planOf(3);
  for (const rung of [0, 1, 2, 3]) {
    const g = body(plan, rung), I = g.index.array; let wrong = 0;
    for (let i = 0; i < I.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => point(g, I[i + k])), face = b.sub(a).cross(c.sub(a)); if (face.length() < 1e-9) continue;
      const n = point(g, I[i], 'normal').add(point(g, I[i + 1], 'normal')).add(point(g, I[i + 2], 'normal'));
      if (face.dot(n) <= 0) wrong++;
    }
    assert.ok(wrong <= I.length / 3 * 0.002, `rung ${rung}: ${wrong} of ${I.length / 3} triangles`);
  }
});

test('the spines stand on the crests of the skin their own rung draws', () => {
  const plan = planOf(1);
  for (const rung of [0, 1, 2]) {
    const g = body(plan, rung), r = rows(plan, rung), cells = new Map(), key = (p) => [p.x, p.y, p.z].map((v) => Math.floor(v / 0.05)).join();
    for (let i = 0; i < g.attributes.position.count; i++) { const p = point(g, i), k = key(p); (cells.get(k) ?? cells.set(k, []).get(k)).push(p); }
    let far = 0, feet = 0;
    for (let i = 0; i < r.attributes.position.count; i++) {
      if (r.attributes.uv.getX(i) !== 0.5 || r.attributes.aRow.getX(i) === 0) continue;      // the feet of the ribbons in profile, without the tuft at the tip
      const p = point(r, i); let best = 1; feet++;
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const q of cells.get(key(p.clone().add(new Vector3(x, y, z).multiplyScalar(0.05)))) ?? []) best = Math.min(best, q.distanceTo(p));
      far = Math.max(far, best);
    }
    assert.ok(feet > 300 && far < 0.006, `rung ${rung}: ${feet} feet, the worst ${(far * 1000).toFixed(1)} mm off`);
  }
});

test('an arm leaves from inside the column, through a neck', () => {
  for (const seed of [1, 2, 3]) {
    const plan = planOf(seed), [trunk, ...arms] = plan.axes; assert.ok(arms.length);
    for (const arm of arms) {
      const foot = arm.centre(arm.from), near = Math.min(...trunk.table.map((row) => row.c.distanceTo(foot)));
      assert.ok(near + arm.radius(arm.from) * 0.6 < trunk.radius(foot.y) * 1.04, `seed ${seed}: the arm's foot shows, ${near.toFixed(2)} m from the axis`);
      assert.ok(arm.radius(arm.neck) < arm.radius(arm.neck + 0.5) * 0.72, 'no neck');
    }
  }
});

test('a hole is open: neither skin nor spines lie over it', () => {
  let holes = 0;
  for (const seed of [1, 2, 3, 4]) {
    const plan = planOf(seed, { holes: 3 }), trunk = plan.axes[0];
    for (const h of trunk.holes) {
      holes++; const out = trunk.away(h.s, h.a), at = trunk.centre(h.s).addScaledVector(out, h.r);
      for (const rung of [0, 1]) {
        for (const [g, wide] of [[body(plan, rung), 0.028], [rows(plan, rung), 0.03]]) {
          const I = g.index.array;
          for (let i = 0; i < I.length; i += 3) {
            const m = point(g, I[i]).add(point(g, I[i + 1])).add(point(g, I[i + 2])).divideScalar(3).sub(at), depth = m.dot(out); if (Math.abs(depth) > 0.12) continue;
            assert.ok(m.addScaledVector(out, -depth).length() > wide, `seed ${seed} rung ${rung}: something over the hole`);
          }
        }
      }
    }
  }
  assert.ok(holes >= 6, `only ${holes} holes found a place`);
});

test('what grows on it does not change the plant, and the same seed gives the same cactus', () => {
  const a = body(planOf(2), 0).attributes.position.array, b = body(planOf(2), 0).attributes.position.array, bare = planOf(2, { blooms: 'none' });
  assert.deepEqual(a, b); assert.ok([...planOf(2).pieces.values()].some((p) => p.name.startsWith('flower')));
  assert.equal([...bare.pieces.values()].filter((p) => !p.hole).length, 0); assert.deepEqual(body(bare, 0).attributes.position.array, a);
  const seats = cactusSnowSeats(planOf(2)); assert.ok(seats.length > 300 && seats.every(Number.isFinite));
});

test('two plain layers hold the whole body: skin, and cork over foot and necks', () => {
  for (const seed of [1, 3]) for (const rung of [0, 1, 2]) {
    const plan = planOf(seed), g = body(plan, rung), { skin, cork } = cactusLayers(g), tris = (x) => x.index.count / 3, whole = Math.min(g.index.count, g.drawRange.count) / 3;
    assert.ok(tris(skin) + tris(cork) >= whole && tris(cork) < whole * 0.45, `${tris(skin)} skin and ${tris(cork)} cork of ${whole}`);
    const lowest = Math.min(...Array.from({ length: cork.attributes.position.count }, (_, i) => cork.attributes.position.getY(i)));
    assert.ok(lowest < 0.05, 'the cork reaches into the ground');
    for (let i = 0; i < cork.attributes.color.count; i++) { const a = cork.attributes.color.getW(i); assert.ok(a > 0.44 && a <= 1); }
  }
});

test('the sliders at their ends', () => {
  for (const [cfg, params] of [[{ ribs: 11, ribDepth: 0.2, spineLength: 1.6 }], [{ ribs: 28, ribDepth: 0.04, spineLength: 0.4, holes: 5 }], [{}, { trunkRadius: 0.15, armLength: 0.6 }], [{ holes: 5 }, { trunkRadius: 0.6, forkGenerations: 3 }], [{}, { branchiness: 0 }], [{}, { armAsymmetric: false, branchiness: 0.7 }], [{}, { forkGenerations: 8, firstForkHeight: 2.2, armMaxOrder: 4 }]]) {
    for (const seed of [1, 7]) { const plan = planOf(seed, cfg, params); for (const rung of [0, 1, 2, 3]) for (const g of [body(plan, rung), rows(plan, rung)]) if (g) assert.ok(g.attributes.position.array.every(Number.isFinite) && g.attributes.normal.array.every(Number.isFinite), JSON.stringify([cfg, params, seed, rung])); }
  }
});
