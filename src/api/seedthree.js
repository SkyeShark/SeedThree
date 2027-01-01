// SeedThree headless API — design and grow SeedThree plants programmatically,
// with no dev server, no browser, and (for pure geometry) no GPU. This is a thin
// ADAPTER over the exact same generation code the app runs: it imports the real
// species presets, the real control→param mapping (ui/controls.js), and the real
// buildTree, so a tree grown here is identical to one grown in the UI. Nothing in
// the app is modified; the Vite bundle never imports this file.
//
// It is runtime-agnostic — it runs under Node and under Deno (the eidoverse
// target) unchanged, because SeedThree and eidoverse share the same stack
// (three@0.184 WebGPU + NodeMaterial/TSL) and the same bare specifiers
// (`three/webgpu`, `three/tsl`), which eidoverse's import map already resolves.
//
// Two tiers of use:
//   • GEOMETRY (no GPU): generate() → a THREE.LOD of real branch/leaf geometry.
//     The FULL plant grows (canopy, rosettes, spines) over placeholder 1×1
//     textures fed through the real material factories, so headless stats and
//     bounds match the app exactly. Runs anywhere. Great for agents that want
//     to design shapes, read stats, and round-trip presets.
//   • TEXTURED (needs a real THREE renderer/device, e.g. inside an eidoverse
//     scene): createTree({ loadTexture }) loads the species' PBR maps through an
//     injected loader and builds the app's real bark/leaf/rosette/spine materials.
//     (Baked card/billboard far-LODs additionally need a renderer to render-to-
//     texture — see bakeLODs() note — but a hero tree up close never needs them.)
//
// The design/introspection surface (listSpecies, getSchema, defaultControls,
// toPreset/fromPreset) is what an agent uses to know which knobs exist, set them,
// and hand a `seedthree-preset/1` JSON back to the human to open in the app.

import '../core/instancing.js'; // one shader program per material, not per instanced mesh
import { SPECIES, DEFAULT_SPECIES } from '../species/index.js';
import {
  controlsFromSpecies, applySpeciesControls, ADVANCED_LEVEL_PARAMS, CROWN_SHAPES,
} from '../ui/controls.js';
import {
  buildTree, makeBarkMaterial, makeThatchBarkMaterial, individualizePalm, barkLayersFor,
} from '../core/tree.js';
import { makeFoliageMaterial } from '../core/leaf-cards.js';
import { fruitFromModel, makeAtlasFruitGeometry, makeAtlasFruitGeometryLow } from '../core/fruit.js';
import { bakeCardSets } from '../core/branch-cards.js';
import { bakeFrondCards } from '../core/frond-builder.js';
import { exportedLevels, FULL, freeFullPlant, fullPlant, lodDistances, openingDistance, OUT_OF_SIGHT, PHONE_NEAR, trianglesOf } from '../core/lod-distances.js';
import { makeRosetteMaterial } from '../core/agave-leaves.js';
import { prepareBlooms, grownBlooms } from '../core/blooms.js';
import { GUESTS, guestOf } from '../species/guests.js';
import { makeCactusSkinMaterial, makeAreoleMaterial } from '../core/cactus-material.js';
import { generateSkeleton } from '../core/weber-penn.js';
import { youngOf } from '../core/grow-up.js';
import { generateDichotomous } from '../core/dichotomous.js';
import { generateClimber } from '../core/climber.js';
import { generateBed } from '../core/mushroom-bed.js';
import { applyFoliageAssetMips } from '../core/coverage-mips.js';
import { bakeImpostor, bakeSamples, impostorOf, lightThroughColour, meanFoliageRoughness, calibrateImpostorCoverage, calibrateImpostorTone, calibrateCardTone, calibrateCardCoverage } from '../core/impostor.js';
import { IMPOSTOR_DEFAULTS, IMPOSTOR_GRIDS, IMPOSTOR_FRAME_SIZES, atlasBytes } from '../core/impostor-layout.js';
import { Rng } from '../core/rng.js';
import { windStrength, windSpeed, sunDirectionUniform } from '../core/wind.js';
import { setSnow } from '../core/snow.js';
import { FOREST_MIXES, DEFAULT_FOREST_MIX } from '../species/mixes.js';
import { FOREST_BANDS, scatterForest, canopyField, sampleField, bandState } from '../core/forest-scatter.js';
import { makeHorizonSampler, horizonGrids, HORIZON_TERRAIN } from '../core/horizon-terrain.js';
import { zenithView, crownFromAbove, bakeCanopyTexture, makeCanopyShell, applyCanopyShell } from '../core/canopy-shell.js';
import { growForestSpecies, assembleHorizonForest, createHorizonForest } from '../core/horizon-forest.js';
import {
  Box3, Vector3, Scene, Mesh, InstancedMesh, Group, MeshStandardMaterial, Color,
  BufferGeometry, InstancedBufferAttribute, DataTexture, RGBAFormat, SRGBColorSpace,
} from 'three/webgpu';

export { SPECIES, DEFAULT_SPECIES, CROWN_SHAPES };
// The horizon forest's building blocks (core/forest-scatter.js, horizon-terrain.js, canopy-shell.js,
// horizon-forest.js): pure planning runs headless; baking and drawing need a renderer.
export {
  FOREST_MIXES, DEFAULT_FOREST_MIX, FOREST_BANDS, HORIZON_TERRAIN,
  scatterForest, canopyField, sampleField, bandState, makeHorizonSampler, horizonGrids,
  zenithView, crownFromAbove, bakeCanopyTexture, makeCanopyShell, applyCanopyShell,
  growForestSpecies, assembleHorizonForest, createHorizonForest,
};

const speciesOrThrow = (key) => {
  const sp = SPECIES[key];
  if (!sp) throw new Error(`[seedthree] unknown species "${key}". Known: ${Object.keys(SPECIES).join(', ')}`);
  return sp;
};

// ---- introspection --------------------------------------------------------

/** One-line descriptor per species — the menu an agent picks from. */
const generatorOf = (sp) => (sp.params?.bed ? 'mushroom-bed' : sp.params?.climb ? 'climber' : null) ?? ({ fronds: 'dichotomous-trunk+fronds', rosette: 'dichotomous-lsystem', sprayClusters: 'dichotomous-lsystem' }[sp.foliageType] ?? 'weber-penn');

export function listSpecies() {
  return Object.entries(SPECIES).map(([key, sp]) => ({
    key, name: sp.name, latin: sp.latin ?? null, biome: sp.biome ?? null,
    foliageType: sp.foliageType ?? 'leaves', cactus: !!sp.cactus,
    generator: generatorOf(sp),
  }));
}

function knob(entry, sp, group) {
  const k = { key: entry.key, name: entry.name, group, default: entry.get(sp) };
  if (entry.dropdown) k.options = entry.dropdown;
  else { k.min = entry.min; k.max = entry.max; k.step = entry.step; }
  if (entry.only) k.only = entry.only; // (it does something only while another dial stands at one of these)
  return k;
}

