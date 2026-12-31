import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Texture, Matrix4, Vector3, Box3, Ray } from 'three/webgpu';
import { buildFallenLimbs } from '../src/core/fallen-limbs.js';

// a rolling ground: a slope with bumps (metres)
const rolling = (x, z) => 0.04 * x - 0.03 * z + 0.25 * Math.sin(0.35 * x) * Math.cos(0.3 * z);

test('fallen limbs lie along the ground: seated, not propped on one end or floating', () => {
  for (const heightAt of [() => 0, rolling]) {
    const g = buildFallenLimbs({ barkTexture: new Texture(), sampler: { heightAt, R: 75 }, seed: 3, flatRadius: 15, count: 18 });
    assert.ok(g, 'built');
    const m = new Matrix4(), v = new Vector3();
    let n = 0;
    g.traverse((o) => {
      if (!o.isInstancedMesh) return;
      const p = o.geometry.attributes.position;
      const bb = new Box3().setFromBufferAttribute(p);
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        // the underside along the piece: its lowest wood in each eighth of its length, over the ground below it
        const bins = new Array(8).fill(Infinity);
        for (let k = 0; k < p.count; k++) {
          const b = Math.min(7, Math.floor(((p.getX(k) - bb.min.x) / (bb.max.x - bb.min.x)) * 8));
          v.fromBufferAttribute(p, k).applyMatrix4(m);
          bins[b] = Math.min(bins[b], v.y - heightAt(v.x, v.z));
        }
        n++;
        const lowest = Math.min(...bins);
        assert.ok(lowest > -0.04 && lowest < 0.0, `limb ${n} seated (lowest wood ${(lowest * 100).toFixed(1)} cm)`);
        const along = bins.filter((c) => c < 0.06).length / bins.length;
        assert.ok(along >= 0.75, `limb ${n} lies along the ground (${(along * 100).toFixed(0)}% of its length within 6 cm)`);
      }
    });
    assert.equal(n, 18);
  }
});

test('nobody looks into a fallen limb: it is closed all round, and torn where it broke off', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) for (const { geometry: g } of buildFallenLimbs({ barkTexture: new Texture(), tornWood: new Texture(), seed, count: 3 }).children) {
    const P = g.attributes.position, T = g.attributes.aTorn, I = g.index, at = (i) => new Vector3().fromBufferAttribute(P, i), key = (i) => at(i).toArray().map((v) => Math.round(v * 1e5)).join(), edges = new Map();
    for (let i = 0; i < I.count; i += 3) {
      const k = [0, 1, 2].map((j) => key(I.getX(i + j))); if (new Set(k).size < 3) continue; // (a cap's last ring is one point)
      for (let j = 0; j < 3; j++) { const e = [k[j], k[(j + 1) % 3]].sort().join('|'); edges.set(e, (edges.get(e) ?? 0) + 1); }
    }
    const open = [...edges.values()].filter((n) => n === 1).length; // (three meet where it forks)
    assert.equal(open, 0, `seed ${seed}: ${open} edges with nothing on their other side`);
    // the torn end: wood, no wider than the limb, standing out of it by less than three times its girth
    const foot = new Vector3(), away = new Vector3(), sides = 8; for (let j = 0; j < sides; j++) { foot.add(at(j)); away.sub(at(j + sides + 1)); } away.add(foot).normalize(); foot.divideScalar(sides); const thick = at(0).distanceTo(foot); let wood = 0;
    for (let i = 0; i < P.count; i++) if (T.getX(i) > 0) { const d = at(i).sub(foot), out = d.dot(away); wood++; assert.ok(out > -0.6 * thick && out < 3.2 * thick, `seed ${seed}: ${(out / thick).toFixed(1)} girths out`); assert.ok(d.addScaledVector(away, -out).length() < 1.2 * thick, `seed ${seed}: wider than the limb`); }
    assert.ok(wood > 300);
    // seen from in front of it, every ray that meets the limb meets a face that looks back
    const e1 = new Vector3(0, 1, 0).cross(away).normalize(), e2 = away.clone().cross(e1), hit = new Vector3();
    for (let k = 0; k < 40; k++) {
      const a = k * 2.399963, r = thick * 0.9 * Math.sqrt((k + 0.5) / 40), ray = new Ray(foot.clone().addScaledVector(e1, Math.cos(a) * r).addScaledVector(e2, Math.sin(a) * r).addScaledVector(away, 1), away.clone().negate()); let first = Infinity, looks = 0;
      for (let i = 0; i < I.count; i += 3) { const [x, y, z] = [0, 1, 2].map((j) => at(I.getX(i + j))); if (!ray.intersectTriangle(x, y, z, false, hit)) continue; const d = hit.distanceTo(ray.origin); if (d < first) { first = d; looks = y.sub(x).cross(z.sub(x)).dot(away); } }
      assert.ok(first < Infinity && looks > 0, `seed ${seed}: one sees into it`);
    }
  }
});
