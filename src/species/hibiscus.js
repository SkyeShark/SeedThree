// Chinese hibiscus (Hibiscus rosa-sinensis): the hibiscus of every warm garden: a dense round shrub of glossy, toothed leaves, and near the ends of its
// shoots single flowers as wide as a hand, five waved petals round a long column of stamens. Each lasts a day, and the next is ready.
//
// Every flower grows from the plant's seed (core/flower-heads.js). The leaf is cut from a photograph (recipes/hibiscus_single.json), the flowers wear
// colours measured on photographs (hibiscus_flowers.json).
import { shrubControls, shrubAdvancedControls } from './shrub-controls.js';
import { flowerControls } from './flower-controls.js';

const LEAF = [0.2842, 0, 0.7676, 0.9922];

// Three petals as their photographs show them (scripts/texture/petals.py --nets), one margin fuller than the other: the outline a flower's petals are cut to, close by.
const PETALS = { each: true, vary: 0.55, curl: 12, wave: [2.6, 0.055], bend: 0.6, wrap: [1, 0.1], deep: 0.45, soft: 0.06, across: [1, 3, 3, 4, 5, 5, 5], nets: [
  [[0, 0, 0, 0, 0, 0], [0.16, 0.155, -0.103, 0.173, 0.103, 0.122], [0.34, 0.327, -0.258, 0.347, 0.258, 0.274], [0.52, 0.476, -0.42, 0.526, 0.419, 0.376], [0.7, 0.705, -0.478, 0.708, 0.477, 0.632], [0.86, 0.877, -0.404, 0.87, 0.403, 0.799], [1, 0.982, -0.254, 0.953, 0.252, 0.913]],
  [[0, 0, 0, 0, 0, 0], [0.16, 0.149, -0.092, 0.173, 0.094, 0.114], [0.34, 0.339, -0.193, 0.338, 0.198, 0.318], [0.52, 0.547, -0.268, 0.52, 0.275, 0.541], [0.7, 0.725, -0.351, 0.666, 0.36, 0.739], [0.86, 0.897, -0.311, 0.811, 0.322, 0.927], [1, 0.999, -0.182, 0.91, 0.194, 1.022]],
  [[0, 0, 0, 0, 0, 0], [0.16, 0.145, -0.125, 0.121, 0.126, 0.148], [0.34, 0.314, -0.261, 0.281, 0.264, 0.303], [0.52, 0.496, -0.379, 0.44, 0.383, 0.487], [0.7, 0.708, -0.411, 0.638, 0.417, 0.689], [0.86, 0.887, -0.335, 0.808, 0.342, 0.857], [1, 1, -0.209, 0.919, 0.218, 0.954]]] };

