// The extended world of the horizon forest: the hero's hills (environment.js),
// then rolling far hills out to a fogged rim several kilometres away, a mesh of
// square rings that coarsen with distance, the forest cover the scatter plants
// from, and the exact height of the rendered surface (trees stand on what is
// drawn, not on the analytic function the mesh samples).
//
// HEIGHT. Inside 220 m the terrain is environment.js's own (the hero's meadow and
// foothills, unchanged). From 220 to 400 m the small hills (a ~17 m wavelength the
// far rings could not sample) fade to their mean level, and from 320 m a macro
// relief of three value-noise octaves (1.5 km, 750 m, 375 m) rises in, full by
// ~1.6 km: valleys and ridges of +-macroHeight metres.
//
// MESH. The hero's 560 m plane stays as it is; around it, square rings of
// half-size [280, 560, 1120, 2240, 4480, radius] m with cells of 4, 8, 16, 32
// and 64 m (each ring has the same cell count). A ring's outer-edge vertices that
// fall between the next ring's coarser ones are snapped onto its edge (no
// T-junction cracks), and the first ring reaches one cell under the hero plane
// with its inner row sunk (a skirt: no crack where 1.75 m cells meet 4 m ones).
// Each ring is cut into eight chunks so the far terrain behind the camera is
// frustum-culled.
//
// COVER. forestAt = stands (a 420 m fbm, ~60 % of the land) x the hero's clearing
// (a ragged ~42 m meadow edge) x the slope a tree tolerates. Where forest grows
// the rock gives way to forest floor (the hero plane's rockness too).

import {
  BufferGeometry, BufferAttribute, Mesh, Group, RepeatWrapping,
} from 'three/webgpu';
import { texture, positionWorld, attribute, mix, normalMap, float, vec3 } from 'three/tsl';
import { makeHeightSampler, fbm, valueNoise } from './environment.js';
import { FarLitSSSMaterial } from './impostor-material.js';

export const HORIZON_TERRAIN = Object.freeze({
  radius: 6400,
  rings: [[280, 560, 4], [560, 1120, 8], [1120, 2240, 16], [2240, 4480, 32], [4480, 6400, 64]],
  macroHeight: 115, macroScale: 1500,
  clearing: 42,
  skirt: 2.5,
});

const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth01 = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

/**
 * The hero's height sampler, extended to the horizon (see the header). Same
 * interface as environment.js makeHeightSampler, plus forestAt / standsAt /
 * clearingAt / slopeAt. Inside 220 m every function returns exactly the base
 * sampler's terrain; rockness drops under forest everywhere.
 */
export function makeHorizonSampler(seed, opts = {}) {
  const R = opts.R ?? 280, flatR = opts.flatR ?? 15, hillH = opts.hillH ?? 12;
  const macroHeight = opts.macroHeight ?? HORIZON_TERRAIN.macroHeight;
  const macroScale = opts.macroScale ?? HORIZON_TERRAIN.macroScale;
  const clearing = opts.clearing ?? HORIZON_TERRAIN.clearing;
  const base = makeHeightSampler(seed, { R, flatR, hillH });
  const footRamp = (r) => smooth01((r - flatR) / 70);
  const smallFade = (r) => 1 - smooth01((r - 220) / 180);
  const macroRamp = (r) => smooth01((r - 320) / 1300);
  const macro = (x, z) => {
    let sum = 0, amp = 0.5, f = 1 / macroScale;
    for (let o = 0; o < 3; o++) { sum += amp * valueNoise(x * f + 7.3, z * f - 2.1, seed + 61 + o * 17); amp *= 0.5; f *= 2; }
    return (sum / 0.875 - 0.5) * 2;
  };
  const heightAt = (x, z) => {
    const r = Math.hypot(x, z);
    const h0 = base.heightAt(x, z);
    if (r <= 220) return h0;
    const mean = footRamp(r) * hillH * 0.8; // the base hills' mean level (0.35 + 0.9 x 0.5 of hillH)
    let h = mean + (h0 - mean) * smallFade(r);
    const mr = macroRamp(r);
    if (mr > 0) h += macroHeight * mr * macro(x, z);
    return h;
  };
  const slopeAt = (x, z) => {
    const e = 2;
    return Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  };
  const standsAt = (x, z) => smooth01((fbm(x / 420 + 13.7, z / 420 - 7.9, seed + 77) - 0.37) / 0.2);
  const clearingAt = (x, z) => {
    const r = Math.hypot(x, z);
    const wob = (valueNoise(x / 38 + 3.1, z / 38 - 8.2, seed + 91) - 0.5) * 34;
    return smooth01((r + wob - clearing) / 55);
  };
  const slopeOk = (s) => 1 - smooth01((s - 0.9) / 0.5);
  const forestAt = (x, z, slope = null) => {
    const c = clearingAt(x, z);
    if (c <= 0) return 0;
    const st = standsAt(x, z);
    if (st <= 0) return 0;
    return st * c * slopeOk(slope ?? slopeAt(x, z));
  };
  const farRock = (x, z, slope) => Math.max(
    smooth01((slope - 0.32) / 0.4),
    0.55 * smooth01((valueNoise(x / 120 + 1.7, z / 120 + 4.4, seed + 33) - 0.58) / 0.2),
  );
  const rocknessAt = (x, z, slope = null) => {
    const r = Math.hypot(x, z);
    const f = forestAt(x, z, slope);
    const k = smallFade(r);
    const rock = k >= 1 ? base.rocknessAt(x, z)
      : base.rocknessAt(x, z) * k + (1 - k) * farRock(x, z, slope ?? slopeAt(x, z));
    return rock * (1 - 0.92 * f);
  };
  return {
    ...base, heightAt, rocknessAt, forestAt, standsAt, clearingAt, slopeAt, farRock, slopeOk,
    horizon: { macroHeight, macroScale, clearing },
  };
}

