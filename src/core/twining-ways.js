// What there is to climb for stems that wind (twining.js), and which ways they take over it: a young tree, a fence of rails or of wires, a thicket of their own, the ground.
//
// Each way gives { poles: what can be wound round, drawn: what of it is shown ({ points, radii, winds, skin, more }), strands: every stem of the vine, planned whole, the older before those
// that lie on them, away(place): the level way out from it, for leaves that turn their faces to the light }. All of it is drawn from streams with names of their own, so that a tree keeps its limbs and a stem its way whatever else a dial changes.

import { Vector3 } from 'three/webgpu';
import { Pile, Pole, Strand, lots, rounds, pitch } from './twining.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, UP = new Vector3(0, 1, 0), GOLDEN = 2.39996, _v = new Vector3();
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t));
/** 0, 1/2, 1/4, 3/4, 1/8 ...: each new one into the widest gap that the others leave, and none of them has to move for it. */
const halves = (i) => { let v = 0; for (let f = 0.5; i; i >>= 1, f /= 2) if (i & 1) v += f; return v; };
const level = (v) => { const h = new Vector3(v.x, 0, v.z); return h.lengthSq() > 1e-9 ? h.normalize() : h.set(1, 0, 0); };
const turned = (v, a) => new Vector3(v.x * Math.cos(a) - v.z * Math.sin(a), v.y, v.x * Math.sin(a) + v.z * Math.cos(a));
/** The level way out from what is climbed, as long as it is told so clearly by where one stands (1: so far out or farther): the side the light comes from. */
const outFrom = (x, z, far) => { const l = Math.hypot(x, z); return new Vector3(x, 0, z).multiplyScalar(l > 1e-6 ? clamp(l / far) / l : 0); };
/** Setting out into the open: so much on as it ran, so much outward, and so many degrees above the level. */
const setsOut = (on, off, rise, aside = 0) => (q) => turned(level(q.out.clone().multiplyScalar(off).addScaledVector(q.t, on)), aside).multiplyScalar(Math.cos(rise * RAD)).setY(Math.sin(rise * RAD));

// ---- what every vine sends out from its old stems ---------------------------------------------------------------------------------------------------------------------

/** Shoots that go round another one in the air (its pole is that shoot as it stands at each age): two or three of them bear one another farther than one alone would reach. */
function ropeOf(host, c, rng, out) {
  const free = host.legs[host.legs.length - 1], base = free.u0, n = lots(rng.own(`${host.key}:rope`), 4), many = n[0] < c.rope * (host.level < 2 ? 0.8 : 0.32) ? (n[1] < c.rope * 0.4 ? 2 : 1) : 0; free.with = many * 0.75;
  for (let k = 0; k < many; k++) {
    const key = `${host.key}:mate:${k}`, r = rng.own(key), m = lots(r, 6), s0 = 0.015 + 0.05 * k, thick = host.full(base + s0) * lerp(0.6, 0.85, m[0]), st = new Strand(key, c, r, { level: 2, parent: host, from: base + s0, lying: true, thick, end: Math.min(thick, 0.0014), born: host.when(base + s0 + 0.12) + 0.01, pace: host.pace * lerp(0.75, 0.95, m[1]) });
    st.wind({ name: host.key, host, base, thick: (s) => host.full(base + s), long: free.long, knots: [] }, s0, free.long * lerp(0.75, 0.97, m[2]), TAU * (m[3] + k / 2), { r: thick * lerp(1.1, 2, m[4]), sway: (s) => 1.3 * Math.sin(s * 9 + m[5] * TAU) + 0.7 * Math.sin(s * 23 + m[4] * TAU) }); out.push(st); // (now a close turn, now a long one)
  }
}

/** Long shoots into the open from the stems of `hosts`, each at places of its own: `where`(place) -> how likely one is there (0..1), `rise` how steeply it sets out. */
function whipsFrom(hosts, c, rng, { every, where, rise = [15, 62], long = 1 }) {
  const out = []; for (const host of hosts) for (const leg of host.legs) if (leg.kind === 'wind') for (let k = 0, some = Math.floor((leg.long * c.dense) / every); k < some; k++) {
    const key = `${host.key}:whip:${Math.round(leg.u0 * 100)}:${k}`, r = rng.own(key), n = lots(r, 9), u = leg.u0 + ((k + n[0]) / some) * leg.long, q = host.place(u); if (n[1] > where(q, u) * c.whips) continue;
    const st = new Strand(key, c, r, { level: 2, sparse: 2.2, parent: host, from: u, born: host.when(u) + 0.03 + 0.16 * n[2], pace: lerp(0.3, 0.48, n[3]), thick: Math.min(0.8 * host.full(u), lerp(0.0018, 0.0029, n[4])), end: 0.0013 });
    st.free(c.whip * long * lerp(0.55, 1.45, n[5]), { way: setsOut(0.35, 1, lerp(rise[0], rise[1], n[6]), 1.6 * (n[7] - 0.5)) }); out.push(st); ropeOf(st, c, rng, out);
  }
  return out;
}

