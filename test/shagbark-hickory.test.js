// Shagbark hickory: plates of bark that stand off its trunk, grown from the seed, lying on the wood where they are held and in the bark's own picture as well; a straight trunk under
// stout limbs; leaves of five leaflets at life size; and a year: catkins under half-shut leaves in May, nuts in green husks in September, gold in October, scaly buds in winter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardNodeMaterial, Scene, Triangle, Vector3 } from 'three/webgpu';
import { generate, getSchema, placeholderAssets } from '../src/api/seedthree.js';
import { LOOSE_PLATES, planPlates, plateShapes, plateTriangles } from '../src/core/bark-plates.js';
import { keepFruitForms, prepareFruitGeometry } from '../src/core/fruit.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { shagbarkHickory } from '../src/species/shagbark-hickory.js';
import { SPECIES } from '../src/species/index.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';

const root = fileURLToPath(new URL('../', import.meta.url)), SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [MAY, JUNE, SEPTEMBER, OCTOBER, WINTER] = [0, 1, 2, 3, 4];
const json = (path) => JSON.parse(readFileSync(root + path, 'utf8')), recipe = (piece) => json(`scripts/texture/recipes/shagbark_hickory_${piece}.json`);
const asked = (dials) => applySpeciesControls(shagbarkHickory, { ...controlsFromSpecies(shagbarkHickory), ...dials });
const grown = (seed, dials = {}) => generateSkeleton(asked(dials).params, new Rng(`${shagbarkHickory.name}:${seed}`)).stems;
const plates = (seed, dials = {}) => planPlates(grown(seed, dials), asked(dials).loosePlates, `${shagbarkHickory.name}:${seed}`), flat = (plan) => [...plan.values()].flat();
const cards = (level, name) => { const out = []; level.object.traverse((o) => { if (o.isInstancedMesh && name.test(o.name)) for (let i = 0; i < o.count; i++) out.push({ at: new Vector3().fromArray(o.instanceMatrix.array, i * 16 + 12), up: new Vector3().fromArray(o.instanceMatrix.array, i * 16 + 4) }); }); return out; };
const shoots = (level) => cards(level, /^foliage/), hung = (level) => cards(level, /^fruit$/);

/** The plates in a level's wood: its geometry, and the vertices and triangles that are theirs (aJoin: how much of it is back, its light, -1). */
function standing(level) {
  let g = null; level.object.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.aJoin) g ??= o.geometry; });
  const J = g.attributes.aJoin, I = g.index, own = (i) => J.getZ(i) <= -0.5, triangles = []; for (let i = 0; i < I.count; i += 3) if (own(I.getX(i))) triangles.push([I.getX(i), I.getX(i + 1), I.getX(i + 2)]);
  return { g, J, P: g.attributes.position, triangles, vertices: Array.from({ length: J.count }, (_, i) => i).filter(own) };
}
/** How far a point is from the wood as this level draws it, its plates left out; below 0 within it. */
function woodOf({ g, J, P }) {
  const floors = new Map(), I = g.index, corner = (i) => new Vector3().fromBufferAttribute(P, I.getX(i)), S = 0.4, t = new Triangle(), near = new Vector3(), n = new Vector3();
  for (let i = 0; i < I.count; i += 3) { if (J.getZ(I.getX(i)) <= -0.5) continue; const f = [0, 1, 2].map((k) => corner(i + k)); if (f[0].distanceTo(f[1]) + f[1].distanceTo(f[2]) < 0.05) continue; const y = f.map((v) => v.y); for (let k = Math.floor((Math.min(...y) - 0.15) / S); k <= Math.floor((Math.max(...y) + 0.15) / S); k++) floors.set(k, [...(floors.get(k) ?? []), f]); }
  return (p) => { let best = Infinity, out = 1; for (const [a, b, c] of floors.get(Math.floor(p.y / S)) ?? []) { t.set(a, b, c).closestPointToPoint(p, near); const d = near.distanceTo(p); if (d < best) { best = d; out = Math.sign(t.getNormal(n).dot(near.sub(p).negate())) || 1; } } return best * out; };
}