// one triangle-interpolated grid lookup, PlaneGeometry's triangulation (rotated
// to y up): cell (i, j) splits along (i, j+1)-(i+1, j)
function triHeight(h, side, gx, gz) {
  const i = Math.min(side - 2, Math.max(0, Math.floor(gx)));
  const j = Math.min(side - 2, Math.max(0, Math.floor(gz)));
  const fx = gx - i, fz = gz - j;
  const h00 = h[j * side + i], h10 = h[j * side + i + 1], h01 = h[(j + 1) * side + i], h11 = h[(j + 1) * side + i + 1];
  return fx + fz <= 1
    ? h00 + (h10 - h00) * fx + (h01 - h00) * fz
    : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
}
function triSlope(h, side, gx, gz, cell) {
  const i = Math.min(side - 2, Math.max(0, Math.floor(gx)));
  const j = Math.min(side - 2, Math.max(0, Math.floor(gz)));
  const fx = gx - i, fz = gz - j;
  const h00 = h[j * side + i], h10 = h[j * side + i + 1], h01 = h[(j + 1) * side + i], h11 = h[(j + 1) * side + i + 1];
  const [dx, dz] = fx + fz <= 1 ? [h10 - h00, h01 - h00] : [h11 - h01, h11 - h10];
  return Math.hypot(dx, dz) / cell;
}

/**
 * The far terrain's height grids (the mesh's vertices), its exact surface and the
 * forest cover read off it. The hero plane (`near`, environment.js: a PlaneGeometry
 * of `nearSegs` cells over 2 x `nearHalf` m) is mirrored too, so surfaceHeightAt is
 * the height of whatever is drawn at (x, z).
 * @returns {{ rings, near, surfaceHeightAt, surfaceSlopeAt, coverAt, radius, ms }}
 */
