// A trunk that parts into its limbs, and they again (params.parting): the forks where they are asked for, nothing thicker than what bears it, joints without
// gaps, a crown that ends on its outline, clear of the ground, and every seed and every dial another tree.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { buildBranchGeometry } from '../src/core/branch-mesh.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';
import { applySpeciesControls } from '../src/ui/controls.js';

const parted = Object.entries(SPECIES).filter(([, s]) => s.params?.parting), SEEDS = [1, 2, 3, 4, 5, 6];
const grown = (s, seed = 3) => generateSkeleton(s.params, new Rng(`${s.name}:${seed}`));
const limbsOf = (stems) => stems.filter((s) => s.role === 'partedLimb' && s.parentId === stems[0].id);
const degrees = (stem) => { const d = stem.points[1].clone().sub(stem.points[0]).normalize(); return (Math.acos(d.y) * 180) / Math.PI; };

// the place on a stem's line nearest to `at`: how far off, and how thick the stem is there
function nearest(stem, at) {
  let far = Infinity, thick = 0;
  for (let i = 0; i < stem.points.length - 1; i++) {
    const a = stem.points[i], d = stem.points[i + 1].clone().sub(a), t = Math.max(0, Math.min(1, at.clone().sub(a).dot(d) / Math.max(1e-12, d.lengthSq()))), off = a.clone().addScaledVector(d, t).distanceTo(at);
    if (off < far) { far = off; thick = stem.radii[i] * (1 - t) + stem.radii[i + 1] * t; }
  }
  return { far, thick };
}

test('the trunk parts where its species says, into as many limbs, and ends there', () => {
  assert.ok(parted.length >= 1, `${parted.length} species`);
  for (const [key, s] of parted) for (const seed of SEEDS) {
    const { stems, params: p } = grown(s, seed), [trunk] = stems, limbs = limbsOf(stems), q = p.parting, low = p.scale - p.scaleV, high = p.scale + p.scaleV, at = limbs.map((l) => l.points[0].y);
    assert.equal(trunk.role, 'partedTrunk', key); assert.equal(stems.filter((x) => x.level === 0).length, 1, `${key}: one trunk`);
    assert.ok(Math.abs(limbs.length - p.branches[1]) <= Math.max(0.5, q.more ?? 0), `${key} ${seed}: ${limbs.length} limbs`);
    const end = trunk.points.at(-1).y, starts = q.starts ?? [p.baseSize, p.baseSize];
    assert.ok(end > q.ends[0] * low * 0.94 && end < q.ends[1] * high * 1.01, `${key} ${seed}: the trunk ends at ${end.toFixed(1)} m`);
    assert.ok(Math.min(...at) > Math.min(starts[0], q.ends[0] * 0.96) * low * 0.94 && Math.min(...at) < starts[1] * high * 1.2, `${key} ${seed}: the first limb at ${Math.min(...at).toFixed(1)} m`);
    const into = at.filter((y) => Math.abs(y - end) < 1e-6).length, most = [q.into ?? 2].flat(); assert.ok(into >= most[0] && into <= most.at(-1), `${key} ${seed}: it ends in ${into}`);
    // each of the others at a height of its own
    const own = at.filter((y) => Math.abs(y - end) > 1e-6).sort((a, b) => a - b); for (let i = 1; i < own.length; i++) assert.ok(own[i] > own[i - 1], key);
    // and every limb parts again as often as it says: that many times two ends
    for (const limb of limbs) { let now = [limb]; for (let k = 0; k < (q.again?.length ?? 0); k++) { now = now.flatMap((l) => stems.filter((x) => x.parentId === l.id && x.role === 'partedLimb')); assert.equal(now.length, 2 ** (k + 1), `${key} ${seed}`); } }
  }
});

test('no wood is thicker than what bears it, and what a trunk gives off is about what it had', () => {
  for (const [key, s] of parted) for (const seed of SEEDS) {
    const { stems } = grown(s, seed), by = new Map(stems.map((x) => [x.id, x])), limbs = limbsOf(stems), [trunk] = stems;
    for (const stem of stems) { const parent = by.get(stem.parentId); if (parent) { const { thick } = nearest(parent, stem.points[0]); assert.ok(stem.radii[0] <= thick * 1.0001, `${key} ${seed}: ${(100 * stem.radii[0]).toFixed(1)} on ${(100 * thick).toFixed(1)} cm`); } }
    for (const stem of stems) if (stem.role === 'partedLimb') for (let i = 1; i < stem.radii.length; i++) assert.ok(stem.radii[i] <= stem.radii[i - 1] * 1.0001, `${key}: a limb swells on its way`);
    const below = nearest(trunk, limbs.reduce((a, b) => (a.points[0].y < b.points[0].y ? a : b)).points[0]).thick, all = limbs.reduce((n, l) => n + l.radii[0] ** 2, 0) / below ** 2;
    assert.ok(all > 0.85 && all < 1.6, `${key} ${seed}: the limbs together ${all.toFixed(2)} of the trunk`);
    assert.ok(Math.max(...limbs.map((l) => l.radii[0])) > below * 0.34, `${key} ${seed}: heavy limbs`);
  }
});

