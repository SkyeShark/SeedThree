// Plates of bark that stand off a trunk: a shagbark hickory's, a foot long and more and a hand wide, held somewhere in their middle and curling away from the wood at both ends, over one another like
// shingles that have come loose.
//
// They are the very plates that lie in the bark's picture. scripts/texture/bark_from_photos.py cuts them out of photographs, lays them into the tile and writes down their outlines (`loose`); here each
// takes its form from such an outline and its skin from the same place in the tile. So they need no picture of their own, and farther off, where a plate is a pixel, its picture on the trunk is left.
//
//   planPlates      where they are on a tree, which, how large, how far each curls: once for all levels, from the seed, by the girth of the wood
//   standPlates     draws those of one stem as part of the wood's mesh (branch-mesh.js), each on the skin as this level draws it, so that none hangs in the air or sinks in
//   plateTriangles  how many triangles that takes, for the budget of a level
//
// Near the ground a plate has a broken edge as thick as itself, higher up a front and a back, farther off it is a bent strip, and on the last level only those are left that still show in the trunk's
// outline. Where a plate lies close to the wood its back is left out.
//
// In the mesh a plate's vertices are told from the wood's by `aJoin`: (how much of it is back or broken edge, how much of the light reaches it, -1); see bark-layers.js.
//
// Units are metres and radians. A plate's own ways: x across it, y up it.

import { ShapeUtils, Vector2, Vector3 } from 'three/webgpu';
import { Rng } from './rng.js';

const TAU = Math.PI * 2, DEG = Math.PI / 180, WORLD_X = new Vector3(1, 0, 0);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export const LOOSE_PLATES = {
  shapes: null,          // the outlines in the bark's tile, [[name, [x, y, x, y, ...]], ...] in millimetres from its upper left corner
  tile: 1.5,             // how wide that tile is (m)
  girth: [0.065, 0.12],  // wood of less radius than the first bears none, from the second on it is ripe
  old: [0.08, 0.15],     // a tree whose trunk has less radius than the first, a man's height up, is smooth from top to toe; from the second on it is an old one
  limbs: 0.45,           // how much a limb bears against the trunk
  grown: 0.25,           // on wood of this radius the plates have the size they were photographed at
  cover: 0.78,           // how much of ripe bark they cover
  calm: 0.4,             // how much fewer they are in the calm places every trunk has
  shag: 1,               // how shaggy: 0 none stand off, 1 as on most old trees, 2 the wildest
  thick: [0.003, 0.008], // from a finger's nail to half a finger
  slim: 0,               // narrower ones than this (m) are strips as thin as paper, a red cedar's: near by too they are drawn without an edge
};

// How finely a plate is drawn: how far its outline may stray from the traced one, at which heights it can bend (shares of its length), from which width on it bends across too, whether it has an edge.
const FINE = [
  { stray: 0.0046, rows: [0.11, 0.3, 0.55, 0.84], across: 0.075, edge: true },
  { stray: 0.011, rows: [0.2, 0.52] },
  { strip: [0, 0.34, 0.97] },
  { strip: [0, 0.4, 0.95] },
  { strip: [0, 0.1, 0.27, 0.48, 0.7, 0.9, 1] }, // (a slim one, near by)
], SLIM = 4;
// Which of these a level draws, by a plate's height above the ground, and how far one must stand off to be drawn at all.
const RUNGS = [
  { upTo: [2.8, 7, Infinity], least: 0 },
  { upTo: [-1, -1, Infinity], least: 0.022 },
  { upTo: [-1, -1, -1, Infinity], least: 0.07 },
];
const BY_HAND = { upTo: [-1, 3.2, Infinity], least: 0.006 }; // (a phone's nearest level)

// ---- the shapes ----------------------------------------------------------------------------

