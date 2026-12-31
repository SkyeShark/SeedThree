// The README names every species there is, and says how many.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SPECIES } from '../src/species/index.js';

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const word = (n) => (n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10) - 2] + (n % 10 ? `-${ONES[n % 10]}` : '') : `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${word(n % 100)}` : ''}`);

test('the README names every species there is, and says how many', () => {
  const text = readFileSync(new URL('../README.md', import.meta.url), 'utf8').toLowerCase(), all = Object.values(SPECIES), mushrooms = all.filter((s) => s.params?.bed).length, list = text.split(/\r?\n/).filter((l) => /^ {2}- \*(temperate|desert|island|mushrooms):\*/.test(l)).join(' ');
  assert.deepEqual(all.map((s) => s.name.replace(/ \(.*\)/, '').toLowerCase()).filter((n) => !list.includes(n)), []);
  for (const at of ['status:', '- **']) { const said = text.split(/\r?\n/).find((l) => l.includes(at) && l.includes('mushrooms')); assert.ok(said?.includes(`${word(all.length - mushrooms)} plants`), `${all.length - mushrooms} plants, but: ${said}`); assert.ok(said.includes(`${word(mushrooms)} mushrooms`), `${mushrooms} mushrooms`); }
});

test('... each on the line of the biome it lives in', () => {
  const lines = Object.fromEntries([...readFileSync(new URL('../README.md', import.meta.url), 'utf8').toLowerCase().matchAll(/^ {2}- \*(temperate|desert|island|mushrooms):\*(.*)$/gm)].map(([, key, text]) => [key, text]));
  for (const s of Object.values(SPECIES)) { const home = s.params?.bed ? 'mushrooms' : s.biome ?? 'temperate'; assert.ok(lines[home]?.includes(s.name.replace(/ \(.*\)/, '').toLowerCase()), `${s.name} lives in: ${home}`); }
});
