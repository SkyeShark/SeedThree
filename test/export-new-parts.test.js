// What the newer plants are made of arrives in an exported .glb: flower heads, bent fronds on every level, bare wood as a mesh of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DataTexture, MeshStandardMaterial, SRGBColorSpace } from 'three/webgpu';
import { generate, placeholderAssets, SPECIES } from '../src/api/seedthree.js';
import { grownBlooms } from '../src/core/blooms.js';
import { engineMaterials } from '../src/core/engine-materials.js';
import { exportGLB } from '../src/core/export-glb.js';
import { forestBarkMaterial } from '../src/core/tree.js';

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
  for (const species of ['hydrangea', 'lavender', 'mayapple', 'commonMilkweed', 'jackInThePulpit', 'pokeweed', 'jewelweed', 'garlicMustard', 'skunkCabbage']) {
    const { out, group } = await written(species, species === 'skunkCabbage' ? { season: 1 } : {}), slug = group.levels[0].object.name.replace(/_LOD0$/, '');
    for (const k of [0, 1, 2]) { const m = out[`${slug}_LOD${k}_blooms`]; assert.ok(m?.triangles > 50, `${species} LOD${k}: ${Object.keys(out)}`); assert.ok(m.shaded, species); assert.ok(out[`${slug}_LOD${k}_leaves`]?.triangles > 0, `${species} LOD${k}: leaves`); }
    assert.ok(out[`${slug}_LOD0_blooms`].triangles > out[`${slug}_LOD2_blooms`].triangles);
  }
});

test('flowers with an outline of their own are cut at the same place in the grove and in a file', async () => {
  const picture = (srgb, rgb) => { const n = 1024, t = new DataTexture(new Uint8Array(n * n * 4).map((_, i) => (i % 4 < 3 ? rgb[i % 4] : (Math.floor(i / 4) % n) % 256 < 128 ? 255 : 0)), n, n); if (srgb) t.colorSpace = SRGBColorSpace; return t; };
  const grown = (key) => grownBlooms(SPECIES[key].bloomStalks, { albedo: picture(true, [140, 120, 200]), normal: picture(false, [128, 128, 255]), orm: picture(false, [255, 200, 90]) }), assets = { ...placeholderAssets('lavender'), ...grown('lavender') }, { cut } = SPECIES.lavender.bloomStalks;
  assert.ok(cut > 0.3 && cut < 0.6); for (const m of [assets.bloomMat, assets.bloomMat.userData.groveTwin(), forestBarkMaterial(assets.bloomMat)]) { assert.equal(m.alphaTest, cut); assert.ok(m.opacityNode, 'its alpha is the picture\'s'); }
  assert.ok(assets.bloomTexture.mipmaps.length > 2, 'its share of the picture is kept into the distance'); const lilac = grown('lilac'); assert.equal(lilac.bloomMat.alphaTest, 0); assert.equal(lilac.bloomMat.opacityNode, null); assert.equal(lilac.bloomTexture.mipmaps.length, 0);
  // the app's own .glb writes the live material (here without its pictures: Node has no canvas); the files for engines a plain one with its pictures
  const { group } = generate({ species: 'lavender', seed: 3, assets }), bare = new Map(), without = (m) => { if (!bare.has(m)) bare.set(m, Object.assign(Object.create(m), { map: null, normalMap: null, roughnessMap: null, userData: {} })); return bare.get(m); }, materialsOf = async (more) => { const buf = await exportGLB(group, more), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, new DataView(buf).getUint32(12, true)))); return json.nodes.filter((n) => /_blooms$/.test(n.name ?? '')).map((n) => json.materials[json.meshes[n.mesh].primitives[0].material]); };
  for (const m of await materialsOf({ plainOf: engineMaterials() })) { assert.equal(m.alphaMode, 'MASK'); assert.ok(Math.abs(m.alphaCutoff - cut) < 0.01, `${m.alphaCutoff}`); assert.ok(m.doubleSided && m.pbrMetallicRoughness.baseColorTexture && m.normalTexture); }
  group.traverse((o) => { if (o.isMesh) o.material = without(o.material); }); const own = await materialsOf(); assert.equal(own.length, 3); for (const m of own) { assert.equal(m.alphaMode, 'MASK'); assert.equal(m.alphaCutoff, cut); }
});

test('a fern is written leaflet by leaflet on every level', async () => {
  const { out, group } = await written('christmasFern'), drawn = group.levels.map((l) => { let n = 0; l.object.traverse((o) => { if (o.isMesh && /_leaves$/.test(o.name)) n += o.geometry.index.count / 3; }); return n; });
  for (const k of [0, 1, 2]) { assert.equal(out[`Christmas_Fern_LOD${k}_leaves`]?.triangles, drawn[k], `LOD${k}: ${Object.keys(out)}`); assert.ok(drawn[k] > [5000, 3000, 700][k], `LOD${k}: ${drawn[k]}`); }
});

test('an old bristlecone brings its bare wood as a mesh of its own, a young one has none', async () => {
  const old = (await written('bristleconePine')).out, young = (await written('bristleconePine', { age: 0 })).out, bare = (o) => Object.keys(o).filter((n) => /bare_wood/.test(n));
  assert.equal(bare(old).length, 3, Object.keys(old).join()); assert.equal(bare(young).length, 0); assert.ok(old.Bristlecone_Pine_LOD0_bare_wood.triangles > 1000 && old.Bristlecone_Pine_LOD0_branches.triangles > 1000);
});

test('mushrooms on a tree\'s trunk are written with every level', async () => {
  const { out } = await written('whiteOak', { guest: 3, guestAmount: 8 }); for (const k of [0, 1, 2]) { const m = out[`White_Oak_LOD${k}_guests`]; assert.ok(m?.triangles > 30 && m.shaded, `LOD${k}: ${Object.keys(out)}`); }
  assert.ok(out.White_Oak_LOD0_guests.triangles > out.White_Oak_LOD2_guests.triangles * 4);
});

test('a vine that has only begun to grow is written too, though some of its pictures are on no leaf yet', async () => {
  for (const species of ['japaneseHoneysuckle', 'orientalBittersweet']) { const { out, group } = await written(species, { age: 0.05 }), slug = group.levels[0].object.name.replace(/_LOD0$/, ''); for (const k of [0, 1, 2]) assert.ok(Object.keys(out).some((n) => n.startsWith(`${slug}_LOD${k}_`)), `${species} LOD${k}: ${Object.keys(out)}`); }
});
