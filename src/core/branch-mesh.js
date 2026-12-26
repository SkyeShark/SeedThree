// Turn a skeleton (list of stems) into a single merged BufferGeometry of tapered
// generalized cylinders — the Weber-Penn "cross-sections connected into a mesh"
// method. Not THREE.TubeGeometry (which can't taper).
//
// UVs: U wraps around the circumference with the seam vertex duplicated (so the
// bark texture tiles cleanly around the stem); V runs along the length. Both are
// scaled by world size so bark texel density stays roughly constant across the
// trunk and thin twigs. A per-vertex wind weight is baked for the wind shader.

import { BufferGeometry, BufferAttribute, Vector3 } from 'three/webgpu';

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
//     the bough beside it is, so that the two grow into each other.

const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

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
  return { fork: false, R, r, axis, foot, up, cot, out, more, marks: marks.map((k) => out + k * r) };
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

/**
 * Exact index-triangle count for buildBranchGeometry without allocating vertex
 * buffers. LOD budget solving calls this many times across radialScale's
 * quantized plateaus, then meshes only the selected result once.
 */
export function estimateBranchTriangles(stems, opts = {}) {
  const radialScale = opts.radialScale ?? 1;
  const ringStride = Math.max(1, Math.round(opts.ringStride ?? 1));
  let triangles = 0;
  const byId = opts.joints ? new Map(stems.map((s) => [s.id, s])) : null;

  for (const stem of stems) {
    const isTerminal = stem.level === stem.maxLevel;
    const sides = (isTerminal && opts.terminalSides)
      ? Math.max(3, Math.round(opts.terminalSides))
      : Math.max(3, Math.round(stem.radialSegments * radialScale));
    const stride = (isTerminal && opts.terminalRingStride)
      ? Math.max(ringStride, Math.round(opts.terminalRingStride))
      : ringStride;
    const sourceRings = stem.points.length;
    const rings = stride > 1 && sourceRings > 2
      ? Math.ceil((sourceRings - 1) / stride) + 1
      : sourceRings;
    const joint = byId ? jointOf(stem, byId, opts.joints) : null;
    triangles += 2 * (rings + addedRings(stem.points, keptRings(stem.points, stride), joint).length - 1) * sides;

    const tipRadius = stem.radii[stem.radii.length - 1];
    if (tipRadius > 0.012 && !stem.openTip) triangles += sides;
  }

  return triangles;
}

/**
 * @param {Array} stems  from generateSkeleton()
 * @param {object} opts   { tileWorldSize } — world meters per bark tile repeat
 *                        { radialScale }  — LOD: scale ring vertex counts (min 3 sides)
 *                        { ringStride }   — LOD: keep every Nth cross-section
 *                        { joints }       — how stems grow out of each other (above): { least } the slightest stem's
 *                                           radius, { rings } extra ones a joint: 4 (2 on stems under twice that
 *                                           radius), 2, or 0: only forks
 */
