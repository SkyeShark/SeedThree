// Dead wood that something grows on: a stump, a fallen log, a trunk still standing.
//
// It is made as the old pine's is (old-wood.js): a trunk's girth goes in and out along its grain, bark lies on what is left of it in patches a finger thick with torn edges, and between them the wood is bare and
// grey. A STUMP spreads into its roots, and these run out over the ground and into it. A saw has cut it clean, or it has snapped off and is torn along its grain. Its heart may have rotted out. A LOG lies a
// little sunk in the ground, sawn at both ends, and often hollow from there. A TRUNK has broken off above, along its grain, and its limbs are stubs, the bark grown up round their feet. Nothing stands on a cut or a break.
//
// No end is open. What a saw has cut is closed by a sheet with the picture of a real trunk's rings: level by level its edge has the same corners as the wood, and from there it goes on a little way under the bark.
//
// What grows on it asks `on(t, g)` for a place: how far along the wood, how far round, and the way out of it there, on bark or on bare wood, whichever it is.
//
// Units are metres.

import { Vector3 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { barkOn, clamp, cordAt, cordsOf, layColumns, lerp, lineAt, lineOf, mixAt, reachOf, rimOf, smooth, turnAt } from './old-wood.js';
import { finish, rooted, roots, thinWood } from './deadwood.js';

const TAU = Math.PI * 2, UP = new Vector3(0, 1, 0), FRONT = 0.9; // (radians from +x towards +z: main.js frameCameraToTree)

/** How finely each level draws it (branch-mesh.js). */
export const FELLED = [{ radialScale: 1, ringStride: 1, foot: 0 }, { radialScale: 0.45, ringStride: 2, foot: 1 }, { radialScale: 0.24, ringStride: 3, foot: 2 }];
/** Which of these a level of the plant shows: its own, a phone's the next coarser one. A sawn end goes by it as its wood does, or its edge would have other corners (blooms.js). */
export const drawnAs = (level, phone = false) => Math.min(FELLED.length - 1, level + (phone ? 1 : 0));

/** The wood of one trunk: `left`: how much of its girth has kept its bark (0..1). */
function trunkWood(rng, R, left, more) {
  const cords = cordsOf(rng, rng.int(8, 11), { uneven: 0.42, clefts: 0.16, fine: 0.9 + 2.5 * R }), tone = rng.range(0.32, 0.6); for (const k of cords) k.tone = clamp(tone + rng.vary(0, 0.16));
  const pieces = left > 0.93 ? 1 : rng.int(2, 4), from = rng.range(0, TAU), strips = left < 0.03 ? [] : Array.from({ length: pieces }, (_, i) => ({ at: from + ((i + rng.vary(0, 0.2)) / pieces) * TAU, half: pieces === 1 ? 5 : (Math.PI / pieces) * lerp(0.35, 1.7, left) * rng.range(0.75, 1.25), top: pieces === 1 ? 99 : rng.next() < 0.45 ? rng.range(0.5, 1.4) * 1.2 : 99, foot: pieces === 1 || rng.next() < 0.6 ? -9 : rng.range(0, 0.35) }));
  return {
    upright: true, cords, depth: rng.range(0.13, 0.22), fine: 0.1, turn: rng.vary(0, 0.35), sway: [rng.range(0.02, 0.07), rng.range(0, TAU), rng.range(0.8, 1.6)], curl: 0.012, curls: [rng.range(5, 8), rng.range(0, TAU), rng.range(0, TAU)], knots: [], scars: [], flares: [],
    bark: strips.length ? { strips, feet: [], lift: clamp(0.045 * R + 0.005, 0.006, 0.02), torn: [lerp(0.75, 0.12, left), rng.range(0, TAU)] } : null, end: null, below: 0, tones: [rng.vary(-0.1, 0.08), rng.vary(0.02, 0.1)], v: rng.range(0, 3), ...more,
  };
}

/** Breaks a stem off, torn along its grain over `long` metres to an edge that lies so far from its middle (`from` .. `to`, shares). */
function breakOff(stem, rng, torn, long, from, to) { const w = stem.wood; Object.assign(w, { open: true, whole: stem.points.length - 1 }); finish(stem, rng, torn, long); Object.assign(w.end, { torn: true, edge: lerp(from, to, (w.end.chance * 0.377) % 1) }); }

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
  const radii = stops.map((s) => R * taper(Math.max(0, s)) * (1 + 0.035 * Math.sin(s * 5.3 + a[2]) + 0.025 * Math.sin(s * 11 + a[0]))), trunk = add(null, 0, points, radii, [0], trunkWood(rng, R, c.bark, { below, open: true }), {}), w = trunk.wood; w.depth *= c.ribs;
  if (!lies) { trunk.foot = { height: clamp(2.1 * R, 0.16, 0.6), spread: kind === 'stump' ? 0.95 : 0.7, sink: 0 }; const n = rng.int(4, 6), from = rng.range(0, TAU); w.flares = Array.from({ length: n }, (_, i) => ({ at: from + ((i + rng.vary(0, 0.3)) / n) * TAU, wide: rng.range(0.2, 0.4), much: rng.range(0.5, 1.25), high: rng.range(0.6, 1.3) })); }
  if (snapped) breakOff(trunk, rng, true, tear, 0.5, 0.78);
  const foot = trunk.foot ?? null, line = lineOf(trunk.points, true), radius = (s) => mixAt(trunk.radii, lineAt(line, s)), lift = w.bark?.lift ?? 0, last = snapped ? w.end.from : line.long;
  const reach = (phi, s) => { const [i, x] = cordAt(w, phi), r = radius(s); return reachOf(w, i, x, s, r, foot)[0] + lift * smooth(0.25, 0.8, barkOn(w, phi, s, r)); };
  const surface = (phi, s, sunk = 0) => { const q = lineAt(line, s), th = phi + turnAt(w, s), out = q.n.clone().multiplyScalar(Math.cos(th)).addScaledVector(q.b, Math.sin(th)); return { at: q.p.clone().addScaledVector(out, reach(phi, s) - sunk), out, up: q.t }; };

  // ---- stubs of its limbs, torn off or worn down ----
  for (let i = 0; i < c.stubs && kind !== 'stump'; i++) {
    const s = below + lerp(lies ? 0.1 : 0.34, 0.9, (i + rng.range(0.1, 0.9)) / c.stubs) * (last - below), phi = rng.range(0, TAU), q = surface(phi, s); if (lies && q.out.y < -0.15) continue; if (w.knots.some((k) => Math.abs(k.s - s) < 2 * R)) continue; // (none under a log)
    const r = R * rng.range(0.15, 0.34), long = r * rng.range(1.4, 6), up = lies ? (rng.next() < 0.75 ? 1 : -1) * rng.range(0.3, 0.8) : rng.range(0.25, 0.75), dir = q.out.clone().addScaledVector(q.up, up).normalize(), base = q.at, P = [base.clone().addScaledVector(dir, -Math.min(0.75 * R, 2.6 * r)), base.clone().addScaledVector(dir, -0.55 * r), base.clone().addScaledVector(dir, 0.35 * r), base.clone().addScaledVector(dir, long * 0.5 + r * 0.4), base.clone().addScaledVector(dir, long + r * 0.4).addScaledVector(q.up, long * 0.06)];
    const stub = add(trunk, 1, P, [r * 0.9, r * 1.45, r * 1.2, r, r * 0.92], [0], { ...roundWood(rng, r > 0.028 ? 11 : 7, 0.07), least: [7, 7, 4] }); stub.wood.turn *= 0.3; stub.wood.tones = [w.cords[0].tone - 0.55, w.cords[0].tone - 0.45];
    if (barkOn(w, phi, s, radius(s)) > 0.4) stub.wood.bark = { strips: [{ at: 0, half: 9, top: P[0].distanceTo(base) + r * rng.range(1.6, 3.2) + (rng.next() < 0.4 ? long : 0) + 0.7, foot: -9 }], feet: [], lift: 0.05 * r + 0.002 }; // (the trunk's bark has grown up round its foot)
    breakOff(stub, rng, rng.next() < 0.7, r * rng.range(1.2, 3), 0.3, 0.7); layColumns(stub, { sides: stub.wood.uneven.length }); w.knots.push({ phi, s, r: r * 1.5 }); w.bark?.feet.push({ phi, s, r: r * 0.8 });
  }
  layColumns(trunk, { flanks: 2 });
  if (!lies) roots(trunk, { w, c: { sink: 0, roots: kind === 'stump' ? 1.15 : 0.9, strip: c.bark, ...(kind === 'stump' && { thickest: 0.3 * (last - below), under: (r) => Math.max(0.05, last - below - 0.006 - 0.25 * r - c.rot * sunkAt(HOLES[1], 1 - (1.45 * r) / R) * R) }), wood: (r) => ({ ...roundWood(rng, r > 0.05 ? 11 : 8, 0.13), least: [8, 7, 4] }) }, rng, line, radius, surface, add, hand: rng.next() < 0.5 ? -1 : 1, old: 1 });

  // (numbers that lie fallow: a seed's feet and its heart come after them)
  const fallow = (n) => { while (n-- > 0) rng.next(); }; if (snapped) fallow(17 * rng.int(7, 12)); else if (kind === 'stump') { fallow(2); const n = rng.int(9, 15); fallow(1 + 17 * n); }
  const rotten = (deep) => (rng.next() < 0.25 + 0.7 * c.rot ? c.rot * rng.range(0.4, 1) * deep : 0); trunk.ends = lies ? [[false, rotten(2.6)], [true, rotten(2.6)]] : snapped ? [] : [[true, rotten(1)]]; // [its far end?, how far its heart has rotted out: a log's often to a hollow]
  for (const s of all) if (s !== trunk && s.level === 1) rooted(s, trunk, foot);
  // no root of a stump comes through the cut, or out into the hollow of a rotten heart
  const cut = lineAt(line, last), under = (p) => cut.p.clone().sub(p).dot(cut.t); if (kind === 'stump') for (const s of all) if (s.root) {
    for (const p of s.points.slice(0, 3)) { const d = p.clone().sub(cut.p).addScaledVector(cut.t, under(p)), k = d.length() / reach(Math.atan2(d.dot(cut.b), d.dot(cut.n)) - turnAt(w, last), last); if (k < 0.8 && under(p) < 0.02 + 1.4 * R * (trunk.ends[0]?.[1] ?? 0) * sunkAt(HOLES[1], k)) p.addScaledVector(d, 0.8 / k - 1); }
    s.radii = s.radii.map((r, i) => Math.min(r, 0.74 * Math.max(0.004, under(s.points[i])))); s.length = lineOf(s.points).long;
  }

  // ---- places on it ----
  // (what grows on one side of it grows on the side one comes from: the app looks from there first)
  const mid = lineAt(line, below + 0.5 * (last - below)), front = new Vector3(Math.cos(FRONT), 0, Math.sin(FRONT)), toward = Math.atan2(front.dot(mid.b), front.dot(mid.n));
  const topward = (s) => { const q = lineAt(line, s); return Math.atan2(UP.dot(q.b), UP.dot(q.n)); }, face = toward + rng.vary(0, 0.95), at = (t, g) => { const s = below + clamp(t) * (last - below), phi = (lies ? topward(s) : face) + g - turnAt(w, s); return [phi, s]; };
  const on = (t, g, deep = 0.004) => { const [phi, s] = at(t, g), q = surface(phi, s, deep); return { p: q.at, n: q.out, t, g, r: radius(s) }; };
  return { on, long: last - below };
}

