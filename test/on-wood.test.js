// Flowers and fruit on older wood (accent.wood, fruit.wood; src/core/on-wood.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SphereGeometry, MeshBasicMaterial, Vector3 } from 'three/webgpu';
import { buildTree } from '../src/core/tree.js';
import { woodPieces } from '../src/core/on-wood.js';
import { prepareFruitGeometry } from '../src/core/fruit.js';
import { SPECIES } from '../src/species/index.js';

const UV = [0.7, 0.6, 1, 1], base = SPECIES.easternRedbud;
const grown = (more, assets = {}) => buildTree({ ...base, ...more }, 3, { leafMat: new MeshBasicMaterial(), barkMat: new MeshBasicMaterial(), ...assets }), tree = (more, assets) => grown(more, assets).group;
const piles = (group, k, name) => { const out = []; group.levels[k].object.traverse((o) => { if (o.isInstancedMesh && o.name === name) out.push(o); }); return out; };
const places = (mesh) => Array.from({ length: mesh.count }, (_, i) => new Vector3().fromArray(mesh.instanceMatrix.array, i * 16 + 12));
// how far a point is from the nearest stem's axis, and how thick that stem is there
const nearest = (p, stems) => { let best = Infinity, r = 0; const ab = new Vector3(), q = new Vector3(); for (const s of stems) for (let i = 1; i < s.points.length; i++) { ab.subVectors(s.points[i], s.points[i - 1]); const t = Math.min(1, Math.max(0, q.subVectors(p, s.points[i - 1]).dot(ab) / ab.lengthSq())), d = q.copy(s.points[i - 1]).addScaledVector(ab, t).distanceTo(p), rr = s.radii[i - 1] + (s.radii[i] - s.radii[i - 1]) * t; if (Math.abs(d - 0.9 * rr) < Math.abs(best - 0.9 * r)) { best = d; r = rr; } } return { d: best, r }; };

// (a place is a short stretch of its stem, so its wood may be a little thinner than the least asked for)
test('flowers sit on the bark of wood as thick as asked, at the same places on every rung', () => {
  const wood = { radius: [0.02, 0.09], every: 0.3 }, { group, stems } = grown({ foliage: { ...base.foliage, accents: [{ uv: UV, wood, chance: 0.7, perBranch: 1, size: 0.05, downAngle: 70, quads: 2 }] } });
  const [near] = piles(group, 0, 'accent0'), [mid] = piles(group, 1, 'accent0'), [far] = piles(group, 2, 'accent0');
  assert.ok(near.count > 40, `${near.count} flowers`);
  for (const p of places(near).filter((_, i) => i % 9 === 0)) { const { d, r } = nearest(p, stems); assert.ok(r > 0.017 && r < 0.095, `wood ${r}`); assert.ok(Math.abs(d - 0.9 * r) < 0.003 + 0.2 * r, `${d} from the axis of a stem of ${r}`); }
  const at = new Set(places(near).map((p) => p.toArray().map((x) => x.toFixed(4)).join())), same = (m) => places(m).every((p) => at.has(p.toArray().map((x) => x.toFixed(4)).join()));
  assert.ok(same(mid) && same(far)); assert.ok(mid.count > near.count * 0.9); assert.ok(far.count > near.count * 0.35 && far.count < near.count * 0.65);
  assert.equal(near.geometry.index.count / 3, 4); assert.equal(mid.geometry.index.count / 3, 2);
});

test('an accent without wood is what it was', () => {
  const plain = tree({ foliage: { ...base.foliage, accents: [{ uv: UV, chance: 0.5, perBranch: 2, size: 0.05 }] } }), both = tree({ foliage: { ...base.foliage, accents: [{ uv: UV, chance: 0.5, perBranch: 2, size: 0.05 }, { uv: UV, wood: { radius: [0.02, 0.09], every: 0.3 }, size: 0.05 }] } });
  assert.deepEqual(Array.from(piles(plain, 0, 'accent0')[0].instanceMatrix.array), Array.from(piles(both, 0, 'accent0')[0].instanceMatrix.array));
});

test('fruit hangs from older wood', () => {
  const fruitGeo = prepareFruitGeometry(new SphereGeometry(0.03, 8, 6)), wood = { radius: [0.006, 0.02], every: 0.4 };
  for (const outside of [0, 0.7]) {
    const { group, stems } = grown({ fruit: { mesh: 'x', perBranch: 1, chance: 0.5, startFrac: 0, maxCount: 60, outside, wood } }, { fruitGeo, fruitMat: new MeshBasicMaterial() }), [fruit] = piles(group, 0, 'fruit');
    assert.ok(fruit.count > 20, `${fruit.count} fruit`); const pieces = woodPieces(stems, wood);
    for (const p of places(fruit)) assert.ok(pieces.some((q) => { const a = q.points[0], ab = new Vector3().subVectors(q.points[1], a), t = Math.min(1, Math.max(0, new Vector3().subVectors(p, a).dot(ab) / ab.lengthSq())); return a.clone().addScaledVector(ab, t).distanceTo(p) < 0.03; }), 'on a place');
  }
});
