// The pictures that water is drawn from, worked out when they are first asked for (some 0.2 s, once a page) instead of shipped: waves, the net of light on a shallow bottom, foam. All go on into themselves at
// their edges.
//
// WAVES. A patch of sea is a sum of waves of many lengths and ways. The sheet holds the slopes of such a sum over two octaves of length (a 6th to a 22nd of the sheet), all running the same way give or take
// 40 degrees, as complex numbers: red and green the slopes along x and z, blue and alpha the same waves a quarter of a length further on. Turned through one another by a single angle (waveSlope) the crests
// run on; moved over the ground at half their speed, the groups they stand in follow. So crests rise at the back of a group, run through it and sink at its front, as on the sea, where a picture that is only
// pushed along slides like a carpet. The same sheet laid on three times, each time a quarter as large, gives everything from a swell to a ripple.

import { DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, UnsignedByteType } from 'three/webgpu';
import { Rng } from './rng.js';

export const WAVES_ACROSS = 11.5; // waves of the middling length side by side on the sheet

/** In place: the two-dimensional Fourier sum of n x n complex numbers (n a power of two), sign +1. */
function fourier(re, im, n) {
  const bits = Math.log2(n), back = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), a = new Float64Array(n), b = new Float64Array(n);
  for (let i = 0; i < n; i++) { let r = 0; for (let k = 0; k < bits; k++) if (i & (1 << k)) r |= 1 << (bits - 1 - k); back[i] = r; }
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = Math.sin((2 * Math.PI * i) / n); }
  const line = (start, step) => {
    let some = false; for (let i = 0; i < n; i++) { const j = start + back[i] * step; a[i] = re[j]; b[i] = im[j]; some ||= a[i] !== 0 || b[i] !== 0; }
    if (!some) return;
    for (let half = 1; half < n; half *= 2) for (let s = 0, turn = n / (2 * half); s < n; s += 2 * half) for (let k = 0; k < half; k++) {
      const c = cos[k * turn], d = sin[k * turn], p = s + k, q = p + half, x = a[q] * c - b[q] * d, y = a[q] * d + b[q] * c; a[q] = a[p] - x; b[q] = b[p] - y; a[p] += x; b[p] += y;
    }
    for (let i = 0; i < n; i++) { re[start + i * step] = a[i]; im[start + i * step] = b[i]; }
  };
  for (let y = 0; y < n; y++) line(y * n, 1);
  for (let x = 0; x < n; x++) line(x, n);
}

/** The slopes of one sheet of waves, all running along +x give or take: { sx, sz } complex (each { re, im }), the mean of sx.re^2 + sz.re^2 being 1. */
function waveField(n, seed, { from = 6, to = 22, spread = 7 } = {}) {
  const rng = new Rng(`waves:${seed}`), size = n * n, x = { re: new Float64Array(size), im: new Float64Array(size) }, z = { re: new Float64Array(size), im: new Float64Array(size) }, normal = () => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());
  for (let j = -40; j <= 40; j++) for (let i = 1; i <= 40; i++) {
    const k = Math.hypot(i, j), ways = (i / k) ** spread; // (only what runs forward)
    const edge = (t) => 1 / (1 + Math.exp(-t * 7)), band = edge(Math.log2(k / from)) * edge(Math.log2(to / k)), slope = Math.sqrt(band * ways) / k; // the same steepness in every octave
    if (slope < 1e-4) continue;
    const re = normal() * slope, im = normal() * slope, at = ((j + n) % n) * n + i, X = i / k, Z = j / k; // height a, slope i k a: the way of the wave times a number turned by 90 degrees
    x.re[at] = -im * X; x.im[at] = re * X; z.re[at] = -im * Z; z.im[at] = re * Z;
  }
  fourier(x.re, x.im, n); fourier(z.re, z.im, n);
  let sum = 0; for (let i = 0; i < size; i++) sum += x.re[i] ** 2 + z.re[i] ** 2;
  const f = 1 / Math.sqrt(sum / size); for (const part of [x.re, x.im, z.re, z.im]) for (let i = 0; i < size; i++) part[i] *= f;
  return { sx: x, sz: z };
}

