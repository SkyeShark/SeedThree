import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BoxGeometry, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu';
import { generate, getSchema, placeholderAssets } from '../src/api/seedthree.js';
import { prepareFruitGeometry } from '../src/core/fruit.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { blackWalnut } from '../src/species/black-walnut.js';
import { SPECIES } from '../src/species/index.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';

const root = fileURLToPath(new URL('../', import.meta.url)), SEEDS = [1, 2, 3, 7, 31];
const recipe = (piece) => JSON.parse(readFileSync(`${root}scripts/texture/recipes/black_walnut_${piece}.json`, 'utf8'));
const grown = (seed) => generateSkeleton(blackWalnut.params, new Rng(`${blackWalnut.name}:${seed}`)).stems;
const piles = (level) => { const out = []; level.object.traverse((o) => { if (o.isInstancedMesh && o.count && o.name !== 'fruit') out.push(o); }); return out; };

// The nuts' file: its meshes, each with its size (m), triangles and the span of its picture (u).
const file = readFileSync(`${root}assets/fruits/${blackWalnut.fruit.mesh}`), json = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
const forms = json.nodes.filter((n) => n.mesh !== undefined).map((n) => {
  const p = json.meshes[n.mesh].primitives[0], size = json.accessors[p.attributes.POSITION], uv = json.accessors[p.attributes.TEXCOORD_0], view = json.bufferViews[uv.bufferView];
  const at = 28 + file.readUInt32LE(12) + (view.byteOffset ?? 0) + (uv.byteOffset ?? 0), u = Array.from({ length: uv.count }, (_, i) => file.readFloatLE(at + i * 8));
  return { name: n.name, size: size.max.map((v, i) => v - size.min[i]), triangles: json.accessors[p.indices].count / 3, u: [Math.min(...u), Math.max(...u)] };
});

test('black walnut is registered and owns its shoots, leaves, bark and nuts, all pictures from free photographs', () => {
  assert.equal(SPECIES.blackWalnut, blackWalnut);
  for (const sheet of ['shoots', 'atlas']) for (const map of ['albedo', 'normal', 'roughness', 'translucency']) assert.ok(existsSync(`${root}assets/leaves/${sheet === 'atlas' ? 'parts/' : ''}black_walnut_${sheet}_${map}.png`), `${sheet} ${map}`);
  for (const map of ['albedo', 'normal', 'roughness']) assert.ok(existsSync(`${root}assets/bark/black_walnut_${map}.png`), map);
  for (const piece of ['leaf_long', 'leaf_open', 'leaf_full', 'bark']) {
    assert.equal(recipe(piece).species, 'Juglans nigra', piece);
    assert.equal(recipe(piece).source.license, 'CC0', piece);
  }
});

test('black walnut is a tall tree with one straight leader, few stout limbs bare within, and a broad crown', () => {
  for (const seed of SEEDS) {
    const stems = grown(seed), trunk = stems[0], limbs = stems.filter((stem) => stem.level === 1), top = trunk.points.at(-1);
    const { summary, perLod } = generate({ species: 'blackWalnut', seed }).stats, height = summary.heightMeters;
    assert.ok(height > 19 && height < 24, `height seed ${seed}: ${height}`);
    for (const wide of [summary.widthMeters, summary.depthMeters]) assert.ok(wide / height > 0.62 && wide / height < 1, `spread seed ${seed}: ${wide / height}`);
    const breast = trunk.radii[trunk.points.findIndex((p) => p.y > 1.3)] * 2;
    assert.ok(breast > 0.52 && breast < 0.68, `trunk seed ${seed}: ${breast} m`);
    assert.equal(stems.filter((stem) => stem.level === 0).length, 1);
    assert.ok(Math.hypot(top.x, top.z) < height * 0.12 && top.y > height * 0.8, `leader seed ${seed}`);

    const first = Math.min(...limbs.map((limb) => limb.points[0].y)) / height;
    assert.ok(limbs.length <= 22 && first > 0.18 && first < 0.28, `limbs seed ${seed}: ${limbs.length} from ${first}`);
    for (const bough of stems.filter((stem) => stem.level === 2)) {
      const limb = stems[bough.parentId];
      assert.ok(bough.points[0].distanceTo(limb.points[0]) > 0.3 * limb.length, `bare within seed ${seed}`);
    }
    const [near, second, third] = perLod.map((level) => level.triangles);
    assert.ok(near > 60000 && near < 100000, `near level seed ${seed}: ${near}`);
    assert.ok(second < near * 0.55 && third < near * 0.3, `lighter levels seed ${seed}: ${second / near}, ${third / near}`);
  }
});