/** A closed outline with fewer corners, none of those left out farther from it than `far` (Douglas and Peucker). */
function simpler(points, far) {
  const run = (a, b) => { // (from corner a on, short of corner b)
    const p = points[a], q = points[b % points.length], dx = q[0] - p[0], dy = q[1] - p[1], long = Math.hypot(dx, dy) || 1e-9; let worst = far, at = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((points[i][0] - p[0]) * dy - (points[i][1] - p[1]) * dx) / long; if (d > worst) { worst = d; at = i; } }
    return at < 0 ? [p] : [...run(a, at), ...run(at, b)];
  };
  let top = 0, low = 0; points.forEach((p, i) => { if (p[1] > points[top][1]) top = i; if (p[1] < points[low][1]) low = i; });
  points = [...points.slice(top), ...points.slice(0, top)]; low = (low - top + points.length) % points.length; return [...run(0, low), ...run(low, points.length)];
}

/** A simple polygon cut along a line, x (axis 0) or y (axis 1) = `at`: its parts on both sides. */
function parted(polygon, axis, at) {
  const over = polygon.map((p) => p[axis] > at), n = polygon.length; if (over.every(Boolean) || !over.some(Boolean)) return [polygon];
  const ring = [], cuts = [];
  for (let i = 0; i < n; i++) {
    const p = polygon[i], q = polygon[(i + 1) % n]; ring.push({ p, over: over[i] }); if (over[i] === over[(i + 1) % n]) continue;
    const m = [0, 0]; m[axis] = at; m[1 - axis] = lerp(p[1 - axis], q[1 - axis], (at - p[axis]) / (q[axis] - p[axis])); const cut = { p: m, cut: true }; ring.push(cut); cuts.push(cut);
  }
  cuts.sort((a, b) => a.p[1 - axis] - b.p[1 - axis]); for (let k = 0; k < cuts.length; k += 2) { cuts[k].mate = cuts[k + 1]; cuts[k + 1].mate = cuts[k]; }
  const parts = [], place = new Map(ring.map((v, i) => [v, i]));
  for (const side of [true, false]) {
    const seen = new Set();
    for (let from = 0; from < ring.length; from++) {
      if (ring[from].cut || ring[from].over !== side || seen.has(from)) continue;
      const part = []; let i = from;
      do { const v = ring[i]; part.push(v.p); if (v.cut) { part.push(v.mate.p); i = place.get(v.mate); } else seen.add(i); i = (i + 1) % ring.length; } while (i !== from); // (where the line lets it out of this side it goes on from where it comes back in)
      parts.push(part);
    }
  }
  return parts;
}

/** How far a polygon reaches to either side at a height. */
function reachAt(polygon, y) {
  let a = Infinity, b = -Infinity;
  for (let i = 0; i < polygon.length; i++) { const p = polygon[i], q = polygon[(i + 1) % polygon.length]; if ((p[1] > y) === (q[1] > y)) continue; const x = lerp(p[0], q[0], (y - p[1]) / (q[1] - p[1])); a = Math.min(a, x); b = Math.max(b, x); }
  return a < b ? [a, b] : [0, 0];
}

