// Cones on the conifers (scripts/make_cones.py, core/fruit.js `seats`): each species its own, on the pictured wood below a year's shoot or hanging from a
// side twig, clear of the branches and of one another; two dials; another tree with every seed; triangles in bounds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, MeshStandardNodeMaterial, Quaternion, Scene, Vector3 } from 'three/webgpu';
import { generate, getSchema, placeholderAssets } from '../src/api/seedthree.js';
import { countFruit, keepFruitForms, prepareFruitGeometry } from '../src/core/fruit.js';
import { generateSkeleton } from '../src/core/weber-penn.js';
import { Rng } from '../src/core/rng.js';
import { SPECIES } from '../src/species/index.js';

const root = fileURLToPath(new URL('../', import.meta.url)), [NONE, YOUNG, RIPE] = [0, 1, 2];
// what a flora says of them: how long a closed or open cone is (m, with its short stalk), how it stands
const OF = {
  pine: { file: 'ponderosa', latin: 'Pinus ponderosa', long: [0.075, 0.13] },
  loblolly: { file: 'loblolly', latin: 'Pinus taeda', long: [0.065, 0.13] },
  douglasFir: { file: 'douglas_fir', latin: 'Pseudotsuga menziesii', long: [0.055, 0.1], hangs: true },
  bristleconePine: { file: 'bristlecone', latin: 'Pinus longaeva', long: [0.06, 0.1] },
};
const json = (path) => JSON.parse(readFileSync(root + path, 'utf8')), wearing = Object.keys(OF).filter((key) => SPECIES[key].fruit);

/** The file as the app's loader hands it to the core: the first mesh is the fruit, the others its forms. */
function cones(file) {
  const b = readFileSync(`${root}assets/fruits/${file}_cones.glb`), n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = b.subarray(28 + n), scene = new Scene();
  const read = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = a.componentType === 5126 ? Float32Array : Uint16Array, k = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], at = bin.byteOffset + v.byteOffset; return new BufferAttribute(new T(bin.buffer.slice(at, at + a.count * k * T.BYTES_PER_ELEMENT)), k); };
  const meshes = j.nodes.map((o) => {
    const p = j.meshes[o.mesh].primitives[0], g = new BufferGeometry(); g.setAttribute('position', read(p.attributes.POSITION)); g.setAttribute('normal', read(p.attributes.NORMAL)); g.setAttribute('uv', read(p.attributes.TEXCOORD_0)); g.setIndex(read(p.indices));
    const m = new Mesh(g, new MeshStandardNodeMaterial()); m.name = o.name; scene.add(m); return m;
  });
  scene.updateMatrixWorld(true);
  return { json: j, meshes, geometry: keepFruitForms(prepareFruitGeometry(meshes[0].geometry.clone()), scene, meshes[0]) };
}
const files = Object.fromEntries(Object.entries(OF).map(([key, { file }]) => [key, cones(file)]));
const grown = (species, seed, controls = {}) => { const assets = placeholderAssets(species); assets.fruitGeo = files[species].geometry; assets.fruitMat = new MeshStandardNodeMaterial(); return generate({ species, seed, assets, controls }).group; };

/** Every cone of a level: where its stalk begins, which way it points, its size and form. */
function borne(level) {
  const out = [], M = new Matrix4();
  level.object.traverse((o) => { if (o.name === 'fruit') for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); const foot = new Vector3(), turn = new Quaternion(), size = new Vector3(); M.decompose(foot, turn, size); out.push({ foot, size: size.x, form: o.userData.form, points: new Vector3(0, -1, 0).applyQuaternion(turn), box: o.geometry.boundingBox }); } });
  return out;
}
const reach = ({ foot, points, size, box }, share) => foot.clone().addScaledVector(points, -box.min.y * size * share);
const between = (p, a, b) => { const d = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(d) / Math.max(1e-12, d.lengthSq()))); return a.clone().addScaledVector(d, t).distanceTo(p); };