// The globally-editable controls (not species-specific) that the UI exposes,
// with their UI ranges. Only the ones relevant to the species' type are returned.
function globalKnobs(sp) {
  const rosette = sp.foliageType === 'rosette';
  const cactus = !!sp.cactus;
  const out = [
    { key: 'seed', name: 'Seed', group: 'global', min: 1, max: 9999, step: 1, default: 1 },
    { key: 'showLeaves', name: 'Show leaves', group: 'global', type: 'bool', default: true },
    { key: 'tileWorldSize', name: 'Bark tiling (m)', group: 'global', min: 0.6, max: 3.0, step: 0.05, default: sp.tileWorldSize ?? 1.5 },
    { key: 'barkTint', name: 'Bark tint', group: 'material', type: 'color', default: 0xffffff },
    { key: 'barkFlat', name: 'Bark flat shading', group: 'material', type: 'bool', default: false },
  ];
  const fronds = sp.foliageType === 'fronds';
  if (fronds) out.push(
    { key: 'leafColorize', name: 'Leaf tint', group: 'material', type: 'color', default: 0xffffff },
    { key: 'leafTintAmount', name: 'Leaf tint amount', group: 'material', min: 0, max: 1, step: 0.01, default: 0 },
    { key: 'leafAlpha', name: 'Leaf alpha test', group: 'material', min: 0, max: 1, step: 0.01, default: sp.foliage?.alphaTest ?? 0.4 },
  );
  if (!rosette && !fronds) out.push(
    { key: 'leafColorize', name: 'Leaf tint', group: 'material', type: 'color', default: 0xffffff },
    { key: 'leafTintAmount', name: 'Leaf tint amount', group: 'material', min: 0, max: 1, step: 0.01, default: 0 },
    { key: 'leafAngle', name: 'Leaf angle', group: 'material', min: 0, max: 100, step: 1, default: sp.foliage?.downAngle ?? 52 },
    { key: 'leafStart', name: 'Leaf start', group: 'material', min: 0, max: 1, step: 0.01, default: sp.foliage?.startFrac ?? 0.1 },
    { key: 'leafSizeVar', name: 'Leaf size variance', group: 'material', min: 0, max: 1, step: 0.01, default: sp.foliage?.sizeVar ?? 0.3 },
    { key: 'leafAlpha', name: 'Leaf alpha test', group: 'material', min: 0, max: 1, step: 0.01, default: sp.foliage?.alphaTest ?? 0.4 },
    { key: 'leafQuads', name: 'Leaf billboard', group: 'material', options: { 'Single': 1, 'Crossed (double)': 2 }, default: sp.foliage?.quads ?? 2 },
  );
  if (rosette && !cactus) out.push(
    { key: 'frondGreenTint', name: 'Frond green tint', group: 'material', type: 'color', default: 0xffffff },
    { key: 'frondDryTint', name: 'Frond dry tint', group: 'material', type: 'color', default: 0xffffff },
    { key: 'frondDryestTint', name: 'Frond dryest tint', group: 'material', type: 'color', default: 0xffffff },
    { key: 'frondDryness', name: 'Frond dryness', group: 'material', min: 0, max: 1, step: 0.01, default: 0 },
  );
  if (cactus) out.push(
    { key: 'spineTint', name: 'Spine tint', group: 'material', type: 'color', default: 0xffffff },
    { key: 'barkDamage', name: 'Bark damage', group: 'material', min: 0, max: 1, step: 0.01, default: sp.barkDamage ?? 0.35 },
  );
  return out;
}

// The LOD/optimization options buildTree accepts (lodOpts). Card/billboard bakes
// need a renderer; the rest (mesh quality, distances, budgets, density, prune)
// shape the real-geometry LODs and work headless.
export const LOD_OPTIONS = [
  // Branch/trunk quality (rosette cones are OFF this dial): sides AND ring
  // density of the tubes. Default 0.8 is the normalization anchor (tree.js
  // MESHQ_DEFAULT); below it the ring decimation ramps up on every level
  // including the hero LOD0.
  { key: 'meshQuality', name: 'Branch/trunk quality', min: 0.3, max: 1, step: 0.05, default: 0.8 },
  { key: 'lod1Dist', name: 'LOD1 at (m)', min: 5, max: 80, step: 1, default: 35 },
  { key: 'lod2Dist', name: 'LOD2 at (m)', min: 15, max: 150, step: 1, default: 70 },
  { key: 'billboardDist', name: 'Billboard at (m)', min: 30, max: 300, step: 1, default: 120 },
  { key: 'lod1Pct', name: 'LOD1 budget (%)', min: 15, max: 85, step: 5, default: 50, temperateOnly: true },
  { key: 'lod2Pct', name: 'LOD2 budget (%)', min: 4, max: 40, step: 1, default: 15, temperateOnly: true },
  { key: 'lod1Density', name: 'LOD1 density', min: 0.2, max: 1, step: 0.05, default: 1 },
  { key: 'lod2Density', name: 'LOD2 density', min: 0.2, max: 1, step: 0.05, default: 1 },
  { key: 'lod1Prune', name: 'LOD1 prune', min: 0, max: 0.85, step: 0.05, default: 0, temperateOnly: true },
  { key: 'lod2Prune', name: 'LOD2 prune', min: 0, max: 0.85, step: 0.05, default: 0.35, temperateOnly: true },
  // For phones: LOD0 has `phoneNear` triangles at the most (a large crown up to half as many again), LOD1 half as many and LOD2 a fifth or so. A level that is over its limit is drawn anew for it, the same plant at the same distances; one that is under it stays.
  { key: 'mobileTarget', name: 'Mobile performance target', type: 'bool', default: false },
  { key: 'phoneNear', name: 'Mobile: triangles at most', min: 5000, max: 60000, step: 1000, default: PHONE_NEAR },
];

// How the TEXTURED tier prepares the species' maps before upload (buildAssets /
// createTree options; generate()'s placeholder bag has nothing to prepare).
export const TEXTURE_OPTIONS = [
  // Mips of the leaf / frond / spine maps that keep their alpha-tested coverage
  // at every level (core/coverage-mips.js): far foliage holds its density
  // instead of thickening into a blob. Replaces whatever mips the host's loader
  // made (eidoverse's CPU box chain, the browser's GPU box filter).
  { key: 'coverageMips', name: 'Coverage-preserving foliage mips', type: 'bool', default: true },
];

// The far LOD: a multi-view impostor baked from LOD0 (core/impostor.js). Needs a
// renderer (render-to-texture): bakeImpostorLevel({ renderer, group, ... }).
export const IMPOSTOR_OPTIONS = [
  // grid x grid views over the hemisphere above the plant (horizon around the
  // edge, straight down in the middle); each frame blends the three nearest
  { key: 'grid', name: 'Impostor views per side', options: Object.fromEntries(IMPOSTOR_GRIDS.map((g) => [`${g} x ${g}`, g])), default: IMPOSTOR_DEFAULTS.grid },
  // texels per view; atlas = grid * frameSize square, two RGBA8 atlases + mips
  { key: 'frameSize', name: 'Impostor texels per view', options: Object.fromEntries(IMPOSTOR_FRAME_SIZES.map((s) => [`${s}`, s])), default: IMPOSTOR_DEFAULTS.frameSize },
  { key: 'distance', name: 'Impostor at (m)', min: 30, max: 300, step: 1, default: 120 },
];

// The horizon forest (buildHorizonForest; the app's Environment > Forest to the horizon): a
// species mix planted on a world kilometres wide, drawn in bands by distance from the camera.
const B = FOREST_BANDS;
export const FOREST_OPTIONS = [
  { key: 'mix', name: 'Forest mix', options: Object.fromEntries(Object.entries(FOREST_MIXES).map(([k, m]) => [m.name, k])), default: DEFAULT_FOREST_MIX },
  { key: 'seed', name: 'Terrain + forest seed', min: 1, max: 9999, step: 1, default: 1 },
  { key: 'extent', name: 'Planted square, half-size (m)', min: 1000, max: 6000, step: 100, default: 4000 },
  // each species' LOD2 band ends at its own framed switch distance, capped here; its impostor grows in
  // (opaque, from its core) over nearFade x that distance while the LOD2 tree still stands
  { key: 'nearMax', name: 'LOD2 band reaches at most (m)', min: 40, max: 200, step: 5, default: 95 },
  { key: 'bands.nearFade', name: 'Impostor grow-in window (share of the switch)', min: 0, max: 0.6, step: 0.05, default: B.nearFade },
  { key: 'bands.sparseStart', name: 'Sparse band starts (m)', min: 200, max: 3000, step: 10, default: B.sparseStart },
  { key: 'bands.sparseEnd', name: 'Sparse band ends (m)', min: 300, max: 4000, step: 10, default: B.sparseEnd },
  { key: 'bands.sparseKeep', name: 'Share of trees kept past the sparse band', min: 0.1, max: 1, step: 0.01, default: B.sparseKeep },
  { key: 'bands.growWidth', name: 'Survivors widen by', min: 0, max: 1.5, step: 0.05, default: B.growWidth },
  { key: 'bands.fadeStart', name: 'Last trees start leaving (m)', min: 500, max: 6000, step: 10, default: B.fadeStart },
  { key: 'bands.fadeEnd', name: 'Last trees gone (m)', min: 600, max: 6500, step: 10, default: B.fadeEnd },
  { key: 'bands.shellStart', name: 'Canopy shell starts rising (m)', min: 400, max: 6000, step: 10, default: B.shellStart },
  { key: 'bands.shellEnd', name: 'Canopy shell fully risen (m)', min: 500, max: 7000, step: 10, default: B.shellEnd },
];