/** A shape drawn so finely: { at: [[x, y], ...], faces: [[a, b, c], ...] counterclockwise, edge: the points of its outline in order, or null }. */
function cutOut({ outline, low, long, wide, middle }, fine) {
  const at = [], ids = new Map(), faces = [], point = (p) => { const key = `${Math.round(p[0] * 1e6)} ${Math.round(p[1] * 1e6)}`; if (!ids.has(key)) ids.set(key, at.push(p) - 1); return ids.get(key); };
  if (fine.strip) {
    // (its lower end one point: a strip that hangs ends in a tip)
    const last = fine.strip.length - 1, rows = fine.strip.map((share, i) => { const [a, b] = reachAt(outline, low + clamp(share, 0.06, 0.94) * long), half = i ? ((b - a) / 2) * (i < last ? 1.12 : 0.8) : 0, mid = (a + b) / 2, y = low + share * long; return i ? [point([mid - half, y]), point([mid + half, y])] : [point([mid, y])]; });
    faces.push([rows[0][0], rows[1][1], rows[1][0]]); for (let i = 2; i < rows.length; i++) { const [a, b] = rows[i - 1], [c, d] = rows[i]; faces.push([a, b, c], [b, d, c]); }
    return { at, faces, edge: null };
  }
  let parts = [simpler(outline, fine.stray)]; for (const share of fine.rows) parts = parts.flatMap((p) => parted(p, 1, low + share * long + 1e-7));
  if (fine.across && wide > fine.across) parts = parts.flatMap((p) => parted(p, 0, middle + 1e-7));
  for (const part of parts) for (const face of ShapeUtils.triangulateShape(part.map(([x, y]) => new Vector2(x, y)), [])) {
    const [p, q, r] = face.map((i) => part[i]), area = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]); if (Math.abs(area) < 2e-8) continue;
    const [a, b, c] = face.map((i) => point(part[i])); faces.push(area > 0 ? [a, b, c] : [a, c, b]);
  }
  if (!fine.edge) return { at, faces, edge: null };
  // once round it, with every point a cut has put there: the sides of faces that no other face shares
  const sides = new Set(faces.flatMap((f) => f.map((a, k) => `${a} ${f[(k + 1) % 3]}`))), next = new Map(); for (const f of faces) f.forEach((a, k) => { const b = f[(k + 1) % 3]; if (!sides.has(`${b} ${a}`)) next.set(a, b); });
  const edge = [next.keys().next().value]; while (edge.length < next.size) { const v = next.get(edge.at(-1)); if (v === undefined || v === edge[0]) break; edge.push(v); }
  return { at, faces, edge };
}

const read = new WeakMap();
/** The outlines as shapes, each about its own middle: { name, outline, low, long, wide, middle, area, at: its middle in the tile, fine: what cutOut made of it, once for each fineness }. */
export function plateShapes(outlines) {
  if (!read.has(outlines)) read.set(outlines, outlines.map(([name, flat]) => {
    const raw = []; for (let i = 0; i < flat.length; i += 2) raw.push([flat[i] / 1000, -flat[i + 1] / 1000]); // (y up)
    const [[x0, x1], [y0, y1]] = [0, 1].map((k) => raw.reduce(([a, b], p) => [Math.min(a, p[k]), Math.max(b, p[k])], [Infinity, -Infinity])), at = [(x0 + x1) / 2, (y0 + y1) / 2], outline = raw.map((p) => [p[0] - at[0], p[1] - at[1]]);
    const area = Math.abs(ShapeUtils.area(outline.map(([x, y]) => new Vector2(x, y)))), long = y1 - y0, [a, b] = reachAt(outline, 1e-7);
    return { name, outline, low: -long / 2, long, wide: area / long, middle: (a + b) / 2, area, at, fine: [] };
  }));
  return read.get(outlines);
}

// ---- how one curls -------------------------------------------------------------------------

const HOLD = 0.06; // so much of its length on either side of where it is held lies on the wood

/** How far an end has gone along the wood and out from it, `y` metres from where it comes loose: it turns by `turn` in all over its `long` metres, ever faster, and keeps its length. */
function bent(turn, long, y) {
  let along = 0, out = 0; const n = 8, reach = y / Math.max(1e-6, long);
  for (let i = 0; i < n; i++) { const a = turn * (((i + 0.5) / n) * reach) ** 1.45; along += (Math.cos(a) * y) / n; out += (Math.sin(a) * y) / n; }
  return [along, out];
}

