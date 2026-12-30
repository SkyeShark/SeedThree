// Weathering: what centuries of wind and ice make of a tree (a bristlecone pine).
//
// weather() goes over a grown skeleton. The bark has died back to a strip that climbs the trunk as its grain does, in a spiral
// (`strip`: how much of the girth still lives at the ground; it narrows upward). A limb that stands on the strip lives and keeps its shoots; the
// others died with the bark beneath them, and so did the top (`deadTop`): their twigs are gone, their ends have worn down to points,
// and they stand as bare spikes. The trunk itself is no longer round: ridges and hollows run up it, turning with the grain (`flutes`).
//
// What it writes on a stem, for the mesher (branch-mesh.js):
//   bare    1 (all of it), or { at, turn, half, narrow, top }: the living strip's middle (radians, about the world's upright), how it turns
//           (radians a metre), half its width, how it narrows, and the height from where nothing lives
//   flutes  { waves: [[how many round, how deep (share of the radius), phase], ...], turn, fade }: the cross-section, and the spiral of the grain
// barkWaves and bareAt read them; the bark material shows the bare wood (tree.js barkLayerNodes, attribute aDead).

import { BufferGeometry, BufferAttribute, Mesh, MeshStandardMaterial } from 'three/webgpu';

const TAU = Math.PI * 2, clamp01 = (t) => Math.max(0, Math.min(1, t)), smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const around = (a) => a - TAU * Math.round(a / TAU);

const DEFAULTS = {
  strip: 0.35,        // the share of the trunk's girth under living bark, at the ground
  twist: 0.09,        // turns of the grain in a metre of trunk
  deadTop: 0.72,      // from this share of the height nothing lives
  flutes: 0.12,       // how deep the ridges and hollows are (share of the radius)
  spikes: [0.45, 0.95], // how much of a dead limb is left (share of its length)
  snags: 0.55,        // how many of a dead limb's own branches still stand
  crooked: 0.5,       // how far dead wood winds from side to side (0..1)
};

/** Weathers a skeleton; returns the stems that are left (the same objects, some shortened). */
export function weather(stems, cfg, rng) {
  const c = { ...DEFAULTS, ...cfg }, trunk = stems.find((s) => s.level === 0); if (!trunk || (!(c.strip < 1) && !(c.deadTop < 1))) return stems; // (a young tree: nothing has died yet)
  const base = trunk.points[0].y, height = trunk.points.at(-1).y - base, hand = rng.next() < 0.5 ? -1 : 1, turn = TAU * c.twist * hand;
  const strip = { at: rng.range(0, TAU), turn, half: Math.PI * c.strip, narrow: 0.45, top: base + height * c.deadTop, base, height };
  trunk.bare = strip; trunk.openTip = true;
  if (c.flutes > 0) trunk.flutes = { turn, fade: 0.55, waves: [[2, c.flutes * 0.55, rng.range(0, TAU)], [3, c.flutes * 0.75, rng.range(0, TAU)], [5, c.flutes * 0.6, rng.range(0, TAU)], [8, c.flutes * 0.34, rng.range(0, TAU)]] };
  const kids = new Map(); for (const s of stems) { if (!kids.has(s.parentId)) kids.set(s.parentId, []); kids.get(s.parentId).push(s); }
  const gone = new Set(), drop = (s) => { gone.add(s); for (const k of kids.get(s.id) ?? []) drop(k); };
  // the top of the trunk has broken and worn to a crooked point
  const T = trunk.radii.length - 1; for (let i = 0; i <= T; i++) { const f = i / T; if (f > 0.72) trunk.radii[i] *= Math.max(0.02, 1 - ((f - 0.72) / 0.28) ** 1.6); }
  wind(trunk, c.crooked * 0.35, 0.6, rng);
  for (const limb of kids.get(trunk.id) ?? []) seat(limb, trunk, kids);
  const spike = (s, share) => { // what is left of a dead stem: its lower part, crooked, its end broken and worn
    const keep = Math.max(2, Math.ceil((s.points.length - 1) * share) + 1);
    if (keep < s.points.length) for (const list of [s.points, s.radii, s.orients, s.winds]) list?.splice(keep);
    const n = s.radii.length - 1; for (let i = 0; i <= n; i++) s.radii[i] *= Math.max(0.04, 1 - 0.96 * (i / n) ** 2.4); s.radii[n] = Math.min(s.radii[n], 0.006);
    wind(s, c.crooked, 0.1, rng);
    s.bare = 1; s.length = s.points.reduce((l, p, i) => (i ? l + p.distanceTo(s.points[i - 1]) : 0), 0);
  };
  for (const limb of kids.get(trunk.id) ?? []) {
    const at = limb.points[0], out = limb.points[Math.min(2, limb.points.length - 1)], y = at.y, side = Math.atan2(out.z - at.z, out.x - at.x), half = stripHalf(strip, y);
    // (a limb at the strip's very edge has kept part of its bark: it lives)
    if (y < strip.top && Math.abs(around(side - strip.at - strip.turn * (y - base))) < half + 0.18) continue;
    for (const twig of kids.get(limb.id) ?? []) { if (rng.next() < c.snags) { for (const k of kids.get(twig.id) ?? []) drop(k); spike(twig, rng.range(0.35, 0.95)); } else drop(twig); }
    const share = rng.range(...c.spikes), n = limb.points.length - 1; // (a stub beyond the point it has worn down to is gone too)
    for (const twig of kids.get(limb.id) ?? []) if (!gone.has(twig)) { let near = 0, best = Infinity; for (let i = 0; i <= n; i++) { const d = limb.points[i].distanceTo(twig.points[0]); if (d < best) { best = d; near = i; } } if (near / n > share * 0.85) drop(twig); }
    spike(limb, share);
    for (const twig of kids.get(limb.id) ?? []) if (!gone.has(twig)) seat(twig, limb, kids);
  }
  return stems.filter((s) => !gone.has(s));
}

