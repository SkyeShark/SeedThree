// Weathering: what centuries of wind and ice make of a tree (a bristlecone pine).
//
// weather() goes over a grown skeleton. The bark has died back to a strip that climbs the trunk as its grain does, in a spiral, and thins out at its edges
// (`strip`: how much of the girth it covers at the ground). A limb that stands on it lives and keeps its shoots, its foot wrapped in bark; the others died with the bark
// beneath them, and so did the top (`deadTop`). What is dead stands on as bare wood: some limbs snapped off short, some worn thin, some with their crooked
// twigs still on them, stubs where the rest were. The top of the trunk has broken off, and splinters stand round the break. The trunk is a
// bundle of cords wound round one another (`flutes`: how deep the hollows between them are, `twist`), its roots run out over the ground.
//
// What it makes of a stem is geometry: stem.wood, drawn by old-wood.js (there: what it holds). `bare` is 1 on dead wood, which carries no shoots.
// The colours and the relief of the bare wood are bare-wood.js's.

import { BufferGeometry, BufferAttribute, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three/webgpu';
import { around, barkOn, clamp, cordAt, cordsOf, layColumns, lerp, lineAt, lineOf, mixAt, reachOf, smooth, turnAt } from './old-wood.js';
import { woodTint } from './bare-wood.js';

const TAU = Math.PI * 2, UP = new Vector3(0, 1, 0);

const DEFAULTS = {
  strip: 0.35,        // the share of the trunk's girth under living bark, at the ground
  twist: 0.09,        // turns of the grain in a metre of trunk
  deadTop: 0.72,      // from this share of the height nothing lives
  flutes: 0.12,       // how deep the hollows between the trunk's cords are
  spikes: [0.45, 0.95], // how much of a dead limb is left (share of its length); of those that snapped, less
  snags: 0.55,        // how many of a dead limb's own branches still stand
  crooked: 0.5,       // how far dead wood winds from side to side (0..1)
  stubs: 1,           // how many stumps of limbs stand on the trunk (x)
  roots: 1,           // how far its roots run out over the ground (x)
  sink: 0.12,         // how deep the tree stands in the ground (the species' plantSink)
  limbs: null,        // how many limbs still stand, living and dead; the others have fallen (null: all)
  base: 0,            // below this share of the height none is left
  last: 0.5,          // the last four that live stand below this share of the height
};

/** Weathers a skeleton; returns the stems that are left (the same objects, most of them reshaped) and the stubs, splinters and roots that have joined them. */
export function weather(stems, cfg, rng) {
  const c = { ...DEFAULTS, ...cfg }, trunk = stems.find((s) => s.level === 0); if (!trunk || (!(c.strip < 1) && !(c.deadTop < 1))) return stems; // (a young tree: nothing has died yet)
  const kids = new Map(); for (const s of stems) { if (!kids.has(s.parentId)) kids.set(s.parentId, []); kids.get(s.parentId).push(s); }
  const gone = new Set(), drop = (s) => { gone.add(s); for (const k of kids.get(s.id) ?? []) drop(k); }, carry = (s, f) => { f(s); for (const k of kids.get(s.id) ?? []) carry(k, f); };
  const old = clamp((1 - c.strip) * 1.15), more = []; let id = stems.reduce((m, s) => Math.max(m, s.id), 0);
  const add = (on, level, points, radii, wind, wood, extra = {}) => { const s = { level, points, radii, orients: points.map(() => new Quaternion()), winds: points.map((_, i) => wind[Math.min(i, wind.length - 1)]), length: lineOf(points).long, radialSegments: 5, lobes: 0, lobeDepth: 0, maxLevel: trunk.maxLevel, openTip: true, role: null, id: ++id, parentId: on.id, bare: 1, wood, ...extra }; more.push(s); return s; };

  const stream = (name) => rng.own(name); // (every part draws from its own: while the tree ages, limbs die and stubs come, and none of the others changes for it)

  // ---- the trunk: its line, its broken top, its cords ----
  const first = trunk.points.map((p) => p.clone()), firstLong = lineOf(first).long; wind(trunk, c.crooked * 0.35, 0.6, stream('line'));
  const keep = c.deadTop < 1 ? 1 - (1 - c.deadTop) * stream('top').range(0.34, 0.62) : 1, fine = finer(trunk, (s) => (s < 0.7 ? 0.07 : 0.105)); Object.assign(trunk, cutOff(fine, keep));
  const below = 0.22; trunk.points.unshift(trunk.points[0].clone().addScaledVector(UP, -below)); for (const k of ['radii', 'winds', 'orients']) trunk[k].unshift(trunk[k][0]); // (no slope of the ground lays its foot bare)
  const stands = lineOf(trunk.points).long, top0 = trunk.radii.at(-1); if (keep < 1) finish(trunk, stream('break'), true, clamp(top0 * stream('how far it tore').range(4, 7), 0.4, 1.5));
  const line = lineOf(trunk.points, true), hand = stream('hand').next() < 0.5 ? -1 : 1, girth = trunk.radii.map((r, i) => r * (1 + 0.05 * Math.sin(line.arc[i] * 2.3 + hand) + 0.03 * Math.sin(line.arc[i] * 5.1))); trunk.radii = girth;
  const radius = (s) => mixAt(trunk.radii, lineAt(line, s)), windAt = (s) => mixAt(trunk.winds, lineAt(line, s)), flat = trunk.foot ? { ...trunk.foot, sink: c.sink } : null;
  const g = stream('grain'), w = trunk.wood = { upright: true, cords: cordsOf(stream('cords'), g.int(7, 9), { fine: radius(line.long * 0.3) / 0.075, clefts: 0.45, apart: true }), depth: Math.min(1.2, c.flutes * 4.6), fine: Math.min(0.3, c.flutes * 1.9), turn: TAU * c.twist * hand, sway: [g.range(0.08, 0.2), g.range(0, TAU), g.range(0.8, 1.5)], curl: 0.035 * smooth(0, 0.5, old), curls: [g.range(5.5, 8), g.range(0, TAU), g.range(0, TAU)], knots: [], bark: null, tones: [-0.16, 0.12], v: g.range(0, 3), below, end: trunk.end ?? null }; delete trunk.end;
  { const f = stream('flares'), n = f.int(4, 7), from = f.range(0, TAU); w.flares = Array.from({ length: n }, (_, i) => { const at = from + ((i + f.vary(0, 0.34)) / n) * TAU; return { at, wide: f.range(0.15, 0.32), much: f.next() < 0.25 ? f.range(0.2, 0.45) : f.range(0.6, 1.3), high: f.range(0.55, 1.25) }; }); }
  w.scars = w.cords.flatMap((k, i) => k.parts.map((part, j) => { const own = stream(`scar ${i} ${j}`); if (own.next() >= 0.45 * old) return null; const long = own.range(0.25, 1.3), from = own.range(0.5, Math.max(0.6, line.long - long)); return { part, from, to: from + long, deep: own.range(0.1, 0.3) }; }).filter(Boolean));
  const crests = w.cords.flatMap((k) => k.parts.map((p) => k.at + (k.half * (p.a + p.b)) / 2)), crestBy = (phi) => crests.reduce((a, b) => (Math.abs(around(b - phi)) < Math.abs(around(a - phi)) ? b : a));
  const surface = (phi, s, sunk) => { const q = lineAt(line, s), th = phi + turnAt(w, s), out = q.n.clone().multiplyScalar(Math.cos(th)).addScaledVector(q.b, Math.sin(th)), [i, x] = cordAt(w, phi); return { at: q.p.clone().addScaledVector(out, reachOf(w, i, x, s, radius(s), flat)[0] - sunk), out, up: q.t }; };

  // ---- which limbs live: those that stand nearest to the strip; the others die one after another, the farthest first, and fall sooner or later ----
  // (`side`: where a limb stands to the grain. It is a fact of the tree and the same at every age, so the strip stays where it is and nobody rises from the dead.)
  const whole = lineOf(first, true), grown = (kids.get(trunk.id) ?? []).map((limb) => {
    const share = nearest(first, limb.points[0]).arc / firstLong, s = below + share * ((stands - below) / keep), to = limb.points[Math.min(3, limb.points.length - 1)].clone().sub(limb.points[0]), angle = (q) => Math.atan2(to.dot(q.b), to.dot(q.n));
    return { limb, share, s, side: angle(lineAt(whole, share * firstLong)) - w.turn * share * firstLong, angle };
  }), top = below + c.deadTop * firstLong;
  const places = stream('strip'), here = places.range(0, TAU), at = w.cords.map((k) => k.at).reduce((a, b) => (Math.abs(around(b - here)) < Math.abs(around(a - here)) ? b : a)); // (on the crest of one of its cords)
  const inTurn = [...grown].sort((a, b) => Math.abs(around(a.side - at)) - Math.abs(around(b.side - at))), stand = Math.min(grown.length, c.limbs ?? grown.length), many = Math.round(stand * clamp(c.strip * 1.7 + 0.06)), half = Math.PI * c.strip;
  const there = (l) => l.s <= stands - 0.12, living = new Set([...inTurn.slice(0, many), ...inTurn.filter((l) => l.share < c.last).slice(0, 4)].filter((l) => l.s < top && there(l))); // (the last four are chosen from the first)
  const falls = (l) => inTurn.indexOf(l) / grown.length + stream(l.limb.key ?? `limb ${l.limb.id}`).own('falls').vary(0, 0.35) + (l.share < c.base ? 2 : 0), fallen = new Set(grown.filter((l) => !living.has(l)).map((l) => [falls(l), l]).sort((a, b) => b[0] - a[0]).slice(0, grown.length - stand).map((x) => x[1]));
  const limbs = grown.filter((l) => { if (there(l) && !fallen.has(l)) return true; drop(l.limb); return false; }); for (const l of limbs) { l.q = lineAt(line, l.s); l.phi = l.angle(l.q) - turnAt(w, l.s); }
  if (c.strip > 0.01) w.bark = { strips: [{ at, half: Math.min(3.6, half * 1.35), top: Math.min(top, stands), foot: -1 }], feet: [], lift: 0.012 + 0.03 * radius(line.long * 0.2), torn: [smooth(0.75, 0.2, c.strip), places.range(0, TAU)] };

  // ---- limbs: they leave the trunk along its grain ----
  for (const l of limbs) {
    const { limb, s, q } = l, mine = stream(limb.key ?? `limb ${limb.id}`), lives = living.has(l), room = lives ? Math.max(half, 0.3) + 0.25 : Math.PI, wish = lives ? at + clamp(around(l.phi - at), -room, room) : l.phi, phi = lives ? wish : crestBy(wish), turn = around(phi - l.phi) * (lives ? 0.45 : 0.6);
    const spin = new Quaternion().setFromAxisAngle(q.t, -turn), from = lineAt(lineOf(first), nearest(first, limb.points[0]).arc).p;
    carry(limb, (x) => { for (const p of x.points) p.sub(from).applyQuaternion(spin).add(q.p); x.orients = x.orients.map((o) => spin.clone().multiply(o)); });
    const R = radius(s), r = Math.min(limb.radii[0] * (lives ? 1 : 1.12), R * 0.4), path = leave(limb, r, phi, s, { surface, line, radius, windAt }); if (!path) { drop(limb); continue; }
    const before = limb.points.map((p) => p.clone()), long = limb.length; Object.assign(limb, path); if (r > 0.02) w.knots.push({ phi, s: s + r * 0.3, r: r * 1.05 });
    if (lives) {
      limb.wood = limbWood(mine.own('wood'), r, hand, 0.32); limb.wood.bark = { strips: [{ at: mine.own('bark').range(0, TAU), half: lerp(4.4, 2.2, clamp(old * 1.1)), top: 99, foot: -9 }], feet: [], lift: 0.08 * r }; w.bark?.feet.push({ phi, s, r: Math.max(0.04, r * lerp(0.6, 1.15, clamp(c.strip / 0.3))) });
      unbend(limb); for (const twig of kids.get(limb.id) ?? []) { seat(twig, limb, kids); const k = Math.min(1, (0.009 + 0.0075 * twig.length) / twig.radii[0]); twig.radii = twig.radii.map((x) => Math.max(0.002, x * k)); for (const key of ['points', 'radii', 'winds', 'orients']) twig[key] = twig[key].filter((_, i, a) => i % 2 === 0 || i === a.length - 1); } // (a living shoot is thin and lies in its needles: every other ring will do)
      layColumns(limb, { sides: 7, flanks: r > 0.05 ? 1 : 0 }); continue;
    }
    // dead: snapped off short, or worn thin, or with its twigs still on it
    limb.bare = 1; const kind = mine.next(), snapped = kind < 0.42, share = mine.range(...c.spikes) * (snapped ? mine.range(0.32, 0.6) : 1), start = path.free, total = limb.length;
    const twigs = (kids.get(limb.id) ?? []).map((t) => ({ t, f: nearest(before, t.points[0]).arc / long }));
    const left = snapped ? mine.range(0.78, 0.95) : mine.range(0.3, 0.5), torn = snapped || mine.next() < 0.45, ends = clamp(2 * r * left * (torn ? mine.range(2.1, 4.2) : mine.range(2, 3.6)), 0.05, 1.3); // (it breaks along its grain: over two to five times its thickness)
    limb.wood = limbWood(mine.own('wood'), r, hand, 0.5); crooked(limb, start, start + Math.max(3 * r, (total - start) * share - 0.7 * ends), c.crooked, mine.own('line'), left); finish(limb, mine.own('end'), torn, ends); unbend(limb); layColumns(limb, { sides: r > 0.02 ? 6 : 5, flanks: r > 0.07 ? 2 : r > 0.045 ? 1 : 0 });
    if (torn && r * left > 0.022) slivers(limb, ends * mine.range(1, 1.5), mine.int(2, r * left > 0.06 ? 6 : 4), mine.own('slivers'));
    const own = lineOf(limb.points), sound = own.long - ends * 0.8, stand = snapped ? c.snags * 0.6 : c.snags * (kind > 0.75 ? 1.5 : 1);
    for (const { t, f } of twigs) {
      const s1 = start + (total - start) * f, its = stream(t.key ?? `twig ${t.id}`); if (its.next() > stand || s1 > sound) { drop(t); if (s1 < sound && its.next() < 0.5) stub(limb, own, s1, its.range(0.25, 0.5) * mixAt(limb.radii, lineAt(own, s1)), 0.03, 0.12, 4, its); continue; }
      const q1 = lineAt(own, s1), move = q1.p.clone().sub(t.points[0]); carry(t, (x) => { for (const p of x.points) p.add(move); }); for (const k1 of kids.get(t.id) ?? []) drop(k1);
      const r1 = Math.min(t.radii[0] * 1.25, mixAt(limb.radii, q1) * 0.6), n = t.radii.length - 1; t.radii = t.radii.map((_, i) => r1 * (1 - 0.72 * (i / n))); t.bare = 1; t.wood = thinWood(its.own('wood'), r1 > 0.012 ? 5 : 4); crooked(t, 0, lineOf(t.points).long * its.range(0.3, 0.95), c.crooked * 1.25, its.own('line'), 0.35); finish(t, its.own('end'), r1 > 0.01, t.radii.at(-1) * its.range(5, 9)); unbend(t); layColumns(t, { sides: r1 > 0.012 ? 5 : 4 });
      if (kind > 0.6) { const tl = lineOf(t.points); for (let k1 = its.int(1, 3); k1 > 0; k1--) { const s2 = tl.long * its.range(0.25, 0.9); stub(t, tl, s2, mixAt(t.radii, lineAt(tl, s2)) * 0.6, 0.05, 0.2, 3, its); } }
    }
  }
  layColumns(trunk, { flanks: 2 }); if (keep < 1) { const b = stream('splinters'); slivers(trunk, (line.long - stands) * b.range(0.8, 1.2), b.int(5, 8), b); }

  // ---- what stands round the break, stubs on the trunk, roots ----
  if (keep < 1) for (let all = stream('spires'), n = all.int(2, 3), turn = all.range(0, TAU), i = 0; i < n; i++) {
    const own = stream(`spire ${i}`), phi = crestBy(turn + (i * TAU) / n + own.vary(0, 0.5)), r = top0 * own.range(0.32, 0.5), s = stands - own.range(0.5, 0.9), a = surface(phi, s, r * 1.3), b = surface(phi, stands - 0.1, r * 0.75), long = own.range(0.45, 1.5) * (1 + top0 * 2), lean = own.range(0.12, 0.4), P = [a.at, b.at], R = [r * 0.2, r * 1.02], dir = b.up.clone().addScaledVector(b.out, lean).normalize();
    for (let k = 1; k <= 6; k++) { P.push(b.at.clone().addScaledVector(dir, (long * k) / 6).addScaledVector(b.out, 0.12 * long * (k / 6) ** 2)); R.push(r * lerp(1, 0.4, k / 6)); }
    const spire = add(trunk, 1, P, R, [windAt(stands)], limbWood(own.own('wood'), r, hand, 0.5)); crooked(spire, a.at.distanceTo(b.at), 99, c.crooked * 0.9, own.own('line'), 0.45); finish(spire, own.own('end'), own.next() < 0.6, spire.radii.at(-1) * own.range(4, 10)); unbend(spire); layColumns(spire, { sides: 6, flanks: 1 });
  }
  for (let i = 0, n = Math.round(stream('stubs').range(6, 11) * old * c.stubs * clamp(line.long / 7, 0.5, 1.4)); i < n; i++) {
    const own = stream(`stub ${i}`), s = below + Math.max(0.9, (stands - below) * own.range(0.12, 0.95)), phi = crestBy(own.range(0, TAU)); if (barkOn(w, phi, s, radius(s)) > 0.3 || w.knots.some((q) => Math.hypot(around(q.phi - phi) * radius(s), q.s - s) < 0.2 + 2.5 * q.r)) continue; // (never two together)
    const r = Math.min(radius(s) * 0.2, own.range(0.018, 0.05)), long = r * own.range(1.5, 6), q = surface(phi, s, r * 1.6), dir = q.out.clone().addScaledVector(q.up, own.range(0.1, 1.1)).normalize(), side = new Vector3().crossVectors(dir, q.up).normalize().multiplyScalar(own.vary(0, 0.3)), p = q.at.clone().addScaledVector(q.out, r * 1.7).addScaledVector(q.up, r * 0.5);
    const t = add(trunk, trunk.maxLevel, [q.at.clone().addScaledVector(q.out, -r), q.at, p, p.clone().addScaledVector(dir, long * 0.5).addScaledVector(side, long * 0.3)], [r, r * 2, r * 1.35, r], [windAt(s)], thinWood(own.own('wood'), 7)); finish(t, own.own('end'), false, r * own.range(3, 7)); unbend(t); layColumns(t, { sides: 7 }); w.knots.push({ phi, s, r: r * 1.15 });
  }
  if (c.roots > 0) roots(trunk, { w, c, rng: stream('roots'), apart: true, line, radius, surface, add, hand, old });
  const all = [...stems.filter((s) => !gone.has(s)), ...more], by = new Map(all.map((s) => [s.id, s])); for (const s of all) { const on = by.get(s.parentId); if (on?.wood) rooted(s, on, on === trunk ? flat : null); }
  return all;

  // what stands beside the longest splinter where a thick limb has torn off: thinner ones, each as long as it pleases, along the grain
  function slivers(on, long, many, its) {
    const line1 = lineOf(on.points, on.wood.upright), e = on.wood.end, q = lineAt(line1, e.from), r = mixAt(on.radii, q), base = e.phi + turnAt(on.wood, e.from);
    for (let i = 0; i < many; i++) {
      const rng = its.own(i), a = base + (rng.next() < 0.5 ? -1 : 1) * rng.range(0.35, 2.4), out = q.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(q.b, Math.sin(a)), thin = r * rng.range(0.13, 0.3), run = long * rng.range(0.35, 1.05), sway = new Vector3(rng.vary(0, 1), rng.vary(0, 1), rng.vary(0, 1)).multiplyScalar(run * 0.07), at = (k, sunk) => lineAt(line1, e.from + run * k).p.addScaledVector(out, r * (0.92 - sunk)); if (thin < 0.004) continue;
      const P = [at(-0.45, 0.5), at(-0.05, 0.12), at(0.3, 0.05).addScaledVector(sway, 0.3), q.p.clone().addScaledVector(q.t, run * 0.7).addScaledVector(out, r * (0.95 + 0.12 * rng.next())).addScaledVector(sway, 0.7), q.p.clone().addScaledVector(q.t, run).addScaledVector(out, r * (1 + 0.25 * rng.next())).add(sway)];
      const t = add(on, trunk.maxLevel, P, [thin * 0.6, thin * 1.5, thin * 1.25, thin * 0.8, thin * 0.2], [mixAt(on.winds, q)], thinWood(rng, 4)); t.wood.tones = [0.1, 0.35]; t.wood.turn = 0; layColumns(t, { sides: 4 });
    }
  }
  function stub(on, along, s, r, least, most, sides, rng) {
    const q = lineAt(along, s), a = rng.range(0, TAU), dir = q.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(q.b, Math.sin(a)).addScaledVector(q.t, rng.range(0.1, 1.1)).normalize(), long = rng.range(least, most) * (1 + r * 12), bend = new Vector3(rng.vary(0, 1), rng.vary(0, 1), rng.vary(0, 1)).multiplyScalar(long * 0.22), P = [q.p, q.p.clone().addScaledVector(dir, long * 0.55 + r).add(bend), q.p.clone().addScaledVector(dir, long + r)];
    const t = add(on, trunk.maxLevel, P, [r * 1.15, r * 0.9, r * 0.6], [mixAt(on.winds, q)], thinWood(rng, sides)); finish(t, rng, false, r * 3); layColumns(t, { sides }); return t;
  }
}

// ---- lines ---------------------------------------------------------------------------

/** Where on a polyline a place lies nearest: { arc, far }. */
function nearest(points, p) {
  let best = Infinity, arc = 0, run = 0; const d = new Vector3(), q = new Vector3();
  for (let i = 1; i < points.length; i++) { d.subVectors(points[i], points[i - 1]); const long = d.length(), t = clamp(q.subVectors(p, points[i - 1]).dot(d) / Math.max(1e-12, long * long)), far = q.copy(points[i - 1]).addScaledVector(d, t).distanceTo(p); if (far < best) { best = far; arc = run + t * long; } run += long; }
  return { arc, far: best };
}
/** A stem's line with more points, `gap(s)` metres apart, on a smooth curve through its own. */
function finer(stem, gap) {
  const P = stem.points, n = P.length, points = [P[0].clone()], radii = [stem.radii[0]], winds = [stem.winds[0]], orients = [stem.orients[0]]; let run = 0;
  for (let i = 0; i < n - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n - 1, i + 2)], long = b.distanceTo(c), k = Math.max(1, Math.round(long / gap(run)));
    for (let j = 1; j <= k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t, f = (x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t2 + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t3); points.push(new Vector3(f('x'), f('y'), f('z'))); radii.push(lerp(stem.radii[i], stem.radii[i + 1], t)); winds.push(lerp(stem.winds[i], stem.winds[i + 1], t)); orients.push(stem.orients[i]); }
    run += long;
  }
  return { points, radii, winds, orients };
}
/** The lower `share` of a line. */
function cutOff(lists, share) { const n = Math.max(3, Math.round((lists.points.length - 1) * share) + 1), out = {}; for (const [k, v] of Object.entries(lists)) out[k] = v.slice(0, n); return { ...out, length: lineOf(out.points).long }; }

