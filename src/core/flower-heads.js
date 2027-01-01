// Flower heads that grow with their shrub, or their tree: the balls of a hydrangea, the trusses of a rhododendron, the panicles of a lilac, the spikes
// of a lavender, the bells of a princess tree, and roses, oleanders and hibiscus, one by one or a few together.
//
// As with the stalks of the yuccas (flower-stalk.js) nothing is a finished piece. A plant has a dozen or more heads of its own, each grown from
// the plant's seed: a rich or a poor one, early or late, large or small; every twig in flower bears one of them, turned its own way. The dials
// (species.foliage) say how many twigs flower, how far the season has gone, how many flowers a head has, how large it is, which colour it
// has, how much sets fruit and how unlike the heads are.
//
// A head is a list of flowers, each with its place, the way it looks and its turn in the season: bud, flower, and then a fruit, a faded flower that
// stays, or nothing. Each rung draws the same flowers with fewer triangles. Close by a petal is a sheet with the outline it has in its photograph, bent out
// of the flower's foot, cupped, waved and rolled at its tip, no two of a flower alike and some of them older than the others; from a few steps it is a strip.
// The shape cuts the outline, there is no alpha. All parts share one picture, a column each, cut from photographs (scripts/texture/petals.py). A lavender's spikes and a
// princess tree's bells are drawn otherwise, from pieces with an outline of their own (`pieces`: flower-spikes.js, flower-bells.js).

import { Vector3, Quaternion, Matrix4 } from 'three/webgpu';
import { Shape, across, body, tube } from './flower-stalk.js';
import { growSpike } from './flower-spikes.js';
import { drawBells } from './flower-bells.js';
import { planUmbels } from './umbels.js';
import { planMushrooms } from './mushrooms.js';
import { planAxilFruit } from './axil-fruit.js';
import { planTwins } from './twin-flowers.js';
import { Rng } from './rng.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5)), TAU = Math.PI * 2, RAD = Math.PI / 180, OPEN = 0.3, OVER = 0.76; // the stage at which a flower opens, and at which it is over
const lerp = (a, b, t) => a + (b - a) * t, clamp = (t) => Math.max(0, Math.min(1, t)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export const HEAD = {
  form: 'dome',           // 'dome': all round a hub (count 1: a single flower); 'cone': up an axis; 'spike': up an axis in whorls (flower-spikes.js)
  count: 90,              // flowers
  stalk: 0.04, thick: 0.0025, // the head's own stalk above the twig's end, and its radius (m)
  radius: 0.07,           // dome: from the hub to the flowers' feet; cone: the same at its widest, from the axis (m)
  flat: 0.85, span: 128,  // dome: how high against how wide; how far down its sides it goes, from the top (deg)
  height: 0.14, widest: 0.2, foot: 0.6, tip: 0.25, // cone: how long; where it is widest, how wide below that and at its end (shares); a spike: how long
  tiers: 0,               // cone: its flowers stand at so many nodes, at each in two bunches opposite one another, a quarter turn on from node to node (0: one by one up the axis)
  lone: 0.25, lasts: 0.2, // spike: how many of them have their lowest ring apart from the others (share); how much of the season one flower is open
  up: 0.2,                // how far the flowers turn up to the light
  hang: 0,                // how far an open flower hangs from its stalk: 1 straight down
  jitter: 0.12,           // how uneven it stands
  tilt: null, sizes: 1,   // how far its flowers lean out of their row (0 upright .. 1; null: as uneven as it stands), and how unlike in size they are (x)
  dim: 0.72,              // dome: how much light is left to the flowers farthest in
  lumps: 0,               // dome: it is made of a few smaller ones side by side: how deep the valleys between them (share of the radius)
  tight: 0.45,            // how wide it is while all is in bud, against full flower: it spreads as it opens
  core: 0, coreOf: null,  // a dim body inside, so that one does not look through a dense head (share of its radius); which part's colours it wears (else those the head shows; 'mass': a crowd of open flowers of its colour, in bud the crowd of buds; 'core': a crowd of small buds; over, where the picture has them: 'dry', a crowd of dry flowers, 'husk', one of capsules)
  pedicels: true,         // every flower on a little stalk of its own
  order: 'any',           // which opens first: 'foot' the lowest or outermost, 'any'
                          // ('always': also under open flowers on a rich head, where they show: bells that hang on their stalks)
  // One flower. layers: rings of petals from outside in: { n, long, wide (m), open: [at the foot, at the tip] (deg off the flower's axis), cup (how far its
  // margins rise), twist (deg), outline [[along, share of the width] ...], part }; tube: { long, wide, foot }; cup: { long, wide, lobes, part }: a calyx round its foot; centre: { long, wide, at } (`close`: what it is close by, where the stamens stand round it one by one); stamens: { n, long, out, head: each with an anther so large, slim: how slender that is }
  // up, off: how far above the flower's foot, and how far from its axis, a ring stands (m)
  // Close by a petal has more: nets, its outline as its photograph shows it, one for each of the petals of a colour (petals.py --nets): rows of [place in the picture from foot to tip, how far up its
  // middle is, x and y of its left edge, x and y of its right one], in lengths of the petal; across: how many points stand side by side in each row; bend: by which share of its length it has turned from the first angle to the last (1); wrap: [at the foot, at the tip] how far it lies round the flower's axis like a piece of a tube (0..1); curl: how far its tip rolls on (deg, below 0: in again);
  // wave: [how many waves run up a margin, how high (share of the length)]; vary: how unlike a flower's petals are (0..1); tired: the share of them that is older, and hangs; deep: how dark it is at the foot;
  // heart: { long, wide, at }: the many small petals in the middle of a double rose (m)
  // brush: the column of a hibiscus instead of its centre: { long, wide, bend (how far it leans over), stamens: [how many, from, to (share of its length)], hair (how long a stamen is), head (its anther), tips, tip (how long one is), pad } (m)
  // each: every petal of a flower has a picture of its own among those of its colour (else all of one flower the same); blotch: the uppermost has the first of them, the others the rest
  // near: whatever of all this is different close by
  flower: { layers: [{ n: 4, long: 0.018, wide: 0.019, open: [82, 92], cup: 0.12 }] },
  rim: null,              // a few showy flowers round the edge of a flat head: { count, flower, reach (x the radius), colour (which column; else the head's) }
  bud: { long: 0.007, wide: 0.0055 }, fruit: null, // { long, wide, nod, part }; a bud: `young`, how large it is to begin with, against the day it opens
  detail: 0,              // 1: even close by a petal is one triangle, and what hides behind it is left out
  mixed: false,           // true: every flower of a head has a colour of its own among those of the picture (a chestnut's, yellow and then crimson at heart)
  fade: false,            // true: what is over stays, faded; false: it falls
  wither: null,           // { long, wide, rows }: a flower that is over rolls its petals up into one body (seen close by; from farther off it stands half shut)
  stage: 0.45, spread: 0.3, fruitSet: 0.4, colour: 0,
};
const ROUND = [[0, 0], [0.58, 1], [1, 0.54]];

/**
 * The farther rungs of a head draw fewer of its flowers, larger, and mostly the outer ones: with them goes the shade the others stood in, and a hydrangea's heads grew lighter by a tenth when they
 * changed. So each rung's shade is brought to the near one's on the average, by the area that wears it.
 */
function evenShade(lods) {
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), mean = ({ index: I, attributes: { position: P, aShade: A } }) => { let sum = 0, all = 0; for (let t = 0; t < I.count; t += 3) { const [i, j, k] = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, j).sub(a); c.fromBufferAttribute(P, k).sub(a); const area = b.cross(c).length(); all += area; sum += (area * (A.getX(i) + A.getX(j) + A.getX(k))) / 3; } return all ? sum / all : 1; };
  const near = mean(lods[0]); for (const g of lods.slice(1)) { const by = near / mean(g), { array } = g.attributes.aShade; for (let i = 0; i < array.length; i++) array[i] = Math.min(1, array[i] * by); }
}