/**
 * A horizon forest for a live scene: grows and bakes each species of a mix (the app's own
 * builders: core/horizon-forest.js growForestSpecies), plants it on the extended terrain
 * (makeHorizonSampler: the hero's hills out to a rim kilometres away) and builds its bands,
 * its canopy shell and the far terrain rings. Needs a renderer (card, impostor and calibration
 * bakes); pause your render loop while it runs. Options: describe(species, 'forest').
 * @param {object} o
 * @param {object} o.renderer
 * @param {string} [o.mix]  a FOREST_MIXES key ('broadleaf' | 'conifer' | 'eastern' | 'riverside' | 'european' | 'northern')
 * @param {number} [o.seed=1]  terrain + forest seed
 * @param {Function} [o.loadTexture]  as createTree (without it the species use placeholder maps)
 * @param {string} [o.assetsDir='assets']
 * @param {object} [o.sampler]  a height sampler (makeHorizonSampler(seed) by default)
 * @param {object} [o.bands]  overrides of FOREST_BANDS; [o.extent=4000]; [o.nearMax=95]
 * @param {object} [o.groundTextures]  { grass, grassNormal, rock, rockNormal } for the far terrain
 * @param {THREE.Scene} [o.scene]  the scene the forest is lit in: its lights set each impostor's tone against its
 *   near rung (calibrateImpostorTone; without it the tones stay 1)
 * @returns {Promise<object>} { forest: { group, update(camera), stats(), setDebug(on), dispose() }, far (Group),
 *   shell, scatter, field, canopy, grids, timings, dispose() }: add forest.group and far to your scene and call
 *   forest.update(camera) every frame
 */
export async function buildHorizonForest({ renderer, mix = DEFAULT_FOREST_MIX, seed = 1, loadTexture = null, assetsDir = 'assets', sampler = null, bands = {}, extent = 4000, nearMax = 95, grid, frameSize, groundTextures = {}, scene = null } = {}) {
  if (!renderer) throw new Error('[seedthree] buildHorizonForest needs a renderer (card, impostor and calibration bakes)');
  const m = FOREST_MIXES[mix];
  if (!m) throw new Error(`[seedthree] unknown forest mix "${mix}". Known: ${Object.keys(FOREST_MIXES).join(', ')}`);
  const entries = [];
  for (const s of m.species) {
    const sp = speciesOrThrow(s.key);
    const assets = loadTexture ? await buildAssets({ species: s.key, loadTexture, assetsDir }) : placeholderAssets(s.key);
    const controls = controlsFromSpecies(sp);
    const e = await growForestSpecies(renderer, {
      key: s.key, species: sp, shaped: applySpeciesControls(sp, controls), seed: controls.seed, assets,
      nearMax, grid: grid ?? IMPOSTOR_DEFAULTS.grid, frameSize: frameSize ?? IMPOSTOR_DEFAULTS.frameSize, scene,
    });
    entries.push({ ...e, weight: s.weight });
  }
  return assembleHorizonForest({ entries, sampler: sampler ?? makeHorizonSampler(seed), seed, bands, extent, terrain: groundTextures });
}

/**
 * The full knob vocabulary for a species: exactly what the UI exposes, as data.
 *   shape    — the species' own headline dials (branch density, fork generations…)
 *   advanced — per-level Weber-Penn dials (temperate, as `paramOverrides.<key>.<lvl>`
 *              paths) OR the flat L-system dials (rosette/cactus)
 *   global   — seed / showLeaves / bark tiling
 *   material — live tint/alpha/flat dials (leaf, bark, frond, spine)
 *   lod      — the LOD/optimization options for generate()'s `lod` arg
 *   textures — map preparation for the textured tier (buildAssets / createTree)
 *   impostor — the far LOD's bake (bakeImpostorLevel; needs a renderer)
 *   forest   — a species mix to the horizon, in bands (buildHorizonForest; needs a renderer)
 */
export function getSchema(speciesKey) {
  const sp = speciesOrThrow(speciesKey);
  const shape = (sp.controls ?? []).map((e) => knob(e, sp, 'shape'));

  const advanced = (sp.advancedControls ?? []).map((e) => knob(e, sp, 'advanced')); // (a species' own; all that shrubs, rosettes, palms and ferns have)
  if (generatorOf(sp) === 'weber-penn') {
    // Trees: per-level dials written into controls.paramOverrides[key][level].
    const levels = sp.params?.levels ?? 3;
    for (const m of ADVANCED_LEVEL_PARAMS) {
      const lo = m.trunk ? 0 : 1;
      for (let lvl = lo; lvl <= levels - 1; lvl++) {
        advanced.push({
          path: `paramOverrides.${m.key}.${lvl}`, name: `${m.name} · L${lvl}`, group: 'advanced',
          min: m.min, max: m.max, step: m.step, default: sp.params?.[m.key]?.[lvl] ?? m.dflt,
        });
      }
    }
    // General growth-force tropism (ez-tree parity).
    advanced.push(
      { key: 'forceDirX', name: 'Force dir X', group: 'advanced', min: -1, max: 1, step: 0.01, default: sp.params?.forceDir?.x ?? 0 },
      { key: 'forceDirY', name: 'Force dir Y', group: 'advanced', min: -1, max: 1, step: 0.01, default: sp.params?.forceDir?.y ?? 1 },
      { key: 'forceDirZ', name: 'Force dir Z', group: 'advanced', min: -1, max: 1, step: 0.01, default: sp.params?.forceDir?.z ?? 0 },
      { key: 'forceStrength', name: 'Force strength', group: 'advanced', min: 0, max: 0.12, step: 0.001, default: sp.params?.forceStrength ?? 0 },
    );
  }

  return {
    species: speciesKey, name: sp.name, latin: sp.latin ?? null, biome: sp.biome ?? null,
    foliageType: sp.foliageType ?? 'leaves', cactus: !!sp.cactus,
    generator: generatorOf(sp),
    shape, advanced, global: globalKnobs(sp),
    lod: LOD_OPTIONS.filter((o) => !o.temperateOnly || generatorOf(sp) === 'weber-penn'),
    textures: TEXTURE_OPTIONS,
    impostor: IMPOSTOR_OPTIONS,
    forest: FOREST_OPTIONS,
  };
}

/** The default control object for a species (identical to a fresh UI load). */
export function defaultControls(speciesKey) {
  return controlsFromSpecies(speciesOrThrow(speciesKey));
}

// ---- describe(): the agent-facing TEXT menu ---------------------------------
// Progressive disclosure, mirroring the app's collapsed panel: the first hit is
// species + SEED (the seed alone gives endless distinct plants — it's the main
// dial), and the granular knobs stay behind named "folders" you open on demand,
// exactly like clicking a section header in the UI. This keeps an agent's first
// contact to one decision instead of eighty.

const onlyWhile = (k) => (k.only ? `; only while ${Object.entries(k.only).map(([key, values]) => `${key} is ${values.join(' or ')}`).join(' and ')}` : '');
const fmtKnob = (k) => {
  const id = k.key ?? k.path;
  if (k.options) return `  ${id} — ${k.name}; one of {${Object.entries(k.options).map(([n, v]) => `${n}:${v}`).join(', ')}} (default ${k.default})`;
  if (k.type === 'bool') return `  ${id} — ${k.name}; true|false (default ${k.default})`;
  if (k.type === 'color') return `  ${id} — ${k.name}; hex color (default 0x${(k.default ?? 0xffffff).toString(16)})`;
  return `  ${id} — ${k.name}; ${k.min}..${k.max} step ${k.step} (default ${k.default})${onlyWhile(k)}`;
};

/**
 * Text menu for agents. Call with no args for the species list; with a species
 * key for its quick-start + folder index; with (species, folder) to open one
 * folder ('shape' | 'advanced' | 'global' | 'material' | 'lod' | 'textures' | 'impostor').
 */