/** Bends a stem from side to side on its way, more the farther out: `much` of its length at most, from the share `from` on. */
function wind(stem, much, from, rng) {
  const P = stem.points, n = P.length - 1, long = stem.length ?? P[0].distanceTo(P[n]), a = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)], f = [rng.range(3.5, 6.5), rng.range(4, 7.5), rng.range(3.5, 6.5)];
  for (let i = 1; i <= n; i++) { const t = i / n, k = much * 0.09 * long * smooth(from * 0.6, 1, t) ** 0.7; if (k <= 0) continue; P[i].x += k * Math.sin(f[0] * t + a[0]); P[i].y += k * 0.8 * Math.sin(f[1] * t + a[1]); P[i].z += k * Math.sin(f[2] * t + a[2]); }
}
/** Sets a stem that grew on another back on it, wherever that has moved to, with all that grows on it. */
function seat(stem, on, kids) {
  const p = stem.points[0], q = lineAt(lineOf(on.points), nearest(on.points, p).arc).p, by = q.sub(p), move = (s) => { for (const x of s.points) if (x !== by) x.add(by); for (const k of kids.get(s.id) ?? []) move(k); }; move(stem);
}

/** Draws a stem's beginning into the wood it grew from, as deep as that really is there (its hollows and its thinning end lie deeper than its girth says), and lets it come out of it at its full width. */
export function rooted(stem, on, foot) {
  const w = on.wood, line = lineOf(on.points, w.upright), end = w.end, P = stem.points, before = lineOf(P).long, last = end ? lerp(end.from, line.long, end.torn ? 0.25 : 0.5) : lerp(line.long, line.arc.at(-2), 0.6); // (`last`: farther out there is hardly any wood left to stand in)
  const at = (p) => { // how far p lies from the middle, and how far the wood goes there at the least
    const s = nearest(on.points, p).arc, q = lineAt(line, s), r = mixAt(on.radii, q), out = p.clone().sub(q.p), far = out.length(), phi = Math.atan2(out.dot(q.b), out.dot(q.n)) - turnAt(w, s), least = w.cords.length ? Math.min(...[-0.3, -0.15, 0, 0.15, 0.3].map((d) => reachOf(w, ...cordAt(w, phi + d), s, r, foot)[0])) : r * Math.min(...w.uneven);
    return { q, out, far, least: least * (end && s > end.from ? Math.max(0.1, 1 - (s - end.from) / (line.long - end.from)) : 1) };
  }, a = at(P[0]);
  if (nearest(on.points, P[0]).arc > last) { P[0].copy(lineAt(line, last).p); if (w.open && !end) P[0].addScaledVector(a.out, Math.min(1, (0.45 * a.least) / a.far)); /* (a sawn trunk is as wide there as below) */ } else if (a.far > 0.45 * a.least) P[0].copy(a.q.p).addScaledVector(a.out, (0.45 * a.least) / a.far);
  const b = at(P[1]); if (stem.wood && b.far > 1.15 * b.least) for (let t = 0.05; t < 0.9; t += 0.05) { const p = P[0].clone().lerp(P[1], t), c = at(p); if (c.far < 0.72 * c.least) continue; P.splice(1, 0, p); if (stem.wood.whole) stem.wood.whole++; stem.radii.splice(1, 0, Math.max(stem.radii[0], stem.radii[1])); stem.winds.splice(1, 0, stem.winds[0]); stem.orients.splice(1, 0, stem.orients[0]); break; }
  stem.length = lineOf(P).long; if (stem.wood?.end) stem.wood.end.from += stem.length - before;
  if (stem.wood) { let i = 1; while (i < P.length - 2) { const b = at(P[i + 1]); if (b.far > b.least || nearest(on.points, P[i + 1]).arc > last) break; i++; } stem.wood.out = i; } // (the last of its rings under the other's skin: from here on it shows)
}