/** Thin shoots in close turns on what their old stem goes round, over and under the others. */
function twinersOn(hosts, c, rng, { every, where, long }) {
  const out = []; for (const host of hosts) for (const leg of host.legs) if (leg.kind === 'wind') for (let k = 0, some = Math.floor(leg.long / every); k < some; k++) {
    const key = `${host.key}:twiner:${Math.round(leg.u0 * 100)}:${k}`, r = rng.own(key), n = lots(r, 8), u = leg.u0 + ((k + n[0]) / some) * leg.long, q = host.place(u); if (n[1] > where(q, u) * c.twiners) continue;
    const thick = Math.min(0.7 * host.full(u), lerp(0.0016, 0.003, n[2])), s1 = clamp(q.s + leg.way * lerp(0.5, 1.4, n[3]) * long, ...(q.pole.open ?? [0.02, q.pole.long * 0.97])); if (Math.abs(s1 - q.s) < 0.08) continue;
    const st = new Strand(key, c, r, { level: 2, parent: host, from: u, lying: true, born: host.when(u) + 0.05 + 0.2 * n[4], pace: lerp(0.35, 0.55, n[5]), thick, end: 0.0014 }); st.wind(q.pole, q.s, s1, q.a, { r: thick * 0.8 }); st.free(c.whip * lerp(0.25, 0.7, n[6]), { way: setsOut(0.5, 0.8, lerp(10, 60, n[7])) }); out.push(st);
  }
  return out;
}

// ---- a young tree --------------------------------------------------------------------------------------------------------------------------------------------------