export function describe(speciesKey = null, folder = null) {
  if (!speciesKey) {
    const rows = listSpecies().map((s) => `  ${s.key.padEnd(14)} ${s.name}${s.latin ? ` (${s.latin})` : ''} — ${s.biome}, ${s.generator}`);
    return [
      'SeedThree species — pick one, then design by SEED first:',
      ...rows,
      '',
      "Quick start:  generate({ species: 'whiteOak', seed: 1..9999 })",
      'Every seed is a different individual of the species — iterating the seed is',
      'usually all a scene needs. Fine dials exist behind folders:',
      "  describe('<species>')            → that species' quick-start + folder index",
      "  describe('<species>', '<folder>') → open one folder's dials",
      '',
      ...TAKING_OUT,
    ].join('\n');
  }
  const schema = getSchema(speciesKey);
  const folders = {
    shape: schema.shape, advanced: schema.advanced, global: schema.global.filter((k) => k.group === 'global'),
    material: schema.global.filter((k) => k.group === 'material'), lod: schema.lod,
    textures: schema.textures, impostor: schema.impostor, forest: schema.forest,
  };
  if (folder) {
    const knobs = folders[folder];
    if (!knobs) return `Unknown folder "${folder}". Folders: ${Object.keys(folders).join(', ')}`;
    const hint = folder === 'advanced' && schema.generator === 'weber-penn'
      ? '\nPer-level dials are paths: controls.paramOverrides.<param>.<level>, e.g.\n  generate({ species, seed, controls: { paramOverrides: { downAngle: { 1: 50 } } } })'
      : folder === 'lod'
        ? "\nPass these as generate()'s `lod` argument, not inside `controls`."
        : folder === 'textures'
          ? '\nPass these to createTree() / buildAssets() (the textured tier), e.g.\n  createTree({ species, seed, loadTexture, coverageMips: false })'
          : folder === 'impostor'
            ? '\nThe far LOD needs a renderer (render-to-texture); after createTree():\n  await bakeImpostorLevel({ renderer, group: res.group, assets: res.assets, grid: 12, frameSize: 128, distance: 120 })'
            : folder === 'forest'
              ? '\nA forest of a species mix to the horizon (not of this species alone); needs a renderer:\n'
                + "  const f = await buildHorizonForest({ renderer, mix: 'conifer', seed: 1, loadTexture, bands: { sparseKeep: 0.3 } })\n"
                + '  scene.add(f.forest.group, f.far); every frame: f.forest.update(camera)\n'
                + 'Planning without a GPU: makeHorizonSampler(seed), horizonGrids(sampler), scatterForest({...}), canopyField(...)'
              : folder === 'shape' && schema.generator === 'weber-penn' && knobs.some((k) => k.key === 'height')
                ? '\nThe height is the trunk\'s; limbs may rise above it, on an oak or a fig by a third: stats.summary.heightMeters says how high the grown plant is.'
                : '';
    return [`${schema.name} — ${folder} (${knobs.length} dials):`, ...knobs.map(fmtKnob)].join('\n') + hint;
  }
  const counts = Object.entries(folders).map(([n, arr]) => `${n} (${arr.length})`).join(' · ');
  return [
    `${schema.name}${schema.latin ? ` (${schema.latin})` : ''} — ${schema.biome}, ${schema.generator}.`,
    '',
    `Quick start:  generate({ species: '${speciesKey}', seed: 1..9999 })`,
    'The SEED is the main dial — each one is a different individual. Read the',
    'returned stats (tris, height, width) and re-roll or resize before reaching',
    'for fine dials.',
    '',
    `Closed folders — open with describe('${speciesKey}', '<folder>'):`,
    `  ${counts}`,
    '',
    ...TAKING_OUT,
  ].join('\n');
}
const TAKING_OUT = [
  'Taking a plant out: const res = await createTree({ species, seed, loadTexture, assetsDir }), then one of',
  '  await exportWebPack({ renderer, group: res.group, assets: res.assets, name, scene })     → { files, zip }: a folder for any web page',
  '      (the .glb with every level, plant.js: loadPlant / plantForest, an example page, an AGENTS.md)',
  '  await exportEnginePack({ renderer, group: res.group, assets: res.assets, name, scene })  → { files, zip }: for other engines',
  '  await exportGLB(res.group)                                                               → its geometry alone; no renderer',
];

// Merge a partial control override over the species defaults (deep-merges the one
// nested field, paramOverrides, so setting one per-level dial doesn't wipe others).
function mergeControls(speciesKey, controls = {}, seed) {
  const base = controlsFromSpecies(speciesOrThrow(speciesKey));
  const merged = { ...base, ...controls };
  if (controls.paramOverrides || base.paramOverrides) {
    merged.paramOverrides = { ...(base.paramOverrides || {}) };
    for (const [k, per] of Object.entries(controls.paramOverrides || {})) {
      merged.paramOverrides[k] = { ...(base.paramOverrides?.[k] || {}), ...per };
    }
  }
  if (seed !== undefined) merged.seed = seed;
  return merged;
}

// ---- stats ----------------------------------------------------------------

const geoTris = (g) => {
  const n = g.index ? g.index.count : g.attributes.position.count;
  return n / 3;
};

/** Per-LOD + summary geometry stats for a built THREE.LOD (or any Object3D). A phone's plant names its full one apart (`fullTriangles` in the summary): it is only a model, never drawn. */
export function statsOf(group) {
  const perLod = [];
  const full = group.levels?.find((l) => l.object.userData?.lodName === FULL)?.object, levels = group.levels?.filter((l) => l.object !== full) ?? [{ object: group, distance: 0 }];
  for (const lv of levels) {
    let triangles = 0, verts = 0, meshes = 0, instances = 0;
    lv.object.traverse((o) => {
      if (!o.geometry) return;
      meshes++;
      const inst = o.isInstancedMesh ? o.count : 1;
      instances += o.isInstancedMesh ? o.count : 0;
      triangles += geoTris(o.geometry) * inst;
      verts += o.geometry.attributes.position.count;
    });
    perLod.push({
      name: lv.object.userData?.lodName ?? lv.object.name ?? `L${perLod.length}`,
      distance: lv.distance ?? 0, meshes, instances,
      triangles: Math.round(triangles), verts,
      hiddenInApp: !!lv.object.userData?.hiddenInApp,
    });
  }
  let box = null, size = null;
  try {
    const b = new Box3().setFromObject(levels[0].object);
    if (isFinite(b.min.x) && isFinite(b.max.x)) {
      const s = b.getSize(new Vector3());
      box = { min: b.min.toArray(), max: b.max.toArray() };
      size = { widthMeters: +Math.max(s.x, s.z).toFixed(3), heightMeters: +s.y.toFixed(3), depthMeters: +Math.min(s.x, s.z).toFixed(3) };
    }
  } catch { /* Box3 over instanced geometry can throw on some builds — bounds are best-effort */ }
  return {
    summary: { lodCount: perLod.length, ...(size || {}), lod0Triangles: perLod[0]?.triangles ?? 0, ...(full && { fullTriangles: trianglesOf(full) }) },
    perLod, boundingBox: box,
  };
}

/**
 * Raw skeleton for a design (stem/tip counts, levels) — CPU only, no meshing.
 * Uses the SAME rng seed convention as buildTree so counts match the built tree.
 */
export function skeleton({ species, seed = 1, controls = {} } = {}) {
  const sp = speciesOrThrow(species);
  const shaped = applySpeciesControls(sp, mergeControls(species, controls, seed));
  if (sp.foliageType === 'fronds') {
    const ind = individualizePalm(shaped, seed);
    const { stems } = generateDichotomous(ind.params, new Rng(`${sp.name}:${seed}`));
    return { generator: 'dichotomous-trunk+fronds', stems: stems.length, fronds: ind.frondCount, trunkHeight: +ind.height.toFixed(2), lean: +ind.lean.toFixed(1) };
  }
  if (sp.foliageType === 'rosette') {
    const skParams = { ...shaped.params, tipClearance: (shaped.foliage?.leafLen ?? 0.5) * 0.9 };
    const { stems, terminalStems } = generateDichotomous(skParams, new Rng(`${sp.name}:${seed}`));
    return { generator: 'dichotomous-lsystem', stems: stems.length, terminals: (terminalStems || []).length };
  }
  if (sp.foliageType === 'sprayClusters') { // shrubs, herbs, ferns, vines and mushrooms, each by its own
    const grow = shaped.params.bed ? generateBed : shaped.params.climb ? generateClimber : generateDichotomous, { stems, terminalStems } = grow(shaped.params, new Rng(`${sp.name}:${seed}`));
    return { generator: shaped.params.bed ? 'mushroom-bed' : shaped.params.climb ? 'climber' : 'dichotomous-lsystem', stems: stems.length, terminals: terminalStems.length };
  }
  const { stems: grown, tips } = generateSkeleton(shaped.params, new Rng(`${sp.name}:${seed}`)), young = youngOf(grown, shaped, seed)?.stems, stems = young ?? grown;
  const byLevel = {};
  for (const s of stems) byLevel[s.level] = (byLevel[s.level] || 0) + 1;
  return { generator: 'weber-penn', stems: stems.length, tips: young ? young.filter((s) => s.level === s.maxLevel).length : tips.length, stemsByLevel: byLevel };
}

