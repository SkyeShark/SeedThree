// A small tile of noise in three dimensions, for materials that would otherwise work their noise out at every pixel: one look
// into it costs a picture's lookup, where eight Perlin octaves cost the card hundreds of steps and the browser seconds to compile.

import { Data3DTexture, LinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three/webgpu';
import { dot, texture3D, vec3 } from 'three/tsl';

const N = 48, CELLS = 4, RANGE = 1.6;                      // texels and cells of the coarsest octave along an edge; the largest value held
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10), mix = (a, b, t) => a + (b - a) * t;

// Perlin's gradient noise that repeats after `period` cells.
function perlin(x, y, z, period, seed) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k, u = smooth(fx), v = smooth(fy), w = smooth(fz);
  const slope = (a, b, c) => {
    let h = Math.imul((i + a) % period + 37, 0x27d4eb2d) ^ Math.imul((j + b) % period + 11, 0x165667b1) ^ Math.imul((k + c) % period + seed * 101, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = (h ^ (h >>> 13)) & 15;
    const dx = fx - a, dy = fy - b, dz = fz - c, p = h < 8 ? dx : dy, q = h < 4 ? dy : h === 12 || h === 14 ? dx : dz;
    return (h & 1 ? -p : p) + (h & 2 ? -q : q);
  };
  return mix(mix(mix(slope(0, 0, 0), slope(1, 0, 0), u), mix(slope(0, 1, 0), slope(1, 1, 0), u), v), mix(mix(slope(0, 0, 1), slope(1, 0, 1), u), mix(slope(0, 1, 1), slope(1, 1, 1), u), v), w);
}

let tile = null;
function volume() {
  if (tile) return tile;
  const data = new Uint8Array(N * N * N * 4), step = CELLS / N;
  for (let k = 0, at = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * step, y = j * step, z = k * step, octaves = (seed) => perlin(x, y, z, CELLS, seed) + perlin(2 * x, 2 * y, 2 * z, 2 * CELLS, seed + 1) / 2 + perlin(4 * x, 4 * y, 4 * z, 4 * CELLS, seed + 2) / 4;
    for (const v of [octaves(1), octaves(4), perlin(x, y, z, CELLS, 7), perlin(x, y, z, CELLS, 8)]) data[at++] = Math.max(0, Math.min(255, Math.round((v / RANGE * 0.5 + 0.5) * 255)));
  }
  tile = new Data3DTexture(data, N, N, N);
  tile.format = RGBAFormat; tile.type = UnsignedByteType; tile.minFilter = tile.magFilter = LinearFilter; tile.wrapS = tile.wrapT = tile.wrapR = RepeatWrapping; tile.unpackAlignment = 1; tile.needsUpdate = true;
  return tile;
}

/**
 * Four noises about 0 at a place `p` given in cells (metres x cells a metre), a TSL vec4: x and y of three octaves, z and w of
 * one. The tile repeats after four cells; it is laid askew, so that no two places above or beside each other repeat.
 */
export function noises(p) {
  const at = vec3(p).toVar();
  return texture3D(volume(), vec3(dot(at, vec3(0.7071, 0.5417, -0.4545)), dot(at, vec3(-0.3536, 0.8340, 0.4236)), dot(at, vec3(0.6124, -0.1050, 0.7835))).div(CELLS), 0).sub(0.5).mul(2 * RANGE);
}
