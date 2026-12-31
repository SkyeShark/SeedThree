import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { generate } from '../src/api/seedthree.js';
import { SPECIES } from '../src/species/index.js';

// Every leaf card of the near level starts on wood that is drawn there. (The box is left out: its twigs run hidden inside the clipped form, a hand's breadth behind the leaves.)
const LEAFY = Object.entries(SPECIES).filter(([key, s]) => s.foliage && !['rosette', 'fronds'].includes(s.foliageType) && !s.cactus && key !== 'boxwood' && key !== 'weepingWillow');

function farthest(object) {
  const wood = [], feet = [], m = new Vector3();
  object.traverse((o) => {
    if (!o.isMesh || !o.visible) return; const g = o.geometry;
    if (o.isInstancedMesh) { if (o.name === 'fruit') return; const M = o.instanceMatrix.array, step = Math.max(1, Math.floor(o.count / 260)); for (let i = 0; i < o.count; i += step) feet.push(new Vector3(M[i * 16 + 12], M[i * 16 + 13], M[i * 16 + 14])); return; }
    const C = g.attributes.aStemCenter; if (!C || g.attributes.aBloom) return; const I = g.index.array;
    for (let i = 0; i < I.length; i += 3) for (const [x, y] of [[0, 1], [1, 2]]) { const a = new Vector3().fromBufferAttribute(C, I[i + x]), b = new Vector3().fromBufferAttribute(C, I[i + y]); if (a.distanceToSquared(b) > 1e-8) wood.push([a, b, a.distanceTo(m.fromBufferAttribute(g.attributes.position, I[i + x]))]); }
  });
  const cell = 0.3, grid = new Map(), key = (p, i = 0, j = 0, k = 0) => `${Math.floor(p.x / cell) + i},${Math.floor(p.y / cell) + j},${Math.floor(p.z / cell) + k}`;
  for (const s of wood) { const n = Math.max(1, Math.ceil(s[0].distanceTo(s[1]) / (cell * 0.5))); for (let i = 0; i <= n; i++) { const k = key(m.copy(s[0]).lerp(s[1], i / n)), at = grid.get(k) ?? grid.set(k, new Set()).get(k); at.add(s); } }
  // (how far from the bark, not from the stem's middle: sprouts sit on trunks)
  const ab = new Vector3(), ap = new Vector3(); let worst = 0;
  for (const p of feet) { let best = Infinity; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const [a, b, r] of grid.get(key(p, i, j, k)) ?? []) { ab.subVectors(b, a); ap.subVectors(p, a); best = Math.min(best, ap.addScaledVector(ab, -Math.max(0, Math.min(1, ap.dot(ab) / ab.lengthSq()))).length() - r); } worst = Math.max(worst, best); }
  return worst;
}

test('no leaf hangs in the air: every card of the near level starts on a twig that is there', () => {
  for (const [key] of LEAFY) { const far = farthest(generate({ species: key, seed: 3 }).group.levels[0].object); assert.ok(far < 0.03, `${key}: a leaf ${far === Infinity ? 'far' : `${(far * 100).toFixed(0)} cm`} from any wood`); }
});

test('no leaf card runs through a bough', async () => {
  const { buildTree } = await import('../src/core/tree.js'), { applySpeciesControls } = await import('../src/ui/controls.js'), { SPECIES, placeholderAssets } = await import('../src/api/seedthree.js'), { Matrix4, Vector3 } = await import('three/webgpu');
  for (const key of ['whiteOak', 'englishOak', 'walnut', 'boxElder', 'olive']) {
    const { group, stems } = buildTree(applySpeciesControls(SPECIES[key], {}), 5, placeholderAssets(key)), thick = [];
    for (const s of stems) for (let i = 1; i < s.points.length; i++) if (Math.max(s.radii[i - 1], s.radii[i]) >= 0.05) thick.push([s.points[i - 1], new Vector3().subVectors(s.points[i], s.points[i - 1]), s.radii[i - 1], s.radii[i]]);
    const m = new Matrix4(), p = new Vector3(), d = new Vector3(); let cards = 0, through = 0;
    const inside = () => thick.some(([a, ab, r0, r1]) => { const t = Math.min(1, Math.max(0, d.subVectors(p, a).dot(ab) / ab.lengthSq())); return d.addScaledVector(ab, -t).length() < r0 + (r1 - r0) * t; });
    group.levels[0].object.traverse((o) => { if (!o.isInstancedMesh || o.name === 'fruit') return; for (let i = 0; i < o.count; i += 7) { o.getMatrixAt(i, m); let n = 0; for (const v of [0.35, 0.6, 0.85]) for (const u of [-0.2, 0, 0.2]) if (inside(p.set(u, v, 0).applyMatrix4(m))) n++; cards++; if (n > 1) through++; } });
    assert.ok(cards > 300 && through / cards < 0.004, `${key}: ${through} of ${cards}`);
  }
});
