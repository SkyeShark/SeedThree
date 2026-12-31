// Wineberry (Rubus phoenicolasius): a raspberry from eastern Asia at home along every path of the eastern woods: long arching canes furred all over with
// red hairs, leaves of three round leaflets, and at midsummer clusters of shining red berries, each on an open star of hairy sepals.
//
// The clusters grow from the plant's seed (core/flower-heads.js), from furred red buds to the last ripe berry (the season dial). The leaf is cut whole
// from a photograph (recipes/wineberry_leaf.json), hairs, petals and berries wear colours measured on photographs (wineberry_flowers.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.1006, 0, 0.877, 0.9922];

export const wineberry = {
  name: 'Wineberry',
  latin: 'Rubus phoenicolasius',
  category: 'shrub',
  bark: 'raspberry_cane_albedo.png', barkTint: 0xe08a74,   // the red fur of its canes
  leaf: 'wineberry_leaf_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.2,
  plantSink: 0.02,
  foliageType: 'sprayClusters',
  lodDistanceMultipliers: { lod1: 1.4, lod2: 3, billboard: 5.5 },
  controls: [
    ...shrubControls({ forkGenerations: [2, 9], stems: [2, 30], stemSplay: [6, 50], armLength: [0.12, 0.5], sprayCount: [2, 24], spraySize: [0.08, 0.24] }),
    ...flowerControls({ fruit: 'Berries set', season: 'Season: bud, flower, berry', twigs: 'Shoots that bear' }),
  ],
  advancedControls: shrubAdvancedControls(),
  bloomStalks: {
    map: 'wineberry_flowers', columns: 6, parts: { petal: [0, 1], bud: [1, 1], fruit: [2, 1], faded: [3, 1], stalk: [4, 1], centre: [5, 1] }, kinds: 14, upright: 0.3, close: 0.75, perTwig: 1.2,
    head: {
      form: 'dome', count: 8, radius: 0.026, flat: 0.95, span: 100, stalk: 0.035, thick: 0.0018, tight: 0.75, jitter: 0.2, up: 0.2, order: 'any',
      flower: { layers: [{ n: 5, long: 0.0055, wide: 0.0045, open: [18, 26], cup: 0.2 }, { n: 5, part: 'bud', long: 0.0145, wide: 0.0055, open: [62, 86], outline: [[0, 0.8], [0.4, 1], [1, 0]] }], centre: { long: 0.004, wide: 0.005 } },
      bud: { long: 0.0165, wide: 0.0075, young: 0.6, sides: 5, rows: [[0, 0.5], [0.3, 1], [1, 0]] },
      fruit: { long: 0.0125, wide: 0.0135, sides: 7, rows: [[0, 0.6], [0.3, 1], [0.74, 0.8], [1, 0.1]], star: { n: 5, long: 0.0165, wide: 0.0068, open: [84, 106] } }, spread: 0.7, fruitSet: 0.9,
    },
  },
  foliage: {
    transmit: [0.089, 0.149, 0.008], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    pictures: [{ uv: LEAF, widthRatio: 0.7825, size: 1, share: 1 }], leafUV: LEAF, widthRatio: 0.7825,
    clustersPerBranch: 11, clusterSize: 0.185, clusterSizeVar: 0.28, clusterQuads: 1,
    blade: { fold: 10, curl: 28, rows: 1 },
    alphaTest: 0.42, tint: 0xffffff,
    level: 0.7, rotate: 137,
    downAngle: 62, downAngleV: 16, droop: 12, droopV: 12, startFrac: 0.08,
    parentSprays: 1, fromTheFoot: true, lengthScaled: 1,
    bloomShare: 0.7, bloomStage: 0.8, fruitSet: 0.9,
  },
  params: {
    trunks: 15,
    crownFill: true,
    plantVary: { size: 0.22, stems: 0.4, girth: 0.12, splay: 0.2 },
    stemVary: 0.25,
    trunkSplayDeg: 26,
    rootCrownRadius: 0.36,
    firstForkHeight: 0.34,
    armLength: 0.32,
    armFalloff: 0.95,
    forkGenerations: 6,
    branchiness: 0.55,
    forkSpread: 36,
    forkTriChance: 0.04,
    curlUp: 0,
    armBend: 3,
    arch: 11,                // the canes bow right over and root at their tips
    gnarliness: 7,
    continuationKink: 8,
    forkRadiusKeep: 0.76,
    trunkRadius: 0.0068,
    trunkFlare: 0.2,
    minRadius: 0.002,
    branchRepel: 0.3,
    trunkSegRes: 3,
    segCurveRes: 3,
    radialSegs: 6,
    tileWorldSize: 0.2,
    windWeightScale: 0.3,
  },
};