/** Bends a stem from side to side on its way, more the farther out: `much` of its length at most, from the share `from` on. */
function wind(stem, much, from, rng) {
  const P = stem.points, n = P.length - 1, long = stem.length ?? P[0].distanceTo(P[n]), a = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)], f = [rng.range(3.5, 6.5), rng.range(4, 7.5), rng.range(3.5, 6.5)];
  for (let i = 1; i <= n; i++) { const t = i / n, k = much * 0.09 * long * smooth(from * 0.6, 1, t) ** 0.7; if (k <= 0) continue; P[i].x += k * Math.sin(f[0] * t + a[0]); P[i].y += k * 0.8 * Math.sin(f[1] * t + a[1]); P[i].z += k * Math.sin(f[2] * t + a[2]); }
}
/** Sets a stem that grew on another back on it, wherever that has moved to, with all that grows on it. */
function seat(stem, on, kids) {
  let best = Infinity, x = 0, y = 0, z = 0; const p = stem.points[0];
  for (let i = 1; i < on.points.length; i++) { const a = on.points[i - 1], b = on.points[i], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, t = clamp01(((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / Math.max(1e-9, dx * dx + dy * dy + dz * dz)), X = a.x + dx * t, Y = a.y + dy * t, Z = a.z + dz * t, d = (X - p.x) ** 2 + (Y - p.y) ** 2 + (Z - p.z) ** 2; if (d < best) { best = d; x = X - p.x; y = Y - p.y; z = Z - p.z; } }
  const move = (s) => { for (const q of s.points) { q.x += x; q.y += y; q.z += z; } for (const k of kids.get(s.id) ?? []) move(k); };
  move(stem);
}

const stripHalf = (s, y) => s.half * (1 - s.narrow * clamp01((y - s.base) / s.height)) * (1 - smooth(s.top - 0.12 * s.height, s.top, y));

/** How bare a stem is at height y, on the side the world's angle `side` looks to: 0 under bark, 1 bare; between them the edge, some centimetres wide. */
export function bareAt(stem, y, side, r) {
  const b = stem.bare; if (!b) return 0; if (b === 1) return 1;
  const half = stripHalf(b, y); if (half < 0.02) return 1;
  const off = Math.abs(around(side - b.at - b.turn * (y - b.base))) - half, edge = Math.min(0.5, 0.07 / Math.max(0.05, r)); // (7 cm, as an angle)
  return clamp01(0.5 + off / (2 * edge));
}

/** The trunk's cross-section: how far out it reaches toward `theta`, `s` metres up, against a round one. */
export function flutesAt(flutes, s, theta) {
  let f = 1; for (const [many, deep, phase] of flutes.waves) f += deep * Math.cos(many * (theta - flutes.turn * s) + phase + 0.35 * Math.sin(1.7 * s + phase));
  return f;
}

/**
 * A weathered branch mesh for programs that cannot run its material (an exported .glb), as two plain meshes: the bark, and the bare wood with a picture of
 * its own. They part along the edges of the triangles.
 */
export function deadLayers(mesh, assets, deadTile, name) {
  const g = mesh.geometry, { position, normal, uv, aDead } = g.attributes, index = g.index.array;
  const layer = (keep, scale) => {
    const at = new Map(), made = [], out = [];
    for (let i = 0; i < index.length; i += 3) { const t = [index[i], index[i + 1], index[i + 2]]; if ((aDead.getX(t[0]) + aDead.getX(t[1]) + aDead.getX(t[2]) > 1.5) !== keep) continue; for (const v of t) { if (!at.has(v)) { at.set(v, made.length); made.push(v); } out.push(at.get(v)); } }
    if (!out.length) return null;
    const h = new BufferGeometry(), copy = (a, k = 1) => { const n = a.itemSize, b = new Float32Array(made.length * n); made.forEach((v, i) => { for (let c = 0; c < n; c++) b[i * n + c] = a.array[v * n + c] * k; }); return new BufferAttribute(b, n); };
    h.setAttribute('position', copy(position)); h.setAttribute('normal', copy(normal)); h.setAttribute('uv', copy(uv, scale)); h.setIndex(out); return h;
  };
  const bark = layer(false, 1), bare = layer(true, 1 / deadTile), out = [];
  if (bark) out.push(Object.assign(new Mesh(bark, mesh.material), { name: `${name}_branches` }));
  if (bare) out.push(Object.assign(new Mesh(bare, new MeshStandardMaterial({ name: 'bare_wood', map: assets.deadTexture ?? null, normalMap: assets.deadNormal ?? null, roughnessMap: assets.deadRoughness ?? null, color: assets.deadTexture ? 0xffffff : 0xb09c82, roughness: assets.deadRoughness ? 1 : 0.8, metalness: 0 })), { name: `${name}_bare_wood` }));
  return out;
}
