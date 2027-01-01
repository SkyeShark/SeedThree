// Brackets: mushrooms that stand out from wood like shelves (turkey tail, chicken of the woods, oysters).
//
// A bracket begins as a knob on the bark and grows at its margin, ring by ring, which is why a turkey tail is striped: its picture, a fan seen from straight above, is laid on by how far out
// a point lies between the wood and the margin. Whatever way the wood turns, the shelf lies level, more or less, its pores or gills looking down. No two have the same outline: lobes, a wavy
// margin, a side that got more room than the other. Beneath it has pores, which are a picture, or gills that spread from its foot, every one of them there (near by; farther off a picture as well).
//
// Worked out in millimetres from the place on the bark where it stands (mushroom-bed.js); its middle lies a little inside the wood, so that it sits on it with a broad foot. How those of a bunch make room for
// one another: shelf-room.js.

import { Vector3 } from 'three/webgpu';
import { Shape } from './flower-stalk.js';
import { Rng } from './rng.js';
import { curved, lerp, clamp, smooth, sheet } from './mushrooms.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, UP = new Vector3(0, 1, 0), back = (x) => 1 - Math.abs((((x % 2) + 2) % 2) - 1); // (there and back again: 0 .. 1 .. 0)

export const SHELF = {
  // As it grows: [age, how far it stands out from the wood (mm), how wide it is on either side, against that, how thick at the wood and at the margin (mm), how far its margin hangs (share of its reach)]
  growth: [[0, 6, 0.8, 6, 5, 0], [0.35, 24, 0.95, 9, 4, 0.02], [0.7, 48, 1.1, 11, 2.5, 0.06], [1, 62, 1.15, 12, 1.6, 0.14]],
  inset: 0.3, sunk: 0,    // how far inside the wood its middle lies (share of its reach), and at the least (mm: where the bark is gone the wood lies deeper)
  round: 104, close: 0.9, draw: 3, // how far round it goes on either side (degrees; 90: half a disc), how far out it still reaches there (share, or [[age, share], ...]: a shell draws in to its foot), and how late it begins to (1: evenly from the front on)
  stalk: null,            // { thick, low }: a shell's short stalk back into the wood: how thick (share of its reach), how far down it runs
  dome: 0.1, hump: 0, roll: 2, // how far its back is arched, how far out it is highest (0: at the wood; 0.45: a shell that sinks in where it grew from), and how late it falls to the margin (2: evenly; 4: a margin rolled down)
  lobes: 0.08, wavy: 0.05, // how far its outline goes in and out; how far its margin goes up and down (shares of its reach)
  rise: 8, tilt: 10,      // how far it looks up or down on the average, or that by its age ([[age, degrees], ...]), and how much one differs from another (degrees)
  fan: 0,                 // how far those of one tuft spread from its middle, the upper ones up, the lower down, those at the sides outward (degrees, at its edge)
  scallop: 0, lip: 0,     // how deep its margin is notched into many small lobes (share of its reach); how much thicker and thinner its rounded margin is from place to place (share)
  pleats: null,           // { n, deep }: folds that run out from its foot: how many, how deep (share of its reach)
  gills: null,            // { n, high, edge, floor, least }: how many on a bracket of 10 cm, how high (mm at that size), how light their edges are and the clefts between them; one that stands out less than `least` (mm) wears their picture; without: pores
  pores: 0,               // how large the picture of its pores is in life (mm): it is laid beside itself, there and back, as often as the underside needs it (0: one picture, a fan, for the whole of it)
  below: [0.35, 0.6],     // how light its underside is at the wood and at the margin
  ages: null,             // { from, skin }: from that age on it wears that one of its backs
};

/** One bracket, worked out: a point of it by how far out (0 in the wood .. 1 the margin), how far round (-1 .. 1), how deep below its back (0 .. 1). `fine`: folds and lobes narrower than so many round it are left out,
 * which a coarse mesh would turn into teeth; `cycles`: how many the narrowest has that shows. */