/**
 * A limb's line, from under the trunk's skin up along its grain, out of it, and over into the limb's own direction; null for one that never comes out.
 * `free`: how far along it is when it stands free.
 */
function leave(limb, r, phi, s, { surface, line, radius, windAt }) {
  const P = limb.points, run = clamp(r * 8.5, 0.2, Math.min(1.5, s * 0.7)), out = surface(phi, s, r * 0.45); let k = -1;
  for (let i = 1; i < P.length - 1; i++) { const q = nearest(line.points, P[i]); if (q.far > radius(q.arc) * 1.02 + r * 1.6 && P[i].distanceTo(out.at) > r * 2.2) { k = i; break; } }
  if (k < 0) return null;
  const points = [], winds = [], radii = [], grown = limb.radii, scale = r / grown[0], put = (p, w, x) => { points.push(p); winds.push(w); radii.push(x); };
  for (const [t, sunk, thick] of [[1, 1.5, 0.2], [0.76, 1.2, 0.72], [0.5, 0.98, 0.98], [0.25, 0.72, 1.12], [0, 0.45, 1.18]]) put(surface(phi, s - run * t, r * sunk).at, windAt(s - run * t), r * thick);
  const a = out.at, b = P[k], far = a.distanceTo(b), ta = out.up.clone().multiplyScalar(0.85).addScaledVector(out.out, 0.75).normalize().multiplyScalar(far * 1.15), tb = P[k + 1].clone().sub(P[k - 1]).normalize().multiplyScalar(far), steps = clamp(Math.round(far / Math.max(0.07, r * 0.75)), 3, 10);
  for (let j = 1; j <= steps; j++) { const t = j / steps, t2 = t * t, t3 = t2 * t; put(new Vector3().addScaledVector(a, 2 * t3 - 3 * t2 + 1).addScaledVector(ta, t3 - 2 * t2 + t).addScaledVector(b, 3 * t2 - 2 * t3).addScaledVector(tb, t3 - t2), lerp(windAt(s), limb.winds[k], t), r * lerp(1.2, Math.max(0.5, (grown[k] * scale) / r), Math.min(1, t * 1.5))); }
  for (let i = k + 1; i < P.length; i++) put(P[i].clone(), limb.winds[i], grown[i] * scale);
  return { points, winds, radii, orients: points.map((_, i) => limb.orients[Math.min(limb.orients.length - 1, Math.max(0, i - (points.length - limb.orients.length)))]), length: lineOf(points).long, free: lineOf(points.slice(0, 6)).long };
}

