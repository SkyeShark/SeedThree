import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const code = execSync('git ls-files src', { cwd: root, encoding: 'utf8' }).split('\n').filter((f) => f.endsWith('.js') && existsSync(root + f)).map((f) => readFileSync(root + f, 'utf8')).join('\n');

test('every leaf and bark picture that the page carries is worn by a plant', () => {
  // assets/leaves and assets/bark go into the built page whole; a picture that only serves to make others belongs into assets/leaves/parts
  const idle = new Set();
  for (const folder of ['leaves', 'bark']) for (const f of readdirSync(`${root}assets/${folder}`)) { const name = /^(.*?)_(albedo|normal|roughness|translucency|orm|height)\.png$/.exec(f)?.[1]; if (name && !code.includes(`${name}_`) && !code.includes(`'${name}'`)) idle.add(`${folder}/${name}`); }
  assert.deepEqual([...idle], []);
});

test('no picture in parts/ is one a plant asks for', () => {
  for (const f of readdirSync(`${root}assets/leaves/parts`)) if (f.endsWith('_albedo.png')) assert.ok(!code.includes(`'${f}'`), f);
});

test('the page stays well under a gigabyte', () => {
  let bytes = 0; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) { if (!['parts', 'sources', 'source'].includes(e.name)) walk(`${d}/${e.name}`); } else bytes += statSync(`${d}/${e.name}`).size; };
  walk(`${root}assets`); assert.ok(bytes < 965e6, /* (GitHub Pages takes a gigabyte; as lossless WebP the page would be a fifth smaller) */ `${Math.round(bytes / 1e6)} MB of pictures and models`);
});