const LIMBS = [{}, { ringMaxSpacing: 0.2, ringKeepAngle: 25 }, { ringMaxSpacing: 0.35, ringKeepAngle: 40 }];
/** A sapling as it stands at a wood's edge: a trunk that is not quite straight, some limbs that climb, a few twigs on them. */
function youngTree(c, rng) {
  const [a, b, d, e, f, g] = lots(rng.own('tree'), 6), H = c.height, lean = lerp(0.008, 0.045, b) * c.bent, bow = lerp(0.008, 0.03, d) * H * c.bent, ways = [a * TAU, a * TAU + lerp(1.4, 4.9, e)], w = [f * TAU, g * TAU], n = Math.max(12, Math.round(H / 0.05)), points = [], radii = [], winds = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, h = t * H, belly = bow * Math.sin(Math.PI * t), crook = 0.013 * c.bent * Math.min(1, h); points.push(new Vector3(Math.cos(ways[0]) * lean * h + Math.cos(ways[1]) * belly + crook * Math.sin(h * 2.7 + w[0]), h, Math.sin(ways[0]) * lean * h + Math.sin(ways[1]) * belly + crook * Math.sin(h * 3.1 + w[1])));
    radii.push(Math.max(0.0028, c.radius * (1.04 - 0.95 * t ** 1.15) * (1 + 0.3 * Math.exp(-h / 0.07) + 0.1 * Math.exp(-h / 0.3)))); winds.push(0.07 * t * t);
  }
  const trunk = new Pole('trunk', points, radii, { winds, soft: true }), limbs = [], twigs = [], many = Math.max(3, Math.round(2.4 + 1.6 * H));
  for (let k = 0; k < many; k++) {
    const [l0, l1, l2, l3, l4, l5] = lots(rng.own(`limb of the tree:${k}`), 6), x = 0.27 + 0.66 * ((k + 0.25 + 0.5 * l0) / many), h = x * trunk.long, foot = trunk.at(h), az = k * GOLDEN + a * 9 + (l1 - 0.5) * 0.9, long = H * 0.27 * (1 - 0.62 * ((x - 0.27) / 0.66)) * lerp(0.75, 1.2, l2), thick = Math.min(0.55 * trunk.thick(h), 0.0032 + 0.0085 * long), m = Math.max(5, Math.round(long / 0.05));
    let rise = lerp(24, 46, (x - 0.27) / 0.66) + 14 * (l3 - 0.5), p = foot.p.clone(), way = az; const L = [p.clone()], R = [thick], W = [foot.w];
    for (let i = 1; i <= m; i++) { const t = i / m; rise += (30 / m) * (0.6 + 0.8 * l4) + 5 * Math.sin(i * 1.3 + l5 * TAU) * c.bent; way += 0.09 * Math.sin(i * 0.9 + l4 * TAU) * c.bent; p = p.clone().add(_v.set(Math.cos(rise * RAD) * Math.cos(way), Math.sin(rise * RAD), Math.cos(rise * RAD) * Math.sin(way)).multiplyScalar(long / m)); L.push(p); R.push(lerp(thick, 0.0018, t ** 0.85)); W.push(foot.w + 0.05 * t ** 1.5); }
    { const skin = trunk.thick(h); L.splice(1, 0, L[0].clone().lerp(L[1], Math.min(0.9, (skin * 1.25) / L[0].distanceTo(L[1])))); R.splice(0, 1, thick * 2.1, thick * 1.4); W.splice(1, 0, W[0]); } // (a collar where it comes out of the bark)
    const limb = new Pole(`limb${k}`, L, R, { winds: W, soft: true }), sine = Math.sqrt(Math.max(0.1, 1 - limb.t[0].dot(foot.t) ** 2)), skin = trunk.thick(h) / sine;
    limb.from = h; limb.clear = (trunk.thick(h) + 0.016 + thick) / sine; trunk.knots.push({ s: h + skin * limb.t[0].dot(foot.t), a: trunk.angle(limb.t[0], h), r: thick / 0.85 }); limbs.push(limb);
    for (let j = 0, some = Math.round(1.2 + 3 * long + l5); j < some; j++) {
      const [q0, q1, q2, q3] = lots(rng.own(`twig:${k}:${j}`), 4), s = lerp(0.4, 0.93, (j + q0) / some) * limb.long, at = limb.at(s), tl = long * lerp(0.16, 0.4, q2), t2 = turned(at.t, (j % 2 ? 1 : -1) * lerp(35, 60, q1) * RAD).addScaledVector(UP, 0.25 + 0.3 * q3).normalize(), T = [at.p.clone()], TR = [Math.min(0.75 * limb.thick(s), 0.0024)], TW = [at.w]; if (s < limb.clear + 0.05) continue;
      for (let i = 1; i <= 4; i++) { t2.addScaledVector(UP, 0.07).normalize(); T.push(T[i - 1].clone().addScaledVector(t2, tl / 4)); TR.push(lerp(TR[0], 0.0009, i / 4)); TW.push(at.w + 0.03 * (i / 4) ** 1.5); }
      limb.knots.push({ s, a: limb.angle(t2, s), r: TR[0] }); twigs.push(new Pole(`twig${k}:${j}`, T, TR, { winds: TW }));
    }
  }
  const fine = []; for (let s = 0; s < trunk.long; s += lerp(0.024, 0.06, s / trunk.long)) fine.push(s); fine.push(trunk.long); // (rings close enough for the bark that swells over the vine, wider apart where the trunk is thin)
  const foot = { trunk: true, points: [points[0].clone().setY(-0.12), ...fine.map((s) => trunk.at(s).p)], radii: [radii[0] * 1.05, ...fine.map((s) => trunk.thick(s))], winds: [0, ...fine.map((s) => trunk.at(s).w)], more: { sides: [12, 9, 6], rings: [{}, { ringMaxSpacing: 0.045, ringKeepAngle: 60 }, { ringMaxSpacing: 0.16, ringKeepAngle: 60 }] } };
  return { trunk, limbs, twigs, drawn: [foot, ...limbs.map(({ points, radii, winds }) => ({ points, radii, winds, more: { sides: [6, 4, 3], rings: LIMBS } })), ...twigs.map(({ points, radii, winds }) => ({ points, radii, winds, more: { sides: [3, 3, 3], rings: LIMBS } }))] };
}

