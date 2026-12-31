// A low island of coral sand in a lagoon: its form.
//
// The plant stands at the origin on ground of height 0, dry and level for LEVEL metres round it, as in every surrounding. So the sea lies below 0 (SEA), not the island above it.
//
// One seed, one island. Its body is a crescent: discs along a bent line, widest in the middle, running out into a sand spit at either end, its shore made uneven by noise. How far a place lies from the
// water's edge (`shoreAt`, metres, negative in the water) decides nearly everything else: the beach that falls gently into the lagoon, the lagoon's depth, the ring of reef where the swell breaks, the
// slope beyond it, and where something may grow.
//
// All of it is written once into a map (islandMap): height above the sea, metres from the shore, cover, surf. The ground (island-ground.js) and the sea (sea.js) read it pixel by pixel, so the
// water's edge is as fine as the map and not a row of triangles.

import { Rng } from './rng.js';

export const SEA = -1.6;    // m: the sea's level; the plant's own ground is 0
export const LEVEL = 15;    // m: dry and level round the plant
export const MAP_SIDE = 640; // m of ground the map covers, the origin in its middle
export const DEEP = -26;    // m: how far below the sea the map ends (beyond it no light comes back from the bottom)

const VIEW = 51;             // degrees round the plant: where the app's camera stands at first
const RAD = Math.PI / 180, RAD_BACK = 180 / Math.PI, clamp01 = (t) => Math.min(1, Math.max(0, t)), smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); }, between = (a, b, t) => smooth((t - a) / (b - a)), mix = (a, b, t) => a + (b - a) * t;

/** Gradient noise over a lattice of 256 x 256 directions, about -1 to 1; `size`: metres from one lattice point to the next; `k`: another sheet of it. */
export function sheets(seed) {
  const rng = new Rng(`island noise:${seed}`), n = 256, gx = new Float32Array(n * n), gz = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) { const a = rng.next() * Math.PI * 2; gx[i] = Math.cos(a) * 1.55; gz[i] = Math.sin(a) * 1.55; }
  return (x, z, size, k = 0) => {
    const u = x / size + 37.31 * k + 128, v = z / size + 71.77 * k + 128, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, i0 = i & 255, i1 = (i + 1) & 255, j0 = (j & 255) * 256, j1 = ((j + 1) & 255) * 256;
    const a = gx[j0 + i0] * f + gz[j0 + i0] * g, b = gx[j0 + i1] * (f - 1) + gz[j0 + i1] * g, c = gx[j1 + i0] * f + gz[j1 + i0] * (g - 1), d = gx[j1 + i1] * (f - 1) + gz[j1 + i1] * (g - 1);
    const p = f * f * f * (f * (f * 6 - 15) + 10), q = g * g * g * (g * (g * 6 - 15) + 10);
    return (a + (b - a) * p) * (1 - q) + (c + (d - c) * p) * q;
  };
}

/** The island's body for a seed: { discs: [x, z, r] along its bent line, facing: the way (radians) its bay opens, ... }. */
function bodyOf(seed) {
  const rng = new Rng(`island:${seed}`);
  // the bay opens away from where the app's camera stands at first, so that beach and lagoon lie behind the plant
  const facing = (VIEW + 180 + rng.vary(0, 30)) * RAD, nx = Math.cos(facing), nz = Math.sin(facing), ax = -nz, az = nx;
  const half = rng.range(74, 92), bend = rng.range(16, 34), wide = rng.range(33.5, 39), slide = rng.vary(0, 14), across = rng.range(-6, 2), waist = rng.range(0, 6.28), discs = [];
  const at = (along, over, r) => discs.push([ax * along + nx * over, az * along + nz * over, r]);
  const line = (t) => [half * t + slide, bend * t * t + across], girth = (t) => wide * (1 - 0.64 * Math.abs(t) ** 2.3) * (1 + 0.06 * Math.sin(3.4 * t + waist));
  for (let i = -30; i <= 30; i++) { const t = i / 30, [a, o] = line(t); at(a, o, girth(t)); }
  // a spit at either end, seldom two of the same length: it goes on from the body, turns a little and sinks into the water
  const longer = rng.chance(0.5) ? 1 : -1;
  for (const end of [-1, 1]) {
    let [a, o] = line(end), way = Math.atan2(2 * bend, half * end); const long = end === longer ? rng.range(40, 66) : rng.range(14, 32), turn = rng.range(-10, 42) * RAD * end, r0 = girth(end), step = 2.5, n = Math.ceil(long / step);
    for (let i = 1; i <= n; i++) { const t = i / n; way += turn / n; a += Math.cos(way) * step; o += Math.sin(way) * step; at(a, o, mix(r0, -2.5, t ** 0.8)); }
  }
  return { discs, facing };
}

