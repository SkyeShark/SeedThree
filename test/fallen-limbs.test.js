import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Texture, Matrix4, Vector3, Box3 } from 'three/webgpu';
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
