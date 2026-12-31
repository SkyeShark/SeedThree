// The Joshua tree's leaves, skirts and clusters: nothing runs through wood, nothing can come apart in the wind, the far
// rungs show the same leaves as the near one, and every rung keeps to its budget.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Vector3 } from 'three/webgpu';
import { SPECIES } from '../src/species/index.js';
import { Rng } from '../src/core/rng.js';
import { generateDichotomous, buildMergedMesh } from '../src/core/dichotomous.js';
import { planYuccaLeaves, buildYuccaLeaves, skirtCover, headRadii, Wood, AT, STRIDE, PATH } from '../src/core/yucca-leaves.js';
import { planBlooms, BLOOMS } from '../src/core/yucca-blooms.js';
import { buildBlooms } from '../src/core/blooms.js';

const sp = SPECIES.joshuaTree, SEEDS = [1, 4, 11, 42, 555];
const grow = (seed, blooms = null, foliage = {}) => {
  const cfg = { ...sp.foliage, ...foliage }, { stems, terminalStems } = generateDichotomous({ ...sp.params, tipClearance: cfg.leafLen * 0.9 }, new Rng(`${sp.name}:${seed}`));
  const bloomPlan = blooms ? planBlooms(terminalStems, stems, cfg, new Rng(`${sp.name}:${seed}:blooms`), blooms) : null;
  return { stems, terminalStems, bloomPlan, plan: planYuccaLeaves(terminalStems, stems, cfg, new Rng(`${sp.name}:${seed}:leaves`), bloomPlan) };
};
const trees = SEEDS.map((seed) => ({ seed, ...grow(seed) }));

test('no leaf runs through a branch, at bends and forks neither', () => {
  for (const { seed, stems, terminalStems, plan } of trees) {
    const wood = new Wood(stems, 1, headRadii(terminalStems, sp.foliage)), D = plan.data; let through = 0;
    for (let i = 0; i < plan.count; i++) {
      const o = i * STRIDE; let deep = 0;
      for (let k = 0; k < PATH - 1; k++) for (let f = 0; f < 1; f += 0.2) {
        const p = [0, 1, 2].map((q) => D[o + k * 6 + q] + (D[o + k * 6 + 6 + q] - D[o + k * 6 + q]) * f);
        if (Math.hypot(p[0] - D[o], p[1] - D[o + 1], p[2] - D[o + 2]) > 0.06) deep = Math.min(deep, wood.ask(...p)); // (its foot stands in the bark)
      }
      if (deep < -0.004) through++;
    }
    assert.ok(through <= plan.count * 0.001, `seed ${seed}: ${through} of ${plan.count} leaves run through wood`);
  }
});

test('every leaf stands on bark and moves with it', () => {
  for (const { seed, stems, terminalStems, plan } of trees) {
    const wood = new Wood(stems, 1, headRadii(terminalStems, sp.foliage)), D = plan.data;
    for (let i = 0; i < plan.count; i += 7) {
      const o = i * STRIDE, d = wood.ask(D[o], D[o + 1], D[o + 2]);
      assert.ok(d < 0.004 && d > -0.05, `seed ${seed}, leaf ${i}: its foot is ${(d * 1000).toFixed(0)} mm from the bark`);
      // the wind weight at its foot is the wood's own there; a dead leaf's tip takes that of the wood beneath the tip
      const centre = new Vector3(D[o + AT.base], D[o + AT.base + 1], D[o + AT.base + 2]); wood.ask(centre.x, centre.y, centre.z);
      const s = wood.piece, w = s.wa + (s.wb - s.wa) * wood.t; assert.ok(Math.abs(w - D[o + AT.baseWind]) < 0.02, `seed ${seed}, leaf ${i}: wind weight ${D[o + AT.baseWind]} on wood of ${w}`);
      if (i < plan.live) assert.equal(D[o + AT.endWind], D[o + AT.baseWind], 'a living leaf is stiff');
    }
  }
});

