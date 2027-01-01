// Joshua-tree / yucca foliage: every leaf is a blade of its own.
//
// A head is the end of a stout shoot, set all round with stiff leaves on the golden-angle spiral: young ones upright
// in the middle, older ones level at the rim. Below the last green leaf hang the leaves of earlier years, folded back
// against the stem, each lying over those that grew before it: the skirt.
//
// The skirt is why the leaves are single blades. A dead leaf is laid step by step (layLeaf): it runs back along the
// branch it hangs on, sinks a little with gravity, and every step is kept clear of ALL the wood near it. So a skirt
// follows a bend, spreads over a fork and falls free on the underside of a slanting arm, and no leaf has to be cut
// short or runs through a branch. The farther a leaf reaches from its base the more leaves lie beneath it, so its
// clearance grows along its length, like a shingle's.
//
// Two steps: planYuccaLeaves works out all leaves once per tree (no geometry), buildYuccaLeaves draws a rung of the
// LOD chain from that plan. Nearer rungs draw more, finer blades; farther ones draw an even subset of the SAME leaves,
// wider in return, so nothing moves at a switch. One merged mesh per rung: opaque, one material, one draw call.
//
// WIND. A blade carries the bark's own wind attributes (aWind = weight, aStemCenter = the point of the stem's centre
// line that sets the phase) and the bark's own function moves it, so a leaf cannot leave the branch it grows on. A
// dead leaf takes them at its tip from the wood its tip lies over: it bends with the branch beneath it.
//
// Leaf maps: an atlas of 16 columns, one leaf in each, in the leaf's own coordinates (u across, v from base to tip):
// 0-5 living, 6-10 freshly dead (straw), 11-15 weathered (grey). The mesh cuts the outline, there is no alpha.
//
// THREADS. The margins of many yuccas' leaves (soaptree, Mojave) split off in fibres that curl. Near by they are drawn too,
// each a narrow ribbon that leaves its leaf's edge and winds on; their colour is the last living column (`threads`).

import { Vector3, Quaternion, Color, Mesh, BufferGeometry, BufferAttribute, DoubleSide, MeshSSSNodeMaterial } from 'three/webgpu';
import { texture, uv, attribute, mix, vec2, vec3, uniform, float, varying, step, clamp, floor } from 'three/tsl';
import { barkWindPosition, instancedBarkWindPosition, inBake } from './wind.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 137.5 degrees, the phyllotaxis step
const RAD = Math.PI / 180;
const COLUMNS = 16, LIVE = [0, 6], STRAW = [6, 5], GREY = [11, 5]; // atlas: [first column, how many]
const GUTTER = 3.5 / 128;                                          // of a column: its edge texels are repeated there

const DEFAULTS = {
  leafLen: 0.5,          // how far the longest leaves reach from the shoot's axis (m)
  leafLenVar: 0.15,
  leavesPerHead: 260,
  headLength: 0.27,      // stretch of the shoot that carries green leaves (m)
  leafWidth: 0.047,      // of a leaf's length
  skirtPerMetre: 240,    // dead leaves per metre of a branch 20 cm thick (thicker wood carries more, thinner less)
  skirtReach: 1,         // 0..1: how far down the arms the dead leaves have stayed on
  skirtFoot: null,       // a yucca dressed to the ground: the skirt ends at this share of each stem's own height (0: nothing bare)
  fold: 0,               // how deep the gutter of a living leaf is near by, as a share of its width (broad leaves: 0.3)
  rungs: null,           // what a rung draws instead of RUNGS' numbers: [{}, { live, liveWide, dead, deadWide }, ...] (few broad leaves can't be thinned as many narrow ones)
  shag: 0,               // 0..1: how far the dead leaves stand off the stem: 0 folded down close, 1 a broad ragged skirt
  threads: null,         // { each, length, width, curl, runs }: fibres on a leaf, how long and wide (m), how far they wind (deg), in how many runs of four pieces
};

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---- the wood, for asking how far a point is from it -------------------------------------------------------------

/** All stems as pieces with a radius at both ends, and for every place on a stem the few pieces that are near it. */
export class Wood {
  constructor(stems, reach, radii = null) {                  // radii: Map stem -> its radii, where they differ from the skeleton's
    this.pieces = []; this.reach = reach;
    for (const stem of stems) {
      const R = radii?.get(stem) ?? stem.radii;
      for (let i = 0; i < stem.points.length - 1; i++) {
        const a = stem.points[i], b = stem.points[i + 1], x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l2 = x * x + y * y + z * z;
        if (l2 < 1e-10) continue;
        const l = Math.sqrt(l2);
        this.pieces.push({ a, x, y, z, l2, tx: x / l, ty: y / l, tz: z / l, ra: R[i], rb: R[i + 1], wa: stem.winds?.[i] ?? 0.5, wb: stem.winds?.[i + 1] ?? 0.5 });
      }
    }
    this.sd = 0; this.gx = 0; this.gy = 1; this.gz = 0; this.piece = null; this.t = 0;
  }

  near(p, reach = this.reach) {
    return this.pieces.filter((s) => {
      const t = Math.max(0, Math.min(1, ((p.x - s.a.x) * s.x + (p.y - s.a.y) * s.y + (p.z - s.a.z) * s.z) / s.l2));
      return Math.hypot(p.x - s.a.x - s.x * t, p.y - s.a.y - s.y * t, p.z - s.a.z - s.z * t) < reach + Math.max(s.ra, s.rb);
    });
  }

  /** Metres from a point to the nearest wood (negative inside); then gx gy gz: the way out of it, piece and t: where. */
  ask(px, py, pz, pieces = this.pieces) {
    let best = Infinity;
    for (const s of pieces) {
      const dx = px - s.a.x, dy = py - s.a.y, dz = pz - s.a.z;
      const t = Math.max(0, Math.min(1, (dx * s.x + dy * s.y + dz * s.z) / s.l2));
      const ex = dx - s.x * t, ey = dy - s.y * t, ez = dz - s.z * t, e = Math.sqrt(ex * ex + ey * ey + ez * ez);
      const d = e - (s.ra + (s.rb - s.ra) * t);
      if (d < best) { best = d; const k = e > 1e-6 ? 1 / e : 0; this.gx = ex * k; this.gy = ey * k; this.gz = ez * k; this.piece = s; this.t = t; }
    }
    this.sd = best;
    return best;
  }
}

