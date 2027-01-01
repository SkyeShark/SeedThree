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
import { cornersWith, forkGirth, forkLine, jointOf, ringsWith, roundSkin, seamOf, Skin } from './wood-joints.js';

const WORLD_UP = new Vector3(0, 1, 0);
const WORLD_X = new Vector3(1, 0, 0);
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;

// Unit tangent of a polyline at index i (central difference in the interior).
function tangentAt(points, i, out) {
  const n = points.length;
  if (i === 0) out.copy(points[1]).sub(points[0]);
  else if (i === n - 1) out.copy(points[n - 1]).sub(points[n - 2]);
  else out.copy(points[i + 1]).sub(points[i - 1]);
  if (out.lengthSq() < 1e-10) out.set(0, 1, 0);
  return out.normalize();
}

// With opts.joints stems grow out of each other (wood-joints.js): where one goes on from another's end it starts on that one's last ring, where it leaves another's side its first rings follow the
// line in which the two meet. And there it wears the bough's bark: aJoin holds, for each vertex near the joint, the place in the bark tile where the bough's bark goes on over it, and how much of it
// shows (the bark material lets the one give way to the other along the plates of the bark, bark-layers.js).

/** Two rings with unlike many corners sewn together, a + b triangles: once round from the seam, the next one always from the ring that lies behind. */
function sew(indices, low, a, high, b) {
  for (let j = 0, k = 0; j < a || k < b;) if (k === b || (j < a && (j + 0.5) / a <= (k + 0.5) / b)) indices.push(low + j, high + k, low + ++j); else indices.push(low + j, high + k, high + ++k);
}

// ---- the foot of a trunk ---------------------------------------------------------
//
// Over its last metre a trunk spreads into its roots: slowly at first, steeply at the ground, and not evenly but in ribs,
// each toward its own root, with valleys between, and at the ground each rib runs out along its root (`run`) instead of ending in a rim.
// stem.foot (weber-penn.js footOf) says how: { height, spread, ribs, run, roots: [{ at, wide, much, high }],
// sink: how deep the plant stands in the ground, from where the height counts, folds: the furrows of a fluted trunk }. Drawn with rings of its own and, close by, with
// more sides than the trunk above, for a few hundred triangles; from afar evenly, for a few sides would make spurs of the ribs.

const FOOT = [
  { rings: [0.015, 0.05, 0.1, 0.19, 0.31, 0.47, 0.7, 1], sides: 4 },
  { rings: [0.1, 0.28, 0.58, 1], sides: 2 },
  { rings: [0.22, 0.55, 1], sides: 1, even: true },
];
const footStep = (stem, rung) => { if (!stem.foot || stem.level !== 0 || rung == null) return null; const f = FOOT[Math.min(rung, FOOT.length - 1)]; return f.sides > 3 && (stem.foot.girth ?? stem.radii[0]) < 0.25 ? { ...f, sides: 3 } : f; }; // (a thin trunk needs no more)

// A trunk is what one stands before, so its sides follow its girth, at every rung, whatever the budget leaves the limbs.
const trunkRadius = (stems) => stems.reduce((r, s) => (s.level === 0 ? Math.max(r, s.radii[0]) : r), 0);
function sidesOf(stem, opts, trunkR) {
  if (stem.level === stem.maxLevel && opts.terminalSides) return Math.max(3, Math.round(opts.terminalSides));
  const least = stem.level === 0 && opts.foot != null ? Math.round(Math.min(16, 6 + 26 * trunkR) * [1, 0.62, 0.45][Math.min(opts.foot, 2)]) : 3;
  return Math.max(3, least, Math.round(stem.radialSegments * (opts.radialScale ?? 1)));
}