// The nuts as the app loads them: every shape of the file at its real size (boxes stand in for the bodies).
function withNuts() {
  const { forms } = json('assets/fruits/shagbark_hickory_nuts.json'), scene = new Scene(), assets = placeholderAssets('shagbarkHickory'); let first = null;
  for (const [name, { dimensionsMeters: [w, h, d] }] of Object.entries(forms)) {
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-w / 2, 0, -d / 2, w / 2, 0, -d / 2, 0, -h, d / 2, 0, 0, d / 2], 3)); g.setAttribute('normal', new Float32BufferAttribute(new Array(12).fill(0.577), 3));
    g.setAttribute('uv', new Float32BufferAttribute([0, 0, 0.3, 0, 0.3, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); const mesh = new Mesh(g); mesh.name = name; scene.add(mesh); first ??= mesh;
  }
  assets.fruitGeo = keepFruitForms(prepareFruitGeometry(first.geometry.clone()), scene, first); assets.fruitMat = new MeshStandardNodeMaterial(); return assets;
}

test('shagbark hickory is registered and owns its pictures, all from free photographs, and they weigh no more than a tree may', () => {
  assert.equal(SPECIES.shagbarkHickory, shagbarkHickory); assert.equal(shagbarkHickory.latin, 'Carya ovata'); let bytes = statSync(`${root}assets/fruits/shagbark_hickory_nuts.glb`).size;
  for (const file of [...['albedo', 'normal', 'roughness', 'translucency'].map((m) => `leaves/shagbark_hickory_shoots_${m}`), ...['albedo', 'normal', 'roughness'].map((m) => `bark/shagbark_hickory_${m}`)]) { assert.ok(existsSync(`${root}assets/${file}.png`), file); bytes += statSync(`${root}assets/${file}.png`).size; }
  assert.ok(bytes < 9.2e6, `${(bytes / 1e6).toFixed(1)} MB`);
  for (const p of recipe('bark').photos) assert.equal(p.license, 'CC0'); for (const p of Object.values(recipe('husks').photos)) assert.equal(p.license, 'CC0');
  for (const k of ['leaflet_end_a', 'leaflet_end_b', 'leaflet_side_a', 'leaflet_side_b', 'leaflet_side_c', 'leaflet_low_a', 'leaflet_low_b', 'gold_a', 'gold_b', 'gold_c', 'gold_d', 'catkin_a', 'catkin_b', 'cup', 'twig_a', 'twig_b']) assert.equal(recipe(k).source.license, 'CC0', k);
});

test('ten seeds: 20 to 29 m on a straight trunk of 40 to 75 cm, clear for a quarter of its height, under limbs whose lowest hang out level, no two alike', () => {
  const seen = new Set();
  for (const seed of SEEDS) {
    const stems = grown(seed), [trunk] = stems, { stats } = generate({ species: 'shagbarkHickory', seed }), { heightMeters: high, widthMeters, depthMeters } = stats.summary, wide = Math.max(widthMeters, depthMeters), top = trunk.points.at(-1);
    const breast = trunk.radii[trunk.points.findIndex((p) => p.y > 1.4)] * 2, limbs = stems.filter((s) => s.level === 1), first = Math.min(...limbs.map((l) => l.points[0].y)), rise = (s) => s.points[1].clone().sub(s.points[0]).normalize().y, by = [...limbs].sort((a, b) => a.points[0].y - b.points[0].y), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    assert.ok(high > 19 && high < 30, `height, seed ${seed}: ${high}`); assert.ok(breast > 0.38 && breast < 0.78, `trunk, seed ${seed}: ${breast}`); assert.ok(first > high * 0.2, `clear below, seed ${seed}: ${first / high}`); assert.ok(wide > high * 0.45 && wide < high * 0.85, `seed ${seed}: ${wide / high} as wide as high`);
    assert.ok(Math.hypot(top.x, top.z) < top.y * 0.12, `a straight trunk, seed ${seed}`); assert.ok(mean(by.slice(0, 4).map(rise)) < 0.35 && mean(by.slice(-4).map(rise)) > 0.4, `the lowest limbs level, the upper ones steep, seed ${seed}: ${mean(by.slice(0, 4).map(rise))}, ${mean(by.slice(-4).map(rise))}`);
    const [near, second, third] = stats.perLod.map((l) => l.triangles); assert.ok(near < 90000 && second < 45000 && third < 15000, `levels, seed ${seed}: ${near}, ${second}, ${third}`); seen.add(`${high.toFixed(2)} ${wide.toFixed(2)}`);
  }
  assert.equal(seen.size, SEEDS.length);
});

