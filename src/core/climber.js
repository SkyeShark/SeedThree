// Plants that climb or creep: Virginia creeper, poison ivy, and whatever else feels its way over a trunk, a wall or the ground.
//
// The skeleton is made of runners. A few start at the foot; each goes on step by step over the surface, upward by habit, and of a handful of ways it could take it
// chooses the one with the most room; it forks now and then, and stops where it is high enough or where the others leave it no room. So they spread out over what
// they climb and never lie on one another, whatever the seed. All along them stand leaf stalks, left and right, and, if the species has them, side shoots that leave
// the surface with leaves of their own. Every leaf stalk is a twig of its own that carries one leaf at its end (leaf-cards.js hangs it there).
//
// What comes out are the same stems as from dichotomous.js, so that wood, leaves, fruit, levels, wind, far pictures and files work as for every shrub.
//
// Units are metres. The surface has two coordinates: along (round the trunk, across the wall) and up; on the ground both lie in the plane, and up means outward.
//
// There is a second way: vines without pads or rootlets wind round what they find (`climb.ways: 'winds'`, twining.js).

import { Vector3 } from 'three/webgpu';
import { makeStem } from './dichotomous.js';
import { generateTwiner } from './twining.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, lerp = (a, b, t) => a + (b - a) * t, clamp = (t) => Math.max(0, Math.min(1, t));

export const CLIMB = {
  on: 'trunk',            // 'trunk', 'wall' or 'ground'
  radius: 0.17,           // the trunk's, at breast height
  height: 3.4, width: 2.4, // how high the highest runner gets (on the ground: how far the patch reaches from its middle); how wide a wall it may take
  host: true,             // the trunk belongs to the plant, and before a wall a trellis of poles (false: climb a trunk or a wall of one's own, set at the plant's place)
  starts: 5, round: 0.8,  // runners that start at the foot, on this share of the trunk's girth (of the wall's width)
  most: 60,               // runners at the most, forks and all
  step: 0.065, wander: 26, rise: 0.9, // a step; how far it may turn at one (deg); how strongly it is drawn up
  apart: 0.17,            // how much room a runner looks for
  fork: 0.55, forkAngle: 44, // forks a metre, and how far they turn away
  reach: [0.45, 1],       // how high each gets, as a share of the height
  thick: 0.006, thin: 0.0013, // a runner's radius at the foot and at its end
  bare: 0,                // the lowest share of the height without leaves on the runners
  leaf: { every: 0.085, stalk: 0.09, vary: 0.3, out: 0.8, up: 0.5, side: 0.7, thick: 0.0011 },
  shoots: null,           // { every, long, vary, thick, out, up, sag, leaves, stalk, from }: side shoots, one for so many metres of runner, from this share of the height on;
                          // hang: true: they fall along what is climbed, a hand's breadth off it at the most
  roots: null,            // { every, long, thick, from }: the rootlets a stem holds on with, a pair for so many metres where it is thicker than `from`
};

/** What it climbs: a point and its frame (out of the surface, up, along) for coordinates along and up. */
function surfaceOf(c, rng) {
  if (c.on === 'ground') return { wrap: 0, at: (a, h) => ({ p: new Vector3(a, 0, h), n: new Vector3(0, 1, 0) }), up: (a, h) => new Vector3(a, 0, h).normalize(), wide: c.height };
  if (c.on === 'wall') return { wrap: 0, at: (a, h) => ({ p: new Vector3(a, h, 0), n: new Vector3(0, 0, 1) }), up: () => new Vector3(0, 1, 0), wide: c.width };
  const lean = rng.range(0, TAU), far = rng.range(0.004, 0.03), sway = rng.range(0, TAU), axis = (h) => new Vector3(Math.cos(lean) * far * h + 0.018 * Math.sin(h * 1.3 + sway), h, Math.sin(lean) * far * h + 0.018 * Math.cos(h * 1.1 + sway));
  const girth = (h) => c.radius * (1 - 0.035 * Math.max(0, h - 1.3)) * (1 + 0.42 * Math.exp(-Math.max(0, h) / 0.16) + 0.1 * Math.exp(-Math.max(0, h) / 0.7));
  return { wrap: TAU * c.radius, axis, girth, wide: TAU * c.radius, up: () => new Vector3(0, 1, 0),
    at: (a, h) => { const g = a / c.radius, n = new Vector3(Math.cos(g), 0, Math.sin(g)); return { p: axis(h).addScaledVector(n, girth(h)), n }; } };
}

