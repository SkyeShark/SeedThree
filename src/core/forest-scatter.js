// Forest scatter for the horizon forest: where every tree of a biome's species mix
// stands, the canopy field the far canopy shell is raised and painted from, and
// the distance bands the trees are drawn in. Pure typed-array math (no three.js,
// no GPU), so the app, the headless API and the Node tests share one definition.
//
// THE SCATTER. A jittered grid (cell = `spacing` m): cell (i, j) holds at most one
// tree, at its centre moved up to 46 % of a cell each way, planted when the cell's
// hash falls under the forest cover there (`coverAt`: stands, clearings, slope),
// so stands thin out toward their edges instead of stopping on a line. The
// species is drawn from the mix's weights, re-weighted by one patch noise per
// species (species grow in stands); scale, yaw and a RANK (uniform in [0, 1)) are
// further hashes of the same cell. Every tree is a pure function of (seed, i, j).
// Trees are kept per square tile, rank-sorted inside each tile, so a tile's sparse
// subset (rank < keep) is a prefix of it.
//
// THE CANOPY FIELD (canopyField). A grid over the whole world built FROM those
// trees: per cell, the crown area of the trees standing in it (splatted
// bilinearly) gives the canopy coverage, their area-weighted crown tops the
// canopy height, and each species' area its share of the cell. Past the
// scatter's extent the same cover and species functions give the expected values.
// The shell reads this field, so its edges are the instanced forest's edges.
//
// THE BANDS, per tree, by its distance d from the view camera (bandState is the
// CPU twin of the impostor shader's band logic, impostor-material.js):
//   d < the species' switch    its LOD2 mesh, which stays out to switch x (1 + nearFade)
//                              while the impostor grows in over it
//   .. sparseStart             its impostor
//   sparseStart .. sparseEnd   the trees with rank < sparseKeep stay and widen to
//                              keep the canopy closed; every other tree leaves at
//                              its own distance in the band (dissolving over
//                              +-dissolve m, its texels leaving one by one)
//   fadeStart .. fadeEnd       the survivors leave one by one, while
//   shellStart .. shellEnd     the ground under forest rises to the canopy height
//                              and wears the crowns-from-above texture
// (the band layout follows vuyp/horizon-drive, MIT: a sparse subset kept between
// 700 and 900 m that widens, a far fade, a canopy that rises over 0.82-1.12 of
// the tree range.)

export const STRIDE = 8; // x, y, z, scale, yaw, species, rank, crown top (m above the base)