test('its plates are those of its bark, a foot long and more, on old wood alone, each its own', () => {
  const { shapes, tile } = shagbarkHickory.loosePlates, all = plateShapes(shapes); assert.equal(tile, shagbarkHickory.tileWorldSize); assert.ok(all.length >= 20, `${all.length} outlines`);
  for (const { name, long, wide, outline, at } of all) { assert.ok(long > 0.1 && long < 0.75 && wide > 0.012 && wide < 0.16, `${name}: ${wide} by ${long} m`); assert.ok(outline.length >= 5, name); for (const [x, y] of outline) assert.ok(at[0] + x > -0.2 && at[0] + x < tile + 0.2 && at[1] + y < 0.2 && at[1] + y > -tile - 0.2, `${name} lies in the tile`); }
  for (const seed of SEEDS) {
    const stems = grown(seed), plan = plates(seed), on = flat(plan), trunk = plan.get(stems[0].id); assert.ok(on.length > 700 && on.length < 2600, `seed ${seed}: ${on.length} plates`); assert.ok(trunk.length > on.length * 0.6, 'most of them on the trunk');
    for (const s of stems) for (const p of plan.get(s.id) ?? []) assert.ok(p.r >= LOOSE_PLATES.girth[0] - 1e-6, `none on wood of ${p.r} m`);
    const low = trunk.filter((p) => p.height < 3), far = low.filter((p) => p.off > 0.05).length; assert.ok(far > low.length * 0.15, `seed ${seed}: ${far} of ${low.length} stand more than a thumb's length off`); assert.ok(Math.max(...low.map((p) => p.off)) < 0.45);
    assert.equal(new Set(low.map((p) => `${p.a.toFixed(3)} ${p.turn.toFixed(3)} ${p.scale.toFixed(3)}`)).size, low.length, 'no two alike');
  }
  const again = flat(plates(4)).map((p) => [p.a, p.turn, p.low]); assert.deepEqual(flat(plates(4)).map((p) => [p.a, p.turn, p.low]), again, 'the same seed, the same plates');
});

test('they lie on the wood where they are held, stand off it where they are free, have backs, and take the triangles that were set aside for them', () => {
  for (const seed of [2, 5]) {
    const { group } = generate({ species: 'shagbarkHickory', seed }), stems = grown(seed).filter((s) => Math.max(...s.radii) > 0.06), plan = plates(seed);
    for (const [rung, level] of group.levels.slice(0, 2).entries()) {
      const stand = standing(level), { g, J, P, triangles, vertices } = stand, want = stems.reduce((n, s) => n + plateTriangles(s, { plan, rung }), 0); assert.equal(triangles.length, want, `seed ${seed}, level ${rung}`); assert.equal(J.count, P.count, 'a mark for every vertex');
      // what hangs together is one face of a plate; each has a place where it touches the wood
      const of = new Map(vertices.map((v) => [v, v])), find = (v) => { while (of.get(v) !== v) v = of.get(v); return v; }, off = woodOf(stand); for (const [a, b, c] of triangles) { of.set(find(a), find(b)); of.set(find(b), find(c)); }
      const faces = new Map(), p = new Vector3(); for (const v of vertices) if (J.getX(v) < 0.5) { const k = find(v), d = off(p.fromBufferAttribute(P, v)), f = faces.get(k) ?? faces.set(k, { least: Infinity, most: -Infinity }).get(k); f.least = Math.min(f.least, Math.abs(d)); f.most = Math.max(f.most, d); }
      const list = [...faces.values()]; assert.ok(list.length > 200, `${list.length} faces`); for (const { least, most } of list) { assert.ok(least < 0.035, `seed ${seed}, level ${rung}: one hangs ${least} m off the wood`); assert.ok(most > 0.001, `seed ${seed}, level ${rung}: one lies within it, ${most}`); }
      const back = vertices.filter((v) => J.getX(v) > 0.5), front = vertices.filter((v) => J.getX(v) < 0.5); assert.ok(back.length > 200 && front.length > back.length * 0.8, `${front.length} before, ${back.length} behind`); for (const v of vertices) assert.ok(J.getY(v) > 0 && J.getY(v) <= 1);
      for (const a of ['position', 'normal', 'uv']) assert.ok(vertices.every((v) => Number.isFinite(g.attributes[a].getX(v) + g.attributes[a].getY(v))), a);
    }
  }
});

