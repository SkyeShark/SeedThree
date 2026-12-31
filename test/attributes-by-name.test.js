// three.js tells attribute nodes apart by their names alone: who asks for one a second time, under another type, gets what the first one asked for, and nobody says a word. (So the wood of every tree
// once took the weight of its sway for its share of the sky.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

/** Read under two types on purpose: by the type the geometry at hand has (aWind: wind.js, leaf-light.js), or in materials that never meet (aBlade: a blade of grass, a yucca's leaf). */
const KNOWN = ['aWind', 'aBlade'];

test('every attribute is read under one type', () => {
  const root = new URL('../src/', import.meta.url), types = new Map();
  for (const f of readdirSync(root, { recursive: true })) if (String(f).endsWith('.js')) for (const [, name, type] of readFileSync(new URL(String(f).replaceAll('\\', '/'), root), 'utf8').matchAll(/\battribute\(\s*'(\w+)'\s*,\s*'(\w+)'\s*\)/g)) (types.get(name) ?? types.set(name, new Set()).get(name)).add(type);
  assert.ok(types.size > 15); assert.deepEqual([...types].filter(([name, t]) => t.size > 1 && !KNOWN.includes(name)).map(([name, t]) => `${name}: ${[...t].join(', ')}`), []);
});