/** Default bands (metres from the view camera). See the header. */
export const FOREST_BANDS = Object.freeze({
  // past each species' switch the impostor grows in (opaque, from its densest texels outward,
  // thinned to the LOD2 tree's density and easing back to LOD0's) over this share of the switch
  // distance while the LOD2 tree is still drawn: the step between the two becomes a gradient
  nearFade: 0.25,
  sparseStart: 550, sparseEnd: 850, sparseKeep: 0.32, dissolve: 14,
  growWidth: 0.75, growHeight: 0.1,
  fadeStart: 1500, fadeEnd: 1850, fadeDissolve: 25,
  shellStart: 1350, shellEnd: 2050,
});

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const fract = (x) => x - Math.floor(x);
const lerp = (a, b, t) => a + (b - a) * t;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Integer hash of a cell and a stream -> [0, 1). */
export function hashCell(i, j, k) {
  let h = Math.imul(i | 0, 0x8da6b343) ^ Math.imul(j | 0, 0xd8163841) ^ Math.imul(k | 0, 0xcb1ab31f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// value noise for the species stands (smooth, [0, 1])
function vnoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hashCell(ix, iz, seed), b = hashCell(ix + 1, iz, seed);
  const c = hashCell(ix, iz + 1, seed), d = hashCell(ix + 1, iz + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

/**
 * Each species' share at (x, z): the mix weights re-weighted by one patch noise
 * per species, so a species dominates its own stands. Writes `out` (sums to 1).
 */
export function speciesShares(x, z, weights, seed, patchScale, out) {
  let sum = 0;
  for (let k = 0; k < weights.length; k++) {
    const px = x / patchScale + k * 17.3, pz = z / patchScale - k * 9.1;
    const n = 0.65 * vnoise(px, pz, seed + 101 + k * 13) + 0.35 * vnoise(px * 2.1 + 5.2, pz * 2.1 - 1.3, seed + 107 + k * 13);
    const w = weights[k] * Math.exp(3 * (n - 0.5));
    out[k] = w; sum += w;
  }
  for (let k = 0; k < weights.length; k++) out[k] /= sum || 1;
  return out;
}

/** The jittered-grid spacing for a mix: crowns about 1.5 radii apart (a closed canopy, little overlap). */
export function mixSpacing(species, scaleRange = [0.75, 1.15], factor = 1.5) {
  let r = 0, w = 0;
  for (const s of species) { r += s.weight * s.crownRadius; w += s.weight; }
  const meanScale = (scaleRange[0] + scaleRange[1]) / 2;
  return Math.max(3, factor * (r / (w || 1)) * meanScale);
}

/**
 * Plant a forest.
 * @param {object} o
 * @param {number} [o.seed=1]
 * @param {Array<{weight:number, crownRadius:number, height:number}>} o.species  the mix (index = species id)
 * @param {(x:number, z:number) => number} o.coverAt   forest cover [0, 1]: the chance a cell holds a tree
 * @param {(x:number, z:number) => number} o.heightAt  the ground the tree stands on (the rendered surface)
 * @param {number} [o.spacing]   jittered-grid cell (m); default mixSpacing(species)
 * @param {number} o.extent      half-size of the square planted (m)
 * @param {number} [o.tileSize=128]
 * @param {number[]} [o.scaleRange=[0.75, 1.15]]
 * @param {number} [o.patchScale=260]  size of the species stands (m)
 * @param {number} [o.sink=0.25]  how far each base sits below the ground, times the scale
 * @returns {{ spacing, extent, tileSize, tilesPerSide, tiles: Array<{x0:number, z0:number, count:number, data:Float32Array}>,
 *   data: Float32Array, count: number, perSpecies: number[], ms: number }}
 */
export function scatterForest(o) {
  const t0 = now();
  const seed = (o.seed ?? 1) | 0;
  const species = o.species;
  const weights = species.map((s) => s.weight);
  const scaleRange = o.scaleRange ?? [0.75, 1.15];
  const spacing = o.spacing ?? mixSpacing(species, scaleRange);
  const extent = o.extent;
  const tileSize = o.tileSize ?? 128;
  const patchScale = o.patchScale ?? 260;
  const sink = o.sink ?? 0.25;
  const n = Math.ceil(extent / spacing);
  const tilesPerSide = Math.ceil((2 * extent) / tileSize);
  const streams = [1, 2, 3, 4, 5, 6, 7].map((k) => seed * 8 + k);
  let cap = 1 << 16;
  let buf = new Float32Array(cap * STRIDE);
  let tileOf = new Int32Array(cap);
  let count = 0;
  const share = new Float64Array(species.length);
  const perSpecies = new Array(species.length).fill(0);
  for (let j = -n; j < n; j++) {
    for (let i = -n; i < n; i++) {
      const h0 = hashCell(i, j, streams[0]);
      const x = (i + 0.5 + (hashCell(i, j, streams[1]) - 0.5) * 0.92) * spacing;
      const z = (j + 0.5 + (hashCell(i, j, streams[2]) - 0.5) * 0.92) * spacing;
      if (x <= -extent || x >= extent || z <= -extent || z >= extent) continue;
      if (h0 >= coverOrZero(o.coverAt, x, z)) continue;
      speciesShares(x, z, weights, seed, patchScale, share);
      let pick = hashCell(i, j, streams[3]), k = 0;
      for (; k < species.length - 1; k++) { pick -= share[k]; if (pick < 0) break; }
      const s = lerp(scaleRange[0], scaleRange[1], hashCell(i, j, streams[4]));
      if (count === cap) {
        cap *= 2;
        const nb = new Float32Array(cap * STRIDE); nb.set(buf); buf = nb;
        const nt = new Int32Array(cap); nt.set(tileOf); tileOf = nt;
      }
      const p = count * STRIDE;
      buf[p] = x;
      buf[p + 1] = o.heightAt(x, z) - sink * s;
      buf[p + 2] = z;
      buf[p + 3] = s;
      buf[p + 4] = hashCell(i, j, streams[5]) * Math.PI * 2;
      buf[p + 5] = k;
      buf[p + 6] = hashCell(i, j, streams[6]);
      buf[p + 7] = species[k].height * s;
      const ti = Math.min(tilesPerSide - 1, Math.floor((x + extent) / tileSize));
      const tj = Math.min(tilesPerSide - 1, Math.floor((z + extent) / tileSize));
      tileOf[count] = tj * tilesPerSide + ti;
      perSpecies[k]++;
      count++;
    }
  }
  // counting sort by tile, then rank order inside each tile
  const tileCount = new Int32Array(tilesPerSide * tilesPerSide + 1);
  for (let t = 0; t < count; t++) tileCount[tileOf[t] + 1]++;
  for (let t = 1; t < tileCount.length; t++) tileCount[t] += tileCount[t - 1];
  const order = new Int32Array(count);
  const fill = tileCount.slice(0, -1);
  for (let t = 0; t < count; t++) order[fill[tileOf[t]]++] = t;
  const data = new Float32Array(count * STRIDE);
  const tiles = [];
  for (let t = 0; t < tilesPerSide * tilesPerSide; t++) {
    const a = tileCount[t], b = tileCount[t + 1];
    const idx = Array.from(order.subarray(a, b)).sort((u, v) => buf[u * STRIDE + 6] - buf[v * STRIDE + 6]);
    for (let q = 0; q < idx.length; q++) data.set(buf.subarray(idx[q] * STRIDE, idx[q] * STRIDE + STRIDE), (a + q) * STRIDE);
    tiles.push({
      x0: -extent + (t % tilesPerSide) * tileSize, z0: -extent + Math.floor(t / tilesPerSide) * tileSize, size: tileSize,
      count: b - a, offset: a, data: data.subarray(a * STRIDE, b * STRIDE),
    });
  }
  return { spacing, extent, tileSize, tilesPerSide, tiles, data, count, perSpecies, scaleRange, patchScale, seed, ms: now() - t0 };
}

function coverOrZero(coverAt, x, z) {
  const c = coverAt(x, z);
  return c > 0 ? c : 0;
}

/**
 * The canopy field: a world-wide grid (cell `cellSize` m, centred on the origin,
 * `size` cells a side) of canopy coverage, height and species shares, built from
 * the scattered trees (bilinear splat of each crown's area) and, outside the
 * scatter's square, from the expected values of the same cover and species
 * functions. RGBA8 out:
 *   a: R coverage (1 - exp(-1.6 x crown area / cell area)), G mean crown top / heightScale, B, A = 0, 255
 *   b: RGBA the first four species' shares of the cell's crown area
 * @param {ReturnType<typeof scatterForest>} scatter
 * @param {Array<{weight, crownRadius, height}>} species
 * @param {object} o  { worldExtent, cellSize=16, coverAt, heightScale=48 }
 */
export function canopyField(scatter, species, o) {
  const t0 = now();
  const cell = o.cellSize ?? 16;
  const size = Math.ceil((2 * o.worldExtent) / cell);
  const half = (size * cell) / 2;
  const heightScale = o.heightScale ?? 48;
  const nk = Math.min(4, species.length);
  const area = new Float32Array(size * size);
  const top = new Float32Array(size * size);
  const sp = new Float32Array(size * size * 4);
  const d = scatter.data;
  for (let t = 0; t < scatter.count; t++) {
    const p = t * STRIDE;
    const k = d[p + 5] | 0;
    const r = species[k].crownRadius * d[p + 3];
    const a = Math.PI * r * r;
    const gx = (d[p] + half) / cell - 0.5, gz = (d[p + 2] + half) / cell - 0.5;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    for (let q = 0; q < 4; q++) {
      const cx = ix + (q & 1), cz = iz + (q >> 1);
      if (cx < 0 || cz < 0 || cx >= size || cz >= size) continue;
      const w = a * ((q & 1) ? fx : 1 - fx) * ((q >> 1) ? fz : 1 - fz);
      const c = cz * size + cx;
      area[c] += w; top[c] += w * d[p + 7];
      if (k < 4) sp[c * 4 + k] += w;
    }
  }
  // outside the scatter (and one cell short of its edge, where the splat thins):
  // the expected crown area of a cell, the mean crown top and the stand shares
  const weights = species.map((s) => s.weight);
  const sr = scatter.scaleRange ?? [0.75, 1.15];
  const es2 = (sr[1] ** 3 - sr[0] ** 3) / (3 * (sr[1] - sr[0])); // E[s^2]
  const es = (sr[0] + sr[1]) / 2;
  const inner = scatter.extent - scatter.spacing - cell;
  const share = new Float64Array(species.length);
  const perTree = cell * cell / (scatter.spacing * scatter.spacing);
  for (let cz = 0; cz < size; cz++) {
    const z = (cz + 0.5) * cell - half;
    for (let cx = 0; cx < size; cx++) {
      const x = (cx + 0.5) * cell - half;
      if (Math.abs(x) < inner && Math.abs(z) < inner) continue;
      const cover = o.coverAt ? Math.max(0, o.coverAt(x, z)) : 0;
      if (cover <= 0) continue;
      speciesShares(x, z, weights, scatter.seed ?? 1, scatter.patchScale ?? 260, share);
      const c = cz * size + cx;
      let ar = 0, tp = 0;
      for (let k = 0; k < species.length; k++) {
        const ak = cover * perTree * share[k] * Math.PI * species[k].crownRadius ** 2 * es2;
        ar += ak; tp += ak * species[k].height * es;
        if (k < 4) sp[c * 4 + k] = ak;
      }
      area[c] = ar; top[c] = tp;
    }
  }
  const a8 = new Uint8Array(size * size * 4);
  const b8 = new Uint8Array(size * size * 4);
  const cellArea = cell * cell;
  let covered = 0;
  for (let c = 0; c < size * size; c++) {
    const ar = area[c];
    const cov = 1 - Math.exp(-1.6 * ar / cellArea);
    a8[c * 4] = Math.round(255 * cov);
    a8[c * 4 + 1] = ar > 0 ? Math.min(255, Math.round((255 * top[c]) / ar / heightScale)) : 0;
    a8[c * 4 + 3] = 255;
    if (cov > 0.5) covered++;
    for (let k = 0; k < nk; k++) b8[c * 4 + k] = ar > 0 ? Math.round((255 * sp[c * 4 + k]) / ar) : (k === 0 ? 255 : 0);
  }
  return { size, cellSize: cell, half, heightScale, a: a8, b: b8, coveredShare: covered / (size * size), ms: now() - t0 };
}

/** Bilinear read of the field's coverage [0, 1] and canopy height (m) at (x, z), as the shell's shader reads it. */
export function sampleField(field, x, z) {
  const g = (v) => (v + field.half) / field.cellSize - 0.5;
  const gx = Math.min(field.size - 1.001, Math.max(0, g(x))), gz = Math.min(field.size - 1.001, Math.max(0, g(z)));
  const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
  const at = (cx, cz, ch) => field.a[(cz * field.size + cx) * 4 + ch] / 255;
  const bl = (ch) => lerp(lerp(at(ix, iz, ch), at(ix + 1, iz, ch), fx), lerp(at(ix, iz + 1, ch), at(ix + 1, iz + 1, ch), fx), fz);
  return { coverage: bl(0), height: bl(1) * field.heightScale };
}

/**
 * The CPU twin of the impostor shader's bands: is a tree of this rank drawn at
 * distance d as an impostor (show: the share of its texels kept in the far dissolves),
 * how far it has grown in past its species' switch (nearIn: the grow-in's ramp, opaque),
 * and how much wider / taller (its survivors widen in the sparse band). nearDist: the switch.
 * @returns {{ show: number, nearIn: number, growW: number, growH: number }}
 */
export function bandState(d, rank, b = FOREST_BANDS, nearDist = 0) {
  const thin = smoothstep(b.sparseStart, b.sparseEnd, d);
  const nearIn = nearDist > 0 ? smoothstep(nearDist, nearDist * (1 + b.nearFade), d) : 1;
  let show = nearIn > 0 ? 1 : 0, growW = 1, growH = 1;
  if (rank < b.sparseKeep) {
    growW = 1 + b.growWidth * thin;
    growH = 1 + b.growHeight * thin;
  } else {
    const gone = lerp(b.sparseStart, b.sparseEnd, fract(rank * 91.73));
    show *= 1 - smoothstep(gone - b.dissolve, gone + b.dissolve, d);
  }
  const last = lerp(b.fadeStart, b.fadeEnd - b.fadeDissolve, fract(rank * 37.17));
  show *= 1 - smoothstep(last - b.fadeDissolve, last + b.fadeDissolve, d);
  return { show, nearIn, growW, growH };
}

/** How far out any tree can still be drawn (the rebin's reach). */
export const bandReach = (b = FOREST_BANDS) => b.fadeEnd + b.fadeDissolve;

/**
 * Which trees of a tile go to which bucket, for a camera at `cam` ([x, y, z]): the
 * near trees (d < nearDist[species], the caller adds the fade window) and the impostor trees the shader may draw
 * (tiles wholly past the sparse band contribute only their survivors, a prefix).
 * `margin` covers the camera's travel before the next rebin.
 * Calls near(t) / far(t) with the tree's index into scatter.data.
 */
export function partitionTile(tile, cam, nearDist, b, margin, near, far) {
  const dx = Math.max(tile.x0 - cam[0], 0, cam[0] - (tile.x0 + tile.size));
  const dz = Math.max(tile.z0 - cam[2], 0, cam[2] - (tile.z0 + tile.size));
  const minD = Math.hypot(dx, dz);
  if (minD > bandReach(b) + margin) return 0;
  const sparseOnly = minD > b.sparseEnd + b.dissolve + margin;
  const d = tile.data;
  let n = 0;
  for (let q = 0; q < tile.count; q++) {
    const p = q * STRIDE;
    if (sparseOnly && d[p + 6] >= b.sparseKeep) break; // rank-sorted: the rest are gone here
    const ddx = d[p] - cam[0], ddy = d[p + 1] - cam[1], ddz = d[p + 2] - cam[2];
    const dist = Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz);
    if (dist < nearDist[d[p + 5] | 0]) near(tile.offset + q);
    else far(tile.offset + q);
    n++;
  }
  return n;
}