// ---- generate (geometry, no GPU) ------------------------------------------

/**
 * Grow a plant from a design — real branch + leaf geometry at every LOD, with
 * self-constructed node materials (no textures). Runs with no server and no GPU.
 *
 * @param {object} o
 * @param {string} o.species  species key (see listSpecies)
 * @param {number} [o.seed=1]
 * @param {object} [o.controls]  partial override of the species' controls (see getSchema)
 * @param {object} [o.lod]       lodOpts (see LOD_OPTIONS); card/billboard bakes are skipped headless
 * @param {object} [o.assets]    prebuilt material bag (from buildAssets) — else placeholder materials
 * @param {boolean} [o.placeholders=true]  when no material bag is given, self-supply
 *                  placeholder materials so the FULL plant grows (canopy included)
 *                  and stats match the app. false → bare skeleton (branches only).
 * @returns {{ group: THREE.LOD, stats: object, preset: object, shaped: object }}
 */
export function generate({ species, seed = 1, controls = {}, lod = {}, assets = null, placeholders = true } = {}) {
  const sp = speciesOrThrow(species);
  const merged = mergeControls(species, controls, seed);
  const shaped = applySpeciesControls(sp, merged);
  const own = assets?.barkMat ? assets : (placeholders ? placeholderAssets(species) : (assets ?? {})), kind = shaped.guest?.kind;
  const bag = kind && own.guest?.kind !== kind ? { ...own, guest: guestOf(kind, grownBlooms(GUESTS[kind].bloomStalks)) } : own; // (mushrooms on its trunk; their shapes need no file)
  const { group } = buildTree(shaped, seed, bag, lod);
  group.userData.species = sp.name;
  return { group, stats: statsOf(group), preset: toPreset({ species, seed, controls: merged }), shaped };
}

// ---- wind -------------------------------------------------------------------

/**
 * All SeedThree materials sway via shared wind uniforms (strength defaults to
 * 0.5, speed to 1.0) — in a live render the trees MOVE by default. Set strength
 * to 0 for a perfectly still plant, or tune the gusts per shot.
 */
export function setWind({ strength, speed } = {}) {
  if (strength !== undefined) windStrength.value = strength;
  if (speed !== undefined) windSpeed.value = speed;
  return { strength: windStrength.value, speed: windSpeed.value };
}

/**
 * Tells the plants where the sun stands: a DirectionalLight (from its position to its target), or a direction toward the sun. The twig cards, the far picture and the forest take their
 * brightness and their shade by it; createFullTree() reads it off its `sunLight`. Call it again whenever the sun has moved.
 */
export function setSun(sun) {
  const to = sunDirectionUniform.value;
  if (sun.isLight) { sun.updateWorldMatrix(true, false); sun.target.updateWorldMatrix(true, false); to.setFromMatrixPosition(sun.matrixWorld).sub(new Vector3().setFromMatrixPosition(sun.target.matrixWorld)); } else to.set(sun.x, sun.y, sun.z);
  return to.normalize();
}

// Snow from a host's weather: the far things (impostors, the instanced grove and forest) whiten by it, and what a host
// needs to lay snow on the near trees (docs/snow.md).
export { setSnow };

/** A finer map of the sun's shadow round the place that is looked at (docs/foliage-materials.md): `sun.shadow.shadowNode = new CloseShadowNode(sun, focus)`. */
export { CloseShadowNode } from '../core/close-shadow.js';

// ---- material composition ---------------------------------------------------

// The material half of main.js loadSpeciesAssets: given a texture bag, build the
// species' real material set (bark/cactus+spine/thatch/rosette/leaf+cluster).
// Shared by buildAssets (real PBR maps) and placeholderAssets (1×1 stand-ins).
function composeMaterials(sp, assets, sunLight = null) {
  if (sp.cactus) {
    assets.barkDamage = sp.barkDamage ?? 0.35;
    assets.barkMat = makeCactusSkinMaterial(assets);
    assets.spineMat = makeAreoleMaterial(assets, sunLight);
  } else {
    assets.barkLayers = barkLayersFor(sp);
    assets.barkMat = makeBarkMaterial(assets);
    if (sp.barkTint != null) assets.barkMat.color.set(sp.barkTint); // (a shrub that wears another's bark in its own colour; in the app the Bark tint dial starts there)
  }
  if (!sp.cactus && sp.foliageType === 'rosette') {
    const yucca = makeRosetteMaterial(assets, sp.foliage);
    assets.rosetteMat = yucca.material;
    assets.frondGreenTint = yucca.greenTint; assets.frondDryTint = yucca.dryTint;
    assets.frondDryestTint = yucca.dryestTint; assets.frondDryness = yucca.dryness;
    if (sp.thatchBark && assets.thatchTexture) assets.thatchBarkMat = makeThatchBarkMaterial(assets); // (after the leaves: it shares their dials)
  } else if (!sp.cactus) {
    const directMode = (sp.foliage?.mode === 'willowCurtains' || sp.foliage?.mode === 'fronds')
      ? sp.foliage.mode : 'leaves';
    const leafFol = makeFoliageMaterial(assets, { ...sp.foliage, mode: directMode });
    assets.leafMat = leafFol.material; assets.leafCenter = leafFol.centerUniform;
    assets.leafTintNode = leafFol.tintNode; assets.leafTintAmount = leafFol.tintAmount;
    const clusterFol = makeFoliageMaterial(assets, { ...sp.foliage, mode: 'clusters' });
    assets.clusterMat = clusterFol.material; assets.clusterCenter = clusterFol.centerUniform;
    assets.clusterTintNode = clusterFol.tintNode; assets.clusterTintAmount = clusterFol.tintAmount;
  }
  // Atlas fruit rides the leaf material (main.js twin) — it grows headless too.
  if (sp.fruit?.atlas && assets.leafMat) {
    assets.fruitGeo = makeAtlasFruitGeometry(sp.fruit);
    assets.fruitGeoLow = makeAtlasFruitGeometryLow(sp.fruit);
    assets.fruitMat = assets.leafMat;
  }
  return assets;
}

// ---- placeholder materials (headless default) -------------------------------

// 1×1 stand-in textures, so the REAL material factories run with no files and no
// GPU. Without them a bare `assets` grows a LEAFLESS skeleton — tree.js only
// builds foliage/rosettes/spines when their material exists (assets.leafMat /
// rosetteMat / spineMat) — and a design loop iterating on those stats would be
// tuning the wrong tree (oak reads 33k tris bare vs the true 56k with canopy).
const px = (rgb, srgb = false) => {
  const t = new DataTexture(new Uint8Array([rgb[0], rgb[1], rgb[2], 255]), 1, 1, RGBAFormat);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};
const FLAT_NORMAL = [128, 128, 255], ROUGH = [210, 210, 210], TRANS = [130, 130, 130];

/**
 * A full material bag over placeholder textures — the plant renders with flat
 * plausible colors (green canopy, brown/green bark) and, more importantly, its
 * GEOMETRY, STATS, and BOUNDS are identical to the textured tree.
 */
export function placeholderAssets(speciesKey, { sunLight = null } = {}) {
  const sp = speciesOrThrow(speciesKey);
  const barkAlbedo = sp.cactus ? [96, 128, 72] : [110, 86, 62];
  const assets = {
    barkTexture: px(barkAlbedo, true), barkNormal: px(FLAT_NORMAL), barkRoughness: px(ROUGH),
    leafTexture: px([88, 138, 58], true), leafTranslucency: px(TRANS),
    leafNormal: px(FLAT_NORMAL), leafRoughness: px(ROUGH),
    leafDryTexture: px([176, 148, 96], true), leafDryestTexture: px([140, 130, 112], true),
  };
  if (sp.cactus) {
    assets.corkTexture = px([112, 94, 74], true);
    assets.corkNormal = px(FLAT_NORMAL); assets.corkRoughness = px(ROUGH);
  }
  if (sp.thatchBark) {
    assets.thatchTexture = px([158, 132, 88], true);
    assets.thatchNormal = px(FLAT_NORMAL);
  }
  if (sp.deadBark) { assets.deadTexture = px([168, 150, 124], true); assets.deadNormal = px(FLAT_NORMAL); assets.deadRoughness = px(ROUGH); }
  if (barkLayersFor(sp)?.moss > 0) assets.mossTexture = px([125, 134, 85], true);
  if (sp.bloomStalks) Object.assign(assets, grownBlooms(sp.bloomStalks)); // (their shapes need no file)
  return composeMaterials(sp, assets, sunLight);
}

