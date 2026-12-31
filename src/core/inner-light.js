// How much of the sky a place inside a plant still sees past its leaves.
//
// A sky light falls on every surface alike, wherever it stands: on a bough deep in a crown as on a fence post. In life the leaves around it have taken most
// of that light and throw some of the sun's, greenish, in its place. So the leaf area of a plant is counted on a coarse grid (one of its near level, for all levels),
// and from places on it the way out is followed toward the sky: exp(-K x the leaf area met), as light thins out in a crown (Monsi and Saeki). The wood carries the result
// from vertex to vertex, beside the weight of its sway, in the second number of `aWind`: a buffer more is not to be had (WebGPU allows eight). leaf-light.js woodInLeaves reads it.
import { BufferAttribute } from 'three/webgpu';
import { foliageDensity, foliageMeshes } from './fruit.js';

const K = 1.2, CELLS = 16; // extinction for each square metre of leaf in a square metre of view, at every angle; cells along the longest side
// ways to the sky, and the share of it each stands for (a band of the sky by its area)
const WAYS = [];
for (const [el, share, n, turn] of [[9, 0.34, 6, 0], [30, 0.33, 6, 0.5], [54, 0.27, 5, 0.25], [90, 0.06, 1, 0]]) for (let i = 0; i < n; i++) { const a = ((i + turn) / n) * Math.PI * 2, e = (el * Math.PI) / 180; WAYS.push([Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a), share / n]); }

/** The open share of the sky (0..1) on a grid over a plant from the ground up, from the leaf cards of `groups`; null where there are none. `foliage`: the species', for how much of its pictures is leaf (`cover`). */
export function skyThroughLeaves(groups, foliage = null) {
  const told = (foliage?.pictures ?? []).map((p) => p.cover).filter((c) => c > 0), k0 = K * (told.length ? told.reduce((a, b) => a + b) / told.length : 0.5);
  const meshes = foliageMeshes(groups), leaf = foliageDensity(meshes, CELLS); if (!leaf) return null;
  const { grid, nx, ny, nz, cell, min } = leaf, foot = Math.max(0, Math.ceil(min.y / cell)), h = ny + foot, y0 = min.y - foot * cell, open = new Float32Array(nx * h * nz); // (the trunk below the crown belongs to it)
  for (let k = 0; k < nz; k++) for (let j = 0; j < h; j++) for (let i = 0; i < nx; i++) {
    let sum = 0;
    for (const [dx, dy, dz, share] of WAYS) {
      let x = i + 0.5 + dx * 0.5, y = j - foot + 0.5 + dy * 0.5, z = k + 0.5 + dz * 0.5, met = 0;
      for (; x >= 0 && z >= 0 && x < nx && z < nz && y < ny && met * cell < 9; x += dx, y += dy, z += dz) { if (y >= 0) met += grid[((z | 0) * ny + (y | 0)) * nx + (x | 0)]; }
      sum += share * Math.exp(-k0 * met * cell);
    }
    open[(k * h + j) * nx + i] = sum;
  }
  return { open, nx, ny: h, nz, cell, x: min.x, y: y0, z: min.z };
}

/** It at one place, between the middles of the cells. */
export function skyAt(f, x, y, z) {
  const { open, nx, ny, nz, cell } = f, at = (v, n) => Math.min(n - 1.0001, Math.max(0, v)), u = at((x - f.x) / cell - 0.5, nx), v = at((y - f.y) / cell - 0.5, ny), w = at((z - f.z) / cell - 0.5, nz);
  const i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, c = w - k, i1 = Math.min(nx - 1, i + 1), j1 = Math.min(ny - 1, j + 1), k1 = Math.min(nz - 1, k + 1), g = (p, q, r) => open[(r * ny + q) * nx + p];
  return (1 - c) * ((1 - b) * ((1 - a) * g(i, j, k) + a * g(i1, j, k)) + b * ((1 - a) * g(i, j1, k) + a * g(i1, j1, k))) + c * ((1 - b) * ((1 - a) * g(i, j, k1) + a * g(i1, j, k1)) + b * ((1 - a) * g(i, j1, k1) + a * g(i1, j1, k1)));
}

/** Writes the sky each vertex of the wood sees beside the weight of its sway: `aWind` (weight) becomes (weight, sky). Without leaves (f null) it sees all of it. */
export function shadeWood(geometry, f) {
  const wind = geometry.getAttribute('aWind'), p = geometry.getAttribute('position'); if (!wind || !p) return geometry;
  const n = p.count, out = new Float32Array(n * 2), P = p.array;
  for (let i = 0; i < n; i++) { out[i * 2] = wind.getX(i); out[i * 2 + 1] = f ? skyAt(f, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) : 1; }
  geometry.setAttribute('aWind', new BufferAttribute(out, 2)); return geometry;
}
