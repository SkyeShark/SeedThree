// Turn a skeleton (list of stems) into a single merged BufferGeometry of tapered
// generalized cylinders — the Weber-Penn "cross-sections connected into a mesh"
// method. Not THREE.TubeGeometry (which can't taper).
//
// UVs: U wraps around the circumference with the seam vertex duplicated (so the
// bark texture tiles cleanly around the stem); V runs along the length. Both are
// scaled by world size so bark texel density stays roughly constant across the
// trunk and thin twigs. A per-vertex wind weight is baked for the wind shader.

import { BufferGeometry, BufferAttribute, Vector3 } from 'three/webgpu';
import { drawOldWood, oldWoodTriangles } from './old-wood.js';
import { plateTriangles, standPlates } from './bark-plates.js';

const WORLD_UP = new Vector3(0, 1, 0);
const WORLD_X = new Vector3(1, 0, 0);

// Unit tangent of a polyline at index i (central difference in the interior).
function tangentAt(points, i, out) {
  const n = points.length;
  if (i === 0) out.copy(points[1]).sub(points[0]);
  else if (i === n - 1) out.copy(points[n - 1]).sub(points[n - 2]);
  else out.copy(points[i + 1]).sub(points[i - 1]);
  if (out.lengthSq() < 1e-10) out.set(0, 1, 0);
  return out.normalize();
}

// ---- joints ----------------------------------------------------------------------
//
// A stem is a tube of its own that starts on the axis of the one it grew from. Left at that, a limb leaves its bough like a
// pipe pushed into another, and where a bole ends in several stems their tilted first rings show as a scalloped edge.
// With opts.joints
//   - a stem that goes on from another's END starts on that very ring, turned as it is, its bark running on, and bends into
//     its own direction over its first girth;
//   - a stem that leaves another's SIDE wears a collar where it comes out: wider, most along the bough and beneath, and lit as
//     the bough beside it is, so that the two grow into each other. And it wears the bough's bark there: aJoin holds, for each vertex near
//     the joint, the place in the bark tile that the bough's own surface has at that spot, and how much of it shows (the bark material lets
//     the one give way to the other along the plates of the bark, tree.js).

const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const JOIN = 1.25; // the bough's bark runs out on a limb over so many of the limb's radii

// How a stem hangs on its parent, or null where it is too slight to show ({ least } metres of radius).
function jointOf(stem, byId, { least = 0.045, rings = 4 }) {
  const parent = byId.get(stem.parentId);
  if (!parent || stem.points.length < 2) return null;
  const at = stem.points[0], P = parent.points, last = P.length - 1, r = stem.radii[0];
  if (at.distanceToSquared(P[last]) < 1e-8) { const R = parent.radii[last]; return r < least * 0.5 ? null : { fork: true, R, marks: rings ? [0.35 * R, 0.85 * R, 1.6 * R] : [] }; }
  if (r < least || !rings) return null;
  let best = Infinity, R = 0; const axis = new Vector3(), foot = new Vector3(), a = new Vector3(), d = new Vector3(), q = new Vector3();
  for (let i = 0; i < last; i++) {
    a.subVectors(P[i + 1], P[i]); const t = Math.max(0, Math.min(1, q.subVectors(at, P[i]).dot(a) / Math.max(1e-12, a.lengthSq())));
    q.copy(P[i]).addScaledVector(a, t); const far = q.distanceToSquared(at);
    if (far < best) { best = far; foot.copy(q); axis.copy(a); R = parent.radii[i] * (1 - t) + parent.radii[i + 1] * t; }
  }
  if (best > R * R) return null;                           // (not on it at all: a generator's own idea)
  axis.normalize(); d.subVectors(stem.points[1], at).normalize();
  const sin = Math.max(0.45, Math.sqrt(Math.max(0, 1 - d.dot(axis) ** 2))), cot = Math.max(-1.5, Math.min(1.5, d.dot(axis) / sin)), out = R / sin; // where it comes out, along itself: sooner beneath, later above
  if (out + r * Math.abs(cot) > stem.length * 0.5) return null;
  const more = Math.max(0, Math.min(0.5, (R * 0.97) / r - 1));                  // never stouter than what carries it
  const up = axis.clone().addScaledVector(d, -axis.dot(d)); if (up.lengthSq() > 1e-6) up.normalize();
  const c = Math.abs(cot), marks = rings > 2 && r >= 2 * least ? [-0.7 * c, 0.3, 0.9 + 0.6 * c, 2 + 0.8 * c] : [0, 1.1 + 0.6 * c];
  return { fork: false, R, r, axis, foot, up, cot, out, more, toward: d, marks: marks.map((k) => out + k * r) };
}