function overATree(c, rng) {
  const { trunk, limbs, twigs, drawn } = youngTree(c, rng), mains = [], [p0, p1] = lots(rng.own('foot'), 2), turn = rounds(trunk, c.thick * 0.55, c.turns, 0.16, p1 * TAU), H = trunk.long;
  // the old stems, side by side up the trunk; some keep to one another and lie now on this, now on that side of their neighbour
  for (let i = 0; i < c.starts; i++) {
    const key = `main:${i}`, r = rng.own(key), n = lots(r, 12), top = (i ? lerp(0.52, 0.96, n[0]) : 0.985) * H, low = lerp(0.05, 0.26, n[1]), thick = c.thick * (i ? lerp(0.42, 0.92, n[2]) : 1), mate = i && n[3] < c.rope ? mains[Math.floor(n[4] * i)] : null, slow = lerp(0.55, 0.95, n[8]), at = n[9] * TAU;
    const st = new Strand(key, c, r, { level: 1, sparse: 1.7, thick, end: 0.0017, born: i ? 0.03 + 0.05 * i * lerp(0.4, 1.2, n[5]) : 0, pace: 0.62 * lerp(0.85, 1.15, n[6]) }); st.phase = mate ? mate.phase : TAU * (p0 + halves(i) + 0.1 * (n[7] - 0.5));
    st.sway = mate ? (s) => mate.sway(s) + (((thick + mate.thick) * 0.62) / (trunk.thick(s) * 0.75)) * Math.sin((s / slow) * TAU + at) : (s) => 0.22 * Math.sin(s * 2.3 + at) + 0.1 * Math.sin(s * 5.1 + 2 * at);
    const wound = st.around(trunk, low, top, st.phase + c.hand * turn(low) + st.sway(low), { turn, sway: st.sway }), land = st.edge(wound, false), back = (land.p.y + 0.03) / Math.max(0.42, land.t.y); // (it comes out of the litter beside the tree and runs at the slope of its turns into them)
    st.foot = { p: land.p.clone().addScaledVector(land.t, -back * lerp(0.9, 1.1, n[10])).setY(-0.03), t: land.t.clone().addScaledVector(UP, 0.35).normalize(), out: UP.clone(), w: 0 };
    st.add(wound); st.free(c.whip * lerp(0.6, 1.15, n[11]), { way: i ? setsOut(0.6, 0.8, 35 + 25 * n[2]) : (q) => q.t.clone().addScaledVector(UP, 1.1).normalize() }); mains.push(st);
  }
  // one for each limb, from the old stem that passes nearest below it
  const boughs = []; for (const [k, limb] of limbs.entries()) {
    const key = `bough:${k}`, r = rng.own(key), n = lots(r, 8), s0 = limb.clear + 0.01 + 0.03 * n[0], aim = limb.at(s0).p; let best = null; if (s0 > limb.long * 0.6) continue;
    for (const [i, m] of mains.entries()) for (const leg of m.legs) if (leg.kind === 'wind') for (const q of leg.at) if (q.s < limb.from + 0.03 && q.s > limb.from - 0.7) { const here = m.place(leg.u0 + q.u), cost = here.p.distanceTo(aim) - 0.12 * here.t.dot(_v.subVectors(aim, here.p).normalize()) + 0.04 * i; if (!best || cost < best.cost) best = { cost, m, u: leg.u0 + q.u, here }; }
    if (!best) continue; const { m, u, here } = best, st = new Strand(key, c, r, { level: 1, parent: m, from: u, born: m.when(u) + 0.02 + 0.12 * n[1], pace: lerp(0.32, 0.5, n[2]), thick: Math.min(0.78 * m.full(u), lerp(0.0034, 0.0062, n[3])), end: 0.0016 });
    st.sets = (q) => q.t.clone().multiplyScalar(0.7).addScaledVector(q.out, 0.25).addScaledVector(_v.subVectors(aim, q.p).normalize(), 0.9).normalize();
    st.wind(limb, s0, limb.long * lerp(0.82, 0.98, n[4]), limb.angle(_v.subVectors(here.p, aim).normalize(), s0)); st.free(c.whip * lerp(0.5, 1.35, n[5]), { way: (q) => q.t.clone().addScaledVector(limb.t[limb.t.length - 1], 0.8).normalize() }); boughs.push(st);
  }
  const strands = [...mains, ...boughs, ...twinersOn(mains, c, rng, { every: 0.9, long: 0.9, where: (q) => lerp(0.5, 0.2, q.p.y / H) }), ...twinersOn(boughs, c, rng, { every: 0.45, long: 0.5, where: () => 0.4 })];
  for (const st of [...mains, ...boughs]) ropeOf(st, c, rng, strands); strands.push(...whipsFrom(mains, c, rng, { every: 0.3, where: (q) => 0.66 * clamp((q.p.y / H - 0.06) * 4), rise: [0, 62] }), ...whipsFrom(boughs, c, rng, { every: 0.22, where: () => 0.66, rise: [-10, 55], long: 0.85 }));
  return { poles: [trunk, ...limbs, ...twigs], drawn, strands, trunk, high: H, away: (p) => outFrom(p.x - trunk.at(clamp(p.y, 0, H)).p.x, p.z - trunk.at(clamp(p.y, 0, H)).p.z, 0.12) };
}

// ---- a fence -----------------------------------------------------------------------------------------------------------------------------------------------------------

