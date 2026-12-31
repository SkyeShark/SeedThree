import * as THREE from 'three/webgpu';
import './core/instancing.js'; // one shader program per material, not per instanced mesh (before any mesh is drawn)
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareFruitGeometry, keepFruitForms, makeFruitMaterial, makeAtlasFruitGeometry, makeAtlasFruitGeometryLow } from './core/fruit.js';
import { fruitUrl } from './core/fruit-assets.js';
import { buildTree, makeBarkMaterial, makeThatchBarkMaterial, forestBarkMaterial, barkLayersFor, MESHQ_DEFAULT } from './core/tree.js';
import { CloseShadowNode } from './core/close-shadow.js';
import { makeFoliageMaterial } from './core/leaf-cards.js';
import { bakeFrondCards } from './core/frond-builder.js';
import { makeRosetteMaterial } from './core/agave-leaves.js';
import { prepareBlooms, grownBlooms } from './core/blooms.js';
import { makeCactusSkinMaterial, makeAreoleMaterial } from './core/cactus-material.js';
import { buildEnvironment } from './core/environment.js';
import { buildTerrainArrays, buildTerrainMaterial } from './core/terrain-material.js';
import { buildVolumetricClouds } from './core/clouds.js';
import { bakeImpostor, bakeSamples, createImpostor, disposeBillboard, impostorOf, lightThroughColour, meanFoliageRoughness, calibrateImpostorCoverage, calibrateImpostorTone, calibrateCardTone, calibrateCardCoverage } from './core/impostor.js';
import { IMPOSTOR_DEFAULTS } from './core/impostor-layout.js';
import { applyFoliageAssetMips, applyCoverageMips } from './core/coverage-mips.js';
import { serializeSource } from './core/bake-transfer.js';
import { bakeBranchCards, disposeBranchCards, forestCardMaterial } from './core/branch-cards.js';
import { makeHorizonSampler, horizonHazeFactor, HORIZON_TERRAIN } from './core/horizon-terrain.js';
import { FOREST_BANDS } from './core/forest-scatter.js';
import { applyCanopyShell, floorShadeAttribute } from './core/canopy-shell.js';
import { growForestSpecies, assembleHorizonForest, farCrown } from './core/horizon-forest.js';
import { FOREST_MIXES, DEFAULT_FOREST_MIX } from './species/mixes.js';
import { buildRocks } from './core/rocks.js';
import { buildFallenLimbs } from './core/fallen-limbs.js';
import { buildGrass } from './core/grass.js';
import { buildScrub } from './core/scrub.js';
import { windStrength, windSpeed, sunDirectionUniform, WIND_DIR } from './core/wind.js';
import { Rng } from './core/rng.js';
import { downloadGLB, saveFile } from './core/export-glb.js';
import { SPECIES, DEFAULT_SPECIES } from './species/index.js';
import { barkUrl, leafUrl, groundUrl } from './core/textures.js';
import { controlsFromSpecies, applySpeciesControls, buildGUI } from './ui/controls.js';
import { mountPanelFX } from './ui/panel-fx.js';
import { stayCurrent } from './ui/stay-current.js';
import { mountAmbience } from './audio/ambience.js';
import './ui/theme.css';
import { fog as tslFog, positionWorld, uniform, float, pass, mrt, output, normalView, mix, vec3, vec4, cameraPosition } from 'three/tsl';
import { N8AONode } from './vendor/n8ao/N8AONode.js';

const hud = document.getElementById('hud');
const errBox = document.getElementById('err');
const fail = (msg) => { errBox.style.display = 'grid'; errBox.textContent = msg; console.error(msg); };
const renewIfOutdated = stayCurrent(); // called when something did not load: a page older than the published one loads itself anew (ui/stay-current.js)

// Loading overlay — shown only for the UNAVOIDABLE slow paths (species switch:
// fresh build + grove rebuild + billboard bake all recompile GPU pipelines).
// Hero settings/seed edits reuse meshes and stay instant, so they never show it.
const loadingBox = document.getElementById('loading');
const loadingMsg = loadingBox?.querySelector('.msg');
const loadingBar = loadingBox?.querySelector('.bar-fill');
// Same living-sap-veins GPU background as the options panel, behind the loader
// card — the loop self-fits each frame so the initially-hidden card sizes fine.
const loadingCard = loadingBox?.querySelector('.card');
if (loadingCard) mountPanelFX(loadingCard);
const showLoading = () => { loadingBox?.classList.remove('fade'); loadingBox?.classList.add('on'); };
// Fade out (opacity is compositor-driven, so the fade stays smooth even if the
// main thread is still settling), then drop display:none once it's faded.
const hideLoading = () => {
  if (!loadingBox) return;
  loadingBox.classList.add('fade');
  setTimeout(() => loadingBox.classList.remove('on', 'fade'), 450);
};
// Two rAFs guarantee the browser actually PAINTS the overlay before we hand the
// main thread to the blocking pipeline compile (one rAF only queues it).
const nextPaint = () => new Promise((r) => {
  let done = false; const fin = () => { if (!done) { done = true; r(); } };
  requestAnimationFrame(() => requestAnimationFrame(fin));
  setTimeout(fin, 300); // fallback: a backgrounded/throttled tab pauses rAF — don't hang
});
// Hold the overlay until the render loop is producing FAST frames again — i.e.
// the compile freeze is genuinely over. Path-agnostic: it doesn't matter which
// pipeline compiled or in which render() call (the loop's sync render, not our
// renderAsync, is where the heavy Joshua SSS pipelines actually stall). We just
// don't lift the overlay until frames are smooth. Capped so it can never hang.
const waitForSmoothFrames = async (need = 2, quickMs = 100, maxWait = 9000) => {
  let quick = 0, waited = 0;
  while (quick < need && waited < maxWait) {
    const t = performance.now();
    await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 500); }); // setTimeout: survive a paused/backgrounded tab
    const dt = performance.now() - t;
    waited += dt;
    quick = dt < quickMs ? quick + 1 : 0; // a slow frame = still compiling → reset
  }
};
// Progress bar + live step label. setStage writes the text/width; stageStep also
// YIELDS a paint so each step is SEEN before the next blocking chunk runs (a
// synchronous shader compile can't repaint mid-freeze — the bar would just jump).
const setStage = (text, frac) => {
  if (loadingMsg && text != null) loadingMsg.textContent = text;
  if (loadingBar && frac != null) loadingBar.style.width = `${Math.round(frac * 100)}%`;
};
const stageStep = async (text, frac) => { setStage(text, frac); await nextPaint(); };

// ---- texture loading (cached per species) --------------------------------
const loader = new THREE.TextureLoader();
async function loadTex(url, srgb) {
  if (!url) return null;
  const tex = await loader.loadAsync(url);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}
// The grass blades' maps (scripts/texture/grass_blade.py), loaded once and kept across biome swaps; a map that fails
// to load is null, and grass.js falls back to its authored gradient for it.
let grassBladeMaps = null;
async function loadGrassBladeMaps() {
  if (!grassBladeMaps) {
    const map = (name, srgb) => loadTex(groundUrl(`grass_blade_${name}.png`), srgb).catch(() => null);
    const [albedo, normal, roughness, translucency] = await Promise.all([
      map('albedo', true), map('normal', false), map('roughness', false), map('translucency', false),
    ]);
    grassBladeMaps = { albedo, normal, roughness, translucency };
  }
  return grassBladeMaps;
}
const assetCache = new Map();
async function loadSpeciesAssets(species, sunLight = null) {
  if (assetCache.has(species.name)) return assetCache.get(species.name);
  const base = species.bark.replace('_albedo.png', '');
  // Strip an optional _albedo suffix so `foo_albedo.png` → derived `foo_normal.png`
  // (matches how the user names rosette maps), while `white_oak_single.png` →
  // `white_oak_single_normal.png` still works.
  const leafBase = species.leaf.replace(/(_albedo)?\.png$/, '');
  // Derived leaf maps are optional per species (yucca has only the atlas).
  const opt = (url, srgb) => loadTex(url, srgb).catch(() => null);
  const [barkTexture, barkNormal, barkRoughness, leafTexture, leafTranslucency, leafNormal, leafRoughness] = await Promise.all([
    loadTex(barkUrl(species.bark), true),
    opt(barkUrl(`${base}_normal.png`), false),
    opt(barkUrl(`${base}_roughness.png`), false),
    // Cactus spines are optional detail. If their atlas is missing the spine
    // material deliberately falls back to opaque straw-coloured ribbons;
    // do not fail the entire species load before that fallback can run.
    species.cactus ? opt(leafUrl(species.leaf), true) : loadTex(leafUrl(species.leaf), true),
    opt(leafUrl(`${leafBase}_translucency.png`), false),
    opt(leafUrl(`${leafBase}_normal.png`), false),
    opt(leafUrl(`${leafBase}_roughness.png`), false),
  ]);
  const assets = { barkTexture, barkNormal, barkRoughness, leafTexture, leafTranslucency, leafNormal, leafRoughness };
  // Create materials once per species and cache them — reused across every
  // rebuild so shape edits never recompile the foliage node material.
  if (species.cactus) {
    // Waxy skin with cork over it, and the rows of spines (cactus-material.js). The spines take the sun along: the body's
    // own shadow keeps those behind it from glowing.
    const ck = species.corkBark?.replace('_albedo.png', '');
    if (ck) [assets.corkTexture, assets.corkNormal, assets.corkRoughness, assets.corkHeight] = await Promise.all([opt(barkUrl(species.corkBark), true), opt(barkUrl(`${ck}_normal.png`), false), opt(barkUrl(`${ck}_roughness.png`), false), opt(barkUrl(`${ck}_height.png`), false)]);
    assets.barkDamage = species.barkDamage ?? 0.35;
    assets.barkMat = makeCactusSkinMaterial(assets);
    assets.spineMat = makeAreoleMaterial(assets, sunLight);
  } else {
    if (species.deadBark) { const db = species.deadBark.replace('_albedo.png', ''); [assets.deadTexture, assets.deadNormal, assets.deadRoughness] = await Promise.all([opt(barkUrl(species.deadBark), true), opt(barkUrl(`${db}_normal.png`), false), opt(barkUrl(`${db}_roughness.png`), false)]); } // the bare wood of a weathered tree (deadwood.js)
    assets.barkLayers = barkLayersFor(species); // break-up, variation over metres, moss/dust and grime (tree.js)
    assets.barkMat = makeBarkMaterial(assets);
  }
  // Thatch bark: what a stem wears under its skirt of dead leaves. Its own bark material, cached per species.
  if (species.thatchBark) {
    const tb = species.thatchBark.replace('_albedo.png', '');
    const [thA, thN] = await Promise.all([
      // Thatch is an optional reduced-LOD cladding layer. The material helper
      // already falls back to ordinary bark when the source is unavailable.
      opt(barkUrl(species.thatchBark), true),
      opt(barkUrl(`${tb}_normal.png`), false),
    ]);
    assets.thatchTexture = thA; assets.thatchNormal = thN;
    if (species.headBark) {
      const hb = species.headBark.replace('_albedo.png', '');
      [assets.headTexture, assets.headNormal, assets.headRoughness] = await Promise.all([opt(barkUrl(species.headBark), true), opt(barkUrl(`${hb}_normal.png`), false), opt(barkUrl(`${hb}_roughness.png`), false)]);
    }
  }
  if (!species.cactus && species.foliageType === 'rosette') {
    // Rosette species: one spike-leaf material at every LOD (no card system).
    const yucca = makeRosetteMaterial(assets, species.foliage);
    assets.rosetteMat = yucca.material;
    // Per-age-stage frond tints + dryness (GUI pickers apply these live).
    assets.frondGreenTint = yucca.greenTint;
    assets.frondDryTint = yucca.dryTint;
    assets.frondDryestTint = yucca.dryestTint;
    assets.frondDryness = yucca.dryness;
    // Layered: thatch clads the branches up top, real BARK on the bare lower trunk (after the leaves: it shares their dials).
    if (assets.thatchTexture) assets.thatchBarkMat = makeThatchBarkMaterial(assets);
  } else {
    // Two foliage materials: single-leaf (LOD0) and cluster (LOD1+). Cached & reused.
    // Merged-mesh foliage modes (willow curtains, palm fronds) keep their mode:
    // their per-vertex wind cannot use the instanced-leaf flutter term.
    const directMode = (species.foliage?.mode === 'willowCurtains' || species.foliage?.mode === 'fronds')
      ? species.foliage.mode : 'leaves';
    const leafFol = makeFoliageMaterial(assets, { ...species.foliage, mode: directMode });
    assets.leafMat = leafFol.material; assets.leafCenter = leafFol.centerUniform;
    assets.leafTintNode = leafFol.tintNode; assets.leafTintAmount = leafFol.tintAmount;
    const clusterFol = makeFoliageMaterial(assets, { ...species.foliage, mode: 'clusters' });
    assets.clusterMat = clusterFol.material; assets.clusterCenter = clusterFol.centerUniform;
    assets.clusterTintNode = clusterFol.tintNode; assets.clusterTintAmount = clusterFol.tintAmount;
  }
  // Flower, fruit and dry-stalk clusters (Joshua tree): one file, one material, a node per cluster and rung.
  if (species.bloomMesh) {
    try { Object.assign(assets, prepareBlooms(await new GLTFLoader().loadAsync(fruitUrl(species.bloomMesh)))); } catch (e) { console.warn('[SeedThree] flower clusters failed to load (the tree grows without):', e); renewIfOutdated(); }
  }
  // Flower stalks that grow here (yuccas: flower-stalk.js) over one picture of their parts.
  if (species.bloomStalks) {
    const map = (name, srgb) => opt(leafUrl(`${species.bloomStalks.map}_${name}.png`), srgb), [albedo, normal, orm] = await Promise.all([map('albedo', true), map('normal', false), map('orm', false)]);
    Object.assign(assets, grownBlooms(species.bloomStalks, { albedo, normal, orm }));
  }
  // Coverage-preserving mips for the leaf / frond / spine maps, solved for the
  // alphaTest of the material that samples them (coverage-mips.js) — far foliage
  // keeps its density instead of filling in. Before the first render, so the GPU
  // never builds its own box-filtered chain.
  assets.coverageMips = applyFoliageAssetMips(assets);
  // Atlas fruit (pomegranate, fig): procedural lathe fruit UV-mapped into the
  // LEAF atlas and drawn with the leaf material — keeps the export at 2 slots.
  if (species.fruit?.atlas && assets.leafMat) {
    assets.fruitGeo = makeAtlasFruitGeometry(species.fruit);
    assets.fruitGeoLow = makeAtlasFruitGeometryLow(species.fruit);
    assets.fruitMat = assets.leafMat;
  }
  // Fruit GLB (orchard species): Orrery-generated, retopoed + baked. Loaded
  // once per species; geometry re-origined to the stem tip so instances hang.
  // A palm's modelled date bunch (foliage.bunchMesh) loads the same way, kept on its own origin: the top of its
  // rachis, where the fruit stalk ends; hangLength = how far it hangs below (the frond builder scales it to the bunch).
  const fruitMesh = species.fruit?.mesh ?? species.foliage?.bunchMesh;
  if (fruitMesh) {
    try {
      const gltf = await new GLTFLoader().loadAsync(fruitUrl(fruitMesh));
      gltf.scene.updateMatrixWorld(true);
      let src = null;
      gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
      if (src) {
        const geo = src.geometry.clone();
        geo.applyMatrix4(src.matrixWorld); // bake node transforms (rescale op)
        if (species.fruit?.mesh) assets.fruitGeo = keepFruitForms(prepareFruitGeometry(geo), gltf.scene, src);
        else {
          geo.computeBoundingBox(); geo.computeBoundingSphere();
          geo.userData.hangLength = -geo.boundingBox.min.y;
          assets.fruitGeo = geo;
        }
        assets.fruitMat = makeFruitMaterial(src.material);
        // Loose texture keys for the off-thread billboard bake (serializeSource
        // ships assets.* textures by key; the worker rebuilds the material).
        assets.fruitTexture = src.material?.map ?? null;
        assets.fruitNormal = src.material?.normalMap ?? null;
        assets.fruitRoughness = src.material?.roughnessMap ?? null;
      }
    } catch (e) {
      console.warn('[SeedThree] fruit mesh failed to load (tree renders fruitless):', e);
      renewIfOutdated();
    }
  }
  assetCache.set(species.name, assets);
  return assets;
}