// The bough's own bark where a limb leaves it: writes (u, v, how much of it shows) for a place on the limb, `past` girths of the limb out of the bough.
function boughBark(bark, joint) {
  if (!bark) return null;
  const { points, fN, fB, uScale, tileV, v } = bark, d = new Vector3(), q = new Vector3(); let at = 0, arc = 0, best = Infinity, run = 0;
  for (let i = 0; i < points.length - 1; i++) {
    d.subVectors(points[i + 1], points[i]); const long = d.length(), t = Math.max(0, Math.min(1, q.subVectors(joint.foot, points[i]).dot(d) / Math.max(1e-12, long * long)));
    const far = q.copy(points[i]).addScaledVector(d, t).distanceToSquared(joint.foot); if (far < best) { best = far; at = i; arc = run + t * long; } run += long;
  }
  const N = fN[at], B = fB[at], turn = (p) => { d.subVectors(p, joint.foot); d.addScaledVector(joint.axis, -d.dot(joint.axis)); return Math.atan2(d.dot(B), d.dot(N)); };
  const height = (p) => q.subVectors(p, joint.foot).dot(joint.axis), seat = new Vector3().copy(joint.foot).addScaledVector(joint.toward, joint.out), middle = turn(seat), level = height(seat), e = new Vector3();
  return (p, past, out) => {
    // As if the bough's own skin ran on out along the limb: at the seam the place it leaves, and from there as much further from the limb's middle as
    // the place lies out along the limb. So nothing jumps at the seam, and the bark keeps its scale.
    const on = Math.max(0, past) * joint.r; e.copy(p).addScaledVector(joint.toward, -on);
    const a = turn(e) - middle, side = Math.atan2(Math.sin(a), Math.cos(a)), rise = height(e) - level; // (either way from the limb's middle, not back to the bark's own seam)
    const k = 1 + on / Math.max(joint.r * 0.5, Math.hypot(side * joint.R, rise));
    const high = (arc + level + rise * k) / tileV + v; out.push(((middle + side * k) / (2 * Math.PI)) * uScale, high, 1 - smooth(past / JOIN));
  };
}

// The arc lengths of a stem's kept rings, and those a joint adds between them (none where there is a ring already).
function keptRings(points, stride) {
  const kept = [], n = points.length;
  if (stride > 1 && n > 2) for (let i = 0; i < n - 1; i += stride) kept.push(i); else for (let i = 0; i < n - 1; i++) kept.push(i);
  kept.push(n - 1); return kept;
}
function addedRings(points, kept, joint) {
  if (!joint?.marks.length) return [];
  const arcs = [0]; for (let k = 1; k < kept.length; k++) arcs.push(arcs[k - 1] + points[kept[k]].distanceTo(points[kept[k - 1]]));
  const near = 0.12 * (joint.r ?? joint.R);
  return joint.marks.filter((s) => s > near && s < arcs[arcs.length - 1] - near && !arcs.some((a) => Math.abs(a - s) < near));
}

// ---- the foot of a trunk ---------------------------------------------------------
//
// Over its last metre a trunk spreads into its roots: slowly at first, steeply at the ground, and not evenly but in ribs,
// each toward its own root, with valleys between, and at the ground each rib runs out along its root (`run`) instead of ending in a rim.
// stem.foot (weber-penn.js footOf) says how: { height, spread, ribs, run, roots: [{ at, wide, much, high }],
// sink: how deep the plant stands in the ground, from where the height counts }. Drawn with rings of its own and, close by, with
// more sides than the trunk above, for a few hundred triangles; from afar evenly, for a few sides would make spurs of the ribs.

const FOOT = [
  { rings: [0.015, 0.05, 0.1, 0.19, 0.31, 0.47, 0.7, 1], sides: 4 },
  { rings: [0.1, 0.28, 0.58, 1], sides: 2 },
  { rings: [0.22, 0.55, 1], sides: 1, even: true },
];
const footStep = (stem, rung) => { if (!stem.foot || stem.level !== 0 || rung == null) return null; const f = FOOT[Math.min(rung, FOOT.length - 1)]; return f.sides > 3 && stem.radii[0] < 0.25 ? { ...f, sides: 3 } : f; }; // (a thin trunk needs no more)