// ---- textured materials (needs a THREE device, e.g. inside eidoverse) ------

// Filename derivation mirrors main.js loadSpeciesAssets exactly, so the material
// wiring is faithful to the app. `loadTexture(path, { srgb }) => Promise<Texture|null>`
// is injected by the caller (in eidoverse: read the file + globalThis.loadImageTexture).
async function loadMaps(loadTexture, dir, sub, file, extraLinear = []) {
  const base = file.replace(/(_albedo)?\.png$/, '');
  const path = (name) => `${dir}/${sub}/${name}`;
  const opt = (name, srgb) => loadTexture(path(name), { srgb }).catch(() => null);
  const out = {};
  out.albedo = await loadTexture(path(file), { srgb: true }).catch(() => null);
  out.normal = await opt(`${base}_normal.png`, false);
  out.roughness = await opt(`${base}_roughness.png`, false);
  for (const suf of extraLinear) out[suf] = await opt(`${base}_${suf}.png`, false);
  return { base, ...out };
}

/**
 * Build the app's real per-species material bag (bark/leaf/rosette/spine + thatch,
 * cactus cork) using an injected texture loader — the headless twin of
 * main.js loadSpeciesAssets. Pass the result as generate({ assets }) or createTree.
 *
 * @param {object} o
 * @param {string} o.species
 * @param {object} [o.controls]  its dials, where one of them chooses other pictures (the tree a mushroom's log was: `wood`; the mushrooms on a tree's trunk: `guest`)
 * @param {(path:string, opts:{srgb:boolean}) => Promise<Texture|null>} o.loadTexture
 * @param {(path:string) => Promise<GLTF>} [o.loadModel]  reads a .glb as three's GLTFLoader does; with it apple trees bear apples, pines
 *        cones, a palm its dates and a Joshua tree its clusters of flowers and fruit (without it they grow without)
 * @param {string} [o.assetsDir='assets']  root of the SeedThree assets/ tree
 * @param {object} [o.sunLight]            optional THREE light (cactus spine self-shadow)
 * @param {boolean} [o.coverageMips=true]  coverage-preserving foliage mips (see TEXTURE_OPTIONS);
 *        needs readable pixels: a DataTexture (eidoverse's loader) or a browser image
 */
export async function buildAssets({ species, controls = null, loadTexture, loadModel = null, assetsDir = 'assets', sunLight = null, coverageMips = true } = {}) {
  const own = speciesOrThrow(species), shaped = controls ? applySpeciesControls(own, mergeControls(species, controls, 1)) : own, sp = shaped.bark === own.bark ? own : { ...own, bark: shaped.bark, tileWorldSize: shaped.tileWorldSize };
  if (typeof loadTexture !== 'function') throw new Error('[seedthree] buildAssets needs a loadTexture(path,{srgb}) function');
  const bark = await loadMaps(loadTexture, assetsDir, 'bark', sp.bark);
  const leaf = await loadMaps(loadTexture, assetsDir, 'leaves', sp.leaf, ['translucency']);
  const leafBase = sp.leaf.replace(/(_albedo)?\.png$/, '');
  const leafDry = await loadTexture(`${assetsDir}/leaves/${leafBase}_dry_albedo.png`, { srgb: true }).catch(() => null);
  const leafDryest = await loadTexture(`${assetsDir}/leaves/${leafBase}_dryest_albedo.png`, { srgb: true }).catch(() => null);

  const assets = {
    barkTexture: bark.albedo, barkNormal: bark.normal, barkRoughness: bark.roughness,
    leafTexture: leaf.albedo, leafTranslucency: leaf.translucency, leafNormal: leaf.normal, leafRoughness: leaf.roughness,
    leafDryTexture: leafDry, leafDryestTexture: leafDryest,
  };

  if (sp.deadBark) { const dw = await loadMaps(loadTexture, assetsDir, 'bark', sp.deadBark); assets.deadTexture = dw.albedo; assets.deadNormal = dw.normal; assets.deadRoughness = dw.roughness; }
  if (barkLayersFor(sp)?.moss > 0) assets.mossTexture = await loadTexture(`${assetsDir}/bark/moss_albedo.png`, { srgb: true }).catch(() => null);
  if (sp.cactus) {
    const ck = sp.corkBark ? await loadMaps(loadTexture, assetsDir, 'bark', sp.corkBark, ['height']) : {};
    assets.corkTexture = ck.albedo ?? null; assets.corkNormal = ck.normal ?? null; assets.corkRoughness = ck.roughness ?? null; assets.corkHeight = ck.height ?? null;
  }
  if (sp.thatchBark) {
    const th = await loadMaps(loadTexture, assetsDir, 'bark', sp.thatchBark);
    assets.thatchTexture = th.albedo; assets.thatchNormal = th.normal;
    if (sp.headBark) {
      const hd = await loadMaps(loadTexture, assetsDir, 'bark', sp.headBark);
      assets.headTexture = hd.albedo; assets.headNormal = hd.normal; assets.headRoughness = hd.roughness;
    }
  }
  composeMaterials(sp, assets, sunLight);
  if (sp.bloomMesh && loadModel) {
    const model = await loadModel(`${assetsDir}/fruits/${sp.bloomMesh}`).catch(() => null);
    if (model) Object.assign(assets, prepareBlooms(model));
  }
  const fruit = sp.fruit?.mesh ?? sp.foliage?.bunchMesh; // apples, berries, cones, dates
  if (fruit && loadModel) { const model = await loadModel(`${assetsDir}/fruits/${fruit}`).catch(() => null); if (model) Object.assign(assets, fruitFromModel(sp, model)); }
  if (shaped.guest?.kind) {
    const { bloomStalks: spec } = GUESTS[shaped.guest.kind], map = (name, srgb) => loadTexture(`${assetsDir}/leaves/${spec.map}_${name}.png`, { srgb }).catch(() => null);
    assets.guest = guestOf(shaped.guest.kind, grownBlooms(spec, { albedo: await map('albedo', true), normal: await map('normal', false), orm: await map('orm', false) }));
  }
  if (sp.bloomStalks) { // flower stalks that grow here (flower-stalk.js) over one picture of their parts
    const map = (name, srgb) => loadTexture(`${assetsDir}/leaves/${sp.bloomStalks.map}_${name}.png`, { srgb }).catch(() => null);
    Object.assign(assets, grownBlooms(sp.bloomStalks, { albedo: await map('albedo', true), normal: await map('normal', false), orm: await map('orm', false) }));
  }
  // After the materials exist: the mips are solved for each map's real alphaTest.
  if (coverageMips) assets.coverageMips = applyFoliageAssetMips(assets, sp.foliage);
  return assets;
}

/**
 * One-call textured tree for a live scene (eidoverse): load the species' PBR maps
 * through your loader, build the real materials, grow the plant. Returns the group
 * ready to scene.add(). Pass `level` to get just one LOD's Object3D (the common
 * case for a hero plant — 'LOD0' is full detail). The foliage maps get
 * coverage-preserving mips unless `coverageMips: false` (see TEXTURE_OPTIONS).
 */
export async function createTree({ species, seed = 1, controls = {}, lod = {}, loadTexture, loadModel = null, assetsDir = 'assets', sunLight = null, level = null, coverageMips = true } = {}) {
  const assets = loadTexture
    ? await buildAssets({ species, controls, loadTexture, loadModel, assetsDir, sunLight, coverageMips })
    : placeholderAssets(species, { sunLight });
  const res = generate({ species, seed, controls, lod, assets });
  if (level) {
    const lv = res.group.levels.find((l) => (l.object.userData?.lodName ?? '') === level);
    res.object = lv ? lv.object : res.group.levels[0].object;
  } else {
    res.object = res.group;
  }
  res.assets = assets;
  return res;
}

