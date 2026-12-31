// Black cherry: a trunk that is no pole under a ragged, open oval; branchlets that stand up to the sky, so that their leaves hang, at life size; a bark
// whose scales stand off the trunk; and a year: white spikes in May, strings of berries green, red and black, October leaves on a thinned crown.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardNodeMaterial, Scene, Vector3 } from 'three/webgpu';
import { generate, getSchema, placeholderAssets } from '../src/api/seedthree.js';
import { keepFruitForms, prepareFruitGeometry } from '../src/core/fruit.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { blackCherry } from '../src/species/black-cherry.js';
import { SPECIES } from '../src/species/index.js';
import { applySpeciesControls, controlsFromSpecies } from '../src/ui/controls.js';

const root = fileURLToPath(new URL('../', import.meta.url)), SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [MAY, JUNE, JULY, AUGUST, TURNING, OCTOBER] = [0, 1, 2, 3, 4, 5];
const json = (path) => JSON.parse(readFileSync(root + path, 'utf8')), recipe = (piece) => json(`scripts/texture/recipes/black_cherry_${piece}.json`);
const asked = (dials) => applySpeciesControls(blackCherry, { ...controlsFromSpecies(blackCherry), ...dials });
const grown = (seed, dials = {}) => generateSkeleton(asked(dials).params, new Rng(`${blackCherry.name}:${seed}`)).stems;
const long = (points) => points.slice(1).reduce((sum, p, i) => sum + p.distanceTo(points[i]), 0), pieces = recipe('shoots').pieces;
const cards = (level, name) => { const out = []; level.object.traverse((o) => { if (o.isInstancedMesh && name.test(o.name)) for (let i = 0; i < o.count; i++) out.push({ of: o.name, at: new Vector3().fromArray(o.instanceMatrix.array, i * 16 + 12), up: new Vector3().fromArray(o.instanceMatrix.array, i * 16 + 4) }); }); return out; };
const shoots = (level) => cards(level, /^foliage/), hung = (level) => cards(level, /^fruit$/);

// The strings of berries as the app loads them: every shape of the file at its real size (boxes stand in for the bodies).
function withStrings() {
  const { forms } = json('assets/fruits/black_cherry_strings.json'), scene = new Scene(), assets = placeholderAssets('blackCherry'); let first = null;
  for (const [name, { dimensionsMeters: [w, h, d] }] of Object.entries(forms)) {
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-w / 2, 0, -d / 2, w / 2, 0, -d / 2, 0, -h, d / 2, 0, 0, d / 2], 3)); g.setAttribute('normal', new Float32BufferAttribute(new Array(12).fill(0.577), 3));
    g.setAttribute('uv', new Float32BufferAttribute([0, 0, 0.3, 0, 0.3, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); const mesh = new Mesh(g); mesh.name = name; scene.add(mesh); first ??= mesh;
  }
  assets.fruitGeo = keepFruitForms(prepareFruitGeometry(first.geometry.clone()), scene, first); assets.fruitMat = new MeshStandardNodeMaterial(); return assets;
}

test('black cherry is registered and owns its pictures, all from free photographs, and they weigh no more than a tree may', () => {
  assert.equal(SPECIES.blackCherry, blackCherry); assert.equal(blackCherry.latin, 'Prunus serotina'); let bytes = statSync(`${root}assets/fruits/black_cherry_strings.glb`).size;
  for (const file of [...['albedo', 'normal', 'roughness', 'translucency'].map((m) => `leaves/black_cherry_shoots_${m}`), ...['albedo', 'normal', 'roughness'].map((m) => `bark/black_cherry_${m}`)]) { assert.ok(existsSync(`${root}assets/${file}.png`), file); bytes += statSync(`${root}assets/${file}.png`).size; }
  assert.ok(bytes < 9.2e6, `${(bytes / 1e6).toFixed(1)} MB`);
  for (const k of 'abc') assert.equal(recipe(`single_${k}`).source.license, 'CC0');
  for (const p of recipe('bark').photos) assert.equal(p.license, 'CC0'); for (const p of Object.values(recipe('flowers').photos)) assert.equal(p.license, 'CC0');
});

