// Dead wood that something grows on: a stump, a fallen log, a trunk still standing.
//
// It is made as the old pine's is (old-wood.js): a trunk's girth goes in and out along its grain, bark lies on what is left of it in patches a finger thick with torn edges, and between them the wood is bare and
// grey. A STUMP spreads into its roots, and these run out over the ground and into it. A saw has cut it, and where the tree tipped over the hinge has torn: a row of splinters stands across the cut; or it has
// snapped off, and all of its top is splinters. Its heart may have rotted out. A LOG lies a little sunk in the ground, sawn at both ends, and often hollow from there. A TRUNK has broken off above, and its
// limbs are stubs, the bark grown up round their feet.
//
// What grows on it asks `on(t, g)` for a place: how far along the wood, how far round, and the way out of it there, on bark or on bare wood, whichever it is.
//
// Units are metres.

import { Vector3 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { Rng } from './rng.js';
import { barkOn, clamp, cordAt, cordsOf, layColumns, lerp, lineAt, lineOf, mixAt, reachOf, rimOf, smooth, turnAt } from './old-wood.js';
import { finish, rooted, roots, thinWood } from './deadwood.js';

const TAU = Math.PI * 2, UP = new Vector3(0, 1, 0), FRONT = 0.9; // (radians from +x towards +z: main.js frameCameraToTree)

/** How finely each level draws it (branch-mesh.js). */
export const FELLED = [{ radialScale: 1, ringStride: 1, foot: 0 }, { radialScale: 0.45, ringStride: 2, foot: 1 }, { radialScale: 0.24, ringStride: 3, foot: 2 }];

/** The wood of one trunk: `left`: how much of its girth has kept its bark (0..1). */
function trunkWood(rng, R, left, more) {
  const cords = cordsOf(rng, rng.int(8, 11), { uneven: 0.42, clefts: 0.16, fine: 0.9 + 2.5 * R }), tone = rng.range(0.32, 0.6); for (const k of cords) k.tone = clamp(tone + rng.vary(0, 0.16));
  const pieces = left > 0.93 ? 1 : rng.int(2, 4), from = rng.range(0, TAU), strips = left < 0.03 ? [] : Array.from({ length: pieces }, (_, i) => ({ at: from + ((i + rng.vary(0, 0.2)) / pieces) * TAU, half: pieces === 1 ? 5 : (Math.PI / pieces) * lerp(0.35, 1.7, left) * rng.range(0.75, 1.25), top: pieces === 1 ? 99 : rng.next() < 0.45 ? rng.range(0.5, 1.4) * 1.2 : 99, foot: pieces === 1 || rng.next() < 0.6 ? -9 : rng.range(0, 0.35) }));
  return {
    upright: true, cords, depth: rng.range(0.13, 0.22), fine: 0.1, turn: rng.vary(0, 0.35), sway: [rng.range(0.02, 0.07), rng.range(0, TAU), rng.range(0.8, 1.6)], curl: 0.012, curls: [rng.range(5, 8), rng.range(0, TAU), rng.range(0, TAU)], knots: [], scars: [], flares: [],
    bark: strips.length ? { strips, feet: [], lift: clamp(0.045 * R + 0.005, 0.006, 0.02), torn: [lerp(0.75, 0.12, left), rng.range(0, TAU)] } : null, end: null, below: 0, tones: [rng.vary(-0.1, 0.08), rng.vary(0.02, 0.1)], v: rng.range(0, 3), ...more,
  };
}

/** A limb or a root as round as it grew: nothing has carved it yet. */
const roundWood = (rng, sides, much) => ({ ...thinWood(rng, sides), uneven: Array.from({ length: sides }, () => rng.range(1 - much, 1 + much)) });

/**
 * @param kind   'log', 'stump' or 'trunk'
 * @param c      mushroom-bed.js BED: thick, long, high, tall, stubs, bark (how much of it is left), ribs, snapped, rot
 * @param rng    its own numbers
 * @param make   (points, radii, level) => a stem of the bed
 * @returns { on(t, g, deep), look: how a place is found on it, beside, long }
 */
export function fell(kind, c, rng, make) {
  let id = 0; const all = [], add = (on, level, points, radii, wind, wood, extra = {}) => { const s = Object.assign(make(points, radii, level), { wood, id: ++id, parentId: on?.id ?? null, openTip: true, bare: 1, ...extra }); s.length = lineOf(points).long; all.push(s); return s; };
  const R = c.thick, lies = kind === 'log', below = lies ? 0 : 0.14 + 0.4 * R, high = lies ? c.long : kind === 'stump' ? c.high : c.tall, snapped = kind === 'trunk' || (kind === 'stump' && c.snapped === true), tear = snapped ? clamp(R * (kind === 'stump' ? rng.range(1, 1.9) : rng.range(2.2, 4.6)), 0.12, 0.9) : 0, sound = Math.max(high * 0.45, high - tear * 0.6);

  // ---- its line ----
  const a = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)], heading = rng.range(0, TAU), way = lies ? new Vector3(Math.cos(heading), 0, Math.sin(heading)) : UP, across = lies ? new Vector3(-way.z, 0, way.x) : new Vector3(Math.cos(heading), 0, Math.sin(heading)), third = new Vector3().crossVectors(way, across), lean = lies ? 0 : rng.range(0, kind === 'trunk' ? 0.07 : 0.03);
  const stops = lies ? Array.from({ length: Math.round(sound / 0.075) + 1 }, (_, i) => (i / Math.round(sound / 0.075)) * sound) : [-below, -0.05, ...(() => { const out = []; for (let s = 0; s < sound - 0.02; s += s < 0.16 ? 0.035 : s < 0.45 ? 0.055 : 0.09) out.push(s); return out; })(), sound];
  const taper = (s) => 1 - (lies ? rng0 * (s / high) : 0.1 * clamp(s / 2)), rng0 = rng.range(0.05, 0.2), points = stops.map((s) => { const t = clamp(s / Math.max(high, 0.6)), b = (kind === 'stump' ? 0.012 : 0.022) * high; const p = way.clone().multiplyScalar(s - (lies ? high / 2 : 0)).addScaledVector(across, b * Math.sin(3.4 * t + a[0]) + lean * Math.max(0, s)).addScaledVector(third, b * 0.8 * Math.sin(4.6 * t + a[1])); if (lies) p.y = R * taper(s) * 0.82 + b * 0.35 * Math.sin(4 * t + a[2]); return p; });
  const radii = stops.map((s) => R * taper(Math.max(0, s)) * (1 + 0.035 * Math.sin(s * 5.3 + a[2]) + 0.025 * Math.sin(s * 11 + a[0]))), trunk = add(null, 0, points, radii, [0], trunkWood(rng, R, c.bark, { below, open: !snapped }), {}), w = trunk.wood; w.depth *= c.ribs;
  if (!lies) { trunk.foot = { height: clamp(2.1 * R, 0.16, 0.6), spread: kind === 'stump' ? 0.95 : 0.7, sink: 0 }; const n = rng.int(4, 6), from = rng.range(0, TAU); w.flares = Array.from({ length: n }, (_, i) => ({ at: from + ((i + rng.vary(0, 0.3)) / n) * TAU, wide: rng.range(0.2, 0.4), much: rng.range(0.5, 1.25), high: rng.range(0.6, 1.3) })); }
  if (snapped) finish(trunk, rng, true, tear);
  const foot = trunk.foot ?? null, line = lineOf(trunk.points, true), radius = (s) => mixAt(trunk.radii, lineAt(line, s)), lift = w.bark?.lift ?? 0, last = snapped ? w.end.from : line.long;
  const reach = (phi, s) => { const [i, x] = cordAt(w, phi), r = radius(s); return reachOf(w, i, x, s, r, foot)[0] + lift * smooth(0.25, 0.8, barkOn(w, phi, s, r)); };
  const surface = (phi, s, sunk = 0) => { const q = lineAt(line, s), th = phi + turnAt(w, s), out = q.n.clone().multiplyScalar(Math.cos(th)).addScaledVector(q.b, Math.sin(th)); return { at: q.p.clone().addScaledVector(out, reach(phi, s) - sunk), out, up: q.t }; };

  // ---- stubs of its limbs, torn off or worn down ----
  for (let i = 0; i < c.stubs && kind !== 'stump'; i++) {
    const s = below + lerp(lies ? 0.1 : 0.34, 0.9, (i + rng.range(0.1, 0.9)) / c.stubs) * (last - below), phi = rng.range(0, TAU), q = surface(phi, s); if (lies && q.out.y < -0.15) continue; if (w.knots.some((k) => Math.abs(k.s - s) < 2 * R)) continue; // (none under a log)
    const r = R * rng.range(0.15, 0.34), long = r * rng.range(1.4, 6), up = lies ? (rng.next() < 0.75 ? 1 : -1) * rng.range(0.3, 0.8) : rng.range(0.25, 0.75), dir = q.out.clone().addScaledVector(q.up, up).normalize(), base = q.at, P = [base.clone().addScaledVector(dir, -Math.min(0.75 * R, 2.6 * r)), base.clone().addScaledVector(dir, -0.55 * r), base.clone().addScaledVector(dir, 0.35 * r), base.clone().addScaledVector(dir, long * 0.5 + r * 0.4), base.clone().addScaledVector(dir, long + r * 0.4).addScaledVector(q.up, long * 0.06)];
    const stub = add(trunk, 1, P, [r * 0.9, r * 1.45, r * 1.2, r, r * 0.92], [0], roundWood(rng, r > 0.028 ? 11 : 7, 0.07)); stub.wood.turn *= 0.3; stub.wood.tones = [w.cords[0].tone - 0.55, w.cords[0].tone - 0.45];
    if (barkOn(w, phi, s, radius(s)) > 0.4) stub.wood.bark = { strips: [{ at: 0, half: 9, top: P[0].distanceTo(base) + r * rng.range(1.6, 3.2) + (rng.next() < 0.4 ? long : 0) + 0.7, foot: -9 }], feet: [], lift: 0.05 * r + 0.002 }; // (the trunk's bark has grown up round its foot)
    finish(stub, rng, rng.next() < 0.7, r * rng.range(1.2, 3)); layColumns(stub, { sides: stub.wood.uneven.length }); w.knots.push({ phi, s, r: r * 1.5 }); w.bark?.feet.push({ phi, s, r: r * 0.8 });
  }
  layColumns(trunk, { flanks: 2 });
  if (!lies) roots(trunk, { w, c: { sink: 0, roots: kind === 'stump' ? 1.15 : 0.9, strip: c.bark, wood: (r) => roundWood(rng, r > 0.05 ? 11 : 8, 0.13) }, rng, line, radius, surface, add, hand: rng.next() < 0.5 ? -1 : 1, old: 1 });

  // ---- splinters ----
  const top = lineAt(line, last), spike = (foot3, dir, long, r) => { const P = [foot3.clone().addScaledVector(dir, -0.03), foot3, foot3.clone().addScaledVector(dir, long * 0.5).add(new Vector3(rng.vary(0, 1), 0, rng.vary(0, 1)).multiplyScalar(long * 0.05)), foot3.clone().addScaledVector(dir, long).add(new Vector3(rng.vary(0, 1), 0, rng.vary(0, 1)).multiplyScalar(long * 0.12))], s = add(trunk, 3, P, [r, r, r * 0.7, r * 0.12], [0], thinWood(rng, 4)); s.wood.tones = [0.15, 0.42]; s.wood.turn = 0; layColumns(s, { sides: 4 }); };
  if (snapped) for (let i = 0, n = rng.int(7, 12); i < n; i++) { const phi = rng.range(0, TAU), k = rng.range(0.45, 0.93), out = top.n.clone().multiplyScalar(Math.cos(phi)).addScaledVector(top.b, Math.sin(phi)); spike(top.p.clone().addScaledVector(out, radius(last) * k).addScaledVector(top.t, -0.01), top.t.clone().addScaledVector(out, rng.range(-0.05, 0.16)).normalize(), tear * rng.range(0.2, 0.85), R * rng.range(0.025, 0.075)); }
  else if (kind === 'stump') { // the hinge the tree tipped over
    const way2 = rng.range(0, TAU), u = top.n.clone().multiplyScalar(Math.cos(way2)).addScaledVector(top.b, Math.sin(way2)), v = new Vector3().crossVectors(top.t, u), off = rng.range(0.3, 0.6), half = Math.sqrt(1 - off * off) * 0.86, n = rng.int(9, 15), tallest = clamp(R * rng.range(0.14, 0.42), 0.012, 0.08);
    for (let i = 0; i < n; i++) { const e = (i + rng.range(0.1, 0.9)) / n, x = lerp(-half, half, e); spike(top.p.clone().addScaledVector(u, R * (off + rng.vary(0, 0.05))).addScaledVector(v, R * x), top.t.clone().addScaledVector(u, rng.range(0, 0.25)).normalize(), tallest * rng.range(0.25, 1), R * rng.range(0.02, 0.05)); }
  }
  for (const s of all) if (s !== trunk && s.level === 1) rooted(s, trunk, foot);
  const rotten = (deep) => (rng.next() < 0.25 + 0.7 * c.rot ? c.rot * rng.range(0.4, 1) * deep : 0); trunk.ends = lies ? [[false, rotten(2.6)], [true, rotten(2.6)]] : snapped ? [] : [[true, rotten(1)]]; // [its far end?, how far its heart has rotted out: a log's often to a hollow]

  // ---- places on it ----
  // (what grows on one side of it grows on the side one comes from: the app looks from there first)
  const mid = lineAt(line, below + 0.5 * (last - below)), front = new Vector3(Math.cos(FRONT), 0, Math.sin(FRONT)), toward = Math.atan2(front.dot(mid.b), front.dot(mid.n));
  const topward = (s) => { const q = lineAt(line, s); return Math.atan2(UP.dot(q.b), UP.dot(q.n)); }, face = toward + rng.vary(0, 0.95), at = (t, g) => { const s = below + clamp(t) * (last - below), phi = (lies ? topward(s) : face) + g - turnAt(w, s); return [phi, s]; };
  const on = (t, g, deep = 0.004) => { const [phi, s] = at(t, g), q = surface(phi, s, deep); return { p: q.at, n: q.out, t, g, r: radius(s) }; };
  return { on, long: last - below };
}