/** One head: { lods: [near, middle, far] (and, high up in a tree, a speck of colour), height, radius, foot, top }. `map`: its picture's { columns, gutter, parts: part -> [first column, how many kinds (colours), pictures of each kind side by side (1), columns that each is wide (1)] }. */
export function growHead(k, seed, map) {
  if (map.pieces && k.form === 'spike') return growSpike({ ...HEAD, ...k }, seed, map); // (pieces that are cut out of photographs, each with its own outline)
  const plan = planHead({ ...HEAD, ...k }, new Rng(seed)), lods = (k.loft ? [0, 1, 2, 3] : [0, 1, 2]).map((rung) => (map.pieces ? drawBells : drawHead)(plan, map, rung)); evenShade(lods); const P = lods[0].attributes.position;
  let height = 0, radius = 0; for (let i = 0; i < P.count; i++) { height = Math.max(height, P.getY(i)); radius = Math.max(radius, Math.hypot(P.getX(i), P.getZ(i))); }
  return { lods, height, radius, foot: plan.k.thick, top: [plan.hub.x, plan.hub.z], hub: plan.hub, snow: false, count: plan.count, simple: () => drawHead({ ...plan, k: { ...plan.k, every: true } }, map, 1) };
}

/** Everything on one head: its flowers, each with what has become of it. */
export function planHead(k, rng) {
  const spread = lerp(k.tight, 1, smooth(0.1, OPEN + 0.16, k.stage)); k = { ...k, radius: k.radius * spread, height: k.height * lerp(0.5, 1, spread) };
  const units = [], count = { bud: 0, flower: 0, faded: 0, fruit: 0 }, many = Math.max(1, Math.round(k.count)), side = rng.range(0, TAU), bow = 0.08 * k.height * rng.range(0.3, 1.4), Y = new Vector3(0, 1, 0);
  const hub = new Vector3(0, k.stalk, 0), axis = (t) => new Vector3(Math.cos(side) * bow * t * t, k.stalk + k.height * t, Math.sin(side) * bow * t * t), dome = k.form === 'dome';
  const wide = (t) => (t < k.widest ? lerp(k.foot, 1, Math.sin((t / k.widest) * Math.PI / 2)) : lerp(1, k.tip, smooth(k.widest, 1.05, t) ** 1.15) * (t > 0.93 ? 1 - 0.5 * ((t - 0.93) / 0.07) ** 2 : 1));
  // (as many flowers to every piece of a cone's skin: its lower, wider part has more of them)
  const sum = [0]; if (k.form === 'cone') for (let i = 1; i <= 40; i++) sum.push(sum[i - 1] + wide((i - 0.5) / 40)); const at = (share) => { const want = share * sum[40]; let i = 1; while (i < 40 && sum[i] < want) i++; return (i - 1 + (want - sum[i - 1]) / (sum[i] - sum[i - 1])) / 40; };
  const room = Math.sqrt((TAU * (1 - Math.cos(k.span * RAD))) / many), loose = Math.min(0.5, k.jitter * 3), taken = [];
  for (let i = 0; i < many; i++) {
    // (each flower draws the same numbers whatever becomes of it: the season moves nothing else)
    const j = [rng.vary(0, 1), rng.vary(0, 1), rng.vary(0, 1), rng.vary(0, 1)], early = rng.vary(0, 0.06), turn = rng.next(), sets = rng.next(), spin = rng.range(0, TAU), rnd = rng.next(), own = 1 + (rng.range(0.88, 1.12) - 1) * k.sizes, limp = rng.next();
    let p, look, s, node = null;
    if (dome) {
      const e = many > 1 ? (i + 0.5) / many : 0, polar = many > 1 ? Math.acos(1 - (1 - Math.cos(k.span * RAD)) * e) + j[0] * loose * room * 0.7 : j[0] * k.jitter * 2; const az = i * GOLDEN + (j[1] * loose * room * 0.7) / Math.max(0.3, Math.sin(polar)), d = new Vector3(Math.sin(polar) * Math.cos(az), Math.cos(polar), Math.sin(polar) * Math.sin(az)), far = k.radius * (1 + j[2] * k.jitter) * (1 - k.lumps * Math.max(0, Math.sin(polar)) * (0.5 + 0.5 * Math.cos(az * 4 + side)));
      p = hub.clone().add(new Vector3(d.x * far, d.y * far * k.flat, d.z * far)); look = d.clone(); s = k.order === 'foot' ? 1 - e : turn;
    } else {
      const t0 = clamp(at((i + 0.5) / many) + j[0] * 0.02); let az = i * GOLDEN + j[1] * 0.14, t = t0;
      if (k.tiers) { const tier = Math.min(k.tiers - 1, Math.floor(t0 * k.tiers)), seat = (taken[tier] = (taken[tier] ?? -1) + 1), by = seat >> 1; node = (tier + 0.35) / k.tiers; t = clamp(node + (0.32 + 0.3 * j[0] - 0.12 * (by % 2)) / k.tiers); az = side + tier * (Math.PI / 2) + (seat % 2) * Math.PI + ((by % 2 ? 1 : -1) * Math.ceil(by / 2) + 0.22 * j[1]) * 0.62; }
      const out = new Vector3(Math.cos(az), 0, Math.sin(az));
      const lump = 1 + 0.2 * Math.sin(az * 2 + t * 19 + side) * (1 - 0.6 * t); p = axis(t).addScaledVector(out, k.radius * wide(t) * lump * (1 + j[2] * k.jitter));
      look = out.clone().multiplyScalar(lerp(1, 0.35, t * t)); look.y += lerp(0.15, 1, t * t); look.normalize(); s = k.order === 'foot' ? t : turn;
    }
    const face = look.clone(); look.lerp(Y, k.up).add(new Vector3(j[1], j[3], j[2]).multiplyScalar(k.tilt ?? 0.12 + k.jitter * 0.6)).normalize();
    const age = k.stage * (1 + k.spread) - s * k.spread + early; let part = null, size = 1, open = 1;
    if (age < OPEN) { part = 'bud'; size = lerp(k.bud.young ?? 0.45, 1, smooth(0, OPEN, age)); } else if (age < OVER) { part = 'flower'; open = smooth(OPEN - 0.06, OPEN + 0.13, age); size = lerp(0.86, 1, open); }
    else if (k.fruit && sets < k.fruitSet) { part = 'fruit'; size = lerp(0.4, 1, smooth(OVER, OVER + 0.2, age)); } else if (k.fade && age < OVER + 0.12 + 0.5 * (1 - sets)) { part = 'faded'; open = lerp(0.9, 0.62, smooth(OVER, 1.2, age)); size = 0.94; }
    if (k.hang && part === 'flower') look.lerp(_d.set(0, -1, 0), k.hang * lerp(0.86, 1.12, limp)).normalize();
    units.push({ part, at: p, look, face, size: size * own, open, spin, rnd, limp, shade: 1, s, node, past: age >= OVER }); if (part) count[part]++;
  }
  // the showy ones at the rim open first and stay longest
  for (let i = 0; k.rim && i < Math.round(k.rim.count); i++) {
    const az = ((i + rng.vary(0, 0.35)) / Math.max(1, Math.round(k.rim.count))) * TAU, own = rng.range(0.8, 1.15), spin = rng.range(0, TAU), rnd = rng.next(), limp = rng.next(), low = Math.cos(k.span * RAD), out = Math.sin(Math.min(90, k.span) * RAD) * k.radius * (k.rim.reach ?? 1.15), age = k.stage * (1 + k.spread) + 0.06;
    const p = hub.clone().add(new Vector3(Math.cos(az) * out, low * k.radius * k.flat, Math.sin(az) * out)), face = new Vector3(Math.cos(az) * 0.45, 1, Math.sin(az) * 0.45).normalize(), look = face.clone().add(new Vector3(rng.vary(0, 0.2), 0, rng.vary(0, 0.2))).normalize();
    const part = age < OPEN * 0.7 ? 'bud' : age < 1 ? 'flower' : 'faded'; units.push({ part, at: p, look, face, size: own, open: smooth(OPEN * 0.6, OPEN + 0.1, age), spin, rnd, limp, shade: 1, s: 0, past: age >= OVER, rim: true }); count[part]++;
  }
  // how much of the sky each sees past its neighbours: a flower that stands farther in less, and those on the under side less
  const reach = units.reduce((m, u) => Math.max(m, u.at.distanceTo(hub)), 1e-6); for (const u of units) { const far = u.at.distanceTo(hub) / reach; u.deep = dome && many > 24 && far < 0.8; u.shade = (dome ? lerp(k.dim, 1, smooth(0.7, 1.0, far)) : 1) * lerp(0.72, 1, smooth(-1, 0.25, u.face.y)); }
  return { k, units, hub, axis, wide, count, dome };
}