/** Makes of a stem's line, from `from` metres to `to`, short stiff pieces at angles to one another, and wears it down unevenly to `left` of its girth at the end. */
function crooked(stem, from, to, much, rng, left) {
  const line = lineOf(stem.points), end = Math.min(to, line.long), r0 = mixAt(stem.radii, lineAt(line, from)), points = [], radii = [], winds = [], stops = [from]; for (let i = 0; i < line.arc.length && line.arc[i] < from - 1e-4; i++) { points.push(stem.points[i]); radii.push(stem.radii[i]); winds.push(stem.winds[i]); }
  const steps = rng.own('steps'), turns = rng.own('turns'), bows = rng.own('bows'); let s = from; while (s < end - 1e-3) { s += Math.max(0.05, steps.range(0.55, 1.7) * clamp(r0 * 5.5, 0.09, 0.34)); stops.push(Math.min(s, end)); } if (stops.length > 2 && stops.at(-1) - stops.at(-2) < 0.05) stops.splice(-2, 1);
  const way = stops.map((x, i) => { const q = lineAt(line, x), size = i && x < line.long ? much * 0.34 * (x - stops[i - 1]) * smooth(0, 0.35, x - from + 0.12) : 0, a = turns.range(0, TAU); return { x, p: q.p.addScaledVector(q.n, size * Math.cos(a)).addScaledVector(q.b, size * Math.sin(a)), q }; });
  const uneven = rng.range(0, TAU), girth = (x) => { const t = clamp((x - from) / Math.max(1e-6, end - from)); return r0 * lerp(1, left, t ** 0.85) * (1 + 0.1 * Math.sin(x * 9 + uneven) * smooth(0, 0.2, t)); }, put = (p, x) => { points.push(p); radii.push(Math.max(0.0025, girth(x))); winds.push(mixAt(stem.winds, lineAt(line, Math.min(x, line.long)))); };
  put(way[0].p, way[0].x);
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1], b = way[i], c = way[i + 1], long = b.x - a.x; if (long > 0.26) put(a.p.clone().lerp(b.p, 0.5).addScaledVector(b.q.n, bows.vary(0, 0.05 * much * long)).addScaledVector(b.q.b, bows.vary(0, 0.05 * much * long)), a.x + long / 2);
    if (!c) { put(b.p, b.x); continue; } const back = Math.min(0.24 * long, 0.08), on = Math.min(0.24 * (c.x - b.x), 0.08); const p = b.p.clone().lerp(a.p, back / long), q = b.p.clone().lerp(c.p, on / Math.max(1e-6, c.x - b.x)); put(p, b.x - back); if (r0 > 0.05) put(p.clone().add(q).addScaledVector(b.p, 2).multiplyScalar(0.25), b.x); put(q, b.x + on);
  }
  Object.assign(stem, { points, radii, winds, orients: points.map((_, i) => stem.orients[Math.min(i, stem.orients.length - 1)]), length: lineOf(points).long });
}

