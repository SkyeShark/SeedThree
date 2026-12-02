import test from 'node:test';
import assert from 'node:assert/strict';

import { generate, getSchema, skeleton, toPreset, fromPreset } from '../src/api/seedthree.js';
import { SPECIES } from '../src/species/index.js';

const lodObject = (group, name) => group.levels.find((l) => l.object.userData.lodName === name).object;
const meshesOf = (obj) => { const out = []; obj.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };

test('date palm grows within budget with a two-material LOD0 (bark + one merged leaves mesh)', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const { group, stats } = generate({ species: 'datePalm', seed });
    assert.equal(stats.summary.lodCount, 3);
    assert.ok(stats.summary.lod0Triangles > 45000, `seed ${seed} too sparse`);
    // Card-economy budget: LOD0 ≤ 90k tris per tree (docs/frond-builder.md §4).
    assert.ok(stats.summary.lod0Triangles <= 90000, `seed ${seed} over budget: ${stats.summary.lod0Triangles}`);
    // A mature, closed crown: 60–120 live fronds.
    const { fronds } = group.userData.palm;
    assert.ok(fronds >= 60 && fronds <= 120, `seed ${seed} frond count ${fronds}`);
    assert.ok(stats.summary.heightMeters >= 9 && stats.summary.heightMeters <= 22, `seed ${seed} height ${stats.summary.heightMeters}`);
    const lod0 = meshesOf(lodObject(group, 'LOD0'));
    // Exactly two material groups, no instancing → the GLB export writes two primitives.
    assert.equal(lod0.length, 2);
    assert.ok(lod0.every((m) => !m.isInstancedMesh));
    const [bark, leaves] = lod0;
    assert.ok(bark.geometry.attributes.aStemCenter, 'bark carries the tube wind attributes');
    assert.ok(leaves.name.endsWith('_LOD0_leaves'));
    assert.ok(leaves.geometry.attributes.aThickness && leaves.geometry.attributes.aWindVec);
    assert.deepEqual(leaves.geometry.userData.exportAttributes, ['position', 'normal', 'uv']);
    for (const v of leaves.geometry.attributes.position.array) assert.ok(Number.isFinite(v));
    // The reduced levels really are reduced.
    const t = (name) => stats.perLod.find((l) => l.name === name).triangles;
    assert.ok(t('LOD1') < t('LOD0') * 0.6 && t('LOD2') < t('LOD1'));
  }
});

test('date palm seeds are distinct individuals and deterministic', () => {
  const a = generate({ species: 'datePalm', seed: 3 });
  const b = generate({ species: 'datePalm', seed: 3 });
  const c = generate({ species: 'datePalm', seed: 4 });
  assert.deepEqual(a.stats.summary, b.stats.summary);
  assert.notDeepEqual(a.stats.summary, c.stats.summary);
  const heights = [1, 2, 3, 4, 5, 6].map((seed) => generate({ species: 'datePalm', seed }).group.userData.palm.height);
  assert.ok(Math.max(...heights) - Math.min(...heights) > 2, 'trunk height should vary by seed');
});

test('date palm dials: dates off, skirt, and forking stays disabled', () => {
  const on = generate({ species: 'datePalm', seed: 2 }).stats.summary.lod0Triangles;
  const off = generate({ species: 'datePalm', seed: 2, controls: { dates: 0 } }).stats.summary.lod0Triangles;
  assert.ok(off < on, 'dates add bunch cards');
  const skirt = generate({ species: 'datePalm', seed: 2, controls: { deadSkirt: 1 } });
  assert.ok(skirt.group.userData.palm.dead > 25, 'full dial = a thick unpruned skirt');
  const sk = skeleton({ species: 'datePalm', seed: 2 });
  assert.equal(sk.generator, 'dichotomous-trunk+fronds');
  const { group } = generate({ species: 'datePalm', seed: 2 });
  assert.ok(group.userData.stems.every((s) => s.children.length <= 1), 'the trunk never forks');
});

test('date palm dead skirt shades out from the trunk, not down from the crown dome', () => {
  const { group } = generate({ species: 'datePalm', seed: 2, controls: { deadSkirt: 1 } });
  const leaves = meshesOf(lodObject(group, 'LOD0')).find((m) => m.name.endsWith('_leaves'));
  const { aSkirt, normal, position } = leaves.geometry.attributes;
  assert.ok(aSkirt, 'the leaves carry the skirt flag');
  let skirt = 0, live = 0, down = 0;
  for (let i = 0; i < aSkirt.count; i++) {
    if (aSkirt.getX(i) === 1) {
      skirt++;
      if (normal.getY(i) < 0) down++; // an engine-facing normal pointing at the ground shades the skirt black
    } else live++;
  }
  assert.ok(skirt > 1000 && live > skirt, `skirt ${skirt} / live ${live} vertices`);
  assert.equal(down, 0, `${down} skirt normals point down`);
  assert.equal(aSkirt.count, position.count);
});