export function buildBranchGeometry(stems, opts = {}) {
  const tileWorldSize = opts.tileWorldSize ?? 1.5;
  const radialScale = opts.radialScale ?? 1;
  const ringStride = Math.max(1, Math.round(opts.ringStride ?? 1));

  const positions = [];
  const normals = [];
  const uvs = [];
  const winds = [];
  const centers = []; // stem centerline per vertex → wind sway phase (matches foliage)
  const indices = [];
  let vertBase = 0;
  const byId = opts.joints ? new Map(stems.map((s) => [s.id, s])) : null, ends = new Map();

  const radial = new Vector3();
  const pos = new Vector3();
  const tan = new Vector3();
  const nrm = new Vector3();
  const bin = new Vector3();

  for (const stem of stems) {
    const { lobes, lobeDepth } = stem;
    const isTerminal = stem.level === stem.maxLevel;
    // Mobile near LOD: terminal twigs collapse to fixed low-poly prisms —
    // terminalSides (3 = triangular tube) + terminalRingStride (4 ⇒ most twigs
    // keep just base+tip, i.e. dead straight along their chord — which is also
    // what keeps the chord-hugging foliage-only cards attached to them).
    const seg = (isTerminal && opts.terminalSides)
      ? Math.max(3, Math.round(opts.terminalSides))
      : Math.max(3, Math.round(stem.radialSegments * radialScale));
    const stride = (isTerminal && opts.terminalRingStride)
      ? Math.max(ringStride, Math.round(opts.terminalRingStride))
      : ringStride;
    // LOD ring decimation: keep every stride-th cross-section plus the tip,
    // so all LOD levels share identical stem endpoints (no silhouette pop).
    let points = stem.points, radii = stem.radii, stemWinds = stem.winds ?? null;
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
    if (joint) for (const s of addedRings(stem.points, keptRings(stem.points, stride), joint)) {
      // one ring more, on the line between its neighbours
      if (points === stem.points) { points = [...points]; radii = [...radii]; stemWinds = stemWinds && [...stemWinds]; }
      let i = 0, a = 0, step = points[1].distanceTo(points[0]);
      while (a + step < s && i < points.length - 2) { a += step; i++; step = points[i + 1].distanceTo(points[i]); }
      const t = Math.min(1, (s - a) / Math.max(1e-9, step));
      points.splice(i + 1, 0, points[i].clone().lerp(points[i + 1], t)); radii.splice(i + 1, 0, radii[i] * (1 - t) + radii[i + 1] * t); stemWinds?.splice(i + 1, 0, stemWinds[i] * (1 - t) + stemWinds[i + 1] * t);
    }
    const rings = points.length;
    const ringVerts = seg + 1; // duplicate seam vertex (last == first around)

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
    const circumference = 2 * Math.PI * radii[refIdx];
    // EVEN texel density across every branch size, without stretch:
    //  - thick stems: integer wrap (perfectly seamless around, ~tile-sized texels)
    //  - thin stems (< 3/4 tile around): FRACTIONAL wrap — the twig samples a
    //    proportionally narrow strip of the bark tile, so density stays exactly
    //    uniform. Cost: a micro-seam (the strip's width) along one edge, invisible
    //    at twig scale. The old max(1,·) floor stretched twigs up to ~50:1.
    const wraps = circumference / tileWorldSize;
    const uScale = from ? from.uScale : wraps >= 0.75 ? Math.max(1, Math.round(wraps)) : wraps;
    // V tiles by the true world width of one U tile → texels are EXACTLY square
    // on every stem (equals tileWorldSize on twigs, within integer-rounding of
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
    for (let i = 0; i < rings; i++) {
      if (i > 0) vAlong += points[i].distanceTo(points[i - 1]);
      const v = vAlong / tileV + (from?.v ?? 0);
      const axN = fN[i], axB = fB[i];
      const r = from && i === 0 ? joint.R : radii[i];
      const collared = joint && !joint.fork && vAlong < joint.out + 5 * joint.r;

      // Wind weight: the skeleton's fork-continuous field (children inherit
      // the parent's weight where they attach); legacy formula as fallback.
      const alongFrac = i / (rings - 1);
      const levelFrac = stem.maxLevel > 0 ? stem.level / stem.maxLevel : 0;
      const wind = stemWinds
        ? stemWinds[i]
        : Math.min(1, 0.15 + 0.85 * (0.5 * levelFrac + 0.5 * levelFrac * alongFrac + 0.15 * alongFrac));
      lastWind = wind;

      for (let j = 0; j <= seg; j++) {
        const theta = (j / seg) * Math.PI * 2;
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
        pos.copy(points[i]).addScaledVector(radial, rr);
        if (collared) { // lit as the bough beside it
          own.subVectors(pos, joint.foot); own.addScaledVector(joint.axis, -own.dot(joint.axis));
          if (own.lengthSq() > 1e-12) radial.lerp(own.normalize(), 0.9 * Math.exp(-Math.max(0, past) / 0.8)).normalize();
        }
        if (levelBase && i === 0) pos.addScaledVector(baseTan, -(pos.y - points[0].y) / baseTan.y);

        positions.push(pos.x, pos.y, pos.z);
        normals.push(radial.x, radial.y, radial.z);
        uvs.push((j / seg) * uScale, v);
        winds.push(wind);
        centers.push(points[i].x, points[i].y, points[i].z);
      }
    }

    // Stitch quads between consecutive rings.
    for (let i = 0; i < rings - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const a = vertBase + i * ringVerts + j;
        const b = a + 1;
        const c = a + ringVerts;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    if (byId) ends.set(stem.id, { tan: tangentAt(points, rings - 1, new Vector3()), N: fN[rings - 1], v: vAlong / tileV + (from?.v ?? 0), uScale });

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
      const capBase = vertBase + rings * ringVerts; // first cap-ring vertex index
      for (let j = 0; j <= seg; j++) {
        const theta = (j / seg) * Math.PI * 2;
        const cos = Math.cos(theta), sin = Math.sin(theta);
        const lobeMod = lobes > 0 ? 1 + lobeDepth * Math.cos(lobes * theta) : 1;
        const rr = tipR * lobeMod;
        radial.copy(axN).multiplyScalar(cos).addScaledVector(axB, sin);
        pos.copy(tp).addScaledVector(radial, rr);
        positions.push(pos.x, pos.y, pos.z);
        normals.push(tan.x, tan.y, tan.z);
        uvs.push(0.5 + capUVr * cos, 0.5 + capUVr * sin);
        winds.push(lastWind);
        centers.push(tp.x, tp.y, tp.z);
      }
      const centerIdx = capBase + (seg + 1);
      positions.push(tp.x, tp.y, tp.z);
      normals.push(tan.x, tan.y, tan.z);
      uvs.push(0.5, 0.5);
      winds.push(lastWind);
      centers.push(tp.x, tp.y, tp.z);
      // Ring verts wind CLOCKWISE around +tangent (radial spins N→B about −T), so
      // centre→ring[j+1]→ring[j] is CCW as seen from outside the tip → front face.
      for (let j = 0; j < seg; j++) indices.push(centerIdx, capBase + j + 1, capBase + j);
      extraVerts = (seg + 1) + 1;
    }

    vertBase += rings * ringVerts + extraVerts;
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setAttribute('aWind', new BufferAttribute(new Float32Array(winds), 1));
  geo.setAttribute('aStemCenter', new BufferAttribute(new Float32Array(centers), 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}