/** Gives a stem its end: on from where it stops, over `long` metres, torn along its grain to a splinter or worn to a point. */
export function finish(stem, rng, torn, long) {
  const P = stem.points, n = P.length, r = stem.radii[n - 1], p = P[n - 1], T = p.clone().sub(P[n - 2]).normalize(), q = lineAt(lineOf(P), 1e9), a = rng.range(0, TAU), bend = q.n.multiplyScalar(Math.cos(a)).addScaledVector(q.b, Math.sin(a)).multiplyScalar(0.1), from = lineOf(P).long, steps = r > 0.05 ? [0.12, 0.27, 0.43, 0.6, 0.77, 0.91, 1] : r > 0.016 ? [0.3, 0.62, 0.86, 1] : [0.6, 1];
  for (const t of steps) { P.push(p.clone().addScaledVector(T, long * t).addScaledVector(bend, long * t * t)); stem.radii.push(r * (1 - 0.1 * t)); stem.winds.push(stem.winds[n - 1]); stem.orients.push(stem.orients[Math.min(n, stem.orients.length) - 1]); }
  (stem.wood ?? stem).end = { from, torn, phi: rng.range(0, TAU), off: rng.range(0, 0.4), chance: rng.int(1, 999), steps: stepsOf(rng) }; stem.length = lineOf(P).long;
}
const stepsOf = (rng) => { const n = rng.int(2, 3), much = Array.from({ length: n }, () => rng.range(0.5, 1.5)), sum = much.reduce((a, b) => a + b, 0); return much.map((m, i) => [(i + rng.range(0.35, 0.75)) / n, m / sum]); };
/** By how much a stem turns, at most, within three of its thicknesses (radians). */
export function curlOf(stem) { const { arc, T } = lineOf(stem.points); let most = 0; for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length && arc[j] - arc[i] <= 6 * stem.radii[i] + 1e-6; j++) most = Math.max(most, T[i].angleTo(T[j])); return most; }
/** Takes the curl out of a stem: within three of its thicknesses it turns by no more than `most`, from one piece to the next by much less. */
function unbend(stem, most = 1.45) {
  const P = stem.points, axis = new Vector3();
  for (let pass = 0, may = most; pass < 6 && curlOf(stem) > most; pass++, may *= 0.84) {
    const D = [], L = []; for (let i = 1; i < P.length; i++) { D.push(P[i].clone().sub(P[i - 1])); L.push(D[i - 1].length()); D[i - 1].divideScalar(L[i - 1] || 1); }
    for (let i = 1; i < D.length; i++) { const reach = 6 * Math.max(stem.radii[i], stem.radii[i - 1]) + L[i]; for (let j = i - 1, back = 0; j >= 0 && back <= reach; back += L[j], j--) { const now = may * Math.min(1, 0.45 + 0.55 * (back / Math.max(1e-6, reach))), a = D[i].angleTo(D[j]); if (a > now) { axis.crossVectors(D[i], D[j]); if (axis.lengthSq() < 1e-9) axis.set(D[i].y, -D[i].x, 0.01); D[i].applyAxisAngle(axis.normalize(), a - now); } } }
    for (let i = 1; i < P.length; i++) P[i].copy(P[i - 1]).addScaledVector(D[i - 1], L[i - 1]);
  }
}

