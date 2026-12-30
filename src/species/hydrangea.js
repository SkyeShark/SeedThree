// Bigleaf hydrangea (Hydrangea macrophylla), the mophead of gardens from Japan to Ireland: a round bush of stout, hardly branched canes from one
// foot, large toothed leaves in pairs, each pair across the one below, and on the ends of the canes balls of flowers as large as two fists.
//
// What looks like petals are four broad sepals to a floret; they stay on the head, green at first, then blue, violet, pink or white after
// the soil and the sort, and papery brown through the winter (the season dial). Every head grows from the plant's seed (core/flower-heads.js).
// The leaf is cut from a photograph (recipes/hydrangea_single.json), the sepals wear colours measured on such photographs (hydrangea_flowers.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.236, 0, 0.843, 1];

export const hydrangea = {
  name: 'Bigleaf Hydrangea',
  latin: 'Hydrangea macrophylla',
  category: 'shrub',
  bark: 'spicebush_albedo.png', barkTint: 0xe6d3ae,
  leaf: 'hydrangea_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.3,
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  lodDistanceMultipliers: { lod1: 1.4, lod2: 3, billboard: 5.5 }, // large leaves and heads: the real ones show longer
  controls: [
    ...shrubControls({ stems: [4, 30], stemSplay: [8, 45], armLength: [0.14, 0.45], sprayCount: [2, 24], spraySize: [0.08, 0.24] }),
    ...flowerControls({ colours: { Blue: 0, Violet: 1, Pink: 2, White: 3 } }),
  ],
  advancedControls: shrubAdvancedControls(),
  // Heads: `parts` are the columns of their picture.
  bloomStalks: {
    map: 'hydrangea_flowers', columns: 8, parts: { petal: [0, 4], bud: [4, 1], faded: [5, 1], stalk: [6, 1], centre: [7, 1] }, kinds: 14, upright: 0.3, close: 0.82,
    head: {
      form: 'dome', count: 104, radius: 0.072, flat: 0.82, span: 132, stalk: 0.07, thick: 0.0036, core: 0.8, coreOf: 'stalk', tight: 0.45, jitter: 0.11, up: 0.12, pedicels: false, order: 'any',
      flower: { layers: [{ n: 4, long: 0.019, wide: 0.022, open: [74, 96], cup: 0.16 }], centre: { long: 0.003, wide: 0.0042 } },
      bud: { long: 0.011, wide: 0.0135, young: 0.8 }, fade: true, spread: 0.12,
    },
  },
  foliage: {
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
    tileWorldSize: 0.3,
    windWeightScale: 0.25,
  },
};
