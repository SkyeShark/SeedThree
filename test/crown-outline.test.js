// The crown's own outline (params.shape 8, params.crown): limbs end on it; the fullness that follows from the crown; a bough's bark on its limbs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { buildBranchGeometry } from '../src/core/branch-mesh.js';
import { crownArea, filled } from '../src/core/fullness.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';
import { applySpeciesControls } from '../src/ui/controls.js';

const own = Object.entries(SPECIES).filter(([, s]) => s.params?.shape === 8 && !s.params.parting && (s.params.trunkForkHeight == null || s === SPECIES.boxElder)), full = Object.entries(SPECIES).filter(([, s]) => s.foliage?.fullness);
const grown = (s, seed = 4, more = {}) => generateSkeleton({ ...s.params, ...more }, new Rng(`${s.name}:${seed}`));

// how far each limb's end stands from the trunk's line, as a share of what the outline allows at that height
function reached({ stems, params: p }) {
  const [trunk] = stems, top = trunk.points.at(-1), foot = trunk.points[0].clone().lerp(top, p.baseSize), high = top.y - foot.y, wide = p.length[1] * trunk.length;
  return stems.filter((s) => s.level === 1).map((s) => {
    const end = s.points.at(-1), u = (end.y - foot.y) / high, t = Math.max(0, Math.min(1, u)) * (p.crown.length - 1), j = Math.min(p.crown.length - 2, Math.floor(t)), allowed = (p.crown[j] + (p.crown[j + 1] - p.crown[j]) * (t - j)) * wide;
    return { u, out: Math.hypot(end.x - foot.x - (top.x - foot.x) * u, end.z - foot.z - (top.z - foot.z) * u) / allowed };
  });
}

test('limbs end on the outline their species gives', () => {
  assert.ok(own.length >= 8, `${own.length} species`);
  for (const [key, s] of own) for (const seed of [1, 4]) {
    // (a trunk that ends at its last limb is cut back once its limbs stand: the outline goes by its whole line)
    const vary = 1 + (1.02 * s.params.lengthV[1]) / s.params.length[1], ends = reached(grown(s, seed, { decurrentTrunk: false })), inside = ends.filter(({ u }) => u > 0.02 && u < 0.97);
    for (const { u, out } of ends) assert.ok(out < vary + 0.02 && u < 1.09 && u > -0.09, `${key}: ${out.toFixed(2)} of the outline at ${u.toFixed(2)}`);
    assert.ok(inside.filter(({ out }) => out > 2 - vary - 0.12).length > inside.length * 0.85, `${key}: limbs stop short`);
  }
});

test('another outline, another crown, from the same seed', () => {
  const s = SPECIES.commonLime, spread = (crown) => { const long = grown(s, 4, { crown }).stems.filter((q) => q.level === 1).map((q) => q.length), n = long.length >> 2, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length; return mean(long.slice(0, n)) / mean(long.slice(-n)); };
  assert.ok(spread([1, 0.75, 0.5, 0.3, 0.1]) > 2 * spread([0.4, 0.6, 0.8, 1, 0.9]));
});

test('as full as the species says, whatever its leaves, its height or its cards', () => {
  assert.ok(full.length >= 20, `${full.length} species`);
  const each = (s) => filled(s).leavesPerBranch, s = SPECIES.redMaple, half = { ...s, foliage: { ...s.foliage, size: s.foliage.size / 2 } }, twice = { ...s, foliage: { ...s.foliage, fullness: 2 * s.foliage.fullness, mostCards: 1e9 } };
  assert.ok(each({ ...half, foliage: { ...half.foliage, mostCards: 1e9 } }) > 2.3 * each(s), 'half the size, many more'); assert.ok(Math.abs(each(twice) / each(s) - 2) < 0.02);
  const { stems } = grown(s), ends = stems.filter((q) => q.level === q.maxLevel); assert.ok(crownArea(ends, 0.6) > 1.05 * crownArea(ends, 0.3));
  const dial = applySpeciesControls(s, { fullness: s.foliage.fullness / 2 }); assert.ok(dial.foliage.leavesPerBranch < each(s) * 0.55);
  assert.equal(filled(SPECIES.joshuaTree), SPECIES.joshuaTree.foliage, 'a species without it stays as it is');
});

test("at its foot a limb wears the bough's own bark, at the place where it leaves the bough", () => {
  for (const key of ['tulipPoplar', 'redMaple', 'sycamoreMaple', 'loblolly']) {
    const s = SPECIES[key], { stems } = grown(s), tile = s.tileWorldSize ?? 1, geo = buildBranchGeometry(stems, { tileWorldSize: tile, joints: { least: 0.045, rings: 3 } }), join = geo.attributes.aJoin; assert.ok(join, `${key}: no bark on its limbs`);
    const { position: P, uv: T } = geo.attributes, trunk = []; let worn = 0, own = 0, off = 0, seen = 0;
    for (let i = 0; i < P.count; i++) { const w = join.getZ(i); assert.ok(w >= 0 && w < 2.3); if (w > 0.98) worn++; else if (w === 0) own++; if (w === 0 && Math.abs(P.getX(i)) < 1e9 && trunk.length < 4000) trunk.push([P.getY(i), T.getY(i)]); }
    assert.ok(worn > 20 && own > worn, `${key}: ${worn} worn, ${own} their own`);
    // (1 at the seam, more on the ring that still lies within the bough.) The trunk is the first stem: along it v runs with the height, and so must the bough's bark on a limb's foot
    const n = stems[0].points.length, rings = trunk.slice(0, n * 12).sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < P.count; i++) if (join.getZ(i) > 0.98) { const y = P.getY(i), k = rings.findIndex((r) => r[0] > y); if (k < 1) continue; const [a, b] = [rings[k - 1], rings[k]], v = a[1] + ((b[1] - a[1]) * (y - a[0])) / Math.max(1e-6, b[0] - a[0]); seen++; if (Math.abs(join.getY(i) - v) * tile > 0.6) off++; }
    assert.ok(seen > 10 && off < seen * 0.5, `${key}: ${off} of ${seen} far from the trunk's own bark`);
  }
});