const POSTS = [{}, { ringMaxSpacing: 0.5, ringKeepAngle: 40 }, { ringMaxSpacing: 1.2, ringKeepAngle: 60 }];
/** Posts along x, and between them rails that sit in them, or wires stapled to their fronts. `spans[k][j]`: the k-th from below between post j and the next. */
function aFence(c, rng, wires) {
  const many = Math.max(1, Math.round(c.width / 2.3)), far = c.width / many, high = wires ? 1.3 : 1.24, thick = wires ? 0.042 : 0.056, levels = wires ? [0.27, 0.57, 0.87, 1.17] : [0.34, 0.7, 1.05], posts = [], spans = levels.map(() => []), drawn = [];
  for (let j = 0; j <= many; j++) {
    const [a, b, d, e] = lots(rng.own(`post:${j}`), 4), top = high + 0.05 * (a - 0.5), lean = new Vector3(0.05 * (b - 0.5), 0, 0.05 * (d - 0.5)), points = [], radii = [], n = 24; for (let i = 0; i <= n; i++) { const h = (i / n) * top; points.push(new Vector3(-c.width / 2 + j * far + 0.03 * (e - 0.5), h, 0).addScaledVector(lean, h)); radii.push(thick * lerp(0.95, 1.06, a) * (1 + 0.025 * Math.sin(i * 1.7 + 9 * d))); }
    posts.push(new Pole(`post${j}`, points, radii)); drawn.push({ points: [points[0].clone().setY(-0.15), ...points], radii: [radii[0], ...radii], winds: [0, ...radii.map(() => 0)], skin: 'wood', more: { sides: [10, 7, 5], sawn: true, rings: POSTS } });
  }
  for (const [k, y] of levels.entries()) for (let j = 0; j < many; j++) {
    const [a, b, d, e] = lots(rng.own(`rail:${k}:${j}`), 4), r = wires ? 0.0017 : lerp(0.034, 0.042, a), n = wires ? 10 : 12, ends = [posts[j], posts[j + 1]].map((q, i) => { const h = y + (wires ? 0.006 : 0.03) * ((i ? b : d) - 0.5), at = q.at(h); return at.p.clone().setY(h).add(new Vector3(0, 0, wires ? q.thick(h) + r : 0)); }), points = [], radii = [];
    for (let i = 0; i <= n; i++) { const t = i / n; points.push(ends[0].clone().lerp(ends[1], t).add(new Vector3(0, -(wires ? 0.022 : 0.012) * 4 * t * (1 - t) * (0.5 + e), wires ? 0 : 0.012 * (e - 0.5) * Math.sin(Math.PI * t)))); radii.push(wires ? r : r * lerp(1.08, 0.92, t) * (1 + 0.03 * Math.sin(i * 2.1 + 9 * a))); }
    const span = (spans[k][j] = new Pole(`rail${k}:${j}`, points, radii)); span.open = [thick + 0.04, span.long - thick - 0.04]; /* (what of it is not in a post) */ drawn.push({ points, radii, skin: 'wood', more: { sides: wires ? [3, 3, 3] : [10, 7, 5], rings: POSTS } }); if (!wires) for (const [q, way] of [[posts[j], 0], [posts[j + 1], Math.PI]]) q.knots.push({ s: y, a: q.angle(way ? new Vector3(-1, 0, 0) : new Vector3(1, 0, 0), y), r: r * 1.05 });
  }
  return { posts, spans, levels, drawn, far, thick, wires };
}

/** The angle of a rail's front (toward +z) and its back; and on a post. (A rail's sides are up and front, a post's +x and back.) */
const FRONT = Math.PI / 2, BACK = -Math.PI / 2;

