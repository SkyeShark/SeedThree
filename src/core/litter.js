// The floor of a wood: last year's leaves, lying about where mushrooms come up. Each is a sheet of its own, curled as it dried, one over the other, sixteen kinds of oak and hornbeam out of scans
// (scripts/texture/leaves_from_scan.py, recipes/forest_litter.json). They lie round what grows there, beside a log and round a stump, never under a foot or in the wood.
//
// They are planned once, each from its own number, so that the dial for how many adds leaves and moves none; every rung draws the same ones with fewer triangles. The mesh is a herb's (herb-leaves.js): the
// leaves' material, with the inputs that light single leaves by.

import { BufferAttribute, BufferGeometry, Mesh, Vector3 } from 'three/webgpu';
import { Rng } from './rng.js';
import { forGroves } from './fern.js';

const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, clamp = (t, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, t));

// The leaves' cells in the picture (the tool prints them): where each is, how long and wide the cell is in life (mm)
const LEAVES = [
  { uv: [0.0, 0.75, 0.25, 1.0], mm: [153.5, 153.5] },
  { uv: [0.25, 0.75, 0.5, 1.0], mm: [156.0, 156.0] },
  { uv: [0.5, 0.75, 0.75, 1.0], mm: [151.0, 151.0] },
  { uv: [0.75, 0.75, 1.0, 1.0], mm: [156.4, 156.4] },
  { uv: [0.0, 0.5, 0.25, 0.75], mm: [159.2, 159.2] },
  { uv: [0.25, 0.5, 0.5, 0.75], mm: [164.8, 164.8] },
  { uv: [0.5, 0.5, 0.75, 0.75], mm: [162.7, 162.7] },
  { uv: [0.75, 0.5, 1.0, 0.75], mm: [139.7, 139.7] },
  { uv: [0.0, 0.25, 0.25, 0.5], mm: [135.4, 135.4] },
  { uv: [0.25, 0.25, 0.5, 0.5], mm: [134.5, 134.5] },
  { uv: [0.5, 0.25, 0.75, 0.5], mm: [137.1, 137.1] },
  { uv: [0.75, 0.25, 1.0, 0.5], mm: [137.6, 137.6] },
  { uv: [0.0, 0.0, 0.25, 0.25], mm: [101.7, 101.7] },
  { uv: [0.25, 0.0, 0.5, 0.25], mm: [105.4, 105.4] },
  { uv: [0.5, 0.0, 0.75, 0.25], mm: [105.2, 105.2] },
  { uv: [0.75, 0.0, 1.0, 0.25], mm: [76.1, 76.1] },
];

/**
 * @param places  what stands there (mushroom-bed.js: its places), stems: the wood it stands on
 * @param cfg     species.foliage: litter: how many leaves; litterWide: how far they reach beyond what stands there (m); litterKinds: [from, to] of the sixteen
 */
export function planLitter(places, cfg, rng, stems) {
  const key = rng.next(), feet = places.map((s) => s.points.at(-1)), wood = stems.find((s) => s.radii[0] > 0.04), leaves = [], reach = cfg.litterWide ?? 0.12, [k0, k1] = cfg.litterKinds ?? [0, LEAVES.length], middle = feet.reduce((m, p) => m.addScaledVector(p, 1 / Math.max(1, feet.length)), new Vector3()); middle.y = 0;
  const wide = feet.reduce((m, p) => Math.max(m, Math.hypot(p.x - middle.x, p.z - middle.z)), 0) + reach, many = Math.round(cfg.litter ?? 14), upright = wood && Math.abs(wood.points.at(-1).y - wood.points[0].y) > 0.2;
  for (let i = 0; i < many; i++) {
    const r = new Rng(`litter:${key}:${i}`), a = Array.from({ length: 14 }, () => r.next()), p = new Vector3();
    if (!wood) p.set(middle.x + Math.cos(a[0] * TAU) * wide * Math.sqrt(a[1]), 0, middle.z + Math.sin(a[0] * TAU) * wide * Math.sqrt(a[1]));
    else if (upright) { const d = wood.radii[0] * 1.55 + 0.04 + (reach + 0.24) * a[1] ** 1.3; p.set(wood.points[0].x + Math.cos(a[0] * TAU) * d, 0, wood.points[0].z + Math.sin(a[0] * TAU) * d); }
    else { const n = wood.points.length - 1, t = a[0] * n, j = Math.min(n - 1, Math.floor(t)), q = wood.points[j].clone().lerp(wood.points[j + 1], t - j), d = wood.points[j + 1].clone().sub(wood.points[j]).setY(0).normalize(), off = (a[2] < 0.5 ? -1 : 1) * (wood.radii[j] * 0.9 + 0.03 + (reach + 0.16) * a[1] ** 1.3); p.set(q.x - d.z * off, 0, q.z + d.x * off); }
    const cell = LEAVES[Math.min(k1 - 1, k0 + Math.floor(a[6] * (k1 - k0)))], size = lerp(0.72, 1.12, a[7]), turn = a[5] * TAU, c = Math.cos(turn), s = Math.sin(turn), half = [(cell.mm[0] / 2000) * size * 0.8 + 0.012, (cell.mm[1] / 2000) * size * 0.88 + 0.012];
    // no foot comes up through a leaf: it lies beside, its margin against the stalk
    let clear = false; for (let n = 0; n < 12 && !clear; n++) { clear = true; for (const f of feet) if (f.y < 0.02) { const x = f.x - p.x, z = f.z - p.z, u = (x * c + z * s) / half[0], v = (z * c - x * s) / half[1], d = Math.hypot(u, v); if (d < 1) { const g = d > 0.05 ? Math.atan2(v, u) : a[3] * TAU, e = 1.03 - d, mu = Math.cos(g) * half[0] * e, mv = Math.sin(g) * half[1] * e; p.x -= mu * c - mv * s; p.z -= mu * s + mv * c; clear = false; } } } if (!clear) continue; // (no room for it here)
    leaves.push({ p, y: 0.0012 + 0.007 * a[4] + 0.0004 * (i % 9), turn, cell, size, curl: lerp(-0.5, 1.5, a[8]) * (a[8] < 0.25 ? 0.5 : 1), bow: lerp(-0.35, 0.9, a[9]), twist: lerp(-0.5, 0.5, a[10]), tilt: lerp(-0.2, 0.2, a[11]), back: a[12] < 0.4 ? -1 : 1, tone: lerp(0.5, 1, a[13]), lot: r.next() });
  }
  return { leaves, middle, ground: 0, stems: places };
}