test('one dial from a smooth trunk to the wildest, and a young tree has none', () => {
  const dial = getSchema('shagbarkHickory').shape.find(({ key }) => key === 'shaggy'); assert.equal(dial.default, 1);
  const at = (v) => { const on = flat(plates(3, { shaggy: v })); return { n: on.length, off: on.reduce((n, p) => n + p.off, 0) / Math.max(1, on.length) }; }, [none, some, usual, wild] = [0, 0.4, 1, 2].map(at);
  assert.equal(none.n, 0); assert.ok(some.n > 100 && some.n < usual.n && some.off < usual.off, `${JSON.stringify(some)} ${JSON.stringify(usual)}`); assert.ok(wild.off > usual.off * 1.2, `${wild.off} against ${usual.off}`);
  assert.equal(standing(generate({ species: 'shagbarkHickory', seed: 3, controls: { shaggy: 0 } }).group.levels[0]).triangles.length, 0);
  assert.ok(flat(plates(3, { height: 6 })).length < 40, 'thin wood is smooth');
});

test('its shoots carry whole leaves of five leaflets at life size, unstretched, and stand up to the sky, so that the leaves hang', () => {
  const { pictures, size: longest } = shagbarkHickory.foliage, { size, pieces } = recipe('shoots'); assert.equal(pictures.length, 3);
  for (const { leaves, leaf, twig, sizes } of recipe('leaves').pieces) { assert.equal(leaves, 5); assert.ok(leaf > 0.09 && leaf < 0.17, `an end leaflet of ${leaf} m`); assert.ok(leaf + twig > 0.19 && leaf + twig < 0.36, `a leaf of ${leaf + twig} m`); assert.ok(sizes[0] < 0.7 && sizes[1] > 0.8, 'the lowest pair the smaller'); }
  for (const [i, { uv: [u0, v0, u1, v1], widthRatio, size: share }] of pictures.entries()) {
    const { leaf, slot: [x, y, w, h] } = pieces[i]; assert.ok(leaf >= 0.2 && leaf <= 0.35, `a leaf of ${leaf} m`); assert.ok(share * longest > 0.45 && share * longest < 0.7);
    assert.ok(u0 * size >= x && u1 * size <= x + w && (1 - v1) * size >= y && (1 - v0) * size <= y + h, `piece ${i} in its slot`); assert.ok(Math.abs((u1 - u0) / (v1 - v0) / widthRatio - 1) < 0.01, `piece ${i} unstretched`);
  }
  const { group } = generate({ species: 'shagbarkHickory', seed: 2 });
  for (const level of group.levels.slice(0, 2)) { const all = shoots(level); assert.ok(all.length > 1500 && all.length < 14000, `${all.length} shoots`); assert.ok(all.filter(({ up }) => up.y / up.length() > 0.3).length > all.length * 0.75, 'they stand upright'); }
});