test('every conifer owns its cones: several grown ones and one young, each with a light twin, over pictures from free photographs', () => {
  for (const [key, { file, latin, long }] of Object.entries(OF)) {
    const recipe = json(`scripts/texture/recipes/${file}_cones.json`), { meshes, json: glb } = files[key];
    assert.equal(recipe.species, latin); for (const p of recipe.photos) assert.match(p.license, /^(CC0|public domain)$/i, `${file}: ${p.id}`);
    assert.ok(['ripe_a', 'ripe_b', 'old', 'young'].flatMap((name) => [name, `${name}_light`]).concat('far', 'far_old', 'far_young').every((name) => meshes.some((m) => m.name === name)), `${file}: ${meshes.map((m) => m.name)}`); assert.equal(glb.images.length, 3);
    for (const { name, geometry: g } of meshes) {
      const tris = g.index.count / 3; g.computeBoundingBox(); const { min, max } = g.boundingBox, high = max.y - min.y;
      assert.ok(name.startsWith('far') ? tris <= 40 : name.endsWith('light') ? tris > 130 && tris < 380 : tris > 380 && tris < 700, `${file} ${name}: ${tris} triangles`);
      assert.ok(high > long[0] && high < long[1], `${file} ${name}: ${high} m long`); assert.ok(max.x - min.x < high && max.x - min.x > high * 0.3, `${file} ${name}: longer than wide`);
      const top = Array.from({ length: g.attributes.position.count }, (_, i) => new Vector3().fromBufferAttribute(g.attributes.position, i)).filter((p) => p.y > max.y - 1e-5); // the stalk's end, over the middle: where fruit.js holds it
      assert.ok(top.every((p) => Math.hypot(p.x - (min.x + max.x) / 2, p.z - (min.z + max.z) / 2) < 0.004), `${file} ${name}: held by its stalk`);
      for (let i = 0; i < g.attributes.uv.count; i++) for (const v of [g.attributes.uv.getX(i), g.attributes.uv.getY(i)]) assert.ok(v >= 0 && v <= 1);
    }
    const shapes = meshes.filter((m) => !m.name.startsWith('far')).map((m) => m.geometry.attributes.position.array); for (const a of shapes) for (const b of shapes) assert.ok(a === b || a.length !== b.length || a.some((v, i) => Math.abs(v - b[i]) > 1e-3), `${file}: no two alike`);
  }
});

test('the dials: none, young and closed, ripe and open; and how many', () => {
  for (const key of wearing) {
    const dials = getSchema(key).shape, kind = dials.find((d) => d.key === 'cones'), many = dials.find((d) => d.key === 'coneCount');
    assert.equal(kind.default, RIPE); assert.deepEqual(Object.values(kind.options), [NONE, YOUNG, RIPE]); assert.ok(many.default >= 50 && many.default <= 180, `${key}: ${many.default}`);
    const near = (controls) => borne(grown(key, 5, controls).levels[0]), kinds = (list) => [...new Set(list.map((c) => c.form.replace(/_light$/, '')))].sort();
    assert.equal(near({ cones: NONE }).length, 0); assert.equal(near({ cones: NONE, coneCount: 50 }).length, 0); assert.equal(near({ coneCount: 0 }).length, 0);
    const ripe = near({}), young = near({ cones: YOUNG }); assert.equal(ripe.length, many.default); assert.deepEqual(kinds(ripe), ['old', 'ripe_a', 'ripe_b']); assert.equal(ripe.filter((c) => !c.form.endsWith('light')).length, 24, 'the best seen two dozen in full, the others their light twins');
    assert.equal(young.length, many.default); assert.deepEqual(kinds(young), ['young']);
    const s = { ...SPECIES[key] }; s.controls.find((d) => d.key === 'cones').set(s, YOUNG); assert.ok(!s.fruit.wood, `${key}: young ones on last year's shoots only`); assert.equal(near({ coneCount: 12 }).length, 12); assert.ok(near({ coneCount: 200 }).length > 185);
  }
});

test('another seed, other cones: their places, turns and sizes', () => {
  for (const key of wearing) {
    const [a, again, b] = [3, 3, 4].map((seed) => borne(grown(key, seed).levels[0])), at = (list) => list.map((c) => [...c.foot.toArray(), ...c.points.toArray(), c.size].map((v) => v.toFixed(4)).join());
    assert.deepEqual(at(a), at(again)); const known = new Set(at(a)); assert.ok(at(b).every((c) => !known.has(c)));
    const sizes = a.map((c) => c.size); assert.ok(Math.max(...sizes) / Math.min(...sizes) > 1.12, `${key}: of ${Math.min(...sizes)} to ${Math.max(...sizes)}`);
  }
});

