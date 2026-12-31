// The built page carries its pictures as lossless WebP: the same pixels, also those under a leaf's transparent rim, in about four fifths of the PNG's bytes (GitHub Pages takes a gigabyte).
// The repository keeps the PNGs, and whoever loads them by their path (src/api/) sees no difference: this happens in `vite build` alone, after the names of the files have been settled.
//
// What has been turned once is kept by its content in node_modules/.cache/webp-pictures, so that a second build takes seconds.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';

const KEPT = new URL('../../node_modules/.cache/webp-pictures/', import.meta.url);

/** One picture as lossless WebP, or null where the PNG is no larger (or deeper than the 8 bits a WebP holds). */
export async function asWebp(png, sharp) {
  const { depth } = await sharp(png).metadata();
  if (depth !== 'uchar') return null;
  const webp = await sharp(png).webp({ lossless: true, exact: true, effort: 2 }).toBuffer();
  return webp.length < png.length ? webp : null;
}

/** @param {object} [o]  { threads: how many pictures at once (default: as many as there are processors, SEEDTHREE_BUILD_THREADS sets it) } */
export function webpPictures({ threads = Number(process.env.SEEDTHREE_BUILD_THREADS) || availableParallelism() } = {}) {
  return {
    name: 'webp-pictures',
    apply: 'build',
    enforce: 'post',
    async generateBundle(_, bundle) {
      const { default: sharp } = await import('sharp');
      sharp.concurrency(1);
      mkdirSync(KEPT, { recursive: true });
      const pictures = Object.values(bundle).filter((f) => f.type === 'asset' && f.fileName.endsWith('.png')), renamed = new Map();
      let was = 0, now = 0;
      const next = async () => {
        for (let f = pictures.pop(); f; f = pictures.pop()) {
          const png = Buffer.from(f.source), at = new URL(`${createHash('sha256').update(png).digest('hex').slice(0, 32)}.webp`, KEPT);
          let webp = existsSync(at) ? readFileSync(at) : await asWebp(png, sharp);
          if (webp?.length && !existsSync(at)) { const part = new URL(`${at.href}.${process.pid}`); writeFileSync(part, webp); renameSync(part, at); }
          was += png.length; now += webp?.length || png.length;
          if (webp?.length) renamed.set(f.fileName, webp);
        }
      };
      await Promise.all(Array.from({ length: threads }, next));
      for (const [name, webp] of renamed) { delete bundle[name]; this.emitFile({ type: 'asset', fileName: name.replace(/\.png$/, '.webp'), source: webp }); }
      // every mention of such a file, by the name with its hash that it was given
      const names = new Set([...renamed.keys()].map((n) => n.split('/').at(-1))), other = (text) => text.replace(/[\w.-]+\.png/g, (n) => (names.has(n) ? n.replace(/\.png$/, '.webp') : n));
      for (const f of Object.values(bundle)) {
        if (f.type === 'chunk') f.code = other(f.code);
        else if (/\.(js|css|html)$/.test(f.fileName)) f.source = other(String(f.source));
      }
      this.info(`${renamed.size} pictures as WebP: ${(was / 1e6).toFixed(0)} -> ${(now / 1e6).toFixed(0)} MB`);
    },
  };
}