const lying = (stem) => Math.abs(stem.points.at(-1).y - stem.points[0].y) < 0.6 * stem.points.at(-1).distanceTo(stem.points[0]);

// The scan of a trunk's end: how far from its middle the edge of a sheet reads, in shares of its width. Its bark ends at 0.485, ragged, here a little farther out, there farther in, and beside it there is nothing but smear; so the edge lies well within the bark
// where the wood has kept its own, and where that is gone farther in, in the wood: its outermost rings have weathered away with it.
const SCAN = { bark: 0.472, bare: 0.405, turn: 0.7 };
/** The rings of a sheet that sinks into a rotten heart, shares of the way out (a flat one needs none); and how wide its edge is (m): it has worn round and takes the light of the flank it meets, for an edge as sharp as a knife parts the two like a slit. */
const SINKS = [[0.3, 0.46, 0.58, 0.68, 0.78], [0.3, 0.46, 0.58, 0.68, 0.78], [0.4, 0.76]], WORN = 0.007;
/** From where to where on the way out the hollow of a rotten heart rises to the cut, in a log and in a stump; and how deep it is there, in shares of the radius. */
const HOLES = [[0.36, 0.8], [0.3, 0.74]], sunkAt = (hole, k) => 0.9 * (1 - smooth(...hole, k));