// ---- the shapes --------------------------------------------------------------------------------------------------

const _d = new Vector3(), _s = new Vector3(), _n = new Vector3(), _p = new Vector3(), _q = new Vector3(), _w = new Vector3();
/** One petal: a strip out of `foot`, between the flower's axis `a` and the way `r` it goes; its inner side is its front. */
function petal(S, foot, a, r, l, size, open, rows, part, pick, shade, face, three) {
  _s.crossVectors(a, r).normalize(); const long = l.long * size, half = l.wide * 0.5 * size; _p.copy(foot); let before = null, was = 0;
  const from = l.open[0] * lerp(0.3, 1, open), to = l.open[1] * lerp(0.12, 1, open), tw = (l.twist ?? 0) * RAD;
  for (const [t, w] of rows) {
    const g = lerp(from, to, (t + was) / 2) * RAD; _p.addScaledVector(a, Math.cos(g) * long * (t - was)).addScaledVector(r, Math.sin(g) * long * (t - was)); was = t;
    const h = lerp(from, to, t) * RAD; _d.copy(a).multiplyScalar(Math.cos(h)).addScaledVector(r, Math.sin(h)); const u = _q.copy(_s); if (tw) u.applyAxisAngle(_d, tw); _n.crossVectors(_d, u); const lift = (l.cup ?? 0) * half * w, ids = [], light = shade * lerp(0.8, 1, smooth(0, 0.6, t));
    for (const e of w ? (three ? [-1, 0, 1] : [-1, 1]) : [0]) {
      const v = new Vector3().copy(_p).addScaledVector(u, e * half * w).addScaledVector(_n, Math.abs(e) * lift), n = new Vector3().copy(_n).addScaledVector(u, -e * (l.cup ?? 0) * 0.8).normalize().multiplyScalar(0.72).addScaledVector(face, 0.28);
      ids.push(S.put(v, n, S.u(part, pick, (e + 1) / 2), t, light));
    }
    if (before) for (let i = 0; i < Math.max(before.length, ids.length) - 1; i++) { const b0 = before[Math.min(i, before.length - 1)], b1 = before[Math.min(i + 1, before.length - 1)], c0 = ids[Math.min(i, ids.length - 1)], c1 = ids[Math.min(i + 1, ids.length - 1)]; if (b0 !== b1) S.tri(b0, b1, c0); if (c0 !== c1) S.tri(b1, c1, c0); }
    before = ids;
  }
}

const own01 = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); }; // a number of its own for each part of a flower, 0..1, the same on every run
/**
 * One petal close by: a sheet with its own outline (`l.nets`, or the outline of the layer), its inner side its front. It bends from the angle at its foot to the one at its tip and
 * rolls on there (curl), its margins rise (cup) and wave. `h`: this petal's number, for everything in which it differs from its neighbours.
 */
function sheet(S, foot, a, r, l, size, open, part, pick, shade, face, h, soft, plain) {
  const n = (i) => own01(h, i) * 2 - 1, unlike = l.vary ?? 0.5, tired = own01(h, 9) < (l.tired ?? 0) ? 1 : 0, long = l.long * size * (1 + 0.1 * unlike * n(1)), half = (l.wide / l.long) * 0.5 * (1 + 0.09 * unlike * n(2)) * (1 - 0.12 * tired);
  const from = (l.open[0] * lerp(0.3, 1, open) + 7 * unlike * n(3) * open + 12 * tired) * RAD, to = (l.open[1] * lerp(0.12, 1, open) + 15 * unlike * n(4) * open + 26 * tired) * RAD, curl = ((l.curl ?? 0) * open + 26 * unlike * n(5) * open) * RAD, cup = (l.cup ?? 0) * (1 + 0.6 * unlike * n(6)) * 1.6, tw = ((l.twist ?? 0) + 11 * unlike * n(7)) * RAD, flip = own01(h, 8) < 0.5, [waves, high] = l.wave ?? [0, 0], wave0 = n(10) * 3, wave1 = n(11) * 3;
  const [first, many, each = 1] = S.map.parts[part], nets = l.nets, net = nets ? nets[Math.min(nets.length - 1, Math.floor(((pick * many) % 1) * each) % nets.length)] : (l.outline ?? ROUND).map(([t, w]) => [t, t, -half * w, t, half * w, t]), fit = half / net.reduce((m, q) => Math.max(m, (q[4] - q[2]) / 2), 1e-6), widest = half;
  _s.crossVectors(a, r).normalize(); const angle = (y) => lerp(from, to, Math.min(1, y / (l.bend ?? 1))) + curl * smooth(0.5, 1, y), [round0, round1] = l.wrap ?? [0, 0], N = 14, along = [0], out = [0]; for (let i = 0; i < N; i++) { const g = angle((i + 0.5) / N); along.push(along[i] + Math.cos(g) / N); out.push(out[i] + Math.sin(g) / N); }
  const spot = (x, y, to3) => { // where a point of the flat sheet (x across, y up, in lengths of the petal) comes to lie
    const i = Math.max(0, Math.min(N - 1, Math.floor(y * N))), f = y * N - i, g = angle(y), A = along[i] + (along[i + 1] - along[i]) * f, R = out[i] + (out[i + 1] - out[i]) * f, e = x / widest, edge = e * e, w = waves ? high * edge * smooth(0.12, 0.55, y) * Math.sin(y * waves * TAU + (x > 0 ? wave0 : wave1) + e) : 0;
    const lift = widest * (cup * 0.5 * edge * (0.35 + 0.65 * y)) + w, X = x * Math.cos(tw), up = lift + x * Math.sin(tw), ca = Math.cos(g), sa = Math.sin(g); // (its front looks to the flower's axis at the foot, and up where it lies open)
    const w1 = lerp(round0, round1, y), around = (l.off ?? 0) * size / long + R, turn = w1 && Math.max(-2.5, Math.min(2.5, X / Math.max(around, 0.02))), c = Math.cos(turn), s = Math.sin(turn), out1 = around - up * ca; // (wrapped round the flower's axis, as far as `wrap` says: at its foot a petal is a piece of a tube)
    to3.set(0, 0, 0).addScaledVector(a, (A + up * sa) * long).addScaledVector(r, lerp(R - up * ca, out1 * c - around + R, w1) * long).addScaledVector(_s, lerp(X, out1 * s, w1) * long); return to3;
  };
  const rows = [];
  for (const [k, q] of net.entries()) {
    if ((plain && k && k < net.length - 2) || (l.less && (k === 1 || (l.less > 1 && k === net.length - 2)))) continue; // (of one behind the others only its foot, its widest place and its tip)
    const [v, ym, xl0, yl0, xr0, yr0] = q, [xl, yl, xr, yr] = flip ? [-xr0, yr0, -xl0, yl0] : [xl0, yl0, xr0, yr0], point = (xr - xl) * fit < 0.012, count = point ? 1 : plain ? 2 : l.across?.[k] ?? 2, light = shade * lerp(l.deep ?? 0.8, 1, smooth(0, 0.6, v)), ids = [], us = [];
    for (let i = 0; i < count; i++) {
      const e = count > 1 ? (i / (count - 1)) * 2 - 1 : 0, b = Math.abs(e), x = (e < 0 ? xl : xr) * fit * b, y = Math.min(1, Math.max(0, lerp(ym, e < 0 ? yl : yr, b * b))), d = 0.02;
      spot(x, y, _p); spot(x + d, y, _d).sub(spot(x - d, y, _q)); const dx = _w.copy(_d); spot(x, Math.min(1, y + d), _d).sub(spot(x, Math.max(0, y - d), _q)); _n.crossVectors(_d, dx).normalize().multiplyScalar(1 - soft).addScaledVector(face, soft);
      ids.push(S.put(_p.add(foot), _n, S.u(part, pick, flip ? (1 - e) / 2 : (e + 1) / 2), v, light)); us.push(e);
    }
    if (rows.length) { // between two rows with as many points as they please
      const { ids: B, us: bu } = rows[rows.length - 1]; let i = 0, j = 0;
      while (i < B.length - 1 || j < ids.length - 1) { const low = j >= ids.length - 1 || (i < B.length - 1 && (bu[i] + bu[i + 1]) / 2 <= (us[j] + us[j + 1]) / 2); if (low) { S.tri(B[i], B[i + 1], ids[j]); i++; } else { S.tri(B[i], ids[j + 1], ids[j]); j++; } }
    }
    rows.push({ ids, us });
  }
}