/** The stem `back` metres from its tip: centre, direction (toward the tip), radius, wind weight, two ways across. */
const _q = new Quaternion(), _Y = new Vector3(0, 1, 0);
function placeOn(stem, back, out, radii = stem.radii) {
  const P = stem.points, O = stem.orients;
  let rest = back, i = P.length - 2;
  while (i > 0) { const l = P[i].distanceTo(P[i + 1]); if (rest <= l) break; rest -= l; i--; }
  const l = P[i].distanceTo(P[i + 1]) || 1e-6, f = Math.max(0, Math.min(1, 1 - rest / l));
  out.c.lerpVectors(P[i], P[i + 1], f);
  if (O) _q.copy(O[i]).slerp(O[i + 1], f); else _q.setFromUnitVectors(_Y, out.t.subVectors(P[i + 1], P[i]).normalize());
  out.t.set(0, 1, 0).applyQuaternion(_q); out.u.set(1, 0, 0).applyQuaternion(_q); out.v.set(0, 0, 1).applyQuaternion(_q);
  out.r = lerp(radii[i], radii[i + 1], f); out.w = stem.winds ? lerp(stem.winds[i], stem.winds[i + 1], f) : 0.5;
  return out;
}
const lengthOf = (stem) => { let l = 0; for (let i = 1; i < stem.points.length; i++) l += stem.points[i].distanceTo(stem.points[i - 1]); return l; };

/** Inside a green head the shoot narrows toward its tip, and the leaves' feet with it: how thick it is `back` metres down. */
const taper = (back, head) => lerp(0.42, 1, smooth(0, 1, back / Math.max(1e-6, head)));

// ---- the plan ----------------------------------------------------------------------------------------------------

export const PATH = 5;             // points along a leaf, at these shares of its length:
const LIVE_T = [0, 0.08, 0.25, 0.56, 1], DEAD_T = [0, 0.1, 0.4, 0.7, 1];     // (the first tenth: its foot on the shoot)
const ARCH = [0, 0.74, 0.95, 1];   // how much of its final angle a living leaf has reached in each of its four parts
const V = PATH * 6;                // per point: place (3), the way its face looks (3); then the values below
export const STRIDE = V + 14;
export const AT = { width: V, column: V + 1, next: V + 2, last: V + 3, base: V + 4, baseWind: V + 7, end: V + 8, endWind: V + 11, shade: V + 12, rnd: V + 13 };

/**
 * All leaves of one tree.
 * @param {Array} terminals  the stems that carry a head
 * @param {Array|null} stems  the whole skeleton (null: only the terminals)
 * @param {object} cfg  the species' foliage values (see DEFAULTS)
 * @param {Rng} rng
 * @param {Map|null} blooms  stem -> { clear }: a cluster stands on that head's tip; its leaves lean at least so many degrees away
 * @returns {{ data: Float32Array, live: number, count: number }}  living leaves first; every group in even spiral order
 */
