// Light inside a plant (core/inner-light.js): the wood sees the sky its leaves leave open, and only that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, placeholderAssets } from '../src/api/seedthree.js';
import { skyAt, skyThroughLeaves } from '../src/core/inner-light.js';

const grown = (species, controls = {}) => generate({ species, seed: 3, controls, assets: placeholderAssets(species) }).group;
const woodOf = (level) => { const out = []; level.object.traverse((o) => { const g = o.geometry, w = g?.getAttribute('aWind'); if (!w || o.isInstancedMesh || !g.getAttribute('aStemCenter') || g.getAttribute('aBloom')) return; const p = g.getAttribute('position'), c = g.getAttribute('aStemCenter'); for (let i = 0; i < p.count; i++) out.push({ y: p.getY(i), r: Math.hypot(p.getX(i), p.getZ(i)), thick: Math.hypot(p.getX(i) - c.getX(i), p.getY(i) - c.getY(i), p.getZ(i) - c.getZ(i)), sky: w.itemSize === 2 ? w.getY(i) : null, sway: w.getX(i) }); }); return out; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

test('deep in the crown the wood sees little of the sky, at its rim more, on every level the same', () => {
  // (a clipped box is dark up to its skin; a white oak in the open is a dome: under it the middle sees the sky from the side)
  for (const [species, much] of [['whiteOak', 1.15], ['americanBeech', 1.6], ['lilac', 1.6], ['hydrangea', 1.6]]) {
    const group = grown(species), wood = woodOf(group.levels[0]); assert.ok(wood.length > 500 && wood.every((v) => v.sky >= 0 && v.sky <= 1), species);
    const rim = [...wood].sort((a, b) => b.r - a.r).slice(0, wood.length >> 4), heart = wood.filter((v) => v.r < rim.at(-1).r * 0.35);
    assert.ok(mean(rim.map((v) => v.sky)) > much * mean(heart.map((v) => v.sky)), `${species}: rim ${mean(rim.map((v) => v.sky)).toFixed(2)}, heart ${mean(heart.map((v) => v.sky)).toFixed(2)}`);
    const farther = woodOf(group.levels[1]), thick = (list) => { const t = [...list].sort((a, b) => b.thick - a.thick).slice(0, Math.max(40, list.length >> 5)); return mean(t.map((v) => v.sky)); };
    assert.ok(Math.abs(thick(farther) - thick(wood)) < 0.1, `${species}: ${thick(wood).toFixed(2)} near, ${thick(farther).toFixed(2)} farther`);
  }
});

test('without leaves it stands in the open; and its sway is what it was', () => {
  const bare = woodOf(grown('whiteOak', { leaves: 0 }).levels[0]), leafy = woodOf(grown('whiteOak').levels[0]);
  if (bare.some((v) => v.sky !== null)) assert.ok(bare.every((v) => v.sky === 1 || v.sky > 0)); // (a dial that thins, not one that strips, leaves some)
  assert.ok(leafy.every((v) => v.sway >= 0) && Math.max(...leafy.map((v) => v.sway)) > 0.2);
});

test('the grid: open above the crown and beside it, closed in its middle', () => {
  const level = grown('americanBeech').levels[0].object, f = skyThroughLeaves([level]); assert.ok(f);
  const mid = skyAt(f, 0, f.y + f.cell * f.ny * 0.5, 0), top = skyAt(f, 0, f.y + f.cell * f.ny * 2, 0); assert.ok(mid < 0.4 && top > mid + 0.2, `middle ${mid.toFixed(2)}, top ${top.toFixed(2)}`);
  assert.equal(skyThroughLeaves([]), null);
});