/**
 * The island of a seed, as everything that stands on it asks for it (the same words as environment.js makeHeightSampler, and more):
 *   heightAt(x, z)     m; 0 round the plant, SEA at the water's edge, the lagoon's floor below it
 *   shoreAt(x, z)      m from the water's edge, negative in the water
 *   greenAt, litterAt  0..1: how much low green and how many fallen leaves cover the ground there
 *   rocknessAt         0..1: how little grass finds there (the word grass.js asks by)
 *   plantable(x, z)    whether a companion of the plant may stand there: dry, and as far from the water as `room` says
 */
export function makeIslandSampler(seed) {
  const noise = sheets(seed), { discs, facing } = bodyOf(seed), n = discs.length;
  // metres into the nearest disc; the narrow ends are less ragged than the body
  const X = Float64Array.from(discs, (d) => d[0]), Z = Float64Array.from(discs, (d) => d[1]), G = Float64Array.from(discs, (d) => d[2]);
  const shoreAt = (x, z) => {
    let best = -1e9, at = 0;
    for (let i = 0; i < n; i++) { const dx = x - X[i], dz = z - Z[i], d = G[i] - Math.sqrt(dx * dx + dz * dz); if (d > best) { best = d; at = i; } }
    const ragged = Math.min(1, Math.max(0.3, G[at] / 16)) * Math.min(1, 1.4 - Math.min(1, Math.max(0, best / 30))), fine = 1 - smooth((-best - 26) / 22); // (far out nobody follows the shore's small bends)
    return best + ragged * (3.3 * noise(x, z, 41, 1) + (fine > 0 ? fine * (1.5 * noise(x, z, 16, 2) + 0.4 * noise(x, z, 6, 3)) : 0));
  };
  /** How far the reef's outer edge lies from the shore there (m), and how whole it is (0 in a pass through it). */
  const reefAt = (x, z) => ({ from: 116 + 17 * noise(x, z, 95, 4) + 5 * noise(x, z, 30, 5), whole: between(-0.62, -0.3, noise(x, z, 88, 6)) });

  const landHeight = (d, x, z) => {
    const inner = smooth((d - 7) / 11);
    return 1.28 * (1 - Math.exp(-d / 9.5)) + 0.34 * smooth((d - 8) / 17) + 0.15 * Math.exp(-(((d - 10.5) / 3.4) ** 2)) * (0.6 + 0.8 * noise(x, z, 27, 7)) + inner * (0.27 * noise(x, z, 23, 8) + 0.1 * noise(x, z, 9, 9));
  };
  const seaDepth = (w, x, z, { from, whole } = reefAt(x, z)) => { // m below the surface, w metres out from the shore
    const lagoon = 1.15 * (1 - Math.exp(-w / 8.5)) + 1.95 * smooth((w - 9) / 62) + smooth(w / 26) * (0.42 * noise(x, z, 34, 10) + 0.16 * noise(x, z, 12, 11));
    const out = w - from, top = Math.exp(-((out < 0 ? out / 27 : out / 9) ** 2)) * (0.25 + 0.75 * whole);
    return (top > 0.01 ? mix(lagoon, 0.64 + 0.14 * noise(x, z, 9, 12), top) : lagoon) + (out > -4 ? 7 * smooth((out + 4) / 26) + 19 * smooth((out - 8) / 95) : 0);
  };
  const above = (d, x, z, reef) => (d > 0 ? landHeight(d, x, z) : -seaDepth(-d, x, z, reef)); // m above the sea
  const heightAt = (x, z) => {
    const r = Math.hypot(x, z); if (r <= LEVEL) return 0;
    const h = SEA + above(shoreAt(x, z), x, z); return r < LEVEL + 13 ? h * smooth((r - LEVEL) / 13) : h;
  };

  // ---- what covers the ground ----
  const greenAt = (x, z, d = shoreAt(x, z)) => { // low green in ragged patches, none on the beach, thin right round the plant
    if (d < 7) return 0;
    const n1 = noise(x, z, 19, 13), n2 = noise(x, z, 7, 14), n3 = noise(x, z, 2.6, 15);
    return between(0.42, 0.86, 0.55 * smooth((d - 8) / 20) + 0.36 * n1 + 0.22 * n2 + 0.1 * n3 + 0.2);
  };
  const litterAt = (x, z, d = shoreAt(x, z)) => (d < 6 ? 0 : between(0.3, 0.85, 0.42 * smooth((d - 7) / 16) + 0.34 * noise(x, z, 14, 16) + 0.24 * noise(x, z, 4.5, 17) + 0.16));
  /** Sea grass and what grows on the reef, 0..1; none on the first metres of sand. (The single coral heads: islandMap.) */
  const coverAt = (x, z, w, { from, whole } = reefAt(x, z)) => {
    const out = w - from; if (w < 12 || out > 46) return 0; // (or too deep to see)
    const near = smooth((out + 62) / 44); let v = 0;
    if (near < 1) { const bed = noise(x, z, 63, 22); if (bed > -0.2) v = 0.72 * between(0.36, 0.62, bed + 0.35 * noise(x, z, 21, 23) + 0.2 * noise(x, z, 8, 24)) * smooth((w - 26) / 20) * (1 - near); } // (a bed of sea grass, soft and thin)
    // the reef flat: combed by the current into streaks across its edge, brown and closed at the edge itself
    if (out > -66) { const along = Math.atan2(z, x) * 170, comb = 0.62 * noise(along, w * 0.17, 4.6, 25) + 0.45 * noise(along, w * 0.3, 2.2, 26) + 0.4 * noise(x, z, 15, 27); v = Math.max(v, between(0.34, 0.95, comb + 0.95 * smooth((out + 44) / 40) + 0.1) * smooth((out + 66) / 22) * smooth((46 - out) / 34) * (0.35 + 0.65 * whole)); }
    return v;
  };
  /** The lagoon's coral heads, [x, z, r]: round, one here and there in the sand, in companies near the reef. */
  const coralHeads = () => {
    const rng = new Rng(`coral:${seed}`), out = [];
    for (const [cell, least, most, few, more, atReef, first] of [[19, 1.1, 4.2, 0.16, 0.55, 0, 20], [7.5, 0.5, 1.7, 0.05, 0.4, 0.35, 24]]) for (let j = -Math.ceil(260 / cell); j * cell < 260; j++) for (let i = -Math.ceil(260 / cell); i * cell < 260; i++) {
      const x = (i + rng.next()) * cell, z = (j + rng.next()) * cell, luck = rng.next(), r = least + (most - least) * rng.next() ** 2.4, w = -shoreAt(x, z); if (w < first) continue;
      const off = w - reefAt(x, z).from; if (off > 30) continue;
      const company = between(0.05, 0.5, noise(x, z, 44, 20) + 0.25 * noise(x, z, 17, 21)); if (luck < (few + more * company + atReef * smooth((off + 62) / 44)) * smooth((w - first) / 18)) out.push([x, z, r]);
    }
    return out;
  };
  const surfAt = (x, z, w, { from, whole } = reefAt(x, z)) => { // how high the swell breaks on the reef: most where the wind drives it on
    const out = w - from; if (out < -62 || out > 40) return 0;
    const r = Math.hypot(x, z) || 1, windward = 0.42 + 0.58 * between(-0.6, 0.5, (-x * 0.849 - z * 0.529) / r);
    return whole * windward * smooth((out + 62) / 50) * smooth((40 - out) / 34);
  };
  /** The way to the water from a place on land (radians, atan2(z, x)). */
  const seaward = (x, z, e = 1.5) => Math.atan2(shoreAt(x, z - e) - shoreAt(x, z + e), shoreAt(x - e, z) - shoreAt(x + e, z));
  const plantable = (x, z, room = 4) => shoreAt(x, z) > room;
  /**
   * Where the plant's companions stand: on land, `room` metres from the water, `inner` from the plant and `apart` from one another, most of them in loose groups; none before the eye that sees the island for
   * the first time. As many as find room.
   * @returns {{ x, z, lean: number|null }[]}  lean: the way to the water, for those that stand at the beach
   */
  const places = (rng, count, { inner = 20, apart = 4, room = 4 } = {}) => {
    const out = [], groups = [], view = VIEW * RAD, free = (x, z) => {
      const r = Math.hypot(x, z); if (r < inner || !plantable(x, z, room)) return false;
      let off = Math.abs(Math.atan2(z, x) - view); if (off > Math.PI) off = 2 * Math.PI - off; if (off * RAD_BACK < 34 && r < 70) return false;
      return out.every((q) => Math.hypot(q.x - x, q.z - z) >= apart * (0.75 + 0.5 * noise(x, z, 9, 30)));
    };
    const anywhere = () => { for (let t = 0; t < 400; t++) { const x = rng.range(-130, 130), z = rng.range(-130, 130); if (plantable(x, z, room)) return [x, z]; } return [0, 0]; };
    for (let g = 0; g < Math.max(3, Math.round(count / 6)); g++) groups.push([...anywhere(), apart * rng.range(1.2, 3.2)]);
    for (let tries = 0; out.length < count && tries < count * 220; tries++) {
      const [gx, gz, wide] = groups[Math.floor(rng.next() * groups.length)], a = rng.next() * 2 * Math.PI, r = wide * Math.sqrt(-2 * Math.log(1 - rng.next())), [x, z] = rng.next() < 0.7 ? [gx + Math.cos(a) * r, gz + Math.sin(a) * r] : anywhere();
      if (free(x, z)) out.push({ x, z, lean: shoreAt(x, z) < 15 ? seaward(x, z) : null });
    }
    return out;
  };
  return {
    seed, sea: SEA, facing, view: VIEW * RAD, R: 135, flatR: LEVEL, hillH: 1.6,
    heightAt, shoreAt, reefAt, above, greenAt, litterAt, coverAt, coralHeads, surfAt, seaward, plantable, places, noise,
    rocknessAt: (x, z) => 1 - greenAt(x, z), meadowAt: (x, z) => (shoreAt(x, z) > 9 ? 1 : 0),
  };
}