test('its year: catkins under young leaves in May, nuts in September, a few brown ones in the gold of October, bare twigs in winter', () => {
  const dial = getSchema('shagbarkHickory').shape.find(({ key }) => key === 'season'); assert.equal(dial.default, JUNE); assert.deepEqual(Object.values(dial.options), [MAY, JUNE, SEPTEMBER, OCTOBER, WINTER]);
  const assets = withNuts(), { forms } = json('assets/fruits/shagbark_hickory_nuts.json');
  for (const [name, { triangles, dimensionsMeters: [w, h] }] of Object.entries(forms)) { assert.ok(h > 0.025 && h < 0.06 && w < 0.09, `${name}: ${w} by ${h} m`); assert.ok(triangles <= (/_far$/.test(name) ? 16 : /_light$/.test(name) ? 160 : 440), `${name}: ${triangles} triangles`); }
  for (const season of [MAY, SEPTEMBER, OCTOBER, WINTER]) for (const seed of [6, 8, 9]) { const [near, second, third] = generate({ species: 'shagbarkHickory', seed, assets, controls: { season } }).stats.perLod.map((l) => l.triangles); assert.ok(near < 90000 && second < 45000 && third < 15000, `month ${season}, seed ${seed}: ${near}, ${second}, ${third}`); }
  const year = [MAY, JUNE, SEPTEMBER, OCTOBER, WINTER].map((season) => { const { group } = generate({ species: 'shagbarkHickory', seed: 3, assets, controls: { season } }), { fruit, foliage } = asked({ season }); return { near: hung(group.levels[0]), second: hung(group.levels[1]), leafy: shoots(group.levels[0]).length, skin: fruit.skin?.[0], wears: foliage.pictures, on: foliage.accents }; });
  for (const [m, { near, second }] of year.entries()) { assert.equal(near.length > 0, m === SEPTEMBER || m === OCTOBER, `month ${m}`); assert.equal(second.length, near.length, `month ${m}`); for (const { at } of near) assert.ok(at.y > 1, 'none near the ground'); }
  const hanging = cards(generate({ species: 'shagbarkHickory', seed: 3, controls: { season: MAY } }).group.levels[0], /^accent/); assert.ok(hanging.length > 400 && hanging.every(({ up }) => up.y / up.length() < -0.99), `${hanging.length} bunches of catkins, plumb`);
  assert.ok(year[SEPTEMBER].near.length > year[OCTOBER].near.length * 2 && year[OCTOBER].near.length > 8, `${year[SEPTEMBER].near.length} nuts, ${year[OCTOBER].near.length} left`); assert.equal(year[SEPTEMBER].skin, 0); assert.equal(year[OCTOBER].skin, 0.5);
  const uvs = (m) => year[m].wears.map((p) => p.uv.join()); assert.deepEqual(uvs(JUNE), uvs(SEPTEMBER)); assert.equal(new Set([MAY, JUNE, OCTOBER, WINTER].map((m) => uvs(m).join())).size, 4, 'four dresses'); assert.ok(year[MAY].on.length === 1 && year[WINTER].on.length === 0);
  assert.ok(year[WINTER].leafy > 1000 && year[WINTER].leafy < year[JUNE].leafy * 0.8, `${year[WINTER].leafy} bare shoots`);
  const crop = (v, season) => { const { fruit, foliage } = asked({ crop: v, season }); return fruit.maxCount + foliage.accents.filter((a) => a.droop === 180).reduce((n, a) => n + a.chance, 0); }; for (const season of [MAY, SEPTEMBER, OCTOBER]) { assert.equal(crop(0, season), 0); assert.ok(crop(0.4, season) < crop(1, season) && crop(1, season) < crop(2, season)); }
});

test('at the ends of its dials nothing sinks into the ground and nothing floats', () => {
  for (const dials of [{ height: 6 }, { height: 32 }, { levels: 3 }, { branchAngle: 45 }, { branchAngle: 115 }, { branchDensity: 6 }, { branchDensity: 26 }, { fullness: 0.6 }, { leafSize: 0.85 }, { gnarliness: 0 }, { gnarliness: 1.6 }, { shaggy: 2 }]) for (const seed of [1, 4]) {
    const { group } = generate({ species: 'shagbarkHickory', seed, controls: dials }), all = shoots(group.levels[0]), low = Math.min(...all.map(({ at }) => at.y)); assert.ok(all.length > 150, `${JSON.stringify(dials)} seed ${seed}: ${all.length} shoots`); assert.ok(low > 0.2, `${JSON.stringify(dials)} seed ${seed}: ${low} m above the ground`);
  }
});