test('the mesh hands the bark\'s wind attributes on, foot and tip', () => {
  const { plan } = trees[0], g = buildYuccaLeaves(plan, {}, { detail: 0 }).geometry, D = plan.data;
  for (const name of ['aWind', 'aStemCenter']) assert.equal(g.attributes[name].count, g.attributes.position.count);
  assert.ok(Math.abs(g.attributes.aWind.getX(0) - D[AT.baseWind]) < 1e-5);
  for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite), 'no broken numbers');
});

test('a leaf is lit on the side it shows: triangles wound the way their normals look, in every rung', () => {
  const e1 = new Vector3(), e2 = new Vector3(), n = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (const detail of [0, 1, 2]) {
    const g = buildYuccaLeaves(trees[0].plan, {}, { detail }).geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index; let wrong = 0;
    for (let i = 0; i < I.count; i += 3) {
      const [p, q, r] = [0, 1, 2].map((k) => I.getX(i + k)); a.fromBufferAttribute(P, p); b.fromBufferAttribute(P, q); c.fromBufferAttribute(P, r);
      if (e1.subVectors(b, a).cross(e2.subVectors(c, a)).dot(n.fromBufferAttribute(N, p)) < 0) wrong++;
    }
    assert.ok(wrong < I.count / 3 * 0.01, `rung ${detail}: ${wrong} of ${I.count / 3} triangles wound against their normal`);
  }
});

test('farther rungs draw a share of the same leaves, wider, and cost far less', () => {
  for (const { seed, plan } of trees) {
    const [near, middle, far] = [0, 1, 2].map((detail) => buildYuccaLeaves(plan, {}, { detail })), tris = [near, middle, far].map((m) => m.geometry.index.count / 3);
    assert.equal(near.userData.leafCount, plan.count);
    assert.ok(middle.userData.leafCount < near.userData.leafCount * 0.5 && far.userData.leafCount < middle.userData.leafCount * 0.8);
    assert.ok(tris[0] <= 80000 && tris[1] <= 20500 && tris[2] <= 5800, `seed ${seed}: ${tris.join(' / ')} triangles`);
    // the feet of the far leaves are feet of near ones
    const feet = new Set(); for (let i = 0; i < plan.count; i++) feet.add([0, 1, 2].map((k) => plan.data[i * STRIDE + k].toFixed(4)).join());
    const P = far.geometry.attributes.position; let known = 0, all = 0;
    for (let v = 0; v < P.count; v += 3, all++) { const foot = [0, 1, 2].map((k) => ((P.array[v * 3 + k] + P.array[(v + 1) * 3 + k]) / 2).toFixed(4)).join(); if (feet.has(foot)) known++; }
    assert.ok(known > all * 0.9, `seed ${seed}: ${known} of ${all} far leaves stand where near ones do`);
  }
});

test('the bark knows what covers it: heads, skirts, a bare trunk', () => {
  const { stems, terminalStems } = trees[0], cover = skirtCover(terminalStems, stems, sp.foliage), g = buildMergedMesh(stems, { ...sp.params, coverOf: cover }), a = g.attributes.aCover, P = g.attributes.position;
  assert.equal(a.count, P.count);
  let foot = 0; for (let i = 0; i < a.count; i++) if (P.getY(i) < 0.3) foot = Math.max(foot, a.getX(i));
  assert.equal(foot, 0, 'the trunk is bare at the ground');
  const short = skirtCover(terminalStems, stems, { ...sp.foliage, skirtReach: 0 }), none = skirtCover(terminalStems, stems, { ...sp.foliage, skirtPerMetre: 0 }), arm = terminalStems.find((s) => s.points.length > 3);
  assert.equal(short(arm, 0.4), 1); assert.equal(short(arm, 0.9), 0, 'where the dead leaves have fallen the bark is bare'); assert.equal(none(arm, 0.4), 0);
  assert.ok(terminalStems.every((s) => cover(s, 0) === 2) && stems.filter((s) => s.level > 0).every((s) => cover(s, 1e3) === 1));
});