const OVAL = [[0, 0], [0.22, 0.72], [0.55, 1], [0.85, 0.62], [1, 0]], DROP = [[0, 0], [0.45, 1], [1, 0]], RING = [[0, 1], [1, 0]], FULL = [[0, 0.45], [0.25, 0.92], [0.6, 1], [0.88, 0.62], [1, 0.12]];

/** Rows of a round body so long and so wide, its picture laid along its skin and not by height: else a flat head's whole top had a mere strip of it. */
const evenly = (rows, long, wide) => { let run = 0; const at = rows.map(([t, w], i) => (i ? (run += Math.hypot((w - rows[i - 1][1]) * wide, (t - rows[i - 1][0]) * long)) : 0)); return rows.map(([t, w], i) => [t, w, at[i] / run]); };

function bloom(S, u, k, rung, colour) {
  const far = rung === 2; if (rung === 1 && k.detail === 1) rung = 2;
  if (!rung && k.detail === 1 && !k.flower.near) rung = 1; // (small florets in their hundreds)
  const plain = !rung && ((k.count > 24 && (u.face.y < 0 || u.deep)) || (k.count > 7 && u.face.y < -0.1)); // (the under side of a full head, and what stands behind the others)
  // (a petal with a blotch stands uppermost: such a flower is not turned)
  const f = !rung && k.flower.near ? { ...k.flower, ...k.flower.near } : k.flower, dead = u.part === 'faded', part = dead ? 'faded' : 'petal', shades = S.map.parts.petal[1], pick = dead || k.mixed ? (u.rnd * 7.3) % 1 : (Math.floor(colour * shades) + ((u.rnd * 13.7) % 1) * 0.999) / shades, a = u.look, [x] = across(a, f.layers[0].blotch ? -Math.PI / 2 : u.spin), foot = u.at.clone(), r = new Vector3(), big = f.layers.reduce((m, l) => Math.max(m, l.long), 0) > 0.03;
  const size = u.size * (rung === 2 ? (k.detail === 1 ? (far ? 2 : k.every ? 1.1 : 1.35) : k.count > 7 ? 1.5 : 1.12) : rung && k.loft && k.count > 12 ? 1.36 : 1);
  if (f.tube) { const t = f.tube; if (rung < 2 && k.detail !== 1) body(S, foot, a, t.long * size, t.wide * 0.5 * size * lerp(0.7, 1, u.open), !rung && t.rows ? t.rows : rung || k.count > 12 ? [[0, t.foot ?? 0.4], [1, 1]] : [[0, 0], [0.1, t.foot ?? 0.4], [1, 1]], rung ? 3 : t.sides ?? (k.count > 12 ? 4 : 5), u.spin, t.part ?? part, pick, u.shade * 0.82); foot.addScaledVector(a, t.long * size * 0.96); }
  if (f.cup && rung < (k.loft && k.count > 12 ? 1 : 2)) { // a calyx: a cup round the bell's foot, at close quarters with its lobes
    const q = f.cup, many = k.count > 12; body(S, u.at.clone().addScaledVector(a, -0.12 * q.long * size), a, q.long * size, q.wide * 0.5 * size, rung || many ? [[0, 0.52], [1, 1]] : [[0, 0.25], [0.35, 0.95], [1, 1]], rung ? 3 : many ? 4 : 5, u.spin, q.part ?? 'bud', u.rnd, u.shade);
    if (!rung && !many) for (let j = 0; j < (q.lobes ?? 0); j++) { const g = ((j + 0.5) / q.lobes) * TAU; r.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(_q.crossVectors(a, x), Math.sin(g)).normalize(); petal(S, u.at.clone().addScaledVector(a, 0.7 * q.long * size).addScaledVector(r, q.wide * 0.46 * size), a, r, { long: q.long * 0.8, wide: q.wide * 0.85, open: [20, 62] }, size, 1, [[0, 1], [0.5, 0.8], [1, 0]], q.part ?? 'bud', (u.rnd + j * 0.37) % 1, u.shade, u.face, false); }
  }
  for (const [i, l] of f.layers.entries()) {
    if (dead && !rung && k.wither && !l.part) { if (!i) body(S, foot, a, k.wither.long * size, k.wither.wide * 0.5 * size, k.wither.rows, 7, u.spin, 'faded', u.rnd, u.shade); continue; }
    if (!rung && f.heart && l.within === 1) continue;                                          // (the innermost ring of a double rose: close by its heart stands there)
    if (rung && l.fine) continue; if (rung === 2 && i > 1) break;
    const n = rung === 2 ? Math.min(l.n, big ? 5 : 4) : l.n, own = l.part ?? part, rows = rung === 0 ? l.outline ?? ROUND : big && rung === 1 ? [[0, 0.1], [0.62, 1], [1, 0.5]] : [[0, 0], [0.84, 1]], shut = lerp(u.open, 1, l.part ? 1 : 0);
    if (rung === 2 && !big && f.tube && (u.rnd * 61) % 1 < 0.55) { // ... a bell, every other one, its side: those at the edge of a head look past the viewer
      const s = across(a, u.spin + 0.6)[0], n = _n.crossVectors(a, s).multiplyScalar(0.7).addScaledVector(u.face, 0.3).clone(), h = l.long * size * 0.8, ids = [[u.at, 0, 0, 0.1], [foot, 1, 0, 0.7], [foot, 0, 0.6, 1], [foot, -1, 0, 0.7]].map(([p, e, on, v]) => S.put(_p.copy(p).addScaledVector(s, e * h).addScaledVector(a, on * h), n, S.u(own, pick, 0.5 + e / 2), v, u.shade)); S.tri(ids[0], ids[1], ids[2]); S.tri(ids[0], ids[2], ids[3]); break;
    }
    if (rung === 2 && !big) { // from far off a floret is one leaf of colour
      const s = across(a, u.spin + 0.6)[0], c = new Vector3().crossVectors(a, s), h = l.long * size * 0.95, ids = [[0, 0.5, 0.2], [1, 1, 0.7], [0, 0.5, 1], [-1, 0, 0.7]].map(([e, uu, v], j) => S.put(_p.copy(foot).addScaledVector(s, (j % 2 ? e : 0) * h).addScaledVector(c, (j % 2 ? 0 : j - 1) * h), _n.copy(a).multiplyScalar(0.7).addScaledVector(u.face, 0.3), S.u(own, pick, uu), v, u.shade)); S.tri(ids[0], ids[1], ids[2]); S.tri(ids[0], ids[2], ids[3]); break;
    }
    for (let j = 0; j < n; j++) {
      const h = u.rnd * 53 + i * 7.31 + j * 1.93, g = ((j + (l.turn ?? (i % 2) * 0.5) + (rung || !l.vary ? 0 : 0.09 * l.vary * (own01(h, 12) * 2 - 1))) / n) * TAU, c = Math.cos(g), s = Math.sin(g); r.copy(x).multiplyScalar(c).addScaledVector(_q.crossVectors(a, x), s).normalize();
      const at = _d.copy(foot).addScaledVector(a, (((j % 2) * 0.035 + i * 0.01) * l.long + (l.up ?? 0)) * size).addScaledVector(r, (l.off ?? 0) * size).clone();   // (neighbours lie one over the other)
      const mine = own === 'petal' ? (l.blotch ? (Math.floor(pick * shades) + (j ? 1 + own01(h, 13) * ((S.map.parts.petal[2] ?? 1) - 1) * 0.999 : 0.5) / (S.map.parts.petal[2] ?? 1)) / shades : l.each ? (Math.floor(pick * shades) + own01(h, 13) * 0.999) / shades : pick) : S.map.parts[own][1] === shades ? pick : (u.rnd + j * 0.37) % 1, z = size * (dead ? lerp(0.85, 1, (u.limp * 7 + j * 0.31) % 1) : 1);
      if (rung) petal(S, at, a, r, l, z, shut, rows, own, mine, u.shade, u.face, false); else sheet(S, at, a, r, l, z, shut, own, mine, u.shade, u.face, h, l.soft ?? (big ? 0.12 : 0.28), plain);
    }
  }
  if (dead || rung === 2 || plain) return;
  const heart = S.map.parts.centre?.[1] === shades ? pick : 0; // (a heart for each colour, where the picture has them)
  if (f.heart && !rung && f.layers[0].within != null) { whorl(S, foot, a, x, u, f.heart, size * lerp(0.6, 1, u.open), pick); return; }
  if (f.brush && !rung) return brush(S, foot, a, x, u, f.brush, size, heart);
  if (f.centre) { const q = rung ? f.centre : { ...f.centre, ...f.centre.close }; body(S, foot.clone().addScaledVector(a, (q.at ?? 0) * size), a, q.long * size, q.wide * 0.5 * size, q.rows ?? RING, rung ? 3 : q.sides ?? 3, u.spin, 'centre', heart, u.shade); }
  if (f.stamens?.head && !rung) { const q = f.stamens, y = new Vector3().crossVectors(a, x); for (let j = 0; j < q.n; j++) { const g = j * GOLDEN + u.spin, h = own01(u.rnd, j), d = a.clone().multiplyScalar(Math.cos(q.out * RAD * lerp(0.35, 1.25, h))).addScaledVector(x, Math.cos(g) * Math.sin(q.out * RAD * lerp(0.35, 1.25, h))).addScaledVector(y, Math.sin(g) * Math.sin(q.out * RAD * lerp(0.35, 1.25, h))).normalize(), to = foot.clone().addScaledVector(d, q.long * size * lerp(0.85, 1.15, own01(u.rnd, j + 60))), s = new Vector3().crossVectors(d, a).normalize().multiplyScalar(q.wide * size), n = new Vector3().crossVectors(s, d).normalize(); S.tri(S.put(to.clone().sub(s), n, S.u('centre', heart, 0.6), 0.2, u.shade), S.put(to.clone().add(s), n, S.u('centre', heart, 0.35), 0.2, u.shade), S.put(foot, n, S.u('centre', heart, 0.5), 0.5, u.shade * 0.8)); /* (its thin end in the throat) */ body(S, to, d.lerp(a, 0.5).normalize(), q.head * 0.8 * size, q.head * (q.slim ?? 0.55) * size, q.sides ? RING : DROP, 3, g, 'anther', h, u.shade); } }
  else if (f.stamens && !rung) for (let j = 0; j < f.stamens.n; j++) { const g = (j / f.stamens.n) * TAU + u.spin, o = f.stamens.out * RAD * lerp(0.6, 1.2, (j * 0.618 + u.rnd) % 1); r.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(_q.crossVectors(a, x), Math.sin(g)); petal(S, foot, a, r, { long: f.stamens.long, wide: f.stamens.wide ?? 0.0014, open: [o / RAD, o / RAD * 0.3] }, size, u.open, [[0, 0.55], [1, 1]], 'centre', 0, u.shade, u.face, false); }
}

