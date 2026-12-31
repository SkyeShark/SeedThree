// The island (core/island.js and what is built on it): dry and level round the plant for every seed, nothing that grows or lies there in the water, light enough for a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSync, readSync, closeSync } from 'node:fs';
import { Color, Matrix4, Texture, Vector3 } from 'three/webgpu';
import { buildCayPlants } from '../src/core/cay-plants.js';
import { buildGrass } from '../src/core/grass.js';
import { DEEP, LEVEL, MAP_SIDE, SEA, islandMap, makeIslandSampler } from '../src/core/island.js';
import { buildIslandGround, strandLineAt } from '../src/core/island-ground.js';
import { ISLAND_PICTURES, buildIslandScene, tuftsOn } from '../src/core/island-scene.js';
import { skyTable } from '../src/core/open-sky.js';
import { Rng } from '../src/core/rng.js';
import { NET } from '../src/core/sea.js';
import { buildStrand } from '../src/core/strand.js';
import { waterSheets } from '../src/core/water-sheets.js';

const SEEDS = Array.from({ length: 40 }, (_, i) => 1 + i * 7), round = (r, n = 72) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 2 * Math.PI) * r, Math.sin((i / n) * 2 * Math.PI) * r]);
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) }; // (the sun's glow is painted on a canvas: environment.js)
const picture = () => { const t = new Texture(); t.image = { width: 8, height: 8, data: new Uint8Array(256).fill(200) }; return t; };

test('round the plant the ground is dry and level, on every island', () => {
  for (const seed of SEEDS) {
    const s = makeIslandSampler(seed); assert.equal(s.sea, SEA); assert.equal(s.flatR, LEVEL);
    for (const r of [0, 5, 10, LEVEL]) for (const [x, z] of round(r)) { assert.ok(Math.abs(s.heightAt(x, z)) < 1e-9, `seed ${seed}: level at ${r} m`); assert.ok(s.shoreAt(x, z) > 9, `seed ${seed}: ${s.shoreAt(x, z).toFixed(1)} m from the water, ${r} m from the plant`); }
  }
});

test('an island: sea all round it, a beach that falls evenly into it, a lagoon one can stand in, deep water beyond the reef', () => {
  for (const seed of SEEDS.slice(0, 12)) {
    const s = makeIslandSampler(seed);
    for (const [x, z] of round(s.R + 25)) assert.ok(s.shoreAt(x, z) < 0, `seed ${seed}: water at ${s.R + 25} m`);
    for (const [ux, uz] of round(1, 24)) {
      let was = 0, steepest = 0, shore = null; // (outward from the plant)
      for (let r = 0; r <= 300; r += 0.5) { const h = s.heightAt(ux * r, uz * r), d = s.shoreAt(ux * r, uz * r); if (r && d > -100) steepest = Math.max(steepest, Math.abs(h - was) / 0.5); if (shore === null && d <= 0) { shore = r; assert.ok(Math.abs(h - SEA) < 0.15, `seed ${seed}: the water's edge lies at the sea's level, not ${h.toFixed(2)}`); } was = h; }
      assert.ok(steepest < 0.6, `seed ${seed}: no step in it, the steepest place falls ${steepest.toFixed(2)} m a metre`); assert.ok(was < SEA - 8, `seed ${seed}: deep at 300 m (${was.toFixed(1)})`);
      const out = [ux * (shore + 45), uz * (shore + 45)], w = s.heightAt(...out); assert.ok(s.shoreAt(...out) > -25 || (w < SEA - 0.4 && w > SEA - 5), `seed ${seed}: a lagoon of ${(SEA - w).toFixed(1)} m`); // (nearer to a spit it is shallower)
    }
    // behind the plant, as one sees it first, lies the water
    const x = -Math.cos(s.view), z = -Math.sin(s.view); let r = 0; while (s.shoreAt(x * r, z * r) > 0) r += 1; assert.ok(r < 75, `seed ${seed}: ${r} m to the lagoon behind the plant`);
  }
});