function overAFence(c, rng, wires) {
  const fence = aFence(c, rng, wires), { posts, spans, levels, thick } = fence, last = posts.length - 2, tops = levels.length - 1, mains = [], old = c.thick * 0.5, hand = c.hand;
  /** Where on a pole a stem that sets out at s has gone round by so much; `within`: no farther than there (null: it does not get so far round). */
  const after = (turn, s, way, angle, within) => { for (let x = s; (within - x) * way > 0; x += way * 0.004) if (Math.abs(turn(x) - turn(s)) >= angle) return x; return null; };
  /** Along a row of rails or wires, from where it lands: past the posts on their front (or a rail's on their back), for so many metres or to the fence's end. */
  const along = (st, k, j, s, a, way, metres) => {
    for (let left = metres; ;) {
      const span = spans[k][j], clear = thick + 0.035, end = way > 0 ? span.long - clear : clear, r = lerp(st.thick, st.end, 0.4), turn = rounds(span, r, c.turns, 0.12, 5 * j + k); if ((end - s) * way < 0.05) return;
      if (Math.abs(end - s) > left) { st.wind(span, s, s + way * left, a, { r, turn }); return; }
      let stop = null; for (let half = wires ? TAU : Math.PI, first = (((FRONT - a) * hand * way) % half + half) % half, x; (x = after(turn, s, way, first, end)) !== null; first += half) stop = x; // (the last place before the post where it is on a side that is free)
      if (stop !== null && Math.abs(stop - s) > 0.05) { st.wind(span, s, stop, a, { r, turn }); left -= Math.abs(stop - s); a = st.legs[st.legs.length - 1].at.at(-1).a; }
      if (j + way < 0 || j + way > last || left < 0.25) return; j += way; s = way > 0 ? clear : spans[k][j].long - clear; left -= 2 * clear;
    }
  };
  for (let i = 0; i < c.starts; i++) {
    const key = `main:${i}`, r = rng.own(key), n = lots(r, 14), x = (halves(i + 1) + 0.09 * (n[0] - 0.5)) * c.width, near = Math.round(x / fence.far), way = n[1] < 0.5 ? 1 : -1, st = new Strand(key, c, r, { level: 1, thick: c.thick * (i ? lerp(0.35, 0.85, n[2]) : 1) * (wires ? 0.8 : 1), end: 0.0017, born: i ? 0.02 + 0.045 * i * lerp(0.4, 1.2, n[3]) : 0, pace: 0.66 * lerp(0.85, 1.15, n[4]) });
    if (i === 0 || Math.abs(x - near * fence.far) < 0.3 * fence.far) { // up a post, half a round or more from rail to rail, so that it passes them in front and behind; then along the uppermost
      const post = posts[near], top = levels[tops], per = pitch(thick, old, c.turns), marks = [0, ...levels], turns = [0]; for (let k = 1; k < marks.length; k++) turns.push(turns[k - 1] + Math.PI * Math.max(1, Math.round((2 * (marks[k] - marks[k - 1])) / per)));
      const turn = (s) => { let k = 1; while (k < marks.length - 1 && s > marks[k]) k++; return lerp(turns[k - 1], turns[k], (s - marks[k - 1]) / (marks[k] - marks[k - 1])); }, side = near === 0 ? hand : near > last ? -hand : way * hand, leave = side > 0 ? BACK : FRONT, slip = (i % 3) * 1.1 * (old / thick) * (n[5] < 0.5 ? 1 : -1); // (a right-handed stem that climbs goes to the right in front of the post, and there is the rail it runs on to)
      const low = lerp(0.05, 0.2, n[6]), sway = (s) => 0.25 * Math.sin((s / top) * Math.PI * 3 + 9 * n[8]) * Math.sin((s / top) * Math.PI), wound = st.around(post, low, top - 0.015, leave - hand * (turn(top) - turn(low)) + slip + sway(low), { turn, sway }), land = st.edge(wound, false), back = (land.p.y + 0.03) / Math.max(0.42, land.t.y);
      st.foot = { p: land.p.clone().addScaledVector(land.t, -back).setY(-0.03), t: land.t.clone().addScaledVector(UP, 0.35).normalize(), out: UP.clone(), w: 0 }; st.add(wound); const go = side > 0 ? hand : -hand, j = go > 0 ? near : near - 1, span = spans[tops][clamp(j, 0, last)]; along(st, tops, clamp(j, 0, last), go > 0 ? thick + 0.05 : span.long - thick - 0.05, side > 0 ? FRONT * 0.5 : -FRONT * 0.5 + Math.PI * 0, go, lerp(1.2, 3.2, n[7]));
    } else { // up between the posts, aslant: some are passed by, round some it goes once or twice; and along the uppermost
      const j = clamp(Math.floor(x / fence.far), 0, last), into = way * hand > 0 ? BACK : FRONT, end = way > 0 ? fence.far - thick - 0.12 : thick + 0.12; let s = clamp(x - j * fence.far, 0.3, fence.far - 0.3), held = -0.35; const root = spans[0][j].at(s).p.clone().setY(-0.03); root.z += (into > 0 ? 1 : -1) * lerp(0.05, 0.22, n[8]); st.foot = { p: root, t: new Vector3(0.3 * way, 1, 0.12 * (n[9] - 0.5)).normalize(), out: UP.clone(), w: 0 };
      const on = (k) => { const next = s + way * (levels[k] - held) * lerp(0.35, 1.05, n[8 + k]); return (end - next) * way > 0 ? next : s; };
      const [l0, l1] = lots(r.own('goal'), 2), goal = l0 < c.lower ? Math.floor(l1 * tops) : tops; // (some go no farther up than to a lower rail)
      for (let k = 0; k < goal; k++) if (n[10 + k] < (wires ? 0.5 : 0.62)) { const span = spans[k][j], rk = lerp(st.thick, st.end, 0.3), turn = rounds(span, rk, c.turns, 0), s0 = on(k), s1 = after(turn, s0, way, TAU * (wires && n[9] < 0.4 ? 2 : 1), end); if (s1 === null) continue; st.wind(span, s0, s1, into, { r: rk, turn }); s = s1; held = levels[k]; }
      along(st, goal, j, clamp(on(goal), thick + 0.06, fence.far - thick - 0.06), into, way, lerp(0.8, 2.6, n[13]));
    }
    st.free(c.whip * lerp(0.5, 1.1, n[11]), { way: setsOut(0.9, 0.7, 25 + 25 * n[12]) }); mains.push(st);
  }
  const strands = [...mains, ...twinersOn(mains, c, rng, { every: 0.6, long: 0.8, where: () => 0.6 })]; for (const st of mains) ropeOf(st, c, rng, strands);
  strands.push(...whipsFrom(mains, c, rng, { every: 0.2, where: (q) => clamp((q.p.y - 0.25) * 0.8), rise: [5, 65], long: 0.8 }));
  return { poles: [...posts, ...spans.flat()], drawn: fence.drawn, strands, away: (p) => outFrom(0, p.z, 0.1) };
}

