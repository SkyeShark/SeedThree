// Mushrooms on the trunk of a living tree (src/core/guests.js): any tree, any of the four kinds, on its bark and nowhere else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three/webgpu';
import { generate, placeholderAssets, SPECIES } from '../src/api/seedthree.js';
import { buildTree } from '../src/core/tree.js';
import { GUESTS } from '../src/species/guests.js';

const meshOf = (level) => { let m = null; level.object.traverse((o) => { if (/_guests$/.test(o.name)) m = o; }); return m; }, tris = (m) => (m ? m.geometry.index.count / 3 : 0);
const grow = (species, controls, seed = 1) => generate({ species, seed, controls }).group;

test('every tree has the dials, and nothing grows on it unasked', () => {
  const trees = Object.entries(SPECIES).filter(([, s]) => s.controls?.some((d) => d.key === 'guest')); assert.ok(trees.length > 30, `${trees.length} trees`);
  for (const key of ['whiteOak', 'pine', 'paperBirch']) assert.equal(meshOf(grow(key, {}).levels[0]), null);
  assert.ok(!SPECIES.flyAgaric.controls.some((d) => d.key === 'guest') && !SPECIES.saguaro.controls.some((d) => d.key === 'guest'));
});

test('they sit on the bark of its trunk, within reach of a hand, at every level in the same places', () => {
  for (const species of ['whiteOak', 'americanBeech', 'pine']) { const { stems } = buildTree(SPECIES[species], 1, placeholderAssets(species)); for (let kind = 1; kind < GUESTS.length; kind++) {
    const group = grow(species, { guest: kind, guestAmount: 24 }), meshes = group.levels.map(meshOf).slice(0, 3), boxes = meshes.map((m) => new Box3().setFromBufferAttribute(m.geometry.attributes.position)); assert.ok(meshes.every(Boolean), `${species} ${kind}`);
    assert.ok(tris(meshes[0]) > tris(meshes[1]) * 2 && tris(meshes[1]) > tris(meshes[2]) * 1.5, meshes.map(tris).join()); assert.ok(boxes[0].min.y > -0.1 && boxes[0].max.y < 3, `${species} ${kind}: ${boxes[0].min.y} to ${boxes[0].max.y}`);
    for (const b of boxes.slice(1)) assert.ok(b.min.distanceTo(boxes[0].min) < 0.12 && b.max.distanceTo(boxes[0].max) < 0.12, `${species} ${kind}: a level has them elsewhere`);
    // none hangs in the air: some of every one lies in the wood, or no farther from it than a bracket is thick
    const trunk = stems.filter((s) => s.level === 0).reduce((a, s) => (!a || s.radii[0] > a.radii[0] ? s : a), null), P = meshes[0].geometry.attributes.position, p = new Vector3(), away = (q) => { let best = Infinity; for (let i = 1; i < trunk.points.length; i++) { const a = trunk.points[i - 1], b = trunk.points[i]; if (q.y < Math.min(a.y, b.y) - 0.05 || q.y > Math.max(a.y, b.y) + 0.05) continue; const t = Math.min(1, Math.max(0, (q.y - a.y) / Math.max(1e-6, b.y - a.y))), r = trunk.radii[i - 1] + (trunk.radii[i] - trunk.radii[i - 1]) * t; best = Math.min(best, Math.hypot(q.x - a.x - (b.x - a.x) * t, q.z - a.z - (b.z - a.z) * t) / r); } return best; };
    let within = 0; for (let i = 0; i < P.count; i++) if (away(p.fromBufferAttribute(P, i)) < 1.6) within++; assert.ok(within > P.count * 0.1, `${species} ${kind}: ${within} of ${P.count} corners near the wood`);
  } }
});

test('its dials say how many and how old; every seed has them elsewhere', () => {
  const count = (controls, seed) => tris(meshOf(grow('whiteOak', { guest: 1, ...controls }, seed).levels[0])); assert.ok(count({ guestAmount: 80 }) > count({ guestAmount: 20 }) * 2.5);
  const high = (growth) => new Box3().setFromBufferAttribute(meshOf(grow('whiteOak', { guest: 3, guestAmount: 1, guestGrowth: growth }).levels[0]).geometry.attributes.position).getSize(new Vector3()).length(); assert.ok(high(1) > high(0.25) * 1.8, `${high(1)} and ${high(0.25)}`);
  const at = (seed) => new Box3().setFromBufferAttribute(meshOf(grow('whiteOak', { guest: 2, guestAmount: 12 }, seed).levels[0]).geometry.attributes.position).min.toArray().map((v) => v.toFixed(2)).join(); assert.equal(new Set([1, 2, 3, 4].map(at)).size, 4);
});