test('one seed, one island; another seed, another one', () => {
  const area = (s) => { let n = 0; for (let x = -160; x < 160; x += 4) for (let z = -160; z < 160; z += 4) if (s.shoreAt(x, z) > 0) n++; return n * 16; }, all = SEEDS.slice(0, 10).map((seed) => makeIslandSampler(seed));
  for (const s of all) assert.ok(area(s) > 7000 && area(s) < 17000, `seed ${s.seed}: ${area(s)} square metres`);
  assert.deepEqual(round(60).map(([x, z]) => makeIslandSampler(5).shoreAt(x, z)), round(60).map(([x, z]) => makeIslandSampler(5).shoreAt(x, z)));
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) { const apart = round(55).map(([x, z]) => Math.abs(a.shoreAt(x, z) - b.shoreAt(x, z))); assert.ok(Math.max(...apart) > 4, `seeds ${a.seed} and ${b.seed} have the same shore`); }
});

test('the plant\'s companions stand on dry land, apart, and leave the first view free', () => {
  for (const seed of SEEDS) for (const [inner, apart, room] of [[20, 3.4, 3.5], [3, 1, 7], [38, 6, 3.5]]) {
    const s = makeIslandSampler(seed), out = s.places(new Rng(`forest:${seed}`), 64, { inner, apart, room }); assert.ok(out.length >= 12, `seed ${seed}: only ${out.length} companions`);
    for (const [i, { x, z, lean }] of out.entries()) {
      assert.ok(s.shoreAt(x, z) > room, `seed ${seed}: one stands ${s.shoreAt(x, z).toFixed(1)} m from the water`); assert.ok(Math.hypot(x, z) >= inner); assert.ok(s.plantable(x, z, room));
      if (lean !== null) { const e = 2; assert.ok(s.shoreAt(x + Math.cos(lean) * e, z + Math.sin(lean) * e) < s.shoreAt(x, z), 'it leans toward the water'); }
      for (const q of out.slice(0, i)) assert.ok(Math.hypot(q.x - x, q.z - z) >= apart * 0.2);
    }
  }
});

test('nothing that grows or was washed up lies in the water, nor in the air', () => {
  const wood = picture(), m = new Matrix4(), p = new Vector3();
  for (const seed of [1, 8, 23]) for (const small of [false, true]) {
    const sampler = makeIslandSampler(seed), maps = { albedo: picture() }, parts = { green: buildCayPlants({ sampler, seed, maps, small }), tufts: buildGrass({ sampler: tuftsOn(sampler), seed, maps: { fresh: picture() }, count: 600, straw: 0.5 }), washed: buildStrand({ sampler, seed, wood: { albedo: wood } }) };
    for (const [name, group] of Object.entries(parts)) {
      let n = 0; assert.ok(group, name); group.updateMatrixWorld(true);
      group.traverse((o) => { if (!o.isInstancedMesh) return; for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m); p.setFromMatrixPosition(m.premultiply(o.matrixWorld)); const off = p.y - sampler.heightAt(p.x, p.z); n++;
        assert.ok(sampler.shoreAt(p.x, p.z) > 0.3, `seed ${seed}, ${name}: ${sampler.shoreAt(p.x, p.z).toFixed(1)} m from the water`); assert.ok(Math.abs(off) < 0.35, `seed ${seed}, ${name}: ${off.toFixed(2)} m off the ground`);
      } });
      assert.ok(n > 50, `seed ${seed}: ${n} pieces of ${name}`);
    }
  }
  // the line of the last tide lies above what the waves reach, and below the bushes
  for (let k = 0; k < 400; k++) { const d = strandLineAt(k * 3.7, k * -2.3); assert.ok(d > 4 && d < 7.6); }
});

test('the map the shaders read says what the sampler says', () => {
  const s = makeIslandSampler(3), { data, size, side } = islandMap(s, 512); assert.equal(side, MAP_SIDE);
  let n = 0; for (let j = 3; j < size; j += 17) for (let i = 5; i < size; i += 17) {
    const x = ((i + 0.5) / size) * side - side / 2, z = ((j + 0.5) / size) * side - side / 2, k = (j * size + i) * 4; if (data[k] <= DEEP) continue; n++;
    assert.ok(Math.abs(data[k] + SEA - Math.max(SEA + DEEP, s.heightAt(x, z))) < 1e-4); assert.ok(Math.abs(data[k + 1] - s.shoreAt(x, z)) < 1e-4); for (const v of [data[k + 2], data[k + 3]]) assert.ok(v >= 0 && v <= 1);
  }
  assert.ok(n > 300, `${n} places`); assert.ok(data.every(Number.isFinite));
});