/** A plate as it stands, before it is laid on the wood, so finely (an index of FINE): its points { l: across, a: along, from its hold, o: off the wood, t: how thick, u, v }, its faces, those that have a back, its edge. */
export function plateForm(plate, k) {
  if (plate.forms[k]) return plate.forms[k];
  const { shape, scale, flip, lean, hold, low, high, lift, thick, cup, twist, drift, point } = plate, { at, faces, edge } = (shape.fine[k] ??= cutOut(shape, FINE[k])), long = shape.long * scale, c = Math.cos(lean), s = Math.sin(lean);
  const points = at.map(([x0, y0]) => {
    const y = (y0 - shape.low) * scale - hold * long, end = (y < 0 ? hold : 1 - hold) * long - HOLD * long, away = Math.max(0, Math.abs(y) - HOLD * long), free = away / end, [along, out] = bent(y < 0 ? low : high, end, away);
    const side = (x0 - shape.middle) / (shape.wide / 2), l = (shape.middle + (x0 - shape.middle) * (y < 0 ? 1 - point * free ** 1.6 : 1)) * scale * flip + drift * free * free * scale, a = Math.sign(y) * (Math.min(Math.abs(y), HOLD * long) + along);
    return { l: l * c - a * s, a: a * c + l * s, o: Math.max(lift, lift + out + (cup * Math.min(4, side * side) * (0.3 + free) + twist * side * free) * scale), t: thick * (y < 0 ? 1 - 0.45 * free : 1 + 0.35 * free), u: (shape.at[0] + x0) / plate.tile, v: 1 + (shape.at[1] + y0) / plate.tile };
  });
  const loose = points.map(({ o, t }) => o > t + 0.004), backs = faces.filter((f) => f.some((i) => loose[i]));
  return (plate.forms[k] = { points, faces, backs, edge, triangles: faces.length + backs.length + (edge ? edge.length * 2 : 0) });
}

// ---- where they are ------------------------------------------------------------------------

/** A stem's own run: how long it is; and at so many metres from its foot its middle, radius and way, and a frame { n, b } that goes along with it without turning. */
function runOf({ points, radii }) {
  const arc = [0], frames = []; for (let i = 1; i < points.length; i++) arc.push(arc[i - 1] + points[i].distanceTo(points[i - 1]));
  for (let i = 0; i < points.length - 1; i++) {
    const way = points[i + 1].clone().sub(points[i]).normalize(), n = (frames.at(-1)?.n ?? WORLD_X).clone(); n.addScaledVector(way, -n.dot(way)); if (n.lengthSq() < 1e-6) n.set(0, 0, 1).addScaledVector(way, -way.z); n.normalize();
    frames.push({ way, n, b: n.clone().cross(way) });
  }
  const at = (s) => { let i = 1; while (i < arc.length - 1 && arc[i] < s) i++; const t = clamp((s - arc[i - 1]) / Math.max(1e-9, arc[i] - arc[i - 1])); return { ...frames[i - 1], r: lerp(radii[i - 1], radii[i], t), p: points[i - 1].clone().lerp(points[i], t) }; };
  return { long: arc.at(-1), at };
}

/** Where the limbs leave a stem: { a: so far up it, turn: to which side, r }. No plate lies over such a place. */
function jointsOf(run, limbs) {
  return limbs.filter((s) => s.radii[0] > 0.012 && s.points.length > 1).map((s) => {
    let best = Infinity, from = 0; for (let k = 0; k <= 300; k++) { const a = (run.long * k) / 300, d = run.at(a).p.distanceToSquared(s.points[0]); if (d < best) { best = d; from = a; } }
    const { r, way, n, b } = run.at(from), out = s.points[1].clone().sub(s.points[0]).normalize(), up = out.dot(way), sin = Math.max(0.3, Math.sqrt(Math.max(0, 1 - up * up)));
    return { a: from + (r * up) / sin, turn: Math.atan2(out.dot(b), out.dot(n)), r: s.radii[0] };
  });
}
const apart = (a, b) => Math.abs(a - b - TAU * Math.round((a - b) / TAU));

/**
 * The plates of a tree, Map(a stem's id -> its plates).
 * @param stems  the skeleton
 * @param cfg    species.loosePlates, over LOOSE_PLATES
 * @param seed   the tree's own word
 * @param sink   how deep the plant stands in the ground (m)
 */