export function planYuccaLeaves(terminals, stems, cfg, rng, blooms = null) {
  const c = { ...DEFAULTS, ...cfg }, all = stems?.length ? stems : terminals;
  if (!terminals.length) return { data: new Float32Array(0), live: 0, count: 0 };
  const slim = headRadii(terminals, c), wood = new Wood(all, c.leafLen * 1.15, slim), at = { c: new Vector3(), t: new Vector3(), u: new Vector3(), v: new Vector3(), r: 0, w: 0 };
  const total = new Map(all.map((s) => [s, lengthOf(s)]));
  const LIVING = c.threads ? [0, 5] : LIVE, dressed = c.skirtFoot != null, topOf = dressed ? stemTops(all) : null;
  const rows = [], path = new Float64Array(PATH * 3), face = new Float64Array(PATH * 3);
  const n = new Vector3(), dir = new Vector3(), want = new Vector3(), side = new Vector3(), p = new Vector3(), lift = new Vector3(), tip = new Vector3();

  const keep = (width, set, next, baseW, base, endW, end, shade) => {
    const row = new Float32Array(STRIDE), pick = rng.next(), of = ([first, many]) => first + Math.floor(pick * many);
    for (let i = 0; i < PATH; i++) for (let k = 0; k < 3; k++) { row[i * 6 + k] = path[i * 3 + k]; row[i * 6 + 3 + k] = face[i * 3 + k]; }
    row[AT.width] = width; row[AT.column] = of(set); row[AT.next] = of(next); row[AT.last] = of(GREY);
    row.set([base.x, base.y, base.z, baseW, end.x, end.y, end.z, endW], AT.base); row[AT.shade] = shade; row[AT.rnd] = rng.next();
    rows.push(row);
  };
  /** Turns the faces of the leaf in `path` toward `outward(i, out)`, then about the leaf by `roll`. */
  const turnFaces = (outward, roll) => {
    let px = 0, py = 1, pz = 0;
    for (let i = 0; i < PATH; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(PATH - 1, i + 1) * 3;
      dir.set(path[b] - path[a], path[b + 1] - path[a + 1], path[b + 2] - path[a + 2]).normalize();
      outward(i, want); want.addScaledVector(dir, -want.dot(dir));
      if (want.lengthSq() < 1e-6) want.set(px, py, pz).addScaledVector(dir, -(px * dir.x + py * dir.y + pz * dir.z));
      want.normalize();
      if (i && want.x * px + want.y * py + want.z * pz < 0) want.negate();
      px = want.x; py = want.y; pz = want.z;
      want.applyAxisAngle(dir, roll); face[i * 3] = want.x; face[i * 3 + 1] = want.y; face[i * 3 + 2] = want.z;
    }
  };

  // ---- green heads
  const headOf = new Map();
  for (const stem of terminals) {
    const head = Math.min(c.headLength, (total.get(stem) ?? lengthOf(stem)) * 0.85), size = 1 + rng.vary(0, c.leafLenVar * 0.6), clear = blooms?.get(stem)?.clear ?? 0;
    headOf.set(stem, head);
    const many = Math.max(8, Math.round(c.leavesPerHead * (0.3 + 0.7 * head / c.headLength))), near = wood.near(placeOn(stem, head * 0.5, at).c, c.leafLen * 1.4), turn = rng.range(0, Math.PI * 2);
    for (let k = 0; k < many; k++) {
      const s = (k + 0.5) / many;                                       // 0 at the very tip, 1 at the lowest green leaf
      placeOn(stem, Math.pow(s, 0.94) * head, at, slim.get(stem));
      const az = turn + k * GOLDEN + rng.vary(0, 0.12), ca = Math.cos(az), sa = Math.sin(az);
      n.set(at.u.x * ca + at.v.x * sa, at.u.y * ca + at.v.y * sa, at.u.z * ca + at.v.z * sa);
      const dome = Math.min(1, s / 0.13), up = Math.sqrt(Math.max(0, 1 - dome * dome));   // the first ones stand on the dome that closes the shoot
      const droop = 100 + 16 * smooth(0.82, 1, s);
      // (as many leaves to every piece of the sphere they reach out to: from any side a head is evenly full)
      const even = Math.acos(1 - s * (1 - Math.cos(droop * RAD))) / RAD;
      let lean = lerp(lerp(4, droop, s), even, 0.6) + rng.vary(0, 5 + 5 * smooth(0.7, 1, s));
      if (clear) lean = Math.max(lean, lerp(clear, droop, Math.pow(s, 1.05)) + rng.vary(0, 3));
      const L = c.leafLen * 0.97 * size * lerp(0.62, 1, smooth(0, 0.16, s)) * (1 + rng.vary(0, c.leafLenVar)) * lerp(1, 0.86, smooth(0.8, 1, s));
      const bow = (lerp(-3, 9, s) + rng.vary(0, 4)) * RAD / 2;
      // Its broad base lies on the shoot; from there it rises along the shoot and arches out to its own angle, so from
      // the side the leaves in front close over the wood, however level they end.
      p.copy(at.c).addScaledVector(n, at.r * dome * 0.82).addScaledVector(at.t, up * at.r * 0.85);
      side.crossVectors(at.t, n).normalize();
      for (let i = 0; i < PATH; i++) {
        path[i * 3] = p.x; path[i * 3 + 1] = p.y; path[i * 3 + 2] = p.z;
        if (i === PATH - 1) break;
        const a = Math.max(Math.min(lean, 18), lerp(18, lean, i === 1 ? lerp(ARCH[1], 0.5, smooth(0.7, 1, s)) : ARCH[i])) * RAD;
        if (i < 3 || lean > 60) lift.copy(at.t).multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a)); else { lift.applyAxisAngle(side, bow); lift.y -= 0.012; }
        lift.normalize(); p.addScaledVector(lift, L * (LIVE_T[i + 1] - LIVE_T[i]));
        if (i > 0 && wood.ask(p.x, p.y, p.z, near) < 0.02) {             // a stiff leaf that meets another branch leans aside
          const push = 0.02 - wood.sd; p.x += wood.gx * push; p.y += wood.gy * push; p.z += wood.gz * push;
          lift.set(p.x - path[i * 3], p.y - path[i * 3 + 1], p.z - path[i * 3 + 2]).normalize();
        }
      }
      turnFaces((i, o) => o.copy(at.t).addScaledVector(n, -0.25), rng.vary(0, 0.22));      // its hollow side looks to the shoot's axis
      const dying = s > 0.93 && rng.next() < 0.45;
      keep(L * c.leafWidth * (1 + rng.vary(0, 0.14)), dying ? STRAW : LIVING, dying ? GREY : STRAW, at.w, at.c, at.w, at.c, lerp(1, 0.72, smooth(0.45, 1, s)));
    }
  }
  const live = rows.length;

  // ---- dead leaves
  const reachGreen = greenBelow(terminals, total);
  const topY = Math.max(...terminals.map((s) => s.points[s.points.length - 1].y));
  const sapling = terminals.every((s) => s.level === 0);     // a plant that has not forked yet is dressed nearly to the ground
  for (const stem of all) {
    const len = total.get(stem), head = headOf.get(stem) ?? 0, green = reachGreen(stem);
    let end = len;                                            // (the trunk is bare below its crown)
    const trunk = stem.level === 0 && !sapling && !dressed, bare = dressed ? topOf.get(stem) * c.skirtFoot * rng.range(0.6, 1.3) : 0;
    if (trunk) end = (stem.children?.length ?? 0) >= 2 || headOf.has(stem) ? Math.min(len, head + TRUNK_SKIRT) : 0;
    if (!(c.skirtPerMetre > 0)) continue;
    const turn = rng.range(0, Math.PI * 2);
    let near = null, nearAt = -1, back = Math.max(0, head - 0.1); placeOn(stem, back, at, slim.get(stem));      // (the newest dead ones stand among the lowest green ones)
    for (let k = 0; ; k++) {
      const far = Math.max(0, (Number.isFinite(green) ? green : 1.5) + back - head);          // metres below the green
      back += 1 / (c.skirtPerMetre * Math.max(0.7, Math.min(2.2, at.r / 0.1)) * lerp(1.7, 1, smooth(0, 0.5, far)));
      if (back >= end) break;
      placeOn(stem, back, at, slim.get(stem));
      if (dressed ? at.c.y < Math.max(0.03, bare) : sapling && at.c.y < topY * 0.3) break;
      if (trunk && rng.next() < smooth(0.1, 1, (back - head) / TRUNK_SKIRT)) continue;
      if (c.skirtReach < 1 && far > fallen(c) && rng.next() < 0.93) continue;
      const cell = Math.floor(back / 0.12); if (cell !== nearAt) { near = wood.near(at.c); nearAt = cell; }
      const az = turn + k * GOLDEN + rng.vary(0, 0.3), ca = Math.cos(az), sa = Math.sin(az);
      n.set(at.u.x * ca + at.v.x * sa, at.u.y * ca + at.v.y * sa, at.u.z * ca + at.v.z * sa);
      const old = smooth(0.25, 1.6, far), torn = rng.next() < lerp(0.05, 0.28, old), shaggy = Math.pow(rng.next(), 3);
      const L = c.leafLen * 0.8 * lerp(1, 0.78, old) * lerp(1, 0.72, smooth(1.4, 4, far)) * (1 + rng.vary(0, c.leafLenVar)) * (torn ? rng.range(0.45, 0.8) : 1);
      const knee = 1 - smooth(0.02, 0.24, far);                // the newest ones still stand off in a knee, the rest lie on the stem
      p.copy(at.c).addScaledVector(n, at.r * 0.88);            // (it comes out of the bark: no blunt end lies on it)
      let deep = wood.ask(p.x, p.y, p.z, near);
      if (deep < -0.02 - at.r * 0.12) {                        // at a fork an arm begins inside its neighbour: the leaf stands where it comes out
        const from = tip.copy(p);
        for (let i = 0; i < 4 && deep < 0; i++) { p.x += wood.gx * (0.002 - deep); p.y += wood.gy * (0.002 - deep); p.z += wood.gz * (0.002 - deep); deep = wood.ask(p.x, p.y, p.z, near); }
        if (deep < 0 || from.distanceTo(p) > at.r * 0.95) continue;
        n.set(wood.gx, wood.gy, wood.gz); p.addScaledVector(n, -at.r * 0.1);
      }
      dir.copy(at.t).multiplyScalar(lerp(-1, 0.25, knee * 0.8)).addScaledVector(n, lerp(rng.range(0.08, 0.36) * lerp(1, 0.4, old) + shaggy * 0.35, 1, knee)).addScaledVector(side.crossVectors(at.t, n), rng.vary(0, 0.16) + rng.vary(0, 0.4) * shaggy).normalize();
      layLeaf(wood, near, p, dir, L, path, { first: 0.006 + 0.012 * rng.next(), more: (0.05 + 0.09 * rng.next() + 0.10 * shaggy + 0.2 * (1 - smooth(0.05, 0.7 + 0.8 * c.shag, far))) * lerp(1, 0.8, old) * (1 + 1.7 * c.shag * rng.next()), heavy: lerp(0.24, 0.42, old) + 0.25 * shaggy, stiff: lerp(1.5, 0.8, knee) });
      const e = (PATH - 1) * 3; wood.ask(path[e], path[e + 1], path[e + 2], near);
      const s = wood.piece, tipWind = lerp(s.wa, s.wb, wood.t); tip.set(s.a.x + s.x * wood.t, s.a.y + s.y * wood.t, s.a.z + s.z * wood.t);
      turnFaces((i, o) => { wood.ask(path[i * 3], path[i * 3 + 1], path[i * 3 + 2], near); o.set(wood.gx, wood.gy, wood.gz); }, rng.vary(0, lerp(0.35, 0.6, old)) + shaggy * rng.vary(0, 0.8));
      const grey = rng.next() < smooth(0.22, 1.15, far + rng.vary(0, 0.25));
      // (a torn leaf is marked by a negative width)
      keep((torn ? -1 : 1) * c.leafLen * 0.8 * c.leafWidth * lerp(1.05, 0.95, old) * (1 + rng.vary(0, 0.2)), grey ? GREY : STRAW, GREY, at.w, at.c, tipWind, tip, lerp(1, 0.9, old));
    }
  }
  const laid = rows.length;
  if (c.threads) for (const [i, run] of planThreads(rows.slice(0, live), c.threads, rng).entries()) { run[AT.rnd] = (i * 0.618034) % 1; rows.push(run); }
  const data = new Float32Array(rows.length * STRIDE);
  rows.forEach((r, i) => data.set(r, i * STRIDE));
  return { data, live, fallen: laid, count: rows.length, fold: c.fold, rungs: c.rungs, coils: c.threads?.runs > 1 }; // (the threads come last)
}

