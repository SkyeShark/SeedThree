// A petal is lit by the side one looks at, and which side that is goes by the order of its corners. Laid the wrong way round it takes its light from behind: too dark before the sun, too bright against it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { generate, placeholderAssets, SPECIES } from '../src/api/seedthree.js';

test('the triangles of every flower, on every level, face the way their normals point', () => {
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), m = new Vector3(), one = new Vector3(), wrong = []; let looked = 0;
  for (const species of Object.keys(SPECIES).filter((k) => SPECIES[k].bloomStalks || SPECIES[k].bloomMesh)) {
    const { group } = generate({ species, seed: 3, assets: placeholderAssets(species) });
    for (const { object } of group.levels) object.traverse((o) => {
      if (!o.isMesh || !/bloom/.test(o.name)) return; const { position: P, normal: N } = o.geometry.attributes, I = o.geometry.index; let agree = 0, all = 0; looked++;
      for (let t = 0; t < I.count; t += 3) {
        const k = [0, 1, 2].map((e) => I.getX(t + e)); a.fromBufferAttribute(P, k[0]); b.fromBufferAttribute(P, k[1]); c.fromBufferAttribute(P, k[2]); n.crossVectors(b.sub(a), c.sub(a)); m.set(0, 0, 0); for (const i of k) m.add(one.fromBufferAttribute(N, i));
        const area = n.length(); if (area < 1e-14) continue; all += area; if (n.dot(m) > 0) agree += area;
      }
      if (agree / all < 0.985) wrong.push(`${species} ${object.userData.lodName}: ${((100 * agree) / all).toFixed(1)} %`);
    });
  }
  assert.ok(looked > 30, `${looked} meshes of flowers`); assert.deepEqual(wrong, []);
});
