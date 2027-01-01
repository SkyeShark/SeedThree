// A young tree (core/grow-up.js, core/carried.js) on a phone (core/phone-tree.js) is the young tree of a desk, only lighter: its leaves, flowers and fruit are some of those the desk's nearest level has, each in its place, and nothing else is there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, HalfFloatType, Matrix4, MeshStandardNodeMaterial, SphereGeometry } from 'three/webgpu';
import { SPECIES, generate, placeholderAssets } from '../src/api/seedthree.js';
import { bakeCardSets } from '../src/core/branch-cards.js';
import { prepareFruitGeometry } from '../src/core/fruit.js';
import { youngOf } from '../src/core/grow-up.js';
import { fullPlant, trianglesOf } from '../src/core/lod-distances.js';
import { Rng } from '../src/core/rng.js';
import { buildTree } from '../src/core/tree.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';

const TREES = Object.keys(SPECIES).filter((k) => SPECIES[k].controls?.[0]?.key === 'age' && SPECIES[k].age === undefined), AGES = [0.02, 0.1, 0.25, 0.4, 0.5, 0.6, 0.7, 0.8, 0.88, 0.95], at = { lod1Dist: 20, lod2Dist: 45 }, m = new Matrix4();
const fruitGeo = prepareFruitGeometry(new SphereGeometry(0.03, 6, 5)), assetsOf = (key) => Object.assign(placeholderAssets(key), SPECIES[key].fruit?.mesh && { fruitGeo, fruitMat: new MeshStandardNodeMaterial() });
const shown = (group) => group.levels.filter((l) => !l.object.userData.hiddenInApp).sort((a, b) => a.distance - b.distance).map((l) => l.object), near = (group) => group.levels.find((l) => l.object.userData.lodName === 'LOD0').object;

/** What is on a level, kind by kind: where each leaf, flower and fruit has its foot, and each of a willow's hanging shoots; and how many points its flowers in the round have. (`sprays`: where nothing is baked a desk's far level
 * wears whole sprays, and a phone keeps that one of a tree that is light enough.) */
function things(level, sprays) {
  const out = { leaves: [], fruit: [], flowers: [], shoots: [], pictures: [], heads: 0 };
  level.traverse((o) => {
    if (!o.isMesh || o.material === sprays) return; const P = o.geometry.attributes.aAnchorPos, V = o.geometry.attributes.uv;
    if (o.isInstancedMesh) { const list = out[o.name === 'fruit' ? 'fruit' : /^accent/.test(o.name) ? 'flowers' : /^cards/.test(o.name) ? 'pictures' : 'leaves']; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); list.push([m.elements[12], m.elements[13], m.elements[14]]); } }
    else if (o.name === 'willow-curtains') for (let i = 0; i < P.count; i++) { if (!i || V.getY(i) > V.getY(i - 1) + 1e-5) out.shoots.push([P.getX(i), P.getY(i), P.getZ(i)]); } // (each sheet of one begins at its foot, where its picture has its upper edge)
    else if (/_(blooms|guests)$/.test(o.name)) out.heads += o.geometry.attributes.position.count;
  });
  return out;
}
/** Places to look others up in, to a few millimetres: what `of` says of the one there (the most, of several), or 0. */
function placesOf(list, of = () => 1) {
  const cells = new Map(), by = [-1, 0, 1]; list.forEach((p, i) => { const k = p.map((v) => Math.round(v * 200)).join(); cells.set(k, Math.max(cells.get(k) ?? 0, of(i))); });
  return (p) => { const [x, y, z] = p.map((v) => Math.round(v * 200)); let most = 0; for (const a of by) for (const b of by) for (const c of by) most = Math.max(most, cells.get(`${x + a},${y + b},${z + c}`) ?? 0); return most; };
}

function same(key, age, desk, phone, { clusterMat }) {
  const have = things(desk), levels = shown(phone), who = `${key} at ${age}`, kinds = ['leaves', 'fruit', 'flowers', 'shoots'], there = Object.fromEntries(kinds.map((k) => [k, placesOf(have[k])]));
  assert.deepEqual(levels.map((l) => l.userData.lodName), key === 'weepingWillow' ? ['LOD0', 'LOD1'] : ['LOD0', 'LOD1', 'LOD2'], who);
  levels.forEach((level, i) => {
    const got = things(level, clusterMat), where = `${who}, LOD${i}`; if (i) assert.ok(trianglesOf(level) <= trianglesOf(levels[i - 1]) + 40, `${where}: heavier than the level before`);
    for (const k of kinds) { const else_ = got[k].filter((p) => !there[k](p)).length; assert.equal(else_, 0, `${where}: ${else_} of ${got[k].length} ${k} stand where the desk has none`); }
    if (!have.heads) assert.equal(got.heads, 0, `${where}: flowers or mushrooms it is too young for`);
  });
  return { have, levels };
}

test('every young tree on a phone: three levels, ever lighter; its leaves, flowers and fruit are the desk\'s', () => {
  assert.ok(TREES.length > 40); let light = 0, bearing = 0;
  TREES.forEach((key, n) => {
    const assets = assetsOf(key); for (const age of [AGES[n % 5], AGES[5 + (n % 5)]]) { // (each tree twice, young and half-grown; all ages come round)
      const phone = generate({ species: key, seed: 1 + (n % 2), assets, controls: { age }, lod: { ...at, mobileTarget: true } }).group, desk = fullPlant(phone); if (desk !== near(phone)) light++; // (a phone keeps the full tree beside its levels, out of sight)
      const { have, levels } = same(key, age, desk, phone, assets); if (have.fruit.length) { bearing++; if (key !== 'pomegranate') assert.ok(things(levels[0]).fruit.length > 0, `${key} at ${age}: its fruit is there`); }
    }
  });
  assert.ok(light > 25 && bearing > 10, `${light} had levels made for a phone, ${bearing} bore fruit`);
});