/** Everything the shaders ask about a place, in one picture: height above the sea (m), metres from the shore, cover (green on land, sea grass and coral in the water), litter on land and surf in the water. */
export function islandMap(sampler, size = 1024) {
  const data = new Float32Array(size * size * 4), cell = MAP_SIDE / size, block = 16;
  for (let bj = 0; bj < size; bj += block) for (let bi = 0; bi < size; bi += block) {
    // beyond the reef's foot there is only deep water: whole blocks of it are filled in one go
    const mx = (bi + block / 2) * cell - MAP_SIDE / 2, mz = (bj + block / 2) * cell - MAP_SIDE / 2, off = -sampler.shoreAt(mx, mz), deep = off > 80 && off - sampler.reefAt(mx, mz).from > 82 + block * cell;
    for (let j = bj; j < bj + block; j++) for (let i = bi, k = (j * size + i) * 4; i < bi + block; i++, k += 4) {
      if (deep) { data[k] = DEEP; data[k + 1] = -off; continue; }
      const x = (i + 0.5) * cell - MAP_SIDE / 2, z = (j + 0.5) * cell - MAP_SIDE / 2, d = sampler.shoreAt(x, z), dry = d > 0, reef = dry ? null : sampler.reefAt(x, z);
      data[k] = Math.max(DEEP, dry && Math.hypot(x, z) < LEVEL + 13 ? sampler.heightAt(x, z) - SEA : sampler.above(d, x, z, reef)); data[k + 1] = d;
      data[k + 2] = dry ? sampler.greenAt(x, z, d) : sampler.coverAt(x, z, -d, reef); data[k + 3] = dry ? sampler.litterAt(x, z, d) : sampler.surfAt(x, z, -d, reef);
    }
  }
  // each coral head laid on once: soft of rim, a little out of round
  for (const [x, z, r] of sampler.coralHeads()) {
    const reach = 1.8 * r, col = (v) => (v + MAP_SIDE / 2) / cell - 0.5, i0 = Math.max(0, Math.ceil(col(x - reach))), i1 = Math.min(size - 1, Math.floor(col(x + reach))), j0 = Math.max(0, Math.ceil(col(z - reach))), j1 = Math.min(size - 1, Math.floor(col(z + reach)));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = (i + 0.5) * cell - MAP_SIDE / 2, Z = (j + 0.5) * cell - MAP_SIDE / 2, off = Math.hypot(X - x, Z - z) - 0.55 * r * sampler.noise(X, Z, 1.1 * r + 0.4, 40), k = (j * size + i) * 4 + 2; data[k] = Math.max(data[k], 1 - smooth((off - 0.6 * r) / (0.75 * r)));
    }
  }
  return { data, size, side: MAP_SIDE };
}