export function horizonGrids(sampler, opts = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const nearHalf = opts.nearHalf ?? 280, nearSegs = opts.nearSegs ?? 320;
  const skirt = opts.skirt ?? HORIZON_TERRAIN.skirt;
  const near = { half: nearHalf, segs: nearSegs, cell: (2 * nearHalf) / nearSegs, side: nearSegs + 1 };
  near.h = new Float32Array(near.side * near.side);
  for (let j = 0; j < near.side; j++) for (let i = 0; i < near.side; i++) {
    near.h[j * near.side + i] = sampler.heightAt(-nearHalf + i * near.cell, -nearHalf + j * near.cell);
  }
  const rings = (opts.rings ?? HORIZON_TERRAIN.rings).map(([a1, a2, c]) => ({ a1, a2, c, n1: Math.round(a1 / c), n2: Math.round(a2 / c) }));
  rings.forEach((ring, ri) => {
    const side = 2 * ring.n2 + 1;
    ring.side = side;
    ring.lo = ri === 0 ? ring.n1 - 1 : ring.n1; // the first ring's skirt row
    ring.h = new Float32Array(side * side);
    const at = (i, j) => (j + ring.n2) * side + (i + ring.n2);
    for (let j = -ring.n2; j <= ring.n2; j++) for (let i = -ring.n2; i <= ring.n2; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) < ring.lo) continue;
      ring.h[at(i, j)] = sampler.heightAt(i * ring.c, j * ring.c);
    }
    if (ri < rings.length - 1) {
      // the outer edge's odd vertices lie between the next ring's: put them on its edge
      for (let k = -ring.n2 + 1; k < ring.n2; k += 2) {
        ring.h[at(k, ring.n2)] = 0.5 * (ring.h[at(k - 1, ring.n2)] + ring.h[at(k + 1, ring.n2)]);
        ring.h[at(k, -ring.n2)] = 0.5 * (ring.h[at(k - 1, -ring.n2)] + ring.h[at(k + 1, -ring.n2)]);
        ring.h[at(ring.n2, k)] = 0.5 * (ring.h[at(ring.n2, k - 1)] + ring.h[at(ring.n2, k + 1)]);
        ring.h[at(-ring.n2, k)] = 0.5 * (ring.h[at(-ring.n2, k - 1)] + ring.h[at(-ring.n2, k + 1)]);
      }
    }
    ring.skirt = ri === 0 ? skirt : 0;
  });
  const radius = rings[rings.length - 1].a2;
  const surfaceHeightAt = (x, z) => {
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (m < nearHalf) return triHeight(near.h, near.side, (x + nearHalf) / near.cell, (z + nearHalf) / near.cell);
    for (const ring of rings) {
      if (m < ring.a2) return triHeight(ring.h, ring.side, (x + ring.a2) / ring.c, (z + ring.a2) / ring.c);
    }
    return sampler.heightAt(x, z);
  };
  const surfaceSlopeAt = (x, z) => {
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (m < nearHalf) return triSlope(near.h, near.side, (x + nearHalf) / near.cell, (z + nearHalf) / near.cell, near.cell);
    for (const ring of rings) {
      if (m < ring.a2) return triSlope(ring.h, ring.side, (x + ring.a2) / ring.c, (z + ring.a2) / ring.c, ring.c);
    }
    return sampler.slopeAt(x, z);
  };
  // the cover the scatter plants by: the sampler's, on the drawn surface's slope
  const coverAt = (x, z) => sampler.forestAt(x, z, surfaceSlopeAt(x, z));
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return { rings, near, radius, surfaceHeightAt, surfaceSlopeAt, coverAt, ms: t1 - t0 };
}

/**
 * The far rings as chunked meshes on `material` (eight chunks per ring), with
 * per-vertex `aGround` = (rockness, stands). Bounding spheres reach `raise` m up
 * for the canopy shell.
 * @returns {Group}
 */