/** How much wider than its trunk a foot is, `s` metres up the stem, toward `theta`; `even`: the same all round. A fluted trunk's (`folds`) reaches up as far as they do, its swell only over the lowest part (`low`). */
export function footWidth(foot, s, theta, even = false) {
  const above = Math.max(0, s - (foot.sink ?? 0)), tall = foot.height * (foot.low ?? 1), fall = (high) => { const t = 1 - above / (tall * high); return t > 0 ? t * t * Math.sqrt(t) : 0; };
  let rib = 0; const low = foot.run && !even ? Math.max(0, 1 - above / (0.26 * tall)) ** 2 * foot.run : 0;
  for (const root of foot.roots) {
    if (even) { rib += root.much * root.wide * 0.282 * fall(root.high); continue; } // (what they come to all round)
    let d = theta - root.at; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); d /= root.wide;
    if (d * d < 9) rib += root.much * (Math.exp(-d * d) * fall(root.high) + (low ? low * Math.exp(-d * d * 1.7) : 0));
  }
  let deep = 0; if (foot.folds && !even) for (const fold of foot.folds) {
    let d = theta - fold.at - fold.sway * Math.sin(above * fold.turn + fold.from); d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); d /= fold.wide;
    if (d * d < 9) deep += fold.deep * Math.exp(-(Math.abs(d) ** 1.5)) * smooth(1.7 * (1 - above / (foot.height * fold.high)));
  }
  return Math.max(0.45, 1 + foot.spread * ((1 - foot.ribs) * fall(1) + foot.ribs * 1.7 * rib) - deep);
}

// ---- how a level draws a stem ------------------------------------------------------

/** The sections a level keeps of a stem's way: every stride-th, and the last. */
function sectionsOf(way, stride) {
  const { points, radii, winds = null } = way, n = points.length; if (!(stride > 1 && n > 2)) return { points, radii, winds };
  const at = []; for (let i = 0; i < n - 1; i += stride) at.push(i); at.push(n - 1); return { points: at.map((i) => points[i]), radii: at.map((i) => radii[i]), winds: winds && at.map((i) => winds[i]) };
}
/** Where its rings are, metres along: those sections', a joint's (the first `slanted` of them cut to the line of the joint) and a foot's among them; how many `corners` each has; how many belong to the foot. */
function layOf(stem, points, seg, joint, from, step) {
  const kept = [0]; for (let i = 1; i < points.length; i++) kept.push(kept[i - 1] + points[i].distanceTo(points[i - 1]));
  let { arcs, slanted } = joint ? ringsWith(joint, kept) : { arcs: kept, slanted: 0 }, feet = 0;
  if (step) {
    const sink = stem.foot.sink ?? 0, high = stem.foot.height, more = []; for (const k of step.rings) { const s = sink + k * high; if (s > 0 && s < kept.at(-1) * 0.9 && ![...arcs, ...more].some((a) => a > 0 && Math.abs(a - s) < 0.03 * high)) more.push(s); }
    if (more.length) arcs = [...arcs, ...more].sort((a, b) => a - b); feet = arcs.filter((s) => s <= (sink + high) * 1.0001).length; if (feet < 2) feet = 0;
  }
  const corners = joint ? cornersWith(joint, arcs, seg, from) : arcs.map(() => seg); for (let i = 0; i < feet; i++) corners[i] = seg * step.sides; return { kept, arcs, slanted, corners, feet };
}
/** A place s metres along a line whose sections begin at `arcs`: [its section, the share of it]. */
const placeOn = (arcs, s) => { let i = 0; while (i < arcs.length - 2 && arcs[i + 1] < s) i++; return [i, Math.max(0, Math.min(1, (s - arcs[i]) / Math.max(1e-9, arcs[i + 1] - arcs[i])))]; };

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