const lying = (stem) => Math.abs(stem.points.at(-1).y - stem.points[0].y) < 0.6 * stem.points.at(-1).distanceTo(stem.points[0]);

/** The sawn ends as pieces for blooms.js: the rings of a real trunk, scanned, on a sheet that meets the wood corner by corner at every level; a rotten heart sinks in. */
export function drawEnds(stems, map) {
  const set = map.pieces.end?.all; if (!set) return []; const out = [];
  for (const stem of stems) for (const [far, rot] of stem.ends ?? []) {
    const lods = FELLED.map((opts, rung) => {
      const S = new Shape(map), rim = rimOf(stem, opts, far), n = rim.length, heart = rim.reduce((m, p) => m.addScaledVector(p, 1 / n), new Vector3()), line = lineOf(stem.points, true), d = (far ? line.T.at(-1) : line.T[0].clone().negate()).clone(), q = set[lying(stem) ? 0 : set.length - 1], [u0, v0, u1, v1] = q.uv, r0 = new Rng(`end:${n}:${far}`), spin = 0.7;
      const x = rim[0].clone().sub(heart).normalize(), y = new Vector3().crossVectors(d, x), mean = rim.reduce((m, p) => m + p.distanceTo(heart), 0) / n, K = rung === 2 && !rot ? [1] : rot ? (rung === 2 ? [0.4, 0.76, 1] : [0.3, 0.46, 0.58, 0.68, 0.78, 0.88, 1]) : [0.55, 1]; r0.next();
      const put = (p, k, sunk, nrm) => { const e = p.clone().sub(heart), a = Math.atan2(e.dot(y), e.dot(x)) + spin, at = heart.clone().addScaledVector(e, k).addScaledVector(d, 0.0008 - sunk); S.pos.push(at.x, at.y, at.z); S.nrm.push(nrm.x, nrm.y, nrm.z); S.uv.push(lerp(u0, u1, 0.5 + 0.485 * k * Math.cos(a)), lerp(v0, v1, 0.5 + 0.485 * k * Math.sin(a))); S.shade.push(clamp(0.95 - 9 * sunk, 0.07, 1)); return S.n++; };
      const hole = lying(stem) ? [0.36, 0.8] : [0.3, 0.74], deep = (k) => rot * mean * 0.9 * (1 - smooth(...hole, k)), slope = (k) => (deep(k + 0.02) - deep(k - 0.02)) / (0.04 * mean); let before = null;
      const middle = put(heart, 0, deep(0), d);
      for (const k of K) { const ring = rim.map((p) => put(p, k, deep(k), d.clone().addScaledVector(p.clone().sub(heart).normalize(), slope(k)).normalize())); for (let j = 0; j < n; j++) { const j1 = (j + 1) % n; if (before) { S.tri(before[j], before[j1], ring[j]); S.tri(before[j1], ring[j1], ring[j]); } else S.tri(middle, ring[j], ring[j1]); } before = ring; }
      return S.done();
    });
    out.push({ stem, lods, height: 0, radius: 0.2, foot: 0.2, top: [0, 0], hub: new Vector3(), snow: false, count: {} });
  }
  return out;
}