/**
 * A plant as the app shows it, every level made: leaves and wood, the twig cards pictured from its own twigs, and the octahedral far picture, each matched in
 * cover and brightness to the level it takes over from, at the app's own distances. What exportGLB() and exportEnginePack() want to be given.
 * It needs a live renderer and, for the brightness, the scene the plant will stand in (its lights are read). Stop your render loop while it runs.
 * @param {object} o  as for createTree(), and:
 * @param {object} o.renderer  a WebGPURenderer, initialised
 * @param {THREE.Scene} [o.scene]
 * @param {boolean} [o.phone=false]  for phones: LOD0 with 20,000 triangles at the most (a large crown 30,000), LOD1 with half as many and LOD2 with a fifth or so, the same plant at the same distances
 * @param {boolean} [o.farPicture=true]  @param {number} [o.cardSize=512]  pixels a side of a twig's picture
 * @param {object} [o.assets]  from an earlier call: another seed of the same species needs no loading
 * @returns {Promise<{ group: THREE.LOD, object: THREE.LOD, stats: object, assets: object, distances: object, farStats: object|null }>}
 */
export async function createFullTree({ renderer, scene = null, species, seed = 1, controls = {}, loadTexture, loadModel = null, assetsDir = 'assets', sunLight = null, phone = false, farPicture = true, cardSize = 512, assets = null } = {}) {
  if (!renderer) throw new Error('[seedthree] createFullTree needs a renderer (it pictures twigs and the far level); createTree() goes without');
  if (sunLight) setSun(sunLight);
  const sp = speciesOrThrow(species), bag = assets ?? await buildAssets({ species, controls, loadTexture, loadModel, assetsDir, sunLight }), { group: first, shaped } = generate({ species, seed, controls, assets: bag });
  const distances = lodDistances(sp, openingDistance(new Box3().setFromObject(first.levels[0].object).getSize(new Vector3())));
  const branchCards = sp.foliageType === 'rosette' || !shaped.foliage ? null : sp.foliageType === 'fronds' ? await bakeFrondCards(renderer, shaped, bag, { size: Math.max(512, cardSize) }) : await bakeCardSets(renderer, shaped, bag, { size: cardSize, phone });
  const res = generate({ species, seed, controls, assets: bag, lod: { ...distances, mobileTarget: phone, ...(branchCards ? { branchCards } : {}) } }), { group } = res;
  const farStats = farPicture ? (await bakeImpostorLevel({ renderer, group, assets: bag, distance: distances.billboardDist, scene })).stats : null;
  return { ...res, object: group, assets: bag, distances, farStats };
}

/**
 * Bake the far LOD and add it to a tree as its last level: the multi-view
 * impostor the app draws past its billboard distance, baked from this tree's
 * own LOD0 (core/impostor.js; options in describe(species, 'impostor')). Needs a
 * live three.js renderer (render-to-texture); pause your render loop while it
 * runs. A second call replaces the first impostor.
 * @param {object} o
 * @param {object} o.renderer  a WebGPURenderer (WebGPU or its WebGL2 backend), initialised
 * @param {THREE.LOD} o.group  from generate() / createTree()
 * @param {object} [o.assets]  the material bag (createTree's res.assets) — its foliage roughness map
 * @param {number} [o.grid=12] views per side; [o.frameSize=128] texels per view; [o.distance=120] switch (m)
 * @param {THREE.Scene} [o.scene]  the scene the tree is lit in: its lights set the impostor's tone against the
 *   rung it replaces (calibrateImpostorTone; without it the tone stays 1)
 * @returns {Promise<{ level: THREE.Group, stats: object }>}
 */
export async function bakeImpostorLevel({ renderer, group, assets = null, grid, frameSize, distance = 120, onProgress, scene = null } = {}) {
  if (!renderer) throw new Error('[seedthree] bakeImpostorLevel needs a renderer (render-to-texture)');
  if (!group?.isLOD) throw new Error('[seedthree] bakeImpostorLevel needs the THREE.LOD from generate()/createTree()');
  const old = group.levels.findIndex((l) => l.object.userData?.isImpostor);
  if (old >= 0) {
    const o = group.levels[old].object;
    group.levels.splice(old, 1);
    group.remove(o);
    impostorOf(o)?.dispose();
  }
  const geomLevels = group.levels.filter((l) => !l.object.userData?.isBillboard && l.object.userData?.lodName !== FULL);
  const source = fullPlant(group);
  const sp = Object.values(SPECIES).find((s) => s.name === group.userData.species);
  const level = await bakeImpostor(renderer, source, {
    name: group.userData.species ?? 'tree', lodName: `LOD${geomLevels.length}`,
    grid: grid ?? IMPOSTOR_DEFAULTS.grid, frameSize: frameSize ?? IMPOSTOR_DEFAULTS.frameSize, supersample: bakeSamples(sp),
    transmit: lightThroughColour(sp, assets), light: sp?.impostorLight, limbs: sp?.impostorLimbs, selfShadowFloor: sp?.foliage?.selfShadowFloor, roughness: meanFoliageRoughness(assets),
    windWeight: group.userData.foliageWind, onProgress,
  });
  // the impostor's density matched to the rung it replaces (the last one before its
  // distance), at the switch (fov 50)
  const shown = geomLevels.filter((l) => !l.object.userData?.hiddenInApp).sort((a, b) => a.distance - b.distance);
  const before = shown.filter((l) => l.distance < distance);
  const rung = (before.length ? before : shown)[(before.length ? before : shown).length - 1].object;
  // the card rung's coverage against LOD0's at its own switch first, so the impostor's density is matched to the rung
  // as it draws
  const lod2 = geomLevels.find((l) => l.object.userData?.lodName === 'LOD2')?.distance, lod2At = lod2 >= OUT_OF_SIGHT ? distance / 2 : lod2; // (never drawn by the app: its cards still show in a forest)
  const cardCover = lod2At > 0 ? await calibrateCardCoverage(renderer, { tree: group, distance: lod2At }) : null, lod1At = geomLevels.find((l) => l.object.userData?.lodName === 'LOD1')?.distance;
  if (lod1At > 0 && source.userData.lodName === FULL) await calibrateCardCoverage(renderer, { tree: group, distance: lod1At, level: 'LOD1' }); // (a phone's nearer levels wear pictures of their own)
  const calibration = await calibrateImpostorCoverage(renderer, level, { rung, tree: group, distance, minGain: sp?.impostorMinGain });
  // and the lit tones under the scene's light: the card rung's against LOD0's leaves at its own switch, then the
  // impostor's against the rung as it now draws
  const cardTone = scene && lod2At > 0 ? await calibrateCardTone(renderer, { tree: group, distance: lod2At, scene }) : null;
  const tone = scene ? await calibrateImpostorTone(renderer, level, { rung, tree: group, distance, scene }) : null;
  group.addLevel(level, distance, 0.05); freeFullPlant(group);
  const h = impostorOf(level);
  return { level, stats: { ...(h.bakeStats ?? {}), gpuBytes: h.gpuBytes, atlas: atlasBytes(h.grid, h.frameSize), calibration, tone, cardTone, cardCover } };
}

/**
 * The engine pack: this tree as files for other engines, its far impostor included, with what each engine
 * needs to draw it (core/engine-pack.js; what is in it: docs/engine-export.md). Bakes an impostor of its own, 16 x 16
 * views in a power-of-two atlas; a tree without a far LOD gets its own first (bakeImpostorLevel, under `scene`'s light).
 * Needs a live renderer and pauses nothing: stop your render loop while it runs.
 * @param {object} o
 * @param {object} o.renderer  a WebGPURenderer, initialised
 * @param {THREE.LOD} o.group  from createTree()
 * @param {object} [o.assets]  the material bag (createTree's res.assets), for a tree that has no far LOD yet
 * @param {string} [o.name]    of the files (the species' name)
 * @param {number} [o.frameSize=128]  texels a view: 128 (2048 atlas) or 256 (4096)
 * @param {THREE.Scene} [o.scene]  whose light sets the impostor's tone (by default the one the tree stands in)
 * @returns {Promise<{ name: string, files: Record<string, Uint8Array>, zip: Uint8Array }>}  `files` by path in the pack
 */