/** The height each stem's own top reaches: the highest point of what grows on from it. */
function stemTops(stems) {
  const known = new Map(), of = (s) => { if (known.has(s)) return known.get(s); let y = s.points[s.points.length - 1].y; for (const k of s.children ?? []) y = Math.max(y, of(k)); known.set(s, y); return y; };
  for (const s of stems) of(s);
  return known;
}

/** The fibres that curl off the living leaves' margins, as rows like a leaf's; a long one is several rows, end to end. */
function planThreads(leaves, { each = 2, length = 0.1, width = 0.0012, curl = 260, runs = 1, column = 5 }, rng) {
  const out = [], p = new Vector3(), d = new Vector3(), f = new Vector3(), s = new Vector3(), axis = new Vector3(), q = new Quaternion(), twist = new Quaternion();
  for (const D of leaves) {
    if (D[AT.column] >= 6) continue;                         // (a dying leaf has lost them)
    const many = Math.floor(each * rng.range(0.3, 1.7) + rng.next()), long = Math.hypot(D[24] - D[0], D[25] - D[1], D[26] - D[2]);
    for (let k = 0; k < many; k++) {
      const t = 0.08 + 0.72 * rng.next() ** 1.4, side = rng.next() < 0.5 ? -1 : 1; let i = 0; while (i < PATH - 2 && LIVE_T[i + 1] < t) i++;
      const g = (t - LIVE_T[i]) / (LIVE_T[i + 1] - LIVE_T[i]), a = i * 6, b = a + 6; p.set(lerp(D[a], D[b], g), lerp(D[a + 1], D[b + 1], g), lerp(D[a + 2], D[b + 2], g));
      d.set(D[b] - D[a], D[b + 1] - D[a + 1], D[b + 2] - D[a + 2]).normalize(); f.set(D[a + 3], D[a + 4], D[a + 5]); s.crossVectors(f, d).multiplyScalar(side);
      p.addScaledVector(s, Math.abs(D[AT.width]) * 0.47);
      // it peels off forward and outward, and winds about a line that lies more or less across it
      axis.copy(f).multiplyScalar(rng.vary(0, 1)).addScaledVector(d, rng.vary(0, 0.7)).addScaledVector(s, rng.vary(0, 0.5)); if (axis.lengthSq() < 0.05) axis.copy(f); axis.normalize();
      d.multiplyScalar(rng.range(0.4, 1)).addScaledVector(s, rng.range(0.25, 0.9)).addScaledVector(f, rng.vary(0, 0.5)).normalize();
      const L = Math.min(length * rng.range(0.4, 1.5), long * 0.5), steps = runs * (PATH - 1), h = L / steps, wound = (curl * rng.range(0.35, 1.5) * RAD) / steps, w = width * rng.range(0.7, 1.25), roll = rng.range(0, Math.PI);
      for (let r = 0, n = 0; r < runs; r++) {
        const row = new Float32Array(STRIDE);
        for (let j = 0; j < PATH; j++) {
          if (j) { q.setFromAxisAngle(axis, wound * (0.7 + (0.6 * n) / steps)); d.applyQuaternion(q); axis.applyQuaternion(twist.setFromAxisAngle(d, 0.12)); p.addScaledVector(d, h); n++; }
          f.crossVectors(d, axis).normalize().applyAxisAngle(d, roll); row.set([p.x, p.y, p.z, f.x, f.y, f.z], j * 6);
        }
        row[AT.width] = w * (1 - 0.35 * (r / runs)); row[AT.column] = row[AT.next] = row[AT.last] = column; row[AT.shade] = lerp(0.75, 1, t);
        for (let j = 0; j < 8; j++) row[AT.base + j] = D[AT.base + j];
        out.push(row);
      }
    }
  }
  return out;
}

const TRUNK_SKIRT = 0.55;  // so far below its first fork the trunk still carries some (m)
const fallen = (c) => 0.35 + c.skirtReach * 5; // skirtReach < 1: farther than this below the green the dead leaves have fallen (m)

/** stem -> metres along the wood from its tip to the nearest green leaf. */
function greenBelow(terminals, total) {
  const heads = new Set(terminals), known = new Map();
  const from = (stem) => {
    if (known.has(stem)) return known.get(stem);
    let d = heads.has(stem) ? 0 : Infinity;
    if (d) for (const ch of stem.children ?? []) d = Math.min(d, from(ch) + (total.get(ch) ?? lengthOf(ch)));
    known.set(stem, d);
    return d;
  };
  return from;
}

