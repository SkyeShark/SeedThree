// Bigleaf hydrangea (Hydrangea macrophylla), the mophead of gardens from Japan to Ireland: a round bush of stout, hardly branched canes from one
// foot, large toothed leaves in pairs, each pair across the one below, and on the ends of the canes balls of flowers as large as two fists.
//
// What looks like petals are four broad sepals to a floret; they stay on the head, green at first, then blue, violet, pink or white after
// the soil and the sort, and papery brown through the winter (the season dial). Every head grows from the plant's seed (core/flower-heads.js).
// The leaf is cut from a photograph (recipes/hydrangea_single.json), the sepals wear colours measured on such photographs (hydrangea_flowers.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.236, 0, 0.843, 1];

// Three sepals as their photographs show them (scripts/texture/petals.py --nets): the outline the flowers' petals are cut to, close by.
const SEPALS = { vary: 0.9, curl: 10, twist: 7, wave: [1, 0.04], tired: 0.12, deep: 0.62, soft: 0.1, nets: [
  [[0, 0, 0, 0, 0, 0], [0.34, 0.272, -0.336, 0.224, 0.33, 0.244], [0.7, 0.699, -0.446, 0.624, 0.435, 0.615], [1, 1, -0.208, 0.903, 0.192, 0.868]],
  [[0, 0, 0, 0, 0, 0], [0.34, 0.298, -0.277, 0.245, 0.28, 0.301], [0.7, 0.699, -0.382, 0.627, 0.389, 0.67], [1, 0.993, -0.167, 0.903, 0.177, 0.938]],
  [[0, 0, 0, 0, 0, 0], [0.34, 0.259, -0.367, 0.195, 0.363, 0.248], [0.7, 0.701, -0.502, 0.609, 0.493, 0.637], [1, 0.993, -0.229, 0.884, 0.217, 0.878]]] };

export const hydrangea = {
  name: 'Bigleaf Hydrangea',
  latin: 'Hydrangea macrophylla',
  category: 'shrub',
  bark: 'peeling_stem_albedo.png', barkTint: 0xffe9c8, // tan, peeling in thin strips
  leaf: 'hydrangea_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.25,
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  lodDistanceMultipliers: { lod1: 1.4, lod2: 3, billboard: 5.5 }, // large leaves and heads: the real ones show longer
  controls: [
    ...shrubControls({ stems: [4, 30], stemSplay: [8, 45], armLength: [0.14, 0.45], sprayCount: [2, 24], spraySize: [0.08, 0.24] }),
    { key: 'headForm', name: 'Heads', dropdown: { Mophead: 0, Lacecap: 1 }, get: (s) => (s.foliage?.headForm ? 1 : 0), set: (s, v) => { if (s.foliage) s.foliage.headForm = Number(v) ? 'lacecap' : null; } },
    ...flowerControls({ colours: { Blue: 0, Violet: 1, Pink: 2, White: 3 } }),
  ],
  advancedControls: shrubAdvancedControls(),
  // Heads: `parts` are the columns of their picture.
  bloomStalks: {
    map: 'hydrangea_flowers', columns: 29, parts: { petal: [0, 4, 3], faded: [12, 3], bud: [15, 1], stalk: [16, 1], centre: [17, 1], core: [18, 1, 1, 3], mass: [21, 4], dry: [25, 1], husk: [26, 1, 1, 3] }, kinds: 14, upright: 0.3, close: 0.82,
    head: {
      form: 'dome', count: 104, radius: 0.072, flat: 0.82, span: 132, stalk: 0.07, thick: 0.0036, core: 0.86, coreOf: 'mass', tight: 0.45, jitter: 0.15, tilt: 0.3, sizes: 1.8, dim: 0.5, up: 0.12, pedicels: false, order: 'any',
      flower: { layers: [{ ...SEPALS, n: 4, long: 0.0198, wide: 0.0195, open: [64, 90], cup: 0.24 }], centre: { long: 0.003, wide: 0.0042 } },
      bud: { long: 0.011, wide: 0.0135, young: 0.8 }, fade: true, spread: 0.12,
    },
    // The lacecap: a flat head of small fertile flowers, and only round its rim a ring of the broad ones.
    forms: { lacecap: {
      count: 130, radius: 0.062, flat: 0.32, span: 78, core: 0.95, coreOf: 'core', detail: 1, spread: 0.5,
      flower: { layers: [{ n: 4, long: 0.0042, wide: 0.0044, open: [50, 84], cup: 0.2 }] }, bud: { long: 0.0048, wide: 0.0052, young: 0.7 },
      rim: { count: 9, reach: 1.3, flower: { layers: [{ ...SEPALS, n: 4, long: 0.019, wide: 0.019, open: [74, 90], cup: 0.16, across: [1, 2, 3, 2] }], centre: { long: 0.003, wide: 0.0042 } } },
    } },
  },
  foliage: {
    transmit: [0.166, 0.268, 0.016], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    // Every card is one leaf at life size, stalk and all, bent along and across.
    pictures: [{ uv: LEAF, widthRatio: 0.607, size: 1, share: 1 }], leafUV: LEAF, widthRatio: 0.607,
    clustersPerBranch: 15, clusterSize: 0.18, clusterSizeVar: 0.3, clusterQuads: 1,
    blade: { fold: 12, curl: 34, rows: 3 },
    alphaTest: 0.42, tint: 0xffffff,
    whorlSize: 2, rotate: 90, rotateV: 12,      // in pairs, each across the one below
    level: 0.7,                                  // their faces turned up to the light
    downAngle: 62, downAngleV: 14, droop: 14, droopV: 12, startFrac: 0.06,
    parentSprays: 1, fromTheFoot: true, lengthScaled: 1,
    bloomShare: 0.75, bloomStage: 0.48, colour: 0, colourMix: 0.2,
  },
  params: {
    trunks: 17,
    crownFill: true,         // canes all over the foot, the tall ones in the middle
    plantVary: { size: 0.2, stems: 0.35, girth: 0.12, splay: 0.2 },
    stemVary: 0.22,
    trunkSplayDeg: 34,
    rootCrownRadius: 0.17,
    firstForkHeight: 0.3,
    armLength: 0.27,
    armFalloff: 0.9,
    forkGenerations: 4,
    branchiness: 0.5,
    forkSpread: 27,
    forkTriChance: 0.1,
    curlUp: 0.16,
    armBend: 6,
    gnarliness: 7,
    continuationKink: 7,
    forkRadiusKeep: 0.82,
    trunkRadius: 0.0075,
    trunkFlare: 0.2,
    minRadius: 0.0032,
    branchRepel: 0.5,
    trunkSegRes: 3,
    segCurveRes: 3,
    radialSegs: 6,
    tileWorldSize: 0.25,
    windWeightScale: 0.25,
  },
};