export function planShelf(k, body, fine = Infinity, way = null) {
  const b = { ...SHELF, ...body, gills: body.gills?.n ? body.gills : null }, r = new Rng(`mushroom:${k.seed}`), // (a cap's `gills` is a number: a bracket that names none of its own has pores)
    own = Array.from({ length: 24 }, () => r.next()), z = k.size, [reach, wide, root, rim, hang] = curved(b.growth, clamp(k.age));
  const long = reach * z * lerp(0.85, 1.15, own[0]), broad = wide * lerp(0.86, 1.16, own[1]), n = k.n ?? new Vector3(1, 0, 0), flat = new Vector3(n.x, 0, n.z), az = own[2] * TAU;
  // out of the wood, and level; on the top of a log whither it likes, turned up more
  const ahead = flat.length() > 0.3 ? flat.normalize() : new Vector3(Math.cos(az), 0, Math.sin(az)), part = b.fan ? k.part : null, twist = (lerp(-14, 14, own[3]) - (part ? b.fan * clamp(part.dot(new Vector3().crossVectors(ahead, UP)), -1, 1) : 0)) * RAD; ahead.applyAxisAngle(UP, twist);
  const beside = new Vector3().crossVectors(UP, ahead).normalize(), pitch = ((Array.isArray(b.rise) ? curved(b.rise, clamp(k.age))[0] : b.rise) + lerp(-b.tilt, b.tilt, own[4]) + (part ? b.fan * clamp(part.y, -1, 1) : 0) + 55 * smooth(0.55, 1, n.y) - 30 * smooth(0.35, 1, -n.y)), roll = lerp(-9, 9, own[5]);
  // (and turned so much more, front up and side up, where its neighbours want it to be)
  const axes = ([front = 0, edge = 0] = []) => { const out = ahead.clone().applyAxisAngle(beside, -(pitch + front) * RAD), up = new Vector3().crossVectors(out, beside).normalize(); return { out, side: beside.clone().applyAxisAngle(out, (roll + edge) * RAD), up: up.applyAxisAngle(out, (roll + edge) * RAD) }; }, { out, side, up } = axes(k.turn);
  const inset = Math.max(b.inset * long, b.sunk * Math.min(1, z)), close = Array.isArray(b.close) ? curved(b.close, clamp(k.age))[0] : b.close, L = long + inset, swing = (e, w) => w.reduce((s, [m, f, p]) => (f > fine ? s : s + m * Math.sin(f * e * Math.PI + p * TAU)), 0), lobes = [[0.6, 1.1, own[6]], [0.55, 2.3, own[7]], [0.4, 4.1, own[8]]], waves = [[0.6, 1.7, own[9]], [0.55, 3.2, own[10]], [0.3, 5.3, own[11]]], old = smooth(0.3, 0.9, k.age);
  const notches = [[0.6, 5.3, own[16]], [0.5, 8.7, own[17]]], folds = b.pleats ? [[0.7, b.pleats.n * 0.5, own[18]], [0.45, b.pleats.n * 0.83, own[19]]] : [], fold = b.pleats ? (e) => b.pleats.deep * swing(e, folds) : null;
  const lips = [[0.6, 4.3, own[21]], [0.5, 7.1, own[22]]], lip = (e) => (b.lip ? 1 + b.lip * swing(e, lips) * lerp(0.5, 1, old) : 1);
  const cycles = [[b.lobes, lobes], [b.scallop, notches], [b.wavy, waves], [b.pleats?.deep ?? 0, folds]].flatMap(([deep, w]) => w.filter(([m]) => m * deep * long > 1.2).map(([, f]) => f)).reduce((a, f) => Math.max(a, f), 0);
  // what changes round it, worked out once for each of its corners: how far its margin is from its middle there, its waves, its folds, its lip
  const known = new Map(), round = (e) => { let w = known.get(e); if (!w) { const g = e * b.round * RAD; known.set(e, w = { cos: Math.cos(g), sin: Math.sin(g), edge: L * (1 + (b.lobes * swing(e, lobes) + b.scallop * swing(e, notches)) * old) * lerp(1, close, Math.abs(e) ** b.draw), wave: b.wavy * swing(e, waves) * old, fold: fold ? fold(e) : 0, rim: rim * lip(e) }); } return w; };
  // and `o` of the way out: how high its back lies above the plane it grows in, and how thick it is there
  const back = (o, e) => { const t = Math.max(o, 0), w = round(e), arch = t > b.hump ? 1 - ((t - b.hump) / (1 - b.hump)) ** b.roll : 1 - 0.45 * ((b.hump - t) / b.hump) ** 2; return long * (b.dome * arch - hang * t * t + w.wave * t ** 3 + (fold ? w.fold * smooth(0.15, 0.9, t) * lerp(0.4, 1, old) : 0)); }, flesh = (o, e) => lerp(root, round(e).rim, smooth(0, 1, Math.max(o, 0)) ** 0.8) * z;
  // (`drop`: so many millimetres farther down; `way`: how far its neighbours have moved its back and its underside there)
  const point = (o, e, deep = 0, puff = 0, drop = 0) => {
    const { cos, sin, edge } = round(e), thick = flesh(o, e), [over, under] = way ? way(o, e) : [0, 0], lip = puff && way ? thick + over - under : thick;
    return new Vector3().addScaledVector(out, cos * edge * o - inset + puff * cos * lip).addScaledVector(side, sin * edge * o * broad + puff * sin * lip).addScaledVector(up, back(o, e) - deep * thick - drop + lerp(over, under, deep));
  };
  return { k, b, own, point, round, back, flesh, axes, out, up, side, inset, broad: root * z, long, wide: broad, rim: rim * z, cycles };
}