/** (stem, metres from its tip) -> 0..1: how much of the bark lies under dead leaves there; 2: under living ones. */
export function skirtCover(terminals, stems, cfg = {}) {
  const c = { ...DEFAULTS, ...cfg }, heads = new Set(terminals), sapling = terminals.length > 0 && terminals.every((s) => s.level === 0), len = new Map(stems.map((s) => [s, lengthOf(s)]));
  const tops = c.skirtFoot != null ? stemTops(stems) : null, topY = terminals.length ? Math.max(...terminals.map((s) => s.points[s.points.length - 1].y)) : 1, at = { c: new Vector3(), t: new Vector3(), u: new Vector3(), v: new Vector3(), r: 0, w: 0 };
  const green = greenBelow(terminals, len);
  return (stem, back) => {
    if (heads.has(stem) && back < Math.min(c.headLength, len.get(stem) * 0.85) * 0.96) return 2;
    if (!(c.skirtPerMetre > 0) || (c.skirtReach < 1 && green(stem) + back - (heads.has(stem) ? c.headLength : 0) > fallen(c) + 0.15)) return 0;
    if (tops) { const top = tops.get(stem); return smooth(top * c.skirtFoot * 0.45, top * c.skirtFoot * 1.1 + 0.02, placeOn(stem, Math.min(back, len.get(stem) * 0.999), at).c.y); }
    if (stem.level > 0) return 1;
    if (sapling) return smooth(topY * 0.22, topY * 0.36, placeOn(stem, Math.min(back, len.get(stem) * 0.999), at).c.y);
    if (!heads.has(stem) && (stem.children?.length ?? 0) < 2) return 0;
    return 1 - smooth(0.2, 1.25, (back - (heads.has(stem) ? c.headLength : 0)) / TRUNK_SKIRT);
  };
}

/** (stem, metres from its tip) -> how thick the bark is there, as a share of the skeleton's radius: heads narrow to their tips. */
export function shootTaper(terminals, stems, cfg = {}) {
  const c = { ...DEFAULTS, ...cfg }, heads = new Map(terminals.map((s) => [s, Math.min(c.headLength, lengthOf(s) * 0.85)]));
  return (stem, back) => (heads.has(stem) ? taper(back, heads.get(stem)) : 1);
}
/** The same as radii: Map head-bearing stem -> the radii of its bark at its points. */
export function headRadii(terminals, cfg = {}) {
  const thin = shootTaper(terminals, null, cfg);
  return new Map(terminals.map((stem) => { let back = 0; const R = stem.radii.slice(); for (let i = R.length - 1; i >= 0; i--) { if (i < R.length - 1) back += stem.points[i].distanceTo(stem.points[i + 1]); R[i] *= thin(stem, back); } return [stem, R]; }));
}

/** Lays one dead leaf from `p`, ten steps along the wood, and writes PATH points of it. */
const _d = new Vector3(), _w = new Vector3();
function layLeaf(wood, near, p, dir, L, path, { first, more, heavy, stiff }) {
  const steps = 10, h = L / steps;
  let row = 1;
  _d.copy(dir); path[0] = p.x; path[1] = p.y; path[2] = p.z;
  let x = p.x, y = p.y, z = p.z;
  for (let i = 1; i <= steps; i++) {
    wood.ask(x, y, z, near);
    const s = wood.piece;                               // back along whatever wood lies beneath, down, and on as it goes
    _w.set(-s.tx, -s.ty - heavy, -s.tz).addScaledVector(_d, stiff); _d.copy(_w).normalize();
    x += _d.x * h; y += _d.y * h; z += _d.z * h;
    const clear = first * Math.min(1, i / 5) + more * L * (i / steps);   // it lifts off gradually, like a shingle
    for (let k = 0; k < 3; k++) {                       // out of one branch may be into its neighbour: look again
      if (wood.ask(x, y, z, near) >= clear) break;
      const push = clear - wood.sd; x += wood.gx * push; y += wood.gy * push; z += wood.gz * push;
      const into = _d.x * wood.gx + _d.y * wood.gy + _d.z * wood.gz;
      if (into < 0) { _d.x -= wood.gx * into; _d.y -= wood.gy * into; _d.z -= wood.gz * into; if (_d.lengthSq() < 1e-6) _d.set(wood.gx, wood.gy, wood.gz); _d.normalize(); }
    }
    if (i % 3 === 1) { path[row * 3] = x; path[row * 3 + 1] = y; path[row * 3 + 2] = z; row++; }   // DEAD_T
  }
  // Between two points a leaf runs straight: over a sharp bend that line may still graze the bark, so lift its far end.
  for (let i = 0; i < PATH - 1; i++) for (const f of i ? [0.5] : []) {
    const a = i * 3, b = a + 3, d = wood.ask(lerp(path[a], path[b], f), lerp(path[a + 1], path[b + 1], f), lerp(path[a + 2], path[b + 2], f), near);
    if (d < 0.003) { const push = (0.003 - d) / f; path[b] += wood.gx * push; path[b + 1] += wood.gy * push; path[b + 2] += wood.gz * push; }
  }
}

/**
 * Where snow comes to rest on the plant (snow.js, snowSeats): a cushion in the bowl of every head, held up by its leaves,
 * and the upper side of every arm on its skirt. Points on those surfaces, about a centimetre and a half apart.
 */
