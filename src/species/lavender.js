// True lavender (Lavandula angustifolia): a knee-high grey cushion of narrow felted leaves, and above it in July, each on a long bare stalk of its own,
// hundreds of violet spikes.
//
// Every spike grows from the plant's seed (core/flower-heads.js): whorls of felted cups one over the other, the lowest often set apart, small two-lipped
// flowers out of them for some weeks, and the grey cups left standing (the season dial). The leaves are drawn from measurements
// (recipes/lavender_leaves.json), the flowers wear colours measured on photographs (lavender_flowers.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const SIZE = 0.13, SHOOTS = [
  { uv: [0.10742, 0.50977, 0.39258, 0.99023], widthRatio: 0.5932, size: 1, share: 1 }, { uv: [0.62207, 0.50977, 0.87793, 0.99023], widthRatio: 0.5321, size: 1.14, share: 1 },
  { uv: [0.04297, 0.00977, 0.45605, 0.49023], widthRatio: 0.8605, size: 0.78, share: 1 }, { uv: [0.61816, 0.00977, 0.88086, 0.49023], widthRatio: 0.547, size: 1.23, share: 1 },
];

export const lavender = {
  name: 'True Lavender',
  latin: 'Lavandula angustifolia',
  category: 'shrub',
  bark: 'sagebrush_branch_albedo.png',
  leaf: 'lavender_shoots_albedo.png',
  biome: 'desert',            // dry, stony, full sun
  tileWorldSize: 0.3,
  plantSink: 0.015,
  foliageType: 'sprayClusters',
  impostorSupersample: 2,
  lodDistanceMultipliers: { lod1: 1.2, lod2: 2.4, billboard: 4.5 },
  controls: [
    ...shrubControls({ stems: [6, 50], stemSplay: [10, 60], armLength: [0.04, 0.16], sprayCount: [2, 16], spraySize: [0.06, 0.24] }),
    ...flowerControls({ colours: { Violet: 0, 'Deep violet': 1, White: 2, Pink: 3 }, twigs: 'Shoots in flower', season: 'Season: bud, flower, dry' }),
  ],
  advancedControls: shrubAdvancedControls({ firstForkHeight: [0.02, 0.3] }),
  bloomStalks: {
    map: 'lavender_flowers', columns: 9, parts: { petal: [0, 4], bud: [4, 2], faded: [6, 1], stalk: [7, 1], centre: [8, 1] }, kinds: 20, upright: 0.36, perTwig: 1.4, fan: 0.22, close: 0.35,
    head: {
      form: 'spike', count: 38, stalk: 0.2, thick: 0.0011, radius: 0.0062, height: 0.055, whorls: 7, lone: 0.34, widest: 0.45, foot: 0.85, tip: 0.6, core: 1, tight: 0.85, coreOf: 'bud', jitter: 0.16, up: 0.25, pedicels: false, order: 'any', detail: 1,
      flower: { layers: [{ n: 4, long: 0.0062, wide: 0.0066, open: [58, 82], cup: 0.2 }] },
      bud: { long: 0.0068, wide: 0.0032 }, fade: false, spread: 0.55,
    },
  },
  foliage: {
    many: true, // a picture holds hundreds of its small leaves
    transmit: [0.168, 0.186, 0.13], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    pictures: SHOOTS, leafUV: SHOOTS[0].uv, widthRatio: SHOOTS[0].widthRatio,
    clustersPerBranch: 5, clusterSize: SIZE, clusterSizeVar: 0.22, clusterQuads: 2,
    alphaTest: 0.4, tint: 0xffffff,
    downAngle: 20, downAngleV: 14, droop: 0, droopV: 10, startFrac: 0.05,
    parentSprays: 1, fromTheFoot: true, lengthScaled: 1, rotate: 137,
    bloomShare: 0.8, bloomStage: 0.45, colour: 0, colourMix: 0,
  },
  params: {
    trunks: 26,
    crownFill: true,
    plantVary: { size: 0.2, stems: 0.3, girth: 0.12, splay: 0.15 },
    stemVary: 0.25,
    trunkSplayDeg: 52,
    rootCrownRadius: 0.1,
    firstForkHeight: 0.09,
    armLength: 0.075,
    armFalloff: 0.92,
    forkGenerations: 4,
    branchiness: 0.8,
    forkSpread: 24,
    forkTriChance: 0.2,
    curlUp: 0.34,
    armBend: 6,
    gnarliness: 12,
    continuationKink: 12,
    forkRadiusKeep: 0.74,
    trunkRadius: 0.0042,
    trunkFlare: 0.4,
    minRadius: 0.0011,
    branchRepel: 0.4,
    trunkSegRes: 2,
    segCurveRes: 2,
    radialSegs: 4,
    tileWorldSize: 0.3,
    windWeightScale: 0.35,
  },
};