export function buildFarTerrainMeshes(grids, sampler, material, { raise = 60 } = {}) {
  const group = new Group();
  group.name = 'far_terrain';
  for (const ring of grids.rings) {
    const { n2, lo, c, side, h } = ring;
    const at = (i, j) => (j + n2) * side + (i + n2);
    const H = (i, j) => {
      const v = h[at(i, j)];
      return Math.max(Math.abs(i), Math.abs(j)) === lo && ring.skirt ? v - ring.skirt : v;
    };
    const has = (i, j) => i >= -n2 && i <= n2 && j >= -n2 && j <= n2 && Math.max(Math.abs(i), Math.abs(j)) >= lo;
    // [i0, i1) x [j0, j1) cell ranges round the hole: bottom / top strips, then left / right, two chunks each
    const rects = [];
    for (const [ja, jb] of [[-n2, -lo], [lo, n2]]) rects.push([-n2, 0, ja, jb], [0, n2, ja, jb]);
    for (const [ia, ib] of [[-n2, -lo], [lo, n2]]) rects.push([ia, ib, -lo, 0], [ia, ib, 0, lo]);
    for (const [i0, i1, j0, j1] of rects) {
      const nx = i1 - i0 + 1, nz = j1 - j0 + 1;
      const pos = new Float32Array(nx * nz * 3), nrm = new Float32Array(nx * nz * 3), gnd = new Float32Array(nx * nz * 2);
      const uvs = new Float32Array(nx * nz * 2); // the ground's 4 m tiles (the normal maps' tangent frame)
      let k = 0;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++, k++) {
        const x = i * c, z = j * c, y = H(i, j);
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        uvs[k * 2] = x / 4; uvs[k * 2 + 1] = z / 4;
        // normal from the grid's own neighbours (one-sided where a neighbour is missing)
        const hx0 = has(i - 1, j) ? h[at(i - 1, j)] : h[at(i, j)], hx1 = has(i + 1, j) ? h[at(i + 1, j)] : h[at(i, j)];
        const hz0 = has(i, j - 1) ? h[at(i, j - 1)] : h[at(i, j)], hz1 = has(i, j + 1) ? h[at(i, j + 1)] : h[at(i, j)];
        const sx = (has(i - 1, j) ? 1 : 0) + (has(i + 1, j) ? 1 : 0), sz = (has(i, j - 1) ? 1 : 0) + (has(i, j + 1) ? 1 : 0);
        const gx = (hx1 - hx0) / (Math.max(1, sx) * c), gz = (hz1 - hz0) / (Math.max(1, sz) * c);
        const inv = 1 / Math.hypot(gx, 1, gz);
        nrm[k * 3] = -gx * inv; nrm[k * 3 + 1] = inv; nrm[k * 3 + 2] = -gz * inv;
        const slope = Math.hypot(gx, gz);
        gnd[k * 2] = sampler.rocknessAt(x, z, slope);
        gnd[k * 2 + 1] = sampler.standsAt(x, z);
      }
      const idx = [];
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const a = (j - j0) * nx + (i - i0), b = a + nx, d = a + 1, cc = b + 1;
        idx.push(a, b, d, b, cc, d);
      }
      if (!idx.length) continue;
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(pos, 3));
      geo.setAttribute('normal', new BufferAttribute(nrm, 3));
      geo.setAttribute('uv', new BufferAttribute(uvs, 2));
      geo.setAttribute('aGround', new BufferAttribute(gnd, 2));
      geo.setIndex(nx * nz > 65535 ? new BufferAttribute(new Uint32Array(idx), 1) : idx);
      geo.computeBoundingSphere();
      geo.boundingSphere.radius += raise;
      const mesh = new Mesh(geo, material);
      mesh.name = `far_terrain_${ring.a1}_${i0}_${j0}`;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      group.add(mesh);
    }
  }
  return group;
}

/**
 * The far terrain's material: the hero ground's grass and base rock (same tiles: 4 m
 * grass, ~7 m rock, a 36 m macro patina), blended by the per-vertex rockness, lit
 * like the hero plane; the canopy shell is applied over it by the caller
 * (canopy-shell.js applyCanopyShell). An SSS material so the shell's crowns can carry the
 * impostors' translucency, and the far trees' (FarLitSSSMaterial) so they take the sun as
 * the far trees do.
 */
export function farTerrainMaterial({ grass, grassNormal, rock, rockNormal }) {
  for (const t of [grass, grassNormal, rock, rockNormal]) if (t) t.wrapS = t.wrapT = RepeatWrapping;
  const mat = new FarLitSSSMaterial({ roughness: 1, metalness: 0 });
  mat.name = 'far_terrain';
  const g = attribute('aGround', 'vec2');
  const w = g.x.clamp(0, 1);
  const uvG = positionWorld.xz.div(4);
  const uvR = positionWorld.xz.div(7.27);
  const macro = rock ? texture(rock, positionWorld.xz.div(36.4)).r.mul(0.8).add(0.58) : float(1);
  const grassCol = grass ? texture(grass, uvG).rgb : vec3(0.18, 0.27, 0.1);
  const rockCol = rock ? texture(rock, uvR).rgb.mul(macro) : vec3(0.4);
  mat.colorNode = mix(grassCol, rockCol, w);
  if (grassNormal && rockNormal) mat.normalNode = normalMap(mix(texture(grassNormal, uvG), texture(rockNormal, uvR), w));
  mat.roughnessNode = mix(float(0.88), float(0.8), w);
  return mat;
}

/** Aerial perspective for the horizon world: haze by distance from the camera, thicker low down, a wall at the rim. */
export function horizonHazeFactor({ cameraPosition, radius, density }) {
  const d = positionWorld.sub(cameraPosition).length();
  const lowAir = positionWorld.y.max(0).mul(-0.0011).exp();
  const aerial = float(1).sub(d.mul(density).negate().exp()).mul(mix(float(0.55), float(1), lowAir));
  const rim = positionWorld.xz.length().smoothstep(float(radius * 0.8), float(radius * 0.95));
  return aerial.add(rim).clamp(0, 1);
}