export function snowSeats(terminals, stems, cfg = {}) {
  const c = { ...DEFAULTS, ...cfg }, out = [], up = new Vector3(0, 1, 0), a = new Vector3(), n = new Vector3(), u = new Vector3(), v = new Vector3(), p = new Vector3(), q = new Vector3();
  const L = c.leafLen * 0.97;
  for (const stem of terminals) {
    const P = stem.points, tip = P[P.length - 1]; a.subVectors(tip, P[P.length - 2]).normalize();
    if (a.y < -0.35) continue;                                 // a head that hangs holds none
    const R = L * (0.36 + 0.2 * Math.max(0, a.y)), many = Math.round(Math.PI * R * R / 2.2e-4);
    n.copy(a).multiplyScalar(0.3).add(up).normalize(); u.crossVectors(n, Math.abs(n.x) > 0.8 ? up : q.set(1, 0, 0)).normalize(); v.crossVectors(n, u);
    p.copy(a).addScaledVector(up, 0.9).normalize().multiplyScalar(L * 0.36).add(tip);
    // no two caps alike: each has its own height, an uneven rim and a hollow or two
    const own = (k) => { const s = Math.sin(tip.x * 127.1 + tip.y * 311.7 + tip.z * 74.7 + k * 19.19) * 43758.5453; return s - Math.floor(s); }, one = own(1) * Math.PI * 2, two = own(2) * Math.PI * 2, tall = 0.82 + 0.36 * own(3);
    for (let k = 0; k < many; k++) {
      const f = Math.sqrt((k + 0.5) / many), g = k * GOLDEN, r = f * R * (1 + 0.12 * Math.sin(2 * g + one) + 0.08 * Math.sin(3 * g + two));
      q.copy(p).addScaledVector(u, r * Math.cos(g)).addScaledVector(v, r * Math.sin(g)).addScaledVector(n, R * (0.09 * Math.sin(4.3 * f + one) * Math.cos(g + two) * f - 0.42 * tall * f * f)); out.push(q.x, q.y, q.z);
    }
  }
  const heads = new Set(terminals);
  for (const stem of stems) {
    if (stem.level === 0 && (stem.children?.length ?? 0) < 2) continue;
    const P = stem.points, last = heads.has(stem) ? c.headLength * 0.7 : 0; let left = lengthOf(stem);
    for (let i = 0; i < P.length - 1; i++) {
      const l = P[i].distanceTo(P[i + 1]); a.subVectors(P[i + 1], P[i]).normalize();
      if (Math.abs(a.y) < 0.86) {
        u.copy(up).addScaledVector(a, -a.y).normalize(); v.crossVectors(a, u);
        for (let s = 0.007; s < l && left - s > last; s += 0.014) {
          const r = lerp(stem.radii[i], stem.radii[i + 1], s / l) + 0.045;
          for (let w = -0.8; w <= 0.8; w += 0.014 / r) { q.copy(P[i]).addScaledVector(a, s).addScaledVector(u, r * Math.cos(w)).addScaledVector(v, r * Math.sin(w)); out.push(q.x, q.y, q.z); }
        }
      }
      left -= l;
    }
  }
  return new Float32Array(out);
}

// ---- the mesh ----------------------------------------------------------------------------------------------------

// What a rung draws: the share of living / dead leaves, how much wider they are for it, and the rows along a leaf: of a
// living one, if it is straight and if it arches; a dead one gets a row only where it bends by more than deadBend metres: a straight one costs three triangles near by, one
// folded over a fork seven; in the distance every leaf is a single triangle.
const RUNGS = [
  { live: 1, liveWide: 1, liveRows: [[0, 1, 3], [0, 1, 2, 3]], dead: 1, deadWide: 1, deadBend: 0.008, thread: 1 },
  { live: 0.48, liveWide: 1.66, liveRows: [[0, 3], [0, 2]], dead: 0.42, deadWide: 1.8, deadBend: 0.03, thread: 0 },
  { live: 0.42, liveWide: 1.95, liveRows: [[0], [0]], dead: 0.24, deadWide: 2.4, deadBend: Infinity, thread: 0 },
];
/** Whether a living leaf is off the straight line between its foot's end and its last row by more than a centimetre. */
function arches(D, o) {
  let s = 0; const f = (LIVE_T[2] - LIVE_T[1]) / (LIVE_T[3] - LIVE_T[1]);
  for (let k = 0; k < 3; k++) s += (lerp(D[o + 6 + k], D[o + 18 + k], f) - D[o + 12 + k]) ** 2;
  return s > 1e-4;
}

/** The rows a leaf's mesh needs so that it stays within `bend` metres of its path (always 0; the tip comes by itself). */
function rowsFor(D, o, bend) {
  const rows = [0], off = (a, i, b) => { let s = 0; const f = (DEAD_T[i] - DEAD_T[a]) / (DEAD_T[b] - DEAD_T[a]); for (let k = 0; k < 3; k++) s += (lerp(D[o + a * 6 + k], D[o + b * 6 + k], f) - D[o + i * 6 + k]) ** 2; return Math.sqrt(s); };
  if (bend === Infinity) return rows;
  for (let a = 0; a < PATH - 1;) {
    let b = PATH - 1;
    for (; b > a + 1; b--) { let ok = true; for (let i = a + 1; i < b && ok; i++) ok = off(a, i, b) < bend; if (ok) break; }
    if (b < PATH - 1) rows.push(b);
    a = b;
  }
  if (rows.length < 2) rows.push(2);                       // (an even blade, not one long triangle)
  return rows;
}

const LIVE_SHAPE = [1.7, 1.2, 1, 0.94, 0], DEAD_SHAPE = [0.35, 0.8, 1, 0.72, 0], THREAD_SHAPE = [1, 1, 1, 0.95, 0.9], THREAD_ROWS = [0, 1, 3], COIL_ROWS = [0, 1, 2, 3];
// (a dagger: broad foot, even blade, short point; of a dead leaf the foot is a wisp that comes out from under the others)

/** A phone's rung, for so many triangles: every leaf with fewer corners before any goes, down to one triangle each; and where those are still too many, fewer and broader ones. */
const PHONE = [{ liveRows: [[0, 3], [0, 2]], deadBend: 0.03, wide: 1.04 }, { liveRows: [[0], [0]], deadBend: Infinity, wide: 1.12 }];
function fitting({ data: D, live, fallen, count }, room) {
  let share = 1, way; const many = fallen ?? count, faces = (rows) => rows.length * 2 - 1;
  for (way of PHONE) { let all = 0; for (let i = 0; i < many; i++) all += faces(i >= live ? rowsFor(D, i * STRIDE, way.deadBend) : way.liveRows[arches(D, i * STRIDE) ? 1 : 0]); share = Math.min(1, room / Math.max(1, all)); if (share > 0.7) break; }
  const wide = way.wide * share ** -0.75; return { live: share, liveWide: wide, liveRows: way.liveRows, dead: share, deadWide: wide, deadBend: way.deadBend, thread: 0 };
}

/**
 * One rung of a tree's leaves as a mesh. `room`: for so many triangles instead (a phone's). `reuse`: an earlier mesh of the same material whose buffers are rewritten, so
 * that WebGPU keeps its compiled pipeline.
 */
