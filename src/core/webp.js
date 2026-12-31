// WebP pictures whose colours count where they are transparent, for the web pack (png.js says why they do; this is a tenth of the size).
//
// A browser writes WebP from a canvas, and a canvas forgets the colour under a transparent texel. So the colour goes through one
// canvas as an opaque picture, lossy, the alpha through another as a grey one, without loss, and the two are put together: a WebP
// file keeps them apart anyway, the colour as a VP8 stream and the alpha as a chunk of its own.

import { hasCanvas2D } from './coverage-mips.js';

const tag = (b, i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
/** The chunks of a WebP file: { 'VP8 ': bytes, ... }; null if it is none. */
function chunksOf(file) {
  if (tag(file, 0) !== 'RIFF' || tag(file, 8) !== 'WEBP') return null;
  const out = {}, view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  for (let i = 12; i + 8 <= file.length;) { const size = view.getUint32(i + 4, true); out[tag(file, i)] ??= file.subarray(i + 8, i + 8 + size); i += 8 + size + (size & 1); }
  return out;
}

/**
 * One WebP file out of two: the colour of `colour` (lossy) and, as its alpha, the green of `alpha` (lossless). null if they are not of these kinds.
 * An alpha chunk holds what a lossless file holds after the five bytes that say its size.
 */
export function webpWithAlpha(colour, alpha, width, height) {
  const lossy = chunksOf(colour)?.['VP8 '], grey = chunksOf(alpha)?.VP8L;
  if (!lossy || !grey) return null;
  const list = [['VP8X', new Uint8Array(10)], ['ALPH', new Uint8Array(grey.length - 4)], ['VP8 ', lossy]], size = list.reduce((s, [, d]) => s + 8 + d.length + (d.length & 1), 4), out = new Uint8Array(8 + size), view = new DataView(out.buffer);
  const head = new DataView(list[0][1].buffer); head.setUint8(0, 0x10); // (it has an alpha)
  for (const [at, v] of [[4, width - 1], [7, height - 1]]) { head.setUint16(at, v & 0xffff, true); head.setUint8(at + 2, v >> 16); }
  list[1][1][0] = 1; list[1][1].set(grey.subarray(5), 1); // (1: packed as a lossless picture is, nothing filtered)
  const say = (i, text) => { for (let k = 0; k < 4; k++) out[i + k] = text.charCodeAt(k); };
  say(0, 'RIFF'); view.setUint32(4, size, true); say(8, 'WEBP');
  let at = 12; for (const [name, data] of list) { say(at, name); view.setUint32(at + 4, data.length, true); out.set(data, at + 8); at += 8 + data.length + (data.length & 1); }
  return out;
}

async function throughCanvas(data, width, height, quality) {
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality });
  return blob.type === 'image/webp' ? new Uint8Array(await blob.arrayBuffer()) : null;
}

/** In Node and Deno: the package sharp, which this repository's `npm install` brings; null where it is not there. */
let packaged = null;
const findSharp = () => (packaged ??= (async () => { const node = 'node:module', here = '../../package.json'; return (await import(/* @vite-ignore */ node)).createRequire(new URL(here, import.meta.url))('sharp'); })().catch(() => null));
async function throughSharp(data, width, height, quality) {
  const sharp = await findSharp(); if (!sharp) return null;
  return new Uint8Array(await sharp(data, { raw: { width, height, channels: 4 } }).webp({ quality: Math.round(quality * 100), alphaQuality: 100, exact: true }).toBuffer()); // (exact: the colour under clear texels too)
}

/**
 * RGBA8 pixels, rows from the top, as a WebP file; null where nothing writes one (some browsers; Node and Deno without sharp).
 * @param {{ data: Uint8Array|Uint8ClampedArray, width: number, height: number }} image
 * @param {{ quality?: number }} [how]  0 to 1, of the colour; the alpha is kept as it is
 */
export async function encodeWebP({ data, width, height }, { quality = 0.86 } = {}) {
  if (!hasCanvas2D()) return throughSharp(data, width, height, quality);
  const colour = new Uint8ClampedArray(data), alpha = new Uint8ClampedArray(data.length); let clear = false;
  for (let i = 0; i < data.length; i += 4) { const a = data[i + 3]; if (a < 255) clear = true; alpha[i] = alpha[i + 1] = alpha[i + 2] = a; alpha[i + 3] = colour[i + 3] = 255; }
  const file = await throughCanvas(colour, width, height, Math.min(0.99, quality));
  if (!file || !clear) return file;
  const grey = await throughCanvas(alpha, width, height, 1); // (at a quality of 1 a browser that can writes it without loss)
  return grey && webpWithAlpha(file, grey, width, height);
}