const GILLED = [0.99, 0.92, 0.72, 0.42, 0.12]; // (how far out a gill has its corners)
/** Gills from the foot to the margin: one folded sheet, an edge and a cleft in turn; between two that reach the foot stands a short one. Each wears one line of the picture, along which the real ones run as well. */
function drawBladesUnder(S, m, q, fan) {
  const { b, k } = m, size = m.long / 100, n = 2 * Math.max(9, Math.round(b.gills.n * clamp(size, 0.35, 1.7) ** 0.6 * 0.5)), high = b.gills.high * clamp(size, 0.1, 1.5) * lerp(0.6, 1, smooth(0.1, 0.5, k.age)), O = GILLED;
  const hangs = (o, i) => high * smooth(1, 0.86, o) * lerp(0.35, 1, smooth(0.08, 0.35, o)) * (i % 2 ? smooth(0.36, 0.6, o) : 1), way = (i, o) => (2 * i) / n - 1 + 0.35 / n * Math.sin(i * 2.3 + o * 7);
  for (let i = 0; i < n; i++) for (const [from, to, light, less] of [[i, i + 0.5, 1, 0], [i + 0.5, i + 1, 0.9, 1]]) { // (one side of a gill, the other of the next)
    const line = fan(1, way(i + less, 0.6)), at = (o, x) => (x === from ? (less ? m.point(o, way(i + 0.5, o), 1) : m.point(o, way(i, o), 1, 0, hangs(o, i))) : less ? m.point(o, way(i + 1, o), 1, 0, hangs(o, i + 1)) : m.point(o, way(i + 0.5, o), 1));
    sheet(S, O.map((o) => [at(o, from), at(o, to)]), q, (r) => { const u = fan(O[r], way(i + less, 0.6)); return line && u; }, (r, j) => ((j === 0) === !less ? b.gills.edge : b.gills.floor) * light * lerp(0.75, 1, O[r]), 1, false);
  }
}

/** The short stalk of a shell: out of the flesh over its gills, bent back and down into the wood; nowhere out of the back, however thin the flesh is there (T: the rows of the back as it is drawn). */
function drawFoot(S, m, q, fan, rung, T) {
  const { b, long, out, up, side } = m, r = b.stalk.thick * long * lerp(0.85, 1.15, m.own[23]), from = m.point(0.34, 0, 0.6), low = b.stalk.low * long, n = rung ? 6 : 10, high = (o, e, deep) => m.point(o, e, deep).dot(up);
  const roof = (far, e) => { const o = clamp(far); let i = 0; while (i < T.length - 2 && T[i + 1] < o) i++; return lerp(high(T[i], e, 0), high(T[i + 1], e, 0), clamp((o - T[i]) / (T[i + 1] - T[i]))) - 0.25 * (high(o, e, 0) - high(o, e, 1)); };
  const inside = (p) => { const x = p.dot(out) + m.inset, y = p.dot(side) / m.wide, e = Math.atan2(y, x) / (b.round * RAD); return p.addScaledVector(up, Math.min(0, (Math.abs(e) > 1 ? Math.min(...[-1, 1].map((w) => roof(x / (m.round(w).cos * m.round(w).edge), w))) : roof(Math.hypot(x, y) / m.round(e).edge, e)) - p.dot(up))); }; // (behind its foot its two sides meet in a flat strip)
  const rows = [[0, 0, 1.3, 0.8], [-0.16, -0.35, 1.12, 0.95], [-0.34, -0.8, 0.95, 0.95], [-0.62, -1.25, 0.85, 0.9]].filter((_, i) => !rung || i !== 1).map(([along, down, wide, tall]) => Array.from({ length: n + 1 }, (_, j) => {
    const g = ((j % n) / n) * TAU; return inside(from.clone().addScaledVector(out, along * long).addScaledVector(up, down * low + Math.sin(g) * r * tall).addScaledVector(side, Math.cos(g) * r * wide));
  }));
  sheet(S, rows, q, (i, j) => fan(0.1 + 0.22 * (1 - i / (rows.length - 1)), (2 * j) / n - 1), (i, j) => lerp(0.5, 0.95, 0.5 - 0.5 * Math.sin((j / n) * TAU)), 1);
}