/** A stem's skin as it has just been drawn (wood-joints.js), for what sits on it: at(s, turn) the place `s` metres up it and `turn` round it, { p, n: straight out, centre, wind }; turn(s, to) the angle at which it faces `to`. */
function seatOn(skin, winds, wind) {
  const N = new Vector3(), B = new Vector3();
  return {
    turn: (s, to) => { skin.frame(...placeOn(skin.arcs, s), N, B); return Math.atan2(to.dot(B), to.dot(N)); },
    at: (s, turn) => {
      const [i, t] = placeOn(skin.arcs, s), centre = skin.points[i].clone().lerp(skin.points[i + 1], t); skin.frame(i, t, N, B); const n = N.clone().multiplyScalar(Math.cos(turn)).addScaledVector(B, Math.sin(turn)).normalize();
      return { p: centre.clone().addScaledVector(n, skin.radius(s, turn, i)), n, centre, wind: winds ? lerp(winds[i], winds[i + 1], t) : wind };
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
  const byId = opts.joints ? new Map(stems.map((s) => [s.id, s])) : null, ends = new Map();

  for (const stem of stems) {
    if (stem.wood) { triangles += oldWoodTriangles(stem, opts); continue; } // (old, twisted wood: old-wood.js)
    const isTerminal = stem.level === stem.maxLevel;
    const sides = sidesOf(stem, opts, trunkR);
    const stride = (isTerminal && opts.terminalRingStride)
      ? Math.max(ringStride, Math.round(opts.terminalRingStride))
      : ringStride;
    const { points } = sectionsOf(wayOf(stem, opts), stride), step = footStep(stem, opts.foot);
    let joint = byId ? jointOf(stem, byId, opts.joints, footWidth) : null, end = sides; const from = joint?.fork ? ends.get(stem.parentId) : null; if (joint?.fork && !from) joint = null;
    if (step || joint) {
      const { corners } = layOf(stem, points, sides, joint, from, step); for (let i = 1; i < corners.length; i++) triangles += corners[i - 1] + corners[i]; end = corners.at(-1);
    } else triangles += 2 * (points.length - 1) * sides;
    if (byId) ends.set(stem.id, { sides: end });

    const tipRadius = stem.radii[stem.radii.length - 1];
    if (stem.shut) triangles += 2 * (sides - 2); else if (tipRadius > 0.012 && !stem.openTip) triangles += sides;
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
 *                        { drawn }        — a Map to be told, stem by stem, which vertices are its own and how it hangs on the wood it grew from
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
    const own0 = sectionsOf(wayOf(stem, opts), stride), step = footStep(stem, opts.foot); let { points, radii, winds: stemWinds } = own0;
    let joint = byId ? jointOf(stem, byId, opts.joints, footWidth) : null; const from = joint?.fork ? ends.get(stem.parentId) : null; if (joint?.fork && !from) joint = null; // (what it went on from is not drawn here)
    const lay = joint || step ? layOf(stem, points, seg, joint, from, step) : null, feet = lay?.feet ?? 0, ways = []; // (ways: a fork's rings, which way they face)
    const at = (list, s) => { const [i, t] = placeOn(lay.kept, s); return lerp(list[i], list[i + 1], t); }, line = (s, place) => { const [i, t] = placeOn(lay.kept, s); return t === 1 ? place.copy(own0.points[i + 1]) : place.copy(own0.points[i]).lerp(own0.points[i + 1], t); };
    if (lay) {
      points = lay.arcs.map((s) => line(s, new Vector3())); radii = lay.arcs.map((s) => at(own0.radii, s)); stemWinds = own0.winds && lay.arcs.map((s) => at(own0.winds, s));
      if (from) { // it leaves in the other's direction, as thick as that one
        const [i, t] = placeOn(lay.kept, joint.long), end = line(joint.long, new Vector3()), endWay = new Vector3().subVectors(own0.points[i + 1], own0.points[i]).normalize();
        lay.arcs.forEach((s, k) => { if (s >= joint.long) return; ways[k] = new Vector3(); forkLine(s, joint, own0.points[0], from.tan, end, endWay, points[k], ways[k]); radii[k] = s ? radii[k] + forkGirth(s, joint).more : joint.R; });
      }
    }
    const rings = points.length;
    const sidesAt = (i) => (lay ? lay.corners[i] : seg), ringAt = [0]; // where each ring's vertices start; one more than its
    for (let i = 0; i < rings; i++) ringAt.push(ringAt[i] + sidesAt(i) + 1); // sides: the seam's is there twice (last == first around)

    // Rotation-minimizing frame (parallel transport) along the stem: a per-ring
    // (normal, binormal) that does NOT inherit the generator's phyllotaxy/split
    // twist, so bark furrows stay aligned instead of swirling diagonally at forks.
    const fN = [], fB = [];
    const own = new Vector3(), tangent = (i) => (ways[i] ? tan.copy(ways[i]) : tangentAt(points, i, tan));
    tangent(0);
    if (from) nrm.copy(from.N).addScaledVector(tan, -from.N.dot(tan)); else nrm.crossVectors(tan, WORLD_UP);
    if (nrm.lengthSq() < 1e-6) nrm.crossVectors(tan, WORLD_X);
    nrm.normalize();
    bin.crossVectors(nrm, tan).normalize(); // B = N×T so (N,B) winding matches outward faces
    fN.push(nrm.clone()); fB.push(bin.clone());
    for (let i = 1; i < rings; i++) {
      tangent(i);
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
    const girth = joint ? at(own0.radii, joint.fork ? joint.long : joint.end) : radii[Math.min(rings - 1, Math.max(0, Math.floor(rings * 0.25)))]; // (past the joint)
    const circumference = 2 * Math.PI * girth, tile = tileWorldSize * (1 - (1 - (opts.tileThin ?? 1)) * (1 - smooth((girth - 0.05) / 0.1)));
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
    // Where each ring is along the stem, and where its bark is there. A stem that goes on from another's end starts at the scale the bark has there and comes to that of its own girth over the length of the fork.
    const arcs = lay ? lay.arcs : [0], V = [from?.v ?? 0]; if (!lay) for (let i = 1; i < rings; i++) arcs.push(arcs[i - 1] + points[i].distanceTo(points[i - 1]));
    for (let i = 0; i < rings; i++) V[i] = !from ? arcs[i] / tileV : !i ? V[0] : V[i - 1] + points[i].distanceTo(points[i - 1]) / (arcs[i] > joint.long * 1.001 ? tileV : lerp(from.tileV, Math.max(0.02, (Math.PI * (radii[i] + radii[i - 1])) / uScale), smooth((arcs[i] + arcs[i - 1]) / 2 / joint.long)));
    const way = (turn, s, to) => { const [i, t] = placeOn(arcs, s), a = turn * 2 * Math.PI, x = Math.cos(a), y = Math.sin(a), f = (k) => (1 - t) * fN[i][k] * x + t * fN[i + 1][k] * x + (1 - t) * fB[i][k] * y + t * fB[i + 1][k] * y; return to.set(f('x'), f('y'), f('z')).normalize(); };
    const seam = joint && !joint.fork ? seamOf({ joint, skin: laid.get(stem.parentId) ?? roundSkin(byId.get(stem.parentId)), corners: lay.corners, line, way, girth: (s) => at(own0.radii, s) }) : null, drawn = []; // (drawn: how far each corner lies out, for what hangs on it)
    let lastWind = 0.05;
    for (let i = 0; i < rings; i++) {
      const vAlong = arcs[i], v = V[i], r = radii[i];
      const axN = fN[i], axB = fB[i];
      if (seam?.[i]) { // a ring of the joint: each corner as far out as its side of the limb wants it
        drawn.push({ arcs: seam[i].map((c) => c.s), radii: seam[i].map((c) => c.far) }); lastWind = stemWinds ? stemWinds[i] : 0.5;
        for (let j = 0, n = seam[i].length; j <= n; j++) {
          const c = seam[i][j % n]; positions.push(c.p.x, c.p.y, c.p.z); normals.push(c.n.x, c.n.y, c.n.z); uvs.push((j / n) * uScale, c.s / tileV); joins.push(c.u, c.v, c.z);
          bared?.push(0, 0.5, 0); winds.push(c.wind ?? (own0.winds ? at(own0.winds, c.s) : lastWind)); centers.push(c.centre.x, c.centre.y, c.centre.z);
        }
        continue;
      }
      const out = []; drawn.push({ arcs: null, radii: out });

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
      const round01 = footed && sides > seg ? smooth(1.6 * (1 - (vAlong - (stem.foot.sink ?? 0)) / stem.foot.height)) : 1, fall = ways[i] ? forkGirth(vAlong, joint).fall : 0;
      for (let j = 0; j <= sides; j++) {
        const theta = (j / sides) * Math.PI * 2;
        const cos = Math.cos(theta), sin = Math.sin(theta);
        // Ribbed cross-section for cacti (odd lobe counts recommended).
        const lobeMod = lobes > 0 ? 1 + lobeDepth * Math.cos(lobes * theta) : 1;
        let rr = r * lobeMod;

        radial.copy(axN).multiplyScalar(cos).addScaledVector(axB, sin);
        if (footed) rr *= footWidth(stem.foot, vAlong, theta, step.even);
        if (round01 < 1) { const side = (2 * Math.PI) / seg, flat = Math.cos(side / 2) / Math.cos((theta % side) - side / 2); rr *= flat + (1 - flat) * round01; }
        pos.copy(points[i]).addScaledVector(radial, rr);
        if (footed) { // its slope up the trunk and round it
          const h = stem.foot.height * 0.01, s = Math.max(vAlong, (stem.foot.sink ?? 0) + h), wide = (at, a) => footWidth(stem.foot, at, a, step.even), up = r * (wide(s + h, theta) - wide(s - h, theta)) / (2 * h);
          const round = r * (wide(vAlong, theta + 0.02) - wide(vAlong, theta - 0.02)) / 0.04 / rr;
          own.copy(axN).multiplyScalar(-sin).addScaledVector(axB, cos); tangentAt(points, i, tan);
          radial.addScaledVector(own, -round).addScaledVector(tan, -up).normalize();
        }
        if (fall) radial.addScaledVector(ways[i], -fall).normalize(); // (a fork's slope into the limb)
        if (j < sides) out.push(rr);
        if (levelBase && i === 0) pos.addScaledVector(baseTan, -(pos.y - points[0].y) / baseTan.y);

        positions.push(pos.x, pos.y, pos.z);
        normals.push(radial.x, radial.y, radial.z);
        uvs.push((j / sides) * uScale, v);
        bared?.push(0, 0.5, 0);
        winds.push(wind);
        centers.push(points[i].x, points[i].y, points[i].z);
        joins?.push(0, 0, 0);
      }
    }
    const skin = (joins && stem.level < stem.maxLevel) || opts.plates?.plan.has(stem.id) ? new Skin({ points, arcs, N: fN, B: fB, rings: drawn, bark: { uScale, v: V }, winds: stemWinds }) : null; if (skin) laid.set(stem.id, skin);

    // Stitch quads between consecutive rings.
    for (let i = 0; i < rings - 1; i++) {
      const low = vertBase + ringAt[i], high = vertBase + ringAt[i + 1], fine = sidesAt(i) / sidesAt(i + 1);
      if (fine !== 1 && i !== feet - 1) { sew(indices, low, sidesAt(i), high, sidesAt(i + 1)); continue; } // where a limb has left the fork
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

    if (byId) ends.set(stem.id, { sides: sidesAt(rings - 1), tan: tangentAt(points, rings - 1, new Vector3()), N: fN[rings - 1], v: V[rings - 1], uScale, tileV });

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
    // A dead stick that lies there broken off at both ends (stem.shut) is shut at both, across the corners it has.
    if (stem.shut) for (let j = 1, far = vertBase + ringAt[rings - 1]; j < seg - 1; j++) indices.push(vertBase, vertBase + j, vertBase + j + 1, far, far + j + 1, far + j);
    else if (tipR > 0.012 && !stem.openTip) {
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

    opts.drawn?.set(stem.id, { first: vertBase, ringAt, slanted: lay?.slanted ?? 0, joint, skin, arcs, radii });
    vertBase += ringAt[rings] + extraVerts;
    if (opts.plates?.plan.has(stem.id)) vertBase += standPlates(stem, opts.plates, seatOn(skin, stemWinds, lastWind), { positions, normals, uvs, winds, centers, indices, joins, bared }, vertBase);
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