export function planPlates(stems, cfg, seed, sink = 0.2) {
  const c = { ...LOOSE_PLATES, ...cfg }, plan = new Map(), shag = clamp(c.shag, 0, 2.5); if (!(shag > 0) || !c.shapes?.length) return plan;
  const shapes = plateShapes(c.shapes), limbs = new Map(), longest = Math.max(...shapes.map((q) => q.long)), one = (rng, from) => { for (let k = 0; ; k++) { const q = rng.pick(from); if (k > 7 || rng.next() < 0.25 + 0.75 * (q.long / longest)) return q; } }; // (the long ones more often)
  const bole = stems.find((s) => s.level === 0), old = bole ? smooth(c.old[0], c.old[1], runOf(bole).at(sink + 1.5).r) : 1; if (!(old > 0)) return plan;
  for (const s of stems) limbs.set(s.parentId, [...(limbs.get(s.parentId) ?? []), s]);
  for (const stem of stems) {
    if (stem.wood || stem.points.length < 2 || Math.max(...stem.radii) < c.girth[0]) continue;
    const run = runOf(stem), lowest = stem.level === 0 ? sink + 0.03 : 2.4 * stem.radii[0]; let highest = run.long - 0.03; while (highest > lowest && run.at(highest).r < c.girth[0]) highest -= 0.1; if (highest < lowest + 0.15) continue;
    const rng = new Rng(`${seed}:plates:${stem.key ?? stem.id}`), joints = jointsOf(run, limbs.get(stem.id) ?? []), own = [], bins = 40, cell = 0.03, laid = Array.from({ length: Math.ceil(run.long / cell) + 1 }, () => new Uint8Array(bins));
    // every trunk has calm places and wild ones, about a metre across: three slow waves of the seed's choosing
    const waves = Array.from({ length: 3 }, () => [rng.range(2.2, 5.5) * (rng.chance(0.5) ? 1 : -1), rng.int(1, 2), rng.range(0, TAU)]), calm = (a, turn) => c.calm * clamp(0.5 - 0.34 * waves.reduce((sum, [k, m, w]) => sum + Math.sin(k * a + m * turn + w), 0));
    const under = (p, visit) => { // (the cells it lies over)
      const half = (p.shape.wide * p.scale) / 2 / p.r, long = p.shape.long * p.scale;
      for (let i = Math.max(0, Math.round((p.a - p.hold * long) / cell)); i <= Math.min(laid.length - 1, Math.round((p.a + (1 - p.hold) * long) / cell)); i++) for (let j = Math.floor(((p.turn - half) / TAU) * bins); j <= Math.floor(((p.turn + half) / TAU) * bins); j++) visit(laid[i], ((j % bins) + bins) % bins);
    };
    let due = 0; const band = 0.12;
    for (let s = lowest; s < highest; s += band) { // from the foot up: the lower end of each lies over the upper end of the one below it
      const { r } = run.at(s), size = clamp((r / c.grown) ** 0.5, 0.5, 1.4); due += old * smooth(c.girth[0], c.girth[1], r) * Math.min(1, 0.35 + 0.65 * shag) * c.cover * (stem.level ? c.limbs : 1) * TAU * r * band;
      for (let guard = 0; due > 0 && guard < 40; guard++) {
        let shape = one(rng, shapes); if (shape.wide > 0.055 && rng.next() > smooth(0.1, 0.2, r)) shape = one(rng, shapes.filter((q) => q.wide <= 0.055)); // (broad ones on stout wood)
        // how it hangs: some lie close, half of them stand off, the others curl far out; most are free below, some at both ends
        const how = rng.next(), kind = how < 0.2 ? 0 : how < 0.72 ? 1 : 2, both = rng.next() < 0.24, scale = size * rng.range(0.82, 1.22), slender = clamp(1.3 - shape.wide / 0.055), far = DEG * shag ** 0.8, long = shape.long * scale; due -= shape.area * scale * scale;
        const plate = {
          shape, scale, tile: c.tile, slim: shape.wide * scale < c.slim, flip: rng.chance(0.5) ? 1 : -1, lean: rng.vary(0, 5) * DEG, hold: both ? rng.range(0.42, 0.56) : rng.range(0.6, 0.86), point: [rng.range(0, 0.3), rng.range(0.15, 0.7), rng.range(0.4, 0.85)][kind], drift: rng.vary(0, 0.012), twist: rng.vary(0, 0.012) * shag, cup: rng.range(-0.001, 0.0045), thick: rng.range(...c.thick) * Math.sqrt(scale), forms: [],
          low: rng.range(...[[4, 14], [16, 44], [46, 92 + 24 * slender]][kind]) * far, high: rng.range(...(both ? [[3, 10], [12, 34], [26, 62]][kind] : [1, 9])) * far,
        };
        let best = null;
        for (let k = 0; k < 9; k++) {
          const a = s + rng.next() * band + plate.hold * long, turn = rng.next() * TAU; if (a + (1 - plate.hold) * long > highest) continue;
          const at = { ...plate, a, turn, r: run.at(a).r }; if (joints.some((j) => j.a > a - plate.hold * long - 1.5 * j.r && j.a < a + (1 - plate.hold) * long + 1.5 * j.r && apart(j.turn, turn) * at.r < 1.5 * j.r + (shape.wide * scale) / 2)) continue;
          let cells = 0, met = 0, layer = 0; under(at, (row, j) => { cells++; if (row[j]) met++; layer = Math.max(layer, row[j]); }); const share = met / Math.max(1, cells), cost = share + calm(a, turn);
          if (share < 0.42 && (!best || cost < best.cost)) best = { at, cost, layer };
        }
        if (!best || rng.next() < calm(best.at.a, best.at.turn)) continue;
        const p = best.at, { n, b, p: place } = run.at(p.a), end = (turn, share) => bent(turn, (share - HOLD) * long, (share - HOLD) * long)[1]; under(p, (row, j) => { row[j] = Math.min(3, row[j] + 1); });
        p.lift = p.thick * (0.75 + 0.95 * Math.min(2, best.layer)) + rng.range(0, 0.002); p.off = p.lift + Math.max(end(p.low, p.hold), end(p.high, 1 - p.hold)); p.height = place.y; p.to = n.clone().multiplyScalar(Math.cos(p.turn)).addScaledVector(b, Math.sin(p.turn)); own.push(p);
      }
    }
    if (own.length) plan.set(stem.id, own);
  }
  return plan;
}

