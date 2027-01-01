// exportGLB() of the headless interface (src/api/seedthree.js): a plant's geometry as one file, in plain Node. What stands in it is what the app shows, level by level.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportGLB, generate, statsOf } from '../src/api/seedthree.js';

const open = (buf) => JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, new DataView(buf).getUint32(12, true))));
/** The levels in a file: [{ name, triangles, greener: what share of its triangles is greener than red }]. */
function levelsIn(json) {
  return json.scenes[json.scene ?? 0].nodes.map((i) => json.nodes[i]).map((level) => {
    let triangles = 0, green = 0;
    for (const n of (level.children ?? []).map((k) => json.nodes[k])) for (const p of json.meshes[n.mesh].primitives) {
      const points = json.accessors[p.attributes.POSITION].count, [r, g] = json.materials[p.material].pbrMetallicRoughness.baseColorFactor ?? [1, 1], t = (json.accessors[p.indices].count / 3) * (n.extensions?.EXT_mesh_gpu_instancing ? json.accessors[Object.values(n.extensions.EXT_mesh_gpu_instancing.attributes)[0]].count : 1);
      for (const [what, a] of Object.entries(p.attributes)) assert.equal(json.accessors[a].count, points, `${n.name}: ${what}`);
      assert.ok(n.name.startsWith(level.name), n.name); triangles += t; if (g > r) green += t;
    }
    return { name: level.name, triangles, greener: green / triangles };
  });
}

test('the levels the app shows, each a group by its name, with all its triangles, leaves green and wood brown', async () => {
  for (const [species, controls, phone] of [['whiteOak', {}, false], ['pawpaw', { age: 0.5 }, true], ['japaneseHoneysuckle', {}, true], ['coconutPalm', {}, false], ['rose', {}, false], ['weepingWillow', {}, true]]) {
    const { group } = generate({ species, seed: 7, controls, lod: { mobileTarget: phone } }), { perLod } = statsOf(group), shown = perLod.filter((l) => !l.hiddenInApp), levels = levelsIn(open(await exportGLB(group)));
    assert.deepEqual(levels.map((l) => l.name.replace(/^.*_(?=LOD\d$)/, '')), shown.map((l) => l.name), species); assert.deepEqual(levels.map((l) => l.triangles), shown.map((l) => l.triangles), species);
    for (const l of levels) assert.ok(l.greener > 0.3 && l.greener < 0.999, `${species}, ${l.name}: ${l.greener.toFixed(2)} of it is green`);
  }
  const [{ greener }] = levelsIn(open(await exportGLB(generate({ species: 'saguaro', seed: 7 }).group))); assert.ok(greener > 0.9, 'a saguaro is green');
});

test('a single level, and a file without anything the glTF rules forbid', async () => {
  const { group } = generate({ species: 'redMaple', seed: 2 }), json = open(await exportGLB(group.levels[1].object)); assert.equal(json.scenes[0].nodes.length, 1); assert.ok(json.meshes.every((m) => m.primitives.every((p) => Object.keys(p.attributes).every((k) => ['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(k)))));
});

test('loading the interface asks for no exporter', () => { // (a Deno import map without three/addons/ has no name for one: it is found, or passed, when a file is written)
  const seen = new Set(), walk = (url) => { if (seen.has(url.href)) return; seen.add(url.href); for (const [, from] of readFileSync(url, 'utf8').matchAll(/^(?:import|export)\s[^;]*?from\s+'([^']+)'/gm)) { assert.ok(!from.startsWith('three/addons/exporters'), `${url.pathname} imports ${from}`); if (from.startsWith('.')) walk(new URL(from, url)); } };
  walk(new URL('../src/api/seedthree.js', import.meta.url)); assert.ok(seen.size > 50);
});