// ---- triangle counting ----------------------------------------------------
function countTriangles(group) {
  let tris = 0;
  group.traverse((o) => {
    if (!o.geometry) return;
    const g = o.geometry;
    const n = g.index ? g.index.count : g.attributes.position.count;
    tris += (n / 3) * (o.isInstancedMesh ? o.count : 1);
  });
  return Math.round(tris);
}

function disposeTree(group, keep = null) {
  // Geometry only — tree materials are cached per species and reused across
  // rebuilds. The far impostor is the exception: its baked atlases and material
  // are per-tree, so they go too — unless the grove still draws them (`keep`).
  group.traverse((o) => {
    if (o.userData.isImpostor) { if (o !== keep) disposeBillboard(o); return; }
    if (impostorOf(o)) return; // inside an impostor level: its handle owns it
    // Shared geometry (baked branch-card quads) is cached across rebuilds.
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
  });
}

async function main() {
  const app = document.getElementById('app');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfd8e6);
  // Light haze fallback; buildBiome re-syncs color + range to the biome sky. (Was a
  // near-black 0x0b0f14 that washed the grove to black under any forced LOD preview.)
  scene.fog = new THREE.Fog(0xcfd8e6, 95, 300);

  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 1600);
  camera.position.set(16, 13, 20);

  // The 5-way terrain blend samples 18 textures in one shader (3 grass + 5
  // rock albedo/normal/roughness sets); WebGPU's default limit is 16 per
  // stage, so ask the adapter for more (desktop GPUs support 100+).
  // (Samplers stay at the default 16 — three dedupes them by descriptor, and
  // this adapter caps samplers at 16 while allowing 48 sampled textures.)
  const renderer = new THREE.WebGPURenderer({
    antialias: true,
    requiredLimits: { maxSampledTexturesPerShaderStage: 32 },
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  app.appendChild(renderer.domElement);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Filmic response: highlights roll off instead of clipping, foliage greens
  // stop looking radioactive under full sun. (Applies only to the canvas pass —
  // the impostor/card bakes render to RTs, which stay linear/unlit.)
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3; // ez-tree calibration: brighter grade sells the meadow
  await renderer.init();
  const backend = renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL2 (fallback)';

  // Off-thread impostor baker: its own OffscreenCanvas WebGPU device = its own GPU
  // queue, so re-baking the far-LOD billboard never stalls the viewer. Promise-based
  // request/response keyed by id. Falls back to null (no worker) → main-thread bake.
  let bakeWorker = null;
  const bakePending = new Map();
  let bakeReqId = 0;
  try {
    bakeWorker = new Worker(new URL('./core/bake-worker.js', import.meta.url), { type: 'module' });
    const off = new OffscreenCanvas(64, 64);
    bakeWorker.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'baked') { bakePending.get(m.id)?.resolve(m); bakePending.delete(m.id); }
      else if (m.type === 'error') { console.error('[bake-worker]', m.where, m.message); bakePending.get(m.id)?.reject(new Error(m.message)); bakePending.delete(m.id); }
      else if (m.type === 'ready') console.log('[bake-worker] ready:', m.backend);
    };
    bakeWorker.onerror = (e) => console.error('[bake-worker] fatal', e.message || e);
    bakeWorker.postMessage({ type: 'init', canvas: off }, [off]);
  } catch (e) { console.error('[bake-worker] spawn failed', e); bakeWorker = null; }


  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.target.set(0, 8.5, 0);
  controls.maxDistance = 300; // = the billboard-distance slider's max: you can
  controls.minDistance = 2;   // always zoom far enough to see the last LOD, no further
  // Orbit auto-rotate (ez-tree parity) — the anim loop already calls controls.update().
  const camState = { autoRotate: false, autoRotateSpeed: 1.0 };
  const applyCamera = () => { controls.autoRotate = camState.autoRotate; controls.autoRotateSpeed = camState.autoRotateSpeed; };

  const sunState = { az: 40, el: 32 }; // late-afternoon default — warmer light, longer shadows
  const sunDirWorld = () => {
    const a = sunState.az * Math.PI / 180, e = sunState.el * Math.PI / 180;
    return new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
  };
  const sunLight = new THREE.DirectionalLight(0xfff2e0, 3.0);
  sunLight.position.copy(sunDirWorld().multiplyScalar(100));
  // Shadows drive translucency accumulation: leaves stacked between a leaf and the
  // sun shadow it, so its transmission (which uses the shadowed light) dims.
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(4096, 4096);
  sunLight.shadow.bias = -0.0003;
  // Nearly zero: receiver normal offset eats shadows cast by small things (20cm
  // grass blades vanish at 0.2). Rock terminator acne is fixed at the SOURCE
  // instead — shadowSide: BackSide on the rock material (closed geometry).
  sunLight.shadow.normalBias = 0.04;
  // Frustum covers the hero, its long ground shadow, AND the forest ring — the
  // instanced trees self-shadow with the real map (4096² keeps the hero crisp).
  Object.assign(sunLight.shadow.camera, { left: -74, right: 74, top: 76, bottom: -30, near: 1, far: 340 });
  sunLight.shadow.camera.updateProjectionMatrix();
  // ... and a fine map round the place the camera looks at, for the leaves, stalks and flowers one comes close to (the phone keeps the wide one alone)
  sunLight.shadow.shadowNode = new CloseShadowNode(sunLight, (at) => { at.copy(controls.target); return optState.mobileTarget ? 0 : camera.position.distanceTo(at); });
  sunLight.target.position.set(0, 7, 0);
  scene.add(sunLight);
  scene.add(sunLight.target);
  const MEADOW_SKY = 0xaac0e8; // a clear sky's light: twice as much blue as red (daylight of some 12000 K; measured skies lie between 10000 and 15000)
  const MEADOW_GROUND = 0x486432; // what sun and sky on open grass throw back up, a third of it lying in some shade
  const skyLight = new THREE.HemisphereLight(MEADOW_SKY, MEADOW_GROUND, 1.2);
  scene.add(skyLight);
  // In the open, plants stand in the light of the scene's own sky and of the ground around them (buildEnvironment's
  // openLight): as much sky light as before in the sky's own colour, and from below the ground's colour under sun and sky,
  // a fifth of it lying in the plant's own shadow. The plants know nothing of it: they take the light they are given.
  let openLight = null;
  // The sun's strength by its height. In the meadow a third more: on a clear day it gives some seven times the sky's light, and leaves, which
  // throw back no more than real ones do, looked as if the sky were overcast. (The desert's light is set by its own sky and sand.)
  const sunPower = () => (2.2 + 1.1 * Math.min(1, Math.max(0, sunState.el / 60))) * (openLight ? 1 : 1.35);
  const luminance = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  const lightFromScene = () => {
    skyLight.color.set(MEADOW_SKY); skyLight.groundColor.set(MEADOW_GROUND);
    if (!openLight) return;
    skyLight.color.copy(openLight.sky).multiplyScalar(luminance(skyLight.color) / luminance(openLight.sky));
    const sun = sunLight.intensity * Math.sin(sunState.el * Math.PI / 180) * 0.8 / skyLight.intensity;
    skyLight.groundColor.copy(sunLight.color).multiplyScalar(sun).add(skyLight.color).multiply(openLight.ground);
  };

  // Human-height (1.8m) reference box for visual scale comparison, GUI-toggled.
  const scaleRef = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 1.8, 0.3),
    new THREE.MeshStandardMaterial({ color: 0xff5a3c, roughness: 0.7 })
  );
  scaleRef.position.set(5, 0.9, 3);
  scaleRef.visible = false;
  scene.add(scaleRef);
  // Keep the historical `gtao` preset key for compatibility; the implementation
  // behind it is now the exact locally vendored Eidoverse N8AO node.
  const envState = { showScaleRef: false, fog: true, forestCount: 64, spom: false, gtao: false, aa: true, // SPOM + N8AO OFF by default; MSAA ON
    // the horizon forest (temperate biome): a species mix planted to a fogged rim
    // kilometres out, in bands, on a canopy shell (core/horizon-forest.js)
    horizon: false, forestMix: DEFAULT_FOREST_MIX, canopyShell: true, bandDebug: false };

  // ---- Post-processing: N8AO ------------------------------------------------
  // Eidoverse's local uncommitted N8AO fork consumes this MRT's beauty, view
  // normals, and depth directly, then returns beauty-with-AO-composited. Its own
  // denoise chain avoids GTAO's depth-edge halos and temporal ghosting.
  //
  // Flat impostor/cluster cards use bent volume normals and crossed planes. AO on
  // those pixels creates black cards and X-seam creases, so the scene MRT carries
  // `aomask`: real geometry writes 1; baked cards write 0. N8AO still sees one
  // coherent scene depth/normal pass, but its composited color is accepted only
  // where the receiver mask is 1.
  //
  // The scene always renders through this pipeline, even with N8AO disabled, so
  // card materials never encounter a single-target/MRT mismatch. Tone mapping and
  // color conversion remain owned by RenderPipeline and happen exactly once.
  const postProcessing = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  scenePass.setMRT(mrt({ output, normal: normalView, aomask: float(1) })); // default 1: real geo gets AO
  const scenePassColor = scenePass.getTextureNode('output');
  const scenePassNormal = scenePass.getTextureNode('normal');
  const scenePassDepth = scenePass.getTextureNode('depth');
  const aoMask = scenePass.getTextureNode('aomask'); // 1 = apply AO, 0 = card (skip)
  const aoPass = new N8AONode({
    beautyNode: scenePassColor,
    beautyTexture: scenePass.getTexture('output'),
    depthNode: scenePassDepth,
    depthTexture: scenePass.getTexture('depth'),
    normalNode: scenePassNormal,
    normalTexture: scenePass.getTexture('normal'),
    scene,
    camera,
    // Deliberately omit scenePassNode: scenePassColor + aoMask remain direct
    // output-graph dependencies here, so the pass is already scheduled once per
    // frame. Supplying it would manually render the same scene a second time.
  });
  // Match Eidoverse's linear full-resolution path. SeedThree's trees need a
  // tighter world radius and gentler intensity than Eidoverse's scene default.
  aoPass.configuration.halfRes = false;
  aoPass.configuration.gammaCorrection = false;
  // Card transparency is already handled by the scene MRT's aomask. Disable
  // N8AO's automatic transparency passes so foliage does not trigger two extra
  // scene renders or bypass the explicit card exclusion on its first live frame.
  aoPass.configuration.transparencyAware = false;
  aoPass.autoDetectTransparency = false;
  aoPass.setQualityMode('Medium');
  aoPass.configuration.aoRadius = 0.5;
  aoPass.configuration.distanceFalloff = 1.0;
  aoPass.configuration.intensity = 2.5;
  // Card pixels use untouched beauty; real receivers use N8AO's composited beauty.
  const AO_OUTPUT = mix(scenePassColor, aoPass.getTextureNode(), aoMask.r);
  // The canvas is opaque: the horizon forest's dissolving impostors carry their fade in
  // alpha (alpha to coverage), which must not reach the page behind the canvas.
  const opaqueOut = (c) => vec4(c.rgb, 1);
  const setAOOutput = () => { // swap composite on toggle (one-time recompile)
    postProcessing.outputNode = opaqueOut(envState.gtao ? AO_OUTPUT : scenePassColor);
    postProcessing.needsUpdate = true;
  };
  setAOOutput();
  // Always render through the pipeline (see note above); the toggle only changes
  // which output node is composited, never the render path.
  const renderFrame = () => postProcessing.render();
  // Antialiasing toggle (Environment, like SPOM/N8AO). Because the scene now
  // always renders into the pipeline's pass, MSAA lives on that pass — it inherits
  // the renderer's `antialias: true` (4 samples) by default. Toggling flips the
  // pass's sample count, recreates its render target at the new count, and rebuilds
  // the pipeline. Default ON.
  const applyAA = () => {
    const samples = envState.aa ? 4 : 0;
    if ((scenePass.options.samples ?? 4) === samples) return;
    scenePass.options.samples = samples;
    scenePass.renderTarget.dispose();  // force the RT to recreate at the new sample count
    postProcessing.needsUpdate = true; // rebuild the pass + composite pipeline
  };
  const windState = { strength: 0.5, speed: 1.0 };
  const applyWind = () => { windStrength.value = windState.strength; windSpeed.value = windState.speed; };
  applyWind();

  // Ambient soundscape: bottom-left mute toggle. Procedural wind bed + random
  // bird calls, swapped per biome (buildBiome calls setBiome). Starts silent —
  // the button is the user gesture that unlocks Web Audio.
  const ambience = mountAmbience();
  // VOLUMETRIC ring haze (not camera fog): density is a function of WORLD
  // position — it pools toward the terrain rim and hugs low altitude, so the
  // world edge melts away no matter where the camera stands. Auto-dropped
  // while a preview level is forced, or via the Environment toggle.
  const hazeColor = uniform(new THREE.Color(0xcfd8e6));
  const hazeDensity = uniform(1.0); // biome dial: desert dust is thicker...
  const hazeStart = uniform(110);   // ...AND starts closer, so the pale tan dust
                                    // reads from the same near distance as the
                                    // temperate haze (else it's invisible near).
  // Two layers: rolling low-altitude haze from hazeStart out, plus a HARD WALL
  // over the last ~30m that reaches full density at any altitude — the terrain rim
  // simply never exists.
  const hazeRadial = positionWorld.xz.length();
  const hazeNode = tslFog(
    hazeColor,
    hazeRadial.smoothstep(hazeStart, hazeStart.add(140))
      .mul(positionWorld.y.max(0).mul(-0.045).exp()).mul(float(0.9).mul(hazeDensity))
      .add(hazeRadial.smoothstep(float(245), float(278)))
      .clamp(0, 1)
  );
  // The horizon world (envState.horizon): aerial perspective by distance from the
  // camera instead of the ring wall, so the far hills and their forest fade into the
  // sky; full haze only at the extended rim (horizon-terrain.js).
  const horizonHazeDensity = uniform(1 / 5500);
  const horizonHazeNode = tslFog(hazeColor, horizonHazeFactor({ cameraPosition, radius: HORIZON_TERRAIN.radius, density: horizonHazeDensity }));
  let horizonActive = false; // the biome on screen was built as the horizon world
  const applyFog = () => {
    scene.fogNode = (envState.fog && optState.preview === 'auto') ? (horizonActive ? horizonHazeNode : hazeNode) : null;
  };

  function updateSun() {
    const dir = sunDirWorld();
    sunLight.position.copy(dir).multiplyScalar(100);
    sunDirectionUniform.value.copy(dir); // shared with shadow-frustum-external materials
    // Sun behaves like a sun: warms and dims toward the horizon (golden hour),
    // cool bright white overhead.
    const t = Math.min(1, Math.max(0, sunState.el / 60)); // 0 = horizon, 1 = high
    sunLight.color.setHSL(0.095 + 0.045 * t, 0.55 - 0.35 * t, 0.62 + 0.24 * t);
    sunLight.intensity = sunPower();
    lightFromScene();
    const s = environment?.getObjectByName('sun');
    if (s) s.position.copy(dir).multiplyScalar(700); // outside the far hills, inside the 850 sky dome
    // the hero plane's forest-floor shade leans away from the sun (horizon world)
    if (horizon && horizonActive && biomeRefs.terrain?.geometry.attributes.aFloorShade) floorShadeAttribute(biomeRefs.terrain.geometry, horizon.shell, dir);
  }

  // Environment (sky, terrain ring, biome ground+rock, sun, clouds) — per biome.
  let environment = null;
  let currentSampler = null; // terrain height sampler, for decoration + forest placement
  async function buildBiome(species) {
    const isDesert = (species.biome ?? 'temperate') === 'desert';
    document.body.classList.toggle('biome-desert', isDesert); // UI → amber in the desert
    ambience.setBiome(isDesert ? 'desert' : 'temperate'); // swap wind tuning + bird roster
    if (environment) {
      scene.remove(environment);
      environment.traverse((o) => {
        // Every three.js Sprite shares ONE static geometry: disposing it with the old sun destroyed the buffers the new
        // sun's sprites still draw, and each frame with the sun in view then failed its submit ("used in submit while
        // destroyed") and the canvas kept the last good frame. Sprites give back only their own material and map.
        if (o.isSprite) { o.material?.map?.dispose?.(); o.material?.dispose?.(); return; }
        if (!o.geometry?.userData?.shared) o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
    }
    // The ground and rock follow the biome unless the species names its own (a desert species left on the meadow
    // defaults drew its desert sky and scrub over grass).
    const groundBase = (species.groundTexture ?? (isDesert ? 'desert_ground_albedo.png' : 'grass_albedo.png')).replace('_albedo.png', '');
    const rockBase = (species.rockTexture ?? (isDesert ? 'desert_rock_albedo.png' : 'rock_albedo.png')).replace('_albedo.png', '');
    // Base ground + base rock (albedo/normal/roughness) — must exist per species.
    const [groundTexture, groundNormal, groundRoughness, rockTexture, rockNormal, rockRoughness] = await Promise.all([
      loadTex(groundUrl(`${groundBase}_albedo.png`), true),
      loadTex(groundUrl(`${groundBase}_normal.png`), false),
      loadTex(groundUrl(`${groundBase}_roughness.png`), false),
      loadTex(groundUrl(`${rockBase}_albedo.png`), true),
      loadTex(groundUrl(`${rockBase}_normal.png`), false),
      loadTex(groundUrl(`${rockBase}_roughness.png`), false),
    ]);
    // 4 rock VARIANTS for the anti-tiling vertex blend — a BIOME-SPECIFIC roster
    // (albedo + normal each; per-variant roughness is a scalar remap in
    // environment.js, to stay under the 16-samplers-per-stage cap). Missing files
    // degrade gracefully (null → the shader's `if (rockNT)` guard skips them).
    const tryTex = (name, srgb) => loadTex(groundUrl(name), srgb).catch(() => null);
    const variantBases = isDesert
      ? ['desert_rock2', 'desert_rock3', 'desert_rock4', 'desert_sandstone'] // muted SW roster + warm accent
      : ['rock2', 'rock3', 'rock4', 'rock5'];                                 // temperate granite/slate/limestone/basalt
    const [rockTexture2, rockTexture3, rockTexture4, rockTexture5] =
      await Promise.all(variantBases.map((b) => tryTex(`${b}_albedo.png`, true)));
    const [rockNormal2, rockNormal3, rockNormal4, rockNormal5] =
      await Promise.all(variantBases.map((b) => tryTex(`${b}_normal.png`, false)));
    const blendBrush = await tryTex('blend_brush.png', false);
    // SPOM parallax-occlusion terrain material (texture-array splatting + height
    // march, terrain-material.js). Same rock roster as above; the HEIGHT maps in
    // the normal-array alpha drive the relief. Desert passes NEUTRAL layer tints
    // (its textures are already mid-value). Falls back to the inline blend
    // material in environment.js if the array build throws.
    let terrainMaterial = null;
    if (envState.spom) try { // parallax terrain only when the toggle is on (heavy march)
      const groundHeight = await loadTex(groundUrl(`${groundBase}_height.png`), false).catch(() => null);
      const layerBases = [rockBase, ...variantBases];
      const layers = layerBases.map((b) => ({
        albedo: groundUrl(`${b}_albedo.png`), normal: groundUrl(`${b}_normal.png`),
        roughness: groundUrl(`${b}_roughness.png`), height: groundUrl(`${b}_height.png`),
      }));
      const { albedoArray, normalArray } = await buildTerrainArrays(layers);
      terrainMaterial = buildTerrainMaterial({
        albedoArray, normalArray, layerCount: layers.length,
        grassAlbedo: groundTexture, grassNormal: groundNormal, blendBrush,
        groundHeight, groundParallax: isDesert, // desert gravel floor parallaxes too
        sunDir: sunDirectionUniform, // POM self-shadow marches toward this (tracks the sun)
        // per-material push: [desert_rock chunky, sandstone soft, caliche cracks,
        // scree chunky, sandstone soft]; the fine noisy gravel floor gets a very
        // subtle push. Tune to taste.
        layerDepthScale: isDesert ? [1.3, 0.6, 1.0, 1.4, 0.5] : undefined,
        groundDepthScale: isDesert ? 0.4 : 1,
        layerTint: isDesert ? layerBases.map(() => [1, 0, 0]) : undefined,
        layerRoughRemap: isDesert ? layerBases.map(() => 1) : undefined,
      });
    } catch (e) { console.warn('[biome] SPOM terrain build failed → inline material:', e); }
    console.log('[biome] terrain material:', terrainMaterial ? 'SPOM (parallax on)'
      : (envState.spom ? 'INLINE FALLBACK (SPOM build failed)' : 'INLINE (SPOM off — default)'));
    // The horizon world (temperate only): the same hills, extended to a rim kilometres
    // out (horizon-terrain.js); the far rings, the forest and its shell come with the
    // forest (ensureHorizonForest), after the hero is built.
    const horizonOn = envState.horizon && !isDesert;
    const { group, fog, sampler, terrain, sky, openLight: light } = buildEnvironment({
      groundTexture, groundNormal, groundRoughness, rockTexture, rockNormal, rockRoughness,
      rockTexture2, rockTexture3, rockNormal2, rockNormal3,
      rockTexture4, rockNormal4, rockTexture5, rockNormal5, blendBrush, terrainMaterial,
      sunDirection: sunDirWorld(), biome: species.biome ?? 'temperate', seed: state.controls.seed,
      radius: 280, // big world — decoration + haze + camera lock are scaled to it
      sampler: horizonOn ? makeHorizonSampler(state.controls.seed) : null,
    });
    currentSampler = sampler;
    openLight = light; sunLight.intensity = sunPower(); lightFromScene();
    horizonActive = horizonOn;
    biomeRefs = { terrain, sky, sun: group.getObjectByName('sun'), inlineTerrain: !terrainMaterial, groundTexture, groundNormal, rockTexture, rockNormal };
    camera.far = horizonOn ? 9000 : 1600;
    camera.updateProjectionMatrix();
    controls.maxDistance = horizonOn ? 2500 : 300;
    // Scene decoration: scatter rocks always; grass only in grassy biomes. Both
    // live inside the environment group so biome swaps dispose them, and both
    // follow the terrain height sampler out across the hills.
    group.add(buildRocks({
      rockTexture, rockNormal, rockRoughness, sampler,
      seed: state.controls.seed, flatRadius: 15,
      count: (species.biome ?? 'temperate') === 'desert' ? 44 : 32,
    }));
    // Fallen limbs: dead branch pieces resting on the terrain (species bark,
    // own static material — no wind on grounded wood). Bark maps are loaded
    // directly: buildBiome runs BEFORE the species asset pipeline on a switch,
    // and the loader caches by URL so this costs nothing once assets land.
    // A species that drops no branches (palms shed whole fronds) sets fallenLimbs: false.
    if (species.fallenLimbs !== false) {
      const limbBase = species.bark.replace('_albedo.png', '');
      const [limbA, limbN, limbR] = await Promise.all([
        loadTex(barkUrl(species.bark), true).catch(() => null),
        loadTex(barkUrl(`${limbBase}_normal.png`), false).catch(() => null),
        loadTex(barkUrl(`${limbBase}_roughness.png`), false).catch(() => null),
      ]);
      const limbs = buildFallenLimbs({
        barkTexture: limbA, barkNormal: limbN, barkRoughness: limbR,
        sampler, seed: state.controls.seed, flatRadius: 15,
        count: isDesert ? 10 : 16,
      });
      if (limbs) group.add(limbs);
    }
    if (!isDesert) {
      // a short sward of real blades (grass.js: authored geometry, the blades' maps from grass_blade.py)
      const grass = buildGrass({ sampler, seed: state.controls.seed, flatRadius: 15, maps: await loadGrassBladeMaps() });
      if (grass) group.add(grass);
    } else {
      // Desert scrub in place of grass: sagebrush / blackbrush / creosote alpha
      // cards (skipped gracefully until Codex paints them).
      const scrubDefs = [
        { base: 'sagebrush',  tint: [0.62, 0.68, 0.52], height: 0.55, share: 1.1, quads: 9, transmit: [0.065, 0.08, 0.04] }, // silver-green, rounded
        { base: 'blackbrush', tint: [0.40, 0.42, 0.47], height: 0.48, share: 1.0, quads: 8, transmit: [0.04, 0.045, 0.04] }, // dormant slate-grey (measured vs reference), twiggy
        { base: 'creosote',   tint: [0.50, 0.62, 0.40], height: 0.80, share: 0.9, quads: 7, transmit: [0.075, 0.11, 0.03] }, // olive, taller/open
      ];
      const shrubs = await Promise.all(scrubDefs.map(async (d) => ({
        ...d,
        texture: await loadTex(leafUrl(`${d.base}_albedo.png`), true).catch(() => null),
        normal: await loadTex(leafUrl(`${d.base}_normal.png`), false).catch(() => null),
        translucency: await loadTex(leafUrl(`${d.base}_translucency.png`), false).catch(() => null),
      })));
      const scrub = buildScrub({ shrubs, sampler, seed: state.controls.seed, flatRadius: 15 });
      if (scrub) group.add(scrub);
    }
    scene.add(group);
    // Desert = light TAN suspended dust (NOT orange), thick enough to read from
    // the same near distance as temperate haze. Temperate = cool haze warmed a
    // touch toward rock dust.
    if (isDesert) { hazeColor.value.set(0xcabfa2); hazeDensity.value = 1.9; hazeStart.value = 40; }
    else { hazeColor.value.set(fog).lerp(new THREE.Color(0xa8998a), 0.18); hazeDensity.value = 1.0; hazeStart.value = 110; }
    applyFog();
    scene.background = new THREE.Color(fog);
    // Keep the CLASSIC linear fog (the fallback used whenever the TSL hazeNode is
    // dropped — e.g. any forced LOD/billboard preview) in sync with the sky. It was
    // left at the near-black init color and never updated per biome, so previewing a
    // level washed everything past 40 m to black (the "darkness wash", and why the
    // fogged-out forest read as leafless). Match it to the sky and push it back so it
    // reads as gentle distance haze, not a black curtain over the grove.
    scene.fog.color.set(fog);
    scene.fog.near = horizonOn ? 1500 : (isDesert ? 55 : 95);
    scene.fog.far = horizonOn ? 8000 : (isDesert ? 230 : 300);
    environment = group;
  }
  let biomeRefs = {}; // the biome's terrain / sky / sun and its ground textures (the horizon world reuses them)

  // ---- state + rebuild ----------------------------------------------------
  const state = {
    speciesKey: DEFAULT_SPECIES,
    controls: controlsFromSpecies(SPECIES[DEFAULT_SPECIES]),
  };
  // Optimization panel: LOD preview/forcing, switch distances, billboard bake.
  // Defaults keep the stock camera framing (~29m) inside LOD0 hero quality.
  const optState = {
    preview: 'auto', meshQuality: MESHQ_DEFAULT, // branch/trunk dial — default ≈ 10k mobile near, 1.0 ≈ 13k
    lod0Density: 1,                   // mobile-near rosette density (rosette species, mobile perf only)
    lod1Dist: 35, lod2Dist: 70, billboardDist: 120,
    lod1Pct: 50, lod2Pct: 15,         // triangle budgets as % of LOD0 (solved for)
    lod1Density: 1, lod1Prune: 0,     // look dials (budget compensates)
    lod2Density: 1, lod2Prune: 0.35,
    cardRes: 512, cardVariants: 3,
    // far impostor: views per side of the hemi-octahedral grid, texels per view
    impostorGrid: IMPOSTOR_DEFAULTS.grid, impostorFrame: IMPOSTOR_DEFAULTS.frameSize,
    mobileTarget: false, // card-first LOD ladder (LOD2 baked cards → LOD0 + 2 cheaper LODs)
  };
  let currentTree = null;
  let needsRebuild = false;
  let rebuilding = false;
  let lastChangeAt = 0;
  const requestRebuild = () => { needsRebuild = true; lastChangeAt = performance.now(); };

  // Mobile Performance Target LOD wiring. The full-detail mesh LODs (hiddenInApp)
  // are parked at an unreachable distance so THREE.LOD never selects them — they
  // stay built (bake source + what the shape/foliage dials edit) but never render.
  // The baked-card LOD2 becomes the visible near LOD (distance 0); the two extra
  // card LODs (LOD3/LOD4) and the billboard sit beyond it. The Optimization
  // distance sliders retarget by name: LOD1→LOD3, LOD2→LOD4, Billboard→BB. No-op
  // (returns) in desktop mode, so the normal LOD distance logic is untouched.
  const HIDE_DIST = 1e7;
  // A tree is a "mobile tree" only if it was actually BUILT with a mobile ladder
  // (hidden mesh LODs). Both paths build one under mobileTarget — the card ladder
  // (temperate) and the rosette/cactus ladder — and
  // both park LOD0/LOD1 as hiddenInApp. Gating on that flag keeps applyLodMobile
  // off trees built BEFORE the toggle flipped (they rebuild into the ladder next).
  const isMobileTree = (tree) => !!tree?.levels?.some((l) => l.object.userData.hiddenInApp);
  function applyLodMobile(tree) {
    if (!tree || !optState.mobileTarget || !isMobileTree(tree)) return;
    for (const l of tree.levels) {
      const nm = l.object.userData.lodName;
      if (l.object.userData.hiddenInApp) l.distance = HIDE_DIST; // LOD0/LOD1 mesh: never shown
      else if (nm === 'LOD2') l.distance = 0;                    // near card LOD (new effective LOD0)
      else if (nm === 'LOD3') l.distance = optState.lod1Dist;    // extra card #1
      else if (nm === 'LOD4') l.distance = optState.lod2Dist;    // extra card #2
      else if (nm === 'BB') l.distance = optState.billboardDist;
    }
    tree.levels.sort((a, b) => a.distance - b.distance); // THREE.LOD selects assuming ascending order
  }

  // Baked branch cards, cached per (species, leaf params, levels) — built from a
  // FIXED exemplar seed inside bakeBranchCards, so reseeding reuses the cache.
  const cardCache = new Map();
  async function ensureBranchCards(species, shaped) {
    if (species.foliageType === 'rosette') return null; // real leaves (or spines) at every rung, the phone's too
    if (species.foliageType === 'fronds') {
      // Palms: one straightened exemplar frond per variant baked to a card, then
      // placed as curved V-ribbons (LOD2 desktop; the near + far mobile rungs).
      if (!shaped.foliage) return null;
      const bakeShape = JSON.stringify({ foliage: shaped.foliage });
      const key = `${species.name}|fronds|${bakeShape}|${optState.cardRes}`;
      let cards = cardCache.get(key);
      if (cards) return cards;
      const assets = assetCache.get(species.name);
      baking = true;
      try {
        cards = await bakeFrondCards(renderer, shaped, assets, { size: Math.max(512, optState.cardRes) });
      } catch (e) {
        console.error('[SeedThree] frond card bake failed:', e);
        cards = null;
      } finally {
        baking = false;
      }
      if (!cards) return null; // LOD2 falls back to sparse real leaflets
      cardCache.set(key, cards);
      if (cardCache.size > 6) {
        const [oldKey, old] = cardCache.entries().next().value;
        if (oldKey !== key) { cardCache.delete(oldKey); disposeBranchCards(old); }
      }
      return cards;
    }
    if (!shaped.foliage || (shaped.foliage.leavesPerBranch ?? 1) <= 0) return null;
    // Mobile bakes EXTRA whole-limb card sets (its LOD3/LOD4 collapse limbs into
    // cards), so the toggle keys its own cache entry.
    const bakeShape = JSON.stringify({ params: shaped.params, foliage: shaped.foliage, guideLevel: shaped.guideLevel ?? null, terminalStemsAreGuides: !!shaped.terminalStemsAreGuides, fruit: shaped.fruit?.seats ? null : shaped.fruit ?? null }); // (seated cones hang on the cards, not in them)
    const key = `${species.name}|${bakeShape}|${optState.cardRes}|${optState.cardVariants}|${optState.mobileTarget ? 'm' : 'd'}`;
    let cards = cardCache.get(key);
    if (cards) return cards;
    const assets = assetCache.get(species.name);
    // Card sets to bake, keyed `level:content` (mirrors the rungs in tree.js
    // lodLevels). Desktop and mobile share one foliage-only terminal set; nested
    // stable subsets and progressively cheaper real tubes build the mobile curve.
    const maxLevel = (shaped.params.levels ?? 3) - 1;
    const willowCurtains = shaped.foliage?.mode === 'willowCurtains';
    // Willow has one reusable foliage-only set per real terminal feeder. Each
    // bake contains all of that feeder's direct curved vines, and every ladder
    // rung merely chooses front+side or front-only placement.
    const jobs = willowCurtains
      ? [{ level: maxLevel, foliageOnly: true, gravityAligned: true, crossViews: true, noFlutter: true }]
      : [{
        level: maxLevel,
        foliageOnly: true,
        crossViews: !!shaped.crossedLod2Cards,
        noFlutter: !!shaped.crossedLod2Cards,
      }];
    baking = true; // the bake re-targets the renderer — pause the main loop
    const byLevel = new Map();
    try {
      for (const job of jobs) {
        const jobKey = `${job.level}:${job.foliageOnly ? 'fol' : 'full'}`;
        if (byLevel.has(jobKey)) continue; // clamped levels can collide on tiny trees
        const set = await bakeBranchCards(renderer, shaped, assets, {
          size: optState.cardRes, variants: optState.cardVariants,
          cardLevel: job.level, foliageOnly: job.foliageOnly,
          // Limb-level sets place as crossed pairs — no flutter (it tears the
          // pair), and bake a REAL side view so the two cards agree at the seam
          // (single-view twins showed gaps where branches cross the other plane).
          noFlutter: job.noFlutter ?? job.level < maxLevel,
          crossViews: job.crossViews ?? job.level < maxLevel,
          gravityAligned: !!job.gravityAligned,
        });
        if (set) byLevel.set(jobKey, set);
      }
    } catch (e) {
      console.error('[SeedThree] branch card bake failed:', e);
    } finally {
      baking = false;
    }
    // A partial mobile bake is unsafe: per-level lookup fallbacks can make the
    // facade and a byLevel entry refer to the same geometry through different
    // wrapper identities, defeating repeat-placement clone tracking. Require
    // every exact requested set; otherwise dispose what succeeded and use the
    // renderer-free cluster fallback for the whole ladder.
    const expectedKeys = new Set(jobs.map((job) => `${job.level}:${job.foliageOnly ? 'fol' : 'full'}`));
    if ([...expectedKeys].some((jobKey) => !byLevel.has(jobKey))) {
      if (byLevel.size) disposeBranchCards({ byLevel });
      return null;
    }
    const near = byLevel.get(`${maxLevel}:fol`);
    // Facade: byLevel drives the LOD builder; variants/centerUniform alias the
    // near per-twig set for the forest rebinner + billboard bake (back-compat).
    cards = { byLevel, variants: near.variants, centerUniform: near.centerUniform };
    cardCache.set(key, cards);
    if (cardCache.size > 6) { // keep VRAM bounded when params churn
      const [oldKey, old] = cardCache.entries().next().value;
      if (oldKey !== key) { cardCache.delete(oldKey); disposeBranchCards(old); }
    }
    return cards;
  }

  // Live material tweaks (ez-tree parity: leaf/bark tint, alpha, flat-shading).
  // Materials are cached per species and reused across rebuilds, so these edit the
  // cached material in place — no rebuild, no recompile for color (a uniform);
  // alphaTest/flatShading only flip needsUpdate when the value actually changes, so
  // they don't recompile every rebuild. Re-applied at the end of each rebuild so a
  // preset load (which reuses a cached material) still takes effect.
  function applyMaterialTweaks() {
    const a = assetCache.get(SPECIES[state.speciesKey].name);
    if (!a) return;
    const c = state.controls;
    // Leaf tint = luminance-preserving colorize (uniforms, no recompile): a target
    // color + an amount that interpolates the leaf texture toward it.
    if (c.leafColorize !== undefined) { a.leafTintNode?.value.set(c.leafColorize); a.clusterTintNode?.value.set(c.leafColorize); }
    if (c.leafTintAmount !== undefined) { if (a.leafTintAmount) a.leafTintAmount.value = c.leafTintAmount; if (a.clusterTintAmount) a.clusterTintAmount.value = c.leafTintAmount; }
    if (c.leafAlpha !== undefined) for (const m of [a.leafMat, a.clusterMat]) if (m?.userData.coverageCutNode) m.userData.coverageCutNode.value = m.userData.coverageCut = c.leafAlpha; else if (m && m.alphaTest !== c.leafAlpha) { m.alphaTest = c.leafAlpha; m.needsUpdate = true; }
    // The leaf atlas's coverage mips follow the live cutoff (re-solved in place;
    // its companion maps are cutoff-independent).
    const leafMips = a.leafTexture?.userData.coverageMips;
    if (c.leafAlpha !== undefined && a.leafMat && leafMips && leafMips.cutoff !== c.leafAlpha && c.leafAlpha > 0) {
      applyCoverageMips(a.leafTexture, { cutoff: c.leafAlpha });
    }
    // Bark tint: the bark material (cactus) overrides diffuse with colorNode, so
    // its tint is a uniform; the standard bark material uses mat.color.
    if (c.barkTint !== undefined) {
      if (a.barkMat?.userData?.barkTint) {
        const lin = new THREE.Color(c.barkTint).convertSRGBToLinear();
        a.barkMat.userData.barkTint.value.set(lin.r, lin.g, lin.b); // Vector3 uniform
      } else a.barkMat?.color.set(c.barkTint);
    }
    if (c.barkFlat !== undefined && a.barkMat && a.barkMat.flatShading !== c.barkFlat) { a.barkMat.flatShading = c.barkFlat; a.barkMat.needsUpdate = true; }
    // Cactus BARK damage coverage (clean↔scarred blend). Live uniform, no rebuild.
    if (c.barkDamage !== undefined && a.barkMat?.userData?.barkDamage) a.barkMat.userData.barkDamage.value = c.barkDamage;
    // Seed offsets the world-space damage noise so a new generation reshuffles the
    // scar layout (the hero sits at a fixed origin, so without this the pattern
    // would be identical across seeds).
    if (a.barkMat?.userData?.barkSeed) {
      const h = Math.abs(Math.sin((Number(c.seed) || 0) * 12.9898) * 43758.5453);
      a.barkMat.userData.barkSeed.value.set((h % 10), ((h * 1.37) % 10), ((h * 2.71) % 10));
    }
    // Rosette FRONDS (Joshua/yuccas): per-age-stage tints multiply their albedo,
    // so hold them LINEAR (convertSRGBToLinear) to match the linearized texture.
    if (c.frondGreenTint !== undefined) a.frondGreenTint?.value.set(c.frondGreenTint).convertSRGBToLinear();
    if (c.frondDryTint !== undefined) a.frondDryTint?.value.set(c.frondDryTint).convertSRGBToLinear();
    if (c.frondDryestTint !== undefined) a.frondDryestTint?.value.set(c.frondDryestTint).convertSRGBToLinear();
    if (c.frondDryness !== undefined && a.frondDryness) a.frondDryness.value = c.frondDryness;
    // Cactus SPINES: material keeps mat.color (no colorNode override) → tint like bark.
    if (c.spineTint !== undefined) a.spineMat?.color.set(c.spineTint);
  }

  // onStage(text, frac) is the loading-screen progress reporter. It's only passed
  // on the heavy (species-switch / first-load) path; the fast reuse path calls
  // rebuild() with no arg, so `onStage?.()` is a no-op and injects no frame yields.
  async function rebuild(onStage = null, deferBake = false) {
    if (rebuilding) { needsRebuild = true; return; } // never overlap rebuilds
    rebuilding = true;
    billboardDirty = true; // plant is changing → impostor is stale until a preview/export re-bakes it
    try {
      const species = SPECIES[state.speciesKey];
      await onStage?.('Loading textures & materials', 0.2);
      const assets = await loadSpeciesAssets(species, sunLight);
      const shaped = applySpeciesControls(species, state.controls);
      await onStage?.('Baking branch cards', 0.32);
      const branchCards = await ensureBranchCards(species, shaped);
      currentCards = branchCards; // forest needs the canopy-centre uniform
      await onStage?.('Growing skeleton, branches & foliage', 0.45);
      // Reuse the existing hero LOD when only settings/seed changed within the
      // SAME rosette species — buildTree rewrites its meshes' buffers in place so
      // WebGPU doesn't recompile pipelines (the per-edit freeze). Species switch
      // or non-rosette species → fresh build + disposeTree as before.
      const reuse = (currentTree && species.foliageType === 'rosette'
        && currentTree.userData?.species === species.name
        && currentTree.userData?.mobileBuilt === optState.mobileTarget) ? currentTree : null; // toggling mobile changes LOD distances → fresh build
      const { group } = buildTree(shaped, state.controls.seed, assets, {
        lod1Dist: optState.lod1Dist, lod2Dist: optState.lod2Dist, meshQuality: optState.meshQuality,
        lod0Density: optState.lod0Density,
        lod1Pct: optState.lod1Pct, lod2Pct: optState.lod2Pct,
        lod1Density: optState.lod1Density, lod1Prune: optState.lod1Prune,
        lod2Density: optState.lod2Density, lod2Prune: optState.lod2Prune,
        mobileTarget: optState.mobileTarget,
        branchCards,
      }, reuse);
      const speciesChanged = forestSpecies !== state.speciesKey;
      if (speciesChanged) clearForest(); // release old grove (shares old billboard mats) before disposing the tree
      if (currentTree && currentTree !== group) { scene.remove(currentTree); disposeTree(currentTree, groveBillboard); }
      currentTree = group;
      if (!group.parent) scene.add(group);
      applyLodMobile(group); // mobile: park hidden mesh LODs, retarget card-LOD distances
      // Grove = the species' default tree, built ONCE per selection; hero edits
      // (settings/seed) never touch it. Frozen until you switch species.
      if (speciesChanged) {
        forestSpecies = state.speciesKey;
        await onStage?.('Planting the grove', 0.58);
        updateForest(group);
        forestPendingBillboard = true;
      }
      updateStats(species, group);
      applyMaterialTweaks(); // re-assert leaf/bark tint/alpha/flat onto the (cached) materials
      // Billboard impostor (far LOD) is baked ONCE per species, then FROZEN — same
      // policy as the grove. The bake does a blocking RT readback + a new-material
      // compile; running it after every edit-settle was the residual ~0.8s freeze
      // that hit ~600ms AFTER the (now instant) hero update. The hero reflects edits
      // live; the far impostor stays the species default (matches the frozen grove).
      // Species switch re-bakes; the GUI 'rebake' action still forces one on demand.
      // deferBake = heavyRebuild will run the bake itself (behind the overlay), so
      // don't ALSO schedule a stray one that could fire after the overlay lifts.
      // Re-bake the far-LOD billboard after ANY change (debounced). It runs on the
      // OFF-THREAD worker (own GPU queue) so the viewer never stalls — the corner
      // loader shows progress. Grove is a frozen decoupled snapshot, untouched.
      if (!deferBake) scheduleBillboardBake();
    } finally {
      rebuilding = false;
    }
  }

  let statsText = '';
  let fpsDisplay = '—';
  const refreshHud = () => {
    let forestLine = '';
    if (horizon && horizonActive) {
      const s = horizon.forest.stats();
      forestLine = `\n${FOREST_MIXES[horizon.mixKey]?.name ?? 'forest'}: ${horizon.scatter.count.toLocaleString()} trees · ${s.nearTrees} LOD2 · ${s.impostorSlots.toLocaleString()} impostor slots`;
    }
    hud.textContent = `${fpsDisplay} fps\n${statsText}${forestLine}`;
  };
  function updateStats(species, group) {
    const u = group.userData;
    // Show only the levels the app actually RENDERS. Mobile Target parks the full
    // mesh LODs off-screen (hiddenInApp) — skip those, and renumber the visible
    // levels 0,1,2… by draw order so the HUD reads LOD0/LOD1/LOD2 even though the
    // near one is internally the baked-card LOD2. The billboard stays 'BB'.
    const visible = group.levels
      .filter((l) => !l.object.userData.hiddenInApp)
      .slice()
      .sort((a, b) => a.distance - b.distance);
    const tri = (l) => countTriangles(l.object);
    const ref = visible.length ? tri(visible[0]) : 1;
    let n = 0;
    const lodLine = visible.map((l, i) => {
      const isBB = l.object.userData.isBillboard || l.object.userData.lodName === 'BB';
      const nm = isBB ? 'BB' : `LOD${n++}`;
      const c = tri(l);
      const pct = i === 0 ? '' : ` (${Math.max(1, Math.round((100 * c) / ref))}%)`;
      const d = l.distance ? ` @${Math.round(l.distance)}m` : '';
      return `${nm} ${c.toLocaleString()}△${pct}${d}`;
    }).join('  ·  ');
    statsText =
      `${species.name}  ·  ${species.latin}\n` +
      `seed ${state.controls.seed}  ·  backend ${backend}  ·  ${u.stemCount} branches · ${u.leafInstances} leaves\n` +
      lodLine;
    refreshHud();
  }
  const updateStatsFromCurrent = () => { if (currentTree) updateStats(SPECIES[state.speciesKey], currentTree); };

  // ---- billboard impostor bake (LOD3) --------------------------------------
  // Baked lazily ~600ms after the last rebuild so slider drags don't thrash the
  // GPU readback. The bake yields a frame between its RT renders (see impostor.js)
  // so the engine stays responsive; a small readout shows progress under the panel.
  const bakeHud = document.createElement('div');
  bakeHud.id = 'bake-progress'; // styled in theme.css to match the HUD/panel (retints per biome)
  bakeHud.innerHTML = '<span class="bake-label">Baking impostor…</span><span class="bake-track"><i class="bake-fill" id="bake-fill"></i></span>';
  document.body.appendChild(bakeHud);
  const setBakeProgress = (frac) => {
    bakeHud.style.opacity = frac == null ? '0' : '1';
    if (frac != null) { const f = document.getElementById('bake-fill'); if (f) f.style.width = Math.round(frac * 100) + '%'; }
  };
  let baking = false;
  let bakeTimer = 0;
  let bakeToken = 0;
  let billboardDirty = false; // plant changed since the last bake → far-LOD impostor is stale (preview/export re-bakes)
  function scheduleBillboardBake() { clearTimeout(bakeTimer); bakeTimer = setTimeout(bakeBillboard, 600); }
  // The grove is built ONCE per species and then FROZEN — hero edits never
  // rebuild it (regrowing thousands of instanced clones every edit was the freeze).
  // forestSpecies = which species it's grown for; forestPendingBillboard lets the
  // first bake after a species switch fold in the billboard, then stops.
  let forestSpecies = null;
  let forestPendingBillboard = false;
  async function bakeBillboard() {
    if (!currentTree || rebuilding || baking) { scheduleBillboardBake(); return; }
    const token = ++bakeToken;
    const tree = currentTree;
    baking = true;
    setBakeProgress(0.15);
    let bb = null;
    try {
      // Bake from LOD0 (full detail, TRUE leaf size). The far LODs enlarge leaves
      // ("fewer & bigger" — growFor), so baking the sparsest level gave the billboard
      // gargantuan leaves. The billboard must be WYSIWYG with the hero, and the
      // off-thread worker makes the extra geometry cost a non-issue.
      const geomLevels = tree.levels.filter((l) => !l.object.userData.isBillboard);
      // Pin the bake source to the TRUE full-detail mesh BY NAME. applyLodMobile
      // sorts levels by distance and parks LOD0 at 1e7, so in mobile mode index 0
      // is the near CARD rung — baking cards-of-cards gave the billboard giant
      // flat leaves. The desktop-max mesh always exists (hiddenInApp, still built).
      const source = (geomLevels.find((l) => l.object.userData.lodName === 'LOD0') ?? geomLevels[0]).object;
      const species = SPECIES[state.speciesKey];
      const assets = assetCache.get(species.name);
      const center = currentCards?.centerUniform?.value ?? new THREE.Vector3(0, 6, 0);
      const opts = {
        name: species.name, lodName: `LOD${geomLevels.length}`,
        grid: optState.impostorGrid, frameSize: optState.impostorFrame,
        supersample: bakeSamples(species), // fine-leaved species: foliage finer than a bake texel kept as coverage
        // The far LOD's translucency is re-tinted with the SPECIES transmit — the
        // broadleaf-green default re-tinted grey desert shrubs at range.
        transmit: lightThroughColour(species, assets),
        light: species.impostorLight, limbs: species.impostorLimbs, // few clear limbs: the far impostor follows them through its depth
        selfShadowFloor: species.foliage?.selfShadowFloor, // a see-through crown's shadow floor, as its leaves take it
        roughness: meanFoliageRoughness(assets),
        windWeight: tree.userData.foliageWind,
        canopy: center.toArray(), // the cards' dome origin: the grove's far analytic sun term
      };
      const t0 = performance.now();
      if (bakeWorker) {
        // OFF-THREAD: serialize the source geometry + textures, bake on the worker's
        // OWN GPU queue (viewer never stalls), build the impostor here from the
        // returned atlases (their mip chains already made on the worker).
        const tint = assets.leafTintNode && { leafColorize: assets.leafTintNode.value.getHex(), leafTintAmount: assets.leafTintAmount.value }; // (the panel's)
        const { payload, transfers } = await serializeSource(source, { ...assets, foliageCfg: { ...species.foliage, ...tint } }, center);
        payload.id = ++bakeReqId;
        payload.impostor = { grid: opts.grid, frameSize: opts.frameSize, supersample: opts.supersample };
        setBakeProgress(0.5);
        const res = await new Promise((resolve, reject) => { bakePending.set(payload.id, { resolve, reject }); bakeWorker.postMessage(payload, transfers); });
        bb = createImpostor(res.impostor, opts);
      } else {
        // Fallback (no worker): bake on the main renderer — briefly pauses the viewer.
        bb = await bakeImpostor(renderer, source, { ...opts, onProgress: (n, t) => setBakeProgress(n / t) });
      }
      const h = impostorOf(bb);
      if (h) h.bakeWallMs = performance.now() - t0; // serialize + bake + transfer + upload prep (rigs read it)
      // Density at the switch: match the impostor's coverage to the last rung the viewer
      // sees before it (LOD2, or the mobile ladder's LOD4), at the switch distance.
      const shown = tree.levels.filter((l) => !l.object.userData.isBillboard && !l.object.userData.hiddenInApp)
        .sort((a, b) => a.distance - b.distance);
      const last = shown[shown.length - 1]?.object;
      if (h && last && token === bakeToken && currentTree === tree) {
        // the card rung's coverage against LOD0's at its own switch first: the impostor's density and both tones
        // then measure the rung as it draws
        try {
          await calibrateCardCoverage(renderer, { tree, distance: optState.lod2Dist, fov: camera.fov });
        } catch (e) { console.warn('[SeedThree] card coverage calibration failed (species gain):', e); }
        try {
          const t1 = performance.now();
          await calibrateImpostorCoverage(renderer, bb, { rung: last, tree, distance: optState.billboardDist, fov: camera.fov, minGain: species.impostorMinGain });
          if (h.calibration) h.calibration.ms = performance.now() - t1;
        } catch (e) { console.warn('[SeedThree] impostor coverage calibration failed (gain 1):', e); }
        // the card rung's lit tone against LOD0's leaves at its own switch, then the impostor's against the rung as it
        // now draws, both under this scene's light
        if (token === bakeToken && currentTree === tree) {
          try {
            await calibrateCardTone(renderer, { tree, distance: optState.lod2Dist, fov: camera.fov, scene });
          } catch (e) { console.warn('[SeedThree] card tone calibration failed (tone 1):', e); }
        }
        if (token === bakeToken && currentTree === tree) {
          try {
            await calibrateImpostorTone(renderer, bb, { rung: last, tree, distance: optState.billboardDist, fov: camera.fov, scene });
          } catch (e) { console.warn('[SeedThree] impostor tone calibration failed (tone 1):', e); }
        }
      }
    } catch (e) {
      console.error('[SeedThree] billboard bake failed:', e);
    } finally {
      baking = false;
      setBakeProgress(null);
    }
    if (!bb) return;
    if (token !== bakeToken || currentTree !== tree) { disposeBillboard(bb); return; } // stale bake
    const i = tree.levels.findIndex((l) => l.object.userData.isBillboard);
    if (i >= 0) {
      const old = tree.levels[i].object;
      tree.levels.splice(i, 1);
      tree.remove(old);
      if (old !== groveBillboard) disposeBillboard(old); // grove still shares this one — leave it alive
    }
    // frameCameraToTree writes its computed threshold back to optState, so the
    // bake, HUD, slider, and later same-species rebuilds share one source of truth.
    const bbDist = optState.billboardDist;
    tree.addLevel(bb, bbDist, 0.05);
    applyLodMobile(tree); // mobile: re-park hidden LODs + set BB to billboardDist after the new level shuffles the order
    billboardDirty = false; // impostor now matches the current plant
    // Fold the freshly-baked billboard into the grove ONLY on the first bake after
    // a species switch — the grove is otherwise frozen (never rebuilt on edits).
    if (forestPendingBillboard) { forestPendingBillboard = false; updateForest(tree); }
    updateStatsFromCurrent();
  }

  // Fit the camera to a freshly-built tree — each species has a wildly different
  // height/spread (Joshua vs oak vs a baby yucca), so the fixed default framing
  // doesn't suit them all. Keep the current 3/4 viewing DIRECTION; only retarget
  // to the new tree's center and pull back to the distance that frames it.
  const _frameBox = new THREE.Box3();
  const _frameSphere = new THREE.Sphere();
  const _frameDir = new THREE.Vector3();
  const _frameCenter = new THREE.Vector3();
  const _frameSize = new THREE.Vector3();
  const _frameOrigin = new THREE.Vector3();
  function frameCameraToTree(tree) {
    tree.updateMatrixWorld(true);
    _frameBox.setFromObject(tree); // unions all LOD levels + foliage instances (billboard not baked yet)
    if (_frameBox.isEmpty()) return;
    _frameBox.getCenter(_frameCenter);
    _frameBox.getSize(_frameSize);
    const vFov = (camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    // Fit the tree's BOUNDING BOX (not its loose sphere) so the plant actually
    // FILLS the frame — sphere-fit leaves ~30% empty because a tree doesn't fill
    // its bounding sphere. Tiny margin = breathing room without clipping the crown.
    const halfH = _frameSize.y / 2;
    const halfW = Math.max(_frameSize.x, _frameSize.z) / 2;
    let dist = Math.max(halfH / Math.tan(vFov / 2), halfW / Math.tan(hFov / 2)) * 1.08;
    dist = Math.min(Math.max(dist, controls.minDistance + 1), controls.maxDistance - 1);
    _frameDir.copy(camera.position).sub(controls.target);
    if (_frameDir.lengthSq() < 1e-6) _frameDir.set(16, 4.5, 20);
    // Keep the viewer's HEADING (azimuth) but force a comfortable downward-looking
    // elevation, so a species switch never lands the camera low in the grass or
    // aimed up inside the canopy (the "starts inside an instance" bug).
    const az = Math.atan2(_frameDir.z, _frameDir.x);
    const el = (18 * Math.PI) / 180; // 18° above horizontal
    _frameDir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    controls.target.copy(_frameCenter);
    camera.position.copy(_frameCenter).addScaledVector(_frameDir, dist);
    // Derive first-load/species-switch thresholds from the fitted view, then
    // persist those exact metres back into optState. Previously the live LOD used
    // hidden multipliers while the sliders showed stale values, and the next
    // same-species rebuild silently jumped back to those stale absolutes.
    tree.getWorldPosition(_frameOrigin);
    const baseDist = camera.position.distanceTo(_frameOrigin);
    tree.userData.lodBaseDist = baseDist;
    // A first load/species switch establishes species-scaled defaults in both
    // desktop and mobile modes. Subsequent same-species edits still preserve the
    // user's absolute sliders because frameCameraToTree is not called for them.
    const mult = SPECIES[state.speciesKey]?.lodDistanceMultipliers
      ?? { lod1: 1.5, lod2: 3.0, billboard: 5.5 };
    optState.lod1Dist = Math.round(baseDist * mult.lod1);
    optState.lod2Dist = Math.max(optState.lod1Dist + 5, Math.round(baseDist * mult.lod2));
    optState.billboardDist = Math.max(
      optState.lod2Dist + 10, Math.round(baseDist * mult.billboard),
    );
    if (optState.mobileTarget && isMobileTree(tree)) {
      applyLodMobile(tree);
    } else {
      for (const lv of tree.levels) {
        const name = lv.object.userData.lodName;
        if (name === 'LOD1') lv.distance = optState.lod1Dist;
        else if (name === 'LOD2') lv.distance = lv.object.userData.hiddenInApp ? HIDE_DIST : optState.lod2Dist;
        else if (name === 'BB') lv.distance = optState.billboardDist;
      }
      tree.levels.sort((a, b) => a.distance - b.distance); // a rung the app never draws (HIDE_DIST) sorts last
    }
    syncFromState();
    controls.update();
  }

  // The species switch (and first load) genuinely can't dodge the WebGPU pipeline
  // recompile — new render objects for a new species. Cover the whole slow burst
  // with the loading overlay: paint it first, then run build + first render +
  // billboard bake + grove behind it so the user sees a spinner, not a frozen app.
  async function heavyRebuild(label, before = null) {
    needsRebuild = false; // claim the pending rebuild so the anim loop won't double-fire it
    // Retint the UI (incl. this loading overlay + its sap veins) BEFORE showing it,
    // so a desert switch is amber from the first painted frame, not green-then-flip.
    document.body.classList.toggle('biome-desert', (SPECIES[state.speciesKey]?.biome ?? 'temperate') === 'desert');
    setStage(label, 0.06);
    showLoading();
    try {
      await nextPaint();                            // overlay must actually paint before we block
      if (before) { await stageStep('Building the biome', 0.12); await before(); } // swap sky/ground behind the screen
      await rebuild(stageStep, true);               // fresh build (no reuse) + grove; deferBake → we bake below, behind the overlay
      // Reframe the camera for the new plant's size/center (species switch/first
      // load only — same-species edits keep your camera). Done behind the overlay
      // so it's invisible until the fade lifts on the correctly-framed scene.
      if (currentTree) frameCameraToTree(currentTree);
      // Pick the LOD the camera will actually show FIRST, so the compile behind
      // the overlay covers the exact level the loop renders next — otherwise the
      // loop re-picks a different, un-compiled level and hangs AFTER we hide.
      if (currentTree) { currentTree.autoUpdate = false; camera.updateMatrixWorld(); currentTree.update(camera); }
      await stageStep('Compiling shaders', 0.66);   // the big one — the pipeline compile blocks on the next render
      postProcessing.render();                       // force the hero pipeline compile now, behind the overlay (always via pipeline — cards' MRT needs an MRT context)
      await stageStep('Baking distant impostor', 0.86);
      clearTimeout(bakeTimer);                      // fold the normally-deferred billboard bake in too
      await bakeBillboard();                        // its RT readback + material compile also hide here
      if (horizonActive) {
        await ensureHorizonForest(stageStep);       // the species mix, its bakes, the scatter and the shell
      } else if (horizon || forestEntries.size) {
        // left the horizon world (mode off, or a desert species): free it unless it may come back
        if (envState.horizon) detachHorizon(); else disposeHorizon(true);
        if (!forest) updateForest(currentTree);
      }
      postProcessing.render();                       // re-render incl. the freshly-baked billboard card
      setStage('Ready', 1);
      // Hold until the render LOOP itself is producing smooth frames — the heavy
      // Joshua pipelines compile in the loop's first render() after we return, not
      // in our renderAsync above, so waiting on frame timing is what actually keeps
      // the overlay up through the whole freeze. The bar shine (compositor) keeps
      // animating during it, so the wait reads as smooth, not hung.
      await waitForSmoothFrames();
    } catch (e) {
      console.error('[SeedThree] heavy rebuild failed:', e);
      renewIfOutdated();
    } finally {
      hideLoading();
    }
  }

  // ---- billboard forest ring ------------------------------------------------
  // ez-tree lesson: a backdrop of trees is the cheapest "alive" multiplier.
  // Instanced copies of our own baked impostor, scattered over the hills.
  let forest = null;
  let currentCards = null;
  // The billboard the frozen grove is folded from. The center tree can re-bake its
  // OWN billboard freely on edits; we keep THIS one alive (never dispose it on a
  // re-bake) so the grove — which shares its geometry+material — never breaks. It's
  // released here in clearForest (species switch), once the live tree no longer uses it.
  let groveBillboard = null;
  function clearForest() {
    if (groveBillboard) {
      if (!currentTree?.levels?.some((l) => l.object === groveBillboard)) disposeBillboard(groveBillboard);
      groveBillboard = null;
    }
    if (!forest) return;
    scene.remove(forest);
    forest.traverse((o) => {
      if (!o.isInstancedMesh) return;
      // cloned card quads and the impostor bucket's own per-tree buffers only
      if (o.geometry.userData.forestClone || o.geometry.userData.impostorInstances) o.geometry.dispose();
      o.dispose(); // instance buffers; geometry/materials belong to the live tree (twins are cached)
    });
    forest = null;
    forestData = null;
  }
  let forestData = null; // static slots + bucket meshes for dynamic LOD rebinning
  function updateForest(tree) {
    clearForest();
    forestData = null;
    // the horizon world plants its own forest (a species mix, ensureHorizonForest) instead of the grove
    if (!tree || !currentSampler || !envState.forestCount || horizonActive) return;
    // The REAL tree, GPU-instanced, with PER-INSTANCE LOD: two pre-allocated
    // bucket sets (LOD2 geometry / billboard cards) that rebinForest() below
    // re-partitions by CAMERA distance — the grove follows the same LOD chain
    // as the hero, per tree.
    const lod2 = tree.levels.find((l) => l.object.userData.lodName === 'LOD2')?.object;
    if (!lod2) return;
    const rng = new Rng(`forest:${state.controls.seed}`);
    const N = envState.forestCount;
    const centerLocal = currentCards?.centerUniform?.value ?? new THREE.Vector3(0, 6, 0);
    const slots = [];
    {
      const q = new THREE.Quaternion();
      const pos = new THREE.Vector3();
      const scl = new THREE.Vector3();
      const Y = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < N; i++) {
        // Dense grove hugging the meadow (60% of trees in the near band); the
        // far rest CLUSTER IN THE MEADOW POCKETS (reject-sample against the
        // shared meadow noise — trees grow where the grass grows).
        let x = 0, z = 0, r = 0;
        for (let tries = 0; tries < 8; tries++) {
          const a = rng.range(0, Math.PI * 2);
          r = i < N * 0.6 ? rng.range(38, 95) : 95 + 105 * Math.sqrt(rng.next());
          x = Math.cos(a) * r; z = Math.sin(a) * r;
          if (r < 95 || (currentSampler.meadowAt?.(x, z) ?? 0) > 0.35) break;
        }
        const s = rng.range(0.5, 1.1);
        const rot = rng.range(0, Math.PI * 2);
        q.setFromAxisAngle(Y, rot);
        pos.set(x, currentSampler.heightAt(x, z) - 0.3 * s, z);
        scl.setScalar(s);
        const mtx = new THREE.Matrix4().compose(pos, q, scl);
        slots.push({ mtx, pos: pos.clone(), s, rot, origin: centerLocal.clone().applyMatrix4(mtx) });
      }
    }

    const g = new THREE.Group();
    g.name = 'forest';
    const lod2Set = { solids: [], cards: [] };   // solids: the bark, and a Joshua tree's merged leaves and flower clusters
    for (const child of lod2.children) {
      if (child.isMesh && !child.isInstancedMesh) {
        // ONLY the bark skeleton gets a forest twin. "Any plain Mesh" also
        // caught the cactus SPINE mesh (the mobile near rung keeps spines):
        // the last mesh won the `branches` bucket — the grove rebinned as
        // floating spines — while the bark twin sat orphaned at the origin
        // with identity instance matrices (the phantom saguaro at the scene
        // centre). Spines are hero-only near detail; the grove goes without,
        // exactly as the desktop grove always has (desktop LOD2 spines = 0).
        // (A merged mesh that sways like the bark says so: its material brings its own twin for the grove.)
        if (lod2.userData.barkMesh && child !== lod2.userData.barkMesh && !child.material.userData.groveTwin) continue;
        // Branch skeleton bucket (matrices filled by rebinForest). The hero
        // bark material's wind runs in tree space, but instanced offsets get
        // slot-rotated afterward (see the pipeline note in wind.js) — so the
        // forest needs a material twin driven by per-slot aWindVec/aAnchorPos.
        const geo = child.geometry.clone();
        geo.userData.forestClone = true; // clearForest disposes these
        geo.setAttribute('aWindVec', new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3));
        geo.setAttribute('aAnchorPos', new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3));
        const im = new THREE.InstancedMesh(geo, forestBarkMaterial(child.material), N);
        im.castShadow = true;    // real self-shadowing — the depth the hero has
        im.receiveShadow = true;
        im.frustumCulled = false; // counts churn with the camera
        lod2Set.solids.push(im);
        g.add(im);
      } else if (child.isGroup) {
        // Card foliage buckets: flattened (tree slot × card transform) instances.
        for (const cardsMesh of child.children) {
          if (!cardsMesh.isInstancedMesh) continue;
          const k = cardsMesh.count;
          const total = k * N;
          // fresh geometry clone: per-instance buffers sized for the whole grove
          const geo = cardsMesh.geometry.clone();
          geo.userData.forestClone = true; // clearForest disposes these
          const thick = new Float32Array(total);
          for (let t = 0; t < total; t++) thick[t] = 0.4 + 0.6 * rng.next();
          geo.setAttribute('aThickness', new THREE.InstancedBufferAttribute(thick, 1));
          geo.setAttribute('aTreeOrigin', new THREE.InstancedBufferAttribute(new Float32Array(total * 3), 3));
          // wind heading×weight + phase anchor per flattened instance, written
          // per rebin (weights come from the hero cards' CPU-side copy)
          geo.setAttribute('aWindVec', new THREE.InstancedBufferAttribute(new Float32Array(total * 3), 3));
          geo.setAttribute('aAnchorPos', new THREE.InstancedBufferAttribute(new Float32Array(total * 3), 3));
          // Tile every OTHER per-instance attribute (rosette aPack, aTanSpan, …):
          // one tree's worth of values repeated per slot. NOTE: the hero cones now
          // PRE-ALLOCATE their instanced buffers to a fixed CAP (see yucca-leaves.js
          // reuse), so a buffer's `.count` is its CAPACITY, not the live instance
          // count — the old `count >= total` skip wrongly treated CAP-sized aPack/
          // aTanSpan as "already built" and left them un-tiled (zeros → NaN wind →
          // missing grove meshes). Skip only the names rebuilt above; slice the
          // valid front of each source buffer with k (= cardsMesh.count, live n).
          const rebuilt = new Set(['aThickness', 'aTreeOrigin', 'aWindVec', 'aAnchorPos']);
          for (const [name, attr] of Object.entries(cardsMesh.geometry.attributes)) {
            if (!attr.isInstancedBufferAttribute || rebuilt.has(name)) continue;
            const arr = new attr.array.constructor(total * attr.itemSize);
            for (let slot = 0; slot < N; slot++) arr.set(attr.array.subarray(0, k * attr.itemSize), slot * k * attr.itemSize);
            geo.setAttribute(name, new THREE.InstancedBufferAttribute(arr, attr.itemSize));
          }
          // Real-geometry foliage (rosettes) lights by its own normals and its
          // hero material already reads per-instance wind attrs — share it.
          // Card foliage needs the dome-normal forest twin.
          const fmat = cardsMesh.userData.shareMaterial ? cardsMesh.material : forestCardMaterial(cardsMesh.material);
          const im = new THREE.InstancedMesh(geo, fmat, total);
          // Preserve specialized proxy-card policies (notably willow sheets).
          im.castShadow = cardsMesh.castShadow;
          im.receiveShadow = cardsMesh.receiveShadow;
          im.frustumCulled = false;
          im.userData.src = cardsMesh;
          im.userData.k = k;
          // FREEZE the hero's card transforms at grove-build time. The hero mesh is
          // REUSED in place on edits (its instanceMatrix is rewritten), so reading it
          // live in rebinForest reshaped the whole grove on every edit. Snapshot now →
          // the grove is a true frozen instance of the plant's initial state.
          { const snap = new Float32Array(k * 16), _m = new THREE.Matrix4();
            for (let j = 0; j < k; j++) { cardsMesh.getMatrixAt(j, _m); snap.set(_m.elements, j * 16); }
            im.userData.srcMatrices = snap; }
          im.userData.weights = (cardsMesh.userData.windWeights ?? null)?.slice() ?? null;
          lod2Set.cards.push(im);
          g.add(im);
        }
      }
    }

    // Impostor bucket — usable once the bake exists (until then every slot
    // renders as LOD2; the post-bake updateForest call re-adds this set). One
    // InstancedMesh of the hero's own impostor material: per tree its base,
    // scale and yaw (the slot's), a foliage tint keyed on its base position
    // (the forest cards take the same one) and one wind phase per tree.
    const bbSet = [];
    const bbLevel = tree.levels.find((l) => l.object.userData.isBillboard)?.object;
    const imp = bbLevel ? impostorOf(bbLevel) : null;
    if (imp) {
      // past the shadow map the grove's cards take the sun through the impostor's own crown sphere
      farCrown(lod2Set.cards.map((c) => c.material), imp, centerLocal);
      const untinted = lod2Set.solids.length > 1; // leaves as real geometry carry the hero's own colours
      const im = imp.makeInstances(N, { tint: untinted ? 0 : 1 });
      bbSet.push(im);
      g.add(im);
      groveBillboard = bbLevel; // grove draws this impostor's material — keep it alive across hero re-bakes
    }

    scene.add(g);
    forest = g;
    forestData = { slots, lod2Set, bbSet, pre: precomputeGrove(slots, lod2Set), split: new Uint8Array(N) };
    rebinForest(true);
  }

  // Every slot's instance data, worked out once per grove. The slots never move and the cards are the hero's FROZEN
  // snapshot, so a slot's (slot x card) matrices, wind vectors and anchors are the same at every rebin: the rebin
  // copies whole slots of these into the instance buffers instead of recomposing and decomposing every card of every
  // near tree (64 slots x k cards) four times a second while the camera moves. Same values, same order.
  function precomputeGrove(slots, lod2Set) {
    const N = slots.length;
    const pre = { branches: null, cards: [] };
    if (lod2Set.solids.length) {
      const mtx = new Float32Array(N * 16), wvec = new Float32Array(N * 3), apos = new Float32Array(N * 3);
      slots.forEach((s, i) => {
        s.mtx.toArray(mtx, i * 16);
        // wind heading back-rotated by the slot's yaw, unscaled (slots only yaw+scale uniformly); phase anchor is
        // the slot's trunk base, SHARED with its cards so they crest together
        const cos = Math.cos(-s.rot), sin = Math.sin(-s.rot);
        wvec[i * 3] = (WIND_DIR.x * cos + WIND_DIR.z * sin) / s.s;
        wvec[i * 3 + 1] = 0;
        wvec[i * 3 + 2] = (WIND_DIR.z * cos - WIND_DIR.x * sin) / s.s;
        apos[i * 3] = s.pos.x; apos[i * 3 + 1] = s.pos.y; apos[i * 3 + 2] = s.pos.z;
      });
      pre.branches = { mtx, wvec, apos };
    }
    for (const im of lod2Set.cards) {
      const { src, k, weights, srcMatrices } = im.userData;
      const mtx = new Float32Array(N * k * 16), orig = new Float32Array(N * k * 3);
      const wvec = new Float32Array(N * k * 3), apos = new Float32Array(N * k * 3);
      let w = 0;
      for (const s of slots) {
        for (let j = 0; j < k; j++) {
          if (srcMatrices) _binM.fromArray(srcMatrices, j * 16); // FROZEN snapshot, never the live hero
          else src.getMatrixAt(j, _binM);
          _binOut.multiplyMatrices(s.mtx, _binM);
          _binOut.toArray(mtx, w * 16);
          orig[w * 3] = s.origin.x; orig[w * 3 + 1] = s.origin.y; orig[w * 3 + 2] = s.origin.z;
          // combined (slot × card) frame → wind heading×weight in instance-local space; phase anchor = the slot
          // base (same as the branches)
          _binOut.decompose(_binP, _binQ, _binS);
          const wt = weights ? weights[j] : 0.6;
          _binW.copy(WIND_DIR).applyQuaternion(_binQ.invert()).divide(_binS).multiplyScalar(wt);
          wvec[w * 3] = _binW.x; wvec[w * 3 + 1] = _binW.y; wvec[w * 3 + 2] = _binW.z;
          apos[w * 3] = s.pos.x; apos[w * 3 + 1] = s.pos.y; apos[w * 3 + 2] = s.pos.z;
          w++;
        }
      }
      pre.cards.push({ k, mtx, orig, wvec, apos });
    }
    return pre;
  }

  // Re-partition the grove between LOD2 geometry and billboards by CAMERA
  // distance — per-instance LOD. Throttled: ~N distance checks while the camera
  // moves; the buffers are rewritten only when a tree actually changed sides
  // (whole slots copied from precomputeGrove), and only their used range uploads.
  const _binPos = new THREE.Vector3(1e9, 0, 0);
  let _binTime = 0;
  const _binM = new THREE.Matrix4();
  const _binOut = new THREE.Matrix4();
  const _binP = new THREE.Vector3();
  const _binQ = new THREE.Quaternion();
  const _binS = new THREE.Vector3();
  const _binW = new THREE.Vector3();
  // copy slot `s` (a run of `n` items of `size`) of `src` to item `w` of the attribute
  const copySlot = (attr, src, s, n, size, w) => attr.array.set(src.subarray(s * n * size, (s + 1) * n * size), w * size);
  const upload = (attr, items) => {
    attr.clearUpdateRanges();
    if (items > 0) { attr.addUpdateRange(0, items * attr.itemSize); attr.needsUpdate = true; }
  };
  function rebinForest(force = false) {
    if (!forestData) return;
    const now = performance.now();
    if (!force && (now - _binTime < 250 || camera.position.distanceToSquared(_binPos) < 4)) return;
    _binTime = now;
    _binPos.copy(camera.position);
    const { slots, lod2Set, bbSet, pre, split } = forestData;
    // the near (0) / far (1) split, slot by slot: nothing to write while it holds
    let changed = force;
    for (let i = 0; i < slots.length; i++) {
      const far = bbSet.length && camera.position.distanceTo(slots[i].pos) > optState.billboardDist ? 1 : 0;
      if (split[i] !== far) { split[i] = far; changed = true; }
    }
    if (!changed) return;
    for (const im of lod2Set.solids) {
      const bwv = im.geometry.attributes.aWindVec, bap = im.geometry.attributes.aAnchorPos;
      let w = 0;
      for (let s = 0; s < slots.length; s++) {
        if (split[s]) continue;
        copySlot(im.instanceMatrix, pre.branches.mtx, s, 1, 16, w);
        copySlot(bwv, pre.branches.wvec, s, 1, 3, w);
        copySlot(bap, pre.branches.apos, s, 1, 3, w);
        w++;
      }
      im.count = w;
      upload(im.instanceMatrix, w); upload(bwv, w); upload(bap, w);
    }
    lod2Set.cards.forEach((im, c) => {
      const { k, mtx, orig, wvec, apos } = pre.cards[c];
      const ga = im.geometry.attributes;
      let w = 0;
      for (let s = 0; s < slots.length; s++) {
        if (split[s]) continue;
        copySlot(im.instanceMatrix, mtx, s, k, 16, w);
        copySlot(ga.aTreeOrigin, orig, s, k, 3, w);
        copySlot(ga.aWindVec, wvec, s, k, 3, w);
        copySlot(ga.aAnchorPos, apos, s, k, 3, w);
        w += k;
      }
      im.count = w;
      upload(im.instanceMatrix, w); upload(ga.aTreeOrigin, w); upload(ga.aWindVec, w); upload(ga.aAnchorPos, w);
    });
    // the impostor stands exactly where the slot's LOD2 does: its base, scale and yaw (commit uploads the used range)
    for (const im of bbSet) {
      let w = 0;
      for (let s = 0; s < slots.length; s++) {
        if (!split[s]) continue;
        const sl = slots[s];
        im.userData.setSlot(w++, sl.pos.x, sl.pos.y, sl.pos.z, sl.s, sl.rot);
      }
      im.userData.commit(w);
    }
  }

  // ---- the horizon forest -----------------------------------------------------
  // In the horizon world the grove gives way to a forest of the biome's species mix
  // (species/mixes.js), planted out to the rim and drawn in bands (core/horizon-forest.js):
  // each species' LOD2 near, its impostor, a sparse widening subset, then the canopy
  // shell on the terrain. Each species is grown from its defaults and baked once
  // (branch cards on this renderer, its impostor on the bake worker, calibrated at the
  // forest's own switch distance), then kept across species switches and mixes.
  const FOREST_NEAR_MAX = 95; // m: no species' LOD2 band reaches further (its own switch may be nearer)
  const FOREST_EXTENT = 4000;  // m: the instanced trees' square (the shell's field covers the whole world)
  let horizon = null;          // the built forest (ensureHorizonForest)
  const forestEntries = new Map(); // species key -> its forest tree, cards, impostor (kept while the mode is on)
  async function bakeWorkerImpostor(source, assets, foliageCfg, center, opts) {
    const { payload, transfers } = await serializeSource(source, { ...assets, foliageCfg }, center);
    payload.id = ++bakeReqId;
    payload.impostor = { grid: opts.grid, frameSize: opts.frameSize, supersample: opts.supersample };
    const res = await new Promise((resolve, reject) => { bakePending.set(payload.id, { resolve, reject }); bakeWorker.postMessage(payload, transfers); });
    return createImpostor(res.impostor, opts);
  }
  async function buildForestEntry(key) {
    const sp = SPECIES[key];
    const assets = await loadSpeciesAssets(sp, sunLight);
    const controls = controlsFromSpecies(sp);
    return growForestSpecies(renderer, {
      key, species: sp, shaped: applySpeciesControls(sp, controls), seed: controls.seed, assets,
      cardRes: optState.cardRes, cardVariants: optState.cardVariants,
      grid: optState.impostorGrid, frameSize: optState.impostorFrame,
      nearMax: FOREST_NEAR_MAX, fov: camera.fov, scene,
      bakeImpostorFn: bakeWorker ? (source, center, opts) => bakeWorkerImpostor(source, assets, sp.foliage, center, opts) : null,
    });
  }
  function disposeForestEntry(e) {
    disposeTree(e.tree);
    if (e.cards) disposeBranchCards(e.cards);
  }
  function detachHorizon() {
    if (!horizon) return;
    scene.remove(horizon.forest.group);
    scene.remove(horizon.far);
  }
  function disposeHorizon(entriesToo = false) {
    if (horizon) {
      detachHorizon();
      horizon.dispose();
      horizon = null;
    }
    if (entriesToo) { for (const e of forestEntries.values()) disposeForestEntry(e); forestEntries.clear(); }
  }
  function attachHorizon() {
    if (!horizon) return;
    if (!horizon.forest.group.parent) scene.add(horizon.forest.group);
    if (!horizon.far.parent) scene.add(horizon.far);
    // the hero's own plane takes the forest floor's shade under the canopy (its rock blend
    // leaves room for one texture; it lies inside the tree range of every framed camera)
    const t = biomeRefs.terrain;
    if (t && biomeRefs.inlineTerrain && t.material.userData.canopyShellOf !== horizon.shell) {
      floorShadeAttribute(t.geometry, horizon.shell, sunDirectionUniform.value);
      applyCanopyShell(t.material, horizon.shell, { shadeOnly: true });
      t.material.userData.canopyShellOf = horizon.shell;
      t.material.needsUpdate = true;
    }
    clearForest();
    horizon.shell.uniforms.uEnabled.value = envState.canopyShell ? 1 : 0;
    horizon.forest.setDebug(envState.bandDebug);
    horizon.forest.update(camera, true);
  }
  async function ensureHorizonForest(onStage = null) {
    const seed = state.controls.seed; // the biome's terrain (and so its forest) is seeded by it
    const mixKey = envState.forestMix;
    if (horizon && horizon.mixKey === mixKey && horizon.seed === seed) { attachHorizon(); return horizon; }
    disposeHorizon();
    while (baking) await new Promise((r) => setTimeout(r, 40));
    baking = true; // holds the hero's far-LOD bake off the worker meanwhile
    const T = { t0: performance.now() };
    try {
      const mix = FOREST_MIXES[mixKey] ?? FOREST_MIXES[DEFAULT_FOREST_MIX];
      const entries = [];
      for (const [i, s] of mix.species.entries()) {
        await onStage?.(`Growing the forest: ${SPECIES[s.key].name}`, 0.87 + (0.08 * i) / mix.species.length);
        if (!forestEntries.has(s.key)) forestEntries.set(s.key, await buildForestEntry(s.key));
        entries.push({ ...forestEntries.get(s.key), weight: s.weight });
      }
      T.species = performance.now();
      // The forest draws its species' LOD2 cards, bark and impostors, never their leaf atlases:
      // free those GPU copies once baked, except the hero's (three uploads them again if the
      // hero becomes one of these species; the images stay).
      for (const e of entries) {
        if (e.species === SPECIES[state.speciesKey]) continue;
        const a = assetCache.get(e.species.name);
        for (const k of ['leafTexture', 'leafNormal', 'leafRoughness', 'leafTranslucency']) a?.[k]?.dispose();
      }
      await onStage?.('Planting the forest to the horizon', 0.96);
      const built = assembleHorizonForest({
        entries, sampler: currentSampler, seed, bands: FOREST_BANDS, extent: FOREST_EXTENT,
        terrain: { grass: biomeRefs.groundTexture, grassNormal: biomeRefs.groundNormal, rock: biomeRefs.rockTexture, rockNormal: biomeRefs.rockNormal },
      });
      T.built = performance.now();
      horizon = {
        ...built, mixKey, seed,
        timings: {
          speciesMs: T.species - T.t0, ...built.timings, totalMs: T.built - T.t0,
          perSpecies: entries.map((e) => ({ key: e.key, ...e.timings })),
        },
      };
      console.log('[horizon] forest', mixKey, JSON.stringify({ trees: built.scatter.count, spacing: +built.scatter.spacing.toFixed(2), ...horizon.timings, perSpecies: undefined }));
    } finally {
      baking = false;
    }
    attachHorizon();
    return horizon;
  }

  function onOpt(kind) {
    if (kind === 'preview') {
      applyFog();
      // Selecting the billboard LOD is an explicit "show me the impostor" action, so
      // bake it fresh for the CURRENT plant if it's stale. Editing itself NEVER bakes
      // (instant, no freeze); the one-time bake only happens when you ask to see it.
      if (optState.preview === 3 && billboardDirty) scheduleBillboardBake();
      return;
    }
    if (kind === 'rebuild') { requestRebuild(); return; }
    if (kind === 'rebake') { scheduleBillboardBake(); return; }
    if (kind === 'dist' && currentTree) {
      // Keep switch distances monotonic, then write them into the live LOD.
      optState.lod2Dist = Math.max(optState.lod2Dist, optState.lod1Dist + 5);
      optState.billboardDist = Math.max(optState.billboardDist, optState.lod2Dist + 10);
      if (optState.mobileTarget && isMobileTree(currentTree)) {
        // Retarget (keep-names): LOD1→extra card #1 (LOD3), LOD2→extra card #2
        // (LOD4), Billboard→BB. The near card LOD (LOD2) stays fixed at 0.
        applyLodMobile(currentTree);
      } else {
        for (const l of currentTree.levels) {
          const nm = l.object.userData.lodName;
          if (nm === 'LOD1') l.distance = optState.lod1Dist;
          else if (nm === 'LOD2') l.distance = l.object.userData.hiddenInApp ? HIDE_DIST : optState.lod2Dist;
          else if (nm === 'BB') l.distance = optState.billboardDist;
        }
        currentTree.levels.sort((a, b) => a.distance - b.distance);
      }
      syncFromState(); // reflect any clamping back into the sliders
      updateStatsFromCurrent();
    }
  }

  // ---- GUI ----------------------------------------------------------------
  const { syncFromState, applyPreset } = buildGUI({
    speciesMap: SPECIES,
    state,
    sunState,
    envState,
    optState,
    camState,
    onCamera: () => applyCamera(),
    // Load-preset rebuild: state.speciesKey + state.controls are already set by the
    // GUI's applyPreset; run the full biome + build for them (heavyRebuild does NOT
    // reset controls — only the species dropdown's onChange path does).
    onLoadRebuild: () => heavyRebuild(`Loading ${SPECIES[state.speciesKey].name}…`, () => buildBiome(SPECIES[state.speciesKey])),
    onMaterialTweak: () => applyMaterialTweaks(), // live leaf/bark tint/alpha/flat, no rebuild
    onOpt,
    onSun: () => updateSun(),
    onScaleRef: (v) => { scaleRef.visible = v; },
    onFog: () => applyFog(),
    onGtao: () => setAOOutput(), // legacy state key; swaps N8AO vs plain beauty
    onAA: () => applyAA(),       // toggle MSAA on the scene pass
    windState,
    onWind: () => applyWind(),
    onForest: () => updateForest(currentTree),
    onSpom: async () => {
      // Toggling parallax rebuilds the biome (new terrain material) — cover the
      // recompile with the loading overlay.
      setStage(envState.spom ? 'Enabling parallax terrain…' : 'Disabling parallax terrain…', 0.3);
      showLoading();
      try {
        await nextPaint();
        await buildBiome(SPECIES[state.speciesKey]);
        if (horizonActive) attachHorizon(); // the new hero plane takes the shell (inline material only)
        postProcessing.render();
        await waitForSmoothFrames();
      } finally { hideLoading(); }
    },
    // The horizon forest (Environment folder): toggling the mode or the mix rebuilds the
    // biome behind the loading overlay; the shell and the band colours are live uniforms.
    forestMixes: Object.fromEntries(Object.entries(FOREST_MIXES).map(([k, m]) => [m.name, k])),
    onHorizon: (kind) => {
      if (kind === 'shell') { if (horizon) horizon.shell.uniforms.uEnabled.value = envState.canopyShell ? 1 : 0; return; }
      if (kind === 'debug') { horizon?.forest.setDebug(envState.bandDebug); return; }
      if (kind === 'mix' && !horizonActive) return;
      heavyRebuild(envState.horizon ? 'Planting the forest to the horizon…' : 'Back to the grove…', () => buildBiome(SPECIES[state.speciesKey]));
    },
    onChange: (speciesChanged) => {
      if (speciesChanged) {
        state.controls = controlsFromSpecies(SPECIES[state.speciesKey]);
        syncFromState();
        // Species switch is the unavoidable-recompile path → show the loading
        // overlay and run the biome swap + build + bake behind it.
        heavyRebuild(`Growing ${SPECIES[state.speciesKey].name}…`, () => buildBiome(SPECIES[state.speciesKey]));
      } else {
        requestRebuild(); // same species: hero reuse keeps this instant, no overlay
      }
    },
    onRandomize: () => {
      state.controls.seed = 1 + Math.floor(Math.random() * 9998);
      syncFromState();
      requestRebuild();
    },
    // PNG snapshot (ez-tree parity): render a fresh frame and grab the WebGPU
    // canvas in the same task (the drawing buffer isn't preserved after present).
    onExportPNG: async () => {
      try {
        postProcessing.render(); // render through the pipeline (AO if enabled)
        const bmp = await createImageBitmap(renderer.domElement);
        const oc = new OffscreenCanvas(bmp.width, bmp.height);
        oc.getContext('2d').drawImage(bmp, 0, 0);
        const blob = await oc.convertToBlob({ type: 'image/png' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${SPECIES[state.speciesKey].name.replace(/\s+/g, '_')}_seed${state.controls.seed}.png`;
        document.body.appendChild(a); a.click(); a.remove();
      } catch (e) { console.error('PNG export failed:', e); }
    },
    onExport: async () => {
      if (!currentTree) return;
      try {
        // Bake the far-LOD billboard fresh for THIS plant right before export — it's
        // the plant's far LOD in the downloaded GLB. We do NOT re-bake during editing
        // (that froze the UX); a one-time bake on download is where the user expects a
        // brief wait. Let any in-flight edit rebuild / prior bake settle first. The
        // grove is decoupled (groveBillboard), so this never disturbs the instances.
        while (rebuilding || baking) await new Promise((r) => setTimeout(r, 40));
        if (billboardDirty) await bakeBillboard(); // usually already fresh (auto-rebakes on edit); guarantee it for the GLB
        const size = await downloadGLB(currentTree, `${SPECIES[state.speciesKey].name.replace(/\s+/g, '_')}_seed${state.controls.seed}`);
        if (size) console.log(`[SeedThree] exported GLB (${(size / 1024).toFixed(0)} KB)`);
      } catch (e) {
        console.error('GLB export failed:', e);
        fail(`GLB export failed: ${e.message}`);
      }
    },
    // The engine pack bakes an impostor of its own on this renderer, so the viewer stands still meanwhile. Views of 256
    // texels if the app's own impostor has them (Optimization / LODs), else of 128.
    onExportPack: async () => {
      if (!currentTree) return;
      const species = SPECIES[state.speciesKey], name = `${species.name.replace(/\s+/g, '_')}_seed${state.controls.seed}`;
      try {
        await saveFile(`${name}.zip`, 'Engine pack', 'application/zip', async () => {
          while (rebuilding || baking) await new Promise((r) => setTimeout(r, 40));
          if (billboardDirty) await bakeBillboard();
          baking = true;
          renderer.setAnimationLoop(null);
          setBakeProgress(0);
          try {
            const { exportEnginePack } = await import('./core/engine-pack.js');
            return (await exportEnginePack({
              renderer, group: currentTree, name,
              frameSize: optState.impostorFrame === 256 ? 256 : 128, onProgress: setBakeProgress,
            })).zip;
          } finally {
            baking = false;
            setBakeProgress(null);
            renderer.setAnimationLoop(drawFrame);
          }
        });
      } catch (e) {
        console.error('Engine pack failed:', e);
        fail(`Engine pack failed: ${e.message}`);
      }
    },
  });

  // First build compiles pipelines from cold → same overlay treatment as a switch.
  await heavyRebuild('Growing SeedThree…', async () => {
    await buildBiome(SPECIES[state.speciesKey]);
    updateSun(); // apply elevation-based color/intensity to the initial sun
  });

  // Volumetric clouds — built once (the 3D noise texture is expensive to regen).
  scene.add(buildVolumetricClouds({ count: 8, altitude: 85, spread: 190 }));

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  postProcessing.render(); // first frame even if backgrounded (always via pipeline)
  let fpsFrames = 0;
  let fpsT0 = performance.now();
  let drawnAt = 0;
  const drawFrame = () => {
    // While a far picture is baked, off-thread but on the same card, the page draws 40 times a second. Undamped, a fast
    // screen drew 240 and left the bake so little of the card that a big tree's took minutes.
    const now = performance.now();
    if (baking && now - drawnAt < 24) return;
    drawnAt = now;
    fpsFrames++;
    if (now - fpsT0 >= 500) {
      fpsDisplay = Math.round((fpsFrames * 1000) / (now - fpsT0));
      fpsFrames = 0;
      fpsT0 = now;
      refreshHud();
    }
    // Debounce: rebuild only ~130ms after the last control change, and never
    // overlap rebuilds — otherwise dragging a slider recreates the foliage node
    // material every frame and the leaves flicker out mid-recompile.
    if (needsRebuild && !rebuilding && performance.now() - lastChangeAt > 130) {
      needsRebuild = false;
      rebuild();
    }
    controls.update();
    rebinForest(); // per-instance forest LOD follows the camera (throttled)
    if (horizon && horizonActive) {
      horizon.forest.update(camera); // the bands' view position every frame; near / far rebins as it travels
      // the sky dome and the sun ride with the camera: the world is far bigger than the dome
      biomeRefs.sky?.position.copy(camera.position);
      if (biomeRefs.sun) biomeRefs.sun.position.copy(sunDirectionUniform.value).multiplyScalar(700).add(camera.position);
    }
    // LOD selection is driven HERE from the view camera, never by the renderer
    // (autoUpdate off): the shadow pass would otherwise re-pick the level from
    // the SUN's camera ~100m out, casting a low-LOD shadow under a LOD0 tree.
    // 'auto' picks by camera distance; a number forces that level (billboard may
    // not be baked yet — clamp).
    if (currentTree) {
      currentTree.autoUpdate = false;
      if (optState.preview === 'auto') {
        camera.updateMatrixWorld();
        currentTree.update(camera);
      } else {
        // Force the Nth VISIBLE level, sorted by distance and skipping the hidden mesh
        // LODs that mobile parks off-screen — so the dropdown's LOD0/1/2/BB map to the
        // SAME levels the HUD renumbers, never a parked high-poly LOD or the wrong
        // billboard (the mobile preview-selector bug).
        const vis = currentTree.levels.filter((l) => !l.object.userData.hiddenInApp).sort((a, b) => a.distance - b.distance);
        const idx = Math.min(optState.preview, vis.length - 1);
        currentTree.levels.forEach((l) => { l.object.visible = false; });
        if (vis[idx]) vis[idx].object.visible = true;
      }
    }
    renderFrame(); // N8AO or plain beauty; billboard bake is off-thread
  };
  renderer.setAnimationLoop(drawFrame);

  Object.assign(window, { THREE, scene, camera, controls, getTree: () => currentTree, renderer, state, optState, envState, postProcessing, aoPass, scenePass, setAOOutput, applyAA, assetCache, rebuild: () => { needsRebuild = true; }, _rebuildNow: rebuild, rebakeFar: () => scheduleBillboardBake(), applyPreset,
    horizonForest: () => horizon, horizonHazeDensity });
}

main().catch((e) => { fail(`Init failed: ${e?.stack || e}`); renewIfOutdated(); });