function picture(data, n, type, name) {
  const t = new DataTexture(data, n, n, RGBAFormat, type); t.name = name; t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

function wavePicture(n) {
  const { sx, sz } = waveField(n, 1), half = DataUtils.toHalfFloat, data = new Uint16Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { data[i * 4] = half(sx.re[i]); data[i * 4 + 1] = half(sz.re[i]); data[i * 4 + 2] = half(sx.im[i]); data[i * 4 + 3] = half(sz.im[i]); }
  return picture(data, n, HalfFloatType, 'waves');
}

/**
 * The net of light: rays of the sun, bent by small waves that run every way, and where they meet the bottom, counted. Red: where the net is sharpest; green: on a bottom nearer to the surface than that, broad
 * soft bands; blue: farther from it, blurred. 1 / 5 is the mean.
 */
function netPicture(n) {
  const a = waveField(n, 11, { from: 5, to: 15, spread: 1.2 }), sx = new Float32Array(n * n), sz = new Float32Array(n * n), mask = n - 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const at = j * n + i, turned = i * n + ((j + 211) & mask); sx[at] = a.sx.re[at] + a.sz.im[turned] * 0.9; sz[at] = a.sz.re[at] + a.sx.im[turned] * 0.9; } // (one lot along x, one along z)
  const out = new Uint8Array(n * n * 4), falls = (far, sub) => { // `far`: how far a ray is carried aside by a slope of 1, in pixels
    const sum = new Float32Array(n * n), share = 1 / (sub * sub);
    for (let j = 0; j < n * sub; j++) for (let i = 0; i < n * sub; i++) {
      const u = i / sub, v = j / sub, i0 = Math.floor(u), j0 = Math.floor(v), f = u - i0, g = v - j0, i1 = (i0 + 1) & mask, j1 = ((j0 + 1) & mask) * n, k = j0 * n, w00 = (1 - f) * (1 - g), w10 = f * (1 - g), w01 = (1 - f) * g, w11 = f * g;
      const x = u + (sx[k + i0] * w00 + sx[k + i1] * w10 + sx[j1 + i0] * w01 + sx[j1 + i1] * w11) * far, y = v + (sz[k + i0] * w00 + sz[k + i1] * w10 + sz[j1 + i0] * w01 + sz[j1 + i1] * w11) * far;
      const X = Math.floor(x), Y = Math.floor(y), p = x - X, q = y - Y, a0 = X & mask, b0 = (X + 1) & mask, c = (Y & mask) * n, d = ((Y + 1) & mask) * n;
      sum[c + a0] += (1 - p) * (1 - q) * share; sum[c + b0] += p * (1 - q) * share; sum[d + a0] += (1 - p) * q * share; sum[d + b0] += p * q * share;
    }
    return sum;
  };
  const soft = (s) => { const o = new Float32Array(n * n); for (let j = 0; j < n; j++) { const u = ((j + 1) & mask) * n, k = j * n, d = ((j - 1) & mask) * n; for (let i = 0; i < n; i++) { const r = (i + 1) & mask, l = (i - 1) & mask; o[k + i] = (s[k + i] * 4 + (s[k + r] + s[k + l] + s[u + i] + s[d + i]) * 2 + s[u + r] + s[u + l] + s[d + r] + s[d + l]) / 16; } } return o; };
  for (const [c, sum] of [falls(9, 2), soft(falls(4, 1)), soft(falls(20, 1))].entries()) for (let i = 0; i < n * n; i++) out[i * 4 + c] = Math.min(255, sum[i] * 51);
  return picture(out, n, UnsignedByteType, 'net of light');
}