// A trunk is what one stands before, so its sides follow its girth, at every rung, whatever the budget leaves the limbs.
const trunkRadius = (stems) => stems.reduce((r, s) => (s.level === 0 ? Math.max(r, s.radii[0]) : r), 0);
function sidesOf(stem, opts, trunkR) {
  if (stem.level === stem.maxLevel && opts.terminalSides) return Math.max(3, Math.round(opts.terminalSides));
  const least = stem.level === 0 && opts.foot != null ? Math.round(Math.min(16, 6 + 26 * trunkR) * [1, 0.62, 0.45][Math.min(opts.foot, 2)]) : 3;
  return Math.max(3, least, Math.round(stem.radialSegments * (opts.radialScale ?? 1)));
}

/** How much wider than its trunk a foot is, `s` metres up the stem, toward `theta`; `even`: the same all round. */
export function footWidth(foot, s, theta, even = false) {
  const above = Math.max(0, s - (foot.sink ?? 0)), fall = (high) => { const t = 1 - above / (foot.height * high); return t > 0 ? t * t * Math.sqrt(t) : 0; };
  let rib = 0; const low = foot.run && !even ? Math.max(0, 1 - above / (0.26 * foot.height)) ** 2 * foot.run : 0;
  for (const root of foot.roots) {
    if (even) { rib += root.much * root.wide * 0.282 * fall(root.high); continue; } // (what they come to all round)
    let d = theta - root.at; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); d /= root.wide;
    if (d * d < 9) rib += root.much * (Math.exp(-d * d) * fall(root.high) + (low ? low * Math.exp(-d * d * 1.7) : 0));
  }
  return 1 + foot.spread * ((1 - foot.ribs) * fall(1) + foot.ribs * 1.7 * rib);
}

// The arc lengths of all a stem's rings: those kept of its own, a joint's and a foot's, in order; and how many of them
// belong to the foot.
function ringArcs(points, kept, joint, stem, step) {
  const arcs = [0]; for (let k = 1; k < kept.length; k++) arcs.push(arcs[k - 1] + points[kept[k]].distanceTo(points[kept[k - 1]]));
  const more = addedRings(points, kept, joint), end = arcs[arcs.length - 1];
  const sink = stem.foot?.sink ?? 0;
  if (step) for (const k of step.rings) { const s = sink + k * stem.foot.height; if (s < end * 0.9 && ![...arcs, ...more].some((a) => a > 0 && Math.abs(a - s) < 0.03 * stem.foot.height)) more.push(s); }
  const all = more.length ? [...arcs, ...more].sort((a, b) => a - b) : arcs, top = step ? (sink + stem.foot.height) * 1.0001 : -1;
  return { all, more, feet: step ? all.filter((s) => s <= top).length : 0 };
}

// ---- corners rounded off ---------------------------------------------------------
//
// Wood is grown in sections, a trunk's a metre and more long, and where two of them met at an angle its outline had an edge like a stovepipe's. Where one stands before it (opts.bows) each corner of
// thick wood is a bow: it leaves the one section a little before the corner and joins the next a little after it.
const BOW = { least: 0.05, turn: 0.05, share: 0.42, reach: 3.5 }; // m of radius; rad; of a section at the most; and of the radius
const ways = new WeakMap();
/** A stem's own way, { points, radii, winds }, or with its corners rounded off. */
function wayOf(stem, opts) {
  if (!opts.bows || stem.points.length < 3) return stem;
  if (ways.has(stem)) return ways.get(stem);
  const { points: P, radii: r, winds: w } = stem, last = P.length - 1, way = { points: [P[0]], radii: [r[0]], winds: w && [w[0]] }, put = (p, radius, wind) => { way.points.push(p); way.radii.push(radius); way.winds?.push(wind); };
  for (let i = 1; i < last; i++) {
    const a = P[i].distanceTo(P[i - 1]), b = P[i + 1].distanceTo(P[i]), into = P[i].clone().sub(P[i - 1]), out = P[i + 1].clone().sub(P[i]), reach = Math.min(BOW.share * a, BOW.share * b, BOW.reach * r[i]), turn = a && b ? into.angleTo(out) : 0;
    if (r[i] < BOW.least || turn < BOW.turn || reach < 0.02) { put(P[i], r[i], w?.[i]); continue; }
    const p = -reach / a, q = reach / b, n = turn > 0.21 ? 3 : 2, bow = (t, x, y, z) => (1 - t) * (1 - t) * x + 2 * t * (1 - t) * y + t * t * z, from = (l) => l[i] + p * (l[i] - l[i - 1]), to = (l) => l[i] + q * (l[i + 1] - l[i]);
    for (let k = 0; k <= n; k++) { const t = k / n, at = P[i].clone().addScaledVector(into, p * (1 - t) * (1 - t)).addScaledVector(out, q * t * t); put(at, bow(t, from(r), r[i], to(r)), w && bow(t, from(w), w[i], to(w))); }
  }
  put(P[last], r[last], w?.[last]); const result = way.points.length > P.length ? way : stem; ways.set(stem, result); return result;
}