test('date palm dead skirt hangs clear of the trunk, never through it', () => {
  // Each dead frond leaves the trunk at its base and hangs out and down beside it: no dead leaflet vertex lies
  // inside the trunk (its tapered stems) on the meshed rungs, at the default skirt or the full one.
  for (const controls of [{}, { deadSkirt: 1 }]) {
    for (const seed of [1, 2, 3]) {
      const { group } = generate({ species: 'datePalm', seed, controls });
      const segs = [];
      for (const s of group.userData.stems) {
        for (let i = 0; i + 1 < s.points.length; i++) segs.push([s.points[i], s.points[i + 1], s.radii[i], s.radii[i + 1]]);
      }
      for (const name of ['LOD0', 'LOD1']) {
        const leaves = meshesOf(lodObject(group, name)).find((m) => m.geometry.attributes.aSkirt);
        const { position, aSkirt } = leaves.geometry.attributes;
        let worst = 0;
        for (let i = 0; i < position.count; i++) {
          if (aSkirt.getX(i) !== 1) continue;
          const px = position.getX(i), py = position.getY(i), pz = position.getZ(i);
          for (const [a, b, ra, rb] of segs) {
            const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
            const apx = px - a.x, apy = py - a.y, apz = pz - a.z;
            const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / (abx * abx + aby * aby + abz * abz)));
            const d = Math.hypot(apx - abx * t, apy - aby * t, apz - abz * t);
            worst = Math.max(worst, ra + (rb - ra) * t - d);
          }
        }
        assert.ok(worst < 0.005, `seed ${seed} ${name} ${JSON.stringify(controls)}: a dead leaflet ${(worst * 100).toFixed(1)} cm inside the trunk`);
      }
    }
  }
});

test('date palm schema + presets round-trip', () => {
  const schema = getSchema('datePalm');
  assert.ok(schema.shape.some((k) => k.key === 'dates'));
  assert.ok(schema.advanced.some((k) => k.key === 'vFold'));
  const preset = toPreset({ species: 'datePalm', seed: 7, controls: { lean: 20 } });
  const back = fromPreset(JSON.parse(JSON.stringify(preset)));
  assert.equal(back.seed, 7);
  assert.equal(back.controls.lean, 20);
});

test('date palm LOD0 budget holds across the seed population', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const t = generate({ species: 'datePalm', seed }).stats.summary.lod0Triangles;
    assert.ok(t <= 90000, `seed ${seed} over budget: ${t}`);
  }
});

test('date palm bark atlas: the trunk stays in its region, crown tubes sample the strips', () => {
  const f = SPECIES.datePalm.foliage, ba = SPECIES.datePalm.params.barkAtlas;
  const { group } = generate({ species: 'datePalm', seed: 3 });
  const bark = meshesOf(lodObject(group, 'LOD0'))[0];
  const uv = bark.geometry.attributes.uv.array;
  const strip0 = Math.min(f.rachisUV[0], f.peduncleUV[0]), strip1 = Math.max(f.rachisUV[2], f.peduncleUV[2]);
  let inStrips = 0;
  for (let i = 0; i < uv.length; i += 2) {
    const u = uv[i];
    const ok = (u >= -1e-5 && u <= ba.regionU + 1e-5) || (u >= strip0 - 1e-5 && u <= strip1 + 1e-5);
    assert.ok(ok, `bark uv u=${u} samples the gutter/outside the atlas`);
    if (u >= strip0 - 1e-5) inStrips++;
  }
  assert.ok(inStrips > 1000, 'live rachis + peduncles sample the colour strips');
});

test('date palm LOD0 hangs the modelled bunch at each stalk end; the lighter rungs keep the cards', async () => {
  const { BoxGeometry, MeshBasicMaterial } = await import('three');
  const { placeholderAssets } = await import('../src/api/seedthree.js');
  const withMesh = placeholderAssets('datePalm');
  // a stand-in for the bunch GLB: its origin at the rachis top, hanging 0.6 m below it
  const geo = new BoxGeometry(0.25, 0.6, 0.25).translate(0, -0.3, 0);
  geo.userData.hangLength = 0.6;
  withMesh.fruitGeo = geo; withMesh.fruitMat = new MeshBasicMaterial();
  const on = generate({ species: 'datePalm', seed: 3, assets: withMesh });
  const cards = generate({ species: 'datePalm', seed: 3 });
  const lod0 = lodObject(on.group, 'LOD0');
  const fruit = meshesOf(lod0).find((m) => m.isInstancedMesh && m.name === 'fruit');
  assert.ok(fruit, 'LOD0 carries the bunch instances');
  assert.equal(fruit.count, 5);
  assert.ok(fruit.geometry.attributes.aWindVec && fruit.geometry.attributes.aAnchorPos, 'bunches sway with the crown');
  // each bunch hangs from a stalk end: the instance origins are the layout's bunch tops
  const tops = on.group.userData.palm.bunchTops;
  const { Matrix4, Vector3 } = await import('three');
  const m = new Matrix4(), p = new Vector3();
  for (let i = 0; i < fruit.count; i++) {
    fruit.getMatrixAt(i, m); p.setFromMatrixPosition(m);
    assert.ok(tops.some((t) => p.distanceTo(new Vector3(...t)) < 0.01), `bunch ${i} hangs from a stalk end`);
  }
  // the stalks stay: LOD0's bark is the same with the modelled bunches as with the cards
  const bark = (g, lod) => meshesOf(lodObject(g, lod)).find((x) => !x.isInstancedMesh && !x.name.endsWith('_leaves'));
  assert.equal(bark(on.group, 'LOD0').geometry.index.count, bark(cards.group, 'LOD0').geometry.index.count, 'LOD0 keeps the fruit stalks');
  // the crossed bunch cards are gone from LOD0's leaves, kept on LOD1
  const leaves = (g, lod) => meshesOf(lodObject(g, lod)).find((x) => x.name.endsWith('_leaves'));
  assert.ok(leaves(on.group, 'LOD0').geometry.index.count < leaves(cards.group, 'LOD0').geometry.index.count, 'no bunch cards at LOD0');
  assert.equal(leaves(on.group, 'LOD1').geometry.index.count, leaves(cards.group, 'LOD1').geometry.index.count, 'LOD1 keeps its cards');
});