test('as the build of open ground the trunk parts low into a few long, stout limbs, and the sliders still count', () => {
  const asked = (dials) => applySpeciesControls(blackWalnut, { ...controlsFromSpecies(blackWalnut), ...dials }).params;
  assert.deepEqual([asked({}).branches, asked({}).branchEnd], [blackWalnut.params.branches, blackWalnut.params.branchEnd]); // it comes with one leader
  for (const seed of SEEDS) {
    const { stems } = generateSkeleton(asked({ build: 1 }), new Rng(`${blackWalnut.name}:${seed}`)), { summary, perLod } = generate({ species: 'blackWalnut', seed, controls: { build: 1 } }).stats;
    const height = summary.heightMeters, trunk = stems[0], limbs = stems.filter((stem) => stem.level === 1), first = Math.min(...limbs.map((limb) => limb.points[0].y)) / height;
    assert.ok(height > 16.5 && height < 24, `height seed ${seed}: ${height}`);
    assert.ok(Math.max(summary.widthMeters, summary.depthMeters) / height > 0.8, `spread seed ${seed}: ${summary.widthMeters / height}, ${summary.depthMeters / height}`);
    assert.equal(limbs.length, 8);
    assert.ok(first > 0.16 && first < 0.27 && trunk.points.at(-1).y < 0.5 * height, `parts low seed ${seed}: ${first}, ${trunk.points.at(-1).y / height}`);
    assert.ok(limbs.every((limb) => limb.radii[0] > 0.36 * trunk.radii[0] && limb.length > 0.45 * height), `long, stout limbs seed ${seed}`);
    assert.ok(perLod[0].triangles < 100000, `near level seed ${seed}: ${perLod[0].triangles}`);
  }
  const usual = asked({ build: 1 }), more = asked({ build: 1, branchDensity: 30, branchAngle: 86, height: 25 });
  assert.ok(more.branches[1] > usual.branches[1] && more.downAngle[1] === usual.downAngle[1] + 10 && more.scale > usual.scale * 1.2);
});