/** A stem's skin as it has just been drawn, for what sits on it: skin.at(s, turn) the place `s` metres up it and `turn` round it, { p, n: straight out, centre, wind }; skin.turn(s, to) the angle at which it faces `to`. */
function skinOf(positions, first, { points, fN, fB, ringAt, sidesAt, winds, wind }) {
  const arc = [0]; for (let i = 1; i < points.length; i++) arc.push(arc[i - 1] + points[i].distanceTo(points[i - 1]));
  const ring = (s) => { let i = 1; while (i < arc.length - 1 && arc[i] < s) i++; return i - 1; }, way = new Vector3();
  const on = (i, turn) => { const f = (((turn / (2 * Math.PI)) % 1) + 1) % 1 * sidesAt(i), j = Math.min(sidesAt(i) - 1, Math.floor(f)), k = (first + ringAt[i] + j) * 3; return new Vector3().fromArray(positions, k).lerp(way.fromArray(positions, k + 3), f - j); };
  return {
    turn: (s, to) => { const i = ring(s); return Math.atan2(to.dot(fB[i]), to.dot(fN[i])); },
    at: (s, turn) => {
      const i = ring(s), t = Math.max(0, Math.min(1, (s - arc[i]) / Math.max(1e-9, arc[i + 1] - arc[i]))), p = on(i, turn).lerp(on(i + 1, turn), t), centre = points[i].clone().lerp(points[i + 1], t), n = p.clone().sub(centre);
      way.subVectors(points[i + 1], points[i]).normalize(); return { p, n: n.addScaledVector(way, -n.dot(way)).normalize(), centre, wind: winds ? winds[i] + (winds[i + 1] - winds[i]) * t : wind };
    },
  };
}

/**
 * Exact index-triangle count for buildBranchGeometry without allocating vertex
 * buffers. LOD budget solving calls this many times across radialScale's
 * quantized plateaus, then meshes only the selected result once.
 */
export function estimateBranchTriangles(stems, opts = {}) {
  const trunkR = trunkRadius(stems);
  const ringStride = Math.max(1, Math.round(opts.ringStride ?? 1));
  let triangles = 0;
  const byId = opts.joints ? new Map(stems.map((s) => [s.id, s])) : null;

  for (const stem of stems) {
    if (stem.wood) { triangles += oldWoodTriangles(stem, opts); continue; } // (old, twisted wood: old-wood.js)
    const isTerminal = stem.level === stem.maxLevel;
    const sides = sidesOf(stem, opts, trunkR);
    const stride = (isTerminal && opts.terminalRingStride)
      ? Math.max(ringStride, Math.round(opts.terminalRingStride))
      : ringStride;
    const { points } = wayOf(stem, opts), sourceRings = points.length;
    const rings = stride > 1 && sourceRings > 2
      ? Math.ceil((sourceRings - 1) / stride) + 1
      : sourceRings;
    const joint = byId ? jointOf(stem, byId, opts.joints) : null, step = footStep(stem, opts.foot);
    if (step) {
      const { all, feet } = ringArcs(points, keptRings(points, stride), joint, stem, step), m = feet > 1 ? step.sides : 1;
      triangles += 2 * sides * (all.length - Math.max(1, feet) - (feet > 1 ? 1 : 0)) + 2 * sides * m * Math.max(0, feet - 1) + (feet > 1 ? sides * (m + 1) : 0);
    } else triangles += 2 * (rings + addedRings(points, keptRings(points, stride), joint).length - 1) * sides;

    const tipRadius = stem.radii[stem.radii.length - 1];
    if (tipRadius > 0.012 && !stem.openTip) triangles += sides;
    if (opts.plates) triangles += plateTriangles(stem, opts.plates);
  }

  return triangles;
}