test('ten seeds: 15 to 21 m on a clean, winding trunk of 36 to 55 cm, the crown an oval, no two alike', () => {
  const seen = new Set();
  for (const seed of SEEDS) {
    const stems = grown(seed), [trunk] = stems, { stats } = generate({ species: 'blackCherry', seed }), { heightMeters: high, widthMeters, depthMeters } = stats.summary, wide = Math.max(widthMeters, depthMeters);
    const breast = trunk.radii[trunk.points.findIndex((p) => p.y > 1.4)] * 2, limbs = stems.filter((s) => s.level === 1), first = Math.min(...limbs.map((l) => l.points[0].y)), foot = trunk.points[0], line = trunk.points.at(-1).clone().sub(foot).normalize();
    assert.ok(high > 15 && high < 21, `height, seed ${seed}: ${high}`); assert.ok(breast > 0.36 && breast < 0.55, `trunk, seed ${seed}: ${breast}`);
    assert.ok(first > high * 0.27 && first < high * 0.5, `clean below, seed ${seed}: ${first / high}`); assert.ok(wide > high * 0.42 && wide < high * 0.78, `an oval, seed ${seed}: ${wide / high}`);
    const off = Math.max(...trunk.points.map((p) => p.clone().sub(foot).cross(line).length())); assert.ok(off > 0.1 && off < 2.6, `no pole and no hoop, seed ${seed}: ${off.toFixed(2)} m off the straight line`);
    // (no knee: from section to section it turns by a few degrees at most)
    for (let i = 2; i < trunk.points.length; i++) { const a = trunk.points[i - 1].clone().sub(trunk.points[i - 2]).normalize(), b = trunk.points[i].clone().sub(trunk.points[i - 1]).normalize(); assert.ok(a.angleTo(b) < 0.15, `a knee, seed ${seed}, section ${i}: ${((a.angleTo(b) * 180) / Math.PI).toFixed(1)} degrees`); }
    const [near, second, third] = stats.perLod.map((l) => l.triangles); assert.ok(near < 90000 && second < 45000 && third < 15000, `levels, seed ${seed}: ${near}, ${second}, ${third}`); seen.add(`${high.toFixed(2)} ${wide.toFixed(2)}`);
  }
  assert.equal(seen.size, SEEDS.length);
});

test('its branchlets carry leaves of 9 to 13 cm with their stalks, unstretched, and stand up to the sky on every level, so that the leaves hang', () => {
  const { pictures, size: longest } = blackCherry.foliage, { size } = recipe('shoots'); assert.equal(pictures.length, 4);
  for (const [i, { uv: [u0, v0, u1, v1], widthRatio, size: share }] of pictures.entries()) {
    const { leaf, stalk, young, slot: [x, y, w, h] } = pieces[i]; assert.ok((leaf + stalk) * young > 0.08 && leaf + stalk < 0.135, `a leaf of ${leaf + stalk} m`);
    assert.ok(u0 * size >= x && u1 * size <= x + w && (1 - v1) * size >= y && (1 - v0) * size <= y + h, `piece ${i} in its slot`); assert.ok(Math.abs((u1 - u0) / (v1 - v0) / widthRatio - 1) < 0.01, `piece ${i} unstretched`); assert.ok(share * longest > 0.4 && share * longest < 0.65);
  }
  const { group } = generate({ species: 'blackCherry', seed: 2 });
  for (const level of group.levels.slice(0, 2)) { const all = shoots(level); assert.ok(all.length > 4000 && all.length < 14000, `${all.length} branchlets`); assert.ok(all.filter(({ up }) => up.y / up.length() > 0.5).length > all.length * 0.8, 'they stand upright'); }
});

test('the bark stands off the trunk: hundreds of scales on all thick wood, on every side, their lower ends free and close to it, the same ones on every level', () => {
  const own = blackCherry.foliage.accents.map((a, i) => [a, i]).filter(([a]) => a.wood); assert.equal(own.length, 4); const name = new RegExp(`^accent(${own.map(([, i]) => i).join('|')})$`);
  for (const [{ size }] of own) assert.ok(size > 0.03 && size < 0.08, `a scale of ${size} m`);
  for (const seed of [1, 5]) {
    const { group } = generate({ species: 'blackCherry', seed }), [trunk] = grown(seed), [near, second, third] = group.levels.map((l) => cards(l, name)), sides = new Set(), off = []; assert.ok(near.length > 700 && near.length < 4000, `${near.length} scales`);
    assert.equal(second.length, near.length); assert.ok(third.length > near.length * 0.35 && third.length < near.length * 0.65); const there = new Set(near.map(({ at }) => at.toArray().map((v) => v.toFixed(4)).join())); for (const { at } of [...second, ...third]) assert.ok(there.has(at.toArray().map((v) => v.toFixed(4)).join()), 'none moves at a switch');
    // (where a point lies against the trunk at its own height: { from the axis, the trunk's radius, on which side })
    const beside = (q) => { const i = trunk.points.findIndex((p) => p.y > q.y); if (i < 1) return null; const a = trunk.points[i - 1], b = trunk.points[i], t = (q.y - a.y) / (b.y - a.y), axis = a.clone().lerp(b, t); return { from: Math.hypot(q.x - axis.x, q.z - axis.z), r: trunk.radii[i - 1] * (1 - t) + trunk.radii[i] * t, side: Math.atan2(q.z - axis.z, q.x - axis.x) }; };
    for (const { at, up } of near) {
      const held = beside(at), end = beside(at.clone().add(up)); if (!held || !end || held.from < held.r * 0.82 || held.from > held.r * 0.98) continue; // (one on a limb)
      const free = end.from - end.r; off.push(free); sides.add(Math.floor(((held.side / Math.PI + 1) * 8) % 16)); assert.ok(up.y < 0, 'held at its upper end'); assert.ok(free < 0.04, `seed ${seed}: it stands ${(free * 100).toFixed(1)} cm off the trunk`);
    }
    assert.ok(off.length > 400 && off.filter((v) => v > 0.002).length > off.length * 0.6, `seed ${seed}: ${off.filter((v) => v > 0.002).length} of ${off.length} show beside the trunk`);
    assert.equal(sides.size, 16);
  }
});

