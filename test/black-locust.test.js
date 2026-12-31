// Black locust: few heavy, crooked limbs over a trunk that leans; a light crown of feathered leaves at life size that hang; a bark of ropes; and a year: white
// clusters in May, flat pods green in June and brown in September, and in winter bare zigzag shoots with the dark pods still on them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardNodeMaterial, Scene, Vector3 } from 'three/webgpu';
import { generate, getSchema, placeholderAssets } from '../src/api/seedthree.js';
import { keepFruitForms, prepareFruitGeometry } from '../src/core/fruit.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { blackLocust } from '../src/species/black-locust.js';
import { SPECIES } from '../src/species/index.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';

const root = fileURLToPath(new URL('../', import.meta.url)), SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [MAY, JUNE, SEPTEMBER, WINTER] = [0, 1, 2, 3];
const json = (path) => JSON.parse(readFileSync(root + path, 'utf8')), recipe = (piece) => json(`scripts/texture/recipes/black_locust_${piece}.json`);
const asked = (dials) => applySpeciesControls(blackLocust, { ...controlsFromSpecies(blackLocust), ...dials });
const grown = (seed, dials = {}) => generateSkeleton(asked(dials).params, new Rng(`${blackLocust.name}:${seed}`)).stems;
const cards = (level, name) => { const out = []; level.object.traverse((o) => { if (o.isInstancedMesh && name.test(o.name)) for (let i = 0; i < o.count; i++) out.push({ at: new Vector3().fromArray(o.instanceMatrix.array, i * 16 + 12), up: new Vector3().fromArray(o.instanceMatrix.array, i * 16 + 4) }); }); return out; };
const shoots = (level) => cards(level, /^foliage/), hung = (level) => cards(level, /^fruit$/);
/** How far a line of points strays from the straight way between its ends, against that way's length. */
const crooked = (points) => { const foot = points[0], way = points.at(-1).clone().sub(foot), long = way.length(); way.normalize(); return Math.max(...points.map((p) => p.clone().sub(foot).cross(way).length())) / long; };

// The bunches of pods as the app loads them: every shape of the file at its real size (boxes stand in for the bodies).
function withPods() {
  const { forms } = json('assets/fruits/black_locust_pods.json'), scene = new Scene(), assets = placeholderAssets('blackLocust'); let first = null;
  for (const [name, { dimensionsMeters: [w, h, d] }] of Object.entries(forms)) {
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-w / 2, 0, -d / 2, w / 2, 0, -d / 2, 0, -h, d / 2, 0, 0, d / 2], 3)); g.setAttribute('normal', new Float32BufferAttribute(new Array(12).fill(0.577), 3));
    g.setAttribute('uv', new Float32BufferAttribute([0, 0, 0.3, 0, 0.3, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); const mesh = new Mesh(g); mesh.name = name; scene.add(mesh); first ??= mesh;
  }
  assets.fruitGeo = keepFruitForms(prepareFruitGeometry(first.geometry.clone()), scene, first); assets.fruitMat = new MeshStandardNodeMaterial(); return assets;
}

test('black locust is registered and owns its pictures, all from free photographs, and they weigh no more than a tree may', () => {
  assert.equal(SPECIES.blackLocust, blackLocust); assert.equal(blackLocust.latin, 'Robinia pseudoacacia'); let bytes = statSync(`${root}assets/fruits/black_locust_pods.glb`).size;
  for (const file of [...['albedo', 'normal', 'roughness', 'translucency'].map((m) => `leaves/black_locust_shoots_${m}`), ...['albedo', 'normal', 'roughness'].map((m) => `bark/black_locust_${m}`)]) { assert.ok(existsSync(`${root}assets/${file}.png`), file); bytes += statSync(`${root}assets/${file}.png`).size; }
  assert.ok(bytes < 9.2e6, `${(bytes / 1e6).toFixed(1)} MB`);
  for (const k of 'abcde') assert.equal(recipe(`leaflet_${k}`).source.license, 'CC0'); for (const p of recipe('bark').photos) assert.equal(p.license, 'CC0');
  for (const what of ['flowers', 'pods', 'thorns']) for (const p of Object.values(recipe(what).photos)) assert.equal(p.license, 'CC0', what);
});