/**
 * @param {Array} stems  from generateSkeleton()
 * @param {object} opts   { tileWorldSize } — world meters per bark tile repeat
 *                        { tileThin }     — that size on limbs up to 5 cm of radius, as a share of the trunk's (1); it
 *                                           grows to the full size at 15 cm: a bark's blocks and ridges shrink with the wood
 *                        { radialScale }  — LOD: scale ring vertex counts (min 3 sides)
 *                        { ringStride }   — LOD: keep every Nth cross-section
 *                        { joints }       — how stems grow out of each other (above): { least } the slightest stem's
 *                                           radius, { rings } extra ones a joint: 4 (2 on stems under twice that
 *                                           radius), 2, or 0: only forks
 *                        { foot }         — how finely a trunk's foot is drawn (above): 0 near, 1, 2 far; none: not at all
 *                        { bows }         — thick wood goes round its corners in bows (above): for a level one stands before
 *                        { plates }       — bark that stands off it in loose plates: { plan, rung, byHand } (bark-plates.js)
 */
export function buildBranchGeometry(stems, opts = {}) {
  const tileWorldSize = opts.tileWorldSize ?? 1.5, trunkR = trunkRadius(stems);
  const ringStride = Math.max(1, Math.round(opts.ringStride ?? 1));

  const positions = [];
  const normals = [];
  const uvs = [];
  const winds = [];
  const centers = []; // stem centerline per vertex → wind sway phase (matches foliage)
  const indices = [];
  const bared = stems.some((s) => s.wood) ? [] : null; // how much of the bark is gone, and the bare wood's own story (old-wood.js)
  let vertBase = 0;
  const byId = opts.joints ? new Map(stems.map((s) => [s.id, s])) : null, ends = new Map();
  const joins = opts.joints ? [] : null, laid = new Map(); // the bough's bark on its limbs; and how each stem's own lies on it

  const radial = new Vector3();
  const pos = new Vector3();
  const tan = new Vector3();
  const nrm = new Vector3();
  const bin = new Vector3();

  for (const stem of stems) {
    if (stem.wood) { vertBase += drawOldWood(stem, opts, { positions, normals, uvs, winds, centers, indices, bared, joins }, vertBase); continue; } // (old, twisted wood: old-wood.js)
    const { lobes, lobeDepth } = stem;
    const isTerminal = stem.level === stem.maxLevel;
    // Mobile near LOD: terminal twigs collapse to fixed low-poly prisms —
    // terminalSides (3 = triangular tube) + terminalRingStride (4 ⇒ most twigs
    // keep just base+tip, i.e. dead straight along their chord — which is also
    // what keeps the chord-hugging foliage-only cards attached to them).
    const seg = sidesOf(stem, opts, trunkR);
    const stride = (isTerminal && opts.terminalRingStride)
      ? Math.max(ringStride, Math.round(opts.terminalRingStride))
      : ringStride;
    // LOD ring decimation: keep every stride-th cross-section plus the tip,
    // so all LOD levels share identical stem endpoints (no silhouette pop).
    const way = wayOf(stem, opts);
    let points = way.points, radii = way.radii, stemWinds = way.winds ?? null;
    if (stride > 1 && points.length > 2) {
      const P = [], R = [], W = [];
      for (let i = 0; i < points.length - 1; i += stride) {
        P.push(points[i]); R.push(radii[i]);
        if (stemWinds) W.push(stemWinds[i]);
      }
      P.push(points[points.length - 1]); R.push(radii[radii.length - 1]);
      if (stemWinds) { W.push(stemWinds[stemWinds.length - 1]); stemWinds = W; }
      points = P; radii = R;
    }
    const joint = byId ? jointOf(stem, byId, opts.joints) : null, from = joint?.fork ? ends.get(stem.parentId) : null;
    const step = footStep(stem, opts.foot), arcs = joint || step ? ringArcs(way.points, keptRings(way.points, stride), joint, stem, step) : null;
    const feet = arcs && arcs.feet > 1 ? arcs.feet : 0, footSeg = feet ? seg * step.sides : seg; // the foot's rings have more sides
    if (arcs) for (const s of arcs.more) {
      // one ring more, on the line between its neighbours
      if (points === way.points) { points = [...points]; radii = [...radii]; stemWinds = stemWinds && [...stemWinds]; }
      let i = 0, a = 0, step = points[1].distanceTo(points[0]);
      while (a + step < s && i < points.length - 2) { a += step; i++; step = points[i + 1].distanceTo(points[i]); }
      const t = Math.min(1, (s - a) / Math.max(1e-9, step));
      points.splice(i + 1, 0, points[i].clone().lerp(points[i + 1], t)); radii.splice(i + 1, 0, radii[i] * (1 - t) + radii[i + 1] * t); stemWinds?.splice(i + 1, 0, stemWinds[i] * (1 - t) + stemWinds[i + 1] * t);
    }
    const rings = points.length;
    const sidesAt = (i) => (i < feet ? footSeg : seg), ringAt = [0]; // where each ring's vertices start; one more than its
    for (let i = 0; i < rings; i++) ringAt.push(ringAt[i] + sidesAt(i) + 1); // sides: the seam's is there twice (last == first around)

    // Rotation-minimizing frame (parallel transport) along the stem: a per-ring
    // (normal, binormal) that does NOT inherit the generator's phyllotaxy/split
    // twist, so bark furrows stay aligned instead of swirling diagonally at forks.
    const fN = [], fB = [];
    // (a stem that goes on from another's end turns from that one's direction into its own)
    const own = new Vector3(), tangent = (i, along) => { tangentAt(points, i, tan); if (from) tan.lerpVectors(from.tan, own.copy(tan), smooth(along / (1.7 * joint.R))).normalize(); };
    tangent(0, 0);
    if (from) nrm.copy(from.N).addScaledVector(tan, -from.N.dot(tan)); else nrm.crossVectors(tan, WORLD_UP);
    if (nrm.lengthSq() < 1e-6) nrm.crossVectors(tan, WORLD_X);
    nrm.normalize();
    bin.crossVectors(nrm, tan).normalize(); // B = N×T so (N,B) winding matches outward faces
    fN.push(nrm.clone()); fB.push(bin.clone());
    let along = 0;
    for (let i = 1; i < rings; i++) {
      tangent(i, along += points[i].distanceTo(points[i - 1]));
      nrm.copy(fN[i - 1]).addScaledVector(tan, -fN[i - 1].dot(tan)); // project onto new ring plane
      if (nrm.lengthSq() < 1e-8) {
        nrm.crossVectors(tan, WORLD_UP);
        if (nrm.lengthSq() < 1e-6) nrm.crossVectors(tan, WORLD_X);
      }
      nrm.normalize();
      bin.crossVectors(nrm, tan).normalize(); // B = N×T so (N,B) winding matches outward faces
      fN.push(nrm.clone()); fB.push(bin.clone());
    }

    // Per-stem CONSTANT integer wrap (from a representative radius above the base
    // flare) → furrows run straight up the whole stem and tile seamlessly around,
    // instead of converging into a radial fan where the trunk tapers. Baked into
    // UVs, so it exports cleanly to glTF/other engines.
    const refIdx = Math.min(rings - 1, Math.max(0, Math.floor(rings * 0.25)));
    const circumference = 2 * Math.PI * radii[refIdx], tile = tileWorldSize * (1 - (1 - (opts.tileThin ?? 1)) * (1 - smooth((radii[refIdx] - 0.05) / 0.1)));
    // EVEN texel density across every branch size, without stretch:
    //  - thick stems: integer wrap (perfectly seamless around, ~tile-sized texels)
    //  - thin stems (< 3/4 tile around): FRACTIONAL wrap — the twig samples a
    //    proportionally narrow strip of the bark tile, so density stays exactly
    //    uniform. Cost: a micro-seam (the strip's width) along one edge, invisible
    //    at twig scale. The old max(1,·) floor stretched twigs up to ~50:1.
    const wraps = circumference / tile;
    const uScale = from ? from.uScale : wraps >= 0.75 ? Math.max(1, Math.round(wraps)) : wraps;
    // V tiles by the true world width of one U tile → texels are EXACTLY square
    // on every stem (equals the tile's size on twigs, within integer-rounding of
    // it on thick stems), so no vertical stretch anywhere.
    const tileV = Math.max(0.02, circumference / uScale);
    // A stem that leaves the ground at a lean (a base split, a shrub's stems) meets it in a LEVEL cut: its first ring,
    // square to the lean, would lift its high side r·sin(lean) above the origin, and through the soil and its
    // neighbouring stems. Each of that ring's vertices slides along the stem to the origin's height instead.
    const baseTan = new Vector3();
    tangentAt(points, 0, baseTan);
    const levelBase = stem.level === 0 && Math.abs(points[0].y) < 0.02 && baseTan.y > 0.5 && baseTan.y < 0.9999;
    let vAlong = 0;
    let lastWind = 0.05;
    if (joins && stem.level < stem.maxLevel) laid.set(stem.id, { points, fN, fB, uScale, tileV, v: from?.v ?? 0 });
    const bough = joins && joint && !joint.fork ? boughBark(laid.get(stem.parentId), joint) : null;
    for (let i = 0; i < rings; i++) {
      if (i > 0) vAlong += points[i].distanceTo(points[i - 1]);
      const v = vAlong / tileV + (from?.v ?? 0);
      const axN = fN[i], axB = fB[i];
      // (its first ring is the one it goes on from; with fewer sides than that one it stands round it, not in it, or a gap would show between their corners)
      const r = from && i === 0 ? joint.R * (from.sides > seg ? 1 / Math.cos(Math.PI / seg) : 1) : radii[i];
      const collared = joint && !joint.fork && vAlong < joint.out + 5 * joint.r;

      // Wind weight: the skeleton's fork-continuous field (children inherit
      // the parent's weight where they attach); legacy formula as fallback.
      const alongFrac = i / (rings - 1);
      const levelFrac = stem.maxLevel > 0 ? stem.level / stem.maxLevel : 0;
      const wind = stemWinds
        ? stemWinds[i]
        : Math.min(1, 0.15 + 0.85 * (0.5 * levelFrac + 0.5 * levelFrac * alongFrac + 0.15 * alongFrac));
      lastWind = wind;

      const sides = sidesAt(i), footed = i < feet && vAlong < (stem.foot.sink ?? 0) + stem.foot.height * 1.4;
      // (the foot's further corners leave the trunk's flat sides gradually, or its upper edge would stand out from them)
      const round01 = footed && sides > seg ? smooth(1.6 * (1 - (vAlong - (stem.foot.sink ?? 0)) / stem.foot.height)) : 1;
      for (let j = 0; j <= sides; j++) {
        const theta = (j / sides) * Math.PI * 2;
        const cos = Math.cos(theta), sin = Math.sin(theta);
        // Ribbed cross-section for cacti (odd lobe counts recommended).
        const lobeMod = lobes > 0 ? 1 + lobeDepth * Math.cos(lobes * theta) : 1;
        let rr = r * lobeMod;

        radial.copy(axN).multiplyScalar(cos).addScaledVector(axB, sin);
        let past = 0;
        if (collared) { // how far this side of it has come out, in its own girths; widest there, and above and beneath
          const q = radial.dot(joint.up); past = (vAlong - joint.out) / joint.r - q * joint.cot;
          rr *= 1 + joint.more * (0.62 + 0.38 * q * q) * Math.exp(-Math.abs(past) / 0.6);
        }
        if (footed) rr *= footWidth(stem.foot, vAlong, theta, step.even);
        if (round01 < 1) { const side = (2 * Math.PI) / seg, flat = Math.cos(side / 2) / Math.cos((theta % side) - side / 2); rr *= flat + (1 - flat) * round01; }
        pos.copy(points[i]).addScaledVector(radial, rr);
        if (footed) { // its slope up the trunk and round it
          const h = stem.foot.height * 0.01, s = Math.max(vAlong, (stem.foot.sink ?? 0) + h), wide = (at, a) => footWidth(stem.foot, at, a, step.even), up = r * (wide(s + h, theta) - wide(s - h, theta)) / (2 * h);
          const round = r * (wide(vAlong, theta + 0.02) - wide(vAlong, theta - 0.02)) / 0.04 / rr;
          own.copy(axN).multiplyScalar(-sin).addScaledVector(axB, cos); tangentAt(points, i, tan);
          radial.addScaledVector(own, -round).addScaledVector(tan, -up).normalize();
        }
        if (collared) { // lit as the bough beside it
          own.subVectors(pos, joint.foot); own.addScaledVector(joint.axis, -own.dot(joint.axis));
          if (own.lengthSq() > 1e-12) radial.lerp(own.normalize(), 0.9 * Math.exp(-Math.max(0, past) / 0.8)).normalize();
        }
        if (levelBase && i === 0) pos.addScaledVector(baseTan, -(pos.y - points[0].y) / baseTan.y);

        positions.push(pos.x, pos.y, pos.z);
        normals.push(radial.x, radial.y, radial.z);
        uvs.push((j / sides) * uScale, v);
        bared?.push(0, 0.5, 0);
        winds.push(wind);
        centers.push(points[i].x, points[i].y, points[i].z);
        if (joins) { if (bough && collared) bough(pos, past, joins); else joins.push(0, 0, 0); }
      }
    }

    // Stitch quads between consecutive rings.
    for (let i = 0; i < rings - 1; i++) {
      const low = vertBase + ringAt[i], high = vertBase + ringAt[i + 1], fine = sidesAt(i) / sidesAt(i + 1);
      if (fine > 1) { // the foot's last ring under the trunk's first: a fan to each of the trunk's sides
        for (let j = 0; j < seg; j++) {
          for (let k = 0; k < fine; k++) indices.push(low + j * fine + k, high + j + (k * 2 >= fine ? 1 : 0), low + j * fine + k + 1);
          indices.push(high + j, high + j + 1, low + j * fine + Math.ceil(fine / 2));
        }
        continue;
      }
      for (let j = 0; j < sidesAt(i); j++) {
        const a = low + j;
        const b = a + 1;
        const c = high + j;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    if (byId) ends.set(stem.id, { sides: seg, tan: tangentAt(points, rings - 1, new Vector3()), N: fN[rings - 1], v: vAlong / tileV + (from?.v ?? 0), uScale });

    // Tip cap: seal the terminal ring when it ends at a real radius (editable
    // taper < 1, or a level that doesn't close to a point). Default trees taper
    // to ~0.002 so the threshold skips them and no cap tris are spent.
    //
    // The cap gets its OWN ring of vertices (duplicating the terminal cross-
    // section) with a FLAT outward-tangent normal and a PLANAR DISC uv projection
    // — NOT the side wall's circumferential U (0..uScale), which fanned to a point
    // smears the bark into a radial star. The disc uv radius is tipR/tileWorldSize
    // so cap texel density matches the walls; it's centred at tile (0.5, 0.5).
    let extraVerts = 0;
    const tipR = radii[rings - 1];
    if (tipR > 0.012 && !stem.openTip) {
      const tp = points[rings - 1];
      tangentAt(points, rings - 1, tan); // outward tip normal (the whole cap faces +tangent)
      const axN = fN[rings - 1], axB = fB[rings - 1];
      const capUVr = tipR / tileWorldSize;
      const capBase = vertBase + ringAt[rings]; // first cap-ring vertex index
      for (let j = 0; j <= seg; j++) {
        const theta = (j / seg) * Math.PI * 2;
        const cos = Math.cos(theta), sin = Math.sin(theta);
        const lobeMod = lobes > 0 ? 1 + lobeDepth * Math.cos(lobes * theta) : 1;
        const rr = tipR * lobeMod;
        radial.copy(axN).multiplyScalar(cos).addScaledVector(axB, sin);
        pos.copy(tp).addScaledVector(radial, rr);
        positions.push(pos.x, pos.y, pos.z);
        normals.push(tan.x, tan.y, tan.z);
        uvs.push(0.5 + capUVr * cos, 0.5 + capUVr * sin); bared?.push(0, 0.5, 0); joins?.push(0, 0, 0);
        winds.push(lastWind);
        centers.push(tp.x, tp.y, tp.z);
      }
      const centerIdx = capBase + (seg + 1);
      positions.push(tp.x, tp.y, tp.z);
      normals.push(tan.x, tan.y, tan.z);
      uvs.push(0.5, 0.5); bared?.push(0, 0.5, 0); joins?.push(0, 0, 0);
      winds.push(lastWind);
      centers.push(tp.x, tp.y, tp.z);
      // Ring verts wind CLOCKWISE around +tangent (radial spins N→B about −T), so
      // centre→ring[j+1]→ring[j] is CCW as seen from outside the tip → front face.
      for (let j = 0; j < seg; j++) indices.push(centerIdx, capBase + j + 1, capBase + j);
      extraVerts = (seg + 1) + 1;
    }

    vertBase += ringAt[rings] + extraVerts;
    if (opts.plates?.plan.has(stem.id)) vertBase += standPlates(stem, opts.plates, skinOf(positions, vertBase - ringAt[rings] - extraVerts, { points, fN, fB, ringAt, sidesAt, winds: stemWinds, wind: lastWind }), { positions, normals, uvs, winds, centers, indices, joins, bared }, vertBase);
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setAttribute('aWind', new BufferAttribute(new Float32Array(winds), 1));
  geo.setAttribute('aStemCenter', new BufferAttribute(new Float32Array(centers), 3));
  if (joins?.some((x) => x !== 0)) geo.setAttribute('aJoin', new BufferAttribute(new Float32Array(joins), 3));
  else geo.deleteAttribute('aJoin'); // (a geometry used again)
  if (bared) geo.setAttribute('aDead', new BufferAttribute(new Float32Array(bared), 3)); else geo.deleteAttribute('aDead');
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}