test('joints without gaps: every part begins on the wood it grew from, on its very ring where that one ends', () => {
  for (const [key, s] of parted) {
    const { stems } = grown(s, 2), by = new Map(stems.map((x) => [x.id, x]));
    for (const stem of stems) { const parent = by.get(stem.parentId); if (parent) assert.ok(nearest(parent, stem.points[0]).far < 1e-3, `${key}: off its bough`); }
    const forks = stems.filter((x) => x.role === 'partedLimb' && by.get(x.parentId).points.at(-1).distanceTo(x.points[0]) < 1e-9 && by.get(x.parentId).openTip); assert.ok(forks.length > 8, `${key}: ${forks.length} parts at forks`);
    const corners = (list) => { const geo = buildBranchGeometry(list, { joints: { least: 0.045, rings: 4 }, foot: 0 }), p = geo.attributes.position; return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]); };
    for (const part of [...forks.filter((x) => x.parentId === stems[0].id), ...forks.slice(0, 12)]) { // (the trunk's own end first: there the parts have fewer sides than it)
      const parent = by.get(part.parentId), end = parent.points.at(-1), R = parent.radii.at(-1), mine = corners([parent, part]), alone = corners([parent]).length, ring = mine.slice(alone, alone + 6), out = ring.map(([x, y, z]) => Math.hypot(x - end.x, y - end.y, z - end.z) / R);
      assert.ok(Math.min(...out) > 0.99 && Math.max(...out) < 1.12, `${key}: its first ring at ${Math.min(...out).toFixed(2)} to ${Math.max(...out).toFixed(2)} of the wood it goes on from`);
      // and round it, side for side: with fewer sides its edges would cut inside the wood below, and one could look into the tree from above
      const sides = corners([parent]).filter(([x, y, z]) => Math.abs(Math.hypot(x - end.x, y - end.y, z - end.z) - R) < 1e-4).length - 1, edges = ring.slice(1).map((c, k) => Math.hypot(...[0, 1, 2].map((a) => (c[a] + ring[k][a]) / 2 - end.getComponent(a))) / R);
      assert.ok(Math.min(...edges) > Math.cos(Math.PI / sides) - 0.004, `${key}: a gap of ${((Math.cos(Math.PI / sides) - Math.min(...edges)) * R * 1000).toFixed(0)} mm round its first ring`);
    }
  }
});

test('the limbs end on the crown\'s outline, and nothing comes down to the ground', () => {
  for (const [key, s] of parted) for (const seed of SEEDS) {
    const { stems, params: p } = grown(s, seed), last = stems.filter((x) => x.role === 'partedLimb' && !stems.some((y) => y.parentId === x.id && y.role === 'partedLimb')), tall = p.scale + p.scaleV, top = Math.max(...last.map((x) => x.points.at(-1).y)), wide = p.length[1] + p.lengthV[1];
    const out = last.map((x) => x.points.at(-1)).map((e) => Math.hypot(e.x, e.z) / wide); // (metres of the height that would reach so far)
    assert.ok(Math.max(...out) < 1.12 * tall && out.filter((x) => x > 0.42 * top).length > out.length * 0.55, `${key} ${seed}: ${Math.max(...out).toFixed(1)} of ${tall}, ${top.toFixed(1)} m`); assert.ok(top < tall * 1.08 && top > (p.scale - p.scaleV) * 0.8, `${key} ${seed}: ${top.toFixed(1)} m`);
    const lowest = Math.min(...stems.filter((x) => x.level > 0).flatMap((x) => x.points.map((q) => q.y))); assert.ok(lowest > Math.min(0.9, 0.45 * (p.parting.clear ?? 2.6)), `${key} ${seed}: down to ${lowest.toFixed(1)} m`); // (an apple's rim hangs lower than an oak's)
  }
});