test('date palm fruit: peduncles in the bark slot, bunches hang from them', () => {
  const on = generate({ species: 'datePalm', seed: 3 });
  const off = generate({ species: 'datePalm', seed: 3, controls: { dates: 0 } });
  assert.equal(on.group.userData.palm.peduncles, 5);
  assert.equal(off.group.userData.palm.peduncles, 0);
  const tris = (g) => meshesOf(lodObject(g, 'LOD0')).map((m) => m.geometry.index.count / 3);
  const [barkOn, leavesOn] = tris(on.group), [barkOff, leavesOff] = tris(off.group);
  assert.ok(barkOn > barkOff, 'stalks are bark geometry');
  assert.ok(leavesOn > leavesOff, 'bunch cards are leaves geometry');
  assert.equal(meshesOf(lodObject(on.group, 'LOD0')).length, 2, 'still exactly two meshes');
});

test('date palm boots stand out of the trunk under the crown, pointing up, on the mesh rungs only', async () => {
  const { Vector3 } = await import('three');
  const { layoutCrown, buildCrownGeometry, FROND_LOD_SPECS } = await import('../src/core/frond-builder.js');
  const { Rng } = await import('../src/core/rng.js');
  const cfg = SPECIES.datePalm.foliage;
  // a straight 10 m trunk, its crown seat at the top
  const top = { pos: new Vector3(0, 10, 0), dir: new Vector3(0, 1, 0), radius: 0.24 };
  const base = { pos: new Vector3(0, 0, 0), radius: 0.3 };
  const lay = (c) => layoutCrown(top, base, c, new Rng('boots:test'));
  const on = lay(cfg), off = lay({ ...cfg, bootCount: 0 });
  assert.equal(on.boots.length, cfg.bootCount, 'one boot per bootCount');
  // the rest of the crown is where it was without them
  assert.deepEqual(on.fronds.map((f) => f.base.toArray()), off.fronds.map((f) => f.base.toArray()), 'fronds unmoved');
  assert.deepEqual(on.bunches.map((b) => b.top.toArray()), off.bunches.map((b) => b.top.toArray()), 'bunches unmoved');
  for (const b of on.boots) {
    const radial = Math.hypot(b.base.x, b.base.z);
    assert.ok(radial > 0.15 && radial < 0.3, `seated on the trunk's surface (${radial.toFixed(2)} m out)`);
    assert.ok(b.base.y < 10 && b.base.y > 10 - cfg.crownDepth - cfg.bootDepth - 0.2, `in the band under the crown (y ${b.base.y.toFixed(2)})`);
    assert.ok(b.elev > 0 && b.elev < (45 * Math.PI) / 180, 'pointing up along the trunk, out from it');
  }
  // geometry on the mesh rungs (LOD1 no more than LOD0), none on the card rungs
  const tris = (g) => (g ? g.index.count / 3 : 0);
  const bark = (layout, spec, opts = {}) => tris(buildCrownGeometry(layout, cfg, spec, opts).bark);
  const d0 = bark(on, FROND_LOD_SPECS.LOD0) - bark(off, FROND_LOD_SPECS.LOD0);
  const d1 = bark(on, FROND_LOD_SPECS.LOD1) - bark(off, FROND_LOD_SPECS.LOD1);
  assert.ok(d0 > 600 && d0 < 2500, `boots at LOD0: ${d0} triangles`);
  assert.ok(d1 > 0 && d1 <= d0, `boots at LOD1: ${d1} triangles`);
  assert.equal(bark(on, FROND_LOD_SPECS.LOD2, { pedunclesOnly: true }), bark(off, FROND_LOD_SPECS.LOD2, { pedunclesOnly: true }), 'card rungs: none');
});