// ---- drawn on the wood ---------------------------------------------------------------------

/** How finely a level draws a plate (an index of FINE), or -1: not at all. */
const fineness = (plate, { rung = 0, byHand = false }) => { const r = byHand ? BY_HAND : RUNGS[Math.min(rung, 2)], k = plate.off < r.least ? -1 : r.upTo.findIndex((y) => plate.height < y); return plate.slim && (k === 0 || k === 1) ? [SLIM, 2][k] : k; };

/** How many triangles the plates of one stem take on a level. `plates`: { plan, rung, byHand }. */
export function plateTriangles(stem, plates) {
  let n = 0; for (const p of plates?.plan?.get(stem.id) ?? []) { const k = fineness(p, plates); if (k >= 0) n += plateForm(p, k).triangles; }
  return n;
}

const A = new Vector3(), B = new Vector3(), F = new Vector3();

/**
 * Draws a stem's plates into the wood's buffers and says how many vertices they took.
 * @param skin  the wood as this level draws it: skin.turn(s, to) the angle round the stem at which it faces `to`, `s` metres up; skin.at(s, turn) that place, { p, n: straight out, centre, wind }
 * @param out   { positions, normals, uvs, winds, centers, indices, joins, bared }
 * @param base  the first free vertex
 */
export function standPlates(stem, plates, skin, out, base) {
  const { positions, normals, uvs, winds, centers, indices, joins, bared } = out, mark = (plates.rung ?? 0) < 2 ? -1 : 0; let used = 0; // (on the last level nothing asks which vertex is whose, and it can do without a buffer more)
  const put = (p, n, q, u, v, back, light) => { positions.push(p.x, p.y, p.z); normals.push(n.x, n.y, n.z); uvs.push(u, v); winds.push(q.wind); centers.push(q.centre.x, q.centre.y, q.centre.z); joins?.push(mark && back, mark && light, mark); bared?.push(0, 0.5, 0); return base + used++; };
  for (const plate of plates.plan.get(stem.id) ?? []) {
    const k = fineness(plate, plates); if (k < 0) continue;
    const { points, faces, backs, edge } = plateForm(plate, k), turn = skin.turn(plate.a, plate.to), seat = skin.at(plate.a, turn), radius = seat.p.distanceTo(seat.centre), right = plate.flip > 0; // (seen from outside, the way round a stem runs to the left)
    const at = points.map(({ l, a, o }) => { const q = skin.at(plate.a + a, turn + l / (radius + o)); q.p.addScaledVector(q.n, o); q.way = new Vector3(); return q; });
    for (const [a, b, c] of faces) { F.crossVectors(A.subVectors(at[b].p, at[a].p), B.subVectors(at[c].p, at[a].p)).multiplyScalar(right ? -1 : 1); for (const i of [a, b, c]) at[i].way.add(F); }
    for (const q of at) if (q.way.lengthSq() < 1e-20) q.way.copy(q.n); else q.way.normalize();
    const front = at.map((q, i) => put(q.p, q.way, q, points[i].u, points[i].v, 0, 1)); for (const [a, b, c] of faces) indices.push(front[a], front[right ? c : b], front[right ? b : c]);
    if (!backs.length && !edge) continue;
    // its underside: as deep as it is thick, or down into the wood where it lies on it; and what of the light gets there, little where it lies close, more toward its free ends
    const deep = at.map((q, i) => q.p.clone().addScaledVector(q.way, -Math.min(points[i].o + 0.002, points[i].t))), light = points.map(({ o, t }) => 0.3 + 0.6 * smooth(0, 0.07, o - t));
    const ids = new Map(), back = (i) => { if (!ids.has(i)) ids.set(i, put(deep[i], F.copy(at[i].way).negate(), at[i], points[i].u, points[i].v, 1, light[i])); return ids.get(i); };
    for (const [a, b, c] of backs) indices.push(back(a), back(right ? b : c), back(right ? c : b));
    if (!edge) continue;
    const n = edge.length, away = edge.map((i, j) => new Vector3().crossVectors(A.subVectors(at[edge[(j + 1) % n]].p, at[edge[(j + n - 1) % n]].p), at[i].way).multiplyScalar(right ? -1 : 1).normalize());
    // (its picture runs on over the edge a thumb's breadth into the plate: its fibres lie along the edge there, as the layers of the bark do where they are broken off)
    const upper = edge.map((i, j) => put(at[i].p, away[j], at[i], points[i].u, points[i].v, 0.4, 0.95)), lower = edge.map((i, j) => { const p = points[edge[(j + n - 1) % n]], q = points[edge[(j + 1) % n]], du = q.u - p.u, dv = q.v - p.v, long = (0.011 / plate.tile) / (Math.hypot(du, dv) || 1); return put(deep[i], away[j], at[i], points[i].u - dv * long, points[i].v + du * long, 0.6, 0.35 + 0.65 * light[i]); });
    for (let j = 0; j < n; j++) { const m = (j + 1) % n; if (right) indices.push(upper[j], upper[m], lower[j], upper[m], lower[m], lower[j]); else indices.push(upper[j], lower[j], upper[m], upper[m], lower[j], lower[m]); }
  }
  return used;
}