test('they sit on the pictured wood, clear of the branches and of one another, the pines\' to all sides, the Douglas fir\'s hanging in its upper half', () => {
  for (const key of wearing) for (const seed of [1, 6]) {
    const species = SPECIES[key], { seats } = species.fruit, group = grown(key, seed), list = borne(group.levels[0]), corner = [new Vector3(), new Vector3(), new Vector3()], M = new Matrix4(), places = new Map(), cell = (p) => [p.x, p.y, p.z].map((v) => Math.round(v / 0.05));
    group.levels[0].object.traverse((o) => {
      if (!o.isInstancedMesh || !/^foliage/.test(o.name)) return; const own = seats[Number(o.name.slice(7) || 0)], q = o.geometry.attributes.position, ix = o.geometry.index;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); [0, 1, 5].forEach((k, e) => corner[e].fromBufferAttribute(q, ix.getX(k)).applyMatrix4(M)); for (const [u, v] of own) { const p = corner[0].clone().addScaledVector(corner[1].clone().sub(corner[0]), u).addScaledVector(corner[2].clone().sub(corner[0]), v), id = cell(p).join(); places.set(id, [...(places.get(id) ?? []), p]); } }
    });
    const nearest = (p) => { let d = Infinity; const [x, y, z] = cell(p); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const s of places.get([x + i, y + j, z + k].join()) ?? []) d = Math.min(d, s.distanceTo(p)); return d; };
    const { stems } = generateSkeleton((species.resolve ? species.resolve(species) : species).params, new Rng(`${species.name}:${seed}`)), onBark = (p) => stems.some((s) => s.points[0].distanceTo(p) < s.length + 0.2 && s.points.some((q, i) => { if (!i) return false; const a = s.points[i - 1], d = q.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(d) / d.lengthSq())); return Math.abs(between(p, a, q) - (s.radii[i - 1] + (s.radii[i] - s.radii[i - 1]) * t)) < 0.005; }));
    const barked = list.filter((c) => nearest(c.foot) >= 0.002); for (const c of barked) assert.ok(species.fruit.wood && onBark(c.foot), `${key} ${seed}: a stalk ends ${nearest(c.foot)} m from the wood it should sit on`);
    if (species.fruit.wood) assert.ok(barked.length > list.length * 0.15 && barked.length < list.length * 0.5 && barked.every((c) => c.form.startsWith('old')), `${key} ${seed}: ${barked.length} old ones on bare wood`);
    if (!species.resolve) {
      for (const c of list) if (!barked.includes(c)) for (const share of [0.45, 0.7, 1]) { const p = reach(c, share); for (const s of stems) if (s.points[0].distanceTo(p) < s.length + 0.3) for (let i = 1; i < s.points.length; i++) assert.ok(between(p, s.points[i - 1], s.points[i]) > Math.max(s.radii[i - 1], s.radii[i]) + 0.01, `${key} ${seed}: a cone in the wood`); }
    }
    list.forEach((a, i) => list.slice(i + 1).forEach((b) => assert.ok(reach(a, 0.6).distanceTo(reach(b, 0.6)) > 0.034, `${key} ${seed}: two in one place`)));
    const downward = list.map((c) => -c.points.y), mean = downward.reduce((x, y) => x + y, 0) / list.length;
    if (OF[key].hangs) {
      assert.ok(downward.every((v) => v > 0.93), `${key}: hanging`); const crown = group.levels[0].object.children.find((o) => o.name === 'foliage'); crown.computeBoundingBox(); const { min, max } = crown.boundingBox;
      assert.ok(list.filter((c) => c.foot.y > (min.y + max.y) / 2).length > list.length * 0.55, `${key} ${seed}: most in the upper half`);
    } else assert.ok(mean > 0.15 && mean < 0.75 && Math.min(...downward) < 0.1, `${key} ${seed}: to all sides, drawn a little down by their weight: ${mean}`);
    const spread = list.map((c) => c.foot.y); assert.ok(Math.max(...spread) - Math.min(...spread) > 4, `${key}: all over the crown`);
  }
});

test('the near level grows by some forty thousand triangles at most, the middle one keeps every cone as a light body, the far one has none', () => {
  for (const key of wearing) for (const seed of [3, 7]) {
    const group = grown(key, seed), [near, middle, far] = group.levels.map((l) => borne(l)), tris = group.levels.map((l) => { let n = 0; l.object.traverse((o) => { if (o.name === 'fruit') n += (o.geometry.index.count / 3) * o.count; }); return n; });
    assert.ok(tris[0] > 15000 && tris[0] < 42000, `${key} ${seed}: ${tris[0]}`); assert.ok(tris[1] < 6500, `${key} ${seed}: ${tris[1]}`); assert.equal(far.length, 0);
    assert.equal(middle.length, near.length); assert.ok(middle.every((c) => c.form.startsWith('far') && near.some((o) => o.foot.distanceTo(c.foot) < 1e-4)), 'each where the near one has it');
    const head = group.levels[0].object.children.find((o) => o.name === 'fruit'), { triangles, count } = countFruit(head); assert.deepEqual([triangles, count], [tris[0], near.length]);
  }
});

test('the files are there for the app, and say what they are', () => {
  for (const { file } of Object.values(OF)) {
    assert.ok(existsSync(`${root}assets/fruits/${file}_cones.glb`)); const about = json(`assets/fruits/${file}_cones.json`); assert.equal(about.asset, `${file}_cones`); assert.ok(about.forms.ripe_a.triangles > 300);
  }
});