test('ten seeds: 15 to 22 m on a leaning trunk of 40 to 70 cm, clear for a third of its height, under few, crooked limbs, no two alike', () => {
  const seen = new Set();
  for (const seed of SEEDS) {
    const stems = grown(seed), [trunk] = stems, { stats } = generate({ species: 'blackLocust', seed }), { heightMeters: high, widthMeters, depthMeters } = stats.summary, wide = Math.max(widthMeters, depthMeters);
    const breast = trunk.radii[trunk.points.findIndex((p) => p.y > 1.4)] * 2, limbs = stems.filter((s) => s.level === 1 && s.radii[0] > 0.05), first = Math.min(...limbs.map((l) => l.points[0].y));
    assert.ok(high > 15 && high < 22, `height, seed ${seed}: ${high}`); assert.ok(breast > 0.38 && breast < 0.72, `trunk, seed ${seed}: ${breast}`); assert.ok(first > high * 0.22, `clear below, seed ${seed}: ${first / high}`); assert.ok(wide > high * 0.5 && wide < high * 1.1, `seed ${seed}: ${wide / high} as wide as high`);
    const bent = limbs.filter((l) => l.points.length > 3).map((l) => crooked(l.points)).sort((a, b) => a - b); assert.ok(bent[bent.length >> 1] > 0.07, `crooked limbs, seed ${seed}: ${bent[bent.length >> 1]}`);
    const [near, second, third] = stats.perLod.map((l) => l.triangles); assert.ok(near < 90000 && second < 45000 && third < 15000, `levels, seed ${seed}: ${near}, ${second}, ${third}`); seen.add(`${high.toFixed(2)} ${wide.toFixed(2)}`);
  }
  assert.equal(seen.size, SEEDS.length);
  const straight = crooked(grown(3, { gnarliness: 0 })[0].points), usual = crooked(grown(3)[0].points); assert.ok(straight < usual, `the dial makes it straight: ${straight} against ${usual}`);
});

test('its shoots carry whole feathered leaves at life size, unstretched, and stand up to the sky, so that the leaves hang', () => {
  const { pictures, size: longest } = blackLocust.foliage, { size, pieces } = recipe('shoots'); assert.equal(pictures.length, 3);
  for (const { leaves, leaf } of recipe('leaves').pieces) { assert.ok(leaves >= 11 && leaves <= 19 && leaves % 2 === 1, `${leaves} leaflets, one of them at the tip`); assert.ok(leaf > 0.03 && leaf < 0.05, `leaflets of ${leaf} m`); }
  for (const [i, { uv: [u0, v0, u1, v1], widthRatio, size: share }] of pictures.entries()) {
    const { leaf, slot: [x, y, w, h] } = pieces[i]; assert.ok(leaf > 0.2 && leaf < 0.3, `a leaf of ${leaf} m`); assert.ok(share * longest > 0.4 && share * longest < 0.6);
    assert.ok(u0 * size >= x && u1 * size <= x + w && (1 - v1) * size >= y && (1 - v0) * size <= y + h, `piece ${i} in its slot`); assert.ok(Math.abs((u1 - u0) / (v1 - v0) / widthRatio - 1) < 0.01, `piece ${i} unstretched`);
  }
  const { group } = generate({ species: 'blackLocust', seed: 2 });
  for (const level of group.levels.slice(0, 2)) { const all = shoots(level); assert.ok(all.length > 1500 && all.length < 14000, `${all.length} shoots`); assert.ok(all.filter(({ up }) => up.y / up.length() > 0.4).length > all.length * 0.75, 'they stand upright'); }
});

