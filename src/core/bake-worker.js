// Off-main-thread impostor baker. Runs on its OWN thread with its OWN WebGPU
// device/queue (via an OffscreenCanvas), so baking the far-LOD impostor never
// stalls the queue that draws the viewer — the UX stays smooth while a fresh,
// full-resolution (WYSIWYG) impostor is baked for the current plant.
//
// Protocol (main ↔ worker):
//   main → { type:'init', canvas: OffscreenCanvas }
//   worker → { type:'ready', backend }
//   main → { type:'bake', id, impostor:{grid, frameSize}, meshes, bitmaps, center, foliageCfg }  (serializeSource)
//   worker → { type:'baked', id, impostor }  (bakeImpostorAtlas's result: both atlases' coverage-preserving
//            mip chains, built here off the viewer's thread, every level's buffer transferred)
//   worker → { type:'error', id, where, message }

import { WebGPURenderer, Vector3, LinearMipmapLinearFilter } from 'three/webgpu';
import { reconstructSource, bitmapsToTextures } from './bake-transfer.js';
import { bakeImpostorAtlas } from './impostor.js';
import { applyCoverageMipSet, applyCoverageMips, leafRects } from './coverage-mips.js';

// The impostor renders LOD0 at about the size the viewer sees it at the switch
// (a 128-texel view of a 20 m sphere), so its leaf maps are minified ~8x and
// need the same mip chains the viewer's copies have: the foliage set gets step
// 1's coverage-preserving chain at the leaf material's own cutoff (else the alpha
// test aliases into a sparse, dotted crown with the bark showing through), every
// other map the GPU's box chain.
function prepareBakeTextures(assets, cfg, { bloomCut, bloomRects, guestRects }) {
  bloomSheetMips(assets.bloomTexture, [assets.bloomNormal, assets.bloomRoughness], bloomCut, bloomRects);
  bloomSheetMips(assets.guestTexture, [assets.guestNormal, assets.guestRoughness], 0, guestRects);
  const cutoff = cfg?.alphaTest ?? 0.4;
  if (assets.leafTexture) {
    applyCoverageMipSet(assets.leafTexture, [assets.leafNormal, assets.leafRoughness, assets.leafTranslucency], { cutoff, rects: leafRects(cfg), ...(cfg?.fine && { preserveCoverage: false }) });
  }
  for (const k of ['leafDryTexture', 'leafDryestTexture']) if (assets[k]) applyCoverageMips(assets[k], { cutoff });
  for (const t of Object.values(assets)) {
    if (!t?.isTexture || t.mipmaps?.length) continue;
    t.generateMipmaps = true;
    t.minFilter = LinearMipmapLinearFilter;
  }
}
import { makeBarkMaterial, makeThatchBarkMaterial } from './tree.js';
import { makeFoliageMaterial } from './leaf-cards.js';
import { makeYuccaMaterial } from './yucca-leaves.js';
import { makeAgaveMaterial } from './agave-leaves.js';
import { bloomSheetMips, makeBloomMaterial } from './blooms.js';
import { makeCactusSkinMaterial, makeAreoleMaterial } from './cactus-material.js';
import { makeFruitMaterial } from './fruit.js';

let renderer = null;

self.onmessage = async (e) => {
  const msg = e.data || {};
  try {
    if (msg.type === 'init') {
      renderer = new WebGPURenderer({ canvas: msg.canvas, antialias: false });
      await renderer.init();
      self.postMessage({ type: 'ready', backend: renderer.backend?.isWebGPUBackend ? 'webgpu' : 'other' });
      return;
    }

    if (msg.type === 'bake') {
      if (!renderer) throw new Error('renderer not initialised');
      const assets = bitmapsToTextures(msg.bitmaps);
      assets.barkLayers = msg.barkLayers ?? null;
      const center = new Vector3(msg.center[0], msg.center[1], msg.center[2]);
      const cfg = msg.foliageCfg || {};
      prepareBakeTextures(assets, cfg, msg);

      // Rebuild the ACTUAL materials from the transferred textures so the impostor
      // is WYSIWYG with what the viewer draws.
      const buildMat = (kind, side) => {
        if (kind === 'bark') return makeBarkMaterial(assets);
        if (kind === 'thatch') return makeThatchBarkMaterial(assets);
        if (kind === 'bloom') return makeBloomMaterial({ ...assets, bloomGrown: side === 2, bloomCut: msg.bloomCut }); // (grown stalks have open petals: DoubleSide)
        if (kind === 'guest') return makeBloomMaterial({ bloomTexture: assets.guestTexture, bloomNormal: assets.guestNormal, bloomRoughness: assets.guestRoughness, bloomGrown: side === 2 });
        if (kind === 'cactusSkin') return makeCactusSkinMaterial(assets);
        if (kind === 'areoles') return makeAreoleMaterial(assets);
        if (kind === 'agave') return makeAgaveMaterial(assets).material;
        if (kind === 'rosette') return makeYuccaMaterial(assets).material; // returns { material, tints… } — bake needs the material
        if (kind === 'fruit') {
          return makeFruitMaterial({
            map: assets.fruitTexture ?? null,
            normalMap: assets.fruitNormal ?? null,
            roughnessMap: assets.fruitRoughness ?? null,
          });
        }

        // Palm fronds are a merged mesh: keep their mode (no instanced flutter).
        const built = makeFoliageMaterial(assets, { ...cfg, mode: cfg.mode === 'fronds' ? 'fronds' : 'clusters' });
        if (built.centerUniform) built.centerUniform.value.copy(center);
        return built.material;
      };
      const group = reconstructSource(msg, buildMat);

      // Every view frames the plant's bounding sphere, centred ON THE TRUNK AXIS
      // (x = z = 0: plants grow from their origin), so an asymmetric crown (Joshua
      // arms) keeps its trunk on the same line in every view.
      const impostor = await bakeImpostorAtlas(renderer, group, { grid: msg.impostor?.grid, frameSize: msg.impostor?.frameSize, supersample: msg.impostor?.supersample });

      // Transfer every mip level's buffer back (zero-copy).
      const transfers = [];
      for (const ch of ['albedo', 'nd']) for (const level of impostor[ch]) transfers.push(level.data.buffer);
      self.postMessage({ type: 'baked', id: msg.id, impostor }, transfers);

      // tidy: bakeGroupToTextures already removed its scene root; drop the group + textures
      group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose?.(); } });
      for (const t of Object.values(assets)) t?.dispose?.(); // (a map a species lacks is null)
      return;
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: msg.id, where: msg.type, message: String((err && err.stack) || err).slice(0, 600) });
  }
};