export function buildYuccaLeaves(plan, material, { detail = 0, density = 1, room = 0 } = {}, reuse = null) {
  const near = Math.min(RUNGS.length - 1, detail), D = plan.data, fitted = room ? fitting(plan, room) : null, rung = fitted ?? { ...RUNGS[near], ...plan.rungs?.[near] }, gutter = near === 0 && !fitted ? plan.fold ?? 0 : 0, shares = [Math.min(1, rung.live * density), Math.min(1, rung.dead * density)];
  const wide = [rung.liveWide, rung.deadWide].map((w) => w * Math.pow(Math.max(0.05, Math.min(1, density)), -0.6)), chosen = [];
  const threads = plan.fallen ?? plan.count; // (from here on)
  if (rung.thread * density > 0.7) for (let i = threads; i < plan.count; i++) chosen.push(i);
  for (let i = 0; i < threads; i++) {
    const dead = i >= plan.live ? 1 : 0, k = dead ? i - plan.live : i, f = shares[dead];
    if (f >= 1 || Math.floor((k + 1) * f) > Math.floor(k * f)) chosen.push(i);
  }
  const isCut = (i) => detail === 0 && D[i * STRIDE + AT.width] < 0;
  let verts = 0, tris = 0;
  const rowsOf = chosen.map((i) => (i >= threads ? (plan.coils ? COIL_ROWS : THREAD_ROWS) : i >= plan.live ? rowsFor(D, i * STRIDE, rung.deadBend) : rung.liveRows[arches(D, i * STRIDE) ? 1 : 0]));
  for (let n = 0; n < chosen.length; n++) {
    const i = chosen[n], rows = rowsOf[n].length, blunt = isCut(i) || i >= threads, deep = gutter > 0 && i < plan.live;
    verts += rows * (deep ? 3 : 2) + (blunt ? 2 : 1); tris += ((rows - 1) * 2 + (blunt ? 2 : 1)) * (deep ? 2 : 1);
  }
  const pos = new Float32Array(verts * 3), nrm = new Float32Array(verts * 3), uvs = new Float32Array(verts * 2), wind = new Float32Array(verts), centre = new Float32Array(verts * 3), leaf = new Float32Array(verts * 4), tint = new Uint8Array(verts * 4).fill(255);
  const index = verts > 65535 ? new Uint32Array(tris * 3) : new Uint16Array(tris * 3), f = new Vector3(), d = new Vector3(), s = new Vector3(), m = new Vector3();
  let v = 0, q = 0, o = 0, dead = false, width = 0, whole = false, curls = false; // whole: the leaf is one triangle; curls: it is a thread
  const put = (row, across, u, tilt, wideHere, rise = 0) => {
    const t = (dead ? DEAD_T : LIVE_T)[row], a = o + Math.max(0, row - 1) * 6, b = o + Math.min(PATH - 1, row + 1) * 6, r = o + row * 6;
    if (whole) { const e = o + (PATH - 1) * 6, h = o + 12; f.set(D[h + 3], D[h + 4], D[h + 5]); d.set(D[e] - D[o], D[e + 1] - D[o + 1], D[e + 2] - D[o + 2]).normalize(); f.addScaledVector(d, -f.dot(d)).normalize(); }
    else { f.set(D[r + 3], D[r + 4], D[r + 5]); d.set(D[b] - D[a], D[b + 1] - D[a + 1], D[b + 2] - D[a + 2]).normalize(); }
    s.crossVectors(f, d);
    const half = width * 0.5 * wideHere * across;
    const up = rise * width * wideHere;
    pos[v * 3] = D[r] + s.x * half + f.x * up; pos[v * 3 + 1] = D[r + 1] + s.y * half + f.y * up; pos[v * 3 + 2] = D[r + 2] + s.z * half + f.z * up;
    m.copy(f).addScaledVector(s, tilt).normalize(); nrm[v * 3] = m.x; nrm[v * 3 + 1] = m.y; nrm[v * 3 + 2] = m.z;
    uvs[v * 2] = u; uvs[v * 2 + 1] = 0.004 + 0.992 * t;
    const along = dead ? t : 0;
    wind[v] = lerp(D[o + AT.baseWind], D[o + AT.endWind], along);
    for (let k = 0; k < 3; k++) centre[v * 3 + k] = lerp(D[o + AT.base + k], D[o + AT.end + k], along);
    leaf[v * 4] = D[o + AT.next] - D[o + AT.column] + 16 + 64 * (D[o + AT.last] - D[o + AT.column] + 16); leaf[v * 4 + 1] = D[o + AT.shade] * (curls ? 1 : dead ? lerp(0.34, 1, smooth(0.18, 0.85, t)) : lerp(0.34, 1, smooth(0, 0.5, t)));
    leaf[v * 4 + 2] = D[o + AT.rnd]; leaf[v * 4 + 3] = D[o + AT.column] >= GREY[0] ? 1 : D[o + AT.column] >= STRAW[0] ? 0.5 : 0;
    // what this app's shader does with aLeaf, as plain vertex colours for a GLB. The occlusion in the heart of a head dims the
    // light of the sky alone, a vertex colour the sun's too: so only as much of it as is left where both shine.
    const dark = leaf[v * 4 + 1], own = (1 + 0.34 * (D[o + AT.rnd] - 0.5)) * (0.78 + 0.22 * dark) * (0.4 + 0.6 * dark) ** 0.3, warm = (D[o + AT.rnd] * 7.31) % 1;
    tint[v * 4] = Math.min(255, 255 * own * lerp(1.05, 0.95, warm)); tint[v * 4 + 1] = Math.min(255, 255 * own); tint[v * 4 + 2] = Math.min(255, 255 * own * lerp(0.93, 1.05, warm));
    return v++;
  };
  const tri = (a, b, e) => { index[q++] = a; index[q++] = e; index[q++] = b; }; // (wound so that its front is the side its normals look to)
  for (let n = 0; n < chosen.length; n++) {
    const i = chosen[n], thread = i >= threads; o = i * STRIDE; curls = thread; dead = i >= plan.live && !thread; width = Math.abs(D[o + AT.width]) * (thread ? 1 : wide[dead ? 1 : 0]);
    const rows = rowsOf[n], shape = thread ? THREAD_SHAPE : dead ? DEAD_SHAPE : LIVE_SHAPE, end = PATH - 1;
    // a living leaf is a shallow trough, its margins look a little to the middle; a dead one is rolled the other way
    const u0 = (D[o + AT.column] + GUTTER) / COLUMNS, u1 = (D[o + AT.column] + 1 - GUTTER) / COLUMNS, um = (u0 + u1) / 2, bend = dead ? 0.35 : -0.25;
    let a = -1, b = -1; whole = rows.length === 1;
    if (gutter && !dead && !thread) {                        // a broad leaf near by: its two halves rise to the margins
      let k = -1;
      for (const row of rows) {
        const w = shape[row], c = put(row, -1, u0, 0.75, w, gutter * 0.5), e = put(row, 1, u1, -0.75, w, gutter * 0.5), g = put(row, 0, um, 0, w, -gutter * 0.5);
        if (a >= 0) { tri(a, k, c); tri(c, k, g); tri(k, b, g); tri(g, b, e); }
        a = c; b = e; k = g;
      }
      const p = put(end, 0, um, 0, 1); tri(a, k, p); tri(k, b, p); continue;
    }
    for (const row of rows) {
      const w = whole ? 1.35 : shape[row], c = put(row, -1, u0, -bend, w), e = put(row, 1, u1, bend, w);
      if (a >= 0) { tri(a, b, c); tri(c, b, e); }
      a = c; b = e;
    }
    if (thread) { const c = put(end, -1, u0, -bend, shape[end]), e = put(end, 1, u1, bend, shape[end]); tri(a, b, c); tri(c, b, e); }
    else if (isCut(i)) { const c = put(end, -1, u0, -0.2, 0.5), e = put(end, 1, u1, 0.2, 0.36); tri(a, b, c); tri(c, b, e); }
    else tri(a, b, put(end, 0, um, 0, 1));
  }
  const mesh = reuse ?? new Mesh(new BufferGeometry(), material), g = mesh.geometry;
  for (const [name, array, size] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uvs, 2], ['aWind', wind, 1], ['aStemCenter', centre, 3], ['aLeaf', leaf, 4]]) g.setAttribute(name, new BufferAttribute(array, size));
  g.setIndex(new BufferAttribute(index, 1));
  g.setAttribute('color', new BufferAttribute(tint, 4, true));
  g.userData.exportAttributes = ['position', 'normal', 'uv', 'color']; // the others drive this app's shader only
  g.computeBoundingSphere(); g.computeBoundingBox();
  if (!reuse) { mesh.name = 'yucca_leaves'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.snowSoft = true; } // snowSoft: leaves, for a host's snow (they are opaque, no alpha cut tells it)
  mesh.userData.leafCount = chosen.length;
  return mesh;
}