export async function exportEnginePack({ renderer, group, assets = null, name = null, frameSize, scene, onProgress } = {}) {
  if (!renderer) throw new Error('[seedthree] exportEnginePack needs a renderer (it bakes the impostor)');
  if (!group?.isLOD) throw new Error('[seedthree] exportEnginePack needs the THREE.LOD from createTree()');
  if (!group.levels.some((l) => impostorOf(l.object))) await bakeImpostorLevel({ renderer, group, assets, scene });
  const pack = await import('../core/engine-pack.js'); // (it brings three's glTF exporter: only for who asks for it)
  return pack.exportEnginePack({ renderer, group, name: name ?? (group.userData.species ?? 'tree').replace(/\s+/g, '_'), frameSize, scene, onProgress });
}

/**
 * The web pack: this tree as a folder for a web page, with all it takes to show it there: its .glb with every level and
 * lighter ones for phones, plant.js (loadPlant, plantForest, the wind, the far impostor), an example with three.js beside it, the same in one
 * file for a double click, a README.md for people and an AGENTS.md for coding agents (core/web-pack.js; docs/engine-export.md).
 * Works like exportEnginePack, with the same arguments. The twigs' pictures that levels far off are drawn by, which generate() leaves out,
 * it bakes itself.
 * @param {object} o  as exportEnginePack; and
 * @param {(image: { data, width, height }, how: { quality: number }) => Promise<Uint8Array>} [o.encode]  makes a picture's file (WebP) out of RGBA pixels,
 *        rows from the top, if you have an encoder of your own. A browser writes WebP by itself, Node and Deno with this repository's sharp; without
 *        that the pictures are PNG, and the .glb some four times as heavy
 * @param {string} [o.three]  the folder of the npm package three, if it is not in this repository's node_modules
 * @returns {Promise<{ name: string, files: Record<string, Uint8Array>, zip: Uint8Array }>}  `files` by path in the pack
 */
export async function exportWebPack({ renderer, group, assets = null, name = null, frameSize, scene, onProgress, encode, three } = {}) {
  if (!renderer) throw new Error('[seedthree] exportWebPack needs a renderer (it bakes the impostor)');
  if (!group?.isLOD) throw new Error('[seedthree] exportWebPack needs the THREE.LOD from createTree()');
  if (!group.levels.some((l) => impostorOf(l.object))) await bakeImpostorLevel({ renderer, group, assets, scene });
  const pack = await import('../core/web-pack.js'); // (it brings the texts of the pack: only for who asks for it)
  return pack.exportWebPack({ renderer, group, name: name ?? (group.userData.species ?? 'tree').replace(/\s+/g, '_'), frameSize, scene, onProgress, encode, three });
}

// ---- presets (app-compatible seedthree-preset/1) --------------------------

/** Serialize a design to the exact JSON the app's Save preset writes. */
export function toPreset({ species, seed = 1, controls = {} }) {
  const merged = mergeControls(species, controls, seed);
  return { format: 'seedthree-preset/1', species, controls: merged };
}

/** Parse an app preset back into { species, seed, controls } (defaults-merged). */
export function fromPreset(preset) {
  if (!preset || !SPECIES[preset.species]) throw new Error(`[seedthree] preset has unknown species "${preset?.species}"`);
  const controls = controlsFromSpecies(SPECIES[preset.species]); for (const [key, v] of Object.entries(preset.controls || {})) if (key in controls) controls[key] = v; // (a dial the species no longer has is left out)
  return { species: preset.species, seed: controls.seed ?? 1, controls };
}

// ---- GLB export (geometry; for the pure-Node design/handoff path) ---------

// GLTFExporter's binary path needs FileReader, which Node lacks (Deno has it
// natively, so this shim only installs under Node). GLTFExporter listens via
// addEventListener('loadend'), so a bare onload-only shim HANGS — cover both the
// on<event> props and addEventListener for load/loadend/error. Never touches a browser.
function ensureFileReader() {
  if (typeof globalThis.FileReader !== 'undefined') return;
  globalThis.FileReader = class {
    constructor() { this._l = {}; this.result = null; this.error = null; }
    addEventListener(type, fn) { (this._l[type] ||= []).push(fn); }
    removeEventListener(type, fn) { this._l[type] = (this._l[type] || []).filter((f) => f !== fn); }
    _emit(type) { const ev = { target: this, type }; this['on' + type]?.(ev); for (const fn of this._l[type] || []) fn(ev); }
    _read(promise, transform) {
      promise.then((v) => { this.result = transform(v); this._emit('load'); this._emit('loadend'); })
        .catch((e) => { this.error = e; this._emit('error'); this._emit('loadend'); });
    }
    readAsArrayBuffer(blob) { this._read(blob.arrayBuffer(), (b) => b); }
    readAsDataURL(blob) { this._read(blob.arrayBuffer(), (b) => `data:${blob.type};base64,` + Buffer.from(b).toString('base64')); }
  };
}

// Resolve GLTFExporter across runtimes without version-coupling: browser/Vite
// alias `three/addons/…`, Node `three/examples/jsm/…`. Deno's npm import map
// doesn't expose either bare form, so under Deno pass the class as `opts.exporter`
// (`import { GLTFExporter } from 'npm:three@0.184.0/addons/exporters/GLTFExporter.js'`).
async function resolveGLTFExporter(injected) {
  if (injected) return injected;
  for (const spec of ['three/addons/exporters/GLTFExporter.js', 'three/examples/jsm/exporters/GLTFExporter.js']) {
    try { return (await import(spec)).GLTFExporter; } catch { /* try next */ }
  }
  throw new Error('[seedthree] could not resolve GLTFExporter for this runtime — pass exportGLB(obj, { exporter: GLTFExporter })');
}

/**
 * A plant (generate().group, or a single level of it) as a .glb, an ArrayBuffer that the caller writes: its geometry alone, for plain Node, without a renderer and without pictures. The levels the app shows stand in it
 * as groups of their own, named as in the app's file (White_Oak_LOD0, ...); each material is one plain colour, the placeholder's own, or a leaf's green and the brown of wood where it has a picture. The far picture is left
 * out. (With a renderer `scripts/plant.mjs export <species> --as glb` writes the app's own file, pictures and all: core/export-glb.js.)
 * Under Deno, pass the exporter class: exportGLB(obj, { exporter: GLTFExporter }).
 */
export async function exportGLB(object, { binary = true, exporter = null } = {}) {
  ensureFileReader();
  const GLTFExporter = await resolveGLTFExporter(exporter), scene = new Scene(), plain = new Map();
  const plainOf = (o) => {
    if (!plain.has(o.material)) {
      const { map, color, side } = o.material, { data, width, height } = map?.image ?? {}, leafy = o.isInstancedMesh || /lea[fv]|card|curtain|bloom|spine/i.test(o.name), c = new Color(0xffffff);
      if (data && width * height === 1) c.setRGB(data[0] / 255, data[1] / 255, data[2] / 255, SRGBColorSpace); else if (map || !color) c.set(leafy ? 0x6a7f4f : 0x6b4f3a);
      plain.set(o.material, new MeshStandardMaterial({ color: color ? c.multiply(color) : c, roughness: 1, side }));
    }
    return plain.get(o.material);
  };
  const bare = (g) => { const own = new BufferGeometry(); for (const name of ['position', 'normal', 'uv']) if (g.attributes[name]) own.setAttribute(name, g.attributes[name]); own.setIndex(g.index); return own; }; // (what the wind and the shaders need stands beside it, once for each leaf: no file may hold that)
  object.updateMatrixWorld(true);
  for (const { object: level, name } of object.levels ? exportedLevels(object) : [{ object, name: object.name }]) {
    const to = new Group(); to.name = name;
    level.traverse((o) => {
      if (!o.isMesh || impostorOf(o) || (o.isInstancedMesh && !o.count)) return;
      const copy = o.isInstancedMesh ? new InstancedMesh(bare(o.geometry), plainOf(o), o.count) : new Mesh(bare(o.geometry), plainOf(o)); if (o.isInstancedMesh) copy.instanceMatrix = o.instanceMatrix.count === o.count ? o.instanceMatrix : new InstancedBufferAttribute(o.instanceMatrix.array.slice(0, 16 * o.count), 16);
      copy.name = o.name.startsWith(level.name) ? name + o.name.slice(level.name.length) : `${name}_${o.name || 'branches'}`; copy.applyMatrix4(o.matrixWorld); to.add(copy);
    });
    if (to.children.length) scene.add(to);
  }
  return new Promise((res, rej) => new GLTFExporter().parse(scene, res, rej, { binary }));
}