// ---- wood ----------------------------------------------------------------------------

const colourOf = (rng) => { const k = rng.next(); return k < 0.5 ? rng.range(0.42, 0.62) : k < 0.78 ? rng.range(0.68, 0.95) : rng.range(0.1, 0.32); };
/** A limb of cords: how thick it is says how many. */
export function limbWood(rng, r, hand, depth) {
  if (r < 0.028) return thinWood(rng, 6); const many = rng.int(3, 5), cords = cordsOf(rng.own('cords'), r > 0.07 ? many : 3, { uneven: 0.6, clefts: 0.35, fine: 0.4, apart: true }), tone = colourOf(rng); for (const [i, k] of cords.entries()) k.tone = clamp(tone + rng.own(i).vary(0, 0.2));
  return { upright: false, cords, depth: depth * rng.range(0.7, 1.1), fine: 0.12, turn: hand * rng.range(0.4, 1.7), sway: [rng.range(0.1, 0.4), rng.range(0, TAU), rng.range(1.5, 3)], curl: 0.05, curls: [rng.range(7, 12), rng.range(0, TAU), rng.range(0, TAU)], knots: [], bark: null, end: null, tones: [rng.vary(0, 0.12), rng.vary(0.05, 0.15)], v: rng.range(0, 3) };
}
export const thinWood = (rng, sides) => { const tone = colourOf(rng) - 0.5; return { upright: false, cords: [], uneven: Array.from({ length: sides }, () => rng.range(0.78, 1.18)), depth: 0, fine: 0, turn: rng.vary(0, 1.5), sway: [0, 0, 1], knots: [], bark: null, end: null, tones: [tone, tone + 0.08], v: rng.range(0, 3) }; };