const _p = new Vector3(), _u = new Vector3(), _v = new Vector3(), _n = new Vector3();
/** A point of a leaf: e across it (-1..1), t along it (-1..1); it curls up along both margins, bows from stalk to tip, and is twisted. */
function spot(l, e, t, out) {
  const w = (l.cell.mm[0] / 2000) * l.size, h = (l.cell.mm[1] / 2000) * l.size, x = e * w, z = t * h, up = l.curl * 0.36 * w * e * e + l.bow * 0.18 * h * t * t + l.twist * 0.22 * w * e * t + l.tilt * 0.55 * z + 0.0016 * Math.sin(7 * e + 5 * t + l.turn * 3), c = Math.cos(l.turn), s = Math.sin(l.turn);
  return out.set(l.p.x + x * c - z * s, l.y + up, l.p.z + x * s + z * c);
}

/** One rung of them as a mesh. detail: 0 near, 1 middle, 2 far; center: the material's uniform for the middle of the crown. */
export function buildLitter(plan, material, { detail = 0, center = null } = {}) {
  center?.value.set(plan.middle.x, plan.ground - 1.5, plan.middle.z);
  const [cols, rows] = [[4, 5], [2, 2], [1, 1]][clamp(detail, 0, 2)], pos = [], nrm = [], uvs = [], own = [], wind = [], anchors = [], index = []; let count = 0;
  for (const l of plan.leaves) {
    if (detail === 2 && l.lot < 0.35) continue; const [u0, v0, u1, v1] = l.cell.uv, first = pos.length / 3, corners = [], d = 0.04; let low = Infinity;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const e = (2 * i) / cols - 1, t = (2 * j) / rows - 1, p = spot(l, e, t, new Vector3()); _n.subVectors(spot(l, e, t + d, _u), spot(l, e, t - d, _v)); const along = _n.clone(); _n.subVectors(spot(l, e + d, t, _u), spot(l, e - d, t, _v)); const n = along.cross(_n).normalize(); corners.push([p, n, e, t]); low = Math.min(low, p.y); }
    for (const [p, n, e, t] of corners) { pos.push(p.x, p.y - Math.min(0, low - l.y), p.z); nrm.push(n.x, n.y, n.z); uvs.push(lerp(u0, u1, ((l.back * e + 1) / 2) * 0.99 + 0.005), lerp(v0, v1, ((t + 1) / 2) * 0.99 + 0.005)); own.push(l.tone, n.x, n.y, n.z); wind.push(0, 0, 0); anchors.push(l.p.x, l.y, l.p.z); } // (its lowest point on the ground)
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = first + j * (cols + 1) + i, b = a + cols + 1; index.push(a, b, a + 1, a + 1, b, b + 1); } count++;
  }
  if (!pos.length) for (let i = 0; i < 3; i++) { pos.push(plan.middle.x, 0, plan.middle.z); nrm.push(0, 1, 0); uvs.push(0, 0); own.push(0.7, 0, 1, 0); wind.push(0, 0, 0); anchors.push(plan.middle.x, 0, plan.middle.z); index.push(i); } // (none: one point, so that whatever looks for the leaves finds a mesh)
  const g = new BufferGeometry(); for (const [name, array, size] of [['position', pos, 3], ['normal', nrm, 3], ['uv', uvs, 2], ['aThickness', own, 4], ['aWindVec', wind, 3], ['aAnchorPos', anchors, 3]]) g.setAttribute(name, new BufferAttribute(new Float32Array(array), size));
  if (detail > 0) g.setAttribute('aWind', new BufferAttribute(new Float32Array(pos.length / 3), 1));
  g.setIndex(index); g.userData.exportAttributes = ['position', 'normal', 'uv']; g.computeBoundingBox(); g.computeBoundingSphere();
  const mesh = new Mesh(g, forGroves(material)); mesh.name = 'litter'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.leafCount = count; return mesh;
}