test('its shoots carry whole leaves at life size and hang on every level, bent like a roof close by', () => {
  const { size, pieces } = recipe('shoots'), { pictures, size: longest } = blackWalnut.foliage;
  assert.equal(pictures.length, pieces.length);
  for (const [i, piece] of pieces.entries()) {
    assert.ok(piece.leaf >= 0.4 && piece.leaf <= 0.5, `a leaf's length ${i}`);
    const { uv: [u0, v0, u1, v1], widthRatio, size: long } = pictures[i], [x, y, w, h] = piece.slot;
    assert.ok(u0 * size >= x && u1 * size <= x + w && (1 - v1) * size >= y && (1 - v0) * size <= y + h, `piece ${i} in its slot`);
    assert.ok(Math.abs((u1 - u0) / (v1 - v0) / widthRatio - 1) < 0.01, `piece ${i} unstretched`);
    assert.ok(long * longest > (piece.leaves > 1 ? 0.6 : 0.3) && long * longest < 0.85, `piece ${i}: ${long * longest} m`);
  }
  const { group } = generate({ species: 'blackWalnut', seed: 2 }), [near, second] = [piles(group.levels[0]), piles(group.levels[1])], foot = new Vector3(), along = new Vector3();
  assert.deepEqual(near.map((pile) => pile.geometry.index.count / 3), pictures.map(() => 4));
  assert.deepEqual(second.map((pile) => pile.geometry.index.count / 3), pictures.map(() => 2));
  const feet = new Set(near.flatMap((pile) => Array.from({ length: pile.count }, (_, i) => foot.fromArray(pile.instanceMatrix.array, i * 16 + 12).toArray().map((v) => v.toFixed(3)).join())));
  for (const level of [near, second]) {
    let hanging = 0, all = 0;
    for (const pile of level) for (let i = 0; i < pile.count; i++) {
      along.fromArray(pile.instanceMatrix.array, i * 16 + 4).normalize(); all++; if (along.y < 0) hanging++;
      assert.ok(feet.has(foot.fromArray(pile.instanceMatrix.array, i * 16 + 12).toArray().map((v) => v.toFixed(3)).join()), 'every shoot of the second level stands where the near level has one');
    }
    assert.ok(hanging > all * 0.85, `they hang: ${hanging / all}`);
  }
});

test('its nuts sit at the ends of the shoots: small and pale in June, twice as large in September, none on request', () => {
  const control = getSchema('blackWalnut').shape.find((entry) => entry.key === 'nuts');
  assert.equal(control.default, 1);
  assert.deepEqual(forms.map((form) => form.name), ['black_walnut_nuts', 'september']); // the first mesh is the one hung in June
  for (const { name, size, triangles, u } of forms) {
    assert.ok(Math.max(...size) > 0.04 && Math.max(...size) < 0.062, `${name}: a bunch of ${Math.max(...size)} m`);
    assert.ok(triangles < 260, `${name}: ${triangles} triangles`);
    assert.ok(u[0] >= 0 && u[1] <= 0.5, `${name}: in June's half of the picture`);
  }
  const assets = placeholderAssets('blackWalnut');
  assets.fruitGeo = prepareFruitGeometry(new BoxGeometry(...forms[0].size)); assets.fruitMat = new MeshStandardNodeMaterial();
  const bunches = (seed, nuts) => generate({ species: 'blackWalnut', seed, assets, controls: { nuts } }).group.levels.map((level) => {
    const mesh = level.object.children.find((child) => child.name === 'fruit'), M = mesh?.instanceMatrix.array;
    return Array.from({ length: mesh?.count ?? 0 }, (_, i) => ({ at: new Vector3().fromArray(M, i * 16 + 12), scale: Math.hypot(M[i * 16], M[i * 16 + 1], M[i * 16 + 2]), u: mesh.geometry.attributes.uv.getX(0) }));
  });
  for (const seed of [1, 4]) {
    const ends = grown(seed).filter((stem) => stem.level === 3).map((stem) => stem.points.at(-1)), [near, second, third] = bunches(seed, 1);
    assert.ok(near.length > 40, `seed ${seed}: ${near.length} bunches`);
    for (const { at, scale } of near) {
      assert.ok(Math.min(...ends.map((end) => end.distanceTo(at))) < 0.05, `at a shoot's end, seed ${seed}`);
      assert.ok(scale > 0.8 && scale < 1.2, `June's size: ${scale}`);
    }
    assert.ok(second.length > 0 && second.every((few) => near.some((one) => one.at.distanceTo(few.at) < 0.02)), `the second level keeps some of them in place, seed ${seed}`);
    assert.equal(third.length, 0);
    assert.equal(bunches(seed, 0)[0].length, 0);
    const autumn = bunches(seed, 2)[0];
    assert.ok(autumn.length > 40 && autumn.every(({ scale, u }) => scale > 1.6 && scale < 2.3 && u >= 0.5), `September's size and skin, seed ${seed}`);
  }
});
