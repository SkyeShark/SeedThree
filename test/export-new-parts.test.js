// What the newer plants are made of arrives in an exported .glb: flower heads, bent fronds on every level, bare wood as a mesh of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial } from 'three/webgpu';
import { generate } from '../src/api/seedthree.js';
import { exportGLB } from '../src/core/export-glb.js';

globalThis.FileReader ??= class { readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); } readAsDataURL(b) { b.arrayBuffer().then((r) => { this.result = `data:${b.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend?.(); }); } }; // (GLTFExporter's, absent in Node)

/** The meshes of a plant's file: name -> { triangles, shaded: it carries vertex colours }. */
async function written(species, controls = {}) {
  const { group } = generate({ species, seed: 3, controls }), swap = new Map(), plain = (m) => { if (!swap.has(m)) swap.set(m, new MeshStandardMaterial({ name: m.name })); return swap.get(m); }; // (no pictures: Node has no canvas)
  group.traverse((o) => { if (!o.isMesh) return; const layers = o.userData.exportLayers; o.material = plain(o.material); if (layers) o.userData.exportLayers = () => layers().map((l) => { l.material = plain(l.material); return l; }); });
  const buf = await exportGLB(group), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, new DataView(buf).getUint32(12, true)))), out = {};
  for (const n of json.nodes) if (n.mesh != null) out[n.name] = { triangles: json.meshes[n.mesh].primitives.reduce((t, p) => t + json.accessors[p.indices].count / 3, 0), shaded: json.meshes[n.mesh].primitives.every((p) => p.attributes.COLOR_0 != null) };
  return { out, group };
}

test('flower heads are written with every level, their inner shade as vertex colours', async () => {
  for (const species of ['hydrangea', 'lavender', 'mayapple']) {
    const { out, group } = await written(species), slug = group.levels[0].object.name.replace(/_LOD0$/, '');
    for (const k of [0, 1, 2]) { const m = out[`${slug}_LOD${k}_blooms`]; assert.ok(m?.triangles > 50, `${species} LOD${k}: ${Object.keys(out)}`); assert.ok(m.shaded, species); assert.ok(out[`${slug}_LOD${k}_leaves`]?.triangles > 0, `${species} LOD${k}: leaves`); }
    assert.ok(out[`${slug}_LOD0_blooms`].triangles > out[`${slug}_LOD2_blooms`].triangles);
  }
});

test('a fern is written leaflet by leaflet on every level', async () => {
  const { out, group } = await written('christmasFern'), drawn = group.levels.map((l) => { let n = 0; l.object.traverse((o) => { if (o.isMesh && /_leaves$/.test(o.name)) n += o.geometry.index.count / 3; }); return n; });
  for (const k of [0, 1, 2]) { assert.equal(out[`Christmas_Fern_LOD${k}_leaves`]?.triangles, drawn[k], `LOD${k}: ${Object.keys(out)}`); assert.ok(drawn[k] > [5000, 3000, 700][k], `LOD${k}: ${drawn[k]}`); }
});

test('an old bristlecone brings its bare wood as a mesh of its own, a young one has none', async () => {
  const old = (await written('bristleconePine')).out, young = (await written('bristleconePine', { age: 0 })).out, bare = (o) => Object.keys(o).filter((n) => /bare_wood/.test(n));
  assert.equal(bare(old).length, 3, Object.keys(old).join()); assert.equal(bare(young).length, 0); assert.ok(old.Bristlecone_Pine_LOD0_bare_wood.triangles > 1000 && old.Bristlecone_Pine_LOD0_branches.triangles > 1000);
});
