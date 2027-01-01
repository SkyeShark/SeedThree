// Mushrooms on a living tree: turkey tails, oysters, a sulphur shelf, a lion's mane on its trunk. They are the very ones that grow on logs (mushrooms.js, mushroom-bed.js), with this tree's own bark under them:
// a place is looked for on the wood as the near level draws it, so that they sit on its ridges and its root flares, and all levels show them in the same places.
//
// `assets.guest` holds what they wear and how they grow: { key, spec: their preset's bloomStalks, foliage, bed: its params.bed, blooms, bloomMat } (guestOf; loaded by main.js and api/seedthree.js).
//
// Units are metres.

import { Vector3 } from 'three/webgpu';
import { Rng } from './rng.js';
import { BED, settle } from './mushroom-bed.js';
import { planMushrooms } from './mushrooms.js';

const TAU = Math.PI * 2, FRONT = 0.9; // (radians from +x towards +z: the side the app looks from first)
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;

/** The wood of a trunk between two heights as something one can ask for a place: at(y, a) => { p, n }, the outermost of it on that side; null where there is none. */
function surfaceOf(geometry, axis, lo, hi) {
  const P = geometry.attributes.position, I = geometry.index, bins = 48, near = Array.from({ length: bins }, () => []), v = [new Vector3(), new Vector3(), new Vector3()], e1 = new Vector3(), e2 = new Vector3(), n = new Vector3();
  for (let i = 0; i < I.count; i += 3) {
    let low = Infinity, high = -Infinity; const ids = [0, 1, 2].map((k) => I.getX(i + k)); for (const k of ids) { const y = P.getY(k); low = Math.min(low, y); high = Math.max(high, y); } if (high < lo || low > hi) continue;
    const c = axis((low + high) / 2), a = ids.map((k) => Math.atan2(P.getZ(k) - c.z, P.getX(k) - c.x)), far = Math.max(...ids.map((k) => Math.hypot(P.getX(k) - c.x, P.getZ(k) - c.z))); if (far > c.r * 3.2) continue;
    let from = a[0], to = a[0]; for (const x of a.slice(1)) { const d = x - Math.round((x - a[0]) / TAU) * TAU; from = Math.min(from, d); to = Math.max(to, d); }
    for (let b = Math.floor((from / TAU) * bins) - 1; b <= Math.floor((to / TAU) * bins) + 1; b++) near[((b % bins) + bins) % bins].push([low, high, ids]);
  }
  return (y, a) => {
    const c = axis(y), o = new Vector3(c.x, y, c.z), d = new Vector3(Math.cos(a), 0, Math.sin(a)); let far = -1, way = null;
    for (const [low, high, ids] of near[((Math.floor((a / TAU) * bins) % bins) + bins) % bins]) {
      if (y < low || y > high) continue; ids.forEach((k, j) => v[j].fromBufferAttribute(P, k)); e1.subVectors(v[1], v[0]); e2.subVectors(v[2], v[0]);
      const h = new Vector3().crossVectors(d, e2), det = e1.dot(h); if (Math.abs(det) < 1e-12) continue; const s = new Vector3().subVectors(o, v[0]), u = s.dot(h) / det, q = new Vector3().crossVectors(s, e1), w = d.dot(q) / det, t = e2.dot(q) / det;
      if (u < 0 || w < 0 || u + w > 1 || t <= far || t > c.r * 3) continue; far = t; n.crossVectors(e1, e2).normalize(); if (n.dot(d) < 0) n.negate(); way = n.clone();
    }
    return way && { p: o.addScaledVector(d, far - 0.004), n: way.add(d).normalize(), y, a, r: far }; // (of a ridge's flank half: a bracket stands off the trunk, not off the ridge)
  };
}

/**
 * The mushrooms on a tree's trunk, planned once for all its levels (blooms.js buildBlooms).
 * @param geometry  the near level's wood
 * @param trunk     its lowest stem: { points, radii }
 * @param guest     assets.guest
 * @param dials     the tree's: { amount, growth }
 */
export function planGuests(geometry, trunk, guest, dials, seed) {
  const { points, radii } = trunk, lowest = points[0].y, axis = (y) => { let i = 1; while (i < points.length - 1 && points[i].y < y) i++; const a = points[i - 1], b = points[i], t = clamp((y - a.y) / Math.max(1e-6, b.y - a.y)); return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), r: lerp(radii[i - 1], radii[i], t) }; };
  const c = { ...BED, ...guest.bed, amount: dials.amount }, tall = points.at(-1).y - Math.max(0, lowest), lo = Math.min(0.3, tall * 0.12), hi = Math.min(2.3, tall * 0.5), at = surfaceOf(geometry, axis, lo - 0.3, hi + 0.4), hash = (...what) => new Rng(`guests:${seed}:${what.join(':')}`);
  const face = FRONT + hash('face').vary(0, 0.7), place = (y, a) => at(clamp(y, lo * 0.6, hi + 0.2), a) ?? { p: new Vector3(axis(y).x + Math.cos(a) * axis(y).r, y, axis(y).z + Math.sin(a) * axis(y).r), n: new Vector3(Math.cos(a), 0, Math.sin(a)), y, a, r: axis(y).r };
  const near = (q, along, round) => place(q.y + along, q.a + round), way = { near, look: (q) => place(lerp(lo, hi, q.next()), face + (q.next() + q.next() - 1) * Math.PI * clamp(c.face * 1.4)), beside: (q, x, z) => near(q, z, x / Math.max(q.r, 0.03)) };
  const spots = settle(c, way, hash); if (!spots.length) return null;
  return planMushrooms(spots, [], { ...guest.foliage, growth: dials.growth ?? guest.foliage.growth }, hash('grown'), guest.spec);
}
