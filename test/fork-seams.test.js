// Where a trunk or a limb parts, each part goes on from the very ring the wood below it ends with, corner on corner, on every level as it is built. With corners of its own, nine on a trunk's sixteen, a
// seam stood open round the main fork of every oak and maple, wide enough to see the sky through it, and from afar the corners of a limb of three sides stood half a metre out of the tree.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { generate } from '../src/api/seedthree.js';
import { buildBranchGeometry, estimateBranchTriangles } from '../src/core/branch-mesh.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], parting = Object.entries(SPECIES).filter(([, s]) => s.params?.length && !s.foliageType && (s.params.parting || s.params.trunkForkHeight != null));
const grown = (s, seed) => generateSkeleton((s.resolve ? s.resolve(s) : s).params, new Rng(`${s.name}:${seed}`)).stems;
/** The places where one stem ends and others go on from it: a stem's id -> the place. */
function forksOf(stems) { const by = new Map(stems.map((s) => [s.id, s])), out = new Map(); for (const s of stems) { const p = by.get(s.parentId); if (p && s.radii[0] > 0.02 && s.points[0].distanceToSquared(p.points.at(-1)) < 1e-10) out.set(p.id, p.points.at(-1)); } return out; }
/** The rings of a level's wood that stand at these places, in the order they are drawn: that of the wood that ends there, then the first of each part. */
function ringsAt(level, places) {
  let g = null; level.object.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.aStemCenter) g ??= o.geometry; });
  const P = g.attributes.position, C = g.attributes.aStemCenter, J = g.attributes.aJoin, spot = (x, y, z) => `${Math.round(x * 1e4)} ${Math.round(y * 1e4)} ${Math.round(z * 1e4)}`, near = new Map(), out = new Map([...places.keys()].map((id) => [id, []])); let ring = null, at = -1;
  for (const [id, { x, y, z }] of places) for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) for (const dz of [-1, 0, 1]) near.set(spot(x + dx / 1e4, y + dy / 1e4, z + dz / 1e4), id);
  for (let i = 0; i < P.count; i++) {
    const id = J?.getZ(i) > 0 ? undefined : near.get(spot(C.getX(i), C.getY(i), C.getZ(i))); if (id === undefined) { ring = null; continue; } // (nor a limb's that leaves the wood at its side there)
    if (!ring || at !== id) { out.get(id).push((ring = [])); at = id; } const p = new Vector3().fromBufferAttribute(P, i); ring.push(p); if (ring.length > 3 && p.distanceToSquared(ring[0]) < 1e-12) ring = null;
  }
  for (const [id, rings] of out) out.set(id, rings.filter((r) => r.length > 3)); return out; // (the one point in the middle of a stem's cap is none)
}

test('at every fork of every tree that parts, in ten seeds and on all three levels, no gap is left', () => {
  assert.ok(parting.length >= 18, `${parting.length} species`);
  for (const [key, s] of parting) for (const seed of SEEDS) {
    const stems = grown(s, seed), places = forksOf(stems), trunk = stems.filter((q) => q.level === 0 && places.has(q.id)); if (!places.size) continue; // (a red cedar's trunk parts in two trees of five)
    for (const [i, level] of generate({ species: key, seed }).group.levels.slice(0, 3).entries()) {
      const rings = ringsAt(level, places); for (const { id } of trunk) assert.ok(rings.get(id).length > 1, `${key}, seed ${seed}, level ${i}: its main fork is not there`);
      for (const [last, ...parts] of rings.values()) for (const first of parts) {
        assert.equal(first.length, last.length, `${key}, seed ${seed}, level ${i}: ${first.length - 1} corners on ${last.length - 1}`);
        const off = Math.max(...first.map((c, k) => c.distanceTo(last[k]))); assert.ok(off < 5e-4, `${key}, seed ${seed}, level ${i}: a gap of ${(off * 1000).toFixed(1)} mm`);
      }
    }
  }
});

test('a limb keeps the corners of the trunk until it has left the fork, and is sewn to its own without a hole; the estimate counts them', () => {
  for (const key of ['whiteOak', 'redMaple', 'londonPlane']) for (const [radialScale, rings] of [[1, 4], [0.5, 2], [0.2, 0]]) {
    const stems = grown(SPECIES[key], 3).filter((s) => s.level < 2), opts = { tileWorldSize: 1, radialScale, foot: rings ? (rings > 2 ? 0 : 1) : 2, bows: rings > 2, joints: { least: rings > 2 ? 0.045 : 0.09, rings } }, geo = buildBranchGeometry(stems, opts), I = geo.index.array, P = geo.attributes.position;
    assert.equal(I.length / 3, estimateBranchTriangles(stems, opts), `${key}: the estimate`);
    // every side of a triangle is shared with one other, but for the open ends at the ground, at the tips and where a limb begins inside its bough; the two copies of a ring's first corner count as one
    const place = new Map(), same = Array.from({ length: P.count }, (_, i) => { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 1e5)).join(' '); if (!place.has(k)) place.set(k, i); return place.get(k); }), sides = new Map();
    for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = same[I[i + k]], b = same[I[i + ((k + 1) % 3)]]; if (a !== b) sides.set(`${a} ${b}`, (sides.get(`${a} ${b}`) ?? 0) + 1); }
    const by = new Map(stems.map((s) => [s.id, s])), forked = [...forksOf(stems).values()], C = geo.attributes.aStemCenter, J = geo.attributes.aJoin; let open = 0;
    for (const side of sides.keys()) { const [a, b] = side.split(' ').map(Number); if (sides.has(`${b} ${a}`) || (J?.getZ(a) >= 1 && J.getZ(b) >= 1)) continue; const at = new Vector3().fromBufferAttribute(C, a); if (at.distanceTo(new Vector3().fromBufferAttribute(C, b)) < 1e-5 && ![...by.values()].some((s) => s.points[0].distanceTo(at) < 1e-4 || s.points.at(-1).distanceTo(at) < 1e-4) || forked.some((f) => f.distanceTo(at) < 1e-4)) open++; }
    assert.equal(open, 0, `${key}: ${open} open sides within the wood`);
  }
});