/** The heart of a double rose, close by: its many small petals as one uneven cushion, the picture once round it. */
function whorl(S, foot, a, x, u, q, size, pick) {
  const y = new Vector3().crossVectors(a, x), sides = 8; let before = null;
  for (const [k, [t, w]] of [[0, 1], [0.62, 0.6], [1, 0]].entries()) {
    const ids = []; for (let j = 0; j <= sides; j++) { const g = (j / sides) * TAU + u.rnd * 9, h = own01(u.rnd * 7 + k, j % sides), r = w * q.wide * 0.5 * size * lerp(0.86, 1.12, h); _n.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); _p.copy(foot).addScaledVector(a, (q.at + q.long * (t + (w ? 0.5 * (h - 0.5) : -0.25))) * size).addScaledVector(_n, r); ids.push(S.put(_p, _n.multiplyScalar(0.45 * w).addScaledVector(a, 1), S.u('heart', pick, j / sides), t, u.shade * lerp(0.86, 1, w))); }
    if (before) for (let j = 0; j < sides; j++) { S.tri(before[j], before[j + 1], ids[j]); if (w) S.tri(before[j + 1], ids[j + 1], ids[j]); }
    before = ids;
  }
}

/** A column of stamens, close by: every stamen a thread with its anther, and at the end the pads. */
function brush(S, foot, a, x, u, q, size, heart) {
  const y = new Vector3().crossVectors(a, x), away = x.clone().multiplyScalar(Math.cos(u.rnd * 40)).addScaledVector(y, Math.sin(u.rnd * 40)), long = q.long * size, at = (t) => foot.clone().addScaledVector(a, long * t).addScaledVector(away, long * (q.bend ?? 0) * t * t), out = new Vector3(), d = new Vector3();
  tube(S, [0, 0.36, 0.7, 1].map(at), [1, 0.8, 0.72, 0.45].map((w) => w * q.wide * 0.5 * size), 4, 'centre', heart, u.shade, 0);
  const thread = (from, to, w, v) => { const s = new Vector3().subVectors(to, from).cross(a).normalize().multiplyScalar(w), n = d.clone().cross(s).normalize(); S.tri(S.put(from.clone().add(s), n, S.u('centre', heart, 0.3), v, u.shade), S.put(from.clone().sub(s), n, S.u('centre', heart, 0.7), v, u.shade), S.put(to, n, S.u('centre', heart, 0.5), 1, u.shade)); };
  const [many, low, high] = q.stamens;
  for (let i = 0; i < many; i++) { const g = i * GOLDEN + u.spin, h = own01(u.rnd, i), from = at(lerp(low, high, (i + h) / many)); out.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); d.copy(out).addScaledVector(a, 0.25 + 0.6 * h).normalize(); const to = from.clone().addScaledVector(d, q.hair * size * lerp(0.7, 1.25, own01(u.rnd, i + 50))); thread(from, to, q.wide * 0.1 * size, 0.7); body(S, to, d, q.head * size, q.head * 0.55 * size, DROP, 3, g, 'anther', h, u.shade); }
  for (let i = 0; i < (q.tips ?? 0); i++) { const g = (i / q.tips) * TAU + u.spin * 2, from = at(0.97); out.copy(x).multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); d.copy(a).addScaledVector(out, 0.75).normalize(); const to = from.clone().addScaledVector(d, q.tip * size); thread(from, to, q.wide * 0.13 * size, 0.9); body(S, to.addScaledVector(d, -0.3 * q.pad * size), d, q.pad * size, q.pad * 0.6 * size, [[0, 0.2], [0.55, 1], [1, 0]], 4, g, 'stigma', 0, u.shade); }
}