/** Roots that ice and rain have laid bare: from the cords of the foot out over the ground, half sunk in it, and down. (c.under(r), c.thickest: how high one of them may begin, and how thick it may be, on a stump that is low for its girth.) */
export function roots(trunk, { w, c, rng: all0, apart = false, line, radius, surface, add, hand, old }) {
  const R = radius(w.below + 0.4), all = [...w.flares].sort((a, b) => b.much - a.much), many = Math.round(all0.range(2.6, 5.4) * clamp(old * 1.3));
  for (const [nth, k] of all.slice(0, many).entries()) {
    const rng = apart ? all0.own(nth) : all0; // (`apart`: a stream for each, so that one more changes none of the others)
    const grown = clamp(R * rng.range(0.14, 0.27) * k.much, 0.03, 0.2), r = Math.min(grown, c.thickest ?? 1), high = Math.min(rng.range(0.6, 1.2) * Math.min(1, R * 1.4), c.under?.(r) ?? 9), long = c.roots * R * (rng.next() < 0.4 ? rng.range(2.6, 4.6) : rng.range(0.9, 2)) * k.much, wave = [rng.range(0, TAU), TAU / rng.range(0.7, 1.5)], P = [], T = [];
    for (const [t, sunk, thick] of [[1, 1.45, 0.25], [0.8, 1.25, 0.7], [0.62, 1.06, 0.95], [0.45, 0.86, 1.06], [0.29, 0.62, 1.1], [0.14, 0.36, 1.12], [0.04, 0.12, 1.1]]) { P.push(surface(k.at, w.below + c.sink + high * t, r * sunk).at); T.push(r * thick); } // (down its cord to the ground, and out)
    const n = clamp(Math.round(long / 0.13), 5, 14), b = surface(k.at, w.below + c.sink + high * 0.04, 0); let dir = Math.atan2(b.out.z, b.out.x), veer = rng.vary(0, 0.5) * hand, p = P.at(-1).clone();
    for (let i = 1; i <= n; i++) { const t = i / n; if (rng.next() < 0.4) veer = rng.vary(0, 1.2); dir += (veer * long) / n; const x = r * lerp(1.05, 0.28, t ** 0.8) * rng.range(0.88, 1.12), ground = c.sink + x * (0.3 + 0.75 * Math.sin(t * long * wave[1] + wave[0]) * smooth(0, 0.25, t)) - smooth(0.25, 1, t) * (x * 1.7 + 0.035); p = new Vector3(p.x + (Math.cos(dir) * long) / n, lerp(p.y, ground, 0.5), p.z + (Math.sin(dir) * long) / n); P.push(p); T.push(x); }
    const wood = c.wood?.(grown) ?? limbWood(rng.own('wood'), Math.max(r, 0.03), hand, 0.42), bark = barkOn(w, k.at, w.below + 0.3, R); wood.tones = [rng.range(-0.3, -0.05), -0.05]; if (bark > 0.4 && c.strip > 0.4) wood.bark = { strips: [{ at: 0, half: 2.2, top: 99, foot: -9 }], feet: [], lift: 0.05 * r };
    const root = add(trunk, 1, P, T, [0.02, 0], wood, { root: true }); unbend(root, 1.6); layColumns(root, { sides: wood.uneven?.length ?? 7, flanks: r > 0.06 ? 2 : 1 });
  }
}

