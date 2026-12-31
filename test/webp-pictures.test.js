// The built page's pictures as lossless WebP (scripts/build/webp-pictures.mjs): the same pixels, those under a leaf's transparent rim among them, and every mention of a file changed with its name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { asWebp, webpPictures } from '../scripts/build/webp-pictures.mjs';

const at = (p) => new URL(`../assets/${p}`, import.meta.url), raw = (b) => sharp(b).ensureAlpha().raw().toBuffer();

test('a leaf sheet keeps every pixel, the hidden ones too', async () => {
  const png = readFileSync(at('leaves/maidenhair_fern_leaflets_albedo.png')), webp = await asWebp(png, sharp); assert.ok(webp && webp.length < png.length * 0.95, `${png.length} -> ${webp?.length}`); const a = await raw(png), b = await raw(webp); assert.ok(a.equals(b));
  let hidden = 0; for (let i = 0; i < a.length; i += 4) if (a[i + 3] === 0 && a[i] + a[i + 1] + a[i + 2] > 0) hidden++; assert.ok(hidden > 1000, 'the sheet has colour under its transparent texels');
});

test('the bundle: renamed files, and every mention of them', async () => {
  const png = readFileSync(at('leaves/maidenhair_fern_leaflets_albedo.png')), tiny = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#fff' } }).png().toBuffer();
  const bundle = { 'assets/fern-abcd1234.png': { type: 'asset', fileName: 'assets/fern-abcd1234.png', source: png }, 'assets/dot-abcd1234.png': { type: 'asset', fileName: 'assets/dot-abcd1234.png', source: tiny }, 'assets/index-xyzw9876.js': { type: 'chunk', fileName: 'assets/index-xyzw9876.js', code: 'a("/x/assets/fern-abcd1234.png","fern.png","/x/assets/dot-abcd1234.png")' }, 'index.html': { type: 'asset', fileName: 'index.html', source: '<link href="/x/assets/fern-abcd1234.png">' } };
  const plugin = webpPictures({ threads: 1 }), out = []; await plugin.generateBundle.call({ emitFile: (f) => { out.push(f); }, info() {} }, {}, bundle);
  const names = [...Object.keys(bundle), ...out.map((f) => f.fileName)], code = bundle['assets/index-xyzw9876.js'].code; assert.ok(names.includes('assets/fern-abcd1234.webp') && !names.includes('assets/fern-abcd1234.png')); assert.match(code, /fern-abcd1234\.webp/); assert.match(code, /"fern\.png"/); assert.match(bundle['index.html'].source, /fern-abcd1234\.webp/);
  for (const m of code.matchAll(/assets\/([\w.-]+)"/g)) assert.ok(names.includes(`assets/${m[1]}`), m[1]);
});