test('the full tree a phone keeps is the desk\'s', () => {
  for (const key of ['boxElder', 'weepingWillow']) { const [desk, phone] = [false, true].map((mobileTarget) => generate({ species: key, seed: 1, assets: assetsOf(key), controls: { age: 0.6 }, lod: { ...at, mobileTarget } }).group), a = things(near(desk)), b = things(fullPlant(phone)); assert.notEqual(fullPlant(phone), near(phone), key); assert.deepEqual(a, b, key); }
});

test('in flower: a tree in bloom on a phone bears the flowers of the desk, and a seedling none', () => {
  for (const [key, dials] of [['floweringDogwood', { flowers: 1 }], ['blackLocust', { season: 0 }], ['horseChestnut', { season: 0 }], ['tamarisk', { flowers: 1 }], ['pomegranate', {}]]) {
    const known = Object.keys(controlsFromSpecies(SPECIES[key])), more = Object.fromEntries(Object.entries(dials).filter(([k]) => known.includes(k))), assets = assetsOf(key); for (const age of [0.1, 0.65]) { const phone = generate({ species: key, seed: 2, assets, controls: { ...more, age }, lod: { ...at, mobileTarget: true } }).group; same(key, age, fullPlant(phone), phone, assets); }
  }
});

/** A renderer that draws nothing: pictures of twigs have their sizes and places, and stay blank. */
const blind = {
  rt: null, autoClear: true, getRenderTarget() { return this.rt; }, setRenderTarget(rt) { this.rt = rt; }, getClearColor: (c) => (c ?? new Color()).set(0), getClearAlpha: () => 0, setClearColor() {}, render() {}, clear() {},
  async readRenderTargetPixelsAsync({ texture }, x, y, w, h) { const half = texture.type === HalfFloatType, n = Math.ceil((w * (half ? 8 : 4)) / 256) * 256 * h; return half ? new Uint16Array(n / 2) : new Uint8Array(n); },
};

test('the pictures it wears: a twig\'s on its shoots; a limb\'s only on limbs that are long enough for one, and only in a crown too full for the others; so few shoots go without', async () => {
  const tall = (g) => { g.computeBoundingBox(); return g.boundingBox.max.y.toFixed(5); };
  for (const key of ['englishOak', 'boxElder', 'pine']) { // (the first has the fullest crown of all)
    const s = SPECIES[key], usual = controlsFromSpecies(s), assets = assetsOf(key), branchCards = await bakeCardSets(blind, applySpeciesControls(s, usual), assets, { size: 64, phone: true }), ofLimbs = new Set([...branchCards.byLevel].filter(([k]) => /limb$/.test(k)).flatMap(([, set]) => set.variants.flatMap((v) => [v, v.side, v.top].filter(Boolean).map((p) => tall(p.geometry)))));
    for (const age of [0.6, 0.9]) {
      const shaped = applySpeciesControls(s, { ...usual, age }), phone = buildTree(shaped, 1, assets, { ...at, branchCards, mobileTarget: true }).group, { stems } = generateSkeleton(shaped.params, new Rng(`${s.name}:1`)), young = youngOf(stems, shaped, 1).stems, who = `${key} at ${age}`; same(key, age, fullPlant(phone), phone, assets);
      const shoots = young.filter((q) => q.shoot), limbs = young.filter((q) => q.level === q.maxLevel - 1), foot = (q) => q.points[0].toArray(), long = (q) => q.points.reduce((n, p, i) => n + (i ? p.distanceTo(q.points[i - 1]) : 0), 0), byId = new Map(limbs.map((q) => [q.id, q]));
      const onShoot = placesOf(shoots.map(foot), (i) => long(shoots[i]) + 0.6 * s.foliage.size * shoots[i].shoot.leaf), onLimb = placesOf(limbs.map(foot), (i) => long(limbs[i]) + 0.3);
      for (const level of shown(phone)) {
        const twigs = [], whole = [], leafy = new Set();
        level.traverse((o) => {
          if (!o.isInstancedMesh) return; if (!/^cards/.test(o.name)) { if (/^foliage/.test(o.name)) o.geometry.userData.stemOf.slice(0, o.count).forEach((k) => leafy.add(k)); return; }
          const limb = ofLimbs.has(tall(o.geometry)), high = o.geometry.boundingBox.max.y;
          for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); const e = m.elements, p = [e[12], e[13], e[14]], reach = (limb ? onLimb : onShoot)(p), size = high * Math.hypot(e[4], e[5], e[6]); (limb ? whole : twigs).push(p); assert.ok(reach && size < 2 * reach, `${who}, ${level.userData.lodName}: a picture of a ${limb ? 'limb' : 'twig'}, ${size.toFixed(2)} m, where the tree reaches ${reach.toFixed(2)} m`); }
        });
        const [a, b] = [twigs, whole].map((list) => placesOf(list)), bare = shoots.filter((q, k) => !leafy.has(k) && !a(foot(q)) && !(byId.has(q.parentId) && b(foot(byId.get(q.parentId))))).length; assert.ok(bare < 0.3 * shoots.length, `${who}, ${level.userData.lodName}: ${bare} of ${shoots.length} shoots have neither leaves nor a picture`);
        if (key !== 'englishOak') assert.equal(whole.length, 0, `${who}, ${level.userData.lodName}: pictures of limbs where there is room for those of their shoots`);
      }
    }
  }
});