function drawHead(plan, map, rung) {
  const S = Object.assign(new Shape(map), { evenly: true }), { k, units, hub, axis, wide, dome } = plan, n = units.length, colour = (k.colour + 0.5) / map.parts.petal[1], over = units.filter((u) => u.past).length > n / 2, shut = units.filter((u) => u.part === 'bud').length > n / 2;
  if (rung === 3) { // high up and far off: one body of the colour that most of it has, as thick as it looks through its gaps
    const c = { petal: 0, bud: 0, fruit: 0, faded: 0 }; for (const u of units) if (u.part) c[u.part === 'flower' ? 'petal' : u.part]++; const [part, most] = Object.entries(c).reduce((a, b) => (b[1] > a[1] ? b : a)); if (!most) return S.done();
    const f = k.flower, out = part === 'petal' ? (f.tube?.long ?? 0) + f.layers[0].long * 0.5 : (k[part]?.long ?? 0.01), full = Math.min(1, most / n + 0.2), foot = dome ? hub.clone().add(new Vector3(0, -k.radius * k.flat, 0)) : axis(0), top = dome ? hub.clone().add(new Vector3(0, k.radius * k.flat + out, 0)) : axis(1).add(new Vector3(0, out * 0.5, 0));
    body(S, foot, top.clone().sub(foot).normalize(), top.distanceTo(foot), (k.radius + out) * 0.66 * Math.sqrt(full), DROP, 4, 0.4, part, part === 'petal' ? colour : 0.5, 0.86); return S.done();
  }
  const sides = k.thick < 0.0015 ? 3 : [5, 4, 3][rung], low = new Vector3(0, -0.012, 0);
  if (dome) tube(S, [low, hub.clone().multiplyScalar(0.5), hub], [k.thick, k.thick * 0.95, k.thick * 0.8], sides, 'stalk', 0, 0.85, 0);
  else { const T = rung === 2 ? [0, 1] : [0, 0.35, 0.7, 1]; tube(S, [low, ...T.map(axis)], [k.thick, k.thick * 0.95, ...T.slice(1).map((t) => k.thick * lerp(0.9, 0.35, t))], sides, 'stalk', 0, 0.85, 0); }
  const inside = over ? (k.coreOf === 'core' && map.parts.husk ? 'husk' : k.coreOf === 'mass' && map.parts.dry ? 'dry' : k.fade ? 'faded' : null) : k.coreOf === 'mass' ? (!shut ? 'mass' : map.parts.core ? 'core' : 'bud') : k.coreOf ?? (shut ? 'bud' : 'petal'); // (between open flowers one sees others in the shade)
  if (k.core && inside) {
    if (dome) { const R = k.radius * k.core, H = R * k.flat; const low = k.span <= 90 ? 0.32 : 0.72; body(S, hub.clone().add(new Vector3(0, -H * low, 0)), new Vector3(0, 1, 0), H * (1 + low), R, evenly(OVAL, H * (1 + low), R), // (a flat head is flat below as well)
      [k.coreOf === 'core' ? 9 : 7, 5, 5][rung], 0, inside, inside === 'petal' || inside === 'mass' ? colour : 0.5, inside === 'core' || inside === 'husk' ? 0.62 : inside === 'mass' || inside === 'dry' ? 0.34 : rung === 2 ? 0.5 : 0.14); }
    else { const end = inside === 'mass' ? 0.76 : 0.98; // (its tip is open)
      body(S, axis(0.02), axis(end).sub(axis(0.02)).normalize(), k.height * (end - 0.04), k.radius * k.core, (rung ? [0, 0.3, 1] : [0, 0.2, 0.5, 0.8, 1]).map((t, i, a) => [t, i === 0 || i === a.length - 1 ? 0 : wide(t * end)]), [6, 5, 4][rung], 0, inside, colour, rung === 2 ? 0.55 : inside === 'mass' ? 0.27 : inside === 'stalk' ? 0.42 : 0.16); }
  }
  const fewer = n > 7 && rung && !k.every ? (rung === 2 ? (k.detail === 1 ? 5 : 2.4) : k.detail === 1 ? 1.7 : k.loft && n > 12 ? (n > 50 ? 2.2 : 1.8) : 1) : 1;
  for (const [i, u] of units.entries()) {
    if (fewer > 1 && !u.rim && Math.floor(i / fewer) === Math.floor((i - 1) / fewer) && i) continue;
    const foot = dome ? hub : axis(clamp((u.at.y - k.stalk) / Math.max(1e-6, k.height) - 0.06));
    if (k.pedicels && (rung === 0 || (rung === 1 && n < 7)) && (u.part || k.fruit) && (k.pedicels === 'always' || !(n > 11 && u.part === 'flower'))) tube(S, [foot, u.at.clone().addScaledVector(u.look, 0.001)], [k.thick * 0.42, k.thick * 0.36], 3, 'stalk', 0, u.shade * 0.85, 0);
    else if (k.pedicels && !rung && u.part === 'flower' && n < 40) for (const s of across(u.at.clone().sub(foot).normalize(), u.spin)) { const w = s.clone().multiplyScalar(k.thick * 0.45), face = s.clone().cross(u.look).normalize(); S.tri(S.put(_p.copy(foot).add(w), face, S.u('stalk', 0, 0.2), 0, u.shade * 0.7), S.put(_p.copy(foot).sub(w), face, S.u('stalk', 0, 0.8), 0, u.shade * 0.7), S.put(u.at, face, S.u('stalk', 0, 0.5), 1, u.shade * 0.85)); } // (behind its flower a stalk is seen here and there only: two blades across one another)
    if (!u.part) continue;
    if (u.part === 'flower' || u.part === 'faded') { if (u.rim) bloom(S, u, { ...k, flower: k.rim.flower, count: 1, detail: 0 }, rung, k.rim.colour == null ? colour : (k.rim.colour + 0.5) / map.parts.petal[1]); else bloom(S, u, k, rung, colour); continue; }
    const b = u.part === 'bud' ? k.bud : k.fruit, nod = b.nod ?? 0, dir = u.look.clone().addScaledVector(new Vector3(0, -1, 0), nod * 1.6).normalize(), z = u.size * (rung === 2 ? 1.45 : 1), ripe = b.columns ? clamp(k.ripe ?? 1) * 0.999 : map.parts[b.part ?? u.part][1] === map.parts.petal[1] && u.part === 'bud' ? colour : u.rnd; // (a bud for each colour, where the picture has them)
    body(S, u.at, dir, b.long * z, b.wide * 0.5 * z, rung === 0 ? b.rows ?? (u.part === 'bud' ? DROP : FULL) : DROP, rung === 0 ? b.sides ?? (u.part === 'bud' ? (n > 60 ? 4 : 5) : 6) : 3, u.spin, b.part ?? u.part, ripe, u.shade);
    if (b.star && rung < 2) for (let j = 0; j < b.star.n; j++) { const g = (j / b.star.n) * TAU + u.spin, [x, y] = across(dir, 0), r = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); petal(S, u.at, dir, r, b.star, z, 1, [[0, 0.7], [0.4, 1], [1, 0]], b.star.part ?? 'bud', (u.rnd + j * 0.37) % 1, u.shade, u.face, false); }
    if (b.crown && !rung) for (let j = 0; j < b.crown.n; j++) { const g = (j / b.crown.n) * TAU + u.spin, [x, y] = across(dir, 0), r = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); petal(S, u.at.clone().addScaledVector(dir, b.long * z * 0.95), dir, r, { long: b.crown.long, wide: b.crown.wide, open: [35, 70] }, z, 1, [[0, 1], [1, 0]], 'faded', 0.5, u.shade * 0.8, u.face, false); }
  }
  return S.done();
}

