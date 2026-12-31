import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { generate } from '../src/api/seedthree.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';
import { silverMaple } from '../src/species/silver-maple.js';

const root = fileURLToPath(new URL('../', import.meta.url));

test('silver maple is registered, its leaves from free photographs, its bark from a free scan', () => {
  assert.equal(SPECIES.silverMaple, silverMaple);
  for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/silver_maple_atlas_${map}.png`), map);
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/silver_maple_${map}.png`), map);
  for (const piece of ['single_a', 'single_b', 'bark']) {
    const recipe = JSON.parse(readFileSync(`${root}scripts/texture/recipes/silver_maple_${piece}.json`, 'utf8'));
    assert.equal(recipe.species, 'Acer saccharinum', piece);
    assert.equal((recipe.scan ?? recipe.source).license, 'CC0', piece); // (the bark is a measured one)
  }
});

test('its short trunk divides low into steep leaders that share one round crown', () => {
  for (const seed of [1, 2, 5, 9]) {
    const { stems, params } = generateSkeleton(silverMaple.params, new Rng(`${silverMaple.name}:${seed}`)), leaders = stems.filter((s) => s.role === 'trunkLeader'), limbs = stems.filter((s) => s.level === 1);
    const top = Math.max(...leaders.map((s) => s.points.at(-1).y)), wide = params.length[1] * top / 0.97;
    assert.equal(leaders.length, 3); assert.ok(leaders[0].points[0].y < top * 0.25, 'forks low');
    for (const s of [...leaders, ...limbs]) { const end = s.points.at(-1); assert.ok(Math.hypot(end.x, end.z) < wide * 1.25, `seed ${seed}: ${Math.hypot(end.x, end.z).toFixed(1)} m out`); }
    const reach = (from, to) => Math.max(...limbs.map((s) => s.points.at(-1)).filter((p) => p.y >= from * top && p.y < to * top).map((p) => Math.hypot(p.x, p.z)));
    assert.ok(reach(0.85, 1.1) < reach(0.3, 0.7) * 0.92, `seed ${seed}: closed above`);
    const { stats } = generate({ species: 'silverMaple', seed }), { heightMeters, widthMeters, depthMeters } = stats.summary;
    assert.ok(heightMeters > 16 && heightMeters < 28 && Math.max(widthMeters, depthMeters) > heightMeters * 0.7, `${heightMeters} x ${widthMeters} m`);
    assert.ok(stats.summary.lod0Triangles > 30000 && stats.summary.lod0Triangles < 90000, `${stats.summary.lod0Triangles} triangles`);
  }
});