test('every seed another tree', () => {
  for (const [key, s] of parted) {
    const kinds = SEEDS.map((seed) => { const { stems } = grown(s, seed), limbs = limbsOf(stems); return { from: limbs[0].points[0].y / stems[0].points.at(-1).y, lean: degrees(limbs[0]), n: limbs.length, far: Math.max(...stems.flatMap((x) => x.points.map((q) => Math.hypot(q.x, q.z)))) }; });
    for (const what of ['from', 'lean', 'far']) { const v = kinds.map((k) => k[what]); assert.ok(new Set(v.map((x) => x.toFixed(3))).size >= 5, `${key}: ${what} ${v.map((x) => x.toFixed(2))}`); }
  }
});

test('its dials move it: how many limbs, how far they lean, how crooked, how wide, how many trunks', () => {
  for (const [key, s] of parted) {
    const usual = grown(s, 4).stems, dial = (c) => grown(applySpeciesControls(s, c), 4).stems, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    assert.ok(limbsOf(dial({ branchDensity: s.params.branches[1] + 6 })).length >= limbsOf(usual).length + 4, `${key}: more limbs`);
    assert.ok(mean(limbsOf(dial({ branchAngle: Math.max(15, s.params.downAngle[1] - 25) })).map(degrees)) < mean(limbsOf(usual).map(degrees)) - 8, `${key}: steeper`);
    const bends = (stems) => mean(stems.filter((x) => x.role === 'partedLimb').map((x) => x.length / Math.max(0.01, x.points[0].distanceTo(x.points.at(-1))))); assert.ok(bends(dial({ gnarliness: 0 })) < bends(usual), `${key}: straighter`);
    const width = (stems) => Math.max(...stems.flatMap((x) => x.points.map((q) => Math.hypot(q.x, q.z)))); assert.ok(width(dial({ height: s.params.scale * 0.6 })) < width(usual) * 0.8, `${key}: smaller`);
    const two = dial({ trunks: 2 }); assert.equal(two.filter((x) => x.role === 'partedTrunk').length, 2, `${key}: two trunks`); for (const x of two.filter((y) => y.level === 1)) assert.ok(x.points.every((q) => Number.isFinite(q.x + q.y + q.z)));
    const cone = dial({ crownShape: 0 }), high = (stems) => { const top = Math.max(...stems.flatMap((x) => x.points.map((q) => q.y))); return Math.max(...stems.filter((x) => x.level === 1).flatMap((x) => x.points).filter((q) => q.y > top * 0.72).map((q) => Math.hypot(q.x, q.z))); }; assert.ok(high(cone) < high(usual), `${key}: a cone is narrower above`);
  }
});

test('a trunk swings to every side and back, and bears the same limbs', () => {
  const off = (P, k) => Math.max(...P.map((p) => Math.abs(p[k] - P[0][k] - ((P.at(-1)[k] - P[0][k]) * (p.y - P[0].y)) / (P.at(-1).y - P[0].y))));
  for (const key of ['tulipPoplar', 'sweetgum', 'whiteOak', 'redMaple', 'americanSycamore', 'northernRedOak']) {
    const s = SPECIES[key], still = { ...s, params: { ...s.params, swing: [0, 0, 0, 0] } }; assert.ok(s.params.swing[0] > 0, key); let x = 0, z = 0;
    for (const seed of SEEDS) {
      const a = grown(s, seed), b = grown(still, seed), P = a.stems[0].points; x += off(P, 'x') / SEEDS.length; z += off(P, 'z') / SEEDS.length;
      const limbs = (q) => q.stems.filter((l) => l.level === 1 && l.parentId === 0); assert.equal(limbs(a).length, limbs(b).length, `${key} ${seed}: another tree`); assert.deepEqual(a.stems[0].radii, b.stems[0].radii);
      const lean = P[1].clone().sub(P[0]).normalize(); assert.ok(lean.y > 0.998, `${key} ${seed}: it leaves the ground upright`);
    }
    assert.ok(x > 0.06 && z > 0.06, `${key}: ${x.toFixed(2)} m to one side, ${z.toFixed(2)} m to the other`);
  }
});

test('a tree that does not part takes nothing of it', () => {
  for (const key of ['tulipPoplar', 'silverMaple', 'loblolly']) {
    const s = SPECIES[key], a = grown(s), b = generateSkeleton({ ...s.params, parting: null, wander: [0, 0, 0, 0], bendEvery: null }, new Rng(`${s.name}:3`));
    assert.equal(a.stems.length, b.stems.length); a.stems.forEach((x, i) => { assert.deepEqual(x.radii, b.stems[i].radii); assert.ok(x.points.every((q, k) => q.equals(b.stems[i].points[k]))); assert.ok(!x.role?.startsWith('parted')); });
  }
});