test('its year: flowers in May and no berry, strings in June, July and August in three colours, hanging plumb, October on fewer and other leaves', () => {
  const dial = getSchema('blackCherry').shape.find(({ key }) => key === 'season'); assert.equal(dial.default, JUNE); assert.deepEqual(Object.values(dial.options), [MAY, JUNE, JULY, AUGUST, TURNING, OCTOBER]);
  const assets = withStrings(), { forms } = json('assets/fruits/black_cherry_strings.json');
  for (const [name, { triangles, dimensionsMeters: [w, h] }] of Object.entries(forms)) { assert.ok(h > 0.08 && h < 0.15 && w < 0.035, `${name}: ${w} by ${h} m`); assert.ok(triangles <= (/_far$/.test(name) ? 170 : /_light$/.test(name) ? 260 : 640), `${name}: ${triangles} triangles`); }
  const year = [MAY, JUNE, JULY, AUGUST, TURNING, OCTOBER].map((season) => { const { group } = generate({ species: 'blackCherry', seed: 3, assets, controls: { season } }), { fruit, foliage } = asked({ season }); return { near: hung(group.levels[0]), second: hung(group.levels[1]), leafy: shoots(group.levels[0]).length, skin: fruit.skin[0], twigs: foliage.accents.filter((a) => !a.wood && a.perBranch > 1).length, wears: foliage.pictures }; });
  for (const [m, { near, second, skin, twigs }] of year.entries()) {
    const bears = [JUNE, JULY, AUGUST].includes(m); assert.equal(near.length > 0, bears, `month ${m}`); if (!bears) { assert.equal(twigs, 0); continue; }
    assert.ok(near.length > 40 && second.length === near.length, `month ${m}: ${near.length} strings, ${second.length} farther off`); assert.ok(Math.abs(skin - (m - JUNE) / 3) < 1e-9); assert.equal(twigs, 1);
    for (const { at, up } of near) { assert.ok(up.y / up.length() > 0.96, 'plumb'); assert.ok(at.y > 1, 'none near the ground'); }
  }
  // in May more than half of the branchlets are in flower, a picture of their own in the atlas's slot for it
  const flowering = (dials) => { const { pictures } = asked({ season: MAY, ...dials }).foliage, all = pictures.reduce((n, p) => n + (p.share ?? 1), 0); return pictures.filter((p) => p.share > 0).reduce((n, p) => n + p.share, 0) / all; };
  assert.equal(year[MAY].wears.length, 5); assert.ok(flowering() > 0.5 && flowering() < 0.7, `${flowering()} in flower`); assert.ok(flowering({ crop: 2 }) > flowering() && flowering({ crop: 0.4 }) < flowering() && flowering({ crop: 0 }) === 0);
  assert.equal(year[JUNE].leafy, year[AUGUST].leafy); assert.ok(year[TURNING].wears.length === 5 && year[TURNING].leafy > year[JUNE].leafy * 0.85); assert.ok(year[OCTOBER].wears.length === 1 && year[OCTOBER].leafy < year[JUNE].leafy * 0.8, `${year[OCTOBER].leafy} of ${year[JUNE].leafy}`);
  const crop = (v) => { const { fruit, foliage } = asked({ crop: v }); return [fruit.maxCount, foliage.accents.filter((a) => !a.wood && a.perBranch > 1).reduce((n, a) => n + a.chance, 0), foliage.accents.filter((a) => a.wood).length]; };
  assert.deepEqual(crop(0).slice(0, 2), [0, 0]); const [poor, usual, rich] = [0.4, 1, 2].map((v) => crop(v)); assert.ok(poor[0] < usual[0] && usual[0] < rich[0] && poor[1] < usual[1] && usual[1] < rich[1]); for (const c of [crop(0), poor, rich]) assert.equal(c[2], 4, 'the bark keeps its scales');
});

test('at the ends of its dials nothing sinks into the ground and nothing floats', () => {
  for (const dials of [{ height: 5 }, { height: 26 }, { levels: 3 }, { branchAngle: 100 }, { branchDensity: 5 }, { trunks: 3 }, { fullness: 1 }, { leafSize: 0.8 }]) for (const seed of [1, 4]) {
    const { group } = generate({ species: 'blackCherry', seed, controls: dials }), all = shoots(group.levels[0]), low = Math.min(...all.map(({ at }) => at.y)); assert.ok(all.length > 300, `${JSON.stringify(dials)} seed ${seed}: ${all.length} branchlets`); assert.ok(low > 0.3, `${JSON.stringify(dials)} seed ${seed}: a branchlet at ${low.toFixed(2)} m`);
  }
  assert.ok(long(grown(1, { height: 26 })[0].points) > long(grown(1, { height: 10 })[0].points) * 1.8);
});