// ---- the material ------------------------------------------------------------------------------------------------

/**
 * One opaque material for living, straw and grey leaves. The leaves light by their own faces: stiff, waxy, each its own
 * way, which is what makes a head glitter in the sun; only what a shadow map cannot see, the dark between them, is
 * painted in (aLeaf.y). Tints and the dryness dial are uniforms, so the app's pickers act at once.
 */
export function makeYuccaMaterial(assets, { instanced = false, tints = null } = {}) {
  const map = assets.leafTexture ?? null;
  const mat = new MeshSSSNodeMaterial({ map, normalMap: assets.leafNormal ?? null, roughnessMap: assets.leafRoughness ?? null, color: map ? 0xffffff : 0x6d7a52, roughness: assets.leafRoughness ? 1 : 0.7, metalness: 0, side: DoubleSide });
  const { greenTint, dryTint, dryestTint, dryness } = tints ?? { greenTint: uniform(new Color(0xffffff)), dryTint: uniform(new Color(0xffffff)), dryestTint: uniform(new Color(0xffffff)), dryness: uniform(0) };
  const leaf = attribute('aLeaf', 'vec4'), shade = varying(leaf.y), rnd = varying(leaf.z), stage = varying(leaf.w);
  if (map) {
    // Dryness takes living leaves over straw to grey, straw ones to grey. Two looks into the atlas: what a leaf is, and
    // what it is turning into.
    // (aLeaf.x holds how many columns on the next stage and the last one are, 16 added to each, the second times 64: a
    // buffer of its own would be the ninth in the grove, and WebGPU guarantees eight.)
    const last = floor(leaf.x.div(64)), turns = vec2(leaf.x.sub(last.mul(64)), last).sub(16).div(COLUMNS), late = step(0.5, dryness), green = step(0.25, leaf.w).oneMinus(), isGreen = step(0.25, stage).oneMinus(), isGrey = step(0.75, stage);
    const from = varying(uv().add(vec2(turns.x.mul(late).mul(green), 0))), to = varying(uv().add(vec2(mix(turns.y, mix(turns.x, turns.y, late), green), 0)));
    const turned = dryness.mul(2).sub(late), share = turned.mul(mix(late, float(1), isGreen)).mul(isGrey.oneMinus());
    const a = texture(map, from).rgb.mul(mix(mix(dryTint, dryestTint, isGrey), greenTint, isGreen.mul(late.oneMinus())));
    const b = texture(map, to).rgb.mul(mix(dryTint, dryestTint, mix(float(1), late, isGreen)));
    // no two leaves the same: value, and a drift between warm and cool
    const tone = rnd.sub(0.5).mul(0.34).add(1), drift = mix(vec3(1.05, 1, 0.93), vec3(0.95, 1, 1.05), rnd.mul(7.31).fract());
    // (in the far picture the heart of a head lies in the shadow its leaves throw, which only the near rungs get from the light)
    mat.colorNode = mix(a, b, share).mul(tone).mul(drift).mul(shade.mul(0.22).add(0.78)).mul(mix(float(1), mix(shade.mul(0.5).add(0.5), shade.mul(0.55).add(0.15), isGreen), inBake));
  }
  mat.aoNode = clamp(shade.mul(0.6).add(0.4), 0, 1);
  // Light through a leaf: thick and tough, only its thin pale margins glow. (Straw lets more through than green.)
  const through = assets.leafTranslucency ? texture(assets.leafTranslucency).r : float(0.3), glow = mix(vec3(0.32, 0.36, 0.1), vec3(0.62, 0.46, 0.27), step(0.25, stage)); // green in the living, straw in the dead
  mat.thicknessColorNode = glow.mul(through).mul(shade);
  mat.thicknessDistortionNode = float(0.25); mat.thicknessAmbientNode = float(0.03); mat.thicknessAttenuationNode = float(1);
  mat.thicknessPowerNode = float(5); mat.thicknessScaleNode = float(1.6);
  mat.positionNode = instanced ? instancedBarkWindPosition() : barkWindPosition();
  if (!instanced) mat.userData.groveTwin = () => makeYuccaMaterial(assets, { instanced: true, tints: { greenTint, dryTint, dryestTint, dryness } }).material;
  // (for a file: what a plain reader makes of it, and this very light for one that knows it, engine-materials.js)
  if (assets.leafTranslucency) mat.userData.gltfDiffuseTransmission = { factor: 0.25, color: [0.85, 0.9, 0.55], map: assets.leafTranslucency, light: { color: [0.62, 0.46, 0.27], ambient: 0.03, distortion: 0.25, power: 5, scale: 1.6 }, across: (u) => (u * COLUMNS < STRAW[0] ? [0.52, 0.78, 0.37] : null) };
  return { material: mat, greenTint, dryTint, dryestTint, dryness };
}