// ---- where they stand --------------------------------------------------------------------------------------------

const MEASURES = new Set(['long', 'wide', 'at', 'off', 'up', 'hair', 'head', 'tip', 'pad']);
/** A flower, a bud or a fruit z times as large: every length in it, whatever part it belongs to; angles, shares and numbers stay. */
const times = (o, z) => (Array.isArray(o) ? o.map((v) => (v && typeof v === 'object' && !Array.isArray(v) ? times(v, z) : v)) : o && Object.fromEntries(Object.entries(o).map(([key, v]) => [key, typeof v === 'number' ? (MEASURES.has(key) ? v * z : v) : v && typeof v === 'object' ? times(v, z) : v])));

const grown = new Map(); // heads that have been grown, by everything they grow from
function headOf(k, seed, map) {
  const key = JSON.stringify([k, seed, map]);
  if (!grown.has(key)) { if (grown.size > 160) grown.delete(grown.keys().next().value); grown.set(key, growHead(k, seed, map)); }
  return grown.get(key);
}

/** A head that stands behind the leaves: on the near rung every flower of it is there, each as simple as on the middle one. */
const behind = (piece) => (piece.behind ??= { ...piece, plain: true, lods: [piece.simple(), ...piece.lods.slice(1)] });

/**
 * Which twigs of a shrub flower, and with which of its heads (species.foliage):
 *   bloomShare  how many twigs     bloomStage  the season: 0 bud, 0.45 full flower, 1 over     bloomCount  x: flowers on a head
 *   headSize    x                  stalkLength the bare stalk below a head (m; else the species' own)
 *   fruitSet    the share that sets fruit                       bloomVary   how unlike the heads are
 *   bloomOff    true: none at all just now, whatever bloomShare says (a dial for the season)
 *   bloomNear   up to what height (m) the heads of a tree are drawn in full (else spec.above); above it they are simpler, and from 3.6 times that height simpler again
 *   headForm    another kind of head the species has (spec.forms, by its name)
 *   rim         how many showy florets stand round a flat head
 *   colour      which petals (a column of the picture), colourMix: how many heads have the next colour instead     petals  x: petals of a double flower
 * spec: { map, columns, gutter, parts, head: {...}, kinds, upright, perTwig, along: [from, to] on the twig's length (else at its end), fan: how far several lean apart, close,
 *         at: 'forks' where a stem parts instead of at its end, nod: how far down they look there; 'shoots' at the tips of the shoots its leaf cards show (trees),
        share: that many of them at the most,
 *         within: heads that stand deeper in a shrub than this (0.35 in its middle .. 1.25 on its outside) are behind its leaves, and on the near rung their flowers are as simple as from a few steps away, but none is left out (the farther rungs stay as they are),
 *         above: heads higher than this (m) are out of a walker's reach, and drawn as from a few steps away on the near rung too (bloomNear),
 *         high: and above this simpler again (left out: 3.6 x as high) }
 * @returns {Map} for blooms.js buildBlooms
 */