export const hibiscus = {
  name: 'Chinese Hibiscus',
  latin: 'Hibiscus rosa-sinensis',
  category: 'shrub',
  bark: 'pawpaw_albedo.png', barkTint: 0xfff3e0, // smooth, pale grey-tan, with small warts and level dashes
  leaf: 'hibiscus_single_albedo.png',
  biome: 'temperate',
  tileWorldSize: 0.3,
  plantSink: 0.03,
  foliageType: 'sprayClusters',
  lodDistanceMultipliers: { lod1: 1.5, lod2: 3.2, billboard: 6 },
  controls: [
    ...shrubControls({ forkGenerations: [2, 9], stems: [1, 16], stemSplay: [6, 42], armLength: [0.18, 0.55], sprayCount: [4, 28], spraySize: [0.05, 0.16] }),
    ...flowerControls({ colours: { Red: 0, Pink: 1, White: 2, Yellow: 3 }, season: 'Season: bud, flower, withered' }).filter((c) => c.key !== 'bloomCount'),
  ],
  advancedControls: shrubAdvancedControls(),
  bloomStalks: {
    map: 'hibiscus_flowers', columns: 24, gutter: 4 / 160, parts: { petal: [0, 4, 3], bud: [12, 4], faded: [16, 1], stalk: [17, 1], centre: [18, 4], anther: [22, 1], stigma: [23, 1] }, kinds: 14, upright: 0.05, along: [0.45, 0.98], aside: 1.5, close: 0.75,
    head: {
      form: 'dome', count: 1, radius: 0.03, flat: 1, span: 30, stalk: 0.054, thick: 0.0018, tight: 0.8, jitter: 0.12, up: 0.04, order: 'any',
      flower: {
        layers: [
          { ...PETALS, n: 5, long: 0.064, wide: 0.062, open: [18, 94], cup: 0.12, twist: 10, outline: [[0, 0.14], [0.36, 0.66], [0.7, 1], [0.91, 0.84], [1, 0.42]] },
          { n: 5, part: 'stalk', fine: true, long: 0.024, wide: 0.0125, open: [48, 26], cup: 0.4, soft: 0, outline: [[0, 0.9], [0.45, 1], [1, 0]] },
        ],
        centre: { long: 0.072, wide: 0.0055, sides: 5, rows: [[0, 0.7], [0.6, 0.75], [0.7, 1.7], [0.94, 1.9], [1, 0.3]] }, // (from a few steps; close by the brush)
        brush: { long: 0.068, wide: 0.0034, bend: 0.16, stamens: [26, 0.5, 0.96], hair: 0.0062, head: 0.0021, tips: 5, tip: 0.0068, pad: 0.0028 },
      },
      bud: { long: 0.042, wide: 0.014, sides: 5, rows: [[0, 0.5], [0.3, 1], [0.7, 0.8], [1, 0.1]] }, fade: true, spread: 0.9,
      wither: { long: 0.05, wide: 0.017, rows: [[0, 0.5], [0.16, 0.82], [0.42, 1], [0.68, 0.86], [0.88, 0.92], [1, 0.2]] }, // (over, it rolls itself up again)
    },
  },
  foliage: {
    transmit: [0.124, 0.202, 0.011], // the light through a leaf where it is brightest, over 0.7 (scripts/texture/leaf_optics.py)
    pictures: [{ uv: LEAF, widthRatio: 0.6, size: 1, share: 1 }], leafUV: LEAF, widthRatio: 0.6, // (the photographed one hangs a little turned: here at its full width)
   
    clustersPerBranch: 17, clusterSize: 0.115, clusterSizeVar: 0.28, clusterQuads: 1,
    blade: { fold: 14, curl: 26, rows: 1 },
    alphaTest: 0.42, tint: 0xffffff,
    level: 0.6, roundFrom: 40, rotate: 137,
    downAngle: 60, downAngleV: 16, droop: 22, droopV: 14, startFrac: 0.04,
    parentSprays: 1, fromTheFoot: true, lengthScaled: 1,
    bloomShare: 0.4, bloomStage: 0.46, colour: 0, colourMix: 0,
  },
  params: {
    trunks: 6,
    crownFill: true,
    plantVary: { size: 0.24, stems: 0.4, girth: 0.14, splay: 0.22 },
    stemVary: 0.25,
    trunkSplayDeg: 30,
    rootCrownRadius: 0.2,
    firstForkHeight: 0.26,
    armLength: 0.32,
    armFalloff: 0.93,
    forkGenerations: 7,
    branchiness: 0.8,
    forkSpread: 27,
    forkTriChance: 0.14,
    curlUp: 0.24,
    armBend: 7,
    gnarliness: 10,
    continuationKink: 11,
    forkRadiusKeep: 0.75,
    trunkRadius: 0.019,
    trunkFlare: 0.3,
    minRadius: 0.0022,
    branchRepel: 0.6,
    trunkSegRes: 3,
    segCurveRes: 2,
    radialSegs: 5,
    tileWorldSize: 0.3,
    windWeightScale: 0.28,
  },
};