/** How bare a stem is at height y, on the side the world's angle `side` looks to: 0 under bark, 1 bare. */
export function bareAt(stem, y, side, r) {
  if (!stem.wood) return stem.bare === 1 ? 1 : 0; const w = stem.wood, line = lineOf(stem.points, w.upright), s = nearest(stem.points, new Vector3(0, y, 0)).arc; return 1 - barkOn(w, side - turnAt(w, s), s, r);
}

/**
 * A weathered branch mesh for programs that cannot run its material (an exported .glb), as two plain meshes: the bark, and the bare wood with a picture of
 * its own, its silver, gold and dark hollows in the colours of its corners. They part along the edges of the triangles.
 */
export function deadLayers(mesh, assets, deadTile, name) {
  const g = mesh.geometry, { position, normal, uv, aDead } = g.attributes, index = g.index.array, bare = (v) => Math.min(1, aDead.getX(v));
  const layer = (keep, scale) => {
    const at = new Map(), made = [], out = [];
    for (let i = 0; i < index.length; i += 3) { const t = [index[i], index[i + 1], index[i + 2]]; if ((bare(t[0]) + bare(t[1]) + bare(t[2]) > 1.5) !== keep) continue; for (const v of t) { if (!at.has(v)) { at.set(v, made.length); made.push(v); } out.push(at.get(v)); } }
    if (!out.length) return null;
    const h = new BufferGeometry(), copy = (a, k = 1) => { const n = a.itemSize, b = new Float32Array(made.length * n); made.forEach((v, i) => { for (let c = 0; c < n; c++) b[i * n + c] = a.array[v * n + c] * k; }); return new BufferAttribute(b, n); };
    h.setAttribute('position', copy(position)); h.setAttribute('normal', copy(normal)); h.setAttribute('uv', copy(uv, scale)); if (keep && aDead.itemSize > 2) { const c = new Float32Array(made.length * 3); made.forEach((v, i) => c.set(woodTint(aDead.getY(v), aDead.getZ(v)), i * 3)); h.setAttribute('color', new BufferAttribute(c, 3)); } h.setIndex(out); return h;
  };
  const bark = layer(false, 1), wood = layer(true, 1 / deadTile), out = [];
  if (bark) out.push(Object.assign(new Mesh(bark, mesh.material), { name: `${name}_branches` }));
  if (wood) out.push(Object.assign(new Mesh(wood, new MeshStandardMaterial({ name: 'bare_wood', map: assets.deadTexture ?? null, normalMap: assets.deadNormal ?? null, roughnessMap: assets.deadRoughness ?? null, color: assets.deadTexture ? 0xffffff : 0xb09c82, vertexColors: !!wood.attributes.color, roughness: assets.deadRoughness ? 1 : 0.8, metalness: 0 })), { name: `${name}_bare_wood` }));
  return out;
}