/** The sheet over a sawn end as one level draws it. `rot`: how far the heart has rotted out, `uv`: where the scan is in the picture. */
function drawSheet(S, stem, rung, far, rot, [u0, v0, u1, v1]) {
  const edge = (r) => { const rim = rimOf(stem, FELLED[r], far); return { rim, heart: rim.reduce((m, { p }) => m.addScaledVector(p, 1 / rim.length), new Vector3()) }; }, { rim, heart } = edge(rung), near = edge(0), n = rim.length;
  const line = lineOf(stem.points, true), d = (far ? line.T.at(-1) : line.T[0].clone().negate()).clone(), x = near.rim[0].p.clone().sub(near.heart).normalize(), y = new Vector3().crossVectors(d, x), mean = rim.reduce((m, { p }) => m + p.distanceTo(heart), 0) / n; // (the picture lies the same way round on every level)
  const C = rim.map(({ p, under, bark }) => { const e = p.clone().sub(heart), a = Math.atan2(e.dot(y), e.dot(x)) + SCAN.turn; return { p, under, e, cos: Math.cos(a), sin: Math.sin(a), edge: lerp(SCAN.bare, SCAN.bark, smooth(0.35, 0.65, bark)) }; });
  const brim = clamp(1 - WORN / mean, 0.85, 0.98), K = [...(rot ? SINKS[rung] : []), ...(rung < 2 ? [brim] : []), 1], hole = HOLES[lying(stem) ? 0 : 1], deep = (k) => rot * mean * sunkAt(hole, k), slope = (k) => (deep(k + 0.02) - deep(k - 0.02)) / (0.04 * mean);
  const reads = (c, k) => [lerp(u0, u1, 0.5 + c.edge * k * c.cos), lerp(v0, v1, 0.5 + c.edge * k * c.sin)], lit = (sunk) => clamp(0.95 - 9 * sunk, 0.07, 1);
  const put = (p, nrm, at, shade) => { S.pos.push(p.x, p.y, p.z); S.nrm.push(nrm.x, nrm.y, nrm.z); S.uv.push(...at); S.shade.push(shade); return S.n++; }, round = (a, b) => { for (let j = 0; j < n; j++) { const j1 = (j + 1) % n; S.tri(a[j], a[j1], b[j]); S.tri(a[j1], b[j1], b[j]); } };
  const middle = put(heart.clone().addScaledVector(d, -deep(0)), d, reads(C[0], 0), lit(deep(0))), worn = rung < 2; let before = null;
  for (const k of worn ? K.slice(0, -1) : K) {
    const ring = C.map((c) => put(k === 1 ? c.p : heart.clone().addScaledVector(c.e, k).addScaledVector(d, -deep(k)), d.clone().addScaledVector(c.e.clone().normalize(), slope(k)).normalize(), reads(c, k), lit(deep(k))));
    if (before) round(before, ring); else for (let j = 0; j < n; j++) S.tri(middle, ring[j], ring[(j + 1) % n]); before = ring;
  }
  if (worn) C.forEach((a, j) => { // its edge, each piece leaning over to its own piece of the flank
    const j1 = (j + 1) % n, b = C[j1], flank = b.p.clone().sub(a.p).cross(a.under.clone().sub(a.p)).normalize(); if (flank.dot(a.e) + flank.dot(b.e) < 0) flank.negate(); flank.add(d).normalize();
    const [q, r] = [a, b].map((c) => put(c.p, flank, reads(c, 1), lit(0))); S.tri(before[j], before[j1], q); S.tri(before[j1], r, q);
  });
  // from its edge it goes on a few millimetres under the skin, square to it all round, also where bark ends in a step; and deeper where a groove twists the skin between two corners
  const next = (j) => C[(j + 1) % n], wall = C.map((c, j) => next(j).p.clone().sub(c.p).cross(c.under.clone().sub(c.p)).normalize()), way = C.reduce((m, c, j) => m + wall[j].dot(c.e), 0) < 0 ? -1 : 1, twist = C.map((c, j) => c.p.clone().sub(c.under).sub(next(j).p).add(next(j).under).length());
  const hem = C.map((c, j) => { const i = (j + n - 1) % n, m = wall[i].clone().add(wall[j]).normalize(), part = Math.min(0.3, (0.012 * mean) / c.p.distanceTo(c.under)); return c.p.clone().lerp(c.under, part).addScaledVector(m, (-way * (0.006 * mean + part * Math.max(twist[i], twist[j]))) / Math.max(0.4, m.dot(wall[j]))); });
  const out = C.map((c) => c.e.clone().normalize()); round(C.map((c, j) => put(c.p, out[j], reads(c, 1), 0.8)), hem.map((p, j) => put(p, out[j], reads(C[j], 1), 0.6)));
}

/** The sawn ends as pieces for blooms.js. */
export function drawEnds(stems, map) {
  const set = map.pieces.end?.all; if (!set) return []; const out = [];
  for (const stem of stems) for (const [far, rot] of stem.ends ?? []) {
    const scan = set[lying(stem) ? 0 : set.length - 1], lods = FELLED.map((_, rung) => { const S = new Shape(map); drawSheet(S, stem, rung, far, rot, scan.uv); return S.done(); });
    out.push({ stem, lods, as: drawnAs, height: 0, radius: 0.2, foot: 0.2, top: [0, 0], hub: new Vector3(), snow: false, count: {} });
  }
  return out;
}