test('its year: white clusters in May and no pod, bunches green in June, brown in September, dark on the bare tree', () => {
  const dial = getSchema('blackLocust').shape.find(({ key }) => key === 'season'); assert.equal(dial.default, JUNE); assert.deepEqual(Object.values(dial.options), [MAY, JUNE, SEPTEMBER, WINTER]);
  const assets = withPods(), { forms } = json('assets/fruits/black_locust_pods.json');
  for (const [name, { triangles, dimensionsMeters: [w, h] }] of Object.entries(forms)) { assert.ok(h > 0.07 && h < 0.18 && w < 0.09, `${name}: ${w} by ${h} m`); assert.ok(triangles <= (/_far$/.test(name) ? 16 : /_light$/.test(name) ? 60 : 460), `${name}: ${triangles} triangles`); }
  const year = [MAY, JUNE, SEPTEMBER, WINTER].map((season) => { const { group } = generate({ species: 'blackLocust', seed: 3, assets, controls: { season } }), { fruit, foliage } = asked({ season }); return { near: hung(group.levels[0]), second: hung(group.levels[1]), leafy: shoots(group.levels[0]).length, skin: fruit.skin[0], wears: foliage.pictures }; });
  for (const [m, { near, second, skin }] of year.entries()) {
    assert.equal(near.length > 0, m !== MAY, `month ${m}`); if (m === MAY) continue;
    assert.ok(near.length > 30 && second.length === near.length, `month ${m}: ${near.length} bunches, ${second.length} farther off`); assert.ok(Math.abs(skin - (m - JUNE) / 3) < 1e-9);
    for (const { at, up } of near) { assert.ok(up.y / up.length() > 0.94, 'plumb'); assert.ok(at.y > 1, 'none near the ground'); }
  }
  assert.ok(year[MAY].wears.length === 4 && year[SEPTEMBER].wears.length === 4 && year[WINTER].wears.length === 2); assert.ok(year[WINTER].leafy > 400 && year[WINTER].leafy < year[JUNE].leafy, `${year[WINTER].leafy} bare shoots`);
  const crop = (v, season = JUNE) => { const { fruit, foliage } = asked({ crop: v, season }); return fruit.maxCount + foliage.accents.filter((a) => a.perBranch > 1).reduce((n, a) => n + a.chance, 0); };
  assert.equal(asked({ season: WINTER, crop: 0 }).foliage.pictures.length, 1, 'without a crop only the bare shoots'); assert.equal(asked({ season: MAY, crop: 0 }).foliage.pictures.length, 3, 'without flowers only leafy ones');
  { const all = shoots(generate({ species: 'blackLocust', seed: 3, controls: { season: WINTER } }).group.levels[0]); assert.ok(all.filter(({ up }) => up.y / up.length() > 0.9).length > all.length * 0.9, 'in winter the shoots stand plumb, so that the pods in their pictures hang'); }
  for (const season of [MAY, JUNE, WINTER]) { assert.equal(crop(0, season), 0); assert.ok(crop(0.4, season) < crop(1, season) && crop(1, season) < crop(2, season)); }
});

test('at the ends of its dials nothing sinks into the ground and nothing floats', () => {
  for (const dials of [{ height: 5 }, { height: 27 }, { levels: 3 }, { branchAngle: 100 }, { branchDensity: 3 }, { trunks: 3 }, { fullness: 0.6 }, { leafSize: 0.75 }, { gnarliness: 0 }, { gnarliness: 1.6 }]) for (const seed of [1, 4]) {
    const { group } = generate({ species: 'blackLocust', seed, controls: dials }), all = shoots(group.levels[0]), low = Math.min(...all.map(({ at }) => at.y)); assert.ok(all.length > 150, `${JSON.stringify(dials)} seed ${seed}: ${all.length} shoots`); assert.ok(low > 0.2, `${JSON.stringify(dials)} seed ${seed}: ${low} m above the ground`);
  }
});