/** What a rung draws of one: { m: its plan, n: so many corners round it, T: the rows of its back, lips: over the rounded margin ([how deep, how far out, where in the picture, how light]), U: the rows of its underside, turns: how often its pores are laid beside themselves, shell: closed round behind its foot, bladed: with gills in the round } */
export function cornersOf(k, body, rung) {
  const whole = planShelf(k, body), { b } = whole, large = clamp(Math.sqrt(whole.long / 40), 0.45, 1.5); // (as many corners round it as its narrowest fold needs to be round)
  let n = Math.min([48, 28, 9][rung], Math.max(rung === 2 ? 5 : 7, Math.round([20, 11, 6][rung] * large), Math.ceil(whole.cycles * [b.gills ? 3.4 : 5, 3, 0][rung]))), turns = b.pores && rung < 2 ? 2 ** clamp(Math.round(Math.log2((b.round * RAD * 1.6 * whole.long * whole.wide) / b.pores)), 1, 3) : 1; n = Math.ceil(n / turns) * turns;
  const m = planShelf(k, body, n / 3, k.ways?.[rung]), shell = b.round > 120, bladed = !!b.gills && !rung && m.long >= (b.gills.least ?? 0);
  // (a thick margin is a soft, round lip, and wears what the back has close to it, not one line of the picture drawn out over its height)
  const lips = rung === 2 && m.rim <= 4 ? [] : rung ? [[0.9, 0.12, 1, 0.75]] : m.rim > 4 ? [[0.13, 0.2, 0.985, 1], [0.48, 0.35, 0.96, 0.95], [0.87, 0.19, 0.935, 0.82]] : [[0.4, 0.3, 1, 0.75], [0.9, 0.16, 1, 0.75]];
  return { m, n, turns, shell, bladed, lips, T: [[0.12, 0.36, 0.58, 0.77, 0.91, 1], [0.12, 0.55, 0.88, 1], [0.12, 1]][rung].map((o, i) => (shell && !i ? 0 : o)), U: bladed ? GILLED : b.pores && rung < 2 ? [[1, 0.82, 0.5, 0.1], [1, 0.5, 0.1]][rung] : [[1, 0.8, 0.45, 0.12], [1, 0.6, 0.12], [1, 0.12]][rung] };
}

/** One bracket at one of its rungs. */
export function drawShelf(k, body, map, rung) {
  const S = new Shape(map), { m, n, turns, shell, bladed, lips, T, U } = cornersOf(k, body, rung), { b } = m, Q = map.pieces, of = (part, kind) => { const set = Q[part]?.[kind] ?? Q[part]?.all ?? Object.values(Q[part] ?? {})[0]; return set?.[Math.min(set.length - 1, Math.floor(m.own[12] * set.length))]; };
  // (a shell reaches round behind its foot: there its two sides meet, and nobody looks in)
  const E = Array.from({ length: n + 1 + (shell ? 1 : 0) }, (_, j) => (j > n ? -1 : (2 * j) / n - 1)), fan = (o, e) => [0.5 + 0.494 * o * Math.sin((e * Math.PI) / 2), 0.01 + 0.98 * o * Math.cos((e * Math.PI) / 2)];
  // its back, over the rounded margin to its underside
  const rows = T.map((o) => E.map((e) => m.point(o, e))), at = T.map((o) => o);
  for (const [deep, puff, from] of lips) { rows.push(E.map((e) => m.point(1, e, deep, puff))); at.push(from); }
  sheet(S, rows, of('back', b.ages && k.age + 0.12 * (m.own[20] - 0.5) > b.ages.from ? b.ages.skin : map.colours?.[k.colour] ?? 'all'), (i, j) => fan(at[i], E[j]), (i) => (i >= T.length ? lips[i - T.length][3] : 1), 1, shell);
  if (b.stalk && rung < 2) drawFoot(S, m, of('under'), fan, rung, T);
  // (beneath, everything begins at the last corners of the margin: nobody looks in between)
  const edge = rows.at(-1), beneath = (list) => list.map((o, i) => (i ? E.map((e) => m.point(o, e, 1)) : edge));
  if (bladed) { sheet(S, beneath([1, 0.95]), of('under'), (i, j) => fan([1, 0.95][i], E[j]), b.gills.floor, 1, shell); drawBladesUnder(S, m, of('under'), fan); return { S, m }; }
  if (b.pores && rung < 2) { // (their picture is laid beside itself, there and back: it turns at corners of the mesh)
    sheet(S, beneath(U), of('under'), (i, j) => [back((E[j] + 1) * 0.5 * turns), back(U[i] * 2)], (i) => lerp(...b.below, U[i]), 1, shell);
  } else sheet(S, beneath(U), of('under'), (i, j) => fan(U[i], E[j]), (i) => lerp(...b.below, U[i]) * (b.gills ? 1.12 : 1), 1, shell);
  return { S, m };
}