export function planHeads(terminals, stems, cfg, rng, spec) {
  if (spec.at === 'nodes') return planUmbels(terminals, stems, cfg, rng, spec); // (a herb's, at the same nodes as its leaves)
  if (spec.at === 'bed') return planMushrooms(terminals, stems, cfg, rng, spec); // (what stands on them is no flower: mushrooms.js)
  if (spec.at === 'axils') return (spec.head?.form === 'twins' ? planTwins : planAxilFruit)(terminals, cfg, rng, spec); // (in the axils of a winding vine's leaves)
  const plan = new Map(), vary = cfg.bloomVary ?? 0.3, share = cfg.bloomOff ? 0 : (cfg.bloomShare ?? 0.6) * (spec.share ?? 1), near = cfg.bloomNear ?? spec.above ?? Infinity, kinds = spec.kinds ?? 14, own = rng.next(), map = spec.pieces ? { colours: spec.colours, cups: spec.cups, pieces: spec.pieces } : { columns: spec.columns ?? 8, gutter: spec.gutter ?? 3 / 128, parts: spec.parts }, base = { ...HEAD, ...spec.head, ...spec.forms?.[cfg.headForm] }, colours = spec.colours?.length ?? map.parts.petal[1], size = cfg.headSize ?? 1;
  const Y = new Vector3(0, 1, 0), dir = new Vector3(), foot = new Vector3(), middle = new Vector3(), q = new Quaternion(), one = new Vector3(1, 1, 1), set = [], made = [];
  const kind = (n) => (made[n] ??= (() => {
    const r = new Rng(`head:${own}:${n}`), v = (a) => 1 + r.vary(0, vary * a), rich = v(0.9), z = size * v(0.45), late = r.vary(0, 0.3 * vary), next = r.next(), seed = r.next(), f = base.flower, round = Math.max(0.35, (cfg.bloomCount ?? 1) * rich), wider = base.count > 3 ? Math.sqrt(round) : 1;
    const layers = f.layers.flatMap((l) => (l.rows ? doubled(l, cfg.petals ?? 1) : [l])), few = f.stamens?.head ? { stamens: { ...f.stamens, n: Math.round(f.stamens.n * lerp(1, 0.4, clamp(cfg.petals ?? 0))) } } : null; // (few are seen in a double flower)
    return headOf({ ...base, ...(spec.pieces && { vary }), loft: !!spec.above, count: base.count * round, stalk: (cfg.stalkLength ?? base.stalk) * v(0.5) * Math.sqrt(z), radius: base.radius * z * wider * v(0.15), height: base.height * z * (base.form === 'dome' ? 1 : wider) * v(0.3), flat: base.flat * v(0.2), thick: base.thick * Math.sqrt(z), stage: clamp((cfg.bloomStage ?? 0.45) + late), fruitSet: cfg.fruitSet ?? base.fruitSet, ripe: smooth(OVER, 1, clamp((cfg.bloomStage ?? 0.45) + late)),
      flower: times({ ...f, layers, ...few }, z), bud: times(base.bud, z), fruit: times(base.fruit, z), wither: times(base.wither, z), colour: ((cfg.colour ?? 0) + (next < (cfg.colourMix ?? 0) ? 1 : 0)) % colours,
      rim: base.rim && (cfg.rim ?? base.rim.count) > 0 ? { ...base.rim, count: Math.max(0, Math.round((cfg.rim ?? base.rim.count) * v(0.8))), flower: times(base.rim.flower, z) } : null }, seed, map);
  })());
  const tips = terminals.map((s) => s.points[s.points.length - 1]), heart = tips.reduce((a, p) => a.addScaledVector(p, 1 / Math.max(1, tips.length)), new Vector3()); heart.y *= 0.75; const wideOut = tips.reduce((m, p) => Math.max(m, p.distanceTo(heart)), 1e-6);
  // (a tree flowers on its outside: how far out a twig ends, against the farthest that ends in the same direction)
  const mid = tips.reduce((a, p) => a.addScaledVector(p, 1 / Math.max(1, tips.length)), new Vector3()), bin = (p) => Math.floor((Math.atan2(p.z - mid.z, p.x - mid.x) / TAU + 0.5) * 11.999) * 6 + Math.floor(((p.y - mid.y) / Math.max(1e-6, p.distanceTo(mid)) * 0.5 + 0.5) * 5.999), rim = new Float32Array(72);
  if (spec.above) for (const p of tips) { const b = bin(p); rim[b] = Math.max(rim[b], p.distanceTo(mid)); }
  const bearers = spec.at === 'forks' ? stems.filter((s) => s.children.length > 1) : terminals;
  for (const stem of bearers) {
    const end = stem.points[stem.points.length - 1], outer = spec.above ? lerp(0.04, 1.3, smooth(spec.at === 'shoots' ? 0.78 : 0.62, spec.at === 'shoots' ? 0.96 : 0.92, end.distanceTo(mid) / Math.max(1e-6, rim[bin(end)]))) : lerp(0.35, 1.25, smooth(0.35, 0.8, end.distanceTo(heart) / wideOut));   // (deep in the crown few twigs flower)
    const P = stem.points, many = Math.floor((spec.perTwig ?? 1) + rng.next() * 0.999), wind = stem.winds?.[stem.winds.length - 1] ?? 0.5, first = rng.range(0, TAU);
    for (let i = 0; i < Math.max(many, 3); i++) {              // (three draws at least, so that a dial for one leaves the others as they are)
      const wanted = rng.next(), which = rng.next(), spin = rng.range(0, TAU), rnd = rng.next(), e = rng.next(), az = rng.range(0, TAU), tilt = rng.next(); if (i >= many || !(share > 0)) continue;
      const t = spec.along ? lerp(spec.along[0], spec.along[1], e) : i && !spec.fan ? lerp(0.55, 0.95, e) : 1, seg = Math.min(P.length - 2, Math.floor(t * (P.length - 1))), g = t * (P.length - 1) - seg; dir.subVectors(P[seg + 1], P[seg]).normalize();
      if (wanted > share * outer * (0.72 + 0.5 * Math.max(0, dir.y)) + (share >= 1 ? 1 : 0)) continue;
      foot.copy(P[seg]).lerp(P[seg + 1], g); const r = stem.radii[Math.min(stem.radii.length - 1, seg + 1)];
      if (spec.fan && many > 1) { const [x] = across(dir, first + (i * TAU) / many); dir.addScaledVector(x, spec.fan * lerp(0.7, 1.2, tilt)).normalize(); } // (two from the twin buds at a twig's end)
      else if (spec.along || i) { const [x, z] = across(dir, az), lean = lerp(0.35, 1, tilt) * (spec.aside ?? 1); dir.addScaledVector(x, lean).addScaledVector(z, 0.2 * lean).normalize(); }
      if (spec.at === 'forks') { const [x] = across(dir, az); dir.copy(x).multiplyScalar(0.9).addScaledVector(Y, -(spec.nod ?? 0.3)).normalize(); } else dir.lerp(Y, spec.upright ?? 0.35).normalize(); const piece = kind(Math.floor(which * kinds)), wide = piece.radius;
      middle.copy(foot).addScaledVector(dir, base.form === 'dome' ? piece.hub.y : piece.height * 0.6);
      if (set.some((o) => o.at.distanceTo(middle) < (o.wide + wide) * (spec.close ?? 0.8))) continue;                     // no head reaches into another
      set.push({ at: middle.clone(), wide }); foot.addScaledVector(dir, -Math.min(r, 0.004));
      q.setFromUnitVectors(Y, dir).multiply(new Quaternion().setFromAxisAngle(Y, spin)); plan.set({ stem, i }, { name: 'head', piece: outer < (spec.within ?? 0) ? behind(piece) : piece, matrix: new Matrix4().compose(foot, q, one), wind, centre: foot.clone(), clear: 0, rnd, coarser: foot.y <= near ? 0 : foot.y > (spec.high ?? near * 3.6) ? 2 : 1 });
    }
  }
  return plan;
}

/** The shoots that a tree's leaf cards show, as stems from their foot to their tip (planHeads takes them for its bearers). */
export function shootTips(foliage, terminals) {
  const M = foliage.instanceMatrix.array, of = foliage.geometry.userData.stemOf, out = [];
  for (let i = 0; i < foliage.count; i++) { const e = i * 16, a = new Vector3(M[e + 12], M[e + 13], M[e + 14]); out.push({ points: [a, a.clone().add(new Vector3(M[e + 4], M[e + 5], M[e + 6]))], radii: [0.004, 0.003], winds: [terminals[of?.[i]]?.winds?.at(-1) ?? 0.9], children: [] }); }
  return out;
}

/** A rose's petals: { rows: [single, full] } rings of n, more and more of them with the dial (0 a wild rose's five, 1 as bred, 2 a cabbage), each ring smaller and steeper than the one round it. */
function doubled(l, much) {
  const many = Math.max(1, Math.round(much <= 1 ? lerp(1, l.rows, much) : l.rows * much)), out = [];
  for (let i = 0; i < many; i++) { const s = many > 1 ? i / (many - 1) : 0, full = many > 1 ? 1 : 0; out.push({ ...l, rows: undefined, ...(full && l.heart && { within: s }), ...(l.nets && { across: i ? l.across : l.rim ?? l.across, less: s * full > 0.4 ? (s > 0.7 ? 2 : 1) : 0, curl: lerp(l.curl ?? 0, -0.5 * (l.curl ?? 0), s * full), wrap: l.wrap && [l.wrap[0], lerp(l.wrap[1], 0.95, s * full)] }), n: Math.max(3, Math.round(l.n * lerp(1, 0.75, s))), long: l.long * lerp(1, 0.62, s), wide: l.wide * lerp(1, 0.72, s), open: [lerp(l.open[0], lerp(l.open[0], 14, s), full), lerp(l.open[1], lerp(l.open[1], 2, s ** 0.8), full)], cup: lerp(l.cup ?? 0.15, 0.55, s * full), turn: i * 0.382, outline: i > 1 && l.inner ? l.inner : l.outline, off: (l.off ?? 0) + 0.0012 * (1 - s) }); }
  return out;
}