// ---- where there is nothing to climb -----------------------------------------------------------------------------------------------------------------------------------

/** Shoots out of what stands in the open: from its upper side, on past it, and down again. */
function shootsFrom(hosts, c, rng, { every, from = 0.2, long = 1, rise = [20, 70] }) {
  const out = []; for (const host of hosts) { const free = host.legs[host.legs.length - 1]; for (let k = 0, some = Math.round((free.long * (1 - from)) / every); k < some; k++) {
    const key = `${host.key}:off:${k}`, r = rng.own(key), n = lots(r, 8), u = free.u0 + lerp(from, 0.96, (k + n[0]) / some) * free.long; if (n[1] > 0.75 * c.whips) continue;
    const st = new Strand(key, c, r, { level: 2, parent: host, from: u, born: host.when(u) + 0.03 + 0.14 * n[2], pace: lerp(0.28, 0.45, n[3]), thick: Math.min(0.72 * host.full(u), lerp(0.0017, 0.0029, n[4])), end: 0.0012 });
    st.free(c.whip * long * lerp(0.5, 1.4, n[5]), { way: setsOut(1, 0.25, lerp(rise[0], rise[1], n[6]), 2.6 * (n[7] - 0.5)) }); out.push(st);
  } }
  return out;
}

/** A thicket: canes out of the ground that stand as far as their stiffness lets them, then bow; younger ones go round them and use them as poles, and shoots hang over all of it. */
function aThicket(c, rng) {
  const canes = [], strands = [], [turn] = lots(rng.own('foot'), 1); for (let i = 0; i < c.starts; i++) {
    const key = `main:${i}`, r = rng.own(key), n = lots(r, 10), far = c.width * 0.36 * Math.sqrt((i + 0.35) / c.starts), g = i * GOLDEN + turn * TAU, foot = new Vector3(Math.cos(g) * far, -0.03, Math.sin(g) * far), thick = c.thick * lerp(0.28, 0.52, i ? n[0] : 1), head = g + 2.4 * (n[1] - 0.5), rise = lerp(58, 86, n[2]) * RAD;
    const st = new Strand(key, c, r, { level: 1, thick, end: 0.0014, born: i ? 0.5 * halves(i) * lerp(0.7, 1.1, n[3]) : 0, pace: lerp(0.45, 0.62, n[4]) }), way = new Vector3(Math.cos(rise) * Math.cos(head), Math.sin(rise), Math.cos(rise) * Math.sin(head)); st.foot = { p: foot, t: way, out: UP.clone(), w: 0 };
    st.free(lerp(1.3, 2.1, n[5]) * (thick / 0.005) ** 0.55, { way: () => way }); canes.push(st); strands.push(st);
    for (let k = 0, many = n[6] < 0.75 * c.rope ? (n[7] < 0.3 * c.rope ? 2 : 1) : 0; k < many; k++) { // (from its foot up round it)
      const mk = `${key}:round:${k}`, mr = rng.own(mk), m = lots(mr, 6), free = st.legs[0], t2 = thick * lerp(0.5, 0.8, m[0]), mate = new Strand(mk, c, mr, { level: 2, parent: st, from: 0.03 + 0.04 * k, lying: true, thick: t2, end: 0.0013, born: st.born + 0.05 + 0.12 * m[1], pace: st.pace * lerp(0.9, 1.1, m[2]) });
      mate.wind({ name: key, host: st, base: 0, thick: (s) => st.full(s), long: free.long, knots: [] }, 0.03 + 0.04 * k, free.long * lerp(0.6, 0.95, m[3]), TAU * (m[4] + k / 2), { r: t2, sway: (s) => 1.1 * Math.sin(s * 5 + m[5] * TAU) }); strands.push(mate);
    }
  }
  const off = shootsFrom(canes, c, rng, { every: 0.2, long: 0.95 }); strands.push(...off); for (const st of off) ropeOf(st, c, rng, strands);
  return { poles: [], drawn: [], strands, high: 0, away: (p) => outFrom(p.x, p.z, 0.5 * c.width) };
}