// ---- clusters (plain boxes stand in for the modelled ones)
const box = (h, r) => { const lods = [0, 1, 2].map(() => new BoxGeometry(2 * r / Math.SQRT2, h + 0.08, 2 * r / Math.SQRT2).translate(0, h / 2 - 0.04, 0)); return { lods, height: h, radius: r }; };
const CLUSTERS = { flowers_a: box(0.4, 0.12), flowers_b: box(0.36, 0.13), fruit_a: box(0.4, 0.13), fruit_b: box(0.42, 0.12), both_a: box(0.4, 0.13), dry_a: box(0.45, 0.08), dry_b: box(0.4, 0.07) };

test('blooms: every choice gives what it says, fruit and flowers unless told otherwise', () => {
  assert.equal(sp.foliage.blooms, 'fruit'); assert.deepEqual(new Set(Object.values(BLOOMS)), new Set(['none', 'stalks', 'flowers', 'fruit']));
  const names = (blooms, bloomShare = 1) => [...SEEDS, 6, 7, 8].flatMap((seed) => [...grow(seed, CLUSTERS, { blooms, bloomShare }).bloomPlan.values()].map((b) => b.name));
  assert.equal(names('none').length, 0); assert.ok(names('stalks').length && names('stalks').every((n) => n.startsWith('dry')));
  assert.ok(names('flowers').some((n) => n.startsWith('flowers')) && !names('flowers').some((n) => /fruit|both/.test(n)));
  const all = names('fruit'); assert.ok(all.some((n) => n.startsWith('flowers')) && all.some((n) => n.startsWith('fruit')));
  assert.ok(names('fruit', 0.3).length < all.length);
});

test('a cluster stands in its head, rides on its shoot, and keeps clear of other branches', () => {
  for (const seed of SEEDS) {
    const { stems, bloomPlan } = grow(seed, CLUSTERS, { bloomShare: 1 }), foot = new Vector3(), top = new Vector3();
    for (const [stem, b] of bloomPlan) {
      const tip = stem.points.at(-1); foot.setFromMatrixPosition(b.matrix); assert.ok(foot.distanceTo(tip) <= stem.radii.at(-1), 'its foot is on the shoot');
      assert.deepEqual(b.centre.toArray(), tip.toArray()); assert.equal(b.wind, stem.winds.at(-1));
      const others = new Wood(stems.filter((s) => s !== stem), 1);
      for (const h of [0.3, 0.6, 1]) { top.set(0, CLUSTERS[b.name].height * h, 0).applyMatrix4(b.matrix); assert.ok(others.ask(top.x, top.y, top.z) > 0.05, `seed ${seed}: a cluster reaches into a branch`); }
    }
    const mesh = buildBlooms(bloomPlan, CLUSTERS, {}, 0), a = mesh.geometry.attributes; assert.equal(a.aWind.count, a.position.count); assert.ok([...a.aWind.array].every((w) => w > 0 && w < 2));
  }
});

test('leaves make room for a cluster', () => {
  const { plan, bloomPlan, terminalStems } = grow(1, CLUSTERS, { bloomShare: 1 }), D = plan.data; let inside = 0, seen = 0;
  for (const [stem, b] of bloomPlan) {
    const back = b.matrix.clone().invert(), p = new Vector3(), tip = stem.points.at(-1), { height, radius } = CLUSTERS[b.name];
    for (let i = 0; i < plan.live; i++) { const o = i * STRIDE; if (Math.hypot(D[o] - tip.x, D[o + 1] - tip.y, D[o + 2] - tip.z) > 0.3) continue; seen++;
      for (let k = 2; k < PATH; k++) { p.set(D[o + k * 6], D[o + k * 6 + 1], D[o + k * 6 + 2]).applyMatrix4(back); if (p.y > height * 0.25 && p.y < height && Math.hypot(p.x, p.z) < radius * 0.6) { inside++; break; } } }
  }
  assert.ok(terminalStems.length && seen > 100); assert.ok(inside < seen * 0.02, `${inside} of ${seen} leaves stand in the middle of a cluster`);
});