test('ground and sea together: two draw calls, less than 80,000 triangles, no picture above 2048', () => {
  const pictures = Object.fromEntries(Object.keys(ISLAND_PICTURES).map((k) => [k, picture()])), lamp = { color: new Color(1, 0.95, 0.88), intensity: 3 };
  for (const seed of [1, 4, 9]) {
    const { terrain, sea, group, openLight, fog, follow } = buildIslandScene({ seed, sunDirection: new Vector3(0.5, 0.5, 0.6).normalize(), lamp, pictures }), n = [terrain, sea].map((o) => o.geometry.index.count / 3); assert.ok(n[0] + n[1] < 80000, `seed ${seed}: ${n}`);
    let meshes = 0; group.traverse((o) => { if (o.isMesh) meshes++; }); assert.ok(meshes <= 4, `${meshes} meshes: ground, sea, sky and clouds`);
    for (const c of [openLight.sky, openLight.ground, fog]) assert.ok(c.r > 0 && c.g > 0 && c.b > 0); assert.ok(fog.b > fog.r, 'a blue haze');
    const noon = openLight.sky.clone(); follow(new Vector3(0.99, 0.12, 0).normalize()); assert.ok(openLight.sky.r / openLight.sky.b > noon.r / noon.b, 'a low sun has the warmer sky');
  }
  for (const [file] of Object.values(ISLAND_PICTURES)) { const f = openSync(new URL(`../assets/ground/${file}`, import.meta.url)), b = Buffer.alloc(24); readSync(f, b); closeSync(f); assert.ok(b.readUInt32BE(16) <= 2048 && b.readUInt32BE(20) <= 2048, `${file}: ${b.readUInt32BE(16)} x ${b.readUInt32BE(20)}`); }
});

test('the sky: worked out for every height of the sun, blue above, paler at the horizon, brightest round the sun', () => {
  for (const el of [-2, 0, 3, 12, 32, 60, 90]) assert.ok(skyTable((el * Math.PI) / 180).every((v) => Number.isFinite(v) && v >= 0), `the sun at ${el} degrees`);
  const t = skyTable((32 * Math.PI) / 180), W = 64, H = t.length / 4 / W, at = (i, j) => [0, 1, 2].map((q) => t[(j * W + i) * 4 + q]), light = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, top = at(40, H - 1), low = at(40, 6);
  assert.ok(top[2] > 2 * top[0], 'blue above'); assert.ok(low[2] / low[0] < top[2] / top[0], 'paler at the horizon'); assert.ok(light(at(0, 36)) > 2 * light(at(W - 1, 36)), 'brighter toward the sun');
});

test('the sheets the water is laid of go on into themselves, and the net of light takes and gives nothing', () => {
  for (const [name, t] of Object.entries(waterSheets())) {
    const { data, width: w, height: h } = t.image, ch = data.length / (w * h), v = (x, y, c) => data[(((y + h) % h) * w + ((x + w) % w)) * ch + c]; let seam = 0, inside = 0;
    for (let y = 0; y < h; y++) for (let c = 0; c < ch; c++) { seam += Math.abs(v(w - 1, y, c) - v(0, y, c)); inside += Math.abs(v(w >> 1, y, c) - v((w >> 1) - 1, y, c)); }
    assert.ok(seam < 2.2 * inside + 1e-6, `${name}: its left and right edges do not meet (${(seam / inside).toFixed(1)} times a step inside)`);
  }
  // two sheets over one another, the second turned about (sea.js netOfLight)
  const { data, width: w } = waterSheets().net.image, at = (x, y, c) => data[(y * w + x) * 4 + c] / 255, mean = (f) => { let s = 0, n = 0; for (let y = 0; y < w; y += 3) for (let x = 0; x < w; x += 3) { s += f(x, y, (y * 7 + 90) % w, (x * 5 + 131) % w); n++; } return s / n; };
  const sharp = mean((x, y, u, v) => Math.min(at(x, y, 0), at(u, v, 0))) * NET.sharp + NET.floor, soft = [1, 2].map((c) => mean((x, y, u, v) => at(x, y, c) + at(u, v, c)) * NET.soft);
  for (const v of [sharp, ...soft]) assert.ok(Math.abs(v - 1) < 0.06, `the floor under the net is ${v.toFixed(2)} times as light as without it`);
});