/** Over the ground: stems that rise, bow, come down, root and go on, each to its own side, until they lie over one another like a spring mattress; here and there one stands up and searches. */
function overTheGround(c, rng) {
  const strands = [], hosts = [], wide = c.width / 2, [turn] = lots(rng.own('foot'), 1), pile = c.piles > 0 ? new Pile(c.piles) : null, order = Array.from({ length: c.starts }, (_, i) => i), born = (i, n) => (i ? 0.45 * halves(i) * lerp(0.6, 1.1, n[2]) : 0);
  if (pile) { const when = order.map((i) => born(i, lots(rng.own(`main:${i}`), 8))); order.sort((a, b) => when[a] - when[b]); } // (the later ones lie on the earlier)
  for (const i of order) {
    const key = `main:${i}`, r = rng.own(key), n = lots(r, 8), g = i * GOLDEN + turn * TAU, far = wide * 0.72 * Math.sqrt((i + 0.4) / c.starts); let p = new Vector3(Math.cos(g) * far, 0, Math.sin(g) * far), head = g + 2.2 + 2 * (n[0] - 0.5);
    const st = new Strand(key, c, r, { level: 1, thick: c.thick * lerp(0.3, 0.6, i ? n[1] : 1), end: 0.0013, born: born(i, n), pace: lerp(0.5, 0.66, n[3]) }); st.foot = { p: p.clone().setY(-0.02), t: UP.clone(), out: UP.clone(), w: 0 };
    for (let k = 0, all = lerp(3, 6, n[4]) | 0; k < all; k++) {
      const m = lots(r.own(`way:${k}`), 4); if (p.length() > wide * 0.8) { const home = Math.atan2(-p.z, -p.x), off = Math.atan2(Math.sin(home - head), Math.cos(home - head)); head += clamp(off, -1.5, 1.5); } // (back to the others where it has left them)
      const how = [p, m[0] < 0.72 ? lerp(22, 68, m[1]) * RAD : 0, head + 1.2 * (m[2] - 0.5), lerp(0.1, 0.4, m[3])]; ({ p, head } = pile ? st.hoopOver(...how, (x, z) => pile.at(x, z)) : st.hoop(...how));
    }
    if (pile) for (const leg of st.legs) pile.lay(leg.points);
    st.free(c.whip * lerp(0.25, 0.7, n[5]), { way: (q) => level(q.t).multiplyScalar(0.55).setY(0.85).normalize() }); strands.push(st); hosts.push(st);
  }
  for (const host of hosts) for (const [k, leg] of host.legs.entries()) if (leg.kind === 'hoop' && leg.long > 0.25) for (let j = 0, some = Math.max(1, Math.round(leg.long / 0.22)); j < some; j++) { // side shoots from the backs of the hoops
    const key = `${host.key}:up:${k}:${j}`, r = rng.own(key), n = lots(r, 7), u = leg.u0 + ((j + n[0]) / some) * leg.long; if (n[1] > 0.7 * c.whips) continue;
    const st = new Strand(key, c, r, { level: 2, parent: host, from: u, born: host.when(u) + 0.02 + 0.14 * n[2], pace: lerp(0.28, 0.45, n[3]), thick: Math.min(0.8 * host.full(u), lerp(0.0013, 0.0021, n[4])), end: 0.001 }); st.free(c.whip * lerp(0.3, 0.9, n[5]), { way: setsOut(0.8, 0.2, lerp(25, 80, n[6]), 3 * (n[0] - 0.5)) }); strands.push(st); if (n[4] < c.rope) ropeOf(st, c, rng, strands);
  }
  return { poles: [], drawn: [], strands, high: 0, away: (p) => outFrom(p.x, p.z, 1.4 * c.width) };
}

export const WAYS = { tree: overATree, rails: (c, rng) => overAFence(c, rng, false), wires: (c, rng) => overAFence(c, rng, true), thicket: aThicket, ground: overTheGround };