/** @returns {{ stems, terminalStems, size }} as generateDichotomous; terminalStems are the leaf stalks. */
export function generateClimber(params, rng) {
  if (params.climb?.ways === 'winds') return generateTwiner(params, rng); // (a vine that does not stick to what it climbs but goes round it: twining.js)
  const c ={ ...CLIMB, ...params.climb, leaf: { ...CLIMB.leaf, ...params.climb?.leaf } }, p = { ...params, radialSegs: params.radialSegs ?? 4 }, own = (v) => Math.max(0.3, 1 + rng.vary(0, v * (params.unlike ?? 1)));
  const vary = params.plantVary ?? {}; c.height *= own(vary.size ?? 0); c.starts = Math.max(1, Math.round(c.starts * own(vary.stems ?? 0))); c.wander *= own(vary.splay ?? 0);
  const S = surfaceOf(c, rng), stems = [], terminalStems = [], ground = c.on === 'ground', make = (points, radii, level, wind, gain) => { const s = Object.assign(makeStem({ points, radii }, level, 3, wind, gain, p), { baseIsFork: true }); stems.push(s); return s; };

  // no leaf and no shoot in the wood: a point nearer than `least` to what is climbed is moved out to there
  const off = (p, least) => { if (c.on === 'wall') p.z = Math.max(p.z, least); else if (ground) p.y = Math.max(p.y, least); else { const h = Math.max(0, p.y), a = S.axis(h), x = p.x - a.x, z = p.z - a.z, d = Math.hypot(x, z) || 1e-6, want = S.girth(h) + least; if (d < want) { p.x = a.x + (x / d) * want; p.z = a.z + (z / d) * want; } } return p; };

  // the runners, on the surface
  const cell = Math.max(0.02, c.apart), taken = new Map(), key = (i, j) => `${i},${j}`, around = S.wrap ? Math.max(1, Math.round(S.wrap / cell)) : 0;
  const put = (a, h, id, n) => { const i = Math.floor(a / (S.wrap ? S.wrap / around : cell)), k = key(around ? ((i % around) + around) % around : i, Math.floor(h / cell)); (taken.get(k) ?? taken.set(k, []).get(k)).push([a, h, id, n]); };
  const room = (a, h, id, since) => { // how far the nearest other runner is, up to `apart`
    let best = c.apart; const i = Math.floor(a / (S.wrap ? S.wrap / around : cell)), j = Math.floor(h / cell);
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (const [b, g, o, n] of taken.get(key(around ? (((i + x) % around) + around) % around : i + x, j + y)) ?? []) { if (o === id && since - n < 5) continue; let d = Math.abs(a - b); if (S.wrap) d = Math.min(d, S.wrap - d); best = Math.min(best, Math.hypot(d, h - g)); }
    return best;
  };
  const runners = [], waiting = [];
  for (let i = 0; i < c.starts; i++) {
    const e = (i + 0.5 + rng.vary(0, 0.4)) / c.starts;
    if (ground) { const g = i * 2.39996 + rng.vary(0, 0.7), r = c.height * 0.72 * Math.sqrt(e); waiting.push({ a: Math.cos(g) * r, h: Math.sin(g) * r, turn: rng.range(0, TAU), top: c.height * rng.range(c.reach[0], c.reach[1]), from: null, depth: 0 }); } // (a patch has many roots: its stems come from everywhere and go anywhere)
    else waiting.push({ a: (e - 0.5) * S.wide * c.round, h: 0, turn: rng.vary(0, 14) * RAD, top: c.height * (i === 0 ? 1 : rng.range(c.reach[0], c.reach[1])), from: null, depth: 0 });
  }
  while (waiting.length && runners.length < c.most) {
    const w = waiting.shift(), id = runners.length, path = [[w.a, w.h]], forks = []; let { a, h, turn } = w, tight = 0; put(a, h, id, 0);
    for (let n = 0; n < 400; n++) {
      const start = turn; let best = -Infinity, next = null;
      for (let k = 0; k < 5; k++) { // (turn: from the way up; on the ground from the first axis)
        const t = start + (k ? rng.vary(0, c.wander) * RAD * 1.6 : 0), x = a + (ground ? Math.cos(t) : Math.sin(t)) * c.step, y = h + (ground ? Math.sin(t) : Math.cos(t)) * c.step;
        const climb = ground ? -1.4 * Math.max(0, Math.hypot(x, y) / c.height - 0.75) : Math.cos(t), free = room(x, y, id, n) / c.apart, edge = !S.wrap && !ground && Math.abs(x) > S.wide / 2 ? -3 : 0, score = 1.5 * free + c.rise * climb + edge + rng.vary(0, 0.12);
        if (score > best) { best = score; next = [t, x, y, free]; }
      }
      turn = next[0]; a = next[1]; h = Math.max(ground ? -1e9 : 0, next[2]); tight = n > 4 && next[3] < 0.42 ? tight + 1 : 0; if (tight > 2 || (ground ? n * c.step : h) > w.top) break;
      path.push([a, h]); put(a, h, id, n + 1); if (rng.next() < c.fork * c.step) forks.push([path.length - 1, rng.next() < 0.5 ? -1 : 1, rng.range(0.6, 1.25), rng.range(c.reach[0], c.reach[1])]);
    }
    if (path.length < 4) continue;
    const thick = w.from ? w.from.thick * 0.8 : c.thick * rng.range(0.75, 1.15), r = path.map((_, n) => lerp(thick, c.thin, (n / (path.length - 1)) ** 0.85));
    runners.push({ path, r }); for (const [n, side, much, top] of forks) if (w.depth < 4) { const [x, y] = path[n], [x0, y0] = path[n - 1], t = ground ? Math.atan2(y - y0, x - x0) : Math.atan2(x - x0, y - y0); waiting.push({ a: x, h: y, turn: t + side * much * c.forkAngle * RAD, top: Math.max(w.top * 0.5, c.height * top), from: { thick: r[n] }, depth: w.depth + 1 }); }
  }

  // the trunk, which has lost its top where the climber ends
  const snapped = rng.range(0, TAU);
  if (c.on === 'trunk' && c.host) {
    const high = c.height + 0.12, n = Math.max(6, Math.round(high / 0.22)), points = [], radii = [];
    for (let i = 0; i <= n; i++) { const h = (i / n) * high - (i ? 0 : 0.12); points.push(S.axis(h)); radii.push(S.girth(h) * (1 + 0.035 * Math.sin(i * 2.4))); }
    Object.assign(make(points, radii, 0, 0, 0), { more: 4, broken: snapped });
  }
  if (c.on === 'wall' && c.host) { // poles as they are nailed together for a climber: uprights in the ground, rails before them
    const high = c.height * 0.94, half = c.width * 0.54, n = Math.max(2, Math.round((2 * half) / 0.6)), sway = (r) => Math.sin(snapped * 7 + r * 5) * 0.012;
    for (let i = 0; i <= n; i++) { const x = -half + (2 * half * i) / n + sway(i), r = 0.026 + 0.004 * Math.sin(i * 3 + snapped); make([-0.15, 0.35, 0.7, 1].map((t, k) => new Vector3(x + 0.6 * sway(i + k), k ? t * high : t, -0.085)), [r * 1.1, r, r * 0.95, r * 0.9], 0, 0, 0); }
    for (let j = 0, m = Math.max(2, Math.round(high / 0.85)); j < m; j++) { const y = 0.35 + (j * (high - 0.5)) / Math.max(1, m - 1); make([-1, -0.3, 0.35, 1].map((t, k) => new Vector3(t * (half + 0.1), y + sway(j * 4 + k), -0.032)), [0.024, 0.023, 0.022, 0.02], 0, 0, 0); }
  }

  // the runners as wood, and all that stands on them
  const at = ([a, h], r) => { const s = S.at(a, h); return { p: s.p.addScaledVector(s.n, r * 0.55), n: s.n }; }, L = c.leaf, K = c.shoots && { every: 0.5, long: 0.4, vary: 0.35, thick: 0.0028, out: 0.9, up: 0.4, sag: 45, leaves: 6, stalk: L.stalk, from: 0.15, ...c.shoots }, Q = c.roots && { every: 0.03, long: 0.03, thick: 0.0007, from: 0.004, ...c.roots };
  const stalk = (foot, dir, long, wind) => { const mid = foot.clone().addScaledVector(dir, long * 0.55), end = foot.clone().addScaledVector(dir, long); if (ground) mid.y -= long * 0.04; else mid.y -= long * 0.05; off(mid, 0.018); off(end, 0.034); const s = make([foot, mid, end], [L.thick * 1.25, L.thick, L.thick * 0.8], 3, wind, 0.32); s.terminal = true; s.fine = true; terminalStems.push(s); };
  for (const { path, r } of runners) {
    const places = path.map((q, i) => at(q, r[i])); make(places.map((q) => q.p), r, 1, 0, 0.02);
    const seen = (t) => { const i = Math.min(places.length - 2, Math.floor(t)), f = t - i, a = places[i], b = places[i + 1]; return { p: a.p.clone().lerp(b.p, f), n: a.n.clone().lerp(b.n, f).normalize(), on: b.p.clone().sub(a.p).normalize(), h: lerp(path[i][1], path[i + 1][1], f) }; };
    const metres = (path.length - 1) * c.step, leaves = Math.round(metres / L.every), up = (q) => (ground ? q.n : S.up());
    for (let i = 0; i < leaves; i++) {
      const lots = [rng.next(), rng.next(), rng.vary(0, 1), rng.next(), rng.vary(0, 1)], q = seen(((i + 0.15 + 0.7 * lots[0]) / leaves) * (path.length - 1)); if (!ground && (q.h < 0.05 || q.h / c.height < c.bare * (0.6 + 0.8 * lots[3]))) continue;
      const side = new Vector3().crossVectors(q.n, q.on).normalize().multiplyScalar((i % 2 ? 1 : -1) * L.side * (0.55 + 0.6 * lots[1])), dir = q.n.clone().multiplyScalar(L.out).add(side).addScaledVector(ground ? q.on : up(q), ground ? 0.25 * lots[2] : L.up * (0.75 + 0.5 * lots[1])).normalize();
      stalk(q.p, dir, L.stalk * (1 + L.vary * lots[4]) * lerp(1, 0.55, clamp(i / leaves - 0.8) * 5), 0.02);
    }
    // rootlets: a fur of fine threads on both sides of an old stem, down on the bark
    for (let i = 0, many = Q ? Math.floor(metres / Q.every) : 0; i < many; i++) {
      const e = ((i + rng.next()) / many) * (path.length - 1), lots = [rng.next(), rng.next(), rng.next()], thick = r[Math.min(r.length - 1, Math.round(e))]; if (thick < Q.from) continue; const q = seen(e), side = new Vector3().crossVectors(q.n, q.on).normalize();
      for (const way of [-1, 1]) { const long = Q.long * (0.5 + lots[way > 0 ? 0 : 1]), foot = q.p.clone().addScaledVector(side, way * thick * 0.7).addScaledVector(q.n, -thick * 0.2), end = foot.clone().addScaledVector(side, way * long).addScaledVector(q.on, long * 0.9 * (lots[2] - 0.5)).addScaledVector(q.n, -thick * 0.4); make([foot, end], [Q.thick * 1.6, Q.thick * 0.5], 4, 0, 0).fine = true; }
    }
    if (!K) continue;
    for (let i = 0, many = Math.floor(metres / K.every + rng.next()); i < many; i++) {
      const e = rng.next(), q = seen(e * (path.length - 1)), long = K.long * (1 + rng.vary(0, K.vary)), lean = rng.vary(0, 1), n = 5, sag = K.sag * rng.range(0.7, 1.3) * RAD; if (!ground && q.h / c.height < K.from) continue;
      const along = new Vector3().crossVectors(q.n, up(q)).normalize(), dir = q.n.clone().multiplyScalar(K.out).addScaledVector(up(q), K.hang ? -0.8 : K.up).addScaledVector(along, (K.hang ? 0.3 : 0.55) * lean).normalize(), points = [q.p.clone()], bend = new Vector3().crossVectors(dir, new Vector3(0, -1, 0)); if (bend.lengthSq() > 1e-6) bend.normalize();
      const o = dir.clone(); for (let k = 1; k <= n; k++) { if (K.hang) o.lerp(new Vector3(0, -1, 0), 0.4).normalize(); else o.applyAxisAngle(bend, sag / n); points.push(off(points[k - 1].clone().addScaledVector(o, long / n), K.hang ? 0.022 : 0.03)); }
      if (points.some((v) => v.y < 0.02)) continue; const shoot = make(points, points.map((_, k) => lerp(K.thick, L.thick, k / n)), 2, 0.02, 0.3), many2 = Math.max(2, Math.round((K.leaves * long) / K.long));
      for (let j = 0; j < many2; j++) {
        const last = j === many2 - 1, t = last ? 1 : lerp(0.18, 0.96, (j + 0.5 * rng.next()) / (many2 - 1)), k = Math.min(n - 1, Math.floor(t * n)), foot = points[k].clone().lerp(points[k + 1], t * n - k), on = points[k + 1].clone().sub(points[k]).normalize(), across = new Vector3().crossVectors(on, new Vector3(0, 1, 0)).normalize(), turn = rng.vary(0, 0.35);
        const d = on.clone().multiplyScalar(last ? 1 : 0.55).addScaledVector(across, last ? turn : (j % 2 ? 1 : -1) * (0.85 + turn)).add(new Vector3(0, 0.45, 0)).normalize(); stalk(foot, d, K.stalk * (1 + L.vary * rng.vary(0, 1)), lerp(0.02, 0.32, t));
      }
    }
  }
  if ((params.windWeightScale ?? 1) !== 1) for (const s of stems) s.winds = s.winds.map((w) => w * params.windWeightScale);
  return { stems, terminalStems, size: 1, runners: runners.length };
}