/**
 * Foam is what is left between holes: round ones of every size packed against one another, the white thick at the knots and thin where two holes nearly touch. Red: such a lace, green a finer one. Both fall off from the
 * knots into the holes, so that a threshold moved over them lets the foam close or, at the thin places first, tear (sea.js foamOf). Blue: soft clouds, every value from 0 to 1 as often as any other.
 */
function foamPicture(n) {
  const out = new Uint8Array(n * n * 4), rng = new Rng('foam');
  const lace = (most, least, tries, c) => {
    const X = new Float32Array(tries), Y = new Float32Array(tries), R = new Float32Array(tries), away = new Float32Array(n * n).fill(1e9), into = new Float32Array(n * n);
    let many = 0;
    for (let t = 0; t < tries; t++) {
      const x = rng.next() * n, y = rng.next() * n; let room = most * (0.35 + 0.65 * rng.next() ** 1.7) * (t < tries * 0.02 ? 1 : 0.55);
      for (let k = 0; k < many && room > least; k++) { // (the way round the edge, where that is shorter)
        let dx = Math.abs(X[k] - x), dy = Math.abs(Y[k] - y); if (dx > n / 2) dx = n - dx; if (dy > n / 2) dy = n - dy; const r = room + R[k];
        if (dx < r && dy < r && dx * dx + dy * dy < r * r) room = Math.sqrt(dx * dx + dy * dy) - R[k];
      }
      if (room > least) { X[many] = x; Y[many] = y; R[many++] = room; }
    }
    for (let k = 0; k < many; k++) { // (a little out of round, each its own way)
      const r = R[k], reach = Math.ceil(r * 1.16 + 6), a = rng.next() * 6.28, c2 = 0.11 * Math.cos(a), s2 = 0.11 * Math.sin(a), x0 = Math.floor(X[k]), y0 = Math.floor(Y[k]);
      for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
        const dd = dx * dx + dy * dy + 1e-6, d = Math.sqrt(dd), edge = r * (1 + (c2 * (dx * dx - dy * dy) + s2 * 2 * dx * dy) / dd), at = ((y0 + dy) & (n - 1)) * n + ((x0 + dx) & (n - 1)), off = d - edge;
        if (off < away[at]) away[at] = off; if (off < 0 && -off / edge > into[at]) into[at] = -off / edge;
      }
    }
    for (let i = 0; i < n * n; i++) out[i * 4 + c] = 255 * (into[i] > 0 ? 0.62 * (1 - into[i]) ** 1.6 : Math.min(1, 0.62 + away[i] * 0.075));
  };
  lace(40, 1.6, 5200, 0); lace(17, 1.3, 7000, 1);
  const re = new Float64Array(n * n), im = new Float64Array(n * n);
  for (let j = -48; j <= 48; j++) for (let i = -48; i <= 48; i++) { const k = Math.hypot(i, j); if (k < 1) continue; const s = k ** -1.55 * Math.exp(-((1.7 / k) ** 2)), at = ((j + n) % n) * n + ((i + n) % n), a = 2 * Math.PI * rng.next(); re[at] = Math.cos(a) * s; im[at] = Math.sin(a) * s; }
  fourier(re, im, n);
  let lo = Infinity, hi = -Infinity; for (const v of re) { if (v < lo) lo = v; if (v > hi) hi = v; } const bins = 4096, sums = new Float64Array(bins + 1), bin = (v) => Math.min(bins - 1, Math.floor(((v - lo) / (hi - lo)) * bins)); for (const v of re) sums[bin(v) + 1]++; for (let i = 0; i < bins; i++) sums[i + 1] += sums[i];
  for (let i = 0; i < n * n; i++) { out[i * 4 + 2] = (255 * (sums[bin(re[i])] + sums[bin(re[i]) + 1])) / 2 / (n * n); out[i * 4 + 3] = 255; }
  return picture(out, n, UnsignedByteType, 'foam');
}

let made = null;
/** { waves, net, foam }: made once, kept for the page's life. */
export const waterSheets = () => (made ??= { waves: wavePicture(512), net: netPicture(512), foam: foamPicture(512) });
